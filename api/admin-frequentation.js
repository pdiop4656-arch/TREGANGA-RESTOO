/*
 * TerangaResto — « Statistiques et fréquentation » (administration).
 *
 * Fonction Vercel (Node, sans dépendance).
 *  1. Contrôle d'accès : appelle la fonction SQL en lecture seule
 *     tr_admin_frequentation_inscriptions avec le jeton de session de l'appelant
 *     (elle refuse tout non-administrateur). Cette même lecture agrégée fournit les
 *     inscriptions de comptes et de restaurants (une lecture SQL par chargement non mis en cache).
 *  2. Fréquentation : API officielle Vercel Web Analytics, avec la clé
 *     VERCEL_ANALYTICS_TOKEN qui reste côté serveur (jamais envoyée au navigateur,
 *     jamais dans GitHub).
 *  3. Économie : réponses Vercel mises en cache 1 h par période demandée ;
 *     « actualiser=1 » ne force une relecture qu'au plus une fois toutes les 5 minutes.
 *     Aucun rafraîchissement automatique. Aucune visite enregistrée dans Supabase.
 *
 * Paramètres GET : debut=AAAA-MM-JJ, fin=AAAA-MM-JJ (inclus, jours UTC = heure de Dakar),
 *                  comparer=precedente|annee|aucune, actualiser=1.
 *
 * Règle absolue : un jour que Vercel ne peut pas fournir (avant le début de la collecte,
 * ou au-delà des 31 derniers jours accessibles en offre Hobby) vaut null, jamais 0.
 */

const SUPABASE_URL = "https://nkbvzfdnhsyyjrwwtjfc.supabase.co";
// Clé publique (déjà présente dans le site) : elle ne donne aucun droit à elle seule.
const SUPABASE_PUBLISHABLE_KEY = "sb_publishable_l0CDdHRkWwB4diCv2w4nWQ_ATHWFi37";
const VERCEL_PROJECT_ID = "prj_t1fWHPdCKwK0tSDAgsJl6urZHzA0";
const VERCEL_TEAM_ID = "team_yyLMkl5e5buxWApC49S5qQT6";
// Mise en ligne du script de mesure filtré : aucune visite ne peut exister avant.
const DEBUT_MESURE_SCRIPT = "2026-12-01";
// Offre Hobby : l'API refuse toute requête au-delà des 31 derniers jours (aujourd'hui inclus).
const FENETRE_JOURS = 31;
// Offre Hobby : 50 000 événements Web Analytics inclus par mois, pour toute l'équipe Vercel.
const QUOTA_MENSUEL_HOBBY = 50000;
const CACHE_MS = 60 * 60 * 1000;
const RELECTURE_MIN_MS = 5 * 60 * 1000;
const PERIODE_MAX_JOURS = 366;

// Production : site et menus (domaines personnalisés compris). La démonstration n'existe que sur
// les prévisualisations Vercel (environnement « preview ») : seules ses pages /demo/... y sont comptées.
const CATEGORIES = {
  site: "environment eq 'production' and startswith(requestPath,'/site')",
  menus: "environment eq 'production' and startswith(requestPath,'/menu')",
  demo: "environment eq 'preview' and startswith(requestPath,'/demo')",
};
const FILTRE_PUBLIC = "environment eq 'production' or (environment eq 'preview' and startswith(requestPath,'/demo'))";
const FILTRE_QUOTA = "environment eq 'production' or environment eq 'preview' or environment eq 'development'";

const cache = new Map(); // cle -> { cree, valeur }
let cacheProjet = null; // { cree, valeur }

function envoyer(res, statut, corps) {
  res.statusCode = statut;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", "no-store, private");
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.end(JSON.stringify(corps));
}

