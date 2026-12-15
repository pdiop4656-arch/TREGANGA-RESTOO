/* ============================================================
   FIABILITÉ DES SESSIONS ET DES APPELS (chargé juste après 01-supabase-init)

   Cause corrigée (diagnostic du 15/12/2026, journaux Supabase à l'appui) :
   la bibliothèque Supabase décide de renouveler le jeton d'accès (valable 1 h)
   en comparant sa date d'expiration à l'HORLOGE DE L'APPAREIL. Sur un appareil
   dont l'horloge retarde (mesuré : 9 h 43 min de retard), le jeton expiré est
   considéré comme encore valide : il n'est jamais renouvelé et toutes les
   requêtes sont refusées (401) environ une heure après la connexion, jusqu'à la
   reconnexion suivante — d'où l'erreur « Edge Function returned a non-2xx status
   code » intermittente.

   Ce module :
   1. mesure l'heure réelle du serveur (en-tête Date du site, recoupé avec la
      date d'émission du jeton) et calcule le décalage de l'appareil ;
   2. garantit, AVANT chaque requête (base, temps réel, fonctions), un jeton
      valide selon l'heure du serveur, en le renouvelant si nécessaire (un seul
      renouvellement à la fois) ;
   3. renouvelle aussi le jeton de façon préventive (minuterie + retour sur
      l'onglet) ;
   4. analyse chaque échec de fonction : statut, code, catégorie, message
      compréhensible, référence de corrélation ; une seule nouvelle tentative
      après un refus d'AUTHENTIFICATION (la requête n'a alors pas été exécutée),
      jamais de nouvelle tentative aveugle sur les autres erreurs ;
   5. transmet au serveur un journal minimal et assaini des échecs (jamais de
      jeton, de mot de passe ni d'adresse e-mail) et des compteurs de réussite.
   ============================================================ */
'use strict';

const TR_FIAB = {
  decalageMs: 0, mesure: false, mesureLe: 0, mesureEnCours: null,
  renouvellement: null, file: [], compteurs: {}, avertiHorloge: false,
  MARGE_MS: 120000,            // renouveler si moins de 2 min de validité
  MARGE_PREVENTIVE_MS: 300000  // renouvellement préventif sous 5 min
};

function trMaintenantServeur() { return Date.now() + TR_FIAB.decalageMs; }
function trJwtCharge(jeton) {
  try { const p = String(jeton || '').split('.')[1]; if (!p) return null; return JSON.parse(atob(p.replace(/-/g, '+').replace(/_/g, '/'))); } catch (e) { return null; }
}
function trExpirationMs(session) {
  const p = trJwtCharge(session && session.access_token);
  const exp = p && p.exp ? p.exp : session && session.expires_at;
  return exp ? exp * 1000 : 0;
}
function trReference() {
  try { return crypto.randomUUID().replace(/-/g, '').slice(0, 10).toUpperCase(); } catch (e) { return Math.random().toString(36).slice(2, 12).toUpperCase(); }
}

/* --- 1. Horloge du serveur ----------------------------------------------------- */
function trMesurerHorloge(force) {
  if (TR_FIAB.mesureEnCours) return TR_FIAB.mesureEnCours;
  if (!force && TR_FIAB.mesure && Date.now() - TR_FIAB.mesureLe < 15 * 60000) return Promise.resolve(TR_FIAB.decalageMs);
  TR_FIAB.mesureEnCours = (async () => {
    try {
      const t0 = Date.now();
      const r = await fetch('/assets/js/chargeur.js?horloge=' + t0, {method: 'HEAD', cache: 'no-store'});
      const t1 = Date.now(), d = Date.parse(r.headers.get('date') || '');
      // L'en-tête Date est à la seconde près : on vise le milieu de la seconde.
      if (Number.isFinite(d)) { TR_FIAB.decalageMs = d + 500 - (t0 + t1) / 2; TR_FIAB.mesure = true; TR_FIAB.mesureLe = Date.now(); }
    } catch (e) { /* hors ligne : on garde la dernière valeur connue */ }
    finally { TR_FIAB.mesureEnCours = null; }
    trSignalerHorloge();
    return TR_FIAB.decalageMs;
  })();
  return TR_FIAB.mesureEnCours;
}
function trSignalerHorloge() {
  const min = Math.round(Math.abs(TR_FIAB.decalageMs) / 60000);
  if (min < 5 || TR_FIAB.avertiHorloge || typeof document === 'undefined') return;
  TR_FIAB.avertiHorloge = true;
  const h = Math.floor(min / 60), m = min % 60, duree = (h ? h + ' h ' : '') + (m ? m + ' min' : '');
  const sens = TR_FIAB.decalageMs > 0 ? 'en retard' : 'en avance';
  const afficher = () => {
    if (document.getElementById('trAvisHorloge')) return;
    const b = document.createElement('div'); b.id = 'trAvisHorloge'; b.setAttribute('role', 'status');
    b.style.cssText = 'position:fixed;left:12px;right:12px;bottom:12px;z-index:9999;max-width:560px;margin:0 auto;background:#1f2330;color:#fff;border-radius:12px;padding:12px 14px;font:13px/1.45 system-ui,sans-serif;box-shadow:0 10px 30px rgba(0,0,0,.25);display:flex;gap:10px;align-items:flex-start';
    b.innerHTML = '<span aria-hidden="true" style="font-size:18px">⏱</span><span style="flex:1">L’horloge de cet appareil est <strong>' + sens + ' de ' + duree.trim() + '</strong>. TerangaResto compense automatiquement, mais pour éviter d’autres problèmes, activez la <strong>mise à l’heure automatique</strong> dans les réglages de date et heure de l’appareil.</span><button type="button" aria-label="Fermer" style="background:none;border:0;color:#fff;font-size:18px;cursor:pointer;line-height:1">×</button>';
    b.querySelector('button').onclick = () => b.remove();
    document.body.appendChild(b);
  };
  if (document.body) afficher(); else document.addEventListener('DOMContentLoaded', afficher);
}

