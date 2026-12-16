/* TerangaResto — STUDIO DE CRÉATION : constructeur visuel (administration privée uniquement).
   Chargé avec le niveau « admin ». L'état du thème vit dans trLab.studio.def (schéma 2) ; le canevas
   (cadre de prévisualisation, admin/25) ne fait que signaler les intentions. Chaque enregistrement passe
   par tr_admin_theme_enregistrer_brouillon, qui revalide tout côté serveur.
   Rien n'est jamais publié depuis l'éditeur : la publication reste une action séparée et journalisée. */
'use strict';

const trStu = {biblioInit: true, sel: null, appareil: 'd', panneau: 'ajouter', ajout: {onglet: 'modeles', categorie: 'Accueil et Hero', comparer: []}, page: '', reglages: 'contenu', hist: [], futur: [], editionEnCours: null,
  minuterieAuto: null, minuterieEnvoi: null, derniereAuto: null, autoBloquee: false, canevasPret: false, recherche: '',
  biblio: {type: 'perso', q: '', lignes: null, charge: false, trousse: false}, ia: {type: 'section', demande: '', resultat: null, enCours: false, restant: null}};
const TR_STU_LARGEURS = {d: 1280, t: 820, m: 390};
const TR_STU_ICONES = ['fa-solid fa-utensils', 'fa-solid fa-pizza-slice', 'fa-solid fa-burger', 'fa-solid fa-bowl-food', 'fa-solid fa-mug-hot', 'fa-solid fa-ice-cream', 'fa-solid fa-fish',
  'fa-solid fa-drumstick-bite', 'fa-solid fa-leaf', 'fa-solid fa-pepper-hot', 'fa-solid fa-star', 'fa-solid fa-heart', 'fa-solid fa-check', 'fa-solid fa-clock', 'fa-solid fa-truck-fast',
  'fa-solid fa-motorcycle', 'fa-solid fa-phone', 'fa-solid fa-location-dot', 'fa-solid fa-bag-shopping', 'fa-solid fa-gift', 'fa-solid fa-award', 'fa-solid fa-fire',
  'fa-solid fa-champagne-glasses', 'fa-solid fa-seedling', 'fa-solid fa-medal', 'fa-solid fa-thumbs-up', 'fa-solid fa-calendar', 'fa-solid fa-envelope', 'fa-brands fa-whatsapp',
  'fa-brands fa-instagram', 'fa-brands fa-facebook-f', 'fa-brands fa-tiktok', 'fa-solid fa-arrow-right', 'fa-solid fa-plus', 'fa-solid fa-cart-arrow-down'];
const TR_STU_STYLES = [
  ['Espacements', [['mt', 'Marge haut', 'long'], ['mb', 'Marge bas', 'long'], ['ml', 'Marge gauche', 'long'], ['mr', 'Marge droite', 'long'],
    ['pt', 'Intérieur haut', 'long'], ['pb', 'Intérieur bas', 'long'], ['pl', 'Intérieur gauche', 'long'], ['pr', 'Intérieur droite', 'long']]],
  ['Dimensions', [['largeur', 'Largeur', 'long'], ['largeurMax', 'Largeur maximale', 'long'], ['hauteur', 'Hauteur', 'long'], ['hauteurMin', 'Hauteur minimale', 'long']]],
  ['Arrière-plan', [['fond', 'Couleur de fond', 'couleur'], ['degrade', 'Dégradé (linear-gradient(...))', 'texte'], ['fondImage', 'Image de fond', 'image'],
    ['fondTaille', 'Taille de l’image', 'choix', [['', '—'], ['cover', 'Remplir'], ['contain', 'Contenir'], ['auto', 'Taille réelle']]],
    ['fondX', 'Position horizontale (%)', 'nombre', 0, 100], ['fondY', 'Position verticale (%)', 'nombre', 0, 100], ['fondRepeter', 'Répéter l’image', 'bascule'], ['fondFixe', 'Effet parallaxe', 'bascule'],
    ['voile', 'Voile sur l’image (sections)', 'couleur'], ['voileOpacite', 'Opacité du voile (0–1)', 'nombre', 0, 1, 0.05]]],
  ['Typographie', [['couleur', 'Couleur du texte', 'couleur'], ['police', 'Police', 'police'], ['taillePolice', 'Taille', 'long'],
    ['graisse', 'Graisse', 'choix', [['', '—'], ['300', 'Fine'], ['400', 'Normale'], ['600', 'Semi-grasse'], ['700', 'Grasse'], ['800', 'Très grasse'], ['900', 'Noire']]],
    ['interligne', 'Interligne', 'nombre', 0.8, 3, 0.05], ['espacementLettres', 'Espacement des lettres', 'long'],
    ['alignement', 'Alignement', 'choix', [['', '—'], ['left', 'Gauche'], ['center', 'Centre'], ['right', 'Droite'], ['justify', 'Justifié']]],
    ['casse', 'Casse', 'choix', [['', '—'], ['uppercase', 'MAJUSCULES'], ['lowercase', 'minuscules'], ['capitalize', 'Première Lettre']]]]],
  ['Bordure et effets', [['bordureLargeur', 'Épaisseur de bordure', 'long'], ['bordureStyle', 'Style de bordure', 'choix', [['', '—'], ['solid', 'Pleine'], ['dashed', 'Tirets'], ['dotted', 'Points'], ['double', 'Double']]],
    ['bordureCouleur', 'Couleur de bordure', 'couleur'], ['rayon', 'Arrondi des coins', 'long'],
    ['ombre', 'Ombre', 'choix', [['', '—'], ['aucune', 'Aucune'], ['s', 'Légère'], ['m', 'Moyenne'], ['l', 'Forte'], ['xl', 'Très forte']]],
    ['opacite', 'Opacité (0–1)', 'nombre', 0, 1, 0.05], ['flou', 'Flou d’arrière-plan (px)', 'nombre', 0, 40], ['debordement', 'Débordement', 'choix', [['', '—'], ['visible', 'Visible'], ['hidden', 'Masqué']]]]]
];

/* ------------------------------------------------------------------ utilitaires */
const trStuE = v => trLabE(v);
const trStuDef = () => trLab.studio.def;
// Pages du thème (def.pages) ; l'ancien format def.page est converti en une page « Accueil ».
function trStuNormaliser(d) {
  if (!Array.isArray(d.pages) || !d.pages.length) { d.pages = [{id: 'accueil', nom: 'Accueil', chemin: '', sections: (d.page && Array.isArray(d.page.sections)) ? d.page.sections : []}]; }
  delete d.page; d.schema = 2; return d;
}
const trStuPages = () => trStuDef().pages;
function trStuPageCourante() { const l = trStuPages(); return l.find(p => (p.chemin || '') === trStu.page) || l[0]; }
const trStuSections = () => trStuPageCourante().sections;
function trStuTrouver(id, liste, parent) {
  for (const [i, n] of (liste || trStuSections()).entries()) {
    if (n.id === id) return {noeud: n, liste: liste || trStuSections(), index: i, parent: parent || null};
    if (Array.isArray(n.children)) { const r = trStuTrouver(id, n.children, n); if (r) return r; }
  }
  return null;
}
function trStuAncetreRacine(id) { let r = trStuTrouver(id); while (r && r.parent) r = trStuTrouver(r.parent.id); return r; }
const trStuAccepte = n => n && ['section', 'conteneur', 'colonnes'].includes(n.type);
function trStuNouveau(type) {
  const n = TRB.nouveauNoeud(type); if (!n) return null;
  if (type === 'colonnes') n.children = [0, 1].map(() => Object.assign(TRB.nouveauNoeud('conteneur'), {children: []}));
  return n;
}
function trStuEnveloppe(n) { // tout élément placé à la racine est enveloppé dans une section
  if (n.type === 'section') return n;
  const s = TRB.nouveauNoeud('section'); s.props.nom = (TRB.widgets[n.type] || {}).libelle || 'Section';
  if (/^natif_|^entete$|^pied_de_page$|^barre_annonce$/.test(n.type)) { s.props.largeur = 'pleine'; s.styles.d = {}; }
  s.children = [n]; return s;
}

/* ------------------------------------------------------------------ historique et modifications */
function trStuInstantane() { return JSON.stringify(trStuDef()); }
function trStuMemoriser(avant, libelle) {
  trStu.hist.push(avant || trStuInstantane()); if (trStu.hist.length > 120) trStu.hist.shift(); trStu.futur = [];
  (trStu.journal = trStu.journal || []).push({libelle: libelle || 'Modification', heure: new Date().toLocaleTimeString('fr-FR', {hour: '2-digit', minute: '2-digit', second: '2-digit'}), index: trStu.hist.length - 1});
  if (trStu.journal.length > 120) trStu.journal.shift();
}
function trStuModifier(fn, options) {
  const o = typeof options === 'string' ? {libelle: options} : (options || {});
  const avant = trStuInstantane();
  const r = fn();
  if (r === false) return;
  if (!o.sansHistorique) trStuMemoriser(avant, o.libelle);
  trStuApresChangement(o);
}
// Revenir à un point précis de l'historique (menu « Historique » de la barre d'outils).
function trStuRevenirA(k) {
  const j = (trStu.journal || [])[k]; if (!j || trStu.hist[j.index] == null) return;
  trStu.futur.push(trStuInstantane());
  const cible = trStu.hist[j.index]; trStu.hist = trStu.hist.slice(0, j.index); trStu.journal = trStu.journal.slice(0, k);
  trLab.studio.def = JSON.parse(cible); trStuNormaliser(trLab.studio.def); trStuVerifierSelection(); trStuApresChangement();
}
function trStuApresChangement(o) {
  o = o || {};
  trLab.studio.modifie = true;
  trStuEtat('Modifications non enregistrées…');
  trStuEnvoyer();
  trStuProgrammerAuto();
  if (!o.garderPanneaux) { trStuMajCalques(); if (o.majReglages !== false) trStuMajReglages(); }
  trStuMajBarre();
  trStu.ombre = trStuInstantane();
}
function trStuAnnuler() { if (!trStu.hist.length) return; trStu.futur.push(trStuInstantane()); trLab.studio.def = trStuNormaliser(JSON.parse(trStu.hist.pop())); if (trStu.journal && trStu.journal.length) trStu.journal.pop(); trStuVerifierSelection(); trStuApresChangement(); }
function trStuRetablir() { if (!trStu.futur.length) return; trStu.hist.push(trStuInstantane()); trLab.studio.def = trStuNormaliser(JSON.parse(trStu.futur.pop())); trStuVerifierSelection(); trStuApresChangement(); }
function trStuVerifierSelection() { if (!trStuPages().some(p => (p.chemin || '') === trStu.page)) trStu.page = trStuPages()[0].chemin || ''; if (trStu.sel && !trStuTrouver(trStu.sel)) trStu.sel = null; }

/* ------------------------------------------------------------------ opérations sur l'arbre */
function trStuInserer(noeud, parentId, index) {
  if (!noeud) return null;
  let liste, cible = parentId ? trStuTrouver(parentId) : null;
  if (noeud.type === 'section' && cible) { const racine = trStuAncetreRacine(parentId); liste = trStuSections(); index = racine ? racine.index + 1 : liste.length; }
  else if (cible && trStuAccepte(cible.noeud)) { cible.noeud.children = cible.noeud.children || []; liste = cible.noeud.children; }
  else { liste = trStuSections(); noeud = trStuEnveloppe(noeud); }
  if (cible && cible.noeud.type === 'colonnes' && noeud.type !== 'conteneur') { const c = TRB.nouveauNoeud('conteneur'); c.children = [noeud]; noeud = c; }
  const i = Math.max(0, Math.min(index == null ? liste.length : index, liste.length));
  liste.splice(i, 0, noeud);
  return noeud;
}
function trStuDeplacerVers(id, parentId, index) {
  const src = trStuTrouver(id); if (!src || src.noeud.verrou) return false;
  if (parentId) { let p = trStuTrouver(parentId); while (p) { if (p.noeud.id === id) return false; p = p.parent ? trStuTrouver(p.parent.id) : null; } }
  const memeListe = (parentId ? (trStuTrouver(parentId) || {}).noeud?.children : trStuSections()) === src.liste;
  src.liste.splice(src.index, 1);
  if (memeListe && index > src.index) index--;
  trStuInserer(src.noeud, parentId, index);
  return true;
}
function trStuCommande(cmd, id) {
  const r = trStuTrouver(id || trStu.sel); if (!r) return;
  const n = r.noeud;
  if (cmd === 'supprimer') {
    if (n.verrou) { trAdminSetNotice('Élément verrouillé : déverrouillez-le dans l’onglet Avancé.', true); return; }
    trStuModifier(() => { r.liste.splice(r.index, 1); trStu.sel = null; });
  } else if (cmd === 'dupliquer') {
    trStuModifier(() => { const c = TRB.cloner(n); c.verrou = false; r.liste.splice(r.index + 1, 0, c); trStu.sel = c.id; });
  } else if (cmd === 'monter' || cmd === 'descendre') {
    const j = r.index + (cmd === 'monter' ? -1 : 1); if (n.verrou || j < 0 || j >= r.liste.length) return;
    trStuModifier(() => { [r.liste[r.index], r.liste[j]] = [r.liste[j], r.liste[r.index]]; });
  } else if (cmd === 'masquer') {
    trStuModifier(() => { const tous = n.masque && n.masque.d && n.masque.t && n.masque.m; n.masque = tous ? undefined : {d: true, t: true, m: true}; if (!n.masque) delete n.masque; });
  } else if (cmd === 'verrouiller') {
    trStuModifier(() => { n.verrou = !n.verrou; if (!n.verrou) delete n.verrou; });
  }
}
let trStuPressePapier = null;

/* ------------------------------------------------------------------ communication avec le canevas */
function trStuIframe() { return document.getElementById('trStuIframe'); }
function trStuPoster(m) { const f = trStuIframe(); if (f && f.contentWindow) try { f.contentWindow.postMessage(m, location.origin); } catch (e) {} }
function trStuEnvoyer(immediat) {
  clearTimeout(trStu.minuterieEnvoi);
  const go = () => { trStuPoster({type: 'tr-theme-definition-directe', theme: {theme_id: trLab.studio.themeId, definition: trStuDef(), css: trLab.studio.css, personnalisation: {}, page_editee: trStu.page}}); };
  if (immediat) go(); else trStu.minuterieEnvoi = setTimeout(go, 90);
}
window.addEventListener('message', ev => {
  if (ev.origin !== location.origin || !ev.data || trLab.page !== 'studio' || !document.getElementById('trStuEditeur')) return;
  const f = trStuIframe(); if (!f || ev.source !== f.contentWindow) return;
  const d = ev.data;
  switch (d.type) {
    case 'tr-theme-apercu-pret': trStuEnvoyer(true); break;
    case 'trb-canevas-pret': trStu.canevasPret = true; trStuPoster({type: 'trb-selectionner', id: trStu.sel}); break;
    case 'trb-rendu': trStuPoster({type: 'trb-selectionner', id: trStu.sel}); break;
    case 'trb-selection': trStu.sel = d.id || null; trStuMajCalques(); trStuMajReglages(); break;
    case 'trb-commande': trStuCommande(d.commande, d.id); break;
    case 'trb-plus': trStuAjouterSection(d.index); break;
    case 'trb-texte': {
      const r = trStuTrouver(d.id); if (!r || typeof d.valeur !== 'string') break;
      const v = d.cle === 'html' ? TRB.texteRiche(d.valeur) : d.valeur.slice(0, 4000);
      if ((r.noeud.props || {})[d.cle] === v) break;
      trStuModifier(() => { r.noeud.props[d.cle] = v; });
      break;
    }
    case 'trb-deposer': trStuDeposer(d.donnees || {}, d.parent || null, d.index); break;
    case 'trb-clavier': trStuClavier(d.touche, d.maj); break;
    case 'trb-code-retire': if (Array.isArray(d.retirees) && d.retirees.length) trStuEtat('Bloc de code : éléments non autorisés retirés à l’affichage (' + d.retirees.slice(0, 5).join(', ') + ').'); break;
  }
});
function trStuClavier(t, maj) {
  if (t === 'z' && !maj) trStuAnnuler(); else if (t === 'y' || (t === 'z' && maj)) trStuRetablir();
  else if (t === 's') trStuEnregistrer(false);
  else if (t === 'd' && trStu.sel) trStuCommande('dupliquer');
  else if (t === 'c' && trStu.sel) { const r = trStuTrouver(trStu.sel); if (r) { trStuPressePapier = JSON.stringify(r.noeud); trStuEtat('Élément copié.'); } }
  else if (t === 'v' && trStuPressePapier) trStuColler();
}
function trStuColler() {
  const n = TRB.cloner(JSON.parse(trStuPressePapier)); const r = trStu.sel && trStuTrouver(trStu.sel);
  trStuModifier(() => { if (r && trStuAccepte(r.noeud)) trStuInserer(n, r.noeud.id); else if (r) trStuInserer(n, r.parent ? r.parent.id : null, r.index + 1); else trStuInserer(n, null); trStu.sel = n.id; });
}
document.addEventListener('keydown', ev => {
  if (trLab.page !== 'studio' || !document.getElementById('trStuEditeur')) return;
  if (ev.target.isContentEditable || /INPUT|TEXTAREA|SELECT/.test(ev.target.tagName) || document.getElementById('trLabModale')) return;
  if ((ev.ctrlKey || ev.metaKey) && ['z', 'y', 's', 'd', 'c', 'v'].includes(ev.key.toLowerCase())) { ev.preventDefault(); trStuClavier(ev.key.toLowerCase(), ev.shiftKey); }
  else if ((ev.key === 'Delete') && trStu.sel) { ev.preventDefault(); trStuCommande('supprimer'); }
});
async function trStuDeposer(donnees, parentId, index) {
  if (donnees.deplacer) { trStuModifier(() => trStuDeplacerVers(donnees.deplacer, parentId, index)); return; }
  let noeuds = [];
  if (donnees.proposition) { const pp = trStuProposition(donnees.proposition); if (pp) noeuds = [TRB.cloner(pp.noeud)]; }
  else if (donnees.type) noeuds = [trStuNouveau(donnees.type)];
  else if (donnees.ressource) noeuds = await trStuNoeudsRessource(donnees.ressource);
  else if (donnees.noeud) noeuds = [TRB.cloner(donnees.noeud)];
  noeuds = noeuds.filter(Boolean); if (!noeuds.length) return;
  trStuModifier(() => { let i = index; noeuds.forEach(n => { trStuInserer(n, parentId, i); if (i != null) i++; }); trStu.sel = noeuds[noeuds.length - 1].id; }, 'Dépôt d’un élément');
}

/* ------------------------------------------------------------------ sauvegardes */
function trStuEtat(t) { const el = document.getElementById('trStuEtat'); if (el) el.textContent = t; }
function trStuProgrammerAuto() {
  clearTimeout(trStu.minuterieAuto);
  if (trStu.autoBloquee) return;
  trStu.minuterieAuto = setTimeout(() => { void trStuEnregistrer(true); }, 3500);
}
async function trStuEnregistrer(auto) {
  const s = trLab.studio; if (!s.themeId || !s.def) return;
  if (auto && !s.modifie) return;
  clearTimeout(trStu.minuterieAuto);
  const interdit = trThemeCssInterdit(s.css || ''); if (interdit) { trStuEtat('CSS global refusé : ' + interdit); return; }
  if (s.def.animations && s.def.animations.css && trThemeCssInterdit(s.def.animations.css)) { trStuEtat('Animations personnalisées refusées : ' + trThemeCssInterdit(s.def.animations.css)); return; }
  const empreinte = s.empreinte, avantEnvoi = trStuInstantane();
  trStuEtat(auto ? 'Sauvegarde automatique…' : 'Enregistrement…');
  try {
    const r = await trLabRpc('tr_admin_theme_enregistrer_brouillon', {p_theme: s.themeId, p_definition: s.def, p_css: s.css || '', p_empreinte_attendue: empreinte, p_auto: !!auto});
    s.empreinte = r.empreinte;
    if (trStuInstantane() === avantEnvoi) s.modifie = false;
    const h = new Date().toLocaleTimeString('fr-FR', {hour: '2-digit', minute: '2-digit'});
    trStuEtat((auto ? 'Sauvegardé automatiquement à ' : 'Brouillon enregistré à ') + h + ' · rien n’est publié.');
    if (!auto) trAdminSetNotice('Brouillon enregistré (aucune publication).', false);
  } catch (e) {
    if (e.code === '40001' || /modifié entre-temps/.test(e.message)) { trStu.autoBloquee = true; trStuEtat('Conflit : le brouillon a été modifié ailleurs. Sauvegarde automatique suspendue.'); trAdminSetNotice(e.message, true); }
    else { trStuEtat('Échec de l’enregistrement : ' + e.message); if (!auto) trAdminSetNotice(e.message, true); }
  }
}

