#!/usr/bin/env node
'use strict';

const http = require('http');
const fs = require('fs');
const fsp = fs.promises;
const path = require('path');
const { HttpError } = require('./lib/util');
const { t, translate, langFromRequest, runWithLang, systemLang } = require('./lib/i18n');
const { createAuth } = require('./lib/auth');
const { createLibrary } = require('./lib/library');
const { createMutations } = require('./lib/mutations');

const APP_DIR = __dirname;
const VERSION = '1.1.0';
const PUBLIC_DIR = path.join(APP_DIR, 'public');
const DATA_DIR = process.env.PORTAL_DATA_DIR ? path.resolve(process.env.PORTAL_DATA_DIR) : path.join(APP_DIR, 'data');
const CACHE_DIR = process.env.PORTAL_CACHE_DIR ? path.resolve(process.env.PORTAL_CACHE_DIR) : path.join(APP_DIR, 'cache');
const AUTH_FILE = path.join(DATA_DIR, 'auth.json');

const NPVR_CONFIG = process.env.NPVR_CONFIG || '/config';
const config = {
  host: process.env.HOST || '127.0.0.1',
  port: Number(process.env.PORT) || 8787,
  npvrConfig: NPVR_CONFIG,
  showsDir: path.join(NPVR_CONFIG, 'media', 'shows'),
  thumbsDir: path.join(NPVR_CONFIG, 'thumbs'),
  backupDir: path.join(NPVR_CONFIG, 'artwork-portal-backups'),
  containerShows: (process.env.NPVR_CONTAINER_SHOWS || '/config/media/shows').replace(/\/+$/, ''),
  nextpvrUrl: (process.env.NPVR_PUBLIC_URL || '').trim().replace(/\/+$/, ''),
  maxUploadBytes: Math.max(1, Number(process.env.MAX_UPLOAD_MB) || 25) * 1024 * 1024,
  tinyBytes: 2048,
  backupKeep: Math.max(5, Number(process.env.BACKUP_KEEP) || 80),
};

// Logs and CLI output follow PORTAL_LANG / system locale, not the client request language.
function logT(key, vars) {
  return translate(systemLang(process.env), key, vars);
}

const auth = createAuth({ authFile: AUTH_FILE, dataDir: DATA_DIR });
const lib = createLibrary(config, CACHE_DIR);
const mutations = createMutations(config, lib, CACHE_DIR, DATA_DIR);

const BASE_HEADERS = {
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
  'X-Frame-Options': 'DENY',
};

const STATIC_FILES = {
  '/': ['index.html', 'text/html; charset=utf-8'],
  '/index.html': ['index.html', 'text/html; charset=utf-8'],
  '/i18n.js': ['i18n.js', 'application/javascript; charset=utf-8'],
  '/common.js': ['common.js', 'application/javascript; charset=utf-8'],
  '/detail.js': ['detail.js', 'application/javascript; charset=utf-8'],
  '/app.js': ['app.js', 'application/javascript; charset=utf-8'],
  '/style.css': ['style.css', 'text/css; charset=utf-8'],
  '/favicon.svg': ['favicon.svg', 'image/svg+xml'],
};

// ---------- CLI ----------

async function cliSetPassword(pw) {
  if (!pw) {
    console.error(t('cli.setPassword.missing'));
    process.exit(1);
  }
  try {
    await auth.setPassword(pw);
    console.log(t('cli.setPassword.saved', { file: AUTH_FILE }));
    console.log(t('cli.setPassword.immediate'));
    process.exit(0);
  } catch (e) {
    console.error(t('cli.error', { message: e.message }));
    process.exit(1);
  }
}

// ---------- helpers HTTP ----------

function sendJson(res, status, obj) {
  if (res.writableEnded) return;
  const body = Buffer.from(JSON.stringify(obj));
  res.writeHead(status, {
    ...BASE_HEADERS,
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': body.length,
    'Cache-Control': 'no-store',
  });
  res.end(body);
}

function readBody(req, limit, tooLargeMessage) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    let done = false;
    const fail = (err) => {
      if (done) return;
      done = true;
      if (req.headers['content-length'] === undefined) req.pause();
      reject(err);
    };
    req.on('data', (c) => {
      if (done) return;
      size += c.length;
      if (size > limit) {
        fail(new HttpError(413, tooLargeMessage || t('http.tooLarge')));
        return;
      }
      chunks.push(c);
    });
    req.on('end', () => {
      if (done) return;
      done = true;
      resolve(Buffer.concat(chunks));
    });
    req.on('error', fail);
    req.on('aborted', () => fail(new HttpError(400, t('http.aborted'))));
  });
}

async function readJson(req) {
  const buf = await readBody(req, 128 * 1024);
  if (!buf.length) return {};
  try {
    const v = JSON.parse(buf.toString('utf8'));
    return v && typeof v === 'object' ? v : {};
  } catch (_) {
    throw new HttpError(400, t('http.invalidJson'));
  }
}

