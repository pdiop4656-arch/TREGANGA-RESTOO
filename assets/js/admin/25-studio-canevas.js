/* TerangaResto — Studio : CANEVAS D'ÉDITION (chargé uniquement dans l'aperçu du Studio, ?tr_editeur=1).
   Tourne dans le cadre de prévisualisation (même origine que l'administration). Ne modifie JAMAIS de
   données : il signale les intentions (sélection, déplacement, insertion, texte) à la page du Studio,
   seule détentrice de l'état du thème, qui renvoie la nouvelle définition à afficher. */
'use strict';
(function () {
  if (window.TRB_CANEVAS || window.parent === window) return;
  const ORIGINE = location.origin;
  const envoyer = m => { try { window.parent.postMessage(m, ORIGINE); } catch (e) {} };
  const page = () => document.getElementById('trbPage');
  const AVEC_ENFANTS = new Set(['section', 'conteneur', 'colonnes']);
  let selection = null, survol = null, glisse = null;

  const css = document.createElement('style');
  css.textContent = `
  #trbPage.trb-mode-edition [data-trb]{cursor:default}
  #trbPage.trb-mode-edition a,#trbPage.trb-mode-edition button{pointer-events:auto}
  .trbc-cadre{position:absolute;pointer-events:none;z-index:2147483000;border:2px solid #3b82f6;border-radius:4px;transition:all .06s}
  .trbc-cadre.survol{border:1px dashed #60a5fa}
  .trbc-cadre.section{border-color:#a855f7}.trbc-cadre.survol.section{border-color:#c084fc}
  .trbc-etiquette{position:absolute;top:-22px;left:-2px;background:#3b82f6;color:#fff;font:600 11px/1 system-ui,sans-serif;padding:5px 7px;border-radius:4px 4px 0 0;white-space:nowrap}
  .trbc-cadre.section .trbc-etiquette{background:#a855f7}
  .trbc-barre{position:absolute;top:-30px;right:-2px;display:flex;gap:2px;pointer-events:auto;background:#1f2937;border-radius:6px;padding:3px}
  .trbc-barre button{width:26px;height:24px;border:0;background:transparent;color:#fff;border-radius:4px;cursor:pointer;font-size:12px;display:flex;align-items:center;justify-content:center}
  .trbc-barre button:hover{background:#374151}.trbc-barre button[disabled]{opacity:.35;cursor:not-allowed}
  .trbc-plus{position:absolute;left:50%;transform:translate(-50%,-50%);z-index:2147482990;width:30px;height:30px;border-radius:50%;border:0;background:#a855f7;color:#fff;font-size:18px;font-weight:700;cursor:pointer;box-shadow:0 4px 12px rgba(0,0,0,.25);opacity:0;transition:opacity .15s}
  body:hover .trbc-plus{opacity:.85}.trbc-plus:hover{opacity:1!important;transform:translate(-50%,-50%) scale(1.1)}
  .trbc-ligne{position:absolute;height:4px;background:#22c55e;border-radius:2px;pointer-events:none;z-index:2147483001;box-shadow:0 0 0 2px rgba(34,197,94,.3)}
  .trbc-ligne.vertical{width:4px;height:auto}
  .trbc-zone{outline:2px dashed #22c55e!important;outline-offset:-2px}
  [contenteditable="true"]{outline:2px solid #f59e0b!important;outline-offset:2px;cursor:text}
  #trThemeBandeauApercu{display:none!important}`;
  document.head.appendChild(css);

  const calque = document.createElement('div'); calque.id = 'trbcCalque'; calque.style.cssText = 'position:absolute;top:0;left:0;width:0;height:0;z-index:2147482980';
  document.body.appendChild(calque);
  const cadreSel = document.createElement('div'); cadreSel.className = 'trbc-cadre'; cadreSel.style.display = 'none';
  const cadreSurvol = document.createElement('div'); cadreSurvol.className = 'trbc-cadre survol'; cadreSurvol.style.display = 'none';
  const ligne = document.createElement('div'); ligne.className = 'trbc-ligne'; ligne.style.display = 'none';
  calque.append(cadreSurvol, cadreSel, ligne);

  const nomType = el => { const t = el.dataset.trbType; return (window.TRB && TRB.widgets[t] && TRB.widgets[t].libelle) || t; };
  function placer(cadre, el) {
    if (!el || !el.isConnected) { cadre.style.display = 'none'; return; }
    const r = el.getBoundingClientRect();
    cadre.style.display = 'block'; cadre.style.left = (r.left + scrollX) + 'px'; cadre.style.top = (r.top + scrollY) + 'px';
    cadre.style.width = r.width + 'px'; cadre.style.height = Math.max(r.height, 8) + 'px';
    cadre.classList.toggle('section', el.dataset.trbType === 'section');
  }
  const elDe = id => page() && page().querySelector(`[data-trb="${CSS.escape(id)}"]`);
  function enfantsDirects(conteneur) {
    if (!conteneur) return [...page().querySelectorAll(':scope > [data-trb]')];
    return [...conteneur.querySelectorAll(':scope > .trb-interieur > [data-trb], :scope > .trb-conteneur > [data-trb], :scope > .trb-colonnes > [data-trb], :scope > a.trb-conteneur > [data-trb]')];
  }
  const parentNoeud = el => { let p = el.parentElement; while (p && p !== page()) { if (p.dataset && p.dataset.trb) return p; p = p.parentElement; } return null; };

  function majSelection() {
    const el = selection && elDe(selection);
    placer(cadreSel, el);
    cadreSel.innerHTML = '';
    if (!el) return;
    const verrou = el.dataset.trbVerrou === '1';
    const freres = enfantsDirects(parentNoeud(el)), i = freres.indexOf(el);
    cadreSel.innerHTML = `<span class="trbc-etiquette">${verrou ? '🔒 ' : ''}${nomType(el)}</span>`;
    const barre = document.createElement('div'); barre.className = 'trbc-barre';
    const b = (ic, titre, action, off) => `<button type="button" data-a="${action}" title="${titre}" aria-label="${titre}" ${off ? 'disabled' : ''}>${ic}</button>`;
    barre.innerHTML = b('⠿', 'Glisser pour déplacer', 'glisser', verrou) + b('↑', 'Monter', 'monter', verrou || i <= 0) + b('↓', 'Descendre', 'descendre', verrou || i >= freres.length - 1)
      + b('⇱', 'Sélectionner le parent', 'parent', !parentNoeud(el)) + b('⧉', 'Dupliquer', 'dupliquer', false) + b('✕', 'Supprimer', 'supprimer', verrou);
    const poignee = barre.querySelector('[data-a="glisser"]'); poignee.draggable = !verrou; poignee.style.cursor = verrou ? 'not-allowed' : 'grab';
    poignee.addEventListener('dragstart', ev => { glisse = {deplacer: selection}; ev.dataTransfer.setData('application/x-trb', JSON.stringify({deplacer: selection})); ev.dataTransfer.effectAllowed = 'move'; });
    barre.addEventListener('click', ev => {
      const a = ev.target.closest('button'); if (!a || a.disabled) return; ev.stopPropagation();
      if (a.dataset.a === 'parent') { const p = parentNoeud(el); if (p) choisir(p.dataset.trb); return; }
      envoyer({type: 'trb-commande', commande: a.dataset.a, id: selection});
    });
    cadreSel.appendChild(barre);
  }
  function choisir(id) { selection = id; majSelection(); envoyer({type: 'trb-selection', id}); }

  function majPlus() {
    calque.querySelectorAll('.trbc-plus').forEach(x => x.remove());
    const secs = enfantsDirects(null);
    const pts = secs.length ? secs.map(s => s.getBoundingClientRect().top + scrollY).concat([secs[secs.length - 1].getBoundingClientRect().bottom + scrollY]) : [((page() && page().getBoundingClientRect().top) || 0) + scrollY + 60];
    pts.forEach((y, idx) => {
      const p = document.createElement('button'); p.type = 'button'; p.className = 'trbc-plus'; p.textContent = '+'; p.title = 'Ajouter une section ici';
      p.style.top = Math.max(y, 16) + 'px';
      p.addEventListener('click', ev => { ev.stopPropagation(); envoyer({type: 'trb-plus', index: idx}); });
      calque.appendChild(p);
    });
  }

  /* --- interactions */
  document.addEventListener('mouseover', ev => {
    const el = ev.target.closest && ev.target.closest('#trbPage [data-trb]');
    survol = el; placer(cadreSurvol, el && el.dataset.trb !== selection ? el : null);
    if (el && el.dataset.trb !== selection) cadreSurvol.innerHTML = `<span class="trbc-etiquette" style="background:#60a5fa">${nomType(el)}</span>`;
  }, true);
  document.addEventListener('click', ev => {
    if (ev.target.closest && (ev.target.closest('.trbc-barre') || ev.target.closest('.trbc-plus'))) return;
    const el = ev.target.closest && ev.target.closest('#trbPage [data-trb]');
    if (!el) return;
    if (ev.target.isContentEditable) return;
    ev.preventDefault(); ev.stopPropagation();
    choisir(el.dataset.trb);
  }, true);
  document.addEventListener('dblclick', ev => {
    const zone = ev.target.closest && ev.target.closest('[data-trb-edit]');
    const el = zone && zone.closest('[data-trb]');
    if (!zone || !el || el.dataset.trbVerrou === '1') return;
    ev.preventDefault(); ev.stopPropagation();
    zone.contentEditable = 'true'; zone.focus();
    const cle = zone.dataset.trbEdit, id = el.dataset.trb, riche = cle === 'html';
    const fin = () => {
      zone.contentEditable = 'false'; zone.removeEventListener('blur', fin);
      envoyer({type: 'trb-texte', id, cle, valeur: riche ? zone.innerHTML : zone.innerText.replace(/\n{3,}/g, '\n\n').trim()});
    };
    zone.addEventListener('blur', fin);
    zone.addEventListener('keydown', e => { if (e.key === 'Escape' || (e.key === 'Enter' && !riche && !e.shiftKey)) { e.preventDefault(); zone.blur(); } });
  }, true);
  document.addEventListener('keydown', ev => {
    if (ev.target.isContentEditable || /INPUT|TEXTAREA|SELECT/.test(ev.target.tagName)) return;
    if ((ev.key === 'Delete' || ev.key === 'Backspace') && selection) { ev.preventDefault(); envoyer({type: 'trb-commande', commande: 'supprimer', id: selection}); }
    if ((ev.ctrlKey || ev.metaKey) && ['z', 'y', 's', 'd', 'c', 'v'].includes(ev.key.toLowerCase())) { ev.preventDefault(); envoyer({type: 'trb-clavier', touche: ev.key.toLowerCase(), maj: ev.shiftKey, id: selection}); }
    if (ev.key === 'Escape') { selection = null; majSelection(); envoyer({type: 'trb-selection', id: null}); }
  });
  // Les liens et boutons ne naviguent pas pendant l'édition.
  document.addEventListener('submit', ev => ev.preventDefault(), true);

  /* --- glisser-déposer (depuis le panneau du Studio ou à l'intérieur de la page) */
  let cibleDepot = null;
  function calculerDepot(ev) {
    const sous = document.elementFromPoint(ev.clientX, ev.clientY);
    let el = sous && sous.closest && sous.closest('#trbPage [data-trb], #trbPage [data-trb-vide]');
    if (!page()) return null;
    if (!el) {
      const secs = enfantsDirects(null); let idx = secs.length;
      for (let i = 0; i < secs.length; i++) { const r = secs[i].getBoundingClientRect(); if (ev.clientY < r.top + r.height / 2) { idx = i; break; } }
      const ref = secs[idx] || secs[secs.length - 1];
      return {parent: null, index: idx, ref, avant: !!secs[idx], horizontal: false};
    }
    if (el.dataset.trbVide) { const c = elDe(el.dataset.trbVide); return {parent: el.dataset.trbVide, index: 0, zone: el, conteneur: c}; }
    // Un conteneur sous le pointeur accueille l'élément s'il est vide ou si on vise son intérieur.
    if (AVEC_ENFANTS.has(el.dataset.trbType)) {
      const kids = enfantsDirects(el);
      if (!kids.length) return {parent: el.dataset.trb, index: 0, zone: el};
    }
    if (glisse && glisse.deplacer && (el.dataset.trb === glisse.deplacer || elDe(glisse.deplacer)?.contains(el))) return null;
    const parent = parentNoeud(el);
    const horizontal = !!(parent && (parent.dataset.trbType === 'colonnes' || (parent.dataset.trbType === 'conteneur' && parent.querySelector(':scope > .trb-conteneur')?.style.flexDirection === 'row')));
    const r = el.getBoundingClientRect();
    const avant = horizontal ? ev.clientX < r.left + r.width / 2 : ev.clientY < r.top + r.height / 2;
    const freres = enfantsDirects(parent);
    return {parent: parent ? parent.dataset.trb : null, index: freres.indexOf(el) + (avant ? 0 : 1), ref: el, avant, horizontal};
  }
  function montrerDepot(c) {
    document.querySelectorAll('.trbc-zone').forEach(x => x.classList.remove('trbc-zone'));
    ligne.style.display = 'none';
    if (!c) return;
    if (c.zone) { c.zone.classList.add('trbc-zone'); return; }
    if (!c.ref) { const v = document.querySelector('#trbPage .trb-page-vide-in'); if (v) v.classList.add('trbc-zone'); return; }
    const r = c.ref.getBoundingClientRect();
    ligne.classList.toggle('vertical', !!c.horizontal);
    if (c.horizontal) { ligne.style.left = ((c.avant ? r.left : r.right) + scrollX - 2) + 'px'; ligne.style.top = (r.top + scrollY) + 'px'; ligne.style.height = r.height + 'px'; ligne.style.width = '4px'; }
    else { ligne.style.left = (r.left + scrollX) + 'px'; ligne.style.top = ((c.avant ? r.top : r.bottom) + scrollY - 2) + 'px'; ligne.style.width = r.width + 'px'; ligne.style.height = '4px'; }
    ligne.style.display = 'block';
  }
  document.addEventListener('dragover', ev => {
    if (!ev.dataTransfer || ![...ev.dataTransfer.types].includes('application/x-trb')) return;
    ev.preventDefault(); ev.dataTransfer.dropEffect = glisse ? 'move' : 'copy';
    cibleDepot = calculerDepot(ev); montrerDepot(cibleDepot);
  });
  document.addEventListener('dragleave', ev => { if (ev.target === document.documentElement) montrerDepot(null); });
  document.addEventListener('drop', ev => {
    if (!ev.dataTransfer || ![...ev.dataTransfer.types].includes('application/x-trb')) return;
    ev.preventDefault();
    let donnees = null; try { donnees = JSON.parse(ev.dataTransfer.getData('application/x-trb')); } catch (e) {}
    const c = cibleDepot || calculerDepot(ev); montrerDepot(null); glisse = null;
    if (donnees && c) envoyer({type: 'trb-deposer', donnees, parent: c.parent, index: c.index});
  });
  document.addEventListener('dragend', () => { glisse = null; montrerDepot(null); });

  /* --- messages du Studio */
  window.addEventListener('message', ev => {
    if (ev.origin !== ORIGINE || ev.source !== window.parent || !ev.data) return;
    const d = ev.data;
    if (d.type === 'trb-selectionner') { selection = d.id || null; majSelection(); const el = selection && elDe(selection); if (el && d.defiler) el.scrollIntoView({behavior: 'smooth', block: 'center'}); }
    if (d.type === 'trb-defiler-section') { const s = enfantsDirects(null)[d.index]; if (s) s.scrollIntoView({behavior: 'smooth', block: 'start'}); }
  });
  // Blocs de code isolés : hauteur automatique (seul le cadre émetteur est redimensionné).
  window.addEventListener('message', ev => {
    if (!ev.data || typeof ev.data.trbCode !== 'string') return;
    document.querySelectorAll('iframe[data-trb-code]').forEach(f => { if (f.contentWindow === ev.source) f.style.height = Math.min(4000, Math.max(40, Number(ev.data.h) || 0)) + 'px'; });
  });
  const recalcul = () => { majSelection(); majPlus(); if (survol) placer(cadreSurvol, survol.isConnected ? survol : null); };
  addEventListener('scroll', () => { majSelection(); }, {passive: true});
  addEventListener('resize', recalcul);
  new MutationObserver(() => { clearTimeout(window.__trbcT); window.__trbcT = setTimeout(recalcul, 60); }).observe(document.body, {childList: true, subtree: true});

  window.TRB_CANEVAS = {apresRendu: recalcul, selectionner: choisir};
  recalcul();
  envoyer({type: 'trb-canevas-pret'});
})();
