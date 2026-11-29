// deno test -A logique_test.ts — vraie conversion WebP (imagescript), base et Storage simulés, aucun réseau.
import assert from "node:assert/strict";
import { decode } from "npm:imagescript@4.0.1";
import { inventory, migrateOne, parseDataUrl, rollback, sha256 } from "./logique.ts";
const IMG = "/home/claude/treganga-restoo/assets/images/";
const b64 = (u: Uint8Array) => btoa(Array.from(u, (c) => String.fromCharCode(c)).join(""));
const png = "data:image/png;base64," + b64(await Deno.readFile(IMG + "logo-admin.png"));
const jpg = "data:image/jpeg;base64," + b64(await Deno.readFile(IMG + "og-terangaresto.jpg"));

function fake(tables: Record<string, any[]>) {
  const pub = new Map<string, Uint8Array>(), priv = new Map<string, Uint8Array>();
  const q = (name: string) => { const st: any = { f: [], op: "select", p: null, isNull: [] };
    const rows = () => tables[name].filter((r) => st.f.every(([k, v]: any) => String(r[k]) === String(v)) && st.isNull.every((k: string) => r[k] == null));
    const b: any = { select() { return b; }, eq(k: string, v: unknown) { st.f.push([k, v]); return b; }, is(k: string) { st.isNull.push(k); return b; },
      update(p: any) { st.op = "update"; st.p = p; return b; },
      upsert(p: any, o: any) { const keys = o.onConflict.split(","); const ex = tables[name].find((r) => keys.every((k: string) => r[k] === p[k])); if (ex) Object.assign(ex, p); else tables[name].push({ id: tables[name].length + 1, ...p }); return Promise.resolve({ error: null }); },
      maybeSingle() { return Promise.resolve({ data: rows()[0] ?? null, error: null }); },
      then(res: any) { if (st.op === "update") rows().forEach((r) => Object.assign(r, structuredClone(st.p))); return Promise.resolve({ data: rows(), error: null }).then(res); } };
    return b; };
  return { pub, priv, from: q, storage: { from: (bucket: string) => bucket === "restaurant-media-originaux" ? {
      upload: async (k: string, u: Uint8Array) => { priv.set(k, u); return { error: null }; },
      download: async (k: string) => priv.has(k) ? { data: new Blob([priv.get(k)! as BlobPart]), error: null } : { data: null, error: { message: "not found" } } } : {
      upload: async (k: string, u: Uint8Array) => { if (pub.has(k)) return { error: { message: "The resource already exists" } }; pub.set(k, u); return { error: null }; },
      getPublicUrl: (k: string) => ({ data: { publicUrl: "https://x.supabase.co/storage/v1/object/public/restaurant-media/" + k } }) } } };
}

Deno.test("migration serveur : conversion, vérifications, sauvegarde privée, retour arrière", async () => {
  const tables: Record<string, any[]> = {
    restaurants: [{ id: "R1", logo_data_url: png, cover_data_url: jpg, social: { galleryPhotos: [jpg, "https://deja/x.jpg"] } }],
    products: [{ id: "P1", restaurant_id: "R1", photo: png, gallery_photos: [png] }],
    tr_media_migration_backup: [],
  };
  const sb = fake(tables);
  const f = (async (url: string) => { const b = sb.pub.get(url.split("/restaurant-media/")[1]); return new Response((b ?? null) as BodyInit | null, { status: b ? 200 : 404 }); }) as typeof fetch;
  const items = inventory(tables.restaurants, tables.products);
  assert.equal(items.length, 5);
  // simulation : aucune écriture
  const sim = await migrateOne({ sb, fetch: f, dryRun: true }, items[0]);
  assert.equal(sim.statut, "simulé"); assert.equal(sb.pub.size, 0); assert.equal(tables.restaurants[0].logo_data_url, png);
  tables.products[0].gallery_photos = ["https://modifie/y.png"]; // modifiée entre-temps
  const rep = []; for (const it of items) rep.push(await migrateOne({ sb, fetch: f, dryRun: false }, it));
  assert.deepEqual(rep.map((r) => r.statut), ["migré", "migré", "migré", "migré", "ignoré (valeur modifiée entre-temps)"]);
  for (const r of rep) assert.ok(Number(r.apres) <= Number(r.avant));
  for (const [k, u] of sb.pub) { const im: any = await decode(u); assert.ok(Math.max(im.width, im.height) <= (k.endsWith("-v640.webp") ? 640 : 1600), k); assert.ok(k.endsWith(".webp")); }
  const vignettes = [...sb.pub.keys()].filter((k) => k.endsWith("-v640.webp"));
  assert.equal(vignettes.length, 1, "une vignette pour la photo produit uniquement");
  assert.ok(sb.pub.has(vignettes[0].replace("-v640.webp", ".webp")), "vignette à côté de l'image complète");
  assert.ok(tables.tr_media_migration_backup.every((b) => b.original === null && b.original_path));
  // l'original privé est exactement la data URL d'origine
  const bLogo = tables.tr_media_migration_backup.find((b) => b.field === "logo_data_url");
  assert.equal(new TextDecoder().decode(sb.priv.get(bLogo.original_path)!), png);
  assert.ok(tables.restaurants[0].logo_data_url.startsWith("https://"));
  assert.equal(tables.restaurants[0].social.galleryPhotos[1], "https://deja/x.jpg");
  assert.equal(inventory(tables.restaurants, tables.products).length, 0, "idempotent");
  // retour arrière, avec un original altéré refusé
  const bPhoto = tables.tr_media_migration_backup.find((b) => b.field === "photo");
  const sauve = sb.priv.get(bPhoto.original_path)!; sb.priv.set(bPhoto.original_path, new TextEncoder().encode("altéré"));
  let rb = await rollback({ sb });
  assert.equal(rb.filter((x) => x.statut === "restauré").length, 3);
  assert.ok(tables.products[0].photo.startsWith("https://"));
  sb.priv.set(bPhoto.original_path, sauve);
  rb = await rollback({ sb });
  assert.equal(rb.filter((x) => x.statut === "restauré").length, 1);
  assert.equal(tables.restaurants[0].logo_data_url, png); assert.equal(tables.restaurants[0].cover_data_url, jpg); assert.equal(tables.products[0].photo, png);
  assert.equal(await sha256(parseDataUrl(tables.restaurants[0].cover_data_url)!.bytes), await sha256(parseDataUrl(jpg)!.bytes));
  console.table(rep.map((r) => ({ cle: r.cle, avant_ko: Math.round(Number(r.avant) / 1024), apres_ko: Math.round(Number(r.apres) / 1024), statut: r.statut })));
});

Deno.test("image corrompue : échec de conversion propre, rien n'est écrit", async () => {
  const tables: Record<string, any[]> = { restaurants: [{ id: "R2", logo_data_url: "data:image/png;base64,AAAA", cover_data_url: null, social: {} }], products: [], tr_media_migration_backup: [] };
  const sb = fake(tables);
  const [it] = inventory(tables.restaurants, []);
  const r = await migrateOne({ sb, fetch, dryRun: false }, it);
  assert.equal(r.statut, "échec conversion");
  assert.equal(sb.pub.size, 0); assert.equal(tables.tr_media_migration_backup.length, 0);
  assert.equal(tables.restaurants[0].logo_data_url, "data:image/png;base64,AAAA");
});
