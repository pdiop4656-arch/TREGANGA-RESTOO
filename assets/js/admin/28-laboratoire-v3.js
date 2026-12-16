/* TerangaResto — LABORATOIRE DE THÈMES v3 (administration privée uniquement).
   Accueil du Studio, aperçus réels des thèmes, bibliothèque visuelle (thèmes, sections, produits réels, icônes,
   typographies, animations, boutons, médias, créations, palettes), Classement, Tarifs et accès, Paramètres avancés
   en panneaux horizontaux. Toutes les lectures et écritures passent par les fonctions tr_admin_theme_* de la base,
   qui refusent tout compte qui n'est pas administrateur de la plateforme. Rien n'est exécuté depuis un thème. */
'use strict';

const trV3 = {defs: {}, themes: [], sel: new Set(), obs: null, icones: null,
  ico: {q: '', cat: '', couleur: '#1f2330', taille: 34, graisse: 'solid', favoris: false},
  typo: {fontHeading: 'Playfair Display', fontBody: 'Manrope', fontButton: 'Manrope', tailleTexte: 16, interligne: 1.6, graisseTitres: 700, espacementTitres: 0, alignement: 'left', casseBoutons: 'none'},
  produitsStyle: 'carte'};

function trV3Styles() {
  if (document.getElementById('trV3Styles')) return;
  const s = document.createElement('style'); s.id = 'trV3Styles';
  s.textContent = `
  .trv3-entete{display:flex;justify-content:space-between;align-items:flex-end;gap:12px;flex-wrap:wrap;margin:4px 0 14px}
  .trv3-entete h2{margin:0;font-size:20px}.trv3-entete p{margin:4px 0 0;color:#6b7280;font-size:13px;max-width:720px}
  .trv3-themes{display:grid;grid-template-columns:repeat(auto-fill,minmax(440px,1fr));gap:16px}
  .trv3-theme{display:grid;grid-template-columns:minmax(0,1.15fr) minmax(0,1fr);border:1px solid #ececec;border-radius:16px;overflow:hidden;background:#fff;box-shadow:0 1px 2px rgba(0,0,0,.04);transition:box-shadow .2s,transform .2s}
  .trv3-theme:hover{box-shadow:0 10px 28px rgba(0,0,0,.09);transform:translateY(-1px)}
  .trv3-apercu{position:relative;aspect-ratio:16/11;overflow:hidden;background:#f1efe9;cursor:zoom-in}
  .trv3-apercu .chargement{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;color:#a8a29e;font-size:12px}
  .trv3-theme .infos{padding:14px 14px 12px;display:flex;flex-direction:column;gap:6px;min-width:0}
  .trv3-theme .infos strong{font-size:15px}.trv3-theme .infos p{margin:0;font-size:12px;color:#6b7280;display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden}
  .trv3-theme .meta{font-size:11.5px;color:#6b7280}.trv3-theme .actions{margin-top:auto;display:flex;flex-wrap:wrap;gap:6px}
  .trv3-theme .actions .tr-admin-btn{padding:6px 10px;font-size:12px}
  .trv3-rangees{display:flex;flex-direction:column;gap:14px}
  .trv3-rangee{display:grid;grid-template-columns:260px minmax(0,1fr);gap:16px;border:1px solid #ececec;border-radius:18px;background:#fff;padding:14px;align-items:stretch;cursor:pointer;text-align:left;font:inherit;color:inherit;transition:box-shadow .2s}
  .trv3-rangee:hover{box-shadow:0 10px 26px rgba(0,0,0,.08)}
  .trv3-rangee .tete{display:flex;flex-direction:column;gap:6px}.trv3-rangee .tete .ic{width:42px;height:42px;border-radius:12px;display:flex;align-items:center;justify-content:center;color:#fff;background:var(--c);font-size:18px}
  .trv3-rangee .tete strong{font-size:16px}.trv3-rangee .tete small{color:#6b7280;font-size:12px;line-height:1.45}.trv3-rangee .tete .nb{margin-top:auto;font-weight:800;color:var(--c);font-size:13px}
  .trv3-bande{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:10px;min-width:0}
  .trv3-bande>div{border-radius:12px;overflow:hidden;background:#f6f4ef;aspect-ratio:16/10;position:relative;display:flex;align-items:center;justify-content:center;color:#a8a29e}
  .trv3-bande img{width:100%;height:100%;object-fit:cover}
  .trv3-h{display:grid;grid-template-columns:repeat(auto-fit,minmax(250px,1fr));gap:12px;margin-bottom:6px}
  .trv3-hp{border:1px solid #ececec;border-radius:14px;background:#fff;padding:12px 14px;display:flex;flex-direction:column;gap:6px;min-width:0}
  .trv3-hp h4{margin:0;font-size:14px;display:flex;justify-content:space-between;gap:8px;align-items:center}
  .trv3-hp .expl{font-size:12px;color:#4b5563;margin:0}.trv3-hp .cons{font-size:11.5px;color:#6b7280;margin:0;border-top:1px dashed #e5e7eb;padding-top:6px}
  .trv3-hp .regl{display:flex;gap:6px;align-items:center;flex-wrap:wrap}.trv3-hp.bloque{background:#fafafa}
  .trv3-groupe-titre{font-size:12px;font-weight:800;letter-spacing:.06em;text-transform:uppercase;color:#9a6b12;margin:16px 0 8px}
  .trv3-bascule{position:relative;width:42px;height:24px;flex:none}.trv3-bascule input{opacity:0;width:0;height:0}
  .trv3-bascule span{position:absolute;inset:0;border-radius:999px;background:#d1d5db;transition:.2s;cursor:pointer}.trv3-bascule span::after{content:'';position:absolute;left:3px;top:3px;width:18px;height:18px;border-radius:50%;background:#fff;transition:.2s;box-shadow:0 1px 2px rgba(0,0,0,.2)}
  .trv3-bascule input:checked+span{background:#16a34a}.trv3-bascule input:checked+span::after{transform:translateX(18px)}.trv3-bascule input:disabled+span{opacity:.5;cursor:not-allowed}
  .trv3-cartes-ordre{display:grid;grid-template-columns:repeat(auto-fill,minmax(210px,1fr));gap:12px;list-style:none;margin:0;padding:0}
  .trv3-cartes-ordre li{border:1px solid #ececec;border-radius:14px;background:#fff;overflow:hidden;cursor:grab;display:flex;flex-direction:column}
  .trv3-cartes-ordre li .trv3-apercu{aspect-ratio:16/10;cursor:grab}.trv3-cartes-ordre li .bas{padding:8px 10px;display:flex;gap:6px;align-items:center;font-size:12.5px}
  .trv3-cartes-ordre li .rang{font-weight:800;color:#9a6b12;min-width:20px}.trv3-cartes-ordre li.glisse{opacity:.4}
  .trv3-ress{display:grid;grid-template-columns:repeat(auto-fill,minmax(330px,1fr));gap:14px}
  .trv3-ress article{display:grid;grid-template-columns:150px minmax(0,1fr);border:1px solid #ececec;border-radius:14px;overflow:hidden;background:#fff;position:relative}
  .trv3-ress article.sel{outline:2px solid #c9962f;outline-offset:-2px}
  .trv3-ress .vis{background:#f6f4ef;min-height:120px;position:relative;overflow:hidden;display:flex;align-items:center;justify-content:center}
  .trv3-ress .vis img{width:100%;height:100%;object-fit:cover;position:absolute;inset:0}
  .trv3-ress .corps{padding:10px 12px;display:flex;flex-direction:column;gap:4px;min-width:0}.trv3-ress .corps strong{font-size:13.5px}
  .trv3-ress .corps small{color:#6b7280;font-size:11px}.trv3-ress .corps p{margin:0;font-size:11.5px;color:#4b5563}
  .trv3-ress .outils{display:flex;flex-wrap:wrap;gap:4px;margin-top:auto}.trv3-ress .outils .tr-admin-btn{padding:4px 8px;font-size:11.5px}
  .trv3-ress .coche{position:absolute;top:8px;left:8px;z-index:2;width:18px;height:18px}
  .trv3-lot{position:sticky;top:0;z-index:5;display:flex;gap:8px;align-items:center;flex-wrap:wrap;background:#1f2330;color:#fff;border-radius:12px;padding:8px 12px;margin-bottom:10px}
  .trv3-lot .tr-admin-btn{padding:5px 10px;font-size:12px}
  .trv3-icones{display:grid;grid-template-columns:repeat(auto-fill,minmax(112px,1fr));gap:8px}
  .trv3-icones button{border:1px solid #ececec;background:#fff;border-radius:12px;padding:12px 4px 8px;display:flex;flex-direction:column;align-items:center;gap:8px;cursor:pointer;font:inherit;position:relative;min-height:104px}
  .trv3-icones button:hover{border-color:#c9962f}.trv3-icones button small{font-size:10.5px;color:#6b7280;word-break:break-all;text-align:center}
  .trv3-icones button .fav{position:absolute;top:4px;right:6px;color:#c9962f;font-size:12px}
  .trv3-typos{display:grid;grid-template-columns:repeat(auto-fill,minmax(360px,1fr));gap:14px}
  .trv3-typo{border:1px solid #ececec;border-radius:14px;background:#fff;padding:16px;display:flex;flex-direction:column;gap:8px}
  .trv3-typo .h{font-size:28px;line-height:1.15}.trv3-typo .b{font-size:14px;color:#4b5563}
  .trv3-typo .btn{align-self:flex-start;background:#1f2330;color:#fff;border-radius:999px;padding:8px 16px;font-size:13px}
  .trv3-anims{display:grid;grid-template-columns:repeat(auto-fill,minmax(220px,1fr));gap:12px}
  .trv3-anim{border:1px solid #ececec;border-radius:14px;background:#fff;overflow:hidden}
  .trv3-anim .scene{height:120px;background:#f6f4ef;display:flex;align-items:center;justify-content:center;overflow:hidden}
  .trv3-anim .scene>div{width:86px;height:56px;border-radius:12px;background:linear-gradient(135deg,#c9962f,#e9b949);box-shadow:0 6px 16px rgba(201,150,47,.35)}
  .trv3-anim .bas{padding:8px 10px;display:flex;justify-content:space-between;gap:6px;align-items:center;font-size:12.5px}
  .trv3-produits-styles{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:8px;margin-bottom:10px}
  .trv3-produits-styles button{border:1px solid #e5e7eb;border-radius:10px;background:#fff;padding:8px;font:inherit;font-size:12px;cursor:pointer}
  .trv3-produits-styles button.actif{border-color:#1f2330;background:#1f2330;color:#fff}
  .trlab-depart{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:8px}
  .trlab-depart label{border:1px solid #e5e7eb;border-radius:12px;padding:12px;display:flex;flex-direction:column;gap:6px;cursor:pointer;background:#fff}
  .trlab-depart label.actif{border-color:#c9962f;box-shadow:0 0 0 2px rgba(201,150,47,.25)}.trlab-depart input{position:absolute;opacity:0}
  .trlab-depart i{font-size:20px;color:#9a6b12}.trlab-depart small{color:#6b7280;font-size:11.5px;line-height:1.4}
  @media (max-width:900px){.trv3-theme{grid-template-columns:1fr}.trv3-rangee{grid-template-columns:1fr}.trv3-bande{grid-template-columns:repeat(2,minmax(0,1fr))}.trlab-depart{grid-template-columns:1fr 1fr}.trv3-themes{grid-template-columns:1fr}.trv3-ress article{grid-template-columns:110px minmax(0,1fr)}}`;
  document.head.appendChild(s);
}
const trV3E = v => trLabE(v);
const trV3Bascule = (actif, onchange, desactive, libelle) => `<label class="trv3-bascule" title="${trV3E(libelle || '')}"><input type="checkbox" aria-label="${trV3E(libelle || '')}" ${actif ? 'checked' : ''} ${desactive ? 'disabled' : ''} onchange="${onchange}"><span></span></label>`;
function trV3Panneau(titre, expl, etat, reglage, cons, bloque) {
  return `<section class="trv3-hp ${bloque ? 'bloque' : ''}"><h4><span>${trV3E(titre)}</span>${etat || ''}</h4><p class="expl">${expl}</p><div class="regl">${reglage || ''}</div>${cons ? `<p class="cons"><strong>Conséquence :</strong> ${cons}</p>` : ''}</section>`;
}

/* ---------- rendu réel en miniature (ombre isolée, moteur public, données de démonstration ou réelles) ---------- */
function trV3Rendu(div, sections, def, largeur, donnees, css) {
  const ombre = div.shadowRoot || div.attachShadow({mode: 'open'}); ombre.innerHTML = '';
  const lk = document.querySelector('link[href*="icones.css"]'); if (lk) ombre.appendChild(lk.cloneNode());
  const L = largeur || 1280, t = (def && def.tokens) || {};
  const cadre = document.createElement('div');
  cadre.style.cssText = `width:${L}px;transform-origin:top left;pointer-events:none;background:${/^#[0-9a-f]{6}$/i.test(t.lightBg || '') ? t.lightBg : '#fff'};font-family:'Manrope',system-ui,sans-serif`;
  const hote = document.createElement('div'); hote.id = 'trbPage'; cadre.appendChild(hote); ombre.appendChild(cadre);
  try {
    if (typeof trThemeChargerPolices === 'function') trThemeChargerPolices([t.fontHeading, t.fontBody, t.fontButton].filter(Boolean));
    TRB.rendre(Object.assign({schema: 2, tokens: t}, def || {}, {pages: [{id: 'v3', nom: 'v3', chemin: '', sections}]}), hote, {editeur: false, donnees: donnees || 'demo', sansNavigation: true});
  } catch (e) { hote.textContent = e.message; }
  const st = document.createElement('style');
  st.textContent = '#trbPage .trb-a-attente,#trbPage .trb-p-app{opacity:1!important;transform:none!important}#trbPage .trb-entete-collant{position:relative!important}' + (css ? TRB.confiner(css, '#trbPage') : '');
  ombre.appendChild(st);
  const k = (div.clientWidth || 300) / L; cadre.style.transform = `scale(${k})`;
}
async function trV3Definition(t) {
  const v = t.version_brouillon || t.version_test || t.version_publiee; if (!v) return null;
  if (!trV3.defs[v.id]) trV3.defs[v.id] = trLabRpc('tr_admin_theme_definition', {p_version: v.id}).catch(() => null);
  return trV3.defs[v.id];
}
function trV3ApercuTheme(t) { return `<div class="trv3-apercu" data-v3-theme="${t.id}" onclick="trLabV3Apercu('${t.id}')" title="Voir le site complet"><span class="chargement">Aperçu en cours…</span></div>`; }
async function trV3DessinerTheme(el) {
  const t = trV3.themes.find(x => x.id === el.dataset.v3Theme); if (!t) return;
  const v = await trV3Definition(t);
  if (!v || !v.definition) { el.innerHTML = '<span class="chargement">Aucune version enregistrée</span>'; return; }
  const d = v.definition;
  if (Array.isArray(d.pages)) {
    const secs = (d.pages[0] || {}).sections || [];
    if (!secs.length) { el.innerHTML = '<span class="chargement">Page vide — à construire dans le Studio</span>'; return; }
    trV3Rendu(el, secs, d, 1280, 'demo', v.css);
  } else if (d.page && Array.isArray(d.page.sections)) trV3Rendu(el, d.page.sections, d, 1280, 'demo', v.css);
  else el.innerHTML = trThemeVignette(d, {rayon: '0'});
}
async function trLabV3MiniaturesThemes() {
  const els = [...document.querySelectorAll('[data-v3-theme]:not([data-v3-fait])')]; if (!els.length) return;
  await trThemeChargerRendu();
  const faire = el => { el.setAttribute('data-v3-fait', '1'); void trV3DessinerTheme(el); };
  if (!('IntersectionObserver' in window)) { els.forEach(faire); return; }
  if (trV3.obs) trV3.obs.disconnect();
  trV3.obs = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { trV3.obs.unobserve(e.target); faire(e.target); } }), {rootMargin: '300px'});
  els.forEach(e => trV3.obs.observe(e));
}

