/* ============================================================
   CENTRE DE CONTRÔLE (administration) — IMG-02
   Données réelles uniquement : tr_admin_controle_stats (une requête agrégée par période),
   tr_admin_presence (présence mesurée par battement), tr_admin_controle_reglages_lire / _reglages / _restaurer.
   Une donnée non mesurée est affichée « non disponible », jamais estimée.
   Sous-rubriques : Tableau de bord · Personnalisation (préréglages, couleurs, CSS gardé et versionné) ·
   Modification (registre des zones modifiables ; modules sensibles verrouillés).
   ============================================================ */
const trCc = {onglet: 'tableau', periode: '30j', du: '', au: '', donnees: null, presence: [], reglages: null, charge: 0, calculeLe: null};
const TR_CC_PERIODES = [['aujourdhui', 'Aujourd’hui'], ['hier', 'Hier'], ['7j', '7 jours'], ['30j', '30 jours'], ['mois', 'Ce mois'], ['annee', 'Cette année'], ['perso', 'Personnalisée']];
const TR_CC_BLOCS = [
  ['indicateurs', 'Indicateurs clés'], ['commandes', 'Commandes par jour'], ['abonnements', 'Abonnements'],
  ['paiements', 'Paiements'], ['restaurants', 'Restaurants les plus actifs'], ['presence', 'Présence des gestionnaires'],
  ['themes', 'Thèmes'], ['systeme', 'Système'], ['frequentation', 'Fréquentation']
];
// Modules jamais modifiables depuis le Centre de contrôle (logique métier et sécurité).
const TR_CC_VERROUILLES = ['Paiements et PayTech', 'Abonnements et facturation', 'Commandes et caisse', 'Connexion, comptes et droits', 'Sécurité des données (RLS)', 'Domaines et DNS'];
const TR_CC_PRESETS = {
  verre: {nom: 'Verre sombre', mode: 'sombre', accent: '#f39c32', fond: '#0f1420'},
  nuit: {nom: 'Nuit bleue', mode: 'sombre', accent: '#5aa9ff', fond: '#0b1226'},
  clair: {nom: 'Clair', mode: 'clair', accent: '#c46a17', fond: '#f3f1ec'},
  contraste: {nom: 'Contraste élevé', mode: 'sombre', accent: '#ffd400', fond: '#000000'}
};
const TR_CC_STATUTS = {new: 'Nouvelles', pending: 'En attente', accepted: 'Acceptées', preparing: 'En préparation', ready: 'Prêtes', delivering: 'En livraison', delivered: 'Livrées', completed: 'Terminées', cancelled: 'Annulées', rejected: 'Refusées', inconnu: 'Sans statut'};
const trCcE = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
const trCcN = n => (Number(n) || 0).toLocaleString('fr-FR').replace(/[  ]/g, ' ');
const trCcF = n => trCcN(n) + ' FCFA';
async function trCcRpc(nom, args) {
  const {data, error} = await supabaseClient.rpc(nom, args || {});
  if (error) throw new Error(/Could not find the function|does not exist/i.test(error.message || '') ? 'Fonction serveur absente : la migration du Centre de contrôle n’est pas installée.' : (error.message || 'Erreur serveur.'));
  return data;
}
function trCcReglage(cle, defaut) { const s = (trCc.reglages && trCc.reglages.control_center_settings) || {}; return s[cle] === undefined ? defaut : s[cle]; }
function trCcAnime() { let reduit = false; try { reduit = matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) {} return !reduit && trCcReglage('animations', true) !== false; }

function trCcBornes() {
  const j = d => { const x = new Date(d); x.setHours(0, 0, 0, 0); return x; }, auj = j(new Date()), now = new Date();
  switch (trCc.periode) {
    case 'aujourdhui': return [auj, now];
    case 'hier': { const d = new Date(auj); d.setDate(d.getDate() - 1); return [d, auj]; }
    case '7j': { const d = new Date(auj); d.setDate(d.getDate() - 6); return [d, now]; }
    case 'mois': return [new Date(auj.getFullYear(), auj.getMonth(), 1), now];
    case 'annee': return [new Date(auj.getFullYear(), 0, 1), now];
    case 'perso': {
      const du = trCc.du ? j(trCc.du) : null, au = trCc.au ? j(trCc.au) : null;
      if (du && au && au >= du) { const f = new Date(au); f.setDate(f.getDate() + 1); return [du, f > now ? now : f]; }
      return null;
    }
    default: { const d = new Date(auj); d.setDate(d.getDate() - 29); return [d, now]; }
  }
}

