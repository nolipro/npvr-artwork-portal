'use strict';

(function () {
  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
  const I18n = window.I18n;
  const t = (key, vars) => I18n.t(key, vars);

  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  const KINDS = ['poster', 'fanart', 'landscape', 'banner'];
  const KIND_META = {
    poster: {
      get label() { return t('kind.poster'); }, get ratio() { return t('kind.poster.ratio'); },
      elem: 'Poster', suffix: '.jpg', ideal: '680 × 1000 px', min: '500 × 750 px', aspectRatio: 680 / 1000,
    },
    fanart: {
      get label() { return t('kind.fanart'); }, get ratio() { return t('kind.fanart.ratio'); },
      elem: 'FanArt', suffix: '.fanart.jpg', ideal: '1920 × 1080 px', min: '1280 × 720 px', aspectRatio: 16 / 9,
    },
    landscape: {
      get label() { return t('kind.landscape'); }, get ratio() { return t('kind.landscape.ratio'); },
      elem: 'Landscape', suffix: '.landscape.jpg', ideal: '1920 × 1080 px', min: '1280 × 720 px', aspectRatio: 16 / 9,
    },
    banner: {
      get label() { return t('kind.banner'); }, get ratio() { return t('kind.banner.ratio'); },
      elem: 'Banner', suffix: '.banner.jpg', ideal: '758 × 140 px', min: '—', aspectRatio: 758 / 140,
    },
  };

  function fmtBytes(n) {
    if (n == null || Number.isNaN(Number(n))) return '—';
    n = Number(n);
    if (n < 1024) return `${n} ${t('unit.b')}`;
    if (n < 1024 * 1024) return `${(n / 1024).toFixed(n < 10240 ? 1 : 0)} ${t('unit.kb')}`;
    if (n < 1024 * 1024 * 1024) return `${(n / 1048576).toFixed(1)} ${t('unit.mb')}`;
    return `${(n / 1073741824).toFixed(2)} ${t('unit.gb')}`;
  }
  const fmtNum = (n) => (Number(n) || 0).toLocaleString(I18n.locale());
  const fmtDate = (ms) => (ms ? new Date(ms).toLocaleDateString(I18n.locale(), { day: 'numeric', month: 'short', year: 'numeric' }) : '—');
  const fmtDateTime = (ms) => (ms ? new Date(ms).toLocaleString(I18n.locale(), { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '—');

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
    lang: () => I18n.lang(),
    t,
    state: {
      authed: false, status: null, stats: null,
      q: '', filter: 'all', sort: 'title', page: 1, pages: 1, total: 0, items: [],
      onUnauthorized: null, onShowChanged: null,
    },
  };

  P.api = async function api(path, opts = {}) {
    const init = { method: opts.method || 'GET', headers: { ...(opts.headers || {}) }, credentials: 'same-origin' };
    init.headers['X-Portal-Lang'] = P.lang();
    if (opts.body !== undefined) {
      init.body = JSON.stringify(opts.body);
      init.headers['Content-Type'] = 'application/json';
    }
    if (init.method !== 'GET' && init.method !== 'HEAD') init.headers['X-Portal-Action'] = '1';
    let res;
    try { res = await fetch(path, init); } catch (_) { throw new Error(t('common.serverUnreachable')); }
    let data = null;
    try { data = await res.json(); } catch (_) { /* pas de JSON */ }
    if (res.status === 401 && !opts.noAuthRedirect && typeof P.state.onUnauthorized === 'function') {
      P.state.onUnauthorized();
    }
    if (!res.ok) throw new Error((data && data.error) || t('common.errorStatus', { status: res.status }));
    return data;
  };

  window.P = P;
})();
