-- TerangaResto — Enregistrement de l'adresse publique (slug) et des textes d'accueil (PRÉPARÉ).
-- Problème corrigé : l'enregistrement général du gestionnaire envoyait slug / hero_title / hero_subtitle,
-- colonnes que le rôle « authenticated » n'a pas le droit de modifier directement (42501) : tout
-- l'enregistrement échouait. Ces trois champs passent désormais par cette fonction autorisée :
--   - réservée au propriétaire, à un Administrateur actif ou à un employé ayant la section « settings » ;
--   - adresse validée (format, mots réservés, unicité) ; textes nettoyés et bornés ;
--   - aucune écriture si rien ne change.
-- Dépend de public.tr_restaurant_can (migration 20261130_securite_roles_abonnements.sql).
begin;

create or replace function public.tr_enregistrer_identite_restaurant(
  p_restaurant_id uuid, p_slug text, p_hero_title text, p_hero_subtitle text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  r public.restaurants%rowtype;
  v_slug text := lower(btrim(coalesce(p_slug, '')));
  v_title text := nullif(left(btrim(regexp_replace(coalesce(p_hero_title, ''), '[[:cntrl:]]', ' ', 'g')), 120), '');
  v_sub text := nullif(left(btrim(regexp_replace(coalesce(p_hero_subtitle, ''), '[[:cntrl:]]', ' ', 'g')), 240), '');
begin
  if auth.uid() is null then raise exception 'Session requise.' using errcode = '42501'; end if;
  select * into r from public.restaurants where id = p_restaurant_id;
  if not found then raise exception 'Restaurant introuvable.' using errcode = 'P0002'; end if;
  if not public.tr_restaurant_can(p_restaurant_id, 'settings') then
    raise exception 'Vous n''avez pas la permission de modifier ces paramètres.' using errcode = '42501';
  end if;
  if v_slug = '' then v_slug := r.slug; end if;
  if v_slug is distinct from r.slug then
    if v_slug !~ '^[a-z0-9](?:[a-z0-9-]{0,58}[a-z0-9])?$' then
      raise exception 'Adresse invalide : lettres minuscules, chiffres et tirets uniquement.' using errcode = '22023';
    end if;
    if v_slug = any (array['www','admin','api','app','demo','mail','smtp','static','assets','cdn','support',
                           'aide','help','status','blog','terangaresto','dashboard','gestionnaire','vitrine']) then
      raise exception 'Cette adresse est réservée.' using errcode = '22023';
    end if;
    if exists (select 1 from public.restaurants where slug = v_slug and id <> p_restaurant_id) then
      raise exception 'Cette adresse est déjà utilisée par un autre restaurant.' using errcode = '23505';
    end if;
  end if;
  if v_slug is not distinct from r.slug and v_title is not distinct from r.hero_title and v_sub is not distinct from r.hero_subtitle then
    return jsonb_build_object('ok', true, 'modifie', false, 'slug', r.slug);
  end if;
  update public.restaurants set slug = v_slug, hero_title = v_title, hero_subtitle = v_sub where id = p_restaurant_id;
  return jsonb_build_object('ok', true, 'modifie', true, 'slug', v_slug);
end $$;

revoke all on function public.tr_enregistrer_identite_restaurant(uuid, text, text, text) from public, anon;
grant execute on function public.tr_enregistrer_identite_restaurant(uuid, text, text, text) to authenticated;
commit;
-- Retour : drop function public.tr_enregistrer_identite_restaurant(uuid, text, text, text);
