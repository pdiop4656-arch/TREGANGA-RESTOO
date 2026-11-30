do $banc$
declare res text := ''; n int; ok boolean; v jsonb; pay record; a record; c record; u_new uuid; u_auth uuid; s_auth uuid; adm record; res_tmp text; id_tmp uuid; ids uuid[]; j jsonb; k int;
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
returns trigger language plpgsql security definer set search_path = public as $$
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
  res := res || 'MIGRATION APPLIQUEE (' || 84 || ' instructions) | ';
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

  raise exception 'RESULTATS (transaction annulee) : %', res;
end $banc$;
