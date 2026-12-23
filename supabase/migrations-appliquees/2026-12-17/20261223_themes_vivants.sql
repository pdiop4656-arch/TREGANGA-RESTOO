-- Thèmes « vivants » + réglages des réservations (23/12/2026). À appliquer APRÈS 20261220_reservations.sql.
-- Aucune donnée existante n'est modifiée ni supprimée. Retour arrière : 20261223_themes_vivants.retour.sql.
--
-- 1. « Mon thème » : la personnalisation d'un restaurant accepte une nouvelle clé « vivant » (choix du restaurateur :
--    plats mis en avant, catégories et ordre de la carte, affichage des formulaires). Les autres clés et les contrôles
--    existants (taille, images collées, scripts) sont inchangés.
-- 2. Réservations : chaque restaurant décide s'il accepte les réservations en ligne (désactivées par défaut :
--    le bouton « Réserver » n'apparaît qu'après activation), ses créneaux, la taille maximale d'un groupe,
--    la capacité par créneau et le délai minimal. tr_reserver applique ces règles côté serveur.

-- ---------------------------------------------------------------- 1. clé « vivant » de la personnalisation
create or replace function public.tr__theme_perso_valider(p jsonb)
 returns jsonb language plpgsql immutable set search_path to 'public'
as $function$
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
  if p ? 'vivant' and (jsonb_typeof(p->'vivant') <> 'object' or octet_length((p->'vivant')::text) > 20000) then
    raise exception 'Réglages du contenu dynamique invalides.' using errcode = '22023';
  end if;
  return p - array(select k from jsonb_object_keys(p) k where k not in ('v', 'tokens', 'typo', 'noeuds', 'reseaux', 'code', 'logo', 'vivant'));
end $function$;

-- ---------------------------------------------------------------- 2. réglages des réservations
create table if not exists public.tr_reservation_reglages (
  restaurant_id uuid primary key references public.restaurants(id) on delete cascade,
  actif boolean not null default false,
  creneaux text[] not null default array['12:00','12:30','13:00','13:30','19:00','19:30','20:00','20:30','21:00'],
  personnes_max integer not null default 12 check (personnes_max between 1 and 500),
  capacite_creneau integer check (capacite_creneau is null or capacite_creneau between 1 and 2000),
  delai_minutes integer not null default 60 check (delai_minutes between 0 and 10080),
  jours_max integer not null default 60 check (jours_max between 1 and 365),
  respecter_horaires boolean not null default true,
  maj_le timestamptz not null default now(),
  maj_par uuid
);
alter table public.tr_reservation_reglages enable row level security;
revoke all on public.tr_reservation_reglages from public, anon, authenticated;
grant select on public.tr_reservation_reglages to authenticated;
drop policy if exists tr_reservation_reglages_equipe on public.tr_reservation_reglages;
create policy tr_reservation_reglages_equipe on public.tr_reservation_reglages for select to authenticated using (public.is_restaurant_staff(restaurant_id));

-- Lecture publique : uniquement ce dont le formulaire a besoin (jamais l'identité de l'équipe).
create or replace function public.tr_reservation_config(p_restaurant_id uuid)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object('actif', coalesce(r.actif, false) and coalesce(public.is_restaurant_live(p_restaurant_id), false),
    'creneaux', coalesce(to_jsonb(r.creneaux), '[]'::jsonb), 'personnes_max', coalesce(r.personnes_max, 12),
    'delai_minutes', coalesce(r.delai_minutes, 60), 'jours_max', coalesce(r.jours_max, 60),
    'horaires', case when coalesce(r.respecter_horaires, true) then x.hours else null end)
  from public.restaurants x left join public.tr_reservation_reglages r on r.restaurant_id = x.id
  where x.id = p_restaurant_id;
$$;
revoke all on function public.tr_reservation_config(uuid) from public;
grant execute on function public.tr_reservation_config(uuid) to anon, authenticated;

