/* ============================================================
   SECTIONS (administration) — sections de code ou visuelles ajoutées aux sites restaurants.
   Serveur : tr_admin_sections_lister, tr_admin_section_enregistrer (contrôle de conflit maj_le_lu),
   tr_admin_section_action (publier, desactiver, reactiver, dupliquer, restaurer, supprimer).
   Le brouillon n'est jamais visible : seul le contenu PUBLIÉ (figé) est lu par les sites, et
   uniquement pour les restaurants ciblés (ou tous si la portée est globale).
   Aperçu : même moteur que les sites (TRS, assets/js/commun/18-sections-rendu.js), code toujours isolé.
   ============================================================ */
const trSec = {vue: 'liste', filtre: 'toutes', liste: [], ed: null, onglet: 'html', appareil: 'ordinateur', modifie: false, rech: []};
const TR_SEC_POSITIONS = [['avant_entete', 'Avant l’en-tête'], ['apres_entete', 'Après l’en-tête'], ['avant_produits', 'Avant les produits'], ['apres_menu', 'Après le menu'],
  ['avant_pied', 'Avant le pied de page'], ['apres_pied', 'Après le pied de page'], ['relatif', 'Avant / après une section précise']];
const TR_SEC_ETATS = {brouillon: ['Brouillon', ''], publiee: ['Publiée', 'good'], desactivee: ['Désactivée', 'bad']};
const TR_SEC_TYPES = {code: 'Code', visuel: 'Visuelle', bibliotheque: 'Bibliothèque'};
const TR_SEC_CATEGORIES = ['Promotions', 'Informations', 'Médias', 'Animations', 'Avis', 'Autre'];
// Bibliothèque intégrée : modèles prêts à l'emploi (créent une NOUVELLE section en brouillon).
const TR_SEC_MODELES = [
  {nom: 'Bannière promotion', categorie: 'Promotions', type: 'visuel', contenu: {fond: '#1f2330', couleur: '#ffffff', accent: '#f39c32', alignement: 'center', marge: 40, blocs: [
    {type: 'titre', niveau: 2, texte: '-20 % ce week-end chez {{restaurant.nom}}'}, {type: 'texte', texte: 'Sur toute la carte, vendredi et samedi soir.'}, {type: 'bouton', texte: 'Voir le menu', lien: '#menu'}]}},
  {nom: 'Horaires et contact', categorie: 'Informations', type: 'visuel', contenu: {fond: '#f7f2ea', couleur: '#29251f', accent: '#b77b32', alignement: 'center', marge: 32, blocs: [
    {type: 'titre', niveau: 3, texte: 'Nous sommes ouverts'}, {type: 'texte', texte: 'Du lundi au samedi, 11 h – 23 h\nRéservation : {{restaurant.telephone}}'}]}},
  {nom: 'Vidéo d’ambiance', categorie: 'Médias', type: 'visuel', contenu: {fond: '#000000', couleur: '#ffffff', accent: '#ffffff', alignement: 'center', marge: 0, blocs: [
    {type: 'video', url: 'https://', lecture_auto: true, affiche: ''}]}},
  {nom: 'Annonce défilante', categorie: 'Animations', type: 'code', contenu: {hauteur: 48, html: '<div class="bande"><span>Livraison offerte dès 10 000 FCFA · Commandez en ligne · {{restaurant.nom}} · </span><span aria-hidden="true">Livraison offerte dès 10 000 FCFA · Commandez en ligne · {{restaurant.nom}} · </span></div>',
    css: '.bande{display:flex;white-space:nowrap;overflow:hidden;background:#f39c32;color:#1b1208;font:700 15px/48px system-ui}.bande span{padding-right:2rem;animation:defile 18s linear infinite}@keyframes defile{to{transform:translateX(-100%)}}', js: ''}},
  {nom: 'Compte à rebours', categorie: 'Animations', type: 'code', contenu: {hauteur: 140, html: '<div class="cr"><p>Offre spéciale : fin dans</p><b id="t">--</b></div>',
    css: '.cr{text-align:center;padding:24px;background:#111827;color:#fff;font-family:system-ui}.cr b{font-size:34px;letter-spacing:.05em}',
    js: 'var fin=Date.now()+3*864e5;function m(){var s=Math.max(0,Math.floor((fin-Date.now())/1e3));document.getElementById("t").textContent=Math.floor(s/86400)+" j "+String(Math.floor(s%86400/3600)).padStart(2,"0")+" h "+String(Math.floor(s%3600/60)).padStart(2,"0")+" min";}m();setInterval(m,1e4);'}},
  {nom: 'Avis clients', categorie: 'Avis', type: 'code', contenu: {hauteur: 220, html: '<div class="avis"><blockquote>« Le meilleur thiéboudienne du quartier. »<cite>Awa</cite></blockquote><blockquote>« Livraison rapide et chaude. »<cite>Moussa</cite></blockquote><blockquote>« Service chaleureux. »<cite>Fatou</cite></blockquote></div>',
    css: '.avis{display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:12px;padding:16px;font-family:system-ui}blockquote{margin:0;padding:16px;border-radius:14px;background:#fff7ec;border:1px solid #f1dcc0}cite{display:block;margin-top:8px;font-style:normal;font-weight:700}', js: ''}}
];
const trSecE = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
async function trSecRpc(nom, args) {
  const {data, error} = await supabaseClient.rpc(nom, args || {});
  if (error) { const e = new Error(/Could not find the function|does not exist/i.test(error.message || '') ? 'Fonction serveur absente : migration des Sections non installée.' : (error.message || 'Erreur serveur.')); e.code = error.code; throw e; }
  return data;
}
const trSecToast = (m, err) => { if (typeof trAdminSetNotice === 'function') trAdminSetNotice(m, !!err); else if (typeof toast === 'function') toast(m); };

