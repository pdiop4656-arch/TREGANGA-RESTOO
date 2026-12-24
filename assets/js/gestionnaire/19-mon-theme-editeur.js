/* ============================================================
   « MON THÈME » — ÉDITEUR VISUEL DU SITE (gestionnaire du restaurant)
   Principe : le vrai site du restaurant, avec SON thème et SES données, s'affiche au centre ; on survole,
   on clique un élément, le panneau affiche ses réglages ; chaque changement apparaît immédiatement.
   Données : uniquement des SURCHARGES propres au restaurant (tr_theme_perso_*) — la définition commune du
   thème n'est jamais modifiée. Brouillon enregistré automatiquement (contrôle de conflit), publication réelle
   (le site public lit la version publiée de CE restaurant), versions restaurables.
   Réutilise : moteur TRB (champs des éléments, contrôles des valeurs), médiathèque existante
   (trStoreUploadedImage → stockage restaurant-media/<restaurant>/), aperçu officiel des thèmes.
   ============================================================ */
const trp = {ouvert: false, S: {}, hist: [], futur: [], sel: null, appareil: 'd', inspecteur: true, onglet: 'elements', arbre: [], pages: [], page: null, codes: [], arbreCode: {}, ouvertes: {contenu: true}, apercuSeul: false};
const TRP_LARGEURS = {d: 1280, t: 820, m: 390};
const TRP_APPAREILS = {d: ['Ordinateur', '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="3" y="4" width="18" height="12" rx="1.5"/><path d="M8 20h8M12 16v4"/></svg>'],
  t: ['Tablette', '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="5" y="2.5" width="14" height="19" rx="2"/><path d="M11 18.5h2"/></svg>'],
  m: ['Téléphone', '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="7" y="2.5" width="10" height="19" rx="2"/><path d="M11 18.5h2"/></svg>']};
const TRP_COULEURS = {primary: 'Couleur principale', secondary: 'Couleur secondaire', dark: 'Couleur sombre', lightBg: 'Fond clair', cardBg: 'Fond des cartes', textMain: 'Texte principal', textMuted: 'Texte secondaire', border: 'Bordures', headerBg: 'Fond de l’en-tête', headerText: 'Texte de l’en-tête', footerBg: 'Fond du pied de page', footerText: 'Texte du pied de page', primaryHover: 'Principale au survol'};
const TRP_ROLES = {titres: 'Titres principaux', sous_titres: 'Titres secondaires', paragraphes: 'Paragraphes', descriptions: 'Descriptions', boutons: 'Boutons', navigation: 'Navigation', prix: 'Prix et informations produits'};
const TRP_GRAISSES = [['', 'Celle du thème'], ['300', 'Fine'], ['400', 'Normale'], ['500', 'Moyenne'], ['600', 'Semi-grasse'], ['700', 'Grasse'], ['800', 'Très grasse'], ['900', 'Noire']];
const TRP_SANS_TYPO = new Set(['image', 'galerie', 'code', 'carte', 'localisation', 'video', 'espace', 'separateur']);
const TRP_SURVOLABLES = new Set(['bouton', 'image', 'carte', 'produit_vedette', 'logo', 'badge', 'conteneur', 'galerie']);
const trpE = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
const trpJ = v => trpE(JSON.stringify(v));
const trpIcone = k => { const r = (TRB.reseaux || {})[k] || [k, 'fa-link']; return r[2] ? `<i aria-hidden="true" style="font-style:normal;font-weight:700">${r[2]}</i>` : `<i class="fa-brands ${r[1]}"></i>`; };
async function trpRpc(nom, args) {
  const {data, error} = await supabaseClient.rpc(nom, args || {});
  if (error) { const e = new Error(/Could not find the function|does not exist/i.test(error.message || '') ? 'Éditeur indisponible : la mise à jour du serveur n’est pas encore installée.' : (error.message || 'Erreur serveur.')); e.code = error.code; throw e; }
  return data;
}

/* ---------- ouverture / chargement ---------- */
async function trpOuvrir() {
  if (trp.ouvert) return;
  trpStyles();
  const racine = document.createElement('div'); racine.id = 'trpEditeur'; racine.setAttribute('role', 'dialog'); racine.setAttribute('aria-label', 'Éditeur visuel de votre site');
  racine.innerHTML = '<div class="trp-charge"><span class="tr-admin-spinner"></span><p>Ouverture de l’éditeur de votre site…</p></div>';
  document.body.appendChild(racine); document.body.classList.add('trp-ouvert'); trp.ouvert = true;
  try {
    await trThemeChargerRendu();
    const L = await trpRpc('tr_theme_perso_lire', {p_restaurant: RESTAURANT.id});
    if (typeof window.trResaConfigCharger === 'function') window.trResaConfigCharger(RESTAURANT.id).then(() => { if (trp.ouvert && trp.onglet === 'contenu') trpMajPanneau(); });
    if (!L.theme_id) throw new Error('Votre site utilise l’apparence classique : appliquez d’abord un thème pour le personnaliser.');
    let ap = null;
    try { ap = await trpRpc('tr_theme_apercu', {p_theme: L.theme_id, p_version: L.version_id, p_restaurant: RESTAURANT.id}); }
    catch (e) { ap = await trpRpc('tr_theme_apercu', {p_theme: L.theme_id, p_version: null, p_restaurant: RESTAURANT.id}); }
    Object.assign(trp, {L, theme: L.theme_id, version: (ap && ap.version_id) || L.version_id, nomTheme: (ap && ap.nom) || 'Mon thème', def: (ap && ap.definition) || {}, S: trpClone(L.brouillon || {}),
      majLe: L.brouillon_maj_le, publieLe: L.publie_le, modifie: !!L.modifie, lectureSeule: !L.personnalisation_active, hist: [], futur: [], sel: null, page: null, etat: L.existe ? 'Brouillon chargé' : 'Aucune modification', arbre: [], codes: [], arbreCode: {}});
    trpRendre();
  } catch (e) {
    racine.innerHTML = `<div class="trp-charge"><p>${trpE(e.message)}</p><button class="trth-btn principal" onclick="trpFermer(true)">Fermer</button></div>`;
  }
}
function trpFermer(force) {
  if (!force && (trp.sauverT || trp.enCours)) { trpSauverMaintenant().then(() => trpFermer(true)); return; }
  const r = document.getElementById('trpEditeur'); if (r) r.remove();
  document.body.classList.remove('trp-ouvert'); trp.ouvert = false; clearTimeout(trp.sauverT); trp.sauverT = 0; trp.codes = []; trp.arbre = []; trp.sel = null;
  if (typeof trThCharger === 'function') void trThCharger(true);
}
const trpClone = o => JSON.parse(JSON.stringify(o || {}));

/* ---------- structure de l'écran ---------- */
function trpRendre() {
  const r = document.getElementById('trpEditeur'); if (!r) return;
  // Données réelles du restaurant ; en mode démonstration seulement, la vitrine de démonstration.
  const slug = window.__TR_DEMO ? 'apercu-demo' : (RESTAURANT.slug || '');
  const url = `/?resto=${encodeURIComponent(slug)}&tr_apercu_theme=${encodeURIComponent(trp.theme)}&tr_apercu_version=${encodeURIComponent(trp.version || '')}&tr_apercu_pour=${encodeURIComponent(RESTAURANT.id)}&tr_editeur=perso`;
  r.innerHTML = `<header class="trp-barre">
      <div class="trp-g"><button class="trp-btn trp-retour" type="button" onclick="trpQuitter()" title="Fermer l’éditeur et revenir à votre espace de gestion">← Mon espace</button>
        <div class="trp-titre"><strong>${trpE(trp.nomTheme)}</strong><span id="trpStatut"></span></div></div>
      <div class="trp-c"><label class="trp-page" id="trpPageChoix" hidden><span class="sr">Page</span><select aria-label="Page affichée" onchange="trpAllerPage(this.value)"></select></label>
        <div class="trp-appareils" role="group" aria-label="Taille d’écran">${Object.entries(TRP_APPAREILS).map(([k, [l, svg]]) => `<button type="button" class="trp-ico ${trp.appareil === k ? 'actif' : ''}" data-app="${k}" aria-pressed="${trp.appareil === k}" title="${l}" aria-label="${l}" onclick="trpAppareil('${k}')">${svg}</button>`).join('')}</div>
        <button type="button" class="trp-ico" id="trpAnnuler" title="Annuler (Ctrl+Z)" aria-label="Annuler" onclick="trpAnnuler()">↶</button><button type="button" class="trp-ico" id="trpRetablir" title="Rétablir (Ctrl+Y)" aria-label="Rétablir" onclick="trpRetablir()">↷</button>
        <button type="button" class="trp-ico ${trp.inspecteur ? 'actif' : ''}" id="trpInsp" title="Sélection des éléments (désactivez pour naviguer dans le site)" aria-label="Sélection des éléments" aria-pressed="${trp.inspecteur}" onclick="trpInspecteur()"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M4 4l7 17 2.5-7.5L21 11z"/></svg></button></div>
      <div class="trp-d"><span class="trp-etat" id="trpEtat" aria-live="polite"></span>
        <button type="button" class="trp-btn" onclick="trpApercuSeul()" id="trpApercuBtn" title="Voir votre site tel qu’il sera publié, sans les outils de modification">Prévisualiser</button>
        <button type="button" class="trp-btn" onclick="trpVoirSitePublie()" title="Ouvrir la version actuellement en ligne dans un nouvel onglet">Voir le site publié ↗</button>
        <button type="button" class="trp-btn" onclick="trpEnregistrer()" ${trp.lectureSeule ? 'disabled' : ''} title="Enregistrer le brouillon (non visible par vos clients)">Enregistrer</button>
        <button type="button" class="trp-btn principal" onclick="trpPublier()" ${trp.lectureSeule ? 'disabled' : ''} title="Enregistrer puis mettre en ligne pour vos clients">Enregistrer et publier</button></div></header>
    <div class="trp-corps ${trp.apercuSeul ? 'apercu-seul' : ''}"><aside class="trp-panneau" id="trpPanneau" aria-label="Réglages"></aside>
      <main class="trp-scene" id="trpScene"><div class="trp-cadre" id="trpCadre"><iframe id="trpIframe" title="Aperçu de votre site" src="${trpE(url)}"></iframe></div></main></div>
    <div id="trpModale"></div>`;
  trp.apercu = {etat: 'chargement', debut: Date.now(), essais: 0};
  trpMajBarre(); trpMajPanneau(); trpDimensionner(); trpSurveillerApercu();
}
/* Aperçu : jamais d'attente sans fin. Il est prêt quand l'inspecteur répond (trp-pret). S'il signale une erreur de
   chargement (connexion lente, restaurant illisible) ou ne répond pas en 40 s : un rechargement automatique, puis
   un message clair avec « Recharger l'aperçu ». Le brouillon n'est jamais touché. */
