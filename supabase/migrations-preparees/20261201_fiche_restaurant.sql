-- TerangaResto — Fiche détaillée d'un restaurant pour l'administration (lecture seule).
-- Migration ADDITIVE. Retour arrière : drop function public.tr_admin_restaurant_fiche(uuid);
create or replace function public.tr_admin_restaurant_fiche(p_id uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare r public.restaurants;
begin
  perform public.tr_exiger_admin_plateforme();
  select * into r from public.restaurants where id = p_id;
  if not found then raise exception 'Restaurant introuvable.' using errcode = 'P0002'; end if;
  return jsonb_build_object(
    'restaurant', jsonb_build_object('id', r.id, 'nom', r.name, 'slug', r.slug, 'cree_le', r.created_at, 'publie', r.is_published, 'ville', r.city, 'telephone', r.phone,
        'type', r.type, 'logo', r.logo_data_url is not null),
    'proprietaire', (select jsonb_build_object('email', u.email, 'confirme', u.email_confirmed_at is not null, 'inscrit_le', u.created_at, 'derniere_connexion', u.last_sign_in_at)
                       from auth.users u where u.id = r.owner_id),
    'abonnement', jsonb_build_object('formule', r.plan, 'statut', r.subscription_status, 'cycle', r.billing_cycle, 'fin_essai', r.trial_ends_at,
        'fin_periode', r.current_period_end, 'dernier_renouvellement', r.last_renewed_at),
    'paiements', jsonb_build_object('confirmes', (select count(*) from public.payments where restaurant_id = p_id and status = 'confirmed'),
        'montant_total', (select coalesce(sum(amount), 0) from public.payments where restaurant_id = p_id and status = 'confirmed'),
        'derniers', coalesce((select jsonb_agg(jsonb_build_object('le', created_at, 'montant', amount, 'statut', status, 'formule', plan) order by created_at desc)
                               from (select * from public.payments where restaurant_id = p_id order by created_at desc limit 5) x), '[]'::jsonb)),
    'commandes', jsonb_build_object('total', (select count(*) from public.orders where restaurant_id = p_id),
        '30j', (select count(*) from public.orders where restaurant_id = p_id and created_at > now() - interval '30 days'),
        'chiffre_30j', (select coalesce(sum(total), 0) from public.orders where restaurant_id = p_id and created_at > now() - interval '30 days'),
        'derniere', (select max(created_at) from public.orders where restaurant_id = p_id)),
    'catalogue', jsonb_build_object('produits', (select count(*) from public.products where restaurant_id = p_id),
        'categories', (select count(*) from public.categories where restaurant_id = p_id)),
    'personnel', coalesce((select jsonb_agg(jsonb_build_object('nom', name, 'email', email, 'role', role, 'statut', status) order by name)
                             from public.staff where restaurant_id = p_id), '[]'::jsonb),
    'canaux', jsonb_build_object('choix', r.order_notification_channel, 'email', r.order_notification_email, 'email_verifie', r.order_notification_email_verified,
        'statuts', (select jsonb_object_agg(c.canal, public.tr_canal_statut_restaurant(c.canal, r.order_notification_channel)) from public.tr_canaux_plateforme c),
        'whatsapp_numeros', (select count(*) from public.restaurant_order_whatsapp_recipients w where w.restaurant_id = p_id and w.is_active),
        'derniers_emails', coalesce((select jsonb_agg(jsonb_build_object('le', cree_le, 'statut', statut, 'motif', motif) order by cree_le desc)
                                      from (select * from public.tr_envois_email_commande where restaurant_id = p_id order by cree_le desc limit 5) x), '[]'::jsonb)),
    'domaines', coalesce((select jsonb_agg(jsonb_build_object('domaine', domain, 'statut', status, 'expire_le', expires_at) order by created_at desc)
                            from public.domain_orders where restaurant_id = p_id), '[]'::jsonb),
    'rappels', coalesce((select jsonb_agg(jsonb_build_object('type', reminder_type, 'envoye_le', sent_at) order by sent_at desc)
                           from (select * from public.subscription_reminders where restaurant_id = p_id order by sent_at desc nulls last limit 5) x), '[]'::jsonb),
    'assistance', coalesce((select jsonb_agg(jsonb_build_object('statut', statut, 'motif', motif, 'demande_le', demande_le, 'repondu_le', repondu_le, 'expire_le', expire_le) order by demande_le desc)
                              from (select * from public.tr_acces_assistance where restaurant_id = p_id and demande_par is not null order by demande_le desc limit 5) x), '[]'::jsonb),
    'historique', coalesce((select jsonb_agg(jsonb_build_object('le', le, 'action', action, 'par', admin_email) order by le desc)
                              from (select * from public.tr_actions_assistance where restaurant_id = p_id order by le desc limit 10) x), '[]'::jsonb));
end $$;
revoke all on function public.tr_admin_restaurant_fiche(uuid) from public, anon;
grant execute on function public.tr_admin_restaurant_fiche(uuid) to authenticated;
