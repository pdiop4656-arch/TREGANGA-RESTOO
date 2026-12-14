-- TerangaResto — LABORATOIRE DE THÈMES v2 (constructeur de sites).
-- Migration ADDITIVE au-dessus de 20261214_laboratoire_themes.sql (déjà en production).
-- Aucune table métier n'est modifiée (restaurants, produits, catégories, commandes, paiements, abonnements).
-- Seuls des objets du Laboratoire (tables tr_theme_*, fonctions tr_*theme*) sont étendus ou redéfinis.
--
-- Apports :
--   * définition de thème « schema 2 » : arbre de page (sections > conteneurs > éléments), styles par écran,
--     animations, blocs de code isolés ; validée par la base (taille, profondeur, types, contenu dangereux) ;
--   * cycle de vie complet : brouillon -> en création -> test -> en validation -> validé -> publié (interne)
--     -> disponible -> commercialisé ; suspendu / archivé ;
--   * bibliothèque centrale (tr_theme_ressources + versions) : sections, modèles, composants, animations,
--     boutons, styles, palettes, typographies, médias ;
--   * médias : compartiment de stockage « theme-medias » (lecture publique, écriture administrateurs) ;
--   * présentation commerciale (aperçu) distincte du site produit par le thème ;
--   * réglages de classement / affichage de la boutique, nom de la rubrique, interrupteurs distincts ;
--   * assistance IA : autorisation + quota + journal (l'appel au modèle se fait dans la fonction Edge
--     « theme-studio-ia », jamais depuis le navigateur) ;
--   * produits : lecture ADMIN des produits réels d'un restaurant pour la bibliothèque et l'aperçu.
--     Les thèmes ne copient jamais de produits : ils contiennent des règles (catégorie, nouveautés,
--     meilleures ventes…) évaluées sur les données du restaurant qui affiche le thème.
begin;

-- 1. RÉGLAGES : nouvelles commandes (valeurs initiales = exposition fermée) ------------------------------
alter table public.tr_theme_reglages
  add column if not exists nom_rubrique text not null default 'Thèmes et personnalisation',
  add column if not exists consultations_autorisees boolean not null default true,
  add column if not exists previsualisations_autorisees boolean not null default true,
  add column if not exists promotions_autorisees boolean not null default true,
  add column if not exists vitrine jsonb not null default '{}'::jsonb,
  add column if not exists ia_active boolean not null default true,
  add column if not exists ia_quota_jour int not null default 60;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'tr_theme_reglages_nom_rubrique_check') then
    alter table public.tr_theme_reglages add constraint tr_theme_reglages_nom_rubrique_check check (length(btrim(nom_rubrique)) between 2 and 40);
  end if;
  if not exists (select 1 from pg_constraint where conname = 'tr_theme_reglages_ia_quota_check') then
    alter table public.tr_theme_reglages add constraint tr_theme_reglages_ia_quota_check check (ia_quota_jour between 0 and 500);
  end if;
end $$;

-- 2. THÈMES : cycle de vie étendu + présentation commerciale --------------------------------------------
alter table public.tr_themes add column if not exists presentation jsonb not null default '{}'::jsonb;
alter table public.tr_themes add column if not exists auteur text not null default '' check (length(auteur) <= 80);
alter table public.tr_themes add column if not exists version_libelle text not null default '' check (length(version_libelle) <= 30);
alter table public.tr_themes add column if not exists informations text not null default '' check (length(informations) <= 4000);
alter table public.tr_theme_reglages add column if not exists nom_module text not null default 'Laboratoire de thèmes';
alter table public.tr_themes drop constraint if exists tr_themes_statut_check;
alter table public.tr_themes add constraint tr_themes_statut_check
  check (statut in ('brouillon','creation','test','attente','valide','publie','archive','suspendu'));
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'tr_themes_presentation_objet') then
    alter table public.tr_themes add constraint tr_themes_presentation_objet check (jsonb_typeof(presentation) = 'object' and length(presentation::text) <= 40000);
  end if;
end $$;

-- 3. BIBLIOTHÈQUE CENTRALE -----------------------------------------------------------------------------
create table if not exists public.tr_theme_ressources (
  id uuid primary key default gen_random_uuid(),
  bibliotheque text not null check (bibliotheque in ('section','modele','composant','animation','style','palette','typographie','media','icone')),
  masque_studio boolean not null default false,
  nom text not null check (length(btrim(nom)) between 1 and 80),
  categorie text not null default '' check (length(categorie) <= 40),
  description text not null default '' check (length(description) <= 1000),
  contenu jsonb not null default '{}'::jsonb check (length(contenu::text) <= 1500000),
  apercu text check (apercu is null or apercu ~ '^(/assets/|https://)'),
  etiquettes text[] not null default '{}'::text[],
  favori boolean not null default false,
  archive boolean not null default false,
  origine text not null default 'admin' check (origine in ('systeme','admin','ia','import')),
  version int not null default 1,
  chemin_stockage text,
  mime text,
  taille int,
  cree_par uuid,
  maj_par uuid,
  cree_le timestamptz not null default now(),
  maj_le timestamptz not null default now()
);
alter table public.tr_theme_ressources add column if not exists masque_studio boolean not null default false;
create index if not exists tr_theme_ressources_biblio on public.tr_theme_ressources (bibliotheque, archive, categorie);
create table if not exists public.tr_theme_ressources_versions (
  id bigint generated always as identity primary key,
  ressource_id uuid not null references public.tr_theme_ressources(id) on delete cascade,
  version int not null,
  nom text not null,
  contenu jsonb not null,
  auteur uuid,
  cree_le timestamptz not null default now()
);
create index if not exists tr_theme_ress_versions_r on public.tr_theme_ressources_versions (ressource_id, version desc);

-- 4. JOURNAL DE L'ASSISTANCE IA (quota et traçabilité) -----------------------------------------------------
create table if not exists public.tr_theme_ia_journal (
  id bigint generated always as identity primary key,
  admin_id uuid,
  type text not null,
  demande text not null,
  resultat text not null default 'autorise',
  cree_le timestamptz not null default now()
);
create index if not exists tr_theme_ia_journal_jour on public.tr_theme_ia_journal (admin_id, cree_le desc);

