/*
 * TerangaResto — statistiques de fréquentation pour l'administration.
 *
 * Fonction Vercel (Node, sans dépendance). Elle :
 *  1. vérifie que l'appelant est un administrateur de la plateforme, en appelant
 *     la fonction SQL en lecture seule tr_admin_frequentation_inscriptions avec SON
 *     jeton de session (la fonction refuse tout non-administrateur) ; cette même
 *     lecture fournit les inscriptions de comptes et de restaurants (agrégats) ;
 *  2. lit les statistiques Vercel Web Analytics avec la clé VERCEL_ANALYTICS_TOKEN,
 *     qui reste côté serveur (variable d'environnement « Sensitive », jamais envoyée
 *     au navigateur, jamais dans GitHub) ;
 *  3. met les statistiques Vercel en cache mémoire 1 h : ouvrir l'administration
 *     plusieurs fois n'appelle pas Vercel à chaque fois.
 * Aucune visite n'est enregistrée dans Supabase. Aucun rafraîchissement automatique.
 */

const SUPABASE_URL = "https://nkbvzfdnhsyyjrwwtjfc.supabase.co";
// Clé publique (déjà présente dans le site) : elle ne donne aucun droit à elle seule.
const SUPABASE_PUBLISHABLE_KEY = "sb_publishable_l0CDdHRkWwB4diCv2w4nWQ_ATHWFi37";
const VERCEL_PROJECT_ID = "prj_t1fWHPdCKwK0tSDAgsJl6urZHzA0";
const VERCEL_TEAM_ID = "team_yyLMkl5e5buxWApC49S5qQT6";
// Date de mise en ligne du script de mesure (premier jour où des visites peuvent exister).
const DEBUT_MESURE_SCRIPT = "2026-12-01";
// Offre Hobby : Vercel conserve 1 mois de données. Au-delà, rien n'est inventé.
const CONSERVATION_JOURS = 30;
const CACHE_MS = 60 * 60 * 1000;

let cacheVercel = null; // { cle, expire, valeur }

function envoyer(res, statut, corps) {
  res.statusCode = statut;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", "no-store, private");
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.end(JSON.stringify(corps));
}

function jourUTC(d) { return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate())); }
function iso(d) { return d.toISOString().slice(0, 10); }

async function lireInscriptions(jeton) {
  const reponse = await fetch(`${SUPABASE_URL}/rest/v1/rpc/tr_admin_frequentation_inscriptions`, {
    method: "POST",
    headers: {
      apikey: SUPABASE_PUBLISHABLE_KEY,
      Authorization: `Bearer ${jeton}`,
      "Content-Type": "application/json",
    },
    body: "{}",
  });
  const texte = await reponse.text();
  let corps = null;
  try { corps = JSON.parse(texte); } catch (_e) { /* réponse non JSON */ }
  if (reponse.status === 401) return { refus: 401 };
  if (!reponse.ok) {
    const code = corps && corps.code;
    if (code === "42501" || reponse.status === 403) return { refus: 403 };
    return { erreur: `Lecture des inscriptions impossible (${reponse.status}).` };
  }
  return { donnees: corps };
}

/* Extrait un nombre de pages vues / visiteurs d'une ligne renvoyée par l'API Vercel,
   quel que soit le nom exact du champ. */
function nombre(ligne, noms) {
  for (const n of noms) {
    const v = ligne && ligne[n];
    if (typeof v === "number" && Number.isFinite(v)) return v;
    if (typeof v === "string" && v.trim() !== "" && Number.isFinite(Number(v))) return Number(v);
  }
  return null;
}

async function appelVercel(chemin, params, cle) {
  const url = new URL(`https://api.vercel.com${chemin}`);
  url.searchParams.set("projectId", VERCEL_PROJECT_ID);
  url.searchParams.set("teamId", VERCEL_TEAM_ID);
  for (const [k, v] of params) url.searchParams.append(k, v);
  const reponse = await fetch(url, { headers: { Authorization: `Bearer ${cle}` } });
  const texte = await reponse.text();
  let corps = null;
  try { corps = JSON.parse(texte); } catch (_e) { /* ignoré */ }
  return { statut: reponse.status, corps };
}

