import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

// v64 — ajout : notification « Nouvelle réservation » (body.reservation_id + jeton à usage unique fourni par tr_reserver),
// mêmes règles que les commandes (canal e-mail choisi par le restaurant, canal disponible, adresse vérifiée ou du
// propriétaire, journal tr_envois_email_commande). La partie commandes est inchangée.
// v62 — par rapport à la v61 déployée : l'envoi n'a lieu que si le restaurant a ACTIVÉ le canal e-mail
// et si TerangaResto le laisse disponible (tr_canal_effectif). Chaque tentative est enregistrée dans
// tr_envois_email_commande (envoye / echec / ignore) pour l'état réel du service. Le contenu de l'e-mail
// est inchangé.

const SUPABASE_URL = Deno.env.get("SUPABASE_URL") ?? "";
const SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
const RESEND_API_KEY = Deno.env.get("RESEND_API_KEY") ?? "";
const RESEND_FROM_EMAIL =
  Deno.env.get("RESEND_FROM_EMAIL") ??
  "Teranga Resto <noreply@terangaresto.com>";

const admin = createClient(SUPABASE_URL, SERVICE_ROLE_KEY);

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...corsHeaders,
      "Content-Type": "application/json; charset=utf-8",
    },
  });
}

async function journaliser(
  restaurantId: string,
  orderId: string | null,
  statut: "envoye" | "echec" | "ignore",
  motif: string | null,
) {
  try {
    await admin.from("tr_envois_email_commande").insert({
      restaurant_id: restaurantId,
      order_id: orderId,
      statut,
      motif: motif ? String(motif).slice(0, 300) : null,
    });
  } catch (e) {
    console.warn("Journal d'envoi indisponible:", e);
  }
}

