'use strict';

(function (P) {
  const { $, $$, esc, escAttr, KINDS, KIND_META, fmtBytes, fmtDate, artUrl, toast, confirmDialog } = P;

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
        <button class="icon-btn" type="button" data-action="close-drawer" aria-label="Fermer">✕</button>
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
      ? '<span class="pill pill-muted">Manquante</span>'
      : a.suspect
        ? '<span class="pill pill-warn" title="Moins de 2 Ko : image probablement corrompue">Suspecte</span>'
        : '<span class="pill pill-ok">Présente</span>';
    const offRatio = a.exists && a.width && a.height && m.aspectRatio
      && Math.abs((a.width / a.height) / m.aspectRatio - 1) > 0.06;
    const preview = a.exists
      ? `<img src="${artUrl(d.base, k, a.mtimeMs)}" alt="${escAttr(m.label)}" loading="lazy">`
      : `<div class="slot-empty">Aucune image<br><small>Glissez un fichier ici<br>ou utilisez les boutons ci-dessous</small></div>`;
    const dims = a.exists && a.width && a.height ? `${a.width}×${a.height} · ` : '';
    const metaTxt = a.exists
      ? `${dims}${fmtBytes(a.size)} · modifié le ${fmtDate(a.mtimeMs)}${offRatio ? ` · <span class="ratio-warn" title="Le rapport largeur/hauteur s’écarte du format idéal (${escAttr(m.ratio)})">ratio inhabituel (attendu ${esc(m.ratio)})</span>` : ''}`
      : 'Aucun fichier enregistré';
    return `<section class="slot ${a.exists ? '' : 'is-missing'}" data-kind="${k}">
      <div class="slot-head">
        <div><h4 class="slot-title">${esc(m.label)}</h4><code class="slot-file">${esc(d.base + m.suffix)}</code></div>
        ${statusPill}
      </div>
      <div class="slot-guide" title="Dimensions recommandées pour ce type d’artwork"><span>Idéal :</span> <strong>${esc(m.ideal)}</strong> <span>· ${esc(m.ratio)}</span></div>
      <div class="slot-preview">${preview}</div>
      <div class="slot-meta">${metaTxt}</div>
      <div class="slot-actions">
        <label class="btn btn-primary btn-sm" tabindex="0" data-upload-label="${k}">${a.exists ? 'Remplacer' : 'Ajouter'} l’image<input type="file" accept="image/jpeg,image/png,image/webp,image/gif,image/heic,image/heif" data-upload-kind="${k}" hidden></label>
        <button class="btn btn-ghost btn-sm" type="button" data-action="toggle-url" data-kind="${k}">Depuis une URL</button>
        ${a.exists ? `<button class="btn btn-danger-ghost btn-sm" type="button" data-action="delete-art" data-kind="${k}">Supprimer</button>` : ''}
      </div>
      <form class="url-form" data-url-form="${k}" hidden>
        <input type="url" inputmode="url" autocomplete="off" spellcheck="false" placeholder="https://exemple.com/image.jpg" aria-label="URL de l’image (${escAttr(m.label)})" required>
        <button class="btn btn-primary btn-sm" type="submit">Importer</button>
        <button class="btn btn-ghost btn-sm" type="button" data-action="toggle-url" data-kind="${k}">Annuler</button>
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
      <summary>Guide des tailles d’images</summary>
      <table class="guide-table">
        <thead><tr><th>Artwork</th><th>Taille idéale</th></tr></thead>
        <tbody>${rows}</tbody>
      </table>
      <p class="hint small">Les images sont converties en JPEG si besoin. Un format différent du guide reste accepté, mais NextPVR peut le recadrer ou le déformer.</p>
    </details>`;
  }

  function metaHtml(d) {
    const info = d.catalog.info;
    if (!info) return '';
    const chips = [];
    if (info.type) chips.push(['Type', info.type]);
    if (info.year) chips.push(['Année', info.year]);
    if (info.genre) chips.push(['Genre', info.genre]);
    if (info.episodeCount) chips.push(['Épisodes', String(info.episodeCount)]);
    chips.push(['Catalog', `v${info.version}`]);
    const chipsHtml = chips.map(([k, v]) => `<span class="pill pill-muted">${esc(k)}&nbsp;: <strong style="color:var(--text)">${esc(v)}</strong></span>`).join('');
    return `<div class="d-meta">
      <div class="d-chips">${chipsHtml}</div>
      ${info.description ? `<p class="d-desc clamped" id="dDesc">${esc(info.description)}</p><button class="d-meta-toggle" type="button" data-action="toggle-desc">Lire la suite</button>` : ''}
    </div>`;
  }

  function bannerHtml(d) {
    const items = [];
    if (d.missing.length) items.push(`<li><strong>Manquant :</strong> ${d.missing.map((k) => KIND_META[k].label.toLowerCase()).join(', ')}</li>`);
    if (d.suspect.length) items.push(`<li><strong>Image suspecte (&lt; 2 Ko) :</strong> ${d.suspect.map((k) => KIND_META[k].label.toLowerCase()).join(', ')}</li>`);
    if (!d.catalog.exists) items.push('<li><strong>catalog.xml absent :</strong> les fichiers ajoutés ne seront peut-être pas affichés par NextPVR.</li>');
    else if (!d.catalog.valid) items.push(`<li><strong>catalog.xml illisible :</strong> ${esc(d.catalog.error || 'format non reconnu')}</li>`);
    if (!items.length) return '<div class="d-banner ok">Tous les artworks sont présents et le catalog.xml est valide.</div>';
    return `<div class="d-banner"><div><strong>Points à corriger</strong><ul>${items.join('')}</ul></div></div>`;
  }

  function catalogHtml(d) {
    const cat = d.catalog;
    const pill = !cat.exists
      ? '<span class="pill pill-muted">Absent</span>'
      : cat.valid
        ? '<span class="pill pill-ok">Valide</span>'
        : '<span class="pill pill-bad">Illisible</span>';
    let infoTxt;
    if (!cat.exists) infoTxt = 'Aucun <code>catalog.xml</code> trouvé pour cette œuvre.';
    else if (cat.valid) infoTxt = `Version ${esc(cat.info.version)} · ${fmtBytes(cat.size)} · modifié le ${fmtDate(cat.mtimeMs)}`;
    else infoTxt = `Problème : ${esc(cat.error || 'format non reconnu')} · ${fmtBytes(cat.size)} · ${fmtDate(cat.mtimeMs)}`;
    const actions = [];
    if (cat.exists && cat.valid) actions.push('<button class="btn btn-ghost btn-sm" type="button" data-action="catalog-fix">Réparer les chemins</button>');
    if (!cat.exists) actions.push('<button class="btn btn-ghost btn-sm" type="button" data-action="catalog-create">Créer un catalog.xml minimal</button>');
    if (cat.exists) actions.push('<button class="btn btn-danger-ghost btn-sm" type="button" data-action="catalog-delete">Supprimer le catalog.xml</button>');
    return `<section class="catalog-box ${cat.exists ? (cat.valid ? '' : 'bad') : 'absent'}">
      <div class="catalog-head"><h4>catalog.xml</h4>${pill}</div>
      <p class="hint">${infoTxt}</p>
      <div class="catalog-actions">${actions.join('')}</div>
      <p class="hint small">« Réparer » réaligne les entrées Poster / Landscape / FanArt / Banner sur les fichiers présents et retire les entrées locales orphelines. Supprimer le <code>catalog.xml</code> force NextPVR à le régénérer au prochain accès. Une sauvegarde est créée avant chaque modification dans <code>artwork-portal-backups</code>.</p>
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
        <button class="icon-btn" type="button" data-action="close-drawer" aria-label="Fermer">✕</button>
      </div>
      <div class="d-actions-row">
        ${d.nextpvrUrl ? `<a class="btn btn-ghost btn-sm" href="${escAttr(d.nextpvrUrl)}" target="_blank" rel="noopener">Ouvrir dans NextPVR ↗</a>` : ''}
        <span class="pill pill-muted">Max ${Math.round(d.limits.maxUploadBytes / 1048576)} Mo · JPG / PNG / WebP / GIF / HEIC</span>
      </div>
      ${bannerHtml(d)}
      ${metaHtml(d)}
      <h3 class="d-section-title">Artworks</h3>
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
    if (file.size === 0) { toast('Fichier vide', 'error'); return; }
    const max = (detail.limits && detail.limits.maxUploadBytes) || 25 * 1024 * 1024;
    if (file.size > max) { toast(`Fichier trop volumineux (max ${Math.round(max / 1048576)} Mo)`, 'error'); return; }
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
    xhr.setRequestHeader('Content-Type', file.type || 'application/octet-stream');
    xhr.upload.onprogress = (e) => {
      if (!prog || !e.lengthComputable) return;
      const pct = Math.min(100, Math.round((e.loaded / e.total) * 100));
      prog.querySelector('.bar i').style.width = `${pct}%`;
      prog.querySelector('.pct').textContent = pct >= 100 ? 'Traitement…' : `${pct} %`;
    };
    const fail = (msg) => {
      finishBusy(targetKind);
      toast(msg, 'error');
    };
    xhr.onerror = () => fail('Échec du transfert');
    xhr.onabort = () => fail('Transfert annulé');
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
        const warning = data.warning || (catalogMissing && !data.catalogUpdated ? 'catalog.xml absent : pensez à le créer pour que NextPVR référence l’image.' : null);
        toast(warning ? `${data.message} — ${warning}` : data.message, warning ? 'warn' : 'success');
        notifyChanged();
      } else {
        fail((data && data.error) || `Erreur ${xhr.status}`);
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
      if (pct) pct.textContent = 'Téléchargement…';
    }
    try {
      const r = await P.api('/api/art/from-url', { method: 'POST', body: { base: targetBase, kind, url } });
      if (base === targetBase) {
        detail = r.show;
        render();
      }
      const catalogMissing = r.show && r.show.catalog && !r.show.catalog.exists;
      const warning = r.warning || (catalogMissing && !r.catalogUpdated ? 'catalog.xml absent : pensez à le créer pour que NextPVR référence l’image.' : null);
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
    const ok = await confirmDialog(`Supprimer ${label} de « ${detail.title} » ?\n\nL’image sera copiée dans artwork-portal-backups puis supprimée, et son entrée sera retirée du catalog.xml.`);
    if (!ok) return;
    try {
      const r = await P.api('/api/art/delete', { method: 'POST', body: { base: detail.base, kind } });
      toast(r.message || 'Image supprimée', 'success');
      notifyChanged();
      if (r.show) { detail = r.show; render(); } else { close(); }
    } catch (e) { toast(e.message, 'error'); }
  }

  async function catalogAction(action) {
    if (!detail) return;
    if (action === 'delete') {
      const ok = await confirmDialog(`Supprimer le catalog.xml de « ${detail.title} » ?\n\nUne sauvegarde sera créée. NextPVR le régénérera au prochain accès (les artworks locaux restent en place).`);
      if (!ok) return;
    } else if (action === 'create') {
      const ok = await confirmDialog(`Créer un catalog.xml minimal pour « ${detail.title} » ?\n\nIl référencera uniquement les artworks présents dans media/shows (Version 1.2, sans description).`);
      if (!ok) return;
    }
    try {
      const r = await P.api('/api/catalog', { method: 'POST', body: { base: detail.base, action } });
      toast(r.message || 'Catalog mis à jour', 'success');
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
        btn.textContent = clamped ? 'Lire la suite' : 'Réduire';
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
        toast('Saisissez l’URL d’une image', 'warn');
        if (input) input.focus();
        return;
      }
      if (!/^https?:\/\//i.test(url)) {
        toast('L’URL doit commencer par http:// ou https://', 'error');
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
    isOpen: () => !!(drawer && drawer.classList.contains('open')),
  };
})(window.P);
