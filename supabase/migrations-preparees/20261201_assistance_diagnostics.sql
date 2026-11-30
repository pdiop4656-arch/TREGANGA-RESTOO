-- TerangaResto — ASSISTANCE AUX RESTAURANTS, ÉTAT DES SERVICES, SAUVEGARDES (PRÉPARÉ, NON APPLIQUÉ).
-- Dépend de 20261201_parametres_avances.sql.
--
-- ASSISTANCE : aucun mot de passe n'est jamais demandé au restaurant.
--   1. Le PROPRIÉTAIRE autorise une intervention depuis son gestionnaire : durée (30 min, 2 h ou 24 h),
--      périmètre « lecture » (par défaut) ou « modification » avec la liste des domaines permis
--      (produits, catégories, horaires, vitrine, livraison). Paiements, coordonnées financières, abonnement,
--      personnel et mots de passe ne font JAMAIS partie du périmètre modifiable.
--   2. L'administrateur de la plateforme ouvre la fiche « Mode assistance » : lecture des données de CE
--      restaurant uniquement, tant que l'autorisation est valide (expiration automatique).
--   3. Chaque ouverture et chaque modification est enregistrée (date, administrateur, restaurant, action,
--      avant/après, résultat). Le propriétaire voit ce journal et peut fermer l'accès à tout moment ;
--      l'administrateur aussi.
begin;

create table if not exists public.tr_acces_assistance (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references public.restaurants(id) on delete cascade,
  accorde_par uuid not null, accorde_le timestamptz not null default now(),
  expire_le timestamptz not null,
  perimetre text not null default 'lecture' check (perimetre in ('lecture', 'modification')),
  domaines text[] not null default '{}',
  motif text,
  revoque_le timestamptz, revoque_par uuid
);
create index if not exists tr_acces_assistance_resto on public.tr_acces_assistance (restaurant_id, expire_le desc);
alter table public.tr_acces_assistance enable row level security;
revoke all on table public.tr_acces_assistance from anon, authenticated;

create table if not exists public.tr_actions_assistance (
  id bigint generated always as identity primary key,
  acces_id uuid references public.tr_acces_assistance(id) on delete cascade,
  restaurant_id uuid not null references public.restaurants(id) on delete cascade,
  admin_id uuid, admin_email text, le timestamptz not null default now(),
  action text not null, cible text, avant jsonb, apres jsonb, resultat text not null default 'succes'
);
alter table public.tr_actions_assistance enable row level security;
revoke all on table public.tr_actions_assistance from anon, authenticated;

create or replace function public.tr__acces_valide(p_acces uuid) returns public.tr_acces_assistance
language sql stable security definer set search_path = public as $$
  select * from public.tr_acces_assistance where id = p_acces and revoque_le is null and expire_le > now();
$$;
revoke all on function public.tr__acces_valide(uuid) from public, anon, authenticated;

