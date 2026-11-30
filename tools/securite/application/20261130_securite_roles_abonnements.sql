do $application$
begin
  execute $a0$create or replace function public.tr_restaurant_can(r_id uuid, p_section text)
returns boolean
language sql stable security definer
set search_path = public
as $fn$
  select exists (select 1 from public.restaurants r where r.id = r_id and r.owner_id = auth.uid())
      or exists (select 1 from public.staff s
                 where s.restaurant_id = r_id and s.user_id = auth.uid() and s.status = 'Actif'
                   and (s.role = 'Administrateur'
                        or (p_section is not null and jsonb_typeof(s.permissions) = 'array' and s.permissions ? p_section)));
$fn$$a0$;
  execute $a1$revoke all on function public.tr_restaurant_can(uuid, text) from public, anon$a1$;
  execute $a2$grant execute on function public.tr_restaurant_can(uuid, text) to authenticated$a2$;
  execute $a3$revoke insert on table public.restaurants from anon, authenticated$a3$;
  execute $a4$create or replace function public.tr_guard_restaurant_sensitive()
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
$fn$$a4$;
  execute $a5$drop trigger if exists tr_guard_restaurant_sensitive on public.restaurants$a5$;
  execute $a6$create trigger tr_guard_restaurant_sensitive
  before insert or update on public.restaurants
  for each row execute function public.tr_guard_restaurant_sensitive()$a6$;
  execute $a7$revoke insert, update, delete on table public.payments from anon, authenticated$a7$;
  execute $a8$drop policy if exists staff_owner_manage on public.staff$a8$;
  execute $a9$create or replace function public.tr_guard_staff_roles()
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
$fn$$a9$;
  execute $a10$drop trigger if exists tr_guard_staff_roles on public.staff$a10$;
  execute $a11$create trigger tr_guard_staff_roles
  before insert or update or delete on public.staff
  for each row execute function public.tr_guard_staff_roles()$a11$;
  execute $a12$drop policy if exists order_whatsapp_recipients_staff_insert on public.restaurant_order_whatsapp_recipients$a12$;
  execute $a13$drop policy if exists order_whatsapp_recipients_staff_update on public.restaurant_order_whatsapp_recipients$a13$;
  execute $a14$drop policy if exists order_whatsapp_recipients_staff_delete on public.restaurant_order_whatsapp_recipients$a14$;
  execute $a15$create policy order_whatsapp_recipients_settings_insert on public.restaurant_order_whatsapp_recipients
  for insert with check (public.tr_restaurant_can(restaurant_id, 'settings'))$a15$;
  execute $a16$create policy order_whatsapp_recipients_settings_update on public.restaurant_order_whatsapp_recipients
  for update using (public.tr_restaurant_can(restaurant_id, 'settings'))
  with check (public.tr_restaurant_can(restaurant_id, 'settings'))$a16$;
  execute $a17$create policy order_whatsapp_recipients_settings_delete on public.restaurant_order_whatsapp_recipients
  for delete using (public.tr_restaurant_can(restaurant_id, 'settings'))$a17$;
  raise notice 'APPLIQUE : 18 instructions';
end $application$;
