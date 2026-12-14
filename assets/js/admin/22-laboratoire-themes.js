/* TerangaResto — LABORATOIRE DE THÈMES (administration privée uniquement).
   Module indépendant chargé avec le niveau « admin ». Toutes les lectures et écritures passent par les
   fonctions de la base tr_admin_theme_* (et tr_theme_apercu), qui refusent tout compte qui n'est pas
   administrateur de la plateforme et journalisent chaque action importante. Masquer ce menu n'est pas la
   protection : la base l'est. Migration : supabase/migrations-preparees/20261214_laboratoire_themes*.sql
   Aucun code n'est exécuté depuis un thème : définition JSON validée + CSS filtrée (voir commun/16). */
'use strict';

const TR_LAB_PAGES = [
  {id: 'vue', label: 'Vue d’ensemble', icone: 'fa-gauge-high'}, {id: 'studio', label: 'Studio de création', icone: 'fa-wand-magic-sparkles'},
  {id: 'bibliotheque', label: 'Bibliothèque', icone: 'fa-book-open'}, {id: 'classement', label: 'Classement', icone: 'fa-arrow-down-short-wide'},
  {id: 'parametres', label: 'Paramètres avancés', icone: 'fa-sliders'}
];
// Anciennes rubriques (v1) → rubrique + onglet v2 (liens internes conservés).
const TR_LAB_ALIAS = {apercu: ['studio', 'apercu'], boutique: ['classement', 'ordre'], etiquettes: ['classement', 'etiquettes'], tarifs: ['classement', 'tarifs'],
  publications: ['parametres', 'publications'], restaurants: ['parametres', 'restaurants'], options: ['parametres', 'general']};
const TR_LAB_SOUS = {
  studio: [['editeur', 'Éditeur visuel', 'fa-object-group'], ['code', 'Mode code', 'fa-code'], ['presentation', 'Aperçu commercial', 'fa-image'], ['apercu', 'Aperçu complet et publication', 'fa-display'], ['infos', 'Informations', 'fa-circle-info'], ['versions', 'Versions', 'fa-clock-rotate-left']],
  classement: [['ordre', 'Ordre et mise en avant'], ['affichage', 'Affichage de la boutique'], ['etiquettes', 'Étiquettes'], ['tarifs', 'Tarifs et achats']],
  parametres: [['general', 'Interrupteurs et accès'], ['publications', 'Publication et retraits'], ['restaurants', 'Restaurants et utilisations'], ['journal', 'Journal des modifications']]
};
const TR_LAB_BIBLIO = {
  tous: ['Tous les thèmes', 'Tous les thèmes, quel que soit leur état.'],
  publics: ['Thèmes publics', 'Publiés, mis à disposition et visibles dans la boutique des gestionnaires.'],
  test: ['Thèmes en test', 'Versions figées en test : visibles uniquement par l’administration.'],
  commences: ['En création', 'Brouillons et thèmes en cours de création, jamais visibles des restaurants.'],
  attente: ['En validation', 'Testés, en attente de validation.'],
  valides: ['Validés', 'Version de test validée, pas encore publiée.'],
  publies: ['Publiés (interne)', 'Version officielle ; la mise à disposition est une action séparée.'],
  disponibles: ['Disponibles', 'Publiés et mis à disposition dans le catalogue.'],
  masques: ['Publiés mais masqués', 'Version officielle validée mais pas visible des nouveaux restaurants.'],
  vente: ['Thèmes en vente', 'Payants, disponibles et achetables.'],
  gratuits: ['Thèmes gratuits', 'Accès gratuit (sous réserve des formules autorisées).'],
  payants: ['Thèmes payants', 'Achat unique en FCFA.'],
  promotions: ['Thèmes en promotion', 'Prix promotionnel actif aujourd’hui.'],
  premium: ['Réservés Premium', 'Inclus avec la formule Premium ou réservés à celle-ci.'],
  archives: ['Archivés ou suspendus', 'Retirés de la vente ou suspendus : les droits des acheteurs restent conservés (sauf suspension).'],
  utilises: ['Utilisés', 'Appliqués par au moins un restaurant.'],
  non_utilises: ['Non utilisés', 'Appliqués par aucun restaurant.'],
  populaires: ['Populaires', 'Classés par utilisations et sélections réelles.']
};
const TR_LAB_STATUTS = {brouillon: ['Brouillon', ''], creation: ['En création', ''], test: ['En test', 'blue'], attente: ['En validation', 'warn'], valide: ['Validé', 'blue'], publie: ['Publié (interne)', 'good'], archive: ['Archivé', ''], suspendu: ['Suspendu', 'bad']};
const TR_LAB_FORMULES = {free: 'Gratuit', starter: 'Starter', pro: 'Premium'};
const TR_LAB_ACCES = {gratuit: 'Gratuit', payant: 'Payant', abonnement: 'Inclus dans une formule'};
const TR_LAB_SECTIONS_ID = ['hero', 'galerie', 'categories', 'menu', 'meilleures_ventes', 'infos', 'avis'];
const trLab = {page: 'vue', token: 0, cache: {}, sous: {studio: 'editeur', classement: 'ordre', parametres: 'general', bibliotheque: 'accueil'},
  ress: {biblio: 'section', q: '', categorie: '', favoris: false, archives: false, page: 1, detail: null}, produits: {resto: null, q: '', categorie: ''},
  biblio: {filtre: 'tous', q: '', tri: 'maj', page: 1, categorie: '', etiquette: '', vue: 'tableau'},
  studio: {themeId: null, fiche: null, def: null, css: '', empreinte: null, mode: 'visuel', modifie: false, comparer: null},
  apercu: {themeId: null, version: null, appareil: 'telephone', largeur: 390, source: 'demo', slug: '', restoId: ''},
  resto: {q: '', theme: '', page: 1, detail: null, selection: new Set()}, achats: {statut: 'en_attente'}, journal: {page: 1}};

function trLabE(v) { return trAdminEscape(v == null ? '' : v); }
function trLabChip(t, ton) { return `<span class="tr-admin-chip ${ton || ''}">${trLabE(t)}</span>`; }
function trLabStatut(s) { const x = TR_LAB_STATUTS[s] || [s, '']; return trLabChip(x[0], x[1]); }
function trLabPrix(n) { return (Number(n) || 0).toLocaleString('fr-FR').replace(/ | /g, ' ') + ' FCFA'; }
function trLabD(v) { return v ? trAdminDate(v) : '—'; }
function trLabPage(p, sous) {
  if (TR_LAB_ALIAS[p]) { [p, sous] = [TR_LAB_ALIAS[p][0], sous || TR_LAB_ALIAS[p][1]]; }
  const cible = TR_LAB_PAGES.some(x => x.id === p) ? p : 'vue';
  if (trLab.page === 'studio' && (cible !== 'studio' || (sous && sous !== trLab.sous.studio))) {
    if (trLab.sous.studio === 'code' && typeof trIdeQuitterPossible === 'function' && !trIdeQuitterPossible()) return;
    if (trLab.studio.modifie && typeof trStuEnregistrer === 'function') void trStuEnregistrer(true);
  }
  trLab.page = cible; if (sous) trLab.sous[cible] = sous;
  void trLabCharger(trAdminLoadToken);
}
function trLabSous(p, sous) { trLabPage(p, sous); }
async function trLabRpc(nom, args) {
  const {data, error} = await supabaseClient.rpc(nom, args || {});
  if (error) {
    const absent = error.code === 'PGRST202' || /Could not find the function|does not exist/i.test(error.message || '');
    const e = new Error(absent ? 'MIGRATION_ABSENTE' : (error.message || 'Erreur serveur.')); e.code = absent ? 'MIGRATION_ABSENTE' : error.code; throw e;
  }
  return data;
}
async function trLabAction(nom, args, message) {
  try { const r = await trLabRpc(nom, args); if (message) trAdminSetNotice(message, false); return r; }
  catch (e) { trAdminSetNotice(e.code === 'MIGRATION_ABSENTE' ? 'Le Laboratoire de thèmes n’est pas encore installé sur le serveur (migration non appliquée).' : e.message, true); throw e; }
}
function trLabErreur(error) {
  if (error && error.code === 'MIGRATION_ABSENTE') return trAdminPanel('Migration non appliquée',
    `<div class="tr-admin-callout"><strong>Le Laboratoire de thèmes n’est pas encore installé sur le serveur.</strong> Les fichiers <code>supabase/migrations-appliquees/2026-12-14/20261214_laboratoire_themes.sql</code> puis <code>20261214_laboratoire_themes_amorce.sql</code> doivent être appliqués à la base. Aucune donnée n’est affichée tant que ce n’est pas fait : rien n’est simulé.</div>`);
  return trAdminPanel('Action refusée ou impossible', `<p class="tr-admin-muted">${trLabE(error && error.message || 'Erreur inconnue.')}</p>`);
}

/* ---------- styles du module ---------- */
function trLabStyles() {
  if (typeof trStuStyles === 'function') trStuStyles();
  if (document.getElementById('trLabStyles')) return;
  const s = document.createElement('style'); s.id = 'trLabStyles';
  s.textContent = `
  .trlab-nav{display:flex;gap:6px;overflow-x:auto;padding-bottom:6px;margin-bottom:14px;scrollbar-width:thin}
  .trlab-nav .tr-admin-btn{white-space:nowrap;flex-shrink:0}
  .trlab-cartes{display:grid;grid-template-columns:repeat(auto-fill,minmax(170px,1fr));gap:10px}
  .trlab-carte{background:#fff;border:1px solid rgba(0,0,0,.08);border-radius:14px;padding:12px 14px;text-align:left;cursor:pointer;min-height:88px;display:flex;flex-direction:column;gap:4px;font:inherit;color:inherit}
  .trlab-carte:hover,.trlab-carte:focus-visible{border-color:#c9962f;box-shadow:0 4px 14px rgba(0,0,0,.06)}
  .trlab-carte strong{font-size:24px;line-height:1}.trlab-carte span{font-size:12.5px;font-weight:700}.trlab-carte small{font-size:11px;color:#6b6b6b}
  .trlab-barre{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin-bottom:12px}
  .trlab-barre .tr-admin-input,.trlab-barre .tr-admin-select{max-width:100%}
  .trlab-tabs{display:flex;gap:6px;overflow-x:auto;padding-bottom:4px;margin-bottom:10px}
  .trlab-tabs button{white-space:nowrap;flex-shrink:0}
  .trlab-table{width:100%;border-collapse:collapse;font-size:12.5px}
  .trlab-table th,.trlab-table td{padding:8px;border-bottom:1px solid rgba(0,0,0,.07);text-align:left;vertical-align:middle}
  .trlab-table th{font-size:11px;text-transform:uppercase;letter-spacing:.03em;color:#6b6b6b;white-space:nowrap}
  .trlab-couv{width:64px}.trlab-couv .tr-theme-vignette{width:64px}
  .trlab-icone{border:1px solid rgba(0,0,0,.12);background:#fff;border-radius:8px;min-width:36px;min-height:36px;display:inline-flex;align-items:center;justify-content:center;cursor:pointer}
  .trlab-studio{display:grid;grid-template-columns:minmax(320px,440px) minmax(0,1fr);gap:14px;align-items:start}
  .trlab-panneau{background:#fff;border:1px solid rgba(0,0,0,.08);border-radius:14px;padding:12px;max-height:calc(100vh - 160px);overflow:auto}
  .trlab-groupe{border-top:1px solid rgba(0,0,0,.07);padding:10px 0}
  .trlab-groupe:first-child{border-top:0}
  .trlab-groupe h4{font-size:12.5px;margin:0 0 8px;text-transform:uppercase;letter-spacing:.04em;color:#6b6b6b}
  .trlab-champs{display:grid;grid-template-columns:1fr 1fr;gap:8px}
  .trlab-champ label{display:block;font-size:11.5px;font-weight:700;margin-bottom:3px}
  .trlab-champ input,.trlab-champ select,.trlab-champ textarea{width:100%;box-sizing:border-box}
  .trlab-couleur{display:flex;gap:6px;align-items:center}.trlab-couleur input[type=color]{width:38px;height:34px;padding:0;border:1px solid #ddd;border-radius:8px;flex-shrink:0}
  .trlab-sections li{display:flex;align-items:center;gap:6px;padding:7px 8px;border:1px solid rgba(0,0,0,.1);border-radius:10px;margin-bottom:6px;background:#fafafa;cursor:grab;font-size:12.5px}
  .trlab-sections li.glisse{opacity:.4}.trlab-sections li .poignee{cursor:grab;color:#999}
  .trlab-sections li select{max-width:136px;min-width:120px}
  .trlab-code{width:100%;min-height:320px;font:12px/1.5 ui-monospace,Menlo,Consolas,monospace;border:1px solid #ddd;border-radius:10px;padding:10px;box-sizing:border-box;white-space:pre;tab-size:2}
  .trlab-cadre{background:#e7e3dd;border-radius:14px;padding:10px;overflow:auto;display:flex;justify-content:center;min-height:200px}
  .trlab-cadre iframe{border:0;background:#fff;border-radius:10px;box-shadow:0 10px 30px rgba(0,0,0,.18);height:min(76vh,860px);max-width:none}
  .trlab-diff{font:12px/1.5 ui-monospace,Menlo,monospace;white-space:pre-wrap;word-break:break-all;background:#fafafa;border:1px solid #eee;border-radius:10px;padding:10px;max-height:420px;overflow:auto}
  .trlab-diff .plus{background:#e6f6ec;color:#11633e;display:block}.trlab-diff .moins{background:#fdeaea;color:#9b1c1c;display:block}
  .trlab-liste-ordre li{display:flex;gap:8px;align-items:center;border:1px solid rgba(0,0,0,.1);border-radius:10px;padding:8px;margin-bottom:6px;background:#fff;cursor:grab}
  .trlab-modale{position:fixed;inset:0;background:rgba(0,0,0,.45);z-index:9000;display:flex;align-items:center;justify-content:center;padding:16px}
  .trlab-modale > div{background:#fff;border-radius:16px;max-width:560px;width:100%;max-height:90vh;overflow:auto;padding:18px}
  .trlab-nav .tr-admin-btn i{margin-right:4px}
  .trlab-kpis{display:grid;grid-template-columns:repeat(auto-fill,minmax(118px,1fr));gap:8px}
  .trlab-kpi{border:1px solid rgba(0,0,0,.08);background:#fff;border-radius:12px;padding:10px 12px;text-align:left;cursor:pointer;font:inherit;color:inherit;display:flex;flex-direction:column;gap:2px}
  .trlab-kpi:hover,.trlab-kpi:focus-visible{border-color:#c9962f;box-shadow:0 3px 12px rgba(0,0,0,.06)}
  .trlab-kpi strong{font-size:22px;line-height:1.1}.trlab-kpi span{font-size:11.5px;font-weight:700;color:#555}
  .trlab-vue{display:grid;grid-template-columns:minmax(0,1fr) 320px;gap:12px;align-items:start}
  .trlab-deux{display:grid;grid-template-columns:1fr 1fr;gap:12px}
  .trlab-liste{list-style:none;margin:0;padding:0}.trlab-liste li{padding:6px 0;border-bottom:1px solid rgba(0,0,0,.05);font-size:12.5px}.trlab-liste li:last-child{border-bottom:0}
  .trlab-alerte{padding-left:10px!important;border-left:3px solid #94a3b8}.trlab-alerte.danger{border-left-color:#dc2626}.trlab-alerte.attention{border-left-color:#d97706}.trlab-alerte.info{border-left-color:#2563eb}
  .trlab-etat{margin:0;display:grid;gap:6px}.trlab-etat div{display:flex;justify-content:space-between;gap:8px;align-items:center;font-size:12.5px}.trlab-etat dt{color:#555}.trlab-etat dd{margin:0}
  .trlab-raccourcis{display:grid;gap:6px}.trlab-raccourcis .tr-admin-btn{justify-content:flex-start;width:100%}
  .trlab-biblios{display:grid;grid-template-columns:repeat(auto-fill,minmax(250px,1fr));gap:12px}
  .trlab-biblio{border:1px solid rgba(0,0,0,.08);border-radius:16px;background:#fff;padding:16px;text-align:left;cursor:pointer;font:inherit;color:inherit;display:flex;flex-direction:column;gap:6px;position:relative;overflow:hidden;min-height:150px}
  .trlab-biblio::before{content:'';position:absolute;inset:0 0 auto 0;height:4px;background:var(--c)}
  .trlab-biblio:hover,.trlab-biblio:focus-visible{border-color:var(--c);box-shadow:0 8px 22px rgba(0,0,0,.08);transform:translateY(-2px)}
  .trlab-biblio .ic{width:42px;height:42px;border-radius:12px;display:flex;align-items:center;justify-content:center;background:color-mix(in srgb,var(--c) 14%,#fff);color:var(--c);font-size:19px}
  .trlab-biblio strong{font-size:15px}.trlab-biblio small{color:#666;font-size:12px;line-height:1.4}.trlab-biblio .nb{margin-top:auto;font-size:11.5px;font-weight:800;color:var(--c)}
  .trlab-ress-grille{display:grid;grid-template-columns:repeat(auto-fill,minmax(230px,1fr));gap:10px}
  .trlab-ress{border:1px solid rgba(0,0,0,.08);border-radius:14px;background:#fff;overflow:hidden;display:flex;flex-direction:column}
  .trlab-ress-img{width:100%;height:140px;object-fit:cover;display:block;background:#f4f1ec;overflow:hidden}
  .trlab-ress .corps{padding:10px 12px;flex:1}.trlab-ress .corps strong{font-size:13px;display:block}.trlab-ress .corps small{color:#777;font-size:11px}.trlab-ress .corps p{font-size:12px;color:#555;margin:6px 0 0}
  .trlab-ress .outils{display:flex;flex-wrap:wrap;gap:4px;padding:0 12px 12px}.trlab-ress .outils .tr-admin-btn{min-height:30px;padding:4px 9px;font-size:11.5px}
  .trlab-pres{display:grid;grid-template-columns:minmax(300px,400px) minmax(0,1fr);gap:14px;align-items:start}
  .trlab-cycle{list-style:none;display:flex;flex-wrap:wrap;gap:4px;padding:0;margin:0 0 12px;counter-reset:c}
  .trlab-cycle li{counter-increment:c;font-size:11.5px;font-weight:700;padding:6px 10px;border-radius:999px;background:#f1f1f1;color:#888}
  .trlab-cycle li::before{content:counter(c) ' · '}.trlab-cycle li.fait{background:#e6f6ec;color:#11633e}.trlab-cycle li.actuel{background:#1f2330;color:#fff}
  .trlab-inter{display:flex;gap:10px;align-items:flex-start;padding:9px 0;border-bottom:1px solid rgba(0,0,0,.06);cursor:pointer}
  .trlab-inter input{margin-top:3px;width:18px;height:18px;flex-shrink:0}.trlab-inter strong{font-size:13px;display:block}.trlab-inter small{color:#6b6b6b;font-size:12px;display:block}
  .trlab-inter.bloque{opacity:.6;cursor:not-allowed}.trlab-inter.grand strong{font-size:15px}
  .trlab-expo{border:2px solid #16a34a;border-radius:12px;padding:12px 14px;background:#f0fdf4}.trlab-expo.ouverte{border-color:#d97706;background:#fffbeb}
  @media (max-width:1100px){.trlab-vue{grid-template-columns:1fr}.trlab-pres{grid-template-columns:1fr}}
  @media (max-width:700px){.trlab-deux{grid-template-columns:1fr}}
  @media (max-width:1000px){.trlab-studio{grid-template-columns:1fr}.trlab-panneau{max-height:none}}
  @media (max-width:760px){
    .trlab-table thead{display:none}.trlab-table,.trlab-table tbody,.trlab-table tr,.trlab-table td{display:block;width:100%;box-sizing:border-box}
    .trlab-table tr{border:1px solid rgba(0,0,0,.08);border-radius:12px;margin-bottom:10px;padding:8px;background:#fff}
    .trlab-table td{display:flex;justify-content:space-between;gap:10px;border:0;padding:4px 2px;text-align:right}
    .trlab-table td::before{content:attr(data-l);font-weight:700;color:#6b6b6b;text-align:left}
    .trlab-table td.trlab-couv{justify-content:center}.trlab-table td.trlab-couv::before{display:none}.trlab-couv .tr-theme-vignette{width:160px}
    .trlab-champs{grid-template-columns:1fr}
  }`;
  document.head.appendChild(s);
}
function trLabNav() {
  const sous = TR_LAB_SOUS[trLab.page];
  const montrerSous = sous && !(trLab.page === 'studio' && !trLab.studio.themeId);
  return `<nav class="trlab-nav" aria-label="Rubriques du Laboratoire de thèmes">${TR_LAB_PAGES.map(p =>
    `<button type="button" class="tr-admin-btn ${trLab.page === p.id ? 'tr-admin-btn-gold' : 'tr-admin-btn-light'}" aria-current="${trLab.page === p.id ? 'page' : 'false'}" onclick="trLabPage('${p.id}')"><i class="fa-solid ${p.icone}" aria-hidden="true"></i> ${trLabE(p.label)}</button>`).join('')}</nav>
    ${montrerSous ? `<div class="trlab-tabs" role="tablist" aria-label="Onglets">${sous.map(([k, l, ic]) => `<button type="button" role="tab" aria-selected="${trLab.sous[trLab.page] === k}" class="tr-admin-btn ${trLab.sous[trLab.page] === k ? 'tr-admin-btn-dark' : 'tr-admin-btn-light'}" onclick="trLabSous('${trLab.page}','${k}')">${ic ? `<i class="fa-solid ${ic}" aria-hidden="true"></i> ` : ''}${trLabE(l)}</button>`).join('')}</div>` : ''}`;
}
async function trLabCharger(token) {
  trLabStyles();
  const el = document.getElementById('trAdminContent'); if (!el) return;
  const t = ++trLab.token;
  el.innerHTML = trLabNav() + '<div class="tr-admin-loading"><span class="tr-admin-spinner"></span><p>Chargement des données vérifiées par le serveur…</p></div>';
  let corps;
  try {
    corps = await ({vue: trLabVue, studio: trLabStudio, bibliotheque: trLabRubriqueBiblio, classement: trLabRubriqueClassement, parametres: trLabRubriqueParametres}[trLab.page])();
  } catch (error) { corps = trLabErreur(error); }
  if (t !== trLab.token || (token && token !== trAdminLoadToken)) return;
  el.innerHTML = trLabNav() + corps;
  const so = trLab.sous[trLab.page];
  if (trLab.page === 'studio' && trLab.studio.themeId) {
    if (so === 'editeur') trStuApresRendu(); else if (so === 'code') { trIdeApresRendu(); trIdeApercuApresChargement(); } else if (so === 'apercu') trLabStudioApres(); else if (so === 'presentation') trLabPresApres();
  }
  if (trLab.page === 'classement' && so === 'ordre') trLabOrdreActiver();
  if (trLab.page === 'classement' && so === 'affichage') trLabVitrineApres();
  if (trLab.page === 'parametres' && so === 'general') trLabAfficherCategories();
  if (trLab.page === 'bibliotheque' && so === 'ressources') void trLabRessRendus();
}
async function trLabRubriqueClassement() {
  return ({ordre: trLabBoutique, affichage: trLabVitrine, etiquettes: trLabEtiquettes, tarifs: trLabTarifs}[trLab.sous.classement] || trLabBoutique)();
}
async function trLabRubriqueParametres() {
  return ({general: trLabOptions, publications: trLabPublications, restaurants: trLabRestaurants, journal: trLabJournal}[trLab.sous.parametres] || trLabOptions)();
}
async function trLabRecharger() { await trLabCharger(trAdminLoadToken); }

