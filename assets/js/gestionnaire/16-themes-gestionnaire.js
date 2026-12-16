/* TerangaResto — rubrique gestionnaire « Thèmes et personnalisation » (Laboratoire de thèmes).
   Visible seulement quand l'administration a activé le module. Chaque appel est vérifié par la base :
   module actif, droit du compte sur CE restaurant (propriétaire, administrateur ou permission « themes »),
   formule réelle, achat confirmé, disponibilité du thème. Masquer la rubrique n'est pas la protection.
   Fonctions serveur : tr_theme_module_etat, tr_theme_catalogue, tr_theme_consulter, tr_theme_apercu,
   tr_theme_acheter, tr_theme_utiliser, tr_theme_personnaliser, tr_theme_revenir_classique. */
'use strict';

const trThemesG = {module: null, requete: null, vue: 'catalogue', donnees: null, fiche: null, filtre: {q: '', categorie: '', acces: '', badge: '', etiquette: ''},
  apercu: {theme: null, appareil: 'telephone', source: 'restaurant', largeur: 390}, chargement: 0, demandeUrl: false};
const TR_THEMES_RAISONS = {
  achat_requis: 'Ce thème est payant : demandez son achat pour pouvoir l’utiliser.',
  formule_requise: 'Ce thème est réservé à une formule supérieure à la vôtre.',
  formule_non_autorisee: 'Ce thème n’est pas proposé pour votre formule.',
  abonnement_expire: 'Votre abonnement ou votre essai est terminé.',
  theme_non_disponible: 'Ce thème n’est plus proposé.', theme_non_publie: 'Ce thème n’est plus proposé.',
  theme_suspendu: 'Ce thème est momentanément indisponible.', utilisation_desactivee: 'L’utilisation de ce thème est momentanément fermée.',
  aucune_version_publiee: 'Ce thème n’a pas encore de version publiée.'
};
const TR_THEMES_FORMULES = {free: 'Gratuit', starter: 'Starter', pro: 'Premium', aucune: 'Aucune (accès expiré)'};
const TR_THEMES_ACCES = {gratuit: 'Gratuit', achete: 'Acheté', inclus: 'Inclus dans votre formule', defaut: 'Thème par défaut', administration: 'Appliqué par TerangaResto'};
const TR_THEMES_ACHATS = {en_attente: ['En attente de paiement', 'warn'], confirme: ['Confirmé', 'ok'], annule: ['Annulé', ''], rembourse: ['Remboursé', '']};

function trThE(v) { return typeof escapeHtml === 'function' ? escapeHtml(v) : String(v == null ? '' : v).replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c])); }
function trThPrix(n) { return (Number(n) || 0).toLocaleString('fr-FR').replace(/ | /g, ' ') + ' FCFA'; }
function trThDate(v) { try { return v ? new Date(v).toLocaleDateString('fr-FR', {day: '2-digit', month: 'short', year: 'numeric'}) : '—'; } catch (e) { return '—'; } }
async function trThRpc(nom, args) {
  const {data, error} = await supabaseClient.rpc(nom, args || {});
  if (error) {
    const absent = error.code === 'PGRST202' || /Could not find the function|does not exist/i.test(error.message || '');
    const e = new Error(absent ? 'La rubrique Thèmes n’est pas encore installée sur le serveur.' : (error.message || 'Erreur serveur.')); e.code = absent ? 'ABSENT' : error.code; throw e;
  }
  return data;
}

/* ---------- visibilité de la rubrique (lue sur le serveur, jamais supposée) ---------- */
function trThemesModuleVisible() {
  // La lecture n'a lieu que pour un compte connecté au tableau de bord (la fonction serveur exige une session).
  const connecte = typeof viewerIsStaff !== 'undefined' && !!viewerIsStaff;
  if (trThemesG.module === null && !trThemesG.requete && connecte && typeof supabaseClient !== 'undefined') {
    try { trThemesG.demandeUrl = new URLSearchParams(location.search).get('page') === 'themes'; } catch (e) {}
    trThemesG.requete = trThRpc('tr_theme_module_etat').then(r => { trThemesG.module = !!(r && r.actif); trThemesG.nom = (r && typeof r.nom === 'string' && r.nom.trim()) || 'Thèmes et personnalisation'; })
      .catch(() => { trThemesG.module = false; })
      .then(() => {
        trThemesG.requete = null;
        // L'entrée de menu n'existe QUE si le serveur confirme l'ouverture (jamais en phase « administration uniquement »).
        // Elle est retirée aussitôt si le module a été désactivé depuis l'administration.
        trThemesSynchroniserMenu();
        if (typeof renderDashNav === 'function' && document.getElementById('dashNav')) renderDashNav();
        trThemesMajBoutonMobile();
        if (!trThemesG.module) return;
        if (trThemesG.demandeUrl && typeof setDashSection === 'function' && document.getElementById('dashContent')) { trThemesG.demandeUrl = false; setDashSection('themes'); }
      });
  }
  return trThemesG.module === true;
}
// Ordinateur : entrée du menu latéral placée exactement entre « Personnel » et « Paramètres ».
function trThemesSynchroniserMenu() {
  if (typeof NAV_ITEMS === 'undefined') return;
  const i = NAV_ITEMS.findIndex(([k]) => k === 'themes');
  if (!trThemesG.module) { if (i >= 0) NAV_ITEMS.splice(i, 1); return; }
  if (i >= 0) { NAV_ITEMS[i][2] = trThemesNom(); return; }
  const personnel = NAV_ITEMS.findIndex(([k]) => k === 'staff'), parametres = NAV_ITEMS.findIndex(([k]) => k === 'settings');
  const pos = personnel >= 0 ? personnel + 1 : (parametres >= 0 ? parametres : NAV_ITEMS.length);
  NAV_ITEMS.splice(pos, 0, ['themes', 'palette', trThemesNom()]);
}
// Téléphone / tablette : petit bouton blanc sous « Ajouter un nouveau plat », avant « Mon compte ».
// Même rubrique que l'entrée du menu latéral (setDashSection('themes')) : un seul système, deux présentations.
function trThemesBoutonMobileHtml() {
  if (typeof canSeeSection !== 'function' || !canSeeSection('themes')) return '';
  return `<button type="button" onclick="setDashSection('themes')" class="card tr-mobile-themes-bouton" aria-label="${trThE(trThemesNom())}"><span class="tr-mobile-themes-icone">${ic('palette', 20, {stroke: '#fff'})}</span><span class="tr-mobile-themes-libelle">${trThE(trThemesNom())}</span></button>`;
}
function trThemesMajBoutonMobile() {
  const el = document.getElementById('trMobileThemes'); if (!el) return;
  el.innerHTML = trThemesBoutonMobileHtml();
  if (typeof hydrateIcons === 'function') hydrateIcons(el);
}
// Le menu est dessiné avant que ce fichier soit chargé et avant la connexion : chaque dessin du menu
// déclenche (une seule fois) la lecture de l'état du module sur le serveur.
if (typeof renderDashNav === 'function') {
  const trThemesRenderDashNavOrigine = renderDashNav;
  renderDashNav = function () { const r = trThemesRenderDashNavOrigine.apply(this, arguments); try { trThemesModuleVisible(); } catch (e) {} return r; };
}
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && trThemesG.module !== null) { trThemesG.module = null; trThemesModuleVisible(); } });

