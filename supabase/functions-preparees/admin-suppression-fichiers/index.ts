// TerangaResto — admin-suppression-fichiers (PRÉPARÉE, NON DÉPLOYÉE).
// Efface, via l'API Storage, les fichiers placés en file par tr_admin_supprimer_restaurants (images publiques
// et originaux des restaurants supprimés). Réservée aux administrateurs de la plateforme : le jeton de
// l'appelant est vérifié par la base (tr_est_admin_plateforme). Rejouable sans risque : un fichier déjà
// effacé est marqué « supprime ». Aucun fichier hors de la file n'est jamais touché.
import { createClient } from "npm:@supabase/supabase-js@2";

const URL_SUPABASE = Deno.env.get("SUPABASE_URL") ?? "";
const CLE_PUBLIQUE = Deno.env.get("SUPABASE_ANON_KEY") ?? "";
const CLE_SERVEUR = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
const ORIGINES = new Set(["https://www.terangaresto.com", "https://terangaresto.com"]);
const COMPARTIMENTS = new Set(["restaurant-media", "restaurant-media-originaux"]);

function entetes(origine: string | null): HeadersInit {
  const ok = origine && (ORIGINES.has(origine) || /^https:\/\/treganga-restoo-[a-z0-9-]+-jawliner-senegal\.vercel\.app$/.test(origine));
  return { "Content-Type": "application/json", "Cache-Control": "no-store",
    ...(ok ? { "Access-Control-Allow-Origin": origine!, "Access-Control-Allow-Headers": "authorization, content-type, apikey, x-client-info", "Vary": "Origin" } : {}) };
}
const reponse = (corps: unknown, statut: number, origine: string | null) => new Response(JSON.stringify(corps), { status: statut, headers: entetes(origine) });

Deno.serve(async (req) => {
  const origine = req.headers.get("origin");
  if (req.method === "OPTIONS") return new Response("ok", { headers: entetes(origine) });
  if (req.method !== "POST") return reponse({ ok: false, code: "METHODE" }, 405, origine);
  const jeton = (req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "");
  if (!jeton || !URL_SUPABASE || !CLE_PUBLIQUE || !CLE_SERVEUR) return reponse({ ok: false, code: "CONFIGURATION" }, 401, origine);

  // 1. L'appelant est-il administrateur de la plateforme ? (décidé par la base, avec SON jeton)
  const appelant = createClient(URL_SUPABASE, CLE_PUBLIQUE, { global: { headers: { Authorization: `Bearer ${jeton}` } }, auth: { persistSession: false } });
  const { data: estAdmin, error: erreurAdmin } = await appelant.rpc("tr_est_admin_plateforme");
  if (erreurAdmin || estAdmin !== true) return reponse({ ok: false, code: "ADMIN_REQUIS" }, 403, origine);

  const corps = await req.json().catch(() => ({})) as { operation?: string };
  if (!corps.operation || !/^[0-9a-f-]{36}$/.test(corps.operation)) return reponse({ ok: false, code: "OPERATION_INVALIDE" }, 400, origine);

  // 2. Fichiers de CETTE opération, encore à effacer
  const serveur = createClient(URL_SUPABASE, CLE_SERVEUR, { auth: { persistSession: false } });
  const { data: fichiers, error } = await serveur.from("tr_fichiers_a_supprimer").select("id,compartiment,chemin,tentatives")
    .eq("operation_id", corps.operation).in("statut", ["en_attente", "echec"]).lt("tentatives", 5).limit(1000);
  if (error) return reponse({ ok: false, code: "FILE_ILLISIBLE" }, 503, origine);

  let supprimes = 0, echecs = 0;
  const parCompartiment = new Map<string, Array<{ id: number; chemin: string; tentatives: number }>>();
  for (const f of fichiers ?? []) {
    if (!COMPARTIMENTS.has(f.compartiment)) continue;
    if (!parCompartiment.has(f.compartiment)) parCompartiment.set(f.compartiment, []);
    parCompartiment.get(f.compartiment)!.push(f);
  }
  for (const [compartiment, liste] of parCompartiment) {
    for (let i = 0; i < liste.length; i += 100) {
      const lot = liste.slice(i, i + 100);
      const { error: erreurSuppression } = await serveur.storage.from(compartiment).remove(lot.map((f) => f.chemin));
      const statut = erreurSuppression ? "echec" : "supprime";
      for (const f of lot) {
        await serveur.from("tr_fichiers_a_supprimer").update({ statut, tentatives: f.tentatives + 1, erreur: erreurSuppression ? String(erreurSuppression.message).slice(0, 200) : null }).eq("id", f.id);
      }
      if (erreurSuppression) echecs += lot.length; else supprimes += lot.length;
    }
  }
  if (supprimes || echecs) {
    await serveur.from("tr_journal_plateforme").insert({ categorie: "suppression", element: "fichiers:" + corps.operation,
      nouvelle_valeur: { supprimes, echecs }, resultat: echecs ? (supprimes ? "partiel" : "echec") : "succes" });
  }
  return reponse({ ok: true, supprimes, echecs }, 200, origine);
});
