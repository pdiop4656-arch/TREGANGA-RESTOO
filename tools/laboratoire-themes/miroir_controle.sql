-- Banc LOCAL uniquement : colonnes et tables de production nécessaires au Centre de contrôle (mêmes noms et types
-- que la base de production, relevés le 16 déc. 2026), avec un jeu de données d'essai varié et daté.
alter table public.orders add column if not exists status text, add column if not exists created_at timestamptz default now(), add column if not exists num text;
alter table public.restaurants add column if not exists created boolean, add column if not exists created_at timestamptz default now();
create table if not exists public.payments (id uuid primary key default gen_random_uuid(), restaurant_id uuid, ref_command text, amount numeric, billing_cycle text,
  status text, created_at timestamptz default now(), confirmed_at timestamptz, plan text);
create table if not exists public.tr_system_health_checks (id uuid primary key default gen_random_uuid(), run_id uuid, service_key text, service_name text, status text,
  checked_at timestamptz, latency_ms int, http_status int, message text, created_at timestamptz default now());
create table if not exists public.tr_system_health_incidents (id uuid primary key default gen_random_uuid(), service_key text, service_name text, severity text, message text,
  started_at timestamptz, last_seen_at timestamptz, resolved_at timestamptz, created_at timestamptz default now());
create table if not exists public.tr_erreurs_client (id bigint generated always as identity primary key, cree_le timestamptz default now(), user_id uuid, fonction text, message text);
delete from public.orders where num like 'BANC-%';
insert into public.orders (id, restaurant_id, total, status, created_at, num)
select gen_random_uuid(), (select id from public.restaurants order by id limit 1 offset (g % 2)), 1500 + g * 250,
       (array['new','preparing','ready','completed','cancelled'])[1 + g % 5], now() - (g || ' days')::interval - interval '3 hours', 'BANC-' || g
from generate_series(0, 44) g;
delete from public.payments where ref_command like 'BANC-%';
insert into public.payments (restaurant_id, ref_command, amount, billing_cycle, status, created_at, confirmed_at, plan)
select (select id from public.restaurants order by id limit 1 offset (g % 2)), 'BANC-' || g, 5000 + g * 1000, 'monthly',
       (array['confirmed','pending','failed','confirmed'])[1 + g % 4], now() - (g * 4 || ' days')::interval,
       case when g % 4 in (0, 3) then now() - (g * 4 || ' days')::interval end, (array['starter','pro'])[1 + g % 2]
from generate_series(0, 11) g;
delete from public.tr_system_health_checks where message = 'banc';
insert into public.tr_system_health_checks (service_key, service_name, status, checked_at, latency_ms, message) values
 ('supabase_db', 'Base de données', 'operational', now() - interval '5 minutes', 42, 'banc'), ('paytech', 'PayTech', 'degraded', now() - interval '6 minutes', 900, 'banc');
