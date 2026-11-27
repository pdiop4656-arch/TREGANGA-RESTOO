// TerangaResto — notification WhatsApp des commandes, version multi-fournisseur. PROTOTYPE, non déployé.
// Reprend exactement le fonctionnement de send-order-whatsapp-notification v28 (jeton de commande,
// destinataires par restaurant, 1 ou 3 numéros selon l'abonnement, déduplication par
// order_notification_deliveries, relance des échecs) et ajoute :
//   - le choix du fournisseur : WHATSAPP_PROVIDER = "wasender" (défaut, comportement actuel) | "meta"
//   - un point d'entrée webhook Meta (vérification + statuts delivered/read/failed)
//   - le choix du destinataire par défaut : WHATSAPP_DEFAULT_RECIPIENT_MODE =
//       "platform" (défaut, actuel : WASENDER_DEFAULT_RECIPIENT) | "restaurant_phone" | "none"
import * as meta from "./meta.ts";

export interface Deps {
  service: any;                                  // client Supabase service_role (côté serveur uniquement)
  fetch: typeof fetch;
  env: (k: string) => string | undefined;
  authenticateUser: (req: Request) => Promise<{ id: string } | null>;
}

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (data: unknown, status = 200) => new Response(JSON.stringify(data), { status, headers: { ...corsHeaders, "Content-Type": "application/json; charset=utf-8" } });

export function normalizePhone(value: unknown): string {
  let raw = String(value ?? "").trim().replace(/[\s().-]/g, "");
  if (/^00\d+$/.test(raw)) raw = "+" + raw.slice(2);
  if (/^\d{9}$/.test(raw)) raw = "+221" + raw;
  if (/^221\d{9}$/.test(raw)) raw = "+" + raw;
  return /^\+\d{8,15}$/.test(raw) ? raw : "";
}

// Libellés identiques à la fonction actuelle
export function orderDisplayType(order: Record<string, unknown>): string {
  const ot = String(order.orderType ?? order.order_type ?? "").trim().toLowerCase();
  const dm = String(order.deliveryMode ?? order.delivery_mode ?? "").trim().toLowerCase();
  const rawType = String(order.type ?? "").trim(); const t = rawType.toLowerCase(); const table = String(order.table ?? "").trim();
  if (ot === "delivery" || t === "delivery" || t.startsWith("livraison")) return dm === "express" || t.includes("express") ? "Livraison express" : "Livraison";
  if (ot === "dine_in" || t === "dine_in" || t.startsWith("sur place")) return table ? `Sur place · Table ${table}` : (rawType || "Sur place");
  if (["pickup", "take_away", "takeaway"].includes(ot) || ["pickup", "take_away", "takeaway"].includes(t) || t.startsWith("à emporter") || t.startsWith("a emporter")) return "À emporter";
  if (t === "express" || dm === "express") return "Livraison express";
  return "Type de commande";
}
export function orderDisplayPayment(value: unknown): string {
  const raw = String(value ?? "").trim(); const k = raw.toLowerCase();
  const labels: Record<string, string> = { cash: "Espèces", on_delivery: "Paiement à la livraison", wave: "Wave", orange_money: "Orange Money", card: "Carte bancaire", credit_card: "Carte bancaire", bank_card: "Carte bancaire" };
  if (labels[k]) return labels[k];
  if (["orange money", "orange-money"].includes(k)) return "Orange Money";
  if (["espèces", "especes"].includes(k)) return "Espèces";
  if (["paiement à la livraison", "paiement a la livraison"].includes(k)) return "Paiement à la livraison";
  if (["carte bancaire", "carte", "credit card", "bank card"].includes(k)) return "Carte bancaire";
  return raw ? "Autre moyen de paiement" : "Moyen de paiement non précisé";
}

const ORDER_COLUMNS = 'id,restaurant_id,num,client,phone,type,"table",items,subtotal,delivery_fee,delivery_mode,delivery_zone,total,pay,notes,address,email_notify_token';

