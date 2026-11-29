#!/usr/bin/env node
// TerangaResto — migration des images base64 vers Supabase Storage. PRÉPARÉ, NON EXÉCUTÉ.
//
// Principe (aucune suppression) :
//   1. lire chaque image base64 (logo, couverture, galerie, photos produits) ;
//   2. la convertir en WebP redimensionné (logo 512 px, couverture 1600 px, autres 1200 px) ;
//   3. l'envoyer dans le bucket public « restaurant-media » sous un nom = empreinte du contenu
//      (cache navigateur/CDN d'un an possible, jamais de collision) ;
//   4. vérifier le fichier en ligne (taille + empreinte SHA-256 relues) ;
//   5. sauvegarder l'original dans public.tr_media_migration_backup ;
//   6. remplacer, dans la ligne, le base64 par l'URL publique — seulement si la valeur n'a pas
//      changé entre-temps. Le site accepte déjà les URL https dans ces champs (safeImageSrc).
// Retour arrière : --rollback remet chaque original sauvegardé là où l'URL migrée est encore présente.
//
// Usage (par le propriétaire, clé jamais écrite dans un fichier) :
//   SUPABASE_URL=https://nkbvzfdnhsyyjrwwtjfc.supabase.co SUPABASE_SERVICE_ROLE_KEY=... \
//   node migrer-images.mjs --dry-run            # défaut : aucune écriture, rapport + fichiers convertis en local
//   node migrer-images.mjs --execute [--limit N] [--restaurant <id>]
//   node migrer-images.mjs --rollback [--restaurant <id>]
// Prérequis : npm install @supabase/supabase-js@2 sharp
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

export const BUCKET = 'restaurant-media';
export const LIMITS = { logo: 512, cover: 1600, gallery: 1200, product: 1200 };
const QUALITY = 80;

export function parseDataUrl(v) {
  const m = /^data:(image\/(png|jpe?g|webp|gif|svg\+xml));base64,([A-Za-z0-9+/=\s]+)$/i.exec(String(v || ''));
  if (!m) return null;
  return { mime: m[1].toLowerCase(), buffer: Buffer.from(m[3].replace(/\s+/g, ''), 'base64') };
}
export const ORIG_BUCKET = 'restaurant-media-originaux';
export const backupPath = (item) => `${item.table}/${item.id}/${item.field}${item.index == null ? '' : '-' + item.index}.txt`;
export const sha256 = (buf) => crypto.createHash('sha256').update(buf).digest('hex');

/** Liste toutes les images base64 à migrer, avec leur emplacement exact. */
export function inventory(restaurants, products) {
  const out = [];
  for (const r of restaurants) {
    if (parseDataUrl(r.logo_data_url)) out.push({ table: 'restaurants', id: r.id, restaurant_id: r.id, field: 'logo_data_url', index: null, kind: 'logo', value: r.logo_data_url });
    if (parseDataUrl(r.cover_data_url)) out.push({ table: 'restaurants', id: r.id, restaurant_id: r.id, field: 'cover_data_url', index: null, kind: 'cover', value: r.cover_data_url });
    const g = Array.isArray(r.social?.galleryPhotos) ? r.social.galleryPhotos : [];
    g.forEach((v, i) => { if (parseDataUrl(v)) out.push({ table: 'restaurants', id: r.id, restaurant_id: r.id, field: 'social.galleryPhotos', index: i, kind: 'gallery', value: v }); });
  }
  for (const p of products) {
    if (parseDataUrl(p.photo)) out.push({ table: 'products', id: p.id, restaurant_id: p.restaurant_id, field: 'photo', index: null, kind: 'product', value: p.photo });
    const g = Array.isArray(p.gallery_photos) ? p.gallery_photos : [];
    g.forEach((v, i) => { if (parseDataUrl(v)) out.push({ table: 'products', id: p.id, restaurant_id: p.restaurant_id, field: 'gallery_photos', index: i, kind: 'product', value: v }); });
  }
  return out;
}

/** Conversion WebP (sharp), sans agrandissement, orientation EXIF respectée. Les SVG/GIF restent tels quels. */
export async function convert(sharp, item) {
  const src = parseDataUrl(item.value);
  if (/svg|gif/.test(src.mime)) return { buffer: src.buffer, mime: src.mime, ext: src.mime.includes('svg') ? 'svg' : 'gif', original: src };
  const max = LIMITS[item.kind] || 1200;
  const buffer = await sharp(src.buffer).rotate().resize({ width: max, height: max, fit: 'inside', withoutEnlargement: true }).webp({ quality: QUALITY }).toBuffer();
  // si la conversion n'apporte rien (déjà petite), on garde l'original
  if (buffer.length >= src.buffer.length) return { buffer: src.buffer, mime: src.mime, ext: src.mime.split('/')[1].replace('jpeg', 'jpg'), original: src };
  return { buffer, mime: 'image/webp', ext: 'webp', original: src };
}