function trSecStyles() {
  if (document.getElementById('trSecStyles')) return;
  const s = document.createElement('style'); s.id = 'trSecStyles';
  s.textContent = `
  .trsec-barre{display:flex;flex-wrap:wrap;gap:8px;align-items:center;justify-content:space-between;margin-bottom:12px}
  .trsec-pills{display:flex;flex-wrap:wrap;gap:6px}.trsec-pill{border:1px solid var(--tr-admin-line,#ddd);background:transparent;border-radius:999px;padding:6px 12px;font:inherit;font-size:13px;font-weight:600;cursor:pointer;color:inherit}
  .trsec-pill[aria-pressed=true]{background:#1f2330;color:#fff;border-color:#1f2330}
  .trsec-chip{display:inline-block;font-size:11.5px;font-weight:700;padding:2px 8px;border-radius:999px;background:rgba(127,127,127,.15)}.trsec-chip.good{background:#dff5e8;color:#11643a}.trsec-chip.bad{background:#fde5e3;color:#9b2318}
  .trsec-ed{display:grid;grid-template-columns:300px minmax(0,1fr);gap:14px;align-items:start}
  .trsec-panneau{border:1px solid var(--tr-admin-line,#e5e5e5);border-radius:14px;padding:12px;background:var(--tr-admin-card,#fff);display:grid;gap:10px;min-width:0}
  .trsec-panneau label{display:grid;gap:4px;font-size:12.5px;font-weight:600}.trsec-panneau input,.trsec-panneau select,.trsec-panneau textarea{font:inherit;font-weight:400;padding:8px 9px;border:1px solid var(--tr-admin-line,#d8d8d8);border-radius:9px;background:inherit;color:inherit;min-width:0}
  .trsec-split{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:12px;min-height:520px}
  .trsec-code textarea{width:100%;min-height:460px;font-family:ui-monospace,Menlo,Consolas,monospace;font-size:12.5px;line-height:1.5;tab-size:2;background:#11151f;color:#e8ecf4;border-radius:10px;border:1px solid #2a3142;padding:10px}
  .trsec-apercu{border:1px solid var(--tr-admin-line,#e5e5e5);border-radius:14px;background:repeating-conic-gradient(#f3f3f3 0 25%,#fff 0 50%) 0 0/18px 18px;overflow:auto;max-height:78vh}
  .trsec-scene{margin:0 auto;background:#fff;min-height:120px;transition:width .2s}
  .trsec-bloc{border:1px solid var(--tr-admin-line,#e5e5e5);border-radius:10px;padding:8px;display:grid;gap:6px}
  .trsec-bloc header{display:flex;justify-content:space-between;align-items:center;gap:6px;font-size:12.5px;font-weight:700}
  .trsec-mini{border:1px solid var(--tr-admin-line,#d8d8d8);background:transparent;border-radius:7px;padding:3px 8px;cursor:pointer;font:inherit;font-size:12px;color:inherit}
  .trsec-modeles{display:grid;grid-template-columns:repeat(auto-fill,minmax(230px,1fr));gap:10px}
  .trsec-modele{border:1px solid var(--tr-admin-line,#e5e5e5);border-radius:14px;overflow:hidden;background:var(--tr-admin-card,#fff);display:grid}
  .trsec-modele .vue{height:130px;overflow:hidden;pointer-events:none;background:#fff;position:relative}.trsec-modele .vue>div{transform:scale(.5);transform-origin:top left;width:200%}
  .trsec-modele footer{padding:10px;display:flex;justify-content:space-between;align-items:center;gap:8px}
  @media (max-width:1100px){.trsec-ed{grid-template-columns:1fr}.trsec-split{grid-template-columns:1fr}}`;
  document.head.appendChild(s);
}