/* ---------- dates (jours UTC ; Dakar = UTC+0 toute l'année) ---------- */
const JOUR_MS = 86400000;
function aujourdhui() { return new Date().toISOString().slice(0, 10); }
function versDate(j) { return new Date(`${j}T00:00:00Z`); }
function ajouter(j, n) { return new Date(versDate(j).getTime() + n * JOUR_MS).toISOString().slice(0, 10); }
function ecart(a, b) { return Math.round((versDate(b) - versDate(a)) / JOUR_MS); }
function jourValide(j) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(j || ""))) return false;
  const d = versDate(j);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === j;
}
function maxJ(a, b) { return a > b ? a : b; }
function minJ(a, b) { return a < b ? a : b; }
function lundi(j) { const d = versDate(j).getUTCDay(); return ajouter(j, -((d + 6) % 7)); }
function moinsUnAn(j) {
  const [a, m, d] = j.split("-").map(Number);
  const r = new Date(Date.UTC(a - 1, m - 1, d));
  if (r.getUTCMonth() !== m - 1) return new Date(Date.UTC(a - 1, m, 0)).toISOString().slice(0, 10); // 29 févr.
  return r.toISOString().slice(0, 10);
}

/* Partie d'une période réellement mesurable chez Vercel. */
function couverture(debut, fin, debutCollecte, finJour) {
  const debutFenetre = ajouter(finJour, -(FENETRE_JOURS - 1));
  const a = maxJ(debut, maxJ(debutCollecte, debutFenetre));
  const b = minJ(fin, finJour);
  if (a > b) {
    const raison = fin < debutCollecte ? "avant_collecte" : debut > finJour ? "futur" : "hors_fenetre";
    return { etat: "aucune", debut: null, fin: null, raison };
  }
  return { etat: a === debut && b === fin ? "complete" : "partielle", debut: a, fin: b,
    avant_collecte: debut < debutCollecte, hors_fenetre: debut < debutFenetre && debutCollecte < debutFenetre };
}

/* ---------- Supabase : contrôle d'accès + inscriptions ---------- */
async function lireInscriptions(jeton) {
  const reponse = await fetch(`${SUPABASE_URL}/rest/v1/rpc/tr_admin_frequentation_inscriptions`, {
    method: "POST",
    headers: { apikey: SUPABASE_PUBLISHABLE_KEY, Authorization: `Bearer ${jeton}`, "Content-Type": "application/json" },
    body: "{}",
  });
  const texte = await reponse.text();
  let corps = null;
  try { corps = JSON.parse(texte); } catch (_e) { /* réponse non JSON */ }
  if (reponse.status === 401) return { refus: 401 };
  if (!reponse.ok) {
    if ((corps && corps.code === "42501") || reponse.status === 403) return { refus: 403 };
    return { erreur: `Lecture des inscriptions impossible (${reponse.status}).` };
  }
  return { donnees: corps };
}

/* ---------- Vercel ---------- */
function nombre(ligne, noms) {
  for (const n of noms) {
    const v = ligne && ligne[n];
    if (typeof v === "number" && Number.isFinite(v)) return v;
    if (typeof v === "string" && v.trim() !== "" && Number.isFinite(Number(v))) return Number(v);
  }
  return null;
}
const VUES = ["pageviews", "pageViews", "views", "count", "total"];
const VISITEURS = ["visitors", "uniqueVisitors", "devices"];

class ErreurVercel extends Error {
  constructor(etat, message) { super(message); this.etat = etat; }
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
  if (reponse.status === 401 || reponse.status === 403) {
    throw new ErreurVercel("cle_refusee", "La clé Vercel est refusée (expirée, révoquée ou sans accès à l'équipe).");
  }
  if (reponse.status === 429) throw new ErreurVercel("limite", "Vercel limite momentanément le nombre de requêtes. Réessayez dans quelques minutes.");
  const code = corps && corps.error && corps.error.code;
  if (code === "web_analytics_not_enabled") throw new ErreurVercel("non_active", "Web Analytics n'est pas activé sur le projet Vercel.");
  if (reponse.status !== 200 || !corps) {
    const detail = corps && corps.error && corps.error.message ? ` : ${String(corps.error.message).slice(0, 160)}` : "";
    throw new ErreurVercel("erreur", `L'API Vercel a répondu ${reponse.status}${detail}.`);
  }
  return corps;
}

