-- TerangaResto — Messages de la plateforme affichés dans le gestionnaire des restaurants.
-- Création, modification, aperçu, programmation (début / fin), désactivation, emplacement et ciblage.
-- Migration ADDITIVE. Retour arrière : 20261201_messages_plateforme_retour.sql
create table if not exists public.tr_messages_plateforme (
  id uuid primary key default gen_random_uuid(),
  titre text not null check (length(btrim(titre)) between 1 and 120),
  texte text not null check (length(btrim(texte)) between 1 and 800),
  niveau text not null default 'info' check (niveau in ('info', 'attention', 'important')),
  emplacement text not null default 'bandeau' check (emplacement in ('bandeau', 'vue_ensemble')),
  debut timestamptz not null default now(),
  fin timestamptz,
  cible text not null default 'tous' check (cible in ('tous', 'selection')),
  restaurants uuid[] not null default '{}',
  actif boolean not null default true,
  cree_par uuid, cree_le timestamptz not null default now(),
  maj_par uuid, maj_le timestamptz not null default now(),
  check (fin is null or fin > debut)
);
alter table public.tr_messages_plateforme enable row level security;
revoke all on public.tr_messages_plateforme from anon, authenticated;

create or replace function public.tr_message_etat(m public.tr_messages_plateforme)
returns text language sql stable set search_path = public as $$
  select case when not m.actif then 'desactive' when m.debut > now() then 'programme'
              when m.fin is not null and m.fin <= now() then 'termine' else 'en_cours' end;
$$;
revoke all on function public.tr_message_etat(public.tr_messages_plateforme) from public, anon, authenticated;

create or replace function public.tr_admin_messages_liste()
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  perform public.tr_exiger_admin_plateforme();
  return jsonb_build_object('messages', coalesce((select jsonb_agg(to_jsonb(m) || jsonb_build_object('etat', public.tr_message_etat(m),
      'restaurants_cibles', case when m.cible = 'tous' then (select count(*) from public.restaurants) else cardinality(m.restaurants) end,
      'noms_cibles', case when m.cible = 'selection' then (select jsonb_agg(r.name order by r.name) from public.restaurants r where r.id = any (m.restaurants)) else null end)
      order by m.cree_le desc) from public.tr_messages_plateforme m), '[]'::jsonb));
end $$;

create or replace function public.tr_admin_message_enregistrer(p jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare avant public.tr_messages_plateforme; apres public.tr_messages_plateforme; v_id uuid := nullif(p->>'id', '')::uuid; v_rest uuid[];
begin
  perform public.tr_exiger_admin_plateforme();
  v_rest := coalesce((select array_agg(distinct x::uuid) from jsonb_array_elements_text(coalesce(p->'restaurants', '[]'::jsonb)) x), '{}');
  if p->>'cible' = 'selection' and cardinality(v_rest) = 0 then raise exception 'Choisissez au moins un restaurant.' using errcode = '22023'; end if;
  if exists (select 1 from unnest(v_rest) u where not exists (select 1 from public.restaurants r where r.id = u)) then
    raise exception 'Restaurant inconnu dans la sélection.' using errcode = '22023';
  end if;
  if v_id is not null then
    select * into avant from public.tr_messages_plateforme where id = v_id for update;
    if not found then raise exception 'Message introuvable.' using errcode = 'P0002'; end if;
    update public.tr_messages_plateforme set titre = btrim(p->>'titre'), texte = btrim(p->>'texte'), niveau = coalesce(p->>'niveau', niveau),
        emplacement = coalesce(p->>'emplacement', emplacement), debut = coalesce(nullif(p->>'debut', '')::timestamptz, debut),
        fin = nullif(p->>'fin', '')::timestamptz, cible = coalesce(p->>'cible', cible), restaurants = case when p->>'cible' = 'tous' then '{}' else v_rest end,
        actif = coalesce((p->>'actif')::boolean, actif), maj_par = auth.uid(), maj_le = now()
      where id = v_id returning * into apres;
  else
    insert into public.tr_messages_plateforme (titre, texte, niveau, emplacement, debut, fin, cible, restaurants, actif, cree_par, maj_par)
    values (btrim(p->>'titre'), btrim(p->>'texte'), coalesce(p->>'niveau', 'info'), coalesce(p->>'emplacement', 'bandeau'),
            coalesce(nullif(p->>'debut', '')::timestamptz, now()), nullif(p->>'fin', '')::timestamptz, coalesce(p->>'cible', 'tous'),
            case when p->>'cible' = 'selection' then v_rest else '{}' end, coalesce((p->>'actif')::boolean, true), auth.uid(), auth.uid())
    returning * into apres;
  end if;
  perform public.tr_journaliser('message', 'message:' || apres.id, case when avant.id is null then null else to_jsonb(avant) end, to_jsonb(apres));
  return jsonb_build_object('ok', true, 'message', to_jsonb(apres) || jsonb_build_object('etat', public.tr_message_etat(apres)));
end $$;

create or replace function public.tr_admin_message_activer(p_id uuid, p_actif boolean)
returns jsonb language plpgsql security definer set search_path = public as $$
declare avant public.tr_messages_plateforme; apres public.tr_messages_plateforme;
begin
  perform public.tr_exiger_admin_plateforme();
  select * into avant from public.tr_messages_plateforme where id = p_id for update;
  if not found then raise exception 'Message introuvable.' using errcode = 'P0002'; end if;
  update public.tr_messages_plateforme set actif = p_actif, maj_par = auth.uid(), maj_le = now() where id = p_id returning * into apres;
  perform public.tr_journaliser('message', 'message:' || p_id, jsonb_build_object('actif', avant.actif), jsonb_build_object('actif', apres.actif));
  return jsonb_build_object('ok', true, 'etat', public.tr_message_etat(apres));
end $$;

-- Côté restaurant : seulement les messages en cours qui visent CE restaurant, pour ses membres (ou l'assistance acceptée).
create or replace function public.tr_messages_restaurant(p_restaurant_id uuid)
returns jsonb language sql stable security definer set search_path = public as $$
  select case when auth.uid() is null or not public.is_restaurant_staff(p_restaurant_id) then '[]'::jsonb else
    coalesce((select jsonb_agg(jsonb_build_object('id', m.id, 'titre', m.titre, 'texte', m.texte, 'niveau', m.niveau, 'emplacement', m.emplacement, 'fin', m.fin) order by m.debut desc)
      from public.tr_messages_plateforme m
     where public.tr_message_etat(m) = 'en_cours' and (m.cible = 'tous' or p_restaurant_id = any (m.restaurants))), '[]'::jsonb) end;
$$;

revoke all on function public.tr_admin_messages_liste(), public.tr_admin_message_enregistrer(jsonb), public.tr_admin_message_activer(uuid, boolean),
  public.tr_messages_restaurant(uuid) from public, anon;
grant execute on function public.tr_admin_messages_liste(), public.tr_admin_message_enregistrer(jsonb), public.tr_admin_message_activer(uuid, boolean),
  public.tr_messages_restaurant(uuid) to authenticated;
