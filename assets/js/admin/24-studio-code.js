/* TerangaResto — STUDIO : MODE CODE (environnement de développement intégré, administration uniquement).
   Même définition que le mode visuel (trLab.studio.def + trLab.studio.css) présentée sous forme de fichiers
   virtuels. Rien n'est exécuté : JSON analysé, CSS filtré, JavaScript des blocs exécuté seulement dans le
   cadre isolé de l'aperçu. Un fichier modifié n'est reporté dans le thème qu'avec « Appliquer », après
   vérification ; le mode visuel et le mode code ne peuvent donc jamais écraser le travail l'un de l'autre. */
'use strict';

const trIde = {fichier: 'page.json', tampons: {}, sales: new Set(), erreurs: {}};

function trIdeNomFichier(s) { return String(s || 'section').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 30) || 'section'; }
function trIdeFichiers() {
  const d = trLab.studio.def, f = [];
  const theme = Object.assign({}, d); delete theme.page; if (theme.animations) { theme.animations = Object.assign({}, theme.animations); delete theme.animations.css; if (!Object.keys(theme.animations).length) delete theme.animations; }
  f.push({chemin: 'theme.json', langue: 'json', lire: () => JSON.stringify(theme, null, 2), dossier: ''});
  if (d.page) {
    f.push({chemin: 'page.json', langue: 'json', lire: () => JSON.stringify(d.page, null, 2), dossier: ''});
    (d.page.sections || []).forEach((s, i) => f.push({chemin: `sections/${String(i + 1).padStart(2, '0')}-${trIdeNomFichier((s.props || {}).nom || (TRB.widgets[s.type] || {}).libelle)}.json`, langue: 'json', id: s.id, lire: () => JSON.stringify(s, null, 2), dossier: 'sections'}));
    const blocs = []; TRB.parcourir(d.page.sections, n => { if (n.type === 'code') blocs.push(n); });
    blocs.forEach(n => { const base = `blocs/${trIdeNomFichier((n.props || {}).nom)}-${n.id.slice(-4)}`;
      [['index.html', 'html', 'html'], ['style.css', 'css', 'css'], ['script.js', 'js', 'js']].forEach(([nom, cle, langue]) => f.push({chemin: `${base}/${nom}`, langue, id: n.id, cle, lire: () => (n.props || {})[cle] || '', dossier: base})); });
  }
  f.push({chemin: 'styles/global.css', langue: 'css', lire: () => trLab.studio.css || '', dossier: 'styles'});
  f.push({chemin: 'animations/keyframes.css', langue: 'css', lire: () => ((d.animations || {}).css) || '', dossier: 'animations'});
  return f;
}
function trIdeContenu(f) { return Object.prototype.hasOwnProperty.call(trIde.tampons, f.chemin) ? trIde.tampons[f.chemin] : f.lire(); }