function esc(value: unknown): string {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function money(value: unknown): string {
  const n = Number(value ?? 0);
  return Number.isFinite(n)
    ? Math.round(n).toLocaleString("fr-FR")
    : "0";
}

function asArray(value: unknown): any[] {
  if (Array.isArray(value)) return value;
  if (typeof value === "string") {
    try {
      const parsed = JSON.parse(value);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }
  return [];
}

function cleanText(value: unknown): string {
  return String(value ?? "").trim();
}

function normalizeKey(value: unknown): string {
  return cleanText(value).toLocaleLowerCase("fr-FR");
}

function isHttpUrl(value: unknown): value is string {
  return typeof value === "string" && /^https?:\/\/\S+$/i.test(value.trim());
}

function parseDataImage(value: unknown) {
  if (typeof value !== "string") return null;
  const match = value.trim().match(
    /^data:(image\/[a-z0-9.+-]+);base64,([a-z0-9+/=\s]+)$/i,
  );
  if (!match) return null;
  return {
    contentType: match[1].toLowerCase(),
    content: match[2].replace(/\s+/g, ""),
  };
}

function safePhone(value: unknown): string {
  return cleanText(value).replace(/[^0-9+*#]/g, "");
}

function frenchPaymentLabel(value: unknown): string {
  const key = normalizeKey(value).replace(/[ -]+/g, "_");
  const labels: Record<string, string> = {
    cash: "Espèces",
    especes: "Espèces",
    on_delivery: "Paiement à la livraison",
    paiement_a_la_livraison: "Paiement à la livraison",
    wave: "Wave",
    orange_money: "Orange Money",
    orange: "Orange Money",
    card: "Carte bancaire",
    carte: "Carte bancaire",
    credit_card: "Carte bancaire",
  };
  return labels[key] ?? (cleanText(value) || "Non précisé");
}

function frenchModeLabel(value: unknown): string {
  const key = normalizeKey(value).replace(/[ -]+/g, "_");
  const labels: Record<string, string> = {
    delivery: "Livraison",
    livraison: "Livraison",
    own: "Livraison du restaurant",
    restaurant: "Livraison du restaurant",
    express: "Livraison express",
    dine_in: "Sur place",
    sur_place: "Sur place",
    pickup: "À emporter",
    take_away: "À emporter",
    a_emporter: "À emporter",
  };
  return labels[key] ?? (cleanText(value) || "—");
}

function isDeliveryOrder(order: any): boolean {
  const raw = [order?.order_type, order?.orderType, order?.type]
    .map(cleanText)
    .join(" ");
  return /livraison|delivery/i.test(raw);
}

function productImage(product: any): string {
  const gallery = asArray(product?.gallery_photos);
  const candidates = [...gallery, product?.photo];
  for (const candidate of candidates) {
    if (isHttpUrl(candidate)) return candidate.trim();
    if (parseDataImage(candidate)) return String(candidate).trim();
  }
  return "";
}

function normalizeItemPhoto(item: any): string {
  for (const key of ["photo", "image", "image_url", "photo_url"]) {
    const candidate = item?.[key];
    if (isHttpUrl(candidate)) return candidate.trim();
    if (parseDataImage(candidate)) return String(candidate).trim();
  }
  return "";
}

function selectedZone(resto: any, order: any): any | null {
  const delivery = resto?.delivery && typeof resto.delivery === "object"
    ? resto.delivery
    : {};
  const zones = asArray(delivery?.zones);
  const raw = cleanText(order?.delivery_zone ?? order?.deliveryZone);
  if (!raw) return null;

  const byId = zones.find((z: any) => normalizeKey(z?.id) === normalizeKey(raw));
  if (byId) return byId;

  const byName = zones.find(
    (z: any) => normalizeKey(z?.name) === normalizeKey(raw),
  );
  if (byName) return byName;

  return null;
}

function exactConfiguredDelivery(resto: any, order: any): number {
  if (!isDeliveryOrder(order)) return 0;

  const delivery = resto?.delivery && typeof resto.delivery === "object"
    ? resto.delivery
    : {};

  const explicitMode = cleanText(
    order?.delivery_mode ?? order?.deliveryMode,
  );

  // The current public order bridge stores delivery_zone but may not store
  // delivery_mode. If a real mode is present, honor it exactly.
  if (normalizeKey(explicitMode) === "express") {
    return Math.max(
      0,
      Number(delivery?.modes?.express?.fee ?? 0) || 0,
    );
  }

  const zone = selectedZone(resto, order);
  if (zone) {
    return Math.max(0, Number(zone?.fee ?? 0) || 0);
  }

  // Final fallback only when the order genuinely has no zone. This is the
  // restaurant's configured default fee; nothing is added on top of it.
  return Math.max(0, Number(delivery?.fee ?? 0) || 0);
}

function computeSubtotal(items: any[]): number {
  return items.reduce((sum, item) => {
    const price = Number(item?.price ?? item?.unitPrice ?? item?.unit_price ?? 0);
    const qty = Math.max(1, Number(item?.qty ?? item?.quantity ?? 1) || 1);
    return sum + (Number.isFinite(price) ? price * qty : 0);
  }, 0);
}

function itemLine(item: any): number {
  const price = Number(item?.price ?? item?.unitPrice ?? item?.unit_price ?? 0);
  const qty = Math.max(1, Number(item?.qty ?? item?.quantity ?? 1) || 1);
  return Math.round((Number.isFinite(price) ? price : 0) * qty);
}


function dateLongueFr(d: string): string {
  try { return new Date(d + "T12:00:00Z").toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }); }
  catch (_e) { return d; }
}
async function notifierReservation(body: any) {
  const restaurantId = cleanText(body.restaurant_id);
  const reservationId = cleanText(body.reservation_id);
  const token = cleanText(body.token);
  if (!restaurantId || !reservationId || !token) return json({ error: "Paramètres invalides." }, 400);
  const [{ data: restaurant }, { data: r }] = await Promise.all([
    admin.from("restaurants").select("id,name,owner_id,order_notification_email,order_notification_email_verified,order_notification_channel").eq("id", restaurantId).single(),
    admin.from("tr_reservations").select("*").eq("id", reservationId).eq("restaurant_id", restaurantId).eq("notif_jeton", token).single(),
  ]);
  if (!restaurant) return json({ error: "Restaurant introuvable." }, 404);
  if (!r) return json({ error: "Réservation introuvable ou jeton déjà utilisé." }, 403);
  // Jeton à usage unique : une seule notification par réservation, même si la page rappelle la fonction.
  await admin.from("tr_reservations").update({ notif_jeton: null }).eq("id", r.id).eq("notif_jeton", token);
  const motifBase = `Réservation ${r.numero}`;
  if (restaurant.order_notification_channel !== "email") {
    await journaliser(restaurantId, null, "ignore", `${motifBase} : canal e-mail non activé par le restaurant`);
    return json({ ok: false, skipped: true, reason: "canal_non_active" });
  }
  const { data: effectif } = await admin.rpc("tr_canal_effectif", { p_canal: "email" });
  if (!effectif || effectif.utilisable !== true) {
    await journaliser(restaurantId, null, "ignore", `${motifBase} : canal e-mail indisponible sur la plateforme`);
    return json({ ok: false, skipped: true, reason: "canal_indisponible" });
  }
  let destination = "";
  if (restaurant.order_notification_email && restaurant.order_notification_email_verified) destination = cleanText(restaurant.order_notification_email).toLowerCase();
  if (!destination && restaurant.owner_id) {
    const { data: ownerData } = await admin.auth.admin.getUserById(restaurant.owner_id);
    destination = cleanText(ownerData?.user?.email).toLowerCase();
  }
  if (!destination) {
    await journaliser(restaurantId, null, "echec", `${motifBase} : aucune adresse de réception`);
    return json({ error: "Aucune adresse e-mail de réception n'est configurée." }, 409);
  }
  const tel = safePhone(r.telephone);
  const sujet = `Nouvelle réservation ${r.numero} — ${restaurant.name}`;
  const contenu = `<h1 class="tr-titre">Nouvelle réservation ${esc(r.numero)}</h1>
<p class="tr-petit">Demande reçue sur votre site. Confirmez-la depuis votre espace (Commandes › Réservations).</p>
<div class="tr-encadre"><strong style="font-size:17px;">${esc(r.nom)}</strong>${r.telephone ? `<br>Téléphone — ${esc(r.telephone)}` : ""}${r.email ? `<br>E-mail — ${esc(r.email)}` : ""}</div>
<div class="tr-encadre"><strong>Date</strong> — ${esc(dateLongueFr(String(r.date_souhaitee)))}<br><strong>Heure</strong> — ${esc(r.heure)}<br><strong>Personnes</strong> — ${esc(r.personnes)}${r.occasion ? `<br><strong>Occasion</strong> — ${esc(r.occasion)}` : ""}${r.message ? `<br><strong>Message</strong> — ${esc(r.message)}` : ""}</div>
<div class="tr-bouton-zone"><a class="tr-bouton" href="https://www.terangaresto.com/?page=orders">Traiter la réservation</a></div>
${tel ? `<p class="tr-petit">Appeler le client : <a href="tel:${esc(tel)}">${esc(r.telephone)}</a></p>` : ""}`;
  let html = `<!doctype html><html><body style="font-family:Arial,sans-serif;color:#1c1714">${contenu}</body></html>`;
  try {
    const { data: habille, error: eh } = await admin.rpc("tr_notif_habiller", { p_type: "notification", p_sujet: sujet, p_contenu: contenu, p_apercu: `Nouvelle réservation ${r.numero}` });
    if (!eh && typeof habille === "string" && habille.includes("Nouvelle réservation")) html = habille;
  } catch (_e) { /* modèle simple */ }
  const rep = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${RESEND_API_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from: RESEND_FROM_EMAIL, to: [destination], subject: sujet, html, tags: [{ name: "type", value: "notification" }, { name: "origine", value: "send-order-email-reservation" }] }),
  });
  const data = await rep.json().catch(() => ({}));
  if (!rep.ok) {
    await journaliser(restaurantId, null, "echec", `${motifBase} : Resend ${rep.status} ${data?.message ?? "refus"}`);
    return json({ error: data?.message ?? "Resend a refusé l'envoi." }, 502);
  }
  await journaliser(restaurantId, null, "envoye", motifBase);
  return json({ ok: true, to: destination, reservation: r.numero, resend_id: data?.id ?? null });
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  if (req.method !== "POST") {
    return json({ error: "Méthode non autorisée." }, 405);
  }

  try {
    if (!SUPABASE_URL || !SERVICE_ROLE_KEY || !RESEND_API_KEY) {
      return json({ error: "Secrets serveur manquants." }, 500);
    }

    const body = await req.json().catch(() => null);
    if (!body) return json({ error: "Corps de requête invalide." }, 400);

    if (body.reservation_id) return await notifierReservation(body);

    const restaurantId = cleanText(body.restaurant_id);
    const orderId = cleanText(body.order_id);
    const token = cleanText(body.token);

    if (!restaurantId || !orderId || !token) {
      return json({ error: "Paramètres invalides." }, 400);
    }

    const [{ data: restaurant, error: restaurantError }, { data: order, error: orderError }] =
      await Promise.all([
        admin
          .from("restaurants")
          .select(
            "id,name,owner_id,delivery,order_notification_email,order_notification_email_verified,order_notification_channel",
          )
          .eq("id", restaurantId)
          .single(),
        admin
          .from("orders")
          .select("*")
          .eq("id", orderId)
          .eq("restaurant_id", restaurantId)
          .eq("email_notify_token", token)
          .single(),
      ]);

    if (restaurantError || !restaurant) {
      return json({ error: "Restaurant introuvable." }, 404);
    }

    if (orderError || !order) {
      return json({ error: "Commande introuvable ou jeton invalide." }, 403);
    }

    // Le restaurant décide lui-même : sans activation du canal e-mail, rien n'est envoyé.
    if (restaurant.order_notification_channel !== "email") {
      await journaliser(restaurantId, order.id, "ignore", "Canal e-mail non activé par le restaurant");
      return json({ ok: false, skipped: true, reason: "canal_non_active" });
    }
    // TerangaResto peut rendre le canal indisponible pour toute la plateforme.
    const { data: effectif } = await admin.rpc("tr_canal_effectif", { p_canal: "email" });
    if (!effectif || effectif.utilisable !== true) {
      await journaliser(restaurantId, order.id, "ignore", "Canal e-mail indisponible sur la plateforme");
      return json({ ok: false, skipped: true, reason: "canal_indisponible" });
    }

    let destination = "";
    if (restaurant.order_notification_email && restaurant.order_notification_email_verified) {
      destination = cleanText(restaurant.order_notification_email).toLowerCase();
    }

    if (!destination && restaurant.owner_id) {
      const { data: ownerData } = await admin.auth.admin.getUserById(
        restaurant.owner_id,
      );
      destination = cleanText(ownerData?.user?.email).toLowerCase();
    }

    if (!destination) {
      await journaliser(restaurantId, order.id, "echec", "Aucune adresse de réception");
      return json(
        { error: "Aucune adresse e-mail de réception des commandes n'est configurée." },
        409,
      );
    }

    const items = asArray(order.items ?? order.order_items);

    // Retrieve every product independently. Never reuse the first photo.
    const productIds = [
      ...new Set(
        items
          .map((item: any) => item?.product_id ?? item?.productId)
          .filter(Boolean)
          .map(String),
      ),
    ];

    const namesWithoutIds = [
      ...new Set(
        items
          .filter((item: any) => !(item?.product_id ?? item?.productId))
          .map((item: any) => cleanText(item?.name))
          .filter(Boolean),
      ),
    ];

    const photosById = new Map<string, string>();
    const photosByName = new Map<string, string>();

    if (productIds.length) {
      const { data: products } = await admin
        .from("products")
        .select("id,name,photo,gallery_photos")
        .in("id", productIds);

      for (const product of products ?? []) {
        const image = productImage(product);
        if (!image) continue;
        photosById.set(String(product.id), image);
        photosByName.set(normalizeKey(product.name), image);
      }
    }

    if (namesWithoutIds.length) {
      const { data: productsByName } = await admin
        .from("products")
        .select("id,name,photo,gallery_photos")
        .eq("restaurant_id", restaurantId)
        .in("name", namesWithoutIds);

      for (const product of productsByName ?? []) {
        const image = productImage(product);
        if (!image) continue;
        photosById.set(String(product.id), image);
        photosByName.set(normalizeKey(product.name), image);
      }
    }

    const inlineAttachments: any[] = [];
    const imageCidBySource = new Map<string, string>();

    function resolveItemImage(item: any): string {
      const id = item?.product_id ?? item?.productId;
      const own = normalizeItemPhoto(item);
      return (
        (id ? photosById.get(String(id)) : "") ||
        photosByName.get(normalizeKey(item?.name)) ||
        own
      );
    }

    function bytesToBase64(bytes: Uint8Array): string {
      let binary = "";
      const chunk = 0x8000;
      for (let i = 0; i < bytes.length; i += chunk) {
        binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
      }
      return btoa(binary);
    }

    async function makeInlineImage(raw: string): Promise<string> {
      if (!raw) return "";
      const cached = imageCidBySource.get(raw);
      if (cached) return cached;

      const contentId = `product_${crypto.randomUUID().replaceAll("-", "")}`;

      // Data URL: attach directly so the image is embedded in the email.
      const dataImage = parseDataImage(raw);
      if (dataImage) {
        const ext = dataImage.contentType.split("/")[1]?.replace("jpeg", "jpg") || "jpg";
        inlineAttachments.push({
          content: dataImage.content,
          filename: `${contentId}.${ext}`,
          content_type: dataImage.contentType,
          content_id: contentId,
        });
        const cid = `cid:${contentId}`;
        imageCidBySource.set(raw, cid);
        return cid;
      }

      // Remote product image: fetch it server-side and embed it as CID.
      // This makes the actual product photo travel with the email instead of
      // depending on an external image request in the recipient's mailbox.
      if (isHttpUrl(raw)) {
        try {
          const response = await fetch(raw, {
            headers: { "User-Agent": "TerangaResto-OrderEmail/1.0" },
          });
          if (response.ok) {
            const contentType = (response.headers.get("content-type") || "image/jpeg").split(";")[0];
            if (contentType.startsWith("image/")) {
              const bytes = new Uint8Array(await response.arrayBuffer());
              if (bytes.length <= 8 * 1024 * 1024) {
                const ext = contentType.split("/")[1]?.replace("jpeg", "jpg") || "jpg";
                inlineAttachments.push({
                  content: bytesToBase64(bytes),
                  filename: `${contentId}.${ext}`,
                  content_type: contentType,
                  content_id: contentId,
                });
                const cid = `cid:${contentId}`;
                imageCidBySource.set(raw, cid);
                return cid;
              }
            }
          }
        } catch (imageError) {
          console.warn("Image produit non intégrable, secours URL:", imageError);
        }

        imageCidBySource.set(raw, raw);
        return raw;
      }

      return "";
    }

    async function buildItemRows() {
      const result: string[] = [];
      for (const item of items) {
        const name = cleanText(item?.name ?? item?.title ?? item?.product_name) || "Produit";
        const variant = cleanText(item?.variant ?? item?.variant_name);
        const qty = Math.max(1, Number(item?.qty ?? item?.quantity ?? 1) || 1);
        const price = Number(item?.price ?? item?.unitPrice ?? item?.unit_price ?? 0) || 0;
        const line = itemLine(item);
        const rawImage = resolveItemImage(item);
        const imageSrc = rawImage ? await makeInlineImage(rawImage) : "";
        const picture = imageSrc
          ? `<img src="${esc(imageSrc)}" width="68" height="68" alt="" style="display:block;width:68px;height:68px;object-fit:cover;border-radius:12px;border:1px solid #e8e1d6;background:#f7f4ee;">`
          : `<div style="width:68px;height:68px;border-radius:12px;background:#f4f0e9;"></div>`;

        result.push(`
          <tr>
            <td style="padding:14px 0;border-bottom:1px solid #eee7dc;vertical-align:middle;">
              <div style="display:flex;align-items:center;gap:12px;">
                <div style="width:68px;min-width:68px;height:68px;">${picture}</div>
                <div style="min-width:0;">
                  <div style="font-weight:800;color:#1d1b18;font-size:15px;line-height:1.3;">${esc(name)}</div>
                  ${variant ? `<div style="margin-top:3px;font-size:12px;color:#8b8277;">${esc(variant)}</div>` : ""}
                  <div style="margin-top:5px;font-size:12.5px;color:#786f65;">${qty} × ${money(price)} FCFA</div>
                </div>
              </div>
            </td>
            <td style="padding:14px 0;border-bottom:1px solid #eee7dc;text-align:right;vertical-align:middle;white-space:nowrap;font-size:15px;font-weight:800;color:#1d1b18;">
              ${money(line)} FCFA
            </td>
          </tr>
        `);
      }
      return result.join("");
    }

    const rows = items.length
      ? await buildItemRows()
      : `<tr><td style="padding:14px 0;color:#777;">Aucun plat dans cette commande.</td><td></td></tr>`;

    const subtotal = Math.round(computeSubtotal(items));
    const deliveryFee = Math.round(exactConfiguredDelivery(restaurant, order));
    const total = Math.round(subtotal + deliveryFee);

    const phone = cleanText(order.phone ?? order.customer_phone);
    const phoneHref = safePhone(phone);
    const clientName = cleanText(order.client ?? order.customer_name) || "Client";
    const address = cleanText(order.address);
    const zoneName = cleanText(order.delivery_zone ?? order.deliveryZone);
    const paymentLabel = frenchPaymentLabel(order.pay ?? order.payment ?? order.payment_method);
    const modeLabel = isDeliveryOrder(order)
      ? "Livraison"
      : frenchModeLabel(order.order_type ?? order.orderType ?? order.type);

    const created = order.created_at ? new Date(order.created_at) : new Date();
    const dateLabel = created.toLocaleDateString("fr-FR", {
      day: "2-digit",
      month: "long",
      year: "numeric",
      timeZone: "Africa/Dakar",
    });
    const timeLabel = created.toLocaleTimeString("fr-FR", {
      hour: "2-digit",
      minute: "2-digit",
      timeZone: "Africa/Dakar",
    });

    const callButton = phoneHref
      ? `<a href="tel:${esc(phoneHref)}" style="display:block;text-align:center;text-decoration:none;background:#1f6b45;color:#fff;border-radius:12px;padding:15px 18px;font-size:16px;font-weight:800;">Appeler le client</a>`
      : `<div style="text-align:center;background:#e9e6e0;color:#756e65;border-radius:12px;padding:15px 18px;font-size:15px;font-weight:800;">Numéro du client indisponible</div>`;

    const html = `<!doctype html>
<html lang="fr">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <title>Nouvelle commande #${esc(order.num)}</title>
</head>
<body style="margin:0;background:#f4f1eb;font-family:Arial,Helvetica,sans-serif;color:#1d1b18;">
  <div style="padding:20px 10px;">
    <div style="max-width:700px;margin:0 auto;background:#fff;border:1px solid #e7dfd4;border-radius:20px;overflow:hidden;">
      <div style="background:#1f6b45;color:#fff;padding:24px 22px;">
        <div style="font-size:13px;font-weight:800;letter-spacing:.08em;text-transform:uppercase;opacity:.85;">Nouvelle commande</div>
        <div style="margin-top:8px;font-size:28px;font-weight:900;">#${esc(order.num)}</div>
        <div style="margin-top:7px;font-size:13px;opacity:.88;">${esc(dateLabel)} · ${esc(timeLabel)}</div>
      </div>

      <div style="padding:24px 22px;">
        <div style="border:1px solid #e8e0d5;border-radius:16px;padding:18px;margin-bottom:18px;background:#fff;">
          <div style="font-size:12px;font-weight:900;letter-spacing:.08em;text-transform:uppercase;color:#8c8378;margin-bottom:12px;">Client</div>
          <div style="font-size:20px;font-weight:900;">${esc(clientName)}</div>
          ${phone ? `<div style="margin-top:8px;font-size:14px;"><strong>Téléphone</strong> — ${esc(phone)}</div>` : ""}
          ${address ? `<div style="margin-top:7px;font-size:14px;"><strong>Adresse</strong> — ${esc(address)}</div>` : ""}
        </div>

        <div style="margin-bottom:18px;">
          ${callButton}
        </div>

        <div style="border:1px solid #e8e0d5;border-radius:16px;padding:18px;margin-bottom:22px;background:#fff;">
          <div style="font-size:12px;font-weight:900;letter-spacing:.08em;text-transform:uppercase;color:#8c8378;margin-bottom:12px;">Livraison &amp; paiement</div>
          <div style="font-size:14px;line-height:1.7;">
            <div><strong>Mode</strong> — ${esc(modeLabel)}</div>
            ${zoneName ? `<div><strong>Zone</strong> — ${esc(zoneName)}</div>` : ""}
            ${address ? `<div><strong>Adresse</strong> — ${esc(address)}</div>` : ""}
            <div><strong>Paiement</strong> — ${esc(paymentLabel)}</div>
            ${cleanText(order.notes) ? `<div><strong>Note</strong> — ${esc(order.notes)}</div>` : ""}
          </div>
        </div>

        <div style="font-size:13px;font-weight:900;letter-spacing:.08em;text-transform:uppercase;color:#8c8378;margin-bottom:10px;">Plats commandés</div>
        <table role="presentation" style="width:100%;border-collapse:collapse;">
          <tbody>${rows}</tbody>
        </table>

        <div style="margin-top:18px;border-top:1px solid #e8e0d5;padding-top:15px;">
          <div style="display:flex;justify-content:space-between;gap:12px;padding:6px 0;font-size:14px;color:#696158;">
            <span>Sous-total</span><strong style="color:#1d1b18;">${money(subtotal)} FCFA</strong>
          </div>
          ${isDeliveryOrder(order) ? `
          <div style="display:flex;justify-content:space-between;gap:12px;padding:6px 0;font-size:14px;color:#696158;">
            <span>Livraison</span><strong style="color:#1d1b18;">${money(deliveryFee)} FCFA</strong>
          </div>` : ""}
        </div>

        <div style="margin-top:12px;background:#1f6b45;border-radius:14px;padding:17px 18px;color:#fff;">
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="width:100%;border-collapse:collapse;">
            <tr>
              <td style="font-size:16px;font-weight:900;text-transform:uppercase;text-align:left;vertical-align:middle;padding:0 12px 0 0;">Total à payer</td>
              <td style="font-size:25px;font-weight:900;white-space:nowrap;text-align:right;vertical-align:middle;padding:0;">${money(total)} FCFA</td>
            </tr>
          </table>
        </div>
      </div>

      <div style="background:#201d19;color:#d9d3ca;text-align:center;padding:15px 20px;font-size:12px;">Notification de commande</div>
    </div>
  </div>
</body>
</html>`;

    /*
     * v63 — apparence commune : le CONTENU de la commande (mêmes données, mêmes photos CID) est
     * habillé par le modèle graphique actif de la rubrique Notifications (tr_notif_habiller).
     * Si le rendu commun échoue, l'ancien HTML ci-dessus est envoyé tel quel.
     */
    const sujetCommande = `Nouvelle commande #${order.num} — ${restaurant.name}`;
    const contenuCommun = `<h1 class="tr-titre">Nouvelle commande #${esc(order.num)}</h1>
<p class="tr-petit">${esc(dateLabel)} · ${esc(timeLabel)}</p>
<div class="tr-encadre"><strong style="font-size:17px;">${esc(clientName)}</strong>${phone ? `<br>Téléphone — ${esc(phone)}` : ""}${address ? `<br>Adresse — ${esc(address)}` : ""}</div>
${phoneHref ? `<div class="tr-bouton-zone"><a class="tr-bouton" href="tel:${esc(phoneHref)}">Appeler le client</a></div>` : `<p class="tr-petit">Numéro du client indisponible</p>`}
<div class="tr-encadre"><strong>Mode</strong> — ${esc(modeLabel)}${zoneName ? `<br><strong>Zone</strong> — ${esc(zoneName)}` : ""}<br><strong>Paiement</strong> — ${esc(paymentLabel)}${cleanText(order.notes) ? `<br><strong>Note</strong> — ${esc(order.notes)}` : ""}</div>
<h2 class="tr-sous-titre">Plats commandés</h2>
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="width:100%;border-collapse:collapse;"><tbody>${rows}</tbody></table>
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="width:100%;border-collapse:collapse;margin-top:10px;">
<tr><td class="tr-cellule">Sous-total</td><td class="tr-cellule-droite">${money(subtotal)} FCFA</td></tr>
${isDeliveryOrder(order) ? `<tr><td class="tr-cellule">Livraison</td><td class="tr-cellule-droite">${money(deliveryFee)} FCFA</td></tr>` : ""}
</table>
<div class="tr-fort"><table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="width:100%;border-collapse:collapse;"><tr><td style="font-size:15px;font-weight:800;text-transform:uppercase;color:#ffffff;">Total à payer</td><td style="font-size:22px;font-weight:900;white-space:nowrap;text-align:right;color:#ffffff;">${money(total)} FCFA</td></tr></table></div>`;
    let htmlFinal = html;
    try {
      const { data: habille, error: eh } = await admin.rpc("tr_notif_habiller", {
        p_type: "notification", p_sujet: sujetCommande, p_contenu: contenuCommun, p_apercu: `Nouvelle commande #${order.num}`,
      });
      if (!eh && typeof habille === "string" && habille.includes("Nouvelle commande")) htmlFinal = habille;
      else if (eh) console.warn("tr_notif_habiller indisponible, ancien modèle utilisé :", eh.message);
    } catch (_e) { /* ancien modèle */ }

    const resendResponse = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${RESEND_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: RESEND_FROM_EMAIL,
        to: [destination],
        subject: sujetCommande,
        html: htmlFinal,
        tags: [{ name: "type", value: "notification" }, { name: "origine", value: "send-order-email" }],
        ...(inlineAttachments.length ? { attachments: inlineAttachments } : {}),
      }),
    });

    const resendData = await resendResponse.json().catch(() => ({}));
    if (!resendResponse.ok) {
      console.error("Resend error", resendData);
      await journaliser(restaurantId, order.id, "echec", `Resend ${resendResponse.status} : ${resendData?.message ?? "refus"}`);
      return json(
        {
          error: resendData?.message ?? "Resend a refusé l'envoi.",
        },
        502,
      );
    }

    await journaliser(restaurantId, order.id, "envoye", null);

    return json({
      ok: true,
      to: destination,
      order_id: order.id,
      order_number: order.num,
      subtotal,
      delivery_fee: deliveryFee,
      total,
      items_count: items.length,
      items_with_images: items.filter((item: any) => Boolean(resolveItemImage(item))).length,
      resend_id: resendData?.id ?? null,
    });
  } catch (error) {
    console.error("send-order-email:", error);
    return json(
      {
        error: error instanceof Error ? error.message : String(error),
      },
      500,
    );
  }
});

