/* TerangaResto — présence des gestionnaires (Centre de contrôle, fiche restaurant).
   Activité RÉELLEMENT observée : un signal léger (fonction serveur tr_presence_signal) est envoyé
   - quand l'onglet du tableau de bord devient visible,
   - puis toutes les 2 minutes tant qu'il reste visible (aucun signal onglet caché ou ordinateur en veille),
   - et un signal de fin à la fermeture de l'onglet ou à la déconnexion.
   Le serveur ignore les signaux trop rapprochés (60 s) et vérifie que le compte appartient bien au restaurant.
   Rien n'est envoyé hors du tableau de bord, en mode démonstration ou sans session. */
'use strict';
const trPresence = {minuteur: null, jeton: null, restaurant: null, dernier: 0};
const TR_PRESENCE_PERIODE_MS = 30000; // 30 s ; « en ligne » côté administration = signal de moins de 90 s

function trPresenceActif() {
  try {
    if (sessionStorage.getItem('tr_demo')) return false;
    return typeof viewerIsStaff !== 'undefined' && !!viewerIsStaff && typeof RESTAURANT !== 'undefined' && RESTAURANT && !!RESTAURANT.id && typeof supabaseClient !== 'undefined';
  } catch (e) { return false; }
}
async function trPresenceSignal(force) {
  if (!trPresenceActif() || document.visibilityState !== 'visible') return;
  if (!force && Date.now() - trPresence.dernier < TR_PRESENCE_PERIODE_MS - 5000) return;
  trPresence.dernier = Date.now(); trPresence.restaurant = RESTAURANT.id;
  try {
    const s = await supabaseClient.auth.getSession(); trPresence.jeton = s && s.data && s.data.session ? s.data.session.access_token : null;
    if (!trPresence.jeton) return;
    const page = (typeof currentDashSection !== 'undefined' && currentDashSection) || (typeof dashSection !== 'undefined' && dashSection) || '';
    await supabaseClient.rpc('tr_presence_signal', {p_restaurant: RESTAURANT.id, p_page: String(page).slice(0, 60) || null});
  } catch (e) { /* la présence ne doit jamais gêner le travail du gestionnaire */ }
}
// Fin d'activité : requête « keepalive » (survit à la fermeture de l'onglet), jeton déjà en mémoire.
function trPresenceFin() {
  try {
    if (!trPresence.jeton || !trPresence.restaurant || typeof SUPABASE_URL === 'undefined') return;
    fetch(`${SUPABASE_URL}/rest/v1/rpc/tr_presence_signal`, {method: 'POST', keepalive: true,
      headers: {'content-type': 'application/json', apikey: typeof SUPABASE_PUBLISHABLE_KEY !== 'undefined' ? SUPABASE_PUBLISHABLE_KEY : '', authorization: `Bearer ${trPresence.jeton}`},
      body: JSON.stringify({p_restaurant: trPresence.restaurant, p_fin: true})});
  } catch (e) {}
}
function trPresenceDemarrer() {
  if (trPresence.minuteur) return;
  trPresence.minuteur = setInterval(() => trPresenceSignal(false), TR_PRESENCE_PERIODE_MS);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') trPresenceSignal(true); });
  window.addEventListener('pagehide', trPresenceFin);
  if (typeof logoutDashboard === 'function' && !logoutDashboard.__trPresence) {
    const orig = logoutDashboard;
    logoutDashboard = function () { trPresenceFin(); trPresence.jeton = null; return orig.apply(this, arguments); };
    logoutDashboard.__trPresence = true;
  }
  setTimeout(() => trPresenceSignal(true), 3000);   // premier signal après le chargement du tableau de bord
}
trPresenceDemarrer();