function trCcStyles() {
  if (document.getElementById('trCcStyles')) return;
  const s = document.createElement('style'); s.id = 'trCcStyles';
  s.textContent = `
  .trcc{--cc-fond:#0f1420;--cc-acc:#f39c32;--cc-txt:#eef1f7;--cc-doux:#a9b1c3;--cc-verre:rgba(255,255,255,.06);--cc-bord:rgba(255,255,255,.12);
    background:radial-gradient(1200px 500px at 10% -10%,color-mix(in srgb,var(--cc-acc) 22%,transparent),transparent 60%),radial-gradient(900px 500px at 100% 0,rgba(90,169,255,.16),transparent 60%),var(--cc-fond);
    color:var(--cc-txt);border-radius:20px;padding:18px;font-variant-numeric:tabular-nums}
  .trcc.clair{--cc-txt:#1d2230;--cc-doux:#5d6577;--cc-verre:rgba(255,255,255,.72);--cc-bord:rgba(20,30,50,.1)}
  .trcc *{box-sizing:border-box}
  .trcc-barre{display:flex;flex-wrap:wrap;gap:8px;align-items:center;justify-content:space-between;margin-bottom:14px}
  .trcc-onglets,.trcc-periodes{display:flex;flex-wrap:wrap;gap:6px}
  .trcc-p{border:1px solid var(--cc-bord);background:var(--cc-verre);color:var(--cc-txt);border-radius:999px;padding:7px 13px;font:inherit;font-size:13px;font-weight:600;cursor:pointer;backdrop-filter:blur(10px)}
  .trcc-p[aria-pressed=true]{background:var(--cc-acc);border-color:var(--cc-acc);color:#14110c}
  .trcc-p:focus-visible{outline:2px solid var(--cc-acc);outline-offset:2px}
  .trcc-meta{font-size:12px;color:var(--cc-doux);display:flex;gap:10px;align-items:center;flex-wrap:wrap}
  .trcc-grille{display:grid;grid-template-columns:repeat(12,1fr);gap:14px}
  .trcc-carte{grid-column:span 12;background:var(--cc-verre);border:1px solid var(--cc-bord);border-radius:18px;padding:16px;backdrop-filter:blur(14px);-webkit-backdrop-filter:blur(14px);box-shadow:0 10px 30px rgba(0,0,0,.18);min-width:0}
  .trcc-carte h3{margin:0 0 10px;font-size:14px;letter-spacing:.02em;color:var(--cc-doux);font-weight:700;display:flex;justify-content:space-between;gap:8px}
  .trcc-kpis{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:10px}
  .trcc-kpi{padding:12px;border-radius:14px;background:rgba(255,255,255,.04);border:1px solid var(--cc-bord)}
  .trcc-kpi b{display:block;font-size:24px;line-height:1.15;margin:2px 0}.trcc-kpi span{font-size:12px;color:var(--cc-doux)}
  .trcc-evo{font-size:12px;font-weight:700}.trcc-evo.hausse{color:#3fd48a}.trcc-evo.baisse{color:#ff7b72}
  .trcc-nd{color:var(--cc-doux);font-style:italic;font-size:13px}
  .trcc-legende{display:flex;flex-wrap:wrap;gap:10px;font-size:12px;color:var(--cc-doux);margin-top:8px}.trcc-legende i{display:inline-block;width:10px;height:10px;border-radius:3px;margin-right:5px;vertical-align:-1px}
  .trcc-liste{list-style:none;margin:0;padding:0;display:grid;gap:8px}.trcc-liste li{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:4px 10px;font-size:13px}
  .trcc-jauge{grid-column:1/-1;height:7px;border-radius:9px;background:rgba(255,255,255,.08);overflow:hidden}.trcc-jauge>i{display:block;height:100%;background:var(--cc-acc);border-radius:9px;transform-origin:left}
  .trcc-anime .trcc-jauge>i{animation:trccJauge .9s cubic-bezier(.2,.8,.2,1) both}
  .trcc-anime .trcc-barre-svg{animation:trccBarre .8s cubic-bezier(.2,.8,.2,1) both;transform-origin:bottom;transform-box:fill-box}
  .trcc-anime .trcc-arc{animation:trccArc 1s cubic-bezier(.2,.8,.2,1) both}
  @keyframes trccJauge{from{transform:scaleX(0)}}@keyframes trccBarre{from{transform:scaleY(0)}}@keyframes trccArc{from{stroke-dasharray:0 999}}
  .trcc-pastille{display:inline-flex;align-items:center;gap:6px;font-size:12px;font-weight:700;padding:3px 9px;border-radius:999px;background:rgba(255,255,255,.08)}
  .trcc-pastille.ok{color:#3fd48a}.trcc-pastille.ko{color:#ff7b72}.trcc-pastille.att{color:#ffc857}
  .trcc-form{display:grid;gap:12px}.trcc-form label{display:grid;gap:5px;font-size:13px;color:var(--cc-doux)}
  .trcc-form input,.trcc-form select,.trcc-form textarea{font:inherit;color:var(--cc-txt);background:rgba(0,0,0,.25);border:1px solid var(--cc-bord);border-radius:10px;padding:9px 10px}
  .trcc.clair .trcc-form input,.trcc.clair .trcc-form select,.trcc.clair .trcc-form textarea{background:#fff}
  .trcc-form textarea{min-height:180px;font-family:ui-monospace,Menlo,monospace;font-size:12.5px}
  .trcc-btn{border:0;border-radius:10px;padding:9px 14px;font:inherit;font-weight:700;cursor:pointer;background:var(--cc-acc);color:#14110c}.trcc-btn.sec{background:transparent;color:var(--cc-txt);border:1px solid var(--cc-bord)}
  .trcc-zone{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:10px 12px;border-radius:12px;border:1px solid var(--cc-bord);background:rgba(255,255,255,.03);margin-bottom:8px;font-size:13px}
  @media (min-width:900px){.trcc-c4{grid-column:span 4}.trcc-c6{grid-column:span 6}.trcc-c8{grid-column:span 8}}
  @media (max-width:640px){.trcc{padding:12px;border-radius:14px}.trcc-kpi b{font-size:20px}}`;
  document.head.appendChild(s);
}

