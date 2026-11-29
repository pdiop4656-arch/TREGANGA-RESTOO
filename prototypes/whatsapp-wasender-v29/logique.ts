// Logique pure de la v29 (sans accès base ni réseau) : testable avec deno test.
export const WASENDER_URL = "https://api.wasender.dev/messages/text";
export const PROVIDER_TIMEOUT_MS = 15000;
export const MAX_ATTEMPTS = 5;

/** Message lisible quel que soit le type de l'erreur (Error, objet JSON, chaîne). */
export function errorText(error: unknown): string {
  if (error instanceof Error) return error.message || error.name;
  if (typeof error === "string") return error;
  if (error && typeof error === "object") {
    const o = error as Record<string, unknown>;
    const inner = o.message ?? o.error ?? o.msg ?? o.text ?? o.reason;
    if (typeof inner === "string" && inner) return inner;
    if (inner && typeof inner === "object") return errorText(inner);
    try { return JSON.stringify(error).slice(0, 500); } catch { /* ignore */ }
  }
  return String(error ?? "Erreur inconnue");
}

export function normalizePhone(value: unknown): string {
  let raw = String(value ?? "").trim().replace(/[\s().-]/g, "");
  if (/^00\d+$/.test(raw)) raw = "+" + raw.slice(2);
  if (/^\d{9}$/.test(raw)) raw = "+221" + raw;
  if (/^221\d{9}$/.test(raw)) raw = "+" + raw;
  if (!/^\+\d{8,15}$/.test(raw)) return "";
  return raw;
}


export function isPlatformCommonNumber(phone: string, commonNumber: string): boolean {
  const common = normalizePhone(commonNumber);
  return !!common && normalizePhone(phone) === common;
}


export function providerPhone(phone: string): string {
  return phone.startsWith("+") ? phone.slice(1) : phone;
}

export function formatMoney(value: unknown): string {
  const n = Number(value ?? 0) || 0;
  return new Intl.NumberFormat("fr-FR").format(n) + " FCFA";
}

export function safeText(value: unknown, fallback = "—"): string {
  const s = String(value ?? "").trim();
  return s || fallback;
}

export function orderDisplayType(order: Record<string, unknown>): string {
  const rawOrderType = String(order.orderType ?? order.order_type ?? "").trim().toLowerCase();
  const rawDeliveryMode = String(order.deliveryMode ?? order.delivery_mode ?? "").trim().toLowerCase();
  const rawType = String(order.type ?? "").trim();
  const rawTable = String(order.table ?? "").trim();
  const normalizedType = rawType.toLowerCase();
  if (rawOrderType === "delivery" || normalizedType === "delivery" || normalizedType.startsWith("livraison")) {
    return rawDeliveryMode === "express" || normalizedType.includes("express") ? "Livraison express" : "Livraison";
  }
  if (rawOrderType === "dine_in" || normalizedType === "dine_in" || normalizedType.startsWith("sur place")) {
    if (rawTable) return `Sur place · Table ${rawTable}`;
    return rawType || "Sur place";
  }
  if (["pickup", "take_away", "takeaway"].includes(rawOrderType) || ["pickup", "take_away", "takeaway"].includes(normalizedType) || normalizedType.startsWith("à emporter") || normalizedType.startsWith("a emporter")) return "À emporter";
  if (normalizedType === "express" || rawDeliveryMode === "express") return "Livraison express";
  return "Type de commande";
}

export function orderDisplayPayment(value: unknown): string {
  const raw = String(value ?? "").trim();
  const key = raw.toLowerCase();
  const labels: Record<string, string> = {
    cash: "Espèces", on_delivery: "Paiement à la livraison", wave: "Wave", orange_money: "Orange Money",
    card: "Carte bancaire", credit_card: "Carte bancaire", bank_card: "Carte bancaire",
  };
  if (labels[key]) return labels[key];
  if (["orange money", "orange-money"].includes(key)) return "Orange Money";
  if (["espèces", "especes"].includes(key)) return "Espèces";
  if (["paiement à la livraison", "paiement a la livraison"].includes(key)) return "Paiement à la livraison";
  if (["carte bancaire", "carte", "credit card", "bank card"].includes(key)) return "Carte bancaire";
  return raw ? "Autre moyen de paiement" : "Moyen de paiement non précisé";
}

export function buildOrderMessage(order: Record<string, unknown>): string {
  const items = Array.isArray(order.items) ? order.items : [];
  const lines = items.map((item: any) => {
    const name = safeText(item?.name, "Produit");
    const qty = Number(item?.qty ?? 1) || 1;
    const variant = item?.variant ? ` · ${safeText(item.variant)}` : "";
    return `• ${name}${variant} × ${qty}`;
  });
  const deliveryFee = Number(order.delivery_fee ?? 0) || 0;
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
    `📦 Type : ${orderDisplayType(order)}`,
    `📍 Adresse : ${safeText(order.address)}`,
    `💳 Paiement : ${orderDisplayPayment(order.pay)}`,
    `💰 Total : ${formatMoney(order.total)}`,
    `📝 Notes : ${safeText(order.notes)}`,
  ].join("\n");
}


export async function callWasender(apiKey: string, to: string, body: string, fetchImpl: typeof fetch = fetch, timeoutMs = PROVIDER_TIMEOUT_MS) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetchImpl(WASENDER_URL, {
      method: "POST",
      headers: { "Authorization": `Bearer ${apiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({ to: providerPhone(to), body }),
      signal: controller.signal,
    });
    let payload: any = null;
    try { payload = await response.json(); } catch { payload = null; }
    if (!response.ok) {
      const detail = payload ? errorText(payload) : "";
      throw new Error(`Wasender HTTP ${response.status}${detail ? " : " + detail : ""}`);
    }
    return payload?.data?.msgId || payload?.msgId || payload?.id || null;
  } catch (error) {
    if ((error as Error)?.name === "AbortError") throw new Error(`Wasender : délai de ${timeoutMs / 1000} s dépassé`);
    throw error;
  } finally {
    clearTimeout(timer);
  }
}


/** Délai avant nouvelle tentative automatique : 1, 2, 4, 8 minutes. */
export function retryDue(attempts: number, updatedAt: string, at = Date.now()): boolean {
  if (attempts >= MAX_ATTEMPTS) return false;
  const waitMs = 60000 * Math.pow(2, Math.max(0, attempts - 1));
  return at - new Date(updatedAt).getTime() >= waitMs;
}


/** Erreurs qui ne se corrigent pas en réessayant (numéro, configuration). */
export const PERMANENT_ERRORS = /invalide|refusé|introuvable|non configuré|n’est pas configuré/i;
