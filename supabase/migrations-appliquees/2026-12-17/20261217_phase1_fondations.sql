-- TerangaResto — Phase 1 : fondations (libellés, présence, sections, Centre de contrôle, suppression protégée).
-- Migration ADDITIVE : nouvelles colonnes, nouvelles tables, nouvelles fonctions. Aucune donnée existante supprimée.
-- Deux contraintes existantes sont assouplies (achats et événements d'un thème supprimé gardent leur ligne, theme_id à NULL)
-- Les liens d'intégrité des historiques (achats, événements, révisions) vers les thèmes sont retirés ; la règle « version figée » accepte une suppression déclenchée par tr_admin_theme_supprimer uniquement.
-- Retour arrière : 20261217_phase1_fondations.retour.sql (même dossier).

-- =====================================================================
-- 0. Outil commun : appartenance d'un compte à un restaurant (propriétaire ou personnel actif)
-- =====================================================================
create or replace function public.tr__est_membre_restaurant(p_restaurant uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select auth.uid() is not null and (
    exists (select 1 from public.restaurants r where r.id = p_restaurant and r.owner_id = auth.uid())
    or exists (select 1 from public.staff s where s.restaurant_id = p_restaurant and s.user_id = auth.uid() and coalesce(s.status, 'active') in ('active', 'actif', 'accepted')));
$$;
revoke all on function public.tr__est_membre_restaurant(uuid) from public, anon;
grant execute on function public.tr__est_membre_restaurant(uuid) to authenticated;

-- =====================================================================
-- 1. Libellés des boutons et cartes de thèmes (IMG-08) — clés en minuscules
-- =====================================================================
alter table public.tr_theme_reglages add column if not exists theme_labels jsonb not null default '{}'::jsonb;
comment on column public.tr_theme_reglages.theme_labels is 'Libellés personnalisés côté gestionnaire (label_voir_theme, label_voir_site, label_apercu, label_personnaliser, label_ajouter, label_acheter, label_activer, label_desactiver). Absent = valeur par défaut.';

create or replace function public.tr__theme_labels_cles() returns text[] language sql immutable as $$
  select array['label_voir_theme','label_voir_site','label_apercu','label_personnaliser','label_ajouter','label_acheter','label_activer','label_desactiver'];
$$;

create or replace function public.tr_theme_libelles()
returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce((select theme_labels from public.tr_theme_reglages where id = 1), '{}'::jsonb);
$$;
revoke all on function public.tr_theme_libelles() from public, anon;
grant execute on function public.tr_theme_libelles() to authenticated;

create or replace function public.tr_admin_theme_libelles(p_libelles jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare k text; v text; propre jsonb := '{}'::jsonb; avant jsonb;
begin
  perform public.tr__theme_exiger_admin_ecriture();
  if jsonb_typeof(coalesce(p_libelles, '{}'::jsonb)) <> 'object' then raise exception 'Format invalide.' using errcode = '22023'; end if;
  for k, v in select key, value #>> '{}' from jsonb_each(coalesce(p_libelles, '{}'::jsonb)) loop
    if not (k = any(public.tr__theme_labels_cles())) then raise exception 'Libellé inconnu : %', k using errcode = '22023'; end if;
    v := btrim(regexp_replace(coalesce(v, ''), '[<>]', '', 'g'));
    if v = '' then continue; end if;                       -- vide = valeur par défaut
    if char_length(v) > 40 then raise exception 'Le libellé « % » dépasse 40 caractères.', k using errcode = '22023'; end if;
    propre := propre || jsonb_build_object(k, v);
  end loop;
  select theme_labels into avant from public.tr_theme_reglages where id = 1;
  update public.tr_theme_reglages set theme_labels = propre, maj_par = auth.uid(), maj_le = now() where id = 1;
  perform public.tr_journaliser('theme', 'libelles', jsonb_build_object('theme_labels', avant), jsonb_build_object('theme_labels', propre));
  return propre;
end $$;
revoke all on function public.tr_admin_theme_libelles(jsonb) from public, anon;
grant execute on function public.tr_admin_theme_libelles(jsonb) to authenticated;

-- =====================================================================
-- 2. Présence des gestionnaires (activité réellement observée, aucun historique fabriqué)
-- =====================================================================
create table if not exists public.tr_presence_gestionnaires (
  user_id uuid primary key,
  restaurant_id uuid references public.restaurants(id) on delete cascade,
  premier_signal_le timestamptz not null default now(),   -- début de la période d'activité en cours
  dernier_signal_le timestamptz not null default now(),
  fin_le timestamptz,                                      -- déconnexion ou fermeture signalée
  page text
);
create index if not exists tr_presence_restaurant_idx on public.tr_presence_gestionnaires (restaurant_id, dernier_signal_le desc);
alter table public.tr_presence_gestionnaires enable row level security;   -- accès par fonctions uniquement
revoke all on public.tr_presence_gestionnaires from anon, authenticated;

-- Signal envoyé par le gestionnaire (au plus toutes les 2 minutes, onglet visible). Limité côté serveur à 1 écriture / 60 s.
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
  if found and p.fin_le is null and p.restaurant_id = p_restaurant and p.dernier_signal_le > now() - interval '60 seconds' then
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
revoke all on function public.tr_presence_signal(uuid, text, boolean) from public, anon;
grant execute on function public.tr_presence_signal(uuid, text, boolean) to authenticated;

-- =====================================================================
-- 3. Centre de contrôle : réglages (personnalisation, durées) et historique
-- =====================================================================
create table if not exists public.tr_controle_reglages (
  id int primary key default 1 check (id = 1),
  control_center_settings jsonb not null default '{}'::jsonb,
  css_personnalise text not null default '',
  maj_le timestamptz not null default now(),
  maj_par uuid
);
insert into public.tr_controle_reglages (id) values (1) on conflict do nothing;
create table if not exists public.tr_controle_reglages_versions (
  id bigint generated always as identity primary key,
  control_center_settings jsonb not null, css_personnalise text not null,
  cree_le timestamptz not null default now(), cree_par uuid, motif text
);
alter table public.tr_controle_reglages enable row level security;
alter table public.tr_controle_reglages_versions enable row level security;
revoke all on public.tr_controle_reglages, public.tr_controle_reglages_versions from anon, authenticated;

create or replace function public.tr__controle_presence_minutes() returns int language sql stable security definer set search_path = public as $$
  select greatest(1, least(60, coalesce((select (control_center_settings->>'presence_en_ligne_minutes')::int from public.tr_controle_reglages where id = 1), 3)));
$$;

create or replace function public.tr_admin_controle_reglages_lire()
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if not public.tr_est_admin_plateforme() then raise exception 'Réservé à l''administration.' using errcode = '42501'; end if;
  return (select jsonb_build_object('control_center_settings', control_center_settings, 'css_personnalise', css_personnalise, 'maj_le', maj_le) from public.tr_controle_reglages where id = 1)
      || jsonb_build_object('versions', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'cree_le', cree_le, 'motif', motif) order by id desc)
                                                   from (select * from public.tr_controle_reglages_versions order by id desc limit 30) v), '[]'::jsonb));
