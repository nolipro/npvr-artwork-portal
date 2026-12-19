'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const net = require('node:net');
const { spawn, spawnSync } = require('node:child_process');

const ROOT = path.join(__dirname, '..');
const PASSWORD = 'test-password-1234';

function freePort() {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.on('error', reject);
    srv.listen(0, '127.0.0.1', () => {
      const { port } = srv.address();
      srv.close(() => resolve(port));
    });
  });
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

test('serveur HTTP : auth, statut, protection CSRF, catalogue', async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'npvr-portal-e2e-'));
  const configDir = path.join(root, 'config');
  const showsDir = path.join(configDir, 'media', 'shows');
  const dataDir = path.join(root, 'data');
  const cacheDir = path.join(root, 'cache');
  fs.mkdirSync(showsDir, { recursive: true });
  fs.writeFileSync(path.join(showsDir, 'Demo_12345678.jpg'), Buffer.alloc(4096, 0xff));

  const port = await freePort();
  const env = {
    ...process.env,
    HOST: '127.0.0.1',
    PORT: String(port),
    NPVR_CONFIG: configDir,
    NPVR_CONTAINER_SHOWS: '/config/media/shows',
    NPVR_PUBLIC_URL: '',
    PORTAL_DATA_DIR: dataDir,
    PORTAL_CACHE_DIR: cacheDir,
    PORTAL_LANG: 'fr',
  };
  const base = `http://127.0.0.1:${port}`;

  const cli = spawnSync(process.execPath, ['server.js', '--set-password', PASSWORD], { cwd: ROOT, env, encoding: 'utf8' });
  assert.equal(cli.status, 0, cli.stderr);
  assert.match(cli.stdout, /Mot de passe enregistré/);

  // CLI en anglais via PORTAL_LANG
  const helpEn = spawnSync(process.execPath, ['server.js', '--help'], { cwd: ROOT, env: { ...env, PORTAL_LANG: 'en' }, encoding: 'utf8' });
  assert.equal(helpEn.status, 0, helpEn.stderr);
  assert.match(helpEn.stdout, /Usage: node server\.js/);
  assert.match(helpEn.stdout, /PORTAL_LANG/);

  const child = spawn(process.execPath, ['server.js'], { cwd: ROOT, env, stdio: ['ignore', 'pipe', 'pipe'] });
  let stderr = '';
  child.stderr.on('data', (d) => { stderr += d; });

  try {
    let up = false;
    for (let i = 0; i < 60 && !up; i++) {
      try {
        const r = await fetch(`${base}/api/me`);
        if (r.ok) up = true;
      } catch (_) { await sleep(100); }
    }
    assert.ok(up, `serveur non démarré: ${stderr}`);

    // Page d'accueil neutre (aucune URL personnelle codée en dur)
    const html = await (await fetch(`${base}/`)).text();
    assert.match(html, /Gestion des artworks NextPVR/);
    assert.match(html, /data-lang-toggle/);
    assert.match(html, /src="\/i18n\.js"/);
    assert.doesNotMatch(html, /href="https?:\/\//);

    // Script de traduction servi
    const i18nScript = await fetch(`${base}/i18n.js`);
    assert.equal(i18nScript.status, 200);
    assert.match(await i18nScript.text(), /npvr_portal_lang/);

    // État non connecté
    const me = await (await fetch(`${base}/api/me`)).json();
    assert.equal(me.authed, false);
    assert.equal(me.configured, true);

    // Mauvais mot de passe (message anglais via X-Portal-Lang)
    const bad = await fetch(`${base}/api/login`, {
      method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Portal-Lang': 'en' },
      body: JSON.stringify({ password: 'incorrect-password' }),
    });
    assert.equal(bad.status, 401);
    assert.equal((await bad.json()).error, 'Incorrect password');

    // Connexion
    const login = await fetch(`${base}/api/login`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ password: PASSWORD }),
    });
    assert.equal(login.status, 200);
    const cookie = login.headers.get('set-cookie').split(';')[0];
    assert.match(cookie, /^npvr_portal_session=/);

    // Statut authentifié
    const statusRes = await fetch(`${base}/api/status`, { headers: { cookie } });
    assert.equal(statusRes.status, 200);
    const status = await statusRes.json();
    assert.equal(status.version, '1.1.0');
    assert.equal(status.nextpvrUrl, '');
    assert.equal(status.stats.shows, 1);
    assert.equal(status.stats.images, 1);

    // Fiche détail : pas de lien NextPVR si NPVR_PUBLIC_URL est vide
    const showRes = await fetch(`${base}/api/show?base=Demo_12345678`, { headers: { cookie } });
    const show = await showRes.json();
    assert.equal(show.show.nextpvrUrl, '');

    // POST sans session → 401 ; sans en-tête CSRF → 403
    const noAuth = await fetch(`${base}/api/catalog`, {
      method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Portal-Action': '1' },
      body: JSON.stringify({ base: 'Demo_12345678', action: 'create' }),
    });
    assert.equal(noAuth.status, 401);
    const noCsrf = await fetch(`${base}/api/catalog`, {
      method: 'POST', headers: { 'Content-Type': 'application/json', cookie },
      body: JSON.stringify({ base: 'Demo_12345678', action: 'create' }),
    });
    assert.equal(noCsrf.status, 403);

    // Import URL sans URL : erreur localisée en anglais
    const missingUrl = await fetch(`${base}/api/art/from-url`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', cookie, 'X-Portal-Action': '1', 'X-Portal-Lang': 'en' },
      body: JSON.stringify({ base: 'Demo_12345678', kind: 'poster', url: '' }),
    });
    assert.equal(missingUrl.status, 400);
    assert.equal((await missingUrl.json()).error, 'Missing URL');

    // Création de catalog.xml via API (message anglais)
    const createRes = await fetch(`${base}/api/catalog`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', cookie, 'X-Portal-Action': '1', 'X-Portal-Lang': 'en' },
      body: JSON.stringify({ base: 'Demo_12345678', action: 'create' }),
    });
    assert.equal(createRes.status, 200);
    const created = await createRes.json();
    assert.equal(created.ok, true);
    assert.equal(created.message, 'Minimal catalog.xml created');
    assert.equal(fs.existsSync(path.join(showsDir, 'Demo_12345678-catalog.xml')), true);

    // Même action en français via Accept-Language : conflit localisé
    const againRes = await fetch(`${base}/api/catalog`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', cookie, 'X-Portal-Action': '1', 'Accept-Language': 'fr-FR,fr;q=0.9' },
      body: JSON.stringify({ base: 'Demo_12345678', action: 'create' }),
    });
    assert.equal(againRes.status, 409);
    assert.match((await againRes.json()).error, /existe déjà/);

    // Déconnexion : le cookie de session est effacé côté navigateur
    const logout = await fetch(`${base}/api/logout`, { method: 'POST', headers: { cookie, 'X-Portal-Action': '1' } });
    assert.equal(logout.status, 200);
    assert.match(logout.headers.get('set-cookie') || '', /^npvr_portal_session=;.*Max-Age=0/);
  } finally {
    child.kill('SIGTERM');
    await Promise.race([new Promise((r) => child.on('exit', r)), sleep(3000)]);
    try { child.kill('SIGKILL'); } catch (_) { /* déjà arrêté */ }
    fs.rmSync(root, { recursive: true, force: true });
  }
});
