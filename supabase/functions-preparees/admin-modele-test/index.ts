// admin-modele-test — envoi d'un e-mail de TEST d'un modèle de la bibliothèque (Paramètres avancés).
// Sécurité :
//  - JWT obligatoire (verify_jwt) ; le rendu passe par tr_admin_modele_apercu appelé AVEC le jeton de l'utilisateur :
//    la base refuse tout compte qui n'est pas administrateur de la plateforme ;
//  - le destinataire est TOUJOURS l'adresse confirmée de l'administrateur connecté (aucune adresse libre) ;
//  - au plus 10 tests par heure et par administrateur ; chaque test est inscrit au journal inaltérable.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const URL_ = Deno.env.get("SUPABASE_URL") ?? "";
const ANON = Deno.env.get("SUPABASE_ANON_KEY") ?? "";
const SERVICE = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
const RESEND = Deno.env.get("RESEND_API_KEY") ?? "";
const FROM = "TerangaResto <noreply@terangaresto.com>";
const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...cors, "Content-Type": "application/json; charset=utf-8" } });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "Méthode non autorisée." }, 405);
  if (!URL_ || !ANON || !SERVICE || !RESEND) return json({ error: "Configuration serveur incomplète." }, 500);
  const auth = req.headers.get("Authorization") ?? "";
  const service = createClient(URL_, SERVICE, { auth: { persistSession: false } });
  const { data: u } = await service.auth.getUser(auth.replace(/^Bearer\s+/i, ""));
  const user = u?.user;
  if (!user?.email || !user.email_confirmed_at) return json({ error: "Session administrateur requise." }, 401);
  const body = await req.json().catch(() => null);
  const modeleId = String(body?.modele_id ?? "");
  if (!/^[0-9a-f-]{36}$/i.test(modeleId)) return json({ error: "Modèle invalide." }, 400);

  // Rendu par la base avec le jeton de l'utilisateur : refusé si ce n'est pas un administrateur de la plateforme.
  const asUser = createClient(URL_, ANON, { global: { headers: { Authorization: auth } }, auth: { persistSession: false } });
  const { data: rendu, error: e1 } = await asUser.rpc("tr_admin_modele_apercu", { p_id: modeleId });
  if (e1 || !rendu?.sujet || !rendu?.html) return json({ error: e1?.message ?? "Rendu impossible." }, e1?.code === "42501" ? 403 : 400);

  const { count } = await service.from("tr_journal_plateforme").select("id", { count: "exact", head: true })
    .eq("admin_id", user.id).eq("categorie", "modele_email").like("element", "test:%").gt("cree_le", new Date(Date.now() - 3600_000).toISOString());
  if ((count ?? 0) >= 10) return json({ error: "Limite atteinte : 10 tests par heure." }, 429);

  const r = await fetch("https://api.resend.com/emails", {
    method: "POST", headers: { Authorization: `Bearer ${RESEND}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from: FROM, to: [user.email], subject: `[TEST] ${rendu.sujet}`, html: rendu.html }),
  });
  const d = await r.json().catch(() => ({}));
  await service.from("tr_journal_plateforme").insert({
    admin_id: user.id, admin_email: user.email.toLowerCase(), categorie: "modele_email", element: `test:${modeleId}`,
    nouvelle_valeur: { destinataire: user.email.toLowerCase(), sujet: `[TEST] ${rendu.sujet}`, resend_id: d?.id ?? null },
    resultat: r.ok ? "succes" : "echec", details: r.ok ? null : { erreur: String(d?.message ?? r.status).slice(0, 200) },
  });
  if (!r.ok) return json({ error: `Resend a refusé l'envoi (${r.status}) : ${d?.message ?? ""}` }, 502);
  return json({ ok: true, destinataire: user.email, resend_id: d?.id ?? null });
});
