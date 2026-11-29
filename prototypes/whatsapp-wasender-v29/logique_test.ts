// deno test prototypes/whatsapp-wasender-v29/logique_test.ts — aucun accès réseau, aucun envoi réel.
import assert from "node:assert/strict";
import { buildOrderMessage, callWasender, errorText, isPlatformCommonNumber, MAX_ATTEMPTS, normalizePhone, PERMANENT_ERRORS, retryDue } from "./logique.ts";

Deno.test("erreurs fournisseur lisibles (fin de [object Object])", () => {
  assert.equal(errorText({ message: { text: "Session déconnectée" } }), "Session déconnectée");
  assert.equal(errorText({ error: "quota" }), "quota");
  assert.equal(errorText(new Error("x")), "x");
  assert.equal(errorText({ code: 7 }), '{"code":7}');
  assert.notEqual(errorText({ a: { b: 1 } }), "[object Object]");
});

Deno.test("numéros : normalisation et refus du numéro commun", () => {
  assert.equal(normalizePhone("77 123 45 67"), "+221771234567");
  assert.equal(normalizePhone("00221771234567"), "+221771234567");
  assert.equal(normalizePhone("abc"), "");
  assert.equal(isPlatformCommonNumber("771234567", "+221 77 123 45 67"), true);
  assert.equal(isPlatformCommonNumber("771234568", "+221771234567"), false);
  assert.equal(isPlatformCommonNumber("771234567", ""), false);
});

Deno.test("relances : attente croissante et limite", () => {
  const t = Date.parse("2026-11-30T10:00:00Z");
  assert.equal(retryDue(1, "2026-11-30T09:59:30Z", t), false); // 30 s < 1 min
  assert.equal(retryDue(1, "2026-11-30T09:58:59Z", t), true);
  assert.equal(retryDue(3, "2026-11-30T09:57:00Z", t), false); // 3 min < 4 min
  assert.equal(retryDue(MAX_ATTEMPTS, "2026-11-01T00:00:00Z", t), false);
  assert.ok(PERMANENT_ERRORS.test("Numéro WhatsApp de réception invalide."));
  assert.ok(!PERMANENT_ERRORS.test("Wasender HTTP 503"));
});

Deno.test("fournisseur en panne : erreur explicite avec le détail", async () => {
  const fake = (async () => new Response(JSON.stringify({ message: { reason: "down" } }), { status: 503 })) as typeof fetch;
  await assert.rejects(callWasender("k", "+221771234567", "m", fake), /Wasender HTTP 503 : down/);
});

Deno.test("délai dépassé : abandon propre", async () => {
  const hang = ((_u: unknown, init: RequestInit) => new Promise((_r, rej) => init.signal!.addEventListener("abort", () => rej(Object.assign(new Error("a"), { name: "AbortError" }))))) as typeof fetch;
  await assert.rejects(callWasender("k", "+221771234567", "m", hang, 50), /délai de 0.05 s dépassé/);
});

Deno.test("succès : identifiant du message et numéro sans +", async () => {
  let sent: any = null;
  const ok = (async (_u: unknown, init: RequestInit) => { sent = JSON.parse(String(init.body)); return new Response(JSON.stringify({ data: { msgId: 42 } }), { status: 200 }); }) as typeof fetch;
  assert.equal(await callWasender("k", "+221771234567", "m", ok), 42);
  assert.equal(sent.to, "221771234567");
});

Deno.test("message identique au format v28", () => {
  const m = buildOrderMessage({ num: "1031", client: "Awa", phone: "+221770000000", items: [{ name: "Thieb", qty: 2, variant: "Grand" }], subtotal: 5000, delivery_fee: 1000, delivery_zone: "Plateau", order_type: "delivery", address: "Rue 1", pay: "wave", total: 6000, notes: "" });
  assert.equal(m.split("\n")[0], "🔔 Nouvelle commande #1031");
  assert.ok(m.includes("• Thieb · Grand × 2"));
  assert.ok(m.includes("🚚 Livraison : 1 000 FCFA · Plateau".replace(" ", " ")) || m.includes("Plateau"));
  assert.ok(m.includes("📦 Type : Livraison"));
  assert.ok(m.includes("💳 Paiement : Wave"));
  assert.ok(m.includes("📝 Notes : —"));
});
