/* TerangaResto — rubrique gestionnaire « Thèmes et personnalisation » (Laboratoire de thèmes).
   Visible seulement quand l'administration a activé le module. Chaque appel est vérifié par la base :
   module actif, droit du compte sur CE restaurant (propriétaire, administrateur ou permission « themes »),
   formule réelle, achat confirmé, disponibilité du thème. Masquer la rubrique n'est pas la protection.
   Fonctions serveur : tr_theme_module_etat, tr_theme_catalogue, tr_theme_consulter, tr_theme_apercu,
   tr_theme_acheter, tr_theme_utiliser, tr_theme_personnaliser, tr_theme_revenir_classique. */
'use strict';

const trThemesG = {module: null, requete: null, vue: 'catalogue', donnees: null, fiche: null, filtre: {q: '', categorie: '', acces: '', badge: '', etiquette: ''},
  apercu: {theme: null, appareil: 'ordinateur', source: 'demo', largeur: 390, choisi: false}, chargement: 0, demandeUrl: false};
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
  if (trThemesG.module === null) trThemesLireEtat(connecte);
  return trThemesG.module === true;
}
/* État du module lu sur le serveur. Seule une RÉPONSE du serveur peut fermer la rubrique ({actif:false}) :
   une erreur réseau, une session en cours de renouvellement (retour sur l'onglet, réveil du téléphone) ou un délai
   dépassé conservent le dernier état connu et relancent la lecture plus tard (2 s, 5 s, 15 s, 30 s).
   Auparavant, chaque retour sur l'onglet remettait l'état à « inconnu » (rubrique invisible pendant la lecture)
   et toute erreur le passait à « désactivé » jusqu'au retour suivant : la rubrique disparaissait du menu. */
