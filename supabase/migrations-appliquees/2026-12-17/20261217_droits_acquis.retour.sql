-- Retour arrière de 20261217_droits_acquis.sql : définition de tr__theme_droit en production avant le 17 déc. 2026.
create or replace function public.tr__theme_droit(p_restaurant uuid, p_theme uuid, p_mode text DEFAULT 'nouvelle'::text)
 returns jsonb language plpgsql stable security definer set search_path to 'public'
as $function$
declare
  t public.tr_themes; c public.tr_theme_commerce; f text; a uuid; deja boolean;
begin
  select * into t from public.tr_themes where id = p_theme;
  if not found then return jsonb_build_object('ok', false, 'raison', 'theme_inconnu'); end if;
  select * into c from public.tr_theme_commerce where theme_id = p_theme;
  if t.statut = 'suspendu' then return jsonb_build_object('ok', false, 'raison', 'theme_suspendu'); end if;
  if t.version_publiee_id is null then return jsonb_build_object('ok', false, 'raison', 'aucune_version_publiee'); end if;
  select exists (select 1 from public.tr_theme_affectations x where x.restaurant_id = p_restaurant and x.theme_id = p_theme) into deja;
  if p_mode = 'nouvelle' then
    if t.statut <> 'publie' then return jsonb_build_object('ok', false, 'raison', 'theme_non_publie'); end if;
    if c.theme_id is null or not c.disponible_catalogue then return jsonb_build_object('ok', false, 'raison', 'theme_non_disponible'); end if;
    if not c.utilisation_autorisee then return jsonb_build_object('ok', false, 'raison', 'utilisation_desactivee'); end if;
  elsif t.statut not in ('publie','archive') then
    return jsonb_build_object('ok', false, 'raison', 'theme_non_publie');
  end if;
  f := public.tr__theme_formule(p_restaurant);
  if f is null or f = 'aucune' then return jsonb_build_object('ok', false, 'raison', 'abonnement_expire'); end if;
  if c.theme_id is null then return jsonb_build_object('ok', false, 'raison', 'theme_non_disponible'); end if;
  if cardinality(c.formules_autorisees) > 0 and not (f = any(c.formules_autorisees)) then
    return jsonb_build_object('ok', false, 'raison', 'formule_non_autorisee', 'formule', f);
  end if;
  if c.type_acces = 'gratuit' then
    return jsonb_build_object('ok', true, 'acces', 'gratuit');
  end if;
  if c.type_acces = 'payant' then
    select id into a from public.tr_theme_achats
     where theme_id = p_theme and restaurant_id = p_restaurant and statut = 'confirme' limit 1;
    if a is not null then return jsonb_build_object('ok', true, 'acces', 'achete', 'achat_id', a); end if;
  end if;
  if f = any(c.formules_incluses) then
    return jsonb_build_object('ok', true, 'acces', 'inclus', 'formule', f);
  end if;
  return jsonb_build_object('ok', false, 'raison', case when c.type_acces = 'payant' then 'achat_requis' else 'formule_requise' end, 'formule', f);
end $function$;