end $$;

-- CSS encadré : uniquement styles, variables, @keyframes et @media ; aucun appel de ressource ni script.
create or replace function public.tr__css_controle_valide(p_css text) returns boolean language sql immutable as $$
  select char_length(coalesce(p_css, '')) <= 20000
     and coalesce(p_css, '') !~* '(@import|url\s*\(|expression\s*\(|javascript:|behavior\s*:|-moz-binding|</?\s*(script|style)|@font-face|@namespace)';
$$;

create or replace function public.tr_admin_controle_reglages(p_reglages jsonb, p_css text, p_motif text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare r public.tr_controle_reglages;
begin
  perform public.tr__theme_exiger_admin_ecriture();
  if jsonb_typeof(coalesce(p_reglages, '{}'::jsonb)) <> 'object' then raise exception 'Réglages invalides.' using errcode = '22023'; end if;
  if not public.tr__css_controle_valide(p_css) then raise exception 'CSS refusé : seuls les styles, variables, @keyframes et @media sont autorisés (pas d''@import, d''url() ni de script).' using errcode = '22023'; end if;
  select * into r from public.tr_controle_reglages where id = 1 for update;
  insert into public.tr_controle_reglages_versions (control_center_settings, css_personnalise, cree_par, motif) values (r.control_center_settings, r.css_personnalise, auth.uid(), coalesce(left(p_motif, 120), 'avant modification'));
  update public.tr_controle_reglages set control_center_settings = coalesce(p_reglages, '{}'::jsonb), css_personnalise = coalesce(p_css, ''), maj_le = now(), maj_par = auth.uid() where id = 1;
  perform public.tr_journaliser('controle', 'reglages', null, jsonb_build_object('motif', p_motif));
  return public.tr_admin_controle_reglages_lire();
end $$;

create or replace function public.tr_admin_controle_restaurer(p_version bigint)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v public.tr_controle_reglages_versions;
begin
  perform public.tr__theme_exiger_admin_ecriture();
  select * into v from public.tr_controle_reglages_versions where id = p_version;
  if not found then raise exception 'Version introuvable.' using errcode = 'P0002'; end if;
  return public.tr_admin_controle_reglages(v.control_center_settings, v.css_personnalise, 'restauration de la version ' || p_version);
end $$;
revoke all on function public.tr_admin_controle_reglages_lire(), public.tr_admin_controle_reglages(jsonb, text, text), public.tr_admin_controle_restaurer(bigint) from public, anon;
grant execute on function public.tr_admin_controle_reglages_lire(), public.tr_admin_controle_reglages(jsonb, text, text), public.tr_admin_controle_restaurer(bigint) to authenticated;

-- Statistiques du Centre de contrôle : UNE lecture agrégée par période, uniquement des données réelles.
create or replace function public.tr_admin_controle_stats(p_debut timestamptz, p_fin timestamptz)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare d timestamptz := coalesce(p_debut, date_trunc('day', now()) - interval '29 days'); f timestamptz := coalesce(p_fin, now());
        duree interval; pd timestamptz; pf timestamptz; minutes int := public.tr__controle_presence_minutes(); r jsonb;
begin
  if not public.tr_est_admin_plateforme() then raise exception 'Réservé à l''administration.' using errcode = '42501'; end if;
  if f <= d then raise exception 'Période invalide.' using errcode = '22023'; end if;
  if f - d > interval '400 days' then raise exception 'Période limitée à 400 jours.' using errcode = '22023'; end if;
  duree := f - d; pd := d - duree; pf := d;   -- période précédente de même durée (comparaison)
  select jsonb_build_object(
    'periode', jsonb_build_object('debut', d, 'fin', f, 'precedente_debut', pd, 'precedente_fin', pf, 'calcule_le', now()),
    'restaurants', jsonb_build_object(
      'total', (select count(*) from restaurants),
      'nouveaux', (select count(*) from restaurants where created_at >= d and created_at < f),
      'nouveaux_precedente', (select count(*) from restaurants where created_at >= pd and created_at < pf),
      'actifs', (select count(*) from restaurants where subscription_status in ('active', 'trialing')),
      'inactifs', (select count(*) from restaurants where coalesce(subscription_status, '') not in ('active', 'trialing')),
      'publies', (select count(*) from restaurants where is_published),
      'par_offre', coalesce((select jsonb_agg(jsonb_build_object('offre', coalesce(plan, 'inconnue'), 'statut', coalesce(subscription_status, 'inconnu'), 'nombre', n) order by n desc)
                             from (select plan, subscription_status, count(*) n from restaurants group by 1, 2) x), '[]'::jsonb)),
    'commandes', jsonb_build_object(
      'total', (select count(*) from orders where created_at >= d and created_at < f),
      'total_precedente', (select count(*) from orders where created_at >= pd and created_at < pf),
      'montant_fcfa', (select coalesce(sum(total), 0) from orders where created_at >= d and created_at < f and status <> 'cancelled'),
      'par_statut', coalesce((select jsonb_object_agg(coalesce(status, 'inconnu'), n) from (select status, count(*) n from orders where created_at >= d and created_at < f group by 1) x), '{}'::jsonb),
      'serie', coalesce((select jsonb_agg(jsonb_build_object('jour', j::date, 'nombre', (select count(*) from orders o where o.created_at >= greatest(j, d) and o.created_at < least(j + interval '1 day', f))) order by j)
                         from generate_series(date_trunc('day', d), date_trunc('day', f - interval '1 second'), interval '1 day') j where f - d <= interval '92 days'), '[]'::jsonb),
      'par_restaurant', coalesce((select jsonb_agg(jsonb_build_object('restaurant_id', x.restaurant_id, 'nom', r.name, 'nombre', x.n, 'montant_fcfa', x.m) order by x.n desc)
                                  from (select restaurant_id, count(*) n, coalesce(sum(total) filter (where status <> 'cancelled'), 0) m from orders where created_at >= d and created_at < f group by 1 order by 2 desc limit 8) x
                                  left join restaurants r on r.id = x.restaurant_id), '[]'::jsonb)),
    'abonnements', jsonb_build_object(
      'actifs', (select count(*) from restaurants where subscription_status = 'active'),
      'essais', (select count(*) from restaurants where subscription_status = 'trialing'),
      'expires', (select count(*) from restaurants where subscription_status = 'expired'),
      'nouveaux', (select count(distinct restaurant_id) from payments p where p.status = 'confirmed' and p.confirmed_at >= d and p.confirmed_at < f
                    and not exists (select 1 from payments q where q.restaurant_id = p.restaurant_id and q.status = 'confirmed' and q.confirmed_at < p.confirmed_at)),
      'renouvellements', (select count(*) from payments p where p.status = 'confirmed' and p.confirmed_at >= d and p.confirmed_at < f
                    and exists (select 1 from payments q where q.restaurant_id = p.restaurant_id and q.status = 'confirmed' and q.confirmed_at < p.confirmed_at)),
      'repartition', coalesce((select jsonb_object_agg(coalesce(plan, 'inconnue'), n) from (select plan, count(*) n from restaurants where subscription_status in ('active', 'trialing') group by 1) x), '{}'::jsonb)),
    'paiements', jsonb_build_object(
      'confirmes', (select count(*) from payments where status = 'confirmed' and confirmed_at >= d and confirmed_at < f),
      'en_attente', (select count(*) from payments where status = 'pending' and created_at >= d and created_at < f),
      'echoues', (select count(*) from payments where status = 'failed' and created_at >= d and created_at < f),
      'inities', (select count(*) from payments where created_at >= d and created_at < f),
      'encaisse_fcfa', (select coalesce(sum(amount), 0) from payments where status = 'confirmed' and confirmed_at >= d and confirmed_at < f),
      'encaisse_precedente_fcfa', (select coalesce(sum(amount), 0) from payments where status = 'confirmed' and confirmed_at >= pd and confirmed_at < pf),
      'themes_confirmes_fcfa', (select coalesce(sum(prix_fcfa), 0) from tr_theme_achats where statut = 'confirme' and confirme_le >= d and confirme_le < f),
      'par_offre_fcfa', coalesce((select jsonb_object_agg(coalesce(plan, 'inconnue'), m) from (select plan, sum(amount) m from payments where status = 'confirmed' and confirmed_at >= d and confirmed_at < f group by 1) x), '{}'::jsonb)),
    'presence', jsonb_build_object(
      'fenetre_minutes', minutes,
      'en_ligne', (select count(*) from tr_presence_gestionnaires where fin_le is null and dernier_signal_le > now() - make_interval(mins => minutes)),
      'recents_24h', (select count(*) from tr_presence_gestionnaires where dernier_signal_le > now() - interval '24 hours'),
      'observes', (select count(*) from tr_presence_gestionnaires),
      'collecte_depuis', (select min(premier_signal_le) from tr_presence_gestionnaires)),
    'themes', jsonb_build_object(
      'publies', (select count(*) from tr_themes where statut = 'publie'),
      'en_vente', (select count(*) from tr_themes t join tr_theme_commerce c on c.theme_id = t.id where t.statut = 'publie' and c.disponible_catalogue and c.visible_boutique),
      'payants', (select count(*) from tr_themes t join tr_theme_commerce c on c.theme_id = t.id where t.statut = 'publie' and c.type_acces = 'payant'),
      'brouillons', (select count(*) from tr_themes where statut in ('brouillon', 'creation')),
      'en_test', (select count(*) from tr_themes where statut in ('test', 'attente', 'valide')),
      'utilises', (select count(distinct theme_id) from tr_theme_affectations)),
    'systeme', jsonb_build_object(
      'services', coalesce((select jsonb_agg(jsonb_build_object('service', service_name, 'cle', service_key, 'statut', status, 'verifie_le', checked_at, 'latence_ms', latency_ms) order by service_name)
                            from (select distinct on (service_key) * from tr_system_health_checks order by service_key, checked_at desc) s), '[]'::jsonb),
      'incidents_ouverts', (select count(*) from tr_system_health_incidents where resolved_at is null),
      'erreurs_client', (select count(*) from tr_erreurs_client where cree_le >= d and cree_le < f),
      'derniere_verification', (select max(checked_at) from tr_system_health_checks))
  ) into r;
  return r;
end $$;
revoke all on function public.tr_admin_controle_stats(timestamptz, timestamptz) from public, anon;
grant execute on function public.tr_admin_controle_stats(timestamptz, timestamptz) to authenticated;

-- Présence détaillée (Centre de contrôle, fiche restaurant).
create or replace function public.tr_admin_presence(p_restaurant uuid default null)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare minutes int := public.tr__controle_presence_minutes();
begin
  if not public.tr_est_admin_plateforme() then raise exception 'Réservé à l''administration.' using errcode = '42501'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('user_id', p.user_id, 'restaurant_id', p.restaurant_id, 'restaurant', r.name, 'page', p.page,
      'dernier_signal_le', p.dernier_signal_le, 'premier_signal_le', p.premier_signal_le, 'fin_le', p.fin_le,
      'statut', case when p.fin_le is null and p.dernier_signal_le > now() - make_interval(mins => minutes) then 'en_ligne'
                     when p.dernier_signal_le > now() - interval '24 hours' then 'activite_recente' else 'hors_ligne' end) order by p.dernier_signal_le desc)
    from public.tr_presence_gestionnaires p left join public.restaurants r on r.id = p.restaurant_id
    where p_restaurant is null or p.restaurant_id = p_restaurant), '[]'::jsonb);