/* ------------------------------------------------------------------ styles de l'éditeur */
function trStuStyles() {
  if (document.getElementById('trStuStyles')) return;
  const s = document.createElement('style'); s.id = 'trStuStyles';
  s.textContent = `
  .trstu{display:grid;grid-template-columns:280px minmax(0,1fr) 320px;gap:10px;align-items:start}
  .trstu-barre{display:flex;flex-wrap:wrap;gap:6px;align-items:center;background:#1f2330;color:#fff;border-radius:12px;padding:8px 10px;margin-bottom:10px}
  .trstu-barre .tr-admin-btn{min-height:32px;padding:6px 10px}
  .trstu-barre .sep{width:1px;height:22px;background:rgba(255,255,255,.2);margin:0 4px}
  .trstu-barre .etat{font-size:11.5px;opacity:.8;margin-left:auto}
  .trstu-ico{border:0;background:rgba(255,255,255,.08);color:#fff;border-radius:8px;min-width:34px;height:32px;cursor:pointer;font-size:14px;display:inline-flex;align-items:center;justify-content:center;gap:5px;padding:0 8px}
  .trstu-ico:hover{background:rgba(255,255,255,.18)}.trstu-ico.actif{background:#c9962f}.trstu-ico[disabled]{opacity:.35;cursor:not-allowed}
  .trstu-col{background:#fff;border:1px solid rgba(0,0,0,.08);border-radius:12px;max-height:calc(100vh - 210px);overflow:auto;position:sticky;top:8px}
  .trstu-onglets{display:flex;border-bottom:1px solid #eee;position:sticky;top:0;background:#fff;z-index:2}
  .trstu-onglets button{flex:1;border:0;background:none;padding:10px 4px;font:inherit;font-size:11.5px;font-weight:700;color:#777;cursor:pointer;border-bottom:2px solid transparent}
  .trstu-onglets button.actif{color:#1f2330;border-bottom-color:#c9962f}
  .trstu-corps{padding:10px}
  .trstu-groupe-titre{font-size:10.5px;text-transform:uppercase;letter-spacing:.06em;color:#8a8a8a;margin:12px 0 6px;font-weight:800}
  .trstu-widgets{display:grid;grid-template-columns:1fr 1fr;gap:6px}
  .trstu-widget{border:1px solid #e6e6e6;border-radius:10px;padding:10px 6px;text-align:center;font-size:11.5px;cursor:grab;background:#fafafa;user-select:none;display:flex;flex-direction:column;align-items:center;gap:5px}
  .trstu-widget i{font-size:17px;color:#3a3f52}.trstu-widget:hover{border-color:#c9962f;background:#fff}
  .trstu-canevas{background:#e7e3dd;border-radius:12px;padding:10px;overflow:hidden;min-height:400px;position:relative}
  .trstu-canevas .cadre{margin:0 auto;transform-origin:top left;background:#fff;box-shadow:0 10px 30px rgba(0,0,0,.18);border-radius:8px;overflow:hidden}
  .trstu-canevas iframe{border:0;display:block;width:100%;height:100%;background:#fff}
  .trstu-calques ul{list-style:none;margin:0;padding:0 0 0 12px}.trstu-calques>ul{padding:0}
  .trstu-calque{display:flex;align-items:center;gap:6px;padding:5px 6px;border-radius:7px;font-size:12px;cursor:pointer;border:1px solid transparent}
  .trstu-calque:hover{background:#f4f4f4}.trstu-calque.sel{background:#eef3ff;border-color:#3b82f6}
  .trstu-calque .nom{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
  .trstu-calque button{border:0;background:none;cursor:pointer;opacity:.5;padding:2px;font-size:11px}.trstu-calque button:hover{opacity:1}
  .trstu-calque.masque .nom{opacity:.45;text-decoration:line-through}
  .trstu-calque.cible-avant{box-shadow:inset 0 2px 0 #22c55e}.trstu-calque.cible-apres{box-shadow:inset 0 -2px 0 #22c55e}.trstu-calque.cible-dans{background:#dcfce7}
  .trstu-champ{margin-bottom:9px}.trstu-champ>label{display:block;font-size:11.5px;font-weight:700;margin-bottom:3px;color:#333}
  .trstu-champ input:not([type=checkbox]):not([type=color]),.trstu-champ select,.trstu-champ textarea{width:100%;box-sizing:border-box;border:1px solid #ddd;border-radius:8px;padding:7px 8px;font:inherit;font-size:12.5px;background:#fff}
  .trstu-champ textarea{min-height:70px;resize:vertical}
  .trstu-champ .aide{font-size:10.5px;color:#888;margin-top:2px}
  .trstu-ligne{display:flex;gap:6px;align-items:center}
  .trstu-ligne input[type=color]{width:36px;height:32px;padding:0;border:1px solid #ddd;border-radius:7px;flex-shrink:0}
  .trstu-grille2{display:grid;grid-template-columns:1fr 1fr;gap:0 8px}
  .trstu-liste-el{border:1px solid #eee;border-radius:9px;padding:8px;margin-bottom:6px;background:#fafafa}
  .trstu-liste-el .outils{display:flex;gap:4px;justify-content:flex-end;margin-bottom:4px}
  .trstu-liste-el .outils button,.trstu-mini{border:1px solid #ddd;background:#fff;border-radius:6px;cursor:pointer;font-size:11px;padding:3px 7px}
  .trstu-icones{display:grid;grid-template-columns:repeat(8,1fr);gap:4px;margin-top:6px}.trstu-icones button{border:1px solid #eee;background:#fff;border-radius:6px;height:30px;cursor:pointer}
  .trstu-icones button:hover{border-color:#c9962f}
  .trstu-vide{padding:24px 10px;text-align:center;color:#888;font-size:12.5px}
  .trstu-ress{border:1px solid #e6e6e6;border-radius:10px;padding:8px;margin-bottom:6px;cursor:grab;background:#fff}
  .trstu-ress:hover{border-color:#c9962f}.trstu-ress strong{font-size:12.5px;display:block}.trstu-ress small{color:#888;font-size:11px}
  .trstu-appareil{display:inline-flex;gap:4px;background:#f2f2f2;border-radius:8px;padding:3px;margin-bottom:8px}
  .trstu-appareil button{border:0;background:none;border-radius:6px;padding:5px 9px;cursor:pointer;font-size:11.5px;font-weight:700;color:#666}
  .trstu-appareil button.actif{background:#fff;color:#1f2330;box-shadow:0 1px 3px rgba(0,0,0,.12)}
  .trstu-code{width:100%;min-height:220px;font:12px/1.5 ui-monospace,Menlo,Consolas,monospace;border:1px solid #ddd;border-radius:9px;padding:9px;box-sizing:border-box;white-space:pre;tab-size:2;background:#fbfbfd}
  .trstu-modale-large{max-width:1100px!important}
  .trstu-choix{display:grid;grid-template-columns:repeat(auto-fill,minmax(190px,1fr));gap:8px}
  .trstu-choix button{border:1px solid #e3e3e3;border-radius:12px;background:#fff;padding:12px;text-align:left;cursor:pointer;font:inherit}
  .trstu-choix button:hover{border-color:#c9962f;box-shadow:0 4px 12px rgba(0,0,0,.06)}
  .trstu-choix strong{display:block;font-size:13px}.trstu-choix small{color:#777;font-size:11.5px}
  .trstu-apercu-ia{border:1px solid #eee;border-radius:10px;max-height:420px;overflow:auto;background:#fff}
  .trstu{grid-template-columns:330px minmax(0,1fr) 300px}
  .trstu-onglets button{display:flex;flex-direction:column;align-items:center;gap:3px;font-size:10.5px;padding:9px 2px}.trstu-onglets button i{font-size:14px}
  .trstu-seg{display:flex;background:#f1f1f3;border-radius:10px;padding:3px;margin-bottom:10px;gap:3px}.trstu-seg button{flex:1;border:0;background:none;border-radius:8px;padding:7px 6px;font:inherit;font-size:12px;font-weight:700;color:#666;cursor:pointer}.trstu-seg button.actif{background:#fff;color:#1f2330;box-shadow:0 1px 3px rgba(0,0,0,.12)}
  .trstu-cats{display:grid;grid-template-columns:repeat(4,1fr);gap:5px;margin-bottom:10px}.trstu-cats button{border:1px solid #e6e6e6;background:#fafafa;border-radius:10px;padding:7px 3px;cursor:pointer;display:flex;flex-direction:column;align-items:center;gap:2px;font:inherit;position:relative;color:#3a3f52}
  .trstu-cats button b{position:absolute;top:3px;left:5px;font-size:9px;color:#aaa}.trstu-cats button i{font-size:15px}.trstu-cats button span{font-size:9.5px;line-height:1.15;text-align:center;font-weight:700}.trstu-cats button small{font-size:9px;color:#999}
  .trstu-cats button.actif{border-color:#c9962f;background:#fff8ea;color:#1f2330;box-shadow:0 0 0 2px rgba(201,150,47,.25)}
  .trstu-modeles{display:grid;gap:10px}.trstu-modele{border:1px solid #e6e6e6;border-radius:12px;overflow:hidden;background:#fff;cursor:grab;transition:border-color .15s,box-shadow .15s}.trstu-modele:hover{border-color:#c9962f;box-shadow:0 6px 16px rgba(0,0,0,.08)}
  .trstu-vign{width:100%;height:150px;overflow:hidden;background:#f4f1ec;position:relative;cursor:zoom-in}.trstu-vign-petit{height:58px;cursor:grab;border-radius:6px;margin-bottom:4px}.trstu-vign-grand{height:auto;min-height:300px;cursor:default;border-radius:8px}
  .trstu-vign-vide{height:100%;display:flex;align-items:center;justify-content:center;color:#bbb;font-size:24px}
  .trstu-modele-txt{padding:8px 10px 4px}.trstu-modele-txt strong{display:block;font-size:12.5px}.trstu-modele-txt small{display:block;color:#777;font-size:11px;line-height:1.35}
  .trstu-modele-act{display:flex;justify-content:space-between;align-items:center;padding:4px 10px 10px;font-size:11px;color:#666}.trstu-modele-act label{display:flex;gap:4px;align-items:center;cursor:pointer}
  .trstu-comparer-barre{display:flex;gap:6px;align-items:center;background:#eef3ff;border-radius:8px;padding:6px 8px;font-size:11.5px;margin-bottom:8px}
  .trstu-compare{display:grid;gap:12px;max-height:68vh;overflow:auto}
  .trstu-widget{padding:6px;cursor:grab}.trstu-widget span{font-size:11px;display:flex;align-items:center;gap:5px;justify-content:center}.trstu-widget span i{font-size:11px;color:#c9962f}
  .trstu-picto{height:58px;border-radius:6px;background:#f4f1ec;display:flex;align-items:center;justify-content:center;font-size:22px;color:#8a7a62;margin-bottom:4px;width:100%}
  .trstu-ress .trstu-vign{height:110px;border-radius:8px;margin-bottom:6px}
  .trstu-pages{list-style:none;margin:0 0 10px;padding:0;display:grid;gap:6px}.trstu-pages li{border:1px solid #e6e6e6;border-radius:10px;padding:8px;display:grid;gap:4px}.trstu-pages li.actif{border-color:#3b82f6;background:#f4f8ff}
  .trstu-pages .nom{border:0;background:none;text-align:left;font:inherit;font-weight:700;font-size:13px;cursor:pointer;display:flex;gap:6px;align-items:center}.trstu-pages .nom small{color:#888;font-weight:500;margin-left:auto}.trstu-pages span{display:flex;gap:4px}
  .trstu-histo{list-style:none;margin:0;padding:0;max-height:55vh;overflow:auto}.trstu-histo button{width:100%;display:flex;justify-content:space-between;border:0;border-bottom:1px solid #eee;background:none;padding:9px 6px;font:inherit;cursor:pointer;text-align:left}.trstu-histo button:hover{background:#f6f6f8}.trstu-histo small{color:#888}
  .trstu-page-choix{display:inline-flex;align-items:center;gap:6px;background:rgba(255,255,255,.08);border-radius:8px;padding:0 8px;height:32px}.trstu-page-choix select{background:transparent;border:0;color:#fff;font:inherit;font-size:12.5px;font-weight:700;max-width:180px}.trstu-page-choix option{color:#111}
  body.trstu-immersif #trStuEditeur{position:fixed;inset:0;z-index:7000;background:#eef0f4;padding:10px;overflow:auto}body.trstu-immersif .trstu-col{max-height:calc(100vh - 80px)}
  @media (max-width:1380px){.trstu{grid-template-columns:290px minmax(0,1fr) 270px}}
  .trside-edit{display:grid;grid-template-columns:44px 1fr;border:1px solid #1f2430;border-radius:12px;overflow:hidden;background:#141821;height:calc(100vh - 330px);min-height:380px}
  .trside-edit pre{margin:0;padding:12px 6px;text-align:right;color:#5b6478;font:12.5px/1.55 ui-monospace,SFMono-Regular,Menlo,monospace;overflow:hidden;background:#10131a;user-select:none}
  .trside-edit textarea{border:0;outline:0;resize:none;padding:12px;background:transparent;color:#e6e9ef;font:12.5px/1.55 ui-monospace,SFMono-Regular,Menlo,monospace;white-space:pre;overflow:auto;tab-size:2}
  .trside-edit textarea::placeholder{color:#6b7385}
  .trside-diag{margin-top:8px;font-size:12px;max-height:120px;overflow:auto;border-radius:10px}
  .trside-diag>div{padding:6px 10px;border-radius:8px;margin-bottom:4px}
  .trside-diag .ok{background:#ecfdf3;color:#05603a}.trside-diag .e{background:#fef3f2;color:#b42318}.trside-diag .w{background:#fffaeb;color:#93370d}
  .trside-apercu{border:1px solid #e5e7eb;border-radius:12px;background:repeating-conic-gradient(#f4f5f7 0 25%,#fff 0 50%) 0 0/18px 18px;overflow:hidden;padding:8px;position:relative}
  #trIdeCadreBoite{transform-origin:0 0;background:#fff;box-shadow:0 4px 18px rgba(0,0,0,.08)}
  #trIdeCadreBoite iframe{width:100%;height:100%;border:0;display:block;background:#fff}
  @media (max-width:1050px){.trstu{grid-template-columns:1fr}.trstu-col{max-height:none;position:static}}
  /* IMG-05/06 — ergonomie type Elementor : barre sombre, un seul grand panneau gauche repliable, grand canevas */
  #trStuEditeur .trstu{grid-template-columns:360px minmax(0,1fr);gap:12px}
  #trStuEditeur.trstu-replie .trstu{grid-template-columns:minmax(0,1fr)}#trStuEditeur.trstu-replie .trstu-gauche{display:none}
  #trStuEditeur .trstu-barre{background:#111520;border-radius:12px;box-shadow:0 6px 18px rgba(0,0,0,.18)}
  #trStuEditeur .trstu-barre .trstu-ico{color:#e6e9f0}
  .trstu-gauche{background:#fff;max-height:calc(100vh - 150px)}
  .trstu-gauche #trStuEditionVue{display:none}.trstu-gauche.trstu-edition #trStuEditionVue{display:block}.trstu-gauche.trstu-edition #trStuGaucheVue{display:none}
  .trstu-onglets-principaux button{flex-direction:row!important;justify-content:center;gap:7px!important;font-size:12.5px!important;padding:12px 4px!important}
  .trstu-sous-onglets{display:flex;flex-wrap:wrap;gap:5px;padding:8px 10px;border-bottom:1px solid #eee;background:#fafafa;position:sticky;top:42px;z-index:2}
  .trstu-sous-onglets button{border:1px solid #e3e3e3;background:#fff;border-radius:999px;padding:5px 10px;font:inherit;font-size:11.5px;font-weight:700;color:#555;cursor:pointer}.trstu-sous-onglets button.actif{background:#1f2330;color:#fff;border-color:#1f2330}
  .trstu-retour{position:sticky;top:0;z-index:3;background:#111520;padding:8px 10px}.trstu-retour button{border:0;background:transparent;color:#fff;font:inherit;font-weight:700;font-size:12.5px;cursor:pointer}
  #trStuEditeur .trstu-widgets{grid-template-columns:1fr 1fr;gap:8px}
  #trStuEditeur .trstu-canevas{min-height:calc(100vh - 170px)}
  @media (max-width:1050px){#trStuEditeur .trstu{grid-template-columns:1fr}.trstu-gauche{max-height:none}}`;
  document.head.appendChild(s);
}

/* ------------------------------------------------------------------ rendu de l'éditeur */
async function trStuChargerPropositions() {
  if (window.TR_STU_PROPOSITIONS) return window.TR_STU_PROPOSITIONS;
  const u = (window.__TR_RESSOURCES && window.__TR_RESSOURCES.differes && window.__TR_RESSOURCES.differes['26-studio-propositions']) || '/assets/js/admin/26-studio-propositions.js';
  await new Promise((ok, ko) => { const sc = document.createElement('script'); sc.src = u; sc.onload = ok; sc.onerror = () => ko(new Error('Catalogue des propositions indisponible')); document.head.appendChild(sc); });
  return window.TR_STU_PROPOSITIONS;
}
async function trStuEcran() {
  trStuStyles();
  await Promise.all([trThemeChargerRendu(), trStuChargerPropositions().catch(() => null)]);
  const s = trLab.studio, d = s.def;
  if (!d.pages && !(d.page && Array.isArray(d.page.sections))) return trStuEcranConversion();
  trStuNormaliser(d); trStuVerifierSelection();
  const pg = trStuPageCourante();
  const ico = (ic, titre, action, extra) => `<button type="button" class="trstu-ico" title="${titre}" aria-label="${titre}" onclick="${action}" ${extra || ''}><i class="fa-solid ${ic}"></i></button>`;
  return `<div id="trStuEditeur">
    <div class="trstu-barre" role="toolbar" aria-label="Outils du Studio">
      <button type="button" class="trstu-ico" title="Afficher / masquer le panneau" aria-label="Afficher ou masquer le panneau" onclick="trStuBasculerPanneau()"><i class="fa-solid fa-table-columns"></i></button><span class="sep"></span>
      <label class="trstu-page-choix" title="Page modifiée"><i class="fa-solid fa-file-lines"></i><select aria-label="Page" onchange="trStuAllerPage(this.value)">${trStuPages().map(p => `<option value="${trStuE(p.chemin || '')}" ${p === pg ? 'selected' : ''}>${trStuE(p.nom || 'Page')}${p.chemin ? ' (#/' + trStuE(p.chemin) + ')' : ' (accueil)'}</option>`).join('')}</select></label>
      ${ico('fa-plus', 'Nouvelle page', 'trStuNouvellePage()')}
      <span class="sep"></span>
      <button type="button" class="trstu-ico" id="trStuAnnuler" title="Annuler (Ctrl+Z)" aria-label="Annuler" onclick="trStuAnnuler()"><i class="fa-solid fa-rotate-left"></i></button>
      <button type="button" class="trstu-ico" id="trStuRetablir" title="Rétablir (Ctrl+Y)" aria-label="Rétablir" onclick="trStuRetablir()"><i class="fa-solid fa-rotate-right"></i></button>
      ${ico('fa-clock-rotate-left', 'Historique des actions', 'trStuHistorique(this)')}
      <span class="sep"></span>
      ${Object.entries({d: ['fa-desktop', 'Ordinateur'], t: ['fa-tablet-screen-button', 'Tablette'], m: ['fa-mobile-screen-button', 'Téléphone']}).map(([k, [ic, l]]) => `<button type="button" class="trstu-ico ${trStu.appareil === k ? 'actif' : ''}" title="${l}" aria-label="Aperçu ${l}" aria-pressed="${trStu.appareil === k}" onclick="trStuAppareil('${k}')"><i class="fa-solid ${ic}"></i></button>`).join('')}
      <span class="sep"></span>
      <button type="button" class="trstu-ico" title="Ajouter une section à la fin" onclick="trStuAjouterSection(trStuSections().length)"><i class="fa-solid fa-plus"></i> Section</button>
      <button type="button" class="trstu-ico" title="Prévisualiser le site" onclick="trStuApercuComplet()"><i class="fa-solid fa-eye"></i> Aperçu</button>
      ${ico('fa-expand', 'Plein écran de travail', "document.body.classList.toggle('trstu-immersif');setTimeout(trStuDimensionner,50)")}
      <button type="button" class="trstu-ico" title="Informations, étiquettes et commerce du thème" onclick="trStuInformations()"><i class="fa-solid fa-circle-info"></i> Thème</button>
      <button type="button" class="trstu-ico" title="Versions et publication" onclick="trStuVersions()"><i class="fa-solid fa-code-branch"></i> Versions</button>
      <button type="button" class="trstu-ico" style="background:#c9962f;color:#fff;border-color:transparent" title="Publier dans la boutique (phrase de confirmation)" onclick="trLabPublierDirect(trLab.studio.themeId)"><i class="fa-solid fa-rocket"></i> Publier</button>
      <span class="etat" id="trStuEtat" aria-live="polite">${s.modifie ? 'Modifications non enregistrées.' : 'Brouillon à jour.'}</span>
      <button type="button" class="tr-admin-btn tr-admin-btn-gold" onclick="trStuEnregistrer(false)"><i class="fa-solid fa-floppy-disk"></i> Enregistrer</button>
    </div>
    <div class="trstu">
      <aside class="trstu-col trstu-gauche ${trStu.sel && trStu.vueEdition !== false ? 'trstu-edition' : ''}" id="trStuPanneauG" aria-label="Éléments, composition, bibliothèque et réglages">
        <div id="trStuGaucheVue"><div class="trstu-onglets trstu-onglets-principaux" role="tablist">${[['ajouter', 'Éléments', 'fa-shapes'], ['composition', 'Composition', 'fa-sitemap'], ['composants', 'Bibliothèque', 'fa-book-open']].map(([k, l, ic]) => `<button type="button" role="tab" data-onglet="${k}" class="${trStuOngletPrincipal() === k ? 'actif' : ''}" aria-selected="${trStuOngletPrincipal() === k}" onclick="trStuPanneau('${k === 'composition' ? (TR_STU_COMPOSITION.includes(trStu.panneau) ? trStu.panneau : 'calques') : k}')"><i class="fa-solid ${ic}"></i><span>${l}</span></button>`).join('')}</div>
        <div class="trstu-sous-onglets" ${trStuOngletPrincipal() === 'composition' ? '' : 'hidden'}>${[['calques', 'Arborescence'], ['pages', 'Pages'], ['global', 'Styles globaux'], ['ia', 'IA']].map(([k, l]) => `<button type="button" data-sous="${k}" class="${trStu.panneau === k ? 'actif' : ''}" onclick="trStuPanneau('${k}')">${l}</button>`).join('')}</div>
        <div class="trstu-corps" id="trStuGauche"></div></div>
        <div id="trStuEditionVue"><div class="trstu-retour"><button type="button" onclick="trStuQuitterEdition()"><i class="fa-solid fa-arrow-left"></i> Éléments</button></div><div id="trStuDroite"></div></div></aside>
      <section class="trstu-canevas" id="trStuZone" aria-label="Zone de création"></section>

    </div></div>`;
}
function trStuAllerPage(ch) { trStu.page = ch || ''; trStu.sel = null; trStuMajGauche(); trStuMajReglages(); trStuEnvoyer(true); }
function trStuNouvellePage() {
  const nom = prompt('Nom de la nouvelle page (ex. La carte, À propos, Contact) :'); if (!nom || !nom.trim()) return;
  let ch = nom.trim().normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'page';
  while (trStuPages().some(p => p.chemin === ch)) ch = (ch + '-2').slice(0, 40);
  trStuModifier(() => { trStuPages().push({id: TRB.nouvelId('pg'), nom: nom.trim().slice(0, 60), chemin: ch, sections: []}); trStu.page = ch; trStu.sel = null; }, 'Nouvelle page « ' + nom.trim() + ' »');
  void trLabRecharger();
}
function trStuHistorique(btn) {
  const j = (trStu.journal || []).map((x, k) => [x, k]).reverse();
  trLabModale(`<h3 style="margin:0 0 8px">Historique des actions</h3><p class="tr-admin-muted" style="font-size:12px;margin:0 0 10px">Cliquez sur une action pour revenir à l’état d’avant cette action (vous pourrez rétablir ensuite).</p>
    ${j.length ? `<ol class="trstu-histo">${j.map(([x, k]) => `<li><button type="button" onclick="trLabFermerModale();trStuRevenirA(${k})"><span>${trStuE(x.libelle)}</span><small>${trStuE(x.heure)}</small></button></li>`).join('')}</ol>` : '<div class="trstu-vide">Aucune action pour l’instant dans cette session.</div>'}
    <div class="trlab-barre" style="justify-content:flex-end;margin-top:10px"><button type="button" class="tr-admin-btn tr-admin-btn-light" onclick="trLabFermerModale()">Fermer</button></div>`);
}
function trStuApresRendu() {
  if (!document.getElementById('trStuEditeur')) return;
  trStu.canevasPret = false;
  trStuMajGauche(); trStuMajReglages(); trStuMajCanevas(); trStuMajBarre();
  trStu.ombre = trStuInstantane();
}
function trStuMajBarre() {
  const a = document.getElementById('trStuAnnuler'), r = document.getElementById('trStuRetablir');
  if (a) a.disabled = !trStu.hist.length; if (r) r.disabled = !trStu.futur.length;
}
const TR_STU_COMPOSITION = ['calques', 'pages', 'global', 'ia'];
function trStuOngletPrincipal() { return TR_STU_COMPOSITION.includes(trStu.panneau) ? 'composition' : trStu.panneau === 'composants' ? 'composants' : 'ajouter'; }
function trStuPanneau(k) {
  trStu.panneau = k; const p = trStuOngletPrincipal();
  document.querySelectorAll('#trStuEditeur .trstu-onglets-principaux button').forEach(b => { const on = b.dataset.onglet === p; b.classList.toggle('actif', on); b.setAttribute('aria-selected', on); });
  const so = document.querySelector('#trStuEditeur .trstu-sous-onglets'); if (so) { so.hidden = p !== 'composition'; so.querySelectorAll('button').forEach(b => b.classList.toggle('actif', b.dataset.sous === k)); }
  trStu.vueEdition = false; const g = document.getElementById('trStuPanneauG'); if (g) g.classList.remove('trstu-edition'); // la sélection est conservée
  trStuMajGauche();
}
// Elementor : la sélection d'un élément ouvre ses réglages dans le panneau de gauche ; « ← Éléments » y revient.
function trStuQuitterEdition(sansRendu) { trStu.sel = null; trStu.selAffichee = null; trStu.vueEdition = true; const g = document.getElementById('trStuPanneauG'); if (g) g.classList.remove('trstu-edition'); if (!sansRendu) { trStuMajCalques(); trStuMajReglages(); } trStuPoster({type: 'trb-selectionner', id: null}); }
function trStuBasculerPanneau() { const e = document.getElementById('trStuEditeur'); if (!e) return; e.classList.toggle('trstu-replie'); setTimeout(trStuDimensionner, 60); }
function trStuMajGauche() {
  const el = document.getElementById('trStuGauche'); if (!el) return;
  el.innerHTML = ({ajouter: trStuPanneauAjouter, composants: trStuPanneauBiblio, calques: trStuPanneauCalques, pages: trStuPanneauPages, global: trStuPanneauGlobal, ia: trStuPanneauIa}[trStu.panneau] || trStuPanneauAjouter)();
  if (trStu.panneau === 'ajouter' || trStu.panneau === 'composants') { trStuActiverGlisserPalette(el); trStuMiniatures(el); }
  if (trStu.panneau === 'calques') trStuActiverGlisserCalques(el);
  if (trStu.panneau === 'composants' && (!trStu.biblio.charge || (trStu.biblio.lignes == null && !trStu.biblio.enCours))) void trStuChargerBiblio();
}
function trStuMajCalques() { if (trStu.panneau === 'calques') trStuMajGauche(); }

