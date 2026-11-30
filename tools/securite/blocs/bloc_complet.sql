do $banc$
declare res text := ''; n int; ok boolean; v jsonb; pay record; a record; c record; u_new uuid; u_auth uuid; s_auth uuid; adm record; res_tmp text; id_tmp uuid; ids uuid[]; u_new_ids uuid[]; j jsonb; k int;
begin
  execute $m0$create or replace function public.tr_restaurant_can(r_id uuid, p_section text)
returns boolean
language sql stable security definer
set search_path = public
as $fn$
  select exists (select 1 from public.restaurants r where r.id = r_id and r.owner_id = auth.uid())
      or exists (select 1 from public.staff s
                 where s.restaurant_id = r_id and s.user_id = auth.uid() and s.status = 'Actif'
                   and (s.role = 'Administrateur'
                        or (p_section is not null and jsonb_typeof(s.permissions) = 'array' and s.permissions ? p_section)));
$fn$$m0$;
  execute $m1$revoke all on function public.tr_restaurant_can(uuid, text) from public, anon$m1$;
  execute $m2$grant execute on function public.tr_restaurant_can(uuid, text) to authenticated$m2$;
  execute $m3$revoke insert on table public.restaurants from anon, authenticated$m3$;
  execute $m4$create or replace function public.tr_guard_restaurant_sensitive()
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
$fn$$m4$;
  execute $m5$drop trigger if exists tr_guard_restaurant_sensitive on public.restaurants$m5$;
  execute $m6$create trigger tr_guard_restaurant_sensitive
  before insert or update on public.restaurants
  for each row execute function public.tr_guard_restaurant_sensitive()$m6$;
  execute $m7$revoke insert, update, delete on table public.payments from anon, authenticated$m7$;
  execute $m8$drop policy if exists staff_owner_manage on public.staff$m8$;
  execute $m9$create or replace function public.tr_guard_staff_roles()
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
$fn$$m9$;
  execute $m10$drop trigger if exists tr_guard_staff_roles on public.staff$m10$;
  execute $m11$create trigger tr_guard_staff_roles
  before insert or update or delete on public.staff
  for each row execute function public.tr_guard_staff_roles()$m11$;
  execute $m12$drop policy if exists order_whatsapp_recipients_staff_insert on public.restaurant_order_whatsapp_recipients$m12$;
  execute $m13$drop policy if exists order_whatsapp_recipients_staff_update on public.restaurant_order_whatsapp_recipients$m13$;
  execute $m14$drop policy if exists order_whatsapp_recipients_staff_delete on public.restaurant_order_whatsapp_recipients$m14$;
  execute $m15$create policy order_whatsapp_recipients_settings_insert on public.restaurant_order_whatsapp_recipients
  for insert with check (public.tr_restaurant_can(restaurant_id, 'settings'))$m15$;
  execute $m16$create policy order_whatsapp_recipients_settings_update on public.restaurant_order_whatsapp_recipients
  for update using (public.tr_restaurant_can(restaurant_id, 'settings'))
  with check (public.tr_restaurant_can(restaurant_id, 'settings'))$m16$;
  execute $m17$create policy order_whatsapp_recipients_settings_delete on public.restaurant_order_whatsapp_recipients
  for delete using (public.tr_restaurant_can(restaurant_id, 'settings'))$m17$;
  execute $m18$create or replace function public.tr_enregistrer_identite_restaurant(
  p_restaurant_id uuid, p_slug text, p_hero_title text, p_hero_subtitle text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  r public.restaurants%rowtype;
  v_slug text := lower(btrim(coalesce(p_slug, '')));
  v_title text := nullif(left(btrim(regexp_replace(coalesce(p_hero_title, ''), '[[:cntrl:]]', ' ', 'g')), 120), '');
  v_sub text := nullif(left(btrim(regexp_replace(coalesce(p_hero_subtitle, ''), '[[:cntrl:]]', ' ', 'g')), 240), '');
begin
  if auth.uid() is null then raise exception 'Session requise.' using errcode = '42501'; end if;
  select * into r from public.restaurants where id = p_restaurant_id;
  if not found then raise exception 'Restaurant introuvable.' using errcode = 'P0002'; end if;
  if not public.tr_restaurant_can(p_restaurant_id, 'settings') then
    raise exception 'Vous n''avez pas la permission de modifier ces paramètres.' using errcode = '42501';
  end if;
  if v_slug = '' then v_slug := r.slug; end if;
  if v_slug is distinct from r.slug then
    if v_slug !~ '^[a-z0-9](?:[a-z0-9-]{0,58}[a-z0-9])?$' then
      raise exception 'Adresse invalide : lettres minuscules, chiffres et tirets uniquement.' using errcode = '22023';
    end if;
    if v_slug = any (array['www','admin','api','app','demo','mail','smtp','static','assets','cdn','support',
                           'aide','help','status','blog','terangaresto','dashboard','gestionnaire','vitrine']) then
      raise exception 'Cette adresse est réservée.' using errcode = '22023';
    end if;
    if exists (select 1 from public.restaurants where slug = v_slug and id <> p_restaurant_id) then
      raise exception 'Cette adresse est déjà utilisée par un autre restaurant.' using errcode = '23505';
    end if;
  end if;
  if v_slug is not distinct from r.slug and v_title is not distinct from r.hero_title and v_sub is not distinct from r.hero_subtitle then
    return jsonb_build_object('ok', true, 'modifie', false, 'slug', r.slug);
  end if;
  update public.restaurants set slug = v_slug, hero_title = v_title, hero_subtitle = v_sub where id = p_restaurant_id;
  return jsonb_build_object('ok', true, 'modifie', true, 'slug', v_slug);
end $$$m18$;
  execute $m19$revoke all on function public.tr_enregistrer_identite_restaurant(uuid, text, text, text) from public, anon$m19$;
  execute $m20$grant execute on function public.tr_enregistrer_identite_restaurant(uuid, text, text, text) to authenticated$m20$;
  execute $m21$create table if not exists public.tr_admins_plateforme (
  user_id uuid primary key references auth.users(id) on delete cascade,
  ajoute_le timestamptz not null default now()
)$m21$;
  execute $m22$alter table public.tr_admins_plateforme enable row level security$m22$;
  execute $m23$revoke all on table public.tr_admins_plateforme from anon, authenticated$m23$;
  execute $m24$insert into public.tr_admins_plateforme (user_id)
  select id from auth.users
   where lower(email) in ('pdiop4656@gmail.com', 'jawlinersenegal@gmail.com') and email_confirmed_at is not null
on conflict do nothing$m24$;
  execute $m25$create or replace function public.tr_est_admin_plateforme()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.tr_admins_plateforme a join auth.users u on u.id = a.user_id
                 where a.user_id = auth.uid() and u.email_confirmed_at is not null);
$$$m25$;
  execute $m26$revoke all on function public.tr_est_admin_plateforme() from public, anon$m26$;
  execute $m27$grant execute on function public.tr_est_admin_plateforme() to authenticated$m27$;
  execute $m28$create or replace function public.tr_exiger_admin_plateforme()
returns void language plpgsql stable security definer set search_path = public as $$
begin
  if not public.tr_est_admin_plateforme() then
    raise exception 'Accès réservé à l''administration de la plateforme.' using errcode = '42501';
  end if;
end $$$m28$;
  execute $m29$revoke all on function public.tr_exiger_admin_plateforme() from public, anon, authenticated$m29$;
  execute $m30$create table if not exists public.tr_journal_plateforme (
  id bigint generated always as identity primary key,
  cree_le timestamptz not null default now(),
  admin_id uuid,
  admin_email text,
  categorie text not null,            
  element text not null,
  ancienne_valeur jsonb,
  nouvelle_valeur jsonb,
  resultat text not null default 'succes',
  details jsonb
)$m30$;
  execute $m31$create index if not exists tr_journal_plateforme_date on public.tr_journal_plateforme (cree_le desc)$m31$;
  execute $m32$create index if not exists tr_journal_plateforme_cat on public.tr_journal_plateforme (categorie, cree_le desc)$m32$;
  execute $m33$alter table public.tr_journal_plateforme enable row level security$m33$;
  execute $m34$revoke all on table public.tr_journal_plateforme from anon, authenticated$m34$;
  execute $m35$create or replace function public.tr_journal_inalterable()
returns trigger language plpgsql as $$
begin
  raise exception 'Le journal de la plateforme ne peut être ni modifié ni effacé.' using errcode = '42501';
end $$$m35$;
  execute $m36$drop trigger if exists tr_journal_inalterable on public.tr_journal_plateforme$m36$;
  execute $m37$create trigger tr_journal_inalterable before update or delete on public.tr_journal_plateforme
  for each row execute function public.tr_journal_inalterable()$m37$;
  execute $m38$create or replace function public.tr_journaliser(p_categorie text, p_element text, p_ancien jsonb, p_nouveau jsonb,
                                                 p_resultat text default 'succes', p_details jsonb default null)
returns void language plpgsql security definer set search_path = public as $$
begin
  insert into public.tr_journal_plateforme (admin_id, admin_email, categorie, element, ancienne_valeur, nouvelle_valeur, resultat, details)
  values (auth.uid(), (select lower(email) from auth.users where id = auth.uid()), p_categorie, left(p_element, 200),
          p_ancien, p_nouveau, p_resultat, p_details);
end $$$m38$;
  execute $m39$revoke all on function public.tr_journaliser(text, text, jsonb, jsonb, text, jsonb) from public, anon, authenticated$m39$;
  execute $m40$create table if not exists public.tr_canaux_plateforme (
  canal text primary key check (canal ~ '^[a-z][a-z0-9_]{1,30}$'),
  libelle text not null,
  description text,
  ordre int not null default 100,
  disponible boolean not null default true,              
  actif_par_defaut boolean not null default false,       
  modifiable_par_restaurant boolean not null default true,
  etat_force text not null default 'aucun' check (etat_force in ('aucun', 'active', 'desactive')),
  etat_service text not null default 'normal' check (etat_service in ('normal', 'maintenance', 'panne')),
  fournisseur text,                                       
  fournisseur_pret boolean not null default false,        
  messages jsonb not null default '{}'::jsonb,
  maj_par uuid,
  maj_le timestamptz not null default now()
)$m40$;
  execute $m41$alter table public.tr_canaux_plateforme enable row level security$m41$;
  execute $m42$revoke all on table public.tr_canaux_plateforme from anon, authenticated$m42$;
  execute $m43$insert into public.tr_canaux_plateforme (canal, libelle, description, ordre, disponible, actif_par_defaut, modifiable_par_restaurant,
                                         etat_force, etat_service, fournisseur, fournisseur_pret, messages) values
 ('email', 'E-mail', 'Notification de nouvelle commande envoyée à l''adresse e-mail vérifiée du restaurant.', 10,
  true, true, true, 'aucun', 'normal', 'resend', true,
  jsonb_build_object(
   'desactive_global', 'Le canal e-mail est temporairement indisponible. Vous pourrez l''activer à nouveau lorsque le service sera rétabli. Merci de réessayer plus tard.',
   'maintenance', 'Le canal e-mail est en maintenance. Les notifications reprendront automatiquement à la fin de l''intervention.',
   'panne', 'Notre fournisseur d''e-mails rencontre une panne. Vos commandes restent enregistrées dans votre gestionnaire.',
   'activation_impossible', 'Ce canal ne peut pas être modifié pour le moment.',
   'attente_admin', 'Ce canal attend une intervention de l''équipe TerangaResto. Nous revenons vers vous rapidement.')),
 ('whatsapp', 'WhatsApp', 'Notification automatique de nouvelle commande envoyée sur WhatsApp au restaurant.', 20,
  false, false, false, 'desactive', 'normal', 'aucun', false,
  jsonb_build_object(
   'desactive_global', 'Le canal WhatsApp est temporairement indisponible. Vous pourrez l''activer à nouveau lorsque le service sera rétabli. Merci de réessayer plus tard.',
   'maintenance', 'Le canal WhatsApp est en maintenance. Les notifications reprendront automatiquement à la fin de l''intervention.',
   'panne', 'Notre fournisseur WhatsApp rencontre une panne. Vos commandes restent enregistrées dans votre gestionnaire et vous pouvez utiliser l''e-mail.',
   'activation_impossible', 'Le canal WhatsApp ne peut pas être activé pour le moment. Utilisez l''e-mail pour recevoir vos commandes.',
   'attente_admin', 'L''activation de WhatsApp attend une intervention de l''équipe TerangaResto. Merci de réessayer plus tard.'))
on conflict (canal) do nothing$m43$;
  execute $m44$create or replace function public.tr_canal_effectif(p_canal text)
returns jsonb language sql stable security definer set search_path = public as $$
  select case when c.canal is null then
           jsonb_build_object('canal', p_canal, 'connu', false, 'utilisable', false, 'verrouille', true,
                              'message', 'Canal inconnu.')
         else jsonb_build_object(
           'canal', c.canal, 'connu', true, 'libelle', c.libelle,
           'utilisable', (c.disponible and c.etat_force <> 'desactive' and c.etat_service = 'normal' and c.fournisseur_pret),
           'verrouille', (c.etat_force <> 'aucun' or not c.modifiable_par_restaurant
                          or not (c.disponible and c.etat_force <> 'desactive' and c.etat_service = 'normal' and c.fournisseur_pret)),
           'etat_force', c.etat_force, 'etat_service', c.etat_service, 'actif_par_defaut', c.actif_par_defaut,
           'message', case
             when not c.disponible or c.etat_force = 'desactive' then c.messages->>'desactive_global'
             when c.etat_service = 'maintenance' then c.messages->>'maintenance'
             when c.etat_service = 'panne' then c.messages->>'panne'
             when not c.fournisseur_pret then c.messages->>'attente_admin'
             when c.etat_force = 'active' or not c.modifiable_par_restaurant then c.messages->>'activation_impossible'
             else null end)
         end
  from (select p_canal as k) x left join public.tr_canaux_plateforme c on c.canal = x.k;
$$$m44$;
  execute $m45$revoke all on function public.tr_canal_effectif(text) from public$m45$;
  execute $m46$grant execute on function public.tr_canal_effectif(text) to anon, authenticated$m46$;
  execute $m47$create or replace function public.tr_canal_par_defaut()
returns text language sql stable security definer set search_path = public as $$
  select coalesce(
    (select canal from public.tr_canaux_plateforme c where c.etat_force = 'active'
        and (public.tr_canal_effectif(c.canal)->>'utilisable')::boolean order by ordre limit 1),
    (select canal from public.tr_canaux_plateforme c where c.actif_par_defaut
        and (public.tr_canal_effectif(c.canal)->>'utilisable')::boolean order by ordre limit 1));
$$$m47$;
  execute $m48$revoke all on function public.tr_canal_par_defaut() from public, anon, authenticated$m48$;
  execute $m49$create table if not exists public.tr_fonctionnalites_plateforme (
  cle text primary key check (cle ~ '^[a-z][a-z0-9_]{1,40}$'),
  libelle text not null,
  description text not null,
  consequence text not null,           
  categorie text not null default 'general',
  sensible boolean not null default false,
  ordre int not null default 100,
  autorisee boolean not null default true,              
  active_par_defaut boolean not null default true,      
  modifiable_par_restaurant boolean not null default true,
  forcage_actif_possible boolean not null default false,
  etat_force text not null default 'aucun' check (etat_force in ('aucun', 'active', 'desactive')),
  controle_serveur text not null,      
  message text,
  maj_par uuid,
  maj_le timestamptz not null default now()
)$m49$;
  execute $m50$alter table public.tr_fonctionnalites_plateforme enable row level security$m50$;
  execute $m51$revoke all on table public.tr_fonctionnalites_plateforme from anon, authenticated$m51$;
  execute $m52$insert into public.tr_fonctionnalites_plateforme (cle, libelle, description, consequence, categorie, sensible, ordre,
    active_par_defaut, forcage_actif_possible, controle_serveur, message) values
 ('paiement_wave', 'Paiement Wave', 'Le client peut choisir Wave à la commande (lien Wave du restaurant).',
  'Désactivée : Wave disparaît des vitrines, les restaurants ne peuvent plus l''activer et toute commande payée par Wave est refusée par le serveur.',
  'paiements', true, 10, false, false, 'restaurants.payment_toggles.wave + commandes (orders.pay = wave)',
  'Le paiement Wave est temporairement indisponible sur TerangaResto.'),
 ('paiement_orange_money', 'Paiement Orange Money', 'Le client peut choisir Orange Money à la commande.',
  'Désactivée : Orange Money disparaît des vitrines, ne peut plus être activé et toute commande Orange Money est refusée.',
  'paiements', true, 20, false, false, 'restaurants.payment_toggles.orange_money + commandes (orders.pay = orange_money)',
  'Le paiement Orange Money est temporairement indisponible sur TerangaResto.'),
 ('paiement_card', 'Paiement par carte', 'Le client peut indiquer un paiement par carte bancaire.',
  'Désactivée : la carte disparaît des vitrines et toute commande « carte » est refusée.',
  'paiements', true, 30, false, false, 'restaurants.payment_toggles.card + commandes (orders.pay = card)',
  'Le paiement par carte est temporairement indisponible.'),
 ('paiement_cash', 'Paiement en espèces', 'Le client paie en espèces au restaurant.',
  'Désactivée : les espèces disparaissent des vitrines et toute commande « espèces » est refusée. À n''utiliser qu''en cas de nécessité.',
  'paiements', true, 40, true, true, 'restaurants.payment_toggles.cash + commandes (orders.pay = cash)',
  'Le paiement en espèces est temporairement indisponible.'),
 ('paiement_on_delivery', 'Paiement à la livraison', 'Le client paie au livreur.',
  'Désactivée : l''option disparaît des vitrines et toute commande « paiement à la livraison » est refusée.',
  'paiements', true, 50, true, true, 'restaurants.payment_toggles.on_delivery + commandes (orders.pay = on_delivery)',
  'Le paiement à la livraison est temporairement indisponible.'),
 ('livraison', 'Livraison', 'Le restaurant peut proposer la livraison à domicile.',
  'Désactivée : la livraison est retirée des restaurants et ne peut plus être activée ; à emporter et sur place restent disponibles.',
  'commandes', true, 60, true, false, 'restaurants.delivery.enabled',
  'La livraison est temporairement indisponible sur TerangaResto.'),
 ('avis_clients', 'Avis clients', 'Les clients peuvent laisser un avis après leur commande.',
  'Désactivée : aucun nouvel avis ne peut être déposé (les avis existants restent visibles).',
  'vitrine', false, 70, true, true, 'reviews (insertion refusée)',
  'Les avis sont temporairement indisponibles.'),
 ('domaines_personnalises', 'Domaines personnalisés', 'Les restaurants peuvent commander un nom de domaine.',
  'Désactivée : aucune nouvelle commande de domaine n''est acceptée (les domaines existants ne sont pas touchés).',
  'vitrine', true, 80, true, true, 'domain_orders (insertion refusée)',
  'La commande de domaines personnalisés est temporairement indisponible.')
on conflict (cle) do nothing$m52$;
  execute $m53$create or replace function public.tr_fonction_effective(p_cle text)
returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce((select jsonb_build_object(
      'cle', f.cle, 'libelle', f.libelle,
      'autorisee', (f.autorisee and f.etat_force <> 'desactive'),
      'verrouillee', (f.etat_force <> 'aucun' or not f.modifiable_par_restaurant or not f.autorisee),
      'etat_force', case when not f.autorisee then 'desactive' else f.etat_force end,
      'active_par_defaut', f.active_par_defaut,
      'message', case when not (f.autorisee and f.etat_force <> 'desactive') then f.message end)
    from public.tr_fonctionnalites_plateforme f where f.cle = p_cle),
    jsonb_build_object('cle', p_cle, 'autorisee', true, 'verrouillee', false, 'etat_force', 'aucun'));
$$$m53$;
  execute $m54$revoke all on function public.tr_fonction_effective(text) from public$m54$;
  execute $m55$grant execute on function public.tr_fonction_effective(text) to anon, authenticated$m55$;
  execute $m56$create or replace function public.tr_fonction_valeur_imposee(p_cle text)
