-- =====================================================================
-- TerangaResto — « Accès privilégiés »  (migration 20261223_acces_privilegies)
--
-- Principe (architecture indépendante, minimale et réversible) :
--   * Les privilèges vivent dans leurs propres tables (tr_acces_privilegies,
--     tr_acces_privilegies_historique). Aucune donnée existante n'est supprimée.
--   * Vérification centrale : tr__acces_priv_statut() + tr_acces_privilegie_actif().
--   * Exemption réelle, côté serveur : tant qu'un privilège est ACTIF, l'état
--     commercial du restaurant est « projeté » (plan = niveau accordé,
--     subscription_status = 'active', current_period_end = NULL). Toutes les
--     vérifications existantes (RLS is_restaurant_live, thèmes, limites
--     WhatsApp, fonctions Edge, interface) appliquent alors d'elles-mêmes les
--     droits du forfait Starter ou Premium, sans exception dupliquée.
--     current_period_end = NULL : aucun rappel de paiement n'est envoyé
--     (clever-subscription-reminders ignore les restaurants sans échéance),
--     aucune expiration automatique (expire_stale_subscriptions ne touche pas
--     une période NULL).
--   * L'état commercial d'origine est sauvegardé (etat_commercial) et restauré
--     à l'identique quand le privilège expire, est suspendu ou retiré ; les
--     règles normales d'abonnement reprennent alors (essai/période recalculés).
--     Un paiement réel confirmé pendant le privilège est conservé.
--   * Seule modification d'un objet existant : enforce_plan_downgrade_only()
--     accepte en plus la projection, uniquement depuis une fonction serveur
--     (jamais anon/authenticated) qui a posé le marqueur de transaction
--     tr.acces_privilegie = 'projection'. Retour : 20261223_acces_privilegies.retour.sql
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. Tables
-- ---------------------------------------------------------------------
create table if not exists public.tr_acces_privilegies (
  id                 uuid primary key default gen_random_uuid(),
  email              text not null,
  restaurant_id      uuid references public.restaurants(id) on delete set null,
  user_id            uuid,
  associe_le         timestamptz,
  type_beneficiaire  text not null,
  niveau             text not null,
  date_debut         date not null,
  date_fin           date,                       -- NULL = accès permanent ; sinon dernier jour inclus (heure de Dakar)
  statut_admin       text not null default 'actif',
  note_admin         text,
  message_titre      text,
  message_texte      text,
  message_info       text,
  message_actif      boolean not null default true,
  attribue_par       uuid,
  attribue_par_email text,
  attribue_le        timestamptz not null default now(),
  modifie_le         timestamptz not null default now(),
  suspendu_le        timestamptz,
  retire_le          timestamptz,
  projete            boolean not null default false,
  projete_le         timestamptz,
  etat_commercial    jsonb,
  alerte_30_le       timestamptz,
  alerte_7_le        timestamptz,
  expiration_journalisee_le timestamptz,
  constraint tr_acces_priv_email_ck   check (email = lower(btrim(email)) and email ~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$' and length(email) <= 254),
  constraint tr_acces_priv_type_ck    check (type_beneficiaire in ('artiste','partenaire','test','invitation','autre')),
  constraint tr_acces_priv_niveau_ck  check (niveau in ('starter','pro')),
  constraint tr_acces_priv_statut_ck  check (statut_admin in ('actif','suspendu','retire')),
  constraint tr_acces_priv_dates_ck   check (date_fin is null or date_fin >= date_debut),
  constraint tr_acces_priv_textes_ck  check (coalesce(length(note_admin),0) <= 2000 and coalesce(length(message_titre),0) <= 160
                                             and coalesce(length(message_texte),0) <= 2000 and coalesce(length(message_info),0) <= 300)
);
comment on table public.tr_acces_privilegies is 'Accès privilégiés accordés par l''administration (exemption des règles commerciales d''abonnement). Lecture/écriture uniquement par fonctions serveur.';

-- Anti-doublon : un seul privilège non retiré par restaurant, et une seule invitation en attente par adresse.
create unique index if not exists tr_acces_priv_restaurant_uq on public.tr_acces_privilegies (restaurant_id)
  where statut_admin <> 'retire' and restaurant_id is not null;
create unique index if not exists tr_acces_priv_email_attente_uq on public.tr_acces_privilegies (email)
  where statut_admin <> 'retire' and restaurant_id is null;
create index if not exists tr_acces_priv_email_idx on public.tr_acces_privilegies (email);

create table if not exists public.tr_acces_privilegies_historique (
  id          bigserial primary key,
  acces_id    uuid not null references public.tr_acces_privilegies(id) on delete cascade,
  le          timestamptz not null default now(),
  action      text not null,
  admin_id    uuid,
  admin_email text,
  avant       jsonb,
  apres       jsonb,
  details     text
);
create index if not exists tr_acces_priv_hist_acces_idx on public.tr_acces_privilegies_historique (acces_id, le desc);
create index if not exists tr_acces_priv_hist_le_idx on public.tr_acces_privilegies_historique (le desc);

alter table public.tr_acces_privilegies enable row level security;
alter table public.tr_acces_privilegies_historique enable row level security;
revoke all on public.tr_acces_privilegies, public.tr_acces_privilegies_historique from anon, authenticated, public;
revoke all on sequence public.tr_acces_privilegies_historique_id_seq from anon, authenticated, public;
-- Aucune politique : aucun accès direct depuis le navigateur. Tout passe par les fonctions ci-dessous.

-- ---------------------------------------------------------------------
-- 2. Vérification centrale
-- ---------------------------------------------------------------------
create or replace function public.tr__aujourdhui_dakar() returns date
language sql stable set search_path to 'pg_catalog' as $$ select (now() at time zone 'Africa/Dakar')::date $$;

create or replace function public.tr__acces_priv_statut(a public.tr_acces_privilegies) returns text
language sql stable set search_path to 'public' as $$
  select case
    when a.statut_admin = 'retire'   then 'retire'
    when a.statut_admin = 'suspendu' then 'suspendu'
    when a.date_fin is not null and a.date_fin < public.tr__aujourdhui_dakar() then 'expire'
    when a.restaurant_id is null     then 'en_attente'
    when a.date_debut > public.tr__aujourdhui_dakar() then 'programme'
    else 'actif' end
$$;

-- Niveau privilégié actif d'un restaurant ('starter' | 'pro'), ou NULL. Réutilisable par toute fonction serveur.
create or replace function public.tr_acces_privilegie_actif(p_restaurant uuid) returns text
language sql stable security definer set search_path to 'public' as $$
  select a.niveau from public.tr_acces_privilegies a
   where a.restaurant_id = p_restaurant and public.tr__acces_priv_statut(a) = 'actif'
   limit 1
$$;

-- Fin d'une durée : dernier jour inclus. Gère fins de mois et années bissextiles (arithmétique PostgreSQL).
create or replace function public.tr__acces_priv_fin(p_debut date, p_valeur int, p_unite text) returns date
language plpgsql immutable set search_path to 'pg_catalog' as $$
begin
  if p_debut is null or p_valeur is null or p_valeur < 1 or p_valeur > 36500 then
    raise exception 'Durée invalide.' using errcode = '22023';
  end if;
  return case p_unite
    when 'jours' then p_debut + (p_valeur - 1)
    when 'mois'  then ((p_debut + make_interval(months => p_valeur))::date - 1)
    when 'ans'   then ((p_debut + make_interval(years => p_valeur))::date - 1)
    else null end;
end $$;

create or replace function public.tr__acces_priv_etat_resto(r public.restaurants) returns jsonb
language sql stable set search_path to 'public' as $$
  select jsonb_build_object('plan', r.plan, 'subscription_status', r.subscription_status, 'billing_cycle', r.billing_cycle,
    'trial_ends_at', r.trial_ends_at, 'current_period_end', r.current_period_end, 'last_renewed_at', r.last_renewed_at)
$$;

create or replace function public.tr__acces_priv_journal(p_acces uuid, p_action text, p_avant jsonb, p_apres jsonb, p_details text)
returns void language sql security definer set search_path to 'public' as $$
  insert into public.tr_acces_privilegies_historique (acces_id, action, admin_id, admin_email, avant, apres, details)
  values (p_acces, p_action, auth.uid(), (select lower(u.email) from auth.users u where u.id = auth.uid()), p_avant, p_apres, left(p_details, 1000));
$$;

-- ---------------------------------------------------------------------
-- 3. Projection / restauration de l'état commercial (cœur de l'exemption)
-- ---------------------------------------------------------------------
create or replace function public.tr__acces_priv_appliquer(p_id uuid) returns text
language plpgsql security definer set search_path to 'public' as $$
declare
  a public.tr_acces_privilegies; r public.restaurants; st text; snap jsonb; s_statut text;
  s_essai timestamptz; s_fin timestamptz;
