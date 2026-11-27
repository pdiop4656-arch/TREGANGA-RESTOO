-- PRÉPARÉ, NON EXÉCUTÉ. Préparation de la migration des images base64 vers Storage.
-- N'écrit dans aucune table métier. À exécuter seulement après la levée de la restriction 402.

-- 1. Bucket public dédié (lecture publique des images, écriture réservée au service_role :
--    aucune politique d'écriture n'est créée pour anon / authenticated).
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('restaurant-media', 'restaurant-media', true, 2097152, array['image/webp','image/jpeg','image/png','image/gif','image/svg+xml'])
on conflict (id) do nothing;

-- 2. Sauvegarde des originaux (accès service_role uniquement)
create table if not exists public.tr_media_migration_backup (
  id bigserial primary key,
  source_table text not null check (source_table in ('restaurants','products')),
  row_id text not null,
  field text not null,
  item_index integer not null default -1,
  original text not null,
  original_sha256 text not null,
  new_url text not null,
  bytes_before integer not null,
  bytes_after integer not null,
  migrated_at timestamptz not null default now(),
  restored_at timestamptz,
  unique (source_table, row_id, field, item_index)
);
alter table public.tr_media_migration_backup enable row level security;
revoke all on public.tr_media_migration_backup from anon, authenticated;

-- Retour arrière de cette préparation (uniquement si aucune image n'a été migrée) :
-- drop table if exists public.tr_media_migration_backup;
-- delete from storage.buckets where id = 'restaurant-media';  -- seulement si le bucket est vide