async function compter(cle, a, b, filtre) {
  // Dates seules : l'API compte alors des journées entières, fin incluse (vérifié sur l'API réelle).
  const p = [["since", a], ["until", b]];
  if (filtre) p.push(["filter", filtre]);
  const c = await appelVercel("/v1/query/web-analytics/visits/count", p, cle);
  return { visites: nombre(c.data, VUES) ?? 0, visiteurs: nombre(c.data, VISITEURS) };
}

async function agreger(cle, a, b, by, filtre, limite) {
  // Vercel arrondit « until » selon la granularité de la requête : avec une date seule, un
  // regroupement par jour couvre la journée entière, mais un regroupement par dimension
  // (page, pays…) passe à l'heure et ne couvrirait que la première heure. On donne donc des
  // bornes horodatées explicites pour les dimensions (vérifié sur l'API réelle).
  const temps = ["hour", "day", "week", "month", "year"].includes(by);
  const p = [["since", temps ? a : `${a}T00:00:00.000Z`], ["until", temps ? b : `${b}T23:59:59.999Z`], ["by", by]];
  if (limite) p.push(["limit", String(limite)]);
  if (filtre) p.push(["filter", filtre]);
  const c = await appelVercel("/v1/query/web-analytics/visits/aggregate", p, cle);
  return Array.isArray(c.data) ? c.data : [];
}

async function lireProjet(cle) {
  if (cacheProjet && Date.now() - cacheProjet.cree < CACHE_MS) return cacheProjet.valeur;
  const projet = await appelVercel(`/v9/projects/${VERCEL_PROJECT_ID}`, [], cle);
  const wa = projet && projet.webAnalytics;
  const brut = wa && (wa.enabledAt || wa.enabled_at);
  const valeur = { active_le: brut ? new Date(brut).toISOString() : null, active: !!wa && !wa.disabledAt };
  cacheProjet = { cree: Date.now(), valeur };
  return valeur;
}

/* Chemin mesuré -> catégorie, domaine, restaurant (voir le bloc de mesure dans index.html). */
function decrireChemin(chemin) {
  const s = String(chemin || "");
  if (s === "Others" || s === "others") return { categorie: "autres", domaine: null, restaurant: null, regroupe: true };
  const parts = s.split("/").filter(Boolean);
  const categorie = parts[0] === "site" ? "site" : parts[0] === "menu" ? "menus" : parts[0] === "demo" ? "demo" : "autres";
  if (categorie === "demo") return { categorie, domaine: "prévisualisation Vercel (démo)", restaurant: null, demo: parts[1] || null, regroupe: false };
  const domaine = parts[1] && /^[a-z0-9.-]{1,253}$/.test(parts[1]) ? parts[1] : null;
  const restaurant = categorie === "menus" && parts[2] ? parts[2] : null;
  return { categorie, domaine, restaurant, regroupe: false };
}

function lignesDimension(rows, champ) {
  return rows.map((l) => ({
    valeur: l[champ] === undefined || l[champ] === null || l[champ] === "" ? "(inconnu)" : String(l[champ]),
    visites: nombre(l, VUES) ?? 0,
    visiteurs: nombre(l, VISITEURS),
  })).sort((x, y) => y.visites - x.visites);
}

async function lireTotaux(cle, cov) {
  if (cov.etat === "aucune") return null;
  const [total, site, menus, demo] = await Promise.all([
    compter(cle, cov.debut, cov.fin, FILTRE_PUBLIC),
    compter(cle, cov.debut, cov.fin, CATEGORIES.site),
    compter(cle, cov.debut, cov.fin, CATEGORIES.menus),
    compter(cle, cov.debut, cov.fin, CATEGORIES.demo),
  ]);
  return { ...total, site, menus, demo };
}