begin
  select * into a from public.tr_acces_privilegies where id = p_id for update;
  if not found then return 'introuvable'; end if;
  st := public.tr__acces_priv_statut(a);
  if a.restaurant_id is null then return st; end if;
  select * into r from public.restaurants where id = a.restaurant_id for update;
  if not found then return st; end if;
  perform set_config('tr.acces_privilegie', 'projection', true);

  if st = 'actif' then
    if not a.projete then
      update public.tr_acces_privilegies set etat_commercial = public.tr__acces_priv_etat_resto(r), projete = true, projete_le = now() where id = a.id;
    elsif r.last_renewed_at is distinct from (a.etat_commercial->>'last_renewed_at')::timestamptz then
      -- Un paiement réel a été confirmé pendant le privilège : il est conservé pour la fin du privilège.
      update public.tr_acces_privilegies set etat_commercial = public.tr__acces_priv_etat_resto(r) where id = a.id;
      perform public.tr__acces_priv_journal(a.id, 'paiement_conserve', a.etat_commercial, public.tr__acces_priv_etat_resto(r),
        'Paiement réel confirmé pendant le privilège : conservé et réappliqué à la fin du privilège.');
    end if;
    if r.plan is distinct from a.niveau or r.subscription_status is distinct from 'active' or r.current_period_end is not null then
      update public.restaurants set plan = a.niveau, subscription_status = 'active', current_period_end = null where id = r.id;
    end if;
    return 'projete';
  end if;

  if a.projete then
    snap := a.etat_commercial;
    if r.last_renewed_at is distinct from (snap->>'last_renewed_at')::timestamptz then
      snap := public.tr__acces_priv_etat_resto(r);   -- paiement confirmé depuis la dernière synchronisation
    end if;
    s_essai := (snap->>'trial_ends_at')::timestamptz;
    s_fin   := (snap->>'current_period_end')::timestamptz;
    s_statut := snap->>'subscription_status';
    s_statut := case
      when s_statut = 'trialing' then case when s_essai is null or s_essai > now() then 'trialing' else 'expired' end
      when s_statut in ('active','cancelled') then case when s_fin is null or s_fin > now() then s_statut else 'expired' end
      else s_statut end;
    update public.restaurants set
      plan = snap->>'plan', subscription_status = s_statut, billing_cycle = snap->>'billing_cycle',
      trial_ends_at = s_essai, current_period_end = s_fin, last_renewed_at = (snap->>'last_renewed_at')::timestamptz
     where id = r.id;
    update public.tr_acces_privilegies set projete = false, projete_le = null where id = a.id;
    return 'restaure';
  end if;
  return st;
end $$;

-- Association d'une invitation en attente à un compte dont l'adresse est VÉRIFIÉE (jamais une adresse non confirmée).
create or replace function public.tr__acces_priv_associer(p_id uuid) returns boolean
language plpgsql security definer set search_path to 'public' as $$
declare a public.tr_acces_privilegies; v_user uuid; v_resto uuid;
begin
  select * into a from public.tr_acces_privilegies where id = p_id for update;
  if not found or a.restaurant_id is not null or a.statut_admin = 'retire' then return false; end if;
  select u.id into v_user from auth.users u
   where lower(btrim(u.email)) = a.email and u.email_confirmed_at is not null
   order by u.created_at limit 1;
  if v_user is null then return false; end if;
  select r.id into v_resto from public.restaurants r
   where r.owner_id = v_user
     and not exists (select 1 from public.tr_acces_privilegies x where x.restaurant_id = r.id and x.statut_admin <> 'retire')
   order by r.created_at limit 1;
  if v_resto is null then return false; end if;
  update public.tr_acces_privilegies set restaurant_id = v_resto, user_id = v_user, associe_le = now(), modifie_le = now() where id = a.id;
  perform public.tr__acces_priv_journal(a.id, 'association_automatique', null,
    jsonb_build_object('restaurant_id', v_resto, 'user_id', v_user),
    'Compte créé et adresse e-mail vérifiée : accès associé automatiquement.');
  return true;
end $$;

-- Synchronisation globale (pg_cron toutes les 5 minutes) : associations, projections, expirations, alertes.
create or replace function public.tr_acces_priv_reconcilier() returns jsonb
language plpgsql security definer set search_path to 'public' as $$
declare a public.tr_acces_privilegies; n_assoc int := 0; n_proj int := 0; n_rest int := 0; n_exp int := 0; n_al int := 0;
        res text; st text; jours int; today date := public.tr__aujourdhui_dakar();