function trThemesLireEtat(connecte) {
  if (trThemesG.requete || !connecte || typeof supabaseClient === 'undefined') return;
  if (trThemesG.module === null) { try { trThemesG.demandeUrl = new URLSearchParams(location.search).get('page') === 'themes'; } catch (e) {} }
  clearTimeout(trThemesG.relance);
  const avant = trThemesG.module;
  let delai;
  trThemesG.requete = Promise.race([trThRpc('tr_theme_module_etat'), new Promise((_, rej) => { delai = setTimeout(() => rej(new Error('délai')), 15000); })])
    .then(r => {
      if (!r || typeof r !== 'object') throw new Error('réponse vide');
      trThemesG.module = !!r.actif; trThemesG.echecs = 0;
      trThemesG.nom = (typeof r.nom === 'string' && r.nom.trim()) || 'Thèmes et personnalisation';
    })
    .catch(() => {
      // Pas de réponse exploitable : on garde l'état connu et on réessaie (sans jamais boucler en continu).
      const n = trThemesG.echecs = (trThemesG.echecs || 0) + 1;
      trThemesG.relance = setTimeout(() => trThemesLireEtat(typeof viewerIsStaff !== 'undefined' && !!viewerIsStaff), [2000, 5000, 15000][n - 1] || 30000);
    })
    .then(() => {
      clearTimeout(delai);
      trThemesG.requete = null;
      if (trThemesG.module === null) return; // encore inconnu : rien à redessiner, une relance est programmée
      // L'entrée de menu n'existe QUE si le serveur confirme l'ouverture (jamais en phase « administration uniquement »).
      // Elle est retirée aussitôt si le serveur répond que le module a été désactivé depuis l'administration.
      trThemesSynchroniserMenu();
      if (avant !== trThemesG.module || !document.querySelector('#dashNav [data-key="themes"]') === trThemesG.module) {
        if (typeof renderDashNav === 'function' && document.getElementById('dashNav')) renderDashNav();
      }
      trThemesMajBoutonMobile();
      if (!trThemesG.module) {
        // Rubrique fermée par l'administration alors qu'elle était affichée : retour à une rubrique autorisée.
        if (typeof state !== 'undefined' && state.dashSection === 'themes' && typeof setDashSection === 'function') setDashSection(typeof firstAllowedSection === 'function' ? firstAllowedSection() : 'overview');
        return;
      }
      // Images de la boutique lues dès l'ouverture du module : elles sont prêtes quand la rubrique s'affiche.
      try { if (typeof trThemeImagesCharger === 'function') trThemeImagesCharger(); } catch (e) {}
      if (trThemesG.demandeUrl && typeof setDashSection === 'function' && document.getElementById('dashContent')) {
        trThemesG.demandeUrl = false; setDashSection('themes');
        // Arrivée depuis « Modifier mon site » (barre du restaurateur sur son site) : l'éditeur s'ouvre directement.
        try { const q = new URLSearchParams(location.search); if (q.get('editer') === '1' && typeof trpOuvrir === 'function') { q.delete('editer'); history.replaceState(history.state, '', location.pathname + '?' + q.toString() + location.hash); setTimeout(() => trpOuvrir(), 200); } } catch (e) {}
      }
    });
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
// Retour sur l'onglet : relecture en arrière-plan, l'état connu reste affiché pendant la lecture (aucun clignotement du menu).
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && trThemesG.module !== null) trThemesLireEtat(typeof viewerIsStaff !== 'undefined' && !!viewerIsStaff); });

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
  .trth-pres-barre{position:sticky;top:0;z-index:5;display:flex;flex-wrap:wrap;gap:8px;align-items:center;background:var(--surface);border:1px solid var(--cream-line);border-radius:14px;padding:8px;margin-bottom:10px}
  .trth-pres-titre{display:flex;flex-direction:column;gap:2px;flex:1 1 180px;min-width:0}.trth-pres-titre strong{font-size:15px}.trth-pres-titre>span{font-size:12px;color:var(--ink-soft)}
  .trth-pres-appareils{display:flex;flex-wrap:wrap;gap:6px;align-items:center}
  .trth-pres-scene{position:relative;overflow:hidden;background:rgba(127,127,127,.14);border-radius:16px;display:flex;justify-content:center}
  .trth-pres-scene iframe{border:0;background:#fff;transform-origin:top center;position:absolute;top:0;left:50%;margin-left:0;translate:-50% 0;opacity:0;transition:opacity .3s}
  .trth-pres-scene iframe.pret{opacity:1}
  .trth-pres-fond{position:absolute;top:0;left:50%;translate:-50% 0;max-width:100%;height:auto;display:block}
  @media (max-width:640px){.trth-pres-barre{top:0}.trth-pres-appareils .trth-btn{padding:6px 9px}}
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
    const [data, libelles] = await Promise.all([trThRpc('tr_theme_catalogue', {p_restaurant: RESTAURANT.id}), trThRpc('tr_theme_libelles').catch(() => ({})), typeof trThemeImagesCharger === 'function' ? trThemeImagesCharger() : null]);
    trThemesG.libelles = libelles || {};
    if (n !== trThemesG.chargement) return;
    trThemesG.donnees = data;
    if (!garderVue && (trThemesG.vue === 'fiche' || trThemesG.vue === 'presentation')) trThemesG.vue = 'catalogue';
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
  if (trThemesG.vue === 'fiche') trThemesG.vue = 'presentation';
  const corps = trThemesG.vue === 'presentation' ? trThPresentation() : trThemesG.vue === 'actuel' ? trThActuel() : trThemesG.vue === 'achats' ? trThAchats() : trThCatalogue();
  try { if (d.nom_rubrique) { trThemesG.nom = d.nom_rubrique; const it = typeof NAV_ITEMS !== 'undefined' && NAV_ITEMS.find(([k]) => k === 'themes'); if (it && it[2] !== d.nom_rubrique) { it[2] = d.nom_rubrique; if (typeof renderDashNav === 'function' && document.getElementById('dashNav')) renderDashNav(); } } } catch (e) {}
  root.innerHTML = `<div class="trth-intro"><div><h2>${trThE(trThemesNom())}</h2>
      <p>Changez l’apparence de votre site public sans toucher à vos produits, vos prix, vos commandes ni vos clients. Votre formule actuelle : <strong>${trThE(TR_THEMES_FORMULES[d.formule_effective] || d.formule_effective || '—')}</strong>.</p></div>
      ${d.actuel ? `<span class="trth-etat ok">Thème appliqué : ${trThE(d.actuel.nom)} · v${trThE(d.actuel.version_numero)}</span>` : `<span class="trth-etat">Apparence classique</span>`}</div>
    <nav class="trth-tabs" aria-label="Thèmes">${onglets.map(([k, l]) => `<button type="button" class="trth-tab" aria-current="${trThemesG.vue === k || (k === 'catalogue' && trThemesG.vue === 'presentation') ? 'page' : 'false'}" onclick="trThAller('${k}')">${trThE(l)}</button>`).join('')}</nav>
    ${corps}`;
  try { trThemeMiniatures(root); } catch (e) {}
  if (trThemesG.vue === 'presentation') requestAnimationFrame(trThPresAjuster);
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
  const liste = trThActifEnTete(trThFiltrer(tous));
  return filtres + `<div id="trThListe">${trThCompte(liste.length)}${trThListeHtml(liste)}</div>`;
}
function trThActifEnTete(l) { const a = (trThemesG.donnees || {}).actuel; return a ? l.filter(t => t.id === a.theme_id).concat(l.filter(t => t.id !== a.theme_id)) : l; }
function trThCompte(n) { return `<p class="trth-compte" aria-live="polite">${n} thème${n > 1 ? 's' : ''}</p>`; }
function trThRafraichirListe() {
  const el = document.getElementById('trThListe'); if (!el) return;
  const liste = trThActifEnTete(trThFiltrer((trThemesG.donnees || {}).themes || []));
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
      capture: t => typeof trThemeCaptureDe === 'function' ? trThemeCaptureDe(t.id) : null,
      miniature: t => apercuOk && RESTAURANT && RESTAURANT.id ? `/?resto=apercu-demo&tr_apercu_theme=${encodeURIComponent(t.id)}&tr_apercu_pour=${encodeURIComponent(RESTAURANT.id)}&tr_miniature=1` : '',
      marque: t => d.actuel && d.actuel.theme_id === t.id ? '#19835c' : '',
      boutonsHtml: (t, st) => trThBoutonsCarte(t, st)});
  }
  return `<div class="trth-grille">${liste.map(t => `<article class="trth-carte">
    <div class="trth-couv" onclick="trThOuvrir('${t.id}')" role="button" tabindex="0" aria-label="Voir ${trThE(t.nom)}" onkeydown="if(event.key==='Enter')trThOuvrir('${t.id}')">${trThCouverture(t)}</div>
    <div class="trth-corps"><div class="trth-ligne">${trThEtiquettes(t.etiquettes)}${t.commerce && t.commerce.nouveaute ? '<span class="trth-eti" style="background:#19835c;color:#fff">Nouveau</span>' : ''}</div>
      <h3>${trThE(t.nom)}</h3><p>${trThE(t.categorie || '')}</p><p>${trThE((t.description || '').slice(0, 140))}${(t.description || '').length > 140 ? '…' : ''}</p>
      <div class="trth-ligne" style="justify-content:space-between">${trThPrixHtml(t)}${trThDroitHtml(t)}</div>
      <div class="trth-actions"><button class="trth-btn" onclick="trThOuvrir('${t.id}', true)">Prévisualiser</button>${trThBoutonsAction(t)}</div></div></article>`).join('')}</div>`;
}
/* Lot 4 — deux actions seulement : « Voir le thème » (présentation complète) et « Ajouter » (selon les droits réels). */
function trThAjoutEtat(t) {
  const d = trThemesG.donnees || {}, dr = t.droit || {}, c = t.commerce || {};
  if (d.actuel && d.actuel.theme_id === t.id) return {libelle: trThTexte('label_personnaliser', 'Personnaliser'), action: 'personnaliser'};
  // Gratuit → « Ajouter » ; déjà acquis ou inclus dans la formule → « Activer » ; payant → « Acheter · prix ».
  const lib = dr.ok ? (dr.acces === 'gratuit' || c.type_acces === 'gratuit' ? trThTexte('label_ajouter', 'Ajouter') : trThTexte('label_activer', 'Activer'))
    : c.type_acces === 'payant' ? trThTexte('label_acheter', 'Acheter') : trThTexte('label_ajouter', 'Ajouter');
  if (dr.ok) return d.utilisation_active ? {libelle: lib, action: 'activer'} : {libelle: lib, action: 'ferme', inactif: true};
  // Achat en attente : le paiement en ligne peut être (re)lancé ; le serveur réutilise la même demande.
  if (t.achat_en_attente) return {libelle: `Finaliser le paiement · ${trThPrix(c.prix_effectif)}`, action: 'acheter'};
  if (t.peut_acheter) return {libelle: `${lib} · ${trThPrix(c.prix_effectif)}`, action: 'acheter'};
  return {libelle: lib, action: 'refus'};
}
function trThBoutonsCarte(t, st) {
  const a = trThAjoutEtat(t), d = trThemesG.donnees || {};
  const base = `cursor:pointer;border-radius:${st.rayon};padding:${st.pad};font:inherit;font-weight:700;font-size:12.5px;flex:1 1 auto;min-height:40px`;
  const voir = `<button type="button" class="trth-voir" onclick="trThOuvrir('${t.id}')" style="${base};background:transparent;color:#1f2330;border:1px solid #1f2330">${trThE(trThTexte('label_voir_theme', 'Voir le thème'))}</button>`;
  const ajout = `<button type="button" class="trth-ajouter" data-action="${a.action}" ${a.inactif ? 'disabled' : ''} onclick="trThAjouter('${t.id}')" style="${base};border:0;background:${a.action === 'personnaliser' ? '#19835c' : st.couleur};color:${st.texte};${a.inactif ? 'opacity:.55;cursor:not-allowed' : ''}">${trThE(a.libelle)}</button>`;
  return (d.previsualisations_autorisees === false && d.consultations_autorisees === false ? '' : voir) + ajout;
}
async function trThAjouter(id) {
  const t = ((trThemesG.donnees || {}).themes || []).find(x => x.id === id) || trThemesG.fiche; if (!t) return;
  const a = trThAjoutEtat(t), c = t.commerce || {}, dr = t.droit || {};
  if (a.action === 'personnaliser') return trThAller('actuel');
  if (a.action === 'activer') return trThUtiliser(id);
  if (a.action === 'acheter') return trThAcheter(id);
  if (a.action === 'attente') return toast('Votre demande d’achat attend la confirmation du paiement par TerangaResto.');
  if (a.action === 'ferme') return toast('L’utilisation des thèmes est momentanément fermée par TerangaResto.');
  // Refus : le serveur a déjà vérifié les droits réels ; on explique la règle avec le vrai nom de la formule.
  const formules = trThFormules((c.formules_incluses || []).length ? c.formules_incluses : c.formules_autorisees);
  const msg = dr.raison === 'formule_requise' || dr.raison === 'formule_non_autorisee'
    ? `Ce thème est réservé à la formule ${formules || 'supérieure'}. Votre formule actuelle : ${TR_THEMES_FORMULES[(trThemesG.donnees || {}).formule_effective] || '—'}.`
    : TR_THEMES_RAISONS[dr.raison] || 'Ce thème n’est pas disponible pour votre restaurant.';
  toast(msg);
}
function trThBoutonsAction(t) {
  const d = trThemesG.donnees, dr = t.droit || {}, actuel = d.actuel && d.actuel.theme_id === t.id;
  let h = '';
  if (t.peut_acheter && !dr.ok) h += `<button class="trth-btn accent" onclick="trThAcheter('${t.id}')">Acheter · ${trThPrix((t.commerce || {}).prix_effectif)}</button>`;
  if (dr.ok && !actuel) h += `<button class="trth-btn principal" ${d.utilisation_active ? '' : 'disabled title="Utilisation momentanément fermée"'} onclick="trThUtiliser('${t.id}')">Utiliser</button>`;
  return h;
}