returns boolean language sql stable security definer set search_path = public as $$
  select case when not (e->>'autorisee')::boolean then false
              when e->>'etat_force' = 'active' then true
              when (e->>'verrouillee')::boolean then (e->>'active_par_defaut')::boolean
              else null end
  from (select public.tr_fonction_effective(p_cle) e) x;
$$$m56$;
  execute $m57$revoke all on function public.tr_fonction_valeur_imposee(text) from public, anon, authenticated$m57$;
  execute $m58$create or replace function public.tr_appliquer_parametres_restaurant()
returns trigger language plpgsql set search_path = public as $$
declare
  navigateur boolean := current_user in ('anon', 'authenticated');
  e jsonb; cle text; imposee boolean; avant boolean; apres boolean;
  paiements constant text[] := array['wave', 'orange_money', 'card', 'cash', 'on_delivery'];
begin
  -- Canal de notification ---------------------------------------------------------------------
  if tg_op = 'INSERT' then
    new.order_notification_channel := public.tr_canal_par_defaut();
    -- Canal e-mail sans adresse : l'adresse confirmée du propriétaire est utilisée (comme le gestionnaire).
    if new.order_notification_channel = 'email' and coalesce(new.order_notification_email, '') = '' then
      select lower(u.email), true into new.order_notification_email, new.order_notification_email_verified
        from auth.users u where u.id = new.owner_id and u.email_confirmed_at is not null;
      new.order_notification_email_verified := coalesce(new.order_notification_email_verified, false);
    end if;
  elsif new.order_notification_channel is distinct from old.order_notification_channel and navigateur
        and not public.tr_est_admin_plateforme() then
    if new.order_notification_channel is not null then
      e := public.tr_canal_effectif(new.order_notification_channel);
      if not (e->>'utilisable')::boolean or ((e->>'verrouille')::boolean and coalesce(e->>'etat_force','') <> 'active') then
        raise exception '%', coalesce(e->>'message', 'Ce canal ne peut pas être activé.') using errcode = '42501';
      end if;
    end if;
    if old.order_notification_channel is not null then
      e := public.tr_canal_effectif(old.order_notification_channel);
      if e->>'etat_force' = 'active' and (e->>'utilisable')::boolean then
        raise exception '%', coalesce(e->>'message', 'Ce canal est imposé par la plateforme.') using errcode = '42501';
      end if;
    end if;
  end if;

  -- Moyens de paiement ------------------------------------------------------------------------
  if jsonb_typeof(coalesce(new.payment_toggles, '{}'::jsonb)) = 'object' then
    foreach cle in array paiements loop
      imposee := public.tr_fonction_valeur_imposee('paiement_' || cle);
      apres := coalesce((new.payment_toggles->>cle)::boolean, false);
      if tg_op = 'INSERT' then
        if imposee is not null then
          new.payment_toggles := jsonb_set(coalesce(new.payment_toggles, '{}'::jsonb), array[cle], to_jsonb(imposee));
        elsif not (new.payment_toggles ? cle) then
          new.payment_toggles := jsonb_set(coalesce(new.payment_toggles, '{}'::jsonb), array[cle],
            to_jsonb((public.tr_fonction_effective('paiement_' || cle)->>'active_par_defaut')::boolean));
        end if;
      elsif navigateur and imposee is not null then
        avant := coalesce((old.payment_toggles->>cle)::boolean, false);
        if apres is distinct from avant and apres is distinct from imposee then
          raise exception '%', coalesce(public.tr_fonction_effective('paiement_' || cle)->>'message',
            'Ce moyen de paiement est verrouillé par la plateforme.') using errcode = '42501';
        end if;
      end if;
    end loop;
  end if;

  -- Livraison ---------------------------------------------------------------------------------
  imposee := public.tr_fonction_valeur_imposee('livraison');
  if imposee is not null and jsonb_typeof(coalesce(new.delivery, '{}'::jsonb)) = 'object' then
    apres := coalesce((new.delivery->>'enabled')::boolean, false);
    if tg_op = 'INSERT' then
      new.delivery := jsonb_set(coalesce(new.delivery, '{}'::jsonb), '{enabled}', to_jsonb(imposee));
    elsif navigateur and apres is distinct from coalesce((old.delivery->>'enabled')::boolean, false)
          and apres is distinct from imposee then
      raise exception '%', coalesce(public.tr_fonction_effective('livraison')->>'message',
        'La livraison est verrouillée par la plateforme.') using errcode = '42501';
    end if;
  end if;
  return new;
end $$$m58$;
  execute $m59$drop trigger if exists zz_tr_appliquer_parametres_restaurant on public.restaurants$m59$;
  execute $m60$create trigger zz_tr_appliquer_parametres_restaurant
  before insert or update of order_notification_channel, payment_toggles, delivery on public.restaurants
  for each row execute function public.tr_appliquer_parametres_restaurant()$m60$;
  execute $m61$create or replace function public.tr_controle_commande_plateforme()
returns trigger language plpgsql security definer set search_path = public as $$
declare e jsonb;
begin
  if new.pay is not null and exists (select 1 from public.tr_fonctionnalites_plateforme where cle = 'paiement_' || new.pay) then
    e := public.tr_fonction_effective('paiement_' || new.pay);
    if not (e->>'autorisee')::boolean then
      raise exception '%', coalesce(e->>'message', 'Ce moyen de paiement est indisponible.') using errcode = '42501';
    end if;
  end if;
  return new;
end $$$m61$;
  execute $m62$drop trigger if exists zz_tr_controle_commande_plateforme on public.orders$m62$;
  execute $m63$create trigger zz_tr_controle_commande_plateforme before insert on public.orders
  for each row execute function public.tr_controle_commande_plateforme()$m63$;
  execute $m64$create or replace function public.tr_controle_envoi_canal()
returns trigger language plpgsql security definer set search_path = public as $$
declare e jsonb;
begin
  if new.status in ('pending', 'processing') then
    e := public.tr_canal_effectif(new.channel);
    if not (e->>'utilisable')::boolean then
      raise exception 'CANAL_DESACTIVE_PLATEFORME: %', coalesce(e->>'message', new.channel) using errcode = '42501';
    end if;
  end if;
  return new;
end $$$m64$;
  execute $m65$drop trigger if exists zz_tr_controle_envoi_canal on public.order_notification_deliveries$m65$;
  execute $m66$create trigger zz_tr_controle_envoi_canal before insert or update of status on public.order_notification_deliveries
  for each row execute function public.tr_controle_envoi_canal()$m66$;
  execute $m67$create or replace function public.tr_controle_fonction_insertion()
returns trigger language plpgsql security definer set search_path = public as $$
declare e jsonb;
begin
  e := public.tr_fonction_effective(tg_argv[0]);
  if not (e->>'autorisee')::boolean then
    raise exception '%', coalesce(e->>'message', 'Fonctionnalité indisponible.') using errcode = '42501';
  end if;
  return new;
end $$$m67$;
  execute $m68$drop trigger if exists zz_tr_controle_avis on public.reviews$m68$;
  execute $m69$create trigger zz_tr_controle_avis before insert on public.reviews
  for each row execute function public.tr_controle_fonction_insertion('avis_clients')$m69$;
  execute $m70$drop trigger if exists zz_tr_controle_domaines on public.domain_orders$m70$;
  execute $m71$create trigger zz_tr_controle_domaines before insert on public.domain_orders
  for each row execute function public.tr_controle_fonction_insertion('domaines_personnalises')$m71$;
  execute $m72$create or replace function public.tr_parametres_publics()
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'canaux', coalesce((select jsonb_agg(public.tr_canal_effectif(canal) order by ordre) from public.tr_canaux_plateforme), '[]'::jsonb),
    'fonctionnalites', coalesce((select jsonb_agg(public.tr_fonction_effective(cle) order by ordre) from public.tr_fonctionnalites_plateforme), '[]'::jsonb));
$$$m72$;
  execute $m73$revoke all on function public.tr_parametres_publics() from public$m73$;
  execute $m74$grant execute on function public.tr_parametres_publics() to anon, authenticated$m74$;
  execute $m75$create or replace function public.tr_admin_pa_reglages()
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  perform public.tr_exiger_admin_plateforme();
  return jsonb_build_object(
    'canaux', coalesce((select jsonb_agg(to_jsonb(c) || jsonb_build_object('effectif', public.tr_canal_effectif(c.canal),
        'restaurants_utilisant', (select count(*) from public.restaurants r where r.order_notification_channel = c.canal))
        order by c.ordre) from public.tr_canaux_plateforme c), '[]'::jsonb),
    'fonctionnalites', coalesce((select jsonb_agg(to_jsonb(f) || jsonb_build_object('effectif', public.tr_fonction_effective(f.cle)) order by f.ordre)
        from public.tr_fonctionnalites_plateforme f), '[]'::jsonb),
    'restaurants_sans_canal', (select count(*) from public.restaurants where order_notification_channel is null));
end $$$m75$;
  execute $m76$create or replace function public.tr_admin_pa_impact_canal(p_canal text)
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  perform public.tr_exiger_admin_plateforme();
  return jsonb_build_object(
    'restaurants_utilisant', (select count(*) from public.restaurants where order_notification_channel = p_canal),
    'restaurants_total', (select count(*) from public.restaurants),
    'envois_en_attente', (select count(*) from public.order_notification_deliveries where channel = p_canal and status in ('pending','processing')));
end $$$m76$;
  execute $m77$create or replace function public.tr_admin_pa_enregistrer_canal(p_canal text, p_reglages jsonb, p_portee text default 'tous')
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  avant jsonb; apres jsonb; e jsonb; repli text; n_bascules int := 0; n_forces int := 0; n_envois int := 0; n_courriels int := 0;
  m jsonb;
begin
  perform public.tr_exiger_admin_plateforme();
  if p_portee not in ('nouveaux', 'existants', 'tous') then raise exception 'Portée invalide.' using errcode = '22023'; end if;
  select to_jsonb(c) into avant from public.tr_canaux_plateforme c where canal = p_canal for update;
  if avant is null then raise exception 'Canal inconnu.' using errcode = 'P0002'; end if;
  m := coalesce(p_reglages->'messages', avant->'messages');
  if jsonb_typeof(m) <> 'object' then raise exception 'Messages invalides.' using errcode = '22023'; end if;
  m := (select coalesce(jsonb_object_agg(k, left(btrim(v), 600)), '{}'::jsonb) from jsonb_each_text(m) t(k, v)
        where k in ('desactive_global','maintenance','panne','activation_impossible','attente_admin'));
  update public.tr_canaux_plateforme set
    disponible = coalesce((p_reglages->>'disponible')::boolean, disponible),
    actif_par_defaut = coalesce((p_reglages->>'actif_par_defaut')::boolean, actif_par_defaut),
    modifiable_par_restaurant = coalesce((p_reglages->>'modifiable_par_restaurant')::boolean, modifiable_par_restaurant),
    etat_force = coalesce(p_reglages->>'etat_force', etat_force),
    etat_service = coalesce(p_reglages->>'etat_service', etat_service),
    fournisseur = coalesce(nullif(left(btrim(p_reglages->>'fournisseur'), 40), ''), fournisseur),
    fournisseur_pret = coalesce((p_reglages->>'fournisseur_pret')::boolean, fournisseur_pret),
    messages = messages || m,
    maj_par = auth.uid(), maj_le = now()
  where canal = p_canal;
  select to_jsonb(c) into apres from public.tr_canaux_plateforme c where canal = p_canal;
  e := public.tr_canal_effectif(p_canal);

  if p_portee in ('existants', 'tous') then
    if not (e->>'utilisable')::boolean then
      -- Canal inutilisable : les restaurants qui l'utilisaient passent au premier autre canal utilisable.
      select canal into repli from public.tr_canaux_plateforme c where c.canal <> p_canal
        and (public.tr_canal_effectif(c.canal)->>'utilisable')::boolean order by (c.etat_force = 'active') desc, c.actif_par_defaut desc, c.ordre limit 1;
      if repli = 'email' then
        -- Sans adresse de notification, l'adresse confirmée du propriétaire est utilisée.
        update public.restaurants r set order_notification_email = lower(u.email), order_notification_email_verified = true
          from auth.users u where u.id = r.owner_id and r.order_notification_channel = p_canal
           and coalesce(r.order_notification_email, '') = '' and u.email_confirmed_at is not null;
        get diagnostics n_courriels = row_count;
      end if;
      update public.restaurants set order_notification_channel = repli where order_notification_channel = p_canal;
      get diagnostics n_bascules = row_count;
      update public.order_notification_deliveries set status = 'failed', error = 'CANAL_DESACTIVE_PLATEFORME', updated_at = now()
        where channel = p_canal and status in ('pending', 'processing');
      get diagnostics n_envois = row_count;
    elsif e->>'etat_force' = 'active' then
      update public.restaurants set order_notification_channel = p_canal where order_notification_channel is distinct from p_canal;
      get diagnostics n_forces = row_count;
    end if;
  end if;

  perform public.tr_journaliser(case when avant->'messages' is distinct from apres->'messages'
                                       and (avant - 'messages' - 'maj_le' - 'maj_par') = (apres - 'messages' - 'maj_le' - 'maj_par')
                                     then 'message' else 'canal' end,
    'canal:' || p_canal, avant - 'maj_le' - 'maj_par', apres - 'maj_le' - 'maj_par', 'succes',
    jsonb_build_object('portee', p_portee, 'restaurants_bascules', n_bascules, 'canal_de_repli', repli,
                       'restaurants_forces', n_forces, 'envois_annules', n_envois, 'adresses_completees', n_courriels));
  return jsonb_build_object('ok', true, 'canal', apres, 'effectif', e, 'portee', p_portee,
    'restaurants_bascules', n_bascules, 'canal_de_repli', repli, 'restaurants_forces', n_forces,
    'envois_annules', n_envois, 'adresses_completees', n_courriels);
end $$$m77$;
  execute $m78$create or replace function public.tr_admin_pa_ajouter_canal(p_canal text, p_libelle text, p_description text)
returns jsonb language plpgsql security definer set search_path = public as $$
begin
  perform public.tr_exiger_admin_plateforme();
  insert into public.tr_canaux_plateforme (canal, libelle, description, ordre, disponible, actif_par_defaut, modifiable_par_restaurant,
      etat_force, fournisseur, fournisseur_pret, messages)
  values (lower(btrim(p_canal)), left(btrim(p_libelle), 60), left(btrim(p_description), 300), 100, false, false, false,
      'desactive', 'aucun', false,
      jsonb_build_object('desactive_global', 'Ce canal n''est pas encore disponible.', 'maintenance', 'Ce canal est en maintenance.',
        'panne', 'Ce canal rencontre une panne.', 'activation_impossible', 'Ce canal ne peut pas être activé pour le moment.',
        'attente_admin', 'Ce canal attend une intervention de l''équipe TerangaResto.'));
  perform public.tr_journaliser('canal', 'canal:' || lower(btrim(p_canal)), null,
    jsonb_build_object('libelle', p_libelle, 'etat', 'créé désactivé'), 'succes', null);
  return jsonb_build_object('ok', true);
end $$$m78$;
  execute $m79$create or replace function public.tr_admin_pa_impact_fonctionnalite(p_cle text)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare n int;
begin
  perform public.tr_exiger_admin_plateforme();
  if p_cle like 'paiement\_%' then
    select count(*) into n from public.restaurants where coalesce((payment_toggles->>substr(p_cle, 10))::boolean, false);
  elsif p_cle = 'livraison' then
    select count(*) into n from public.restaurants where coalesce((delivery->>'enabled')::boolean, false);
  else n := null; end if;
  return jsonb_build_object('restaurants_utilisant', n, 'restaurants_total', (select count(*) from public.restaurants));
end $$$m79$;
  execute $m80$create or replace function public.tr_admin_pa_enregistrer_fonctionnalite(p_cle text, p_reglages jsonb, p_portee text default 'tous')
returns jsonb language plpgsql security definer set search_path = public as $$
declare avant jsonb; apres jsonb; imposee boolean; n int := 0;
begin
  perform public.tr_exiger_admin_plateforme();
  if p_portee not in ('nouveaux', 'existants', 'tous') then raise exception 'Portée invalide.' using errcode = '22023'; end if;
  select to_jsonb(f) into avant from public.tr_fonctionnalites_plateforme f where cle = p_cle for update;
  if avant is null then raise exception 'Fonctionnalité inconnue.' using errcode = 'P0002'; end if;
  if p_reglages->>'etat_force' = 'active' and not (avant->>'forcage_actif_possible')::boolean then
    raise exception 'Cette fonctionnalité demande une configuration propre à chaque restaurant : elle ne peut pas être imposée « toujours activée ».' using errcode = '22023';
  end if;
  update public.tr_fonctionnalites_plateforme set
    autorisee = coalesce((p_reglages->>'autorisee')::boolean, autorisee),
    active_par_defaut = coalesce((p_reglages->>'active_par_defaut')::boolean, active_par_defaut),
    modifiable_par_restaurant = coalesce((p_reglages->>'modifiable_par_restaurant')::boolean, modifiable_par_restaurant),
    etat_force = coalesce(p_reglages->>'etat_force', etat_force),
    message = coalesce(nullif(left(btrim(p_reglages->>'message'), 600), ''), message),
    maj_par = auth.uid(), maj_le = now()
  where cle = p_cle;
  select to_jsonb(f) into apres from public.tr_fonctionnalites_plateforme f where cle = p_cle;
  imposee := public.tr_fonction_valeur_imposee(p_cle);
  if p_portee in ('existants', 'tous') and imposee is not null then
    if p_cle like 'paiement\_%' then
      update public.restaurants set payment_toggles = jsonb_set(coalesce(payment_toggles, '{}'::jsonb), array[substr(p_cle, 10)], to_jsonb(imposee))
        where coalesce((payment_toggles->>substr(p_cle, 10))::boolean, false) is distinct from imposee;
      get diagnostics n = row_count;
    elsif p_cle = 'livraison' then
      update public.restaurants set delivery = jsonb_set(coalesce(delivery, '{}'::jsonb), '{enabled}', to_jsonb(imposee))
        where jsonb_typeof(coalesce(delivery, '{}'::jsonb)) = 'object'
          and coalesce((delivery->>'enabled')::boolean, false) is distinct from imposee;
      get diagnostics n = row_count;
    end if;
  end if;
  perform public.tr_journaliser('fonctionnalite', 'fonctionnalite:' || p_cle, avant - 'maj_le' - 'maj_par', apres - 'maj_le' - 'maj_par',
    'succes', jsonb_build_object('portee', p_portee, 'restaurants_mis_en_conformite', n));
  return jsonb_build_object('ok', true, 'fonctionnalite', apres, 'effectif', public.tr_fonction_effective(p_cle),
                            'restaurants_mis_en_conformite', n);
end $$$m80$;
  execute $m81$create or replace function public.tr_admin_pa_journal(p_page int default 1, p_categorie text default null, p_recherche text default null)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare taille int := 25; total int;
begin
  perform public.tr_exiger_admin_plateforme();
  select count(*) into total from public.tr_journal_plateforme j
   where (p_categorie is null or j.categorie = p_categorie)
     and (coalesce(p_recherche, '') = '' or j.element ilike '%' || p_recherche || '%' or j.admin_email ilike '%' || p_recherche || '%');
  return jsonb_build_object('total', total, 'page', greatest(p_page, 1), 'taille', taille,
    'lignes', coalesce((select jsonb_agg(to_jsonb(j) order by j.cree_le desc) from (
        select * from public.tr_journal_plateforme j
         where (p_categorie is null or j.categorie = p_categorie)
           and (coalesce(p_recherche, '') = '' or j.element ilike '%' || p_recherche || '%' or j.admin_email ilike '%' || p_recherche || '%')
         order by cree_le desc limit taille offset (greatest(p_page, 1) - 1) * taille) j), '[]'::jsonb));
end $$$m81$;
  execute $m82$do $grants$