begin
  for a in select * from public.tr_acces_privilegies where restaurant_id is null and statut_admin <> 'retire' loop
    if public.tr__acces_priv_associer(a.id) then n_assoc := n_assoc + 1; end if;
  end loop;
  for a in select * from public.tr_acces_privilegies where restaurant_id is not null and (statut_admin <> 'retire' or projete) loop
    begin
      res := public.tr__acces_priv_appliquer(a.id);
      if res = 'restaure' then n_rest := n_rest + 1; elsif res = 'projete' then n_proj := n_proj + 1; end if;
    exception when others then
      raise warning 'tr_acces_priv_reconcilier: acces % non synchronisé (%).', a.id, sqlerrm;
    end;
  end loop;
  for a in select * from public.tr_acces_privilegies where statut_admin = 'actif' and date_fin is not null loop
    st := public.tr__acces_priv_statut(a);
    if st = 'expire' and a.expiration_journalisee_le is null then
      update public.tr_acces_privilegies set expiration_journalisee_le = now() where id = a.id;
      perform public.tr__acces_priv_journal(a.id, 'expiration', null, jsonb_build_object('date_fin', a.date_fin),
        'Fin de la période accordée : régime privilégié terminé, règles normales d''abonnement réappliquées. Aucune donnée supprimée.');
      n_exp := n_exp + 1;
    elsif st in ('actif','programme','en_attente') then
      jours := a.date_fin - today;
      if jours <= 7 and a.alerte_7_le is null then
        update public.tr_acces_privilegies set alerte_7_le = now(), alerte_30_le = coalesce(alerte_30_le, now()) where id = a.id;
        perform public.tr__acces_priv_journal(a.id, 'alerte_7j', null, jsonb_build_object('date_fin', a.date_fin, 'jours_restants', jours),
          'Alerte administrative : fin de l''accès privilégié dans 7 jours ou moins (aucune demande de paiement envoyée au bénéficiaire).');
        n_al := n_al + 1;
      elsif jours <= 30 and jours > 7 and a.alerte_30_le is null then
        update public.tr_acces_privilegies set alerte_30_le = now() where id = a.id;
        perform public.tr__acces_priv_journal(a.id, 'alerte_30j', null, jsonb_build_object('date_fin', a.date_fin, 'jours_restants', jours),
          'Alerte administrative : fin de l''accès privilégié dans 30 jours ou moins (aucune demande de paiement envoyée au bénéficiaire).');
        n_al := n_al + 1;
      end if;
    end if;
  end loop;
  return jsonb_build_object('associations', n_assoc, 'projections', n_proj, 'restaurations', n_rest, 'expirations', n_exp, 'alertes', n_al, 'le', now());
end $$;

-- Nouveau restaurant : association immédiate d'une invitation en attente pour l'adresse vérifiée du propriétaire.
create or replace function public.tr__acces_priv_nouveau_restaurant() returns trigger
language plpgsql security definer set search_path to 'public' as $$
declare v_email text; a public.tr_acces_privilegies;
begin
  begin
    select lower(btrim(u.email)) into v_email from auth.users u where u.id = new.owner_id and u.email_confirmed_at is not null;
    if v_email is null then return null; end if;
    for a in select * from public.tr_acces_privilegies where email = v_email and restaurant_id is null and statut_admin <> 'retire' loop
      if public.tr__acces_priv_associer(a.id) then perform public.tr__acces_priv_appliquer(a.id); end if;
    end loop;
  exception when others then
    raise warning 'tr__acces_priv_nouveau_restaurant: %', sqlerrm;   -- ne bloque jamais la création d'un restaurant
  end;
  return null;
end $$;
drop trigger if exists zz_tr_acces_priv_nouveau_restaurant on public.restaurants;
create trigger zz_tr_acces_priv_nouveau_restaurant after insert on public.restaurants
  for each row execute function public.tr__acces_priv_nouveau_restaurant();

-- ---------------------------------------------------------------------
-- 4. Garde existante : autoriser UNIQUEMENT la projection serveur
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.enforce_plan_downgrade_only()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
declare
  jwt_role text;
  is_super boolean;
begin
  select coalesce(rolsuper, false) into is_super from pg_roles where rolname = current_user;
  if is_super then
    return new;
  end if;
  jwt_role := '';
  begin
    jwt_role := coalesce(current_setting('request.jwt.claims', true)::json->>'role', '');
  exception when others then
    jwt_role := '';
  end;
  if current_user = 'service_role' or jwt_role = 'service_role' then
    return new;
  end if;
  -- Accès privilégiés (20261223) : projection de l'état commercial par une fonction serveur
  -- SECURITY DEFINER (tr__acces_priv_appliquer). Jamais possible pour anon/authenticated :
  -- le marqueur de transaction n'est posé que par cette fonction et le rôle courant est vérifié.
  if current_user not in ('anon', 'authenticated')
     and coalesce(current_setting('tr.acces_privilegie', true), '') = 'projection' then
    return new;
  end if;
  if new.plan is distinct from old.plan and new.plan <> 'free' then
    raise exception 'Le forfait "%" ne peut être activé que via une confirmation de paiement PayTech réelle, pas par une mise à jour directe.', new.plan
      using errcode = '42501';
  end if;
  return new;
end;
$function$;

-- ---------------------------------------------------------------------
-- 5. Espace restaurant : état et message (Abonnement / « Gérer mon paiement »)
-- ---------------------------------------------------------------------
create or replace function public.tr_mon_acces_privilegie(p_restaurant_id uuid) returns jsonb
language plpgsql security definer set search_path to 'public' as $$
declare a public.tr_acces_privilegies; st text; avant jsonb; apres jsonb; v_email text;
begin
  if auth.uid() is null or not public.tr_membre_reel(p_restaurant_id) then
    raise exception 'Accès refusé.' using errcode = '42501';
  end if;
  -- Propriétaire à l'adresse vérifiée : association immédiate d'une invitation en attente.
  select lower(btrim(u.email)) into v_email from auth.users u
   join public.restaurants r on r.owner_id = u.id
   where r.id = p_restaurant_id and u.id = auth.uid() and u.email_confirmed_at is not null;
  if v_email is not null then
    for a in select * from public.tr_acces_privilegies where email = v_email and restaurant_id is null and statut_admin <> 'retire' loop
      perform public.tr__acces_priv_associer(a.id);
    end loop;
  end if;
  select * into a from public.tr_acces_privilegies
   where restaurant_id = p_restaurant_id and (statut_admin <> 'retire' or projete)
   order by (statut_admin = 'retire'), attribue_le desc limit 1;
  if not found then return jsonb_build_object('actif', false, 'changement', false); end if;
  select public.tr__acces_priv_etat_resto(r) into avant from public.restaurants r where r.id = p_restaurant_id;
  perform public.tr__acces_priv_appliquer(a.id);
  select public.tr__acces_priv_etat_resto(r) into apres from public.restaurants r where r.id = p_restaurant_id;
  select * into a from public.tr_acces_privilegies where id = a.id;
  st := public.tr__acces_priv_statut(a);
  if st <> 'actif' then return jsonb_build_object('actif', false, 'changement', avant is distinct from apres); end if;
  return jsonb_build_object('actif', true, 'changement', avant is distinct from apres,
    'niveau', a.niveau, 'date_debut', a.date_debut, 'date_fin', a.date_fin, 'permanent', a.date_fin is null,
    'message', case when a.message_actif then jsonb_build_object(
        'titre', coalesce(nullif(btrim(a.message_titre), ''), 'Accès privilégié TerangaResto'),
        'texte', coalesce(nullif(btrim(a.message_texte), ''), 'Votre compte bénéficie d''un accès privilégié à TerangaResto. Vous profitez des fonctionnalités de votre niveau d''accès sans obligation de souscrire ou de renouveler un abonnement pendant la période qui vous a été accordée.'),
        'info', nullif(btrim(a.message_info), '')) end);
end $$;

