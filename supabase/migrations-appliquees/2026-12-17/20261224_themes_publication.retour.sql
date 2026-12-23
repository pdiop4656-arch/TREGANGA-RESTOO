-- Retour arrière de 20261224_themes_publication.sql : rétablit tr_reserver du 23/12, retire la signature et la modification.
-- Les colonnes ajoutées (notif_jeton, modifiee_le, modifiee_par) sont conservées : sans effet sur l'ancien code, elles ne
-- contiennent que des informations de suivi (les supprimer effacerait l'historique des modifications).
drop function if exists public.tr_theme_vitrine_signature(uuid);
drop function if exists public.tr_reservation_modifier(uuid, jsonb);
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
