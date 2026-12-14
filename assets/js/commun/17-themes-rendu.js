/* TerangaResto — MOTEUR DE RENDU DES PAGES CONSTRUITES (Laboratoire de thèmes, schéma 2).
   Chargé À LA DEMANDE (jamais sur une vitrine sans thème construit) par commun/16-themes-moteur.js,
   et par le Studio de l'administration pour la palette et les formulaires de réglages.

   Une page = un arbre : section > conteneur/colonnes > éléments. Chaque élément :
     {id, type, props:{}, styles:{d:{},t:{},m:{}}, anim:{}, masque:{d,t,m}, verrou, classe, css, children:[]}
   - styles par écran : d = ordinateur, t = tablette (≤1024px), m = téléphone (≤640px) ;
   - éléments DYNAMIQUES liés aux vraies données du restaurant affiché (PRODUCTS, catsState, RESTAURANT,
     panier) : aucun produit n'est copié dans un thème, seules des règles (catégorie, nouveautés,
     meilleures ventes réelles…) sont stockées ;
   - éléments NATIFS : les sections existantes de TerangaResto (menu complet, panier, avis, galerie…)
     sont déplacées dans la page, avec tout leur fonctionnement d'origine ;
   - blocs de CODE : HTML assaini + CSS confiné ; le JavaScript n'est JAMAIS exécuté dans la page : il
     tourne dans un cadre isolé (iframe sandbox sans même origine, aucune requête réseau autorisée).
   Aucune utilisation d'eval / new Function. */
