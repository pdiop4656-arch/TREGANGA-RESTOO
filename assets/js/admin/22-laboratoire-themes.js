/* TerangaResto — LABORATOIRE DE THÈMES (administration privée uniquement).
   Module indépendant chargé avec le niveau « admin ». Toutes les lectures et écritures passent par les
   fonctions de la base tr_admin_theme_* (et tr_theme_apercu), qui refusent tout compte qui n'est pas
   administrateur de la plateforme et journalisent chaque action importante. Masquer ce menu n'est pas la
   protection : la base l'est. Migration : supabase/migrations-preparees/20261214_laboratoire_themes*.sql
   Aucun code n'est exécuté depuis un thème : définition JSON validée + CSS filtrée (voir commun/16). */
'use strict';

const TR_LAB_PAGES = [
  {id: 'vue', label: 'Vue d’ensemble'}, {id: 'bibliotheque', label: 'Bibliothèque'}, {id: 'studio', label: 'Création / Studio'},
  {id: 'apercu', label: 'Prévisualisation et tests'}, {id: 'boutique', label: 'Boutique et présentation'}, {id: 'etiquettes', label: 'Étiquettes'},
  {id: 'tarifs', label: 'Tarification et accès'}, {id: 'publications', label: 'Publications'}, {id: 'restaurants', label: 'Restaurants et utilisations'},
  {id: 'options', label: 'Options avancées'}
];
const TR_LAB_BIBLIO = {
  tous: ['Tous les thèmes', 'Tous les thèmes, quel que soit leur état.'],
  publics: ['Thèmes publics', 'Publiés, mis à disposition et visibles dans la boutique des gestionnaires.'],
  test: ['Thèmes en test', 'Versions figées en test : visibles uniquement par l’administration.'],
  commences: ['Thèmes commencés', 'Brouillons en préparation, jamais visibles des restaurants.'],
  attente: ['Thèmes en attente', 'Testés, en attente de validation avant publication.'],
  publies: ['Publiés (interne)', 'Version officielle validée ; la mise à disposition est une action séparée.'],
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
const TR_LAB_STATUTS = {brouillon: ['Brouillon', ''], test: ['En test', 'blue'], attente: ['En attente de validation', 'warn'], publie: ['Publié', 'good'], archive: ['Archivé', ''], suspendu: ['Suspendu', 'bad']};
const TR_LAB_FORMULES = {free: 'Gratuit', starter: 'Starter', pro: 'Premium'};
const TR_LAB_ACCES = {gratuit: 'Gratuit', payant: 'Payant', abonnement: 'Inclus dans une formule'};
const TR_LAB_SECTIONS_ID = ['hero', 'galerie', 'categories', 'menu', 'meilleures_ventes', 'infos', 'avis'];
const trLab = {page: 'vue', token: 0, cache: {},
  biblio: {filtre: 'tous', q: '', tri: 'maj', page: 1, categorie: '', etiquette: '', vue: 'tableau'},
  studio: {themeId: null, fiche: null, def: null, css: '', empreinte: null, mode: 'visuel', modifie: false, comparer: null},
  apercu: {themeId: null, version: null, appareil: 'telephone', largeur: 390, source: 'demo', slug: '', restoId: ''},
  resto: {q: '', theme: '', page: 1, detail: null, selection: new Set()}, achats: {statut: 'en_attente'}, journal: {page: 1}};

function trLabE(v) { return trAdminEscape(v == null ? '' : v); }
function trLabChip(t, ton) { return `<span class="tr-admin-chip ${ton || ''}">${trLabE(t)}</span>`; }
function trLabStatut(s) { const x = TR_LAB_STATUTS[s] || [s, '']; return trLabChip(x[0], x[1]); }
function trLabPrix(n) { return (Number(n) || 0).toLocaleString('fr-FR').replace(/ | /g, ' ') + ' FCFA'; }
function trLabD(v) { return v ? trAdminDate(v) : '—'; }
function trLabPage(p) { trLab.page = TR_LAB_PAGES.some(x => x.id === p) ? p : 'vue'; void trLabCharger(trAdminLoadToken); }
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
  return `<nav class="trlab-nav" aria-label="Rubriques du Laboratoire de thèmes">${TR_LAB_PAGES.map(p =>
    `<button type="button" class="tr-admin-btn ${trLab.page === p.id ? 'tr-admin-btn-gold' : 'tr-admin-btn-light'}" aria-current="${trLab.page === p.id ? 'page' : 'false'}" onclick="trLabPage('${p.id}')">${trLabE(p.label)}</button>`).join('')}</nav>`;
}
async function trLabCharger(token) {
  trLabStyles();
  const el = document.getElementById('trAdminContent'); if (!el) return;
  const t = ++trLab.token;
  el.innerHTML = trLabNav() + '<div class="tr-admin-loading"><span class="tr-admin-spinner"></span><p>Chargement des données vérifiées par le serveur…</p></div>';
  let corps;
  try {
    corps = await ({vue: trLabVue, bibliotheque: trLabBibliotheque, studio: trLabStudio, apercu: trLabApercu, boutique: trLabBoutique, etiquettes: trLabEtiquettes,
      tarifs: trLabTarifs, publications: trLabPublications, restaurants: trLabRestaurants, options: trLabOptions}[trLab.page])();
  } catch (error) { corps = trLabErreur(error); }
  if (t !== trLab.token || (token && token !== trAdminLoadToken)) return;
  el.innerHTML = trLabNav() + corps;
  if (trLab.page === 'studio') trLabStudioApres();
  if (trLab.page === 'boutique') trLabOrdreActiver();
  if (trLab.page === 'options') trLabAfficherCategories();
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
  const d = await trLabRpc('tr_admin_theme_tableau'); const k = d.compteurs || {}, r = d.reglages || {};
  const carte = (filtre, titre, aide) => `<button type="button" class="trlab-carte" onclick="trLabOuvrirBiblio('${filtre}')"><strong>${Number(k[filtre] || 0)}</strong><span>${trLabE(titre)}</span><small>${trLabE(aide)}</small></button>`;
  const autre = (val, titre, aide, cible) => `<button type="button" class="trlab-carte" onclick="${cible}"><strong>${trLabE(val)}</strong><span>${trLabE(titre)}</span><small>${trLabE(aide)}</small></button>`;
  const pop = (d.par_theme || []).filter(t => t.restaurants || t.selections || t.previsualisations || t.achats)
    .sort((a, b) => (b.restaurants + b.selections) - (a.restaurants + a.selections) || b.previsualisations - a.previsualisations).slice(0, 8);
  return `${trLabBandeauPhase(r)}
    ${trAdminPanel('Thèmes', `<div class="trlab-cartes">
      ${carte('tous', 'Thèmes au total', 'Tous états confondus')}${carte('publics', 'Publics', 'Visibles des gestionnaires')}${carte('test', 'En test', 'Administration uniquement')}
      ${carte('commences', 'Commencés', 'Brouillons')}${carte('attente', 'En attente', 'À valider')}${carte('publies', 'Publiés', 'Version officielle')}
      ${carte('masques', 'Publiés masqués', 'Non visibles des nouveaux')}${carte('vente', 'En vente', 'Payants achetables')}${carte('gratuits', 'Gratuits', 'Accès gratuit')}
      ${carte('payants', 'Payants', 'Achat unique')}${carte('promotions', 'En promotion', 'Prix réduit actif')}${carte('premium', 'Réservés Premium', 'Formule Premium')}
      ${carte('archives', 'Archivés / suspendus', 'Retirés')}${carte('utilises', 'Utilisés', 'Par au moins un restaurant')}${carte('non_utilises', 'Non utilisés', 'Aucun restaurant')}</div>`, 'Chaque carte ouvre la liste réelle correspondante.')}
    ${trAdminPanel('Utilisation et ventes', `<div class="trlab-cartes">
      ${autre(d.restaurants_avec_theme, 'Restaurants avec un thème', 'Affectations enregistrées', "trLabPage('restaurants')")}
      ${autre(d.achats_confirmes, 'Achats confirmés', 'Paiement confirmé', "trLab.achats.statut='confirme';trLabPage('tarifs')")}
      ${autre(d.achats_en_attente, 'Achats en attente', 'À confirmer', "trLab.achats.statut='en_attente';trLabPage('tarifs')")}
      ${autre(trLabPrix(d.revenus_fcfa), 'Revenus confirmés', 'Somme des achats confirmés', "trLab.achats.statut='confirme';trLabPage('tarifs')")}
      ${autre(d.previsualisations, 'Prévisualisations', 'Administration et gestionnaires', "trLabOuvrirBiblio('tous','populaires')")}
      ${autre(d.consultations, 'Consultations de fiches', 'Gestionnaires', "trLabOuvrirBiblio('tous','populaires')")}
      ${autre(d.selections, 'Sélections', 'Thèmes appliqués par les restaurants', "trLabOuvrirBiblio('populaires','populaires')")}</div>`, 'Valeurs lues dans les tables ; aucune donnée n’est estimée.')}
    ${trAdminPanel('Thèmes les plus utilisés', pop.length ? `<div class="tr-admin-table-wrap"><table class="trlab-table"><thead><tr><th>Thème</th><th>Statut</th><th>Restaurants</th><th>Sélections</th><th>Prévisualisations</th><th>Achats</th></tr></thead><tbody>
      ${pop.map(t => `<tr><td data-l="Thème"><button type="button" class="tr-admin-inline-link" onclick="trLabOuvrirStudio('${t.id}')">${trLabE(t.nom)}</button></td><td data-l="Statut">${trLabStatut(t.statut)}</td><td data-l="Restaurants">${t.restaurants}</td><td data-l="Sélections">${t.selections}</td><td data-l="Prévisualisations">${t.previsualisations}</td><td data-l="Achats">${t.achats}</td></tr>`).join('')}</tbody></table></div>`
      : '<div class="tr-admin-empty">Aucune utilisation enregistrée pour l’instant : ce classement se remplira avec les prévisualisations, sélections et achats réels.</div>')}`;
}
function trLabBandeauPhase(r) {
  r = r || {};
  if (r.laboratoire_actif === false) return `<div class="tr-admin-callout" style="margin-bottom:12px;border-color:#c0392b"><strong>Laboratoire désactivé (interrupteur d’urgence).</strong> Lecture seule : aucune modification possible, aucun thème appliqué nulle part. Aucune donnée n’a été supprimée. <button type="button" class="tr-admin-inline-link" onclick="trLabPage('options')">Réactiver dans Options avancées</button></div>`;
  if (!r.exposition_restaurants) return `<div class="tr-admin-callout" style="margin-bottom:12px"><strong>Phase 1 — administration uniquement.</strong> Verrou serveur actif : la rubrique des gestionnaires, la boutique, l’achat, l’application aux sites publics et le thème par défaut sont fermés pour tous les restaurants et employés, quels que soient les réglages. Vous pouvez tout créer, tester, publier en interne et prévisualiser ici. L’ouverture aux restaurants nécessitera votre autorisation explicite.</div>`;
  return r.module_actif ? '' : `<div class="tr-admin-callout" style="margin-bottom:12px"><strong>Rubrique gestionnaire désactivée.</strong> Activez-la dans <button type="button" class="tr-admin-inline-link" onclick="trLabPage('options')">Options avancées</button> quand les thèmes sont prêts.</div>`;
}
function trLabOuvrirBiblio(filtre, tri) { Object.assign(trLab.biblio, {filtre: TR_LAB_BIBLIO[filtre] ? filtre : 'tous', page: 1, tri: tri || trLab.biblio.tri}); trLabPage('bibliotheque'); }

