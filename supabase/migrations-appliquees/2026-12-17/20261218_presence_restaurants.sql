-- Présence des restaurants dans l'administration (liste + fiche).
-- Source : battements réels du tableau de bord gestionnaire (tr_presence_signal, toutes les 30 s, onglet visible).
-- En ligne = au moins un membre a envoyé un signal depuis moins de 90 s ET n'a pas fermé sa session (fin_le).
-- Dernière présence = signal le plus récent (ou heure de déconnexion explicite). Aucune estimation.
-- Retour : drop function tr_admin_presence_restaurants ; remettre '60 seconds' dans tr_presence_signal.

create or replace function public.tr_presence_signal(p_restaurant uuid, p_page text default null, p_fin boolean default false)
returns jsonb language plpgsql security definer set search_path = public as $$
declare u uuid := auth.uid(); p public.tr_presence_gestionnaires;
begin
  if u is null then raise exception 'Connexion requise.' using errcode = '42501'; end if;
  if p_restaurant is null or not public.tr__est_membre_restaurant(p_restaurant) then raise exception 'Restaurant non autorisé.' using errcode = '42501'; end if;
  select * into p from public.tr_presence_gestionnaires where user_id = u;
  if p_fin then
    update public.tr_presence_gestionnaires set fin_le = now() where user_id = u;
    return jsonb_build_object('ok', true, 'fin', true);
  end if;
  -- Anti-rafale : un signal par 20 s au plus (le client en envoie un toutes les 30 s).
  if found and p.fin_le is null and p.restaurant_id = p_restaurant and p.dernier_signal_le > now() - interval '20 seconds' then
    return jsonb_build_object('ok', true, 'ignore', true);
  end if;
  insert into public.tr_presence_gestionnaires (user_id, restaurant_id, premier_signal_le, dernier_signal_le, fin_le, page)
  values (u, p_restaurant, now(), now(), null, left(p_page, 60))
  on conflict (user_id) do update set
    restaurant_id = excluded.restaurant_id,
    premier_signal_le = case when tr_presence_gestionnaires.fin_le is not null or tr_presence_gestionnaires.dernier_signal_le < now() - interval '30 minutes'
                             or tr_presence_gestionnaires.restaurant_id is distinct from excluded.restaurant_id then now() else tr_presence_gestionnaires.premier_signal_le end,
    dernier_signal_le = now(), fin_le = null, page = excluded.page;
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.tr_admin_presence_restaurants(p_restaurants uuid[])
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if not public.tr_est_admin_plateforme() then raise exception 'Réservé à l''administration.' using errcode = '42501'; end if;
  if cardinality(p_restaurants) > 200 then raise exception '200 restaurants au plus.' using errcode = '22023'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('restaurant_id', restaurant_id, 'en_ligne', en_ligne, 'derniere_presence', derniere))
    from (select restaurant_id,
                 bool_or(fin_le is null and dernier_signal_le > now() - interval '90 seconds') en_ligne,
                 max(greatest(dernier_signal_le, coalesce(fin_le, dernier_signal_le))) derniere
            from public.tr_presence_gestionnaires where restaurant_id = any(p_restaurants) group by restaurant_id) x), '[]'::jsonb)
    || jsonb_build_array(jsonb_build_object('maintenant', now()));
end $$;
revoke all on function public.tr_admin_presence_restaurants(uuid[]) from public, anon;
grant execute on function public.tr_admin_presence_restaurants(uuid[]) to authenticated;
