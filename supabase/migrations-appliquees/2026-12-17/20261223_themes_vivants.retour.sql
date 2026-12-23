-- Retour arrière de 20261223_themes_vivants.sql : rétablit les fonctions d'avant et retire les réglages des réservations.
-- Les demandes de réservation déjà reçues (tr_reservations) sont conservées. La clé « vivant » déjà enregistrée dans une
-- personnalisation est simplement ignorée par l'ancien code (elle disparaîtra au prochain enregistrement).
create or replace function public.tr__theme_perso_valider(p jsonb)
 returns jsonb language plpgsql immutable set search_path to 'public'
as $function$
declare t text;
begin
  if p is null or jsonb_typeof(p) <> 'object' then raise exception 'Personnalisation invalide.' using errcode = '22023'; end if;
  t := p::text;
  if octet_length(t) > 400000 then raise exception 'Personnalisation trop volumineuse (400 Ko au plus) : importez les images au lieu de les coller.' using errcode = '22023'; end if;
  if t ~* 'data:image/[a-z+]+;base64' then raise exception 'Les images doivent être importées dans la médiathèque, pas collées.' using errcode = '22023'; end if;
  if t ~* '(javascript|vbscript)\s*:' or t ~* '<\s*/?\s*(script|iframe|object|embed|style)\y' or t ~* '\yon[a-z]{3,20}\s*=' then
    raise exception 'Contenu refusé : scripts, cadres et gestionnaires d''événements ne sont pas autorisés.' using errcode = '22023';
  end if;
  return p - array(select k from jsonb_object_keys(p) k where k not in ('v', 'tokens', 'typo', 'noeuds', 'reseaux', 'code', 'logo'));
end $function$;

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

drop function if exists public.tr_reservation_reglages_maj(uuid, jsonb);
drop function if exists public.tr_reservation_config(uuid);
drop table if exists public.tr_reservation_reglages;
