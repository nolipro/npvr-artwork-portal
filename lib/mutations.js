'use strict';

const fs = require('fs');
const fsp = fs.promises;
const path = require('path');
const crypto = require('crypto');
const {
  HttpError, imageInfo, detectImage, convertToJpeg, writeFileAtomic,
  setElement, removeElement, extractElement, xmlDecode, xmlEscape,
} = require('./util');
const { t } = require('./i18n');

function timestampSlug(d = new Date()) {
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`;
}

function createMutations(config, lib, cacheDir, dataDir) {
  const { KINDS, KIND_SUFFIX, KIND_ELEMENT } = lib;
  const tmpDir = path.join(dataDir, 'tmp');

  async function createBackup(action, base, files, meta = {}) {
    await fsp.mkdir(config.backupDir, { recursive: true });
    const slug = base.replace(/[^\p{L}\p{N}_-]+/gu, '_').slice(0, 48) || 'show';
    const dir = path.join(config.backupDir, `${timestampSlug()}-${action}-${slug}-${crypto.randomBytes(2).toString('hex')}`);
    await fsp.mkdir(dir, { recursive: true });
    const saved = [];
    for (const f of files) {
      if (!f) continue;
      try {
        await fsp.copyFile(path.join(config.showsDir, f), path.join(dir, f));
        saved.push(f);
      } catch (e) {
        if (e.code !== 'ENOENT') throw e;
      }
    }
    await fsp.writeFile(path.join(dir, 'manifest.json'), JSON.stringify({ time: new Date().toISOString(), action, base, files: saved, ...meta }, null, 2));
    pruneBackups().catch(() => {});
    return { dir, saved };
  }

  async function pruneBackups() {
    let entries;
    try { entries = await fsp.readdir(config.backupDir, { withFileTypes: true }); } catch (_) { return; }
    const dirs = entries.filter((e) => e.isDirectory()).map((e) => e.name).sort().reverse();
    for (const name of dirs.slice(config.backupKeep)) {
      await fsp.rm(path.join(config.backupDir, name), { recursive: true, force: true }).catch(() => {});
    }
  }

  async function dirStats(dir) {
    let files = 0, bytes = 0;
    let entries;
    try { entries = await fsp.readdir(dir, { withFileTypes: true }); } catch (_) { return { files, bytes }; }
    for (const e of entries) {
      const p = path.join(dir, e.name);
      if (e.isDirectory()) {
        const sub = await dirStats(p);
        files += sub.files; bytes += sub.bytes;
      } else {
        try { const st = await fsp.stat(p); files++; bytes += st.size; } catch (_) { /* ignore */ }
      }
    }
    return { files, bytes };
  }

  async function backupStats() {
    let entries;
    try { entries = await fsp.readdir(config.backupDir, { withFileTypes: true }); } catch (_) { return { count: 0, bytes: 0 }; }
    const dirs = entries.filter((e) => e.isDirectory());
    let bytes = 0;
    for (const d of dirs) bytes += (await dirStats(path.join(config.backupDir, d.name))).bytes;
    return { count: dirs.length, bytes };
  }

  async function freshShow(base) {
    await lib.getScan(true);
    return lib.getShowDetail(base);
  }

  // Après suppression, une œuvre sans aucun fichier restant n’existe plus dans le scan.
  async function detailOrNull(base) {
    try {
      return await lib.getShowDetail(base);
    } catch (e) {
      if (e instanceof HttpError && e.status === 404) return null;
      throw e;
    }
  }

  // ---------- upload / import depuis une URL ----------

  async function importImageBuffer(base, kind, buf, source) {
    if (!KINDS.includes(kind)) throw new HttpError(400, t('mut.invalidKind'));
    if (buf.length > config.maxUploadBytes) throw new HttpError(413, t('mut.fileTooLarge', { mb: Math.round(config.maxUploadBytes / 1048576) }));
    if (buf.length < 100) throw new HttpError(400, t('mut.fileEmptyInvalid'));
    const det = detectImage(buf);
    if (!det) throw new HttpError(415, t('mut.formatUnrecognized'));
    const show = await freshShow(base);

    await fsp.mkdir(tmpDir, { recursive: true });
    const tmpId = crypto.randomBytes(8).toString('hex');
    const tmpSrc = path.join(tmpDir, `${tmpId}.${det.ext}`);
    const tmpOut = path.join(tmpDir, `${tmpId}.out.jpg`);
    let stage = null;
    try {
      await fsp.writeFile(tmpSrc, buf);
      let finalTmp;
      if (det.jpeg) {
        const info = await imageInfo(tmpSrc, null);
        if (!info) throw new HttpError(415, t('mut.jpegUnreadable'));
        finalTmp = tmpSrc;
      } else {
        await convertToJpeg(tmpSrc, tmpOut);
        finalTmp = tmpOut;
      }
      const previous = show.arts[kind];
      const existingFile = previous.exists ? previous.file : null;
      const targetFile = existingFile || `${base}${KIND_SUFFIX[kind]}`;
      const catalogFile = show.catalog.exists ? show.catalog.file : null;
      const containerPath = `${config.containerShows}/${targetFile}`;

      let catalogChanged = false, catalogXml = null, warning = null;
      if (catalogFile && show.catalog.valid) {
        const raw = await fsp.readFile(path.join(config.showsDir, catalogFile), 'utf8');
        const next = setElement(raw, KIND_ELEMENT[kind], containerPath);
        if (next !== raw) { catalogChanged = true; catalogXml = next; }
      } else if (catalogFile && !show.catalog.valid) {
        warning = t('mut.catalogUnreadableWarning');
      }

      const newSize = (await fsp.stat(finalTmp)).size;
      const backup = await createBackup(
        source === 'url' ? 'import-url' : 'upload', base,
        [existingFile, catalogChanged ? catalogFile : null].filter(Boolean),
        { kind, source: source || 'upload', previousFile: existingFile, newFile: targetFile, previousSize: previous.exists ? previous.size : 0, newSize }
      );

      // Copie vers un fichier temporaire dans media/shows puis rename atomique.
      stage = path.join(config.showsDir, `.portal-upload-${tmpId}.tmp`);
      await fsp.copyFile(finalTmp, stage);
      await fsp.chmod(stage, 0o644).catch(() => {});
      await fsp.rename(stage, path.join(config.showsDir, targetFile));
      stage = null;
      if (catalogChanged) await writeFileAtomic(path.join(config.showsDir, catalogFile), catalogXml);

      if (previous.exists) {
        const tp = lib.thumbPathFor(previous.file, { size: previous.size, mtimeMs: previous.mtimeMs });
        fsp.rm(tp, { force: true }).catch(() => {});
      }
      lib.invalidateScan();
      const updated = await lib.getShowDetail(base);
      const messageKey = source === 'url'
        ? (existingFile ? 'mut.msgReplacedUrl' : 'mut.msgAddedUrl')
        : (existingFile ? 'mut.msgReplaced' : 'mut.msgAdded');
      return {
        ok: true,
        show: updated,
        message: t(messageKey),
        messageKey,
        catalogUpdated: catalogChanged,
        warning,
        backup: backup.saved.length ? path.basename(backup.dir) : null,
      };
    } finally {
      await fsp.rm(tmpSrc, { force: true }).catch(() => {});
      await fsp.rm(tmpOut, { force: true }).catch(() => {});
      if (stage) await fsp.rm(stage, { force: true }).catch(() => {});
    }
  }

  async function handleUpload(req, url, buf) {
    const base = url.searchParams.get('base') || '';
    const kind = url.searchParams.get('kind') || '';
    return importImageBuffer(base, kind, buf, 'upload');
  }

  const MAX_URL_LENGTH = 4096;
  const MAX_REDIRECTS = 5;
  const FETCH_TIMEOUT_MS = 25000;

  function networkReason(e) {
    if (e && e.name === 'TimeoutError') return t('net.timeout25');
    const code = (e && e.cause && e.cause.code) || null;
    const causeMsg = e && e.cause && e.cause.message;
    if (!code && causeMsg === 'bad port') return t('net.badPort');
    const known = {
      ECONNREFUSED: 'net.refused',
      ENOTFOUND: 'net.notFound',
      ETIMEDOUT: 'net.timeout',
      ECONNRESET: 'net.reset',
      EAI_AGAIN: 'net.dnsTemp',
      EHOSTUNREACH: 'net.hostUnreachable',
      ENETUNREACH: 'net.netUnreachable',
      CERT_HAS_EXPIRED: 'net.certExpired',
      DEPTH_ZERO_SELF_SIGNED_CERT: 'net.certSelfSigned',
      SELF_SIGNED_CERT_IN_CHAIN: 'net.certSelfSigned',
      UNABLE_TO_VERIFY_LEAF_SIGNATURE: 'net.certInvalid',
      ERR_TLS_CERT_ALTNAME_INVALID: 'net.certAltName',
    };
    return (code && known[code] && t(known[code])) || code || (e && e.message) || t('net.generic');
  }

  async function fetchRemoteImage(rawUrl) {
    const input = String(rawUrl || '').trim();
    if (!input) throw new HttpError(400, t('mut.urlMissing'));
    if (input.length > MAX_URL_LENGTH) throw new HttpError(400, t('mut.urlTooLong'));
    let current;
    try { current = new URL(input); } catch (_) { throw new HttpError(400, t('mut.urlInvalid')); }
    if (current.protocol !== 'http:' && current.protocol !== 'https:') throw new HttpError(400, t('mut.urlProtocol'));
    const maxBytes = config.maxUploadBytes;
    const maxMb = Math.round(maxBytes / 1048576);
    const signal = AbortSignal.timeout(FETCH_TIMEOUT_MS);
    for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
      let res;
      try {
        res = await fetch(current.href, {
          redirect: 'manual',
          signal,
          headers: { 'User-Agent': 'NPVR-Artwork-Portal/1.1', 'Accept': 'image/*,*/*;q=0.8' },
        });
      } catch (e) {
        throw new HttpError(502, t('mut.downloadFailed', { reason: networkReason(e) }));
      }
      if ([301, 302, 303, 307, 308].includes(res.status)) {
        const loc = res.headers.get('location');
        try { if (res.body) await res.body.cancel(); } catch (_) { /* ignore */ }
        if (!loc) throw new HttpError(502, t('mut.redirectNoTarget'));
        if (hop === MAX_REDIRECTS) throw new HttpError(502, t('mut.tooManyRedirects'));
        let next;
        try { next = new URL(loc, current); } catch (_) { throw new HttpError(502, t('mut.redirectInvalid')); }
        if (next.protocol !== 'http:' && next.protocol !== 'https:') throw new HttpError(400, t('mut.redirectProtocol'));
        current = next;
        continue;
      }
      if (!res.ok) {
        try { if (res.body) await res.body.cancel(); } catch (_) { /* ignore */ }
        const status = `${res.status}${res.statusText ? ' ' + res.statusText : ''}`;
        throw new HttpError(502, t('mut.remoteStatus', { status }));
      }
      const declared = Number(res.headers.get('content-length') || 0);
      if (declared && declared > maxBytes) {
        try { if (res.body) await res.body.cancel(); } catch (_) { /* ignore */ }
        throw new HttpError(413, t('mut.remoteTooLarge', { mb: maxMb }));
      }
      const chunks = [];
      let total = 0;
      try {
        for await (const chunk of res.body) {
          total += chunk.length;
          if (total > maxBytes) {
            try { await res.body.cancel(); } catch (_) { /* ignore */ }
            throw new HttpError(413, t('mut.remoteTooLarge', { mb: maxMb }));
          }
          chunks.push(Buffer.from(chunk));
        }
      } catch (e) {
        if (e instanceof HttpError) throw e;
        throw new HttpError(502, t('mut.downloadInterrupted', { reason: networkReason(e) }));
      }
      return Buffer.concat(chunks);
    }
    throw new HttpError(502, t('mut.tooManyRedirects'));
  }

  async function handleImportUrl(body) {
    const { base, kind } = body || {};
    const url = body && typeof body.url === 'string' ? body.url.trim() : '';
    if (!KINDS.includes(kind)) throw new HttpError(400, t('mut.invalidKind'));
    if (!url) throw new HttpError(400, t('mut.urlMissing'));
    // Vérifie que l’œuvre existe avant de lancer le téléchargement.
    await freshShow(base);
    const buf = await fetchRemoteImage(url);
    if (!buf.length) throw new HttpError(400, t('mut.downloadedEmpty'));
    if (!detectImage(buf)) throw new HttpError(415, t('mut.notImage'));
    if (buf.length < 100) throw new HttpError(400, t('mut.downloadedTooSmall'));
    return importImageBuffer(base, kind, buf, 'url');
  }

  // ---------- delete artwork ----------

  async function handleDeleteArt(body) {
    const { base, kind } = body || {};
    if (!KINDS.includes(kind)) throw new HttpError(400, t('mut.invalidKind'));
    const show = await freshShow(base);
    const art = show.arts[kind];
    if (!art.exists) throw new HttpError(404, t('mut.noImageToDelete'));
    const catalogFile = show.catalog.exists ? show.catalog.file : null;
    let catalogChanged = false, catalogXml = null;
    if (catalogFile && show.catalog.valid) {
      const raw = await fsp.readFile(path.join(config.showsDir, catalogFile), 'utf8');
      const next = removeElement(raw, KIND_ELEMENT[kind]);
      if (next !== raw) { catalogChanged = true; catalogXml = next; }
    }
    await createBackup('delete-art', base, [art.file, catalogChanged ? catalogFile : null].filter(Boolean), { kind, deleted: art.file });
    await fsp.unlink(path.join(config.showsDir, art.file));
    if (catalogChanged) await writeFileAtomic(path.join(config.showsDir, catalogFile), catalogXml);
    fsp.rm(lib.thumbPathFor(art.file, { size: art.size, mtimeMs: art.mtimeMs }), { force: true }).catch(() => {});
    lib.invalidateScan();
    return { ok: true, show: await detailOrNull(base), message: t('mut.imageDeleted'), messageKey: 'mut.imageDeleted' };
  }

  // ---------- catalog.xml ----------

  async function handleCatalog(body) {
    const { base, action } = body || {};
    if (!['fix', 'delete', 'create'].includes(action)) throw new HttpError(400, t('mut.invalidAction'));
    const show = await freshShow(base);
    const cat = show.catalog;
    const catPath = path.join(config.showsDir, cat.file);

    if (action === 'delete') {
      if (!cat.exists) throw new HttpError(404, t('mut.noCatalogToDelete'));
      await createBackup('delete-catalog', base, [cat.file], {});
      await fsp.unlink(catPath);
      lib.invalidateScan();
      return { ok: true, show: await detailOrNull(base), message: t('mut.catalogDeleted'), messageKey: 'mut.catalogDeleted' };
    }

    if (action === 'create') {
      if (cat.exists) throw new HttpError(409, t('mut.catalogExists'));
      const lines = ['<Catalog>', '  <Version>1.2</Version>'];
      for (const k of ['poster', 'landscape', 'fanart', 'banner']) {
        const a = show.arts[k];
        if (a.exists) lines.push(`  <${KIND_ELEMENT[k]}>${xmlEscape(`${config.containerShows}/${a.file}`)}</${KIND_ELEMENT[k]}>`);
      }
      lines.push('</Catalog>', '');
      await writeFileAtomic(catPath, lines.join('\n'));
      lib.invalidateScan();
      return { ok: true, show: await lib.getShowDetail(base), message: t('mut.catalogCreated'), messageKey: 'mut.catalogCreated' };
    }

    // fix
    if (!cat.exists) throw new HttpError(404, t('mut.noCatalogToFix'));
    if (!cat.valid) throw new HttpError(409, t('mut.catalogUnreadable'));
    const raw = await fsp.readFile(catPath, 'utf8');
    let xml = raw;
    const changes = [];
    for (const k of KINDS) {
      const tag = KIND_ELEMENT[k];
      const a = show.arts[k];
      if (a.exists) {
        const want = `${config.containerShows}/${a.file}`;
        const cur = extractElement(xml, tag);
        if (cur === null) { xml = setElement(xml, tag, want); changes.push(`+ ${tag}`); }
        else if (xmlDecode(cur).trim() !== want) { xml = setElement(xml, tag, want); changes.push(`~ ${tag}`); }
      } else {
        const cur = extractElement(xml, tag);
        if (cur !== null) {
          const v = xmlDecode(cur).trim();
          if (v.startsWith('/')) { xml = removeElement(xml, tag); changes.push(`- ${tag}`); }
        }
      }
    }
    if (xml !== raw) {
      await createBackup('fix-catalog', base, [cat.file], { changes });
      await writeFileAtomic(catPath, xml);
      lib.invalidateScan();
    }
    const messageKey = changes.length ? 'mut.catalogFixed' : 'mut.catalogAlreadyOk';
    const messageVars = changes.length ? { count: changes.length, s: changes.length > 1 ? 's' : '' } : undefined;
    return {
      ok: true,
      show: await lib.getShowDetail(base),
      changes,
      message: messageKey === 'mut.catalogFixed' ? t(messageKey, messageVars) : t(messageKey),
      messageKey,
      ...(messageVars ? { messageVars } : {}),
    };
  }

  return { handleUpload, handleImportUrl, handleDeleteArt, handleCatalog, backupStats };
}

module.exports = { createMutations };
