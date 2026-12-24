/* =====================================================================
   Réservations de table — espace de gestion.
   Onglet « Réservations » dans la section Commandes : même lieu de réception, mais une liste, des
   statuts, des alertes et un traitement propres (table tr_reservations). Les commandes ne sont pas touchées.
   ===================================================================== */
let RESERVATIONS = [];
let trResaOnglet = 'commandes', trResaFiltre = 'a_traiter', trResaCanal = null, trResaEtat = 'attente', trResaResto = null;
const TR_RESA_STATUTS = {
  nouvelle: {l: 'Nouvelle réservation', c: '#8b5cf6'}, confirmee: {l: 'Confirmée', c: '#16a34a'}, refusee: {l: 'Refusée', c: '#dc2626'},
  annulee: {l: 'Annulée', c: '#94a3b8'}, honoree: {l: 'Honorée', c: '#0ea5e9'}
};
const TR_RESA_FILTRES = [['a_traiter', 'À traiter'], ['a_venir', 'À venir'], ['aujourdhui', 'Aujourd’hui'], ['toutes', 'Toutes'], ['archives', 'Archivées']];
const trResaE = s => (typeof escapeHtml === 'function' ? escapeHtml(s) : String(s == null ? '' : s).replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c])));
const trResaJour = () => { const d = new Date(); return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10); };
function trResaNouvelles() { return RESERVATIONS.filter(r => r && r.statut === 'nouvelle').length; }
function trResaVueActive() { return trResaOnglet === 'reservations'; }
function trResaDate(d, o) { try { return new Date(String(d) + 'T12:00:00').toLocaleDateString('fr-FR', o); } catch (e) { return String(d || ''); } }
const TR_RESA_ICONE_CAL = s => `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4.5" width="18" height="16" rx="2.5"/><path d="M3 9.5h18M8 3v3M16 3v3"/></svg>`;