end $$;
revoke all on function public.tr_admin_presence(uuid) from public, anon;
grant execute on function public.tr_admin_presence(uuid) to authenticated;

-- =====================================================================
-- 4. Sections (rubrique « Sections ») : brouillon séparé de la version publiée, placement stable, historique
-- =====================================================================
create table if not exists public.tr_sections (
  id uuid primary key default gen_random_uuid(),
  nom text not null check (char_length(nom) between 1 and 80),
  type text not null check (type in ('code', 'visuel', 'bibliotheque')),
  est_modele boolean not null default false,             -- modèle de la bibliothèque (jamais affiché sur un site)
  categorie text,                                         -- catégorie de bibliothèque (presentation, hero, promotion…)
  description text,
  contenu jsonb not null default '{}'::jsonb,             -- brouillon : {html, css} pour le code ; {noeuds:[…]} pour le visuel
  contenu_publie jsonb,                                   -- copie figée au moment de la publication (seule lue par les sites)
  statut text not null default 'brouillon' check (statut in ('brouillon', 'publiee', 'desactivee')),
  portee text not null default 'globale' check (portee in ('globale', 'ciblee')),
  restaurants uuid[] not null default '{}',
  section_position text not null default 'avant_pied'
    check (section_position in ('avant_entete', 'apres_entete', 'avant_produits', 'apres_menu', 'avant_pied', 'apres_pied', 'relatif')),
  reference text,                                         -- clé stable de la section repère (hero, menu, galerie… ou data-trb-type)
  cote text not null default 'apres' check (cote in ('avant', 'apres')),
  ordre int not null default 0,
  publie_le timestamptz, cree_le timestamptz not null default now(), maj_le timestamptz not null default now(),
  cree_par uuid, maj_par uuid
);
create index if not exists tr_sections_publiees_idx on public.tr_sections (statut, portee) where statut = 'publiee' and not est_modele;
create table if not exists public.tr_sections_versions (
  id bigint generated always as identity primary key,
  section_id uuid not null references public.tr_sections(id) on delete cascade,
  instantane jsonb not null, motif text, cree_le timestamptz not null default now(), cree_par uuid
);
create index if not exists tr_sections_versions_idx on public.tr_sections_versions (section_id, id desc);
alter table public.tr_sections enable row level security;
alter table public.tr_sections_versions enable row level security;
revoke all on public.tr_sections, public.tr_sections_versions from anon, authenticated;

