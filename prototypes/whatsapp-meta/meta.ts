// TerangaResto — envoi WhatsApp officiel (Meta WhatsApp Cloud API). PROTOTYPE, non déployé.
// Fonctions pures et testables : construction du message modèle, envoi, lecture des webhooks,
// vérification de signature. Aucun secret ici : tout vient des variables d'environnement.

export type Order = Record<string, unknown>;

export interface MetaConfig {
  accessToken: string;      // META_WA_ACCESS_TOKEN (jeton d'utilisateur système, secret)
  phoneNumberId: string;    // META_WA_PHONE_NUMBER_ID (identifiant du numéro expéditeur TerangaResto)
  templateName: string;     // META_WA_TEMPLATE (ex. nouvelle_commande_v1)
  templateLang: string;     // META_WA_TEMPLATE_LANG (ex. fr)
  graphVersion: string;     // META_WA_GRAPH_VERSION (ex. v23.0)
}

export function configFromEnv(get: (k: string) => string | undefined): MetaConfig | null {
  const cfg = {
    accessToken: get("META_WA_ACCESS_TOKEN") ?? "",
    phoneNumberId: get("META_WA_PHONE_NUMBER_ID") ?? "",
    templateName: get("META_WA_TEMPLATE") ?? "nouvelle_commande_v1",
    templateLang: get("META_WA_TEMPLATE_LANG") ?? "fr",
    graphVersion: get("META_WA_GRAPH_VERSION") ?? "v23.0",
  };
  return cfg.accessToken && cfg.phoneNumberId ? cfg : null;
}

/** Meta refuse dans un paramètre de modèle : retours à la ligne, tabulations, plus de 4 espaces consécutifs. */
export function sanitizeParam(value: unknown, fallback = "—", max = 900): string {
  let s = String(value ?? "").replace(/[\r\n\t]+/g, " · ").replace(/ {2,}/g, " ").trim();
  s = s.replace(/^(· )+|( ·)+$/g, "").trim();
  if (!s) s = fallback;
  if (s.length > max) s = s.slice(0, max - 1) + "…";
  return s;
}

export function formatMoney(value: unknown): string {
  const n = Number(value ?? 0) || 0;
  return new Intl.NumberFormat("fr-FR").format(n).replace(/ | /g, " ") + " FCFA";
}

/** Corps du modèle à faire approuver par Meta (catégorie UTILITY, langue fr). Voir README. */
export const TEMPLATE_BODY = [
  "🔔 Nouvelle commande #{{1}}",
  "Client : {{2}} ({{3}})",
  "Produits : {{4}}",
  "Type : {{5}}",
  "Adresse : {{6}}",
  "Paiement : {{7}}",
  "Total : {{8}}",
  "Notes : {{9}}",
].join("\n");

export function orderItemsText(order: Order): string {
  const items = Array.isArray(order.items) ? order.items as any[] : [];
  if (!items.length) return "—";
  return items.map((it) => {
    const name = sanitizeParam(it?.name, "Produit", 80);
    const qty = Number(it?.qty ?? 1) || 1;
    const variant = it?.variant ? ` (${sanitizeParam(it.variant, "", 40)})` : "";
    return `${name}${variant} × ${qty}`;
  }).join(", ");
}

/** Mêmes informations que le message Wasender actuel, réparties dans les variables du modèle. */
export function templateParams(order: Order, labels: { type: string; payment: string }): string[] {
  const fee = Number(order.delivery_fee ?? 0) || 0;
  const total = `${formatMoney(order.total)}${fee ? ` (dont livraison ${formatMoney(fee)}${order.delivery_zone ? ` · ${sanitizeParam(order.delivery_zone, "", 60)}` : ""})` : ""}`;
  return [
    sanitizeParam(order.num),
    sanitizeParam(order.client),
    sanitizeParam(order.phone),
    sanitizeParam(orderItemsText(order)),
    sanitizeParam(labels.type),
    sanitizeParam(order.address),
    sanitizeParam(labels.payment),
    sanitizeParam(total),
    sanitizeParam(order.notes),
  ];
}

export function buildTemplatePayload(toE164: string, cfg: MetaConfig, params: string[]) {
  return {
    messaging_product: "whatsapp",
    recipient_type: "individual",
    to: toE164.replace(/^\+/, ""),
    type: "template",
    template: {
      name: cfg.templateName,
      language: { code: cfg.templateLang },
      components: [{ type: "body", parameters: params.map((text) => ({ type: "text", text })) }],
    },
  };
}

export class MetaSendError extends Error {
  constructor(message: string, readonly status: number, readonly code?: number, readonly retryable = false) { super(message); }
}

/** Envoie le modèle ; renvoie l'identifiant du message Meta (wamid). */
export async function sendTemplate(fetchImpl: typeof fetch, cfg: MetaConfig, toE164: string, params: string[]): Promise<string> {
  const url = `https://graph.facebook.com/${cfg.graphVersion}/${encodeURIComponent(cfg.phoneNumberId)}/messages`;
  const res = await fetchImpl(url, {
    method: "POST",
    headers: { "Authorization": `Bearer ${cfg.accessToken}`, "Content-Type": "application/json" },
    body: JSON.stringify(buildTemplatePayload(toE164, cfg, params)),
  });
  let payload: any = null;
  try { payload = await res.json(); } catch { payload = null; }
  if (!res.ok) {
    const e = payload?.error ?? {};
    // 429 / 130429 (débit), 131048 (limite de spam), 5xx : on peut réessayer plus tard
    const retryable = res.status === 429 || res.status >= 500 || [130429, 131048, 131056].includes(Number(e.code));
    throw new MetaSendError(`Meta WhatsApp ${res.status}${e.code ? " #" + e.code : ""} : ${e.message ?? "erreur"}`.slice(0, 500), res.status, Number(e.code) || undefined, retryable);
  }
  const id = payload?.messages?.[0]?.id;
  if (!id) throw new MetaSendError("Réponse Meta sans identifiant de message.", res.status);
  return String(id);
}

/** Vérifie l'en-tête X-Hub-Signature-256 d'un webhook Meta (HMAC-SHA256 avec le secret de l'application). */
export async function verifySignature(appSecret: string, rawBody: string, header: string | null): Promise<boolean> {
  if (!appSecret || !header || !header.startsWith("sha256=")) return false;
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(appSecret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = new Uint8Array(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(rawBody)));
  const expected = "sha256=" + Array.from(sig).map((b) => b.toString(16).padStart(2, "0")).join("");
  if (expected.length !== header.length) return false;
  let diff = 0; for (let i = 0; i < expected.length; i++) diff |= expected.charCodeAt(i) ^ header.charCodeAt(i);
  return diff === 0;
}

export interface StatusEvent { messageId: string; status: "sent" | "delivered" | "read" | "failed"; timestamp: number; error?: string }

/** Extrait les changements de statut (sent / delivered / read / failed) d'un webhook Meta. */
export function parseStatuses(body: any): StatusEvent[] {
  const out: StatusEvent[] = [];
  for (const entry of body?.entry ?? []) for (const change of entry?.changes ?? []) {
    if (change?.field !== "messages") continue;
    for (const s of change?.value?.statuses ?? []) {
      if (!s?.id || !["sent", "delivered", "read", "failed"].includes(s.status)) continue;
      const err = (s.errors ?? [])[0];
      out.push({ messageId: String(s.id), status: s.status, timestamp: Number(s.timestamp) || 0, error: err ? `#${err.code} ${err.title ?? err.message ?? ""}`.trim() : undefined });
    }
  }
  return out;
}