async function trResaCharger(restaurantId) {
  if (!restaurantId || typeof supabaseClient === 'undefined') return;
  trResaResto = String(restaurantId);
  try {
    const {data, error} = await supabaseClient.rpc('tr_reservations_liste', {p_restaurant_id: restaurantId, p_limite: 300});
    if (trResaResto !== String(restaurantId)) return;
    if (error) throw error;
    RESERVATIONS = Array.isArray(data) ? data : []; trResaEtat = 'pret';
  } catch (e) { trResaEtat = 'erreur'; }
  trResaAbonner(restaurantId);
  if (typeof refreshNotifDot === 'function') refreshNotifDot();
  trResaRafraichir();
}
function trResaAbonner(id) {
  try {
    if (trResaCanal) { supabaseClient.removeChannel(trResaCanal); trResaCanal = null; }
    trResaCanal = supabaseClient.channel('reservations-restaurant-' + id)
      .on('postgres_changes', {event: 'INSERT', schema: 'public', table: 'tr_reservations', filter: `restaurant_id=eq.${id}`}, p => trResaArrivee(p.new))
      .on('postgres_changes', {event: 'UPDATE', schema: 'public', table: 'tr_reservations', filter: `restaurant_id=eq.${id}`}, p => trResaMaj(p.new, true))
      .subscribe();
  } catch (e) { /* temps réel indisponible : la liste reste rechargée à l'ouverture de l'onglet */ }
}
/* Nouvelle réservation reçue en temps réel : alerte distincte des commandes. */
function trResaArrivee(r) {
  if (!r || !r.id || RESERVATIONS.some(x => x.id === r.id)) return;
  RESERVATIONS.unshift(r);
  if (typeof refreshNotifDot === 'function') refreshNotifDot();
  if (typeof RESTAURANT !== 'undefined' && RESTAURANT.notificationsEnabled) {
    const resume = `${r.nom} · ${r.personnes} pers. · ${trResaDate(r.date_souhaitee, {weekday: 'short', day: 'numeric', month: 'short'})} à ${r.heure}`;
    if (typeof toast === 'function') toast(TR_RESA_ICONE_CAL(14) + ' <b>Nouvelle réservation</b> — ' + trResaE(resume), true);
    if (typeof playNotificationSound === 'function') playNotificationSound();
    try { if ('Notification' in window && Notification.permission === 'granted' && document.hidden) new Notification('Nouvelle réservation', {body: resume, icon: typeof LOGO_SRC !== 'undefined' ? LOGO_SRC : undefined}); } catch (e) {}
  }
  trResaRafraichir();
}
function trResaMaj(r, silencieux) {
  if (!r || !r.id) return;
  const i = RESERVATIONS.findIndex(x => x.id === r.id);
  if (i === -1) RESERVATIONS.unshift(r); else RESERVATIONS[i] = Object.assign({}, RESERVATIONS[i], r);
  if (typeof refreshNotifDot === 'function') refreshNotifDot();
  trResaRafraichir();
}
function trResaRafraichir() {
  if (typeof state === 'undefined' || state.view !== 'dashboard') return;
  if (state.dashSection === 'orders' && typeof renderDashSection === 'function') {
    const y = window.scrollY; renderDashSection('orders'); window.scrollTo(0, y);
  }
}
function trResaAller(o) {
  trResaOnglet = o === 'reservations' ? 'reservations' : 'commandes';
  if (typeof setDashSection === 'function' && state.dashSection !== 'orders') setDashSection('orders'); else renderDashSection('orders');
  if (trResaOnglet === 'reservations' && trResaResto) trResaCharger(trResaResto);
}
async function trResaStatut(id, statut, btn) {
  if (btn) { btn.disabled = true; btn.style.opacity = '.6'; }
  let res = null;
  try { res = await supabaseClient.rpc('tr_reservation_statut', {p_id: id, p_statut: statut}); } catch (e) { res = {error: e}; }
  if (!res || res.error || !res.data) {
    if (btn) { btn.disabled = false; btn.style.opacity = ''; }
    if (typeof toast === 'function') toast('Mise à jour impossible pour le moment. Réessayez.');
    return;
  }
  trResaMaj(res.data);
  const msg = {confirmee: 'Réservation confirmée', refusee: 'Réservation refusée', annulee: 'Réservation annulée', honoree: 'Réservation marquée honorée', nouvelle: 'Réservation remise à traiter'}[statut];
  if (msg && typeof toast === 'function') toast(msg);
}
/* Modification par l'équipe : date, heure, personnes, nom, téléphone, note interne (contrôle serveur, capacité). */
function trResaOuvrirModif(id) {
  const r = RESERVATIONS.find(x => x.id === id); if (!r) return;
  trResaStyle();
  const heures = []; for (let h = 7; h <= 23; h++) for (const m of ['00', '15', '30', '45']) heures.push(String(h).padStart(2, '0') + ':' + m);
  if (!heures.includes(r.heure)) heures.push(r.heure);
  const el = document.createElement('div'); el.className = 'trr-modale'; el.id = 'trrModif'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', 'Modifier la réservation');
  el.innerHTML = `<div class="trr-modale-c"><h2>Modifier la réservation ${trResaE(r.numero)}</h2>
    <div class="trr-l-grille">
      <label>Date<input type="date" name="date" value="${trResaE(r.date_souhaitee)}" min="${trResaJour()}"></label>
      <label>Heure<select name="heure">${heures.sort().map(h => `<option ${h === r.heure ? 'selected' : ''}>${h}</option>`).join('')}</select></label>
      <label>Personnes<input type="number" name="personnes" min="1" max="500" value="${r.personnes}"></label>
      <label>Téléphone<input name="telephone" value="${trResaE(r.telephone)}"></label>
      <label style="grid-column:1/-1">Nom<input name="nom" value="${trResaE(r.nom)}"></label>
      <label style="grid-column:1/-1">Message / note<input name="message" value="${trResaE(r.message || '')}"></label>
    </div><p class="trr-l-etat" role="alert"></p>
    <div class="trr-l-actions"><button type="button" class="pill pill-neutral" data-fermer style="cursor:pointer">Annuler</button><button type="button" class="pill pill-ink" data-ok style="cursor:pointer">Enregistrer</button></div></div>`;
  document.body.appendChild(el);
  el.addEventListener('click', e => { if (e.target === el || e.target.closest('[data-fermer]')) el.remove(); });
  el.querySelector('[data-ok]').addEventListener('click', async ev => {
    const f = n => el.querySelector(`[name="${n}"]`).value, b = ev.currentTarget, etat = el.querySelector('.trr-l-etat');
    b.disabled = true; etat.textContent = '';
    const {data, error} = await supabaseClient.rpc('tr_reservation_modifier', {p_id: id, p_modifs: {date: f('date'), heure: f('heure'), personnes: Number(f('personnes')), nom: f('nom'), telephone: f('telephone'), message: f('message')}});
    b.disabled = false;
    if (error || !data) { etat.textContent = String((error && error.message) || 'Modification impossible.').replace(/^.*?:\s*(?=[A-ZÀ-Ý])/, ''); return; }
    el.remove(); trResaMaj(data); if (typeof toast === 'function') toast('Réservation modifiée.');
  });
}
function trResaFiltrees() {
  const j = trResaJour();
  const l = RESERVATIONS.filter(r => {
    if (trResaFiltre === 'a_traiter') return r.statut === 'nouvelle';
    if (trResaFiltre === 'a_venir') return r.statut === 'confirmee' && r.date_souhaitee >= j;
    if (trResaFiltre === 'aujourdhui') return r.date_souhaitee === j && ['nouvelle', 'confirmee', 'honoree'].includes(r.statut);
    if (trResaFiltre === 'archives') return ['refusee', 'annulee', 'honoree'].includes(r.statut) || (r.statut === 'confirmee' && r.date_souhaitee < j);
    return true;
  });
  if (trResaFiltre === 'a_venir' || trResaFiltre === 'aujourdhui') l.sort((a, b) => (a.date_souhaitee + a.heure).localeCompare(b.date_souhaitee + b.heure));
  return l;
}
function trResaWhatsapp(r) {
  let n = String(r.telephone || '').replace(/\D/g, '');
  if (/^7\d{8}$/.test(n)) n = '221' + n;               // numéro sénégalais saisi sans indicatif
  if (n.length < 8) return '';
  const resto = typeof RESTO_NAME !== 'undefined' ? RESTO_NAME : '';
  const quand = `le ${trResaDate(r.date_souhaitee, {weekday: 'long', day: 'numeric', month: 'long'})} à ${r.heure} (${r.personnes} pers.)`;
  const t = r.statut === 'confirmee' ? `Bonjour ${r.nom}, votre réservation chez ${resto} ${quand} est confirmée. À très bientôt !`
    : r.statut === 'refusee' ? `Bonjour ${r.nom}, nous sommes désolés : nous ne pouvons pas vous accueillir ${quand}. N'hésitez pas à nous proposer un autre horaire.`
    : `Bonjour ${r.nom}, nous avons bien reçu votre demande de réservation chez ${resto} ${quand}.`;
  return `https://wa.me/${n}?text=${encodeURIComponent(t)}`;
}
function trResaOngletsHtml() {
  trResaStyle();
  const nv = trResaNouvelles(), btn = (k, icone, label, extra) => `<button type="button" class="trr-onglet ${trResaOnglet === k ? 'actif' : ''}" onclick="trResaAller('${k}')">${icone}<span>${label}</span>${extra || ''}</button>`;
  return `<div class="trr-onglets" role="tablist">
    ${btn('commandes', ic('receipt', 15), 'Commandes', `<span class="trr-compte">${DEMO_ORDERS.length}</span>`)}
    ${btn('reservations', TR_RESA_ICONE_CAL(15), 'Réservations', nv ? `<span class="trr-pastille">${nv} nouvelle${nv > 1 ? 's' : ''}</span>` : `<span class="trr-compte">${RESERVATIONS.length}</span>`)}
  </div>`;
}
function trResaCarteHtml(r) {
  const s = TR_RESA_STATUTS[r.statut] || TR_RESA_STATUTS.nouvelle, j = trResaJour();
  const passe = r.date_souhaitee < j, wa = trResaWhatsapp(r), recu = typeof timeAgo === 'function' ? timeAgo(new Date(r.created_at)) : '';
  const id = trResaE(r.id), b = (st, label, cls) => `<button type="button" class="trr-action ${cls || ''}" onclick="trResaStatut('${id}','${st}',this)">${label}</button>`;
  const modif = `<button type="button" class="trr-action trr-discret" onclick="trResaOuvrirModif('${id}')">${ic('pencil', 13)} Modifier</button>`;
  const actions = r.statut === 'nouvelle' ? b('confirmee', ic('check', 14) + ' Confirmer', 'trr-oui') + b('refusee', ic('x', 14) + ' Refuser', 'trr-non') + modif
    : r.statut === 'confirmee' ? b('honoree', ic('checkCircle', 14) + ' Client venu', 'trr-oui') + b('annulee', 'Annuler', 'trr-non') + modif
    : b('nouvelle', ic('rotateCcw', 13) + ' Remettre à traiter', 'trr-discret');
  return `<article class="card trr-resa" style="--trr-c:${s.c}" data-resa="${id}">
    <div class="trr-cal${passe ? ' passe' : ''}"><span>${trResaE(trResaDate(r.date_souhaitee, {weekday: 'short'}).replace('.', ''))}</span><b>${trResaE(trResaDate(r.date_souhaitee, {day: 'numeric'}))}</b><span>${trResaE(trResaDate(r.date_souhaitee, {month: 'short'}).replace('.', ''))}</span><em>${trResaE(r.heure)}</em></div>
    <div class="trr-corps">
      <div class="trr-haut"><span class="trr-statut">${r.statut === 'nouvelle' ? TR_RESA_ICONE_CAL(12) : ''}${s.l}</span><span class="trr-ref">${trResaE(r.numero)} · reçue ${trResaE(recu)}${r.modifiee_le ? ' · modifiée' : ''}</span></div>
      <h3>${trResaE(r.nom)}</h3>
      <div class="trr-infos"><span>${ic('clock', 14)} ${trResaE(r.heure)}</span><span>${ic('users', 14)} ${r.personnes} personne${r.personnes > 1 ? 's' : ''}</span>${r.occasion ? `<span>${ic('gift', 14)} ${trResaE(r.occasion)}</span>` : ''}</div>
      ${r.message ? `<p class="trr-msg">${ic('messageCircle', 13)} ${trResaE(r.message)}</p>` : ''}
      <div class="trr-contact"><a href="tel:${trResaE(String(r.telephone).replace(/[^+\d]/g, ''))}">${ic('phone', 13)} ${trResaE(r.telephone)}</a>${wa ? `<a href="${trResaE(wa)}" target="_blank" rel="noopener"><svg width="14" height="14" viewBox="0 0 24 24" aria-hidden="true">${(typeof SOCIAL_BRAND !== 'undefined' && SOCIAL_BRAND.whatsapp) ? SOCIAL_BRAND.whatsapp.svg : ''}</svg> WhatsApp</a>` : ''}${r.email ? `<a href="mailto:${trResaE(r.email)}">${ic('mail', 13)} ${trResaE(r.email)}</a>` : ''}</div>
    </div>
    <div class="trr-actions">${actions}</div>
  </article>`;
}
function trResaVue() {
  trResaStyle();
  const liste = trResaFiltrees(), nb = k => k === 'a_traiter' ? trResaNouvelles() : 0;
  const corps = trResaEtat === 'erreur'
    ? `<div class="card" style="padding:18px;text-align:center;"><p style="font-size:13.5px;">Impossible de charger les réservations pour le moment.</p><button class="pill pill-ink" style="margin-top:10px;cursor:pointer;" onclick="trResaCharger(trResaResto)">Réessayer</button></div>`
    : trResaEtat === 'attente' ? `<div class="card" style="padding:18px;text-align:center;color:var(--ink-soft);font-size:13px;">Chargement des réservations…</div>`
    : liste.length ? `<div class="trr-liste">${liste.map(trResaCarteHtml).join('')}</div>`
    : `<div class="empty-state"><span style="color:#8b5cf6">${TR_RESA_ICONE_CAL(28)}</span><p style="margin-top:10px;font-size:13.5px;color:var(--ink-soft);">${RESERVATIONS.length ? 'Aucune réservation dans cette vue.' : 'Aucune réservation pour le moment.'}</p><p style="font-size:12px;color:var(--ink-faint);margin-top:4px;">Les demandes envoyées depuis le bouton « Réserver » de votre site apparaissent ici automatiquement.</p></div>`;
  return `
  <h1 class="font-display" style="font-size:24px;margin-bottom:4px;">Réservations</h1>
  <p style="font-size:13px;color:var(--ink-soft);margin-bottom:14px;">Demandes de table reçues sur le site de ${trResaE(typeof RESTO_NAME !== 'undefined' ? RESTO_NAME : '')} — séparées des commandes.</p>
  ${trResaOngletsHtml()}
  ${trResaReglagesCarteHtml()}
  <div class="flex gap-2 overflow-x-auto" style="margin-bottom:14px;">
    ${TR_RESA_FILTRES.map(([k, l]) => `<button class="pill ${trResaFiltre === k ? 'pill-ink' : 'pill-neutral'}" style="cursor:pointer;flex-shrink:0;" onclick="trResaFiltre='${k}';renderDashSection('orders');">${l}${nb(k) ? ` (${nb(k)})` : ''}</button>`).join('')}
  </div>
  ${corps}`;
}
/* ---------- Réglages des réservations en ligne (activation, créneaux, groupes, capacité, délais) ----------
   Enregistrés côté serveur (tr_reservation_reglages_maj) ; le site public les applique immédiatement :
   désactivé = aucun bouton « Réserver » ni page Réservation sur le site, et toute demande est refusée par le serveur. */