async function trSecCharger(token) {
  trSecStyles();
  const el = document.getElementById('trAdminContent'); if (!el) return;
  if (trSec.vue === 'editeur' && trSec.ed) { el.innerHTML = trSecEditeurHtml(); trSecApercu(); return; }
  try {
    if (trSec.vue === 'liste') trSec.liste = await trSecRpc('tr_admin_sections_lister', {p_section: null}) || [];
  } catch (e) { el.innerHTML = `<div class="tr-admin-empty">${trSecE(e.message)}</div>`; return; }
  if (token && typeof trAdminLoadToken !== 'undefined' && token !== trAdminLoadToken) return;
  el.innerHTML = trSec.vue === 'bibliotheque' ? trSecBibliotheque() : trSecListe();
  if (trSec.vue === 'bibliotheque' && window.TRS) TRS.styles();
}
function trSecListe() {
  const l = trSec.liste.filter(s => !s.est_modele && (trSec.filtre === 'toutes' || s.statut === trSec.filtre));
  const pill = (id, lib) => `<button type="button" class="trsec-pill" aria-pressed="${trSec.filtre === id}" onclick="trSec.filtre='${id}';trSecCharger()">${lib} <small>${id === 'toutes' ? trSec.liste.filter(s => !s.est_modele).length : trSec.liste.filter(s => !s.est_modele && s.statut === id).length}</small></button>`;
  const pos = s => s.section_position === 'relatif' ? `${s.cote === 'avant' ? 'Avant' : 'Après'} « ${trSecE(s.reference)} »` : trSecE((TR_SEC_POSITIONS.find(p => p[0] === s.section_position) || [0, s.section_position])[1]);
  return `<div class="trsec-barre"><div class="trsec-pills">${pill('toutes', 'Toutes')}${pill('publiee', 'Publiées')}${pill('brouillon', 'Brouillons')}${pill('desactivee', 'Désactivées')}</div>
    <div class="trsec-pills"><button type="button" class="tr-admin-btn" onclick="trSecNouvelle('code')">+ Section code</button><button type="button" class="tr-admin-btn" onclick="trSecNouvelle('visuel')">+ Section visuelle</button><button type="button" class="tr-admin-btn tr-admin-btn-light" onclick="trSec.vue='bibliotheque';trSecCharger()">Bibliothèque</button></div></div>
    ${trAdminPanel('Sections', l.length ? `<div class="tr-admin-table-wrap"><table class="trlab-table tr-admin-table"><thead><tr><th>Nom</th><th>Type</th><th>Emplacement</th><th>Portée</th><th>État</th><th>Dernière modification</th><th>Actions</th></tr></thead><tbody>
      ${l.map(s => { const e = TR_SEC_ETATS[s.statut] || [s.statut, '']; return `<tr><td data-l="Nom"><button type="button" class="tr-admin-inline-link" onclick="trSecOuvrir('${s.id}')">${trSecE(s.nom)}</button>${s.a_brouillon && s.statut === 'publiee' ? ' <span class="trsec-chip">modifs non publiées</span>' : ''}</td>
        <td data-l="Type">${trSecE(TR_SEC_TYPES[s.type] || s.type)}</td><td data-l="Emplacement">${pos(s)}</td>
        <td data-l="Portée">${s.portee === 'globale' ? 'Tous les sites' : `Ciblée (${(s.restaurants || []).length})`}</td><td data-l="État"><span class="trsec-chip ${e[1]}">${e[0]}</span></td>
        <td data-l="Modifiée">${trSecE(new Date(s.maj_le).toLocaleString('fr-FR', {dateStyle: 'short', timeStyle: 'short'}))}</td>
        <td data-l="Actions" style="white-space:nowrap"><button type="button" class="trsec-mini" onclick="trSecOuvrir('${s.id}')">Modifier</button>
          ${s.statut === 'publiee' ? `<button type="button" class="trsec-mini" onclick="trSecAction('${s.id}','desactiver')">Désactiver</button>` : s.statut === 'desactivee' ? `<button type="button" class="trsec-mini" onclick="trSecAction('${s.id}','reactiver')">Réactiver</button>` : `<button type="button" class="trsec-mini" onclick="trSecAction('${s.id}','publier')">Publier</button>`}
          <button type="button" class="trsec-mini" onclick="trSecAction('${s.id}','dupliquer')">Dupliquer</button>${s.statut !== 'publiee' ? `<button type="button" class="trsec-mini" onclick="trSecAction('${s.id}','supprimer')">Supprimer</button>` : ''}</td></tr>`; }).join('')}</tbody></table></div>`
      : `<div class="tr-admin-empty">Aucune section${trSec.filtre !== 'toutes' ? ' dans ce filtre' : ''}. Créez-en une ou partez d’un modèle de la bibliothèque.</div>`, 'Une section n’apparaît sur les sites qu’une fois publiée ; un brouillon modifié ne remplace la version en ligne qu’à la publication suivante.')}`;
}
function trSecBibliotheque() {
  const perso = trSec.liste.filter(s => s.est_modele);
  return `<div class="trsec-barre"><button type="button" class="tr-admin-btn tr-admin-btn-light" onclick="trSec.vue='liste';trSecCharger()">← Retour aux sections</button></div>
    ${TR_SEC_CATEGORIES.filter(c => TR_SEC_MODELES.some(m => m.categorie === c)).map(c => trAdminPanel(c, `<div class="trsec-modeles">${TR_SEC_MODELES.map((m, i) => m.categorie !== c ? '' : `<article class="trsec-modele"><div class="vue"><div>${window.TRS ? TRS.rendreHtml({id: 'modele-' + i, type: m.type, contenu: m.contenu}) : ''}</div></div>
      <footer><span><strong>${trSecE(m.nom)}</strong><br><small>${TR_SEC_TYPES[m.type]}</small></span><button type="button" class="tr-admin-btn" onclick="trSecDepuisModele(${i})">Utiliser</button></footer></article>`).join('')}</div>`)).join('')}
    ${perso.length ? trAdminPanel('Modèles enregistrés', `<ul>${perso.map(s => `<li><button type="button" class="tr-admin-inline-link" onclick="trSecAction('${s.id}','dupliquer')">${trSecE(s.nom)}</button> — utiliser (crée une copie)</li>`).join('')}</ul>`) : ''}`;
}

