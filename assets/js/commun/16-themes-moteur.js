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
  if (fh) r.push(`${P} h1,${P} h2,${P} h3,${P} h4,${P} .font-heading,${P} .logo{font-family:${trThemeFamille(fh)}}${P}{--trb-titre-police:${trThemeFamille(fh)}}`);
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
  r.push(`${P} .btn,${P} .add-cart-btn{border-radius:${rayon}}${P}{--trb-btn-rayon:${rayon}}`);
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
  // Page construite : les sections classiques non utilisées par la page sont masquées (elles restent dans le DOM).
  r.push(`#view-storefront.trb-actif > :is(header#tgHeader, aside#tgMobileMenu, #tgOverlay, section, footer.tg-footer){display:none!important}`);
  // Bouton « Retour au tableau de bord » (propriétaire connecté) : jamais par-dessus le menu du thème (coin haut droit).
  r.push(`body:has(#view-storefront.trb-actif) #ownerBackBtn{top:auto!important;bottom:88px!important;right:14px!important}`);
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
/* ---------- pages construites (schéma 2) : moteur de rendu chargé à la demande ---------- */
let trThemeRenduPromesse = null;
function trThemeChargerRendu() {
  if (window.TRB) return Promise.resolve(window.TRB);
  if (!trThemeRenduPromesse) trThemeRenduPromesse = new Promise((ok, ko) => {
    const u = (window.__TR_RESSOURCES && window.__TR_RESSOURCES.differes && window.__TR_RESSOURCES.differes['17-themes-rendu']) || '/assets/js/commun/17-themes-rendu.js';
    const sc = document.createElement('script'); sc.src = u; sc.onload = () => window.TRB ? ok(window.TRB) : ko(new Error('moteur de rendu indisponible'));
    sc.onerror = () => { trThemeRenduPromesse = null; ko(new Error('moteur de rendu indisponible')); }; document.head.appendChild(sc);
  });
  return trThemeRenduPromesse;
}
const trThemeEstConstruit = def => !!(def && ((def.page && Array.isArray(def.page.sections)) || (Array.isArray(def.pages) && def.pages.length)));
// « Mon thème » (gestionnaire) : aperçu de SON site avec inspecteur de sélection ; le brouillon arrive par message.
function trThemeEditeurPerso() { try { return new URLSearchParams(location.search).get('tr_editeur') === 'perso' && !!trThemeParametresApercu(); } catch (e) { return false; } }
function trThemeEditeurDemande() { try { return new URLSearchParams(location.search).get('tr_editeur') === '1' && !!trThemeParametresApercu(); } catch (e) { return false; } }
function trThemePageConstruite(sf, theme) {
  let page = document.getElementById('trbPage');
  if (!theme || !trThemeEstConstruit(theme.definition)) {
    if (page) { if (window.TRB) TRB.restaurerNatifs(); page.remove(); }
    sf.classList.remove('trb-actif'); return;
  }
  trThemeChargerRendu().then(TRB => {
    page = document.getElementById('trbPage');
    if (!page) { page = document.createElement('div'); page.id = 'trbPage'; sf.insertBefore(page, sf.firstChild); }
    sf.classList.add('trb-actif');
    const ed = trThemeEditeurDemande(), perso = trThemeEditeurPerso(), S = theme.surcharges && typeof theme.surcharges === 'object' ? theme.surcharges : null;
    page.classList.toggle('trb-mode-edition', ed);
    TRB.rendre(S ? TRB.appliquerSurcharges(theme.definition, S) : theme.definition, page, {editeur: ed, page: (ed || perso) && theme.page_editee != null ? theme.page_editee : null,
      reseaux: S && Array.isArray(S.reseaux) ? S.reseaux : null, logo: S ? S.logo : null, typo: S ? S.typo : null, retouches: S ? S.code : null, vivant: S ? S.vivant : null, inspecteurCode: perso, surCode: ed ? (id, r) => { try { window.parent.postMessage({type: 'trb-code-retire', id, retirees: r}, location.origin); } catch (e) {} } : null});
    if (ed) trThemeChargerCanevas();
    if (perso) trThemeChargerInspecteurPerso();
    try { if (ed) window.parent.postMessage({type: 'trb-rendu', ok: true}, location.origin); } catch (e) {}
  }).catch(err => { try { window.parent.postMessage({type: 'tr-theme-apercu-pret', ok: false, message: String(err.message || err)}, location.origin); } catch (e) {} });
}
let trThemeInspecteurCharge = false;
function trThemeChargerInspecteurPerso() {
  if (trThemeInspecteurCharge) { if (window.TRP_INSPECTEUR) TRP_INSPECTEUR.apresRendu(); return; }
  trThemeInspecteurCharge = true;
  const u = (window.__TR_RESSOURCES && window.__TR_RESSOURCES.differes && window.__TR_RESSOURCES.differes['20-mon-theme-inspecteur']) || '/assets/js/gestionnaire/20-mon-theme-inspecteur.js';
  const sc = document.createElement('script'); sc.src = u; document.head.appendChild(sc);
}
let trThemeCanevasCharge = false;
function trThemeChargerCanevas() {
  if (trThemeCanevasCharge) { if (window.TRB_CANEVAS) TRB_CANEVAS.apresRendu(); return; }
  trThemeCanevasCharge = true;
  const u = (window.__TR_RESSOURCES && window.__TR_RESSOURCES.differes && window.__TR_RESSOURCES.differes['25-studio-canevas']) || '/assets/js/admin/25-studio-canevas.js';
  const sc = document.createElement('script'); sc.src = u; document.head.appendChild(sc);
}