async function lirePeriode(cle, debut, fin, comparer, debutCollecte) {
  const finJour = aujourdhui();
  const cov = couverture(debut, fin, debutCollecte, finJour);
  const resultat = { debut, fin, couverture: cov, totaux: null, serie: [], pages: [], domaines: [], referents: [], pays: [], appareils: [], navigateurs: [], systemes: [], comparaison: null };

  if (cov.etat !== "aucune") {
    const [totaux, sTotal, sSite, sMenus, sDemo, pages, referents, pays, appareils, navigateurs, systemes] = await Promise.all([
      lireTotaux(cle, cov),
      agreger(cle, cov.debut, cov.fin, "day", FILTRE_PUBLIC),
      agreger(cle, cov.debut, cov.fin, "day", CATEGORIES.site),
      agreger(cle, cov.debut, cov.fin, "day", CATEGORIES.menus),
      agreger(cle, cov.debut, cov.fin, "day", CATEGORIES.demo),
      agreger(cle, cov.debut, cov.fin, "requestPath", FILTRE_PUBLIC, 100),
      agreger(cle, cov.debut, cov.fin, "referrerHostname", FILTRE_PUBLIC, 20),
      agreger(cle, cov.debut, cov.fin, "country", FILTRE_PUBLIC, 20),
      agreger(cle, cov.debut, cov.fin, "deviceType", FILTRE_PUBLIC, 10),
      agreger(cle, cov.debut, cov.fin, "browserName", FILTRE_PUBLIC, 15),
      agreger(cle, cov.debut, cov.fin, "osName", FILTRE_PUBLIC, 15),
    ]);
    resultat.totaux = totaux;
    const parJour = (rows) => {
      const m = new Map();
      for (const l of rows) {
        const t = l.timestamp || l.day || l.date;
        if (!t) continue;
        const j = String(t).slice(0, 10);
        const prev = m.get(j) || { visites: 0, visiteurs: 0, visiteursConnus: true };
        prev.visites += nombre(l, VUES) ?? 0;
        const v = nombre(l, VISITEURS);
        if (v === null) prev.visiteursConnus = false; else prev.visiteurs += v;
        m.set(j, prev);
      }
      return m;
    };
    const mT = parJour(sTotal), mS = parJour(sSite), mM = parJour(sMenus), mD = parJour(sDemo);
    for (let j = debut; j <= fin; j = ajouter(j, 1)) {
      const mesure = j >= cov.debut && j <= cov.fin;
      if (!mesure) { resultat.serie.push({ jour: j, mesure: false, visites: null, visiteurs: null, site: null, menus: null, demo: null }); continue; }
      const t = mT.get(j);
      resultat.serie.push({
        jour: j, mesure: true, en_cours: j === finJour,
        visites: t ? t.visites : 0,
        visiteurs: t ? (t.visiteursConnus ? t.visiteurs : null) : 0,
        site: (mS.get(j) || { visites: 0 }).visites,
        menus: (mM.get(j) || { visites: 0 }).visites,
        demo: (mD.get(j) || { visites: 0 }).visites,
      });
    }
    // Pages et domaines (les chemins mesurés encodent catégorie, domaine et restaurant).
    resultat.pages = pages.map((l) => {
      const chemin = String(l.requestPath ?? "(inconnu)");
      return { chemin, ...decrireChemin(chemin), visites: nombre(l, VUES) ?? 0, visiteurs: nombre(l, VISITEURS) };
    }).sort((x, y) => y.visites - x.visites);
    const dom = new Map();
    for (const p of resultat.pages) {
      if (p.regroupe) continue;
      const cleD = `${p.domaine || "(non précisé — ancienne mesure)"}|${p.categorie}`;
      const d = dom.get(cleD) || { domaine: p.domaine || "(non précisé — ancienne mesure)", categorie: p.categorie, visites: 0 };
      d.visites += p.visites;
      dom.set(cleD, d);
    }
    resultat.domaines = [...dom.values()].sort((x, y) => y.visites - x.visites);
    resultat.pages_regroupees = resultat.pages.some((p) => p.regroupe);
    resultat.referents = lignesDimension(referents, "referrerHostname");
    resultat.pays = lignesDimension(pays, "country");
    resultat.appareils = lignesDimension(appareils, "deviceType");
    resultat.navigateurs = lignesDimension(navigateurs, "browserName");
    resultat.systemes = lignesDimension(systemes, "osName");
  }

  if (comparer !== "aucune") {
    const n = ecart(debut, fin);
    const cDebut = comparer === "annee" ? moinsUnAn(debut) : ajouter(debut, -(n + 1));
    const cFin = comparer === "annee" ? moinsUnAn(fin) : ajouter(debut, -1);
    const cCov = couverture(cDebut, cFin, debutCollecte, finJour);
    const t = cCov.etat === "aucune" ? null : await compter(cle, cCov.debut, cCov.fin, FILTRE_PUBLIC);
    resultat.comparaison = { mode: comparer, debut: cDebut, fin: cFin, couverture: cCov, totaux: t };
  }
  return resultat;
}

