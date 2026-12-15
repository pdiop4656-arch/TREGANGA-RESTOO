-- Retour arrière de 20261215_fiabilite_journal_erreurs.sql : copie de sauvegarde, puis suppression des seuls objets créés.
begin;
create schema if not exists sauvegarde_fiabilite;
do $$ declare t text; s text := to_char(now(), 'YYYYMMDD_HH24MI'); begin
  foreach t in array array['tr_erreurs_client','tr_appels_compteurs','tr_erreurs_alertes'] loop
    if to_regclass('public.' || t) is not null then execute format('create table sauvegarde_fiabilite.%I as table public.%I', t || '_' || s, t); end if;
  end loop;
end $$;
drop function if exists public.tr_admin_erreur_alerte_resoudre(bigint);
drop function if exists public.tr_admin_erreurs_tableau(int);
drop function if exists public.tr_signaler_erreurs(jsonb, jsonb);
drop function if exists public.tr__assainir(text, int);
drop table if exists public.tr_erreurs_alertes;
drop table if exists public.tr_appels_compteurs;
drop table if exists public.tr_erreurs_client;
commit;
-- Le module navigateur assets/js/commun/01b-fiabilite.js ignore silencieusement l'absence de tr_signaler_erreurs.