-- ---------------------------------------------------------------------
-- 6. Administration
-- ---------------------------------------------------------------------
create or replace function public.tr__acces_priv_ligne(a public.tr_acces_privilegies) returns jsonb
language sql stable security definer set search_path to 'public' as $$
  select jsonb_build_object(
    'id', a.id, 'email', a.email, 'restaurant_id', a.restaurant_id, 'restaurant', r.name, 'slug', r.slug,
    'type', a.type_beneficiaire, 'niveau', a.niveau, 'attribue_le', a.attribue_le, 'date_debut', a.date_debut,
    'date_fin', a.date_fin, 'permanent', a.date_fin is null,
    'duree_jours', case when a.date_fin is null then null else a.date_fin - a.date_debut + 1 end,
    'statut', public.tr__acces_priv_statut(a), 'jours_restants', case when a.date_fin is null then null else a.date_fin - public.tr__aujourdhui_dakar() end,
    'derniere_connexion', u.last_sign_in_at, 'email_verifie', u.email_confirmed_at is not null,
    'chiffre_affaires', coalesce(o.ca, 0), 'ventes', coalesce(o.ventes, 0))
  from (select 1) x
  left join public.restaurants r on r.id = a.restaurant_id
  left join auth.users u on u.id = coalesce(r.owner_id, a.user_id)
  left join lateral (select sum(total) filter (where status <> 'cancelled') ca, count(*) filter (where status <> 'cancelled') ventes
                       from public.orders where restaurant_id = a.restaurant_id) o on a.restaurant_id is not null
$$;

create or replace function public.tr_acces_priv_tableau() returns jsonb
language plpgsql stable security definer set search_path to 'public' as $$
declare res jsonb; today date := public.tr__aujourdhui_dakar();
begin
  perform public.tr_exiger_admin_plateforme();
  with s as (select a.*, public.tr__acces_priv_statut(a) st from public.tr_acces_privilegies a)
  select jsonb_build_object(
    'total',        count(*) filter (where st <> 'retire'),
    'associes',     count(*) filter (where st <> 'retire' and restaurant_id is not null),
    'en_attente',   count(*) filter (where st = 'en_attente'),
    'actifs',       count(*) filter (where st = 'actif'),
    'premium',      count(*) filter (where st <> 'retire' and niveau = 'pro'),
    'starter',      count(*) filter (where st <> 'retire' and niveau = 'starter'),
    'temporaires',  count(*) filter (where st <> 'retire' and date_fin is not null),
    'permanents',   count(*) filter (where st <> 'retire' and date_fin is null),
    'suspendus',    count(*) filter (where st = 'suspendu'),
    'expires',      count(*) filter (where st = 'expire'),
    'bientot',      count(*) filter (where st = 'actif' and date_fin is not null and date_fin - today <= 30),
    'programmes',   count(*) filter (where st = 'programme'),
    'retires',      count(*) filter (where st = 'retire'),
    'premium_actifs', count(*) filter (where st = 'actif' and niveau = 'pro'),
    'starter_actifs', count(*) filter (where st = 'actif' and niveau = 'starter'),
    'par_type', jsonb_build_object(
       'artiste', count(*) filter (where st <> 'retire' and type_beneficiaire = 'artiste'),
       'partenaire', count(*) filter (where st <> 'retire' and type_beneficiaire = 'partenaire'),
       'test', count(*) filter (where st <> 'retire' and type_beneficiaire = 'test'),
       'invitation', count(*) filter (where st <> 'retire' and type_beneficiaire = 'invitation'),
       'autre', count(*) filter (where st <> 'retire' and type_beneficiaire = 'autre')))
    into res from s;
  return res || jsonb_build_object(
    'echeances', coalesce((select jsonb_agg(public.tr__acces_priv_ligne(a) order by a.date_fin) from public.tr_acces_privilegies a
        where a.id in (select x.id from public.tr_acces_privilegies x where public.tr__acces_priv_statut(x) = 'actif' and x.date_fin is not null
           and x.date_fin - today <= 30 order by x.date_fin limit 8)), '[]'::jsonb),
    'activite', coalesce((select jsonb_agg(jsonb_build_object('le', h.le, 'action', h.action, 'admin', h.admin_email, 'details', h.details,
        'acces_id', h.acces_id, 'email', a.email, 'restaurant', r.name) order by h.le desc)
        from (select * from public.tr_acces_privilegies_historique order by le desc limit 8) h
        join public.tr_acces_privilegies a on a.id = h.acces_id left join public.restaurants r on r.id = a.restaurant_id), '[]'::jsonb),
    'ventes_beneficiaires', (select jsonb_build_object('chiffre_affaires', coalesce(sum(o.total) filter (where o.status <> 'cancelled'), 0),
        'ventes', count(*) filter (where o.status <> 'cancelled'))
        from public.orders o where o.restaurant_id in (select restaurant_id from public.tr_acces_privilegies x
          where x.restaurant_id is not null and public.tr__acces_priv_statut(x) = 'actif')),
    'calcule_le', now());
end $$;

create or replace function public.tr_acces_priv_liste(
  p_page int default 1, p_taille int default 20, p_recherche text default null, p_niveau text default null,
  p_statut text default null, p_type text default null, p_carte text default null,
  p_date_champ text default 'attribution', p_du date default null, p_au date default null,
  p_tri text default 'attribue_le', p_sens text default 'desc') returns jsonb
language plpgsql stable security definer set search_path to 'public' as $$
declare q text := nullif(lower(btrim(coalesce(p_recherche, ''))), ''); taille int := least(greatest(coalesce(p_taille, 20), 5), 100);
        page int := greatest(coalesce(p_page, 1), 1); today date := public.tr__aujourdhui_dakar(); res jsonb;
        asc_ boolean := lower(coalesce(p_sens, 'desc')) = 'asc'; tri text := coalesce(p_tri, 'attribue_le');
