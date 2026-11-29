// Fonction Supabase « tr-migrer-images » — PRÉPARÉE. Exécutée côté serveur : la clé service_role
// vient de l'environnement de la fonction (jamais affichée ni écrite dans le dépôt).
// Appel réservé au serveur : en-tête x-cron-secret vérifié par verify_internal_cron_secret.
// Déploiement : verify_jwt = false (aucun JWT utilisateur), fichiers index.ts + logique.ts.
// Corps JSON : { mode: "inventaire" | "simulation" | "execution" | "retour", limite?: 1..3, restaurant?: uuid,
//               cle?: "table:id:champ:index", exclure?: [cle...], sans_conversion?: true }
// « Restant » = ce qui est encore en base64 (vérité de la base), du plus léger au plus lourd.
import { createClient } from "npm:@supabase/supabase-js@2";
import { COLS, inventory, itemKey, migrateOne, rollback } from "./logique.ts";

const sb = createClient(Deno.env.get("SUPABASE_URL") ?? "", Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "", {
  auth: { persistSession: false, autoRefreshToken: false },
});
const json = (d: unknown, s = 200) => new Response(JSON.stringify(d), { status: s, headers: { "Content-Type": "application/json; charset=utf-8" } });

Deno.serve(async (req) => {
  if (req.method !== "POST") return json({ error: "Méthode non autorisée." }, 405);
  const { data: ok, error: authError } = await sb.rpc("verify_internal_cron_secret", { p_secret: req.headers.get("x-cron-secret") ?? "" });
  if (authError || ok !== true) return json({ error: "Non autorisé." }, 401);
  const body = await req.json().catch(() => ({}));
  const mode = String(body.mode ?? "inventaire");
  // 1 image par appel par défaut : une photo 4000x3000 décodée occupe ~236 Mo (limite 256 Mo).
  const limite = Math.max(1, Math.min(3, Number(body.limite ?? 1) || 1));
  const only = body.restaurant ? String(body.restaurant) : null;
  try {
    if (mode === "retour") return json({ mode, resultats: await rollback({ sb }, only) });

    // Inventaire léger côté base (aucune donnée d'image transférée).
    const { data: inv, error: invError } = await sb.rpc("tr_media_inventory");
    if (invError) throw new Error(invError.message);
    const { count: sauvegardes } = await sb.from("tr_media_migration_backup").select("id", { count: "exact", head: true });
    const cleDe = (x: any) => `${x.source_table}:${x.row_id}:${x.field}:${x.item_index}`;
    const exclure = new Set(Array.isArray(body.exclure) ? body.exclure.map(String) : []);
    const restant = (inv ?? []).filter((x: any) => (!only || x.restaurant_id === only) && (!body.cle || cleDe(x) === String(body.cle)) && !exclure.has(cleDe(x)));
    if (mode === "inventaire") {
      return json({ mode, total_base64: (inv ?? []).length, lignes_sauvegarde: sauvegardes ?? null, restantes: restant.length, octets_restants: restant.reduce((a: number, x: any) => a + Number(x.octets), 0), liste: restant.map((x: any) => ({ cle: cleDe(x), octets: x.octets })) });
    }

    // Lecture des seules lignes nécessaires au lot.
    const lot = restant.slice(0, limite);
    const resultats = [];
    for (const x of lot) {
      const { data: row, error } = await sb.from(x.source_table).select(COLS[x.source_table]).eq("id", x.row_id).maybeSingle();
      if (error || !row) { resultats.push({ cle: `${x.source_table}:${x.row_id}:${x.field}:${x.item_index}`, statut: "ligne introuvable" }); continue; }
      const items = x.source_table === "restaurants" ? inventory([row], []) : inventory([], [row]);
      const it = items.find((i) => itemKey(i) === `${x.source_table}:${x.row_id}:${x.field}:${x.item_index}`);
      if (!it) { resultats.push({ cle: `${x.source_table}:${x.row_id}:${x.field}:${x.item_index}`, statut: "déjà migrée ou modifiée" }); continue; }
      resultats.push(await migrateOne({ sb, fetch, dryRun: mode !== "execution", sansConversion: body.sans_conversion === true }, it));
    }
    return json({ mode, lot: lot.length, restantes_apres: restant.length - (mode === "execution" ? resultats.filter((r: any) => r.statut === "migré").length : 0), resultats });
  } catch (e) {
    return json({ error: String((e as Error)?.message ?? e).slice(0, 300) }, 500);
  }
});