/* ---------- références communes ---------- */
async function trLabReferences(force) {
  if (!force && trLab.cache.ref && Date.now() - trLab.cache.refLe < 30000) return trLab.cache.ref;
  const [categories, etiquettes] = await Promise.all([trLabRpc('tr_admin_theme_categorie', {p_action: 'liste'}), trLabRpc('tr_admin_theme_etiquette', {p_action: 'liste'})]);
  trLab.cache.ref = {categories: categories || [], etiquettes: etiquettes || []}; trLab.cache.refLe = Date.now();
  return trLab.cache.ref;
}
function trLabEtiquettesHtml(liste) {
  return (liste || []).map(e => {
    const st = e.style === 'contour' ? `border:1px solid ${e.couleur};color:${e.couleur}` : e.style === 'doux' ? `background:${e.couleur}22;color:${e.couleur}` : `background:${e.couleur};color:#fff`;
    return `<span style="display:inline-flex;border-radius:999px;padding:1px 8px;font-size:10.5px;font-weight:700;margin:1px;${st};${e.active === false ? 'opacity:.45' : ''}">${trLabE(e.nom)}</span>`;
  }).join('');
}
function trLabCouv(t) { return t.image_couverture ? `<img src="${trLabE(t.image_couverture)}" alt="" style="width:100%;aspect-ratio:4/3;object-fit:cover;border-radius:8px">` : trThemeVignette(t.definition_apercu, {rayon: '6px'}); }
function trLabCommerceResume(c) {
  c = c || {};
  if (c.type_acces === 'gratuit') return 'Gratuit';
  if (c.type_acces === 'abonnement') return 'Inclus : ' + ((c.formules_incluses || []).map(f => TR_LAB_FORMULES[f] || f).join(', ') || '—');
  return (c.en_promo ? `<s>${trLabPrix(c.prix_fcfa)}</s> ` : '') + trLabPrix(c.prix_effectif);
}
function trLabVisibleGestionnaire(t) { const c = t.commerce || {}; return t.statut === 'publie' && c.disponible_catalogue && c.visible_boutique && !c.masque_nouveaux; }

/* 1. VUE D'ENSEMBLE ------------------------------------------------------------------------------ */
async function trLabVue() {
  const d = await trLabRpc('tr_admin_theme_tableau'); const k = d.compteurs || {}, r = d.reglages || {}, res = d.ressources || {};
  const comp = (filtre, titre, ton) => `<button type="button" class="trlab-kpi ${ton || ''}" onclick="trLabOuvrirBiblio('${filtre}')"><strong>${Number(k[filtre] || 0)}</strong><span>${trLabE(titre)}</span></button>`;
  const val = (v, titre, action) => `<button type="button" class="trlab-kpi" onclick="${action}"><strong>${trLabE(v)}</strong><span>${trLabE(titre)}</span></button>`;
  const ligneTheme = x => `<li><button type="button" class="tr-admin-inline-link" onclick="trLabOuvrirStudio('${x.id}')">${trLabE(x.nom)}</button> ${trLabStatut(x.statut)}<span class="tr-admin-muted"> · ${trLabD(x.date)}</span></li>`;
  const liste = (l, vide) => (l || []).length ? `<ul class="trlab-liste">${l.map(ligneTheme).join('')}</ul>` : `<p class="tr-admin-muted" style="font-size:12px">${vide}</p>`;
  const pop = (d.par_theme || []).filter(t => t.restaurants || t.selections || t.previsualisations || t.achats || t.consultations)
    .sort((a, b) => (b.restaurants * 3 + b.selections * 2 + b.consultations) - (a.restaurants * 3 + a.selections * 2 + a.consultations)).slice(0, 6);
  const etat = [
    ['Laboratoire', r.laboratoire_actif ? ['Actif', 'good'] : ['Désactivé (urgence)', 'bad']],
    ['Exposition aux restaurants', r.exposition_restaurants ? ['Ouverte', 'warn'] : ['Fermée (phase 1)', 'good']],
    ['Rubrique des gestionnaires', r.module_actif ? ['Visible', 'warn'] : ['Masquée', '']],
    ['Boutique', r.boutique_active && r.exposition_restaurants && r.module_actif ? ['Ouverte', 'warn'] : ['Fermée', '']],
    ['Achats', r.achats_autorises && r.exposition_restaurants && r.module_actif ? ['Autorisés', 'warn'] : ['Fermés', '']],
    ['Application aux sites publics', r.utilisation_active && r.exposition_restaurants ? ['Active', 'warn'] : ['Aucune application', '']],
    ['Publication interne', r.publication_active ? ['Autorisée', 'good'] : ['Bloquée', 'bad']],
    ['Assistance IA', r.ia_active ? ['Active · ' + r.ia_quota_jour + ' / jour', 'good'] : ['Désactivée', '']]];
  const alertes = d.alertes || [];
  return `${trLabBandeauPhase(r)}
    <div class="trlab-vue">
      <div class="trlab-vue-principal">
        ${trAdminPanel('Thèmes', `<div class="trlab-kpis">${comp('tous', 'Au total')}${comp('commences', 'En création')}${comp('test', 'En test')}${comp('valides', 'Validés')}${comp('publies', 'Publiés')}${comp('disponibles', 'Disponibles')}${comp('masques', 'Publiés masqués')}${comp('archives', 'Archivés / suspendus')}</div>
          <div class="trlab-kpis" style="margin-top:8px">${comp('gratuits', 'Gratuits')}${comp('payants', 'Payants')}${comp('premium', 'Premium')}${comp('utilises', 'Utilisés')}
          ${val(d.consultations, 'Consultations', "trLabOuvrirBiblio('tous','populaires')")}${val(d.restaurants_avec_theme, 'Utilisations', "trLabPage('parametres','restaurants')")}${val(d.achats_confirmes, 'Achats confirmés', "trLab.achats.statut='confirme';trLabPage('classement','tarifs')")}${val(trLabPrix(d.revenus_fcfa), 'Revenus confirmés', "trLab.achats.statut='confirme';trLabPage('classement','tarifs')")}</div>`, 'Chaque chiffre est lu dans la base et ouvre la liste correspondante. Rien n’est estimé.')}
        <div class="trlab-deux">
          ${trAdminPanel('Dernières créations', liste(d.dernieres_creations, 'Aucun thème créé.'))}
          ${trAdminPanel('Dernières modifications', liste(d.dernieres_modifications, 'Aucune modification.'))}
          ${trAdminPanel('Dernières publications', liste(d.dernieres_publications, 'Aucune publication pour l’instant.'))}
          ${trAdminPanel('Les plus utilisés', pop.length ? `<ul class="trlab-liste">${pop.map(t => `<li><button type="button" class="tr-admin-inline-link" onclick="trLabOuvrirStudio('${t.id}')">${trLabE(t.nom)}</button><span class="tr-admin-muted"> · ${t.restaurants} restaurant(s) · ${t.selections} sélection(s) · ${t.consultations} consultation(s)</span></li>`).join('')}</ul>` : '<p class="tr-admin-muted" style="font-size:12px">Aucune utilisation réelle enregistrée : ce classement se remplira avec les sélections et consultations des restaurants.</p>')}
        </div>
        ${trAdminPanel('Activité récente', (d.activite || []).length ? `<ul class="trlab-liste">${d.activite.map(x => `<li><code style="font-size:11px">${trLabE(x.element)}</code><span class="tr-admin-muted"> · ${trLabE(x.admin || 'système')} · ${trLabD(x.date)}</span></li>`).join('')}</ul><button type="button" class="tr-admin-inline-link" onclick="trLabPage('parametres','journal')">Voir tout le journal</button>` : '<p class="tr-admin-muted" style="font-size:12px">Aucune action enregistrée.</p>')}
      </div>
      <div class="trlab-vue-cote">
        ${trAdminPanel('Raccourcis', `<div class="trlab-raccourcis">
          <button type="button" class="tr-admin-btn tr-admin-btn-gold" onclick="trLabNouveauTheme()"><i class="fa-solid fa-plus"></i> Créer un thème</button>
          <button type="button" class="tr-admin-btn tr-admin-btn-light" onclick="trLabPage('studio')"><i class="fa-solid fa-wand-magic-sparkles"></i> Ouvrir le Studio</button>
          <button type="button" class="tr-admin-btn tr-admin-btn-light" onclick="trLabPage('bibliotheque','accueil')"><i class="fa-solid fa-book-open"></i> Bibliothèque</button>
          <button type="button" class="tr-admin-btn tr-admin-btn-light" onclick="trLabPage('classement')"><i class="fa-solid fa-arrow-down-short-wide"></i> Classement</button></div>`)}
        ${trAdminPanel('Alertes', alertes.length ? `<ul class="trlab-liste">${alertes.map(a => `<li class="trlab-alerte ${trLabE(a.niveau)}">${a.theme ? `<button type="button" class="tr-admin-inline-link" onclick="trLabOuvrirStudio('${a.theme}')">${trLabE(a.texte)}</button>` : a.cible === 'achats' ? `<button type="button" class="tr-admin-inline-link" onclick="trLab.achats.statut='en_attente';trLabPage('classement','tarifs')">${trLabE(a.texte)}</button>` : trLabE(a.texte)}</li>`).join('')}</ul>` : '<p class="tr-admin-muted" style="font-size:12px">Aucune alerte.</p>')}
        ${trAdminPanel('État du système', `<dl class="trlab-etat">${etat.map(([l, [v, ton]]) => `<div><dt>${trLabE(l)}</dt><dd>${trLabChip(v, ton)}</dd></div>`).join('')}</dl><button type="button" class="tr-admin-inline-link" onclick="trLabPage('parametres','general')">Modifier les interrupteurs</button>`)}
        ${trAdminPanel('Bibliothèque', `<dl class="trlab-etat">${[['section', 'Sections'], ['modele', 'Modèles'], ['composant', 'Composants'], ['animation', 'Animations'], ['palette', 'Palettes'], ['typographie', 'Typographies'], ['media', 'Médias']].map(([b, l]) => `<div><dt><button type="button" class="tr-admin-inline-link" onclick="trLabOuvrirRessources('${b}')">${l}</button></dt><dd>${Number(res[b] || 0)}</dd></div>`).join('')}</dl>`)}
      </div></div>`;
}
function trLabBandeauPhase(r) {
  r = r || {};
  if (r.laboratoire_actif === false) return `<div class="tr-admin-callout" style="margin-bottom:12px;border-color:#c0392b"><strong>Laboratoire désactivé (interrupteur d’urgence).</strong> Lecture seule : aucune modification possible, aucun thème appliqué nulle part. Aucune donnée n’a été supprimée. <button type="button" class="tr-admin-inline-link" onclick="trLabPage('parametres','general')">Réactiver dans Paramètres avancés</button></div>`;
  if (!r.exposition_restaurants) return `<div class="tr-admin-callout" style="margin-bottom:12px"><strong>Phase 1 — administration uniquement.</strong> Verrou serveur actif : la rubrique des gestionnaires, la boutique, l’achat, l’application aux sites publics et le thème par défaut sont fermés pour tous les restaurants et employés, quels que soient les réglages. Vous pouvez tout créer, tester, publier en interne et prévisualiser ici. L’ouverture exige une confirmation explicite dans Paramètres avancés.</div>`;
  return r.module_actif ? '' : `<div class="tr-admin-callout" style="margin-bottom:12px"><strong>Rubrique gestionnaire désactivée.</strong> Activez-la dans <button type="button" class="tr-admin-inline-link" onclick="trLabPage('parametres','general')">Paramètres avancés</button> quand les thèmes sont prêts.</div>`;
}
function trLabOuvrirBiblio(filtre, tri) { Object.assign(trLab.biblio, {filtre: TR_LAB_BIBLIO[filtre] ? filtre : 'tous', page: 1, tri: tri || trLab.biblio.tri}); trLabPage('bibliotheque', 'themes'); }
function trLabOuvrirRessources(b) { Object.assign(trLab.ress, {biblio: b, q: '', categorie: '', page: 1, archives: false, favoris: false}); trLabPage('bibliotheque', 'ressources'); }

/* 2. BIBLIOTHÈQUE : THÈMES ----------------------------------------------------------------------- */
async function trLabBibliotheque() {
  const b = trLab.biblio;
  const [ref, tab, l] = await Promise.all([trLabReferences(), trLabRpc('tr_admin_theme_tableau'),
    trLabRpc('tr_admin_theme_liste', {p_filtre: b.filtre, p_recherche: b.q || null, p_tri: b.tri, p_page: b.page, p_taille: 20, p_categorie: b.categorie || null, p_etiquette: b.etiquette || null})]);
  const k = tab.compteurs || {}, info = TR_LAB_BIBLIO[b.filtre];
  const pages = Math.max(1, Math.ceil((l.total || 0) / 20));
  const lignes = l.lignes || [];
  const tabs = `<div class="trlab-tabs" role="tablist">${Object.entries(TR_LAB_BIBLIO).map(([id, [t]]) => `<button type="button" role="tab" aria-selected="${b.filtre === id}" class="tr-admin-btn ${b.filtre === id ? 'tr-admin-btn-dark' : 'tr-admin-btn-light'}" onclick="trLabOuvrirBiblio('${id}')">${trLabE(t)} <span class="tr-admin-muted">(${Number(k[id] || 0)})</span></button>`).join('')}</div>`;
  const barre = `<div class="trlab-barre">
    <input class="tr-admin-input" type="search" placeholder="Rechercher (nom, identifiant, description)" aria-label="Rechercher" value="${trLabE(b.q)}" onkeydown="if(event.key==='Enter'){trLab.biblio.q=this.value;trLab.biblio.page=1;trLabRecharger()}" style="flex:1 1 220px">
    <select class="tr-admin-select" aria-label="Catégorie" onchange="trLab.biblio.categorie=this.value;trLab.biblio.page=1;trLabRecharger()"><option value="">Toutes catégories</option>${ref.categories.map(c => `<option value="${c.id}" ${c.id === b.categorie ? 'selected' : ''}>${trLabE(c.nom)}</option>`).join('')}</select>
    <select class="tr-admin-select" aria-label="Étiquette" onchange="trLab.biblio.etiquette=this.value;trLab.biblio.page=1;trLabRecharger()"><option value="">Toutes étiquettes</option>${ref.etiquettes.map(e => `<option value="${e.id}" ${e.id === b.etiquette ? 'selected' : ''}>${trLabE(e.nom)}</option>`).join('')}</select>
    <select class="tr-admin-select" aria-label="Tri" onchange="trLab.biblio.tri=this.value;trLabRecharger()">${[['maj', 'Dernière modification'], ['nom', 'Nom'], ['creation', 'Création'], ['publication', 'Publication'], ['populaires', 'Popularité'], ['vitrine', 'Ordre de la boutique']].map(([v, t]) => `<option value="${v}" ${v === b.tri ? 'selected' : ''}>${t}</option>`).join('')}</select>
    <button type="button" class="tr-admin-btn tr-admin-btn-light" onclick="trLab.biblio.q='';trLab.biblio.categorie='';trLab.biblio.etiquette='';trLab.biblio.page=1;trLabRecharger()">Réinitialiser</button>
    <button type="button" class="tr-admin-btn tr-admin-btn-gold" onclick="trLabNouveauTheme()">Nouveau thème</button></div>`;
  const vide = `<div class="tr-admin-empty">${b.q || b.categorie || b.etiquette ? 'Aucun thème ne correspond à cette recherche ou à ces filtres.' : `Cette bibliothèque est vide : ${trLabE(info[1].charAt(0).toLowerCase() + info[1].slice(1))}`}</div>`;
  const table = `<div class="tr-admin-table-wrap"><table class="trlab-table"><thead><tr><th>Couverture</th><th>Nom</th><th>Catégorie</th><th>Identifiant</th><th>Version</th><th>Statut</th><th>Prix</th><th>Gratuit / payant</th><th>Promotion</th><th>Formules</th><th>Restaurants</th><th>Vues</th><th>Créé</th><th>Publié</th><th>Gestionnaire</th><th>Actions</th></tr></thead><tbody>
    ${lignes.map(t => { const c = t.commerce || {}; return `<tr>
      <td class="trlab-couv" data-l="Couverture">${trLabCouv(t)}</td>
      <td data-l="Nom"><strong>${trLabE(t.nom)}</strong><div>${trLabEtiquettesHtml(t.etiquettes)}</div></td>
      <td data-l="Catégorie">${trLabE(t.categorie || '—')}</td><td data-l="Identifiant"><code style="font-size:11px">${trLabE(t.slug)}</code></td>
      <td data-l="Version">${t.version_publiee ? 'v' + t.version_publiee.numero : '—'}${t.version_test ? ` <span class="tr-admin-muted">(test v${t.version_test.numero})</span>` : ''}${t.version_brouillon ? ` <span class="tr-admin-muted">(brouillon v${t.version_brouillon.numero})</span>` : ''}</td>
      <td data-l="Statut">${trLabStatut(t.statut)}</td><td data-l="Prix">${trLabCommerceResume(c)}</td><td data-l="Accès">${trLabE(TR_LAB_ACCES[c.type_acces] || '—')}</td>
      <td data-l="Promotion">${c.en_promo ? trLabChip('Active', 'warn') : c.promo_prix_fcfa ? trLabChip('Programmée', '') : '—'}</td>
      <td data-l="Formules">${(c.formules_autorisees || []).length ? trLabE(c.formules_autorisees.map(f => TR_LAB_FORMULES[f]).join(', ')) : 'Toutes'}${(c.formules_incluses || []).length ? `<div class="tr-admin-muted">Inclus : ${trLabE(c.formules_incluses.map(f => TR_LAB_FORMULES[f]).join(', '))}</div>` : ''}</td>
      <td data-l="Restaurants">${t.restaurants}</td><td data-l="Vues">${Number(t.previsualisations) + Number(t.consultations)}</td>
      <td data-l="Créé">${trLabD(t.cree_le)}</td><td data-l="Publié">${trLabD(t.publie_le)}</td>
      <td data-l="Gestionnaire">${trLabVisibleGestionnaire(t) ? trLabChip('Visible', 'good') : trLabChip('Invisible', '')}</td>
      <td data-l="Actions"><span style="display:inline-flex;gap:4px;flex-wrap:wrap">
        <button type="button" class="trlab-icone" title="Prévisualiser" aria-label="Prévisualiser ${trLabE(t.nom)}" onclick="trLabOuvrirApercu('${t.id}')"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M2.5 12S6 5 12 5s9.5 7 9.5 7-3.5 7-9.5 7-9.5-7-9.5-7z"/><circle cx="12" cy="12" r="3"/></svg></button>
        <button type="button" class="tr-admin-btn tr-admin-btn-light" onclick="trLabOuvrirStudio('${t.id}')">Modifier</button>
        <button type="button" class="tr-admin-btn tr-admin-btn-light" onclick="trLabDupliquer('${t.id}')">Dupliquer</button></span></td></tr>`; }).join('')}</tbody></table></div>`;
  const pagination = pages > 1 ? `<div class="trlab-barre" style="justify-content:center;margin-top:10px"><button type="button" class="tr-admin-btn tr-admin-btn-light" ${b.page <= 1 ? 'disabled' : ''} onclick="trLab.biblio.page--;trLabRecharger()">Précédent</button><span class="tr-admin-muted">Page ${b.page} / ${pages} · ${l.total} thème(s)</span><button type="button" class="tr-admin-btn tr-admin-btn-light" ${b.page >= pages ? 'disabled' : ''} onclick="trLab.biblio.page++;trLabRecharger()">Suivant</button></div>` : `<p class="tr-admin-muted" style="margin-top:8px">${l.total} thème(s)</p>`;
  return tabs + trAdminPanel(info[0], barre + (lignes.length ? table + pagination : vide), info[1]);
}
async function trLabNouveauTheme() {
  const ref = await trLabReferences();
  trLabModale(`<h3 style="margin:0 0 10px">Nouveau thème</h3>
    <div class="trlab-champs"><div class="trlab-champ"><label for="trLabNvNom">Nom</label><input class="tr-admin-input" id="trLabNvNom" maxlength="80" oninput="document.getElementById('trLabNvSlug').value=this.value.normalize('NFD').replace(/[\\u0300-\\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'').slice(0,60)"></div>
    <div class="trlab-champ"><label for="trLabNvSlug">Identifiant</label><input class="tr-admin-input" id="trLabNvSlug" maxlength="60" pattern="[a-z0-9-]+"></div>
    <div class="trlab-champ"><label for="trLabNvCat">Catégorie</label><select class="tr-admin-select" id="trLabNvCat"><option value="">—</option>${ref.categories.map(c => `<option value="${c.id}">${trLabE(c.nom)}</option>`).join('')}</select></div>
    <div class="trlab-champ"><label for="trLabNvBase">Partir de</label><select class="tr-admin-select" id="trLabNvBase"><option value="">Apparence classique</option></select></div></div>
    <p class="tr-admin-muted">Le thème est créé en brouillon : invisible des restaurants jusqu’à sa publication et sa mise à disposition explicites.</p>
    <div class="trlab-barre" style="justify-content:flex-end"><button type="button" class="tr-admin-btn tr-admin-btn-light" onclick="trLabFermerModale()">Annuler</button><button type="button" class="tr-admin-btn tr-admin-btn-gold" onclick="trLabCreer()">Créer le brouillon</button></div>`);
}
async function trLabCreer() {
  const nom = document.getElementById('trLabNvNom').value.trim(), slug = document.getElementById('trLabNvSlug').value.trim();
  if (nom.length < 2 || !/^[a-z0-9][a-z0-9-]{1,58}[a-z0-9]$/.test(slug)) { trAdminSetNotice('Indiquez un nom et un identifiant valide (lettres minuscules, chiffres, tirets ; 3 à 60 caractères).', true); return; }
  try {
    const t = await trLabAction('tr_admin_theme_creer', {p_meta: {nom, slug, categorie_id: document.getElementById('trLabNvCat').value}}, 'Brouillon créé.');
    trLabFermerModale(); trLabOuvrirStudio(t.id);
  } catch (e) {}
}
async function trLabDupliquer(id) {
  if (!confirm('Dupliquer ce thème ? La copie est créée en brouillon, sans prix, sans étiquettes et invisible des restaurants.')) return;
  try { const t = await trLabAction('tr_admin_theme_dupliquer', {p_theme: id}, 'Copie créée en brouillon.'); trLabOuvrirStudio(t.id); } catch (e) {}
}
function trLabModale(html) { trLabFermerModale(); const m = document.createElement('div'); m.className = 'trlab-modale'; m.id = 'trLabModale'; m.setAttribute('role', 'dialog'); m.setAttribute('aria-modal', 'true'); m.innerHTML = `<div>${html}</div>`; m.addEventListener('click', e => { if (e.target === m) trLabFermerModale(); }); document.body.appendChild(m); m.querySelector('input,select,button')?.focus(); }
function trLabFermerModale() { document.getElementById('trLabModale')?.remove(); }
document.addEventListener('keydown', e => { if (e.key === 'Escape') trLabFermerModale(); });