/* ---------- Lot 4 — présentation complète d'un thème (page, pas une fenêtre) ----------
   Le vrai site de démonstration du thème en grand format (ordinateur rendu à 1280 px puis ajusté à la place
   disponible, tablette 820 px, téléphone 390 px), parcourable de l'en-tête au pied de page. L'image
   pré-générée s'affiche immédiatement pendant le chargement du site réel. Retour au catalogue en un clic. */
// Libellés centralisés (Laboratoire → Paramètres avancés → « Libellés des boutons et cartes de thèmes »), valeur par défaut sinon.
function trThTexte(cle, defaut) { const t = trThemesG.libelles || {}; const v = t[cle]; return typeof v === 'string' && v.trim() ? v.trim() : defaut; }
async function trThOuvrir(id) {
  const c = ((trThemesG.donnees || {}).themes || []).find(t => t.id === id) || {};
  trThemesG.vue = 'presentation'; trThemesG.fiche = Object.assign({}, c);
  trThemesG.apercu.theme = id;
  if (!trThemesG.apercu.choisi) trThemesG.apercu.appareil = window.innerWidth <= 640 ? 'telephone' : window.innerWidth <= 1024 ? 'tablette' : 'ordinateur';
  trThRendre();
  try { document.getElementById('trThemesRoot').scrollIntoView({block: 'start'}); } catch (e) {}
  if (trThemesG.donnees.consultations_autorisees === false) return;
  try {
    const f = await trThRpc('tr_theme_consulter', {p_restaurant: RESTAURANT.id, p_theme: id});
    if (trThemesG.vue !== 'presentation' || trThemesG.apercu.theme !== id) return;
    trThemesG.fiche = Object.assign({}, c, f, {droit: f.droit || c.droit});
    const el = document.getElementById('trThPresInfos'); if (el) el.outerHTML = trThPresInfos(trThemesG.fiche);
  } catch (e) { /* la présentation reste affichée avec les informations du catalogue */ }
}
function trThPresentation() {
  const t = trThemesG.fiche || {}, a = trThemesG.apercu, d = trThemesG.donnees, ap = trThAjoutEtat(t), [etat, cls] = trThEtatCourt(t);
  const apercuOk = d.previsualisations_autorisees !== false, cap = typeof trThemeCaptureDe === 'function' ? trThemeCaptureDe(t.id) : null;
  const fond = cap ? `<img class="trth-pres-fond" src="${trThE(cap.fichiers[a.appareil === 'telephone' && cap.fichiers.m720 ? 'm720' : 'd1280'] || cap.fichiers.d800)}" alt="">` : '';
  return `<section class="trth-pres" aria-label="Présentation du thème ${trThE(t.nom)}">
    <div class="trth-pres-barre">
      <button type="button" class="trth-btn" onclick="trThAller('catalogue')">← ${trThE(trThTexte('bouton_retour_catalogue', 'Retour au catalogue'))}</button>
      <div class="trth-pres-titre"><strong>${trThE(t.nom || '')}</strong><span>${trThE(trThAccesCourt(t))} · <span class="trth-etat ${cls}">${trThE(etat)}</span></span></div>
      ${apercuOk ? `<div class="trth-pres-appareils" role="group" aria-label="Appareil">${[['ordinateur', 'Ordinateur'], ['tablette', 'Tablette'], ['telephone', 'Téléphone']].map(([k, l]) => `<button type="button" class="trth-btn ${a.appareil === k ? 'principal' : ''}" aria-pressed="${a.appareil === k}" onclick="trThemesG.apercu.appareil='${k}';trThemesG.apercu.choisi=true;trThPresMaj()">${l}</button>`).join('')}
        <select class="trth-select" aria-label="Données affichées" onchange="trThemesG.apercu.source=this.value;trThPresMaj()"><option value="demo" ${a.source !== 'restaurant' ? 'selected' : ''}>Site de démonstration</option><option value="restaurant" ${a.source === 'restaurant' ? 'selected' : ''}>Avec mes produits</option></select></div>` : ''}
      <button type="button" class="trth-btn accent" ${ap.inactif ? 'disabled' : ''} onclick="trThAjouter('${t.id}')">${trThE(ap.libelle)}</button>
    </div>
    <div class="trth-pres-scene" id="trThPresScene">${apercuOk
      ? `${fond}<iframe id="trThIframe" title="Site de démonstration du thème ${trThE(t.nom)}" src="${trThE(trThPresUrl())}" onload="trThPresAjuster()"></iframe>`
      : (cap ? `<img src="${trThE(cap.fichiers.d1280 || cap.fichiers.d800)}" alt="" style="width:100%;display:block;border-radius:12px">` : '<div class="trth-vide">La prévisualisation est momentanément fermée par TerangaResto.</div>')}</div>
    ${trThPresInfos(t)}
  </section>`;
}
function trThPresInfos(t) {
  const c = t.commerce || {};
  return `<div class="trth-encart" id="trThPresInfos" style="margin-top:14px"><div class="trth-ligne">${trThEtiquettes(t.etiquettes)}</div>
    <p style="font-size:13.5px;margin:8px 0">${trThE(t.description || '')}</p>
    ${(t.caracteristiques || []).length ? `<ul style="font-size:13px;margin:0 0 8px;padding-left:18px">${t.caracteristiques.map(x => `<li>${trThE(x)}</li>`).join('')}</ul>` : ''}
    <p style="font-size:12.5px;color:var(--ink-soft);margin:0">${trThE(t.categorie || '')}${(t.version_publiee || {}).numero ? ` · version ${trThE(t.version_publiee.numero)}` : ''}${(c.formules_autorisees || []).length ? ` · proposé pour : ${trThE(trThFormules(c.formules_autorisees))}` : ''}${c.type_acces === 'abonnement' ? ` · inclus avec : ${trThE(trThFormules(c.formules_incluses))}` : ''}</p>
    <p style="font-size:12px;color:var(--ink-soft);margin:6px 0 0">La présentation ne modifie rien et ne donne aucun droit d’utilisation ; les commandes y sont désactivées.</p></div>`;
}
function trThPresUrl() {
  const a = trThemesG.apercu, slug = a.source === 'restaurant' ? (RESTAURANT.slug || '') : 'apercu-demo';
  return `/?resto=${encodeURIComponent(slug)}&tr_apercu_theme=${encodeURIComponent(a.theme)}&tr_apercu_pour=${encodeURIComponent(RESTAURANT.id)}`;
}
function trThPresMaj() { if (trThemesG.vue !== 'presentation') return; trThRendre(); }
// Largeur réelle de l'appareil, réduite proportionnellement si la place manque (aucune mise en page déformée).
function trThPresAjuster() {
  const sc = document.getElementById('trThPresScene'), f = document.getElementById('trThIframe'); if (!sc || !f) return;
  const w = {ordinateur: 1280, tablette: 820, telephone: 390}[trThemesG.apercu.appareil] || 1280;
  const dispo = Math.max(280, sc.clientWidth - 2), k = Math.min(1, dispo / w);
  const visible = Math.max(460, window.innerHeight - 150), h = Math.round(visible / k);
  f.style.width = w + 'px'; f.style.height = h + 'px'; f.style.transform = k < 1 ? `scale(${k})` : '';
  sc.style.height = visible + 'px';
  const fond = sc.querySelector('.trth-pres-fond'); if (fond) { fond.style.width = Math.round(w * k) + 'px'; }
}
window.addEventListener('resize', () => { if (trThemesG.vue === 'presentation') trThPresAjuster(); });
window.addEventListener('message', ev => {
  if (ev.origin !== location.origin || !ev.data || ev.data.type !== 'tr-theme-apercu-pret') return;
  const f = document.getElementById('trThIframe'); if (f && ev.source === f.contentWindow) { f.classList.add('pret'); const fond = document.querySelector('.trth-pres-fond'); if (fond) setTimeout(() => fond.remove(), 400); }
});
/* ---------- actions (chacune vérifiée par le serveur) ---------- */
/* Paiement PayTech des thèmes (indépendant des abonnements). Le navigateur ne fixe jamais le montant :
   paytech-theme-checkout lit le prix en base, et seul l'avis de paiement authentifié de PayTech accorde le thème. */