async function trCcCharger(token) {
  trCcStyles();
  const el = document.getElementById('trAdminContent'); if (!el) return;
  const n = ++trCc.charge;
  if (!trCc.reglages) { try { trCc.reglages = await trCcRpc('tr_admin_controle_reglages_lire'); } catch (e) { trCc.reglages = {control_center_settings: {}, css_personnalise: '', versions: []}; } }
  if (trCc.onglet === 'tableau') {
    const b = trCcBornes();
    if (b) {
      el.innerHTML = trCcCadre('<div class="tr-admin-loading"><span class="tr-admin-spinner"></span><p>Calcul des indicateurs réels…</p></div>');
      try {
        const [d, p] = await Promise.all([trCcRpc('tr_admin_controle_stats', {p_debut: b[0].toISOString(), p_fin: b[1].toISOString()}), trCcRpc('tr_admin_presence', {p_restaurant: null}).catch(() => [])]);
        trCc.donnees = d; trCc.presence = p || []; trCc.calculeLe = new Date();
      } catch (e) { if (n === trCc.charge) el.innerHTML = trCcCadre(`<div class="trcc-carte"><p>${trCcE(e.message)}</p><button class="trcc-btn" onclick="trCcCharger()">Réessayer</button></div>`); return; }
    }
  }
  if (n !== trCc.charge || (token && typeof trAdminLoadToken !== 'undefined' && token !== trAdminLoadToken)) return;
  el.innerHTML = trCcCadre(trCc.onglet === 'tableau' ? trCcTableau() : trCc.onglet === 'perso' ? trCcPersonnalisation() : trCcModification());
}
function trCcCadre(corps) {
  const st = trCcReglage('theme', {}) || {}, clair = st.mode === 'clair';
  const style = `--cc-acc:${/^#[0-9a-f]{6}$/i.test(st.accent || '') ? st.accent : '#f39c32'};--cc-fond:${/^#[0-9a-f]{6}$/i.test(st.fond || '') ? st.fond : (clair ? '#f3f1ec' : '#0f1420')}`;
  const css = (trCc.reglages && trCc.reglages.css_personnalise) || '';
  const onglet = (id, lib) => `<button type="button" class="trcc-p" aria-pressed="${trCc.onglet === id}" onclick="trCc.onglet='${id}';trCcCharger()">${lib}</button>`;
  const periodes = trCc.onglet !== 'tableau' ? '' : `<div class="trcc-periodes" role="group" aria-label="Période">${TR_CC_PERIODES.map(([id, lib]) => `<button type="button" class="trcc-p" aria-pressed="${trCc.periode === id}" onclick="trCc.periode='${id}';${id === 'perso' ? 'trCcCharger()' : 'trCcCharger()'}">${lib}</button>`).join('')}</div>
    ${trCc.periode === 'perso' ? `<div class="trcc-meta"><label>Du <input type="date" value="${trCcE(trCc.du)}" onchange="trCc.du=this.value;trCcCharger()"></label><label>au <input type="date" value="${trCcE(trCc.au)}" onchange="trCc.au=this.value;trCcCharger()"></label>${trCcBornes() ? '' : '<span>Choisissez deux dates valides (400 jours au plus).</span>'}</div>` : ''}`;
  return `${css ? `<style id="trCcCss">${css.replace(/<\/?style/gi, '')}</style>` : ''}<div class="trcc ${clair ? 'clair' : ''} ${trCcAnime() ? 'trcc-anime' : ''}" style="${style}">
    <div class="trcc-barre"><div class="trcc-onglets">${onglet('tableau', 'Tableau de bord')}${onglet('perso', 'Personnalisation')}${onglet('modif', 'Modification')}</div>
      <div class="trcc-meta">${trCc.onglet === 'tableau' && trCc.calculeLe ? `<span>Actualisé à ${trCc.calculeLe.toLocaleTimeString('fr-FR', {hour: '2-digit', minute: '2-digit', second: '2-digit'})}</span><button type="button" class="trcc-p" onclick="trCcCharger()">Actualiser</button>` : ''}
        <label class="trcc-p" style="display:inline-flex;gap:6px;align-items:center"><input type="checkbox" ${trCcReglage('animations', true) !== false ? 'checked' : ''} onchange="trCcBasculerAnimations(this.checked)"> Animations</label></div></div>
    ${periodes ? `<div class="trcc-barre">${periodes}</div>` : ''}${corps}</div>`;
}
async function trCcBasculerAnimations(v) {
  const s = Object.assign({}, (trCc.reglages || {}).control_center_settings || {}, {animations: !!v});
  try { trCc.reglages = await trCcRpc('tr_admin_controle_reglages', {p_reglages: s, p_css: (trCc.reglages || {}).css_personnalise || '', p_motif: v ? 'animations activées' : 'animations désactivées'}); } catch (e) { if (typeof toast === 'function') toast(e.message); }
  trCcCharger();
}

/* ---------- graphiques SVG (sans bibliothèque) ---------- */
function trCcEvo(act, prec) {
  if (!prec) return act ? '<span class="trcc-evo hausse">nouveau sur la période</span>' : '<span class="trcc-evo">—</span>';
  const p = Math.round((act - prec) / prec * 100);
  return `<span class="trcc-evo ${p > 0 ? 'hausse' : p < 0 ? 'baisse' : ''}">${p > 0 ? '▲ +' : p < 0 ? '▼ ' : ''}${p} % vs période précédente</span>`;
}
function trCcBarres(serie) {
  if (!serie || !serie.length) return '<p class="trcc-nd">Série quotidienne disponible pour les périodes de 92 jours au plus.</p>';
  const W = 640, H = 180, m = Math.max(1, ...serie.map(x => x.nombre)), bw = W / serie.length, total = serie.reduce((a, x) => a + x.nombre, 0);
  const pas = Math.ceil(serie.length / 8);
  return `<svg viewBox="0 0 ${W} ${H + 22}" role="img" aria-label="Commandes par jour : ${total} au total" style="width:100%;height:auto;display:block">
    ${[0.25, 0.5, 0.75, 1].map(f => `<line x1="0" x2="${W}" y1="${H - f * H}" y2="${H - f * H}" stroke="currentColor" opacity=".08"/>`).join('')}
    ${serie.map((x, i) => { const h = Math.max(x.nombre ? 3 : 0, x.nombre / m * (H - 10)); return `<rect class="trcc-barre-svg" x="${i * bw + bw * .18}" y="${H - h}" width="${bw * .64}" height="${h}" rx="${Math.min(4, bw * .3)}" fill="var(--cc-acc)" style="animation-delay:${Math.min(i * 18, 600)}ms"><title>${trCcE(new Date(x.jour).toLocaleDateString('fr-FR', {day: '2-digit', month: 'short'}))} : ${x.nombre} commande(s)</title></rect>`; }).join('')}
    ${serie.map((x, i) => i % pas ? '' : `<text x="${i * bw + bw / 2}" y="${H + 16}" text-anchor="middle" font-size="10" fill="currentColor" opacity=".55">${trCcE(new Date(x.jour).toLocaleDateString('fr-FR', {day: '2-digit', month: '2-digit'}))}</text>`).join('')}
  </svg>`;
}
function trCcDonut(parts, centre, sous) {
  const total = parts.reduce((a, p) => a + p[1], 0), R = 54, C = 2 * Math.PI * R; let dep = 0;
  const arcs = total ? parts.filter(p => p[1]).map(p => { const l = p[1] / total * C, a = `<circle class="trcc-arc" cx="70" cy="70" r="${R}" fill="none" stroke="${p[2]}" stroke-width="16" stroke-dasharray="${l} ${C - l}" stroke-dashoffset="${-dep}" transform="rotate(-90 70 70)"><title>${trCcE(p[0])} : ${trCcN(p[1])}</title></circle>`; dep += l; return a; }).join('') : '';
  return `<div style="display:flex;gap:16px;align-items:center;flex-wrap:wrap"><svg viewBox="0 0 140 140" width="150" height="150" role="img" aria-label="${trCcE(sous)} : ${trCcE(centre)}">
    <circle cx="70" cy="70" r="${R}" fill="none" stroke="currentColor" opacity=".08" stroke-width="16"/>${arcs}
    <text x="70" y="68" text-anchor="middle" font-size="22" font-weight="800" fill="currentColor">${trCcE(centre)}</text><text x="70" y="86" text-anchor="middle" font-size="10" fill="currentColor" opacity=".6">${trCcE(sous)}</text></svg>
    <div class="trcc-legende" style="display:grid;gap:6px">${parts.map(p => `<span><i style="background:${p[2]}"></i>${trCcE(p[0])} : <b>${trCcN(p[1])}</b>${total ? ` (${Math.round(p[1] / total * 100)} %)` : ''}</span>`).join('')}</div></div>`;
}
function trCcJauges(lignes, fmt) {
  const m = Math.max(1, ...lignes.map(l => l[1]));
  return `<ul class="trcc-liste">${lignes.map((l, i) => `<li><span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${trCcE(l[0])}</span><b>${fmt ? fmt(l[1]) : trCcN(l[1])}</b><span class="trcc-jauge"><i style="width:${Math.max(2, l[1] / m * 100)}%;animation-delay:${i * 60}ms"></i></span></li>`).join('')}</ul>`;
}