do $$
declare t text;
begin
  foreach t in array array['tr_theme_ressources','tr_theme_ressources_versions','tr_theme_ia_journal'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on table public.%I from anon, authenticated', t);
  end loop;
end $$;

-- 5. STOCKAGE DES MÉDIAS DE THÈMES (séparé des images des restaurants) --------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('theme-medias', 'theme-medias', true, 8388608,
        array['image/jpeg','image/png','image/webp','image/gif','video/mp4','video/webm'])
on conflict (id) do nothing;
drop policy if exists "theme medias admin insert" on storage.objects;
create policy "theme medias admin insert" on storage.objects for insert to authenticated
  with check (bucket_id = 'theme-medias' and public.tr_est_admin_plateforme());
drop policy if exists "theme medias admin update" on storage.objects;
create policy "theme medias admin update" on storage.objects for update to authenticated
  using (bucket_id = 'theme-medias' and public.tr_est_admin_plateforme())
  with check (bucket_id = 'theme-medias' and public.tr_est_admin_plateforme());
drop policy if exists "theme medias admin delete" on storage.objects;
create policy "theme medias admin delete" on storage.objects for delete to authenticated
  using (bucket_id = 'theme-medias' and public.tr_est_admin_plateforme());
drop policy if exists "theme medias admin select" on storage.objects;
create policy "theme medias admin select" on storage.objects for select to authenticated
  using (bucket_id = 'theme-medias' and public.tr_est_admin_plateforme());

-- 6. VALIDATION DES DÉFINITIONS (v1 et v2) ----------------------------------------------------------------
create or replace function public.tr__theme_types_noeuds()
returns text[] language sql immutable set search_path = public as $$
  select array[
    'section','conteneur','colonnes',
    'titre','texte','image','bouton','icone','separateur','espace','video','liste','carte','badge','code','barre_annonce','galerie','accordeon','onglets','diaporama','forme',
    'logo','nom_restaurant','navigation','entete','pied_de_page','reseaux_sociaux','contact','horaires','localisation','livraison',
    'grille_produits','liste_produits','produit_vedette','categories','bouton_panier','resume_panier','bouton_commander',
    'natif_entete','natif_hero','natif_categories','natif_menu','natif_galerie','natif_meilleures_ventes','natif_avis','natif_infos'
  ]::text[];
$$;

-- Renvoie le nombre d'éléments du sous-arbre (contrôle de taille global par l'appelant).
create or replace function public.tr__theme_valider_noeud(n jsonb, profondeur int)
returns int language plpgsql immutable set search_path = public as $$
declare c jsonb; code text; total int := 1;
begin
  if jsonb_typeof(n) <> 'object' then raise exception 'Élément invalide (objet attendu).' using errcode = '22023'; end if;
  if profondeur > 10 then raise exception 'Imbrication trop profonde (10 niveaux maximum).' using errcode = '22023'; end if;
  if coalesce(n->>'id', '') !~ '^[A-Za-z0-9_-]{1,40}$' then raise exception 'Identifiant d''élément invalide : %', left(coalesce(n->>'id', '?'), 40) using errcode = '22023'; end if;
  if not ((n->>'type') = any(public.tr__theme_types_noeuds())) then raise exception 'Type d''élément inconnu : %', left(coalesce(n->>'type', '?'), 40) using errcode = '22023'; end if;
  if n->>'type' = 'code' then
    code := coalesce(n->'props'->>'html', '');
    -- Rendu « isole » : le code ne s'exécute que dans un cadre sandbox sans même origine ; seuls <base> et
    -- les redirections <meta http-equiv> sont refusés. Rendu intégré : HTML strict, sans script ni événement.
    if coalesce(n->'props'->>'rendu', '') = 'isole' then
      if code ~* '(<\s*base\y|<\s*meta[^>]*http-equiv)' then
        raise exception 'Bloc de code « % » : <base> et <meta http-equiv> sont interdits.', left(coalesce(n->'props'->>'nom', n->>'id'), 40) using errcode = '22023';
      end if;
    elsif code ~* '(<\s*(script|iframe|object|embed|base|meta|link|frame|frameset|applet)\y|\son[a-z]+\s*=|javascript:|vbscript:|data:text/html)' then
      raise exception 'Bloc de code « % » : le HTML ne peut contenir ni balise script/iframe/object/embed/base/meta/link, ni attribut on…=, ni javascript:. Placez le JavaScript dans l''onglet JS (exécuté dans un cadre isolé).', left(coalesce(n->'props'->>'nom', n->>'id'), 40) using errcode = '22023';
    end if;
    if length(code) > 400000 or length(coalesce(n->'props'->>'css', '')) > 300000 or length(coalesce(n->'props'->>'js', '')) > 300000 then
      raise exception 'Bloc de code trop volumineux (HTML 400 Ko, CSS 300 Ko, JS 300 Ko).' using errcode = '22023';
    end if;
    if coalesce(n->'props'->>'rendu', '') <> 'isole' then perform public.tr__theme_valider_css(coalesce(n->'props'->>'css', '')); end if;
  end if;
  if n ? 'css' then perform public.tr__theme_valider_css(coalesce(n->>'css', '')); end if;
  if jsonb_typeof(n->'children') = 'array' then
    if jsonb_array_length(n->'children') > 400 then raise exception 'Trop d''éléments dans un même conteneur (400 maximum).' using errcode = '22023'; end if;
    for c in select * from jsonb_array_elements(n->'children') loop
      total := total + public.tr__theme_valider_noeud(c, profondeur + 1);
      if total > 3000 then raise exception 'Trop d''éléments dans la page (3000 maximum).' using errcode = '22023'; end if;
    end loop;
  end if;
  return total;
end $$;

create or replace function public.tr__theme_valider_css(css text)
returns void language plpgsql immutable set search_path = public as $$
begin
  if coalesce(css, '') = '' then return; end if;
  if css ~* '(<|@import|@charset|@namespace|expression\s*\(|javascript:|vbscript:|behavior\s*:|-moz-binding|</style|\\[0-9a-f]{2,6})' then
    raise exception 'CSS refusé : construction interdite (balise, @import, expression, javascript:, behavior, échappement).' using errcode = '22023';
  end if;
  if css ~* 'url\s*\(\s*[''"]?\s*(?!https://|data:image/(png|jpe?g|webp|gif);)' then
    raise exception 'CSS refusé : url() n''accepte que https:// ou une image data:image/(png|jpeg|webp|gif).' using errcode = '22023';
  end if;
  if css ~* '(position\s*:\s*fixed)' then
    raise exception 'CSS refusé : position: fixed est interdit (risque de recouvrir la commande ou le paiement).' using errcode = '22023';
  end if;
end $$;

create or replace function public.tr__theme_valider(p_def jsonb, p_css text)
returns void language plpgsql immutable set search_path = public as $$
declare
  k text; v text; s jsonb; pg jsonb; ids text[] := '{}'; total int := 0;
  sections_ok text[] := array['hero','galerie','categories','menu','meilleures_ventes','infos','avis'];
  couleurs text[] := array['primary','primaryHover','secondary','dark','lightBg','cardBg','textMain','textMuted','border','headerBg','headerText','footerBg','footerText'];
begin
  if p_def is null or jsonb_typeof(p_def) <> 'object' then
    raise exception 'Définition invalide : un objet JSON est attendu.' using errcode = '22023';
  end if;
  if length(p_def::text) > 2500000 then raise exception 'Définition trop volumineuse (2,5 Mo maximum).' using errcode = '22023'; end if;
  if length(coalesce(p_css, '')) > 60000 then raise exception 'CSS global trop volumineux (60 Ko maximum).' using errcode = '22023'; end if;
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
  -- Schéma 2 : pages multiples (20 au plus, chemins uniques) puis arbre de chaque page.
  if p_def ? 'pages' then
    if jsonb_typeof(p_def->'pages') <> 'array' or jsonb_array_length(p_def->'pages') > 20 then raise exception 'pages doit être une liste de 20 pages au plus.' using errcode = '22023'; end if;
    ids := '{}';
    for pg in select * from jsonb_array_elements(p_def->'pages') loop
      if jsonb_typeof(pg) <> 'object' or jsonb_typeof(pg->'sections') <> 'array' then raise exception 'Page invalide (sections attendues).' using errcode = '22023'; end if;
      if coalesce(pg->>'chemin', '') !~ '^[a-z0-9-]{0,40}$' then raise exception 'Adresse de page invalide : % (lettres minuscules, chiffres, tirets).', left(pg->>'chemin', 40) using errcode = '22023'; end if;
      if length(coalesce(pg->>'nom', '')) > 60 then raise exception 'Nom de page trop long (60 caractères).' using errcode = '22023'; end if;
      if coalesce(pg->>'chemin', '') = any(ids) then raise exception 'Deux pages ont la même adresse : « % ».', coalesce(pg->>'chemin', '') using errcode = '22023'; end if;
      ids := ids || coalesce(pg->>'chemin', '');
      for s in select * from jsonb_array_elements(pg->'sections') loop
        total := total + public.tr__theme_valider_noeud(s, 1);
        if total > 6000 then raise exception 'Trop d''éléments dans le thème (6000 maximum).' using errcode = '22023'; end if;
      end loop;
    end loop;
  end if;
  if p_def ? 'page' then
    if jsonb_typeof(p_def->'page') <> 'object' or jsonb_typeof(p_def->'page'->'sections') <> 'array' then
      raise exception 'page.sections doit être une liste.' using errcode = '22023';
    end if;
    for s in select * from jsonb_array_elements(p_def->'page'->'sections') loop
      total := total + public.tr__theme_valider_noeud(s, 1);
      if total > 3000 then raise exception 'Trop d''éléments dans la page (3000 maximum).' using errcode = '22023'; end if;
    end loop;
  end if;
  if p_def ? 'animations' then
    if jsonb_typeof(p_def->'animations') = 'object' and p_def->'animations' ? 'css' then
      perform public.tr__theme_valider_css(p_def->'animations'->>'css');
    end if;
  end if;
  perform public.tr__theme_valider_css(coalesce(p_css, ''));
end $$;

-- 7. PROMOTIONS : prix effectif soumis au réglage « promotions autorisées » ------------------------------
create or replace function public.tr__theme_prix_effectif(c public.tr_theme_commerce)
returns int language sql stable set search_path = public as $$
  select case when c.promo_prix_fcfa is not null
                   and coalesce((select promotions_autorisees from public.tr_theme_reglages where id = 1), true)
                   and (c.promo_debut is null or c.promo_debut <= now())
                   and (c.promo_fin is null or c.promo_fin > now())
              then c.promo_prix_fcfa else c.prix_fcfa end;