create or replace function public.tr__section_instantane(s public.tr_sections) returns jsonb language sql immutable as $$
  select to_jsonb(s) - 'cree_le' - 'cree_par';
$$;

-- Lecture publique : uniquement les sections publiées qui concernent CE restaurant, version figée.
create or replace function public.tr_sections_vitrine(p_restaurant uuid)
returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', s.id, 'type', s.type, 'contenu', s.contenu_publie, 'section_position', s.section_position,
           'reference', s.reference, 'cote', s.cote, 'ordre', s.ordre) order by s.ordre, s.publie_le), '[]'::jsonb)
    from public.tr_sections s
   where s.statut = 'publiee' and not s.est_modele and s.contenu_publie is not null
     and (s.portee = 'globale' or p_restaurant = any(s.restaurants))
     and exists (select 1 from public.restaurants r where r.id = p_restaurant);
$$;
revoke all on function public.tr_sections_vitrine(uuid) from public;
grant execute on function public.tr_sections_vitrine(uuid) to anon, authenticated;

create or replace function public.tr__section_valider(p_contenu jsonb, p_type text) returns void language plpgsql immutable as $$
begin
  if jsonb_typeof(coalesce(p_contenu, '{}'::jsonb)) <> 'object' then raise exception 'Contenu invalide.' using errcode = '22023'; end if;
  if octet_length(p_contenu::text) > 300000 then raise exception 'Section trop lourde (300 Ko au plus, images à mettre dans la bibliothèque).' using errcode = '22023'; end if;
  if p_contenu::text ~* 'data:image/[a-z]+;base64' then raise exception 'Les images doivent venir de la bibliothèque, pas être collées dans le code.' using errcode = '22023'; end if;
