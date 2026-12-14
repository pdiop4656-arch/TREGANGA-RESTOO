/* TerangaResto — 10-navigation-domaines (niveau commun). Extrait de index.html (a816971), ordre d'origine conservé. */

/* ---------------- DASHBOARD NAV ---------------- */
const NAV_ITEMS = [
  ['overview','dashboard',"Vue d'ensemble"],
  ['orders','receipt','Commandes'],
  ['products','utensils','Produits'],
  ['inventory','layers','Inventaire'],
  ['pos','calculator','Caisse'],
  ['analytics','chart','Analyses'],
  ['accounting','wallet','Comptabilité'],
  ['categories','grid','Catégories'],
  ['variants','sliders','Variantes'],
  ['payments','card','Paiements'],
  ['customers','users','Clients'],
  ['qrcode','qrcode','QR Code'],
  ['staff','userGroup','Personnel'],
  ['themes','palette','Thèmes et personnalisation'], // visible seulement si l'administration active le module (vérifié par le serveur)
  ['settings','settings','Paramètres'],
];

function renderDashNav(){
  document.getElementById('dashNav').innerHTML = NAV_ITEMS.filter(([key])=>canSeeSection(key)).map(([key,icon,label])=>
    `<button class="nav-item ${key===state.dashSection?'active':''}" data-key="${key}" onclick="setDashSection('${key}')">
      <span class="nav-icon">${ic(icon,18)}</span><span class="nav-label">${label}</span>
    </button>`).join('');
  hydrateIcons(document.getElementById('dashNav'));
}
function refreshNotifDot(){
  const dot = document.getElementById('notifDot');
  if(!dot) return;
  const count = RESTAURANT.notificationsEnabled ? DEMO_ORDERS.filter(o=>o.status==='new').length : 0;
  if(count>0){ dot.style.display='flex'; dot.textContent = count>9?'9+':count; }
  else { dot.style.display='none'; }
}
function orderItemPrice(it){
  if(!Array.isArray(it) && Number.isFinite(Number(it.price))) return Number(it.price);
  const id = !Array.isArray(it) ? it.productId : null;
  const name = Array.isArray(it) ? it[0] : it.name;
  const p = PRODUCTS.find(x => (id && String(x.id)===String(id)) || String(x.name||'').trim()===String(name||'').trim());
  return p && Number.isFinite(Number(p.price)) ? Number(p.price) : null;
}
function orderItemLine(it){
  const isLegacy = Array.isArray(it);
  const name = isLegacy ? it[0] : it.name;
  const qty = Math.max(1, Number(isLegacy ? it[1] : it.qty) || 1);
  const variant = isLegacy ? null : it.variant;
  const unit = orderItemPrice(it);
  const lineTotal = unit===null ? null : unit * qty;
  return `<div style="display:grid;grid-template-columns:minmax(0,1fr) auto auto;gap:10px;align-items:center;padding:11px 0;border-top:1px solid var(--cream-line);">
    <div style="min-width:0;"><p style="font-size:13.5px;font-weight:600;">${escapeHtml(name)}${variant?` <span style="font-weight:500;color:var(--ink-faint);">(${escapeHtml(variant)})</span>`:''}</p><p style="font-size:11px;color:var(--ink-faint);margin-top:2px;">${qty} × ${unit===null?'—':fmt(unit)}</p></div>
    <span class="font-tabular" style="font-size:12.5px;color:var(--ink-soft);">${qty}</span>
    <span class="font-tabular" style="font-size:13.5px;font-weight:600;">${lineTotal===null?'—':fmt(lineTotal)}</span>
  </div>`;
}
/* Le rendu complet orderItemLine est défini une seule fois plus haut et
   fournit aussi les prix unitaires et totaux dans la confirmation. */
/* Même logique que orderItemLine, mais renvoie juste [nom, quantité] —
   utilisé par les calculs (produits les plus vendus, etc.) qui n'ont
   pas besoin d'affichage, seulement des valeurs. */
function orderItemNameQty(it){
  if(Array.isArray(it)) return [it[0] ?? '', it[1] ?? 1];
  if(it && typeof it==='object') return [it.name ?? '', it.qty ?? 1];
  return [String(it ?? ''), 1];
}