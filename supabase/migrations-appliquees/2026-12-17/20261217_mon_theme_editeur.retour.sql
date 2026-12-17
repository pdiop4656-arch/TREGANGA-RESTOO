-- Retour de l'éditeur « Mon thème » : fonctions retirées, les sites reviennent à l'affichage sans surcharges.
-- Les tables tr_theme_perso_sites et tr_theme_perso_versions sont CONSERVÉES (travail des restaurateurs).
drop function if exists public.tr_theme_perso_public(uuid);
drop function if exists public.tr_theme_perso_restaurer(uuid, uuid, bigint);
drop function if exists public.tr_theme_perso_abandonner(uuid, uuid);
drop function if exists public.tr_theme_perso_publier(uuid, uuid, timestamptz);
drop function if exists public.tr_theme_perso_enregistrer(uuid, uuid, jsonb, timestamptz);
drop function if exists public.tr_theme_perso_lire(uuid);
drop function if exists public.tr__theme_perso_exiger(uuid, uuid, boolean);
drop function if exists public.tr__theme_perso_theme(uuid);
drop function if exists public.tr__theme_perso_valider(jsonb);