function trpApercuEnErreur() {
  try { const w = document.getElementById('trpIframe').contentWindow; return !!(w && w.RESTAURANT && w.RESTAURANT.subscriptionStatus === 'load_error') || !!(w && w.document && w.document.getElementById('storefrontGateOverlay')); } catch (e) { return false; }
}
function trpRechargerApercu(auto) {
  const f = document.getElementById('trpIframe'); if (!f) return;
  trp.apercu = {etat: 'chargement', debut: Date.now(), essais: ((trp.apercu || {}).essais || 0) + (auto ? 1 : 0)};
  trp.arbre = []; trp.codes = []; trpMajPanneau();
  try { f.contentWindow.location.reload(); } catch (e) { f.src = f.src; }
  trpSurveillerApercu();
}
function trpSurveillerApercu() {
  clearTimeout(trp.apercuT);
  const tour = () => {
    if (!trp.ouvert || !trp.apercu || trp.apercu.etat !== 'chargement') return;
    const err = trpApercuEnErreur(), long = Date.now() - trp.apercu.debut > 40000;
    if (err || long) {
      if (trp.apercu.essais < 1) { trpRechargerApercu(true); return; }
      trp.apercu.etat = 'erreur'; trp.apercu.raison = err ? 'erreur' : 'lent'; trpMajPanneau(); return;
    }
    if (!trp.apercu.lent && Date.now() - trp.apercu.debut > 8000 && !trp.sel && !trp.arbre.length) { trp.apercu.lent = true; trpMajPanneau(); }
    trp.apercuT = setTimeout(tour, 1500);
  };
  trp.apercuT = setTimeout(tour, 1500);
}
function trpMajBarre() {
  const st = document.getElementById('trpStatut');
  const hm = v => { try { return new Date(v).toLocaleString('fr-FR', {day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit'}); } catch (e) { return ''; } };
  if (st) st.innerHTML = (trp.sauverT || trp.enCours) ? '<span class="trp-pastille brouillon">Modifications en cours d’enregistrement…</span>'
    : trp.erreur ? '<span class="trp-pastille erreur">Non enregistré — voir le message</span>'
    : trp.modifie ? '<span class="trp-pastille brouillon">Brouillon enregistré · non publié (vos clients voient encore l’ancienne version)</span>'
    : trp.publieLe ? `<span class="trp-pastille publie">En ligne · publié le ${trpE(hm(trp.publieLe))}</span>` : '<span class="trp-pastille">Thème d’origine (aucune personnalisation publiée)</span>';
  const et = document.getElementById('trpEtat'); if (et) et.textContent = trp.lectureSeule ? 'Lecture seule : personnalisation désactivée par TerangaResto' : trp.etat || '';
  const a = document.getElementById('trpAnnuler'), b = document.getElementById('trpRetablir'); if (a) a.disabled = !trp.hist.length; if (b) b.disabled = !trp.futur.length;
  const pc = document.getElementById('trpPageChoix');
  if (pc) { pc.hidden = trp.pages.length < 2; const s = pc.querySelector('select'); if (s) s.innerHTML = trp.pages.map(p => `<option value="${trpE(p.chemin)}" ${(trp.page || '') === p.chemin ? 'selected' : ''}>${trpE(p.nom)}</option>`).join(''); }
}
function trpDimensionner() {
  const z = document.getElementById('trpScene'), c = document.getElementById('trpCadre'); if (!z || !c) return;
  const w = TRP_LARGEURS[trp.appareil], dispo = z.clientWidth - 32, k = Math.min(1, dispo / w);
  const h = Math.round((z.clientHeight - 32) / k);
  c.style.width = w + 'px'; c.style.height = h + 'px'; c.style.transform = `scale(${k})`;
  c.style.left = Math.max(16, Math.round((z.clientWidth - w * k) / 2)) + 'px';
}
window.addEventListener('resize', () => { if (trp.ouvert) trpDimensionner(); });
function trpAppareil(k) { trp.appareil = k; document.querySelectorAll('#trpEditeur [data-app]').forEach(b => { b.classList.toggle('actif', b.dataset.app === k); b.setAttribute('aria-pressed', b.dataset.app === k); }); trpDimensionner(); trpMajPanneau(); }
function trpInspecteur(v) { trp.inspecteur = v == null ? !trp.inspecteur : !!v; const b = document.getElementById('trpInsp'); if (b) { b.classList.toggle('actif', trp.inspecteur); b.setAttribute('aria-pressed', trp.inspecteur); } trpPoster({type: 'trp-actif', actif: trp.inspecteur}); }
function trpApercuSeul() { trp.apercuSeul = !trp.apercuSeul; const c = document.querySelector('#trpEditeur .trp-corps'); if (c) c.classList.toggle('apercu-seul', trp.apercuSeul); const b = document.getElementById('trpApercuBtn'); if (b) b.textContent = trp.apercuSeul ? 'Retour à l’éditeur' : 'Prévisualiser'; trpInspecteur(!trp.apercuSeul); setTimeout(trpDimensionner, 30); }
function trpAllerPage(ch) { trp.page = ch; trp.sel = null; trpEnvoyer(true); trpMajPanneau(); }

/* ---------- communication avec l'aperçu ---------- */
function trpPoster(m) { const f = document.getElementById('trpIframe'); try { if (f && f.contentWindow) f.contentWindow.postMessage(m, location.origin); } catch (e) {} }
function trpEnvoyer(immediat) {
  clearTimeout(trp.envoiT);
  const go = () => trpPoster({type: 'trp-surcharges', s: trp.S, page: trp.page});
  if (immediat) go(); else trp.envoiT = setTimeout(go, 120);
}
window.addEventListener('message', ev => {
  if (!trp.ouvert || ev.origin !== location.origin) return;
  const f = document.getElementById('trpIframe'); if (!f || ev.source !== f.contentWindow) return;
  const d = ev.data || {};
  if (d.type === 'trp-pret') { if (trp.apercu && trp.apercu.etat !== 'pret') { trp.apercu.etat = 'pret'; clearTimeout(trp.apercuT); } trpEnvoyer(true); trpPoster({type: 'trp-actif', actif: trp.inspecteur}); }
  if (d.type === 'trp-aller-page' && typeof d.chemin === 'string' && /^[a-z0-9-]{0,40}$/.test(d.chemin)) { if (!trp.pages.length || trp.pages.some(p => (p.chemin || '') === d.chemin)) { trpAllerPage(d.chemin); trpMajBarre(); } }
  if (d.type === 'trp-rendu') {
    trp.arbre = d.arbre || []; trp.codes = d.codes || []; if (Array.isArray(d.pages) && d.pages.length) trp.pages = d.pages;
    trpMajBarre(); if (!trp.sel) trpMajPanneau(); // élément sélectionné : on ne reconstruit pas le panneau (le sélecteur de couleur et les curseurs restent ouverts)
    if (trp.sel && trp.sel.kind === 'noeud') trpPoster({type: 'trp-selectionner', id: trp.sel.id});
    if (trp.sel && trp.sel.kind === 'code') trpPoster({type: 'trp-selectionner', code: trp.sel.id, chemin: trp.sel.info.chemin});
  }
  if (d.type === 'trp-selection' && d.id) { trp.sel = {kind: d.partie === 'logo' ? 'logo' : 'noeud', id: d.id}; trp.reel = d.couleurs || {}; trp.onglet = 'elements'; trpMajPanneau(); }
  if (d.type === 'trp-texte' && d.id) trpSetProp(d.id, d.cle, d.valeur, 'texte:' + d.id);
  if (d.type === 'trp-code') {
    if (d.action === 'selection' && d.info) { trp.sel = {kind: 'code', id: d.id, info: d.info}; trp.onglet = 'elements'; trpMajPanneau(); }
    if (d.action === 'arbre') { trp.arbreCode[d.id] = d.liste || []; trpMajPanneau(); }
  }
});

/* ---------- modèle : lecture et écriture des surcharges ---------- */
function trpNoeud(id) {
  let r = null; const v = l => (Array.isArray(l) ? l : []).some(n => { if (n && n.id === id) { r = n; return true; } return v(n && n.children); });
  (Array.isArray(trp.def.pages) ? trp.def.pages : []).some(p => v(p.sections)); if (!r && trp.def.page) v(trp.def.page.sections);
  return r;
}
function trpTousNoeuds(type) {
  const out = [], v = l => (Array.isArray(l) ? l : []).forEach(n => { if (n && (!type || n.type === type)) out.push(n); v(n && n.children); });
  (Array.isArray(trp.def.pages) ? trp.def.pages : []).forEach(p => v(p.sections)); return out;
}
const trpO = id => (trp.S.noeuds || {})[id] || {};
function trpVProp(id, k) { const o = trpO(id).props || {}; if (o[k] !== undefined) return o[k]; const n = trpNoeud(id); return n && n.props ? n.props[k] : undefined; }
function trpVStyle(id, k) { const dev = trp.appareil, o = ((trpO(id).styles || {})[dev] || {})[k]; if (o !== undefined) return o; const n = trpNoeud(id); return ((n && n.styles && n.styles[dev]) || {})[k]; }
function trpModifier(fn, cle) {
  if (trp.lectureSeule) { toast('La personnalisation est désactivée par TerangaResto.'); return; }
  const maintenant = Date.now();
  if (!(cle && trp.derCle === cle && maintenant - trp.derT < 900)) { trp.hist.push(JSON.stringify(trp.S)); if (trp.hist.length > 80) trp.hist.shift(); trp.futur = []; }
  trp.derCle = cle; trp.derT = maintenant;
  fn(trp.S); trp.S.v = 1; trp.modifie = true; trpEnvoyer(); trpProgrammerSauvegarde(); trpMajBarre();
}
function trpNettoyer(o) { Object.keys(o).forEach(k => { if (o[k] && typeof o[k] === 'object' && !Array.isArray(o[k])) { trpNettoyer(o[k]); if (!Object.keys(o[k]).length) delete o[k]; } }); return o; }
function trpSetProp(id, k, v, cle) { trpModifier(S => { S.noeuds = S.noeuds || {}; const o = S.noeuds[id] = S.noeuds[id] || {}; o.props = o.props || {}; o.props[k] = v; }, cle || 'p:' + id + ':' + k); }
function trpSetStyle(id, k, v) {
  trpModifier(S => { S.noeuds = S.noeuds || {}; const o = S.noeuds[id] = S.noeuds[id] || {}; o.styles = o.styles || {}; const st = o.styles[trp.appareil] = o.styles[trp.appareil] || {};
    if (v === '' || v == null) delete st[k]; else st[k] = v; trpNettoyer(S.noeuds); }, 's:' + id + ':' + k + ':' + trp.appareil);
}
function trpSetMasque(id, dev, v) { trpModifier(S => { S.noeuds = S.noeuds || {}; const o = S.noeuds[id] = S.noeuds[id] || {}; const n = trpNoeud(id) || {}; o.masque = Object.assign({d: false, t: false, m: false}, n.masque || {}, o.masque || {}); if (dev === '*') o.masque = {d: v, t: v, m: v}; else o.masque[dev] = v; }); trpMajPanneau(); }
function trpSetSurvol(id, v) { trpModifier(S => { S.noeuds = S.noeuds || {}; const o = S.noeuds[id] = S.noeuds[id] || {}; if (v) o.survol = v; else delete o.survol; trpNettoyer(S.noeuds); }); }
function trpRetablirNoeud(id) { trpModifier(S => { if (S.noeuds) delete S.noeuds[id]; }); trpMajPanneau(); }
function trpCode(cid, chemin) { return ((trp.S.code || {})[cid] || {})[chemin] || {}; }
function trpSetCode(cid, chemin, k, v, sousCle) {
  trpModifier(S => { S.code = S.code || {}; const c = S.code[cid] = S.code[cid] || {}; const x = c[chemin] = c[chemin] || {};
    if (sousCle) { x.style = x.style || {}; if (v === '' || v == null) delete x.style[sousCle]; else x.style[sousCle] = v; }
    else if (v === '' || v == null || v === false) delete x[k]; else x[k] = v;
    trpNettoyer(S.code); }, 'c:' + cid + chemin + k + (sousCle || ''));
  trpPoster({type: 'trp-retouches', id: cid, r: TRB.retouchesPropres(((trp.S.code || {})[cid]) || {})});
}
function trpAnnuler() { if (!trp.hist.length) return; trp.futur.push(JSON.stringify(trp.S)); trp.S = JSON.parse(trp.hist.pop()); trp.derCle = null; trp.modifie = true; trpEnvoyer(true); trpProgrammerSauvegarde(); trpMajBarre(); trpMajPanneau(); trpRelayerCode(); }
function trpRetablir() { if (!trp.futur.length) return; trp.hist.push(JSON.stringify(trp.S)); trp.S = JSON.parse(trp.futur.pop()); trp.derCle = null; trp.modifie = true; trpEnvoyer(true); trpProgrammerSauvegarde(); trpMajBarre(); trpMajPanneau(); trpRelayerCode(); }
function trpRelayerCode() { trp.codes.forEach(cid => trpPoster({type: 'trp-retouches', id: cid, r: TRB.retouchesPropres(((trp.S.code || {})[cid]) || {})})); }
document.addEventListener('keydown', ev => {
  if (!trp.ouvert || /^(INPUT|TEXTAREA|SELECT)$/.test((ev.target || {}).tagName || '')) return;
  if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === 'z') { ev.preventDefault(); ev.shiftKey ? trpRetablir() : trpAnnuler(); }
  if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === 'y') { ev.preventDefault(); trpRetablir(); }
});

/* ---------- sauvegarde automatique du brouillon ---------- */
function trpProgrammerSauvegarde() { clearTimeout(trp.sauverT); trp.etat = 'Modifications en cours…'; trp.sauverT = setTimeout(trpSauverMaintenant, 1200); trpMajBarre(); }
async function trpSauverMaintenant() {
  clearTimeout(trp.sauverT); trp.sauverT = 0;
  if (trp.enCours) { trp.encore = true; return trp.promesse; }
  trp.enCours = true; trp.etat = 'Enregistrement du brouillon…'; trpMajBarre();
  trp.promesse = (async () => {
    try {
      const r = await trpRpc('tr_theme_perso_enregistrer', {p_restaurant: RESTAURANT.id, p_theme: trp.theme, p_contenu: trp.S, p_maj_le_lu: trp.majLe || null});
      trp.majLe = r.brouillon_maj_le; trp.modifie = !!r.modifie; trp.etat = `Brouillon enregistré à ${new Date().toLocaleTimeString('fr-FR', {hour: '2-digit', minute: '2-digit'})}`; trp.erreur = null;
    } catch (e) {
      trp.erreur = e;
      if (e.code === '40001') trpModaleConflit(e.message);
      else { trp.etat = 'Échec de l’enregistrement : ' + e.message + ' — nouvel essai…'; if (!/refus|invalide|volumineuse|importées|non autoris/i.test(e.message)) trp.sauverT = setTimeout(trpSauverMaintenant, 5000); }
    } finally { trp.enCours = false; trpMajBarre(); }
    if (trp.encore) { trp.encore = false; return trpSauverMaintenant(); }
  })();
  return trp.promesse;
}
window.addEventListener('beforeunload', ev => { if (trp.ouvert && (trp.sauverT || trp.enCours || trp.erreur)) { /* enregistrement en attente, en cours ou échoué : avertir avant de quitter */ ev.preventDefault(); ev.returnValue = ''; } });

/* ---------- panneau contextuel ---------- */
function trpMajPanneau() {
  const p = document.getElementById('trpPanneau'); if (!p) return;
  const onglet = (k, l) => `<button type="button" role="tab" class="${trp.onglet === k ? 'actif' : ''}" aria-selected="${trp.onglet === k}" onclick="trp.onglet='${k}';trp.sel=null;trpPoster({type:'trp-selectionner',id:null});trpMajPanneau()">${l}</button>`;
  let corps;
  if (trp.sel && trp.sel.kind === 'noeud') corps = trpPanneauNoeud(trp.sel.id);
  else if (trp.sel && trp.sel.kind === 'code') corps = trpPanneauCode(trp.sel);
  else if (trp.sel && trp.sel.kind === 'logo') corps = trpPanneauLogo(trp.sel.id);
  else if (trp.onglet === 'contenu') corps = trpPanneauContenu();
  else if (trp.onglet === 'site') corps = trpPanneauSite();
  else if (trp.onglet === 'versions') corps = trpPanneauVersions();
  else corps = trpPanneauArbre();
  p.innerHTML = `<div class="trp-onglets" role="tablist">${onglet('elements', 'Éléments')}${onglet('contenu', 'Contenu')}${onglet('site', 'Styles du site')}${onglet('versions', 'Versions')}</div><div class="trp-p-corps">${corps}</div>`;
}
function trpSection(cle, titre, html) {
  if (!html) return '';
  const o = trp.ouvertes[cle] !== false && (trp.ouvertes[cle] || ['contenu', 'images', 'diapos', 'reseaux', 'liens', 'logo', 'vedettes', 'cats', 'pages', 'resa'].includes(cle));
  return `<details class="trp-acc" ${o ? 'open' : ''} ontoggle="trp.ouvertes['${cle}']=this.open"><summary>${titre}</summary><div class="trp-acc-c">${html}</div></details>`;
}
const trpChamp = (lib, html, aide) => `<label class="trp-champ"><span>${lib}</span>${html}${aide ? `<small>${aide}</small>` : ''}</label>`;
const trpNum = v => { const n = parseFloat(String(v == null ? '' : v)); return isFinite(n) ? n : ''; };
function trpPanneauArbre() {
  const ligne = (n, niv) => `<li><button type="button" class="trp-arbre-l" style="padding-left:${8 + niv * 14}px" onclick="trp.sel={kind:'noeud',id:'${trpE(n.id)}'};trpPoster({type:'trp-selectionner',id:'${trpE(n.id)}',defiler:true});trpMajPanneau()">
      <span>${trpE(n.libelle)}</span><small>${trpE(n.apercu || '')}</small></button>${n.type === 'code' ? trpArbreCodeHtml(n.id, niv + 1) : ''}${(n.enfants || []).length ? `<ul>${n.enfants.map(e => ligne(e, niv + 1)).join('')}</ul>` : ''}</li>`;
  return `<p class="trp-aide">Survolez votre site puis cliquez sur l’élément à modifier. Désactivez la flèche de sélection en haut pour naviguer normalement. Arborescence de la page :</p>
    <ul class="trp-arbre">${trp.arbre.map(n => ligne(n, 0)).join('') || trpApercuAttenteHtml()}</ul>`;
}
function trpApercuAttenteHtml() {
  const a = trp.apercu || {};
  if (a.etat === 'erreur') return `<li class="trp-apercu-ko"><strong>L’aperçu n’a pas pu se charger.</strong><span>${a.raison === 'lent' ? 'La connexion est très lente en ce moment.' : 'La lecture de votre site a échoué (connexion coupée ou trop lente).'} Votre brouillon est intact : rien n’est perdu.</span><button type="button" class="trp-btn principal" onclick="trpRechargerApercu()">Recharger l’aperçu</button></li>`;
  const sec = Math.round((Date.now() - (a.debut || Date.now())) / 1000);
  return `<li class="trp-aide">Chargement de l’aperçu…${sec > 8 ? ' (connexion lente, merci de patienter)' : ''}</li>`;
}
function trpArbreCodeHtml(cid, niv) {
  const l = trp.arbreCode[cid];
  if (!l) return `<button type="button" class="trp-lien" style="margin-left:${8 + niv * 14}px" onclick="trpPoster({type:'trp-arbre-code',code:'${trpE(cid)}'})">Afficher les éléments de ce bloc</button>`;
  return `<ul>${l.map(x => `<li><button type="button" class="trp-arbre-l" style="padding-left:${8 + niv * 14}px" onclick='trpPoster({type:"trp-selectionner",code:${trpJ(cid)},chemin:${trpJ(x.chemin)},defiler:true})'><span>${trpE(TRP_BALISES[x.balise] || x.balise)}</span><small>${trpE(x.texte)}</small></button></li>`).join('')}</ul>`;
}
const TRP_BALISES = {h1: 'Titre principal', h2: 'Titre', h3: 'Sous-titre', h4: 'Sous-titre', p: 'Paragraphe', a: 'Lien', button: 'Bouton', img: 'Image', li: 'Élément de liste', section: 'Section', header: 'En-tête', footer: 'Pied de page', nav: 'Navigation', span: 'Texte', i: 'Icône', svg: 'Icône', div: 'Bloc'};

/* Élément construit : sections affichées selon son type et les champs réellement pris en charge par le moteur. */
function trpPanneauNoeud(id) {
  const n = trpNoeud(id); if (!n) return '<p class="trp-aide">Élément introuvable sur cette page.</p>';
  const w = TRB.widgets[n.type] || {libelle: n.type, champs: []}, champs = w.champs || [];
  const contenu = [], images = [], liens = [];
  champs.forEach(c => {
    if (c.type === 'liste') { const h = trpChampListe(id, c); if ((c.sousChamps || []).some(x => x.type === 'image')) images.push(h); else contenu.push(h); }
    else if (c.type === 'image') images.push(trpChampImage(id, c));
    else if (c.type === 'lien' || (n.type === 'bouton' && c.cle === 'action')) { if (c.cle !== 'action') liens.push(trpChampLien(id, c, n)); }
    else { const h = trpChampSimple(id, c); if (h) contenu.push(h); }
  });
  if (n.type === 'bouton') liens.unshift(trpDestinationBouton(id));
  if (n.type === 'reseaux_sociaux') contenu.unshift(trpGestionReseaux());
  const typo = TRP_SANS_TYPO.has(n.type) ? '' : trpControlesTypo(id);
  const fond = ['section', 'conteneur', 'colonnes', 'entete', 'pied_de_page', 'carte'].includes(n.type) ? trpFondImage(id) : '';
  const masque = Object.assign({d: false, t: false, m: false}, n.masque || {}, trpO(id).masque || {});
  return `<div class="trp-sel-tete"><div><small>Élément sélectionné</small><strong>${trpE(w.libelle)}</strong></div>
      <span class="trp-dev" title="Les réglages de style s’appliquent à l’écran choisi en haut">${TRP_APPAREILS[trp.appareil][1]} ${TRP_APPAREILS[trp.appareil][0]}</span></div>
    ${trpSection('contenu', n.type === 'reseaux_sociaux' ? 'Réseaux sociaux' : 'Contenu', contenu.join(''))}
    ${trpSection('images', 'Images et médias', images.join('') + fond)}
    ${trpSection('liens', 'Lien et destination', liens.join(''))}
    ${trpSection('typo', 'Typographie', typo)}
    ${trpSection('style', 'Style', trpControlesStyle(id, n))}
    ${trpSection('mise', 'Mise en page', trpControlesMise(id))}
    ${trpSection('avance', 'Visibilité et réinitialisation', `<div class="trp-ligne">${Object.entries(TRP_APPAREILS).map(([k, [l]]) => `<label class="trp-case"><input type="checkbox" ${masque[k] ? '' : 'checked'} onchange="trpSetMasque('${id}','${k}',!this.checked)"> Visible sur ${l.toLowerCase()}</label>`).join('')}</div>
      <div class="trp-ligne"><button type="button" class="trp-btn" onclick="trpSetMasque('${id}','*',${!(masque.d && masque.t && masque.m)})">${masque.d && masque.t && masque.m ? 'Rétablir l’élément' : 'Masquer cet élément'}</button>
      <button type="button" class="trp-btn" onclick="trpRetablirNoeud('${id}')" ${trp.S.noeuds && trp.S.noeuds[id] ? '' : 'disabled'}>Revenir au thème d’origine</button></div>
      <p class="trp-aide">Masquer ne supprime rien : l’élément peut être rétabli à tout moment.</p>`)}`;
}
function trpChampSimple(id, c) {
  const v = trpVProp(id, c.cle), cle = trpE(c.cle), aide = c.variables ? 'Variables : {{restaurant.nom}}, {{restaurant.telephone}}, {{restaurant.ville}}, {{annee}}' : '';
  const on = `oninput="trpSetProp('${id}','${cle}',this.value)"`;
  if (c.type === 'texte') return trpChamp(trpE(c.libelle), `<input value="${trpE(v == null ? '' : v)}" maxlength="300" ${on}>`, aide);
  if (c.type === 'zone') return trpChamp(trpE(c.libelle), `<textarea rows="3" maxlength="3000" ${on}>${trpE(v == null ? '' : v)}</textarea>`, aide);
  if (c.type === 'riche') {
    const brut = String(v || '').replace(/<br\s*\/?>/gi, '\n').replace(/<\/p>\s*<p[^>]*>/gi, '\n\n').replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>');
    return trpChamp(trpE(c.libelle), `<textarea rows="5" maxlength="6000" oninput="trpSetProp('${id}','${cle}',trpTexteEnHtml(this.value))">${trpE(brut)}</textarea>`, (aide ? aide + ' · ' : '') + 'Mise en forme avancée : double-cliquez le texte dans l’aperçu.');
  }
  if (c.type === 'nombre') return trpChamp(trpE(c.libelle), `<input type="number" ${c.min != null ? `min="${c.min}"` : ''} ${c.max != null ? `max="${c.max}"` : ''} value="${trpE(v == null ? '' : v)}" oninput="trpSetProp('${id}','${cle}',this.value===''?null:Number(this.value))">`);
  if (c.type === 'choix') return trpChamp(trpE(c.libelle), `<select onchange="trpSetProp('${id}','${cle}',this.value);trpMajPanneau()">${(c.options || []).map(([o, l]) => `<option value="${trpE(o)}" ${String(v) === String(o) ? 'selected' : ''}>${trpE(l)}</option>`).join('')}</select>`);
  if (c.type === 'bascule') return `<label class="trp-case"><input type="checkbox" ${v ? 'checked' : ''} onchange="trpSetProp('${id}','${cle}',this.checked)"> ${trpE(c.libelle)}</label>`;
  if (c.type === 'couleur') return trpChamp(trpE(c.libelle), trpCouleur(v, `trpSetProp('${id}','${cle}',VAL)`));
  return '';
}
/* Listes du thème (diapositives d'une couverture, images d'une galerie, onglets…) : chaque élément est indépendant. */
function trpChampListe(id, c) {
  const l = Array.isArray(trpVProp(id, c.cle)) ? trpVProp(id, c.cle) : [], sc = (c.sousChamps || []).filter(x => ['texte', 'zone', 'image', 'lien', 'choix', 'bascule'].includes(x.type));
  const J = trpJ, k = c.cle, slider = k === 'slides';
  const ligne = (it, i) => `<div class="trp-acc" style="padding:8px;display:grid;gap:8px"><div class="trp-ligne" style="justify-content:space-between"><strong style="font-size:12.5px">${trpE(slider ? 'Diapositive' : 'Élément')} ${i + 1}</strong><span class="trp-ligne">
      <button type="button" class="trp-mini" ${i ? '' : 'disabled'} aria-label="Monter" onclick='trpListe(${J(id)},${J(k)},l=>{[l[${i}-1],l[${i}]]=[l[${i}],l[${i}-1]]})'>↑</button>
      <button type="button" class="trp-mini" ${i < l.length - 1 ? '' : 'disabled'} aria-label="Descendre" onclick='trpListe(${J(id)},${J(k)},l=>{[l[${i}+1],l[${i}]]=[l[${i}],l[${i}+1]]})'>↓</button>
      <button type="button" class="trp-mini" ${l.length > 1 ? '' : 'disabled'} aria-label="Supprimer" onclick='trpListe(${J(id)},${J(k)},l=>{l.splice(${i},1)})'>✕</button></span></div>
    ${sc.map(x => { const v = it ? it[x.cle] : ''; const set = expr => `trpListe(${J(id)},${J(k)},l=>{l[${i}][${J(x.cle)}]=${expr}},true)`;
      if (x.type === 'image') return `<div class="trp-image">${trpVignette(v)}<button type="button" class="trp-btn principal" onclick='trpMediatheque(u=>{${set('u')};trpMajPanneau()})'>Remplacer l’image ${i + 1}</button></div>`;
      if (x.type === 'bascule') return `<label class="trp-case"><input type="checkbox" ${v ? 'checked' : ''} onchange='${set('this.checked')}'> ${trpE(x.libelle)}</label>`;
      if (x.type === 'choix') return trpChamp(trpE(x.libelle), `<select onchange='${set('this.value')}'>${(x.options || []).map(([o, lb]) => `<option value="${trpE(o)}" ${String(v) === String(o) ? 'selected' : ''}>${trpE(lb)}</option>`).join('')}</select>`);
      if (x.type === 'lien') return trpChamp(trpE(x.libelle), `<input value="${trpE(v || '')}" placeholder="https://…, #section" onchange='if(this.value&&!TRB.valeurs.urlLien(this.value)){this.classList.add("trp-invalide");toast("Lien invalide.");return}${set('this.value')}'>`);
      return trpChamp(trpE(x.libelle), x.type === 'zone' ? `<textarea rows="2" oninput='${set('this.value')}'>${trpE(v || '')}</textarea>` : `<input value="${trpE(v || '')}" oninput='${set('this.value')}'>`); }).join('')}</div>`;
  return `<div style="display:grid;gap:8px"><span class="trp-lib">${trpE(c.libelle)} (${l.length})</span>${l.map(ligne).join('')}
    <div class="trp-ligne"><button type="button" class="trp-btn" onclick='trpListe(${J(id)},${J(k)},l=>{l.push(JSON.parse(JSON.stringify(l[l.length-1]||{})))})'>+ Ajouter ${slider ? 'une diapositive' : 'un élément'}</button>
    ${slider && l.length > 1 ? `<button type="button" class="trp-btn" onclick='if(confirm("Garder seulement la première image comme couverture fixe (sans défilement) ? Vous pourrez rajouter des diapositives."))trpListe(${J(id)},${J(k)},l=>{l.splice(1)})'>Une seule image (sans slider)</button>` : ''}</div></div>`;
}
function trpListe(id, k, fn, sansRendu) {
  const l = JSON.parse(JSON.stringify(Array.isArray(trpVProp(id, k)) ? trpVProp(id, k) : []));
  fn(l); trpSetProp(id, k, l, sansRendu ? 'liste:' + id + k : null); if (!sansRendu) trpMajPanneau();
}
function trpTexteEnHtml(t) { return String(t || '').split(/\n{2,}/).map(p => `<p>${trpE(p).replace(/\n/g, '<br>')}</p>`).join(''); }
function trpHex(v) {
  v = String(v || '').trim(); let m;
  if (/^#[0-9a-f]{6}$/i.test(v)) return v.toLowerCase();
  if ((m = /^#([0-9a-f])([0-9a-f])([0-9a-f])$/i.exec(v))) return ('#' + m[1] + m[1] + m[2] + m[2] + m[3] + m[3]).toLowerCase();
  if ((m = /^#([0-9a-f]{6})[0-9a-f]{2}$/i.exec(v))) return '#' + m[1].toLowerCase();
  if ((m = /^rgba?\(\s*(\d+)[ ,]+(\d+)[ ,]+(\d+)/i.exec(v))) return '#' + [m[1], m[2], m[3]].map(x => Math.min(255, +x).toString(16).padStart(2, '0')).join('');
  return null;
}
// v = valeur personnalisée (ou du thème) ; reel = couleur réellement affichée, utilisée quand aucune valeur n'est enregistrée.
function trpCouleur(v, action, vide, reel) {
  const hx = trpHex(v) || trpHex(reel) || '#ffffff', a = action.replace(/VAL/g, 'this.value');
  return `<span class="trp-couleur"><input type="color" value="${hx}" oninput="${trpE(a)}"><input value="${trpE(v || '')}" placeholder="${trpE(trpHex(reel) || vide || 'Thème')}" maxlength="40" onchange="${trpE(a)}">${v ? `<button type="button" class="trp-mini" title="Valeur du thème" onclick="${trpE(action.replace(/VAL/g, "''"))};trpMajPanneau()">↺</button>` : ''}</span>`;
}
function trpPx(id, k, lib, min, max, pas) {
  const v = trpNum(trpVStyle(id, k));
  return trpChamp(lib, `<span class="trp-px"><input type="number" ${min != null ? `min="${min}"` : ''} ${max != null ? `max="${max}"` : ''} step="${pas || 1}" value="${v}" oninput="trpSetStyle('${id}','${k}',this.value===''?'':this.value+'px')"><em>px</em></span>`);
}
function trpSelect(id, k, lib, options) { const v = trpVStyle(id, k) == null ? '' : String(trpVStyle(id, k)); return trpChamp(lib, `<select onchange="trpSetStyle('${id}','${k}',this.value)">${options.map(([o, l]) => `<option value="${trpE(o)}" ${v === String(o) ? 'selected' : ''}>${trpE(l)}</option>`).join('')}</select>`); }
function trpPolices(v, action) {
  const l = typeof TR_THEME_POLICES !== 'undefined' ? TR_THEME_POLICES : [];
  return `<select onchange="${trpE(action)}"><option value="">Celle du thème</option>${l.map(p => `<option ${p === v ? 'selected' : ''} style="font-family:'${trpE(p)}'">${trpE(p)}</option>`).join('')}</select>`;
}
function trpControlesTypo(id) {
  return `<div class="trp-grille2">${trpChamp('Police', trpPolices(trpVStyle(id, 'police'), `trpChargerPolice(this.value);trpSetStyle('${id}','police',this.value)`))}${trpSelect(id, 'graisse', 'Graisse', TRP_GRAISSES)}
    ${trpPx(id, 'taillePolice', 'Taille', 8, 160)}${trpChamp('Interligne', `<input type="number" min="0.8" max="3" step="0.05" value="${trpE(trpVStyle(id, 'interligne') || '')}" oninput="trpSetStyle('${id}','interligne',this.value)">`)}
    ${trpPx(id, 'espacementLettres', 'Espacement des lettres', -5, 30, 0.5)}${trpSelect(id, 'casse', 'Casse', [['', 'Celle du thème'], ['none', 'Normale'], ['uppercase', 'MAJUSCULES'], ['capitalize', 'Première Lettre'], ['lowercase', 'minuscules']])}</div>
    ${trpChamp('Couleur du texte', trpCouleur(trpVStyle(id, 'couleur'), `trpSetStyle('${id}','couleur',VAL)`, '', (trp.reel || {}).texte))}
    <div class="trp-segment" role="group" aria-label="Alignement">${[['left', 'Gauche'], ['center', 'Centre'], ['right', 'Droite'], ['justify', 'Justifié']].map(([v, l]) => `<button type="button" class="${trpVStyle(id, 'alignement') === v ? 'actif' : ''}" onclick="trpSetStyle('${id}','alignement','${v}');trpMajPanneau()">${l}</button>`).join('')}</div>`;
}
function trpControlesStyle(id, n) {
  const ombres = (TRB.ombres || []).map(o => [o, {aucune: 'Aucune', s: 'Légère', m: 'Moyenne', l: 'Forte', xl: 'Très forte'}[o] || o]);
  return `${trpChamp('Couleur de fond', trpCouleur(trpVStyle(id, 'fond'), `trpSetStyle('${id}','fond',VAL)`, 'Transparent / thème', (trp.reel || {}).fond))}
    <div class="trp-grille2">${trpPx(id, 'rayon', 'Arrondi des angles', 0, 400)}${trpSelect(id, 'ombre', 'Ombre', [['', 'Celle du thème']].concat(ombres))}
    ${trpPx(id, 'bordureLargeur', 'Bordure (épaisseur)', 0, 20)}${trpSelect(id, 'bordureStyle', 'Type de bordure', [['', 'Pleine'], ['dashed', 'Tirets'], ['dotted', 'Pointillés'], ['double', 'Double']])}</div>
    ${trpChamp('Couleur de bordure', trpCouleur(trpVStyle(id, 'bordureCouleur'), `trpSetStyle('${id}','bordureCouleur',VAL)`, '', (trp.reel || {}).bordure))}
    ${trpChamp('Opacité', `<span class="trp-px"><input type="range" min="0" max="100" step="1" style="flex:1" value="${Math.round(100 * (trpVStyle(id, 'opacite') == null ? 1 : Number(trpVStyle(id, 'opacite'))))}" oninput="this.nextElementSibling.textContent=this.value+' %';trpSetStyle('${id}','opacite',this.value==='100'?'':String(Math.max(0.05,this.value/100)))"><em style="min-width:42px;text-align:right">${Math.round(100 * (trpVStyle(id, 'opacite') == null ? 1 : Number(trpVStyle(id, 'opacite'))))} %</em></span>`)}
    ${TRP_SURVOLABLES.has(n.type) ? trpChamp('Effet au survol', `<select onchange="trpSetSurvol('${id}',this.value)"><option value="">Celui du thème</option>${Object.entries(TRB.survols || {}).map(([k, l]) => `<option value="${k}" ${trpO(id).survol === k ? 'selected' : ''}>${trpE(l)}</option>`).join('')}</select>`) : ''}`;
}
function trpControlesMise(id) {
  return `<p class="trp-aide">Espacements intérieurs (marges internes) et extérieurs, en pixels.</p><div class="trp-grille4">${[['pt', 'Haut'], ['pb', 'Bas'], ['pl', 'Gauche'], ['pr', 'Droite']].map(([k, l]) => trpPx(id, k, 'Intérieur ' + l.toLowerCase(), 0, 400)).join('')}
    ${[['mt', 'Haut'], ['mb', 'Bas']].map(([k, l]) => trpPx(id, k, 'Extérieur ' + l.toLowerCase(), -200, 400)).join('')}</div>
    <div class="trp-grille2">${trpPx(id, 'largeurMax', 'Largeur maximale', 40, 2400)}${trpPx(id, 'hauteurMin', 'Hauteur minimale', 0, 1600)}</div>`;
}

/* ---------- images (médiathèque existante) ---------- */
/* Vignette d'une image : la MÊME adresse que celle affichée sur le site (une seule source de vérité), avec un état
   visible — chargement, image affichée, ou « Image indisponible » (adresse cassée, image supprimée chez l'hébergeur). */
function trpVignette(u) {
  if (!u) return '<div class="trp-vign vide">Aucune image</div>';
  // Version légère pour la vignette (même image) : variante 640 px des photos du restaurant, largeur réduite pour les hébergeurs externes.
  const v = (typeof trVignetteUrl === 'function' && trVignetteUrl(String(u))) || (typeof window.TRB_IMAGES_LEGERES === 'function' ? window.TRB_IMAGES_LEGERES(String(u), 640) : '');
  return `<div class="trp-vign charge" title="${trpE(u)}"><img src="${trpE(v || u)}" data-pleine="${trpE(u)}" alt="" decoding="async" onload="this.parentNode.classList.remove('charge')" onerror="if(this.dataset.pleine&&this.src!==this.dataset.pleine){this.src=this.dataset.pleine;return}this.parentNode.classList.remove('charge');this.parentNode.classList.add('ko')"><span class="trp-vign-ko">Image indisponible : l’adresse ne répond plus. Cliquez sur « Remplacer » pour choisir une autre image.</span></div>`;
}
function trpChampImage(id, c) {
  const v = trpVProp(id, c.cle);
  const src = c.cle === 'src' && trpNoeud(id).type === 'logo' && trpVProp(id, 'source') !== 'image' ? (RESTAURANT.logoDataUrl || '') : v;
  return `<div class="trp-image"><span class="trp-lib">${trpE(c.libelle)}</span>${trpVignette(src)}<div class="trp-ligne">
    <button type="button" class="trp-btn principal" onclick='trpMediatheque(u=>{${trpNoeud(id).type === 'logo' ? `trpSetProp(${trpJ(id)},"source","image");` : ''}trpSetProp(${trpJ(id)},${trpJ(c.cle)},u);trpMajPanneau()})'>Remplacer</button>
    ${v ? `<button type="button" class="trp-btn" onclick='trpSetProp(${trpJ(id)},${trpJ(c.cle)},"");trpMajPanneau()'>Retirer</button>` : ''}</div></div>`;
}
function trpFondImage(id) {
  const v = trpVStyle(id, 'fondImage');
  return `<div class="trp-image"><span class="trp-lib">Image de fond (${TRP_APPAREILS[trp.appareil][0].toLowerCase()})</span>${trpVignette(v)}<div class="trp-ligne">
    <button type="button" class="trp-btn principal" onclick='trpMediatheque(u=>{trpSetStyle(${trpJ(id)},"fondImage",u);trpMajPanneau()})'>${v ? 'Remplacer' : 'Ajouter une image'}</button>${v ? `<button type="button" class="trp-btn" onclick='trpSetStyle(${trpJ(id)},"fondImage","");trpMajPanneau()'>Retirer</button>` : ''}</div>
    ${v ? `<div class="trp-grille2">${trpSelect(id, 'fondTaille', 'Cadrage', [['cover', 'Remplir (recadrer)'], ['contain', 'Image entière'], ['auto', 'Taille réelle']])}<span></span>
      ${trpChamp('Position horizontale', `<input type="range" min="0" max="100" value="${trpE(trpNum(trpVStyle(id, 'fondX')) === '' ? 50 : trpNum(trpVStyle(id, 'fondX')))}" oninput="trpSetStyle('${id}','fondX',Number(this.value))">`)}
      ${trpChamp('Position verticale', `<input type="range" min="0" max="100" value="${trpE(trpNum(trpVStyle(id, 'fondY')) === '' ? 50 : trpNum(trpVStyle(id, 'fondY')))}" oninput="trpSetStyle('${id}','fondY',Number(this.value))">`)}</div>` : ''}</div>`;
}
function trpImagesConnues() {
  const s = new Set(), ok = u => typeof u === 'string' && /^https:\/\//.test(u) && s.add(u);
  ok(RESTAURANT.logoDataUrl); ok(RESTAURANT.coverDataUrl);
  (typeof PRODUCTS !== 'undefined' ? PRODUCTS : []).forEach(p => ok(p.photo));
  trpTousNoeuds().forEach(n => { ok((n.props || {}).src); ok((n.props || {}).srcMobile); ['d', 't', 'm'].forEach(k => ok(((n.styles || {})[k] || {}).fondImage)); (((n.props || {}).images) || []).forEach(x => ok(x && (x.src || x))); });
  JSON.stringify(trp.S).replace(/https:\/\/[^"\\\s]+\.(?:webp|png|jpe?g|gif|avif)/gi, m => { s.add(m); return m; });
  return [...s].slice(0, 120);
}
async function trpMediatheque(choisi) {
  trp.choixImage = choisi;
  const liste = trpImagesConnues();
  try {
    const {data} = await supabaseClient.storage.from(TR_MEDIA_BUCKET).list(RESTAURANT.id, {limit: 100, sortBy: {column: 'created_at', order: 'desc'}});
    (data || []).filter(f => /\.(webp|png|jpe?g)$/i.test(f.name) && !/-v640\./.test(f.name)).forEach(f => { const u = supabaseClient.storage.from(TR_MEDIA_BUCKET).getPublicUrl(RESTAURANT.id + '/' + f.name).data.publicUrl; if (u && !liste.includes(u)) liste.push(u); });
  } catch (e) {}
  trpModale(`<h3>Choisir une image</h3><p class="trp-aide">Importez une nouvelle photo (elle est optimisée et rangée dans la médiathèque de votre restaurant) ou choisissez une image existante.</p>
    <div class="trp-ligne"><button type="button" class="trp-btn principal" onclick="trpImporterImage()">Importer une image…</button><span id="trpImportEtat" class="trp-aide"></span></div>
    <div class="trp-galerie">${liste.map(u => `<button type="button" title="Choisir cette image" onclick='trpChoisirImage(${trpJ(u)})'>${trpVignette(u)}</button>`).join('') || '<p class="trp-aide">Aucune image pour l’instant.</p>'}</div>
    <div class="trp-ligne fin"><button type="button" class="trp-btn" onclick="trpFermerModale()">Annuler</button></div>`, true);
}
function trpChoisirImage(u) { if (!TRB.valeurs.urlImg(u) || !/^https:/.test(u)) { toast('Adresse d’image invalide.'); return; } const f = trp.choixImage; trpFermerModale(); if (f) f(u); }
function trpImporterImage() {
  if (typeof triggerImagePicker !== 'function' || typeof trStoreUploadedImage !== 'function') { toast('Importation indisponible.'); return; }
  triggerImagePicker(async dataUrl => {
    const et = document.getElementById('trpImportEtat'); if (et) et.textContent = 'Optimisation et envoi…';
    // Le sélecteur a déjà optimisé et envoyé la photo (adresse https) ; sinon nouvel essai, puis message précis.
    const u = /^https:\/\//.test(String(dataUrl || '')) ? dataUrl : await trStoreUploadedImage(dataUrl, 1920);
    if (!/^https:\/\//.test(String(u || ''))) { const m = typeof trMessageEchecImage === 'function' ? trMessageEchecImage() : 'Envoi impossible. Réessayez.'; if (et) et.textContent = m; toast(m); return; }
    if (et) et.textContent = 'Photo importée.';
    trpChoisirImage(u);
  }, 1920);
}

/* ---------- logo du site (identique dans l'en-tête, le pied de page et les blocs logo ; la fiche restaurant n'est pas modifiée) ---------- */
function trpPanneauLogo(id) {
  const L = trp.S.logo || {}, n = trpNoeud(id) || {}, src = L.src || RESTAURANT.logoDataUrl || '';
  const setL = (k, v) => `trpModifier(S=>{S.logo=S.logo||{};if(${v}===''||${v}==null)delete S.logo['${k}'];else S.logo['${k}']=${v};trpNettoyer(S)},'logo:${k}')`;
  const entete = n.type === 'entete', champs = (TRB.widgets[n.type] || {}).champs || [];
  return `<div class="trp-sel-tete"><div><small>Élément sélectionné</small><strong>Logo</strong></div><button type="button" class="trp-btn" onclick="trp.sel={kind:'noeud',id:'${trpE(id)}'};trpPoster({type:'trp-selectionner',id:'${trpE(id)}'});trpMajPanneau()">↑ ${trpE((TRB.widgets[n.type] || {}).libelle || 'Parent')}</button></div>
    ${trpSection('logo', 'Logo du site', `<div class="trp-image">${trpVignette(src)}<div class="trp-ligne"><button type="button" class="trp-btn principal" onclick="trpMediatheque(u=>{${trpE(setL('src', 'u'))};trpMajPanneau()})">Remplacer le logo</button>
      ${L.src ? `<button type="button" class="trp-btn" onclick="${trpE(setL('src', "''"))};trpMajPanneau()">Logo de ma fiche</button>` : ''}</div></div>
      ${trpChamp('Hauteur du logo', `<input type="range" min="20" max="200" value="${trpE(L.taille || 44)}" oninput="${trpE(setL('taille', 'Number(this.value)'))}">`, 'S’applique à tous les emplacements du logo sur votre site.')}
      <p class="trp-aide">Votre fiche restaurant n’est pas modifiée : ce logo ne concerne que l’apparence de votre site.</p>`)}
    ${entete ? trpSection('mise', 'Disposition de l’en-tête', champs.filter(c => ['variante', 'afficherNom'].includes(c.cle)).map(c => trpChampSimple(id, c)).join('')) : ''}`;
}
/* ---------- liens : uniquement des destinations réelles ---------- */
function trpDestinations() {
  const l = [];
  (Array.isArray(trp.def.pages) ? trp.def.pages : []).forEach(p => l.push([p.chemin ? '#/' + p.chemin : '#/', 'Page : ' + (p.nom || 'Accueil')]));
  trpTousNoeuds().forEach(n => { const a = (n.props || {}).ancre; if (a && /^[A-Za-z0-9_-]{1,60}$/.test(a)) l.push(['#' + a, 'Section : ' + (((n.props || {}).nom) || a)]); });
  if (RESTAURANT.phone) l.push(['tel:' + String(RESTAURANT.phone).replace(/[^\d+]/g, ''), 'Appeler le restaurant']);
  return l;
}
function trpDestinationBouton(id) {
  const action = trpVProp(id, 'action') || 'menu', cible = trpVProp(id, 'cible') || '';
  const actions = (TRB.actionsBouton || []).filter(([k]) => k !== 'whatsapp' || (RESTAURANT.social && RESTAURANT.social.whatsapp && RESTAURANT.social.whatsapp.value));
  const dest = trpDestinations();
  return `${trpChamp('Action du bouton', `<select onchange="trpSetProp('${id}','action',this.value);trpMajPanneau()">${actions.map(([k, l]) => `<option value="${k}" ${k === action ? 'selected' : ''}>${trpE(l)}</option>`).join('')}</select>`)}
    ${action === 'lien' || action === 'ancre' ? trpChamp(action === 'ancre' ? 'Section visée' : 'Destination', `<select onchange="if(this.value!=='__ext')trpSetProp('${id}','cible',this.value);trpMajPanneau()"><option value="">Choisir…</option>${dest.filter(d => action !== 'ancre' || d[0].startsWith('#') && !d[0].startsWith('#/')).map(([v, l]) => `<option value="${trpE(v)}" ${v === cible ? 'selected' : ''}>${trpE(l)}</option>`).join('')}${action === 'lien' ? '<option value="__ext">Lien externe…</option>' : ''}</select>`) +
      (action === 'lien' ? trpChamp('Adresse (lien externe https://…)', `<input value="${trpE(cible)}" placeholder="https://…" onchange="trpLienSaisi('${id}','cible',this)">`) : '') : ''}`;
}
function trpChampLien(id, c) { return trpChamp(trpE(c.libelle), `<select onchange="if(this.value!=='__ext'){trpSetProp('${id}','${trpE(c.cle)}',this.value);trpMajPanneau()}"><option value="">Aucun lien</option>${trpDestinations().map(([v, l]) => `<option value="${trpE(v)}" ${v === trpVProp(id, c.cle) ? 'selected' : ''}>${trpE(l)}</option>`).join('')}<option value="__ext">Lien externe…</option></select>`) + trpChamp('Lien externe', `<input value="${trpE(trpVProp(id, c.cle) || '')}" placeholder="https://…" onchange="trpLienSaisi('${id}','${trpE(c.cle)}',this)">`); }
function trpLienSaisi(id, k, el) {
  const v = el.value.trim();
  if (v && !TRB.valeurs.urlLien(v)) { el.classList.add('trp-invalide'); toast('Lien invalide : utilisez https://…, #section, tel:… ou mailto:…'); return; }
  el.classList.remove('trp-invalide'); trpSetProp(id, k, v);
}

/* ---------- réseaux sociaux : liste propre au site ---------- */
function trpReseauxActuels() {
  if (Array.isArray(trp.S.reseaux)) return trp.S.reseaux;
  const s = RESTAURANT.social || {}, out = [];
  ['facebook', 'instagram', 'tiktok', 'whatsapp'].forEach(k => { const x = s[k]; if (!x || !x.enabled || !x.value) return;
    const v = String(x.value).trim(); out.push({reseau: k, url: k === 'whatsapp' ? v : (/^https:\/\//.test(v) ? v : `https://${k}.com/${v.replace(/^@/, '')}`)}); });
  return out;
}
function trpGestionReseaux() {
  const l = trpReseauxActuels(), R = TRB.reseaux || {}, blocs = trpTousNoeuds('reseaux_sociaux');
  const masques = blocs.length && blocs.every(n => { const m = Object.assign({}, n.masque || {}, trpO(n.id).masque || {}); return m.d && m.t && m.m; });
  return `<ul class="trp-reseaux">${l.map((r, i) => { const ok = !!TRB.urlReseau(r.reseau, r.url); return `<li><span class="trp-r-ico">${trpIcone(r.reseau)}</span>
      <div><strong>${trpE((R[r.reseau] || [r.reseau])[0])}</strong><input class="${ok ? '' : 'trp-invalide'}" value="${trpE(r.url)}" placeholder="${r.reseau === 'whatsapp' ? 'Numéro avec indicatif, ex. 221771234567' : 'https://…'}" aria-label="Lien ${trpE((R[r.reseau] || [r.reseau])[0])}" onchange="trpReseauModifier(${i},this.value)"></div>
      <button type="button" class="trp-mini" title="Supprimer ce réseau" aria-label="Supprimer ${trpE((R[r.reseau] || [r.reseau])[0])}" onclick="trpReseauSupprimer(${i})">✕</button></li>`; }).join('') || '<li class="trp-aide">Aucun réseau affiché.</li>'}</ul>
    <div class="trp-ligne"><button type="button" class="trp-btn principal" onclick="trpReseauAjouter()">+ Ajouter un réseau</button>
      ${blocs.length ? `<button type="button" class="trp-btn" onclick="trpReseauxBloc(${!masques})">${masques ? 'Rétablir le bloc réseaux' : 'Masquer le bloc réseaux'}</button>` : ''}</div>
    <p class="trp-aide">${Array.isArray(trp.S.reseaux) ? 'Liste propre à votre site (votre fiche restaurant n’est pas modifiée). <button type="button" class="trp-lien" onclick="trpModifier(S=>{delete S.reseaux});trpMajPanneau()">Revenir aux réseaux de ma fiche</button>' : 'Réseaux issus de votre fiche restaurant. Toute modification ici ne concerne que votre site.'}</p>`;
}
function trpReseauxMaj(fn) { trpModifier(S => { const l = trpClone(trpReseauxActuels()); fn(l); S.reseaux = l; }); trpMajPanneau(); }
function trpReseauModifier(i, v) { v = String(v || '').trim(); const r = trpReseauxActuels()[i]; if (!r) return; if (!TRB.urlReseau(r.reseau, v)) { toast(r.reseau === 'whatsapp' ? 'Numéro WhatsApp invalide (8 à 15 chiffres avec indicatif).' : 'Lien invalide : il doit commencer par https://'); trpMajPanneau(); return; } trpReseauxMaj(l => { l[i].url = v; }); }
function trpReseauSupprimer(i) { trpReseauxMaj(l => { l.splice(i, 1); }); }
function trpReseauxBloc(masquer) { trpModifier(S => { S.noeuds = S.noeuds || {}; trpTousNoeuds('reseaux_sociaux').forEach(n => { const o = S.noeuds[n.id] = S.noeuds[n.id] || {}; o.masque = {d: masquer, t: masquer, m: masquer}; }); }); trpMajPanneau(); }
function trpReseauAjouter() {
  const pris = new Set(trpReseauxActuels().map(r => r.reseau)), R = TRB.reseaux || {};
  trpModale(`<h3>Ajouter un réseau</h3><p class="trp-aide">Choisissez la plateforme, puis indiquez l’adresse de votre page.</p>
    <div class="trp-icones">${Object.entries(R).filter(([k]) => !pris.has(k)).map(([k, [l]]) => `<button type="button" data-r="${k}" onclick="trp.nouveauReseau='${k}';document.querySelectorAll('.trp-icones button').forEach(b=>b.classList.toggle('actif',b.dataset.r==='${k}'));document.getElementById('trpNouvUrl').placeholder='${k === 'whatsapp' ? 'Numéro avec indicatif, ex. 221771234567' : 'https://www.' + (k === 'x' ? 'x.com' : k + '.com') + '/…'}';document.getElementById('trpNouvUrl').focus()">${trpIcone(k)}<span>${trpE(l)}</span></button>`).join('') || '<p class="trp-aide">Tous les réseaux disponibles sont déjà présents.</p>'}</div>
    ${trpChamp('Adresse de votre page', '<input id="trpNouvUrl" placeholder="Choisissez d’abord un réseau">')}
    <div class="trp-ligne fin"><button type="button" class="trp-btn" onclick="trpFermerModale()">Annuler</button><button type="button" class="trp-btn principal" onclick="trpReseauValider()">Ajouter</button></div>`);
  trp.nouveauReseau = null;
}
function trpReseauValider() {
  const k = trp.nouveauReseau, v = (document.getElementById('trpNouvUrl') || {}).value || '';
  if (!k) { toast('Choisissez un réseau.'); return; }
  if (!TRB.urlReseau(k, v.trim())) { toast(k === 'whatsapp' ? 'Numéro WhatsApp invalide.' : 'Adresse invalide : elle doit commencer par https://'); return; }
  trpFermerModale(); trpReseauxMaj(l => { l.push({reseau: k, url: v.trim()}); });
}

/* ---------- éléments d'un bloc de code (ex. NAYA) ---------- */
function trpPanneauCode(sel) {
  const i = sel.info || {}, cid = sel.id, ch = i.chemin, x = trpCode(cid, ch), st = x.style || {}, J = trpJ, tag = i.balise;
  const lib = TRP_BALISES[tag] || 'Élément', texte = x.texte != null ? x.texte : i.texte;
  const R = JSON.stringify, reel = {couleur: (i.style || {}).couleur, fond: i.fondReel || (i.style || {}).fond}, coul = (k, l) => trpChamp(l, trpCouleur(st[k], `trpSetCode(${R(cid)},${R(ch)},'style',VAL,'${k}')`, '', reel[k]));
  return `<div class="trp-sel-tete"><div><small>Élément sélectionné</small><strong>${trpE(i.reseau ? 'Réseau social' : lib)}</strong></div>
      <button type="button" class="trp-btn" onclick='trpPoster({type:"trp-parent-code",code:${J(cid)}})'>↑ Parent</button></div>
    ${i.plat ? `<div class="trp-info-plat"><strong>Ce plat vient de votre menu.</strong> Son nom, sa photo et son prix se modifient dans « Menu » ; le choix des plats affichés se fait dans l’onglet <a href="#" onclick="trp.onglet='contenu';trp.sel=null;trpMajPanneau();return false">Contenu</a>. Ici, seule la mise en forme peut être changée.</div>` : ''}
    ${i.diaporama ? trpPanneauDiaporama(cid, i.diaporama) : ''}
    ${trpPanneauPhotoCalque(cid, ch, i, x)}
    ${i.feuille && tag !== 'img' && !i.plat && trpATexte(i, x, texte) ? trpSection('contenu', 'Contenu', trpChamp('Texte', `<textarea rows="${texte.length > 80 ? 5 : 2}" maxlength="2000" oninput='trpSetCode(${J(cid)},${J(ch)},"texte",this.value)'>${trpE(texte)}</textarea>`, 'Le texte remplace celui du thème pour votre site uniquement.')) : ''}
    ${tag === 'img' && !i.diaporama && !i.plat ? trpSection('images', 'Image', `<div class="trp-image">${trpVignette(x.src || i.src)}<div class="trp-ligne"><button type="button" class="trp-btn principal" onclick='trpMediatheque(u=>{trpSetCode(${J(cid)},${J(ch)},"src",u);trpMajPanneau()})'>Remplacer</button>${x.src ? `<button type="button" class="trp-btn" onclick='trpSetCode(${J(cid)},${J(ch)},"src","");trpMajPanneau()'>Image d’origine</button>` : ''}</div></div>`) : ''}
    ${tag !== 'img' && !i.diaporama && (i.fondImage || st.fondImage) ? trpSection('images', 'Photo de couverture / de fond', `<div class="trp-image">${st.fondImage === 'aucune' ? '<p class="trp-aide">Aucune photo : la couverture affiche simplement le fond du thème.</p>' : trpVignette(st.fondImage || ((/url\(["']?([^"')]+)/.exec(i.fondImage) || [])[1]))}<div class="trp-ligne"><button type="button" class="trp-btn principal" onclick='trpMediatheque(u=>{trpSetCode(${J(cid)},${J(ch)},"style",u,"fondImage");trpMajPanneau()})'>${st.fondImage === 'aucune' ? 'Ajouter une photo' : 'Remplacer la photo'}</button>${st.fondImage !== 'aucune' ? `<button type="button" class="trp-btn" onclick='trpSetCode(${J(cid)},${J(ch)},"style","aucune","fondImage");trpMajPanneau()'>Retirer la photo</button>` : ''}${st.fondImage ? `<button type="button" class="trp-btn" onclick='trpSetCode(${J(cid)},${J(ch)},"style","","fondImage");trpMajPanneau()'>Photo d’origine</button>` : ''}</div></div>`) : ''}
    ${tag !== 'img' && i.feuille && (x.image ? !i.dessous : trpATexte(i, x, texte)) ? trpSection('logo', 'Remplacer par une image (logo…)', `<div class="trp-image">${x.image ? trpVignette(x.image) : ''}<div class="trp-ligne"><button type="button" class="trp-btn ${x.image ? '' : 'principal'}" onclick='trpMediatheque(u=>{trpSetCode(${J(cid)},${J(ch)},"image",u);trpMajPanneau()})'>${x.image ? 'Changer l’image' : 'Importer une image à la place du texte'}</button>${x.image ? `<button type="button" class="trp-btn" onclick='trpSetCode(${J(cid)},${J(ch)},"image","");trpMajPanneau()'>Revenir au texte</button>` : ''}</div><p class="trp-aide">Proportions conservées, hauteur adaptée à l’en-tête.</p></div>`) : ''}
    ${tag === 'a' ? trpSection('liens', i.reseau ? 'Réseau social' : 'Lien et destination', `${trpChamp('Destination', `<select onchange='if(this.value)trpSetCode(${J(cid)},${J(ch)},"href",this.value)'><option value="">Choisir une destination…</option>${trpDestinations().map(([v, l]) => `<option value="${trpE(v)}">${trpE(l)}</option>`).join('')}</select>`)}
      ${trpChamp('Adresse', `<input value="${trpE(x.href || i.href)}" placeholder="https://…" onchange='trpCodeLien(${J(cid)},${J(ch)},this)'>`)}
      ${i.reseau ? `<button type="button" class="trp-btn" onclick='trpSetCode(${J(cid)},${J(ch)},"masque",${!x.masque});trpMajPanneau()'>${x.masque ? 'Rétablir ce réseau' : 'Supprimer ce réseau du site'}</button>` : ''}`) : ''}
    ${tag !== 'img' ? trpSection('typo', 'Typographie', `<div class="trp-grille2">${trpChamp('Police', trpPolices(st.police, `trpChargerPolice(this.value);trpSetCode(${R(cid)},${R(ch)},'style',this.value,'police')`))}
      ${trpChamp('Graisse', `<select onchange='trpSetCode(${J(cid)},${J(ch)},"style",this.value,"graisse")'>${TRP_GRAISSES.map(([v, l]) => `<option value="${v}" ${String(st.graisse || '') === v ? 'selected' : ''}>${l}</option>`).join('')}</select>`)}
      ${trpChamp('Taille (px)', `<input type="number" min="8" max="160" value="${trpE(trpNum(st.taillePolice))}" placeholder="${trpE(parseFloat(i.style && i.style.taillePolice) || '')}" oninput='trpSetCode(${J(cid)},${J(ch)},"style",this.value?this.value+"px":"","taillePolice")'>`)}
      ${trpChamp('Alignement', `<select onchange='trpSetCode(${J(cid)},${J(ch)},"style",this.value,"alignement")'>${[['', 'Celui du thème'], ['left', 'Gauche'], ['center', 'Centre'], ['right', 'Droite']].map(([v, l]) => `<option value="${v}" ${(st.alignement || '') === v ? 'selected' : ''}>${l}</option>`).join('')}</select>`)}</div>
      ${coul('couleur', 'Couleur du texte')}`) : ''}
    ${trpSection('style', 'Style', `${coul('fond', 'Couleur de fond')}${trpChamp('Arrondi (px)', `<input type="number" min="0" max="400" value="${trpE(trpNum(st.rayon))}" oninput='trpSetCode(${J(cid)},${J(ch)},"style",this.value?this.value+"px":"","rayon")'>`)}
      ${trpChamp('Opacité', `<input type="range" min="0.1" max="1" step="0.05" value="${trpE(st.opacite == null ? 1 : st.opacite)}" oninput='trpSetCode(${J(cid)},${J(ch)},"style",this.value==="1"?"":this.value,"opacite")'>`)}`)}
    ${trpSection('avance', 'Visibilité et réinitialisation', `<div class="trp-ligne"><button type="button" class="trp-btn" onclick='trpSetCode(${J(cid)},${J(ch)},"masque",${!x.masque});trpMajPanneau()'>${x.masque ? 'Rétablir l’élément' : 'Masquer cet élément'}</button>
      <button type="button" class="trp-btn" ${Object.keys(x).length ? '' : 'disabled'} onclick='trpModifier(S=>{delete ((S.code||{})[${J(cid)}]||{})[${J(ch)}];trpNettoyer(S.code||{})});trpRelayerCode();trpMajPanneau()'>Revenir au thème d’origine</button></div>
      <p class="trp-aide">Ce thème est un bloc de code : les réglages s’appliquent à tous les écrans.</p>`)}`;
}
/* Un élément « porte du texte » s'il en contient (ou en a reçu), ou si c'est une balise de texte. Une photo de fond
   ou un voile vides n'affichent ni « Texte » ni « image à la place du texte » (source de la confusion constatée). */
function trpATexte(i, x, texte) { return !!String(texte || '').trim() || x.texte != null || /^(p|h[1-6]|span|a|li|button|label|em|strong|small|b|i|blockquote|figcaption|td|th|dt|dd)$/.test(i.balise || ''); }
/* ---------- photo placée sous un calque décoratif (voile, dégradé) ----------
   Le clic sur une photo couverte par un voile transparent visait le voile : « image à la place du texte » y posait
   une petite image au lieu de changer la photo. Ici : la vraie photo est proposée, et une image posée par erreur dans
   le voile peut être transférée sur la photo ou retirée, en un clic, sans rien perdre. */
function trpPhotoCalqueActuelle(cid, d) { const xd = trpCode(cid, d.chemin), st = xd.style || {}; return d.img ? (xd.src || d.src) : (st.fondImage === 'aucune' ? '' : (st.fondImage || d.src)); }
function trpPoserPhoto(cid, d, u) { if (d.img) trpSetCode(cid, d.chemin, 'src', u); else trpSetCode(cid, d.chemin, 'style', u, 'fondImage'); }
function trpTransfererImage(cid, chCalque, dch, img, u) { trpPoserPhoto(cid, {chemin: dch, img}, u); trpSetCode(cid, chCalque, 'image', ''); trpMajPanneau(); }
function trpPanneauPhotoCalque(cid, ch, i, x) {
  const J = trpJ; let h = '';
  if (i.dessous) {
    const d = i.dessous, cur = trpPhotoCalqueActuelle(cid, d);
    h += trpSection('images', 'Photo de couverture', `${x.image ? `<div class="trp-info-plat"><strong>Votre image est posée dans le voile transparent au-dessus de la photo</strong> (elle apparaît en petit). Elle n’a pas remplacé la photo de couverture.<div class="trp-ligne" style="margin-top:8px;flex-wrap:wrap"><button type="button" class="trp-btn principal" onclick='trpTransfererImage(${J(cid)},${J(ch)},${J(d.chemin)},${J(!!d.img)},${J(x.image)})'>Utiliser cette image comme photo de couverture</button><button type="button" class="trp-btn" onclick='trpSetCode(${J(cid)},${J(ch)},"image","");trpMajPanneau()'>Retirer l’image du voile</button></div></div>` : ''}
      <div class="trp-image">${trpVignette(cur)}<div class="trp-ligne"><button type="button" class="trp-btn principal" onclick='trpMediatheque(u=>{trpPoserPhoto(${J(cid)},${J(d)},u);trpMajPanneau()})'>Remplacer la photo</button></div>
      <p class="trp-aide">Vous avez cliqué sur le voile qui assombrit la photo : c’est la photo dessous qui est modifiée.</p></div>`);
  }
  (i.dessus || []).forEach(c => { const xc = trpCode(cid, c); if (!xc.image) return;
    h += `<div class="trp-info-plat"><strong>Une image a été posée par erreur dans le voile au-dessus de cette photo</strong> (elle apparaît en petit).<div class="trp-ligne" style="margin-top:8px;flex-wrap:wrap"><button type="button" class="trp-btn principal" onclick='trpTransfererImage(${J(cid)},${J(c)},${J(i.chemin)},${J(i.balise === 'img')},${J(xc.image)})'>L’utiliser comme photo ici</button><button type="button" class="trp-btn" onclick='trpSetCode(${J(cid)},${J(c)},"image","");trpMajPanneau()'>La retirer</button></div></div>`; });
  return h;
}
/* ---------- couverture à plusieurs photos (diaporama d'un bloc de code) ----------
   Chaque emplacement est indépendant : remplacer, retirer, remettre, réordonner, ajouter. La liste enregistrée est
   l'ordre des photos conservées (o = emplacement d'origine du thème, -1 = photo ajoutée) ; le site s'y adapte. */
function trpDiaposListe(cid, c, orig) { const x = trpCode(cid, c); return Array.isArray(x.diapos) ? x.diapos.map(d => Object.assign({}, d)) : orig.map(d => ({o: d.o})); }
function trpDiapo(action, i, u) {
  const sel = trp.sel, dp = sel && sel.kind === 'code' && sel.info && sel.info.diaporama; if (!dp) return;
  const orig = dp.diapos || [], L = trpDiaposListe(sel.id, dp.c, orig);
  if (action === 'remplacer' && L[i] && u) L[i].src = u;
  else if (action === 'monter' && i > 0) [L[i - 1], L[i]] = [L[i], L[i - 1]];
  else if (action === 'descendre' && i < L.length - 1) [L[i + 1], L[i]] = [L[i], L[i + 1]];
  else if (action === 'retirer') L.splice(i, 1);
  else if (action === 'remettre' && !L.some(d => d.o === i)) L.push({o: i});
  else if (action === 'ajouter' && u && L.length < 12) L.push({o: -1, src: u});
  else if (action === 'origine') L.splice(0, L.length, ...orig.map(d => ({o: d.o})));
  else return;
  const ident = L.length === orig.length && L.every((d, k) => d.o === k && !d.src);
  trpSetCode(sel.id, dp.c, 'diapos', ident ? '' : L);
  trpMajPanneau();
}
function trpPanneauDiaporama(cid, dp) {
  const orig = dp.diapos || [], L = trpDiaposListe(cid, dp.c, orig), retirees = orig.filter(d => !L.some(x => x.o === d.o));
  const src = d => d.src || ((orig[d.o] || {}).src) || '', titre = d => d.o >= 0 ? ((orig[d.o] || {}).titre || '') : 'Photo ajoutée';
  const etat = L.length === 0 ? 'Aucune photo : la couverture affiche le fond du thème, sans image ni espace vide.' : L.length === 1 ? 'Une seule photo : couverture fixe, sans flèches ni défilement.' : `${L.length} photos : le diaporama défile entre ces ${L.length} photos.`;
  return trpSection('diapos', `Photos de couverture — ${orig.length} emplacement${orig.length > 1 ? 's' : ''} dans ce thème`, `
    <p class="trp-aide">Chaque photo se gère séparément. ${etat}</p>
    <ol class="trp-diapos" style="list-style:none;margin:8px 0;padding:0;display:grid;gap:8px">${L.map((d, k) => `<li class="trp-diapo" data-diapo="${k}" style="display:grid;grid-template-columns:64px 1fr;gap:10px;align-items:center;padding:8px;border:1px solid rgba(127,127,127,.25);border-radius:12px">
      <div style="width:64px;height:48px;border-radius:8px;overflow:hidden;background:#eee">${src(d) ? `<img src="${trpE(src(d))}" alt="" style="width:100%;height:100%;object-fit:cover">` : ''}</div>
      <div style="min-width:0"><strong style="font-size:12.5px">Photo ${k + 1}</strong>${titre(d) ? `<small style="display:block;color:#888;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${trpE(titre(d))}</small>` : ''}
        <div class="trp-ligne" style="margin-top:6px;flex-wrap:wrap;gap:4px">
          <button type="button" class="trp-btn principal" data-act="remplacer" onclick="trpMediatheque(u=>trpDiapo('remplacer',${k},u))">Remplacer</button>
          <button type="button" class="trp-btn" data-act="monter" ${k ? '' : 'disabled'} onclick="trpDiapo('monter',${k})" title="Monter">↑</button>
          <button type="button" class="trp-btn" data-act="descendre" ${k < L.length - 1 ? '' : 'disabled'} onclick="trpDiapo('descendre',${k})" title="Descendre">↓</button>
          <button type="button" class="trp-btn" data-act="retirer" onclick="trpDiapo('retirer',${k})">Supprimer</button></div></div></li>`).join('')}</ol>
    ${retirees.length ? `<p class="trp-aide" style="margin-top:6px">Photos retirées du thème :</p><div class="trp-ligne" style="flex-wrap:wrap;gap:6px">${retirees.map(d => `<button type="button" class="trp-btn" data-act="remettre" onclick="trpDiapo('remettre',${d.o})">↺ Remettre la photo ${d.o + 1}</button>`).join('')}</div>` : ''}
    <div class="trp-ligne" style="margin-top:8px;flex-wrap:wrap;gap:6px">${L.length < 12 ? `<button type="button" class="trp-btn" data-act="ajouter" onclick="trpMediatheque(u=>trpDiapo('ajouter',0,u))">+ Ajouter une photo</button>` : ''}
      <button type="button" class="trp-btn" ${Array.isArray(trpCode(cid, dp.c).diapos) ? '' : 'disabled'} onclick="trpDiapo('origine',0)">Revenir aux photos du thème</button></div>`);
}
function trpCodeLien(cid, ch, el) { const v = el.value.trim(); if (v && !TRB.valeurs.urlLien(v)) { el.classList.add('trp-invalide'); toast('Lien invalide.'); return; } el.classList.remove('trp-invalide'); trpSetCode(cid, ch, 'href', v); }

/* ---------- styles du site : couleurs, typographie par rôle, réseaux ---------- */
/* ---------- Contenu dynamique du site (clé « vivant ») : les VRAIS plats et catégories du restaurant ----------
   Plats mis en avant (accueil, spécialités), catégories de la carte (ordre, masquage), pages affichées, réservations.
   Les plats eux-mêmes (nom, prix, photo, disponibilité) se modifient dans « Menu » : ils ne sont jamais copiés ici. */
function trpViv() { return (trp.S && trp.S.vivant) || {}; }
function trpSetViv(fn, cle) { trpModifier(S => { const v = S.vivant = Object.assign({}, S.vivant || {}); fn(v); Object.keys(v).forEach(k => { if (v[k] == null || (Array.isArray(v[k]) && !v[k].length)) delete v[k]; }); if (!Object.keys(v).length) delete S.vivant; }, cle); trpMajPanneau(); }
function trpVivProduits() { return (typeof PRODUCTS !== 'undefined' ? PRODUCTS : []).filter(p => p && p.active); }
function trpVivCats() { const cs = typeof catsState !== 'undefined' ? catsState : {}; return Object.keys(cs).map(k => ({cle: k, libelle: cs[k]})); }
function trpVivOrdreCats() { const tous = trpVivCats().map(c => c.cle), o = (trpViv().categories || []).filter(k => tous.includes(k)); return o.concat(tous.filter(k => !o.includes(k))); }
function trpVivVedette(id, on) { trpSetViv(v => { const l = (v.vedettes || []).filter(x => x !== id); if (on) l.push(id); v.vedettes = l.slice(0, 24); }, 'viv:ved'); }
function trpVivDeplacerVedette(id, d) { trpSetViv(v => { const l = (v.vedettes || []).slice(), i = l.indexOf(id), j = i + d; if (i < 0 || j < 0 || j >= l.length) return; l.splice(i, 1); l.splice(j, 0, id); v.vedettes = l; }, 'viv:ordre'); }
function trpVivDeplacerCat(k, d) { trpSetViv(v => { const l = trpVivOrdreCats(), i = l.indexOf(k), j = i + d; if (i < 0 || j < 0 || j >= l.length) return; l.splice(i, 1); l.splice(j, 0, k); v.categories = l; }, 'viv:cats'); }
function trpVivMasquerCat(k, on) { trpSetViv(v => { const l = (v.categoriesMasquees || []).filter(x => x !== k); if (on) l.push(k); v.categoriesMasquees = l; }, 'viv:catm'); }
function trpVivPage(ch, visible) { trpSetViv(v => { const l = (v.pagesMasquees || []).filter(x => x !== ch); if (!visible) l.push(ch); v.pagesMasquees = l; }, 'viv:pages'); }
function trpPanneauContenu() {
  const v = trpViv(), prods = trpVivProduits(), ved = (v.vedettes || []).filter(id => prods.some(p => String(p.id) === String(id))), nomCat = {};
  trpVivCats().forEach(c => { nomCat[c.cle] = c.libelle; });
  const fcfa = n => (Number(n) || 0).toLocaleString('fr-FR').replace(/[\u202f\u00a0]/g, ' ') + ' FCFA';
  const vign = p => p.photo ? `<span class="trp-viv-ph" style="background-image:url('${trpE(String(p.photo).replace(/'/g, '%27'))}')"></span>` : `<span class="trp-viv-ph vide">${trpE(String(p.name || '?').slice(0, 1))}</span>`;
  const choisis = ved.map((id, i) => { const p = prods.find(x => String(x.id) === String(id)); return `<li class="trp-viv-l">${vign(p)}<span class="trp-viv-n"><b>${trpE(p.name)}</b><small>${trpE(nomCat[p.cat] || '')} · ${fcfa(p.price)}${p.available === false ? ' · indisponible' : ''}</small></span>
      <span class="trp-viv-a"><button type="button" class="trp-ico" title="Monter" aria-label="Monter ${trpE(p.name)}" ${i ? '' : 'disabled'} onclick='trpVivDeplacerVedette(${trpJ(String(id))},-1)'>↑</button><button type="button" class="trp-ico" title="Descendre" aria-label="Descendre ${trpE(p.name)}" ${i < ved.length - 1 ? '' : 'disabled'} onclick='trpVivDeplacerVedette(${trpJ(String(id))},1)'>↓</button><button type="button" class="trp-ico" title="Retirer" aria-label="Retirer ${trpE(p.name)}" onclick='trpVivVedette(${trpJ(String(id))},false)'>✕</button></span></li>`; }).join('');
  const q = String(trp.vivRecherche || '').toLowerCase();
  const autres = prods.filter(p => !ved.includes(String(p.id)) && !ved.includes(p.id) && (!q || String(p.name).toLowerCase().includes(q))).slice(0, 60)
    .map(p => `<li class="trp-viv-l">${vign(p)}<span class="trp-viv-n"><b>${trpE(p.name)}</b><small>${trpE(nomCat[p.cat] || '')} · ${fcfa(p.price)}</small></span><span class="trp-viv-a"><button type="button" class="trp-btn" onclick='trpVivVedette(${trpJ(String(p.id))},true)'>Ajouter</button></span></li>`).join('');
  const ved_html = prods.length ? `<p class="trp-aide">Plats affichés sur l’accueil et la page « Spécialités », dans cet ordre. Sans choix, le site montre automatiquement vos plats avec photo.</p>
    <ol class="trp-viv">${choisis || '<li class="trp-aide">Aucun plat choisi : sélection automatique.</li>'}</ol>
    ${trpChamp('Nombre de plats sur l’accueil', `<select onchange="trpSetViv(v=>{v.nbAccueil=this.value?Number(this.value):null},'viv:nb')"><option value="">Comme le thème</option>${[2, 3, 4, 6, 8].map(n => `<option value="${n}" ${Number(v.nbAccueil) === n ? 'selected' : ''}>${n}</option>`).join('')}</select>`)}
    <details class="trp-acc" data-viv-ajout ${trp.ouvertes.vivAjout ? 'open' : ''} ontoggle="trp.ouvertes.vivAjout=this.open"><summary>Ajouter des plats (${prods.length - ved.length})</summary><div class="trp-acc-c"><input class="trp-viv-q" type="search" placeholder="Rechercher un plat…" value="${trpE(trp.vivRecherche || '')}" oninput="trp.vivRecherche=this.value;clearTimeout(trp.vivT);trp.vivT=setTimeout(()=>{trpMajPanneau();const x=document.querySelector('.trp-viv-q');if(x){x.focus();x.setSelectionRange(x.value.length,x.value.length)}},250)"><ul class="trp-viv">${autres || '<li class="trp-aide">Aucun autre plat.</li>'}</ul></div></details>`
    : '<p class="trp-aide">Votre menu est vide : ajoutez vos plats dans « Menu ». Les sections de plats restent masquées sur votre site tant qu’il n’y a rien à montrer.</p>';
  const ordre = trpVivOrdreCats(), masq = v.categoriesMasquees || [];
  const cats_html = ordre.length ? `<p class="trp-aide">Ordre des catégories sur la page « La carte » et dans ses filtres. Une catégorie masquée disparaît du site (ses plats aussi).</p><ul class="trp-viv">${ordre.map((k, i) => `<li class="trp-viv-l ${masq.includes(k) ? 'masque' : ''}"><span class="trp-viv-n"><b>${trpE(nomCat[k] || k)}</b><small>${prods.filter(p => p.cat === k).length} plat(s)</small></span>
      <span class="trp-viv-a"><button type="button" class="trp-ico" aria-label="Monter" ${i ? '' : 'disabled'} onclick='trpVivDeplacerCat(${trpJ(k)},-1)'>↑</button><button type="button" class="trp-ico" aria-label="Descendre" ${i < ordre.length - 1 ? '' : 'disabled'} onclick='trpVivDeplacerCat(${trpJ(k)},1)'>↓</button>
      <label class="trp-viv-sw"><input type="checkbox" ${masq.includes(k) ? '' : 'checked'} onchange='trpVivMasquerCat(${trpJ(k)},!this.checked)'> Visible</label></span></li>`).join('')}</ul>` : '<p class="trp-aide">Aucune catégorie.</p>';
  const pm = v.pagesMasquees || [], resa = window.__trResaConfig;
  const pages_html = trp.pages.length > 1 ? `<p class="trp-aide">Une page masquée disparaît du menu et de tous les boutons qui y mènent.</p><ul class="trp-viv">${trp.pages.filter(p => p.chemin).map(p => { const r = /^r[ée]serv/.test(p.chemin);
      return `<li class="trp-viv-l ${pm.includes(p.chemin) ? 'masque' : ''}"><span class="trp-viv-n"><b>${trpE(p.nom)}</b>${r ? `<small>${resa && resa.actif ? 'Réservations en ligne activées' : 'Masquée tant que les réservations en ligne sont désactivées'}</small>` : ''}</span><span class="trp-viv-a"><label class="trp-viv-sw"><input type="checkbox" ${pm.includes(p.chemin) ? '' : 'checked'} onchange='trpVivPage(${trpJ(p.chemin)},this.checked)'> Visible</label></span></li>`; }).join('')}</ul>` : '';
  const resa_html = `<p class="trp-aide">${resa && resa.actif ? '✓ Vos clients peuvent réserver une table depuis votre site.' : 'Les réservations en ligne sont désactivées : le bouton « Réserver » et la page Réservation sont masqués sur votre site.'}</p><button type="button" class="trp-btn" onclick="trResaOuvrirReglages && trResaOuvrirReglages()">Régler les réservations</button>`;
  return trpSection('vedettes', 'Plats mis en avant', ved_html) + trpSection('cats', 'Catégories de la carte', cats_html) + trpSection('pages', 'Pages du site', pages_html) + trpSection('resa', 'Réservations de table', resa_html);
}
function trpPanneauSite() {
  const tok = (trp.def.tokens) || {}, S = trp.S, ini = (trp.L && trp.L.personnalisation_initiale) || {};
  const vTok = k => ((S.tokens || {})[k] != null ? S.tokens[k] : (ini[k] != null ? ini[k] : tok[k]));
  const setTok = (k, val) => `trpModifier(S=>{S.tokens=S.tokens||{};if(${val}===''||${val}==null)delete S.tokens['${k}'];else S.tokens['${k}']=${val};trpNettoyer(S)},'t:${k}')`;
  const couleurs = Object.keys(TRP_COULEURS).filter(k => tok[k] != null || ini[k] != null || ['primary', 'secondary'].includes(k));
  const roles = Object.entries(TRP_ROLES).map(([k, l]) => { const r = ((S.typo || {})[k]) || {}, set = (p, v) => `trpModifier(S=>{S.typo=S.typo||{};S.typo['${k}']=S.typo['${k}']||{};if(${v}==='')delete S.typo['${k}']['${p}'];else S.typo['${k}']['${p}']=${v};trpNettoyer(S)},'ty:${k}:${p}')`;
    return `<details class="trp-acc"><summary>${l}${r.police ? ` · <em>${trpE(r.police)}</em>` : ''}</summary><div class="trp-acc-c"><div class="trp-grille2">
      ${trpChamp('Police', trpPolices(r.police, `trpChargerPolice(this.value);${set('police', 'this.value')}`))}${trpChamp('Graisse', `<select onchange="${trpE(set('graisse', 'this.value'))}">${TRP_GRAISSES.map(([v, x]) => `<option value="${v}" ${String(r.graisse || '') === v ? 'selected' : ''}>${x}</option>`).join('')}</select>`)}
      ${trpChamp('Taille (px)', `<input type="number" min="8" max="160" value="${trpE(trpNum(r.taillePolice))}" oninput="${trpE(set('taillePolice', "(this.value?this.value+'px':'')"))}">`)}
      ${trpChamp('Espacement des lettres (px)', `<input type="number" min="-5" max="30" step="0.5" value="${trpE(trpNum(r.espacementLettres))}" oninput="${trpE(set('espacementLettres', "(this.value?this.value+'px':'')"))}">`)}</div>
      ${trpChamp('Couleur', trpCouleur(r.couleur, set('couleur', 'VAL')))}</div></details>`; }).join('');
  return `${trpSection('couleurs', 'Couleurs du site', couleurs.map(k => trpChamp(TRP_COULEURS[k], trpCouleur(vTok(k), setTok(k, 'VAL')))).join(''))}
    ${trpSection('polices', 'Polices', `${trpChamp('Police des titres', trpPolices(vTok('fontHeading'), `trpChargerPolice(this.value);${setTok('fontHeading', 'this.value')}`))}${trpChamp('Police du texte', trpPolices(vTok('fontBody'), `trpChargerPolice(this.value);${setTok('fontBody', 'this.value')}`))}
      <p class="trp-aide">Réglages plus précis par type de texte :</p>${roles}`)}
    ${trpSection('reseaux', 'Réseaux sociaux', trpGestionReseaux())}`;
}
function trpChargerPolice(p) { try { if (p && typeof trThemeChargerPolices === 'function') trThemeChargerPolices([p]); } catch (e) {} }

/* ---------- versions ---------- */
function trpPanneauVersions() {
  const L = trp.L || {}, v = L.versions || [];
  return `<div class="trp-infos"><p><strong>Brouillon :</strong> ${trp.modifie ? 'modifications non publiées' : 'identique à la version publiée'}${trp.majLe ? ` · enregistré le ${trpE(new Date(trp.majLe).toLocaleString('fr-FR'))}` : ''}</p>
    <p><strong>Version publique :</strong> ${trp.publieLe ? `publiée le ${trpE(new Date(trp.publieLe).toLocaleString('fr-FR'))}` : 'thème d’origine (aucune personnalisation publiée)'}</p></div>
    ${trp.modifie ? `<button type="button" class="trp-btn" onclick="trpAbandonner()">Abandonner les modifications non publiées…</button>` : ''}
    <h4 class="trp-h4">Versions publiées</h4><ul class="trp-versions">${v.map(x => `<li><span>${trpE(new Date(x.cree_le).toLocaleString('fr-FR'))}</span><button type="button" class="trp-btn" onclick="trpRestaurer(${Number(x.id)})">Restaurer dans le brouillon</button></li>`).join('') || '<li class="trp-aide">Aucune publication pour l’instant.</li>'}</ul>
    <p class="trp-aide">Restaurer place la version dans votre brouillon : vérifiez-la, puis publiez-la.</p>`;
}
async function trpRestaurer(id) {
  if (!confirm('Remplacer votre brouillon actuel par cette version publiée ? (Votre site public ne change pas tant que vous ne publiez pas.)')) return;
  await trpSauverMaintenant();
  try { const r = await trpRpc('tr_theme_perso_restaurer', {p_restaurant: RESTAURANT.id, p_theme: trp.theme, p_version: id}); trp.hist.push(JSON.stringify(trp.S)); trp.S = trpClone(r.brouillon); trp.majLe = r.brouillon_maj_le; trp.modifie = true; trpEnvoyer(true); trpRelayerCode(); trp.etat = 'Version restaurée dans le brouillon'; trpMajBarre(); trpMajPanneau(); }
  catch (e) { toast(e.message); }
}
async function trpAbandonner(puisFermer) {
  if (!confirm('Abandonner toutes les modifications non publiées ? Votre brouillon reviendra à la version actuellement en ligne. Cette action est définitive.')) return false;
  clearTimeout(trp.sauverT); trp.sauverT = 0;
  try { const r = await trpRpc('tr_theme_perso_abandonner', {p_restaurant: RESTAURANT.id, p_theme: trp.theme}); trp.S = trpClone(r.brouillon); trp.majLe = r.brouillon_maj_le; trp.modifie = false; trp.hist = []; trp.futur = []; trp.etat = 'Modifications abandonnées';
    if (puisFermer) { trpFermer(true); return true; } trpEnvoyer(true); trpRelayerCode(); trpMajBarre(); trpMajPanneau(); return true; }
  catch (e) { toast(e.message); return false; }
}

/* ---------- publication ---------- */
function trpVerifier() {
  const err = [], S = trp.S;
  Object.entries(S.noeuds || {}).forEach(([id, o]) => {
    const n = trpNoeud(id), w = n && TRB.widgets[n.type], lib = (w && w.libelle) || 'Élément';
    Object.entries(o.props || {}).forEach(([k, v]) => { const c = ((w && w.champs) || []).find(x => x.cle === k);
      if (c && c.type === 'image' && v && !TRB.valeurs.urlImg(v)) err.push(`${lib} : image invalide`);
      if (c && c.type === 'lien' && v && !TRB.valeurs.urlLien(v)) err.push(`${lib} : lien invalide (${v})`); });
    if (n && n.type === 'bouton' && ['lien', 'ancre'].includes(trpVProp(id, 'action')) && !TRB.valeurs.urlLien(trpVProp(id, 'cible') || '')) err.push(`Bouton « ${trpVProp(id, 'texte') || ''} » : destination manquante ou invalide`);
  });
  if (S.logo && S.logo.src && !TRB.valeurs.urlImg(S.logo.src)) err.push('Logo : image invalide');
  (Array.isArray(S.reseaux) ? S.reseaux : []).forEach(r => { if (!TRB.urlReseau(r.reseau, r.url)) err.push(`Réseau ${((TRB.reseaux || {})[r.reseau] || [r.reseau])[0]} : adresse invalide`); });
  Object.values(S.code || {}).forEach(c => Object.values(c).forEach(x => { if (x.image && !TRB.valeurs.urlImg(x.image)) err.push('Image invalide'); if (x.href && !TRB.valeurs.urlLien(x.href)) err.push('Lien invalide : ' + x.href); if (x.src && !TRB.valeurs.urlImg(x.src)) err.push('Image invalide'); (Array.isArray(x.diapos) ? x.diapos : []).forEach(d => { if (d.src && !TRB.valeurs.urlImg(d.src)) err.push('Photo de couverture invalide'); }); }));
  return err;
}
function trpResume() {
  const S = trp.S, n = Object.keys(S.noeuds || {}).length + Object.values(S.code || {}).reduce((a, c) => a + Object.keys(c).length, 0);
  return [n ? `${n} élément(s) personnalisé(s)` : '', S.tokens && Object.keys(S.tokens).length ? 'couleurs ou polices du site' : '', S.logo && S.logo.src ? 'nouveau logo' : '', S.typo && Object.keys(S.typo).length ? 'typographie par type de texte' : '', Array.isArray(S.reseaux) ? `${S.reseaux.length} réseau(x) social(aux)` : ''].filter(Boolean);
}
async function trpPublier(puisFermer) {
  await trpSauverMaintenant();
  if (trp.erreur) { toast('Le brouillon n’est pas enregistré : ' + trp.erreur.message); return; }
  const err = trpVerifier();
  if (err.length) { trpModale(`<h3>À corriger avant de publier</h3><ul class="trp-erreurs">${err.slice(0, 12).map(e => `<li>${trpE(e)}</li>`).join('')}</ul><div class="trp-ligne fin"><button type="button" class="trp-btn principal" onclick="trpFermerModale()">Corriger</button></div>`); return; }
  const r = trpResume();
  trpModale(`<h3>Publier votre site ?</h3><p>Les visiteurs de <strong>${trpE(RESTAURANT.name || 'votre site')}</strong> verront immédiatement cette version. Seul votre restaurant est concerné.</p>
    ${r.length ? `<ul>${r.map(x => `<li>${trpE(x)}</li>`).join('')}</ul>` : '<p class="trp-aide">Aucune personnalisation : votre site affichera le thème d’origine.</p>'}
    <p class="trp-aide">La version actuellement en ligne est conservée dans l’historique et peut être restaurée.</p>
    <div class="trp-ligne fin"><button type="button" class="trp-btn" onclick="trpFermerModale()">Annuler</button><button type="button" class="trp-btn principal" id="trpPublierOk" onclick="trpPublierConfirmer(${!!puisFermer})">Publier maintenant</button></div>`);
}
async function trpPublierConfirmer(puisFermer) {
  const b = document.getElementById('trpPublierOk'); if (b) { b.disabled = true; b.textContent = 'Publication…'; }
  try {
    const r = await trpRpc('tr_theme_perso_publier', {p_restaurant: RESTAURANT.id, p_theme: trp.theme, p_maj_le_lu: trp.majLe || null});
    trp.majLe = r.brouillon_maj_le; trp.publieLe = r.publie_le;
    // Vérification : le site public lit-il réellement la version que vous venez de publier ?
    const v = await trpVerifierPublication();
    if (!v.ok) { trpFermerModale(); trp.etat = 'Publication non confirmée : ' + v.message; trpMajBarre(); trpModale(`<h3>La publication n’a pas pu être confirmée</h3><p>${trpE(v.message)}</p><p class="trp-aide">Vos modifications restent enregistrées en brouillon. Réessayez dans un instant ; si le problème persiste, contactez TerangaResto.</p><div class="trp-ligne fin"><button type="button" class="trp-btn principal" onclick="trpFermerModale()">Compris</button></div>`); return; }
    trp.modifie = false; trp.etat = 'Publié et vérifié à ' + new Date().toLocaleTimeString('fr-FR', {hour: '2-digit', minute: '2-digit'}) + ' : votre site est en ligne';
    if (typeof trThemeAnnoncerPublication === 'function') trThemeAnnoncerPublication(RESTAURANT.id);
    trpFermerModale();
    trpModale(`<h3>Votre site est en ligne ✓</h3><p>La nouvelle version est publiée et le site public la lit bien. Vos clients la voient dès maintenant.</p><div class="trp-ligne fin"><button type="button" class="trp-btn" onclick="trpFermerModale()${puisFermer ? ';trpFermer(true)' : ''}">${puisFermer ? 'Retour à mon espace' : 'Continuer à modifier'}</button><button type="button" class="trp-btn principal" onclick="trpVoirSitePublie()${puisFermer ? ';trpFermerModale();trpFermer(true)' : ''}">Voir le site publié ↗</button></div>`);
    toast('Publié et vérifié : votre site est en ligne.');
    trpMajBarre(); trpMajPanneau();
  } catch (e) { trpFermerModale(); if (e.code === '40001') trpModaleConflit(e.message); else toast('Publication impossible : ' + e.message); }
}

/* Comparaison stable (ordre des clés indifférent) : la base renvoie le JSON avec un ordre de clés différent. */
function trpStable(o) { if (Array.isArray(o)) return '[' + o.map(trpStable).join(',') + ']'; if (o && typeof o === 'object') return '{' + Object.keys(o).sort().map(k => JSON.stringify(k) + ':' + trpStable(o[k])).join(',') + '}'; return JSON.stringify(o === undefined ? null : o); }
function trpPropre(o) { return JSON.parse(JSON.stringify(trpNettoyer(trpClone(o || {})))); }
/* Publication vérifiée : relit (1) ce qui est enregistré et publié pour ce restaurant, (2) ce que le site public lit
   réellement (tr_theme_perso_public, la fonction utilisée par le site) et compare avec l'éditeur. */
async function trpVerifierPublication() {
  try {
    const [L, pub] = await Promise.all([trpRpc('tr_theme_perso_lire', {p_restaurant: RESTAURANT.id}), trpRpc('tr_theme_perso_public', {p_restaurant: RESTAURANT.id})]);
    trp.L = L;
    if (!L || L.theme_id !== trp.theme) return {ok: false, message: 'Le thème de votre site a changé pendant la modification. Rouvrez l’éditeur.'};
    if (trpStable(trpPropre(L.publie)) !== trpStable(trpPropre(trp.S))) return {ok: false, message: 'La version publiée ne correspond pas à celle de l’éditeur.'};
    if (!pub || pub.theme_id !== trp.theme || trpStable(trpPropre(pub.surcharges)) !== trpStable(trpPropre(trp.S))) return {ok: false, message: 'Le site public ne lit pas encore cette version.'};
    return {ok: true};
  } catch (e) { return {ok: false, message: e.message || 'Vérification impossible (connexion).'}; }
}
/* « Enregistrer » : brouillon envoyé PUIS relu sur le serveur ; jamais de confirmation sans relecture conforme. */
async function trpEnregistrer() {
  await trpSauverMaintenant();
  if (trp.erreur) { toast('Brouillon NON enregistré : ' + trp.erreur.message, true); return false; }
  try {
    const L = await trpRpc('tr_theme_perso_lire', {p_restaurant: RESTAURANT.id});
    if (!L || L.theme_id !== trp.theme || trpStable(trpPropre(L.brouillon)) !== trpStable(trpPropre(trp.S))) throw new Error('le serveur ne renvoie pas la version de l’éditeur');
    trp.L = L; trp.modifie = !!L.modifie;
    trp.etat = `Brouillon enregistré et vérifié à ${new Date().toLocaleTimeString('fr-FR', {hour: '2-digit', minute: '2-digit'})}` + (trp.modifie ? ' — non visible par vos clients tant que vous ne publiez pas' : '');
    trpMajBarre(); toast(trp.modifie ? 'Brouillon enregistré. Cliquez sur « Enregistrer et publier » pour le mettre en ligne.' : 'Enregistré : identique à la version en ligne.');
    return true;
  } catch (e) { trp.etat = 'Enregistrement non confirmé : ' + e.message; trpMajBarre(); toast('Enregistrement non confirmé : ' + e.message, true); return false; }
}
function trpVoirSitePublie() { const u = '/?resto=' + encodeURIComponent(RESTAURANT.slug || ''); const w = window.open(u, '_blank', 'noopener'); if (!w) location.href = u; }

/* ---------- quitter ---------- */
async function trpQuitter() {
  await trpSauverMaintenant();
  if (!trp.modifie) { trpFermer(true); return; }
  trpModale(`<h3>Vous avez des modifications non publiées.</h3><p class="trp-aide">Elles sont enregistrées en brouillon et ne sont pas encore visibles par vos clients.</p>
    <div class="trp-choix"><button type="button" class="trp-btn" onclick="trpFermerModale()">Continuer à modifier</button>
    <button type="button" class="trp-btn" onclick="trpFermerModale();trpFermer()">Enregistrer comme brouillon et quitter</button>
    <button type="button" class="trp-btn principal" onclick="trpFermerModale();trpPublier(true)">Publier les modifications et quitter</button>
    <button type="button" class="trp-btn danger" onclick="trpFermerModale();trpAbandonner(true)">Abandonner les modifications…</button></div>`);
}
function trpModaleConflit(msg) {
  trp.etat = 'Conflit : brouillon modifié ailleurs'; trpMajBarre();
  trpModale(`<h3>Brouillon modifié ailleurs</h3><p>${trpE(msg)}</p><p class="trp-aide">Pour ne rien écraser, l’enregistrement automatique est suspendu. Rechargez pour reprendre la dernière version enregistrée.</p>
    <div class="trp-ligne fin"><button type="button" class="trp-btn" onclick="trpFermerModale()">Plus tard</button><button type="button" class="trp-btn principal" onclick="trpFermer(true);setTimeout(trpOuvrir,50)">Recharger</button></div>`);
}
function trpModale(html, large) { const m = document.getElementById('trpModale'); if (!m) return; m.innerHTML = `<div class="trp-voile" onclick="if(event.target===this)trpFermerModale()"><div class="trp-boite ${large ? 'large' : ''}" role="dialog" aria-modal="true">${html}</div></div>`; const f = m.querySelector('button,input'); if (f) f.focus(); }
function trpFermerModale() { const m = document.getElementById('trpModale'); if (m) m.innerHTML = ''; }

/* ---------- styles de l'éditeur ---------- */
function trpStyles() {
  if (document.getElementById('trpStyles')) return;
  const s = document.createElement('style'); s.id = 'trpStyles';
  s.textContent = `.trp-info-plat{margin:8px 0 12px;padding:10px 12px;border-radius:10px;background:#eef6ff;color:#1e3a5f;font-size:12.5px;line-height:1.5}.trp-retour{font-weight:700;white-space:nowrap}.trp-pastille.erreur{background:#fde8e8;color:#9b1c1c}
.trp-viv{list-style:none;margin:6px 0 10px;padding:0;display:grid;gap:6px}.trp-viv-l{display:flex;align-items:center;gap:8px;padding:6px;border:1px solid rgba(127,127,127,.22);border-radius:10px;background:rgba(127,127,127,.04)}.trp-viv-l.masque{opacity:.55}.trp-viv-ph{flex:0 0 34px;height:34px;border-radius:8px;background:#ddd center/cover;display:flex;align-items:center;justify-content:center;font-weight:700;color:#666}.trp-viv-n{flex:1;min-width:0;display:flex;flex-direction:column}.trp-viv-n b{font-size:13px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.trp-viv-n small{font-size:11px;opacity:.7}.trp-viv-a{display:flex;gap:2px;align-items:center}.trp-viv-a .trp-ico{width:28px;height:28px}.trp-viv-sw{font-size:12px;display:flex;gap:4px;align-items:center;white-space:nowrap}.trp-viv-q{width:100%;box-sizing:border-box;padding:8px 10px;border:1px solid rgba(127,127,127,.35);border-radius:8px;margin-bottom:6px}

  body.trp-ouvert{overflow:hidden}
  #trpEditeur{position:fixed;inset:0;z-index:9000;background:#eef0f3;display:flex;flex-direction:column;font:14px/1.45 system-ui,-apple-system,Segoe UI,Roboto,sans-serif;color:#1d2230}
  #trpEditeur *{box-sizing:border-box}
  .trp-charge{margin:auto;text-align:center;display:grid;gap:12px;justify-items:center;padding:24px}
  .trp-barre{height:58px;flex:none;display:grid;grid-template-columns:minmax(0,1fr) auto minmax(0,1fr);align-items:center;gap:10px;padding:0 12px;background:#fff;border-bottom:1px solid #dfe3ea}
  .trp-g,.trp-c,.trp-d{display:flex;align-items:center;gap:6px;min-width:0}.trp-d{justify-content:flex-end}
  .trp-titre{display:flex;flex-direction:column;min-width:0}.trp-titre strong{white-space:nowrap;overflow:hidden;text-overflow:ellipsis;font-size:14px}
  .trp-pastille{font-size:11px;font-weight:700;color:#5b6475}.trp-pastille.brouillon{color:#b45309}.trp-pastille.publie{color:#15803d}
  .trp-ico{width:36px;height:36px;border:1px solid transparent;background:transparent;border-radius:9px;display:inline-flex;align-items:center;justify-content:center;cursor:pointer;color:#3b4252;font-size:17px}
  .trp-ico:hover{background:#f1f3f7}.trp-ico.actif{background:#1d2230;color:#fff}.trp-ico:disabled{opacity:.35;cursor:default}
  .trp-ico:focus-visible,.trp-btn:focus-visible{outline:2px solid #2563eb;outline-offset:2px}
  .trp-appareils{display:flex;background:#f1f3f7;border-radius:11px;padding:2px;margin:0 4px}
  .trp-page select{border:1px solid #dfe3ea;border-radius:9px;padding:7px 9px;font:inherit;max-width:180px}
  .trp-etat{font-size:12px;color:#5b6475;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:260px}
  .trp-btn{border:1px solid #d5dae3;background:#fff;color:#1d2230;border-radius:9px;padding:8px 13px;font:inherit;font-weight:600;cursor:pointer;white-space:nowrap}
  .trp-btn:hover{background:#f6f7f9}.trp-btn.principal{background:#1d2230;border-color:#1d2230;color:#fff}.trp-btn.principal:hover{background:#000}
  .trp-btn.danger{color:#b42318;border-color:#f3c3bf}.trp-btn:disabled{opacity:.45;cursor:default}
  .trp-corps{flex:1;display:grid;grid-template-columns:380px minmax(0,1fr);min-height:0}
  .trp-corps.apercu-seul{grid-template-columns:0 minmax(0,1fr)}.trp-corps.apercu-seul .trp-panneau{display:none}
  .trp-panneau{background:#fff;border-right:1px solid #dfe3ea;overflow:auto;min-width:0}
  .trp-onglets{display:flex;position:sticky;top:0;background:#fff;z-index:2;border-bottom:1px solid #e7eaf0}
  .trp-onglets button{flex:1;border:0;background:none;padding:12px 6px;font:inherit;font-weight:600;font-size:13px;color:#6b7385;cursor:pointer;border-bottom:2px solid transparent}
  .trp-onglets button.actif{color:#1d2230;border-bottom-color:#1d2230}
  .trp-p-corps{padding:12px 14px 40px;display:grid;gap:10px}
  .trp-sel-tete{display:flex;justify-content:space-between;align-items:center;gap:8px;padding:10px 12px;background:#f6f7f9;border-radius:12px}
  .trp-sel-tete small{display:block;font-size:11px;color:#6b7385}.trp-sel-tete strong{font-size:15px}
  .trp-dev{display:inline-flex;align-items:center;gap:5px;font-size:12px;color:#5b6475}
  .trp-acc{border:1px solid #e7eaf0;border-radius:12px;background:#fff}
  .trp-acc>summary{list-style:none;cursor:pointer;padding:11px 12px;font-weight:700;font-size:13.5px;display:flex;justify-content:space-between}
  .trp-acc>summary::after{content:'▾';color:#8a92a3}.trp-acc[open]>summary::after{content:'▴'}.trp-acc>summary::-webkit-details-marker{display:none}
  .trp-acc-c{padding:2px 12px 12px;display:grid;gap:10px}
  .trp-champ{display:grid;gap:4px;min-width:0}.trp-champ>span{font-size:12px;font-weight:600;color:#4a5263}.trp-champ small,.trp-aide{font-size:11.5px;color:#6b7385;margin:0}
  .trp-champ input,.trp-champ select,.trp-champ textarea,.trp-reseaux input{width:100%;min-width:0;border:1px solid #d5dae3;border-radius:9px;padding:8px 9px;font:inherit;background:#fff;color:inherit}
  .trp-champ textarea{resize:vertical}.trp-champ input[type=range]{padding:0}
  .trp-invalide{border-color:#d92d20!important;background:#fff6f5!important}
  .trp-grille2{display:grid;grid-template-columns:1fr 1fr;gap:8px}.trp-grille4{display:grid;grid-template-columns:1fr 1fr;gap:8px}
  .trp-px{display:flex;align-items:center;gap:4px}.trp-px em{font-style:normal;font-size:11px;color:#8a92a3}
  .trp-couleur{display:flex;gap:6px;align-items:center}.trp-couleur input[type=color]{width:40px;height:36px;padding:2px;flex:none}
  .trp-mini{border:1px solid #d5dae3;background:#fff;border-radius:7px;min-width:30px;height:30px;cursor:pointer;flex:none}
  .trp-segment{display:flex;border:1px solid #d5dae3;border-radius:9px;overflow:hidden}.trp-segment button{flex:1;border:0;background:#fff;padding:7px 4px;font:inherit;font-size:12px;cursor:pointer}.trp-segment button.actif{background:#1d2230;color:#fff}
  .trp-case{display:flex;align-items:center;gap:7px;font-size:13px}
  .trp-ligne{display:flex;flex-wrap:wrap;gap:8px;align-items:center}.trp-ligne.fin{justify-content:flex-end;margin-top:6px}
  .trp-apercu-ko{display:grid;gap:8px;padding:12px;border:1px solid #f2c4bd;background:#fdf0ee;color:#7f1d1d;border-radius:10px;font-size:12.5px;line-height:1.45;list-style:none}.trp-apercu-ko .trp-btn{justify-self:start}.trp-image{display:grid;gap:8px}.trp-lib{font-size:12px;font-weight:600;color:#4a5263}
  .trp-vign{position:relative;height:130px;border-radius:10px;background:#f1f3f7;border:1px solid #e7eaf0;overflow:hidden}.trp-vign img{width:100%;height:100%;object-fit:cover;display:block}.trp-vign.charge{background:linear-gradient(90deg,#f1f3f7 0,#e6e9ef 50%,#f1f3f7 100%) 0 0/200% 100%;animation:trpVg 1.2s linear infinite}.trp-vign.charge img{opacity:0}@keyframes trpVg{to{background-position:-200% 0}}.trp-vign-ko{display:none}.trp-vign.ko img{display:none}.trp-vign.ko{background:#fdf0ee;border-color:#f2c4bd}.trp-vign.ko .trp-vign-ko{display:flex;position:absolute;inset:0;align-items:center;justify-content:center;text-align:center;padding:10px;color:#8a2a1f;font-size:11.5px;line-height:1.4}.trp-vign.vide{display:flex;align-items:center;justify-content:center;color:#8a92a3;font-size:12px}
  .trp-arbre,.trp-arbre ul{list-style:none;margin:0;padding:0}.trp-arbre-l{width:100%;display:flex;justify-content:space-between;gap:8px;border:0;background:none;text-align:left;padding:7px 8px;border-radius:7px;cursor:pointer;font:inherit;font-size:13px}
  .trp-arbre-l:hover{background:#f1f3f7}.trp-arbre-l small{color:#8a92a3;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;max-width:55%}
  .trp-lien{border:0;background:none;color:#2563eb;cursor:pointer;font:inherit;font-size:12px;padding:4px 0}
  .trp-reseaux{list-style:none;margin:0;padding:0;display:grid;gap:8px}.trp-reseaux li{display:grid;grid-template-columns:38px minmax(0,1fr) auto;gap:8px;align-items:center}
  .trp-reseaux strong{font-size:12.5px}.trp-r-ico{width:38px;height:38px;border-radius:10px;background:#f1f3f7;display:flex;align-items:center;justify-content:center;font-size:17px}
  .trp-scene{position:relative;overflow:hidden;background:#e7e9ee}
  .trp-cadre{position:absolute;top:16px;transform-origin:top left;background:#fff;border-radius:10px;box-shadow:0 10px 40px rgba(15,23,42,.18);overflow:hidden;transition:width .25s}
  .trp-cadre iframe{width:100%;height:100%;border:0;display:block}
  .trp-voile{position:fixed;inset:0;background:rgba(15,23,42,.45);display:flex;align-items:center;justify-content:center;padding:16px;z-index:9100}
  .trp-boite{background:#fff;border-radius:16px;padding:20px;width:min(480px,100%);max-height:88vh;overflow:auto;display:grid;gap:12px;box-shadow:0 30px 80px rgba(0,0,0,.3)}.trp-boite.large{width:min(760px,100%)}
  .trp-boite h3{margin:0;font-size:18px}.trp-boite p{margin:0}
  .trp-choix{display:grid;gap:8px}
  .trp-galerie{display:grid;grid-template-columns:repeat(auto-fill,minmax(120px,1fr));gap:8px}.trp-galerie button{border:2px solid transparent;padding:0;border-radius:12px;background:none;cursor:pointer}.trp-galerie button:hover{border-color:#2563eb}.trp-galerie .trp-vign{height:100px}
  .trp-icones{display:grid;grid-template-columns:repeat(auto-fill,minmax(96px,1fr));gap:8px}.trp-icones button{display:grid;justify-items:center;gap:6px;padding:12px 6px;border:1px solid #e7eaf0;border-radius:12px;background:#fff;cursor:pointer;font:inherit;font-size:12px}
  .trp-icones button i{font-size:22px}.trp-icones button.actif{border-color:#1d2230;box-shadow:0 0 0 2px #1d2230 inset}
  .trp-erreurs{margin:0;padding-left:18px;color:#b42318}.trp-infos{background:#f6f7f9;border-radius:12px;padding:10px 12px;display:grid;gap:4px;font-size:13px}
  .trp-versions{list-style:none;margin:0;padding:0;display:grid;gap:6px}.trp-versions li{display:flex;justify-content:space-between;gap:8px;align-items:center;font-size:13px}.trp-h4{margin:6px 0 0}
  .sr{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0)}
  @media (max-width:900px){.trp-barre{grid-template-columns:auto 1fr;height:auto;padding:8px;row-gap:6px}.trp-c{grid-column:1/-1;order:3;justify-content:center;flex-wrap:wrap}.trp-etat{display:none}
    .trp-corps{grid-template-columns:1fr;grid-template-rows:minmax(0,1fr) 46vh}.trp-panneau{order:2;border-right:0;border-top:1px solid #dfe3ea}.trp-scene{order:1}
    .trp-corps.apercu-seul{grid-template-rows:1fr 0}}`;
  document.head.appendChild(s);
}