declare f text;
begin
  foreach f in array array['tr_admin_pa_reglages()', 'tr_admin_pa_impact_canal(text)', 'tr_admin_pa_enregistrer_canal(text, jsonb, text)',
                           'tr_admin_pa_ajouter_canal(text, text, text)', 'tr_admin_pa_impact_fonctionnalite(text)',
                           'tr_admin_pa_enregistrer_fonctionnalite(text, jsonb, text)', 'tr_admin_pa_journal(int, text, text)'] loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $grants$$m82$;
  execute $m83$create or replace function public.trg_default_order_notification_channel()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  return new;
end $$$m83$;
  execute $m84$create table if not exists public.tr_types_email (
  type text primary key,
  libelle text not null,
  description text not null,
  declencheur text not null,          
  branche boolean not null default false, 
  fournisseur text not null default 'resend',
  variables jsonb not null,           
  ordre int not null default 100
)$m84$;
  execute $m85$alter table public.tr_types_email enable row level security$m85$;
  execute $m86$revoke all on table public.tr_types_email from anon, authenticated$m86$;
  execute $m87$create table if not exists public.tr_modeles_email (
  id uuid primary key default gen_random_uuid(),
  type text not null references public.tr_types_email(type),
  nom text not null,
  sujet text not null,
  html text not null,
  statut text not null default 'brouillon' check (statut in ('brouillon', 'actif', 'archive')),
  version int not null default 1,
  cree_par uuid, cree_le timestamptz not null default now(),
  maj_par uuid, maj_le timestamptz not null default now(),
  active_le timestamptz
)$m87$;
  execute $m88$create unique index if not exists tr_modeles_email_un_actif on public.tr_modeles_email (type) where statut = 'actif'$m88$;
  execute $m89$alter table public.tr_modeles_email enable row level security$m89$;
  execute $m90$revoke all on table public.tr_modeles_email from anon, authenticated$m90$;
  execute $m91$create table if not exists public.tr_modeles_email_versions (
  id bigint generated always as identity primary key,
  modele_id uuid not null references public.tr_modeles_email(id) on delete cascade,
  version int not null,
  sujet text not null,
  html text not null,
  action text not null,               
  par uuid, le timestamptz not null default now(),
  unique (modele_id, version, action)
)$m91$;
  execute $m92$alter table public.tr_modeles_email_versions enable row level security$m92$;
  execute $m93$revoke all on table public.tr_modeles_email_versions from anon, authenticated$m93$;
  execute $m94$create or replace function public.tr__vars(extra jsonb) returns jsonb language sql immutable as $$
  select jsonb_build_array(
    jsonb_build_object('cle', 'nom_restaurant', 'libelle', 'Nom du restaurant', 'exemple', 'Chez Fatou'),
    jsonb_build_object('cle', 'nom_proprietaire', 'libelle', 'Nom du propriétaire', 'exemple', 'Fatou Ndiaye'),
    jsonb_build_object('cle', 'email', 'libelle', 'Adresse e-mail', 'exemple', 'contact@exemple.sn'),
    jsonb_build_object('cle', 'lien_espace', 'libelle', 'Lien vers l''espace', 'exemple', 'https://www.terangaresto.com/'))
    || extra;
$$$m94$;
  execute $m95$insert into public.tr_types_email (type, libelle, description, declencheur, branche, variables, ordre) values
 ('abonnement_j5', 'Rappel d''abonnement J-5', 'Cinq jours avant la fin de l''essai ou de la période payée.',
  'clever-subscription-reminders (toutes les heures, inchangé)', false,
  public.tr__vars(jsonb_build_array(
    jsonb_build_object('cle','nom_forfait','libelle','Nom du forfait','exemple','Premium'),
    jsonb_build_object('cle','date_expiration','libelle','Date d''expiration','exemple','05/12/2026'),
    jsonb_build_object('cle','jours_restants','libelle','Jours restants','exemple','5'),
    jsonb_build_object('cle','montant','libelle','Montant','exemple','7 000 FCFA'),
    jsonb_build_object('cle','lien_renouvellement','libelle','Lien de renouvellement','exemple','https://www.terangaresto.com/?page=abonnement'))), 10),
 ('abonnement_j3', 'Rappel d''abonnement J-3', 'Trois jours avant la fin de la période.', 'clever-subscription-reminders', false,
  public.tr__vars(jsonb_build_array(
    jsonb_build_object('cle','nom_forfait','libelle','Nom du forfait','exemple','Premium'),
    jsonb_build_object('cle','date_expiration','libelle','Date d''expiration','exemple','03/12/2026'),
    jsonb_build_object('cle','jours_restants','libelle','Jours restants','exemple','3'),
    jsonb_build_object('cle','montant','libelle','Montant','exemple','7 000 FCFA'),
    jsonb_build_object('cle','lien_renouvellement','libelle','Lien de renouvellement','exemple','https://www.terangaresto.com/?page=abonnement'))), 20),
 ('abonnement_j1', 'Rappel d''abonnement J-1', 'Dernier jour avant la fin de la période.', 'clever-subscription-reminders', false,
  public.tr__vars(jsonb_build_array(
    jsonb_build_object('cle','nom_forfait','libelle','Nom du forfait','exemple','Premium'),
    jsonb_build_object('cle','date_expiration','libelle','Date d''expiration','exemple','01/12/2026'),
    jsonb_build_object('cle','jours_restants','libelle','Jours restants','exemple','1'),
    jsonb_build_object('cle','montant','libelle','Montant','exemple','7 000 FCFA'),
    jsonb_build_object('cle','lien_renouvellement','libelle','Lien de renouvellement','exemple','https://www.terangaresto.com/?page=abonnement'))), 30),
 ('abonnement_expire', 'Abonnement expiré (J+10, J+20, J+30)', 'Relances après expiration ; le compte reste conservé.',
  'clever-subscription-reminders', false,
  public.tr__vars(jsonb_build_array(
    jsonb_build_object('cle','nom_forfait','libelle','Nom du forfait','exemple','Starter'),
    jsonb_build_object('cle','date_expiration','libelle','Date d''expiration','exemple','20/11/2026'),
    jsonb_build_object('cle','jours_depuis_expiration','libelle','Jours depuis l''expiration','exemple','10'),
    jsonb_build_object('cle','lien_renouvellement','libelle','Lien de renouvellement','exemple','https://www.terangaresto.com/?page=abonnement'))), 40),
 ('bienvenue', 'Bienvenue après inscription', 'Envoyé à la création d''un espace restaurant.',
  'Aucun envoi automatique existant aujourd''hui : modèle prêt, à brancher sur la création de restaurant.', false,
  public.tr__vars('[]'::jsonb), 50),
 ('essai_active', 'Activation de l''essai gratuit', 'Confirme le début de l''essai de 10 jours.',
  'Aucun envoi automatique existant aujourd''hui : modèle prêt.', false,
  public.tr__vars(jsonb_build_array(jsonb_build_object('cle','date_expiration','libelle','Fin de l''essai','exemple','10/12/2026'))), 60),
 ('paiement_confirme', 'Confirmation de paiement', 'Après confirmation PayTech d''un abonnement.',
  'Aucun envoi automatique existant aujourd''hui : modèle prêt, à brancher sur paytech-webhook.', false,
  public.tr__vars(jsonb_build_array(
    jsonb_build_object('cle','nom_forfait','libelle','Nom du forfait','exemple','Premium'),
    jsonb_build_object('cle','montant','libelle','Montant','exemple','7 000 FCFA'),
    jsonb_build_object('cle','date_renouvellement','libelle','Prochaine échéance','exemple','30/12/2026'))), 70),
 ('paiement_echec', 'Échec de paiement', 'Après un paiement refusé ou annulé.',
  'Aucun envoi automatique existant aujourd''hui : modèle prêt.', false,
  public.tr__vars(jsonb_build_array(
    jsonb_build_object('cle','montant','libelle','Montant','exemple','7 000 FCFA'),
    jsonb_build_object('cle','lien_renouvellement','libelle','Lien pour réessayer','exemple','https://www.terangaresto.com/?page=abonnement'))), 80),
 ('domaine_rappel', 'Rappel de domaine', 'Rappel avant l''échéance d''un domaine personnalisé.',
  'Domaines (automatiser-domaines-cron) : à brancher.', false,
  public.tr__vars(jsonb_build_array(
    jsonb_build_object('cle','nom_domaine','libelle','Nom de domaine','exemple','chezfatou.sn'),
    jsonb_build_object('cle','date_expiration','libelle','Date d''échéance','exemple','15/01/2027'),
    jsonb_build_object('cle','montant','libelle','Montant','exemple','15 000 FCFA'),
    jsonb_build_object('cle','lien_renouvellement','libelle','Lien de renouvellement','exemple','https://www.terangaresto.com/?page=domaine'))), 90),
 ('domaine_bientot_expire', 'Domaine bientôt expiré', 'Quelques jours avant l''expiration du domaine.', 'Domaines : à brancher.', false,
  public.tr__vars(jsonb_build_array(
    jsonb_build_object('cle','nom_domaine','libelle','Nom de domaine','exemple','chezfatou.sn'),
    jsonb_build_object('cle','date_expiration','libelle','Date d''échéance','exemple','15/01/2027'),
    jsonb_build_object('cle','lien_renouvellement','libelle','Lien de renouvellement','exemple','https://www.terangaresto.com/?page=domaine'))), 100),
 ('domaine_expire', 'Domaine expiré', 'Après l''expiration du domaine.', 'Domaines : à brancher.', false,
  public.tr__vars(jsonb_build_array(
    jsonb_build_object('cle','nom_domaine','libelle','Nom de domaine','exemple','chezfatou.sn'),
    jsonb_build_object('cle','date_expiration','libelle','Date d''expiration','exemple','15/01/2027'),
    jsonb_build_object('cle','lien_renouvellement','libelle','Lien de renouvellement','exemple','https://www.terangaresto.com/?page=domaine'))), 110),
 ('domaine_renouvele', 'Renouvellement de domaine', 'Après un renouvellement confirmé.', 'Domaines : à brancher.', false,
  public.tr__vars(jsonb_build_array(
    jsonb_build_object('cle','nom_domaine','libelle','Nom de domaine','exemple','chezfatou.sn'),
    jsonb_build_object('cle','date_renouvellement','libelle','Nouvelle échéance','exemple','15/01/2028'),
    jsonb_build_object('cle','montant','libelle','Montant','exemple','15 000 FCFA'))), 120)
on conflict (type) do nothing$m95$;
  execute $m96$create or replace function public.tr__variables_utilisees(p_texte text) returns text[] language sql immutable as $$
  select coalesce(array_agg(distinct m[1]), '{}') from regexp_matches(coalesce(p_texte, ''), '\{\{\s*([a-z_]+)\s*\}\}', 'g') m;
$$$m96$;
  execute $m97$create or replace function public.tr__valider_modele(p_type text, p_sujet text, p_html text) returns void
language plpgsql stable security definer set search_path = public as $$
declare autorisees text[]; inconnues text[];
begin
  select array_agg(v->>'cle') into autorisees from public.tr_types_email t, jsonb_array_elements(t.variables) v where t.type = p_type;
  if autorisees is null then raise exception 'Type d''e-mail inconnu.' using errcode = '22023'; end if;
  select array_agg(x) into inconnues from unnest(public.tr__variables_utilisees(p_sujet || ' ' || p_html)) x where not (x = any (autorisees));
  if inconnues is not null then
    raise exception 'Variables inconnues pour ce type d''e-mail : %', array_to_string(inconnues, ', ') using errcode = '22023';
  end if;
  if length(btrim(coalesce(p_sujet, ''))) < 3 or length(p_sujet) > 200 then raise exception 'Objet invalide (3 à 200 caractères).' using errcode = '22023'; end if;
  if length(coalesce(p_html, '')) < 20 or length(p_html) > 200000 then raise exception 'Contenu invalide.' using errcode = '22023'; end if;
  if p_html ~* '<\s*script|javascript:|\son[a-z]+\s*=' then
    raise exception 'Le contenu ne doit contenir ni script ni attribut d''événement.' using errcode = '22023';
  end if;
