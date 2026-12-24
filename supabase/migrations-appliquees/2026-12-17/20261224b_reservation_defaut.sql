-- 2026-12-24 (b) — Réservation ACTIVÉE par défaut (décision du propriétaire, 24/12).
-- Constat : depuis 20261223, un restaurant sans ligne de réglages avait la réservation désactivée ; seule une ligne
-- existait (restaurant de test) → réservation invisible sur tous les sites publics.
-- 1. Valeurs par défaut de tr_reservation_reglages : actif = true, créneaux = aucun (toute heure pendant l'ouverture).
-- 2. tr_reservation_config / tr_reserver : absence de réglages = activée avec les valeurs par défaut.
-- 3. tr_reserver : sans créneaux propres, l'heure doit tomber pendant les horaires d'ouverture du jour.
-- 4. Restaurant de test « Pape Diop » réactivé (réglage désactivé par les tests précédents, accord du propriétaire).
-- Aucune donnée supprimée. Retour arrière : 20261224b_reservation_defaut.retour.sql.

alter table public.tr_reservation_reglages alter column actif set default true;
alter table public.tr_reservation_reglages alter column creneaux set default '{}'::text[];

create or replace function public.tr_reservation_config(p_restaurant_id uuid)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object('actif', coalesce(r.actif, true) and coalesce(public.is_restaurant_live(p_restaurant_id), false),
    'creneaux', coalesce(to_jsonb(r.creneaux), '[]'::jsonb), 'personnes_max', coalesce(r.personnes_max, 12),
    'delai_minutes', coalesce(r.delai_minutes, 60), 'jours_max', coalesce(r.jours_max, 60),
    'horaires', case when coalesce(r.respecter_horaires, true) then x.hours else null end)
  from public.restaurants x left join public.tr_reservation_reglages r on r.restaurant_id = x.id
  where x.id = p_restaurant_id;
$$;
revoke all on function public.tr_reservation_config(uuid) from public;
grant execute on function public.tr_reservation_config(uuid) to anon, authenticated;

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
  g public.tr_reservation_reglages; h jsonb; jour jsonb; h_de text; h_a text; maintenant timestamp := now() at time zone 'Africa/Dakar'; occupes integer;
begin
  if cle is null or cle !~ '^[A-Za-z0-9_-]{16,64}$' then raise exception 'Identifiant de demande invalide.' using errcode = '22023'; end if;
  perform pg_advisory_xact_lock(hashtextextended(p_restaurant_id::text || ':resa:' || cle, 0));
  select * into ex from public.tr_reservations where restaurant_id = p_restaurant_id and cle_requete = cle;
  if found then return jsonb_build_object('ok', true, 'numero', ex.numero, 'deja', true); end if;
  select hours into h from public.restaurants where id = p_restaurant_id;
  if not found then raise exception 'Restaurant introuvable.' using errcode = 'P0001'; end if;
  select * into g from public.tr_reservation_reglages where restaurant_id = p_restaurant_id;
  if not found then  -- aucun réglage enregistré : réservation ACTIVÉE avec les valeurs par défaut
    g.actif := true; g.creneaux := '{}'; g.personnes_max := 12; g.capacite_creneau := null; g.delai_minutes := 60; g.jours_max := 60; g.respecter_horaires := true;
  end if;
  if not coalesce(public.is_restaurant_live(p_restaurant_id), false) or not coalesce(g.actif, true) then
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
    -- Sans créneaux propres au restaurant : l'heure doit tomber pendant ses horaires d'ouverture de ce jour-là.
    if cardinality(g.creneaux) = 0 and jsonb_typeof(jour) = 'object' and coalesce(jour->>'from', '') ~ '^\d{1,2}:\d{2}$' and coalesce(jour->>'to', '') ~ '^\d{1,2}:\d{2}$' then
      h_de := lpad(jour->>'from', 5, '0'); h_a := lpad(jour->>'to', 5, '0');
      if h_de <> h_a and not (case when h_a > h_de then v_heure >= h_de and v_heure < h_a else v_heure >= h_de or v_heure < h_a end) then
        raise exception 'Le restaurant est ouvert de % à % ce jour-là : choisissez une heure pendant l''ouverture.', replace(h_de, ':', 'h'), replace(h_a, ':', 'h') using errcode = '22023'; end if;
    end if;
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

update public.tr_reservation_reglages set actif = true where restaurant_id = 'd1773df1-2885-4884-b3e1-fedbe7e95bc1';
