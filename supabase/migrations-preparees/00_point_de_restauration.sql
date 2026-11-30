-- TerangaResto — POINT DE RESTAURATION avant les migrations du 01/12 (à exécuter juste avant la mise en production).
-- Copie, DANS la base, de toutes les tables du schéma public + définitions des objets que les migrations remplacent.
-- Schéma non exposé par l'API (PostgREST ne publie que public) ; aucun droit pour anon / authenticated.
-- Ce n'est pas une sauvegarde hors site : il protège contre un problème causé par les migrations, pas contre la perte du projet.
create schema if not exists tr_restauration_20261201;
revoke all on schema tr_restauration_20261201 from public, anon, authenticated;
do $s$
declare t record;
begin
  for t in select tablename from pg_tables where schemaname = 'public' loop
    execute format('create table tr_restauration_20261201.%I as table public.%I', t.tablename, t.tablename);
  end loop;
end $s$;
create table tr_restauration_20261201._definitions as
  select 'fonction' as nature, p.proname::text as nom, pg_get_functiondef(p.oid) as definition
    from pg_proc p where p.pronamespace = 'public'::regnamespace
  union all
  select 'politique', schemaname || '.' || tablename || '.' || policyname,
         format('create policy %I on %I.%I as %s for %s to %s using (%s) with check (%s)', policyname, schemaname, tablename,
                permissive, cmd, array_to_string(roles, ','), coalesce(qual, 'true'), coalesce(with_check, 'true'))
    from pg_policies where schemaname = 'public'
  union all
  select 'privilege', table_name || ':' || grantee, string_agg(privilege_type, ',')
    from information_schema.role_table_grants where table_schema = 'public' and grantee in ('anon', 'authenticated')
    group by table_name, grantee;