/* ---------- tableau de bord ---------- */
function trCcTableau() {
  const d = trCc.donnees; if (!d) return '<div class="trcc-carte"><p class="trcc-nd">Choisissez une période.</p></div>';
  const R = d.restaurants || {}, C = d.commandes || {}, A = d.abonnements || {}, P = d.paiements || {}, Pr = d.presence || {}, T = d.themes || {}, S = d.systeme || {};
  const ordre = (trCcReglage('blocs', {}).ordre || []).filter(id => TR_CC_BLOCS.some(b => b[0] === id));
  const tous = ordre.concat(TR_CC_BLOCS.map(b => b[0]).filter(id => !ordre.includes(id)));
  const masques = trCcReglage('blocs', {}).masques || [];
  const enLigne = (trCc.presence || []).filter(x => x.statut === 'en_ligne');
  const blocs = {
    indicateurs: `<section class="trcc-carte"><h3>Indicateurs clés</h3><div class="trcc-kpis">
      <div class="trcc-kpi"><span>Restaurants</span><b>${trCcN(R.total)}</b><span>${trCcN(R.nouveaux)} nouveau(x) · ${trCcN(R.actifs)} actif(s)</span></div>
      <div class="trcc-kpi"><span>Commandes</span><b>${trCcN(C.total)}</b>${trCcEvo(C.total, C.total_precedente)}</div>
      <div class="trcc-kpi"><span>Montant des commandes</span><b>${trCcF(C.montant_fcfa)}</b><span>hors commandes annulées</span></div>
      <div class="trcc-kpi"><span>Encaissé (abonnements)</span><b>${trCcF(P.encaisse_fcfa)}</b>${trCcEvo(Number(P.encaisse_fcfa), Number(P.encaisse_precedente_fcfa))}</div>
      <div class="trcc-kpi"><span>Thèmes vendus</span><b>${trCcF(P.themes_confirmes_fcfa)}</b><span>paiements confirmés</span></div>
      <div class="trcc-kpi"><span>Gestionnaires en ligne</span><b>${trCcN(Pr.en_ligne)}</b><span>signal depuis ${trCcN(Pr.fenetre_minutes)} min</span></div></div></section>`,
    commandes: `<section class="trcc-carte trcc-c8"><h3>Commandes par jour <span>${trCcN(C.total)} au total</span></h3>${trCcBarres(C.serie)}
      <div class="trcc-legende">${Object.entries(C.par_statut || {}).map(([k, v]) => `<span><i style="background:var(--cc-acc)"></i>${trCcE(TR_CC_STATUTS[k] || k)} : <b>${trCcN(v)}</b></span>`).join('') || '<span>Aucune commande sur la période.</span>'}</div></section>`,
    abonnements: `<section class="trcc-carte trcc-c4"><h3>Abonnements</h3>${trCcDonut([['Actifs', A.actifs || 0, '#3fd48a'], ['Essais', A.essais || 0, '#5aa9ff'], ['Expirés', A.expires || 0, '#ff7b72']], trCcN((A.actifs || 0) + (A.essais || 0)), 'actifs + essais')}
      <div class="trcc-legende"><span>Nouveaux payants : <b>${trCcN(A.nouveaux)}</b></span><span>Renouvellements : <b>${trCcN(A.renouvellements)}</b></span></div></section>`,
    paiements: `<section class="trcc-carte trcc-c6"><h3>Paiements d’abonnement <span>${trCcF(P.encaisse_fcfa)}</span></h3>
      ${trCcDonut([['Confirmés', P.confirmes || 0, '#3fd48a'], ['En attente', P.en_attente || 0, '#ffc857'], ['Échoués', P.echoues || 0, '#ff7b72']], trCcN(P.confirmes), 'confirmés')}
      ${Object.keys(P.par_offre_fcfa || {}).length ? `<div style="margin-top:12px">${trCcJauges(Object.entries(P.par_offre_fcfa).map(([k, v]) => [({free: 'Gratuit', starter: 'Starter', pro: 'Premium'})[k] || k, Number(v)]), trCcF)}</div>` : ''}
      <p class="trcc-nd" style="margin:10px 0 0">« En attente » = tentative non confirmée par PayTech : jamais comptée comme encaissée.</p></section>`,
    restaurants: `<section class="trcc-carte trcc-c6"><h3>Restaurants les plus actifs <span>commandes</span></h3>${(C.par_restaurant || []).length ? trCcJauges(C.par_restaurant.map(x => [x.nom || 'Restaurant', x.nombre])) : '<p class="trcc-nd">Aucune commande sur la période.</p>'}
      <div class="trcc-legende"><span>Publiés : <b>${trCcN(R.publies)}</b></span><span>Inactifs : <b>${trCcN(R.inactifs)}</b></span><span>Nouveaux : <b>${trCcN(R.nouveaux)}</b> ${trCcEvo(R.nouveaux, R.nouveaux_precedente)}</span></div></section>`,
    presence: `<section class="trcc-carte trcc-c6"><h3>Présence des gestionnaires <span>${trCcN(Pr.en_ligne)} en ligne · ${trCcN(Pr.recents_24h)} sur 24 h</span></h3>
      ${(trCc.presence || []).length ? `<ul class="trcc-liste">${trCc.presence.slice(0, 10).map(x => `<li><span>${trCcE(x.restaurant || 'Restaurant')}${x.page ? ` · <small>${trCcE(x.page)}</small>` : ''}</span><span class="trcc-pastille ${x.statut === 'en_ligne' ? 'ok' : x.statut === 'activite_recente' ? 'att' : ''}">${x.statut === 'en_ligne' ? '● En ligne' : x.statut === 'activite_recente' ? 'Récemment actif' : 'Hors ligne'}</span></li>`).join('')}</ul>`
        : `<p class="trcc-nd">Aucun signal reçu pour l’instant${Pr.collecte_depuis ? '' : ' : la mesure démarre avec le déploiement du battement de présence'}.</p>`}
      <p class="trcc-nd" style="margin:10px 0 0">Statut mesuré par un signal toutes les 2 min (onglet visible). Temps passé : non disponible (non mesuré).</p></section>`,
    themes: `<section class="trcc-carte trcc-c6"><h3>Thèmes</h3><div class="trcc-kpis">${[['Publiés', T.publies], ['En vente', T.en_vente], ['Payants', T.payants], ['Brouillons', T.brouillons], ['En test', T.en_test], ['Utilisés', T.utilises]].map(([l, v]) => `<div class="trcc-kpi"><span>${l}</span><b>${trCcN(v)}</b></div>`).join('')}</div></section>`,
    systeme: `<section class="trcc-carte trcc-c6"><h3>Système <span>${S.derniere_verification ? 'vérifié le ' + trCcE(new Date(S.derniere_verification).toLocaleString('fr-FR')) : 'aucune vérification'}</span></h3>
      ${(S.services || []).length ? `<ul class="trcc-liste">${S.services.map(x => `<li><span>${trCcE(x.service || x.cle)}</span><span class="trcc-pastille ${/ok|up|operational|healthy/i.test(x.statut || '') ? 'ok' : /down|error|ko|fail/i.test(x.statut || '') ? 'ko' : 'att'}">${trCcE(x.statut || 'inconnu')}${x.latence_ms != null ? ' · ' + trCcN(x.latence_ms) + ' ms' : ''}</span></li>`).join('')}</ul>` : '<p class="trcc-nd">Aucun contrôle enregistré.</p>'}
      <div class="trcc-legende"><span>Incidents ouverts : <b>${trCcN(S.incidents_ouverts)}</b></span><span>Erreurs navigateur sur la période : <b>${trCcN(S.erreurs_client)}</b></span></div></section>`,
    frequentation: `<section class="trcc-carte trcc-c6"><h3>Fréquentation</h3><p class="trcc-nd">Visites mesurées par Vercel Web Analytics (31 jours au plus) : consultez la rubrique « Statistiques et fréquentation ». Temps passé sur le site : non disponible.</p>
      <button type="button" class="trcc-btn sec" onclick="trAdminOpenSection('frequentation')">Ouvrir Statistiques et fréquentation</button></section>`
  };
  return `<div class="trcc-grille">${tous.filter(id => !masques.includes(id)).map(id => blocs[id]).join('')}</div>`;
}

