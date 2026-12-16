/* TerangaResto — STUDIO : MODE CODE AVANCÉ (administration uniquement).
   Un véritable espace de développement : arborescence de fichiers, éditeurs HTML / CSS / JavaScript,
   diagnostic, aperçu EN DIRECT du code saisi (et rien d'autre), sauvegarde, historique, versions.
   Les fichiers sont une vue de la même définition que le Mode visuel (trLab.studio.def) :
     pages/<page>.html|.css|.js  -> page « code » (une section contenant un bloc de code)
     pages/<page>.json           -> page construite en Mode visuel (modifiable en JSON)
     styles/theme.css            -> CSS global du thème
     animations/keyframes.css    -> animations personnalisées (@keyframes)
     composants/<nom>.html|.css|.js -> composants de code enregistrés dans la bibliothèque (réutilisables
                                    par glisser-déposer dans le Mode visuel)
   Sécurité : rien n'est évalué dans la page d'administration ni sur un serveur. L'aperçu est un cadre
   isolé (sandbox sans même origine) qui charge le moteur de rendu public et reçoit la définition. */
'use strict';

const trIde = {fichier: null, composants: null, diag: [], erreursExec: [], minuterie: null, apercuPret: false, appareil: 'd'};

const trIdeSlug = s => String(s || 'page').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 30) || 'page';
function trIdeNoeudCode(page) { // page « code » : une section qui ne contient qu'un bloc de code
  const s = page.sections; if (s.length !== 1) return null;
  const sec = s[0]; if (sec.type === 'code') return sec;
  if (sec.type === 'section' && (sec.children || []).length === 1 && sec.children[0].type === 'code') return sec.children[0];
  return null;
}
function trIdeFichiers() {
  const d = trLab.studio.def, f = [];
  (d.pages || []).forEach((pg, i) => {
    const base = 'pages/' + (pg.chemin || 'accueil'), n = trIdeNoeudCode(pg);
    if (n) ['html', 'css', 'js'].forEach(k => f.push({chemin: `${base}.${k}`, langue: k, page: i, cle: k, lire: () => (n.props || {})[k] || '', ecrire: v => { n.props = Object.assign({}, n.props, {[k]: v}); if (k === 'js') n.props.rendu = v.trim() ? 'isole' : (n.props.rendu === 'isole' && !n.props.forceIsole ? 'integre' : n.props.rendu); }}));
    else f.push({chemin: `${base}.json`, langue: 'json', page: i, visuel: true, lire: () => JSON.stringify(pg.sections, null, 2), ecrire: v => { pg.sections = JSON.parse(v); }});
  });
  f.push({chemin: 'styles/theme.css', langue: 'css', lire: () => trLab.studio.css || '', ecrire: v => { trLab.studio.css = v; }});
  f.push({chemin: 'animations/keyframes.css', langue: 'css', lire: () => ((d.animations || {}).css) || '', ecrire: v => { d.animations = Object.assign({}, d.animations || {}); if (v.trim()) d.animations.css = v; else delete d.animations.css; }});
  (trIde.composants || []).forEach(c => ['html', 'css', 'js'].forEach(k => f.push({chemin: `composants/${trIdeSlug(c.nom)}-${c.id.slice(0, 4)}.${k}`, langue: k, composant: c.id, cle: k, lire: () => ((c.noeud || {}).props || {})[k] || '', ecrire: v => { c.noeud.props = Object.assign({}, c.noeud.props, {[k]: v}); c.modifie = true; }})));
  return f;
}
function trIdeCourant() { const l = trIdeFichiers(); return l.find(x => x.chemin === trIde.fichier) || l.find(x => x.langue === 'html') || l[0]; }

async function trIdeChargerComposants() {
  try {
    const l = await trLabRpc('tr_admin_theme_ressources', {p_bibliotheque: null, p_taille: 200});
    trIde.composants = (l.lignes || []).filter(r => r.origine !== 'systeme' && ['composant', 'section'].includes(r.bibliotheque)).map(r => {
      const n = r.contenu && r.contenu.noeud; let code = null;
      if (n && n.type === 'code') code = n; else if (n && n.type === 'section' && (n.children || []).length === 1 && n.children[0].type === 'code') code = n.children[0];
      return code ? {id: r.id, nom: r.nom, description: r.description, categorie: r.categorie, bibliotheque: r.bibliotheque, racine: n, noeud: code} : null;
    }).filter(Boolean);
  } catch (e) { trIde.composants = []; }
}

