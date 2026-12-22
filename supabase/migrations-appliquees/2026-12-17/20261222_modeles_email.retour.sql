-- Retour arrière de la bibliothèque de modèles e-mail : Mail collectif revient au rendu historique.
drop trigger if exists tr_admin_campagne_modele on public.tr_admin_campaigns;
drop function if exists public.tr_admin_campagne_appliquer_modele();
drop function if exists public.tr_admin_modele_action(uuid, text);
drop function if exists public.tr_admin_modele_enregistrer(uuid, text, text, text);
drop function if exists public.tr_admin_bibliotheque_liste();
drop function if exists public.tr_email_rendre(text, text, text);
drop function if exists public.tr_email_nettoyer(text);
-- Les tables tr_admin_modele_choix et tr_admin_modeles_email sont conservées (modèles personnalisés) ; les supprimer seulement après export.
