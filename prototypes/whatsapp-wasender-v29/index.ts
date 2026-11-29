// send-order-whatsapp-notification — version 29 (préparée le 29/11 ; essai déployé sous « send-order-whatsapp-notification-v29-essai »).
// Base : version 28 en production (Wasender). Le fournisseur et le format du message sont inchangés.
// Changements :
//   1. Plus de numéro commun : ensure_default utilise le numéro du restaurant lui-même ;
//      sans numéro valide, renvoie needs_configuration (aucune insertion).
//      Les destinataires existants égaux au numéro commun restent servis tant que non validé
//      (BLOQUER_NUMERO_COMMUN_EXISTANT = false).
//   2. Erreurs fournisseur sérialisées lisiblement (fin des « [object Object] »).
//   3. Délai maximal de 15 s par appel Wasender (AbortController).
//   4. Relances limitées à MAX_ATTEMPTS, avec attente croissante.
//   5. Action process_queue (appel serveur à serveur, x-cron-secret vérifié par
//      verify_internal_cron_secret) : notifie les commandes récentes que le navigateur
//      du client n'a pas pu signaler, et relance les échecs temporaires.
// Déploiement : verify_jwt = false (comme verifier-domaines-vercel) car process_queue est appelé
// par pg_cron sans JWT utilisateur ; chaque action garde sa propre vérification
// (jeton de commande, session + droits sur le restaurant, ou secret interne).
import { createClient } from "npm:@supabase/supabase-js@2";
import { buildOrderMessage, callWasender, errorText, isPlatformCommonNumber as isCommon, MAX_ATTEMPTS, normalizePhone, PERMANENT_ERRORS, retryDue } from "./logique.ts";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL") ?? "";
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
const SUPABASE_ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY") ?? "";
const WASENDER_API_KEY = Deno.env.get("WASENDER_API_KEY") ?? "";
const WASENDER_DEFAULT_RECIPIENT = Deno.env.get("WASENDER_DEFAULT_RECIPIENT") ?? "";
const QUEUE_WINDOW_HOURS = 24;
const QUEUE_BATCH = 20;

const service = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
  auth: { persistSession: false, autoRefreshToken: false },
});

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function json(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json; charset=utf-8" },
  });
}

const isPlatformCommonNumber = (phone: string) => isCommon(phone, WASENDER_DEFAULT_RECIPIENT);
// Les destinataires EXISTANTS égaux au numéro commun (3 restaurants au 29/11) continuent d'être servis
// tant que le propriétaire n'a pas validé leur changement (consigne : ne pas modifier les numéros des
// restaurants sans validation). Passer à true après validation pour refuser ces envois.
// Dans tous les cas, ensure_default n'attribue plus jamais le numéro commun.
const BLOQUER_NUMERO_COMMUN_EXISTANT = false;

const ORDER_COLUMNS = "id,restaurant_id,num,client,phone,type,\"table\",items,subtotal,delivery_fee,delivery_mode,delivery_zone,total,pay,notes,address,email_notify_token,created_at";

async function authenticateUser(req: Request) {
  const token = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "").trim();
  if (!token || !SUPABASE_ANON_KEY) return null;
  const authClient = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data, error } = await authClient.auth.getUser(token);
  if (error || !data?.user) return null;
  return data.user;
}

async function canManageRestaurant(restaurantId: string, userId: string): Promise<boolean> {
  const [{ data: restaurant }, { data: staff }] = await Promise.all([
    service.from("restaurants").select("owner_id").eq("id", restaurantId).maybeSingle(),
    service.from("staff").select("id").eq("restaurant_id", restaurantId).eq("user_id", userId).eq("status", "Actif").maybeSingle(),
  ]);
  return !!restaurant && (restaurant.owner_id === userId || !!staff);
}

async function getRestaurant(restaurantId: string) {
  const { data, error } = await service.from("restaurants")
    .select("id,phone,plan,subscription_status,current_period_end,order_notification_channel")
    .eq("id", restaurantId).maybeSingle();
  if (error) throw new Error("Impossible de vérifier le restaurant.");
  if (!data) throw new Error("Restaurant introuvable.");
  return data;
}