/* 3. STUDIO ---------------------------------------------------------------------------------------- */
function trLabOuvrirStudio(id, sous) {
  if (trLab.studio.themeId !== id) {
    if (trLab.studio.modifie && !confirm('Des modifications du brouillon ne sont pas encore enregistrées. Les abandonner ?')) return;
    Object.assign(trLab.studio, {themeId: id, fiche: null, def: null, css: '', empreinte: null, modifie: false, comparer: null});
  }
  trLabPage('studio', sous || (trLab.sous.studio === 'apercu' ? 'editeur' : trLab.sous.studio) || 'editeur');
}
function trLabDefParDefaut() { return {tokens: {}, sections: TR_LAB_SECTIONS_ID.map(id => ({id}))}; }
async function trLabStudio() {
  const s = trLab.studio;
  if (!s.themeId) {
    const l = await trLabRpc('tr_admin_theme_liste', {p_filtre: 'tous', p_tri: 'maj', p_taille: 100});
    return trAdminPanel('Studio de création', `<p class="tr-admin-muted">Choisissez le thème à construire ou créez-en un nouveau. Le nombre de thèmes n’est pas limité.</p>
      <div class="trlab-barre"><button type="button" class="tr-admin-btn tr-admin-btn-gold" onclick="trLabNouveauTheme()"><i class="fa-solid fa-plus"></i> Nouveau thème</button></div>
      ${(l.lignes || []).length ? `<div class="trlab-cartes">${l.lignes.map(t => `<button type="button" class="trlab-carte" onclick="trLabOuvrirStudio('${t.id}')">${trLabCouv(t)}<span>${trLabE(t.nom)}</span><small>${(TR_LAB_STATUTS[t.statut] || [t.statut])[0]} · modifié ${trLabD(t.maj_le)}</small></button>`).join('')}</div>` : '<div class="tr-admin-empty">Aucun thème pour l’instant : créez le premier.</div>'}`);
  }
  const [f, ref] = await Promise.all([trLabRpc('tr_admin_theme_lire', {p_theme: s.themeId}), trLabReferences()]);
  s.fiche = f;
  if (!s.def) {
    if (f.brouillon) { s.def = f.brouillon.definition; s.css = f.brouillon.css || ''; s.empreinte = f.brouillon.empreinte; }
    else {
      const derniere = (f.versions || [])[0];
      const v = derniere ? await trLabRpc('tr_admin_theme_definition', {p_version: derniere.id}) : null;
      s.def = v ? v.definition : trLabDefParDefaut(); s.css = v ? v.css : ''; s.empreinte = null;
    }
    trStu.hist = []; trStu.futur = []; trStu.sel = null; trStu.autoBloquee = false; trIde.tampons = {}; trIde.sales.clear(); trIde.erreurs = {};
  }
  if (!s.def.page && (!Array.isArray(s.def.sections) || !s.def.sections.length)) s.def.sections = trLabDefParDefaut().sections;
  trLab.apercu.themeId = s.themeId;
  const v = f.version_publiee, vt = f.version_test, vb = f.version_brouillon;
  const entete = `<div class="trlab-barre" style="justify-content:space-between;margin-bottom:8px"><div><h2 style="margin:0;font-size:18px">${trLabE(f.nom)} ${trLabStatut(f.statut)}</h2>
      <p class="tr-admin-muted" style="margin:3px 0 0;font-size:12px">Brouillon ${vb ? 'v' + vb.numero : '(créé au premier enregistrement)'} · test ${vt ? 'v' + vt.numero : '—'} · publiée ${v ? 'v' + v.numero : '—'} · ${f.restaurants} restaurant(s). Enregistrer ne publie jamais rien.</p></div>
    <div class="trlab-barre" style="margin:0"><button type="button" class="tr-admin-btn tr-admin-btn-light" onclick="trLabChangerTheme()">Changer de thème</button>
      <button type="button" class="tr-admin-btn tr-admin-btn-light" onclick="trLabDupliquer('${f.id}')">Dupliquer</button></div></div>`;
  const so = trLab.sous.studio;
  let corps;
  if (so === 'code') corps = await trIdeEcran();
  else if (so === 'presentation') corps = trLabPresentation(f);
  else if (so === 'apercu') corps = await trLabApercuStudio(f);
  else if (so === 'infos') corps = `<div class="trlab-panneau" style="max-height:none">${trLabPanneauInfos(f, ref)}</div>`;
  else if (so === 'versions') corps = `<div class="trlab-panneau" id="trLabPanneau" style="max-height:none">${trLabPanneauVersions(f)}</div>`;
  else corps = await trStuEcran();
  return entete + corps;
}
function trLabChangerTheme() {
  if (trLab.sous.studio === 'code' && !trIdeQuitterPossible()) return;
  if (trLab.studio.modifie) void trStuEnregistrer(true);
  Object.assign(trLab.studio, {themeId: null, def: null, fiche: null}); trLabRecharger();
}
/* --- mode visuel --- */
function trLabSel(chemin, options, val) { return `<select class="tr-admin-select" data-chemin="${chemin}" onchange="trLabChamp(this)">${options.map(([v, l]) => `<option value="${v}" ${String(v) === String(val ?? '') ? 'selected' : ''}>${trLabE(l)}</option>`).join('')}</select>`; }
function trLabCouleurChamp(cle, libelle) {
  const v = (trLab.studio.def.tokens || {})[cle] || '';
  return `<div class="trlab-champ"><label>${trLabE(libelle)}</label><div class="trlab-couleur"><input type="color" value="${/^#[0-9a-f]{6}$/i.test(v) ? v : '#ffffff'}" aria-label="${trLabE(libelle)}" oninput="this.nextElementSibling.value=this.value;trLabJeton('${cle}',this.value)"><input class="tr-admin-input" value="${trLabE(v)}" placeholder="par défaut" maxlength="7" aria-label="${trLabE(libelle)} (hexadécimal)" onchange="trLabJeton('${cle}',this.value.trim())"></div></div>`;
}
function trLabPanneauVisuel() {
  const d = trLab.studio.def, t = d.tokens || {}, polices = [['', 'Par défaut'], ...TR_THEME_POLICES.map(p => [p, p])];
  const sec = d.sections.map((s, i) => `<li draggable="true" data-i="${i}"><span class="poignee" aria-hidden="true">⠿</span>
      <label style="display:flex;gap:6px;align-items:center;flex:1"><input type="checkbox" ${s.visible === false ? '' : 'checked'} onchange="trLabSection(${i},'visible',this.checked)"> ${trLabE(TR_THEME_SECTIONS[s.id] ? TR_THEME_SECTIONS[s.id].libelle : s.id)}</label>
      <select class="tr-admin-select" aria-label="Fond" onchange="trLabSection(${i},'fond',this.value)">${[['', 'Fond normal'], ['clair', 'Clair'], ['carte', 'Carte'], ['accent', 'Accent'], ['sombre', 'Sombre']].map(([v, l]) => `<option value="${v}" ${v === (s.fond || '') ? 'selected' : ''}>${l}</option>`).join('')}</select>
      <button type="button" class="trlab-icone" aria-label="Monter" onclick="trLabDeplacer(${i},-1)" ${i === 0 ? 'disabled' : ''}>↑</button><button type="button" class="trlab-icone" aria-label="Descendre" onclick="trLabDeplacer(${i},1)" ${i === d.sections.length - 1 ? 'disabled' : ''}>↓</button></li>`).join('');
  const g = (o, k) => (d[o] || {})[k];
  return `<div class="trlab-groupe"><h4>Sections de la page (glisser-déposer)</h4><ul class="trlab-sections" id="trLabSections" style="list-style:none;margin:0;padding:0">${sec}</ul></div>
  <div class="trlab-groupe"><h4>Couleurs</h4><div class="trlab-champs">${[['primary', 'Principale'], ['primaryHover', 'Principale (survol)'], ['secondary', 'Secondaire'], ['dark', 'Sombre'], ['lightBg', 'Fond de page'], ['cardBg', 'Fond des cartes'], ['textMain', 'Texte'], ['textMuted', 'Texte secondaire'], ['border', 'Bordures'], ['headerBg', 'En-tête : fond'], ['headerText', 'En-tête : texte'], ['footerBg', 'Pied : fond'], ['footerText', 'Pied : texte']].map(([k, l]) => trLabCouleurChamp(k, l)).join('')}</div></div>
  <div class="trlab-groupe"><h4>Typographie et formes</h4><div class="trlab-champs">
    <div class="trlab-champ"><label>Police des titres</label>${trLabSel('tokens.fontHeading', polices, t.fontHeading)}</div>
    <div class="trlab-champ"><label>Police du texte</label>${trLabSel('tokens.fontBody', polices, t.fontBody)}</div>
    ${['radiusSm', 'radiusMd', 'radiusLg'].map((k, i) => `<div class="trlab-champ"><label>Arrondi ${['petit', 'moyen', 'grand'][i]}</label>${trLabSel('tokens.' + k, [['', 'Par défaut'], ...[0, 2, 4, 6, 8, 10, 12, 14, 16, 18, 20, 24, 28].map(n => [n + 'px', n + ' px'])], t[k])}</div>`).join('')}
    <div class="trlab-champ"><label>Ombres</label>${trLabSel('ombres', [['douces', 'Douces'], ['aucune', 'Aucune'], ['marquees', 'Marquées']], d.ombres)}</div></div></div>
  <div class="trlab-groupe"><h4>En-tête et navigation</h4><div class="trlab-champs">
    <div class="trlab-champ"><label>Style</label>${trLabSel('header.variant', [['clair', 'Clair'], ['sombre', 'Sombre'], ['couleur', 'Couleur principale'], ['transparent', 'Translucide']], g('header', 'variant'))}</div>
    <div class="trlab-champ"><label>Logo</label>${trLabSel('header.logoPosition', [['', 'À gauche'], ['centre', 'Centré (ordinateur)']], g('header', 'logoPosition'))}</div></div></div>
  <div class="trlab-groupe"><h4>Bannière d’accueil</h4><div class="trlab-champs">
    <div class="trlab-champ"><label>Disposition</label>${trLabSel('hero.variant', [['plein', 'Pleine largeur'], ['centre', 'Centrée'], ['split', 'Photo et texte côte à côte'], ['compact', 'Compacte']], g('hero', 'variant'))}</div>
    <div class="trlab-champ"><label>Hauteur</label>${trLabSel('hero.hauteur', [['', 'Par défaut'], ['petite', 'Petite'], ['moyenne', 'Moyenne'], ['grande', 'Grande']], g('hero', 'hauteur'))}</div>
    <div class="trlab-champ"><label>Voile sur la photo</label>${trLabSel('hero.voile', [['', 'Aucun'], ...[0.15, 0.25, 0.35, 0.45, 0.55, 0.7].map(v => [v, Math.round(v * 100) + ' %'])], g('hero', 'voile'))}</div>
    <div class="trlab-champ"><label>Alignement du texte</label>${trLabSel('hero.alignement', [['', 'À gauche'], ['centre', 'Centré']], g('hero', 'alignement'))}</div></div></div>
  <div class="trlab-groupe"><h4>Catégories, menu et produits</h4><div class="trlab-champs">
    <div class="trlab-champ"><label>Catégories</label>${trLabSel('categories.style', [['ronds', 'Ronds'], ['cartes', 'Cartes'], ['pilules', 'Pilules']], g('categories', 'style'))}</div>
    <div class="trlab-champ"><label>Disposition du menu</label>${trLabSel('menu.disposition', [['grille', 'Grille'], ['liste', 'Liste']], g('menu', 'disposition'))}</div>
    <div class="trlab-champ"><label>Colonnes (ordinateur)</label>${trLabSel('menu.colonnes', [['', 'Par défaut (3)'], [2, '2'], [3, '3'], [4, '4']], g('menu', 'colonnes'))}</div>
    <div class="trlab-champ"><label>Carte produit</label>${trLabSel('menu.carte', [['standard', 'Standard'], ['compacte', 'Compacte'], ['image_haute', 'Image haute'], ['horizontale', 'Horizontale']], g('menu', 'carte'))}</div>
    <div class="trlab-champ"><label>Format des photos</label>${trLabSel('menu.ratioImage', [['', 'Par défaut'], ['1/1', 'Carré'], ['4/3', '4/3'], ['16/10', '16/10']], g('menu', 'ratioImage'))}</div></div></div>
  <div class="trlab-groupe"><h4>Boutons, espacements, pied de page, animations</h4><div class="trlab-champs">
    <div class="trlab-champ"><label>Forme des boutons</label>${trLabSel('boutons.forme', [['pilule', 'Pilule'], ['arrondi', 'Arrondis'], ['carre', 'Carrés']], g('boutons', 'forme'))}</div>
    <div class="trlab-champ"><label>Style des boutons</label>${trLabSel('boutons.style', [['', 'Plein'], ['contour', 'Contour']], g('boutons', 'style'))}</div>
    <div class="trlab-champ"><label>Espacement des sections</label>${trLabSel('espacements.sections', [['normal', 'Normal'], ['compact', 'Compact'], ['large', 'Large']], g('espacements', 'sections'))}</div>
    <div class="trlab-champ"><label>Pied de page</label>${trLabSel('footer.variant', [['clair', 'Clair'], ['sombre', 'Sombre'], ['couleur', 'Couleur principale']], g('footer', 'variant'))}</div>
    <div class="trlab-champ"><label>Animations</label>${trLabSel('animations.niveau', [['douces', 'Douces'], ['aucune', 'Aucune'], ['marquees', 'Marquées']], g('animations', 'niveau'))}</div></div></div>
  <p class="tr-admin-muted" style="font-size:11.5px">Les thèmes changent uniquement l’apparence : produits, prix, commandes, paiements et données des restaurants ne sont jamais modifiés.</p>`;
}
function trLabMarquer() { if (typeof trStuMarquerDepuisV1 === 'function' && trStuMarquerDepuisV1()) return; trLab.studio.modifie = true; const el = document.getElementById('trLabEtatEnr'); if (el) el.firstChild.textContent = 'Modifications non enregistrées. '; trLabEnvoyerApercuDirect(); }
function trLabChamp(sel) {
  const [o, k] = sel.dataset.chemin.split('.'), d = trLab.studio.def; let v = sel.value;
  if (/^(colonnes|voile)$/.test(k) && v !== '') v = Number(v);
  if (!k) { if (v === '') delete d[o]; else d[o] = v; }
  else { d[o] = d[o] || {}; if (v === '') delete d[o][k]; else d[o][k] = v; }
  trLabMarquer();
}
function trLabJeton(cle, v) {
  const d = trLab.studio.def; d.tokens = d.tokens || {};
  if (!v) delete d.tokens[cle]; else if (/^#[0-9a-fA-F]{6}$/.test(v)) d.tokens[cle] = v; else { trAdminSetNotice('Couleur attendue au format #rrggbb.', true); return; }
  trLabMarquer();
}
function trLabSection(i, cle, v) { const s = trLab.studio.def.sections[i]; if (cle === 'visible') { if (v) delete s.visible; else s.visible = false; } else { if (v) s[cle] = v; else delete s[cle]; } trLabMarquer(); }
function trLabDeplacer(i, sens) {
  const l = trLab.studio.def.sections, j = i + sens; if (j < 0 || j >= l.length) return;
  [l[i], l[j]] = [l[j], l[i]]; trLabMarquer(); document.getElementById('trLabPanneau').innerHTML = trLabPanneauVisuel(); trLabActiverGlisser();
}
function trLabActiverGlisser() {
  const ul = document.getElementById('trLabSections'); if (!ul) return; let de = null;
  ul.querySelectorAll('li').forEach(li => {
    li.addEventListener('dragstart', e => { de = Number(li.dataset.i); li.classList.add('glisse'); e.dataTransfer.effectAllowed = 'move'; try { e.dataTransfer.setData('text/plain', String(de)); } catch (x) {} });
    li.addEventListener('dragend', () => li.classList.remove('glisse'));
    li.addEventListener('dragover', e => { e.preventDefault(); e.dataTransfer.dropEffect = 'move'; });
    li.addEventListener('drop', e => {
      e.preventDefault(); const vers = Number(li.dataset.i); if (de === null || de === vers) return;
      const l = trLab.studio.def.sections; const [x] = l.splice(de, 1); l.splice(vers, 0, x); de = null;
      trLabMarquer(); document.getElementById('trLabPanneau').innerHTML = trLabPanneauVisuel(); trLabActiverGlisser();
    });
  });
}
/* --- mode code --- */
function trLabPanneauCode() {
  const s = trLab.studio;
  return `<div class="trlab-groupe"><h4>Définition (JSON)</h4><p class="tr-admin-muted" style="font-size:11.5px">Composants, structure des pages, variables, dispositions, comportements responsives et animations. Champs reconnus : tokens, sections, header, hero, categories, menu, boutons, espacements, footer, animations, ombres.</p>
    <textarea class="trlab-code" id="trLabCodeDef" spellcheck="false" aria-label="Définition JSON" oninput="trLab.studio.modifie=true">${trLabE(JSON.stringify(s.def, null, 2))}</textarea></div>
  <div class="trlab-groupe"><h4>CSS du thème</h4><p class="tr-admin-muted" style="font-size:11.5px">Appliquée uniquement à la vitrine thémée (sélecteurs automatiquement confinés). Interdits : balises, @import, expression(), javascript:, behavior, position: fixed, url() hors https:// ou image data:. Variables disponibles : --primary, --secondary, --dark, --light-bg, --card-bg, --text-main, --text-muted, --border, --radius-*, --shadow-*.</p>
    <textarea class="trlab-code" id="trLabCodeCss" spellcheck="false" aria-label="CSS du thème" style="min-height:220px" oninput="trLab.studio.modifie=true">${trLabE(s.css)}</textarea></div>
  <div class="trlab-barre"><button type="button" class="tr-admin-btn tr-admin-btn-light" onclick="if(trLabLireCode())trLabEnvoyerApercuDirect()">Vérifier et prévisualiser</button><span class="tr-admin-muted" id="trLabCodeEtat" aria-live="polite"></span></div>`;
}
function trLabLireCode() {
  const td = document.getElementById('trLabCodeDef'), tc = document.getElementById('trLabCodeCss'), etat = document.getElementById('trLabCodeEtat');
  if (!td) return true;
  let def;
  try { def = JSON.parse(td.value); } catch (e) { if (etat) etat.textContent = 'JSON invalide : ' + e.message; trAdminSetNotice('Définition JSON invalide : ' + e.message, true); return false; }
  if (!def || typeof def !== 'object' || Array.isArray(def)) { trAdminSetNotice('La définition doit être un objet JSON.', true); return false; }
  const interdit = trThemeCssInterdit(tc.value);
  if (interdit) { if (etat) etat.textContent = 'CSS refusée : ' + interdit; trAdminSetNotice('CSS refusée : ' + interdit + '.', true); return false; }
  if (JSON.stringify(def).length > 60000 || tc.value.length > 30000) { trAdminSetNotice('Définition (60 Ko) ou CSS (30 Ko) trop volumineuse.', true); return false; }
  trLab.studio.def = def; trLab.studio.css = tc.value; if (etat) etat.textContent = 'Vérification locale réussie (le serveur vérifie de nouveau à l’enregistrement).';
  return true;
}
/* --- informations (métadonnées) --- */
function trLabPanneauInfos(f, ref) {
  return `<div class="trlab-groupe"><h4>Informations du thème</h4><div class="trlab-champs">
    <div class="trlab-champ"><label for="trLabMNom">Nom</label><input class="tr-admin-input" id="trLabMNom" value="${trLabE(f.nom)}" maxlength="80"></div>
    <div class="trlab-champ"><label for="trLabMSlug">Identifiant</label><input class="tr-admin-input" id="trLabMSlug" value="${trLabE(f.slug)}" maxlength="60"></div>
    <div class="trlab-champ"><label for="trLabMCat">Catégorie</label><select class="tr-admin-select" id="trLabMCat"><option value="">—</option>${ref.categories.map(c => `<option value="${c.id}" ${c.id === f.categorie_id ? 'selected' : ''}>${trLabE(c.nom)}</option>`).join('')}</select></div>
    <div class="trlab-champ"><label for="trLabMImg">Image de couverture (URL https ou /assets/)</label><input class="tr-admin-input" id="trLabMImg" value="${trLabE(f.image_couverture || '')}" placeholder="Vide = miniature générée depuis le thème"></div></div>
    <div class="trlab-champ" style="margin-top:8px"><label for="trLabMDesc">Description</label><textarea class="tr-admin-textarea" id="trLabMDesc" rows="4" maxlength="2000">${trLabE(f.description)}</textarea></div>
    <div class="trlab-champ" style="margin-top:8px"><label for="trLabMCar">Fonctionnalités (une par ligne)</label><textarea class="tr-admin-textarea" id="trLabMCar" rows="5">${trLabE((f.caracteristiques || []).join('\n'))}</textarea></div>
    <div class="trlab-champ" style="margin-top:8px"><label for="trLabMImgs">Images supplémentaires (une URL https par ligne)</label><textarea class="tr-admin-textarea" id="trLabMImgs" rows="3">${trLabE((f.images || []).join('\n'))}</textarea></div>
    <div class="trlab-barre" style="margin-top:10px"><button type="button" class="tr-admin-btn tr-admin-btn-gold" onclick="trLabEnregistrerMeta()">Enregistrer les informations</button></div></div>
    <div class="trlab-groupe"><h4>Étiquettes</h4>${ref.etiquettes.map(e => { const lie = (f.etiquettes || []).some(x => x.id === e.id); return `<label style="display:inline-flex;align-items:center;gap:4px;margin:3px 8px 3px 0;font-size:12.5px"><input type="checkbox" ${lie ? 'checked' : ''} onchange="trLabLierEtiquette('${e.id}','${f.id}',this.checked)"> ${trLabEtiquettesHtml([e])}</label>`; }).join('') || '<p class="tr-admin-muted">Aucune étiquette.</p>'}</div>`;
}
async function trLabEnregistrerMeta() {
  const img = document.getElementById('trLabMImg').value.trim();
  if (img && !/^(https:\/\/|\/assets\/)/.test(img)) { trAdminSetNotice('L’image de couverture doit être une adresse https:// ou un fichier /assets/.', true); return; }
  const lignes = id => document.getElementById(id).value.split('\n').map(x => x.trim()).filter(Boolean);
  const images = lignes('trLabMImgs'); if (images.some(u => !/^https:\/\//.test(u))) { trAdminSetNotice('Les images supplémentaires doivent être des adresses https://.', true); return; }
  try {
    await trLabAction('tr_admin_theme_enregistrer_meta', {p_theme: trLab.studio.themeId, p_meta: {nom: document.getElementById('trLabMNom').value, slug: document.getElementById('trLabMSlug').value,
      categorie_id: document.getElementById('trLabMCat').value, description: document.getElementById('trLabMDesc').value, image_couverture: img,
      caracteristiques: lignes('trLabMCar'), images}}, 'Informations enregistrées.');
    trLabRecharger();
  } catch (e) {}
}
async function trLabLierEtiquette(etiquette, theme, lier) {
  try { await trLabAction('tr_admin_theme_etiquette', {p_action: lier ? 'lier' : 'delier', p_id: etiquette, p_valeurs: {theme_id: theme}}, lier ? 'Étiquette ajoutée.' : 'Étiquette retirée.'); trLab.cache.ref = null; } catch (e) { trLabRecharger(); }
}
/* --- versions, historique, comparaison, restauration --- */
function trLabPanneauVersions(f) {
  const c = trLab.studio.comparer;
  return `<div class="trlab-groupe"><h4>Versions</h4><div class="tr-admin-table-wrap"><table class="trlab-table"><thead><tr><th>Version</th><th>État</th><th>Créée</th><th>Figée</th><th>Restaurants</th><th></th></tr></thead><tbody>
    ${(f.versions || []).map(v => `<tr><td data-l="Version">v${v.numero}${v.note ? `<div class="tr-admin-muted">${trLabE(v.note)}</div>` : ''}</td><td data-l="État">${trLabChip({brouillon: 'Brouillon', test: 'Test', publiee: 'Publiée', remplacee: 'Remplacée'}[v.etat] || v.etat, v.etat === 'publiee' ? 'good' : v.etat === 'test' ? 'blue' : '')}</td>
      <td data-l="Créée">${trLabD(v.cree_le)}</td><td data-l="Figée">${trLabD(v.figee_le)}</td><td data-l="Restaurants">${v.restaurants}</td>
      <td data-l="Actions"><span style="display:inline-flex;gap:4px;flex-wrap:wrap"><button type="button" class="tr-admin-btn tr-admin-btn-light" onclick="trLabComparer('version',${v.id})">Comparer au brouillon</button>
      ${v.etat !== 'brouillon' ? `<button type="button" class="tr-admin-btn tr-admin-btn-light" onclick="trLabRestaurer(${v.id},null)">Restaurer dans le brouillon</button>` : ''}
      <button type="button" class="tr-admin-btn tr-admin-btn-light" onclick="trLabOuvrirApercu('${f.id}',${v.id})">Prévisualiser</button></span></td></tr>`).join('')}</tbody></table></div></div>
    ${c ? `<div class="trlab-groupe"><h4>Différences : ${trLabE(c.titre)} → brouillon actuel</h4><div class="trlab-diff">${c.html}</div></div>` : ''}
    <div class="trlab-groupe"><h4>Historique des enregistrements</h4>${(f.revisions || []).length ? `<div class="tr-admin-table-wrap"><table class="trlab-table"><thead><tr><th>Date</th><th>Action</th><th>Auteur</th><th></th></tr></thead><tbody>
      ${f.revisions.map(r => `<tr><td data-l="Date">${trLabD(r.cree_le)}</td><td data-l="Action">${trLabE(r.action)}</td><td data-l="Auteur">${trLabE(r.auteur || '—')}</td>
      <td data-l="Actions"><span style="display:inline-flex;gap:4px;flex-wrap:wrap"><button type="button" class="tr-admin-btn tr-admin-btn-light" onclick="trLabComparer('revision',${r.id})">Comparer</button><button type="button" class="tr-admin-btn tr-admin-btn-light" onclick="trLabRestaurer(null,${r.id})">Restaurer</button></span></td></tr>`).join('')}</tbody></table></div>` : '<p class="tr-admin-muted">Aucun enregistrement.</p>'}
      <p class="tr-admin-muted" style="font-size:11.5px">Restaurer remplace uniquement le brouillon ; rien n’est publié et les restaurants gardent leur version.</p></div>`;
}
function trLabLignesJson(def, css) { return (JSON.stringify(def, null, 2) + '\n/* CSS */\n' + (css || '')).split('\n'); }
function trLabDiff(a, b) {
  const n = a.length, m = b.length;
  if (n * m > 900000) return '<span>Comparaison trop volumineuse pour être affichée.</span>';
  const L = Array.from({length: n + 1}, () => new Uint16Array(m + 1));
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) L[i][j] = a[i] === b[j] ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]);
  const out = []; let i = 0, j = 0, egal = 0;
  while (i < n || j < m) {
    if (i < n && j < m && a[i] === b[j]) { egal++; i++; j++; continue; }
    if (egal) { out.push(`<span class="tr-admin-muted">… ${egal} ligne(s) identique(s)</span>\n`); egal = 0; }
    if (j < m && (i >= n || L[i][j + 1] >= L[i + 1][j])) { out.push(`<span class="plus">+ ${trLabE(b[j])}</span>`); j++; }
    else { out.push(`<span class="moins">- ${trLabE(a[i])}</span>`); i++; }
  }
  return out.length ? out.join('') : 'Aucune différence.';
}
async function trLabComparer(type, id) {
  try {
    const v = await trLabRpc('tr_admin_theme_definition', type === 'revision' ? {p_revision: id} : {p_version: id});
    trLab.studio.comparer = {titre: type === 'revision' ? `enregistrement du ${trLabD(v.cree_le)}` : `version ${v.numero}`,
      html: trLabDiff(trLabLignesJson(v.definition, v.css), trLabLignesJson(trLab.studio.def, trLab.studio.css))};
    document.getElementById('trLabPanneau').innerHTML = trLabPanneauVersions(trLab.studio.fiche);
  } catch (e) { trAdminSetNotice(e.message, true); }
}
async function trLabRestaurer(version, revision) {
  if (!confirm('Remplacer le brouillon par cette version ? Le brouillon actuel reste consultable dans l’historique. Rien n’est publié.')) return;
  try { await trLabAction('tr_admin_theme_restaurer', {p_theme: trLab.studio.themeId, p_version: version, p_revision: revision}, 'Version restaurée dans le brouillon.'); Object.assign(trLab.studio, {def: null, modifie: false, comparer: null}); trLab.sous.studio = 'editeur'; trLabRecharger(); } catch (e) {}
}
async function trLabEnregistrer() {
  const s = trLab.studio; if (s.mode === 'code' && !trLabLireCode()) return;
  const interdit = trThemeCssInterdit(s.css); if (interdit) { trAdminSetNotice('CSS refusée : ' + interdit, true); return; }
  const btn = document.getElementById('trLabBtnEnr'); if (btn) { btn.disabled = true; btn.textContent = 'Enregistrement…'; }
  try {
    const r = await trLabAction('tr_admin_theme_enregistrer_brouillon', {p_theme: s.themeId, p_definition: s.def, p_css: s.css, p_empreinte_attendue: s.empreinte}, 'Brouillon enregistré (aucune publication).');
    s.empreinte = r.empreinte; s.modifie = false; s.def = null; await trLabRecharger();
  } catch (e) { if (btn) { btn.disabled = false; btn.textContent = 'Enregistrer le brouillon'; } }
}
window.addEventListener('beforeunload', e => { if (trLab.studio.modifie && trLab.page === 'studio') { e.preventDefault(); e.returnValue = ''; } });