// Nom de la rubrique choisi dans le Laboratoire (Paramètres avancés), utilisé partout côté gestionnaire.
function trThemesNom() { return (trThemesG.donnees && trThemesG.donnees.nom_rubrique) || trThemesG.nom || 'Thèmes et personnalisation'; }

/* ---------- styles (limités à la rubrique) ---------- */
function trThStyles() {
  if (document.getElementById('trThemesStyles')) return;
  const s = document.createElement('style'); s.id = 'trThemesStyles';
  s.textContent = `
  .trth{max-width:1180px;margin:0 auto;color:var(--ink)}
  .trth-tabs{display:flex;gap:6px;flex-wrap:wrap;margin:4px 0 16px}
  .trth-tab{border:1px solid var(--cream-line);background:var(--surface);color:var(--ink);border-radius:999px;padding:8px 14px;font-size:13px;font-weight:600;cursor:pointer;min-height:40px}
  .trth-tab[aria-current="page"]{background:var(--amber);color:#fff;border-color:transparent}
  .trth-intro{display:flex;flex-wrap:wrap;gap:12px;justify-content:space-between;align-items:flex-start;margin-bottom:12px}
  .trth-intro h2{font-size:20px;margin:0}.trth-intro p{font-size:13px;color:var(--ink-soft);margin:4px 0 0;max-width:640px}
  .trth-filtres{display:flex;flex-wrap:wrap;gap:8px;margin-bottom:14px}
  .trth-filtres input,.trth-filtres select,.trth-champ input,.trth-champ select,.trth-select{border:1px solid var(--cream-line);border-radius:10px;padding:9px 11px;font-size:13px;min-height:40px;background:var(--surface);color:var(--ink);max-width:100%}
  .trth-filtres input{flex:1 1 200px}
  .trth-grille{display:grid;grid-template-columns:repeat(auto-fill,minmax(250px,1fr));gap:14px}
  .trth-rubrique{font-size:15px;margin:18px 0 10px}
  .trth-carte{background:var(--surface);border:1px solid var(--cream-line);border-radius:16px;overflow:hidden;display:flex;flex-direction:column;min-width:0}
  .trth-carte .trth-couv{padding:10px;background:rgba(127,127,127,.10);cursor:pointer}
  .trth-corps{padding:12px 14px;display:flex;flex-direction:column;gap:8px;flex:1}
  .trth-corps h3{font-size:15px;margin:0}.trth-corps p{font-size:12.5px;color:var(--ink-soft);margin:0}
  .trth-ligne{display:flex;flex-wrap:wrap;gap:6px;align-items:center}
  .trth-eti{display:inline-flex;align-items:center;border-radius:999px;padding:2px 9px;font-size:11px;font-weight:700;border:1px solid transparent}
  .trth-prix{font-weight:800;font-size:14px}.trth-prix s{font-weight:500;color:var(--ink-soft);margin-right:6px}
  .trth-actions{display:flex;flex-wrap:wrap;gap:6px;margin-top:auto}
  .trth-btn{border:1px solid var(--cream-line);background:var(--surface);color:var(--ink);border-radius:10px;padding:8px 12px;font-size:12.5px;font-weight:700;cursor:pointer;min-height:40px;display:inline-flex;align-items:center;gap:6px;text-decoration:none}
  .trth-btn.principal{background:var(--ink);color:var(--cream);border-color:transparent}
  .trth-btn.accent{background:var(--amber);color:#fff;border-color:transparent}
  .trth-btn[disabled]{opacity:.5;cursor:not-allowed}
  .trth-etat{font-size:11.5px;font-weight:700;border-radius:8px;padding:3px 8px;background:rgba(127,127,127,.14);color:var(--ink-soft)}
  .trth-etat.ok{background:rgba(25,131,92,.16);color:#1f9d6c}.trth-etat.warn{background:rgba(232,135,30,.16);color:var(--amber)}.trth-etat.ko{background:rgba(214,40,40,.14);color:#e0533a}
  .trth-encart{background:var(--surface);border:1px solid var(--cream-line);border-radius:16px;padding:16px;margin-bottom:14px}
  .trth-encart h3{font-size:15px;margin:0 0 8px}
  .trth-vide{text-align:center;padding:36px 16px;color:var(--ink-soft);font-size:13.5px}
  .trth-apercu-barre{display:flex;flex-wrap:wrap;gap:6px;align-items:center;margin-bottom:10px}
  .trth-cadre{background:rgba(127,127,127,.14);border-radius:16px;padding:12px;overflow:auto;display:flex;justify-content:center}
  .trth-cadre iframe{border:0;background:#fff;border-radius:12px;box-shadow:0 10px 30px rgba(0,0,0,.15);height:min(78vh,820px);max-width:none}
  .trth-fiche{display:grid;grid-template-columns:minmax(0,1.1fr) minmax(0,1fr);gap:18px}
  .trth-champs{display:grid;grid-template-columns:repeat(auto-fill,minmax(220px,1fr));gap:12px}
  .trth-champ label{display:block;font-size:12px;font-weight:700;margin-bottom:4px}
  .trth-champ input[type=color]{width:48px;height:40px;padding:2px;vertical-align:middle}
  .trth-puces{display:flex;gap:6px;overflow-x:auto;padding:2px 0 8px;margin:0 0 6px;scrollbar-width:thin;-webkit-overflow-scrolling:touch}
  .trth-puce{flex:0 0 auto;border:1px solid var(--cream-line);background:var(--surface);color:var(--ink);border-radius:999px;padding:7px 13px;font-size:12.5px;font-weight:600;cursor:pointer;min-height:36px;white-space:nowrap}
  .trth-puce[aria-pressed="true"]{background:var(--ink);color:var(--cream);border-color:transparent}
  .trth-puce small{opacity:.7;font-weight:500;margin-left:4px}
  .trth-compte{font-size:12.5px;color:var(--ink-soft);margin:2px 0 10px}
  .trth-infos{display:flex;flex-wrap:wrap;gap:4px 8px;align-items:center;margin-top:4px;font-size:12px;color:var(--ink-soft)}
  .tr-theme-carte .trth-infos{color:#5b6170;justify-content:inherit}.tr-theme-carte .trth-etat{background:#eef0f3;color:#4a4f5c}.tr-theme-carte .trth-etat.ok{background:#e3f4ec;color:#17784f}.tr-theme-carte .trth-etat.warn{background:#fdf0e1;color:#a35a00}
  .trth-pastille{display:inline-block;font-size:10.5px;font-weight:800;padding:3px 8px;border-radius:999px;color:#fff;box-shadow:0 1px 4px rgba(0,0,0,.2)}
  .trth-tableau{width:100%;border-collapse:collapse;font-size:13px}.trth-tableau th,.trth-tableau td{text-align:left;padding:9px 8px;border-bottom:1px solid var(--cream-line)}
  @media (max-width:820px){.trth-fiche{grid-template-columns:1fr}.trth-tableau thead{display:none}.trth-tableau tr{display:block;padding:8px 0;border-bottom:1px solid var(--cream-line)}.trth-tableau td{display:flex;justify-content:space-between;gap:10px;border:0;padding:4px 0}.trth-tableau td::before{content:attr(data-l);font-weight:700;color:var(--ink-soft)}}
  `;
  document.head.appendChild(s);
}