/* ---------- Personnalisation (sans code + CSS gardé) ---------- */
function trCcPersonnalisation() {
  const st = trCcReglage('theme', {}) || {}, r = trCc.reglages || {};
  return `<div class="trcc-grille">
    <section class="trcc-carte trcc-c6"><h3>Préréglages</h3><div style="display:flex;flex-wrap:wrap;gap:8px">${Object.entries(TR_CC_PRESETS).map(([id, p]) => `<button type="button" class="trcc-p" onclick="trCcAppliquerPreset('${id}')" style="border-left:6px solid ${p.accent}">${trCcE(p.nom)}</button>`).join('')}</div>
      <div class="trcc-form" style="margin-top:14px">
        <label>Mode<select id="trCcMode"><option value="sombre" ${st.mode !== 'clair' ? 'selected' : ''}>Sombre</option><option value="clair" ${st.mode === 'clair' ? 'selected' : ''}>Clair</option></select></label>
        <label>Couleur d’accent<input id="trCcAccent" type="color" value="${/^#[0-9a-f]{6}$/i.test(st.accent || '') ? st.accent : '#f39c32'}"></label>
        <label>Couleur de fond<input id="trCcFond" type="color" value="${/^#[0-9a-f]{6}$/i.test(st.fond || '') ? st.fond : '#0f1420'}"></label>
        <label>« En ligne » si un signal date de moins de (minutes)<input id="trCcMinutes" type="number" min="1" max="60" value="${Number(trCcReglage('presence_en_ligne_minutes', 3))}"></label>
        <div style="display:flex;gap:8px;flex-wrap:wrap"><button type="button" class="trcc-btn" onclick="trCcEnregistrer()">Enregistrer</button><button type="button" class="trcc-btn sec" onclick="trCcReinitialiser()">Réinitialiser l’apparence</button></div></div></section>
    <section class="trcc-carte trcc-c6"><h3>CSS personnalisé <span>${trCcN(((r.css_personnalise || '').length))} / 20 000</span></h3><div class="trcc-form">
      <textarea id="trCcCssSaisie" spellcheck="false" placeholder=".trcc-carte { border-radius: 24px; }">${trCcE(r.css_personnalise || '')}</textarea>
      <p class="trcc-nd" style="margin:0">Appliqué uniquement au Centre de contrôle. Refusés par le serveur : @import, url(), expression(), javascript:, @font-face, balises. Chaque enregistrement crée une version restaurable.</p>
      <label>Motif (facultatif)<input id="trCcMotif" maxlength="120" placeholder="ex. cartes plus arrondies"></label>
      <div style="display:flex;gap:8px;flex-wrap:wrap"><button type="button" class="trcc-btn" onclick="trCcEnregistrer(true)">Enregistrer le CSS</button><button type="button" class="trcc-btn sec" onclick="document.getElementById('trCcCssSaisie').value='';trCcEnregistrer(true,'CSS vidé')">Vider le CSS</button></div></div></section>
    <section class="trcc-carte"><h3>Historique <span>${(r.versions || []).length} version(s)</span></h3>${(r.versions || []).length ? `<ul class="trcc-liste">${r.versions.map(v => `<li><span>${trCcE(new Date(v.cree_le).toLocaleString('fr-FR'))} — ${trCcE(v.motif || '')}</span><button type="button" class="trcc-btn sec" onclick="trCcRestaurer(${Number(v.id)})">Restaurer</button></li>`).join('')}</ul>` : '<p class="trcc-nd">Aucune version antérieure.</p>'}</section></div>`;
}
function trCcAppliquerPreset(id) {
  const p = TR_CC_PRESETS[id]; if (!p) return;
  document.getElementById('trCcMode').value = p.mode; document.getElementById('trCcAccent').value = p.accent; document.getElementById('trCcFond').value = p.fond;
  const racine = document.querySelector('.trcc'); if (racine) { racine.style.setProperty('--cc-acc', p.accent); racine.style.setProperty('--cc-fond', p.fond); racine.classList.toggle('clair', p.mode === 'clair'); }
}
async function trCcSauver(reglages, css, motif) {
  try { trCc.reglages = await trCcRpc('tr_admin_controle_reglages', {p_reglages: reglages, p_css: css, p_motif: motif}); if (typeof toast === 'function') toast('Centre de contrôle enregistré.'); return true; }
  catch (e) { if (typeof toast === 'function') toast(e.message); return false; }
}
async function trCcEnregistrer(cssSeul, motifImpose) {
  const r = trCc.reglages || {}, s = Object.assign({}, r.control_center_settings || {});
  const css = cssSeul ? document.getElementById('trCcCssSaisie').value : (r.css_personnalise || '');
  if (!cssSeul) {
    s.theme = {mode: document.getElementById('trCcMode').value, accent: document.getElementById('trCcAccent').value, fond: document.getElementById('trCcFond').value};
    s.presence_en_ligne_minutes = Math.max(1, Math.min(60, Number(document.getElementById('trCcMinutes').value) || 3));
  }
  const motif = motifImpose || (document.getElementById('trCcMotif') || {}).value || (cssSeul ? 'CSS personnalisé' : 'apparence');
  if (await trCcSauver(s, css, motif)) trCcCharger();
}
async function trCcReinitialiser() {
  if (!confirm('Revenir à l’apparence par défaut (préréglage « Verre sombre ») ? Le CSS personnalisé est conservé ; la version actuelle reste restaurable.')) return;
  const s = Object.assign({}, (trCc.reglages || {}).control_center_settings || {}); delete s.theme;
  if (await trCcSauver(s, (trCc.reglages || {}).css_personnalise || '', 'réinitialisation de l’apparence')) trCcCharger();
}
async function trCcRestaurer(id) {
  if (!confirm('Restaurer cette version ? L’état actuel est d’abord sauvegardé dans l’historique.')) return;
  try { trCc.reglages = await trCcRpc('tr_admin_controle_restaurer', {p_version: id}); if (typeof toast === 'function') toast('Version restaurée.'); } catch (e) { if (typeof toast === 'function') toast(e.message); }
  trCcCharger();
}

