'use strict';

(function (P) {
  const { $, esc, KINDS, KIND_META, fmtBytes, fmtNum, thumbUrl, toast, confirmDialog, state } = P;

  const els = {
    loginView: $('#loginView'), loginForm: $('#loginForm'), loginPassword: $('#loginPassword'),
    loginError: $('#loginError'), loginSubmit: $('#loginSubmit'),
    mainView: $('#mainView'), stats: $('#stats'), grid: $('#grid'), empty: $('#empty'), pager: $('#pager'),
    resultCount: $('#resultCount'), metaLine: $('#metaLine'), searchInput: $('#searchInput'), sortSelect: $('#sortSelect'),
    btnOpenNPVR: $('#btnOpenNPVR'), btnLogout: $('#btnLogout'), btnRefresh: $('#btnRefresh'),
    btnClearCache: $('#btnClearCache'), btnResetFilters: $('#btnResetFilters'),
  };

  const FILTERS = [
    { id: 'all', stat: 'shows', label: 'Toutes' },
    { id: 'incomplete', stat: 'incomplete', label: 'Incomplètes', cls: 'chip-warn' },
    { id: 'no-poster', stat: 'missingPoster', label: 'Sans affiche', cls: 'chip-warn' },
    { id: 'suspect', stat: 'suspectShows', label: 'Images suspectes', cls: 'chip-bad' },
    { id: 'no-catalog', stat: 'noCatalog', label: 'Sans catalog', cls: 'chip-info' },
  ];

  function initialOf(title) {
    const m = String(title || '').match(/[\p{L}\p{N}]/u);
    return m ? m[0].toUpperCase() : '?';
  }

  // ---------- auth / vues ----------

  function showLogin(message) {
    if (window.Detail && window.Detail.isOpen()) window.Detail.close();
    state.authed = false;
    els.mainView.classList.add('hidden');
    els.loginView.classList.remove('hidden');
    if (message) {
      els.loginError.textContent = message;
      els.loginError.classList.remove('hidden');
    }
    setTimeout(() => { try { els.loginPassword.focus(); } catch (_) { /* ignore */ } }, 30);
  }

  async function showApp() {
    els.loginView.classList.add('hidden');
    els.loginError.classList.add('hidden');
    els.mainView.classList.remove('hidden');
    state.authed = true;
    await loadStatus();
    await loadShows();
  }

  // ---------- statut ----------

  async function loadStatus(refresh = false) {
    try {
      const st = await P.api(`/api/status${refresh ? '?refresh=1' : ''}`);
      state.status = st;
      if (st.nextpvrUrl) {
        els.btnOpenNPVR.href = st.nextpvrUrl;
        els.btnOpenNPVR.hidden = false;
      } else {
        els.btnOpenNPVR.removeAttribute('href');
        els.btnOpenNPVR.hidden = true;
      }
      if (st.stats) state.stats = st.stats;
      renderMeta();
      if (st.error) toast(st.error, 'warn');
    } catch (e) {
      if (state.authed) toast(e.message, 'error');
    }
    renderMeta();
  }

  // ---------- liste ----------

  async function loadShows(opts = {}) {
    els.grid.classList.add('loading');
    const params = new URLSearchParams({ q: state.q, filter: state.filter, sort: state.sort, page: String(state.page) });
    if (opts.refresh) params.set('refresh', '1');
    try {
      const data = await P.api(`/api/shows?${params.toString()}`);
      state.items = data.items;
      state.stats = data.stats;
      state.total = data.total;
      state.pages = data.pages;
      state.page = data.page;
      renderStats();
      renderGrid();
      renderPager();
      renderMeta();
    } catch (e) {
      if (state.authed) toast(e.message, 'error');
    } finally {
      els.grid.classList.remove('loading');
    }
  }

  function renderStats() {
    const s = state.stats || {};
    els.stats.innerHTML = FILTERS.map((f) => {
      const active = state.filter === f.id;
      return `<button type="button" class="chip ${f.cls || ''} ${active ? 'active' : ''}" data-filter="${f.id}" aria-pressed="${active}">
        <span>${esc(f.label)}</span><span class="num">${fmtNum(s[f.stat] || 0)}</span>
      </button>`;
    }).join('');
  }

  function cardHtml(s) {
    const missingMain = s.missing.filter((k) => k !== 'banner');
    const flags = [];
    if (s.suspect.length) flags.push('<span class="flag flag-warn" title="Image suspecte (&lt; 2 Ko)">!</span>');
    if (!s.hasCatalog) flags.push('<span class="flag flag-cat" title="catalog.xml absent">cat</span>');
    let statusTxt = 'OK';
    if (missingMain.length) statusTxt = `${missingMain.length} manq.`;
    else if (s.suspect.length) statusTxt = 'suspecte';
    else if (!s.hasCatalog) statusTxt = 'sans cat.';
    const poster = s.arts.poster;
    const posterHtml = poster
      ? `<img loading="lazy" decoding="async" src="${thumbUrl(s.base, 'poster', poster.mtimeMs)}" alt="Affiche de ${esc(s.title)}">`
      : `<div class="no-poster"><span>${esc(initialOf(s.title))}</span><small>Pas d’affiche</small></div>`;
    const dots = KINDS.map((k) => {
      const a = s.arts[k];
      const cls = a ? (a.suspect ? 'dot-suspect' : 'dot-on') : 'dot-off';
      const t = `${KIND_META[k].label} : ${a ? (a.suspect ? 'suspecte' : 'présente') : 'manquante'}`;
      return `<span class="dot ${cls}" title="${esc(t)}">${KIND_META[k].label[0]}</span>`;
    }).join('');
    const hasIssue = missingMain.length > 0 || s.suspect.length > 0 || !s.hasCatalog;
    return `<article class="card ${hasIssue ? 'has-issue' : ''}" data-base="${esc(s.base)}" tabindex="0" role="button" aria-label="${esc(s.title)} — voir les artworks">
      <div class="card-poster">${posterHtml}<div class="card-flags">${flags.join('')}</div></div>
      <div class="card-body">
        <h3 class="card-title" title="${esc(s.title)}">${esc(s.title)}</h3>
        <div class="card-dots">${dots}<span class="card-missing">${esc(statusTxt)}</span></div>
      </div>
    </article>`;
  }

  function renderGrid() {
    const total = state.total;
    els.resultCount.textContent = total ? `${fmtNum(total)} œuvre${total > 1 ? 's' : ''}` : '';
    if (!state.items.length) {
      els.grid.innerHTML = '';
      els.empty.classList.remove('hidden');
      return;
    }
    els.empty.classList.add('hidden');
    els.grid.innerHTML = state.items.map(cardHtml).join('');
  }

  function pageNumbers(cur, total) {
    const out = [];
    if (total <= 1) return out;
    out.push(1);
    const start = Math.max(2, cur - 1);
    const end = Math.min(total - 1, cur + 1);
    if (start > 2) out.push('…');
    for (let i = start; i <= end; i++) out.push(i);
    if (end < total - 1) out.push('…');
    if (total > 1) out.push(total);
    return out;
  }

  function renderPager() {
    if (state.pages <= 1) {
      els.pager.classList.add('hidden');
      els.pager.innerHTML = '';
      return;
    }
    const nums = pageNumbers(state.page, state.pages).map((n) => {
      if (n === '…') return '<span class="dots">…</span>';
      const active = n === state.page;
      return `<button type="button" data-page="${n}" class="${active ? 'active' : ''}" ${active ? 'aria-current="page"' : ''} aria-label="Page ${n}">${n}</button>`;
    }).join('');
    els.pager.innerHTML = `
      <button type="button" data-page="${state.page - 1}" ${state.page <= 1 ? 'disabled' : ''} aria-label="Page précédente">← Précédent</button>
      ${nums}
      <button type="button" data-page="${state.page + 1}" ${state.page >= state.pages ? 'disabled' : ''} aria-label="Page suivante">Suivant →</button>
      <div class="pager-info">Page ${state.page} sur ${state.pages} · ${fmtNum(state.total)} œuvre${state.total > 1 ? 's' : ''}</div>`;
    els.pager.classList.remove('hidden');
  }

  function renderMeta() {
    const s = state.stats || {};
    const st = state.status;
    const parts = [];
    if (s.images != null) parts.push(`<span>${fmtNum(s.images)} images · ${fmtBytes(s.totalBytes)}</span>`);
    if (st && st.backups) parts.push(`<span>Sauvegardes : ${fmtNum(st.backups.count)} (${fmtBytes(st.backups.bytes)})</span>`);
    if (st && st.showsDir) parts.push(`<span>Dossier : <span class="mono">${esc(st.showsDir)}</span></span>`);
    els.metaLine.innerHTML = parts.join('');
  }

  // ---------- événements ----------

  els.loginForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const pw = els.loginPassword.value;
    if (!pw) return;
    els.loginError.classList.add('hidden');
    els.loginSubmit.classList.add('busy');
    els.loginSubmit.textContent = 'Connexion…';
    try {
      await P.api('/api/login', { method: 'POST', body: { password: pw }, noAuthRedirect: true });
      els.loginPassword.value = '';
      state.authed = true;
      await showApp();
    } catch (err) {
      els.loginError.textContent = err.message || 'Connexion impossible';
      els.loginError.classList.remove('hidden');
      els.loginPassword.select();
    } finally {
      els.loginSubmit.classList.remove('busy');
      els.loginSubmit.textContent = 'Se connecter';
    }
  });

  els.btnLogout.addEventListener('click', async () => {
    try { await P.api('/api/logout', { method: 'POST', noAuthRedirect: true }); } catch (_) { /* ignore */ }
    showLogin();
  });

  let searchTimer = null;
  els.searchInput.addEventListener('input', () => {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => {
      state.q = els.searchInput.value.trim();
      state.page = 1;
      loadShows();
    }, 260);
  });

  els.sortSelect.addEventListener('change', () => {
    state.sort = els.sortSelect.value;
    state.page = 1;
    loadShows();
  });

  els.stats.addEventListener('click', (e) => {
    const chip = e.target.closest('[data-filter]');
    if (!chip) return;
    state.filter = chip.dataset.filter;
    state.page = 1;
    loadShows();
  });

  els.btnResetFilters.addEventListener('click', () => {
    state.q = '';
    state.filter = 'all';
    state.sort = 'title';
    state.page = 1;
    els.searchInput.value = '';
    els.sortSelect.value = 'title';
    loadShows();
  });

  els.btnRefresh.addEventListener('click', async () => {
    els.btnRefresh.classList.add('busy');
    try {
      await loadStatus(true);
      await loadShows({ refresh: true });
      toast('Liste actualisée', 'success');
    } finally {
      els.btnRefresh.classList.remove('busy');
    }
  });

  els.btnClearCache.addEventListener('click', async () => {
    const ok = await confirmDialog('Vider le cache des miniatures ?\n\nLes fichiers de config/thumbs et le cache local du portail seront supprimés. Les images d’origine ne sont pas touchées.');
    if (!ok) return;
    els.btnClearCache.classList.add('busy');
    try {
      const r = await P.api('/api/cache/clear', { method: 'POST' });
      toast(`${r.message} · ${fmtBytes(r.removedBytes)} libérés`, 'success');
      await loadShows();
    } catch (e) {
      toast(e.message, 'error');
    } finally {
      els.btnClearCache.classList.remove('busy');
    }
  });

  els.grid.addEventListener('click', (e) => {
    const card = e.target.closest('.card');
    if (card && card.dataset.base) window.Detail.open(card.dataset.base);
  });

  els.grid.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    const card = e.target.closest('.card');
    if (!card) return;
    e.preventDefault();
    window.Detail.open(card.dataset.base);
  });

  // Image cassée / disparue → placeholder
  els.grid.addEventListener('error', (e) => {
    const img = e.target;
    if (!img || img.tagName !== 'IMG' || !img.closest('.card-poster')) return;
    const ph = document.createElement('div');
    ph.className = 'no-poster';
    ph.innerHTML = '<span>!</span><small>Image illisible</small>';
    img.replaceWith(ph);
  }, true);

  els.pager.addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-page]');
    if (!btn || btn.disabled) return;
    const p = Number(btn.dataset.page);
    if (!p || p === state.page) return;
    state.page = p;
    loadShows();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  });

  // ---------- démarrage ----------

  async function boot() {
    state.onUnauthorized = () => {
      if (state.authed) {
        if (window.Detail && window.Detail.isOpen()) window.Detail.close();
        showLogin('Votre session a expiré. Reconnectez-vous.');
      }
    };
    state.onShowChanged = () => {
      loadStatus();
      loadShows();
    };
    try {
      const res = await fetch('/api/me', { credentials: 'same-origin' });
      const me = await res.json();
      if (me && me.authed) {
        await showApp();
        return;
      }
    } catch (_) { /* serveur injoignable */ }
    showLogin();
  }

  boot();
})(window.P);
