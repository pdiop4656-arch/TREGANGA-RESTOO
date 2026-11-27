-- Lecture seule : état de la migration (avant / pendant / après).
select 'restaurants.logo_data_url' champ, count(*) filter (where logo_data_url like 'data:%') base64, count(*) filter (where logo_data_url like 'http%') url from public.restaurants
union all select 'restaurants.cover_data_url', count(*) filter (where cover_data_url like 'data:%'), count(*) filter (where cover_data_url like 'http%') from public.restaurants
union all select 'products.photo', count(*) filter (where photo like 'data:%'), count(*) filter (where photo like 'http%') from public.products;

-- Volume encore stocké en base64 (doit tendre vers 0)
select pg_size_pretty(sum(coalesce(octet_length(logo_data_url),0) + coalesce(octet_length(cover_data_url),0))) from public.restaurants where logo_data_url like 'data:%' or cover_data_url like 'data:%';

-- Sauvegardes et gain
select count(*) images, pg_size_pretty(sum(bytes_before)::bigint) avant, pg_size_pretty(sum(bytes_after)::bigint) apres,
       count(*) filter (where restored_at is not null) restaurees
from public.tr_media_migration_backup;

-- Contrôle : toute URL migrée encore en place a bien sa sauvegarde
select r.id from public.restaurants r
where (r.logo_data_url like '%/restaurant-media/%' and not exists (select 1 from public.tr_media_migration_backup b where b.row_id = r.id::text and b.field = 'logo_data_url'))
   or (r.cover_data_url like '%/restaurant-media/%' and not exists (select 1 from public.tr_media_migration_backup b where b.row_id = r.id::text and b.field = 'cover_data_url'));