begin
  perform public.tr_exiger_admin_plateforme();
  with base as (
    select a.id, a.email, a.niveau, a.type_beneficiaire, a.date_debut, a.date_fin, a.attribue_le, a.restaurant_id,
           public.tr__acces_priv_statut(a) st, r.name resto, u.last_sign_in_at derniere, o.ca, o.ventes
      from public.tr_acces_privilegies a
      left join public.restaurants r on r.id = a.restaurant_id
      left join auth.users u on u.id = coalesce(r.owner_id, a.user_id)
      left join lateral (select coalesce(sum(total) filter (where status <> 'cancelled'), 0) ca, count(*) filter (where status <> 'cancelled') ventes
                           from public.orders where restaurant_id = a.restaurant_id) o on true),
  f as (
    select * from base where
      (q is null or email like '%' || q || '%' or lower(coalesce(resto, '')) like '%' || q || '%')
      and (p_niveau is null or niveau = p_niveau)
      and (p_type is null or type_beneficiaire = p_type)
      and (p_statut is null or st = p_statut)
      and (p_carte is null or case p_carte
            when 'total' then st <> 'retire' when 'associes' then st <> 'retire' and restaurant_id is not null
            when 'en_attente' then st = 'en_attente' when 'actifs' then st = 'actif'
            when 'premium' then st <> 'retire' and niveau = 'pro' when 'starter' then st <> 'retire' and niveau = 'starter'
            when 'temporaires' then st <> 'retire' and date_fin is not null when 'permanents' then st <> 'retire' and date_fin is null
            when 'suspendus' then st = 'suspendu' when 'expires' then st = 'expire'
            when 'bientot' then st = 'actif' and date_fin is not null and date_fin - today <= 30
            when 'programmes' then st = 'programme' when 'retires' then st = 'retire' else true end)
      and (p_du is null or case coalesce(p_date_champ, 'attribution') when 'debut' then date_debut >= p_du when 'fin' then date_fin >= p_du
            else (attribue_le at time zone 'Africa/Dakar')::date >= p_du end)
      and (p_au is null or case coalesce(p_date_champ, 'attribution') when 'debut' then date_debut <= p_au when 'fin' then date_fin <= p_au
            else (attribue_le at time zone 'Africa/Dakar')::date <= p_au end)),
  o as (
    select id, count(*) over () tot, row_number() over (order by
      case when asc_ and tri = 'restaurant' then lower(coalesce(resto, email)) end asc,
      case when not asc_ and tri = 'restaurant' then lower(coalesce(resto, email)) end desc,
      case when asc_ and tri = 'email' then email end asc, case when not asc_ and tri = 'email' then email end desc,
      case when asc_ and tri = 'niveau' then niveau end asc, case when not asc_ and tri = 'niveau' then niveau end desc,
      case when asc_ and tri = 'type' then type_beneficiaire end asc, case when not asc_ and tri = 'type' then type_beneficiaire end desc,
      case when asc_ and tri = 'statut' then st end asc, case when not asc_ and tri = 'statut' then st end desc,
      case when asc_ and tri = 'date_debut' then date_debut end asc, case when not asc_ and tri = 'date_debut' then date_debut end desc,
      case when asc_ and tri = 'date_fin' then coalesce(date_fin, 'infinity'::date) end asc,
      case when not asc_ and tri = 'date_fin' then coalesce(date_fin, 'infinity'::date) end desc,
      case when asc_ and tri = 'duree' then coalesce(date_fin - date_debut, 2147483647) end asc,
      case when not asc_ and tri = 'duree' then coalesce(date_fin - date_debut, 2147483647) end desc,
      case when asc_ and tri = 'derniere_connexion' then derniere end asc nulls first,
      case when not asc_ and tri = 'derniere_connexion' then derniere end desc nulls last,
      case when asc_ and tri = 'chiffre_affaires' then ca end asc, case when not asc_ and tri = 'chiffre_affaires' then ca end desc,
      case when asc_ and tri = 'ventes' then ventes end asc, case when not asc_ and tri = 'ventes' then ventes end desc,
      case when asc_ then attribue_le end asc, case when not asc_ then attribue_le end desc, id) n
    from f)
  select jsonb_build_object(
      'lignes', coalesce((select jsonb_agg(public.tr__acces_priv_ligne(a) order by o2.n)
                            from o o2 join public.tr_acces_privilegies a on a.id = o2.id
                           where o2.n > (page - 1) * taille and o2.n <= page * taille), '[]'::jsonb),
      'total', coalesce((select max(tot) from o), 0), 'page', page, 'taille', taille)
    into res;
  return res;
end $$;

create or replace function public.tr_acces_priv_rechercher(p_email text) returns jsonb
language plpgsql stable security definer set search_path to 'public' as $$
declare v text := lower(btrim(coalesce(p_email, ''))); u auth.users;
begin
  perform public.tr_exiger_admin_plateforme();
  if v !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$' then
    return jsonb_build_object('email', v, 'valide', false);
  end if;
  select * into u from auth.users where lower(btrim(email)) = v order by created_at limit 1;
  return jsonb_build_object('email', v, 'valide', true, 'compte_existe', u.id is not null,
    'email_verifie', u.email_confirmed_at is not null, 'inscrit_le', u.created_at,
    'restaurants', coalesce((select jsonb_agg(jsonb_build_object('id', r.id, 'nom', r.name, 'slug', r.slug, 'formule', r.plan,
        'statut', r.subscription_status, 'fin', coalesce(r.current_period_end, r.trial_ends_at),
        'abonnement_payant_actif', r.plan in ('starter','pro') and r.subscription_status in ('active','cancelled')
             and (r.current_period_end is null or r.current_period_end > now()),
        'privilege', (select public.tr__acces_priv_statut(x) from public.tr_acces_privilegies x where x.restaurant_id = r.id and x.statut_admin <> 'retire' limit 1))
        order by r.created_at) from public.restaurants r where r.owner_id = u.id), '[]'::jsonb),
    'invitation_en_attente', exists (select 1 from public.tr_acces_privilegies x where x.email = v and x.restaurant_id is null and x.statut_admin <> 'retire'));
end $$;

create or replace function public.tr__acces_priv_lire_fin(p jsonb, p_debut date, p_actuelle date, p_defaut_garder boolean) returns jsonb
language plpgsql stable set search_path to 'public' as $$
declare mode text := coalesce(p->>'mode_fin', case when p_defaut_garder then 'garder' else 'permanent' end); fin date;
begin
  if mode = 'permanent' then return jsonb_build_object('fin', null);
  elsif mode = 'date' then fin := nullif(p->>'date_fin', '')::date;
    if fin is null then raise exception 'Indiquez la date de fin.' using errcode = '22023'; end if;
  elsif mode = 'duree' then fin := public.tr__acces_priv_fin(p_debut, (p->>'duree_valeur')::int, p->>'duree_unite');
    if fin is null then raise exception 'Unité de durée invalide (jours, mois ou ans).' using errcode = '22023'; end if;
  elsif mode = 'garder' then return jsonb_build_object('fin', p_actuelle);
  else raise exception 'Mode de fin invalide.' using errcode = '22023'; end if;
  if fin < p_debut then raise exception 'La date de fin doit être postérieure ou égale à la date de début.' using errcode = '22023'; end if;
  return jsonb_build_object('fin', fin);
end $$;

create or replace function public.tr_acces_priv_creer(p jsonb) returns jsonb
language plpgsql security definer set search_path to 'public' as $$
declare v_email text := lower(btrim(coalesce(p->>'email', ''))); v_type text := p->>'type'; v_niveau text := p->>'niveau';
        v_debut date := coalesce(nullif(p->>'date_debut', '')::date, public.tr__aujourdhui_dakar()); v_fin date;
        u auth.users; v_resto uuid := nullif(p->>'restaurant_id', '')::uuid; r public.restaurants; nouveau public.tr_acces_privilegies;
        v_admin_email text;