async function trIdeEcran() {
  await trThemeChargerRendu(); trStuStyles();
  const fichiers = trIdeFichiers();
  if (!fichiers.some(f => f.chemin === trIde.fichier)) trIde.fichier = fichiers[0].chemin;
  const dossiers = {};
  fichiers.forEach(f => { (dossiers[f.dossier] = dossiers[f.dossier] || []).push(f); });
  const arbre = Object.keys(dossiers).sort((a, b) => (a === '' ? -1 : b === '' ? 1 : a.localeCompare(b))).map(dos => `${dos ? `<div class="trstu-groupe-titre" style="margin:10px 0 4px"><i class="fa-regular fa-folder-open"></i> ${trLabE(dos)}</div>` : ''}${dossiers[dos].map(f => `<button type="button" class="trstu-calque ${f.chemin === trIde.fichier ? 'sel' : ''}" style="width:100%;text-align:left;background:${f.chemin === trIde.fichier ? '' : 'none'}" onclick="trIdeOuvrir('${trLabE(f.chemin)}')"><i class="fa-regular ${f.langue === 'json' ? 'fa-file-code' : f.langue === 'css' ? 'fa-file-lines' : f.langue === 'js' ? 'fa-file-code' : 'fa-file'}" style="color:#777"></i><span class="nom">${trLabE(f.chemin.split('/').pop())}</span>${trIde.sales.has(f.chemin) ? '<span style="color:#c9962f" title="Modifié, non appliqué">●</span>' : ''}${trIde.erreurs[f.chemin] ? '<span style="color:#dc2626" title="Erreur">✕</span>' : ''}</button>`).join('')}`).join('');
  return `<div id="trIde"><div class="trstu-barre">
      <strong style="font-size:13px"><i class="fa-solid fa-code"></i> Mode code</strong><span class="sep"></span>
      <button type="button" class="trstu-ico" onclick="trIdeVerifierTout()"><i class="fa-solid fa-check-double"></i> Vérifier</button>
      <button type="button" class="trstu-ico" ${trIde.sales.size ? '' : 'disabled'} onclick="trIdeAppliquer()"><i class="fa-solid fa-arrow-right-to-bracket"></i> Appliquer au thème (${trIde.sales.size})</button>
      <button type="button" class="trstu-ico" ${trIde.sales.size ? '' : 'disabled'} onclick="trIdeAbandonner()"><i class="fa-solid fa-rotate-left"></i> Abandonner</button><span class="sep"></span>
      <button type="button" class="trstu-ico" onclick="trIdeExporter()"><i class="fa-solid fa-download"></i> Exporter</button>
      <button type="button" class="trstu-ico" onclick="trIdeImporter()"><i class="fa-solid fa-upload"></i> Importer</button>
      <span class="etat" id="trStuEtat">${trIde.sales.size ? trIde.sales.size + ' fichier(s) modifié(s), non appliqué(s).' : trLab.studio.modifie ? 'Modifications non enregistrées.' : 'Brouillon à jour.'}</span>
      <button type="button" class="tr-admin-btn tr-admin-btn-gold" onclick="trIdeEnregistrer()">Enregistrer</button></div>
    <div class="trstu" style="grid-template-columns:230px minmax(0,1.2fr) minmax(0,1fr)">
      <aside class="trstu-col"><div class="trstu-corps">${arbre}<p class="tr-admin-muted" style="font-size:10.5px;margin-top:12px">Les fichiers sont une vue de la même définition que le mode visuel. « Appliquer » reporte les fichiers modifiés dans le thème après vérification ; l’historique (Ctrl+Z dans le mode visuel) les conserve.</p></div></aside>
      <section><div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px"><code style="font-size:12px">${trLabE(trIde.fichier)}</code><span class="tr-admin-muted" style="font-size:11px" id="trIdePos"></span></div>
        <div style="display:flex;border:1px solid #ddd;border-radius:10px;overflow:hidden;background:#fbfbfd"><pre id="trIdeNumeros" aria-hidden="true" style="margin:0;padding:9px 6px;font:12px/1.5 ui-monospace,Menlo,Consolas,monospace;color:#aaa;text-align:right;background:#f2f2f5;user-select:none;min-width:34px;overflow:hidden"></pre>
          <textarea id="trIdeZone" spellcheck="false" aria-label="Contenu du fichier ${trLabE(trIde.fichier)}" style="flex:1;border:0;min-height:calc(100vh - 290px);font:12px/1.5 ui-monospace,Menlo,Consolas,monospace;padding:9px;white-space:pre;tab-size:2;resize:none;outline:none;background:transparent"></textarea></div>
        <div id="trIdeMessages" style="font-size:12px;margin-top:6px"></div></section>
      <section><div class="trstu-appareil">${[['d', 'Ordinateur'], ['t', 'Tablette'], ['m', 'Téléphone']].map(([k, l]) => `<button type="button" class="${trStu.appareil === k ? 'actif' : ''}" onclick="trStu.appareil='${k}';trIdeDimensionner()">${l}</button>`).join('')}</div>
        <div class="trstu-canevas" id="trStuZone" style="min-height:300px"><div class="cadre" id="trStuCadre"><iframe id="trStuIframe" title="Aperçu du thème" src="${trLabE(trLabApercuUrl(trLab.studio.themeId, null))}"></iframe></div></div>
        <p class="tr-admin-muted" style="font-size:11px">Aperçu de la définition appliquée (identique au site publié avec cette version).</p></section></div></div>`;
}
function trIdeApresRendu() {
  const z = document.getElementById('trIdeZone'); if (!z) return;
  const f = trIdeFichiers().find(x => x.chemin === trIde.fichier); if (!f) return;
  z.value = trIdeContenu(f); trIdeNumeros();
  z.addEventListener('input', () => { trIde.tampons[f.chemin] = z.value; if (z.value === f.lire()) { trIde.sales.delete(f.chemin); delete trIde.tampons[f.chemin]; } else trIde.sales.add(f.chemin); trIdeNumeros(); clearTimeout(trIde.minuterie); trIde.minuterie = setTimeout(() => trIdeVerifierFichier(f, true), 500); trIdeMajEtat(); });
  z.addEventListener('scroll', () => { document.getElementById('trIdeNumeros').scrollTop = z.scrollTop; });
  z.addEventListener('keyup', trIdePosition); z.addEventListener('click', trIdePosition);
  z.addEventListener('keydown', ev => {
    if (ev.key === 'Tab') { ev.preventDefault(); const s = z.selectionStart; z.setRangeText('  ', s, z.selectionEnd, 'end'); z.dispatchEvent(new Event('input')); }
    if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === 's') { ev.preventDefault(); void trIdeEnregistrer(); }
  });
  trIdeVerifierFichier(f, true); trIdeDimensionner();
}
function trIdeDimensionner() { trStuDimensionner(); document.querySelectorAll('#trIde .trstu-appareil button').forEach((b, i) => b.classList.toggle('actif', ['d', 't', 'm'][i] === trStu.appareil)); }
function trIdeNumeros() { const z = document.getElementById('trIdeZone'), n = document.getElementById('trIdeNumeros'); if (!z || !n) return; const k = z.value.split('\n').length; n.textContent = Array.from({length: k}, (_, i) => i + 1).join('\n'); n.scrollTop = z.scrollTop; }
function trIdePosition() { const z = document.getElementById('trIdeZone'), p = document.getElementById('trIdePos'); if (!z || !p) return; const avant = z.value.slice(0, z.selectionStart).split('\n'); p.textContent = `Ligne ${avant.length}, colonne ${avant[avant.length - 1].length + 1}`; }
function trIdeMajEtat() { const e = document.getElementById('trStuEtat'); if (e) e.textContent = trIde.sales.size ? trIde.sales.size + ' fichier(s) modifié(s), non appliqué(s).' : 'Aucune modification en attente.'; }
function trIdeOuvrir(chemin) { trIde.fichier = chemin; void trLabRecharger(); }