/* 2. BIBLIOTHÈQUE --------------------------------------------------------------------------------- */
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
function trLabOuvrirStudio(id) {
  if (trLab.studio.modifie && trLab.studio.themeId !== id && !confirm('Des modifications du brouillon ne sont pas enregistrées. Les abandonner ?')) return;
  Object.assign(trLab.studio, {themeId: id, fiche: null, def: null, css: '', empreinte: null, modifie: false, comparer: null, mode: 'visuel'});
  trLabPage('studio');
}
function trLabDefParDefaut() { return {tokens: {}, sections: TR_LAB_SECTIONS_ID.map(id => ({id}))}; }
async function trLabStudio() {
  const s = trLab.studio;
  if (!s.themeId) {
    const l = await trLabRpc('tr_admin_theme_liste', {p_filtre: 'tous', p_tri: 'maj', p_taille: 100});
    return trAdminPanel('Studio de création', `<p class="tr-admin-muted">Choisissez un thème à modifier ou créez-en un nouveau. Le nombre de thèmes n’est pas limité.</p>
      <div class="trlab-barre"><button type="button" class="tr-admin-btn tr-admin-btn-gold" onclick="trLabNouveauTheme()">Nouveau thème</button></div>
      ${(l.lignes || []).length ? `<div class="trlab-cartes">${l.lignes.map(t => `<button type="button" class="trlab-carte" onclick="trLabOuvrirStudio('${t.id}')">${trLabCouv(t)}<span>${trLabE(t.nom)}</span><small>${(TR_LAB_STATUTS[t.statut] || [t.statut])[0]}</small></button>`).join('')}</div>` : '<div class="tr-admin-empty">Aucun thème pour l’instant.</div>'}`);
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
  }
  if (!Array.isArray(s.def.sections) || !s.def.sections.length) s.def.sections = trLabDefParDefaut().sections;
  const v = f.version_publiee, vt = f.version_test, vb = f.version_brouillon;
  const entete = `<div class="trlab-barre" style="justify-content:space-between"><div><h2 style="margin:0;font-size:18px">${trLabE(f.nom)} ${trLabStatut(f.statut)}</h2>
      <p class="tr-admin-muted" style="margin:4px 0 0">Brouillon ${vb ? 'v' + vb.numero : '(nouvelle version au premier enregistrement)'} · test ${vt ? 'v' + vt.numero : '—'} · publiée ${v ? 'v' + v.numero : '—'} · ${f.restaurants} restaurant(s)</p></div>
    <div class="trlab-barre" style="margin:0"><button type="button" class="tr-admin-btn tr-admin-btn-light" onclick="trLab.studio.themeId=null;trLab.studio.def=null;trLabRecharger()">Changer de thème</button>
      <button type="button" class="tr-admin-btn tr-admin-btn-light" onclick="trLabDupliquer('${f.id}')">Dupliquer</button>
      <button type="button" class="tr-admin-btn tr-admin-btn-light" onclick="trLabOuvrirApercu('${f.id}')">Tests et validation</button>
      <button type="button" class="tr-admin-btn tr-admin-btn-gold" id="trLabBtnEnr" onclick="trLabEnregistrer()">Enregistrer le brouillon</button></div></div>
    <p class="tr-admin-muted" id="trLabEtatEnr" aria-live="polite" style="margin:0 0 10px">${s.modifie ? 'Modifications non enregistrées.' : 'Brouillon à jour.'} L’enregistrement ne publie rien : la version publiée${v ? ` (v${v.numero})` : ''} et les sites des restaurants ne changent pas.</p>`;
  const modes = `<div class="trlab-tabs"><button type="button" class="tr-admin-btn ${s.mode === 'visuel' ? 'tr-admin-btn-dark' : 'tr-admin-btn-light'}" onclick="trLabMode('visuel')">Mode visuel</button>
    <button type="button" class="tr-admin-btn ${s.mode === 'code' ? 'tr-admin-btn-dark' : 'tr-admin-btn-light'}" onclick="trLabMode('code')">Mode code avancé</button>
    <button type="button" class="tr-admin-btn ${s.mode === 'infos' ? 'tr-admin-btn-dark' : 'tr-admin-btn-light'}" onclick="trLabMode('infos')">Informations</button>
    <button type="button" class="tr-admin-btn ${s.mode === 'versions' ? 'tr-admin-btn-dark' : 'tr-admin-btn-light'}" onclick="trLabMode('versions')">Versions et historique</button></div>`;
  const panneau = s.mode === 'code' ? trLabPanneauCode() : s.mode === 'infos' ? trLabPanneauInfos(f, ref) : s.mode === 'versions' ? trLabPanneauVersions(f) : trLabPanneauVisuel();
  return entete + modes + `<div class="trlab-studio"><div class="trlab-panneau" id="trLabPanneau">${panneau}</div><div>${trLabCadreApercu('studio')}</div></div>`;
}
function trLabMode(m) {
  if (trLab.studio.mode === 'code' && m !== 'code' && !trLabLireCode()) return;
  trLab.studio.mode = m; trLabRecharger();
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
function trLabMarquer() { trLab.studio.modifie = true; const el = document.getElementById('trLabEtatEnr'); if (el) el.firstChild.textContent = 'Modifications non enregistrées. '; trLabEnvoyerApercuDirect(); }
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
  try { await trLabAction('tr_admin_theme_restaurer', {p_theme: trLab.studio.themeId, p_version: version, p_revision: revision}, 'Version restaurée dans le brouillon.'); Object.assign(trLab.studio, {def: null, modifie: false, comparer: null, mode: 'visuel'}); trLabRecharger(); } catch (e) {}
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
function trLabOuvrirApercu(themeId, version) { Object.assign(trLab.apercu, {themeId, version: version || null}); trLabPage('apercu'); }
async function trLabApercu() {
  const a = trLab.apercu;
  const l = await trLabRpc('tr_admin_theme_liste', {p_filtre: 'tous', p_tri: 'nom', p_taille: 100});
  const themes = l.lignes || [];
  if (!themes.length) return trAdminPanel('Prévisualisation et tests', '<div class="tr-admin-empty">Aucun thème à prévisualiser. Créez-en un dans le Studio.</div>');
  if (!a.themeId || !themes.some(t => t.id === a.themeId)) a.themeId = themes[0].id;
  const f = await trLabRpc('tr_admin_theme_lire', {p_theme: a.themeId});
  const versions = f.versions || [];
  const choix = `<div class="trlab-barre">
    <select class="tr-admin-select" aria-label="Thème" onchange="trLab.apercu.themeId=this.value;trLab.apercu.version=null;trLabRecharger()">${themes.map(t => `<option value="${t.id}" ${t.id === a.themeId ? 'selected' : ''}>${trLabE(t.nom)} — ${(TR_LAB_STATUTS[t.statut] || [t.statut])[0]}</option>`).join('')}</select>
    <select class="tr-admin-select" aria-label="Version" onchange="trLab.apercu.version=this.value?Number(this.value):null;trLabRecharger()"><option value="">Dernière version (brouillon s’il existe)</option>${versions.map(v => `<option value="${v.id}" ${v.id === a.version ? 'selected' : ''}>v${v.numero} — ${({brouillon: 'brouillon', test: 'test', publiee: 'publiée', remplacee: 'remplacée'})[v.etat]}</option>`).join('')}</select>
    <select class="tr-admin-select" aria-label="Données" onchange="trLab.apercu.source=this.value;trLabRecharger()"><option value="demo" ${a.source !== 'restaurant' ? 'selected' : ''}>Données de démonstration</option><option value="restaurant" ${a.source === 'restaurant' ? 'selected' : ''}>Données réelles d’un restaurant</option></select>
    ${a.source === 'restaurant' ? `<input class="tr-admin-input" placeholder="Rechercher un restaurant puis Entrée" aria-label="Restaurant" value="${trLabE(a.slug)}" onkeydown="if(event.key==='Enter')trLabChoisirResto(this.value)">` : ''}</div>
    ${a.source === 'restaurant' && !a.slug ? '<p class="tr-admin-muted">Recherchez un restaurant : son site public est affiché avec ce thème, sans rien modifier chez lui.</p>' : ''}`;
  const etapes = `<div class="trlab-barre">${trLabStatut(f.statut)}
    <button type="button" class="tr-admin-btn tr-admin-btn-light" ${f.version_brouillon ? '' : 'disabled title="Aucun brouillon"'} onclick="trLabTransition('${f.id}','envoyer_test')">1 → 2 · Envoyer le brouillon en test</button>
    <button type="button" class="tr-admin-btn tr-admin-btn-light" ${f.version_test && f.statut !== 'attente' ? '' : 'disabled'} onclick="trLabTransition('${f.id}','demander_validation')">Demander la validation</button>
    <button type="button" class="tr-admin-btn tr-admin-btn-gold" ${f.version_test ? '' : 'disabled title="Aucune version de test"'} onclick="trLabTransition('${f.id}','valider')">3 → 4 · Valider et publier en interne</button>
    ${['test', 'attente'].includes(f.statut) ? `<button type="button" class="tr-admin-btn tr-admin-btn-light" onclick="trLabTransition('${f.id}','renvoyer_brouillon')">Renvoyer en préparation</button>` : ''}
    <button type="button" class="tr-admin-btn tr-admin-btn-light" onclick="trLabOuvrirStudio('${f.id}')">Modifier dans le Studio</button></div>
    <p class="tr-admin-muted" style="font-size:11.5px">Publier en interne ne rend pas le thème visible : la mise à disposition dans la boutique est une action séparée (rubrique Publications).</p>`;
  return trAdminPanel('Prévisualisation et tests', choix + etapes + trLabCadreApercu('tests'), 'Les versions en test sont visibles uniquement par l’administration (si les tests privés sont actifs).');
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
  valider: 'Valider la version de test comme nouvelle version OFFICIELLE (publication interne) ?\n\nLes restaurants qui utilisent déjà ce thème gardent leur version actuelle. Le thème ne devient pas visible dans la boutique tant que vous ne le mettez pas à disposition.',
  renvoyer_brouillon: 'Renvoyer ce thème en préparation ?',
  rendre_disponible: 'Rendre ce thème disponible dans le catalogue des gestionnaires ? (Visible si « Visible dans la boutique » est actif et le module activé.)',
  retirer_catalogue: 'Retirer ce thème du catalogue ? Les restaurants qui l’utilisent ou l’ont acheté le conservent.',
  archiver: 'Archiver ce thème ? Il est retiré du catalogue ; les restaurants qui l’utilisent le conservent et les achats restent valables.',
  desarchiver: 'Sortir ce thème des archives ? Il reste hors du catalogue jusqu’à une nouvelle mise à disposition.',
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
  return trAdminPanel('Circuit de publication', `<ol class="tr-admin-muted" style="font-size:12.5px;margin:0 0 12px;padding-left:18px"><li>Brouillon (Studio)</li><li>Test : version figée visible de l’administration seulement</li><li>Validation</li><li>Publication interne : version officielle, non visible</li><li>Mise à disposition dans le catalogue : action séparée</li><li>Réglages séparés : visibilité boutique, achat, utilisation, formules, prix (Boutique et Tarification)</li></ol>
    <div class="tr-admin-table-wrap"><table class="trlab-table"><thead><tr><th>Thème</th><th>Statut</th><th>Versions</th><th>Catalogue</th><th>Restaurants</th><th>Étapes</th><th>Retraits</th></tr></thead><tbody>
    ${themes.map(t => { const c = t.commerce || {}; return `<tr><td data-l="Thème"><strong>${trLabE(t.nom)}</strong>${t.suspendu_motif ? `<div class="tr-admin-muted">Motif : ${trLabE(t.suspendu_motif)}</div>` : ''}</td><td data-l="Statut">${trLabStatut(t.statut)}</td>
      <td data-l="Versions">${t.version_publiee ? 'publiée v' + t.version_publiee.numero : '—'}${t.version_test ? ' · test v' + t.version_test.numero : ''}${t.version_brouillon ? ' · brouillon v' + t.version_brouillon.numero : ''}</td>
      <td data-l="Catalogue">${c.disponible_catalogue ? trLabChip('Disponible', 'good') : trLabChip('Non', '')}${c.masque_nouveaux ? ' ' + trLabChip('Masqué aux nouveaux', 'warn') : ''}${c.commercialisation_arretee ? ' ' + trLabChip('Vente arrêtée', 'warn') : ''}${c.utilisation_autorisee === false ? ' ' + trLabChip('Utilisation fermée', 'warn') : ''}</td>
      <td data-l="Restaurants">${t.restaurants}</td>
      <td data-l="Étapes"><span style="display:inline-flex;gap:4px;flex-wrap:wrap">${b(t.id, 'envoyer_test', 'Envoyer en test', '', !!t.version_brouillon && t.statut !== 'suspendu')}${b(t.id, 'valider', 'Valider / publier', '', !!t.version_test && t.statut !== 'suspendu')}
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
  const [r, l, j] = await Promise.all([trLabRpc('tr_admin_theme_reglages', {p_valeurs: null}), trLabRpc('tr_admin_theme_liste', {p_filtre: 'publics', p_tri: 'nom', p_taille: 100}), trLabRpc('tr_admin_theme_journal', {p_page: trLab.journal.page})]);
  const gratuits = (l.lignes || []).filter(t => (t.commerce || {}).type_acces === 'gratuit');
  const inter = (cle, titre, aide) => `<label style="display:flex;gap:10px;align-items:flex-start;padding:8px 0;border-bottom:1px solid rgba(0,0,0,.06)"><input type="checkbox" ${r[cle] ? 'checked' : ''} onchange="trLabReglage({${cle}:this.checked}, ${cle === 'module_actif'})" style="margin-top:3px"><span><strong style="font-size:13px">${trLabE(titre)}</strong><span class="tr-admin-muted" style="display:block;font-size:12px">${trLabE(aide)}</span></span></label>`;
  const cles = [['primary', 'Couleur principale'], ['secondary', 'Couleur secondaire'], ['fontHeading', 'Police des titres'], ['fontBody', 'Police du texte'], ['buttonShape', 'Forme des boutons'], ['heroVariant', 'Disposition de la bannière']];
  const pages = Math.max(1, Math.ceil((j.total || 0) / 30));
  return trLabBandeauPhase(r) + trAdminPanel('Interrupteur d’urgence du Laboratoire', `<label style="display:flex;gap:12px;align-items:center;font-size:15px;font-weight:700"><input type="checkbox" style="width:22px;height:22px" ${r.laboratoire_actif ? 'checked' : ''} onchange="trLabInterrupteur(this.checked)"> Laboratoire de thèmes actif</label>
      <p class="tr-admin-muted" style="margin:8px 0 0">Décocher fige immédiatement le Laboratoire : plus aucune modification, aucun thème appliqué nulle part (sites en apparence classique). Rien n’est supprimé ; recocher rétablit tout à l’identique. Action journalisée.</p>`)
    + trAdminPanel('Activer Thèmes et personnalisation', `<label style="display:flex;gap:12px;align-items:center;font-size:15px;font-weight:700"><input type="checkbox" style="width:22px;height:22px" ${r.module_actif ? 'checked' : ''} ${r.exposition_restaurants && r.laboratoire_actif ? '' : 'disabled'} onchange="trLabReglage({module_actif:this.checked}, true)"> Activer Thèmes et personnalisation (gestionnaires)</label>
      <p class="tr-admin-muted" style="margin:8px 0 0">${!r.exposition_restaurants ? 'Verrouillé par le serveur (phase « administration uniquement ») : ce réglage ne pourra être utilisé qu’après l’autorisation explicite du propriétaire.' : r.module_actif ? 'Activé : les gestionnaires autorisés voient la rubrique, juste avant « Paramètres ».' : 'Désactivé : la rubrique est masquée, bloquée par adresse et refusée par le serveur.'} Désactiver ne supprime aucun thème, achat, affectation ni historique.</p>`)
    + trAdminPanel('Réglages généraux', `${inter('boutique_active', 'Boutique visible', 'Les gestionnaires voient le catalogue des thèmes.')}${inter('achats_autorises', 'Achats autorisés', 'Les gestionnaires peuvent demander l’achat d’un thème payant.')}
      ${inter('utilisation_active', 'Application aux sites publics', 'Désactivé : tous les sites reviennent immédiatement à l’apparence classique et aucun nouveau thème ne peut être appliqué (rien n’est supprimé).')}
      ${inter('publication_active', 'Publication autorisée', 'Validation et mise à disposition de nouveaux thèmes.')}${inter('tests_prives_actifs', 'Tests privés', 'Prévisualisation des brouillons et versions de test par l’administration.')}
      ${inter('personnalisation_active', 'Personnalisation par les restaurants', 'Les gestionnaires peuvent ajuster les réglages autorisés ci-dessous.')}
      <div style="padding:10px 0"><strong style="font-size:13px">Réglages personnalisables</strong><div>${cles.map(([k, t]) => `<label style="display:inline-flex;gap:4px;align-items:center;margin:4px 12px 0 0;font-size:12.5px"><input type="checkbox" data-cle-perso="${k}" ${(r.personnalisation_cles || []).includes(k) ? 'checked' : ''}> ${t}</label>`).join('')}</div>
        <button type="button" class="tr-admin-btn tr-admin-btn-light" style="margin-top:8px" onclick="trLabReglage({personnalisation_cles:[...document.querySelectorAll('[data-cle-perso]:checked')].map(x=>x.dataset.clePerso)})">Enregistrer les réglages personnalisables</button></div>
      <div style="padding:10px 0;border-top:1px solid rgba(0,0,0,.06)"><strong style="font-size:13px">Thème par défaut des nouveaux restaurants</strong><p class="tr-admin-muted" style="font-size:12px;margin:2px 0 6px">Appliqué uniquement aux restaurants créés après ce choix ; ne remplace jamais le choix d’un restaurant existant. Doit être publié, disponible et gratuit.</p>
        <select class="tr-admin-select" onchange="trLabReglage({theme_defaut_id:this.value})"><option value="">Aucun (apparence classique)</option>${gratuits.map(t => `<option value="${t.id}" ${t.id === r.theme_defaut_id ? 'selected' : ''}>${trLabE(t.nom)}</option>`).join('')}${r.theme_defaut && !gratuits.some(t => t.id === r.theme_defaut_id) ? `<option selected value="${r.theme_defaut_id}">${trLabE(r.theme_defaut.nom)} (n’est plus éligible)</option>` : ''}</select></div>
      <div style="padding:10px 0;border-top:1px solid rgba(0,0,0,.06)"><strong style="font-size:13px">Catégories de thèmes</strong><div id="trLabCats" class="trlab-barre" style="margin-top:6px"></div>
        <div class="trlab-barre"><input class="tr-admin-input" id="trLabNvCat2" placeholder="Nouvelle catégorie" maxlength="60"><button type="button" class="tr-admin-btn tr-admin-btn-light" onclick="trLabCategorie()">Ajouter</button></div></div>`,
      `Dernière modification : ${trLabD(r.maj_le)}.`)
    + trAdminPanel('Journal d’activité des thèmes', (j.lignes || []).length ? `<div class="tr-admin-table-wrap"><table class="trlab-table"><thead><tr><th>Date</th><th>Administrateur</th><th>Action</th><th>Détails</th></tr></thead><tbody>
      ${j.lignes.map(x => `<tr><td data-l="Date">${trLabD(x.cree_le)}</td><td data-l="Par">${trLabE(x.admin || 'système / restaurant')}</td><td data-l="Action"><code style="font-size:11px">${trLabE(x.element)}</code></td><td data-l="Détails"><details><summary class="tr-admin-muted">Avant / après</summary><pre style="white-space:pre-wrap;font-size:11px;max-width:520px">${trLabE(JSON.stringify({avant: x.avant, apres: x.apres}, null, 1))}</pre></details></td></tr>`).join('')}</tbody></table></div>
      ${pages > 1 ? `<div class="trlab-barre" style="justify-content:center;margin-top:8px"><button type="button" class="tr-admin-btn tr-admin-btn-light" ${trLab.journal.page <= 1 ? 'disabled' : ''} onclick="trLab.journal.page--;trLabRecharger()">Précédent</button><span class="tr-admin-muted">Page ${trLab.journal.page} / ${pages}</span><button type="button" class="tr-admin-btn tr-admin-btn-light" ${trLab.journal.page >= pages ? 'disabled' : ''} onclick="trLab.journal.page++;trLabRecharger()">Suivant</button></div>` : ''}`
      : '<div class="tr-admin-empty">Aucune action enregistrée.</div>', 'Journal en ajout seulement (tr_journal_plateforme, catégorie « theme ») : qui, quand, quoi, valeurs avant et après.')
;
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
async function trLabReglage(v, important) {
  if (important && v.module_actif === true && !confirm('Activer la rubrique « Thèmes et personnalisation » pour les gestionnaires ?\n\nSeuls les thèmes publiés ET mis à disposition leur seront montrés.')) { trLabRecharger(); return; }
  if (important && v.module_actif === false && !confirm('Désactiver la rubrique pour les gestionnaires ? Rien n’est supprimé.')) { trLabRecharger(); return; }
  try { await trLabAction('tr_admin_theme_reglages', {p_valeurs: v}, 'Réglage enregistré et journalisé.'); trLabRecharger(); } catch (e) { trLabRecharger(); }
}
