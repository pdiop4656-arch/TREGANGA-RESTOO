-- TerangaResto — Canaux de notification : état réel par restaurant et suivi des envois e-mail.
-- Migration ADDITIVE : une table et deux fonctions nouvelles, aucune table existante modifiée.
-- Retour arrière : supabase/migrations-preparees/20261201_canaux_detail_retour.sql
--
-- Trois notions distinctes pour chaque canal :
--   1. disponibilité globale (décidée par l'administration, tr_canaux_plateforme.disponible / etat_force / etat_service) ;
--   2. activation par défaut des NOUVEAUX restaurants (tr_canaux_plateforme.actif_par_defaut) ;
--   3. choix individuel de chaque restaurant (restaurants.order_notification_channel ; null = aucun canal choisi).

-- Suivi réel des e-mails de commande : écrit uniquement par la fonction Edge send-order-email (rôle service).
create table if not exists public.tr_envois_email_commande (
  id bigint generated always as identity primary key,
  restaurant_id uuid not null,
  order_id uuid,
  statut text not null check (statut in ('envoye', 'echec', 'ignore')),
  motif text,
  cree_le timestamptz not null default now()
);
create index if not exists tr_envois_email_commande_le on public.tr_envois_email_commande (cree_le desc);
create index if not exists tr_envois_email_commande_resto on public.tr_envois_email_commande (restaurant_id, cree_le desc);
alter table public.tr_envois_email_commande enable row level security;
-- Aucune politique : ni les navigateurs (anon, authenticated) ni les restaurants n'y accèdent.
revoke all on public.tr_envois_email_commande from anon, authenticated;

-- Statut individuel d'un restaurant pour un canal, tel qu'il doit être affiché.
--   actif              : le restaurant l'a activé et le canal est utilisable ;
--   desactive_restaurant : le restaurant ne l'a pas activé alors qu'il le pourrait ;
--   bloque_global      : le canal est indisponible ou verrouillé par TerangaResto (le choix éventuel est conservé) ;
--   impose             : TerangaResto impose ce canal.
create or replace function public.tr_canal_statut_restaurant(p_canal text, p_choix text)
returns text language sql stable security definer set search_path = public as $$
  select case
    when not coalesce((e->>'utilisable')::boolean, false) then 'bloque_global'
    when e->>'etat_force' = 'active' then 'impose'
    when p_choix = p_canal then 'actif'
    when coalesce((e->>'verrouille')::boolean, false) then 'bloque_global'
    else 'desactive_restaurant' end
  from (select public.tr_canal_effectif(p_canal) e) x;
$$;
revoke all on function public.tr_canal_statut_restaurant(text, text) from public, anon;
grant execute on function public.tr_canal_statut_restaurant(text, text) to authenticated;

-- Vue détaillée des canaux pour l'administration (lecture seule).
create or replace function public.tr_admin_pa_canaux_detail()
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare total int;
begin
  perform public.tr_exiger_admin_plateforme();
  select count(*) into total from public.restaurants;
  return jsonb_build_object(
    'mesure_le', now(),
    'restaurants_total', total,
    'canaux', coalesce((select jsonb_agg(jsonb_build_object(
        'canal', c.canal, 'libelle', c.libelle,
        'disponible', c.disponible, 'actif_par_defaut', c.actif_par_defaut, 'modifiable_par_restaurant', c.modifiable_par_restaurant,
        'etat_force', c.etat_force, 'etat_service', c.etat_service, 'fournisseur', c.fournisseur, 'fournisseur_pret', c.fournisseur_pret,
        'effectif', public.tr_canal_effectif(c.canal),
        'maj_le', c.maj_le,
        'maj_par', coalesce((select j.admin_email from public.tr_journal_plateforme j where j.element = 'canal:' || c.canal order by j.cree_le desc limit 1),
                            (select u.email from auth.users u where u.id = c.maj_par)),
        'nouveaux_restaurants_recevront', coalesce(public.tr_canal_par_defaut() = c.canal, false),
        'compteurs', (select jsonb_build_object(
            'utilisent', count(*) filter (where s = 'actif' or s = 'impose'),
            'desactive_par_restaurant', count(*) filter (where s = 'desactive_restaurant'),
            'bloques_globalement', count(*) filter (where s = 'bloque_global'),
            'choix_conserves_mais_bloques', count(*) filter (where s = 'bloque_global' and r.order_notification_channel = c.canal),
            'adresse_ou_numero_manquant', count(*) filter (where r.order_notification_channel = c.canal and (
                (c.canal = 'email' and coalesce(r.order_notification_email, '') = '')
                or (c.canal = 'whatsapp' and not exists (select 1 from public.restaurant_order_whatsapp_recipients w where w.restaurant_id = r.id and w.is_active)))))
          from public.restaurants r cross join lateral (select public.tr_canal_statut_restaurant(c.canal, r.order_notification_channel) s) st),
        'service_reel', case c.canal
          when 'email' then (select jsonb_build_object('source', 'Envois enregistrés par la fonction send-order-email',
              'envoyes_7j', count(*) filter (where statut = 'envoye'), 'echecs_7j', count(*) filter (where statut = 'echec'),
              'ignores_7j', count(*) filter (where statut = 'ignore'), 'dernier_envoi_reussi', max(cree_le) filter (where statut = 'envoye'),
              'derniere_erreur', (select motif from public.tr_envois_email_commande where statut = 'echec' order by cree_le desc limit 1))
            from public.tr_envois_email_commande where cree_le > now() - interval '7 days')
          when 'whatsapp' then (select jsonb_build_object('source', 'Table order_notification_deliveries',
              'envoyes_7j', count(*) filter (where status = 'sent'), 'echecs_7j', count(*) filter (where status = 'failed'),
              'en_attente', count(*) filter (where status in ('pending', 'processing')), 'dernier_envoi_reussi', max(sent_at))
            from public.order_notification_deliveries where channel::text = 'whatsapp' and created_at > now() - interval '7 days')
          else jsonb_build_object('source', 'Aucun suivi d''envoi pour ce canal') end,
        'historique', coalesce((select jsonb_agg(jsonb_build_object('le', j.cree_le, 'par', j.admin_email, 'avant', j.ancienne_valeur, 'apres', j.nouvelle_valeur, 'details', j.details) order by j.cree_le desc)
            from (select * from public.tr_journal_plateforme where element = 'canal:' || c.canal order by cree_le desc limit 8) j), '[]'::jsonb)
      ) order by c.ordre) from public.tr_canaux_plateforme c), '[]'::jsonb),
    'restaurants', coalesce((select jsonb_agg(jsonb_build_object(
        'id', r.id, 'nom', r.name, 'slug', r.slug, 'choix', r.order_notification_channel,
        'email', r.order_notification_email, 'email_verifie', r.order_notification_email_verified,
        'whatsapp_numeros', (select count(*) from public.restaurant_order_whatsapp_recipients w where w.restaurant_id = r.id and w.is_active),
        'statuts', (select jsonb_object_agg(c.canal, public.tr_canal_statut_restaurant(c.canal, r.order_notification_channel)) from public.tr_canaux_plateforme c),
        'dernier_email', (select jsonb_build_object('le', e.cree_le, 'statut', e.statut, 'motif', e.motif) from public.tr_envois_email_commande e where e.restaurant_id = r.id order by e.cree_le desc limit 1)
      ) order by lower(r.name)) from public.restaurants r), '[]'::jsonb));
end $$;
revoke all on function public.tr_admin_pa_canaux_detail() from public, anon;
grant execute on function public.tr_admin_pa_canaux_detail() to authenticated;
