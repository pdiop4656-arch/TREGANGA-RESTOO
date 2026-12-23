-- Publication fiable du site d'un restaurant + réservations complètes (24/12/2026). Aucune donnée existante modifiée.
-- Retour arrière : 20261224_themes_publication.retour.sql.
--
-- 1. tr_theme_vitrine_signature : empreinte courte (32 caractères) de CE QUE LE SITE PUBLIC AFFICHE pour un restaurant
--    (thème, version, personnalisation de l'affectation, personnalisation publiée). Calculée à partir de
--    tr_theme_vitrine elle-même : mêmes règles d'accès, aucune divergence possible. Le site compare cette empreinte à
--    celle de sa copie locale : identique -> aucune relecture du thème complet (~230 Ko) ; différente -> relecture.
-- 2. Réservations : anti-doublon (même téléphone, même date et même heure tant que la demande est ouverte),
--    modification par l'équipe (tr_reservation_modifier), jeton de notification pour l'e-mail au restaurant.

create or replace function public.tr_theme_vitrine_signature(p_restaurant uuid)
returns text language sql stable security definer set search_path = public as $$
  select md5(coalesce(v->>'theme_id', '') || '|' || coalesce(v->>'version_id', '') || '|' || coalesce(v->>'empreinte', '') || '|'
    || coalesce((v->'personnalisation')::text, '') || '|'
    || coalesce((select s.publie::text from public.tr_theme_perso_sites s
                  where s.restaurant_id = p_restaurant and s.publie is not null and s.theme_id = (v->>'theme_id')::uuid), ''))
  from (select public.tr_theme_vitrine(p_restaurant) v) x;
$$;
revoke all on function public.tr_theme_vitrine_signature(uuid) from public;
grant execute on function public.tr_theme_vitrine_signature(uuid) to anon, authenticated;

-- Jeton de notification (l'e-mail « Nouvelle réservation » n'est envoyé que pour une demande qui vient d'être créée).
alter table public.tr_reservations add column if not exists notif_jeton text;
alter table public.tr_reservations add column if not exists modifiee_le timestamptz;
alter table public.tr_reservations add column if not exists modifiee_par uuid;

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
  if g.respecter_horaires and jsonb_typeof(h) = 'array' and jsonb_array_length(h) = 7 then
    jour := h -> (extract(isodow from v_date)::int - 1);
    if jsonb_typeof(jour) = 'object' and coalesce((jour->>'open')::boolean, true) = false then
      raise exception 'Le restaurant est fermé ce jour-là : choisissez une autre date.' using errcode = '22023'; end if;
  end if;
  begin v_pers := (d->>'personnes')::integer; exception when others then v_pers := null; end;
  if v_pers is null or v_pers < 1 or v_pers > 500 then raise exception 'Indiquez le nombre de personnes.' using errcode = '22023'; end if;
  if v_pers > g.personnes_max then
    raise exception 'Pour plus de % personnes, appelez directement le restaurant.', g.personnes_max using errcode = '22023'; end if;
  -- Doublon : même téléphone, même date, même heure, demande encore ouverte -> la réservation existante est rendue
  -- (un client qui renvoie le formulaire ne crée jamais une seconde table).
  perform pg_advisory_xact_lock(hashtextextended(p_restaurant_id::text || ':tel:' || regexp_replace(v_tel, '\D', '', 'g') || v_date::text || v_heure, 0));
  select * into ex from public.tr_reservations where restaurant_id = p_restaurant_id and date_souhaitee = v_date and heure = v_heure
     and regexp_replace(telephone, '\D', '', 'g') = regexp_replace(v_tel, '\D', '', 'g') and statut in ('nouvelle', 'confirmee') limit 1;
  if found then return jsonb_build_object('ok', true, 'numero', ex.numero, 'deja', true); end if;
  if g.capacite_creneau is not null then
    perform pg_advisory_xact_lock(hashtextextended(p_restaurant_id::text || ':creneau:' || v_date::text || v_heure, 0));
    select coalesce(sum(personnes), 0) into occupes from public.tr_reservations
     where restaurant_id = p_restaurant_id and date_souhaitee = v_date and heure = v_heure and statut in ('nouvelle', 'confirmee');
    if occupes + v_pers > g.capacite_creneau then
      raise exception 'Ce créneau est complet : choisissez un autre horaire.' using errcode = '22023'; end if;
  end if;
  if (select count(*) from public.tr_reservations where restaurant_id = p_restaurant_id and regexp_replace(telephone, '\D', '', 'g') = regexp_replace(v_tel, '\D', '', 'g') and created_at > now() - interval '1 hour') >= 3
     or (select count(*) from public.tr_reservations where restaurant_id = p_restaurant_id and created_at > now() - interval '10 minutes') >= 40 then
    raise exception 'Trop de demandes envoyées : réessayez un peu plus tard ou appelez le restaurant.' using errcode = '54000'; end if;
  insert into public.tr_reservations (restaurant_id, numero, nom, telephone, email, date_souhaitee, heure, personnes, occasion, message, source, cle_requete, notif_jeton)
  values (p_restaurant_id, 'R-' || upper(substr(md5(gen_random_uuid()::text), 1, 6)), v_nom, v_tel, v_email, v_date, v_heure, v_pers, v_occ, v_msg,
          case when d->>'source' in ('theme', 'fenetre') then d->>'source' else 'site' end, cle, md5(gen_random_uuid()::text || clock_timestamp()::text))
  returning * into cree;
  return jsonb_build_object('ok', true, 'numero', cree.numero, 'id', cree.id, 'jeton', cree.notif_jeton);
end $$;
revoke all on function public.tr_reserver(uuid, jsonb, text) from public;
grant execute on function public.tr_reserver(uuid, jsonb, text) to anon, authenticated;

-- Modification par l'équipe du restaurant : date, heure, personnes, nom, téléphone, message interne.
-- Les créneaux du restaurant ne bloquent pas l'équipe (elle peut placer un client hors créneau), la capacité oui.
create or replace function public.tr_reservation_modifier(p_id uuid, p_modifs jsonb)
returns public.tr_reservations language plpgsql security definer set search_path = public as $$
declare r public.tr_reservations; d jsonb := coalesce(p_modifs, '{}'::jsonb); g public.tr_reservation_reglages;
  v_date date; v_heure text; v_pers integer; v_nom text; v_tel text; m text[]; occupes integer;
begin
  select * into r from public.tr_reservations where id = p_id for update;
  if not found or auth.uid() is null or not public.is_restaurant_staff(r.restaurant_id) then raise exception 'Accès refusé.' using errcode = '42501'; end if;
  if r.statut in ('annulee', 'refusee', 'honoree') then raise exception 'Cette réservation est close : remettez-la « à traiter » pour la modifier.' using errcode = '22023'; end if;
  v_date := r.date_souhaitee; v_heure := r.heure; v_pers := r.personnes; v_nom := r.nom; v_tel := r.telephone;
  if d ? 'date' then begin v_date := (d->>'date')::date; exception when others then raise exception 'Date invalide.' using errcode = '22023'; end; end if;
  if v_date < (now() at time zone 'Africa/Dakar')::date then raise exception 'Choisissez une date à partir d''aujourd''hui.' using errcode = '22023'; end if;
  if d ? 'heure' then
    m := regexp_match(btrim(d->>'heure'), '^([01]?[0-9]|2[0-3])\s*[:hH.]\s*([0-5][0-9])?$');
    if m is null then raise exception 'Heure invalide.' using errcode = '22023'; end if;
    v_heure := lpad(m[1], 2, '0') || ':' || coalesce(m[2], '00');
  end if;
  if d ? 'personnes' then begin v_pers := (d->>'personnes')::integer; exception when others then v_pers := null; end;
    if v_pers is null or v_pers < 1 or v_pers > 500 then raise exception 'Nombre de personnes invalide.' using errcode = '22023'; end if; end if;
  if d ? 'nom' then v_nom := left(btrim(regexp_replace(d->>'nom', '\s+', ' ', 'g')), 80); if char_length(v_nom) < 2 then raise exception 'Nom invalide.' using errcode = '22023'; end if; end if;
  if d ? 'telephone' then v_tel := left(btrim(d->>'telephone'), 25);
    if v_tel !~ '^[+0-9 ().-]{7,25}$' then raise exception 'Numéro de téléphone invalide.' using errcode = '22023'; end if; end if;
  select * into g from public.tr_reservation_reglages where restaurant_id = r.restaurant_id;
  if g.capacite_creneau is not null and (v_date, v_heure, v_pers) is distinct from (r.date_souhaitee, r.heure, r.personnes) then
    select coalesce(sum(personnes), 0) into occupes from public.tr_reservations
     where restaurant_id = r.restaurant_id and date_souhaitee = v_date and heure = v_heure and statut in ('nouvelle', 'confirmee') and id <> r.id;
    if occupes + v_pers > g.capacite_creneau then raise exception 'Ce créneau est complet (% couverts au plus).', g.capacite_creneau using errcode = '22023'; end if;
  end if;
  update public.tr_reservations set date_souhaitee = v_date, heure = v_heure, personnes = v_pers, nom = v_nom, telephone = v_tel,
    message = case when d ? 'message' then nullif(left(btrim(d->>'message'), 1000), '') else message end,
    modifiee_le = now(), modifiee_par = auth.uid()
  where id = p_id returning * into r;
  return r;
end $$;
revoke all on function public.tr_reservation_modifier(uuid, jsonb) from public, anon;
grant execute on function public.tr_reservation_modifier(uuid, jsonb) to authenticated;
