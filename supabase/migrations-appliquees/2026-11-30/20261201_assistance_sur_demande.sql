-- TerangaResto — ASSISTANCE SUR DEMANDE DE L'ADMINISTRATION (remplace l'autorisation déclenchée par le restaurant).
-- Fonctionnement :
--   1. L'administrateur de la plateforme recherche un restaurant et lui ADRESSE une demande (motif, problème, type
--      d'intervention, périmètres, durée). Un restaurant ne peut jamais créer de demande lui-même.
--   2. Seul CE restaurant voit la demande (propriétaire, Administrateur ou employé ayant la permission « assistance »).
--      Un restaurant sans demande ne voit rien : tr_assistance_etat renvoie « aucune ».
--   3. Le restaurant AUTORISE ou REFUSE. Un administrateur ne peut pas répondre à la place du restaurant.
--   4. Après accord, et jusqu'à l'expiration ou la révocation, l'administrateur ouvre le VRAI gestionnaire du
--      restaurant : is_restaurant_staff / is_restaurant_admin / tr_restaurant_can (utilisés par TOUTES les règles
--      d'accès, y compris celles des images) le reconnaissent pour CE restaurant uniquement.
--   5. Chaque écriture de l'administrateur en assistance est contrôlée par la base selon les périmètres acceptés
--      (lecture seule = aucune écriture) et journalisée (avant / après, administrateur, date, restaurant).
begin;

-- 1. Demandes (la table tr_acces_assistance, vide, est complétée)
alter table public.tr_acces_assistance alter column expire_le drop not null;
alter table public.tr_acces_assistance alter column accorde_par drop not null;
alter table public.tr_acces_assistance add column if not exists statut text not null default 'en_attente'
  check (statut in ('en_attente', 'acceptee', 'refusee', 'revoquee', 'terminee', 'annulee'));
alter table public.tr_acces_assistance add column if not exists demande_par uuid;
alter table public.tr_acces_assistance add column if not exists demande_le timestamptz not null default now();
alter table public.tr_acces_assistance add column if not exists demande_expire_le timestamptz;
alter table public.tr_acces_assistance add column if not exists probleme text;
alter table public.tr_acces_assistance add column if not exists type_intervention text;
alter table public.tr_acces_assistance add column if not exists duree_minutes int;
alter table public.tr_acces_assistance add column if not exists perimetres text[] not null default '{}';
alter table public.tr_acces_assistance add column if not exists repondu_par uuid;
alter table public.tr_acces_assistance add column if not exists repondu_le timestamptz;
create index if not exists tr_acces_assistance_actifs on public.tr_acces_assistance (restaurant_id) where statut = 'acceptee';

-- Membre RÉEL du restaurant (propriétaire ou employé actif), sans l'assistance.
create or replace function public.tr_membre_reel(r_id uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.restaurants r where r.id = r_id and r.owner_id = auth.uid())
      or exists (select 1 from public.staff s where s.restaurant_id = r_id and s.user_id = auth.uid() and s.status = 'Actif');
$$;
revoke all on function public.tr_membre_reel(uuid) from public, anon;
grant execute on function public.tr_membre_reel(uuid) to authenticated;

-- Assistance active de l'utilisateur courant sur ce restaurant (administrateur de la plateforme seulement).
create or replace function public.tr_assistance_active(r_id uuid) returns public.tr_acces_assistance
language sql stable security definer set search_path = public as $$
  select a.* from public.tr_acces_assistance a
   where auth.uid() is not null and a.restaurant_id = r_id and a.statut = 'acceptee'
     and a.expire_le > now() and a.revoque_le is null
     and exists (select 1 from public.tr_admins_plateforme p join auth.users u on u.id = p.user_id
                 where p.user_id = auth.uid() and u.email_confirmed_at is not null)
   order by a.repondu_le desc limit 1;
$$;
revoke all on function public.tr_assistance_active(uuid) from public, anon, authenticated;

-- 2. Les trois fonctions d'accès reconnaissent l'assistance acceptée (CE restaurant, durée limitée).
create or replace function public.is_restaurant_staff(r_id uuid) returns boolean
language sql security definer set search_path = public as $$
  select exists (select 1 from public.restaurants r where r.id = r_id and r.owner_id = auth.uid())
      or exists (select 1 from public.staff s where s.restaurant_id = r_id and s.user_id = auth.uid() and s.status = 'Actif')
      or (auth.uid() is not null and (public.tr_assistance_active(r_id)).id is not null);
$$;
create or replace function public.is_restaurant_admin(r_id uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.restaurants r where r.id = r_id and r.owner_id = auth.uid())
      or exists (select 1 from public.staff s where s.restaurant_id = r_id and s.user_id = auth.uid() and s.status = 'Actif' and s.role = 'Administrateur')
      or (auth.uid() is not null and (public.tr_assistance_active(r_id)).id is not null);
$$;
create or replace function public.tr_restaurant_can(r_id uuid, p_section text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.restaurants r where r.id = r_id and r.owner_id = auth.uid())
      or exists (select 1 from public.staff s
                 where s.restaurant_id = r_id and s.user_id = auth.uid() and s.status = 'Actif'
                   and (s.role = 'Administrateur'
                        or (p_section is not null and jsonb_typeof(s.permissions) = 'array' and s.permissions ? p_section)))
      or (auth.uid() is not null and (public.tr_assistance_active(r_id)).id is not null);
$$;

-- 3. Contrôle et journal de chaque écriture faite en assistance (périmètres acceptés par le restaurant).
create or replace function public.tr_assistance_controle() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  ligne jsonb := to_jsonb(coalesce(new, old));
  rid uuid; a public.tr_acces_assistance; requis text; avant jsonb; apres jsonb;
begin
  if coalesce(nullif(current_setting('request.jwt.claims', true), '')::jsonb->>'role', '') <> 'authenticated' then
    return coalesce(new, old);
  end if;
  rid := case when tg_table_name = 'restaurants' then (ligne->>'id')::uuid else (ligne->>'restaurant_id')::uuid end;
  if rid is null or public.tr_membre_reel(rid) then return coalesce(new, old); end if;
  a := public.tr_assistance_active(rid);
  if a.id is null then return coalesce(new, old); end if;   -- pas d'assistance : les règles habituelles s'appliquent
  requis := case tg_table_name
    when 'products' then 'catalogue' when 'categories' then 'catalogue'
    when 'orders' then 'commandes' when 'reviews' then 'commandes'
    when 'staff' then 'personnel'
    when 'restaurant_order_whatsapp_recipients' then 'parametres'
    when 'restaurants' then case when tg_op = 'UPDATE' and (to_jsonb(new)->'payment_toggles') is distinct from (to_jsonb(old)->'payment_toggles') then 'paiements' else 'parametres' end
    else 'parametres' end;
  avant := case when tg_op in ('UPDATE', 'DELETE') then to_jsonb(old) - 'photo' - 'gallery_photos' - 'logo_data_url' - 'cover_data_url' end;
  apres := case when tg_op in ('UPDATE', 'INSERT') then to_jsonb(new) - 'photo' - 'gallery_photos' - 'logo_data_url' - 'cover_data_url' end;
  if not (requis = any (a.perimetres)) then
    insert into public.tr_actions_assistance (acces_id, restaurant_id, admin_id, admin_email, action, cible, avant, apres, resultat)
    values (a.id, rid, auth.uid(), (select lower(email) from auth.users where id = auth.uid()),
            lower(tg_op) || ':' || tg_table_name, requis, avant, apres, 'refuse');
    raise exception 'Intervention non autorisée par le restaurant (périmètre « % » non accordé).', requis using errcode = '42501';
  end if;
  insert into public.tr_actions_assistance (acces_id, restaurant_id, admin_id, admin_email, action, cible, avant, apres, resultat)
  values (a.id, rid, auth.uid(), (select lower(email) from auth.users where id = auth.uid()),
          lower(tg_op) || ':' || tg_table_name, coalesce(ligne->>'id', ''), avant, apres, 'succes');
  return coalesce(new, old);
end $$;
do $t$
declare t text;
begin
  foreach t in array array['restaurants', 'products', 'categories', 'orders', 'reviews', 'staff', 'restaurant_order_whatsapp_recipients'] loop
    execute format('drop trigger if exists zz_tr_assistance_controle on public.%I', t);
    execute format('create trigger zz_tr_assistance_controle before insert or update or delete on public.%I for each row execute function public.tr_assistance_controle()', t);
  end loop;
end $t$;

-- 4. Fonctions du RESTAURANT
-- L'ancienne autorisation déclenchée par le restaurant est retirée.
drop function if exists public.tr_assistance_accorder(uuid, int, text, text[], text);

create or replace function public.tr__assistance_statut(a public.tr_acces_assistance) returns text
language sql immutable as $$
  select case
    when a.statut = 'en_attente' and a.demande_expire_le <= now() then 'expiree'
    when a.statut = 'acceptee' and a.revoque_le is null and a.expire_le <= now() then 'expiree'
    else a.statut end;
$$;

create or replace function public.tr_assistance_etat(p_restaurant_id uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare a public.tr_acces_assistance;
begin
  if not public.tr_membre_reel(p_restaurant_id) then return jsonb_build_object('visible', false); end if;
  if not public.tr_restaurant_can(p_restaurant_id, 'assistance') then return jsonb_build_object('visible', false); end if;
  -- Demande en attente, assistance en cours, ou demande traitée il y a moins de 7 jours. Sinon : rien.
  select * into a from public.tr_acces_assistance
   where restaurant_id = p_restaurant_id and demande_par is not null
     and (statut in ('en_attente', 'acceptee') or coalesce(repondu_le, revoque_le, demande_le) > now() - interval '7 days')
   order by demande_le desc limit 1;
  if a.id is null then return jsonb_build_object('visible', false); end if;
  return jsonb_build_object('visible', true, 'demande', jsonb_build_object(
      'id', a.id, 'statut', public.tr__assistance_statut(a), 'motif', a.motif, 'probleme', a.probleme,
      'type_intervention', a.type_intervention, 'perimetres', a.perimetres, 'duree_minutes', a.duree_minutes,
      'demande_le', a.demande_le, 'demande_expire_le', a.demande_expire_le, 'expire_le', a.expire_le, 'repondu_le', a.repondu_le),
    'journal', coalesce((select jsonb_agg(jsonb_build_object('le', x.le, 'action', x.action, 'resultat', x.resultat) order by x.le desc)
       from (select * from public.tr_actions_assistance where acces_id = a.id order by le desc limit 40) x), '[]'::jsonb));
end $$;

create or replace function public.tr_assistance_repondre(p_acces uuid, p_accepter boolean)
returns jsonb language plpgsql security definer set search_path = public as $$
declare a public.tr_acces_assistance;
begin
  select * into a from public.tr_acces_assistance where id = p_acces for update;
  if a.id is null then raise exception 'Demande introuvable.' using errcode = 'P0002'; end if;
  -- Seul un membre RÉEL du restaurant destinataire (propriétaire, Administrateur ou permission « assistance »).
  if not public.tr_membre_reel(a.restaurant_id) or not public.tr_restaurant_can(a.restaurant_id, 'assistance') then
    raise exception 'Vous ne pouvez pas répondre à cette demande.' using errcode = '42501';
  end if;
  if public.tr__assistance_statut(a) <> 'en_attente' then
    raise exception 'Cette demande n''est plus en attente (%).', public.tr__assistance_statut(a) using errcode = '22023';
  end if;
  update public.tr_acces_assistance set
    statut = case when p_accepter then 'acceptee' else 'refusee' end,
    repondu_par = auth.uid(), repondu_le = now(), accorde_par = case when p_accepter then auth.uid() end,
    accorde_le = case when p_accepter then now() else accorde_le end,
    expire_le = case when p_accepter then now() + make_interval(mins => a.duree_minutes) end
  where id = a.id returning * into a;
  insert into public.tr_actions_assistance (acces_id, restaurant_id, action, resultat)
  values (a.id, a.restaurant_id, case when p_accepter then 'demande_autorisee' else 'demande_refusee' end, 'succes');
  return jsonb_build_object('ok', true, 'statut', a.statut, 'expire_le', a.expire_le);
end $$;

create or replace function public.tr_assistance_revoquer(p_restaurant_id uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare n int;
begin
  if not public.tr_membre_reel(p_restaurant_id) or not public.tr_restaurant_can(p_restaurant_id, 'assistance') then
    raise exception 'Vous ne pouvez pas fermer cet accès.' using errcode = '42501';
  end if;
  update public.tr_acces_assistance set statut = 'revoquee', revoque_le = now(), revoque_par = auth.uid()
   where restaurant_id = p_restaurant_id and statut in ('acceptee', 'en_attente');
  get diagnostics n = row_count;
  if n > 0 then insert into public.tr_actions_assistance (restaurant_id, action) values (p_restaurant_id, 'acces_revoque_par_restaurant'); end if;
  return jsonb_build_object('ok', true, 'fermes', n);
end $$;

-- 5. Fonctions de l'ADMINISTRATION
create or replace function public.tr_admin_assistance_demander(p_restaurant_id uuid, p_motif text, p_probleme text,
    p_type text, p_perimetres text[], p_duree_minutes int)
returns jsonb language plpgsql security definer set search_path = public as $$
declare a public.tr_acces_assistance; p text[];
begin
  perform public.tr_exiger_admin_plateforme();
  if not exists (select 1 from public.restaurants where id = p_restaurant_id) then raise exception 'Restaurant introuvable.' using errcode = 'P0002'; end if;
  if p_duree_minutes not in (30, 60, 120, 240, 1440) then raise exception 'Durée invalide.' using errcode = '22023'; end if;
  if length(btrim(coalesce(p_motif, ''))) < 5 then raise exception 'Indiquez le motif de la demande.' using errcode = '22023'; end if;
  select coalesce(array_agg(distinct x order by x), '{}') into p from unnest(coalesce(p_perimetres, '{}')) x
   where x in ('catalogue', 'commandes', 'parametres', 'personnel', 'paiements');
  -- Une seule demande ouverte par restaurant : la précédente (en attente) est annulée.
  update public.tr_acces_assistance set statut = 'annulee' where restaurant_id = p_restaurant_id and statut = 'en_attente';
  insert into public.tr_acces_assistance (restaurant_id, demande_par, motif, probleme, type_intervention, perimetre, perimetres,
      duree_minutes, demande_expire_le, statut)
  values (p_restaurant_id, auth.uid(), left(btrim(p_motif), 300), left(btrim(coalesce(p_probleme, '')), 1000),
      left(btrim(coalesce(p_type, '')), 80), case when cardinality(p) = 0 then 'lecture' else 'modification' end, p,
      p_duree_minutes, now() + interval '48 hours', 'en_attente')
  returning * into a;
  insert into public.tr_actions_assistance (acces_id, restaurant_id, admin_id, admin_email, action, apres, resultat)
  values (a.id, a.restaurant_id, auth.uid(), (select lower(email) from auth.users where id = auth.uid()), 'demande_envoyee',
          jsonb_build_object('motif', a.motif, 'perimetres', a.perimetres, 'duree_minutes', a.duree_minutes), 'succes');
  perform public.tr_journaliser('assistance', 'demande:' || a.restaurant_id, null, jsonb_build_object('acces', a.id, 'perimetres', a.perimetres));
  return jsonb_build_object('ok', true, 'demande', to_jsonb(a));
end $$;

drop function if exists public.tr_admin_assistance_liste();
create or replace function public.tr_admin_assistance_liste()
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  perform public.tr_exiger_admin_plateforme();
  return jsonb_build_object(
    'demandes', coalesce((select jsonb_agg(jsonb_build_object('id', a.id, 'restaurant_id', a.restaurant_id, 'restaurant', r.name, 'slug', r.slug,
        'statut', public.tr__assistance_statut(a), 'motif', a.motif, 'probleme', a.probleme, 'type_intervention', a.type_intervention,
        'perimetres', a.perimetres, 'duree_minutes', a.duree_minutes, 'demande_le', a.demande_le, 'demande_expire_le', a.demande_expire_le,
        'repondu_le', a.repondu_le, 'expire_le', a.expire_le, 'revoque_le', a.revoque_le) order by a.demande_le desc)
      from (select * from public.tr_acces_assistance where demande_par is not null order by demande_le desc limit 100) a
      join public.restaurants r on r.id = a.restaurant_id), '[]'::jsonb),
    'journal', coalesce((select jsonb_agg(jsonb_build_object('le', x.le, 'restaurant', r.name, 'admin', x.admin_email, 'action', x.action,
        'cible', x.cible, 'avant', x.avant, 'apres', x.apres, 'resultat', x.resultat) order by x.le desc)
      from (select * from public.tr_actions_assistance order by le desc limit 80) x join public.restaurants r on r.id = x.restaurant_id), '[]'::jsonb));
end $$;

-- Ouverture du gestionnaire en mode assistance : renvoie le restaurant SEULEMENT si la demande est acceptée et valide.
create or replace function public.tr_assistance_session(p_acces uuid, p_journaliser boolean default false)
returns jsonb language plpgsql security definer set search_path = public as $$
declare a public.tr_acces_assistance;
begin
  perform public.tr_exiger_admin_plateforme();
  select * into a from public.tr_acces_assistance where id = p_acces;
  if a.id is null or public.tr__assistance_statut(a) <> 'acceptee' or a.revoque_le is not null then
    return jsonb_build_object('valide', false, 'statut', coalesce(public.tr__assistance_statut(a), 'inconnue'));
  end if;
  if p_journaliser then
    insert into public.tr_actions_assistance (acces_id, restaurant_id, admin_id, admin_email, action, resultat)
    values (a.id, a.restaurant_id, auth.uid(), (select lower(email) from auth.users where id = auth.uid()), 'ouverture_gestionnaire', 'succes');
  end if;
  return jsonb_build_object('valide', true, 'restaurant_id', a.restaurant_id, 'restaurant', (select name from public.restaurants where id = a.restaurant_id),
    'perimetres', a.perimetres, 'expire_le', a.expire_le, 'motif', a.motif);
end $$;

drop function if exists public.tr_admin_assistance_fermer(uuid);
create or replace function public.tr_admin_assistance_fermer(p_acces uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare a public.tr_acces_assistance;
begin
  perform public.tr_exiger_admin_plateforme();
  update public.tr_acces_assistance set statut = case when statut = 'en_attente' then 'annulee' else 'terminee' end,
         revoque_le = now(), revoque_par = auth.uid()
   where id = p_acces and statut in ('en_attente', 'acceptee') returning * into a;
  if a.id is not null then
    insert into public.tr_actions_assistance (acces_id, restaurant_id, admin_id, admin_email, action, resultat)
    values (a.id, a.restaurant_id, auth.uid(), (select lower(email) from auth.users where id = auth.uid()), 'acces_ferme_par_admin', 'succes');
    perform public.tr_journaliser('assistance', 'fermeture:' || a.restaurant_id, null, jsonb_build_object('acces', a.id));
  end if;
  return jsonb_build_object('ok', true);
end $$;

-- L'ancienne consultation/modification partielle est remplacée par le vrai gestionnaire.
drop function if exists public.tr_admin_assistance_ouvrir(uuid);
drop function if exists public.tr_admin_assistance_modifier(uuid, text, uuid, jsonb);

do $g$
declare f text;
begin
  foreach f in array array['tr_assistance_etat(uuid)', 'tr_assistance_repondre(uuid, boolean)', 'tr_assistance_revoquer(uuid)',
     'tr_admin_assistance_demander(uuid, text, text, text, text[], int)', 'tr_admin_assistance_liste()',
     'tr_assistance_session(uuid, boolean)', 'tr_admin_assistance_fermer(uuid)'] loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $g$;
commit;
