'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const fsp = fs.promises;
const os = require('node:os');
const path = require('node:path');

const {
  detectImage, parseCatalog, setElement, removeElement, extractElement,
  xmlEscape, xmlDecode, writeFileAtomic,
} = require('../lib/util');
const { createAuth } = require('../lib/auth');
const { createLibrary, titleOf } = require('../lib/library');
const { createMutations } = require('../lib/mutations');
const {
  MESSAGES, normalizeLang, langFromRequest, systemLang, runWithLang, translate, t,
} = require('../lib/i18n');
const frontI18n = require('../public/i18n.js');

function tmpDir(prefix = 'npvr-portal-test-') {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

function buff(str, len = 24) {
  return Buffer.concat([Buffer.from(str, 'latin1'), Buffer.alloc(Math.max(0, len - str.length))]);
}

// ---------- util ----------

test('detectImage reconnaît les formats pris en charge', () => {
  assert.deepEqual(detectImage(buff('\xff\xd8\xff\xe0')), { mime: 'image/jpeg', ext: 'jpg', jpeg: true });
  assert.equal(detectImage(buff('\x89PNG\r\n\x1a\n')).mime, 'image/png');
  assert.equal(detectImage(buff('GIF89a')).mime, 'image/gif');
  assert.equal(detectImage(buff('RIFF\x00\x00\x00\x00WEBP')).mime, 'image/webp');
  assert.equal(detectImage(buff('\x00\x00\x00\x18ftypheic')).mime, 'image/heic');
  assert.equal(detectImage(buff('\x00\x00\x00\x18ftypavif')).mime, 'image/heic');
  assert.equal(detectImage(buff('hello world, not an image')), null);
  assert.equal(detectImage(Buffer.from('short')), null);
  assert.equal(detectImage(null), null);
});

test('XML catalog : lecture, écriture, suppression et échappement', () => {
  const raw = '<Catalog>\r\n  <Version>1.2</Version>\r\n  <Poster>/config/media/shows/Old.jpg</Poster>\r\n' +
    '  <FanArt>/config/media/shows/Old.fanart.jpg</FanArt>\r\n  <Description>A &amp; B</Description>\r\n</Catalog>\r\n';
  const parsed = parseCatalog(raw);
  assert.equal(parsed.valid, true);
  assert.equal(parsed.info.version, '1.2');
  assert.equal(parsed.info.poster, '/config/media/shows/Old.jpg');
  assert.equal(parsed.info.description, 'A & B');

  assert.equal(xmlDecode(xmlEscape('A & B <C> "D"')), 'A & B <C> "D"');
  assert.equal(xmlDecode('&#x41;'), 'A');

  let xml = setElement(raw, 'Poster', '/config/media/shows/A & B.jpg');
  assert.equal(xmlDecode(extractElement(xml, 'Poster')).trim(), '/config/media/shows/A & B.jpg');
  xml = setElement(xml, 'Banner', '/config/media/shows/A.banner.jpg');
  assert.match(xml, /<Banner>\/config\/media\/shows\/A\.banner\.jpg<\/Banner>/);
  xml = removeElement(xml, 'FanArt');
  assert.equal(extractElement(xml, 'FanArt'), null);
  assert.match(xml, /<Poster>\/config\/media\/shows\/A &amp; B\.jpg<\/Poster>/);

  assert.equal(parseCatalog('not xml').valid, false);
  assert.equal(parseCatalog('<Catalog><Poster>x</Poster></Catalog>').valid, false);
  assert.equal(parseCatalog('').valid, false);
  assert.equal(parseCatalog('<Catalog>\n  <Version>1.2</Version>\n').valid, false);
});

test('i18n : dictionnaires FR/EN complets et sélection de langue', () => {
  const frKeys = Object.keys(MESSAGES.fr).sort();
  const enKeys = Object.keys(MESSAGES.en).sort();
  assert.deepEqual(enKeys, frKeys);
  for (const k of frKeys) {
    assert.ok(MESSAGES.fr[k].length > 0, `message fr vide: ${k}`);
    assert.ok(MESSAGES.en[k].length > 0, `message en vide: ${k}`);
  }

  const fFrontKeys = Object.keys(frontI18n.DICT.fr).sort();
  const eFrontKeys = Object.keys(frontI18n.DICT.en).sort();
  assert.deepEqual(eFrontKeys, fFrontKeys);
  for (const k of fFrontKeys) {
    assert.ok(frontI18n.DICT.fr[k].length > 0, `message front fr vide: ${k}`);
    assert.ok(frontI18n.DICT.en[k].length > 0, `message front en vide: ${k}`);
  }

  assert.equal(normalizeLang('fr-CA'), 'fr');
  assert.equal(normalizeLang('en-GB'), 'en');
  assert.equal(normalizeLang('de-DE'), null);
  assert.equal(langFromRequest({ headers: { 'x-portal-lang': 'en' } }), 'en');
  assert.equal(langFromRequest({ headers: { 'accept-language': 'en-US,en;q=0.9,fr;q=0.8' } }), 'en');
  assert.equal(langFromRequest({ headers: { 'accept-language': 'fr-FR,fr;q=0.9' } }), 'fr');
  assert.equal(langFromRequest({ headers: {} }), 'fr');

  assert.equal(systemLang({ PORTAL_LANG: 'en' }), 'en');
  assert.equal(systemLang({ LANG: 'fr_FR.UTF-8' }), 'fr');
  assert.equal(systemLang({}), 'en');

  assert.equal(t('auth.incorrectPassword'), 'Mot de passe incorrect');
  runWithLang('en', () => {
    assert.equal(t('auth.incorrectPassword'), 'Incorrect password');
    assert.equal(t('mut.catalogFixed', { count: 2, s: 's' }), 'Catalog repaired (2 changes)');
    assert.equal(parseCatalog('').error, 'Empty file');
  });
  assert.equal(t('auth.incorrectPassword'), 'Mot de passe incorrect');
  assert.equal(parseCatalog('').error, 'Fichier vide');
  assert.equal(translate('en', 'mut.fileTooLarge', { mb: 25 }), 'File too large (max 25 MB)');

  frontI18n.setLang('en');
  assert.equal(frontI18n.t('filter.all'), 'All');
  assert.equal(frontI18n.t('detail.maxPill', { mb: 25 }), 'Max 25 MB · JPG / PNG / WebP / GIF / HEIC');
  frontI18n.setLang('fr');
  assert.equal(frontI18n.t('filter.all'), 'Toutes');
});

test('writeFileAtomic écrit le fichier de façon atomique', async () => {
  const dir = tmpDir();
  const target = path.join(dir, 'file.txt');
  await writeFileAtomic(target, 'hello');
  assert.equal(await fsp.readFile(target, 'utf8'), 'hello');
  await writeFileAtomic(target, 'world');
  assert.equal(await fsp.readFile(target, 'utf8'), 'world');
  assert.deepEqual((await fsp.readdir(dir)).filter((n) => n.includes('.tmp')), []);
  fs.rmSync(dir, { recursive: true, force: true });
});

// ---------- auth ----------

test('auth : mot de passe scrypt, permissions et cookies de session', async () => {
  const dir = tmpDir();
  const authFile = path.join(dir, 'auth.json');
  const auth = createAuth({ authFile, dataDir: dir });

  await assert.rejects(auth.setPassword('court'), /10 caractères/);
  await auth.setPassword('correct-horse-battery');
  assert.equal(auth.verifyPassword('correct-horse-battery'), true);
  assert.equal(auth.verifyPassword('mauvais-mot-de-passe'), false);
  assert.equal(fs.statSync(authFile).mode & 0o777, 0o600);

  const cookie = auth.sessionCookie({ headers: {} });
  assert.match(cookie, /^npvr_portal_session=\d+\.[0-9a-f]{64}; Path=\/; HttpOnly; SameSite=Lax;/);
  assert.doesNotMatch(cookie, /; Secure/);
  assert.match(auth.sessionCookie({ headers: { 'x-forwarded-proto': 'https' } }), /; Secure$/);

  const pair = cookie.split(';')[0];
  assert.equal(auth.isAuthed({ headers: { cookie: pair } }), true);
  assert.equal(auth.isAuthed({ headers: { cookie: `${pair}x` } }), false);
  assert.equal(auth.isAuthed({ headers: { cookie: 'npvr_portal_session=123.abc' } }), false);
  assert.equal(auth.isAuthed({ headers: {} }), false);
  assert.match(auth.clearCookie({ headers: {} }), /Max-Age=0/);

  fs.rmSync(dir, { recursive: true, force: true });
});

// ---------- library + mutations ----------

test('scan, catalogue, sauvegardes et suppression', async () => {
  const root = tmpDir();
  const configDir = path.join(root, 'config');
  const showsDir = path.join(configDir, 'media', 'shows');
  const thumbsDir = path.join(configDir, 'thumbs');
  const backupDir = path.join(configDir, 'artwork-portal-backups');
  const cacheDir = path.join(root, 'cache');
  const dataDir = path.join(root, 'data');
  await fsp.mkdir(showsDir, { recursive: true });

  const jpg = Buffer.alloc(4096, 0xff);
  await fsp.writeFile(path.join(showsDir, 'Demo Show_12345678.jpg'), jpg);
  await fsp.writeFile(path.join(showsDir, 'Demo Show_12345678.fanart.jpg'), jpg);
  const catalog = '<Catalog>\r\n  <Version>1.2</Version>\r\n' +
    '  <Poster>/config/media/shows/wrong.jpg</Poster>\r\n' +
    '  <FanArt>/config/media/shows/Demo Show_12345678.fanart.jpg</FanArt>\r\n' +
    '  <Landscape>/config/media/shows/orphan.landscape.jpg</Landscape>\r\n</Catalog>\r\n';
  await fsp.writeFile(path.join(showsDir, 'Demo Show_12345678-catalog.xml'), catalog);
  await fsp.writeFile(path.join(showsDir, 'NoCatalog_00000001.jpg'), jpg);

  const config = {
    npvrConfig: configDir,
    showsDir,
    thumbsDir,
    backupDir,
    containerShows: '/config/media/shows',
    nextpvrUrl: '',
    maxUploadBytes: 25 * 1024 * 1024,
    tinyBytes: 2048,
    backupKeep: 80,
  };
  const lib = createLibrary(config, cacheDir);
  const mut = createMutations(config, lib, cacheDir, dataDir);

  assert.equal(titleOf('Demo Show_12345678'), 'Demo Show');
  const scan = await lib.getScan(true);
  assert.equal(scan.stats.shows, 2);
  assert.equal(scan.stats.images, 3);
  assert.ok(scan.stats.missingLandscape >= 1);

  const detail = await lib.getShowDetail('Demo Show_12345678');
  assert.equal(detail.catalog.valid, true);
  assert.equal(detail.arts.poster.exists, true);
  assert.equal(detail.arts.banner.exists, false);

  // Réparation du catalog : corrige Poster et retire Landscape orphelin
  const fixed = await mut.handleCatalog({ base: 'Demo Show_12345678', action: 'fix' });
  assert.deepEqual(fixed.changes.sort(), ['- Landscape', '~ Poster']);
  const fixedXml = await fsp.readFile(path.join(showsDir, 'Demo Show_12345678-catalog.xml'), 'utf8');
  assert.match(fixedXml, /<Poster>\/config\/media\/shows\/Demo Show_12345678\.jpg<\/Poster>/);
  assert.doesNotMatch(fixedXml, /<Landscape>/);

  const backupsAfterFix = await fsp.readdir(backupDir);
  const fixBackup = backupsAfterFix.find((n) => n.includes('-fix-catalog-'));
  assert.ok(fixBackup);
  assert.equal(await fsp.readFile(path.join(backupDir, fixBackup, 'Demo Show_12345678-catalog.xml'), 'utf8'), catalog);
  assert.equal(JSON.parse(await fsp.readFile(path.join(backupDir, fixBackup, 'manifest.json'), 'utf8')).action, 'fix-catalog');

  // Création d'un catalog minimal
  const created = await mut.handleCatalog({ base: 'NoCatalog_00000001', action: 'create' });
  assert.equal(created.ok, true);
  const newXml = await fsp.readFile(path.join(showsDir, 'NoCatalog_00000001-catalog.xml'), 'utf8');
  assert.match(newXml, /<Version>1\.2<\/Version>/);
  assert.match(newXml, /<Poster>\/config\/media\/shows\/NoCatalog_00000001\.jpg<\/Poster>/);
  await assert.rejects(mut.handleCatalog({ base: 'NoCatalog_00000001', action: 'create' }), /existe déjà/);

  // Suppression d'un artwork : fichier + entrée catalog + sauvegarde
  const del = await mut.handleDeleteArt({ base: 'Demo Show_12345678', kind: 'fanart' });
  assert.equal(del.ok, true);
  assert.equal(del.show.arts.fanart.exists, false);
  assert.equal(fs.existsSync(path.join(showsDir, 'Demo Show_12345678.fanart.jpg')), false);
  const afterDelXml = await fsp.readFile(path.join(showsDir, 'Demo Show_12345678-catalog.xml'), 'utf8');
  assert.doesNotMatch(afterDelXml, /<FanArt>/);

  const stats = await mut.backupStats();
  assert.ok(stats.count >= 2);
  assert.ok(stats.bytes > 0);

  fs.rmSync(root, { recursive: true, force: true });
});
