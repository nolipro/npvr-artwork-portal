'use strict';

const { AsyncLocalStorage } = require('async_hooks');

const als = new AsyncLocalStorage();
const DEFAULT_LANG = 'fr';

const MESSAGES = {
  fr: {
    // CLI / logs
    'cli.usage': 'Usage : node server.js  |  node server.js --set-password "<mot de passe>"',
    'cli.help.vars': 'Variables : HOST (127.0.0.1), PORT (8787), NPVR_CONFIG (/config), NPVR_CONTAINER_SHOWS (/config/media/shows),\n            NPVR_PUBLIC_URL (optionnel, lien « Ouvrir NextPVR »), MAX_UPLOAD_MB (25), BACKUP_KEEP (80),\n            PORTAL_DATA_DIR (./data), PORTAL_CACHE_DIR (./cache), COOKIE_SECURE (0/1), PORTAL_LANG (fr/en)',
    'cli.setPassword.missing': 'Usage : node server.js --set-password "<mot de passe>"  (10 caractères minimum)',
    'cli.setPassword.saved': 'Mot de passe enregistré dans {file}',
    'cli.setPassword.immediate': 'Pris en compte immédiatement par le portail s’il tourne déjà (aucun redémarrage nécessaire).',
    'cli.error': 'Erreur : {message}',
    'log.noPassword1': 'Aucun mot de passe configuré ({file}).',
    'log.noPassword2': 'Le portail répondra mais la connexion sera impossible tant que vous n’aurez pas lancé :',
    'log.noPassword3': 'node server.js --set-password "<mot de passe>"',
    'log.started': 'Artwork Portal v{version} démarré sur http://{host}:{port}',
    'log.showsDir': 'media/shows : {dir}',
    'log.backupDir': 'sauvegardes : {dir}',
    'log.nextpvrUrl': 'NextPVR     : {url}',
    'log.linkUnset': '(lien non défini)',
    'log.badLogin': '[auth] échec de connexion depuis {ip} ({count}/10)',
    'log.goodLogin': '[auth] connexion réussie depuis {ip}',
    'log.lastFileDeleted': '(dernier fichier supprimé)',
    'log.bytes': 'octets',

    // HTTP errors
    'http.tooLarge': 'Contenu trop volumineux',
    'http.aborted': 'Requête interrompue',
    'http.invalidJson': 'JSON invalide',
    'http.csrfMissing': 'Requête refusée (en-tête de protection manquant)',
    'http.badOrigin': 'Origine non autorisée',
    'http.authRequired': 'Authentification requise',
    'error.internal': 'Erreur interne du serveur',
    'error.unknownEndpoint': 'Endpoint inconnu',
    'error.methodNotAllowed': 'Méthode non autorisée',

    // Auth
    'auth.noPasswordConfigured': 'Aucun mot de passe configuré. Exécutez : node server.js --set-password "<mot de passe>"',
    'auth.incorrectPassword': 'Mot de passe incorrect',
    'auth.rateLimited': 'Trop de tentatives. Réessayez dans {mins} minute{s}.',
    'auth.passwordTooShort': 'Mot de passe trop court (10 caractères minimum).',
    'auth.sessionNotConfigured': 'Authentification non configurée',
    'auth.unknownIp': 'inconnu',

    // Library
    'library.showsInaccessible': 'Dossier media/shows inaccessible ({dir}) : {code}',
    'library.unknownFilter': 'Filtre inconnu',
    'library.unknownSort': 'Tri inconnu',
    'library.showNotFound': 'Œuvre introuvable',
    'library.catalogReadError': 'Lecture impossible',
    'library.invalidArtKind': 'Type d’artwork invalide',
    'library.imageNotFound': 'Image introuvable',
    'library.cacheCleared': 'Cache vidé ({files} fichier{s} supprimé{s})',
    'library.cacheEmpty': 'Cache déjà vide (0 fichier)',

    // Util
    'util.catalogEmpty': 'Fichier vide',
    'util.catalogBadTags': 'Balises <Catalog> manquantes ou fichier tronqué',
    'util.catalogNoVersion': '<Version> manquante',
    'util.convertFailed': 'Impossible de convertir cette image en JPEG (fichier corrompu, format non pris en charge ou outil image absent : installez ImageMagick)',

    // Mutations
    'mut.invalidKind': 'Type d’artwork invalide',
    'mut.fileTooLarge': 'Fichier trop volumineux (max {mb} Mo)',
    'mut.fileEmptyInvalid': 'Fichier vide ou invalide',
    'mut.formatUnrecognized': 'Format non reconnu. Utilisez JPEG, PNG, WebP, GIF ou HEIC.',
    'mut.jpegUnreadable': 'Image JPEG illisible ou corrompue',
    'mut.catalogUnreadableWarning': 'Image enregistrée, mais catalog.xml est illisible et n’a pas été modifié.',
    'mut.msgReplacedUrl': 'Image remplacée depuis l’URL',
    'mut.msgAddedUrl': 'Image ajoutée depuis l’URL',
    'mut.msgReplaced': 'Image remplacée',
    'mut.msgAdded': 'Image ajoutée',
    'mut.urlMissing': 'URL manquante',
    'mut.urlTooLong': 'URL trop longue',
    'mut.urlInvalid': 'URL invalide (exemple : https://exemple.com/affiche.jpg)',
    'mut.urlProtocol': 'Seules les URL http:// et https:// sont acceptées',
    'mut.downloadFailed': 'Téléchargement impossible : {reason}',
    'mut.redirectNoTarget': 'Redirection distante sans destination',
    'mut.tooManyRedirects': 'Trop de redirections',
    'mut.redirectInvalid': 'Redirection distante invalide',
    'mut.redirectProtocol': 'Redirection vers un protocole non autorisé',
    'mut.remoteStatus': 'Le serveur distant a répondu {status}',
    'mut.remoteTooLarge': 'Image distante trop volumineuse (max {mb} Mo)',
    'mut.downloadInterrupted': 'Téléchargement interrompu : {reason}',
    'mut.downloadedEmpty': 'Fichier téléchargé vide',
    'mut.notImage': 'L’URL ne pointe pas vers une image reconnue (JPEG, PNG, WebP, GIF ou HEIC)',
    'mut.downloadedTooSmall': 'Image téléchargée vide ou trop petite',
    'mut.noImageToDelete': 'Aucune image à supprimer pour ce type',
    'mut.imageDeleted': 'Image supprimée (sauvegarde créée)',
    'mut.invalidAction': 'Action invalide',
    'mut.noCatalogToDelete': 'Aucun catalog.xml à supprimer',
    'mut.catalogDeleted': 'catalog.xml supprimé — NextPVR le régénérera',
    'mut.catalogExists': 'Un catalog.xml existe déjà pour cette œuvre',
    'mut.catalogCreated': 'catalog.xml minimal créé',
    'mut.noCatalogToFix': 'Aucun catalog.xml à réparer',
    'mut.catalogUnreadable': 'catalog.xml est illisible. Supprimez-le pour que NextPVR le régénère.',
    'mut.catalogFixed': 'Catalog réparé ({count} modification{s})',
    'mut.catalogAlreadyOk': 'Catalog déjà cohérent',

    // Network reasons
    'net.timeout25': 'délai dépassé (25 s)',
    'net.timeout': 'délai dépassé',
    'net.badPort': 'port non autorisé',
    'net.refused': 'connexion refusée',
    'net.notFound': 'hôte introuvable',
    'net.reset': 'connexion réinitialisée',
    'net.dnsTemp': 'DNS temporairement indisponible',
    'net.hostUnreachable': 'hôte injoignable',
    'net.netUnreachable': 'réseau injoignable',
    'net.certExpired': 'certificat TLS expiré',
    'net.certSelfSigned': 'certificat TLS auto-signé',
    'net.certInvalid': 'certificat TLS invalide',
    'net.certAltName': 'certificat TLS ne correspondant pas à l’hôte',
    'net.generic': 'erreur réseau',
  },

  en: {
    // CLI / logs
    'cli.usage': 'Usage: node server.js  |  node server.js --set-password "<password>"',
    'cli.help.vars': 'Variables: HOST (127.0.0.1), PORT (8787), NPVR_CONFIG (/config), NPVR_CONTAINER_SHOWS (/config/media/shows),\n            NPVR_PUBLIC_URL (optional, Open NextPVR link), MAX_UPLOAD_MB (25), BACKUP_KEEP (80),\n            PORTAL_DATA_DIR (./data), PORTAL_CACHE_DIR (./cache), COOKIE_SECURE (0/1), PORTAL_LANG (fr/en)',
    'cli.setPassword.missing': 'Usage: node server.js --set-password "<password>"  (minimum 10 characters)',
    'cli.setPassword.saved': 'Password saved to {file}',
    'cli.setPassword.immediate': 'Takes effect immediately in the running portal (no restart needed).',
    'cli.error': 'Error: {message}',
    'log.noPassword1': 'No password configured ({file}).',
    'log.noPassword2': 'The portal will respond, but sign-in will be impossible until you run:',
    'log.noPassword3': 'node server.js --set-password "<password>"',
    'log.started': 'Artwork Portal v{version} started on http://{host}:{port}',
    'log.showsDir': 'media/shows : {dir}',
    'log.backupDir': 'backups : {dir}',
    'log.nextpvrUrl': 'NextPVR     : {url}',
    'log.linkUnset': '(link not set)',
    'log.badLogin': '[auth] failed sign-in from {ip} ({count}/10)',
    'log.goodLogin': '[auth] successful sign-in from {ip}',
    'log.lastFileDeleted': '(last file deleted)',
    'log.bytes': 'bytes',

    // HTTP errors
    'http.tooLarge': 'Request body too large',
    'http.aborted': 'Request aborted',
    'http.invalidJson': 'Invalid JSON',
    'http.csrfMissing': 'Request refused (missing protection header)',
    'http.badOrigin': 'Origin not allowed',
    'http.authRequired': 'Authentication required',
    'error.internal': 'Internal server error',
    'error.unknownEndpoint': 'Unknown endpoint',
    'error.methodNotAllowed': 'Method not allowed',

    // Auth
    'auth.noPasswordConfigured': 'No password configured. Run: node server.js --set-password "<password>"',
    'auth.incorrectPassword': 'Incorrect password',
    'auth.rateLimited': 'Too many attempts. Try again in {mins} minute{s}.',
    'auth.passwordTooShort': 'Password too short (minimum 10 characters).',
    'auth.sessionNotConfigured': 'Authentication not configured',
    'auth.unknownIp': 'unknown',

    // Library
    'library.showsInaccessible': 'media/shows folder inaccessible ({dir}): {code}',
    'library.unknownFilter': 'Unknown filter',
    'library.unknownSort': 'Unknown sort',
    'library.showNotFound': 'Show not found',
    'library.catalogReadError': 'Unable to read',
    'library.invalidArtKind': 'Invalid artwork type',
    'library.imageNotFound': 'Image not found',
    'library.cacheCleared': 'Cache cleared ({files} file{s} deleted)',
    'library.cacheEmpty': 'Cache already empty (0 files)',

    // Util
    'util.catalogEmpty': 'Empty file',
    'util.catalogBadTags': 'Missing <Catalog> tags or truncated file',
    'util.catalogNoVersion': 'Missing <Version>',
    'util.convertFailed': 'Unable to convert this image to JPEG (corrupted file, unsupported format, or missing image tool: install ImageMagick)',

    // Mutations
    'mut.invalidKind': 'Invalid artwork type',
    'mut.fileTooLarge': 'File too large (max {mb} MB)',
    'mut.fileEmptyInvalid': 'Empty or invalid file',
    'mut.formatUnrecognized': 'Unrecognized format. Use JPEG, PNG, WebP, GIF or HEIC.',
    'mut.jpegUnreadable': 'Unreadable or corrupted JPEG image',
    'mut.catalogUnreadableWarning': 'Image saved, but catalog.xml is unreadable and was not modified.',
    'mut.msgReplacedUrl': 'Image replaced from URL',
    'mut.msgAddedUrl': 'Image added from URL',
    'mut.msgReplaced': 'Image replaced',
    'mut.msgAdded': 'Image added',
    'mut.urlMissing': 'Missing URL',
    'mut.urlTooLong': 'URL too long',
    'mut.urlInvalid': 'Invalid URL (example: https://example.com/poster.jpg)',
    'mut.urlProtocol': 'Only http:// and https:// URLs are accepted',
    'mut.downloadFailed': 'Download failed: {reason}',
    'mut.redirectNoTarget': 'Remote redirect without a destination',
    'mut.tooManyRedirects': 'Too many redirects',
    'mut.redirectInvalid': 'Invalid remote redirect',
    'mut.redirectProtocol': 'Redirect to a disallowed protocol',
    'mut.remoteStatus': 'Remote server responded {status}',
    'mut.remoteTooLarge': 'Remote image too large (max {mb} MB)',
    'mut.downloadInterrupted': 'Download interrupted: {reason}',
    'mut.downloadedEmpty': 'Downloaded file is empty',
    'mut.notImage': 'The URL does not point to a recognized image (JPEG, PNG, WebP, GIF or HEIC)',
    'mut.downloadedTooSmall': 'Downloaded image is empty or too small',
    'mut.noImageToDelete': 'No image to delete for this type',
    'mut.imageDeleted': 'Image deleted (backup created)',
    'mut.invalidAction': 'Invalid action',
    'mut.noCatalogToDelete': 'No catalog.xml to delete',
    'mut.catalogDeleted': 'catalog.xml deleted — NextPVR will regenerate it',
    'mut.catalogExists': 'A catalog.xml already exists for this show',
    'mut.catalogCreated': 'Minimal catalog.xml created',
    'mut.noCatalogToFix': 'No catalog.xml to repair',
    'mut.catalogUnreadable': 'catalog.xml is unreadable. Delete it so NextPVR can regenerate it.',
    'mut.catalogFixed': 'Catalog repaired ({count} change{s})',
    'mut.catalogAlreadyOk': 'Catalog already consistent',

    // Network reasons
    'net.timeout25': 'timed out (25 s)',
    'net.timeout': 'timed out',
    'net.badPort': 'port not allowed',
    'net.refused': 'connection refused',
    'net.notFound': 'host not found',
    'net.reset': 'connection reset',
    'net.dnsTemp': 'DNS temporarily unavailable',
    'net.hostUnreachable': 'host unreachable',
    'net.netUnreachable': 'network unreachable',
    'net.certExpired': 'expired TLS certificate',
    'net.certSelfSigned': 'self-signed TLS certificate',
    'net.certInvalid': 'invalid TLS certificate',
    'net.certAltName': 'TLS certificate does not match host',
    'net.generic': 'network error',
  },
};