async function trIdeEcran() {
  await trThemeChargerRendu(); trStuStyles();
  const d = trLab.studio.def;
  if (!d.pages && !(d.page && Array.isArray(d.page.sections))) { trStuNormaliser(d); }
  trStuNormaliser(d);
  if (trIde.composants == null) await trIdeChargerComposants();
  if (trIde.fichierVoulu) { const v = trIdeFichiers().find(x => x.composant === trIde.fichierVoulu && x.langue === 'html'); if (v) trIde.fichier = v.chemin; trIde.fichierVoulu = null; }
  const fichiers = trIdeFichiers(), c = trIdeCourant(); trIde.fichier = c.chemin;
  const groupes = {};
  fichiers.forEach(f => { const g = f.chemin.split('/')[0]; (groupes[g] = groupes[g] || []).push(f); });
  const libGroupe = {pages: 'Pages', styles: 'Styles', animations: 'Animations', composants: 'Composants de code (bibliothèque)'};
  const icone = l => ({html: 'fa-file-code', css: 'fa-file-lines', js: 'fa-file-code', json: 'fa-file'}[l] || 'fa-file');
  const arbre = ['pages', 'styles', 'animations', 'composants'].filter(g => groupes[g] || g === 'composants').map(g => `<div class="trstu-groupe-titre" style="margin:10px 0 4px"><i class="fa-regular fa-folder-open"></i> ${libGroupe[g]}</div>
    ${(groupes[g] || []).map(f => `<button type="button" class="trstu-calque ${f.chemin === c.chemin ? 'sel' : ''}" style="width:100%;text-align:left;background:${f.chemin === c.chemin ? '' : 'none'}" onclick="trIdeOuvrir('${trLabE(f.chemin)}')"><i class="fa-regular ${icone(f.langue)}" style="color:${{html: '#e44d26', css: '#2965f1', js: '#d4a500', json: '#777'}[f.langue]}"></i><span class="nom">${trLabE(f.chemin.split('/').pop())}</span>${f.visuel ? '<small class="tr-admin-muted">visuel</small>' : ''}</button>`).join('') || (g === 'composants' ? '<p class="tr-admin-muted" style="font-size:11px;margin:4px 0">Aucun composant de code. Créez-en un avec « Nouveau composant » ou « Enregistrer comme composant ».</p>' : '')}`).join('');
  const vide = c.langue !== 'json' && !trIdeContenuVide() ? '' : '';
  return `<div id="trIde"><div class="trstu-barre">
      <strong style="font-size:13px"><i class="fa-solid fa-code"></i> Mode code avancé</strong><span class="sep"></span>
      <button type="button" class="trstu-ico" onclick="trIdeNouvellePage()"><i class="fa-solid fa-file-circle-plus"></i> Nouvelle page de code</button>
      <button type="button" class="trstu-ico" onclick="trIdeNouveauComposant()"><i class="fa-solid fa-puzzle-piece"></i> Nouveau composant</button>
      <button type="button" class="trstu-ico" onclick="trIdeEnregistrerComposant()"><i class="fa-solid fa-bookmark"></i> Enregistrer comme composant</button><span class="sep"></span>
      <button type="button" class="trstu-ico" id="trStuAnnuler" title="Annuler" onclick="trStuAnnuler();trLabRecharger()"><i class="fa-solid fa-rotate-left"></i></button>
      <button type="button" class="trstu-ico" id="trStuRetablir" title="Rétablir" onclick="trStuRetablir();trLabRecharger()"><i class="fa-solid fa-rotate-right"></i></button>
      <button type="button" class="trstu-ico" onclick="trStuHistorique(this)"><i class="fa-solid fa-clock-rotate-left"></i> Historique</button>
      <button type="button" class="trstu-ico" onclick="trStuVersions()"><i class="fa-solid fa-code-branch"></i> Versions</button>
      <button type="button" class="trstu-ico" style="background:#c9962f;color:#fff;border-color:transparent" title="Publier dans la boutique (phrase de confirmation)" onclick="trLabPublierDirect(trLab.studio.themeId)"><i class="fa-solid fa-rocket"></i> Publier</button>
      <button type="button" class="trstu-ico" onclick="trIdeRessources()"><i class="fa-regular fa-images"></i> Ressources</button>
      <span class="etat" id="trStuEtat">${trLab.studio.modifie ? 'Modifications non enregistrées.' : 'Brouillon à jour.'}</span>
      <button type="button" class="tr-admin-btn tr-admin-btn-gold" onclick="trIdeEnregistrer()"><i class="fa-solid fa-floppy-disk"></i> Enregistrer</button></div>
    <div class="trstu" style="grid-template-columns:230px minmax(0,1.05fr) minmax(0,1fr)">
      <aside class="trstu-col"><div class="trstu-corps">${arbre}
        <p class="tr-admin-muted" style="font-size:10.5px;margin-top:12px">Même définition que le Mode visuel. Une page « visuel » s’édite ici en JSON ; une page de code s’édite en HTML/CSS/JS. Dans le HTML, <code>{{restaurant.nom}}</code> et <code>&lt;div data-tr-element="grille_produits"&gt;&lt;/div&gt;</code> insèrent les vraies données du restaurant.</p></div></aside>
      <section><div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;gap:8px"><code style="font-size:12px">${trLabE(c.chemin)}</code>
          <span class="tr-admin-muted" style="font-size:11px" id="trIdePos"></span>
          ${c.page != null && !c.visuel ? `<label style="font-size:11.5px;display:flex;gap:5px;align-items:center" title="Le cadre isolé affiche votre document exactement (y compris le JavaScript), sans accès à la page"><input type="checkbox" ${trIdeNoeudCode(d.pages[c.page]).props.rendu === 'isole' ? 'checked' : ''} onchange="trIdeRendu(${c.page},this.checked)"> Rendu isolé fidèle</label>` : ''}</div>
        <div class="trside-edit"><pre id="trIdeNumeros" aria-hidden="true"></pre><textarea id="trIdeZone" spellcheck="false" autocomplete="off" aria-label="Contenu du fichier ${trLabE(c.chemin)}" placeholder="${c.langue === 'html' ? 'Écrivez ou collez votre HTML ici…' : c.langue === 'css' ? 'Écrivez ou collez votre CSS ici…' : c.langue === 'js' ? '// JavaScript exécuté uniquement dans un cadre isolé' : ''}"></textarea></div>
        <div id="trIdeMessages" class="trside-diag" aria-live="polite"></div></section>
      <section><div class="trlab-barre" style="justify-content:space-between;margin:0 0 6px"><div class="trstu-appareil" style="margin:0">${[['d', 'Ordinateur', 1280], ['t', 'Tablette', 820], ['m', 'Téléphone', 390]].map(([k, l]) => `<button type="button" class="${trIde.appareil === k ? 'actif' : ''}" onclick="trIde.appareil='${k}';trIdeDimensionner()">${l}</button>`).join('')}</div>
          <button type="button" class="trstu-mini" onclick="trIdeActualiser(true)"><i class="fa-solid fa-rotate"></i> Actualiser</button></div>
        <div class="trside-apercu" id="trIdeZoneApercu"><div id="trIdeCadreBoite"><iframe id="trIdeApercu" title="Aperçu du code" sandbox="allow-scripts"></iframe></div></div>
        <p class="tr-admin-muted" style="font-size:11px">Aperçu isolé : uniquement le résultat de votre code (données de démonstration pour les éléments dynamiques). Aucun site d’exemple n’est affiché.</p></section></div></div>`;
}
function trIdeContenuVide() { return false; }
function trIdeApresRendu() {
  const z = document.getElementById('trIdeZone'); if (!z) return;
  const f = trIdeCourant();
  z.value = f.lire(); trIdeNumeros();
  let instantane = null;
  z.addEventListener('focus', () => { instantane = trStuInstantane(); });
  z.addEventListener('input', () => {
    trIdeNumeros(); clearTimeout(trIde.minuterie);
    trIde.minuterie = setTimeout(() => {
      const r = trIdeAppliquer(f, z.value, instantane); instantane = null;
      if (r) { trIdeActualiser(false); if (f.composant) trIdeEtatComposant(f); }
    }, 350);
  });
  z.addEventListener('scroll', () => { document.getElementById('trIdeNumeros').scrollTop = z.scrollTop; });
  z.addEventListener('keyup', trIdePosition); z.addEventListener('click', trIdePosition);
  z.addEventListener('keydown', ev => {
    if (ev.key === 'Tab') { ev.preventDefault(); const s = z.selectionStart; z.setRangeText('  ', s, z.selectionEnd, 'end'); z.dispatchEvent(new Event('input')); }
    if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === 's') { ev.preventDefault(); void trIdeEnregistrer(); }
  });
  trIdeDiagnostiquer(f, z.value);
  trIdePreparerApercu();
}
function trIdeNumeros() { const z = document.getElementById('trIdeZone'), n = document.getElementById('trIdeNumeros'); if (!z || !n) return; n.textContent = Array.from({length: z.value.split('\n').length}, (_, i) => i + 1).join('\n'); n.scrollTop = z.scrollTop; }
function trIdePosition() { const z = document.getElementById('trIdeZone'), p = document.getElementById('trIdePos'); if (!z || !p) return; const a = z.value.slice(0, z.selectionStart).split('\n'); p.textContent = `Ligne ${a.length}, colonne ${a[a.length - 1].length + 1}`; }
function trIdeOuvrir(chemin) { trIde.fichier = chemin; void trLabRecharger(); }
function trIdeRendu(i, isole) { const n = trIdeNoeudCode(trStuDef().pages[i]); if (!n) return; trStuModifier(() => { n.props = Object.assign({}, n.props, {rendu: isole ? 'isole' : 'integre', forceIsole: !!isole}); }, 'Mode de rendu du code'); trIdeActualiser(true); }

