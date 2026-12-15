// TerangaResto — recherche-domaines (v46, 15/12/2026)
//
// Recherche la disponibilité d'un nom sur une liste d'extensions, par lots de 20, auprès de NameSilo.
// Corrections de fiabilité (diagnostic en production du 15/12/2026) :
//  * NameSilo répond parfois HTTP 503 (page non JSON) lorsque plusieurs recherches arrivent en même
//    temps. Avant : renvoyé au navigateur en 400 (« requête invalide ») → message générique
//    « Edge Function returned a non-2xx status code ». Désormais : jusqu'à 3 tentatives avec attente
//    progressive (opération en lecture seule, donc sans risque de doublon), puis 503
//    FOURNISSEUR_INDISPONIBLE explicite si le fournisseur reste indisponible.
//  * Grille tarifaire (getPrices, réponse volumineuse) mise en cache 6 h au lieu d'être redemandée à
//    chaque lot.
//  * Statuts HTTP exacts : 400 validation, 401 session, 500 configuration, 502 réponse invalide du
//    fournisseur, 503 indisponibilité temporaire. Une indisponibilité n'est JAMAIS présentée comme
//    « domaine déjà enregistré » : un lot dont la disponibilité est inconnue échoue explicitement.
//  * Chaque réponse porte une référence de corrélation, reprise dans le journal de la fonction.
// Aucun secret n'est journalisé (la clé NameSilo n'apparaît jamais dans les journaux ni les réponses).
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL") ?? "";
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
const NAMESILO_API_KEY = Deno.env.get("NAMESILO_API_KEY") ?? "";
const NAMESILO_BASE_URL = (Deno.env.get("NAMESILO_BASE_URL") || "https://www.namesilo.com/api").replace(/\/+$/, "");
const XOF_PER_USD = Number(Deno.env.get("NAMESILO_XOF_PER_USD") || "600");
const MARGE_XOF = 2000;
const LIMITE_CADEAU_XOF = 10000;
const BATCH_SIZE = 20;
const TLD_PRIORITAIRES = ["com", "sn", "net", "org", "co", "info", "biz", "online", "site", "store", "shop", "tech", "pro", "xyz", "club", "live", "app", "dev", "me", "io"];
const DELAI_APPEL_MS = 10000;
const TENTATIVES = 3;
const ATTENTES_MS = [400, 1200];
const CACHE_PRIX_MS = 6 * 3600 * 1000;

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

class ErreurService extends Error {
  constructor(public statut: number, public code: string, message: string, public technique = "", public reessaiApresS: number | null = null) { super(message); }
}

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json; charset=utf-8" } });
}
function journal(ref: string, evt: string, data: Record<string, unknown> = {}) {
  console.log(JSON.stringify({ fonction: "recherche-domaines", ref, evt, ...data }));
}

