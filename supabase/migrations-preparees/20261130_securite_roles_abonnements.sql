-- TerangaResto — correctifs de sécurité du 30/11/2026 (PRÉPARÉS, NON APPLIQUÉS).
-- Faille 1 : un compte connecté pouvait insérer directement un restaurant « active / pro / 2099 ».
-- Faille 2 : un employé (rôle Cuisine…) pouvait modifier son propre rôle (politique staff_owner_manage).
-- Faille 3 : tout employé pouvait modifier les moyens de paiement (liens Wave / Orange Money).
-- Principe : les contrôles sont faits dans la base (privilèges, RLS, déclencheurs). Les fonctions serveur
-- (create_my_restaurant, paytech-webhook → tr_finalize_subscription_payment, accept_staff_invite…) s'exécutent
-- avec le rôle propriétaire ou service_role et ne sont pas concernées par les déclencheurs ci-dessous.
-- Aucune donnée n'est modifiée par cette migration.

begin;

-- 0. Droit par section, aligné sur l'application (ROLE_SECTIONS / staff.permissions) :
--    propriétaire, ou employé actif « Administrateur », ou employé actif dont permissions contient la section.
--    p_section NULL = propriétaire ou Administrateur uniquement.
create or replace function public.tr_restaurant_can(r_id uuid, p_section text)
returns boolean
language sql stable security definer
set search_path = public
as $fn$
  select exists (select 1 from public.restaurants r where r.id = r_id and r.owner_id = auth.uid())
      or exists (select 1 from public.staff s
                 where s.restaurant_id = r_id and s.user_id = auth.uid() and s.status = 'Actif'
                   and (s.role = 'Administrateur'
                        or (p_section is not null and jsonb_typeof(s.permissions) = 'array' and s.permissions ? p_section)));
$fn$;
revoke all on function public.tr_restaurant_can(uuid, text) from public, anon;
grant execute on function public.tr_restaurant_can(uuid, text) to authenticated;

-- 1. FAILLE 1 — abonnement décidé uniquement par le serveur.
--    a) Plus d'insertion directe : la création passe par create_my_restaurant (essai de 10 jours imposé).
revoke insert on table public.restaurants from anon, authenticated;
--    b) Défense en profondeur : même si un droit était réaccordé, un appel navigateur ne peut ni créer
--       un restaurant payant ni modifier l'abonnement, le propriétaire ou la période.
create or replace function public.tr_guard_restaurant_sensitive()
returns trigger
language plpgsql
set search_path = public
as $fn$
begin
  -- Seuls les appels directs des navigateurs (rôles anon / authenticated) sont contrôlés.
  if current_user not in ('anon', 'authenticated') then
    return new;
  end if;

  if tg_op = 'INSERT' then
    new.subscription_status := 'trialing';
    new.trial_ends_at := now() + interval '10 days';
    new.current_period_end := null;
    new.last_renewed_at := null;
    return new;
  end if;

  if new.subscription_status is distinct from old.subscription_status
     or new.current_period_end is distinct from old.current_period_end
     or new.trial_ends_at is distinct from old.trial_ends_at
     or new.last_renewed_at is distinct from old.last_renewed_at
     or new.billing_cycle is distinct from old.billing_cycle
     or new.owner_id is distinct from old.owner_id then
    raise exception 'L''abonnement et le propriétaire ne peuvent être modifiés que par le serveur (paiement confirmé).'
      using errcode = '42501';
  end if;

  -- FAILLE 3 — moyens de paiement (Wave, Orange Money, liens) : propriétaire, Administrateur
  -- ou employé ayant la section « payments ». Comparaison des valeurs : un enregistrement général
  -- qui renvoie les mêmes moyens de paiement reste autorisé.
  if new.payment_toggles is distinct from old.payment_toggles
     and not public.tr_restaurant_can(new.id, 'payments') then
    raise exception 'Seuls le propriétaire, un administrateur ou un employé autorisé (Paiements) peuvent modifier les moyens de paiement.'
      using errcode = '42501';
  end if;

  -- Réception des commandes (canal, activation, téléphone du restaurant) : section « settings ».
  if (new.order_notification_channel is distinct from old.order_notification_channel
      or new.notifications_enabled is distinct from old.notifications_enabled
      or new.phone is distinct from old.phone)
     and not public.tr_restaurant_can(new.id, 'settings') then
    raise exception 'Seuls le propriétaire, un administrateur ou un employé autorisé (Paramètres) peuvent modifier la réception des commandes.'
      using errcode = '42501';
  end if;

  -- Forfait (baisse uniquement, voir enforce_plan_downgrade_only) : propriétaire ou Administrateur.
  if new.plan is distinct from old.plan and not public.tr_restaurant_can(new.id, null) then
    raise exception 'Seuls le propriétaire ou un administrateur peuvent changer de forfait.' using errcode = '42501';
  end if;

  return new;
end;
$fn$;

drop trigger if exists tr_guard_restaurant_sensitive on public.restaurants;
create trigger tr_guard_restaurant_sensitive
  before insert or update on public.restaurants
  for each row execute function public.tr_guard_restaurant_sensitive();