/* --- 2. Jeton toujours valide selon l'heure du serveur -------------------------- */
const trGetSessionOrigine = supabaseClient.auth.getSession.bind(supabaseClient.auth);
function trRenouvelerSession() {
  if (!TR_FIAB.renouvellement) {
    TR_FIAB.renouvellement = (async () => {
      try {
        const {data, error} = await supabaseClient.auth.refreshSession();
        if (error || !data || !data.session) return null;
        const p = trJwtCharge(data.session.access_token);
        // Recalage de secours si l'en-tête Date n'a pas pu être lu : iat = heure du serveur à l'émission.
        if (p && p.iat && !TR_FIAB.mesure) { TR_FIAB.decalageMs = p.iat * 1000 - Date.now(); trSignalerHorloge(); }
        return data.session;
      } catch (e) { return null; }
      finally { setTimeout(() => { TR_FIAB.renouvellement = null; }, 0); }
    })();
  }
  return TR_FIAB.renouvellement;
}
async function trSessionValide(forcer) {
  const r = await trGetSessionOrigine();
  const s = r && r.data && r.data.session;
  if (!s) return r;
  const p = trJwtCharge(s.access_token);
  // Un jeton « émis dans le futur » trahit une horloge en retard : on mesure avant de décider.
  if (!TR_FIAB.mesure && p && p.iat && Math.abs(p.iat * 1000 - Date.now()) > 60000) await Promise.race([trMesurerHorloge(), new Promise(ok => setTimeout(ok, 2500))]);
  if (forcer || trExpirationMs(s) - trMaintenantServeur() < TR_FIAB.MARGE_MS) {
    const n = await trRenouvelerSession();
    if (n) return {data: {session: n}, error: null};
    // Renouvellement impossible (session révoquée) : on renvoie la session telle quelle ;
    // le serveur refusera et l'application proposera de se reconnecter.
  }
  return r;
}
// Toutes les requêtes de la bibliothèque (base, temps réel, fonctions) passent par getSession().
supabaseClient.auth.getSession = function () { return trSessionValide(false); };

function trVerificationPreventive() {
  void (async () => {
    const r = await trGetSessionOrigine().catch(() => null), s = r && r.data && r.data.session;
    if (!s) return;
    await trMesurerHorloge();
    if (trExpirationMs(s) - trMaintenantServeur() < TR_FIAB.MARGE_PREVENTIVE_MS) await trRenouvelerSession();
  })();
}
setInterval(trVerificationPreventive, 30000);
if (typeof document !== 'undefined') document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') trVerificationPreventive(); });
if (typeof window !== 'undefined') window.addEventListener('online', trVerificationPreventive);
setTimeout(trVerificationPreventive, 0);

