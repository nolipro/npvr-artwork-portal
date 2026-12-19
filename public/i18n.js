'use strict';

(function (root) {
  const STORAGE_KEY = 'npvr_portal_lang';

  const DICT = {
    fr: {
      // Langue
      'lang.to.en': 'Passer en anglais',
      'lang.to.fr': 'Passer en français',

      // Unités
      'unit.b': 'o',
      'unit.kb': 'Ko',
      'unit.mb': 'Mo',
      'unit.gb': 'Go',

      // Commun
      'common.serverUnreachable': 'Serveur injoignable',
      'common.errorStatus': 'Erreur {status}',
      'common.close': 'Fermer',
      'common.delete': 'Supprimer',
      'common.cancel': 'Annuler',
      'common.present': 'présente',
      'common.missing': 'manquante',
      'common.suspect': 'suspecte',
      'common.colon': ' : ',
      'common.labelSep': '&nbsp;: ',

      // Types d’artwork
      'kind.poster': 'Affiche',
      'kind.fanart': 'Fanart',
      'kind.landscape': 'Paysage',
      'kind.banner': 'Bannière',
      'kind.poster.ratio': '2:3 portrait',
      'kind.fanart.ratio': '16:9',
      'kind.landscape.ratio': '16:9',
      'kind.banner.ratio': '5,4:1 (large)',

      // Connexion
      'login.subtitle': 'Gestion des artworks NextPVR',
      'login.password': 'Mot de passe',
      'login.submit': 'Se connecter',
      'login.busy': 'Connexion…',
      'login.foot': 'Accès réservé à l’administrateur du portail.',
      'login.failed': 'Connexion impossible',

      // Application (statique)
      'app.navAria': 'Actions principales',
      'app.openNextpvr': 'Ouvrir NextPVR',
      'app.logout': 'Déconnexion',
      'app.logoutTitle': 'Se déconnecter',
      'app.heroTitle': 'Artworks NextPVR',
      'app.heroHtml': 'Remplacez ou ajoutez affiches, fanarts, paysages et bannières directement dans <span class="mono">media/shows</span>, réparez les <span class="mono">catalog.xml</span> et videz le cache — sans passer par SSH.',
      'app.refresh': 'Rafraîchir',
      'app.clearCache': 'Vider le cache thumbs',
      'app.statsAria': 'Filtres et statistiques',
      'app.toolbarAria': 'Recherche et tri',
      'app.searchPlaceholder': 'Rechercher une œuvre…',
      'app.searchAria': 'Rechercher une œuvre',
      'app.sortBy': 'Trier par',
      'app.sortAria': 'Trier par',
      'app.sort.title': 'Titre A → Z',
      'app.sort.issues': 'Priorité problèmes',
      'app.sort.updated': 'Modification récente',
      'app.empty': 'Aucune œuvre ne correspond à cette recherche.',
      'app.resetFilters': 'Réinitialiser les filtres',
      'app.pagerAria': 'Pagination',
      'app.drawerAria': 'Détail de l’œuvre',
      'app.confirmTitle': 'Confirmer l’action',
      'app.cancel': 'Annuler',
      'app.confirm': 'Confirmer',

      // Application (dynamique)
      'filter.all': 'Toutes',
      'filter.incomplete': 'Incomplètes',
      'filter.noPoster': 'Sans affiche',
      'filter.suspect': 'Images suspectes',
      'filter.noCatalog': 'Sans catalog',
      'app.flag.suspect': 'Image suspecte (< 2 Ko)',
      'app.flag.noCatalog': 'catalog.xml absent',
      'app.status.missing': '{n} manq.',
      'app.status.suspect': 'suspecte',
      'app.status.noCatalog': 'sans cat.',
      'app.posterAlt': 'Affiche de {title}',
      'app.noPoster': 'Pas d’affiche',
      'app.cardAria': '{title} — voir les artworks',
      'app.resultCount': '{n} œuvre{s}',
      'app.pageAria': 'Page {n}',
      'app.prevPageAria': 'Page précédente',
      'app.prevPage': '← Précédent',
      'app.nextPageAria': 'Page suivante',
      'app.nextPage': 'Suivant →',
      'app.pagerInfo': 'Page {page} sur {pages} · {total} œuvre{s}',
      'app.meta.images': '{images} images · {bytes}',
      'app.meta.backups': 'Sauvegardes : {count} ({bytes})',
      'app.meta.folder': 'Dossier :',
      'app.refreshed': 'Liste actualisée',
      'app.clearCacheConfirm': 'Vider le cache des miniatures ?\n\nLes fichiers de config/thumbs et le cache local du portail seront supprimés. Les images d’origine ne sont pas touchées.',
      'app.cacheCleared': '{message} · {bytes} libérés',
      'app.imageBroken': 'Image illisible',
      'app.sessionExpired': 'Votre session a expiré. Reconnectez-vous.',

      // Panneau de détail
      'detail.status.missing': 'Manquante',
      'detail.status.suspect': 'Suspecte',
      'detail.status.suspectTitle': 'Moins de 2 Ko : image probablement corrompue',
      'detail.status.present': 'Présente',
      'detail.empty': 'Aucune image',
      'detail.emptyHint': 'Glissez un fichier ici<br>ou utilisez les boutons ci-dessous',
      'detail.modifiedOn': 'modifié le {date}',
      'detail.ratioWarnTitle': 'Le rapport largeur/hauteur s’écarte du format idéal ({ratio})',
      'detail.ratioWarn': 'ratio inhabituel (attendu {ratio})',
      'detail.noFile': 'Aucun fichier enregistré',
      'detail.guideTitle': 'Dimensions recommandées pour ce type d’artwork',
      'detail.ideal': 'Idéal :',
      'detail.replace': 'Remplacer l’image',
      'detail.add': 'Ajouter l’image',
      'detail.fromUrl': 'Depuis une URL',
      'detail.urlPlaceholder': 'https://exemple.com/image.jpg',
      'detail.urlAria': 'URL de l’image ({label})',
      'detail.import': 'Importer',
      'detail.guideSummary': 'Guide des tailles d’images',
      'detail.guideArtwork': 'Artwork',
      'detail.guideIdealSize': 'Taille idéale',
      'detail.guideHint': 'Les images sont converties en JPEG si besoin. Un format différent du guide reste accepté, mais NextPVR peut le recadrer ou le déformer.',
      'detail.meta.type': 'Type',
      'detail.meta.year': 'Année',
      'detail.meta.genre': 'Genre',
      'detail.meta.episodes': 'Épisodes',
      'detail.meta.catalog': 'Catalog',
      'detail.readMore': 'Lire la suite',
      'detail.showLess': 'Réduire',
      'detail.missing': 'Manquant :',
      'detail.suspectImage': 'Image suspecte (< 2 Ko) :',
      'detail.catalogAbsentTitle': 'catalog.xml absent :',
      'detail.catalogAbsentBody': 'les fichiers ajoutés ne seront peut-être pas affichés par NextPVR.',
      'detail.catalogUnreadableTitle': 'catalog.xml illisible :',
      'detail.formatUnknown': 'format non reconnu',
      'detail.bannerOk': 'Tous les artworks sont présents et le catalog.xml est valide.',
      'detail.issues': 'Points à corriger',
      'detail.catalog.absent': 'Absent',
      'detail.catalog.valid': 'Valide',
      'detail.catalog.invalid': 'Illisible',
      'detail.catalog.noneFound': 'Aucun <code>catalog.xml</code> trouvé pour cette œuvre.',
      'detail.catalog.versionInfo': 'Version {version} · {size} · modifié le {date}',
      'detail.catalog.problem': 'Problème : {error} · {size} · {date}',
      'detail.catalog.fix': 'Réparer les chemins',
      'detail.catalog.create': 'Créer un catalog.xml minimal',
      'detail.catalog.delete': 'Supprimer le catalog.xml',
      'detail.catalog.explainHtml': '« Réparer » réaligne les entrées Poster / Landscape / FanArt / Banner sur les fichiers présents et retire les entrées locales orphelines. Supprimer le <code>catalog.xml</code> force NextPVR à le régénérer au prochain accès. Une sauvegarde est créée avant chaque modification dans <code>artwork-portal-backups</code>.',
      'detail.openNextpvr': 'Ouvrir dans NextPVR ↗',
      'detail.maxPill': 'Max {mb} Mo · JPG / PNG / WebP / GIF / HEIC',
      'detail.sectionArtworks': 'Artworks',
      'detail.processing': 'Traitement…',
      'detail.downloading': 'Téléchargement…',
      'detail.emptyFile': 'Fichier vide',
      'detail.fileTooLarge': 'Fichier trop volumineux (max {mb} Mo)',
      'detail.uploadFailed': 'Échec du transfert',
      'detail.uploadAborted': 'Transfert annulé',
      'detail.catalogMissingWarn': 'catalog.xml absent : pensez à le créer pour que NextPVR référence l’image.',
      'detail.urlRequired': 'Saisissez l’URL d’une image',
      'detail.urlScheme': 'L’URL doit commencer par http:// ou https://',
      'detail.deleteConfirm': 'Supprimer {label} de « {title} » ?\n\nL’image sera copiée dans artwork-portal-backups puis supprimée, et son entrée sera retirée du catalog.xml.',
      'detail.imageDeleted': 'Image supprimée',
      'detail.catalogDeleteConfirm': 'Supprimer le catalog.xml de « {title} » ?\n\nUne sauvegarde sera créée. NextPVR le régénérera au prochain accès (les artworks locaux restent en place).',
      'detail.catalogCreateConfirm': 'Créer un catalog.xml minimal pour « {title} » ?\n\nIl référencera uniquement les artworks présents dans media/shows (Version 1.2, sans description).',
      'detail.catalogUpdated': 'Catalog mis à jour',
    },

    en: {
      // Language
      'lang.to.en': 'Switch to English',
      'lang.to.fr': 'Switch to French',

      // Units
      'unit.b': 'B',
      'unit.kb': 'KB',
      'unit.mb': 'MB',
      'unit.gb': 'GB',

      // Common
      'common.serverUnreachable': 'Server unreachable',
      'common.errorStatus': 'Error {status}',
      'common.close': 'Close',
      'common.delete': 'Delete',
      'common.cancel': 'Cancel',
      'common.present': 'present',
      'common.missing': 'missing',
      'common.suspect': 'suspicious',
      'common.colon': ': ',
      'common.labelSep': ': ',

      // Artwork kinds
      'kind.poster': 'Poster',
      'kind.fanart': 'Fanart',
      'kind.landscape': 'Landscape',
      'kind.banner': 'Banner',
      'kind.poster.ratio': '2:3 portrait',
      'kind.fanart.ratio': '16:9',
      'kind.landscape.ratio': '16:9',
      'kind.banner.ratio': '5.4:1 (wide)',

      // Sign-in
      'login.subtitle': 'NextPVR artwork management',
      'login.password': 'Password',
      'login.submit': 'Sign in',
      'login.busy': 'Signing in…',
      'login.foot': 'Restricted to the portal administrator.',
      'login.failed': 'Sign-in failed',

      // App (static)
      'app.navAria': 'Main actions',
      'app.openNextpvr': 'Open NextPVR',
      'app.logout': 'Sign out',
      'app.logoutTitle': 'Sign out',
      'app.heroTitle': 'NextPVR artwork',
      'app.heroHtml': 'Replace or add posters, fanarts, landscapes and banners directly in <span class="mono">media/shows</span>, repair <span class="mono">catalog.xml</span> files and clear the cache — no SSH required.',
      'app.refresh': 'Refresh',
      'app.clearCache': 'Clear thumbs cache',
      'app.statsAria': 'Filters and statistics',
      'app.toolbarAria': 'Search and sort',
      'app.searchPlaceholder': 'Search for a show…',
      'app.searchAria': 'Search for a show',
      'app.sortBy': 'Sort by',
      'app.sortAria': 'Sort by',
      'app.sort.title': 'Title A → Z',
      'app.sort.issues': 'Issues first',
      'app.sort.updated': 'Recently modified',
      'app.empty': 'No show matches this search.',
      'app.resetFilters': 'Reset filters',
      'app.pagerAria': 'Pagination',
      'app.drawerAria': 'Show details',
      'app.confirmTitle': 'Confirm action',
      'app.cancel': 'Cancel',
      'app.confirm': 'Confirm',

      // App (dynamic)
      'filter.all': 'All',
      'filter.incomplete': 'Incomplete',
      'filter.noPoster': 'No poster',
      'filter.suspect': 'Suspicious images',
      'filter.noCatalog': 'No catalog',
      'app.flag.suspect': 'Suspicious image (< 2 KB)',
      'app.flag.noCatalog': 'catalog.xml missing',
      'app.status.missing': '{n} missing',
      'app.status.suspect': 'suspicious',
      'app.status.noCatalog': 'no cat.',
      'app.posterAlt': 'Poster for {title}',
      'app.noPoster': 'No poster',
      'app.cardAria': '{title} — view artwork',
      'app.resultCount': '{n} show{s}',
      'app.pageAria': 'Page {n}',
      'app.prevPageAria': 'Previous page',
      'app.prevPage': '← Previous',
      'app.nextPageAria': 'Next page',
      'app.nextPage': 'Next →',
      'app.pagerInfo': 'Page {page} of {pages} · {total} show{s}',
      'app.meta.images': '{images} images · {bytes}',
      'app.meta.backups': 'Backups: {count} ({bytes})',
      'app.meta.folder': 'Folder:',
      'app.refreshed': 'List refreshed',
      'app.clearCacheConfirm': 'Clear the thumbnail cache?\n\nFiles in config/thumbs and the portal local cache will be deleted. Original images are not affected.',
      'app.cacheCleared': '{message} · {bytes} freed',
      'app.imageBroken': 'Unreadable image',
      'app.sessionExpired': 'Your session has expired. Please sign in again.',

      // Detail drawer
      'detail.status.missing': 'Missing',
      'detail.status.suspect': 'Suspicious',
      'detail.status.suspectTitle': 'Less than 2 KB: image probably corrupted',
      'detail.status.present': 'Present',
      'detail.empty': 'No image',
      'detail.emptyHint': 'Drag a file here<br>or use the buttons below',
      'detail.modifiedOn': 'modified {date}',
      'detail.ratioWarnTitle': 'Aspect ratio differs from the ideal format ({ratio})',
      'detail.ratioWarn': 'unusual ratio (expected {ratio})',
      'detail.noFile': 'No file saved',
      'detail.guideTitle': 'Recommended dimensions for this artwork type',
      'detail.ideal': 'Ideal:',
      'detail.replace': 'Replace image',
      'detail.add': 'Add image',
      'detail.fromUrl': 'From URL',
      'detail.urlPlaceholder': 'https://example.com/image.jpg',
      'detail.urlAria': 'Image URL ({label})',
      'detail.import': 'Import',
      'detail.guideSummary': 'Image size guide',
      'detail.guideArtwork': 'Artwork',
      'detail.guideIdealSize': 'Ideal size',
      'detail.guideHint': 'Images are converted to JPEG when needed. A format that differs from the guide is still accepted, but NextPVR may crop or stretch it.',
      'detail.meta.type': 'Type',
      'detail.meta.year': 'Year',
      'detail.meta.genre': 'Genre',
      'detail.meta.episodes': 'Episodes',
      'detail.meta.catalog': 'Catalog',
      'detail.readMore': 'Read more',
      'detail.showLess': 'Show less',
      'detail.missing': 'Missing:',
      'detail.suspectImage': 'Suspicious image (< 2 KB):',
      'detail.catalogAbsentTitle': 'catalog.xml missing:',
      'detail.catalogAbsentBody': 'newly added files may not be displayed by NextPVR.',
      'detail.catalogUnreadableTitle': 'catalog.xml unreadable:',
      'detail.formatUnknown': 'unrecognized format',
      'detail.bannerOk': 'All artwork is present and catalog.xml is valid.',
      'detail.issues': 'Issues to fix',
      'detail.catalog.absent': 'Missing',
      'detail.catalog.valid': 'Valid',
      'detail.catalog.invalid': 'Unreadable',
      'detail.catalog.noneFound': 'No <code>catalog.xml</code> found for this show.',
      'detail.catalog.versionInfo': 'Version {version} · {size} · modified {date}',
      'detail.catalog.problem': 'Problem: {error} · {size} · {date}',
      'detail.catalog.fix': 'Repair paths',
      'detail.catalog.create': 'Create minimal catalog.xml',
      'detail.catalog.delete': 'Delete catalog.xml',
      'detail.catalog.explainHtml': '“Repair” realigns Poster / Landscape / FanArt / Banner entries with existing files and removes orphan local entries. Deleting <code>catalog.xml</code> forces NextPVR to regenerate it on next access. A backup is created before each change in <code>artwork-portal-backups</code>.',
      'detail.openNextpvr': 'Open in NextPVR ↗',
      'detail.maxPill': 'Max {mb} MB · JPG / PNG / WebP / GIF / HEIC',
      'detail.sectionArtworks': 'Artwork',
      'detail.processing': 'Processing…',
      'detail.downloading': 'Downloading…',
      'detail.emptyFile': 'Empty file',
      'detail.fileTooLarge': 'File too large (max {mb} MB)',
      'detail.uploadFailed': 'Upload failed',
      'detail.uploadAborted': 'Upload cancelled',
      'detail.catalogMissingWarn': 'catalog.xml missing: create one so NextPVR can reference the image.',
      'detail.urlRequired': 'Enter an image URL',
      'detail.urlScheme': 'URL must start with http:// or https://',
      'detail.deleteConfirm': 'Delete {label} from “{title}”?\n\nThe image will be copied to artwork-portal-backups and then deleted, and its entry will be removed from catalog.xml.',
      'detail.imageDeleted': 'Image deleted',
      'detail.catalogDeleteConfirm': 'Delete catalog.xml for “{title}”?\n\nA backup will be created. NextPVR will regenerate it on next access (local artwork files remain in place).',
      'detail.catalogCreateConfirm': 'Create a minimal catalog.xml for “{title}”?\n\nIt will only reference artwork files present in media/shows (Version 1.2, no description).',
      'detail.catalogUpdated': 'Catalog updated',
    },
  };

  function normalizeLang(raw) {
    const s = String(raw || '').trim().toLowerCase();
    if (s.startsWith('fr')) return 'fr';
    if (s.startsWith('en')) return 'en';
    return null;
  }

  function detectInitialLang() {
    try {
      const saved = normalizeLang(root.localStorage && root.localStorage.getItem(STORAGE_KEY));
      if (saved) return saved;
    } catch (_) { /* stockage indisponible */ }
    const langs = [];
    try {
      if (typeof navigator !== 'undefined') {
        if (navigator.language) langs.push(navigator.language);
        if (Array.isArray(navigator.languages)) langs.push(...navigator.languages);
      }
    } catch (_) { /* navigateur sans langue */ }
    for (const l of langs) {
      const n = normalizeLang(l);
      if (n) return n;
    }
    return 'en';
  }

  let current = detectInitialLang();
  const listeners = [];
  let domReady = false;

  function t(key, vars) {
    const table = DICT[current] || DICT.en;
    let tpl = table[key];
    if (tpl === undefined) tpl = DICT.en[key];
    if (tpl === undefined) tpl = DICT.fr[key];
    if (tpl === undefined) return key;
    if (!vars) return tpl;
    return tpl.replace(/\{(\w+)\}/g, (m, k) => (vars[k] !== undefined && vars[k] !== null ? String(vars[k]) : m));
  }

  function applyStatic(scope) {
    if (typeof document === 'undefined') return;
    const rootEl = scope && scope.querySelectorAll ? scope : document;
    document.documentElement.lang = current;
    rootEl.querySelectorAll('[data-i18n]').forEach((el) => { el.textContent = t(el.getAttribute('data-i18n')); });
    rootEl.querySelectorAll('[data-i18n-html]').forEach((el) => { el.innerHTML = t(el.getAttribute('data-i18n-html')); });
    rootEl.querySelectorAll('[data-i18n-placeholder]').forEach((el) => { el.setAttribute('placeholder', t(el.getAttribute('data-i18n-placeholder'))); });
    rootEl.querySelectorAll('[data-i18n-aria-label]').forEach((el) => { el.setAttribute('aria-label', t(el.getAttribute('data-i18n-aria-label'))); });
    rootEl.querySelectorAll('[data-i18n-title]').forEach((el) => { el.setAttribute('title', t(el.getAttribute('data-i18n-title'))); });
  }

  function updateToggles() {
    if (typeof document === 'undefined') return;
    const target = current === 'fr' ? 'en' : 'fr';
    const label = t(`lang.to.${target}`);
    document.querySelectorAll('[data-lang-toggle]').forEach((btn) => {
      btn.textContent = target.toUpperCase();
      btn.setAttribute('aria-label', label);
      btn.setAttribute('title', label);
    });
  }

  function setLang(lang, opts = {}) {
    const next = normalizeLang(lang);
    if (!next) return current;
    const changed = next !== current;
    current = next;
    if (opts.persist !== false) {
      try { root.localStorage.setItem(STORAGE_KEY, current); } catch (_) { /* stockage indisponible */ }
    }
    applyStatic();
    updateToggles();
    if (changed) {
      for (const fn of listeners) {
        try { fn(current); } catch (err) { console.error('[i18n]', err); }
      }
    }
    return current;
  }

  function toggle() {
    return setLang(current === 'fr' ? 'en' : 'fr');
  }

  function onChange(fn) {
    if (typeof fn === 'function') listeners.push(fn);
  }

  function initDom() {
    if (domReady || typeof document === 'undefined') return;
    domReady = true;
    applyStatic();
    updateToggles();
    document.addEventListener('click', (e) => {
      const btn = e.target && e.target.closest && e.target.closest('[data-lang-toggle]');
      if (!btn) return;
      toggle();
    });
  }

  const api = {
    lang: () => current,
    locale: () => (current === 'fr' ? 'fr-FR' : 'en-US'),
    t,
    setLang,
    toggle,
    onChange,
    apply: applyStatic,
  };

  root.I18n = api;

  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', initDom);
    else initDom();
  }

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = Object.assign({ DICT, STORAGE_KEY, normalizeLang, detectInitialLang }, api);
  }
})(typeof window !== 'undefined' ? window : globalThis);
