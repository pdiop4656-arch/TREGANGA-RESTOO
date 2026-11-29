import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL") ?? "";
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
const SUPABASE_ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY") ?? "";
const WASENDER_API_KEY = Deno.env.get("WASENDER_API_KEY") ?? "";
const WASENDER_DEFAULT_RECIPIENT = Deno.env.get("WASENDER_DEFAULT_RECIPIENT") ?? "";
const WASENDER_URL = "https://api.wasender.dev/messages/text";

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

function normalizePhone(value: unknown): string {
  let raw = String(value ?? "").trim().replace(/[\s().-]/g, "");
  if (/^00\d+$/.test(raw)) raw = "+" + raw.slice(2);
  if (/^\d{9}$/.test(raw)) raw = "+221" + raw;
  if (/^221\d{9}$/.test(raw)) raw = "+" + raw;
  if (!/^\+\d{8,15}$/.test(raw)) return "";
  return raw;
}

function providerPhone(phone: string): string {
  return phone.startsWith("+") ? phone.slice(1) : phone;
}

function formatMoney(value: unknown): string {
  const n = Number(value ?? 0) || 0;
  return new Intl.NumberFormat("fr-FR").format(n) + " FCFA";
}

function safeText(value: unknown, fallback = "—"): string {
  const s = String(value ?? "").trim();
  return s || fallback;
}

/* Même logique de présentation que le tableau de bord et l'e-mail :
   les valeurs techniques restent intactes en base et ne servent qu'à
   déterminer le libellé français destiné au restaurateur. */
function orderDisplayType(order: Record<string, unknown>): string {
  const rawOrderType = String(order.orderType ?? order.order_type ?? "").trim().toLowerCase();
  const rawDeliveryMode = String(order.deliveryMode ?? order.delivery_mode ?? "").trim().toLowerCase();
  const rawType = String(order.type ?? "").trim();
  const rawTable = String(order.table ?? "").trim();
  const normalizedType = rawType.toLowerCase();

  if (rawOrderType === "delivery" || normalizedType === "delivery" || normalizedType.startsWith("livraison")) {
    return rawDeliveryMode === "express" || normalizedType.includes("express")
      ? "Livraison express"
      : "Livraison";
  }
  if (rawOrderType === "dine_in" || normalizedType === "dine_in" || normalizedType.startsWith("sur place")) {
    if (rawTable) return `Sur place · Table ${rawTable}`;
    return rawType || "Sur place";
  }
  if (["pickup", "take_away", "takeaway"].includes(rawOrderType) || ["pickup", "take_away", "takeaway"].includes(normalizedType) || normalizedType.startsWith("à emporter") || normalizedType.startsWith("a emporter")) return "À emporter";
  if (normalizedType === "express" || rawDeliveryMode === "express") return "Livraison express";
  return "Type de commande";
}

function orderDisplayPayment(value: unknown): string {
  const raw = String(value ?? "").trim();
  const key = raw.toLowerCase();
  const labels: Record<string, string> = {
    cash: "Espèces",
    on_delivery: "Paiement à la livraison",
    wave: "Wave",
    orange_money: "Orange Money",
    card: "Carte bancaire",
    credit_card: "Carte bancaire",
    bank_card: "Carte bancaire",
  };
  if (labels[key]) return labels[key];
  if (["orange money", "orange-money"].includes(key)) return "Orange Money";
  if (["espèces", "especes"].includes(key)) return "Espèces";
  if (["paiement à la livraison", "paiement a la livraison"].includes(key)) return "Paiement à la livraison";
  if (["carte bancaire", "carte", "credit card", "bank card"].includes(key)) return "Carte bancaire";
  return raw ? "Autre moyen de paiement" : "Moyen de paiement non précisé";
}