function trThemeAppliquerDom(theme) {
  const sf = document.getElementById('view-storefront'); if (!sf) return false;
  trThemePageConstruite(sf, theme);
  const pied = sf.querySelector(':scope > footer.tg-footer');
  if (!trThemeEtat.ordreInitial) trThemeEtat.ordreInitial = TR_THEME_ORDRE_CLASSIQUE.map(id => document.querySelector(TR_THEME_SECTIONS[id].sel)).filter(Boolean);
  let style = document.getElementById('trThemeStyle');
  if (!theme) {
    sf.classList.remove('tr-theme-actif'); sf.removeAttribute('data-tr-theme'); if (style) style.remove();
    document.querySelectorAll('#view-storefront .tr-theme-cache').forEach(el => el.classList.remove('tr-theme-cache'));
    (trThemeEtat.ordreInitial || []).forEach(el => { if (el.parentNode === sf) sf.insertBefore(el, pied || null); });
    return true;
  }
  const def = theme.definition || {}, perso = Object.assign({}, theme.personnalisation || {}, (theme.surcharges && theme.surcharges.tokens) || {});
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
  // Personnalisation PUBLIÉE de ce restaurant (lue en parallèle ; absente = thème tel quel).
  const [{data, error}, perso] = await Promise.all([supabaseClient.rpc('tr_theme_vitrine', {p_restaurant: restaurantId}),
    supabaseClient.rpc('tr_theme_perso_public', {p_restaurant: restaurantId}).then(r => { if (r.error) trThemeEtat.persoEchouee = true; return r.data; }).catch(() => { trThemeEtat.persoEchouee = true; return null; })]);
  trThemeEtat.lectureEchouee = !!error || !!trThemeEtat.persoEchouee; trThemeEtat.persoEchouee = false;
  if (error) return null;               // fonction absente (migration non appliquée) : apparence classique
  if (data && perso && perso.surcharges && perso.theme_id === data.theme_id) data.surcharges = perso.surcharges;
  return data || null;
}

/* Lot 2 — aucun affichage de l'apparence classique avant le thème actif.
   1. La lecture du thème part dès que l'identifiant du restaurant est connu (en parallèle des données).
   2. L'écran de chargement existant (#restoSplash) reste affiché jusqu'à ce que le thème soit appliqué.
   3. Repli : sans réponse après TR_THEME_ATTENTE_MAX_MS, le site s'affiche (jamais d'écran blanc permanent) ;
      en cas d'erreur, apparence classique immédiatement. */
const TR_THEME_ATTENTE_MAX_MS = 4000;
/* ---------- Version affichée = version publiée (copie locale VALIDÉE par une empreinte serveur) ----------
   Le site garde une copie locale du thème affiché, avec l'empreinte serveur de ce qu'il affiche
   (tr_theme_vitrine_signature : 32 caractères calculés à partir de tr_theme_vitrine elle-même).
   À chaque visite, seule l'empreinte est relue : identique -> la copie est affichée (aucun téléchargement du thème,
   ~230 Ko économisés) ; différente (publication, changement de thème, retrait) -> le thème complet est relu AVANT
   l'affichage : jamais d'ancienne version à l'écran. Après une publication, l'éditeur prévient les autres onglets du
   navigateur et l'application elle-même revérifie l'empreinte (retour sur le site, retour sur l'onglet).
   Aperçus et éditeur : jamais de copie. Navigation privée / stockage plein : la copie est simplement ignorée. */
const TR_THEME_COPIE = 'trThemeCopie2:';
try { Object.keys(localStorage).filter(k => k.indexOf('trThemeCopie:') === 0).forEach(k => localStorage.removeItem(k)); } catch (e) {}
function trThemeCopieLire(id) {
  try { const x = JSON.parse(localStorage.getItem(TR_THEME_COPIE + id) || 'null'); return x && x.v === 2 && typeof x.sig === 'string' && x.sig.length === 32 && Date.now() - x.t < 30 * 864e5 ? x : null; } catch (e) { return null; }
}
function trThemeCopieEcrire(id, sig, data) {
  try { localStorage.setItem(TR_THEME_COPIE + id, JSON.stringify({v: 2, t: Date.now(), sig, data: data || null})); }
  catch (e) { try { Object.keys(localStorage).filter(k => k.indexOf(TR_THEME_COPIE) === 0).forEach(k => localStorage.removeItem(k)); } catch (x) {} }
}
function trThemeCopieOublier(id) { try { localStorage.removeItem(TR_THEME_COPIE + id); } catch (e) {} }
async function trThemeSignatureServeur(id) {
  const r = await supabaseClient.rpc('tr_theme_vitrine_signature', {p_restaurant: id});
  if (r.error) throw r.error;
  return typeof r.data === 'string' && r.data.length === 32 ? r.data : null;
}
/* Lecture de la version publique : {t: thème (ou null), sig: empreinte serveur (ou null)}. */
async function trThemeLireVersion(id, copie) {
  const apercu = !!trThemeParametresApercu();
  let sig = null;
  if (!apercu && copie) { try { sig = await trThemeSignatureServeur(id); } catch (e) { sig = null; } }
  if (copie && sig && sig === copie.sig) return {t: copie.data, sig, depuis: 'copie'};
  const [t, s2] = await Promise.all([trThemeCharger(id), apercu ? Promise.resolve(null) : (sig ? Promise.resolve(sig) : trThemeSignatureServeur(id).catch(() => null))]);
  if (trThemeEtat.lectureEchouee) {
    if (copie) return {t: copie.data, sig: copie.sig, depuis: 'copie (serveur injoignable)'};
    return {t, sig: null, depuis: 'serveur incomplet'};
  }
  if (!apercu && s2) trThemeCopieEcrire(id, s2, t);
  return {t, sig: s2, depuis: 'serveur'};
}
function trThemePrecharger(restaurantId) {
  try {
    if (!restaurantId || typeof supabaseClient === 'undefined') return;
    if (trThemeEtat.restaurantId === restaurantId && trThemeEtat.promesse) return;
    trThemeEtat.restaurantId = restaurantId; trThemeEtat.theme = null; trThemeEtat.sig = null; trThemeEtat.pret = false; trThemeEtat.erreur = null; trThemeEtat.signale = false;
    const copie = trThemeParametresApercu() ? null : trThemeCopieLire(restaurantId);
    trThemeEtat.promesse = trThemeLireVersion(restaurantId, copie)
      .then(v => { if (trThemeEtat.restaurantId === restaurantId) { trThemeEtat.theme = v.t; trThemeEtat.sig = v.sig; trThemeEtat.depuis = v.depuis; trThemeEtat.pret = true; } return v.t; })
      .catch(err => { if (trThemeEtat.restaurantId === restaurantId) { trThemeEtat.erreur = err; trThemeEtat.pret = true; } return null; });
  } catch (e) { /* jamais bloquant pour la vitrine */ }
}
/* Revérification légère (empreinte seule) : si le site affiché n'est plus la version publiée, relecture puis
   nouveau rendu. Déclenchée au retour sur le site dans l'application, au retour sur l'onglet (au plus une fois
   toutes les 20 s) et immédiatement après une publication annoncée par l'éditeur. */