end $$;

create or replace function public.tr_admin_section_enregistrer(p_id uuid, p_valeurs jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare s public.tr_sections; v jsonb := coalesce(p_valeurs, '{}'::jsonb); pos text; ref text;
begin
  perform public.tr__theme_exiger_admin_ecriture();
  if v ? 'contenu' then perform public.tr__section_valider(v->'contenu', coalesce(v->>'type', 'code')); end if;
  pos := coalesce(v->>'section_position', 'avant_pied'); ref := nullif(btrim(coalesce(v->>'reference', '')), '');
  if pos = 'relatif' and (ref is null or ref !~ '^[a-z0-9_-]{2,40}$') then raise exception 'Choisissez la section repère (avant ou après laquelle placer la section).' using errcode = '22023'; end if;
  if p_id is null then
    insert into public.tr_sections (nom, type, est_modele, categorie, description, contenu, portee, restaurants, section_position, reference, cote, ordre, cree_par, maj_par)
    values (left(btrim(coalesce(v->>'nom', 'Nouvelle section')), 80), coalesce(v->>'type', 'code'), coalesce((v->>'est_modele')::boolean, false), v->>'categorie', left(v->>'description', 300),
            coalesce(v->'contenu', '{}'::jsonb), coalesce(v->>'portee', 'globale'),
            coalesce((select array_agg(x::uuid) from jsonb_array_elements_text(coalesce(v->'restaurants', '[]'::jsonb)) x), '{}'), pos, ref, coalesce(v->>'cote', 'apres'),
            coalesce((v->>'ordre')::int, 0), auth.uid(), auth.uid())
    returning * into s;
    insert into public.tr_sections_versions (section_id, instantane, motif, cree_par) values (s.id, public.tr__section_instantane(s), 'création', auth.uid());
  else
    select * into s from public.tr_sections where id = p_id for update;
    if not found then raise exception 'Section introuvable.' using errcode = 'P0002'; end if;
    -- Protection contre l'écrasement silencieux : la date de modification lue doit être la date actuelle.
    if v ? 'maj_le_lu' and (v->>'maj_le_lu')::timestamptz is distinct from s.maj_le then
      raise exception 'Cette section a été modifiée entre-temps (par vous dans un autre onglet ou par un autre administrateur). Rechargez-la avant d''enregistrer.' using errcode = '40001';
    end if;
    insert into public.tr_sections_versions (section_id, instantane, motif, cree_par) values (s.id, public.tr__section_instantane(s), 'avant enregistrement', auth.uid());
    update public.tr_sections set
      nom = coalesce(left(btrim(v->>'nom'), 80), nom), type = coalesce(v->>'type', type), categorie = case when v ? 'categorie' then v->>'categorie' else categorie end,
      description = case when v ? 'description' then left(v->>'description', 300) else description end,
      est_modele = coalesce((v->>'est_modele')::boolean, est_modele), contenu = coalesce(v->'contenu', contenu), portee = coalesce(v->>'portee', portee),
      restaurants = case when v ? 'restaurants' then coalesce((select array_agg(x::uuid) from jsonb_array_elements_text(v->'restaurants') x), '{}') else restaurants end,
      section_position = pos, reference = ref, cote = coalesce(v->>'cote', cote), ordre = coalesce((v->>'ordre')::int, ordre), maj_le = now(), maj_par = auth.uid()
    where id = p_id returning * into s;
  end if;
  if s.portee = 'ciblee' and cardinality(s.restaurants) = 0 then raise exception 'Choisissez au moins un restaurant pour une section ciblée.' using errcode = '22023'; end if;
  return to_jsonb(s);
end $$;

create or replace function public.tr_admin_section_action(p_id uuid, p_action text, p_version bigint default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare s public.tr_sections; v public.tr_sections_versions; copie public.tr_sections;
begin
  perform public.tr__theme_exiger_admin_ecriture();
  select * into s from public.tr_sections where id = p_id for update;
  if not found then raise exception 'Section introuvable.' using errcode = 'P0002'; end if;
  case p_action
  when 'publier' then
    if s.est_modele then raise exception 'Un modèle de bibliothèque ne se publie pas : dupliquez-le d''abord.' using errcode = 'P0001'; end if;
    perform public.tr__section_valider(s.contenu, s.type);
    update public.tr_sections set contenu_publie = contenu, statut = 'publiee', publie_le = now(), maj_le = now(), maj_par = auth.uid() where id = p_id returning * into s;
    insert into public.tr_sections_versions (section_id, instantane, motif, cree_par) values (s.id, public.tr__section_instantane(s), 'publication', auth.uid());
  when 'desactiver' then update public.tr_sections set statut = 'desactivee', maj_le = now(), maj_par = auth.uid() where id = p_id returning * into s;
  when 'reactiver' then
    update public.tr_sections set statut = case when contenu_publie is not null then 'publiee' else 'brouillon' end, maj_le = now(), maj_par = auth.uid() where id = p_id returning * into s;
  when 'dupliquer' then
    insert into public.tr_sections (nom, type, est_modele, categorie, description, contenu, portee, restaurants, section_position, reference, cote, ordre, cree_par, maj_par)
    values (left(s.nom || ' (copie)', 80), s.type, false, s.categorie, s.description, s.contenu, s.portee, s.restaurants, s.section_position, s.reference, s.cote, s.ordre, auth.uid(), auth.uid())
    returning * into copie;
    insert into public.tr_sections_versions (section_id, instantane, motif, cree_par) values (copie.id, public.tr__section_instantane(copie), 'copie de ' || s.id, auth.uid());
    s := copie;
  when 'restaurer' then
    select * into v from public.tr_sections_versions where id = p_version and section_id = p_id;
    if not found then raise exception 'Version introuvable.' using errcode = 'P0002'; end if;
    insert into public.tr_sections_versions (section_id, instantane, motif, cree_par) values (s.id, public.tr__section_instantane(s), 'avant restauration', auth.uid());
    update public.tr_sections set contenu = v.instantane->'contenu', nom = coalesce(v.instantane->>'nom', nom), section_position = coalesce(v.instantane->>'section_position', section_position),
      reference = v.instantane->>'reference', cote = coalesce(v.instantane->>'cote', cote), maj_le = now(), maj_par = auth.uid() where id = p_id returning * into s;
  when 'supprimer' then
    -- Une section publiée doit d'abord être désactivée ; la suppression garde une copie dans le journal.
    if s.statut = 'publiee' then raise exception 'Désactivez la section avant de la supprimer.' using errcode = 'P0001'; end if;
    perform public.tr_journaliser('section', 'suppression:' || s.id, public.tr__section_instantane(s), null);
    delete from public.tr_sections where id = p_id;
    return jsonb_build_object('ok', true, 'supprimee', p_id);
  else raise exception 'Action inconnue : %', p_action using errcode = '22023';
  end case;
  perform public.tr_journaliser('section', p_action || ':' || s.id, null, jsonb_build_object('nom', s.nom, 'statut', s.statut));
  return to_jsonb(s);
end $$;

create or replace function public.tr_admin_sections_lister(p_section uuid default null)
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if not public.tr_est_admin_plateforme() then raise exception 'Réservé à l''administration.' using errcode = '42501'; end if;
  if p_section is not null then
    return (select to_jsonb(s) || jsonb_build_object('versions', coalesce((select jsonb_agg(jsonb_build_object('id', v.id, 'motif', v.motif, 'cree_le', v.cree_le) order by v.id desc)
                                    from (select * from public.tr_sections_versions where section_id = s.id order by id desc limit 40) v), '[]'::jsonb),
                                  'noms_restaurants', coalesce((select jsonb_agg(jsonb_build_object('id', r.id, 'nom', r.name)) from public.restaurants r where r.id = any(s.restaurants)), '[]'::jsonb))
              from public.tr_sections s where s.id = p_section);
  end if;
  return coalesce((select jsonb_agg(to_jsonb(s) - 'contenu' - 'contenu_publie' || jsonb_build_object('a_brouillon', s.contenu_publie is distinct from s.contenu) order by s.est_modele, s.maj_le desc) from public.tr_sections s), '[]'::jsonb);
end $$;
revoke all on function public.tr_admin_section_enregistrer(uuid, jsonb), public.tr_admin_section_action(uuid, text, bigint), public.tr_admin_sections_lister(uuid) from public, anon;
grant execute on function public.tr_admin_section_enregistrer(uuid, jsonb), public.tr_admin_section_action(uuid, text, bigint), public.tr_admin_sections_lister(uuid) to authenticated;

-- =====================================================================
-- 5. Suppression définitive des thèmes (protégée, transactionnelle, restaurable)
-- =====================================================================
-- Copie complète gardée pour restauration et traçabilité.
create table if not exists public.tr_themes_supprimes (
  id bigint generated always as identity primary key,
  theme_id uuid not null, slug text, nom text,
  sauvegarde jsonb not null,            -- thème, commerce, versions, révisions, étiquettes, affectations
  restaurants_reaffectes jsonb not null default '[]'::jsonb,
  supprime_le timestamptz not null default now(), supprime_par uuid, restaure_le timestamptz
);
alter table public.tr_themes_supprimes enable row level security;
revoke all on public.tr_themes_supprimes from anon, authenticated;

-- Historiques d'un thème supprimé conservés intacts (traçabilité) : achats, événements et révisions gardent leur
-- identifiant de thème et de version, mais ne bloquent plus la suppression (leurs tables sont protégées contre toute
-- modification ; on retire seulement le lien d'intégrité, rien n'est réécrit). La copie dans tr_themes_supprimes garde le lien.
alter table public.tr_theme_achats add column if not exists theme_nom_archive text;
do $$
declare c record;
begin
  for c in select conrelid::regclass::text tbl, conname from pg_constraint
           where contype = 'f' and conrelid in ('public.tr_theme_achats'::regclass, 'public.tr_theme_evenements'::regclass, 'public.tr_theme_revisions'::regclass)
             and confrelid in ('public.tr_themes'::regclass, 'public.tr_theme_versions'::regclass) loop
    execute format('alter table %s drop constraint %I', c.tbl, c.conname);
  end loop;
end $$;

-- La règle « une version ne se supprime pas » reste vraie, sauf pendant une suppression définitive autorisée.
create or replace function public.tr__theme_version_figee()
returns trigger language plpgsql set search_path to 'public' as $function$
begin
  if tg_op = 'DELETE' then
    if current_setting('tr.suppression_theme', true) = old.theme_id::text then return old; end if;
    raise exception 'Une version de thème ne peut pas être supprimée.' using errcode = '42501';
  end if;
  if old.etat <> 'brouillon' and (new.definition is distinct from old.definition or new.css is distinct from old.css) then
    raise exception 'La version % est figée : créez une nouvelle version.', old.numero using errcode = '42501';
  end if;
  return new;
end $function$;

create or replace function public.tr__theme_protege(p_slug text, p_nom text) returns boolean language sql immutable as $$
  select lower(coalesce(p_slug, '')) in ('saveurs-de-dakar', 'teranga', 'baobab-nuit', 'atelier-minimal', 'corniche-moderne', 'ker-cafe', 'teranga-prestige', 'naya')
      or lower(coalesce(p_nom, '')) in ('baobab noir');
$$;

-- Analyse avant suppression (affichée dans la fenêtre de confirmation).
create or replace function public.tr_admin_theme_suppression_analyse(p_themes uuid[])
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if not public.tr_est_admin_plateforme() then raise exception 'Réservé à l''administration.' using errcode = '42501'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('id', t.id, 'nom', t.nom, 'slug', t.slug, 'statut', t.statut,
      'type_acces', c.type_acces, 'prix_fcfa', c.prix_fcfa, 'protege', public.tr__theme_protege(t.slug, t.nom),
      'versions', (select count(*) from tr_theme_versions v where v.theme_id = t.id),
      'achats_confirmes', (select count(*) from tr_theme_achats a where a.theme_id = t.id and a.statut = 'confirme'),
      'achats_en_attente', (select count(*) from tr_theme_achats a where a.theme_id = t.id and a.statut = 'en_attente'),
      'restaurants', coalesce((select jsonb_agg(jsonb_build_object('id', r.id, 'nom', r.name, 'slug', r.slug)) from tr_theme_affectations a join restaurants r on r.id = a.restaurant_id where a.theme_id = t.id), '[]'::jsonb),
      'remplacement', 'Apparence classique TerangaResto (toujours disponible, sans thème)') order by t.nom)
    from tr_themes t left join tr_theme_commerce c on c.theme_id = t.id where t.id = any(p_themes)), '[]'::jsonb);