/* ---------- Studio : accueil (choix ou création d'un thème) ---------- */
async function trLabV3AccueilStudio() {
  trV3Styles();
  const [l] = await Promise.all([trLabRpc('tr_admin_theme_liste', {p_filtre: 'tous', p_tri: 'maj', p_taille: 100}), trThemeImagesCharger(true)]);
  trV3.themes = l.lignes || [];
  const mode = trLab.sous.studio === 'code' ? 'code' : 'editeur';
  return `<div class="trv3-entete"><div><h2>${mode === 'code' ? 'Mode code avancé' : 'Mode visuel'}</h2><p>Choisissez le thème à ouvrir, ou créez-en un : page vide, projet de code vide, copie d’un thème de démonstration ou d’un thème existant. Le nombre de thèmes n’est pas limité.</p></div>
      <div class="trlab-barre" style="margin:0"><button type="button" class="tr-admin-btn tr-admin-btn-light" onclick="trLabPage('studio','importexport')"><i class="fa-solid fa-file-import"></i> Importer un thème</button>
      <button type="button" class="tr-admin-btn tr-admin-btn-gold" onclick="trLabNouveauTheme('${mode === 'code' ? 'code' : 'vide'}')"><i class="fa-solid fa-plus"></i> Nouveau thème</button></div></div>
    ${trV3.themes.length ? `${trV3BarreSelectionHtml()}<div class="trv3-themes">${trV3.themes.map(t => trV3CarteTheme(t, 'studio')).join('')}</div>` : '<div class="tr-admin-empty">Aucun thème pour l’instant : créez le premier ou installez les thèmes de démonstration (Paramètres avancés → Contenu fourni).</div>'}`;
}
function trV3CarteTheme(t, contexte) {
  const v = t.version_brouillon || t.version_test || t.version_publiee;
  const acts = contexte === 'studio'
    ? `<button type="button" class="tr-admin-btn tr-admin-btn-gold" onclick="trLabOuvrirStudio('${t.id}','editeur')"><i class="fa-solid fa-object-group"></i> Mode visuel</button>
       <button type="button" class="tr-admin-btn tr-admin-btn-light" onclick="trLabOuvrirStudio('${t.id}','code')"><i class="fa-solid fa-code"></i> Code</button>
       <button type="button" class="tr-admin-btn tr-admin-btn-light" onclick="trLabV3Apercu('${t.id}')"><i class="fa-solid fa-eye"></i> Aperçu</button>
       <button type="button" class="tr-admin-btn tr-admin-btn-light" onclick="trIexExporterModale('${t.id}')"><i class="fa-solid fa-file-export"></i> Exporter</button>
       ${trLabPublierBouton(t)}
       <button type="button" class="tr-admin-btn tr-admin-btn-light" style="color:#b42318" title="Supprimer définitivement" onclick="trLabSupprimerThemes(['${t.id}'])"><i class="fa-solid fa-trash"></i> Supprimer</button>`
    : `<button type="button" class="tr-admin-btn tr-admin-btn-gold" onclick="trLabOuvrirStudio('${t.id}','editeur')">Ouvrir</button>
       <button type="button" class="tr-admin-btn tr-admin-btn-light" onclick="trLabV3Apercu('${t.id}')">Aperçu</button>
       <button type="button" class="tr-admin-btn tr-admin-btn-light" onclick="trLabOuvrirStudio('${t.id}','editeur')">Modifier</button>
       <button type="button" class="tr-admin-btn tr-admin-btn-light" onclick="trLabDupliquer('${t.id}')">Dupliquer</button>
       <button type="button" class="tr-admin-btn tr-admin-btn-light" onclick="trLabV3Renommer('${t.id}')">Renommer / classer</button>
       ${trLabPublierBouton(t)}`;
  const coche = contexte === 'studio' ? `<label style="display:inline-flex;align-items:center;gap:6px;font-size:12px;color:#475467;margin-bottom:4px"><input type="checkbox" data-coche-theme="${t.id}" ${trV3.selection.has(t.id) ? 'checked' : ''} onchange="trV3Coche('${t.id}', this.checked)"> Sélectionner</label>` : '';
  return `<article class="trv3-theme">${trV3ApercuTheme(t)}<div class="infos">${coche}<strong>${trV3E(t.nom)}</strong><div>${trLabEtatPublication(t)} ${trLabEtiquettesHtml(t.etiquettes)}</div>
    ${trV3EtatImages(t)}
    ${t.description ? `<p>${trV3E(t.description)}</p>` : ''}<span class="meta">${trV3E(t.categorie || 'Sans catégorie')} · ${v ? 'v' + v.numero : 'aucune version'} · modifié ${trLabD(t.maj_le)}${t.restaurants ? ` · ${t.restaurants} restaurant(s)` : ''}</span>
    <div class="actions">${acts}</div></div></article>`;
}

/* IMG-08 — Libellés des boutons et cartes de thèmes (valeurs centralisées en base : tr_theme_reglages.theme_labels). */
const TR_LAB_LIBELLES = [['label_voir_theme', 'Voir le thème', 'Bouton des cartes : ouvre la présentation complète'], ['label_voir_site', 'Voir le site', 'Lien vers le site public du restaurant'],
  ['label_apercu', 'Aperçu', 'Ouvrir la présentation depuis « Mon thème »'], ['label_personnaliser', 'Personnaliser', 'Carte du thème déjà actif'],
  ['label_ajouter', 'Ajouter', 'Thème gratuit'], ['label_acheter', 'Acheter', 'Thème payant (suivi du prix en FCFA)'],
  ['label_activer', 'Activer', 'Thème déjà acquis ou inclus dans la formule'], ['label_desactiver', 'Désactiver', 'Revenir à l’apparence classique']];
function trV3PanneauLibelles(r, actif) {
  const l = r.theme_labels || {}, n = Object.keys(l).length;
  return trV3Panneau('Libellés des boutons et cartes de thèmes', 'Textes affichés aux gestionnaires sur les cartes, la présentation et « Mon thème ». Champ vide = texte par défaut.',
    trLabChip(n ? `${n} personnalisé(s)` : 'Par défaut', n ? 'blue' : ''),
    `<div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:8px;width:100%">${TR_LAB_LIBELLES.map(([k, d, aide]) => `<label style="font-size:11.5px;font-weight:700;display:flex;flex-direction:column;gap:3px" title="${trV3E(aide)}">${trV3E(d)}
      <input class="tr-admin-input" data-libelle="${k}" maxlength="40" placeholder="${trV3E(d)}" value="${trV3E(l[k] || '')}" oninput="trV3LibellesApercu()" style="font-weight:400"></label>`).join('')}</div>
    <div id="trV3LibApercu" style="width:100%;margin-top:8px">${trV3LibellesApercuHtml(l)}</div>
    <div class="trlab-barre" style="margin:8px 0 0;width:100%"><button type="button" class="tr-admin-btn tr-admin-btn-gold" ${actif ? '' : 'disabled'} onclick="trV3LibellesEnregistrer(false)">Enregistrer</button>
      <button type="button" class="tr-admin-btn tr-admin-btn-light" ${actif ? '' : 'disabled'} onclick="trV3LibellesEnregistrer(true)">Restaurer les textes par défaut</button></div>`,
    'Propagé aux gestionnaires à leur prochaine ouverture de la rubrique ; les noms de produits ne sont jamais modifiés.');
}
function trV3LibellesLus() { const v = {}; document.querySelectorAll('[data-libelle]').forEach(i => { if (i.value.trim()) v[i.dataset.libelle] = i.value.trim(); }); return v; }
function trV3LibellesApercuHtml(l) {
  const t = k => trV3E((l[k] || '').trim() || TR_LAB_LIBELLES.find(x => x[0] === k)[1]);
  const b = (txt, plein) => `<span style="display:inline-block;padding:7px 12px;border-radius:10px;font-size:12px;font-weight:700;${plein ? 'background:#c9962f;color:#fff' : 'border:1px solid #1f2330;color:#1f2330'}">${txt}</span>`;
  return `<div style="font-size:11px;color:#667085;margin-bottom:4px">Aperçu côté gestionnaire :</div><div style="display:flex;flex-wrap:wrap;gap:6px">${b(t('label_voir_theme'))} ${b(t('label_ajouter'), 1)} ${b(t('label_acheter') + ' · 5 000 FCFA', 1)} ${b(t('label_activer'), 1)} ${b(t('label_personnaliser'), 1)} ${b(t('label_voir_site'))} ${b(t('label_apercu'))} ${b(t('label_desactiver'))}</div>`;
}
function trV3LibellesApercu() { const el = document.getElementById('trV3LibApercu'); if (el) el.innerHTML = trV3LibellesApercuHtml(trV3LibellesLus()); }
async function trV3LibellesEnregistrer(defaut) {
  if (defaut && !confirm('Remettre les 8 libellés à leur texte par défaut ?')) return;
  try { await trLabAction('tr_admin_theme_libelles', {p_libelles: defaut ? {} : trV3LibellesLus()}, defaut ? 'Libellés remis par défaut.' : 'Libellés enregistrés : ils s’affichent chez les gestionnaires.'); trLabRecharger(); } catch (e) { /* message déjà affiché */ }
}

/* Suppression définitive des thèmes (sélection individuelle ou multiple, analyse serveur, phrase de confirmation). */
trV3.selection = trV3.selection || new Set();
function trV3Coche(id, oui) { if (oui) trV3.selection.add(id); else trV3.selection.delete(id); trV3MajBarreSelection(); }
function trV3ToutCocher(oui) { (trV3.themes || []).forEach(t => oui ? trV3.selection.add(t.id) : trV3.selection.delete(t.id)); document.querySelectorAll('[data-coche-theme]').forEach(c => { c.checked = oui; }); trV3MajBarreSelection(); }
function trV3MajBarreSelection() {
  const b = document.getElementById('trV3BarreSel'); if (!b) return; const n = trV3.selection.size;
  b.querySelector('.nb').textContent = n ? `${n} thème${n > 1 ? 's' : ''} sélectionné${n > 1 ? 's' : ''}` : 'Aucun thème sélectionné';
  const btn = b.querySelector('.sup'); btn.disabled = !n; btn.innerHTML = `<i class="fa-solid fa-trash"></i> Supprimer définitivement${n > 1 ? ` la sélection (${n} thèmes)` : n ? ' la sélection' : ''}`;
}
function trV3BarreSelectionHtml() {
  return `<div class="trlab-barre" id="trV3BarreSel" style="align-items:center;background:#f8fafc;border:1px solid #e5e7eb;border-radius:12px;padding:8px 10px">
    <label style="display:flex;gap:6px;align-items:center;font-size:13px;font-weight:600"><input type="checkbox" onchange="trV3ToutCocher(this.checked)"> Tout sélectionner</label>
    <span class="nb" style="font-size:12.5px;color:#475467">Aucun thème sélectionné</span>
    <button type="button" class="tr-admin-btn tr-admin-btn-light sup" disabled style="color:#b42318;border-color:#fda29b" onclick="trLabSupprimerThemes([...trV3.selection])"><i class="fa-solid fa-trash"></i> Supprimer définitivement</button>
    <button type="button" class="tr-admin-btn tr-admin-btn-light" style="margin-left:auto" onclick="trLabThemesSupprimes()"><i class="fa-solid fa-trash-arrow-up"></i> Thèmes supprimés</button></div>`;
}
async function trLabSupprimerThemes(ids) {
  if (!ids.length) return;
  let a; try { a = await trLabRpc('tr_admin_theme_suppression_analyse', {p_themes: ids}); } catch (e) { trAdminSetNotice(e.message, true); return; }
  const phrase = ids.length === 1 ? 'supprimer définitivement' : `supprimer définitivement ${ids.length} thèmes`, proteges = a.filter(t => t.protege);
  const prix = t => t.type_acces === 'payant' ? `${Number(t.prix_fcfa || 0).toLocaleString('fr-FR')} FCFA` : t.type_acces === 'abonnement' ? 'Inclus dans une formule' : 'Gratuit';
  trLabModale(`<h3 style="margin:0 0 6px;color:#b42318">Suppression définitive ${ids.length > 1 ? `de ${ids.length} thèmes` : ''}</h3>
    <p style="font-size:13px;margin:0 0 10px">Action <strong>irréversible pour les restaurants</strong> : le thème disparaît du Laboratoire et de la boutique. Une copie complète est gardée par sécurité (restauration possible depuis « Thèmes supprimés »).</p>
    <div style="max-height:40vh;overflow:auto;display:flex;flex-direction:column;gap:8px">${a.map(t => `<div style="border:1px solid #e5e7eb;border-radius:10px;padding:8px 10px;font-size:12.5px">
      <strong>${trV3E(t.nom)}</strong> ${t.protege ? trLabChip('Thème historique protégé', 'bad') : ''}<br><span style="color:#667085">Identifiant ${trV3E(t.id)} · état ${trV3E(TR_LAB_STATUTS[t.statut] ? TR_LAB_STATUTS[t.statut][0] : t.statut)} · ${prix(t)} · ${t.versions} version(s)</span>
      ${t.restaurants.length ? `<div style="margin-top:4px;color:#b54708"><strong>${t.restaurants.length} restaurant(s) l’utilisent</strong> : ${t.restaurants.map(r => trV3E(r.nom)).join(', ')}.<br>Remplacement prévu : ${trV3E(t.remplacement)}, dans la même opération.</div>` : '<div style="margin-top:4px;color:#067647">Aucun restaurant ne l’utilise.</div>'}
      ${t.achats_confirmes ? `<div style="margin-top:4px">${t.achats_confirmes} achat(s) confirmé(s) : conservé(s) pour la comptabilité.</div>` : ''}${t.achats_en_attente ? `<div style="margin-top:4px">${t.achats_en_attente} demande(s) d’achat non payée(s) : annulée(s).</div>` : ''}</div>`).join('')}</div>
    ${proteges.length ? `<label style="display:flex;gap:8px;align-items:flex-start;font-size:13px;margin-top:10px;color:#b42318"><input type="checkbox" id="trLabSupProteges" onchange="trLabSupVerif('${phrase}')"> Je supprime aussi ${proteges.length > 1 ? 'les thèmes historiques protégés' : 'le thème historique protégé'} : ${proteges.map(t => trV3E(t.nom)).join(', ')}.</label>` : ''}
    <label for="trLabSupPhrase" style="font-size:13px;font-weight:700;display:block;margin:12px 0 6px">Pour confirmer, écrivez : <em>${phrase}</em></label>
    <input class="tr-admin-input" id="trLabSupPhrase" autocomplete="off" style="width:100%" oninput="trLabSupVerif('${phrase}')">
    <div class="trlab-barre" style="justify-content:flex-end;margin-top:14px"><button type="button" class="tr-admin-btn tr-admin-btn-light" onclick="trLabFermerModale()">Annuler</button>
      <button type="button" class="tr-admin-btn tr-admin-btn-dark" id="trLabSupOk" disabled style="background:#b42318;border-color:#b42318" onclick="trLabSupprimerConfirmer(${JSON.stringify(ids).replace(/"/g, '&quot;')}, ${proteges.length ? 'true' : 'false'})"><i class="fa-solid fa-trash"></i> Supprimer définitivement</button></div>`);
  trLabSupVerif(phrase);
}
function trLabSupNorm(x) { return String(x || '').trim().replace(/\s+/g, ' ').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, ''); }
function trLabSupVerif(phrase) {
  const ok = trLabSupNorm((document.getElementById('trLabSupPhrase') || {}).value) === trLabSupNorm(phrase), p = document.getElementById('trLabSupProteges');
  const b = document.getElementById('trLabSupOk'); if (b) b.disabled = !ok || (p && !p.checked);
}
async function trLabSupprimerConfirmer(ids, aProteges) {
  const b = document.getElementById('trLabSupOk'); if (b) b.disabled = true;
  const inclure = aProteges && !!(document.getElementById('trLabSupProteges') || {}).checked;
  try {
    const r = await trLabAction('tr_admin_theme_supprimer', {p_themes: ids, p_confirmation: document.getElementById('trLabSupPhrase').value, p_inclure_proteges: inclure}, null);
    trLabFermerModale(); trV3.selection.clear(); trLab.cache = {};
    const reaff = (r.supprimes || []).flatMap(x => x.restaurants_reaffectes || []);
    trAdminSetNotice(`${(r.supprimes || []).length} thème(s) supprimé(s) définitivement.${reaff.length ? ` ${reaff.length} restaurant(s) repassé(s) à l’apparence classique : ${reaff.map(x => x.nom).join(', ')}.` : ''}`, false);
    trLabRecharger();
  } catch (e) { if (b) b.disabled = false; }
}
async function trLabThemesSupprimes() {
  let l; try { l = await trLabRpc('tr_admin_themes_supprimes'); } catch (e) { trAdminSetNotice(e.message, true); return; }
  trLabModale(`<h3 style="margin:0 0 8px">Thèmes supprimés</h3><p style="font-size:12.5px;color:#667085;margin:0 0 10px">Copies de sécurité. La restauration remet le thème, ses versions et sa fiche commerciale ; elle ne réapplique pas le thème aux restaurants.</p>
    ${l.length ? `<div style="display:flex;flex-direction:column;gap:6px;max-height:55vh;overflow:auto">${l.map(x => `<div style="display:flex;gap:8px;align-items:center;border:1px solid #e5e7eb;border-radius:10px;padding:8px 10px;font-size:12.5px">
      <div style="flex:1"><strong>${trV3E(x.nom)}</strong><br><span style="color:#667085">supprimé le ${trLabD(x.supprime_le)}${(x.restaurants_reaffectes || []).length ? ` · ${(x.restaurants_reaffectes || []).length} restaurant(s) passé(s) à l’apparence classique` : ''}</span></div>
      ${x.restaure_le ? trLabChip('Restauré', 'good') : `<button type="button" class="tr-admin-btn tr-admin-btn-light" onclick="trLabRestaurerSuppression(${x.id})">Restaurer</button>`}</div>`).join('')}</div>` : '<div class="tr-admin-empty">Aucun thème supprimé.</div>'}
    <div class="trlab-barre" style="justify-content:flex-end;margin-top:12px"><button type="button" class="tr-admin-btn tr-admin-btn-light" onclick="trLabFermerModale()">Fermer</button></div>`);
}
async function trLabRestaurerSuppression(id) {
  try { await trLabAction('tr_admin_theme_restaurer_suppression', {p_suppression: id}, 'Thème restauré (en brouillon ou publié comme avant sa suppression ; non réappliqué aux restaurants).'); trLabFermerModale(); trLab.cache = {}; trLabRecharger(); } catch (e) {}
}