export const objectPath = (item, conv) => `${item.restaurant_id}/${item.kind}-${sha256(conv.buffer).slice(0, 20)}.${conv.ext}`;

function readField(row, item) {
  if (item.field === 'social.galleryPhotos') return row.social?.galleryPhotos?.[item.index];
  if (item.field === 'gallery_photos') return row.gallery_photos?.[item.index];
  return row[item.field];
}
function patchFor(row, item, newValue) {
  if (item.field === 'social.galleryPhotos') { const s = structuredClone(row.social || {}); s.galleryPhotos[item.index] = newValue; return { social: s }; }
  if (item.field === 'gallery_photos') { const g = [...row.gallery_photos]; g[item.index] = newValue; return { gallery_photos: g }; }
  return { [item.field]: newValue };
}
const COLS = { restaurants: 'id,logo_data_url,cover_data_url,social', products: 'id,restaurant_id,photo,gallery_photos' };

/** Migre une image ; renvoie une ligne de rapport. `deps` = { sb, sharp, fetch, dryRun, outDir } */
export async function migrateOne(deps, item) {
  const conv = await convert(deps.sharp, item);
  const key = objectPath(item, conv);
  const rep = { table: item.table, id: item.id, field: item.field, index: item.index, avant: conv.original.buffer.length, apres: conv.buffer.length, objet: key };
  if (deps.dryRun) { if (deps.outDir) { fs.mkdirSync(path.join(deps.outDir, path.dirname(key)), { recursive: true }); fs.writeFileSync(path.join(deps.outDir, key), conv.buffer); } return { ...rep, statut: 'simulé' }; }
  // 1. envoi (contenu adressé par empreinte : un second passage retrouve le même fichier)
  const up = await deps.sb.storage.from(BUCKET).upload(key, conv.buffer, { contentType: conv.mime, cacheControl: '31536000', upsert: false });
  if (up.error && !/exists|duplicate/i.test(up.error.message || '')) return { ...rep, statut: 'échec envoi', erreur: up.error.message };
  const url = deps.sb.storage.from(BUCKET).getPublicUrl(key).data.publicUrl;
  // 2. vérification du fichier réellement servi
  const res = await deps.fetch(url);
  const served = Buffer.from(await res.arrayBuffer());
  if (!res.ok || served.length !== conv.buffer.length || sha256(served) !== sha256(conv.buffer)) return { ...rep, statut: 'échec vérification', url, http: res.status };
  // 3. sauvegarde de l'original : la data URL exacte (texte) va dans le compartiment PRIVÉ
  //    restaurant-media-originaux, puis est relue et comparée octet par octet (SHA-256) ;
  //    la base ne garde que le chemin et les empreintes (quota base de données préservé).
  const originalPath = backupPath(item);
  const textSha = sha256(Buffer.from(item.value, 'utf8'));
  const ob = await deps.sb.storage.from(ORIG_BUCKET).upload(originalPath, Buffer.from(item.value, 'utf8'), { contentType: 'text/plain', upsert: true });
  if (ob.error) return { ...rep, statut: 'échec sauvegarde original', erreur: ob.error.message };
  const back = await deps.sb.storage.from(ORIG_BUCKET).download(originalPath);
  const backText = back.data ? Buffer.from(await back.data.arrayBuffer()) : null;
  if (back.error || !backText || sha256(backText) !== textSha) return { ...rep, statut: 'échec vérification original', erreur: back.error?.message };
  const bk = await deps.sb.from('tr_media_migration_backup').upsert({ source_table: item.table, row_id: String(item.id), field: item.field, item_index: item.index ?? -1, original: null, original_path: originalPath, original_sha256: textSha, new_url: url, bytes_before: conv.original.buffer.length, bytes_after: conv.buffer.length }, { onConflict: 'source_table,row_id,field,item_index' });
  if (bk.error) return { ...rep, statut: 'échec sauvegarde', erreur: bk.error.message };
  // 4. remplacement, seulement si la valeur n'a pas changé depuis l'inventaire
  const { data: row, error: re } = await deps.sb.from(item.table).select(COLS[item.table]).eq('id', item.id).maybeSingle();
  if (re || !row) return { ...rep, statut: 'ligne introuvable' };
  if (readField(row, item) !== item.value) return { ...rep, statut: 'ignoré (valeur modifiée entre-temps)', url };
  const { error: ue } = await deps.sb.from(item.table).update(patchFor(row, item, url)).eq('id', item.id);
  return ue ? { ...rep, statut: 'échec mise à jour', erreur: ue.message } : { ...rep, statut: 'migré', url };
}