function trThPaiementDemarrer(corps) { return supabaseClient.functions.invoke('paytech-theme-checkout', {body: corps}); }
async function trThAcheter(id) {
  const t = (trThemesG.donnees.themes || []).find(x => x.id === id); if (!t) return;
  if (trThemesG.paiementEnCours) return toast('Paiement en cours de préparation…');
  if (!confirm(`Acheter le thème « ${t.nom} » pour ${trThPrix((t.commerce || {}).prix_effectif)} ?\n\nVous allez être dirigé vers PayTech (Wave, Orange Money, carte…). Le thème devient utilisable dès que PayTech confirme votre paiement.`)) return;
  trThemesG.paiementEnCours = true;
  document.querySelectorAll('.trth-ajouter[data-action="acheter"]').forEach(b => { b.disabled = true; b.style.opacity = '.55'; });
  try {
    const {data, error} = await trThPaiementDemarrer({restaurant_id: RESTAURANT.id, theme_id: id});
    let r = data;
    if (error) { try { r = await error.context.json(); } catch (e) { r = {error: 'Paiement momentanément indisponible.'}; } }
    if (r && r.etat === 'redirection' && /^https:\/\//.test(r.redirect_url || '')) {
      try { sessionStorage.setItem('tr_paiement_theme', JSON.stringify({theme: id, restaurant: RESTAURANT.id, le: Date.now()})); } catch (e) {}
      location.href = r.redirect_url; return;
    }
    if (r && r.etat === 'deja_achete') { toast('Ce thème est déjà acheté : vous pouvez l’activer.'); await trThCharger(true); return; }
    toast((r && r.error) || 'Paiement impossible pour le moment.');
  } catch (e) { toast('Connexion impossible avec le service de paiement. Réessayez.'); }
  finally { trThemesG.paiementEnCours = false; document.querySelectorAll('.trth-ajouter[data-action="acheter"]').forEach(b => { b.disabled = false; b.style.opacity = ''; }); }
}
/* Retour depuis PayTech : la page de retour n'est JAMAIS une preuve de paiement. On interroge le serveur
   (alimenté par l'avis PayTech) pendant 90 s au plus, puis on propose d'activer le thème une fois confirmé. */