let trThemeVerifDerniere = 0;
async function trThemeVerifier(immediat) {
  try {
    const id = trThemeEtat.restaurantId;
    if (!id || !trThemeEtat.pret || trThemeEtat.verifEnCours || trThemeParametresApercu() || typeof supabaseClient === 'undefined') return false;
    if (!immediat && Date.now() - trThemeVerifDerniere < 20000) return false;
    trThemeVerifDerniere = Date.now(); trThemeEtat.verifEnCours = true;
    let s = null; try { s = await trThemeSignatureServeur(id); } catch (e) { return false; }
    if (!s || s === trThemeEtat.sig) return false;
    trThemeCopieOublier(id);
    const v = await trThemeLireVersion(id, null);
    if (trThemeEtat.restaurantId !== id || trThemeEtat.lectureEchouee) return false;
    trThemeEtat.theme = v.t; trThemeEtat.sig = v.sig; trThemeEtat.depuis = 'revérification';
    if (typeof RESTAURANT !== 'undefined' && RESTAURANT && RESTAURANT.id === id && document.getElementById('view-storefront')) trThemeAppliquerDom(v.t);
    return true;
  } catch (e) { return false; } finally { trThemeEtat.verifEnCours = false; }
}
/* Annonce d'une publication (appelée par l'éditeur) : cet onglet et les autres onglets du navigateur se mettent à jour. */
const trThemeCanal = (() => { try { return typeof BroadcastChannel === 'function' ? new BroadcastChannel('tr-theme-publication') : null; } catch (e) { return null; } })();
function trThemeAnnoncerPublication(id) {
  trThemeCopieOublier(id);
  try { if (trThemeCanal) trThemeCanal.postMessage({restaurant: id, t: Date.now()}); } catch (e) {}
  try { localStorage.setItem('trThemePublie', JSON.stringify({restaurant: id, t: Date.now()})); } catch (e) {}
  if (trThemeEtat.restaurantId === id) { trThemeEtat.sig = 'publication-' + Date.now(); trThemeVerifier(true); }
}
function trThemePublicationRecue(d) { if (d && d.restaurant && d.restaurant === trThemeEtat.restaurantId) trThemeVerifier(true); }
if (trThemeCanal) trThemeCanal.onmessage = ev => trThemePublicationRecue(ev.data);
window.addEventListener('storage', ev => { if (ev.key === 'trThemePublie') { try { trThemePublicationRecue(JSON.parse(ev.newValue || 'null')); } catch (e) {} } });
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && typeof state !== 'undefined' && state.view === 'storefront') trThemeVerifier(false); });
if (typeof setView === 'function') {
  const trThemeSetViewOrigine = setView;
  setView = function (v) { const r = trThemeSetViewOrigine.apply(this, arguments); if (v === 'storefront') trThemeVerifier(true); return r; };
}

/* Appelé à la fin de renderStorefrontHero() : idempotent, une seule lecture serveur par restaurant. */
function trThemeVitrineAppliquer() {
  try {
    if (typeof RESTAURANT === 'undefined' || !RESTAURANT || !RESTAURANT.id || typeof supabaseClient === 'undefined') return;
    // Sections publiées pour ce restaurant (jamais dans les aperçus et miniatures de thèmes).
    if (window.TRS && !trThemeParametresApercu()) void TRS.appliquer(RESTAURANT.id);
    if (trThemeEtat.apercuDirect) { trThemeAppliquerDom(trThemeEtat.theme); return; }
    if (trThemeEtat.restaurantId !== RESTAURANT.id || !trThemeEtat.promesse) trThemePrecharger(RESTAURANT.id);
    if (trThemeEtat.pret) { trThemeAppliquerDom(trThemeEtat.theme); trThemeSignalerUneFois(); return; }
    if (!trThemeEtat.attenteDom) {
      trThemeEtat.attenteDom = true;
      const id = trThemeEtat.restaurantId;
      trThemeEtat.promesse.then(() => {
        trThemeEtat.attenteDom = false;
        if (trThemeEtat.restaurantId !== id || typeof RESTAURANT === 'undefined' || !RESTAURANT || RESTAURANT.id !== id) return;
        trThemeAppliquerDom(trThemeEtat.theme); trThemeSignalerUneFois();
      });
    }
  } catch (e) { /* jamais bloquant pour la vitrine */ }
}
function trThemeSignalerUneFois() {
  if (trThemeEtat.signale) return; trThemeEtat.signale = true;
  try { trThemeSignalerApercu(trThemeEtat.theme, trThemeEtat.erreur || null); } catch (e) {}
}
// Lecture anticipée : dès que la vitrine connaît le restaurant (avant tout rendu).
if (typeof loadRestaurantPublicFast === 'function') {
  const trThemeChargementPublicOrigine = loadRestaurantPublicFast;
  loadRestaurantPublicFast = function (restaurantId) { trThemePrecharger(restaurantId); return trThemeChargementPublicOrigine.apply(this, arguments); };
}
// L'écran de chargement ne disparaît qu'une fois le thème actif appliqué (ou après le délai de repli).
if (typeof hideRestoSplash === 'function') {
  const trThemeMasquerChargementOrigine = hideRestoSplash;
  hideRestoSplash = function () {
    const self = this, args = arguments, p = trThemeEtat.promesse;
    if (!p || trThemeEtat.pret) return trThemeMasquerChargementOrigine.apply(self, args);
    let fait = false;
    const fin = () => {
      if (fait) return; fait = true;
      try { if (trThemeEtat.pret && typeof RESTAURANT !== 'undefined' && RESTAURANT && RESTAURANT.id === trThemeEtat.restaurantId) trThemeVitrineAppliquer(); } catch (e) {}
      trThemeMasquerChargementOrigine.apply(self, args);
    };
    p.then(() => requestAnimationFrame(() => requestAnimationFrame(fin)));   // laisser le thème se peindre sous l'écran de chargement
    setTimeout(fin, TR_THEME_ATTENTE_MAX_MS);
  };
}

