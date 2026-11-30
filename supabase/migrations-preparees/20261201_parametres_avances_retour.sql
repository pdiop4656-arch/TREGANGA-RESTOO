-- Retour arrière de 20261201_parametres_avances.sql (à n'exécuter que sur décision explicite).
begin;
drop trigger if exists zz_tr_appliquer_parametres_restaurant on public.restaurants;
drop trigger if exists zz_tr_controle_commande_plateforme on public.orders;
drop trigger if exists zz_tr_controle_envoi_canal on public.order_notification_deliveries;
drop trigger if exists zz_tr_controle_avis on public.reviews;
drop trigger if exists zz_tr_controle_domaines on public.domain_orders;
create or replace function public.trg_default_order_notification_channel()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.order_notification_channel is null then new.order_notification_channel := 'whatsapp'; end if;
  return new;
end $$;
-- Les tables tr_canaux_plateforme, tr_fonctionnalites_plateforme, tr_journal_plateforme et tr_admins_plateforme
-- sont conservées (journal inaltérable) ; les fonctions tr_admin_pa_* peuvent rester sans effet.
commit;