/* Repères fixes (aujourd'hui, hier, semaine, mois, année) + consommation du mois. */
async function lireReperes(cle, debutCollecte) {
  const j = aujourdhui();
  const defs = {
    aujourdhui: [j, j],
    hier: [ajouter(j, -1), ajouter(j, -1)],
    semaine: [lundi(j), j],
    mois: [`${j.slice(0, 7)}-01`, j],
    annee: [`${j.slice(0, 4)}-01-01`, j],
  };
  const sortie = {};
  await Promise.all(Object.entries(defs).map(async ([nom, [a, b]]) => {
    const cov = couverture(a, b, debutCollecte, j);
    const t = cov.etat === "aucune" ? null : await compter(cle, cov.debut, cov.fin, FILTRE_PUBLIC);
    const jours = cov.etat === "aucune" ? 0 : ecart(cov.debut, cov.fin) + 1;
    sortie[nom] = { debut: a, fin: b, couverture: cov, visites: t ? t.visites : null, visiteurs: t ? t.visiteurs : null,
      moyenne_jour: t && jours ? Math.round((t.visites / jours) * 10) / 10 : null };
  }));
  // Consommation : pages vues du projet depuis le 1er du mois, tous environnements confondus
  // (1 page vue = 1 événement ; aucun événement personnalisé n'est envoyé). Le quota Hobby est
  // partagé par toute l'équipe Vercel.
  const mois = sortie.mois;
  const tousEnv = mois.couverture.etat === "aucune" ? null : await compter(cle, mois.couverture.debut, mois.couverture.fin, FILTRE_QUOTA);
  const moisComplet = mois.couverture.etat !== "aucune" && mois.couverture.debut === mois.debut;
  sortie.quota = {
    mois: j.slice(0, 7),
    evenements_projet: tousEnv ? tousEnv.visites : null,
    mesure_depuis: mois.couverture.debut,
    mois_complet: moisComplet,
    limite_hobby: QUOTA_MENSUEL_HOBBY,
    pourcentage: !tousEnv ? null : Math.round((tousEnv.visites / QUOTA_MENSUEL_HOBBY) * 1000) / 10,
  };
  return sortie;
}

async function enCache(cle, forcer, calcul) {
  const c = cache.get(cle);
  const age = c ? Date.now() - c.cree : Infinity;
  if (c && age < CACHE_MS && !(forcer && age > RELECTURE_MIN_MS)) return { ...c.valeur, depuis_cache: true, lu_le: c.valeur.lu_le };
  const valeur = { ...(await calcul()), lu_le: new Date().toISOString() };
  cache.set(cle, { cree: Date.now(), valeur });
  if (cache.size > 60) cache.delete(cache.keys().next().value); // borne mémoire
  return { ...valeur, depuis_cache: false };
}

