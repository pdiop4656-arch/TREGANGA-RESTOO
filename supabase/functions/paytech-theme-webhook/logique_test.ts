// deno test supabase/functions/paytech-theme-webhook/logique_test.ts
// Clés FACTICES de test uniquement (aucune vraie clé PayTech ici).
import { controlerVente, hmacSha256Hex, lireParametres, montantPayTech, REF_THEME, sha256Hex, verifierIpn } from "./logique.ts";

const K = "cle_test_factice", S = "secret_test_factice";
const egal = (a: unknown, b: unknown, m: string) => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${m} : ${JSON.stringify(a)} ≠ ${JSON.stringify(b)}`); };

Deno.test("HMAC valide accepté", async () => {
  const h = await hmacSha256Hex(`100|THM-ABC123DEF456|${K}`, S);
  egal(await verifierIpn({ ref_command: "THM-ABC123DEF456", item_price: "100", hmac_compute: h }, K, S), { ok: true, methode: "hmac" }, "hmac");
});
Deno.test("HMAC calculé sur un autre montant refusé (montant falsifié)", async () => {
  const h = await hmacSha256Hex(`100|THM-ABC123DEF456|${K}`, S);
  egal((await verifierIpn({ ref_command: "THM-ABC123DEF456", item_price: "1", hmac_compute: h }, K, S)).ok, false, "montant");
});
Deno.test("HMAC invalide refusé, sans repli sur SHA256", async () => {
  const p = { ref_command: "THM-ABC123DEF456", item_price: "100", hmac_compute: "00", api_key_sha256: await sha256Hex(K), api_secret_sha256: await sha256Hex(S) };
  egal((await verifierIpn(p, K, S)).ok, false, "repli interdit");
});
Deno.test("SHA256 des clés accepté", async () => {
  egal(await verifierIpn({ ref_command: "THM-X1Y2Z3", api_key_sha256: await sha256Hex(K), api_secret_sha256: await sha256Hex(S) }, K, S), { ok: true, methode: "sha256" }, "sha");
});
Deno.test("Aucune signature ou mauvaise clé : refusé", async () => {
  egal((await verifierIpn({ ref_command: "THM-X1Y2Z3" }, K, S)).ok, false, "vide");
  egal((await verifierIpn({ ref_command: "THM-X1Y2Z3", api_key_sha256: await sha256Hex("autre"), api_secret_sha256: await sha256Hex(S) }, K, S)).ok, false, "mauvaise clé");
});
Deno.test("Montants PayTech", () => {
  egal([montantPayTech("100"), montantPayTech("1,000"), montantPayTech("100.00"), montantPayTech("10.5"), montantPayTech("")], [100, 1000, 100, null, null], "montants");
});
Deno.test("Devise et environnement", () => {
  egal([controlerVente({ currency: "XOF", env: "prod" }, "prod"), controlerVente({ currency: "EUR" }, "prod"), controlerVente({ env: "test" }, "prod"), controlerVente({}, "prod")], [null, "devise", "environnement", null], "contrôles");
});
Deno.test("Seules les références thèmes sont traitées", () => {
  egal([REF_THEME.test("THM-ABC123DEF456"), REF_THEME.test("TR-123456"), REF_THEME.test("THM-abc")], [true, false, false], "réf");
});
Deno.test("Lecture formulaire et JSON", async () => {
  egal((await lireParametres(new Request("http://x", { method: "POST", body: "ref_command=THM-A1B2C3&item_price=100", headers: { "content-type": "application/x-www-form-urlencoded" } }))).item_price, "100", "form");
  egal((await lireParametres(new Request("http://x", { method: "POST", body: JSON.stringify({ ref_command: "THM-A1B2C3", item_price: 100 }) }))).item_price, "100", "json");
});