$$;
create or replace function public.tr__theme_en_promo(c public.tr_theme_commerce)
returns boolean language sql stable set search_path = public as $$
  select c.promo_prix_fcfa is not null and c.promo_prix_fcfa < c.prix_fcfa
     and coalesce((select promotions_autorisees from public.tr_theme_reglages where id = 1), true)
     and (c.promo_debut is null or c.promo_debut <= now()) and (c.promo_fin is null or c.promo_fin > now());
$$;

-- 8. FICHE + FILTRES (nouveaux états, présentation, popularité réelle) ----------------------------------
create or replace function public.tr__theme_fiche(p_theme uuid)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'id', t.id, 'slug', t.slug, 'nom', t.nom, 'description', t.description, 'statut', t.statut,
    'categorie_id', t.categorie_id, 'categorie', cat.nom,
    'image_couverture', t.image_couverture, 'images', t.images, 'caracteristiques', t.caracteristiques,
    'presentation', t.presentation, 'auteur', t.auteur, 'version_libelle', t.version_libelle, 'informations', t.informations,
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
    'popularite', (select count(*) from public.tr_theme_affectations a where a.theme_id = t.id) * 3
                + (select count(*) from public.tr_theme_evenements e where e.theme_id = t.id and e.type = 'selection') * 2
                + (select count(*) from public.tr_theme_evenements e where e.theme_id = t.id and e.type = 'consultation' and e.origine = 'gestionnaire'),
    'achats', (select count(*) from public.tr_theme_achats x where x.theme_id = t.id and x.statut = 'confirme'),
    'revenus_fcfa', (select coalesce(sum(x.prix_fcfa), 0) from public.tr_theme_achats x where x.theme_id = t.id and x.statut = 'confirme'),
    'schema', (select coalesce((v.definition->>'schema')::int, 1) from public.tr_theme_versions v where v.theme_id = t.id
                 order by (v.etat = 'brouillon') desc, v.numero desc limit 1),
    'definition_apercu', (select v.definition - 'page' - 'pages' from public.tr_theme_versions v where v.theme_id = t.id
                            order by (v.id = t.version_publiee_id) desc, (v.id = t.version_test_id) desc, v.numero desc limit 1))
  from public.tr_themes t left join public.tr_theme_categories cat on cat.id = t.categorie_id
  where t.id = p_theme;
$$;
revoke all on function public.tr__theme_fiche(uuid) from public, anon, authenticated;

create or replace function public.tr__theme_dans_filtre(t public.tr_themes, c public.tr_theme_commerce, p_filtre text)
returns boolean language sql stable security definer set search_path = public as $$
  select case coalesce(p_filtre, 'tous')
    when 'tous' then true
    when 'brouillons' then t.statut = 'brouillon'
    when 'commences' then t.statut in ('brouillon','creation')
    when 'creation' then t.statut = 'creation'
    when 'test' then t.statut = 'test'
    when 'attente' then t.statut = 'attente'
    when 'valides' then t.statut = 'valide'
    when 'publies' then t.statut = 'publie'
    when 'disponibles' then t.statut = 'publie' and coalesce(c.disponible_catalogue, false)
    when 'publics' then t.statut = 'publie' and coalesce(c.disponible_catalogue, false) and coalesce(c.visible_boutique, false) and not coalesce(c.masque_nouveaux, false)
    when 'masques' then t.statut = 'publie' and not (coalesce(c.disponible_catalogue, false) and coalesce(c.visible_boutique, false) and not coalesce(c.masque_nouveaux, false))
    when 'vente' then t.statut = 'publie' and coalesce(c.disponible_catalogue, false) and c.type_acces = 'payant' and c.achat_autorise and not c.commercialisation_arretee
    when 'gratuits' then c.type_acces = 'gratuit'
    when 'payants' then c.type_acces = 'payant'
    when 'promotions' then coalesce(public.tr__theme_en_promo(c), false)
    when 'premium' then c.type_acces = 'abonnement' or 'pro' = any(coalesce(c.formules_incluses, '{}')) or c.formules_autorisees = array['pro']::text[]
    when 'archives' then t.statut in ('archive','suspendu')
    when 'suspendus' then t.statut = 'suspendu'
    when 'utilises' then exists (select 1 from public.tr_theme_affectations a where a.theme_id = t.id)
    when 'non_utilises' then not exists (select 1 from public.tr_theme_affectations a where a.theme_id = t.id)
    when 'populaires' then (select count(*) from public.tr_theme_affectations a where a.theme_id = t.id)
                         + (select count(*) from public.tr_theme_evenements e where e.theme_id = t.id and e.type = 'selection') > 0
    else false end;
$$;
revoke all on function public.tr__theme_dans_filtre(public.tr_themes, public.tr_theme_commerce, text) from public, anon, authenticated;

-- 9. VUE D'ENSEMBLE (compteurs réels + activité + état + alertes) -----------------------------------------
create or replace function public.tr_admin_theme_tableau()
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare res jsonb; f text; rg public.tr_theme_reglages;
  filtres text[] := array['tous','brouillons','commences','creation','test','attente','valides','publies','disponibles','publics','masques','vente','gratuits','payants','promotions','premium','archives','suspendus','utilises','non_utilises','populaires'];
  compteurs jsonb := '{}'::jsonb;
begin
  perform public.tr_exiger_admin_plateforme();
  select * into rg from public.tr_theme_reglages where id = 1;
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
    'ressources', (select coalesce(jsonb_object_agg(b, n), '{}'::jsonb) from (select bibliotheque b, count(*) n from public.tr_theme_ressources where not archive group by 1) x),
    'dernieres_creations', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'nom', nom, 'statut', statut, 'date', cree_le) order by cree_le desc) from (select * from public.tr_themes order by cree_le desc limit 5) x), '[]'::jsonb),
    'dernieres_modifications', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'nom', nom, 'statut', statut, 'date', maj_le) order by maj_le desc) from (select * from public.tr_themes order by maj_le desc limit 5) x), '[]'::jsonb),
    'dernieres_publications', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'nom', nom, 'statut', statut, 'date', publie_le) order by publie_le desc) from (select * from public.tr_themes where publie_le is not null order by publie_le desc limit 5) x), '[]'::jsonb),
    'activite', coalesce((select jsonb_agg(jsonb_build_object('date', j.cree_le, 'admin', j.admin_email, 'element', j.element) order by j.cree_le desc)
                 from (select * from public.tr_journal_plateforme where categorie = 'theme' order by cree_le desc limit 12) j), '[]'::jsonb),
    'alertes', coalesce((select jsonb_agg(a) from (
        select jsonb_build_object('niveau', 'danger', 'texte', 'Thème suspendu : ' || nom || coalesce(' (' || suspendu_motif || ')', ''), 'theme', id) a from public.tr_themes where statut = 'suspendu'
        union all select jsonb_build_object('niveau', 'attention', 'texte', count(*) || ' achat(s) de thème en attente de confirmation', 'cible', 'achats') from public.tr_theme_achats where statut = 'en_attente' having count(*) > 0
        union all select jsonb_build_object('niveau', 'info', 'texte', 'Thème validé en attente de publication : ' || nom, 'theme', id) from public.tr_themes where statut = 'valide'
        union all select jsonb_build_object('niveau', 'attention', 'texte', 'Thème publié sans présentation commerciale personnalisée : ' || t.nom, 'theme', t.id)
          from public.tr_themes t where t.statut = 'publie' and (t.presentation = '{}'::jsonb)
        union all select jsonb_build_object('niveau', 'danger', 'texte', 'Le Laboratoire est désactivé (interrupteur d''urgence).', 'cible', 'parametres') where not rg.laboratoire_actif
      ) z), '[]'::jsonb),
    'par_theme', coalesce((select jsonb_agg(jsonb_build_object('id', t.id, 'nom', t.nom, 'statut', t.statut,
                     'restaurants', (select count(*) from public.tr_theme_affectations a where a.theme_id = t.id),
                     'selections', (select count(*) from public.tr_theme_evenements e where e.theme_id = t.id and e.type = 'selection'),
                     'previsualisations', (select count(*) from public.tr_theme_evenements e where e.theme_id = t.id and e.type = 'previsualisation'),
                     'consultations', (select count(*) from public.tr_theme_evenements e where e.theme_id = t.id and e.type = 'consultation'),
                     'achats', (select count(*) from public.tr_theme_achats x where x.theme_id = t.id and x.statut = 'confirme'))
                     order by t.nom) from public.tr_themes t), '[]'::jsonb),
    'reglages', to_jsonb(rg))
  into res;
  return res;
end $$;