/* Prévisualisation intégrée (Laboratoire / gestionnaire) : bandeau d'information et dialogue avec
   la page parente (même origine uniquement). */
function trThemeSignalerApercu(theme, err) {
  if (!trThemeParametresApercu() || !window.__TR_APERCU_THEME) return;
  let b = document.getElementById('trThemeBandeauApercu');
  if (!b && trThemeModeMiniature()) {
    // Miniature de la boutique : pas de bandeau, seulement le signal « prêt » à la page parente.
    try { if (window.parent && window.parent !== window) window.parent.postMessage({type: 'tr-theme-apercu-pret', ok: !err, message: err ? String(err.message || err) : '', version: theme && theme.version_id}, location.origin); } catch (e) {}
    return;
  }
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

/* ---------- PRÉSENTATION COMMERCIALE d'un thème (fiche boutique) ----------
   Rendu partagé par le Laboratoire (aperçu commercial, classement) et la boutique des gestionnaires.
   Distinct du site produit par le thème : c'est la « vitrine » du thème lui-même. Valeurs filtrées ici
   (couleurs, adresses https uniquement) : aucune donnée de présentation n'est insérée telle quelle. */
const TR_THEME_DISPOSITIONS = {fond_texte_haut: 'Photo derrière, texte en haut', fond_texte_bas: 'Photo derrière, texte en bas', image_gauche: 'Photo à gauche, texte à droite',
  image_droite: 'Photo à droite, texte à gauche', grande_image_titre: 'Grande image, titre superposé', captures: 'Plusieurs captures', maquette_telephone: 'Maquette téléphone', maquette_ordinateur: 'Maquette ordinateur'};
function trThemeEsc(v) { return String(v == null ? '' : v).replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c])); }
function trThemeUrlSure(u) { u = String(u || '').trim(); return /^(https:\/\/[^\s"'()<>\\]{3,800}|\/assets\/[^\s"'()<>\\]{1,300})$/.test(u) ? u : ''; }
function trThemeCouleurSure(v, d) { v = String(v || '').trim(); return /^(#[0-9a-fA-F]{3,8}|rgba?\([\d\s.,%]+\)|transparent)$/.test(v) ? v : d; }
function trThemePresentationDe(f, appareil) {
  const p = (f && f.presentation) || {};
  const base = p.ordinateur || {}, tel = p.telephone || {};
  return appareil === 'telephone' ? Object.assign({}, base, Object.fromEntries(Object.entries(tel).filter(([, v]) => v !== '' && v != null))) : base;
}
function trThemeCarteApercu(f, appareil, opts) {
  f = f || {}; const o = opts || {}, p = trThemePresentationDe(f, appareil);
  const disp = TR_THEME_DISPOSITIONS[p.disposition] ? p.disposition : 'fond_texte_bas';
  const img = trThemeUrlSure(p.image) || trThemeUrlSure(f.image_couverture);
  const imgs = (Array.isArray(p.images) && p.images.length ? p.images : (f.images || [])).map(trThemeUrlSure).filter(Boolean).slice(0, 6);
  const fond = trThemeCouleurSure(p.fond, '#1f2330'), ct = trThemeCouleurSure(p.couleur_titre, ['image_gauche', 'image_droite', 'captures'].includes(disp) ? '#1a1a1a' : '#ffffff');
  const cx = trThemeCouleurSure(p.couleur_texte, ['image_gauche', 'image_droite', 'captures'].includes(disp) ? '#555555' : 'rgba(255,255,255,.88)');
  const police = trThemePolice(p.police), fam = police ? trThemeFamille(police) : 'inherit';
  const h = Math.max(160, Math.min(720, Number(p.hauteur) || (appareil === 'telephone' ? 300 : 340)));
  const voile = Math.max(0, Math.min(0.9, p.voile == null || p.voile === '' ? 0.45 : Number(p.voile)));
  const pos = `${Math.max(0, Math.min(100, Number(p.image_x == null ? 50 : p.image_x)))}% ${Math.max(0, Math.min(100, Number(p.image_y == null ? 50 : p.image_y)))}%`;
  const titre = trThemeEsc(p.titre || f.nom || 'Thème'), st = trThemeEsc(p.sous_titre || ''), tx = trThemeEsc(p.texte || (o.description === false ? '' : f.description || '')).slice(0, 600);
  const align = ['left', 'center', 'right'].includes(p.alignement) ? p.alignement : 'left';
  const bc = trThemeCouleurSure(p.bouton_couleur, '#c9962f'), btc = trThemeCouleurSure(p.bouton_texte_couleur, '#ffffff');
  const br = {pilule: '999px', arrondi: '8px', carre: '0'}[p.bouton_forme] || '999px';
  const tt = Math.max(16, Math.min(64, Number(p.taille_titre) || (appareil === 'telephone' ? 24 : 30)));
  const bouton = p.bouton_texte ? `<span style="display:inline-block;margin-top:12px;background:${bc};color:${btc};border-radius:${br};padding:9px 18px;font-weight:700;font-size:13px">${trThemeEsc(p.bouton_texte)}</span>` : '';
  const etiq = p.afficher_etiquettes === false || !Array.isArray(f.etiquettes) ? '' : f.etiquettes.filter(e => e.active !== false && e.affichee !== false).slice(0, 4)
    .map(e => `<span style="display:inline-block;border-radius:999px;padding:2px 9px;font-size:11px;font-weight:700;margin:0 4px 4px 0;background:${trThemeCouleurSure(e.couleur, '#3868aa')};color:#fff">${trThemeEsc(e.nom)}</span>`).join('');
  const prix = o.prix ? `<div style="margin-top:8px;font-weight:800;font-size:14px">${trThemeEsc(o.prix)}</div>` : '';
  const bloc = `<div style="text-align:${align};font-family:${fam}">${etiq ? `<div>${etiq}</div>` : ''}<div style="font-size:${tt}px;font-weight:800;line-height:1.15;color:${ct}">${titre}</div>${st ? `<div style="font-size:${Math.round(tt * 0.55)}px;margin-top:6px;color:${ct};opacity:.9">${st}</div>` : ''}${tx ? `<p style="margin:8px 0 0;font-size:13px;line-height:1.5;color:${cx}">${tx}</p>` : ''}${prix}${bouton}</div>`;
  const vignette = img ? `<img src="${trThemeEsc(img)}" alt="" loading="lazy" style="width:100%;height:100%;object-fit:cover;object-position:${pos};display:block">` : trThemeVignette(f.definition_apercu, {ratio: 'auto', rayon: '0'}).replace('aspect-ratio:auto;', 'height:100%;');
  const R = 'border-radius:16px;overflow:hidden;position:relative';
  if (disp === 'fond_texte_haut' || disp === 'fond_texte_bas' || disp === 'grande_image_titre') {
    const just = disp === 'fond_texte_haut' ? 'flex-start' : disp === 'grande_image_titre' ? 'center' : 'flex-end';
    const grad = disp === 'fond_texte_haut' ? `linear-gradient(rgba(0,0,0,${voile}),transparent 70%)` : disp === 'grande_image_titre' ? `rgba(0,0,0,${voile})` : `linear-gradient(transparent 30%,rgba(0,0,0,${voile + 0.2}))`;
    return `<div class="tr-theme-presentation" style="${R};height:${h}px;background:${fond}"><div style="position:absolute;inset:0">${vignette}</div><div style="position:absolute;inset:0;background:${grad}"></div><div style="position:absolute;inset:0;display:flex;flex-direction:column;justify-content:${just};padding:${appareil === 'telephone' ? 18 : 28}px">${bloc}</div></div>`;
  }
  if (disp === 'image_gauche' || disp === 'image_droite') {
    const pile = appareil === 'telephone';
    return `<div class="tr-theme-presentation" style="${R};background:${trThemeCouleurSure(p.fond, '#ffffff')};display:grid;grid-template-columns:${pile ? '1fr' : '1fr 1fr'};min-height:${pile ? 'auto' : h + 'px'}"><div style="${pile ? `height:${Math.round(h * 0.6)}px` : ''};order:${disp === 'image_droite' && !pile ? 2 : 0}">${vignette}</div><div style="padding:${pile ? 18 : 28}px;display:flex;flex-direction:column;justify-content:center">${bloc}</div></div>`;
  }
  if (disp === 'captures') {
    const liste = (imgs.length ? imgs : [img]).filter(Boolean);
    return `<div class="tr-theme-presentation" style="${R};background:${trThemeCouleurSure(p.fond, '#f4f1ec')};padding:${appareil === 'telephone' ? 16 : 24}px">${bloc}<div style="display:grid;grid-template-columns:repeat(${appareil === 'telephone' ? 2 : Math.min(3, Math.max(1, liste.length))},1fr);gap:8px;margin-top:14px">${(liste.length ? liste : ['']).map(u => `<div style="aspect-ratio:4/3;border-radius:10px;overflow:hidden;background:#ddd;box-shadow:0 6px 16px rgba(0,0,0,.12)">${u ? `<img src="${trThemeEsc(u)}" alt="" loading="lazy" style="width:100%;height:100%;object-fit:cover">` : trThemeVignette(f.definition_apercu, {rayon: '0'})}</div>`).join('')}</div></div>`;
  }
  const tel = disp === 'maquette_telephone';
  const ecran = `<div style="${tel ? 'width:150px;height:300px;border-radius:26px;border:8px solid #111' : 'width:100%;max-width:380px;aspect-ratio:16/10;border-radius:10px 10px 0 0;border:8px solid #222;border-bottom-width:14px'};overflow:hidden;background:#fff;box-shadow:0 18px 40px rgba(0,0,0,.3);margin:0 auto">${vignette}</div>${tel ? '' : '<div style="width:62%;max-width:420px;height:8px;background:#999;border-radius:0 0 8px 8px;margin:0 auto"></div>'}`;
  return `<div class="tr-theme-presentation" style="${R};background:${fond};display:grid;grid-template-columns:${appareil === 'telephone' ? '1fr' : '1.1fr 1fr'};gap:20px;align-items:center;padding:${appareil === 'telephone' ? 18 : 28}px;min-height:${h}px"><div>${bloc}</div><div>${ecran}</div></div>`;
}

/* ---------- GRILLE DE LA BOUTIQUE (classement / affichage) ----------
   Réglages « vitrine » enregistrés dans tr_theme_reglages.vitrine ; mêmes règles pour l'aperçu du
   Classement et pour la boutique réelle des gestionnaires. */
const TR_THEME_VITRINE_DEFAUT = {colonnes: {d: 3, t: 2, m: 1}, espace: {d: 16, t: 14, m: 12}, carte: {ratio: '4/3', hauteurImage: {d: 0, t: 0, m: 0}, rayon: 14, ombre: 's', alignement: 'left',
  ordre: ['image', 'etiquettes', 'nom', 'description', 'prix', 'boutons'], afficher: {description: true, prix: true, etiquettes: true}},
  bouton: {visible: true, texte: 'Voir le thème', couleur: '#c9962f', texteCouleur: '#ffffff', forme: 'pilule', taille: 'm', position: 'bas', action: 'fiche', pleineLargeur: false},
  bouton2: {visible: true, texte: 'Prévisualiser', style: 'contour'},
  voirPlus: {actif: true, texte: 'Voir plus de thèmes', style: 'contour', position: 'centre', initial: {d: 9, t: 6, m: 4}, parClic: 6},
  sections: {misEnAvant: true, nouveautes: true, populaires: true, promotions: true, gratuits: false, premium: false, collections: true}, filtres: true};
function trThemeVitrineFusion(v) {
  const d = JSON.parse(JSON.stringify(TR_THEME_VITRINE_DEFAUT)), src = v && typeof v === 'object' ? v : {};
  (function f(a, b) { Object.keys(b || {}).forEach(k => { if (b[k] && typeof b[k] === 'object' && !Array.isArray(b[k]) && a[k] && typeof a[k] === 'object' && !Array.isArray(a[k])) f(a[k], b[k]); else if (b[k] !== undefined) a[k] = b[k]; }); })(d, src);
  return d;
}
function trThemeGrilleBoutique(themes, vitrineBrute, appareil, opts) {
  const v = trThemeVitrineFusion(vitrineBrute), o = opts || {}, dev = {ordinateur: 'd', tablette: 't', telephone: 'm'}[appareil] || appareil || 'd';
  const n = k => Math.max(1, Math.min(6, Number((v.colonnes || {})[k]) || 1)), gap = Math.max(0, Math.min(48, Number((v.espace || {})[dev]) || 12));
  const c = v.carte, b = v.bouton, b2 = v.bouton2, vp = v.voirPlus;
  const hImg = Number((c.hauteurImage || {})[dev]) || 0, ratio = /^\d{1,2}\/\d{1,2}$/.test(c.ratio || '') ? c.ratio : '4/3';
  const ombre = {aucune: 'none', s: '0 2px 10px rgba(0,0,0,.07)', m: '0 8px 22px rgba(0,0,0,.12)'}[c.ombre] || 'none';
  const rayon = Math.max(0, Math.min(32, Number(c.rayon) || 0)), align = ['left', 'center'].includes(c.alignement) ? c.alignement : 'left';
  const bpad = {p: '6px 12px', m: '9px 16px', g: '12px 22px'}[b.taille] || '9px 16px', bray = {pilule: '999px', arrondi: '8px', carre: '0'}[b.forme] || '999px';
  const initial = Math.max(1, Number(((vp.initial || {})[dev])) || 6), parClic = Math.max(1, Number(vp.parClic) || 6);
  const ordre = (Array.isArray(c.ordre) && c.ordre.length ? c.ordre : TR_THEME_VITRINE_DEFAUT.carte.ordre).filter(x => ['image', 'etiquettes', 'nom', 'description', 'prix', 'boutons'].includes(x));
  const carte = (t, i) => {
    const parts = {
      image: (() => {
        const couv = trThemeUrlSure(t.image_couverture), cap = !couv && o.capture ? o.capture(t) : null, mini = !couv && !cap && o.miniature ? o.miniature(t) : '';
        const prio = i < (o.prioritaires != null ? o.prioritaires : n(dev)), tailles = `(max-width:640px) ${Math.round(100 / n('m'))}vw, (max-width:1024px) ${Math.round(100 / n('t'))}vw, ${Math.round(100 / n('d'))}vw`;
        const pastilles = o.pastilles ? `<span style="position:absolute;top:8px;left:8px;right:8px;display:flex;flex-wrap:wrap;gap:4px;z-index:2;pointer-events:none">${o.pastilles(t)}</span>`
          : `${t.mis_en_avant ? '<span style="position:absolute;top:8px;left:8px;background:#c9962f;color:#fff;font-size:10.5px;font-weight:800;padding:3px 8px;border-radius:999px">En avant</span>' : ''}${t.nouveaute ? '<span style="position:absolute;top:8px;right:8px;background:#1f2330;color:#fff;font-size:10.5px;font-weight:800;padding:3px 8px;border-radius:999px">Nouveau</span>' : ''}`;
        return `<div ${mini ? `data-tr-miniature="${trThemeEsc(mini)}"` : ''} style="position:relative;${hImg ? `height:${hImg}px` : `aspect-ratio:${ratio}`};overflow:hidden;background:#eee">${couv ? `<img src="${trThemeEsc(t.image_couverture)}" alt="" loading="${prio ? 'eager' : 'lazy'}" fetchpriority="${prio ? 'high' : 'auto'}" decoding="async" style="width:100%;height:100%;object-fit:cover">`
          : cap ? trThemeImageHtml(cap, {prioritaire: prio, sizes: tailles, alt: `Site ${t.nom || ''}`}) : trThemeVignette(t.definition_apercu, {rayon: '0', ratio: hImg ? 'auto' : ratio})}
        ${pastilles}</div>`;
      })(),
      etiquettes: c.afficher.etiquettes === false || !(t.etiquettes || []).length ? '' : `<div>${(t.etiquettes || []).filter(e => e.active !== false && e.affichee !== false).slice(0, 3).map(e => `<span style="display:inline-block;border-radius:999px;padding:1px 8px;font-size:10.5px;font-weight:700;margin:0 3px 3px 0;background:${trThemeCouleurSure(e.couleur, '#3868aa')};color:#fff">${trThemeEsc(e.nom)}</span>`).join('')}</div>`,
      nom: `<strong style="display:block;font-size:14.5px">${trThemeEsc(t.nom)}</strong>${o.infos ? o.infos(t) : ''}`,
      description: c.afficher.description === false || !t.description ? '' : `<p style="margin:4px 0 0;font-size:12px;color:#666;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden">${trThemeEsc(t.description)}</p>`,
      prix: c.afficher.prix === false ? '' : `<div style="margin-top:6px;font-weight:800;font-size:13px">${trThemeEsc(o.prix ? o.prix(t) : '')}</div>`,
      boutons: o.boutonsHtml ? `<div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:10px;justify-content:${align === 'center' ? 'center' : 'flex-start'}">${o.boutonsHtml(t, {couleur: trThemeCouleurSure(b.couleur, '#c9962f'), texte: trThemeCouleurSure(b.texteCouleur, '#fff'), rayon: bray, pad: bpad})}</div>` : (b.visible === false && b2.visible === false) ? '' : `<div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:${b.position === 'haut' ? '0' : '10px'};justify-content:${align === 'center' ? 'center' : 'flex-start'}">
        ${b.visible === false ? '' : `<button type="button" ${o.attrBouton ? o.attrBouton(t, 'principal') : ''} style="border:0;cursor:pointer;background:${trThemeCouleurSure(b.couleur, '#c9962f')};color:${trThemeCouleurSure(b.texteCouleur, '#fff')};border-radius:${bray};padding:${bpad};font:inherit;font-weight:700;font-size:12.5px;${b.pleineLargeur ? 'flex:1' : ''}">${trThemeEsc(b.texte || 'Voir')}</button>`}
        ${b2.visible === false ? '' : `<button type="button" ${o.attrBouton ? o.attrBouton(t, 'secondaire') : ''} style="cursor:pointer;background:${b2.style === 'plein' ? '#1f2330' : 'transparent'};color:${b2.style === 'plein' ? '#fff' : '#1f2330'};border:1px solid #1f2330;border-radius:${bray};padding:${bpad};font:inherit;font-weight:700;font-size:12.5px">${trThemeEsc(b2.texte || 'Prévisualiser')}</button>`}</div>`};
    const corps = ordre.filter(x => x !== 'image' && !(x === 'boutons' && b.position === 'haut')).map(x => parts[x]).join('');
    const avecImage = ordre.includes('image');
    const marque = o.marque ? o.marque(t) : '';
    return `<article class="tr-theme-carte${marque ? ' tr-theme-carte-marquee' : ''}" data-theme="${trThemeEsc(t.id)}" data-index="${i}" ${i >= initial && vp.actif ? 'hidden' : ''} style="${marque ? `outline:3px solid ${trThemeCouleurSure(marque, '#19835c')};outline-offset:-3px;` : ''}background:#fff;color:#1f2330;border-radius:${rayon}px;overflow:hidden;box-shadow:${ombre};border:1px solid rgba(0,0,0,.07);display:flex;flex-direction:column;text-align:${align}">
      ${avecImage && ordre.indexOf('image') === 0 ? parts.image : ''}<div style="padding:12px 14px;flex:1;display:flex;flex-direction:column">${b.position === 'haut' ? parts.boutons : ''}${corps}</div>${avecImage && ordre.indexOf('image') > 0 ? parts.image : ''}</article>`;
  };
  const id = 'trg' + Math.random().toString(36).slice(2, 8);
  const plus = vp.actif && themes.length > initial ? `<div style="display:flex;justify-content:${{gauche: 'flex-start', centre: 'center', droite: 'flex-end'}[vp.position] || 'center'};margin-top:14px"><button type="button" onclick="trThemeVoirPlus('${id}',${parClic})" style="cursor:pointer;border:1px solid #1f2330;background:${vp.style === 'plein' ? '#1f2330' : 'transparent'};color:${vp.style === 'plein' ? '#fff' : '#1f2330'};border-radius:999px;padding:9px 18px;font:inherit;font-weight:700">${trThemeEsc(vp.texte || 'Voir plus')}</button></div>` : '';
  return `<div id="${id}"><style>#${id} .tr-grille{display:grid;gap:${gap}px;grid-template-columns:repeat(${n(dev)},minmax(0,1fr))}${o.responsive ? `@media (max-width:1024px){#${id} .tr-grille{grid-template-columns:repeat(${n('t')},minmax(0,1fr))}}@media (max-width:640px){#${id} .tr-grille{grid-template-columns:repeat(${n('m')},minmax(0,1fr))}}` : ''}</style>
    <div class="tr-grille">${themes.map(carte).join('') || `<p style="color:#888;font-size:13px">${trThemeEsc(o.vide || 'Aucun thème.')}</p>`}</div>${plus}</div>`;
}
/* ---------- IMAGES PRÉ-GÉNÉRÉES (captures réelles WebP, voir tools/captures/generer.js) ----------
   Une seule lecture serveur (tr_theme_images, adresses publiques uniquement) gardée une minute ; les fichiers
   sont servis par le stockage avec un cache d'un an (une nouvelle version = une nouvelle adresse). */
const trThemeImagesEtat = {data: null, promesse: null, le: 0};
function trThemeImagesCharger(force) {
  if (!force && trThemeImagesEtat.promesse && Date.now() - trThemeImagesEtat.le < 60000) return trThemeImagesEtat.promesse;
  trThemeImagesEtat.le = Date.now();
  trThemeImagesEtat.promesse = (typeof supabaseClient === 'undefined' ? Promise.resolve({}) : supabaseClient.rpc('tr_theme_images').then(r => (r && !r.error && r.data) || {}, () => ({})))
    .then(d => { trThemeImagesEtat.data = d; return d; });
  return trThemeImagesEtat.promesse;
}
function trThemeCaptureDe(themeId, version) {
  const e = (trThemeImagesEtat.data || {})[themeId]; if (!e) return null;
  const c = version === 'test' ? (e.test || e.publiee) : e.publiee;
  return c && c.fichiers && trThemeUrlSure(c.fichiers.d800) ? c : null;
}
function trThemeImageHtml(cap, o) {
  o = o || {}; const f = cap.fichiers || {}, u = k => trThemeUrlSure(f[k]);
  const srcset = [['d480', 480], ['d800', 800], ['d1280', 1280]].filter(([k]) => u(k)).map(([k, w]) => `${trThemeEsc(u(k))} ${w}w`).join(', ');
  return `<img src="${trThemeEsc(u('d800'))}" srcset="${srcset}" sizes="${trThemeEsc(o.sizes || '(max-width:640px) 92vw, (max-width:1024px) 46vw, 30vw')}" width="1280" height="960" alt="${trThemeEsc(o.alt || '')}"
    loading="${o.prioritaire ? 'eager' : 'lazy'}" fetchpriority="${o.prioritaire ? 'high' : 'auto'}" decoding="async" data-tr-capture="1" style="width:100%;height:100%;object-fit:cover;object-position:top center;display:block">`;
}

/* ---------- MINIATURES RÉELLES (lot 3) ----------
   Une carte sans image commerciale montre le vrai site produit par le thème (données de démonstration,
   commandes bloquées), rendu à 1280 px de large puis réduit à la taille de la carte. Aucun service externe,
   aucune capture stockée : la miniature n'est chargée que lorsque la carte est à l'écran, quelques-unes à la
   fois, et déchargée quand elle s'en éloigne. En cas d'échec ou de lenteur, la vignette dessinée reste. */
const TR_THEME_MINI_LARGEUR = 1280;
const trThemeMini = {obs: null, actives: new Set(), file: [], enCours: 0};
function trThemeMiniLimites() { const tel = window.innerWidth <= 640; return {vivantes: tel ? 3 : 6, simultanees: tel ? 1 : 2, delai: 15000}; }
function trThemeMiniatures(racine) {
  try {
    if (!racine || typeof IntersectionObserver === 'undefined') return;
    if (trThemeMini.obs) trThemeMini.obs.disconnect();
    trThemeMini.actives.forEach(b => { if (!b.isConnected) trThemeMiniDecharger(b); });
    trThemeMini.file = trThemeMini.file.filter(b => b.isConnected);
    trThemeMini.obs = new IntersectionObserver(entrees => entrees.forEach(e => {
      const b = e.target;
      if (e.isIntersecting) { if (!b.__trMini && !trThemeMini.file.includes(b)) { trThemeMini.file.push(b); trThemeMiniSuivante(); } }
      else { trThemeMini.file = trThemeMini.file.filter(x => x !== b); if (b.__trMini && trThemeMini.actives.size > trThemeMiniLimites().vivantes) trThemeMiniDecharger(b); }
    }), {rootMargin: '250px 0px'});
    racine.querySelectorAll('[data-tr-miniature]').forEach(b => trThemeMini.obs.observe(b));
  } catch (e) { /* la vignette dessinée reste affichée */ }
}
function trThemeMiniSuivante() {
  const lim = trThemeMiniLimites();
  while (trThemeMini.enCours < lim.simultanees && trThemeMini.file.length) {
    const b = trThemeMini.file.shift(); if (!b.isConnected || b.__trMini) continue;
    // Au-delà du nombre de miniatures vivantes : on libère la plus ancienne hors écran.
    if (trThemeMini.actives.size >= lim.vivantes) {
      const vieille = [...trThemeMini.actives].find(x => { const r = x.getBoundingClientRect(); return r.bottom < -250 || r.top > window.innerHeight + 250 || !x.isConnected; });
      if (vieille) trThemeMiniDecharger(vieille); else { trThemeMini.file.unshift(b); return; }
    }
    trThemeMiniCharger(b, lim.delai);
  }
}
function trThemeMiniCharger(b, delai) {
  const url = b.getAttribute('data-tr-miniature'); if (!/^\/\?resto=/.test(url || '')) return;
  const f = document.createElement('iframe');
  f.className = 'tr-theme-mini-cadre'; f.title = ''; f.tabIndex = -1; f.setAttribute('aria-hidden', 'true'); f.setAttribute('scrolling', 'no');
  const ech = () => { const s = (b.clientWidth || 300) / TR_THEME_MINI_LARGEUR; f.style.transform = `scale(${s})`; f.style.height = Math.ceil((b.clientHeight || 225) / s) + 'px'; };
  f.style.cssText = `position:absolute;top:0;left:0;width:${TR_THEME_MINI_LARGEUR}px;border:0;transform-origin:0 0;pointer-events:none;opacity:0;transition:opacity .35s;background:#fff`;
  b.__trMini = {f, fini: false}; trThemeMini.actives.add(b); trThemeMini.enCours++;
  const terminer = ok => {
    const m = b.__trMini; if (!m || m.fini) return; m.fini = true; clearTimeout(m.minuteur); window.removeEventListener('message', m.ecoute);
    trThemeMini.enCours = Math.max(0, trThemeMini.enCours - 1);
    if (ok) { setTimeout(() => { if (b.__trMini === m) { f.style.opacity = '1'; b.setAttribute('data-tr-miniature-etat', 'pret'); } }, 700); }
    else { trThemeMiniDecharger(b); b.setAttribute('data-tr-miniature-etat', 'echec'); b.removeAttribute('data-tr-miniature'); }
    trThemeMiniSuivante();
  };
  b.__trMini.ecoute = ev => { if (ev.source === f.contentWindow && ev.origin === location.origin && ev.data && ev.data.type === 'tr-theme-apercu-pret') terminer(!!ev.data.ok); };
  window.addEventListener('message', b.__trMini.ecoute);
  b.__trMini.minuteur = setTimeout(() => terminer(false), delai);
  if (typeof ResizeObserver !== 'undefined') { b.__trMini.ro = new ResizeObserver(ech); b.__trMini.ro.observe(b); }
  ech(); f.src = url; b.appendChild(f);
}
function trThemeMiniDecharger(b) {
  const m = b.__trMini; if (!m) return;
  if (!m.fini) { m.fini = true; clearTimeout(m.minuteur); window.removeEventListener('message', m.ecoute); trThemeMini.enCours = Math.max(0, trThemeMini.enCours - 1); }
  try { m.ro && m.ro.disconnect(); } catch (e) {}
  try { m.f.src = 'about:blank'; m.f.remove(); } catch (e) {}
  b.__trMini = null; trThemeMini.actives.delete(b); b.removeAttribute('data-tr-miniature-etat');
}
function trThemeModeMiniature() { try { return new URLSearchParams(location.search).get('tr_miniature') === '1' && !!trThemeParametresApercu(); } catch (e) { return false; } }
if (trThemeModeMiniature()) {
  try { const s = document.createElement('style'); s.textContent = 'html,body{overflow:hidden!important;scrollbar-width:none}html::-webkit-scrollbar,body::-webkit-scrollbar{display:none}#trThemeBandeauApercu{display:none!important}'; (document.head || document.documentElement).appendChild(s); } catch (e) {}
}

function trThemeVoirPlus(id, n) {
  const racine = document.getElementById(id); if (!racine) return;
  const caches = [...racine.querySelectorAll('.tr-theme-carte[hidden]')];
  caches.slice(0, n).forEach(x => { x.hidden = false; });
  if (caches.length <= n) { const b = racine.querySelector(':scope > div:last-child button'); if (b) b.parentElement.remove(); }
}
