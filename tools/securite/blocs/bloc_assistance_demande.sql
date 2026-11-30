do $banc$
declare res text := ''; n int; ok boolean; v jsonb; pay record; a record; c record; u_new uuid; u_auth uuid; s_auth uuid; adm record; res_tmp text; id_tmp uuid; ids uuid[]; u_new_ids uuid[]; j jsonb; k int;
begin
  execute $m0$alter table public.tr_acces_assistance alter column expire_le drop not null$m0$;
  execute $m1$alter table public.tr_acces_assistance alter column accorde_par drop not null$m1$;
  execute $m2$alter table public.tr_acces_assistance add column if not exists statut text not null default 'en_attente'
  check (statut in ('en_attente', 'acceptee', 'refusee', 'revoquee', 'terminee', 'annulee'))$m2$;
  execute $m3$alter table public.tr_acces_assistance add column if not exists demande_par uuid$m3$;
  execute $m4$alter table public.tr_acces_assistance add column if not exists demande_le timestamptz not null default now()$m4$;
  execute $m5$alter table public.tr_acces_assistance add column if not exists demande_expire_le timestamptz$m5$;
  execute $m6$alter table public.tr_acces_assistance add column if not exists probleme text$m6$;
  execute $m7$alter table public.tr_acces_assistance add column if not exists type_intervention text$m7$;
  execute $m8$alter table public.tr_acces_assistance add column if not exists duree_minutes int$m8$;
  execute $m9$alter table public.tr_acces_assistance add column if not exists perimetres text[] not null default '{}'$m9$;
  execute $m10$alter table public.tr_acces_assistance add column if not exists repondu_par uuid$m10$;
  execute $m11$alter table public.tr_acces_assistance add column if not exists repondu_le timestamptz$m11$;
  execute $m12$create index if not exists tr_acces_assistance_actifs on public.tr_acces_assistance (restaurant_id) where statut = 'acceptee'$m12$;
  execute $m13$create or replace function public.tr_membre_reel(r_id uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.restaurants r where r.id = r_id and r.owner_id = auth.uid())
      or exists (select 1 from public.staff s where s.restaurant_id = r_id and s.user_id = auth.uid() and s.status = 'Actif');
$$$m13$;
  execute $m14$revoke all on function public.tr_membre_reel(uuid) from public, anon$m14$;
  execute $m15$grant execute on function public.tr_membre_reel(uuid) to authenticated$m15$;
  execute $m16$create or replace function public.tr_assistance_active(r_id uuid) returns public.tr_acces_assistance
language sql stable security definer set search_path = public as $$
  select a.* from public.tr_acces_assistance a
   where auth.uid() is not null and a.restaurant_id = r_id and a.statut = 'acceptee'
     and a.expire_le > now() and a.revoque_le is null
     and exists (select 1 from public.tr_admins_plateforme p join auth.users u on u.id = p.user_id
                 where p.user_id = auth.uid() and u.email_confirmed_at is not null)
   order by a.repondu_le desc limit 1;
$$$m16$;
  execute $m17$revoke all on function public.tr_assistance_active(uuid) from public, anon, authenticated$m17$;
  execute $m18$create or replace function public.is_restaurant_staff(r_id uuid) returns boolean
language sql security definer set search_path = public as $$
  select exists (select 1 from public.restaurants r where r.id = r_id and r.owner_id = auth.uid())
      or exists (select 1 from public.staff s where s.restaurant_id = r_id and s.user_id = auth.uid() and s.status = 'Actif')
      or (auth.uid() is not null and (public.tr_assistance_active(r_id)).id is not null);
$$$m18$;
  execute $m19$create or replace function public.is_restaurant_admin(r_id uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.restaurants r where r.id = r_id and r.owner_id = auth.uid())
      or exists (select 1 from public.staff s where s.restaurant_id = r_id and s.user_id = auth.uid() and s.status = 'Actif' and s.role = 'Administrateur')
      or (auth.uid() is not null and (public.tr_assistance_active(r_id)).id is not null);