/* ---------- Modification : registre des zones modifiables ---------- */
function trCcModification() {
  const b = trCcReglage('blocs', {}) || {}, ordre = (b.ordre || []).filter(id => TR_CC_BLOCS.some(x => x[0] === id)), masques = b.masques || [];
  const tous = ordre.concat(TR_CC_BLOCS.map(x => x[0]).filter(id => !ordre.includes(id)));
  const nom = id => (TR_CC_BLOCS.find(x => x[0] === id) || [id, id])[1];
  return `<div class="trcc-grille"><section class="trcc-carte trcc-c8"><h3>Zones modifiables du tableau de bord <span>ordre et visibilité</span></h3>
    ${tous.map((id, i) => `<div class="trcc-zone"><span><b>${i + 1}.</b> ${trCcE(nom(id))}</span><span style="display:flex;gap:6px;flex-wrap:wrap">
      <button type="button" class="trcc-p" ${i ? '' : 'disabled'} onclick="trCcDeplacer('${id}',-1)" aria-label="Monter">↑</button><button type="button" class="trcc-p" ${i < tous.length - 1 ? '' : 'disabled'} onclick="trCcDeplacer('${id}',1)" aria-label="Descendre">↓</button>
      <label class="trcc-p" style="display:inline-flex;gap:6px;align-items:center"><input type="checkbox" ${masques.includes(id) ? '' : 'checked'} onchange="trCcMasquer('${id}',!this.checked)"> Affiché</label></span></div>`).join('')}
    <p class="trcc-nd">Ces réglages ne changent que la présentation. Aucune donnée n’est modifiée.</p></section>
    <section class="trcc-carte trcc-c4"><h3>Modules verrouillés</h3><ul class="trcc-liste">${TR_CC_VERROUILLES.map(m => `<li><span>🔒 ${trCcE(m)}</span><span class="trcc-pastille">non modifiable</span></li>`).join('')}</ul>
      <p class="trcc-nd" style="margin-top:10px">La logique métier et la sécurité ne se modifient jamais depuis l’interface : elles passent par une migration testée.</p></section></div>`;
}
async function trCcBlocs(maj) {
  const s = Object.assign({}, (trCc.reglages || {}).control_center_settings || {}), b = Object.assign({ordre: [], masques: []}, s.blocs || {});
  b.ordre = (b.ordre || []).filter(id => TR_CC_BLOCS.some(x => x[0] === id)); TR_CC_BLOCS.forEach(x => { if (!b.ordre.includes(x[0])) b.ordre.push(x[0]); });
  maj(b); s.blocs = b;
  if (await trCcSauver(s, (trCc.reglages || {}).css_personnalise || '', 'zones du tableau de bord')) trCcCharger();
}
function trCcDeplacer(id, sens) { trCcBlocs(b => { const i = b.ordre.indexOf(id), j = i + sens; if (i < 0 || j < 0 || j >= b.ordre.length) return; [b.ordre[i], b.ordre[j]] = [b.ordre[j], b.ordre[i]]; }); }
function trCcMasquer(id, masquer) { trCcBlocs(b => { b.masques = (b.masques || []).filter(x => x !== id); if (masquer) b.masques.push(id); }); }

