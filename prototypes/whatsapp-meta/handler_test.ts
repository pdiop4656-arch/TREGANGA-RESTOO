// Tests du prototype (aucun appel réseau réel) :  deno test prototypes/whatsapp-meta/
import nodeAssert from "node:assert/strict";
const assert = (v: unknown, m?: string) => nodeAssert.ok(v, m);
const assertEquals = (a: unknown, b: unknown, m?: string) => nodeAssert.deepStrictEqual(a, b, m);
import { createHandler } from "./handler.ts";
import * as meta from "./meta.ts";

// ---- Base Supabase simulée (sous-ensemble du query builder utilisé) ----
function fakeDb(seed: Record<string, any[]>) {
  const tables: Record<string, any[]> = JSON.parse(JSON.stringify(seed));
  let seq = 0;
  function builder(name: string) {
    const st: any = { filters: [] as [string, unknown][], op: "select", payload: null, limit: Infinity };
    const rows = () => (tables[name] ??= []).filter((r) => st.filters.every(([k, v]: any) => r[k] === v));
    const run = (): { data: any; error: any } => {
      if (st.op === "insert") {
        const row = { id: "id" + (++seq), ...st.payload };
        if (name === "order_notification_deliveries" && tables[name].some((r) => r.order_id === row.order_id && r.recipient_id === row.recipient_id && r.channel === row.channel)) return { data: null, error: { code: "23505", message: "duplicate" } };
        (tables[name] ??= []).push(row); return { data: [row], error: null };
      }
      if (st.op === "update") { const rs = rows(); rs.forEach((r) => Object.assign(r, st.payload)); return { data: rs, error: null }; }
      return { data: rows().slice(0, st.limit), error: null };
    };
    const b: any = {
      select() { return b; }, eq(k: string, v: unknown) { st.filters.push([k, v]); return b; },
      order() { return b; }, limit(n: number) { st.limit = n; return b; },
      insert(p: any) { st.op = "insert"; st.payload = p; return b; }, update(p: any) { st.op = "update"; st.payload = p; return b; },
      maybeSingle() { const r = run(); return Promise.resolve({ data: r.data?.[0] ?? null, error: r.error }); },
      single() { const r = run(); return Promise.resolve({ data: r.data?.[0] ?? null, error: r.error }); },
      then(res: any, rej: any) { return Promise.resolve(run()).then(res, rej); },
    };
    return b;
  }
  return { tables, client: { from: builder } };
}

const RA = "resto-A", RB = "resto-B";
const seed = () => ({
  restaurants: [
    { id: RA, owner_id: "u-owner", phone: "77 000 00 01", plan: "pro", subscription_status: "active", current_period_end: new Date(Date.now() + 864e5).toISOString(), order_notification_channel: "whatsapp" },
    { id: RB, owner_id: "u-other", phone: "77 000 00 09", plan: "free", subscription_status: "active", current_period_end: null, order_notification_channel: "whatsapp" },
  ],
  staff: [],
  orders: [{ id: "o1", restaurant_id: RA, num: 101, client: "Awa\tDiop", phone: "+221770000002", type: "Livraison", table: "", items: [{ name: "Thieb\nbou dieune", qty: 2 }, { name: "Bissap", qty: 1, variant: "Grand" }], subtotal: 5000, delivery_fee: 1000, delivery_mode: "own", delivery_zone: "Plateau", total: 6000, pay: "wave", notes: "Sans    piment", address: "Rue 1", email_notify_token: "tok-1" }],
  restaurant_order_whatsapp_recipients: [
    { id: "rec1", restaurant_id: RA, phone: "+221770000011", position: 1, is_active: true },
    { id: "rec2", restaurant_id: RA, phone: "770000012", position: 2, is_active: true },
    { id: "rec3", restaurant_id: RA, phone: "00221770000013", position: 3, is_active: true },
    { id: "recB", restaurant_id: RB, phone: "+221770000099", position: 1, is_active: true },
  ],
  order_notification_deliveries: [],
});