/* --- cadre de prévisualisation (studio et tests) --- */
function trLabApercuUrl(themeId, version) {
  const a = trLab.apercu, slug = a.source === 'restaurant' && a.slug ? a.slug : 'apercu-demo';
  return `/?resto=${encodeURIComponent(slug)}&tr_apercu_theme=${encodeURIComponent(themeId)}${version ? `&tr_apercu_version=${encodeURIComponent(version)}` : ''}${a.source === 'restaurant' && a.restoId ? `&tr_apercu_pour=${encodeURIComponent(a.restoId)}` : ''}`;
}
function trLabCadreApercu(contexte) {
  const a = trLab.apercu, themeId = contexte === 'studio' ? trLab.studio.themeId : a.themeId, version = contexte === 'studio' ? null : a.version;
  const w = a.appareil === 'perso' ? a.largeur : {telephone: 390, tablette: 820, ordinateur: 1280}[a.appareil];
  return `<div class="trlab-barre" style="margin-bottom:8px">${[['telephone', 'Téléphone'], ['tablette', 'Tablette'], ['ordinateur', 'Ordinateur'], ['perso', 'Largeur libre']].map(([k, l]) => `<button type="button" class="tr-admin-btn ${a.appareil === k ? 'tr-admin-btn-dark' : 'tr-admin-btn-light'}" onclick="trLab.apercu.appareil='${k}';trLabMajCadre('${contexte}')">${l}</button>`).join('')}
      ${a.appareil === 'perso' ? `<input class="tr-admin-input" type="number" min="320" max="1920" step="10" value="${a.largeur}" style="width:96px" aria-label="Largeur (px)" onchange="trLab.apercu.largeur=Math.max(320,Math.min(1920,Number(this.value)||390));trLabMajCadre('${contexte}')">` : ''}
      <select class="tr-admin-select" aria-label="Aller à la page" onchange="trLabAllerPage(this.value)">${[['accueil', 'Accueil'], ['navigation', 'Navigation'], ['categories', 'Catégories'], ['menu', 'Menu et produits'], ['produit', 'Détail produit'], ['variantes', 'Variantes'], ['panier', 'Panier'], ['commande', 'Commande'], ['infos', 'Informations'], ['avis', 'Avis'], ['pied', 'Pied de page']].map(([v, l]) => `<option value="${v}">${l}</option>`).join('')}</select>
      <a class="tr-admin-btn tr-admin-btn-light" href="${trLabE(trLabApercuUrl(themeId, version))}" target="_blank" rel="noopener">Plein écran</a></div>
    <p class="tr-admin-muted" style="font-size:11.5px;margin:0 0 6px">${contexte === 'studio' ? 'Aperçu instantané du brouillon (même moteur que les sites publics). Données : ' : 'Version affichée exactement telle qu’elle est enregistrée. Données : '}${a.source === 'restaurant' && a.slug ? `restaurant « ${trLabE(a.slug)} »` : 'démonstration'} · commandes désactivées.</p>
    <div class="trlab-cadre" id="trLabCadre"><iframe id="trLabIframe" title="Prévisualisation du thème" src="${trLabE(trLabApercuUrl(themeId, version))}" style="width:${w}px"></iframe></div>`;
}
function trLabMajCadre(contexte) { const p = document.getElementById('trLabCadre')?.parentElement; if (p) { p.innerHTML = trLabCadreApercu(contexte); if (contexte === 'studio') trLabStudioApres(); } }
function trLabAllerPage(page) { try { document.getElementById('trLabIframe').contentWindow.postMessage({type: 'tr-theme-aller', page}, location.origin); } catch (e) {} }
let trLabMinuterie = null;
function trLabEnvoyerApercuDirect() {
  clearTimeout(trLabMinuterie);
  trLabMinuterie = setTimeout(() => {
    const f = document.getElementById('trLabIframe'); if (!f || trLab.page !== 'studio') return;
    try { f.contentWindow.postMessage({type: 'tr-theme-definition-directe', theme: {theme_id: trLab.studio.themeId, definition: trLab.studio.def, css: trLab.studio.css, personnalisation: {}}}, location.origin); } catch (e) {}
  }, 180);
}
function trLabStudioApres() {
  trLabActiverGlisser();
  const f = document.getElementById('trLabIframe'); if (f) f.addEventListener('load', () => { if (trLab.studio.modifie || trLab.studio.def) setTimeout(trLabEnvoyerApercuDirect, 400); });
}
window.addEventListener('message', ev => {
  if (ev.origin !== location.origin || !ev.data || ev.data.type !== 'tr-theme-apercu-pret') return;
  if (trLab.page === 'studio' && trLab.studio.def) trLabEnvoyerApercuDirect();
  if (!ev.data.ok) trAdminSetNotice('Prévisualisation : ' + (ev.data.message || 'refusée'), true);
});

/* 4. PRÉVISUALISATION ET TESTS --------------------------------------------------------------------- */
function trLabOuvrirApercu(themeId, version) { trLabOuvrirStudio(themeId, 'apercu'); trLab.apercu.version = version || null; }
const TR_LAB_CYCLE = [['brouillon', 'Brouillon'], ['creation', 'En création'], ['test', 'Test'], ['attente', 'En validation'], ['valide', 'Validé'], ['publie', 'Publié (interne)'], ['disponible', 'Disponible'], ['commercialise', 'Commercialisé']];
function trLabEtapeCycle(f) {
  const c = f.commerce || {};
  if (f.statut === 'publie' && c.disponible_catalogue && c.type_acces === 'payant' && c.achat_autorise && !c.commercialisation_arretee) return 'commercialise';
  if (f.statut === 'publie' && c.disponible_catalogue) return 'disponible';
  return f.statut;
}
async function trLabApercuStudio(f) {
  const a = trLab.apercu, versions = f.versions || [];
  const etape = trLabEtapeCycle(f), iEtape = TR_LAB_CYCLE.findIndex(x => x[0] === etape);
  const frise = `<ol class="trlab-cycle">${TR_LAB_CYCLE.map(([k, l], i) => `<li class="${i < iEtape ? 'fait' : i === iEtape ? 'actuel' : ''}">${trLabE(l)}</li>`).join('')}</ol>
    ${['archive', 'suspendu'].includes(f.statut) ? `<p>${trLabStatut(f.statut)} ${f.suspendu_motif ? trLabE(f.suspendu_motif) : ''}</p>` : ''}`;
  const b = (action, texte, actif, ton, aide) => `<button type="button" class="tr-admin-btn ${ton || 'tr-admin-btn-light'}" ${actif ? '' : `disabled ${aide ? `title="${trLabE(aide)}"` : ''}`} onclick="trLabTransition('${f.id}','${action}')">${texte}</button>`;
  const enCours = trLab.studio.modifie ? '<p class="tr-admin-muted" style="font-size:11.5px;color:#a16207">Des modifications ne sont pas encore enregistrées : enregistrez avant d’envoyer en test.</p>' : '';
  const etapes = `<div class="trlab-barre">
      ${b('envoyer_test', '1 · Envoyer le brouillon en test', !!f.version_brouillon && f.statut !== 'suspendu', '', 'Aucun brouillon enregistré')}
      ${b('demander_validation', '2 · Demander la validation', !!f.version_test && !['attente', 'valide', 'publie', 'suspendu'].includes(f.statut))}
      ${b('valider', '3 · Valider la version de test', !!f.version_test && ['test', 'attente'].includes(f.statut))}
      ${b('publier', '4 · Publier en interne', !!f.version_test && ['valide', 'publie'].includes(f.statut), 'tr-admin-btn-gold', 'Validez d’abord une version de test')}
      ${['test', 'attente', 'valide'].includes(f.statut) ? b('renvoyer_brouillon', 'Renvoyer en création', true) : ''}
      <button type="button" class="tr-admin-btn tr-admin-btn-light" onclick="trLabPage('parametres','publications')">Disponibilité, retrait, archivage…</button></div>${enCours}
    <p class="tr-admin-muted" style="font-size:11.5px">Publier en interne ne montre le thème à personne : la mise à disposition, la commercialisation, le masquage, la suspension et l’archivage sont des actions séparées (Paramètres avancés → Publication et retraits). Tant que l’exposition aux restaurants est fermée, aucun restaurant ne voit ni n’utilise les thèmes.</p>`;
  const choix = `<div class="trlab-barre">
    <select class="tr-admin-select" aria-label="Version" onchange="trLab.apercu.version=this.value?Number(this.value):null;trLabRecharger()"><option value="">Brouillon en cours (ou dernière version)</option>${versions.map(v => `<option value="${v.id}" ${v.id === a.version ? 'selected' : ''}>v${v.numero} — ${({brouillon: 'brouillon', test: 'test', publiee: 'publiée', remplacee: 'remplacée'})[v.etat]}</option>`).join('')}</select>
    <select class="tr-admin-select" aria-label="Données" onchange="trLab.apercu.source=this.value;trLabRecharger()"><option value="demo" ${a.source !== 'restaurant' ? 'selected' : ''}>Données de démonstration</option><option value="restaurant" ${a.source === 'restaurant' ? 'selected' : ''}>Données réelles d’un restaurant</option></select>
    ${a.source === 'restaurant' ? `<input class="tr-admin-input" placeholder="Rechercher un restaurant puis Entrée" aria-label="Restaurant" value="${trLabE(a.slug)}" onkeydown="if(event.key==='Enter')trLabChoisirResto(this.value)">` : ''}</div>
    ${a.source === 'restaurant' && !a.slug ? '<p class="tr-admin-muted">Recherchez un restaurant : son site est affiché avec ce thème, avec ses vrais produits, sans rien modifier chez lui.</p>' : ''}`;
  return trAdminPanel('Cycle de vie et publication', frise + etapes)
    + trAdminPanel('Aperçu complet du site', choix + trLabCadreApercu('tests'), 'Exactement le moteur et la version qui seront publiés. Ordinateur, tablette et téléphone ; pages du site ; données de démonstration ou réelles ; commandes désactivées.');
}
async function trLabChoisirResto(q) {
  try {
    const r = await trLabRpc('tr_admin_theme_restaurants', {p_recherche: q, p_taille: 10});
    const l = (r.lignes || []).filter(x => x.slug);
    if (!l.length) { trAdminSetNotice('Aucun restaurant trouvé.', true); return; }
    if (l.length === 1) { Object.assign(trLab.apercu, {slug: l[0].slug, restoId: ''}); trLabRecharger(); return; }
    trLabModale(`<h3 style="margin:0 0 10px">Choisir un restaurant</h3>${l.map(x => `<button type="button" class="tr-admin-btn tr-admin-btn-light" style="display:block;width:100%;margin-bottom:6px;text-align:left" onclick="trLab.apercu.slug='${trLabE(x.slug)}';trLabFermerModale();trLabRecharger()">${trLabE(x.nom)} <span class="tr-admin-muted">${trLabE(x.slug)}</span></button>`).join('')}`);
  } catch (e) { trAdminSetNotice(e.message, true); }
}
const TR_LAB_TRANSITIONS = {
  envoyer_test: 'Figer le brouillon actuel comme version de test ? Elle ne pourra plus être modifiée (un nouveau brouillon pourra être créé).',
  demander_validation: 'Marquer ce thème comme prêt, en attente de validation ?',
  valider: 'Valider la version de test ?\n\nRien n’est publié : la publication interne est l’étape suivante.',
  publier: 'Publier en interne la version validée comme nouvelle version OFFICIELLE ?\n\nLes restaurants qui utilisent déjà ce thème gardent leur version actuelle. Le thème ne devient visible nulle part tant que vous ne le mettez pas à disposition (et tant que l’exposition aux restaurants est fermée).',
  renvoyer_brouillon: 'Renvoyer ce thème en création ?',
  rendre_disponible: 'Rendre ce thème disponible dans le catalogue des gestionnaires ? (Visible si « Visible dans la boutique » est actif et le module activé.)',
  retirer_catalogue: 'Retirer ce thème du catalogue ? Les restaurants qui l’utilisent ou l’ont acheté le conservent.',
  archiver: 'Archiver ce thème ? Il est retiré du catalogue ; les restaurants qui l’utilisent le conservent et les achats restent valables.',
  desarchiver: 'Sortir ce thème des archives ? Il reste hors du catalogue jusqu’à une nouvelle mise à disposition.',
  suspendre: 'Suspendre ce thème ?',
  reactiver: 'Réactiver ce thème suspendu ? Les sites concernés retrouveront son apparence.'
};
async function trLabTransition(id, action) {
  if (!confirm(TR_LAB_TRANSITIONS[action] || 'Confirmer ?')) return;
  try { await trLabAction('tr_admin_theme_action', {p_theme: id, p_action: action}, 'Action enregistrée et journalisée.'); trLabRecharger(); } catch (e) {}
}

/* 5. BOUTIQUE ET PRÉSENTATION ----------------------------------------------------------------------- */
async function trLabBoutique() {
  const l = await trLabRpc('tr_admin_theme_liste', {p_filtre: 'publies', p_tri: 'vitrine', p_taille: 100});
  const themes = l.lignes || [];
  if (!themes.length) return trAdminPanel('Boutique et présentation', '<div class="tr-admin-empty">Aucun thème publié. Un thème doit être testé puis validé (publication interne) avant de pouvoir être présenté dans la boutique.</div>');
  return trAdminPanel('Ordre de la boutique', `<p class="tr-admin-muted">Glissez-déposez pour définir l’ordre d’affichage (les thèmes « mis en avant » passent devant). Cet ordre ne modifie pas les thèmes eux-mêmes.</p>
      <ul class="trlab-liste-ordre" id="trLabOrdre" style="list-style:none;margin:0;padding:0">${themes.map(t => `<li draggable="true" data-id="${t.id}"><span aria-hidden="true">⠿</span><div style="width:56px">${trLabCouv(t)}</div><div style="flex:1;min-width:0"><strong>${trLabE(t.nom)}</strong><div class="tr-admin-muted" style="font-size:11.5px">${trLabVisibleGestionnaire(t) ? 'Visible des gestionnaires' : 'Invisible des gestionnaires'}${(t.commerce || {}).mis_en_avant ? ' · mis en avant' : ''}</div></div>
        <button type="button" class="trlab-icone" aria-label="Monter" onclick="trLabOrdreBouger(this,-1)">↑</button><button type="button" class="trlab-icone" aria-label="Descendre" onclick="trLabOrdreBouger(this,1)">↓</button></li>`).join('')}</ul>
      <div class="trlab-barre"><button type="button" class="tr-admin-btn tr-admin-btn-gold" onclick="trLabEnregistrerOrdre()">Enregistrer l’ordre</button></div>`)
    + trAdminPanel('Présentation de chaque thème', `<div class="tr-admin-table-wrap"><table class="trlab-table"><thead><tr><th>Thème</th><th>Catalogue</th><th>Visible boutique</th><th>Masqué aux nouveaux</th><th>Mis en avant</th><th>Nouveauté</th><th>Populaire</th><th>Collections</th><th></th></tr></thead><tbody>
      ${themes.map(t => { const c = t.commerce || {}; const cb = (k, v) => `<input type="checkbox" aria-label="${k}" ${v ? 'checked' : ''} onchange="trLabCommerce('${t.id}',{${k}:this.checked})">`;
        return `<tr><td data-l="Thème"><strong>${trLabE(t.nom)}</strong></td><td data-l="Catalogue">${c.disponible_catalogue ? trLabChip('Disponible', 'good') : trLabChip('Non disponible', '')}</td>
        <td data-l="Visible boutique">${cb('visible_boutique', c.visible_boutique)}</td><td data-l="Masqué aux nouveaux">${cb('masque_nouveaux', c.masque_nouveaux)}</td><td data-l="Mis en avant">${cb('mis_en_avant', c.mis_en_avant)}</td>
        <td data-l="Nouveauté">${cb('nouveaute', c.nouveaute)}</td><td data-l="Populaire">${cb('populaire', c.populaire)}</td>
        <td data-l="Collections"><input class="tr-admin-input" style="min-width:140px" value="${trLabE((c.collections || []).join(', '))}" placeholder="ex. Ramadan, Été" aria-label="Collections" onchange="trLabCommerce('${t.id}',{collections:this.value.split(',').map(x=>x.trim()).filter(Boolean)})"></td>
        <td data-l="Actions"><button type="button" class="tr-admin-btn tr-admin-btn-light" onclick="trLabPage('publications')">Publication</button></td></tr>`; }).join('')}</tbody></table></div>`, 'Nom, description, images et fonctionnalités se modifient dans Studio → Informations ; prix et accès dans Tarification et accès.');
}
function trLabOrdreActiver() {
  const ul = document.getElementById('trLabOrdre'); if (!ul) return; let el = null;
  ul.querySelectorAll('li').forEach(li => {
    li.addEventListener('dragstart', () => { el = li; li.style.opacity = '.4'; });
    li.addEventListener('dragend', () => { li.style.opacity = ''; });
    li.addEventListener('dragover', e => { e.preventDefault(); if (!el || el === li) return; const r = li.getBoundingClientRect(); ul.insertBefore(el, e.clientY < r.top + r.height / 2 ? li : li.nextSibling); });
  });
}
function trLabOrdreBouger(btn, sens) { const li = btn.closest('li'), ul = li.parentElement; if (sens < 0 && li.previousElementSibling) ul.insertBefore(li, li.previousElementSibling); if (sens > 0 && li.nextElementSibling) ul.insertBefore(li.nextElementSibling, li); }
async function trLabEnregistrerOrdre() {
  const ids = [...document.querySelectorAll('#trLabOrdre li')].map(li => li.dataset.id);
  try { await trLabAction('tr_admin_theme_ordre_vitrine', {p_ids: ids}, 'Ordre de la boutique enregistré.'); } catch (e) {}
}
async function trLabCommerce(id, valeurs, recharger) {
  try { await trLabAction('tr_admin_theme_commerce', {p_theme: id, p_reglages: valeurs}, 'Réglage enregistré et journalisé.'); if (recharger) trLabRecharger(); } catch (e) { trLabRecharger(); }
}