/* ---------- diagnostic ---------- */
function trIdeLigneJson(t, e) { const m = /position (\d+)/.exec(e.message || ''); return m ? ` (ligne ${t.slice(0, Number(m[1])).split('\n').length})` : ''; }
function trIdeVerifierNoeud(n, chemin, prof) {
  if (!n || typeof n !== 'object' || Array.isArray(n)) return `${chemin} : objet attendu`;
  if (prof > 10) return `${chemin} : imbrication trop profonde (10 niveaux)`;
  if (!/^[A-Za-z0-9_-]{1,40}$/.test(n.id || '')) return `${chemin} : identifiant invalide`;
  if (!TRB.widgets[n.type]) return `${chemin} : type inconnu « ${n.type} »`;
  if (n.css && TRB.cssInterdit(n.css)) return `${chemin} : CSS refusé (${TRB.cssInterdit(n.css)})`;
  if (n.children != null && !Array.isArray(n.children)) return `${chemin} : children doit être une liste`;
  for (const [i, c] of (n.children || []).entries()) { const e = trIdeVerifierNoeud(c, `${chemin} > ${c && c.type || '?'}[${i}]`, prof + 1); if (e) return e; }
  return '';
}
function trIdeDiagnostiquer(f, texte) {
  const err = [], avert = [];
  if (f.langue === 'json') {
    try { const v = JSON.parse(texte); if (!Array.isArray(v)) err.push('Une liste de sections est attendue.'); else v.forEach((s, i) => { const e = trIdeVerifierNoeud(s, `section[${i}]`, 1); if (e) err.push(e); }); }
    catch (e) { err.push('JSON invalide : ' + e.message + trIdeLigneJson(texte, e)); }
  } else if (f.langue === 'css') {
    const e = TRB.cssInterdit(texte); if (e) err.push('CSS refusé : ' + e + '.');
    const o = (texte.match(/\{/g) || []).length, fe = (texte.match(/\}/g) || []).length; if (o !== fe) err.push(`CSS : ${o} accolade(s) ouvrante(s) pour ${fe} fermante(s).`);
    if (f.chemin === 'animations/keyframes.css' && texte.trim() && !/@keyframes\s+[A-Za-z]/.test(texte)) err.push('Ce fichier ne doit contenir que des @keyframes.');
    const lignes = texte.split('\n'); lignes.forEach((l, i) => { if (/:[^;{}]*$/.test(l.trim()) && i < lignes.length - 1 && !/^\s*}/.test(lignes[i + 1]) && /^[^@{}]*:[^;]*$/.test(l.trim()) && !/[{,]$/.test(l.trim())) avert.push(`Ligne ${i + 1} : point-virgule manquant ?`); });
  } else {
    const c = {html: '', css: '', js: ''}; c[f.cle] = texte;
    const n = f.page != null ? trIdeNoeudCode(trStuDef().pages[f.page]) : f.composant ? (trIde.composants.find(x => x.id === f.composant) || {}).noeud : null;
    const isole = n && (n.props.rendu === 'isole' || String(n.props.js || '').trim());
    if (f.cle === 'html' && isole) { if (/<\s*base\b|<\s*meta[^>]*http-equiv/i.test(texte)) err.push('<base> et <meta http-equiv> sont interdits.'); }
    else { const r = trStuCodeErreurs(c); err.push(...r.err); avert.push(...r.avert); }
    if (f.cle === 'html' && !isole && /<\s*(script|form|input|iframe)\b/i.test(texte)) avert.push('En rendu intégré, script, form, input et iframe sont retirés : cochez « Rendu isolé fidèle » pour les conserver dans un cadre isolé.');
    if (f.cle === 'js' && texte.trim()) { const r = trStuCodeErreurs({html: '', css: '', js: texte}); err.push(...r.err.filter(x => x.startsWith('JS'))); avert.push(...r.avert); }
  }
  trIde.diag = {err, avert};
  const el = document.getElementById('trIdeMessages');
  if (el) el.innerHTML = (err.length ? err.map(e => `<div class="e">✕ ${trLabE(e)}</div>`).join('') : '<div class="ok">✓ Aucune erreur détectée' + (f.visuel ? ' (page construite en Mode visuel)' : '') + '.</div>')
    + avert.map(a => `<div class="w">⚠ ${trLabE(a)}</div>`).join('') + (trIde.erreursExec || []).map(e => `<div class="e">⚡ Exécution : ${trLabE(e)}</div>`).join('');
  return !err.length;
}
function trIdeAppliquer(f, texte, avant) {
  if (!trIdeDiagnostiquer(f, texte)) return false;
  if (f.composant) { f.ecrire(texte); return true; }
  const etat = avant || trStuInstantane();
  try { f.ecrire(texte); } catch (e) { return false; }
  if (trStuInstantane() === etat) return true;
  trStuMemoriser(etat, 'Code : ' + f.chemin); trLab.studio.modifie = true; trStuEtat('Modifications non enregistrées…'); trStuProgrammerAuto();
  trStu.ombre = trStuInstantane();
  return true;
}

