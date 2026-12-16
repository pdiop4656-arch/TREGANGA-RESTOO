// ============================================================
// paytech-theme-webhook — IPN PayTech des THÈMES payants uniquement.
// ============================================================
// Totalement séparé de paytech-webhook (abonnements) : autre URL IPN, autre table (tr_theme_paiements),
// références « THM-… » uniquement. Ne lit ni ne modifie jamais la table payments.
// Un thème n'est acheté qu'ici, après : signature valide → référence connue → montant exact → devise/env.
// La finalisation (tr_theme_paiement_finaliser) est verrouillée et idempotente (IPN répétées sans effet).
// Déploiement : verify_jwt = false (PayTech appelle sans jeton ; l'authenticité vient de la signature).
// Secrets : PAYTECH_API_KEY, PAYTECH_API_SECRET, PAYTECH_ENV (les mêmes que les abonnements).
// ============================================================
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { controlerVente, lireParametres, montantPayTech, normaliser, REF_THEME, verifierIpn } from "./logique.ts";

const API_KEY = (Deno.env.get("PAYTECH_API_KEY") ?? "").trim();
const API_SECRET = (Deno.env.get("PAYTECH_API_SECRET") ?? "").trim();
const ENV = (Deno.env.get("PAYTECH_ENV") ?? "prod").trim().toLowerCase();
const URL_SUPABASE = (Deno.env.get("SUPABASE_URL") ?? "").trim();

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
const CLE = clePrivilegiee();
const texte = (corps: string, statut: number) =>
  new Response(corps, { status: statut, headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" } });

Deno.serve(async (req) => {
  const rid = crypto.randomUUID();
  try {
    if (req.method !== "POST") return texte("Method Not Allowed", 405);
    if (!API_KEY || !API_SECRET || !URL_SUPABASE || !CLE) {
      console.error("paytech-theme-webhook: configuration incomplète", { rid });
      return texte("Configuration serveur incomplète", 500);
    }
    const p = await lireParametres(req);
    const ref = normaliser(p.ref_command), evenement = normaliser(p.type_event);
    console.log("paytech-theme-webhook: notification", { rid, ref, evenement });
    if (!REF_THEME.test(ref)) return texte("Référence inconnue", 404);

    const v = await verifierIpn(p, API_KEY, API_SECRET);
    if (!v.ok) {
      console.error("paytech-theme-webhook: signature refusée", { rid, ref, raison: v.raison });
      return texte("Signature invalide", 401);
    }
    let montant: number | null = null;
    if (evenement === "sale_complete") {
      montant = montantPayTech(normaliser(p.final_item_price) || normaliser(p.item_price));
      if (montant === null) return texte("Montant invalide", 400);
      const anomalie = controlerVente(p, ENV);
      if (anomalie) {
        console.error("paytech-theme-webhook: vente refusée", { rid, ref, anomalie });
        return texte("Paiement invalide", 400);
      }
    } else if (evenement !== "sale_canceled") {
      return texte("Événement non pris en charge", 400);
    }

    const admin = createClient(URL_SUPABASE, CLE, { auth: { persistSession: false, autoRefreshToken: false } });
    const { data, error } = await admin.rpc("tr_theme_paiement_finaliser", { p_ref: ref, p_evenement: evenement, p_montant: montant ?? 0 });
    if (error) {
      console.error("paytech-theme-webhook: finalisation impossible", { rid, ref, code: error.code });
      return texte("Erreur finalisation", 500); // PayTech retentera ; la fonction est idempotente.
    }
    const resultat = String((data as Record<string, unknown> | null)?.resultat ?? "");
    console.log("paytech-theme-webhook: résultat", { rid, ref, resultat, methode: v.methode });
    if (resultat === "inconnu") return texte("Paiement inconnu", 404);
    if (resultat === "montant_invalide") return texte("Montant de paiement invalide", 400);
    return texte(resultat === "deja_confirme" ? "OK (déjà confirmé)" : "OK", 200);
  } catch (e) {
    console.error("paytech-theme-webhook: erreur", { rid, message: e instanceof Error ? e.message : String(e) });
    return texte("Erreur serveur", 500);
  }
});