/* 6. ÉTIQUETTES --------------------------------------------------------------------------------- */
async function trLabEtiquettes() {
  const [ref, l] = await Promise.all([trLabReferences(true), trLabRpc('tr_admin_theme_liste', {p_filtre: 'tous', p_tri: 'nom', p_taille: 100})]);
  const themes = l.lignes || [];
  const ligne = e => `<tr><td data-l="Aperçu">${trLabEtiquettesHtml([e])}</td>
    <td data-l="Nom"><input class="tr-admin-input" value="${trLabE(e.nom)}" maxlength="40" aria-label="Nom" onchange="trLabEtiquette('modifier','${e.id}',{nom:this.value})"></td>
    <td data-l="Couleur"><input type="color" value="${trLabE(e.couleur)}" aria-label="Couleur" onchange="trLabEtiquette('modifier','${e.id}',{couleur:this.value})"></td>
    <td data-l="Style"><select class="tr-admin-select" aria-label="Style" onchange="trLabEtiquette('modifier','${e.id}',{style:this.value})">${[['plein', 'Pleine'], ['contour', 'Contour'], ['doux', 'Douce']].map(([v, t]) => `<option value="${v}" ${v === e.style ? 'selected' : ''}>${t}</option>`).join('')}</select></td>
    <td data-l="Ordre"><input class="tr-admin-input" type="number" style="width:70px" value="${e.ordre}" aria-label="Ordre" onchange="trLabEtiquette('modifier','${e.id}',{ordre:Number(this.value)})"></td>
    <td data-l="Active"><input type="checkbox" ${e.active ? 'checked' : ''} aria-label="Active" onchange="trLabEtiquette('modifier','${e.id}',{active:this.checked})"></td>
    <td data-l="Affichée"><input type="checkbox" ${e.affichee ? 'checked' : ''} aria-label="Affichée aux gestionnaires" onchange="trLabEtiquette('modifier','${e.id}',{affichee:this.checked})"></td>
    <td data-l="Thèmes">${e.themes}</td>
    <td data-l="Actions"><span style="display:inline-flex;gap:4px;flex-wrap:wrap"><button type="button" class="tr-admin-btn tr-admin-btn-light" onclick="trLabEtiquetteThemes('${e.id}')">Thèmes…</button>
      <button type="button" class="tr-admin-btn tr-admin-btn-light" ${e.themes ? `title="Utilisée par ${e.themes} thème(s) : retirez-la d’abord ou désactivez-la"` : ''} onclick="trLabEtiquetteSupprimer('${e.id}',${e.themes})">Supprimer</button></span></td></tr>`;
  trLab.cache.themesEtiq = themes;
  return trAdminPanel('Étiquettes', `<div class="trlab-barre"><input class="tr-admin-input" id="trLabNvEti" placeholder="Nouvelle étiquette" maxlength="40"><input type="color" id="trLabNvEtiC" value="#3868aa" aria-label="Couleur">
      <select class="tr-admin-select" id="trLabNvEtiS" aria-label="Style"><option value="plein">Pleine</option><option value="contour">Contour</option><option value="doux">Douce</option></select>
      <button type="button" class="tr-admin-btn tr-admin-btn-gold" onclick="trLabEtiquette('creer',null,{nom:document.getElementById('trLabNvEti').value,couleur:document.getElementById('trLabNvEtiC').value,style:document.getElementById('trLabNvEtiS').value})">Créer</button></div>
    ${ref.etiquettes.length ? `<div class="tr-admin-table-wrap"><table class="trlab-table"><thead><tr><th>Aperçu</th><th>Nom</th><th>Couleur</th><th>Style</th><th>Ordre</th><th>Active</th><th>Affichée</th><th>Thèmes</th><th></th></tr></thead><tbody>${ref.etiquettes.map(ligne).join('')}</tbody></table></div>` : '<div class="tr-admin-empty">Aucune étiquette.</div>'}`,
    'Une étiquette encore liée à un thème ne peut pas être supprimée : désactivez-la ou retirez-la des thèmes. Les étiquettes inactives ou non affichées ne sont pas montrées aux gestionnaires.');
}
async function trLabEtiquette(action, id, valeurs) {
  if (action === 'creer' && !(valeurs.nom || '').trim()) { trAdminSetNotice('Indiquez un nom.', true); return; }
  try { await trLabAction('tr_admin_theme_etiquette', {p_action: action, p_id: id, p_valeurs: valeurs}, 'Étiquette enregistrée.'); trLab.cache.ref = null; if (action === 'creer') trLabRecharger(); } catch (e) { trLabRecharger(); }
}
async function trLabEtiquetteSupprimer(id, n) {
  if (n) { trAdminSetNotice(`Cette étiquette est utilisée par ${n} thème(s) : retirez-la de ces thèmes ou désactivez-la.`, true); return; }
  if (!confirm('Supprimer définitivement cette étiquette inutilisée ?')) return;
  try { await trLabAction('tr_admin_theme_etiquette', {p_action: 'supprimer', p_id: id}, 'Étiquette supprimée.'); trLab.cache.ref = null; trLabRecharger(); } catch (e) {}
}
function trLabEtiquetteThemes(id) {
  const themes = trLab.cache.themesEtiq || [];
  trLabModale(`<h3 style="margin:0 0 10px">Thèmes portant cette étiquette</h3>${themes.map(t => `<label style="display:flex;gap:8px;align-items:center;padding:6px 0;border-bottom:1px solid #eee"><input type="checkbox" ${(t.etiquettes || []).some(e => e.id === id) ? 'checked' : ''} onchange="trLabLierEtiquette('${id}','${t.id}',this.checked)"> ${trLabE(t.nom)} ${trLabStatut(t.statut)}</label>`).join('') || '<p class="tr-admin-muted">Aucun thème.</p>'}
    <div class="trlab-barre" style="justify-content:flex-end;margin-top:10px"><button type="button" class="tr-admin-btn tr-admin-btn-gold" onclick="trLabFermerModale();trLabRecharger()">Terminer</button></div>`);
}

/* 7. TARIFICATION ET ACCÈS + ACHATS ------------------------------------------------------------ */
async function trLabTarifs() {
  const [l, achats] = await Promise.all([trLabRpc('tr_admin_theme_liste', {p_filtre: 'tous', p_tri: 'nom', p_taille: 100}), trLabRpc('tr_admin_theme_achats', {p_statut: trLab.achats.statut || null})]);
  const themes = l.lignes || [];
  const formules = (id, champ, val) => ['free', 'starter', 'pro'].map(f => `<label style="display:inline-flex;gap:3px;align-items:center;margin-right:6px;font-size:12px"><input type="checkbox" data-th="${id}" data-champ="${champ}" value="${f}" ${(val || []).includes(f) ? 'checked' : ''}> ${TR_LAB_FORMULES[f]}</label>`).join('');
  const dt = v => v ? new Date(v).toISOString().slice(0, 16) : '';
  const tarifs = themes.length ? `<div class="tr-admin-table-wrap"><table class="trlab-table"><thead><tr><th>Thème</th><th>Accès</th><th>Prix (FCFA)</th><th>Promotion</th><th>Formules autorisées</th><th>Incluse avec</th><th>Achat / utilisation</th><th></th></tr></thead><tbody>
    ${themes.map(t => { const c = t.commerce || {}; return `<tr id="trLabTarif-${t.id}"><td data-l="Thème"><strong>${trLabE(t.nom)}</strong><div>${trLabStatut(t.statut)}</div></td>
      <td data-l="Accès"><select class="tr-admin-select" data-champ="type_acces">${Object.entries(TR_LAB_ACCES).map(([v, x]) => `<option value="${v}" ${v === c.type_acces ? 'selected' : ''}>${x}</option>`).join('')}</select></td>
      <td data-l="Prix"><input class="tr-admin-input" type="number" min="0" step="500" style="width:110px" data-champ="prix_fcfa" value="${Number(c.prix_fcfa) || 0}"></td>
      <td data-l="Promotion"><input class="tr-admin-input" type="number" min="0" step="500" style="width:100px" data-champ="promo_prix_fcfa" placeholder="aucune" value="${c.promo_prix_fcfa ?? ''}"><div style="display:flex;gap:4px;margin-top:4px;flex-wrap:wrap"><input class="tr-admin-input" type="datetime-local" data-champ="promo_debut" aria-label="Début" value="${dt(c.promo_debut)}"><input class="tr-admin-input" type="datetime-local" data-champ="promo_fin" aria-label="Fin" value="${dt(c.promo_fin)}"></div></td>
      <td data-l="Formules autorisées">${formules(t.id, 'formules_autorisees', c.formules_autorisees)}<div class="tr-admin-muted" style="font-size:10.5px">Aucune cochée = toutes</div></td>
      <td data-l="Incluse avec">${formules(t.id, 'formules_incluses', c.formules_incluses)}</td>
      <td data-l="Achat / utilisation"><label style="display:block;font-size:12px"><input type="checkbox" data-champ="achat_autorise" ${c.achat_autorise ? 'checked' : ''}> Achat autorisé</label><label style="display:block;font-size:12px"><input type="checkbox" data-champ="commercialisation_arretee" ${c.commercialisation_arretee ? 'checked' : ''}> Vente arrêtée</label><label style="display:block;font-size:12px"><input type="checkbox" data-champ="utilisation_autorisee" ${c.utilisation_autorisee ? 'checked' : ''}> Nouvelles utilisations</label></td>
      <td data-l="Actions"><button type="button" class="tr-admin-btn tr-admin-btn-gold" onclick="trLabEnregistrerTarif('${t.id}')">Enregistrer</button></td></tr>`; }).join('')}</tbody></table></div>` : '<div class="tr-admin-empty">Aucun thème.</div>';
  const st = trLab.achats.statut;
  const lignesAchats = achats.lignes || [];
  const tAchats = `<div class="trlab-barre">${[['en_attente', 'En attente'], ['confirme', 'Confirmés'], ['annule', 'Annulés'], ['rembourse', 'Remboursés'], ['', 'Tous']].map(([v, x]) => `<button type="button" class="tr-admin-btn ${st === v ? 'tr-admin-btn-dark' : 'tr-admin-btn-light'}" onclick="trLab.achats.statut='${v}';trLabRecharger()">${x}</button>`).join('')}</div>
    ${lignesAchats.length ? `<div class="tr-admin-table-wrap"><table class="trlab-table"><thead><tr><th>Restaurant</th><th>Thème</th><th>Montant</th><th>Statut</th><th>Référence</th><th>Demandé</th><th>Confirmé</th><th></th></tr></thead><tbody>
      ${lignesAchats.map(a => `<tr><td data-l="Restaurant">${trLabE(a.restaurant)}</td><td data-l="Thème">${trLabE(a.theme)}</td><td data-l="Montant">${trLabPrix(a.prix_fcfa)}</td>
        <td data-l="Statut">${trLabChip({en_attente: 'En attente', confirme: 'Confirmé', annule: 'Annulé', rembourse: 'Remboursé'}[a.statut], {en_attente: 'warn', confirme: 'good'}[a.statut] || '')}</td>
        <td data-l="Référence">${trLabE(a.reference || '—')}</td><td data-l="Demandé">${trLabD(a.cree_le)}</td><td data-l="Confirmé">${trLabD(a.confirme_le)}</td>
        <td data-l="Actions">${a.statut === 'en_attente' ? `<button type="button" class="tr-admin-btn tr-admin-btn-gold" onclick="trLabAchat('${a.id}','confirmer')">Confirmer le paiement</button> <button type="button" class="tr-admin-btn tr-admin-btn-light" onclick="trLabAchat('${a.id}','annuler')">Annuler</button>` : a.statut === 'confirme' ? `<button type="button" class="tr-admin-btn tr-admin-btn-light" onclick="trLabAchat('${a.id}','rembourser')">Marquer remboursé</button>` : ''}</td></tr>`).join('')}</tbody></table></div>`
      : '<div class="tr-admin-empty">Aucun achat dans cette liste.</div>'}`;
  return trAdminPanel('Tarification et accès', `<div class="tr-admin-callout" style="margin-bottom:10px">Formules réelles de la plateforme : <strong>Gratuit</strong> (free), <strong>Starter</strong> (starter) et <strong>Premium</strong> (pro). Une formule n’est prise en compte que si l’abonnement est réellement actif (ou l’essai en cours pour Gratuit) : la base le vérifie à chaque utilisation.</div>${tarifs}`)
    + trAdminPanel('Achats de thèmes', tAchats, 'Le paiement en ligne automatique des thèmes n’est pas branché (le circuit PayTech existant n’a pas été modifié). Un achat n’ouvre le droit d’utilisation qu’après confirmation par l’administration avec la référence du paiement reçu. Les achats ne sont jamais supprimés.');
}
async function trLabEnregistrerTarif(id) {
  const tr = document.getElementById('trLabTarif-' + id); if (!tr) return;
  const v = {}, val = c => tr.querySelector(`[data-champ="${c}"]`);
  v.type_acces = val('type_acces').value; v.prix_fcfa = Math.max(0, Math.round(Number(val('prix_fcfa').value) || 0));
  v.promo_prix_fcfa = val('promo_prix_fcfa').value === '' ? '' : Math.max(0, Math.round(Number(val('promo_prix_fcfa').value)));
  v.promo_debut = val('promo_debut').value ? new Date(val('promo_debut').value).toISOString() : '';
  v.promo_fin = val('promo_fin').value ? new Date(val('promo_fin').value).toISOString() : '';
  ['formules_autorisees', 'formules_incluses'].forEach(c => { v[c] = [...tr.querySelectorAll(`input[data-champ="${c}"]:checked`)].map(x => x.value); });
  ['achat_autorise', 'commercialisation_arretee', 'utilisation_autorisee'].forEach(c => { v[c] = val(c).checked; });
  if (v.type_acces === 'payant' && v.prix_fcfa <= 0) { trAdminSetNotice('Un thème payant doit avoir un prix supérieur à 0 FCFA.', true); return; }
  if (v.type_acces === 'abonnement' && !v.formules_incluses.length) { trAdminSetNotice('Cochez au moins une formule qui inclut ce thème.', true); return; }
  await trLabCommerce(id, v, true);
}
async function trLabAchat(id, decision) {
  let ref = null, note = null;
  if (decision === 'confirmer') { ref = prompt('Référence du paiement reçu (obligatoire) :'); if (!ref || !ref.trim()) return; }
  else if (!confirm(decision === 'annuler' ? 'Annuler cette demande d’achat ?' : 'Marquer cet achat comme remboursé ? Le droit d’utilisation ne sera plus reconnu ; l’historique est conservé.')) return;
  if (decision !== 'confirmer') note = prompt('Note (facultative) :') || null;
  try { await trLabAction('tr_admin_theme_achat_decision', {p_achat: id, p_decision: decision, p_reference: ref, p_note: note}, 'Achat mis à jour et journalisé.'); trLabRecharger(); } catch (e) {}
}

/* 8. PUBLICATIONS ET RETRAITS ----------------------------------------------------------------------- */
async function trLabPublications() {
  const l = await trLabRpc('tr_admin_theme_liste', {p_filtre: 'tous', p_tri: 'maj', p_taille: 100});
  const themes = l.lignes || [];
  if (!themes.length) return trAdminPanel('Publications', '<div class="tr-admin-empty">Aucun thème.</div>');
  const b = (id, action, texte, ton, actif = true) => `<button type="button" class="tr-admin-btn ${ton || 'tr-admin-btn-light'}" ${actif ? '' : 'disabled'} onclick="trLabTransition('${id}','${action}')">${texte}</button>`;
  return trAdminPanel('Circuit de publication', `<ol class="tr-admin-muted" style="font-size:12.5px;margin:0 0 12px;padding-left:18px"><li>Brouillon puis en création (Studio, sauvegarde automatique)</li><li>Test : version figée visible de l’administration seulement</li><li>En validation, puis validé</li><li>Publication interne : version officielle, visible de personne</li><li>Mise à disposition dans le catalogue (disponible) — action séparée</li><li>Commercialisation : accès payant + achat autorisé (Classement → Tarifs)</li><li>Retraits distincts : masquer aux nouveaux, arrêter la vente, suspendre les utilisations, retirer du catalogue, archiver, suspension d’urgence</li></ol>
    <div class="tr-admin-table-wrap"><table class="trlab-table"><thead><tr><th>Thème</th><th>Statut</th><th>Versions</th><th>Catalogue</th><th>Restaurants</th><th>Étapes</th><th>Retraits</th></tr></thead><tbody>
    ${themes.map(t => { const c = t.commerce || {}; return `<tr><td data-l="Thème"><strong>${trLabE(t.nom)}</strong>${t.suspendu_motif ? `<div class="tr-admin-muted">Motif : ${trLabE(t.suspendu_motif)}</div>` : ''}</td><td data-l="Statut">${trLabStatut(t.statut)}</td>
      <td data-l="Versions">${t.version_publiee ? 'publiée v' + t.version_publiee.numero : '—'}${t.version_test ? ' · test v' + t.version_test.numero : ''}${t.version_brouillon ? ' · brouillon v' + t.version_brouillon.numero : ''}</td>
      <td data-l="Catalogue">${c.disponible_catalogue ? trLabChip('Disponible', 'good') : trLabChip('Non', '')}${c.masque_nouveaux ? ' ' + trLabChip('Masqué aux nouveaux', 'warn') : ''}${c.commercialisation_arretee ? ' ' + trLabChip('Vente arrêtée', 'warn') : ''}${c.utilisation_autorisee === false ? ' ' + trLabChip('Utilisation fermée', 'warn') : ''}</td>
      <td data-l="Restaurants">${t.restaurants}</td>
      <td data-l="Étapes"><span style="display:inline-flex;gap:4px;flex-wrap:wrap">${b(t.id, 'envoyer_test', 'Envoyer en test', '', !!t.version_brouillon && t.statut !== 'suspendu')}${b(t.id, 'valider', 'Valider', '', !!t.version_test && ['test', 'attente'].includes(t.statut))}${b(t.id, 'publier', 'Publier (interne)', '', !!t.version_test && ['valide', 'publie'].includes(t.statut))}
        ${b(t.id, 'rendre_disponible', 'Mettre à disposition', 'tr-admin-btn-gold', t.statut === 'publie' && !c.disponible_catalogue)}</span></td>
      <td data-l="Retraits"><span style="display:inline-flex;gap:4px;flex-wrap:wrap">
        <button type="button" class="tr-admin-btn tr-admin-btn-light" ${c.masque_nouveaux ? '' : ''} onclick="trLabCommerce('${t.id}',{masque_nouveaux:${!c.masque_nouveaux}},true)">${c.masque_nouveaux ? 'Réafficher aux nouveaux' : 'Masquer aux nouveaux clients'}</button>
        <button type="button" class="tr-admin-btn tr-admin-btn-light" onclick="trLabCommerce('${t.id}',{commercialisation_arretee:${!c.commercialisation_arretee}},true)">${c.commercialisation_arretee ? 'Reprendre la vente' : 'Arrêter la vente'}</button>
        <button type="button" class="tr-admin-btn tr-admin-btn-light" onclick="trLabCommerce('${t.id}',{utilisation_autorisee:${c.utilisation_autorisee === false}},true)">${c.utilisation_autorisee === false ? 'Rouvrir l’utilisation' : 'Suspendre les nouvelles utilisations'}</button>
        ${c.disponible_catalogue ? b(t.id, 'retirer_catalogue', 'Retirer du catalogue') : ''}
        ${t.statut === 'archive' ? b(t.id, 'desarchiver', 'Désarchiver') : t.statut !== 'suspendu' ? b(t.id, 'archiver', 'Archiver') : ''}
        ${t.statut === 'suspendu' ? b(t.id, 'reactiver', 'Réactiver', 'tr-admin-btn-gold') : `<button type="button" class="tr-admin-btn tr-admin-btn-dark" onclick="trLabSuspendre('${t.id}',${t.restaurants})">Suspension d’urgence</button>`}</span></td></tr>`; }).join('')}</tbody></table></div>`,
    'Retirer, masquer ou arrêter la vente ne retire jamais les droits des acheteurs. La suspension d’urgence affiche immédiatement l’apparence classique sur les sites concernés (réversible).');
}
async function trLabSuspendre(id, n) {
  const motif = prompt(`SUSPENSION D’URGENCE — ${n} restaurant(s) utilisent ce thème et reviendront immédiatement à l’apparence classique (aucune donnée supprimée, réversible).\n\nMotif (obligatoire) :`);
  if (!motif || !motif.trim()) return;
  try { const r = await trLabAction('tr_admin_theme_action', {p_theme: id, p_action: 'suspendre', p_motif: motif.trim()}, 'Thème suspendu.'); trAdminSetNotice(`Thème suspendu : ${r.restaurants_concernes} restaurant(s) concerné(s). Action journalisée.`, false); trLab.resto.theme = id; trLabRecharger(); } catch (e) {}
}

