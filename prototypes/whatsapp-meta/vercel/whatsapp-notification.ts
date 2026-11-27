// Variante Vercel Function du prototype WhatsApp (Meta Cloud API). PROTOTYPE, NON DÉPLOYÉ.
// Même cœur que la variante Supabase Edge (../handler.ts) : seule l'enveloppe change.
// Pour l'activer plus tard (après validation) : copier meta.ts, handler.ts et ce fichier dans api/,
// ajouter @supabase/supabase-js aux dépendances, déclarer les variables d'environnement dans Vercel
// (noms seulement dans le dépôt) : SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, SUPABASE_ANON_KEY,
// META_WA_ACCESS_TOKEN, META_WA_PHONE_NUMBER_ID, META_WA_APP_SECRET, META_WA_VERIFY_TOKEN,
// WHATSAPP_PROVIDER, WHATSAPP_DEFAULT_RECIPIENT_MODE. Le site appellerait alors /api/whatsapp-notification.
import { createHandler } from "../handler.ts";

type CreateClient = (url: string, key: string, opts?: unknown) => any;

export function makeVercelHandlers(deps: { createClient: CreateClient; env: (k: string) => string | undefined; fetch?: typeof fetch }) {
  const env = deps.env;
  const service = deps.createClient(env("SUPABASE_URL") ?? "", env("SUPABASE_SERVICE_ROLE_KEY") ?? "", { auth: { persistSession: false, autoRefreshToken: false } });
  async function authenticateUser(req: Request) {
    const token = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "").trim();
    if (!token || !env("SUPABASE_ANON_KEY")) return null;
    const c = deps.createClient(env("SUPABASE_URL") ?? "", env("SUPABASE_ANON_KEY") ?? "", { auth: { persistSession: false, autoRefreshToken: false } });
    const { data, error } = await c.auth.getUser(token);
    return error || !data?.user ? null : { id: data.user.id };
  }
  const handle = createHandler({ service, fetch: deps.fetch ?? fetch, env, authenticateUser });
  // Signature « Web » des Vercel Functions : export function GET/POST/OPTIONS(request: Request)
  return { GET: handle, POST: handle, OPTIONS: handle };
}

// Exports réels pour Vercel (exécutés seulement dans l'environnement Node de Vercel)
let cached: ReturnType<typeof makeVercelHandlers> | null = null;
async function real() {
  if (!cached) {
    const { createClient } = await import("@supabase/supabase-js" as string);
    const p = (globalThis as any).process;
    cached = makeVercelHandlers({ createClient, env: (k) => p?.env?.[k] });
  }
  return cached;
}
export async function GET(req: Request) { return (await real()).GET(req); }
export async function POST(req: Request) { return (await real()).POST(req); }
export async function OPTIONS(req: Request) { return (await real()).OPTIONS(req); }
