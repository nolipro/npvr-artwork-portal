'use strict';

const fs = require('fs');
const fsp = fs.promises;
const path = require('path');
const crypto = require('crypto');

class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

function execFileP(cmd, args, opts = {}) {
  return new Promise((resolve, reject) => {
    const { execFile } = require('child_process');
    execFile(cmd, args, { timeout: 30000, maxBuffer: 4 * 1024 * 1024, ...opts }, (err, stdout, stderr) => {
      if (err) {
        err.stdout = stdout;
        err.stderr = stderr;
        reject(err);
      } else {
        resolve({ stdout: String(stdout || ''), stderr: String(stderr || '') });
      }
    });
  });
}

// ---------- images ----------

const infoCache = new Map();

const IS_WIN = process.platform === 'win32';

function parseSipsDims(stdout) {
  const w = /pixelWidth:\s*(\d+)/.exec(stdout);
  const h = /pixelHeight:\s*(\d+)/.exec(stdout);
  return w && h && +w[1] > 0 && +h[1] > 0 ? { width: +w[1], height: +h[1] } : null;
}

function parseIdentifyDims(stdout) {
  const first = stdout.trim().split('\n')[0] || '';
  const [w, h] = first.trim().split(/\s+/).map(Number);
  return w > 0 && h > 0 ? { width: w, height: h } : null;
}

// Outils image : sips (macOS), ImageMagick 7 (magick) ou ImageMagick 6 (identify/convert).
function identifyAttempts(file) {
  const list = [
    ['sips', ['-g', 'pixelWidth', '-g', 'pixelHeight', file], parseSipsDims],
    ['magick', ['identify', '-format', '%w %h\n', file], parseIdentifyDims],
    ['identify', ['-format', '%w %h\n', file], parseIdentifyDims],
  ];
  return list;
}

function convertAttempts(src, dest) {
  const list = [
    ['sips', ['-s', 'format', 'jpeg', '-s', 'formatOptions', '92', src, '--out', dest]],
    ['magick', [src, '-auto-orient', '-background', 'white', '-alpha', 'remove', '-alpha', 'off', '-quality', '92', dest]],
  ];
  if (!IS_WIN) list.push(['convert', [src, '-auto-orient', '-background', 'white', '-alpha', 'remove', '-alpha', 'off', '-quality', '92', dest]]);
  return list;
}

function thumbAttempts(src, dest) {
  const list = [
    ['sips', ['-Z', '480', '-s', 'format', 'jpeg', '-s', 'formatOptions', '72', src, '--out', dest]],
    ['magick', [`${src}[0]`, '-auto-orient', '-thumbnail', '480x480>', '-quality', '72', dest]],
  ];
  if (!IS_WIN) list.push(['convert', [`${src}[0]`, '-auto-orient', '-thumbnail', '480x480>', '-quality', '72', dest]]);
  return list;
}

async function imageInfo(file, st) {
  const key = `${file}|${st ? st.size : ''}|${st ? Math.round(st.mtimeMs) : ''}`;
  if (st && infoCache.has(key)) return infoCache.get(key);
  let out = null;
  for (const [cmd, args, parse] of identifyAttempts(file)) {
    try {
      const { stdout } = await execFileP(cmd, args);
      const parsed = parse(stdout);
      if (parsed) { out = parsed; break; }
    } catch (_) { /* outil absent ou image illisible : essayer le suivant */ }
  }
  if (st && out) {
    if (infoCache.size > 4000) infoCache.clear();
    infoCache.set(key, out);
  }
  return out;
}

function detectImage(buf) {
  if (!buf || buf.length < 12) return null;
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return { mime: 'image/jpeg', ext: 'jpg', jpeg: true };
  if (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) return { mime: 'image/png', ext: 'png', jpeg: false };
  const head4 = buf.subarray(0, 4).toString('latin1');
  if (head4 === 'GIF8') return { mime: 'image/gif', ext: 'gif', jpeg: false };
  if (head4 === 'RIFF' && buf.subarray(8, 12).toString('latin1') === 'WEBP') return { mime: 'image/webp', ext: 'webp', jpeg: false };
  if (buf.subarray(4, 8).toString('latin1') === 'ftyp') {
    const brand = buf.subarray(8, 12).toString('latin1');
    if (/^(heic|heix|hevc|hevx|mif1|msf1|avif)$/.test(brand)) return { mime: 'image/heic', ext: 'heic', jpeg: false };
  }
  return null;
}

