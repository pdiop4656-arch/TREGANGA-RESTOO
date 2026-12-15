-- TerangaResto — LABORATOIRE DE THÈMES (APPLIQUÉ EN PRODUCTION le 2026-12-14 par les migrations Supabase laboratoire_themes_1 à 6).
-- Migration ADDITIVE : aucune table existante n'est modifiée ni supprimée, aucune donnée existante
-- n'est touchée. Un seul déclencheur est ajouté sur public.restaurants (AFTER INSERT) : il attribue
-- le thème par défaut aux NOUVEAUX restaurants, seulement si l'administrateur en a choisi un.
-- Retour arrière : 20261214_laboratoire_themes_retour.sql.
--
-- Dépend de (déjà appliqués en production le 30/11-01/12) :
--   public.tr_est_admin_plateforme(), public.tr_exiger_admin_plateforme(), public.tr_journaliser(...),
--   public.tr_restaurant_can(uuid, text), tables public.restaurants et public.staff.
--
-- Séparation (partie 20 de la mission) :
--   définition / version ............ tr_theme_versions (+ tr_theme_revisions : chaque enregistrement)
--   métadonnées / publication ....... tr_themes (statut de publication)
--   commerce / visibilité ........... tr_theme_commerce (autorisations SÉPARÉES)
--   étiquettes, catégories .......... tr_theme_etiquettes, tr_theme_etiquettes_liens, tr_theme_categories
--   achats .......................... tr_theme_achats (jamais supprimés)
--   affectation + personnalisation .. tr_theme_affectations (+ historique ajout seulement)
--   statistiques .................... tr_theme_evenements
--   réglages généraux ............... tr_theme_reglages (une seule ligne)
--   journal ......................... tr_journal_plateforme existant (catégorie « theme »)
--
-- Sécurité : toutes les tables ont la RLS activée et AUCUN droit direct pour anon/authenticated.
-- Tout passe par des fonctions SECURITY DEFINER qui vérifient elles-mêmes :
--   * administration : tr_exiger_admin_plateforme() ;
--   * gestionnaire  : module activé + tr_restaurant_can(restaurant, 'themes') ;
--   * vitrine       : uniquement la définition visuelle du thème réellement autorisé.
-- Le code des thèmes n'est JAMAIS exécuté : définition JSON validée + CSS filtré (pas de script,
-- pas d'@import, pas d'url() hors https/data:image), appliqué côté navigateur dans un périmètre limité.
begin;

-- 0. RÉGLAGES GÉNÉRAUX -----------------------------------------------------------------------------
create table if not exists public.tr_theme_reglages (
  id int primary key default 1 check (id = 1),
  laboratoire_actif boolean not null default true,      -- interrupteur d'urgence : false = Laboratoire figé (lecture seule), sites en apparence classique
  exposition_restaurants boolean not null default false, -- VERROU PHASE 1 : false = rien n'est exposé aux restaurants ni aux sites publics.
                                                         -- Non modifiable depuis l'interface : uniquement par une migration décidée par le propriétaire.
  module_actif boolean not null default false,          -- « Activer Thèmes et personnalisation »
  boutique_active boolean not null default true,        -- boutique visible dans le gestionnaire
  achats_autorises boolean not null default true,       -- demandes d'achat possibles
  utilisation_active boolean not null default true,     -- application des thèmes aux sites publics
  publication_active boolean not null default true,     -- les mises à disposition sont permises
  tests_prives_actifs boolean not null default true,    -- prévisualisation des versions de test
  personnalisation_active boolean not null default true,
  personnalisation_cles text[] not null default array['primary','secondary','fontHeading','fontBody','buttonShape'],
  theme_defaut_id uuid,
  regles jsonb not null default '{}'::jsonb,
  maj_par uuid,
  maj_le timestamptz not null default now()
);
insert into public.tr_theme_reglages (id) values (1) on conflict do nothing;

-- 1. CATÉGORIES ------------------------------------------------------------------------------------
create table if not exists public.tr_theme_categories (
  id uuid primary key default gen_random_uuid(),
  nom text not null unique check (length(btrim(nom)) between 2 and 60),
  ordre int not null default 100,
  active boolean not null default true,
  cree_le timestamptz not null default now()
);
insert into public.tr_theme_categories (nom, ordre) values
  ('Gastronomie', 10), ('Fast-food', 20), ('Café', 30), ('Pâtisserie', 40), ('Haut de gamme', 50),
  ('Hôtel-restaurant', 60), ('Cuisine africaine', 70), ('Moderne', 80), ('Minimaliste', 90), ('Luxe', 100)
on conflict (nom) do nothing;

-- 2. THÈMES (métadonnées + statut de publication) ---------------------------------------------------
create table if not exists public.tr_themes (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9][a-z0-9-]{1,58}[a-z0-9]$'),
  nom text not null check (length(btrim(nom)) between 2 and 80),
  categorie_id uuid references public.tr_theme_categories(id) on delete set null,
  description text not null default '' check (length(description) <= 2000),
  image_couverture text check (image_couverture is null or image_couverture ~ '^(/assets/|https://)'),
  images jsonb not null default '[]'::jsonb check (jsonb_typeof(images) = 'array'),
  caracteristiques jsonb not null default '[]'::jsonb check (jsonb_typeof(caracteristiques) = 'array'),
  -- Étapes 1 à 4 : brouillon -> test -> attente (validation) -> publie (version officielle interne).
  statut text not null default 'brouillon' check (statut in ('brouillon','test','attente','publie','archive','suspendu')),
  suspendu_motif text,
  version_test_id bigint,
  version_publiee_id bigint,
  cree_par uuid,
  cree_le timestamptz not null default now(),
  maj_le timestamptz not null default now(),
  publie_le timestamptz
);
create index if not exists tr_themes_statut on public.tr_themes (statut);

-- 3. VERSIONS (définition) + RÉVISIONS (chaque enregistrement) --------------------------------------
create table if not exists public.tr_theme_versions (
  id bigint generated always as identity primary key,
  theme_id uuid not null references public.tr_themes(id) on delete restrict,
  numero int not null,
  etat text not null default 'brouillon' check (etat in ('brouillon','test','publiee','remplacee')),
  definition jsonb not null,
  css text not null default '',
  empreinte text not null,
  note text,
  cree_par uuid,
  cree_le timestamptz not null default now(),
  figee_le timestamptz,
  unique (theme_id, numero)
);
create unique index if not exists tr_theme_versions_un_brouillon on public.tr_theme_versions (theme_id) where etat = 'brouillon';

create table if not exists public.tr_theme_revisions (
  id bigint generated always as identity primary key,
  theme_id uuid not null references public.tr_themes(id) on delete restrict,
  version_id bigint not null references public.tr_theme_versions(id) on delete restrict,
  definition jsonb not null,
  css text not null default '',
  empreinte text not null,
  action text not null,
  auteur uuid,
  auteur_email text,
  cree_le timestamptz not null default now()
);
create index if not exists tr_theme_revisions_theme on public.tr_theme_revisions (theme_id, cree_le desc);

-- Une version figée (test, publiée, remplacée) ne peut plus être modifiée : seule une nouvelle
-- version est possible. Les révisions sont en ajout seulement.
create or replace function public.tr__theme_version_figee()
returns trigger language plpgsql as $$
begin
  if tg_op = 'DELETE' then
    raise exception 'Une version de thème ne peut pas être supprimée.' using errcode = '42501';
  end if;
  if old.etat <> 'brouillon' and (new.definition is distinct from old.definition or new.css is distinct from old.css) then
    raise exception 'La version % est figée : créez une nouvelle version.', old.numero using errcode = '42501';
  end if;
  return new;
end $$;
drop trigger if exists tr_theme_version_figee on public.tr_theme_versions;
create trigger tr_theme_version_figee before update or delete on public.tr_theme_versions
  for each row execute function public.tr__theme_version_figee();
drop trigger if exists tr_theme_revisions_inalterable on public.tr_theme_revisions;
create trigger tr_theme_revisions_inalterable before update or delete on public.tr_theme_revisions
  for each row execute function public.tr_journal_inalterable();

-- 4. COMMERCE ET VISIBILITÉ (autorisations séparées, étapes 5 et 6) ---------------------------------
create table if not exists public.tr_theme_commerce (
  theme_id uuid primary key references public.tr_themes(id) on delete restrict,
  disponible_catalogue boolean not null default false,   -- étape 5 : action explicite et distincte
  visible_boutique boolean not null default true,        -- affiché dans la boutique (si disponible)
  masque_nouveaux boolean not null default false,        -- invisible pour les restaurants qui ne l'ont pas
  achat_autorise boolean not null default true,
  commercialisation_arretee boolean not null default false,
  utilisation_autorisee boolean not null default true,   -- nouvelles applications
  type_acces text not null default 'gratuit' check (type_acces in ('gratuit','payant','abonnement')),
  prix_fcfa int not null default 0 check (prix_fcfa between 0 and 10000000),
  promo_prix_fcfa int check (promo_prix_fcfa is null or promo_prix_fcfa between 0 and 10000000),
  promo_debut timestamptz,
  promo_fin timestamptz,
  formules_autorisees text[] not null default '{}'::text[],   -- vide = toutes ; sinon parmi free, starter, pro
  formules_incluses text[] not null default '{}'::text[],     -- formules pour lesquelles le thème est inclus
  position int not null default 1000,
  mis_en_avant boolean not null default false,
  nouveaute boolean not null default false,
  populaire boolean not null default false,
  collections text[] not null default '{}'::text[],
  maj_le timestamptz not null default now(),
  check (formules_autorisees <@ array['free','starter','pro']::text[]),
  check (formules_incluses <@ array['free','starter','pro']::text[]),
  check (type_acces <> 'payant' or prix_fcfa > 0),
  check (promo_fin is null or promo_debut is null or promo_fin > promo_debut)
);

-- 5. ÉTIQUETTES ------------------------------------------------------------------------------------
create table if not exists public.tr_theme_etiquettes (
  id uuid primary key default gen_random_uuid(),
  nom text not null unique check (length(btrim(nom)) between 1 and 40),
  couleur text not null default '#3868aa' check (couleur ~ '^#[0-9a-fA-F]{6}$'),
  style text not null default 'plein' check (style in ('plein','contour','doux')),
  active boolean not null default true,
  affichee boolean not null default true,
  ordre int not null default 100,
  cree_le timestamptz not null default now()
);
create table if not exists public.tr_theme_etiquettes_liens (
  theme_id uuid not null references public.tr_themes(id) on delete restrict,
  etiquette_id uuid not null references public.tr_theme_etiquettes(id) on delete restrict,
  cree_le timestamptz not null default now(),
  primary key (theme_id, etiquette_id)
);
insert into public.tr_theme_etiquettes (nom, couleur, style, ordre) values
  ('Nouveau', '#19835c', 'plein', 10), ('Populaire', '#c9962f', 'plein', 20), ('Promotion', '#c1440e', 'plein', 30),
  ('Exclusif', '#2b1810', 'plein', 40), ('Premium', '#7a5af8', 'plein', 50), ('Gastronomique', '#8a5a2b', 'doux', 60),
  ('Recommandé', '#3868aa', 'doux', 70), ('Tendance', '#d6336c', 'doux', 80), ('Édition spéciale', '#0f766e', 'contour', 90),
  ('Gratuit', '#19835c', 'contour', 100), ('Extra', '#6b4f3f', 'contour', 110)
on conflict (nom) do nothing;

-- 6. ACHATS (jamais supprimés) ---------------------------------------------------------------------
create table if not exists public.tr_theme_achats (
  id uuid primary key default gen_random_uuid(),
  theme_id uuid not null references public.tr_themes(id) on delete restrict,
  restaurant_id uuid not null references public.restaurants(id) on delete restrict,
  prix_fcfa int not null check (prix_fcfa >= 0),
  statut text not null default 'en_attente' check (statut in ('en_attente','confirme','annule','rembourse')),
  reference_paiement text,
  demande_par uuid,
  confirme_par uuid,
  cree_le timestamptz not null default now(),
  confirme_le timestamptz,
  note text
);
create unique index if not exists tr_theme_achats_un_confirme on public.tr_theme_achats (theme_id, restaurant_id) where statut = 'confirme';
create unique index if not exists tr_theme_achats_un_en_attente on public.tr_theme_achats (theme_id, restaurant_id) where statut = 'en_attente';
create index if not exists tr_theme_achats_restaurant on public.tr_theme_achats (restaurant_id);
create or replace function public.tr__theme_achat_non_supprimable()
returns trigger language plpgsql as $$
begin
  raise exception 'Un achat de thème ne peut jamais être supprimé (historique conservé).' using errcode = '42501';
