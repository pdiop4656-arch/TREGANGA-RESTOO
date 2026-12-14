/* TerangaResto — moteur des thèmes (niveau commun : vitrine, gestionnaire, administration).
   Un thème ne contient AUCUN code exécutable : une définition JSON (jetons, ordre et variantes des
   sections) et une feuille CSS filtrée. Le moteur :
     1. lit le thème autorisé pour le restaurant (fonction serveur tr_theme_vitrine) ;
     2. le traduit en variables CSS + règles générées, toutes limitées à #view-storefront.tr-theme-actif ;
     3. réordonne / masque les sections existantes de la vitrine (aucune donnée métier modifiée) ;
     4. ajoute la CSS du thème après l'avoir re-filtrée et confinée à la vitrine.
   Sans thème (ou si le serveur refuse) : la vitrine garde exactement son apparence classique.
   Prévisualisation : ?tr_apercu_theme=<id>[&tr_apercu_version=<id>] (session administrateur ou
   gestionnaire requise, vérifiée par le serveur) ; aucune commande ne peut alors être envoyée. */

const TR_THEME_PORTEE = '#view-storefront.tr-theme-actif';
const TR_THEME_SECTIONS = {
  hero: {sel: '#tgAccueil', libelle: 'Bannière d’accueil'},
  galerie: {sel: '#tgGallerySection', libelle: 'Galerie du restaurant'},
  categories: {sel: '#tgCategoriesSection', libelle: 'Catégories'},
  menu: {sel: '#tgMenu', libelle: 'Menu et produits'},
  meilleures_ventes: {sel: '#tgBestSellersSection', libelle: 'Meilleures ventes'},
  infos: {sel: '#tgHoraires', libelle: 'Horaires, contact et localisation'},
  avis: {sel: '#tgReviewsSection', libelle: 'Avis clients'}
};
const TR_THEME_ORDRE_CLASSIQUE = ['hero', 'galerie', 'categories', 'menu', 'meilleures_ventes', 'infos', 'avis'];
const TR_THEME_POLICES = ['Playfair Display', 'Plus Jakarta Sans', 'Fraunces', 'Manrope', 'Poppins', 'Inter', 'Montserrat', 'Lora',
  'Cormorant Garamond', 'DM Serif Display', 'Bebas Neue', 'Outfit', 'Nunito', 'Josefin Sans', 'Space Grotesk',
  'Libre Baskerville', 'Archivo', 'Marcellus', 'Syne', 'Work Sans'];
const TR_THEME_POLICES_SERIF = ['Playfair Display', 'Fraunces', 'Lora', 'Cormorant Garamond', 'DM Serif Display', 'Libre Baskerville', 'Marcellus'];
const TR_THEME_COULEURS = ['primary', 'primaryHover', 'secondary', 'dark', 'lightBg', 'cardBg', 'textMain', 'textMuted', 'border', 'headerBg', 'headerText', 'footerBg', 'footerText'];
const trThemeEtat = {restaurantId: null, promesse: null, theme: null, apercu: null, ordreInitial: null, apercuDirect: false};