/* ---------- vérification ---------- */
function trIdeLigneJson(texte, e) { const m = /position (\d+)/.exec(e.message || ''); if (!m) return ''; const l = texte.slice(0, Number(m[1])).split('\n').length; return ` (ligne ${l})`; }
function trIdeVerifierNoeud(n, chemin, prof) {
  if (!n || typeof n !== 'object' || Array.isArray(n)) return `${chemin} : objet attendu`;
  if (prof > 10) return `${chemin} : imbrication trop profonde (10 niveaux)`;
  if (!/^[A-Za-z0-9_-]{1,40}$/.test(n.id || '')) return `${chemin} : identifiant invalide`;
  if (!TRB.widgets[n.type]) return `${chemin} : type inconnu « ${n.type} »`;
  if (n.type === 'code') { const r = trStuCodeErreurs({html: (n.props || {}).html || '', css: (n.props || {}).css || '', js: (n.props || {}).js || ''}); if (r.err.length) return `${chemin} (${(n.props || {}).nom || 'bloc de code'}) : ${r.err[0]}`; }
  if (n.css && trThemeCssInterdit(n.css)) return `${chemin} : CSS refusé (${trThemeCssInterdit(n.css)})`;
  if (n.children != null && !Array.isArray(n.children)) return `${chemin} : children doit être une liste`;
  for (const [i, c] of (n.children || []).entries()) { const e = trIdeVerifierNoeud(c, `${chemin} > ${c && c.type || '?'}[${i}]`, prof + 1); if (e) return e; }
  return '';
}
function trIdeIdsUniques(sections) { const vus = new Set(); let double = ''; TRB.parcourir(sections, n => { if (vus.has(n.id)) double = n.id; vus.add(n.id); }); return double; }
function trIdeVerifierTexte(f, texte) {
  if (f.langue === 'json') {
    let v; try { v = JSON.parse(texte); } catch (e) { return {erreur: 'JSON invalide : ' + e.message + trIdeLigneJson(texte, e)}; }
    if (f.chemin === 'theme.json') { if (!v || typeof v !== 'object' || Array.isArray(v)) return {erreur: 'Objet JSON attendu.'}; if (v.page) return {erreur: 'La page se modifie dans page.json.'}; return {valeur: v}; }
    if (f.chemin === 'page.json') { if (!v || !Array.isArray(v.sections)) return {erreur: '« sections » (liste) attendu.'}; for (const [i, s] of v.sections.entries()) { const e = trIdeVerifierNoeud(s, `sections[${i}]`, 1); if (e) return {erreur: e}; } const d = trIdeIdsUniques(v.sections); if (d) return {erreur: 'Identifiant en double : ' + d}; return {valeur: v}; }
    const e = trIdeVerifierNoeud(v, 'section', 1); if (e) return {erreur: e}; if (v.id !== f.id) return {erreur: 'L’identifiant de la section ne peut pas être changé ici (' + f.id + ').'}; return {valeur: v};
  }
  if (f.langue === 'css') {
    const e = trThemeCssInterdit(texte) || ((texte.match(/\{/g) || []).length !== (texte.match(/\}/g) || []).length ? 'accolades non équilibrées' : '');
    if (e) return {erreur: 'CSS refusé : ' + e};
    if (f.chemin === 'animations/keyframes.css' && texte.trim() && !/@keyframes\s+[A-Za-z]/.test(texte)) return {erreur: 'Ce fichier ne doit contenir que des @keyframes.'};
    if (f.chemin === 'styles/global.css' && texte.length > 60000) return {erreur: 'CSS global trop volumineux (60 Ko).'};
    return {valeur: texte};
  }
  const c = {html: '', css: '', js: ''}; c[f.cle] = texte; const r = trStuCodeErreurs(c);
  return r.err.length ? {erreur: r.err[0]} : {valeur: texte, avert: r.avert};
}
function trIdeVerifierFichier(f, afficher) {
  const r = trIdeVerifierTexte(f, trIdeContenu(f));
  if (r.erreur) trIde.erreurs[f.chemin] = r.erreur; else delete trIde.erreurs[f.chemin];
  if (afficher) { const el = document.getElementById('trIdeMessages'); if (el) el.innerHTML = r.erreur ? `<span style="color:#b91c1c">✕ ${trLabE(r.erreur)}</span>` : `<span style="color:#15803d">✓ Fichier valide${trIde.sales.has(f.chemin) ? ' — cliquez « Appliquer au thème » pour le reporter' : ''}.</span>${(r.avert || []).map(a => `<div style="color:#a16207">⚠ ${trLabE(a)}</div>`).join('')}`; }
  return r;
}
function trIdeVerifierTout() {
  const fs = trIdeFichiers(); let n = 0; fs.forEach(f => { if (trIdeVerifierFichier(f, false).erreur) n++; });
  trAdminSetNotice(n ? `${n} fichier(s) en erreur (marqués ✕).` : 'Tous les fichiers sont valides.', !!n); void trLabRecharger();
}

