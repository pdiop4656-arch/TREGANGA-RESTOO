-- Retour arrière de 20261201_canaux_detail.sql (n'efface que ce que cette migration a créé).
drop function if exists public.tr_admin_pa_canaux_detail();
drop function if exists public.tr_canal_statut_restaurant(text, text);
drop table if exists public.tr_envois_email_commande;
