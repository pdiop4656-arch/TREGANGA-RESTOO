-- Retour du paiement PayTech des thèmes. La table tr_theme_paiements et la colonne mode_paiement sont CONSERVÉES
-- (traces financières) ; seules les fonctions sont retirées. Les achats confirmés restent confirmés.
drop function if exists public.tr_theme_paiement_preparer(uuid, uuid);
drop function if exists public.tr_theme_paiement_demande(text, text, text, text, text);
drop function if exists public.tr_theme_paiement_finaliser(text, text, int);
drop function if exists public.tr_theme_paiement_etat(uuid, uuid);
drop function if exists public.tr_admin_theme_paiements();