end $$;
drop trigger if exists tr_theme_achat_non_supprimable on public.tr_theme_achats;
create trigger tr_theme_achat_non_supprimable before delete on public.tr_theme_achats
  for each row execute function public.tr__theme_achat_non_supprimable();

-- 7. AFFECTATIONS (thème appliqué à un restaurant) + HISTORIQUE -------------------------------------
create table if not exists public.tr_theme_affectations (
  restaurant_id uuid primary key references public.restaurants(id) on delete cascade,
  theme_id uuid not null references public.tr_themes(id) on delete restrict,
  version_id bigint not null references public.tr_theme_versions(id) on delete restrict,
  acces text not null check (acces in ('gratuit','achete','inclus','defaut','administration')),
  achat_id uuid references public.tr_theme_achats(id) on delete restrict,
  personnalisation jsonb not null default '{}'::jsonb check (jsonb_typeof(personnalisation) = 'object'),
  applique_par uuid,
  applique_le timestamptz not null default now(),
  maj_le timestamptz not null default now()
);
create index if not exists tr_theme_affectations_theme on public.tr_theme_affectations (theme_id);
create table if not exists public.tr_theme_affectations_historique (
  id bigint generated always as identity primary key,
  restaurant_id uuid not null,
  theme_id uuid,
  version_id bigint,
  action text not null,
  acteur uuid,
  details jsonb,
  cree_le timestamptz not null default now()
);
create index if not exists tr_theme_aff_hist_resto on public.tr_theme_affectations_historique (restaurant_id, cree_le desc);
drop trigger if exists tr_theme_aff_hist_inalterable on public.tr_theme_affectations_historique;
create trigger tr_theme_aff_hist_inalterable before update or delete on public.tr_theme_affectations_historique
  for each row execute function public.tr_journal_inalterable();

-- 8. STATISTIQUES ----------------------------------------------------------------------------------
create table if not exists public.tr_theme_evenements (
  id bigint generated always as identity primary key,
  theme_id uuid not null references public.tr_themes(id) on delete restrict,
  restaurant_id uuid,
  type text not null check (type in ('previsualisation','selection','consultation')),
  origine text not null default 'gestionnaire' check (origine in ('gestionnaire','administration')),
  cree_le timestamptz not null default now()
);
create index if not exists tr_theme_evenements_theme on public.tr_theme_evenements (theme_id, type);

-- 9. VERROUILLAGE : aucun accès direct des navigateurs -------------------------------------------
do $$
declare t text;
begin
  foreach t in array array['tr_theme_reglages','tr_theme_categories','tr_themes','tr_theme_versions','tr_theme_revisions',
                           'tr_theme_commerce','tr_theme_etiquettes','tr_theme_etiquettes_liens','tr_theme_achats',
                           'tr_theme_affectations','tr_theme_affectations_historique','tr_theme_evenements'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on table public.%I from anon, authenticated', t);
  end loop;
end $$;

-- 10. OUTILS INTERNES ------------------------------------------------------------------------------
-- Polices autorisées (Google Fonts, chargées par la vitrine seulement si un thème les demande).
create or replace function public.tr__theme_polices()
returns text[] language sql immutable as $$
  select array['Playfair Display','Plus Jakarta Sans','Fraunces','Manrope','Poppins','Inter','Montserrat','Lora',
               'Cormorant Garamond','DM Serif Display','Bebas Neue','Outfit','Nunito','Josefin Sans','Space Grotesk',
               'Libre Baskerville','Archivo','Marcellus','Syne','Work Sans']::text[];
$$;

-- Validation d'une définition et de son CSS. Lève une exception explicite en cas de refus.
create or replace function public.tr__theme_valider(p_def jsonb, p_css text)
returns void language plpgsql immutable as $$
declare
  k text; v text; s jsonb; ids text[] := '{}'; css text := coalesce(p_css, '');
  sections_ok text[] := array['hero','galerie','categories','menu','meilleures_ventes','infos','avis'];
  couleurs text[] := array['primary','primaryHover','secondary','dark','lightBg','cardBg','textMain','textMuted','border','headerBg','headerText','footerBg','footerText'];
begin
  if p_def is null or jsonb_typeof(p_def) <> 'object' then
    raise exception 'Définition invalide : un objet JSON est attendu.' using errcode = '22023';
  end if;
  if length(p_def::text) > 60000 then raise exception 'Définition trop volumineuse (60 Ko maximum).' using errcode = '22023'; end if;
  if length(css) > 30000 then raise exception 'CSS trop volumineux (30 Ko maximum).' using errcode = '22023'; end if;
  -- Jetons de couleur : #rrggbb uniquement.
  if p_def ? 'tokens' then
    if jsonb_typeof(p_def->'tokens') <> 'object' then raise exception 'tokens doit être un objet.' using errcode = '22023'; end if;
    for k, v in select key, value #>> '{}' from jsonb_each(p_def->'tokens') loop
      if k = any(couleurs) and v !~ '^#[0-9a-fA-F]{6}$' then
        raise exception 'Couleur invalide pour % : %', k, left(v, 40) using errcode = '22023';
      end if;
      if k in ('fontHeading','fontBody') and not (v = any(public.tr__theme_polices())) then
        raise exception 'Police non autorisée : %', left(v, 60) using errcode = '22023';
      end if;
      if k in ('radiusSm','radiusMd','radiusLg') and v !~ '^[0-9]{1,2}px$' then
        raise exception 'Arrondi invalide pour % (ex. 12px).', k using errcode = '22023';
      end if;
    end loop;
  end if;
  -- Sections : liste ordonnée d'identifiants connus, sans doublon.
  if p_def ? 'sections' then
    if jsonb_typeof(p_def->'sections') <> 'array' then raise exception 'sections doit être une liste.' using errcode = '22023'; end if;
    for s in select * from jsonb_array_elements(p_def->'sections') loop
      if jsonb_typeof(s) <> 'object' or not ((s->>'id') = any(sections_ok)) then
        raise exception 'Section inconnue : %', left(coalesce(s->>'id', s::text), 60) using errcode = '22023';
      end if;
      if (s->>'id') = any(ids) then raise exception 'Section en double : %', s->>'id' using errcode = '22023'; end if;
      ids := ids || (s->>'id');
    end loop;
  end if;
  -- CSS : aucune construction exécutable ni ressource externe non maîtrisée.
  if css ~* '(<|>\s*<|@import|@charset|@namespace|expression\s*\(|javascript:|vbscript:|behavior\s*:|-moz-binding|</style|\\[0-9a-f]{2,6})' then
    raise exception 'CSS refusé : construction interdite (balise, @import, expression, javascript:, behavior, échappement).' using errcode = '22023';
  end if;
  if css ~* 'url\s*\(\s*[''"]?\s*(?!https://|data:image/(png|jpe?g|webp|gif);)' then
    raise exception 'CSS refusé : url() n''accepte que https:// ou une image data:image/(png|jpeg|webp|gif).' using errcode = '22023';
  end if;
  if css ~* '(position\s*:\s*fixed)' then
    raise exception 'CSS refusé : position: fixed est interdit (risque de recouvrir la commande ou le paiement).' using errcode = '22023';
  end if;
end $$;

create or replace function public.tr__theme_empreinte(p_def jsonb, p_css text)
returns text language sql immutable as $$
  select md5(coalesce(p_def::text, '') || '|' || coalesce(p_css, ''));
$$;

-- Formule effective d'un restaurant (vérifiée côté serveur, jamais d'après le navigateur).
--   'pro' / 'starter' : abonnement payé et en cours ; 'free' : forfait Gratuit ou essai en cours ;
--   'aucune' : accès expiré.
create or replace function public.tr__theme_formule(p_restaurant uuid)
returns text language sql stable security definer set search_path = public as $$
  select case
    when r.plan in ('pro','premium','starter') and r.subscription_status = 'active'
         and (r.current_period_end is null or r.current_period_end > now())
      then case when r.plan = 'starter' then 'starter' else 'pro' end
    when r.subscription_status = 'trialing' and (r.trial_ends_at is null or r.trial_ends_at > now()) then 'free'
    when coalesce(r.plan, 'free') = 'free' and r.subscription_status = 'active' then 'free'
    else 'aucune' end
  from public.restaurants r where r.id = p_restaurant;
$$;
revoke all on function public.tr__theme_formule(uuid) from public, anon, authenticated;

create or replace function public.tr__theme_prix_effectif(c public.tr_theme_commerce)
returns int language sql stable as $$
  select case when c.promo_prix_fcfa is not null
                   and (c.promo_debut is null or c.promo_debut <= now())
                   and (c.promo_fin is null or c.promo_fin > now())
              then c.promo_prix_fcfa else c.prix_fcfa end;
$$;
create or replace function public.tr__theme_en_promo(c public.tr_theme_commerce)
returns boolean language sql stable as $$
  select c.promo_prix_fcfa is not null and c.promo_prix_fcfa < c.prix_fcfa
     and (c.promo_debut is null or c.promo_debut <= now()) and (c.promo_fin is null or c.promo_fin > now());
$$;

-- Droit d'utilisation d'un thème par un restaurant.
--   p_mode 'nouvelle' : appliquer maintenant (catalogue, disponibilité et autorisations exigés) ;
--   p_mode 'rendu'    : conserver un thème déjà appliqué (un simple retrait commercial ou un archivage
--                       ne retire pas les droits ; une suspension ou une formule expirée, si).
-- Résultat : {ok, acces, raison, achat_id}.
create or replace function public.tr__theme_droit(p_restaurant uuid, p_theme uuid, p_mode text default 'nouvelle')
returns jsonb language plpgsql stable security definer set search_path = public as $$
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
end $$;
revoke all on function public.tr__theme_droit(uuid, uuid, text) from public, anon, authenticated;

create or replace function public.tr__theme_reglages()
returns public.tr_theme_reglages language sql stable security definer set search_path = public as $$
  select * from public.tr_theme_reglages where id = 1;
$$;
revoke all on function public.tr__theme_reglages() from public, anon, authenticated;

-- Écriture d'administration : administrateur vérifié ET Laboratoire non coupé par l'interrupteur d'urgence.
create or replace function public.tr__theme_exiger_admin_ecriture()
returns void language plpgsql stable security definer set search_path = public as $$
begin
  perform public.tr_exiger_admin_plateforme();
  if not coalesce((select laboratoire_actif from public.tr_theme_reglages where id = 1), false) then
    raise exception 'Le Laboratoire de thèmes est désactivé (interrupteur d''urgence) : réactivez-le dans Options avancées pour modifier.' using errcode = '42501';
  end if;
end $$;
revoke all on function public.tr__theme_exiger_admin_ecriture() from public, anon, authenticated;

-- Exposition aux restaurants : verrou de phase + interrupteur d'urgence.
create or replace function public.tr__theme_expose()
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((select exposition_restaurants and laboratoire_actif from public.tr_theme_reglages where id = 1), false);
$$;
revoke all on function public.tr__theme_expose() from public, anon, authenticated;

-- Accès gestionnaire : module activé + droit sur la section « themes » du restaurant.
create or replace function public.tr__theme_exiger_gestionnaire(p_restaurant uuid)
returns void language plpgsql stable security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'Connexion requise.' using errcode = '42501'; end if;
  if not public.tr__theme_expose() or not coalesce((select module_actif from public.tr_theme_reglages where id = 1), false) then
    raise exception 'La rubrique Thèmes et personnalisation n''est pas activée.' using errcode = '42501';
  end if;
  if not public.tr_restaurant_can(p_restaurant, 'themes') then
    raise exception 'Accès refusé à ce restaurant.' using errcode = '42501';
  end if;
