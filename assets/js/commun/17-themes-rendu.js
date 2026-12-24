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
  // Source de données : le restaurant réellement affiché (vitrine) ou, pour les miniatures et l'aperçu isolé
  // du Studio, un jeu de DÉMONSTRATION clairement fictif (jamais enregistré, jamais copié dans un thème).
  let SRC = null;
  const svgDemo = (fond, assiette, a, b, c) => 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 300"><rect width="400" height="300" fill="${fond}"/><ellipse cx="200" cy="165" rx="150" ry="112" fill="rgba(0,0,0,.12)"/><circle cx="200" cy="150" r="118" fill="${assiette}"/><circle cx="200" cy="150" r="92" fill="#fffaf2" opacity=".55"/><ellipse cx="175" cy="140" rx="62" ry="44" fill="${a}"/><ellipse cx="232" cy="168" rx="46" ry="30" fill="${b}"/><circle cx="214" cy="118" r="16" fill="${c}"/><circle cx="150" cy="176" r="11" fill="${c}"/></svg>`);
  const DEMO = (() => {
    const im = [svgDemo('#e9dccb', '#f7efe3', '#c9762c', '#6f8f3a', '#d94f2b'), svgDemo('#d9e4e8', '#f4f7f8', '#e0a23b', '#a63d2f', '#4f7d3a'), svgDemo('#efe3d3', '#fbf5ec', '#7a3e1d', '#e8c26a', '#2f6b4f'),
      svgDemo('#f1d9c6', '#fff6ee', '#b5532a', '#f2b544', '#6a8f2e'), svgDemo('#dfe8d8', '#f6faf3', '#c8462f', '#f0c05a', '#3c6e47'), svgDemo('#e8dff0', '#f8f4fb', '#8a3f6b', '#d59a3f', '#4d7a3c')];
    const pr = [['Thiéboudienne', 'Riz au poisson, légumes mijotés', 3500, 'plats'], ['Yassa poulet', 'Poulet mariné aux oignons et citron', 3000, 'plats'], ['Mafé', 'Sauce arachide, bœuf fondant', 3200, 'plats'],
      ['Dibi agneau', 'Grillé au feu de bois, oignons', 4500, 'grillades'], ['Brochettes', 'Bœuf épicé, frites maison', 2800, 'grillades'], ['Pastels', 'Beignets au poisson (6 pièces)', 1500, 'entrees'],
      ['Bissap', 'Jus d’hibiscus frais', 800, 'boissons'], ['Bouye', 'Jus de pain de singe', 1000, 'boissons']];
    return {restaurant: {id: 'demo', name: 'Restaurant de démonstration', type: 'Cuisine sénégalaise', city: 'Dakar', address: 'Avenue de la Démonstration', phone: '+221 33 000 00 00',
        hours: Array.from({length: 7}, (_, i) => ({open: i !== 0, from: '11:00', to: '23:00'})), delivery: {enabled: true, zones: [{enabled: true, fee: 1000}]},
        social: {whatsapp: {enabled: true, value: '221770000000'}, instagram: {enabled: true, value: 'demo'}, facebook: {enabled: true, value: 'demo'}}, galleryPhotos: im.slice(0, 3)},
      produits: pr.map(([name, desc, price, cat], i) => ({id: 'demo-' + i, name, desc, price, cat, active: true, available: true, photo: im[i % im.length], created_at: '2026-12-0' + (i + 1), __demo: true,
        variants: i === 0 ? [{name: 'Grande'}] : []})),
      categories: [{cle: 'plats', libelle: 'Plats', accueil: true}, {cle: 'grillades', libelle: 'Grillades', accueil: true}, {cle: 'entrees', libelle: 'Entrées', accueil: true}, {cle: 'boissons', libelle: 'Boissons', accueil: true}],
      ventes: ['Thiéboudienne', 'Yassa poulet', 'Dibi agneau', 'Bissap']};
  })();
  const R = () => SRC ? SRC.restaurant : (typeof RESTAURANT !== 'undefined' ? RESTAURANT : {});
  const nomResto = () => SRC ? SRC.restaurant.name : ((typeof RESTO_NAME !== 'undefined' && RESTO_NAME) || R().name || 'Votre restaurant');
  function remplacerVariables(s) {
    const r = R(), soc = r.social || {};
    const vars = {'restaurant.nom': nomResto(), 'restaurant.telephone': r.phone || '', 'restaurant.adresse': r.address || '', 'restaurant.ville': r.city || '',
      'restaurant.type': r.type || '', 'annee': String(new Date().getFullYear()),
      'restaurant.whatsapp': (soc.whatsapp && soc.whatsapp.enabled && soc.whatsapp.value) || ''};
    return String(s || '').replace(/\{\{\s*([a-z.]+)\s*\}\}/g, (m, k) => (k in vars ? E(vars[k]) : m));
  }
  const produitsVisibles = () => (SRC ? SRC.produits : (typeof PRODUCTS !== 'undefined' ? PRODUCTS : [])).filter(p => p && p.active);
  const categories = () => {
    if (SRC) return SRC.categories;
    const cs = typeof catsState !== 'undefined' ? catsState : {};
    const vis = typeof catsHomeVisible !== 'undefined' ? catsHomeVisible : {};
    return Object.keys(cs).map(k => ({cle: k, libelle: cs[k], accueil: vis[k] !== false}));
  };
  function meilleuresVentes() {
    if (SRC) return (SRC.ventes || []).map(n => SRC.produits.find(p => p.name === n)).filter(Boolean);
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
    const s = p.__demo && /^data:image\/svg\+xml/.test(src) ? src : (typeof safeImageSrc === 'function' ? safeImageSrc(src) : (urlImg(src) || ''));
    return s ? `<img src="${E(s)}" alt="${E(p.name)}" loading="lazy" decoding="async">` : `<span class="trb-sans-photo"><i class="fa-solid fa-utensils"></i></span>`;
  };
  function carteProduit(p, o, i) {
    if (o.modele === 'classique' && typeof productCardHtml === 'function' && !SRC) return productCardHtml(p);
    const indispo = p.available === false;
    const variantes = Array.isArray(p.variants) && p.variants.length ? `<span class="trb-p-badge">Options</span>` : '';
    const bouton = o.afficherBouton !== false ? `<button type="button" class="trb-p-btn" data-quick-add-product-id="${E(p.id)}" aria-label="Ajouter ${E(p.name)}">${o.texteBouton ? E(o.texteBouton) : '<i class="fa-solid fa-plus"></i>'}</button>` : '';
    const eff = ` trb-pe-${E(choix(o.effetImage, ['zoom', 'assombrir', 'noir_blanc', 'aucun'], 'zoom'))} trb-pb-${E(choix(o.effetBouton, ['aucun', 'pulsation', 'soulever', 'tourner'], 'aucun'))}${o.apparition && o.apparition !== 'aucune' ? ` trb-p-app trb-p-app-${E(choix(o.apparition, ['fondu', 'glisser', 'zoom'], 'fondu'))}` : ''}${o.prixEnAvant ? ' trb-p-prix-avant' : ''}`;
    return `<article class="trb-p trb-p-${E(o.modele || 'carte')}${indispo ? ' trb-p-indispo' : ''}${eff}" style="--i:${Number(i) || 0}">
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
  // « Mon thème » : surcharges du restaurant affiché (réseaux sociaux propres au site, typographie par rôle).
  let RESEAUX_SITE = null, LOGO_SITE = null;
  const RESEAUX = {facebook: ['Facebook', 'fa-facebook-f'], instagram: ['Instagram', 'fa-instagram'], tiktok: ['TikTok', 'fa-tiktok'], x: ['X', '', '𝕏'],
    youtube: ['YouTube', 'fa-youtube'], linkedin: ['LinkedIn', 'fa-linkedin-in'], snapchat: ['Snapchat', 'fa-snapchat'], pinterest: ['Pinterest', 'fa-pinterest-p'],
    whatsapp: ['WhatsApp', 'fa-whatsapp'], telegram: ['Telegram', 'fa-telegram']};
  const urlReseau = (k, v) => { v = String(v || '').trim(); if (k === 'whatsapp') { const d = v.replace(/\D/g, ''); return d.length >= 8 && d.length <= 15 ? `https://wa.me/${d}` : null; } return /^https:\/\/[^\s"'<>\\]{4,300}$/.test(v) ? v : null; };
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
    {cle: 'zoom', libelle: 'Zoom du recadrage (%)', type: 'nombre', min: 100, max: 300}, {cle: 'opacite', libelle: 'Opacité (0–1)', type: 'nombre', min: 0, max: 1, pas: 0.05}, {cle: 'lien', libelle: 'Lien', type: 'lien'}, {cle: 'legende', libelle: 'Légende', type: 'texte'}],
    defauts: () => ({src: '', alt: '', ajustement: 'cover', ratio: '4/3', posX: 50, posY: 50, opacite: 1}),
    rendu: n => { const p = n.props || {}, s = urlImg(p.src), sm = urlImg(p.srcMobile);
      if (!s) return `<div class="trb-vide-media"><i class="fa-regular fa-image"></i><span>Choisissez une image</span></div>`;
      const z = nombre(p.zoom, 100, 300, 100);
      const st = `object-fit:${choix(p.ajustement, ['cover', 'contain', 'fill', 'none'], 'cover')};object-position:${nombre(p.posX, 0, 100, 50)}% ${nombre(p.posY, 0, 100, 50)}%;opacity:${nombre(p.opacite, 0, 1, 1)};${p.ratio && /^\d{1,2}\/\d{1,2}$/.test(p.ratio) ? `aspect-ratio:${p.ratio};` : ''}${z > 100 ? `transform:scale(${z / 100});transform-origin:${nombre(p.posX, 0, 100, 50)}% ${nombre(p.posY, 0, 100, 50)}%;` : ''}`;
      const img = `<picture>${sm ? `<source media="(max-width:640px)" srcset="${E(sm)}">` : ''}<img class="trb-img" src="${E(s)}" alt="${E(p.alt)}" loading="lazy" decoding="async" style="${st}"></picture>`;
      return `<figure class="trb-figure"${z > 100 ? ' style="overflow:hidden"' : ''}>${p.lien && urlLien(p.lien) ? `<a href="${E(p.lien)}">${img}</a>` : img}${p.legende ? `<figcaption>${E(p.legende)}</figcaption>` : ''}</figure>`; }});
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
    {cle: 'variante', libelle: 'Type d’en-tête', type: 'choix', options: [['classique', 'Classique'], ['transparent', 'Transparent (sur la bannière)'], ['collant', 'Fixe en haut (reste visible)'], ['centre', 'Logo centré'], ['minimal', 'Minimal (logo + menu mobile)'], ['barre', 'Avec barre d’informations'], ['pilule', 'Flottant arrondi']]},
    {cle: 'infos', libelle: 'Texte de la barre d’informations', type: 'texte', variables: true, si: p => p.variante === 'barre'},
    {cle: 'logoSource', libelle: 'Logo', type: 'choix', options: [['restaurant', 'Logo du restaurant'], ['image', 'Image personnalisée']]}, {cle: 'logoSrc', libelle: 'Image du logo', type: 'image'},
    {cle: 'afficherNom', libelle: 'Afficher le nom', type: 'bascule'},
    {cle: 'liens', libelle: 'Liens du menu', type: 'liste', sousChamps: [{cle: 'texte', libelle: 'Texte', type: 'texte'}, {cle: 'cible', libelle: 'Page (#/menu), ancre (#contact) ou lien', type: 'lien'}, {cle: 'sous', libelle: 'Menu déroulant (une ligne « Texte|lien » par entrée)', type: 'zone'}]},
    {cle: 'boutonTexte', libelle: 'Bouton d’action', type: 'texte'}, {cle: 'boutonAction', libelle: 'Action du bouton', type: 'choix', options: ACTIONS_BOUTON},
    {cle: 'panier', libelle: 'Icône panier', type: 'bascule'}, {cle: 'telephone', libelle: 'Afficher le téléphone', type: 'bascule'}],
    defauts: () => ({variante: 'classique', logoSource: 'restaurant', afficherNom: true, liens: [{texte: 'Accueil', cible: '#accueil'}, {texte: 'Menu', cible: '#menu'}, {texte: 'Contact', cible: '#contact'}], boutonTexte: 'Commander', boutonAction: 'menu', panier: true}),
    rendu: n => { const p = n.props || {}, v = choix(p.variante, ['classique', 'transparent', 'collant', 'centre', 'minimal', 'barre', 'pilule'], 'classique');
      const r = R();
      return `<header class="trb-entete trb-entete-${v}">${v === 'barre' ? `<div class="trb-entete-infos"><span>${remplacerVariables(E(p.infos || '{{restaurant.adresse}} · {{restaurant.telephone}}'))}</span>${W.reseaux_sociaux.rendu({props: {style: 'simple', taille: 14}})}</div>` : ''}<div class="trb-entete-in">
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
      const lien = (k, u) => `<a class="trb-reseau trb-reseau-${E(p.style || 'rond')}" href="${E(u)}" target="_blank" rel="noopener noreferrer" aria-label="${E((RESEAUX[k] || [k])[0])}" data-trb-reseau="${E(k)}" style="font-size:${nombre(p.taille, 14, 60, 22)}px">${RESEAUX[k] && RESEAUX[k][2] ? `<i class="trb-reseau-txt" aria-hidden="true" style="font-style:normal;font-weight:700;line-height:1">${RESEAUX[k][2]}</i>` : `<i class="fa-brands ${(RESEAUX[k] || [0, 'fa-link'])[1]}"></i>`}</a>`;
      const l = Array.isArray(RESEAUX_SITE)
        ? RESEAUX_SITE.slice(0, 20).filter(r => r && RESEAUX[r.reseau]).map(r => [r.reseau, urlReseau(r.reseau, r.url)]).filter(x => x[1]).map(x => lien(x[0], x[1]))
        : Object.keys(ic).filter(k => s[k] && s[k].enabled && s[k].value).map(k => lien(k, url(k, s[k].value)));
      return `<div class="trb-reseaux">${l.join('') || '<span class="trb-muet">Aucun réseau social renseigné par le restaurant.</span>'}</div>`; }});
  def('livraison', {libelle: 'Retrait et livraison', groupe: 'Commande', icone: 'fa-truck', champs: [{cle: 'titre', libelle: 'Titre', type: 'texte'}, {cle: 'boutons', libelle: 'Afficher comme boutons de commande', type: 'bascule'}],
    defauts: () => ({titre: 'Comment commander'}),
    rendu: n => { const p = n.props || {}, d = R().delivery || {}, zones = (Array.isArray(d.zones) ? d.zones : []).filter(z => z.enabled !== false);
      const items = [['fa-utensils', 'Sur place'], ['fa-bag-shopping', 'À emporter']];
      if (d.enabled) items.push(['fa-motorcycle', 'Livraison' + (zones.length ? ` · dès ${prix(Math.min(...zones.map(z => Number(z.fee) || 0)))}` : '')]);
      if (p.boutons) return `<div class="trb-livraison">${p.titre ? `<h3>${E(p.titre)}</h3>` : ''}<div class="trb-livraison-modes">${items.map(([i, t]) => `<button type="button" class="trb-btn trb-btn-doux trb-btn-m" data-tr-action="menu"><i class="fa-solid ${i}"></i> ${E(t)}</button>`).join('')}</div></div>`;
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
    {cle: 'disposition', libelle: 'Disposition', type: 'choix', options: [['grille', 'Grille'], ['carrousel', 'Carrousel (défilement avec flèches)'], ['liste_v', 'Liste verticale'], ['liste_h', 'Liste horizontale (défilement)'], ['editorial', 'Éditoriale (grande carte + petites)'], ['compact', 'Compacte (petites images)']]},
    {cle: 'colonnes', libelle: 'Colonnes par écran', type: 'colonnes'}, {cle: 'modele', libelle: 'Modèle de carte', type: 'choix', options: [['carte', 'Carte moderne'], ['classique', 'Carte TerangaResto'], ['horizontal', 'Image et texte côte à côte'], ['image', 'Image dominante (texte sur photo)'], ['premium', 'Premium (cadre élégant)'], ['minimal', 'Sans image']]},
    {cle: 'prixEnAvant', libelle: 'Prix mis en évidence', type: 'bascule'},
    {cle: 'effetImage', libelle: 'Effet sur l’image au survol', type: 'choix', options: [['zoom', 'Zoom'], ['assombrir', 'Assombrir'], ['noir_blanc', 'Noir et blanc → couleur'], ['aucun', 'Aucun']]},
    {cle: 'effetBouton', libelle: 'Effet sur le bouton', type: 'choix', options: [['aucun', 'Aucun'], ['pulsation', 'Pulsation'], ['soulever', 'Soulever au survol'], ['tourner', 'Rotation au survol']]},
    {cle: 'apparition', libelle: 'Apparition des produits', type: 'choix', options: [['aucune', 'Aucune'], ['fondu', 'Fondu en cascade'], ['glisser', 'Glissement en cascade'], ['zoom', 'Zoom en cascade']]},
    {cle: 'afficherPrix', libelle: 'Afficher le prix', type: 'bascule'}, {cle: 'afficherDescription', libelle: 'Afficher la description', type: 'bascule'}, {cle: 'afficherBouton', libelle: 'Bouton d’ajout au panier', type: 'bascule'}, {cle: 'texteBouton', libelle: 'Texte du bouton (vide = +)', type: 'texte'},
    {cle: 'filtres', libelle: 'Filtres par catégorie au-dessus', type: 'bascule'}, {cle: 'recherche', libelle: 'Champ de recherche', type: 'bascule'}, {cle: 'vide', libelle: 'Message si aucun produit', type: 'texte'}]),
    defauts: () => ({titre: 'Notre carte', source: 'tous', limite: 8, colonnes: {d: 4, t: 3, m: 2}, modele: 'carte', afficherPrix: true, afficherDescription: true, afficherBouton: true, vide: 'Aucun produit à afficher pour le moment.'}),
    rendu: (n, ctx) => { const p = n.props || {}; const filtre = ctx.etat(n.id, 'cat') || 'all';
      const l = selectionProduits(Object.assign({}, p, {recherche: ctx.etat(n.id, 'q') || ''}), filtre);
      const cats = categories().filter(c => produitsVisibles().some(x => x.cat === c.cle));
      return `<div class="trb-produits">${p.titre ? `<div class="trb-entete-bloc"><h2>${remplacerVariables(E(p.titre))}</h2>${p.sousTitre ? `<p>${E(p.sousTitre)}</p>` : ''}</div>` : ''}
        ${p.filtres ? `<div class="trb-filtres">${[{cle: 'all', libelle: 'Tout'}].concat(cats).map(c => `<button type="button" class="${filtre === c.cle ? 'actif' : ''}" data-trb-filtre="${E(n.id)}" data-cat="${E(c.cle)}">${E(c.libelle)}</button>`).join('')}</div>` : ''}
        ${p.recherche ? `<input type="search" class="trb-recherche" placeholder="Rechercher un plat" value="${E(ctx.etat(n.id, 'q') || '')}" data-trb-recherche="${E(n.id)}" aria-label="Rechercher un plat">` : ''}
        ${(() => { const d = choix(p.disposition, ['grille', 'carrousel', 'liste_v', 'liste_h', 'editorial', 'compact'], 'grille'), defile = d === 'carrousel' || d === 'liste_h';
          return `<div class="trb-defile-zone">${defile ? `<button type="button" class="trb-fleche trb-fleche-g" data-trb-defiler="-1" aria-label="Précédent"><i class="fa-solid fa-chevron-left"></i></button>` : ''}<div class="trb-grille trb-grille-${d}">${l.map((x, i) => carteProduit(x, d === 'liste_v' || d === 'liste_h' ? Object.assign({}, p, {modele: p.modele === 'minimal' ? 'minimal' : 'horizontal'}) : d === 'compact' ? Object.assign({}, p, {modele: 'compact'}) : p, i)).join('') || `<p class="trb-muet">${E(p.vide || 'Aucun produit à afficher.')}</p>`}</div>${defile ? `<button type="button" class="trb-fleche trb-fleche-d" data-trb-defiler="1" aria-label="Suivant"><i class="fa-solid fa-chevron-right"></i></button>` : ''}</div>`; })()}</div>`; },
    cssSupp: (n, sel) => { const p = n.props || {}, c = p.colonnes || {}, d = p.disposition || 'grille';
      if (d === 'carrousel' || d === 'liste_h') return `${sel} .trb-grille{grid-auto-columns:calc(${100 / nombre(c.d, 1, 6, 4)}% - 14px)}${MEDIA.t}{${sel} .trb-grille{grid-auto-columns:calc(${100 / nombre(c.t, 1, 6, 3)}% - 14px)}}${MEDIA.m}{${sel} .trb-grille{grid-auto-columns:calc(${100 / nombre(c.m, 1, 3, 1)}% - 10px)}}`;
      if (d === 'liste_v') return `${sel} .trb-grille{grid-template-columns:repeat(${Math.min(2, nombre(c.d, 1, 2, 1))},minmax(0,1fr))}${MEDIA.m}{${sel} .trb-grille{grid-template-columns:1fr}}`;
      return `${sel} .trb-grille{grid-template-columns:repeat(${nombre(c.d, 1, 6, 4)},minmax(0,1fr))}${MEDIA.t}{${sel} .trb-grille{grid-template-columns:repeat(${nombre(c.t, 1, 6, 3)},minmax(0,1fr))}}${MEDIA.m}{${sel} .trb-grille{grid-template-columns:repeat(${nombre(c.m, 1, 3, 2)},minmax(0,1fr))}}`; }});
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
    {cle: 'titre', libelle: 'Titre', type: 'texte'}, {cle: 'modele', libelle: 'Présentation', type: 'choix', options: [['pastilles', 'Pastilles horizontales'], ['cartes', 'Cartes avec image'], ['ronds', 'Ronds avec image'], ['carrousel', 'Carrousel d’images'], ['icones', 'Icônes'], ['verticale', 'Liste verticale'], ['liste', 'Liste simple']]},
    {cle: 'accueilSeulement', libelle: 'Seulement les catégories choisies pour l’accueil', type: 'bascule'}, {cle: 'action', libelle: 'Au clic', type: 'choix', options: [['filtrer', 'Filtrer les grilles de produits de la page'], ['menu', 'Ouvrir le menu complet sur la catégorie']]}],
    defauts: () => ({titre: '', modele: 'cartes', accueilSeulement: true, action: 'filtrer'}),
    rendu: n => { const p = n.props || {}, covers = typeof storefrontCategoryCoverPhoto === 'function' ? storefrontCategoryCoverPhoto : null;
      const cats = categories().filter(c => !p.accueilSeulement || c.accueil).filter(c => produitsVisibles().some(x => x.cat === c.cle));
      const img = c => { const pr = produitsVisibles().find(x => x.cat === c.cle) || {}; if (SRC) return pr.photo ? `<img src="${E(pr.photo)}" alt="" loading="lazy">` : `<i class="fa-solid fa-utensils"></i>`;
        const u = covers ? covers(c.cle) : (pr.photo || ''); const s = typeof safeImageSrc === 'function' ? safeImageSrc(u) : urlImg(u); return s ? `<img src="${E(s)}" alt="" loading="lazy">` : `<i class="fa-solid fa-utensils"></i>`; };
      const ico = c => { const t = (c.libelle + ' ' + c.cle).toLowerCase(); const m = [[/boisson|jus|drink|cocktail/, 'fa-mug-hot'], [/dessert|glace|sucr|gâteau|gateau/, 'fa-ice-cream'], [/pizza/, 'fa-pizza-slice'], [/burger|sandwich/, 'fa-burger'], [/grill|brochette|viande|dibi/, 'fa-drumstick-bite'], [/poisson|fruits de mer/, 'fa-fish'], [/entr|salade/, 'fa-leaf'], [/petit|déj|dej|café|cafe/, 'fa-mug-saucer']].find(([r]) => r.test(t)); return m ? m[1] : 'fa-utensils'; };
      const mod = choix(p.modele, ['pastilles', 'cartes', 'ronds', 'carrousel', 'icones', 'verticale', 'liste'], 'cartes'), avecImg = ['cartes', 'ronds', 'carrousel'].includes(mod);
      return `<div class="trb-cats trb-cats-${E(mod)}">${p.titre ? `<h2>${E(p.titre)}</h2>` : ''}<div class="trb-cats-liste">${cats.map(c => `<button type="button" class="trb-cat" data-trb-cat="${E(c.cle)}" data-trb-cat-action="${E(p.action || 'filtrer')}">${avecImg ? `<span class="trb-cat-img">${img(c)}</span>` : mod === 'icones' ? `<span class="trb-cat-ic"><i class="fa-solid ${ico(c)}"></i></span>` : ''}<span class="trb-cat-nom">${E(c.libelle)}</span>${mod === 'verticale' ? `<span class="trb-cat-nb">${produitsVisibles().filter(x => x.cat === c.cle).length}</span><i class="fa-solid fa-chevron-right"></i>` : ''}</button>`).join('') || '<span class="trb-muet">Aucune catégorie avec des produits.</span>'}</div></div>`; }});
  def('bouton_panier', {libelle: 'Bouton panier', groupe: 'Commande', icone: 'fa-bag-shopping', dynamique: true, champs: [{cle: 'texte', libelle: 'Texte', type: 'texte'}, {cle: 'afficherTotal', libelle: 'Afficher le total', type: 'bascule'}, {cle: 'style', libelle: 'Style', type: 'choix', options: [['plein', 'Plein'], ['contour', 'Contour']]}],
    defauts: () => ({texte: 'Mon panier', afficherTotal: true, style: 'plein'}),
    rendu: n => { const p = n.props || {}; return `<button type="button" class="trb-btn trb-btn-${E(p.style || 'plein')} trb-btn-m" data-tr-action="panier"><i class="fa-solid fa-bag-shopping"></i> ${E(p.texte || 'Panier')} <span class="trb-panier-nb" data-trb-panier-nb>0</span>${p.afficherTotal ? ' · <span data-trb-panier-total>0</span>' : ''}</button>`; }});
  def('resume_panier', {libelle: 'Résumé du panier', groupe: 'Commande', icone: 'fa-receipt', dynamique: true, champs: [{cle: 'titre', libelle: 'Titre', type: 'texte'}, {cle: 'vide', libelle: 'Texte si vide', type: 'texte'}],
    defauts: () => ({titre: 'Votre commande', vide: 'Votre panier est vide : ajoutez vos plats préférés.'}),
    rendu: n => { const p = n.props || {}; return `<div class="trb-resume" data-trb-resume>${p.titre ? `<h3>${E(p.titre)}</h3>` : ''}<div data-trb-resume-corps data-vide="${E(p.vide || '')}"></div><div class="trb-resume-actions"><button type="button" class="trb-btn trb-btn-contour trb-btn-p" data-tr-action="panier">Voir le panier</button><button type="button" class="trb-btn trb-btn-plein trb-btn-p" data-tr-action="commander">Commander</button></div></div>`; }});
  def('bouton_commander', {libelle: 'Bouton commander', groupe: 'Commande', icone: 'fa-cart-arrow-down', champs: W.bouton.champs, defauts: () => ({texte: 'Commander maintenant', action: 'commander', style: 'plein', taille: 'g', icone: 'fa-solid fa-cart-arrow-down', alignement: 'center'}), rendu: n => W.bouton.rendu(n)});

  def('diaporama', {libelle: 'Diaporama (slider)', groupe: 'Base', icone: 'fa-images', champs: [
    {cle: 'slides', libelle: 'Diapositives', type: 'liste', sousChamps: [{cle: 'image', libelle: 'Image', type: 'image'}, {cle: 'surTitre', libelle: 'Sur-titre', type: 'texte'}, {cle: 'titre', libelle: 'Titre', type: 'texte', variables: true}, {cle: 'texte', libelle: 'Texte', type: 'zone'}, {cle: 'boutonTexte', libelle: 'Bouton', type: 'texte'}, {cle: 'boutonAction', libelle: 'Action', type: 'choix', options: ACTIONS_BOUTON}, {cle: 'cible', libelle: 'Lien', type: 'lien'}]},
    {cle: 'hauteur', libelle: 'Hauteur', type: 'choix', options: [['ecran', 'Plein écran'], ['grande', 'Grande (70 %)'], ['moyenne', 'Moyenne (520 px)'], ['petite', 'Petite (380 px)']]},
    {cle: 'auto', libelle: 'Défilement automatique', type: 'bascule'}, {cle: 'intervalle', libelle: 'Intervalle (ms)', type: 'nombre', min: 2000, max: 20000, pas: 500},
    {cle: 'effet', libelle: 'Transition', type: 'choix', options: [['fondu', 'Fondu'], ['glissement', 'Glissement'], ['zoom', 'Zoom lent (Ken Burns)']]},
    {cle: 'voile', libelle: 'Assombrissement (0–0,9)', type: 'nombre', min: 0, max: 0.9, pas: 0.05}, {cle: 'alignement', libelle: 'Alignement du texte', type: 'choix', options: [['gauche', 'Gauche'], ['centre', 'Centre']]}, {cle: 'fleches', libelle: 'Flèches et points', type: 'bascule'}],
    defauts: () => ({slides: [{titre: '{{restaurant.nom}}', texte: 'Bienvenue', boutonTexte: 'Voir le menu', boutonAction: 'menu'}, {titre: 'Spécialités maison', texte: 'Préparées chaque jour', boutonTexte: 'Commander', boutonAction: 'commander'}], hauteur: 'grande', auto: true, intervalle: 5000, effet: 'fondu', voile: 0.45, alignement: 'gauche', fleches: true}),
    rendu: n => { const p = n.props || {}, l = (Array.isArray(p.slides) ? p.slides : []).slice(0, 10), h = {ecran: '100vh', grande: '70vh', moyenne: '520px', petite: '380px'}[p.hauteur] || '70vh';
      const ef = choix(p.effet, ['fondu', 'glissement', 'zoom'], 'fondu');
      return `<div class="trb-diapo trb-diapo-${ef}${p.alignement === 'centre' ? ' trb-diapo-centre' : ''}" data-trb-diapo="${p.auto !== false ? nombre(p.intervalle, 2000, 20000, 5000) : 0}" style="height:${h};min-height:320px">
        ${l.map((x, i) => { const u = urlImg(x.image); return `<div class="trb-slide${i === 0 ? ' actif' : ''}" data-i="${i}">${u ? `<div class="trb-slide-img" style="background-image:url('${E(u)}')"></div>` : '<div class="trb-slide-img trb-slide-vide"></div>'}<div class="trb-slide-voile" style="opacity:${nombre(p.voile, 0, 0.9, 0.45)}"></div>
          <div class="trb-slide-txt">${x.surTitre ? `<span class="trb-surtitre">${E(x.surTitre)}</span>` : ''}${x.titre ? `<h2>${remplacerVariables(E(x.titre))}</h2>` : ''}${x.texte ? `<p>${remplacerVariables(E(x.texte))}</p>` : ''}${x.boutonTexte ? boutonHtml({texte: x.boutonTexte, action: x.boutonAction || 'menu', cible: x.cible, style: 'plein', taille: 'g'}, 'trb-btn') : ''}</div></div>`; }).join('')}
        ${p.fleches !== false && l.length > 1 ? `<button type="button" class="trb-fleche trb-fleche-g" data-trb-diapo-aller="-1" aria-label="Diapositive précédente"><i class="fa-solid fa-chevron-left"></i></button><button type="button" class="trb-fleche trb-fleche-d" data-trb-diapo-aller="1" aria-label="Diapositive suivante"><i class="fa-solid fa-chevron-right"></i></button><div class="trb-points">${l.map((_, i) => `<button type="button" class="${i === 0 ? 'actif' : ''}" data-trb-diapo-point="${i}" aria-label="Diapositive ${i + 1}"></button>`).join('')}</div>` : ''}</div>`; }});
  def('forme', {libelle: 'Forme décorative', groupe: 'Base', icone: 'fa-shapes', champs: [
    {cle: 'forme', libelle: 'Forme', type: 'choix', options: [['cercle', 'Cercle'], ['carre', 'Carré arrondi'], ['blob', 'Forme organique'], ['vague', 'Vague (séparateur)'], ['triangle', 'Triangle'], ['etoile', 'Étoile'], ['ligne', 'Trait épais']]},
    {cle: 'couleur', libelle: 'Couleur', type: 'couleur'}, {cle: 'largeur', libelle: 'Largeur (px, 0 = pleine)', type: 'nombre', min: 0, max: 1600}, {cle: 'hauteur', libelle: 'Hauteur (px)', type: 'nombre', min: 4, max: 800},
    {cle: 'rotation', libelle: 'Rotation (°)', type: 'nombre', min: -180, max: 180}, {cle: 'opacite', libelle: 'Opacité (0–1)', type: 'nombre', min: 0, max: 1, pas: 0.05}, {cle: 'alignement', libelle: 'Position', type: 'choix', options: [['center', 'Centre'], ['flex-start', 'Gauche'], ['flex-end', 'Droite']]}],
    defauts: () => ({forme: 'blob', couleur: 'var(--primary)', largeur: 220, hauteur: 220, rotation: 0, opacite: 1, alignement: 'center'}),
    rendu: n => { const p = n.props || {}, c = couleur(p.couleur) || 'var(--primary,#e63946)', f = choix(p.forme, ['cercle', 'carre', 'blob', 'vague', 'triangle', 'etoile', 'ligne'], 'blob');
      const w = nombre(p.largeur, 0, 1600, 220), h = nombre(p.hauteur, 4, 800, 220);
      const chemins = {cercle: '<circle cx="50" cy="50" r="50"/>', carre: '<rect width="100" height="100" rx="18"/>', blob: '<path d="M78 14c13 10 20 29 16 46-4 18-18 33-36 37S20 92 10 76 0 37 13 21 64 4 78 14z"/>', vague: '<path d="M0 60 Q25 20 50 55 T100 50 V100 H0z"/>', triangle: '<path d="M50 4 96 92H4z"/>', etoile: '<path d="M50 4l13 30 32 3-24 21 7 32-28-17-28 17 7-32L5 37l32-3z"/>', ligne: '<rect y="35" width="100" height="30" rx="15"/>'};
      return `<div class="trb-forme" style="display:flex;justify-content:${choix(p.alignement, ['center', 'flex-start', 'flex-end'], 'center')}"><svg viewBox="0 0 100 100" preserveAspectRatio="${f === 'vague' || f === 'ligne' ? 'none' : 'xMidYMid meet'}" style="width:${w ? w + 'px' : '100%'};height:${h}px;fill:${c};opacity:${nombre(p.opacite, 0, 1, 1)};transform:rotate(${nombre(p.rotation, -180, 180, 0)}deg)" aria-hidden="true">${chemins[f]}</svg></div>`; }});
  def('galerie', {libelle: 'Galerie d’images', groupe: 'Base', icone: 'fa-images', champs: [
    {cle: 'images', libelle: 'Images', type: 'liste', sousChamps: [{cle: 'src', libelle: 'Image', type: 'image'}, {cle: 'alt', libelle: 'Description', type: 'texte'}, {cle: 'legende', libelle: 'Légende', type: 'texte'}]},
    {cle: 'disposition', libelle: 'Disposition', type: 'choix', options: [['grille', 'Grille'], ['mosaique', 'Mosaïque'], ['carrousel', 'Carrousel (défilement)']]},
    {cle: 'colonnes', libelle: 'Colonnes par écran', type: 'colonnes'}, {cle: 'ratio', libelle: 'Format', type: 'choix', options: [['1/1', 'Carré'], ['4/3', '4/3'], ['3/4', 'Portrait'], ['16/9', '16/9']]},
    {cle: 'espace', libelle: 'Espace (px)', type: 'nombre', min: 0, max: 60}, {cle: 'arrondi', libelle: 'Arrondi (px)', type: 'nombre', min: 0, max: 40}],
    defauts: () => ({images: [{src: '', alt: ''}, {src: '', alt: ''}, {src: '', alt: ''}], disposition: 'grille', colonnes: {d: 3, t: 3, m: 2}, ratio: '4/3', espace: 12, arrondi: 12}),
    rendu: n => { const p = n.props || {}, l = (Array.isArray(p.images) ? p.images : []).slice(0, 60), d = choix(p.disposition, ['grille', 'mosaique', 'carrousel'], 'grille'), r = choix(p.ratio, ['1/1', '4/3', '3/4', '16/9'], '4/3');
      const cel = (x, i) => { const u = urlImg(x && x.src); return `<figure class="trb-gal-el"${d === 'mosaique' && i % 5 === 0 ? ' style="grid-row:span 2"' : ''}>${u ? `<img src="${E(u)}" alt="${E(x.alt || '')}" loading="lazy" style="${d === 'mosaique' ? 'height:100%;' : `aspect-ratio:${r};`}border-radius:${nombre(p.arrondi, 0, 40, 12)}px">` : `<div class="trb-vide-media" style="aspect-ratio:${r};min-height:0"><i class="fa-regular fa-image"></i></div>`}${x && x.legende ? `<figcaption>${E(x.legende)}</figcaption>` : ''}</figure>`; };
      return `<div class="trb-galerie trb-gal-${d}" style="gap:${nombre(p.espace, 0, 60, 12)}px">${l.map(cel).join('') || '<div class="trb-vide-media">Ajoutez des images</div>'}</div>`; },
    cssSupp: (n, sel) => { const c = (n.props || {}).colonnes || {}; if ((n.props || {}).disposition === 'carrousel') return `${sel} .trb-galerie{grid-auto-columns:calc(${100 / nombre(c.d, 1, 6, 3)}% - 10px)}${MEDIA.m}{${sel} .trb-galerie{grid-auto-columns:calc(${100 / nombre(c.m, 1, 4, 1)}% - 10px)}}`;
      return `${sel} .trb-galerie{grid-template-columns:repeat(${nombre(c.d, 1, 6, 3)},minmax(0,1fr))}${MEDIA.t}{${sel} .trb-galerie{grid-template-columns:repeat(${nombre(c.t, 1, 6, 3)},minmax(0,1fr))}}${MEDIA.m}{${sel} .trb-galerie{grid-template-columns:repeat(${nombre(c.m, 1, 4, 2)},minmax(0,1fr))}}`; }});
  def('accordeon', {libelle: 'Questions / accordéon', groupe: 'Éléments interactifs', icone: 'fa-list-ul', champs: [{cle: 'elements', libelle: 'Questions', type: 'liste', sousChamps: [{cle: 'titre', libelle: 'Question', type: 'texte'}, {cle: 'texte', libelle: 'Réponse', type: 'zone'}]}, {cle: 'premierOuvert', libelle: 'Première ouverte', type: 'bascule'}],
    defauts: () => ({elements: [{titre: 'Livrez-vous à domicile ?', texte: 'Oui, dans les zones indiquées au moment de la commande.'}, {titre: 'Peut-on réserver ?', texte: 'Appelez-nous ou écrivez-nous sur WhatsApp.'}], premierOuvert: true}),
    rendu: n => { const p = n.props || {}; return `<div class="trb-accordeon">${(Array.isArray(p.elements) ? p.elements : []).slice(0, 40).map((x, i) => `<details${p.premierOuvert && i === 0 ? ' open' : ''}><summary>${remplacerVariables(E(x.titre))}<i class="fa-solid fa-chevron-down"></i></summary><div>${remplacerVariables(E(x.texte)).replace(/\n/g, '<br>')}</div></details>`).join('')}</div>`; }});
  def('onglets', {libelle: 'Onglets', groupe: 'Éléments interactifs', icone: 'fa-folder-open', champs: [{cle: 'elements', libelle: 'Onglets', type: 'liste', sousChamps: [{cle: 'titre', libelle: 'Titre', type: 'texte'}, {cle: 'texte', libelle: 'Contenu', type: 'zone'}]}],
    defauts: () => ({elements: [{titre: 'Midi', texte: 'Formules du midi.'}, {titre: 'Soir', texte: 'Carte du soir.'}]}),
    rendu: n => { const p = n.props || {}, nom = 'o' + String(n.id).replace(/[^A-Za-z0-9]/g, ''); const l = (Array.isArray(p.elements) ? p.elements : []).slice(0, 12);
      return `<div class="trb-onglets">${l.map((x, i) => `<input type="radio" name="${nom}" id="${nom}${i}"${i === 0 ? ' checked' : ''}><label for="${nom}${i}">${E(x.titre)}</label>`).join('')}${l.map((x, i) => `<div class="trb-onglet-corps" data-i="${i}">${remplacerVariables(E(x.texte)).replace(/\n/g, '<br>')}</div>`).join('')}</div>`; },
    cssSupp: (n, sel) => { const nom = 'o' + String(n.id).replace(/[^A-Za-z0-9]/g, ''); return Array.from({length: 12}, (_, i) => `${sel} #${nom}${i}:checked~.trb-onglet-corps[data-i="${i}"]{display:block}${sel} #${nom}${i}:checked+label{background:var(--primary);color:#fff;border-color:var(--primary)}`).join(''); }});

  // --- Code personnalisé
  def('code', {libelle: 'Bloc de code', groupe: 'Avancé', icone: 'fa-code', champs: [{cle: 'nom', libelle: 'Nom du bloc', type: 'texte'}, {cle: 'code', libelle: 'HTML / CSS / JS', type: 'code'},
    {cle: 'rendu', libelle: 'Mode de rendu', type: 'choix', options: [['integre', 'Intégré à la page (HTML + CSS, sans JavaScript)'], ['isole', 'Cadre isolé fidèle (HTML + CSS + JavaScript)']], aide: 'Le cadre isolé affiche votre code exactement, sans accès à la page ni aux données privées.'},
    {cle: 'hauteur', libelle: 'Hauteur initiale du cadre isolé (px, ajustée automatiquement)', type: 'nombre', min: 40, max: 6000}],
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
    const r = R(), t = nombre(LOGO_SITE && LOGO_SITE.taille ? LOGO_SITE.taille : p.taille, 20, 200, 44);
    const src = LOGO_SITE && urlImg(LOGO_SITE.src) ? urlImg(LOGO_SITE.src) : p.source === 'image' ? urlImg(p.src) : (r.logoDataUrl && (typeof safeImageSrc === 'function' ? safeImageSrc(r.logoDataUrl) : urlImg(r.logoDataUrl)));
    return `<a class="trb-logo" href="#accueil">${src ? `<img src="${E(src)}" alt="${E(nomResto())}" style="height:${t}px">` : `<span class="trb-logo-ic" style="width:${t}px;height:${t}px"><i class="fa-solid fa-utensils"></i></span>`}${p.afficherNom !== false ? `<span class="trb-logo-nom">${E(nomResto())}</span>` : ''}</a>`;
  }
  function navHtml(p) {
    const l = (Array.isArray(p.liens) ? p.liens : []).slice(0, 12).filter(x => x && x.texte);
    const sous = x => String(x.sous || '').split('\n').map(z => z.split('|')).filter(z => z[0] && z[0].trim()).slice(0, 12);
    return `<ul class="trb-nav trb-nav-${p.orientation === 'v' ? 'v' : 'h'}">${l.map(x => { const ss = sous(x);
      return ss.length ? `<li class="trb-nav-deroulant"><a href="${E(urlLien(x.cible) || '#')}" aria-haspopup="true">${E(x.texte)} <i class="fa-solid fa-chevron-down"></i></a><ul class="trb-sous-menu">${ss.map(([t, c]) => `<li><a href="${E(urlLien((c || '').trim()) || '#')}">${E(t.trim())}</a></li>`).join('')}</ul></li>`
        : `<li><a href="${E(urlLien(x.cible) || '#')}">${E(x.texte)}</a></li>`; }).join('')}</ul>`;
  }

  /* ------------------------------------------------------------------ blocs de code */
  // Données publiques transmises aux blocs isolés (window.TR_DONNEES) : jamais de donnée privée (équipe, commandes, clients).
  const donneesPubliques = vc => {
    const r = R(), soc = r.social || {}, v = vc || {};
    const wa = soc.whatsapp && soc.whatsapp.enabled && soc.whatsapp.value ? String(soc.whatsapp.value).replace(/\D/g, '').slice(0, 15) : '';
    const resa = SRC ? {actif: true, creneaux: ['12:30', '13:00', '19:30', '20:00', '20:30'], personnes_max: 12, jours_max: 60, delai_minutes: 0} : (window.__trResaConfig && !window.__trResaConfig.indisponible ? window.__trResaConfig : null);
    return {restaurant: {nom: nomResto(), type: r.type || '', ville: r.city || '', telephone: r.phone || '', adresse: r.address || '', whatsapp: wa,
        horaires: Array.isArray(r.hours) && r.hours.length === 7 ? r.hours.map(h => ({open: !!(h && h.open), from: String((h && h.from) || ''), to: String((h && h.to) || '')})) : null,
        galerie: (Array.isArray(r.galleryPhotos) ? r.galleryPhotos : []).map(x => urlImg(typeof x === 'string' ? x : (x && x.url) || '')).filter(u => u && !/^data:/.test(u)).slice(0, 12)},
      produits: produitsVisibles().slice(0, 200).map(p => ({id: p.id, nom: p.name, description: p.desc || '', prix: p.price, categorie: p.cat, disponible: p.available !== false,
        photo: urlImg(p.photo || '') || '', vignette: (!SRC && typeof trVignetteUrl === 'function' && trVignetteUrl(urlImg(p.photo || '') || '')) || '', variantes: !!(Array.isArray(p.variants) && p.variants.length)})),
      categories: categories().map(c => ({cle: c.cle, libelle: c.libelle, accueil: c.accueil !== false})),
      vivant: v.vivant && typeof v.vivant === 'object' ? v.vivant : {}, theme: String(v.nomTheme || ''), page: String(v.page || ''), pages: Array.isArray(v.pages) ? v.pages : null,
      edition: !!v.edition, resa: resa ? {actif: !!resa.actif, creneaux: Array.isArray(resa.creneaux) ? resa.creneaux : [], personnes_max: Number(resa.personnes_max) || 12, jours_max: Number(resa.jours_max) || 60, delai_minutes: Number(resa.delai_minutes) || 0, horaires: Array.isArray(resa.horaires) ? resa.horaires : null} : null,
      panier: !SRC && typeof cartCount === 'function' ? cartCount() : 0};
  };
  /* Hauteur d'un bloc de code isolé : bas réel du contenu (et non documentElement.scrollHeight, qui ne descend
     jamais sous la hauteur actuelle du cadre et laissait un espace blanc après le pied de page). Les éléments fixes
     (tiroirs, notifications) et le contenu masqué par un conteneur à débordement caché sont ignorés. */
  const TR_CODE_MESURE = `(function(){var id=__ID__,att=0,der=-1;
function bas(){var b=document.body;if(!b)return 0;var exclus=[],m=0,t=b.getElementsByTagName('*');
for(var i=0;i<t.length;i++){var e=t[i],x=false;for(var j=0;j<exclus.length;j++){if(exclus[j].contains(e)){x=true;break}}if(x)continue;
var cs=getComputedStyle(e);if(cs.display==='none')continue;if(cs.position==='fixed'){exclus.push(e);continue}
var r=e.getBoundingClientRect();if(r.width||r.height){var v=r.bottom+window.scrollY+(e.parentNode===b?(parseFloat(cs.marginBottom)||0):0);if(v>m)m=v}
if(cs.overflowY!=='visible'||cs.overflowX!=='visible')exclus.push(e)}
var bs=getComputedStyle(b);return Math.ceil(m+(parseFloat(bs.paddingBottom)||0)+(parseFloat(bs.borderBottomWidth)||0)+(parseFloat(bs.marginBottom)||0))}
function h(){if(att)return;att=requestAnimationFrame(function(){att=0;var v=bas();if(v!==der){der=v;parent.postMessage({trbCode:id,h:v},'*')}})}
addEventListener('message',function(e){if(e.source===parent&&e.data&&typeof e.data.trbVh==='number'&&isFinite(e.data.trbVh)){document.documentElement.style.setProperty('--tr-vh',Math.max(1,Math.min(50,e.data.trbVh))+'px');h()}});
addEventListener('load',h);addEventListener('resize',h);
var ro=new ResizeObserver(h);ro.observe(document.documentElement);ro.observe(document.body);
new MutationObserver(h).observe(document.body,{childList:true,subtree:true,attributes:true,characterData:true});
document.addEventListener('load',h,true);if(document.fonts&&document.fonts.ready)document.fonts.ready.then(h);
h();setTimeout(h,300);setTimeout(h,1500);setTimeout(h,4000)})();`;
  /* Réservations : les formulaires de réservation des blocs isolés (id/classe « reserv », « booking »… ou formulaire avec
     date mentionnant la réservation) sont relayés à la page, qui enregistre réellement la demande (tr_reserver) puis répond.
     Le cadre n'affiche une confirmation qu'avec la référence renvoyée par le serveur ; sinon le message d'erreur. */
  const TR_CODE_RESA = String.raw`(function(){'use strict';
/* Module de réservation COMMUN à tous les thèmes (blocs isolés). Une seule logique, la présentation reste celle du thème.
   Source unique : TR_DONNEES.resa = réglages publics du restaurant (tr_reservation_config), mis à jour par la page.
   - réglages pas encore reçus : formulaire utilisable (réservation activée par défaut), mis à jour dès réception ;
   - réservations fermées : formulaire remplacé par « Réserver par téléphone / WhatsApp » (ou retiré), boutons masqués ;
   - réservations ouvertes : créneaux, nombre de personnes, dates et jours d'ouverture du restaurant ; contrôle avant
     envoi ; enregistrement réel (tr_reserver par la page) ; confirmation uniquement avec la référence du serveur. */
var ID=__ID__,n=0,att={},D=window.TR_DONNEES||{},C=D.resa||null;
function $$(s,r){return [].slice.call((r||document).querySelectorAll(s))}
function estResa(f){var s=((f.id||'')+' '+(typeof f.className==='string'?f.className:'')+' '+(f.getAttribute('action')||'')).toLowerCase();if(/reserv|booking|resa/.test(s))return true;return !!f.querySelector('input[type=date]')&&/r[ée]serv/i.test(f.textContent||'')}
function formes(){return [].slice.call(document.forms).filter(estResa)}
function cles(e){return((e.name||'')+' '+(e.id||'')+' '+(e.getAttribute('autocomplete')||'')+' '+(e.getAttribute('placeholder')||'')+' '+(e.labels&&e.labels[0]?e.labels[0].firstChild&&e.labels[0].firstChild.nodeType===3?e.labels[0].firstChild.textContent:e.labels[0].textContent:'')).toLowerCase()}
function champs(f){var l=[].slice.call(f.querySelectorAll('input,select,textarea')).filter(function(e){return !/^(hidden|submit|button|reset|checkbox|radio)$/.test(e.type)}),pris=[],r={};
function prendre(k,t){for(var i=0;i<l.length;i++){var e=l[i];if(pris.indexOf(e)<0&&t(e,cles(e))){pris.push(e);r[k]=e;return}}}
prendre('date',function(e,k){return e.type==='date'||/date|jour/.test(k)});
prendre('heure',function(e,k){return e.type==='time'||/time|heure|hour|horaire/.test(k)});
prendre('telephone',function(e,k){return e.type==='tel'||/phone|t[eé]l[eé]|mobile|whatsapp/.test(k)});
prendre('email',function(e,k){return e.type==='email'||/mail/.test(k)});
prendre('personnes',function(e,k){return /guests|count|personne|couvert|people|pax|convive|nombre/.test(k)});
prendre('occasion',function(e,k){return /occasion|[eé]v[eé]nement/.test(k)});
prendre('message',function(e,k){return e.tagName==='TEXTAREA'||/message|demande|pr[eé]cision|comment/.test(k)});
prendre('nom',function(e,k){return e.tagName==='INPUT'&&/name|nom/.test(k)});return r}
function etat(f,t,ok){var p=f.querySelector('.tr-resa-etat');if(!p){p=document.createElement('p');p.setAttribute('data-tr-ajout','');p.className='tr-resa-etat';p.setAttribute('role','status');p.setAttribute('aria-live','polite');var b=f.querySelector('button[type=submit],input[type=submit],button:not([type])');if(b&&b.parentNode)b.parentNode.insertBefore(p,b.nextSibling);else f.appendChild(p)}
p.style.cssText='display:block;margin:14px 0 0;padding:12px 14px;border-radius:10px;font-size:13px;line-height:1.5;text-align:left;'+(ok===true?'background:#ecfdf3;color:#14532d;border:1px solid #9ed8b4':ok===false?'background:#fef2f2;color:#7f1d1d;border:1px solid #f5b5b5':'background:rgba(127,127,127,.1);color:inherit;border:1px solid rgba(127,127,127,.3)');p.textContent=t}
function aujourdhui(){var t=new Date();return new Date(t.getTime()-t.getTimezoneOffset()*60000).toISOString().slice(0,10)}
function plus(j){var t=new Date(Date.now()+j*864e5);return new Date(t.getTime()-t.getTimezoneOffset()*60000).toISOString().slice(0,10)}
var st=document.createElement('style');st.textContent='.tr-resa-attente{visibility:hidden!important}.tr-resa-cache{display:none!important}.tr-resa-ferme{display:block;padding:22px;border:1px dashed currentColor;border-radius:14px;opacity:.92;font-size:15px;line-height:1.55}.tr-resa-ferme b{display:block;font-size:17px;margin-bottom:6px}.tr-resa-ferme a{text-decoration:underline;font-weight:700}';document.head.appendChild(st);
/* ---------- préparation des formulaires selon les réglages du restaurant ---------- */
function hor(){var K=C||{},R=(window.TR_DONNEES||{}).restaurant||{},h=K.horaires||R.horaires;return Array.isArray(h)&&h.length===7?h:null}
function mn(t){var m=/^(\d{1,2}):(\d{2})$/.exec(String(t||''));return m?(+m[1])*60+(+m[2]):null}
function hm(x){x=((x%1440)+1440)%1440;return('0'+Math.floor(x/60)).slice(-2)+':'+('0'+x%60).slice(-2)}
function plage(j){var de=mn(j&&j.from),a=mn(j&&j.to);if(de==null||a==null||de===a)return null;if(a<de)a+=1440;return[de,a]}
/* Créneaux proposés sans créneaux propres au restaurant : toutes les 30 min pendant l'ouverture du jour choisi
   (ou de la semaine si aucune date), la dernière une demi-heure avant la fermeture. */
function creneauxAuto(date){var h=hor(),l=[],ps=[];
  if(!h)ps=[[11*60,23*60]];else if(date){var j=h[(new Date(date+'T12:00:00').getDay()+6)%7];if(j&&j.open!==false){var p=plage(j);if(p)ps=[p]}}
  else h.forEach(function(j){if(j&&j.open!==false){var p=plage(j);if(p)ps.push(p)}});
  ps.forEach(function(p){for(var x=Math.ceil(p[0]/30)*30;x<=p[1]-30;x+=30){var t=hm(x);if(l.indexOf(t)<0)l.push(t)}});
  return date?l:l.sort()}
function heureOuverte(date,heure){var h=hor();if(!h||!date)return true;var j=h[(new Date(date+'T12:00:00').getDay()+6)%7],p=plage(j);if(!j||j.open===false||!p)return true;
  var x=mn(heure);if(x==null)return true;if(x<p[0])x+=1440;return x>=p[0]&&x<p[1]}
function remplir(f){var K=C||{},c=champs(f),pm=Math.max(1,Math.min(50,Number(K.personnes_max)||12)),cr=(K.creneaux||[]).slice();
  if(!cr.length)cr=creneauxAuto(c.date&&c.date.value);
  if(c.date&&!f.__trDateEcoute&&!(K.creneaux||[]).length){f.__trDateEcoute=1;c.date.addEventListener('change',function(){if(!(C&&(C.creneaux||[]).length))remplir(f)})}
  if(c.heure&&c.heure.tagName==='SELECT'&&cr.length){var v=c.heure.value;c.heure.innerHTML='';var o=document.createElement('option');o.value='';o.textContent='Choisir une heure';c.heure.appendChild(o);
    cr.forEach(function(h){var x=document.createElement('option');x.value=h;x.textContent=h.replace(':','h');c.heure.appendChild(x)});c.heure.value=cr.indexOf(v)>=0?v:''}
  else if(c.heure&&c.heure.tagName==='INPUT'&&cr.length){var dl=document.getElementById('trResaCreneaux');if(!dl){dl=document.createElement('datalist');dl.setAttribute('data-tr-ajout','');dl.id='trResaCreneaux';document.body.appendChild(dl)}dl.innerHTML=cr.map(function(h){return '<option value="'+h+'">'}).join('');c.heure.setAttribute('list','trResaCreneaux')}
  if(c.personnes&&c.personnes.tagName==='SELECT'){var w=c.personnes.value.match(/[0-9]+/);w=w?w[0]:'';c.personnes.innerHTML='';var o0=document.createElement('option');o0.value='';o0.textContent='Sélectionner';c.personnes.appendChild(o0);
    for(var i=1;i<=pm;i++){var y=document.createElement('option');y.value=String(i);y.textContent=i+(i>1?' personnes':' personne');c.personnes.appendChild(y)}c.personnes.value=w&&Number(w)<=pm?w:''}
  else if(c.personnes&&c.personnes.tagName==='INPUT'){c.personnes.min='1';c.personnes.max=String(pm)}
  if(c.date&&c.date.type==='date'){c.date.min=aujourdhui();c.date.max=plus(Number(K.jours_max)||60)}
  [].slice.call(f.querySelectorAll('.form-note,small,.form-feedback,.form-message,[id$=otice]')).forEach(function(x){if(/d[ée]mo|prototype|connect/i.test(x.textContent||''))x.textContent='Votre demande est transmise directement au restaurant, qui vous confirmera la disponibilité.'})}
function carteFermee(f){var R=(window.TR_DONNEES||{}).restaurant||{},tel=String(R.telephone||'').trim(),wa=String(R.whatsapp||'').replace(/\D/g,'');
  var k=f.__trFerme;if(!k){k=document.createElement('div');k.setAttribute('data-tr-ajout','');k.className='tr-resa-ferme';f.parentNode.insertBefore(k,f);f.__trFerme=k}
  if(!tel&&!wa){k.classList.add('tr-resa-cache');return}
  k.classList.remove('tr-resa-cache');k.innerHTML='<b>Réservation par téléphone</b>Pour réserver une table, contactez directement le restaurant'+(tel?' au <a href="tel:'+tel.replace(/[^+0-9]/g,'')+'">'+tel.replace(/[<>&]/g,'')+'</a>':'')+(wa?(tel?' ou':'')+' par <a href="https://wa.me/'+wa+'">WhatsApp</a>':'')+'.'}
function liensResa(ouvert){$$('a,button').forEach(function(a){if(a.closest('form')||a.closest('.tr-resa-ferme'))return;var t=(a.textContent||'').trim(),h=a.getAttribute('href')||'';
  if(/^#\//.test(h))return; // liens de page « #/reservation » : gérés par la navigation du site (masqués s'ils sont fermés)
  if(!(/r[ée]serv/i.test(t)&&t.length<60)||/command/i.test(t))return;a.classList.toggle('tr-resa-cache',!ouvert)})}
function appliquer(){var l=formes();
  // Réglages pas encore reçus : le formulaire reste utilisable (réservation activée par défaut) ; seul un « désactivé »
  // explicite du restaurant le remplace. Le serveur (tr_reserver) reste seul juge à l'envoi.
  var ouvert=!C||!!C.actif||!!D.edition;
  l.forEach(function(f){f.classList.remove('tr-resa-attente');
    if(ouvert){f.classList.remove('tr-resa-cache');if(f.__trFerme)f.__trFerme.classList.add('tr-resa-cache');remplir(f)}
    else{f.classList.add('tr-resa-cache');carteFermee(f)}});
  liensResa(ouvert)}
/* ---------- contrôle et envoi ---------- */
function controler(don){if(!C)return '';var R=(window.TR_DONNEES||{}).restaurant||{};
  if(!don.date)return 'Choisissez une date.';if(don.date<aujourdhui())return 'Choisissez une date à partir d’aujourd’hui.';
  if(C.jours_max&&don.date>plus(Number(C.jours_max)))return 'Les réservations sont ouvertes jusqu’à '+C.jours_max+' jours à l’avance.';
  var h=C.horaires||R.horaires;if(Array.isArray(h)&&h.length===7){var j=new Date(don.date+'T12:00:00').getDay(),x=h[j===0?6:j-1];if(x&&x.open===false)return 'Le restaurant est fermé ce jour-là : choisissez une autre date.'}
  if(!don.heure)return 'Choisissez une heure.';if((C.creneaux||[]).length&&C.creneaux.indexOf(don.heure)<0)return 'Choisissez l’un des horaires proposés.';if(!(C.creneaux||[]).length&&!heureOuverte(don.date,don.heure))return 'Le restaurant est fermé à cette heure-là : choisissez une heure pendant l’ouverture.';
  var t=new Date(don.date+'T'+don.heure+':00');if(t.getTime()<Date.now()+(Number(C.delai_minutes)||0)*60000)return 'Cet horaire est trop proche : choisissez un horaire plus tard.';
  if(don.personnes>(Number(C.personnes_max)||500))return 'Pour plus de '+C.personnes_max+' personnes, appelez directement le restaurant.';return ''}
function soumettre(f){if(f.__trEnvoi)return;
if(f.checkValidity&&!f.checkValidity()){if(f.reportValidity)f.reportValidity();return}
var c=champs(f),v=function(k){var x=c[k];if(!x)return '';if(x.tagName==='SELECT'){var o=x.options[x.selectedIndex];return String(x.value||(o?o.text:'')).trim()}return String(x.value||'').trim()};
var pt=v('personnes'),m=pt.match(/[0-9]+/),msg=v('message'),occ=v('occasion');if(/plus/i.test(pt))msg='Nombre indiqué : '+pt+(msg?' — '+msg:'');if(!c.personnes)msg='Nombre de personnes non précisé'+(msg?' — '+msg:'');
var hh=v('heure'),mh=/^(\d{1,2})\s*[:hH.]\s*(\d{2})?$/.exec(hh);if(mh)hh=('0'+mh[1]).slice(-2)+':'+(mh[2]||'00');
var don={nom:v('nom'),telephone:v('telephone'),email:v('email'),date:v('date'),heure:hh,personnes:m?+m[0]:1,occasion:occ,message:msg};
var err=controler(don);if(err){etat(f,err,false);return}
if(!f.__trCle){var a=new Uint8Array(16);crypto.getRandomValues(a);f.__trCle=[].map.call(a,function(b){return('0'+b.toString(16)).slice(-2)}).join('')}don.cle=f.__trCle;
var req=++n;att[req]=f;f.__trEnvoi=1;var b=f.querySelector('button[type=submit],input[type=submit],button:not([type])');if(b){b.disabled=true;b.__t=b.innerHTML;b.textContent='Envoi en cours…'}
etat(f,'Envoi de votre demande au restaurant…',null);parent.postMessage({trbPont:ID,action:'reservation',req:req,donnees:don},'*');
f.__trMin=setTimeout(function(){fin(req,{ok:false,message:'Le restaurant ne répond pas pour le moment. Vérifiez votre connexion puis réessayez.'})},20000)}
function formDe(t){var f=t&&t.closest?t.closest('form'):null;return f&&estResa(f)?f:null}
function inspecte(){return !!window.__trInspActif}
document.addEventListener('submit',function(e){var f=e.target;if(!f||f.tagName!=='FORM'||!estResa(f))return;e.preventDefault();e.stopImmediatePropagation();if(!inspecte())soumettre(f)},true);
document.addEventListener('click',function(e){if(inspecte())return;var b=e.target.closest&&e.target.closest('button,input[type=submit],input[type=image]');if(!b||!(b.type==='submit'||b.type==='image'))return;var f=b.form&&estResa(b.form)?b.form:formDe(b);if(!f)return;e.preventDefault();e.stopImmediatePropagation();soumettre(f)},true);
document.addEventListener('keydown',function(e){if(inspecte()||e.key!=='Enter'||e.shiftKey||!e.target||e.target.tagName==='TEXTAREA'||e.target.tagName==='BUTTON')return;var f=formDe(e.target);if(!f)return;e.preventDefault();soumettre(f)},true);
function fin(req,r){var f=att[req];if(!f)return;delete att[req];clearTimeout(f.__trMin);f.__trEnvoi=0;var b=f.querySelector('button[disabled],input[disabled][type=submit]');if(b){b.disabled=false;if(b.__t!=null)b.innerHTML=b.__t}
if(r.ok&&r.numero){etat(f,'✓ Demande '+(r.deja?'déjà enregistrée':'envoyée au restaurant')+' — référence '+r.numero+'. Vous serez recontacté(e) pour confirmer votre table.',true);f.__trCle=null;f.reset();remplir(f)}else etat(f,r.message||'La demande n’a pas pu être envoyée. Réessayez.',false)}
addEventListener('message',function(e){if(e.source!==parent||!e.data)return;if(e.data.trbResa===ID)fin(e.data.req,e.data);
  if(e.data.trbDonnees===ID&&e.data.d){D=e.data.d;C=D.resa||null;appliquer()}});
/* Lien « Réserver » d'une page sans formulaire : vers le formulaire de la page, sinon la fenêtre de réservation commune. */
document.addEventListener('click',function(e){if(e.defaultPrevented||inspecte())return;var a=e.target.closest&&e.target.closest('a');if(!a||a.closest('form'))return;var t=(a.textContent||'').trim(),h=a.getAttribute('href')||'';
if(!(/^#\/?(r[ée]serv|booking)/i.test(h)||(/r[ée]serv/i.test(t)&&t.length<60)))return;if(/^#\//.test(h)||(h&&h.charAt(0)!=='#'))return;
var ci=null;try{ci=h.length>1?document.getElementById(decodeURIComponent(h.slice(1))):null}catch(x){}var fo=ci?(ci.tagName==='FORM'?ci:ci.querySelector('form')):null;if(!fo)fo=formes()[0];
e.preventDefault();if(fo&&!fo.classList.contains('tr-resa-cache')){parent.postMessage({trbPont:ID,action:'defiler',y:Math.round(fo.getBoundingClientRect().top+scrollY)},'*');var x=champs(fo).nom||fo.querySelector('input');if(x)setTimeout(function(){try{x.focus({preventScroll:true})}catch(_){}},600)}else parent.postMessage({trbPont:ID,action:'reserver'},'*')});
appliquer();addEventListener('load',appliquer);})();`;
  /* « Couche vivante » des blocs isolés (thèmes Teranga et suivants) : relie le modèle aux VRAIES données du restaurant.
     Exécutée avant le JavaScript du thème : identité et coordonnées réelles, plats et catégories réels (choix du
     restaurateur : vedettes, ordre et catégories de la carte), « Ajouter au panier » relié au panier TerangaResto,
     liens « #/page » transmis à la page (le cadre ne navigue jamais lui-même), pages masquées ou réservations
     désactivées retirées des menus, formulaire de contact envoyé par WhatsApp/SMS, sections vides masquées sur le
     site public mais signalées dans l'éditeur, priorité de chargement à la photo de couverture. */
  const TR_CODE_VIVANT = String.raw`(function(){'use strict';
var ID=__ID__,PARTIEL=__PARTIEL__,D=window.TR_DONNEES||{},R=D.restaurant||{},V=D.vivant||{},ED=!!D.edition,cats=[],prods=[],panierN=0;
function $(s,r){return (r||document).querySelector(s)}
function $$(s,r){return [].slice.call((r||document).querySelectorAll(s))}
function post(o){o.trbPont=ID;try{parent.postMessage(o,'*')}catch(e){}}
function inspecte(){return !!window.__trInspActif}
function txt(e,t){if(e)e.textContent=t}
function prix(n){return Math.round(Number(n)||0).toLocaleString('fr-FR').replace(/[\u202f\u00a0\s]/g,'\u00a0')}
function initiales(n){var m=String(n||'').trim().split(/\s+/).filter(function(x){return /^[A-Za-zÀ-ÿ0-9]/.test(x)});return (m.length>1?m[0][0]+m[1][0]:(m[0]||'?').slice(0,2)).toUpperCase()}
var st=document.createElement('style');st.textContent='.tr-sans-photo{display:flex;align-items:center;justify-content:center;width:100%;height:100%;min-height:170px;aspect-ratio:4/3;background:linear-gradient(135deg,rgba(127,127,127,.22),rgba(127,127,127,.07));font:600 40px/1 Georgia,serif;letter-spacing:.04em;color:inherit;opacity:.9}'+
'.tr-ajouter{cursor:pointer;font:inherit}.tr-ajouter[aria-disabled=true]{opacity:.55;cursor:not-allowed}.tr-indispo{opacity:.72}[data-tr-produit]{cursor:pointer}'+
'.tr-panier-btn{display:inline-flex;align-items:center;gap:6px;cursor:pointer;font:inherit}.tr-panier-btn b{display:inline-flex;min-width:20px;height:20px;padding:0 6px;border-radius:99px;align-items:center;justify-content:center;font-size:11px;background:currentColor}.tr-panier-btn b span{filter:invert(1)}'+
'.tr-vide-edition{outline:2px dashed rgba(127,127,127,.6);outline-offset:-8px;position:relative}.tr-vide-edition:before{content:attr(data-tr-vide);position:absolute;z-index:5;left:16px;top:16px;max-width:calc(100% - 32px);padding:8px 12px;border-radius:8px;background:#1f2937;color:#fff;font:500 13px/1.4 system-ui,sans-serif}'+
'.lightbox{position:absolute!important;top:var(--tr-vue-haut,0px)!important;bottom:auto!important;height:var(--tr-vue-h,100vh)!important}'+
'.tr-masque{display:none!important}';
document.head.appendChild(st);

/* ---------- identité du restaurant (à la place du nom de démonstration du thème) ---------- */
function identite(){
  // Nom de démonstration du modèle lu dans son propre logo (pied de page « TERANGA SOLEIL », mot-symbole…).
  var nom=String(R.nom||'').trim(),lg=$('.footer-brand b')||$('.brand-word')||$('.brand b'),th=String(D.theme||(lg&&lg.textContent)||'').replace(/\s+/g,' ').trim();if(!nom)return;if(th.length<4)th='';
  $$('.brand-word').forEach(function(e){txt(e,nom)});
  $$('.brand').forEach(function(b){var t=$('b',b);if(t)txt(t,nom);var s=$('small',b);if(s&&th&&new RegExp(th.split(/\s+/).pop(),'i').test(s.textContent))txt(s,(R.type||'Restaurant').toUpperCase());
    var m=$('.brand-mark',b);if(m&&/^[A-Za-zÀ-ÿ]{1,3}$/.test((m.textContent||'').trim()))txt(m,initiales(nom))});
  if(th){var src=th.replace(/[.*+?^$\{\}()|[\]\\]/g,'\\$&'),re=new RegExp(src,'gi'),re1=new RegExp(src,'i'),w=document.createTreeWalker(document.body,4),n,l=[];while((n=w.nextNode()))if(re1.test(n.nodeValue))l.push(n);
    l.forEach(function(n){n.nodeValue=n.nodeValue.replace(re,function(m){return m===m.toUpperCase()?nom.toUpperCase():nom})})}
  // Mentions de démonstration du modèle : jamais visibles sur un vrai site.
  var REMP=[[/champs d.exemple|à remplacer avant publication/i,'Nos coordonnées et nos horaires, pour préparer votre venue.'],[/une fois le formulaire connect|pr[êe]t à être reli/i,'Indiquez vos préférences : l’équipe vous recontacte pour confirmer votre table.'],
    [/à adapter à votre établissement/i,'Nos plats, nos prix et nos catégories, mis à jour par le restaurant.']];
  var nomBas=nom.toLowerCase();
  $$('body *').forEach(function(e){if(e.children.length||/^(SCRIPT|STYLE|OPTION|TITLE|TEXTAREA|INPUT|SELECT)$/.test(e.tagName)||e.closest('form .tr-resa-etat'))return;var t=e.textContent||'';if(!t.trim()||t.toLowerCase().indexOf(nomBas)>=0)return;
    for(var i=0;i<REMP.length;i++)if(REMP[i][0].test(t)){e.textContent=REMP[i][1];return}
    if(/d[ée]monstration|\bd[ée]mo\b|à personnaliser|à renseigner|à remplacer|à modifier avant|prix d.exemple|prix indicatifs|connexion requise/i.test(t))e.classList.add('tr-masque')});
  $$('img[alt]').forEach(function(i){if(/d[ée]monstration|\bd[ée]mo\b/i.test(i.alt))i.alt='Photo d’ambiance — '+nom});
}
/* ---------- coordonnées réelles ---------- */
var JOURS=['Lundi','Mardi','Mercredi','Jeudi','Vendredi','Samedi','Dimanche'];
function horairesTexte(){var h=R.horaires;if(!Array.isArray(h)||h.length!==7)return '';var g=[];h.forEach(function(x,i){var v=x&&x.open?(x.from+'–'+x.to):'Fermé',d=g[g.length-1];if(d&&d.v===v)d.f=i;else g.push({d:i,f:i,v:v})});
  return g.map(function(x){return (x.d===x.f?JOURS[x.d]:JOURS[x.d]+'–'+JOURS[x.f])+' : '+x.v.replace(/:/g,'h')}).join(' · ')}
function coordonnees(){
  var adr=[R.adresse,R.ville].filter(Boolean).join(', '),tel=String(R.telephone||'').trim(),hor=horairesTexte();
  // Téléphone absent du modèle : une ligne est ajoutée sur le modèle des autres coordonnées.
  var cds=$$('.contact-detail');if(tel&&cds.length&&!cds.some(function(c){return /t[ée]l[ée]phone|appel/i.test((($('b',c)||{}).textContent)||'')})){var nv=cds[0].cloneNode(true);nv.setAttribute('data-tr-ajout','');txt($('b',nv),'Téléphone');cds[0].parentNode.insertBefore(nv,cds[0].nextSibling)}
  $$('.contact-detail').forEach(function(c){var b=$('b',c),s=$('span',c)||c.lastElementChild,k=(b&&b.textContent||'').toLowerCase();if(!s||s===b)return;
    if(/adresse/.test(k)){if(adr)txt(s,adr);else c.classList.add('tr-masque')}
    else if(/t[ée]l[ée]phone|appel/.test(k)){if(tel){s.innerHTML='';var a=document.createElement('a');a.href='tel:'+tel.replace(/[^+0-9]/g,'');a.textContent=tel;s.appendChild(a)}else c.classList.add('tr-masque')}
    else if(/horaire/.test(k)){if(hor){txt(b,'Horaires');txt(s,hor)}}});
  $$('.footer-main p').forEach(function(p){if(/adresse|Dakar, Sénégal/i.test(p.textContent||'')&&/<br/i.test(p.innerHTML)){p.textContent='';var l=[R.adresse,R.ville].filter(Boolean);if(tel)l.push(tel);if(!l.length){p.classList.add('tr-masque');return}l.forEach(function(x,i){if(i)p.appendChild(document.createElement('br'));p.appendChild(document.createTextNode(x))})}});
}
/* ---------- produits réels ---------- */
function prepDonnees(){
  var dispo={};(D.categories||[]).forEach(function(c){dispo[c.cle]=c});
  var ordre=Array.isArray(V.categories)&&V.categories.length?V.categories.filter(function(k){return dispo[k]}):(D.categories||[]).map(function(c){return c.cle});
  var masq=V.categoriesMasquees||[];cats=ordre.filter(function(k){return masq.indexOf(k)<0}).map(function(k){return dispo[k]});
  var rang={};cats.forEach(function(c,i){rang[c.cle]=i});
  prods=(D.produits||[]).filter(function(p){return p&&p.nom&&(p.categorie==null||p.categorie===''||rang[p.categorie]!=null)}).map(function(p,i){return {p:p,i:i}})
    .sort(function(a,b){var x=rang[a.p.categorie],y=rang[b.p.categorie];x=x==null?999:x;y=y==null?999:y;return x-y||a.i-b.i}).map(function(x){return x.p});
}
function catDe(p){for(var i=0;i<cats.length;i++)if(cats[i].cle===p.categorie)return cats[i];return null}
var SEL_CARTE='.dish-card,.menu-item,.product-card,.plat-card,[data-tr-produit-modele]';
function groupes(){var g=[],vus=[];$$(SEL_CARTE).forEach(function(c){var p=c.parentElement;if(!p||vus.indexOf(p)>=0)return;if(c.parentElement.closest(SEL_CARTE))return;vus.push(p);
  var l=[].slice.call(p.children).filter(function(x){return x.matches(SEL_CARTE)});if(!p.__trModele)p.__trModele={el:l[0].cloneNode(true),n:l.length};g.push(p)});return g}
function estCarte(cont){var s=cont.closest('section')||cont.parentElement;return !!(cont.matches('.menu-grid,.menu-list,[data-tr-carte]')||(s&&s.parentElement&&$('[data-filter]',s.parentElement)))}
function remplirCarte(c,p){var cat=catDe(p),indispo=p.disponible===false;
  c.setAttribute('data-category',cat?cat.libelle:'');c.setAttribute('data-tr-produit',p.id);c.removeAttribute('hidden');c.classList.toggle('tr-indispo',indispo);
  var img=$('img',c);if(img){if(p.photo){img.onerror=null;if(p.vignette){img.onerror=function(){this.onerror=null;this.src=p.photo};img.src=p.vignette}else img.src=p.photo;img.alt=p.nom;img.removeAttribute('srcset');img.setAttribute('loading','lazy');img.setAttribute('decoding','async')}else{var ph=document.createElement('span');ph.className='tr-sans-photo';ph.setAttribute('data-tr-ajout','');ph.setAttribute('aria-hidden','true');ph.textContent=initiales(p.nom);img.parentNode.replaceChild(ph,img)}}
  $$('[class*=category],[class*=categorie],.menu-item-image>span,.dish-image>span',c).forEach(function(e){if(e.closest(SEL_CARTE)!==c)return;if(cat)txt(e,cat.libelle);else e.classList.add('tr-masque')});
  var t=$('h2,h3,h4',c);txt(t,p.nom);
  var d=null;$$('p',c).some(function(x){if(!x.querySelector('a,button,strong,[class*=price]')&&!/price|prix/.test(x.className)){d=x;return true}});if(d){if(p.description){txt(d,p.description);d.classList.remove('tr-masque')}else d.classList.add('tr-masque')}
  var pr=$('[class*=price],[class*=prix]',c)||$('[class*=bottom] strong,[class*=meta] strong,strong',c);if(pr){if($('small',pr))pr.innerHTML=prix(p.prix)+' <small>FCFA</small>';else txt(pr,prix(p.prix)+'\u00a0FCFA')}
  // Les liens du modèle gardent leur balise (donc le style du thème) et deviennent « Ajouter au panier ».
  var aj=null;$$('a,button',c).forEach(function(a){if(a.closest(SEL_CARTE)!==c)return;
    if($('img,.tr-sans-photo',a)){a.setAttribute('href','#');a.setAttribute('data-tr-ouvrir',p.id);a.setAttribute('aria-label','Voir '+p.nom);return}
    if(aj){a.classList.add('tr-masque');return}aj=a});
  if(!aj){var z=pr&&pr.parentElement||c;aj=document.createElement('a');aj.className='text-link';aj.setAttribute('data-tr-ajout','');z.appendChild(aj)}
  aj.classList.add('tr-ajouter');aj.setAttribute('href','#');aj.setAttribute('role','button');aj.setAttribute('data-tr-ajouter',p.id);
  if(indispo)aj.setAttribute('aria-disabled','true');else aj.removeAttribute('aria-disabled');
  aj.textContent=indispo?'Indisponible':(p.variantes?'Choisir ↗':'Ajouter +');aj.setAttribute('aria-label',(indispo?'Indisponible : ':'Ajouter au panier : ')+p.nom);
}
function vedettes(n){var l=[];if(Array.isArray(V.vedettes)&&V.vedettes.length){V.vedettes.forEach(function(id){for(var i=0;i<prods.length;i++)if(String(prods[i].id)===String(id)&&l.indexOf(prods[i])<0)l.push(prods[i])})}
  // Sans choix (ou si les plats choisis ont tous été retirés du menu) : sélection automatique, plats avec photo d'abord.
  if(!l.length){l=prods.filter(function(p){return p.photo&&p.disponible!==false}).concat(prods.filter(function(p){return !(p.photo&&p.disponible!==false)}))}
  return l.slice(0,n)}
// Thème qui affiche déjà lui-même les vrais plats (TR_DONNEES / TR.ajouterAuPanier, ex. NAYA) : ses cartes ne sont pas touchées.
function produits(){prepDonnees();if(PARTIEL)return;
  groupes().forEach(function(cont){var m=cont.__trModele,carte=estCarte(cont),accueil=!D.page,l;
    if(carte)l=prods;else l=vedettes(accueil?Math.max(1,Math.min(12,Number(V.nbAccueil)||m.n)):Math.max(m.n,Math.min(24,(V.vedettes||[]).length||m.n)));
    [].slice.call(cont.children).forEach(function(x){if(x.matches(SEL_CARTE))cont.removeChild(x)});
    var ref=cont.firstChild;l.forEach(function(p){var c=m.el.cloneNode(true);remplirCarte(c,p);cont.insertBefore(c,ref)});
    var sec=cont.closest('section')||cont;sec.classList.remove('tr-masque','tr-vide-edition');
    if(!l.length){if(ED){sec.classList.add('tr-vide-edition');sec.setAttribute('data-tr-vide',carte?'Aucun plat à afficher : ajoutez vos plats dans « Menu » (section masquée sur votre site tant qu’elle est vide).':'Aucun plat mis en avant : choisissez-les dans « Contenu du site » (section masquée sur votre site tant qu’elle est vide).')}else sec.classList.add('tr-masque')}
    if(carte)filtres(cont)});
}
function filtres(cont){var zone=(cont.closest('section')||cont).parentElement,row=zone&&$('[data-filter]',zone);if(!row)return;row=row.parentElement;
  var mod=row.__trMod||(row.__trMod=$('[data-filter]',row).cloneNode(true)),pres={};prods.forEach(function(p){var c=catDe(p);if(c)pres[c.cle]=c});
  var l=[{f:'Tous',t:'Tout voir'}].concat(cats.filter(function(c){return pres[c.cle]}).map(function(c){return {f:c.libelle,t:c.libelle}}));
  $$('[data-filter]',row).forEach(function(b){row.removeChild(b)});
  l.forEach(function(x,i){var b=mod.cloneNode(true);b.setAttribute('data-filter',x.f);b.textContent=x.t;b.classList.toggle('is-active',!i);row.appendChild(b)});
  row.classList.toggle('tr-masque',l.length<3);var e=$('.empty-state',zone);if(e)e.hidden=true}
function filtrer(b){var row=b.parentElement,zone=row.closest('section')&&row.closest('section').parentElement||document,f=b.getAttribute('data-filter'),n=0;
  $$('[data-filter]',row).forEach(function(x){x.classList.toggle('is-active',x===b)});
  $$('[data-tr-produit]',zone).forEach(function(c){var ok=f==='Tous'||c.getAttribute('data-category')===f;c.hidden=!ok;if(ok)n++});var e=$('.empty-state',zone);if(e)e.hidden=n!==0}
/* ---------- galerie : photos du restaurant quand il en a ---------- */
function galerie(){var g=(R.galerie||[]).filter(Boolean);if(!g.length)return;
  $$('.mini-gallery').forEach(function(m){var im=$$('img',m);im.forEach(function(i,k){if(k<g.length){i.src=g[k];i.alt='Photo de '+(R.nom||'notre restaurant')}else i.classList.add('tr-masque')})});
  var bt=$$('[data-gallery]');bt.forEach(function(b,k){if(k<g.length){b.setAttribute('data-gallery',g[k]);var i=$('img',b);if(i){i.src=g[k];i.alt='Photo de '+(R.nom||'notre restaurant')}}else b.classList.add('tr-masque')})}
/* ---------- navigation, réservation, panier ---------- */
function cheminDe(h){var m=/^#\/([a-z0-9-]{0,40})$/.exec(h||'');return m?m[1]:null}
function pageOk(ch){if(ch==null)return false;if(ED)return !D.pages||D.pages.indexOf(ch)>=0;if((V.pagesMasquees||[]).indexOf(ch)>=0)return false;if(/^r[ée]serv/.test(ch)&&D.resa&&!D.resa.actif)return false;return !D.pages||D.pages.indexOf(ch)>=0}
function liens(){
  // Boutons « Réserver » remplacés par « Commander » tant que les réservations sont fermées ; l'original est conservé
  // et rétabli dès que le restaurant les ouvre (réglages lus après le premier affichage).
  $$('[data-tr-commander]').forEach(function(a){var o=a.__trOrig;if(o&&pageOk(o.ch)){a.setAttribute('href',o.h);a.innerHTML=o.x;a.removeAttribute('data-tr-commander')}});
  $$('a[href^="#/"]').forEach(function(a){var ch=cheminDe(a.getAttribute('href'));if(ch==null)return;var ok=pageOk(ch);
    if(!ok&&/^r[ée]serv/.test(ch)&&!a.__trOrig)a.__trOrig={ch:ch,h:a.getAttribute('href'),x:a.innerHTML};
    if(a.classList.contains('header-cta')||a.matches('.button,.button-light,.button-primary')){if(!ok&&/^r[ée]serv/.test(ch)){a.setAttribute('href','#/menu');var s=$('span',a);a.textContent=a.classList.contains('header-cta')?'Commander ':'Découvrir la carte ';if(s)a.appendChild(s);else a.appendChild(document.createTextNode('↗'));a.setAttribute('data-tr-commander','')}else a.classList.toggle('tr-masque',!ok);return}
    a.classList.toggle('tr-masque',!ok)});
  // Sections qui n'ont de sens qu'avec les réservations (bandeau « Réserver une table » sans autre lien).
  var h=$('.site-header');if(h&&!$('.tr-panier-btn',h)){var c=$('.header-cta',h),b=document.createElement('button');b.setAttribute('data-tr-ajout','');b.type='button';b.className=(c?c.className.replace('header-cta',''):'')+' header-cta tr-panier-btn';b.setAttribute('data-tr-panier','');b.setAttribute('aria-label','Ouvrir le panier');b.innerHTML='Panier <b><span>0</span></b>';if(c)c.parentNode.insertBefore(b,c.nextSibling);else h.appendChild(b)}
  majPanier();
}
function majPanier(){$$('.tr-panier-btn b span').forEach(function(s){s.textContent=String(panierN)});$$('.tr-panier-btn').forEach(function(b){b.classList.toggle('tr-masque',!panierN)})}
function pageInterdite(){if(ED||!D.page)return false;if((V.pagesMasquees||[]).indexOf(D.page)>=0)return true;return /^r[ée]serv/.test(D.page)&&D.resa&&!D.resa.actif}
/* ---------- formulaire de contact : message envoyé par WhatsApp ou SMS au restaurant (aucun faux envoi) ---------- */
function contact(){$$('form').forEach(function(f){if(/reserv|booking|resa/i.test(f.className+' '+f.id))return;if(!/contact/i.test(f.className+' '+f.id)&&!$('textarea',f))return;
  f.classList.remove('demo-form');f.setAttribute('data-tr-contact','');var wa=String(R.whatsapp||'').replace(/\D/g,''),tel=String(R.telephone||'').replace(/[^+0-9]/g,'');
  if(!wa&&!tel){(f.closest('section')&&$$('form',f.closest('section')).length===1?f:f).classList.add('tr-masque');return}
  var n=$('.form-note',f);if(n){n.classList.remove('tr-masque');n.textContent=wa?'Votre message s’ouvrira dans WhatsApp, adressé directement au restaurant.':'Votre message s’ouvrira dans votre application SMS, adressé directement au restaurant.'}
  var b=$('button[type=submit],button:not([type])',f);if(b&&/envoyer/i.test(b.textContent))b.firstChild&&b.firstChild.nodeType===3&&(b.firstChild.nodeValue=wa?'Envoyer par WhatsApp ':'Envoyer par SMS ')})}
function envoyerContact(f){if(f.checkValidity&&!f.checkValidity()){f.reportValidity&&f.reportValidity();return}
  var v=function(n){var e=f.elements[n];return e?String(e.value||'').trim():''},nom=v('name')||v('nom'),mail=v('email'),msg=v('message');
  var t='Bonjour '+(R.nom||'')+', '+msg+(nom?'\n— '+nom:'')+(mail?' ('+mail+')':''),wa=String(R.whatsapp||'').replace(/\D/g,''),tel=String(R.telephone||'').replace(/[^+0-9]/g,'');
  var url=wa?'https://wa.me/'+wa+'?text='+encodeURIComponent(t):'sms:'+tel+'?body='+encodeURIComponent(t);
  if(ED){var fb0=$('.form-feedback',f);if(fb0)fb0.textContent='Aperçu : sur votre site, ce bouton ouvre '+(wa?'WhatsApp':'les SMS')+' avec le message.';return}
  post({action:'ouvrir',url:url});var fb=$('.form-feedback',f);if(fb)fb.textContent=wa?'WhatsApp s’ouvre avec votre message : appuyez sur « Envoyer » pour le transmettre.':'Votre application SMS s’ouvre avec votre message.'}
/* ---------- clics ---------- */
document.addEventListener('click',function(e){if(inspecte())return;var t=e.target;if(!t||!t.closest)return;
  // Cadre isolé sans « allow-forms » : le navigateur bloque l'envoi AVANT l'événement submit -> le bouton est intercepté ici.
  var x=t.closest('button,input[type=submit]');if(x&&x.form&&x.form.hasAttribute('data-tr-contact')&&(x.type==='submit'||x.tagName==='BUTTON'&&!x.getAttribute('type'))){e.preventDefault();e.stopImmediatePropagation();envoyerContact(x.form);return}
  x=t.closest('[data-tr-ajouter]');if(x){e.preventDefault();e.stopImmediatePropagation();if(x.getAttribute('aria-disabled')!=='true')post({action:'ajouter',id:x.getAttribute('data-tr-ajouter')});return}
  x=t.closest('[data-tr-panier]');if(x){e.preventDefault();post({action:'panier'});return}
  x=t.closest('[data-filter]');if(x&&$('[data-tr-produit]')){e.preventDefault();e.stopImmediatePropagation();filtrer(x);return}
  x=t.closest('[data-tr-ouvrir]');if(x){e.preventDefault();e.stopImmediatePropagation();post({action:'produit',id:x.getAttribute('data-tr-ouvrir')});return}
  var a=t.closest('a[href]');
  if(!a){x=t.closest('[data-tr-produit]');if(x&&!t.closest('button,input,select,textarea,label')){post({action:'produit',id:x.getAttribute('data-tr-produit')})}return}
  var h=a.getAttribute('href')||'',ch=cheminDe(h);
  if(ch!=null){e.preventDefault();e.stopImmediatePropagation();var nav=a.closest('.site-nav');if(nav)nav.classList.remove('is-open');post({action:'aller',chemin:pageOk(ch)?ch:'menu'});return}
  if(/^#[A-Za-z][\w-]*$/.test(h)){var c=document.getElementById(h.slice(1));if(c){e.preventDefault();post({action:'defiler',y:Math.round(c.getBoundingClientRect().top+scrollY)})}return}
  if(/^(https:|tel:|mailto:|sms:)/i.test(h)){e.preventDefault();post({action:'ouvrir',url:h});return}
  if(h==='#'||h===''){e.preventDefault()}},true);
document.addEventListener('keydown',function(e){if(e.key!=='Enter'||!e.target||e.target.tagName==='TEXTAREA'||inspecte())return;var f=e.target.form;if(f&&f.hasAttribute('data-tr-contact')){e.preventDefault();envoyerContact(f)}},true);
document.addEventListener('submit',function(e){var f=e.target;if(!f||!f.hasAttribute||!f.hasAttribute('data-tr-contact'))return;e.preventDefault();e.stopImmediatePropagation();envoyerContact(f)},true);
/* ---------- mises à jour envoyées par la page (produits, panier, fenêtre visible) ---------- */
addEventListener('message',function(e){if(e.source!==parent||!e.data)return;var d=e.data;
  if(d.trbDonnees===ID&&d.d){D=d.d;R=D.restaurant||{};V=D.vivant||{};produits();liens();galerie();if(pageInterdite())post({action:'aller',chemin:'menu'})}
  if(d.trbPanier===ID){panierN=Number(d.n)||0;majPanier()}
  if(d.trbVue===ID){var r=document.documentElement.style;r.setProperty('--tr-vue-haut',Math.max(0,Number(d.haut)||0)+'px');r.setProperty('--tr-vue-h',Math.max(200,Number(d.h)||600)+'px')}});
try{if(pageInterdite())post({action:'aller',chemin:'menu'});coordonnees();identite();produits();galerie();liens();contact();panierN=Number(D.panier)||0;majPanier()}catch(err){try{console.error('TerangaResto (contenu du site) :',err)}catch(_){}}
// Première image visible chargée en priorité (couverture) ; les suivantes restent différées.
var h0=$('.hero img,.hero-slide img,.editorial-hero-photo img,.mast-image img,main img');if(h0){h0.setAttribute('fetchpriority','high');h0.removeAttribute('loading')}
// Autres photos de couverture (diaporama) : chargées tout de suite mais après la première, pour un défilement sans blanc.
$$('img').forEach(function(i){if(i===h0)return;if(i.closest('.hero,[data-slider]')){i.removeAttribute('loading');i.setAttribute('fetchpriority','low')}else if(!i.hasAttribute('loading'))i.setAttribute('loading','lazy');if(!i.hasAttribute('decoding'))i.setAttribute('decoding','async')});
})();`;
  function trbCssVhCadre(css) {
    return String(css || '').replace(/(^|[^\w.#-])(-?\d*\.?\d+)(?:d|s|l)?vh\b/gi, (m, avant, n) => `${avant}calc(${n} * var(--tr-vh, 1vh))`);
  }
  /* ---------- « Mon thème » : retouches propres au restaurant DANS un bloc de code isolé ----------
     Chaque élément est désigné par son chemin (balise:nth-of-type depuis <body>) ; la version du thème étant figée
     pour le restaurant, ce chemin est stable. Valeurs revalidées ici : texte (textContent), image https, lien sûr,
     styles via declarations() (mêmes contrôles que les éléments construits), masquage. */
  function retouchesPropres(r) {
    const out = {};
    Object.keys(r || {}).slice(0, 400).forEach(ch => {
      if (!/^[a-z0-9:>()\-_ ]{1,600}$/i.test(ch)) return; const x = r[ch] || {}, o = {};
      if (typeof x.texte === 'string') o.texte = x.texte.slice(0, 2000);
      if (x.src != null) { const u = urlImg(x.src); if (u && !/^data:/.test(u)) o.src = u; }
      if (x.href != null) { const u = urlLien(x.href); if (u) o.href = u; }
      if (x.masque) o.masque = 1;
      if (x.image != null) { const u = urlImg(x.image); if (u && !/^data:/.test(u)) o.image = u; }
      // Diaporama (couverture à plusieurs photos) : liste ordonnée des emplacements conservés ; o = index d'origine, -1 = photo ajoutée.
      if (Array.isArray(x.diapos)) o.diapos = x.diapos.slice(0, 12).map(d => { const i = parseInt(d && d.o, 10); if (!Number.isFinite(i) || i < -1 || i > 50) return null; const r = {o: i}; if (d.src != null) { const u = urlImg(d.src); if (u && !/^data:/.test(u)) r.src = u; } return i === -1 && !r.src ? null : r; }).filter(Boolean);
      const d = declarations(x.style); if (d) o.css = d;
      if (Object.keys(o).length) out[ch] = o;
    });
    return out;
  }
  /* Couvertures à plusieurs photos (diaporamas) d'un bloc isolé : détection AVANT le JavaScript du thème (pour que son
     diaporama compte les photos réellement présentes), puis application de la liste choisie par le restaurant : remplacer,
     retirer, réordonner, ajouter (copie de la première diapositive). 1 photo : couverture fixe (commandes masquées) ;
     0 photo : première diapositive conservée sans image (fond du thème). Chemins d'origine mémorisés (__trc / __trIdx)
     pour que les autres retouches et l'inspecteur continuent de viser les bons éléments. */
  const TR_CODE_DIAPOS = `(function(){var R=__R__,D=[],IDX={};window.__trIdx=IDX;window.__trDiapos=D;
function chemin(e){var p=[];while(e&&e.nodeType===1&&e!==document.body){var i=1,s=e;while((s=s.previousElementSibling))if(s.tagName===e.tagName)i++;p.unshift(e.tagName.toLowerCase()+':nth-of-type('+i+')');e=e.parentElement}return p.length?'body>'+p.join('>'):''}
function urlDe(s){var m=/url\\((?:&quot;|["'])?([^"')&]+)/.exec(s||'');return m?m[1]:''}
function photo(e){var i=e.querySelector('img');return i?(i.getAttribute('src')||''):urlDe(e.getAttribute('style'))||(function(){var x=e.querySelector('[style*="url("]');return x?urlDe(x.getAttribute('style')):''})()}
function diaposDe(c){var g={};[].forEach.call(c.children,function(e){var cl=typeof e.className==='string'?e.className.split(/\\s+/).filter(function(x){return /slide|diapo|carousel-item/i.test(x)&&!/slider|slides|control|dot|arrow|count|nav|back|copy|wrap|track/i.test(x)})[0]:null;if(cl&&photo(e))(g[cl]=g[cl]||[]).push(e)});var b=null;for(var k in g)if(!b||g[k].length>b.length)b=g[k];return b&&b.length>=2?b:null}
[].forEach.call(document.body.getElementsByTagName('*'),function(c){for(var i=0;i<D.length;i++)if(D[i].el.contains(c))return;var l=diaposDe(c);if(l)D.push({el:c,c:chemin(c),l:l,info:l.map(function(s,i){var t=s.querySelector('h1,h2,h3');return{o:i,src:photo(s),titre:t?(t.textContent||'').trim().slice(0,60):''}})})});
D.forEach(function(d){[d.el].concat([].slice.call(d.el.getElementsByTagName('*'))).forEach(function(e){e.__trc=chemin(e);IDX[e.__trc]=e})});
function poser(e,u){var i=e.querySelector('img');if(i){i.setAttribute('src',u);i.removeAttribute('srcset');i.removeAttribute('loading')}[e].concat([].slice.call(e.querySelectorAll('[style*="url("]'))).forEach(function(x){var s=x.getAttribute('style');if(s&&/url\\(/.test(s))x.setAttribute('style',s.replace(/url\\([^)]*\\)/g,'url("'+u+'")'))})}
function vider(e){[].forEach.call(e.querySelectorAll('img'),function(i){i.style.setProperty('display','none','important')});[e].concat([].slice.call(e.querySelectorAll('[style*="url("]'))).forEach(function(x){var s=x.getAttribute('style');if(s)x.setAttribute('style',s.replace(/url\\([^)]*\\)/g,'none'))})}
D.forEach(function(d){var x=R[d.c];if(!x||!Array.isArray(x.diapos))return;var L=x.diapos,o=d.l,par=o[0].parentNode,ref=o[o.length-1].nextSibling,pris=[];
while(ref&&o.indexOf(ref)>=0)ref=ref.nextSibling;
var act=['is-active','active','is-current','current','is-selected','selected'].filter(function(k){return o.some(function(e){return e.classList.contains(k)})})[0];
var n=L.map(function(y){var b=y.o>=0?o[y.o]:null,e;if(b&&pris.indexOf(b)<0){e=b;pris.push(b)}else if(b||y.src){e=(b||o[0]).cloneNode(true);e.__trclone=1}else return null;if(y.src)poser(e,y.src);return e}).filter(Boolean);
if(!n.length){n=[o[0]];vider(o[0]);d.el.setAttribute('data-tr-sans-photo','')}
o.forEach(function(e){if(n.indexOf(e)<0&&e.parentNode)e.parentNode.removeChild(e)});n.forEach(function(e,i){par.insertBefore(e,ref);if(act)e.classList.toggle(act,i===0);if(e.hasAttribute('data-slide'))e.setAttribute('data-slide',String(i));if(i)e.setAttribute('aria-hidden','true');else e.removeAttribute('aria-hidden')});
if(n.length<2)[].forEach.call(d.el.querySelectorAll('[class*=control],[class*=dots],[class*=arrow],[class*=count],[class*=pagination],[class*=indicator],[data-prev],[data-next]'),function(c){if(!n.some(function(s){return s.contains(c)}))c.style.setProperty('display','none','important')});
[].forEach.call(d.el.querySelectorAll('[class*=count]'),function(c){var w=document.createTreeWalker(c,4),t;while((t=w.nextNode()))t.nodeValue=t.nodeValue.replace(/(\\/\\s*)(0?)([0-9]+)/,function(m,a,z){var v=String(n.length);return a+(z&&v.length<2?'0':'')+v})})})})();`;
  const TR_CODE_RETOUCHES = `(function(){var ID=__ID__,R=__R__,orig=new Map(),actifs={};
function aj(x){return !!(x.__trclone||(x.hasAttribute&&x.hasAttribute('data-tr-ajout')))}
/* Même calcul de position que l'inspecteur : les éléments ajoutés par TerangaResto (data-tr-ajout, copies) ne comptent pas. */
function el(c){var x=window.__trIdx&&window.__trIdx[c];if(x)return x;var m=/^body>(.+)$/.exec(c||'');if(!m)return null;var cur=document.body,seg=m[1].split('>');for(var k=0;k<seg.length&&cur;k++){var q=/^([a-z0-9-]+):nth-of-type\\((\\d+)\\)$/.exec(seg[k]);if(!q)return null;var n=+q[2],t=q[1].toUpperCase(),nx=null;for(var j=0;j<cur.children.length;j++){var y=cur.children[j];if(y.tagName===t&&!aj(y)&&!--n){nx=y;break}}cur=nx}return cur}
function sauver(e){if(!orig.has(e))orig.set(e,{x:e.innerHTML,t:e.children.length?null:e.textContent,s:e.getAttribute('src'),h:e.getAttribute('href'),c:e.getAttribute('style')})}
function remettre(e){var o=orig.get(e);if(!o)return;if(e.querySelector('img.trp-logo-img'))e.innerHTML=o.x;if(o.t!=null)e.textContent=o.t;if(o.s!=null)e.setAttribute('src',o.s);if(o.h!=null)e.setAttribute('href',o.h);if(o.c==null)e.removeAttribute('style');else e.setAttribute('style',o.c)}
function appliquer(){Object.keys(actifs).forEach(function(c){if(!R[c]){var e=el(c);if(e)remettre(e);delete actifs[c]}});
Object.keys(R).forEach(function(c){var e=el(c),x=R[c];if(!e)return;sauver(e);remettre(e);actifs[c]=1;
var plat=e.closest&&e.closest('[data-tr-produit]');/* contenu d'un plat : toujours celui du menu (nom, photo, prix), jamais une ancienne retouche */
if(!plat&&x.texte!=null&&!e.children.length)e.textContent=x.texte;if(!plat&&x.src&&e.tagName==='IMG'){e.setAttribute('src',x.src);e.removeAttribute('srcset')}
if(!plat&&x.href&&e.tagName==='A')e.setAttribute('href',x.href);if(x.image&&e.tagName!=='IMG'){var im=e.querySelector('img.trp-logo-img');if(!im){e.textContent='';im=document.createElement('img');im.className='trp-logo-img';im.alt='';im.style.cssText='max-height:72px;max-width:100%;width:auto;height:auto;display:inline-block;vertical-align:middle';e.appendChild(im)}im.src=x.image}if(x.css)e.setAttribute('style',(orig.get(e).c||'')+';'+x.css.split(';').map(function(d){return d?d+' !important':''}).join(';'));if(x.masque)e.style.setProperty('display','none','important')})}
window.__trRetoucher=function(r){R=r||{};appliquer()};
addEventListener('message',function(e){if(e.source===parent&&e.data&&e.data.trbRetouches===ID){window.__trRetoucher(e.data.r)}});
appliquer();addEventListener('load',appliquer);setTimeout(appliquer,400);setTimeout(appliquer,1600)})();`;
  const TR_CODE_INSPECTEUR = `(function(){var ID=__ID__,actif=true,sel=null;window.__trInspActif=true;
var st=document.createElement('style');st.textContent='.trp-s{outline:1px dashed #2563eb!important;outline-offset:2px;cursor:pointer}.trp-x{outline:2px solid #2563eb!important;outline-offset:2px}';document.head.appendChild(st);
function aj(x){return !!(x.__trclone||(x.hasAttribute&&x.hasAttribute('data-tr-ajout')))}
function chemin(e){for(var a=e;a&&a.nodeType===1;a=a.parentElement)if(aj(a))return '';if(e.__trc)return e.__trc;var p=[];while(e&&e.nodeType===1&&e!==document.body){var i=1,s=e;while((s=s.previousElementSibling))if(s.tagName===e.tagName&&!aj(s))i++;p.unshift(e.tagName.toLowerCase()+':nth-of-type('+i+')');e=e.parentElement}return p.length?'body>'+p.join('>'):''}
function trouver(c){var x=window.__trIdx&&window.__trIdx[c];if(x)return x;var m=/^body>(.+)$/.exec(c||'');if(!m)return null;var cur=document.body,seg=m[1].split('>');for(var k=0;k<seg.length&&cur;k++){var q=/^([a-z0-9-]+):nth-of-type\\((\\d+)\\)$/.exec(seg[k]);if(!q)return null;var n=+q[2],t=q[1].toUpperCase(),nx=null;for(var j=0;j<cur.children.length;j++){var y=cur.children[j];if(y.tagName===t&&!aj(y)&&!--n){nx=y;break}}cur=nx}return cur}
function diaporama(e){var D=window.__trDiapos||[];for(var i=0;i<D.length;i++)if(D[i].el.contains(e))return{c:D[i].c,diapos:D[i].info};return null}
function info(e){var cs=getComputedStyle(e),t=e.tagName;return{dessous:dessous(e),dessus:dessus(e),decor:decor(e),plat:!!(e.closest&&e.closest('[data-tr-produit]')),chemin:chemin(e),diaporama:diaporama(e),balise:t.toLowerCase(),feuille:!e.children.length,texte:e.children.length?'':(e.textContent||'').trim().slice(0,2000),src:t==='IMG'?e.currentSrc||e.src:'',href:t==='A'?e.getAttribute('href')||'':'',
reseau:t==='A'&&/facebook|instagram|tiktok|youtube|linkedin|snapchat|pinterest|wa\\.me|whatsapp|twitter|x\\.com|threads|t\\.me/i.test(e.getAttribute('href')||''),
fondImage:/url\\(/.test(cs.backgroundImage)?cs.backgroundImage:'',fondReel:(function(n){while(n&&n.nodeType===1){var b=getComputedStyle(n).backgroundColor;if(b&&!/rgba\\([^)]*,\\s*0\\)|transparent/.test(b))return b;n=n.parentElement}return 'rgb(255, 255, 255)'})(e),style:{couleur:cs.color,fond:cs.backgroundColor,taillePolice:cs.fontSize,graisse:cs.fontWeight,police:cs.fontFamily,alignement:cs.textAlign}}}
var sv=null;function cible0(t){while(t&&t.nodeType===1&&t!==document.body&&t!==document.documentElement){if(t.children.length===0||/^(IMG|A|BUTTON|H[1-6]|P|LI|SPAN|SVG|I)$/.test(t.tagName))return t;if(t.getBoundingClientRect().height<2){t=t.parentElement;continue}return t}return null}
/* Calque décoratif vide (voile, dégradé) posé sur une photo : le clic vise la photo dessous, pas le voile. */
function photo(x){if(!x||x.nodeType!==1)return false;if(x.tagName==='IMG')return true;return /url\\(/.test(getComputedStyle(x).backgroundImage)}
function vide(x){for(var i=0;i<x.children.length;i++)if(!(x.children[i].tagName==='IMG'&&x.children[i].classList.contains('trp-logo-img')))return false;return !(x.textContent||'').trim()}
function decor(x){return !!x&&x.nodeType===1&&x.tagName!=='IMG'&&vide(x)&&!/url\\(/.test(getComputedStyle(x).backgroundImage)}
function pile(e){var r=e.getBoundingClientRect();if(!document.elementsFromPoint||r.width<2||r.height<2)return [];return document.elementsFromPoint(Math.min(innerWidth-1,Math.max(0,r.left+r.width/2)),Math.min(innerHeight-1,Math.max(0,r.top+Math.min(r.height/2,innerHeight/2))))}
function fondDe(x){if(x.tagName==='IMG')return x.getAttribute('src')||'';var m=/url\\(["']?([^"')]+)/.exec(getComputedStyle(x).backgroundImage);return m?m[1]:''}
function dessous(e){if(!decor(e))return null;var l=pile(e),k=l.indexOf(e);if(k<0)return null;for(var i=k+1;i<l.length;i++){var x=l[i];if(x===document.body||x===document.documentElement)break;if(photo(x)&&!e.contains(x)){var c=chemin(x);return c?{chemin:c,img:x.tagName==='IMG',src:fondDe(x)}:null}if(!decor(x))break}return null}
function dessus(e){if(!photo(e))return [];var l=pile(e),k=l.indexOf(e),o=[];for(var i=0;i<k;i++){var x=l[i];if(decor(x)&&x.querySelector('img.trp-logo-img')){var c=chemin(x);if(c)o.push(c)}}return o}
function cible(t,ev){var c=cible0(t);if(!c||!ev||!decor(c)||!document.elementsFromPoint)return c;var l=document.elementsFromPoint(ev.clientX,ev.clientY);for(var i=0;i<l.length;i++){var x=l[i];if(x===c||x===document.body||x===document.documentElement)continue;if(photo(x)){var r=x.getBoundingClientRect();if(r.width>40&&r.height>40)return x}if(!decor(x))break}return c}
document.addEventListener('mouseover',function(e){if(!actif)return;var t=cible(e.target,e);if(sv&&sv!==t)sv.classList.remove('trp-s');sv=t;if(t)t.classList.add('trp-s')},true);
document.addEventListener('mouseout',function(e){if(sv&&!sv.contains(e.relatedTarget)){sv.classList.remove('trp-s');sv=null}},true);
document.addEventListener('click',function(e){if(!actif)return;var t=cible(e.target,e);if(!t)return;e.preventDefault();e.stopPropagation();choisir(t)},true);
function choisir(t){if(sel)sel.classList.remove('trp-x');sel=t;if(t){t.classList.add('trp-x');parent.postMessage({trbInsp:ID,action:'selection',info:info(t)},'*')}}
addEventListener('message',function(e){if(e.source!==parent||!e.data||e.data.trbInspCode!==ID)return;var d=e.data;if(d.actif!=null){actif=!!d.actif;window.__trInspActif=actif;if(!actif&&sv){sv.classList.remove('trp-s')}}
if(d.selection!==undefined){if(sel)sel.classList.remove('trp-x');sel=null;if(d.selection){var x=trouver(d.selection);if(x){sel=x;x.classList.add('trp-x');if(d.defiler)x.scrollIntoView({block:'center'})}}}
if(d.parent&&sel&&sel.parentElement&&sel.parentElement!==document.body)choisir(sel.parentElement);
if(d.arbre){var l=[],w=document.createTreeWalker(document.body,1);var n;while((n=w.nextNode())&&l.length<400){if(/^(SCRIPT|STYLE|LINK|META|NOSCRIPT|BR)$/.test(n.tagName))continue;var r=n.getBoundingClientRect();if(r.width<4||r.height<4)continue;if(!/^(IMG|A|BUTTON|H[1-6]|P|LI|SECTION|HEADER|FOOTER|NAV)$/.test(n.tagName)&&n.children.length)continue;l.push({chemin:chemin(n),balise:n.tagName.toLowerCase(),texte:(n.getAttribute('alt')||n.textContent||'').trim().slice(0,60)})}parent.postMessage({trbInsp:ID,action:'arbre',liste:l},'*')}});
parent.postMessage({trbInsp:ID,action:'pret'},'*')})();`;
  function retouchesCode(id, ctx) {
    const r = imagesLegeres(JSON.stringify(retouchesPropres(ctx.retouches && ctx.retouches[id])).replace(/</g, '\\u003c'));
    const typo = ctx.typoCode ? `<style>${ctx.typoCode.replace(/<\/style/gi, '')}</style>` : '';
    return `${typo}<script>${TR_CODE_RETOUCHES.replace('__ID__', JSON.stringify(id)).replace('__R__', r)}<\/script>${ctx.inspecteurCode ? `<script>${TR_CODE_INSPECTEUR.replace('__ID__', JSON.stringify(id))}<\/script>` : ''}`;
  }
  /* Typographie par rôle (titres, sous-titres, paragraphes, boutons, navigation, prix), valeurs contrôlées par declarations(). */
  const TYPO_ROLES = {titres: 'h1,h2', sous_titres: 'h3,h4,h5', paragraphes: 'p,li', descriptions: '[class*="desc"],.trb-p-desc', boutons: 'button,.trb-btn,.trb-p-btn,a[class*="btn"],a[class*="bouton"]', navigation: 'nav a,.trb-nav a,header a', prix: '[class*="prix"],[class*="price"],.trb-p-prix'};
  function cssTypo(t, portee) {
    if (!t || typeof t !== 'object') return '';
    return Object.keys(TYPO_ROLES).map(k => { const d = declarations(t[k]); if (!d) return ''; return TYPO_ROLES[k].split(',').map(x => (portee ? portee + ' ' : '') + x).join(',') + `{${d.split(';').filter(Boolean).map(x => x + '!important').join(';')}}`; }).join('\n');
  }
  /* Applique les surcharges d'un restaurant sur une COPIE de la définition (la définition du thème n'est jamais modifiée). */
  function appliquerSurcharges(defn, S) {
    if (!S || typeof S !== 'object' || !defn) return defn;
    const d = JSON.parse(JSON.stringify(defn)), N = S.noeuds && typeof S.noeuds === 'object' ? S.noeuds : {};
    if (S.tokens && typeof S.tokens === 'object') {
      d.tokens = Object.assign({}, d.tokens || {});
      Object.keys(S.tokens).forEach(k => { const v = S.tokens[k]; if (/^font/.test(k) ? police(v) : couleur(v) || longueur(v)) d.tokens[k] = v; });
    }
    const visiter = l => (Array.isArray(l) ? l : []).forEach(n => {
      const o = N[n && n.id];
      if (o && typeof o === 'object') {
        if (o.props && typeof o.props === 'object') n.props = Object.assign({}, n.props || {}, o.props);
        if (o.styles && typeof o.styles === 'object') { n.styles = Object.assign({d: {}, t: {}, m: {}}, n.styles || {}); ['d', 't', 'm'].forEach(k => { if (o.styles[k]) n.styles[k] = Object.assign({}, n.styles[k] || {}, o.styles[k]); }); }
        if (o.masque && typeof o.masque === 'object') n.masque = {d: !!o.masque.d, t: !!o.masque.t, m: !!o.masque.m};
        if (typeof o.survol === 'string' && ANIM_SURVOL[o.survol]) { n.anim = Object.assign({}, n.anim || {}); n.anim.survol = Object.assign({}, n.anim.survol || {}, {type: o.survol}); }
      }
      visiter(n && n.children);
    });
    pagesDe(d).forEach(p => visiter(p.sections));
    if (d.page && Array.isArray(d.page.sections) && !Array.isArray(d.pages)) visiter(d.page.sections);
    return d;
  }
  /* Poids des images des thèmes « bloc de code » : les photos de démonstration (Unsplash) et les images externes
     (Shopify) sont demandées à la largeur dont l'écran a besoin (800 à 1600 px selon l'écran et sa densité) et au
     format moderne quand l'hébergeur le propose. Les photos du restaurant (stockage TerangaResto) ne sont pas touchées ;
     rien n'est modifié dans les données : seule l'adresse téléchargée par le navigateur change.
     Mesuré en production (connexion 3G, ~1 Mbit/s) : les 13 photos Unsplash à 2200 px bloquaient le chargement. */
  function largeurImages() {
    const w = Math.min(1920, Math.max(320, (typeof window !== 'undefined' && (window.screen && window.screen.width || window.innerWidth)) || 1280));
    const d = Math.min(2, Math.max(1, (typeof window !== 'undefined' && window.devicePixelRatio) || 1));
    return Math.max(800, Math.min(1600, Math.ceil(w * d / 200) * 200));
  }
  function imagesLegeres(txt, W) {
    if (!txt || typeof txt !== 'string' || !/images\.unsplash\.com|cdn\.shopify\.com/.test(txt)) return txt;
    W = W || largeurImages();
    const ajuster = (u, cle, defaut) => {
      const esc = /&amp;/.test(u), x = esc ? u.replace(/&amp;/g, '&') : u, i = x.indexOf('?');
      const base = i < 0 ? x : x.slice(0, i), q = i < 0 ? [] : x.slice(i + 1).split('&').filter(Boolean);
      let vu = false; const l = q.map(kv => { const [k, v] = kv.split('='); if (k === cle) { vu = true; const n = parseInt(v, 10); return k + '=' + (n > 0 ? Math.min(n, W) : W); } return kv; });
      if (!vu) l.push(cle + '=' + W);
      defaut.forEach(([k, v]) => { if (!l.some(kv => kv.split('=')[0] === k)) l.push(k + '=' + v); });
      const r = base + '?' + l.join('&'); return esc ? r.replace(/&/g, '&amp;') : r;
    };
    return txt.replace(/https:\/\/images\.unsplash\.com\/[^\s"'()<>\\,]+/g, u => ajuster(u, 'w', [['auto', 'format']]))
      .replace(/https:\/\/cdn\.shopify\.com\/[^\s"'()<>\\,]+/g, u => ajuster(u, 'width', []));
  }
  window.TRB_IMAGES_LEGERES = imagesLegeres;
  function rendreCode(n, ctx) {
    const p = n.props || {};
    const html = remplacerVariables(p.html || '');
    if (String(p.js || '').trim() || p.rendu === 'isole') {
      // JavaScript : uniquement dans un cadre isolé (pas de même origine, aucun accès réseau, aucun accès à la page).
      const dd = donneesPubliques(ctx && ctx.vivantCtx), donnees = JSON.stringify(dd).replace(/</g, '\\u003c');
      TRB_INSCRIT[n.id] = {j: JSON.stringify(Object.assign({}, dd, {panier: 0})), n: dd.panier};
      // Unités vh : dans un cadre, 100vh = hauteur du cadre lui-même (qui suit le contenu) -> croissance sans fin.
      // Elles sont rapportées à la hauteur de la fenêtre de la page, transmise par la page (--tr-vh).
      const css = imagesLegeres(trbCssVhCadre(String(p.css || '').replace(/<\/style/gi, '')));
      // Couleurs choisies dans « Styles du site » : appliquées aux variables de couleur du thème isolé (quand il en a).
      const COUL = {primary: ['--primary', '--hibiscus', '--terra'], secondary: ['--accent', '--mango', '--olive'], dark: ['--deep', '--indigo'], lightBg: ['--paper', '--sand'], textMain: ['--ink']};
      const jt = (ctx && ctx.jetons) || {}, vars = [];
      Object.keys(COUL).forEach(k => { const c = couleur(jt[k]); if (c) COUL[k].filter(v => css.indexOf(v + ':') >= 0).forEach(v => vars.push(`${v}:${c}`)); });
      const cssJetonsCadre = vars.length ? `:root{${vars.join(';')}}` : '';
      const js = String(p.js || '').replace(/<\/script/gi, '<\\/script');
      const tete = Array.isArray(p.liens) ? p.liens.filter(u => /^https:\/\/[^\s"'<>]{3,500}$/.test(u)).slice(0, 10).map(u => `<link rel="stylesheet" href="${E(u)}">`).join('') : '';
      const corps = imagesLegeres(p.rendu === 'isole' ? String(html).replace(/<\s*base\b[^>]*>/gi, '').replace(/<\s*meta\b[^>]*http-equiv[^>]*>/gi, '') : assainir(html).html);
      // Pont contrôlé : le code isolé peut demander d'ajouter un produit (identifiant vérifié par la page) ou d'ouvrir le panier.
      const vivant = p.rendu === 'isole' && p.vivant !== false ? `<script>${TR_CODE_VIVANT.replace('__ID__', () => JSON.stringify(n.id)).replace('__PARTIEL__', /TR_DONNEES|TR\.(ajouterAuPanier|ouvrirProduit|commander)/.test(String(p.js || '')) ? 'true' : 'false')}<\/script>` : '';
      const pont = `window.TR={ajouterAuPanier:function(id){parent.postMessage({trbPont:${JSON.stringify(n.id)},action:'ajouter',id:String(id)},'*')},ouvrirProduit:function(id){parent.postMessage({trbPont:${JSON.stringify(n.id)},action:'produit',id:String(id)},'*')},ouvrirPanier:function(){parent.postMessage({trbPont:${JSON.stringify(n.id)},action:'panier'},'*')},commander:function(){parent.postMessage({trbPont:${JSON.stringify(n.id)},action:'commander'},'*')},allerAuMenu:function(){parent.postMessage({trbPont:${JSON.stringify(n.id)},action:'menu'},'*')},defiler:function(y){parent.postMessage({trbPont:${JSON.stringify(n.id)},action:'defiler',y:Number(y)||0},'*')}};`;
      const doc = `<!DOCTYPE html><html><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src https: data: blob:; media-src https: data:; style-src 'unsafe-inline' https:; font-src https: data:; script-src 'unsafe-inline' https://cdn.jsdelivr.net https://cdnjs.cloudflare.com https://unpkg.com"><meta name="viewport" content="width=device-width,initial-scale=1">${tete}<style>html,body{margin:0}${p.rendu === 'isole' ? '' : 'body{font-family:system-ui,sans-serif}'}${css}${cssJetonsCadre}</style></head><body>${corps}${ctx && (ctx.retouches || ctx.inspecteurCode) ? `<script>${TR_CODE_DIAPOS.replace('__R__', () => imagesLegeres(JSON.stringify(retouchesPropres(ctx.retouches && ctx.retouches[n.id])).replace(/</g, '\\u003c')))}<\/script>` : ''}<script>window.TR_DONNEES=${donnees};${pont}<\/script>${vivant}<script>${js}<\/script><script>${TR_CODE_MESURE.replace('__ID__', JSON.stringify(n.id))}<\/script><script>${TR_CODE_RESA.replace('__ID__', JSON.stringify(n.id))}<\/script>${ctx && (ctx.retouches || ctx.inspecteurCode || ctx.typoCode) ? retouchesCode(n.id, ctx) : ''}</body></html>`;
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
  const ANIM_CLIC = {aucune: 'Aucune', pression: 'Pression (rétrécit puis revient)', pulsation: 'Pulsation', secousse: 'Secousse', rebond: 'Rebond', onde: 'Onde lumineuse'};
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
@keyframes trb-clignotement{0%,100%{opacity:1}50%{opacity:.55}}
@keyframes trb-clic-pression{0%{transform:scale(1)}40%{transform:scale(.92)}100%{transform:scale(1)}}
@keyframes trb-clic-pulsation{0%{transform:scale(1)}50%{transform:scale(1.08)}100%{transform:scale(1)}}
@keyframes trb-clic-secousse{0%,100%{transform:translateX(0)}25%{transform:translateX(-5px)}75%{transform:translateX(5px)}}
@keyframes trb-clic-rebond{0%{transform:translateY(0)}35%{transform:translateY(-8px)}70%{transform:translateY(2px)}100%{transform:translateY(0)}}
@keyframes trb-clic-onde{0%{box-shadow:0 0 0 0 rgba(255,255,255,.65)}100%{box-shadow:0 0 0 18px rgba(255,255,255,0)}}
@keyframes trb-panier-ajout-rebond{0%,100%{transform:scale(1)}30%{transform:scale(1.35)}60%{transform:scale(.9)}}
@keyframes trb-panier-ajout-secousse{0%,100%{transform:rotate(0)}25%{transform:rotate(-14deg)}75%{transform:rotate(14deg)}}
@keyframes trb-panier-ajout-pulsation{0%{box-shadow:0 0 0 0 var(--primary,#e63946)}100%{box-shadow:0 0 0 16px transparent}}
@keyframes trb-toast{0%{opacity:0;transform:translate(-50%,20px)}12%,85%{opacity:1;transform:translate(-50%,0)}100%{opacity:0;transform:translate(-50%,10px)}}
@keyframes trb-p-fondu{from{opacity:0}to{opacity:1}}@keyframes trb-p-glisser{from{opacity:0;transform:translateY(24px)}to{opacity:1;transform:none}}@keyframes trb-p-zoom{from{opacity:0;transform:scale(.9)}to{opacity:1;transform:none}}`;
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
    const k = a.clic || {};
    if (k.type && k.type !== 'aucune' && ANIM_CLIC[k.type]) out.push(`${sel}.trb-clic-go{animation:trb-clic-${k.type} ${nombre(k.duree, 100, 2000, 450)}ms ease-out}`);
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
    if (s.fondImage === 'aucune') d.push('background-image:none');
    else if (im || g) d.push(`background-image:${[g, im ? `url('${im}')` : null].filter(Boolean).join(',')}`);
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

  /* Confinement CSS : celui de commun/16 s'il est chargé, sinon copie conforme (aperçu isolé du Studio). */
  function cssInterdit(css) {
    if (typeof trThemeCssInterdit === 'function') return trThemeCssInterdit(css);
    const c = String(css || '');
    if (/<|@import|@charset|@namespace|expression\s*\(|javascript:|vbscript:|behavior\s*:|-moz-binding/i.test(c)) return 'construction interdite';
    if (/url\s*\(\s*['"]?\s*(?!https:\/\/|data:image\/(png|jpe?g|webp|gif);)/i.test(c)) return 'url() non autorisée';
    if (/position\s*:\s*fixed/i.test(c)) return 'position: fixed interdit';
    return '';
  }
  function confiner(css, portee) {
    if (typeof trThemeConfinerCss === 'function') return trThemeConfinerCss(css, portee);
    const src = String(css || '').replace(/\/\*[\s\S]*?\*\//g, ''); if (cssInterdit(src)) return '';
    let i = 0;
    function bloc(pp) { let res = '';
      while (i < src.length) {
        const ouvre = src.indexOf('{', i), ferme = src.indexOf('}', i);
        if (ferme !== -1 && (ouvre === -1 || ferme < ouvre)) { i = ferme + 1; return res; }
        if (ouvre === -1) { i = src.length; return res; }
        const tete = src.slice(i, ouvre).trim(); i = ouvre + 1;
        if (/^@(media|supports)\b/i.test(tete)) { res += `${tete}{${bloc(pp)}}`; continue; }
        if (/^@(-webkit-)?keyframes\b/i.test(tete)) { let prof = 1, j = i; while (j < src.length && prof > 0) { if (src[j] === '{') prof++; else if (src[j] === '}') prof--; j++; } res += `${tete}{${src.slice(i, j - 1)}}`; i = j; continue; }
        const fin = src.indexOf('}', i); const corps = src.slice(i, fin === -1 ? src.length : fin); i = fin === -1 ? src.length : fin + 1;
        if (tete.startsWith('@')) continue;
        const sels = tete.split(',').map(x => x.trim()).filter(Boolean).map(x => /^(:root|html|body)$/i.test(x) ? pp : `${pp} ${x.replace(/^(html|body)\s+/i, '')}`);
        if (sels.length) res += `${sels.join(', ')}{${corps}}`;
      } return res; }
    return bloc(portee);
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
    if (n.css) css += confiner(n.css, sel);
    if (n.type === 'code' && n.props && n.props.css && !String(n.props.js || '').trim() && n.props.rendu !== 'isole') css += confiner(n.props.css, sel);
    return css;
  }
  function rendreNoeud(n, ctx, compte) {
    if (!n || !W[n.type]) return '';
    const w = W[n.type];
    ctx.css.push(cssNoeud(n, compte));
    const enfants = () => (Array.isArray(n.children) ? n.children : []).map(c => rendreNoeud(c, ctx, compte)).join('') || (ctx.editeur && w.enfants ? `<div class="trb-vide-zone" data-trb-vide="${E(n.id)}">Glissez un élément ici</div>` : '');
    let inner;
    try { inner = w.rendu(n, Object.assign({}, ctx, {enfants})); } catch (e) { inner = `<div class="trb-erreur">Élément « ${E(w.libelle)} » : ${E(e.message)}</div>`; }
    if (n.anim && n.anim.clic && n.anim.clic.type && n.anim.clic.type !== 'aucune') (ctx.clic = ctx.clic || {})[n.id] = 1;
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
  /* Pages : def.pages = [{id, nom, chemin, sections}] ; ancien format def.page = page d'accueil seule.
     Navigation publique par « #/chemin » (aucun rechargement, aucune nouvelle adresse côté serveur). */
  function pagesDe(defn) {
    if (defn && Array.isArray(defn.pages) && defn.pages.length) return defn.pages;
    return [{id: 'accueil', nom: 'Accueil', chemin: '', sections: (defn && defn.page && Array.isArray(defn.page.sections)) ? defn.page.sections : []}];
  }
  function cheminHash() { const m = /^#\/([a-z0-9-]{0,40})/.exec(location.hash || ''); return m ? m[1] : null; }
  function pageCourante(defn, o) {
    const l = pagesDe(defn), ch = o && o.page != null ? o.page : cheminHash();
    return (ch != null && l.find(p => (p.chemin || '') === ch)) || l[0];
  }
  function cssJetons(defn) {
    const t = (defn && defn.tokens) || {}, r = [];
    const pf = police(t.fontBody), ph = police(t.fontHeading), pb = police(t.fontButton);
    if (pf) r.push(`#trbPage{font-family:${famille(pf)}}`);
    if (ph) r.push(`#trbPage h1,#trbPage h2,#trbPage h3,#trbPage h4,#trbPage .trb-titre{font-family:${famille(ph)}}`);
    if (pb) r.push(`#trbPage .trb-btn,#trbPage .trb-p-btn{font-family:${famille(pb)}}`);
    const tb = longueur(t.tailleTexte); if (tb) r.push(`#trbPage{font-size:${tb}}`);
    if (t.interligne && isFinite(Number(t.interligne))) r.push(`#trbPage{line-height:${nombre(t.interligne, 1, 2.4, 1.6)}}`);
    if (t.graisseTitres && /^[1-9]00$/.test(String(t.graisseTitres))) r.push(`#trbPage h1,#trbPage h2,#trbPage h3,#trbPage .trb-titre{font-weight:${t.graisseTitres}}`);
    const el = longueur(t.espacementTitres); if (el) r.push(`#trbPage h1,#trbPage h2,#trbPage .trb-titre{letter-spacing:${el}}`);
    if (t.casseBoutons) r.push(`#trbPage .trb-btn{text-transform:${choix(t.casseBoutons, ['none', 'uppercase'], 'none')}}`);
    // Interactions du panier (thème) : ouverture/fermeture du tiroir d'origine, confirmation d'ajout.
    const pa = ((defn && defn.interactions) || {}).panier || {};
    const ouv = choix(pa.ouverture, ['glisser', 'fondu', 'zoom', 'aucune'], 'aucune');
    if (ouv !== 'aucune') r.push(`#view-storefront.trb-actif~#cartDrawerOverlay:not(.hidden)>div:last-child,body.trb-panier-anim #cartDrawerOverlay:not(.hidden)>div:last-child{animation:trb-tiroir-${ouv} ${nombre(pa.duree, 150, 1200, 380)}ms cubic-bezier(.2,.8,.2,1)}
@keyframes trb-tiroir-glisser{from{transform:translateX(100%)}to{transform:none}}@keyframes trb-tiroir-fondu{from{opacity:0}to{opacity:1}}@keyframes trb-tiroir-zoom{from{opacity:0;transform:scale(.92)}to{opacity:1;transform:none}}`);
    return r.join('\n');
  }
  function rendre(defn, cible, options) {
    const o = options || {}, page = pageCourante(defn, o);
    SRC = o.donnees === 'demo' ? DEMO : (o.donnees && typeof o.donnees === 'object' ? o.donnees : null);
    cible.__trbSrc = SRC; cible.__trbOpts = o;
    RESEAUX_SITE = Array.isArray(o.reseaux) ? o.reseaux : null; LOGO_SITE = o.logo && typeof o.logo === 'object' ? o.logo : null;
    const ctx = {css: [], editeur: !!o.editeur, etat: (id, k) => (etatLocal[id] || {})[k], signalerCode: o.surCode || null, clic: {},
      retouches: o.retouches && typeof o.retouches === 'object' ? o.retouches : null, inspecteurCode: !!o.inspecteurCode, typoCode: cssTypo(o.typo, '')};
    ctx.jetons = (defn && defn.tokens) || {};
    ctx.vivantCtx = {vivant: o.vivant && typeof o.vivant === 'object' ? o.vivant : null, nomTheme: o.nomTheme || '', page: page.chemin || '', pages: pagesDe(defn).map(x => x.chemin || ''), edition: !!(o.editeur || o.inspecteurCode)};
    if (!SRC && typeof window.trResaConfigCharger === 'function' && typeof RESTAURANT !== 'undefined' && RESTAURANT && RESTAURANT.id) window.trResaConfigCharger(RESTAURANT.id);
    const compte = {infinies: 0};
    const html = (Array.isArray(page.sections) ? page.sections : []).map(s => rendreNoeud(s, ctx, compte)).join('');
    cible.dataset.trbPageCourante = page.chemin || ''; cible.__trbClic = ctx.clic;
    restaurerNatifs(cible);   // remet les sections natives à leur place avant de reconstruire (jamais détruites)
    cible.innerHTML = html || (o.editeur ? `<div class="trb-page-vide" data-trb-vide-page="1"><div class="trb-page-vide-in"><i class="fa-solid fa-plus"></i><strong>Page « ${E(page.nom || 'Accueil')} » vide</strong><p>Glissez ici un modèle ou un élément depuis le panneau de gauche, ou cliquez sur « + » pour ajouter une première section.</p></div></div>` : '');
    // Contexte des blocs isolés conservé pour leurs mises à jour (produits, panier, réservations) sans reconstruire le cadre.
    cible.querySelectorAll('iframe.trb-code-cadre').forEach(f => { const i = TRB_INSCRIT[f.dataset.trbCode]; f.__trbCtx = {src: SRC, v: ctx.vivantCtx}; if (i) { f.__trbDer = i.j; f.__trbPanier = i.n; } });
    trbSuivreCadres();
    const racineDoc = cible.getRootNode && cible.getRootNode() instanceof ShadowRoot ? cible.getRootNode() : document;
    let st = racineDoc === document ? document.getElementById('trbStyle') : racineDoc.querySelector('#trbStyle');
    if (!st) { st = document.createElement('style'); st.id = 'trbStyle'; (racineDoc === document ? document.head : racineDoc).appendChild(st); }
    const persos = defn && defn.animations && typeof defn.animations.css === 'string' && !cssInterdit(defn.animations.css)
      ? defn.animations.css.replace(/@keyframes\s+([A-Za-z][A-Za-z0-9_-]{0,40})/g, '@keyframes trbp-$1') : '';
    if (!cssBasePrefixe) cssBasePrefixe = prefixer(CSS_BASE, '#trbPage');
    st.textContent = cssBasePrefixe + '\n' + KEYFRAMES + '\n' + persos + '\n' + cssJetons(defn) + '\n' + ctx.css.join('\n') + '\n' + cssTypo(o.typo, '#trbPage') + '\n@media (prefers-reduced-motion:reduce){.trb-n,.trb-n *{animation:none!important;transition:none!important}.trb-a-attente{opacity:1!important}}';
    remplirEmplacements(cible, st);
    // Sections natives : déplacement des vrais nœuds de la vitrine (avec leur fonctionnement).
    cible.querySelectorAll('[data-trb-natif]').forEach(slot => {
      const el = document.querySelector(slot.dataset.trbNatif);
      if (!el) { slot.innerHTML = o.editeur ? `<div class="trb-vide-zone">Section non disponible sur cette page</div>` : ''; return; }
      if (!el.__trbOrigine) { el.__trbOrigine = document.createComment('trb-origine'); el.parentNode.insertBefore(el.__trbOrigine, el); }
      slot.appendChild(el);
      if (el.id === 'tgHeader') { const mm = document.getElementById('tgMobileMenu'), ov = document.getElementById('tgOverlay'); [mm, ov].forEach(x => { if (x && !x.__trbOrigine) { x.__trbOrigine = document.createComment('trb-origine'); x.parentNode.insertBefore(x.__trbOrigine, x); } if (x) slot.appendChild(x); }); }
    });
    activerAnimations(cible);
    if (!o.editeur && typeof window.trResaMarquerBoutons === 'function') { try { window.trResaMarquerBoutons(cible); } catch (e) {} }
    activerDiaporamas(cible, !!o.editeur);
    activerApparitionsProduits(cible);
    majPanier(cible);
    cible.__trbInteractions = (defn && defn.interactions) || {};
    if (!o.editeur && !SRC) brancherPanier(cible);
    SRC = null;
    if (!cible.__trbEcoute) {
      cible.__trbEcoute = true;
      if (!o.editeur && !o.sansNavigation) window.addEventListener('hashchange', () => { if (cheminHash() != null && cible.isConnected && cible.__trbDef) { rendre(cible.__trbDef, cible, Object.assign({}, cible.__trbOpts, {page: null})); window.scrollTo(0, 0); } });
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
    SRC = cible.__trbSrc || null;
    const ctx = {css: [], editeur: false, etat: (i, k) => (etatLocal[i] || {})[k]};
    const tmp = document.createElement('div'); tmp.innerHTML = rendreNoeud(n, ctx, {infinies: 99});
    SRC = null;
    el.replaceWith(tmp.firstElementChild);
    activerApparitionsProduits(cible);
  }
  /* Emplacements dynamiques dans le code : <div data-tr-element="grille_produits" data-tr-props='{"limite":6}'></div>
     sont remplis par les vrais éléments TerangaResto (produits, catégories, panier…) du restaurant affiché. */
  function remplirEmplacements(cible, st) {
    const places = cible.querySelectorAll('[data-tr-element]'); if (!places.length) return;
    places.forEach((pl, k) => {
      const type = pl.getAttribute('data-tr-element'); if (!W[type] || W[type].natif || type === 'code' || type === 'section') return;
      let props = {}; try { props = JSON.parse(pl.getAttribute('data-tr-props') || '{}') || {}; } catch (e) {}
      const n = {id: 'em' + k + Math.random().toString(36).slice(2, 6), type, props: Object.assign(W[type].defauts(), props), styles: {d: {}, t: {}, m: {}}};
      SRC = cible.__trbSrc || null;
      const ctx = {css: [], editeur: false, etat: (i, kk) => (etatLocal[i] || {})[kk]};
      pl.innerHTML = rendreNoeud(n, ctx, {infinies: 99});
      SRC = null;
      st.textContent += '\n' + ctx.css.join('\n');
    });
  }
  function activerDiaporamas(cible, editeur) {
    cible.querySelectorAll('[data-trb-diapo]').forEach(d => {
      clearInterval(d.__t); const ms = Number(d.dataset.trbDiapo) || 0;
      if (ms && !editeur && !(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches)) d.__t = setInterval(() => { if (!d.isConnected) { clearInterval(d.__t); return; } allerDiapo(d, 1); }, ms);
    });
  }
  function allerDiapo(d, pas, index) {
    const sl = [...d.querySelectorAll('.trb-slide')]; if (sl.length < 2) return;
    const i = sl.findIndex(x => x.classList.contains('actif')), j = index != null ? index : (i + pas + sl.length) % sl.length;
    sl.forEach((x, k) => x.classList.toggle('actif', k === j));
    d.querySelectorAll('[data-trb-diapo-point]').forEach((x, k) => x.classList.toggle('actif', k === j));
  }
  function activerApparitionsProduits(cible) {
    const l = [...cible.querySelectorAll('.trb-p-app:not(.trb-p-vu)')]; if (!l.length) return;
    if (!('IntersectionObserver' in window)) { l.forEach(x => x.classList.add('trb-p-vu')); return; }
    const ob = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add('trb-p-vu'); ob.unobserve(e.target); } }), {threshold: 0.1});
    l.forEach(x => ob.observe(x));
  }
  /* Confirmation d'ajout au panier (interactions du thème) : enveloppe UNE fois quickAddToCart de la vitrine,
     sans en changer le comportement (le panier d'origine reste seul responsable de la commande). */
  function brancherPanier(cible) {
    document.body.classList.toggle('trb-panier-anim', !!(((cible.__trbInteractions || {}).panier || {}).ouverture));
    if (window.__trbPanierBranche || typeof window.quickAddToCart !== 'function') return;
    window.__trbPanierBranche = true;
    const origine = window.quickAddToCart;
    window.quickAddToCart = function () {
      const r = origine.apply(this, arguments);
      try {
        const page = document.getElementById('trbPage'), pa = page && page.__trbInteractions && page.__trbInteractions.panier;
        if (page && pa) {
          const eff = choix(pa.ajout, ['rebond', 'secousse', 'pulsation', 'aucun'], 'rebond');
          if (eff !== 'aucun') document.querySelectorAll('#trbPage .trb-panier-icone, #trbPage [data-tr-action="panier"], #floatingCartBtn').forEach(x => { x.style.animation = 'none'; void x.offsetWidth; x.style.animation = `trb-panier-ajout-${eff} 600ms ease`; });
          if (pa.confirmation !== 'aucune') { const t = document.createElement('div'); t.className = 'trb-toast'; t.setAttribute('role', 'status'); t.textContent = String(pa.message || 'Ajouté au panier').slice(0, 60); page.appendChild(t); setTimeout(() => t.remove(), 2200); }
        }
      } catch (e) {}
      return r;
    };
  }
  function clicPage(ev, cible) {
    const t = ev.target instanceof Element ? ev.target : null; if (!t) return;
    if (cible.classList.contains('trb-mode-edition')) return;
    const ck = t.closest('[data-trb]'); if (ck && ck.closest('#trbPage') === cible) { let x = ck; while (x && x !== cible) { if (x.dataset && x.dataset.trb && cible.__trbClic && cible.__trbClic[x.dataset.trb]) { x.classList.remove('trb-clic-go'); void x.offsetWidth; x.classList.add('trb-clic-go'); } x = x.parentElement; } }
    const df = t.closest('[data-trb-defiler]');
    if (df) { const z = df.parentElement.querySelector('.trb-grille'); if (z) z.scrollBy({left: Number(df.dataset.trbDefiler) * z.clientWidth * 0.8, behavior: 'smooth'}); return; }
    const da = t.closest('[data-trb-diapo-aller],[data-trb-diapo-point]');
    if (da) { const d = da.closest('[data-trb-diapo]'); clearInterval(d.__t); allerDiapo(d, Number(da.dataset.trbDiapoAller) || 0, da.dataset.trbDiapoPoint != null ? Number(da.dataset.trbDiapoPoint) : null); return; }
    const nd = t.closest('.trb-menu-mobile .trb-nav-deroulant > a'); if (nd && nd.nextElementSibling) { ev.preventDefault(); nd.parentElement.classList.toggle('ouvert'); return; }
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

  function trbEditeurPerso() { try { return /[?&]tr_editeur=perso\b/.test(location.search); } catch (e) { return false; } }
  function trbAllerPage(ch, page) {
    // Éditeur « Mon thème » : c'est l'éditeur qui choisit la page affichée (liste des pages synchronisée).
    if (trbEditeurPerso() || (page && page.classList.contains('trb-mode-edition'))) { try { window.parent.postMessage({type: 'trp-aller-page', chemin: ch}, location.origin); } catch (e) {} return; }
    const defn = page && page.__trbDef, l = pagesDe(defn);
    const cible = l.find(x => (x.chemin || '') === ch) ? ch : (l.find(x => (x.chemin || '') === 'menu') ? 'menu' : '');
    const h = '#/' + cible;
    if (location.hash === h || (!cible && (location.hash === '' || location.hash === '#/'))) { window.scrollTo({top: 0, behavior: 'smooth'}); if (!cible && location.hash !== h) history.replaceState(null, '', h); return; }
    location.hash = h; // déclenche le rendu de la page demandée (écouteur hashchange), avec historique du navigateur
  }
  function trbOuvrirLien(u) {
    u = String(u || '').trim();
    if (/^https:\/\/[^\s"'<>]{3,2000}$/i.test(u)) { const w = window.open(u, '_blank', 'noopener'); if (!w) location.href = u; return; }
    if (/^(tel:|sms:)[+0-9 ().-]{3,30}(\?body=[^\s"'<>]{0,3000})?$/i.test(u) || /^mailto:[^\s"'<>@]+@[^\s"'<>]+$/i.test(u)) location.href = u;
  }
  /* Suivi des blocs isolés : données (produits, disponibilités, réservations), nombre d'articles du panier et partie
     visible du cadre (fenêtres « plein écran » du thème : galerie…) envoyées seulement quand elles changent. */
  let trbSuiviT = 0, trbVueAtt = 0; const TRB_INSCRIT = {};
  function trbEnvoyerVue() {
    if (trbVueAtt) return;
    trbVueAtt = requestAnimationFrame(() => { trbVueAtt = 0; document.querySelectorAll('iframe.trb-code-cadre').forEach(f => { const r = f.getBoundingClientRect(); try { f.contentWindow.postMessage({trbVue: f.dataset.trbCode, haut: Math.max(0, -r.top), h: window.innerHeight}, '*'); } catch (e) {} }); });
  }
  function trbSuivreCadres() {
    if (trbSuiviT) return;
    window.addEventListener('scroll', trbEnvoyerVue, {passive: true}); window.addEventListener('resize', trbEnvoyerVue);
    const tour = () => {
      const l = [...document.querySelectorAll('iframe.trb-code-cadre')];
      l.forEach(f => {
        const c = f.__trbCtx; if (!c || !f.contentWindow) return;
        SRC = c.src || null; let d; try { d = donneesPubliques(c.v); } finally { SRC = null; }
        const n = d.panier; d.panier = 0; const j = JSON.stringify(d);
        if (j !== f.__trbDer) { f.__trbDer = j; try { f.contentWindow.postMessage({trbDonnees: f.dataset.trbCode, d: JSON.parse(j)}, '*'); } catch (e) {} }
        if (n !== f.__trbPanier) { f.__trbPanier = n; try { f.contentWindow.postMessage({trbPanier: f.dataset.trbCode, n}, '*'); } catch (e) {} }
      });
      // Réglages de réservation pas encore lus (réseau) : nouvel essai toutes les 15 s tant qu'un thème est affiché.
      const rc = window.__trResaConfig;
      if (l.length && (!rc || rc.indisponible) && typeof window.trResaConfigCharger === 'function' && typeof RESTAURANT !== 'undefined' && RESTAURANT && RESTAURANT.id && Date.now() - (window.__trResaEssai || 0) > 15000) { window.__trResaEssai = Date.now(); window.trResaConfigCharger(RESTAURANT.id, true); }
      trbSuiviT = setTimeout(tour, l.length ? 1500 : 4000);
    };
    trbSuiviT = setTimeout(tour, 300);
  }
  // Hauteur de fenêtre de la page transmise aux blocs isolés (unités vh converties en var(--tr-vh)).
  function trbEnvoyerVh(f) { try { f.contentWindow.postMessage({trbVh: window.innerHeight / 100}, '*'); } catch (e) {} }
  window.addEventListener('resize', () => { document.querySelectorAll('iframe.trb-code-cadre').forEach(trbEnvoyerVh); });
  window.addEventListener('message', ev => {
    const d = ev.data; if (!d || typeof d !== 'object') return;
    const cadres = [...document.querySelectorAll('iframe.trb-code-cadre')]; const f = cadres.find(x => x.contentWindow === ev.source); if (!f) return;
    if (typeof d.trbCode === 'string' && d.trbCode === f.dataset.trbCode) {
      if (!f.__trbVh) { f.__trbVh = true; trbEnvoyerVh(f); }
      f.style.height = Math.min(20000, Math.max(40, Number(d.h) || 0)) + 'px';
    }
    if (typeof d.trbPont === 'string' && d.trbPont === f.dataset.trbCode) {
      const page = document.getElementById('trbPage'), edition = !!(page && page.classList.contains('trb-mode-edition'));
      // Demande de réservation : toujours une réponse (enregistrée, refusée ou aperçu) — jamais de fausse confirmation.
      if (d.action === 'reservation') {
        if (typeof trReservationDepuisCadre === 'function') trReservationDepuisCadre(f, d, edition);
        else { try { f.contentWindow.postMessage({trbResa: f.dataset.trbCode, req: d.req, ok: false, message: 'Réservation indisponible pour le moment. Appelez le restaurant.'}, '*'); } catch (e) {} }
        return;
      }
      if (d.action === 'aller' && typeof d.chemin === 'string' && /^[a-z0-9-]{0,40}$/.test(d.chemin) && (edition || trbEditeurPerso())) { trbAllerPage(d.chemin, page); return; }
      if (edition) return;
      const p = (typeof PRODUCTS !== 'undefined' ? PRODUCTS : []).find(x => x && x.active && String(x.id) === String(d.id));
      if (d.action === 'ajouter' && p && typeof quickAddToCart === 'function') quickAddToCart(p.id);
      else if (d.action === 'produit' && p && typeof openProductModal === 'function') openProductModal(p.id);
      else if (d.action === 'panier' && typeof openCart === 'function') openCart();
      else if (d.action === 'commander') { if (typeof cartCount === 'function' && cartCount() > 0 && typeof openCheckout === 'function') openCheckout(); else if (page) allerAuMenu(page); }
      else if (d.action === 'menu' && page) allerAuMenu(page);
      else if (d.action === 'reserver' && typeof trOuvrirReservation === 'function') trOuvrirReservation();
      // Lien « #/page » d'un bloc isolé : c'est la PAGE qui change de page (jamais le cadre lui-même, qui chargeait
      // sinon le site complet à l'intérieur du cadre : retour à l'accueil, cadre blanc).
      else if (d.action === 'aller' && typeof d.chemin === 'string' && /^[a-z0-9-]{0,40}$/.test(d.chemin)) trbAllerPage(d.chemin, page);
      // Liens externes, téléphone, SMS, e-mail, WhatsApp : ouverts par la page (le cadre isolé ne peut pas ouvrir de fenêtre).
      else if (d.action === 'ouvrir' && typeof d.url === 'string') trbOuvrirLien(d.url);
      // Défilement demandé par un lien interne du bloc (#menu…) : seule une position numérique est acceptée.
      else if (d.action === 'defiler' && Number.isFinite(Number(d.y))) { const y = Math.max(0, Math.min(20000, Number(d.y))); window.scrollTo({top: Math.max(0, window.scrollY + f.getBoundingClientRect().top + y - 8), behavior: 'smooth'}); }
    }
  });

  /* ------------------------------------------------------------------ outils d'arbre (Studio) */
  function parcourir(sections, fn, parent) { (sections || []).forEach((n, i) => { fn(n, parent, i); parcourir(n.children, fn, n); }); }
  function trouver(defn, id) { let r = null; pagesDe(defn).forEach(pg => parcourir(pg.sections, n => { if (n.id === id) r = n; })); return r; }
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
.trb-galerie{display:grid}.trb-gal-el{margin:0;overflow:hidden}.trb-gal-el img{width:100%;object-fit:cover;display:block}.trb-gal-el figcaption{font-size:.82rem;opacity:.75;margin-top:4px}
.trb-gal-mosaique{grid-auto-rows:160px}.trb-gal-carrousel{grid-auto-flow:column;overflow-x:auto;scroll-snap-type:x mandatory;padding-bottom:6px}.trb-gal-carrousel .trb-gal-el{scroll-snap-align:start}
.trb-accordeon details{border-bottom:1px solid rgba(127,127,127,.25);padding:4px 0}.trb-accordeon summary{list-style:none;cursor:pointer;font-weight:700;padding:12px 0;display:flex;justify-content:space-between;gap:10px}
.trb-accordeon summary::-webkit-details-marker{display:none}.trb-accordeon details[open] summary i{transform:rotate(180deg)}.trb-accordeon details>div{padding:0 0 12px;opacity:.85}
.trb-onglets{display:flex;flex-wrap:wrap;gap:6px}.trb-onglets input{position:absolute;opacity:0;pointer-events:none}.trb-onglets label{border:1px solid var(--border,#ddd);border-radius:999px;padding:8px 16px;cursor:pointer;font-weight:700}
.trb-onglet-corps{display:none;width:100%;padding:14px 2px}
.trb-natif>*{margin:0}
.trb-nav-deroulant{position:relative}.trb-nav-deroulant>a i{font-size:.7em;margin-left:3px}
.trb-sous-menu{list-style:none;margin:0;padding:8px;position:absolute;top:100%;left:-8px;min-width:200px;background:var(--card-bg,#fff);color:var(--text-main,#1a1a1a);border-radius:12px;box-shadow:0 14px 34px rgba(0,0,0,.14);opacity:0;visibility:hidden;transform:translateY(6px);transition:all .2s;z-index:80}
.trb-nav-deroulant:hover>.trb-sous-menu,.trb-nav-deroulant:focus-within>.trb-sous-menu{opacity:1;visibility:visible;transform:none}.trb-sous-menu a{display:block;padding:8px 10px;border-radius:8px;font-weight:500}.trb-sous-menu a:hover{background:rgba(127,127,127,.1)}
.trb-nav-v .trb-sous-menu{position:static;opacity:1;visibility:visible;transform:none;box-shadow:none;display:none;padding:4px 0 0 12px;background:transparent}.trb-nav-v .ouvert>.trb-sous-menu{display:block}
.trb-entete-infos{display:flex;justify-content:space-between;align-items:center;gap:12px;padding:6px 22px;font-size:.82rem;background:var(--dark,#1a1a1a);color:#fff}.trb-entete-infos .trb-reseau{color:#fff;background:none;width:auto;height:auto}
.trb-entete-minimal .trb-entete-nav,.trb-entete-minimal .trb-entete-btn{display:none!important}.trb-entete-minimal .trb-burger{display:inline-flex}
.trb-entete-pilule{background:transparent;border:0;padding:12px}.trb-entete-pilule .trb-entete-in{background:var(--card-bg,#fff);border-radius:999px;box-shadow:0 10px 30px rgba(0,0,0,.12);max-width:1100px}
.trb-defile-zone{position:relative}
.trb-grille-carrousel,.trb-grille-liste_h{display:grid!important;grid-auto-flow:column;grid-template-columns:none!important;overflow-x:auto;scroll-snap-type:x mandatory;scrollbar-width:none;padding:4px 2px 10px}.trb-grille-carrousel::-webkit-scrollbar,.trb-grille-liste_h::-webkit-scrollbar{display:none}
.trb-grille-carrousel>*,.trb-grille-liste_h>*{scroll-snap-align:start}
.trb-fleche{position:absolute;top:50%;transform:translateY(-50%);z-index:3;width:42px;height:42px;border-radius:50%;border:0;background:var(--card-bg,#fff);color:var(--text-main,#222);box-shadow:0 6px 18px rgba(0,0,0,.18);cursor:pointer;display:flex;align-items:center;justify-content:center}
.trb-fleche-g{left:-10px}.trb-fleche-d{right:-10px}
.trb-grille-liste_v{display:grid;gap:12px}
.trb-grille-editorial{display:grid}.trb-grille-editorial>.trb-p:first-child{grid-column:span 2;grid-row:span 2}.trb-grille-editorial>.trb-p:first-child .trb-p-img{aspect-ratio:auto;flex:1}.trb-grille-editorial>.trb-p:first-child .trb-p-nom{font-size:1.5rem}
.trb-p-compact{flex-direction:row;align-items:center;gap:10px;padding:8px}.trb-p-compact .trb-p-img{width:64px;height:64px;aspect-ratio:1;border-radius:10px;flex-shrink:0}.trb-p-compact .trb-p-corps{padding:0}.trb-p-compact .trb-p-desc{display:none}
.trb-p-premium{border:1px solid rgba(201,150,47,.45);box-shadow:none;background:linear-gradient(180deg,var(--card-bg,#fff),rgba(201,150,47,.06))}.trb-p-premium .trb-p-img{margin:10px;border-radius:calc(var(--radius-md,14px) - 4px)}.trb-p-premium .trb-p-nom{font-family:var(--trb-titre-police,Georgia,serif);font-size:1.15rem}.trb-p-premium .trb-p-prix{color:#b8860b}
.trb-p-prix-avant .trb-p-prix{font-size:1.25rem;background:var(--primary);color:#fff;padding:3px 10px;border-radius:999px}
.trb-pe-assombrir:hover .trb-p-img img{filter:brightness(.7)}.trb-pe-noir_blanc .trb-p-img img{filter:grayscale(1);transition:filter .4s,transform .4s}.trb-pe-noir_blanc:hover .trb-p-img img{filter:none}.trb-pe-aucun:hover .trb-p-img img{transform:none}
.trb-pb-pulsation .trb-p-btn{animation:trb-pulsation 1.8s ease-in-out infinite}.trb-pb-soulever .trb-p-btn{transition:transform .2s}.trb-pb-soulever .trb-p-btn:hover{transform:translateY(-3px)}.trb-pb-tourner .trb-p-btn{transition:transform .3s}.trb-pb-tourner .trb-p-btn:hover{transform:rotate(90deg)}
.trb-p-app{opacity:0}.trb-p-app.trb-p-vu{animation:var(--trb-p-anim) .6s ease-out calc(var(--i,0) * 70ms) both}.trb-p-app-fondu{--trb-p-anim:trb-p-fondu}.trb-p-app-glisser{--trb-p-anim:trb-p-glisser}.trb-p-app-zoom{--trb-p-anim:trb-p-zoom}
.trb-cats-carrousel .trb-cats-liste{flex-wrap:nowrap;overflow-x:auto;scroll-snap-type:x mandatory;scrollbar-width:none}.trb-cats-carrousel .trb-cat{position:relative;flex:0 0 200px;aspect-ratio:4/5;border-radius:var(--radius-md,14px);overflow:hidden;color:#fff;justify-content:flex-end;scroll-snap-align:start}
.trb-cats-carrousel .trb-cat-img{position:absolute;inset:0;background:var(--dark,#222);display:flex;align-items:center;justify-content:center}.trb-cats-carrousel .trb-cat-img img{width:100%;height:100%;object-fit:cover}.trb-cats-carrousel .trb-cat-img::after{content:'';position:absolute;inset:0;background:linear-gradient(transparent 45%,rgba(0,0,0,.75))}.trb-cats-carrousel .trb-cat-nom{position:relative;z-index:1;padding:14px;font-weight:800;font-size:1.05rem}
.trb-cats-icones .trb-cats-liste{display:grid;grid-template-columns:repeat(auto-fill,minmax(110px,1fr))}.trb-cats-icones .trb-cat{background:var(--card-bg,#fff);border:1px solid var(--border,#eee);border-radius:var(--radius-md,14px);padding:16px 8px}.trb-cat-ic{width:52px;height:52px;border-radius:50%;background:var(--primary-soft,rgba(230,57,70,.1));color:var(--primary);display:flex;align-items:center;justify-content:center;font-size:1.3rem}.trb-cats-icones .trb-cat-nom{font-weight:700;font-size:.9rem}
.trb-cats-verticale .trb-cats-liste{flex-direction:column;gap:0}.trb-cats-verticale .trb-cat{flex-direction:row;justify-content:flex-start;gap:12px;padding:14px 4px;border-bottom:1px solid rgba(127,127,127,.2);width:100%;text-align:left}.trb-cats-verticale .trb-cat-nom{flex:1;font-weight:700;font-size:1.05rem}.trb-cat-nb{opacity:.6;font-size:.85rem}
.trb-cats-liste .trb-cat{white-space:nowrap}
.trb-diapo{position:relative;overflow:hidden;border-radius:inherit;color:#fff}.trb-slide{position:absolute;inset:0;opacity:0;transition:opacity .8s ease,transform .8s ease;display:flex;align-items:center;pointer-events:none}.trb-slide.actif{opacity:1;pointer-events:auto}
.trb-diapo-glissement .trb-slide{transform:translateX(6%)}.trb-diapo-glissement .trb-slide.actif{transform:none}
.trb-slide-img{position:absolute;inset:0;background-size:cover;background-position:center}.trb-slide-vide{background:linear-gradient(135deg,var(--dark,#222),var(--primary,#a33))}.trb-diapo-zoom .trb-slide.actif .trb-slide-img{animation:trb-kenburns 9s ease-out both}@keyframes trb-kenburns{from{transform:scale(1)}to{transform:scale(1.12)}}
.trb-slide-voile{position:absolute;inset:0;background:#000}.trb-slide-txt{position:relative;z-index:1;max-width:1200px;width:100%;margin:0 auto;padding:0 clamp(20px,6vw,80px);display:flex;flex-direction:column;gap:14px;align-items:flex-start}
.trb-slide-txt h2{margin:0;font-size:clamp(2rem,5vw,3.8rem);line-height:1.08;color:#fff;font-family:var(--trb-titre-police,inherit)}.trb-slide-txt p{margin:0;font-size:1.1rem;max-width:620px;opacity:.9}
.trb-diapo-centre .trb-slide-txt{align-items:center;text-align:center}
.trb-diapo .trb-fleche-g{left:16px}.trb-diapo .trb-fleche-d{right:16px}.trb-points{position:absolute;bottom:18px;left:0;right:0;display:flex;justify-content:center;gap:8px;z-index:3}.trb-points button{width:10px;height:10px;border-radius:999px;border:0;background:rgba(255,255,255,.5);cursor:pointer;padding:0;transition:width .3s}.trb-points button.actif{width:28px;background:#fff}
.trb-toast{position:fixed;left:50%;bottom:28px;z-index:5000;background:#111;color:#fff;padding:12px 20px;border-radius:999px;font-weight:700;box-shadow:0 12px 30px rgba(0,0,0,.3);animation:trb-toast 2.2s ease both}
.trb-forme svg{display:block}
#trbPage .trb-natif>#tgHeader{position:relative!important;width:100%}
#trbPage .trb-natif>#tgAccueil{margin-top:0}
.trb-muet{opacity:.6;font-size:.9rem}
.trb-erreur{background:#fde8e6;color:#a1271b;padding:10px;border-radius:8px;font-size:.85rem}
.trb-vide-zone{border:2px dashed rgba(127,127,127,.35);border-radius:10px;padding:18px;text-align:center;color:#888;font-size:.85rem;min-height:56px;display:flex;align-items:center;justify-content:center}
.trb-page-vide{padding:40px 24px;min-height:70vh;display:flex}.trb-page-vide-in{flex:1;border:3px dashed rgba(59,130,246,.35);border-radius:22px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10px;color:#5b6475;text-align:center;padding:40px;background:repeating-linear-gradient(45deg,rgba(59,130,246,.03) 0 12px,transparent 12px 24px)}
.trb-page-vide-in i{font-size:2.2rem;width:72px;height:72px;border-radius:50%;background:#3b82f6;color:#fff;display:flex;align-items:center;justify-content:center}.trb-page-vide-in strong{font-size:1.2rem;color:#1f2330}.trb-page-vide-in p{max-width:460px;margin:0}
`;

  window.TRB = {version: 3, widgets: W, appliquerSurcharges, retouchesPropres, reseaux: RESEAUX, urlReseau, actionsBouton: ACTIONS_BOUTON, ombres: Object.keys(OMBRES), survols: ANIM_SURVOL, valeurs: {couleur, longueur, urlImg, urlLien, police}, appareils: APPAREILS, animations: {entree: ANIM_ENTREE, survol: ANIM_SURVOL, continue: ANIM_CONTINUE, clic: ANIM_CLIC, easings: EASINGS},
    demo: DEMO, pagesDe, cssInterdit, confiner,
    rendre, rendreUn, restaurerNatifs, assainir, texteRiche, trouver, parcourir, nouveauNoeud, cloner, nouvelId, noeudsDepuisV1, iconeSure,
    valeurs: {couleur, longueur, urlImg, urlLien}, donneesPubliques, keyframes: KEYFRAMES, cssBase: () => CSS_BASE};
})();
