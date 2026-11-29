-- Contrôles de reprise (lecture seule). Une seule requête, un seul résultat JSON.
select json_build_object(
  'heure', now(),
  'taille_base_mo', round(pg_database_size(current_database())/1048576.0),
  'dernieres_reponses_http', (select json_agg(x) from (select id, status_code, left(coalesce(content,''),120) contenu, created from net._http_response order by id desc limit 5) x),
  'images_base64_restantes', (select count(*) from public.tr_media_inventory()),
  'octets_base64_restants', (select sum(octets) from public.tr_media_inventory()),
  'sauvegardes_images', (select count(*) from public.tr_media_migration_backup),
  'objets_storage', (select json_object_agg(bucket_id, json_build_object('n', n, 'mo', mo)) from (select bucket_id, count(*) n, round(sum((metadata->>'size')::bigint)/1048576.0, 1) mo from storage.objects group by 1) s),
  'compartiments', (select json_agg(json_build_object('id', id, 'public', public)) from storage.buckets where id like 'restaurant-media%'),
  'file_whatsapp_planifiee', (select count(*) from cron.job where jobname = 'tr-whatsapp-file-attente'),
  'commandes_24h_sans_envoi', (select count(*) from public.tr_whatsapp_orders_without_delivery(now() - interval '24 hours', 100)),
  'ligne_restaurant_moy_ko', (select round(avg(length(row_to_json(r)::text))/1024.0) from public.restaurants r where is_published),
  'ligne_restaurant_max_ko', (select round(max(length(row_to_json(r)::text))/1024.0) from public.restaurants r)
);
-- Appel d'essai (secret lu par la base, jamais affiché) :
-- select net.http_post(url := 'https://nkbvzfdnhsyyjrwwtjfc.supabase.co/functions/v1/tr-migrer-images',
--   headers := jsonb_build_object('Content-Type','application/json','x-cron-secret',
--     (select decrypted_secret from vault.decrypted_secrets where name='internal_cron_secret' limit 1)),
--   body := '{"mode":"inventaire"}'::jsonb, timeout_milliseconds := 60000);