end $$;
revoke all on function public.tr__theme_exiger_gestionnaire(uuid) from public, anon, authenticated;

-- Fiche synthétique d'un thème (administration et gestionnaire).
create or replace function public.tr__theme_fiche(p_theme uuid)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'id', t.id, 'slug', t.slug, 'nom', t.nom, 'description', t.description, 'statut', t.statut,
    'categorie_id', t.categorie_id, 'categorie', cat.nom,
    'image_couverture', t.image_couverture, 'images', t.images, 'caracteristiques', t.caracteristiques,
    'suspendu_motif', t.suspendu_motif,
    'cree_le', t.cree_le, 'maj_le', t.maj_le, 'publie_le', t.publie_le,
    'version_publiee', (select jsonb_build_object('id', v.id, 'numero', v.numero, 'figee_le', v.figee_le) from public.tr_theme_versions v where v.id = t.version_publiee_id),
    'version_test', (select jsonb_build_object('id', v.id, 'numero', v.numero, 'figee_le', v.figee_le) from public.tr_theme_versions v where v.id = t.version_test_id),
    'version_brouillon', (select jsonb_build_object('id', v.id, 'numero', v.numero) from public.tr_theme_versions v where v.theme_id = t.id and v.etat = 'brouillon'),
    'commerce', (select to_jsonb(c) - 'theme_id' || jsonb_build_object('prix_effectif', public.tr__theme_prix_effectif(c), 'en_promo', public.tr__theme_en_promo(c))
                   from public.tr_theme_commerce c where c.theme_id = t.id),
    'etiquettes', coalesce((select jsonb_agg(jsonb_build_object('id', e.id, 'nom', e.nom, 'couleur', e.couleur, 'style', e.style, 'active', e.active, 'affichee', e.affichee) order by e.ordre, e.nom)
                   from public.tr_theme_etiquettes_liens l join public.tr_theme_etiquettes e on e.id = l.etiquette_id where l.theme_id = t.id), '[]'::jsonb),
    'restaurants', (select count(*) from public.tr_theme_affectations a where a.theme_id = t.id),
    'previsualisations', (select count(*) from public.tr_theme_evenements e where e.theme_id = t.id and e.type = 'previsualisation'),
    'consultations', (select count(*) from public.tr_theme_evenements e where e.theme_id = t.id and e.type = 'consultation'),
    'selections', (select count(*) from public.tr_theme_evenements e where e.theme_id = t.id and e.type = 'selection'),
    'achats', (select count(*) from public.tr_theme_achats x where x.theme_id = t.id and x.statut = 'confirme'),
    'revenus_fcfa', (select coalesce(sum(x.prix_fcfa), 0) from public.tr_theme_achats x where x.theme_id = t.id and x.statut = 'confirme'),
    'definition_apercu', (select v.definition from public.tr_theme_versions v where v.theme_id = t.id
                            order by (v.id = t.version_publiee_id) desc, (v.id = t.version_test_id) desc, v.numero desc limit 1))
  from public.tr_themes t left join public.tr_theme_categories cat on cat.id = t.categorie_id
  where t.id = p_theme;
$$;
revoke all on function public.tr__theme_fiche(uuid) from public, anon, authenticated;

-- Fiche destinée aux restaurateurs : sans chiffres de ventes ni informations internes.
create or replace function public.tr__theme_fiche_publique(p_theme uuid)
returns jsonb language sql stable security definer set search_path = public as $$
  select public.tr__theme_fiche(p_theme) - 'revenus_fcfa' - 'achats' - 'previsualisations' - 'consultations' - 'selections'
         - 'restaurants' - 'version_test' - 'version_brouillon' - 'suspendu_motif' - 'statut'
         || jsonb_build_object('definition_apercu', (select v.definition from public.tr_themes t join public.tr_theme_versions v on v.id = t.version_publiee_id where t.id = p_theme));
$$;
revoke all on function public.tr__theme_fiche_publique(uuid) from public, anon, authenticated;

-- Filtres des bibliothèques (une seule source de vérité pour les listes ET les compteurs).
create or replace function public.tr__theme_dans_filtre(t public.tr_themes, c public.tr_theme_commerce, p_filtre text)
returns boolean language sql stable security definer set search_path = public as $$
  select case coalesce(p_filtre, 'tous')
    when 'tous' then true
    when 'commences' then t.statut = 'brouillon'
    when 'test' then t.statut = 'test'
    when 'attente' then t.statut = 'attente'
    when 'publies' then t.statut = 'publie'
    when 'publics' then t.statut = 'publie' and coalesce(c.disponible_catalogue, false) and coalesce(c.visible_boutique, false) and not coalesce(c.masque_nouveaux, false)
    when 'masques' then t.statut = 'publie' and not (coalesce(c.disponible_catalogue, false) and coalesce(c.visible_boutique, false) and not coalesce(c.masque_nouveaux, false))
    when 'vente' then t.statut = 'publie' and coalesce(c.disponible_catalogue, false) and c.type_acces = 'payant' and c.achat_autorise and not c.commercialisation_arretee
    when 'gratuits' then c.type_acces = 'gratuit'
    when 'payants' then c.type_acces = 'payant'
    when 'promotions' then coalesce(public.tr__theme_en_promo(c), false)
    when 'premium' then c.type_acces = 'abonnement' or 'pro' = any(coalesce(c.formules_incluses, '{}')) or c.formules_autorisees = array['pro']::text[]
    when 'archives' then t.statut in ('archive','suspendu')
    when 'utilises' then exists (select 1 from public.tr_theme_affectations a where a.theme_id = t.id)
    when 'non_utilises' then not exists (select 1 from public.tr_theme_affectations a where a.theme_id = t.id)
    when 'populaires' then (select count(*) from public.tr_theme_affectations a where a.theme_id = t.id)
                         + (select count(*) from public.tr_theme_evenements e where e.theme_id = t.id and e.type = 'selection') > 0
    else false end;
$$;
revoke all on function public.tr__theme_dans_filtre(public.tr_themes, public.tr_theme_commerce, text) from public, anon, authenticated;

create or replace function public.tr__theme_reviser(p_theme uuid, p_version bigint, p_action text)
returns void language plpgsql security definer set search_path = public as $$
begin
  insert into public.tr_theme_revisions (theme_id, version_id, definition, css, empreinte, action, auteur, auteur_email)
  select v.theme_id, v.id, v.definition, v.css, v.empreinte, p_action, auth.uid(),
         (select lower(email) from auth.users where id = auth.uid())
    from public.tr_theme_versions v where v.id = p_version;
end $$;
revoke all on function public.tr__theme_reviser(uuid, bigint, text) from public, anon, authenticated;

-- 11. ADMINISTRATION -------------------------------------------------------------------------------
-- Vue d'ensemble : tous les compteurs sont calculés à partir des tables (aucun chiffre inventé).
create or replace function public.tr_admin_theme_tableau()
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare res jsonb; f text;
  filtres text[] := array['tous','commences','test','attente','publies','publics','masques','vente','gratuits','payants','promotions','premium','archives','utilises','non_utilises','populaires'];
  compteurs jsonb := '{}'::jsonb;
begin
  perform public.tr_exiger_admin_plateforme();
  foreach f in array filtres loop
    compteurs := compteurs || jsonb_build_object(f, (select count(*) from public.tr_themes t left join public.tr_theme_commerce c on c.theme_id = t.id where public.tr__theme_dans_filtre(t, c, f)));
  end loop;
  select jsonb_build_object(
    'compteurs', compteurs,
    'restaurants_avec_theme', (select count(*) from public.tr_theme_affectations),
    'achats_confirmes', (select count(*) from public.tr_theme_achats where statut = 'confirme'),
    'achats_en_attente', (select count(*) from public.tr_theme_achats where statut = 'en_attente'),
    'revenus_fcfa', (select coalesce(sum(prix_fcfa), 0) from public.tr_theme_achats where statut = 'confirme'),
    'previsualisations', (select count(*) from public.tr_theme_evenements where type = 'previsualisation'),
    'selections', (select count(*) from public.tr_theme_evenements where type = 'selection'),
    'consultations', (select count(*) from public.tr_theme_evenements where type = 'consultation'),
    'par_theme', coalesce((select jsonb_agg(jsonb_build_object('id', t.id, 'nom', t.nom, 'statut', t.statut,
                     'restaurants', (select count(*) from public.tr_theme_affectations a where a.theme_id = t.id),
                     'selections', (select count(*) from public.tr_theme_evenements e where e.theme_id = t.id and e.type = 'selection'),
                     'previsualisations', (select count(*) from public.tr_theme_evenements e where e.theme_id = t.id and e.type = 'previsualisation'),
                     'achats', (select count(*) from public.tr_theme_achats x where x.theme_id = t.id and x.statut = 'confirme'))
                     order by t.nom) from public.tr_themes t), '[]'::jsonb),
    'reglages', (select to_jsonb(r) from public.tr_theme_reglages r where id = 1))
  into res;
  return res;
end $$;

create or replace function public.tr_admin_theme_liste(p_filtre text default 'tous', p_recherche text default null,
  p_tri text default 'maj', p_page int default 1, p_taille int default 24, p_categorie uuid default null, p_etiquette uuid default null)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare total int; lignes jsonb; q text := nullif(btrim(coalesce(p_recherche, '')), '');
  taille int := least(greatest(coalesce(p_taille, 24), 1), 100); page int := greatest(coalesce(p_page, 1), 1);
begin
  perform public.tr_exiger_admin_plateforme();
  with base as (
    select t.*, c.position as c_position,
      (select count(*) from public.tr_theme_affectations a where a.theme_id = t.id) as nb_resto,
      (select count(*) from public.tr_theme_evenements e where e.theme_id = t.id and e.type in ('previsualisation','consultation')) as nb_vues,
      (select count(*) from public.tr_theme_evenements e where e.theme_id = t.id and e.type = 'selection') as nb_sel
    from public.tr_themes t left join public.tr_theme_commerce c on c.theme_id = t.id
    where public.tr__theme_dans_filtre(t, c, p_filtre)
      and (q is null or t.nom ilike '%' || q || '%' or t.slug ilike '%' || q || '%' or t.description ilike '%' || q || '%')
      and (p_categorie is null or t.categorie_id = p_categorie)
      and (p_etiquette is null or exists (select 1 from public.tr_theme_etiquettes_liens l where l.theme_id = t.id and l.etiquette_id = p_etiquette))
  ), tri as (
    select b.*, row_number() over (order by
      case when p_tri = 'nom' then b.nom end asc,
      case when p_tri = 'creation' then b.cree_le end desc,
      case when p_tri = 'publication' then b.publie_le end desc nulls last,
      case when p_tri = 'populaires' then b.nb_resto + b.nb_sel end desc,
      case when p_tri = 'vitrine' then b.c_position end asc nulls last,
      b.maj_le desc) as rang
    from base b
  )
  select (select count(*) from tri),
         coalesce(jsonb_agg(public.tr__theme_fiche(tri.id) order by tri.rang) filter (where tri.rang > (page - 1) * taille and tri.rang <= page * taille), '[]'::jsonb)
    into total, lignes from tri;
  return jsonb_build_object('total', total, 'page', page, 'taille', taille, 'lignes', lignes);
end $$;