function isPremiumRestaurant(restaurant: Record<string, unknown>): boolean {
  if (restaurant.plan !== "pro" || restaurant.subscription_status !== "active") return false;
  if (!restaurant.current_period_end) return true;
  return new Date(String(restaurant.current_period_end)).getTime() > Date.now();
}

/** Aucun numéro commun : seul le numéro du restaurant peut servir de destinataire initial. */
async function ensureDefaultRecipient(restaurantId: string) {
  const restaurant = await getRestaurant(restaurantId);
  const existing = await loadRecipients(restaurantId, 3);
  if (existing.length > 0) return { recipients: existing, needs_configuration: false };
  const phone = normalizePhone(restaurant.phone);
  if (!phone || isPlatformCommonNumber(phone)) return { recipients: [], needs_configuration: true };
  const { data: inserted, error } = await service.from("restaurant_order_whatsapp_recipients")
    .insert({ restaurant_id: restaurantId, phone, position: 1, is_active: true })
    .select("id,phone,position,is_active").single();
  if (error) throw new Error(errorText(error));
  return { recipients: inserted ? [inserted] : [], needs_configuration: false };
}

async function loadRecipients(restaurantId: string, max: number) {
  const { data, error } = await service.from("restaurant_order_whatsapp_recipients")
    .select("id,phone,position,is_active").eq("restaurant_id", restaurantId).eq("is_active", true)
    .order("position", { ascending: true }).limit(max);
  if (error) throw new Error("Impossible de charger les destinataires WhatsApp.");
  return data ?? [];
}

const now = () => new Date().toISOString();

async function claimDelivery(orderId: string, recipientId: string) {
  const { data: created, error: insertError } = await service.from("order_notification_deliveries")
    .insert({ order_id: orderId, recipient_id: recipientId, channel: "whatsapp", status: "processing", attempts: 1, claimed_at: now(), updated_at: now() })
    .select("id,attempts").maybeSingle();
  if (!insertError && created) return created;
  if (insertError?.code !== "23505") throw new Error(errorText(insertError) || "Impossible de préparer l’envoi WhatsApp.");
  const { data: existing } = await service.from("order_notification_deliveries")
    .select("id,status,attempts").eq("order_id", orderId).eq("recipient_id", recipientId).eq("channel", "whatsapp").maybeSingle();
  if (!existing || existing.status !== "pending") return null; // déjà envoyé, en cours ou en échec : pas de doublon
  const { data: claimed } = await service.from("order_notification_deliveries")
    .update({ status: "processing", attempts: Number(existing.attempts ?? 0) + 1, claimed_at: now(), updated_at: now() })
    .eq("id", existing.id).eq("status", "pending").select("id,attempts").maybeSingle();
  return claimed ?? null;
}

async function sendToRecipient(order: Record<string, unknown>, recipient: Record<string, unknown>, delivery: Record<string, unknown>) {
  if (!WASENDER_API_KEY) throw new Error("WASENDER_API_KEY n’est pas configuré côté serveur.");
  const normalized = normalizePhone(recipient.phone);
  if (!normalized) throw new Error("Numéro WhatsApp de réception invalide.");
  if (BLOQUER_NUMERO_COMMUN_EXISTANT && isPlatformCommonNumber(normalized)) throw new Error("Numéro commun de la plateforme refusé : le restaurant doit configurer son propre numéro.");
  const providerMessageId = await callWasender(WASENDER_API_KEY, normalized, buildOrderMessage(order));
  const { error } = await service.from("order_notification_deliveries")
    .update({ status: "sent", provider_message_id: providerMessageId, sent_at: now(), updated_at: now(), error: null })
    .eq("id", delivery.id).eq("status", "processing");
  if (error) throw new Error("Notification envoyée mais impossible d’enregistrer son statut.");
  return { ok: true, provider_message_id: providerMessageId };
}

async function markFailed(deliveryId: string, error: unknown) {
  const message = errorText(error).slice(0, 1000);
  // Erreur définitive (numéro, configuration) : tentatives portées au maximum pour que la file
  // d'attente ne la relance pas toutes les 2 minutes ; le gestionnaire peut toujours relancer.
  const patch: Record<string, unknown> = { status: "failed", error: message, updated_at: now() };
  if (PERMANENT_ERRORS.test(message)) patch.attempts = MAX_ATTEMPTS;
  await service.from("order_notification_deliveries")
    .update(patch)
    .eq("id", deliveryId).eq("status", "processing");
}

