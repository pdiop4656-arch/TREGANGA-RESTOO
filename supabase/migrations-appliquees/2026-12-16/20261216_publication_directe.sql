-- TerangaResto — publication d'un thème en une seule action confirmée.
-- L'administrateur tape « je confirme que je publie » : le brouillon (ou la version de test) devient la version
-- officielle ET le thème est mis à disposition dans la boutique, en une seule transaction.
-- Les étapes intermédiaires (test, validation…) restent enchaînées en interne par tr_admin_theme_action :
-- mêmes règles, mêmes contrôles, même journal. Aucune donnée supprimée ; aucun réglage commercial modifié
-- (prix, accès, formules, masquage) hormis « visible dans la boutique » et « disponible ».
-- Retour arrière : drop function public.tr_admin_theme_publier(uuid, text);
create or replace function public.tr_admin_theme_publier(p_theme uuid, p_confirmation text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare t public.tr_themes; phrase text; etapes text[] := '{}';
begin
  perform public.tr__theme_exiger_admin_ecriture();
  phrase := lower(regexp_replace(btrim(coalesce(p_confirmation, '')), '\s+', ' ', 'g'));
  if phrase <> 'je confirme que je publie' then
    raise exception 'Pour publier, écrivez exactement : je confirme que je publie' using errcode = '22023';
  end if;
  select * into t from public.tr_themes where id = p_theme for update;
  if not found then raise exception 'Thème introuvable.' using errcode = 'P0002'; end if;
  if t.statut = 'suspendu' then raise exception 'Ce thème est suspendu : réactivez-le avant de le publier.' using errcode = 'P0001'; end if;
  if t.statut = 'archive' then perform public.tr_admin_theme_action(p_theme, 'desarchiver'); etapes := array_append(etapes, 'desarchiver'); end if;
  -- 1. brouillon enregistré -> version figée
  if exists (select 1 from public.tr_theme_versions where theme_id = p_theme and etat = 'brouillon') then
    perform public.tr_admin_theme_action(p_theme, 'envoyer_test'); etapes := array_append(etapes, 'envoyer_test');
  end if;
  select * into t from public.tr_themes where id = p_theme;
  -- 2. version figée -> version officielle
  if t.version_test_id is not null then
    if t.statut not in ('attente', 'valide', 'publie') then perform public.tr_admin_theme_action(p_theme, 'demander_validation'); etapes := array_append(etapes, 'demander_validation'); end if;
    select * into t from public.tr_themes where id = p_theme;
    if t.statut not in ('valide', 'publie') then perform public.tr_admin_theme_action(p_theme, 'valider'); etapes := array_append(etapes, 'valider'); end if;
    perform public.tr_admin_theme_action(p_theme, 'publier'); etapes := array_append(etapes, 'publier');
  end if;
  select * into t from public.tr_themes where id = p_theme;
  if t.version_publiee_id is null then raise exception 'Rien à publier : enregistrez d''abord le thème dans le Studio.' using errcode = 'P0001'; end if;
  -- 3. disponible et visible dans la boutique
  insert into public.tr_theme_commerce (theme_id) values (p_theme) on conflict (theme_id) do nothing;
  update public.tr_theme_commerce set visible_boutique = true, maj_le = now() where theme_id = p_theme and not visible_boutique;
  perform public.tr_admin_theme_action(p_theme, 'rendre_disponible'); etapes := array_append(etapes, 'rendre_disponible');
  perform public.tr_journaliser('theme', 'publication_directe:' || t.slug, null, jsonb_build_object('etapes', to_jsonb(etapes), 'version_publiee', t.version_publiee_id));
  return public.tr__theme_fiche(p_theme) || jsonb_build_object('etapes', to_jsonb(etapes));
end $$;
revoke all on function public.tr_admin_theme_publier(uuid, text) from public, anon;
grant execute on function public.tr_admin_theme_publier(uuid, text) to authenticated;