/* --- canevas */
function trStuAppareil(k) { trStu.appareil = k; document.querySelectorAll('#trStuEditeur .trstu-barre .trstu-ico[aria-pressed]').forEach(b => { const on = b.getAttribute('aria-label').endsWith({d: 'Ordinateur', t: 'Tablette', m: 'Téléphone'}[k]); b.classList.toggle('actif', on); b.setAttribute('aria-pressed', on); }); trStuDimensionner(); trStuMajReglages(); }
function trStuMajCanevas() {
  const z = document.getElementById('trStuZone'); if (!z) return;
  const url = trLabApercuUrl(trLab.studio.themeId, null) + '&tr_editeur=1';
  z.innerHTML = `<div class="cadre" id="trStuCadre"><iframe id="trStuIframe" title="Canevas d’édition du thème" src="${trStuE(url)}"></iframe></div>
    <p class="tr-admin-muted" style="font-size:11px;margin:8px 0 0;text-align:center">Cliquez pour sélectionner · double-clic pour modifier un texte · glissez des éléments depuis le panneau · le bouton + ajoute une section · données ${trLab.apercu.source === 'restaurant' && trLab.apercu.slug ? `du restaurant « ${trStuE(trLab.apercu.slug)} »` : 'de démonstration'} · commandes désactivées.</p>`;
  trStuDimensionner();
}
function trStuRechargerCanevas() { trStuMajCanevas(); }
function trStuDimensionner() {
  const z = document.getElementById('trStuZone'), c = document.getElementById('trStuCadre'); if (!z || !c) return;
  const w = TR_STU_LARGEURS[trStu.appareil], dispo = z.clientWidth - 20, k = Math.min(1, dispo / w);
  const h = Math.max(520, Math.round((window.innerHeight - 250) / k));
  c.style.width = w + 'px'; c.style.height = h + 'px'; c.style.transform = `scale(${k})`;
  c.style.marginLeft = k < 1 ? '0' : 'auto'; z.style.height = Math.round(h * k + 40) + 'px';
}
window.addEventListener('resize', () => { if (document.getElementById('trStuCadre')) trStuDimensionner(); });

/* --- panneau Éléments */
function trStuPanneauElements() {
  const q = trStu.recherche.toLowerCase(), groupes = {};
  const ordre = ['Structure', 'Base', 'Éléments interactifs', 'En-tête et navigation', 'Menu et produits', 'Commande', 'Restaurant', 'Pied de page', 'Avancé', 'Sections TerangaResto'];
  Object.values(TRB.widgets).forEach(w => { if (q && !(w.libelle + ' ' + w.groupe).toLowerCase().includes(q)) return; (groupes[w.groupe] = groupes[w.groupe] || []).push(w); });
  return `<input type="search" class="tr-admin-input" placeholder="Rechercher un élément" aria-label="Rechercher un élément" value="${trStuE(trStu.recherche)}" oninput="trStu.recherche=this.value;clearTimeout(window.__trStuR);window.__trStuR=setTimeout(()=>{trStuMajGauche();const i=document.querySelector('#trStuGauche input[type=search]');if(i){i.focus()}},250)" style="width:100%;box-sizing:border-box">
    ${ordre.filter(g => groupes[g]).map(g => `<div class="trstu-groupe-titre">${trStuE(g)}</div><div class="trstu-widgets">${groupes[g].map(w => `<div class="trstu-widget" draggable="true" tabindex="0" role="button" data-trb-glisser='${trStuE(JSON.stringify({type: w.type}))}' title="Glisser dans la page ou cliquer pour ajouter" onclick="trStuAjouterElement('${w.type}')" onkeydown="if(event.key==='Enter')trStuAjouterElement('${w.type}')">
      ${w.natif ? `<div class="trstu-picto"><i class="fa-solid ${trStuE(w.icone)}"></i></div>` : `<div class="trstu-vign trstu-vign-petit" data-mini="type:${trStuE(w.type)}" data-mini-largeur="900"></div>`}<span><i class="fa-solid ${trStuE(w.icone)}"></i> ${trStuE(w.libelle)}</span></div>`).join('')}</div>`).join('') || '<div class="trstu-vide">Aucun élément ne correspond.</div>'}
    <p class="tr-admin-muted" style="font-size:10.5px;margin-top:12px">Chaque vignette est un vrai rendu de l’élément. « Menu et produits » affiche les produits réels du restaurant qui utilise le thème (démonstration ici). Les « Sections TerangaResto » reprennent les sections d’origine (panier, commande, avis réels).</p>`;
}
function trStuActiverGlisserPalette(el) {
  el.querySelectorAll('[data-trb-glisser]').forEach(x => x.addEventListener('dragstart', ev => {
    ev.dataTransfer.setData('application/x-trb', x.dataset.trbGlisser); ev.dataTransfer.effectAllowed = 'copy';
  }));
}
function trStuAjouterElement(type) {
  const n = trStuNouveau(type); if (!n) return;
  const r = trStu.sel && trStuTrouver(trStu.sel);
  trStuModifier(() => {
    if (r && trStuAccepte(r.noeud) && type !== 'section') trStuInserer(n, r.noeud.id);
    else if (r) trStuInserer(n, r.parent ? r.parent.id : null, r.index + 1);
    else trStuInserer(n, null);
    trStu.sel = n.id;
  });
  trStuPoster({type: 'trb-selectionner', id: n.id, defiler: true});
}

/* --- PLUS entre les sections */
async function trStuAjouterSection(index) {
  trStu.indexAjout = index;
  const ress = await trLabRpc('tr_admin_theme_ressources', {p_bibliotheque: null, p_taille: 200}).catch(() => ({lignes: []}));
  const parBiblio = b => (ress.lignes || []).filter(x => x.bibliotheque === b);
  const carte = (titre, aide, action) => `<button type="button" onclick="${action}"><strong>${trStuE(titre)}</strong><small>${trStuE(aide)}</small></button>`;
  const vierges = [['1', 'Section vierge', 'Une colonne, à remplir librement'], ['2', 'Deux colonnes', 'Texte et image côte à côte'], ['3', 'Trois colonnes', 'Cartes, avantages, services'], ['4', 'Quatre colonnes', 'Grille compacte']];
  trLabModale(`<h3 style="margin:0 0 4px">Ajouter une section ici</h3><p class="tr-admin-muted" style="margin:0 0 12px;font-size:12px">La section sera insérée exactement à cet endroit (position ${index + 1}).</p>
    <div class="trstu-groupe-titre">Section vierge</div><div class="trstu-choix">${vierges.map(([n, t, a]) => carte(t, a, `trStuInsererVierge(${n})`)).join('')}${carte('Section de code', 'HTML, CSS et JavaScript isolé', 'trStuInsererCode()')}</div>
    ${[['section', 'Sections de la bibliothèque'], ['modele', 'Modèles de pages (ajoute toutes leurs sections)'], ['composant', 'Composants personnalisés']].map(([b, t]) => parBiblio(b).length ? `<div class="trstu-groupe-titre">${t}</div><div class="trstu-choix">${parBiblio(b).map(x => carte(x.nom, (x.categorie ? x.categorie + ' · ' : '') + (x.origine === 'systeme' ? 'TerangaResto' : x.origine === 'ia' ? 'Créée avec l’IA' : 'Personnalisée'), `trStuInsererRessource('${x.id}')`)).join('')}</div>` : '').join('')}
    <div class="trstu-groupe-titre">Modèles de la bibliothèque visuelle</div>
    <div class="trlab-barre" style="margin:0 0 6px"><select class="tr-admin-select" aria-label="Catégorie de modèles" onchange="trStuPlusModeles(this.value)">${((window.TR_STU_PROPOSITIONS || {}).categories || []).map(c => `<option>${trStuE(c)}</option>`).join('')}</select></div>
    <div id="trStuPlusModeles" class="trstu-modeles" style="max-height:340px;overflow:auto"></div>
    ${trStuDejaCrees().length ? `<div class="trstu-groupe-titre">Déjà créé dans ce thème (copie)</div><div class="trstu-choix">${trStuDejaCrees().map(x => carte(x.nom, x.page, `trStuInsererCopie('${x.id}')`)).join('')}</div>` : ''}
    <div class="trstu-groupe-titre">Sections TerangaResto (fonctionnement d’origine)</div><div class="trstu-choix">${Object.values(TRB.widgets).filter(w => w.natif).map(w => carte(w.libelle, 'Section existante du site', `trStuInsererType('${w.type}')`)).join('')}</div>
    <div class="trlab-barre" style="justify-content:flex-end;margin-top:12px"><button type="button" class="tr-admin-btn tr-admin-btn-light" onclick="trLabFermerModale()">Annuler</button></div>`);
  document.querySelector('#trLabModale > div').classList.add('trstu-modale-large');
  if (window.TR_STU_PROPOSITIONS) trStuPlusModeles(TR_STU_PROPOSITIONS.categories[0]);
}
function trStuPlusModeles(cat) {
  const z = document.getElementById('trStuPlusModeles'); if (!z || !window.TR_STU_PROPOSITIONS) return;
  z.innerHTML = TR_STU_PROPOSITIONS.propositions.filter(p => p.categorie === cat).map(p => `<div class="trstu-modele"><div class="trstu-vign" data-mini="prop:${trStuE(p.id)}"></div><div class="trstu-modele-act"><strong style="font-size:12px">${trStuE(p.nom)}</strong><button type="button" class="trstu-mini" onclick="trStuInsererPropositionIci('${trStuE(p.id)}')"><i class="fa-solid fa-plus"></i> Insérer ici</button></div></div>`).join('');
  trStuMiniatures(z);
}
function trStuInsererPropositionIci(id) {
  const p = trStuProposition(id); if (!p) return;
  const n = trStuEnveloppe(TRB.cloner(p.noeud)); TRB.parcourir([n], x => { x.id = TRB.nouvelId(x.type.slice(0, 2)); });
  trLabFermerModale(); trStuModifier(() => { trStuSections().splice(trStu.indexAjout, 0, n); trStu.sel = n.id; }, 'Modèle « ' + p.nom + ' »');
}
function trStuDejaCrees() {
  const l = []; trStuPages().forEach(pg => (pg.sections || []).forEach(sec => l.push({id: sec.id, nom: (sec.props && sec.props.nom) || ((sec.children || [])[0] && (TRB.widgets[sec.children[0].type] || {}).libelle) || 'Section', page: 'Page « ' + pg.nom + ' »'})));
  return l.slice(0, 40);
}
function trStuInsererCopie(id) {
  const r = trStuTrouver(id); let src = r && r.noeud;
  if (!src) trStuPages().forEach(pg => TRB.parcourir(pg.sections, x => { if (x.id === id) src = x; }));
  if (!src) return;
  const n = TRB.cloner(src); TRB.parcourir([n], x => { x.id = TRB.nouvelId(x.type.slice(0, 2)); });
  trLabFermerModale(); trStuModifier(() => { trStuSections().splice(trStu.indexAjout, 0, n); trStu.sel = n.id; }, 'Copie d’une section');
}
function trStuInsererVierge(n) {
  const s = TRB.nouveauNoeud('section');
  if (n > 1) { const c = TRB.nouveauNoeud('colonnes'); c.props.colonnes = {d: n, t: Math.min(n, 2), m: 1}; c.children = Array.from({length: n}, () => Object.assign(TRB.nouveauNoeud('conteneur'), {children: []})); s.children = [c]; }
  trLabFermerModale(); trStuModifier(() => { trStuSections().splice(trStu.indexAjout, 0, s); trStu.sel = s.id; });
}
function trStuInsererType(type) { const n = trStuEnveloppe(trStuNouveau(type)); trLabFermerModale(); trStuModifier(() => { trStuSections().splice(trStu.indexAjout, 0, n); trStu.sel = n.id; }); }
function trStuInsererCode() { const s = TRB.nouveauNoeud('section'), c = TRB.nouveauNoeud('code'); s.children = [c]; trLabFermerModale(); trStuModifier(() => { trStuSections().splice(trStu.indexAjout, 0, s); trStu.sel = c.id; }); setTimeout(() => trStuEditeurCode(c.id), 60); }
async function trStuInsererRessource(id) {
  const noeuds = await trStuNoeudsRessource(id); trLabFermerModale(); if (!noeuds.length) return;
  trStuModifier(() => { noeuds.forEach((n, k) => trStuSections().splice(trStu.indexAjout + k, 0, trStuEnveloppe(n))); trStu.sel = noeuds[0].id; });
}
async function trStuNoeudsRessource(id) {
  try {
    let r = (trStu.biblio.lignes || []).find(x => x.id === id);
    if (!r || !r.contenu) { const l = await trLabRpc('tr_admin_theme_ressources', {p_bibliotheque: null, p_taille: 200}); r = (l.lignes || []).find(x => x.id === id); }
    if (!r) throw new Error('Ressource introuvable.');
    const c = r.contenu || {};
    if (Array.isArray(c.sections)) return c.sections.map(n => TRB.cloner(n));
    if (c.noeud) return [TRB.cloner(c.noeud)];
    if (c.url) { const n = TRB.nouveauNoeud('image'); n.props.src = c.url; n.props.alt = r.nom; return [n]; }
    if (c.tokens) { trStuAppliquerJetons(c.tokens, r.nom); return []; }
    if (c.anim && trStu.sel) { const t = trStuTrouver(trStu.sel); if (t) trStuModifier(() => { t.noeud.anim = JSON.parse(JSON.stringify(c.anim)); }); return []; }
    trAdminSetNotice('Cette ressource ne s’insère pas dans la page (palette, style ou animation : utilisez « Appliquer »).', true); return [];
  } catch (e) { trAdminSetNotice(e.message, true); return []; }
}
function trStuAppliquerJetons(tokens, nom) {
  trStuModifier(() => { const d = trStuDef(); d.tokens = Object.assign({}, d.tokens || {}, tokens); });
  trAdminSetNotice(`« ${nom} » appliqué aux styles globaux du thème.`, false);
}