/* ---------- point d'entrée appelé par renderDashSection ---------- */
function dashThemes() {
  trThStyles();
  setTimeout(() => { void trThCharger(); }, 0);
  return `<div class="trth" id="trThemesRoot"><div class="trth-vide">Chargement des thèmes vérifiés par le serveur…</div></div>`;
}
async function trThCharger(garderVue) {
  const root = document.getElementById('trThemesRoot'); if (!root) return;
  const n = ++trThemesG.chargement;
  try {
    const data = await trThRpc('tr_theme_catalogue', {p_restaurant: RESTAURANT.id});
    if (n !== trThemesG.chargement) return;
    trThemesG.donnees = data;
    if (!garderVue && trThemesG.vue === 'fiche') trThemesG.vue = 'catalogue';
    trThRendre();
  } catch (e) {
    if (n !== trThemesG.chargement) return;
    root.innerHTML = `<div class="trth-encart"><h3>Rubrique indisponible</h3><p style="font-size:13px">${trThE(e.message)}</p>
      <button class="trth-btn" onclick="trThCharger()">Réessayer</button></div>`;
  }
}
function trThAller(vue) { trThemesG.vue = vue; trThRendre(); try { document.getElementById('trThemesRoot').scrollIntoView({block: 'start'}); } catch (e) {} }
function trThRendre() {
  const root = document.getElementById('trThemesRoot'); if (!root || !trThemesG.donnees) return;
  const d = trThemesG.donnees, nbAttente = (d.achats || []).filter(a => a.statut === 'en_attente').length;
  const onglets = [['catalogue', 'Boutique de thèmes'], ['actuel', 'Mon thème'], ['achats', `Mes achats${nbAttente ? ` (${nbAttente} en attente)` : ''}`]];
  const corps = trThemesG.vue === 'fiche' ? trThFiche() : trThemesG.vue === 'actuel' ? trThActuel() : trThemesG.vue === 'achats' ? trThAchats() : trThCatalogue();
  try { if (d.nom_rubrique) { trThemesG.nom = d.nom_rubrique; const it = typeof NAV_ITEMS !== 'undefined' && NAV_ITEMS.find(([k]) => k === 'themes'); if (it && it[2] !== d.nom_rubrique) { it[2] = d.nom_rubrique; if (typeof renderDashNav === 'function' && document.getElementById('dashNav')) renderDashNav(); } } } catch (e) {}
  root.innerHTML = `<div class="trth-intro"><div><h2>${trThE(trThemesNom())}</h2>
      <p>Changez l’apparence de votre site public sans toucher à vos produits, vos prix, vos commandes ni vos clients. Votre formule actuelle : <strong>${trThE(TR_THEMES_FORMULES[d.formule_effective] || d.formule_effective || '—')}</strong>.</p></div>
      ${d.actuel ? `<span class="trth-etat ok">Thème appliqué : ${trThE(d.actuel.nom)} · v${trThE(d.actuel.version_numero)}</span>` : `<span class="trth-etat">Apparence classique</span>`}</div>
    <nav class="trth-tabs" aria-label="Thèmes">${onglets.map(([k, l]) => `<button type="button" class="trth-tab" aria-current="${trThemesG.vue === k || (k === 'catalogue' && trThemesG.vue === 'fiche') ? 'page' : 'false'}" onclick="trThAller('${k}')">${trThE(l)}</button>`).join('')}</nav>
    ${corps}`;
  try { trThemeMiniatures(root); } catch (e) {}
}