end $$;

-- Suppression : tout ou rien. Restaurants concernés ramenés à l'apparence classique dans la même transaction.
create or replace function public.tr_admin_theme_supprimer(p_themes uuid[], p_confirmation text, p_inclure_proteges boolean default false)
returns jsonb language plpgsql security definer set search_path = public as $$
declare t public.tr_themes; attendu text; resultat jsonb := '[]'::jsonb; reaff jsonb; nb int := 0;
begin
  perform public.tr__theme_exiger_admin_ecriture();
  if p_themes is null or cardinality(p_themes) = 0 then raise exception 'Aucun thème sélectionné.' using errcode = '22023'; end if;
  if cardinality(p_themes) > 50 then raise exception '50 thèmes au plus par suppression.' using errcode = '22023'; end if;
  attendu := case when cardinality(p_themes) = 1 then 'supprimer definitivement' else 'supprimer definitivement ' || cardinality(p_themes) || ' themes' end;
  if lower(translate(regexp_replace(btrim(coalesce(p_confirmation, '')), '\s+', ' ', 'g'), 'éèêÉÈÊ', 'eeeeee')) <> attendu then
    raise exception 'Confirmation incorrecte : écrivez exactement « % ».', attendu using errcode = '22023';
  end if;
  for t in select * from public.tr_themes where id = any(p_themes) order by nom for update loop
    if public.tr__theme_protege(t.slug, t.nom) and not p_inclure_proteges then
      raise exception 'Le thème « % » est un thème historique protégé : cochez explicitement « inclure les thèmes protégés » pour le supprimer.', t.nom using errcode = '42501';
    end if;
    -- 1. Sauvegarde complète (restauration possible avec tr_admin_theme_restaurer_suppression).
    select coalesce(jsonb_agg(jsonb_build_object('restaurant_id', a.restaurant_id, 'nom', r.name, 'version_id', a.version_id, 'acces', a.acces)), '[]'::jsonb) into reaff
      from tr_theme_affectations a left join restaurants r on r.id = a.restaurant_id where a.theme_id = t.id;
    insert into public.tr_themes_supprimes (theme_id, slug, nom, sauvegarde, restaurants_reaffectes, supprime_par)
    values (t.id, t.slug, t.nom, jsonb_build_object(
      'theme', to_jsonb(t),
      'commerce', (select to_jsonb(c) from tr_theme_commerce c where c.theme_id = t.id),
      'versions', coalesce((select jsonb_agg(to_jsonb(v) order by v.numero) from tr_theme_versions v where v.theme_id = t.id), '[]'::jsonb),
            'etiquettes', coalesce((select jsonb_agg(to_jsonb(x)) from tr_theme_etiquettes_liens x where x.theme_id = t.id), '[]'::jsonb),
      'affectations', coalesce((select jsonb_agg(to_jsonb(x)) from tr_theme_affectations x where x.theme_id = t.id), '[]'::jsonb)), reaff, auth.uid());
    -- 2. Restaurants concernés : apparence classique (toujours valide), trace dans l'historique des affectations.
    insert into tr_theme_affectations_historique (restaurant_id, theme_id, version_id, action, acteur, details)
    select a.restaurant_id, a.theme_id, a.version_id, 'retrait_suppression_theme', auth.uid(), jsonb_build_object('theme', t.nom, 'remplacement', 'apparence_classique') from tr_theme_affectations a where a.theme_id = t.id;
    delete from tr_theme_affectations where theme_id = t.id;
    -- 3. Achats conservés (nom gardé), demandes non payées annulées.
    update tr_theme_achats set theme_nom_archive = t.nom, statut = case when statut = 'en_attente' then 'annule' else statut end where theme_id = t.id;
    -- Révisions, événements et achats restent en base (historique inaltérable).
    -- 4. Dépendances propres au thème.
    perform set_config('tr.suppression_theme', t.id::text, true);
    delete from tr_theme_etiquettes_liens where theme_id = t.id;
    delete from tr_theme_commerce where theme_id = t.id;
    update tr_themes set version_publiee_id = null, version_test_id = null where id = t.id;
    delete from tr_theme_versions where theme_id = t.id;
    delete from tr_themes where id = t.id;
    perform set_config('tr.suppression_theme', '', true);
    perform public.tr_journaliser('theme', 'suppression_definitive:' || t.slug, jsonb_build_object('nom', t.nom, 'statut', t.statut), jsonb_build_object('restaurants_reaffectes', reaff));
    resultat := resultat || jsonb_build_array(jsonb_build_object('id', t.id, 'nom', t.nom, 'restaurants_reaffectes', reaff));
    nb := nb + 1;
  end loop;
  if nb <> cardinality(p_themes) then raise exception 'Certains thèmes sélectionnés n''existent plus : rien n''a été supprimé.' using errcode = 'P0002'; end if;
  return jsonb_build_object('ok', true, 'supprimes', resultat);