/* --- panneau Bibliothèque (dans le Studio) */
async function trStuChargerBiblio() {
  trStu.biblio.charge = true; trStu.biblio.enCours = true;
  try {
    const trousse = ((trLab.studio.def || {}).trousse || {}).ressources || [];
    const ids = trStu.biblio.trousse ? trousse.map(x => x.id) : null;
    if (ids && !ids.length) { trStu.biblio.lignes = []; } else {
      const l = trStu.biblio.type === 'perso'
        ? {lignes: (await Promise.all(['section', 'composant', 'modele'].map(b => trLabRpc('tr_admin_theme_ressources', {p_bibliotheque: b, p_recherche: trStu.biblio.q || null, p_taille: 200, p_studio: true, p_ids: ids})))).flatMap(x => x.lignes || [])}
        : await trLabRpc('tr_admin_theme_ressources', {p_bibliotheque: trStu.biblio.type === 'tout' ? null : (trStu.biblio.type || null), p_recherche: trStu.biblio.q || null, p_taille: 150, p_studio: true, p_ids: ids});
      trStu.biblio.lignes = (l.lignes || []).filter(x => trStu.biblio.type !== 'perso' || (x.origine !== 'systeme' && ['section', 'composant', 'modele'].includes(x.bibliotheque)));
    }
  }
  catch (e) { trStu.biblio.lignes = []; trStu.biblio.erreur = e.code === 'MIGRATION_ABSENTE' ? 'Bibliothèque non installée sur le serveur.' : e.message; }
  trStu.biblio.enCours = false;
  if (trStu.panneau === 'composants') trStuMajGauche();
}
function trStuPanneauBiblio() {
  const b = trStu.biblio;
  const types = [['section', 'Sections'], ['modele', 'Pages complètes'], ['composant', 'Composants'], ['perso', 'Mes créations'], ['animation', 'Animations'], ['palette', 'Palettes'], ['typographie', 'Typographies'], ['style', 'Styles'], ['media', 'Médias'], ['tout', 'Tout']];
  const lignes = b.lignes;
  const action = x => ['palette', 'typographie'].includes(x.bibliotheque) ? `<button type="button" class="trstu-mini" onclick="trStuAppliquerRessource('${x.id}')">Appliquer</button>`
    : x.bibliotheque === 'animation' ? `<button type="button" class="trstu-mini" ${trStu.sel ? '' : 'disabled title="Sélectionnez d’abord un élément"'} onclick="trStuAppliquerRessource('${x.id}')">Appliquer à la sélection</button>`
    : x.bibliotheque === 'style' ? `<button type="button" class="trstu-mini" ${trStu.sel ? '' : 'disabled title="Sélectionnez d’abord un élément"'} onclick="trStuAppliquerRessource('${x.id}')">Appliquer à la sélection</button>`
    : `<button type="button" class="trstu-mini" onclick="trStuInsererRessourceSel('${x.id}')">Insérer</button>`;
  const glissable = x => !['palette', 'typographie', 'animation', 'style'].includes(x.bibliotheque);
  const vignette = x => x.bibliotheque === 'palette' && x.contenu && x.contenu.tokens ? `<div style="display:flex;gap:2px;margin:4px 0">${['primary', 'secondary', 'dark', 'lightBg', 'cardBg'].map(k => x.contenu.tokens[k] ? `<span style="flex:1;height:14px;border-radius:3px;background:${trStuE(x.contenu.tokens[k])}"></span>` : '').join('')}</div>`
    : x.bibliotheque === 'typographie' && x.contenu && x.contenu.tokens ? `<div style="font-family:'${trStuE(x.contenu.tokens.fontHeading || '')}',serif;font-size:15px;margin:3px 0">Aa · ${trStuE(x.contenu.tokens.fontHeading || '')}</div>`
    : x.bibliotheque === 'media' && x.apercu ? `<img src="${trStuE(x.apercu)}" alt="" style="width:100%;height:80px;object-fit:cover;border-radius:6px;margin:4px 0">` : '';
  const nbTrousse = (((trLab.studio.def || {}).trousse || {}).ressources || []).length;
  return `<div class="trstu-seg"><button type="button" class="${b.trousse ? '' : 'actif'}" onclick="trStu.biblio.trousse=false;trStu.biblio.lignes=null;trStuChargerBiblio()">Toute la bibliothèque</button><button type="button" class="${b.trousse ? 'actif' : ''}" onclick="trStu.biblio.trousse=true;trStu.biblio.lignes=null;trStuChargerBiblio()">Trousse du thème (${nbTrousse})</button></div>
    <select class="tr-admin-select" aria-label="Bibliothèque" style="width:100%;margin-bottom:6px" onchange="trStu.biblio.type=this.value;trStu.biblio.lignes=null;trStuChargerBiblio()">${types.map(([v, l]) => `<option value="${v}" ${b.type === v ? 'selected' : ''}>${l}</option>`).join('')}</select>
    <input type="search" class="tr-admin-input" placeholder="Rechercher" aria-label="Rechercher dans la bibliothèque" value="${trStuE(b.q)}" style="width:100%;box-sizing:border-box;margin-bottom:8px" onkeydown="if(event.key==='Enter'){trStu.biblio.q=this.value;trStuChargerBiblio()}">
    ${trStu.sel && ['section', 'composant', 'perso'].includes(b.type) ? `<button type="button" class="tr-admin-btn tr-admin-btn-light" style="width:100%;margin-bottom:8px" onclick="trStuEnregistrerDansBiblio('${b.type === 'perso' ? 'composant' : b.type}')">Enregistrer la sélection comme ${b.type === 'section' ? 'section' : 'composant'}</button>` : ''}
    ${lignes == null ? '<div class="trstu-vide">Chargement…</div>' : b.erreur ? `<div class="trstu-vide">${trStuE(b.erreur)}</div>` : lignes.length ? lignes.map(x => `<div class="trstu-ress" ${glissable(x) ? `draggable="true" data-trb-glisser='${trStuE(JSON.stringify({ressource: x.id}))}'` : ''}>
      ${['section', 'modele', 'composant'].includes(x.bibliotheque) ? `<div class="trstu-vign" data-mini="ress:${trStuE(x.id)}"></div>` : ''}
      <strong>${x.favori ? '★ ' : ''}${trStuE(x.nom)}</strong><small>${trStuE(x.categorie || '')}${x.origine === 'systeme' ? ' · TerangaResto' : x.origine === 'ia' ? ' · IA' : ''}</small>${vignette(x)}
      ${x.description ? `<small style="display:block;margin-top:3px">${trStuE(x.description.slice(0, 110))}</small>` : ''}<div style="margin-top:6px;display:flex;gap:4px;justify-content:flex-end">${action(x)}</div></div>`).join('')
      : `<div class="trstu-vide">${b.trousse ? 'La trousse de ce thème est vide : ajoutez-y des ressources depuis la rubrique Bibliothèque (sélection multiple → « Ajouter à la trousse »).' : 'Cette bibliothèque est vide.'}${['section', 'composant', 'perso'].includes(b.type) && !b.trousse ? ' Sélectionnez un élément de la page puis « Enregistrer la sélection » pour l’y ajouter.' : ''}</div>`}
    <p class="tr-admin-muted" style="font-size:10.5px">Glissez une section, un modèle ou un composant dans la page. La bibliothèque complète (recherche, favoris, versions, archives) est dans la rubrique Bibliothèque.</p>`;
}
async function trStuInsererRessourceSel(id) {
  const noeuds = await trStuNoeudsRessource(id); if (!noeuds.length) return;
  const r = trStu.sel && trStuTrouver(trStu.sel);
  trStuModifier(() => { noeuds.forEach((n, k) => { if (r) { const racine = n.type === 'section' ? trStuAncetreRacine(r.noeud.id) : r; trStuInserer(n, n.type === 'section' ? null : (r.parent ? r.parent.id : null), (n.type === 'section' ? racine.index : r.index) + 1 + k); } else trStuInserer(n, null); }); trStu.sel = noeuds[0].id; });
}
async function trStuAppliquerRessource(id) {
  const x = (trStu.biblio.lignes || []).find(r => r.id === id); if (!x) return;
  const c = x.contenu || {};
  if (c.tokens) { trStuAppliquerJetons(c.tokens, x.nom); return; }
  const t = trStu.sel && trStuTrouver(trStu.sel); if (!t) { trAdminSetNotice('Sélectionnez d’abord un élément.', true); return; }
  if (c.anim) trStuModifier(() => { t.noeud.anim = JSON.parse(JSON.stringify(c.anim)); });
  else if (c.styles) trStuModifier(() => { t.noeud.styles = Object.assign({d: {}, t: {}, m: {}}, t.noeud.styles || {}); ['d', 't', 'm'].forEach(k => Object.assign(t.noeud.styles[k], (c.styles || {})[k] || {})); });
}
async function trStuEnregistrerDansBiblio(type) {
  const r = trStu.sel && trStuTrouver(trStu.sel); if (!r) return;
  let n = r.noeud;
  if (type === 'section' && n.type !== 'section') { const racine = trStuAncetreRacine(n.id); if (racine && confirm('Enregistrer la section entière qui contient cet élément ?')) n = racine.noeud; else if (n.type !== 'section') n = trStuEnveloppe(JSON.parse(JSON.stringify(n))); }
  const nom = prompt('Nom dans la bibliothèque :', (n.props && n.props.nom) || (TRB.widgets[n.type] || {}).libelle || 'Ma section'); if (!nom || !nom.trim()) return;
  const categorie = prompt('Catégorie (facultatif) :', '') || '';
  try {
    await trLabAction('tr_admin_theme_ressource_enregistrer', {p_id: null, p_valeurs: {bibliotheque: type, nom: nom.trim(), categorie: categorie.trim().slice(0, 40), contenu: {noeud: JSON.parse(JSON.stringify(n))}}}, 'Ajouté à la bibliothèque.');
    trStu.biblio.type = type; trStu.biblio.lignes = null; void trStuChargerBiblio();
  } catch (e) {}
}

/* --- panneau Calques */
function trStuPanneauCalques() {
  const nomDe = n => (n.props && (n.props.nom || (typeof n.props.texte === 'string' && n.props.texte.slice(0, 30)))) || (TRB.widgets[n.type] || {}).libelle || n.type;
  const rec = liste => `<ul>${liste.map(n => { const m = n.masque && n.masque.d && n.masque.t && n.masque.m; return `<li><div class="trstu-calque ${trStu.sel === n.id ? 'sel' : ''} ${m ? 'masque' : ''}" draggable="${n.verrou ? 'false' : 'true'}" data-id="${trStuE(n.id)}" data-conteneur="${trStuAccepte(n) ? 1 : 0}" onclick="trStuChoisir('${trStuE(n.id)}')">
      <i class="fa-solid ${trStuE((TRB.widgets[n.type] || {}).icone || 'fa-square')}" style="width:14px;color:#777"></i><span class="nom">${trStuE(nomDe(n))}</span>
      <button type="button" title="${m ? 'Afficher' : 'Masquer'}" aria-label="${m ? 'Afficher' : 'Masquer'}" onclick="event.stopPropagation();trStuCommande('masquer','${trStuE(n.id)}')"><i class="fa-solid ${m ? 'fa-eye-slash' : 'fa-eye'}"></i></button>
      <button type="button" title="${n.verrou ? 'Déverrouiller' : 'Verrouiller'}" aria-label="${n.verrou ? 'Déverrouiller' : 'Verrouiller'}" onclick="event.stopPropagation();trStuCommande('verrouiller','${trStuE(n.id)}')"><i class="fa-solid ${n.verrou ? 'fa-lock' : 'fa-lock-open'}"></i></button></div>
      ${Array.isArray(n.children) && n.children.length ? rec(n.children) : ''}</li>`; }).join('')}</ul>`;
  return `<div class="trstu-calques">${trStuSections().length ? rec(trStuSections()) : '<div class="trstu-vide">Page vide.</div>'}</div><p class="tr-admin-muted" style="font-size:10.5px;margin-top:8px">Glissez un calque pour le déplacer (au-dessus, en dessous, ou au milieu d’un conteneur pour l’y placer).</p>`;
}
function trStuChoisir(id) { trStu.sel = id; trStuMajCalques(); trStuMajReglages(); trStuPoster({type: 'trb-selectionner', id, defiler: true}); }
function trStuActiverGlisserCalques(el) {
  let source = null;
  const nettoyer = () => el.querySelectorAll('.trstu-calque').forEach(x => x.classList.remove('cible-avant', 'cible-apres', 'cible-dans'));
  const zone = (row, ev) => { const r = row.getBoundingClientRect(), y = ev.clientY - r.top; if (row.dataset.conteneur === '1' && y > r.height * 0.3 && y < r.height * 0.7) return 'dans'; return y < r.height / 2 ? 'avant' : 'apres'; };
  el.querySelectorAll('.trstu-calque').forEach(row => {
    row.addEventListener('dragstart', ev => { source = row.dataset.id; ev.dataTransfer.effectAllowed = 'move'; try { ev.dataTransfer.setData('text/plain', source); } catch (e) {} });
    row.addEventListener('dragover', ev => { if (!source) return; ev.preventDefault(); nettoyer(); row.classList.add('cible-' + zone(row, ev)); });
    row.addEventListener('dragleave', nettoyer);
    row.addEventListener('drop', ev => {
      ev.preventDefault(); nettoyer(); if (!source || source === row.dataset.id) return;
      const z = zone(row, ev), cible = trStuTrouver(row.dataset.id); if (!cible) return;
      const src = source; source = null;
      if (z === 'dans') trStuModifier(() => trStuDeplacerVers(src, cible.noeud.id, (cible.noeud.children || []).length));
      else trStuModifier(() => trStuDeplacerVers(src, cible.parent ? cible.parent.id : null, cible.index + (z === 'apres' ? 1 : 0)));
    });
    row.addEventListener('dragend', () => { source = null; nettoyer(); });
  });
}

/* --- panneau Styles globaux */
function trStuPanneauGlobal() {
  const d = trStuDef(), t = d.tokens || {}, polices = [['', 'Par défaut'], ...TR_THEME_POLICES.map(p => [p, p])];
  const anim = (d.animations && d.animations.css) || '';
  return `<div class="trstu-groupe-titre">Couleurs du thème</div><div class="trlab-champs">${[['primary', 'Principale'], ['primaryHover', 'Principale (survol)'], ['secondary', 'Secondaire'], ['dark', 'Sombre'], ['lightBg', 'Fond de page'], ['cardBg', 'Fond des cartes'], ['textMain', 'Texte'], ['textMuted', 'Texte secondaire'], ['border', 'Bordures'], ['headerBg', 'En-tête TerangaResto : fond'], ['headerText', 'En-tête TerangaResto : texte'], ['footerBg', 'Pied TerangaResto : fond'], ['footerText', 'Pied TerangaResto : texte']].map(([k, l]) => trLabCouleurChamp(k, l)).join('')}</div>
    <div class="trstu-groupe-titre">Typographie</div><div class="trlab-champs"><div class="trlab-champ"><label>Police des titres</label>${trLabSel('tokens.fontHeading', polices, t.fontHeading)}</div><div class="trlab-champ"><label>Police du texte</label>${trLabSel('tokens.fontBody', polices, t.fontBody)}</div>
      <div class="trlab-champ"><label>Police des boutons</label>${trStuSelJeton('fontButton', polices, t.fontButton)}</div>
      <div class="trlab-champ"><label>Taille du texte</label>${trStuSelJeton('tailleTexte', [['', 'Par défaut'], ...[14, 15, 16, 17, 18, 19, 20].map(x => [x + 'px', x + ' px'])], t.tailleTexte)}</div>
      <div class="trlab-champ"><label>Hauteur de ligne</label>${trStuSelJeton('interligne', [['', 'Par défaut'], ...['1.3', '1.45', '1.6', '1.75', '1.9'].map(x => [x, x])], t.interligne)}</div>
      <div class="trlab-champ"><label>Graisse des titres</label>${trStuSelJeton('graisseTitres', [['', 'Par défaut'], ['400', 'Normale'], ['600', 'Semi-grasse'], ['700', 'Grasse'], ['800', 'Très grasse'], ['900', 'Noire']], t.graisseTitres)}</div>
      <div class="trlab-champ"><label>Espacement des titres</label>${trStuSelJeton('espacementTitres', [['', 'Normal'], ['-2px', 'Serré'], ['-1px', 'Légèrement serré'], ['1px', 'Aéré'], ['3px', 'Très aéré']], t.espacementTitres)}</div>
      <div class="trlab-champ"><label>Texte des boutons</label>${trStuSelJeton('casseBoutons', [['', 'Normal'], ['uppercase', 'MAJUSCULES']], t.casseBoutons)}</div></div>
    <button type="button" class="trstu-mini" style="margin-top:6px" onclick="trStuEnregistrerTypo()"><i class="fa-solid fa-bookmark"></i> Enregistrer cette association dans la bibliothèque</button>
    <div class="trstu-groupe-titre">Interactions du panier</div>${(() => { const pa = ((d.interactions || {}).panier) || {}; return `<div class="trlab-champs">
      <div class="trlab-champ"><label>Ouverture / fermeture</label>${trStuSelInter('ouverture', [['', 'Comportement d’origine'], ['glisser', 'Glissement'], ['fondu', 'Fondu'], ['zoom', 'Zoom']], pa.ouverture)}</div>
      <div class="trlab-champ"><label>Quand un produit est ajouté</label>${trStuSelInter('ajout', [['', 'Aucun effet'], ['rebond', 'Rebond de l’icône panier'], ['secousse', 'Secousse'], ['pulsation', 'Onde lumineuse']], pa.ajout)}</div>
      <div class="trlab-champ"><label>Confirmation visuelle</label>${trStuSelInter('confirmation', [['toast', 'Message « Ajouté au panier »'], ['aucune', 'Aucune']], pa.confirmation || (pa.ajout ? 'toast' : 'aucune'))}</div>
      <div class="trlab-champ"><label>Message</label><input class="tr-admin-input" maxlength="60" value="${trStuE(pa.message || '')}" placeholder="Ajouté au panier" onchange="trStuInter('message',this.value)"></div></div>
      <p class="tr-admin-muted" style="font-size:10.5px">Effets visibles sur le site publié (le panier et la commande d’origine restent inchangés).</p>`; })()}
    <div class="trstu-groupe-titre">Formes</div><div class="trlab-champs">${['radiusSm', 'radiusMd', 'radiusLg'].map((k, i) => `<div class="trlab-champ"><label>Arrondi ${['petit', 'moyen', 'grand'][i]}</label>${trLabSel('tokens.' + k, [['', 'Par défaut'], ...[0, 2, 4, 6, 8, 10, 12, 14, 16, 18, 20, 24, 28].map(n => [n + 'px', n + ' px'])], t[k])}</div>`).join('')}
      <div class="trlab-champ"><label>Boutons</label>${trLabSel('boutons.forme', [['pilule', 'Pilule'], ['arrondi', 'Arrondis'], ['carre', 'Carrés']], (d.boutons || {}).forme)}</div><div class="trlab-champ"><label>Ombres</label>${trLabSel('ombres', [['douces', 'Douces'], ['aucune', 'Aucune'], ['marquees', 'Marquées']], d.ombres)}</div>
      <div class="trlab-champ"><label>Animations TerangaResto</label>${trLabSel('animations.niveau', [['douces', 'Douces'], ['aucune', 'Aucune'], ['marquees', 'Marquées']], (d.animations || {}).niveau)}</div></div>
    <div class="trstu-groupe-titre">Animations personnalisées (@keyframes)</div>
    <textarea class="trstu-code" id="trStuKeyframes" style="min-height:140px" spellcheck="false" aria-label="Animations personnalisées" placeholder="@keyframes vague {\n  0% { transform: translateY(0) }\n  50% { transform: translateY(-12px) }\n  100% { transform: translateY(0) }\n}">${trStuE(anim)}</textarea>
    <div class="trstu-ligne" style="margin-top:6px"><button type="button" class="tr-admin-btn tr-admin-btn-light" onclick="trStuAppliquerKeyframes()">Vérifier et appliquer</button><span class="tr-admin-muted" id="trStuKfEtat" style="font-size:11px"></span></div>
    <p class="tr-admin-muted" style="font-size:10.5px">Chaque animation déclarée devient disponible dans l’onglet Animation de chaque élément (« Personnalisée : nom »). Le CSS est vérifié (aucune url externe non https, aucun @import, aucun javascript:) et désactivé pour les visiteurs qui demandent moins d’animations.</p>`;
}
function trStuSelJeton(cle, opts, val) { return `<select class="tr-admin-select" onchange="trStuJeton('${cle}',this.value)">${opts.map(([v, l]) => `<option value="${trStuE(v)}" ${String(v) === String(val || '') ? 'selected' : ''}>${trStuE(l)}</option>`).join('')}</select>`; }
function trStuJeton(cle, v) { trStuModifier(() => { const d = trStuDef(); d.tokens = Object.assign({}, d.tokens || {}); if (v) d.tokens[cle] = v; else delete d.tokens[cle]; }, 'Typographie'); }
function trStuSelInter(cle, opts, val) { return `<select class="tr-admin-select" onchange="trStuInter('${cle}',this.value)">${opts.map(([v, l]) => `<option value="${trStuE(v)}" ${String(v) === String(val || '') ? 'selected' : ''}>${trStuE(l)}</option>`).join('')}</select>`; }
function trStuInter(cle, v) { trStuModifier(() => { const d = trStuDef(); d.interactions = Object.assign({}, d.interactions || {}); d.interactions.panier = Object.assign({}, d.interactions.panier || {}); if (v) d.interactions.panier[cle] = String(v).slice(0, 60); else delete d.interactions.panier[cle]; }, 'Interactions du panier'); }
async function trStuEnregistrerTypo() {
  const t = trStuDef().tokens || {}, nom = prompt('Nom de cette association de polices :', `${t.fontHeading || 'Titres'} + ${t.fontBody || 'Texte'}`); if (!nom) return;
  const tokens = {}; ['fontHeading', 'fontBody', 'fontButton', 'tailleTexte', 'interligne', 'graisseTitres', 'espacementTitres', 'casseBoutons'].forEach(k => { if (t[k]) tokens[k] = t[k]; });
  try { await trLabAction('tr_admin_theme_ressource_enregistrer', {p_id: null, p_valeurs: {bibliotheque: 'typographie', nom, categorie: 'Mes associations', contenu: {tokens}}}, 'Association de polices enregistrée.'); } catch (e) {}
}
function trStuNomsKeyframes() { const css = ((trStuDef().animations || {}).css) || ''; return [...css.matchAll(/@keyframes\s+([A-Za-z][A-Za-z0-9_-]{0,40})/g)].map(m => m[1]); }
function trStuAppliquerKeyframes() {
  const v = document.getElementById('trStuKeyframes').value, etat = document.getElementById('trStuKfEtat');
  const err = trThemeCssInterdit(v) || (v.length > 20000 ? 'trop volumineux (20 Ko maximum)' : '') || ((v.match(/\{/g) || []).length !== (v.match(/\}/g) || []).length ? 'accolades non équilibrées' : '');
  if (v.trim() && !/@keyframes\s+[A-Za-z]/.test(v)) { etat.textContent = 'Aucun @keyframes trouvé.'; return; }
  if (err) { etat.textContent = 'Refusé : ' + err; return; }
  trStuModifier(() => { const d = trStuDef(); d.animations = Object.assign({}, d.animations || {}); if (v.trim()) d.animations.css = v; else delete d.animations.css; });
  etat.textContent = `${trStuNomsKeyframes().length} animation(s) disponible(s).`;
}
// Les champs v1 réutilisés (couleurs, polices…) passent par trLabMarquer : on le branche sur l'éditeur.
function trStuMarquerDepuisV1() { if (document.getElementById('trStuEditeur')) { trStuMemoriser(trStu.ombre || trStuInstantane()); trStuApresChangement({garderPanneaux: true}); return true; } return false; }