function buildOrderMessage(order: Record<string, unknown>): string {
  const items = Array.isArray(order.items) ? order.items : [];
  const lines = items.map((item: any) => {
    const name = safeText(item?.name, "Produit");
    const qty = Number(item?.qty ?? 1) || 1;
    const variant = item?.variant ? ` · ${safeText(item.variant)}` : "";
    return `• ${name}${variant} × ${qty}`;
  });

  const orderType = orderDisplayType(order);
  const deliveryFee = Number(order.delivery_fee ?? 0) || 0;
  const address = safeText(order.address);
  const payment = orderDisplayPayment(order.pay);
  const notes = safeText(order.notes);

  return [
    `🔔 Nouvelle commande #${safeText(order.num)}`,
    "",
    `👤 Client : ${safeText(order.client)}`,
    `📞 Téléphone : ${safeText(order.phone)}`,
    "",
    "🛍️ Produits :",
    lines.length ? lines.join("\n") : "• —",
    "",
    `💵 Sous-total : ${formatMoney(order.subtotal)}`,
    `🚚 Livraison : ${formatMoney(deliveryFee)}${order.delivery_zone ? ` · ${safeText(order.delivery_zone)}` : ""}`,
    `📦 Type : ${orderType}`,
    `📍 Adresse : ${address}`,
    `💳 Paiement : ${payment}`,
    `💰 Total : ${formatMoney(order.total)}`,
    `📝 Notes : ${notes}`,
  ].join("\n");
}

async function authenticateUser(req: Request) {
  const authHeader = req.headers.get("Authorization") ?? "";
  const token = authHeader.replace(/^Bearer\s+/i, "").trim();
  if (!token || !SUPABASE_ANON_KEY) return null;
  const authClient = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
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
  const { data, error } = await service
    .from("restaurants")
    .select("id,plan,subscription_status,current_period_end,order_notification_channel")
    .eq("id", restaurantId)
    .maybeSingle();
  if (error) throw new Error("Impossible de vérifier le restaurant.");
  if (!data) throw new Error("Restaurant introuvable.");
  return data;
}

function isPremiumRestaurant(restaurant: Record<string, unknown>): boolean {
  if (restaurant.plan !== "pro" || restaurant.subscription_status !== "active") return false;
  if (!restaurant.current_period_end) return true;
  return new Date(String(restaurant.current_period_end)).getTime() > Date.now();
}

async function ensureDefaultRecipient(restaurantId: string) {
  const restaurant = await getRestaurant(restaurantId);
  if (!WASENDER_DEFAULT_RECIPIENT) {
    throw new Error("WASENDER_DEFAULT_RECIPIENT n’est pas configuré côté serveur.");
  }
  const phone = normalizePhone(WASENDER_DEFAULT_RECIPIENT);
  if (!phone) throw new Error("WASENDER_DEFAULT_RECIPIENT est invalide.");

  const { data: existing, error: existingError } = await service
    .from("restaurant_order_whatsapp_recipients")
    .select("id,phone,position,is_active")
    .eq("restaurant_id", restaurantId)
    .eq("is_active", true)
    .order("position", { ascending: true });
  if (existingError) throw new Error("Impossible de lire les destinataires WhatsApp.");

  if ((existing ?? []).length > 0) return existing;

  const { data: inserted, error: insertError } = await service
    .from("restaurant_order_whatsapp_recipients")
    .insert({ restaurant_id: restaurantId, phone, position: 1, is_active: true })
    .select("id,phone,position,is_active")
    .single();
  if (insertError) throw new Error(insertError.message || "Impossible de créer le destinataire WhatsApp par défaut.");
  return inserted ? [inserted] : [];
}

async function loadRecipients(restaurantId: string, max: number) {
  const { data, error } = await service
    .from("restaurant_order_whatsapp_recipients")
    .select("id,phone,position,is_active")
    .eq("restaurant_id", restaurantId)
    .eq("is_active", true)
    .order("position", { ascending: true })
    .limit(max);
  if (error) throw new Error("Impossible de charger les destinataires WhatsApp.");
  return data ?? [];
}

