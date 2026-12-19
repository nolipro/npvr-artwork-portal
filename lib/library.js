'use strict';

const fs = require('fs');
const fsp = fs.promises;
const path = require('path');
const crypto = require('crypto');
const { HttpError, imageInfo, createThumbnail, parseCatalog } = require('./util');
const { t, getLang } = require('./i18n');

function sortLocale() {
  return getLang() === 'en' ? 'en' : 'fr';
}

const KINDS = ['poster', 'fanart', 'landscape', 'banner'];
const KIND_SUFFIX = { poster: '.jpg', fanart: '.fanart.jpg', landscape: '.landscape.jpg', banner: '.banner.jpg' };
const KIND_ELEMENT = { poster: 'Poster', fanart: 'FanArt', landscape: 'Landscape', banner: 'Banner' };

class Semaphore {
  constructor(max) { this.max = max; this.free = max; this.queue = []; }
  acquire() {
    if (this.free > 0) { this.free--; return Promise.resolve(); }
    return new Promise((resolve) => this.queue.push(resolve));
  }
  release() {
    const next = this.queue.shift();
    if (next) next();
    else this.free++;
  }
}

function titleOf(base) {
  const t = base.replace(/_(?:MV)?\d{5,}$/i, '').trim();
  return t || base;
}

function normalize(s) {
  return String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
}