/* ---------- application / abandon ---------- */
function trIdeAppliquer() {
  const fs = trIdeFichiers().filter(f => trIde.sales.has(f.chemin));
  if (fs.some(f => f.chemin === 'page.json') && fs.some(f => f.chemin.startsWith('sections/') || f.chemin.startsWith('blocs/'))) { trAdminSetNotice('page.json et des fichiers de sections/blocs sont modifiés en même temps : appliquez ou abandonnez l’un des deux d’abord.', true); return; }
  const res = fs.map(f => [f, trIdeVerifierTexte(f, trIde.tampons[f.chemin])]);
  const ko = res.find(([, r]) => r.erreur); if (ko) { trAdminSetNotice(`${ko[0].chemin} : ${ko[1].erreur}`, true); trIde.fichier = ko[0].chemin; void trLabRecharger(); return; }
  const s = trLab.studio, avant = JSON.stringify(s.def), cssAvant = s.css;
  res.forEach(([f, r]) => {
    const d = s.def;
    if (f.chemin === 'theme.json') { const page = d.page, kf = d.animations && d.animations.css; s.def = r.valeur; if (page) s.def.page = page; if (kf) { s.def.animations = Object.assign({}, s.def.animations || {}, {css: kf}); } }
    else if (f.chemin === 'page.json') d.page = r.valeur;
    else if (f.chemin.startsWith('sections/')) { const i = d.page.sections.findIndex(x => x.id === f.id); if (i >= 0) d.page.sections[i] = r.valeur; }
    else if (f.chemin.startsWith('blocs/')) { let n = null; TRB.parcourir(d.page.sections, x => { if (x.id === f.id) n = x; }); if (n) { n.props = Object.assign({}, n.props); n.props[f.cle] = r.valeur; } }
    else if (f.chemin === 'styles/global.css') s.css = r.valeur;
    else if (f.chemin === 'animations/keyframes.css') { d.animations = Object.assign({}, d.animations || {}); if (r.valeur.trim()) d.animations.css = r.valeur; else delete d.animations.css; }
  });
  if (s.def.page && trIdeIdsUniques(s.def.page.sections)) { s.def = JSON.parse(avant); s.css = cssAvant; trAdminSetNotice('Identifiants en double après application : rien n’a été modifié.', true); return; }
  trStu.hist.push(avant); trStu.futur = [];
  trIde.tampons = {}; trIde.sales.clear(); trIde.erreurs = {};
  s.modifie = true; trStuProgrammerAuto();
  trAdminSetNotice(`${res.length} fichier(s) appliqué(s) au brouillon. Sauvegarde automatique en cours.`, false);
  void trLabRecharger();
}
function trIdeAbandonner() { if (!confirm('Abandonner les modifications des fichiers non appliquées ?')) return; trIde.tampons = {}; trIde.sales.clear(); trIde.erreurs = {}; void trLabRecharger(); }
async function trIdeEnregistrer() {
  if (trIde.sales.size && !confirm(`${trIde.sales.size} fichier(s) modifié(s) ne sont pas appliqués : ils ne seront pas enregistrés. Continuer ?`)) return;
  await trStuEnregistrer(false);
}
function trIdeQuitterPossible() { return !trIde.sales.size || confirm(`${trIde.sales.size} fichier(s) du mode code ne sont pas appliqués. Les abandonner ?`) && (trIde.tampons = {}, trIde.sales.clear(), trIde.erreurs = {}, true); }
function trIdeApercuApresChargement() {
  const f = document.getElementById('trStuIframe'); if (!f) return;
  f.addEventListener('load', () => setTimeout(() => { try { f.contentWindow.postMessage({type: 'tr-theme-definition-directe', theme: {theme_id: trLab.studio.themeId, definition: trLab.studio.def, css: trLab.studio.css, personnalisation: {}}}, location.origin); } catch (e) {} }, 400));
}

