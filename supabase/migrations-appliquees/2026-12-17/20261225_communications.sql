-- =====================================================================================================
-- 2026-12-25 — COMMUNICATIONS : messages internes affichés dans les espaces gestionnaires des restaurants.
-- Indépendant de Notifications (Resend), Mail collectif (Gmail), Abonnements, Paiements, Accès privilégiés.
--  · tables tr_comm_* fermées (RLS sans politique) : tout passe par des fonctions qui revérifient le rôle ;
--  · administration : tr_exiger_admin_plateforme() ; restaurant : is_restaurant_staff(restaurant) ;
--  · destinataires figés à la publication (tr_comm_destinataires) ;
--  · messages normaux : croix, fermeture conservée par restaurant ; obligatoires : aucune fermeture possible ;
--  · échéances exécutées par le serveur (tr_comm_executer_echeances, tâche planifiée chaque minute) ;
--  · suspension (décision du 24/12) : site public hors ligne + espace verrouillé par le message ; abonnement,
--    paiements et données intacts ; la publication est rendue impossible pendant la suspension (garde) ;
--  · verrouillage activé par défaut ; désactivation : saisie exacte « DÉSACTIVER LE VERROUILLAGE » ;
--  · tout est journalisé (tr_comm_journal). Aucune donnée existante n'est modifiée par cette migration.
-- Retour arrière : 20261225_communications.retour.sql
-- =====================================================================================================

create table if not exists public.tr_comm_config (
  id smallint primary key default 1 check (id = 1),
  verrouillage_actif boolean not null default true,
  maj_le timestamptz not null default now(),
  maj_par uuid, maj_par_email text
);
insert into public.tr_comm_config (id) values (1) on conflict do nothing;

create table if not exists public.tr_comm_modeles (
  id uuid primary key default gen_random_uuid(),
  nom text not null check (char_length(nom) between 1 and 120),
  categorie text not null default 'perso',
  description text,
  modele jsonb not null,
  cree_par uuid, cree_par_email text, cree_le timestamptz not null default now(), maj_le timestamptz not null default now()
);

create table if not exists public.tr_comm_messages (
  id uuid primary key default gen_random_uuid(),
  nom text not null default 'Communication sans titre',
  categorie text,
  contenu jsonb not null default '{}'::jsonb,        -- blocs + styles (rendu commun admin / gestionnaire)
  position text not null default 'haut' check (position in ('haut','bas','centre','gauche','droite','plein_ecran','haut_bas')),
  format text not null default 'standard' check (format in ('bandeau','compact','standard','grand')),
  mode text not null default 'normal' check (mode in ('normal','obligatoire')),
  scenario text check (scenario is null or scenario in ('suspension','regularisation','intervention','blocage_temporaire','reactivation')),
  echeance timestamptz,
  action_echeance text not null default 'aucune' check (action_echeance in ('aucune','suspendre','lever_verrouillage','reactiver')),
  fin_au_terme boolean not null default false,       -- obligatoire : le message s'arrête à l'échéance
  action_executee_le timestamptz,
  ciblage jsonb not null default '{"type":"tous"}'::jsonb,
  statut text not null default 'brouillon' check (statut in ('brouillon','publie','desactive','archive')),
  debut timestamptz, fin timestamptz,
  nb_destinataires integer not null default 0,
  cree_par uuid, cree_par_email text, cree_le timestamptz not null default now(),
  maj_par uuid, maj_le timestamptz not null default now(),
  publie_par uuid, publie_le timestamptz,
  desactive_le timestamptz
);
create index if not exists tr_comm_messages_statut_idx on public.tr_comm_messages (statut, debut, fin);
create index if not exists tr_comm_messages_echeance_idx on public.tr_comm_messages (echeance) where action_executee_le is null and action_echeance <> 'aucune';

create table if not exists public.tr_comm_destinataires (
  message_id uuid not null references public.tr_comm_messages(id) on delete cascade,
  restaurant_id uuid not null references public.restaurants(id) on delete cascade,
  ajoute_le timestamptz not null default now(),
  verrou_leve_le timestamptz, verrou_leve_par uuid, verrou_leve_motif text,
  primary key (message_id, restaurant_id)
);
create index if not exists tr_comm_dest_resto_idx on public.tr_comm_destinataires (restaurant_id);

create table if not exists public.tr_comm_lectures (
  message_id uuid not null references public.tr_comm_messages(id) on delete cascade,
  restaurant_id uuid not null references public.restaurants(id) on delete cascade,
  premier_affichage timestamptz, dernier_affichage timestamptz, nb_affichages integer not null default 0,
  consulte_le timestamptz, nb_consultations integer not null default 0,
  ferme_le timestamptz, ferme_par uuid,
  primary key (message_id, restaurant_id)
);

create table if not exists public.tr_comm_suspensions (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references public.restaurants(id) on delete cascade,
  message_id uuid references public.tr_comm_messages(id) on delete set null,
  active boolean not null default true,
  publie_avant boolean not null default true,
  debut timestamptz not null default now(),
  motif text,
  leve_le timestamptz, leve_par uuid, leve_motif text
);
create unique index if not exists tr_comm_suspension_active_uidx on public.tr_comm_suspensions (restaurant_id) where active;

create table if not exists public.tr_comm_journal (
  id bigserial primary key,
  le timestamptz not null default now(),
  message_id uuid, restaurant_id uuid,
  action text not null,
  admin_id uuid, admin_email text,
  details jsonb
);
create index if not exists tr_comm_journal_le_idx on public.tr_comm_journal (le desc);
create index if not exists tr_comm_journal_msg_idx on public.tr_comm_journal (message_id, le desc);

-- Signal léger pour le temps réel : une seule ligne, incrémentée à chaque changement visible par les restaurants.
create table if not exists public.tr_comm_signal (id smallint primary key default 1 check (id = 1), version bigint not null default 0, maj_le timestamptz not null default now());
insert into public.tr_comm_signal (id) values (1) on conflict do nothing;