/* ---------- IMG-03 : raccourcis en haut à droite de la fiche restaurant (les cartes en lecture seule restent inchangées) ---------- */
async function trFicheRaccourcis(r) {
  const el = document.getElementById('trAdminContent'); if (!el || !r || !/^[0-9a-f-]{36}$/i.test(String(r.id || ''))) return;
  const haut = el.firstElementChild; if (!haut) return;
  haut.style.cssText = 'margin-bottom:12px;display:flex;flex-wrap:wrap;gap:8px;align-items:center;justify-content:space-between';
  const zone = document.createElement('div'); zone.id = 'trFicheRacc'; zone.style.cssText = 'display:flex;flex-wrap:wrap;gap:6px;justify-content:flex-end';
  zone.innerHTML = '<span class="tr-admin-muted" style="font-size:12px">Chargement des raccourcis…</span>'; haut.appendChild(zone);
  const [th, secs, tab] = await Promise.all([
    trCcRpc('tr_admin_theme_restaurant_detail', {p_restaurant: r.id}).catch(() => null),
    trCcRpc('tr_admin_sections_lister', {p_section: null}).catch(() => null),
    trCcRpc('tr_admin_theme_tableau').catch(() => null)]);
  if (!document.body.contains(zone)) return;
  const slug = (th && th.slug) || r.slug || '';
  const aff = th && th.affectation, nomTheme = aff ? (aff.nom || aff.theme_nom || 'Thème personnalisé') : 'Apparence classique';
  const nbSec = Array.isArray(secs) ? secs.filter(s => !s.est_modele && s.statut === 'publiee' && (s.portee === 'globale' || (s.restaurants || []).includes(r.id))).length : null;
  const rg = (tab && tab.reglages) || {}, cles = Array.isArray(rg.personnalisation_cles) ? rg.personnalisation_cles.length : null;
  const pub = r.is_published === true ? ['En ligne', '#11643a'] : r.is_published === false ? ['Non publié', '#9b2318'] : ['État de publication inconnu', ''];
  const b = (lib, action, titre) => `<button type="button" class="tr-admin-btn tr-admin-btn-light" style="padding:7px 11px;font-size:12.5px" title="${trCcE(titre || lib)}" onclick="${action}">${lib}</button>`;
  zone.innerHTML = [
    slug ? `<a class="tr-admin-btn tr-admin-btn-light" style="padding:7px 11px;font-size:12.5px" href="/?resto=${encodeURIComponent(slug)}" target="_blank" rel="noopener">Site public ↗</a>` : '',
    b(`Thème : ${trCcE(nomTheme)}`, "trAdminOpenSection('theme-lab')", 'Thème actif sur le site'),
    b(`Sections : ${nbSec == null ? '—' : nbSec}`, "trAdminOpenSection('sections')", 'Sections publiées visibles sur ce site'),
    b(`Modifications autorisées : ${cles == null ? '—' : rg.personnalisation_active === false ? 'fermées' : cles}`, "trAdminOpenSection('theme-lab')", 'Réglages de personnalisation ouverts aux gestionnaires'),
    `<span class="tr-admin-btn tr-admin-btn-light" style="padding:7px 11px;font-size:12.5px;cursor:default;${pub[1] ? `color:${pub[1]}` : ''}">${pub[0]}</span>`].join('');
}

/* ---------- Présence des restaurants : point dans la liste, ligne dans la fiche (données réelles, 90 s) ----------
   Source : tr_admin_presence_restaurants (battements du tableau de bord gestionnaire, toutes les 30 s).
   Les durées sont calculées avec l'heure du serveur. Aucun signal reçu = « Aucune présence enregistrée ». */
