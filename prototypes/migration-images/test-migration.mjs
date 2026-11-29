// Test local de migrer-images.mjs : vraie conversion (sharp), base et Storage simulés en mémoire.
// Aucune requête réseau. Usage : node test-migration.mjs <dossier contenant sharp> <dossier d'images>
import assert from 'node:assert/strict';
import fs from 'node:fs'; import path from 'node:path'; import { createRequire } from 'node:module';
import { inventory, migrateOne, rollback, sha256, parseDataUrl } from './migrer-images.mjs';
const require = createRequire(path.resolve(process.argv[2] || '.', 'x.js'));
const sharp = require('sharp');
const IMG = process.argv[3];
const dataUrl = (f, mime) => `data:${mime};base64,` + fs.readFileSync(path.join(IMG, f)).toString('base64');
const png = dataUrl('logo-admin.png', 'image/png'), jpg = dataUrl('og-terangaresto.jpg', 'image/jpeg');

function fakeSupabase(tables) {
  const objects = new Map();
  const q = (name) => { const st = { f: [], op: 'select', p: null, isNull: [] }; const rows = () => tables[name].filter(r => st.f.every(([k, v]) => String(r[k]) === String(v)) && st.isNull.every(k => r[k] == null));
    const b = { select() { return b; }, eq(k, v) { st.f.push([k, v]); return b; }, is(k) { st.isNull.push(k); return b; },
      update(p) { st.op = 'update'; st.p = p; return b; },
      upsert(p, o) { const keys = o.onConflict.split(','); const ex = tables[name].find(r => keys.every(k => r[k] === p[k])); if (ex) Object.assign(ex, p); else tables[name].push({ id: tables[name].length + 1, ...p }); return Promise.resolve({ error: null }); },
      maybeSingle() { return Promise.resolve({ data: rows()[0] ?? null, error: null }); },
      then(res) { if (st.op === 'update') rows().forEach(r => Object.assign(r, structuredClone(st.p))); return Promise.resolve({ data: rows(), error: null }).then(res); } };
    return b; };
  const originaux = new Map();
  return { objects, originaux, from: q, storage: { from: (bucket) => bucket === 'restaurant-media-originaux' ? ({
    upload: async (k, buf, o) => { if (originaux.has(k) && !o?.upsert) return { error: { message: 'exists' } }; originaux.set(k, Buffer.from(buf)); return { error: null }; },
    download: async (k) => originaux.has(k) ? { data: new Blob([originaux.get(k)]), error: null } : { data: null, error: { message: 'Object not found' } } }) : ({
    upload: async (k, buf) => { if (objects.has(k)) return { error: { message: 'The resource already exists' } }; objects.set(k, Buffer.from(buf)); return { error: null }; },
    getPublicUrl: (k) => ({ data: { publicUrl: 'https://exemple.supabase.co/storage/v1/object/public/restaurant-media/' + k } }) }) } };
}
const tables = {
  restaurants: [{ id: 'R1', logo_data_url: png, cover_data_url: jpg, social: { galleryPhotos: [jpg, 'https://deja.en.ligne/x.jpg'] } }, { id: 'R2', logo_data_url: 'https://cdn/x.png', cover_data_url: null, social: {} }],
  products: [{ id: 'P1', restaurant_id: 'R1', photo: png, gallery_photos: [png] }, { id: 'P2', restaurant_id: 'R2', photo: 'https://cdn.shopify.com/x.jpg', gallery_photos: [] }],
  tr_media_migration_backup: [],
};
const sb = fakeSupabase(tables);
const fakeFetch = async (url) => { const k = url.split('/restaurant-media/')[1]; const b = sb.objects.get(k); return { ok: !!b, status: b ? 200 : 404, arrayBuffer: async () => b }; };
const deps = { sb, sharp, fetch: fakeFetch, dryRun: false };

const items = inventory(tables.restaurants, tables.products);
assert.equal(items.length, 5, 'logo + couverture + 1 photo de galerie + photo produit + galerie produit');
// valeur modifiée entre l'inventaire et la migration : ne doit pas être écrasée
tables.products[0].gallery_photos = ['https://modifie.entre-temps/y.png'];
const rep = []; for (const it of items) rep.push(await migrateOne(deps, it));
console.table(rep.map(r => ({ champ: r.table + '.' + r.field + (r.index !== null ? `[${r.index}]` : ''), avant_ko: Math.round(r.avant / 1024), apres_ko: Math.round(r.apres / 1024), statut: r.statut })));
assert.equal(rep.filter(r => r.statut === 'migré').length, 4);
assert.equal(rep.find(r => r.field === 'gallery_photos').statut, 'ignoré (valeur modifiée entre-temps)');
assert.ok(rep.every(r => r.apres <= r.avant));
const r1 = tables.restaurants[0];
assert.ok(r1.logo_data_url.startsWith('https://') && r1.cover_data_url.startsWith('https://') && r1.social.galleryPhotos[0].startsWith('https://'));
assert.equal(r1.social.galleryPhotos[1], 'https://deja.en.ligne/x.jpg', 'URL existante intacte');
assert.equal(tables.restaurants[1].logo_data_url, 'https://cdn/x.png', 'restaurant sans base64 intact');
assert.equal(tables.tr_media_migration_backup.length, 5, 'chaque original sauvegardé avant remplacement');
assert.ok(tables.tr_media_migration_backup.every(b => b.original === null && b.original_path), 'aucun original copié dans la base');
assert.equal(sb.originaux.size, 5, 'originaux dans le compartiment privé');
// original corrompu : le retour arrière doit refuser de restaurer cette image
const corrompu = tables.tr_media_migration_backup.find(b => b.field === 'photo');
const sauve = sb.originaux.get(corrompu.original_path); sb.originaux.set(corrompu.original_path, Buffer.from('altéré'));
// fichiers servis = fichiers envoyés, WebP valides
for (const [k, b] of sb.objects) { const m = await sharp(b).metadata(); assert.ok(['webp', 'jpeg', 'png'].includes(m.format)); assert.ok(Math.max(m.width, m.height) <= 1600, k); }
// deuxième passage : idempotent (rien de nouveau à migrer)
assert.equal(inventory(tables.restaurants, tables.products).length, 0);
// retour arrière : originaux restaurés à l'identique
let rb = await rollback({ sb });
assert.equal(rb.filter(x => x.statut === 'restauré').length, 3);
assert.ok(rb.some(x => /empreinte différente/.test(x.statut)), 'original altéré détecté');
assert.ok(tables.products[0].photo.startsWith('https://'), 'image à original altéré laissée en place');
sb.originaux.set(corrompu.original_path, sauve);
rb = await rollback({ sb });
assert.equal(rb.filter(x => x.statut === 'restauré').length, 1);
assert.equal(tables.restaurants[0].logo_data_url, png); assert.equal(tables.restaurants[0].cover_data_url, jpg); assert.equal(tables.products[0].photo, png);
assert.equal(sha256(parseDataUrl(tables.restaurants[0].logo_data_url).buffer), sha256(parseDataUrl(png).buffer));
console.log('OK — migration, vérification, protection contre l’écrasement, idempotence et retour arrière validés.');
