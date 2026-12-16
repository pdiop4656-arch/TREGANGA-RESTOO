/* TerangaResto — STUDIO : IMPORTER / EXPORTER UN THÈME (administration privée uniquement).

   FORMAT DU PAQUET « terangaresto-theme-zip » (version 1) — archive ZIP standard :
     theme.json                    description du paquet : format, version, informations du thème (nom, description,
                                   catégorie, étiquettes, auteur, version, présentation, images), liste des pages,
                                   des ressources incluses et des ressources non incluses
     definition.json               définition complète du thème (schéma 2 : jetons, pages, sections, styles,
                                   animations, interactions) — c'est la source qui fait foi à l'import
     styles/theme.css              CSS global du thème
     pages/<adresse>.json          chaque page séparément (lecture humaine ; definition.json fait foi)
     ressources/manifeste.json     correspondance « adresse d'origine → fichier de l'archive »
     ressources/images/…           images et vidéos utilisées par le thème
     bibliotheque/ressources.json  éléments de bibliothèque référencés (sections, composants, palettes…)
     LISEZMOI.md                   description lisible du paquet

   FORMATS ACCEPTÉS À L'IMPORT :
     1. paquet .zip « terangaresto-theme-zip » (ci-dessus) ;
     2. export .json de TerangaResto (formats « terangaresto-theme » 1 et 2) ;
     3. site statique .zip (fichiers .html, .css, images) : chaque page HTML devient une page de code du thème,
        affichée exactement comme son HTML/CSS (le JavaScript n'est conservé qu'en rendu isolé).
   Non pris en charge (refusés avec un message) : thèmes WordPress/Shopify (PHP, Liquid), archives chiffrées
   ou ZIP64, fichiers de plus de 60 Mo décompressés ou de plus de 600 fichiers, chemins dangereux.
   L'import ne reconstruit jamais le thème autrement : la définition est reprise telle quelle ; seules les
   adresses d'images devenues inaccessibles sont remplacées par la copie envoyée dans le stockage des thèmes. */
'use strict';