begin
  perform public.tr_exiger_admin_plateforme();
  if v_email !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$' then raise exception 'Adresse e-mail invalide.' using errcode = '22023'; end if;
  if v_type is null or v_type not in ('artiste','partenaire','test','invitation','autre') then raise exception 'Type de bénéficiaire invalide.' using errcode = '22023'; end if;
  if v_niveau is null or v_niveau not in ('starter','pro') then raise exception 'Niveau invalide (Starter ou Premium).' using errcode = '22023'; end if;
  v_fin := (public.tr__acces_priv_lire_fin(p, v_debut, null, false)->>'fin')::date;

  select * into u from auth.users where lower(btrim(email)) = v_email order by created_at limit 1;
  if u.id is not null and u.email_confirmed_at is not null then
    if v_resto is not null then
      select * into r from public.restaurants where id = v_resto and owner_id = u.id;
      if not found then raise exception 'Ce restaurant n''appartient pas à cette adresse.' using errcode = '22023'; end if;
    else
      select * into r from public.restaurants where owner_id = u.id order by created_at limit 1;
    end if;
  elsif v_resto is not null then
    raise exception 'L''adresse de ce compte n''est pas encore vérifiée : l''accès sera associé après vérification.' using errcode = '22023';
  end if;

  if r.id is not null then
    if exists (select 1 from public.tr_acces_privilegies x where x.restaurant_id = r.id and x.statut_admin <> 'retire') then
      raise exception 'DOUBLON : ce restaurant possède déjà un accès privilégié (actif, programmé, suspendu ou expiré). Modifiez-le plutôt que d''en créer un second.' using errcode = '23505';
    end if;
    if r.plan in ('starter','pro') and r.subscription_status in ('active','cancelled') and (r.current_period_end is null or r.current_period_end > now())
       and coalesce((p->>'confirmer_abonnement_payant')::boolean, false) is not true then
      raise exception 'CONFIRMATION_REQUISE : ce restaurant a un abonnement payant en cours. Confirmez l''attribution (son abonnement payé sera conservé et réappliqué à la fin du privilège).' using errcode = 'P0001';
    end if;
  elsif exists (select 1 from public.tr_acces_privilegies x where x.email = v_email and x.restaurant_id is null and x.statut_admin <> 'retire') then
    raise exception 'DOUBLON : une invitation est déjà en attente pour cette adresse.' using errcode = '23505';
  end if;

  select lower(email) into v_admin_email from auth.users where id = auth.uid();
  insert into public.tr_acces_privilegies (email, restaurant_id, user_id, associe_le, type_beneficiaire, niveau, date_debut, date_fin,
      note_admin, message_titre, message_texte, message_info, message_actif, attribue_par, attribue_par_email)
  values (v_email, r.id, case when r.id is not null then u.id end, case when r.id is not null then now() end, v_type, v_niveau, v_debut, v_fin,
      nullif(btrim(p->>'note'), ''), nullif(btrim(p->>'message_titre'), ''), nullif(btrim(p->>'message_texte'), ''),
      nullif(btrim(p->>'message_info'), ''), coalesce((p->>'message_actif')::boolean, true), auth.uid(), v_admin_email)
  returning * into nouveau;
  perform public.tr__acces_priv_journal(nouveau.id, 'creation', null, public.tr__acces_priv_ligne(nouveau) - 'chiffre_affaires' - 'ventes' - 'derniere_connexion',
    case when r.id is null then 'Accès enregistré en attente de création et de vérification du compte.' else 'Accès attribué au restaurant existant.' end);
  begin
    perform public.tr__acces_priv_appliquer(nouveau.id);
  exception when others then
    raise warning 'Projection différée (synchronisation automatique sous 5 minutes) : %', sqlerrm;
  end;
  select * into nouveau from public.tr_acces_privilegies where id = nouveau.id;
  return public.tr__acces_priv_ligne(nouveau);
end $$;

create or replace function public.tr_acces_priv_modifier(p_id uuid, p jsonb) returns jsonb
language plpgsql security definer set search_path to 'public' as $$
declare a public.tr_acces_privilegies; b public.tr_acces_privilegies; v_debut date; v_fin date;
begin
  perform public.tr_exiger_admin_plateforme();
  select * into a from public.tr_acces_privilegies where id = p_id for update;
  if not found then raise exception 'Accès introuvable.' using errcode = 'P0002'; end if;
  if a.statut_admin = 'retire' then raise exception 'Cet accès a été retiré : créez un nouvel accès ou réactivez-le.' using errcode = '22023'; end if;
  if p ? 'type' and (p->>'type') not in ('artiste','partenaire','test','invitation','autre') then raise exception 'Type de bénéficiaire invalide.' using errcode = '22023'; end if;
  if p ? 'niveau' and (p->>'niveau') not in ('starter','pro') then raise exception 'Niveau invalide (Starter ou Premium).' using errcode = '22023'; end if;
  v_debut := coalesce(nullif(p->>'date_debut', '')::date, a.date_debut);
  v_fin := (public.tr__acces_priv_lire_fin(p, v_debut, a.date_fin, true)->>'fin')::date;
  if v_fin is not null and v_fin < v_debut then raise exception 'La date de fin doit être postérieure ou égale à la date de début.' using errcode = '22023'; end if;

  update public.tr_acces_privilegies set
    type_beneficiaire = coalesce(p->>'type', type_beneficiaire), niveau = coalesce(p->>'niveau', niveau),
    date_debut = v_debut, date_fin = v_fin,
    note_admin = case when p ? 'note' then nullif(btrim(p->>'note'), '') else note_admin end,
    message_titre = case when p ? 'message_titre' then nullif(btrim(p->>'message_titre'), '') else message_titre end,
    message_texte = case when p ? 'message_texte' then nullif(btrim(p->>'message_texte'), '') else message_texte end,
    message_info  = case when p ? 'message_info' then nullif(btrim(p->>'message_info'), '') else message_info end,
    message_actif = coalesce((p->>'message_actif')::boolean, message_actif),
    alerte_30_le = case when v_fin is distinct from date_fin then null else alerte_30_le end,
    alerte_7_le  = case when v_fin is distinct from date_fin then null else alerte_7_le end,
    expiration_journalisee_le = case when v_fin is distinct from date_fin then null else expiration_journalisee_le end,
    modifie_le = now()
  where id = p_id returning * into b;

  if (a.date_debut, a.date_fin) is distinct from (b.date_debut, b.date_fin) then
    perform public.tr__acces_priv_journal(p_id, case when a.date_fin is not null and b.date_fin is null then 'passage_permanent' else 'modification_dates' end,
      jsonb_build_object('date_debut', a.date_debut, 'date_fin', a.date_fin), jsonb_build_object('date_debut', b.date_debut, 'date_fin', b.date_fin), null);
  end if;
  if a.niveau is distinct from b.niveau then
    perform public.tr__acces_priv_journal(p_id, 'changement_niveau', jsonb_build_object('niveau', a.niveau), jsonb_build_object('niveau', b.niveau), null);
  end if;
  if (a.message_titre, a.message_texte, a.message_info, a.message_actif) is distinct from (b.message_titre, b.message_texte, b.message_info, b.message_actif) then
    perform public.tr__acces_priv_journal(p_id, 'changement_message',
      jsonb_build_object('titre', a.message_titre, 'texte', a.message_texte, 'info', a.message_info, 'actif', a.message_actif),
      jsonb_build_object('titre', b.message_titre, 'texte', b.message_texte, 'info', b.message_info, 'actif', b.message_actif), null);
  end if;
  if (a.type_beneficiaire, a.note_admin) is distinct from (b.type_beneficiaire, b.note_admin) then
    perform public.tr__acces_priv_journal(p_id, 'modification_infos',
      jsonb_build_object('type', a.type_beneficiaire, 'note', a.note_admin), jsonb_build_object('type', b.type_beneficiaire, 'note', b.note_admin), null);
  end if;
  begin perform public.tr__acces_priv_appliquer(p_id);
  exception when others then raise warning 'Projection différée : %', sqlerrm; end;
  select * into b from public.tr_acces_privilegies where id = p_id;
  return public.tr__acces_priv_ligne(b);
end $$;