/* ---------- export / import ---------- */
async function trIdeExporter() {
  try {
    if (trLab.studio.modifie) await trStuEnregistrer(false);
    const r = await trLabRpc('tr_admin_theme_exporter', {p_theme: trLab.studio.themeId});
    const b = new Blob([JSON.stringify(r, null, 2)], {type: 'application/json'}), a = document.createElement('a');
    a.href = URL.createObjectURL(b); a.download = `theme-${(r.theme && r.theme.slug) || 'terangaresto'}-v${r.version}.json`; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    trAdminSetNotice('Export téléchargé (action journalisée). Il ne contient aucune donnée de restaurant.', false);
  } catch (e) { trAdminSetNotice(e.message, true); }
}
function trIdeImporter() {
  const inp = document.createElement('input'); inp.type = 'file'; inp.accept = 'application/json,.json';
  inp.onchange = async () => {
    const f = inp.files && inp.files[0]; if (!f) return;
    if (f.size > 1024 * 1024) { trAdminSetNotice('Fichier trop volumineux (1 Mo maximum).', true); return; }
    let x; try { x = JSON.parse(await f.text()); } catch (e) { trAdminSetNotice('Fichier JSON invalide : ' + e.message, true); return; }
    if (!x || x.format !== 'terangaresto-theme' || !x.definition || typeof x.definition !== 'object') { trAdminSetNotice('Ce fichier n’est pas un export de thème TerangaResto.', true); return; }
    await trThemeChargerRendu();
    if (x.definition.page) { for (const [i, s] of (x.definition.page.sections || []).entries()) { const e = trIdeVerifierNoeud(s, `sections[${i}]`, 1); if (e) { trAdminSetNotice('Import refusé : ' + e, true); return; } } }
    const css = typeof x.css === 'string' ? x.css : ''; if (trThemeCssInterdit(css)) { trAdminSetNotice('Import refusé : CSS ' + trThemeCssInterdit(css), true); return; }
    if (!confirm(`Remplacer le brouillon de ce thème par « ${(x.theme && x.theme.nom) || 'thème importé'} » (v${x.version || '?'}) ?\n\nLe brouillon actuel reste récupérable dans l’historique. Rien n’est publié.`)) return;
    const s = trLab.studio; trStu.hist.push(JSON.stringify(s.def)); trStu.futur = [];
    s.def = x.definition; s.css = css; s.modifie = true;
    if (s.def.page) TRB.parcourir(s.def.page.sections, n => { if (!/^[A-Za-z0-9_-]{1,40}$/.test(n.id || '')) n.id = TRB.nouvelId('im'); });
    await trStuEnregistrer(false); void trLabRecharger();
  };
  inp.click();
}
