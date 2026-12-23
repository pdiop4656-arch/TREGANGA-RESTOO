-- RETOUR ARRIÈRE de 20261224_notifications_resend (+ _cron).
-- Supprime la planification et les fonctions ; CONSERVE les tables (journal, modèles, configuration)
-- pour ne perdre aucun historique. Les fonctions d'envoi adaptées retombent automatiquement sur leur
-- ancien HTML si tr_notif_habiller n'existe plus ; pour un retour complet, redéployer
-- clever-subscription-reminders v81, send-order-email v62 et rapid-processor v41 (sources archivées).
select cron.unschedule(jobid) from cron.job where jobname = 'tr-notifications-synchro';
drop function if exists public.tr_notif_tableau(text,date,date);
drop function if exists public.tr_notif_liste(int,int,text,text,text,text,text,date,date,text);
drop function if exists public.tr_notif_message(text);
drop function if exists public.tr_notif_automatismes(text,date,date);
drop function if exists public.tr_notif_bibliotheque();
drop function if exists public.tr_notif_apercu(text,text,jsonb);
drop function if exists public.tr_notif_appliquer(text,jsonb);
drop function if exists public.tr_notif_modeles_auth();
drop function if exists public.tr_notif_marquer_auth(text);
drop function if exists public.tr_notif_webhook(text,jsonb);
drop function if exists public.tr_notif_import_liste(jsonb);
drop function if exists public.tr_notif_import_detail(text,jsonb);
drop function if exists public.tr_notif_enregistrer_envoi(text,text,text,text,text,text,text);
drop function if exists public.tr_notif_bilan_synchro(jsonb,text);
drop function if exists public.tr_notif_secret(text);
drop function if exists public.tr_notif_secret_enregistrer(text,text,text);
drop function if exists public.tr_notif_habiller(text,text,text,text,text,jsonb);
drop function if exists public.tr_notif_exemple(text);
drop function if exists public.tr__notif_appliquer_statut(text,text,timestamptz,text,jsonb);
drop function if exists public.tr__notif_bornes(text,date,date);
drop function if exists public.tr__notif_perso(jsonb);
drop function if exists public.tr__notif_esc(text);
drop function if exists public.tr__notif_masquer(text,text);
drop function if exists public.tr__notif_rang(text);
drop function if exists public.tr__notif_statut(text);
drop function if exists public.tr__notif_classer(text,text,jsonb);
