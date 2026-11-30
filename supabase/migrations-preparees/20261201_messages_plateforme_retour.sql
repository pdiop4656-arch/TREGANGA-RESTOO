drop function if exists public.tr_messages_restaurant(uuid);
drop function if exists public.tr_admin_message_activer(uuid, boolean);
drop function if exists public.tr_admin_message_enregistrer(jsonb);
drop function if exists public.tr_admin_messages_liste();
drop function if exists public.tr_message_etat(public.tr_messages_plateforme);
drop table if exists public.tr_messages_plateforme;
