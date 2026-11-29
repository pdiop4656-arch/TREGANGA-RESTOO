// Migration des images base64 -> Storage, version fonction Supabase (Deno). Même méthode que
// ../migrer-images.mjs : conversion WebP, envoi par empreinte, relecture vérifiée, original exact
// sauvegardé dans un compartiment PRIVÉ et relu (SHA-256), remplacement seulement si la valeur
// n'a pas changé. Aucune suppression. Retour arrière image par image.
import { decode } from "npm:imagescript@4.0.1";

export const BUCKET = "restaurant-media";
export const ORIG_BUCKET = "restaurant-media-originaux";
export const LIMITS: Record<string, number> = { logo: 512, cover: 1600, gallery: 1200, product: 1200 };
export const QUALITY = 80;
export const MAX_UPLOAD = 2 * 1024 * 1024; // limite du compartiment public

export type Item = { table: "restaurants" | "products"; id: string; restaurant_id: string; field: string; index: number | null; kind: string; value: string };

const enc = new TextEncoder();
export async function sha256(buf: Uint8Array): Promise<string> {
  const h = new Uint8Array(await crypto.subtle.digest("SHA-256", new Uint8Array(buf)));
  return Array.from(h, (b) => b.toString(16).padStart(2, "0")).join("");
}
function b64ToBytes(b64: string): Uint8Array {
  const bin = atob(b64.replace(/\s+/g, ""));
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

export function parseDataUrl(v: unknown): { mime: string; bytes: Uint8Array } | null {
  const m = /^data:(image\/(png|jpe?g|webp|gif|svg\+xml));base64,([A-Za-z0-9+/=\s]+)$/i.exec(String(v ?? ""));
  if (!m) return null;
  return { mime: m[1].toLowerCase(), bytes: b64ToBytes(m[3]) };
}

export function inventory(restaurants: any[], products: any[]): Item[] {
  const out: Item[] = [];
  for (const r of restaurants) {
    if (parseDataUrl(r.logo_data_url)) out.push({ table: "restaurants", id: r.id, restaurant_id: r.id, field: "logo_data_url", index: null, kind: "logo", value: r.logo_data_url });
    if (parseDataUrl(r.cover_data_url)) out.push({ table: "restaurants", id: r.id, restaurant_id: r.id, field: "cover_data_url", index: null, kind: "cover", value: r.cover_data_url });
    const g = Array.isArray(r.social?.galleryPhotos) ? r.social.galleryPhotos : [];
    g.forEach((v: unknown, i: number) => { if (parseDataUrl(v)) out.push({ table: "restaurants", id: r.id, restaurant_id: r.id, field: "social.galleryPhotos", index: i, kind: "gallery", value: String(v) }); });
  }
  for (const p of products) {
    if (parseDataUrl(p.photo)) out.push({ table: "products", id: p.id, restaurant_id: p.restaurant_id, field: "photo", index: null, kind: "product", value: p.photo });
    const g = Array.isArray(p.gallery_photos) ? p.gallery_photos : [];
    g.forEach((v: unknown, i: number) => { if (parseDataUrl(v)) out.push({ table: "products", id: p.id, restaurant_id: p.restaurant_id, field: "gallery_photos", index: i, kind: "product", value: String(v) }); });
  }
  return out;
}

export const itemKey = (it: Pick<Item, "table" | "id" | "field" | "index">) => `${it.table}:${it.id}:${it.field}:${it.index ?? -1}`;
export const backupPath = (it: Item) => `${it.table}/${it.id}/${it.field}${it.index == null ? "" : "-" + it.index}.txt`;

/** WebP redimensionné sans agrandissement ; garde l'original si la conversion n'apporte rien. */
export async function convert(it: Item, sansConversion = false) {
  const src = parseDataUrl(it.value)!;
  const keep = { bytes: src.bytes, mime: src.mime, ext: src.mime.split("/")[1].replace("jpeg", "jpg").replace("svg+xml", "svg"), original: src };
  // Repli : temps processeur limité à 2 s par requête sur Supabase ; l'original est alors envoyé tel quel.
  if (sansConversion || /svg|gif/.test(src.mime)) return keep;
  const img: any = await decode(src.bytes);
  const max = LIMITS[it.kind] ?? 1200;
  if (img.width > max || img.height > max) {
    const s = max / Math.max(img.width, img.height);
    img.resize(Math.max(1, Math.round(img.width * s)), Math.max(1, Math.round(img.height * s)));
  }
  const webp: Uint8Array = await img.encodeWebP({ quality: QUALITY });
  if (webp.length >= src.bytes.length) return keep;
  return { bytes: webp, mime: "image/webp", ext: "webp", original: src };
}

/** Vignette 640 px des photos produit (cartes de la vitrine) ; null si inutile. */
export const VIGNETTE = 640;
export async function vignette(it: Item): Promise<Uint8Array | null> {
  if (it.table !== "products" || it.field !== "photo") return null;
  const src = parseDataUrl(it.value);
  if (!src || /svg|gif/.test(src.mime)) return null;
  const img: any = await decode(src.bytes);
  if (img.width > VIGNETTE || img.height > VIGNETTE) {
    const s = VIGNETTE / Math.max(img.width, img.height);
    img.resize(Math.max(1, Math.round(img.width * s)), Math.max(1, Math.round(img.height * s)));
  }
  return await img.encodeWebP({ quality: QUALITY });
}

export async function objectPath(it: Item, bytes: Uint8Array, ext: string) {
  return `${it.restaurant_id}/${it.kind}-${(await sha256(bytes)).slice(0, 20)}.${ext}`;
}

export function readField(row: any, it: Pick<Item, "field" | "index">) {
  if (it.field === "social.galleryPhotos") return row.social?.galleryPhotos?.[it.index!];
  if (it.field === "gallery_photos") return row.gallery_photos?.[it.index!];
  return row[it.field];
}
export function patchFor(row: any, it: Pick<Item, "field" | "index">, value: string) {
  if (it.field === "social.galleryPhotos") { const s = structuredClone(row.social || {}); s.galleryPhotos[it.index!] = value; return { social: s }; }
  if (it.field === "gallery_photos") { const g = [...row.gallery_photos]; g[it.index!] = value; return { gallery_photos: g }; }
  return { [it.field]: value };
}
export const COLS: Record<string, string> = { restaurants: "id,logo_data_url,cover_data_url,social", products: "id,restaurant_id,photo,gallery_photos" };

async function bodyBytes(x: any): Promise<Uint8Array | null> {
  if (!x) return null;
  if (x instanceof Uint8Array) return x;
  if (typeof x.arrayBuffer === "function") return new Uint8Array(await x.arrayBuffer());
  return null;
}

/** Migre une image. deps = { sb, fetch, dryRun }. Renvoie une ligne de rapport sans données d'image. */
export async function migrateOne(deps: { sb: any; fetch: typeof fetch; dryRun: boolean; sansConversion?: boolean }, it: Item): Promise<Record<string, any>> {
  let conv;
  try { conv = await convert(it, !!deps.sansConversion); } catch (e) { return { cle: itemKey(it), statut: "échec conversion", erreur: String((e as Error)?.message ?? e).slice(0, 200) }; }
  const rep: Record<string, unknown> = { cle: itemKey(it), avant: conv.original.bytes.length, apres: conv.bytes.length };
  if (conv.bytes.length > MAX_UPLOAD) return { ...rep, statut: "ignoré (trop lourd après conversion)" };
  const key = await objectPath(it, conv.bytes, conv.ext);
  rep.objet = key;
  if (deps.dryRun) return { ...rep, statut: "simulé" };
  const pub = deps.sb.storage.from(BUCKET);
  const up = await pub.upload(key, conv.bytes, { contentType: conv.mime, cacheControl: "31536000", upsert: false });
  if (up.error && !/exists|duplicate/i.test(up.error.message || "")) return { ...rep, statut: "échec envoi", erreur: up.error.message };
  const url = pub.getPublicUrl(key).data.publicUrl as string;
  const res = await deps.fetch(url);
  const served = new Uint8Array(await res.arrayBuffer());
  const convSha = await sha256(conv.bytes);
  if (!res.ok || served.length !== conv.bytes.length || (await sha256(served)) !== convSha) return { ...rep, statut: "échec vérification", url, http: res.status };
  // Vignette best effort (la vitrine retombe sur l'image complète si elle manque).
  if (conv.ext === "webp") {
    try {
      const v = await vignette(it);
      if (v) { const vu = await pub.upload(key.replace(/\.webp$/, "-v640.webp"), v, { contentType: "image/webp", cacheControl: "31536000", upsert: false });
        rep.vignette = vu.error && !/exists|duplicate/i.test(vu.error.message || "") ? "échec : " + vu.error.message : v.length; }
    } catch (e) { rep.vignette = "échec : " + String((e as Error)?.message ?? e).slice(0, 120); }
  }
  // original exact (texte de la data URL) dans le compartiment privé, relu et comparé
  const textBytes = enc.encode(it.value);
  const textSha = await sha256(textBytes);
  const path = backupPath(it);
  const priv = deps.sb.storage.from(ORIG_BUCKET);
  const ob = await priv.upload(path, textBytes, { contentType: "text/plain", upsert: true });
  if (ob.error) return { ...rep, statut: "échec sauvegarde original", erreur: ob.error.message };
  const back = await priv.download(path);
  const backBytes = await bodyBytes(back.data);
  if (back.error || !backBytes || (await sha256(backBytes)) !== textSha) return { ...rep, statut: "échec vérification original" };
  const bk = await deps.sb.from("tr_media_migration_backup").upsert({ source_table: it.table, row_id: String(it.id), field: it.field, item_index: it.index ?? -1, original: null, original_path: path, original_sha256: textSha, new_url: url, bytes_before: conv.original.bytes.length, bytes_after: conv.bytes.length }, { onConflict: "source_table,row_id,field,item_index" });
  if (bk.error) return { ...rep, statut: "échec sauvegarde", erreur: bk.error.message };
  const { data: row, error: re } = await deps.sb.from(it.table).select(COLS[it.table]).eq("id", it.id).maybeSingle();
  if (re || !row) return { ...rep, statut: "ligne introuvable" };
  if (readField(row, it) !== it.value) return { ...rep, statut: "ignoré (valeur modifiée entre-temps)", url };
  const { error: ue } = await deps.sb.from(it.table).update(patchFor(row, it, url)).eq("id", it.id);
  return ue ? { ...rep, statut: "échec mise à jour", erreur: ue.message } : { ...rep, statut: "migré", url, sha256_webp: convSha, sha256_original: textSha };
}

export async function rollback(deps: { sb: any }, onlyRestaurant?: string | null): Promise<Record<string, any>[]> {
  const { data: rows, error } = await deps.sb.from("tr_media_migration_backup").select("*").is("restored_at", null);
  if (error) throw new Error(error.message);
  const out: Record<string, any>[] = [];
  for (const b of rows) {
    const it = { table: b.source_table, id: b.row_id, field: b.field, index: b.item_index < 0 ? null : b.item_index };
    const { data: row } = await deps.sb.from(it.table).select(COLS[it.table]).eq("id", it.id).maybeSingle();
    if (!row) { out.push({ cle: itemKey(it), statut: "ligne introuvable" }); continue; }
    if (onlyRestaurant && String(row.restaurant_id ?? row.id) !== onlyRestaurant) continue;
    if (readField(row, it) !== b.new_url) { out.push({ cle: itemKey(it), statut: "non restauré (valeur modifiée depuis la migration)" }); continue; }
    let original = b.original as string | null;
    if (!original && b.original_path) {
      const dl = await deps.sb.storage.from(ORIG_BUCKET).download(b.original_path);
      const buf = await bodyBytes(dl.data);
      if (dl.error || !buf || (await sha256(buf)) !== b.original_sha256) { out.push({ cle: itemKey(it), statut: "non restauré (original illisible ou empreinte différente)" }); continue; }
      original = new TextDecoder().decode(buf);
    }
    const { error: ue } = await deps.sb.from(it.table).update(patchFor(row, it, original!)).eq("id", it.id);
    if (!ue) await deps.sb.from("tr_media_migration_backup").update({ restored_at: new Date().toISOString() }).eq("id", b.id);
    out.push({ cle: itemKey(it), statut: ue ? "échec" : "restauré" });
  }
  return out;
}