/* ---------- aperçu isolé : le moteur de rendu public dans un cadre sans même origine ---------- */
function trIdeDocApercu() {
  const u = (window.__TR_RESSOURCES && window.__TR_RESSOURCES.differes && window.__TR_RESSOURCES.differes['17-themes-rendu']) || '/assets/js/commun/17-themes-rendu.js';
  const ic = (document.querySelector('link[href*="icones.css"]') || {}).href || '';
  const o = location.origin;
  return `<!DOCTYPE html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src ${o} 'unsafe-inline'; style-src 'unsafe-inline' ${o} https://fonts.googleapis.com; font-src ${o} https://fonts.gstatic.com data:; img-src ${o} https: data: blob:; media-src https: data:; frame-src 'self' about: data:; child-src about: data:">
${ic ? `<link rel="stylesheet" href="${ic}">` : ''}<style>html,body{margin:0;background:#fff}#vide{font:15px/1.5 system-ui,sans-serif;color:#8a8f99;display:flex;align-items:center;justify-content:center;height:96vh;text-align:center;padding:20px}</style></head>
<body><div id="vide">Aperçu vide.<br>Saisissez ou collez du code : le résultat s’affichera ici.</div><div id="trbPage"></div>
<script>window.addEventListener('error',function(e){parent.postMessage({trIde:'erreur',message:String(e.message||e)+(e.lineno?' (ligne '+e.lineno+')':'')},'*')});<\/script>
<script src="${o}${u}"><\/script>
<script>(function(){var polices={};function charger(t){var l=[t.fontHeading,t.fontBody,t.fontButton].filter(Boolean).filter(function(p){return!polices[p]});if(!l.length)return;l.forEach(function(p){polices[p]=1});var k=document.createElement('link');k.rel='stylesheet';k.href='https://fonts.googleapis.com/css2?'+l.map(function(p){return'family='+encodeURIComponent(p).replace(/%20/g,'+')+':wght@400;600;700'}).join('&')+'&display=swap';document.head.appendChild(k)}
window.addEventListener('message',function(e){var d=e.data;if(!d||d.trIde!=='rendre')return;var t=(d.def&&d.def.tokens)||{};charger(t);var v=document.getElementById('vide');v.style.display=d.vide?'flex':'none';var p=document.getElementById('trbPage');
var css='';var m={primary:'--primary',primaryHover:'--primary-hover',secondary:'--secondary',dark:'--dark',lightBg:'--light-bg',cardBg:'--card-bg',textMain:'--text-main',textMuted:'--text-muted',border:'--border'};for(var k in m)if(/^#[0-9a-f]{6}$/i.test(t[k]||''))css+=m[k]+':'+t[k]+';';
document.body.style.cssText=css+'background:'+(t.lightBg||'#fff');var g=document.getElementById('cssTheme')||document.head.appendChild(Object.assign(document.createElement('style'),{id:'cssTheme'}));g.textContent=d.cssTheme||'';
try{if(d.vide){p.innerHTML='';return}window.TRB.rendre(d.def,p,{donnees:'demo',page:d.page,sansNavigation:true});parent.postMessage({trIde:'rendu'},'*')}catch(x){parent.postMessage({trIde:'erreur',message:'Rendu : '+x.message},'*')}});
parent.postMessage({trIde:'pret'},'*')})();<\/script></body></html>`;
}
function trIdePreparerApercu() {
  const f = document.getElementById('trIdeApercu'); if (!f) return;
  trIde.apercuPret = false; f.srcdoc = trIdeDocApercu(); trIdeDimensionner();
}
function trIdeDimensionner() {
  const z = document.getElementById('trIdeZoneApercu'), b = document.getElementById('trIdeCadreBoite'); if (!z || !b) return;
  const w = {d: 1280, t: 820, m: 390}[trIde.appareil], k = Math.min(1, (z.clientWidth - 16) / w), h = Math.max(480, Math.round((window.innerHeight - 280) / k));
  b.style.width = w + 'px'; b.style.height = h + 'px'; b.style.transform = `scale(${k})`; z.style.height = Math.round(h * k + 16) + 'px';
  document.querySelectorAll('#trIde .trstu-appareil button').forEach((x, i) => x.classList.toggle('actif', ['d', 't', 'm'][i] === trIde.appareil));
}
window.addEventListener('message', ev => {
  const f = document.getElementById('trIdeApercu'); if (!f || ev.source !== f.contentWindow || !ev.data || !ev.data.trIde) return;
  if (ev.data.trIde === 'pret') { trIde.apercuPret = true; trIde.erreursExec = []; trIdeActualiser(false); }
  if (ev.data.trIde === 'erreur') { trIde.erreursExec = (trIde.erreursExec || []).concat([String(ev.data.message).slice(0, 200)]).slice(-5); const c = trIdeCourant(); trIdeDiagnostiquer(c, document.getElementById('trIdeZone') ? document.getElementById('trIdeZone').value : c.lire()); }
  if (ev.data.trIde === 'rendu') { /* rendu terminé */ }
});
function trIdeActualiser(force) {
  const f = document.getElementById('trIdeApercu'); if (!f) return;
  if (force) { trIdePreparerApercu(); return; }
  if (!trIde.apercuPret) return;
  trIde.erreursExec = [];
  const c = trIdeCourant(), d = trStuDef();
  let def, page = null, vide = false;
  if (c.composant) {
    const comp = trIde.composants.find(x => x.id === c.composant);
    def = {schema: 2, tokens: d.tokens, pages: [{id: 'c', nom: 'Composant', chemin: '', sections: [comp.racine.type === 'section' ? comp.racine : {id: 'cs', type: 'section', props: {largeur: 'pleine'}, styles: {d: {pt: '0px', pb: '0px'}}, children: [comp.noeud]}]}]};
    vide = !((comp.noeud.props.html || '').trim() || (comp.noeud.props.css || '').trim());
  } else {
    const pg = c.page != null ? d.pages[c.page] : d.pages[0]; page = pg.chemin || '';
    def = Object.assign({}, d, {pages: d.pages});
    const n = trIdeNoeudCode(pg); vide = !!n && !((n.props.html || '').trim() || (n.props.css || '').trim() || (n.props.js || '').trim()) || (!n && !pg.sections.length);
  }
  try { f.contentWindow.postMessage({trIde: 'rendre', def, page, vide, cssTheme: TRB.confiner(trLab.studio.css || '', '#trbPage')}, '*'); } catch (e) {}
}