create or replace function public.tr_acces_priv_action(p_id uuid, p_action text, p jsonb default '{}'::jsonb) returns jsonb
language plpgsql security definer set search_path to 'public' as $$
declare a public.tr_acces_privilegies; b public.tr_acces_privilegies; v_fin date; v_depart date; motif text := nullif(btrim(coalesce(p->>'motif', '')), '');
begin
  perform public.tr_exiger_admin_plateforme();
  select * into a from public.tr_acces_privilegies where id = p_id for update;
  if not found then raise exception 'Accès introuvable.' using errcode = 'P0002'; end if;
  p := coalesce(p, '{}'::jsonb);
  if p_action = 'suspendre' then
    if a.statut_admin <> 'actif' then raise exception 'Seul un accès non suspendu et non retiré peut être suspendu.' using errcode = '22023'; end if;
    update public.tr_acces_privilegies set statut_admin = 'suspendu', suspendu_le = now(), modifie_le = now() where id = p_id;
    perform public.tr__acces_priv_journal(p_id, 'suspension', jsonb_build_object('statut', 'actif'), jsonb_build_object('statut', 'suspendu'),
      coalesce(motif, 'Privilège suspendu : règles normales d''abonnement appliquées pendant la suspension. Données conservées.'));
  elsif p_action = 'reactiver' then
    if a.statut_admin = 'actif' then raise exception 'Cet accès est déjà actif.' using errcode = '22023'; end if;
    if a.statut_admin = 'retire' and a.restaurant_id is not null and exists (select 1 from public.tr_acces_privilegies x
         where x.restaurant_id = a.restaurant_id and x.statut_admin <> 'retire' and x.id <> a.id) then
      raise exception 'DOUBLON : ce restaurant a déjà un autre accès privilégié.' using errcode = '23505';
    end if;
    update public.tr_acces_privilegies set statut_admin = 'actif', suspendu_le = null, retire_le = null, modifie_le = now() where id = p_id;
    perform public.tr__acces_priv_journal(p_id, 'reactivation', jsonb_build_object('statut', a.statut_admin), jsonb_build_object('statut', 'actif'), motif);
  elsif p_action = 'retirer' then
    if a.statut_admin = 'retire' then raise exception 'Cet accès est déjà retiré.' using errcode = '22023'; end if;
    update public.tr_acces_privilegies set statut_admin = 'retire', retire_le = now(), modifie_le = now() where id = p_id;
    perform public.tr__acces_priv_journal(p_id, 'retrait', jsonb_build_object('statut', a.statut_admin), jsonb_build_object('statut', 'retire'),
      coalesce(motif, 'Privilège retiré. Le compte restaurant et toutes ses données sont conservés.'));
  elsif p_action = 'prolonger' then
    if a.statut_admin = 'retire' then raise exception 'Accès retiré.' using errcode = '22023'; end if;
    if a.date_fin is null then raise exception 'Cet accès est déjà permanent.' using errcode = '22023'; end if;
    if nullif(p->>'date_fin', '') is not null then
      v_fin := (p->>'date_fin')::date;
      if v_fin <= a.date_fin then raise exception 'La nouvelle date de fin doit être postérieure à l''actuelle.' using errcode = '22023'; end if;
    else
      v_depart := greatest(a.date_fin + 1, public.tr__aujourdhui_dakar());   -- continuité : pas d'interruption, ou reprise dès aujourd'hui si expiré
      v_fin := public.tr__acces_priv_fin(v_depart, (p->>'duree_valeur')::int, p->>'duree_unite');
      if v_fin is null then raise exception 'Unité de durée invalide (jours, mois ou ans).' using errcode = '22023'; end if;
    end if;
    update public.tr_acces_privilegies set date_fin = v_fin, alerte_30_le = null, alerte_7_le = null, expiration_journalisee_le = null, modifie_le = now() where id = p_id;
    perform public.tr__acces_priv_journal(p_id, 'prolongation', jsonb_build_object('date_fin', a.date_fin), jsonb_build_object('date_fin', v_fin), motif);
  elsif p_action = 'permanent' then
    if a.statut_admin = 'retire' then raise exception 'Accès retiré.' using errcode = '22023'; end if;
    if a.date_fin is null then raise exception 'Cet accès est déjà permanent.' using errcode = '22023'; end if;
    update public.tr_acces_privilegies set date_fin = null, alerte_30_le = null, alerte_7_le = null, expiration_journalisee_le = null, modifie_le = now() where id = p_id;
    perform public.tr__acces_priv_journal(p_id, 'passage_permanent', jsonb_build_object('date_fin', a.date_fin), jsonb_build_object('date_fin', null), motif);
  else
    raise exception 'Action inconnue.' using errcode = '22023';
  end if;
  begin perform public.tr__acces_priv_appliquer(p_id);
  exception when others then raise warning 'Projection différée : %', sqlerrm; end;
  select * into b from public.tr_acces_privilegies where id = p_id;
  return public.tr__acces_priv_ligne(b);
end $$;

create or replace function public.tr_acces_priv_historique(p_acces uuid default null, p_page int default 1, p_action text default null) returns jsonb
language plpgsql stable security definer set search_path to 'public' as $$
declare taille int := 25; page int := greatest(coalesce(p_page, 1), 1);
begin
  perform public.tr_exiger_admin_plateforme();
  return jsonb_build_object('page', page, 'taille', taille,
    'total', (select count(*) from public.tr_acces_privilegies_historique h where (p_acces is null or h.acces_id = p_acces) and (p_action is null or h.action = p_action)),
    'lignes', coalesce((select jsonb_agg(x order by (x->>'le')::timestamptz desc) from (
       select jsonb_build_object('id', h.id, 'le', h.le, 'action', h.action, 'admin', h.admin_email, 'avant', h.avant, 'apres', h.apres,
                'details', h.details, 'acces_id', h.acces_id, 'email', a.email, 'restaurant', r.name) x
         from public.tr_acces_privilegies_historique h
         join public.tr_acces_privilegies a on a.id = h.acces_id left join public.restaurants r on r.id = a.restaurant_id
        where (p_acces is null or h.acces_id = p_acces) and (p_action is null or h.action = p_action)
        order by h.le desc, h.id desc limit taille offset (page - 1) * taille) s), '[]'::jsonb));
end $$;

create or replace function public.tr_acces_priv_fiche(p_id uuid) returns jsonb
language plpgsql stable security definer set search_path to 'public' as $$
declare a public.tr_acces_privilegies; r public.restaurants; u auth.users; rid uuid;
        j0 timestamptz; m0 timestamptz; y0 timestamptz;