function checkCsrf(req) {
  if (req.headers['x-portal-action'] !== '1') throw new HttpError(403, t('http.csrfMissing'));
  const origin = req.headers.origin;
  if (origin) {
    let host = null;
    try { host = new URL(origin).host; } catch (_) { host = null; }
    if (host !== req.headers.host) throw new HttpError(403, t('http.badOrigin'));
  }
}

function requireAuth(req) {
  if (!auth.isAuthed(req)) throw new HttpError(401, t('http.authRequired'));
}

// ---------- API handlers ----------

async function handleLogin(req, res) {
  if (!auth.readAuth()) {
    throw new HttpError(503, t('auth.noPasswordConfigured'));
  }
  const ip = auth.clientIp(req);
  const entry = auth.checkRate(ip);
  const body = await readJson(req);
  const pw = typeof body.password === 'string' ? body.password : '';
  await new Promise((r) => setTimeout(r, 250));
  if (!pw || !auth.verifyPassword(pw)) {
    entry.count++;
    console.warn(logT('log.badLogin', { ip, count: entry.count }));
    throw new HttpError(401, t('auth.incorrectPassword'));
  }
  auth.attempts.delete(ip);
  res.setHeader('Set-Cookie', auth.sessionCookie(req));
  console.log(logT('log.goodLogin', { ip }));
  return sendJson(res, 200, { ok: true });
}

async function handleStatus(url) {
  let stats = null, error = null;
  try {
    const scan = await lib.getScan(url.searchParams.get('refresh') === '1');
    stats = scan.stats;
  } catch (e) {
    error = e.message;
  }
  let backups = { count: 0, bytes: 0 };
  try { backups = await mutations.backupStats(); } catch (_) { /* ignore */ }
  return {
    version: VERSION,
    nextpvrUrl: config.nextpvrUrl,
    showsDir: config.showsDir,
    thumbsDir: config.thumbsDir,
    containerShows: config.containerShows,
    maxUploadBytes: config.maxUploadBytes,
    tinyBytes: config.tinyBytes,
    backups,
    stats,
    error,
    scannedAt: Date.now(),
  };
}

// ---------- routeur ----------

async function handleApi(req, res, url, p) {
  const method = req.method || 'GET';

  if (p === '/api/login' && method === 'POST') return handleLogin(req, res);
  if (p === '/api/logout' && method === 'POST') {
    res.setHeader('Set-Cookie', auth.clearCookie(req));
    return sendJson(res, 200, { ok: true });
  }
  if (p === '/api/me' && method === 'GET') {
    return sendJson(res, 200, { authed: auth.isAuthed(req), configured: !!auth.readAuth() });
  }

  requireAuth(req);

  if (method === 'GET' || method === 'HEAD') {
    if (p === '/api/status') return sendJson(res, 200, await handleStatus(url));
    if (p === '/api/shows') return sendJson(res, 200, await lib.handleShows(url));
    if (p === '/api/show') return sendJson(res, 200, await lib.handleShow(url));
    if (p === '/api/art') return lib.serveArt(req, res, url);
    throw new HttpError(404, t('error.unknownEndpoint'));
  }

  if (method === 'POST') {
    checkCsrf(req);
    if (p === '/api/art') {
      const declared = Number(req.headers['content-length'] || 0);
      const maxMb = Math.round(config.maxUploadBytes / 1048576);
      const tooLarge = t('mut.fileTooLarge', { mb: maxMb });
      if (declared && declared > config.maxUploadBytes) {
        throw new HttpError(413, tooLarge);
      }
      const buf = await readBody(req, config.maxUploadBytes, tooLarge);
      const base = url.searchParams.get('base') || '';
      const kind = url.searchParams.get('kind') || '';
      const result = await mutations.handleUpload(req, url, buf);
      console.log(`[upload] ${base} (${kind}) ${buf.length} ${logT('log.bytes')} → ${logT(result.messageKey)}${result.catalogUpdated ? ' + catalog' : ''}`);
      return sendJson(res, 200, result);
    }
    if (p === '/api/art/from-url') {
      const body = await readJson(req);
      const result = await mutations.handleImportUrl(body);
      console.log(`[import-url] ${body.base} (${body.kind}) ← ${String(body.url || '').slice(0, 160)} → ${logT(result.messageKey)}`);
      return sendJson(res, 200, result);
    }
    if (p === '/api/art/delete') {
      const result = await mutations.handleDeleteArt(await readJson(req));
      console.log(`[delete-art] ${result.show ? result.show.base : logT('log.lastFileDeleted')}`);
      return sendJson(res, 200, result);
    }
    if (p === '/api/catalog') {
      const body = await readJson(req);
      const result = await mutations.handleCatalog(body);
      console.log(`[catalog:${body.action}] ${body.base} → ${logT(result.messageKey, result.messageVars)}`);
      return sendJson(res, 200, result);
    }
    if (p === '/api/cache/clear') {
      const result = await lib.handleClearCache();
      console.log(`[cache] ${logT(result.messageKey, result.messageVars)}`);
      return sendJson(res, 200, result);
    }
    throw new HttpError(404, t('error.unknownEndpoint'));
  }

  throw new HttpError(405, t('error.methodNotAllowed'));
}