const trIex = {analyse: null, fichierNom: '', etat: '', resultat: null};
const TR_IEX_FORMAT = 'terangaresto-theme-zip';
const TR_IEX_MAX = {octets: 60 * 1024 * 1024, fichiers: 600, image: 8 * 1024 * 1024};
const TR_IEX_MIME = {png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp', gif: 'image/gif', svg: 'image/svg+xml', mp4: 'video/mp4', webm: 'video/webm', avif: 'image/avif'};
const TR_IEX_RE_URL = /(?:https:\/\/[^\s"'()<>\\]+?|\/assets\/[^\s"'()<>\\]+?)\.(?:png|jpe?g|webp|gif|svg|mp4|webm|avif)(?:\?[^\s"'()<>\\]*)?(?=["'()\s<>\\]|$)/gi;

/* ---------------------------------------------------------------- ZIP (écriture « stockée », lecture stockée + deflate) */
const TR_IEX_CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
function trIexCrc32(u8) { let c = 0xFFFFFFFF; for (let i = 0; i < u8.length; i++) c = TR_IEX_CRC[(c ^ u8[i]) & 0xFF] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; }
function trIexOctets(x) { return x instanceof Uint8Array ? x : typeof x === 'string' ? new TextEncoder().encode(x) : new Uint8Array(x); }
function trIexZip(fichiers) { // fichiers : [{nom, donnees}]
  const enc = new TextEncoder(), morceaux = [], central = []; let pos = 0;
  const d = new Date(), heure = (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1), date = ((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate();
  for (const f of fichiers) {
    const nom = enc.encode(f.nom), data = trIexOctets(f.donnees), crc = trIexCrc32(data);
    const h = new DataView(new ArrayBuffer(30));
    h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(6, 0x0800, true); h.setUint16(8, 0, true); h.setUint16(10, heure, true); h.setUint16(12, date, true);
    h.setUint32(14, crc, true); h.setUint32(18, data.length, true); h.setUint32(22, data.length, true); h.setUint16(26, nom.length, true); h.setUint16(28, 0, true);
    morceaux.push(new Uint8Array(h.buffer), nom, data);
    const c = new DataView(new ArrayBuffer(46));
    c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true); c.setUint16(8, 0x0800, true); c.setUint16(10, 0, true); c.setUint16(12, heure, true); c.setUint16(14, date, true);
    c.setUint32(16, crc, true); c.setUint32(20, data.length, true); c.setUint32(24, data.length, true); c.setUint16(28, nom.length, true); c.setUint32(42, pos, true);
    central.push(new Uint8Array(c.buffer), nom);
    pos += 30 + nom.length + data.length;
  }
  const tailleCentral = central.reduce((s, x) => s + x.length, 0);
  const fin = new DataView(new ArrayBuffer(22));
  fin.setUint32(0, 0x06054b50, true); fin.setUint16(8, fichiers.length, true); fin.setUint16(10, fichiers.length, true); fin.setUint32(12, tailleCentral, true); fin.setUint32(16, pos, true);
  return new Blob([...morceaux, ...central, new Uint8Array(fin.buffer)], {type: 'application/zip'});
}
async function trIexDezipper(buf) {
  const u8 = new Uint8Array(buf), dv = new DataView(buf); let eocd = -1;
  for (let i = u8.length - 22; i >= Math.max(0, u8.length - 65557); i--) if (dv.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
  if (eocd < 0) throw new Error('Ce fichier n’est pas une archive ZIP valide (fin d’archive introuvable).');
  const n = dv.getUint16(eocd + 10, true), debut = dv.getUint32(eocd + 16, true);
  if (n === 0xFFFF || debut === 0xFFFFFFFF) throw new Error('Archive ZIP64 non prise en charge.');
  if (n > TR_IEX_MAX.fichiers) throw new Error(`Archive trop volumineuse : ${n} fichiers (${TR_IEX_MAX.fichiers} au plus).`);
  const dec = new TextDecoder(), sortie = {}; let total = 0, p = debut;
  for (let k = 0; k < n; k++) {
    if (dv.getUint32(p, true) !== 0x02014b50) throw new Error('Répertoire de l’archive endommagé.');
    const drapeaux = dv.getUint16(p + 8, true), methode = dv.getUint16(p + 10, true), crc = dv.getUint32(p + 16, true), tc = dv.getUint32(p + 20, true), tu = dv.getUint32(p + 24, true);
    const ln = dv.getUint16(p + 28, true), le = dv.getUint16(p + 30, true), lc = dv.getUint16(p + 32, true), off = dv.getUint32(p + 42, true);
    const nom = dec.decode(u8.subarray(p + 46, p + 46 + ln)); p += 46 + ln + le + lc;
    if (nom.endsWith('/')) continue;
    if (drapeaux & 1) throw new Error('Archive chiffrée non prise en charge.');
    if (/(^|\/)\.\.(\/|$)|^\/|^[a-z]:/i.test(nom) || nom.includes('\\')) throw new Error(`Chemin refusé dans l’archive : ${nom}`);
    if (/(^|\/)(__MACOSX|\.DS_Store)/.test(nom)) continue;
    total += tu; if (total > TR_IEX_MAX.octets) throw new Error('Archive trop volumineuse une fois décompressée (60 Mo au plus).');
    if (dv.getUint32(off, true) !== 0x04034b50) throw new Error(`En-tête endommagé : ${nom}`);
    const d0 = off + 30 + dv.getUint16(off + 26, true) + dv.getUint16(off + 28, true), brut = u8.subarray(d0, d0 + tc);
    let data;
    if (methode === 0) data = brut.slice();
    else if (methode === 8) {
      if (typeof DecompressionStream === 'undefined') throw new Error('Ce navigateur ne sait pas décompresser cette archive (utilisez Chrome, Edge, Firefox ou Safari récents).');
      data = new Uint8Array(await new Response(new Blob([brut]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer());
    } else throw new Error(`Méthode de compression non prise en charge (${methode}) : ${nom}`);
    if (data.length !== tu || trIexCrc32(data) !== crc) throw new Error(`Fichier endommagé (contrôle d’intégrité) : ${nom}`);
    sortie[nom] = data;
  }
  return sortie;
}
const trIexTexte = u8 => new TextDecoder().decode(u8);
function trIexTelecharger(blob, nom) { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = nom; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1500); }
function trIexTaille(o) { return o > 1048576 ? (o / 1048576).toFixed(1) + ' Mo' : Math.max(1, Math.round(o / 1024)) + ' Ko'; }
function trIexUrls(...textes) { const s = new Set(); textes.forEach(t => (String(t || '').match(TR_IEX_RE_URL) || []).forEach(u => s.add(u))); return [...s]; }
function trIexSlug(s) { return String(s || 'theme').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 50) || 'theme'; }

/* ---------------------------------------------------------------- écran */
async function trIexEcran() {
  trV3Styles(); trStuStyles();
  const l = await trLabRpc('tr_admin_theme_liste', {p_filtre: 'tous', p_tri: 'maj', p_taille: 100});
  trIex.themes = l.lignes || [];
  const a = trIex.analyse;
  return `<div class="trv3-entete"><div><h2>Importer / exporter un thème</h2><p>Un thème s’exporte en archive ZIP documentée (définition, pages, styles, images, éléments de bibliothèque) et se réimporte à l’identique. Aucun fichier importé n’est exécuté sur le serveur.</p></div></div>
    <div class="trv3-h" style="grid-template-columns:repeat(auto-fit,minmax(340px,1fr))">
      <section class="trv3-hp"><h4><span><i class="fa-solid fa-file-export"></i> Exporter</span></h4><p class="expl">Choisissez le thème et la version ; l’archive contient tout ce qu’il faut pour le reconstruire tel quel.</p>
        <div class="regl"><select class="tr-admin-select" id="trIexTheme" style="flex:1">${trIex.themes.map(t => `<option value="${t.id}" ${t.id === trLab.studio.themeId ? 'selected' : ''}>${trLabE(t.nom)}</option>`).join('')}</select>
        <button type="button" class="tr-admin-btn tr-admin-btn-gold" ${trIex.themes.length ? '' : 'disabled'} onclick="trIexExporterModale(document.getElementById('trIexTheme').value)">Exporter…</button></div>
        <p class="cons">L’export est journalisé. Les images inaccessibles sont listées dans l’archive (LISEZMOI.md).</p></section>
      <section class="trv3-hp"><h4><span><i class="fa-solid fa-file-import"></i> Importer</span></h4><p class="expl">Paquet .zip TerangaResto, export .json TerangaResto, ou site statique .zip (HTML/CSS/images).</p>
        <label id="trIexDepot" style="border:2px dashed #d6d3d1;border-radius:12px;padding:18px;text-align:center;cursor:pointer;display:block;background:#fafaf9">
          <i class="fa-solid fa-cloud-arrow-up" style="font-size:24px;color:#9a6b12"></i><div style="font-weight:700;margin-top:6px">Déposez un fichier ici ou cliquez pour choisir</div><small class="tr-admin-muted">.zip ou .json — 60 Mo décompressés au plus</small>
          <input type="file" id="trIexFichier" accept=".zip,.json,application/zip,application/json" hidden></label>
        <p class="cons">Le fichier est d’abord analysé dans votre navigateur ; rien n’est créé avant votre confirmation.</p></section>
      <section class="trv3-hp"><h4><span><i class="fa-solid fa-book"></i> Format et limites</span></h4>
        <p class="expl"><code>theme.json</code>, <code>definition.json</code> (fait foi), <code>styles/theme.css</code>, <code>pages/*.json</code>, <code>ressources/images/*</code> + <code>ressources/manifeste.json</code>, <code>bibliotheque/ressources.json</code>, <code>LISEZMOI.md</code>.</p>
        <p class="cons">Non pris en charge : thèmes WordPress ou Shopify (PHP, Liquid), archives chiffrées ou ZIP64, plus de 600 fichiers. Les images SVG d’un site statique ne peuvent pas être envoyées dans le stockage (seules JPEG, PNG, WebP, GIF, MP4, WebM).</p></section></div>
    <div id="trIexRapport">${a ? trIexRapportHtml(a) : ''}</div>
    ${trIex.resultat ? trIexResultatHtml(trIex.resultat) : ''}`;
}
function trIexApres() {
  const inp = document.getElementById('trIexFichier'), z = document.getElementById('trIexDepot'); if (!inp) return;
  inp.addEventListener('change', () => { if (inp.files[0]) void trIexAnalyser(inp.files[0]); });
  z.addEventListener('dragover', e => { e.preventDefault(); z.style.borderColor = '#c9962f'; });
  z.addEventListener('dragleave', () => { z.style.borderColor = ''; });
  z.addEventListener('drop', e => { e.preventDefault(); z.style.borderColor = ''; const f = e.dataTransfer.files[0]; if (f) void trIexAnalyser(f); });
}

/* ---------------------------------------------------------------- export */
async function trIexExporterModale(themeId) {
  const f = await trLabRpc('tr_admin_theme_lire', {p_theme: themeId});
  const versions = f.versions || [];
  const libEtat = {brouillon: 'brouillon', test: 'test', publiee: 'publiée', remplacee: 'remplacée'};
  trLabModale(`<h3 style="margin:0 0 8px">Exporter « ${trLabE(f.nom)} »</h3>
    <div class="trlab-champs"><div class="trlab-champ"><label for="trIexVersion">Version</label><select class="tr-admin-select" id="trIexVersion">${versions.map(v => `<option value="${v.id}">v${v.numero} — ${libEtat[v.etat] || v.etat}${v.figee_le ? ' · ' + trLabD(v.figee_le) : ''}</option>`).join('') || '<option value="">Aucune version</option>'}</select></div>
      <div class="trlab-champ"><label>Contenu</label><label style="font-size:12.5px"><input type="checkbox" id="trIexImages" checked> Inclure les images et vidéos</label><label style="font-size:12.5px"><input type="checkbox" id="trIexBiblio" checked> Inclure les éléments de bibliothèque référencés</label></div></div>
    <div class="tr-admin-callout" style="font-size:12.5px;margin-top:8px"><strong>Vérifiez les informations</strong> : ${trLabE(f.nom)} · ${trLabE(f.categorie || 'sans catégorie')} · ${(f.etiquettes || []).length} étiquette(s) · auteur ${trLabE(f.auteur || '—')} · version ${trLabE(f.version_libelle || '—')}. <button type="button" class="tr-admin-inline-link" onclick="trLabFermerModale();trLabOuvrirStudio('${f.id}','editeur');setTimeout(()=>trStuInformations(),600)">Modifier les informations</button></div>
    <div id="trIexProgression" class="tr-admin-muted" style="font-size:12px;margin-top:8px"></div>
    <div class="trlab-barre" style="justify-content:flex-end;margin-top:10px"><button type="button" class="tr-admin-btn tr-admin-btn-light" onclick="trLabFermerModale()">Annuler</button><button type="button" class="tr-admin-btn tr-admin-btn-gold" id="trIexGo" ${versions.length ? '' : 'disabled'} onclick="trIexExporter('${f.id}')"><i class="fa-solid fa-download"></i> Télécharger l’archive</button></div>`);
}
async function trIexConstruire(themeId, versionId, options) {
  const prog = m => { const e = document.getElementById('trIexProgression'); if (e) e.textContent = m; };
  const [f, v] = await Promise.all([trLabRpc('tr_admin_theme_lire', {p_theme: themeId}), trLabRpc('tr_admin_theme_definition', {p_version: Number(versionId)})]);
  let biblio = [];
  if (options.biblio) { try { biblio = (await trLabRpc('tr_admin_theme_exporter', {p_theme: themeId})).ressources || []; } catch (e) { biblio = []; } }
  const def = v.definition, css = v.css || '';
  const fichiers = [], manifeste = {}, absentes = [];
  const pages = Array.isArray(def.pages) ? def.pages : def.page ? [{nom: 'Accueil', chemin: '', sections: def.page.sections}] : [];
  const urls = trIexUrls(JSON.stringify(def), css, f.image_couverture || '', JSON.stringify(f.images || []), JSON.stringify(f.presentation || {}));
  if (options.images) {
    let i = 0;
    for (const u of urls) {
      i++; prog(`Récupération des ressources : ${i} / ${urls.length}…`);
      try {
        const r = await fetch(u, {mode: 'cors', cache: 'force-cache'}); if (!r.ok) throw new Error('HTTP ' + r.status);
        const b = new Uint8Array(await r.arrayBuffer()); const ext = ((/\.([a-z0-9]+)(?:\?|$)/i.exec(u) || [])[1] || 'bin').toLowerCase();
        const chemin = `ressources/images/${String(i).padStart(3, '0')}-${trIexSlug(u.split('/').pop().replace(/\.[^.]+$/, '').split('?')[0]).slice(0, 40)}.${ext}`;
        fichiers.push({nom: chemin, donnees: b}); manifeste[u] = {fichier: chemin, type: TR_IEX_MIME[ext] || 'application/octet-stream', taille: b.length};
      } catch (e) { absentes.push({url: u, raison: String(e.message || e).slice(0, 80)}); }
    }
  }
  const etiquettes = (f.etiquettes || []).map(e => e.nom);
  const meta = {format: TR_IEX_FORMAT, format_version: 1, application: 'TerangaResto', exporte_le: new Date().toISOString(),
    theme: {nom: f.nom, slug: f.slug, description: f.description || '', categorie: f.categorie || '', etiquettes, auteur: f.auteur || '', version_libelle: f.version_libelle || '', informations: f.informations || '',
      caracteristiques: f.caracteristiques || [], presentation: f.presentation || {}, image_couverture: f.image_couverture || '', images: f.images || []},
    version: {numero: v.numero, etat: v.etat, empreinte: await trIexEmpreinte(def, css)}, schema: def.schema || (def.pages ? 2 : 1),
    contenu: {definition: 'definition.json', css: 'styles/theme.css'}, pages: pages.map(p => ({nom: p.nom, chemin: p.chemin || '', fichier: `pages/${p.chemin || 'accueil'}.json`, sections: (p.sections || []).length})),
    ressources: Object.entries(manifeste).map(([url, m]) => Object.assign({url_origine: url}, m)), ressources_non_incluses: absentes, bibliotheque: biblio.length};
  fichiers.unshift({nom: 'theme.json', donnees: JSON.stringify(meta, null, 2)}, {nom: 'definition.json', donnees: JSON.stringify(def, null, 2)}, {nom: 'styles/theme.css', donnees: css});
  pages.forEach(p => fichiers.push({nom: `pages/${p.chemin || 'accueil'}.json`, donnees: JSON.stringify(p, null, 2)}));
  fichiers.push({nom: 'ressources/manifeste.json', donnees: JSON.stringify(manifeste, null, 2)});
  if (biblio.length) fichiers.push({nom: 'bibliotheque/ressources.json', donnees: JSON.stringify(biblio, null, 2)});
  fichiers.push({nom: 'LISEZMOI.md', donnees: `# ${f.nom}\n\nPaquet de thème TerangaResto (format ${TR_IEX_FORMAT} 1), exporté le ${new Date().toLocaleString('fr-FR')}.\n\n` +
    `- Version : v${v.numero} (${v.etat})\n- Pages : ${pages.map(p => `${p.nom} (#/${p.chemin || ''})`).join(', ') || 'aucune'}\n- Ressources incluses : ${Object.keys(manifeste).length}\n- Éléments de bibliothèque : ${biblio.length}\n` +
    (absentes.length ? `\n## Ressources non incluses\n\n${absentes.map(a => `- ${a.url} — ${a.raison}`).join('\n')}\n` : '') +
    `\n## Contenu\n\n- theme.json : informations et liste des fichiers\n- definition.json : définition complète (source qui fait foi)\n- styles/theme.css : CSS global\n- pages/*.json : chaque page\n- ressources/ : images et vidéos + manifeste.json (adresse d'origine → fichier)\n- bibliotheque/ressources.json : éléments de bibliothèque référencés\n\nPour l'importer : Laboratoire de thèmes → Studio → Importer / exporter un thème.\n`});
  return {blob: trIexZip(fichiers), meta, nom: `${f.slug}-v${v.numero}.zip`};
}
async function trIexExporter(themeId) {
  const btn = document.getElementById('trIexGo'); if (btn) btn.disabled = true;
  try {
    const r = await trIexConstruire(themeId, document.getElementById('trIexVersion').value, {images: document.getElementById('trIexImages').checked, biblio: document.getElementById('trIexBiblio').checked});
    trIexTelecharger(r.blob, r.nom);
    const e = document.getElementById('trIexProgression'); if (e) e.innerHTML = `<strong style="color:#05603a">Archive créée : ${trLabE(r.nom)} (${trIexTaille(r.blob.size)})</strong> · ${r.meta.pages.length} page(s) · ${r.meta.ressources.length} ressource(s)${r.meta.ressources_non_incluses.length ? ` · ${r.meta.ressources_non_incluses.length} non incluse(s) (voir LISEZMOI.md)` : ''}.`;
    window.__trIexDernier = r;
  } catch (e) { trAdminSetNotice('Export impossible : ' + e.message, true); }
  if (btn) btn.disabled = false;
}
async function trIexEmpreinte(def, css) {
  const t = new TextEncoder().encode(JSON.stringify(def) + '\n' + (css || ''));
  try { const h = await crypto.subtle.digest('SHA-256', t); return [...new Uint8Array(h)].map(b => b.toString(16).padStart(2, '0')).join('').slice(0, 32); } catch (e) { return String(trIexCrc32(t)); }
}

/* ---------------------------------------------------------------- analyse avant import */
function trIexVerifierDef(def, err, avert) {
  if (!def || typeof def !== 'object') { err.push('Définition absente ou invalide.'); return; }
  const types = TRB.widgets, polices = typeof TR_THEME_POLICES !== 'undefined' ? TR_THEME_POLICES : null;
  const t = def.tokens || {};
  ['fontHeading', 'fontBody'].forEach(k => { if (t[k] && polices && !polices.includes(t[k])) err.push(`Police non disponible sur la plateforme : « ${t[k]} » (${k}).`); });
  Object.entries(t).forEach(([k, v]) => { if (/^(primary|primaryHover|secondary|dark|lightBg|cardBg|textMain|textMuted|border|headerBg|headerText|footerBg|footerText)$/.test(k) && !/^#[0-9a-f]{6}$/i.test(String(v))) err.push(`Couleur invalide : ${k} = ${String(v).slice(0, 30)}`); });
  const pages = Array.isArray(def.pages) ? def.pages : null;
  if (pages) {
    if (pages.length > 20) err.push(`Trop de pages : ${pages.length} (20 au plus).`);
    const chemins = new Set(); let total = 0;
    pages.forEach((p, i) => {
      if (!Array.isArray(p.sections)) { err.push(`Page ${i + 1} : sections manquantes.`); return; }
      if (!/^[a-z0-9-]{0,40}$/.test(p.chemin || '')) err.push(`Page « ${p.nom} » : adresse invalide.`);
      if (chemins.has(p.chemin || '')) err.push(`Deux pages ont la même adresse « ${p.chemin || ''} ».`); chemins.add(p.chemin || '');
      TRB.parcourir(p.sections, n => { total++; if (!types[n.type]) err.push(`Page « ${p.nom} » : élément de type inconnu « ${n.type} » (non pris en charge par cette version).`); if (n.css && TRB.cssInterdit(n.css)) err.push(`CSS refusé dans un élément : ${TRB.cssInterdit(n.css)}`); });
    });
    if (total > 6000) err.push(`Trop d’éléments : ${total} (6000 au plus).`);
  } else if (def.page || def.sections) avert.push('Thème au format ancien (schéma 1) : il sera importé tel quel et pourra être converti dans le Mode visuel.');
  else err.push('Aucune page dans la définition.');
  if (def.animations && def.animations.css && TRB.cssInterdit(def.animations.css)) err.push('CSS des animations refusé : ' + TRB.cssInterdit(def.animations.css));
  if (JSON.stringify(def).length > 2500000) err.push('Définition trop volumineuse (2,5 Mo au plus).');
}
async function trIexAnalyser(fichier) {
  await trThemeChargerRendu();
  trIex.analyse = null; trIex.resultat = null; trIex.fichierNom = fichier.name;
  const err = [], avert = [], infos = [];
  const a = {fichier: fichier.name, taille: fichier.size, type: '', err, avert, infos, meta: null, def: null, css: '', ressources: [], biblio: [], pages: []};
  try {
    const buf = await fichier.arrayBuffer();
    if (/\.json$/i.test(fichier.name) || (new Uint8Array(buf)[0] === 0x7B)) {
      let j; try { j = JSON.parse(trIexTexte(new Uint8Array(buf))); } catch (e) { throw new Error('JSON illisible : ' + e.message); }
      if (j.format !== 'terangaresto-theme') throw new Error('Ce JSON n’est pas un export de thème TerangaResto (format attendu : « terangaresto-theme »).');
      a.type = `Export JSON TerangaResto (format ${j.format_version || 1})`;
      a.meta = {theme: j.theme || {}}; a.def = j.definition; a.css = j.css || ''; a.biblio = j.ressources || [];
      a.ressources = trIexUrls(JSON.stringify(a.def), a.css).map(u => ({url_origine: u, fichier: null}));
    } else {
      const z = await trIexDezipper(buf); const noms = Object.keys(z);
      infos.push(`${noms.length} fichier(s) dans l’archive, intégrité vérifiée (CRC).`);
      if (z['theme.json']) {
        let m; try { m = JSON.parse(trIexTexte(z['theme.json'])); } catch (e) { throw new Error('theme.json illisible : ' + e.message); }
        if (m.format !== TR_IEX_FORMAT) throw new Error(`theme.json : format inconnu « ${m.format} ».`);
        if (Number(m.format_version) > 1) err.push(`Paquet créé par une version plus récente (format ${m.format_version}) : mettez la plateforme à jour.`);
        a.type = `Paquet TerangaResto (format ${m.format_version})`; a.meta = m;
        const fd = (m.contenu || {}).definition || 'definition.json', fc = (m.contenu || {}).css || 'styles/theme.css';
        if (!z[fd]) throw new Error(`Fichier manquant : ${fd}`);
        try { a.def = JSON.parse(trIexTexte(z[fd])); } catch (e) { throw new Error(`${fd} illisible : ${e.message}`); }
        a.css = z[fc] ? trIexTexte(z[fc]) : (err.push(`Fichier manquant : ${fc}`), '');
        (m.pages || []).forEach(p => { if (!z[p.fichier]) avert.push(`Fichier de page manquant : ${p.fichier} (sans effet : definition.json fait foi).`); });
        let man = {}; if (z['ressources/manifeste.json']) { try { man = JSON.parse(trIexTexte(z['ressources/manifeste.json'])); } catch (e) { err.push('ressources/manifeste.json illisible.'); } }
        a.ressources = Object.entries(man).map(([url, r]) => ({url_origine: url, fichier: r.fichier, type: r.type, donnees: z[r.fichier] || null}));
        a.ressources.filter(r => !r.donnees).forEach(r => err.push(`Ressource manquante dans l’archive : ${r.fichier}`));
        trIexUrls(JSON.stringify(a.def), a.css).filter(u => !man[u]).forEach(u => a.ressources.push({url_origine: u, fichier: null}));
        (m.ressources_non_incluses || []).forEach(r => avert.push(`Ressource non incluse à l’export : ${r.url}`));
        if (z['bibliotheque/ressources.json']) { try { a.biblio = JSON.parse(trIexTexte(z['bibliotheque/ressources.json'])) || []; } catch (e) { avert.push('bibliotheque/ressources.json illisible : ignoré.'); } }
        if (m.version && m.version.empreinte && await trIexEmpreinte(a.def, a.css) !== m.version.empreinte) avert.push('L’empreinte de la définition ne correspond pas à celle de l’export : le paquet a été modifié après l’export.');
      } else if (noms.some(n => /\.(php|liquid)$/i.test(n))) { throw new Error('Thème WordPress ou Shopify détecté (PHP/Liquid) : non pris en charge. Seuls les sites statiques HTML/CSS peuvent être importés.');
      } else if (noms.some(n => /\.html?$/i.test(n))) {
        if (false) throw new Error('Thème WordPress ou Shopify détecté (PHP/Liquid) : non pris en charge. Seuls les sites statiques HTML/CSS peuvent être importés.');
        a.type = 'Site statique (HTML, CSS, images)';
        trIexDepuisSiteStatique(z, a);
      } else throw new Error('Archive non reconnue : ni theme.json (paquet TerangaResto) ni page .html (site statique).');
    }
    trIexVerifierDef(a.def, err, avert);
    if (a.css && TRB.cssInterdit(a.css)) err.push('CSS global refusé : ' + TRB.cssInterdit(a.css));
    if ((a.css || '').length > 60000) err.push('CSS global trop volumineux (60 Ko au plus).');
    a.pages = Array.isArray((a.def || {}).pages) ? a.def.pages.map(p => ({nom: p.nom, chemin: p.chemin || '', sections: p.sections.length})) : [];
    a.ressources.forEach(r => { if (r.donnees && r.donnees.length > TR_IEX_MAX.image) err.push(`Image trop lourde : ${r.fichier} (8 Mo au plus).`); });
    // compatibilité : adresses encore accessibles (aucun envoi nécessaire) ?
    for (const r of a.ressources) r.accessible = await trIexAccessible(r.url_origine);
    const aEnvoyer = a.ressources.filter(r => !r.accessible && r.donnees), perdues = a.ressources.filter(r => !r.accessible && !r.donnees);
    aEnvoyer.filter(r => /\.svg(\?|$)/i.test(r.url_origine)).forEach(r => err.push(`Image SVG inaccessible et non envoyable dans le stockage : ${r.fichier}`));
    perdues.forEach(r => avert.push(`Image inaccessible et absente de l’archive (elle ne s’affichera pas) : ${r.url_origine}`));
    infos.push(`${a.ressources.length} ressource(s) : ${a.ressources.filter(r => r.accessible).length} déjà accessible(s), ${aEnvoyer.length} à envoyer dans le stockage des thèmes.`);
    const nomSrc = (a.meta && a.meta.theme && a.meta.theme.nom) || fichier.name.replace(/\.[^.]+$/, '');
    let slug = trIexSlug((a.meta && a.meta.theme && a.meta.theme.slug) || nomSrc); const pris = new Set((trIex.themes || []).map(t => t.slug));
    if (pris.has(slug)) { let k = 2; while (pris.has(`${slug}-import-${k}`)) k++; slug = `${slug}-import-${k}`; infos.push(`L’identifiant existe déjà : le thème importé recevra « ${slug} ».`); }
    if (slug.length < 3) slug = slug + '-theme';
    a.nom = nomSrc.slice(0, 80); a.slug = slug;
  } catch (e) { err.push(e.message || String(e)); }
  trIex.analyse = a;
  const z = document.getElementById('trIexRapport'); if (z) z.innerHTML = trIexRapportHtml(a); else trLabRecharger();
}
async function trIexAccessible(u) {
  if (/^\/assets\//.test(u)) { try { const r = await fetch(u, {method: 'HEAD', cache: 'no-store'}); return r.ok; } catch (e) { return false; } }
  try { const h = new URL(u).hostname; if (!/\.supabase\.co$/.test(h) && h !== location.hostname) return false; const r = await fetch(u, {method: 'HEAD', mode: 'cors', cache: 'no-store'}); return r.ok; } catch (e) { return false; }
}
function trIexDepuisSiteStatique(z, a) {
  const noms = Object.keys(z), htmls = noms.filter(n => /\.html?$/i.test(n)).sort((x, y) => (/(^|\/)index\.html?$/i.test(x) ? -1 : 0) - (/(^|\/)index\.html?$/i.test(y) ? -1 : 0) || x.localeCompare(y));
  if (htmls.length > 20) a.err.push(`Trop de pages HTML : ${htmls.length} (20 au plus).`);
  const racine = n => n.includes('/') ? n.slice(0, n.lastIndexOf('/') + 1) : '';
  const resoudre = (base, ref) => { const parts = (base + ref.split(/[?#]/)[0]).split('/'), out = []; parts.forEach(p => { if (p === '..') out.pop(); else if (p && p !== '.') out.push(p); }); return out.join('/'); };
  const images = {}; // chemin → url factice unique (remplacée à l'import)
  const marque = chemin => { const k = `https://import.terangaresto.invalid/${chemin}`; images[k] = chemin; return k; };
  const pages = []; const chemins = new Set();
  htmls.slice(0, 20).forEach((h, i) => {
    const txt = trIexTexte(z[h]), base = racine(h), doc = new DOMParser().parseFromString(txt, 'text/html');
    let css = '';
    doc.querySelectorAll('link[rel~="stylesheet"][href]').forEach(l => { const href = l.getAttribute('href'); if (/^https?:/i.test(href)) { if (/fonts\.googleapis/.test(href)) a.avert.push(`${h} : police Google « ${href.slice(0, 80)} » — utilisez une police de la plateforme dans le thème.`); else a.avert.push(`${h} : feuille de style externe ignorée (${href.slice(0, 80)}).`); return; } const c = resoudre(base, href); if (z[c]) css += `\n/* ${c} */\n` + trIexReecrireCss(trIexTexte(z[c]), racine(c), z, resoudre, marque); else a.err.push(`${h} : feuille de style manquante ${c}`); l.remove(); });
    doc.querySelectorAll('style').forEach(s => { css += '\n' + trIexReecrireCss(s.textContent, base, z, resoudre, marque); s.remove(); });
    let js = '', externes = 0;
    doc.querySelectorAll('script').forEach(s => { const src = s.getAttribute('src'); if (src) { if (/^https?:/i.test(src)) externes++; else { const c = resoudre(base, src); if (z[c]) js += '\n' + trIexTexte(z[c]); } } else js += '\n' + s.textContent; s.remove(); });
    doc.querySelectorAll('[src],[poster]').forEach(el => ['src', 'poster'].forEach(at => { const v = el.getAttribute(at); if (!v || /^(https?:|data:|#)/i.test(v)) return; const c = resoudre(base, v); if (z[c]) el.setAttribute(at, marque(c)); else a.avert.push(`${h} : fichier manquant ${c}`); }));
    doc.querySelectorAll('[style]').forEach(el => el.setAttribute('style', trIexReecrireCss(el.getAttribute('style'), base, z, resoudre, marque)));
    doc.querySelectorAll('a[href]').forEach(el => { const v = el.getAttribute('href'); if (/^(https?:|mailto:|tel:|#)/i.test(v)) return; const c = resoudre(base, v); if (/\.html?$/i.test(c)) el.setAttribute('href', '#/' + (/(^|\/)index\.html?$/i.test(c) ? '' : trIexSlug(c.replace(/\.html?$/i, '').split('/').pop()))); });
    let chemin = /(^|\/)index\.html?$/i.test(h) && !chemins.has('') ? '' : trIexSlug(h.replace(/\.html?$/i, '').split('/').pop()); while (chemins.has(chemin)) chemin += '-2'; chemins.add(chemin);
    const nom = (doc.title || h.split('/').pop().replace(/\.html?$/i, '')).slice(0, 60) || 'Page';
    const html = doc.body ? doc.body.innerHTML.trim() : '';
    const isole = !!js.trim() || /<(form|iframe|input)\b/i.test(html);
    if (js.trim()) a.infos.push(`${h} : JavaScript conservé, exécuté uniquement dans un cadre isolé (rendu isolé fidèle).`);
    if (externes) a.avert.push(`${h} : ${externes} script(s) externe(s) non repris (seuls les scripts inclus dans l’archive sont conservés).`);
    pages.push({id: 'pg-' + (i + 1), nom, chemin, sections: [{id: 'se-' + (i + 1), type: 'section', props: {nom, largeur: 'pleine', hauteur: 'auto'}, styles: {d: {pt: '0px', pb: '0px'}, t: {}, m: {}},
      children: [{id: 'cd-' + (i + 1), type: 'code', props: {nom: 'Page ' + nom, rendu: isole ? 'isole' : 'integre', forceIsole: isole, html, css: css.trim(), js: js.trim(), hauteur: 900}, styles: {d: {}, t: {}, m: {}}}]}]});
  });
  a.def = {schema: 2, tokens: {}, pages}; a.css = '';
  a.ressources = Object.entries(images).map(([u, c]) => ({url_origine: u, fichier: c, donnees: z[c], type: TR_IEX_MIME[(c.split('.').pop() || '').toLowerCase()] || ''}));
  a.meta = {theme: {nom: (pages[0] && pages[0].nom) || 'Site importé', description: 'Importé depuis un site statique.'}};
  a.infos.push(`${pages.length} page(s) HTML converties en pages de code : l’affichage reprend exactement leur HTML et leur CSS.`);
}
function trIexReecrireCss(css, base, z, resoudre, marque) {
  return String(css || '').replace(/url\(\s*(['"]?)([^'")]+)\1\s*\)/gi, (m, q, ref) => { if (/^(https?:|data:|#)/i.test(ref)) return m; const c = resoudre(base, ref); return z[c] && /\.(png|jpe?g|webp|gif|svg|mp4|webm|avif)$/i.test(c) ? `url("${marque(c)}")` : m; })
    .replace(/@import[^;]+;/gi, '');
}
function trIexRapportHtml(a) {
  const ok = !a.err.length;
  return `<section class="trv3-hp" style="margin-top:14px"><h4><span>Analyse de « ${trLabE(a.fichier)} »</span>${trLabChip(ok ? 'Prêt à importer' : 'Import impossible', ok ? 'good' : 'bad')}</h4>
    <p class="expl">${trLabE(a.type || 'Type inconnu')} · ${trIexTaille(a.taille)}${a.pages.length ? ` · ${a.pages.length} page(s) : ${a.pages.map(p => `${trLabE(p.nom)} (${p.sections} section(s))`).join(', ')}` : ''}${a.biblio.length ? ` · ${a.biblio.length} élément(s) de bibliothèque` : ''}</p>
    ${a.err.map(e => `<div style="background:#fef3f2;color:#b42318;border-radius:8px;padding:6px 10px;font-size:12.5px;margin-bottom:4px">✕ ${trLabE(e)}</div>`).join('')}
    ${a.avert.map(e => `<div style="background:#fffaeb;color:#93370d;border-radius:8px;padding:6px 10px;font-size:12.5px;margin-bottom:4px">⚠ ${trLabE(e)}</div>`).join('')}
    ${a.infos.map(e => `<div style="background:#f0f9ff;color:#075985;border-radius:8px;padding:6px 10px;font-size:12.5px;margin-bottom:4px">ℹ ${trLabE(e)}</div>`).join('')}
    ${ok ? `<div class="trlab-champs" style="margin-top:8px"><div class="trlab-champ"><label for="trIexNom">Nom du thème importé</label><input class="tr-admin-input" id="trIexNom" maxlength="80" value="${trLabE(a.nom)}"></div>
      <div class="trlab-champ"><label for="trIexSlug">Identifiant</label><input class="tr-admin-input" id="trIexSlug" maxlength="60" value="${trLabE(a.slug)}"></div></div>
      ${a.biblio.length ? `<label style="font-size:12.5px;display:block;margin-top:6px"><input type="checkbox" id="trIexAvecBiblio" checked> Ajouter les éléments de bibliothèque absents (origine « Importé »)</label>` : ''}
      <div class="regl" style="margin-top:8px"><button type="button" class="tr-admin-btn tr-admin-btn-gold" id="trIexGoImport" onclick="trIexImporter()"><i class="fa-solid fa-file-import"></i> Importer en brouillon</button><span class="tr-admin-muted" style="font-size:12px">Créé en brouillon, invisible des restaurants. La définition est reprise telle quelle.</span></div>` : ''}
    <div id="trIexProgImport" class="tr-admin-muted" style="font-size:12px"></div></section>`;
}

/* ---------------------------------------------------------------- import */
async function trIexTeleverserBrut(donnees, nomFichier, type) {
  if (!/^(image\/(jpeg|png|webp|gif)|video\/(mp4|webm))$/.test(type)) throw new Error(`Type non accepté par le stockage : ${type || 'inconnu'} (${nomFichier}).`);
  const ext = nomFichier.split('.').pop().toLowerCase().replace('jpeg', 'jpg');
  const chemin = `import/${new Date().toISOString().slice(0, 7)}/${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
  const {error} = await supabaseClient.storage.from('theme-medias').upload(chemin, new Blob([donnees], {type}), {contentType: type, cacheControl: '31536000', upsert: false});
  if (error) throw new Error('Envoi refusé : ' + (error.message || 'erreur de stockage'));
  const url = supabaseClient.storage.from('theme-medias').getPublicUrl(chemin).data.publicUrl;
  await trLabRpc('tr_admin_theme_ressource_enregistrer', {p_id: null, p_valeurs: {bibliotheque: 'media', nom: nomFichier.split('/').pop().replace(/\.[^.]+$/, '').slice(0, 80) || 'Image', categorie: 'Importées', origine: 'import',
    contenu: {url}, apercu: /^image/.test(type) ? url : null, chemin_stockage: chemin, mime: type, taille: donnees.length}});
  return url;
}
function trIexRemplacer(texte, table) { let t = texte; for (const [a, b] of Object.entries(table)) t = t.split(a).join(b); return t; }
async function trIexImporter() {
  const a = trIex.analyse; if (!a || a.err.length) return;
  const btn = document.getElementById('trIexGoImport'); if (btn) btn.disabled = true;
  const prog = m => { const e = document.getElementById('trIexProgImport'); if (e) e.textContent = m; };
  const nom = document.getElementById('trIexNom').value.trim(), slug = document.getElementById('trIexSlug').value.trim();
  if (nom.length < 2 || !/^[a-z0-9][a-z0-9-]{1,58}[a-z0-9]$/.test(slug)) { trAdminSetNotice('Nom ou identifiant invalide.', true); if (btn) btn.disabled = false; return; }
  try {
    const table = {}; let i = 0;
    for (const r of a.ressources.filter(x => !x.accessible && x.donnees)) { i++; prog(`Envoi des images : ${i}…`); table[r.url_origine] = await trIexTeleverserBrut(r.donnees, r.fichier, r.type || TR_IEX_MIME[(r.fichier.split('.').pop() || '').toLowerCase()]); }
    const def = JSON.parse(trIexRemplacer(JSON.stringify(a.def), table)), css = trIexRemplacer(a.css || '', table);
    const t0 = (a.meta && a.meta.theme) || {};
    const ref = await trLabReferences(true), cat = ref.categories.find(c => c.nom === t0.categorie);
    prog('Création du thème…');
    const f = await trLabRpc('tr_admin_theme_creer', {p_meta: {nom, slug, categorie_id: cat ? cat.id : '', description: t0.description || ''}, p_definition: def, p_css: css});
    const img = u => u ? trIexRemplacer(u, table) : u, meta = {};
    ['auteur', 'version_libelle', 'informations'].forEach(k => { if (t0[k]) meta[k] = t0[k]; });
    if (Array.isArray(t0.caracteristiques) && t0.caracteristiques.length) meta.caracteristiques = t0.caracteristiques;
    if (t0.image_couverture) meta.image_couverture = img(t0.image_couverture);
    if (Array.isArray(t0.images) && t0.images.length) meta.images = t0.images.map(img);
    if (Object.keys(meta).length) await trLabRpc('tr_admin_theme_enregistrer_meta', {p_theme: f.id, p_meta: meta});
    if (t0.presentation && Object.keys(t0.presentation).length) await trLabRpc('tr_admin_theme_presentation', {p_theme: f.id, p_presentation: JSON.parse(trIexRemplacer(JSON.stringify(t0.presentation), table))}).catch(() => null);
    for (const e of (t0.etiquettes || [])) { const x = ref.etiquettes.find(y => y.nom === e); if (x) await trLabRpc('tr_admin_theme_etiquette', {p_action: 'lier', p_id: x.id, p_valeurs: {theme_id: f.id}}).catch(() => null); }
    let ajoutees = 0;
    if (a.biblio.length && document.getElementById('trIexAvecBiblio') && document.getElementById('trIexAvecBiblio').checked) {
      const exist = ((await trLabRpc('tr_admin_theme_ressources', {p_bibliotheque: null, p_taille: 200})).lignes || []).map(x => x.bibliotheque + '|' + x.nom);
      for (const r of a.biblio) { if (r.bibliotheque === 'media' || exist.includes(r.bibliotheque + '|' + r.nom)) continue; try { await trLabRpc('tr_admin_theme_ressource_enregistrer', {p_id: null, p_valeurs: {bibliotheque: r.bibliotheque, nom: r.nom, categorie: r.categorie || '', contenu: JSON.parse(trIexRemplacer(JSON.stringify(r.contenu || {}), table)), origine: 'import'}}); ajoutees++; } catch (e) {} }
    }
    // vérification : la définition enregistrée est strictement celle du paquet (aux seules adresses d'images près)
    prog('Vérification…');
    const relu = await trLabRpc('tr_admin_theme_lire', {p_theme: f.id});
    const v = await trLabRpc('tr_admin_theme_definition', {p_version: (relu.version_brouillon || relu.version_test || {}).id});
    const identique = trIexCanon(v.definition) === trIexCanon(def) && (v.css || '') === css;
    trIex.resultat = {theme: f.id, nom, identique, images: Object.keys(table).length, biblio: ajoutees, pages: (def.pages || []).length};
    trIex.analyse = null; trLab.cache = {};
    trAdminSetNotice(identique ? `Thème « ${nom} » importé à l’identique.` : `Thème « ${nom} » importé, mais la définition relue diffère : vérifiez-le.`, !identique);
    trLabRecharger();
  } catch (e) { trAdminSetNotice('Import impossible : ' + (e.message || e), true); if (btn) btn.disabled = false; prog(''); }
}
function trIexCanon(x) { return JSON.stringify(x, (k, v) => v && typeof v === 'object' && !Array.isArray(v) ? Object.keys(v).sort().reduce((o, c) => (o[c] = v[c], o), {}) : v); }
function trIexResultatHtml(r) {
  return `<section class="trv3-hp" style="margin-top:14px"><h4><span>Import terminé : ${trLabE(r.nom)}</span>${trLabChip(r.identique ? 'Apparence inchangée' : 'À vérifier', r.identique ? 'good' : 'warn')}</h4>
    <p class="expl">${r.pages} page(s) · ${r.images} image(s) envoyée(s) dans le stockage des thèmes · ${r.biblio} élément(s) de bibliothèque ajouté(s). ${r.identique ? 'La définition enregistrée par le serveur est identique à celle du paquet (seules les adresses d’images envoyées ont été remplacées).' : 'La définition relue diffère de celle du paquet.'}</p>
    <div class="regl"><button type="button" class="tr-admin-btn tr-admin-btn-gold" onclick="trIex.resultat=null;trLabOuvrirStudio('${r.theme}','editeur')">Ouvrir dans le Mode visuel</button><button type="button" class="tr-admin-btn tr-admin-btn-light" onclick="trLabV3Apercu('${r.theme}')">Aperçu complet</button>
      <button type="button" class="tr-admin-btn tr-admin-btn-gold" onclick="trLabPublierDirect('${r.theme}')"><i class="fa-solid fa-rocket"></i> Publier dans la boutique</button></div></section>`;
}