/* --- panneau IA (service réel uniquement) */
function trStuPanneauIa() {
  const ia = trStu.ia, types = [['section', 'Générer une section'], ['page', 'Générer une structure de page'], ['palette', 'Proposer une palette et des polices'], ['animation', 'Proposer des animations'],
    ['ameliorer', 'Améliorer la section sélectionnée'], ['mobile', 'Adapter la sélection au téléphone'], ['variante', 'Créer une variante de la sélection'], ['idees', 'Idées de mise en page']];
  return `<p class="tr-admin-muted" style="font-size:11.5px;margin-top:0">Assistance par un modèle de langage réel (fonction serveur « theme-studio-ia »). Chaque proposition est vérifiée, prévisualisée et modifiable avant insertion. Rien n’est inséré automatiquement.</p>
    <div class="trstu-champ"><label for="trStuIaType">Demande</label><select id="trStuIaType" onchange="trStu.ia.type=this.value">${types.map(([v, l]) => `<option value="${v}" ${ia.type === v ? 'selected' : ''}>${l}</option>`).join('')}</select></div>
    <div class="trstu-champ"><label for="trStuIaTexte">Décrivez ce que vous voulez</label><textarea id="trStuIaTexte" maxlength="1500" placeholder="Ex. : une section « Notre histoire » chaleureuse avec une grande photo à gauche, un titre élégant et un bouton vers le menu" oninput="trStu.ia.demande=this.value">${trStuE(ia.demande)}</textarea></div>
    <button type="button" class="tr-admin-btn tr-admin-btn-gold" style="width:100%" ${ia.enCours ? 'disabled' : ''} onclick="trStuDemanderIa()">${ia.enCours ? 'Génération en cours…' : 'Générer une proposition'}</button>
    ${ia.restant != null ? `<p class="tr-admin-muted" style="font-size:11px">Demandes restantes aujourd’hui : ${ia.restant}</p>` : ''}
    ${ia.erreur ? `<div class="tr-admin-callout" style="margin-top:8px;font-size:12px">${trStuE(ia.erreur)}</div>` : ''}`;
}
async function trStuDemanderIa() {
  const ia = trStu.ia; ia.erreur = null;
  if (!ia.demande.trim() && !['palette', 'mobile', 'ameliorer', 'variante'].includes(ia.type)) { ia.erreur = 'Décrivez votre demande.'; trStuMajGauche(); return; }
  const sel = trStu.sel && trStuTrouver(trStu.sel);
  if (['ameliorer', 'mobile', 'variante'].includes(ia.type) && !sel) { ia.erreur = 'Sélectionnez d’abord un élément ou une section dans la page.'; trStuMajGauche(); return; }
  ia.enCours = true; trStuMajGauche();
  try {
    const {data, error} = await supabaseClient.functions.invoke('theme-studio-ia', {body: {type: ia.type, demande: ia.demande.slice(0, 1500),
      contexte: {tokens: trStuDef().tokens || {}, selection: sel ? sel.noeud : null, types: Object.keys(TRB.widgets), animations: trStuNomsKeyframes()}}});
    if (error) {
      let msg = error.message || 'Service indisponible';
      try { const corps = error.context && typeof error.context.json === 'function' ? await error.context.json() : null; if (corps && corps.erreur) msg = corps.erreur; } catch (e) {}
      if (/Failed to send|not found|404/i.test(msg)) msg = 'Le service d’assistance IA n’est pas disponible (fonction serveur non déployée ou injoignable). Aucune proposition n’est simulée.';
      throw new Error(msg);
    }
    if (!data || data.ok !== true || !data.resultat || typeof data.resultat !== 'object') throw new Error((data && data.erreur) || 'Le service d’assistance IA n’a pas renvoyé de proposition exploitable. Aucune proposition n’est simulée.');
    ia.restant = data.restant; ia.resultat = data.resultat; trStuPropositionIa(data.resultat);
  } catch (e) { ia.erreur = e.message; }
  ia.enCours = false; trStuMajGauche();
}
function trStuNettoyerProposition(n) { // n'accepte que des types connus et réattribue les identifiants
  if (!n || typeof n !== 'object' || !TRB.widgets[n.type]) return null;
  const c = {id: TRB.nouvelId(n.type.slice(0, 2)), type: n.type, props: Object.assign(TRB.widgets[n.type].defauts(), typeof n.props === 'object' && n.props ? n.props : {}),
    styles: {d: Object.assign({}, (n.styles || {}).d), t: Object.assign({}, (n.styles || {}).t), m: Object.assign({}, (n.styles || {}).m)}};
  if (n.anim && typeof n.anim === 'object') c.anim = n.anim;
  if (typeof n.css === 'string' && !trThemeCssInterdit(n.css)) c.css = n.css;
  if (Array.isArray(n.children)) c.children = n.children.map(trStuNettoyerProposition).filter(Boolean);
  else if (trStuAccepte(c)) c.children = [];
  return c;
}
function trStuPropositionIa(res) {
  res = res || {};
  const noeuds = (Array.isArray(res.sections) ? res.sections : res.noeud ? [res.noeud] : []).map(trStuNettoyerProposition).filter(Boolean);
  trStu.ia.proposition = {noeuds, tokens: res.tokens && typeof res.tokens === 'object' ? res.tokens : null, anim: res.anim || null, keyframes: typeof res.keyframes === 'string' ? res.keyframes : '', idees: Array.isArray(res.idees) ? res.idees : null, explication: res.explication || ''};
  const p = trStu.ia.proposition;
  const json = JSON.stringify(p.noeuds.length ? p.noeuds : p.tokens || p.anim || p.idees || {}, null, 2);
  trLabModale(`<h3 style="margin:0 0 6px">Proposition de l’assistance IA</h3>${p.explication ? `<p class="tr-admin-muted" style="font-size:12.5px">${trStuE(p.explication)}</p>` : ''}
    ${p.idees ? `<ul style="font-size:13px">${p.idees.map(i => `<li>${trStuE(typeof i === 'string' ? i : JSON.stringify(i))}</li>`).join('')}</ul>` : `
    <div style="display:grid;grid-template-columns:minmax(0,1.3fr) minmax(0,1fr);gap:10px">
      <div><div class="trstu-groupe-titre">Aperçu</div><div class="trstu-apercu-ia"><div id="trStuIaApercu"></div></div></div>
      <div><div class="trstu-groupe-titre">Contenu (modifiable avant insertion)</div><textarea class="trstu-code" id="trStuIaJson" style="min-height:360px" spellcheck="false">${trStuE(json)}</textarea>
        <button type="button" class="tr-admin-btn tr-admin-btn-light" style="margin-top:6px" onclick="trStuIaRelire()">Mettre à jour l’aperçu</button></div></div>`}
    <div class="trlab-barre" style="justify-content:flex-end;margin-top:12px"><button type="button" class="tr-admin-btn tr-admin-btn-light" onclick="trLabFermerModale()">Fermer</button>
      ${p.noeuds.length ? `<button type="button" class="tr-admin-btn tr-admin-btn-light" onclick="trStuIaEnregistrer()">Enregistrer dans la bibliothèque</button><button type="button" class="tr-admin-btn tr-admin-btn-gold" onclick="trStuIaInserer()">Insérer dans la page</button>` : ''}
      ${p.tokens ? `<button type="button" class="tr-admin-btn tr-admin-btn-gold" onclick="trStuIaInserer()">Appliquer la palette</button>` : ''}
      ${p.anim ? `<button type="button" class="tr-admin-btn tr-admin-btn-gold" onclick="trStuIaInserer()">Appliquer à la sélection</button>` : ''}</div>`);
  document.querySelector('#trLabModale > div').classList.add('trstu-modale-large');
  trStuIaApercu();
}
function trStuIaApercu() {
  const el = document.getElementById('trStuIaApercu'), p = trStu.ia.proposition; if (!el || !p) return;
  if (p.noeuds.length) {
    const ombre = el.shadowRoot || el.attachShadow({mode: 'open'});
    const hote = document.createElement('div'); hote.id = 'trbPage';
    ombre.innerHTML = `<style>${TRB.cssBase()}${TRB.keyframes}:host{--primary:${(trStuDef().tokens || {}).primary || '#e63946'};font-family:system-ui,sans-serif}</style>`;
    ombre.appendChild(hote);
    const styleGlobal = document.getElementById('trbStyle'); const sauve = styleGlobal ? styleGlobal.textContent : null;
    TRB.rendre({page: {sections: p.noeuds.map(n => n.type === 'section' ? n : trStuEnveloppe(JSON.parse(JSON.stringify(n))))}, animations: {css: p.keyframes}}, hote, {editeur: false});
    const st = document.getElementById('trbStyle'); if (st) { const c = document.createElement('style'); c.textContent = st.textContent; ombre.appendChild(c); if (sauve === null) st.remove(); else st.textContent = sauve; }
  } else if (p.tokens) {
    el.innerHTML = `<div style="display:flex;gap:6px;padding:14px;flex-wrap:wrap">${Object.entries(p.tokens).map(([k, v]) => /^#/.test(v) ? `<div style="text-align:center;font-size:11px"><div style="width:58px;height:44px;border-radius:8px;background:${trStuE(v)};border:1px solid #ddd"></div>${trStuE(k)}</div>` : `<div style="font-size:12px;padding:6px">${trStuE(k)} : <strong>${trStuE(v)}</strong></div>`).join('')}</div>`;
  } else if (p.anim) el.innerHTML = `<pre style="padding:10px;font-size:11px">${trStuE(JSON.stringify(p.anim, null, 2))}</pre>`;
}
function trStuIaRelire() {
  const p = trStu.ia.proposition; let v;
  try { v = JSON.parse(document.getElementById('trStuIaJson').value); } catch (e) { trAdminSetNotice('JSON invalide : ' + e.message, true); return false; }
  if (p.noeuds.length) { p.noeuds = (Array.isArray(v) ? v : [v]).map(trStuNettoyerProposition).filter(Boolean); if (!p.noeuds.length) { trAdminSetNotice('Aucun élément reconnu.', true); return false; } }
  else if (p.tokens) p.tokens = v; else if (p.anim) p.anim = v;
  trStuIaApercu(); return true;
}
function trStuIaInserer() {
  if (document.getElementById('trStuIaJson') && !trStuIaRelire()) return;
  const p = trStu.ia.proposition; trLabFermerModale();
  if (p.noeuds.length) {
    const r = trStu.sel && trStuTrouver(trStu.sel);
    if (['ameliorer', 'mobile', 'variante'].includes(trStu.ia.type) && r && confirm(trStu.ia.type === 'variante' ? 'Insérer la variante après la sélection ? (OK) — Annuler pour remplacer la sélection.' : 'Remplacer la sélection par la proposition ? (Annuler = insérer après)')) {
      if (trStu.ia.type === 'variante') trStuModifier(() => { p.noeuds.forEach((n, k) => r.liste.splice(r.index + 1 + k, 0, r.parent ? n : trStuEnveloppe(n))); trStu.sel = p.noeuds[0].id; });
      else trStuModifier(() => { r.liste.splice(r.index, 1, ...p.noeuds.map(n => r.parent ? n : trStuEnveloppe(n))); trStu.sel = p.noeuds[0].id; });
    } else {
      const racine = r ? trStuAncetreRacine(r.noeud.id) : null, i = racine ? racine.index + 1 : trStuSections().length;
      trStuModifier(() => { p.noeuds.forEach((n, k) => trStuSections().splice(i + k, 0, trStuEnveloppe(n))); if (p.keyframes && !trThemeCssInterdit(p.keyframes)) { const d = trStuDef(); d.animations = Object.assign({}, d.animations || {}); d.animations.css = ((d.animations.css || '') + '\n' + p.keyframes).trim(); } trStu.sel = p.noeuds[0].id; });
    }
  } else if (p.tokens) trStuAppliquerJetons(p.tokens, 'Palette proposée');
  else if (p.anim) { const r = trStu.sel && trStuTrouver(trStu.sel); if (!r) { trAdminSetNotice('Sélectionnez un élément.', true); return; } trStuModifier(() => { r.noeud.anim = p.anim; }); }
}
async function trStuIaEnregistrer() {
  if (document.getElementById('trStuIaJson') && !trStuIaRelire()) return;
  const p = trStu.ia.proposition, nom = prompt('Nom dans la bibliothèque :', 'Section IA'); if (!nom) return;
  const sections = p.noeuds.map(n => n.type === 'section' ? n : trStuEnveloppe(n));
  try { await trLabAction('tr_admin_theme_ressource_enregistrer', {p_id: null, p_valeurs: {bibliotheque: sections.length > 1 ? 'modele' : 'section', nom, categorie: 'IA', origine: 'ia', contenu: sections.length > 1 ? {sections} : {noeud: sections[0]}}}, 'Proposition ajoutée à la bibliothèque.'); trStu.biblio.lignes = null; trStu.biblio.charge = false; } catch (e) {}
}