/* ---------- catalogue ---------- */
function trThEtiquettes(liste) {
  return (liste || []).filter(e => e.active !== false && e.affichee !== false).map(e => {
    const st = e.style === 'contour' ? `border-color:${e.couleur};color:${e.couleur}` : e.style === 'doux' ? `background:${e.couleur}1f;color:${e.couleur}` : `background:${e.couleur};color:#fff`;
    return `<span class="trth-eti" style="${st}">${trThE(e.nom)}</span>`;
  }).join('');
}
function trThPrixHtml(t) {
  const c = t.commerce || {};
  if (c.type_acces === 'gratuit') return '<span class="trth-prix">Gratuit</span>';
  if (c.type_acces === 'abonnement') return `<span class="trth-prix">Inclus : ${(c.formules_incluses || []).map(f => TR_THEMES_FORMULES[f] || f).join(', ') || '—'}</span>`;
  return `<span class="trth-prix">${c.en_promo ? `<s>${trPrixSafe(c.prix_fcfa)}</s>` : ''}${trThPrix(c.prix_effectif)}</span>`;
}
function trPrixSafe(n) { return trThPrix(n); }
function trThDroitHtml(t) {
  const dr = t.droit || {}, d = trThemesG.donnees || {}, actuel = d.actuel && d.actuel.theme_id === t.id;
  if (actuel) return '<span class="trth-etat ok">Appliqué sur votre site</span>';
  if (dr.ok) return `<span class="trth-etat ok">${dr.acces === 'gratuit' ? 'Disponible pour vous' : trThE(TR_THEMES_ACCES[dr.acces] || 'Disponible')}</span>`;
  if (t.achat_en_attente) return '<span class="trth-etat warn">Achat en attente de paiement</span>';
  return `<span class="trth-etat">${trThE(TR_THEMES_RAISONS[dr.raison] || 'Non disponible pour vous')}</span>`;
}
/* Lot 3 — boutique visuelle : filtres en pastilles (plus de grandes rubriques), cartes complètes
   (vraie image ou miniature réelle du site, catégorie, accès, prix en FCFA, formules, état pour CE restaurant). */
function trThDrap(t, k) { return !!(t[k] || (t.commerce || {})[k]); }
function trThFormules(l) { return (l || []).map(f => TR_THEMES_FORMULES[f] || f).join(', '); }
function trThAccesCourt(t) {
  const c = t.commerce || {};
  if (c.type_acces === 'gratuit') return 'Gratuit';
  if (c.type_acces === 'abonnement') return `Inclus avec ${trThFormules(c.formules_incluses) || 'une formule'}`;
  return trThPrix(c.prix_effectif) + (c.en_promo ? ` (au lieu de ${trThPrix(c.prix_fcfa)})` : '');
}
function trThEtatCourt(t) {
  const d = trThemesG.donnees || {}, dr = t.droit || {}, c = t.commerce || {};
  if (d.actuel && d.actuel.theme_id === t.id) return ['Actif sur votre site', 'ok'];
  if (dr.ok) return [{achete: 'Acheté', inclus: 'Inclus dans votre formule', administration: 'Attribué par TerangaResto'}[dr.acces] || 'Disponible pour vous', 'ok'];
  if (t.achat_en_attente) return ['Achat en attente de paiement', 'warn'];
  if (dr.raison === 'formule_requise') return [`Réservé à : ${trThFormules((c.formules_incluses || []).length ? c.formules_incluses : c.formules_autorisees) || 'une formule supérieure'}`, ''];
  if (dr.raison === 'formule_non_autorisee') return [`Proposé pour : ${trThFormules(c.formules_autorisees) || 'd’autres formules'}`, ''];
  if (dr.raison === 'achat_requis') return ['À acheter', ''];
  if (dr.raison === 'abonnement_expire') return ['Abonnement à renouveler', 'warn'];
  return ['Non disponible pour vous', ''];
}
const TR_THEMES_ACCES_FILTRES = [['dispo', 'Disponibles pour moi', t => (t.droit || {}).ok], ['gratuit', 'Gratuits', t => (t.commerce || {}).type_acces === 'gratuit'],
  ['payant', 'Payants', t => (t.commerce || {}).type_acces === 'payant'], ['abonnement', 'Inclus dans une formule', t => (t.commerce || {}).type_acces === 'abonnement'],
  ['promo', 'En promotion', t => (t.commerce || {}).en_promo]];