$$$m19$;
  execute $m20$create or replace function public.tr_restaurant_can(r_id uuid, p_section text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.restaurants r where r.id = r_id and r.owner_id = auth.uid())
      or exists (select 1 from public.staff s
                 where s.restaurant_id = r_id and s.user_id = auth.uid() and s.status = 'Actif'
                   and (s.role = 'Administrateur'
                        or (p_section is not null and jsonb_typeof(s.permissions) = 'array' and s.permissions ? p_section)))
      or (auth.uid() is not null and (public.tr_assistance_active(r_id)).id is not null);
$$$m20$;
  execute $m21$create or replace function public.tr_assistance_controle() returns trigger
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
end $$$m21$;
  execute $m22$do $t$
declare t text;
begin
  foreach t in array array['restaurants', 'products', 'categories', 'orders', 'reviews', 'staff', 'restaurant_order_whatsapp_recipients'] loop
    execute format('drop trigger if exists zz_tr_assistance_controle on public.%I', t);
    execute format('create trigger zz_tr_assistance_controle before insert or update or delete on public.%I for each row execute function public.tr_assistance_controle()', t);
  end loop;
end $t$$m22$;
  execute $m23$drop function if exists public.tr_assistance_accorder(uuid, int, text, text[], text)$m23$;
  execute $m24$create or replace function public.tr__assistance_statut(a public.tr_acces_assistance) returns text
language sql immutable as $$
  select case
    when a.statut = 'en_attente' and a.demande_expire_le <= now() then 'expiree'
    when a.statut = 'acceptee' and a.revoque_le is null and a.expire_le <= now() then 'expiree'
    else a.statut end;