function createLibrary(config, cacheDir) {
  const scanState = { at: 0, data: null, scanning: null, ttl: 1200 };
  const thumbSem = new Semaphore(4);

  function invalidateScan() { scanState.at = 0; }

  async function doScan() {
    let entries;
    try {
      entries = await fsp.readdir(config.showsDir, { withFileTypes: true });
    } catch (e) {
      throw new HttpError(503, t('library.showsInaccessible', { dir: config.showsDir, code: e.code || e.message }));
    }
    const map = new Map();
    const getRec = (base) => {
      let r = map.get(base);
      if (!r) {
        r = { base, title: titleOf(base), arts: {}, catalog: null };
        map.set(base, r);
      }
      return r;
    };
    await Promise.all(entries.map(async (e) => {
      if (!e.isFile()) return;
      const name = e.name;
      let base, kind = null, isCatalog = false;
      if (name.endsWith('-catalog.xml')) {
        base = name.slice(0, -12);
        isCatalog = true;
      } else if (/\.jpg$/i.test(name)) {
        const low = name.toLowerCase();
        if (low.endsWith('.fanart.jpg')) { kind = 'fanart'; base = name.slice(0, -11); }
        else if (low.endsWith('.landscape.jpg')) { kind = 'landscape'; base = name.slice(0, -14); }
        else if (low.endsWith('.banner.jpg')) { kind = 'banner'; base = name.slice(0, -11); }
        else { kind = 'poster'; base = name.slice(0, -4); }
      } else {
        return;
      }
      if (!base) return;
      let st;
      try { st = await fsp.stat(path.join(config.showsDir, name)); } catch (_) { return; }
      const r = getRec(base);
      if (isCatalog) r.catalog = { file: name, size: st.size, mtimeMs: st.mtimeMs };
      else r.arts[kind] = { file: name, size: st.size, mtimeMs: st.mtimeMs };
    }));

    const list = [];
    const byBase = new Map();
    const stats = {
      shows: map.size, images: 0, incomplete: 0,
      missingPoster: 0, missingFanart: 0, missingLandscape: 0, missingBanner: 0,
      suspectShows: 0, suspectImages: 0, noCatalog: 0, totalBytes: 0,
    };
    for (const r of map.values()) {
      const missing = KINDS.filter((k) => !r.arts[k]);
      const suspect = KINDS.filter((k) => r.arts[k] && r.arts[k].size < config.tinyBytes);
      const incomplete = ['poster', 'fanart', 'landscape'].some((k) => missing.includes(k));
      const updatedAt = Math.max(0, ...Object.values(r.arts).map((a) => a.mtimeMs), r.catalog ? r.catalog.mtimeMs : 0);
      const s = {
        base: r.base, title: r.title, arts: r.arts, catalog: r.catalog,
        missing, suspect, incomplete, updatedAt,
        search: normalize(r.title + ' ' + r.base),
      };
      list.push(s);
      byBase.set(s.base, s);
      for (const k of KINDS) {
        const a = s.arts[k];
        if (a) { stats.images++; stats.totalBytes += a.size; }
      }
      if (!s.arts.poster) stats.missingPoster++;
      if (!s.arts.fanart) stats.missingFanart++;
      if (!s.arts.landscape) stats.missingLandscape++;
      if (!s.arts.banner) stats.missingBanner++;
      if (incomplete) stats.incomplete++;
      if (suspect.length) { stats.suspectShows++; stats.suspectImages += suspect.length; }
      if (!s.catalog) stats.noCatalog++;
    }
    list.sort((a, b) => a.title.localeCompare(b.title, sortLocale(), { sensitivity: 'base', numeric: true }));
    return { list, byBase, stats, scannedAt: Date.now() };
  }

  async function getScan(force = false) {
    const now = Date.now();
    if (!force && scanState.data && (now - scanState.at) < scanState.ttl) return scanState.data;
    if (scanState.scanning) {
      if (!force) return scanState.scanning;
      try { await scanState.scanning; } catch (_) { /* relance */ }
    }
    scanState.scanning = doScan()
      .then((data) => { scanState.data = data; scanState.at = Date.now(); return data; })
      .finally(() => { scanState.scanning = null; });
    return scanState.scanning;
  }

  function listItem(s) {
    const arts = {};
    for (const k of KINDS) {
      const a = s.arts[k];
      if (a) arts[k] = { size: a.size, mtimeMs: a.mtimeMs, suspect: a.size < config.tinyBytes };
    }
    return {
      base: s.base, title: s.title, arts,
      hasCatalog: !!s.catalog, missing: s.missing, suspect: s.suspect,
      incomplete: s.incomplete, updatedAt: s.updatedAt,
    };
  }

  async function handleShows(url) {
    const scan = await getScan(url.searchParams.get('refresh') === '1');
    let items = scan.list;

    const q = normalize((url.searchParams.get('q') || '').trim());
    if (q) items = items.filter((s) => s.search.includes(q));

    const filter = url.searchParams.get('filter') || 'all';
    const filters = {
      all: () => true,
      incomplete: (s) => s.incomplete,
      'no-poster': (s) => !s.arts.poster,
      suspect: (s) => s.suspect.length > 0,
      'no-catalog': (s) => !s.catalog,
      complete: (s) => !s.incomplete && s.suspect.length === 0 && !!s.catalog,
    };
    if (!filters[filter]) throw new HttpError(400, t('library.unknownFilter'));
    items = items.filter(filters[filter]);

    const sort = url.searchParams.get('sort') || 'title';
    const weight = (s) => s.missing.length + s.suspect.length * 2 + (s.catalog ? 0 : 1);
    if (sort === 'updated') items = items.slice().sort((a, b) => b.updatedAt - a.updatedAt);
    else if (sort === 'issues') items = items.slice().sort((a, b) => weight(b) - weight(a) || a.title.localeCompare(b.title, sortLocale(), { sensitivity: 'base', numeric: true }));
    else if (sort !== 'title') throw new HttpError(400, t('library.unknownSort'));

    const total = items.length;
    const perPage = Math.min(96, Math.max(12, Number(url.searchParams.get('perPage')) || 48));
    const pages = Math.max(1, Math.ceil(total / perPage));
    const page = Math.min(pages, Math.max(1, Number(url.searchParams.get('page')) || 1));
    const slice = items.slice((page - 1) * perPage, page * perPage).map(listItem);

    return { items: slice, total, page, pages, perPage, filter, sort, q: url.searchParams.get('q') || '', stats: scan.stats };
  }

  async function getShowDetail(base) {
    const scan = await getScan();
    const s = scan.byBase.get(base);
    if (!s) throw new HttpError(404, t('library.showNotFound'));
    const arts = {};
    for (const k of KINDS) {
      const a = s.arts[k];
      if (!a) { arts[k] = { exists: false }; continue; }
      const full = path.join(config.showsDir, a.file);
      let st;
      try { st = await fsp.stat(full); } catch (_) { arts[k] = { exists: false }; continue; }
      const info = await imageInfo(full, st);
      arts[k] = {
        exists: true, file: a.file, size: st.size, mtimeMs: st.mtimeMs,
        width: info ? info.width : null, height: info ? info.height : null,
        suspect: st.size < config.tinyBytes,
      };
    }
    const detail = {
      base: s.base,
      title: s.title,
      arts,
      missing: KINDS.filter((k) => !arts[k].exists),
      suspect: KINDS.filter((k) => arts[k].exists && arts[k].suspect),
      containerShows: config.containerShows,
      limits: { maxUploadBytes: config.maxUploadBytes, tinyBytes: config.tinyBytes },
      nextpvrUrl: config.nextpvrUrl,
      catalog: { exists: !!s.catalog, file: s.catalog ? s.catalog.file : `${s.base}-catalog.xml`, size: s.catalog ? s.catalog.size : 0, mtimeMs: s.catalog ? s.catalog.mtimeMs : 0, valid: false, info: null },
    };
    detail.incomplete = ['poster', 'fanart', 'landscape'].some((k) => detail.missing.includes(k));
    if (s.catalog) {
      try {
        const raw = await fsp.readFile(path.join(config.showsDir, s.catalog.file), 'utf8');
        const parsed = parseCatalog(raw);
        detail.catalog.valid = parsed.valid;
        if (parsed.valid) detail.catalog.info = parsed.info;
        else detail.catalog.error = parsed.error;
      } catch (e) {
        detail.catalog.error = t('library.catalogReadError');
      }
    }
    return detail;
  }

  async function handleShow(url) {
    const base = url.searchParams.get('base') || '';
    return { show: await getShowDetail(base) };
  }

  // ---------- thumbnails & artwork serving ----------

  function thumbPathFor(fileName, st) {
    const key = crypto.createHash('sha1').update(`${fileName}|${st.size}|${Math.round(st.mtimeMs)}`).digest('hex');
    return path.join(cacheDir, 'thumbs', key.slice(0, 2), `${key}.jpg`);
  }

  async function ensureThumb(absPath, file, st) {
    const tp = thumbPathFor(file, st);
    try { const ts = await fsp.stat(tp); if (ts.size > 0) return tp; } catch (_) { /* générer */ }
    await thumbSem.acquire();
    try {
      try { const ts = await fsp.stat(tp); if (ts.size > 0) return tp; } catch (_) { /* générer */ }
      await fsp.mkdir(path.dirname(tp), { recursive: true });
      const tmp = `${tp}.${process.pid}.${crypto.randomBytes(3).toString('hex')}.tmp.jpg`;
      try {
        const made = await createThumbnail(absPath, tmp);
        if (!made) return null;
        await fsp.rename(tmp, tp);
        return tp;
      } catch (_) {
        await fsp.rm(tmp, { force: true }).catch(() => {});
        return null;
      }
    } finally {
      thumbSem.release();
    }
  }

  async function serveArt(req, res, url) {
    const base = url.searchParams.get('base') || '';
    const kind = url.searchParams.get('kind') || '';
    const wantThumb = url.searchParams.get('thumb') === '1';
    if (!KINDS.includes(kind)) throw new HttpError(400, t('library.invalidArtKind'));
    const scan = await getScan();
    const s = scan.byBase.get(base);
    const a = s && s.arts[kind];
    if (!a) throw new HttpError(404, t('library.imageNotFound'));
    const abs = path.join(config.showsDir, a.file);
    let st;
    try { st = await fsp.stat(abs); } catch (_) { throw new HttpError(404, t('library.imageNotFound')); }
    let file = abs;
    if (wantThumb) {
      const tp = await ensureThumb(abs, a.file, st);
      if (tp) { file = tp; try { st = await fsp.stat(tp); } catch (_) { file = abs; st = await fsp.stat(abs); } }
    }
    const tag = crypto.createHash('sha1').update(`${a.file}|${a.size}|${Math.round(a.mtimeMs)}|${wantThumb ? 't' : 'o'}`).digest('hex').slice(0, 20);
    const etag = `"${tag}"`;
    const headers = {
      'Content-Type': 'image/jpeg',
      'Cache-Control': url.searchParams.get('v') ? 'private, max-age=31536000, immutable' : 'private, no-cache',
      'ETag': etag,
      'X-Content-Type-Options': 'nosniff',
    };
    if (req.headers['if-none-match'] === etag) { res.writeHead(304, headers); res.end(); return; }
    headers['Content-Length'] = st.size;
    res.writeHead(200, headers);
    if (req.method === 'HEAD') { res.end(); return; }
    const stream = fs.createReadStream(file);
    stream.on('error', () => res.destroy());
    stream.pipe(res);
  }

  // ---------- cache thumbs ----------

  async function clearDirContents(dir) {
    let files = 0, bytes = 0;
    let entries;
    try { entries = await fsp.readdir(dir, { withFileTypes: true }); } catch (_) { return { files: 0, bytes: 0 }; }
    for (const e of entries) {
      const p = path.join(dir, e.name);
      try {
        const st = await fsp.lstat(p);
        if (e.isDirectory()) {
          const sub = await clearDirContents(p);
          files += sub.files; bytes += sub.bytes;
          await fsp.rmdir(p).catch(() => {});
        } else {
          files++; bytes += st.size;
          await fsp.unlink(p);
        }
      } catch (_) { /* ignore */ }
    }
    return { files, bytes };
  }

  async function handleClearCache() {
    const a = await clearDirContents(config.thumbsDir);
    const b = await clearDirContents(path.join(cacheDir, 'thumbs'));
    const files = a.files + b.files;
    const bytes = a.bytes + b.bytes;
    const messageKey = files ? 'library.cacheCleared' : 'library.cacheEmpty';
    const messageVars = files ? { files, s: files > 1 ? 's' : '' } : undefined;
    return {
      ok: true, removedFiles: files, removedBytes: bytes,
      message: messageVars ? t(messageKey, messageVars) : t(messageKey),
      messageKey,
      ...(messageVars ? { messageVars } : {}),
    };
  }

  return {
    KINDS, KIND_SUFFIX, KIND_ELEMENT,
    getScan, getShowDetail, handleShows, handleShow, serveArt,
    listItem, invalidateScan, thumbPathFor, handleClearCache, clearDirContents,
    normalize, titleOf,
  };
}

module.exports = { createLibrary, KINDS, KIND_SUFFIX, KIND_ELEMENT, titleOf, normalize };