function trThBadgesFiltres(tous, vit) {
  const sec = vit.sections || {}, l = [];
  if (sec.misEnAvant !== false) l.push(['avant', 'À la une', t => trThDrap(t, 'mis_en_avant')]);
  if (sec.nouveautes !== false) l.push(['nouveau', 'Nouveautés', t => trThDrap(t, 'nouveaute')]);
  if (sec.populaires !== false) l.push(['populaire', 'Populaires', t => trThDrap(t, 'populaire')]);
  if (sec.collections !== false) [...new Set(tous.flatMap(t => (t.commerce || {}).collections || []))].sort().forEach(c => l.push(['col:' + c, c, t => ((t.commerce || {}).collections || []).includes(c)]));
  return l.filter(([, , test]) => tous.some(test));
}
function trThFiltrer(tous) {
  const f = trThemesG.filtre, q = f.q.trim().toLowerCase(), vit = trThemeVitrineFusion((trThemesG.donnees || {}).vitrine);
  const acces = TR_THEMES_ACCES_FILTRES.find(([k]) => k === f.acces), badge = trThBadgesFiltres(tous, vit).find(([k]) => k === f.badge);
  return tous.filter(t => (!q || (t.nom + ' ' + (t.description || '') + ' ' + (t.categorie || '')).toLowerCase().includes(q)) && (!f.categorie || t.categorie === f.categorie)
    && (!acces || acces[2](t)) && (!badge || badge[2](t)) && (!f.etiquette || (t.etiquettes || []).some(e => e.id === f.etiquette)));
}
function trThFiltre(cle, v) { trThemesG.filtre[cle] = trThemesG.filtre[cle] === v ? '' : v; trThRendre(); }
function trThToutAfficher() { Object.assign(trThemesG.filtre, {q: '', categorie: '', acces: '', badge: '', etiquette: ''}); trThRendre(); }
function trThCatalogue() {
  const d = trThemesG.donnees, f = trThemesG.filtre;
  if (!d.boutique_active) return '<div class="trth-encart trth-vide">La boutique de thèmes est momentanément fermée par TerangaResto. Votre thème actuel reste appliqué.</div>';
  const tous = d.themes || [];
  if (!tous.length) return '<div class="trth-encart trth-vide">Aucun thème n’est encore proposé. Les nouveaux thèmes apparaîtront ici dès que TerangaResto les mettra à disposition.</div>';
  const vit = trThemeVitrineFusion(d.vitrine);
  const cats = [...new Set(tous.map(t => t.categorie).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'fr'));
  const etis = [...new Map(tous.flatMap(t => t.etiquettes || []).filter(e => e.active !== false && e.affichee !== false).map(e => [e.id, e])).values()];
  const puce = (cle, v, libelle, n) => `<button type="button" class="trth-puce" aria-pressed="${f[cle] === v}" data-v="${trThE(v)}" onclick="trThFiltre('${cle}', this.dataset.v)">${trThE(libelle)}${n != null ? `<small>${n}</small>` : ''}</button>`;
  const nb = test => tous.filter(test).length;
  const actif = f.q || f.categorie || f.acces || f.badge || f.etiquette;
  const filtres = vit.filtres === false ? '' : `<div class="trth-filtres" role="search">
    <input type="search" placeholder="Rechercher un thème" aria-label="Rechercher un thème" value="${trThE(f.q)}" oninput="trThemesG.filtre.q=this.value;trThRafraichirListe()">
    ${etis.length ? `<select aria-label="Étiquette" onchange="trThemesG.filtre.etiquette=this.value;trThRendre()"><option value="">Toutes les étiquettes</option>${etis.map(e => `<option value="${e.id}" ${e.id === f.etiquette ? 'selected' : ''}>${trThE(e.nom)}</option>`).join('')}</select>` : ''}
  </div>
  <div class="trth-puces" role="group" aria-label="Filtrer par accès et mise en avant"><button type="button" class="trth-puce" aria-pressed="${!actif}" onclick="trThToutAfficher()">Tous<small>${tous.length}</small></button>
    ${TR_THEMES_ACCES_FILTRES.filter(([, , test]) => nb(test)).map(([k, l, test]) => puce('acces', k, l, nb(test))).join('')}
    ${trThBadgesFiltres(tous, vit).map(([k, l, test]) => puce('badge', k, l, nb(test))).join('')}</div>
  ${cats.length > 1 ? `<div class="trth-puces" role="group" aria-label="Filtrer par catégorie">${cats.map(c => puce('categorie', c, c, nb(t => t.categorie === c))).join('')}</div>` : ''}`;
  const liste = trThFiltrer(tous);
  return filtres + `<div id="trThListe">${trThCompte(liste.length)}${trThListeHtml(liste)}</div>`;
}
function trThCompte(n) { return `<p class="trth-compte" aria-live="polite">${n} thème${n > 1 ? 's' : ''}</p>`; }
function trThRafraichirListe() {
  const el = document.getElementById('trThListe'); if (!el) return;
  const liste = trThFiltrer((trThemesG.donnees || {}).themes || []);
  el.innerHTML = trThCompte(liste.length) + trThListeHtml(liste);
  try { trThemeMiniatures(el); } catch (e) {}
}
function trThCouverture(t) {
  return t.image_couverture ? `<img src="${trThE(t.image_couverture)}" alt="" style="width:100%;aspect-ratio:4/3;object-fit:cover;border-radius:10px" loading="lazy">` : trThemeVignette(t.definition_apercu || null);
}
function trThListeHtml(liste) {
  if (!liste.length) return '<div class="trth-encart trth-vide">Aucun thème ne correspond à ces filtres.</div>';
  const d = trThemesG.donnees || {};
  if (typeof trThemeGrilleBoutique === 'function') {
    // Affichage réglé dans le Laboratoire (Classement → Affichage) : colonnes, cartes, boutons, « Voir plus ».
    const vit = trThemeVitrineFusion(d.vitrine), apercuOk = d.previsualisations_autorisees !== false;
    if (!apercuOk) vit.bouton2.visible = false;
    const app = window.innerWidth <= 640 ? 'm' : window.innerWidth <= 1024 ? 't' : 'd';
    return trThemeGrilleBoutique(liste, vit, app, {responsive: true,
      prix: trThAccesCourt,
      infos: t => { const [l, cls] = trThEtatCourt(t), c = t.commerce || {};
        const pour = c.type_acces !== 'abonnement' && (c.formules_autorisees || []).length && !/^formule_/.test((t.droit || {}).raison || '') ? `<span>Formules : ${trThE(trThFormules(c.formules_autorisees))}</span>` : '';
        return `<div class="trth-infos">${t.categorie ? `<span>${trThE(t.categorie)}</span>` : ''}${pour}<span class="trth-etat ${cls}">${trThE(l)}</span></div>`; },
      pastilles: t => [trThDrap(t, 'mis_en_avant') && ['À la une', '#c9962f'], trThDrap(t, 'nouveaute') && ['Nouveau', '#1f2330'], trThDrap(t, 'populaire') && ['Populaire', '#3868aa'],
        (t.commerce || {}).en_promo && ['Promotion', '#c0392b']].filter(Boolean).map(([l, c]) => `<span class="trth-pastille" style="background:${c}">${l}</span>`).join(''),
      miniature: t => apercuOk && RESTAURANT && RESTAURANT.id ? `/?resto=apercu-demo&tr_apercu_theme=${encodeURIComponent(t.id)}&tr_apercu_pour=${encodeURIComponent(RESTAURANT.id)}&tr_miniature=1` : '',
      attrBouton: (t, role) => `onclick="trThOuvrir('${t.id}', ${role === 'secondaire' || (vit.bouton.action === 'apercu' && apercuOk) ? 'true' : 'false'})"`});
  }
  return `<div class="trth-grille">${liste.map(t => `<article class="trth-carte">
    <div class="trth-couv" onclick="trThOuvrir('${t.id}')" role="button" tabindex="0" aria-label="Voir ${trThE(t.nom)}" onkeydown="if(event.key==='Enter')trThOuvrir('${t.id}')">${trThCouverture(t)}</div>
    <div class="trth-corps"><div class="trth-ligne">${trThEtiquettes(t.etiquettes)}${t.commerce && t.commerce.nouveaute ? '<span class="trth-eti" style="background:#19835c;color:#fff">Nouveau</span>' : ''}</div>
      <h3>${trThE(t.nom)}</h3><p>${trThE(t.categorie || '')}</p><p>${trThE((t.description || '').slice(0, 140))}${(t.description || '').length > 140 ? '…' : ''}</p>
      <div class="trth-ligne" style="justify-content:space-between">${trThPrixHtml(t)}${trThDroitHtml(t)}</div>
      <div class="trth-actions"><button class="trth-btn" onclick="trThOuvrir('${t.id}', true)">Prévisualiser</button>${trThBoutonsAction(t)}</div></div></article>`).join('')}</div>`;
}
function trThBoutonsAction(t) {
  const d = trThemesG.donnees, dr = t.droit || {}, actuel = d.actuel && d.actuel.theme_id === t.id;
  let h = '';
  if (t.peut_acheter && !dr.ok) h += `<button class="trth-btn accent" onclick="trThAcheter('${t.id}')">Acheter · ${trThPrix((t.commerce || {}).prix_effectif)}</button>`;
  if (dr.ok && !actuel) h += `<button class="trth-btn principal" ${d.utilisation_active ? '' : 'disabled title="Utilisation momentanément fermée"'} onclick="trThUtiliser('${t.id}')">Utiliser</button>`;
  return h;
}