async function claimDelivery(orderId: string, recipientId: string) {
  const { data: created, error: insertError } = await service
    .from("order_notification_deliveries")
    .insert({
      order_id: orderId,
      recipient_id: recipientId,
      channel: "whatsapp",
      status: "pending",
      attempts: 0,
    })
    .select("id,status,attempts")
    .maybeSingle();

  if (!insertError && created) {
    const { data: claimed, error: claimError } = await service
      .from("order_notification_deliveries")
      .update({ status: "processing", attempts: 1, claimed_at: new Date().toISOString(), updated_at: new Date().toISOString() })
      .eq("id", created.id)
      .eq("status", "pending")
      .select("id,attempts")
      .maybeSingle();
    return claimed && !claimError ? claimed : null;
  }

  if (insertError?.code !== "23505") throw new Error(insertError?.message || "Impossible de préparer l’envoi WhatsApp.");

  const { data: existing, error: existingError } = await service
    .from("order_notification_deliveries")
    .select("id,status,attempts")
    .eq("order_id", orderId)
    .eq("recipient_id", recipientId)
    .eq("channel", "whatsapp")
    .maybeSingle();
  if (existingError || !existing) return null;
  if (existing.status !== "pending") return null;

  const { data: claimed, error: claimError } = await service
    .from("order_notification_deliveries")
    .update({ status: "processing", attempts: Number(existing.attempts ?? 0) + 1, claimed_at: new Date().toISOString(), updated_at: new Date().toISOString() })
    .eq("id", existing.id)
    .eq("status", "pending")
    .select("id,attempts")
    .maybeSingle();
  return claimed && !claimError ? claimed : null;
}

