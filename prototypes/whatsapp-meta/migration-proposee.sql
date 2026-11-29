-- TEST DU 29/11 (transaction annulée) : s'applique sans erreur.
-- PROPOSITION — NON APPLIQUÉE. À valider avant toute exécution.
-- Trace de réception des notifications WhatsApp (webhook Meta). Ajout de colonnes nullables :
-- aucune donnée existante modifiée, aucune politique RLS modifiée.
alter table public.order_notification_deliveries
  add column if not exists delivered_at timestamptz,
  add column if not exists read_at timestamptz;

-- Index de recherche par identifiant de message (mises à jour du webhook)
create index if not exists order_notification_deliveries_provider_message_id_idx
  on public.order_notification_deliveries (provider_message_id);

-- Retour arrière :
-- drop index if exists public.order_notification_deliveries_provider_message_id_idx;
-- alter table public.order_notification_deliveries drop column if exists read_at, drop column if exists delivered_at;