alter table public.tr_comm_config enable row level security;
alter table public.tr_comm_modeles enable row level security;
alter table public.tr_comm_messages enable row level security;
alter table public.tr_comm_destinataires enable row level security;
alter table public.tr_comm_lectures enable row level security;
alter table public.tr_comm_suspensions enable row level security;
alter table public.tr_comm_journal enable row level security;
alter table public.tr_comm_signal enable row level security;
revoke all on public.tr_comm_config, public.tr_comm_modeles, public.tr_comm_messages, public.tr_comm_destinataires,
  public.tr_comm_lectures, public.tr_comm_suspensions, public.tr_comm_journal, public.tr_comm_signal from public, anon, authenticated;
grant select on public.tr_comm_signal to authenticated;          -- numéro de version seulement (aucun contenu)
drop policy if exists tr_comm_signal_lecture on public.tr_comm_signal;
create policy tr_comm_signal_lecture on public.tr_comm_signal for select to authenticated using (true);
do $$ begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'tr_comm_signal') then
    execute 'alter publication supabase_realtime add table public.tr_comm_signal';
  end if;
end $$;

-- ---------------------------------------------------------------- utilitaires internes
create or replace function public.tr__comm_journal(p_action text, p_message uuid, p_restaurant uuid, p_details jsonb)
returns void language sql security definer set search_path = public as $$
  insert into public.tr_comm_journal (action, message_id, restaurant_id, admin_id, admin_email, details)
  values (p_action, p_message, p_restaurant, auth.uid(), (select lower(email) from auth.users where id = auth.uid()), p_details);
$$;
create or replace function public.tr__comm_signal() returns void language sql security definer set search_path = public as $$
  update public.tr_comm_signal set version = version + 1, maj_le = now() where id = 1;
$$;
-- État calculé d'un message (affiché à l'administration).
create or replace function public.tr__comm_etat(m public.tr_comm_messages) returns text language sql stable set search_path = public as $$
  select case when m.statut <> 'publie' then m.statut
              when m.debut is not null and m.debut > now() then 'programme'
              when m.fin is not null and m.fin <= now() then 'expire'
              when m.mode = 'obligatoire' and m.fin_au_terme and m.echeance is not null and m.echeance <= now() then 'expire'
              else 'actif' end;
$$;
-- Restaurants correspondant à un ciblage (tous / sélection / filtres). Colonnes lues en JSON : robuste au schéma.
create or replace function public.tr__comm_cibles(p_ciblage jsonb) returns setof uuid language plpgsql stable security definer set search_path = public as $$
declare t text := coalesce(p_ciblage->>'type', 'tous'); f jsonb := coalesce(p_ciblage->'filtres', '{}'::jsonb);
begin
  if t = 'selection' then
    return query select r.id from public.restaurants r where r.id in (select (jsonb_array_elements_text(coalesce(p_ciblage->'ids', '[]'::jsonb)))::uuid);
  elsif t = 'filtres' then
    return query select r.id from public.restaurants r
     where (jsonb_array_length(coalesce(f->'plans','[]')) = 0 or coalesce(r.plan,'free') in (select jsonb_array_elements_text(f->'plans')))
       and (jsonb_array_length(coalesce(f->'statuts','[]')) = 0 or coalesce(r.subscription_status,'') in (select jsonb_array_elements_text(f->'statuts')))
       and (jsonb_array_length(coalesce(f->'categories','[]')) = 0 or coalesce(to_jsonb(r)->>'type','') in (select jsonb_array_elements_text(f->'categories')))
       and (not coalesce((f->>'actifs')::boolean, false) or coalesce(public.is_restaurant_live(r.id), false))
       and (not coalesce((f->>'expires')::boolean, false) or not coalesce(public.is_restaurant_live(r.id), false))
       and (not coalesce((f->>'privilegies')::boolean, false) or exists (select 1 from public.tr_acces_privilegies a where a.restaurant_id = r.id and public.tr__acces_priv_statut(a) = 'actif'));
  else
    return query select r.id from public.restaurants r;
  end if;
end $$;

-- ---------------------------------------------------------------- administration : restaurants (ciblage)
create or replace function public.tr_comm_restaurants(p_ciblage jsonb default null, p_recherche text default null, p_limite integer default 200)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare q text := nullif(lower(btrim(coalesce(p_recherche, ''))), ''); res jsonb; n integer;
begin
  perform public.tr_exiger_admin_plateforme();
  with c as (select id from public.tr__comm_cibles(coalesce(p_ciblage, '{"type":"tous"}'::jsonb)) id),
  l as (
    select r.id, r.name nom, coalesce(r.slug,'') slug, lower(u.email) email, coalesce(r.plan,'free') plan, coalesce(r.subscription_status,'') abonnement,
           coalesce(r.is_published, false) publie, coalesce(public.is_restaurant_live(r.id), false) en_ligne, coalesce(to_jsonb(r)->>'type','') categorie,
           coalesce((select a.type_beneficiaire from public.tr_acces_privilegies a where a.restaurant_id = r.id and public.tr__acces_priv_statut(a) = 'actif' limit 1),
                    case when r.subscription_status = 'trialing' then 'essai' else 'standard' end) beneficiaire,
           exists (select 1 from public.tr_comm_suspensions s where s.restaurant_id = r.id and s.active) suspendu
      from public.restaurants r join c on c.id = r.id left join auth.users u on u.id = r.owner_id
     where q is null or lower(r.name) like '%'||q||'%' or lower(coalesce(r.slug,'')) like '%'||q||'%' or lower(coalesce(u.email,'')) like '%'||q||'%')
  select coalesce(max(t.total), 0)::int, coalesce(jsonb_agg(to_jsonb(t) - 'total' order by t.nom), '[]'::jsonb) into n, res
    from (select l.*, count(*) over () total from l order by l.nom limit greatest(1, least(coalesce(p_limite,200), 1000))) t;
  return jsonb_build_object('total', (select count(*) from public.tr__comm_cibles(coalesce(p_ciblage, '{"type":"tous"}'::jsonb))),
    'trouves', n, 'liste', res,
    'categories', (select coalesce(jsonb_agg(distinct to_jsonb(r)->>'type') filter (where coalesce(to_jsonb(r)->>'type','') <> ''), '[]'::jsonb) from public.restaurants r),
    'statuts', (select coalesce(jsonb_agg(distinct r.subscription_status) filter (where r.subscription_status is not null), '[]'::jsonb) from public.restaurants r));