/* ---------- fiche détaillée + prévisualisation ---------- */
async function trThOuvrir(id, versApercu) {
  trThemesG.vue = 'fiche'; trThemesG.fiche = null; trThemesG.apercu.theme = id;
  trThRendre();
  try {
    const c = (trThemesG.donnees.themes || []).find(t => t.id === id) || {};
    const f = trThemesG.donnees.consultations_autorisees === false ? c : await trThRpc('tr_theme_consulter', {p_restaurant: RESTAURANT.id, p_theme: id});
    trThemesG.fiche = Object.assign({}, c, f, {droit: f.droit});
    trThRendre();
    if (versApercu) setTimeout(() => document.getElementById('trThApercu')?.scrollIntoView({behavior: 'smooth', block: 'start'}), 50);
  } catch (e) { toast(e.message); trThemesG.vue = 'catalogue'; trThRendre(); }
}
function trThApercuUrl() {
  const a = trThemesG.apercu, slug = a.source === 'demo' ? 'apercu-demo' : (RESTAURANT.slug || '');
  return `/?resto=${encodeURIComponent(slug)}&tr_apercu_theme=${encodeURIComponent(a.theme)}&tr_apercu_pour=${encodeURIComponent(RESTAURANT.id)}`;
}
function trThApercuHtml() {
  const a = trThemesG.apercu, largeurs = {telephone: 390, tablette: 820, ordinateur: 1280};
  const w = a.appareil === 'perso' ? a.largeur : largeurs[a.appareil];
  return `<section class="trth-encart" id="trThApercu"><h3>Prévisualisation</h3>
    <p style="font-size:12.5px;color:var(--ink-soft);margin:0 0 10px">Votre vrai site affiché avec ce thème. La prévisualisation ne modifie rien et ne donne aucun droit d’utilisation ; les commandes y sont désactivées.</p>
    <div class="trth-apercu-barre">${[['telephone', 'Téléphone'], ['tablette', 'Tablette'], ['ordinateur', 'Ordinateur'], ['perso', 'Largeur libre']].map(([k, l]) => `<button class="trth-btn ${a.appareil === k ? 'principal' : ''}" onclick="trThemesG.apercu.appareil='${k}';trThMajApercu()">${l}</button>`).join('')}
      ${a.appareil === 'perso' ? `<input type="number" min="320" max="1920" step="10" value="${a.largeur}" aria-label="Largeur en pixels" class="trth-select" style="width:100px" onchange="trThemesG.apercu.largeur=Math.max(320,Math.min(1920,Number(this.value)||390));trThMajApercu()"> px` : ''}
      <select aria-label="Données affichées" class="trth-select" onchange="trThemesG.apercu.source=this.value;trThMajApercu()"><option value="restaurant" ${a.source === 'restaurant' ? 'selected' : ''}>Mes produits réels</option><option value="demo" ${a.source === 'demo' ? 'selected' : ''}>Données de démonstration</option></select>
      <select aria-label="Aller à" class="trth-select" onchange="trThAllerPage(this.value)">${[['accueil', 'Accueil'], ['navigation', 'Navigation'], ['categories', 'Catégories'], ['menu', 'Menu'], ['produit', 'Fiche produit'], ['variantes', 'Variantes'], ['panier', 'Panier'], ['commande', 'Commande'], ['infos', 'Informations'], ['pied', 'Pied de page']].map(([v, l]) => `<option value="${v}">${l}</option>`).join('')}</select>
      <a class="trth-btn" href="${trThE(trThApercuUrl())}" target="_blank" rel="noopener">Ouvrir en plein écran</a></div>
    <div class="trth-cadre"><iframe id="trThIframe" title="Prévisualisation du thème" src="${trThE(trThApercuUrl())}" style="width:${w}px"></iframe></div></section>`;
}
function trThMajApercu() { const el = document.getElementById('trThApercu'); if (el) el.outerHTML = trThApercuHtml(); }
function trThAllerPage(page) { try { document.getElementById('trThIframe').contentWindow.postMessage({type: 'tr-theme-aller', page}, location.origin); } catch (e) {} }
function trThFiche() {
  const t = trThemesG.fiche;
  if (!t) return '<div class="trth-encart trth-vide">Chargement de la fiche…</div>';
  const autres = (trThemesG.donnees.themes || []).filter(x => x.id !== t.id).slice(0, 4);
  const c = t.commerce || {};
  return `<button class="trth-btn" onclick="trThAller('catalogue')" style="margin-bottom:12px">← Retour à la boutique</button>
    ${t.presentation && Object.keys(t.presentation).length && typeof trThemeCarteApercu === 'function' ? `<div style="margin-bottom:14px">${trThemeCarteApercu(t, window.innerWidth <= 640 ? 'telephone' : 'ordinateur', {description: false})}</div>` : ''}
    <div class="trth-fiche"><div>${trThCouverture(t)}</div>
    <div class="trth-encart" style="margin:0"><div class="trth-ligne">${trThEtiquettes(t.etiquettes)}</div><h3 style="font-size:20px;margin:8px 0 4px">${trThE(t.nom)}</h3>
      <p style="font-size:12.5px;color:var(--ink-soft);margin:0 0 8px">${trThE(t.categorie || '')} · version ${trThE((t.version_publiee || {}).numero || '—')}</p>
      <p style="font-size:13.5px;margin:0 0 10px">${trThE(t.description)}</p>
      ${(t.caracteristiques || []).length ? `<ul style="font-size:13px;margin:0 0 12px;padding-left:18px">${t.caracteristiques.map(x => `<li>${trThE(x)}</li>`).join('')}</ul>` : ''}
      <div class="trth-ligne" style="justify-content:space-between;margin-bottom:10px">${trThPrixHtml(t)}${trThDroitHtml(t)}</div>
      ${c.type_acces !== 'gratuit' && (c.formules_incluses || []).length ? `<p style="font-size:12.5px;margin:0 0 6px">Inclus avec : ${c.formules_incluses.map(f => TR_THEMES_FORMULES[f] || f).join(', ')}.</p>` : ''}
      ${(c.formules_autorisees || []).length ? `<p style="font-size:12.5px;margin:0 0 6px">Proposé pour : ${c.formules_autorisees.map(f => TR_THEMES_FORMULES[f] || f).join(', ')}.</p>` : ''}
      ${!(t.droit || {}).ok && !(trThemesG.donnees.actuel && trThemesG.donnees.actuel.theme_id === t.id) ? `<p style="font-size:12.5px;margin:0 0 10px;color:#8a5a00">${trThE(TR_THEMES_RAISONS[(t.droit || {}).raison] || '')}</p>` : ''}
      <div class="trth-actions">${trThemesG.donnees.previsualisations_autorisees === false ? '' : `<button class="trth-btn" onclick="document.getElementById('trThApercu').scrollIntoView({behavior:'smooth'})">Prévisualiser</button>`}${trThBoutonsAction(t)}</div></div></div>
    ${trThemesG.donnees.previsualisations_autorisees === false ? '' : `<div style="margin-top:14px">${trThApercuHtml()}</div>`}
    ${autres.length ? `<h3 style="font-size:15px;margin:18px 0 10px">Autres thèmes</h3>${trThListeHtml(autres)}` : ''}`;
}