/* Images de la boutique (captures réelles pré-générées) : état visible et régénération à la demande. */
function trV3EtatImages(t) {
  const e = (trThemeImagesEtat.data || {})[t.id]; if (!e) return '';
  const c = e.publiee || e.test, d = x => { try { return new Date(x).toLocaleString('fr-FR', {day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit'}); } catch (_) { return ''; } };
  const enAttente = e.demande && (!c || new Date(e.demande) > new Date(c.le));
  const etat = e.publiee_manquante ? trLabChip('Image boutique manquante : thème incomplet', 'bad')
    : !c ? (e.test_manquante ? trLabChip('Image en attente de génération', 'warn') : '')
    : trLabChip(`Images prêtes · ${d(c.le)}`, 'good');
  return `<div class="trv3-images" style="display:flex;flex-wrap:wrap;gap:6px;align-items:center;margin:4px 0">${etat}${enAttente ? trLabChip('Régénération demandée (30 min au plus)', 'blue') : ''}
    <button type="button" class="tr-admin-btn tr-admin-btn-light" style="padding:4px 10px;font-size:12px" onclick="event.stopPropagation();trLabV3RegenererImages('${t.id}')"><i class="fa-solid fa-camera"></i> Régénérer les images</button></div>`;
}
async function trLabV3RegenererImages(id) {
  try { await trLabAction('tr_admin_theme_captures_demander', {p_theme: id}, 'Régénération demandée : les nouvelles images seront prêtes à la prochaine génération automatique (30 minutes au plus).');
    await trThemeImagesCharger(true); trLabRecharger(); } catch (e) { /* message déjà affiché */ }
}

/* ---------- Aperçu complet d'un thème (site réel, moteur public, commandes désactivées) ---------- */
async function trLabV3Apercu(themeId) {
  trV3Styles();
  let f; try { f = await trLabRpc('tr_admin_theme_lire', {p_theme: themeId}); } catch (e) { return; }
  const v = await trV3Definition(f), pages = v && v.definition && Array.isArray(v.definition.pages) ? v.definition.pages : [];
  const ver = trLab.apercu.version || (f.version_brouillon || f.version_test || f.version_publiee || {}).id || '';
  trLabModale(`<div class="trlab-barre" style="justify-content:space-between;margin:0 0 8px"><h3 style="margin:0">${trV3E(f.nom)} ${trLabStatut(f.statut)}</h3>
      <div class="trstu-appareil" style="margin:0">${[['1280', 'Ordinateur'], ['820', 'Tablette'], ['390', 'Téléphone']].map(([w, l], i) => `<button type="button" class="${i === 0 ? 'actif' : ''}" onclick="this.parentElement.querySelectorAll('button').forEach(b=>b.classList.remove('actif'));this.classList.add('actif');document.getElementById('trV3Cadre').style.width='${w}px'">${l}</button>`).join('')}</div>
      ${pages.length > 1 ? `<select class="tr-admin-select" aria-label="Page" onchange="try{document.getElementById('trV3Cadre').contentWindow.location.hash='#/'+this.value}catch(e){}">${pages.map(p => `<option value="${trV3E(p.chemin || '')}">${trV3E(p.nom)}</option>`).join('')}</select>` : ''}
      <button type="button" class="tr-admin-btn tr-admin-btn-gold" onclick="trLabFermerModale();trLabOuvrirStudio('${f.id}','editeur')">Ouvrir dans le Studio</button></div>
    <div style="background:#ece8e1;border-radius:12px;padding:12px;overflow:auto;height:72vh;display:flex;justify-content:center"><iframe id="trV3Cadre" title="Aperçu du site" src="${trV3E(trLabApercuUrl(f.id, ver))}" style="width:1280px;max-width:none;height:100%;border:0;border-radius:8px;background:#fff;flex:none"></iframe></div>
    <p class="tr-admin-muted" style="font-size:11.5px">Version affichée : ${ver ? 'v' + ((f.versions || []).find(x => x.id === ver) || {}).numero : '—'} · données de démonstration · commandes désactivées. Ce thème n’est appliqué à aucun site public.</p>
    <div class="trlab-barre" style="justify-content:flex-end"><button type="button" class="tr-admin-btn tr-admin-btn-light" onclick="trLabFermerModale()">Fermer</button></div>`);
  document.querySelector('#trLabModale > div').classList.add('trstu-modale-large');
}
async function trLabV3Renommer(id) {
  const [ref, f] = await Promise.all([trLabReferences(), trLabRpc('tr_admin_theme_lire', {p_theme: id})]);
  trLabModale(`<h3 style="margin:0 0 10px">Renommer et classer</h3><div class="trlab-champs">
    <div class="trlab-champ"><label for="trV3Nom">Nom</label><input class="tr-admin-input" id="trV3Nom" maxlength="80" value="${trV3E(f.nom)}"></div>
    <div class="trlab-champ"><label for="trV3Cat">Catégorie</label><select class="tr-admin-select" id="trV3Cat"><option value="">—</option>${ref.categories.map(c => `<option value="${c.id}" ${c.id === f.categorie_id ? 'selected' : ''}>${trV3E(c.nom)}</option>`).join('')}</select></div></div>
    <div class="trlab-champ" style="margin-top:8px"><label for="trV3Desc">Description</label><textarea class="tr-admin-textarea" id="trV3Desc" rows="3" maxlength="2000">${trV3E(f.description || '')}</textarea></div>
    <div style="margin-top:8px"><strong style="font-size:12.5px">Étiquettes</strong><div>${ref.etiquettes.map(e => `<label style="display:inline-flex;gap:4px;align-items:center;margin:4px 10px 0 0;font-size:12.5px"><input type="checkbox" ${(f.etiquettes || []).some(x => x.id === e.id) ? 'checked' : ''} onchange="trLabLierEtiquette('${e.id}','${f.id}',this.checked)"> ${trLabEtiquettesHtml([e])}</label>`).join('')}</div></div>
    <p class="tr-admin-muted" style="font-size:11.5px">L’identifiant technique (${trV3E(f.slug)}) ne change pas.</p>
    <div class="trlab-barre" style="justify-content:flex-end"><button type="button" class="tr-admin-btn tr-admin-btn-light" onclick="trLabFermerModale()">Annuler</button><button type="button" class="tr-admin-btn tr-admin-btn-gold" onclick="trLabV3EnregistrerNom('${f.id}')">Enregistrer</button></div>`);
}
async function trLabV3EnregistrerNom(id) {
  try { await trLabAction('tr_admin_theme_enregistrer_meta', {p_theme: id, p_meta: {nom: document.getElementById('trV3Nom').value, categorie_id: document.getElementById('trV3Cat').value, description: document.getElementById('trV3Desc').value}}, 'Thème mis à jour.'); trLabFermerModale(); trLabRecharger(); } catch (e) {}
}
async function trLabV3Cycle(id) {
  const f = await trLabRpc('tr_admin_theme_lire', {p_theme: id});
  const etape = trLabEtapeCycle(f), i = TR_LAB_CYCLE.findIndex(x => x[0] === etape);
  const b = (action, texte, actif, ton) => `<button type="button" class="tr-admin-btn ${ton || 'tr-admin-btn-light'}" ${actif ? '' : 'disabled'} onclick="trLabFermerModale();trLabTransition('${f.id}','${action}')">${texte}</button>`;
  trLabModale(`<h3 style="margin:0 0 8px">Publication — ${trV3E(f.nom)}</h3>
    <ol class="trlab-cycle">${TR_LAB_CYCLE.map(([k, l], j) => `<li class="${j < i ? 'fait' : j === i ? 'actuel' : ''}">${trV3E(l)}</li>`).join('')}</ol>
    <div class="trlab-barre">${trLabEtatPublication(f)} ${trLabPublierBouton(f, 'trLabFermerModale();')}</div>
    <p class="tr-admin-muted" style="font-size:11.5px">Une phrase de confirmation suffit : le thème est publié et disponible dans la boutique. Retrait, masquage et archivage : Paramètres avancés → Publication et retraits.</p>
    <div class="trlab-barre" style="justify-content:flex-end"><button type="button" class="tr-admin-btn tr-admin-btn-light" onclick="trLabFermerModale()">Fermer</button></div>`);
}

/* ---------- Étiquettes : outil du Studio ---------- */
async function trLabOutilEtiquettes() {
  const html = await trLabEtiquettes();
  trLabModale(`<div id="trLabEtiqOutil">${html}</div><div class="trlab-barre" style="justify-content:flex-end;margin-top:10px"><button type="button" class="tr-admin-btn tr-admin-btn-light" onclick="trLabFermerModale();trLabRecharger()">Fermer</button></div>`);
  document.querySelector('#trLabModale > div').classList.add('trstu-modale-large');
}
function trLabEtiqRafraichir() { if (document.getElementById('trLabEtiqOutil')) void trLabOutilEtiquettes(); else trLabRecharger(); }

/* ---------- Classement : fiches de présentation (aperçu commercial) ---------- */
async function trLabClassementPresentation() {
  trV3Styles();
  const l = await trLabRpc('tr_admin_theme_liste', {p_filtre: 'tous', p_tri: 'vitrine', p_taille: 100}); const themes = l.lignes || [];
  if (!themes.length) return trAdminPanel('Fiches de présentation', '<div class="tr-admin-empty">Aucun thème.</div>');
  const id = (trLab.pres && themes.some(t => t.id === trLab.pres.theme)) ? trLab.pres.theme : themes[0].id;
  const f = await trLabRpc('tr_admin_theme_lire', {p_theme: id});
  return `<div class="trlab-barre"><label for="trV3PresTheme" style="font-weight:700;font-size:13px">Thème présenté</label><select class="tr-admin-select" id="trV3PresTheme" onchange="trLab.pres={theme:this.value};trLabRecharger()">${themes.map(t => `<option value="${t.id}" ${t.id === id ? 'selected' : ''}>${trV3E(t.nom)}</option>`).join('')}</select>
    <span class="tr-admin-muted" style="font-size:12px">La fiche est ce que verront les gestionnaires dans la boutique (fermée tant que l’ouverture commerciale n’est pas autorisée). Le site lui-même se construit dans le Studio.</span></div>` + trLabPresentation(f);
}

/* ---------- Classement : ordre, collections, mise en avant, catégories (cartes horizontales) ---------- */
async function trLabBoutique() {
  trV3Styles();
  const [l, ref] = await Promise.all([trLabRpc('tr_admin_theme_liste', {p_filtre: 'tous', p_tri: 'vitrine', p_taille: 100}), trLabReferences()]);
  const themes = trV3.themes = l.lignes || [];
  if (!themes.length) return trAdminPanel('Ordre de la boutique', '<div class="tr-admin-empty">Aucun thème.</div>');
  const publies = themes.filter(t => t.statut === 'publie');
  const ordre = `<p class="tr-admin-muted" style="font-size:12.5px;margin-top:0">Glissez les cartes pour fixer l’ordre d’affichage (thèmes publiés). Les thèmes « mis en avant » passent devant. L’ordre ne modifie pas les thèmes.</p>
    ${publies.length ? `<ul class="trv3-cartes-ordre" id="trLabOrdre">${publies.map((t, i) => `<li draggable="true" data-id="${t.id}">${trV3ApercuTheme(t)}<div class="bas"><span class="rang">${i + 1}</span><strong style="flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${trV3E(t.nom)}</strong>
      <button type="button" class="trlab-icone" aria-label="Avancer" onclick="trLabOrdreBouger(this,-1)">←</button><button type="button" class="trlab-icone" aria-label="Reculer" onclick="trLabOrdreBouger(this,1)">→</button></div></li>`).join('')}</ul>
      <div class="trlab-barre"><button type="button" class="tr-admin-btn tr-admin-btn-gold" onclick="trLabEnregistrerOrdre()">Enregistrer l’ordre</button></div>`
    : '<div class="tr-admin-empty">Aucun thème publié : un thème doit être testé, validé puis publié en interne avant d’être classé dans la boutique.</div>'}`;
  const carte = t => { const c = t.commerce || {}; const cb = (k, lib) => `<label style="display:flex;gap:8px;align-items:center;font-size:12.5px;justify-content:space-between">${lib}${trV3Bascule(!!c[k], `trLabCommerce('${t.id}',{${k}:this.checked})`, false, lib)}</label>`;
    return `<section class="trv3-hp"><h4><span>${trV3E(t.nom)}</span>${trLabStatut(t.statut)}</h4>
      ${cb('mis_en_avant', 'Mis en avant')}${cb('nouveaute', 'Nouveauté')}${cb('populaire', 'Populaire')}${cb('visible_boutique', 'Visible dans la boutique')}${cb('masque_nouveaux', 'Masqué aux nouveaux clients')}
      <div class="trlab-champ"><label>Catégorie</label><select class="tr-admin-select" onchange="trLabAction('tr_admin_theme_enregistrer_meta',{p_theme:'${t.id}',p_meta:{categorie_id:this.value}},'Catégorie enregistrée.')"><option value="">—</option>${ref.categories.map(x => `<option value="${x.id}" ${x.id === t.categorie_id ? 'selected' : ''}>${trV3E(x.nom)}</option>`).join('')}</select></div>
      <div class="trlab-champ"><label>Collections (séparées par des virgules)</label><input class="tr-admin-input" value="${trV3E((c.collections || []).join(', '))}" placeholder="ex. Ramadan, Été" onchange="trLabCommerce('${t.id}',{collections:this.value.split(',').map(x=>x.trim()).filter(Boolean)})"></div>
      <p class="cons">${c.disponible_catalogue ? 'Disponible dans le catalogue.' : 'Pas encore mis à disposition : ces réglages sont préparés, pas affichés.'}</p></section>`; };
  return trAdminPanel('Ordre de la boutique', ordre) + trAdminPanel('Mise en avant, collections et catégories', `<div class="trv3-h">${themes.map(carte).join('')}</div>`, 'Chaque bascule est enregistrée immédiatement et journalisée.');
}
function trLabOrdreActiver() {
  const ul = document.getElementById('trLabOrdre'); if (!ul) return; let el = null;
  ul.querySelectorAll('li').forEach(li => {
    li.addEventListener('dragstart', () => { el = li; li.classList.add('glisse'); });
    li.addEventListener('dragend', () => { li.classList.remove('glisse'); trV3Rangs(ul); });
    li.addEventListener('dragover', e => { e.preventDefault(); if (!el || el === li) return; const r = li.getBoundingClientRect(); ul.insertBefore(el, (e.clientX < r.left + r.width / 2) ? li : li.nextSibling); });
  });
  void trLabV3MiniaturesThemes();
}
function trV3Rangs(ul) { [...ul.querySelectorAll('li .rang')].forEach((r, i) => { r.textContent = i + 1; }); }
function trLabOrdreBouger(btn, sens) { const li = btn.closest('li'), ul = li.parentElement; if (sens < 0 && li.previousElementSibling) ul.insertBefore(li, li.previousElementSibling); if (sens > 0 && li.nextElementSibling) ul.insertBefore(li.nextElementSibling, li); trV3Rangs(ul); }

/* ---------- Classement : tarifs et accès (panneaux horizontaux) ---------- */
async function trLabTarifs() {
  trV3Styles();
  const [l, achats, r] = await Promise.all([trLabRpc('tr_admin_theme_liste', {p_filtre: 'tous', p_tri: 'nom', p_taille: 100}), trLabRpc('tr_admin_theme_achats', {p_statut: trLab.achats.statut || null}), trLabRpc('tr_admin_theme_reglages', {p_valeurs: null})]);
  const themes = l.lignes || [], expo = !!r.exposition_restaurants;
  const n = f => themes.filter(t => f(t.commerce || {})).length;
  const ferme = expo ? '' : ' Fermé aux restaurants tant que l’ouverture commerciale n’est pas autorisée.';
  const etat = (ok, oui, non) => trLabChip(ok ? oui : non, ok ? 'good' : '');
  const globaux = `<div class="trv3-h">
    ${trV3Panneau('Ouverture commerciale', 'Verrou général appliqué par la base : tant qu’il est fermé, aucun restaurant ne voit la boutique, n’achète ni n’utilise un thème.', etat(expo, 'Ouverte', 'Fermée'), `<button type="button" class="tr-admin-btn tr-admin-btn-light" onclick="trLabPage('parametres','general')">Régler dans Paramètres avancés</button>`, expo ? 'Les règles ci-dessous s’appliquent immédiatement aux restaurants.' : 'Les règles ci-dessous sont préparées, sans effet pour les restaurants.')}
    ${trV3Panneau('Accès gratuit', 'Le thème peut être utilisé sans achat, dans la limite des formules autorisées.', trLabChip(n(c => c.type_acces === 'gratuit') + ' thème(s)', ''), '', 'Seuls les thèmes gratuits peuvent devenir thème par défaut des nouveaux restaurants.')}
    ${trV3Panneau('Accès payant', 'Achat unique en FCFA. Le droit d’utilisation n’est ouvert qu’après confirmation du paiement par l’administration.', trLabChip(n(c => c.type_acces === 'payant') + ' thème(s)', ''), '', 'Aucun paiement automatique n’est branché ; PayTech n’est pas modifié.' + ferme)}
    ${trV3Panneau('Inclus dans une formule', 'Gratuit, Starter ou Premium (pro) : la base vérifie que l’abonnement est réellement actif à chaque utilisation.', trLabChip(n(c => c.type_acces === 'abonnement') + ' thème(s)', ''), '', 'Un restaurant dont l’abonnement expire perd l’accès aux thèmes « inclus ».')}
    ${trV3Panneau('Promotions', 'Prix promotionnels programmés par thème (dates de début et de fin).', etat(r.promotions_autorisees, 'Appliquées', 'Désactivées'), trV3Bascule(r.promotions_autorisees, 'trLabReglage({promotions_autorisees:this.checked})', r.laboratoire_actif === false, 'Promotions'), 'Désactivé : le prix normal s’applique partout, les promotions restent enregistrées.')}
    ${trV3Panneau('Achats', 'Demandes d’achat des thèmes payants par les gestionnaires.', etat(r.achats_autorises, 'Autorisés', 'Fermés'), trV3Bascule(r.achats_autorises, "trLabReglage({achats_autorises:this.checked},'achats_autorises')", r.laboratoire_actif === false, 'Achats'), 'Fermer n’annule aucun achat existant.' + ferme)}</div>`;
  const formules = (id, champ, val) => ['free', 'starter', 'pro'].map(f => `<label style="display:inline-flex;gap:3px;align-items:center;margin-right:6px;font-size:12px"><input type="checkbox" data-th="${id}" data-champ="${champ}" value="${f}" ${(val || []).includes(f) ? 'checked' : ''}> ${TR_LAB_FORMULES[f]}</label>`).join('');
  const dt = v => v ? new Date(v).toISOString().slice(0, 16) : '';
  const cartes = themes.map(t => { const c = t.commerce || {}; return `<section class="trv3-hp" id="trLabTarif-${t.id}"><h4><span>${trV3E(t.nom)}</span>${trLabStatut(t.statut)}</h4>
      <p class="expl">Actuellement : <strong>${trLabCommerceResume(c)}</strong>${c.en_promo ? ' ' + trLabChip('Promotion active', 'warn') : ''}</p>
      <div class="trlab-champs"><div class="trlab-champ"><label>Accès</label><select class="tr-admin-select" data-champ="type_acces">${Object.entries(TR_LAB_ACCES).map(([v, x]) => `<option value="${v}" ${v === c.type_acces ? 'selected' : ''}>${x}</option>`).join('')}</select></div>
        <div class="trlab-champ"><label>Prix (FCFA)</label><input class="tr-admin-input" type="number" min="0" step="500" data-champ="prix_fcfa" value="${Number(c.prix_fcfa) || 0}"></div>
        <div class="trlab-champ"><label>Prix promotionnel</label><input class="tr-admin-input" type="number" min="0" step="500" data-champ="promo_prix_fcfa" placeholder="aucun" value="${c.promo_prix_fcfa ?? ''}"></div>
        <div class="trlab-champ"><label>Promotion du / au</label><div style="display:flex;gap:4px;flex-wrap:wrap"><input class="tr-admin-input" type="datetime-local" data-champ="promo_debut" aria-label="Début" value="${dt(c.promo_debut)}"><input class="tr-admin-input" type="datetime-local" data-champ="promo_fin" aria-label="Fin" value="${dt(c.promo_fin)}"></div></div></div>
      <div style="font-size:12px"><strong>Formules autorisées</strong> (aucune = toutes)<div>${formules(t.id, 'formules_autorisees', c.formules_autorisees)}</div></div>
      <div style="font-size:12px"><strong>Incluse avec</strong><div>${formules(t.id, 'formules_incluses', c.formules_incluses)}</div></div>
      <div style="font-size:12px;display:flex;gap:10px;flex-wrap:wrap"><label><input type="checkbox" data-champ="achat_autorise" ${c.achat_autorise ? 'checked' : ''}> Achat autorisé</label><label><input type="checkbox" data-champ="commercialisation_arretee" ${c.commercialisation_arretee ? 'checked' : ''}> Vente arrêtée</label><label><input type="checkbox" data-champ="utilisation_autorisee" ${c.utilisation_autorisee ? 'checked' : ''}> Nouvelles utilisations</label></div>
      <div class="regl"><button type="button" class="tr-admin-btn tr-admin-btn-gold" onclick="trLabEnregistrerTarif('${t.id}')">Enregistrer</button></div>
      <p class="cons">Les acheteurs conservent leurs droits quoi qu’il arrive (sauf suspension d’urgence).${ferme}</p></section>`; }).join('');
  const st = trLab.achats.statut, lignesAchats = achats.lignes || [];
  const tAchats = `<div class="trlab-barre">${[['en_attente', 'En attente'], ['confirme', 'Confirmés'], ['annule', 'Annulés'], ['rembourse', 'Remboursés'], ['', 'Tous']].map(([v, x]) => `<button type="button" class="tr-admin-btn ${st === v ? 'tr-admin-btn-dark' : 'tr-admin-btn-light'}" onclick="trLab.achats.statut='${v}';trLabRecharger()">${x}</button>`).join('')}</div>
    ${lignesAchats.length ? `<div class="trv3-h">${lignesAchats.map(a => trV3Panneau(a.theme, `${trV3E(a.restaurant)} · ${trLabPrix(a.prix_fcfa)} · demandé ${trLabD(a.cree_le)}${a.reference ? ' · réf. ' + trV3E(a.reference) : ''}`,
      trLabChip({en_attente: 'En attente', confirme: 'Confirmé', annule: 'Annulé', rembourse: 'Remboursé'}[a.statut], {en_attente: 'warn', confirme: 'good'}[a.statut] || ''),
      a.statut === 'en_attente' ? `<button type="button" class="tr-admin-btn tr-admin-btn-gold" onclick="trLabAchat('${a.id}','confirmer')">Confirmer le paiement</button><button type="button" class="tr-admin-btn tr-admin-btn-light" onclick="trLabAchat('${a.id}','annuler')">Annuler</button>` : a.statut === 'confirme' ? `<button type="button" class="tr-admin-btn tr-admin-btn-light" onclick="trLabAchat('${a.id}','rembourser')">Marquer remboursé</button>` : '', '')).join('')}</div>`
      : '<div class="tr-admin-empty">Aucun achat dans cette liste.</div>'}`;
  return trAdminPanel('Règles d’accès', globaux) + trAdminPanel('Tarif de chaque thème', themes.length ? `<div class="trv3-h">${cartes}</div>` : '<div class="tr-admin-empty">Aucun thème.</div>')
    + trAdminPanel('Achats de thèmes', tAchats, 'Les achats ne sont jamais supprimés. Un achat n’ouvre le droit d’utilisation qu’après confirmation avec la référence du paiement reçu.');
}

/* ---------- Paramètres avancés : groupes de panneaux horizontaux ---------- */
async function trLabOptions() {
  trV3Styles();
  const [r, l, sec] = await Promise.all([trLabRpc('tr_admin_theme_reglages', {p_valeurs: null}), trLabRpc('tr_admin_theme_liste', {p_filtre: 'disponibles', p_tri: 'nom', p_taille: 100}), trLabRpc('tr_admin_theme_securite').catch(() => null)]);
  const gratuits = (l.lignes || []).filter(t => (t.commerce || {}).type_acces === 'gratuit');
  const expo = !!r.exposition_restaurants, actif = r.laboratoire_actif !== false;
  const etat = (ok, oui, non) => trLabChip(ok ? oui : non, ok ? 'good' : '');
  const ferme = expo ? '' : ' <em>Sans effet pour les restaurants tant que l’exposition est fermée.</em>';
  const inter = (cle, titre, expl, cons, confirmer) => trV3Panneau(titre, expl, etat(r[cle], 'Activé', 'Désactivé'), trV3Bascule(r[cle], `trLabReglage({${cle}:this.checked}${confirmer ? `,'${cle}'` : ''})`, !actif, titre), cons + ferme);
  const cles = [['primary', 'Couleur principale'], ['secondary', 'Couleur secondaire'], ['fontHeading', 'Police des titres'], ['fontBody', 'Police du texte'], ['buttonShape', 'Forme des boutons'], ['heroVariant', 'Disposition de la bannière']];
  const s = sec || {};
  const tablesOk = (s.tables || []).every(t => t.rls && !t.acces_direct);
  return trLabBandeauPhase(r)
    + `<div class="trv3-groupe-titre">Activation et identité</div><div class="trv3-h">
      ${trV3Panneau('Activation générale', 'Interrupteur d’urgence de tout le Laboratoire.', etat(actif, 'Actif', 'Lecture seule'), trV3Bascule(actif, 'trLabInterrupteur(this.checked)', false, 'Laboratoire actif'), 'Désactivé : lecture seule, aucun thème appliqué nulle part ; aucune donnée supprimée, réactivation à l’identique.')}
      ${trV3Panneau('Exposition aux restaurants', 'Verrou de la base : la rubrique, la boutique, les achats et l’application des thèmes restent fermés à tous les restaurants et employés.', etat(expo, 'Ouverte', 'Fermée'),
        expo ? `<button type="button" class="tr-admin-btn tr-admin-btn-dark" ${actif ? '' : 'disabled'} onclick="trLabExposition(false)">Refermer</button>` : `<button type="button" class="tr-admin-btn tr-admin-btn-light" ${actif ? '' : 'disabled'} onclick="trLabExposition(true)">Ouvrir aux restaurants…</button>`,
        expo ? 'Refermer est immédiat et ne supprime rien.' : 'L’ouverture exige la phrase « OUVRIR AUX RESTAURANTS » et est journalisée.')}
      ${trV3Panneau('Visibilité gestionnaire', 'Afficher la rubrique dans l’espace des gestionnaires (juste avant « Paramètres »).', etat(r.module_actif && expo, 'Visible', 'Invisible'), trV3Bascule(r.module_actif, "trLabReglage({module_actif:this.checked},'module_actif')", !actif || !expo, 'Rubrique gestionnaire'), 'Masquée : l’adresse de la rubrique est refusée par le serveur.' + ferme, !expo)}
      ${trV3Panneau('Nom affiché', 'Nom de la rubrique côté gestionnaires : menu, titre, fil d’Ariane et messages.', trLabChip(r.nom_rubrique || 'Thèmes et personnalisation', ''), `<input class="tr-admin-input" id="trLabNomRub" maxlength="40" value="${trV3E(r.nom_rubrique || 'Thèmes et personnalisation')}" style="flex:1;min-width:150px"><button type="button" class="tr-admin-btn tr-admin-btn-light" ${actif ? '' : 'disabled'} onclick="trLabNomRubrique()">Enregistrer</button>`, 'Propagé partout dès l’enregistrement (2 à 40 caractères).')}
      ${trV3PanneauLibelles(r, actif)}</div>
    <div class="trv3-groupe-titre">Boutique et usages</div><div class="trv3-h">
      ${inter('boutique_active', 'Boutique', 'Les gestionnaires voient le catalogue des thèmes mis à disposition.', 'Désactivée : la boutique est refusée par le serveur, rien n’est supprimé.')}
      ${inter('consultations_autorisees', 'Consultation', 'Ouvrir la fiche détaillée d’un thème.', 'Désactivée : les fiches sont refusées.')}
      ${inter('previsualisations_autorisees', 'Prévisualisation', 'Voir son propre site avec un thème, sans l’appliquer.', 'Désactivée : aucun aperçu n’est servi.')}
      ${inter('achats_autorises', 'Achats', 'Demander l’achat d’un thème payant (confirmation manuelle).', 'Désactivés : aucune nouvelle demande ; les achats existants restent valables.', true)}
      ${inter('utilisation_active', 'Utilisation', 'Application des thèmes aux sites publics.', 'Désactivée : tous les sites reviennent immédiatement à l’apparence classique (rien n’est supprimé).', true)}
      ${inter('publication_active', 'Publication', 'Publication interne et mise à disposition des thèmes.', 'Désactivée : impossible de publier ; les thèmes déjà publiés restent.')}
      ${inter('personnalisation_active', 'Personnalisation', 'Les gestionnaires ajustent les réglages autorisés (voir Permissions).', 'Désactivée : les personnalisations enregistrées sont conservées mais ignorées.')}
      ${inter('tests_prives_actifs', 'Tests privés', 'Prévisualisation des brouillons et versions de test par l’administration.', 'Désactivés : seules les versions publiées se prévisualisent.')}</div>
    <div class="trv3-groupe-titre">Gouvernance</div><div class="trv3-h">
      ${trV3Panneau('Thème par défaut', 'Appliqué uniquement aux restaurants créés après ce choix. Doit être publié, disponible et gratuit.', trLabChip(r.theme_defaut ? r.theme_defaut.nom : 'Aucun', r.theme_defaut ? 'good' : ''),
        `<select class="tr-admin-select" ${expo && actif ? '' : 'disabled'} onchange="trLabReglage({theme_defaut_id:this.value})" style="flex:1"><option value="">Aucun (apparence classique)</option>${gratuits.map(t => `<option value="${t.id}" ${t.id === r.theme_defaut_id ? 'selected' : ''}>${trV3E(t.nom)}</option>`).join('')}</select>`, 'Ne remplace jamais le choix d’un restaurant existant.' + ferme, !expo)}
      ${trV3Panneau('Permissions', 'Laboratoire réservé aux administrateurs de la plateforme (vérifié par chaque fonction de la base). Réglages que les restaurants pourront personnaliser :', trLabChip((sec ? s.administrateurs : '—') + ' administrateur(s)', ''),
        `<div>${cles.map(([k, t]) => `<label style="display:inline-flex;gap:4px;align-items:center;margin:2px 10px 0 0;font-size:12px"><input type="checkbox" data-cle-perso="${k}" ${(r.personnalisation_cles || []).includes(k) ? 'checked' : ''}> ${t}</label>`).join('')}</div><button type="button" class="tr-admin-btn tr-admin-btn-light" ${actif ? '' : 'disabled'} onclick="trLabReglage({personnalisation_cles:[...document.querySelectorAll('[data-cle-perso]:checked')].map(x=>x.dataset.clePerso)})">Enregistrer</button>`, 'Le serveur ignore toute autre clé envoyée par un gestionnaire.')}
      ${trV3Panneau('Sécurité', sec ? `${(s.tables || []).length} tables protégées (RLS, aucun accès direct) · ${s.fonctions_admin} fonctions réservées aux administrateurs, ${s.fonctions_admin_anon} accessibles anonymement · ${s.stockage_politiques} règles de stockage des médias.` : 'État des protections indisponible (migration non appliquée).',
        sec ? etat(tablesOk && !s.fonctions_admin_anon, 'Conforme', 'À vérifier') : trLabChip('—', ''), '', 'Lecture seule : calculé en direct par la base.')}
      ${trV3Panneau('Historique', 'Journal en ajout seulement : qui, quand, quoi, valeurs avant et après.', trLabChip((sec ? s.journal_30j : '—') + ' action(s) sur 30 jours', ''), `<button type="button" class="tr-admin-btn tr-admin-btn-light" onclick="trLabPage('parametres','journal')">Ouvrir l’historique</button>`, 'Les sauvegardes automatiques du Studio apparaissent dans l’historique des versions de chaque thème.')}
      ${trV3Panneau('Assistance IA', 'Génération de sections, palettes et animations par un service réel (fonction serveur), avec quota quotidien.', etat(r.ia_active, 'Activée', 'Désactivée'), `${trV3Bascule(r.ia_active, 'trLabReglage({ia_active:this.checked})', !actif, 'IA')}<input class="tr-admin-input" type="number" id="trLabQuota" min="0" max="500" value="${Number(r.ia_quota_jour) || 0}" style="width:80px" aria-label="Quota par jour"><button type="button" class="tr-admin-btn tr-admin-btn-light" ${actif ? '' : 'disabled'} onclick="trLabReglage({ia_quota_jour:Math.max(0,Math.min(500,Number(document.getElementById('trLabQuota').value)||0))})">Quota</button>`, 'Sans service connecté côté serveur, le Studio l’indique et ne simule rien.')}
      ${trV3Panneau('Contenu fourni', 'Installe les ressources de la bibliothèque (sections, modèles, palettes, typographies, animations) et les 10 thèmes de démonstration, en état « test ».', trLabChip('Idempotent', ''), `<button type="button" class="tr-admin-btn tr-admin-btn-gold" ${actif ? '' : 'disabled'} onclick="trLabV3InstallerFournis()">Installer / compléter</button>`, 'Rien d’existant n’est modifié ; aucun thème n’est mis à disposition ni appliqué.')}
      ${trV3Panneau('Catégories de thèmes', 'Cliquez une catégorie pour la désactiver ou la réactiver.', '', `<div id="trLabCats" class="trlab-barre" style="margin:0"></div><input class="tr-admin-input" id="trLabNvCat2" placeholder="Nouvelle catégorie" maxlength="60"><button type="button" class="tr-admin-btn tr-admin-btn-light" onclick="trLabCategorie()">Ajouter</button>`, `Dernière modification des réglages : ${trLabD(r.maj_le)}.`)}</div>`;
}
async function trLabV3InstallerFournis() {
  if (!confirm('Installer les ressources fournies et les thèmes de démonstration ?\n\nLes éléments déjà présents ne sont ni recréés ni modifiés. Les thèmes sont créés en « test », invisibles des restaurants.')) return;
  try {
    trAdminSetNotice('Lecture du paquet…', false);
    const rep = await fetch('/assets/data/laboratoire-fournis.json', {cache: 'no-store'}); if (!rep.ok) throw new Error('Paquet introuvable (' + rep.status + ').');
    const p = await rep.json(); if (p.format !== 'terangaresto-fournis') throw new Error('Paquet invalide.');
    const r = await trLabAction('tr_admin_theme_installer_fournis', {p_ressources: p.ressources || [], p_themes: p.themes || []});
    trAdminSetNotice(`Installation terminée : ${r.ressources_ajoutees} ressource(s) et ${r.themes_ajoutes} thème(s) ajoutés (${r.ressources_systeme} ressources fournies, ${r.themes} thèmes au total).`, false);
    trLab.cache = {}; trLabRecharger();
  } catch (e) { trAdminSetNotice(e.message, true); }
}

/* ================================================================================================
   BIBLIOTHÈQUE v3
   ================================================================================================ */
const TR_V3_BIBLIOS = [
  {id: 'themes', nom: 'Thèmes', icone: 'fa-palette', desc: 'Thèmes complets avec leurs pages : ouvrir, prévisualiser, modifier, dupliquer, renommer, classer, publier.', couleur: '#c9962f'},
  {id: 'section', nom: 'Sections', icone: 'fa-layer-group', desc: 'Sections prêtes à insérer. Sélection multiple, favoris, masquage dans le Studio sans suppression.', couleur: '#7c3aed'},
  {id: 'modele', nom: 'Modèles de pages', icone: 'fa-file-lines', desc: 'Pages complètes issues des thèmes de démonstration.', couleur: '#2563eb'},
  {id: 'produits', nom: 'Produits', icone: 'fa-bowl-food', desc: 'Produits réels des restaurants, lus en direct, jamais copiés ; plusieurs styles de présentation.', couleur: '#16a34a'},
  {id: 'icones', nom: 'Icônes', icone: 'fa-icons', desc: 'Parcourir, rechercher, filtrer ; couleur, taille et graisse ; favoris.', couleur: '#0f766e'},
  {id: 'typographie', nom: 'Typographies', icone: 'fa-font', desc: 'Paires de polices titres / texte / boutons ; créez et enregistrez les vôtres.', couleur: '#4f46e5'},
  {id: 'animation', nom: 'Animations', icone: 'fa-wand-magic-sparkles', desc: 'Animations prévisualisables, y compris les vôtres en CSS vérifié.', couleur: '#db2777'},
  {id: 'composant', nom: 'Boutons et composants', icone: 'fa-hand-pointer', desc: 'Boutons, cartes, badges et composants de code réutilisables.', couleur: '#ea580c'},
  {id: 'media', nom: 'Images et médias', icone: 'fa-images', desc: 'Images et vidéos des thèmes, séparées des photos de produits.', couleur: '#0891b2'},
  {id: 'perso', nom: 'Mes créations', icone: 'fa-puzzle-piece', desc: 'Sections et composants enregistrés depuis le Mode visuel et le Mode code.', couleur: '#65a30d'},
  {id: 'palette', nom: 'Palettes et styles', icone: 'fa-swatchbook', desc: 'Palettes de couleurs et styles d’éléments.', couleur: '#9333ea'}];

async function trLabRubriqueBiblio() {
  trV3Styles();
  const so = trLab.sous.bibliotheque;
  const retour = `<button type="button" class="tr-admin-btn tr-admin-btn-light" style="margin-bottom:10px" onclick="trLabPage('bibliotheque','accueil')"><i class="fa-solid fa-arrow-left"></i> Toutes les bibliothèques</button>`;
  if (so === 'themes') return retour + await trLabV3BiblioThemes();
  if (so === 'produits') return retour + await trLabProduits();
  if (so === 'icones') return retour + await trLabV3Icones();
  if (so === 'ressources') return retour + await trLabRessources();
  const [c, tab, apercus] = await Promise.all([trLabRpc('tr_admin_theme_ressources_compteurs').catch(e => { if (e.code === 'MIGRATION_ABSENTE') return {ressources: {}, absent: true}; throw e; }), trLabRpc('tr_admin_theme_tableau'),
    trLabRpc('tr_admin_theme_ressources', {p_bibliotheque: null, p_taille: 200}).catch(() => ({lignes: []}))]);
  const r = c.ressources || {}, n = b => (r[b] || {}).total || 0;
  const lignes = apercus.lignes || []; trLab.cache.ressources = lignes;
  const l = await trLabRpc('tr_admin_theme_liste', {p_filtre: 'tous', p_tri: 'maj', p_taille: 4}); trV3.themes = l.lignes || [];
  const mesCreations = (await Promise.all(['section', 'composant', 'modele'].map(b => trLabRpc('tr_admin_theme_ressources', {p_bibliotheque: b, p_taille: 200}).catch(() => ({lignes: []}))))).flatMap(x => x.lignes || []).filter(x => x.origine !== 'systeme');
  const icones = trV3ListeIcones();
  const compte = {themes: (tab.compteurs || {}).tous || 0, section: n('section'), modele: n('modele'), media: n('media'), animation: n('animation'), composant: n('composant'), typographie: n('typographie'),
    palette: n('palette') + n('style'), icones: icones.length, produits: null, perso: mesCreations.length};
  const bande = b => {
    const de = f => lignes.filter(f).slice(0, 4);
    let items = [];
    if (b === 'themes') return trV3.themes.slice(0, 4).map(t => `<div>${trV3ApercuTheme(t).replace('class="trv3-apercu"', 'class="trv3-apercu" style="position:absolute;inset:0;aspect-ratio:auto"')}</div>`).join('');
    if (b === 'icones') return ['fa-utensils', 'fa-pepper-hot', 'fa-motorcycle', 'fa-mug-hot'].map(i => `<div><i class="fa-solid ${i}" style="font-size:34px;color:#0f766e"></i></div>`).join('');
    if (b === 'produits') return ['fa-bowl-rice', 'fa-burger', 'fa-fish', 'fa-glass-water'].map(i => `<div style="flex-direction:column;gap:6px"><i class="fa-solid ${i}" style="font-size:26px;color:#16a34a"></i><small style="font-size:10.5px">Données en direct</small></div>`).join('');
    if (b === 'perso') { items = mesCreations.slice(0, 4); mesCreations.slice(0, 4).forEach(x => { if (!lignes.includes(x)) lignes.push(x); }); }
    else if (b === 'palette') items = de(x => x.bibliotheque === 'palette');
    else items = de(x => x.bibliotheque === b);
    if (!items.length) return '<div style="grid-column:1/-1;aspect-ratio:auto;padding:22px;font-size:12px">Aucun élément pour l’instant</div>';
    return items.map(x => `<div>${trV3VisuelRessource(x, true)}</div>`).join('');
  };
  return `${c.absent ? '<div class="tr-admin-callout" style="margin-bottom:10px">La bibliothèque v2 n’est pas encore installée sur le serveur (migration non appliquée).</div>' : ''}
    ${!n('section') && !c.absent ? '<div class="tr-admin-callout" style="margin-bottom:10px">Les ressources fournies ne sont pas installées. <button type="button" class="tr-admin-inline-link" onclick="trLabV3InstallerFournis()">Installer les ressources et les 10 thèmes de démonstration</button></div>' : ''}
    <div class="trv3-rangees">${TR_V3_BIBLIOS.map(b => `<div class="trv3-rangee" role="button" tabindex="0" style="--c:${b.couleur}" onclick="trLabOuvrirBiblioV2('${b.id}')" onkeydown="if(event.key==='Enter')trLabOuvrirBiblioV2('${b.id}')">
      <div class="tete"><span class="ic"><i class="fa-solid ${b.icone}"></i></span><strong>${trV3E(b.nom)}</strong><small>${trV3E(b.desc)}</small><span class="nb">${compte[b.id] == null ? 'Données en direct' : compte[b.id] + ' élément(s)'} →</span></div>
      <div class="trv3-bande">${bande(b.id)}</div></div>`).join('')}</div>`;
}
function trLabOuvrirBiblioV2(id) {
  if (id === 'themes' || id === 'produits' || id === 'icones') return trLabPage('bibliotheque', id);
  Object.assign(trLab.ress, {biblio: id, q: '', categorie: '', page: 1, archives: false, favoris: false}); trV3.sel = new Set();
  trLabPage('bibliotheque', 'ressources');
}
function trLabOuvrirBiblio(filtre, tri) { Object.assign(trLab.biblio, {filtre: TR_LAB_BIBLIO[filtre] ? filtre : 'tous', page: 1, tri: tri || trLab.biblio.tri}); trLabPage('bibliotheque', 'themes'); }

async function trLabV3BiblioThemes() {
  const b = trLab.biblio; void trThemeImagesCharger(true);
  const [ref, tab, l] = await Promise.all([trLabReferences(), trLabRpc('tr_admin_theme_tableau'), 
    trLabRpc('tr_admin_theme_liste', {p_filtre: b.filtre, p_recherche: b.q || null, p_tri: b.tri, p_page: b.page, p_taille: 24, p_categorie: b.categorie || null, p_etiquette: b.etiquette || null})]);
  const k = tab.compteurs || {}, info = TR_LAB_BIBLIO[b.filtre], pages = Math.max(1, Math.ceil((l.total || 0) / 24));
  trV3.themes = l.lignes || [];
  const barre = `<div class="trlab-barre">
    <select class="tr-admin-select" aria-label="Filtre" onchange="trLabOuvrirBiblio(this.value)">${Object.entries(TR_LAB_BIBLIO).map(([id, [t]]) => `<option value="${id}" ${b.filtre === id ? 'selected' : ''}>${trV3E(t)} (${Number(k[id] || 0)})</option>`).join('')}</select>
    <input class="tr-admin-input" type="search" placeholder="Rechercher (nom, identifiant, description)" aria-label="Rechercher" value="${trV3E(b.q)}" onkeydown="if(event.key==='Enter'){trLab.biblio.q=this.value;trLab.biblio.page=1;trLabRecharger()}" style="flex:1 1 220px">
    <select class="tr-admin-select" aria-label="Catégorie" onchange="trLab.biblio.categorie=this.value;trLab.biblio.page=1;trLabRecharger()"><option value="">Toutes catégories</option>${ref.categories.map(c => `<option value="${c.id}" ${c.id === b.categorie ? 'selected' : ''}>${trV3E(c.nom)}</option>`).join('')}</select>
    <select class="tr-admin-select" aria-label="Étiquette" onchange="trLab.biblio.etiquette=this.value;trLab.biblio.page=1;trLabRecharger()"><option value="">Toutes étiquettes</option>${ref.etiquettes.map(e => `<option value="${e.id}" ${e.id === b.etiquette ? 'selected' : ''}>${trV3E(e.nom)}</option>`).join('')}</select>
    <select class="tr-admin-select" aria-label="Tri" onchange="trLab.biblio.tri=this.value;trLabRecharger()">${[['maj', 'Dernière modification'], ['nom', 'Nom'], ['creation', 'Création'], ['publication', 'Publication'], ['populaires', 'Popularité'], ['vitrine', 'Ordre de la boutique']].map(([v, t]) => `<option value="${v}" ${v === b.tri ? 'selected' : ''}>${t}</option>`).join('')}</select>
    <button type="button" class="tr-admin-btn tr-admin-btn-gold" onclick="trLabNouveauTheme()"><i class="fa-solid fa-plus"></i> Nouveau thème</button></div>`;
  const pagination = pages > 1 ? `<div class="trlab-barre" style="justify-content:center;margin-top:10px"><button type="button" class="tr-admin-btn tr-admin-btn-light" ${b.page <= 1 ? 'disabled' : ''} onclick="trLab.biblio.page--;trLabRecharger()">Précédent</button><span class="tr-admin-muted">Page ${b.page} / ${pages} · ${l.total} thème(s)</span><button type="button" class="tr-admin-btn tr-admin-btn-light" ${b.page >= pages ? 'disabled' : ''} onclick="trLab.biblio.page++;trLabRecharger()">Suivant</button></div>` : `<p class="tr-admin-muted" style="margin-top:8px">${l.total} thème(s)</p>`;
  setTimeout(trLabV3MiniaturesThemes, 0);
  return trAdminPanel(info[0], barre + (trV3.themes.length ? `<div class="trv3-themes">${trV3.themes.map(t => trV3CarteTheme(t, 'biblio')).join('')}</div>` + pagination
    : `<div class="tr-admin-empty">${b.q || b.categorie || b.etiquette ? 'Aucun thème ne correspond à cette recherche ou à ces filtres.' : 'Aucun thème dans cette liste.'}</div>`), info[1]);
}

/* --- ressources : sections, modèles, composants, médias, animations, typographies, palettes, créations --- */
const TR_V3_LIBELLES = {section: 'Sections', modele: 'Modèles de pages', media: 'Images et médias', animation: 'Animations', composant: 'Boutons et composants', palette: 'Palettes', typographie: 'Typographies', style: 'Styles d’éléments', perso: 'Mes créations', icone: 'Icônes favorites'};
function trV3VisuelRessource(x, petit) {
  const c = x.contenu || {};
  if (x.bibliotheque === 'media') { const u = c.url || x.apercu; return /\.(mp4|webm)(\?|$)/i.test(u || '') ? '<i class="fa-solid fa-film" style="font-size:26px;color:#0891b2"></i>' : `<img src="${trV3E(u)}" alt="" loading="lazy">`; }
  if (x.bibliotheque === 'palette' && c.tokens) return `<div style="position:absolute;inset:0;display:flex">${['primary', 'secondary', 'dark', 'lightBg', 'cardBg'].map(k => `<span style="flex:1;background:${trV3E(c.tokens[k] || '#eee')}"></span>`).join('')}</div>`;
  if (x.bibliotheque === 'typographie' && c.tokens) { trThemeChargerPolicesSure([c.tokens.fontHeading, c.tokens.fontBody]); return `<div style="padding:8px;text-align:left;width:100%"><div style="font:${c.tokens.graisseTitres || 700} ${petit ? 17 : 22}px '${trV3E(c.tokens.fontHeading || '')}',serif;color:#1f2330">Aa ${trV3E(c.tokens.fontHeading || '')}</div><div style="font:${petit ? 11 : 12.5}px '${trV3E(c.tokens.fontBody || '')}',sans-serif;color:#555">${trV3E(c.tokens.fontBody || '')} — texte courant</div></div>`; }
  if (x.bibliotheque === 'animation' && c.anim) return `<div class="trv3-anim-mini" data-v3-anim="${trV3E(x.id)}" style="width:56px;height:38px;border-radius:10px;background:linear-gradient(135deg,#db2777,#f472b6)"></div>`;
  if (x.bibliotheque === 'icone' && c.classe) return `<i class="${trV3E(c.classe)}" style="font-size:34px;color:${trV3E(c.couleur || '#0f766e')}"></i>`;
  if (x.bibliotheque === 'style') return '<i class="fa-solid fa-brush" style="font-size:24px"></i>';
  if (x.apercu) return `<img src="${trV3E(x.apercu)}" alt="" loading="lazy">`;
  return `<div class="trstu-vign" data-mini="ress:${trV3E(x.id)}" data-mini-largeur="1200" style="position:absolute;inset:0"></div>`;
}
function trThemeChargerPolicesSure(l) { try { if (typeof trThemeChargerPolices === 'function') trThemeChargerPolices(l.filter(Boolean)); } catch (e) {} }

async function trLabRessources() {
  const s = trLab.ress, perso = s.biblio === 'perso', pal = ['palette', 'style'].includes(s.biblio);
  let l, lignes;
  if (perso) { // « Mes créations » : sections, composants et modèles créés par l'administration (toutes pages confondues)
    const parts = await Promise.all(['section', 'composant', 'modele'].map(b => trLabRpc('tr_admin_theme_ressources', {p_bibliotheque: b, p_recherche: s.q || null, p_categorie: s.categorie || null, p_favoris: s.favoris, p_archives: s.archives, p_page: 1, p_taille: 200})));
    const toutes = parts.flatMap(x => x.lignes || []).filter(x => x.origine !== 'systeme');
    l = {total: toutes.length, categories: [...new Set(parts.flatMap(x => x.categories || []))]}; lignes = toutes.slice((s.page - 1) * 48, s.page * 48);
  } else { l = await trLabRpc('tr_admin_theme_ressources', {p_bibliotheque: s.biblio, p_recherche: s.q || null, p_categorie: s.categorie || null, p_favoris: s.favoris, p_archives: s.archives, p_page: s.page, p_taille: 48}); lignes = l.lignes || []; }
  trLab.cache.ressources = lignes;
  const pages = Math.max(1, Math.ceil((l.total || 0) / 48));
  const insertable = x => ['section', 'modele', 'composant'].includes(x.bibliotheque);
  const nSel = trV3.sel.size;
  const lot = nSel ? `<div class="trv3-lot"><strong>${nSel} sélectionné(s)</strong>
      <button type="button" class="tr-admin-btn tr-admin-btn-light" onclick="trV3Lot('favori')">★ Favoris</button>
      <button type="button" class="tr-admin-btn tr-admin-btn-light" onclick="trV3Lot('masquer')">Masquer dans le Studio</button>
      <button type="button" class="tr-admin-btn tr-admin-btn-light" onclick="trV3Lot('afficher')">Afficher dans le Studio</button>
      <button type="button" class="tr-admin-btn tr-admin-btn-light" onclick="trV3AjouterTrousse()">Ajouter à la trousse d’un thème</button>
      ${trLab.studio.themeId ? `<button type="button" class="tr-admin-btn tr-admin-btn-gold" onclick="trV3InsererSelection()">Insérer dans « ${trV3E((trLab.studio.fiche || {}).nom || 'le thème ouvert')} »</button>` : ''}
      <button type="button" class="tr-admin-btn tr-admin-btn-light" onclick="trV3Lot('archiver')">Archiver</button>
      <button type="button" class="tr-admin-btn tr-admin-btn-light" onclick="trV3.sel=new Set();trLabRecharger()">Tout désélectionner</button></div>` : '';
  const cartes = lignes.map(x => `<article class="${trV3.sel.has(x.id) ? 'sel' : ''}"><input type="checkbox" class="coche" aria-label="Sélectionner ${trV3E(x.nom)}" ${trV3.sel.has(x.id) ? 'checked' : ''} onchange="this.checked?trV3.sel.add('${x.id}'):trV3.sel.delete('${x.id}');trLabRecharger()">
      <div class="vis" ${x.bibliotheque === 'animation' ? `onmouseenter="trV3JouerAnim('${x.id}',this)"` : ''}>${trV3VisuelRessource(x)}</div>
      <div class="corps"><strong>${x.favori ? '<span title="Favori" style="color:#c9962f">★</span> ' : ''}${trV3E(x.nom)}</strong>
        <small>${trV3E(TR_V3_LIBELLES[x.bibliotheque] || x.bibliotheque)}${x.categorie ? ' · ' + trV3E(x.categorie) : ''} · ${x.origine === 'systeme' ? 'TerangaResto' : x.origine === 'ia' ? 'IA' : x.origine === 'import' ? 'Importé' : 'Personnalisé'} · v${x.version}</small>
        ${x.masque_studio ? `<span>${trLabChip('Masqué dans le Studio', 'warn')}</span>` : ''}
        ${x.description ? `<p>${trV3E(x.description.slice(0, 120))}</p>` : ''}
        <div class="outils">${s.archives ? `<button type="button" class="tr-admin-btn tr-admin-btn-light" onclick="trLabRessAction('${x.id}','desarchiver')">Désarchiver</button>${x.origine !== 'systeme' ? `<button type="button" class="tr-admin-btn tr-admin-btn-light" onclick="trLabRessSupprimer('${x.id}')">Supprimer…</button>` : ''}`
          : `<button type="button" class="trlab-icone" title="${x.favori ? 'Retirer des favoris' : 'Ajouter aux favoris'}" aria-label="Favori" onclick="trLabRessAction('${x.id}','${x.favori ? 'defavori' : 'favori'}')">${x.favori ? '★' : '☆'}</button>
            <button type="button" class="tr-admin-btn tr-admin-btn-light" onclick="trLabRessDetail('${x.id}')">Aperçu</button>
            ${insertable(x) ? `<button type="button" class="tr-admin-btn tr-admin-btn-light" onclick="trLabRessVersStudio('${x.id}')">Insérer</button>` : ''}
            ${x.bibliotheque === 'composant' && trV3EstCode(x) ? `<button type="button" class="tr-admin-btn tr-admin-btn-light" onclick="trV3OuvrirEnCode('${x.id}')">Modifier le code</button>` : ''}
            <button type="button" class="tr-admin-btn tr-admin-btn-light" onclick="trLabRessAction('${x.id}','${x.masque_studio ? 'afficher' : 'masquer'}')">${x.masque_studio ? 'Afficher' : 'Masquer'}</button>
            <button type="button" class="tr-admin-btn tr-admin-btn-light" onclick="trLabRessModifier('${x.id}')">${x.origine === 'systeme' ? 'Détails' : 'Modifier'}</button>
            <button type="button" class="tr-admin-btn tr-admin-btn-light" onclick="trLabRessAction('${x.id}','dupliquer')">Dupliquer</button>
            <button type="button" class="tr-admin-btn tr-admin-btn-light" onclick="trLabRessAction('${x.id}','archiver')">Archiver</button>`}</div></div></article>`).join('');
  const creer = s.biblio === 'media' ? `<button type="button" class="tr-admin-btn tr-admin-btn-gold" onclick="trStuImporterMedia(null,()=>trLabRecharger())"><i class="fa-solid fa-upload"></i> Importer</button>`
    : s.biblio === 'typographie' ? `<button type="button" class="tr-admin-btn tr-admin-btn-gold" onclick="trV3NouvelleTypo()"><i class="fa-solid fa-plus"></i> Créer une paire</button>`
    : s.biblio === 'animation' ? `<button type="button" class="tr-admin-btn tr-admin-btn-gold" onclick="trV3NouvelleAnim()"><i class="fa-solid fa-plus"></i> Créer une animation</button>`
    : ['perso', 'section', 'composant', 'modele'].includes(s.biblio) ? `<span class="tr-admin-muted" style="font-size:11.5px">Créez depuis le Studio : sélection → « Enregistrer dans la bibliothèque », ou Mode code → « Nouveau composant ».</span>`
    : `<button type="button" class="tr-admin-btn tr-admin-btn-gold" onclick="trLabRessModifier(null)"><i class="fa-solid fa-plus"></i> Nouveau</button>`;
  setTimeout(() => { const g = document.getElementById('trV3Ress'); if (g) { void trThemeChargerRendu().then(() => { trStuMiniatures(g); g.querySelectorAll('[data-v3-anim]').forEach(el => trV3JouerAnim(el.dataset.v3Anim, el.parentElement, true)); }); } }, 0);
  return (pal ? `<div class="trlab-tabs">${['palette', 'style'].map(b => `<button type="button" class="tr-admin-btn ${s.biblio === b ? 'tr-admin-btn-dark' : 'tr-admin-btn-light'}" onclick="trLab.ress.biblio='${b}';trLab.ress.page=1;trLabRecharger()">${TR_V3_LIBELLES[b]}</button>`).join('')}</div>` : '')
    + trAdminPanel(TR_V3_LIBELLES[s.biblio] || 'Bibliothèque', `<div class="trlab-barre">
      <input class="tr-admin-input" type="search" placeholder="Rechercher (nom, description, étiquette)" value="${trV3E(s.q)}" style="flex:1 1 220px" onkeydown="if(event.key==='Enter'){trLab.ress.q=this.value;trLab.ress.page=1;trLabRecharger()}">
      <select class="tr-admin-select" aria-label="Catégorie" onchange="trLab.ress.categorie=this.value;trLab.ress.page=1;trLabRecharger()"><option value="">Toutes catégories</option>${(l.categories || []).map(c => `<option ${c === s.categorie ? 'selected' : ''}>${trV3E(c)}</option>`).join('')}</select>
      <label style="font-size:12.5px;display:inline-flex;gap:5px;align-items:center"><input type="checkbox" ${s.favoris ? 'checked' : ''} onchange="trLab.ress.favoris=this.checked;trLab.ress.page=1;trLabRecharger()"> Favoris</label>
      <label style="font-size:12.5px;display:inline-flex;gap:5px;align-items:center"><input type="checkbox" ${s.archives ? 'checked' : ''} onchange="trLab.ress.archives=this.checked;trLab.ress.page=1;trLabRecharger()"> Archives</label>
      <button type="button" class="tr-admin-btn tr-admin-btn-light" onclick="${lignes.map(x => `trV3.sel.add('${x.id}');`).join('')}trLabRecharger()">Tout sélectionner</button>${creer}</div>
    ${lot}${lignes.length ? `<div class="trv3-ress" id="trV3Ress">${cartes}</div>${pages > 1 ? `<div class="trlab-barre" style="justify-content:center;margin-top:10px"><button type="button" class="tr-admin-btn tr-admin-btn-light" ${s.page <= 1 ? 'disabled' : ''} onclick="trLab.ress.page--;trLabRecharger()">Précédent</button><span class="tr-admin-muted">Page ${s.page} / ${pages}</span><button type="button" class="tr-admin-btn tr-admin-btn-light" ${s.page >= pages ? 'disabled' : ''} onclick="trLab.ress.page++;trLabRecharger()">Suivant</button></div>` : ''}`
      : `<div class="tr-admin-empty">${s.q || s.categorie || s.favoris ? 'Aucun élément ne correspond à ces critères.' : s.archives ? 'Aucun élément archivé.' : 'Cette bibliothèque est vide pour l’instant.'}</div>`}`,
    'Masquer retire un élément des outils du Studio sans le supprimer. Les éléments fournis par TerangaResto ne se modifient pas : dupliquez-les. Suppression possible uniquement après archivage et si aucun thème ne les utilise.');
}
function trV3EstCode(x) { const n = (x.contenu || {}).noeud; let ok = false; if (n) TRB.parcourir([n], y => { if (y.type === 'code') ok = true; }); return ok; }
function trV3OuvrirEnCode(id) {
  if (!trLab.studio.themeId) { trAdminSetNotice('Ouvrez un thème dans le Studio : le composant s’édite dans Mode code avancé → Composants.', true); trLabPage('studio', 'code'); return; }
  trIde.composants = null; trIde.fichierVoulu = id; trLabPage('studio', 'code');
}
async function trV3Lot(action) {
  const ids = [...trV3.sel]; if (!ids.length) return;
  if (action === 'archiver' && !confirm(`Archiver ${ids.length} élément(s) ? Ils restent récupérables dans « Archives ».`)) return;
  let ok = 0; for (const id of ids) { try { await trLabRpc('tr_admin_theme_ressource_action', {p_id: id, p_action: action}); ok++; } catch (e) { trAdminSetNotice(e.message, true); } }
  trAdminSetNotice(`${ok} élément(s) mis à jour.`, false); if (action === 'archiver') trV3.sel = new Set(); trLabRecharger();
}
async function trV3InsererSelection() {
  const ids = [...trV3.sel].filter(id => { const x = (trLab.cache.ressources || []).find(r => r.id === id); return x && ['section', 'modele', 'composant'].includes(x.bibliotheque); });
  if (!ids.length) { trAdminSetNotice('Sélectionnez des sections, modèles ou composants.', true); return; }
  trLab.sous.studio = 'editeur'; trLab.page = 'studio';
  await trLabCharger(trAdminLoadToken);
  const noeuds = []; for (const id of ids) noeuds.push(...await trStuNoeudsRessource(id));
  if (noeuds.length) trStuModifier(() => { noeuds.forEach(n => trStuInserer(n, null)); trStu.sel = noeuds[0].id; }, `Insertion de ${noeuds.length} élément(s) de la bibliothèque`);
  trV3.sel = new Set();
}
async function trV3AjouterTrousse() {
  const l = await trLabRpc('tr_admin_theme_liste', {p_filtre: 'tous', p_tri: 'nom', p_taille: 100});
  trLabModale(`<h3 style="margin:0 0 8px">Ajouter à la trousse d’un thème</h3><p class="tr-admin-muted" style="font-size:12.5px">La trousse d’un thème est une sélection de <strong>références</strong> (identifiant + version stable), pas de copies : ces éléments apparaissent en tête du panneau « Bibliothèque » du Studio pour ce thème.</p>
    <select class="tr-admin-select" id="trV3TrTheme" style="width:100%">${(l.lignes || []).map(t => `<option value="${t.id}">${trV3E(t.nom)}</option>`).join('')}</select>
    <div class="trlab-barre" style="justify-content:flex-end;margin-top:10px"><button type="button" class="tr-admin-btn tr-admin-btn-light" onclick="trLabFermerModale()">Annuler</button><button type="button" class="tr-admin-btn tr-admin-btn-gold" onclick="trV3EnregistrerTrousse(document.getElementById('trV3TrTheme').value)">Ajouter ${trV3.sel.size} élément(s)</button></div>`);
}
async function trV3EnregistrerTrousse(themeId) {
  try {
    const f = await trLabRpc('tr_admin_theme_lire', {p_theme: themeId});
    let d, css = '', emp = null;
    if (f.brouillon) { d = f.brouillon.definition; css = f.brouillon.css || ''; emp = f.brouillon.empreinte; }
    else { const v = await trV3Definition(f); if (!v) throw new Error('Ce thème n’a aucune version.'); d = v.definition; css = v.css || ''; }
    d.trousse = d.trousse || {}; const res = d.trousse.ressources = Array.isArray(d.trousse.ressources) ? d.trousse.ressources : [];
    for (const id of trV3.sel) { const x = (trLab.cache.ressources || []).find(r => r.id === id); if (!res.some(y => y.id === id)) res.push({id, version: x ? x.version : 1}); }
    await trLabAction('tr_admin_theme_enregistrer_brouillon', {p_theme: themeId, p_definition: d, p_css: css, p_empreinte_attendue: emp}, `Trousse du thème « ${f.nom} » : ${res.length} référence(s).`);
    if (trLab.studio.themeId === themeId) Object.assign(trLab.studio, {def: null, fiche: null});
    trV3.sel = new Set(); trLabFermerModale(); trLabRecharger();
  } catch (e) { trAdminSetNotice(e.message, true); }
}

/* --- animations : aperçu en direct, création avec CSS vérifié --- */
function trV3JouerAnim(id, zone, boucle) {
  const x = (trLab.cache.ressources || []).find(r => r.id === id); if (!x || !zone || typeof TRB === 'undefined') return;
  const c = x.contenu || {}, a = c.anim || {}, e = a.entree || a.continue || a.survol || {};
  let st = zone.querySelector('style'); if (!st) { st = document.createElement('style'); zone.appendChild(st); }
  st.textContent = TRB.keyframes + (c.css && !TRB.cssInterdit(c.css) ? c.css : '');
  const el = zone.querySelector('[data-v3-anim],.scene>div'); if (!el) return;
  const nom = e.nom || ('trb-' + (e.type || 'fondu'));
  el.style.animation = 'none'; void el.offsetWidth;
  el.style.animation = `${nom} ${Number(e.duree) || 900}ms ${e.easing || 'ease-out'} ${Number(e.delai) || 0}ms ${boucle ? 'infinite alternate' : '1'} both`;
}
function trV3NouvelleAnim() {
  const types = Object.entries((TRB.animations && TRB.animations.entree) || {}).filter(([k]) => k !== 'aucune');
  trLabModale(`<h3 style="margin:0 0 8px">Créer une animation</h3><div class="trlab-champs">
    <div class="trlab-champ"><label for="trV3AnNom">Nom</label><input class="tr-admin-input" id="trV3AnNom" maxlength="80" placeholder="ex. Rebond doux"></div>
    <div class="trlab-champ"><label for="trV3AnType">Base</label><select class="tr-admin-select" id="trV3AnType" onchange="trV3ApercuAnim()"><option value="">Animation personnalisée (CSS)</option>${types.map(([k, l]) => `<option value="${trV3E(k)}">${trV3E(l)}</option>`).join('')}</select></div>
    <div class="trlab-champ"><label for="trV3AnDur">Durée (ms)</label><input class="tr-admin-input" type="number" id="trV3AnDur" value="900" min="100" max="10000" oninput="trV3ApercuAnim()"></div>
    <div class="trlab-champ"><label for="trV3AnDel">Délai (ms)</label><input class="tr-admin-input" type="number" id="trV3AnDel" value="0" min="0" max="10000" oninput="trV3ApercuAnim()"></div></div>
    <div class="trlab-champ" style="margin-top:8px"><label for="trV3AnCss">CSS (@keyframes ; vérifié avant enregistrement)</label><textarea class="trstu-code" id="trV3AnCss" style="min-height:130px" spellcheck="false" oninput="trV3ApercuAnim()">@keyframes rebond-doux {\n  0% { transform: translateY(30px); opacity: 0 }\n  60% { transform: translateY(-6px); opacity: 1 }\n  100% { transform: none }\n}</textarea><div id="trV3AnErr" class="tr-admin-muted" style="font-size:11.5px"></div></div>
    <div class="trv3-anim" style="margin-top:8px"><div class="scene" id="trV3AnScene"><div></div></div><div class="bas"><span>Aperçu en direct</span><button type="button" class="tr-admin-btn tr-admin-btn-light" onclick="trV3ApercuAnim()">Rejouer</button></div></div>
    <div class="trlab-barre" style="justify-content:flex-end;margin-top:10px"><button type="button" class="tr-admin-btn tr-admin-btn-light" onclick="trLabFermerModale()">Annuler</button><button type="button" class="tr-admin-btn tr-admin-btn-gold" onclick="trV3EnregistrerAnim()">Enregistrer dans la bibliothèque</button></div>`);
  trV3ApercuAnim();
}
function trV3LireAnim() {
  const type = document.getElementById('trV3AnType').value, css = document.getElementById('trV3AnCss').value.trim();
  const nomKf = (/@keyframes\s+([A-Za-z][\w-]*)/.exec(css) || [])[1];
  return {type, css: type ? '' : css, nomKf, duree: Math.max(100, Math.min(10000, Number(document.getElementById('trV3AnDur').value) || 900)), delai: Math.max(0, Math.min(10000, Number(document.getElementById('trV3AnDel').value) || 0))};
}
function trV3ApercuAnim() {
  const a = trV3LireAnim(), z = document.getElementById('trV3AnScene'), err = document.getElementById('trV3AnErr'); if (!z) return;
  const interdit = a.css ? TRB.cssInterdit(a.css) : ''; err.textContent = interdit ? 'CSS refusé : ' + interdit : (!a.type && !a.nomKf ? 'Déclarez un @keyframes nommé.' : '');
  let st = z.querySelector('style'); if (!st) { st = document.createElement('style'); z.appendChild(st); } st.textContent = TRB.keyframes + (interdit ? '' : a.css);
  const el = z.querySelector('div'); el.style.animation = 'none'; void el.offsetWidth;
  el.style.animation = `${a.type ? 'trb-' + a.type : a.nomKf} ${a.duree}ms ease-out ${a.delai}ms 1 both`;
}
async function trV3EnregistrerAnim() {
  const a = trV3LireAnim(), nom = document.getElementById('trV3AnNom').value.trim();
  if (!nom) { trAdminSetNotice('Indiquez un nom.', true); return; }
  if (!a.type && (!a.nomKf || TRB.cssInterdit(a.css))) { trAdminSetNotice('CSS invalide ou refusé.', true); return; }
  const contenu = a.type ? {anim: {entree: {type: a.type, duree: a.duree, delai: a.delai}}} : {anim: {entree: {type: 'perso', nom: a.nomKf, duree: a.duree, delai: a.delai}}, css: a.css};
  try { await trLabAction('tr_admin_theme_ressource_enregistrer', {p_id: null, p_valeurs: {bibliotheque: 'animation', nom, categorie: a.type ? 'Prédéfinies' : 'Personnalisées', contenu}}, 'Animation enregistrée.'); trLabFermerModale(); trLabRecharger(); } catch (e) {}
}

/* --- typographies : créer et enregistrer ses paires --- */
function trV3NouvelleTypo() {
  const t = trV3.typo, polices = typeof TR_THEME_POLICES !== 'undefined' ? TR_THEME_POLICES : ['Manrope', 'Playfair Display'];
  const sel = (cle, lib) => `<div class="trlab-champ"><label>${lib}</label><select class="tr-admin-select" data-typo="${cle}">${polices.map(p => `<option ${p === t[cle] ? 'selected' : ''}>${trV3E(p)}</option>`).join('')}</select></div>`;
  const num = (cle, lib, min, max, pas) => `<div class="trlab-champ"><label>${lib}</label><input class="tr-admin-input" type="number" data-typo="${cle}" value="${t[cle]}" min="${min}" max="${max}" step="${pas || 1}"></div>`;
  trLabModale(`<h3 style="margin:0 0 8px">Créer une paire typographique</h3>
    <div class="trlab-champs" id="trV3TypoForm"><div class="trlab-champ"><label for="trV3TyNom">Nom</label><input class="tr-admin-input" id="trV3TyNom" maxlength="80" placeholder="ex. Élégance éditoriale"></div>
      ${sel('fontHeading', 'Police des titres')}${sel('fontBody', 'Police du texte')}${sel('fontButton', 'Police des boutons')}
      ${num('tailleTexte', 'Taille du texte (px)', 12, 22)}${num('graisseTitres', 'Graisse des titres', 300, 900, 100)}${num('espacementTitres', 'Espacement des lettres (em ×100)', -5, 30)}${num('interligne', 'Interligne', 1, 2.2, 0.05)}
      <div class="trlab-champ"><label>Alignement</label><select class="tr-admin-select" data-typo="alignement">${[['left', 'Gauche'], ['center', 'Centré'], ['right', 'Droite']].map(([v, l]) => `<option value="${v}" ${v === t.alignement ? 'selected' : ''}>${l}</option>`).join('')}</select></div>
      <div class="trlab-champ"><label>Casse des boutons</label><select class="tr-admin-select" data-typo="casseBoutons">${[['none', 'Normale'], ['uppercase', 'Majuscules']].map(([v, l]) => `<option value="${v}" ${v === t.casseBoutons ? 'selected' : ''}>${l}</option>`).join('')}</select></div></div>
    <div class="trv3-typo" id="trV3TypoApercu" style="margin-top:10px"></div>
    <div class="trlab-barre" style="justify-content:flex-end;margin-top:10px"><button type="button" class="tr-admin-btn tr-admin-btn-light" onclick="trLabFermerModale()">Annuler</button><button type="button" class="tr-admin-btn tr-admin-btn-gold" onclick="trV3EnregistrerTypo()">Enregistrer la paire</button></div>`);
  const f = document.getElementById('trV3TypoForm');
  f.addEventListener('input', e => { const k = e.target.dataset.typo; if (!k) return; t[k] = e.target.type === 'number' ? Number(e.target.value) : e.target.value; trV3ApercuTypo(); });
  f.addEventListener('change', e => { const k = e.target.dataset.typo; if (!k) return; t[k] = e.target.type === 'number' ? Number(e.target.value) : e.target.value; trV3ApercuTypo(); });
  trV3ApercuTypo();
}
function trV3ApercuTypo() {
  const t = trV3.typo, z = document.getElementById('trV3TypoApercu'); if (!z) return;
  trThemeChargerPolicesSure([t.fontHeading, t.fontBody, t.fontButton]);
  z.style.textAlign = t.alignement;
  z.innerHTML = `<div class="h" style="font-family:'${trV3E(t.fontHeading)}',serif;font-weight:${t.graisseTitres};letter-spacing:${t.espacementTitres / 100}em">Saveurs de Dakar</div>
    <div class="b" style="font-family:'${trV3E(t.fontBody)}',sans-serif;font-size:${t.tailleTexte}px;line-height:${t.interligne}">Une cuisine généreuse, préparée chaque jour avec des produits du marché. Commandez en ligne, en livraison ou à emporter.</div>
    <span class="btn" style="font-family:'${trV3E(t.fontButton)}',sans-serif;text-transform:${t.casseBoutons};align-self:${{left: 'flex-start', center: 'center', right: 'flex-end'}[t.alignement]}">Commander</span>`;
}
async function trV3EnregistrerTypo() {
  const nom = document.getElementById('trV3TyNom').value.trim(); if (!nom) { trAdminSetNotice('Indiquez un nom.', true); return; }
  const t = trV3.typo;
  try { await trLabAction('tr_admin_theme_ressource_enregistrer', {p_id: null, p_valeurs: {bibliotheque: 'typographie', nom, categorie: 'Mes paires', contenu: {tokens: {fontHeading: t.fontHeading, fontBody: t.fontBody, fontButton: t.fontButton, tailleTexte: String(t.tailleTexte), interligne: String(t.interligne), graisseTitres: String(t.graisseTitres), espacementTitres: String(t.espacementTitres), alignement: t.alignement, casseBoutons: t.casseBoutons}}}}, 'Paire typographique enregistrée.'); trLabFermerModale(); trLabRecharger(); } catch (e) {}
}

/* --- icônes : catalogue lu dans la feuille d'icônes réellement servie --- */
const TR_V3_ICO_CAT = {
  'Cuisine et boissons': /utensil|bowl|burger|pizza|fish|drumstick|egg|bread|cheese|carrot|lemon|pepper|apple|mug|coffee|wine|beer|glass|martini|cookie|ice-cream|cake|hotdog|bacon|shrimp|leaf|seedling|kitchen|spoon|blender|plate|jar|bottle|candy|stroopwafel/,
  'Commerce et commande': /cart|bag|basket|store|shop|tag|receipt|money|wallet|credit|coins|percent|gift|box|truck|motorcycle|bicycle|car|route|clock|calendar|ticket/,
  'Contact et lieux': /phone|envelope|location|map|globe|house|building|compass|signs|at|comment|message/,
  'Interface': /arrow|chevron|angle|caret|bars|xmark|check|plus|minus|magnifying|gear|sliders|filter|eye|heart|star|share|download|upload|link|lock|user|bell|circle|square|ellipsis|expand|compress|rotate|play|pause|volume/,
  'Réseaux sociaux': /^fa-(whatsapp|instagram|facebook|tiktok|twitter|youtube|snapchat|linkedin|pinterest|telegram|google)/};
function trV3ListeIcones() {
  if (trV3.icones) return trV3.icones;
  const infos = {};
  for (const sh of document.styleSheets) {
    if (!/icones\.css/.test(sh.href || '')) continue;
    let regles = []; try { regles = sh.cssRules; } catch (e) { continue; }
    for (const r of regles) {
      const sel = String(r.selectorText || ''); if (!/::?before/.test(sel)) continue;
      sel.split(',').forEach(x => { const m = /^\s*(?:\.fa-(regular|brands))?\.fa-([a-z0-9-]+)::?before\s*$/.exec(x); if (!m) return; const o = infos[m[2]] = infos[m[2]] || {}; if (m[1]) o[m[1]] = true; });
    }
  }
  trV3.icones = Object.keys(infos).sort().map(n => ({nom: 'fa-' + n, marque: !!infos[n].brands, contour: !!infos[n].regular, cat: Object.keys(TR_V3_ICO_CAT).find(k => TR_V3_ICO_CAT[k].test('fa-' + n)) || 'Autres'}));
  return trV3.icones;
}
async function trLabV3Icones() {
  const o = trV3.ico, toutes = trV3ListeIcones();
  let fav = {lignes: []}; try { fav = await trLabRpc('tr_admin_theme_ressources', {p_bibliotheque: 'icone', p_taille: 200}); } catch (e) {}
  trLab.cache.icoFav = fav.lignes || [];
  const favNoms = new Set(trLab.cache.icoFav.map(x => ((x.contenu || {}).classe || '').split(' ').pop()));
  const l = toutes.filter(i => (o.graisse !== 'regular' || i.contour || i.marque) && (!o.q || i.nom.includes(o.q.toLowerCase().trim())) && (!o.cat || i.cat === o.cat) && (!o.favoris || favNoms.has(i.nom)));
  const classe = i => `${i.marque ? 'fa-brands' : o.graisse === 'regular' && i.contour ? 'fa-regular' : 'fa-solid'} ${i.nom}`;
  return trAdminPanel('Icônes', `<div class="trlab-barre">
      <input class="tr-admin-input" type="search" placeholder="Rechercher (ex. pizza, livraison, panier)" value="${trV3E(o.q)}" style="flex:1 1 200px" oninput="clearTimeout(window.__trV3Ico);window.__trV3Ico=setTimeout(()=>{trV3.ico.q=this.value;trLabRecharger()},300)">
      <select class="tr-admin-select" aria-label="Catégorie" onchange="trV3.ico.cat=this.value;trLabRecharger()"><option value="">Toutes (${toutes.length})</option>${[...Object.keys(TR_V3_ICO_CAT), 'Autres'].map(c => `<option ${c === o.cat ? 'selected' : ''}>${c}</option>`).join('')}</select>
      <label style="font-size:12.5px;display:inline-flex;gap:5px;align-items:center">Couleur <input type="color" value="${o.couleur}" onchange="trV3.ico.couleur=this.value;trLabRecharger()"></label>
      <label style="font-size:12.5px;display:inline-flex;gap:5px;align-items:center">Taille <input type="range" min="16" max="64" value="${o.taille}" onchange="trV3.ico.taille=Number(this.value);trLabRecharger()"></label>
      <select class="tr-admin-select" aria-label="Graisse" onchange="trV3.ico.graisse=this.value;trLabRecharger()"><option value="solid" ${o.graisse === 'solid' ? 'selected' : ''}>Pleine</option><option value="regular" ${o.graisse === 'regular' ? 'selected' : ''}>Contour (${toutes.filter(i => i.contour).length} icônes)</option></select>
      <label style="font-size:12.5px;display:inline-flex;gap:5px;align-items:center"><input type="checkbox" ${o.favoris ? 'checked' : ''} onchange="trV3.ico.favoris=this.checked;trLabRecharger()"> Favoris (${favNoms.size})</label></div>
    ${l.length ? `<div class="trv3-icones">${l.slice(0, 600).map(i => `<button type="button" title="${trV3E(classe(i))}" onclick="trV3IconeDetail('${i.nom}')">${favNoms.has(i.nom) ? '<span class="fav">★</span>' : ''}<i class="${classe(i)}" style="font-size:${o.taille}px;color:${o.couleur}"></i><small>${trV3E(i.nom.slice(3))}</small></button>`).join('')}</div>${l.length > 600 ? '<p class="tr-admin-muted">Affinez la recherche pour voir les autres icônes.</p>' : ''}`
      : '<div class="tr-admin-empty">Aucune icône ne correspond.</div>'}`,
    `${toutes.length} icônes réellement servies par le site (sous-ensemble optimisé). Les favoris sont enregistrés dans la bibliothèque et proposés dans le Studio.`);
}
function trV3IconeDetail(nom) {
  const o = trV3.ico, i = trV3ListeIcones().find(x => x.nom === nom); if (!i) return;
  const cls = `${i.marque ? 'fa-brands' : o.graisse === 'regular' && i.contour ? 'fa-regular' : 'fa-solid'} ${nom}`;
  const fav = (trLab.cache.icoFav || []).find(x => ((x.contenu || {}).classe || '').endsWith(' ' + nom));
  trLabModale(`<h3 style="margin:0 0 8px">${trV3E(nom.slice(3))}</h3>
    <div style="display:flex;gap:18px;align-items:flex-end;flex-wrap:wrap;background:#f6f4ef;border-radius:12px;padding:18px">${[16, 24, 40, 64].map(t => `<div style="text-align:center"><i class="${cls}" style="font-size:${t}px;color:${o.couleur}"></i><div class="tr-admin-muted" style="font-size:10.5px">${t}px</div></div>`).join('')}
      <div style="text-align:center"><span style="display:inline-flex;width:64px;height:64px;border-radius:50%;background:${o.couleur};align-items:center;justify-content:center"><i class="${cls}" style="font-size:28px;color:#fff"></i></span><div class="tr-admin-muted" style="font-size:10.5px">Pastille</div></div></div>
    <p style="font-size:12.5px">Classe : <code>${trV3E(cls)}</code></p>
    <div class="trlab-barre" style="justify-content:flex-end"><button type="button" class="tr-admin-btn tr-admin-btn-light" onclick="navigator.clipboard&&navigator.clipboard.writeText('${cls}');trAdminSetNotice('Classe copiée.',false)">Copier la classe</button>
      ${fav ? `<button type="button" class="tr-admin-btn tr-admin-btn-light" onclick="trV3IconeFavori('${fav.id}',null)">Retirer des favoris</button>` : `<button type="button" class="tr-admin-btn tr-admin-btn-light" onclick="trV3IconeFavori(null,'${cls}')">★ Ajouter aux favoris</button>`}
      ${trLab.studio.themeId ? `<button type="button" class="tr-admin-btn tr-admin-btn-gold" onclick="trV3InsererIcone('${cls}')">Insérer dans le thème ouvert</button>` : ''}
      <button type="button" class="tr-admin-btn tr-admin-btn-light" onclick="trLabFermerModale()">Fermer</button></div>`);
}
async function trV3IconeFavori(id, cls) {
  try {
    if (id) await trLabAction('tr_admin_theme_ressource_action', {p_id: id, p_action: 'archiver'}, 'Retirée des favoris.');
    else await trLabAction('tr_admin_theme_ressource_enregistrer', {p_id: null, p_valeurs: {bibliotheque: 'icone', nom: cls.split(' ').pop().slice(3), categorie: 'Favoris', contenu: {classe: cls, couleur: trV3.ico.couleur, taille: trV3.ico.taille}}}, 'Ajoutée aux favoris.');
    trLabFermerModale(); trLabRecharger();
  } catch (e) {}
}
async function trV3InsererIcone(cls) {
  trLabFermerModale(); trLab.sous.studio = 'editeur'; trLab.page = 'studio'; await trLabCharger(trAdminLoadToken);
  const n = TRB.nouveauNoeud('icone'); n.props.classe = cls; n.props.couleur = trV3.ico.couleur; n.props.taille = trV3.ico.taille;
  trStuModifier(() => { trStuInserer(n, null); trStu.sel = n.id; }, 'Insertion d’une icône');
}

/* --- produits réels : styles de présentation rendus par le moteur public avec les vraies données --- */
const TR_V3_STYLES_PRODUITS = [['carte', 'Carte moderne', {modele: 'carte', disposition: 'grille'}], ['horizontal', 'Image + texte', {modele: 'horizontal', disposition: 'grille'}], ['image', 'Image dominante', {modele: 'image', disposition: 'grille'}],
  ['premium', 'Premium', {modele: 'premium', disposition: 'grille'}], ['liste', 'Liste verticale', {modele: 'horizontal', disposition: 'liste_v'}], ['carrousel', 'Carrousel', {modele: 'carte', disposition: 'carrousel'}],
  ['compact', 'Compacte', {modele: 'carte', disposition: 'compact'}], ['minimal', 'Sans image (prix en avant)', {modele: 'minimal', disposition: 'grille', prixEnAvant: true}], ['editorial', 'Éditoriale', {modele: 'carte', disposition: 'editorial'}]];
function trV3DonneesReelles(d) {
  const cats = d.categories || [];
  return {restaurant: {id: (d.restaurant || {}).id, name: (d.restaurant || {}).nom || 'Restaurant', type: '', city: '', address: '', phone: '', hours: [], delivery: {enabled: false, zones: []}, social: {}, galleryPhotos: []},
    produits: (d.produits || []).map(p => ({id: p.id, name: p.nom, desc: p.description || '', price: Number(p.prix) || 0, cat: p.categorie, active: p.actif !== false, available: p.disponible !== false, photo: p.photo || '', created_at: p.cree_le, variants: p.variantes || []})),
    categories: cats.map(c => ({cle: c.cle, libelle: c.libelle, accueil: c.accueil !== false})), ventes: []};
}
function trV3ApercuProduits() {
  const z = document.getElementById('trV3ProdRendu'); if (!z || !trLab.cache.produitsReels) return;
  const st = TR_V3_STYLES_PRODUITS.find(x => x[0] === trV3.produitsStyle) || TR_V3_STYLES_PRODUITS[0];
  const n = TRB.nouveauNoeud('grille_produits'); Object.assign(n.props, {titre: '', limite: 8, filtres: false, recherche: false, afficherBouton: true, apparition: 'aucune'}, st[2]);
  trV3Rendu(z, [{id: 'pv', type: 'section', props: {largeur: 'boite', contenuMax: 1200}, styles: {d: {pt: '24px', pb: '24px'}}, children: [n]}], {tokens: {}}, 1280, trV3DonneesReelles(trLab.cache.produitsReels));
  const ombre = z.shadowRoot, cadre = ombre && ombre.querySelector('div'); if (cadre) z.style.height = Math.ceil(cadre.scrollHeight * (z.clientWidth / 1280)) + 'px';
}