function setup(envOver: Record<string, string> = {}, metaResponder?: (body: any) => Response) {
  const db = fakeDb(seed());
  const calls: { url: string; body: any }[] = [];
  const env: Record<string, string> = { WHATSAPP_PROVIDER: "meta", META_WA_ACCESS_TOKEN: "test-token", META_WA_PHONE_NUMBER_ID: "123456", META_WA_APP_SECRET: "app-secret", META_WA_VERIFY_TOKEN: "verif", ...envOver };
  const fetchImpl = (async (url: string, init: any) => {
    const body = JSON.parse(init.body); calls.push({ url, body });
    if (metaResponder) return metaResponder(body);
    return new Response(JSON.stringify(url.includes("wasender") ? { data: { msgId: "ws-" + calls.length } } : { messages: [{ id: "wamid." + calls.length }] }), { status: 200 });
  }) as unknown as typeof fetch;
  const handler = createHandler({ service: db.client, fetch: fetchImpl, env: (k) => env[k], authenticateUser: async (req) => req.headers.get("Authorization") === "Bearer owner" ? { id: "u-owner" } : null });
  const post = (body: any, auth?: string) => handler(new Request("https://x/functions/v1/f", { method: "POST", headers: auth ? { Authorization: auth } : {}, body: JSON.stringify(body) }));
  return { db, calls, handler, post };
}

Deno.test("paramètres de modèle sans retour à la ligne, tabulation ni espaces multiples", () => {
  assertEquals(meta.sanitizeParam("a\nb\tc    d"), "a · b · c d");
  assertEquals(meta.sanitizeParam(""), "—");
  assertEquals(meta.sanitizeParam("x".repeat(2000)).length, 900);
  const p = meta.templateParams(seed().orders[0], { type: "Livraison", payment: "Wave" });
  assertEquals(p.length, 9);
  for (const v of p) { assert(!/[\n\t]/.test(v)); assert(!/ {5,}/.test(v)); }
  assertEquals(p[3], "Thieb · bou dieune × 2, Bissap (Grand) × 1");
});

Deno.test("Meta : envoi du modèle aux 3 numéros d'un restaurant Premium, trace enregistrée", async () => {
  const { db, calls, post } = setup();
  const res = await post({ restaurant_id: RA, order_id: "o1", token: "tok-1" });
  assertEquals(res.status, 200);
  assertEquals(calls.length, 3);
  assertEquals(calls[0].url, "https://graph.facebook.com/v23.0/123456/messages");
  assertEquals(calls.map((c) => c.body.to).sort(), ["221770000011", "221770000012", "221770000013"]);
  assertEquals(calls[0].body.template.name, "nouvelle_commande_v1");
  assertEquals(calls[0].body.template.components[0].parameters.length, 9);
  const dels = db.tables.order_notification_deliveries;
  assertEquals(dels.length, 3);
  assert(dels.every((d) => d.status === "sent" && String(d.provider_message_id).startsWith("meta:wamid.")));
});

Deno.test("pas de doublon : un second appel pour la même commande n'envoie rien", async () => {
  const { calls, post } = setup();
  await post({ restaurant_id: RA, order_id: "o1", token: "tok-1" });
  const res = await post({ restaurant_id: RA, order_id: "o1", token: "tok-1" });
  const j = await res.json();
  assertEquals(calls.length, 3);
  assert(j.results.every((r: any) => r.skipped));
});

Deno.test("isolation : mauvais jeton ou autre restaurant -> refus, aucun envoi", async () => {
  const { calls, post } = setup();
  assertEquals((await post({ restaurant_id: RA, order_id: "o1", token: "faux" })).status, 403);
  assertEquals((await post({ restaurant_id: RB, order_id: "o1", token: "tok-1" })).status, 403);
  assertEquals(calls.length, 0);
});

Deno.test("abonnement gratuit : un seul destinataire", async () => {
  const { db, calls, post } = setup();
  db.tables.restaurants[0].plan = "free";
  await post({ restaurant_id: RA, order_id: "o1", token: "tok-1" });
  assertEquals(calls.length, 1);
  assertEquals(calls[0].body.to, "221770000011");
});