async function serveStatic(req, res, p) {
  const entry = STATIC_FILES[p];
  if (!entry) { res.writeHead(404, { ...BASE_HEADERS, 'Content-Type': 'text/plain; charset=utf-8' }); res.end('Not found'); return; }
  if (req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(405, { ...BASE_HEADERS, 'Content-Type': 'text/plain; charset=utf-8' }); res.end('Method not allowed'); return; }
  let body;
  try { body = await fsp.readFile(path.join(PUBLIC_DIR, entry[0])); } catch (_) {
    res.writeHead(404, { ...BASE_HEADERS, 'Content-Type': 'text/plain; charset=utf-8' }); res.end('Not found'); return;
  }
  const headers = {
    ...BASE_HEADERS,
    'Content-Type': entry[1],
    'Content-Length': body.length,
    'Cache-Control': 'no-cache',
  };
  if (entry[0] === 'index.html') {
    headers['Content-Security-Policy'] = "default-src 'self'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; script-src 'self'; connect-src 'self'; font-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'";
  }
  res.writeHead(200, headers);
  res.end(req.method === 'HEAD' ? undefined : body);
}

async function handleRequest(req, res) {
  const started = Date.now();
  let url;
  try {
    url = new URL(req.url, 'http://portal.local');
  } catch (_) {
    res.writeHead(400, { ...BASE_HEADERS }); res.end(); return;
  }
  try {
    if (url.pathname.startsWith('/api/')) await handleApi(req, res, url, url.pathname);
    else await serveStatic(req, res, url.pathname);
  } catch (e) {
    const status = e instanceof HttpError ? e.status : 500;
    const message = e instanceof HttpError ? e.message : t('error.internal');
    if (status >= 500) console.error('[error]', req.method, url.pathname, e);
    if (!res.headersSent) {
      if (status === 413) res.setHeader('Connection', 'close');
      sendJson(res, status, { error: message });
    } else {
      res.destroy();
    }
  } finally {
    const m = req.method;
    if (m !== 'GET' && m !== 'HEAD' && !url.pathname.startsWith('/api/art')) {
      // journalisation légère des actions
      if (res.statusCode >= 400) console.warn(`[http] ${m} ${url.pathname} → ${res.statusCode} (${Date.now() - started} ms)`);
    }
  }
}

const server = http.createServer((req, res) => {
  runWithLang(langFromRequest(req), () => handleRequest(req, res));
});

server.on('clientError', (err, socket) => {
  try { socket.end('HTTP/1.1 400 Bad Request\r\n\r\n'); } catch (_) { /* ignore */ }
});

// ---------- démarrage ----------

async function main() {
  const args = process.argv.slice(2);
  if (args[0] === '--set-password') {
    await cliSetPassword(args[1]);
    return;
  }
  if (args[0] === '--help' || args[0] === '-h') {
    console.log(t('cli.usage'));
    console.log(`[portal] ${t('cli.help.vars')}`);
    process.exit(0);
  }
  await fsp.mkdir(DATA_DIR, { recursive: true, mode: 0o700 }).catch(() => {});
  await fsp.mkdir(path.join(CACHE_DIR, 'thumbs'), { recursive: true }).catch(() => {});
  if (!auth.readAuth()) {
    console.warn(`[auth] ${t('log.noPassword1', { file: AUTH_FILE })}`);
    console.warn(`[auth] ${t('log.noPassword2')}`);
    console.warn(`[auth]   ${t('log.noPassword3')}`);
  }
  server.listen(config.port, config.host, () => {
    console.log(`[portal] ${t('log.started', { version: VERSION, host: config.host, port: config.port })}`);
    console.log(`[portal] ${t('log.showsDir', { dir: config.showsDir })}`);
    console.log(`[portal] ${t('log.backupDir', { dir: config.backupDir })}`);
    console.log(`[portal] ${t('log.nextpvrUrl', { url: config.nextpvrUrl || t('log.linkUnset') })}`);
  });
}

process.on('SIGTERM', () => { server.close(() => process.exit(0)); setTimeout(() => process.exit(0), 2000).unref(); });
process.on('SIGINT', () => { server.close(() => process.exit(0)); setTimeout(() => process.exit(0), 2000).unref(); });
process.on('uncaughtException', (e) => { console.error('[uncaught]', e); });
process.on('unhandledRejection', (e) => { console.error('[unhandled]', e); });

if (require.main === module) {
  runWithLang(systemLang(process.env), () => main().catch((e) => { console.error(e); process.exit(1); }));
}

module.exports = { config, server };