/* 9. RESTAURANTS ET UTILISATIONS ---------------------------------------------------------------- */
async function trLabRestaurants() {
  const r = trLab.resto;
  if (r.detail) return trLabRestaurantDetail();
  const [l, th] = await Promise.all([trLabRpc('tr_admin_theme_restaurants', {p_recherche: r.q || null, p_theme: r.theme || null, p_page: r.page, p_taille: 25}),
    trLabRpc('tr_admin_theme_liste', {p_filtre: 'tous', p_tri: 'nom', p_taille: 100})]);
  const pages = Math.max(1, Math.ceil((l.total || 0) / 25)), lignes = l.lignes || [];
  const themeSel = (th.lignes || []).find(t => t.id === r.theme);
  const migr = themeSel && themeSel.version_publiee ? `<div class="tr-admin-callout" style="margin:10px 0">Mise à jour contrôlée vers <strong>${trLabE(themeSel.nom)} v${themeSel.version_publiee.numero}</strong> : cochez les restaurants à mettre à jour (les autres gardent leur version). <button type="button" class="tr-admin-btn tr-admin-btn-gold" onclick="trLabMigrer('${themeSel.id}')">Mettre à jour la sélection (${r.selection.size})</button></div>` : '';
  return trAdminPanel('Restaurants et utilisations', `<div class="trlab-barre"><input class="tr-admin-input" type="search" placeholder="Nom, identifiant ou id" value="${trLabE(r.q)}" aria-label="Rechercher un restaurant" onkeydown="if(event.key==='Enter'){trLab.resto.q=this.value;trLab.resto.page=1;trLabRecharger()}" style="flex:1 1 220px">
      <select class="tr-admin-select" aria-label="Thème" onchange="trLab.resto.theme=this.value;trLab.resto.page=1;trLab.resto.selection=new Set();trLabRecharger()"><option value="">Tous les restaurants</option>${(th.lignes || []).map(t => `<option value="${t.id}" ${t.id === r.theme ? 'selected' : ''}>Utilisant « ${trLabE(t.nom)} »</option>`).join('')}</select></div>
    ${migr}
    ${lignes.length ? `<div class="tr-admin-table-wrap"><table class="trlab-table"><thead><tr>${themeSel ? '<th></th>' : ''}<th>Restaurant</th><th>Identifiant</th><th>Thème</th><th>Version</th><th>Appliqué le</th><th>Accès</th><th>Achat</th><th>Formule</th><th>État</th><th>Personnalisé</th><th></th></tr></thead><tbody>
      ${lignes.map(x => `<tr>${themeSel ? `<td data-l="Sélection"><input type="checkbox" aria-label="Sélectionner" ${r.selection.has(x.restaurant_id) ? 'checked' : ''} ${x.a_jour ? 'disabled title="Déjà à jour"' : ''} onchange="this.checked?trLab.resto.selection.add('${x.restaurant_id}'):trLab.resto.selection.delete('${x.restaurant_id}')"></td>` : ''}
        <td data-l="Restaurant"><strong>${trLabE(x.nom)}</strong></td><td data-l="Identifiant"><code style="font-size:11px">${trLabE(x.slug || x.restaurant_id)}</code></td>
        <td data-l="Thème">${x.theme_nom ? trLabE(x.theme_nom) : '<span class="tr-admin-muted">Apparence classique</span>'}</td>
        <td data-l="Version">${x.version_numero ? 'v' + x.version_numero + (x.a_jour ? '' : ` <span class="tr-admin-muted">(publiée : v${x.version_publiee_numero})</span>`) : '—'}</td>
        <td data-l="Appliqué le">${trLabD(x.applique_le)}</td><td data-l="Accès">${trLabE(x.acces || '—')}</td><td data-l="Achat">${x.achat_id ? 'Oui' : '—'}</td>
        <td data-l="Formule">${trLabE(TR_LAB_FORMULES[x.formule] || x.formule || '—')} <span class="tr-admin-muted">(${trLabE(x.abonnement || '—')})</span></td>
        <td data-l="État">${x.theme_statut === 'suspendu' ? trLabChip('Thème suspendu', 'bad') : x.theme_nom ? trLabChip('Appliqué', 'good') : '—'}</td>
        <td data-l="Personnalisé">${x.personnalise ? 'Oui' : 'Non'}</td>
        <td data-l="Actions"><button type="button" class="tr-admin-btn tr-admin-btn-light" onclick="trLab.resto.detail='${x.restaurant_id}';trLabRecharger()">Détail</button></td></tr>`).join('')}</tbody></table></div>
      ${pages > 1 ? `<div class="trlab-barre" style="justify-content:center;margin-top:10px"><button type="button" class="tr-admin-btn tr-admin-btn-light" ${r.page <= 1 ? 'disabled' : ''} onclick="trLab.resto.page--;trLabRecharger()">Précédent</button><span class="tr-admin-muted">Page ${r.page} / ${pages} · ${l.total}</span><button type="button" class="tr-admin-btn tr-admin-btn-light" ${r.page >= pages ? 'disabled' : ''} onclick="trLab.resto.page++;trLabRecharger()">Suivant</button></div>` : ''}`
      : '<div class="tr-admin-empty">Aucun restaurant ne correspond.</div>'}`, 'Le thème d’un restaurant n’est jamais changé automatiquement. Une nouvelle version publiée n’est appliquée qu’aux restaurants sélectionnés ici.');
}
async function trLabMigrer(themeId) {
  const ids = [...trLab.resto.selection]; if (!ids.length) { trAdminSetNotice('Cochez au moins un restaurant.', true); return; }
  if (!confirm(`Mettre à jour ${ids.length} restaurant(s) vers la version publiée ? Chaque restaurant pourra être ramené à sa version précédente depuis sa fiche.`)) return;
  try { const r = await trLabAction('tr_admin_theme_migrer_version', {p_theme: themeId, p_restaurants: ids}); trAdminSetNotice(`${r.mis_a_jour} restaurant(s) mis à jour. Action journalisée.`, false); trLab.resto.selection = new Set(); trLabRecharger(); } catch (e) {}
}
async function trLabRestaurantDetail() {
  const d = await trLabRpc('tr_admin_theme_restaurant_detail', {p_restaurant: trLab.resto.detail});
  const a = d.affectation, t = a && a.theme;
  const versions = t ? (await trLabRpc('tr_admin_theme_lire', {p_theme: a.theme_id})).versions.filter(v => ['publiee', 'remplacee'].includes(v.etat)) : [];
  return `<button type="button" class="tr-admin-btn tr-admin-btn-light" onclick="trLab.resto.detail=null;trLabRecharger()" style="margin-bottom:10px">← Retour à la liste</button>`
    + trAdminPanel(d.nom, `<dl class="tr-admin-detail-grid" style="display:grid;grid-template-columns:repeat(auto-fill,minmax(200px,1fr));gap:8px 16px;margin:0">
      ${[['Identifiant', d.slug || d.restaurant_id], ['Formule enregistrée', TR_LAB_FORMULES[d.formule] || d.formule], ['Abonnement', d.abonnement], ['Formule effective (vérifiée)', TR_LAB_FORMULES[d.formule_effective] || d.formule_effective],
        ['Thème', t ? t.nom : 'Apparence classique'], ['Version', a ? 'v' + a.version_numero : '—'], ['Accès', a ? a.acces : '—'], ['Appliqué le', a ? trLabD(a.applique_le) : '—'],
        ['Droit actuel', a ? (a.droit_actuel.ok ? 'Valide' : 'Non valide : ' + a.droit_actuel.raison) : '—'], ['Personnalisation', a && Object.keys(a.personnalisation || {}).length ? JSON.stringify(a.personnalisation) : 'Aucune']]
        .map(([k, v]) => `<div><dt class="tr-admin-muted" style="font-size:11.5px">${trLabE(k)}</dt><dd style="margin:0;font-weight:600;word-break:break-word">${trLabE(v)}</dd></div>`).join('')}</dl>
      ${a && versions.length > 1 ? `<div class="trlab-barre" style="margin-top:12px"><label for="trLabFixV" style="font-size:12.5px;font-weight:700">Version appliquée</label><select class="tr-admin-select" id="trLabFixV">${versions.map(v => `<option value="${v.id}" ${v.id === a.version_id ? 'selected' : ''}>v${v.numero} (${v.etat === 'publiee' ? 'publiée' : 'remplacée'})</option>`).join('')}</select><button type="button" class="tr-admin-btn tr-admin-btn-light" onclick="trLabFixerVersion()">Appliquer cette version</button></div>` : ''}`)
    + trAdminPanel('Achats', d.achats.length ? `<div class="tr-admin-table-wrap"><table class="trlab-table"><thead><tr><th>Thème</th><th>Montant</th><th>Statut</th><th>Référence</th><th>Demandé</th><th>Confirmé</th></tr></thead><tbody>${d.achats.map(x => `<tr><td data-l="Thème">${trLabE(x.theme)}</td><td data-l="Montant">${trLabPrix(x.prix_fcfa)}</td><td data-l="Statut">${trLabE(x.statut)}</td><td data-l="Référence">${trLabE(x.reference || '—')}</td><td data-l="Demandé">${trLabD(x.cree_le)}</td><td data-l="Confirmé">${trLabD(x.confirme_le)}</td></tr>`).join('')}</tbody></table></div>` : '<div class="tr-admin-empty">Aucun achat.</div>')
    + trAdminPanel('Historique des thèmes', d.historique.length ? `<div class="tr-admin-table-wrap"><table class="trlab-table"><thead><tr><th>Date</th><th>Action</th><th>Thème</th></tr></thead><tbody>${d.historique.map(h => `<tr><td data-l="Date">${trLabD(h.cree_le)}</td><td data-l="Action">${trLabE(h.action)}</td><td data-l="Thème">${trLabE(h.theme || '—')}</td></tr>`).join('')}</tbody></table></div>` : '<div class="tr-admin-empty">Aucun historique.</div>');
}
async function trLabFixerVersion() {
  const v = Number(document.getElementById('trLabFixV').value);
  if (!confirm('Appliquer cette version à ce restaurant ?')) return;
  try { await trLabAction('tr_admin_theme_fixer_version', {p_restaurant: trLab.resto.detail, p_version: v}, 'Version appliquée et journalisée.'); trLabRecharger(); } catch (e) {}
}

/* 10. OPTIONS AVANCÉES -------------------------------------------------------------------------- */
async function trLabOptions() {
  const [r, l] = await Promise.all([trLabRpc('tr_admin_theme_reglages', {p_valeurs: null}), trLabRpc('tr_admin_theme_liste', {p_filtre: 'disponibles', p_tri: 'nom', p_taille: 100})]);
  const gratuits = (l.lignes || []).filter(t => (t.commerce || {}).type_acces === 'gratuit');
  const expo = !!r.exposition_restaurants, actif = r.laboratoire_actif !== false;
  const inter = (cle, titre, aide, bloque) => `<label class="trlab-inter ${bloque ? 'bloque' : ''}"><input type="checkbox" ${r[cle] ? 'checked' : ''} ${bloque || !actif ? 'disabled' : ''} onchange="trLabReglage({${cle}:this.checked}, '${cle}')"><span><strong>${trLabE(titre)}</strong><small>${trLabE(aide)}</small></span></label>`;
  const cles = [['primary', 'Couleur principale'], ['secondary', 'Couleur secondaire'], ['fontHeading', 'Police des titres'], ['fontBody', 'Police du texte'], ['buttonShape', 'Forme des boutons'], ['heroVariant', 'Disposition de la bannière']];
  const fermeNote = expo ? '' : ' (fermé tant que l’exposition aux restaurants est fermée)';
  return trLabBandeauPhase(r)
    + trAdminPanel('Interrupteur général du Laboratoire', `<label class="trlab-inter grand"><input type="checkbox" ${actif ? 'checked' : ''} onchange="trLabInterrupteur(this.checked)"><span><strong>Laboratoire de thèmes actif</strong><small>Désactiver fige immédiatement tout le module : lecture seule, aucun thème appliqué nulle part. Aucune donnée n’est supprimée ; réactiver rétablit tout à l’identique. Action journalisée.</small></span></label>`)
    + trAdminPanel('Exposition aux restaurants', `<div class="trlab-expo ${expo ? 'ouverte' : ''}"><strong>${expo ? 'OUVERTE : les restaurants peuvent voir la rubrique selon les réglages ci-dessous.' : 'FERMÉE : aucun restaurant ni employé ne voit la rubrique, la boutique, les achats ou les thèmes, quels que soient les autres réglages.'}</strong>
        <p class="tr-admin-muted" style="font-size:12px;margin:6px 0 10px">Verrou appliqué par la base de données (pas seulement par le menu). ${expo ? 'Refermer est immédiat et ne supprime rien.' : 'L’ouverture exige la saisie de la phrase de confirmation et est journalisée.'}</p>
        ${expo ? `<button type="button" class="tr-admin-btn tr-admin-btn-dark" ${actif ? '' : 'disabled'} onclick="trLabExposition(false)">Refermer l’exposition aux restaurants</button>` : `<button type="button" class="tr-admin-btn tr-admin-btn-light" ${actif ? '' : 'disabled'} onclick="trLabExposition(true)">Ouvrir aux restaurants…</button>`}</div>`)
    + trAdminPanel('Rubrique des gestionnaires', `${inter('module_actif', 'Afficher la rubrique dans l’espace gestionnaire', 'Visible juste avant « Paramètres », pour les comptes autorisés. Bloquée par adresse et refusée par le serveur quand elle est masquée.' + fermeNote, !expo)}
      <div class="trstu-champ" style="margin-top:10px;max-width:420px"><label for="trLabNomRub" style="font-size:12.5px;font-weight:700">Nom de la rubrique</label><div class="trlab-barre" style="margin:4px 0 0"><input class="tr-admin-input" id="trLabNomRub" maxlength="40" value="${trLabE(r.nom_rubrique || 'Thèmes et personnalisation')}" style="flex:1"><button type="button" class="tr-admin-btn tr-admin-btn-light" ${actif ? '' : 'disabled'} onclick="trLabNomRubrique()">Enregistrer</button></div>
        <div class="tr-admin-muted" style="font-size:11px;margin-top:3px">Utilisé partout : menu, titre de la page, fil d’Ariane et messages des gestionnaires (2 à 40 caractères).</div></div>`)
    + trAdminPanel('Boutique et utilisation', `${inter('boutique_active', 'Boutique des thèmes', 'Les gestionnaires voient le catalogue.' + fermeNote, false)}${inter('consultations_autorisees', 'Consultation des fiches', 'Ouvrir la fiche détaillée d’un thème.', false)}
      ${inter('previsualisations_autorisees', 'Prévisualisations', 'Voir son propre site avec un thème, sans l’appliquer.', false)}${inter('achats_autorises', 'Achats', 'Demander l’achat d’un thème payant (confirmation manuelle par l’administration ; aucun paiement automatique).', false)}
      ${inter('utilisation_active', 'Application aux sites publics', 'Désactivé : tous les sites reviennent immédiatement à l’apparence classique (rien n’est supprimé).', false)}${inter('promotions_autorisees', 'Promotions', 'Les prix promotionnels programmés sont appliqués. Désactivé : prix normal partout.', false)}
      ${inter('personnalisation_active', 'Personnalisation par les restaurants', 'Les gestionnaires ajustent les réglages autorisés ci-dessous.', false)}
      <div style="padding:8px 0"><strong style="font-size:12.5px">Réglages personnalisables par les restaurants</strong><div>${cles.map(([k, t]) => `<label style="display:inline-flex;gap:4px;align-items:center;margin:4px 12px 0 0;font-size:12.5px"><input type="checkbox" data-cle-perso="${k}" ${(r.personnalisation_cles || []).includes(k) ? 'checked' : ''}> ${t}</label>`).join('')}</div>
        <button type="button" class="tr-admin-btn tr-admin-btn-light" style="margin-top:8px" ${actif ? '' : 'disabled'} onclick="trLabReglage({personnalisation_cles:[...document.querySelectorAll('[data-cle-perso]:checked')].map(x=>x.dataset.clePerso)})">Enregistrer</button></div>`,
      expo ? 'Chaque interrupteur agit réellement et immédiatement, côté serveur.' : 'Ces réglages sont enregistrés et prêts ; ils ne prennent effet pour les restaurants qu’après l’ouverture de l’exposition.')
    + trAdminPanel('Publication et création', `${inter('publication_active', 'Publication interne et mise à disposition', 'Désactivé : impossible de publier ou de mettre à disposition un thème (les thèmes déjà publiés restent).', false)}
      ${inter('tests_prives_actifs', 'Tests privés', 'Prévisualisation des brouillons et versions de test par l’administration.', false)}
      ${inter('ia_active', 'Assistance IA dans le Studio', 'Génération de sections, palettes et animations par un modèle réel, avec quota quotidien.', false)}
      <div class="trlab-barre" style="margin-top:6px"><label for="trLabQuota" style="font-size:12.5px;font-weight:700">Quota IA par administrateur et par jour</label><input class="tr-admin-input" type="number" id="trLabQuota" min="0" max="500" value="${Number(r.ia_quota_jour) || 0}" style="width:90px"><button type="button" class="tr-admin-btn tr-admin-btn-light" ${actif ? '' : 'disabled'} onclick="trLabReglage({ia_quota_jour:Math.max(0,Math.min(500,Number(document.getElementById('trLabQuota').value)||0))})">Enregistrer</button></div>`)
    + trAdminPanel('Thème par défaut des nouveaux restaurants', `<p class="tr-admin-muted" style="font-size:12px;margin:0 0 6px">Appliqué uniquement aux restaurants créés après ce choix ; ne remplace jamais le choix d’un restaurant existant. Doit être publié, disponible et gratuit.${expo ? '' : ' Fermé tant que l’exposition aux restaurants est fermée.'}</p>
        <select class="tr-admin-select" ${expo && actif ? '' : 'disabled'} onchange="trLabReglage({theme_defaut_id:this.value})"><option value="">Aucun (apparence classique)</option>${gratuits.map(t => `<option value="${t.id}" ${t.id === r.theme_defaut_id ? 'selected' : ''}>${trLabE(t.nom)}</option>`).join('')}${r.theme_defaut && !gratuits.some(t => t.id === r.theme_defaut_id) ? `<option selected value="${r.theme_defaut_id}">${trLabE(r.theme_defaut.nom)} (n’est plus éligible)</option>` : ''}</select>`)
    + trAdminPanel('Catégories de thèmes', `<div id="trLabCats" class="trlab-barre" style="margin-top:6px"></div>
        <div class="trlab-barre"><input class="tr-admin-input" id="trLabNvCat2" placeholder="Nouvelle catégorie" maxlength="60"><button type="button" class="tr-admin-btn tr-admin-btn-light" onclick="trLabCategorie()">Ajouter</button></div>`, `Dernière modification des réglages : ${trLabD(r.maj_le)}.`);
}
async function trLabJournal() {
  const j = await trLabRpc('tr_admin_theme_journal', {p_page: trLab.journal.page});
  const pages = Math.max(1, Math.ceil((j.total || 0) / 30));
  return trAdminPanel('Journal des modifications', (j.lignes || []).length ? `<div class="tr-admin-table-wrap"><table class="trlab-table"><thead><tr><th>Date</th><th>Administrateur</th><th>Action</th><th>Détails</th></tr></thead><tbody>
      ${j.lignes.map(x => `<tr><td data-l="Date">${trLabD(x.cree_le)}</td><td data-l="Par">${trLabE(x.admin || 'système / restaurant')}</td><td data-l="Action"><code style="font-size:11px">${trLabE(x.element)}</code></td><td data-l="Détails"><details><summary class="tr-admin-muted">Avant / après</summary><pre style="white-space:pre-wrap;font-size:11px;max-width:520px">${trLabE(JSON.stringify({avant: x.avant, apres: x.apres}, null, 1))}</pre></details></td></tr>`).join('')}</tbody></table></div>
      ${pages > 1 ? `<div class="trlab-barre" style="justify-content:center;margin-top:8px"><button type="button" class="tr-admin-btn tr-admin-btn-light" ${trLab.journal.page <= 1 ? 'disabled' : ''} onclick="trLab.journal.page--;trLabRecharger()">Précédent</button><span class="tr-admin-muted">Page ${trLab.journal.page} / ${pages}</span><button type="button" class="tr-admin-btn tr-admin-btn-light" ${trLab.journal.page >= pages ? 'disabled' : ''} onclick="trLab.journal.page++;trLabRecharger()">Suivant</button></div>` : ''}`
    : '<div class="tr-admin-empty">Aucune action enregistrée.</div>', 'Journal en ajout seulement (catégorie « theme ») : qui, quand, quoi, valeurs avant et après. Les sauvegardes automatiques ne sont pas journalisées ; elles sont visibles dans l’historique des versions du thème.');
}
async function trLabExposition(ouvrir) {
  if (ouvrir) {
    const phrase = prompt('OUVERTURE AUX RESTAURANTS\n\nLes gestionnaires pourront voir la rubrique (si elle est activée), la boutique, les prévisualisations et les achats selon vos réglages, et des thèmes pourront être appliqués à leurs sites.\n\nPour confirmer, saisissez exactement : OUVRIR AUX RESTAURANTS');
    if (phrase === null) return;
    if (phrase.trim() !== 'OUVRIR AUX RESTAURANTS') { trAdminSetNotice('Phrase de confirmation incorrecte : rien n’a été modifié.', true); return; }
    try { await trLabAction('tr_admin_theme_reglages', {p_valeurs: {exposition_restaurants: true, confirmation: 'OUVRIR AUX RESTAURANTS'}}, 'Exposition ouverte (action journalisée).'); } catch (e) {}
  } else {
    if (!confirm('Refermer l’exposition aux restaurants ?\n\nLa rubrique, la boutique, les achats et l’application des thèmes sont immédiatement fermés pour tous les restaurants. Rien n’est supprimé.')) return;
    try { await trLabAction('tr_admin_theme_reglages', {p_valeurs: {exposition_restaurants: false}}, 'Exposition refermée (action journalisée).'); } catch (e) {}
  }
  trLabRecharger();
}
async function trLabNomRubrique() {
  const v = document.getElementById('trLabNomRub').value.trim();
  if (v.length < 2 || v.length > 40) { trAdminSetNotice('Le nom doit contenir de 2 à 40 caractères.', true); return; }
  await trLabReglage({nom_rubrique: v});
}
async function trLabAfficherCategories() {
  const el = document.getElementById('trLabCats'); if (!el) return;
  try { const ref = await trLabReferences(true); el.innerHTML = ref.categories.map(c => `<span class="tr-admin-chip ${c.active ? '' : 'warn'}" style="cursor:pointer" title="Cliquer pour ${c.active ? 'désactiver' : 'réactiver'}" onclick="trLabCategorie('${c.id}',${!c.active})">${trLabE(c.nom)} · ${c.themes}</span>`).join(' '); }
  catch (e) { el.textContent = e.message; }
}
async function trLabCategorie(id, active) {
  try {
    if (id) await trLabAction('tr_admin_theme_categorie', {p_action: 'modifier', p_id: id, p_valeurs: {active}}, 'Catégorie mise à jour.');
    else { const nom = document.getElementById('trLabNvCat2').value.trim(); if (nom.length < 2) return; await trLabAction('tr_admin_theme_categorie', {p_action: 'creer', p_valeurs: {nom}}, 'Catégorie ajoutée.'); }
    trLab.cache.ref = null; trLabAfficherCategories();
  } catch (e) {}
}
async function trLabInterrupteur(actif) {
  if (!confirm(actif ? 'Réactiver le Laboratoire de thèmes ?' : 'DÉSACTIVER le Laboratoire de thèmes ?\n\nIl passe en lecture seule et aucun thème n’est plus appliqué nulle part. Aucune donnée n’est supprimée ; vous pourrez le réactiver ici.')) { trLabRecharger(); return; }
  try { await trLabAction('tr_admin_theme_reglages', {p_valeurs: {laboratoire_actif: actif}}, actif ? 'Laboratoire réactivé.' : 'Laboratoire désactivé (lecture seule).'); } catch (e) {}
  trLabRecharger();
}
async function trLabReglage(v, cle) {
  const confirmations = {module_actif: [v.module_actif ? 'Afficher la rubrique pour les gestionnaires ?\n\nSeuls les thèmes publiés ET mis à disposition leur seront montrés.' : 'Masquer la rubrique pour les gestionnaires ? Rien n’est supprimé.'],
    utilisation_active: [v.utilisation_active ? 'Réactiver l’application des thèmes aux sites publics ?' : 'Désactiver l’application des thèmes ? Tous les sites reviennent immédiatement à l’apparence classique (rien n’est supprimé).'],
    achats_autorises: [v.achats_autorises ? 'Autoriser les demandes d’achat de thèmes ?' : 'Fermer les achats de thèmes ? Les achats existants restent valables.']};
  if (cle && confirmations[cle] && !confirm(confirmations[cle][0])) { trLabRecharger(); return; }
  try { await trLabAction('tr_admin_theme_reglages', {p_valeurs: v}, 'Réglage enregistré et journalisé.'); trLabRecharger(); } catch (e) { trLabRecharger(); }
}

/* ================================================================================================
   v2 — BIBLIOTHÈQUE UNIQUE (9 bibliothèques), APERÇU COMMERCIAL, AFFICHAGE DE LA BOUTIQUE
   ================================================================================================ */
const TR_LAB_BIBLIOS = [
  {id: 'themes', nom: 'Thèmes', icone: 'fa-palette', desc: 'Tous les thèmes, leur état, leurs versions et leur publication.', couleur: '#c9962f'},
  {id: 'section', nom: 'Sections', icone: 'fa-layer-group', desc: 'Sections prêtes à insérer : bannières, histoire, avis, contact, code…', couleur: '#7c3aed'},
  {id: 'modele', nom: 'Modèles de pages', icone: 'fa-file-lines', desc: 'Pages complètes à utiliser comme point de départ.', couleur: '#2563eb'},
  {id: 'produits', nom: 'Produits', icone: 'fa-bowl-food', desc: 'Produits réels des restaurants, lus en direct, jamais copiés.', couleur: '#16a34a'},
  {id: 'media', nom: 'Images et médias', icone: 'fa-images', desc: 'Images et vidéos des thèmes, séparées des photos de produits.', couleur: '#0891b2'},
  {id: 'animation', nom: 'Animations', icone: 'fa-wand-sparkles', desc: 'Apparitions, survols et effets continus réutilisables.', couleur: '#db2777'},
  {id: 'composant', nom: 'Boutons et éléments', icone: 'fa-hand-pointer', desc: 'Boutons, cartes, badges et petits éléments prêts à l’emploi.', couleur: '#ea580c'},
  {id: 'styles', nom: 'Typographies, styles et palettes', icone: 'fa-swatchbook', desc: 'Palettes de couleurs, paires de polices et styles d’éléments.', couleur: '#4f46e5'},
  {id: 'perso', nom: 'Composants personnalisés', icone: 'fa-puzzle-piece', desc: 'Vos créations enregistrées depuis le Studio (et propositions IA).', couleur: '#65a30d'}];