$$$m24$;
  execute $m25$create or replace function public.tr_assistance_etat(p_restaurant_id uuid)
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
end $$$m25$;
  execute $m26$create or replace function public.tr_assistance_repondre(p_acces uuid, p_accepter boolean)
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
end $$$m26$;
  execute $m27$create or replace function public.tr_assistance_revoquer(p_restaurant_id uuid)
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
end $$$m27$;
  execute $m28$create or replace function public.tr_admin_assistance_demander(p_restaurant_id uuid, p_motif text, p_probleme text,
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
end $$$m28$;
  execute $m29$drop function if exists public.tr_admin_assistance_liste()$m29$;
  execute $m30$create or replace function public.tr_admin_assistance_liste()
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
end $$$m30$;
  execute $m31$create or replace function public.tr_assistance_session(p_acces uuid, p_journaliser boolean default false)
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
end $$$m31$;
  execute $m32$drop function if exists public.tr_admin_assistance_fermer(uuid)$m32$;
  execute $m33$create or replace function public.tr_admin_assistance_fermer(p_acces uuid)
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
end $$$m33$;
  execute $m34$drop function if exists public.tr_admin_assistance_ouvrir(uuid)$m34$;
  execute $m35$drop function if exists public.tr_admin_assistance_modifier(uuid, text, uuid, jsonb)$m35$;
  execute $m36$do $g$
declare f text;
begin
  foreach f in array array['tr_assistance_etat(uuid)', 'tr_assistance_repondre(uuid, boolean)', 'tr_assistance_revoquer(uuid)',
     'tr_admin_assistance_demander(uuid, text, text, text, text[], int)', 'tr_admin_assistance_liste()',
     'tr_assistance_session(uuid, boolean)', 'tr_admin_assistance_fermer(uuid)'] loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $g$$m36$;
  res := res || 'MIGRATION APPLIQUEE (' || 37 || ' instructions) | ';
  select user_id into id_tmp from tr_admins_plateforme order by ajoute_le limit 1;
  -- Trois restaurants réels dont le propriétaire n'est pas administrateur de la plateforme, avec des produits
  -- A : le restaurant (non administrateur) qui a le plus de commandes ; B et C : deux autres restaurants avec produits
  select array_agg(id order by rang) into ids from (
    (select r.id, 1 as rang from restaurants r where r.owner_id not in (select user_id from tr_admins_plateforme)
       and exists (select 1 from products p where p.restaurant_id = r.id)
       order by (select count(*) from orders o where o.restaurant_id = r.id) desc limit 1)
    union all
    (select r.id, 2 from restaurants r where r.owner_id not in (select user_id from tr_admins_plateforme)
       and exists (select 1 from products p where p.restaurant_id = r.id) order by r.created_at desc limit 2)) x;
  select * into a from restaurants where id = ids[1];
  select * into adm from restaurants where id = ids[2];
  select * into c from restaurants where id = ids[3];
  select id, price into pay from products where restaurant_id = a.id order by created_at limit 1;
  select id into s_auth from products where restaurant_id = adm.id order by created_at limit 1;
  -- I1 : aucun restaurant ne voit l'assistance tant que rien ne lui est adressé
  perform set_config('request.jwt.claims', json_build_object('sub', a.owner_id, 'role', 'authenticated')::text, true); set local role authenticated;
  res := res || 'I1 A avant demande visible=' || (tr_assistance_etat(a.id)->>'visible') || ' | '; reset role;
  -- I2 : un restaurant ne peut pas créer de demande lui-même
  perform set_config('request.jwt.claims', json_build_object('sub', a.owner_id, 'role', 'authenticated')::text, true); set local role authenticated;
  begin perform tr_admin_assistance_demander(a.id, 'Je veux de l aide', '', '', array['catalogue'], 60); res := res || 'I2 ECHEC restaurant cree demande | ';
  exception when others then res := res || 'I2 restaurant ne peut pas creer de demande ' || sqlstate || ' | '; end;
  begin perform tr_assistance_accorder(a.id, 30, 'lecture', null, null); res := res || 'I2b ECHEC ancienne autorisation | ';
  exception when others then res := res || 'I2b ancienne autorisation supprimee | '; end;
  reset role;
  -- I3 : l'administrateur adresse une demande à A seulement
  perform set_config('request.jwt.claims', json_build_object('sub', id_tmp, 'role', 'authenticated')::text, true); set local role authenticated;
  v := tr_admin_assistance_demander(a.id, 'Modifier les prix de la carte', 'Le restaurant ne trouve pas la page des prix', 'Modification catalogue', array['catalogue','commandes'], 60);
  u_new := (v->'demande'->>'id')::uuid;
  -- I4 : avant l'accord, l'administrateur ne voit RIEN de A (RLS)
  select count(*) into n from orders where restaurant_id = a.id;
  select count(*) into k from staff where restaurant_id = a.id;
  res := res || 'I4 avant accord: commandes A visibles=' || n || ' personnel=' || k || ' | ';
  begin j := tr_assistance_session(u_new, false); res := res || 'I4b session avant accord valide=' || (j->>'valide') || ' | '; end;
  reset role;
  -- I5 : isolation — A voit la demande, B et C ne voient rien
  perform set_config('request.jwt.claims', json_build_object('sub', a.owner_id, 'role', 'authenticated')::text, true); set local role authenticated;
  j := tr_assistance_etat(a.id); res := res || 'I5 A visible=' || (j->>'visible') || ' statut=' || (j->'demande'->>'statut') || ' | '; reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', adm.owner_id, 'role', 'authenticated')::text, true); set local role authenticated;
  res := res || 'I5 B visible=' || (tr_assistance_etat(adm.id)->>'visible') || ' | ';
  begin perform tr_assistance_repondre(u_new, true); res := res || 'I6 ECHEC B accepte la demande de A | ';
  exception when others then res := res || 'I6 B ne peut pas accepter la demande de A ' || sqlstate || ' | '; end;
  begin res := res || 'I6b B lit la demande de A visible=' || (tr_assistance_etat(a.id)->>'visible') || ' | '; end;
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', c.owner_id, 'role', 'authenticated')::text, true); set local role authenticated;
  res := res || 'I5 C visible=' || (tr_assistance_etat(c.id)->>'visible') || ' | '; reset role;
  -- I7 : l'administrateur ne peut pas accepter à la place du restaurant
  perform set_config('request.jwt.claims', json_build_object('sub', id_tmp, 'role', 'authenticated')::text, true); set local role authenticated;
  begin perform tr_assistance_repondre(u_new, true); res := res || 'I7 ECHEC admin accepte lui-meme | ';
  exception when others then res := res || 'I7 admin ne peut pas accepter ' || sqlstate || ' | '; end;
  reset role;
  -- I8 : A accepte
  perform set_config('request.jwt.claims', json_build_object('sub', a.owner_id, 'role', 'authenticated')::text, true); set local role authenticated;
  j := tr_assistance_repondre(u_new, true); res := res || 'I8 A accepte statut=' || (j->>'statut') || ' | '; reset role;
  -- I9 : l'administrateur ouvre le vrai gestionnaire de A : lecture complète par les règles normales
  perform set_config('request.jwt.claims', json_build_object('sub', id_tmp, 'role', 'authenticated')::text, true); set local role authenticated;
  j := tr_assistance_session(u_new, true);
  select count(*) into n from orders where restaurant_id = a.id; select count(*) into k from products where restaurant_id = a.id;
  res := res || 'I9 session valide=' || (j->>'valide') || ' commandes A=' || n || ' produits A=' || k || ' personnel A=' || (select count(*) from staff where restaurant_id = a.id) || ' | ';
  -- I10 : modification réelle d'un produit de A (périmètre catalogue) puis d'une commande (périmètre commandes)
  update products set price = 4321 where id = pay.id; get diagnostics n = row_count;
  res := res || 'I10 prix produit A modifie=' || n || ' nouveau=' || (select price from products where id = pay.id) || ' | ';
  update orders set status = status where id = (select id from orders where restaurant_id = a.id limit 1); get diagnostics n = row_count;
  res := res || 'I10b commande A mise a jour=' || n || ' | ';
  -- I11 : hors périmètre accordé : paramètres et paiements refusés
  begin update restaurants set address = 'Adresse assistance' where id = a.id; res := res || 'I11 ECHEC parametres hors perimetre | ';
  exception when others then res := res || 'I11 parametres hors perimetre refuses | '; end;
  begin update restaurants set payment_toggles = jsonb_set(coalesce(payment_toggles,'{}'),'{wave_link}','"https://x"') where id = a.id; res := res || 'I11b ECHEC paiements | ';
  exception when others then res := res || 'I11b paiements refuses | '; end;
  -- I12 : isolation pendant l'assistance : B et C restent inaccessibles
  select count(*) into n from orders where restaurant_id in (adm.id, c.id);
  update products set price = 1 where id = s_auth; get diagnostics k = row_count;
  res := res || 'I12 commandes B+C visibles=' || n || ' produit B modifiable=' || k || ' | ';
  reset role;
  -- I13 : journal avant/après
  select count(*) into n from tr_actions_assistance where acces_id = u_new and action = 'update:products' and (avant->>'price') is not null and (apres->>'price') = '4321';
  res := res || 'I13 journal avant/apres prix=' || n || ' commande_journalisee=' || (select count(*) from tr_actions_assistance where acces_id = u_new and action = 'update:orders') || ' | ';
  -- I14 : le restaurant voit le journal et révoque immédiatement
  perform set_config('request.jwt.claims', json_build_object('sub', a.owner_id, 'role', 'authenticated')::text, true); set local role authenticated;
  j := tr_assistance_etat(a.id); res := res || 'I14 A voit statut=' || (j->'demande'->>'statut') || ' journal=' || jsonb_array_length(j->'journal') || ' | ';
  perform tr_assistance_revoquer(a.id); reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', id_tmp, 'role', 'authenticated')::text, true); set local role authenticated;
  select count(*) into n from orders where restaurant_id = a.id;
  res := res || 'I15 apres revocation: commandes A visibles=' || n || ' session valide=' || (tr_assistance_session(u_new, false)->>'valide') || ' | ';
  -- I16 : refus
  v := tr_admin_assistance_demander(adm.id, 'Verifier les horaires', '', 'Lecture', '{}', 30); id_tmp := (v->'demande'->>'id')::uuid;
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', adm.owner_id, 'role', 'authenticated')::text, true); set local role authenticated;
  j := tr_assistance_repondre(id_tmp, false); reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', (select user_id from tr_admins_plateforme order by ajoute_le limit 1), 'role', 'authenticated')::text, true); set local role authenticated;
  select count(*) into n from orders where restaurant_id = adm.id;
  res := res || 'I16 B refuse: statut=' || (j->>'statut') || ' commandes B visibles=' || n || ' session=' || (tr_assistance_session(id_tmp, false)->>'valide') || ' | ';
  -- I17 : lecture seule acceptée puis expiration
  v := tr_admin_assistance_demander(c.id, 'Consulter la configuration', '', 'Lecture', '{}', 30); id_tmp := (v->'demande'->>'id')::uuid;
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', c.owner_id, 'role', 'authenticated')::text, true); set local role authenticated;
  perform tr_assistance_repondre(id_tmp, true); reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', (select user_id from tr_admins_plateforme order by ajoute_le limit 1), 'role', 'authenticated')::text, true); set local role authenticated;
  select count(*) into n from products where restaurant_id = c.id;
  begin update products set price = price where restaurant_id = c.id; res := res || 'I17 ECHEC ecriture en lecture seule | ';
  exception when others then res := res || 'I17 lecture seule: produits C visibles=' || n || ', ecriture refusee | '; end;
  reset role;
  update tr_acces_assistance set expire_le = now() - interval '1 minute' where id = id_tmp;
  perform set_config('request.jwt.claims', json_build_object('sub', (select user_id from tr_admins_plateforme order by ajoute_le limit 1), 'role', 'authenticated')::text, true); set local role authenticated;
  select count(*) into n from orders where restaurant_id = c.id;
  res := res || 'I18 apres expiration: commandes C visibles=' || n || ' session=' || (tr_assistance_session(id_tmp, false)->>'valide') || ' | ';
  reset role;
  -- I19 : demande en attente expirée (48 h) : plus acceptable
  update tr_acces_assistance set statut = 'en_attente', demande_expire_le = now() - interval '1 minute', expire_le = null where id = id_tmp;
  perform set_config('request.jwt.claims', json_build_object('sub', c.owner_id, 'role', 'authenticated')::text, true); set local role authenticated;
  begin perform tr_assistance_repondre(id_tmp, true); res := res || 'I19 ECHEC demande expiree acceptee | ';
  exception when others then res := res || 'I19 demande expiree non acceptable | '; end;
  reset role;
  -- I20 : le propriétaire travaille normalement (aucun effet de l'assistance sur son propre accès)
  perform set_config('request.jwt.claims', json_build_object('sub', a.owner_id, 'role', 'authenticated')::text, true); set local role authenticated;
  update products set price = price where id = pay.id; get diagnostics n = row_count;
  reset role;
  res := res || 'I20 proprietaire A modifie son produit=' || n || ' journal_assistance_ajoute=' || (select count(*) from tr_actions_assistance where action = 'update:products' and admin_id = a.owner_id) || ' | ';
  set local role anon;
  select count(*) into n from products where restaurant_id = a.id;
  res := res || 'I21 vitrine anonyme produits A=' || n || ' | ';
  reset role;

  raise exception 'RESULTATS (transaction annulee) : %', res;
end $banc$;
