// Logique pure (sans réseau ni base) partagée par paytech-theme-webhook et testée par logique_test.ts.
// Vérification IPN identique à paytech-webhook (abonnements), dont elle est une copie isolée :
//   - HMAC-SHA256 de « montant|ref_command|API_KEY » avec API_SECRET (si hmac_compute est fourni, il doit être valide) ;
//   - sinon SHA256 des deux clés (api_key_sha256 et api_secret_sha256), méthode alternative documentée par PayTech.

export function normaliser(v: unknown): string {
  return String(v ?? "").trim();
}

export function montantPayTech(v: unknown): number | null {
  let s = normaliser(v).replace(/\s+/g, "");
  if (!s) return null;
  if (/^\d{1,3}(?:,\d{3})+$/.test(s)) s = s.replace(/,/g, "");
  if (/^\d+\.0+$/.test(s)) s = s.slice(0, s.indexOf("."));
  if (!/^\d+$/.test(s)) return null;
  const n = Number(s);
  return Number.isSafeInteger(n) ? n : null;
}

export function egaliteSure(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}

const hex = (buf: ArrayBuffer) => Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, "0")).join("");

export async function hmacSha256Hex(message: string, secret: string): Promise<string> {
  const enc = new TextEncoder();
  const cle = await crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return hex(await crypto.subtle.sign("HMAC", cle, enc.encode(message)));
}

export async function sha256Hex(s: string): Promise<string> {
  return hex(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)));
}

export async function lireParametres(req: Request): Promise<Record<string, string>> {
  const brut = await req.text();
  const type = (req.headers.get("content-type") ?? "").toLowerCase();
  const enTexte = (o: unknown) => {
    const out: Record<string, string> = {};
    if (!o || typeof o !== "object" || Array.isArray(o)) return out;
    for (const [k, v] of Object.entries(o as Record<string, unknown>)) {
      if (v === null || v === undefined) continue;
      if (["string", "number", "boolean", "bigint"].includes(typeof v)) out[k] = String(v);
    }
    return out;
  };
  if (type.includes("application/json") || (!brut.includes("=") && brut.trim().startsWith("{"))) {
    try { return enTexte(JSON.parse(brut)); } catch { /* formulaire ci-dessous */ }
  }
  return Object.fromEntries(new URLSearchParams(brut));
}

export type Verification = { ok: true; methode: "hmac" | "sha256" } | { ok: false; raison: string };

export async function verifierIpn(p: Record<string, string>, apiKey: string, apiSecret: string): Promise<Verification> {
  const ref = normaliser(p.ref_command);
  if (!ref) return { ok: false, raison: "ref_command manquant" };
  const hmac = normaliser(p.hmac_compute);
  if (hmac) {
    const montant = normaliser(p.final_item_price) || normaliser(p.item_price);
    if (!montant) return { ok: false, raison: "HMAC sans montant signé" };
    const attendu = await hmacSha256Hex(`${montant}|${ref}|${apiKey}`, apiSecret);
    return egaliteSure(hmac.toLowerCase(), attendu) ? { ok: true, methode: "hmac" } : { ok: false, raison: "HMAC invalide" };
  }
  const k = normaliser(p.api_key_sha256).toLowerCase(), s = normaliser(p.api_secret_sha256).toLowerCase();
  if (k && s && egaliteSure(k, await sha256Hex(apiKey)) && egaliteSure(s, await sha256Hex(apiSecret))) return { ok: true, methode: "sha256" };
  return { ok: false, raison: "signature absente ou invalide" };
}

// Contrôles complémentaires d'une vente réussie : devise XOF et environnement attendus (si PayTech les fournit).
export function controlerVente(p: Record<string, string>, envAttendu: string): string | null {
  const devise = normaliser(p.currency).toUpperCase();
  if (devise && devise !== "XOF") return "devise";
  const env = normaliser(p.env).toLowerCase();
  if (env && envAttendu && env !== envAttendu) return "environnement";
  return null;
}

export const REF_THEME = /^THM-[A-Z0-9]{6,40}$/;