async function notifyOrder(order: Record<string, unknown>, restaurant: Record<string, unknown>) {
  const recipients = await loadRecipients(String(order.restaurant_id), isPremiumRestaurant(restaurant) ? 3 : 1);
  if (!recipients.length) return { ok: false, needs_configuration: true, error: "Aucun numéro WhatsApp de réception configuré pour ce restaurant." };
  const results = await Promise.allSettled(recipients.map(async (recipient) => {
    const delivery = await claimDelivery(String(order.id), String(recipient.id));
    if (!delivery) return { recipient_id: recipient.id, skipped: true };
    try {
      return { recipient_id: recipient.id, ...(await sendToRecipient(order, recipient, delivery)) };
    } catch (error) {
      await markFailed(String(delivery.id), error);
      return { recipient_id: recipient.id, ok: false, error: errorText(error) };
    }
  }));
  return { ok: true, results: results.map((r) => r.status === "fulfilled" ? r.value : { ok: false, error: errorText(r.reason) }) };
}

async function sendNotification(body: Record<string, unknown>) {
  const restaurantId = String(body.restaurant_id ?? "");
  const orderId = String(body.order_id ?? "");
  const token = String(body.token ?? "");
  if (!restaurantId || !orderId || !token) return json({ error: "Paramètres de notification incomplets." }, 400);
  const restaurant = await getRestaurant(restaurantId);
  if (restaurant.order_notification_channel !== "whatsapp") return json({ skipped: true, reason: "email_channel_active" });
  const { data: order, error } = await service.from("orders").select(ORDER_COLUMNS)
    .eq("id", orderId).eq("restaurant_id", restaurantId).eq("email_notify_token", token).maybeSingle();
  if (error || !order) return json({ error: "Commande introuvable ou jeton invalide." }, 403);
  const result = await notifyOrder(order, restaurant);
  if (result.needs_configuration) return json({ error: result.error, needs_configuration: true }, 409);
  return json({ order_id: orderId, ...result });
}

async function retryNotification(req: Request, body: Record<string, unknown>) {
  const user = await authenticateUser(req);
  const restaurantId = String(body.restaurant_id ?? "");
  const deliveryId = String(body.delivery_id ?? "");
  if (!user || !restaurantId || !deliveryId) return json({ error: "Autorisation requise." }, 401);
  if (!(await canManageRestaurant(restaurantId, user.id))) return json({ error: "Accès refusé." }, 403);
  const { data: delivery } = await service.from("order_notification_deliveries")
    .select("id,order_id,recipient_id,status,attempts").eq("id", deliveryId).eq("channel", "whatsapp").maybeSingle();
  if (!delivery) return json({ error: "Envoi introuvable." }, 404);
  if (delivery.status !== "failed") return json({ error: "Seuls les envois en échec peuvent être relancés." }, 409);
  const { data: order } = await service.from("orders").select(ORDER_COLUMNS)
    .eq("id", delivery.order_id).eq("restaurant_id", restaurantId).maybeSingle();
  if (!order) return json({ error: "Commande introuvable." }, 404);
  const { data: recipient } = await service.from("restaurant_order_whatsapp_recipients")
    .select("id,phone,position,is_active").eq("id", delivery.recipient_id).eq("restaurant_id", restaurantId).maybeSingle();
  if (!recipient || !recipient.is_active) return json({ error: "Destinataire WhatsApp introuvable ou désactivé." }, 404);
  const { data: claimed } = await service.from("order_notification_deliveries")
    .update({ status: "processing", attempts: Number(delivery.attempts ?? 0) + 1, claimed_at: now(), updated_at: now() })
    .eq("id", delivery.id).eq("status", "failed").select("id,attempts").maybeSingle();
  if (!claimed) return json({ error: "Cette notification est déjà en cours de traitement ou a changé d’état." }, 409);
  try {
    return json({ retry: true, ...(await sendToRecipient(order, recipient, claimed)) });
  } catch (error) {
    await markFailed(String(delivery.id), error);
    return json({ ok: false, retry: true, error: errorText(error) }, 502);
  }
}


