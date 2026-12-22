-- Retour arrière de 20261223_acces_privilegies.sql
-- 1) Rend à chaque restaurant projeté son état commercial d'origine (règles normales d'abonnement).
-- 2) Retire la synchronisation, le déclencheur et les fonctions.
-- 3) Rétablit enforce_plan_downgrade_only() à l'identique.
-- Les tables tr_acces_privilegies et tr_acces_privilegies_historique sont CONSERVÉES (aucune donnée supprimée).

do $$ declare a record; begin
  for a in select id from public.tr_acces_privilegies where projete loop
    update public.tr_acces_privilegies set statut_admin = 'suspendu', suspendu_le = now() where id = a.id and statut_admin = 'actif';
    perform public.tr__acces_priv_appliquer(a.id);
  end loop;
end $$;

do $$ begin
  if exists (select 1 from pg_namespace where nspname = 'cron') then
    perform cron.unschedule(jobid) from cron.job where jobname = 'tr-acces-privilegies';
  end if;
end $$;

drop trigger if exists zz_tr_acces_priv_nouveau_restaurant on public.restaurants;

drop function if exists public.tr_acces_priv_fiche(uuid);
drop function if exists public.tr_acces_priv_historique(uuid, int, text);
drop function if exists public.tr_acces_priv_action(uuid, text, jsonb);
drop function if exists public.tr_acces_priv_modifier(uuid, jsonb);
drop function if exists public.tr_acces_priv_creer(jsonb);
drop function if exists public.tr__acces_priv_lire_fin(jsonb, date, date, boolean);
drop function if exists public.tr_acces_priv_rechercher(text);
drop function if exists public.tr_acces_priv_liste(int, int, text, text, text, text, text, text, date, date, text, text);
drop function if exists public.tr_acces_priv_tableau();
drop function if exists public.tr__acces_priv_ligne(public.tr_acces_privilegies);
drop function if exists public.tr_mon_acces_privilegie(uuid);
drop function if exists public.tr__acces_priv_nouveau_restaurant();
drop function if exists public.tr_acces_priv_reconcilier();
drop function if exists public.tr__acces_priv_associer(uuid);
drop function if exists public.tr__acces_priv_appliquer(uuid);
drop function if exists public.tr__acces_priv_journal(uuid, text, jsonb, jsonb, text);
drop function if exists public.tr__acces_priv_etat_resto(public.restaurants);
drop function if exists public.tr__acces_priv_fin(date, int, text);
drop function if exists public.tr_acces_privilegie_actif(uuid);
drop function if exists public.tr__acces_priv_statut(public.tr_acces_privilegies);
drop function if exists public.tr__aujourdhui_dakar();

CREATE OR REPLACE FUNCTION public.enforce_plan_downgrade_only()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
declare
  jwt_role text;
  is_super boolean;
begin
  -- Échappatoire pour une intervention manuelle légitime (SQL Editor,
  -- connecté en tant que superutilisateur Postgres) : les triggers ne
  -- sont JAMAIS court-circuités par le statut superutilisateur (contrairement
  -- à RLS), donc sans cette vérification, même vous ne pourriez plus
  -- corriger un dossier à la main depuis le SQL Editor sans désactiver
  -- ce trigger au préalable.
  select coalesce(rolsuper, false) into is_super from pg_roles where rolname = current_user;
  if is_super then
    return new;
  end if;

  -- Deux vérifications INDÉPENDANTES pour détecter un appel service_role
  -- (utilisé exclusivement par paytech-checkout / paytech-webhook), pas
  -- une seule hypothèse non vérifiée sur le fonctionnement de Supabase :
  -- 1) current_user, le rôle Postgres réellement actif pour la session —
  --    Supabase y bascule quand la clé service_role est utilisée ;
  -- 2) le claim "role" du jeton JWT porté par la requête, lu directement
  --    depuis request.jwt.claims (même mécanisme que les fonctions
  --    d'aide auth.role()/auth.uid() de Supabase), indépendant de la
  --    façon dont Supabase mappe ce claim vers le rôle Postgres actif.
  -- Si les deux mécanismes ne concordaient pas pour une raison
  -- quelconque, il suffit que L'UN des deux confirme service_role pour
  -- laisser passer — mais aucun des deux n'est falsifiable par un
  -- navigateur classique (le rôle Postgres est fixé par Supabase selon
  -- la clé API utilisée, jamais choisi par le client ; le claim JWT est
  -- signé et vérifié avant d'atteindre Postgres).
  jwt_role := '';
  begin
    jwt_role := coalesce(current_setting('request.jwt.claims', true)::json->>'role', '');
  exception when others then
    jwt_role := '';
  end;
  if current_user = 'service_role' or jwt_role = 'service_role' then
    return new;
  end if;

  -- Pour authenticated (et tout autre rôle qui ne serait pas
  -- service_role ni superutilisateur) : "plan" peut rester inchangé
  -- (les mises à jour de paramètres normales renvoient souvent la même
  -- valeur sans la modifier — ça ne doit jamais être bloqué), ou passer
  -- explicitement à 'free'. Toute autre nouvelle valeur — notamment
  -- 'starter' ou 'pro' — est refusée : ces forfaits ne peuvent être
  -- accordés que par une confirmation de paiement réelle, jamais par
  -- ce chemin.
  if new.plan is distinct from old.plan and new.plan <> 'free' then
    raise exception 'Le forfait "%" ne peut être activé que via une confirmation de paiement PayTech réelle, pas par une mise à jour directe.', new.plan
      using errcode = '42501';
  end if;

  return new;
end;
$function$;
