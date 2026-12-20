-- Réservations de table : demandes envoyées depuis le site public d'un restaurant (formulaire du thème ou fenêtre
-- TerangaResto), reçues dans l'espace de gestion à côté des commandes mais dans une table distincte : aucune
-- commande existante n'est modifiée. Écriture publique uniquement via tr_reserver (contrôles + anti-abus) ;
-- lecture et traitement réservés à l'équipe du restaurant (mêmes règles que les commandes : is_restaurant_staff).
create table if not exists public.tr_reservations (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references public.restaurants(id) on delete cascade,
  numero text not null,
  nom text not null,
  telephone text not null,
  email text,
  date_souhaitee date not null,
  heure text not null,
  personnes integer not null check (personnes between 1 and 500),
  occasion text,
  message text,
  statut text not null default 'nouvelle' check (statut in ('nouvelle', 'confirmee', 'refusee', 'annulee', 'honoree')),
  source text not null default 'site',
  cle_requete text,
  created_at timestamptz not null default now(),
  traitee_le timestamptz,
  traitee_par uuid,
  unique (restaurant_id, cle_requete)
);
create index if not exists tr_reservations_resto_idx on public.tr_reservations (restaurant_id, created_at desc);
alter table public.tr_reservations enable row level security;
revoke all on public.tr_reservations from public, anon, authenticated;
grant select on public.tr_reservations to authenticated;
drop policy if exists tr_reservations_equipe_lecture on public.tr_reservations;
create policy tr_reservations_equipe_lecture on public.tr_reservations for select to authenticated using (public.is_restaurant_staff(restaurant_id));