/* ---------- créations ---------- */
function trIdePageCodeVide(nom, chemin) {
  const n = {id: TRB.nouvelId('cd'), type: 'code', props: {nom: 'Page ' + nom, rendu: 'integre', html: '', css: '', js: '', hauteur: 600}, styles: {d: {}, t: {}, m: {}}};
  return {id: TRB.nouvelId('pg'), nom, chemin, sections: [{id: TRB.nouvelId('se'), type: 'section', props: {nom, largeur: 'pleine', hauteur: 'auto'}, styles: {d: {pt: '0px', pb: '0px'}, t: {}, m: {}}, children: [n]}]};
}
function trIdeNouvellePage() {
  const nom = prompt('Nom de la page de code (ex. Accueil, La carte, Contact) :'); if (!nom || !nom.trim()) return;
  const d = trStuDef(); let ch = trIdeSlug(nom); if (!d.pages.length || (d.pages.length === 1 && !d.pages[0].sections.length)) ch = '';
  while (d.pages.some(p => p.chemin === ch && p.sections.length)) ch = (ch || 'page') + '-2';
  trStuModifier(() => { const videPremiere = d.pages.length === 1 && !d.pages[0].sections.length && ch === ''; const pg = trIdePageCodeVide(nom.trim().slice(0, 60), ch); if (videPremiere) { pg.chemin = ''; d.pages[0] = pg; } else d.pages.push(pg); trIde.fichier = 'pages/' + (pg.chemin || 'accueil') + '.html'; }, 'Nouvelle page de code');
  void trLabRecharger();
}
async function trIdeNouveauComposant() {
  const nom = prompt('Nom du composant (ex. Pied de page signature, Carte produit maison) :'); if (!nom || !nom.trim()) return;
  const description = prompt('Description (facultatif) :', '') || '';
  const categorie = prompt('Classer dans quelle catégorie ? (ex. Pied de page, Accueil et Hero, Produits, Autres éléments)', 'Autres éléments') || 'Autres éléments';
  const noeud = {id: TRB.nouvelId('cd'), type: 'code', props: {nom: nom.trim(), rendu: 'integre', html: '', css: '', js: ''}, styles: {d: {}, t: {}, m: {}}};
  const racine = {id: TRB.nouvelId('se'), type: 'section', props: {nom: nom.trim(), largeur: 'pleine'}, styles: {d: {pt: '0px', pb: '0px'}, t: {}, m: {}}, children: [noeud]};
  try { const r = await trLabAction('tr_admin_theme_ressource_enregistrer', {p_id: null, p_valeurs: {bibliotheque: 'composant', nom: nom.trim().slice(0, 80), description: description.slice(0, 1000), categorie: categorie.slice(0, 40), contenu: {noeud: racine}}}, 'Composant créé dans la bibliothèque.');
    await trIdeChargerComposants(); trIde.fichier = `composants/${trIdeSlug(nom)}-${r.id.slice(0, 4)}.html`; void trLabRecharger(); } catch (e) {}
}
function trIdeEtatComposant(f) { const el = document.getElementById('trStuEtat'); if (el) el.textContent = 'Composant modifié : cliquez « Enregistrer » pour mettre à jour la bibliothèque.'; }
async function trIdeEnregistrerComposant() {
  const c = trIdeCourant();
  if (c.composant) { await trIdeEnregistrer(); return; }
  if (c.page == null) { trAdminSetNotice('Ouvrez une page de code (fichier .html) pour l’enregistrer comme composant.', true); return; }
  const pg = trStuDef().pages[c.page], n = trIdeNoeudCode(pg);
  if (!n) { trAdminSetNotice('Cette page est construite en Mode visuel : enregistrez ses sections depuis le Mode visuel (sélection → Bibliothèque).', true); return; }
  if (!trIdeDiagnostiquer(c, c.lire())) { trAdminSetNotice('Corrigez les erreurs avant d’enregistrer.', true); return; }
  const nom = prompt('Nom du composant :', n.props.nom || pg.nom); if (!nom) return;
  const description = prompt('Description :', '') || '';
  const categorie = prompt('Catégorie :', 'Autres éléments') || 'Autres éléments';
  const copie = TRB.cloner(pg.sections[0]); TRB.parcourir([copie], x => { if (x.type === 'code') x.props.nom = nom; });
  try { await trLabAction('tr_admin_theme_ressource_enregistrer', {p_id: null, p_valeurs: {bibliotheque: 'composant', nom: nom.slice(0, 80), description: description.slice(0, 1000), categorie: categorie.slice(0, 40), contenu: {noeud: copie}}}, 'Composant enregistré : il apparaît dans le Mode visuel (Bibliothèque → Mes créations).'); await trIdeChargerComposants(); void trLabRecharger(); } catch (e) {}
}
async function trIdeEnregistrer() {
  const c = trIdeCourant();
  for (const comp of (trIde.composants || []).filter(x => x.modifie)) {
    const f = {chemin: 'composant', langue: 'html', cle: 'html', composant: comp.id};
    if (!trIdeDiagnostiquer(Object.assign(f, {lire: () => comp.noeud.props.html}), comp.noeud.props.html || '')) { trAdminSetNotice(`Composant « ${comp.nom} » : corrigez les erreurs.`, true); return; }
    try { await trLabRpc('tr_admin_theme_ressource_enregistrer', {p_id: comp.id, p_valeurs: {contenu: {noeud: comp.racine}}}); comp.modifie = false; trAdminSetNotice(`Composant « ${comp.nom} » mis à jour dans la bibliothèque (nouvelle version).`, false); }
    catch (e) { trAdminSetNotice(e.message, true); return; }
  }
  if (!c.composant || trLab.studio.modifie) await trStuEnregistrer(false);
}
async function trIdeRessources() {
  let l = {lignes: []}; try { l = await trLabRpc('tr_admin_theme_ressources', {p_bibliotheque: 'media', p_taille: 120}); } catch (e) {}
  trLabModale(`<h3 style="margin:0 0 6px">Ressources (images et vidéos du thème)</h3><p class="tr-admin-muted" style="font-size:12px">Copiez l’adresse d’une ressource pour l’utiliser dans votre HTML ou votre CSS (<code>&lt;img src="…"&gt;</code>, <code>url(…)</code>).</p>
    <div class="trlab-barre"><button type="button" class="tr-admin-btn tr-admin-btn-gold" onclick="trStuImporterMedia(null,()=>trIdeRessources())"><i class="fa-solid fa-upload"></i> Importer</button></div>
    ${(l.lignes || []).length ? `<div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:8px;max-height:52vh;overflow:auto">${l.lignes.map(x => { const u = (x.contenu || {}).url || x.apercu; return `<div style="border:1px solid #eee;border-radius:10px;padding:6px"><img src="${trLabE(u)}" alt="" style="width:100%;height:90px;object-fit:cover;border-radius:6px"><small style="display:block;font-size:10.5px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${trLabE(x.nom)}</small><button type="button" class="trstu-mini" onclick="navigator.clipboard&&navigator.clipboard.writeText('${trLabE(u)}');trAdminSetNotice('Adresse copiée.',false)">Copier l’adresse</button></div>`; }).join('')}</div>` : '<div class="tr-admin-empty">Aucune ressource.</div>'}
    <div class="trlab-barre" style="justify-content:flex-end;margin-top:10px"><button type="button" class="tr-admin-btn tr-admin-btn-light" onclick="trLabFermerModale()">Fermer</button></div>`);
}
function trIdeQuitterPossible() {
  const modif = (trIde.composants || []).filter(x => x.modifie);
  return !modif.length || confirm(`${modif.length} composant(s) de code modifié(s) ne sont pas enregistrés dans la bibliothèque. Les abandonner ?`) && (trIde.composants = null, true);
}
function trIdeApercuApresChargement() {}
window.addEventListener('resize', () => { if (document.getElementById('trIdeApercu')) trIdeDimensionner(); });
