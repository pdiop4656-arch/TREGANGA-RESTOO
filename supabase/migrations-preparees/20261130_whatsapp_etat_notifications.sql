-- TerangaResto — état des notifications visible dans le gestionnaire (PRÉPARÉ, NON APPLIQUÉ).
-- order_notification_deliveries a la sécurité par ligne activée mais aucune politique : seule la fonction serveur
-- y accède. Cette politique permet à l'équipe d'un restaurant (propriétaire ou employé actif) de LIRE l'état des
-- notifications de SES commandes, rien d'autre (pas d'écriture, pas d'accès anonyme, pas d'accès inter-restaurants).
begin;
create policy order_notification_deliveries_staff_select on public.order_notification_deliveries
  for select to authenticated
  using (exists (select 1 from public.orders o
                 where o.id = order_notification_deliveries.order_id
                   and public.is_restaurant_staff(o.restaurant_id)));
revoke insert, update, delete on table public.order_notification_deliveries from anon, authenticated;
commit;
-- Retour : drop policy order_notification_deliveries_staff_select on public.order_notification_deliveries;
--          grant insert, update, delete on table public.order_notification_deliveries to anon, authenticated;