-- Demande publique. p_cle : identifiant unique de l'envoi (un double clic ou un renvoi ne crée jamais deux réservations).
create or replace function public.tr_reserver(p_restaurant_id uuid, p_donnees jsonb, p_cle text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  cle text := nullif(btrim(coalesce(p_cle, '')), '');
  d jsonb := coalesce(p_donnees, '{}'::jsonb);
  v_nom text := left(btrim(regexp_replace(coalesce(d->>'nom', ''), '\s+', ' ', 'g')), 80);
  v_tel text := left(btrim(coalesce(d->>'telephone', '')), 25);
  v_email text := nullif(lower(left(btrim(coalesce(d->>'email', '')), 120)), '');
  v_occ text := nullif(left(btrim(coalesce(d->>'occasion', '')), 80), '');
  v_msg text := nullif(left(btrim(coalesce(d->>'message', '')), 1000), '');
  v_heure text := btrim(coalesce(d->>'heure', ''));
  v_date date; v_pers integer; m text[]; ex public.tr_reservations; cree public.tr_reservations;
begin
  if cle is null or cle !~ '^[A-Za-z0-9_-]{16,64}$' then raise exception 'Identifiant de demande invalide.' using errcode = '22023'; end if;
  perform pg_advisory_xact_lock(hashtextextended(p_restaurant_id::text || ':resa:' || cle, 0));
  select * into ex from public.tr_reservations where restaurant_id = p_restaurant_id and cle_requete = cle;
  if found then return jsonb_build_object('ok', true, 'numero', ex.numero, 'deja', true); end if;
  if not exists (select 1 from public.restaurants where id = p_restaurant_id) then raise exception 'Restaurant introuvable.' using errcode = 'P0001'; end if;
  if not coalesce(public.is_restaurant_live(p_restaurant_id), false) then
    raise exception 'Ce restaurant ne reçoit pas de réservations en ligne pour le moment.' using errcode = '42501'; end if;
  if char_length(v_nom) < 2 then raise exception 'Indiquez votre nom.' using errcode = '22023'; end if;
  if v_tel !~ '^[+0-9 ().-]{7,25}$' or char_length(regexp_replace(v_tel, '\D', '', 'g')) not between 7 and 15 then
    raise exception 'Numéro de téléphone invalide.' using errcode = '22023'; end if;
  if v_email is not null and v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then raise exception 'Adresse e-mail invalide.' using errcode = '22023'; end if;
  begin v_date := (d->>'date')::date; exception when others then v_date := null; end;
  if v_date is null or v_date < (now() at time zone 'Africa/Dakar')::date or v_date > (now() at time zone 'Africa/Dakar')::date + 365 then
    raise exception 'Choisissez une date à partir d''aujourd''hui.' using errcode = '22023'; end if;
  m := regexp_match(v_heure, '^([01]?[0-9]|2[0-3])\s*[:hH.]\s*([0-5][0-9])?$');
  if m is null then raise exception 'Choisissez une heure.' using errcode = '22023'; end if;
  v_heure := lpad(m[1], 2, '0') || ':' || coalesce(m[2], '00');
  if v_date = (now() at time zone 'Africa/Dakar')::date and v_heure < to_char(now() at time zone 'Africa/Dakar', 'HH24:MI') then
    raise exception 'Cette heure est déjà passée : choisissez un horaire à venir.' using errcode = '22023'; end if;
  begin v_pers := (d->>'personnes')::integer; exception when others then v_pers := null; end;
  if v_pers is null or v_pers < 1 or v_pers > 500 then raise exception 'Indiquez le nombre de personnes.' using errcode = '22023'; end if;
  -- Anti-abus : au plus 3 demandes par téléphone et par heure, 40 par restaurant en 10 minutes.
  if (select count(*) from public.tr_reservations where restaurant_id = p_restaurant_id and regexp_replace(telephone, '\D', '', 'g') = regexp_replace(v_tel, '\D', '', 'g') and created_at > now() - interval '1 hour') >= 3
     or (select count(*) from public.tr_reservations where restaurant_id = p_restaurant_id and created_at > now() - interval '10 minutes') >= 40 then
    raise exception 'Trop de demandes envoyées : réessayez un peu plus tard ou appelez le restaurant.' using errcode = '54000'; end if;
  insert into public.tr_reservations (restaurant_id, numero, nom, telephone, email, date_souhaitee, heure, personnes, occasion, message, source, cle_requete)
  values (p_restaurant_id, 'R-' || upper(substr(md5(gen_random_uuid()::text), 1, 6)), v_nom, v_tel, v_email, v_date, v_heure, v_pers, v_occ, v_msg,
          case when d->>'source' in ('theme', 'fenetre') then d->>'source' else 'site' end, cle)
  returning * into cree;
  return jsonb_build_object('ok', true, 'numero', cree.numero);
end $$;
revoke all on function public.tr_reserver(uuid, jsonb, text) from public;
grant execute on function public.tr_reserver(uuid, jsonb, text) to anon, authenticated;

-- Liste pour l'espace de gestion (équipe du restaurant uniquement).
create or replace function public.tr_reservations_liste(p_restaurant_id uuid, p_limite integer default 300)
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if auth.uid() is null or not public.is_restaurant_staff(p_restaurant_id) then raise exception 'Accès refusé.' using errcode = '42501'; end if;
  return coalesce((select jsonb_agg(to_jsonb(x) order by x.created_at desc) from (select * from public.tr_reservations where restaurant_id = p_restaurant_id
    order by created_at desc limit least(greatest(coalesce(p_limite, 300), 1), 1000)) x), '[]'::jsonb);
end $$;
revoke all on function public.tr_reservations_liste(uuid, integer) from public, anon;
grant execute on function public.tr_reservations_liste(uuid, integer) to authenticated;

-- Traitement : confirmer, refuser, annuler, marquer honorée (ou remettre « nouvelle »).
create or replace function public.tr_reservation_statut(p_id uuid, p_statut text)
returns public.tr_reservations language plpgsql security definer set search_path = public as $$
declare r public.tr_reservations;
begin
  if p_statut not in ('nouvelle', 'confirmee', 'refusee', 'annulee', 'honoree') then raise exception 'Statut inconnu.' using errcode = '22023'; end if;
  select * into r from public.tr_reservations where id = p_id;
  if not found or auth.uid() is null or not public.is_restaurant_staff(r.restaurant_id) then raise exception 'Accès refusé.' using errcode = '42501'; end if;
  update public.tr_reservations set statut = p_statut, traitee_le = case when p_statut = 'nouvelle' then null else now() end,
    traitee_par = case when p_statut = 'nouvelle' then null else auth.uid() end where id = p_id returning * into r;
  return r;
end $$;
revoke all on function public.tr_reservation_statut(uuid, text) from public, anon;
grant execute on function public.tr_reservation_statut(uuid, text) to authenticated;

-- Temps réel (alerte « Nouvelle réservation » dans le gestionnaire) ; la lecture reste filtrée par la règle ci-dessus.
do $$ begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'tr_reservations') then
    execute 'alter publication supabase_realtime add table public.tr_reservations';
  end if;
end $$;