/* ---------- outils ---------- */
function trThemeCouleur(v) { return /^#[0-9a-fA-F]{6}$/.test(String(v || '')) ? String(v) : null; }
function trThemePolice(v) { return TR_THEME_POLICES.includes(String(v || '')) ? String(v) : null; }
function trThemeFamille(p) { return `'${p}', ${TR_THEME_POLICES_SERIF.includes(p) ? 'Georgia, serif' : 'system-ui, sans-serif'}`; }
function trThemeAssombrir(hex, pct) {
  const c = trThemeCouleur(hex); if (!c) return null;
  const n = parseInt(c.slice(1), 16), f = (x) => Math.max(0, Math.min(255, Math.round(x * (1 - pct / 100))));
  return '#' + [n >> 16, (n >> 8) & 255, n & 255].map(f).map(x => x.toString(16).padStart(2, '0')).join('');
}
function trThemeRgba(hex, a) {
  const c = trThemeCouleur(hex); if (!c) return null; const n = parseInt(c.slice(1), 16);
  return `rgba(${n >> 16}, ${(n >> 8) & 255}, ${n & 255}, ${a})`;
}
function trThemeChoix(v, liste, defaut) { return liste.includes(v) ? v : defaut; }

/* ---------- filtre CSS (seconde barrière après la validation serveur) ---------- */
function trThemeCssInterdit(css) {
  const s = String(css || '');
  if (/(<|@import|@charset|@namespace|expression\s*\(|javascript:|vbscript:|behavior\s*:|-moz-binding|\\[0-9a-f]{2,6})/i.test(s)) return 'construction interdite';
  if (/url\s*\(\s*['"]?\s*(?!https:\/\/|data:image\/(png|jpe?g|webp|gif);)/i.test(s)) return 'url() non autorisée';
  if (/position\s*:\s*fixed/i.test(s)) return 'position: fixed interdit';
  return '';
}
/* Confine chaque sélecteur à la vitrine thémée. Gère @media, @supports et @keyframes. */
function trThemeConfinerCss(css, portee = TR_THEME_PORTEE) {
  const src = String(css || '').replace(/\/\*[\s\S]*?\*\//g, '');
  if (trThemeCssInterdit(src)) return '';
  let i = 0, out = '';
  function bloc(niveauPortee) {
    let res = '';
    while (i < src.length) {
      const ouvre = src.indexOf('{', i), ferme = src.indexOf('}', i);
      if (ferme !== -1 && (ouvre === -1 || ferme < ouvre)) { i = ferme + 1; return res; }
      if (ouvre === -1) { i = src.length; return res; }
      const tete = src.slice(i, ouvre).trim(); i = ouvre + 1;
      if (/^@(media|supports)\b/i.test(tete)) { res += `${tete}{${bloc(niveauPortee)}}`; continue; }
      if (/^@(-webkit-)?keyframes\b/i.test(tete)) {
        let prof = 1, j = i; while (j < src.length && prof > 0) { if (src[j] === '{') prof++; else if (src[j] === '}') prof--; j++; }
        res += `${tete}{${src.slice(i, j - 1)}}`; i = j; continue;
      }
      const fin = src.indexOf('}', i); const corps = src.slice(i, fin === -1 ? src.length : fin); i = fin === -1 ? src.length : fin + 1;
      if (tete.startsWith('@')) continue;               // @font-face, @page… ignorés
      const sels = tete.split(',').map(s => s.trim()).filter(Boolean).map(s => {
        if (/^(:root|html|body)$/i.test(s)) return niveauPortee;
        return `${niveauPortee} ${s.replace(/^(html|body)\s+/i, '')}`;
      });
      if (sels.length) res += `${sels.join(', ')}{${corps}}`;
    }
    return res;
  }
  out = bloc(portee);
  return out;
}

/* ---------- traduction d'une définition en CSS ---------- */
function trThemeCss(def, perso) {
  const d = def && typeof def === 'object' ? def : {}; const t = {...(d.tokens || {})}; const p = perso || {};
  if (trThemeCouleur(p.primary)) t.primary = p.primary;
  if (trThemeCouleur(p.secondary)) t.secondary = p.secondary;
  if (trThemePolice(p.fontHeading)) t.fontHeading = p.fontHeading;
  if (trThemePolice(p.fontBody)) t.fontBody = p.fontBody;
  const P = TR_THEME_PORTEE, v = [], r = [];
  const map = {primary: '--primary', primaryHover: '--primary-hover', secondary: '--secondary', dark: '--dark', lightBg: '--light-bg',
    cardBg: '--card-bg', textMain: '--text-main', textMuted: '--text-muted', border: '--border'};
  Object.entries(map).forEach(([k, varName]) => { const c = trThemeCouleur(t[k]); if (c) v.push(`${varName}:${c}`); });
  if (trThemeCouleur(t.primary) && !trThemeCouleur(t.primaryHover)) v.push(`--primary-hover:${trThemeAssombrir(t.primary, 14)}`);
  if (trThemeCouleur(t.primary)) v.push(`--primary-soft:${trThemeRgba(t.primary, 0.09)}`, `--amber:${t.primary}`, `--amber-deep:${trThemeAssombrir(t.primary, 18)}`);
  ['radiusSm', 'radiusMd', 'radiusLg'].forEach(k => { if (/^\d{1,2}px$/.test(String(t[k] || ''))) v.push(`--${k === 'radiusSm' ? 'radius-sm' : k === 'radiusMd' ? 'radius-md' : 'radius-lg'}:${t[k]}`); });
  const ombres = trThemeChoix(d.ombres, ['aucune', 'douces', 'marquees'], 'douces');
  if (ombres === 'aucune') v.push('--shadow-sm:none', '--shadow-md:none', '--shadow-lg:none');
  if (ombres === 'marquees') v.push('--shadow-sm:0 6px 18px rgba(0,0,0,.10)', '--shadow-md:0 14px 34px rgba(0,0,0,.16)', '--shadow-lg:0 24px 48px rgba(0,0,0,.20)');
  r.push(`${P}{${v.join(';')}}`);
  const fh = trThemePolice(t.fontHeading), fb = trThemePolice(t.fontBody);
  if (fb) r.push(`${P}{font-family:${trThemeFamille(fb)}}`);
  if (fh) r.push(`${P} h1,${P} h2,${P} h3,${P} h4,${P} .font-heading,${P} .logo{font-family:${trThemeFamille(fh)}}`);
  if (trThemeCouleur(t.lightBg)) r.push(`${P}{background-color:${t.lightBg}}`);
  // En-tête
  const h = d.header || {}, hv = trThemeChoix(h.variant, ['clair', 'sombre', 'transparent', 'couleur'], 'clair');
  const hBg = trThemeCouleur(t.headerBg) || (hv === 'sombre' ? (trThemeCouleur(t.dark) || '#1a1a1a') : hv === 'couleur' ? (trThemeCouleur(t.primary) || '#e63946') : null);
  const hTx = trThemeCouleur(t.headerText) || (hv === 'sombre' || hv === 'couleur' ? '#ffffff' : null);
  if (hBg) r.push(`${P} .header{background-color:${hBg};border-bottom-color:transparent}`);
  if (hv === 'transparent') r.push(`${P} .header{background-color:${trThemeRgba(trThemeCouleur(t.cardBg) || '#ffffff', 0.82)};backdrop-filter:blur(14px)}`);
  if (hTx) r.push(`${P} .header .logo,${P} .header .nav-link,${P} .header .hamburger,${P} .header .cart-icon-btn{color:${hTx}}`);
  if (h.logoPosition === 'centre') r.push(`@media (min-width:900px){${P} .header-container{display:grid;grid-template-columns:1fr auto 1fr;align-items:center}${P} .header-container nav{grid-column:1;grid-row:1}${P} .header-container .logo{grid-column:2;grid-row:1;justify-self:center}${P} .header-actions{grid-column:3;justify-self:end}}`);
  // Bannière
  const he = d.hero || {}, hvar = trThemeChoix(p.heroVariant || he.variant, ['plein', 'centre', 'split', 'compact'], 'plein');
  const haut = {petite: '48vh', moyenne: '64vh', grande: '82vh'}[he.hauteur] || null;
  if (haut) r.push(`${P} .hero{height:${haut}}`);
  const voile = Number(he.voile); if (Number.isFinite(voile) && voile >= 0 && voile <= 0.9) r.push(`${P} .slide-bg::after{content:'';position:absolute;inset:0;background:rgba(0,0,0,${voile})}`);
  if (hvar === 'centre' || he.alignement === 'centre') r.push(`${P} .hero-content{margin:0 auto;text-align:center}${P} .hero .container{justify-content:center}`);
  if (hvar === 'compact') r.push(`${P} .hero{height:42vh;min-height:320px}${P} .hero-content h2{font-size:clamp(1.8rem,4vw,2.6rem)}`);
  if (hvar === 'split') r.push(`@media (min-width:900px){${P} .hero .slide-bg{left:auto;width:52%;border-radius:0 0 0 var(--radius-lg)}${P} .hero{background:${trThemeCouleur(t.cardBg) || '#fff'}}${P} .hero-content{color:var(--text-main);max-width:44%}${P} .hero-content p{color:var(--text-muted)}${P} .slide-bg::after{display:none}}`);
  // Catégories
  const cs = trThemeChoix((d.categories || {}).style, ['ronds', 'cartes', 'pilules'], 'ronds');
  if (cs === 'cartes') r.push(`${P} .category-img{width:112px;height:84px;border-radius:var(--radius-md);padding:0}${P} .category-img img{border-radius:var(--radius-md)}`);
  if (cs === 'pilules') r.push(`${P} .category-item{flex-direction:row;gap:.5rem;padding:.4rem .9rem .4rem .4rem;border:1px solid var(--border);border-radius:999px;background:var(--card-bg)}${P} .category-img{width:36px;height:36px;padding:0;border-width:0}${P} .category-item.active{background:var(--primary);color:#fff;border-color:var(--primary)}`);
  // Menu et cartes produits
  const m = d.menu || {}, col = [2, 3, 4].includes(Number(m.colonnes)) ? Number(m.colonnes) : null;
  const disp = trThemeChoix(m.disposition, ['grille', 'liste'], 'grille'), carte = trThemeChoix(m.carte, ['standard', 'compacte', 'image_haute', 'horizontale'], 'standard');
  if (col && disp === 'grille') r.push(`@media (min-width:1024px){${P} .products-grid{grid-template-columns:repeat(${col},1fr)}}`);
  if (disp === 'liste' || carte === 'horizontale') r.push(`@media (min-width:700px){${P} .products-grid{grid-template-columns:repeat(${disp === 'liste' ? 1 : 2},1fr)}${P} .product-card{flex-direction:row}${P} .product-img-wrapper{width:38%;height:auto;min-height:170px;flex-shrink:0}}`);
  if (carte === 'compacte') r.push(`${P} .product-img-wrapper{height:150px}${P} .product-content{padding:.85rem}${P} .product-desc{display:none}`);
  if (carte === 'image_haute') r.push(`${P} .product-img-wrapper{height:auto;aspect-ratio:3/4}`);
  const ratio = {'1/1': '1/1', '4/3': '4/3', '16/10': '16/10'}[m.ratioImage];
  if (ratio && carte !== 'image_haute' && disp !== 'liste') r.push(`${P} .product-img-wrapper{height:auto;aspect-ratio:${ratio}}`);
  // Boutons
  const b = d.boutons || {}, forme = trThemeChoix(p.buttonShape || b.forme, ['arrondi', 'pilule', 'carre'], 'pilule');
  const rayon = {arrondi: 'var(--radius-sm)', pilule: '999px', carre: '0'}[forme];
  r.push(`${P} .btn,${P} .add-cart-btn{border-radius:${rayon}}`);
  if (b.style === 'contour') r.push(`${P} .btn-primary{background:transparent;color:var(--primary);border:2px solid var(--primary)}${P} .hero .btn-primary{color:#fff;border-color:#fff}`);
  // Espacements et fonds de sections
  const esp = {compact: '2.25rem', normal: null, large: '5.5rem'}[(d.espacements || {}).sections];
  if (esp) r.push(`${P} .menu-section,${P} .info-section,${P} .categories-section{padding-top:${esp};padding-bottom:${esp}}`);
  (Array.isArray(d.sections) ? d.sections : []).forEach(s => {
    const def = TR_THEME_SECTIONS[s && s.id]; if (!def) return;
    const fond = s.fond === 'sombre' ? (trThemeCouleur(t.dark) || '#1a1a1a') : s.fond === 'accent' ? trThemeRgba(trThemeCouleur(t.primary) || '#e63946', 0.08)
      : s.fond === 'carte' ? (trThemeCouleur(t.cardBg) || '#fff') : s.fond === 'clair' ? (trThemeCouleur(t.lightBg) || '#fafafa') : null;
    if (fond) r.push(`${P} ${def.sel}{background:${fond}}`);
    if (s.fond === 'sombre') r.push(`${P} ${def.sel},${P} ${def.sel} h2,${P} ${def.sel} h3{color:#fff}${P} ${def.sel} .section-title span{color:${trThemeCouleur(t.secondary) || '#d4a373'}}`);
  });
  // Pied de page
  const fv = trThemeChoix((d.footer || {}).variant, ['clair', 'sombre', 'couleur'], 'clair');
  const fBg = trThemeCouleur(t.footerBg) || (fv === 'sombre' ? (trThemeCouleur(t.dark) || '#1a1a1a') : fv === 'couleur' ? (trThemeCouleur(t.primary) || '#e63946') : null);
  if (fBg) r.push(`${P} .tg-footer{background:${fBg};color:${trThemeCouleur(t.footerText) || '#ffffff'};border-top-color:transparent}${P} .tg-footer a{color:inherit}`);
  // Animations
  const anim = trThemeChoix((d.animations || {}).niveau, ['aucune', 'douces', 'marquees'], 'douces');
  if (anim === 'aucune') r.push(`${P} *{transition:none!important;animation:none!important}`);
  if (anim === 'marquees') r.push(`@media (prefers-reduced-motion:no-preference){${P} .product-card:hover{transform:translateY(-6px) scale(1.01)}${P} .hero-content{animation:trThemeEntree .8s ease both}@keyframes trThemeEntree{from{opacity:0;transform:translateY(18px)}to{opacity:1;transform:none}}}`);
  // Masquage des sections choisies (classe dédiée : l'affichage d'origine n'est jamais réécrit)
  r.push(`${P} .tr-theme-cache{display:none!important}`);
  return r.join('\n');
}

function trThemePolicesUtiles(def, perso) {
  const t = (def && def.tokens) || {}, p = perso || {};
  return [...new Set([p.fontHeading || t.fontHeading, p.fontBody || t.fontBody].map(trThemePolice).filter(Boolean))];
}
function trThemeChargerPolices(polices) {
  const deja = ['Playfair Display', 'Plus Jakarta Sans', 'Fraunces', 'Manrope'];
  const manquantes = polices.filter(p => !deja.includes(p)); if (!manquantes.length) return;
  const href = 'https://fonts.googleapis.com/css2?' + manquantes.map(p => 'family=' + encodeURIComponent(p).replace(/%20/g, '+') + ':wght@400;600;700').join('&') + '&display=swap';
  if (document.querySelector(`link[data-tr-theme-polices="${href}"]`)) return;
  const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = href; l.setAttribute('data-tr-theme-polices', href); document.head.appendChild(l);
}

/* ---------- application à la vitrine ---------- */
function trThemeSectionsOrdonnees(def) {
  const liste = Array.isArray(def && def.sections) ? def.sections.filter(s => s && TR_THEME_SECTIONS[s.id]) : [];
  const vues = new Set(liste.map(s => s.id));
  return liste.concat(TR_THEME_ORDRE_CLASSIQUE.filter(id => !vues.has(id)).map(id => ({id, visible: true})));
}
function trThemeAppliquerDom(theme) {
  const sf = document.getElementById('view-storefront'); if (!sf) return false;
  const pied = sf.querySelector(':scope > footer.tg-footer');
  if (!trThemeEtat.ordreInitial) trThemeEtat.ordreInitial = TR_THEME_ORDRE_CLASSIQUE.map(id => document.querySelector(TR_THEME_SECTIONS[id].sel)).filter(Boolean);
  let style = document.getElementById('trThemeStyle');
  if (!theme) {
    sf.classList.remove('tr-theme-actif'); sf.removeAttribute('data-tr-theme'); if (style) style.remove();
    document.querySelectorAll('#view-storefront .tr-theme-cache').forEach(el => el.classList.remove('tr-theme-cache'));
    (trThemeEtat.ordreInitial || []).forEach(el => { if (el.parentNode === sf) sf.insertBefore(el, pied || null); });
    return true;
  }
  const def = theme.definition || {}, perso = theme.personnalisation || {};
  const cssTheme = trThemeConfinerCss(theme.css || '');
  if (!style) { style = document.createElement('style'); style.id = 'trThemeStyle'; document.head.appendChild(style); }
  style.textContent = trThemeCss(def, perso) + '\n' + cssTheme;
  trThemeChargerPolices(trThemePolicesUtiles(def, perso));
  sf.classList.add('tr-theme-actif'); sf.setAttribute('data-tr-theme', String(theme.theme_id || ''));
  trThemeSectionsOrdonnees(def).forEach(s => {
    const el = document.querySelector(TR_THEME_SECTIONS[s.id].sel); if (!el || el.parentNode !== sf) return;
    sf.insertBefore(el, pied || null);
    el.classList.toggle('tr-theme-cache', s.visible === false);
  });
  return true;
}

function trThemeParametresApercu() {
  try {
    const q = new URLSearchParams(location.search), id = q.get('tr_apercu_theme');
    if (!id || !/^[0-9a-f-]{36}$/i.test(id)) return null;
    const v = q.get('tr_apercu_version');
    return {theme: id, version: /^\d+$/.test(String(v || '')) ? Number(v) : null};
  } catch (e) { return null; }
}

async function trThemeCharger(restaurantId) {
  let ap = trThemeParametresApercu();
  if (ap) {
    // Prévisualisation réservée aux comptes connectés (vérification réelle faite par le serveur).
    // Un visiteur anonyme qui ouvre une telle adresse voit simplement le site normal.
    let session = null;
    try { session = (await supabaseClient.auth.getSession()).data.session; } catch (e) {}
    trThemeEtat.apercuSession = !!session;
    if (!session && restaurantId !== TR_THEME_DEMO_ID) ap = null;
  }
  if (ap) {
    window.__TR_APERCU_THEME = true;
    const pour = new URLSearchParams(location.search).get('tr_apercu_pour');
    const pRestaurant = /^[0-9a-f-]{36}$/i.test(pour || '') ? pour : (restaurantId === TR_THEME_DEMO_ID ? null : restaurantId);
    const {data, error} = await supabaseClient.rpc('tr_theme_apercu', {p_theme: ap.theme, p_version: ap.version, p_restaurant: pRestaurant});
    if (error) throw error;
    trThemeEtat.apercu = data; return data;
  }
  const {data, error} = await supabaseClient.rpc('tr_theme_vitrine', {p_restaurant: restaurantId});
  if (error) return null;               // fonction absente (migration non appliquée) : apparence classique
  return data || null;
}

/* Appelé à la fin de renderStorefrontHero() : idempotent, une seule lecture serveur par restaurant. */
function trThemeVitrineAppliquer() {
  try {
    if (typeof RESTAURANT === 'undefined' || !RESTAURANT || !RESTAURANT.id || typeof supabaseClient === 'undefined') return;
    if (trThemeEtat.apercuDirect) { trThemeAppliquerDom(trThemeEtat.theme); return; }
    if (trThemeEtat.restaurantId !== RESTAURANT.id) {
      trThemeEtat.restaurantId = RESTAURANT.id; trThemeEtat.theme = null;
      trThemeEtat.promesse = trThemeCharger(RESTAURANT.id).then(t => { trThemeEtat.theme = t; trThemeAppliquerDom(t); trThemeSignalerApercu(t, null); return t; })
        .catch(err => { trThemeAppliquerDom(null); trThemeSignalerApercu(null, err); return null; });
      return;
    }
    trThemeAppliquerDom(trThemeEtat.theme);
  } catch (e) { /* jamais bloquant pour la vitrine */ }
}

/* Prévisualisation intégrée (Laboratoire / gestionnaire) : bandeau d'information et dialogue avec
   la page parente (même origine uniquement). */
function trThemeSignalerApercu(theme, err) {
  if (!trThemeParametresApercu() || !window.__TR_APERCU_THEME) return;
  let b = document.getElementById('trThemeBandeauApercu');
  if (!b) {
    b = document.createElement('div'); b.id = 'trThemeBandeauApercu'; b.setAttribute('role', 'status');
    b.style.cssText = 'position:sticky;bottom:0;left:0;right:0;z-index:5000;background:#1f2937;color:#fff;font:600 12px/1.4 system-ui,sans-serif;padding:8px 12px;text-align:center';
    document.body.appendChild(b);
  }
  b.textContent = err ? `Prévisualisation impossible : ${err.message || err}` :
    `Prévisualisation — ${theme && theme.nom ? theme.nom : 'thème'} v${theme && theme.numero || '?'} (${theme && theme.etat || ''}) · les commandes sont désactivées`;
  try { if (window.parent && window.parent !== window) window.parent.postMessage({type: 'tr-theme-apercu-pret', ok: !err, message: err ? String(err.message || err) : '', version: theme && theme.version_id}, location.origin); } catch (e) {}
}
window.addEventListener('message', (ev) => {
  if (ev.origin !== location.origin || !ev.data || !trThemeParametresApercu()) return;
  const d = ev.data;
  if (d.type === 'tr-theme-definition-directe' && d.theme) {
    // Aperçu instantané d'un brouillon NON ENREGISTRÉ (Studio) : signalé comme tel dans le bandeau.
    trThemeEtat.apercuDirect = true; trThemeEtat.theme = d.theme; trThemeAppliquerDom(d.theme);
    const b = document.getElementById('trThemeBandeauApercu'); if (b) b.textContent = 'Aperçu instantané du brouillon NON ENREGISTRÉ · les commandes sont désactivées';
  }
  if (d.type === 'tr-theme-aller') trThemeApercuAller(d.page);
});
function trThemeApercuAller(page) {
  try {
    const premier = (typeof PRODUCTS !== 'undefined' ? PRODUCTS : []).find(p => p.active);
    if (page === 'produit' || page === 'variantes') {
      const avecVar = (typeof PRODUCTS !== 'undefined' ? PRODUCTS : []).find(p => p.active && Array.isArray(p.variants) && p.variants.length);
      const cible = page === 'variantes' ? (avecVar || premier) : premier; if (cible && typeof openProductModal === 'function') openProductModal(cible.id); return;
    }
    ['productModalOverlay', 'cartDrawerOverlay', 'checkoutOverlay'].forEach(id => document.getElementById(id)?.classList.add('hidden'));
    if (page === 'panier') { if (premier && typeof state !== 'undefined' && !state.cart.length && typeof quickAddToCart === 'function') quickAddToCart(premier.id); if (typeof openCart === 'function') openCart(); return; }
    if (page === 'commande') { if (premier && typeof state !== 'undefined' && !state.cart.length && typeof quickAddToCart === 'function') quickAddToCart(premier.id); if (typeof openCheckout === 'function') openCheckout(); return; }
    const cibles = {accueil: '#tgAccueil', categories: '#tgCategoriesSection', menu: '#tgMenu', infos: '#tgHoraires', avis: '#tgReviewsSection', pied: 'footer.tg-footer', navigation: '#tgHeader'};
    const el = document.querySelector(cibles[page] || '#tgAccueil'); if (el) el.scrollIntoView({behavior: 'smooth', block: 'start'});
    if (page === 'navigation' && window.innerWidth < 900 && typeof openTgMobileMenu === 'function') openTgMobileMenu();
  } catch (e) {}
}

/* ---------- données de démonstration (prévisualisation uniquement) ----------
   URL : /?resto=apercu-demo&tr_apercu_theme=<id>[&tr_apercu_version=<id>]
   Aucune donnée n'est lue ni écrite : un restaurant fictif est fourni au chargeur public existant
   (loadRestaurantPublicFast accepte des résultats préchargés). Les commandes restent bloquées. */
const TR_THEME_DEMO_SLUG = 'apercu-demo';
const TR_THEME_DEMO_ID = '00000000-0000-4000-8000-00000000de30';
function trThemeDemoDemande(slug) { return slug === TR_THEME_DEMO_SLUG && !!trThemeParametresApercu(); }
function trThemeDemoImage(fond, assiette, a, b, c) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 300"><rect width="400" height="300" fill="${fond}"/>`
    + `<ellipse cx="200" cy="165" rx="150" ry="112" fill="rgba(0,0,0,.12)"/><circle cx="200" cy="150" r="118" fill="${assiette}"/><circle cx="200" cy="150" r="92" fill="#fffaf2" opacity=".55"/>`
    + `<ellipse cx="175" cy="140" rx="62" ry="44" fill="${a}"/><ellipse cx="232" cy="168" rx="46" ry="30" fill="${b}"/><circle cx="214" cy="118" r="16" fill="${c}"/><circle cx="150" cy="176" r="11" fill="${c}"/>`
    + `<path d="M120 112q12-16 26-4" stroke="#3f7d3a" stroke-width="5" fill="none" stroke-linecap="round"/></svg>`;
  return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
}
function trThemeDemoPrecharge() {
  const img = trThemeDemoImage;
  const produits = [
    ['Thiéboudienne', 'Riz rouge, poisson frais, légumes du marché.', 3500, 'plats', img('#efe3d0', '#ffffff', '#c4532a', '#e8a33d', '#4d8b3c'), [{name: 'Poisson blanc', delta: 0}, {name: 'Thiof', delta: 1500}]],
    ['Yassa poulet', 'Poulet mariné citron et oignons confits.', 3000, 'plats', img('#eadfcf', '#ffffff', '#e2b04a', '#f3e3a0', '#7a4a21'), []],
    ['Mafé bœuf', 'Sauce arachide onctueuse, riz blanc.', 3500, 'plats', img('#e7dccb', '#ffffff', '#9a5a2b', '#f5efe4', '#d98c3a'), []],
    ['Dibi agneau', 'Agneau grillé au feu de bois, oignons, moutarde.', 5000, 'grillades', img('#ded2c0', '#2b2b2b', '#7b3b1d', '#d9a25b', '#5d8f3b'), [{name: 'Demi-portion', delta: -2000}, {name: 'Portion', delta: 0}]],
    ['Brochettes de poulet', 'Six brochettes marinées, alloco.', 4000, 'grillades', img('#e9ddca', '#ffffff', '#c46a2d', '#f0c15a', '#8a3b1b'), []],
    ['Bissap maison', 'Fleurs d’hibiscus, menthe fraîche.', 1000, 'boissons', img('#f3e6ea', '#ffffff', '#8e1b3a', '#b5294f', '#6fae5a'), [{name: '33 cl', delta: 0}, {name: '1 L', delta: 1500}]],
    ['Jus de bouye', 'Pain de singe, vanille, lait.', 1200, 'boissons', img('#f2ede4', '#ffffff', '#efe4cf', '#d8c6a3', '#a77d4a'), []],
    ['Thiakry', 'Couscous de mil, lait caillé sucré.', 1500, 'desserts', img('#f1ebe1', '#ffffff', '#f7f1e2', '#e6d5b0', '#b8863b'), []]
  ].map(([name, desc, price, cat, photo, variants], i) => ({id: `demo-${i + 1}`, name, desc, price, cat, prep: 15, active: true, available: true,
    variants, variants_required: false, stock: null, threshold: null, photo, gallery_photos: [photo]}));
  const restaurant = {id: TR_THEME_DEMO_ID, created_at: new Date().toISOString(), name: 'Restaurant de démonstration', slug: TR_THEME_DEMO_SLUG, type: 'restaurant',
    primary_color: '#E63946', secondary_color: '#F4A261', text_color: '#1A1A1A', address: 'Avenue de la Démonstration', city: 'Dakar', phone: '',
    hours: null, delivery: null, social: {}, show_map: false, maps_link: '', notifications_enabled: false, order_notification_channel: null,
    is_published: true, hero_title: 'Bienvenue chez nous', hero_subtitle: 'Cuisine de démonstration — aperçu du thème avec des données fictives.',
    logo_data_url: '', cover_data_url: trThemeDemoImage('#3b2416', '#5a3a24', '#c4532a', '#e8a33d', '#4d8b3c'),
    subscription_status: 'active', billing_cycle: 'monthly', trial_ends_at: null, current_period_end: new Date(Date.now() + 864e5 * 30).toISOString(),
    last_renewed_at: null, plan: 'pro', payment_toggles: {cash: true, on_delivery: true}};
  const categories = [['plats', 'Plats du jour', 1], ['grillades', 'Grillades', 2], ['boissons', 'Boissons', 3], ['desserts', 'Desserts', 4]]
    .map(([key, label, sort_order]) => ({key, label, visible_on_home: true, sort_order}));
  window.__TR_APERCU_THEME = true;
  return {found: true, restaurantId: TR_THEME_DEMO_ID, restaurantResult: {data: restaurant, error: null},
    categoriesResult: {data: categories, error: null}, productsResult: {data: produits, error: null}, categoryCoverPhotos: [], categoryCoverPhotosPromise: Promise.resolve([])};
}

/* Icône utilisée par la rubrique gestionnaire (jeu d'icônes existant ICON_PATHS). */
if (typeof ICON_PATHS !== 'undefined' && !ICON_PATHS.palette) {
  ICON_PATHS.palette = '<path d="M12 3a9 9 0 1 0 0 18c1.1 0 1.7-.8 1.7-1.6 0-.9-.7-1.3-.7-2.2 0-.9.7-1.6 1.6-1.6H17a4 4 0 0 0 4-4C21 6.6 17 3 12 3Z"/><circle cx="7.5" cy="11" r="1.2"/><circle cx="10" cy="7" r="1.2"/><circle cx="14.5" cy="7" r="1.2"/>';
}

/* ---------- vignette : miniature dessinée à partir de la définition réelle du thème ----------
   Utilisée comme couverture tant qu'aucune image n'est fournie (aucune capture inventée). */
function trThemeVignette(def, opts) {
  const d = def && typeof def === 'object' ? def : {}, t = d.tokens || {}, o = opts || {};
  const c = (k, x) => trThemeCouleur(t[k]) || x;
  const prim = c('primary', '#E63946'), sec = c('secondary', '#F4A261'), fond = c('lightBg', '#FAFAFA'), carte = c('cardBg', '#FFFFFF'), txt = c('textMain', '#1a1a1a'), bord = c('border', '#eee'), sombre = c('dark', '#1a1a1a');
  const hv = (d.header || {}).variant, hBg = c('headerBg', hv === 'sombre' ? sombre : hv === 'couleur' ? prim : carte);
  const fh = trThemePolice(t.fontHeading) || 'Playfair Display', fb = trThemePolice(t.fontBody) || 'Plus Jakarta Sans';
  const rayon = {arrondi: '4px', pilule: '99px', carre: '0'}[(d.boutons || {}).forme] || '99px', r = String(t.radiusMd || '10px');
  const sections = trThemeSectionsOrdonnees(d).filter(s => s.visible !== false).slice(0, 4).map(s => s.id);
  const cols = (d.menu || {}).disposition === 'liste' ? 1 : Math.min(Number((d.menu || {}).colonnes) || 3, 4);
  const blocs = sections.map(id => {
    if (id === 'hero') return `<div style="height:${(d.hero || {}).variant === 'compact' ? 26 : 46}px;background:linear-gradient(135deg,${sombre},${trThemeAssombrir(prim, 30)});display:flex;align-items:center;justify-content:${(d.hero || {}).variant === 'centre' ? 'center' : 'flex-start'};padding:0 10px"><span style="font:700 11px '${fh}',serif;color:#fff">Bienvenue</span></div>`;
    if (id === 'menu' || id === 'meilleures_ventes') return `<div style="display:grid;grid-template-columns:repeat(${cols},1fr);gap:4px;padding:6px 8px">${Array.from({length: cols === 1 ? 2 : cols}).map(() => `<div style="background:${carte};border:1px solid ${bord};border-radius:${r.replace(/\d+/, n => Math.min(n, 8))};overflow:hidden"><div style="height:${cols === 1 ? 10 : 16}px;background:${sec}"></div><div style="height:4px;margin:3px 4px;background:${txt};opacity:.6;border-radius:2px"></div><div style="height:6px;margin:2px 4px 4px;width:40%;background:${prim};border-radius:${rayon}"></div></div>`).join('')}</div>`;
    if (id === 'categories') return `<div style="display:flex;gap:4px;padding:5px 8px">${[0, 1, 2, 3].map(() => `<span style="width:${(d.categories || {}).style === 'pilules' ? 22 : 12}px;height:12px;border-radius:${(d.categories || {}).style === 'cartes' ? '3px' : '99px'};background:${sec};opacity:.8"></span>`).join('')}</div>`;
    return `<div style="height:14px;margin:4px 8px;border-radius:4px;background:${trThemeRgba(prim, 0.12)}"></div>`;
  }).join('');
  return `<div class="tr-theme-vignette" aria-hidden="true" style="width:100%;aspect-ratio:${o.ratio || '4/3'};overflow:hidden;background:${fond};border-radius:${o.rayon || '10px'};font-family:'${fb}',sans-serif;display:flex;flex-direction:column">
    <div style="height:14px;background:${hBg};display:flex;align-items:center;justify-content:space-between;padding:0 8px;border-bottom:1px solid ${bord}"><span style="width:26px;height:5px;background:${hv === 'sombre' || hv === 'couleur' ? '#fff' : prim};border-radius:2px"></span><span style="width:10px;height:6px;background:${prim};border-radius:${rayon}"></span></div>
    ${blocs}</div>`;
}