'use strict';
(function () {
  if (window.TRB) return;
  const E = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
  const APPAREILS = {d: 'Ordinateur', t: 'Tablette', m: 'Téléphone'};
  const MEDIA = {t: '@media (max-width:1024px)', m: '@media (max-width:640px)'};
  let compteurId = 0;
  const nouvelId = (p) => (p || 'n') + Date.now().toString(36).slice(-5) + (compteurId++).toString(36) + Math.random().toString(36).slice(2, 5);

  /* ------------------------------------------------------------------ valeurs sûres */
  const RE_COULEUR = /^(#[0-9a-fA-F]{3,8}|rgba?\(\s*\d{1,3}\s*,\s*\d{1,3}\s*,\s*\d{1,3}\s*(,\s*(0|1|0?\.\d+)\s*)?\)|transparent|currentColor|var\(--(primary|secondary|dark|light-bg|card-bg|text-main|text-muted|border)\))$/;
  const RE_LONGUEUR = /^(-?\d{1,4}(\.\d{1,2})?(px|%|rem|em|vh|vw)|0|auto)$/;
  const RE_URL_IMG = /^(https:\/\/[^\s"'()<>\\]{3,800}|\/assets\/[^\s"'()<>\\]{1,300}|data:image\/(png|jpe?g|webp|gif);base64,[A-Za-z0-9+/=]{10,1400000})$/;
  const RE_URL_LIEN = /^(https?:\/\/[^\s"'<>\\]{3,800}|mailto:[^\s"'<>\\]{3,200}|tel:[+\d\s().-]{3,30}|#[A-Za-z0-9_-]{1,60}|\/[^\s"'<>\\]{0,300})$/;
  const RE_DEGRADE = /^(linear|radial)-gradient\(\s*[a-z0-9#%.,()\s-]{3,300}\)$/i;
  const couleur = v => (typeof v === 'string' && RE_COULEUR.test(v.trim())) ? v.trim() : null;
  const longueur = v => { if (typeof v === 'number' && isFinite(v)) return v + 'px'; return (typeof v === 'string' && RE_LONGUEUR.test(v.trim())) ? v.trim() : null; };
  const urlImg = v => (typeof v === 'string' && RE_URL_IMG.test(v.trim())) ? v.trim() : null;
  const urlLien = v => (typeof v === 'string' && RE_URL_LIEN.test(v.trim()) && !/^\s*(javascript|vbscript|data):/i.test(v)) ? v.trim() : null;
  const nombre = (v, min, max, def) => { const n = Number(v); return isFinite(n) ? Math.min(max, Math.max(min, n)) : def; };
  const choix = (v, liste, def) => liste.includes(v) ? v : def;
  const police = v => (typeof TR_THEME_POLICES !== 'undefined' && TR_THEME_POLICES.includes(v)) ? v : null;
  const famille = p => `'${p}', ${(typeof TR_THEME_POLICES_SERIF !== 'undefined' && TR_THEME_POLICES_SERIF.includes(p)) ? 'Georgia, serif' : 'system-ui, sans-serif'}`;

  /* ------------------------------------------------------------------ assainissement HTML */
  const BALISES_OK = new Set(['a', 'abbr', 'article', 'aside', 'b', 'blockquote', 'br', 'button', 'caption', 'cite', 'code', 'col', 'colgroup', 'dd', 'del', 'details',
    'div', 'dl', 'dt', 'em', 'figcaption', 'figure', 'footer', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'header', 'hr', 'i', 'img', 'ins', 'kbd', 'li', 'main', 'mark',
    'nav', 'ol', 'p', 'picture', 'pre', 'q', 's', 'section', 'small', 'source', 'span', 'strong', 'sub', 'summary', 'sup', 'table', 'tbody', 'td', 'tfoot', 'th',
    'thead', 'time', 'tr', 'u', 'ul', 'video', 'svg', 'path', 'circle', 'rect', 'line', 'polyline', 'polygon', 'g', 'ellipse']);
  const ATTR_OK = new Set(['class', 'id', 'style', 'href', 'src', 'srcset', 'alt', 'title', 'width', 'height', 'target', 'rel', 'loading', 'decoding', 'colspan', 'rowspan',
    'role', 'type', 'datetime', 'poster', 'controls', 'autoplay', 'muted', 'loop', 'playsinline', 'open', 'viewbox', 'd', 'fill', 'stroke', 'stroke-width',
    'cx', 'cy', 'r', 'x', 'y', 'x1', 'y1', 'x2', 'y2', 'points', 'rx', 'ry', 'xmlns', 'stroke-linecap', 'stroke-linejoin', 'transform', 'opacity']);
  function styleSur(s) {
    s = String(s || '');
    if (/expression\s*\(|javascript:|vbscript:|behavior\s*:|-moz-binding|@import|position\s*:\s*fixed|\\/i.test(s)) return '';
    if (/url\s*\(\s*['"]?\s*(?!https:\/\/|data:image\/(png|jpe?g|webp|gif);)/i.test(s)) return '';
    return s.slice(0, 2000);
  }
  /* Renvoie {html, retirees:[...]} : liste lisible de ce qui a été enlevé (affichée dans le Studio). */
  function assainir(html, opts) {
    const retirees = [];
    const o = opts || {};
    if (typeof DOMParser === 'undefined') return {html: E(html), retirees: ['analyseur indisponible']};
    const doc = new DOMParser().parseFromString(`<body>${String(html || '')}</body>`, 'text/html');
    (function nettoyer(el) {
      [...el.childNodes].forEach(n => {
        if (n.nodeType === 8) { n.remove(); return; }
        if (n.nodeType !== 1) return;
        const tag = n.tagName.toLowerCase();
        if (!BALISES_OK.has(tag)) {
          retirees.push(`<${tag}>`);
          if (['script', 'style', 'iframe', 'object', 'embed', 'template', 'noscript', 'link', 'meta', 'base', 'form', 'input', 'textarea', 'select'].includes(tag)) n.remove();
          else { nettoyer(n); n.replaceWith(...n.childNodes); }
          return;
        }
        [...n.attributes].forEach(a => {
          const nom = a.name.toLowerCase(), val = a.value;
          const garder = ATTR_OK.has(nom) || /^aria-[a-z-]+$/.test(nom) || (/^data-[a-z0-9-]+$/.test(nom) && !/^data-trb/.test(nom));
          if (!garder || /^on/.test(nom)) { retirees.push(`${nom}=`); n.removeAttribute(a.name); return; }
          if (nom === 'href' && !urlLien(val)) { retirees.push('href non autorisé'); n.removeAttribute(a.name); }
          if ((nom === 'src' || nom === 'poster') && !urlImg(val) && !(tag === 'source' || tag === 'video') ) { retirees.push('src non autorisé'); n.removeAttribute(a.name); }
          if ((tag === 'video' || tag === 'source') && nom === 'src' && !/^https:\/\//.test(val)) { retirees.push('vidéo non https'); n.removeAttribute(a.name); }
          if (nom === 'srcset' && /javascript:|data:(?!image)/i.test(val)) n.removeAttribute(a.name);
          if (nom === 'style') { const s = styleSur(val); if (s !== val) retirees.push('style filtré'); if (s) n.setAttribute('style', s); else n.removeAttribute('style'); }
          if (nom === 'id' && o.prefixeId) n.setAttribute('id', o.prefixeId + val.replace(/[^A-Za-z0-9_-]/g, ''));
          if (nom === 'target' && val === '_blank') n.setAttribute('rel', 'noopener noreferrer');
        });
      });
    })(doc.body);
    return {html: doc.body.innerHTML, retirees: [...new Set(retirees)]};
  }
  /* Texte riche limité (éléments Texte) : gras, italique, liens, listes, sauts de ligne. */
  function texteRiche(html) {
    return assainir(String(html || '').replace(/<(\/?)(div)>/gi, '<$1p>'), {}).html;
  }

  /* ------------------------------------------------------------------ données dynamiques du restaurant */
  const R = () => (typeof RESTAURANT !== 'undefined' ? RESTAURANT : {});
  const nomResto = () => (typeof RESTO_NAME !== 'undefined' && RESTO_NAME) || R().name || 'Votre restaurant';
  function remplacerVariables(s) {
    const r = R(), soc = r.social || {};
    const vars = {'restaurant.nom': nomResto(), 'restaurant.telephone': r.phone || '', 'restaurant.adresse': r.address || '', 'restaurant.ville': r.city || '',
      'restaurant.type': r.type || '', 'annee': String(new Date().getFullYear()),
      'restaurant.whatsapp': (soc.whatsapp && soc.whatsapp.enabled && soc.whatsapp.value) || ''};
    return String(s || '').replace(/\{\{\s*([a-z.]+)\s*\}\}/g, (m, k) => (k in vars ? E(vars[k]) : m));
  }
  const produitsVisibles = () => (typeof PRODUCTS !== 'undefined' ? PRODUCTS : []).filter(p => p && p.active);
  const categories = () => {
    const cs = typeof catsState !== 'undefined' ? catsState : {};
    const vis = typeof catsHomeVisible !== 'undefined' ? catsHomeVisible : {};
    return Object.keys(cs).map(k => ({cle: k, libelle: cs[k], accueil: vis[k] !== false}));
  };
  function meilleuresVentes() {
    const tally = {};
    (typeof DEMO_ORDERS !== 'undefined' ? DEMO_ORDERS : []).forEach(o => (o.items || []).forEach(it => {
      let nom, q = 1;
      if (typeof orderItemNameQty === 'function') { const x = orderItemNameQty(it); nom = x[0]; q = Number(x[1]) || 1; } else nom = it && (it.name || it[0]);
      if (nom) tally[nom] = (tally[nom] || 0) + q;
    }));
    const vis = produitsVisibles();
    return Object.entries(tally).sort((a, b) => b[1] - a[1]).map(([n]) => vis.find(p => p.name === n)).filter(Boolean);
  }
  function trouverCategorie(p) {
    const cats = categories();
    if (p.categorieRang) { const c = cats[Number(p.categorieRang) - 1]; return c ? c.cle : null; }
    const v = String(p.categorie || '').trim().toLowerCase(); if (!v) return null;
    const c = cats.find(x => x.cle.toLowerCase() === v || String(x.libelle).toLowerCase() === v);
    return c ? c.cle : '__aucune__';
  }
  function selectionProduits(p, filtreLocal) {
    let l;
    switch (p.source) {
      case 'nouveautes': l = produitsVisibles().slice().sort((a, b) => String(b.created_at || b.createdAt || '').localeCompare(String(a.created_at || a.createdAt || ''))); break;
      case 'meilleures_ventes': l = meilleuresVentes(); break;
      case 'disponibles': l = produitsVisibles().filter(x => x.available !== false); break;
      case 'categorie': { const c = trouverCategorie(p); l = produitsVisibles().filter(x => x.cat === c); break; }
      default: l = produitsVisibles();
    }
    if (filtreLocal && filtreLocal !== 'all') l = l.filter(x => x.cat === filtreLocal);
    if (p.recherche) { const q = String(p.recherche).toLowerCase(); l = l.filter(x => (x.name + ' ' + (x.desc || '')).toLowerCase().includes(q)); }
    if (p.tri === 'prix_asc') l = l.slice().sort((a, b) => a.price - b.price);
    if (p.tri === 'prix_desc') l = l.slice().sort((a, b) => b.price - a.price);
    if (p.tri === 'nom') l = l.slice().sort((a, b) => String(a.name).localeCompare(String(b.name), 'fr'));
    const lim = nombre(p.limite, 0, 200, 0);
    return lim ? l.slice(0, lim) : l;
  }
  const prix = n => (typeof fmt === 'function' ? fmt(n) : (Number(n) || 0).toLocaleString('fr-FR') + ' FCFA');
  const photo = p => {
    const src = (Array.isArray(p.gallery_photos) && p.gallery_photos[0]) || p.photo || '';
    const s = typeof safeImageSrc === 'function' ? safeImageSrc(src) : (urlImg(src) || '');
    return s ? `<img src="${E(s)}" alt="${E(p.name)}" loading="lazy" decoding="async">` : `<span class="trb-sans-photo"><i class="fa-solid fa-utensils"></i></span>`;
  };
  function carteProduit(p, o) {
    if (o.modele === 'classique' && typeof productCardHtml === 'function') return productCardHtml(p);
    const indispo = p.available === false;
    const variantes = Array.isArray(p.variants) && p.variants.length ? `<span class="trb-p-badge">Options</span>` : '';
    const bouton = o.afficherBouton !== false ? `<button type="button" class="trb-p-btn" data-quick-add-product-id="${E(p.id)}" aria-label="Ajouter ${E(p.name)}">${o.texteBouton ? E(o.texteBouton) : '<i class="fa-solid fa-plus"></i>'}</button>` : '';
    return `<article class="trb-p trb-p-${E(o.modele || 'carte')}${indispo ? ' trb-p-indispo' : ''}">
      ${o.modele !== 'minimal' ? `<div class="trb-p-img" data-open-product-id="${E(p.id)}">${photo(p)}${indispo ? '<span class="trb-p-rupture">Rupture</span>' : ''}${variantes}</div>` : ''}
      <div class="trb-p-corps"><h3 class="trb-p-nom" data-open-product-id="${E(p.id)}">${E(p.name)}</h3>
        ${o.afficherDescription !== false && p.desc ? `<p class="trb-p-desc">${E(p.desc)}</p>` : ''}
        <div class="trb-p-pied">${o.afficherPrix !== false ? `<span class="trb-p-prix">${E(prix(p.price))}</span>` : ''}${bouton}</div></div></article>`;
  }

  /* ------------------------------------------------------------------ registre des éléments */
  // Champs des formulaires (onglet Contenu). type : texte | zone | riche | nombre | couleur | choix | bascule | image | lien | icone | liste | code | colonnes
  const ACTIONS_BOUTON = [['lien', 'Ouvrir un lien'], ['ancre', 'Aller à une section'], ['menu', 'Voir le menu'], ['panier', 'Ouvrir le panier'], ['commander', 'Commander (validation)'], ['appeler', 'Appeler le restaurant'], ['whatsapp', 'Écrire sur WhatsApp']];
  const SOURCES = [['tous', 'Tous les produits'], ['categorie', 'Une catégorie'], ['nouveautes', 'Nouveautés (ajoutés récemment)'], ['meilleures_ventes', 'Meilleures ventes (commandes réelles)'], ['disponibles', 'Produits disponibles']];
  const W = {};
  const def = (type, o) => { W[type] = Object.assign({type, groupe: 'Base', icone: 'fa-square', champs: [], enfants: false, defauts: () => ({})}, o); };

  // --- Structure
  def('section', {libelle: 'Section', groupe: 'Structure', icone: 'fa-layer-group', enfants: true, champs: [
    {cle: 'nom', libelle: 'Nom de la section', type: 'texte'}, {cle: 'ancre', libelle: 'Ancre (lien #…)', type: 'texte', aide: 'Lettres, chiffres, tirets. Ex. : menu'},
    {cle: 'largeur', libelle: 'Largeur du contenu', type: 'choix', options: [['boite', 'Centrée (boîte)'], ['pleine', 'Pleine largeur']]},
    {cle: 'contenuMax', libelle: 'Largeur maximale du contenu (px)', type: 'nombre', min: 480, max: 1920},
    {cle: 'hauteur', libelle: 'Hauteur', type: 'choix', options: [['auto', 'Automatique'], ['ecran', 'Plein écran'], ['moitie', 'Moitié d’écran']]},
    {cle: 'videoFond', libelle: 'Vidéo d’arrière-plan (mp4/webm https)', type: 'lien'}],
    defauts: () => ({largeur: 'boite', contenuMax: 1200, hauteur: 'auto'}),
    balise: 'section',
    attrs: n => { const p = n.props || {}, h = {ecran: 'min-height:100vh;', moitie: 'min-height:50vh;'}[p.hauteur] || '';
      return `${p.ancre && /^[A-Za-z0-9_-]{1,60}$/.test(p.ancre) ? ` id="${E(p.ancre)}"` : ''}${h ? ` style="${h}"` : ''}${p.videoFond ? ' data-trb-video="1"' : ''}`; },
    rendu: (n, ctx) => {
      const p = n.props || {};
      const video = p.videoFond && /^https:\/\/[^\s"'<>]+\.(mp4|webm)(\?[^\s"'<>]*)?$/i.test(p.videoFond)
        ? `<video class="trb-video-fond" src="${E(p.videoFond)}" autoplay muted loop playsinline aria-hidden="true"></video>` : '';
      return `${video}<div class="trb-voile"></div><div class="trb-interieur${p.largeur === 'pleine' ? ' trb-pleine' : ''}" style="max-width:${p.largeur === 'pleine' ? 'none' : nombre(p.contenuMax, 480, 1920, 1200) + 'px'}">${ctx.enfants()}</div>`;
    }});
  def('conteneur', {libelle: 'Conteneur', groupe: 'Structure', icone: 'fa-square-full', enfants: true, champs: [
    {cle: 'direction', libelle: 'Direction', type: 'choix', options: [['column', 'Verticale'], ['row', 'Horizontale']]},
    {cle: 'aligner', libelle: 'Alignement (axe secondaire)', type: 'choix', options: [['stretch', 'Étiré'], ['flex-start', 'Début'], ['center', 'Centre'], ['flex-end', 'Fin']]},
    {cle: 'justifier', libelle: 'Répartition', type: 'choix', options: [['flex-start', 'Début'], ['center', 'Centre'], ['flex-end', 'Fin'], ['space-between', 'Espacé'], ['space-around', 'Réparti']]},
    {cle: 'envelopper', libelle: 'Passer à la ligne', type: 'bascule'}, {cle: 'espace', libelle: 'Espace entre éléments (px)', type: 'nombre', min: 0, max: 120},
    {cle: 'lien', libelle: 'Lien sur tout le bloc', type: 'lien'}],
    defauts: () => ({direction: 'column', aligner: 'stretch', justifier: 'flex-start', espace: 16}),
    rendu: (n, ctx) => { const p = n.props || {}; const tag = p.lien && urlLien(p.lien) ? 'a' : 'div';
      return `<${tag} class="trb-conteneur"${tag === 'a' ? ` href="${E(p.lien)}"` : ''} style="display:flex;flex-direction:${choix(p.direction, ['row', 'column'], 'column')};align-items:${choix(p.aligner, ['stretch', 'flex-start', 'center', 'flex-end'], 'stretch')};justify-content:${choix(p.justifier, ['flex-start', 'center', 'flex-end', 'space-between', 'space-around'], 'flex-start')};flex-wrap:${p.envelopper ? 'wrap' : 'nowrap'};gap:${nombre(p.espace, 0, 120, 16)}px">${ctx.enfants()}</${tag}>`; }});
  def('colonnes', {libelle: 'Colonnes', groupe: 'Structure', icone: 'fa-table-columns', enfants: true, champs: [
    {cle: 'colonnes', libelle: 'Colonnes par écran', type: 'colonnes'}, {cle: 'espace', libelle: 'Espace (px)', type: 'nombre', min: 0, max: 120},
    {cle: 'aligner', libelle: 'Alignement vertical', type: 'choix', options: [['stretch', 'Étiré'], ['start', 'Haut'], ['center', 'Centre'], ['end', 'Bas']]}],
    defauts: () => ({colonnes: {d: 2, t: 2, m: 1}, espace: 24, aligner: 'stretch'}),
    rendu: (n, ctx) => { const p = n.props || {}; return `<div class="trb-colonnes" style="gap:${nombre(p.espace, 0, 120, 24)}px;align-items:${choix(p.aligner, ['stretch', 'start', 'center', 'end'], 'stretch')}">${ctx.enfants()}</div>`; },
    cssSupp: (n, sel) => { const c = (n.props || {}).colonnes || {}; return `${sel}>.trb-colonnes{grid-template-columns:repeat(${nombre(c.d, 1, 6, 2)},minmax(0,1fr))}${MEDIA.t}{${sel}>.trb-colonnes{grid-template-columns:repeat(${nombre(c.t, 1, 6, 2)},minmax(0,1fr))}}${MEDIA.m}{${sel}>.trb-colonnes{grid-template-columns:repeat(${nombre(c.m, 1, 4, 1)},minmax(0,1fr))}}`; }});

  // --- Base
  def('titre', {libelle: 'Titre', icone: 'fa-heading', champs: [{cle: 'texte', libelle: 'Texte', type: 'zone', variables: true}, {cle: 'balise', libelle: 'Niveau', type: 'choix', options: [['h1', 'H1'], ['h2', 'H2'], ['h3', 'H3'], ['h4', 'H4'], ['p', 'Paragraphe']]}, {cle: 'lien', libelle: 'Lien', type: 'lien'}],
    defauts: () => ({texte: 'Votre titre', balise: 'h2'}), editionDirecte: 'texte',
    rendu: n => { const p = n.props || {}, b = choix(p.balise, ['h1', 'h2', 'h3', 'h4', 'p'], 'h2'); const t = remplacerVariables(E(p.texte)).replace(/\n/g, '<br>');
      return `<${b} class="trb-titre" data-trb-edit="texte">${p.lien && urlLien(p.lien) ? `<a href="${E(p.lien)}">${t}</a>` : t}</${b}>`; }});
  def('texte', {libelle: 'Texte', icone: 'fa-align-left', champs: [{cle: 'html', libelle: 'Texte (gras, italique, liens, listes)', type: 'riche', variables: true}],
    defauts: () => ({html: '<p>Racontez ici ce qui rend votre restaurant unique.</p>'}), editionDirecte: 'html',
    rendu: n => `<div class="trb-texte" data-trb-edit="html">${texteRiche(remplacerVariables((n.props || {}).html))}</div>`});
  def('image', {libelle: 'Image', icone: 'fa-image', champs: [{cle: 'src', libelle: 'Image', type: 'image'}, {cle: 'srcMobile', libelle: 'Image pour téléphone (facultatif)', type: 'image'},
    {cle: 'alt', libelle: 'Texte alternatif', type: 'texte'}, {cle: 'ajustement', libelle: 'Affichage', type: 'choix', options: [['cover', 'Remplir (recadrer)'], ['contain', 'Contenir'], ['fill', 'Étirer'], ['none', 'Taille réelle']]},
    {cle: 'ratio', libelle: 'Format', type: 'choix', options: [['', 'Libre'], ['1/1', 'Carré'], ['4/3', '4/3'], ['3/4', '3/4 portrait'], ['16/9', '16/9'], ['21/9', 'Panoramique']]},
    {cle: 'posX', libelle: 'Cadrage horizontal (%)', type: 'nombre', min: 0, max: 100}, {cle: 'posY', libelle: 'Cadrage vertical (%)', type: 'nombre', min: 0, max: 100},
    {cle: 'opacite', libelle: 'Opacité (0–1)', type: 'nombre', min: 0, max: 1, pas: 0.05}, {cle: 'lien', libelle: 'Lien', type: 'lien'}, {cle: 'legende', libelle: 'Légende', type: 'texte'}],
    defauts: () => ({src: '', alt: '', ajustement: 'cover', ratio: '4/3', posX: 50, posY: 50, opacite: 1}),
    rendu: n => { const p = n.props || {}, s = urlImg(p.src), sm = urlImg(p.srcMobile);
      if (!s) return `<div class="trb-vide-media"><i class="fa-regular fa-image"></i><span>Choisissez une image</span></div>`;
      const st = `object-fit:${choix(p.ajustement, ['cover', 'contain', 'fill', 'none'], 'cover')};object-position:${nombre(p.posX, 0, 100, 50)}% ${nombre(p.posY, 0, 100, 50)}%;opacity:${nombre(p.opacite, 0, 1, 1)};${p.ratio && /^\d{1,2}\/\d{1,2}$/.test(p.ratio) ? `aspect-ratio:${p.ratio};` : ''}`;
      const img = `<picture>${sm ? `<source media="(max-width:640px)" srcset="${E(sm)}">` : ''}<img class="trb-img" src="${E(s)}" alt="${E(p.alt)}" loading="lazy" decoding="async" style="${st}"></picture>`;
      return `<figure class="trb-figure">${p.lien && urlLien(p.lien) ? `<a href="${E(p.lien)}">${img}</a>` : img}${p.legende ? `<figcaption>${E(p.legende)}</figcaption>` : ''}</figure>`; }});
  def('bouton', {libelle: 'Bouton', icone: 'fa-hand-pointer', champs: [{cle: 'texte', libelle: 'Texte', type: 'texte'}, {cle: 'action', libelle: 'Action', type: 'choix', options: ACTIONS_BOUTON},
    {cle: 'cible', libelle: 'Lien ou ancre (#menu)', type: 'lien'}, {cle: 'style', libelle: 'Style', type: 'choix', options: [['plein', 'Plein'], ['contour', 'Contour'], ['texte', 'Texte seul'], ['doux', 'Doux']]},
    {cle: 'taille', libelle: 'Taille', type: 'choix', options: [['p', 'Petit'], ['m', 'Moyen'], ['g', 'Grand']]}, {cle: 'icone', libelle: 'Icône', type: 'icone'},
    {cle: 'pleineLargeur', libelle: 'Pleine largeur', type: 'bascule'}, {cle: 'alignement', libelle: 'Position', type: 'choix', options: [['flex-start', 'Gauche'], ['center', 'Centre'], ['flex-end', 'Droite']]}],
    defauts: () => ({texte: 'Commander', action: 'menu', style: 'plein', taille: 'm', icone: 'fa-utensils', alignement: 'flex-start'}), editionDirecte: 'texte',
    rendu: n => { const p = n.props || {};
      return `<div class="trb-bouton-zone" style="display:flex;justify-content:${choix(p.alignement, ['flex-start', 'center', 'flex-end'], 'flex-start')}">${boutonHtml(p, 'trb-btn')}</div>`; }});
  def('icone', {libelle: 'Icône', icone: 'fa-star', champs: [{cle: 'classe', libelle: 'Icône', type: 'icone'}, {cle: 'taille', libelle: 'Taille (px)', type: 'nombre', min: 10, max: 200}, {cle: 'couleur', libelle: 'Couleur', type: 'couleur'}, {cle: 'lien', libelle: 'Lien', type: 'lien'}, {cle: 'fond', libelle: 'Pastille de fond', type: 'couleur'}],
    defauts: () => ({classe: 'fa-solid fa-star', taille: 40}),
    rendu: n => { const p = n.props || {}, cls = iconeSure(p.classe) || 'fa-solid fa-star', c = couleur(p.couleur), f = couleur(p.fond), t = nombre(p.taille, 10, 200, 40);
      const i = `<i class="${E(cls)}" style="font-size:${t}px;${c ? `color:${c};` : ''}"></i>`;
      const w = f ? `<span class="trb-icone-pastille" style="background:${f};width:${Math.round(t * 2)}px;height:${Math.round(t * 2)}px">${i}</span>` : i;
      return `<div class="trb-icone">${p.lien && urlLien(p.lien) ? `<a href="${E(p.lien)}">${w}</a>` : w}</div>`; }});
  def('separateur', {libelle: 'Séparateur', icone: 'fa-minus', champs: [{cle: 'style', libelle: 'Trait', type: 'choix', options: [['solid', 'Plein'], ['dashed', 'Tirets'], ['dotted', 'Pointillés'], ['double', 'Double']]}, {cle: 'epaisseur', libelle: 'Épaisseur (px)', type: 'nombre', min: 1, max: 20}, {cle: 'couleur', libelle: 'Couleur', type: 'couleur'}, {cle: 'largeur', libelle: 'Largeur (%)', type: 'nombre', min: 5, max: 100}],
    defauts: () => ({style: 'solid', epaisseur: 1, largeur: 100}),
    rendu: n => { const p = n.props || {}; return `<hr class="trb-sep" style="border:0;border-top:${nombre(p.epaisseur, 1, 20, 1)}px ${choix(p.style, ['solid', 'dashed', 'dotted', 'double'], 'solid')} ${couleur(p.couleur) || 'var(--border,#e5e5e5)'};width:${nombre(p.largeur, 5, 100, 100)}%;margin-left:auto;margin-right:auto">`; }});
  def('espace', {libelle: 'Espacement', icone: 'fa-arrows-up-down', champs: [{cle: 'hauteur', libelle: 'Hauteur (px)', type: 'nombre', min: 0, max: 400}],
    defauts: () => ({hauteur: 40}), rendu: n => `<div class="trb-espace" style="height:${nombre((n.props || {}).hauteur, 0, 400, 40)}px" aria-hidden="true"></div>`});
  def('video', {libelle: 'Vidéo', icone: 'fa-film', champs: [{cle: 'url', libelle: 'Adresse (YouTube, Vimeo ou fichier .mp4/.webm https)', type: 'lien'}, {cle: 'ratio', libelle: 'Format', type: 'choix', options: [['16/9', '16/9'], ['4/3', '4/3'], ['1/1', 'Carré'], ['9/16', 'Vertical']]}, {cle: 'auto', libelle: 'Lecture automatique (muette)', type: 'bascule'}, {cle: 'boucle', libelle: 'En boucle', type: 'bascule'}],
    defauts: () => ({url: '', ratio: '16/9'}),
    rendu: n => { const p = n.props || {}, u = String(p.url || ''), r = choix(p.ratio, ['16/9', '4/3', '1/1', '9/16'], '16/9');
      let m;
      if ((m = /^https:\/\/(?:www\.)?(?:youtube\.com\/watch\?v=|youtu\.be\/|youtube\.com\/shorts\/)([A-Za-z0-9_-]{6,20})/.exec(u)))
        return `<div class="trb-video" style="aspect-ratio:${r}"><iframe src="https://www.youtube-nocookie.com/embed/${m[1]}?rel=0${p.auto ? '&autoplay=1&mute=1' : ''}${p.boucle ? `&loop=1&playlist=${m[1]}` : ''}" title="Vidéo" loading="lazy" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" sandbox="allow-scripts allow-same-origin allow-presentation allow-popups" referrerpolicy="strict-origin-when-cross-origin"></iframe></div>`;
      if ((m = /^https:\/\/(?:www\.)?vimeo\.com\/(\d{4,12})/.exec(u)))
        return `<div class="trb-video" style="aspect-ratio:${r}"><iframe src="https://player.vimeo.com/video/${m[1]}?dnt=1${p.auto ? '&autoplay=1&muted=1' : ''}${p.boucle ? '&loop=1' : ''}" title="Vidéo" loading="lazy" allow="autoplay; fullscreen; picture-in-picture" sandbox="allow-scripts allow-same-origin allow-presentation allow-popups"></iframe></div>`;
      if (/^https:\/\/[^\s"'<>]+\.(mp4|webm)(\?[^\s"'<>]*)?$/i.test(u))
        return `<div class="trb-video" style="aspect-ratio:${r}"><video src="${E(u)}" ${p.auto ? 'autoplay muted' : 'controls'} ${p.boucle ? 'loop' : ''} playsinline preload="metadata"></video></div>`;
      return `<div class="trb-vide-media"><i class="fa-solid fa-film"></i><span>Indiquez une vidéo YouTube, Vimeo ou un fichier https</span></div>`; }});
  def('liste', {libelle: 'Liste à puces', icone: 'fa-list-check', champs: [{cle: 'elements', libelle: 'Éléments', type: 'liste', sousChamps: [{cle: 'icone', libelle: 'Icône', type: 'icone'}, {cle: 'texte', libelle: 'Texte', type: 'texte'}]}, {cle: 'couleurIcone', libelle: 'Couleur des icônes', type: 'couleur'}],
    defauts: () => ({elements: [{icone: 'fa-solid fa-check', texte: 'Produits frais du marché'}, {icone: 'fa-solid fa-check', texte: 'Cuisine faite maison'}, {icone: 'fa-solid fa-check', texte: 'Livraison rapide'}]}),
    rendu: n => { const p = n.props || {}, c = couleur(p.couleurIcone) || 'var(--primary)';
      return `<ul class="trb-liste">${(Array.isArray(p.elements) ? p.elements : []).slice(0, 40).map(x => `<li><i class="${E(iconeSure(x.icone) || 'fa-solid fa-check')}" style="color:${c}"></i><span>${remplacerVariables(E(x.texte))}</span></li>`).join('')}</ul>`; }});
  def('carte', {libelle: 'Carte', icone: 'fa-id-card', champs: [{cle: 'image', libelle: 'Image', type: 'image'}, {cle: 'icone', libelle: 'Icône (si pas d’image)', type: 'icone'}, {cle: 'titre', libelle: 'Titre', type: 'texte'}, {cle: 'texte', libelle: 'Texte', type: 'zone'},
    {cle: 'bouton', libelle: 'Texte du bouton', type: 'texte'}, {cle: 'action', libelle: 'Action du bouton', type: 'choix', options: ACTIONS_BOUTON}, {cle: 'cible', libelle: 'Lien ou ancre', type: 'lien'},
    {cle: 'disposition', libelle: 'Disposition', type: 'choix', options: [['haut', 'Image en haut'], ['gauche', 'Image à gauche'], ['fond', 'Image en fond']]}],
    defauts: () => ({titre: 'Titre de la carte', texte: 'Un court texte de présentation.', icone: 'fa-solid fa-leaf', disposition: 'haut'}),
    rendu: n => { const p = n.props || {}, img = urlImg(p.image), disp = choix(p.disposition, ['haut', 'gauche', 'fond'], 'haut');
      const media = img ? `<div class="trb-carte-media"${disp === 'fond' ? ` style="background-image:url('${E(img)}')"` : ''}>${disp !== 'fond' ? `<img src="${E(img)}" alt="" loading="lazy">` : ''}</div>`
        : (p.icone ? `<div class="trb-carte-icone"><i class="${E(iconeSure(p.icone) || 'fa-solid fa-leaf')}"></i></div>` : '');
      return `<div class="trb-carte trb-carte-${disp}">${media}<div class="trb-carte-corps">${p.titre ? `<h3>${remplacerVariables(E(p.titre))}</h3>` : ''}${p.texte ? `<p>${remplacerVariables(E(p.texte)).replace(/\n/g, '<br>')}</p>` : ''}${p.bouton ? boutonHtml({texte: p.bouton, action: p.action || 'lien', cible: p.cible, style: 'texte', taille: 'p'}, 'trb-btn') : ''}</div></div>`; }});
  def('badge', {libelle: 'Badge', icone: 'fa-certificate', champs: [{cle: 'texte', libelle: 'Texte', type: 'texte'}, {cle: 'fond', libelle: 'Fond', type: 'couleur'}, {cle: 'couleur', libelle: 'Texte', type: 'couleur'}, {cle: 'forme', libelle: 'Forme', type: 'choix', options: [['pilule', 'Pilule'], ['arrondi', 'Arrondi'], ['carre', 'Carré']]}],
    defauts: () => ({texte: 'Nouveau', forme: 'pilule'}), editionDirecte: 'texte',
    rendu: n => { const p = n.props || {}; return `<span class="trb-badge" style="background:${couleur(p.fond) || 'var(--primary)'};color:${couleur(p.couleur) || '#fff'};border-radius:${{pilule: '999px', arrondi: '8px', carre: '0'}[p.forme] || '999px'}" data-trb-edit="texte">${remplacerVariables(E(p.texte))}</span>`; }});
  def('barre_annonce', {libelle: 'Barre d’annonce', groupe: 'En-tête et navigation', icone: 'fa-bullhorn', champs: [{cle: 'texte', libelle: 'Message', type: 'texte', variables: true}, {cle: 'lien', libelle: 'Lien', type: 'lien'}, {cle: 'icone', libelle: 'Icône', type: 'icone'}, {cle: 'defilement', libelle: 'Texte défilant', type: 'bascule'}],
    defauts: () => ({texte: 'Livraison offerte dès 10 000 FCFA ce week-end', icone: 'fa-solid fa-truck-fast'}),
    rendu: n => { const p = n.props || {}, t = `${p.icone ? `<i class="${E(iconeSure(p.icone) || '')}"></i> ` : ''}${remplacerVariables(E(p.texte))}`;
      const c = p.defilement ? `<div class="trb-defile"><span>${t}</span><span aria-hidden="true">${t}</span></div>` : `<span>${t}</span>`;
      return `<div class="trb-annonce">${p.lien && urlLien(p.lien) ? `<a href="${E(p.lien)}">${c}</a>` : c}</div>`; }});

  // --- En-tête et navigation
  def('logo', {libelle: 'Logo', groupe: 'En-tête et navigation', icone: 'fa-copyright', champs: [{cle: 'source', libelle: 'Source', type: 'choix', options: [['restaurant', 'Logo du restaurant'], ['image', 'Image personnalisée']]}, {cle: 'src', libelle: 'Image personnalisée', type: 'image'}, {cle: 'taille', libelle: 'Hauteur (px)', type: 'nombre', min: 20, max: 200}, {cle: 'afficherNom', libelle: 'Afficher le nom', type: 'bascule'}],
    defauts: () => ({source: 'restaurant', taille: 44, afficherNom: true}),
    rendu: n => logoHtml(n.props || {})});
  def('nom_restaurant', {libelle: 'Nom du restaurant', groupe: 'En-tête et navigation', icone: 'fa-signature', champs: [{cle: 'balise', libelle: 'Niveau', type: 'choix', options: [['h1', 'H1'], ['h2', 'H2'], ['p', 'Texte']]}],
    defauts: () => ({balise: 'h2'}), rendu: n => { const b = choix((n.props || {}).balise, ['h1', 'h2', 'p'], 'h2'); return `<${b} class="trb-titre">${E(nomResto())}</${b}>`; }});
  def('navigation', {libelle: 'Navigation', groupe: 'En-tête et navigation', icone: 'fa-bars', champs: [{cle: 'liens', libelle: 'Liens', type: 'liste', sousChamps: [{cle: 'texte', libelle: 'Texte', type: 'texte'}, {cle: 'cible', libelle: 'Ancre ou lien', type: 'lien'}]}, {cle: 'orientation', libelle: 'Orientation', type: 'choix', options: [['h', 'Horizontale'], ['v', 'Verticale']]}],
    defauts: () => ({liens: [{texte: 'Accueil', cible: '#accueil'}, {texte: 'Menu', cible: '#menu'}, {texte: 'Contact', cible: '#contact'}], orientation: 'h'}),
    rendu: n => navHtml(n.props || {})});
  def('entete', {libelle: 'En-tête complet', groupe: 'En-tête et navigation', icone: 'fa-window-maximize', champs: [
    {cle: 'variante', libelle: 'Type d’en-tête', type: 'choix', options: [['classique', 'Classique'], ['transparent', 'Transparent (sur la bannière)'], ['collant', 'Fixe en haut (reste visible)'], ['centre', 'Logo centré']]},
    {cle: 'logoSource', libelle: 'Logo', type: 'choix', options: [['restaurant', 'Logo du restaurant'], ['image', 'Image personnalisée']]}, {cle: 'logoSrc', libelle: 'Image du logo', type: 'image'},
    {cle: 'afficherNom', libelle: 'Afficher le nom', type: 'bascule'},
    {cle: 'liens', libelle: 'Liens du menu', type: 'liste', sousChamps: [{cle: 'texte', libelle: 'Texte', type: 'texte'}, {cle: 'cible', libelle: 'Ancre ou lien', type: 'lien'}]},
    {cle: 'boutonTexte', libelle: 'Bouton d’action', type: 'texte'}, {cle: 'boutonAction', libelle: 'Action du bouton', type: 'choix', options: ACTIONS_BOUTON},
    {cle: 'panier', libelle: 'Icône panier', type: 'bascule'}, {cle: 'telephone', libelle: 'Afficher le téléphone', type: 'bascule'}],
    defauts: () => ({variante: 'classique', logoSource: 'restaurant', afficherNom: true, liens: [{texte: 'Accueil', cible: '#accueil'}, {texte: 'Menu', cible: '#menu'}, {texte: 'Contact', cible: '#contact'}], boutonTexte: 'Commander', boutonAction: 'menu', panier: true}),
    rendu: n => { const p = n.props || {}, v = choix(p.variante, ['classique', 'transparent', 'collant', 'centre'], 'classique');
      const r = R();
      return `<header class="trb-entete trb-entete-${v}"><div class="trb-entete-in">
        ${logoHtml({source: p.logoSource, src: p.logoSrc, taille: 42, afficherNom: p.afficherNom})}
        <nav class="trb-entete-nav">${navHtml({liens: p.liens, orientation: 'h'})}</nav>
        <div class="trb-entete-actions">${p.telephone && r.phone ? `<a class="trb-entete-tel" href="tel:${E(String(r.phone).replace(/[^\d+]/g, ''))}"><i class="fa-solid fa-phone"></i> ${E(r.phone)}</a>` : ''}
          ${p.boutonTexte ? boutonHtml({texte: p.boutonTexte, action: p.boutonAction || 'menu', style: 'plein', taille: 'p'}, 'trb-btn trb-entete-btn') : ''}
          ${p.panier !== false ? `<button type="button" class="trb-panier-icone" data-tr-action="panier" aria-label="Panier"><i class="fa-solid fa-bag-shopping"></i><span class="trb-panier-nb" data-trb-panier-nb>0</span></button>` : ''}
          <button type="button" class="trb-burger" data-trb-burger aria-label="Ouvrir le menu" aria-expanded="false"><i class="fa-solid fa-bars"></i></button></div></div>
        <div class="trb-menu-mobile" hidden>${navHtml({liens: p.liens, orientation: 'v'})}${p.boutonTexte ? boutonHtml({texte: p.boutonTexte, action: p.boutonAction || 'menu', style: 'plein', taille: 'm', pleineLargeur: true}, 'trb-btn') : ''}</div></header>`; }});

  // --- Restaurant (données réelles)
  def('contact', {libelle: 'Coordonnées', groupe: 'Restaurant', icone: 'fa-address-card', champs: [{cle: 'titre', libelle: 'Titre', type: 'texte'}, {cle: 'telephone', libelle: 'Téléphone', type: 'bascule'}, {cle: 'adresse', libelle: 'Adresse', type: 'bascule'}, {cle: 'whatsapp', libelle: 'WhatsApp', type: 'bascule'}],
    defauts: () => ({titre: 'Nous contacter', telephone: true, adresse: true, whatsapp: true}),
    rendu: n => { const p = n.props || {}, r = R(), w = r.social && r.social.whatsapp && r.social.whatsapp.enabled && r.social.whatsapp.value;
      const l = [];
      if (p.adresse !== false && (r.address || r.city)) l.push(`<li><i class="fa-solid fa-location-dot"></i><span>${E([r.address, r.city].filter(Boolean).join(', '))}</span></li>`);
      if (p.telephone !== false && r.phone) l.push(`<li><i class="fa-solid fa-phone"></i><a href="tel:${E(String(r.phone).replace(/[^\d+]/g, ''))}">${E(r.phone)}</a></li>`);
      if (p.whatsapp !== false && w) l.push(`<li><i class="fa-brands fa-whatsapp"></i><a href="https://wa.me/${E(String(w).replace(/\D/g, ''))}" target="_blank" rel="noopener noreferrer">WhatsApp</a></li>`);
      return `<div class="trb-contact">${p.titre ? `<h3>${E(p.titre)}</h3>` : ''}<ul>${l.join('') || '<li class="trb-muet">Coordonnées non renseignées par le restaurant.</li>'}</ul></div>`; }});
  def('horaires', {libelle: 'Horaires', groupe: 'Restaurant', icone: 'fa-clock', champs: [{cle: 'titre', libelle: 'Titre', type: 'texte'}, {cle: 'surligner', libelle: 'Surligner aujourd’hui', type: 'bascule'}],
    defauts: () => ({titre: 'Horaires d’ouverture', surligner: true}),
    rendu: n => { const p = n.props || {}, h = Array.isArray(R().hours) ? R().hours : [], jours = typeof DAY_LABELS_FULL !== 'undefined' ? DAY_LABELS_FULL : ['Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi', 'Dimanche'];
      const auj = (new Date().getDay() + 6) % 7;
      return `<div class="trb-horaires">${p.titre ? `<h3>${E(p.titre)}</h3>` : ''}<table>${jours.map((j, i) => { const x = h[i] || {}; return `<tr${p.surligner !== false && i === auj ? ' class="trb-aujourdhui"' : ''}><td>${E(j)}</td><td>${x.open === false ? 'Fermé' : E((x.from || '') + ' – ' + (x.to || ''))}</td></tr>`; }).join('')}</table></div>`; }});
  def('localisation', {libelle: 'Localisation', groupe: 'Restaurant', icone: 'fa-map-location-dot', champs: [{cle: 'titre', libelle: 'Titre', type: 'texte'}, {cle: 'texteBouton', libelle: 'Texte du bouton', type: 'texte'}],
    defauts: () => ({titre: 'Où nous trouver', texteBouton: 'Ouvrir dans Google Maps'}),
    rendu: n => { const p = n.props || {}, r = R(), lien = r.mapsLink && urlLien(r.mapsLink);
      const q = encodeURIComponent([r.address, r.city].filter(Boolean).join(', '));
      const href = lien || (q ? `https://www.google.com/maps/search/?api=1&query=${q}` : '');
      return `<div class="trb-localisation">${p.titre ? `<h3>${E(p.titre)}</h3>` : ''}<p><i class="fa-solid fa-location-dot"></i> ${E([r.address, r.city].filter(Boolean).join(', ') || 'Adresse non renseignée')}</p>${href ? `<a class="trb-btn trb-btn-contour trb-btn-p" href="${E(href)}" target="_blank" rel="noopener noreferrer"><i class="fa-solid fa-map"></i> ${E(p.texteBouton || 'Itinéraire')}</a>` : ''}</div>`; }});
  def('reseaux_sociaux', {libelle: 'Réseaux sociaux', groupe: 'Restaurant', icone: 'fa-share-nodes', champs: [{cle: 'taille', libelle: 'Taille (px)', type: 'nombre', min: 14, max: 60}, {cle: 'style', libelle: 'Style', type: 'choix', options: [['simple', 'Icônes'], ['rond', 'Pastilles rondes'], ['carre', 'Pastilles carrées']]}],
    defauts: () => ({taille: 22, style: 'rond'}),
    rendu: n => { const p = n.props || {}, s = R().social || {}, ic = {whatsapp: 'fa-whatsapp', instagram: 'fa-instagram', facebook: 'fa-facebook-f', tiktok: 'fa-tiktok'};
      const url = (k, v) => k === 'whatsapp' ? `https://wa.me/${String(v).replace(/\D/g, '')}` : (/^https:\/\//.test(v) ? v : `https://${k}.com/${String(v).replace(/^@/, '')}`);
      const l = Object.keys(ic).filter(k => s[k] && s[k].enabled && s[k].value).map(k => `<a class="trb-reseau trb-reseau-${E(p.style || 'rond')}" href="${E(url(k, s[k].value))}" target="_blank" rel="noopener noreferrer" aria-label="${k}" style="font-size:${nombre(p.taille, 14, 60, 22)}px"><i class="fa-brands ${ic[k]}"></i></a>`);
      return `<div class="trb-reseaux">${l.join('') || '<span class="trb-muet">Aucun réseau social renseigné par le restaurant.</span>'}</div>`; }});
  def('livraison', {libelle: 'Retrait et livraison', groupe: 'Commande', icone: 'fa-truck', champs: [{cle: 'titre', libelle: 'Titre', type: 'texte'}],
    defauts: () => ({titre: 'Comment commander'}),
    rendu: n => { const p = n.props || {}, d = R().delivery || {}, zones = (Array.isArray(d.zones) ? d.zones : []).filter(z => z.enabled !== false);
      const items = [['fa-utensils', 'Sur place'], ['fa-bag-shopping', 'À emporter']];
      if (d.enabled) items.push(['fa-motorcycle', 'Livraison' + (zones.length ? ` · dès ${prix(Math.min(...zones.map(z => Number(z.fee) || 0)))}` : '')]);
      return `<div class="trb-livraison">${p.titre ? `<h3>${E(p.titre)}</h3>` : ''}<div class="trb-livraison-modes">${items.map(([i, t]) => `<span><i class="fa-solid ${i}"></i> ${E(t)}</span>`).join('')}</div></div>`; }});
  def('pied_de_page', {libelle: 'Pied de page', groupe: 'Pied de page', icone: 'fa-window-minimize', champs: [
    {cle: 'colonnes', libelle: 'Colonnes', type: 'liste', sousChamps: [{cle: 'type', libelle: 'Contenu', type: 'choix', options: [['logo', 'Logo et présentation'], ['liens', 'Liens'], ['contact', 'Coordonnées'], ['horaires', 'Horaires'], ['reseaux', 'Réseaux sociaux'], ['texte', 'Texte libre']]}, {cle: 'titre', libelle: 'Titre', type: 'texte'}, {cle: 'texte', libelle: 'Texte / liens (Texte|#ancre par ligne)', type: 'zone'}]},
    {cle: 'mentions', libelle: 'Mentions légales', type: 'zone'}, {cle: 'copyright', libelle: 'Copyright', type: 'texte', variables: true}],
    defauts: () => ({colonnes: [{type: 'logo', titre: '', texte: 'Une cuisine généreuse, préparée chaque jour.'}, {type: 'liens', titre: 'Navigation', texte: 'Accueil|#accueil\nMenu|#menu\nContact|#contact'}, {type: 'contact', titre: 'Contact'}, {type: 'horaires', titre: 'Horaires'}], copyright: '© {{annee}} {{restaurant.nom}} — Tous droits réservés'}),
    rendu: n => { const p = n.props || {};
      const col = c => {
        const t = c.titre ? `<h4>${E(c.titre)}</h4>` : '';
        if (c.type === 'logo') return `<div>${logoHtml({source: 'restaurant', taille: 40, afficherNom: true})}${c.texte ? `<p>${remplacerVariables(E(c.texte))}</p>` : ''}</div>`;
        if (c.type === 'liens') return `<div>${t}<ul>${String(c.texte || '').split('\n').map(l => l.split('|')).filter(x => x[0] && x[0].trim()).map(([tx, ci]) => `<li><a href="${E(urlLien((ci || '').trim()) || '#')}">${E(tx.trim())}</a></li>`).join('')}</ul></div>`;
        if (c.type === 'contact') return `<div>${W.contact.rendu({props: {titre: c.titre}})}</div>`;
        if (c.type === 'horaires') return `<div>${W.horaires.rendu({props: {titre: c.titre, surligner: false}})}</div>`;
        if (c.type === 'reseaux') return `<div>${t}${W.reseaux_sociaux.rendu({props: {style: 'rond', taille: 18}})}</div>`;
        return `<div>${t}<p>${remplacerVariables(E(c.texte)).replace(/\n/g, '<br>')}</p></div>`;
      };
      const cols = Array.isArray(p.colonnes) ? p.colonnes.slice(0, 6) : [];
      return `<footer class="trb-pied"><div class="trb-pied-cols" style="grid-template-columns:repeat(${Math.max(1, cols.length)},minmax(0,1fr))">${cols.map(col).join('')}</div>
        ${p.mentions ? `<div class="trb-pied-mentions">${remplacerVariables(E(p.mentions)).replace(/\n/g, '<br>')}</div>` : ''}<div class="trb-pied-copy">${remplacerVariables(E(p.copyright || ''))}</div></footer>`; }});

  // --- Menu et produits (dynamiques)
  const CHAMPS_PRODUITS = [{cle: 'titre', libelle: 'Titre', type: 'texte'}, {cle: 'sousTitre', libelle: 'Sous-titre', type: 'texte'},
    {cle: 'source', libelle: 'Produits affichés', type: 'choix', options: SOURCES}, {cle: 'categorie', libelle: 'Catégorie (clé ou nom, ex. plats)', type: 'texte', si: p => p.source === 'categorie'},
    {cle: 'categorieRang', libelle: 'ou rang de la catégorie (1 = première)', type: 'nombre', min: 0, max: 30, si: p => p.source === 'categorie'},
    {cle: 'limite', libelle: 'Nombre maximum (0 = tous)', type: 'nombre', min: 0, max: 200}, {cle: 'tri', libelle: 'Tri', type: 'choix', options: [['ordre', 'Ordre du restaurant'], ['prix_asc', 'Prix croissant'], ['prix_desc', 'Prix décroissant'], ['nom', 'Nom']]}];
  def('grille_produits', {libelle: 'Grille de produits', groupe: 'Menu et produits', icone: 'fa-grip', dynamique: true, champs: CHAMPS_PRODUITS.concat([
    {cle: 'colonnes', libelle: 'Colonnes par écran', type: 'colonnes'}, {cle: 'modele', libelle: 'Modèle de carte', type: 'choix', options: [['carte', 'Carte moderne'], ['classique', 'Carte TerangaResto'], ['horizontal', 'Horizontale'], ['image', 'Image en avant'], ['minimal', 'Sans image']]},
    {cle: 'afficherPrix', libelle: 'Afficher le prix', type: 'bascule'}, {cle: 'afficherDescription', libelle: 'Afficher la description', type: 'bascule'}, {cle: 'afficherBouton', libelle: 'Bouton d’ajout au panier', type: 'bascule'}, {cle: 'texteBouton', libelle: 'Texte du bouton (vide = +)', type: 'texte'},
    {cle: 'filtres', libelle: 'Filtres par catégorie au-dessus', type: 'bascule'}, {cle: 'recherche', libelle: 'Champ de recherche', type: 'bascule'}, {cle: 'vide', libelle: 'Message si aucun produit', type: 'texte'}]),
    defauts: () => ({titre: 'Notre carte', source: 'tous', limite: 8, colonnes: {d: 4, t: 3, m: 2}, modele: 'carte', afficherPrix: true, afficherDescription: true, afficherBouton: true, vide: 'Aucun produit à afficher pour le moment.'}),
    rendu: (n, ctx) => { const p = n.props || {}; const filtre = ctx.etat(n.id, 'cat') || 'all';
      const l = selectionProduits(Object.assign({}, p, {recherche: ctx.etat(n.id, 'q') || ''}), filtre);
      const cats = categories().filter(c => produitsVisibles().some(x => x.cat === c.cle));
      return `<div class="trb-produits">${p.titre ? `<div class="trb-entete-bloc"><h2>${remplacerVariables(E(p.titre))}</h2>${p.sousTitre ? `<p>${E(p.sousTitre)}</p>` : ''}</div>` : ''}
        ${p.filtres ? `<div class="trb-filtres">${[{cle: 'all', libelle: 'Tout'}].concat(cats).map(c => `<button type="button" class="${filtre === c.cle ? 'actif' : ''}" data-trb-filtre="${E(n.id)}" data-cat="${E(c.cle)}">${E(c.libelle)}</button>`).join('')}</div>` : ''}
        ${p.recherche ? `<input type="search" class="trb-recherche" placeholder="Rechercher un plat" value="${E(ctx.etat(n.id, 'q') || '')}" data-trb-recherche="${E(n.id)}" aria-label="Rechercher un plat">` : ''}
        <div class="trb-grille">${l.map(x => carteProduit(x, p)).join('') || `<p class="trb-muet">${E(p.vide || 'Aucun produit à afficher.')}</p>`}</div></div>`; },
    cssSupp: (n, sel) => { const c = (n.props || {}).colonnes || {}; return `${sel} .trb-grille{grid-template-columns:repeat(${nombre(c.d, 1, 6, 4)},minmax(0,1fr))}${MEDIA.t}{${sel} .trb-grille{grid-template-columns:repeat(${nombre(c.t, 1, 6, 3)},minmax(0,1fr))}}${MEDIA.m}{${sel} .trb-grille{grid-template-columns:repeat(${nombre(c.m, 1, 3, 2)},minmax(0,1fr))}}`; }});
  def('liste_produits', {libelle: 'Liste de menu', groupe: 'Menu et produits', icone: 'fa-list', dynamique: true, champs: CHAMPS_PRODUITS.concat([{cle: 'grouper', libelle: 'Grouper par catégorie', type: 'bascule'}, {cle: 'pointilles', libelle: 'Pointillés jusqu’au prix', type: 'bascule'}, {cle: 'photos', libelle: 'Petites photos', type: 'bascule'}]),
    defauts: () => ({titre: 'Le menu', source: 'tous', limite: 0, grouper: true, pointilles: true, photos: false}),
    rendu: n => { const p = n.props || {}, l = selectionProduits(p);
      const ligne = x => `<li class="trb-menu-ligne" data-open-product-id="${E(x.id)}">${p.photos ? `<span class="trb-menu-photo">${photo(x)}</span>` : ''}<span class="trb-menu-txt"><span class="trb-menu-nom">${E(x.name)}</span>${x.desc ? `<span class="trb-menu-desc">${E(x.desc)}</span>` : ''}</span>${p.pointilles !== false ? '<span class="trb-menu-pts"></span>' : ''}<span class="trb-menu-prix">${E(prix(x.price))}</span></li>`;
      let corps;
      if (p.grouper !== false) corps = categories().map(c => { const g = l.filter(x => x.cat === c.cle); return g.length ? `<div class="trb-menu-groupe"><h3>${E(c.libelle)}</h3><ul>${g.map(ligne).join('')}</ul></div>` : ''; }).join('');
      else corps = `<ul>${l.map(ligne).join('')}</ul>`;
      return `<div class="trb-menu-liste">${p.titre ? `<div class="trb-entete-bloc"><h2>${remplacerVariables(E(p.titre))}</h2>${p.sousTitre ? `<p>${E(p.sousTitre)}</p>` : ''}</div>` : ''}${corps || '<p class="trb-muet">Aucun produit à afficher pour le moment.</p>'}</div>`; }});
  def('produit_vedette', {libelle: 'Produit mis en avant', groupe: 'Menu et produits', icone: 'fa-award', dynamique: true, champs: [
    {cle: 'source', libelle: 'Produit choisi', type: 'choix', options: [['meilleures_ventes', 'Meilleure vente réelle'], ['nouveautes', 'Dernière nouveauté'], ['categorie', 'Premier d’une catégorie'], ['tous', 'Premier du menu']]},
    {cle: 'categorie', libelle: 'Catégorie', type: 'texte', si: p => p.source === 'categorie'}, {cle: 'surTitre', libelle: 'Sur-titre', type: 'texte'},
    {cle: 'disposition', libelle: 'Disposition', type: 'choix', options: [['gauche', 'Image à gauche'], ['droite', 'Image à droite'], ['fond', 'Image en fond']]}, {cle: 'texteBouton', libelle: 'Texte du bouton', type: 'texte'}],
    defauts: () => ({source: 'meilleures_ventes', surTitre: 'Le plat du moment', disposition: 'gauche', texteBouton: 'Ajouter au panier'}),
    rendu: n => { const p = n.props || {};
      let x = selectionProduits(Object.assign({}, p, {limite: 1}))[0];
      if (!x && p.source === 'meilleures_ventes') x = produitsVisibles()[0];
      if (!x) return `<p class="trb-muet">Aucun produit à mettre en avant pour le moment.</p>`;
      return `<div class="trb-vedette trb-vedette-${E(choix(p.disposition, ['gauche', 'droite', 'fond'], 'gauche'))}"><div class="trb-vedette-img" data-open-product-id="${E(x.id)}">${photo(x)}</div>
        <div class="trb-vedette-txt">${p.surTitre ? `<span class="trb-surtitre">${E(p.surTitre)}</span>` : ''}<h2>${E(x.name)}</h2>${x.desc ? `<p>${E(x.desc)}</p>` : ''}<div class="trb-vedette-prix">${E(prix(x.price))}</div>
          <button type="button" class="trb-btn trb-btn-plein trb-btn-m" data-quick-add-product-id="${E(x.id)}"><i class="fa-solid fa-plus"></i> ${E(p.texteBouton || 'Ajouter')}</button></div></div>`; }});
  def('categories', {libelle: 'Catégories', groupe: 'Menu et produits', icone: 'fa-tags', dynamique: true, champs: [
    {cle: 'titre', libelle: 'Titre', type: 'texte'}, {cle: 'modele', libelle: 'Présentation', type: 'choix', options: [['pastilles', 'Pastilles'], ['cartes', 'Cartes avec image'], ['ronds', 'Ronds avec image'], ['liste', 'Liste']]},
    {cle: 'accueilSeulement', libelle: 'Seulement les catégories choisies pour l’accueil', type: 'bascule'}, {cle: 'action', libelle: 'Au clic', type: 'choix', options: [['filtrer', 'Filtrer les grilles de produits de la page'], ['menu', 'Ouvrir le menu complet sur la catégorie']]}],
    defauts: () => ({titre: '', modele: 'cartes', accueilSeulement: true, action: 'filtrer'}),
    rendu: n => { const p = n.props || {}, covers = typeof storefrontCategoryCoverPhoto === 'function' ? storefrontCategoryCoverPhoto : null;
      const cats = categories().filter(c => !p.accueilSeulement || c.accueil).filter(c => produitsVisibles().some(x => x.cat === c.cle));
      const img = c => { const u = covers ? covers(c.cle) : ((produitsVisibles().find(x => x.cat === c.cle) || {}).photo || ''); const s = typeof safeImageSrc === 'function' ? safeImageSrc(u) : urlImg(u); return s ? `<img src="${E(s)}" alt="" loading="lazy">` : `<i class="fa-solid fa-utensils"></i>`; };
      return `<div class="trb-cats trb-cats-${E(choix(p.modele, ['pastilles', 'cartes', 'ronds', 'liste'], 'cartes'))}">${p.titre ? `<h2>${E(p.titre)}</h2>` : ''}<div class="trb-cats-liste">${cats.map(c => `<button type="button" class="trb-cat" data-trb-cat="${E(c.cle)}" data-trb-cat-action="${E(p.action || 'filtrer')}">${p.modele === 'cartes' || p.modele === 'ronds' ? `<span class="trb-cat-img">${img(c)}</span>` : ''}<span class="trb-cat-nom">${E(c.libelle)}</span></button>`).join('') || '<span class="trb-muet">Aucune catégorie avec des produits.</span>'}</div></div>`; }});
  def('bouton_panier', {libelle: 'Bouton panier', groupe: 'Commande', icone: 'fa-bag-shopping', dynamique: true, champs: [{cle: 'texte', libelle: 'Texte', type: 'texte'}, {cle: 'afficherTotal', libelle: 'Afficher le total', type: 'bascule'}, {cle: 'style', libelle: 'Style', type: 'choix', options: [['plein', 'Plein'], ['contour', 'Contour']]}],
    defauts: () => ({texte: 'Mon panier', afficherTotal: true, style: 'plein'}),
    rendu: n => { const p = n.props || {}; return `<button type="button" class="trb-btn trb-btn-${E(p.style || 'plein')} trb-btn-m" data-tr-action="panier"><i class="fa-solid fa-bag-shopping"></i> ${E(p.texte || 'Panier')} <span class="trb-panier-nb" data-trb-panier-nb>0</span>${p.afficherTotal ? ' · <span data-trb-panier-total>0</span>' : ''}</button>`; }});
  def('resume_panier', {libelle: 'Résumé du panier', groupe: 'Commande', icone: 'fa-receipt', dynamique: true, champs: [{cle: 'titre', libelle: 'Titre', type: 'texte'}, {cle: 'vide', libelle: 'Texte si vide', type: 'texte'}],
    defauts: () => ({titre: 'Votre commande', vide: 'Votre panier est vide : ajoutez vos plats préférés.'}),
    rendu: n => { const p = n.props || {}; return `<div class="trb-resume" data-trb-resume>${p.titre ? `<h3>${E(p.titre)}</h3>` : ''}<div data-trb-resume-corps data-vide="${E(p.vide || '')}"></div><div class="trb-resume-actions"><button type="button" class="trb-btn trb-btn-contour trb-btn-p" data-tr-action="panier">Voir le panier</button><button type="button" class="trb-btn trb-btn-plein trb-btn-p" data-tr-action="commander">Commander</button></div></div>`; }});
  def('bouton_commander', {libelle: 'Bouton commander', groupe: 'Commande', icone: 'fa-cart-arrow-down', champs: W.bouton.champs, defauts: () => ({texte: 'Commander maintenant', action: 'commander', style: 'plein', taille: 'g', icone: 'fa-solid fa-cart-arrow-down', alignement: 'center'}), rendu: n => W.bouton.rendu(n)});

  // --- Code personnalisé
  def('code', {libelle: 'Bloc de code', groupe: 'Avancé', icone: 'fa-code', champs: [{cle: 'nom', libelle: 'Nom du bloc', type: 'texte'}, {cle: 'code', libelle: 'HTML / CSS / JS', type: 'code'}, {cle: 'hauteur', libelle: 'Hauteur du cadre isolé (px, si JS)', type: 'nombre', min: 40, max: 3000}],
    defauts: () => ({nom: 'Section personnalisée', html: '<div class="bloc">\n  <h2>Ma section</h2>\n  <p>Bonjour depuis {{restaurant.nom}}</p>\n</div>', css: '.bloc{padding:40px;text-align:center}', js: '', hauteur: 300}),
    rendu: (n, ctx) => rendreCode(n, ctx)});

  // --- Sections natives TerangaResto (fonctionnement d'origine conservé)
  const NATIFS = {natif_entete: ['#tgHeader', 'En-tête TerangaResto (panier, menu mobile)', 'fa-window-maximize'], natif_hero: ['#tgAccueil', 'Bannière TerangaResto', 'fa-panorama'],
    natif_categories: ['#tgCategoriesSection', 'Catégories TerangaResto', 'fa-tags'], natif_menu: ['#tgMenu', 'Menu complet (recherche, filtres)', 'fa-book-open'],
    natif_galerie: ['#tgGallerySection', 'Galerie du restaurant', 'fa-images'], natif_meilleures_ventes: ['#tgBestSellersSection', 'Meilleures ventes', 'fa-fire'],
    natif_avis: ['#tgReviewsSection', 'Avis clients (témoignages réels)', 'fa-comment-dots'], natif_infos: ['#tgHoraires', 'Horaires, contact et carte', 'fa-circle-info']};
  Object.entries(NATIFS).forEach(([t, [sel, lib, ic]]) => def(t, {libelle: lib, groupe: 'Sections TerangaResto', icone: ic, natif: sel, champs: [],
    rendu: n => `<div class="trb-natif" data-trb-natif="${E(sel)}"></div>`}));

  /* ------------------------------------------------------------------ fragments partagés */
  function iconeSure(c) { const s = String(c || '').trim(); return /^(fa-(solid|regular|brands)\s+)?fa-[a-z0-9-]{1,40}$/.test(s) ? (s.startsWith('fa-solid') || s.startsWith('fa-regular') || s.startsWith('fa-brands') ? s : 'fa-solid ' + s) : null; }
  function boutonHtml(p, base) {
    const a = choix(p.action, ACTIONS_BOUTON.map(x => x[0]), 'lien'), r = R();
    const cls = `${base} trb-btn-${choix(p.style, ['plein', 'contour', 'texte', 'doux'], 'plein')} trb-btn-${choix(p.taille, ['p', 'm', 'g'], 'm')}${p.pleineLargeur ? ' trb-btn-large' : ''}`;
    const ic = iconeSure(p.icone), txt = `${ic ? `<i class="${E(ic)}"></i> ` : ''}<span data-trb-edit="texte">${remplacerVariables(E(p.texte || ''))}</span>`;
    if (a === 'lien' || a === 'ancre') { const h = urlLien(p.cible) || '#'; return `<a class="${cls}" href="${E(h)}"${/^https?:/.test(h) ? ' target="_blank" rel="noopener noreferrer"' : ''}>${txt}</a>`; }
    if (a === 'appeler' && r.phone) return `<a class="${cls}" href="tel:${E(String(r.phone).replace(/[^\d+]/g, ''))}">${txt}</a>`;
    if (a === 'whatsapp') { const w = r.social && r.social.whatsapp && r.social.whatsapp.value; if (w) return `<a class="${cls}" href="https://wa.me/${E(String(w).replace(/\D/g, ''))}" target="_blank" rel="noopener noreferrer">${txt}</a>`; }
    return `<button type="button" class="${cls}" data-tr-action="${E(a)}">${txt}</button>`;
  }
  function logoHtml(p) {
    const r = R(), t = nombre(p.taille, 20, 200, 44);
    const src = p.source === 'image' ? urlImg(p.src) : (r.logoDataUrl && (typeof safeImageSrc === 'function' ? safeImageSrc(r.logoDataUrl) : urlImg(r.logoDataUrl)));
    return `<a class="trb-logo" href="#accueil">${src ? `<img src="${E(src)}" alt="${E(nomResto())}" style="height:${t}px">` : `<span class="trb-logo-ic" style="width:${t}px;height:${t}px"><i class="fa-solid fa-utensils"></i></span>`}${p.afficherNom !== false ? `<span class="trb-logo-nom">${E(nomResto())}</span>` : ''}</a>`;
  }
  function navHtml(p) {
    const l = (Array.isArray(p.liens) ? p.liens : []).slice(0, 12).filter(x => x && x.texte);
    return `<ul class="trb-nav trb-nav-${p.orientation === 'v' ? 'v' : 'h'}">${l.map(x => `<li><a href="${E(urlLien(x.cible) || '#')}">${E(x.texte)}</a></li>`).join('')}</ul>`;
  }

  /* ------------------------------------------------------------------ blocs de code */
  const donneesPubliques = () => ({restaurant: {nom: nomResto(), type: R().type || '', ville: R().city || '', telephone: R().phone || '', adresse: R().address || ''},
    produits: produitsVisibles().slice(0, 200).map(p => ({id: p.id, nom: p.name, description: p.desc || '', prix: p.price, categorie: p.cat, disponible: p.available !== false, photo: urlImg(p.photo || '') || ''})),
    categories: categories().map(c => ({cle: c.cle, libelle: c.libelle}))});
  function rendreCode(n, ctx) {
    const p = n.props || {};
    const html = remplacerVariables(p.html || '');
    if (String(p.js || '').trim()) {
      // JavaScript : uniquement dans un cadre isolé (pas de même origine, aucun accès réseau, aucun accès à la page).
      const donnees = JSON.stringify(donneesPubliques()).replace(/</g, '\\u003c');
      const css = String(p.css || '').replace(/<\/style/gi, '');
      const js = String(p.js || '').replace(/<\/script/gi, '<\\/script');
      const doc = `<!DOCTYPE html><html><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src https: data:; media-src https:; style-src 'unsafe-inline' https://fonts.googleapis.com https://cdnjs.cloudflare.com; font-src https://fonts.gstatic.com https://cdnjs.cloudflare.com; script-src 'unsafe-inline'"><meta name="viewport" content="width=device-width,initial-scale=1"><style>html,body{margin:0;font-family:system-ui,sans-serif}${css}</style></head><body>${assainir(html).html}<script>window.TR_DONNEES=${donnees};<\/script><script>${js}<\/script><script>(function(){function h(){parent.postMessage({trbCode:${JSON.stringify(n.id)},h:document.documentElement.scrollHeight},'*')}addEventListener('load',h);new ResizeObserver(h).observe(document.body);setTimeout(h,300)})();<\/script></body></html>`;
      return `<iframe class="trb-code-cadre" data-trb-code="${E(n.id)}" sandbox="allow-scripts" title="${E(p.nom || 'Bloc de code')}" style="height:${nombre(p.hauteur, 40, 3000, 300)}px" srcdoc="${E(doc)}"></iframe>`;
    }
    const a = assainir(html, {prefixeId: 'c' + String(n.id).slice(0, 8) + '-'});
    if (ctx && ctx.signalerCode) ctx.signalerCode(n.id, a.retirees);
    return `<div class="trb-code">${a.html}</div>`;
  }

  /* ------------------------------------------------------------------ animations */
  const ANIM_ENTREE = {aucune: 'Aucune', fondu: 'Apparition progressive', glisser_haut: 'Glissement vers le haut', glisser_bas: 'Glissement vers le bas', glisser_gauche: 'Glissement depuis la droite', glisser_droite: 'Glissement depuis la gauche',
    zoom_avant: 'Zoom avant', zoom_arriere: 'Zoom arrière', rotation: 'Rotation', rebond: 'Rebond', basculer: 'Bascule 3D', flou: 'Netteté progressive', deplacement: 'Déplacement (distance libre)'};
  const ANIM_SURVOL = {aucune: 'Aucun', soulever: 'Soulever', agrandir: 'Agrandir', reduire: 'Réduire', lueur: 'Lueur', incliner: 'Incliner', tourner: 'Tourner', ombre: 'Ombre portée'};
  const ANIM_CONTINUE = {aucune: 'Aucune', flotter: 'Flotter', pulsation: 'Pulsation', rotation_lente: 'Rotation continue', secousse: 'Secousse', balancement: 'Balancement', clignotement: 'Clignotement doux'};
  const EASINGS = {'ease': 'Naturel', 'ease-out': 'Décélération', 'ease-in': 'Accélération', 'ease-in-out': 'Douce', 'linear': 'Linéaire', 'cubic-bezier(.34,1.56,.64,1)': 'Élastique'};
  const KEYFRAMES = `@keyframes trb-fondu{from{opacity:0}to{opacity:1}}
@keyframes trb-glisser_haut{from{opacity:0;transform:translateY(var(--trb-dist,40px))}to{opacity:1;transform:none}}
@keyframes trb-glisser_bas{from{opacity:0;transform:translateY(calc(var(--trb-dist,40px)*-1))}to{opacity:1;transform:none}}
@keyframes trb-glisser_gauche{from{opacity:0;transform:translateX(var(--trb-dist,40px))}to{opacity:1;transform:none}}
@keyframes trb-glisser_droite{from{opacity:0;transform:translateX(calc(var(--trb-dist,40px)*-1))}to{opacity:1;transform:none}}
@keyframes trb-zoom_avant{from{opacity:0;transform:scale(.82)}to{opacity:1;transform:none}}
@keyframes trb-zoom_arriere{from{opacity:0;transform:scale(1.18)}to{opacity:1;transform:none}}
@keyframes trb-rotation{from{opacity:0;transform:rotate(-12deg) scale(.9)}to{opacity:1;transform:none}}
@keyframes trb-rebond{0%{opacity:0;transform:translateY(var(--trb-dist,40px))}60%{opacity:1;transform:translateY(-8px)}80%{transform:translateY(3px)}100%{transform:none}}
@keyframes trb-basculer{from{opacity:0;transform:perspective(600px) rotateX(35deg)}to{opacity:1;transform:none}}
@keyframes trb-flou{from{opacity:0;filter:blur(12px)}to{opacity:1;filter:none}}
@keyframes trb-deplacement{from{transform:translate(var(--trb-dx,0),var(--trb-dy,0))}to{transform:none}}
@keyframes trb-flotter{0%,100%{transform:translateY(0)}50%{transform:translateY(-10px)}}
@keyframes trb-pulsation{0%,100%{transform:scale(1)}50%{transform:scale(1.06)}}
@keyframes trb-rotation_lente{to{transform:rotate(360deg)}}
@keyframes trb-secousse{0%,100%{transform:translateX(0)}20%,60%{transform:translateX(-5px)}40%,80%{transform:translateX(5px)}}
@keyframes trb-balancement{0%,100%{transform:rotate(-3deg)}50%{transform:rotate(3deg)}}
@keyframes trb-clignotement{0%,100%{opacity:1}50%{opacity:.55}}`;
  function cssAnimations(n, sel, compte) {
    const a = n.anim || {}, out = [];
    const app = a.appareils || {};
    const e = a.entree || {}, s = a.survol || {}, c = a.continue || {};
    const nomPerso = v => /^perso:[A-Za-z][A-Za-z0-9_-]{0,40}$/.test(v || '') ? 'trbp-' + v.slice(6) : null;
    if (e.type && e.type !== 'aucune') {
      const nom = nomPerso(e.type) || (ANIM_ENTREE[e.type] ? 'trb-' + e.type : null);
      if (nom) {
        const rep = e.repetition === 'infini' ? (compte.infinies++ < 12 ? 'infinite' : '1') : nombre(e.repetition, 1, 10, 1);
        out.push(`${sel}.trb-a-go{animation:${nom} ${nombre(e.duree, 100, 6000, 800)}ms ${EASINGS[e.easing] ? e.easing : 'ease-out'} ${nombre(e.delai, 0, 5000, 0)}ms ${rep} both;--trb-dist:${nombre(e.distance, 0, 400, 40)}px;--trb-dx:${nombre(e.dx, -800, 800, 0)}px;--trb-dy:${nombre(e.dy, -800, 800, 0)}px}`);
        out.push(`${sel}.trb-a-attente{opacity:0}`);
      }
    }
    if (s.type && s.type !== 'aucune' && ANIM_SURVOL[s.type]) {
      const t = {soulever: 'transform:translateY(-6px)', agrandir: 'transform:scale(1.05)', reduire: 'transform:scale(.96)', lueur: 'box-shadow:0 0 0 4px rgba(255,255,255,.4),0 0 24px var(--primary)',
        incliner: 'transform:perspective(500px) rotateY(6deg)', tourner: 'transform:rotate(3deg)', ombre: 'box-shadow:0 18px 40px rgba(0,0,0,.22)'}[s.type];
      out.push(`${sel}{transition:transform ${nombre(s.duree, 50, 2000, 300)}ms ease,box-shadow ${nombre(s.duree, 50, 2000, 300)}ms ease}${sel}:hover{${t}}`);
    }
    if (c.type && c.type !== 'aucune') {
      const nom = nomPerso(c.type) || (ANIM_CONTINUE[c.type] ? 'trb-' + ({rotation_lente: 'rotation_lente', clignotement: 'clignotement'}[c.type] || c.type) : null);
      if (nom && compte.infinies++ < 12) out.push(`${sel} > *:first-child{animation:${nom} ${nombre(c.duree, 300, 20000, 3000)}ms ease-in-out infinite}`);
    }
    if (!out.length) return '';
    let css = out.join('\n');
    // Désactivation par appareil.
    if (app.m === false) css += `${MEDIA.m}{${sel},${sel} > *:first-child{animation:none!important;opacity:1!important;transform:none!important}}`;
    if (app.t === false) css += `@media (min-width:641px) and (max-width:1024px){${sel},${sel} > *:first-child{animation:none!important;opacity:1!important;transform:none!important}}`;
    if (app.d === false) css += `@media (min-width:1025px){${sel},${sel} > *:first-child{animation:none!important;opacity:1!important;transform:none!important}}`;
    return css;
  }

  /* ------------------------------------------------------------------ styles par écran */
  const OMBRES = {aucune: 'none', s: '0 2px 8px rgba(0,0,0,.08)', m: '0 8px 24px rgba(0,0,0,.12)', l: '0 18px 44px rgba(0,0,0,.18)', xl: '0 30px 70px rgba(0,0,0,.25)'};
  function declarations(s) {
    if (!s || typeof s !== 'object') return '';
    const d = [], L = (k, prop) => { const v = longueur(s[k]); if (v) d.push(`${prop}:${v}`); };
    ['mt', 'mr', 'mb', 'ml'].forEach((k, i) => L(k, 'margin-' + ['top', 'right', 'bottom', 'left'][i]));
    ['pt', 'pr', 'pb', 'pl'].forEach((k, i) => L(k, 'padding-' + ['top', 'right', 'bottom', 'left'][i]));
    L('largeur', 'width'); L('largeurMax', 'max-width'); L('hauteurMin', 'min-height'); L('hauteur', 'height');
    const c = couleur(s.fond); if (c) d.push(`background-color:${c}`);
    const g = typeof s.degrade === 'string' && RE_DEGRADE.test(s.degrade.trim()) ? s.degrade.trim() : null;
    const im = urlImg(s.fondImage);
    if (im || g) d.push(`background-image:${[g, im ? `url('${im}')` : null].filter(Boolean).join(',')}`);
    if (im) { d.push(`background-size:${choix(s.fondTaille, ['cover', 'contain', 'auto'], 'cover')}`); d.push(`background-position:${nombre(s.fondX, 0, 100, 50)}% ${nombre(s.fondY, 0, 100, 50)}%`); d.push(`background-repeat:${s.fondRepeter ? 'repeat' : 'no-repeat'}`); if (s.fondFixe) d.push('background-attachment:fixed'); }
    const tc = couleur(s.couleur); if (tc) d.push(`color:${tc}`);
    const pf = police(s.police); if (pf) d.push(`font-family:${famille(pf)}`);
    L('taillePolice', 'font-size'); if (s.graisse && /^[1-9]00$/.test(String(s.graisse))) d.push(`font-weight:${s.graisse}`);
    if (s.interligne && isFinite(Number(s.interligne))) d.push(`line-height:${nombre(s.interligne, 0.8, 3, 1.5)}`);
    L('espacementLettres', 'letter-spacing');
    if (s.alignement) d.push(`text-align:${choix(s.alignement, ['left', 'center', 'right', 'justify'], 'left')}`);
    if (s.casse) d.push(`text-transform:${choix(s.casse, ['none', 'uppercase', 'lowercase', 'capitalize'], 'none')}`);
    if (s.bordureLargeur != null && longueur(s.bordureLargeur)) d.push(`border:${longueur(s.bordureLargeur)} ${choix(s.bordureStyle, ['solid', 'dashed', 'dotted', 'double'], 'solid')} ${couleur(s.bordureCouleur) || 'currentColor'}`);
    L('rayon', 'border-radius');
    if (s.ombre && OMBRES[s.ombre]) d.push(`box-shadow:${OMBRES[s.ombre]}`);
    if (s.opacite != null && s.opacite !== '') d.push(`opacity:${nombre(s.opacite, 0, 1, 1)}`);
    if (s.flou) d.push(`backdrop-filter:blur(${nombre(s.flou, 0, 40, 0)}px)`);
    if (s.debordement) d.push(`overflow:${choix(s.debordement, ['visible', 'hidden'], 'visible')}`);
    return d.join(';');
  }
  function cssVoile(n, sel, dev) {
    const s = ((n.styles || {})[dev]) || {}; const c = couleur(s.voile);
    if (!c) return '';
    return `${sel}>.trb-voile{background:${c};opacity:${nombre(s.voileOpacite, 0, 1, 0.4)}}`;
  }

  /* ------------------------------------------------------------------ rendu d'un arbre */
  // Les règles des pages construites sont préfixées par #trbPage : elles l'emportent sur les styles
  // génériques de la vitrine d'origine (#view-storefront section, h2…), sans !important.
  function prefixer(css, p) {
    let out = '', i = 0;
    while (i < css.length) {
      const o = css.indexOf('{', i); if (o < 0) { out += css.slice(i); break; }
      const tete = css.slice(i, o).trim();
      let prof = 1, j = o + 1; while (j < css.length && prof) { if (css[j] === '{') prof++; else if (css[j] === '}') prof--; j++; }
      const corps = css.slice(o + 1, j - 1);
      if (/^@media|^@supports/i.test(tete)) out += `${tete}{${prefixer(corps, p)}}`;
      else if (/^@/.test(tete)) out += `${tete}{${corps}}`;
      else out += tete.split(',').map(x => { x = x.trim(); return x.startsWith('#trbPage') ? x : `${p} ${x}`; }).join(',') + `{${corps}}`;
      out += '\n'; i = j;
    }
    return out;
  }
  let cssBasePrefixe = null;
  function cssNoeud(n, compte) {
    const sel = `#trbPage [data-trb="${n.id}"]`, st = n.styles || {}, w = W[n.type] || {};
    let css = '';
    const dd = declarations(st.d); if (dd) css += `${sel}{${dd}}`;
    css += cssVoile(n, sel, 'd');
    const dt = declarations(st.t); if (dt || cssVoile(n, sel, 't')) css += `${MEDIA.t}{${dt ? `${sel}{${dt}}` : ''}${cssVoile(n, sel, 't')}}`;
    const dm = declarations(st.m); if (dm || cssVoile(n, sel, 'm')) css += `${MEDIA.m}{${dm ? `${sel}{${dm}}` : ''}${cssVoile(n, sel, 'm')}}`;
    const mq = n.masque || {};
    if (mq.d) css += `@media (min-width:1025px){${sel}{display:none!important}}`;
    if (mq.t) css += `@media (min-width:641px) and (max-width:1024px){${sel}{display:none!important}}`;
    if (mq.m) css += `${MEDIA.m}{${sel}{display:none!important}}`;
    if (w.cssSupp) css += w.cssSupp(n, sel);
    css += cssAnimations(n, sel, compte);
    if (n.css && typeof trThemeConfinerCss === 'function') css += trThemeConfinerCss(n.css, sel);
    if (n.type === 'code' && n.props && n.props.css && !String(n.props.js || '').trim() && typeof trThemeConfinerCss === 'function') css += trThemeConfinerCss(n.props.css, sel);
    return css;
  }
  function rendreNoeud(n, ctx, compte) {
    if (!n || !W[n.type]) return '';
    const w = W[n.type];
    ctx.css.push(cssNoeud(n, compte));
    const enfants = () => (Array.isArray(n.children) ? n.children : []).map(c => rendreNoeud(c, ctx, compte)).join('') || (ctx.editeur && w.enfants ? `<div class="trb-vide-zone" data-trb-vide="${E(n.id)}">Glissez un élément ici</div>` : '');
    let inner;
    try { inner = w.rendu(n, Object.assign({}, ctx, {enfants})); } catch (e) { inner = `<div class="trb-erreur">Élément « ${E(w.libelle)} » : ${E(e.message)}</div>`; }
    const a = n.anim && n.anim.entree && n.anim.entree.type && n.anim.entree.type !== 'aucune';
    const cls = ['trb-n', 'trb-t-' + n.type, a ? 'trb-a' : '', /^[A-Za-z0-9_ -]{1,80}$/.test(n.classe || '') ? n.classe : ''].filter(Boolean).join(' ');
    const tag = w.balise || 'div';
    return `<${tag} class="${E(cls)}" data-trb="${E(n.id)}" data-trb-type="${E(n.type)}"${w.attrs ? w.attrs(n) : ''}${a ? ` data-trb-declencheur="${n.anim.entree.declencheur === 'chargement' ? 'chargement' : 'vue'}"` : ''}${n.verrou ? ' data-trb-verrou="1"' : ''}>${inner}</${tag}>`;
  }

  const etatLocal = {};
  let observateur = null;
  function activerAnimations(racine) {
    const reduit = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const els = [...racine.querySelectorAll('.trb-a')];
    if (reduit) { els.forEach(el => el.classList.remove('trb-a-attente')); return; }
    if (observateur) observateur.disconnect();
    observateur = 'IntersectionObserver' in window ? new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.remove('trb-a-attente'); e.target.classList.add('trb-a-go'); observateur.unobserve(e.target); } }), {threshold: 0.15}) : null;
    els.forEach(el => {
      if (el.dataset.trbDeclencheur === 'chargement' || !observateur) { el.classList.add('trb-a-go'); return; }
      el.classList.add('trb-a-attente'); observateur.observe(el);
    });
  }
  function majPanier(racine) {
    const nb = typeof cartCount === 'function' ? cartCount() : 0, tot = typeof cartSubtotal === 'function' ? cartSubtotal() : 0;
    racine.querySelectorAll('[data-trb-panier-nb]').forEach(e => { e.textContent = nb; });
    racine.querySelectorAll('[data-trb-panier-total]').forEach(e => { e.textContent = prix(tot); });
    racine.querySelectorAll('[data-trb-resume-corps]').forEach(e => {
      const lignes = (typeof state !== 'undefined' && Array.isArray(state.cart)) ? state.cart : [];
      e.innerHTML = lignes.length ? `<ul>${lignes.map(l => `<li><span>${E(l.qty || 1)} × ${E(l.name || '')}</span><span>${E(prix(typeof cartLineTotal === 'function' ? cartLineTotal(l) : 0))}</span></li>`).join('')}</ul><div class="trb-resume-total"><span>Total</span><strong>${E(prix(tot))}</strong></div>` : `<p class="trb-muet">${E(e.dataset.vide || '')}</p>`;
    });
  }

  /* Rendu complet : def = définition (schéma 2), cible = élément conteneur.
     options.editeur : ajoute les zones vides ; options.surCode(id, retirees) : signale les balises retirées. */
  function rendre(defn, cible, options) {
    const o = options || {}, page = (defn && defn.page) || {sections: []};
    const ctx = {css: [], editeur: !!o.editeur, etat: (id, k) => (etatLocal[id] || {})[k], signalerCode: o.surCode || null};
    const compte = {infinies: 0};
    const html = (Array.isArray(page.sections) ? page.sections : []).map(s => rendreNoeud(s, ctx, compte)).join('');
    restaurerNatifs(cible);   // remet les sections natives à leur place avant de reconstruire (jamais détruites)
    cible.innerHTML = html || (o.editeur ? `<div class="trb-page-vide"><i class="fa-solid fa-wand-magic-sparkles"></i><p>Page vide : ajoutez une section avec le bouton « + » ou glissez un élément depuis le panneau.</p></div>` : '');
    let st = document.getElementById('trbStyle');
    if (!st) { st = document.createElement('style'); st.id = 'trbStyle'; document.head.appendChild(st); }
    const persos = defn && defn.animations && typeof defn.animations.css === 'string' && typeof trThemeCssInterdit === 'function' && !trThemeCssInterdit(defn.animations.css)
      ? defn.animations.css.replace(/@keyframes\s+([A-Za-z][A-Za-z0-9_-]{0,40})/g, '@keyframes trbp-$1') : '';
    if (!cssBasePrefixe) cssBasePrefixe = prefixer(CSS_BASE, '#trbPage');
    st.textContent = cssBasePrefixe + '\n' + KEYFRAMES + '\n' + persos + '\n' + ctx.css.join('\n') + '\n@media (prefers-reduced-motion:reduce){.trb-n,.trb-n *{animation:none!important;transition:none!important}.trb-a-attente{opacity:1!important}}';
    // Sections natives : déplacement des vrais nœuds de la vitrine (avec leur fonctionnement).
    cible.querySelectorAll('[data-trb-natif]').forEach(slot => {
      const el = document.querySelector(slot.dataset.trbNatif);
      if (!el) { slot.innerHTML = o.editeur ? `<div class="trb-vide-zone">Section non disponible sur cette page</div>` : ''; return; }
      if (!el.__trbOrigine) { el.__trbOrigine = document.createComment('trb-origine'); el.parentNode.insertBefore(el.__trbOrigine, el); }
      slot.appendChild(el);
      if (el.id === 'tgHeader') { const mm = document.getElementById('tgMobileMenu'), ov = document.getElementById('tgOverlay'); [mm, ov].forEach(x => { if (x && !x.__trbOrigine) { x.__trbOrigine = document.createComment('trb-origine'); x.parentNode.insertBefore(x.__trbOrigine, x); } if (x) slot.appendChild(x); }); }
    });
    activerAnimations(cible);
    majPanier(cible);
    if (!cible.__trbEcoute) {
      cible.__trbEcoute = true;
      cible.addEventListener('click', ev => clicPage(ev, cible));
      cible.addEventListener('input', ev => { const r = ev.target.closest && ev.target.closest('[data-trb-recherche]'); if (r) { (etatLocal[r.dataset.trbRecherche] = etatLocal[r.dataset.trbRecherche] || {}).q = r.value; clearTimeout(cible.__trbT); cible.__trbT = setTimeout(() => { const pos = r.selectionStart; rendreUn(cible, r.dataset.trbRecherche); const nr = cible.querySelector(`[data-trb-recherche="${r.dataset.trbRecherche}"]`); if (nr) { nr.focus(); try { nr.setSelectionRange(pos, pos); } catch (e) {} } }, 200); } });
      setInterval(() => majPanier(cible), 800);
    }
    cible.__trbDef = defn;
    return {css: ctx.css.length};
  }
  function rendreUn(cible, id) {
    const n = trouver(cible.__trbDef, id); if (!n) return;
    const el = cible.querySelector(`[data-trb="${id}"]`); if (!el) return;
    const ctx = {css: [], editeur: false, etat: (i, k) => (etatLocal[i] || {})[k]};
    const tmp = document.createElement('div'); tmp.innerHTML = rendreNoeud(n, ctx, {infinies: 99});
    el.replaceWith(tmp.firstElementChild);
  }
  function clicPage(ev, cible) {
    const t = ev.target instanceof Element ? ev.target : null; if (!t) return;
    if (cible.classList.contains('trb-mode-edition')) return;
    const f = t.closest('[data-trb-filtre]');
    if (f) { (etatLocal[f.dataset.trbFiltre] = etatLocal[f.dataset.trbFiltre] || {}).cat = f.dataset.cat; rendreUn(cible, f.dataset.trbFiltre); return; }
    const cat = t.closest('[data-trb-cat]');
    if (cat) {
      const grilles = [...cible.querySelectorAll('[data-trb-type="grille_produits"]')];
      if (cat.dataset.trbCatAction === 'filtrer' && grilles.length) { grilles.forEach(g => { (etatLocal[g.dataset.trb] = etatLocal[g.dataset.trb] || {}).cat = cat.dataset.trbCat; rendreUn(cible, g.dataset.trb); }); const g = cible.querySelector('[data-trb-type="grille_produits"]'); if (g) g.scrollIntoView({behavior: 'smooth', block: 'start'}); }
      else if (typeof setActiveCategory === 'function' && document.getElementById('tgMenu') && cible.contains(document.getElementById('tgMenu'))) setActiveCategory(cat.dataset.trbCat);
      return;
    }
    const b = t.closest('[data-trb-burger]');
    if (b) { const m = b.closest('.trb-entete').querySelector('.trb-menu-mobile'); const ouvert = m.hidden; m.hidden = !ouvert; b.setAttribute('aria-expanded', String(ouvert)); return; }
    const lienMenu = t.closest('.trb-menu-mobile a'); if (lienMenu) { lienMenu.closest('.trb-menu-mobile').hidden = true; }
    const a = t.closest('[data-tr-action]');
    if (a) {
      ev.preventDefault();
      const act = a.dataset.trAction;
      if (act === 'panier' && typeof openCart === 'function') openCart();
      else if (act === 'commander') { if (typeof cartCount === 'function' && cartCount() > 0 && typeof openCheckout === 'function') openCheckout(); else allerAuMenu(cible); }
      else if (act === 'menu') allerAuMenu(cible);
    }
  }
  function allerAuMenu(cible) {
    const cibleMenu = cible.querySelector('#menu, [data-trb-type="grille_produits"], [data-trb-type="liste_produits"], #tgMenu');
    if (cibleMenu) cibleMenu.scrollIntoView({behavior: 'smooth', block: 'start'});
  }
  function restaurerNatifs(racine) {
    (racine || document).querySelectorAll('[data-trb-natif] > *').forEach(el => { if (el.__trbOrigine && el.__trbOrigine.parentNode) el.__trbOrigine.parentNode.insertBefore(el, el.__trbOrigine); });
  }

  /* ------------------------------------------------------------------ outils d'arbre (Studio) */
  function parcourir(sections, fn, parent) { (sections || []).forEach((n, i) => { fn(n, parent, i); parcourir(n.children, fn, n); }); }
  function trouver(defn, id) { let r = null; parcourir(defn && defn.page && defn.page.sections, n => { if (n.id === id) r = n; }); return r; }
  function nouveauNoeud(type) {
    const w = W[type]; if (!w) return null;
    const n = {id: nouvelId(type.slice(0, 2)), type, props: w.defauts(), styles: {d: {}, t: {}, m: {}}};
    if (type === 'section') { n.styles.d = {pt: '64px', pb: '64px'}; n.children = []; }
    else if (w.enfants) n.children = [];
    return n;
  }
  function cloner(n) { const c = JSON.parse(JSON.stringify(n)); (function re(x) { x.id = nouvelId((x.type || 'n').slice(0, 2)); (x.children || []).forEach(re); })(c); return c; }
  function noeudsDepuisV1(defn) {
    // Conversion d'un thème v1 (ordre des sections classiques) en page construite équivalente.
    const map = {hero: 'natif_hero', galerie: 'natif_galerie', categories: 'natif_categories', menu: 'natif_menu', meilleures_ventes: 'natif_meilleures_ventes', infos: 'natif_infos', avis: 'natif_avis'};
    const ordre = (Array.isArray(defn && defn.sections) && defn.sections.length ? defn.sections : Object.keys(map).map(id => ({id})));
    const secs = [{id: nouvelId('se'), type: 'section', props: {nom: 'En-tête', largeur: 'pleine'}, styles: {d: {}, t: {}, m: {}}, children: [{id: nouvelId('na'), type: 'natif_entete', props: {}, styles: {d: {}, t: {}, m: {}}}]}];
    ordre.forEach(s => { if (!map[s.id]) return; secs.push({id: nouvelId('se'), type: 'section', props: {nom: (W[map[s.id]] || {}).libelle, largeur: 'pleine'}, styles: {d: {}, t: {}, m: {}}, masque: s.visible === false ? {d: true, t: true, m: true} : undefined, children: [{id: nouvelId('na'), type: map[s.id], props: {}, styles: {d: {}, t: {}, m: {}}}]}); });
    return secs;
  }

  /* ------------------------------------------------------------------ feuille de base des éléments */
  const CSS_BASE = `
#trbPage{display:block;font-family:inherit;color:var(--text-main,#1a1a1a)}
#trbPage *{box-sizing:border-box}
.trb-n{position:relative}
.trb-t-section{position:relative;display:flex;flex-direction:column;justify-content:center}
.trb-t-section[data-trb-video]{overflow:hidden}
.trb-t-section>.trb-voile{position:absolute;inset:0;pointer-events:none}
.trb-t-section:has(.trb-entete-transparent),.trb-t-section:has(.trb-entete-collant){z-index:60;overflow:visible}
.trb-t-section:has(.trb-entete-collant){position:sticky;top:0}
.trb-video-fond{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;z-index:0}
.trb-interieur{position:relative;z-index:1;width:100%;margin:0 auto;padding:0 20px;display:flex;flex-direction:column;gap:18px}
.trb-interieur.trb-pleine{padding:0}
.trb-colonnes{display:grid}
.trb-titre{margin:0;font-family:var(--trb-titre-police,inherit);line-height:1.15}
.trb-titre a{color:inherit;text-decoration:none}
h1.trb-titre{font-size:clamp(2.1rem,5vw,3.6rem)}h2.trb-titre{font-size:clamp(1.6rem,3.4vw,2.5rem)}h3.trb-titre{font-size:1.35rem}h4.trb-titre{font-size:1.1rem}
.trb-texte p{margin:0 0 .8em}.trb-texte p:last-child{margin:0}.trb-texte a{color:var(--primary)}
.trb-figure{margin:0}.trb-img{display:block;width:100%;height:auto;border-radius:inherit}.trb-figure figcaption{font-size:.85rem;opacity:.7;margin-top:6px}
.trb-vide-media{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:8px;min-height:140px;border:2px dashed rgba(0,0,0,.15);border-radius:12px;color:#888;font-size:.85rem;padding:16px;text-align:center}
.trb-vide-media i{font-size:1.8rem}
.trb-btn{display:inline-flex;align-items:center;justify-content:center;gap:8px;font-weight:700;border-radius:var(--trb-btn-rayon,999px);cursor:pointer;text-decoration:none;border:2px solid transparent;transition:transform .2s,background .2s,color .2s;font:inherit;font-weight:700;line-height:1.1}
.trb-btn:hover{transform:translateY(-2px)}
.trb-btn-p{padding:8px 16px;font-size:.88rem}.trb-btn-m{padding:12px 24px;font-size:.98rem}.trb-btn-g{padding:16px 34px;font-size:1.08rem}
.trb-btn-plein{background:var(--primary,#e63946);color:#fff}.trb-btn-plein:hover{background:var(--primary-hover,var(--primary))}
.trb-btn-contour{background:transparent;color:var(--primary,#e63946);border-color:currentColor}
.trb-btn-texte{background:transparent;color:var(--primary,#e63946);padding-left:0;padding-right:0}
.trb-btn-doux{background:var(--primary-soft,rgba(230,57,70,.1));color:var(--primary,#e63946)}
.trb-btn-large{width:100%}
.trb-icone{display:flex}.trb-icone a{color:inherit}.trb-icone-pastille{display:inline-flex;align-items:center;justify-content:center;border-radius:50%}
.trb-liste{list-style:none;padding:0;margin:0;display:grid;gap:10px}.trb-liste li{display:flex;gap:10px;align-items:baseline}
.trb-carte{background:var(--card-bg,#fff);border-radius:var(--radius-md,14px);overflow:hidden;box-shadow:var(--shadow-sm,0 2px 8px rgba(0,0,0,.06));display:flex;flex-direction:column;height:100%}
.trb-carte-media img{width:100%;aspect-ratio:4/3;object-fit:cover;display:block}
.trb-carte-gauche{flex-direction:row}.trb-carte-gauche .trb-carte-media{width:40%;flex-shrink:0}.trb-carte-gauche .trb-carte-media img{height:100%;aspect-ratio:auto}
.trb-carte-fond{position:relative;min-height:280px;justify-content:flex-end;color:#fff}.trb-carte-fond .trb-carte-media{position:absolute;inset:0;background-size:cover;background-position:center}.trb-carte-fond .trb-carte-media::after{content:'';position:absolute;inset:0;background:linear-gradient(transparent,rgba(0,0,0,.7))}
.trb-carte-fond .trb-carte-corps{position:relative}
.trb-carte-icone{padding:22px 22px 0;font-size:2rem;color:var(--primary)}
.trb-carte-corps{padding:18px 22px 22px;display:flex;flex-direction:column;gap:8px}.trb-carte-corps h3{margin:0;font-size:1.15rem}.trb-carte-corps p{margin:0;opacity:.85}
.trb-badge{display:inline-block;padding:5px 12px;font-size:.78rem;font-weight:800;letter-spacing:.02em}
.trb-annonce{background:var(--dark,#1a1a1a);color:#fff;text-align:center;padding:9px 16px;font-size:.9rem;overflow:hidden}.trb-annonce a{color:inherit;text-decoration:none}
.trb-defile{display:flex;gap:60px;white-space:nowrap;animation:trb-defile 22s linear infinite;width:max-content}@keyframes trb-defile{to{transform:translateX(-50%)}}
.trb-logo{display:inline-flex;align-items:center;gap:10px;color:inherit;text-decoration:none;font-weight:800;font-family:var(--trb-titre-police,inherit)}.trb-logo img{width:auto;display:block}
.trb-logo-ic{display:inline-flex;align-items:center;justify-content:center;border-radius:50%;background:var(--primary,#e63946);color:#fff}
.trb-nav{list-style:none;margin:0;padding:0;display:flex;gap:22px}.trb-nav-v{flex-direction:column;gap:12px}.trb-nav a{color:inherit;text-decoration:none;font-weight:600}.trb-nav a:hover{color:var(--primary)}
.trb-entete{background:var(--card-bg,#fff);border-bottom:1px solid var(--border,#eee);z-index:50}
.trb-entete-transparent{background:transparent;border-bottom-color:transparent;color:#fff;position:absolute;left:0;right:0;top:0}
.trb-t-entete:has(.trb-entete-transparent){height:0}
.trb-entete-in{display:flex;align-items:center;gap:20px;padding:14px 22px;max-width:1280px;margin:0 auto}
.trb-entete-nav{margin-left:auto}.trb-entete-centre .trb-entete-in{display:grid;grid-template-columns:1fr auto 1fr}.trb-entete-centre .trb-entete-nav{grid-row:1;grid-column:1;margin:0}.trb-entete-centre .trb-logo{grid-column:2;grid-row:1}.trb-entete-centre .trb-entete-actions{grid-column:3;justify-self:end}
.trb-entete-actions{display:flex;align-items:center;gap:10px}
.trb-entete-tel{color:inherit;text-decoration:none;font-weight:600;font-size:.9rem}
.trb-panier-icone{position:relative;background:none;border:0;color:inherit;font-size:1.25rem;cursor:pointer;padding:6px}
.trb-panier-icone .trb-panier-nb{position:absolute;top:-4px;right:-6px;background:var(--primary,#e63946);color:#fff;font-size:.68rem;font-weight:800;border-radius:999px;min-width:18px;height:18px;display:flex;align-items:center;justify-content:center;padding:0 4px}
.trb-burger{display:none;background:none;border:0;color:inherit;font-size:1.3rem;cursor:pointer}
.trb-menu-mobile{padding:14px 22px 20px;border-top:1px solid var(--border,#eee);display:flex;flex-direction:column;gap:14px;background:var(--card-bg,#fff);color:var(--text-main,#1a1a1a)}
.trb-menu-mobile[hidden]{display:none}
@media (max-width:900px){.trb-entete-nav,.trb-entete-tel,.trb-entete-btn{display:none!important}.trb-burger{display:inline-flex}.trb-entete-centre .trb-entete-in{display:flex}}
.trb-pied{background:var(--dark,#1a1a1a);color:rgba(255,255,255,.88);padding:54px 22px 26px}
.trb-pied-cols{display:grid;gap:32px;max-width:1200px;margin:0 auto}.trb-pied h3,.trb-pied h4{color:#fff;margin:0 0 12px;font-size:1rem}.trb-pied ul{list-style:none;padding:0;margin:0;display:grid;gap:8px}.trb-pied a{color:inherit;text-decoration:none}.trb-pied a:hover{color:var(--secondary,#fff)}
.trb-pied .trb-horaires table{font-size:.85rem}.trb-pied-mentions{max-width:1200px;margin:28px auto 0;font-size:.78rem;opacity:.7}
.trb-pied-copy{max-width:1200px;margin:22px auto 0;padding-top:18px;border-top:1px solid rgba(255,255,255,.15);font-size:.8rem;opacity:.75;text-align:center}
@media (max-width:760px){.trb-pied-cols{grid-template-columns:1fr!important}}
.trb-contact ul{list-style:none;margin:0;padding:0;display:grid;gap:10px}.trb-contact li{display:flex;gap:10px;align-items:center}.trb-contact a{color:inherit}.trb-contact h3,.trb-horaires h3,.trb-localisation h3,.trb-livraison h3{margin:0 0 12px}
.trb-horaires table{border-collapse:collapse;width:100%}.trb-horaires td{padding:6px 0;border-bottom:1px solid rgba(127,127,127,.18)}.trb-horaires td:last-child{text-align:right}.trb-aujourdhui{font-weight:800;color:var(--primary)}
.trb-localisation p{display:flex;gap:8px;align-items:center}
.trb-reseaux{display:flex;gap:12px;flex-wrap:wrap}.trb-reseau{color:inherit;display:inline-flex;align-items:center;justify-content:center;text-decoration:none}
.trb-reseau-rond,.trb-reseau-carre{width:2.2em;height:2.2em;background:rgba(127,127,127,.15)}.trb-reseau-rond{border-radius:50%}.trb-reseau-carre{border-radius:8px}.trb-reseau i{font-size:.9em}.trb-reseau:hover{color:var(--primary)}
.trb-livraison-modes{display:flex;gap:10px;flex-wrap:wrap}.trb-livraison-modes span{background:rgba(127,127,127,.12);padding:10px 14px;border-radius:999px;font-weight:600}
.trb-entete-bloc{margin-bottom:18px}.trb-entete-bloc h2{margin:0;font-size:clamp(1.5rem,3vw,2.2rem);font-family:var(--trb-titre-police,inherit)}.trb-entete-bloc p{margin:6px 0 0;opacity:.75}
.trb-grille{display:grid;gap:18px}
.trb-filtres{display:flex;gap:8px;flex-wrap:wrap;margin-bottom:14px}.trb-filtres button{border:1px solid var(--border,#ddd);background:var(--card-bg,#fff);color:inherit;border-radius:999px;padding:8px 14px;font:inherit;font-weight:600;cursor:pointer}.trb-filtres button.actif{background:var(--primary);color:#fff;border-color:var(--primary)}
.trb-recherche{width:100%;max-width:420px;padding:11px 14px;border:1px solid var(--border,#ddd);border-radius:999px;margin-bottom:14px;font:inherit}
.trb-p{background:var(--card-bg,#fff);border-radius:var(--radius-md,14px);overflow:hidden;display:flex;flex-direction:column;box-shadow:var(--shadow-sm,0 2px 8px rgba(0,0,0,.06));transition:transform .25s,box-shadow .25s}
.trb-p:hover{transform:translateY(-4px);box-shadow:var(--shadow-md,0 10px 26px rgba(0,0,0,.1))}
.trb-p-img{position:relative;aspect-ratio:4/3;background:var(--light-bg,#f3f3f3);cursor:pointer;overflow:hidden}.trb-p-img img{width:100%;height:100%;object-fit:cover;display:block;transition:transform .4s}.trb-p:hover .trb-p-img img{transform:scale(1.05)}
.trb-sans-photo{display:flex;align-items:center;justify-content:center;width:100%;height:100%;font-size:2rem;color:#bbb}
.trb-p-rupture,.trb-p-badge{position:absolute;top:10px;left:10px;background:var(--dark,#222);color:#fff;font-size:.72rem;font-weight:800;padding:4px 9px;border-radius:999px}.trb-p-badge{left:auto;right:10px;background:var(--primary)}
.trb-p-corps{padding:14px 16px 16px;display:flex;flex-direction:column;gap:6px;flex:1}.trb-p-nom{margin:0;font-size:1.02rem;cursor:pointer}.trb-p-desc{margin:0;font-size:.85rem;opacity:.72;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
.trb-p-pied{margin-top:auto;display:flex;align-items:center;justify-content:space-between;gap:8px}.trb-p-prix{font-weight:800;color:var(--primary)}
.trb-p-btn{border:0;background:var(--primary,#e63946);color:#fff;border-radius:999px;min-width:38px;height:38px;padding:0 12px;font-weight:700;cursor:pointer;font:inherit}
.trb-p-indispo{opacity:.6}
.trb-p-horizontal{flex-direction:row}.trb-p-horizontal .trb-p-img{width:38%;aspect-ratio:auto;min-height:130px;flex-shrink:0}
.trb-p-image .trb-p-img{aspect-ratio:3/4}.trb-p-image{position:relative}.trb-p-image .trb-p-corps{position:absolute;left:0;right:0;bottom:0;background:linear-gradient(transparent,rgba(0,0,0,.78));color:#fff}.trb-p-image .trb-p-prix{color:#fff}
.trb-p-minimal{box-shadow:none;border:1px solid var(--border,#eee)}
.trb-menu-liste ul{list-style:none;margin:0;padding:0;display:grid;gap:4px}.trb-menu-groupe{margin-bottom:26px}.trb-menu-groupe h3{margin:0 0 10px;font-family:var(--trb-titre-police,inherit);color:var(--primary)}
.trb-menu-ligne{display:flex;align-items:center;gap:12px;padding:10px 0;cursor:pointer;border-bottom:1px solid rgba(127,127,127,.12)}
.trb-menu-photo{width:56px;height:56px;border-radius:10px;overflow:hidden;flex-shrink:0}.trb-menu-photo img{width:100%;height:100%;object-fit:cover}
.trb-menu-txt{display:flex;flex-direction:column;min-width:0}.trb-menu-nom{font-weight:700}.trb-menu-desc{font-size:.84rem;opacity:.7}
.trb-menu-pts{flex:1;border-bottom:2px dotted rgba(127,127,127,.35);margin:0 4px;min-width:20px;align-self:center}.trb-menu-prix{font-weight:800;white-space:nowrap}
.trb-vedette{display:grid;grid-template-columns:1fr 1fr;gap:40px;align-items:center}.trb-vedette-droite .trb-vedette-img{order:2}
.trb-vedette-img{border-radius:var(--radius-lg,20px);overflow:hidden;cursor:pointer;aspect-ratio:4/3;background:var(--light-bg,#f3f3f3)}.trb-vedette-img img{width:100%;height:100%;object-fit:cover}
.trb-vedette-txt h2{margin:6px 0 10px;font-size:clamp(1.6rem,3vw,2.4rem)}.trb-vedette-prix{font-size:1.5rem;font-weight:800;color:var(--primary);margin:10px 0 18px}
.trb-surtitre{text-transform:uppercase;letter-spacing:.12em;font-size:.78rem;font-weight:800;color:var(--secondary,var(--primary))}
.trb-vedette-fond{grid-template-columns:1fr;position:relative;border-radius:inherit;overflow:hidden;color:#fff;min-height:320px;height:100%;align-items:end}.trb-vedette-fond .trb-vedette-img{position:absolute;inset:0;aspect-ratio:auto;border-radius:0}.trb-vedette-fond .trb-vedette-txt{position:relative;padding:60px 40px 36px;background:linear-gradient(transparent,rgba(0,0,0,.82) 55%)}
.trb-t-produit_vedette{display:flex;flex-direction:column}.trb-t-produit_vedette>.trb-vedette{flex:1}
@media (max-width:760px){.trb-vedette{grid-template-columns:1fr}.trb-vedette-droite .trb-vedette-img{order:0}}
.trb-cats h2{margin:0 0 14px}.trb-cats-liste{display:flex;gap:12px;flex-wrap:wrap}
.trb-cat{border:0;background:none;cursor:pointer;font:inherit;color:inherit;display:flex;flex-direction:column;align-items:center;gap:8px}
.trb-cats-pastilles .trb-cat{background:var(--card-bg,#fff);border:1px solid var(--border,#e5e5e5);border-radius:999px;padding:10px 18px;flex-direction:row;font-weight:700}.trb-cats-pastilles .trb-cat:hover{background:var(--primary);color:#fff}
.trb-cats-cartes .trb-cats-liste{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr))}.trb-cats-cartes .trb-cat{position:relative;border-radius:var(--radius-md,14px);overflow:hidden;aspect-ratio:1/1;color:#fff;justify-content:flex-end}
.trb-cats-cartes .trb-cat-img{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;background:var(--dark,#222);font-size:2rem}.trb-cats-cartes .trb-cat-img img{width:100%;height:100%;object-fit:cover}.trb-cats-cartes .trb-cat-img::after{content:'';position:absolute;inset:0;background:linear-gradient(transparent 40%,rgba(0,0,0,.75))}
.trb-cats-cartes .trb-cat-nom{position:relative;padding:12px;font-weight:800;z-index:1}
.trb-cats-ronds .trb-cat-img{width:84px;height:84px;border-radius:50%;overflow:hidden;display:flex;align-items:center;justify-content:center;background:var(--light-bg,#f3f3f3);border:3px solid var(--primary)}.trb-cats-ronds .trb-cat-img img{width:100%;height:100%;object-fit:cover}.trb-cats-ronds .trb-cat-nom{font-weight:700;font-size:.9rem}
.trb-cats-liste .trb-cat-nom{white-space:nowrap}.trb-cats-liste.trb-cats-liste{gap:10px}.trb-cats-liste .trb-cats-liste{flex-direction:column}
.trb-resume{background:var(--card-bg,#fff);border-radius:var(--radius-md,14px);padding:18px;box-shadow:var(--shadow-sm)}.trb-resume h3{margin:0 0 10px}.trb-resume ul{list-style:none;margin:0;padding:0;display:grid;gap:6px}.trb-resume li{display:flex;justify-content:space-between;gap:10px}
.trb-resume-total{display:flex;justify-content:space-between;margin-top:10px;padding-top:10px;border-top:1px solid rgba(127,127,127,.2)}.trb-resume-actions{display:flex;gap:8px;margin-top:14px;flex-wrap:wrap}
.trb-video{width:100%;border-radius:var(--radius-md,14px);overflow:hidden;background:#000}.trb-video iframe,.trb-video video{width:100%;height:100%;border:0;display:block}
.trb-code-cadre{width:100%;border:0;display:block}
.trb-natif>*{margin:0}
#trbPage .trb-natif>#tgHeader{position:relative!important;width:100%}
#trbPage .trb-natif>#tgAccueil{margin-top:0}
.trb-muet{opacity:.6;font-size:.9rem}
.trb-erreur{background:#fde8e6;color:#a1271b;padding:10px;border-radius:8px;font-size:.85rem}
.trb-vide-zone{border:2px dashed rgba(127,127,127,.35);border-radius:10px;padding:18px;text-align:center;color:#888;font-size:.85rem;min-height:56px;display:flex;align-items:center;justify-content:center}
.trb-page-vide{padding:120px 20px;text-align:center;color:#888}.trb-page-vide i{font-size:2.4rem;margin-bottom:10px}
`;

  window.TRB = {version: 2, widgets: W, appareils: APPAREILS, animations: {entree: ANIM_ENTREE, survol: ANIM_SURVOL, continue: ANIM_CONTINUE, easings: EASINGS},
    rendre, rendreUn, restaurerNatifs, assainir, texteRiche, trouver, parcourir, nouveauNoeud, cloner, nouvelId, noeudsDepuisV1, iconeSure,
    valeurs: {couleur, longueur, urlImg, urlLien}, donneesPubliques, keyframes: KEYFRAMES, cssBase: () => CSS_BASE};
})();
