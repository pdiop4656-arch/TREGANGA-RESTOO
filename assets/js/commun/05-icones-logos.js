/* TerangaResto — 05-icones-logos (niveau commun). Extrait de index.html (a816971), ordre d'origine conservé. */

/* Source unique du logo — une seule occurrence du base64 dans tout le
   fichier, référencée partout ailleurs (JS ou <img class="logo-asset">). */
const LOGO_SRC = "/assets/images/logo-terangaresto.png?v=23b40f1511";
const WAVE_SRC = "/assets/images/wave.jpg?v=cca2a2fadc";
const OM_SRC = "/assets/images/orange-money.png?v=97ee2a6c23";

/* ============================================================
   SYSTÈME D'ICÔNES — famille unique, cohérente, sans emoji.
   Icônes vectorielles (trait, 24x24, arrondi), taille et
   couleur contrôlées à l'appel. Remplace tous les emojis.
   ============================================================ */
const ICON_PATHS = {
  // Navigation dashboard
  dashboard:'<rect x="3" y="3" width="7" height="9" rx="1.5"/><rect x="14" y="3" width="7" height="5" rx="1.5"/><rect x="14" y="12" width="7" height="9" rx="1.5"/><rect x="3" y="16" width="7" height="5" rx="1.5"/>',
  receipt:'<path d="M6 2h12v18l-2.5-1.5L13 20l-2.5-1.5L8 20l-2-1.5V2z"/><line x1="9" y1="7" x2="15" y2="7"/><line x1="9" y1="11" x2="15" y2="11"/><line x1="9" y1="15" x2="12.5" y2="15"/>',
  calculator:'<rect x="4" y="2" width="16" height="20" rx="2"/><line x1="8" y1="6" x2="16" y2="6"/><line x1="8" y1="10.5" x2="8" y2="10.6"/><line x1="12" y1="10.5" x2="12" y2="10.6"/><line x1="16" y1="10.5" x2="16" y2="10.6"/><line x1="8" y1="14.5" x2="8" y2="14.6"/><line x1="12" y1="14.5" x2="12" y2="14.6"/><line x1="16" y1="14.5" x2="16" y2="14.6"/><line x1="8" y1="18.5" x2="8" y2="18.6"/><line x1="12" y1="18.5" x2="12" y2="18.6"/><line x1="16" y1="18.5" x2="16" y2="18.6"/>',
  chart:'<line x1="4" y1="20" x2="20" y2="20"/><rect x="6" y="13" width="3.2" height="7"/><rect x="10.4" y="9" width="3.2" height="11"/><rect x="14.8" y="5" width="3.2" height="15"/>',
  wallet:'<path d="M3 7a2 2 0 012-2h12a2 2 0 012 2v3H5a2 2 0 00-2 2v6a2 2 0 002 2h14a2 2 0 002-2V9"/><path d="M17 13a1.5 1.5 0 100 3 1.5 1.5 0 000-3z"/>',
  grid:'<rect x="3" y="3" width="8" height="8" rx="1.5"/><rect x="13" y="3" width="8" height="8" rx="1.5"/><rect x="3" y="13" width="8" height="8" rx="1.5"/><rect x="13" y="13" width="8" height="8" rx="1.5"/>',
  sliders:'<line x1="4" y1="6" x2="20" y2="6"/><circle cx="9" cy="6" r="2" fill="var(--icon-fill,var(--cream))"/><line x1="4" y1="12" x2="20" y2="12"/><circle cx="15" cy="12" r="2" fill="var(--icon-fill,var(--cream))"/><line x1="4" y1="18" x2="20" y2="18"/><circle cx="11" cy="18" r="2" fill="var(--icon-fill,var(--cream))"/>',
  card:'<rect x="2.5" y="5" width="19" height="14" rx="2.2"/><line x1="2.5" y1="10" x2="21.5" y2="10"/><line x1="6" y1="15" x2="10" y2="15"/>',
  users:'<circle cx="9" cy="8" r="3.3"/><path d="M3 20c0-3.3 2.7-6 6-6s6 2.7 6 6"/><path d="M16 4.2a3.3 3.3 0 010 6.4"/><path d="M18.5 14c2 .6 3.5 2.7 3.5 5.8"/>',
  qrcode:'<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="5.3" y="5.3" width="2.4" height="2.4"/><rect x="16.3" y="5.3" width="2.4" height="2.4"/><rect x="5.3" y="16.3" width="2.4" height="2.4"/><rect x="14" y="14" width="3" height="3"/><rect x="18" y="14" width="3" height="3"/><rect x="14" y="18" width="3" height="3"/><rect x="18" y="18" width="3" height="3"/>',
  userGroup:'<circle cx="8" cy="7" r="3"/><circle cx="16" cy="7" r="3"/><path d="M2 20c0-3 2.5-5.5 6-5.5S14 17 14 20"/><path d="M10 20c0-3 2.5-5.5 6-5.5S22 17 22 20"/>',
  image:'<rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.6"/><path d="M21 15l-5.2-5.2a2 2 0 00-2.8 0L4 19"/>',
  settings:'<circle cx="12" cy="12" r="7"/><circle cx="12" cy="12" r="2.8"/><line x1="12" y1="5" x2="12" y2="2.3"/><line x1="16.95" y1="7.05" x2="18.75" y2="5.25"/><line x1="19" y1="12" x2="21.7" y2="12"/><line x1="16.95" y1="16.95" x2="18.75" y2="18.75"/><line x1="12" y1="19" x2="12" y2="21.7"/><line x1="7.05" y1="16.95" x2="5.25" y2="18.75"/><line x1="5" y1="12" x2="2.3" y2="12"/><line x1="7.05" y1="7.05" x2="5.25" y2="5.25"/>',
  bell:'<path d="M6 9a6 6 0 1112 0c0 5 1.6 6.6 1.6 6.6H4.4S6 14 6 9z"/><path d="M10 19a2 2 0 004 0"/>',
  bellOff:'<path d="M3 3l18 18"/><path d="M6 9a6 6 0 019.8-4.6M18 9c0 3.3.7 5 1.2 5.9M6 9c0 5-1.6 6.6-1.6 6.6H15"/><path d="M10 19a2 2 0 004 0"/>',
  lock:'<rect x="5" y="11" width="14" height="9.5" rx="2"/><path d="M8 11V7.5a4 4 0 018 0V11"/>',
  check:'<polyline points="4,12.5 9.5,18 20,6"/>',
  checkCircle:'<circle cx="12" cy="12" r="9"/><polyline points="8,12.5 11,15.5 16,9"/>',
  x:'<line x1="6" y1="6" x2="18" y2="18"/><line x1="18" y1="6" x2="6" y2="18"/>',
  xCircle:'<circle cx="12" cy="12" r="9"/><line x1="9" y1="9" x2="15" y2="15"/><line x1="15" y1="9" x2="9" y2="15"/>',
  alertTriangle:'<path d="M12 3.5L2 20.5h20L12 3.5z"/><line x1="12" y1="10" x2="12" y2="14.5"/><line x1="12" y1="17" x2="12" y2="17.1"/>',
  info:'<circle cx="12" cy="12" r="9"/><line x1="12" y1="11" x2="12" y2="16"/><line x1="12" y1="7.5" x2="12" y2="7.6"/>',
  phone:'<path d="M6.5 3h3l1.3 4.5-2 1.6a13 13 0 006.1 6.1l1.6-2 4.5 1.3v3a2 2 0 01-2.2 2A17 17 0 014.5 5.2 2 2 0 016.5 3z"/>',
  mapPin:'<path d="M12 21s7-6.6 7-11.5A7 7 0 105 9.5C5 14.4 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.4"/>',
  clock:'<circle cx="12" cy="12" r="9"/><polyline points="12,7 12,12 15.5,14"/>',
  link:'<path d="M9.5 14.5l5-5"/><path d="M13 6.5l1.4-1.4a4 4 0 015.6 5.6L18.6 12"/><path d="M11 17.5l-1.4 1.4a4 4 0 01-5.6-5.6L5.4 12"/>',
  externalLink:'<path d="M18 13v6a2 2 0 01-2 2H5a2 2 0 01-2-2V8a2 2 0 012-2h6"/><polyline points="15,3 21,3 21,9"/><line x1="10" y1="14" x2="21" y2="3"/>',
  tag:'<path d="M20.5 12.5L12.6 20.4a2 2 0 01-2.8 0l-6.2-6.2a2 2 0 010-2.8L11.5 3.5H19a1.5 1.5 0 011.5 1.5v7.5z"/><circle cx="15.3" cy="8.7" r="1.4"/>',
  camera:'<path d="M4 8.5A1.5 1.5 0 015.5 7h2l1.2-2h6.6l1.2 2h2A1.5 1.5 0 0120 8.5v9A1.5 1.5 0 0118.5 19h-13A1.5 1.5 0 014 17.5v-9z"/><circle cx="12" cy="12.5" r="3.4"/>',
  music:'<path d="M9 18a2.4 2.4 0 100-4.8 2.4 2.4 0 000 4.8z"/><path d="M17 16a2.4 2.4 0 100-4.8 2.4 2.4 0 000 4.8z"/><path d="M11.4 18V5.5L19.4 4v9.6"/>',
  thumbsUp:'<path d="M7 11v9H4a1 1 0 01-1-1v-7a1 1 0 011-1h3z"/><path d="M7 11l3.2-7A2 2 0 0112 3v3.5h5.5A2 2 0 0119.4 9l-1.6 8.3a2 2 0 01-2 1.7H9a2 2 0 01-2-2V11z"/>',
  messageCircle:'<path d="M21 11.5a8.5 8.5 0 01-12.5 7.4L3 20l1.2-5.3A8.5 8.5 0 1121 11.5z"/>',
  map:'<polygon points="3,6 9,3.5 15,6 21,3.5 21,17.5 15,20 9,17.5 3,20"/><line x1="9" y1="3.5" x2="9" y2="17.5"/><line x1="15" y1="6" x2="15" y2="20"/>',
  bag:'<path d="M6 8h12l1 12.5a1.5 1.5 0 01-1.5 1.5H6.5A1.5 1.5 0 015 20.5L6 8z"/><path d="M9 8V6.5a3 3 0 016 0V8"/>',
  utensils:'<path d="M6 2v7a2 2 0 002 2 2 2 0 002-2V2M8 11v11"/><path d="M16 2c-1.5 0-2.5 2-2.5 4.5S14.5 11 16 11m0-9v20"/>',
  flame:'<path d="M12 2s-5.5 5-5.5 10a5.5 5.5 0 0011 0c0-2-1-3.5-2-4.5.3 1.5-.5 2.5-1 2.5-.7 0-1-1-.7-2.3C14.2 6 12 4 12 2z"/>',
  cake:'<circle cx="12" cy="13" r="8"/><path d="M12 13v-3M9.5 13v-2M14.5 13v-2"/><circle cx="12" cy="6.5" r="1"/>',
  cup:'<path d="M5 3h11v10a5.5 5.5 0 01-11 0V3z"/><path d="M16 6h1.5a2.5 2.5 0 010 5H16"/><line x1="5" y1="21" x2="16" y2="21"/>',
  chefHat:'<path d="M7 21h10v-6.3H7V21z"/><path d="M6.5 14.7a4 4 0 01-.5-7.9 3.5 3.5 0 016.4-2 3.5 3.5 0 016.1 2.4 4 4 0 01-.5 7.5z"/>',
  bike:'<circle cx="6" cy="17" r="3.2"/><circle cx="18" cy="17" r="3.2"/><path d="M6 17l4-8h4l3 8M10 9H8m5-4h3l2 4"/>',
  package:'<path d="M21 8l-9-5-9 5 9 5 9-5z"/><path d="M3 8v9l9 5 9-5V8"/><line x1="12" y1="13" x2="12" y2="22"/>',
  banknote:'<rect x="2.5" y="6.5" width="19" height="11" rx="1.5"/><circle cx="12" cy="12" r="2.6"/><line x1="6" y1="9.5" x2="6" y2="9.6"/><line x1="18" y1="14.5" x2="18" y2="14.6"/>',
  star:'<polygon points="12,2.5 15,9.2 22,10 16.7,14.7 18.2,21.5 12,17.9 5.8,21.5 7.3,14.7 2,10 9,9.2"/>',
  search:'<circle cx="10.5" cy="10.5" r="6.5"/><line x1="15.5" y1="15.5" x2="21" y2="21"/>',
  trash:'<line x1="4" y1="7" x2="20" y2="7"/><path d="M6 7l1 13a2 2 0 002 2h6a2 2 0 002-2l1-13"/><path d="M9 7V4.5A1.5 1.5 0 0110.5 3h3A1.5 1.5 0 0115 4.5V7"/><line x1="10" y1="11" x2="10" y2="17"/><line x1="14" y1="11" x2="14" y2="17"/>',
  pencil:'<path d="M4 20l.9-4L16.5 4.4a1.6 1.6 0 012.3 0l.8.8a1.6 1.6 0 010 2.3L8 19.1z"/><line x1="14.5" y1="6.5" x2="17.5" y2="9.5"/>',
  printer:'<path d="M6 9V3.5h12V9"/><rect x="4" y="9" width="16" height="8" rx="1.5"/><rect x="7" y="14" width="10" height="6.5"/>',
  copy:'<rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15H4a1 1 0 01-1-1V4a1 1 0 011-1h10a1 1 0 011 1v1"/>',
  download:'<path d="M12 3v12"/><polyline points="7,10.5 12,15.5 17,10.5"/><line x1="4" y1="20" x2="20" y2="20"/>',
  upload:'<path d="M12 21V9"/><polyline points="7,13.5 12,8.5 17,13.5"/><line x1="4" y1="4" x2="20" y2="4"/>',
  menu:'<line x1="4" y1="7" x2="20" y2="7"/><line x1="4" y1="12" x2="20" y2="12"/><line x1="4" y1="17" x2="20" y2="17"/>',
  chevronDown:'<polyline points="5,8.5 12,15.5 19,8.5"/>',
  chevronUp:'<polyline points="5,15.5 12,8.5 19,15.5"/>',
  arrowRight:'<line x1="4" y1="12" x2="20" y2="12"/><polyline points="14,6 20,12 14,18"/>',
  arrowLeft:'<line x1="20" y1="12" x2="4" y2="12"/><polyline points="10,6 4,12 10,18"/>',
  arrowUp:'<line x1="12" y1="20" x2="12" y2="4"/><polyline points="6,10 12,4 18,10"/>',
  plus:'<line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/>',
  gift:'<rect x="3" y="8" width="18" height="13" rx="2"/><path d="M12 8v13"/><path d="M3 12h18"/><path d="M12 8H7.5A2.5 2.5 0 1 1 10 5.5C10 7 12 8 12 8z"/><path d="M12 8h4.5A2.5 2.5 0 1 0 14 5.5C14 7 12 8 12 8z"/>',
  minus:'<line x1="5" y1="12" x2="19" y2="12"/>',
  loader:'<line x1="12" y1="2" x2="12" y2="6" opacity="1"/><line x1="12" y1="18" x2="12" y2="22" opacity=".25"/><line x1="4.9" y1="4.9" x2="7.8" y2="7.8" opacity=".9"/><line x1="16.2" y1="16.2" x2="19.1" y2="19.1" opacity=".35"/><line x1="2" y1="12" x2="6" y2="12" opacity=".8"/><line x1="18" y1="12" x2="22" y2="12" opacity=".45"/><line x1="4.9" y1="19.1" x2="7.8" y2="16.2" opacity=".6"/><line x1="16.2" y1="7.8" x2="19.1" y2="4.9" opacity=".2"/>',
  building:'<rect x="4" y="3" width="16" height="18" rx="1"/><line x1="8" y1="7.5" x2="8" y2="7.6"/><line x1="12" y1="7.5" x2="12" y2="7.6"/><line x1="16" y1="7.5" x2="16" y2="7.6"/><line x1="8" y1="11.5" x2="8" y2="11.6"/><line x1="12" y1="11.5" x2="12" y2="11.6"/><line x1="16" y1="11.5" x2="16" y2="11.6"/><line x1="8" y1="15.5" x2="8" y2="15.6"/><line x1="16" y1="15.5" x2="16" y2="15.6"/><rect x="10" y="15.5" width="4" height="5.5"/>',
  rotateCcw:'<polyline points="3,4 3,9 8,9"/><path d="M3.5 14.5A8.5 8.5 0 1010 4.2L3 9"/>',
  eyeOff:'<path d="M3 3l18 18"/><path d="M10.6 5.2A9.9 9.9 0 0112 5c5.5 0 9 5 9.5 7-.3.5-1 1.5-2 2.6M6.6 6.6C4 8.4 2.6 11 2.5 12c.6 1 3 5.5 8 6.5.8.2 1.6.2 2.4 0M9.9 9.9a3 3 0 004.2 4.2"/>',
  eye:'<path d="M2.5 12S6 5 12 5s9.5 7 9.5 7-3.5 7-9.5 7-9.5-7-9.5-7z"/><circle cx="12" cy="12" r="3"/>',
  gripVertical:'<circle cx="9" cy="5" r="1"/><circle cx="9" cy="12" r="1"/><circle cx="9" cy="19" r="1"/><circle cx="15" cy="5" r="1"/><circle cx="15" cy="12" r="1"/><circle cx="15" cy="19" r="1"/>',
  send:'<line x1="21" y1="3" x2="10.5" y2="13.5"/><polygon points="21,3 14.5,21 10.5,13.5 3,9.5"/>',
  mail:'<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 7l9 6 9-6"/>',
  refreshCw:'<path d="M3 12a9 9 0 0115.3-6.4L21 8"/><polyline points="21,3 21,8 16,8"/><path d="M21 12a9 9 0 01-15.3 6.4L3 16"/><polyline points="3,21 3,16 8,16"/>',
  trendingUp:'<polyline points="3,17 9,11 13,15 21,6"/><polyline points="15,6 21,6 21,12"/>',
  globe:'<circle cx="12" cy="12" r="9"/><line x1="3" y1="12" x2="21" y2="12"/><path d="M12 3c2.5 2.5 3.7 5.8 3.7 9s-1.2 6.5-3.7 9c-2.5-2.5-3.7-5.8-3.7-9S9.5 5.5 12 3z"/>',
  share:'<circle cx="18" cy="5" r="2.4"/><circle cx="6" cy="12" r="2.4"/><circle cx="18" cy="19" r="2.4"/><line x1="8.2" y1="10.8" x2="15.8" y2="6.2"/><line x1="8.2" y1="13.2" x2="15.8" y2="17.8"/>',
  layers:'<polygon points="12,3 21,8 12,13 3,8"/><polyline points="3,13.5 12,18.5 21,13.5"/><polyline points="3,18 12,23 21,18"/>',
  save:'<path d="M5 3h11l4 4v14a1 1 0 01-1 1H5a1 1 0 01-1-1V4a1 1 0 011-1z"/><path d="M8 3v6h8V3"/><path d="M7 21v-7h10v7"/>',
  library:'<rect x="4" y="4" width="12" height="16" rx="2"/><line x1="8" y1="12" x2="12" y2="12"/><line x1="10" y1="10" x2="10" y2="14"/><path d="M18 8v10a2 2 0 01-2 2"/>',
  home:'<path d="M4 11.5L12 4l8 7.5"/><path d="M6 10v10a1 1 0 001 1h3v-6h4v6h3a1 1 0 001-1V10"/>',
  moreHorizontal:'<circle cx="5" cy="12" r="1.4"/><circle cx="12" cy="12" r="1.4"/><circle cx="19" cy="12" r="1.4"/>',
  rocket:'<path d="M12 2c3 1.5 5 5 5 9 0 2-.7 3.7-1.4 4.8L12 19l-3.6-3.2C7.7 14.7 7 13 7 11c0-4 2-7.5 5-9z"/><circle cx="12" cy="10" r="1.6"/><path d="M8.5 15.5L6 18M15.5 15.5L18 18M9 19l-1.5 2M15 19l1.5 2"/>',
  logout:'<path d="M9 21H5a2 2 0 01-2-2V5a2 2 0 012-2h4"/><polyline points="16,17 21,12 16,7"/><line x1="21" y1="12" x2="9" y2="12"/>',
};