function lireParametres(q) {
  const auj = aujourdhui();
  let fin = q && q.fin !== undefined ? String(q.fin) : auj;
  let debut = q && q.debut !== undefined ? String(q.debut) : ajouter(auj, -6);
  if (!jourValide(debut) || !jourValide(fin)) return { erreur: "Dates invalides (format attendu AAAA-MM-JJ)." };
  if (debut > fin) return { erreur: "La date de début doit précéder la date de fin." };
  if (debut < "2020-01-01") return { erreur: "Date de début trop ancienne." };
  if (fin > auj) fin = auj;
  if (debut > fin) return { erreur: "La période demandée est dans le futur." };
  if (ecart(debut, fin) + 1 > PERIODE_MAX_JOURS) return { erreur: `La période ne peut pas dépasser ${PERIODE_MAX_JOURS} jours.` };
  const comparer = ["precedente", "annee", "aucune"].includes(String(q && q.comparer)) ? String(q.comparer) : "precedente";
  return { debut, fin, comparer, forcer: String(q && q.actualiser) === "1" };
}

module.exports = async function handler(req, res) {
  if (req.method !== "GET") return envoyer(res, 405, { ok: false, message: "Méthode non autorisée." });
  const entete = String(req.headers.authorization || "");
  const jeton = entete.startsWith("Bearer ") ? entete.slice(7).trim() : "";
  if (!jeton || jeton.length > 4096) return envoyer(res, 401, { ok: false, message: "Session requise." });

  const params = lireParametres(req.query || {});
  if (params.erreur) return envoyer(res, 400, { ok: false, message: params.erreur });

  try {
    const insc = await lireInscriptions(jeton);
    if (insc.refus === 401) return envoyer(res, 401, { ok: false, message: "Session expirée." });
    if (insc.refus === 403) return envoyer(res, 403, { ok: false, message: "Accès réservé à l'administration." });

    const cle = process.env.VERCEL_ANALYTICS_TOKEN || "";
    let vercel;
    if (!cle) {
      vercel = { etat: "cle_absente", message: "La clé de lecture Vercel (VERCEL_ANALYTICS_TOKEN) n'est pas encore configurée côté serveur." };
    } else {
      try {
        const projet = await lireProjet(cle);
        const activeJour = projet.active_le ? projet.active_le.slice(0, 10) : null;
        const debutCollecte = maxJ(DEBUT_MESURE_SCRIPT, activeJour || DEBUT_MESURE_SCRIPT);
        const jour = aujourdhui();
        const [periode, reperes] = await Promise.all([
          enCache(`p|${params.debut}|${params.fin}|${params.comparer}|${jour}`, params.forcer,
            () => lirePeriode(cle, params.debut, params.fin, params.comparer, debutCollecte)),
          enCache(`r|${jour}`, params.forcer, () => lireReperes(cle, debutCollecte)),
        ]);
        vercel = {
          etat: "ok",
          active_le: projet.active_le,
          debut_collecte: debutCollecte,
          fenetre: { debut: ajouter(jour, -(FENETRE_JOURS - 1)), fin: jour, jours: FENETRE_JOURS },
          periode, reperes,
          lu_le: periode.lu_le < reperes.lu_le ? periode.lu_le : reperes.lu_le,
          depuis_cache: periode.depuis_cache && reperes.depuis_cache,
        };
      } catch (e) {
        if (e instanceof ErreurVercel) vercel = { etat: e.etat, message: e.message };
        else throw e;
      }
    }
    return envoyer(res, 200, {
      ok: true,
      genere_le: new Date().toISOString(),
      demande: { debut: params.debut, fin: params.fin, comparer: params.comparer },
      vercel,
      inscriptions: insc.donnees || null,
      inscriptions_erreur: insc.erreur || null,
    });
  } catch (_e) {
    return envoyer(res, 500, { ok: false, message: "Statistiques momentanément indisponibles." });
  }
};

// Exposé uniquement pour les tests locaux.
module.exports._interne = { couverture, decrireChemin, moinsUnAn, lundi, lireParametres };