-- Écriture : équipe du restaurant (propriétaire ou membre) uniquement ; valeurs contrôlées.
create or replace function public.tr_reservation_reglages_maj(p_restaurant_id uuid, p_reglages jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare d jsonb := coalesce(p_reglages, '{}'::jsonb); c text[]; x text; r public.tr_reservation_reglages;
begin
  if auth.uid() is null or not public.is_restaurant_staff(p_restaurant_id) then raise exception 'Accès refusé.' using errcode = '42501'; end if;
  if d ? 'creneaux' then
    if jsonb_typeof(d->'creneaux') <> 'array' or jsonb_array_length(d->'creneaux') > 96 then raise exception 'Créneaux invalides.' using errcode = '22023'; end if;
    c := array(select distinct v from jsonb_array_elements_text(d->'creneaux') v order by v);
    foreach x in array c loop
      if x !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' then raise exception 'Créneau invalide : %', x using errcode = '22023'; end if;
    end loop;
  end if;
  insert into public.tr_reservation_reglages (restaurant_id) values (p_restaurant_id) on conflict (restaurant_id) do nothing;
  update public.tr_reservation_reglages set
    actif = coalesce((d->>'actif')::boolean, actif),
    creneaux = coalesce(c, creneaux),
    personnes_max = coalesce((d->>'personnes_max')::integer, personnes_max),
    capacite_creneau = case when d ? 'capacite_creneau' then nullif((d->>'capacite_creneau')::integer, 0) else capacite_creneau end,
    delai_minutes = coalesce((d->>'delai_minutes')::integer, delai_minutes),
    jours_max = coalesce((d->>'jours_max')::integer, jours_max),
    respecter_horaires = coalesce((d->>'respecter_horaires')::boolean, respecter_horaires),
    maj_le = now(), maj_par = auth.uid()
  where restaurant_id = p_restaurant_id returning * into r;
  return to_jsonb(r) - 'maj_par';
end $$;
revoke all on function public.tr_reservation_reglages_maj(uuid, jsonb) from public, anon;
grant execute on function public.tr_reservation_reglages_maj(uuid, jsonb) to authenticated;

-- Demande publique : mêmes contrôles qu'avant + réglages du restaurant (activation, créneau, groupe, capacité,
-- délai, jour d'ouverture). La signature et la réponse sont inchangées.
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
  g public.tr_reservation_reglages; h jsonb; jour jsonb; maintenant timestamp := now() at time zone 'Africa/Dakar'; occupes integer;
begin
  if cle is null or cle !~ '^[A-Za-z0-9_-]{16,64}$' then raise exception 'Identifiant de demande invalide.' using errcode = '22023'; end if;
  perform pg_advisory_xact_lock(hashtextextended(p_restaurant_id::text || ':resa:' || cle, 0));
  select * into ex from public.tr_reservations where restaurant_id = p_restaurant_id and cle_requete = cle;
  if found then return jsonb_build_object('ok', true, 'numero', ex.numero, 'deja', true); end if;
  select hours into h from public.restaurants where id = p_restaurant_id;
  if not found then raise exception 'Restaurant introuvable.' using errcode = 'P0001'; end if;
  select * into g from public.tr_reservation_reglages where restaurant_id = p_restaurant_id;
  if not coalesce(public.is_restaurant_live(p_restaurant_id), false) or not coalesce(g.actif, false) then
    raise exception 'Ce restaurant ne reçoit pas de réservations en ligne pour le moment.' using errcode = '42501'; end if;
  if char_length(v_nom) < 2 then raise exception 'Indiquez votre nom.' using errcode = '22023'; end if;
  if v_tel !~ '^[+0-9 ().-]{7,25}$' or char_length(regexp_replace(v_tel, '\D', '', 'g')) not between 7 and 15 then
    raise exception 'Numéro de téléphone invalide.' using errcode = '22023'; end if;
  if v_email is not null and v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then raise exception 'Adresse e-mail invalide.' using errcode = '22023'; end if;
  begin v_date := (d->>'date')::date; exception when others then v_date := null; end;
  if v_date is null or v_date < maintenant::date then raise exception 'Choisissez une date à partir d''aujourd''hui.' using errcode = '22023'; end if;
  if v_date > maintenant::date + g.jours_max then
    raise exception 'Les réservations sont ouvertes jusqu''à % jours à l''avance.', g.jours_max using errcode = '22023'; end if;
  m := regexp_match(v_heure, '^([01]?[0-9]|2[0-3])\s*[:hH.]\s*([0-5][0-9])?$');
  if m is null then raise exception 'Choisissez une heure.' using errcode = '22023'; end if;
  v_heure := lpad(m[1], 2, '0') || ':' || coalesce(m[2], '00');
  if cardinality(g.creneaux) > 0 and not (v_heure = any (g.creneaux)) then
    raise exception 'Cet horaire n''est pas proposé : choisissez l''un des créneaux du restaurant.' using errcode = '22023'; end if;
  if (v_date + v_heure::time) < maintenant + make_interval(mins => g.delai_minutes) then
    raise exception 'Cet horaire est trop proche : réservez au moins % minutes à l''avance.', g.delai_minutes using errcode = '22023'; end if;
  -- Jour de fermeture (horaires du restaurant, 0 = lundi … 6 = dimanche) quand le restaurant l'a demandé.
  if g.respecter_horaires and jsonb_typeof(h) = 'array' and jsonb_array_length(h) = 7 then
    jour := h -> (extract(isodow from v_date)::int - 1);
    if jsonb_typeof(jour) = 'object' and coalesce((jour->>'open')::boolean, true) = false then
      raise exception 'Le restaurant est fermé ce jour-là : choisissez une autre date.' using errcode = '22023'; end if;
  end if;
  begin v_pers := (d->>'personnes')::integer; exception when others then v_pers := null; end;
  if v_pers is null or v_pers < 1 or v_pers > 500 then raise exception 'Indiquez le nombre de personnes.' using errcode = '22023'; end if;
  if v_pers > g.personnes_max then
    raise exception 'Pour plus de % personnes, appelez directement le restaurant.', g.personnes_max using errcode = '22023'; end if;
  -- Capacité du créneau (demandes nouvelles ou confirmées) : verrou par créneau pour éviter les dépassements simultanés.
  if g.capacite_creneau is not null then
    perform pg_advisory_xact_lock(hashtextextended(p_restaurant_id::text || ':creneau:' || v_date::text || v_heure, 0));
    select coalesce(sum(personnes), 0) into occupes from public.tr_reservations
     where restaurant_id = p_restaurant_id and date_souhaitee = v_date and heure = v_heure and statut in ('nouvelle', 'confirmee');
    if occupes + v_pers > g.capacite_creneau then
      raise exception 'Ce créneau est complet : choisissez un autre horaire.' using errcode = '22023'; end if;
  end if;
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