Deno.test("échec Meta enregistré puis relance par le restaurateur", async () => {
  let fail = true;
  const { db, calls, post } = setup({}, () => fail ? new Response(JSON.stringify({ error: { code: 131026, message: "Message undeliverable" } }), { status: 400 }) : new Response(JSON.stringify({ messages: [{ id: "wamid.ok" }] }), { status: 200 }));
  db.tables.restaurants[0].plan = "free";
  await post({ restaurant_id: RA, order_id: "o1", token: "tok-1" });
  const d = db.tables.order_notification_deliveries[0];
  assertEquals(d.status, "failed"); assert(String(d.error).includes("131026"));
  assertEquals((await post({ action: "retry", restaurant_id: RA, delivery_id: d.id })).status, 401);
  fail = false;
  const res = await post({ action: "retry", restaurant_id: RA, delivery_id: d.id }, "Bearer owner");
  assertEquals(res.status, 200);
  assertEquals(d.status, "sent"); assertEquals(d.provider_message_id, "meta:wamid.ok"); assertEquals(d.attempts, 2);
  assertEquals(calls.length, 2);
});

Deno.test("webhook : vérification, signature obligatoire, statut failed appliqué", async () => {
  const { db, handler, post } = setup();
  db.tables.restaurants[0].plan = "free";
  await post({ restaurant_id: RA, order_id: "o1", token: "tok-1" });
  const msgId = String(db.tables.order_notification_deliveries[0].provider_message_id).slice(5);
  const ok = await handler(new Request("https://x/f?webhook&hub.mode=subscribe&hub.verify_token=verif&hub.challenge=42"));
  assertEquals(await ok.text(), "42");
  assertEquals((await handler(new Request("https://x/f?webhook&hub.mode=subscribe&hub.verify_token=non&hub.challenge=42"))).status, 403);
  const body = JSON.stringify({ entry: [{ changes: [{ field: "messages", value: { statuses: [{ id: msgId, status: "failed", timestamp: "1", errors: [{ code: 131049, title: "Not delivered" }] }] } }] }] });
  assertEquals((await handler(new Request("https://x/f?webhook", { method: "POST", body, headers: { "x-hub-signature-256": "sha256=00" } }))).status, 401);
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode("app-secret"), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = "sha256=" + Array.from(new Uint8Array(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(body)))).map((b) => b.toString(16).padStart(2, "0")).join("");
  assertEquals((await handler(new Request("https://x/f?webhook", { method: "POST", body, headers: { "x-hub-signature-256": sig } }))).status, 200);
  assertEquals(db.tables.order_notification_deliveries[0].status, "failed");
});

Deno.test("destinataire par défaut : plus de numéro commun en mode restaurant_phone / none", async () => {
  for (const [mode, expected] of [["platform", "+221770000077"], ["restaurant_phone", "+221770000009"], ["none", null]] as const) {
    const { db, post } = setup({ WHATSAPP_DEFAULT_RECIPIENT_MODE: mode, WASENDER_DEFAULT_RECIPIENT: "+221770000077" });
    db.tables.restaurant_order_whatsapp_recipients = db.tables.restaurant_order_whatsapp_recipients.filter((r) => r.restaurant_id !== RB);
    db.tables.restaurants[1].owner_id = "u-owner";
    const j = await (await post({ action: "ensure_default", restaurant_id: RB }, "Bearer owner")).json();
    assertEquals(j.recipients[0]?.phone ?? null, expected, mode);
  }
});

Deno.test("fournisseur Wasender (défaut) : comportement actuel conservé", async () => {
  const { db, calls, post } = setup({ WHATSAPP_PROVIDER: "wasender", WASENDER_API_KEY: "k" });
  db.tables.restaurants[0].plan = "free";
  await post({ restaurant_id: RA, order_id: "o1", token: "tok-1" });
  assertEquals(calls[0].url, "https://api.wasender.dev/messages/text");
  assert(String(calls[0].body.body).startsWith("🔔 Nouvelle commande #101"));
  assertEquals(db.tables.order_notification_deliveries[0].provider_message_id, "wasender:ws-1");
});