/**
 * ic(name, size, opts) → chaîne SVG inline.
 * opts: {stroke, strokeWidth, fill, className, style}
 */
function ic(name, size, opts){
  size = size || 18;
  opts = opts || {};
  const stroke = opts.stroke || 'currentColor';
  const sw = opts.strokeWidth || 1.8;
  const fill = opts.fill || 'none';
  const inner = ICON_PATHS[name] || ICON_PATHS.info;
  return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="${fill}" stroke="${stroke}" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round" style="display:inline-block;vertical-align:middle;flex-shrink:0;${opts.style||''}" class="${opts.className||''}">${inner}</svg>`;
}
/* Icône badge circulaire/carrée — remplace les pastilles emoji utilisées
   dans les cartes statistiques, listes et en-têtes. */
function icBadge(name, opts){
  opts = opts || {};
  const size = opts.size || 36;
  const bg = opts.bg || 'rgba(232,135,30,.12)';
  const color = opts.color || 'var(--amber-deep)';
  const radius = opts.round ? '999px' : '12px';
  return `<span style="display:inline-flex;align-items:center;justify-content:center;width:${size}px;height:${size}px;border-radius:${radius};background:${bg};color:${color};flex-shrink:0;">${ic(name, Math.round(size*0.5), {stroke:color})}</span>`;
}