async function lireVercel(cle) {
  const maintenant = new Date();
  const fin = new Date(maintenant.getTime());
  const debutFenetre = jourUTC(new Date(maintenant.getTime() - (CONSERVATION_JOURS - 1) * 86400000));
  const debutMesure = new Date(`${DEBUT_MESURE_SCRIPT}T00:00:00Z`);
  const debut = debutFenetre > debutMesure ? debutFenetre : debutMesure;

  // Date d'activation de Web Analytics (si l'API la fournit).
  const projet = await appelVercel(`/v9/projects/${VERCEL_PROJECT_ID}`, [], cle);
  if (projet.statut === 401 || projet.statut === 403) {
    return { etat: "cle_refusee", message: "La clé Vercel est refusée (expirée, révoquée ou sans accès à l'équipe)." };
  }
  const wa = projet.corps && projet.corps.webAnalytics;
  const activeLe = wa && (wa.enabledAt || wa.enabled_at) ? new Date(wa.enabledAt || wa.enabled_at).toISOString() : null;

  // Pages vues et visiteurs par jour et par catégorie (/site, /menu, /demo).
  const essais = [
    [["by", "day"], ["by", "requestPath"]],
    [["by", JSON.stringify(["day", "requestPath"])]],
  ];
  let resultat = null;
  for (const groupes of essais) {
    const params = [...groupes, ["since", debut.toISOString()], ["until", fin.toISOString()], ["limit", "100"]];
    const r = await appelVercel("/v1/query/web-analytics/visits/aggregate", params, cle);
    if (r.statut === 200 && r.corps && Array.isArray(r.corps.data)) { resultat = r.corps; break; }
    if (r.statut === 400 && r.corps && r.corps.error && r.corps.error.code === "web_analytics_not_enabled") {
      return { etat: "non_active", message: "Web Analytics n'est pas activé sur le projet Vercel." };
    }
    if (r.statut !== 400) {
      return { etat: "erreur", message: `L'API Vercel a répondu ${r.statut}.` };
    }
  }
  if (!resultat) return { etat: "erreur", message: "Format de requête refusé par l'API Vercel." };

  const parJour = new Map();
  for (const ligne of resultat.data) {
    const t = ligne.timestamp || ligne.day || ligne.date;
    if (!t) continue;
    const jour = String(t).slice(0, 10);
    const chemin = String(ligne.requestPath || ligne.route || "/autre");
    const vues = nombre(ligne, ["pageviews", "pageViews", "views", "count", "total", "value"]) || 0;
    const visiteurs = nombre(ligne, ["visitors", "uniqueVisitors", "devices", "visitorCount"]);
    const j = parJour.get(jour) || { jour, visites: 0, visiteurs: 0, visiteurs_connus: true, site: 0, menus: 0, demo: 0 };
    j.visites += vues;
    if (visiteurs === null) j.visiteurs_connus = false; else j.visiteurs += visiteurs;
    if (chemin.startsWith("/menu")) j.menus += vues;
    else if (chemin.startsWith("/demo")) j.demo += vues;
    else j.site += vues;
    parJour.set(jour, j);
  }
  // Tous les jours de la fenêtre, y compris ceux sans visite (0 réel, pas inventé).
  const jours = [];
  for (let d = jourUTC(debut); d <= fin; d = new Date(d.getTime() + 86400000)) {
    const cleJour = iso(d);
    jours.push(parJour.get(cleJour) || { jour: cleJour, visites: 0, visiteurs: 0, visiteurs_connus: true, site: 0, menus: 0, demo: 0 });
  }
  return {
    etat: "ok",
    active_le: activeLe,
    debut_mesure: DEBUT_MESURE_SCRIPT,
    fenetre: { debut: iso(debut), fin: iso(fin), conservation_jours: CONSERVATION_JOURS },
    jours,
    lu_le: maintenant.toISOString(),
  };
}

module.exports = async function handler(req, res) {
  if (req.method !== "GET") return envoyer(res, 405, { ok: false, message: "Méthode non autorisée." });
  const entete = String(req.headers.authorization || "");
  const jeton = entete.startsWith("Bearer ") ? entete.slice(7).trim() : "";
  if (!jeton || jeton.length > 4096) return envoyer(res, 401, { ok: false, message: "Session requise." });

  try {
    // 1. Contrôle d'accès + inscriptions (une seule lecture SQL agrégée).
    const insc = await lireInscriptions(jeton);
    if (insc.refus === 401) return envoyer(res, 401, { ok: false, message: "Session expirée." });
    if (insc.refus === 403) return envoyer(res, 403, { ok: false, message: "Accès réservé à l'administration." });

    // 2. Fréquentation Vercel (cache mémoire 1 h ; « actualiser=1 » force une nouvelle lecture
    //    au plus une fois toutes les 5 minutes).
    const cle = process.env.VERCEL_ANALYTICS_TOKEN || "";
    let frequentation;
    if (!cle) {
      frequentation = { etat: "cle_absente", message: "La clé de lecture Vercel (VERCEL_ANALYTICS_TOKEN) n'est pas encore configurée." };
    } else {
      const forcer = String(req.query && req.query.actualiser) === "1";
      const age = cacheVercel ? Date.now() - (cacheVercel.expire - CACHE_MS) : Infinity;
      if (cacheVercel && cacheVercel.expire > Date.now() && !(forcer && age > 5 * 60 * 1000)) {
        frequentation = { ...cacheVercel.valeur, depuis_cache: true };
      } else {
        frequentation = await lireVercel(cle);
        if (frequentation.etat === "ok") cacheVercel = { expire: Date.now() + CACHE_MS, valeur: frequentation };
      }
    }

    return envoyer(res, 200, {
      ok: true,
      frequentation,
      inscriptions: insc.donnees || null,
      inscriptions_erreur: insc.erreur || null,
    });
  } catch (_e) {
    return envoyer(res, 500, { ok: false, message: "Statistiques momentanément indisponibles." });
  }
};