/* ------------------------------------------------------------------ panneau de réglages (droite) */
function trStuMajReglages() {
  const el = document.getElementById('trStuDroite'); if (!el) return;
  const r = trStu.sel && trStuTrouver(trStu.sel);
  if (r && trStu.selAffichee !== trStu.sel) trStu.vueEdition = true; trStu.selAffichee = r ? trStu.sel : null;
  { const g = document.getElementById('trStuPanneauG'); if (g) g.classList.toggle('trstu-edition', !!r && trStu.vueEdition !== false); }
  if (!r) { el.innerHTML = `<div class="trstu-vide"><i class="fa-solid fa-arrow-pointer" style="font-size:26px;margin-bottom:8px;display:block"></i>Sélectionnez un élément dans la page ou dans les calques pour modifier son contenu, son style et ses animations.<br><br><strong>${trStuSections().length}</strong> section(s) dans la page.</div>`; return; }
  const n = r.noeud, w = TRB.widgets[n.type] || {libelle: n.type, champs: []};
  const onglets = [['contenu', 'Contenu'], ['style', 'Style'], ['avance', 'Avancé'], ['animation', 'Animation']];
  const corps = trStu.reglages === 'style' ? trStuOngletStyle(n) : trStu.reglages === 'avance' ? trStuOngletAvance(n) : trStu.reglages === 'animation' ? trStuOngletAnimation(n) : trStuOngletContenu(n, w);
  el.innerHTML = `<div class="trstu-onglets" role="tablist">${onglets.map(([k, l]) => `<button type="button" role="tab" class="${trStu.reglages === k ? 'actif' : ''}" aria-selected="${trStu.reglages === k}" onclick="trStu.reglages='${k}';trStuMajReglages()">${l}</button>`).join('')}</div>
    <div class="trstu-corps"><div style="display:flex;align-items:center;gap:8px;margin-bottom:10px"><i class="fa-solid ${trStuE(w.icone || 'fa-square')}" style="color:#c9962f"></i><strong style="flex:1;font-size:13px">${trStuE(w.libelle)}</strong>
      <button type="button" class="trstu-mini" title="Dupliquer" onclick="trStuCommande('dupliquer')"><i class="fa-regular fa-copy"></i></button>
      <button type="button" class="trstu-mini" title="Supprimer" ${n.verrou ? 'disabled' : ''} onclick="trStuCommande('supprimer')"><i class="fa-regular fa-trash-can"></i></button></div>
      ${n.verrou ? '<div class="tr-admin-callout" style="font-size:11.5px;margin-bottom:8px">Élément verrouillé : il ne peut être ni déplacé ni supprimé (ses réglages restent modifiables).</div>' : ''}
      <div id="trStuFormulaire">${corps}</div></div>`;
  const f = document.getElementById('trStuFormulaire');
  f.addEventListener('input', trStuSurChamp); f.addEventListener('change', trStuSurChamp);
  f.addEventListener('focusin', () => { trStu.editionEnCours = null; });
}
function trStuValeurChemin(n, chemin) { return chemin.split('.').reduce((o, k) => (o == null ? undefined : o[k]), n); }
function trStuFixerChemin(n, chemin, v) {
  const p = chemin.split('.'); let o = n;
  for (let i = 0; i < p.length - 1; i++) { if (o[p[i]] == null || typeof o[p[i]] !== 'object') o[p[i]] = /^\d+$/.test(p[i + 1]) ? [] : {}; o = o[p[i]]; }
  const k = p[p.length - 1];
  if (v === undefined || v === '' || v === null) { if (Array.isArray(o)) o[k] = ''; else delete o[k]; } else o[k] = v;
}
function trStuSurChamp(ev) {
  const t = ev.target; if (!t.dataset || !t.dataset.chemin) return;
  const r = trStu.sel && trStuTrouver(trStu.sel); if (!r) return;
  let v;
  if (t.type === 'checkbox') v = t.checked ? true : undefined;
  else if (t.dataset.genre === 'nombre') v = t.value === '' ? undefined : Number(t.value);
  else if (t.dataset.genre === 'long') { const x = t.value.trim(); v = x === '' ? undefined : (/^-?\d+(\.\d+)?$/.test(x) ? x + 'px' : x); if (v !== undefined && !TRB.valeurs.longueur(v)) { t.style.borderColor = '#dc2626'; return; } t.style.borderColor = ''; }
  else v = t.value;
  if (t.type === 'color') { const txt = t.parentElement.querySelector('input[type=text]'); if (txt) txt.value = v; }
  if (t.dataset.couleurTexte) { if (v && !TRB.valeurs.couleur(v)) { t.style.borderColor = '#dc2626'; return; } t.style.borderColor = ''; const c = t.parentElement.querySelector('input[type=color]'); if (c && /^#[0-9a-f]{6}$/i.test(v)) c.value = v; }
  if (trStuValeurChemin(r.noeud, t.dataset.chemin) === v) return;
  const cle = trStu.sel + '|' + t.dataset.chemin;
  if (trStu.editionEnCours !== cle) { trStuMemoriser(); trStu.editionEnCours = ev.type === 'input' ? cle : null; }
  trStuFixerChemin(r.noeud, t.dataset.chemin, v);
  trStuApresChangement({garderPanneaux: true});
  if (ev.type === 'change' && t.dataset.rafraichir) trStuMajReglages();
}

/* --- formulaires génériques */
function trStuChamp(c, n, prefixe) {
  const chemin = (prefixe || 'props.') + c.cle, v = trStuValeurChemin(n, chemin), id = 'trStuC' + Math.random().toString(36).slice(2, 8);
  if (c.si && !c.si(n.props || {})) return '';
  const lab = `<label for="${id}">${trStuE(c.libelle)}</label>`, aide = c.aide ? `<div class="aide">${trStuE(c.aide)}</div>` : '', vari = c.variables ? '<div class="aide">Variables : {{restaurant.nom}}, {{restaurant.telephone}}, {{restaurant.ville}}, {{annee}}</div>' : '';
  const ch = `data-chemin="${trStuE(chemin)}"`;
  switch (c.type) {
    case 'zone': return `<div class="trstu-champ">${lab}<textarea id="${id}" ${ch} maxlength="4000">${trStuE(v)}</textarea>${aide}${vari}</div>`;
    case 'riche': return `<div class="trstu-champ">${lab}<textarea id="${id}" ${ch} style="min-height:120px">${trStuE(v)}</textarea><div class="aide">HTML simple autorisé : &lt;p&gt; &lt;strong&gt; &lt;em&gt; &lt;a href&gt; &lt;ul&gt;&lt;li&gt; &lt;br&gt;. Double-cliquez le texte dans la page pour l’écrire directement.</div>${vari}</div>`;
    case 'nombre': return `<div class="trstu-champ">${lab}<input id="${id}" type="number" data-genre="nombre" ${ch} value="${v == null ? '' : trStuE(v)}" ${c.min != null ? `min="${c.min}"` : ''} ${c.max != null ? `max="${c.max}"` : ''} step="${c.pas || 1}">${aide}</div>`;
    case 'couleur': return `<div class="trstu-champ">${lab}<div class="trstu-ligne"><input type="color" ${ch} value="${/^#[0-9a-f]{6}$/i.test(v || '') ? v : '#000000'}" aria-label="${trStuE(c.libelle)}"><input id="${id}" type="text" data-couleur-texte="1" ${ch} value="${trStuE(v || '')}" placeholder="par défaut · #hex, rgba(), transparent"></div>${aide}</div>`;
    case 'choix': return `<div class="trstu-champ">${lab}<select id="${id}" ${ch} data-rafraichir="1">${(c.options || []).map(([o, l]) => `<option value="${trStuE(o)}" ${String(o) === String(v == null ? (c.options[0] || [''])[0] : v) ? 'selected' : ''}>${trStuE(l)}</option>`).join('')}</select>${aide}</div>`;
    case 'bascule': return `<div class="trstu-champ"><label style="display:flex;gap:8px;align-items:center;font-weight:600"><input type="checkbox" ${ch} data-rafraichir="1" ${v ? 'checked' : ''}> ${trStuE(c.libelle)}</label>${aide}</div>`;
    case 'image': return `<div class="trstu-champ">${lab}<input id="${id}" type="text" ${ch} value="${trStuE(v || '')}" placeholder="https://… ou choisir dans la médiathèque">
      <div class="trstu-ligne" style="margin-top:5px"><button type="button" class="trstu-mini" onclick="trStuMediatheque('${trStuE(chemin)}')"><i class="fa-regular fa-images"></i> Médiathèque</button><button type="button" class="trstu-mini" onclick="trStuImporterMedia('${trStuE(chemin)}')"><i class="fa-solid fa-upload"></i> Importer</button>${v ? `<button type="button" class="trstu-mini" onclick="trStuFixerDirect('${trStuE(chemin)}',undefined)">Retirer</button>` : ''}</div>
      ${v && TRB.valeurs.urlImg(v) ? `<img src="${trStuE(v)}" alt="" style="width:100%;max-height:110px;object-fit:cover;border-radius:8px;margin-top:6px">` : ''}${aide}</div>`;
    case 'lien': return `<div class="trstu-champ">${lab}<input id="${id}" type="text" ${ch} value="${trStuE(v || '')}" placeholder="https://…, #menu, tel:…">${aide}</div>`;
    case 'icone': return `<div class="trstu-champ">${lab}<div class="trstu-ligne"><span style="width:30px;text-align:center;font-size:18px"><i class="${trStuE(TRB.iconeSure(v) || '')}"></i></span><input id="${id}" type="text" ${ch} data-rafraichir="1" value="${trStuE(v || '')}" placeholder="fa-solid fa-star"></div>
      <details><summary class="aide" style="cursor:pointer">Choisir une icône</summary><div class="trstu-icones">${TR_STU_ICONES.map(i => `<button type="button" title="${i}" onclick="trStuFixerDirect('${trStuE(chemin)}','${i}')"><i class="${i}"></i></button>`).join('')}</div></details></div>`;
    case 'colonnes': { const x = v || {}; return `<div class="trstu-champ">${lab}<div class="trstu-ligne">${[['d', 'Ordinateur'], ['t', 'Tablette'], ['m', 'Téléphone']].map(([k, l]) => `<label style="flex:1;font-size:10.5px;color:#666">${l}<input type="number" min="1" max="6" data-genre="nombre" data-chemin="${trStuE(chemin + '.' + k)}" value="${x[k] == null ? '' : x[k]}"></label>`).join('')}</div></div>`; }
    case 'liste': {
      const l = Array.isArray(v) ? v : [];
      return `<div class="trstu-champ">${lab}${l.map((el, i) => `<div class="trstu-liste-el"><div class="outils"><button type="button" ${i === 0 ? 'disabled' : ''} onclick="trStuListe('${trStuE(chemin)}',${i},'monter')">↑</button><button type="button" ${i === l.length - 1 ? 'disabled' : ''} onclick="trStuListe('${trStuE(chemin)}',${i},'descendre')">↓</button><button type="button" onclick="trStuListe('${trStuE(chemin)}',${i},'supprimer')">✕</button></div>
        ${(c.sousChamps || []).map(sc => trStuChamp(Object.assign({}, sc), n, chemin + '.' + i + '.')).join('')}</div>`).join('')}
        <button type="button" class="trstu-mini" onclick="trStuListe('${trStuE(chemin)}',-1,'ajouter')"><i class="fa-solid fa-plus"></i> Ajouter</button></div>`;
    }
    case 'code': return `<div class="trstu-champ"><button type="button" class="tr-admin-btn tr-admin-btn-dark" style="width:100%" onclick="trStuEditeurCode('${trStuE(n.id)}')"><i class="fa-solid fa-code"></i> Ouvrir l’éditeur de code</button>
      <div class="aide">HTML ${(n.props.html || '').length} car. · CSS ${(n.props.css || '').length} car. · JS ${(n.props.js || '').length} car.${(n.props.js || '').trim() ? ' — le JavaScript s’exécute dans un cadre isolé.' : ''}</div></div>`;
    default: return `<div class="trstu-champ">${lab}<input id="${id}" type="text" ${ch} value="${trStuE(v == null ? '' : v)}" maxlength="400">${aide}${vari}</div>`;
  }
}
function trStuFixerDirect(chemin, v) {
  const r = trStu.sel && trStuTrouver(trStu.sel); if (!r) return;
  trStuModifier(() => { trStuFixerChemin(r.noeud, chemin, v); });
}
function trStuListe(chemin, i, action) {
  const r = trStu.sel && trStuTrouver(trStu.sel); if (!r) return;
  trStuModifier(() => {
    let l = trStuValeurChemin(r.noeud, chemin); if (!Array.isArray(l)) { l = []; trStuFixerChemin(r.noeud, chemin, l); }
    if (action === 'ajouter') l.push({}); else if (action === 'supprimer') l.splice(i, 1);
    else { const j = i + (action === 'monter' ? -1 : 1); if (j >= 0 && j < l.length) [l[i], l[j]] = [l[j], l[i]]; }
  });
}
function trStuOngletContenu(n, w) {
  if (w.natif) return `<p style="font-size:12.5px">Cette section reprend la section d’origine de TerangaResto avec tout son fonctionnement (données réelles, panier, commande).</p><p class="tr-admin-muted" style="font-size:11.5px">Son apparence suit les couleurs et polices du thème. Utilisez les onglets Style, Avancé et Animation pour l’espacement, le fond, la visibilité par écran ou les effets.</p>`;
  if (!w.champs.length) return '<p class="tr-admin-muted">Aucun réglage de contenu.</p>';
  return w.champs.map(c => trStuChamp(c, n)).join('') + (w.dynamique ? '<div class="tr-admin-callout" style="font-size:11.5px">Contenu dynamique : affiche les données réelles du restaurant qui utilise le thème. Les produits ne sont jamais copiés dans le thème et restent isolés par restaurant.</div>' : '');
}
function trStuOngletStyle(n) {
  const dev = trStu.appareil, base = (n.styles || {}).d || {};
  return `<div class="trstu-appareil" role="group" aria-label="Écran modifié">${[['d', 'Ordinateur'], ['t', 'Tablette'], ['m', 'Téléphone']].map(([k, l]) => `<button type="button" class="${dev === k ? 'actif' : ''}" onclick="trStuAppareil('${k}')">${l}</button>`).join('')}</div>
    ${dev !== 'd' ? `<p class="tr-admin-muted" style="font-size:11px;margin:0 0 8px">Réglages propres à cet écran. Un champ vide reprend la valeur de l’ordinateur.</p>` : ''}
    ${TR_STU_STYLES.map(([g, champs]) => `<details ${g === 'Espacements' || g === 'Arrière-plan' ? 'open' : ''}><summary class="trstu-groupe-titre" style="cursor:pointer">${g}</summary><div class="trstu-grille2">${champs.map(([cle, lib, type, a, b, c]) => {
      const chemin = `styles.${dev}.${cle}`, v = trStuValeurChemin(n, chemin), ph = dev !== 'd' && base[cle] != null ? String(base[cle]) : '';
      if (type === 'long') return `<div class="trstu-champ"><label>${lib}</label><input type="text" data-genre="long" data-chemin="${chemin}" value="${trStuE(v == null ? '' : v)}" placeholder="${trStuE(ph || 'ex. 24px, 50%, auto')}"></div>`;
      if (type === 'police') return `<div class="trstu-champ"><label>${lib}</label><select data-chemin="${chemin}"><option value="">${ph ? 'Comme ordinateur' : 'Héritée'}</option>${TR_THEME_POLICES.map(p => `<option ${p === v ? 'selected' : ''}>${trStuE(p)}</option>`).join('')}</select></div>`;
      if (type === 'image') return `<div style="grid-column:1/-1">${trStuChamp({cle, libelle: lib, type: 'image'}, n, `styles.${dev}.`)}</div>`;
      if (type === 'couleur') return `<div style="grid-column:1/-1">${trStuChamp({cle, libelle: lib, type: 'couleur'}, n, `styles.${dev}.`)}</div>`;
      if (type === 'nombre') return `<div class="trstu-champ"><label>${lib}</label><input type="number" data-genre="nombre" data-chemin="${chemin}" value="${v == null ? '' : v}" min="${a}" max="${b}" step="${c || 1}" placeholder="${trStuE(ph)}"></div>`;
      if (type === 'choix') return `<div class="trstu-champ"><label>${lib}</label><select data-chemin="${chemin}">${a.map(([o, l]) => `<option value="${o}" ${String(o) === String(v || '') ? 'selected' : ''}>${l}</option>`).join('')}</select></div>`;
      if (type === 'bascule') return `<div class="trstu-champ"><label style="display:flex;gap:6px;align-items:center"><input type="checkbox" data-chemin="${chemin}" ${v ? 'checked' : ''}> ${lib}</label></div>`;
      return `<div class="trstu-champ" style="grid-column:1/-1"><label>${lib}</label><input type="text" data-chemin="${chemin}" value="${trStuE(v || '')}" placeholder="${trStuE(ph)}"></div>`;
    }).join('')}</div></details>`).join('')}
    <button type="button" class="trstu-mini" style="margin-top:8px" onclick="trStuFixerDirect('styles.${dev}',{})">Réinitialiser le style de cet écran</button>`;
}
function trStuOngletAvance(n) {
  const m = n.masque || {};
  return `<div class="trstu-groupe-titre">Visibilité par écran</div>${[['d', 'Masquer sur ordinateur'], ['t', 'Masquer sur tablette'], ['m', 'Masquer sur téléphone']].map(([k, l]) => `<div class="trstu-champ"><label style="display:flex;gap:8px;align-items:center;font-weight:600"><input type="checkbox" data-chemin="masque.${k}" ${m[k] ? 'checked' : ''}> ${l}</label></div>`).join('')}
    <div class="trstu-groupe-titre">Protection</div><div class="trstu-champ"><label style="display:flex;gap:8px;align-items:center;font-weight:600"><input type="checkbox" data-chemin="verrou" data-rafraichir="1" ${n.verrou ? 'checked' : ''}> Verrouiller (ni déplacement ni suppression)</label></div>
    <div class="trstu-groupe-titre">Classe et CSS de l’élément</div>
    <div class="trstu-champ"><label>Classe CSS</label><input type="text" data-chemin="classe" value="${trStuE(n.classe || '')}" placeholder="ma-classe" pattern="[A-Za-z0-9_ -]{1,80}"></div>
    <div class="trstu-champ"><label>CSS propre à cet élément</label><textarea class="trstu-code" id="trStuCssNoeud" style="min-height:120px" spellcheck="false" placeholder="h2 { letter-spacing: .05em }\n.ma-classe:hover { opacity: .8 }">${trStuE(n.css || '')}</textarea>
      <div class="trstu-ligne" style="margin-top:5px"><button type="button" class="trstu-mini" onclick="trStuAppliquerCssNoeud()">Vérifier et appliquer</button><span class="aide" id="trStuCssEtat"></span></div>
      <div class="aide">Confiné automatiquement à cet élément. Interdit : @import, javascript:, expression(), position: fixed, url() non https.</div></div>
    <div class="trstu-groupe-titre">Identifiant</div><code style="font-size:11px">${trStuE(n.id)}</code>`;
}
function trStuAppliquerCssNoeud() {
  const v = document.getElementById('trStuCssNoeud').value, etat = document.getElementById('trStuCssEtat');
  const err = trThemeCssInterdit(v) || ((v.match(/\{/g) || []).length !== (v.match(/\}/g) || []).length ? 'accolades non équilibrées' : '') || (v.length > 20000 ? 'trop volumineux' : '');
  if (err) { etat.textContent = 'Refusé : ' + err; etat.style.color = '#b91c1c'; return; }
  trStuFixerDirect('css', v.trim() || undefined); etat.textContent = 'Appliqué.';
}
function trStuOngletAnimation(n) {
  const a = n.anim || {}, e = a.entree || {}, s = a.survol || {}, c = a.continue || {}, ap = a.appareils || {};
  const persos = trStuNomsKeyframes().map(k => ['perso:' + k, 'Personnalisée : ' + k]);
  const opts = (o, extra) => Object.entries(o).map(([k, l]) => [k, l]).concat(extra || []);
  const sel = (chemin, options, v) => `<select data-chemin="${chemin}" data-rafraichir="1">${options.map(([o, l]) => `<option value="${trStuE(o)}" ${String(o) === String(v || 'aucune') ? 'selected' : ''}>${trStuE(l)}</option>`).join('')}</select>`;
  const num = (chemin, v, min, max, pas, ph) => `<input type="number" data-genre="nombre" data-chemin="${chemin}" value="${v == null ? '' : v}" min="${min}" max="${max}" step="${pas}" placeholder="${ph}">`;
  return `<div class="trstu-groupe-titre">Apparition</div>
    <div class="trstu-champ"><label>Effet</label>${sel('anim.entree.type', opts(TRB.animations.entree, persos), e.type)}</div>
    ${e.type && e.type !== 'aucune' ? `<div class="trstu-grille2"><div class="trstu-champ"><label>Déclenchement</label><select data-chemin="anim.entree.declencheur"><option value="vue" ${e.declencheur !== 'chargement' ? 'selected' : ''}>À l’apparition (défilement)</option><option value="chargement" ${e.declencheur === 'chargement' ? 'selected' : ''}>Au chargement</option></select></div>
      <div class="trstu-champ"><label>Courbe</label>${sel('anim.entree.easing', Object.entries(TRB.animations.easings), e.easing || 'ease-out')}</div>
      <div class="trstu-champ"><label>Durée (ms)</label>${num('anim.entree.duree', e.duree, 100, 6000, 50, '800')}</div><div class="trstu-champ"><label>Délai (ms)</label>${num('anim.entree.delai', e.delai, 0, 5000, 50, '0')}</div>
      <div class="trstu-champ"><label>Distance (px)</label>${num('anim.entree.distance', e.distance, 0, 400, 5, '40')}</div>
      <div class="trstu-champ"><label>Répétitions</label><select data-chemin="anim.entree.repetition">${[['', '1 fois'], ['2', '2'], ['3', '3'], ['5', '5'], ['infini', 'En boucle']].map(([o, l]) => `<option value="${o}" ${String(e.repetition || '') === o ? 'selected' : ''}>${l}</option>`).join('')}</select></div>
      ${e.type === 'deplacement' ? `<div class="trstu-champ"><label>Départ X (px)</label>${num('anim.entree.dx', e.dx, -800, 800, 10, '0')}</div><div class="trstu-champ"><label>Départ Y (px)</label>${num('anim.entree.dy', e.dy, -800, 800, 10, '0')}</div>` : ''}</div>` : ''}
    <div class="trstu-groupe-titre">Au survol</div><div class="trstu-grille2"><div class="trstu-champ"><label>Effet</label>${sel('anim.survol.type', opts(TRB.animations.survol), s.type)}</div><div class="trstu-champ"><label>Durée (ms)</label>${num('anim.survol.duree', s.duree, 50, 2000, 50, '300')}</div></div>
    <div class="trstu-groupe-titre">En continu</div><div class="trstu-grille2"><div class="trstu-champ"><label>Effet</label>${sel('anim.continue.type', opts(TRB.animations.continue, persos), c.type)}</div><div class="trstu-champ"><label>Durée d’un cycle (ms)</label>${num('anim.continue.duree', c.duree, 300, 20000, 100, '3000')}</div></div>
    <div class="trstu-groupe-titre">Au clic</div><div class="trstu-grille2"><div class="trstu-champ"><label>Effet</label>${sel('anim.clic.type', opts(TRB.animations.clic), (a.clic || {}).type)}</div><div class="trstu-champ"><label>Durée (ms)</label>${num('anim.clic.duree', (a.clic || {}).duree, 100, 2000, 50, '450')}</div></div>
    <div class="trstu-groupe-titre">Écrans</div>${[['d', 'Ordinateur'], ['t', 'Tablette'], ['m', 'Téléphone']].map(([k, l]) => `<label style="display:inline-flex;gap:5px;align-items:center;margin-right:10px;font-size:12px"><input type="checkbox" ${ap[k] === false ? '' : 'checked'} onchange="trStuFixerDirect('anim.appareils.${k}',this.checked?undefined:false)"> ${l}</label>`).join('')}
    <div class="trstu-ligne" style="margin-top:12px;flex-wrap:wrap"><button type="button" class="trstu-mini" onclick="trStuRejouer()"><i class="fa-solid fa-play"></i> Rejouer l’aperçu</button><button type="button" class="trstu-mini" onclick="trStuFixerDirect('anim',undefined)">Désactiver toutes les animations</button><button type="button" class="trstu-mini" ${n.anim ? '' : 'disabled'} onclick="trStuAnimVersBiblio()">Enregistrer dans la bibliothèque</button></div>
    <p class="tr-admin-muted" style="font-size:10.5px;margin-top:10px">Les animations sont désactivées pour les visiteurs qui ont demandé moins d’animations (préférence du téléphone). Durées et répétitions sont plafonnées ; au plus 12 animations en boucle par page.</p>`;
}
function trStuRejouer() { trStuEnvoyer(true); }
async function trStuAnimVersBiblio() {
  const r = trStu.sel && trStuTrouver(trStu.sel); if (!r || !r.noeud.anim) return;
  const nom = prompt('Nom de l’animation :', 'Mon animation'); if (!nom) return;
  try { await trLabAction('tr_admin_theme_ressource_enregistrer', {p_id: null, p_valeurs: {bibliotheque: 'animation', nom, contenu: {anim: r.noeud.anim}}}, 'Animation ajoutée à la bibliothèque.'); } catch (e) {}
}

/* ------------------------------------------------------------------ médiathèque (images du thème, séparées des images produits) */
async function trStuMediatheque(chemin, rappel) {
  let l;
  try { l = await trLabRpc('tr_admin_theme_ressources', {p_bibliotheque: 'media', p_taille: 120}); } catch (e) { trAdminSetNotice(e.message, true); return; }
  trStu.cheminMedia = chemin; trStu.rappelMedia = rappel || null;
  trLabModale(`<h3 style="margin:0 0 6px">Médiathèque des thèmes</h3><p class="tr-admin-muted" style="font-size:12px;margin:0 0 10px">Images et vidéos propres aux thèmes (stockage « theme-medias »), distinctes des photos de produits des restaurants.</p>
    <div class="trlab-barre"><button type="button" class="tr-admin-btn tr-admin-btn-gold" onclick="trStuImporterMedia(trStu.cheminMedia, trStu.rappelMedia)"><i class="fa-solid fa-upload"></i> Importer une image</button>
      <input class="tr-admin-input" id="trStuMediaUrl" placeholder="ou coller une adresse https://" style="flex:1"><button type="button" class="tr-admin-btn tr-admin-btn-light" onclick="const u=document.getElementById('trStuMediaUrl').value.trim();if(!/^https:\\/\\//.test(u)){trAdminSetNotice('Adresse https:// attendue.',true);return}trStuChoisirMedia(u)">Utiliser</button></div>
    ${(l.lignes || []).length ? `<div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(130px,1fr));gap:8px;max-height:420px;overflow:auto">${l.lignes.map(x => { const u = (x.contenu || {}).url || x.apercu; return `<button type="button" style="border:1px solid #e5e5e5;border-radius:10px;padding:4px;background:#fff;cursor:pointer;text-align:left" onclick="trStuChoisirMedia('${trStuE(u)}')">${/\.(mp4|webm)(\?|$)/i.test(u || '') ? '<div style="height:90px;display:flex;align-items:center;justify-content:center;background:#111;color:#fff;border-radius:7px"><i class="fa-solid fa-film"></i></div>' : `<img src="${trStuE(u)}" alt="" loading="lazy" style="width:100%;height:90px;object-fit:cover;border-radius:7px">`}<small style="display:block;font-size:10.5px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${trStuE(x.nom)}</small></button>`; }).join('')}</div>` : '<div class="tr-admin-empty">Aucun média pour l’instant : importez votre première image.</div>'}
    <div class="trlab-barre" style="justify-content:flex-end;margin-top:10px"><button type="button" class="tr-admin-btn tr-admin-btn-light" onclick="trLabFermerModale()">Fermer</button></div>`);
  document.querySelector('#trLabModale > div').classList.add('trstu-modale-large');
}
function trStuChoisirMedia(url) {
  trLabFermerModale();
  if (typeof trStu.rappelMedia === 'function') { trStu.rappelMedia(url); return; }
  if (trStu.cheminMedia) trStuFixerDirect(trStu.cheminMedia, url);
}
function trStuImporterMedia(chemin, rappel) {
  const inp = document.createElement('input'); inp.type = 'file'; inp.accept = 'image/jpeg,image/png,image/webp,image/gif,video/mp4,video/webm';
  inp.onchange = async () => {
    const f = inp.files && inp.files[0]; if (!f) return;
    try { const url = await trStuTeleverser(f); trStu.cheminMedia = chemin; trStu.rappelMedia = rappel || null; trStuChoisirMedia(url); } catch (e) { trAdminSetNotice(e.message, true); }
  };
  inp.click();
}
async function trStuTeleverser(f) {
  if (!/^(image\/(jpeg|png|webp|gif)|video\/(mp4|webm))$/.test(f.type)) throw new Error('Format non accepté (JPEG, PNG, WebP, GIF, MP4, WebM).');
  if (f.size > 8 * 1024 * 1024) throw new Error('Fichier trop lourd (8 Mo maximum).');
  let fichier = f, largeur = null, hauteur = null;
  if (/^image\/(jpeg|png|webp)$/.test(f.type) && f.size > 600 * 1024) fichier = await trStuReduireImage(f).catch(() => f);
  if (/^image\//.test(fichier.type)) { const dim = await trStuDimensions(fichier).catch(() => null); if (dim) { largeur = dim.w; hauteur = dim.h; } }
  const ext = ({'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/gif': 'gif', 'video/mp4': 'mp4', 'video/webm': 'webm'})[fichier.type];
  const chemin = `bibliotheque/${new Date().toISOString().slice(0, 7)}/${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
  trAdminSetNotice('Envoi du fichier…', false);
  const {error} = await supabaseClient.storage.from('theme-medias').upload(chemin, fichier, {contentType: fichier.type, cacheControl: '31536000', upsert: false});
  if (error) throw new Error('Envoi refusé : ' + (error.message || 'erreur de stockage'));
  const url = supabaseClient.storage.from('theme-medias').getPublicUrl(chemin).data.publicUrl;
  await trLabRpc('tr_admin_theme_ressource_enregistrer', {p_id: null, p_valeurs: {bibliotheque: 'media', nom: f.name.replace(/\.[^.]+$/, '').slice(0, 80) || 'Image', categorie: /^video/.test(fichier.type) ? 'Vidéos' : 'Images',
    contenu: {url, largeur, hauteur}, apercu: /^image/.test(fichier.type) ? url : null, chemin_stockage: chemin, mime: fichier.type, taille: fichier.size}});
  trAdminSetNotice('Fichier ajouté à la médiathèque des thèmes.', false);
  return url;
}
function trStuDimensions(f) { return new Promise((ok, ko) => { const u = URL.createObjectURL(f), i = new Image(); i.onload = () => { ok({w: i.naturalWidth, h: i.naturalHeight}); URL.revokeObjectURL(u); }; i.onerror = ko; i.src = u; }); }
function trStuReduireImage(f) {
  return new Promise((ok, ko) => {
    const u = URL.createObjectURL(f), i = new Image();
    i.onload = () => { const k = Math.min(1, 2400 / Math.max(i.naturalWidth, i.naturalHeight)); const c = document.createElement('canvas'); c.width = Math.round(i.naturalWidth * k); c.height = Math.round(i.naturalHeight * k);
      c.getContext('2d').drawImage(i, 0, 0, c.width, c.height); URL.revokeObjectURL(u); c.toBlob(b => b ? ok(new File([b], f.name.replace(/\.[^.]+$/, '.webp'), {type: 'image/webp'})) : ko(new Error('conversion')), 'image/webp', 0.86); };
    i.onerror = ko; i.src = u;
  });
}

/* ------------------------------------------------------------------ éditeur de bloc de code (HTML / CSS / JS isolé) */
function trStuEditeurCode(id) {
  const r = trStuTrouver(id); if (!r) return;
  const p = r.noeud.props || {};
  trStu.codeEdite = {id, onglet: 'html', html: p.html || '', css: p.css || '', js: p.js || '', nom: p.nom || 'Bloc de code'};
  trLabModale(`<h3 style="margin:0 0 4px">Éditeur de code — ${trStuE(trStu.codeEdite.nom)}</h3>
    <p class="tr-admin-muted" style="font-size:11.5px;margin:0 0 8px">HTML assaini (pas de script, iframe, ni attribut on…) · CSS confiné au bloc · JavaScript exécuté UNIQUEMENT dans un cadre isolé sans accès à la page, aux cookies ni au réseau ; il reçoit les données publiques du restaurant dans <code>window.TR_DONNEES</code>. Aucune évaluation de code dans la page ni sur le serveur.</p>
    <div style="display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:10px">
      <div><div class="trstu-onglets" style="position:static">${['html', 'css', 'js'].map(k => `<button type="button" data-onglet-code="${k}" class="${k === 'html' ? 'actif' : ''}" onclick="trStuCodeOnglet('${k}')">${k.toUpperCase()}</button>`).join('')}</div>
        <textarea class="trstu-code" id="trStuCodeZone" style="min-height:380px;border-top-left-radius:0;border-top-right-radius:0" spellcheck="false" aria-label="Code"></textarea>
        <div id="trStuCodeVerif" style="font-size:11.5px;margin-top:6px"></div></div>
      <div><div class="trstu-groupe-titre" style="margin-top:4px">Aperçu isolé</div><iframe id="trStuCodeApercu" sandbox="allow-scripts" title="Aperçu du bloc de code" style="width:100%;height:420px;border:1px solid #e5e5e5;border-radius:10px;background:#fff"></iframe></div></div>
    <div class="trlab-barre" style="justify-content:flex-end;margin-top:10px"><button type="button" class="tr-admin-btn tr-admin-btn-light" onclick="trStuCodeVerifier(true)">Vérifier et prévisualiser</button><button type="button" class="tr-admin-btn tr-admin-btn-light" onclick="trStuCodeVersBiblio()">Enregistrer dans la bibliothèque</button><button type="button" class="tr-admin-btn tr-admin-btn-light" onclick="trLabFermerModale()">Annuler</button><button type="button" class="tr-admin-btn tr-admin-btn-gold" onclick="trStuCodeAppliquer()">Appliquer au bloc</button></div>`);
  document.querySelector('#trLabModale > div').classList.add('trstu-modale-large');
  const z = document.getElementById('trStuCodeZone'); z.value = trStu.codeEdite.html;
  z.addEventListener('input', () => { trStu.codeEdite[trStu.codeEdite.onglet] = z.value; clearTimeout(trStu.minuterieCode); trStu.minuterieCode = setTimeout(() => trStuCodeVerifier(true), 600); });
  z.addEventListener('keydown', ev => { if (ev.key === 'Tab') { ev.preventDefault(); const s = z.selectionStart; z.setRangeText('  ', s, z.selectionEnd, 'end'); z.dispatchEvent(new Event('input')); } });
  trStuCodeVerifier(true);
}
function trStuCodeOnglet(k) {
  const z = document.getElementById('trStuCodeZone'); trStu.codeEdite[trStu.codeEdite.onglet] = z.value; trStu.codeEdite.onglet = k; z.value = trStu.codeEdite[k];
  document.querySelectorAll('[data-onglet-code]').forEach(b => b.classList.toggle('actif', b.dataset.ongletCode === k)); z.focus();
}
function trStuCodeErreurs(c) {
  const err = [], avert = [];
  if (/<\s*(script|iframe|object|embed|base|meta|link|frame|frameset|applet)\b/i.test(c.html)) err.push('HTML : balises script, iframe, object, embed, base, meta et link interdites (placez le JavaScript dans l’onglet JS).');
  if (/\son[a-z]+\s*=/i.test(c.html)) err.push('HTML : attributs d’événement (onclick=…) interdits.');
  if (/javascript:|vbscript:|data:text\/html/i.test(c.html)) err.push('HTML : liens javascript: interdits.');
  const ouv = (c.html.match(/<([a-z][a-z0-9]*)\b[^>]*(?<!\/)>/gi) || []).filter(t => !/^<(br|img|hr|source|col|input|meta|link|wbr|path|circle|rect|line|polyline|polygon|ellipse)\b/i.test(t)).length, ferm = (c.html.match(/<\/[a-z][a-z0-9]*>/gi) || []).length;
  if (ouv !== ferm) avert.push(`HTML : ${ouv} balise(s) ouverte(s) pour ${ferm} fermée(s) — vérifiez les fermetures.`);
  const cssErr = trThemeCssInterdit(c.css); if (cssErr) err.push('CSS : ' + cssErr + '.');
  if ((c.css.match(/\{/g) || []).length !== (c.css.match(/\}/g) || []).length) err.push('CSS : accolades non équilibrées.');
  if (c.js.trim()) {
    const pile = []; const paires = {')': '(', ']': '[', '}': '{'}; let chaine = null, ligne = 1;
    for (let i = 0; i < c.js.length; i++) { const ch = c.js[i]; if (ch === '\n') ligne++; if (chaine) { if (ch === '\\') { i++; continue; } if (ch === chaine) chaine = null; continue; }
      if (ch === '/' && c.js[i + 1] === '/') { while (i < c.js.length && c.js[i] !== '\n') i++; ligne++; continue; } if (ch === '/' && c.js[i + 1] === '*') { const f = c.js.indexOf('*/', i + 2); ligne += (c.js.slice(i, f).match(/\n/g) || []).length; i = f < 0 ? c.js.length : f + 1; continue; }
      if (ch === '"' || ch === "'" || ch === '`') { chaine = ch; continue; } if ('([{'.includes(ch)) pile.push([ch, ligne]); if (')]}'.includes(ch)) { const o = pile.pop(); if (!o || o[0] !== paires[ch]) { err.push(`JS : « ${ch} » inattendu ligne ${ligne}.`); break; } } }
    if (pile.length && !err.some(e => e.startsWith('JS'))) err.push(`JS : « ${pile[pile.length - 1][0]} » ouvert ligne ${pile[pile.length - 1][1]} jamais fermé.`);
    if (chaine && !err.some(e => e.startsWith('JS'))) err.push('JS : chaîne de caractères non terminée.');
    if (/\b(eval|Function)\s*\(/.test(c.js)) avert.push('JS : eval/Function sont bloqués par la politique de sécurité du cadre isolé.');
    if (/\b(fetch|XMLHttpRequest|WebSocket)\b/.test(c.js)) avert.push('JS : les requêtes réseau sont bloquées dans le cadre isolé.');
  }
  if (c.html.length > 60000 || c.css.length > 40000 || c.js.length > 40000) err.push('Taille maximale : HTML 60 Ko, CSS 40 Ko, JS 40 Ko.');
  return {err, avert};
}
function trStuCodeVerifier(apercu) {
  const c = trStu.codeEdite; const z = document.getElementById('trStuCodeZone'); if (z) c[c.onglet] = z.value;
  const {err, avert} = trStuCodeErreurs(c);
  const el = document.getElementById('trStuCodeVerif');
  if (el) el.innerHTML = err.length ? err.map(e => `<div style="color:#b91c1c">✕ ${trStuE(e)}</div>`).join('') + avert.map(e => `<div style="color:#a16207">⚠ ${trStuE(e)}</div>`).join('') : `<div style="color:#15803d">✓ Vérification réussie${avert.length ? '' : ' (le serveur revérifie à l’enregistrement)'}</div>${avert.map(e => `<div style="color:#a16207">⚠ ${trStuE(e)}</div>`).join('')}`;
  if (apercu && !err.length) {
    const f = document.getElementById('trStuCodeApercu');
    if (f) { const tmp = document.createElement('div'); tmp.innerHTML = TRB.widgets.code.rendu({id: 'apercu', props: {html: c.html, css: c.css, js: c.js || ' ', hauteur: 400}}, {}); const ifr = tmp.querySelector('iframe'); f.srcdoc = ifr ? ifr.getAttribute('srcdoc') : ''; }
  }
  return !err.length;
}
function trStuCodeAppliquer() {
  if (!trStuCodeVerifier(false)) { trAdminSetNotice('Corrigez les erreurs avant d’appliquer.', true); return; }
  const c = trStu.codeEdite, r = trStuTrouver(c.id); if (!r) return;
  trLabFermerModale();
  trStuModifier(() => { r.noeud.props = Object.assign({}, r.noeud.props, {html: c.html, css: c.css, js: c.js}); });
}
async function trStuCodeVersBiblio() {
  if (!trStuCodeVerifier(false)) return;
  const c = trStu.codeEdite, nom = prompt('Nom de la section de code :', c.nom); if (!nom) return;
  const s = TRB.nouveauNoeud('section'), n = TRB.nouveauNoeud('code'); n.props = {nom, html: c.html, css: c.css, js: c.js, hauteur: 300}; s.children = [n];
  try { await trLabAction('tr_admin_theme_ressource_enregistrer', {p_id: null, p_valeurs: {bibliotheque: 'section', nom, categorie: 'Code', contenu: {noeud: s}}}, 'Section de code ajoutée à la bibliothèque.'); } catch (e) {}
}

/* ------------------------------------------------------------------ conversion d'un thème v1 */
function trStuEcranConversion() {
  return `<div id="trStuConversion">${trAdminPanel('Passer au constructeur visuel', `<p>Ce thème utilise la mise en page classique (ordre et style des sections d’origine). Pour le modifier élément par élément, choisissez un point de départ. Les couleurs, polices et formes actuelles sont conservées ; l’ancienne version reste dans l’historique.</p>
    <div class="trstu-choix">
      <button type="button" onclick="trStuConvertir('v1')"><strong>Convertir la mise en page actuelle</strong><small>Chaque section existante devient un bloc déplaçable, avec son fonctionnement d’origine</small></button>
      <button type="button" onclick="trStuConvertir('vierge')"><strong>Page vierge</strong><small>En-tête et menu TerangaResto, puis votre propre contenu</small></button>
      <button type="button" onclick="trStuConvertir('modele')"><strong>Partir d’un modèle</strong><small>Choisir une page complète dans la bibliothèque</small></button></div>`)}</div>`;
}
async function trStuConvertir(mode) {
  await trThemeChargerRendu();
  const d = trLab.studio.def, avant = JSON.stringify(d);
  if (mode === 'modele') {
    const l = await trLabRpc('tr_admin_theme_ressources', {p_bibliotheque: 'modele', p_taille: 100}).catch(() => ({lignes: []}));
    if (!(l.lignes || []).length) { trAdminSetNotice('Aucun modèle de page dans la bibliothèque.', true); return; }
    trLabModale(`<h3 style="margin:0 0 10px">Choisir un modèle de page</h3><div class="trstu-choix">${l.lignes.map(x => `<button type="button" onclick="trStuConvertirModele('${x.id}')"><strong>${trStuE(x.nom)}</strong><small>${trStuE(x.description || x.categorie || '')}</small></button>`).join('')}</div>`);
    trStu.modelesConversion = l.lignes; return;
  }
  d.schema = 2;
  d.page = {sections: mode === 'v1' ? TRB.noeudsDepuisV1(d) : [trStuEnveloppe(TRB.nouveauNoeud('natif_entete')), trStuEnveloppe(TRB.nouveauNoeud('natif_menu'))]};
  trStu.hist = [avant]; trStu.futur = []; trLab.studio.modifie = true;
  await trLabRecharger();
}
async function trStuConvertirModele(id) {
  const x = (trStu.modelesConversion || []).find(r => r.id === id); if (!x) return;
  trLabFermerModale();
  const d = trLab.studio.def, avant = JSON.stringify(d);
  d.schema = 2; d.page = {sections: (x.contenu.sections || []).map(n => TRB.cloner(n))};
  if (x.contenu.tokens) d.tokens = Object.assign({}, d.tokens || {}, x.contenu.tokens);
  trStu.hist = [avant]; trStu.futur = []; trLab.studio.modifie = true;
  await trLabRecharger();
}

/* ================================================================================================
   v3 — PANNEAU « AJOUTER » (modèles A–H avec aperçus réels, éléments), MINIATURES, PAGES, OUTILS
   ================================================================================================ */
const TR_STU_CATS = [['Accueil et Hero', 'fa-panorama', 'A'], ['En-têtes et navigation', 'fa-bars', 'B'], ['Produits', 'fa-bowl-food', 'C'], ['Catégories', 'fa-tags', 'D'],
  ['Présentation et contenu', 'fa-book-open', 'E'], ['Pied de page', 'fa-window-minimize', 'F'], ['Commandes et interactions', 'fa-bag-shopping', 'G'], ['Autres éléments', 'fa-shapes', 'H']];
function trStuPanneauAjouter() {
  const a = trStu.ajout, C = window.TR_STU_PROPOSITIONS;
  const onglets = `<div class="trstu-seg"><button type="button" class="${a.onglet === 'modeles' ? 'actif' : ''}" onclick="trStu.ajout.onglet='modeles';trStuMajGauche()">Modèles prêts</button><button type="button" class="${a.onglet === 'elements' ? 'actif' : ''}" onclick="trStu.ajout.onglet='elements';trStuMajGauche()">Éléments</button></div>`;
  if (a.onglet === 'elements') return onglets + trStuPanneauElements();
  if (!C) return onglets + '<div class="trstu-vide">Catalogue indisponible : rechargez la page.</div>';
  const q = trStu.recherche.toLowerCase();
  const liste = C.propositions.filter(p => q ? (p.nom + ' ' + p.description + ' ' + p.categorie).toLowerCase().includes(q) : p.categorie === a.categorie);
  return onglets + `<input type="search" class="tr-admin-input" placeholder="Rechercher un modèle (ex. slider, footer, carrousel)" aria-label="Rechercher un modèle" value="${trStuE(trStu.recherche)}" oninput="trStu.recherche=this.value;clearTimeout(window.__trStuR);window.__trStuR=setTimeout(()=>{trStuMajGauche();const i=document.querySelector('#trStuGauche input[type=search]');if(i){i.focus();i.setSelectionRange(i.value.length,i.value.length)}},250)" style="width:100%;box-sizing:border-box;margin-bottom:8px">
    ${q ? '' : `<div class="trstu-cats">${TR_STU_CATS.map(([c, ic, l]) => `<button type="button" class="${a.categorie === c ? 'actif' : ''}" onclick="trStu.ajout.categorie='${trStuE(c)}';trStuMajGauche()" title="${trStuE(c)}"><b>${l}</b><i class="fa-solid ${ic}"></i><span>${trStuE(c)}</span><small>${C.propositions.filter(p => p.categorie === c).length}</small></button>`).join('')}</div>`}
    ${a.comparer.length ? `<div class="trstu-comparer-barre">${a.comparer.length} modèle(s) à comparer <button type="button" class="trstu-mini" onclick="trStuComparer()">Comparer</button><button type="button" class="trstu-mini" onclick="trStu.ajout.comparer=[];trStuMajGauche()">Vider</button></div>` : ''}
    <div class="trstu-modeles">${liste.map(p => `<div class="trstu-modele" draggable="true" data-trb-glisser='${trStuE(JSON.stringify({proposition: p.id}))}'>
      <div class="trstu-vign" data-mini="prop:${trStuE(p.id)}" onclick="trStuApercuProposition('${trStuE(p.id)}')" title="Agrandir l’aperçu"></div>
      <div class="trstu-modele-txt"><strong>${trStuE(p.nom)}</strong><small>${trStuE(p.description)}</small></div>
      <div class="trstu-modele-act"><label title="Comparer"><input type="checkbox" ${a.comparer.includes(p.id) ? 'checked' : ''} onchange="trStuBasculerComparer('${trStuE(p.id)}',this.checked)"> Comparer</label><button type="button" class="trstu-mini" onclick="trStuInsererProposition('${trStuE(p.id)}')"><i class="fa-solid fa-plus"></i> Insérer</button></div></div>`).join('') || '<div class="trstu-vide">Aucun modèle ne correspond.</div>'}</div>
    <p class="tr-admin-muted" style="font-size:10.5px;margin-top:10px">Glissez un modèle à l’endroit voulu de la page, ou « Insérer » (après la sélection, sinon à la fin). Une fois déposé, chaque élément se modifie, se déplace ou se supprime librement. Produits, catégories, horaires et avis sont lus chez le restaurant (données de démonstration dans les aperçus).</p>`;
}
function trStuBasculerComparer(id, on) { const l = trStu.ajout.comparer; const i = l.indexOf(id); if (on && i < 0) l.push(id); if (!on && i >= 0) l.splice(i, 1); if (l.length > 3) l.shift(); trStuMajGauche(); }
function trStuProposition(id) { return ((window.TR_STU_PROPOSITIONS || {}).propositions || []).find(p => p.id === id); }
function trStuInsererProposition(id) {
  const p = trStuProposition(id); if (!p) return;
  const n = TRB.cloner(p.noeud), r = trStu.sel && trStuTrouver(trStu.sel);
  trStuModifier(() => {
    if (n.type === 'section') { const racine = r ? trStuAncetreRacine(r.noeud.id) : null; trStuSections().splice(racine ? racine.index + 1 : trStuSections().length, 0, n); }
    else if (r && trStuAccepte(r.noeud)) trStuInserer(n, r.noeud.id);
    else if (r) trStuInserer(n, r.parent ? r.parent.id : null, r.index + 1);
    else trStuInserer(n, null);
    trStu.sel = n.id;
  }, 'Ajout du modèle « ' + p.nom + ' »');
  trStuPoster({type: 'trb-selectionner', id: n.id, defiler: true});
}
// Variables de couleur du thème courant (les aperçus prennent la palette du thème en cours de création).
function trStuVarsTheme() {
  const t = (trLab.studio.def && trLab.studio.def.tokens) || {}, v = [];
  const m = {primary: '--primary', primaryHover: '--primary-hover', secondary: '--secondary', dark: '--dark', lightBg: '--light-bg', cardBg: '--card-bg', textMain: '--text-main', textMuted: '--text-muted', border: '--border'};
  Object.entries(m).forEach(([k, c]) => { if (/^#[0-9a-f]{6}$/i.test(t[k] || '')) v.push(`${c}:${t[k]}`); });
  if (t.primary && /^#[0-9a-f]{6}$/i.test(t.primary)) v.push(`--primary-soft:${t.primary}1f`);
  return v.join(';');
}
function trStuRenduMini(div, sections, defBase, largeur) {
  const ombre = div.shadowRoot || div.attachShadow({mode: 'open'}); ombre.innerHTML = '';
  const lk = document.querySelector('link[href*="icones.css"]'); if (lk) ombre.appendChild(lk.cloneNode());
  const cadre = document.createElement('div'); const L = largeur || 1200;
  cadre.style.cssText = `width:${L}px;transform-origin:top left;pointer-events:none;background:var(--light-bg,#fff);font-family:'Manrope',system-ui,sans-serif;--primary:#c1440e;--secondary:#e9b949;--dark:#1f2330;--card-bg:#fff;--light-bg:#fff;${trStuVarsTheme()}`;
  const hote = document.createElement('div'); hote.id = 'trbPage'; cadre.appendChild(hote); ombre.appendChild(cadre);
  const t = (defBase && defBase.tokens) || {};
  try { if (typeof trThemeChargerPolices === 'function') trThemeChargerPolices([t.fontHeading, t.fontBody].filter(Boolean)); TRB.rendre(Object.assign({schema: 2, tokens: t}, defBase || {}, {pages: [{id: 'm', nom: 'm', chemin: '', sections}]}), hote, {editeur: false, donnees: 'demo', sansNavigation: true}); }
  catch (e) { hote.textContent = e.message; }
  const st = document.createElement('style'); st.textContent = '#trbPage .trb-a-attente{opacity:1!important}#trbPage .trb-p-app{opacity:1!important}#trbPage .trb-entete-collant,#trbPage .trb-t-section:has(.trb-entete-collant){position:relative!important}'; ombre.appendChild(st);
  const k = (div.clientWidth || 260) / L; cadre.style.transform = `scale(${k})`;
}
function trStuNoeudsMini(cle) {
  const [genre, id] = cle.split(':');
  let n = null;
  if (genre === 'prop') { const p = trStuProposition(id); n = p && p.noeud; }
  else if (genre === 'ress') { const r = (trStu.biblio.lignes || []).find(x => x.id === id) || ((trLab.cache.ressources || []).find(x => x.id === id)); const c = r && r.contenu; if (c && Array.isArray(c.sections)) return c.sections; n = c && c.noeud; }
  else if (genre === 'type') { n = TRB.nouveauNoeud(id); if (n && id === 'colonnes') n.children = [0, 1].map(() => Object.assign(TRB.nouveauNoeud('conteneur'), {children: [TRB.nouveauNoeud('titre')]})); }
  if (!n) return null;
  return [n.type === 'section' ? n : {id: 'mini', type: 'section', props: {largeur: 'boite', contenuMax: 1000}, styles: {d: {pt: '40px', pb: '40px'}}, children: [n]}];
}
let trStuObsMini = null;
function trStuMiniatures(racine) {
  const els = [...racine.querySelectorAll('[data-mini]:not([data-mini-fait])')]; if (!els.length) return;
  const faire = el => { el.setAttribute('data-mini-fait', '1'); const sec = trStuNoeudsMini(el.dataset.mini); if (!sec) { el.innerHTML = '<div class="trstu-vign-vide"><i class="fa-solid fa-cube"></i></div>'; return; } trStuRenduMini(el, sec, trLab.studio.def ? {tokens: trLab.studio.def.tokens, interactions: {}} : null, el.dataset.miniLargeur ? Number(el.dataset.miniLargeur) : 1200); };
  if (!('IntersectionObserver' in window)) { els.forEach(faire); return; }
  if (trStuObsMini) trStuObsMini.disconnect();
  trStuObsMini = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { trStuObsMini.unobserve(e.target); faire(e.target); } }), {rootMargin: '200px'});
  els.forEach(e => trStuObsMini.observe(e));
}
function trStuApercuProposition(id) {
  const p = trStuProposition(id); if (!p) return;
  trLabModale(`<h3 style="margin:0 0 4px">${trStuE(p.nom)}</h3><p class="tr-admin-muted" style="font-size:12.5px;margin:0 0 10px">${trStuE(p.categorie)} · ${trStuE(p.description)}</p>
    <div class="trstu-appareil">${[['1200', 'Ordinateur'], ['820', 'Tablette'], ['390', 'Téléphone']].map(([w, l], i) => `<button type="button" class="${i === 0 ? 'actif' : ''}" onclick="this.parentElement.querySelectorAll('button').forEach(b=>b.classList.remove('actif'));this.classList.add('actif');const z=document.getElementById('trStuApercuProp');z.style.width=Math.min(${w},z.parentElement.clientWidth)+'px';z.dataset.miniLargeur='${w}';z.removeAttribute('data-mini-fait');trStuMiniatures(z.parentElement)">${l}</button>`).join('')}</div>
    <div style="background:#ece8e1;border-radius:12px;padding:12px;max-height:62vh;overflow:auto"><div id="trStuApercuProp" class="trstu-vign trstu-vign-grand" data-mini="prop:${trStuE(id)}" data-mini-largeur="1200" style="width:100%"></div></div>
    <div class="trlab-barre" style="justify-content:flex-end;margin-top:10px"><button type="button" class="tr-admin-btn tr-admin-btn-light" onclick="trLabFermerModale()">Fermer</button><button type="button" class="tr-admin-btn tr-admin-btn-gold" onclick="trLabFermerModale();trStuInsererProposition('${trStuE(id)}')">Insérer dans la page</button></div>`);
  document.querySelector('#trLabModale > div').classList.add('trstu-modale-large');
  trStuMiniatures(document.getElementById('trLabModale'));
}
function trStuComparer() {
  const l = trStu.ajout.comparer.map(trStuProposition).filter(Boolean); if (!l.length) return;
  trLabModale(`<h3 style="margin:0 0 10px">Comparer ${l.length} modèle(s)</h3><div class="trstu-compare" style="grid-template-columns:repeat(${l.length},minmax(0,1fr))">${l.map(p => `<div><strong>${trStuE(p.nom)}</strong><small class="tr-admin-muted" style="display:block;margin-bottom:6px">${trStuE(p.description)}</small>
      <div class="trstu-vign trstu-vign-grand" data-mini="prop:${trStuE(p.id)}"></div><button type="button" class="tr-admin-btn tr-admin-btn-gold" style="margin-top:8px;width:100%" onclick="trLabFermerModale();trStuInsererProposition('${trStuE(p.id)}')">Choisir celui-ci</button></div>`).join('')}</div>
    <div class="trlab-barre" style="justify-content:flex-end;margin-top:10px"><button type="button" class="tr-admin-btn tr-admin-btn-light" onclick="trLabFermerModale()">Fermer</button></div>`);
  document.querySelector('#trLabModale > div').classList.add('trstu-modale-large');
  trStuMiniatures(document.getElementById('trLabModale'));
}

/* --- panneau Pages */
function trStuPanneauPages() {
  const l = trStuPages();
  return `<p class="tr-admin-muted" style="font-size:11.5px;margin-top:0">Chaque page a sa propre adresse (#/chemin). Liez-les depuis la navigation (« #/carte »). La première page est l’accueil.</p>
    <ul class="trstu-pages">${l.map((p, i) => `<li class="${(p.chemin || '') === trStu.page ? 'actif' : ''}"><button type="button" class="nom" onclick="trStuAllerPage('${trStuE(p.chemin || '')}');trStuMajGauche()"><i class="fa-solid ${i === 0 ? 'fa-house' : 'fa-file-lines'}"></i> ${trStuE(p.nom || 'Page')}<small>${i === 0 ? 'accueil' : '#/' + trStuE(p.chemin)}</small></button>
      <span><button type="button" class="trstu-mini" title="Renommer" onclick="trStuRenommerPage(${i})"><i class="fa-solid fa-pen"></i></button><button type="button" class="trstu-mini" title="Dupliquer" onclick="trStuDupliquerPage(${i})"><i class="fa-regular fa-copy"></i></button>
      <button type="button" class="trstu-mini" title="Monter" ${i === 0 ? 'disabled' : ''} onclick="trStuDeplacerPage(${i},-1)">↑</button><button type="button" class="trstu-mini" title="Supprimer" ${l.length === 1 ? 'disabled' : ''} onclick="trStuSupprimerPage(${i})"><i class="fa-regular fa-trash-can"></i></button></span>
      <small class="tr-admin-muted">${p.sections.length} section(s)</small></li>`).join('')}</ul>
    <button type="button" class="tr-admin-btn tr-admin-btn-light" style="width:100%" onclick="trStuNouvellePage()"><i class="fa-solid fa-plus"></i> Nouvelle page</button>`;
}
function trStuRenommerPage(i) {
  const p = trStuPages()[i], nom = prompt('Nom de la page :', p.nom); if (!nom || !nom.trim()) return;
  let ch = p.chemin; if (i > 0) { const c = prompt('Adresse (lettres minuscules, chiffres, tirets) :', p.chemin); if (c == null) return; ch = c.trim().toLowerCase().replace(/[^a-z0-9-]/g, '').slice(0, 40); if (!ch || trStuPages().some((x, k) => k !== i && x.chemin === ch)) { trAdminSetNotice('Adresse vide ou déjà utilisée.', true); return; } }
  const ancien = p.chemin; trStuModifier(() => { p.nom = nom.trim().slice(0, 60); p.chemin = ch; if (trStu.page === ancien) trStu.page = ch; }, 'Page renommée'); void trLabRecharger();
}
function trStuDupliquerPage(i) {
  const p = trStuPages()[i]; let ch = (p.chemin || 'accueil') + '-copie'; while (trStuPages().some(x => x.chemin === ch)) ch += '-2';
  trStuModifier(() => { trStuPages().splice(i + 1, 0, {id: TRB.nouvelId('pg'), nom: p.nom + ' (copie)', chemin: ch.slice(0, 40), sections: p.sections.map(x => TRB.cloner(x))}); }, 'Page dupliquée'); void trLabRecharger();
}
function trStuDeplacerPage(i, sens) { const l = trStuPages(), j = i + sens; if (j < 0 || j >= l.length) return; trStuModifier(() => { [l[i], l[j]] = [l[j], l[i]]; if (!l[0].chemin) return; }, 'Ordre des pages'); void trLabRecharger(); }
function trStuSupprimerPage(i) {
  const l = trStuPages(); if (l.length === 1) return;
  if (!confirm(`Supprimer la page « ${l[i].nom} » et ses ${l[i].sections.length} section(s) ? (Annulable avec Ctrl+Z tant que vous restez dans le Studio.)`)) return;
  trStuModifier(() => { l.splice(i, 1); trStu.page = l[0].chemin || ''; trStu.sel = null; }, 'Page supprimée'); void trLabRecharger();
}

/* --- Aperçu complet (vrai moteur, hors édition) */
function trStuApercuComplet() {
  trLabModale(`<div class="trlab-barre" style="justify-content:space-between;margin:0 0 8px"><h3 style="margin:0">Aperçu du site — ${trStuE(trLab.studio.fiche ? trLab.studio.fiche.nom : '')}</h3>
      <div class="trstu-appareil" style="margin:0">${[['1280', 'Ordinateur'], ['820', 'Tablette'], ['390', 'Téléphone']].map(([w, l], i) => `<button type="button" class="${i === 0 ? 'actif' : ''}" onclick="this.parentElement.querySelectorAll('button').forEach(b=>b.classList.remove('actif'));this.classList.add('actif');document.getElementById('trStuApercuCadre').style.width='${w}px'">${l}</button>`).join('')}</div>
      <select class="tr-admin-select" aria-label="Page" onchange="trStuApercuPage(this.value)">${trStuPages().map(p => `<option value="${trStuE(p.chemin || '')}" ${(p.chemin || '') === trStu.page ? 'selected' : ''}>${trStuE(p.nom)}</option>`).join('')}</select></div>
    <div style="background:#ece8e1;border-radius:12px;padding:12px;overflow:auto;height:72vh;display:flex;justify-content:center"><iframe id="trStuApercuCadre" title="Aperçu du site" src="${trStuE(trLabApercuUrl(trLab.studio.themeId, null))}#/${trStuE(trStu.page)}" style="width:1280px;height:100%;border:0;background:#fff;border-radius:8px;box-shadow:0 10px 30px rgba(0,0,0,.18)"></iframe></div>
    <p class="tr-admin-muted" style="font-size:11.5px">Même moteur que les sites publiés, sans outils d’édition. Les commandes sont désactivées. Les liens « #/… » changent de page.</p>
    <div class="trlab-barre" style="justify-content:flex-end"><button type="button" class="tr-admin-btn tr-admin-btn-light" onclick="trLabFermerModale()">Fermer</button></div>`);
  document.querySelector('#trLabModale > div').classList.add('trstu-modale-large');
  const f = document.getElementById('trStuApercuCadre');
  f.addEventListener('load', () => setTimeout(() => { try { f.contentWindow.postMessage({type: 'tr-theme-definition-directe', theme: {theme_id: trLab.studio.themeId, definition: trStuDef(), css: trLab.studio.css, personnalisation: {}}}, location.origin); } catch (e) {} }, 500));
}
function trStuApercuPage(ch) { const f = document.getElementById('trStuApercuCadre'); if (f) try { f.contentWindow.location.hash = '#/' + ch; } catch (e) {} }

/* --- Informations du thème (nom, description, catégorie, images, étiquettes, version, présentation, statut, commerce) */
async function trStuInformations() {
  const f = trLab.studio.fiche, ref = await trLabReferences(true);
  const c = f.commerce || {};
  trLabModale(`<h3 style="margin:0 0 10px">Informations du thème</h3>
    <div class="trstu-onglets" style="position:static;margin-bottom:10px">${['Général', 'Images', 'Étiquettes', 'Commerce'].map((l, i) => `<button type="button" class="${i === 0 ? 'actif' : ''}" onclick="this.parentElement.querySelectorAll('button').forEach(b=>b.classList.remove('actif'));this.classList.add('actif');document.querySelectorAll('.trstu-info-p').forEach((p,k)=>p.hidden=k!==${i})">${l}</button>`).join('')}</div>
    <div class="trstu-info-p"><div class="trlab-champs">
      <div class="trlab-champ"><label for="trSiNom">Nom</label><input class="tr-admin-input" id="trSiNom" maxlength="80" value="${trStuE(f.nom)}"></div>
      <div class="trlab-champ"><label for="trSiCat">Catégorie</label><select class="tr-admin-select" id="trSiCat"><option value="">—</option>${ref.categories.map(x => `<option value="${x.id}" ${x.id === f.categorie_id ? 'selected' : ''}>${trStuE(x.nom)}</option>`).join('')}</select></div>
      <div class="trlab-champ"><label for="trSiVer">Version (libellé)</label><input class="tr-admin-input" id="trSiVer" maxlength="30" value="${trStuE(f.version_libelle || '')}" placeholder="ex. 1.2"></div>
      <div class="trlab-champ"><label for="trSiAut">Auteur</label><input class="tr-admin-input" id="trSiAut" maxlength="80" value="${trStuE(f.auteur || '')}"></div></div>
      <div class="trlab-champ" style="margin-top:8px"><label for="trSiDesc">Description</label><textarea class="tr-admin-textarea" id="trSiDesc" rows="3" maxlength="2000">${trStuE(f.description)}</textarea></div>
      <div class="trlab-champ" style="margin-top:8px"><label for="trSiCar">Points forts (un par ligne)</label><textarea class="tr-admin-textarea" id="trSiCar" rows="4">${trStuE((f.caracteristiques || []).join('\n'))}</textarea></div>
      <div class="trlab-champ" style="margin-top:8px"><label for="trSiInf">Informations de présentation (notes, conditions)</label><textarea class="tr-admin-textarea" id="trSiInf" rows="3" maxlength="4000">${trStuE(f.informations || '')}</textarea></div>
      <p class="tr-admin-muted" style="font-size:12px">Statut actuel : ${trLabStatut(f.statut)} — il se change par le cycle de publication (bouton « Versions »).</p></div>
    <div class="trstu-info-p" hidden><div class="trlab-champ"><label>Image principale</label><div class="trlab-barre" style="margin:0"><input class="tr-admin-input" id="trSiImg" style="flex:1" value="${trStuE(f.image_couverture || '')}" placeholder="https://… (vide = miniature générée)"><button type="button" class="tr-admin-btn tr-admin-btn-light" onclick="trStuMediatheque(null,u=>{trStuInformations().then(()=>{document.querySelectorAll('.trstu-onglets button')[1]?.click();document.getElementById('trSiImg').value=u})})">Médiathèque</button></div></div>
      <div class="trlab-champ" style="margin-top:8px"><label for="trSiImgs">Images secondaires (une adresse https par ligne)</label><textarea class="tr-admin-textarea" id="trSiImgs" rows="4">${trStuE((f.images || []).join('\n'))}</textarea></div></div>
    <div class="trstu-info-p" hidden>${ref.etiquettes.map(e => { const lie = (f.etiquettes || []).some(x => x.id === e.id); return `<label style="display:inline-flex;align-items:center;gap:4px;margin:4px 10px 4px 0;font-size:12.5px"><input type="checkbox" ${lie ? 'checked' : ''} onchange="trLabLierEtiquette('${e.id}','${f.id}',this.checked)"> ${trLabEtiquettesHtml([e])}</label>`; }).join('') || '<p class="tr-admin-muted">Aucune étiquette.</p>'}
      <div class="trlab-barre" style="margin-top:10px"><input class="tr-admin-input" id="trSiNvEti" placeholder="Nouvelle étiquette" maxlength="40"><input type="color" id="trSiNvEtiC" value="#3868aa" aria-label="Couleur"><button type="button" class="tr-admin-btn tr-admin-btn-light" onclick="trStuCreerEtiquette()">Créer et ajouter</button></div>
      <p class="tr-admin-muted" style="font-size:11.5px">Les cases s’enregistrent immédiatement. La gestion complète des étiquettes (couleurs, ordre, visibilité) est aussi dans Studio → Étiquettes.</p></div>
    <div class="trstu-info-p" hidden><div class="tr-admin-callout" style="font-size:12px;margin-bottom:8px">Fermé aux restaurants tant que l’ouverture commerciale n’est pas autorisée : ces réglages sont préparés, pas exposés.</div><div class="trlab-champs">
      <div class="trlab-champ"><label for="trSiAcc">Accès</label><select class="tr-admin-select" id="trSiAcc">${Object.entries(TR_LAB_ACCES).map(([v, x]) => `<option value="${v}" ${v === c.type_acces ? 'selected' : ''}>${x}</option>`).join('')}</select></div>
      <div class="trlab-champ"><label for="trSiPrix">Prix (FCFA)</label><input class="tr-admin-input" type="number" min="0" step="500" id="trSiPrix" value="${Number(c.prix_fcfa) || 0}"></div></div>
      <p class="tr-admin-muted" style="font-size:11.5px">Promotions, formules et achats : Classement → Tarifs et accès.</p></div>
    <div class="trlab-barre" style="justify-content:flex-end;margin-top:12px"><button type="button" class="tr-admin-btn tr-admin-btn-light" onclick="trLabFermerModale()">Fermer</button><button type="button" class="tr-admin-btn tr-admin-btn-gold" onclick="trStuEnregistrerInfos()">Enregistrer</button></div>`);
}
async function trStuEnregistrerInfos() {
  const v = id => document.getElementById(id).value, lignes = id => v(id).split('\n').map(x => x.trim()).filter(Boolean);
  const img = v('trSiImg').trim(), imgs = lignes('trSiImgs');
  if (img && !/^(https:\/\/|\/assets\/)/.test(img)) { trAdminSetNotice('Image principale : adresse https:// attendue.', true); return; }
  if (imgs.some(u => !/^(https:\/\/|\/assets\/)/.test(u))) { trAdminSetNotice('Images secondaires : adresses https:// attendues.', true); return; }
  try {
    const f = await trLabAction('tr_admin_theme_enregistrer_meta', {p_theme: trLab.studio.themeId, p_meta: {nom: v('trSiNom'), categorie_id: v('trSiCat'), description: v('trSiDesc'), caracteristiques: lignes('trSiCar'), informations: v('trSiInf'),
      version_libelle: v('trSiVer'), auteur: v('trSiAut'), image_couverture: img, images: imgs}}, 'Informations du thème enregistrées.');
    const acc = v('trSiAcc'), prix = Math.max(0, Math.round(Number(v('trSiPrix')) || 0)), c = trLab.studio.fiche.commerce || {};
    if (acc !== c.type_acces || prix !== Number(c.prix_fcfa)) {
      if (acc === 'payant' && prix <= 0) { trAdminSetNotice('Un thème payant doit avoir un prix supérieur à 0.', true); return; }
      await trLabRpc('tr_admin_theme_commerce', {p_theme: trLab.studio.themeId, p_reglages: {type_acces: acc, prix_fcfa: prix}});
    }
    trLab.studio.fiche = Object.assign(trLab.studio.fiche, f || {}); trLabFermerModale(); void trLabRecharger();
  } catch (e) {}
}
async function trStuCreerEtiquette() {
  const nom = document.getElementById('trSiNvEti').value.trim(); if (!nom) return;
  try { const e = await trLabRpc('tr_admin_theme_etiquette', {p_action: 'creer', p_valeurs: {nom, couleur: document.getElementById('trSiNvEtiC').value, style: 'plein'}}); await trLabRpc('tr_admin_theme_etiquette', {p_action: 'lier', p_id: e.id, p_valeurs: {theme_id: trLab.studio.themeId}}); trLab.cache.ref = null; trLab.studio.fiche = await trLabRpc('tr_admin_theme_lire', {p_theme: trLab.studio.themeId}); trStuInformations(); trAdminSetNotice('Étiquette créée et ajoutée.', false); } catch (e) { trAdminSetNotice(e.message, true); }
}

/* --- Versions et publication (dans le Studio) */
async function trStuVersions() {
  const f = trLab.studio.fiche = await trLabRpc('tr_admin_theme_lire', {p_theme: trLab.studio.themeId});
  const etape = trLabEtapeCycle(f), i = TR_LAB_CYCLE.findIndex(x => x[0] === etape);
  const b = (action, texte, actif) => `<button type="button" class="tr-admin-btn tr-admin-btn-light" ${actif ? '' : 'disabled'} onclick="trLabFermerModale();trLabTransition('${f.id}','${action}').then(()=>trStuVersions())">${texte}</button>`;
  trLabModale(`<h3 style="margin:0 0 8px">Versions et publication</h3>
    <ol class="trlab-cycle">${TR_LAB_CYCLE.map(([k, l], j) => `<li class="${j < i ? 'fait' : j === i ? 'actuel' : ''}">${trStuE(l)}</li>`).join('')}</ol>
    <div class="trlab-barre">${trLabEtatPublication(f)} ${trLabPublierBouton(f, 'trLabFermerModale();')}</div>
    <p class="tr-admin-muted" style="font-size:11.5px">« Publier » enregistre vos modifications puis rend le thème disponible tout de suite dans la boutique, après une phrase de confirmation.</p>
    <div class="trlab-panneau" id="trLabPanneau" style="max-height:46vh">${trLabPanneauVersions(f)}</div>
    <div class="trlab-barre" style="justify-content:flex-end;margin-top:10px"><button type="button" class="tr-admin-btn tr-admin-btn-light" onclick="trLabFermerModale()">Fermer</button></div>`);
  document.querySelector('#trLabModale > div').classList.add('trstu-modale-large');
}