create or replace function public.tr_admin_theme_lire(p_theme uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare res jsonb;
begin
  perform public.tr_exiger_admin_plateforme();
  res := public.tr__theme_fiche(p_theme);
  if res is null then raise exception 'Thème introuvable.' using errcode = 'P0002'; end if;
  return res || jsonb_build_object(
    'versions', coalesce((select jsonb_agg(jsonb_build_object('id', v.id, 'numero', v.numero, 'etat', v.etat, 'empreinte', v.empreinte, 'note', v.note,
                     'cree_le', v.cree_le, 'figee_le', v.figee_le, 'auteur', (select lower(email) from auth.users u where u.id = v.cree_par),
                     'restaurants', (select count(*) from public.tr_theme_affectations a where a.version_id = v.id)) order by v.numero desc)
                   from public.tr_theme_versions v where v.theme_id = p_theme), '[]'::jsonb),
    'revisions', coalesce((select jsonb_agg(jsonb_build_object('id', r.id, 'version_id', r.version_id, 'action', r.action, 'auteur', r.auteur_email,
                     'cree_le', r.cree_le, 'empreinte', r.empreinte) order by r.cree_le desc)
                   from (select * from public.tr_theme_revisions where theme_id = p_theme order by cree_le desc limit 60) r), '[]'::jsonb),
    'brouillon', (select jsonb_build_object('id', v.id, 'numero', v.numero, 'definition', v.definition, 'css', v.css, 'empreinte', v.empreinte)
                    from public.tr_theme_versions v where v.theme_id = p_theme and v.etat = 'brouillon'));
end $$;

-- Lecture d'une version ou d'une révision (comparaison et restauration).
create or replace function public.tr_admin_theme_definition(p_version bigint default null, p_revision bigint default null)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare res jsonb;
begin
  perform public.tr_exiger_admin_plateforme();
  if p_revision is not null then
    select jsonb_build_object('type', 'revision', 'id', r.id, 'theme_id', r.theme_id, 'definition', r.definition, 'css', r.css, 'cree_le', r.cree_le, 'auteur', r.auteur_email)
      into res from public.tr_theme_revisions r where r.id = p_revision;
  else
    select jsonb_build_object('type', 'version', 'id', v.id, 'theme_id', v.theme_id, 'numero', v.numero, 'etat', v.etat, 'definition', v.definition, 'css', v.css, 'cree_le', v.cree_le)
      into res from public.tr_theme_versions v where v.id = p_version;
  end if;
  if res is null then raise exception 'Version introuvable.' using errcode = 'P0002'; end if;
  return res;
end $$;

create or replace function public.tr_admin_theme_creer(p_meta jsonb, p_definition jsonb default null, p_css text default '')
returns jsonb language plpgsql security definer set search_path = public as $$
declare t public.tr_themes; v_id bigint; def jsonb := coalesce(p_definition, '{"tokens":{},"sections":[{"id":"hero"},{"id":"galerie"},{"id":"categories"},{"id":"menu"},{"id":"meilleures_ventes"},{"id":"infos"},{"id":"avis"}]}'::jsonb);
begin
  perform public.tr__theme_exiger_admin_ecriture();
  perform public.tr__theme_valider(def, p_css);
  insert into public.tr_themes (slug, nom, categorie_id, description, image_couverture, cree_par)
  values (lower(btrim(p_meta->>'slug')), btrim(p_meta->>'nom'), nullif(p_meta->>'categorie_id', '')::uuid,
          coalesce(p_meta->>'description', ''), nullif(p_meta->>'image_couverture', ''), auth.uid())
  returning * into t;
  insert into public.tr_theme_commerce (theme_id) values (t.id);
  insert into public.tr_theme_versions (theme_id, numero, etat, definition, css, empreinte, cree_par)
  values (t.id, 1, 'brouillon', def, coalesce(p_css, ''), public.tr__theme_empreinte(def, p_css), auth.uid()) returning id into v_id;
  perform public.tr__theme_reviser(t.id, v_id, 'creation');
  perform public.tr_journaliser('theme', 'creation:' || t.slug, null, jsonb_build_object('id', t.id, 'nom', t.nom));
  return public.tr__theme_fiche(t.id);
end $$;

create or replace function public.tr_admin_theme_enregistrer_meta(p_theme uuid, p_meta jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare avant jsonb; t public.tr_themes;
begin
  perform public.tr__theme_exiger_admin_ecriture();
  select to_jsonb(x) into avant from public.tr_themes x where id = p_theme;
  if avant is null then raise exception 'Thème introuvable.' using errcode = 'P0002'; end if;
  update public.tr_themes set
    nom = coalesce(nullif(btrim(p_meta->>'nom'), ''), nom),
    slug = coalesce(nullif(lower(btrim(p_meta->>'slug')), ''), slug),
    categorie_id = case when p_meta ? 'categorie_id' then nullif(p_meta->>'categorie_id', '')::uuid else categorie_id end,
    description = case when p_meta ? 'description' then coalesce(p_meta->>'description', '') else description end,
    image_couverture = case when p_meta ? 'image_couverture' then nullif(p_meta->>'image_couverture', '') else image_couverture end,
    images = case when p_meta ? 'images' then p_meta->'images' else images end,
    caracteristiques = case when p_meta ? 'caracteristiques' then p_meta->'caracteristiques' else caracteristiques end,
    maj_le = now()
  where id = p_theme returning * into t;
  perform public.tr_journaliser('theme', 'modification:' || t.slug,
    avant - 'cree_le' - 'maj_le', to_jsonb(t) - 'cree_le' - 'maj_le');
  return public.tr__theme_fiche(p_theme);
end $$;

-- Enregistrement du brouillon (étape 1) : jamais visible des restaurants.
create or replace function public.tr_admin_theme_enregistrer_brouillon(p_theme uuid, p_definition jsonb, p_css text, p_empreinte_attendue text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v public.tr_theme_versions; base public.tr_theme_versions; t public.tr_themes; n int;
begin
  perform public.tr__theme_exiger_admin_ecriture();
  select * into t from public.tr_themes where id = p_theme for update;
  if not found then raise exception 'Thème introuvable.' using errcode = 'P0002'; end if;
  if t.statut = 'suspendu' then raise exception 'Thème suspendu : réactivez-le avant de le modifier.' using errcode = '42501'; end if;
  perform public.tr__theme_valider(p_definition, p_css);
  select * into v from public.tr_theme_versions where theme_id = p_theme and etat = 'brouillon';
  if found then
    if p_empreinte_attendue is not null and v.empreinte <> p_empreinte_attendue then
      raise exception 'Le brouillon a été modifié entre-temps (autre onglet ou autre administrateur). Rechargez avant d''enregistrer.' using errcode = '40001';
    end if;
    update public.tr_theme_versions set definition = p_definition, css = coalesce(p_css, ''),
           empreinte = public.tr__theme_empreinte(p_definition, p_css), cree_par = auth.uid()
     where id = v.id returning * into v;
  else
    select coalesce(max(numero), 0) + 1 into n from public.tr_theme_versions where theme_id = p_theme;
    insert into public.tr_theme_versions (theme_id, numero, etat, definition, css, empreinte, cree_par)
    values (p_theme, n, 'brouillon', p_definition, coalesce(p_css, ''), public.tr__theme_empreinte(p_definition, p_css), auth.uid())
    returning * into v;
  end if;
  -- Une modification d'un thème en test/attente le renvoie en préparation ; un thème publié reste publié
  -- (sa version officielle ne change pas tant qu'une nouvelle version n'est pas validée).
  update public.tr_themes set maj_le = now(), statut = case when statut in ('test','attente') then 'brouillon' else statut end
   where id = p_theme;
  perform public.tr__theme_reviser(p_theme, v.id, 'enregistrement');
  perform public.tr_journaliser('theme', 'brouillon:' || t.slug, null, jsonb_build_object('version', v.numero, 'empreinte', v.empreinte));
  return jsonb_build_object('version_id', v.id, 'numero', v.numero, 'empreinte', v.empreinte);
end $$;

create or replace function public.tr_admin_theme_dupliquer(p_theme uuid, p_nom text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare src public.tr_themes; v public.tr_theme_versions; nouveau uuid; slug_n text; i int := 2;
begin
  perform public.tr__theme_exiger_admin_ecriture();
  select * into src from public.tr_themes where id = p_theme;
  if not found then raise exception 'Thème introuvable.' using errcode = 'P0002'; end if;
  select * into v from public.tr_theme_versions where theme_id = p_theme
   order by (etat = 'brouillon') desc, numero desc limit 1;
  slug_n := left(src.slug, 50) || '-copie';
  while exists (select 1 from public.tr_themes where slug = slug_n) loop slug_n := left(src.slug, 50) || '-copie-' || i; i := i + 1; end loop;
  insert into public.tr_themes (slug, nom, categorie_id, description, image_couverture, images, caracteristiques, cree_par)
  values (slug_n, coalesce(nullif(btrim(p_nom), ''), left(src.nom, 70) || ' (copie)'), src.categorie_id, src.description,
          src.image_couverture, src.images, src.caracteristiques, auth.uid()) returning id into nouveau;
  insert into public.tr_theme_commerce (theme_id) values (nouveau);
  insert into public.tr_theme_versions (theme_id, numero, etat, definition, css, empreinte, cree_par, note)
  values (nouveau, 1, 'brouillon', v.definition, v.css, v.empreinte, auth.uid(), 'Copie de ' || src.slug || ' v' || v.numero)
  returning * into v;
  perform public.tr__theme_reviser(nouveau, v.id, 'duplication');
  perform public.tr_journaliser('theme', 'duplication:' || src.slug, null, jsonb_build_object('nouveau', nouveau, 'slug', slug_n));
  return public.tr__theme_fiche(nouveau);
end $$;

-- Restaurer une version ou une révision antérieure DANS LE BROUILLON (rien n'est publié).
create or replace function public.tr_admin_theme_restaurer(p_theme uuid, p_version bigint default null, p_revision bigint default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare d jsonb; c text; res jsonb;
begin
  perform public.tr__theme_exiger_admin_ecriture();
  if p_revision is not null then
    select definition, css into d, c from public.tr_theme_revisions where id = p_revision and theme_id = p_theme;
  else
    select definition, css into d, c from public.tr_theme_versions where id = p_version and theme_id = p_theme;
  end if;
  if d is null then raise exception 'Version à restaurer introuvable pour ce thème.' using errcode = 'P0002'; end if;
  res := public.tr_admin_theme_enregistrer_brouillon(p_theme, d, c, null);
  perform public.tr_journaliser('theme', 'restauration:' || p_theme, null, jsonb_build_object('version', p_version, 'revision', p_revision));
  return res;
end $$;

-- Étapes 2 à 5 et retraits : une seule fonction, des actions explicites et distinctes.
create or replace function public.tr_admin_theme_action(p_theme uuid, p_action text, p_motif text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare t public.tr_themes; v public.tr_theme_versions; c public.tr_theme_commerce; avant jsonb; impact int; rg public.tr_theme_reglages;
begin
  perform public.tr__theme_exiger_admin_ecriture();
  select * into t from public.tr_themes where id = p_theme for update;
  if not found then raise exception 'Thème introuvable.' using errcode = 'P0002'; end if;
  select * into c from public.tr_theme_commerce where theme_id = p_theme for update;
  select * into rg from public.tr_theme_reglages where id = 1;
  avant := jsonb_build_object('statut', t.statut, 'disponible_catalogue', c.disponible_catalogue);
  case p_action
  when 'envoyer_test' then   -- étape 2 : fige le brouillon en version de test
    select * into v from public.tr_theme_versions where theme_id = p_theme and etat = 'brouillon';
    if not found then raise exception 'Aucun brouillon à envoyer en test.' using errcode = 'P0001'; end if;
    update public.tr_theme_versions set etat = 'remplacee' where theme_id = p_theme and etat = 'test';
    update public.tr_theme_versions set etat = 'test', figee_le = now() where id = v.id;
    update public.tr_themes set statut = case when statut = 'publie' then 'publie' else 'test' end, version_test_id = v.id, maj_le = now() where id = p_theme;
    perform public.tr__theme_reviser(p_theme, v.id, 'envoi_test');
  when 'demander_validation' then
    if t.version_test_id is null then raise exception 'Envoyez d''abord une version en test.' using errcode = 'P0001'; end if;
    update public.tr_themes set statut = case when statut = 'publie' then 'publie' else 'attente' end, maj_le = now() where id = p_theme;
  when 'valider' then        -- étapes 3-4 : la version de test devient la version officielle (sans catalogue)
    if not rg.publication_active then raise exception 'La publication des thèmes est désactivée dans les Options avancées.' using errcode = '42501'; end if;
    if t.version_test_id is null then raise exception 'Aucune version de test à valider.' using errcode = 'P0001'; end if;
    update public.tr_theme_versions set etat = 'remplacee' where theme_id = p_theme and etat = 'publiee';
    update public.tr_theme_versions set etat = 'publiee', figee_le = coalesce(figee_le, now()) where id = t.version_test_id;
    update public.tr_themes set statut = 'publie', version_publiee_id = t.version_test_id, version_test_id = null,
           publie_le = now(), maj_le = now(), suspendu_motif = null where id = p_theme;
  when 'renvoyer_brouillon' then
    if t.statut not in ('test','attente') then raise exception 'Seul un thème en test ou en attente peut revenir en préparation.' using errcode = 'P0001'; end if;
    update public.tr_themes set statut = 'brouillon', maj_le = now() where id = p_theme;
  when 'rendre_disponible' then  -- étape 5 : action explicite, distincte de la publication
    if not rg.publication_active then raise exception 'La publication des thèmes est désactivée dans les Options avancées.' using errcode = '42501'; end if;
    if t.statut <> 'publie' or t.version_publiee_id is null then
      raise exception 'Seul un thème publié (version officielle validée) peut être mis à disposition.' using errcode = 'P0001';
    end if;
    update public.tr_theme_commerce set disponible_catalogue = true, maj_le = now() where theme_id = p_theme;
  when 'retirer_catalogue' then  -- les restaurants qui l'utilisent ou l'ont acheté le conservent
    update public.tr_theme_commerce set disponible_catalogue = false, maj_le = now() where theme_id = p_theme;
  when 'archiver' then
    update public.tr_theme_commerce set disponible_catalogue = false, maj_le = now() where theme_id = p_theme;
    update public.tr_themes set statut = 'archive', maj_le = now() where id = p_theme;
  when 'desarchiver' then
    if t.statut <> 'archive' then raise exception 'Ce thème n''est pas archivé.' using errcode = 'P0001'; end if;
    update public.tr_themes set statut = case when version_publiee_id is not null then 'publie' else 'brouillon' end, maj_le = now() where id = p_theme;
  when 'suspendre' then          -- urgence : les sites concernés reviennent immédiatement à l'apparence classique
    if coalesce(btrim(p_motif), '') = '' then raise exception 'Indiquez le motif de la suspension.' using errcode = '22023'; end if;
    update public.tr_themes set statut = 'suspendu', suspendu_motif = left(btrim(p_motif), 500), maj_le = now() where id = p_theme;
  when 'reactiver' then
    if t.statut <> 'suspendu' then raise exception 'Ce thème n''est pas suspendu.' using errcode = 'P0001'; end if;
    update public.tr_themes set statut = case when version_publiee_id is not null then 'publie' else 'brouillon' end,
           suspendu_motif = null, maj_le = now() where id = p_theme;
  else
    raise exception 'Action inconnue : %', p_action using errcode = '22023';
  end case;
  select count(*) into impact from public.tr_theme_affectations where theme_id = p_theme;
  select * into t from public.tr_themes where id = p_theme;
  select * into c from public.tr_theme_commerce where theme_id = p_theme;
  perform public.tr_journaliser('theme', p_action || ':' || t.slug, avant,
    jsonb_build_object('statut', t.statut, 'disponible_catalogue', c.disponible_catalogue, 'motif', p_motif, 'restaurants_concernes', impact));
  return public.tr__theme_fiche(p_theme) || jsonb_build_object('restaurants_concernes', impact);
end $$;

-- Étape 6 : réglages commerciaux et de visibilité, enregistrés séparément.
create or replace function public.tr_admin_theme_commerce(p_theme uuid, p_reglages jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare avant jsonb; apres jsonb; c public.tr_theme_commerce; r jsonb := coalesce(p_reglages, '{}'::jsonb);
  fa text[]; fi text[]; col text[];
begin
  perform public.tr__theme_exiger_admin_ecriture();
  select to_jsonb(x) into avant from public.tr_theme_commerce x where theme_id = p_theme for update;
  if avant is null then raise exception 'Thème introuvable.' using errcode = 'P0002'; end if;
  if r ? 'formules_autorisees' then select coalesce(array_agg(x), '{}') into fa from jsonb_array_elements_text(r->'formules_autorisees') x; end if;
  if r ? 'formules_incluses' then select coalesce(array_agg(x), '{}') into fi from jsonb_array_elements_text(r->'formules_incluses') x; end if;
  if r ? 'collections' then select coalesce(array_agg(left(btrim(x), 40)), '{}') into col from jsonb_array_elements_text(r->'collections') x where btrim(x) <> ''; end if;
  update public.tr_theme_commerce set
    visible_boutique = coalesce((r->>'visible_boutique')::boolean, visible_boutique),
    masque_nouveaux = coalesce((r->>'masque_nouveaux')::boolean, masque_nouveaux),
    achat_autorise = coalesce((r->>'achat_autorise')::boolean, achat_autorise),
    commercialisation_arretee = coalesce((r->>'commercialisation_arretee')::boolean, commercialisation_arretee),
    utilisation_autorisee = coalesce((r->>'utilisation_autorisee')::boolean, utilisation_autorisee),
    type_acces = coalesce(r->>'type_acces', type_acces),
    prix_fcfa = coalesce((r->>'prix_fcfa')::int, prix_fcfa),
    promo_prix_fcfa = case when r ? 'promo_prix_fcfa' then (nullif(r->>'promo_prix_fcfa', ''))::int else promo_prix_fcfa end,
    promo_debut = case when r ? 'promo_debut' then (nullif(r->>'promo_debut', ''))::timestamptz else promo_debut end,
    promo_fin = case when r ? 'promo_fin' then (nullif(r->>'promo_fin', ''))::timestamptz else promo_fin end,
    formules_autorisees = coalesce(fa, formules_autorisees),
    formules_incluses = coalesce(fi, formules_incluses),
    position = coalesce((r->>'position')::int, position),
    mis_en_avant = coalesce((r->>'mis_en_avant')::boolean, mis_en_avant),
    nouveaute = coalesce((r->>'nouveaute')::boolean, nouveaute),
    populaire = coalesce((r->>'populaire')::boolean, populaire),
    collections = coalesce(col, collections),
    maj_le = now()
  where theme_id = p_theme returning * into c;
  if c.type_acces = 'payant' and c.prix_fcfa <= 0 then raise exception 'Un thème payant doit avoir un prix.' using errcode = '22023'; end if;
  if c.promo_prix_fcfa is not null and c.promo_prix_fcfa >= c.prix_fcfa then
    raise exception 'Le prix promotionnel doit être inférieur au prix normal.' using errcode = '22023';
  end if;
  apres := to_jsonb(c);
  perform public.tr_journaliser('theme', 'commerce:' || p_theme, avant - 'maj_le', apres - 'maj_le');
  return public.tr__theme_fiche(p_theme);
end $$;

-- Ordre de la vitrine (positions 10, 20, 30…) sans toucher aux thèmes eux-mêmes.
create or replace function public.tr_admin_theme_ordre_vitrine(p_ids uuid[])
returns jsonb language plpgsql security definer set search_path = public as $$
declare i int := 1; x uuid; avant jsonb;
begin
  perform public.tr__theme_exiger_admin_ecriture();
  select jsonb_object_agg(theme_id, position) into avant from public.tr_theme_commerce;
  foreach x in array coalesce(p_ids, '{}') loop
    update public.tr_theme_commerce set position = i * 10, maj_le = now() where theme_id = x;
    i := i + 1;
  end loop;
  perform public.tr_journaliser('theme', 'ordre_vitrine', avant, to_jsonb(p_ids));
  return jsonb_build_object('ok', true, 'positions', i - 1);
end $$;

-- Étiquettes : création, modification, activation, liens, suppression non destructive.
create or replace function public.tr_admin_theme_etiquette(p_action text, p_id uuid default null, p_valeurs jsonb default '{}'::jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare e public.tr_theme_etiquettes; avant jsonb; n int;
begin
  perform public.tr_exiger_admin_plateforme();
  if p_action <> 'liste' then perform public.tr__theme_exiger_admin_ecriture(); end if;
  if p_action = 'liste' then
    return coalesce((select jsonb_agg(to_jsonb(x) || jsonb_build_object('themes', (select count(*) from public.tr_theme_etiquettes_liens l where l.etiquette_id = x.id)) order by x.ordre, x.nom)
                     from public.tr_theme_etiquettes x), '[]'::jsonb);
  elsif p_action = 'creer' then
    insert into public.tr_theme_etiquettes (nom, couleur, style, ordre, affichee)
    values (btrim(p_valeurs->>'nom'), coalesce(p_valeurs->>'couleur', '#3868aa'), coalesce(p_valeurs->>'style', 'plein'),
            coalesce((p_valeurs->>'ordre')::int, 100), coalesce((p_valeurs->>'affichee')::boolean, true)) returning * into e;
    perform public.tr_journaliser('theme', 'etiquette_creation:' || e.nom, null, to_jsonb(e));
  elsif p_action = 'modifier' then
    select to_jsonb(x) into avant from public.tr_theme_etiquettes x where id = p_id;
    if avant is null then raise exception 'Étiquette introuvable.' using errcode = 'P0002'; end if;
    update public.tr_theme_etiquettes set
      nom = coalesce(nullif(btrim(p_valeurs->>'nom'), ''), nom), couleur = coalesce(p_valeurs->>'couleur', couleur),
      style = coalesce(p_valeurs->>'style', style), active = coalesce((p_valeurs->>'active')::boolean, active),
      affichee = coalesce((p_valeurs->>'affichee')::boolean, affichee), ordre = coalesce((p_valeurs->>'ordre')::int, ordre)
    where id = p_id returning * into e;
    perform public.tr_journaliser('theme', 'etiquette_modification:' || e.nom, avant, to_jsonb(e));
  elsif p_action = 'supprimer' then
    select to_jsonb(x) into avant from public.tr_theme_etiquettes x where id = p_id;
    if avant is null then raise exception 'Étiquette introuvable.' using errcode = 'P0002'; end if;
    select count(*) into n from public.tr_theme_etiquettes_liens where etiquette_id = p_id;
    if n > 0 then
      raise exception 'Cette étiquette est encore utilisée par % thème(s) : retirez-la des thèmes ou désactivez-la.', n using errcode = 'P0001';
    end if;
    delete from public.tr_theme_etiquettes where id = p_id;
    perform public.tr_journaliser('theme', 'etiquette_suppression:' || (avant->>'nom'), avant, null);
    return jsonb_build_object('ok', true);
  elsif p_action in ('lier','delier') then
    if p_action = 'lier' then
      insert into public.tr_theme_etiquettes_liens (theme_id, etiquette_id) values ((p_valeurs->>'theme_id')::uuid, p_id) on conflict do nothing;
    else
      delete from public.tr_theme_etiquettes_liens where theme_id = (p_valeurs->>'theme_id')::uuid and etiquette_id = p_id;
    end if;
    perform public.tr_journaliser('theme', 'etiquette_' || p_action, null, jsonb_build_object('etiquette', p_id, 'theme', p_valeurs->>'theme_id'));
    return jsonb_build_object('ok', true);
  else
    raise exception 'Action inconnue.' using errcode = '22023';
  end if;
  return to_jsonb(e);
end $$;

create or replace function public.tr_admin_theme_categorie(p_action text, p_id uuid default null, p_valeurs jsonb default '{}'::jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare c public.tr_theme_categories;
begin
  perform public.tr_exiger_admin_plateforme();
  if p_action <> 'liste' then perform public.tr__theme_exiger_admin_ecriture(); end if;
  if p_action = 'liste' then
    return coalesce((select jsonb_agg(to_jsonb(x) || jsonb_build_object('themes', (select count(*) from public.tr_themes t where t.categorie_id = x.id)) order by x.ordre, x.nom)
                     from public.tr_theme_categories x), '[]'::jsonb);
  elsif p_action = 'creer' then
    insert into public.tr_theme_categories (nom, ordre) values (btrim(p_valeurs->>'nom'), coalesce((p_valeurs->>'ordre')::int, 100)) returning * into c;
  elsif p_action = 'modifier' then
    update public.tr_theme_categories set nom = coalesce(nullif(btrim(p_valeurs->>'nom'), ''), nom),
      ordre = coalesce((p_valeurs->>'ordre')::int, ordre), active = coalesce((p_valeurs->>'active')::boolean, active)
    where id = p_id returning * into c;
  else raise exception 'Action inconnue.' using errcode = '22023';
  end if;
  perform public.tr_journaliser('theme', 'categorie_' || p_action || ':' || c.nom, null, to_jsonb(c));
  return to_jsonb(c);
end $$;

-- Options avancées (réglages généraux, thème par défaut, interrupteur du module).
create or replace function public.tr_admin_theme_reglages(p_valeurs jsonb default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare avant public.tr_theme_reglages; r public.tr_theme_reglages; d uuid; cles text[]; ok jsonb;
begin
  perform public.tr_exiger_admin_plateforme();
  select * into avant from public.tr_theme_reglages where id = 1 for update;
  if p_valeurs ? 'exposition_restaurants' then
    raise exception 'L''ouverture aux restaurants ne se règle pas depuis l''interface : elle nécessite l''autorisation du propriétaire (migration dédiée).' using errcode = '42501';
  end if;
  if p_valeurs is not null and not avant.laboratoire_actif and not (p_valeurs ? 'laboratoire_actif') then
    raise exception 'Le Laboratoire de thèmes est désactivé : réactivez-le d''abord.' using errcode = '42501';
  end if;
  if not avant.exposition_restaurants and ((p_valeurs->>'module_actif')::boolean is true or nullif(p_valeurs->>'theme_defaut_id', '') is not null) then
    raise exception 'Phase « administration uniquement » : la rubrique des gestionnaires et le thème par défaut restent fermés tant que le propriétaire n''a pas autorisé l''ouverture aux restaurants.' using errcode = '42501';
  end if;
  if p_valeurs is not null then
    if p_valeurs ? 'theme_defaut_id' then
      d := nullif(p_valeurs->>'theme_defaut_id', '')::uuid;
      if d is not null and not exists (
        select 1 from public.tr_themes t join public.tr_theme_commerce c on c.theme_id = t.id
         where t.id = d and t.statut = 'publie' and t.version_publiee_id is not null and c.type_acces = 'gratuit' and c.disponible_catalogue) then
        raise exception 'Le thème par défaut doit être publié, mis à disposition et gratuit.' using errcode = '22023';
      end if;
    end if;
    if p_valeurs ? 'personnalisation_cles' then
      select coalesce(array_agg(x), '{}') into cles from jsonb_array_elements_text(p_valeurs->'personnalisation_cles') x
       where x in ('primary','secondary','fontHeading','fontBody','buttonShape','heroVariant');
    end if;
    update public.tr_theme_reglages set
      laboratoire_actif = coalesce((p_valeurs->>'laboratoire_actif')::boolean, laboratoire_actif),
      module_actif = coalesce((p_valeurs->>'module_actif')::boolean, module_actif),
      boutique_active = coalesce((p_valeurs->>'boutique_active')::boolean, boutique_active),
      achats_autorises = coalesce((p_valeurs->>'achats_autorises')::boolean, achats_autorises),
      utilisation_active = coalesce((p_valeurs->>'utilisation_active')::boolean, utilisation_active),
      publication_active = coalesce((p_valeurs->>'publication_active')::boolean, publication_active),
      tests_prives_actifs = coalesce((p_valeurs->>'tests_prives_actifs')::boolean, tests_prives_actifs),
      personnalisation_active = coalesce((p_valeurs->>'personnalisation_active')::boolean, personnalisation_active),
      personnalisation_cles = coalesce(cles, personnalisation_cles),
      theme_defaut_id = case when p_valeurs ? 'theme_defaut_id' then d else theme_defaut_id end,
      regles = case when p_valeurs ? 'regles' and jsonb_typeof(p_valeurs->'regles') = 'object' then p_valeurs->'regles' else regles end,
      maj_par = auth.uid(), maj_le = now()
    where id = 1 returning * into r;
    perform public.tr_journaliser('theme', 'reglages', to_jsonb(avant) - 'maj_le' - 'maj_par', to_jsonb(r) - 'maj_le' - 'maj_par');
  else
    r := avant;
  end if;
  return to_jsonb(r) || jsonb_build_object('theme_defaut', (select jsonb_build_object('id', t.id, 'nom', t.nom) from public.tr_themes t where t.id = r.theme_defaut_id));
end $$;

-- Restaurants et utilisations.
create or replace function public.tr_admin_theme_restaurants(p_recherche text default null, p_theme uuid default null, p_page int default 1, p_taille int default 25)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare q text := nullif(btrim(coalesce(p_recherche, '')), ''); total int; lignes jsonb;
  taille int := least(greatest(coalesce(p_taille, 25), 1), 100); page int := greatest(coalesce(p_page, 1), 1);
begin
  perform public.tr_exiger_admin_plateforme();
  with base as (
    select r.id, r.name, r.slug, r.plan, r.subscription_status, a.theme_id, a.version_id, a.acces, a.applique_le, a.achat_id, a.personnalisation,
           t.nom as theme_nom, t.statut as theme_statut, v.numero as version_numero, t.version_publiee_id,
           (select numero from public.tr_theme_versions where id = t.version_publiee_id) as version_publiee_numero,
           row_number() over (order by a.applique_le desc nulls last, r.name) as rang
    from public.restaurants r
    left join public.tr_theme_affectations a on a.restaurant_id = r.id
    left join public.tr_themes t on t.id = a.theme_id
    left join public.tr_theme_versions v on v.id = a.version_id
    where (q is null or r.name ilike '%' || q || '%' or r.slug ilike '%' || q || '%' or r.id::text = q)
      and (p_theme is null or a.theme_id = p_theme)
  )
  select (select count(*) from base),
         coalesce(jsonb_agg(jsonb_build_object('restaurant_id', id, 'nom', name, 'slug', slug, 'formule', plan, 'abonnement', subscription_status,
           'formule_effective', public.tr__theme_formule(id),
           'theme_id', theme_id, 'theme_nom', theme_nom, 'theme_statut', theme_statut, 'version_id', version_id, 'version_numero', version_numero,
           'version_publiee_numero', version_publiee_numero, 'a_jour', version_id is not distinct from version_publiee_id,
           'acces', acces, 'achat_id', achat_id, 'applique_le', applique_le,
           'personnalise', personnalisation is not null and personnalisation <> '{}'::jsonb) order by rang)
           filter (where rang > (page - 1) * taille and rang <= page * taille), '[]'::jsonb)
    into total, lignes from base;
  return jsonb_build_object('total', total, 'page', page, 'taille', taille, 'lignes', lignes);
end $$;

create or replace function public.tr_admin_theme_restaurant_detail(p_restaurant uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare res jsonb;
begin
  perform public.tr_exiger_admin_plateforme();
  select jsonb_build_object('restaurant_id', r.id, 'nom', r.name, 'slug', r.slug, 'formule', r.plan, 'abonnement', r.subscription_status,
    'formule_effective', public.tr__theme_formule(r.id),
    'affectation', (select to_jsonb(a) || jsonb_build_object('theme', public.tr__theme_fiche(a.theme_id),
                      'version_numero', (select numero from public.tr_theme_versions where id = a.version_id),
                      'droit_actuel', public.tr__theme_droit(r.id, a.theme_id, 'rendu'))
                    from public.tr_theme_affectations a where a.restaurant_id = r.id),
    'achats', coalesce((select jsonb_agg(jsonb_build_object('id', x.id, 'theme', t.nom, 'prix_fcfa', x.prix_fcfa, 'statut', x.statut,
                      'reference', x.reference_paiement, 'cree_le', x.cree_le, 'confirme_le', x.confirme_le) order by x.cree_le desc)
                      from public.tr_theme_achats x join public.tr_themes t on t.id = x.theme_id where x.restaurant_id = r.id), '[]'::jsonb),
    'historique', coalesce((select jsonb_agg(jsonb_build_object('action', h.action, 'theme', t.nom, 'version_id', h.version_id, 'cree_le', h.cree_le, 'details', h.details) order by h.cree_le desc)
                      from public.tr_theme_affectations_historique h left join public.tr_themes t on t.id = h.theme_id where h.restaurant_id = r.id), '[]'::jsonb))
  into res from public.restaurants r where r.id = p_restaurant;
  if res is null then raise exception 'Restaurant introuvable.' using errcode = 'P0002'; end if;
  return res;
end $$;

-- Mise à jour CONTRÔLÉE vers la version publiée, pour les restaurants explicitement sélectionnés.
create or replace function public.tr_admin_theme_migrer_version(p_theme uuid, p_restaurants uuid[])
returns jsonb language plpgsql security definer set search_path = public as $$
declare t public.tr_themes; x uuid; n int := 0; ancienne bigint;
begin
  perform public.tr__theme_exiger_admin_ecriture();
  select * into t from public.tr_themes where id = p_theme;
  if t.version_publiee_id is null then raise exception 'Aucune version publiée pour ce thème.' using errcode = 'P0001'; end if;
  foreach x in array coalesce(p_restaurants, '{}') loop
    select version_id into ancienne from public.tr_theme_affectations where restaurant_id = x and theme_id = p_theme for update;
    if found and ancienne is distinct from t.version_publiee_id then
      update public.tr_theme_affectations set version_id = t.version_publiee_id, maj_le = now() where restaurant_id = x;
      insert into public.tr_theme_affectations_historique (restaurant_id, theme_id, version_id, action, acteur, details)
      values (x, p_theme, t.version_publiee_id, 'mise_a_jour_version', auth.uid(), jsonb_build_object('ancienne_version_id', ancienne));
      n := n + 1;
    end if;
  end loop;
  perform public.tr_journaliser('theme', 'migration_version:' || t.slug, null,
    jsonb_build_object('version_id', t.version_publiee_id, 'restaurants', to_jsonb(p_restaurants), 'mis_a_jour', n));
  return jsonb_build_object('mis_a_jour', n);
end $$;

-- Retour d'un restaurant à une version précédente (réversibilité d'une migration).
create or replace function public.tr_admin_theme_fixer_version(p_restaurant uuid, p_version bigint)
returns jsonb language plpgsql security definer set search_path = public as $$
declare a public.tr_theme_affectations; v public.tr_theme_versions;
begin
  perform public.tr__theme_exiger_admin_ecriture();
  select * into a from public.tr_theme_affectations where restaurant_id = p_restaurant for update;
  if not found then raise exception 'Ce restaurant n''a pas de thème appliqué.' using errcode = 'P0002'; end if;
  select * into v from public.tr_theme_versions where id = p_version and theme_id = a.theme_id and etat in ('publiee','remplacee');
  if not found then raise exception 'Version non publiée ou d''un autre thème.' using errcode = '22023'; end if;
  update public.tr_theme_affectations set version_id = v.id, maj_le = now() where restaurant_id = p_restaurant;
  insert into public.tr_theme_affectations_historique (restaurant_id, theme_id, version_id, action, acteur, details)
  values (p_restaurant, a.theme_id, v.id, 'retour_version', auth.uid(), jsonb_build_object('ancienne_version_id', a.version_id));
  perform public.tr_journaliser('theme', 'retour_version', jsonb_build_object('version_id', a.version_id), jsonb_build_object('version_id', v.id, 'restaurant', p_restaurant));
  return jsonb_build_object('ok', true);
end $$;

-- Achats : liste et confirmation administrative du paiement (le droit n'existe qu'après confirmation).
create or replace function public.tr_admin_theme_achats(p_statut text default null, p_page int default 1)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare total int; lignes jsonb; page int := greatest(coalesce(p_page, 1), 1);
begin
  perform public.tr_exiger_admin_plateforme();
  with base as (
    select x.*, t.nom as theme_nom, r.name as restaurant_nom, row_number() over (order by x.cree_le desc) as rang
    from public.tr_theme_achats x join public.tr_themes t on t.id = x.theme_id join public.restaurants r on r.id = x.restaurant_id
    where p_statut is null or x.statut = p_statut)
  select (select count(*) from base), coalesce(jsonb_agg(jsonb_build_object('id', id, 'theme_id', theme_id, 'theme', theme_nom,
           'restaurant_id', restaurant_id, 'restaurant', restaurant_nom, 'prix_fcfa', prix_fcfa, 'statut', statut,
           'reference', reference_paiement, 'cree_le', cree_le, 'confirme_le', confirme_le, 'note', note) order by rang)
           filter (where rang > (page - 1) * 25 and rang <= page * 25), '[]'::jsonb)
  into total, lignes from base;
  return jsonb_build_object('total', total, 'page', page, 'lignes', lignes);
end $$;

create or replace function public.tr_admin_theme_achat_decision(p_achat uuid, p_decision text, p_reference text default null, p_note text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare x public.tr_theme_achats; avant jsonb;
begin
  perform public.tr__theme_exiger_admin_ecriture();
  select * into x from public.tr_theme_achats where id = p_achat for update;
  if not found then raise exception 'Achat introuvable.' using errcode = 'P0002'; end if;
  avant := to_jsonb(x);
  if p_decision = 'confirmer' then
    if x.statut <> 'en_attente' then raise exception 'Seul un achat en attente peut être confirmé.' using errcode = 'P0001'; end if;
    if coalesce(btrim(p_reference), '') = '' then raise exception 'Indiquez la référence du paiement reçu.' using errcode = '22023'; end if;
    update public.tr_theme_achats set statut = 'confirme', reference_paiement = left(btrim(p_reference), 120),
           confirme_par = auth.uid(), confirme_le = now(), note = coalesce(p_note, note) where id = p_achat returning * into x;
  elsif p_decision = 'annuler' then
    if x.statut <> 'en_attente' then raise exception 'Seul un achat en attente peut être annulé.' using errcode = 'P0001'; end if;
    update public.tr_theme_achats set statut = 'annule', note = coalesce(p_note, note) where id = p_achat returning * into x;
  elsif p_decision = 'rembourser' then
    if x.statut <> 'confirme' then raise exception 'Seul un achat confirmé peut être marqué remboursé.' using errcode = 'P0001'; end if;
    update public.tr_theme_achats set statut = 'rembourse', note = coalesce(p_note, note) where id = p_achat returning * into x;
  else raise exception 'Décision inconnue.' using errcode = '22023';
  end if;
  perform public.tr_journaliser('theme', 'achat_' || p_decision, avant, to_jsonb(x));
  return to_jsonb(x);
end $$;

create or replace function public.tr_admin_theme_journal(p_page int default 1)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare page int := greatest(coalesce(p_page, 1), 1);
begin
  perform public.tr_exiger_admin_plateforme();
  return jsonb_build_object(
    'total', (select count(*) from public.tr_journal_plateforme where categorie = 'theme'),
    'page', page,
    'lignes', coalesce((select jsonb_agg(jsonb_build_object('cree_le', j.cree_le, 'admin', j.admin_email, 'element', j.element, 'avant', j.ancienne_valeur,
                         'apres', j.nouvelle_valeur, 'resultat', j.resultat) order by j.cree_le desc)
                        from (select * from public.tr_journal_plateforme where categorie = 'theme' order by cree_le desc
                              offset (page - 1) * 30 limit 30) j), '[]'::jsonb));
end $$;

-- 12. PRÉVISUALISATION (administration et gestionnaire) ---------------------------------------------
-- Administration : n'importe quelle version (brouillon compris) si les tests privés sont actifs.
-- Gestionnaire : uniquement la version publiée d'un thème disponible au catalogue — la prévisualisation
-- ne donne JAMAIS le droit de l'utiliser.
create or replace function public.tr_theme_apercu(p_theme uuid, p_version bigint default null, p_restaurant uuid default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare t public.tr_themes; v public.tr_theme_versions; rg public.tr_theme_reglages; admin boolean := public.tr_est_admin_plateforme();
begin
  if auth.uid() is null then raise exception 'Connexion requise.' using errcode = '42501'; end if;
  select * into rg from public.tr_theme_reglages where id = 1;
  select * into t from public.tr_themes where id = p_theme;
  if not found then raise exception 'Thème introuvable.' using errcode = 'P0002'; end if;
  if admin then
    perform public.tr__theme_exiger_admin_ecriture();
    if p_version is null then
      select * into v from public.tr_theme_versions where theme_id = p_theme order by (etat = 'brouillon') desc, numero desc limit 1;
    else
      select * into v from public.tr_theme_versions where id = p_version and theme_id = p_theme;
    end if;
    if v.etat in ('brouillon','test') and not rg.tests_prives_actifs then
      raise exception 'Les tests privés sont désactivés dans les Options avancées.' using errcode = '42501';
    end if;
    insert into public.tr_theme_evenements (theme_id, restaurant_id, type, origine) values (p_theme, p_restaurant, 'previsualisation', 'administration');
  else
    if p_restaurant is null then raise exception 'Restaurant requis.' using errcode = '22023'; end if;
    perform public.tr__theme_exiger_gestionnaire(p_restaurant);
    if t.statut = 'suspendu' then raise exception 'Ce thème est momentanément indisponible.' using errcode = '42501'; end if;
    if not exists (select 1 from public.tr_theme_commerce c where c.theme_id = p_theme and c.disponible_catalogue)
       and not exists (select 1 from public.tr_theme_affectations a where a.theme_id = p_theme and a.restaurant_id = p_restaurant) then
      raise exception 'Ce thème n''est pas disponible.' using errcode = '42501';
    end if;
    select * into v from public.tr_theme_versions where id = t.version_publiee_id;
    insert into public.tr_theme_evenements (theme_id, restaurant_id, type, origine) values (p_theme, p_restaurant, 'previsualisation', 'gestionnaire');
  end if;
  if v.id is null then raise exception 'Aucune version prévisualisable.' using errcode = 'P0002'; end if;
  return jsonb_build_object('theme_id', t.id, 'nom', t.nom, 'version_id', v.id, 'numero', v.numero, 'etat', v.etat,
                            'definition', v.definition, 'css', v.css, 'empreinte', v.empreinte);
end $$;

-- 13. GESTIONNAIRE (restaurateurs) -----------------------------------------------------------------
-- État du module : seule information lisible sans droit particulier (affichage de la rubrique).
create or replace function public.tr_theme_module_etat()
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object('actif', public.tr__theme_expose() and coalesce((select module_actif from public.tr_theme_reglages where id = 1), false));
$$;

create or replace function public.tr_theme_catalogue(p_restaurant uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare rg public.tr_theme_reglages; f text; res jsonb;
begin
  perform public.tr__theme_exiger_gestionnaire(p_restaurant);
  select * into rg from public.tr_theme_reglages where id = 1;
  f := public.tr__theme_formule(p_restaurant);
  select jsonb_build_object(
    'boutique_active', rg.boutique_active, 'achats_autorises', rg.achats_autorises, 'utilisation_active', rg.utilisation_active,
    'personnalisation_active', rg.personnalisation_active, 'personnalisation_cles', to_jsonb(rg.personnalisation_cles),
    'formule_effective', f,
    'actuel', (select jsonb_build_object('theme_id', a.theme_id, 'nom', t.nom, 'version_numero', v.numero, 'acces', a.acces,
                 'applique_le', a.applique_le, 'personnalisation', a.personnalisation,
                 'droit', public.tr__theme_droit(p_restaurant, a.theme_id, 'rendu'),
                 'mise_a_jour_disponible', t.version_publiee_id is distinct from a.version_id)
               from public.tr_theme_affectations a join public.tr_themes t on t.id = a.theme_id
               left join public.tr_theme_versions v on v.id = a.version_id where a.restaurant_id = p_restaurant),
    'themes', case when not rg.boutique_active then '[]'::jsonb else coalesce((
      select jsonb_agg(public.tr__theme_fiche_publique(t.id)
               || jsonb_build_object('droit', public.tr__theme_droit(p_restaurant, t.id, 'nouvelle'),
                                     'achat_en_attente', exists (select 1 from public.tr_theme_achats x where x.theme_id = t.id and x.restaurant_id = p_restaurant and x.statut = 'en_attente'),
                                     'peut_acheter', rg.achats_autorises and c.type_acces = 'payant' and c.achat_autorise and not c.commercialisation_arretee
                                                     and not exists (select 1 from public.tr_theme_achats x where x.theme_id = t.id and x.restaurant_id = p_restaurant and x.statut in ('confirme','en_attente')))
               order by c.mis_en_avant desc, c.position, t.nom)
        from public.tr_themes t join public.tr_theme_commerce c on c.theme_id = t.id
       where t.statut = 'publie' and c.disponible_catalogue and c.visible_boutique
         and (not c.masque_nouveaux or exists (select 1 from public.tr_theme_affectations a where a.theme_id = t.id and a.restaurant_id = p_restaurant)
              or exists (select 1 from public.tr_theme_achats x where x.theme_id = t.id and x.restaurant_id = p_restaurant and x.statut = 'confirme'))), '[]'::jsonb) end,
    'achats', coalesce((select jsonb_agg(jsonb_build_object('id', x.id, 'theme_id', x.theme_id, 'theme', t.nom, 'prix_fcfa', x.prix_fcfa, 'statut', x.statut,
                 'cree_le', x.cree_le, 'confirme_le', x.confirme_le) order by x.cree_le desc)
               from public.tr_theme_achats x join public.tr_themes t on t.id = x.theme_id where x.restaurant_id = p_restaurant), '[]'::jsonb))
  into res;
  return res;
end $$;

create or replace function public.tr_theme_consulter(p_restaurant uuid, p_theme uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare res jsonb;
begin
  perform public.tr__theme_exiger_gestionnaire(p_restaurant);
  if not exists (select 1 from public.tr_themes t join public.tr_theme_commerce c on c.theme_id = t.id
                  where t.id = p_theme and t.statut = 'publie' and c.disponible_catalogue) then
    raise exception 'Ce thème n''est pas disponible.' using errcode = '42501';
  end if;
  insert into public.tr_theme_evenements (theme_id, restaurant_id, type) values (p_theme, p_restaurant, 'consultation');
  res := public.tr__theme_fiche_publique(p_theme);
  return res || jsonb_build_object('droit', public.tr__theme_droit(p_restaurant, p_theme, 'nouvelle'));
end $$;

-- Demande d'achat : enregistrée « en attente ». Le droit d'utilisation n'existe qu'après la
-- confirmation du paiement (administration) — jamais à la simple demande.
create or replace function public.tr_theme_acheter(p_restaurant uuid, p_theme uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare rg public.tr_theme_reglages; c public.tr_theme_commerce; t public.tr_themes; x public.tr_theme_achats;
begin
  perform public.tr__theme_exiger_gestionnaire(p_restaurant);
  if not public.tr_restaurant_can(p_restaurant, null) and not public.tr_restaurant_can(p_restaurant, 'payments') then
    raise exception 'Seul le propriétaire, un administrateur ou un employé autorisé (Paiements) peut acheter un thème.' using errcode = '42501';
  end if;
  select * into rg from public.tr_theme_reglages where id = 1;
  select * into t from public.tr_themes where id = p_theme;
  select * into c from public.tr_theme_commerce where theme_id = p_theme;
  if not rg.achats_autorises or not rg.boutique_active then raise exception 'Les achats de thèmes sont momentanément fermés.' using errcode = '42501'; end if;
  if t.id is null or t.statut <> 'publie' or not c.disponible_catalogue or c.type_acces <> 'payant' or not c.achat_autorise or c.commercialisation_arretee then
    raise exception 'Ce thème ne peut pas être acheté.' using errcode = '42501';
  end if;
  if exists (select 1 from public.tr_theme_achats where theme_id = p_theme and restaurant_id = p_restaurant and statut in ('confirme','en_attente')) then
    raise exception 'Un achat existe déjà pour ce thème (en attente ou confirmé).' using errcode = 'P0001';
  end if;
  insert into public.tr_theme_achats (theme_id, restaurant_id, prix_fcfa, statut, demande_par)
  values (p_theme, p_restaurant, public.tr__theme_prix_effectif(c), 'en_attente', auth.uid()) returning * into x;
  perform public.tr_journaliser('theme', 'achat_demande:' || t.slug, null, jsonb_build_object('achat', x.id, 'restaurant', p_restaurant, 'prix_fcfa', x.prix_fcfa));
  return to_jsonb(x);
end $$;

create or replace function public.tr_theme_utiliser(p_restaurant uuid, p_theme uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare rg public.tr_theme_reglages; d jsonb; t public.tr_themes; ancien public.tr_theme_affectations;
begin
  perform public.tr__theme_exiger_gestionnaire(p_restaurant);
  select * into rg from public.tr_theme_reglages where id = 1;
  if not rg.utilisation_active then raise exception 'L''utilisation des thèmes est momentanément désactivée.' using errcode = '42501'; end if;
  d := public.tr__theme_droit(p_restaurant, p_theme, 'nouvelle');
  if not coalesce((d->>'ok')::boolean, false) then
    raise exception 'Vous n''avez pas le droit d''utiliser ce thème (%).', d->>'raison' using errcode = '42501';
  end if;
  select * into t from public.tr_themes where id = p_theme;
  select * into ancien from public.tr_theme_affectations where restaurant_id = p_restaurant for update;
  insert into public.tr_theme_affectations (restaurant_id, theme_id, version_id, acces, achat_id, personnalisation, applique_par, applique_le, maj_le)
  values (p_restaurant, p_theme, t.version_publiee_id, d->>'acces', nullif(d->>'achat_id', '')::uuid, '{}'::jsonb, auth.uid(), now(), now())
  on conflict (restaurant_id) do update set theme_id = excluded.theme_id, version_id = excluded.version_id, acces = excluded.acces,
    achat_id = excluded.achat_id,
    personnalisation = case when public.tr_theme_affectations.theme_id = excluded.theme_id then public.tr_theme_affectations.personnalisation else '{}'::jsonb end,
    applique_par = excluded.applique_par, applique_le = now(), maj_le = now();
  insert into public.tr_theme_affectations_historique (restaurant_id, theme_id, version_id, action, acteur, details)
  values (p_restaurant, p_theme, t.version_publiee_id, 'application', auth.uid(),
          jsonb_build_object('acces', d->>'acces', 'ancien_theme', ancien.theme_id, 'ancienne_version', ancien.version_id, 'ancienne_personnalisation', ancien.personnalisation));
  insert into public.tr_theme_evenements (theme_id, restaurant_id, type) values (p_theme, p_restaurant, 'selection');
  perform public.tr_journaliser('theme', 'application:' || t.slug, jsonb_build_object('theme', ancien.theme_id),
    jsonb_build_object('theme', p_theme, 'restaurant', p_restaurant, 'acces', d->>'acces'));
  return jsonb_build_object('ok', true, 'acces', d->>'acces', 'version_id', t.version_publiee_id);
end $$;

create or replace function public.tr_theme_revenir_classique(p_restaurant uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare ancien public.tr_theme_affectations;
begin
  perform public.tr__theme_exiger_gestionnaire(p_restaurant);
  delete from public.tr_theme_affectations where restaurant_id = p_restaurant returning * into ancien;
  if ancien.restaurant_id is not null then
    insert into public.tr_theme_affectations_historique (restaurant_id, theme_id, version_id, action, acteur, details)
    values (p_restaurant, ancien.theme_id, ancien.version_id, 'retour_classique', auth.uid(), jsonb_build_object('personnalisation', ancien.personnalisation));
    perform public.tr_journaliser('theme', 'retour_classique', jsonb_build_object('theme', ancien.theme_id), jsonb_build_object('restaurant', p_restaurant));
  end if;
  return jsonb_build_object('ok', true);
end $$;

-- Personnalisation : uniquement les clés autorisées par l'administration, valeurs contrôlées.
create or replace function public.tr_theme_personnaliser(p_restaurant uuid, p_valeurs jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare rg public.tr_theme_reglages; k text; v text; propre jsonb := '{}'::jsonb; avant jsonb;
begin
  perform public.tr__theme_exiger_gestionnaire(p_restaurant);
  select * into rg from public.tr_theme_reglages where id = 1;
  if not rg.personnalisation_active then raise exception 'La personnalisation est momentanément désactivée.' using errcode = '42501'; end if;
  if not exists (select 1 from public.tr_theme_affectations where restaurant_id = p_restaurant) then
    raise exception 'Appliquez d''abord un thème.' using errcode = 'P0001';
  end if;
  for k, v in select key, value #>> '{}' from jsonb_each(coalesce(p_valeurs, '{}'::jsonb)) loop
    if not (k = any(rg.personnalisation_cles)) then raise exception 'Réglage non autorisé : %', k using errcode = '42501'; end if;
    if v is null or v = '' then continue; end if;
    if k in ('primary','secondary') and v !~ '^#[0-9a-fA-F]{6}$' then raise exception 'Couleur invalide.' using errcode = '22023'; end if;
    if k in ('fontHeading','fontBody') and not (v = any(public.tr__theme_polices())) then raise exception 'Police non autorisée.' using errcode = '22023'; end if;
    if k = 'buttonShape' and v not in ('arrondi','pilule','carre') then raise exception 'Forme de bouton invalide.' using errcode = '22023'; end if;
    if k = 'heroVariant' and v not in ('plein','centre','split','compact') then raise exception 'Disposition invalide.' using errcode = '22023'; end if;
    propre := propre || jsonb_build_object(k, v);
  end loop;
  select personnalisation into avant from public.tr_theme_affectations where restaurant_id = p_restaurant for update;
  update public.tr_theme_affectations set personnalisation = propre, maj_le = now() where restaurant_id = p_restaurant;
  insert into public.tr_theme_affectations_historique (restaurant_id, action, acteur, details)
  values (p_restaurant, 'personnalisation', auth.uid(), jsonb_build_object('avant', avant, 'apres', propre));
  return jsonb_build_object('ok', true, 'personnalisation', propre);
end $$;

-- 14. VITRINE PUBLIQUE ------------------------------------------------------------------------------
-- Ne renvoie que l'apparence (aucune donnée commerciale ni personnelle), et seulement si le thème
-- appliqué est encore autorisé pour ce restaurant. Sinon : null -> apparence classique.
create or replace function public.tr_theme_vitrine(p_restaurant uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare a public.tr_theme_affectations; v public.tr_theme_versions; d jsonb;
begin
  if not public.tr__theme_expose() then return null; end if;   -- phase 1 / interrupteur : jamais de thème sur les sites publics
  if not coalesce((select utilisation_active from public.tr_theme_reglages where id = 1), false) then return null; end if;
  select * into a from public.tr_theme_affectations where restaurant_id = p_restaurant;
  if not found then return null; end if;
  if a.acces = 'defaut' then
    -- thème par défaut : doit toujours être publié et non suspendu
    if not exists (select 1 from public.tr_themes t where t.id = a.theme_id and t.statut in ('publie','archive')) then return null; end if;
  elsif a.acces <> 'administration' then
    d := public.tr__theme_droit(p_restaurant, a.theme_id, 'rendu');
    if not coalesce((d->>'ok')::boolean, false) then return null; end if;
  elsif exists (select 1 from public.tr_themes t where t.id = a.theme_id and t.statut = 'suspendu') then
    return null;
  end if;
  select * into v from public.tr_theme_versions where id = a.version_id;
  return jsonb_build_object('theme_id', a.theme_id, 'version_id', v.id, 'numero', v.numero, 'empreinte', v.empreinte,
                            'definition', v.definition, 'css', v.css, 'personnalisation', a.personnalisation);
end $$;

-- 15. THÈME PAR DÉFAUT DES NOUVEAUX RESTAURANTS ----------------------------------------------------
-- N'agit qu'à la création d'un restaurant et seulement si un thème par défaut est choisi ; ne
-- remplace jamais le thème des restaurants existants. Une erreur ici n'empêche jamais l'inscription.
create or replace function public.tr__theme_defaut_nouveau_restaurant()
returns trigger language plpgsql security definer set search_path = public as $$
declare d uuid; v bigint;
begin
  begin
    if not public.tr__theme_expose() then return new; end if;
    select theme_defaut_id into d from public.tr_theme_reglages where id = 1;
    if d is null then return new; end if;
    select t.version_publiee_id into v from public.tr_themes t join public.tr_theme_commerce c on c.theme_id = t.id
     where t.id = d and t.statut = 'publie' and c.type_acces = 'gratuit';
    if v is null then return new; end if;
    insert into public.tr_theme_affectations (restaurant_id, theme_id, version_id, acces) values (new.id, d, v, 'defaut')
      on conflict (restaurant_id) do nothing;
    insert into public.tr_theme_affectations_historique (restaurant_id, theme_id, version_id, action, details)
    values (new.id, d, v, 'theme_par_defaut', jsonb_build_object('automatique', true));
  exception when others then
    raise warning 'Thème par défaut non appliqué au restaurant % : %', new.id, sqlerrm;
  end;
  return new;
end $$;
drop trigger if exists tr_theme_defaut_nouveau_restaurant on public.restaurants;
create trigger tr_theme_defaut_nouveau_restaurant after insert on public.restaurants
  for each row execute function public.tr__theme_defaut_nouveau_restaurant();

-- 16. DROITS D'EXÉCUTION ---------------------------------------------------------------------------
do $$
declare f text;
begin
  foreach f in array array[
    'tr__theme_valider(jsonb,text)','tr__theme_empreinte(jsonb,text)','tr__theme_polices()',
    'tr__theme_prix_effectif(public.tr_theme_commerce)','tr__theme_en_promo(public.tr_theme_commerce)',
    'tr__theme_version_figee()','tr__theme_achat_non_supprimable()','tr__theme_defaut_nouveau_restaurant()'] loop
    execute format('revoke all on function public.%s from public, anon, authenticated', f);
  end loop;
  foreach f in array array[
    'tr_admin_theme_tableau()','tr_admin_theme_liste(text,text,text,int,int,uuid,uuid)','tr_admin_theme_lire(uuid)',
    'tr_admin_theme_definition(bigint,bigint)','tr_admin_theme_creer(jsonb,jsonb,text)','tr_admin_theme_enregistrer_meta(uuid,jsonb)',
    'tr_admin_theme_enregistrer_brouillon(uuid,jsonb,text,text)','tr_admin_theme_dupliquer(uuid,text)','tr_admin_theme_restaurer(uuid,bigint,bigint)',
    'tr_admin_theme_action(uuid,text,text)','tr_admin_theme_commerce(uuid,jsonb)','tr_admin_theme_ordre_vitrine(uuid[])',
    'tr_admin_theme_etiquette(text,uuid,jsonb)','tr_admin_theme_categorie(text,uuid,jsonb)','tr_admin_theme_reglages(jsonb)',
    'tr_admin_theme_restaurants(text,uuid,int,int)','tr_admin_theme_restaurant_detail(uuid)','tr_admin_theme_migrer_version(uuid,uuid[])',
    'tr_admin_theme_fixer_version(uuid,bigint)','tr_admin_theme_achats(text,int)','tr_admin_theme_achat_decision(uuid,text,text,text)',
    'tr_admin_theme_journal(int)','tr_theme_apercu(uuid,bigint,uuid)','tr_theme_module_etat()','tr_theme_catalogue(uuid)',
    'tr_theme_consulter(uuid,uuid)','tr_theme_acheter(uuid,uuid)','tr_theme_utiliser(uuid,uuid)','tr_theme_revenir_classique(uuid)',
    'tr_theme_personnaliser(uuid,jsonb)'] loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
  revoke all on function public.tr_theme_vitrine(uuid) from public;
  grant execute on function public.tr_theme_vitrine(uuid) to anon, authenticated;
end $$;

-- 17. Chemin de recherche figé pour les fonctions utilitaires (recommandation de l'analyseur Supabase).
alter function public.tr__theme_polices() set search_path = public;
alter function public.tr__theme_version_figee() set search_path = public;
alter function public.tr__theme_achat_non_supprimable() set search_path = public;
alter function public.tr__theme_valider(jsonb, text) set search_path = public;
alter function public.tr__theme_empreinte(jsonb, text) set search_path = public;
alter function public.tr__theme_prix_effectif(public.tr_theme_commerce) set search_path = public;
alter function public.tr__theme_en_promo(public.tr_theme_commerce) set search_path = public;

commit;