/* --- 3. Erreurs structurées des fonctions ---------------------------------------- */
const TR_MESSAGES_ERREUR = {
  authentification: 'Votre session a expiré. Reconnectez-vous pour continuer.',
  permission: 'Vous n’avez pas l’autorisation d’effectuer cette action.',
  validation: 'La demande contient une information invalide.',
  temporaire: 'Le service est momentanément indisponible. Réessayez dans quelques instants.',
  reseau: 'Connexion impossible. Vérifiez votre connexion Internet puis réessayez.',
  configuration: 'Ce service est mal configuré. L’équipe technique a été prévenue.',
  service_externe: 'Un service partenaire n’a pas répondu correctement. Réessayez dans quelques instants.',
  base: 'Les données n’ont pas pu être lues ou enregistrées. Réessayez dans quelques instants.',
  interne: 'Une erreur inattendue s’est produite. L’équipe technique a été prévenue.'
};
const TR_CODES_JETON = /^(UNAUTHORIZED_|INVALID_JWT|JWT|SESSION_)|invalid jwt|jwt expired|token (has invalid claims|is expired)|session invalide|session expir/i;
function trCategorie(statut, code, corpsTexte) {
  const c = String(code || ''), t = String(corpsTexte || '');
  if (!statut) return 'reseau';
  if (statut === 401) return 'authentification';
  if (statut === 403) return TR_CODES_JETON.test(c + ' ' + t) ? 'authentification' : 'permission';
  if (statut === 408 || statut === 429 || statut === 503 || statut === 504) return 'temporaire';
  if (statut === 502) return 'service_externe';
  if (statut >= 400 && statut < 500) return 'validation';
  if (/CONFIG|MANQUANTE|MISSING/i.test(c)) return 'configuration';
  if (/BASE|DATABASE|PGRST|SQL/i.test(c)) return 'base';
  return 'interne';
}
async function trAnalyserErreurFonction(nom, erreur, reference) {
  const ctx = erreur && erreur.context;
  const statut = Number((ctx && ctx.status) || 0);
  let texte = '', corps = null;
  if (ctx && typeof ctx.clone === 'function') { try { texte = await ctx.clone().text(); corps = texte ? JSON.parse(texte) : null; } catch (e) { corps = null; } }
  const code = String((corps && (corps.code || corps.error_code || (corps.error && corps.error.code))) || (statut ? '' : 'RESEAU')).slice(0, 60);
  const messageServeur = corps && (typeof corps.error === 'string' ? corps.error : (corps.message || (corps.error && corps.error.message))) || '';
  const categorie = trCategorie(statut, code, texte);
  const ref = (corps && corps.reference) || reference;
  // Les messages 4xx rédigés par nos fonctions sont destinés à l'utilisateur ; les détails 5xx restent dans le journal.
  const lisible = statut >= 400 && statut < 500 && messageServeur && categorie !== 'authentification' && String(messageServeur).length < 220 && !/^\s*[{<]/.test(messageServeur)
    ? String(messageServeur) : (corps && corps.message_utilisateur) || TR_MESSAGES_ERREUR[categorie];
  return {fonction: nom, statut, code, categorie, reference: ref, message: lisible, technique: String(messageServeur || texte || (erreur && erreur.message) || '').slice(0, 500),
    temporaire: ['temporaire', 'reseau', 'service_externe'].includes(categorie), reessai_apres_s: corps && corps.retry_after_s || null};
}

// Attention : supabaseClient.functions crée un NOUVEL objet à chaque accès ; on remplace donc la méthode
// sur le prototype commun pour que tous les appels (y compris ceux déjà écrits dans le code) en profitent.
const TR_PROTO_FONCTIONS = Object.getPrototypeOf(supabaseClient.functions);
const trInvokeOrigine = TR_PROTO_FONCTIONS.invoke;
if (!TR_PROTO_FONCTIONS.__trFiabilite) {
  TR_PROTO_FONCTIONS.__trFiabilite = true;
  TR_PROTO_FONCTIONS.invoke = async function (nom, options) {
    const client = this;
    options = options || {};
    const reference = trReference(), debut = Date.now();
    const appeler = async (forcer) => {
      const r = await trSessionValide(forcer).catch(() => null), s = r && r.data && r.data.session;
      const headers = Object.assign({}, options.headers || {});
      // Un jeton utilisateur transmis par l'appelant peut être périmé : on met toujours le jeton valide courant.
      if (s && s.access_token) { delete headers.authorization; headers.Authorization = 'Bearer ' + s.access_token; }
      return trInvokeOrigine.call(client, nom, Object.assign({}, options, {headers}));
    };
    let res = await appeler(false), tentative = false, info = null;
    if (res && res.error) {
      info = await trAnalyserErreurFonction(nom, res.error, reference);
      // Une seule nouvelle tentative, uniquement après un refus d'authentification :
      // la requête a été refusée AVANT toute exécution, il n'y a donc aucun risque de doublon.
      if (info.categorie === 'authentification') {
        const n = await trRenouvelerSession();
        if (n) {
          tentative = true;
          res = await appeler(false);
          info = res && res.error ? await trAnalyserErreurFonction(nom, res.error, reference) : null;
        }
      }
    }
    trCompter(nom, !(res && res.error) ? 'ok' : (info && (info.categorie === 'validation' || info.categorie === 'permission')) ? 'refus' : 'ko');
    if (res && res.error && info) {
      try { res.error.tr = info; res.error.message = info.message + (info.categorie === 'validation' || info.categorie === 'permission' ? '' : ' (réf. ' + info.reference + ')'); } catch (e) {}
      trJournaliserErreur(Object.assign({}, info, {operation: options.body && (options.body.action || options.body.operation) || '', nouvelle_tentative: tentative, duree_ms: Date.now() - debut}));
    } else if (tentative) {
      trJournaliserErreur({fonction: nom, statut: 401, code: 'JETON_RENOUVELE', categorie: 'authentification', reference, message: '', technique: 'Jeton périmé renouvelé puis requête réussie', nouvelle_tentative: true, resolu_par_tentative: true});
    }
    return res;
  };
}

/* --- 4. Journal minimal et assaini, compteurs de réussite -------------------------- */
function trAssainir(t) {
  return String(t || '').replace(/eyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+/g, '[jeton]').replace(/Bearer\s+\S+/gi, 'Bearer [masqué]')
    .replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, '[e-mail]').replace(/(key|token|secret|password|apikey)=([^&\s]+)/gi, '$1=[masqué]').slice(0, 500);
}
// ok = réponse servie ; refus = refus attendu (4xx de validation ou de permission, ce n'est pas une panne) ; ko = échec de service.
function trCompter(nom, issue) { const c = TR_FIAB.compteurs[nom] = TR_FIAB.compteurs[nom] || {ok: 0, ko: 0, refus: 0}; c[issue] = (c[issue] || 0) + 1; }
function trJournaliserErreur(e) {
  TR_FIAB.file.push({fonction: String(e.fonction || '').slice(0, 80), operation: String(e.operation || '').slice(0, 60), statut: e.statut || 0, code: String(e.code || '').slice(0, 60),
    categorie: e.categorie, message: trAssainir(e.technique), reference: e.reference || '', page: trAssainir(location.pathname + (location.search.includes('admin=1') ? '?admin=1' : '')),
    decalage_horloge_s: Math.round(TR_FIAB.decalageMs / 1000), nouvelle_tentative: !!e.nouvelle_tentative, resolu_par_tentative: !!e.resolu_par_tentative});
  if (TR_FIAB.file.length > 40) TR_FIAB.file.splice(0, TR_FIAB.file.length - 40);
  clearTimeout(TR_FIAB.minuterieEnvoi); TR_FIAB.minuterieEnvoi = setTimeout(trEnvoyerJournal, 1500);
}
let trEnvoiEnCours = false;
async function trEnvoyerJournal() {
  if (trEnvoiEnCours) return;
  const evenements = TR_FIAB.file.splice(0, 20), compteurs = TR_FIAB.compteurs; TR_FIAB.compteurs = {};
  if (!evenements.length && !Object.keys(compteurs).length) return;
  trEnvoiEnCours = true;
  try { await supabaseClient.rpc('tr_signaler_erreurs', {p_evenements: evenements, p_compteurs: compteurs}); }
  catch (e) { /* le journal ne doit jamais gêner l'utilisateur */ }
  finally { trEnvoiEnCours = false; }
}
setInterval(trEnvoyerJournal, 120000);
if (typeof window !== 'undefined') window.addEventListener('pagehide', () => { void trEnvoyerJournal(); });

/* Message lisible pour n'importe quelle erreur (à utiliser dans les interfaces). */
function trMessageErreur(erreur, defaut) {
  if (!erreur) return defaut || TR_MESSAGES_ERREUR.interne;
  if (erreur.tr && erreur.message) return erreur.message;
  const m = String(erreur.message || '');
  if (/non-2xx|Failed to send a request|FunctionsFetchError/i.test(m)) return defaut || TR_MESSAGES_ERREUR.temporaire;
  if (/JWT expired|invalid jwt/i.test(m)) return TR_MESSAGES_ERREUR.authentification;
  return m || defaut || TR_MESSAGES_ERREUR.interne;
}
window.TR_FIABILITE = {etat: TR_FIAB, maintenantServeur: trMaintenantServeur, mesurerHorloge: trMesurerHorloge, renouveler: trRenouvelerSession, message: trMessageErreur};
