-- TEST DU 29/11 (transaction annulée) : s'applique sans erreur ; anon perd owner_id, created et
-- order_notification_email* ; toutes les colonnes lues par la vitrine de la branche restent accordées.
-- À VÉRIFIER après levée du 402, AVANT application : abonnement Realtime de la vitrine (droits par colonne).
-- Ne pas appliquer tant que la production (a816971) demande encore les colonnes e-mail en anon.
-- PRÉPARÉ, NON EXÉCUTÉ. Colonnes de public.restaurants lisibles par les visiteurs (rôle anon).
-- PRÉREQUIS OBLIGATOIRE : déployer d'abord le correctif du site (voir README, § 1), sinon la requête
-- de la vitrine qui demande encore order_notification_email* échouerait (erreur 42501).
begin;
revoke select on public.restaurants from anon;
grant select (id, created_at, name, slug, type, primary_color, secondary_color, text_color, address, city, phone,
  hours, delivery, social, show_map, maps_link, notifications_enabled, order_notification_channel, is_published,
  hero_title, hero_subtitle, logo_data_url, cover_data_url, subscription_status, billing_cycle, trial_ends_at,
  current_period_end, last_renewed_at, plan, payment_toggles)
  on public.restaurants to anon;
-- Ne sont plus lisibles par anon : owner_id, created, order_notification_email, order_notification_email_verified,
-- order_notification_email_pending, order_notification_email_code_hash, _code_expires_at, _code_sent_at.
-- Les politiques RLS (quelles lignes) ne changent pas.
commit;

-- Privilèges inutiles pour l'API (défense en profondeur ; PostgREST n'utilise ni TRUNCATE, ni TRIGGER, ni REFERENCES)
revoke truncate, trigger, references on all tables in schema public from anon, authenticated;

-- RETOUR ARRIÈRE :
-- grant select on public.restaurants to anon;
-- grant truncate, trigger, references on all tables in schema public to anon, authenticated;

-- TESTS (après levée du 402) :
--  1. vitrine ?resto=…, sous-domaine, domaine personnalisé : affichage complet ;
--  2. en anon : select owner_id from restaurants -> erreur 42501 (attendu) ;
--  3. gestionnaire connecté : paramètres, e-mail de réception, abonnement inchangés (rôle authenticated non modifié).