export function createHandler(d: Deps) {
  const provider = (d.env("WHATSAPP_PROVIDER") ?? "wasender").toLowerCase();
  const metaCfg = meta.configFromEnv(d.env);

  async function getRestaurant(id: string) {
    const { data, error } = await d.service.from("restaurants").select("id,phone,plan,subscription_status,current_period_end,order_notification_channel").eq("id", id).maybeSingle();
    if (error) throw new Error("Impossible de vérifier le restaurant.");
    if (!data) throw new Error("Restaurant introuvable.");
    return data;
  }
  const isPremium = (r: any) => r.plan === "pro" && r.subscription_status === "active" && (!r.current_period_end || new Date(String(r.current_period_end)).getTime() > Date.now());

  async function canManage(restaurantId: string, userId: string) {
    const [{ data: r }, { data: s }] = await Promise.all([
      d.service.from("restaurants").select("owner_id").eq("id", restaurantId).maybeSingle(),
      d.service.from("staff").select("id").eq("restaurant_id", restaurantId).eq("user_id", userId).eq("status", "Actif").maybeSingle(),
    ]);
    return !!r && (r.owner_id === userId || !!s);
  }

  async function loadRecipients(restaurantId: string, max: number) {
    const { data, error } = await d.service.from("restaurant_order_whatsapp_recipients").select("id,phone,position,is_active").eq("restaurant_id", restaurantId).eq("is_active", true).order("position", { ascending: true }).limit(max);
    if (error) throw new Error("Impossible de charger les destinataires WhatsApp.");
    return data ?? [];
  }

  async function ensureDefault(restaurantId: string) {
    const restaurant = await getRestaurant(restaurantId);
    const existing = await loadRecipients(restaurantId, 3);
    if (existing.length) return existing;
    const mode = (d.env("WHATSAPP_DEFAULT_RECIPIENT_MODE") ?? "platform").toLowerCase();
    let phone = "";
    if (mode === "platform") phone = normalizePhone(d.env("WASENDER_DEFAULT_RECIPIENT"));
    else if (mode === "restaurant_phone") phone = normalizePhone(restaurant.phone);
    if (!phone) return []; // aucun numéro commun : le restaurateur configure le sien dans Paramètres
    const { data, error } = await d.service.from("restaurant_order_whatsapp_recipients").insert({ restaurant_id: restaurantId, phone, position: 1, is_active: true }).select("id,phone,position,is_active").single();
    if (error) throw new Error(error.message || "Impossible de créer le destinataire WhatsApp par défaut.");
    return data ? [data] : [];
  }

  async function claim(orderId: string, recipientId: string) {
    const now = () => new Date().toISOString();
    const { data: created, error: insErr } = await d.service.from("order_notification_deliveries").insert({ order_id: orderId, recipient_id: recipientId, channel: "whatsapp", status: "pending", attempts: 0 }).select("id,status,attempts").maybeSingle();
    if (!insErr && created) {
      const { data, error } = await d.service.from("order_notification_deliveries").update({ status: "processing", attempts: 1, claimed_at: now(), updated_at: now() }).eq("id", created.id).eq("status", "pending").select("id,attempts").maybeSingle();
      return data && !error ? data : null;
    }
    if (insErr?.code !== "23505") throw new Error(insErr?.message || "Impossible de préparer l’envoi WhatsApp.");
    const { data: ex } = await d.service.from("order_notification_deliveries").select("id,status,attempts").eq("order_id", orderId).eq("recipient_id", recipientId).eq("channel", "whatsapp").maybeSingle();
    if (!ex || ex.status !== "pending") return null; // déjà envoyé / en cours : pas de doublon
    const { data, error } = await d.service.from("order_notification_deliveries").update({ status: "processing", attempts: Number(ex.attempts ?? 0) + 1, claimed_at: now(), updated_at: now() }).eq("id", ex.id).eq("status", "pending").select("id,attempts").maybeSingle();
    return data && !error ? data : null;
  }

  async function wasenderText(order: Record<string, unknown>) {
    const items = Array.isArray(order.items) ? order.items as any[] : [];
    const lines = items.map((it) => `• ${String(it?.name ?? "Produit")}${it?.variant ? ` · ${it.variant}` : ""} × ${Number(it?.qty ?? 1) || 1}`);
    const fee = Number(order.delivery_fee ?? 0) || 0; const s = (v: unknown) => String(v ?? "").trim() || "—";
    return [`🔔 Nouvelle commande #${s(order.num)}`, "", `👤 Client : ${s(order.client)}`, `📞 Téléphone : ${s(order.phone)}`, "", "🛍️ Produits :", lines.length ? lines.join("\n") : "• —", "",
      `💵 Sous-total : ${meta.formatMoney(order.subtotal)}`, `🚚 Livraison : ${meta.formatMoney(fee)}${order.delivery_zone ? ` · ${s(order.delivery_zone)}` : ""}`,
      `📦 Type : ${orderDisplayType(order)}`, `📍 Adresse : ${s(order.address)}`, `💳 Paiement : ${orderDisplayPayment(order.pay)}`, `💰 Total : ${meta.formatMoney(order.total)}`, `📝 Notes : ${s(order.notes)}`].join("\n");
  }

  async function sendOne(order: Record<string, unknown>, phoneE164: string): Promise<string | null> {
    if (provider === "meta") {
      if (!metaCfg) throw new Error("Configuration Meta WhatsApp incomplète côté serveur.");
      return await meta.sendTemplate(d.fetch, metaCfg, phoneE164, meta.templateParams(order, { type: orderDisplayType(order), payment: orderDisplayPayment(order.pay) }));
    }
    const key = d.env("WASENDER_API_KEY"); if (!key) throw new Error("WASENDER_API_KEY n’est pas configuré côté serveur.");
    const res = await d.fetch("https://api.wasender.dev/messages/text", { method: "POST", headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" }, body: JSON.stringify({ to: phoneE164.replace(/^\+/, ""), body: await wasenderText(order) }) });
    let p: any = null; try { p = await res.json(); } catch { p = null; }
    if (!res.ok) throw new Error(String(p?.message || p?.error || `Wasender HTTP ${res.status}`));
    return p?.data?.msgId || p?.msgId || p?.id || null;
  }

  async function deliver(order: Record<string, unknown>, recipient: any, delivery: any) {
    const phone = normalizePhone(recipient.phone); if (!phone) throw new Error("Numéro WhatsApp de réception invalide.");
    const id = await sendOne(order, phone);
    const now = new Date().toISOString();
    const { error } = await d.service.from("order_notification_deliveries").update({ status: "sent", provider_message_id: id ? `${provider}:${id}` : null, sent_at: now, updated_at: now, error: null }).eq("id", delivery.id).eq("status", "processing");
    if (error) throw new Error("Notification envoyée mais impossible d’enregistrer son statut.");
    return { ok: true, provider, provider_message_id: id };
  }
  async function markFailed(id: string, err: unknown) {
    await d.service.from("order_notification_deliveries").update({ status: "failed", error: String(err instanceof Error ? err.message : err).slice(0, 500), updated_at: new Date().toISOString() }).eq("id", id).eq("status", "processing");
  }

  async function send(body: any) {
    const restaurantId = String(body.restaurant_id ?? ""), orderId = String(body.order_id ?? ""), token = String(body.token ?? "");
    if (!restaurantId || !orderId || !token) return json({ error: "Paramètres de notification incomplets." }, 400);
    const restaurant = await getRestaurant(restaurantId);
    if (restaurant.order_notification_channel !== "whatsapp") return json({ skipped: true, reason: "email_channel_active" });
    // le jeton de la commande ET l'identifiant du restaurant doivent correspondre : un restaurant ne reçoit que ses commandes
    const { data: order, error } = await d.service.from("orders").select(ORDER_COLUMNS).eq("id", orderId).eq("restaurant_id", restaurantId).eq("email_notify_token", token).maybeSingle();
    if (error || !order) return json({ error: "Commande introuvable ou jeton invalide." }, 403);
    const recipients = await loadRecipients(restaurantId, isPremium(restaurant) ? 3 : 1);
    if (!recipients.length) return json({ error: "Aucun numéro WhatsApp de réception configuré." }, 409);
    const results = await Promise.allSettled(recipients.map(async (r: any) => {
      const delivery = await claim(orderId, r.id);
      if (!delivery) return { phone: r.phone, skipped: true };
      try { return { phone: r.phone, ...(await deliver(order, r, delivery)) }; }
      catch (e) { await markFailed(String(delivery.id), e); return { phone: r.phone, ok: false, error: String(e instanceof Error ? e.message : e) }; }
    }));
    return json({ ok: true, order_id: orderId, results: results.map((x) => x.status === "fulfilled" ? x.value : { ok: false, error: String(x.reason ?? "Erreur inconnue") }) });
  }

  async function retry(req: Request, body: any) {
    const user = await d.authenticateUser(req);
    const restaurantId = String(body.restaurant_id ?? ""), deliveryId = String(body.delivery_id ?? "");
    if (!user || !restaurantId || !deliveryId) return json({ error: "Autorisation requise." }, 401);
    if (!(await canManage(restaurantId, user.id))) return json({ error: "Accès refusé." }, 403);
    const { data: del } = await d.service.from("order_notification_deliveries").select("id,order_id,recipient_id,status,attempts").eq("id", deliveryId).eq("channel", "whatsapp").maybeSingle();
    if (!del) return json({ error: "Envoi introuvable." }, 404);
    if (del.status !== "failed") return json({ error: "Seuls les envois en échec peuvent être relancés." }, 409);
    const { data: order } = await d.service.from("orders").select(ORDER_COLUMNS).eq("id", del.order_id).eq("restaurant_id", restaurantId).maybeSingle();
    if (!order) return json({ error: "Commande introuvable." }, 404);
    const { data: rec } = await d.service.from("restaurant_order_whatsapp_recipients").select("id,phone,position,is_active").eq("id", del.recipient_id).eq("restaurant_id", restaurantId).maybeSingle();
    if (!rec || !rec.is_active) return json({ error: "Destinataire WhatsApp introuvable ou désactivé." }, 404);
    const { data: claimed } = await d.service.from("order_notification_deliveries").update({ status: "processing", attempts: Number(del.attempts ?? 0) + 1, claimed_at: new Date().toISOString(), updated_at: new Date().toISOString() }).eq("id", del.id).eq("status", "failed").select("id,attempts").maybeSingle();
    if (!claimed) return json({ error: "Cette notification est déjà en cours de traitement ou a changé d’état." }, 409);
    try { return json({ retry: true, ...(await deliver(order, rec, claimed)) }); }
    catch (e) { await markFailed(String(del.id), e); return json({ ok: false, retry: true, error: String(e instanceof Error ? e.message : e) }, 502); }
  }

  // Webhook Meta : GET = vérification de l'abonnement ; POST = statuts signés
  async function webhook(req: Request) {
    const url = new URL(req.url);
    if (req.method === "GET") {
      const ok = url.searchParams.get("hub.mode") === "subscribe" && !!d.env("META_WA_VERIFY_TOKEN") && url.searchParams.get("hub.verify_token") === d.env("META_WA_VERIFY_TOKEN");
      return ok ? new Response(url.searchParams.get("hub.challenge") ?? "", { status: 200 }) : new Response("forbidden", { status: 403 });
    }
    const raw = await req.text();
    if (!(await meta.verifySignature(d.env("META_WA_APP_SECRET") ?? "", raw, req.headers.get("x-hub-signature-256")))) return new Response("invalid signature", { status: 401 });
    let body: any = null; try { body = JSON.parse(raw); } catch { return new Response("bad json", { status: 400 }); }
    for (const ev of meta.parseStatuses(body)) {
      const ref = `meta:${ev.messageId}`;
      if (ev.status === "failed") await d.service.from("order_notification_deliveries").update({ status: "failed", error: (ev.error ?? "Échec signalé par WhatsApp").slice(0, 500), updated_at: new Date().toISOString() }).eq("provider_message_id", ref).eq("status", "sent");
      else await d.service.from("order_notification_deliveries").update({ updated_at: new Date().toISOString() }).eq("provider_message_id", ref);
      // delivered_at / read_at : colonnes proposées dans migration-proposee.sql (non appliquée)
    }
    return new Response("ok", { status: 200 }); // toujours 200 pour éviter les renvois en boucle de Meta
  }

  return async (req: Request): Promise<Response> => {
    const url = new URL(req.url);
    if (url.searchParams.has("webhook")) return webhook(req);
    if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
    if (req.method !== "POST") return json({ error: "Méthode non autorisée." }, 405);
    try {
      const body = await req.json().catch(() => ({}));
      const action = String(body?.action ?? "send");
      if (action === "ensure_default") {
        const user = await d.authenticateUser(req); const rid = String(body?.restaurant_id ?? "");
        if (!user || !rid) return json({ error: "Autorisation requise." }, 401);
        if (!(await canManage(rid, user.id))) return json({ error: "Accès refusé." }, 403);
        return json({ ok: true, recipients: await ensureDefault(rid) });
      }
      if (action === "retry") return await retry(req, body);
      return await send(body);
    } catch (e) { return json({ error: String(e instanceof Error ? e.message : e) }, 500); }
  };
}
