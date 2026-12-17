-- =====================================================================
-- « Mon thème » — éditeur visuel du gestionnaire : personnalisations PROPRES À CHAQUE RESTAURANT,
-- en brouillon puis publiées. Le thème (définition commune, versions figées) n'est JAMAIS modifié :
-- les surcharges s'appliquent par-dessus, à l'affichage, uniquement pour (restaurant, thème).
--   * brouillon : état de travail (sauvegarde automatique, contrôle de conflit par maj_le) ;
--   * publie    : version affichée aux visiteurs (lecture publique limitée à ce seul champ) ;
--   * versions  : historique non effaçable de chaque publication, restaurable dans le brouillon.
-- Aucune donnée commerciale (produits, commandes, paiements, abonnements) n'est lue ni écrite.
-- Non destructive. Retour : 20261217_mon_theme_editeur.retour.sql
-- =====================================================================

create table if not exists public.tr_theme_perso_sites (
  restaurant_id uuid not null references public.restaurants(id) on delete cascade,
  theme_id uuid not null,
  brouillon jsonb not null default '{}'::jsonb,
  publie jsonb,
  brouillon_maj_le timestamptz not null default now(),
  brouillon_maj_par uuid,
  publie_le timestamptz,
  publie_par uuid,
  primary key (restaurant_id, theme_id)
);
create table if not exists public.tr_theme_perso_versions (
  id bigint generated always as identity primary key,
  restaurant_id uuid not null,
  theme_id uuid not null,
  contenu jsonb not null,
  motif text,
  cree_le timestamptz not null default now(),
  cree_par uuid
);
create index if not exists tr_theme_perso_versions_idx on public.tr_theme_perso_versions (restaurant_id, theme_id, id desc);
alter table public.tr_theme_perso_sites enable row level security;
alter table public.tr_theme_perso_versions enable row level security;
revoke all on public.tr_theme_perso_sites, public.tr_theme_perso_versions from anon, authenticated;

create or replace function public.tr__theme_perso_version_figee() returns trigger language plpgsql set search_path = public as $$
begin raise exception 'Une version publiée ne peut être ni modifiée ni supprimée.' using errcode = '42501'; end $$;
drop trigger if exists tr_theme_perso_version_figee on public.tr_theme_perso_versions;
create trigger tr_theme_perso_version_figee before update or delete on public.tr_theme_perso_versions
  for each row execute function public.tr__theme_perso_version_figee();