async function sendToRecipient(order: Record<string, unknown>, recipient: Record<string, unknown>, delivery: Record<string, unknown>) {
  if (!WASENDER_API_KEY) throw new Error("WASENDER_API_KEY n’est pas configuré côté serveur.");
  const normalized = normalizePhone(recipient.phone);
  if (!normalized) throw new Error("Numéro WhatsApp de réception invalide.");

  const response = await fetch(WASENDER_URL, {
    method: "POST",
    headers: {
      "Authorization": `Bearer ${WASENDER_API_KEY}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      to: providerPhone(normalized),
      body: buildOrderMessage(order),
    }),
  });

  let payload: any = null;
  try { payload = await response.json(); } catch { payload = null; }

  if (!response.ok) {
    const providerError = payload?.message || payload?.error || `Wasender HTTP ${response.status}`;
    throw new Error(String(providerError));
  }

  const providerMessageId = payload?.data?.msgId || payload?.msgId || payload?.id || null;
  const { error: updateError } = await service
    .from("order_notification_deliveries")
    .update({ status: "sent", provider_message_id: providerMessageId, sent_at: new Date().toISOString(), updated_at: new Date().toISOString(), error: null })
    .eq("id", delivery.id)
    .eq("status", "processing");
  if (updateError) throw new Error("Notification envoyée mais impossible d’enregistrer son statut.");
  return { ok: true, provider_message_id: providerMessageId };
}

async function markFailed(deliveryId: string, error: unknown) {
  await service.from("order_notification_deliveries").update({
    status: "failed",
    error: String(error instanceof Error ? error.message : error),
    updated_at: new Date().toISOString(),
  }).eq("id", deliveryId).eq("status", "processing");
}

async function sendNotification(body: Record<string, unknown>) {
  const restaurantId = String(body.restaurant_id ?? "");
  const orderId = String(body.order_id ?? "");
  const token = String(body.token ?? "");
  if (!restaurantId || !orderId || !token) return json({ error: "Paramètres de notification incomplets." }, 400);

  const restaurant = await getRestaurant(restaurantId);
  if (restaurant.order_notification_channel !== "whatsapp") return json({ skipped: true, reason: "email_channel_active" });

  const { data: order, error: orderError } = await service
    .from("orders")
    .select("id,restaurant_id,num,client,phone,type,\"table\",items,subtotal,delivery_fee,delivery_mode,delivery_zone,total,pay,notes,address,email_notify_token")
    .eq("id", orderId)
    .eq("restaurant_id", restaurantId)
    .eq("email_notify_token", token)
    .maybeSingle();
  if (orderError || !order) return json({ error: "Commande introuvable ou jeton invalide." }, 403);

  const maxRecipients = isPremiumRestaurant(restaurant) ? 3 : 1;
  const recipients = await loadRecipients(restaurantId, maxRecipients);
  if (!recipients.length) return json({ error: "Aucun numéro WhatsApp de réception configuré." }, 409);

  const results = await Promise.allSettled(recipients.map(async (recipient) => {
    const delivery = await claimDelivery(orderId, recipient.id);
    if (!delivery) return { phone: recipient.phone, skipped: true };
    try {
      const result = await sendToRecipient(order, recipient, delivery);
      return { phone: recipient.phone, ...result };
    } catch (error) {
      await markFailed(String(delivery.id), error);
      return { phone: recipient.phone, ok: false, error: String(error instanceof Error ? error.message : error) };
    }
  }));

  return json({
    ok: true,
    order_id: orderId,
    results: results.map((result) => result.status === "fulfilled" ? result.value : { ok: false, error: String(result.reason ?? "Erreur inconnue") }),
  });
}

async function retryNotification(req: Request, body: Record<string, unknown>) {
  const user = await authenticateUser(req);
  const restaurantId = String(body.restaurant_id ?? "");
  const deliveryId = String(body.delivery_id ?? "");
  if (!user || !restaurantId || !deliveryId) return json({ error: "Autorisation requise." }, 401);
  if (!(await canManageRestaurant(restaurantId, user.id))) return json({ error: "Accès refusé." }, 403);

  const { data: delivery, error: deliveryError } = await service
    .from("order_notification_deliveries")
    .select("id,order_id,recipient_id,status,attempts")
    .eq("id", deliveryId)
    .eq("channel", "whatsapp")
    .maybeSingle();
  if (deliveryError || !delivery) return json({ error: "Envoi introuvable." }, 404);
  if (delivery.status !== "failed") return json({ error: "Seuls les envois en échec peuvent être relancés." }, 409);

  const { data: order, error: orderError } = await service
    .from("orders")
    .select("id,restaurant_id,num,client,phone,type,\"table\",items,subtotal,delivery_fee,delivery_mode,delivery_zone,total,pay,notes,address,email_notify_token")
    .eq("id", delivery.order_id)
    .eq("restaurant_id", restaurantId)
    .maybeSingle();
  if (orderError || !order) return json({ error: "Commande introuvable." }, 404);

  const { data: recipient, error: recipientError } = await service
    .from("restaurant_order_whatsapp_recipients")
    .select("id,phone,position,is_active")
    .eq("id", delivery.recipient_id)
    .eq("restaurant_id", restaurantId)
    .maybeSingle();
  if (recipientError || !recipient || !recipient.is_active) return json({ error: "Destinataire WhatsApp introuvable ou désactivé." }, 404);

  const { data: claimed, error: claimError } = await service
    .from("order_notification_deliveries")
    .update({ status: "processing", attempts: Number(delivery.attempts ?? 0) + 1, claimed_at: new Date().toISOString(), updated_at: new Date().toISOString() })
    .eq("id", delivery.id)
    .eq("status", "failed")
    .select("id,attempts")
    .maybeSingle();
  if (claimError || !claimed) return json({ error: "Cette notification est déjà en cours de traitement ou a changé d’état." }, 409);

  try {
    const result = await sendToRecipient(order, recipient, claimed);
    return json({ ok: true, retry: true, ...result });
  } catch (error) {
    await markFailed(String(delivery.id), error);
    return json({ ok: false, retry: true, error: String(error instanceof Error ? error.message : error) }, 502);
  }
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Méthode non autorisée." }, 405);

  try {
    const body = await req.json().catch(() => ({}));
    const action = String(body?.action ?? "send");

    if (action === "ensure_default") {
      const user = await authenticateUser(req);
      const restaurantId = String(body?.restaurant_id ?? "");
      if (!user || !restaurantId) return json({ error: "Autorisation requise." }, 401);
      if (!(await canManageRestaurant(restaurantId, user.id))) return json({ error: "Accès refusé." }, 403);
      const recipients = await ensureDefaultRecipient(restaurantId);
      return json({ ok: true, recipients });
    }

    if (action === "retry") return await retryNotification(req, body);
    return await sendNotification(body);
  } catch (error) {
    return json({ error: String(error instanceof Error ? error.message : error) }, 500);
  }
});