/* ---------- éditeur ---------- */
function trSecVide(type) {
  return {id: null, nom: type === 'code' ? 'Nouvelle section code' : 'Nouvelle section visuelle', type, categorie: '', statut: 'brouillon', portee: 'globale', restaurants: [], noms: {}, section_position: 'avant_pied', reference: '', cote: 'apres', ordre: 0, versions: [], maj_le: null,
    contenu: type === 'code' ? {html: '<section class="bloc">\n  <h2>Bienvenue chez {{restaurant.nom}}</h2>\n  <p>Votre texte ici.</p>\n</section>', css: '.bloc{padding:32px 16px;text-align:center;font-family:system-ui}', js: '', hauteur: 160}
      : {fond: '#ffffff', couleur: '#1f2330', accent: '#c46a17', alignement: 'center', marge: 32, blocs: [{type: 'titre', niveau: 2, texte: 'Titre de la section'}, {type: 'texte', texte: 'Votre texte ici.'}]}};
}
function trSecNouvelle(type) { trSec.ed = trSecVide(type); trSec.vue = 'editeur'; trSec.modifie = true; trSec.onglet = 'html'; trSecCharger(); }
function trSecDepuisModele(i) { const m = TR_SEC_MODELES[i]; trSec.ed = Object.assign(trSecVide(m.type), {nom: m.nom, categorie: m.categorie, contenu: JSON.parse(JSON.stringify(m.contenu))}); trSec.vue = 'editeur'; trSec.modifie = true; trSecCharger(); }
async function trSecOuvrir(id) {
  try {
    const s = await trSecRpc('tr_admin_sections_lister', {p_section: id});
    const noms = {}; (s.noms_restaurants || []).forEach(r => { noms[r.id] = r.nom; });
    trSec.ed = Object.assign({}, s, {noms, reference: s.reference || '', contenu: s.contenu || {}}); trSec.vue = 'editeur'; trSec.modifie = false; trSec.onglet = 'html'; trSecCharger();
  } catch (e) { trSecToast(e.message, true); }
}
function trSecEditeurHtml() {
  const s = trSec.ed, e = TR_SEC_ETATS[s.statut] || ['', ''];
  const opt = (v, l, cur) => `<option value="${v}" ${v === cur ? 'selected' : ''}>${trSecE(l)}</option>`;
  const larg = {ordinateur: '100%', tablette: '820px', telephone: '390px'}[trSec.appareil];
  return `<div class="trsec-barre"><div class="trsec-pills"><button type="button" class="tr-admin-btn tr-admin-btn-light" onclick="trSecQuitter()">← Sections</button>
      <input aria-label="Nom de la section" value="${trSecE(s.nom)}" maxlength="80" oninput="trSec.ed.nom=this.value;trSecSale()" style="font:inherit;font-weight:700;padding:7px 10px;border-radius:9px;border:1px solid var(--tr-admin-line,#d8d8d8);min-width:220px">
      <span class="trsec-chip ${e[1]}">${e[0] || 'Nouvelle'}</span><span id="trSecSale" class="trsec-chip" ${trSec.modifie ? '' : 'hidden'}>non enregistré</span></div>
    <div class="trsec-pills"><button type="button" class="tr-admin-btn tr-admin-btn-light" onclick="trSecEnregistrer()">Enregistrer le brouillon</button>
      <button type="button" class="tr-admin-btn" onclick="trSecPublier()">Publier</button>${s.id && s.statut === 'publiee' ? `<button type="button" class="tr-admin-btn tr-admin-btn-light" onclick="trSecAction('${s.id}','desactiver')">Désactiver</button>` : ''}</div></div>
  <div class="trsec-ed"><aside class="trsec-panneau">
    <label>Catégorie<select onchange="trSec.ed.categorie=this.value;trSecSale()">${opt('', '—', s.categorie || '')}${TR_SEC_CATEGORIES.map(c => opt(c, c, s.categorie)).join('')}</select></label>
    <label>Emplacement<select onchange="trSec.ed.section_position=this.value;trSecSale();trSecCharger()">${TR_SEC_POSITIONS.map(p => opt(p[0], p[1], s.section_position)).join('')}</select></label>
    ${s.section_position === 'relatif' ? `<label>Section repère (ancre ou identifiant)<input value="${trSecE(s.reference)}" placeholder="ex. menu" pattern="[a-z0-9_-]{2,40}" oninput="trSec.ed.reference=this.value.trim().toLowerCase();trSecSale()"></label>
      <label>Position<select onchange="trSec.ed.cote=this.value;trSecSale()">${opt('avant', 'Avant la section repère', s.cote)}${opt('apres', 'Après la section repère', s.cote)}</select></label>` : ''}
    <label>Ordre (plusieurs sections au même endroit)<input type="number" min="-100" max="100" value="${Number(s.ordre) || 0}" oninput="trSec.ed.ordre=Number(this.value)||0;trSecSale()"></label>
    <label>Portée<select onchange="trSec.ed.portee=this.value;trSecSale();trSecCharger()">${opt('globale', 'Tous les sites restaurants', s.portee)}${opt('ciblee', 'Restaurants choisis uniquement', s.portee)}</select></label>
    ${s.portee === 'ciblee' ? `<div><div style="display:flex;flex-wrap:wrap;gap:5px;margin-bottom:6px">${(s.restaurants || []).map(id => `<span class="trsec-chip">${trSecE(s.noms[id] || id.slice(0, 8))} <button type="button" class="trsec-mini" style="padding:0 4px" aria-label="Retirer" onclick="trSecRetirerResto('${id}')">×</button></span>`).join('') || '<small>Aucun restaurant choisi.</small>'}</div>
      <label>Ajouter un restaurant<input placeholder="Rechercher par nom" oninput="trSecChercherResto(this.value)"></label><div id="trSecRech"></div></div>` : ''}
    ${s.type === 'visuel' ? trSecReglagesVisuels(s.contenu) : `<label>Hauteur initiale (px, ajustée automatiquement)<input type="number" min="40" max="3000" value="${Number(s.contenu.hauteur) || 160}" oninput="trSec.ed.contenu.hauteur=Number(this.value)||160;trSecSale();trSecApercu()"></label>`}
    ${s.id ? `<details><summary style="cursor:pointer;font-weight:700;font-size:13px">Historique (${(s.versions || []).length})</summary>${(s.versions || []).map(v => `<div style="display:flex;justify-content:space-between;gap:6px;font-size:12px;margin-top:6px"><span>${trSecE(new Date(v.cree_le).toLocaleString('fr-FR', {dateStyle: 'short', timeStyle: 'short'}))} · ${trSecE(v.motif || '')}</span><button type="button" class="trsec-mini" onclick="trSecAction('${s.id}','restaurer',${Number(v.id)})">Restaurer</button></div>`).join('')}</details>` : ''}
    <p style="font-size:12px;opacity:.75;margin:0">Variables : {{restaurant.nom}}, {{restaurant.telephone}}, {{restaurant.ville}}, {{annee}}. Images et vidéos : adresses https (bibliothèque de médias), jamais collées dans le code.</p>
  </aside>
  <div style="display:grid;gap:10px;min-width:0">${s.type === 'code' ? `<div class="trsec-split"><div class="trsec-code"><div class="trsec-pills" style="margin-bottom:6px">${['html', 'css', 'js'].map(k => `<button type="button" class="trsec-pill" aria-pressed="${trSec.onglet === k}" onclick="trSec.onglet='${k}';trSecCharger()">${k.toUpperCase()}</button>`).join('')}</div>
      <textarea id="trSecCode" spellcheck="false" aria-label="Code ${trSec.onglet.toUpperCase()}" oninput="trSec.ed.contenu[trSec.onglet]=this.value;trSecSale();trSecApercuDiffere()" onkeydown="trSecTab(event)">${trSecE(s.contenu[trSec.onglet] || '')}</textarea></div>${trSecCadreApercu(larg)}</div>`
    : `<div class="trsec-split"><div class="trsec-panneau">${trSecBlocsHtml(s.contenu)}</div>${trSecCadreApercu(larg)}</div>`}</div></div>`;
}
function trSecCadreApercu(larg) {
  return `<div style="display:grid;gap:6px;min-width:0"><div class="trsec-pills">${[['ordinateur', 'Ordinateur'], ['tablette', 'Tablette'], ['telephone', 'Téléphone']].map(([k, l]) => `<button type="button" class="trsec-pill" aria-pressed="${trSec.appareil === k}" onclick="trSec.appareil='${k}';trSecCharger()">${l}</button>`).join('')}</div>
    <div class="trsec-apercu"><div class="trsec-scene" id="trSecScene" style="width:${larg};max-width:100%"></div></div></div>`;
}
function trSecReglagesVisuels(c) {
  return `<label>Fond<input type="color" value="${/^#[0-9a-f]{6}$/i.test(c.fond || '') ? c.fond : '#ffffff'}" oninput="trSec.ed.contenu.fond=this.value;trSecSale();trSecApercu()"></label>
    <label>Texte<input type="color" value="${/^#[0-9a-f]{6}$/i.test(c.couleur || '') ? c.couleur : '#1f2330'}" oninput="trSec.ed.contenu.couleur=this.value;trSecSale();trSecApercu()"></label>
    <label>Accent (boutons)<input type="color" value="${/^#[0-9a-f]{6}$/i.test(c.accent || '') ? c.accent : '#c46a17'}" oninput="trSec.ed.contenu.accent=this.value;trSecSale();trSecApercu()"></label>
    <label>Alignement<select onchange="trSec.ed.contenu.alignement=this.value;trSecSale();trSecApercu()">${[['left', 'Gauche'], ['center', 'Centré'], ['right', 'Droite']].map(([v, l]) => `<option value="${v}" ${c.alignement === v ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
    <label>Marge verticale (px)<input type="number" min="0" max="120" value="${Number(c.marge) || 0}" oninput="trSec.ed.contenu.marge=Number(this.value)||0;trSecSale();trSecApercu()"></label>`;
}
const TR_SEC_BLOCS = {titre: 'Titre', texte: 'Texte', image: 'Image', bouton: 'Bouton', video: 'Vidéo', espace: 'Espace'};
function trSecBlocsHtml(c) {
  const b = c.blocs || [];
  const champ = (i, k, lib, type, extra) => `<label>${lib}${type === 'zone' ? `<textarea rows="3" oninput="trSecBloc(${i},'${k}',this.value)">${trSecE(b[i][k] || '')}</textarea>` : `<input ${type ? `type="${type}"` : ''} ${extra || ''} value="${trSecE(b[i][k] == null ? '' : b[i][k])}" oninput="trSecBloc(${i},'${k}',this.${type === 'checkbox' ? 'checked' : 'value'})">`}</label>`;
  return `<div class="trsec-pills">${Object.entries(TR_SEC_BLOCS).map(([t, l]) => `<button type="button" class="trsec-mini" onclick="trSecAjouterBloc('${t}')">+ ${l}</button>`).join('')}</div>
    ${b.map((x, i) => `<div class="trsec-bloc"><header><span>${i + 1}. ${TR_SEC_BLOCS[x.type] || x.type}</span><span><button type="button" class="trsec-mini" ${i ? '' : 'disabled'} onclick="trSecDeplacerBloc(${i},-1)" aria-label="Monter">↑</button> <button type="button" class="trsec-mini" ${i < b.length - 1 ? '' : 'disabled'} onclick="trSecDeplacerBloc(${i},1)" aria-label="Descendre">↓</button> <button type="button" class="trsec-mini" onclick="trSecSupprimerBloc(${i})" aria-label="Supprimer">✕</button></span></header>
      ${x.type === 'titre' ? champ(i, 'texte', 'Texte') + `<label>Niveau<select onchange="trSecBloc(${i},'niveau',Number(this.value))">${[1, 2, 3, 4].map(n => `<option ${Number(x.niveau) === n ? 'selected' : ''}>${n}</option>`).join('')}</select></label>`
      : x.type === 'texte' ? champ(i, 'texte', 'Texte', 'zone')
      : x.type === 'image' ? champ(i, 'url', 'Adresse https de l’image', 'url') + champ(i, 'alt', 'Description (accessibilité)')
      : x.type === 'bouton' ? champ(i, 'texte', 'Libellé') + champ(i, 'lien', 'Lien (https://…, #menu, tel:…)')
      : x.type === 'video' ? champ(i, 'url', 'Adresse https du fichier vidéo (.mp4 / .webm)', 'url') + champ(i, 'affiche', 'Image d’affiche (https)', 'url') + `<label style="display:flex;gap:6px;align-items:center"><input type="checkbox" ${x.lecture_auto !== false ? 'checked' : ''} onchange="trSecBloc(${i},'lecture_auto',this.checked)"> Lecture automatique (muette, en boucle, désactivée si « mouvement réduit »)</label>`
      : x.type === 'espace' ? champ(i, 'hauteur', 'Hauteur (px)', 'number', 'min="4" max="200"') : ''}</div>`).join('') || '<small>Ajoutez un premier bloc.</small>'}`;
}
function trSecBloc(i, k, v) { trSec.ed.contenu.blocs[i][k] = k === 'hauteur' ? Number(v) || 24 : v; trSecSale(); trSecApercuDiffere(); }
function trSecAjouterBloc(t) { const d = {titre: {texte: 'Titre', niveau: 2}, texte: {texte: 'Texte'}, image: {url: '', alt: ''}, bouton: {texte: 'Découvrir', lien: '#menu'}, video: {url: '', lecture_auto: true}, espace: {hauteur: 24}}[t]; (trSec.ed.contenu.blocs = trSec.ed.contenu.blocs || []).push(Object.assign({type: t}, d)); trSecSale(); trSecCharger(); }
function trSecDeplacerBloc(i, s) { const b = trSec.ed.contenu.blocs, j = i + s; if (j < 0 || j >= b.length) return; [b[i], b[j]] = [b[j], b[i]]; trSecSale(); trSecCharger(); }
function trSecSupprimerBloc(i) { trSec.ed.contenu.blocs.splice(i, 1); trSecSale(); trSecCharger(); }
function trSecTab(e) { if (e.key === 'Tab' && !e.shiftKey) { e.preventDefault(); const t = e.target, a = t.selectionStart; t.setRangeText('  ', a, t.selectionEnd, 'end'); t.dispatchEvent(new Event('input')); } if ((e.ctrlKey || e.metaKey) && e.key === 's') { e.preventDefault(); trSecEnregistrer(); } }
function trSecSale() { trSec.modifie = true; const el = document.getElementById('trSecSale'); if (el) el.hidden = false; }
let trSecMinuterie = 0;
function trSecApercuDiffere() { clearTimeout(trSecMinuterie); trSecMinuterie = setTimeout(trSecApercu, 350); }
function trSecApercu() {
  const sc = document.getElementById('trSecScene'); if (!sc || !window.TRS) return;
  TRS.styles(); sc.innerHTML = TRS.rendreHtml({id: trSec.ed.id || 'apercu', type: trSec.ed.type, contenu: trSec.ed.contenu});
}
async function trSecChercherResto(q) {
  const box = document.getElementById('trSecRech'); if (!box) return;
  if (String(q || '').trim().length < 2) { box.innerHTML = ''; return; }
  try {
    const r = await trSecRpc('tr_admin_theme_restaurants', {p_recherche: q, p_taille: 8});
    box.innerHTML = (r.lignes || []).map(x => `<button type="button" class="trsec-mini" style="display:block;width:100%;text-align:left;margin-top:4px" onclick="trSecAjouterResto('${trSecE(x.id)}','${trSecE(String(x.nom || '').replace(/'/g, ''))}')">${trSecE(x.nom)}</button>`).join('') || '<small>Aucun restaurant.</small>';
  } catch (e) { box.innerHTML = `<small>${trSecE(e.message)}</small>`; }
}
function trSecAjouterResto(id, nom) { const s = trSec.ed; if (!s.restaurants.includes(id)) s.restaurants.push(id); s.noms[id] = nom; trSecSale(); trSecCharger(); }
function trSecRetirerResto(id) { trSec.ed.restaurants = trSec.ed.restaurants.filter(x => x !== id); trSecSale(); trSecCharger(); }
function trSecValeurs() {
  const s = trSec.ed;
  return {nom: s.nom, type: s.type, categorie: s.categorie || null, contenu: s.contenu, section_position: s.section_position, reference: s.section_position === 'relatif' ? s.reference : null, cote: s.cote, ordre: Number(s.ordre) || 0,
    portee: s.portee, restaurants: s.portee === 'ciblee' ? s.restaurants : [], ...(s.maj_le ? {maj_le_lu: s.maj_le} : {})};
}
async function trSecEnregistrer(silencieux) {
  try {
    const r = await trSecRpc('tr_admin_section_enregistrer', {p_id: trSec.ed.id, p_valeurs: trSecValeurs()});
    const detail = await trSecRpc('tr_admin_sections_lister', {p_section: r.id});
    trSec.ed = Object.assign({}, detail, {noms: trSec.ed.noms, reference: detail.reference || '', contenu: detail.contenu || {}});
    trSec.modifie = false; if (!silencieux) trSecToast('Brouillon enregistré. Il n’est pas visible sur les sites tant qu’il n’est pas publié.'); trSecCharger();
    return true;
  } catch (e) { trSecToast(e.code === '40001' ? e.message : 'Enregistrement impossible : ' + e.message, true); return false; }
}
async function trSecPublier() {
  const s = trSec.ed, cible = s.portee === 'globale' ? 'TOUS les sites restaurants' : `${s.restaurants.length} restaurant(s) choisi(s)`;
  if (!confirm(`Publier « ${s.nom} » ?\n\nElle apparaîtra immédiatement sur ${cible}, emplacement : ${(TR_SEC_POSITIONS.find(p => p[0] === s.section_position) || [0, ''])[1]}.\nVous pourrez la désactiver à tout moment.`)) return;
  if ((trSec.modifie || !s.id) && !(await trSecEnregistrer(true))) return;
  await trSecAction(trSec.ed.id, 'publier', null, true);
}
async function trSecAction(id, action, version, sansConfirmation) {
  const textes = {supprimer: 'Supprimer définitivement cette section (non publiée) ? Une copie reste dans le journal.', desactiver: 'Retirer cette section de tous les sites ? Elle reste disponible et réactivable.', restaurer: 'Restaurer cette version dans le brouillon ? L’état actuel est sauvegardé dans l’historique.', publier: 'Publier cette section maintenant ?'};
  if (!sansConfirmation && textes[action] && !confirm(textes[action])) return;
  try {
    const r = await trSecRpc('tr_admin_section_action', {p_id: id, p_action: action, p_version: version == null ? null : version});
    trSecToast({publier: 'Section publiée.', desactiver: 'Section désactivée : retirée des sites.', reactiver: 'Section réactivée.', dupliquer: 'Copie créée (brouillon).', restaurer: 'Version restaurée dans le brouillon.', supprimer: 'Section supprimée.'}[action] || 'Fait.');
    if (action === 'dupliquer') return trSecOuvrir(r.id);
    if (trSec.vue === 'editeur' && action !== 'supprimer') return trSecOuvrir(id);
    trSec.vue = 'liste'; trSecCharger();
  } catch (e) { trSecToast(e.message, true); }
}
function trSecQuitter() { if (trSec.modifie && !confirm('Quitter sans enregistrer les modifications ?')) return; trSec.vue = 'liste'; trSec.ed = null; trSec.modifie = false; trSecCharger(); }
