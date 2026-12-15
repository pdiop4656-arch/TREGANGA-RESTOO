-- TerangaResto — RETOUR ARRIÈRE du Laboratoire de thèmes v2 (à exécuter AVANT 20261214_laboratoire_themes_retour.sql).
-- Ne touche à aucune table métier. Les nouvelles tables v2 sont COPIÉES dans le schéma sauvegarde_theme_lab
-- avant d'être retirées ; les fichiers du compartiment « theme-medias » ne sont PAS supprimés (seules les
-- politiques d'écriture sont retirées). Les colonnes ajoutées aux tables du Laboratoire restent en place
-- (sans effet pour la v1) afin de ne perdre aucune donnée.
begin;
create schema if not exists sauvegarde_theme_lab;
do $$
declare t text; suffixe text := to_char(now(), 'YYYYMMDD_HH24MI');
begin
  foreach t in array array['tr_theme_ressources','tr_theme_ressources_versions','tr_theme_ia_journal'] loop
    if to_regclass('public.' || t) is not null then
      execute format('create table sauvegarde_theme_lab.%I as table public.%I', t || '_' || suffixe, t);
    end if;
  end loop;
end $$;
drop policy if exists "theme medias admin insert" on storage.objects;
drop policy if exists "theme medias admin update" on storage.objects;
drop policy if exists "theme medias admin delete" on storage.objects;
drop policy if exists "theme medias admin select" on storage.objects;
drop function if exists public.tr_admin_theme_presentation(uuid, jsonb);
drop function if exists public.tr_admin_theme_ressources(text, text, text, boolean, boolean, int, int);
drop function if exists public.tr_admin_theme_ressources(text, text, text, boolean, boolean, int, int, boolean, uuid[]);
drop function if exists public.tr_admin_theme_installer_fournis(jsonb, jsonb);
drop function if exists public.tr_admin_theme_securite();
drop function if exists public.tr_admin_theme_ressources_compteurs();
drop function if exists public.tr_admin_theme_ressource_enregistrer(uuid, jsonb);
drop function if exists public.tr_admin_theme_ressource_action(uuid, text);
drop function if exists public.tr_admin_theme_ressource_versions(uuid);
drop function if exists public.tr__theme_ressource_utilisations(uuid);
drop function if exists public.tr_admin_theme_produits(uuid, text, text);
drop function if exists public.tr_admin_theme_restaurants_apercu(text);
drop function if exists public.tr_admin_theme_ia_autoriser(text, text);
drop function if exists public.tr_admin_theme_exporter(uuid);
drop table if exists public.tr_theme_ressources_versions;
drop table if exists public.tr_theme_ressources;
drop table if exists public.tr_theme_ia_journal;
-- Les thèmes au statut v2 « creation » / « valide » redeviennent « brouillon » / « attente » (statuts v1).
update public.tr_themes set statut = 'brouillon' where statut = 'creation';
update public.tr_themes set statut = 'attente' where statut = 'valide';
commit;
-- Pour revenir complètement à la v1 : redéployer le front v1 (commit c0fbe8b) puis réappliquer
-- supabase/migrations-appliquees/2026-12-14/20261214_laboratoire_themes.sql (fonctions v1, CREATE OR REPLACE).