const trPres = {minuteur: 0, ids: [], mode: null};
function trPresDuree(sec) {
  const s = Math.max(0, Math.floor(sec)), p = (n, u) => `${n} ${u}${n > 1 && !u.endsWith('s') ? 's' : ''}`;
  if (s < 60) return 'moins d’une minute';
  if (s < 3600) return p(Math.floor(s / 60), 'minute');
  if (s < 86400) return p(Math.floor(s / 3600), 'heure');
  if (s < 86400 * 30) return p(Math.floor(s / 86400), 'jour');
  if (s < 86400 * 365) return `${Math.floor(s / (86400 * 30))} mois`;
  return p(Math.floor(s / (86400 * 365)), 'an');
}
function trPresStyles() {
  if (document.getElementById('trPresStyles')) return;
  const s = document.createElement('style'); s.id = 'trPresStyles';
  s.textContent = `.tr-pres-point{display:inline-block;width:9px;height:9px;border-radius:50%;background:#b8bec9;margin-right:8px;vertical-align:1px;flex:none}
  .tr-pres-point.en-ligne{background:#16a34a;box-shadow:0 0 0 3px rgba(22,163,74,.18)}
  .tr-pres-fiche{display:inline-flex;align-items:center;gap:2px;font-size:13px;font-weight:600;color:#5b6475;background:#f4f6f9;border:1px solid #e3e7ee;border-radius:999px;padding:6px 12px;white-space:nowrap}
  .tr-pres-fiche.en-ligne{color:#15803d;background:#ecfdf3;border-color:#c7efd6}`;
  document.head.appendChild(s);
}
async function trPresLire(ids) {
  const l = await trCcRpc('tr_admin_presence_restaurants', {p_restaurants: ids});
  const fin = l.length ? l[l.length - 1] : {}, maintenant = fin && fin.maintenant ? new Date(fin.maintenant) : new Date(), carte = {};
  l.forEach(x => { if (x.restaurant_id) carte[x.restaurant_id] = x; });
  return {carte, maintenant};
}
function trPresProgrammer(mode, ids, fn) {
  clearInterval(trPres.minuteur); trPres.mode = mode; trPres.ids = ids;
  const tour = () => {
    const visible = mode === 'liste' ? document.querySelector('#trAdminContent .tr-pres-point') : document.getElementById('trPresFiche');
    if (!visible || trPres.mode !== mode) { clearInterval(trPres.minuteur); return; }
    if (!document.hidden) void fn();
  };
  trPres.minuteur = setInterval(tour, 30000);
}
async function trPresenceListe(rows) {
  trPresStyles();
  const ids = (rows || []).map(r => String(r.id || '')).filter(id => /^[0-9a-f-]{36}$/i.test(id)); if (!ids.length) return;
  const lignes = {};
  document.querySelectorAll('#trAdminContent tbody tr').forEach(tr => { const b = tr.querySelector('button[onclick*="trAdminOpenDetail"]'), m = b && /trAdminOpenDetail\('([0-9a-f-]{36})'\)/i.exec(b.getAttribute('onclick')); if (m) lignes[m[1]] = tr; });
  ids.forEach(id => { const td = lignes[id] && lignes[id].querySelector('td'); if (!td || td.querySelector('.tr-pres-point')) return; const p = document.createElement('span'); p.className = 'tr-pres-point'; p.dataset.presence = id; p.title = 'Hors ligne'; p.setAttribute('role', 'img'); p.setAttribute('aria-label', 'Hors ligne'); td.prepend(p); });
  const maj = async () => {
    let r; try { r = await trPresLire(ids); } catch (e) { return; }
    document.querySelectorAll('#trAdminContent .tr-pres-point').forEach(p => {
      const x = r.carte[p.dataset.presence], on = !!(x && x.en_ligne);
      const t = on ? 'En ligne' : x && x.derniere_presence ? `Hors ligne · déconnecté depuis ${trPresDuree((r.maintenant - new Date(x.derniere_presence)) / 1000)}` : 'Hors ligne · aucune présence enregistrée';
      p.classList.toggle('en-ligne', on); p.title = t; p.setAttribute('aria-label', t);
      // Filtre « Déconnexion récente » : la durée réelle est affichée sous le nom.
      if (typeof trAdminState !== 'undefined' && trAdminState.presence === 'recente' && p.parentElement) {
        let d = p.parentElement.querySelector('.tr-pres-duree');
        if (!d) { d = document.createElement('span'); d.className = 'tr-pres-duree tr-admin-table-sub'; d.style.color = '#b45309'; p.parentElement.appendChild(d); }
        d.textContent = on ? 'Reconnecté' : x && x.derniere_presence ? `Déconnecté depuis ${trPresDuree((r.maintenant - new Date(x.derniere_presence)) / 1000)}` : '';
      }
    });
  };
  await maj(); trPresProgrammer('liste', ids, maj);
}
async function trPresenceFiche(r) {
  trPresStyles();
  const id = String((r && r.id) || ''); if (!/^[0-9a-f-]{36}$/i.test(id)) return;
  const tete = document.querySelector('#trAdminContent .tr-admin-panel .tr-admin-panel-head'); if (!tete) return;
  tete.style.cssText = 'display:flex;justify-content:space-between;align-items:flex-start;gap:12px;flex-wrap:wrap';
  const z = document.createElement('span'); z.id = 'trPresFiche'; z.className = 'tr-pres-fiche'; z.setAttribute('aria-live', 'polite');
  z.innerHTML = '<span class="tr-pres-point"></span>Présence…'; tete.appendChild(z);
  const maj = async () => {
    let p; try { p = await trPresLire([id]); } catch (e) { z.innerHTML = '<span class="tr-pres-point"></span>Présence indisponible'; return; }
    const x = p.carte[id], on = !!(x && x.en_ligne);
    z.classList.toggle('en-ligne', on);
    z.innerHTML = `<span class="tr-pres-point${on ? ' en-ligne' : ''}"></span>${on ? 'Actuellement en ligne' : x && x.derniere_presence ? `Déconnecté depuis ${trPresDuree((p.maintenant - new Date(x.derniere_presence)) / 1000)}` : 'Aucune présence enregistrée'}`;
    z.title = x && x.derniere_presence ? 'Dernier signal : ' + new Date(x.derniere_presence).toLocaleString('fr-FR') : 'Aucun signal reçu de l’espace gestionnaire';
  };
  await maj(); trPresProgrammer('fiche', [id], maj);
}
