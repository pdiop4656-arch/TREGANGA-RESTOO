/* TerangaResto — « Mon thème » : INSPECTEUR VISUEL (chargé uniquement dans l'aperçu ?tr_editeur=perso).
   Tourne dans le cadre de prévisualisation (même origine que le tableau de bord). Ne modifie aucune donnée :
   il signale la sélection et les textes saisis à l'éditeur (page parente), qui détient le brouillon et
   renvoie les surcharges à afficher. Survol : contour discret + étiquette ; clic : sélection précise
   (l'élément le plus profond sous le curseur) ; double-clic : modification directe d'un texte.
   Blocs de code isolés (ex. NAYA) : relais vers l'inspecteur injecté dans le cadre du bloc. */
'use strict';
(function () {
  if (window.TRP_INSPECTEUR || window.parent === window) return;
  const ORIGINE = location.origin, envoyer = m => { try { window.parent.postMessage(m, ORIGINE); } catch (e) {} };
  const page = () => document.getElementById('trbPage');
  let partie = null, actif = true, selection = null, base = null, surcharges = null, pageCourante = null;

  const css = document.createElement('style');
  css.textContent = `#trbPage [data-trb]{cursor:pointer}
  .trp-cadre{position:absolute;pointer-events:none;z-index:2147483000;border:2px solid #2563eb;border-radius:3px;transition:left .06s,top .06s,width .06s,height .06s}
  .trp-cadre.survol{border:1px solid rgba(37,99,235,.75);background:rgba(37,99,235,.04)}
  .trp-etiquette{position:absolute;top:-21px;left:-2px;background:#2563eb;color:#fff;font:600 11px/1 system-ui,sans-serif;padding:4px 7px;border-radius:4px 4px 0 0;white-space:nowrap;pointer-events:auto}
  .trp-cadre.survol .trp-etiquette{background:rgba(37,99,235,.85)}
  .trp-etiquette button{margin-left:6px;border:0;background:rgba(255,255,255,.2);color:#fff;border-radius:3px;font:inherit;padding:1px 5px;cursor:pointer}
  [contenteditable="true"]{outline:2px solid #f59e0b!important;outline-offset:2px;cursor:text}
  body.trp-inactif #trbPage [data-trb]{cursor:auto}
  #trThemeBandeauApercu{display:none!important}`;
  document.head.appendChild(css);
  const calque = document.createElement('div'); calque.style.cssText = 'position:absolute;top:0;left:0;width:0;height:0;z-index:2147482980';
  const cadreSel = document.createElement('div'); cadreSel.className = 'trp-cadre'; cadreSel.style.display = 'none';
  const cadreSurvol = document.createElement('div'); cadreSurvol.className = 'trp-cadre survol'; cadreSurvol.style.display = 'none';
  calque.append(cadreSurvol, cadreSel); document.body.appendChild(calque);

  const nom = el => { const t = el.dataset.trbType; return (window.TRB && TRB.widgets[t] && TRB.widgets[t].libelle) || t; };
  const elDe = id => page() && page().querySelector(`[data-trb="${CSS.escape(id)}"]`);
  const parentNoeud = el => { let p = el.parentElement; while (p && p !== page()) { if (p.dataset && p.dataset.trb) return p; p = p.parentElement; } return null; };
  function placer(c, el) {
    if (!el || !el.isConnected) { c.style.display = 'none'; return; }
    const r = el.getBoundingClientRect(); c.style.display = 'block';
    c.style.left = (r.left + scrollX) + 'px'; c.style.top = (r.top + scrollY) + 'px'; c.style.width = r.width + 'px'; c.style.height = Math.max(r.height, 6) + 'px';
  }
  function majSelection() {
    const n = selection && elDe(selection), el = n && partie === 'logo' ? (n.querySelector('.trb-logo') || n) : n; placer(cadreSel, el);
    cadreSel.innerHTML = el ? `<span class="trp-etiquette">${partie === 'logo' ? 'Logo' : nom(el)}${parentNoeud(el) ? '<button type="button" data-a="parent" title="Sélectionner l’élément parent">↑ Parent</button>' : ''}</span>` : '';
  }
  cadreSel.addEventListener('click', ev => { const b = ev.target.closest('[data-a="parent"]'); if (!b) return; ev.stopPropagation(); const el = selection && elDe(selection), p = el && parentNoeud(el); if (p) choisir(p.dataset.trb); });
  // Couleurs RÉELLEMENT appliquées (fond effectif : premier ancêtre non transparent), pour l'éditeur.
  function couleurs(el) {
    if (!el) return null; const cs = getComputedStyle(el); let n = el, fond = null;
    while (n && n.nodeType === 1) { const b = getComputedStyle(n).backgroundColor; if (b && !/rgba\([^)]*,\s*0\)|transparent/.test(b)) { fond = b; break; } n = n.parentElement; }
    return {fond: fond || 'rgb(255, 255, 255)', texte: cs.color, bordure: parseFloat(cs.borderTopWidth) ? cs.borderTopColor : null, opacite: cs.opacity};
  }
  function choisir(id) { selection = id; partie = null; majSelection(); const el = elDe(id); envoyer({type: 'trp-selection', id, nodeType: el && el.dataset.trbType, couleurs: couleurs(el)}); }

  function arbre() {
    const visiter = conteneur => [...conteneur.querySelectorAll('[data-trb]')].filter(e => parentNoeud(e) === (conteneur === page() ? null : conteneur))
      .map(e => ({id: e.dataset.trb, type: e.dataset.trbType, libelle: nom(e), apercu: (e.innerText || '').trim().replace(/\s+/g, ' ').slice(0, 40), enfants: visiter(e)}));
    return page() ? visiter(page()) : [];
  }
  function annoncer() {
    const def = base && base.definition, pages = def && Array.isArray(def.pages) ? def.pages.map(p => ({nom: p.nom || 'Page', chemin: p.chemin || ''})) : [];
    envoyer({type: 'trp-rendu', arbre: arbre(), pages, page: pageCourante, codes: [...document.querySelectorAll('iframe[data-trb-code]')].map(f => f.dataset.trbCode)});
  }

  /* --- interactions */
  document.addEventListener('mouseover', ev => {
    if (!actif) return;
    const el = ev.target.closest && ev.target.closest('#trbPage [data-trb]'), lg = el && ev.target.closest('.trb-logo');
    const vise = lg || el; placer(cadreSurvol, vise && !(el.dataset.trb === selection && !lg) ? vise : null);
    if (vise) cadreSurvol.innerHTML = `<span class="trp-etiquette">${lg ? 'Logo' : nom(el)}</span>`;
  }, true);
  document.addEventListener('click', ev => {
    if (!actif || ev.target.closest('.trp-etiquette')) return;
    const el = ev.target.closest && ev.target.closest('#trbPage [data-trb]');
    if (!el || ev.target.isContentEditable) return;
    ev.preventDefault(); ev.stopPropagation();
    // Le logo est sélectionnable pour lui-même, même s'il fait partie d'un en-tête ou d'un pied de page.
    if (ev.target.closest('.trb-logo')) { selection = el.dataset.trb; partie = 'logo'; majSelection(); envoyer({type: 'trp-selection', id: el.dataset.trb, nodeType: el.dataset.trbType, partie: 'logo', couleurs: couleurs(el)}); return; }
    choisir(el.dataset.trb);
  }, true);
  document.addEventListener('dblclick', ev => {
    if (!actif) return;
    const zone = ev.target.closest && ev.target.closest('[data-trb-edit]'), el = zone && zone.closest('[data-trb]');
    if (!zone || !el) return;
    ev.preventDefault(); ev.stopPropagation();
    zone.contentEditable = 'true'; zone.focus();
    const cle = zone.dataset.trbEdit, id = el.dataset.trb, riche = cle === 'html';
    const fin = () => { zone.contentEditable = 'false'; zone.removeEventListener('blur', fin); envoyer({type: 'trp-texte', id, cle, valeur: riche ? zone.innerHTML : zone.innerText.replace(/\n{3,}/g, '\n\n').trim()}); };
    zone.addEventListener('blur', fin);
    zone.addEventListener('keydown', e => { if (e.key === 'Escape' || (e.key === 'Enter' && !riche && !e.shiftKey)) { e.preventDefault(); zone.blur(); } });
  }, true);
  // En mode inspection, aucun lien ni formulaire ne quitte l'aperçu.
  document.addEventListener('submit', ev => { if (actif) ev.preventDefault(); }, true);

  /* --- messages de l'éditeur */
  const cadreCode = id => document.querySelector(`iframe[data-trb-code="${CSS.escape(id)}"]`);
  const versCode = (id, m) => { const f = cadreCode(id); if (f && f.contentWindow) f.contentWindow.postMessage(Object.assign({trbInspCode: id}, m), '*'); };
  window.addEventListener('message', ev => {
    const d = ev.data; if (!d || typeof d !== 'object') return;
    // Messages des blocs de code isolés (origine opaque) : seul un cadre de la page peut parler au nom de son bloc.
    if (typeof d.trbInsp === 'string') {
      const f = cadreCode(d.trbInsp); if (!f || f.contentWindow !== ev.source) return;
      if (d.action === 'pret') versCode(d.trbInsp, {actif});
      envoyer({type: 'trp-code', id: d.trbInsp, action: d.action, info: d.info || null, liste: d.liste || null}); return;
    }
    if (ev.origin !== ORIGINE || ev.source !== window.parent) return;
    if (d.type === 'trp-surcharges') {
      if (!base) { base = Object.assign({}, (typeof trThemeEtat !== 'undefined' && (trThemeEtat.theme || trThemeEtat.apercu)) || {}); delete base.surcharges; }
      if (!base.definition) return;
      surcharges = d.s || {}; if (d.page !== undefined) pageCourante = d.page;
      trThemeAppliquerDom(Object.assign({}, base, {surcharges, page_editee: pageCourante}));
      return;
    }
    if (d.type === 'trp-retouches') { versCode(d.id, {}); const f = cadreCode(d.id); if (f && f.contentWindow) { let r = d.r || {}; try { if (typeof window.TRB_IMAGES_LEGERES === 'function') r = JSON.parse(window.TRB_IMAGES_LEGERES(JSON.stringify(r))); } catch (e) {} f.contentWindow.postMessage({trbRetouches: d.id, r}, '*'); } return; }
    if (d.type === 'trp-actif') { actif = !!d.actif; document.body.classList.toggle('trp-inactif', !actif); if (!actif) placer(cadreSurvol, null); document.querySelectorAll('iframe[data-trb-code]').forEach(f => versCode(f.dataset.trbCode, {actif})); return; }
    if (d.type === 'trp-selectionner') {
      if (d.code) { selection = null; majSelection(); versCode(d.code, {selection: d.chemin || null, defiler: !!d.defiler}); const f = cadreCode(d.code); if (f && d.defiler && !d.chemin) f.scrollIntoView({behavior: 'smooth', block: 'start'}); return; }
      selection = d.id || null; partie = d.partie || null; majSelection(); const el = selection && elDe(selection); if (el && d.defiler) el.scrollIntoView({behavior: 'smooth', block: 'center'});
      document.querySelectorAll('iframe[data-trb-code]').forEach(f => versCode(f.dataset.trbCode, {selection: null}));
      return;
    }
    if (d.type === 'trp-parent-code') { versCode(d.code, {parent: true}); return; }
    if (d.type === 'trp-arbre-code') { versCode(d.code, {arbre: true}); return; }
  });

  const recalcul = () => { majSelection(); placer(cadreSurvol, null); };
  addEventListener('scroll', majSelection, {passive: true}); addEventListener('resize', recalcul);
  window.TRP_INSPECTEUR = {apresRendu: () => { recalcul(); setTimeout(annoncer, 30); }};
  annoncer(); envoyer({type: 'trp-pret'});
})();