async function trLabRubriqueBiblio() {
  const so = trLab.sous.bibliotheque;
  const retour = `<button type="button" class="tr-admin-btn tr-admin-btn-light" style="margin-bottom:10px" onclick="trLabPage('bibliotheque','accueil')"><i class="fa-solid fa-arrow-left"></i> Toutes les bibliothèques</button>`;
  if (so === 'themes') return retour + await trLabBibliotheque();
  if (so === 'produits') return retour + await trLabProduits();
  if (so === 'ressources') return retour + await trLabRessources();
  const [c, tab] = await Promise.all([trLabRpc('tr_admin_theme_ressources_compteurs').catch(e => { if (e.code === 'MIGRATION_ABSENTE') return {ressources: {}, absent: true}; throw e; }), trLabRpc('tr_admin_theme_tableau')]);
  const r = c.ressources || {}, n = b => (r[b] || {}).total || 0;
  const compte = {themes: (tab.compteurs || {}).tous || 0, section: n('section'), modele: n('modele'), media: n('media'), animation: n('animation'), composant: n('composant'),
    styles: n('palette') + n('typographie') + n('style'), produits: null, perso: null};
  return `${c.absent ? '<div class="tr-admin-callout" style="margin-bottom:10px">La bibliothèque v2 n’est pas encore installée sur le serveur (migration non appliquée).</div>' : ''}
    <div class="trlab-biblios">${TR_LAB_BIBLIOS.map(b => `<button type="button" class="trlab-biblio" onclick="trLabOuvrirBiblioV2('${b.id}')" style="--c:${b.couleur}">
      <span class="ic"><i class="fa-solid ${b.icone}"></i></span><strong>${trLabE(b.nom)}</strong><small>${trLabE(b.desc)}</small>
      <span class="nb">${compte[b.id] == null ? (b.id === 'produits' ? 'Données en direct' : 'Ouvrir') : compte[b.id] + ' élément(s)'}</span></button>`).join('')}</div>`;
}
function trLabOuvrirBiblioV2(id) {
  if (id === 'themes') return trLabPage('bibliotheque', 'themes');
  if (id === 'produits') return trLabPage('bibliotheque', 'produits');
  Object.assign(trLab.ress, {biblio: id === 'styles' ? 'palette' : id === 'perso' ? 'perso' : id, q: '', categorie: '', page: 1, archives: false, favoris: false});
  trLabPage('bibliotheque', 'ressources');
}
async function trLabRessources() {
  const s = trLab.ress, perso = s.biblio === 'perso';
  const l = await trLabRpc('tr_admin_theme_ressources', {p_bibliotheque: perso ? null : s.biblio, p_recherche: s.q || null, p_categorie: s.categorie || null, p_favoris: s.favoris, p_archives: s.archives, p_page: s.page, p_taille: 48});
  let lignes = l.lignes || []; if (perso) lignes = lignes.filter(x => x.origine !== 'systeme' && ['section', 'composant', 'modele'].includes(x.bibliotheque));
  const infos = {section: 'Sections', modele: 'Modèles de pages', media: 'Images et médias', animation: 'Animations', composant: 'Boutons et éléments', palette: 'Palettes', typographie: 'Typographies', style: 'Styles d’éléments', perso: 'Composants personnalisés'};
  const onglets = ['palette', 'typographie', 'style'].includes(s.biblio) ? `<div class="trlab-tabs">${['palette', 'typographie', 'style'].map(b => `<button type="button" class="tr-admin-btn ${s.biblio === b ? 'tr-admin-btn-dark' : 'tr-admin-btn-light'}" onclick="trLab.ress.biblio='${b}';trLab.ress.page=1;trLabRecharger()">${infos[b]}</button>`).join('')}</div>` : '';
  const pages = Math.max(1, Math.ceil((l.total || 0) / 48));
  const apercu = x => {
    const c = x.contenu || {};
    if (x.bibliotheque === 'media') { const u = c.url || x.apercu; return /\.(mp4|webm)(\?|$)/i.test(u || '') ? `<div class="trlab-ress-img" style="background:#111;color:#fff;display:flex;align-items:center;justify-content:center"><i class="fa-solid fa-film"></i></div>` : `<img class="trlab-ress-img" src="${trLabE(u)}" alt="" loading="lazy">`; }
    if (x.bibliotheque === 'palette' && c.tokens) return `<div class="trlab-ress-img" style="display:flex">${['primary', 'secondary', 'dark', 'lightBg', 'cardBg'].map(k => `<span style="flex:1;background:${trLabE(c.tokens[k] || '#eee')}"></span>`).join('')}</div>`;
    if (x.bibliotheque === 'typographie' && c.tokens) return `<div class="trlab-ress-img" style="display:flex;flex-direction:column;justify-content:center;padding:10px;background:#faf8f4"><div style="font:700 20px '${trLabE(c.tokens.fontHeading || '')}',serif">${trLabE(c.tokens.fontHeading || '')}</div><div style="font:13px '${trLabE(c.tokens.fontBody || '')}',sans-serif;color:#555">${trLabE(c.tokens.fontBody || '')} — texte courant</div></div>`;
    if (x.apercu) return `<img class="trlab-ress-img" src="${trLabE(x.apercu)}" alt="" loading="lazy">`;
    return `<div class="trlab-ress-img trlab-ress-rendu" data-ress="${trLabE(x.id)}"></div>`;
  };
  trLab.cache.ressources = lignes;
  const cartes = lignes.map(x => `<article class="trlab-ress">${apercu(x)}<div class="corps"><strong>${x.favori ? '<span title="Favori" style="color:#c9962f">★</span> ' : ''}${trLabE(x.nom)}</strong>
      <small>${trLabE(infos[x.bibliotheque] || x.bibliotheque)}${x.categorie ? ' · ' + trLabE(x.categorie) : ''} · ${x.origine === 'systeme' ? 'TerangaResto' : x.origine === 'ia' ? 'IA' : x.origine === 'import' ? 'Importé' : 'Personnalisé'} · v${x.version}</small>
      ${x.description ? `<p>${trLabE(x.description.slice(0, 140))}</p>` : ''}</div>
      <div class="outils">${s.archives ? `<button type="button" class="tr-admin-btn tr-admin-btn-light" onclick="trLabRessAction('${x.id}','desarchiver')">Désarchiver</button>${x.origine !== 'systeme' ? `<button type="button" class="tr-admin-btn tr-admin-btn-light" onclick="trLabRessSupprimer('${x.id}')">Supprimer…</button>` : ''}`
        : `<button type="button" class="trlab-icone" title="${x.favori ? 'Retirer des favoris' : 'Ajouter aux favoris'}" aria-label="Favori" onclick="trLabRessAction('${x.id}','${x.favori ? 'defavori' : 'favori'}')">${x.favori ? '★' : '☆'}</button>
          <button type="button" class="tr-admin-btn tr-admin-btn-light" onclick="trLabRessDetail('${x.id}')">Aperçu</button>
          ${['section', 'modele', 'composant'].includes(x.bibliotheque) ? `<button type="button" class="tr-admin-btn tr-admin-btn-light" onclick="trLabRessVersStudio('${x.id}')">Insérer dans le Studio</button>` : ''}
          <button type="button" class="tr-admin-btn tr-admin-btn-light" onclick="trLabRessModifier('${x.id}')">${x.origine === 'systeme' ? 'Détails' : 'Modifier'}</button>
          <button type="button" class="tr-admin-btn tr-admin-btn-light" onclick="trLabRessAction('${x.id}','dupliquer')">Dupliquer</button>
          <button type="button" class="tr-admin-btn tr-admin-btn-light" onclick="trLabRessAction('${x.id}','archiver')">Archiver</button>`}</div></article>`).join('');
  return onglets + trAdminPanel(infos[s.biblio] || 'Bibliothèque', `<div class="trlab-barre">
      <input class="tr-admin-input" type="search" placeholder="Rechercher (nom, description, étiquette)" value="${trLabE(s.q)}" style="flex:1 1 220px" onkeydown="if(event.key==='Enter'){trLab.ress.q=this.value;trLab.ress.page=1;trLabRecharger()}">
      <select class="tr-admin-select" aria-label="Catégorie" onchange="trLab.ress.categorie=this.value;trLab.ress.page=1;trLabRecharger()"><option value="">Toutes catégories</option>${(l.categories || []).map(c => `<option ${c === s.categorie ? 'selected' : ''}>${trLabE(c)}</option>`).join('')}</select>
      <label style="font-size:12.5px;display:inline-flex;gap:5px;align-items:center"><input type="checkbox" ${s.favoris ? 'checked' : ''} onchange="trLab.ress.favoris=this.checked;trLab.ress.page=1;trLabRecharger()"> Favoris</label>
      <label style="font-size:12.5px;display:inline-flex;gap:5px;align-items:center"><input type="checkbox" ${s.archives ? 'checked' : ''} onchange="trLab.ress.archives=this.checked;trLab.ress.page=1;trLabRecharger()"> Archives</label>
      ${s.biblio === 'media' ? `<button type="button" class="tr-admin-btn tr-admin-btn-gold" onclick="trStuImporterMedia(null,()=>trLabRecharger())"><i class="fa-solid fa-upload"></i> Importer</button>` : ['perso', 'section', 'composant', 'modele'].includes(s.biblio) ? `<span class="tr-admin-muted" style="font-size:11.5px">Créez depuis le Studio : sélection → « Enregistrer dans la bibliothèque ».</span>` : `<button type="button" class="tr-admin-btn tr-admin-btn-gold" onclick="trLabRessModifier(null)"><i class="fa-solid fa-plus"></i> Nouveau</button>`}</div>
    ${lignes.length ? `<div class="trlab-ress-grille">${cartes}</div>${pages > 1 ? `<div class="trlab-barre" style="justify-content:center;margin-top:10px"><button type="button" class="tr-admin-btn tr-admin-btn-light" ${s.page <= 1 ? 'disabled' : ''} onclick="trLab.ress.page--;trLabRecharger()">Précédent</button><span class="tr-admin-muted">Page ${s.page} / ${pages}</span><button type="button" class="tr-admin-btn tr-admin-btn-light" ${s.page >= pages ? 'disabled' : ''} onclick="trLab.ress.page++;trLabRecharger()">Suivant</button></div>` : ''}`
      : `<div class="tr-admin-empty">${s.q || s.categorie || s.favoris ? 'Aucun élément ne correspond à ces critères.' : s.archives ? 'Aucun élément archivé.' : 'Cette bibliothèque est vide pour l’instant.'}</div>`}`,
    'Les éléments fournis par TerangaResto ne se modifient ni ne se suppriment : dupliquez-les pour créer votre version. Suppression possible uniquement après archivage et si aucun thème ne les utilise.');
}
async function trLabRessRendus() {
  const el = document.querySelectorAll('.trlab-ress-rendu'); if (!el.length) return;
  await trThemeChargerRendu();
  el.forEach(div => {
    const x = (trLab.cache.ressources || []).find(r => r.id === div.dataset.ress); if (!x) return;
    const c = x.contenu || {};
    let sections = Array.isArray(c.sections) ? c.sections : c.noeud ? [c.noeud] : null;
    if (!sections) { div.innerHTML = `<div style="height:100%;display:flex;align-items:center;justify-content:center;color:#999;font-size:24px"><i class="fa-solid ${c.anim ? 'fa-wand-sparkles' : c.styles ? 'fa-brush' : 'fa-cube'}"></i></div>`; return; }
    sections = sections.map(n => n.type === 'section' ? n : {id: 'tmp', type: 'section', props: {}, styles: {d: {pt: '24px', pb: '24px'}}, children: [n]});
    trLabMiniRendu(div, {page: {sections}}, 1280);
  });
}
function trLabMiniRendu(div, def, largeur) {
  const ombre = div.shadowRoot || div.attachShadow({mode: 'open'});
  ombre.innerHTML = '';
  const cadre = document.createElement('div'); cadre.style.cssText = `width:${largeur}px;transform-origin:top left;pointer-events:none;font-family:system-ui,sans-serif;--primary:#c1440e;--secondary:#e9b949;--dark:#1f2330;--card-bg:#fff;--light-bg:#faf7f2`;
  const hote = document.createElement('div'); hote.id = 'trbPage'; cadre.appendChild(hote); ombre.appendChild(cadre);
  const st = document.getElementById('trbStyle'), sauve = st ? st.textContent : null;
  try { TRB.rendre(def, hote, {editeur: false}); } catch (e) { hote.textContent = e.message; }
  const nouveau = document.getElementById('trbStyle'); if (nouveau) { const c = document.createElement('style'); c.textContent = nouveau.textContent + '.trb-a-attente{opacity:1!important}'; ombre.insertBefore(c, cadre); if (sauve === null) nouveau.remove(); else nouveau.textContent = sauve; }
  const k = (div.clientWidth || 260) / largeur; cadre.style.transform = `scale(${k})`;
}
async function trLabRessAction(id, action) {
  try {
    const r = await trLabAction('tr_admin_theme_ressource_action', {p_id: id, p_action: action}, {favori: 'Ajouté aux favoris.', defavori: 'Retiré des favoris.', archiver: 'Archivé (récupérable dans « Archives »).', desarchiver: 'Désarchivé.', dupliquer: 'Copie créée.'}[action]);
    if (action === 'dupliquer' && r && r.id) { trLab.ress.archives = false; }
    trLabRecharger();
  } catch (e) {}
}
async function trLabRessSupprimer(id) {
  if (!confirm('Supprimer définitivement cet élément archivé ?\n\nLe serveur refuse si un thème l’utilise encore. Cette action ne peut pas être annulée.')) return;
  try {
    const r = await trLabAction('tr_admin_theme_ressource_action', {p_id: id, p_action: 'supprimer'}, 'Élément supprimé.');
    if (r && r.chemin_stockage) { const {error} = await supabaseClient.storage.from('theme-medias').remove([r.chemin_stockage]); if (error) trAdminSetNotice('Élément supprimé ; le fichier stocké n’a pas pu être effacé : ' + error.message, true); }
    trLabRecharger();
  } catch (e) {}
}
async function trLabRessDetail(id) {
  const x = (trLab.cache.ressources || []).find(r => r.id === id); if (!x) return;
  let v = {utilisations: 0, versions: []}; try { v = await trLabRpc('tr_admin_theme_ressource_versions', {p_id: id}); } catch (e) {}
  const c = x.contenu || {};
  trLabModale(`<h3 style="margin:0 0 4px">${trLabE(x.nom)}</h3><p class="tr-admin-muted" style="font-size:12px;margin:0 0 10px">${trLabE(x.description || '')} · utilisée par ${v.utilisations} thème(s) · version ${x.version}</p>
    <div id="trLabRessApercu" style="height:${c.sections || c.noeud ? 380 : 200}px;border:1px solid #eee;border-radius:12px;overflow:hidden;background:#fff"></div>
    ${(v.versions || []).length ? `<details style="margin-top:10px"><summary class="tr-admin-muted">Versions précédentes (${v.versions.length})</summary><ul style="font-size:12px">${v.versions.map(y => `<li>v${y.version} · ${trLabE(y.nom)} · ${trLabD(y.cree_le)}</li>`).join('')}</ul></details>` : ''}
    <details style="margin-top:6px"><summary class="tr-admin-muted">Contenu (JSON)</summary><pre style="font-size:11px;max-height:240px;overflow:auto;white-space:pre-wrap">${trLabE(JSON.stringify(c, null, 2))}</pre></details>
    <div class="trlab-barre" style="justify-content:flex-end;margin-top:10px"><button type="button" class="tr-admin-btn tr-admin-btn-light" onclick="trLabFermerModale()">Fermer</button></div>`);
  document.querySelector('#trLabModale > div').classList.add('trstu-modale-large');
  const zone = document.getElementById('trLabRessApercu');
  if (c.sections || c.noeud) { await trThemeChargerRendu(); const secs = (c.sections || [c.noeud]).map(n => n.type === 'section' ? n : {id: 'tmp', type: 'section', props: {}, styles: {d: {pt: '30px', pb: '30px'}}, children: [n]}); trLabMiniRendu(zone, {page: {sections: secs}}, 1280); zone.style.overflow = 'auto'; }
  else if (c.url) zone.innerHTML = /\.(mp4|webm)/i.test(c.url) ? `<video src="${trLabE(c.url)}" controls style="width:100%;height:100%"></video>` : `<img src="${trLabE(c.url)}" alt="" style="width:100%;height:100%;object-fit:contain">`;
  else if (c.tokens) zone.innerHTML = `<div style="padding:16px">${Object.entries(c.tokens).map(([k, val]) => /^#/.test(val) ? `<span style="display:inline-block;margin:4px;text-align:center;font-size:11px"><span style="display:block;width:64px;height:44px;border-radius:8px;background:${trLabE(val)};border:1px solid #ddd"></span>${trLabE(k)}</span>` : `<div style="font-family:'${trLabE(val)}';font-size:22px">${trLabE(k)} : ${trLabE(val)}</div>`).join('')}</div>`;
  else if (c.anim) { const e = (c.anim.entree || {}).type || 'fondu'; zone.innerHTML = `<div style="height:100%;display:flex;align-items:center;justify-content:center"><style>${TRB ? '' : ''}</style><div id="trLabAnimDemo" style="width:120px;height:80px;border-radius:14px;background:#c9962f"></div></div>`; await trThemeChargerRendu(); const st = document.createElement('style'); st.textContent = TRB.keyframes; zone.appendChild(st); document.getElementById('trLabAnimDemo').style.animation = `trb-${e} ${(c.anim.entree || {}).duree || 900}ms ease-out infinite alternate`; }
}
function trLabRessVersStudio(id) {
  if (!trLab.studio.themeId) { trAdminSetNotice('Ouvrez d’abord un thème dans le Studio, puis insérez depuis le panneau « Bibliothèque » de l’éditeur (ou ci-dessous).', true); trLabPage('studio'); return; }
  trLab.sous.studio = 'editeur'; trLab.page = 'studio';
  void trLabCharger(trAdminLoadToken).then(async () => { const noeuds = await trStuNoeudsRessource(id); if (noeuds.length) trStuModifier(() => { noeuds.forEach(n => trStuInserer(n, null)); trStu.sel = noeuds[0].id; }); });
}
function trLabRessModifier(id) {
  const x = id ? (trLab.cache.ressources || []).find(r => r.id === id) : {bibliotheque: trLab.ress.biblio === 'perso' ? 'composant' : trLab.ress.biblio, nom: '', categorie: '', description: '', contenu: trLabRessModeleContenu(trLab.ress.biblio), etiquettes: [], origine: 'admin'};
  if (!x) return;
  const sys = x.origine === 'systeme';
  trLabModale(`<h3 style="margin:0 0 10px">${id ? (sys ? 'Détails' : 'Modifier') : 'Nouvel élément'}</h3>
    ${sys ? '<div class="tr-admin-callout" style="font-size:12px;margin-bottom:8px">Élément fourni par TerangaResto : seuls le nom, la catégorie, la description et les étiquettes se modifient. Dupliquez-le pour changer son contenu.</div>' : ''}
    <div class="trlab-champs"><div class="trlab-champ"><label for="trLabRNom">Nom</label><input class="tr-admin-input" id="trLabRNom" maxlength="80" value="${trLabE(x.nom)}"></div>
      <div class="trlab-champ"><label for="trLabRCat">Catégorie</label><input class="tr-admin-input" id="trLabRCat" maxlength="40" value="${trLabE(x.categorie || '')}"></div></div>
    <div class="trlab-champ" style="margin-top:8px"><label for="trLabRDesc">Description</label><textarea class="tr-admin-textarea" id="trLabRDesc" rows="2" maxlength="1000">${trLabE(x.description || '')}</textarea></div>
    <div class="trlab-champ" style="margin-top:8px"><label for="trLabREt">Étiquettes (séparées par des virgules)</label><input class="tr-admin-input" id="trLabREt" value="${trLabE((x.etiquettes || []).join(', '))}"></div>
    <div class="trlab-champ" style="margin-top:8px"><label for="trLabRContenu">Contenu (JSON)</label><textarea class="trstu-code" id="trLabRContenu" style="min-height:220px" spellcheck="false" ${sys ? 'readonly' : ''}>${trLabE(JSON.stringify(x.contenu || {}, null, 2))}</textarea>
      <div class="tr-admin-muted" style="font-size:11px">Palette : {"tokens":{"primary":"#…","secondary":"#…",…}} · Typographie : {"tokens":{"fontHeading":"…","fontBody":"…"}} · Animation : {"anim":{"entree":{"type":"fondu","duree":800}}} · Style : {"styles":{"d":{…},"m":{…}}}. Vérifié par le serveur.</div></div>
    <div class="trlab-barre" style="justify-content:flex-end;margin-top:10px"><button type="button" class="tr-admin-btn tr-admin-btn-light" onclick="trLabFermerModale()">Annuler</button><button type="button" class="tr-admin-btn tr-admin-btn-gold" onclick="trLabRessEnregistrer(${id ? `'${id}'` : 'null'},'${trLabE(x.bibliotheque)}',${sys})">Enregistrer</button></div>`);
}
function trLabRessModeleContenu(b) {
  return {palette: {tokens: {primary: '#C1440E', secondary: '#E9B949', dark: '#2B1D14', lightBg: '#FBF6EE', cardBg: '#FFFFFF', textMain: '#2B1D14', textMuted: '#7A6A5C', border: '#EADFCF'}},
    typographie: {tokens: {fontHeading: 'Playfair Display', fontBody: 'Manrope'}}, animation: {anim: {entree: {type: 'glisser_haut', duree: 800, distance: 40}}},
    style: {styles: {d: {pt: '24px', pb: '24px', rayon: '16px', ombre: 'm', fond: '#ffffff'}, t: {}, m: {pt: '16px', pb: '16px'}}}}[b] || {};
}
async function trLabRessEnregistrer(id, biblio, sys) {
  const v = {nom: document.getElementById('trLabRNom').value.trim(), categorie: document.getElementById('trLabRCat').value.trim(), description: document.getElementById('trLabRDesc').value.trim(),
    etiquettes: document.getElementById('trLabREt').value.split(',').map(x => x.trim()).filter(Boolean)};
  if (!v.nom) { trAdminSetNotice('Indiquez un nom.', true); return; }
  if (!sys) { try { v.contenu = JSON.parse(document.getElementById('trLabRContenu').value); } catch (e) { trAdminSetNotice('Contenu JSON invalide : ' + e.message, true); return; } }
  if (!id) v.bibliotheque = biblio;
  try { await trLabAction('tr_admin_theme_ressource_enregistrer', {p_id: id, p_valeurs: v}, 'Enregistré dans la bibliothèque.'); trLabFermerModale(); trLabRecharger(); } catch (e) {}
}

