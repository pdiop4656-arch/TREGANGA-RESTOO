// ============================================================
// paytech-theme-checkout — démarre le paiement PayTech d'un THÈME payant.
// ============================================================
// Séparé de paytech-checkout (abonnements) : n'écrit jamais dans payments.
//  1. tr_theme_paiement_preparer est appelé AVEC LE JETON DU GESTIONNAIRE (droits vérifiés en base :
//     membre du restaurant, permission Paiements, thème publié et vendable, prix serveur, double clic).
//  2. Demande PayTech avec le montant enregistré en base (jamais celui du navigateur).
//  3. Le droit n'est accordé que par paytech-theme-webhook après une IPN authentifiée.
// Secrets : PAYTECH_API_KEY, PAYTECH_API_SECRET, PAYTECH_ENV, SITE_URL (facultatif).
// ============================================================
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const API_KEY = (Deno.env.get("PAYTECH_API_KEY") ?? "").trim();
const API_SECRET = (Deno.env.get("PAYTECH_API_SECRET") ?? "").trim();
const ENV = (Deno.env.get("PAYTECH_ENV") ?? "prod").trim().toLowerCase();
const SITE = (Deno.env.get("SITE_URL") ?? "https://terangaresto.com").trim().replace(/\/+$/, "");
const URL_SUPABASE = (Deno.env.get("SUPABASE_URL") ?? "").trim();
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function clePublique(): string {
  const a = (Deno.env.get("SUPABASE_ANON_KEY") ?? "").trim();
  if (a) return a;
  try {
    const o = JSON.parse(Deno.env.get("SUPABASE_PUBLISHABLE_KEYS") ?? "{}") as Record<string, unknown>;
    if (typeof o.default === "string") return o.default;
    const c = Object.values(o).find((v) => typeof v === "string");
    return typeof c === "string" ? c : "";
  } catch { return ""; }
}
function clePrivilegiee(): string {
  const a = (Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "").trim();
  if (a) return a;
  const b = (Deno.env.get("SUPABASE_SECRET_KEY") ?? "").trim();
  if (b) return b;
  try {
    const o = JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS") ?? "{}") as Record<string, unknown>;
    if (typeof o.default === "string") return o.default;
    const c = Object.values(o).find((v) => typeof v === "string" && v.startsWith("sb_secret_"));
    return typeof c === "string" ? c : "";
  } catch { return ""; }
}
const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const json = (corps: unknown, statut = 200) =>
  new Response(JSON.stringify(corps), { status: statut, headers: { ...cors, "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" } });
const urlSure = (v: unknown) => { try { const u = new URL(String(v ?? "").trim()); return u.protocol === "https:"; } catch { return false; } };

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "Méthode non autorisée." }, 405);
  const jeton = (req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "").trim();
  if (!jeton) return json({ error: "Connexion requise." }, 401);
  const CLE_PUB = clePublique(), CLE = clePrivilegiee();
  if (!URL_SUPABASE || !CLE_PUB || !CLE) return json({ error: "Configuration serveur incomplète." }, 500);

  let corps: Record<string, unknown> = {};
  try { corps = await req.json(); } catch { return json({ error: "Requête invalide." }, 400); }
  const restaurant = String(corps.restaurant_id ?? ""), theme = String(corps.theme_id ?? "");
  if (!UUID.test(restaurant) || !UUID.test(theme)) return json({ error: "Restaurant ou thème invalide." }, 400);

  // 1. Préparation sous l'identité du gestionnaire (toutes les vérifications de droits sont en base).
  const utilisateur = createClient(URL_SUPABASE, CLE_PUB, { global: { headers: { Authorization: `Bearer ${jeton}` } }, auth: { persistSession: false, autoRefreshToken: false } });
  const { data: prep, error: errPrep } = await utilisateur.rpc("tr_theme_paiement_preparer", { p_restaurant: restaurant, p_theme: theme });
  if (errPrep) return json({ error: errPrep.message || "Paiement impossible.", code: errPrep.code }, errPrep.code === "42501" ? 403 : 409);
  const d = prep as Record<string, unknown>;
  if (d.deja_achete) return json({ etat: "deja_achete" });
  if (d.reprise && urlSure(d.redirect_url)) return json({ etat: "redirection", redirect_url: d.redirect_url, ref: d.ref_commande, reprise: true });

  const ref = String(d.ref_commande), montant = Number(d.montant_fcfa);
  const service = createClient(URL_SUPABASE, CLE, { auth: { persistSession: false, autoRefreshToken: false } });
  const noter = (etat: string, token: string | null, url: string | null, erreur: string | null) =>
    service.rpc("tr_theme_paiement_demande", { p_ref: ref, p_etat: etat, p_token: token, p_redirect: url, p_erreur: erreur });
  if (!API_KEY || !API_SECRET) { await noter("rejete", null, null, "configuration"); return json({ error: "Paiement en ligne momentanément indisponible." }, 503); }

  // 2. Demande PayTech (montant issu de la base).
  const retour = `${SITE}/?page=themes&tr_paiement_theme=retour&theme=${encodeURIComponent(theme)}&restaurant=${encodeURIComponent(restaurant)}`;
  const ctrl = new AbortController();
  const minuterie = setTimeout(() => ctrl.abort(), 20_000);
  let rep: Response;
  try {
    rep = await fetch("https://paytech.sn/api/payment/request-payment", {
      method: "POST",
      headers: { "Content-Type": "application/json", "Accept": "application/json", "API_KEY": API_KEY, "API_SECRET": API_SECRET },
      body: JSON.stringify({
        item_name: `Thème ${d.theme_nom} — ${d.restaurant_nom}`.slice(0, 120), item_price: montant, currency: "XOF", ref_command: ref,
        command_name: `Achat du thème ${d.theme_nom}`.slice(0, 120), env: ENV,
        ipn_url: `${URL_SUPABASE}/functions/v1/paytech-theme-webhook`,
        success_url: `${retour}&issue=succes`, cancel_url: `${retour}&issue=annule`,
        custom_field: JSON.stringify({ type: "theme", achat_id: d.achat_id, restaurant_id: restaurant, theme_id: theme }),
      }),
      signal: ctrl.signal,
    });
  } catch {
    await noter("indetermine", null, null, ctrl.signal.aborted ? "timeout" : "reseau");
    return json({ etat: "incertain", error: "PayTech ne répond pas. Patientez quelques minutes avant de réessayer : aucun paiement n'est perdu." }, 200);
  } finally { clearTimeout(minuterie); }

  let r: Record<string, unknown> | null = null;
  try { r = await rep.json(); } catch { r = null; }
  const url = String(r?.redirect_url ?? r?.redirectUrl ?? "").trim();
  if (!rep.ok || !urlSure(url)) {
    const ambigu = rep.status === 408 || rep.status === 429 || rep.status >= 500;
    await noter(ambigu ? "indetermine" : "rejete", null, null, `http_${rep.status}`);
    return json(ambigu ? { etat: "incertain", error: "PayTech est momentanément indisponible. Réessayez dans quelques minutes." }
                       : { etat: "refuse", error: "PayTech a refusé la demande de paiement." }, 200);
  }
  await noter("envoye", String(r?.token ?? "") || null, url, null);
  return json({ etat: "redirection", redirect_url: url, ref });
});
