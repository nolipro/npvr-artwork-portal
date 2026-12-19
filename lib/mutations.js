'use strict';

const fs = require('fs');
const fsp = fs.promises;
const path = require('path');
const crypto = require('crypto');
const {
  HttpError, imageInfo, detectImage, convertToJpeg, writeFileAtomic,
  setElement, removeElement, extractElement, xmlDecode, xmlEscape,
} = require('./util');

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
    if (!KINDS.includes(kind)) throw new HttpError(400, 'Type d’artwork invalide');
    if (buf.length > config.maxUploadBytes) throw new HttpError(413, `Fichier trop volumineux (max ${Math.round(config.maxUploadBytes / 1048576)} Mo)`);
    if (buf.length < 100) throw new HttpError(400, 'Fichier vide ou invalide');
    const det = detectImage(buf);
    if (!det) throw new HttpError(415, 'Format non reconnu. Utilisez JPEG, PNG, WebP, GIF ou HEIC.');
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
        if (!info) throw new HttpError(415, 'Image JPEG illisible ou corrompue');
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
        warning = 'Image enregistrée, mais catalog.xml est illisible et n’a pas été modifié.';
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
      return {
        ok: true,
        show: updated,
        message: source === 'url'
          ? (existingFile ? 'Image remplacée depuis l’URL' : 'Image ajoutée depuis l’URL')
          : (existingFile ? 'Image remplacée' : 'Image ajoutée'),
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
    if (e && e.name === 'TimeoutError') return 'délai dépassé (25 s)';
    const code = (e && e.cause && e.cause.code) || null;
    const causeMsg = e && e.cause && e.cause.message;
    if (!code && causeMsg === 'bad port') return 'port non autorisé';
    const known = {
      ECONNREFUSED: 'connexion refusée',
      ENOTFOUND: 'hôte introuvable',
      ETIMEDOUT: 'délai dépassé',
      ECONNRESET: 'connexion réinitialisée',
      EAI_AGAIN: 'DNS temporairement indisponible',
      EHOSTUNREACH: 'hôte injoignable',
      ENETUNREACH: 'réseau injoignable',
      CERT_HAS_EXPIRED: 'certificat TLS expiré',
      DEPTH_ZERO_SELF_SIGNED_CERT: 'certificat TLS auto-signé',
      SELF_SIGNED_CERT_IN_CHAIN: 'certificat TLS auto-signé',
      UNABLE_TO_VERIFY_LEAF_SIGNATURE: 'certificat TLS invalide',
      ERR_TLS_CERT_ALTNAME_INVALID: 'certificat TLS ne correspondant pas à l’hôte',
    };
    return (code && known[code]) || code || (e && e.message) || 'erreur réseau';
  }

  async function fetchRemoteImage(rawUrl) {
    const input = String(rawUrl || '').trim();
    if (!input) throw new HttpError(400, 'URL manquante');
    if (input.length > MAX_URL_LENGTH) throw new HttpError(400, 'URL trop longue');
    let current;
    try { current = new URL(input); } catch (_) { throw new HttpError(400, 'URL invalide (exemple : https://exemple.com/affiche.jpg)'); }
    if (current.protocol !== 'http:' && current.protocol !== 'https:') throw new HttpError(400, 'Seules les URL http:// et https:// sont acceptées');
    const maxBytes = config.maxUploadBytes;
    const maxLabel = `${Math.round(maxBytes / 1048576)} Mo`;
    const signal = AbortSignal.timeout(FETCH_TIMEOUT_MS);
    for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
      let res;
      try {
        res = await fetch(current.href, {
          redirect: 'manual',
          signal,
          headers: { 'User-Agent': 'NPVR-Artwork-Portal/1.0', 'Accept': 'image/*,*/*;q=0.8' },
        });
      } catch (e) {
        throw new HttpError(502, `Téléchargement impossible : ${networkReason(e)}`);
      }
      if ([301, 302, 303, 307, 308].includes(res.status)) {
        const loc = res.headers.get('location');
        try { if (res.body) await res.body.cancel(); } catch (_) { /* ignore */ }
        if (!loc) throw new HttpError(502, 'Redirection distante sans destination');
        if (hop === MAX_REDIRECTS) throw new HttpError(502, 'Trop de redirections');
        let next;
        try { next = new URL(loc, current); } catch (_) { throw new HttpError(502, 'Redirection distante invalide'); }
        if (next.protocol !== 'http:' && next.protocol !== 'https:') throw new HttpError(400, 'Redirection vers un protocole non autorisé');
        current = next;
        continue;
      }
      if (!res.ok) {
        try { if (res.body) await res.body.cancel(); } catch (_) { /* ignore */ }
        throw new HttpError(502, `Le serveur distant a répondu ${res.status}${res.statusText ? ' ' + res.statusText : ''}`);
      }
      const declared = Number(res.headers.get('content-length') || 0);
      if (declared && declared > maxBytes) {
        try { if (res.body) await res.body.cancel(); } catch (_) { /* ignore */ }
        throw new HttpError(413, `Image distante trop volumineuse (max ${maxLabel})`);
      }
      const chunks = [];
      let total = 0;
      try {
        for await (const chunk of res.body) {
          total += chunk.length;
          if (total > maxBytes) {
            try { await res.body.cancel(); } catch (_) { /* ignore */ }
            throw new HttpError(413, `Image distante trop volumineuse (max ${maxLabel})`);
          }
          chunks.push(Buffer.from(chunk));
        }
      } catch (e) {
        if (e instanceof HttpError) throw e;
        throw new HttpError(502, `Téléchargement interrompu : ${networkReason(e)}`);
      }
      return Buffer.concat(chunks);
    }
    throw new HttpError(502, 'Trop de redirections');
  }

  async function handleImportUrl(body) {
    const { base, kind } = body || {};
    const url = body && typeof body.url === 'string' ? body.url.trim() : '';
    if (!KINDS.includes(kind)) throw new HttpError(400, 'Type d’artwork invalide');
    if (!url) throw new HttpError(400, 'URL manquante');
    // Vérifie que l’œuvre existe avant de lancer le téléchargement.
    await freshShow(base);
    const buf = await fetchRemoteImage(url);
    if (!buf.length) throw new HttpError(400, 'Fichier téléchargé vide');
    if (!detectImage(buf)) throw new HttpError(415, 'L’URL ne pointe pas vers une image reconnue (JPEG, PNG, WebP, GIF ou HEIC)');
    if (buf.length < 100) throw new HttpError(400, 'Image téléchargée vide ou trop petite');
    return importImageBuffer(base, kind, buf, 'url');
  }

  // ---------- delete artwork ----------

  async function handleDeleteArt(body) {
    const { base, kind } = body || {};
    if (!KINDS.includes(kind)) throw new HttpError(400, 'Type d’artwork invalide');
    const show = await freshShow(base);
    const art = show.arts[kind];
    if (!art.exists) throw new HttpError(404, 'Aucune image à supprimer pour ce type');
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
    return { ok: true, show: await detailOrNull(base), message: 'Image supprimée (sauvegarde créée)' };
  }

  // ---------- catalog.xml ----------

  async function handleCatalog(body) {
    const { base, action } = body || {};
    if (!['fix', 'delete', 'create'].includes(action)) throw new HttpError(400, 'Action invalide');
    const show = await freshShow(base);
    const cat = show.catalog;
    const catPath = path.join(config.showsDir, cat.file);

    if (action === 'delete') {
      if (!cat.exists) throw new HttpError(404, 'Aucun catalog.xml à supprimer');
      await createBackup('delete-catalog', base, [cat.file], {});
      await fsp.unlink(catPath);
      lib.invalidateScan();
      return { ok: true, show: await detailOrNull(base), message: 'catalog.xml supprimé — NextPVR le régénérera' };
    }

    if (action === 'create') {
      if (cat.exists) throw new HttpError(409, 'Un catalog.xml existe déjà pour cette œuvre');
      const lines = ['<Catalog>', '  <Version>1.2</Version>'];
      for (const k of ['poster', 'landscape', 'fanart', 'banner']) {
        const a = show.arts[k];
        if (a.exists) lines.push(`  <${KIND_ELEMENT[k]}>${xmlEscape(`${config.containerShows}/${a.file}`)}</${KIND_ELEMENT[k]}>`);
      }
      lines.push('</Catalog>', '');
      await writeFileAtomic(catPath, lines.join('\n'));
      lib.invalidateScan();
      return { ok: true, show: await lib.getShowDetail(base), message: 'catalog.xml minimal créé' };
    }

    // fix
    if (!cat.exists) throw new HttpError(404, 'Aucun catalog.xml à réparer');
    if (!cat.valid) throw new HttpError(409, 'catalog.xml est illisible. Supprimez-le pour que NextPVR le régénère.');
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
    return {
      ok: true,
      show: await lib.getShowDetail(base),
      changes,
      message: changes.length ? `Catalog réparé (${changes.length} modification${changes.length > 1 ? 's' : ''})` : 'Catalog déjà cohérent',
    };
  }

  return { handleUpload, handleImportUrl, handleDeleteArt, handleCatalog, backupStats };
}

module.exports = { createMutations };