async function trThRetourPaiement() {
  let q; try { q = new URLSearchParams(location.search); } catch (e) { return; }
  if (q.get('tr_paiement_theme') !== 'retour') return;
  const theme = q.get('theme'), resto = q.get('restaurant'), issue = q.get('issue');
  try { const u = new URL(location.href); ['tr_paiement_theme', 'theme', 'restaurant', 'issue', 'token'].forEach(k => u.searchParams.delete(k)); history.replaceState(null, '', u.pathname + u.search + u.hash); } catch (e) {}
  if (!/^[0-9a-f-]{36}$/i.test(theme || '') || typeof RESTAURANT === 'undefined' || !RESTAURANT || RESTAURANT.id !== resto) return;
  try { if (typeof setDashSection === 'function') setDashSection('themes'); } catch (e) {}
  if (issue === 'annule') { toast('Paiement annulé : aucun montant n’a été débité et le thème n’a pas été activé.'); }
  else toast('Vérification de votre paiement auprès de PayTech…');
  for (let i = 0; i < 30; i++) {
    let e; try { e = await trThRpc('tr_theme_paiement_etat', {p_restaurant: resto, p_theme: theme}); } catch (x) { return; }
    if (e.etat === 'confirme') {
      await trThCharger(true);
      const t = ((trThemesG.donnees || {}).themes || []).find(x => x.id === theme);
      toast('Paiement confirmé : le thème vous appartient.');
      if (t && confirm(`Paiement confirmé pour « ${t.nom} ».\n\nL’appliquer maintenant à votre site public ?`)) {
        try { await trThRpc('tr_theme_utiliser', {p_restaurant: resto, p_theme: theme}); toast('Thème appliqué à votre site.'); trThemesG.vue = 'actuel'; await trThCharger(true); } catch (x) { toast(x.message); }
      }
      return;
    }
    if (e.etat === 'echoue') { toast('Le paiement n’a pas abouti. Aucun thème n’a été activé ; vous pouvez réessayer.'); await trThCharger(true); return; }
    if (issue === 'annule' || e.etat === 'aucun') return;
    await new Promise(r => setTimeout(r, 3000));
  }
  toast('Paiement toujours en attente de confirmation par PayTech. Le thème s’activera dès sa réception ; revenez dans quelques minutes.');
  await trThCharger(true);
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
      <div class="trth-actions" style="margin-top:12px"><a class="trth-btn" href="${trThE('/?resto=' + encodeURIComponent(RESTAURANT.slug || ''))}" target="_blank" rel="noopener">${trThE(trThTexte('label_voir_site', 'Voir le site'))}</a><button class="trth-btn" onclick="trThOuvrir('${a.theme_id}', true)">${trThE(trThTexte('label_apercu', 'Aperçu'))}</button><button class="trth-btn" onclick="trThClassique()">${trThE(trThTexte('label_desactiver', 'Désactiver'))}</button></div></div>
    <div class="trth-encart trth-editeur-carte"><h3>Personnaliser mon site</h3>
      ${!d.personnalisation_active ? '<p style="font-size:13px">La personnalisation est momentanément désactivée par TerangaResto.</p>' : `
      <p style="font-size:13px;margin:0 0 10px">Ouvrez votre vrai site dans l’éditeur visuel : cliquez sur un texte, une image, un bouton, le logo ou vos réseaux sociaux pour les modifier. Vos changements restent en brouillon jusqu’à ce que vous les publiiez ; ils ne concernent que votre restaurant.</p>
      <div class="trth-actions"><button class="trth-btn principal" onclick="trpOuvrir()">Ouvrir l’éditeur visuel</button></div>`}</div>`;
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

/* Lancement du contrôle de retour PayTech une fois le tableau de bord chargé (session et restaurant connus). */
(function () {
  if (!/[?&]tr_paiement_theme=retour/.test(location.search)) return;
  let n = 0; const h = setInterval(() => {
    n++;
    if (typeof RESTAURANT !== 'undefined' && RESTAURANT && RESTAURANT.id && typeof viewerIsStaff !== 'undefined' && viewerIsStaff) { clearInterval(h); void trThRetourPaiement(); }
    else if (n > 120) clearInterval(h);
  }, 500);
})();