-- 10. ENREGISTREMENT DU BROUILLON (sauvegarde automatique / manuelle) -------------------------------------
drop function if exists public.tr_admin_theme_enregistrer_brouillon(uuid, jsonb, text, text);
create or replace function public.tr_admin_theme_enregistrer_brouillon(p_theme uuid, p_definition jsonb, p_css text,
  p_empreinte_attendue text default null, p_auto boolean default false)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v public.tr_theme_versions; t public.tr_themes; n int; derniere timestamptz;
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
    if v.empreinte = public.tr__theme_empreinte(p_definition, p_css) then
      return jsonb_build_object('version_id', v.id, 'numero', v.numero, 'empreinte', v.empreinte, 'inchange', true);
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
  update public.tr_themes set maj_le = now(),
         statut = case when statut in ('brouillon','test','attente','valide') then 'creation' else statut end
   where id = p_theme;
  -- Révision : à chaque sauvegarde manuelle ; pour la sauvegarde automatique, au plus une toutes les 5 minutes.
  select max(cree_le) into derniere from public.tr_theme_revisions where theme_id = p_theme and action = 'sauvegarde_auto';
  if not p_auto or derniere is null or derniere < now() - interval '5 minutes' then
    perform public.tr__theme_reviser(p_theme, v.id, case when p_auto then 'sauvegarde_auto' else 'enregistrement' end);
  end if;
  if not p_auto then
    perform public.tr_journaliser('theme', 'brouillon:' || t.slug, null, jsonb_build_object('version', v.numero, 'empreinte', v.empreinte));
  end if;
  return jsonb_build_object('version_id', v.id, 'numero', v.numero, 'empreinte', v.empreinte, 'auto', p_auto);
end $$;