/* ---------------- LOGOS DE RÉSEAUX SOCIAUX (marques réelles, pas des
   icônes génériques) — recréations simplifiées mais reconnaissables aux
   couleurs de marque officielles, format carré, jamais déformées. */
const SOCIAL_BRAND = {
  whatsapp:{
    bg:'#25D366',
    svg:'<path d="M12 2.5a9.3 9.3 0 00-8 14l-1 4 4.1-1a9.3 9.3 0 004.9 1.4h0a9.3 9.3 0 100-18.4z" fill="#25D366"/><path d="M8.3 7.4c.2-.5.5-.5.7-.5h.6c.2 0 .4 0 .6.4.2.5.7 1.7.7 1.8.1.2.1.3 0 .5-.1.2-.2.3-.3.5l-.4.5c-.1.2-.3.3-.1.6.2.3.8 1.3 1.7 2.1 1.2 1 2.1 1.4 2.4 1.5.3.1.5.1.7-.1l.6-.7c.2-.2.4-.2.6-.1l1.6.8c.2.1.4.2.4.4.1.2.1 1-.3 1.4-.4.5-1.7 1-2.3 1-.6 0-1.8-.1-3.6-1.4-2.1-1.6-3.4-3.9-3.5-4.1-.1-.2-.9-1.2-.9-2.3 0-1.1.6-1.6.8-1.8z" fill="#fff"/>',
  },
  instagram:{
    bg:'linear-gradient(135deg,#F58529,#DD2A7B,#8134AF,#515BD4)',
    svg:'<rect x="2.5" y="2.5" width="19" height="19" rx="5.5" fill="none" stroke="#fff" stroke-width="1.8"/><circle cx="12" cy="12" r="4.6" fill="none" stroke="#fff" stroke-width="1.8"/><circle cx="17.4" cy="6.6" r="1.15" fill="#fff"/>',
  },
  tiktok:{
    bg:'#000000',
    svg:'<path d="M14.5 3.5c.3 1.7 1.4 3 3.2 3.3v2.4a5.6 5.6 0 01-3.2-1v5.6a4.7 4.7 0 11-4-4.65v2.5a2.2 2.2 0 102.2 2.2V3.5h1.8z" fill="#fff"/><path d="M14.5 3.5c.3 1.7 1.4 3 3.2 3.3" stroke="#25F4EE" stroke-width=".5" fill="none" opacity=".7"/><path d="M10.5 14.15a2.2 2.2 0 102.2 2.2" stroke="#FE2C55" stroke-width=".5" fill="none" opacity=".7"/>',
  },
  facebook:{
    bg:'#1877F2',
    svg:'<path d="M14.5 8.4h1.9V5.7h-2.2c-2 0-3.4 1.4-3.4 3.5v1.7H8.7v2.8h2.1V19h2.9v-5.3h2.1l.4-2.8h-2.5V9.5c0-.7.3-1.1 1-1.1z" fill="#fff"/>',
  },
};
function socialLogo(key, size){
  size = size || 32;
  const b = SOCIAL_BRAND[key];
  if(!b) return icBadge('link',{size});
  return `<span style="display:inline-flex;align-items:center;justify-content:center;width:${size}px;height:${size}px;border-radius:${Math.round(size*0.28)}px;background:${b.bg};flex-shrink:0;overflow:hidden;"><svg width="${Math.round(size*0.62)}" height="${Math.round(size*0.62)}" viewBox="0 0 24 24">${b.svg}</svg></span>`;
}

