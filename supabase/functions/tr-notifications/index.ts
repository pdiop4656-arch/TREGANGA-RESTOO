import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

/*
 * tr-notifications — suivi des e-mails Resend de TerangaResto (version 1, 24/12/2026)
 *
 *  1. Webhook Resend (POST signé Svix) : chaque événement (sent, delivered, opened, clicked,
 *     bounced, complained, failed, delivery_delayed…) est vérifié puis enregistré une seule fois.
 *  2. Synchronisation (pg_cron, en-tête x-cron-secret) : relit la liste de l'API Resend pour
 *     rattraper les e-mails et statuts manqués ; ≤ 2 requêtes/s ; contenus récupérés par petits lots.
 *  3. Actions d'administration (JWT d'un administrateur vérifié) : état, synchroniser, détail,
 *     installer le webhook, envoi de test vers UNE adresse choisie (jamais une campagne,
 *     jamais un restaurant ni un bénéficiaire).
 *
 *  La clé Resend reste côté serveur. Les codes OTP / liens de connexion sont masqués par la
 *  base (tr__notif_masquer) avant tout enregistrement. Mail collectif (Gmail API) n'est pas concerné.
 */

const SUPABASE_URL = Deno.env.get("SUPABASE_URL") ?? "";
const SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
const ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY") ?? "";
const RESEND_API_KEY = Deno.env.get("RESEND_API_KEY") ?? "";
const RESEND = "https://api.resend.com";
const FROM_TEST = "TerangaResto <noreply@terangaresto.com>";
const EVENEMENTS = ["email.sent", "email.delivered", "email.delivery_delayed", "email.bounced", "email.complained", "email.failed", "email.opened", "email.clicked"];
const TYPES_TEST = ["rappel_abonnement", "rappel_expiration", "otp", "verification", "notification", "securite"];

const service = createClient(SUPABASE_URL, SERVICE_ROLE_KEY, { auth: { persistSession: false } });

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...CORS, "Content-Type": "application/json" } });
const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json({ error: "Méthode non autorisée." }, 405);
  try {
    const brut = await req.text();
    if (req.headers.get("svix-id")) return await webhook(req, brut);

    const cron = req.headers.get("x-cron-secret");
    if (cron) {
      const { data: ok } = await service.rpc("verify_internal_cron_secret", { p_secret: cron });
      if (ok !== true) return json({ error: "Non autorisé." }, 401);
      return json(await synchroniser({ pagesMax: 10, detailsMax: 25 }));
    }

    // Actions d'administration
    const jeton = (req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "");
    if (!jeton) return json({ error: "Connexion requise." }, 401);
    const { data: u, error: eu } = await service.auth.getUser(jeton);
    if (eu || !u?.user) return json({ error: "Session invalide." }, 401);
    const admin = createClient(SUPABASE_URL, ANON_KEY || SERVICE_ROLE_KEY, { global: { headers: { Authorization: `Bearer ${jeton}` } }, auth: { persistSession: false } });
    const { data: estAdmin } = await admin.rpc("tr_est_admin_plateforme");
    if (estAdmin !== true) return json({ error: "Accès réservé aux administrateurs de la plateforme." }, 403);

    let corps: Record<string, unknown> = {};
    try { corps = brut ? JSON.parse(brut) : {}; } catch { return json({ error: "Requête invalide." }, 400); }
    switch (String(corps.action ?? "")) {
      case "etat": return json(await etat());
      case "synchroniser": return json(await synchroniser({ pagesMax: 20, detailsMax: 15 }));
      case "detail": return json(await detail(String(corps.id ?? "")));
      case "installer_webhook": return json(await installerWebhook());
      case "tester": return json(await tester(admin, u.user.email ?? "", corps));
      default: return json({ error: "Action inconnue." }, 400);
    }
  } catch (e) {
    console.error("tr-notifications:", e instanceof Error ? e.message : e);
    return json({ error: e instanceof Error ? e.message : "Erreur interne." }, 500);
  }
});

/* ---------------- Webhook Resend (Svix) ---------------- */
async function webhook(req: Request, brut: string) {
  const id = req.headers.get("svix-id") ?? "";
  const ts = req.headers.get("svix-timestamp") ?? "";
  const sig = req.headers.get("svix-signature") ?? "";
  const { data: secret } = await service.rpc("tr_notif_secret", { p_cle: "resend_webhook" });
  if (!secret) return json({ error: "Webhook non configuré." }, 503);
  if (!(await signatureValide(String(secret), id, ts, sig, brut))) return json({ error: "Signature invalide." }, 401);
  let charge: unknown;
  try { charge = JSON.parse(brut); } catch { return json({ error: "Contenu invalide." }, 400); }
  const { data, error } = await service.rpc("tr_notif_webhook", { p_svix_id: id, p_charge: charge });
  if (error) { console.error("webhook:", error.message); return json({ error: "Enregistrement impossible." }, 500); }
  return json({ ok: true, ...(data ?? {}) });
}

