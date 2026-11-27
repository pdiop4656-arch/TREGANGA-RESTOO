// Point d'entrée Supabase Edge Function (Deno). PROTOTYPE, NON DÉPLOYÉ.
// Déploiement envisagé, après validation : comme nouvelle fonction "send-order-whatsapp-v2",
// sans toucher à send-order-whatsapp-notification (Wasender) tant que les tests ne sont pas validés.
// Le webhook Meta doit pouvoir être appelé sans JWT : déployer avec verify_jwt=false ;
// la sécurité repose alors sur la signature X-Hub-Signature-256 et sur le jeton de commande.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { createHandler } from "./handler.ts";

const env = (k: string) => Deno.env.get(k) ?? undefined;
const service = createClient(env("SUPABASE_URL") ?? "", env("SUPABASE_SERVICE_ROLE_KEY") ?? "", { auth: { persistSession: false, autoRefreshToken: false } });

async function authenticateUser(req: Request) {
  const token = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "").trim();
  const anon = env("SUPABASE_ANON_KEY");
  if (!token || !anon) return null;
  const c = createClient(env("SUPABASE_URL") ?? "", anon, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data, error } = await c.auth.getUser(token);
  return error || !data?.user ? null : { id: data.user.id };
}

Deno.serve(createHandler({ service, fetch, env, authenticateUser }));