-- PROPRIÉTAIRE ---------------------------------------------------------------------------------------
create or replace function public.tr_assistance_accorder(p_restaurant_id uuid, p_minutes int, p_perimetre text, p_domaines text[], p_motif text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare a public.tr_acces_assistance%rowtype; d text[];
begin
  if not exists (select 1 from public.restaurants where id = p_restaurant_id and owner_id = auth.uid()) then
    raise exception 'Seul le propriétaire du restaurant peut autoriser une assistance.' using errcode = '42501';
  end if;
  if p_minutes not in (30, 120, 1440) then raise exception 'Durée invalide (30 min, 2 h ou 24 h).' using errcode = '22023'; end if;
  if p_perimetre not in ('lecture', 'modification') then raise exception 'Périmètre invalide.' using errcode = '22023'; end if;
  select coalesce(array_agg(distinct x), '{}') into d from unnest(coalesce(p_domaines, '{}')) x
   where x in ('produits', 'categories', 'horaires', 'vitrine', 'livraison');
  if p_perimetre = 'modification' and cardinality(d) = 0 then
    raise exception 'Choisissez au moins un domaine que TerangaResto pourra modifier.' using errcode = '22023';
  end if;
  update public.tr_acces_assistance set revoque_le = now(), revoque_par = auth.uid()
    where restaurant_id = p_restaurant_id and revoque_le is null and expire_le > now();
  insert into public.tr_acces_assistance (restaurant_id, accorde_par, expire_le, perimetre, domaines, motif)
    values (p_restaurant_id, auth.uid(), now() + make_interval(mins => p_minutes), p_perimetre,
            case when p_perimetre = 'modification' then d else '{}' end, left(btrim(coalesce(p_motif, '')), 300))
    returning * into a;
  insert into public.tr_actions_assistance (acces_id, restaurant_id, admin_id, action, apres)
    values (a.id, p_restaurant_id, null, 'autorisation_accordee', jsonb_build_object('perimetre', a.perimetre, 'domaines', a.domaines, 'expire_le', a.expire_le));
  return jsonb_build_object('ok', true, 'acces', to_jsonb(a));
end $$;

create or replace function public.tr_assistance_revoquer(p_restaurant_id uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare n int;
begin
  if not exists (select 1 from public.restaurants where id = p_restaurant_id and owner_id = auth.uid()) then
    raise exception 'Seul le propriétaire peut fermer l''accès.' using errcode = '42501';
  end if;
  update public.tr_acces_assistance set revoque_le = now(), revoque_par = auth.uid()
   where restaurant_id = p_restaurant_id and revoque_le is null and expire_le > now();
  get diagnostics n = row_count;
  if n > 0 then insert into public.tr_actions_assistance (restaurant_id, action) values (p_restaurant_id, 'acces_ferme_par_proprietaire'); end if;
  return jsonb_build_object('ok', true, 'fermes', n);
end $$;

create or replace function public.tr_assistance_etat(p_restaurant_id uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if not exists (select 1 from public.restaurants where id = p_restaurant_id and owner_id = auth.uid()) then
    raise exception 'Réservé au propriétaire.' using errcode = '42501';
  end if;
  return jsonb_build_object(
    'acces', (select to_jsonb(a) from public.tr_acces_assistance a where restaurant_id = p_restaurant_id and revoque_le is null and expire_le > now()
              order by accorde_le desc limit 1),
    'journal', coalesce((select jsonb_agg(jsonb_build_object('le', x.le, 'action', x.action, 'cible', x.cible, 'resultat', x.resultat,
                 'par', case when x.admin_id is null then 'Vous' else 'Équipe TerangaResto' end) order by x.le desc)
               from (select * from public.tr_actions_assistance where restaurant_id = p_restaurant_id order by le desc limit 30) x), '[]'::jsonb));
end $$;

-- ADMINISTRATION ---------------------------------------------------------------------------------------
create or replace function public.tr_admin_assistance_liste()
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  perform public.tr_exiger_admin_plateforme();
  return jsonb_build_object(
    'actifs', coalesce((select jsonb_agg(jsonb_build_object('id', a.id, 'restaurant_id', a.restaurant_id, 'restaurant', r.name, 'expire_le', a.expire_le,
        'perimetre', a.perimetre, 'domaines', a.domaines, 'motif', a.motif, 'accorde_le', a.accorde_le) order by a.expire_le)
      from public.tr_acces_assistance a join public.restaurants r on r.id = a.restaurant_id where a.revoque_le is null and a.expire_le > now()), '[]'::jsonb),
    'journal', coalesce((select jsonb_agg(jsonb_build_object('le', x.le, 'restaurant', r.name, 'admin', x.admin_email, 'action', x.action,
        'cible', x.cible, 'avant', x.avant, 'apres', x.apres, 'resultat', x.resultat) order by x.le desc)
      from (select * from public.tr_actions_assistance order by le desc limit 50) x join public.restaurants r on r.id = x.restaurant_id), '[]'::jsonb));
end $$;

create or replace function public.tr__journal_assistance(p_acces public.tr_acces_assistance, p_action text, p_cible text, p_avant jsonb, p_apres jsonb, p_resultat text)
returns void language sql security definer set search_path = public as $$
  insert into public.tr_actions_assistance (acces_id, restaurant_id, admin_id, admin_email, action, cible, avant, apres, resultat)
  values (p_acces.id, p_acces.restaurant_id, auth.uid(), (select lower(email) from auth.users where id = auth.uid()), p_action, p_cible, p_avant, p_apres, p_resultat);
$$;
revoke all on function public.tr__journal_assistance(public.tr_acces_assistance, text, text, jsonb, jsonb, text) from public, anon, authenticated;

-- Ouverture en lecture : uniquement les données de CE restaurant (coordonnées de paiement masquées).
create or replace function public.tr_admin_assistance_ouvrir(p_acces uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare a public.tr_acces_assistance; rid uuid;
begin
  perform public.tr_exiger_admin_plateforme();
  a := public.tr__acces_valide(p_acces);
  if a.id is null then raise exception 'Accès d''assistance expiré, fermé ou inexistant.' using errcode = '42501'; end if;
  rid := a.restaurant_id;
  perform public.tr__journal_assistance(a, 'ouverture_lecture', null, null, null, 'succes');
  perform public.tr_journaliser('assistance', 'ouverture:' || rid, null, jsonb_build_object('acces', a.id, 'perimetre', a.perimetre));
  return jsonb_build_object('acces', to_jsonb(a),
    'restaurant', (select jsonb_build_object('id', r.id, 'nom', r.name, 'slug', r.slug, 'type', r.type, 'adresse', r.address, 'ville', r.city,
        'horaires', r.hours, 'livraison', r.delivery, 'publie', r.is_published, 'abonnement', r.subscription_status, 'formule', r.plan,
        'canal', r.order_notification_channel, 'titre_accueil', r.hero_title, 'sous_titre_accueil', r.hero_subtitle,
        'paiements_actifs', (select coalesce(jsonb_agg(k), '[]'::jsonb) from jsonb_each(coalesce(r.payment_toggles, '{}')) t(k, v)
                             where jsonb_typeof(v) = 'boolean' and v = 'true'::jsonb))
        from public.restaurants r where r.id = rid),
    'categories', coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'cle', c.key, 'libelle', c.label, 'visible', c.visible_on_home) order by c.sort_order)
        from public.categories c where c.restaurant_id = rid), '[]'::jsonb),
    'produits', coalesce((select jsonb_agg(jsonb_build_object('id', p.id, 'nom', p.name, 'categorie', p.cat, 'prix', p.price, 'actif', p.active,
        'disponible', p.available, 'stock', p.stock) order by p.cat, p.name) from public.products p where p.restaurant_id = rid), '[]'::jsonb),
    'commandes_recentes', coalesce((select jsonb_agg(jsonb_build_object('num', o.num, 'le', o.created_at, 'statut', o.status, 'total', o.total, 'type', o.type, 'paiement', o.pay) order by o.created_at desc)
        from (select * from public.orders where restaurant_id = rid order by created_at desc limit 30) o), '[]'::jsonb),
    'personnel', coalesce((select jsonb_agg(jsonb_build_object('nom', s.name, 'role', s.role, 'statut', s.status)) from public.staff s where s.restaurant_id = rid), '[]'::jsonb));
