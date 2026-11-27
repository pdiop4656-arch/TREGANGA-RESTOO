// Test de l'enveloppe Vercel (aucun réseau) : deno test prototypes/whatsapp-meta/vercel/
import nodeAssert from "node:assert/strict";
import { makeVercelHandlers } from "./whatsapp-notification.ts";

Deno.test("Vercel : vérification du webhook Meta et refus sans jeton de commande", async () => {
  const fakeClient = () => ({ from: () => { throw new Error("aucun accès base attendu"); }, auth: { getUser: async () => ({ data: null, error: new Error("x") }) } });
  const env: Record<string, string> = { WHATSAPP_PROVIDER: "meta", META_WA_VERIFY_TOKEN: "verif", META_WA_APP_SECRET: "s", META_WA_ACCESS_TOKEN: "t", META_WA_PHONE_NUMBER_ID: "1" };
  const h = makeVercelHandlers({ createClient: fakeClient as any, env: (k) => env[k], fetch: (() => { throw new Error("aucun appel réseau attendu"); }) as any });
  const ok = await h.GET(new Request("https://x/api/whatsapp-notification?webhook&hub.mode=subscribe&hub.verify_token=verif&hub.challenge=7"));
  nodeAssert.equal(await ok.text(), "7");
  const bad = await h.POST(new Request("https://x/api/whatsapp-notification?webhook", { method: "POST", body: "{}", headers: { "x-hub-signature-256": "sha256=00" } }));
  nodeAssert.equal(bad.status, 401);
  const incomplete = await h.POST(new Request("https://x/api/whatsapp-notification", { method: "POST", body: JSON.stringify({ restaurant_id: "r" }) }));
  nodeAssert.equal(incomplete.status, 400);
});