--    c) Paiements : écriture réservée au serveur (déjà bloquée par RLS, ici aussi par les privilèges).
revoke insert, update, delete on table public.payments from anon, authenticated;

-- 2. FAILLE 2 — gestion du personnel.
--    La politique « ALL » accordée à tout employé est supprimée. Restent :
--    staff_read (lecture par l'équipe), staff_admin_insert/update/delete (propriétaire ou Administrateur).
drop policy if exists staff_owner_manage on public.staff;

--    Personne, hormis le propriétaire, ne peut modifier son propre rôle, ses permissions ou son statut,
--    ni déplacer une fiche vers un autre restaurant ; seul le propriétaire peut nommer un Administrateur.
create or replace function public.tr_guard_staff_roles()
returns trigger
language plpgsql
set search_path = public
as $fn$
declare
  v_owner boolean;
begin
  if current_user not in ('anon', 'authenticated') then
    return coalesce(new, old);
  end if;
  v_owner := exists (select 1 from public.restaurants r
                     where r.id = coalesce(new.restaurant_id, old.restaurant_id) and r.owner_id = auth.uid());
  if v_owner then
    return coalesce(new, old);
  end if;

  if tg_op = 'UPDATE' then
    if new.restaurant_id is distinct from old.restaurant_id then
      raise exception 'Une fiche du personnel ne peut pas changer de restaurant.' using errcode = '42501';
    end if;
    if old.user_id = auth.uid()
       and (new.role is distinct from old.role or new.permissions is distinct from old.permissions
            or new.status is distinct from old.status) then
      raise exception 'Vous ne pouvez pas modifier vos propres droits.' using errcode = '42501';
    end if;
    if new.role = 'Administrateur' and old.role is distinct from 'Administrateur' then
      raise exception 'Seul le propriétaire peut nommer un administrateur.' using errcode = '42501';
    end if;
  elsif tg_op = 'INSERT' then
    if new.role = 'Administrateur' then
      raise exception 'Seul le propriétaire peut nommer un administrateur.' using errcode = '42501';
    end if;
  end if;
  return coalesce(new, old);
end;
$fn$;

drop trigger if exists tr_guard_staff_roles on public.staff;
create trigger tr_guard_staff_roles
  before insert or update or delete on public.staff
  for each row execute function public.tr_guard_staff_roles();

--    Destinataires WhatsApp des commandes : lecture par l'équipe, modification réservée à « settings ».
drop policy if exists order_whatsapp_recipients_staff_insert on public.restaurant_order_whatsapp_recipients;
drop policy if exists order_whatsapp_recipients_staff_update on public.restaurant_order_whatsapp_recipients;
drop policy if exists order_whatsapp_recipients_staff_delete on public.restaurant_order_whatsapp_recipients;
create policy order_whatsapp_recipients_settings_insert on public.restaurant_order_whatsapp_recipients
  for insert with check (public.tr_restaurant_can(restaurant_id, 'settings'));
create policy order_whatsapp_recipients_settings_update on public.restaurant_order_whatsapp_recipients
  for update using (public.tr_restaurant_can(restaurant_id, 'settings'))
  with check (public.tr_restaurant_can(restaurant_id, 'settings'));
create policy order_whatsapp_recipients_settings_delete on public.restaurant_order_whatsapp_recipients
  for delete using (public.tr_restaurant_can(restaurant_id, 'settings'));

commit;

-- RETOUR ARRIÈRE (rétablit exactement l'état antérieur) :
-- begin;
-- grant insert on table public.restaurants to anon, authenticated;
-- grant insert, update, delete on table public.payments to anon, authenticated;
-- drop trigger if exists tr_guard_restaurant_sensitive on public.restaurants;
-- drop function if exists public.tr_guard_restaurant_sensitive();
-- drop trigger if exists tr_guard_staff_roles on public.staff;
-- drop function if exists public.tr_guard_staff_roles();
-- create policy staff_owner_manage on public.staff for all
--   using (is_restaurant_staff(restaurant_id)) with check (is_restaurant_staff(restaurant_id));
-- drop policy if exists order_whatsapp_recipients_settings_insert on public.restaurant_order_whatsapp_recipients;
-- drop policy if exists order_whatsapp_recipients_settings_update on public.restaurant_order_whatsapp_recipients;
-- drop policy if exists order_whatsapp_recipients_settings_delete on public.restaurant_order_whatsapp_recipients;
-- create policy order_whatsapp_recipients_staff_insert on public.restaurant_order_whatsapp_recipients
--   for insert with check (is_restaurant_staff(restaurant_id));
-- create policy order_whatsapp_recipients_staff_update on public.restaurant_order_whatsapp_recipients
--   for update using (is_restaurant_staff(restaurant_id)) with check (is_restaurant_staff(restaurant_id));
-- create policy order_whatsapp_recipients_staff_delete on public.restaurant_order_whatsapp_recipients
--   for delete using (is_restaurant_staff(restaurant_id));
-- drop function if exists public.tr_restaurant_can(uuid, text);
-- commit;
