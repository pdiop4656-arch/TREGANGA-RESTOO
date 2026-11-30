-- TerangaResto — GESTION ET SUPPRESSION COMPLÈTE DES RESTAURANTS (PRÉPARÉ, NON APPLIQUÉ).
-- Dépend de 20261201_parametres_avances.sql (administrateurs, journal).
--
-- Données réellement rattachées à un restaurant (relevé du 30/11) :
--   suppression en cascade (clé étrangère ON DELETE CASCADE) : categories, products (variantes, stock, photos),
--     orders (+ order_notification_deliveries), reviews, staff, payments, subscription_reminders,
--     restaurant_order_whatsapp_recipients, ambassador_referrals ;
--   sans clé étrangère (traitées explicitement ici) : domain_orders, paytech_checkout_recovery,
--     tr_subscription_reminder_history, tr_media_migration_backup (copies des images d'origine),
--     tr_admin_campaign_recipients (identifiants/noms de restaurant dans l'historique des campagnes) ;
--   fichiers : compartiment restaurant-media (dossier <id du restaurant>/), compartiment
--     restaurant-media-originaux (chemins listés dans tr_media_migration_backup).
--     Les fichiers ne peuvent pas être effacés en SQL : ils sont placés dans tr_fichiers_a_supprimer et
--     effacés par la fonction serveur admin-suppression-fichiers (API Storage), avec compte rendu.
--   compte du propriétaire (auth.users) : supprimé sur option, et seulement s'il ne possède aucun autre
--     restaurant, n'est employé nulle part, n'est pas ambassadeur et n'est pas administrateur de la plateforme.
--
-- Conservation légale : les paiements d'abonnement et de domaine sont des recettes de TerangaResto
-- (pièces comptables). L'Acte uniforme OHADA relatif au droit comptable (art. 24) impose de conserver
-- les pièces justificatives pendant dix ans. Avant suppression, chaque paiement est copié dans
-- tr_archives_comptables sous forme MINIMALE : date, montant, devise, formule, référence PayTech, statut,
-- empreinte non réversible du restaurant. Aucun nom, téléphone ou e-mail. Ces archives ne sont lues par
-- aucune statistique commerciale. Les ventes des restaurants (commandes) sont supprimées.
--
-- Protections : réservé aux administrateurs de la plateforme ; aperçu obligatoire qui délivre un jeton
-- valable 10 minutes, lié à l'administrateur et à la liste EXACTE des restaurants ; phrase exacte
-- « SUPPRIMER N RESTAURANT(S) » ; connexion récente (moins de 10 minutes) exigée ; chaque restaurant est
-- traité dans sa propre sous-transaction (tout ou rien pour ce restaurant) avec un résultat individuel.
begin;

create table if not exists public.tr_operations_suppression (
  id uuid primary key default gen_random_uuid(),
  cree_le timestamptz not null default now(),
  admin_id uuid, admin_email text,
  nb_demandes int not null, nb_supprimes int not null default 0, nb_echecs int not null default 0,
  fichiers_en_file int not null default 0,
  statut text not null default 'en_cours',
  resultat jsonb                        -- par restaurant : rang, empreinte, ok, erreur, nombres d'éléments (aucune donnée personnelle)
);
alter table public.tr_operations_suppression enable row level security;
revoke all on table public.tr_operations_suppression from anon, authenticated;

create table if not exists public.tr_archives_comptables (
  id bigint generated always as identity primary key,
  archive_le timestamptz not null default now(),
  operation_id uuid references public.tr_operations_suppression(id),
  nature text not null,                 -- abonnement, domaine
  date_operation timestamptz,
  montant numeric, devise text not null default 'XOF',
  formule text, reference text, statut text,
  restaurant_empreinte text not null    -- sha256(id) : permet un rapprochement sur demande, sans identifier
);
alter table public.tr_archives_comptables enable row level security;
revoke all on table public.tr_archives_comptables from anon, authenticated;

create table if not exists public.tr_fichiers_a_supprimer (
  id bigint generated always as identity primary key,
  operation_id uuid references public.tr_operations_suppression(id),
  compartiment text not null, chemin text not null,
  cree_le timestamptz not null default now(),
  tentatives int not null default 0, statut text not null default 'en_attente', erreur text,
  unique (compartiment, chemin)
);
alter table public.tr_fichiers_a_supprimer enable row level security;
revoke all on table public.tr_fichiers_a_supprimer from anon, authenticated;

create table if not exists public.tr_jetons_suppression (
  id uuid primary key default gen_random_uuid(),
  admin_id uuid not null, ids uuid[] not null, phrase text not null,
  expire_le timestamptz not null, utilise_le timestamptz
);
alter table public.tr_jetons_suppression enable row level security;
revoke all on table public.tr_jetons_suppression from anon, authenticated;

-- LISTE (recherche, filtres, tri, pagination) + compteurs
create or replace function public.tr_admin_restaurants_gestion(p_page int default 1, p_recherche text default null,
    p_statut text default null, p_formule text default null, p_tri text default 'creation_desc')
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare taille int := 25; q text := nullif(btrim(coalesce(p_recherche, '')), '');
begin
  perform public.tr_exiger_admin_plateforme();
  return jsonb_build_object(
    'compteurs', jsonb_build_object(
      'total', (select count(*) from public.restaurants),
      'actifs', (select count(*) from public.restaurants where subscription_status = 'active' and coalesce(current_period_end, now()) > now()),
      'essais', (select count(*) from public.restaurants where subscription_status = 'trialing' and coalesce(trial_ends_at, now()) > now()),
      'expires', (select count(*) from public.restaurants where subscription_status in ('expired', 'cancelled')
                    or (subscription_status = 'trialing' and trial_ends_at <= now())
                    or (subscription_status = 'active' and current_period_end <= now())),
      'supprimes', (select coalesce(sum(nb_supprimes), 0) from public.tr_operations_suppression)),
    'historique', coalesce((select jsonb_agg(jsonb_build_object('le', o.cree_le, 'admin', o.admin_email, 'demandes', o.nb_demandes,
        'supprimes', o.nb_supprimes, 'echecs', o.nb_echecs, 'statut', o.statut) order by o.cree_le desc)
        from (select * from public.tr_operations_suppression order by cree_le desc limit 10) o), '[]'::jsonb),
    'page', greatest(p_page, 1), 'taille', taille,
    'total_filtre', (select count(*) from public.restaurants r left join auth.users u on u.id = r.owner_id
        where (q is null or r.name ilike '%' || q || '%' or r.slug ilike '%' || q || '%' or u.email ilike '%' || q || '%' or r.id::text = q)
          and (p_statut is null or r.subscription_status = p_statut) and (p_formule is null or r.plan = p_formule)),
    'lignes', coalesce((select jsonb_agg(x) from (
      select jsonb_build_object('id', r.id, 'nom', r.name, 'slug', r.slug, 'proprietaire_email', lower(u.email),
        'proprietaire_nom', coalesce(u.raw_user_meta_data->>'full_name', u.raw_user_meta_data->>'name'),
        'cree_le', r.created_at, 'abonnement', r.subscription_status, 'formule', r.plan, 'publie', r.is_published,
        'fin', case when r.subscription_status = 'trialing' then r.trial_ends_at else r.current_period_end end,
        'domaine', (select d.domain from public.domain_orders d where d.restaurant_id = r.id order by d.created_at desc limit 1),
        'produits', (select count(*) from public.products p where p.restaurant_id = r.id),
        'commandes', (select count(*) from public.orders o where o.restaurant_id = r.id),
        'derniere_activite', greatest(r.created_at, (select max(o.created_at) from public.orders o where o.restaurant_id = r.id),
                                      (select max(p.created_at) from public.products p where p.restaurant_id = r.id))) x
      from public.restaurants r left join auth.users u on u.id = r.owner_id
      where (q is null or r.name ilike '%' || q || '%' or r.slug ilike '%' || q || '%' or u.email ilike '%' || q || '%' or r.id::text = q)
        and (p_statut is null or r.subscription_status = p_statut) and (p_formule is null or r.plan = p_formule)
      order by case when p_tri = 'nom' then lower(r.name) end asc,
               case when p_tri = 'creation_asc' then r.created_at end asc,
               r.created_at desc
      limit taille offset (greatest(p_page, 1) - 1) * taille) s), '[]'::jsonb));
end $$;

-- Éléments rattachés à un restaurant (aperçu et compte rendu)
create or replace function public.tr__elements_restaurant(p_id uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'commandes', (select count(*) from public.orders where restaurant_id = p_id),
    'notifications_commandes', (select count(*) from public.order_notification_deliveries d join public.orders o on o.id = d.order_id where o.restaurant_id = p_id),
    'produits', (select count(*) from public.products where restaurant_id = p_id),
    'categories', (select count(*) from public.categories where restaurant_id = p_id),
    'employes', (select count(*) from public.staff where restaurant_id = p_id),
    'avis', (select count(*) from public.reviews where restaurant_id = p_id),
    'paiements_archives', (select count(*) from public.payments where restaurant_id = p_id),
    'domaines', (select count(*) from public.domain_orders where restaurant_id = p_id),
    'numeros_whatsapp', (select count(*) from public.restaurant_order_whatsapp_recipients where restaurant_id = p_id),
    'rappels', (select count(*) from public.subscription_reminders where restaurant_id = p_id)
             + (select count(*) from public.tr_subscription_reminder_history where restaurant_id = p_id),
    'parrainages', (select count(*) from public.ambassador_referrals where restaurant_id = p_id),
    'paiements_en_cours', (select count(*) from public.paytech_checkout_recovery where restaurant_id = p_id),
    'images', (select count(*) from storage.objects where bucket_id = 'restaurant-media' and name like p_id::text || '/%')
            + (select count(*) from public.tr_media_migration_backup b where b.original_path is not null
                 and ((b.source_table = 'restaurants' and b.row_id = p_id::text)
                      or (b.source_table = 'products' and b.row_id in (select id::text from public.products where restaurant_id = p_id)))));
$$;
revoke all on function public.tr__elements_restaurant(uuid) from public, anon, authenticated;

-- APERÇU : liste exacte, conséquences, phrase et jeton
create or replace function public.tr_admin_suppression_apercu(p_ids uuid[])
returns jsonb language plpgsql security definer set search_path = public as $$
declare ids uuid[]; n int; phrase text; jeton uuid;
begin
  perform public.tr_exiger_admin_plateforme();
  select array_agg(distinct x order by x) into ids from unnest(p_ids) x;
  n := coalesce(array_length(ids, 1), 0);
  if n = 0 then raise exception 'Aucun restaurant sélectionné.' using errcode = '22023'; end if;
  if n > 50 then raise exception 'Au maximum 50 restaurants par opération.' using errcode = '22023'; end if;
  if (select count(*) from public.restaurants where id = any (ids)) <> n then
    raise exception 'Un ou plusieurs restaurants sélectionnés n''existent plus.' using errcode = 'P0002';
  end if;
  phrase := 'SUPPRIMER ' || n || case when n > 1 then ' RESTAURANTS' else ' RESTAURANT' end;
  insert into public.tr_jetons_suppression (admin_id, ids, phrase, expire_le) values (auth.uid(), ids, phrase, now() + interval '10 minutes')
    returning id into jeton;
  return jsonb_build_object('jeton', jeton, 'phrase', phrase, 'expire_le', now() + interval '10 minutes', 'nombre', n,
    'restaurants', (select jsonb_agg(jsonb_build_object('id', r.id, 'nom', r.name, 'slug', r.slug, 'proprietaire_email', lower(u.email),
        'abonnement', r.subscription_status, 'formule', r.plan, 'elements', public.tr__elements_restaurant(r.id),
        'compte_proprietaire_supprimable', not exists (select 1 from public.restaurants o where o.owner_id = r.owner_id and o.id <> all (ids))
            and not exists (select 1 from public.staff s where s.user_id = r.owner_id)
            and not exists (select 1 from public.ambassador_profiles a where a.user_id = r.owner_id)
            and not exists (select 1 from public.tr_admins_plateforme p where p.user_id = r.owner_id)) order by r.name)
      from public.restaurants r left join auth.users u on u.id = r.owner_id where r.id = any (ids)));
end $$;

-- SUPPRESSION
create or replace function public.tr_admin_supprimer_restaurants(p_jeton uuid, p_ids uuid[], p_phrase text,
    p_supprimer_comptes boolean default false)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  j public.tr_jetons_suppression%rowtype; ids uuid[]; op uuid; rid uuid; rang int := 0; r public.restaurants%rowtype;
  el jsonb; resultats jsonb := '[]'::jsonb; ok_n int := 0; ko_n int := 0; fichiers int := 0; f int; proprio uuid; compte text;
  session_cree timestamptz;
begin
  perform public.tr_exiger_admin_plateforme();
  select array_agg(distinct x order by x) into ids from unnest(p_ids) x;
  select * into j from public.tr_jetons_suppression where id = p_jeton for update;
  if j.id is null or j.admin_id <> auth.uid() then raise exception 'Confirmation invalide : relancez l''aperçu.' using errcode = '42501'; end if;
  if j.utilise_le is not null then raise exception 'Cette confirmation a déjà été utilisée.' using errcode = '42501'; end if;
  if j.expire_le < now() then raise exception 'Confirmation expirée (10 minutes) : relancez l''aperçu.' using errcode = '42501'; end if;
  if j.ids is distinct from ids then
    raise exception 'La sélection a changé depuis l''aperçu : aucune suppression effectuée.' using errcode = '42501';
  end if;
  if p_phrase is distinct from j.phrase then
    raise exception 'Phrase de confirmation incorrecte. Saisissez exactement : %', j.phrase using errcode = '42501';
  end if;
  -- Nouvelle vérification d'identité : la session doit avoir été ouverte il y a moins de 10 minutes.
  select s.created_at into session_cree from auth.sessions s
   where s.id = (nullif(current_setting('request.jwt.claims', true), '')::jsonb->>'session_id')::uuid and s.user_id = auth.uid();
  if session_cree is null or session_cree < now() - interval '10 minutes' then
    raise exception 'Vérification d''identité requise : reconnectez-vous (mot de passe) puis relancez la suppression.' using errcode = '42501';
  end if;
  update public.tr_jetons_suppression set utilise_le = now() where id = j.id;

  insert into public.tr_operations_suppression (admin_id, admin_email, nb_demandes)
    values (auth.uid(), (select lower(email) from auth.users where id = auth.uid()), array_length(ids, 1)) returning id into op;

  foreach rid in array ids loop
    rang := rang + 1;
    begin
      select * into r from public.restaurants where id = rid for update;
      if r.id is null then raise exception 'Restaurant introuvable (déjà supprimé ?).'; end if;
      el := public.tr__elements_restaurant(rid);
      proprio := r.owner_id;
      -- 1. Archives comptables minimales (recettes TerangaResto)
      insert into public.tr_archives_comptables (operation_id, nature, date_operation, montant, formule, reference, statut, restaurant_empreinte)
        select op, 'abonnement', coalesce(p.confirmed_at, p.created_at), p.amount, p.plan, p.ref_command, p.status, encode(sha256(rid::text::bytea), 'hex')
          from public.payments p where p.restaurant_id = rid;
      insert into public.tr_archives_comptables (operation_id, nature, date_operation, montant, formule, reference, statut, restaurant_empreinte)
        select op, 'domaine', coalesce(d.paid_at, d.created_at), d.customer_price_xof, d.kind, d.paytech_ref, d.status, encode(sha256(rid::text::bytea), 'hex')
          from public.domain_orders d where d.restaurant_id = rid and d.paid_at is not null;
      -- 2. Fichiers à effacer par l'API Storage
      insert into public.tr_fichiers_a_supprimer (operation_id, compartiment, chemin)
        select op, 'restaurant-media', o.name from storage.objects o where o.bucket_id = 'restaurant-media' and o.name like rid::text || '/%'
        on conflict do nothing;
      get diagnostics f = row_count; fichiers := fichiers + f;
      insert into public.tr_fichiers_a_supprimer (operation_id, compartiment, chemin)
        select op, 'restaurant-media-originaux', b.original_path from public.tr_media_migration_backup b
         where b.original_path is not null and ((b.source_table = 'restaurants' and b.row_id = rid::text)
           or (b.source_table = 'products' and b.row_id in (select id::text from public.products where restaurant_id = rid)))
        on conflict do nothing;
      get diagnostics f = row_count; fichiers := fichiers + f;
      -- 3. Données sans clé étrangère
      delete from public.tr_media_migration_backup b where (b.source_table = 'restaurants' and b.row_id = rid::text)
        or (b.source_table = 'products' and b.row_id in (select id::text from public.products where restaurant_id = rid));
      delete from public.domain_orders where restaurant_id = rid;
      delete from public.paytech_checkout_recovery where restaurant_id = rid;
      delete from public.tr_subscription_reminder_history where restaurant_id = rid;
      update public.tr_admin_campaign_recipients set restaurant_ids = array_remove(restaurant_ids, rid),
             restaurant_names = array_remove(restaurant_names, r.name) where rid = any (restaurant_ids);
      -- 4. Le restaurant (cascade : commandes, produits, catégories, personnel, avis, paiements, rappels, numéros, parrainages)
      delete from public.restaurants where id = rid;
      -- 5. Compte du propriétaire (option), uniquement s'il n'a plus aucun rôle sur la plateforme
      compte := 'conserve';
      if p_supprimer_comptes and proprio is not null
         and not exists (select 1 from public.restaurants o where o.owner_id = proprio)
         and not exists (select 1 from public.staff s where s.user_id = proprio)
         and not exists (select 1 from public.ambassador_profiles a where a.user_id = proprio)
         and not exists (select 1 from public.tr_admins_plateforme p where p.user_id = proprio) then
        update public.tr_admin_campaign_recipients cr set recipient_email = 'compte-supprime@invalid'
          from auth.users u where u.id = proprio and lower(cr.recipient_email) = lower(u.email);
        delete from auth.users where id = proprio;
        compte := 'supprime';
      end if;
      ok_n := ok_n + 1;
      resultats := resultats || jsonb_build_array(jsonb_build_object('rang', rang, 'empreinte', left(encode(sha256(rid::text::bytea), 'hex'), 12),
        'ok', true, 'elements', el, 'compte_proprietaire', compte));
    exception when others then
      ko_n := ko_n + 1;
      resultats := resultats || jsonb_build_array(jsonb_build_object('rang', rang, 'empreinte', left(encode(sha256(rid::text::bytea), 'hex'), 12),
        'ok', false, 'erreur', left(sqlerrm, 200)));
    end;
  end loop;

  update public.tr_operations_suppression set nb_supprimes = ok_n, nb_echecs = ko_n, fichiers_en_file = fichiers,
    statut = case when ko_n = 0 then 'termine' when ok_n = 0 then 'echec' else 'partiel' end, resultat = resultats where id = op;
  perform public.tr_journaliser('suppression', 'restaurants', jsonb_build_object('demandes', array_length(ids, 1)),
    jsonb_build_object('supprimes', ok_n, 'echecs', ko_n, 'fichiers_en_file', fichiers),
    case when ko_n = 0 then 'succes' when ok_n = 0 then 'echec' else 'partiel' end, jsonb_build_object('operation', op));
  -- Le résultat détaillé (avec noms) n'est rendu qu'à l'écran ; la base ne garde que rangs et empreintes.
  return jsonb_build_object('operation', op, 'supprimes', ok_n, 'echecs', ko_n, 'fichiers_en_file', fichiers, 'resultats', resultats);
end $$;

-- File des fichiers (lue et mise à jour par la fonction serveur admin-suppression-fichiers)
create or replace function public.tr_admin_fichiers_en_attente(p_operation uuid default null)
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  perform public.tr_exiger_admin_plateforme();
  return jsonb_build_object('en_attente', (select count(*) from public.tr_fichiers_a_supprimer where statut = 'en_attente' and (p_operation is null or operation_id = p_operation)),
    'echecs', (select count(*) from public.tr_fichiers_a_supprimer where statut = 'echec' and (p_operation is null or operation_id = p_operation)),
    'supprimes', (select count(*) from public.tr_fichiers_a_supprimer where statut = 'supprime' and (p_operation is null or operation_id = p_operation)));
end $$;

do $grants$
declare f text;
begin
  foreach f in array array['tr_admin_restaurants_gestion(int, text, text, text, text)', 'tr_admin_suppression_apercu(uuid[])',
     'tr_admin_supprimer_restaurants(uuid, uuid[], text, boolean)', 'tr_admin_fichiers_en_attente(uuid)'] loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $grants$;

commit;