function normaliserNom(value: string) {
  let name = String(value || "").trim().toLowerCase().replace(/^https?:\/\//, "").replace(/^www\./, "").split("/")[0].split("?")[0].split("#")[0];
  if (name.includes(".")) name = name.split(".")[0];
  if (!/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(name)) {
    throw new ErreurService(400, "NOM_INVALIDE", "Nom de domaine invalide : utilisez uniquement des lettres, des chiffres et des tirets (sans tiret au début ni à la fin).");
  }
  return name;
}

const attendre = (ms: number) => new Promise((ok) => setTimeout(ok, ms));

// Un seul appel NameSilo, classé : succès, erreur temporaire (réessayable) ou erreur définitive.
async function appelNamesilo(operation: string, params: Record<string, string>) {
  const query = new URLSearchParams({ version: "1", type: "json", key: NAMESILO_API_KEY, ...params });
  const controller = new AbortController();
  const minuteur = setTimeout(() => controller.abort(), DELAI_APPEL_MS);
  let response: Response;
  try {
    response = await fetch(`${NAMESILO_BASE_URL}/${operation}?${query}`, { method: "GET", headers: { Accept: "application/json" }, signal: controller.signal });
  } catch (e) {
    const delai = e instanceof DOMException && e.name === "AbortError";
    throw Object.assign(new ErreurService(503, delai ? "FOURNISSEUR_DELAI" : "FOURNISSEUR_RESEAU", "Le fournisseur de domaines ne répond pas pour le moment.", delai ? `délai de ${DELAI_APPEL_MS} ms dépassé` : String((e as Error)?.message || e), 5), { reessayable: true });
  } finally { clearTimeout(minuteur); }
  const raw = await response.text().catch(() => "");
  if (response.status === 429 || response.status >= 500) {
    throw Object.assign(new ErreurService(503, "FOURNISSEUR_INDISPONIBLE", "Le fournisseur de domaines est momentanément surchargé.", `HTTP ${response.status}`, 5), { reessayable: true });
  }
  let data: any = null;
  try { data = raw ? JSON.parse(raw) : null; } catch {
    throw Object.assign(new ErreurService(502, "FOURNISSEUR_REPONSE_INVALIDE", "Le fournisseur de domaines a renvoyé une réponse illisible.", `HTTP ${response.status}, réponse non JSON`), { reessayable: true });
  }
  const code = String(data?.reply?.code ?? "");
  if (code === "300") return data;
  const detail = String(data?.reply?.detail || data?.reply?.message || `HTTP ${response.status}`).slice(0, 200);
  // Codes NameSilo 110-115 : clé, compte ou adresse IP non autorisés → configuration.
  if (/^11\d$/.test(code)) throw new ErreurService(500, "CONFIGURATION_FOURNISSEUR", "La recherche de domaines est mal configurée. L'équipe technique doit vérifier le compte NameSilo.", `NameSilo ${code} : ${detail}`);
  // Codes de limitation ou d'indisponibilité côté fournisseur.
  if (/^(10[1-9]|200|26[0-9])$/.test(code) && /limit|busy|try again|temporar|maintenance/i.test(detail)) {
    throw Object.assign(new ErreurService(503, "FOURNISSEUR_INDISPONIBLE", "Le fournisseur de domaines est momentanément indisponible.", `NameSilo ${code} : ${detail}`, 10), { reessayable: true });
  }
  throw new ErreurService(502, "FOURNISSEUR_ERREUR", "Le fournisseur de domaines a refusé la vérification.", `NameSilo ${code || "?"} : ${detail}`);
}

// Nouvelles tentatives contrôlées : uniquement pour les erreurs temporaires, sur une opération en lecture seule.
async function namesilo(ref: string, operation: string, params: Record<string, string> = {}) {
  let derniere: unknown = null;
  for (let i = 0; i < TENTATIVES; i++) {
    const t0 = Date.now();
    try {
      const d = await appelNamesilo(operation, params);
      if (i > 0) journal(ref, "fournisseur_retabli", { operation, tentative: i + 1 });
      return d;
    } catch (e) {
      derniere = e;
      const err = e as ErreurService & { reessayable?: boolean };
      journal(ref, "fournisseur_echec", { operation, tentative: i + 1, code: err.code, technique: err.technique, ms: Date.now() - t0 });
      if (!err.reessayable || i === TENTATIVES - 1) break;
      await attendre(ATTENTES_MS[i] + Math.floor(Math.random() * 300));
    }
  }
  throw derniere;
}

// Grille tarifaire mise en cache dans l'instance (6 h) : réponse volumineuse, inutile à chaque lot.
let cachePrix: { le: number; prix: Map<string, number> } | null = null;
function extrairePrix(reply: any) {
  const prices = new Map<string, number>();
  for (const [tld, value] of Object.entries(reply || {})) {
    const price = Number((value as any)?.registration);
    if (Number.isFinite(price) && price > 0) prices.set(String(tld).toLowerCase().replace(/^\./, ""), price);
  }
  return prices;
}
async function grillePrix(ref: string) {
  if (cachePrix && Date.now() - cachePrix.le < CACHE_PRIX_MS) return cachePrix.prix;
  try {
    const r = await namesilo(ref, "getPrices");
    const prix = extrairePrix(r?.reply);
    if (prix.size) cachePrix = { le: Date.now(), prix };
    return prix;
  } catch (e) {
    journal(ref, "grille_prix_indisponible", { code: (e as ErreurService).code });
    return cachePrix?.prix ?? new Map<string, number>();
  }
}
function construireTlds(prices: Map<string, number>) {
  const disponibles = Array.from(prices.keys());
  if (!disponibles.length) return [...TLD_PRIORITAIRES];
  return [...TLD_PRIORITAIRES.filter((t) => disponibles.includes(t)), ...disponibles.filter((t) => !TLD_PRIORITAIRES.includes(t))].slice(0, 100);
}

function parcourir(node: any, output: any[], etat: "disponible" | "pris" | "invalide") {
  if (node == null) return;
  if (Array.isArray(node)) { for (const item of node) parcourir(item, output, etat); return; }
  if (typeof node !== "object") { if (typeof node === "string" && node.includes(".")) output.push({ domain: node.toLowerCase(), etat, priceUsd: null }); return; }
  const domain = node.domain ?? node.name ?? null;
  if (typeof domain === "string" && domain.includes(".")) {
    const rawPrice = node.price ?? node.registration ?? node.cost ?? null;
    const priceUsd = rawPrice == null ? null : Number(rawPrice);
    output.push({ domain: domain.toLowerCase(), etat, priceUsd: Number.isFinite(priceUsd) ? priceUsd : null });
  }
  for (const value of Object.values(node)) if (value && typeof value === "object") parcourir(value, output, etat);
}

Deno.serve(async (request) => {
  if (request.method === "OPTIONS") return new Response("ok", { status: 200, headers: cors });
  const ref = crypto.randomUUID().replace(/-/g, "").slice(0, 10).toUpperCase();
  const debut = Date.now();
  const erreur = (e: ErreurService) => {
    journal(ref, "erreur", { statut: e.statut, code: e.code, technique: e.technique || e.message, ms: Date.now() - debut });
    return json({ ok: false, error: e.message, code: e.code, reference: ref, ...(e.reessaiApresS ? { retry_after_s: e.reessaiApresS } : {}) }, e.statut);
  };
  if (request.method !== "POST") return erreur(new ErreurService(405, "METHODE", "Méthode non autorisée."));
  try {
    if (!NAMESILO_API_KEY || !SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) throw new ErreurService(500, "CONFIGURATION_MANQUANTE", "La recherche de domaines n'est pas configurée.", "secret absent");

    const authorization = request.headers.get("Authorization");
    if (!authorization) throw new ErreurService(401, "SESSION_ABSENTE", "Authentification requise.");
    const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, { global: { headers: { Authorization: authorization } }, auth: { persistSession: false } });
    const { data: { user }, error: userError } = await supabase.auth.getUser();
    if (userError || !user) {
      const st = Number((userError as any)?.status || 0);
      if (userError && st && st < 500 && st !== 429) throw new ErreurService(401, "SESSION_INVALIDE", "Session invalide ou expirée.", userError.message);
      if (userError) throw new ErreurService(503, "AUTH_INDISPONIBLE", "La vérification de session est momentanément indisponible.", userError.message, 3);
      throw new ErreurService(401, "SESSION_INVALIDE", "Session invalide ou expirée.");
    }

    let body: any;
    try { body = await request.json(); } catch { throw new ErreurService(400, "JSON_INVALIDE", "Requête JSON invalide."); }
    const name = normaliserNom(String(body?.domain || body?.query || ""));
    const requested = Number(body?.batch ?? 0);
    const batch = Number.isFinite(requested) && requested >= 0 ? Math.floor(requested) : 0;

    let tlds: string[];
    if (Array.isArray(body?.tlds) && body.tlds.length) {
      tlds = body.tlds.map((t: any) => String(t).toLowerCase().replace(/^\./, "")).filter((t: string) => /^[a-z0-9-]{2,24}$/.test(t)).slice(0, 100);
    } else tlds = construireTlds(await grillePrix(ref));

    const start = batch * BATCH_SIZE;
    const currentTlds = tlds.slice(start, start + BATCH_SIZE);
    if (!currentTlds.length) return json({ ok: true, results: [], pris: [], batch, next_batch: null, has_more: false, done: true, tlds, reference: ref });
    const domains = currentTlds.map((t) => `${name}.${t}`);

    const reponse = await namesilo(ref, "checkRegisterAvailability", { domains: domains.join(",") });
    const reply = reponse?.reply ?? reponse;
    const rows: any[] = [];
    parcourir(reply?.available, rows, "disponible");
    parcourir(reply?.unavailable, rows, "pris");
    parcourir(reply?.invalid, rows, "invalide");
    const etat = new Map<string, { etat: string; priceUsd: number | null }>();
    for (const r of rows) if (!etat.has(r.domain)) etat.set(r.domain, { etat: r.etat, priceUsd: r.priceUsd });
    // Si le fournisseur n'a rien dit d'aucun domaine du lot, la disponibilité est inconnue : on échoue
    // explicitement plutôt que d'afficher à tort « aucun domaine disponible ».
    if (!domains.some((d) => etat.has(d))) throw new ErreurService(502, "FOURNISSEUR_REPONSE_INCOMPLETE", "Le fournisseur de domaines n'a pas renvoyé de résultat exploitable.", "aucun domaine du lot dans la réponse");

    const prixCache = domains.some((d) => etat.get(d)?.etat === "disponible" && etat.get(d)?.priceUsd == null) ? await grillePrix(ref) : new Map<string, number>();
    const results = domains.map((domain) => {
      const tld = domain.slice(domain.indexOf(".") + 1);
      const row = etat.get(domain);
      const providerUsd = row?.priceUsd ?? prixCache.get(tld) ?? null;
      const providerXof = providerUsd === null ? null : Math.round(providerUsd * XOF_PER_USD);
      return { domain, available: row?.etat === "disponible", customer_price_xof: providerXof === null ? null : providerXof + MARGE_XOF,
        gift_eligible: row?.etat === "disponible" && providerXof !== null && providerXof <= LIMITE_CADEAU_XOF };
    }).filter((x) => x.available);
    if (batch === 0) { const i = results.findIndex((x) => x.domain === `${name}.com`); if (i > 0) results.unshift(results.splice(i, 1)[0]); }
    const pris = domains.filter((d) => etat.get(d)?.etat === "pris");
    const inconnus = domains.filter((d) => !etat.has(d));
    const nextBatch = start + BATCH_SIZE < tlds.length ? batch + 1 : null;
    journal(ref, "fin", { batch, disponibles: results.length, pris: pris.length, inconnus: inconnus.length, ms: Date.now() - debut });
    return json({ ok: true, results, pris, inconnus, batch, next_batch: nextBatch, has_more: nextBatch !== null, done: nextBatch === null, tlds, reference: ref });
  } catch (e) {
    if (e instanceof ErreurService) return erreur(e);
    return erreur(new ErreurService(500, "ERREUR_INTERNE", "Une erreur inattendue s'est produite pendant la recherche.", String((e as Error)?.message || e).slice(0, 300)));
  }
});