end $$;

-- Restauration d'un thème supprimé (sans réaffecter les restaurants automatiquement).
create or replace function public.tr_admin_theme_restaurer_suppression(p_suppression bigint)
returns jsonb language plpgsql security definer set search_path = public as $$
declare s public.tr_themes_supprimes; th jsonb; v jsonb; pub bigint; tst bigint;
begin
  perform public.tr__theme_exiger_admin_ecriture();
  select * into s from public.tr_themes_supprimes where id = p_suppression for update;
  if not found or s.restaure_le is not null then raise exception 'Suppression introuvable ou déjà restaurée.' using errcode = 'P0002'; end if;
  if exists (select 1 from tr_themes where id = s.theme_id or slug = s.slug) then raise exception 'Un thème portant cet identifiant ou ce nom court existe déjà.' using errcode = '23505'; end if;
  th := s.sauvegarde->'theme'; pub := (th->>'version_publiee_id')::bigint; tst := (th->>'version_test_id')::bigint;
  insert into tr_themes select * from jsonb_populate_record(null::tr_themes, th - 'version_publiee_id' - 'version_test_id');
  for v in select * from jsonb_array_elements(s.sauvegarde->'versions') loop
    insert into tr_theme_versions overriding system value select * from jsonb_populate_record(null::tr_theme_versions, v);
  end loop;
  if s.sauvegarde->'commerce' is not null and s.sauvegarde->'commerce' <> 'null'::jsonb then
    insert into tr_theme_commerce select * from jsonb_populate_record(null::tr_theme_commerce, s.sauvegarde->'commerce');
  end if;
  insert into tr_theme_etiquettes_liens select * from jsonb_populate_recordset(null::tr_theme_etiquettes_liens, coalesce(s.sauvegarde->'etiquettes', '[]'::jsonb));
  update tr_themes set version_publiee_id = pub, version_test_id = tst where id = s.theme_id;
  update tr_themes_supprimes set restaure_le = now() where id = p_suppression;
  perform public.tr_journaliser('theme', 'restauration_suppression:' || s.slug, null, jsonb_build_object('suppression', p_suppression));
  return jsonb_build_object('ok', true, 'theme_id', s.theme_id, 'nom', s.nom);
end $$;

create or replace function public.tr_admin_themes_supprimes()
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if not public.tr_est_admin_plateforme() then raise exception 'Réservé à l''administration.' using errcode = '42501'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('id', id, 'nom', nom, 'slug', slug, 'supprime_le', supprime_le, 'restaure_le', restaure_le, 'restaurants_reaffectes', restaurants_reaffectes) order by id desc) from tr_themes_supprimes), '[]'::jsonb);
end $$;
revoke all on function public.tr_admin_theme_suppression_analyse(uuid[]), public.tr_admin_theme_supprimer(uuid[], text, boolean), public.tr_admin_theme_restaurer_suppression(bigint), public.tr_admin_themes_supprimes() from public, anon;
grant execute on function public.tr_admin_theme_suppression_analyse(uuid[]), public.tr_admin_theme_supprimer(uuid[], text, boolean), public.tr_admin_theme_restaurer_suppression(bigint), public.tr_admin_themes_supprimes() to authenticated;