/* ---------- actions (chacune vérifiée par le serveur) ---------- */
async function trThAcheter(id) {
  const t = (trThemesG.donnees.themes || []).find(x => x.id === id); if (!t) return;
  if (!confirm(`Demander l’achat du thème « ${t.nom} » pour ${trThPrix((t.commerce || {}).prix_effectif)} ?\n\nVotre demande est enregistrée « en attente de paiement ». Le thème ne devient utilisable qu’après confirmation du paiement par TerangaResto.`)) return;
  try { await trThRpc('tr_theme_acheter', {p_restaurant: RESTAURANT.id, p_theme: id}); toast('Demande d’achat enregistrée — en attente de confirmation du paiement.'); await trThCharger(true); if (trThemesG.vue === 'fiche') trThOuvrir(id); }
  catch (e) { toast(e.message); }
}
async function trThUtiliser(id) {
  const t = (trThemesG.donnees.themes || []).find(x => x.id === id) || trThemesG.fiche; if (!t) return;
  const actuel = trThemesG.donnees.actuel;
  if (!confirm(`Appliquer le thème « ${t.nom} » à votre site public ?\n\nVos produits, prix, commandes et clients ne changent pas.${actuel ? `\nLe thème actuel (« ${actuel.nom} ») sera remplacé ; vous pourrez y revenir s’il reste disponible pour vous.` : ''}`)) return;
  try { await trThRpc('tr_theme_utiliser', {p_restaurant: RESTAURANT.id, p_theme: id}); toast('Thème appliqué à votre site.'); trThemesG.vue = 'actuel'; await trThCharger(true); }
  catch (e) { toast(e.message); }
}
async function trThClassique() {
  if (!confirm('Revenir à l’apparence classique de votre site ? Votre thème et votre personnalisation ne seront plus appliqués (vos achats restent conservés).')) return;
  try { await trThRpc('tr_theme_revenir_classique', {p_restaurant: RESTAURANT.id}); toast('Apparence classique rétablie.'); await trThCharger(true); }
  catch (e) { toast(e.message); }
}