function normalizeLang(raw) {
  const s = String(raw || '').trim().toLowerCase();
  if (s.startsWith('en')) return 'en';
  if (s.startsWith('fr')) return 'fr';
  return null;
}

function langFromRequest(req) {
  const h = (req && req.headers) || {};
  return normalizeLang(h['x-portal-lang']) || normalizeLang(h['accept-language']) || DEFAULT_LANG;
}

function systemLang(env = process.env) {
  return normalizeLang(env.PORTAL_LANG || env.LC_ALL || env.LC_MESSAGES || env.LANG) || 'en';
}

function getLang() {
  return als.getStore() || DEFAULT_LANG;
}

function runWithLang(lang, fn) {
  return als.run(normalizeLang(lang) || DEFAULT_LANG, fn);
}

function translate(lang, key, vars) {
  const table = MESSAGES[lang] || MESSAGES.en;
  let tpl = table[key];
  if (tpl === undefined) tpl = MESSAGES.en[key];
  if (tpl === undefined) tpl = MESSAGES.fr[key];
  if (tpl === undefined) return key;
  if (!vars) return tpl;
  return tpl.replace(/\{(\w+)\}/g, (m, k) => (vars[k] !== undefined && vars[k] !== null ? String(vars[k]) : m));
}

function t(key, vars) {
  return translate(getLang(), key, vars);
}

module.exports = { normalizeLang, langFromRequest, systemLang, getLang, runWithLang, translate, t, MESSAGES };