let trResaReglages = null, trResaReglagesEtat = 'inconnu';
async function trResaReglagesCharger(force) {
  if (typeof RESTAURANT === 'undefined' || !RESTAURANT.id || (trResaReglagesEtat === 'attente' && !force)) return;
  trResaReglagesEtat = 'attente';
  try {
    const c = await window.trResaConfigCharger(RESTAURANT.id, true);
    const {data, error} = await supabaseClient.from('tr_reservation_reglages').select('*').eq('restaurant_id', RESTAURANT.id).maybeSingle();
    if (error) throw error;
    // Aucun réglage enregistré = réservation activée par défaut (même règle que le serveur, tr_reservation_config).
    trResaReglages = data || {actif: true, creneaux: (c && c.creneaux) || [], personnes_max: 12, capacite_creneau: null, delai_minutes: 60, jours_max: 60, respecter_horaires: true};
    trResaReglagesEtat = 'pret';
  } catch (e) { trResaReglagesEtat = /relation|does not exist|schema cache/i.test(String(e && e.message)) ? 'absent' : 'erreur'; }
  if (typeof state !== 'undefined' && state.dashSection === 'orders' && trResaOnglet === 'reservations' && typeof renderDashSection === 'function') renderDashSection('orders');
}
function trResaReglagesCarteHtml() {
  if (trResaReglagesEtat === 'inconnu') { setTimeout(() => trResaReglagesCharger(), 0); return ''; }
  if (trResaReglagesEtat === 'absent' || trResaReglagesEtat === 'attente' || !trResaReglages) return '';
  const g = trResaReglages, on = !!g.actif;
  return `<div class="card trr-regl ${on ? 'on' : ''}"><div class="trr-regl-t"><div><b>Réservations en ligne : ${on ? 'activées' : 'désactivées'}</b><span>${on ? `${(g.creneaux || []).length ? (g.creneaux || []).length + ' créneau(x)' : 'Toute heure pendant vos horaires d’ouverture'} · jusqu’à ${g.personnes_max} personnes${g.capacite_creneau ? ` · ${g.capacite_creneau} couverts par créneau` : ''}` : 'Le bouton « Réserver » et la page Réservation sont masqués sur votre site.'}</span></div>
    <div class="trr-regl-b"><button type="button" class="pill pill-neutral" style="cursor:pointer" onclick="trResaOuvrirReglages()">Régler</button><div class="toggle ${on ? 'on' : ''}" role="switch" aria-checked="${on}" aria-label="Activer les réservations en ligne" tabindex="0" onclick="trResaEnregistrerReglages({actif:${!on}})"><div class="dot"></div></div></div></div></div>`;
}
async function trResaEnregistrerReglages(r, apres) {
  try {
    const {data, error} = await supabaseClient.rpc('tr_reservation_reglages_maj', {p_restaurant_id: RESTAURANT.id, p_reglages: r});
    if (error) throw error;
    trResaReglages = data; await window.trResaConfigCharger(RESTAURANT.id, true);
    if (typeof toast === 'function') toast(r.actif === true ? 'Réservations en ligne activées.' : r.actif === false ? 'Réservations en ligne désactivées.' : 'Réglages des réservations enregistrés.');
    if (apres) apres();
    if (typeof renderDashSection === 'function' && typeof state !== 'undefined' && state.dashSection === 'orders') renderDashSection('orders');
    if (typeof trpMajPanneau === 'function' && typeof trp !== 'undefined' && trp.ouvert) { trpMajPanneau(); if (typeof trpEnvoyer === 'function') trpEnvoyer(true); }
  } catch (e) { if (typeof toast === 'function') toast(String((e && e.message) || 'Enregistrement impossible.').replace(/^.*?:\s*/, ''), true); }
}
async function trResaOuvrirReglages() {
  if (!trResaReglages) await trResaReglagesCharger(true);
  if (!trResaReglages) { if (typeof toast === 'function') toast('Réglages des réservations indisponibles pour le moment.', true); return; }
  trResaStyle();
  const g = trResaReglages, tous = []; for (let h = 7; h <= 23; h++) for (const m of ['00', '30']) tous.push(String(h).padStart(2, '0') + ':' + m);
  const el = document.createElement('div'); el.className = 'trr-modale'; el.id = 'trrReglages'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', 'Réglages des réservations');
  el.innerHTML = `<div class="trr-modale-c"><h2>Réservations en ligne</h2>
    <label class="trr-l-sw"><input type="checkbox" name="actif" ${g.actif ? 'checked' : ''}> Accepter les réservations depuis mon site</label>
    <p class="trr-l-aide">Créneaux proposés aux clients <small>(aucun coché : toutes les 30 minutes pendant vos horaires d’ouverture)</small> :</p>
    <div class="trr-creneaux">${tous.map(h => `<label><input type="checkbox" name="cr" value="${h}" ${(g.creneaux || []).includes(h) ? 'checked' : ''}><span>${h.replace(':', 'h')}</span></label>`).join('')}</div>
    <div class="trr-l-grille">
      <label>Personnes maximum par réservation<input type="number" name="personnes_max" min="1" max="500" value="${g.personnes_max}"></label>
      <label>Couverts maximum par créneau <small>(vide = sans limite)</small><input type="number" name="capacite_creneau" min="0" max="2000" value="${g.capacite_creneau || ''}"></label>
      <label>Délai minimal avant l’arrivée<select name="delai_minutes">${[[0, 'Aucun'], [30, '30 min'], [60, '1 heure'], [120, '2 heures'], [240, '4 heures'], [1440, '1 jour']].map(([v, l]) => `<option value="${v}" ${Number(g.delai_minutes) === v ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
      <label>Réservable jusqu’à<select name="jours_max">${[[7, '1 semaine'], [14, '2 semaines'], [30, '1 mois'], [60, '2 mois'], [90, '3 mois'], [180, '6 mois']].map(([v, l]) => `<option value="${v}" ${Number(g.jours_max) === v ? 'selected' : ''}>${l} à l’avance</option>`).join('')}</select></label>
    </div>
    <label class="trr-l-sw"><input type="checkbox" name="respecter_horaires" ${g.respecter_horaires !== false ? 'checked' : ''}> Respecter mes horaires (jours de fermeture et heures d’ouverture)</label>
    <p class="trr-l-etat" role="alert"></p>
    <div class="trr-l-actions"><button type="button" class="pill pill-neutral" data-fermer style="cursor:pointer">Annuler</button><button type="button" class="pill pill-ink" data-ok style="cursor:pointer">Enregistrer</button></div></div>`;
  document.body.appendChild(el);
  const fermer = () => el.remove();
  el.addEventListener('click', e => { if (e.target === el || e.target.closest('[data-fermer]')) fermer(); });
  el.querySelector('[data-ok]').addEventListener('click', () => {
    const f = n => el.querySelector(`[name="${n}"]`), cr = [...el.querySelectorAll('[name="cr"]:checked')].map(x => x.value);
    const etat = el.querySelector('.trr-l-etat');
    const pm = parseInt(f('personnes_max').value, 10); if (!(pm >= 1 && pm <= 500)) { etat.textContent = 'Nombre de personnes maximum : entre 1 et 500.'; return; }
    const cap = f('capacite_creneau').value === '' ? 0 : parseInt(f('capacite_creneau').value, 10); if (!(cap >= 0 && cap <= 2000)) { etat.textContent = 'Capacité par créneau invalide.'; return; }
    trResaEnregistrerReglages({actif: f('actif').checked, creneaux: cr, personnes_max: pm, capacite_creneau: cap, delai_minutes: Number(f('delai_minutes').value), jours_max: Number(f('jours_max').value), respecter_horaires: f('respecter_horaires').checked}, fermer);
  });
}
/* Entrées « Nouvelle réservation » dans le panneau de notifications (au-dessus des commandes). */
function trResaNotifHtml() {
  const l = RESERVATIONS.filter(r => r.statut === 'nouvelle').slice(0, 5);
  return l.map(r => `<button type="button" onclick="closeNotifPanel();trResaOnglet='reservations';trResaFiltre='a_traiter';setDashSection('orders')" style="width:100%;text-align:left;padding:12px 10px;border-radius:12px;display:flex;gap:10px;align-items:flex-start;color:#fff;background:rgba(139,92,246,.12);margin-bottom:4px;">
    <span style="width:32px;height:32px;border-radius:10px;background:rgba(139,92,246,.22);display:flex;align-items:center;justify-content:center;flex-shrink:0;color:#c4b5fd;">${TR_RESA_ICONE_CAL(16)}</span>
    <span style="min-width:0;flex:1;"><strong style="font-size:12.5px;display:block;">Nouvelle réservation</strong><span style="font-size:11.5px;color:rgba(255,255,255,.72);display:block;margin-top:3px;">${trResaE(r.nom)} · ${r.personnes} pers. · ${trResaE(trResaDate(r.date_souhaitee, {day: 'numeric', month: 'short'}))} à ${trResaE(r.heure)}</span></span></button>`).join('');
}
function trResaStyle() {
  if (document.getElementById('trrGestStyle')) return;
  const s = document.createElement('style'); s.id = 'trrGestStyle';
  s.textContent = `.trr-onglets{display:inline-flex;gap:4px;padding:4px;border-radius:14px;background:rgba(127,127,127,.12);margin-bottom:14px;max-width:100%;overflow-x:auto}
.trr-onglet{display:inline-flex;align-items:center;gap:7px;padding:8px 14px;border-radius:10px;font-size:13px;font-weight:600;color:var(--ink-soft);white-space:nowrap;cursor:pointer}
.trr-onglet.actif{background:var(--surface,#fff);color:var(--ink);box-shadow:0 1px 4px rgba(0,0,0,.12)}
.trr-compte{font-size:11px;font-weight:600;opacity:.65}
.trr-pastille{font-size:10.5px;font-weight:700;color:#fff;background:#8b5cf6;padding:2px 8px;border-radius:999px}
.trr-liste{display:grid;gap:12px}
.trr-resa{display:grid;grid-template-columns:auto 1fr auto;gap:16px;align-items:start;padding:16px;border-left:4px solid var(--trr-c)!important}
.trr-cal{width:70px;border-radius:14px;padding:8px 4px;text-align:center;background:color-mix(in srgb,var(--trr-c) 14%,transparent);color:var(--ink);display:flex;flex-direction:column;line-height:1.15}
.trr-cal span{font-size:10.5px;text-transform:uppercase;letter-spacing:.06em;color:var(--ink-soft)}
.trr-cal b{font-size:26px;font-weight:700;margin:2px 0}.trr-cal em{font-style:normal;font-size:12px;font-weight:700;margin-top:4px;color:var(--trr-c)}
.trr-cal.passe{opacity:.55}
.trr-corps{min-width:0}
.trr-haut{display:flex;flex-wrap:wrap;align-items:center;gap:8px;margin-bottom:4px}
.trr-statut{display:inline-flex;align-items:center;gap:5px;font-size:11px;font-weight:700;letter-spacing:.02em;color:var(--trr-c);background:color-mix(in srgb,var(--trr-c) 14%,transparent);padding:3px 9px;border-radius:999px}
.trr-ref{font-size:11px;color:var(--ink-faint)}
.trr-resa h3{font-size:16px;font-weight:700;margin:2px 0 6px;overflow-wrap:anywhere}
.trr-infos{display:flex;flex-wrap:wrap;gap:6px 14px;font-size:12.5px;color:var(--ink-soft)}
.trr-infos span,.trr-contact a,.trr-msg{display:inline-flex;align-items:center;gap:5px}
.trr-msg{margin-top:8px;font-size:12.5px;color:var(--ink-soft);background:rgba(127,127,127,.08);border-radius:10px;padding:7px 10px;align-items:flex-start;overflow-wrap:anywhere}
.trr-contact{display:flex;flex-wrap:wrap;gap:6px 14px;margin-top:8px;font-size:12.5px}
.trr-contact a{color:var(--ink);text-decoration:none;font-weight:600}.trr-contact a:hover{text-decoration:underline}
.trr-actions{display:flex;flex-direction:column;gap:6px;min-width:128px}
.trr-action{display:inline-flex;align-items:center;justify-content:center;gap:6px;padding:9px 12px;border-radius:10px;font-size:12.5px;font-weight:600;cursor:pointer;border:1px solid rgba(127,127,127,.25);color:var(--ink);background:transparent}
.trr-action.trr-oui{background:#16a34a;border-color:#16a34a;color:#fff}.trr-action.trr-non{color:#dc2626;border-color:rgba(220,38,38,.35)}
.trr-action.trr-discret{font-size:11.5px;color:var(--ink-soft)}
.trr-regl{padding:12px 16px;margin-bottom:14px;border-left:4px solid #9ca3af!important}.trr-regl.on{border-left-color:#16a34a!important}
.trr-regl-t{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap}.trr-regl-t b{display:block;font-size:13.5px}.trr-regl-t span{font-size:12px;color:var(--ink-soft)}.trr-regl-b{display:flex;gap:10px;align-items:center}
.trr-modale{position:fixed;inset:0;z-index:9000;background:rgba(0,0,0,.45);display:flex;align-items:center;justify-content:center;padding:16px}
.trr-modale-c{background:var(--surface,#fff);color:var(--ink);border-radius:18px;padding:20px;width:min(560px,100%);max-height:calc(100vh - 32px);overflow:auto;display:grid;gap:12px}
.trr-modale-c h2{font-size:18px;font-weight:700;margin:0}.trr-l-sw{display:flex;gap:8px;align-items:center;font-size:13.5px;font-weight:600}.trr-l-aide{font-size:12.5px;color:var(--ink-soft);margin:0}
.trr-creneaux{display:grid;grid-template-columns:repeat(auto-fill,minmax(64px,1fr));gap:6px}.trr-creneaux label{position:relative}.trr-creneaux input{position:absolute;opacity:0}
.trr-creneaux span{display:block;text-align:center;padding:7px 0;border-radius:9px;border:1px solid rgba(127,127,127,.3);font-size:12.5px;cursor:pointer}.trr-creneaux input:checked+span{background:#16a34a;border-color:#16a34a;color:#fff;font-weight:600}.trr-creneaux input:focus-visible+span{outline:2px solid #2563eb}
.trr-l-grille{display:grid;grid-template-columns:1fr 1fr;gap:10px}.trr-l-grille label{display:flex;flex-direction:column;gap:4px;font-size:12.5px;font-weight:600}.trr-l-grille small{font-weight:400;color:var(--ink-soft)}
.trr-l-grille input,.trr-l-grille select{padding:8px 10px;border:1px solid rgba(127,127,127,.35);border-radius:9px;font-size:13.5px;background:var(--surface,#fff);color:var(--ink)}
.trr-l-etat{color:#dc2626;font-size:12.5px;margin:0}.trr-l-etat:empty{display:none}.trr-l-actions{display:flex;justify-content:flex-end;gap:8px}
@media(max-width:520px){.trr-l-grille{grid-template-columns:1fr}}
@media(max-width:640px){.trr-resa{grid-template-columns:auto 1fr;gap:12px}.trr-actions{grid-column:1/-1;flex-direction:row}.trr-action{flex:1}.trr-cal{width:60px}}`;
  document.head.appendChild(s);
}