async function processQueue(req: Request) {
  const { data: ok, error: authError } = await service.rpc("verify_internal_cron_secret", { p_secret: req.headers.get("x-cron-secret") ?? "" });
  if (authError || ok !== true) return json({ ok: false, error: "Non autorisé." }, 401);
  const since = new Date(Date.now() - QUEUE_WINDOW_HOURS * 3600e3).toISOString();
  const report = { notified: 0, retried: 0, no_number: 0, errors: 0, unblocked: 0 };

  // 0. Envois restés « processing » plus de 10 min (fonction interrompue) : passés en échec pour relance.
  const { data: stuck } = await service.from("order_notification_deliveries")
    .update({ status: "failed", error: "Envoi interrompu (délai de traitement dépassé)", updated_at: now() })
    .eq("channel", "whatsapp").eq("status", "processing").lt("claimed_at", new Date(Date.now() - 600e3).toISOString())
    .select("id");
  report.unblocked = (stuck ?? []).length;

  // 1. Commandes récentes de restaurants WhatsApp sans aucune trace d'envoi (navigateur fermé, réseau…).
  const { data: pending } = await service.rpc("tr_whatsapp_orders_without_delivery", { p_since: since, p_limit: QUEUE_BATCH });
  for (const row of pending ?? []) {
    try {
      const restaurant = await getRestaurant(String(row.restaurant_id));
      if (restaurant.order_notification_channel !== "whatsapp") continue;
      const { data: order } = await service.from("orders").select(ORDER_COLUMNS).eq("id", row.order_id).maybeSingle();
      if (!order) continue;
      const result = await notifyOrder(order, restaurant);
      if (result.needs_configuration) report.no_number++; else report.notified++;
    } catch { report.errors++; }
  }

  // 2. Échecs temporaires à relancer (limite MAX_ATTEMPTS, attente croissante).
  const { data: failed } = await service.from("order_notification_deliveries")
    .select("id,order_id,recipient_id,attempts,updated_at,error")
    .eq("channel", "whatsapp").eq("status", "failed").gte("created_at", since).lt("attempts", MAX_ATTEMPTS)
    .order("updated_at", { ascending: true }).limit(QUEUE_BATCH);
  for (const d of failed ?? []) {
    if (PERMANENT_ERRORS.test(String(d.error ?? "")) || !retryDue(Number(d.attempts ?? 0), String(d.updated_at))) continue;
    const { data: order } = await service.from("orders").select(ORDER_COLUMNS).eq("id", d.order_id).maybeSingle();
    const { data: recipient } = await service.from("restaurant_order_whatsapp_recipients")
      .select("id,phone,is_active,restaurant_id").eq("id", d.recipient_id).maybeSingle();
    if (!order || !recipient?.is_active || recipient.restaurant_id !== order.restaurant_id) continue;
    const { data: claimed } = await service.from("order_notification_deliveries")
      .update({ status: "processing", attempts: Number(d.attempts ?? 0) + 1, claimed_at: now(), updated_at: now() })
      .eq("id", d.id).eq("status", "failed").select("id,attempts").maybeSingle();
    if (!claimed) continue;
    try { await sendToRecipient(order, recipient, claimed); report.retried++; }
    catch (error) { await markFailed(String(d.id), error); report.errors++; }
  }
  return json({ ok: true, ...report });
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Méthode non autorisée." }, 405);
  try {
    const body = await req.json().catch(() => ({}));
    const action = String(body?.action ?? "send");
    if (action === "process_queue") return await processQueue(req);
    if (action === "ensure_default") {
      const user = await authenticateUser(req);
      const restaurantId = String(body?.restaurant_id ?? "");
      if (!user || !restaurantId) return json({ error: "Autorisation requise." }, 401);
      if (!(await canManageRestaurant(restaurantId, user.id))) return json({ error: "Accès refusé." }, 403);
      return json({ ok: true, ...(await ensureDefaultRecipient(restaurantId)) });
    }
    if (action === "retry") return await retryNotification(req, body);
    return await sendNotification(body);
  } catch (error) {
    return json({ error: errorText(error) }, 500);
  }
});
