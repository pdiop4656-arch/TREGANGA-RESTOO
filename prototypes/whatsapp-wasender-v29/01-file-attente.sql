-- File d'attente WhatsApp côté serveur — à appliquer APRÈS le déploiement de la v29.
-- Partie A (fonction de lecture) : appliquée le 29/11/2026 (tr_20261129_whatsapp_file_lecture).
-- Partie B (tâche planifiée) : PRÉPARÉE, à appliquer seulement quand la v29 est déployée et le 402 levé.

-- A. Commandes récentes d'un restaurant WhatsApp, ayant au moins un numéro actif, sans aucune trace
--    d'envoi, créées depuis plus de 2 minutes (le navigateur du client a eu le temps de notifier).
create or replace function public.tr_whatsapp_orders_without_delivery(p_since timestamptz, p_limit int default 20)
returns table(order_id uuid, restaurant_id uuid)
language sql stable security definer set search_path = public
as $$
  select o.id, o.restaurant_id
    from public.orders o
    join public.restaurants r on r.id = o.restaurant_id and r.order_notification_channel = 'whatsapp'
   where o.created_at >= p_since
     and o.created_at < now() - interval '2 minutes'
     and exists (select 1 from public.restaurant_order_whatsapp_recipients w
                  where w.restaurant_id = o.restaurant_id and w.is_active)
     and not exists (select 1 from public.order_notification_deliveries d
                      where d.order_id = o.id and d.channel = 'whatsapp')
   order by o.created_at
   limit greatest(1, least(coalesce(p_limit, 20), 100));
$$;
revoke all on function public.tr_whatsapp_orders_without_delivery(timestamptz,int) from public, anon, authenticated;
grant execute on function public.tr_whatsapp_orders_without_delivery(timestamptz,int) to service_role;

-- B. Tâche planifiée conditionnelle : aucun appel tant qu'il n'y a rien à faire (0 invocation).
-- select cron.schedule('tr-whatsapp-file-attente', '*/2 * * * *', $cmd$
--   select net.http_post(
--     url := 'https://nkbvzfdnhsyyjrwwtjfc.supabase.co/functions/v1/send-order-whatsapp-notification',
--     headers := jsonb_build_object(
--       'Content-Type', 'application/json',
--       'x-cron-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'internal_cron_secret' limit 1)),
--     body := '{"action":"process_queue"}'::jsonb,
--     timeout_milliseconds := 20000)
--   where exists (select 1 from public.tr_whatsapp_orders_without_delivery(now() - interval '24 hours', 1))
--      or exists (select 1 from public.order_notification_deliveries
--                  where channel = 'whatsapp' and created_at > now() - interval '24 hours'
--                    and ((status = 'failed' and attempts < 5) or (status = 'processing' and claimed_at < now() - interval '10 minutes')));
-- $cmd$);
--
-- Retour arrière : select cron.unschedule('tr-whatsapp-file-attente');
--                  drop function public.tr_whatsapp_orders_without_delivery(timestamptz,int);
