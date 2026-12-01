// Test local (SIMULATION) de clever-subscription-reminders v81 : aucun réseau, aucun envoi réel.
// deno run --allow-env --allow-read --import-map=tools/tarifs/import_map.json tools/tarifs/test_rappels.ts
import { etat } from "./stub_supabase.ts";
Deno.env.set("SUPABASE_URL", "https://exemple.invalid"); Deno.env.set("SUPABASE_SERVICE_ROLE_KEY", "cle-test"); Deno.env.set("RESEND_API_KEY", "re_test");
let handler: (r: Request) => Promise<Response> = async () => new Response();
(Deno as any).serve = (h: any) => { handler = h; return {} as any; };
const envois: any[] = [];
globalThis.fetch = (async (url: string, init: any) => {
  const b = JSON.parse(init.body);
  if (String(url).includes("email-communications-guard")) return new Response(JSON.stringify({ ok: true, results: [{ status: "AUTHORIZED" }] }));
  if (String(url).includes("api.resend.com")) { envois.push(b); return new Response(JSON.stringify({ id: "simule" })); }
  throw new Error("réseau interdit : " + url);
}) as any;
await import("../../supabase/functions-preparees/clever-subscription-reminders/index.ts");
const appel = (q = "", secret = "secret-test") => handler(new Request("https://x/f" + q, { method: "POST", headers: { "x-cron-secret": secret } }));
let echecs = 0; const ok = (c: boolean, m: string) => { console.log((c ? "OK   " : "ÉCHEC") + " " + m); if (!c) echecs++; };
const NB = " ";
// 1. Secret invalide
ok((await appel("?apercu=true", "faux")).status === 401, "secret invalide refusé (401)");
// 2. Aperçu : 18 messages, aucun envoi, aucune écriture
const ap = await (await appel("?apercu=true")).json();
ok(ap.resultats.length === 18 && envois.length === 0 && etat.inserts.length === 0, "aperçu : 18 messages, 0 envoi, 0 écriture");
ok(ap.tarifs.starter.monthly === 4000 && ap.tarifs.pro.monthly === 8000 && ap.tarifs.starter.annual === 40320 && ap.tarifs.pro.annual === 80640, "grille = 4000/8000 (annuel 40320/80640)");
for (const r of ap.resultats) {
  const h = r.html as string;
  ok(!/[37][\s  .]?000/.test(h + r.sujet) && h.includes(`4${NB}000${NB}FCFA / mois`) && h.includes(`8${NB}000${NB}FCFA / mois`)
     && h.includes('href="https://www.terangaresto.com/?page=abonnement"') && h.includes("10/12/2026"),
     `${r.plan}/${r.etape} : 4 000 et 8 000 / mois, aucun 3 000/7 000, lien abonnement, date 10/12/2026`);
  const m = { free: `à partir de 4${NB}000${NB}FCFA / mois`, starter: `4${NB}000${NB}FCFA / mois`, pro: `8${NB}000${NB}FCFA / mois` }[r.plan as string];
  const n = { free: "Essai gratuit", starter: "Starter", pro: "Premium" }[r.plan as string];
  ok(r.variables.montant === m && r.variables.nom_forfait === n && r.variables.date_expiration === "10/12/2026", `${r.plan}/${r.etape} : variables montant « ${r.variables.montant} », forfait ${r.variables.nom_forfait}`);
}
// 3. Production simulée : J-5 starter, J-3 pro, J-1 essai, J+10 pro, J+20 starter, J+30 essai, J+7 (rien)
const H = 3600e3, J = 86400e3, t = Date.now();
etat.restaurants = [
  { id: "a", name: "Resto A", plan: "starter", subscription_status: "active", current_period_end: new Date(t + 5 * J - H).toISOString() },
  { id: "b", name: "Resto B", plan: "pro", subscription_status: "active", current_period_end: new Date(t + 3 * J - H).toISOString() },
  { id: "c", name: "Resto C", plan: "free", subscription_status: "trialing", trial_ends_at: new Date(t + 1 * J - H).toISOString() },
  { id: "d", name: "Resto D", plan: "pro", subscription_status: "expired", current_period_end: new Date(t - 10 * J - H).toISOString() },
  { id: "e", name: "Resto E", plan: "starter", subscription_status: "expired", current_period_end: new Date(t - 20 * J - H).toISOString() },
  { id: "f", name: "Resto F", plan: "free", subscription_status: "expired", current_period_end: new Date(t - 30 * J - H).toISOString() },
  { id: "g", name: "Resto G", plan: "pro", subscription_status: "expired", current_period_end: new Date(t - 7 * J - H).toISOString() },
];
const prod = await (await appel()).json();
ok(prod.processed === 7 && prod.sent === 6 && envois.length === 6 && etat.inserts.length === 6, `production simulée : 7 traités, 6 envoyés, 6 enregistrés (reçu ${prod.sent})`);
ok(JSON.stringify(etat.inserts.map((i: any) => i.row.reminder_type)) === JSON.stringify(["j5", "j3", "j1", "j10", "j20", "j30"]), "types enregistrés j5,j3,j1,j10,j20,j30");
for (const e of envois) ok(!/[37][\s  .]?000/.test(e.html) && e.html.includes(`8${NB}000${NB}FCFA`) && e.to[0].endsWith("@exemple.invalid"), `envoi simulé « ${e.subject} » → ${e.to[0]} sans ancien prix`);
// 4. Modèle de bibliothèque actif : substitution de {{montant}}
etat.rendre = (a: any) => ({ modele_actif: true, version: 9, sujet: "Rappel {{nom_forfait}}", html: "<p>{{montant}} | {{prix_starter}} | {{prix_premium}} | {{lien_renouvellement}}</p>".replace(/\{\{(\w+)\}\}/g, (_: string, k: string) => a.p_variables[k]) });
const ap2 = await (await appel("?apercu=true")).json();
const pro = ap2.resultats.find((r: any) => r.plan === "pro" && r.etape === "j5");
ok(pro.source === "bibliotheque" && pro.html === `<p>8${NB}000${NB}FCFA / mois | 4${NB}000${NB}FCFA / mois | 8${NB}000${NB}FCFA / mois | https://www.terangaresto.com/?page=abonnement</p>`, "modèle actif : {{montant}} Premium = 8 000 FCFA / mois, liens corrects");
console.log(echecs ? `\n${echecs} ÉCHEC(S)` : "\nTOUS LES CONTRÔLES RÉUSSIS"); if (echecs) Deno.exit(1);