export async function signatureValide(secret: string, id: string, ts: string, entete: string, brut: string, maintenant = Date.now()) {
  if (!id || !ts || !entete) return false;
  const t = Number(ts);
  if (!Number.isFinite(t) || Math.abs(maintenant / 1000 - t) > 300) return false;
  const cle = Uint8Array.from(atob(secret.replace(/^whsec_/, "")), (c) => c.charCodeAt(0));
  const k = await crypto.subtle.importKey("raw", cle, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const mac = new Uint8Array(await crypto.subtle.sign("HMAC", k, new TextEncoder().encode(`${id}.${ts}.${brut}`)));
  const attendu = btoa(String.fromCharCode(...mac));
  return entete.split(" ").some((p) => {
    const [v, s] = p.split(",");
    if (v !== "v1" || !s || s.length !== attendu.length) return false;
    let d = 0; for (let i = 0; i < s.length; i++) d |= s.charCodeAt(i) ^ attendu.charCodeAt(i);
    return d === 0;
  });
}

/* ---------------- API Resend ---------------- */
let dernierAppel = 0;
async function resend(chemin: string, init: RequestInit = {}) {
  const attente = 550 - (Date.now() - dernierAppel);            // ≤ 2 requêtes par seconde
  if (attente > 0) await pause(attente);
  dernierAppel = Date.now();
  const r = await fetch(RESEND + chemin, { ...init, headers: { Authorization: `Bearer ${RESEND_API_KEY}`, "Content-Type": "application/json", ...(init.headers ?? {}) } });
  if (r.status === 429) { await pause(1500); return resend(chemin, init); }
  const texte = await r.text();
  let corps: any = null; try { corps = texte ? JSON.parse(texte) : null; } catch { corps = { message: texte.slice(0, 300) }; }
  return { ok: r.ok, statut: r.status, corps };
}

async function synchroniser({ pagesMax, detailsMax }: { pagesMax: number; detailsMax: number }) {
  if (!RESEND_API_KEY) throw new Error("Clé Resend absente côté serveur.");
  const bilan = { pages: 0, recus: 0, nouveaux: 0, statuts_mis_a_jour: 0, details: 0, erreurs: [] as string[] };
  const { data: cfg } = await service.from("tr_notif_config").select("derniere_synchro").eq("cle", "principal").single();
  // Rattrapage des statuts sur 4 jours glissants ; historique complet au premier passage.
  const limite = cfg?.derniere_synchro ? new Date(new Date(cfg.derniere_synchro).getTime() - 4 * 86400000) : null;
  let apres: string | null = null;
  try {
    for (let p = 0; p < pagesMax; p++) {
      const r = await resend(`/emails?limit=100${apres ? `&after=${encodeURIComponent(apres)}` : ""}`);
      if (!r.ok) { bilan.erreurs.push(`Liste Resend : ${r.statut} ${r.corps?.message ?? ""}`.trim()); break; }
      const lignes = Array.isArray(r.corps?.data) ? r.corps.data : [];
      bilan.pages++; bilan.recus += lignes.length;
      if (lignes.length) {
        const { data: b, error } = await service.rpc("tr_notif_import_liste", { p_elements: lignes });
        if (error) { bilan.erreurs.push(error.message); break; }
        bilan.nouveaux += b?.nouveaux ?? 0; bilan.statuts_mis_a_jour += b?.statuts_mis_a_jour ?? 0;
      }
      const plusAncien = lignes.length ? new Date(lignes[lignes.length - 1].created_at) : null;
      if (!r.corps?.has_more || !lignes.length || (limite && plusAncien && plusAncien < limite)) break;
      apres = lignes[lignes.length - 1].id;
    }
    // Contenus manquants (affichage de la fiche), du plus récent au plus ancien.
    const { data: manquants } = await service.from("tr_notif_messages").select("id").eq("details_recuperes", false)
      .order("cree_le", { ascending: false }).limit(detailsMax);
    for (const m of manquants ?? []) {
      const ok = await recupererDetail(m.id);
      if (ok === true) bilan.details++; else if (ok) { bilan.erreurs.push(ok); break; }
    }
  } catch (e) {
    bilan.erreurs.push(e instanceof Error ? e.message : String(e));
  }
  await service.rpc("tr_notif_bilan_synchro", { p_bilan: bilan, p_erreur: bilan.erreurs[0] ?? null });
  return bilan;
}

async function recupererDetail(id: string): Promise<true | string | null> {
  const r = await resend(`/emails/${encodeURIComponent(id)}`);
  if (r.statut === 404) {   // expiré chez Resend : on ne réessaie plus
    await service.rpc("tr_notif_import_detail", { p_id: id, p_detail: { html: null, text: null } });
    return null;
  }
  if (!r.ok) return `Détail Resend : ${r.statut} ${r.corps?.message ?? ""}`.trim();
  const { error } = await service.rpc("tr_notif_import_detail", { p_id: id, p_detail: r.corps });
  return error ? error.message : true;
}

async function detail(id: string) {
  if (!id) return { error: "Identifiant manquant." };
  const { data: m } = await service.from("tr_notif_messages").select("details_recuperes").eq("id", id).maybeSingle();
  if (!m) return { error: "Message introuvable." };
  if (m.details_recuperes) return { ok: true, deja: true };
  const r = await recupererDetail(id);
  return r === true || r === null ? { ok: true } : { error: r };
}

/* ---------------- État / webhook ---------------- */
async function etat() {
  const { data: cfg } = await service.from("tr_notif_config")
    .select("derniere_synchro, derniere_synchro_bilan, derniere_erreur_synchro, webhook_id, webhook_installe_le, dernier_webhook_le").eq("cle", "principal").single();
  const { data: secret } = await service.rpc("tr_notif_secret", { p_cle: "resend_webhook" });
  let api = { cle_presente: !!RESEND_API_KEY, lecture: false, gestion_webhooks: null as boolean | null, message: "" };
  if (RESEND_API_KEY) {
    const r = await resend("/emails?limit=1");
    api.lecture = r.ok;
    if (!r.ok) api.message = r.corps?.message ?? `HTTP ${r.statut}`;
  }
  return { api, webhook: { installe: !!cfg?.webhook_id && !!secret, id_partiel: cfg?.webhook_id ? cfg.webhook_id.slice(0, 8) + "…" : null, installe_le: cfg?.webhook_installe_le, dernier_evenement: cfg?.dernier_webhook_le },
    synchro: { derniere: cfg?.derniere_synchro, bilan: cfg?.derniere_synchro_bilan, erreur: cfg?.derniere_erreur_synchro },
    expediteur: FROM_TEST, url_webhook: `${SUPABASE_URL}/functions/v1/tr-notifications` };
}

async function installerWebhook() {
  const { data: cfg } = await service.from("tr_notif_config").select("webhook_id").eq("cle", "principal").single();
  const { data: secret } = await service.rpc("tr_notif_secret", { p_cle: "resend_webhook" });
  if (cfg?.webhook_id && secret) return { ok: true, deja: true };
  const r = await resend("/webhooks", { method: "POST", body: JSON.stringify({ endpoint: `${SUPABASE_URL}/functions/v1/tr-notifications`, events: EVENEMENTS }) });
  if (!r.ok || !r.corps?.signing_secret) {
    return { error: r.statut === 401 || r.statut === 403
      ? "La clé Resend actuelle n'a pas le droit de gérer les webhooks (clé limitée à l'envoi). Le webhook doit être créé dans le tableau de bord Resend."
      : `Resend a refusé la création du webhook : ${r.corps?.message ?? r.statut}` , statut: r.statut };
  }
  await service.rpc("tr_notif_secret_enregistrer", { p_cle: "resend_webhook", p_valeur: r.corps.signing_secret, p_webhook_id: r.corps.id });
  return { ok: true, webhook: String(r.corps.id).slice(0, 8) + "…" };
}

/* ---------------- Envoi de test (une seule adresse, jamais une campagne) ---------------- */
async function tester(admin: any, adminEmail: string, corps: Record<string, unknown>) {
  const dest = String(corps.destinataire ?? "").trim().toLowerCase();
  if (!/^[^\s@,;<>]+@[^\s@,;<>]+\.[a-z]{2,}$/i.test(dest)) return { error: "Adresse de test invalide (une seule adresse)." };
  const type = TYPES_TEST.includes(String(corps.type)) ? String(corps.type) : "rappel_abonnement";
  const depuis = new Date(Date.now() - 3600000).toISOString();
  const { count } = await service.from("tr_notif_messages").select("id", { count: "exact", head: true }).eq("type", "test").gte("cree_le", depuis);
  if ((count ?? 0) >= 15) return { error: "Limite atteinte : 15 e-mails de test par heure." };
  // Rendu par la base, avec les droits de l'administrateur (aperçu identique à celui affiché).
  const { data: html, error } = await admin.rpc("tr_notif_apercu", { p_modele: String(corps.modele ?? ""), p_type: type, p_perso: corps.personnalisation ?? null });
  if (error || !html) return { error: error?.message ?? "Rendu impossible." };
  const { data: ex } = await service.rpc("tr_notif_exemple", { p_type: type });
  const sujet = `[Test] ${ex?.sujet ?? "Modèle TerangaResto"}`;
  const r = await resend("/emails", { method: "POST", body: JSON.stringify({
    from: FROM_TEST, to: [dest], subject: sujet, html,
    tags: [{ name: "type", value: "test" }, { name: "origine", value: "tr-notifications" }] }) });
  if (!r.ok || !r.corps?.id) return { error: `Resend a refusé l'envoi : ${r.corps?.message ?? r.statut}` };
  await service.rpc("tr_notif_enregistrer_envoi", { p_id: r.corps.id, p_destinataire: dest, p_expediteur: FROM_TEST, p_sujet: sujet, p_type: "test", p_origine: "tr-notifications", p_html: html });
  console.log(`Test envoyé par ${adminEmail ? adminEmail.replace(/(^.).*(@.*$)/, "$1…$2") : "admin"} : ${r.corps.id}`);
  return { ok: true, id: r.corps.id, destinataire: dest, sujet, statut: "accepte" };
}
