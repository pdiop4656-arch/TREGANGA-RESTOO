-- Socle LOCAL de test (jamais à appliquer en production) : reproduit le strict nécessaire de Supabase
-- (rôles anon/authenticated, auth.users, auth.uid()) et des objets TerangaResto déjà en production
-- dont dépend le Laboratoire (copiés des migrations appliquées le 30/11 : tr_restaurant_can,
-- tr_admins_plateforme, tr_est_admin_plateforme, tr_exiger_admin_plateforme, tr_journal_plateforme,
-- tr_journal_inalterable, tr_journaliser). Tables restaurants/staff réduites aux colonnes utilisées.
do $$ begin
  if not exists (select 1 from pg_roles where rolname='anon') then create role anon nologin; end if;
  if not exists (select 1 from pg_roles where rolname='authenticated') then create role authenticated nologin; end if;
end $$;
create schema if not exists auth;
grant usage on schema auth to anon, authenticated;
grant usage on schema public to anon, authenticated;
create table auth.users (id uuid primary key default gen_random_uuid(), email text, email_confirmed_at timestamptz default now());
create or replace function auth.uid() returns uuid language sql stable as $$
  select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
grant execute on function auth.uid() to anon, authenticated;

create table public.restaurants (
  id uuid primary key default gen_random_uuid(), owner_id uuid, name text not null, slug text unique,
  plan text default 'free', subscription_status text default 'trialing', trial_ends_at timestamptz default now() + interval '10 days',
  current_period_end timestamptz, created_at timestamptz default now(), products_marker int default 0, is_published boolean default true, hours jsonb);
create table public.staff (id uuid primary key default gen_random_uuid(), restaurant_id uuid references public.restaurants(id),
  user_id uuid, status text default 'Actif', role text, permissions jsonb default '[]'::jsonb);
-- Données métier témoins (doivent rester intactes après tout changement de thème).
create table public.products (id uuid primary key default gen_random_uuid(), restaurant_id uuid references public.restaurants(id), name text, price int,
  cat text, "desc" text, active boolean default true, available boolean default true, photo text, variants jsonb, created_at timestamptz default now());
create table public.categories (id uuid primary key default gen_random_uuid(), restaurant_id uuid references public.restaurants(id), key text, label text, sort_order int default 0, visible_on_home boolean default true);
create table public.orders (id uuid primary key default gen_random_uuid(), restaurant_id uuid references public.restaurants(id), total int);
grant select on public.restaurants to anon, authenticated;

create or replace function public.tr_restaurant_can(r_id uuid, p_section text)
returns boolean language sql stable security definer set search_path = public as $fn$
  select exists (select 1 from public.restaurants r where r.id = r_id and r.owner_id = auth.uid())
      or exists (select 1 from public.staff s
                 where s.restaurant_id = r_id and s.user_id = auth.uid() and s.status = 'Actif'
                   and (s.role = 'Administrateur'
                        or (p_section is not null and jsonb_typeof(s.permissions) = 'array' and s.permissions ? p_section)));
$fn$;
revoke all on function public.tr_restaurant_can(uuid, text) from public, anon;
grant execute on function public.tr_restaurant_can(uuid, text) to authenticated;

create table public.tr_admins_plateforme (user_id uuid primary key references auth.users(id) on delete cascade, ajoute_le timestamptz not null default now());
alter table public.tr_admins_plateforme enable row level security;
revoke all on table public.tr_admins_plateforme from anon, authenticated;
create or replace function public.tr_est_admin_plateforme()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.tr_admins_plateforme a join auth.users u on u.id = a.user_id
                 where a.user_id = auth.uid() and u.email_confirmed_at is not null);
$$;
revoke all on function public.tr_est_admin_plateforme() from public, anon;
grant execute on function public.tr_est_admin_plateforme() to authenticated;
create or replace function public.tr_exiger_admin_plateforme()
returns void language plpgsql stable security definer set search_path = public as $$
begin
  if not public.tr_est_admin_plateforme() then
    raise exception 'Accès réservé à l''administration de la plateforme.' using errcode = '42501';
  end if;
end $$;
revoke all on function public.tr_exiger_admin_plateforme() from public, anon, authenticated;
create table public.tr_journal_plateforme (id bigint generated always as identity primary key, cree_le timestamptz not null default now(),
  admin_id uuid, admin_email text, categorie text not null, element text not null, ancienne_valeur jsonb, nouvelle_valeur jsonb,
  resultat text not null default 'succes', details jsonb);
alter table public.tr_journal_plateforme enable row level security;
revoke all on table public.tr_journal_plateforme from anon, authenticated;
create or replace function public.tr_journal_inalterable() returns trigger language plpgsql as $$
begin raise exception 'Le journal de la plateforme ne peut être ni modifié ni effacé.' using errcode = '42501'; end $$;
create trigger tr_journal_inalterable before update or delete on public.tr_journal_plateforme for each row execute function public.tr_journal_inalterable();
create or replace function public.tr_journaliser(p_categorie text, p_element text, p_ancien jsonb, p_nouveau jsonb,
                                                 p_resultat text default 'succes', p_details jsonb default null)
returns void language plpgsql security definer set search_path = public as $$
begin
  insert into public.tr_journal_plateforme (admin_id, admin_email, categorie, element, ancienne_valeur, nouvelle_valeur, resultat, details)
  values (auth.uid(), (select lower(email) from auth.users where id = auth.uid()), p_categorie, left(p_element, 200),
          p_ancien, p_nouveau, p_resultat, p_details);
end $$;
revoke all on function public.tr_journaliser(text, text, jsonb, jsonb, text, jsonb) from public, anon, authenticated;

-- Copies (production) utilisées par les réservations : membre du restaurant et restaurant ouvert au public.
create or replace function public.is_restaurant_staff(r_id uuid) returns boolean language sql security definer set search_path = public as $fn$
  select exists (select 1 from public.restaurants r where r.id = r_id and r.owner_id = auth.uid())
      or exists (select 1 from public.staff s where s.restaurant_id = r_id and s.user_id = auth.uid() and s.status = 'Actif');
$fn$;
create or replace function public.is_restaurant_live(r_id uuid) returns boolean language sql security definer set search_path = public as $fn$
  select r.is_published and ((r.subscription_status = 'trialing' and (r.trial_ends_at is null or r.trial_ends_at > now()))
    or (r.subscription_status in ('active','cancelled','pending_payment') and (r.current_period_end is null or r.current_period_end > now())))
  from public.restaurants r where r.id = r_id;
$fn$;
