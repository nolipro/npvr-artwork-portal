'use strict';

const fs = require('fs');
const fsp = fs.promises;
const path = require('path');
const crypto = require('crypto');
const { HttpError } = require('./util');

const COOKIE = 'npvr_portal_session';
const SESSION_TTL_MS = 30 * 24 * 3600 * 1000;

function createAuth({ authFile, dataDir }) {
  let cached = { mtimeMs: 0, data: null };

  function readAuth() {
    try {
      const st = fs.statSync(authFile);
      if (!cached.data || cached.mtimeMs !== st.mtimeMs) {
        cached = { mtimeMs: st.mtimeMs, data: JSON.parse(fs.readFileSync(authFile, 'utf8')) };
      }
      return cached.data;
    } catch (_) {
      return null;
    }
  }

  function hashPassword(password, saltHex) {
    return crypto.scryptSync(password, Buffer.from(saltHex, 'hex'), 64).toString('hex');
  }

  function verifyPassword(password) {
    const auth = readAuth();
    if (!auth || !auth.passwordHash || !auth.salt) return false;
    let got, want;
    try {
      got = Buffer.from(hashPassword(password, auth.salt), 'hex');
      want = Buffer.from(auth.passwordHash, 'hex');
    } catch (_) {
      return false;
    }
    return got.length === want.length && crypto.timingSafeEqual(got, want);
  }

  async function setPassword(password) {
    if (!password || password.length < 10) {
      throw new Error('Mot de passe trop court (10 caractères minimum).');
    }
    await fsp.mkdir(dataDir, { recursive: true, mode: 0o700 });
    let existing = null;
    try { existing = JSON.parse(await fsp.readFile(authFile, 'utf8')); } catch (_) { /* nouveau */ }
    const salt = crypto.randomBytes(16).toString('hex');
    const doc = {
      passwordHash: hashPassword(password, salt),
      salt,
      sessionSecret: (existing && existing.sessionSecret) || crypto.randomBytes(32).toString('hex'),
      createdAt: (existing && existing.createdAt) || new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    await fsp.writeFile(authFile, JSON.stringify(doc, null, 2) + '\n', { mode: 0o600 });
    await fsp.chmod(authFile, 0o600).catch(() => {});
    cached = { mtimeMs: 0, data: null };
    return doc;
  }

  function parseCookies(req) {
    const out = {};
    const raw = req.headers.cookie || '';
    for (const part of raw.split(';')) {
      const i = part.indexOf('=');
      if (i < 0) continue;
      const k = part.slice(0, i).trim();
      if (k) out[k] = decodeURIComponent(part.slice(i + 1).trim());
    }
    return out;
  }

  function sign(auth, exp) {
    return crypto.createHmac('sha256', auth.sessionSecret).update(String(exp)).digest('hex');
  }

  function isAuthed(req) {
    const auth = readAuth();
    if (!auth || !auth.sessionSecret) return false;
    const raw = parseCookies(req)[COOKIE];
    if (!raw) return false;
    const dot = raw.indexOf('.');
    if (dot < 1) return false;
    const exp = Number(raw.slice(0, dot));
    const sig = raw.slice(dot + 1);
    if (!Number.isFinite(exp) || exp < Date.now()) return false;
    const want = sign(auth, exp);
    const a = Buffer.from(sig, 'utf8');
    const b = Buffer.from(want, 'utf8');
    return a.length === b.length && crypto.timingSafeEqual(a, b);
  }

  function isSecureRequest(req) {
    return req.headers['x-forwarded-proto'] === 'https' || process.env.COOKIE_SECURE === '1';
  }

  function sessionCookie(req) {
    const auth = readAuth();
    if (!auth || !auth.sessionSecret) throw new HttpError(503, 'Authentification non configurée');
    const exp = Date.now() + SESSION_TTL_MS;
    const value = `${exp}.${sign(auth, exp)}`;
    return `${COOKIE}=${value}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${Math.floor(SESSION_TTL_MS / 1000)}${isSecureRequest(req) ? '; Secure' : ''}`;
  }

  function clearCookie(req) {
    return `${COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${isSecureRequest(req) ? '; Secure' : ''}`;
  }

  // Limitation des tentatives de connexion : 10 échecs / 10 minutes par IP.
  const attempts = new Map();
  function clientIp(req) {
    return String(req.headers['cf-connecting-ip'] || (req.headers['x-forwarded-for'] || '').split(',')[0].trim() || (req.socket && req.socket.remoteAddress) || 'inconnu');
  }
  function checkRate(ip) {
    const now = Date.now();
    let e = attempts.get(ip);
    if (!e || e.resetAt < now) {
      e = { count: 0, resetAt: now + 10 * 60 * 1000 };
      if (attempts.size > 2000) attempts.clear();
      attempts.set(ip, e);
    }
    if (e.count >= 10) {
      const mins = Math.max(1, Math.ceil((e.resetAt - now) / 60000));
      throw new HttpError(429, `Trop de tentatives. Réessayez dans ${mins} minute${mins > 1 ? 's' : ''}.`);
    }
    return e;
  }

  return { readAuth, verifyPassword, setPassword, isAuthed, sessionCookie, clearCookie, clientIp, checkRate, attempts, parseCookies, COOKIE };
}

module.exports = { createAuth };