-- Validation serveur (le rendu revalide chaque valeur : couleurs, longueurs, adresses d'images et de liens).
create or replace function public.tr__theme_perso_valider(p jsonb) returns jsonb language plpgsql immutable set search_path = public as $$
declare t text;
begin
  if p is null or jsonb_typeof(p) <> 'object' then raise exception 'Personnalisation invalide.' using errcode = '22023'; end if;
  t := p::text;
  if octet_length(t) > 400000 then raise exception 'Personnalisation trop volumineuse (400 Ko au plus) : importez les images au lieu de les coller.' using errcode = '22023'; end if;
  if t ~* 'data:image/[a-z+]+;base64' then raise exception 'Les images doivent être importées dans la médiathèque, pas collées.' using errcode = '22023'; end if;
  -- Expressions régulières PostgreSQL : \y = limite de mot (\b y désignerait un retour arrière).
  if t ~* '(javascript|vbscript)\s*:' or t ~* '<\s*/?\s*(script|iframe|object|embed|style)\y' or t ~* '\yon[a-z]{3,20}\s*=' then
    raise exception 'Contenu refusé : scripts, cadres et gestionnaires d''événements ne sont pas autorisés.' using errcode = '22023';
  end if;
  return p - array(select k from jsonb_object_keys(p) k where k not in ('v', 'tokens', 'typo', 'noeuds', 'reseaux', 'code', 'logo'));
end $$;

-- Thème actuellement appliqué au restaurant (seul thème personnalisable).
create or replace function public.tr__theme_perso_theme(p_restaurant uuid) returns uuid language sql stable security definer set search_path = public as $$
  select theme_id from public.tr_theme_affectations where restaurant_id = p_restaurant limit 1;
$$;
revoke all on function public.tr__theme_perso_theme(uuid) from public, anon, authenticated;

create or replace function public.tr__theme_perso_exiger(p_restaurant uuid, p_theme uuid, p_ecriture boolean) returns void language plpgsql stable security definer set search_path = public as $$
begin
  perform public.tr__theme_exiger_gestionnaire(p_restaurant);
  if p_ecriture and not coalesce((select personnalisation_active from public.tr_theme_reglages where id = 1), false) then
    raise exception 'La personnalisation est momentanément désactivée par TerangaResto.' using errcode = '42501';
  end if;
  if p_theme is null or public.tr__theme_perso_theme(p_restaurant) is distinct from p_theme then
    raise exception 'Ce thème n''est pas celui appliqué à votre site : rechargez « Mon thème ».' using errcode = 'P0001';
  end if;
end $$;
revoke all on function public.tr__theme_perso_exiger(uuid, uuid, boolean) from public, anon, authenticated;

-- Lecture complète pour l'éditeur (gestionnaire du restaurant uniquement).
create or replace function public.tr_theme_perso_lire(p_restaurant uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare th uuid; s public.tr_theme_perso_sites; a public.tr_theme_affectations;
begin
  perform public.tr__theme_exiger_gestionnaire(p_restaurant);
  select * into a from public.tr_theme_affectations where restaurant_id = p_restaurant limit 1;
  if not found then return jsonb_build_object('theme_id', null); end if;
  th := a.theme_id;
  select * into s from public.tr_theme_perso_sites where restaurant_id = p_restaurant and theme_id = th;
  return jsonb_build_object(
    'theme_id', th, 'version_id', a.version_id, 'personnalisation_initiale', coalesce(a.personnalisation, '{}'::jsonb),
    'brouillon', coalesce(s.brouillon, '{}'::jsonb), 'publie', s.publie,
    'brouillon_maj_le', s.brouillon_maj_le, 'publie_le', s.publie_le, 'existe', s.restaurant_id is not null,
    'modifie', s.restaurant_id is not null and s.brouillon is distinct from coalesce(s.publie, '{}'::jsonb),
    'personnalisation_active', coalesce((select personnalisation_active from public.tr_theme_reglages where id = 1), false),
    'versions', coalesce((select jsonb_agg(jsonb_build_object('id', v.id, 'cree_le', v.cree_le, 'motif', v.motif) order by v.id desc)
       from (select * from public.tr_theme_perso_versions where restaurant_id = p_restaurant and theme_id = th order by id desc limit 30) v), '[]'::jsonb));
end $$;

-- Sauvegarde du brouillon (automatique). Conflit : p_maj_le_lu doit correspondre à la dernière sauvegarde.
create or replace function public.tr_theme_perso_enregistrer(p_restaurant uuid, p_theme uuid, p_contenu jsonb, p_maj_le_lu timestamptz default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare s public.tr_theme_perso_sites; propre jsonb;
begin
  perform public.tr__theme_perso_exiger(p_restaurant, p_theme, true);
  propre := public.tr__theme_perso_valider(p_contenu);
  select * into s from public.tr_theme_perso_sites where restaurant_id = p_restaurant and theme_id = p_theme for update;
  if found and p_maj_le_lu is not null and s.brouillon_maj_le is distinct from p_maj_le_lu then
    raise exception 'Votre brouillon a été modifié ailleurs (autre onglet ou autre membre de l''équipe). Rechargez « Mon thème » pour récupérer la dernière version.' using errcode = '40001';
  end if;
  insert into public.tr_theme_perso_sites (restaurant_id, theme_id, brouillon, brouillon_maj_le, brouillon_maj_par)
  values (p_restaurant, p_theme, propre, clock_timestamp(), auth.uid())
  on conflict (restaurant_id, theme_id) do update set brouillon = excluded.brouillon, brouillon_maj_le = excluded.brouillon_maj_le, brouillon_maj_par = excluded.brouillon_maj_par
  returning * into s;
  return jsonb_build_object('ok', true, 'brouillon_maj_le', s.brouillon_maj_le, 'modifie', s.brouillon is distinct from coalesce(s.publie, '{}'::jsonb));
end $$;

-- Publication : le brouillon validé devient la version publique de CE restaurant (et seulement lui).
create or replace function public.tr_theme_perso_publier(p_restaurant uuid, p_theme uuid, p_maj_le_lu timestamptz default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare s public.tr_theme_perso_sites; propre jsonb; v bigint;
begin
  perform public.tr__theme_perso_exiger(p_restaurant, p_theme, true);
  select * into s from public.tr_theme_perso_sites where restaurant_id = p_restaurant and theme_id = p_theme for update;
  if not found then raise exception 'Aucun brouillon à publier.' using errcode = 'P0002'; end if;
  if p_maj_le_lu is not null and s.brouillon_maj_le is distinct from p_maj_le_lu then
    raise exception 'Votre brouillon a été modifié ailleurs. Rechargez « Mon thème » avant de publier.' using errcode = '40001';
  end if;
  propre := public.tr__theme_perso_valider(s.brouillon);
  insert into public.tr_theme_perso_versions (restaurant_id, theme_id, contenu, motif, cree_par) values (p_restaurant, p_theme, propre, 'publication', auth.uid()) returning id into v;
  update public.tr_theme_perso_sites set publie = propre, brouillon = propre, publie_le = clock_timestamp(), publie_par = auth.uid()
   where restaurant_id = p_restaurant and theme_id = p_theme returning * into s;
  insert into public.tr_theme_affectations_historique (restaurant_id, theme_id, action, acteur, details)
  values (p_restaurant, p_theme, 'personnalisation_publiee', auth.uid(), jsonb_build_object('version', v));
  return jsonb_build_object('ok', true, 'publie_le', s.publie_le, 'brouillon_maj_le', s.brouillon_maj_le, 'version', v);
end $$;

-- Abandon des modifications non publiées (le brouillon redevient la version publiée).
create or replace function public.tr_theme_perso_abandonner(p_restaurant uuid, p_theme uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare s public.tr_theme_perso_sites;
begin
  perform public.tr__theme_perso_exiger(p_restaurant, p_theme, true);
  update public.tr_theme_perso_sites set brouillon = coalesce(publie, '{}'::jsonb), brouillon_maj_le = clock_timestamp(), brouillon_maj_par = auth.uid()
   where restaurant_id = p_restaurant and theme_id = p_theme returning * into s;
  return jsonb_build_object('ok', true, 'brouillon', coalesce(s.brouillon, '{}'::jsonb), 'brouillon_maj_le', s.brouillon_maj_le);
end $$;

-- Restauration d'une version publiée dans le brouillon (à republier ensuite).
create or replace function public.tr_theme_perso_restaurer(p_restaurant uuid, p_theme uuid, p_version bigint)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v public.tr_theme_perso_versions; r jsonb;
begin
  perform public.tr__theme_perso_exiger(p_restaurant, p_theme, true);
  select * into v from public.tr_theme_perso_versions where id = p_version and restaurant_id = p_restaurant and theme_id = p_theme;
  if not found then raise exception 'Version introuvable.' using errcode = 'P0002'; end if;
  r := public.tr_theme_perso_enregistrer(p_restaurant, p_theme, v.contenu, null);
  return r || jsonb_build_object('brouillon', v.contenu);
end $$;

-- Lecture PUBLIQUE : uniquement la version publiée du thème actuellement appliqué au restaurant.
create or replace function public.tr_theme_perso_public(p_restaurant uuid)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object('theme_id', s.theme_id, 'surcharges', s.publie)
    from public.tr_theme_perso_sites s
   where s.restaurant_id = p_restaurant and s.publie is not null and s.theme_id = public.tr__theme_perso_theme(p_restaurant);
$$;

revoke all on function public.tr_theme_perso_lire(uuid), public.tr_theme_perso_enregistrer(uuid, uuid, jsonb, timestamptz), public.tr_theme_perso_publier(uuid, uuid, timestamptz),
  public.tr_theme_perso_abandonner(uuid, uuid), public.tr_theme_perso_restaurer(uuid, uuid, bigint), public.tr_theme_perso_public(uuid), public.tr__theme_perso_valider(jsonb) from public, anon;
grant execute on function public.tr_theme_perso_lire(uuid), public.tr_theme_perso_enregistrer(uuid, uuid, jsonb, timestamptz), public.tr_theme_perso_publier(uuid, uuid, timestamptz),
  public.tr_theme_perso_abandonner(uuid, uuid), public.tr_theme_perso_restaurer(uuid, uuid, bigint) to authenticated;
grant execute on function public.tr_theme_perso_public(uuid) to anon, authenticated;

-- Durcissement : les deux fonctions internes ne sont pas appelables directement.
revoke all on function public.tr__theme_perso_valider(jsonb) from public, anon, authenticated;
revoke all on function public.tr__theme_perso_version_figee() from public, anon, authenticated;