end $$;

-- ---------------------------------------------------------------- administration : messages
create or replace function public.tr_comm_enregistrer(p_id uuid, p_message jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare d jsonb := coalesce(p_message, '{}'::jsonb); m public.tr_comm_messages; avant public.tr_comm_messages; nouveau boolean := p_id is null;
  champs text[] := array[]::text[];
begin
  perform public.tr_exiger_admin_plateforme();
  if pg_column_size(d) > 200000 then raise exception 'Message trop volumineux.' using errcode = '22023'; end if;
  if not nouveau then
    select * into avant from public.tr_comm_messages where id = p_id for update;
    if not found then raise exception 'Communication introuvable.' using errcode = 'P0002'; end if;
    if avant.statut = 'archive' then raise exception 'Communication archivée : dupliquez-la pour la réutiliser.' using errcode = '22023'; end if;
    if avant.statut in ('publie','desactive') and d ? 'ciblage' and d->'ciblage' is distinct from avant.ciblage then
      raise exception 'Les destinataires d''une communication publiée sont figés : dupliquez-la pour changer les destinataires.' using errcode = '22023'; end if;
  end if;
  if d ? 'mode' and d->>'mode' = 'obligatoire' and d ? 'action_echeance' and d->>'action_echeance' <> 'aucune' and nullif(d->>'echeance','') is null then
    raise exception 'Une action programmée exige une date et une heure d''échéance.' using errcode = '22023'; end if;
  if nouveau then
    insert into public.tr_comm_messages (cree_par, cree_par_email) values (auth.uid(), (select lower(email) from auth.users where id = auth.uid())) returning * into avant;
  end if;
  update public.tr_comm_messages set
    nom = coalesce(nullif(left(btrim(d->>'nom'), 160), ''), nom),
    categorie = case when d ? 'categorie' then nullif(left(d->>'categorie', 60), '') else categorie end,
    contenu = coalesce(d->'contenu', contenu),
    position = coalesce(d->>'position', position), format = coalesce(d->>'format', format), mode = coalesce(d->>'mode', mode),
    scenario = case when d ? 'scenario' then nullif(d->>'scenario', '') else scenario end,
    echeance = case when d ? 'echeance' then nullif(d->>'echeance', '')::timestamptz else echeance end,
    action_echeance = coalesce(nullif(d->>'action_echeance', ''), action_echeance),
    fin_au_terme = coalesce((d->>'fin_au_terme')::boolean, fin_au_terme),
    ciblage = case when d ? 'ciblage' and statut = 'brouillon' then d->'ciblage' else ciblage end,
    debut = case when d ? 'debut' then nullif(d->>'debut', '')::timestamptz else debut end,
    fin = case when d ? 'fin' then nullif(d->>'fin', '')::timestamptz else fin end,
    action_executee_le = case when d ? 'echeance' and nullif(d->>'echeance','')::timestamptz is distinct from echeance then null else action_executee_le end,
    maj_par = auth.uid(), maj_le = now()
  where id = avant.id returning * into m;
  if m.mode = 'normal' then update public.tr_comm_messages set scenario = null, action_echeance = 'aucune', fin_au_terme = false where id = m.id returning * into m; end if;
  if m.fin is not null and m.debut is not null and m.fin <= m.debut then raise exception 'La date de fin doit suivre la date de publication.' using errcode = '22023'; end if;
  if not nouveau then
    if avant.contenu is distinct from m.contenu then champs := champs || 'apparence/contenu'; end if;
    if avant.position is distinct from m.position or avant.format is distinct from m.format then champs := champs || 'position/format'; end if;
    if avant.mode is distinct from m.mode or avant.echeance is distinct from m.echeance or avant.action_echeance is distinct from m.action_echeance or avant.scenario is distinct from m.scenario then champs := champs || 'mode/échéance'; end if;
    if avant.debut is distinct from m.debut or avant.fin is distinct from m.fin then champs := champs || 'dates'; end if;
    if avant.ciblage is distinct from m.ciblage then champs := champs || 'destinataires'; end if;
  end if;
  perform public.tr__comm_journal(case when nouveau then 'creation' else 'modification' end, m.id, null,
    jsonb_build_object('nom', m.nom, 'champs', to_jsonb(champs), 'statut', m.statut));
  if m.statut = 'publie' and cardinality(champs) > 0 then perform public.tr__comm_signal(); end if;
  return to_jsonb(m) || jsonb_build_object('etat', public.tr__comm_etat(m));
end $$;

create or replace function public.tr_comm_publier(p_id uuid, p_confirmation boolean default false) returns jsonb
language plpgsql security definer set search_path = public as $$
declare m public.tr_comm_messages; n integer;
begin
  perform public.tr_exiger_admin_plateforme();
  select * into m from public.tr_comm_messages where id = p_id for update;
  if not found then raise exception 'Communication introuvable.' using errcode = 'P0002'; end if;
  if m.statut <> 'brouillon' then raise exception 'Seul un brouillon peut être publié (état : %).', m.statut using errcode = '22023'; end if;
  if coalesce(m.ciblage->>'type','tous') = 'tous' and not coalesce(p_confirmation, false) then
    raise exception 'Diffusion à tous les restaurants : confirmation explicite requise.' using errcode = '22023'; end if;
  if m.mode = 'obligatoire' and m.action_echeance <> 'aucune' and m.echeance is null then raise exception 'Action programmée sans échéance.' using errcode = '22023'; end if;
  insert into public.tr_comm_destinataires (message_id, restaurant_id) select m.id, c from public.tr__comm_cibles(m.ciblage) c on conflict do nothing;
  get diagnostics n = row_count;
  if n = 0 then raise exception 'Aucun restaurant ne correspond aux destinataires choisis.' using errcode = '22023'; end if;
  update public.tr_comm_messages set statut = 'publie', debut = coalesce(debut, now()), publie_par = auth.uid(), publie_le = now(), nb_destinataires = n, maj_le = now()
   where id = m.id returning * into m;
  perform public.tr__comm_journal('publication', m.id, null, jsonb_build_object('destinataires', n, 'ciblage', m.ciblage, 'debut', m.debut, 'fin', m.fin, 'mode', m.mode,
    'restaurants', (select jsonb_agg(restaurant_id) from public.tr_comm_destinataires where message_id = m.id)));
  if m.mode = 'obligatoire' then perform public.tr__comm_journal('verrouillage', m.id, null, jsonb_build_object('destinataires', n, 'echeance', m.echeance, 'action', m.action_echeance)); end if;
  perform public.tr__comm_signal();
  return to_jsonb(m) || jsonb_build_object('etat', public.tr__comm_etat(m));
end $$;

create or replace function public.tr_comm_changer_etat(p_id uuid, p_action text, p_motif text default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare m public.tr_comm_messages;
begin
  perform public.tr_exiger_admin_plateforme();
  select * into m from public.tr_comm_messages where id = p_id for update;
  if not found then raise exception 'Communication introuvable.' using errcode = 'P0002'; end if;
  if p_action = 'desactiver' then
    if m.statut <> 'publie' then raise exception 'Seule une communication publiée peut être désactivée.' using errcode = '22023'; end if;
    update public.tr_comm_messages set statut = 'desactive', desactive_le = now(), maj_le = now(), maj_par = auth.uid() where id = p_id returning * into m;
  elsif p_action = 'reactiver' then
    if m.statut <> 'desactive' then raise exception 'Seule une communication désactivée peut être réactivée.' using errcode = '22023'; end if;
    update public.tr_comm_messages set statut = 'publie', desactive_le = null, maj_le = now(), maj_par = auth.uid() where id = p_id returning * into m;
  elsif p_action = 'archiver' then
    if m.statut = 'publie' then raise exception 'Désactivez la communication avant de l''archiver.' using errcode = '22023'; end if;
    update public.tr_comm_messages set statut = 'archive', maj_le = now(), maj_par = auth.uid() where id = p_id returning * into m;
  else raise exception 'Action inconnue.' using errcode = '22023'; end if;
  perform public.tr__comm_journal(p_action, p_id, null, jsonb_build_object('motif', nullif(left(btrim(coalesce(p_motif,'')), 500), '')));
  perform public.tr__comm_signal();
  return to_jsonb(m) || jsonb_build_object('etat', public.tr__comm_etat(m));
end $$;

create or replace function public.tr_comm_dupliquer(p_id uuid) returns jsonb language plpgsql security definer set search_path = public as $$
declare m public.tr_comm_messages; n public.tr_comm_messages;
begin
  perform public.tr_exiger_admin_plateforme();
  select * into m from public.tr_comm_messages where id = p_id; if not found then raise exception 'Communication introuvable.' using errcode = 'P0002'; end if;
  insert into public.tr_comm_messages (nom, categorie, contenu, position, format, mode, scenario, echeance, action_echeance, fin_au_terme, ciblage, cree_par, cree_par_email)
  values (left(m.nom || ' (copie)', 160), m.categorie, m.contenu, m.position, m.format, m.mode, m.scenario, null, m.action_echeance, m.fin_au_terme, m.ciblage,
          auth.uid(), (select lower(email) from auth.users where id = auth.uid())) returning * into n;
  perform public.tr__comm_journal('duplication', n.id, null, jsonb_build_object('source', p_id));
  return to_jsonb(n) || jsonb_build_object('etat', public.tr__comm_etat(n));
end $$;

-- Levée d'un verrouillage : pour un restaurant ou pour tous les destinataires. Explicite et journalisée.
create or replace function public.tr_comm_lever_verrou(p_id uuid, p_restaurant uuid default null, p_motif text default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare n integer;
begin
  perform public.tr_exiger_admin_plateforme();
  if not exists (select 1 from public.tr_comm_messages where id = p_id and mode = 'obligatoire') then raise exception 'Message obligatoire introuvable.' using errcode = 'P0002'; end if;
  update public.tr_comm_destinataires set verrou_leve_le = now(), verrou_leve_par = auth.uid(), verrou_leve_motif = nullif(left(btrim(coalesce(p_motif,'')), 500), '')
   where message_id = p_id and verrou_leve_le is null and (p_restaurant is null or restaurant_id = p_restaurant);
  get diagnostics n = row_count;
  perform public.tr__comm_journal('levee_verrouillage', p_id, p_restaurant, jsonb_build_object('restaurants', n, 'motif', p_motif));
  perform public.tr__comm_signal();
  return jsonb_build_object('ok', true, 'leves', n);
end $$;

-- ---------------------------------------------------------------- suspension réelle (opérations distinctes de l'affichage)
create or replace function public.tr__comm_suspendre(p_restaurant uuid, p_message uuid, p_motif text) returns boolean
language plpgsql security definer set search_path = public as $$
declare pub boolean;
begin
  if exists (select 1 from public.tr_comm_suspensions where restaurant_id = p_restaurant and active) then return false; end if;
  select coalesce(is_published, false) into pub from public.restaurants where id = p_restaurant for update;
  if not found then return false; end if;
  insert into public.tr_comm_suspensions (restaurant_id, message_id, publie_avant, motif) values (p_restaurant, p_message, pub, p_motif);
  perform set_config('tr.comm_systeme', '1', true);
  update public.restaurants set is_published = false where id = p_restaurant;   -- site public hors ligne ; aucune donnée supprimée
  perform set_config('tr.comm_systeme', '', true);
  perform public.tr__comm_journal('suspension', p_message, p_restaurant, jsonb_build_object('motif', p_motif, 'etait_publie', pub));
  return true;
end $$;
create or replace function public.tr__comm_reactiver(p_restaurant uuid, p_message uuid, p_motif text) returns boolean
language plpgsql security definer set search_path = public as $$
declare s public.tr_comm_suspensions;
begin
  select * into s from public.tr_comm_suspensions where restaurant_id = p_restaurant and active for update;
  if not found then return false; end if;
  update public.tr_comm_suspensions set active = false, leve_le = now(), leve_par = auth.uid(), leve_motif = p_motif where id = s.id;
  perform set_config('tr.comm_systeme', '1', true);
  if s.publie_avant then update public.restaurants set is_published = true where id = p_restaurant; end if;   -- état d'avant la suspension
  perform set_config('tr.comm_systeme', '', true);
  perform public.tr__comm_journal('reactivation', p_message, p_restaurant, jsonb_build_object('motif', p_motif, 'republie', s.publie_avant));
  return true;
end $$;
revoke all on function public.tr__comm_suspendre(uuid, uuid, text), public.tr__comm_reactiver(uuid, uuid, text) from public, anon, authenticated;

-- Garde : pendant une suspension, aucune remise en ligne hors réactivation administrative (pas d'erreur : un autre
-- traitement, comme un paiement, n'est jamais interrompu ; la publication reste simplement désactivée).
create or replace function public.tr__comm_garde_publication() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.is_published is true and old.is_published is distinct from true and coalesce(current_setting('tr.comm_systeme', true), '') <> '1'
     and exists (select 1 from public.tr_comm_suspensions s where s.restaurant_id = new.id and s.active) then
    new.is_published := false;
  end if;
  return new;
end $$;
drop trigger if exists tr_comm_garde_publication on public.restaurants;
create trigger tr_comm_garde_publication before update of is_published on public.restaurants for each row execute function public.tr__comm_garde_publication();

create or replace function public.tr_comm_suspension(p_restaurant uuid, p_action text, p_motif text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare ok boolean;
begin
  perform public.tr_exiger_admin_plateforme();
  if char_length(btrim(coalesce(p_motif,''))) < 3 then raise exception 'Indiquez le motif de la décision.' using errcode = '22023'; end if;
  if p_action = 'suspendre' then ok := public.tr__comm_suspendre(p_restaurant, null, btrim(p_motif));
  elsif p_action = 'reactiver' then ok := public.tr__comm_reactiver(p_restaurant, null, btrim(p_motif));
  else raise exception 'Action inconnue.' using errcode = '22023'; end if;
  perform public.tr__comm_signal();
  return jsonb_build_object('ok', ok);
end $$;

-- Exécution des échéances (tâche planifiée chaque minute ; peut aussi être appelée par l'administration).
create or replace function public.tr_comm_executer_echeances() returns jsonb language plpgsql security definer set search_path = public as $$
declare m public.tr_comm_messages; d record; n integer := 0; total integer := 0;
begin
  if auth.uid() is not null then perform public.tr_exiger_admin_plateforme(); end if;
  for m in select * from public.tr_comm_messages where statut = 'publie' and mode = 'obligatoire' and action_echeance <> 'aucune'
           and action_executee_le is null and echeance is not null and echeance <= now() order by echeance for update skip locked loop
    n := 0;
    for d in select restaurant_id from public.tr_comm_destinataires where message_id = m.id and verrou_leve_le is null loop
      if m.action_echeance = 'suspendre' then if public.tr__comm_suspendre(d.restaurant_id, m.id, 'Échéance : ' || m.nom) then n := n + 1; end if;
      elsif m.action_echeance = 'reactiver' then if public.tr__comm_reactiver(d.restaurant_id, m.id, 'Échéance : ' || m.nom) then n := n + 1; end if;
      elsif m.action_echeance = 'lever_verrouillage' then
        update public.tr_comm_destinataires set verrou_leve_le = now(), verrou_leve_motif = 'Échéance atteinte' where message_id = m.id and restaurant_id = d.restaurant_id; n := n + 1;
      end if;
    end loop;
    update public.tr_comm_messages set action_executee_le = now() where id = m.id;
    perform public.tr__comm_journal('action_echeance', m.id, null, jsonb_build_object('action', m.action_echeance, 'restaurants', n, 'echeance', m.echeance));
    total := total + 1;
  end loop;
  if total > 0 then perform public.tr__comm_signal(); end if;
  return jsonb_build_object('ok', true, 'messages', total);
end $$;

-- ---------------------------------------------------------------- administration : lecture, statistiques, historique
create or replace function public.tr_comm_liste(p_filtre jsonb default '{}'::jsonb) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare f jsonb := coalesce(p_filtre, '{}'::jsonb);
begin
  perform public.tr_exiger_admin_plateforme();
  return coalesce((select jsonb_agg(x order by x->>'maj_le' desc) from (
    select to_jsonb(m) - 'contenu' || jsonb_build_object('etat', public.tr__comm_etat(m), 'contenu', m.contenu,
      'affiches', (select count(*) from public.tr_comm_lectures l where l.message_id = m.id and l.premier_affichage is not null),
      'consultes', (select count(*) from public.tr_comm_lectures l where l.message_id = m.id and l.consulte_le is not null),
      'fermes', (select count(*) from public.tr_comm_lectures l where l.message_id = m.id and l.ferme_le is not null),
      'verrous_actifs', case when m.mode = 'obligatoire' then (select count(*) from public.tr_comm_destinataires d where d.message_id = m.id and d.verrou_leve_le is null) else 0 end) x
      from public.tr_comm_messages m
     where (coalesce(f->>'etat','') = '' or public.tr__comm_etat(m) = f->>'etat')
       and (coalesce(f->>'mode','') = '' or m.mode = f->>'mode')
       and (coalesce(f->>'recherche','') = '' or lower(m.nom) like '%'||lower(f->>'recherche')||'%')
     order by m.maj_le desc limit 300) s), '[]'::jsonb);
end $$;

create or replace function public.tr_comm_lire(p_id uuid) returns jsonb language plpgsql stable security definer set search_path = public as $$
declare m public.tr_comm_messages;
begin
  perform public.tr_exiger_admin_plateforme();
  select * into m from public.tr_comm_messages where id = p_id; if not found then raise exception 'Communication introuvable.' using errcode = 'P0002'; end if;
  return to_jsonb(m) || jsonb_build_object('etat', public.tr__comm_etat(m),
    'destinataires', coalesce((select jsonb_agg(jsonb_build_object('restaurant_id', d.restaurant_id, 'nom', r.name, 'verrou_leve_le', d.verrou_leve_le,
        'affiche', l.premier_affichage, 'nb', coalesce(l.nb_affichages,0), 'consulte', l.consulte_le, 'ferme', l.ferme_le,
        'suspendu', exists (select 1 from public.tr_comm_suspensions s where s.restaurant_id = d.restaurant_id and s.active)) order by r.name)
      from public.tr_comm_destinataires d join public.restaurants r on r.id = d.restaurant_id left join public.tr_comm_lectures l on l.message_id = d.message_id and l.restaurant_id = d.restaurant_id
      where d.message_id = m.id), '[]'::jsonb),
    'journal', coalesce((select jsonb_agg(to_jsonb(j) order by j.le desc) from (select * from public.tr_comm_journal where message_id = m.id order by le desc limit 200) j), '[]'::jsonb));
end $$;

create or replace function public.tr_comm_tableau(p_du timestamptz default null, p_au timestamptz default null, p_message uuid default null) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare du timestamptz := coalesce(p_du, '-infinity'); au timestamptz := coalesce(p_au, 'infinity');
begin
  perform public.tr_exiger_admin_plateforme();
  return jsonb_build_object(
    'creees', (select count(*) from public.tr_comm_messages m where m.cree_le between du and au and (p_message is null or m.id = p_message)),
    'publiees', (select count(*) from public.tr_comm_messages m where m.publie_le between du and au and (p_message is null or m.id = p_message)),
    'actives', (select count(*) from public.tr_comm_messages m where public.tr__comm_etat(m) = 'actif' and (p_message is null or m.id = p_message)),
    'programmees', (select count(*) from public.tr_comm_messages m where public.tr__comm_etat(m) = 'programme' and (p_message is null or m.id = p_message)),
    'expirees', (select count(*) from public.tr_comm_messages m where public.tr__comm_etat(m) = 'expire' and (p_message is null or m.id = p_message)),
    'obligatoires', (select count(*) from public.tr_comm_messages m where m.mode = 'obligatoire' and m.statut = 'publie' and (p_message is null or m.id = p_message)),
    'restaurants_cibles', (select count(distinct d.restaurant_id) from public.tr_comm_destinataires d join public.tr_comm_messages m on m.id = d.message_id where m.publie_le between du and au and (p_message is null or m.id = p_message)),
    'affiches', (select count(*) from public.tr_comm_lectures l where l.premier_affichage between du and au and (p_message is null or l.message_id = p_message)),
    'vues', (select coalesce(sum(l.nb_affichages),0) from public.tr_comm_lectures l where l.dernier_affichage between du and au and (p_message is null or l.message_id = p_message)),
    'consultations', (select count(*) from public.tr_comm_lectures l where l.consulte_le between du and au and (p_message is null or l.message_id = p_message)),
    'fermetures', (select count(*) from public.tr_comm_lectures l where l.ferme_le between du and au and (p_message is null or l.message_id = p_message)),
    'verrous_actifs', (select count(*) from public.tr_comm_destinataires d join public.tr_comm_messages m on m.id = d.message_id
        where m.mode = 'obligatoire' and public.tr__comm_etat(m) = 'actif' and d.verrou_leve_le is null and (p_message is null or m.id = p_message)),
    'suspensions_actives', (select count(*) from public.tr_comm_suspensions where active),
    'verrouillage_actif', (select verrouillage_actif from public.tr_comm_config where id = 1),
    'prochaines_echeances', coalesce((select jsonb_agg(jsonb_build_object('id', m.id, 'nom', m.nom, 'echeance', m.echeance, 'action', m.action_echeance, 'destinataires', m.nb_destinataires) order by m.echeance)
        from public.tr_comm_messages m where m.statut = 'publie' and m.action_executee_le is null and m.action_echeance <> 'aucune' and m.echeance > now()), '[]'::jsonb),
    'suspensions', coalesce((select jsonb_agg(jsonb_build_object('restaurant_id', s.restaurant_id, 'nom', r.name, 'debut', s.debut, 'motif', s.motif) order by s.debut desc)
        from public.tr_comm_suspensions s join public.restaurants r on r.id = s.restaurant_id where s.active), '[]'::jsonb));
end $$;

create or replace function public.tr_comm_historique(p_filtre jsonb default '{}'::jsonb) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare f jsonb := coalesce(p_filtre, '{}'::jsonb);
begin
  perform public.tr_exiger_admin_plateforme();
  return coalesce((select jsonb_agg(x order by (x->>'le') desc) from (
    select to_jsonb(j) || jsonb_build_object('message_nom', m.nom, 'restaurant_nom', r.name) x
      from public.tr_comm_journal j left join public.tr_comm_messages m on m.id = j.message_id left join public.restaurants r on r.id = j.restaurant_id
     where (coalesce(f->>'action','') = '' or j.action = f->>'action')
       and (nullif(f->>'message','') is null or j.message_id = (f->>'message')::uuid)
       and (nullif(f->>'du','') is null or j.le >= (f->>'du')::timestamptz) and (nullif(f->>'au','') is null or j.le <= (f->>'au')::timestamptz)
     order by j.le desc limit greatest(1, least(coalesce((f->>'limite')::int, 300), 1000))) s), '[]'::jsonb);
end $$;

-- ---------------------------------------------------------------- configuration du verrouillage
create or replace function public.tr_comm_config_lire() returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  perform public.tr_exiger_admin_plateforme();
  return (select to_jsonb(c) from public.tr_comm_config c where id = 1) || jsonb_build_object(
    'historique', coalesce((select jsonb_agg(to_jsonb(j) order by j.le desc) from (select * from public.tr_comm_journal where action in ('verrouillage_global_active','verrouillage_global_desactive') order by le desc limit 50) j), '[]'::jsonb));
end $$;
create or replace function public.tr_comm_config_maj(p_verrouillage boolean, p_confirmation text default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare c public.tr_comm_config;
begin
  perform public.tr_exiger_admin_plateforme();
  select * into c from public.tr_comm_config where id = 1 for update;
  if c.verrouillage_actif = p_verrouillage then return to_jsonb(c); end if;
  if p_verrouillage is false and coalesce(btrim(p_confirmation), '') <> 'DÉSACTIVER LE VERROUILLAGE' then
    raise exception 'Confirmation incorrecte : saisissez exactement « DÉSACTIVER LE VERROUILLAGE ».' using errcode = '22023'; end if;
  update public.tr_comm_config set verrouillage_actif = p_verrouillage, maj_le = now(), maj_par = auth.uid(), maj_par_email = (select lower(email) from auth.users where id = auth.uid())
   where id = 1 returning * into c;
  perform public.tr__comm_journal(case when p_verrouillage then 'verrouillage_global_active' else 'verrouillage_global_desactive' end, null, null,
    jsonb_build_object('verrous_en_cours', (select count(*) from public.tr_comm_destinataires d join public.tr_comm_messages m on m.id = d.message_id where m.mode = 'obligatoire' and m.statut = 'publie' and d.verrou_leve_le is null)));
  perform public.tr__comm_signal();
  return to_jsonb(c);
end $$;

-- ---------------------------------------------------------------- bibliothèque personnelle
create or replace function public.tr_comm_modeles_liste() returns jsonb language plpgsql stable security definer set search_path = public as $$
begin perform public.tr_exiger_admin_plateforme();
  return coalesce((select jsonb_agg(to_jsonb(m) order by m.maj_le desc) from public.tr_comm_modeles m), '[]'::jsonb); end $$;
create or replace function public.tr_comm_modele_enregistrer(p_id uuid, p_nom text, p_categorie text, p_description text, p_modele jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare m public.tr_comm_modeles;
begin
  perform public.tr_exiger_admin_plateforme();
  if char_length(btrim(coalesce(p_nom,''))) < 1 then raise exception 'Donnez un nom au modèle.' using errcode = '22023'; end if;
  if p_modele is null or pg_column_size(p_modele) > 200000 then raise exception 'Modèle invalide.' using errcode = '22023'; end if;
  if p_id is null then
    insert into public.tr_comm_modeles (nom, categorie, description, modele, cree_par, cree_par_email)
    values (left(btrim(p_nom),120), coalesce(nullif(p_categorie,''),'perso'), left(p_description, 500), p_modele, auth.uid(), (select lower(email) from auth.users where id = auth.uid())) returning * into m;
  else
    update public.tr_comm_modeles set nom = left(btrim(p_nom),120), categorie = coalesce(nullif(p_categorie,''),categorie), description = left(p_description,500), modele = p_modele, maj_le = now()
     where id = p_id returning * into m;
    if not found then raise exception 'Modèle introuvable.' using errcode = 'P0002'; end if;
  end if;
  perform public.tr__comm_journal('modele_enregistre', null, null, jsonb_build_object('modele', m.id, 'nom', m.nom));
  return to_jsonb(m);
end $$;
create or replace function public.tr_comm_modele_supprimer(p_id uuid) returns jsonb language plpgsql security definer set search_path = public as $$
declare n text;
begin
  perform public.tr_exiger_admin_plateforme();
  delete from public.tr_comm_modeles where id = p_id returning nom into n;
  if n is null then raise exception 'Modèle introuvable.' using errcode = 'P0002'; end if;
  perform public.tr__comm_journal('modele_supprime', null, null, jsonb_build_object('modele', p_id, 'nom', n));
  return jsonb_build_object('ok', true);
end $$;

-- ---------------------------------------------------------------- espace gestionnaire (restaurant)
-- Messages à afficher pour CE restaurant (équipe vérifiée) + heure serveur (compte à rebours) + prochain changement.
create or replace function public.tr_comm_mes_messages(p_restaurant uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare verrou boolean;
begin
  if auth.uid() is null or not public.is_restaurant_staff(p_restaurant) then raise exception 'Accès refusé.' using errcode = '42501'; end if;
  select verrouillage_actif into verrou from public.tr_comm_config where id = 1;
  return jsonb_build_object('maintenant', now(), 'verrouillage_actif', coalesce(verrou, true),
    'suspension', (select jsonb_build_object('debut', s.debut) from public.tr_comm_suspensions s where s.restaurant_id = p_restaurant and s.active),
    'messages', coalesce((select jsonb_agg(jsonb_build_object('id', m.id, 'contenu', m.contenu, 'position', m.position, 'format', m.format, 'mode', m.mode,
        'scenario', m.scenario, 'echeance', m.echeance, 'action_echeance', m.action_echeance, 'action_executee', m.action_executee_le is not null, 'fin', m.fin) order by m.mode desc, m.publie_le)
      from public.tr_comm_messages m join public.tr_comm_destinataires d on d.message_id = m.id and d.restaurant_id = p_restaurant
      left join public.tr_comm_lectures l on l.message_id = m.id and l.restaurant_id = p_restaurant
      where public.tr__comm_etat(m) = 'actif'
        and (m.mode = 'normal' and l.ferme_le is null or m.mode = 'obligatoire' and d.verrou_leve_le is null)), '[]'::jsonb),
    'prochain', (select min(t) from (
        select m.debut t from public.tr_comm_messages m join public.tr_comm_destinataires d on d.message_id = m.id and d.restaurant_id = p_restaurant where m.statut = 'publie' and m.debut > now()
        union all select m.fin from public.tr_comm_messages m join public.tr_comm_destinataires d on d.message_id = m.id and d.restaurant_id = p_restaurant where m.statut = 'publie' and m.fin > now()
        union all select m.echeance + interval '70 seconds' from public.tr_comm_messages m join public.tr_comm_destinataires d on d.message_id = m.id and d.restaurant_id = p_restaurant
          where m.statut = 'publie' and m.mode = 'obligatoire' and m.echeance + interval '70 seconds' > now()) x));
end $$;

create or replace function public.tr_comm_signaler(p_restaurant uuid, p_evenement text, p_messages uuid[]) returns jsonb
language plpgsql security definer set search_path = public as $$
declare n integer := 0; mm public.tr_comm_messages;
begin
  if auth.uid() is null or not public.is_restaurant_staff(p_restaurant) then raise exception 'Accès refusé.' using errcode = '42501'; end if;
  if p_evenement not in ('affichage','consultation','fermeture') or coalesce(cardinality(p_messages),0) = 0 or cardinality(p_messages) > 20 then raise exception 'Demande invalide.' using errcode = '22023'; end if;
  if p_evenement = 'fermeture' then
    select * into mm from public.tr_comm_messages where id = p_messages[1];
    if not found or mm.mode <> 'normal' then raise exception 'Ce message ne peut pas être fermé.' using errcode = '42501'; end if;
  end if;
  insert into public.tr_comm_lectures as l (message_id, restaurant_id, premier_affichage, dernier_affichage, nb_affichages, consulte_le, nb_consultations, ferme_le, ferme_par)
  select x, p_restaurant,
         case when p_evenement = 'affichage' then now() end, case when p_evenement = 'affichage' then now() end, case when p_evenement = 'affichage' then 1 else 0 end,
         case when p_evenement = 'consultation' then now() end, case when p_evenement = 'consultation' then 1 else 0 end,
         case when p_evenement = 'fermeture' then now() end, case when p_evenement = 'fermeture' then auth.uid() end
    from unnest(p_messages) x
   where exists (select 1 from public.tr_comm_destinataires d where d.message_id = x and d.restaurant_id = p_restaurant)
  on conflict (message_id, restaurant_id) do update set
    premier_affichage = coalesce(l.premier_affichage, excluded.premier_affichage),
    dernier_affichage = coalesce(excluded.dernier_affichage, l.dernier_affichage),
    nb_affichages = l.nb_affichages + excluded.nb_affichages,
    consulte_le = coalesce(l.consulte_le, excluded.consulte_le), nb_consultations = l.nb_consultations + excluded.nb_consultations,
    ferme_le = coalesce(l.ferme_le, excluded.ferme_le), ferme_par = coalesce(l.ferme_par, excluded.ferme_par);
  get diagnostics n = row_count;
  if p_evenement = 'fermeture' and n > 0 then perform public.tr__comm_journal('fermeture', p_messages[1], p_restaurant, null); end if;
  return jsonb_build_object('ok', true, 'n', n);
end $$;

-- ---------------------------------------------------------------- droits
revoke all on function public.tr__comm_journal(text, uuid, uuid, jsonb), public.tr__comm_signal(), public.tr__comm_cibles(jsonb), public.tr__comm_garde_publication() from public, anon, authenticated;
revoke all on function public.tr_comm_restaurants(jsonb, text, integer), public.tr_comm_enregistrer(uuid, jsonb), public.tr_comm_publier(uuid, boolean),
  public.tr_comm_changer_etat(uuid, text, text), public.tr_comm_dupliquer(uuid), public.tr_comm_lever_verrou(uuid, uuid, text), public.tr_comm_suspension(uuid, text, text),
  public.tr_comm_executer_echeances(), public.tr_comm_liste(jsonb), public.tr_comm_lire(uuid), public.tr_comm_tableau(timestamptz, timestamptz, uuid), public.tr_comm_historique(jsonb),
  public.tr_comm_config_lire(), public.tr_comm_config_maj(boolean, text), public.tr_comm_modeles_liste(), public.tr_comm_modele_enregistrer(uuid, text, text, text, jsonb),
  public.tr_comm_modele_supprimer(uuid), public.tr_comm_mes_messages(uuid), public.tr_comm_signaler(uuid, text, uuid[]) from public, anon;
grant execute on function public.tr_comm_restaurants(jsonb, text, integer), public.tr_comm_enregistrer(uuid, jsonb), public.tr_comm_publier(uuid, boolean),
  public.tr_comm_changer_etat(uuid, text, text), public.tr_comm_dupliquer(uuid), public.tr_comm_lever_verrou(uuid, uuid, text), public.tr_comm_suspension(uuid, text, text),
  public.tr_comm_executer_echeances(), public.tr_comm_liste(jsonb), public.tr_comm_lire(uuid), public.tr_comm_tableau(timestamptz, timestamptz, uuid), public.tr_comm_historique(jsonb),
  public.tr_comm_config_lire(), public.tr_comm_config_maj(boolean, text), public.tr_comm_modeles_liste(), public.tr_comm_modele_enregistrer(uuid, text, text, text, jsonb),
  public.tr_comm_modele_supprimer(uuid), public.tr_comm_mes_messages(uuid), public.tr_comm_signaler(uuid, text, uuid[]) to authenticated;