/* Hydrate les icônes déclarées dans du HTML statique via
   <span data-icon="nom" data-size="18"></span> (les zones déjà rendues
   par JS utilisent directement ic() dans leurs template strings). */
function hydrateIcons(root){
  (root||document).querySelectorAll('[data-icon]').forEach(el=>{
    const name = el.dataset.icon, size = Number(el.dataset.size)||18, color = el.dataset.color||'currentColor';
    // Ne jamais remplacer un bouton/lien portant data-icon : le remplacement
    // détruisait son onclick (croix du panier, retour checkout, menu mobile...).
    // On injecte l'icône dans l'élément en conservant son comportement.
    if(el.tagName === 'BUTTON' || el.tagName === 'A'){
      const span = document.createElement('span');
      span.innerHTML = ic(name, size, {stroke:color});
      span.style.display='inline-flex';
      span.style.alignItems='center';
      span.setAttribute('aria-hidden','true');
      el.removeAttribute('data-icon');
      el.removeAttribute('data-size');
      el.removeAttribute('data-color');
      el.appendChild(span);
      return;
    }
    const span = document.createElement('span');
    span.style.cssText = el.getAttribute('style')||'';
    span.className = el.className||'';
    span.innerHTML = ic(name, size, {stroke:color});
    span.style.display='inline-flex';
    span.style.alignItems='center';
    el.replaceWith(span);
  });
}
