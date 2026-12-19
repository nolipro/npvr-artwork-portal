'use strict';

(function (P) {
  const { $, $$, esc, escAttr, KINDS, KIND_META, fmtBytes, fmtDate, artUrl, toast, confirmDialog, t } = P;

  let seq = 0;
  let base = null;
  let detail = null;

  function els() {
    return { drawer: $('#drawer'), overlay: $('#drawerOverlay') };
  }

  function notifyChanged() {
    if (typeof P.state.onShowChanged === 'function') P.state.onShowChanged();
  }

  function skeletonHtml() {
    return `<div class="drawer-inner">
      <div class="d-head">
        <div class="d-head-main"><div class="skel" style="height:24px;width:65%"></div><div class="skel" style="height:12px;width:42%;margin-top:9px"></div></div>
        <button class="icon-btn" type="button" data-action="close-drawer" aria-label="${escAttr(t('common.close'))}">✕</button>
      </div>
      <div class="slots-grid">
        <div class="skel" style="height:250px"></div><div class="skel" style="height:250px"></div>
        <div class="skel" style="height:250px"></div><div class="skel" style="height:250px"></div>
      </div>
    </div>`;
  }

  function slotHtml(k, d) {
    const m = KIND_META[k];
    const a = d.arts[k];
    const statusPill = !a.exists
      ? `<span class="pill pill-muted">${esc(t('detail.status.missing'))}</span>`
      : a.suspect
        ? `<span class="pill pill-warn" title="${escAttr(t('detail.status.suspectTitle'))}">${esc(t('detail.status.suspect'))}</span>`
        : `<span class="pill pill-ok">${esc(t('detail.status.present'))}</span>`;
    const offRatio = a.exists && a.width && a.height && m.aspectRatio
      && Math.abs((a.width / a.height) / m.aspectRatio - 1) > 0.06;
    const preview = a.exists
      ? `<img src="${artUrl(d.base, k, a.mtimeMs)}" alt="${escAttr(m.label)}" loading="lazy">`
      : `<div class="slot-empty">${esc(t('detail.empty'))}<br><small>${t('detail.emptyHint')}</small></div>`;
    const dims = a.exists && a.width && a.height ? `${a.width}×${a.height} · ` : '';
    const ratioWarn = offRatio
      ? ` · <span class="ratio-warn" title="${escAttr(t('detail.ratioWarnTitle', { ratio: m.ratio }))}">${esc(t('detail.ratioWarn', { ratio: m.ratio }))}</span>`
      : '';
    const metaTxt = a.exists
      ? `${dims}${fmtBytes(a.size)} · ${esc(t('detail.modifiedOn', { date: fmtDate(a.mtimeMs) }))}${ratioWarn}`
      : esc(t('detail.noFile'));
    return `<section class="slot ${a.exists ? '' : 'is-missing'}" data-kind="${k}">
      <div class="slot-head">
        <div><h4 class="slot-title">${esc(m.label)}</h4><code class="slot-file">${esc(d.base + m.suffix)}</code></div>
        ${statusPill}
      </div>
      <div class="slot-guide" title="${escAttr(t('detail.guideTitle'))}"><span>${esc(t('detail.ideal'))}</span> <strong>${esc(m.ideal)}</strong> <span>· ${esc(m.ratio)}</span></div>
      <div class="slot-preview">${preview}</div>
      <div class="slot-meta">${metaTxt}</div>
      <div class="slot-actions">
        <label class="btn btn-primary btn-sm" tabindex="0" data-upload-label="${k}">${esc(t(a.exists ? 'detail.replace' : 'detail.add'))}<input type="file" accept="image/jpeg,image/png,image/webp,image/gif,image/heic,image/heif" data-upload-kind="${k}" hidden></label>
        <button class="btn btn-ghost btn-sm" type="button" data-action="toggle-url" data-kind="${k}">${esc(t('detail.fromUrl'))}</button>
        ${a.exists ? `<button class="btn btn-danger-ghost btn-sm" type="button" data-action="delete-art" data-kind="${k}">${esc(t('common.delete'))}</button>` : ''}
      </div>
      <form class="url-form" data-url-form="${k}" hidden>
        <input type="url" inputmode="url" autocomplete="off" spellcheck="false" placeholder="${escAttr(t('detail.urlPlaceholder'))}" aria-label="${escAttr(t('detail.urlAria', { label: m.label }))}" required>
        <button class="btn btn-primary btn-sm" type="submit">${esc(t('detail.import'))}</button>
        <button class="btn btn-ghost btn-sm" type="button" data-action="toggle-url" data-kind="${k}">${esc(t('common.cancel'))}</button>
      </form>
      <div class="slot-progress" data-progress="${k}" hidden><div class="bar"><i></i></div><span class="pct">0 %</span></div>
    </section>`;
  }

  function guideHtml() {
    const rows = KINDS.map((k) => {
      const m = KIND_META[k];
      const minTxt = m.min && m.min !== '—' ? ` · min. ${m.min}` : '';
      return `<tr><th scope="row">${esc(m.label)}</th><td><strong>${esc(m.ideal)}</strong><small>${esc(m.ratio + minTxt)}</small></td></tr>`;
    }).join('');
    return `<details class="art-guide">
      <summary>${esc(t('detail.guideSummary'))}</summary>
      <table class="guide-table">
        <thead><tr><th>${esc(t('detail.guideArtwork'))}</th><th>${esc(t('detail.guideIdealSize'))}</th></tr></thead>
        <tbody>${rows}</tbody>
      </table>
      <p class="hint small">${esc(t('detail.guideHint'))}</p>
    </details>`;
  }

  function metaHtml(d) {
    const info = d.catalog.info;
    if (!info) return '';
    const chips = [];
    if (info.type) chips.push([t('detail.meta.type'), info.type]);
    if (info.year) chips.push([t('detail.meta.year'), info.year]);
    if (info.genre) chips.push([t('detail.meta.genre'), info.genre]);
    if (info.episodeCount) chips.push([t('detail.meta.episodes'), String(info.episodeCount)]);
    chips.push([t('detail.meta.catalog'), `v${info.version}`]);
    const chipsHtml = chips.map(([k, v]) => `<span class="pill pill-muted">${esc(k)}${t('common.labelSep')}<strong style="color:var(--text)">${esc(v)}</strong></span>`).join('');
    return `<div class="d-meta">
      <div class="d-chips">${chipsHtml}</div>
      ${info.description ? `<p class="d-desc clamped" id="dDesc">${esc(info.description)}</p><button class="d-meta-toggle" type="button" data-action="toggle-desc">${esc(t('detail.readMore'))}</button>` : ''}
    </div>`;
  }

  function bannerHtml(d) {
    const items = [];
    if (d.missing.length) items.push(`<li><strong>${esc(t('detail.missing'))}</strong> ${esc(d.missing.map((k) => KIND_META[k].label.toLowerCase()).join(', '))}</li>`);
    if (d.suspect.length) items.push(`<li><strong>${esc(t('detail.suspectImage'))}</strong> ${esc(d.suspect.map((k) => KIND_META[k].label.toLowerCase()).join(', '))}</li>`);
    if (!d.catalog.exists) items.push(`<li><strong>${esc(t('detail.catalogAbsentTitle'))}</strong> ${esc(t('detail.catalogAbsentBody'))}</li>`);
    else if (!d.catalog.valid) items.push(`<li><strong>${esc(t('detail.catalogUnreadableTitle'))}</strong> ${esc(d.catalog.error || t('detail.formatUnknown'))}</li>`);
    if (!items.length) return `<div class="d-banner ok">${esc(t('detail.bannerOk'))}</div>`;
    return `<div class="d-banner"><div><strong>${esc(t('detail.issues'))}</strong><ul>${items.join('')}</ul></div></div>`;
  }

  function catalogHtml(d) {
    const cat = d.catalog;
    const pill = !cat.exists
      ? `<span class="pill pill-muted">${esc(t('detail.catalog.absent'))}</span>`
      : cat.valid
        ? `<span class="pill pill-ok">${esc(t('detail.catalog.valid'))}</span>`
        : `<span class="pill pill-bad">${esc(t('detail.catalog.invalid'))}</span>`;
    let infoTxt;
    if (!cat.exists) infoTxt = t('detail.catalog.noneFound');
    else if (cat.valid) infoTxt = esc(t('detail.catalog.versionInfo', { version: cat.info.version, size: fmtBytes(cat.size), date: fmtDate(cat.mtimeMs) }));
    else infoTxt = esc(t('detail.catalog.problem', { error: cat.error || t('detail.formatUnknown'), size: fmtBytes(cat.size), date: fmtDate(cat.mtimeMs) }));
    const actions = [];
    if (cat.exists && cat.valid) actions.push(`<button class="btn btn-ghost btn-sm" type="button" data-action="catalog-fix">${esc(t('detail.catalog.fix'))}</button>`);
    if (!cat.exists) actions.push(`<button class="btn btn-ghost btn-sm" type="button" data-action="catalog-create">${esc(t('detail.catalog.create'))}</button>`);
    if (cat.exists) actions.push(`<button class="btn btn-danger-ghost btn-sm" type="button" data-action="catalog-delete">${esc(t('detail.catalog.delete'))}</button>`);
    return `<section class="catalog-box ${cat.exists ? (cat.valid ? '' : 'bad') : 'absent'}">
      <div class="catalog-head"><h4>catalog.xml</h4>${pill}</div>
      <p class="hint">${infoTxt}</p>
      <div class="catalog-actions">${actions.join('')}</div>
      <p class="hint small">${t('detail.catalog.explainHtml')}</p>
    </section>`;
  }

  function render() {
    const { drawer } = els();
    if (!drawer) return;
    const scroll = drawer.scrollTop;
    if (!detail) {
      drawer.innerHTML = skeletonHtml();
      return;
    }
    const d = detail;
    drawer.innerHTML = `<div class="drawer-inner">
      <div class="d-head">
        <div class="d-head-main">
          <h2 class="d-title">${esc(d.title)}</h2>
          <div class="d-sub"><code>${esc(d.base)}</code></div>
        </div>
        <button class="icon-btn" type="button" data-action="close-drawer" aria-label="${escAttr(t('common.close'))}">✕</button>
      </div>
      <div class="d-actions-row">
        ${d.nextpvrUrl ? `<a class="btn btn-ghost btn-sm" href="${escAttr(d.nextpvrUrl)}" target="_blank" rel="noopener">${esc(t('detail.openNextpvr'))}</a>` : ''}
        <span class="pill pill-muted">${esc(t('detail.maxPill', { mb: Math.round(d.limits.maxUploadBytes / 1048576) }))}</span>
      </div>
      ${bannerHtml(d)}
      ${metaHtml(d)}
      <h3 class="d-section-title">${esc(t('detail.sectionArtworks'))}</h3>
      ${guideHtml()}
      <div class="slots-grid">${KINDS.map((k) => slotHtml(k, d)).join('')}</div>
      ${catalogHtml(d)}
    </div>`;
    drawer.scrollTop = scroll;
  }

  async function open(newBase) {
    const { drawer, overlay } = els();
    if (!drawer || !overlay) return;
    base = newBase;
    detail = null;
    const my = ++seq;
    drawer.innerHTML = skeletonHtml();
    drawer.classList.add('open');
    drawer.setAttribute('aria-hidden', 'false');
    overlay.classList.remove('hidden');
    document.body.classList.add('drawer-open');
    drawer.scrollTop = 0;
    try {
      const res = await P.api(`/api/show?base=${encodeURIComponent(newBase)}`);
      if (my !== seq) return;
      detail = res.show;
      render();
    } catch (e) {
      if (my !== seq) return;
      toast(e.message, 'error');
      close();
    }
  }

  async function refresh() {
    if (!base || !detail) return;
    const target = base;
    const my = seq;
    try {
      const res = await P.api(`/api/show?base=${encodeURIComponent(target)}`);
      if (my !== seq || base !== target) return;
      detail = res.show;
      render();
    } catch (_) { /* conserver la vue actuelle */ }
  }

  function close() {
    const { drawer, overlay } = els();
    seq++;
    base = null;
    detail = null;
    if (drawer) {
      drawer.classList.remove('open');
      drawer.setAttribute('aria-hidden', 'true');
      drawer.innerHTML = '';
    }
    if (overlay) overlay.classList.add('hidden');
    document.body.classList.remove('drawer-open');
  }

  // ---------- upload ----------

  function finishBusy(kind) {
    const slot = $(`.slot[data-kind="${kind}"]`);
    if (slot) slot.classList.remove('busy');
    const prog = $(`[data-progress="${kind}"]`);
    if (prog) { prog.hidden = true; prog.classList.remove('indeterminate'); }
  }

  function uploadArt(kind, file) {
    if (!file || !detail || !base) return;
    if (file.size === 0) { toast(t('detail.emptyFile'), 'error'); return; }
    const max = (detail.limits && detail.limits.maxUploadBytes) || 25 * 1024 * 1024;
    if (file.size > max) { toast(t('detail.fileTooLarge', { mb: Math.round(max / 1048576) }), 'error'); return; }
    const slot = $(`.slot[data-kind="${kind}"]`);
    const prog = $(`[data-progress="${kind}"]`);
    if (slot) slot.classList.add('busy');
    if (prog) {
      prog.hidden = false;
      prog.querySelector('.pct').textContent = '0 %';
      prog.querySelector('.bar i').style.width = '0%';
    }
    const xhr = new XMLHttpRequest();
    const targetBase = base;
    const targetKind = kind;
    xhr.open('POST', `/api/art?base=${encodeURIComponent(targetBase)}&kind=${encodeURIComponent(targetKind)}`);
    xhr.withCredentials = true;
    xhr.setRequestHeader('X-Portal-Action', '1');
    xhr.setRequestHeader('X-Portal-Lang', P.lang());
    xhr.setRequestHeader('Content-Type', file.type || 'application/octet-stream');
    xhr.upload.onprogress = (e) => {
      if (!prog || !e.lengthComputable) return;
      const pct = Math.min(100, Math.round((e.loaded / e.total) * 100));
      prog.querySelector('.bar i').style.width = `${pct}%`;
      prog.querySelector('.pct').textContent = pct >= 100 ? t('detail.processing') : `${pct} %`;
    };
    const fail = (msg) => {
      finishBusy(targetKind);
      toast(msg, 'error');
    };
    xhr.onerror = () => fail(t('detail.uploadFailed'));
    xhr.onabort = () => fail(t('detail.uploadAborted'));
    xhr.onload = () => {
      let data = null;
      try { data = JSON.parse(xhr.responseText); } catch (_) { /* ignore */ }
      if (xhr.status === 401) {
        if (typeof P.state.onUnauthorized === 'function') P.state.onUnauthorized();
        close();
        return;
      }
      if (xhr.status >= 200 && xhr.status < 300 && data && data.ok) {
        if (base === targetBase) {
          detail = data.show;
          render();
        }
        const catalogMissing = data.show && data.show.catalog && !data.show.catalog.exists;
        const warning = data.warning || (catalogMissing && !data.catalogUpdated ? t('detail.catalogMissingWarn') : null);
        toast(warning ? `${data.message} — ${warning}` : data.message, warning ? 'warn' : 'success');
        notifyChanged();
      } else {
        fail((data && data.error) || t('common.errorStatus', { status: xhr.status }));
      }
    };
    xhr.send(file);
  }

  // ---------- import depuis une URL ----------

  async function importFromUrl(kind, url, form) {
    if (!detail || !base) return;
    const targetBase = base;
    const slot = $(`.slot[data-kind="${kind}"]`);
    const prog = $(`[data-progress="${kind}"]`);
    if (slot) slot.classList.add('busy');
    if (prog) {
      prog.hidden = false;
      prog.classList.add('indeterminate');
      const pct = prog.querySelector('.pct');
      if (pct) pct.textContent = t('detail.downloading');
    }
    try {
      const r = await P.api('/api/art/from-url', { method: 'POST', body: { base: targetBase, kind, url } });
      if (base === targetBase) {
        detail = r.show;
        render();
      }
      const catalogMissing = r.show && r.show.catalog && !r.show.catalog.exists;
      const warning = r.warning || (catalogMissing && !r.catalogUpdated ? t('detail.catalogMissingWarn') : null);
      toast(warning ? `${r.message} — ${warning}` : r.message, warning ? 'warn' : 'success');
      notifyChanged();
    } catch (e) {
      finishBusy(kind);
      toast(e.message, 'error');
    }
  }

  // ---------- actions ----------

  async function deleteArt(kind) {
    if (!detail) return;
    const label = KIND_META[kind].label.toLowerCase();
    const ok = await confirmDialog(t('detail.deleteConfirm', { label, title: detail.title }));
    if (!ok) return;
    try {
      const r = await P.api('/api/art/delete', { method: 'POST', body: { base: detail.base, kind } });
      toast(r.message || t('detail.imageDeleted'), 'success');
      notifyChanged();
      if (r.show) { detail = r.show; render(); } else { close(); }
    } catch (e) { toast(e.message, 'error'); }
  }

  async function catalogAction(action) {
    if (!detail) return;
    if (action === 'delete') {
      const ok = await confirmDialog(t('detail.catalogDeleteConfirm', { title: detail.title }));
      if (!ok) return;
    } else if (action === 'create') {
      const ok = await confirmDialog(t('detail.catalogCreateConfirm', { title: detail.title }));
      if (!ok) return;
    }
    try {
      const r = await P.api('/api/catalog', { method: 'POST', body: { base: detail.base, action } });
      toast(r.message || t('detail.catalogUpdated'), 'success');
      notifyChanged();
      if (r.show) { detail = r.show; render(); } else { close(); }
    } catch (e) { toast(e.message, 'error'); }
  }

  // ---------- listeners ----------

  const drawer = $('#drawer');
  const overlay = $('#drawerOverlay');

  if (overlay) overlay.addEventListener('click', () => close());

  if (drawer) {
    drawer.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-action]');
      if (!btn) return;
      const action = btn.dataset.action;
      if (action === 'close-drawer') { close(); return; }
      if (action === 'delete-art') { deleteArt(btn.dataset.kind); return; }
      if (action === 'toggle-url') {
        const k = btn.dataset.kind;
        const form = drawer.querySelector(`.url-form[data-url-form="${k}"]`);
        if (!form) return;
        const willShow = form.hidden;
        $$('.url-form', drawer).forEach((f) => { if (f !== form) f.hidden = true; });
        form.hidden = !willShow;
        if (willShow) {
          const inp = form.querySelector('input');
          if (inp) setTimeout(() => inp.focus(), 30);
        }
        return;
      }
      if (action === 'catalog-fix') { catalogAction('fix'); return; }
      if (action === 'catalog-create') { catalogAction('create'); return; }
      if (action === 'catalog-delete') { catalogAction('delete'); return; }
      if (action === 'toggle-desc') {
        const p = $('#dDesc');
        if (!p) return;
        const clamped = p.classList.toggle('clamped');
        btn.textContent = clamped ? t('detail.readMore') : t('detail.showLess');
      }
    });

    drawer.addEventListener('submit', (e) => {
      const form = e.target.closest('.url-form');
      if (!form) return;
      e.preventDefault();
      const kind = form.dataset.urlForm;
      const input = form.querySelector('input');
      const url = ((input && input.value) || '').trim();
      if (!url) {
        toast(t('detail.urlRequired'), 'warn');
        if (input) input.focus();
        return;
      }
      if (!/^https?:\/\//i.test(url)) {
        toast(t('detail.urlScheme'), 'error');
        if (input) input.focus();
        return;
      }
      importFromUrl(kind, url, form);
    });

    drawer.addEventListener('change', (e) => {
      const inp = e.target.closest('[data-upload-kind]');
      if (!inp) return;
      const file = inp.files && inp.files[0];
      const kind = inp.dataset.uploadKind;
      inp.value = '';
      if (file) uploadArt(kind, file);
    });

    drawer.addEventListener('keydown', (e) => {
      if (e.key !== 'Enter' && e.key !== ' ') return;
      const label = e.target.closest && e.target.closest('label[data-upload-label]');
      if (!label) return;
      e.preventDefault();
      const inp = label.querySelector('input[type="file"]');
      if (inp) inp.click();
    });

    drawer.addEventListener('dragover', (e) => {
      const slot = e.target.closest && e.target.closest('.slot');
      if (!slot) return;
      e.preventDefault();
      slot.classList.add('drag-over');
    });
    drawer.addEventListener('dragleave', (e) => {
      const slot = e.target.closest && e.target.closest('.slot');
      if (slot && !slot.contains(e.relatedTarget)) slot.classList.remove('drag-over');
    });
    drawer.addEventListener('drop', (e) => {
      const slot = e.target.closest && e.target.closest('.slot');
      if (!slot) return;
      e.preventDefault();
      slot.classList.remove('drag-over');
      const file = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
      if (file) uploadArt(slot.dataset.kind, file);
    });
  }

  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    const dlg = $('#confirmDialog');
    if (dlg && dlg.open) return;
    if (drawer && drawer.classList.contains('open')) close();
  });

  window.Detail = {
    open,
    close,
    refresh,
    isOpen: () => !!(drawer && drawer.classList.contains('open')),
  };
})(window.P);