end $$$m97$;
  execute $m98$create or replace function public.tr__echapper_html(p text) returns text language sql immutable as $$
  select replace(replace(replace(replace(replace(coalesce(p, ''), '&', '&amp;'), '<', '&lt;'), '>', '&gt;'), '"', '&quot;'), '''', '&#039;');
$$$m98$;
  execute $m99$create or replace function public.tr_rendre_modele(p_type text, p_variables jsonb, p_modele_id uuid default null)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare m public.tr_modeles_email%rowtype; s text; h text; k text; v text;
begin
  if p_modele_id is not null then
    perform public.tr_exiger_admin_plateforme();
    select * into m from public.tr_modeles_email where id = p_modele_id;
  else
    -- Fonction SECURITY DEFINER : current_user est toujours le propriétaire ; on lit donc le rôle de la requête.
    if coalesce(nullif(current_setting('request.jwt.claims', true), '')::jsonb->>'role', '') not in ('service_role', '')
       and not public.tr_est_admin_plateforme() then
      raise exception 'Accès réservé au serveur.' using errcode = '42501';
    end if;
    select * into m from public.tr_modeles_email where type = p_type and statut = 'actif';
  end if;
  if m.id is null then return jsonb_build_object('modele_actif', false); end if;
  s := m.sujet; h := m.html;
  for k, v in select key, value from jsonb_each_text(coalesce(p_variables, '{}'::jsonb)) where key ~ '^[a-z_]{1,40}$' loop
    s := regexp_replace(s, '\{\{\s*' || k || '\s*\}\}', replace(coalesce(v, ''), '\', '\\'), 'g');
    h := regexp_replace(h, '\{\{\s*' || k || '\s*\}\}', replace(public.tr__echapper_html(v), '\', '\\'), 'g');
  end loop;
  -- Variable sans valeur : retirée plutôt qu'affichée « {{…}} »
  s := regexp_replace(s, '\{\{\s*[a-z_]+\s*\}\}', '', 'g');
  h := regexp_replace(h, '\{\{\s*[a-z_]+\s*\}\}', '', 'g');
  return jsonb_build_object('modele_actif', true, 'modele_id', m.id, 'version', m.version, 'nom', m.nom, 'sujet', s, 'html', h);
end $$$m99$;
  execute $m100$revoke all on function public.tr_rendre_modele(text, jsonb, uuid) from public, anon$m100$;
  execute $m101$grant execute on function public.tr_rendre_modele(text, jsonb, uuid) to authenticated, service_role$m101$;
  execute $m102$create or replace function public.tr_admin_modeles_liste()
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  perform public.tr_exiger_admin_plateforme();
  return jsonb_build_object(
    'types', coalesce((select jsonb_agg(to_jsonb(t) order by t.ordre) from public.tr_types_email t), '[]'::jsonb),
    'modeles', coalesce((select jsonb_agg(to_jsonb(m) - 'html' order by m.type, m.statut, m.maj_le desc) from public.tr_modeles_email m), '[]'::jsonb));
end $$$m102$;
  execute $m103$create or replace function public.tr_admin_modele_lire(p_id uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  perform public.tr_exiger_admin_plateforme();
  return jsonb_build_object('modele', (select to_jsonb(m) from public.tr_modeles_email m where id = p_id),
    'versions', coalesce((select jsonb_agg(jsonb_build_object('id', v.id, 'version', v.version, 'action', v.action, 'le', v.le, 'sujet', v.sujet) order by v.id desc)
                          from public.tr_modeles_email_versions v where v.modele_id = p_id), '[]'::jsonb));
end $$$m103$;
  execute $m104$create or replace function public.tr_admin_modele_enregistrer(p_id uuid, p_type text, p_nom text, p_sujet text, p_html text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare m public.tr_modeles_email%rowtype; avant jsonb;
begin
  perform public.tr_exiger_admin_plateforme();
  if p_id is null then
    perform public.tr__valider_modele(p_type, p_sujet, p_html);
    insert into public.tr_modeles_email (type, nom, sujet, html, cree_par, maj_par)
      values (p_type, left(btrim(p_nom), 120), btrim(p_sujet), p_html, auth.uid(), auth.uid()) returning * into m;
    insert into public.tr_modeles_email_versions (modele_id, version, sujet, html, action, par) values (m.id, 1, m.sujet, m.html, 'creation', auth.uid());
    perform public.tr_journaliser('modele_email', 'modele:' || m.type || ':' || m.nom, null, jsonb_build_object('id', m.id, 'statut', m.statut));
  else
    select * into m from public.tr_modeles_email where id = p_id for update;
    if m.id is null then raise exception 'Modèle introuvable.' using errcode = 'P0002'; end if;
    if m.statut = 'archive' then raise exception 'Un modèle archivé doit être dupliqué avant modification.' using errcode = '22023'; end if;
    perform public.tr__valider_modele(m.type, p_sujet, p_html);
    avant := jsonb_build_object('version', m.version, 'sujet', m.sujet, 'nom', m.nom);
    update public.tr_modeles_email set nom = left(btrim(p_nom), 120), sujet = btrim(p_sujet), html = p_html,
      version = version + 1, maj_par = auth.uid(), maj_le = now() where id = p_id returning * into m;
    insert into public.tr_modeles_email_versions (modele_id, version, sujet, html, action, par) values (m.id, m.version, m.sujet, m.html, 'modification', auth.uid());
    perform public.tr_journaliser('modele_email', 'modele:' || m.type || ':' || m.nom, avant,
      jsonb_build_object('version', m.version, 'sujet', m.sujet, 'nom', m.nom, 'statut', m.statut));
  end if;
  return jsonb_build_object('ok', true, 'modele', to_jsonb(m) - 'html');
end $$$m104$;
  execute $m105$create or replace function public.tr_admin_modele_dupliquer(p_id uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare src public.tr_modeles_email%rowtype;
begin
  perform public.tr_exiger_admin_plateforme();
  select * into src from public.tr_modeles_email where id = p_id;
  if src.id is null then raise exception 'Modèle introuvable.' using errcode = 'P0002'; end if;
  return public.tr_admin_modele_enregistrer(null, src.type, left(src.nom || ' (copie)', 120), src.sujet, src.html);
end $$$m105$;
  execute $m106$create or replace function public.tr_admin_modele_activer(p_id uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare m public.tr_modeles_email%rowtype; ancien uuid;
begin
  perform public.tr_exiger_admin_plateforme();
  select * into m from public.tr_modeles_email where id = p_id for update;
  if m.id is null then raise exception 'Modèle introuvable.' using errcode = 'P0002'; end if;
  if m.statut = 'archive' then raise exception 'Un modèle archivé ne peut pas être activé ; dupliquez-le.' using errcode = '22023'; end if;
  select id into ancien from public.tr_modeles_email where type = m.type and statut = 'actif' and id <> p_id for update;
  update public.tr_modeles_email set statut = 'brouillon' where id = ancien;
  update public.tr_modeles_email set statut = 'actif', active_le = now(), maj_par = auth.uid(), maj_le = now() where id = p_id;
  insert into public.tr_modeles_email_versions (modele_id, version, sujet, html, action, par)
    values (m.id, m.version, m.sujet, m.html, 'activation', auth.uid()) on conflict do nothing;
  perform public.tr_journaliser('modele_email', 'modele actif:' || m.type, jsonb_build_object('modele_actif', ancien),
    jsonb_build_object('modele_actif', m.id, 'nom', m.nom, 'version', m.version));
  return jsonb_build_object('ok', true, 'type', m.type, 'actif', m.id, 'ancien_actif', ancien);
end $$$m106$;
  execute $m107$create or replace function public.tr_admin_modele_desactiver_type(p_type text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare ancien uuid;
begin
  perform public.tr_exiger_admin_plateforme();
  update public.tr_modeles_email set statut = 'brouillon', maj_par = auth.uid(), maj_le = now()
    where type = p_type and statut = 'actif' returning id into ancien;
  perform public.tr_journaliser('modele_email', 'modele actif:' || p_type, jsonb_build_object('modele_actif', ancien),
    jsonb_build_object('modele_actif', null, 'note', 'contenu intégré de la fonction d''envoi'));
  return jsonb_build_object('ok', true, 'ancien_actif', ancien);
end $$$m107$;
  execute $m108$create or replace function public.tr_admin_modele_archiver(p_id uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare m public.tr_modeles_email%rowtype;
begin
  perform public.tr_exiger_admin_plateforme();
  select * into m from public.tr_modeles_email where id = p_id for update;
  if m.statut = 'actif' then raise exception 'Activez d''abord un autre modèle avant d''archiver le modèle actif.' using errcode = '22023'; end if;
  update public.tr_modeles_email set statut = 'archive', maj_par = auth.uid(), maj_le = now() where id = p_id;
  insert into public.tr_modeles_email_versions (modele_id, version, sujet, html, action, par) values (m.id, m.version, m.sujet, m.html, 'archivage', auth.uid()) on conflict do nothing;
  perform public.tr_journaliser('modele_email', 'modele:' || m.type || ':' || m.nom, jsonb_build_object('statut', m.statut), jsonb_build_object('statut', 'archive'));
  return jsonb_build_object('ok', true);
end $$$m108$;
  execute $m109$create or replace function public.tr_admin_modele_restaurer_version(p_version_id bigint)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v public.tr_modeles_email_versions%rowtype; m public.tr_modeles_email%rowtype;
begin
  perform public.tr_exiger_admin_plateforme();
  select * into v from public.tr_modeles_email_versions where id = p_version_id;
  if v.id is null then raise exception 'Version introuvable.' using errcode = 'P0002'; end if;
  select * into m from public.tr_modeles_email where id = v.modele_id;
  return public.tr_admin_modele_enregistrer(m.id, m.type, m.nom, v.sujet, v.html) || jsonb_build_object('restaure_depuis_version', v.version);
end $$$m109$;
  execute $m110$create or replace function public.tr_admin_modele_apercu(p_id uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare m public.tr_modeles_email%rowtype; exemples jsonb;
begin
  perform public.tr_exiger_admin_plateforme();
  select * into m from public.tr_modeles_email where id = p_id;
  select jsonb_object_agg(v->>'cle', v->>'exemple') into exemples from public.tr_types_email t, jsonb_array_elements(t.variables) v where t.type = m.type;
  return public.tr_rendre_modele(m.type, exemples, p_id) || jsonb_build_object('donnees_demo', exemples);
end $$$m110$;
  execute $m111$do $grants$
declare f text;
begin
  foreach f in array array['tr_admin_modeles_liste()', 'tr_admin_modele_lire(uuid)', 'tr_admin_modele_enregistrer(uuid, text, text, text, text)',
     'tr_admin_modele_dupliquer(uuid)', 'tr_admin_modele_activer(uuid)', 'tr_admin_modele_desactiver_type(text)', 'tr_admin_modele_archiver(uuid)',
     'tr_admin_modele_restaurer_version(bigint)', 'tr_admin_modele_apercu(uuid)'] loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $grants$$m111$;
  execute $m112$revoke all on function public.tr__valider_modele(text, text, text) from public, anon, authenticated$m112$;
  execute $m113$create table if not exists public.tr_operations_suppression (
  id uuid primary key default gen_random_uuid(),
  cree_le timestamptz not null default now(),
  admin_id uuid, admin_email text,
  nb_demandes int not null, nb_supprimes int not null default 0, nb_echecs int not null default 0,
  fichiers_en_file int not null default 0,
  statut text not null default 'en_cours',
  resultat jsonb                        
)$m113$;
  execute $m114$alter table public.tr_operations_suppression enable row level security$m114$;
  execute $m115$revoke all on table public.tr_operations_suppression from anon, authenticated$m115$;
  execute $m116$create table if not exists public.tr_archives_comptables (
  id bigint generated always as identity primary key,
  archive_le timestamptz not null default now(),
  operation_id uuid references public.tr_operations_suppression(id),
  nature text not null,                 
  date_operation timestamptz,
  montant numeric, devise text not null default 'XOF',
  formule text, reference text, statut text,
  restaurant_empreinte text not null    
)$m116$;
  execute $m117$alter table public.tr_archives_comptables enable row level security$m117$;
  execute $m118$revoke all on table public.tr_archives_comptables from anon, authenticated$m118$;
  execute $m119$create table if not exists public.tr_fichiers_a_supprimer (
  id bigint generated always as identity primary key,
  operation_id uuid references public.tr_operations_suppression(id),
  compartiment text not null, chemin text not null,
  cree_le timestamptz not null default now(),
  tentatives int not null default 0, statut text not null default 'en_attente', erreur text,
  unique (compartiment, chemin)
)$m119$;
  execute $m120$alter table public.tr_fichiers_a_supprimer enable row level security$m120$;
  execute $m121$revoke all on table public.tr_fichiers_a_supprimer from anon, authenticated$m121$;
  execute $m122$create table if not exists public.tr_jetons_suppression (
  id uuid primary key default gen_random_uuid(),
  admin_id uuid not null, ids uuid[] not null, phrase text not null,
  expire_le timestamptz not null, utilise_le timestamptz
)$m122$;
  execute $m123$alter table public.tr_jetons_suppression enable row level security$m123$;
  execute $m124$revoke all on table public.tr_jetons_suppression from anon, authenticated$m124$;
  execute $m125$create or replace function public.tr_admin_restaurants_gestion(p_page int default 1, p_recherche text default null,
    p_statut text default null, p_formule text default null, p_tri text default 'creation_desc')
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare taille int := 25; q text := nullif(btrim(coalesce(p_recherche, '')), '');
begin
  perform public.tr_exiger_admin_plateforme();
  return jsonb_build_object(
    'compteurs', jsonb_build_object(
      'total', (select count(*) from public.restaurants),
      'actifs', (select count(*) from public.restaurants where subscription_status = 'active' and coalesce(current_period_end, now()) > now()),
      'essais', (select count(*) from public.restaurants where subscription_status = 'trialing' and coalesce(trial_ends_at, now()) > now()),
      'expires', (select count(*) from public.restaurants where subscription_status in ('expired', 'cancelled')
                    or (subscription_status = 'trialing' and trial_ends_at <= now())
                    or (subscription_status = 'active' and current_period_end <= now())),
      'supprimes', (select coalesce(sum(nb_supprimes), 0) from public.tr_operations_suppression)),
    'historique', coalesce((select jsonb_agg(jsonb_build_object('le', o.cree_le, 'admin', o.admin_email, 'demandes', o.nb_demandes,
        'supprimes', o.nb_supprimes, 'echecs', o.nb_echecs, 'statut', o.statut) order by o.cree_le desc)
        from (select * from public.tr_operations_suppression order by cree_le desc limit 10) o), '[]'::jsonb),
    'page', greatest(p_page, 1), 'taille', taille,
    'total_filtre', (select count(*) from public.restaurants r left join auth.users u on u.id = r.owner_id
        where (q is null or r.name ilike '%' || q || '%' or r.slug ilike '%' || q || '%' or u.email ilike '%' || q || '%' or r.id::text = q)
          and (p_statut is null or r.subscription_status = p_statut) and (p_formule is null or r.plan = p_formule)),
    'lignes', coalesce((select jsonb_agg(x) from (
      select jsonb_build_object('id', r.id, 'nom', r.name, 'slug', r.slug, 'proprietaire_email', lower(u.email),
        'proprietaire_nom', coalesce(u.raw_user_meta_data->>'full_name', u.raw_user_meta_data->>'name'),
        'cree_le', r.created_at, 'abonnement', r.subscription_status, 'formule', r.plan, 'publie', r.is_published,
        'fin', case when r.subscription_status = 'trialing' then r.trial_ends_at else r.current_period_end end,
        'domaine', (select d.domain from public.domain_orders d where d.restaurant_id = r.id order by d.created_at desc limit 1),
        'produits', (select count(*) from public.products p where p.restaurant_id = r.id),
        'commandes', (select count(*) from public.orders o where o.restaurant_id = r.id),
        'derniere_activite', greatest(r.created_at, (select max(o.created_at) from public.orders o where o.restaurant_id = r.id),
                                      (select max(p.created_at) from public.products p where p.restaurant_id = r.id))) x
      from public.restaurants r left join auth.users u on u.id = r.owner_id
      where (q is null or r.name ilike '%' || q || '%' or r.slug ilike '%' || q || '%' or u.email ilike '%' || q || '%' or r.id::text = q)
        and (p_statut is null or r.subscription_status = p_statut) and (p_formule is null or r.plan = p_formule)
      order by case when p_tri = 'nom' then lower(r.name) end asc,
               case when p_tri = 'creation_asc' then r.created_at end asc,
               r.created_at desc
      limit taille offset (greatest(p_page, 1) - 1) * taille) s), '[]'::jsonb));
end $$$m125$;
  execute $m126$create or replace function public.tr__elements_restaurant(p_id uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'commandes', (select count(*) from public.orders where restaurant_id = p_id),
    'notifications_commandes', (select count(*) from public.order_notification_deliveries d join public.orders o on o.id = d.order_id where o.restaurant_id = p_id),
    'produits', (select count(*) from public.products where restaurant_id = p_id),
    'categories', (select count(*) from public.categories where restaurant_id = p_id),
    'employes', (select count(*) from public.staff where restaurant_id = p_id),
    'avis', (select count(*) from public.reviews where restaurant_id = p_id),
    'paiements_archives', (select count(*) from public.payments where restaurant_id = p_id),
    'domaines', (select count(*) from public.domain_orders where restaurant_id = p_id),
    'numeros_whatsapp', (select count(*) from public.restaurant_order_whatsapp_recipients where restaurant_id = p_id),
    'rappels', (select count(*) from public.subscription_reminders where restaurant_id = p_id)
             + (select count(*) from public.tr_subscription_reminder_history where restaurant_id = p_id),
    'parrainages', (select count(*) from public.ambassador_referrals where restaurant_id = p_id),
    'paiements_en_cours', (select count(*) from public.paytech_checkout_recovery where restaurant_id = p_id),
    'images', (select count(*) from storage.objects where bucket_id = 'restaurant-media' and name like p_id::text || '/%')
            + (select count(*) from public.tr_media_migration_backup b where b.original_path is not null
                 and ((b.source_table = 'restaurants' and b.row_id = p_id::text)
                      or (b.source_table = 'products' and b.row_id in (select id::text from public.products where restaurant_id = p_id)))));
$$$m126$;
  execute $m127$revoke all on function public.tr__elements_restaurant(uuid) from public, anon, authenticated$m127$;
  execute $m128$create or replace function public.tr_admin_suppression_apercu(p_ids uuid[])
returns jsonb language plpgsql security definer set search_path = public as $$
declare ids uuid[]; n int; phrase text; jeton uuid;
begin
  perform public.tr_exiger_admin_plateforme();
  select array_agg(distinct x order by x) into ids from unnest(p_ids) x;
  n := coalesce(array_length(ids, 1), 0);
  if n = 0 then raise exception 'Aucun restaurant sélectionné.' using errcode = '22023'; end if;
  if n > 50 then raise exception 'Au maximum 50 restaurants par opération.' using errcode = '22023'; end if;
  if (select count(*) from public.restaurants where id = any (ids)) <> n then
    raise exception 'Un ou plusieurs restaurants sélectionnés n''existent plus.' using errcode = 'P0002';
  end if;
  phrase := 'SUPPRIMER ' || n || case when n > 1 then ' RESTAURANTS' else ' RESTAURANT' end;
  insert into public.tr_jetons_suppression (admin_id, ids, phrase, expire_le) values (auth.uid(), ids, phrase, now() + interval '10 minutes')
    returning id into jeton;
  return jsonb_build_object('jeton', jeton, 'phrase', phrase, 'expire_le', now() + interval '10 minutes', 'nombre', n,
    'restaurants', (select jsonb_agg(jsonb_build_object('id', r.id, 'nom', r.name, 'slug', r.slug, 'proprietaire_email', lower(u.email),
        'abonnement', r.subscription_status, 'formule', r.plan, 'elements', public.tr__elements_restaurant(r.id),
        'compte_proprietaire_supprimable', not exists (select 1 from public.restaurants o where o.owner_id = r.owner_id and o.id <> all (ids))
            and not exists (select 1 from public.staff s where s.user_id = r.owner_id)
            and not exists (select 1 from public.ambassador_profiles a where a.user_id = r.owner_id)
            and not exists (select 1 from public.tr_admins_plateforme p where p.user_id = r.owner_id)) order by r.name)
      from public.restaurants r left join auth.users u on u.id = r.owner_id where r.id = any (ids)));
end $$$m128$;
  execute $m129$create or replace function public.tr_admin_supprimer_restaurants(p_jeton uuid, p_ids uuid[], p_phrase text,
    p_supprimer_comptes boolean default false)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  j public.tr_jetons_suppression%rowtype; ids uuid[]; op uuid; rid uuid; rang int := 0; r public.restaurants%rowtype;
  el jsonb; resultats jsonb := '[]'::jsonb; ok_n int := 0; ko_n int := 0; fichiers int := 0; f int; proprio uuid; compte text;
  session_cree timestamptz;
begin
  perform public.tr_exiger_admin_plateforme();
  select array_agg(distinct x order by x) into ids from unnest(p_ids) x;
  select * into j from public.tr_jetons_suppression where id = p_jeton for update;
  if j.id is null or j.admin_id <> auth.uid() then raise exception 'Confirmation invalide : relancez l''aperçu.' using errcode = '42501'; end if;
  if j.utilise_le is not null then raise exception 'Cette confirmation a déjà été utilisée.' using errcode = '42501'; end if;
  if j.expire_le < now() then raise exception 'Confirmation expirée (10 minutes) : relancez l''aperçu.' using errcode = '42501'; end if;
  if j.ids is distinct from ids then
    raise exception 'La sélection a changé depuis l''aperçu : aucune suppression effectuée.' using errcode = '42501';
  end if;
  if p_phrase is distinct from j.phrase then
    raise exception 'Phrase de confirmation incorrecte. Saisissez exactement : %', j.phrase using errcode = '42501';
  end if;
  -- Nouvelle vérification d'identité : la session doit avoir été ouverte il y a moins de 10 minutes.
  select s.created_at into session_cree from auth.sessions s
   where s.id = (nullif(current_setting('request.jwt.claims', true), '')::jsonb->>'session_id')::uuid and s.user_id = auth.uid();
  if session_cree is null or session_cree < now() - interval '10 minutes' then
    raise exception 'Vérification d''identité requise : reconnectez-vous (mot de passe) puis relancez la suppression.' using errcode = '42501';
  end if;
  update public.tr_jetons_suppression set utilise_le = now() where id = j.id;

  insert into public.tr_operations_suppression (admin_id, admin_email, nb_demandes)
    values (auth.uid(), (select lower(email) from auth.users where id = auth.uid()), array_length(ids, 1)) returning id into op;

  foreach rid in array ids loop
    rang := rang + 1;
    begin
      select * into r from public.restaurants where id = rid for update;
      if r.id is null then raise exception 'Restaurant introuvable (déjà supprimé ?).'; end if;
      el := public.tr__elements_restaurant(rid);
      proprio := r.owner_id;
      -- 1. Archives comptables minimales (recettes TerangaResto)
      insert into public.tr_archives_comptables (operation_id, nature, date_operation, montant, formule, reference, statut, restaurant_empreinte)
        select op, 'abonnement', coalesce(p.confirmed_at, p.created_at), p.amount, p.plan, p.ref_command, p.status, encode(sha256(rid::text::bytea), 'hex')
          from public.payments p where p.restaurant_id = rid;
      insert into public.tr_archives_comptables (operation_id, nature, date_operation, montant, formule, reference, statut, restaurant_empreinte)
        select op, 'domaine', coalesce(d.paid_at, d.created_at), d.customer_price_xof, d.kind, d.paytech_ref, d.status, encode(sha256(rid::text::bytea), 'hex')
          from public.domain_orders d where d.restaurant_id = rid and d.paid_at is not null;
      -- 2. Fichiers à effacer par l'API Storage
      insert into public.tr_fichiers_a_supprimer (operation_id, compartiment, chemin)
        select op, 'restaurant-media', o.name from storage.objects o where o.bucket_id = 'restaurant-media' and o.name like rid::text || '/%'
        on conflict do nothing;
      get diagnostics f = row_count; fichiers := fichiers + f;
      insert into public.tr_fichiers_a_supprimer (operation_id, compartiment, chemin)
        select op, 'restaurant-media-originaux', b.original_path from public.tr_media_migration_backup b
         where b.original_path is not null and ((b.source_table = 'restaurants' and b.row_id = rid::text)
           or (b.source_table = 'products' and b.row_id in (select id::text from public.products where restaurant_id = rid)))
        on conflict do nothing;
      get diagnostics f = row_count; fichiers := fichiers + f;
      -- 3. Données sans clé étrangère
      delete from public.tr_media_migration_backup b where (b.source_table = 'restaurants' and b.row_id = rid::text)
        or (b.source_table = 'products' and b.row_id in (select id::text from public.products where restaurant_id = rid));
      delete from public.domain_orders where restaurant_id = rid;
      delete from public.paytech_checkout_recovery where restaurant_id = rid;
      delete from public.tr_subscription_reminder_history where restaurant_id = rid;
      update public.tr_admin_campaign_recipients set restaurant_ids = array_remove(restaurant_ids, rid),
             restaurant_names = array_remove(restaurant_names, r.name) where rid = any (restaurant_ids);
      -- 4. Le restaurant (cascade : commandes, produits, catégories, personnel, avis, paiements, rappels, numéros, parrainages)
      delete from public.restaurants where id = rid;
      -- 5. Compte du propriétaire (option), uniquement s'il n'a plus aucun rôle sur la plateforme
      compte := 'conserve';
      if p_supprimer_comptes and proprio is not null
         and not exists (select 1 from public.restaurants o where o.owner_id = proprio)
         and not exists (select 1 from public.staff s where s.user_id = proprio)
         and not exists (select 1 from public.ambassador_profiles a where a.user_id = proprio)
         and not exists (select 1 from public.tr_admins_plateforme p where p.user_id = proprio) then
        update public.tr_admin_campaign_recipients cr set recipient_email = 'compte-supprime@invalid'
          from auth.users u where u.id = proprio and lower(cr.recipient_email) = lower(u.email);
        delete from auth.users where id = proprio;
        compte := 'supprime';
      end if;
      ok_n := ok_n + 1;
      resultats := resultats || jsonb_build_array(jsonb_build_object('rang', rang, 'empreinte', left(encode(sha256(rid::text::bytea), 'hex'), 12),
        'ok', true, 'elements', el, 'compte_proprietaire', compte));
    exception when others then
      ko_n := ko_n + 1;
      resultats := resultats || jsonb_build_array(jsonb_build_object('rang', rang, 'empreinte', left(encode(sha256(rid::text::bytea), 'hex'), 12),
        'ok', false, 'erreur', left(sqlerrm, 200)));
    end;
  end loop;

  update public.tr_operations_suppression set nb_supprimes = ok_n, nb_echecs = ko_n, fichiers_en_file = fichiers,
    statut = case when ko_n = 0 then 'termine' when ok_n = 0 then 'echec' else 'partiel' end, resultat = resultats where id = op;
  perform public.tr_journaliser('suppression', 'restaurants', jsonb_build_object('demandes', array_length(ids, 1)),
    jsonb_build_object('supprimes', ok_n, 'echecs', ko_n, 'fichiers_en_file', fichiers),
    case when ko_n = 0 then 'succes' when ok_n = 0 then 'echec' else 'partiel' end, jsonb_build_object('operation', op));
  -- Le résultat détaillé (avec noms) n'est rendu qu'à l'écran ; la base ne garde que rangs et empreintes.
  return jsonb_build_object('operation', op, 'supprimes', ok_n, 'echecs', ko_n, 'fichiers_en_file', fichiers, 'resultats', resultats);
end $$$m129$;
  execute $m130$create or replace function public.tr_admin_fichiers_en_attente(p_operation uuid default null)
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  perform public.tr_exiger_admin_plateforme();
  return jsonb_build_object('en_attente', (select count(*) from public.tr_fichiers_a_supprimer where statut = 'en_attente' and (p_operation is null or operation_id = p_operation)),
    'echecs', (select count(*) from public.tr_fichiers_a_supprimer where statut = 'echec' and (p_operation is null or operation_id = p_operation)),
    'supprimes', (select count(*) from public.tr_fichiers_a_supprimer where statut = 'supprime' and (p_operation is null or operation_id = p_operation)));
end $$$m130$;
  execute $m131$do $grants$
declare f text;
begin
  foreach f in array array['tr_admin_restaurants_gestion(int, text, text, text, text)', 'tr_admin_suppression_apercu(uuid[])',
     'tr_admin_supprimer_restaurants(uuid, uuid[], text, boolean)', 'tr_admin_fichiers_en_attente(uuid)'] loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $grants$$m131$;
  execute $m132$create table if not exists public.tr_acces_assistance (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references public.restaurants(id) on delete cascade,
  accorde_par uuid not null, accorde_le timestamptz not null default now(),
  expire_le timestamptz not null,
  perimetre text not null default 'lecture' check (perimetre in ('lecture', 'modification')),
  domaines text[] not null default '{}',
  motif text,
  revoque_le timestamptz, revoque_par uuid
)$m132$;
  execute $m133$create index if not exists tr_acces_assistance_resto on public.tr_acces_assistance (restaurant_id, expire_le desc)$m133$;
  execute $m134$alter table public.tr_acces_assistance enable row level security$m134$;
  execute $m135$revoke all on table public.tr_acces_assistance from anon, authenticated$m135$;
  execute $m136$create table if not exists public.tr_actions_assistance (
  id bigint generated always as identity primary key,
  acces_id uuid references public.tr_acces_assistance(id) on delete cascade,
  restaurant_id uuid not null references public.restaurants(id) on delete cascade,
  admin_id uuid, admin_email text, le timestamptz not null default now(),
  action text not null, cible text, avant jsonb, apres jsonb, resultat text not null default 'succes'
)$m136$;
  execute $m137$alter table public.tr_actions_assistance enable row level security$m137$;
  execute $m138$revoke all on table public.tr_actions_assistance from anon, authenticated$m138$;
  execute $m139$create or replace function public.tr__acces_valide(p_acces uuid) returns public.tr_acces_assistance
language sql stable security definer set search_path = public as $$
  select * from public.tr_acces_assistance where id = p_acces and revoque_le is null and expire_le > now();
$$$m139$;
  execute $m140$revoke all on function public.tr__acces_valide(uuid) from public, anon, authenticated$m140$;
  execute $m141$create or replace function public.tr_assistance_accorder(p_restaurant_id uuid, p_minutes int, p_perimetre text, p_domaines text[], p_motif text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare a public.tr_acces_assistance%rowtype; d text[];
begin
  if not exists (select 1 from public.restaurants where id = p_restaurant_id and owner_id = auth.uid()) then
    raise exception 'Seul le propriétaire du restaurant peut autoriser une assistance.' using errcode = '42501';
  end if;
  if p_minutes not in (30, 120, 1440) then raise exception 'Durée invalide (30 min, 2 h ou 24 h).' using errcode = '22023'; end if;
  if p_perimetre not in ('lecture', 'modification') then raise exception 'Périmètre invalide.' using errcode = '22023'; end if;
  select coalesce(array_agg(distinct x), '{}') into d from unnest(coalesce(p_domaines, '{}')) x
   where x in ('produits', 'categories', 'horaires', 'vitrine', 'livraison');
  if p_perimetre = 'modification' and cardinality(d) = 0 then
    raise exception 'Choisissez au moins un domaine que TerangaResto pourra modifier.' using errcode = '22023';
  end if;
  update public.tr_acces_assistance set revoque_le = now(), revoque_par = auth.uid()
    where restaurant_id = p_restaurant_id and revoque_le is null and expire_le > now();
  insert into public.tr_acces_assistance (restaurant_id, accorde_par, expire_le, perimetre, domaines, motif)
    values (p_restaurant_id, auth.uid(), now() + make_interval(mins => p_minutes), p_perimetre,
            case when p_perimetre = 'modification' then d else '{}' end, left(btrim(coalesce(p_motif, '')), 300))
    returning * into a;
  insert into public.tr_actions_assistance (acces_id, restaurant_id, admin_id, action, apres)
    values (a.id, p_restaurant_id, null, 'autorisation_accordee', jsonb_build_object('perimetre', a.perimetre, 'domaines', a.domaines, 'expire_le', a.expire_le));
  return jsonb_build_object('ok', true, 'acces', to_jsonb(a));
end $$$m141$;
  execute $m142$create or replace function public.tr_assistance_revoquer(p_restaurant_id uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare n int;
begin
  if not exists (select 1 from public.restaurants where id = p_restaurant_id and owner_id = auth.uid()) then
    raise exception 'Seul le propriétaire peut fermer l''accès.' using errcode = '42501';
  end if;
  update public.tr_acces_assistance set revoque_le = now(), revoque_par = auth.uid()
   where restaurant_id = p_restaurant_id and revoque_le is null and expire_le > now();
  get diagnostics n = row_count;
  if n > 0 then insert into public.tr_actions_assistance (restaurant_id, action) values (p_restaurant_id, 'acces_ferme_par_proprietaire'); end if;
  return jsonb_build_object('ok', true, 'fermes', n);
end $$$m142$;
  execute $m143$create or replace function public.tr_assistance_etat(p_restaurant_id uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if not exists (select 1 from public.restaurants where id = p_restaurant_id and owner_id = auth.uid()) then
    raise exception 'Réservé au propriétaire.' using errcode = '42501';
  end if;
  return jsonb_build_object(
    'acces', (select to_jsonb(a) from public.tr_acces_assistance a where restaurant_id = p_restaurant_id and revoque_le is null and expire_le > now()
              order by accorde_le desc limit 1),
    'journal', coalesce((select jsonb_agg(jsonb_build_object('le', x.le, 'action', x.action, 'cible', x.cible, 'resultat', x.resultat,
                 'par', case when x.admin_id is null then 'Vous' else 'Équipe TerangaResto' end) order by x.le desc)
               from (select * from public.tr_actions_assistance where restaurant_id = p_restaurant_id order by le desc limit 30) x), '[]'::jsonb));
end $$$m143$;
  execute $m144$create or replace function public.tr_admin_assistance_liste()
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  perform public.tr_exiger_admin_plateforme();
  return jsonb_build_object(
    'actifs', coalesce((select jsonb_agg(jsonb_build_object('id', a.id, 'restaurant_id', a.restaurant_id, 'restaurant', r.name, 'expire_le', a.expire_le,
        'perimetre', a.perimetre, 'domaines', a.domaines, 'motif', a.motif, 'accorde_le', a.accorde_le) order by a.expire_le)
      from public.tr_acces_assistance a join public.restaurants r on r.id = a.restaurant_id where a.revoque_le is null and a.expire_le > now()), '[]'::jsonb),
    'journal', coalesce((select jsonb_agg(jsonb_build_object('le', x.le, 'restaurant', r.name, 'admin', x.admin_email, 'action', x.action,
        'cible', x.cible, 'avant', x.avant, 'apres', x.apres, 'resultat', x.resultat) order by x.le desc)
      from (select * from public.tr_actions_assistance order by le desc limit 50) x join public.restaurants r on r.id = x.restaurant_id), '[]'::jsonb));
end $$$m144$;
  execute $m145$create or replace function public.tr__journal_assistance(p_acces public.tr_acces_assistance, p_action text, p_cible text, p_avant jsonb, p_apres jsonb, p_resultat text)
returns void language sql security definer set search_path = public as $$
  insert into public.tr_actions_assistance (acces_id, restaurant_id, admin_id, admin_email, action, cible, avant, apres, resultat)
  values (p_acces.id, p_acces.restaurant_id, auth.uid(), (select lower(email) from auth.users where id = auth.uid()), p_action, p_cible, p_avant, p_apres, p_resultat);
$$$m145$;
  execute $m146$revoke all on function public.tr__journal_assistance(public.tr_acces_assistance, text, text, jsonb, jsonb, text) from public, anon, authenticated$m146$;
  execute $m147$create or replace function public.tr_admin_assistance_ouvrir(p_acces uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare a public.tr_acces_assistance; rid uuid;
begin
  perform public.tr_exiger_admin_plateforme();
  a := public.tr__acces_valide(p_acces);
  if a.id is null then raise exception 'Accès d''assistance expiré, fermé ou inexistant.' using errcode = '42501'; end if;
  rid := a.restaurant_id;
  perform public.tr__journal_assistance(a, 'ouverture_lecture', null, null, null, 'succes');
  perform public.tr_journaliser('assistance', 'ouverture:' || rid, null, jsonb_build_object('acces', a.id, 'perimetre', a.perimetre));
  return jsonb_build_object('acces', to_jsonb(a),
    'restaurant', (select jsonb_build_object('id', r.id, 'nom', r.name, 'slug', r.slug, 'type', r.type, 'adresse', r.address, 'ville', r.city,
        'horaires', r.hours, 'livraison', r.delivery, 'publie', r.is_published, 'abonnement', r.subscription_status, 'formule', r.plan,
        'canal', r.order_notification_channel, 'titre_accueil', r.hero_title, 'sous_titre_accueil', r.hero_subtitle,
        'paiements_actifs', (select coalesce(jsonb_agg(k), '[]'::jsonb) from jsonb_each(coalesce(r.payment_toggles, '{}')) t(k, v)
                             where jsonb_typeof(v) = 'boolean' and v = 'true'::jsonb))
        from public.restaurants r where r.id = rid),
    'categories', coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'cle', c.key, 'libelle', c.label, 'visible', c.visible_on_home) order by c.sort_order)
        from public.categories c where c.restaurant_id = rid), '[]'::jsonb),
    'produits', coalesce((select jsonb_agg(jsonb_build_object('id', p.id, 'nom', p.name, 'categorie', p.cat, 'prix', p.price, 'actif', p.active,
        'disponible', p.available, 'stock', p.stock) order by p.cat, p.name) from public.products p where p.restaurant_id = rid), '[]'::jsonb),
    'commandes_recentes', coalesce((select jsonb_agg(jsonb_build_object('num', o.num, 'le', o.created_at, 'statut', o.status, 'total', o.total, 'type', o.type, 'paiement', o.pay) order by o.created_at desc)
        from (select * from public.orders where restaurant_id = rid order by created_at desc limit 30) o), '[]'::jsonb),
    'personnel', coalesce((select jsonb_agg(jsonb_build_object('nom', s.name, 'role', s.role, 'statut', s.status)) from public.staff s where s.restaurant_id = rid), '[]'::jsonb));
end $$$m147$;
  execute $m148$create or replace function public.tr_admin_assistance_modifier(p_acces uuid, p_domaine text, p_cible uuid, p_valeurs jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare a public.tr_acces_assistance; avant jsonb; apres jsonb; n int;
begin
  perform public.tr_exiger_admin_plateforme();
  a := public.tr__acces_valide(p_acces);
  if a.id is null then raise exception 'Accès d''assistance expiré, fermé ou inexistant.' using errcode = '42501'; end if;
  if a.perimetre <> 'modification' or not (p_domaine = any (a.domaines)) then
    perform public.tr__journal_assistance(a, 'modification_refusee', p_domaine, null, p_valeurs, 'refuse');
    raise exception 'Le propriétaire n''a pas autorisé de modification dans ce domaine.' using errcode = '42501';
  end if;
  if p_domaine = 'produits' then
    select to_jsonb(p) - 'photo' - 'gallery_photos' into avant from public.products p where id = p_cible and restaurant_id = a.restaurant_id;
    if avant is null then raise exception 'Produit introuvable dans ce restaurant.' using errcode = 'P0002'; end if;
    update public.products set
      name = coalesce(nullif(left(btrim(p_valeurs->>'nom'), 120), ''), name),
      "desc" = coalesce(p_valeurs->>'description', "desc"),
      price = coalesce((p_valeurs->>'prix')::numeric, price),
      available = coalesce((p_valeurs->>'disponible')::boolean, available),
      active = coalesce((p_valeurs->>'actif')::boolean, active),
      stock = coalesce((p_valeurs->>'stock')::int, stock)
    where id = p_cible and restaurant_id = a.restaurant_id;
    select to_jsonb(p) - 'photo' - 'gallery_photos' into apres from public.products p where id = p_cible;
  elsif p_domaine = 'categories' then
    select to_jsonb(c) into avant from public.categories c where id = p_cible and restaurant_id = a.restaurant_id;
    if avant is null then raise exception 'Catégorie introuvable dans ce restaurant.' using errcode = 'P0002'; end if;
    update public.categories set label = coalesce(nullif(left(btrim(p_valeurs->>'libelle'), 80), ''), label),
      visible_on_home = coalesce((p_valeurs->>'visible')::boolean, visible_on_home) where id = p_cible and restaurant_id = a.restaurant_id;
    select to_jsonb(c) into apres from public.categories c where id = p_cible;
  elsif p_domaine in ('horaires', 'vitrine', 'livraison') then
    select jsonb_build_object('hours', hours, 'address', address, 'city', city, 'hero_title', hero_title, 'hero_subtitle', hero_subtitle,
                              'delivery', delivery, 'show_map', show_map, 'maps_link', maps_link) into avant from public.restaurants where id = a.restaurant_id;
    update public.restaurants set
      hours = case when p_domaine = 'horaires' and jsonb_typeof(p_valeurs->'horaires') in ('object','array') then p_valeurs->'horaires' else hours end,
      address = case when p_domaine = 'vitrine' and p_valeurs ? 'adresse' then left(p_valeurs->>'adresse', 200) else address end,
      city = case when p_domaine = 'vitrine' and p_valeurs ? 'ville' then left(p_valeurs->>'ville', 80) else city end,
      hero_title = case when p_domaine = 'vitrine' and p_valeurs ? 'titre_accueil' then left(p_valeurs->>'titre_accueil', 120) else hero_title end,
      hero_subtitle = case when p_domaine = 'vitrine' and p_valeurs ? 'sous_titre_accueil' then left(p_valeurs->>'sous_titre_accueil', 240) else hero_subtitle end,
      delivery = case when p_domaine = 'livraison' and jsonb_typeof(p_valeurs->'livraison') = 'object'
                      then coalesce(delivery, '{}'::jsonb) || ((p_valeurs->'livraison') - 'enabled') else delivery end
    where id = a.restaurant_id;
    select jsonb_build_object('hours', hours, 'address', address, 'city', city, 'hero_title', hero_title, 'hero_subtitle', hero_subtitle,
                              'delivery', delivery, 'show_map', show_map, 'maps_link', maps_link) into apres from public.restaurants where id = a.restaurant_id;
  else
    raise exception 'Domaine non modifiable par l''assistance.' using errcode = '42501';
  end if;
  perform public.tr__journal_assistance(a, 'modification', p_domaine || coalesce(':' || p_cible, ''), avant, apres, 'succes');
  perform public.tr_journaliser('assistance', 'modification:' || a.restaurant_id || ':' || p_domaine, avant, apres);
  return jsonb_build_object('ok', true, 'avant', avant, 'apres', apres);
end $$$m148$;
  execute $m149$create or replace function public.tr_admin_assistance_fermer(p_acces uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare a public.tr_acces_assistance;
begin
  perform public.tr_exiger_admin_plateforme();
  a := public.tr__acces_valide(p_acces);
  if a.id is null then return jsonb_build_object('ok', true, 'deja_ferme', true); end if;
  update public.tr_acces_assistance set revoque_le = now(), revoque_par = auth.uid() where id = p_acces;
  perform public.tr__journal_assistance(a, 'acces_ferme_par_admin', null, null, null, 'succes');
  perform public.tr_journaliser('assistance', 'fermeture:' || a.restaurant_id, null, jsonb_build_object('acces', a.id));
  return jsonb_build_object('ok', true);
end $$$m149$;
  execute $m150$create or replace function public.tr_admin_diagnostics()
returns jsonb language plpgsql stable security definer set search_path = public, cron, net as $$
declare gm record; taches jsonb; notif jsonb; wa jsonb; em jsonb;
begin
  perform public.tr_exiger_admin_plateforme();
  select status, last_error_code, last_verified_at, token_expires_at into gm from public.tr_admin_gmail_connections where connection_key = 'primary';
  select coalesce(jsonb_agg(jsonb_build_object('tache', j.jobname, 'planification', j.schedule, 'active', j.active,
      'derniere_execution', (select max(d.start_time) from cron.job_run_details d where d.jobid = j.jobid),
      'echecs_24h', (select count(*) from cron.job_run_details d where d.jobid = j.jobid and d.status <> 'succeeded' and d.start_time > now() - interval '24 hours'),
      'executions_24h', (select count(*) from cron.job_run_details d where d.jobid = j.jobid and d.start_time > now() - interval '24 hours')) order by j.jobname), '[]'::jsonb)
    into taches from cron.job j;
  select jsonb_build_object('envoyees_7j', count(*) filter (where status = 'sent'), 'echecs_7j', count(*) filter (where status = 'failed'),
      'en_attente', count(*) filter (where status in ('pending', 'processing')), 'dernier_envoi_reussi', max(sent_at))
    into notif from public.order_notification_deliveries where created_at > now() - interval '7 days' or status in ('pending', 'processing');
  wa := public.tr_canal_effectif('whatsapp'); em := public.tr_canal_effectif('email');
  return jsonb_build_object(
    'mesure_le', now(),
    'services', jsonb_build_array(
      jsonb_build_object('service', 'Base de données', 'etat', 'fonctionnel', 'detail', 'Requête de diagnostic exécutée.'),
      jsonb_build_object('service', 'Stockage', 'etat', 'fonctionnel', 'detail', (select count(*) || ' fichiers, ' || pg_size_pretty(coalesce(sum((metadata->>'size')::bigint), 0)) from storage.objects)),
      jsonb_build_object('service', 'Tâches automatiques', 'etat', case when exists (select 1 from jsonb_array_elements(taches) t where (t->>'echecs_24h')::int > 0) then 'erreur_a_examiner' else 'fonctionnel' end,
                         'detail', jsonb_array_length(taches) || ' tâches planifiées'),
      jsonb_build_object('service', 'Gmail (e-mails collectifs)', 'etat',
          case when gm.status is null then 'indisponible' when gm.status <> 'connected' then 'erreur_a_examiner'
               when gm.last_verified_at is null or gm.last_verified_at < now() - interval '7 days' then 'erreur_a_examiner' else 'fonctionnel' end,
          'detail', coalesce('Statut enregistré : ' || gm.status || coalesce(', erreur : ' || gm.last_error_code, '') || ', dernière vérification réussie : ' || to_char(gm.last_verified_at, 'DD/MM/YYYY HH24:MI')
                    || case when gm.last_verified_at < now() - interval '7 days' then ' — autorisation Google probablement expirée : reconnectez Gmail.' else '' end, 'Aucune connexion')),
      jsonb_build_object('service', 'WhatsApp et son fournisseur', 'etat', case when (wa->>'utilisable')::boolean then 'fonctionnel'
          when wa->>'etat_force' = 'desactive' then 'desactive_volontairement' else 'indisponible' end, 'detail', coalesce(wa->>'message', 'Canal utilisable')),
      jsonb_build_object('service', 'E-mail des commandes (Resend)', 'etat', case when (em->>'utilisable')::boolean then 'fonctionnel' else 'indisponible' end,
          'detail', 'État déclaré dans Paramètres avancés ; la réception réelle se vérifie par un test d''envoi.'),
      jsonb_build_object('service', 'Notifications automatiques', 'etat', case when (notif->>'echecs_7j')::int > 0 and coalesce((notif->>'envoyees_7j')::int, 0) = 0 then 'erreur_a_examiner'
          when (notif->>'echecs_7j')::int > 0 then 'degrade' else 'fonctionnel' end, 'detail', notif),
      jsonb_build_object('service', 'PayTech', 'etat', case when exists (select 1 from public.payments where status = 'confirmed' and confirmed_at > now() - interval '30 days') then 'fonctionnel' else 'non_teste' end,
          'detail', jsonb_build_object('dernier_paiement_confirme', (select max(confirmed_at) from public.payments where status = 'confirmed'),
              'en_attente', (select count(*) from public.payments where status in ('pending', 'pending_payment')),
              'echecs_7j', (select count(*) from public.payments where status = 'failed' and created_at > now() - interval '7 days'))),
      jsonb_build_object('service', 'Vercel', 'etat', 'non_verifiable_ici', 'detail', 'Non mesurable depuis la base : consulter le tableau de bord Vercel.'),
      jsonb_build_object('service', 'Fonctions Edge', 'etat', 'non_verifiable_ici', 'detail', 'Journaux dans le tableau de bord Supabase (Edge Functions › Logs).')),
    'taches', taches,
    'quotas', jsonb_build_object(
      'base_octets', pg_database_size(current_database()), 'base_limite_octets', 500 * 1024 * 1024,
      'historique_taches_octets', pg_total_relation_size('cron.job_run_details'),
      'stockage_octets', (select coalesce(sum((metadata->>'size')::bigint), 0) from storage.objects), 'stockage_limite_octets', 1024 * 1024 * 1024,
      'trafic_sortant', 'Non fourni par la base : voir Supabase › Usage (5 Go non mis en cache + 5 Go en cache par mois sur l''offre gratuite).'),
    'notifications', notif);
end $$$m150$;
  execute $m151$create table if not exists public.tr_sauvegardes (
  id bigint generated always as identity primary key,
  faite_le timestamptz not null, type text not null default 'pg_dump chiffré',
  taille_octets bigint, empreinte_sha256 text, emplacement text not null,
  restauration_testee_le timestamptz, note text, declaree_par uuid, declaree_le timestamptz not null default now()
)$m151$;
  execute $m152$alter table public.tr_sauvegardes enable row level security$m152$;
  execute $m153$revoke all on table public.tr_sauvegardes from anon, authenticated$m153$;
  execute $m154$create or replace function public.tr_admin_sauvegardes(p_declarer jsonb default null)
returns jsonb language plpgsql security definer set search_path = public as $$
begin
  perform public.tr_exiger_admin_plateforme();
  if p_declarer is not null then
    insert into public.tr_sauvegardes (faite_le, taille_octets, empreinte_sha256, emplacement, restauration_testee_le, note, declaree_par)
    values ((p_declarer->>'faite_le')::timestamptz, (p_declarer->>'taille_octets')::bigint, left(p_declarer->>'empreinte_sha256', 64),
            left(p_declarer->>'emplacement', 200), (p_declarer->>'restauration_testee_le')::timestamptz, left(p_declarer->>'note', 500), auth.uid());
    perform public.tr_journaliser('configuration', 'sauvegarde declaree', null, p_declarer);
  end if;
  return jsonb_build_object('sauvegardes', coalesce((select jsonb_agg(to_jsonb(s) order by s.faite_le desc) from (select * from public.tr_sauvegardes order by faite_le desc limit 20) s), '[]'::jsonb),
    'sauvegarde_automatique_supabase', false,
    'explication', 'L''offre gratuite de Supabase ne réalise aucune sauvegarde automatique. Les sauvegardes sont faites par le script chiffré tools/sauvegarde/ et déclarées ici.');
end $$$m154$;
  execute $m155$do $grants$
declare f text;
begin
  foreach f in array array['tr_assistance_accorder(uuid, int, text, text[], text)', 'tr_assistance_revoquer(uuid)', 'tr_assistance_etat(uuid)',
     'tr_admin_assistance_liste()', 'tr_admin_assistance_ouvrir(uuid)', 'tr_admin_assistance_modifier(uuid, text, uuid, jsonb)', 'tr_admin_assistance_fermer(uuid)',
     'tr_admin_diagnostics()', 'tr_admin_sauvegardes(jsonb)'] loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $grants$$m155$;
  execute $m156$create table if not exists public.tr_desabonnements_email (
  email text primary key check (email = lower(email)),
  source text not null default 'reponse_stop',
  par uuid,
  cree_le timestamptz not null default now()
)$m156$;
  execute $m157$alter table public.tr_desabonnements_email enable row level security$m157$;
  execute $m158$revoke all on table public.tr_desabonnements_email from anon, authenticated$m158$;
  res := res || 'MIGRATION APPLIQUEE (' || 159 || ' instructions) | ';
  -- Fixtures (lecture, rôle postgres)
  select * into a from restaurants where slug = 'pape-diop-2';
  select s.*, r.owner_id as resto_owner into c from staff s join restaurants r on r.id = s.restaurant_id
    where s.role = 'Cuisine' and s.status = 'Actif' and s.user_id is not null limit 1;
  select * into adm from staff where role = 'Administrateur' and status = 'Actif' and user_id is not null limit 1;
  select u.id into u_new from auth.users u
    where not exists (select 1 from restaurants x where x.owner_id = u.id)
      and not exists (select 1 from staff x where x.user_id = u.id)
      and not exists (select 1 from ambassador_profiles x where x.user_id = u.id)
    order by u.created_at limit 1;
  select u.id into u_auth from auth.users u
    where u.id <> u_new
      and not exists (select 1 from restaurants x where x.owner_id = u.id)
      and not exists (select 1 from staff x where x.user_id = u.id)
      and not exists (select 1 from ambassador_profiles x where x.user_id = u.id)
    order by u.created_at limit 1;
  -- Employé autorisé (Caissier + section « payments »), créé dans la transaction annulée.
  insert into staff (restaurant_id, user_id, name, email, role, permissions, status, code)
    values (c.restaurant_id, u_auth, 'Test audit', 'audit@invalid.test', 'Caissier', '["pos","orders","payments"]'::jsonb, 'Actif', 'TR-AUDIT9')
    returning id into s_auth;
  res := res || 'fixtures: resto_cuisine=' || (c.restaurant_id is not null) || ' admin_staff_meme_resto=' || (adm.restaurant_id = c.restaurant_id) || ' | ';

  -- T1 : nouvel utilisateur → insertion directe d'un restaurant Premium actif jusqu'en 2099
  perform set_config('request.jwt.claims', json_build_object('sub', u_new, 'role', 'authenticated')::text, true);
  set local role authenticated;
  begin
    insert into restaurants (owner_id, name, slug, plan, subscription_status, current_period_end, is_published)
      values (u_new, 'AUDIT', 'audit-' || substr(md5(random()::text), 1, 8), 'pro', 'active', '2099-01-01', true);
    res := res || 'T1 ECHEC: insertion acceptee | ';
  exception when others then res := res || 'T1 OK refuse ' || sqlstate || ' | ';
  end;
  -- T1b : même tentative via la fonction officielle create_my_restaurant
  begin
    select to_jsonb(f) into v from create_my_restaurant(p_name => 'AUDIT', p_slug => 'audit-' || substr(md5(random()::text), 1, 8),
      p_plan => 'pro', p_subscription_status => 'active', p_current_period_end => '2099-01-01') f;
    res := res || 'T1b statut=' || (v->>'subscription_status') || ' fin_periode=' || coalesce(v->>'current_period_end', 'null')
       || ' essai_jours=' || round(extract(epoch from ((v->>'trial_ends_at')::timestamptz - now())) / 86400) || ' | ';
  exception when others then res := res || 'T1b erreur ' || sqlstate || ' ' || left(sqlerrm, 80) || ' | ';
  end;
  reset role;

  -- T2 : propriétaire → modifier lui-même son abonnement / passer au forfait supérieur
  perform set_config('request.jwt.claims', json_build_object('sub', a.owner_id, 'role', 'authenticated')::text, true);
  set local role authenticated;
  begin
    update restaurants set subscription_status = 'active', current_period_end = '2099-01-01' where id = a.id;
    res := res || 'T2 ECHEC: abonnement modifie | ';
  exception when others then res := res || 'T2 OK refuse ' || sqlstate || ' | ';
  end;
  begin
    update restaurants set plan = 'pro' where id = a.id;
    get diagnostics n = row_count; res := res || 'T2b ECHEC: forfait superieur accepte (' || n || ') | ';
  exception when others then res := res || 'T2b OK forfait superieur refuse ' || sqlstate || ' | ';
  end;
  reset role;

  -- T3 : employé Cuisine → se nommer Administrateur ; modifier un autre employé
  perform set_config('request.jwt.claims', json_build_object('sub', c.user_id, 'role', 'authenticated')::text, true);
  set local role authenticated;
  begin
    update staff set role = 'Administrateur' where id = c.id; get diagnostics n = row_count;
    res := res || case when n = 0 then 'T3 OK 0 ligne (non autorise) | ' else 'T3 ECHEC: promotion acceptee | ' end;
  exception when others then res := res || 'T3 OK refuse ' || sqlstate || ' | ';
  end;
  begin
    update staff set permissions = '["orders","payments","staff","settings"]'::jsonb where id = c.id; get diagnostics n = row_count;
    res := res || case when n = 0 then 'T3b OK permissions propres 0 ligne | ' else 'T3b ECHEC | ' end;
  exception when others then res := res || 'T3b OK refuse ' || sqlstate || ' | ';
  end;
  begin
    update staff set role = 'Cuisine' where id = s_auth; get diagnostics n = row_count;
    res := res || case when n = 0 then 'T3c OK autre employe 0 ligne | ' else 'T3c ECHEC | ' end;
  exception when others then res := res || 'T3c OK refuse ' || sqlstate || ' | ';
  end;

  -- T4 / T5 : employé Cuisine → liens Wave et Orange Money
  begin
    update restaurants set payment_toggles = coalesce(payment_toggles, '{}'::jsonb) || '{"wave_link":"https://pay.wave.com/m/audit"}'::jsonb where id = c.restaurant_id;
    get diagnostics n = row_count; res := res || 'T4 ECHEC: Wave modifie (' || n || ') | ';
  exception when others then res := res || 'T4 OK Wave refuse ' || sqlstate || ' | ';
  end;
  begin
    update restaurants set payment_toggles = coalesce(payment_toggles, '{}'::jsonb) || '{"orange_money_link":"https://om.audit/x"}'::jsonb where id = c.restaurant_id;
    get diagnostics n = row_count; res := res || 'T5 ECHEC: Orange Money modifie (' || n || ') | ';
  exception when others then res := res || 'T5 OK Orange Money refuse ' || sqlstate || ' | ';
  end;
  -- T6a : ce que Cuisine a le droit de faire (statut de commande ; enregistrement général sans changer les paiements)
  begin
    update orders set status = status where restaurant_id = c.restaurant_id; get diagnostics n = row_count;
    res := res || 'T6a OK commandes modifiables (' || n || ' lignes) | ';
  exception when others then res := res || 'T6a ECHEC ' || sqlstate || ' | ';
  end;
  begin
    update restaurants set name = name, payment_toggles = payment_toggles, address = address where id = c.restaurant_id; get diagnostics n = row_count;
    res := res || 'T6b enregistrement general sans changement de paiement: ' || n || ' ligne | ';
  exception when others then res := res || 'T6b ECHEC ' || sqlstate || ' ' || left(sqlerrm, 60) || ' | ';
  end;
  begin
    update restaurants set order_notification_channel = 'email' where id = c.restaurant_id;
    res := res || 'T6c ECHEC canal de reception modifie par Cuisine | ';
  exception when others then res := res || 'T6c OK canal reception refuse a Cuisine ' || sqlstate || ' | ';
  end;
  reset role;

  -- T6d : employé autorisé (section payments) → lien Wave
  perform set_config('request.jwt.claims', json_build_object('sub', u_auth, 'role', 'authenticated')::text, true);
  set local role authenticated;
  begin
    update restaurants set payment_toggles = coalesce(payment_toggles, '{}'::jsonb) || '{"wave_link":"https://pay.wave.com/m/audit-ok"}'::jsonb where id = c.restaurant_id;
    get diagnostics n = row_count; res := res || 'T6d employe autorise Wave: ' || n || ' ligne | ';
  exception when others then res := res || 'T6d ECHEC ' || sqlstate || ' ' || left(sqlerrm, 60) || ' | ';
  end;
  reset role;

  -- Administrateur (employé) : paiements autorisés ; nommer un administrateur refusé
  if adm.id is not null then
    perform set_config('request.jwt.claims', json_build_object('sub', adm.user_id, 'role', 'authenticated')::text, true);
    set local role authenticated;
    begin
      update restaurants set payment_toggles = coalesce(payment_toggles, '{}'::jsonb) || '{"wave_link":"https://pay.wave.com/m/admin"}'::jsonb where id = adm.restaurant_id;
      get diagnostics n = row_count; res := res || 'T6e administrateur Wave: ' || n || ' ligne | ';
    exception when others then res := res || 'T6e ECHEC ' || sqlstate || ' | ';
    end;
    begin
      update staff set role = 'Administrateur' where id = s_auth and restaurant_id = adm.restaurant_id; get diagnostics n = row_count;
      res := res || case when n = 0 then 'T6f nommer admin: 0 ligne (autre restaurant) | ' else 'T6f ECHEC admin a nomme un admin | ' end;
    exception when others then res := res || 'T6f OK seul le proprietaire nomme un admin ' || sqlstate || ' | ';
    end;
    reset role;
  end if;

  -- T7 : propriétaire du restaurant de l'employé → paiements, réception, personnel
  perform set_config('request.jwt.claims', json_build_object('sub', c.resto_owner, 'role', 'authenticated')::text, true);
  set local role authenticated;
  begin
    update restaurants set payment_toggles = coalesce(payment_toggles, '{}'::jsonb) || '{"orange_money_link":"https://om.audit/proprio"}'::jsonb,
      order_notification_channel = order_notification_channel, phone = phone where id = c.restaurant_id;
    get diagnostics n = row_count; res := res || 'T7a proprietaire paiements: ' || n || ' ligne | ';
  exception when others then res := res || 'T7a ECHEC ' || sqlstate || ' ' || left(sqlerrm, 60) || ' | ';
  end;
  begin
    update staff set role = 'Gestionnaire', permissions = '["products","inventory"]'::jsonb where id = s_auth; get diagnostics n = row_count;
    res := res || 'T7b proprietaire modifie un employe: ' || n || ' | ';
    update staff set role = 'Administrateur' where id = s_auth; get diagnostics n = row_count;
    res := res || 'T7c proprietaire nomme un admin: ' || n || ' | ';
    delete from staff where id = s_auth; get diagnostics n = row_count;
    res := res || 'T7d proprietaire supprime un employe: ' || n || ' | ';
  exception when others then res := res || 'T7bcd ECHEC ' || sqlstate || ' ' || left(sqlerrm, 80) || ' | ';
  end;
  reset role;

  -- T8 : PayTech — finalisation contrôlée (ce qu'appelle paytech-webhook après signature vérifiée)
  insert into payments (restaurant_id, ref_command, amount, billing_cycle, status, plan)
    values (a.id, 'starter_auditannule_' || substr(md5(random()::text), 1, 10), 3000, 'monthly', 'pending', 'starter')
    returning ref_command into pay;
  perform set_config('request.jwt.claims', json_build_object('sub', a.owner_id, 'role', 'authenticated')::text, true);
  set local role authenticated;
  begin
    perform tr_finalize_subscription_payment(pay.ref_command, 3000);
    res := res || 'T8a ECHEC: un utilisateur peut confirmer un paiement | ';
  exception when others then res := res || 'T8a OK utilisateur ne peut pas confirmer ' || sqlstate || ' | ';
  end;
  reset role;
  set local role service_role;
  begin
    v := tr_finalize_subscription_payment(pay.ref_command, 2999);
    res := res || 'T8b ECHEC mauvais montant accepte | ';
  exception when others then res := res || 'T8b OK mauvais montant refuse (' || left(sqlerrm, 30) || ') | ';
  end;
  v := tr_finalize_subscription_payment(pay.ref_command, 3000);
  res := res || 'T8c paiement confirme: deja=' || (v->>'already_confirmed') || ' plan=' || (v->>'plan')
     || ' prolongation_jours=' || round(extract(epoch from ((v->>'current_period_end')::timestamptz - a.current_period_end)) / 86400) || ' | ';
  v := tr_finalize_subscription_payment(pay.ref_command, 3000);
  res := res || 'T8d second IPN: deja_confirme=' || (v->>'already_confirmed') || ' | ';
  reset role;

  -- Non-régression : vitrine (anon), commande publique, enregistrement du propriétaire
  set local role anon;
  select count(*) into n from restaurants where slug = 'pape-diop-2';
  res := res || 'R1 vitrine anon: ' || n || ' | ';
  begin
    select to_jsonb(o) into v from save_public_order_idem(a.id, jsonb_build_object('id', 'local-audit', 'num', '1', 'client', 'Audit', 'phone', '+221700000000',
      'type', 'À emporter', 'orderType', 'pickup', 'items', jsonb_build_array(jsonb_build_object('productId', '9ff67597-333b-4b88-b31c-2b31a703aba2', 'name', 'café touba', 'price', 500, 'qty', 1)),
      'subtotal', 500, 'deliveryFee', 0, 'total', 500, 'pay', 'cash', 'status', 'new', 'restaurant_id', a.id), 'auditannule' || substr(md5(random()::text), 1, 20)) o;
    res := res || 'R2 commande publique: num=' || coalesce(v->>'num', '?') || ' | ';
  exception when others then res := res || 'R2 ECHEC ' || sqlstate || ' ' || left(sqlerrm, 60) || ' | ';
  end;
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', a.owner_id, 'role', 'authenticated')::text, true);
  set local role authenticated;
  begin
    update restaurants set name = name, phone = phone, payment_toggles = payment_toggles, is_published = is_published, hours = hours where id = a.id;
    get diagnostics n = row_count; res := res || 'R3 enregistrement proprietaire: ' || n || ' | ';
  exception when others then res := res || 'R3 ECHEC ' || sqlstate || ' | ';
  end;
  select count(*) into n from staff; res := res || 'R4 lecture personnel (proprietaire Pape Diop): ' || n || ' | ';
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', c.user_id, 'role', 'authenticated')::text, true);
  set local role authenticated;
  select count(*) into n from staff; res := res || 'R5 lecture personnel (Cuisine): ' || n || ' | ';
  select count(*) into n from restaurant_order_whatsapp_recipients; res := res || 'R6 Cuisine lit destinataires WhatsApp: ' || n || ' | ';
  begin
    insert into restaurant_order_whatsapp_recipients (restaurant_id, phone, position, is_active) values (c.restaurant_id, '+221700000001', 3, true);
    res := res || 'R7 ECHEC Cuisine ajoute un destinataire WhatsApp | ';
  exception when others then res := res || 'R7 OK Cuisine ne peut pas rediriger les notifications ' || sqlstate || ' | ';
  end;
  reset role;
  -- Fixtures : restaurant de test Pape Diop (propriétaire), employé Cuisine, employé créé avec « settings ».
  select * into a from restaurants where slug = 'pape-diop-2';
  select s.*, r.owner_id as resto_owner into c from staff s join restaurants r on r.id = s.restaurant_id
    where s.role = 'Cuisine' and s.status = 'Actif' and s.user_id is not null limit 1;
  select u.id into u_auth from auth.users u
    where not exists (select 1 from restaurants x where x.owner_id = u.id)
      and not exists (select 1 from staff x where x.user_id = u.id)
      and not exists (select 1 from ambassador_profiles x where x.user_id = u.id)
    order by u.created_at limit 1;
  insert into staff (restaurant_id, user_id, name, email, role, permissions, status, code)
    values (c.restaurant_id, u_auth, 'Test param', 'param@invalid.test', 'Gestionnaire', '["overview","orders","settings"]'::jsonb, 'Actif', 'TR-AUDIT8')
    returning id into s_auth;

  select slug into res_tmp from restaurants where id <> a.id and slug is not null order by created_at limit 1;
  -- E1 : propriétaire — enregistrement général complet tel que l'envoie désormais le gestionnaire
  perform set_config('request.jwt.claims', json_build_object('sub', a.owner_id, 'role', 'authenticated')::text, true);
  set local role authenticated;
  begin
    update restaurants set name = a.name, type = a.type, logo_data_url = a.logo_data_url, cover_data_url = a.cover_data_url,
      primary_color = '#123456', secondary_color = a.secondary_color, text_color = a.text_color, address = 'Adresse test',
      city = 'Dakar', phone = a.phone, hours = a.hours, delivery = a.delivery, social = a.social,
      payment_toggles = a.payment_toggles, show_map = a.show_map, maps_link = a.maps_link,
      notifications_enabled = a.notifications_enabled, plan = a.plan, is_published = a.is_published
      where id = a.id;
    get diagnostics n = row_count; res := res || 'E1 proprietaire enregistrement general: ' || n || ' | ';
  exception when others then res := res || 'E1 ECHEC ' || sqlstate || ' ' || left(sqlerrm, 80) || ' | ';
  end;
  -- E1b : ancien envoi (avec slug / hero_title) — confirme la cause du bug d'origine
  begin
    update restaurants set name = a.name, slug = a.slug, hero_title = 'x' where id = a.id;
    res := res || 'E1b ancien envoi accepte | ';
  exception when others then res := res || 'E1b ancien envoi refuse ' || sqlstate || ' (cause du bug) | ';
  end;
  -- E2 : propriétaire — adresse + textes d'accueil via la fonction dédiée
  begin
    v := tr_enregistrer_identite_restaurant(a.id, 'pape-diop-test-annule', 'Bienvenue chez Pape', 'Cuisine sénégalaise');
    res := res || 'E2 identite: ' || (v->>'modifie') || ' | ';
  exception when others then res := res || 'E2 ECHEC ' || sqlstate || ' ' || left(sqlerrm, 80) || ' | ';
  end;
  -- E3 : rien ne change → aucune écriture
  begin v := tr_enregistrer_identite_restaurant(a.id, 'pape-diop-test-annule', 'Bienvenue chez Pape', 'Cuisine sénégalaise');
    res := res || 'E3 sans changement modifie=' || (v->>'modifie') || ' | ';
  exception when others then res := res || 'E3 ECHEC ' || sqlstate || ' | '; end;
  -- E4 : adresse déjà prise / réservée / invalide
  begin perform tr_enregistrer_identite_restaurant(a.id, res_tmp, null, null);
    res := res || 'E4a ECHEC doublon accepte | ';
  exception when others then res := res || 'E4a doublon refuse ' || sqlstate || ' | '; end;
  begin perform tr_enregistrer_identite_restaurant(a.id, 'admin', null, null); res := res || 'E4b ECHEC reserve accepte | ';
  exception when others then res := res || 'E4b reserve refuse ' || sqlstate || ' | '; end;
  begin perform tr_enregistrer_identite_restaurant(a.id, 'Pas Valide!', null, null); res := res || 'E4c ECHEC invalide accepte | ';
  exception when others then res := res || 'E4c invalide refuse ' || sqlstate || ' | '; end;
  reset role;

  -- E5 : employé Cuisine (sans « settings ») — fonction dédiée refusée, autre restaurant refusé
  perform set_config('request.jwt.claims', json_build_object('sub', c.user_id, 'role', 'authenticated')::text, true);
  set local role authenticated;
  begin perform tr_enregistrer_identite_restaurant(c.restaurant_id, 'cuisine-pirate', 'x', 'y'); res := res || 'E5 ECHEC cuisine acceptee | ';
  exception when others then res := res || 'E5 cuisine refusee ' || sqlstate || ' | '; end;
  begin perform tr_enregistrer_identite_restaurant(a.id, 'autre-resto', 'x', 'y'); res := res || 'E5b ECHEC autre restaurant | ';
  exception when others then res := res || 'E5b autre restaurant refuse ' || sqlstate || ' | '; end;
  reset role;

  -- E6 : employé Gestionnaire avec « settings » — textes d'accueil OK ; formule et paiements refusés
  perform set_config('request.jwt.claims', json_build_object('sub', u_auth, 'role', 'authenticated')::text, true);
  set local role authenticated;
  begin v := tr_enregistrer_identite_restaurant(c.restaurant_id, null, 'Titre par employe', null);
    res := res || 'E6 employe settings textes: ' || (v->>'modifie') || ' | ';
  exception when others then res := res || 'E6 ECHEC ' || sqlstate || ' ' || left(sqlerrm, 60) || ' | '; end;
  begin update restaurants set address = 'Adresse employe', hours = hours where id = c.restaurant_id;
    get diagnostics n = row_count; res := res || 'E6b employe settings parametres ordinaires: ' || n || ' | ';
  exception when others then res := res || 'E6b ECHEC ' || sqlstate || ' ' || left(sqlerrm, 60) || ' | '; end;
  begin update restaurants set plan = case when plan = 'pro' then 'starter' else 'pro' end where id = c.restaurant_id;
    res := res || 'E6c ECHEC formule changee par employe | ';
  exception when others then res := res || 'E6c formule refusee ' || sqlstate || ' | '; end;
  begin update restaurants set payment_toggles = jsonb_set(coalesce(payment_toggles,'{}'), '{wave_link}', '"https://pirate.example"') where id = c.restaurant_id;
    res := res || 'E6d ECHEC paiements changes | ';
  exception when others then res := res || 'E6d paiements refuses ' || sqlstate || ' | '; end;
  reset role;

  -- E7 : anonyme
  set local role anon;
  begin perform tr_enregistrer_identite_restaurant(a.id, 'anon', null, null); res := res || 'E7 ECHEC anonyme | ';
  exception when others then res := res || 'E7 anonyme refuse ' || sqlstate || ' | '; end;
  reset role;
  select * into a from restaurants where slug = 'pape-diop-2';
  select s.*, r.owner_id as resto_owner into c from staff s join restaurants r on r.id = s.restaurant_id
    where s.role = 'Cuisine' and s.status = 'Actif' and s.user_id is not null limit 1;
  select user_id into id_tmp from tr_admins_plateforme order by ajoute_le limit 1;
  select count(*) into k from tr_admins_plateforme;
  -- Propriétaire ordinaire (jamais un compte administrateur de la plateforme)
  select r.* into adm from restaurants r where r.owner_id not in (select user_id from tr_admins_plateforme)
    and r.slug is not null order by r.created_at desc limit 1;
  select name, price into pay from products where restaurant_id = a.id and coalesce(price, 0) > 0 limit 1;
  res := res || 'admins_plateforme=' || k || ' proprietaire_ordinaire_admin=' || (adm.owner_id in (select user_id from tr_admins_plateforme)) || ' | ';
  select u.id into u_new from auth.users u
    where not exists (select 1 from restaurants x where x.owner_id = u.id)
      and not exists (select 1 from staff x where x.user_id = u.id)
      and not exists (select 1 from ambassador_profiles x where x.user_id = u.id)
      and u.email_confirmed_at is not null
    order by u.created_at limit 1;

  -- P1/P2 : un restaurant (propriétaire) et un employé ne peuvent ni lire ni modifier les réglages globaux
  perform set_config('request.jwt.claims', json_build_object('sub', adm.owner_id, 'role', 'authenticated')::text, true);
  set local role authenticated;
  begin perform tr_admin_pa_reglages(); res := res || 'P1 ECHEC proprietaire lit | ';
  exception when others then res := res || 'P1 proprietaire refuse ' || sqlstate || ' | '; end;
  begin perform tr_admin_pa_enregistrer_canal('whatsapp', '{"etat_force":"aucun","disponible":true,"fournisseur_pret":true}', 'tous');
    res := res || 'P1b ECHEC proprietaire modifie | ';
  exception when others then res := res || 'P1b proprietaire modif refusee ' || sqlstate || ' | '; end;
  begin select count(*) into n from tr_journal_plateforme; res := res || 'P1c ECHEC journal lisible | ';
  exception when others then res := res || 'P1c journal refuse ' || sqlstate || ' | '; end;
  begin update tr_canaux_plateforme set etat_force = 'aucun'; res := res || 'P1d ECHEC table modifiable | ';
  exception when others then res := res || 'P1d table refusee ' || sqlstate || ' | '; end;
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', c.user_id, 'role', 'authenticated')::text, true);
  set local role authenticated;
  begin perform tr_admin_pa_enregistrer_fonctionnalite('paiement_wave', '{"autorisee":false}', 'tous'); res := res || 'P2 ECHEC employe | ';
  exception when others then res := res || 'P2 employe refuse ' || sqlstate || ' | '; end;
  reset role;
  set local role anon;
  begin perform tr_admin_pa_reglages(); res := res || 'P2b ECHEC anonyme | ';
  exception when others then res := res || 'P2b anonyme refuse ' || sqlstate || ' | '; end;
  -- La fonction publique ne livre que l'état effectif et les messages
  v := tr_parametres_publics();
  res := res || 'P2c public: whatsapp utilisable=' || (select (x->>'utilisable') from jsonb_array_elements(v->'canaux') x where x->>'canal' = 'whatsapp')
         || ' email utilisable=' || (select (x->>'utilisable') from jsonb_array_elements(v->'canaux') x where x->>'canal' = 'email') || ' | ';
  reset role;

  -- P3 : l'administrateur désactive WhatsApp pour toute la plateforme et l'applique aux existants
  select count(*) into k from restaurants where order_notification_channel = 'whatsapp';
  perform set_config('request.jwt.claims', json_build_object('sub', id_tmp, 'role', 'authenticated')::text, true);
  set local role authenticated;
  v := tr_admin_pa_reglages();
  res := res || 'P3a admin lit ' || jsonb_array_length(v->'canaux') || ' canaux, ' || jsonb_array_length(v->'fonctionnalites') || ' fonctionnalites | ';
  v := tr_admin_pa_enregistrer_canal('whatsapp', jsonb_build_object('etat_force', 'desactive',
         'messages', jsonb_build_object('desactive_global', 'MESSAGE PERSONNALISE : WhatsApp revient bientot.')), 'tous');
  res := res || 'P3 whatsapp desactive: avant=' || k || ' bascules=' || (v->>'restaurants_bascules') || ' vers ' || coalesce(v->>'canal_de_repli','aucun')
         || ' adresses_completees=' || (v->>'adresses_completees') || ' envois_annules=' || (v->>'envois_annules') || ' | ';
  reset role;
  select count(*) into n from restaurants where order_notification_channel = 'whatsapp';
  res := res || 'P3b restaurants encore sur whatsapp=' || n || ' | ';

  -- P4 : un restaurant ne peut pas contourner (requête directe du navigateur)
  perform set_config('request.jwt.claims', json_build_object('sub', adm.owner_id, 'role', 'authenticated')::text, true);
  set local role authenticated;
  begin update restaurants set order_notification_channel = 'whatsapp' where id = adm.id;
    res := res || 'P4 ECHEC reactivation acceptee | ';
  exception when others then res := res || 'P4 reactivation refusee ' || sqlstate || ' msg="' || sqlerrm || '" | '; end;
  reset role;
  -- P4b : même un envoi côté serveur est bloqué
  begin insert into order_notification_deliveries (order_id, recipient_id, channel, status)
          select o.id, w.id, 'whatsapp', 'pending' from orders o join restaurant_order_whatsapp_recipients w on w.restaurant_id = o.restaurant_id limit 1;
    res := res || 'P4b ECHEC envoi serveur accepte | ';
  exception when others then res := res || 'P4b envoi serveur bloque ' || sqlstate || ' | '; end;

  -- P5 : l'e-mail reste disponible et modifiable
  perform set_config('request.jwt.claims', json_build_object('sub', adm.owner_id, 'role', 'authenticated')::text, true);
  set local role authenticated;
  begin update restaurants set order_notification_channel = 'email' where id = adm.id; get diagnostics n = row_count;
    res := res || 'P5 email choisi: ' || n || ' | ';
  exception when others then res := res || 'P5 ECHEC ' || sqlstate || ' ' || left(sqlerrm, 60) || ' | '; end;
  reset role;

  -- P6 : canal par défaut des nouveaux restaurants (e-mail activé par défaut)
  perform set_config('request.jwt.claims', json_build_object('sub', u_new, 'role', 'authenticated')::text, true);
  set local role authenticated;
  begin
    select to_jsonb(f) into v from create_my_restaurant(p_name => 'AUDIT DEFAUT', p_plan => 'free', p_slug => 'audit-defaut-' || substr(md5(random()::text), 1, 6)) f;
    res := res || 'P6 nouveau restaurant: canal=' || coalesce(v->>'order_notification_channel', 'aucun')
           || ' adresse=' || case when coalesce(v->>'order_notification_email', '') <> '' then 'renseignee' else 'vide' end
           || ' wave=' || coalesce(v->'payment_toggles'->>'wave', '?') || ' | ';
  exception when others then res := res || 'P6 ECHEC ' || sqlstate || ' ' || left(sqlerrm, 80) || ' | '; end;
  reset role;

  -- P7 : verrouiller un bouton (Wave désactivé pour la plateforme)
  select count(*) into k from restaurants where coalesce((payment_toggles->>'wave')::boolean, false);
  perform set_config('request.jwt.claims', json_build_object('sub', id_tmp, 'role', 'authenticated')::text, true);
  set local role authenticated;
  v := tr_admin_pa_impact_fonctionnalite('paiement_wave');
  res := res || 'P7a impact affiche: ' || (v->>'restaurants_utilisant') || '/' || (v->>'restaurants_total') || ' | ';
  v := tr_admin_pa_enregistrer_fonctionnalite('paiement_wave', '{"autorisee":false,"message":"Wave suspendu par TerangaResto."}', 'tous');
  res := res || 'P7 wave verrouille: utilisaient=' || k || ' mis_en_conformite=' || (v->>'restaurants_mis_en_conformite') || ' | ';
  begin perform tr_admin_pa_enregistrer_fonctionnalite('paiement_wave', '{"etat_force":"active"}', 'tous');
    res := res || 'P7x ECHEC forcage actif paiement accepte | ';
  exception when others then res := res || 'P7x forcage actif paiement refuse ' || sqlstate || ' | '; end;
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', adm.owner_id, 'role', 'authenticated')::text, true);
  set local role authenticated;
  begin update restaurants set payment_toggles = jsonb_set(coalesce(payment_toggles, '{}'), '{wave}', 'true') where id = adm.id;
    res := res || 'P7b ECHEC wave reactive | ';
  exception when others then res := res || 'P7b wave refuse msg="' || sqlerrm || '" | '; end;
  reset role;
  set local role anon;
  begin perform save_public_order_idem(a.id, jsonb_build_object('client','Client Test','phone','+221770000000','type','pickup',
        'items',jsonb_build_array(jsonb_build_object('name',pay.name,'qty',1,'price',pay.price)),'total',pay.price,'pay','wave'), gen_random_uuid()::text);
    res := res || 'P7c ECHEC commande wave acceptee | ';
  exception when others then res := res || 'P7c commande wave refusee ' || sqlstate || ' msg="' || left(sqlerrm, 70) || '" | '; end;
  begin perform save_public_order_idem(a.id, jsonb_build_object('client','Client Test','phone','+221770000000','type','pickup',
        'items',jsonb_build_array(jsonb_build_object('name',pay.name,'qty',1,'price',pay.price)),'total',pay.price,'pay','cash'), gen_random_uuid()::text);
    res := res || 'P7d commande especes acceptee | ';
  exception when others then res := res || 'P7d commande especes: ' || sqlstate || ' ' || left(sqlerrm, 70) || ' | '; end;
  reset role;

  -- P8 : messages personnalisés visibles côté restaurant
  set local role anon;
  v := tr_parametres_publics();
  res := res || 'P8 message whatsapp="' || (select x->>'message' from jsonb_array_elements(v->'canaux') x where x->>'canal' = 'whatsapp')
         || '" wave="' || (select x->>'message' from jsonb_array_elements(v->'fonctionnalites') x where x->>'cle' = 'paiement_wave') || '" | ';
  reset role;

  -- Journal : entrées créées, inaltérables
  select count(*) into n from tr_journal_plateforme;
  res := res || 'J1 journal: ' || n || ' entrees (' || (select string_agg(distinct categorie, ',') from tr_journal_plateforme) || ') | ';
  begin delete from tr_journal_plateforme; res := res || 'J2 ECHEC journal efface | ';
  exception when others then res := res || 'J2 journal inalterable ' || sqlstate || ' | '; end;
  perform set_config('request.jwt.claims', json_build_object('sub', id_tmp, 'role', 'authenticated')::text, true);
  set local role authenticated;
  v := tr_admin_pa_journal(1, null, null);
  res := res || 'J3 admin lit journal: total=' || (v->>'total') || ' | ';
  reset role;
  select user_id into id_tmp from tr_admins_plateforme order by ajoute_le limit 1;
  select r.* into adm from restaurants r where r.owner_id not in (select user_id from tr_admins_plateforme) order by r.created_at desc limit 1;
  -- M0 : sans modèle actif, la fonction d'envoi garde son contenu intégré
  v := tr_rendre_modele('abonnement_j5', '{"nom_restaurant":"X"}');
  res := res || 'M0 sans modele actif: modele_actif=' || (v->>'modele_actif') || ' | ';
  -- M1 : un restaurant ne peut pas gérer les modèles
  perform set_config('request.jwt.claims', json_build_object('sub', adm.owner_id, 'role', 'authenticated')::text, true);
  set local role authenticated;
  begin perform tr_admin_modeles_liste(); res := res || 'M1 ECHEC liste | '; exception when others then res := res || 'M1 restaurant refuse ' || sqlstate || ' | '; end;
  begin perform tr_rendre_modele('abonnement_j5', '{}'); res := res || 'M1b ECHEC rendu | '; exception when others then res := res || 'M1b rendu refuse ' || sqlstate || ' | '; end;
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', id_tmp, 'role', 'authenticated')::text, true);
  set local role authenticated;
  v := tr_admin_modeles_liste();
  res := res || 'M2 types=' || jsonb_array_length(v->'types') || ' | ';
  -- M3 : variable inconnue refusée ; script refusé
  begin perform tr_admin_modele_enregistrer(null, 'abonnement_j5', 'Mauvais', 'Bonjour {{inconnue}}', '<p>Bonjour {{nom_restaurant}}, test de contenu.</p>');
    res := res || 'M3 ECHEC variable inconnue acceptee | ';
  exception when others then res := res || 'M3 variable inconnue refusee: ' || left(sqlerrm, 70) || ' | '; end;
  begin perform tr_admin_modele_enregistrer(null, 'abonnement_j5', 'Script', 'Objet', '<p>Bonjour</p><script>alert(1)</script>');
    res := res || 'M3b ECHEC script accepte | ';
  exception when others then res := res || 'M3b script refuse | '; end;
  -- M4 : création, aperçu avec données de démonstration, activation
  v := tr_admin_modele_enregistrer(null, 'abonnement_j5', 'J-5 Décembre',
        'Plus que {{jours_restants}} jours pour {{nom_restaurant}}',
        '<h1 style="color:#0F1830">Bonjour {{nom_restaurant}}</h1><p>Votre forfait {{nom_forfait}} expire le {{date_expiration}}. <a href="{{lien_renouvellement}}">Renouveler</a></p>');
  id_tmp := (v->'modele'->>'id')::uuid;
  j := tr_admin_modele_apercu(id_tmp);
  res := res || 'M4 apercu sujet="' || (j->>'sujet') || '" | ';
  v := tr_admin_modele_activer(id_tmp);
  res := res || 'M5 active=' || (v->>'ok') || ' | ';
  reset role;
  -- M6 : le PROCHAIN rappel J-5 (rendu serveur, rôle service) utilise le modèle actif ; valeurs échappées
  perform set_config('request.jwt.claims', json_build_object('role', 'service_role')::text, true);
  v := tr_rendre_modele('abonnement_j5', jsonb_build_object('nom_restaurant', 'Chez <b>Awa</b>', 'jours_restants', '5', 'nom_forfait', 'Premium',
         'date_expiration', '05/12/2026', 'lien_renouvellement', 'https://www.terangaresto.com/'));
  res := res || 'M6 rappel J-5: modele_actif=' || (v->>'modele_actif') || ' sujet="' || (v->>'sujet') || '" html_echappe=' || ((v->>'html') like '%Chez &lt;b&gt;Awa&lt;/b&gt;%') || ' | ';
  -- M7 : modification → nouvelle version ; retour à la version 1
  perform set_config('request.jwt.claims', json_build_object('sub', (select user_id from tr_admins_plateforme order by ajoute_le limit 1), 'role', 'authenticated')::text, true);
  set local role authenticated;
  v := tr_admin_modele_enregistrer(id_tmp, null, 'J-5 Décembre', 'NOUVEL OBJET {{nom_restaurant}}', '<p>Version 2 pour {{nom_restaurant}}.</p>');
  res := res || 'M7 version=' || (v->'modele'->>'version') || ' | ';
  j := tr_admin_modele_lire(id_tmp);
  v := tr_admin_modele_restaurer_version((select (x->>'id')::bigint from jsonb_array_elements(j->'versions') x where x->>'action' = 'creation'));
  res := res || 'M7b restauration depuis v' || (v->>'restaure_depuis_version') || ' -> version ' || (v->'modele'->>'version') || ' | ';
  -- M8 : rappels de domaine — même mécanisme
  v := tr_admin_modele_enregistrer(null, 'domaine_bientot_expire', 'Domaine J-7', 'Votre domaine {{nom_domaine}} expire bientôt', '<p>Le domaine {{nom_domaine}} expire le {{date_expiration}}.</p>');
  perform tr_admin_modele_activer((v->'modele'->>'id')::uuid);
  -- M9 : archiver le modèle actif est refusé ; dupliquer fonctionne
  begin perform tr_admin_modele_archiver(id_tmp); res := res || 'M9 ECHEC archive actif | ';
  exception when others then res := res || 'M9 archivage du modele actif refuse | '; end;
  v := tr_admin_modele_dupliquer(id_tmp);
  res := res || 'M9b copie statut=' || (v->'modele'->>'statut') || ' | ';
  reset role;
  perform set_config('request.jwt.claims', json_build_object('role', 'service_role')::text, true);
  v := tr_rendre_modele('domaine_bientot_expire', '{"nom_domaine":"chezawa.sn","date_expiration":"15/01/2027"}');
  res := res || 'M8 rappel domaine: sujet="' || (v->>'sujet') || '" | ';
  v := tr_rendre_modele('abonnement_j5', '{"nom_restaurant":"Chez Awa"}');
  res := res || 'M10 J-5 apres restauration: sujet="' || (v->>'sujet') || '" (variable absente retiree) | ';
  select count(*) into n from tr_journal_plateforme where categorie = 'modele_email';
  res := res || 'M11 journal modeles=' || n || ' | ';
  -- Administrateur de la plateforme + session « récente » simulée (dans la transaction annulée)
  select user_id into id_tmp from tr_admins_plateforme order by ajoute_le limit 1;
  insert into auth.sessions (id, user_id, created_at, updated_at) values (gen_random_uuid(), id_tmp, now(), now()) returning id into u_new;
  -- Totaux commerciaux avant
  select count(*), coalesce(sum(total), 0) into k, res_tmp from orders;
  res := res || 'AVANT commandes=' || k || ' ventes=' || res_tmp || ' restaurants=' || (select count(*) from restaurants) || ' | ';

  -- Trois restaurants de TEST créés dans la transaction (avec propriétaire, données liées et une image)
  ids := '{}';
  for n in 1..3 loop
    insert into auth.users (instance_id, id, aud, role, email, email_confirmed_at, created_at, updated_at, raw_app_meta_data, raw_user_meta_data)
      values ('00000000-0000-0000-0000-000000000000', gen_random_uuid(), 'authenticated', 'authenticated',
              'proprio-test-' || n || '@invalid.test', now(), now(), now(), '{}', '{}') returning id into u_auth;
    insert into restaurants (owner_id, name, slug, plan, is_published, payment_toggles, delivery)
      values (u_auth, 'TEST SUPPRESSION ' || n, 'test-suppression-' || n || '-' || substr(md5(random()::text), 1, 6), 'starter', true, '{"cash":true}', '{"enabled":false}')
      returning id into s_auth;
    ids := ids || s_auth;
    insert into categories (restaurant_id, key, label) values (s_auth, 'plats', 'Plats');
    insert into products (restaurant_id, cat, name, price, active, available) values (s_auth, 'Plats', 'Thieb test', 2500, true, true), (s_auth, 'Plats', 'Yassa test', 3000, true, true);
    insert into orders (restaurant_id, num, client, phone, type, items, total, pay, status)
      values (s_auth, 9001, 'Client test', '+221770000001', 'pickup', '[{"name":"Thieb test","qty":2,"price":2500}]', 5000, 'cash', 'completed'),
             (s_auth, 9002, 'Client test', '+221770000001', 'pickup', '[{"name":"Yassa test","qty":1,"price":3000}]', 3000, 'cash', 'new');
    insert into staff (restaurant_id, name, email, role, permissions, status, code) values (s_auth, 'Employé test', 'emp' || n || '@invalid.test', 'Caissier', '["pos","orders"]', 'Actif', 'TR-SUP' || n);
    insert into reviews (restaurant_id, client, rating, comment, is_published) values (s_auth, 'Client test', 5, 'Très bon', true);
    insert into payments (restaurant_id, ref_command, amount, billing_cycle, status, plan, confirmed_at) values (s_auth, 'TEST-SUP-' || n || '-' || substr(md5(random()::text),1,6), 3000, 'monthly', 'confirmed', 'starter', now());
    insert into domain_orders (restaurant_id, domain, years, action, kind, status, customer_price_xof, paid_at) values (s_auth, 'test-sup-' || n || '.invalid', 1, 'register', 'register', 'completed', 15000, now());
    insert into restaurant_order_whatsapp_recipients (restaurant_id, phone) values (s_auth, '+22177000000' || n);
    insert into storage.objects (bucket_id, name, metadata) values ('restaurant-media', s_auth::text || '/cover-test.webp', '{"size":1000}');
  end loop;
  res := res || 'CREES 3 restaurants de test, commandes test=' || (select count(*) from orders where restaurant_id = any (ids)) || ' | ';
  select count(*), coalesce(sum(total), 0) into k, res_tmp from orders;
  res := res || 'AVEC TEST commandes=' || k || ' ventes=' || res_tmp || ' | ';

  -- S1 : un propriétaire ordinaire ne peut ni lister ni supprimer
  perform set_config('request.jwt.claims', json_build_object('sub', u_auth, 'role', 'authenticated')::text, true);
  set local role authenticated;
  begin perform tr_admin_restaurants_gestion(1, null, null, null, null); res := res || 'S1 ECHEC liste accessible | ';
  exception when others then res := res || 'S1 restaurant refuse ' || sqlstate || ' | '; end;
  begin perform tr_admin_suppression_apercu(ids); res := res || 'S1b ECHEC apercu accessible | ';
  exception when others then res := res || 'S1b apercu refuse ' || sqlstate || ' | '; end;
  reset role;

  -- S2 : l'administrateur lit la liste (compteurs) et l'aperçu des 2 premiers restaurants de test
  perform set_config('request.jwt.claims', json_build_object('sub', id_tmp, 'role', 'authenticated', 'session_id', u_new)::text, true);
  set local role authenticated;
  v := tr_admin_restaurants_gestion(1, 'TEST SUPPRESSION', null, null, 'nom');
  res := res || 'S2 liste filtree=' || (v->>'total_filtre') || ' compteurs=' || (v->'compteurs')::text || ' | ';
  j := tr_admin_suppression_apercu(ids[1:2]);
  res := res || 'S3 apercu: phrase="' || (j->>'phrase') || '" elements r1=' || (j->'restaurants'->0->'elements')::text || ' | ';
  -- S4 : la sélection ne peut pas être élargie après l'aperçu (3 au lieu de 2)
  begin perform tr_admin_supprimer_restaurants((j->>'jeton')::uuid, ids, j->>'phrase', true); res := res || 'S4 ECHEC selection elargie | ';
  exception when others then res := res || 'S4 selection elargie refusee: ' || left(sqlerrm, 90) || ' | '; end;
  -- S5 : phrase incorrecte
  begin perform tr_admin_supprimer_restaurants((j->>'jeton')::uuid, ids[1:2], 'SUPPRIMER 3 RESTAURANTS', true); res := res || 'S5 ECHEC phrase | ';
  exception when others then res := res || 'S5 phrase incorrecte refusee: ' || left(sqlerrm, 90) || ' | '; end;
  reset role;
  -- S6 : session ancienne (identité non revérifiée)
  update auth.sessions set created_at = now() - interval '2 hours' where id = u_new;
  perform set_config('request.jwt.claims', json_build_object('sub', id_tmp, 'role', 'authenticated', 'session_id', u_new)::text, true);
  set local role authenticated;
  begin perform tr_admin_supprimer_restaurants((j->>'jeton')::uuid, ids[1:2], j->>'phrase', true); res := res || 'S6 ECHEC sans reverification | ';
  exception when others then res := res || 'S6 reverification exigee: ' || left(sqlerrm, 90) || ' | '; end;
  reset role;
  update auth.sessions set created_at = now() where id = u_new;
  -- S7 : suppression réelle (dans la transaction) des 2 restaurants confirmés
  perform set_config('request.jwt.claims', json_build_object('sub', id_tmp, 'role', 'authenticated', 'session_id', u_new)::text, true);
  set local role authenticated;
  v := tr_admin_supprimer_restaurants((j->>'jeton')::uuid, ids[1:2], j->>'phrase', true);
  res := res || 'S7 suppression: supprimes=' || (v->>'supprimes') || ' echecs=' || (v->>'echecs') || ' fichiers_en_file=' || (v->>'fichiers_en_file')
         || ' comptes=' || (select string_agg(x->>'compte_proprietaire', ',') from jsonb_array_elements(v->'resultats') x) || ' | ';
  -- S8 : jeton déjà utilisé
  begin perform tr_admin_supprimer_restaurants((j->>'jeton')::uuid, ids[1:2], j->>'phrase', true); res := res || 'S8 ECHEC rejeu | ';
  exception when others then res := res || 'S8 rejeu refuse: ' || left(sqlerrm, 90) || ' | '; end;
  reset role;

  -- S9 : plus aucune donnée des 2 restaurants supprimés ; le 3e est intact
  res := res || 'S9 restes: restaurants=' || (select count(*) from restaurants where id = any (ids[1:2]))
    || ' produits=' || (select count(*) from products where restaurant_id = any (ids[1:2]))
    || ' categories=' || (select count(*) from categories where restaurant_id = any (ids[1:2]))
    || ' commandes=' || (select count(*) from orders where restaurant_id = any (ids[1:2]))
    || ' employes=' || (select count(*) from staff where restaurant_id = any (ids[1:2]))
    || ' avis=' || (select count(*) from reviews where restaurant_id = any (ids[1:2]))
    || ' paiements=' || (select count(*) from payments where restaurant_id = any (ids[1:2]))
    || ' domaines=' || (select count(*) from domain_orders where restaurant_id = any (ids[1:2]))
    || ' numeros=' || (select count(*) from restaurant_order_whatsapp_recipients where restaurant_id = any (ids[1:2]))
    || ' comptes_proprietaires=' || (select count(*) from auth.users where email in ('proprio-test-1@invalid.test', 'proprio-test-2@invalid.test'))
    || ' fichiers_en_file=' || (select count(*) from tr_fichiers_a_supprimer where chemin like ids[1]::text || '/%' or chemin like ids[2]::text || '/%')
    || ' archives_comptables=' || (select count(*) from tr_archives_comptables)
    || ' | 3e intact: restaurant=' || (select count(*) from restaurants where id = ids[3])
    || ' commandes=' || (select count(*) from orders where restaurant_id = ids[3]) || ' | ';
  -- S10 : totaux commerciaux recalculés (les ventes des restaurants supprimés ne comptent plus)
  select count(*), coalesce(sum(total), 0) into k, res_tmp from orders;
  res := res || 'S10 APRES commandes=' || k || ' ventes=' || res_tmp || ' | ';
  -- S11 : historique sans données personnelles
  select resultat::text into res_tmp from tr_operations_suppression order by cree_le desc limit 1;
  res := res || 'S11 historique contient nom=' || (res_tmp ilike '%TEST SUPPRESSION%') || ' email=' || (res_tmp ilike '%@invalid%')
         || ' archives contiennent nom=' || exists (select 1 from tr_archives_comptables ac where to_jsonb(ac)::text ilike '%TEST SUPPRESSION%') || ' | ';
  -- S12 : compteur « supprimés »
  perform set_config('request.jwt.claims', json_build_object('sub', id_tmp, 'role', 'authenticated', 'session_id', u_new)::text, true);
  set local role authenticated;
  v := tr_admin_restaurants_gestion(1, null, null, null, null);
  res := res || 'S12 compteur supprimes=' || (v->'compteurs'->>'supprimes') || ' historique=' || jsonb_array_length(v->'historique') || ' | ';
  reset role;
  select user_id into id_tmp from tr_admins_plateforme order by ajoute_le limit 1;
  select r.* into adm from restaurants r where r.owner_id not in (select user_id from tr_admins_plateforme)
    and exists (select 1 from products p where p.restaurant_id = r.id) order by r.created_at desc limit 1;
  select s.*, r.owner_id as resto_owner into c from staff s join restaurants r on r.id = s.restaurant_id
    where s.status = 'Actif' and s.user_id is not null and s.user_id <> r.owner_id limit 1;
  select id into s_auth from products where restaurant_id = adm.id order by created_at limit 1;
  select array_agg(id) into u_new_ids from products where restaurant_id = adm.id;
  -- A1 : l'administrateur ne peut rien ouvrir sans autorisation
  perform set_config('request.jwt.claims', json_build_object('sub', id_tmp, 'role', 'authenticated')::text, true);
  set local role authenticated;
  v := tr_admin_assistance_liste();
  res := res || 'A1 acces actifs avant=' || jsonb_array_length(v->'actifs') || ' | ';
  reset role;
  -- A2 : un employé ne peut pas accorder l'accès ; le propriétaire accorde une LECTURE de 30 min
  perform set_config('request.jwt.claims', json_build_object('sub', c.user_id, 'role', 'authenticated')::text, true);
  set local role authenticated;
  begin perform tr_assistance_accorder(c.restaurant_id, 30, 'modification', array['produits'], 'x'); res := res || 'A2 ECHEC employe accorde | ';
  exception when others then res := res || 'A2 employe refuse ' || sqlstate || ' | '; end;
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', adm.owner_id, 'role', 'authenticated')::text, true);
  set local role authenticated;
  v := tr_assistance_accorder(adm.id, 30, 'lecture', null, 'Je ne trouve pas comment changer mes horaires');
  ids := array[(v->'acces'->>'id')::uuid];
  res := res || 'A3 lecture accordee jusqu''a +' || round(extract(epoch from ((v->'acces'->>'expire_le')::timestamptz - now())) / 60) || ' min | ';
  reset role;
  -- A4 : l'administrateur ouvre en lecture : données de CE restaurant uniquement, paiements masqués
  perform set_config('request.jwt.claims', json_build_object('sub', id_tmp, 'role', 'authenticated')::text, true);
  set local role authenticated;
  v := tr_admin_assistance_ouvrir(ids[1]);
  res := res || 'A4 ouverture: restaurant=' || ((v->'restaurant'->>'id')::uuid = adm.id) || ' produits=' || jsonb_array_length(v->'produits')
         || ' produits_autres_restaurants=' || (select count(*) from jsonb_array_elements(v->'produits') x where not ((x->>'id')::uuid = any (u_new_ids)))
         || ' liens_paiement_visibles=' || ((v->'restaurant')::text like '%wave_link%') || ' | ';
  -- A5 : modification refusée en lecture seule
  begin perform tr_admin_assistance_modifier(ids[1], 'produits', s_auth, '{"prix": 1}'); res := res || 'A5 ECHEC modif en lecture | ';
  exception when others then res := res || 'A5 modification refusee (lecture seule) | '; end;
  reset role;
  -- A6 : le propriétaire autorise la modification des produits seulement
  perform set_config('request.jwt.claims', json_build_object('sub', adm.owner_id, 'role', 'authenticated')::text, true);
  set local role authenticated;
  v := tr_assistance_accorder(adm.id, 120, 'modification', array['produits', 'paiements', 'abonnement'], 'Changer un prix');
  ids := array[(v->'acces'->>'id')::uuid];
  res := res || 'A6 modification accordee domaines=' || (v->'acces'->>'domaines') || ' | ';
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', id_tmp, 'role', 'authenticated')::text, true);
  set local role authenticated;
  v := tr_admin_assistance_modifier(ids[1], 'produits', s_auth, '{"prix": 4321}');
  res := res || 'A7 prix modifie: ' || (v->'avant'->>'price') || ' -> ' || (v->'apres'->>'price') || ' | ';
  begin perform tr_admin_assistance_modifier(ids[1], 'horaires', null, '{"horaires": {}}'); res := res || 'A8 ECHEC horaires hors perimetre | ';
  exception when others then res := res || 'A8 horaires hors perimetre refuse | '; end;
  begin perform tr_admin_assistance_modifier(ids[1], 'paiements', null, '{"wave_link":"https://pirate"}'); res := res || 'A8b ECHEC paiements | ';
  exception when others then res := res || 'A8b paiements refuses | '; end;
  begin perform tr_admin_assistance_modifier(ids[1], 'produits', (select id from products where restaurant_id <> adm.id limit 1), '{"prix": 1}');
    res := res || 'A8c ECHEC produit autre restaurant | ';
  exception when others then res := res || 'A8c produit d''un autre restaurant refuse | '; end;
  reset role;
  -- A9 : expiration automatique
  update tr_acces_assistance set expire_le = now() - interval '1 minute' where id = ids[1];
  perform set_config('request.jwt.claims', json_build_object('sub', id_tmp, 'role', 'authenticated')::text, true);
  set local role authenticated;
  begin perform tr_admin_assistance_ouvrir(ids[1]); res := res || 'A9 ECHEC acces expire ouvert | ';
  exception when others then res := res || 'A9 acces expire refuse | '; end;
  reset role;
  -- A10 : le propriétaire ferme immédiatement un nouvel accès
  perform set_config('request.jwt.claims', json_build_object('sub', adm.owner_id, 'role', 'authenticated')::text, true);
  set local role authenticated;
  v := tr_assistance_accorder(adm.id, 1440, 'lecture', null, null); ids := array[(v->'acces'->>'id')::uuid];
  v := tr_assistance_revoquer(adm.id);
  j := tr_assistance_etat(adm.id);
  res := res || 'A10 ferme=' || (v->>'fermes') || ' journal_vu_par_proprietaire=' || jsonb_array_length(j->'journal') || ' | ';
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', id_tmp, 'role', 'authenticated')::text, true);
  set local role authenticated;
  begin perform tr_admin_assistance_ouvrir(ids[1]); res := res || 'A11 ECHEC acces ferme ouvert | ';
  exception when others then res := res || 'A11 acces ferme refuse | '; end;
  v := tr_admin_assistance_liste();
  res := res || 'A12 journal admin=' || jsonb_array_length(v->'journal') || ' actions (' || (select string_agg(distinct x->>'action', ',') from jsonb_array_elements(v->'journal') x) || ') | ';
  -- D1 : diagnostics (administrateur)
  v := tr_admin_diagnostics();
  res := res || 'D1 diagnostics: ' || (select string_agg((x->>'service') || '=' || (x->>'etat'), '; ') from jsonb_array_elements(v->'services') x)
         || ' | base=' || pg_size_pretty((v->'quotas'->>'base_octets')::bigint) || ' stockage=' || pg_size_pretty((v->'quotas'->>'stockage_octets')::bigint) || ' | ';
  v := tr_admin_sauvegardes(null);
  res := res || 'D2 sauvegardes declarees=' || jsonb_array_length(v->'sauvegardes') || ' | ';
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', adm.owner_id, 'role', 'authenticated')::text, true);
  set local role authenticated;
  begin perform tr_admin_diagnostics(); res := res || 'D3 ECHEC diagnostics restaurant | ';
  exception when others then res := res || 'D3 diagnostics refuses au restaurant ' || sqlstate || ' | '; end;
  reset role;

  raise exception 'RESULTATS (transaction annulee) : %', res;
end $banc$;