-- 11. CYCLE DE VIE : actions distinctes ------------------------------------------------------------------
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
  when 'envoyer_test' then   -- fige le brouillon en version de test
    select * into v from public.tr_theme_versions where theme_id = p_theme and etat = 'brouillon';
    if not found then raise exception 'Aucun brouillon à envoyer en test.' using errcode = 'P0001'; end if;
    update public.tr_theme_versions set etat = 'remplacee' where theme_id = p_theme and etat = 'test';
    update public.tr_theme_versions set etat = 'test', figee_le = now() where id = v.id;
    update public.tr_themes set statut = case when statut in ('publie','archive') then statut else 'test' end, version_test_id = v.id, maj_le = now() where id = p_theme;
    perform public.tr__theme_reviser(p_theme, v.id, 'envoi_test');
  when 'demander_validation' then
    if t.version_test_id is null then raise exception 'Envoyez d''abord une version en test.' using errcode = 'P0001'; end if;
    update public.tr_themes set statut = case when statut = 'publie' then 'publie' else 'attente' end, maj_le = now() where id = p_theme;
  when 'valider' then        -- validation de la version de test (rien n'est publié)
    if t.version_test_id is null then raise exception 'Aucune version de test à valider.' using errcode = 'P0001'; end if;
    update public.tr_themes set statut = case when statut = 'publie' then 'publie' else 'valide' end, maj_le = now() where id = p_theme;
  when 'publier' then        -- publication interne : la version de test validée devient la version officielle
    if not rg.publication_active then raise exception 'La publication des thèmes est désactivée dans les Paramètres avancés.' using errcode = '42501'; end if;
    if t.version_test_id is null then raise exception 'Aucune version de test à publier.' using errcode = 'P0001'; end if;
    if t.statut not in ('valide','publie') then raise exception 'Validez d''abord la version de test.' using errcode = 'P0001'; end if;
    update public.tr_theme_versions set etat = 'remplacee' where theme_id = p_theme and etat = 'publiee';
    update public.tr_theme_versions set etat = 'publiee', figee_le = coalesce(figee_le, now()) where id = t.version_test_id;
    update public.tr_themes set statut = 'publie', version_publiee_id = t.version_test_id, version_test_id = null,
           publie_le = now(), maj_le = now(), suspendu_motif = null where id = p_theme;
  when 'renvoyer_brouillon' then
    if t.statut not in ('test','attente','valide') then raise exception 'Seul un thème en test, en validation ou validé peut revenir en création.' using errcode = 'P0001'; end if;
    update public.tr_themes set statut = 'creation', maj_le = now() where id = p_theme;
  when 'rendre_disponible' then  -- mise à disposition dans le gestionnaire (exposition toujours soumise au verrou)
    if not rg.publication_active then raise exception 'La publication des thèmes est désactivée dans les Paramètres avancés.' using errcode = '42501'; end if;
    if t.statut <> 'publie' or t.version_publiee_id is null then
      raise exception 'Seul un thème publié (version officielle) peut être mis à disposition.' using errcode = 'P0001';
    end if;
    update public.tr_theme_commerce set disponible_catalogue = true, maj_le = now() where theme_id = p_theme;
  when 'retirer_catalogue' then
    update public.tr_theme_commerce set disponible_catalogue = false, maj_le = now() where theme_id = p_theme;
  when 'archiver' then
    update public.tr_theme_commerce set disponible_catalogue = false, maj_le = now() where theme_id = p_theme;
    update public.tr_themes set statut = 'archive', maj_le = now() where id = p_theme;
  when 'desarchiver' then
    if t.statut <> 'archive' then raise exception 'Ce thème n''est pas archivé.' using errcode = 'P0001'; end if;
    update public.tr_themes set statut = case when version_publiee_id is not null then 'publie' else 'creation' end, maj_le = now() where id = p_theme;
  when 'suspendre' then
    if coalesce(btrim(p_motif), '') = '' then raise exception 'Indiquez le motif de la suspension.' using errcode = '22023'; end if;
    update public.tr_themes set statut = 'suspendu', suspendu_motif = left(btrim(p_motif), 500), maj_le = now() where id = p_theme;
  when 'reactiver' then
    if t.statut <> 'suspendu' then raise exception 'Ce thème n''est pas suspendu.' using errcode = 'P0001'; end if;
    update public.tr_themes set statut = case when version_publiee_id is not null then 'publie' else 'creation' end,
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

-- 12. PRÉSENTATION COMMERCIALE (aperçu de la fiche boutique, distincte du site) ---------------------------
create or replace function public.tr_admin_theme_presentation(p_theme uuid, p_presentation jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare avant jsonb; k text;
  dispositions text[] := array['fond_texte_haut','fond_texte_bas','image_gauche','image_droite','grande_image_titre','captures','maquette_telephone','maquette_ordinateur'];
begin
  perform public.tr__theme_exiger_admin_ecriture();
  if p_presentation is null or jsonb_typeof(p_presentation) <> 'object' then raise exception 'Présentation invalide.' using errcode = '22023'; end if;
  if length(p_presentation::text) > 40000 then raise exception 'Présentation trop volumineuse.' using errcode = '22023'; end if;
  foreach k in array array['ordinateur','telephone'] loop
    if p_presentation ? k and coalesce(p_presentation->k->>'disposition', '') <> '' and not ((p_presentation->k->>'disposition') = any(dispositions)) then
      raise exception 'Disposition inconnue : %', p_presentation->k->>'disposition' using errcode = '22023';
    end if;
  end loop;
  if p_presentation::text ~* '(javascript:|vbscript:|<\s*script|\son[a-z]+\s*=)' then raise exception 'Contenu interdit dans la présentation.' using errcode = '22023'; end if;
  select presentation into avant from public.tr_themes where id = p_theme for update;
  if not found then raise exception 'Thème introuvable.' using errcode = 'P0002'; end if;
  update public.tr_themes set presentation = p_presentation, maj_le = now() where id = p_theme;
  perform public.tr_journaliser('theme', 'presentation:' || p_theme, avant, p_presentation);
  return public.tr__theme_fiche(p_theme);
end $$;

-- 13. BIBLIOTHÈQUE CENTRALE : lecture, enregistrement, actions -------------------------------------------
create or replace function public.tr_admin_theme_ressources(p_bibliotheque text default null, p_recherche text default null,
  p_categorie text default null, p_favoris boolean default false, p_archives boolean default false, p_page int default 1, p_taille int default 48,
  p_studio boolean default false, p_ids uuid[] default null)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare q text := nullif(btrim(coalesce(p_recherche, '')), ''); v_taille int := least(greatest(coalesce(p_taille, 48), 1), 200);
  v_page int := greatest(coalesce(p_page, 1), 1); v_total int; v_lignes jsonb;
begin
  perform public.tr_exiger_admin_plateforme();
  select count(*), coalesce(jsonb_agg(x order by x.favori desc, x.maj_le desc) filter (where x.rang > (v_page - 1) * v_taille and x.rang <= v_page * v_taille), '[]'::jsonb)
    into v_total, v_lignes
  from (select r.id, r.bibliotheque, r.nom, r.categorie, r.description, r.apercu, r.etiquettes, r.favori, r.archive, r.origine, r.version,
               r.mime, r.taille, r.chemin_stockage, r.cree_le, r.maj_le, r.contenu, r.masque_studio,
               row_number() over (order by r.favori desc, r.maj_le desc) as rang
          from public.tr_theme_ressources r
         where (p_bibliotheque is null or r.bibliotheque = p_bibliotheque)
           and (r.archive = coalesce(p_archives, false))
           and (not coalesce(p_studio, false) or not r.masque_studio)
           and (p_ids is null or r.id = any(p_ids))
           and (not coalesce(p_favoris, false) or r.favori)
           and (p_categorie is null or p_categorie = '' or r.categorie = p_categorie)
           and (q is null or r.nom ilike '%' || q || '%' or r.description ilike '%' || q || '%' or q = any(r.etiquettes))) x;
  return jsonb_build_object('total', v_total, 'page', v_page, 'lignes', v_lignes,
    'categories', coalesce((select jsonb_agg(distinct categorie) from public.tr_theme_ressources where (p_bibliotheque is null or bibliotheque = p_bibliotheque) and categorie <> ''), '[]'::jsonb));
end $$;

create or replace function public.tr_admin_theme_ressources_compteurs()
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  perform public.tr_exiger_admin_plateforme();
  return jsonb_build_object(
    'ressources', coalesce((select jsonb_object_agg(b, jsonb_build_object('total', n, 'favoris', f, 'archives', a)) from (
        select bibliotheque b, count(*) filter (where not archive) n, count(*) filter (where favori and not archive) f, count(*) filter (where archive) a
          from public.tr_theme_ressources group by 1) x), '{}'::jsonb),
    'themes', (select count(*) from public.tr_themes),
    'polices', cardinality(public.tr__theme_polices()));
end $$;

create or replace function public.tr_admin_theme_ressource_enregistrer(p_id uuid, p_valeurs jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare r public.tr_theme_ressources; v jsonb := coalesce(p_valeurs, '{}'::jsonb); et text[];
begin
  perform public.tr__theme_exiger_admin_ecriture();
  if v ? 'contenu' and jsonb_typeof(v->'contenu') <> 'object' then raise exception 'Contenu invalide (objet attendu).' using errcode = '22023'; end if;
  if v ? 'contenu' then
    if v->'contenu' ? 'noeud' then perform public.tr__theme_valider_noeud(v->'contenu'->'noeud', 1); end if;
    if v->'contenu' ? 'sections' and jsonb_typeof(v->'contenu'->'sections') = 'array' then
      perform public.tr__theme_valider(jsonb_build_object('page', jsonb_build_object('sections', v->'contenu'->'sections')), '');
    end if;
    if v->'contenu' ? 'css' then perform public.tr__theme_valider_css(v->'contenu'->>'css'); end if;
    if v->'contenu' ? 'tokens' then perform public.tr__theme_valider(jsonb_build_object('tokens', v->'contenu'->'tokens'), ''); end if;
  end if;
  if v ? 'etiquettes' then select coalesce(array_agg(left(btrim(x), 30)), '{}') into et from jsonb_array_elements_text(v->'etiquettes') x where btrim(x) <> ''; end if;
  if p_id is null then
    insert into public.tr_theme_ressources (bibliotheque, nom, categorie, description, contenu, apercu, etiquettes, origine, chemin_stockage, mime, taille, cree_par, maj_par)
    values (v->>'bibliotheque', btrim(coalesce(v->>'nom', '')), coalesce(v->>'categorie', ''), coalesce(v->>'description', ''),
            coalesce(v->'contenu', '{}'::jsonb), nullif(v->>'apercu', ''), coalesce(et, '{}'), coalesce(nullif(v->>'origine', ''), 'admin'),
            nullif(v->>'chemin_stockage', ''), nullif(v->>'mime', ''), nullif(v->>'taille', '')::int, auth.uid(), auth.uid())
    returning * into r;
    perform public.tr_journaliser('theme', 'ressource_creation:' || r.bibliotheque || ':' || r.nom, null, jsonb_build_object('id', r.id));
  else
    select * into r from public.tr_theme_ressources where id = p_id for update;
    if not found then raise exception 'Ressource introuvable.' using errcode = 'P0002'; end if;
    if r.origine = 'systeme' and v ? 'contenu' then
      raise exception 'Les ressources fournies par TerangaResto ne se modifient pas : dupliquez-la pour créer votre version.' using errcode = '42501';
    end if;
    insert into public.tr_theme_ressources_versions (ressource_id, version, nom, contenu, auteur) values (r.id, r.version, r.nom, r.contenu, auth.uid());
    update public.tr_theme_ressources set
      nom = coalesce(nullif(btrim(v->>'nom'), ''), nom), categorie = coalesce(v->>'categorie', categorie),
      description = coalesce(v->>'description', description), contenu = coalesce(v->'contenu', contenu),
      apercu = case when v ? 'apercu' then nullif(v->>'apercu', '') else apercu end, etiquettes = coalesce(et, etiquettes),
      version = version + case when v ? 'contenu' then 1 else 0 end, maj_par = auth.uid(), maj_le = now()
    where id = p_id returning * into r;
    perform public.tr_journaliser('theme', 'ressource_modification:' || r.bibliotheque || ':' || r.nom, null, jsonb_build_object('id', r.id, 'version', r.version));
  end if;
  return to_jsonb(r);
end $$;

-- Une ressource est « utilisée » si une version non remplacée d'un thème la référence (id ou adresse du média).
create or replace function public.tr__theme_ressource_utilisations(p_id uuid)
returns int language sql stable security definer set search_path = public as $$
  select count(distinct v.theme_id)::int from public.tr_theme_versions v, public.tr_theme_ressources r
   where r.id = p_id and v.etat <> 'remplacee'
     and (v.definition::text like '%' || r.id::text || '%'
          or (r.contenu->>'url' is not null and v.definition::text like '%' || (r.contenu->>'url') || '%'));
$$;
revoke all on function public.tr__theme_ressource_utilisations(uuid) from public, anon, authenticated;

create or replace function public.tr_admin_theme_ressource_action(p_id uuid, p_action text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare r public.tr_theme_ressources; n int; nouv public.tr_theme_ressources;
begin
  perform public.tr__theme_exiger_admin_ecriture();
  select * into r from public.tr_theme_ressources where id = p_id for update;
  if not found then raise exception 'Ressource introuvable.' using errcode = 'P0002'; end if;
  case p_action
  when 'favori' then update public.tr_theme_ressources set favori = true where id = p_id;
  when 'defavori' then update public.tr_theme_ressources set favori = false where id = p_id;
  when 'archiver' then update public.tr_theme_ressources set archive = true, favori = false, maj_le = now() where id = p_id;
  when 'desarchiver' then update public.tr_theme_ressources set archive = false, maj_le = now() where id = p_id;
  when 'masquer' then update public.tr_theme_ressources set masque_studio = true where id = p_id;
  when 'afficher' then update public.tr_theme_ressources set masque_studio = false where id = p_id;
  when 'dupliquer' then
    insert into public.tr_theme_ressources (bibliotheque, nom, categorie, description, contenu, apercu, etiquettes, origine, cree_par, maj_par)
    values (r.bibliotheque, left(r.nom, 70) || ' (copie)', r.categorie, r.description, r.contenu, r.apercu, r.etiquettes, 'admin', auth.uid(), auth.uid())
    returning * into nouv;
    perform public.tr_journaliser('theme', 'ressource_duplication:' || r.nom, null, jsonb_build_object('source', r.id, 'copie', nouv.id));
    return to_jsonb(nouv);
  when 'supprimer' then
    if r.origine = 'systeme' then raise exception 'Les ressources fournies par TerangaResto ne se suppriment pas : archivez-la.' using errcode = '42501'; end if;
    if not r.archive then raise exception 'Archivez d''abord la ressource avant de la supprimer.' using errcode = 'P0001'; end if;
    n := public.tr__theme_ressource_utilisations(p_id);
    if n > 0 then raise exception 'Ressource encore utilisée par % thème(s) : suppression refusée.', n using errcode = 'P0001'; end if;
    delete from public.tr_theme_ressources where id = p_id;
    perform public.tr_journaliser('theme', 'ressource_suppression:' || r.bibliotheque || ':' || r.nom, to_jsonb(r) - 'contenu', null);
    return jsonb_build_object('ok', true, 'supprime', true, 'chemin_stockage', r.chemin_stockage);
  else raise exception 'Action inconnue.' using errcode = '22023';
  end case;
  perform public.tr_journaliser('theme', 'ressource_' || p_action || ':' || r.nom, null, jsonb_build_object('id', r.id));
  select * into r from public.tr_theme_ressources where id = p_id;
  return to_jsonb(r) || jsonb_build_object('utilisations', public.tr__theme_ressource_utilisations(p_id));
end $$;

create or replace function public.tr_admin_theme_ressource_versions(p_id uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  perform public.tr_exiger_admin_plateforme();
  return jsonb_build_object('utilisations', public.tr__theme_ressource_utilisations(p_id),
    'versions', coalesce((select jsonb_agg(jsonb_build_object('version', version, 'nom', nom, 'contenu', contenu, 'cree_le', cree_le) order by version desc)
                          from public.tr_theme_ressources_versions where ressource_id = p_id), '[]'::jsonb));
end $$;

-- 14. PRODUITS RÉELS (lecture administrateur, jamais copiés dans un thème) --------------------------------
create or replace function public.tr_admin_theme_produits(p_restaurant uuid, p_recherche text default null, p_categorie text default null)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare q text := nullif(btrim(coalesce(p_recherche, '')), '');
begin
  perform public.tr_exiger_admin_plateforme();
  return jsonb_build_object(
    'restaurant', (select jsonb_build_object('id', r.id, 'nom', r.name, 'slug', r.slug, 'publie', r.is_published) from public.restaurants r where r.id = p_restaurant),
    'categories', coalesce((select jsonb_agg(jsonb_build_object('cle', c.key, 'libelle', c.label, 'ordre', c.sort_order, 'accueil', c.visible_on_home,
                     'produits', (select count(*) from public.products p where p.restaurant_id = p_restaurant and p.cat = c.key)) order by c.sort_order, c.label)
                   from public.categories c where c.restaurant_id = p_restaurant), '[]'::jsonb),
    'produits', coalesce((select jsonb_agg(jsonb_build_object('id', p.id, 'nom', p.name, 'description', p."desc", 'prix', p.price, 'categorie', p.cat,
                     'photo', case when p.photo ~ '^https://' then p.photo else null end, 'actif', p.active, 'disponible', p.available,
                     'variantes', coalesce(p.variants, '[]'::jsonb), 'cree_le', p.created_at) order by p.created_at desc)
                   from (select * from public.products p where p.restaurant_id = p_restaurant
                           and (q is null or p.name ilike '%' || q || '%' or p."desc" ilike '%' || q || '%')
                           and (p_categorie is null or p_categorie = '' or p.cat = p_categorie)
                         order by p.created_at desc limit 200) p), '[]'::jsonb));
end $$;

create or replace function public.tr_admin_theme_restaurants_apercu(p_recherche text default null)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare q text := nullif(btrim(coalesce(p_recherche, '')), '');
begin
  perform public.tr_exiger_admin_plateforme();
  return coalesce((select jsonb_agg(x order by x->>'nom') from (
    select jsonb_build_object('id', r.id, 'nom', r.name, 'slug', r.slug, 'publie', r.is_published,
             'produits', (select count(*) from public.products p where p.restaurant_id = r.id),
             'categories', (select count(*) from public.categories c where c.restaurant_id = r.id)) x
      from public.restaurants r
     where r.slug is not null and (q is null or r.name ilike '%' || q || '%' or r.slug ilike '%' || q || '%')
     order by (select count(*) from public.products p where p.restaurant_id = r.id) desc limit 40) y), '[]'::jsonb);
end $$;

-- 15. RÉGLAGES (nouvelles commandes, exposition avec confirmation explicite) ------------------------------
create or replace function public.tr_admin_theme_reglages(p_valeurs jsonb default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare avant public.tr_theme_reglages; r public.tr_theme_reglages; d uuid; cles text[]; expo boolean; vit jsonb;
begin
  perform public.tr_exiger_admin_plateforme();
  select * into avant from public.tr_theme_reglages where id = 1 for update;
  if p_valeurs is not null and not avant.laboratoire_actif and not (p_valeurs ? 'laboratoire_actif') then
    raise exception 'Le Laboratoire de thèmes est désactivé : réactivez-le d''abord.' using errcode = '42501';
  end if;
  expo := avant.exposition_restaurants;
  if p_valeurs ? 'exposition_restaurants' then
    expo := (p_valeurs->>'exposition_restaurants')::boolean;
    if expo and not avant.exposition_restaurants and coalesce(p_valeurs->>'confirmation', '') <> 'OUVRIR AUX RESTAURANTS' then
      raise exception 'Ouverture aux restaurants : confirmation explicite requise (saisir « OUVRIR AUX RESTAURANTS »).' using errcode = '42501';
    end if;
  end if;
  if not expo and ((p_valeurs->>'module_actif')::boolean is true or nullif(p_valeurs->>'theme_defaut_id', '') is not null) then
    raise exception 'Exposition aux restaurants fermée : la rubrique des gestionnaires et le thème par défaut restent fermés tant que l''ouverture n''est pas autorisée.' using errcode = '42501';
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
    if p_valeurs ? 'vitrine' then
      vit := p_valeurs->'vitrine';
      if jsonb_typeof(vit) <> 'object' or length(vit::text) > 20000 or vit::text ~* '(javascript:|<\s*script|\son[a-z]+\s*=)' then
        raise exception 'Réglages d''affichage invalides.' using errcode = '22023';
      end if;
    end if;
    update public.tr_theme_reglages set
      laboratoire_actif = coalesce((p_valeurs->>'laboratoire_actif')::boolean, laboratoire_actif),
      exposition_restaurants = expo,
      module_actif = case when not expo then false else coalesce((p_valeurs->>'module_actif')::boolean, module_actif) end,
      nom_rubrique = coalesce(nullif(btrim(p_valeurs->>'nom_rubrique'), ''), nom_rubrique),
      nom_module = coalesce(left(nullif(btrim(p_valeurs->>'nom_module'), ''), 40), nom_module),
      boutique_active = coalesce((p_valeurs->>'boutique_active')::boolean, boutique_active),
      consultations_autorisees = coalesce((p_valeurs->>'consultations_autorisees')::boolean, consultations_autorisees),
      previsualisations_autorisees = coalesce((p_valeurs->>'previsualisations_autorisees')::boolean, previsualisations_autorisees),
      achats_autorises = coalesce((p_valeurs->>'achats_autorises')::boolean, achats_autorises),
      utilisation_active = coalesce((p_valeurs->>'utilisation_active')::boolean, utilisation_active),
      promotions_autorisees = coalesce((p_valeurs->>'promotions_autorisees')::boolean, promotions_autorisees),
      publication_active = coalesce((p_valeurs->>'publication_active')::boolean, publication_active),
      tests_prives_actifs = coalesce((p_valeurs->>'tests_prives_actifs')::boolean, tests_prives_actifs),
      personnalisation_active = coalesce((p_valeurs->>'personnalisation_active')::boolean, personnalisation_active),
      personnalisation_cles = coalesce(cles, personnalisation_cles),
      ia_active = coalesce((p_valeurs->>'ia_active')::boolean, ia_active),
      ia_quota_jour = coalesce((p_valeurs->>'ia_quota_jour')::int, ia_quota_jour),
      vitrine = coalesce(vit, vitrine),
      theme_defaut_id = case when not expo then null when p_valeurs ? 'theme_defaut_id' then d else theme_defaut_id end,
      regles = case when p_valeurs ? 'regles' and jsonb_typeof(p_valeurs->'regles') = 'object' then p_valeurs->'regles' else regles end,
      maj_par = auth.uid(), maj_le = now()
    where id = 1 returning * into r;
    perform public.tr_journaliser('theme', case when p_valeurs ? 'exposition_restaurants' and expo <> avant.exposition_restaurants
                                               then 'exposition_restaurants:' || expo::text else 'reglages' end,
      to_jsonb(avant) - 'maj_le' - 'maj_par' - 'vitrine', to_jsonb(r) - 'maj_le' - 'maj_par' - 'vitrine');
  else
    r := avant;
  end if;
  return to_jsonb(r) || jsonb_build_object('theme_defaut', (select jsonb_build_object('id', t.id, 'nom', t.nom) from public.tr_themes t where t.id = r.theme_defaut_id));
end $$;

-- 16. GESTIONNAIRE : nom de la rubrique, consultations / prévisualisations, réglages d'affichage ----------
create or replace function public.tr_theme_module_etat()
returns jsonb language sql stable security definer set search_path = public as $$
  select case when public.tr__theme_expose() and coalesce(r.module_actif, false)
              then jsonb_build_object('actif', true, 'nom', r.nom_rubrique)
              else jsonb_build_object('actif', false) end
  from public.tr_theme_reglages r where r.id = 1;
$$;

create or replace function public.tr__theme_fiche_publique(p_theme uuid)
returns jsonb language sql stable security definer set search_path = public as $$
  select public.tr__theme_fiche(p_theme) - 'revenus_fcfa' - 'achats' - 'previsualisations' - 'consultations' - 'selections'
         - 'restaurants' - 'version_test' - 'version_brouillon' - 'suspendu_motif' - 'statut' - 'popularite'
         || jsonb_build_object('definition_apercu', (select v.definition - 'page' - 'pages' from public.tr_themes t join public.tr_theme_versions v on v.id = t.version_publiee_id where t.id = p_theme),
                               'populaire', (select (public.tr__theme_fiche(p_theme)->>'popularite')::int > 0));
$$;
revoke all on function public.tr__theme_fiche_publique(uuid) from public, anon, authenticated;

create or replace function public.tr_theme_catalogue(p_restaurant uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare rg public.tr_theme_reglages; f text; res jsonb;
begin
  perform public.tr__theme_exiger_gestionnaire(p_restaurant);
  select * into rg from public.tr_theme_reglages where id = 1;
  f := public.tr__theme_formule(p_restaurant);
  select jsonb_build_object(
    'nom_rubrique', rg.nom_rubrique, 'vitrine', rg.vitrine,
    'boutique_active', rg.boutique_active, 'achats_autorises', rg.achats_autorises, 'utilisation_active', rg.utilisation_active,
    'consultations_autorisees', rg.consultations_autorisees, 'previsualisations_autorisees', rg.previsualisations_autorisees,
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
                                     'position', c.position, 'mis_en_avant', c.mis_en_avant, 'nouveaute', c.nouveaute,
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
  if not coalesce((select consultations_autorisees from public.tr_theme_reglages where id = 1), false) then
    raise exception 'La consultation des fiches de thèmes est momentanément fermée.' using errcode = '42501';
  end if;
  if not exists (select 1 from public.tr_themes t join public.tr_theme_commerce c on c.theme_id = t.id
                  where t.id = p_theme and t.statut = 'publie' and c.disponible_catalogue) then
    raise exception 'Ce thème n''est pas disponible.' using errcode = '42501';
  end if;
  insert into public.tr_theme_evenements (theme_id, restaurant_id, type) values (p_theme, p_restaurant, 'consultation');
  res := public.tr__theme_fiche_publique(p_theme);
  return res || jsonb_build_object('droit', public.tr__theme_droit(p_restaurant, p_theme, 'nouvelle'));
end $$;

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
      raise exception 'Les tests privés sont désactivés dans les Paramètres avancés.' using errcode = '42501';
    end if;
    insert into public.tr_theme_evenements (theme_id, restaurant_id, type, origine) values (p_theme, p_restaurant, 'previsualisation', 'administration');
  else
    if p_restaurant is null then raise exception 'Restaurant requis.' using errcode = '22023'; end if;
    perform public.tr__theme_exiger_gestionnaire(p_restaurant);
    if not rg.previsualisations_autorisees then raise exception 'Les prévisualisations sont momentanément fermées.' using errcode = '42501'; end if;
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

-- 17. ASSISTANCE IA : autorisation + quota (appelée par la fonction Edge avec le jeton de l'administrateur) --
create or replace function public.tr_admin_theme_ia_autoriser(p_type text, p_demande text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare rg public.tr_theme_reglages; n int;
begin
  perform public.tr__theme_exiger_admin_ecriture();
  select * into rg from public.tr_theme_reglages where id = 1;
  if not rg.ia_active then raise exception 'L''assistance IA est désactivée dans les Paramètres avancés.' using errcode = '42501'; end if;
  if p_type not in ('section','page','palette','animation','ameliorer','mobile','variante','idees') then raise exception 'Type de demande IA inconnu.' using errcode = '22023'; end if;
  select count(*) into n from public.tr_theme_ia_journal where admin_id = auth.uid() and cree_le > now() - interval '1 day' and resultat = 'autorise';
  if n >= rg.ia_quota_jour then
    insert into public.tr_theme_ia_journal (admin_id, type, demande, resultat) values (auth.uid(), p_type, left(coalesce(p_demande, ''), 2000), 'quota_atteint');
    raise exception 'Quota quotidien d''assistance IA atteint (% demandes).', rg.ia_quota_jour using errcode = '42501';
  end if;
  insert into public.tr_theme_ia_journal (admin_id, type, demande) values (auth.uid(), p_type, left(coalesce(p_demande, ''), 2000));
  return jsonb_build_object('ok', true, 'restant', rg.ia_quota_jour - n - 1);
end $$;

-- 18. EXPORT (journalisé) -----------------------------------------------------------------------------------
create or replace function public.tr_admin_theme_exporter(p_theme uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare t public.tr_themes; v public.tr_theme_versions; defs text;
begin
  perform public.tr_exiger_admin_plateforme();
  select * into t from public.tr_themes where id = p_theme;
  if not found then raise exception 'Thème introuvable.' using errcode = 'P0002'; end if;
  select * into v from public.tr_theme_versions where theme_id = p_theme order by (etat = 'brouillon') desc, numero desc limit 1;
  select string_agg(definition::text, ' ') into defs from public.tr_theme_versions where theme_id = p_theme;
  perform public.tr_journaliser('theme', 'export:' || t.slug, null, jsonb_build_object('version', v.numero));
  return jsonb_build_object('format', 'terangaresto-theme', 'format_version', 2, 'exporte_le', now(),
    'theme', jsonb_build_object('nom', t.nom, 'slug', t.slug, 'description', t.description, 'caracteristiques', t.caracteristiques, 'presentation', t.presentation,
                                'image_couverture', t.image_couverture, 'images', t.images, 'auteur', t.auteur, 'version_libelle', t.version_libelle, 'informations', t.informations,
                                'categorie', (select nom from public.tr_theme_categories where id = t.categorie_id),
                                'etiquettes', coalesce((select jsonb_agg(e.nom) from public.tr_theme_etiquettes_liens l join public.tr_theme_etiquettes e on e.id = l.etiquette_id where l.theme_id = t.id), '[]'::jsonb)),
    'version', v.numero, 'definition', v.definition, 'css', v.css,
    'versions', coalesce((select jsonb_agg(jsonb_build_object('numero', x.numero, 'etat', x.etat, 'cree_le', x.cree_le, 'figee_le', x.figee_le, 'definition', x.definition, 'css', x.css) order by x.numero)
                          from public.tr_theme_versions x where x.theme_id = p_theme), '[]'::jsonb),
    'ressources', coalesce((select jsonb_agg(jsonb_build_object('id', r.id, 'bibliotheque', r.bibliotheque, 'nom', r.nom, 'categorie', r.categorie, 'contenu', r.contenu, 'mime', r.mime))
                            from public.tr_theme_ressources r where defs like '%' || r.id::text || '%' or (r.contenu->>'url' is not null and defs like '%' || (r.contenu->>'url') || '%')), '[]'::jsonb));
end $$;

-- 18b. INFORMATIONS DU THÈME (nom modifiable à tout moment : l'identifiant technique ne change jamais)
create or replace function public.tr_admin_theme_enregistrer_meta(p_theme uuid, p_meta jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare avant jsonb; t public.tr_themes;
begin
  perform public.tr__theme_exiger_admin_ecriture();
  select to_jsonb(x) into avant from public.tr_themes x where id = p_theme;
  if avant is null then raise exception 'Thème introuvable.' using errcode = 'P0002'; end if;
  if p_meta ? 'nom' and length(btrim(coalesce(p_meta->>'nom', ''))) < 2 then raise exception 'Le nom doit contenir au moins 2 caractères.' using errcode = '22023'; end if;
  if coalesce(p_meta->>'image_couverture', '') <> '' and p_meta->>'image_couverture' !~ '^(https://|/assets/)' then raise exception 'Image principale : adresse https:// attendue.' using errcode = '22023'; end if;
  update public.tr_themes set
    nom = coalesce(left(nullif(btrim(p_meta->>'nom'), ''), 80), nom),
    slug = coalesce(nullif(lower(btrim(p_meta->>'slug')), ''), slug),
    categorie_id = case when p_meta ? 'categorie_id' then nullif(p_meta->>'categorie_id', '')::uuid else categorie_id end,
    description = case when p_meta ? 'description' then left(coalesce(p_meta->>'description', ''), 2000) else description end,
    image_couverture = case when p_meta ? 'image_couverture' then nullif(p_meta->>'image_couverture', '') else image_couverture end,
    images = case when p_meta ? 'images' then p_meta->'images' else images end,
    caracteristiques = case when p_meta ? 'caracteristiques' then p_meta->'caracteristiques' else caracteristiques end,
    auteur = case when p_meta ? 'auteur' then left(coalesce(p_meta->>'auteur', ''), 80) else auteur end,
    version_libelle = case when p_meta ? 'version_libelle' then left(coalesce(p_meta->>'version_libelle', ''), 30) else version_libelle end,
    informations = case when p_meta ? 'informations' then left(coalesce(p_meta->>'informations', ''), 4000) else informations end,
    maj_le = now()
  where id = p_theme returning * into t;
  perform public.tr_journaliser('theme', 'modification:' || t.slug, avant - 'cree_le' - 'maj_le', to_jsonb(t) - 'cree_le' - 'maj_le');
  return public.tr__theme_fiche(p_theme);
end $$;

-- 18c. ÉTAT DES PROTECTIONS (lecture seule, pour Paramètres avancés > Sécurité)
create or replace function public.tr_admin_theme_securite()
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  perform public.tr_exiger_admin_plateforme();
  return jsonb_build_object(
    'tables', coalesce((select jsonb_agg(jsonb_build_object('table', c.relname, 'rls', c.relrowsecurity,
                'acces_direct', has_table_privilege('authenticated', c.oid, 'SELECT') or has_table_privilege('anon', c.oid, 'SELECT')) order by c.relname)
              from pg_class c where c.relnamespace = 'public'::regnamespace and c.relkind = 'r' and c.relname like 'tr\_theme%'), '[]'::jsonb),
    'fonctions_admin', (select count(*) from pg_proc where pronamespace = 'public'::regnamespace and proname like 'tr\_admin\_theme%'),
    'fonctions_admin_anon', (select count(*) from pg_proc where pronamespace = 'public'::regnamespace and proname like 'tr\_admin\_theme%' and has_function_privilege('anon', oid, 'EXECUTE')),
    'stockage_politiques', (select count(*) from pg_policies where schemaname = 'storage' and policyname like 'theme medias admin%'),
    'reglages', (select jsonb_build_object('laboratoire_actif', laboratoire_actif, 'exposition_restaurants', exposition_restaurants, 'module_actif', module_actif) from public.tr_theme_reglages where id = 1),
    'administrateurs', (select count(*) from public.tr_admins_plateforme),
    'journal_30j', (select count(*) from public.tr_journal_plateforme where categorie = 'theme' and cree_le > now() - interval '30 days'));
end $$;

-- 18d. INSTALLATION DES RESSOURCES FOURNIES ET DES THÈMES DE DÉMONSTRATION (administrateurs uniquement)
-- Le paquet est le fichier /assets/data/laboratoire-fournis.json (généré à partir du dépôt). Idempotent :
-- une ressource système (même bibliothèque + nom) ou un thème (même identifiant) déjà présents ne sont pas
-- recréés ni modifiés. Chaque thème est revalidé, créé en état « test » et n'est jamais mis à disposition.
create or replace function public.tr_admin_theme_installer_fournis(p_ressources jsonb, p_themes jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare r jsonb; t jsonb; th uuid; v bigint; cat uuid; nr int := 0; nt int := 0; d jsonb; c text;
begin
  perform public.tr__theme_exiger_admin_ecriture();
  if jsonb_typeof(coalesce(p_ressources, '[]'::jsonb)) <> 'array' or jsonb_typeof(coalesce(p_themes, '[]'::jsonb)) <> 'array' then raise exception 'Paquet invalide.' using errcode = '22023'; end if;
  for r in select * from jsonb_array_elements(coalesce(p_ressources, '[]'::jsonb)) loop
    if exists (select 1 from public.tr_theme_ressources where bibliotheque = r->>'bibliotheque' and nom = r->>'nom' and origine = 'systeme') then continue; end if;
    if r->'contenu' ? 'noeud' then perform public.tr__theme_valider_noeud(r->'contenu'->'noeud', 1); end if;
    if r->'contenu' ? 'sections' then perform public.tr__theme_valider(jsonb_build_object('page', jsonb_build_object('sections', r->'contenu'->'sections')), ''); end if;
    if r->'contenu' ? 'tokens' then perform public.tr__theme_valider(jsonb_build_object('tokens', r->'contenu'->'tokens'), ''); end if;
    insert into public.tr_theme_ressources (bibliotheque, nom, categorie, description, contenu, origine, cree_par, maj_par)
    values (r->>'bibliotheque', left(r->>'nom', 80), left(coalesce(r->>'categorie', ''), 40), left(coalesce(r->>'description', ''), 1000), coalesce(r->'contenu', '{}'::jsonb), 'systeme', auth.uid(), auth.uid());
    nr := nr + 1;
  end loop;
  for t in select * from jsonb_array_elements(coalesce(p_themes, '[]'::jsonb)) loop
    if coalesce(t->>'slug', '') !~ '^[a-z0-9][a-z0-9-]{1,58}[a-z0-9]$' then raise exception 'Identifiant de thème invalide.' using errcode = '22023'; end if;
    if exists (select 1 from public.tr_themes where slug = t->>'slug') then continue; end if;
    d := t->'definition'; c := coalesce(t->>'css', '');
    perform public.tr__theme_valider(d, c);
    select id into cat from public.tr_theme_categories where nom = t->>'categorie';
    insert into public.tr_themes (slug, nom, categorie_id, description, caracteristiques, statut, auteur, version_libelle)
    values (t->>'slug', left(t->>'nom', 80), cat, left(coalesce(t->>'description', ''), 2000), coalesce(t->'caracteristiques', '[]'::jsonb), 'test', 'TerangaResto', '1.0') returning id into th;
    insert into public.tr_theme_commerce (theme_id) values (th);
    insert into public.tr_theme_versions (theme_id, numero, etat, definition, css, empreinte, note, figee_le)
    values (th, 1, 'test', d, c, public.tr__theme_empreinte(d, c), 'Thème de démonstration TerangaResto', now()) returning id into v;
    update public.tr_themes set version_test_id = v where id = th;
    insert into public.tr_theme_revisions (theme_id, version_id, definition, css, empreinte, action, auteur_email)
    values (th, v, d, c, public.tr__theme_empreinte(d, c), 'theme_initial', 'systeme');
    insert into public.tr_theme_etiquettes_liens (theme_id, etiquette_id)
      select th, e.id from public.tr_theme_etiquettes e where e.nom in (select jsonb_array_elements_text(coalesce(t->'etiquettes', '[]'::jsonb))) on conflict do nothing;
    nt := nt + 1;
  end loop;
  perform public.tr_journaliser('theme', 'installation_fournis', null, jsonb_build_object('ressources', nr, 'themes', nt));
  return jsonb_build_object('ressources_ajoutees', nr, 'themes_ajoutes', nt,
    'ressources_systeme', (select count(*) from public.tr_theme_ressources where origine = 'systeme'), 'themes', (select count(*) from public.tr_themes));
end $$;

-- 19. DROITS D'EXÉCUTION -------------------------------------------------------------------------------------
do $$
declare f text;
begin
  foreach f in array array['tr__theme_types_noeuds()','tr__theme_valider_noeud(jsonb,int)','tr__theme_valider_css(text)'] loop
    execute format('revoke all on function public.%s from public, anon, authenticated', f);
  end loop;
  foreach f in array array[
    'tr_admin_theme_enregistrer_brouillon(uuid,jsonb,text,text,boolean)','tr_admin_theme_presentation(uuid,jsonb)',
    'tr_admin_theme_ressources(text,text,text,boolean,boolean,int,int,boolean,uuid[])','tr_admin_theme_ressources_compteurs()',
    'tr_admin_theme_ressource_enregistrer(uuid,jsonb)','tr_admin_theme_ressource_action(uuid,text)','tr_admin_theme_ressource_versions(uuid)',
    'tr_admin_theme_produits(uuid,text,text)','tr_admin_theme_restaurants_apercu(text)','tr_admin_theme_ia_autoriser(text,text)',
    'tr_admin_theme_exporter(uuid)','tr_admin_theme_enregistrer_meta(uuid,jsonb)','tr_admin_theme_securite()','tr_admin_theme_installer_fournis(jsonb,jsonb)'] loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;

commit;