export async function rollback(deps, filterRestaurant) {
  let q = deps.sb.from('tr_media_migration_backup').select('*').is('restored_at', null);
  const { data: rows, error } = await q; if (error) throw new Error(error.message);
  const out = [];
  for (const b of rows) {
    const item = { table: b.source_table, id: b.row_id, field: b.field, index: b.item_index < 0 ? null : b.item_index };
    const { data: row } = await deps.sb.from(item.table).select(COLS[item.table]).eq('id', item.id).maybeSingle();
    if (!row) { out.push({ ...item, statut: 'ligne introuvable' }); continue; }
    if (filterRestaurant && String(row.restaurant_id ?? row.id) !== filterRestaurant) continue;
    if (readField(row, item) !== b.new_url) { out.push({ ...item, statut: 'non restauré (valeur modifiée depuis la migration)' }); continue; }
    let original = b.original;
    if (!original && b.original_path) {
      const dl = await deps.sb.storage.from(ORIG_BUCKET).download(b.original_path);
      const buf = dl.data ? Buffer.from(await dl.data.arrayBuffer()) : null;
      if (dl.error || !buf || sha256(buf) !== b.original_sha256) { out.push({ ...item, statut: 'non restauré (original illisible ou empreinte différente)' }); continue; }
      original = buf.toString('utf8');
    }
    const { error: ue } = await deps.sb.from(item.table).update(patchFor(row, item, original)).eq('id', item.id);
    if (!ue) await deps.sb.from('tr_media_migration_backup').update({ restored_at: new Date().toISOString() }).eq('id', b.id);
    out.push({ ...item, statut: ue ? 'échec' : 'restauré' });
  }
  return out;
}

async function main() {
  const args = process.argv.slice(2), has = (f) => args.includes(f), val = (f) => { const i = args.indexOf(f); return i >= 0 ? args[i + 1] : null; };
  const mode = has('--rollback') ? 'rollback' : has('--execute') ? 'execute' : 'dry-run';
  const url = process.env.SUPABASE_URL, key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) { console.error('SUPABASE_URL et SUPABASE_SERVICE_ROLE_KEY sont requis (variables d’environnement, jamais dans un fichier).'); process.exit(2); }
  const { createClient } = await import('@supabase/supabase-js');
  const sb = createClient(url, key, { auth: { persistSession: false } });
  if (mode === 'rollback') { console.log(JSON.stringify(await rollback({ sb }, val('--restaurant')), null, 1)); return; }
  const sharp = (await import('sharp')).default;
  const only = val('--restaurant'), limit = Number(val('--limit') || Infinity);
  // lecture page par page (évite de transférer 68 Mo d'un coup)
  const read = async (table, cols) => { const all = []; for (let from = 0; ; from += 5) { let q = sb.from(table).select(cols).range(from, from + 4).order('id'); if (only) q = table === 'restaurants' ? q.eq('id', only) : q.eq('restaurant_id', only); const { data, error } = await q; if (error) throw new Error(error.message); all.push(...data); if (data.length < 5) return all; } };
  const items = inventory(await read('restaurants', COLS.restaurants), await read('products', COLS.products)).slice(0, limit);
  const deps = { sb, sharp, fetch, dryRun: mode === 'dry-run', outDir: mode === 'dry-run' ? path.resolve('migration-apercu') : null };
  const report = []; for (const it of items) { const r = await migrateOne(deps, it); report.push(r); console.log(`${r.statut.padEnd(12)} ${r.table}.${r.field}${r.index !== null ? '[' + r.index + ']' : ''} ${r.id} ${Math.round(r.avant / 1024)} Ko -> ${Math.round(r.apres / 1024)} Ko`); }
  const tot = (k) => report.reduce((a, r) => a + r[k], 0);
  fs.writeFileSync(`rapport-migration-${mode}-${Date.now()}.json`, JSON.stringify(report, null, 1));
  console.log(`\n${report.length} image(s) — ${(tot('avant') / 1048576).toFixed(1)} Mo -> ${(tot('apres') / 1048576).toFixed(1)} Mo (${mode})`);
}
if (import.meta.url === `file://${process.argv[1]}`) main().catch((e) => { console.error(e); process.exit(1); });