end $$;

-- Modification encadrée : seulement si le propriétaire a donné le périmètre « modification » et le domaine.
create or replace function public.tr_admin_assistance_modifier(p_acces uuid, p_domaine text, p_cible uuid, p_valeurs jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare a public.tr_acces_assistance; avant jsonb; apres jsonb; n int;
begin
  perform public.tr_exiger_admin_plateforme();
  a := public.tr__acces_valide(p_acces);
  if a.id is null then raise exception 'Accès d''assistance expiré, fermé ou inexistant.' using errcode = '42501'; end if;
  if a.perimetre <> 'modification' or not (p_domaine = any (a.domaines)) then
    perform public.tr__journal_assistance(a, 'modification_refusee', p_domaine, null, p_valeurs, 'refuse');
    raise exception 'Le propriétaire n''a pas autorisé de modification dans ce domaine.' using errcode = '42501';
  end if;
  if p_domaine = 'produits' then
    select to_jsonb(p) - 'photo' - 'gallery_photos' into avant from public.products p where id = p_cible and restaurant_id = a.restaurant_id;
    if avant is null then raise exception 'Produit introuvable dans ce restaurant.' using errcode = 'P0002'; end if;
    update public.products set
      name = coalesce(nullif(left(btrim(p_valeurs->>'nom'), 120), ''), name),
      "desc" = coalesce(p_valeurs->>'description', "desc"),
      price = coalesce((p_valeurs->>'prix')::numeric, price),
      available = coalesce((p_valeurs->>'disponible')::boolean, available),
      active = coalesce((p_valeurs->>'actif')::boolean, active),
      stock = coalesce((p_valeurs->>'stock')::int, stock)
    where id = p_cible and restaurant_id = a.restaurant_id;
    select to_jsonb(p) - 'photo' - 'gallery_photos' into apres from public.products p where id = p_cible;
  elsif p_domaine = 'categories' then
    select to_jsonb(c) into avant from public.categories c where id = p_cible and restaurant_id = a.restaurant_id;
    if avant is null then raise exception 'Catégorie introuvable dans ce restaurant.' using errcode = 'P0002'; end if;
    update public.categories set label = coalesce(nullif(left(btrim(p_valeurs->>'libelle'), 80), ''), label),
      visible_on_home = coalesce((p_valeurs->>'visible')::boolean, visible_on_home) where id = p_cible and restaurant_id = a.restaurant_id;
    select to_jsonb(c) into apres from public.categories c where id = p_cible;
  elsif p_domaine in ('horaires', 'vitrine', 'livraison') then
    select jsonb_build_object('hours', hours, 'address', address, 'city', city, 'hero_title', hero_title, 'hero_subtitle', hero_subtitle,
                              'delivery', delivery, 'show_map', show_map, 'maps_link', maps_link) into avant from public.restaurants where id = a.restaurant_id;
    update public.restaurants set
      hours = case when p_domaine = 'horaires' and jsonb_typeof(p_valeurs->'horaires') in ('object','array') then p_valeurs->'horaires' else hours end,
      address = case when p_domaine = 'vitrine' and p_valeurs ? 'adresse' then left(p_valeurs->>'adresse', 200) else address end,
      city = case when p_domaine = 'vitrine' and p_valeurs ? 'ville' then left(p_valeurs->>'ville', 80) else city end,
      hero_title = case when p_domaine = 'vitrine' and p_valeurs ? 'titre_accueil' then left(p_valeurs->>'titre_accueil', 120) else hero_title end,
      hero_subtitle = case when p_domaine = 'vitrine' and p_valeurs ? 'sous_titre_accueil' then left(p_valeurs->>'sous_titre_accueil', 240) else hero_subtitle end,
      delivery = case when p_domaine = 'livraison' and jsonb_typeof(p_valeurs->'livraison') = 'object'
                      then coalesce(delivery, '{}'::jsonb) || ((p_valeurs->'livraison') - 'enabled') else delivery end
    where id = a.restaurant_id;
    select jsonb_build_object('hours', hours, 'address', address, 'city', city, 'hero_title', hero_title, 'hero_subtitle', hero_subtitle,
                              'delivery', delivery, 'show_map', show_map, 'maps_link', maps_link) into apres from public.restaurants where id = a.restaurant_id;
  else
    raise exception 'Domaine non modifiable par l''assistance.' using errcode = '42501';
  end if;
  perform public.tr__journal_assistance(a, 'modification', p_domaine || coalesce(':' || p_cible, ''), avant, apres, 'succes');
  perform public.tr_journaliser('assistance', 'modification:' || a.restaurant_id || ':' || p_domaine, avant, apres);
  return jsonb_build_object('ok', true, 'avant', avant, 'apres', apres);
end $$;

create or replace function public.tr_admin_assistance_fermer(p_acces uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare a public.tr_acces_assistance;
begin
  perform public.tr_exiger_admin_plateforme();
  a := public.tr__acces_valide(p_acces);
  if a.id is null then return jsonb_build_object('ok', true, 'deja_ferme', true); end if;
  update public.tr_acces_assistance set revoque_le = now(), revoque_par = auth.uid() where id = p_acces;
  perform public.tr__journal_assistance(a, 'acces_ferme_par_admin', null, null, null, 'succes');
  perform public.tr_journaliser('assistance', 'fermeture:' || a.restaurant_id, null, jsonb_build_object('acces', a.id));
  return jsonb_build_object('ok', true);
end $$;

-- ÉTAT DES SERVICES ET DIAGNOSTICS ------------------------------------------------------------------------
-- Uniquement des mesures réellement disponibles dans la base. Ce qui ne peut pas être mesuré d'ici
-- (trafic sortant Supabase, Vercel) est indiqué comme tel, sans compteur inventé.
create or replace function public.tr_admin_diagnostics()
returns jsonb language plpgsql stable security definer set search_path = public, cron, net as $$
declare gm record; taches jsonb; notif jsonb; wa jsonb; em jsonb;
begin
  perform public.tr_exiger_admin_plateforme();
  select status, last_error_code, last_verified_at, token_expires_at into gm from public.tr_admin_gmail_connections where connection_key = 'primary';
  -- Seulement les ~6 000 dernières exécutions (≈ 2 jours), lues par la clé primaire (runid) : l'historique complet
  -- (284 Mo non compactés) dépasserait le délai maximal des requêtes.
  with recent as (select d.jobid, d.status, d.start_time from cron.job_run_details d
                   where d.runid > (select max(runid) from cron.job_run_details) - 6000)
  select coalesce(jsonb_agg(jsonb_build_object('tache', j.jobname, 'planification', j.schedule, 'active', j.active,
      'derniere_execution', (select max(r.start_time) from recent r where r.jobid = j.jobid),
      'echecs_24h', (select count(*) from recent r where r.jobid = j.jobid and r.status <> 'succeeded' and r.start_time > now() - interval '24 hours'),
      'executions_24h', (select count(*) from recent r where r.jobid = j.jobid and r.start_time > now() - interval '24 hours')) order by j.jobname), '[]'::jsonb)
    into taches from cron.job j;
  select jsonb_build_object('envoyees_7j', count(*) filter (where status = 'sent'), 'echecs_7j', count(*) filter (where status = 'failed'),
      'en_attente', count(*) filter (where status in ('pending', 'processing')), 'dernier_envoi_reussi', max(sent_at))
    into notif from public.order_notification_deliveries where created_at > now() - interval '7 days' or status in ('pending', 'processing');
  wa := public.tr_canal_effectif('whatsapp'); em := public.tr_canal_effectif('email');
  return jsonb_build_object(
    'mesure_le', now(),
    'services', jsonb_build_array(
      jsonb_build_object('service', 'Base de données', 'etat', 'fonctionnel', 'detail', 'Requête de diagnostic exécutée.'),
      jsonb_build_object('service', 'Stockage', 'etat', 'fonctionnel', 'detail', (select count(*) || ' fichiers, ' || pg_size_pretty(coalesce(sum((metadata->>'size')::bigint), 0)) from storage.objects)),
      jsonb_build_object('service', 'Tâches automatiques', 'etat', case when exists (select 1 from jsonb_array_elements(taches) t where (t->>'echecs_24h')::int > 0) then 'erreur_a_examiner' else 'fonctionnel' end,
                         'detail', jsonb_array_length(taches) || ' tâches planifiées'),
      jsonb_build_object('service', 'Gmail (e-mails collectifs)', 'etat',
          case when gm.status is null then 'indisponible' when gm.status <> 'connected' then 'erreur_a_examiner'
               when gm.last_verified_at is null or gm.last_verified_at < now() - interval '7 days' then 'erreur_a_examiner' else 'fonctionnel' end,
          'detail', coalesce('Statut enregistré : ' || gm.status || coalesce(', erreur : ' || gm.last_error_code, '') || ', dernière vérification réussie : ' || to_char(gm.last_verified_at, 'DD/MM/YYYY HH24:MI')
                    || case when gm.last_verified_at < now() - interval '7 days' then ' — autorisation Google probablement expirée : reconnectez Gmail.' else '' end, 'Aucune connexion')),
      jsonb_build_object('service', 'WhatsApp et son fournisseur', 'etat', case when (wa->>'utilisable')::boolean then 'fonctionnel'
          when wa->>'etat_force' = 'desactive' then 'desactive_volontairement' else 'indisponible' end, 'detail', coalesce(wa->>'message', 'Canal utilisable')),
      jsonb_build_object('service', 'E-mail des commandes (Resend)', 'etat', case when (em->>'utilisable')::boolean then 'fonctionnel' else 'indisponible' end,
          'detail', 'État déclaré dans Paramètres avancés ; la réception réelle se vérifie par un test d''envoi.'),
      jsonb_build_object('service', 'Notifications automatiques', 'etat', case when (notif->>'echecs_7j')::int > 0 and coalesce((notif->>'envoyees_7j')::int, 0) = 0 then 'erreur_a_examiner'
          when (notif->>'echecs_7j')::int > 0 then 'degrade' else 'fonctionnel' end, 'detail', notif),
      jsonb_build_object('service', 'PayTech', 'etat', case when exists (select 1 from public.payments where status = 'confirmed' and confirmed_at > now() - interval '30 days') then 'fonctionnel' else 'non_teste' end,
          'detail', jsonb_build_object('dernier_paiement_confirme', (select max(confirmed_at) from public.payments where status = 'confirmed'),
              'en_attente', (select count(*) from public.payments where status in ('pending', 'pending_payment')),
              'echecs_7j', (select count(*) from public.payments where status = 'failed' and created_at > now() - interval '7 days'))),
      jsonb_build_object('service', 'Vercel', 'etat', 'non_verifiable_ici', 'detail', 'Non mesurable depuis la base : consulter le tableau de bord Vercel.'),
      jsonb_build_object('service', 'Fonctions Edge', 'etat', 'non_verifiable_ici', 'detail', 'Journaux dans le tableau de bord Supabase (Edge Functions › Logs).')),
    'taches', taches,
    'quotas', jsonb_build_object(
      'base_octets', pg_database_size(current_database()), 'base_limite_octets', 500 * 1024 * 1024,
      'historique_taches_octets', pg_total_relation_size('cron.job_run_details'::regclass),
      'stockage_octets', (select coalesce(sum((metadata->>'size')::bigint), 0) from storage.objects), 'stockage_limite_octets', 1024 * 1024 * 1024,
      'trafic_sortant', 'Non fourni par la base : voir Supabase › Usage (5 Go non mis en cache + 5 Go en cache par mois sur l''offre gratuite).'),
    'notifications', notif);
end $$;

-- SAUVEGARDES : journal des sauvegardes réalisées hors de la base (script tools/sauvegarde/).
create table if not exists public.tr_sauvegardes (
  id bigint generated always as identity primary key,
  faite_le timestamptz not null, type text not null default 'pg_dump chiffré',
  taille_octets bigint, empreinte_sha256 text, emplacement text not null,
  restauration_testee_le timestamptz, note text, declaree_par uuid, declaree_le timestamptz not null default now()
);
alter table public.tr_sauvegardes enable row level security;
revoke all on table public.tr_sauvegardes from anon, authenticated;

create or replace function public.tr_admin_sauvegardes(p_declarer jsonb default null)
returns jsonb language plpgsql security definer set search_path = public as $$
begin
  perform public.tr_exiger_admin_plateforme();
  if p_declarer is not null then
    insert into public.tr_sauvegardes (faite_le, taille_octets, empreinte_sha256, emplacement, restauration_testee_le, note, declaree_par)
    values ((p_declarer->>'faite_le')::timestamptz, (p_declarer->>'taille_octets')::bigint, left(p_declarer->>'empreinte_sha256', 64),
            left(p_declarer->>'emplacement', 200), (p_declarer->>'restauration_testee_le')::timestamptz, left(p_declarer->>'note', 500), auth.uid());
    perform public.tr_journaliser('configuration', 'sauvegarde declaree', null, p_declarer);
  end if;
  return jsonb_build_object('sauvegardes', coalesce((select jsonb_agg(to_jsonb(s) order by s.faite_le desc) from (select * from public.tr_sauvegardes order by faite_le desc limit 20) s), '[]'::jsonb),
    'sauvegarde_automatique_supabase', false,
    'explication', 'L''offre gratuite de Supabase ne réalise aucune sauvegarde automatique. Les sauvegardes sont faites par le script chiffré tools/sauvegarde/ et déclarées ici.');
end $$;

do $grants$
declare f text;
begin
  foreach f in array array['tr_assistance_accorder(uuid, int, text, text[], text)', 'tr_assistance_revoquer(uuid)', 'tr_assistance_etat(uuid)',
     'tr_admin_assistance_liste()', 'tr_admin_assistance_ouvrir(uuid)', 'tr_admin_assistance_modifier(uuid, text, uuid, jsonb)', 'tr_admin_assistance_fermer(uuid)',
     'tr_admin_diagnostics()', 'tr_admin_sauvegardes(jsonb)'] loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $grants$;

commit;