/* --- bibliothèque Produits : données réelles, lecture seule, isolées par restaurant --- */
async function trLabProduits() {
  const p = trLab.produits;
  if (!p.resto) {
    const l = await trLabRpc('tr_admin_theme_restaurants_apercu', {p_recherche: p.qResto || null});
    return trAdminPanel('Produits des restaurants', `<p class="tr-admin-muted" style="font-size:12.5px">Les thèmes ne contiennent jamais de produits : leurs éléments « Menu et produits » lisent en direct les produits du restaurant qui affiche le thème. Choisissez un restaurant pour consulter ses produits réels (lecture seule) et les utiliser comme données d’aperçu dans le Studio.</p>
      <div class="trlab-barre"><input class="tr-admin-input" type="search" placeholder="Rechercher un restaurant" value="${trLabE(p.qResto || '')}" style="flex:1" onkeydown="if(event.key==='Enter'){trLab.produits.qResto=this.value;trLabRecharger()}"></div>
      ${(l || []).length ? `<div class="tr-admin-table-wrap"><table class="trlab-table"><thead><tr><th>Restaurant</th><th>Identifiant</th><th>Produits</th><th>Catégories</th><th>Site</th><th></th></tr></thead><tbody>${l.map(r => `<tr><td data-l="Restaurant"><strong>${trLabE(r.nom)}</strong></td><td data-l="Identifiant"><code style="font-size:11px">${trLabE(r.slug)}</code></td><td data-l="Produits">${r.produits}</td><td data-l="Catégories">${r.categories}</td><td data-l="Site">${r.publie ? trLabChip('Publié', 'good') : trLabChip('Non publié', '')}</td><td data-l=""><button type="button" class="tr-admin-btn tr-admin-btn-light" onclick="trLab.produits.resto='${r.id}';trLab.produits.slug='${trLabE(r.slug)}';trLabRecharger()">Voir les produits</button></td></tr>`).join('')}</tbody></table></div>` : '<div class="tr-admin-empty">Aucun restaurant trouvé.</div>'}`);
  }
  const d = await trLabRpc('tr_admin_theme_produits', {p_restaurant: p.resto, p_recherche: p.q || null, p_categorie: p.categorie || null});
  const cats = d.categories || [], prods = d.produits || [], libCat = k => (cats.find(c => c.cle === k) || {}).libelle || k;
  return trAdminPanel(`Produits — ${trLabE((d.restaurant || {}).nom || '')}`, `<div class="trlab-barre"><button type="button" class="tr-admin-btn tr-admin-btn-light" onclick="trLab.produits.resto=null;trLabRecharger()">Changer de restaurant</button>
      <input class="tr-admin-input" type="search" placeholder="Rechercher un produit" value="${trLabE(p.q)}" style="flex:1" onkeydown="if(event.key==='Enter'){trLab.produits.q=this.value;trLabRecharger()}">
      <select class="tr-admin-select" onchange="trLab.produits.categorie=this.value;trLabRecharger()"><option value="">Toutes catégories (${cats.length})</option>${cats.map(c => `<option value="${trLabE(c.cle)}" ${c.cle === p.categorie ? 'selected' : ''}>${trLabE(c.libelle)} (${c.produits})</option>`).join('')}</select>
      <button type="button" class="tr-admin-btn tr-admin-btn-gold" onclick="trLab.apercu.source='restaurant';trLab.apercu.slug='${trLabE(p.slug || '')}';trAdminSetNotice('Le Studio affichera désormais les produits réels de ce restaurant.',false)">Utiliser comme données d’aperçu</button></div>
    ${prods.length ? `<div class="trlab-ress-grille">${prods.map(x => `<article class="trlab-ress">${x.photo ? `<img class="trlab-ress-img" src="${trLabE(x.photo)}" alt="" loading="lazy">` : '<div class="trlab-ress-img" style="display:flex;align-items:center;justify-content:center;color:#bbb;font-size:26px;background:#f4f4f4"><i class="fa-solid fa-utensils"></i></div>'}
      <div class="corps"><strong>${trLabE(x.nom)}</strong><small>${trLabE(libCat(x.categorie))} · ${trLabPrix(x.prix)}${(x.variantes || []).length ? ' · ' + x.variantes.length + ' variante(s)' : ''}</small>
      <div style="margin-top:4px">${x.actif ? '' : trLabChip('Inactif', '')} ${x.disponible === false ? trLabChip('Rupture', 'warn') : ''}</div>${x.description ? `<p>${trLabE(String(x.description).slice(0, 120))}</p>` : ''}</div></article>`).join('')}</div>` : '<div class="tr-admin-empty">Aucun produit ne correspond.</div>'}`,
    'Lecture seule : ces produits ne sont ni copiés ni modifiés. Chaque restaurant ne voit jamais que ses propres produits. « Populaires » dans les thèmes = meilleures ventes calculées sur les commandes réelles du restaurant.');
}

/* --- Aperçu commercial (présentation de la fiche boutique) --- */
function trLabPresentation(f) {
  const p = trLab.pres && trLab.pres.theme === f.id ? trLab.pres : (trLab.pres = {theme: f.id, appareil: 'ordinateur', valeurs: JSON.parse(JSON.stringify(f.presentation || {})), modifie: false});
  const ap = p.appareil, v = p.valeurs[ap] = p.valeurs[ap] || {};
  const herite = ap === 'telephone' ? (p.valeurs.ordinateur || {}) : {};
  const ch = (cle, lib, type, opts) => {
    const val = v[cle], ph = herite[cle] != null && herite[cle] !== '' ? String(herite[cle]) : '';
    const attrs = `data-pres="${cle}" ${type === 'nombre' ? 'data-num="1"' : ''}`;
    if (type === 'choix') return `<div class="trlab-champ"><label>${lib}</label><select class="tr-admin-select" ${attrs}><option value="">${ap === 'telephone' ? 'Comme sur ordinateur' : 'Par défaut'}</option>${opts.map(([o, l]) => `<option value="${o}" ${String(val) === String(o) ? 'selected' : ''}>${l}</option>`).join('')}</select></div>`;
    if (type === 'couleur') return `<div class="trlab-champ"><label>${lib}</label><div class="trlab-couleur"><input type="color" value="${/^#[0-9a-f]{6}$/i.test(val || '') ? val : '#ffffff'}" oninput="this.nextElementSibling.value=this.value;this.nextElementSibling.dispatchEvent(new Event('input',{bubbles:true}))"><input class="tr-admin-input" ${attrs} value="${trLabE(val || '')}" placeholder="${trLabE(ph || 'par défaut')}"></div></div>`;
    if (type === 'zone') return `<div class="trlab-champ" style="grid-column:1/-1"><label>${lib}</label><textarea class="tr-admin-textarea" rows="3" maxlength="600" ${attrs} placeholder="${trLabE(ph)}">${trLabE(val || '')}</textarea></div>`;
    if (type === 'image') return `<div class="trlab-champ" style="grid-column:1/-1"><label>${lib}</label><div class="trlab-barre" style="margin:0"><input class="tr-admin-input" style="flex:1" ${attrs} value="${trLabE(val || '')}" placeholder="${trLabE(ph || 'https://… (vide = couverture du thème)')}"><button type="button" class="tr-admin-btn tr-admin-btn-light" onclick="trStuMediatheque(null,u=>trLabPresFixer('${cle}',u))">Médiathèque</button><button type="button" class="tr-admin-btn tr-admin-btn-light" onclick="trStuImporterMedia(null,u=>trLabPresFixer('${cle}',u))">Importer</button></div></div>`;
    return `<div class="trlab-champ"><label>${lib}</label><input class="tr-admin-input" ${type === 'nombre' ? 'type="number"' : ''} ${attrs} value="${trLabE(val == null ? '' : val)}" placeholder="${trLabE(ph)}" ${opts && opts.min != null ? `min="${opts.min}" max="${opts.max}" step="${opts.pas || 1}"` : ''}></div>`;
  };
  const imgs = Array.isArray(v.images) ? v.images : [];
  return `<div class="trlab-pres">
    <div class="trlab-panneau" id="trLabPresForm" style="max-height:none">
      <div class="trstu-appareil">${[['ordinateur', 'Ordinateur'], ['telephone', 'Téléphone']].map(([k, l]) => `<button type="button" class="${ap === k ? 'actif' : ''}" onclick="trLab.pres.appareil='${k}';trLabRecharger()">${l}</button>`).join('')}</div>
      ${ap === 'telephone' ? '<p class="tr-admin-muted" style="font-size:11.5px;margin:0 0 8px">Un champ vide reprend la valeur « ordinateur ».</p>' : ''}
      <div class="trlab-groupe"><h4>Disposition</h4><div class="trlab-champs">${ch('disposition', 'Mise en page', 'choix', Object.entries(TR_THEME_DISPOSITIONS))}${ch('hauteur', 'Hauteur (px)', 'nombre', {min: 160, max: 720, pas: 10})}${ch('alignement', 'Alignement du texte', 'choix', [['left', 'Gauche'], ['center', 'Centré'], ['right', 'Droite']])}${ch('fond', 'Couleur de fond', 'couleur')}</div></div>
      <div class="trlab-groupe"><h4>Image principale</h4><div class="trlab-champs">${ch('image', 'Image', 'image')}${ch('image_x', 'Cadrage horizontal (%)', 'nombre', {min: 0, max: 100})}${ch('image_y', 'Cadrage vertical (%)', 'nombre', {min: 0, max: 100})}${ch('voile', 'Assombrissement (0–0,9)', 'nombre', {min: 0, max: 0.9, pas: 0.05})}</div></div>
      <div class="trlab-groupe"><h4>Textes</h4><div class="trlab-champs">${ch('titre', 'Titre (vide = nom du thème)', 'texte')}${ch('sous_titre', 'Sous-titre', 'texte')}${ch('texte', 'Texte (vide = description)', 'zone')}${ch('taille_titre', 'Taille du titre (px)', 'nombre', {min: 16, max: 64})}${ch('police', 'Police', 'choix', TR_THEME_POLICES.map(x => [x, x]))}${ch('couleur_titre', 'Couleur du titre', 'couleur')}${ch('couleur_texte', 'Couleur du texte', 'couleur')}${ch('afficher_etiquettes', 'Étiquettes', 'choix', [['true', 'Affichées'], ['false', 'Masquées']])}</div></div>
      <div class="trlab-groupe"><h4>Bouton</h4><div class="trlab-champs">${ch('bouton_texte', 'Texte du bouton', 'texte')}${ch('bouton_forme', 'Forme', 'choix', [['pilule', 'Pilule'], ['arrondi', 'Arrondi'], ['carre', 'Carré']])}${ch('bouton_couleur', 'Couleur', 'couleur')}${ch('bouton_texte_couleur', 'Couleur du texte', 'couleur')}</div></div>
      <div class="trlab-groupe"><h4>Images secondaires (ordre d’affichage)</h4>${imgs.map((u, i) => `<div class="trlab-barre" style="margin-bottom:4px"><img src="${trLabE(u)}" alt="" style="width:54px;height:40px;object-fit:cover;border-radius:6px"><code style="flex:1;font-size:10.5px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${trLabE(u)}</code><button type="button" class="trlab-icone" ${i === 0 ? 'disabled' : ''} onclick="trLabPresImages(${i},-1)">↑</button><button type="button" class="trlab-icone" ${i === imgs.length - 1 ? 'disabled' : ''} onclick="trLabPresImages(${i},1)">↓</button><button type="button" class="trlab-icone" onclick="trLabPresImages(${i},0)">✕</button></div>`).join('') || '<p class="tr-admin-muted" style="font-size:11.5px">Aucune (utilisées par « Plusieurs captures »).</p>'}
        <button type="button" class="tr-admin-btn tr-admin-btn-light" onclick="trStuMediatheque(null,u=>trLabPresImages(-1,u))">Ajouter une image</button></div>
      <div class="trlab-barre" style="margin-top:10px"><button type="button" class="tr-admin-btn tr-admin-btn-gold" onclick="trLabPresEnregistrer()">Enregistrer la présentation</button><span class="tr-admin-muted" id="trLabPresEtat" style="font-size:11.5px">${p.modifie ? 'Non enregistrée.' : 'À jour.'}</span></div></div>
    <div><div class="trlab-barre" style="justify-content:space-between"><strong style="font-size:13px">Résultat en direct — ${ap === 'telephone' ? 'téléphone' : 'ordinateur'}</strong><span class="tr-admin-muted" style="font-size:11px">Fiche de la boutique (distincte du site réel)</span></div>
      <div id="trLabPresApercu" style="background:#ece8e1;border-radius:14px;padding:16px;display:flex;justify-content:center"></div>
      <p class="tr-admin-muted" style="font-size:11.5px;margin-top:8px">Cette présentation est celle que verront les gestionnaires dans la boutique (quand elle sera ouverte). Le site produit par le thème se règle dans l’éditeur visuel.</p></div></div>`;
}
function trLabPresApres() {
  const f = document.getElementById('trLabPresForm'); if (!f) return;
  const maj = ev => { const t = ev.target; if (!t.dataset || !t.dataset.pres) return; const v = trLab.pres.valeurs[trLab.pres.appareil];
    let val = t.value; if (t.dataset.num) val = val === '' ? '' : Number(val); if (t.dataset.pres === 'afficher_etiquettes') val = val === '' ? '' : val === 'true';
    if (val === '' || val == null) delete v[t.dataset.pres]; else v[t.dataset.pres] = val; trLabPresModifie(); };
  f.addEventListener('input', maj); f.addEventListener('change', maj);
  trLabPresDessiner();
}
function trLabPresModifie() { trLab.pres.modifie = true; const e = document.getElementById('trLabPresEtat'); if (e) e.textContent = 'Non enregistrée.'; trLabPresDessiner(); }
function trLabPresDessiner() {
  const z = document.getElementById('trLabPresApercu'); if (!z || !trLab.studio.fiche) return;
  const f = Object.assign({}, trLab.studio.fiche, {presentation: trLab.pres.valeurs}), c = f.commerce || {};
  const prix = c.type_acces === 'gratuit' ? 'Gratuit' : c.type_acces === 'abonnement' ? 'Inclus dans la formule' : trLabPrix(c.prix_effectif);
  z.innerHTML = `<div style="width:${trLab.pres.appareil === 'telephone' ? 360 : 760}px;max-width:100%">${trThemeCarteApercu(f, trLab.pres.appareil, {prix})}</div>`;
}
function trLabPresFixer(cle, u) { trLab.pres.valeurs[trLab.pres.appareil][cle] = u; trLab.pres.modifie = true; trLabRecharger(); }
function trLabPresImages(i, x) {
  const v = trLab.pres.valeurs[trLab.pres.appareil], l = v.images = Array.isArray(v.images) ? v.images : [];
  if (i < 0) l.push(x); else if (x === 0) l.splice(i, 1); else { const j = i + x; [l[i], l[j]] = [l[j], l[i]]; }
  trLab.pres.modifie = true; trLabRecharger();
}
async function trLabPresEnregistrer() {
  try { const f = await trLabAction('tr_admin_theme_presentation', {p_theme: trLab.studio.themeId, p_presentation: trLab.pres.valeurs}, 'Présentation enregistrée et journalisée.'); trLab.studio.fiche.presentation = f.presentation; trLab.pres.modifie = false; const e = document.getElementById('trLabPresEtat'); if (e) e.textContent = 'À jour.'; } catch (e) {}
}

/* --- Classement : affichage de la boutique (réglages réellement appliqués à la boutique des gestionnaires) --- */
async function trLabVitrine() {
  const [r, l] = await Promise.all([trLabRpc('tr_admin_theme_reglages', {p_valeurs: null}), trLabRpc('tr_admin_theme_liste', {p_filtre: 'publies', p_tri: 'vitrine', p_taille: 100})]);
  if (!trLab.vit || trLab.vit.recharger) trLab.vit = {v: trThemeVitrineFusion(r.vitrine), appareil: 'd', modifie: false};
  trLab.vit.themes = l.lignes || [];
  const v = trLab.vit.v, dev = trLab.vit.appareil;
  const n = (chemin, lib, min, max, pas) => `<div class="trlab-champ"><label>${lib}</label><input class="tr-admin-input" type="number" data-vit="${chemin}" data-num="1" value="${trLabE(chemin.split('.').reduce((o, k) => o && o[k], v) ?? '')}" min="${min}" max="${max}" step="${pas || 1}"></div>`;
  const t = (chemin, lib) => `<div class="trlab-champ"><label>${lib}</label><input class="tr-admin-input" data-vit="${chemin}" maxlength="40" value="${trLabE(chemin.split('.').reduce((o, k) => o && o[k], v) ?? '')}"></div>`;
  const c = (chemin, lib) => { const val = chemin.split('.').reduce((o, k) => o && o[k], v); return `<div class="trlab-champ"><label>${lib}</label><div class="trlab-couleur"><input type="color" data-vit="${chemin}" value="${/^#[0-9a-f]{6}$/i.test(val || '') ? val : '#000000'}"></div></div>`; };
  const s = (chemin, lib, opts) => { const val = chemin.split('.').reduce((o, k) => o && o[k], v); return `<div class="trlab-champ"><label>${lib}</label><select class="tr-admin-select" data-vit="${chemin}">${opts.map(([o, x]) => `<option value="${o}" ${String(val) === String(o) ? 'selected' : ''}>${x}</option>`).join('')}</select></div>`; };
  const b = (chemin, lib) => { const val = chemin.split('.').reduce((o, k) => o && o[k], v); return `<label style="display:flex;gap:6px;align-items:center;font-size:12.5px;margin:4px 0"><input type="checkbox" data-vit="${chemin}" ${val ? 'checked' : ''}> ${lib}</label>`; };
  const libOrdre = {image: 'Image', etiquettes: 'Étiquettes', nom: 'Nom', description: 'Description', prix: 'Prix', boutons: 'Boutons'};
  return `<div class="trlab-pres">
    <div class="trlab-panneau" id="trLabVitForm" style="max-height:none">
      <div class="trstu-appareil">${[['d', 'Ordinateur'], ['t', 'Tablette'], ['m', 'Téléphone']].map(([k, l]) => `<button type="button" class="${dev === k ? 'actif' : ''}" onclick="trLab.vit.appareil='${k}';trLabRecharger()">${l}</button>`).join('')}</div>
      <div class="trlab-groupe"><h4>Grille (${{d: 'ordinateur', t: 'tablette', m: 'téléphone'}[dev]})</h4><div class="trlab-champs">${n('colonnes.' + dev, 'Colonnes', 1, 6)}${n('espace.' + dev, 'Espacement (px)', 0, 48)}${n('carte.hauteurImage.' + dev, 'Hauteur des images (px, 0 = format)', 0, 600, 10)}${n('voirPlus.initial.' + dev, 'Thèmes affichés au départ', 1, 60)}</div></div>
      <div class="trlab-groupe"><h4>Cartes</h4><div class="trlab-champs">${s('carte.ratio', 'Format des images', [['4/3', '4/3'], ['16/10', '16/10'], ['1/1', 'Carré'], ['3/4', 'Portrait']])}${n('carte.rayon', 'Arrondi (px)', 0, 32)}${s('carte.ombre', 'Ombre', [['aucune', 'Aucune'], ['s', 'Légère'], ['m', 'Marquée']])}${s('carte.alignement', 'Alignement', [['left', 'Gauche'], ['center', 'Centré']])}</div>
        ${b('carte.afficher.description', 'Afficher la description')}${b('carte.afficher.prix', 'Afficher le prix')}${b('carte.afficher.etiquettes', 'Afficher les étiquettes')}
        <div style="margin-top:8px"><strong style="font-size:12px">Ordre des éléments de la carte</strong><ul id="trLabVitOrdre" class="trlab-liste-ordre" style="list-style:none;padding:0;margin:6px 0 0">${v.carte.ordre.map(k => `<li draggable="true" data-k="${k}" style="padding:6px 8px"><span aria-hidden="true">⠿</span> ${libOrdre[k]}</li>`).join('')}</ul></div></div>
      <div class="trlab-groupe"><h4>Bouton principal</h4>${b('bouton.visible', 'Visible')}<div class="trlab-champs">${t('bouton.texte', 'Texte')}${s('bouton.action', 'Comportement', [['fiche', 'Ouvrir la fiche'], ['apercu', 'Prévisualiser sur mon site']])}${c('bouton.couleur', 'Couleur')}${c('bouton.texteCouleur', 'Couleur du texte')}${s('bouton.forme', 'Forme', [['pilule', 'Pilule'], ['arrondi', 'Arrondi'], ['carre', 'Carré']])}${s('bouton.taille', 'Taille', [['p', 'Petit'], ['m', 'Moyen'], ['g', 'Grand']])}${s('bouton.position', 'Position', [['bas', 'En bas de la carte'], ['haut', 'En haut du texte']])}</div>${b('bouton.pleineLargeur', 'Pleine largeur')}</div>
      <div class="trlab-groupe"><h4>Bouton secondaire</h4>${b('bouton2.visible', 'Visible')}<div class="trlab-champs">${t('bouton2.texte', 'Texte')}${s('bouton2.style', 'Style', [['contour', 'Contour'], ['plein', 'Plein']])}</div></div>
      <div class="trlab-groupe"><h4>« Voir plus »</h4>${b('voirPlus.actif', 'Activer')}<div class="trlab-champs">${t('voirPlus.texte', 'Texte')}${s('voirPlus.style', 'Apparence', [['contour', 'Contour'], ['plein', 'Plein']])}${s('voirPlus.position', 'Position', [['gauche', 'Gauche'], ['centre', 'Centre'], ['droite', 'Droite']])}${n('voirPlus.parClic', 'Thèmes ajoutés par clic', 1, 60)}</div></div>
      <div class="trlab-groupe"><h4>Rubriques de la boutique</h4>${[['misEnAvant', 'Mis en avant'], ['nouveautes', 'Nouveautés'], ['populaires', 'Populaires (utilisations réelles)'], ['promotions', 'En promotion'], ['gratuits', 'Gratuits'], ['premium', 'Premium'], ['collections', 'Collections']].map(([k, l]) => b('sections.' + k, l)).join('')}${b('filtres', 'Filtres et recherche au-dessus de la grille')}</div>
      <div class="trlab-barre" style="margin-top:10px"><button type="button" class="tr-admin-btn tr-admin-btn-gold" onclick="trLabVitEnregistrer()">Enregistrer l’affichage</button><button type="button" class="tr-admin-btn tr-admin-btn-light" onclick="trLab.vit.v=trThemeVitrineFusion({});trLab.vit.modifie=true;trLabRecharger()">Valeurs par défaut</button><span class="tr-admin-muted" id="trLabVitEtat" style="font-size:11.5px">${trLab.vit.modifie ? 'Non enregistré.' : 'À jour.'}</span></div></div>
    <div><div class="trlab-barre" style="justify-content:space-between"><strong style="font-size:13px">Aperçu de la boutique — ${{d: 'ordinateur', t: 'tablette', m: 'téléphone'}[dev]}</strong><span class="tr-admin-muted" style="font-size:11px">${trLab.vit.themes.length} thème(s) publié(s), dans l’ordre du classement</span></div>
      <div id="trLabVitApercu" style="background:#f4f1ec;border-radius:14px;padding:14px;margin:0 auto"></div>
      <p class="tr-admin-muted" style="font-size:11.5px;margin-top:8px">Mêmes réglages et même rendu que la boutique des gestionnaires (fermée tant que l’exposition aux restaurants l’est).</p></div></div>`;
}
function trLabVitrineApres() {
  const f = document.getElementById('trLabVitForm'); if (!f) return;
  const maj = ev => { const t = ev.target; if (!t.dataset || !t.dataset.vit) return; let val = t.type === 'checkbox' ? t.checked : t.value; if (t.dataset.num) val = Number(val) || 0;
    const p = t.dataset.vit.split('.'); let o = trLab.vit.v; for (let i = 0; i < p.length - 1; i++) { o[p[i]] = o[p[i]] || {}; o = o[p[i]]; } o[p[p.length - 1]] = val; trLabVitModifie(); };
  f.addEventListener('input', maj); f.addEventListener('change', maj);
  const ul = document.getElementById('trLabVitOrdre'); let el = null;
  ul.querySelectorAll('li').forEach(li => { li.addEventListener('dragstart', () => { el = li; li.style.opacity = '.4'; }); li.addEventListener('dragend', () => { li.style.opacity = ''; trLab.vit.v.carte.ordre = [...ul.querySelectorAll('li')].map(x => x.dataset.k); trLabVitModifie(); });
    li.addEventListener('dragover', e => { e.preventDefault(); if (!el || el === li) return; const r = li.getBoundingClientRect(); ul.insertBefore(el, e.clientY < r.top + r.height / 2 ? li : li.nextSibling); }); });
  trLabVitDessiner();
}
function trLabVitModifie() { trLab.vit.modifie = true; const e = document.getElementById('trLabVitEtat'); if (e) e.textContent = 'Non enregistré.'; trLabVitDessiner(); }
function trLabVitDessiner() {
  const z = document.getElementById('trLabVitApercu'); if (!z) return;
  z.style.maxWidth = {d: '100%', t: '820px', m: '390px'}[trLab.vit.appareil];
  const prix = t => { const c = t.commerce || {}; return c.type_acces === 'gratuit' ? 'Gratuit' : c.type_acces === 'abonnement' ? 'Inclus' : trLabPrix(c.prix_effectif); };
  z.innerHTML = trThemeGrilleBoutique(trLab.vit.themes.map(t => Object.assign({}, t, {mis_en_avant: (t.commerce || {}).mis_en_avant, nouveaute: (t.commerce || {}).nouveaute})), trLab.vit.v, trLab.vit.appareil, {prix, vide: 'Aucun thème publié : l’aperçu se remplira avec les thèmes publiés.'});
}
async function trLabVitEnregistrer() {
  try { await trLabAction('tr_admin_theme_reglages', {p_valeurs: {vitrine: trLab.vit.v}}, 'Affichage de la boutique enregistré et journalisé.'); trLab.vit.modifie = false; const e = document.getElementById('trLabVitEtat'); if (e) e.textContent = 'À jour.'; } catch (e) {}
}
