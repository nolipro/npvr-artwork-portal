'use strict';

(function () {
  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  const KINDS = ['poster', 'fanart', 'landscape', 'banner'];
  const KIND_META = {
    poster: { label: 'Affiche', elem: 'Poster', suffix: '.jpg', hint: 'Portrait 2:3', ideal: '680 × 1000 px', min: '500 × 750 px', ratio: '2:3 portrait', aspectRatio: 680 / 1000 },
    fanart: { label: 'Fanart', elem: 'FanArt', suffix: '.fanart.jpg', hint: 'Fond d’écran 16:9', ideal: '1920 × 1080 px', min: '1280 × 720 px', ratio: '16:9', aspectRatio: 16 / 9 },
    landscape: { label: 'Paysage', elem: 'Landscape', suffix: '.landscape.jpg', hint: 'Format paysage 16:9', ideal: '1920 × 1080 px', min: '1280 × 720 px', ratio: '16:9', aspectRatio: 16 / 9 },
    banner: { label: 'Bannière', elem: 'Banner', suffix: '.banner.jpg', hint: 'Bannière large 5,4:1', ideal: '758 × 140 px', min: '—', ratio: '5,4:1 (large)', aspectRatio: 758 / 140 },
  };

  function fmtBytes(n) {
    if (n == null || Number.isNaN(Number(n))) return '—';
    n = Number(n);
    if (n < 1024) return `${n} o`;
    if (n < 1024 * 1024) return `${(n / 1024).toFixed(n < 10240 ? 1 : 0)} Ko`;
    if (n < 1024 * 1024 * 1024) return `${(n / 1048576).toFixed(1)} Mo`;
    return `${(n / 1073741824).toFixed(2)} Go`;
  }
  const fmtNum = (n) => (Number(n) || 0).toLocaleString('fr-FR');
  const fmtDate = (ms) => (ms ? new Date(ms).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' }) : '—');
  const fmtDateTime = (ms) => (ms ? new Date(ms).toLocaleString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '—');

  const thumbUrl = (base, kind, v) => `/api/art?base=${encodeURIComponent(base)}&kind=${kind}&thumb=1&v=${Math.round(v || 0)}`;
  const artUrl = (base, kind, v) => `/api/art?base=${encodeURIComponent(base)}&kind=${kind}&v=${Math.round(v || 0)}`;

  function toast(msg, type = 'success') {
    const root = $('#toasts');
    if (!root) return;
    const el = document.createElement('div');
    el.className = `toast toast-${type}`;
    el.setAttribute('role', type === 'error' ? 'alert' : 'status');
    el.textContent = String(msg);
    root.appendChild(el);
    const ttl = type === 'error' ? 6500 : type === 'warn' ? 5000 : 3500;
    setTimeout(() => {
      el.classList.add('out');
      setTimeout(() => el.remove(), 280);
    }, ttl);
  }

  function confirmDialog(message) {
    return new Promise((resolve) => {
      const dlg = $('#confirmDialog');
      if (!dlg || typeof dlg.showModal !== 'function') { resolve(window.confirm(message)); return; }
      $('#confirmText').textContent = message;
      const onClose = () => {
        dlg.removeEventListener('close', onClose);
        resolve(dlg.returnValue === 'ok');
      };
      dlg.addEventListener('close', onClose);
      dlg.returnValue = '';
      dlg.showModal();
    });
  }

  const P = {
    $, $$, esc, escAttr: esc, KINDS, KIND_META, fmtBytes, fmtNum, fmtDate, fmtDateTime, thumbUrl, artUrl, toast, confirmDialog,
    state: {
      authed: false, status: null, stats: null,
      q: '', filter: 'all', sort: 'title', page: 1, pages: 1, total: 0, items: [],
      onUnauthorized: null, onShowChanged: null,
    },
  };

  P.api = async function api(path, opts = {}) {
    const init = { method: opts.method || 'GET', headers: { ...(opts.headers || {}) }, credentials: 'same-origin' };
    if (opts.body !== undefined) {
      init.body = JSON.stringify(opts.body);
      init.headers['Content-Type'] = 'application/json';
    }
    if (init.method !== 'GET' && init.method !== 'HEAD') init.headers['X-Portal-Action'] = '1';
    let res;
    try { res = await fetch(path, init); } catch (_) { throw new Error('Serveur injoignable'); }
    let data = null;
    try { data = await res.json(); } catch (_) { /* pas de JSON */ }
    if (res.status === 401 && !opts.noAuthRedirect && typeof P.state.onUnauthorized === 'function') {
      P.state.onUnauthorized();
    }
    if (!res.ok) throw new Error((data && data.error) || `Erreur ${res.status}`);
    return data;
  };

  window.P = P;
})();