begin
  perform public.tr_exiger_admin_plateforme();
  select * into a from public.tr_acces_privilegies where id = p_id;
  if not found then raise exception 'Accès introuvable.' using errcode = 'P0002'; end if;
  rid := a.restaurant_id;
  select * into r from public.restaurants where id = rid;
  select * into u from auth.users where id = coalesce(r.owner_id, a.user_id);
  if u.id is null then select * into u from auth.users where lower(btrim(email)) = a.email order by created_at limit 1; end if;
  j0 := date_trunc('day',   now() at time zone 'Africa/Dakar') at time zone 'Africa/Dakar';
  m0 := date_trunc('month', now() at time zone 'Africa/Dakar') at time zone 'Africa/Dakar';
  y0 := date_trunc('year',  now() at time zone 'Africa/Dakar') at time zone 'Africa/Dakar';
  return jsonb_build_object(
    'acces', public.tr__acces_priv_ligne(a) || jsonb_build_object('note', a.note_admin, 'message_titre', a.message_titre, 'message_texte', a.message_texte,
        'message_info', a.message_info, 'message_actif', a.message_actif, 'attribue_par', a.attribue_par_email, 'modifie_le', a.modifie_le,
        'suspendu_le', a.suspendu_le, 'retire_le', a.retire_le, 'associe_le', a.associe_le, 'projete', a.projete,
        'etat_commercial_sauvegarde', a.etat_commercial, 'statut_admin', a.statut_admin),
    'compte', jsonb_build_object('existe', u.id is not null, 'id', u.id, 'email_verifie', u.email_confirmed_at is not null,
        'inscrit_le', u.created_at, 'derniere_connexion', u.last_sign_in_at),
    'restaurant', case when r.id is null then null else jsonb_build_object('id', r.id, 'nom', r.name, 'slug', r.slug, 'cree_le', r.created_at,
        'publie', r.is_published, 'ville', r.city, 'formule', r.plan, 'statut_abonnement', r.subscription_status,
        'en_ligne', exists (select 1 from public.tr_presence_gestionnaires pz where pz.restaurant_id = r.id and pz.fin_le is null and pz.dernier_signal_le > now() - interval '90 seconds'),
        'dernier_signal', (select max(pz.dernier_signal_le) from public.tr_presence_gestionnaires pz where pz.restaurant_id = r.id)) end,
    'stats', case when rid is null then null else (select jsonb_build_object(
        'ca_total', coalesce(sum(total) filter (where status <> 'cancelled'), 0),
        'ca_jour', coalesce(sum(total) filter (where status <> 'cancelled' and created_at >= j0), 0),
        'ca_mois', coalesce(sum(total) filter (where status <> 'cancelled' and created_at >= m0), 0),
        'ca_annee', coalesce(sum(total) filter (where status <> 'cancelled' and created_at >= y0), 0),
        'ventes', count(*) filter (where status <> 'cancelled'),
        'commandes', count(*), 'terminees', count(*) filter (where status = 'completed'),
        'annulees', count(*) filter (where status = 'cancelled'),
        'en_cours', count(*) filter (where status not in ('completed','cancelled')),
        'derniere_commande', max(created_at),
        'produits', (select count(*) from public.products where restaurant_id = rid),
        'categories', (select count(*) from public.categories where restaurant_id = rid),
        'personnel', (select count(*) from public.staff where restaurant_id = rid),
        'personnel_liste', coalesce((select jsonb_agg(jsonb_build_object('nom', s.name, 'role', s.role, 'statut', s.status) order by s.name) from public.staff s where s.restaurant_id = rid), '[]'::jsonb),
        'visiteurs', null)
      from public.orders where restaurant_id = rid) end,
    'evolution', case when rid is null then '[]'::jsonb else coalesce((select jsonb_agg(jsonb_build_object('mois', to_char(m.m, 'YYYY-MM'),
        'ca', coalesce(o.ca, 0), 'ventes', coalesce(o.ventes, 0)) order by m.m)
        from generate_series(date_trunc('month', now() at time zone 'Africa/Dakar') - interval '5 months', date_trunc('month', now() at time zone 'Africa/Dakar'), interval '1 month') m(m)
        left join lateral (select sum(total) filter (where status <> 'cancelled') ca, count(*) filter (where status <> 'cancelled') ventes from public.orders
           where restaurant_id = rid and created_at >= (m.m at time zone 'Africa/Dakar') and created_at < ((m.m + interval '1 month') at time zone 'Africa/Dakar')) o on true), '[]'::jsonb) end,
    'dernieres_operations', case when rid is null then '[]'::jsonb else coalesce((select jsonb_agg(jsonb_build_object('le', o.created_at, 'numero', o.num,
        'montant', o.total, 'statut', o.status, 'type', o.type) order by o.created_at desc)
        from (select * from public.orders where restaurant_id = rid order by created_at desc limit 10) o), '[]'::jsonb) end,
    'historique', public.tr_acces_priv_historique(p_id, 1, null));
end $$;

-- ---------------------------------------------------------------------
-- 7. Droits d'exécution
-- ---------------------------------------------------------------------
revoke all on function public.tr__aujourdhui_dakar() from public, anon, authenticated;
revoke all on function public.tr__acces_priv_statut(public.tr_acces_privilegies) from public, anon, authenticated;
revoke all on function public.tr_acces_privilegie_actif(uuid) from public, anon, authenticated;
revoke all on function public.tr__acces_priv_fin(date, int, text) from public, anon, authenticated;
revoke all on function public.tr__acces_priv_etat_resto(public.restaurants) from public, anon, authenticated;
revoke all on function public.tr__acces_priv_journal(uuid, text, jsonb, jsonb, text) from public, anon, authenticated;
revoke all on function public.tr__acces_priv_appliquer(uuid) from public, anon, authenticated;
revoke all on function public.tr__acces_priv_associer(uuid) from public, anon, authenticated;
revoke all on function public.tr_acces_priv_reconcilier() from public, anon, authenticated;
revoke all on function public.tr__acces_priv_nouveau_restaurant() from public, anon, authenticated;
revoke all on function public.tr__acces_priv_ligne(public.tr_acces_privilegies) from public, anon, authenticated;
revoke all on function public.tr__acces_priv_lire_fin(jsonb, date, date, boolean) from public, anon, authenticated;
revoke all on function public.tr_mon_acces_privilegie(uuid) from public, anon;
revoke all on function public.tr_acces_priv_tableau() from public, anon;
revoke all on function public.tr_acces_priv_liste(int, int, text, text, text, text, text, text, date, date, text, text) from public, anon;
revoke all on function public.tr_acces_priv_rechercher(text) from public, anon;
revoke all on function public.tr_acces_priv_creer(jsonb) from public, anon;
revoke all on function public.tr_acces_priv_modifier(uuid, jsonb) from public, anon;
revoke all on function public.tr_acces_priv_action(uuid, text, jsonb) from public, anon;
revoke all on function public.tr_acces_priv_historique(uuid, int, text) from public, anon;
revoke all on function public.tr_acces_priv_fiche(uuid) from public, anon;
grant execute on function public.tr_mon_acces_privilegie(uuid) to authenticated;
grant execute on function public.tr_acces_priv_tableau() to authenticated;
grant execute on function public.tr_acces_priv_liste(int, int, text, text, text, text, text, text, date, date, text, text) to authenticated;
grant execute on function public.tr_acces_priv_rechercher(text) to authenticated;
grant execute on function public.tr_acces_priv_creer(jsonb) to authenticated;
grant execute on function public.tr_acces_priv_modifier(uuid, jsonb) to authenticated;
grant execute on function public.tr_acces_priv_action(uuid, text, jsonb) to authenticated;
grant execute on function public.tr_acces_priv_historique(uuid, int, text) to authenticated;
grant execute on function public.tr_acces_priv_fiche(uuid) to authenticated;

-- ---------------------------------------------------------------------
-- 8. Synchronisation automatique (expirations, associations, alertes)
-- ---------------------------------------------------------------------
do $$ begin
  if exists (select 1 from pg_namespace where nspname = 'cron') then
    perform cron.unschedule(jobid) from cron.job where jobname = 'tr-acces-privilegies';
    perform cron.schedule('tr-acces-privilegies', '*/5 * * * *', 'select public.tr_acces_priv_reconcilier();');
  end if;
end $$;