/* ---------- mon thème + personnalisation ---------- */
function trThActuel() {
  const d = trThemesG.donnees, a = d.actuel;
  if (!a) return `<div class="trth-encart trth-vide">Votre site utilise l’apparence classique TerangaResto.<br><br><button class="trth-btn principal" onclick="trThAller('catalogue')">Découvrir les thèmes</button></div>`;
  const ok = (a.droit || {}).ok;
  const cles = d.personnalisation_cles || [], p = a.personnalisation || {};
  const polices = typeof TR_THEME_POLICES !== 'undefined' ? TR_THEME_POLICES : [];
  const champs = [];
  if (cles.includes('primary')) champs.push(`<div class="trth-champ"><label for="trThP1">Couleur principale</label><input id="trThP1" type="color" value="${trThE(p.primary || '#e63946')}" data-cle="primary" ${p.primary ? '' : 'data-vide="1"'}> <button class="trth-btn" type="button" onclick="trThVider('trThP1')">Valeur du thème</button></div>`);
  if (cles.includes('secondary')) champs.push(`<div class="trth-champ"><label for="trThP2">Couleur secondaire</label><input id="trThP2" type="color" value="${trThE(p.secondary || '#f4a261')}" data-cle="secondary" ${p.secondary ? '' : 'data-vide="1"'}> <button class="trth-btn" type="button" onclick="trThVider('trThP2')">Valeur du thème</button></div>`);
  if (cles.includes('fontHeading')) champs.push(`<div class="trth-champ"><label for="trThP3">Police des titres</label><select id="trThP3" data-cle="fontHeading"><option value="">Celle du thème</option>${polices.map(x => `<option ${x === p.fontHeading ? 'selected' : ''}>${trThE(x)}</option>`).join('')}</select></div>`);
  if (cles.includes('fontBody')) champs.push(`<div class="trth-champ"><label for="trThP4">Police du texte</label><select id="trThP4" data-cle="fontBody"><option value="">Celle du thème</option>${polices.map(x => `<option ${x === p.fontBody ? 'selected' : ''}>${trThE(x)}</option>`).join('')}</select></div>`);
  if (cles.includes('buttonShape')) champs.push(`<div class="trth-champ"><label for="trThP5">Forme des boutons</label><select id="trThP5" data-cle="buttonShape"><option value="">Celle du thème</option>${[['arrondi', 'Arrondis'], ['pilule', 'Pilule'], ['carre', 'Carrés']].map(([v, l]) => `<option value="${v}" ${v === p.buttonShape ? 'selected' : ''}>${l}</option>`).join('')}</select></div>`);
  if (cles.includes('heroVariant')) champs.push(`<div class="trth-champ"><label for="trThP6">Disposition de la bannière</label><select id="trThP6" data-cle="heroVariant"><option value="">Celle du thème</option>${[['plein', 'Pleine largeur'], ['centre', 'Centrée'], ['split', 'Photo et texte côte à côte'], ['compact', 'Compacte']].map(([v, l]) => `<option value="${v}" ${v === p.heroVariant ? 'selected' : ''}>${l}</option>`).join('')}</select></div>`);
  trThemesG.apercu.theme = a.theme_id;
  return `<div class="trth-encart"><div class="trth-ligne" style="justify-content:space-between"><div><h3 style="margin:0">${trThE(a.nom)}</h3>
      <p style="font-size:12.5px;color:var(--ink-soft);margin:4px 0 0">Version ${trThE(a.version_numero)} · appliqué le ${trThDate(a.applique_le)} · ${trThE(TR_THEMES_ACCES[a.acces] || a.acces)}</p></div>
      ${ok ? '<span class="trth-etat ok">Actif sur votre site</span>' : `<span class="trth-etat ko">Non affiché : ${trThE(TR_THEMES_RAISONS[(a.droit || {}).raison] || 'accès à vérifier')}</span>`}</div>
      ${a.mise_a_jour_disponible ? '<p style="font-size:12.5px;margin:10px 0 0">Une version plus récente de ce thème existe. Votre site garde sa version actuelle ; TerangaResto vous proposera la mise à jour.</p>' : ''}
      <div class="trth-actions" style="margin-top:12px"><button class="trth-btn" onclick="trThOuvrir('${a.theme_id}', true)">Voir la fiche</button><button class="trth-btn" onclick="trThClassique()">Revenir à l’apparence classique</button></div></div>
    <div class="trth-encart"><h3>Personnaliser</h3>
      ${!d.personnalisation_active ? '<p style="font-size:13px">La personnalisation est momentanément désactivée par TerangaResto.</p>' : !champs.length ? '<p style="font-size:13px">Aucun réglage personnalisable n’est proposé pour le moment.</p>' : `
      <p style="font-size:12.5px;color:var(--ink-soft);margin:0 0 10px">Seuls les réglages autorisés par TerangaResto sont proposés ; ils s’appliquent par-dessus le thème.</p>
      <div class="trth-champs" id="trThPerso">${champs.join('')}</div>
      <div class="trth-actions" style="margin-top:12px"><button class="trth-btn principal" onclick="trThEnregistrerPerso()">Enregistrer</button><button class="trth-btn" onclick="trThEnregistrerPerso(true)">Tout remettre comme le thème</button></div>`}</div>`;
}
function trThVider(id) { const el = document.getElementById(id); if (el) { el.dataset.vide = '1'; toast('Valeur du thème rétablie (enregistrez pour appliquer).'); } }
async function trThEnregistrerPerso(toutVider) {
  const v = {};
  if (!toutVider) document.querySelectorAll('#trThPerso [data-cle]').forEach(el => {
    if (el.type === 'color' && el.dataset.vide === '1') return;
    if (el.value) v[el.dataset.cle] = el.value;
  });
  try { await trThRpc('tr_theme_personnaliser', {p_restaurant: RESTAURANT.id, p_valeurs: v}); toast('Personnalisation enregistrée.'); await trThCharger(true); }
  catch (e) { toast(e.message); }
}
document.addEventListener('input', ev => { if (ev.target && ev.target.matches && ev.target.matches('#trThPerso input[type=color]')) delete ev.target.dataset.vide; });

/* ---------- achats ---------- */
function trThAchats() {
  const l = trThemesG.donnees.achats || [];
  if (!l.length) return '<div class="trth-encart trth-vide">Aucun achat de thème pour ce restaurant.</div>';
  return `<div class="trth-encart"><p style="font-size:12.5px;color:var(--ink-soft);margin:0 0 10px">Un achat devient utilisable après confirmation du paiement par TerangaResto. Les achats sont conservés même si un thème n’est plus vendu.</p>
    <table class="trth-tableau"><thead><tr><th>Thème</th><th>Montant</th><th>Statut</th><th>Demandé le</th><th>Confirmé le</th></tr></thead><tbody>
    ${l.map(a => { const s = TR_THEMES_ACHATS[a.statut] || [a.statut, '']; return `<tr><td data-l="Thème">${trThE(a.theme)}</td><td data-l="Montant">${trThPrix(a.prix_fcfa)}</td><td data-l="Statut"><span class="trth-etat ${s[1]}">${s[0]}</span></td><td data-l="Demandé le">${trThDate(a.cree_le)}</td><td data-l="Confirmé le">${trThDate(a.confirme_le)}</td></tr>`; }).join('')}
    </tbody></table></div>`;
}