async function convertToJpeg(src, dest) {
  for (const [cmd, args] of convertAttempts(src, dest)) {
    try {
      await fsp.rm(dest, { force: true });
      await execFileP(cmd, args);
      const info = await imageInfo(dest, null);
      if (info) return info;
    } catch (_) { /* essayer l’outil suivant */ }
  }
  throw new HttpError(415, 'Impossible de convertir cette image en JPEG (fichier corrompu, format non pris en charge ou outil image absent : installez ImageMagick)');
}

async function createThumbnail(src, dest) {
  for (const [cmd, args] of thumbAttempts(src, dest)) {
    try {
      await fsp.rm(dest, { force: true });
      await execFileP(cmd, args);
      const ts = await fsp.stat(dest);
      if (ts.size >= 200) return dest;
    } catch (_) { /* essayer l’outil suivant */ }
  }
  await fsp.rm(dest, { force: true }).catch(() => {});
  return null;
}

async function writeFileAtomic(target, data) {
  const tmp = path.join(path.dirname(target), `.portal-${crypto.randomBytes(6).toString('hex')}.tmp`);
  try {
    await fsp.writeFile(tmp, data);
    await fsp.rename(tmp, target);
  } catch (e) {
    await fsp.rm(tmp, { force: true }).catch(() => {});
    throw e;
  }
}

// ---------- XML (catalog.xml) ----------

function xmlDecode(s) {
  return String(s).replace(/&(#x[0-9a-fA-F]+|#\d+|amp|lt|gt|quot|apos);/g, (m, e) => {
    if (e === 'amp') return '&';
    if (e === 'lt') return '<';
    if (e === 'gt') return '>';
    if (e === 'quot') return '"';
    if (e === 'apos') return "'";
    try {
      if (e[1] === 'x' || e[1] === 'X') return String.fromCodePoint(parseInt(e.slice(2), 16));
      return String.fromCodePoint(parseInt(e.slice(1), 10));
    } catch (_) { return m; }
  });
}

function xmlEscape(s) {
  return String(s)
    .replace(/[<>&]/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;' }[c]))
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '');
}

function extractElement(xml, tag) {
  const m = new RegExp(`<${tag}>([\\s\\S]*?)<\\/${tag}>`).exec(xml);
  return m ? m[1] : null;
}

function setElement(xml, tag, value) {
  const v = xmlEscape(value);
  const pair = new RegExp(`(<${tag}>)[\\s\\S]*?(<\\/${tag}>)`);
  if (pair.test(xml)) return xml.replace(pair, (_, a, b) => a + v + b);
  const selfClosing = new RegExp(`<${tag}\\s*\\/>`);
  if (selfClosing.test(xml)) return xml.replace(selfClosing, `<${tag}>${v}</${tag}>`);
  const block = `  <${tag}>${v}</${tag}>`;
  const afterVersion = /(<Version>[\s\S]*?<\/Version>[ \t]*\r?\n?)/;
  if (afterVersion.test(xml)) return xml.replace(afterVersion, (m) => `${m}${block}\n`);
  const openCatalog = /<Catalog([^>]*)>[ \t]*\r?\n?/;
  if (openCatalog.test(xml)) return xml.replace(openCatalog, (m) => `${m}${block}\n`);
  return xml;
}

function removeElement(xml, tag) {
  return xml.replace(new RegExp(`[ \\t]*<${tag}>[\\s\\S]*?<\\/${tag}>[ \\t]*\\r?\\n?`), '');
}

function parseCatalog(raw) {
  const xml = String(raw).replace(/^\uFEFF/, '').trim();
  if (!xml) return { valid: false, error: 'Fichier vide' };
  if (!/^<Catalog(\s[^>]*)?>/.test(xml) || !/<\/Catalog>$/.test(xml)) {
    return { valid: false, error: 'Balises <Catalog> manquantes ou fichier tronqué' };
  }
  const get = (t) => {
    const m = new RegExp(`<${t}>([\\s\\S]*?)<\\/${t}>`).exec(xml);
    return m ? xmlDecode(m[1]).trim() : null;
  };
  const version = get('Version');
  if (!version) return { valid: false, error: '<Version> manquante' };
  const info = {
    version,
    poster: get('Poster'),
    landscape: get('Landscape'),
    fanart: get('FanArt'),
    banner: get('Banner'),
    description: get('Description'),
    genre: get('Genre'),
    type: get('Type'),
    year: get('Year'),
    episodeCount: (xml.match(/<Episode>/g) || []).length,
  };
  return { valid: true, info, xml };
}

module.exports = {
  HttpError,
  execFileP,
  imageInfo,
  detectImage,
  convertToJpeg,
  createThumbnail,
  writeFileAtomic,
  xmlDecode,
  xmlEscape,
  extractElement,
  setElement,
  removeElement,
  parseCatalog,
  fsp,
  fs,
  path,
  crypto,
};
