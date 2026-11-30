-- TerangaResto — PARAMÈTRES AVANCÉS : centre de contrôle de la plateforme (PRÉPARÉ, NON APPLIQUÉ).
-- Contenu :
--   1. Administrateurs de la plateforme (table protégée) + fonction de contrôle tr_est_admin_plateforme().
--   2. Journal des modifications (ajout seulement : ni modification ni suppression, même par le serveur).
--   3. Canaux de notification (WhatsApp, e-mail, extensible) : disponibilité, défaut, verrouillage, messages.
--   4. Fonctionnalités activables (moyens de paiement, livraison, avis, domaines) : même modèle.
--   5. Application RÉELLE dans la base : déclencheurs sur restaurants, commandes, envois, avis, domaines.
--      Le navigateur ne peut pas contourner un verrouillage : la base refuse la modification.
--   6. Fonctions d'administration (SECURITY DEFINER) : refusent tout appel qui ne vient pas d'un
--      administrateur de la plateforme ; chaque changement est inscrit au journal.
--   7. Fonction publique tr_parametres_publics() : état effectif + messages, sans donnée sensible.
-- État initial (P8 de la mission) : aucun fournisseur WhatsApp automatique n'est prêt → WhatsApp
-- « désactivé pour toute la plateforme ». Appliquer cette migration NE modifie PAS encore le canal des
-- restaurants existants : l'administrateur applique la décision aux existants depuis Paramètres avancés
-- (fonction tr_admin_pa_enregistrer_canal, portée « existants » ou « tous »). En attendant, l'envoi
-- WhatsApp est de toute façon bloqué par la base (déclencheur sur order_notification_deliveries).
begin;

-- 1. ADMINISTRATEURS DE LA PLATEFORME --------------------------------------------------------------
create table if not exists public.tr_admins_plateforme (
  user_id uuid primary key references auth.users(id) on delete cascade,
  ajoute_le timestamptz not null default now()
);
alter table public.tr_admins_plateforme enable row level security;
revoke all on table public.tr_admins_plateforme from anon, authenticated;
-- Les deux comptes administrateurs déjà autorisés par admin-console-api (liste blanche serveur).
insert into public.tr_admins_plateforme (user_id)
  select id from auth.users
   where lower(email) in ('pdiop4656@gmail.com', 'jawlinersenegal@gmail.com') and email_confirmed_at is not null
on conflict do nothing;

create or replace function public.tr_est_admin_plateforme()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.tr_admins_plateforme a join auth.users u on u.id = a.user_id
                 where a.user_id = auth.uid() and u.email_confirmed_at is not null);
$$;
revoke all on function public.tr_est_admin_plateforme() from public, anon;
grant execute on function public.tr_est_admin_plateforme() to authenticated;

create or replace function public.tr_exiger_admin_plateforme()
returns void language plpgsql stable security definer set search_path = public as $$
begin
  if not public.tr_est_admin_plateforme() then
    raise exception 'Accès réservé à l''administration de la plateforme.' using errcode = '42501';
  end if;
end $$;
revoke all on function public.tr_exiger_admin_plateforme() from public, anon, authenticated;

-- 2. JOURNAL DES MODIFICATIONS ---------------------------------------------------------------------
create table if not exists public.tr_journal_plateforme (
  id bigint generated always as identity primary key,
  cree_le timestamptz not null default now(),
  admin_id uuid,
  admin_email text,
  categorie text not null,            -- canal, fonctionnalite, message, modele_email, suppression, assistance, configuration, tache
  element text not null,
  ancienne_valeur jsonb,
  nouvelle_valeur jsonb,
  resultat text not null default 'succes',
  details jsonb
);
create index if not exists tr_journal_plateforme_date on public.tr_journal_plateforme (cree_le desc);
create index if not exists tr_journal_plateforme_cat on public.tr_journal_plateforme (categorie, cree_le desc);
alter table public.tr_journal_plateforme enable row level security;
revoke all on table public.tr_journal_plateforme from anon, authenticated;

create or replace function public.tr_journal_inalterable()
returns trigger language plpgsql as $$
begin
  raise exception 'Le journal de la plateforme ne peut être ni modifié ni effacé.' using errcode = '42501';
end $$;
drop trigger if exists tr_journal_inalterable on public.tr_journal_plateforme;
create trigger tr_journal_inalterable before update or delete on public.tr_journal_plateforme
  for each row execute function public.tr_journal_inalterable();

create or replace function public.tr_journaliser(p_categorie text, p_element text, p_ancien jsonb, p_nouveau jsonb,
                                                 p_resultat text default 'succes', p_details jsonb default null)
returns void language plpgsql security definer set search_path = public as $$
begin
  insert into public.tr_journal_plateforme (admin_id, admin_email, categorie, element, ancienne_valeur, nouvelle_valeur, resultat, details)
  values (auth.uid(), (select lower(email) from auth.users where id = auth.uid()), p_categorie, left(p_element, 200),
          p_ancien, p_nouveau, p_resultat, p_details);
end $$;
revoke all on function public.tr_journaliser(text, text, jsonb, jsonb, text, jsonb) from public, anon, authenticated;

-- 3. CANAUX ---------------------------------------------------------------------------------------
create table if not exists public.tr_canaux_plateforme (
  canal text primary key check (canal ~ '^[a-z][a-z0-9_]{1,30}$'),
  libelle text not null,
  description text,
  ordre int not null default 100,
  disponible boolean not null default true,              -- proposé sur la plateforme
  actif_par_defaut boolean not null default false,       -- choisi automatiquement à la création d'un restaurant
  modifiable_par_restaurant boolean not null default true,
  etat_force text not null default 'aucun' check (etat_force in ('aucun', 'active', 'desactive')),
  etat_service text not null default 'normal' check (etat_service in ('normal', 'maintenance', 'panne')),
  fournisseur text,                                       -- ex. resend, wasender, meta_cloud
  fournisseur_pret boolean not null default false,        -- fournisseur connecté ET testé
  messages jsonb not null default '{}'::jsonb,
  maj_par uuid,
  maj_le timestamptz not null default now()
);
alter table public.tr_canaux_plateforme enable row level security;
revoke all on table public.tr_canaux_plateforme from anon, authenticated;

insert into public.tr_canaux_plateforme (canal, libelle, description, ordre, disponible, actif_par_defaut, modifiable_par_restaurant,
                                         etat_force, etat_service, fournisseur, fournisseur_pret, messages) values
 ('email', 'E-mail', 'Notification de nouvelle commande envoyée à l''adresse e-mail vérifiée du restaurant.', 10,
  true, true, true, 'aucun', 'normal', 'resend', true,
  jsonb_build_object(
   'desactive_global', 'Le canal e-mail est temporairement indisponible. Vous pourrez l''activer à nouveau lorsque le service sera rétabli. Merci de réessayer plus tard.',
   'maintenance', 'Le canal e-mail est en maintenance. Les notifications reprendront automatiquement à la fin de l''intervention.',
   'panne', 'Notre fournisseur d''e-mails rencontre une panne. Vos commandes restent enregistrées dans votre gestionnaire.',
   'activation_impossible', 'Ce canal ne peut pas être modifié pour le moment.',
   'attente_admin', 'Ce canal attend une intervention de l''équipe TerangaResto. Nous revenons vers vous rapidement.')),
 ('whatsapp', 'WhatsApp', 'Notification automatique de nouvelle commande envoyée sur WhatsApp au restaurant.', 20,
  false, false, false, 'desactive', 'normal', 'aucun', false,
  jsonb_build_object(
   'desactive_global', 'Le canal WhatsApp est temporairement indisponible. Vous pourrez l''activer à nouveau lorsque le service sera rétabli. Merci de réessayer plus tard.',
   'maintenance', 'Le canal WhatsApp est en maintenance. Les notifications reprendront automatiquement à la fin de l''intervention.',
   'panne', 'Notre fournisseur WhatsApp rencontre une panne. Vos commandes restent enregistrées dans votre gestionnaire et vous pouvez utiliser l''e-mail.',
   'activation_impossible', 'Le canal WhatsApp ne peut pas être activé pour le moment. Utilisez l''e-mail pour recevoir vos commandes.',
   'attente_admin', 'L''activation de WhatsApp attend une intervention de l''équipe TerangaResto. Merci de réessayer plus tard.'))
on conflict (canal) do nothing;

-- État effectif d'un canal (utilisable ? verrouillé ? message à afficher).
create or replace function public.tr_canal_effectif(p_canal text)
returns jsonb language sql stable security definer set search_path = public as $$
  select case when c.canal is null then
           jsonb_build_object('canal', p_canal, 'connu', false, 'utilisable', false, 'verrouille', true,
                              'message', 'Canal inconnu.')
         else jsonb_build_object(
           'canal', c.canal, 'connu', true, 'libelle', c.libelle,
           'utilisable', (c.disponible and c.etat_force <> 'desactive' and c.etat_service = 'normal' and c.fournisseur_pret),
           'verrouille', (c.etat_force <> 'aucun' or not c.modifiable_par_restaurant
                          or not (c.disponible and c.etat_force <> 'desactive' and c.etat_service = 'normal' and c.fournisseur_pret)),
           'etat_force', c.etat_force, 'etat_service', c.etat_service, 'actif_par_defaut', c.actif_par_defaut,
           'message', case
             when not c.disponible or c.etat_force = 'desactive' then c.messages->>'desactive_global'
             when c.etat_service = 'maintenance' then c.messages->>'maintenance'
             when c.etat_service = 'panne' then c.messages->>'panne'
             when not c.fournisseur_pret then c.messages->>'attente_admin'
             when c.etat_force = 'active' or not c.modifiable_par_restaurant then c.messages->>'activation_impossible'
             else null end)
         end
  from (select p_canal as k) x left join public.tr_canaux_plateforme c on c.canal = x.k;
$$;
revoke all on function public.tr_canal_effectif(text) from public;
grant execute on function public.tr_canal_effectif(text) to anon, authenticated;

-- Canal attribué à un nouveau restaurant : canal imposé (forcé « activé ») s'il est utilisable, sinon le
-- premier canal « activé par défaut » utilisable, sinon aucun.
create or replace function public.tr_canal_par_defaut()
returns text language sql stable security definer set search_path = public as $$
  select coalesce(
    (select canal from public.tr_canaux_plateforme c where c.etat_force = 'active'
        and (public.tr_canal_effectif(c.canal)->>'utilisable')::boolean order by ordre limit 1),
    (select canal from public.tr_canaux_plateforme c where c.actif_par_defaut
        and (public.tr_canal_effectif(c.canal)->>'utilisable')::boolean order by ordre limit 1));
$$;
revoke all on function public.tr_canal_par_defaut() from public, anon, authenticated;

-- 4. FONCTIONNALITÉS ------------------------------------------------------------------------------
create table if not exists public.tr_fonctionnalites_plateforme (
  cle text primary key check (cle ~ '^[a-z][a-z0-9_]{1,40}$'),
  libelle text not null,
  description text not null,
  consequence text not null,           -- ce que la désactivation / le verrouillage change pour les restaurants
  categorie text not null default 'general',
  sensible boolean not null default false,
  ordre int not null default 100,
  autorisee boolean not null default true,              -- false = désactivée pour toute la plateforme
  active_par_defaut boolean not null default true,      -- état choisi pour un nouveau restaurant
  modifiable_par_restaurant boolean not null default true,
  forcage_actif_possible boolean not null default false,-- « toujours activée » n'a de sens que si rien n'est à configurer
  etat_force text not null default 'aucun' check (etat_force in ('aucun', 'active', 'desactive')),
  controle_serveur text not null,      -- où la base applique la règle
  message text,
  maj_par uuid,
  maj_le timestamptz not null default now()
);
alter table public.tr_fonctionnalites_plateforme enable row level security;
revoke all on table public.tr_fonctionnalites_plateforme from anon, authenticated;

insert into public.tr_fonctionnalites_plateforme (cle, libelle, description, consequence, categorie, sensible, ordre,
    active_par_defaut, forcage_actif_possible, controle_serveur, message) values
 ('paiement_wave', 'Paiement Wave', 'Le client peut choisir Wave à la commande (lien Wave du restaurant).',
  'Désactivée : Wave disparaît des vitrines, les restaurants ne peuvent plus l''activer et toute commande payée par Wave est refusée par le serveur.',
  'paiements', true, 10, false, false, 'restaurants.payment_toggles.wave + commandes (orders.pay = wave)',
  'Le paiement Wave est temporairement indisponible sur TerangaResto.'),
 ('paiement_orange_money', 'Paiement Orange Money', 'Le client peut choisir Orange Money à la commande.',
  'Désactivée : Orange Money disparaît des vitrines, ne peut plus être activé et toute commande Orange Money est refusée.',
  'paiements', true, 20, false, false, 'restaurants.payment_toggles.orange_money + commandes (orders.pay = orange_money)',
  'Le paiement Orange Money est temporairement indisponible sur TerangaResto.'),
 ('paiement_card', 'Paiement par carte', 'Le client peut indiquer un paiement par carte bancaire.',
  'Désactivée : la carte disparaît des vitrines et toute commande « carte » est refusée.',
  'paiements', true, 30, false, false, 'restaurants.payment_toggles.card + commandes (orders.pay = card)',
  'Le paiement par carte est temporairement indisponible.'),
 ('paiement_cash', 'Paiement en espèces', 'Le client paie en espèces au restaurant.',
  'Désactivée : les espèces disparaissent des vitrines et toute commande « espèces » est refusée. À n''utiliser qu''en cas de nécessité.',
  'paiements', true, 40, true, true, 'restaurants.payment_toggles.cash + commandes (orders.pay = cash)',
  'Le paiement en espèces est temporairement indisponible.'),
 ('paiement_on_delivery', 'Paiement à la livraison', 'Le client paie au livreur.',
  'Désactivée : l''option disparaît des vitrines et toute commande « paiement à la livraison » est refusée.',
  'paiements', true, 50, true, true, 'restaurants.payment_toggles.on_delivery + commandes (orders.pay = on_delivery)',
  'Le paiement à la livraison est temporairement indisponible.'),
 ('livraison', 'Livraison', 'Le restaurant peut proposer la livraison à domicile.',
  'Désactivée : la livraison est retirée des restaurants et ne peut plus être activée ; à emporter et sur place restent disponibles.',
  'commandes', true, 60, true, false, 'restaurants.delivery.enabled',
  'La livraison est temporairement indisponible sur TerangaResto.'),
 ('avis_clients', 'Avis clients', 'Les clients peuvent laisser un avis après leur commande.',
  'Désactivée : aucun nouvel avis ne peut être déposé (les avis existants restent visibles).',
  'vitrine', false, 70, true, true, 'reviews (insertion refusée)',
  'Les avis sont temporairement indisponibles.'),
 ('domaines_personnalises', 'Domaines personnalisés', 'Les restaurants peuvent commander un nom de domaine.',
  'Désactivée : aucune nouvelle commande de domaine n''est acceptée (les domaines existants ne sont pas touchés).',
  'vitrine', true, 80, true, true, 'domain_orders (insertion refusée)',
  'La commande de domaines personnalisés est temporairement indisponible.')
on conflict (cle) do nothing;

create or replace function public.tr_fonction_effective(p_cle text)
returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce((select jsonb_build_object(
      'cle', f.cle, 'libelle', f.libelle,
      'autorisee', (f.autorisee and f.etat_force <> 'desactive'),
      'verrouillee', (f.etat_force <> 'aucun' or not f.modifiable_par_restaurant or not f.autorisee),
      'etat_force', case when not f.autorisee then 'desactive' else f.etat_force end,
      'active_par_defaut', f.active_par_defaut,
      'message', case when not (f.autorisee and f.etat_force <> 'desactive') then f.message end)
    from public.tr_fonctionnalites_plateforme f where f.cle = p_cle),
    jsonb_build_object('cle', p_cle, 'autorisee', true, 'verrouillee', false, 'etat_force', 'aucun'));
$$;
revoke all on function public.tr_fonction_effective(text) from public;
grant execute on function public.tr_fonction_effective(text) to anon, authenticated;

-- Valeur imposée pour une fonctionnalité verrouillée (null = libre).
create or replace function public.tr_fonction_valeur_imposee(p_cle text)
returns boolean language sql stable security definer set search_path = public as $$
  select case when not (e->>'autorisee')::boolean then false
              when e->>'etat_force' = 'active' then true
              when (e->>'verrouillee')::boolean then (e->>'active_par_defaut')::boolean
              else null end
  from (select public.tr_fonction_effective(p_cle) e) x;
$$;
revoke all on function public.tr_fonction_valeur_imposee(text) from public, anon, authenticated;

-- 5. APPLICATION DANS LA BASE ---------------------------------------------------------------------
-- 5a. Restaurants : canal et fonctionnalités. Nommé « zz_ » pour passer APRÈS les déclencheurs
--     existants (ordre alphabétique), notamment trg_default_order_notification_channel.
-- Exécutée avec les droits de l'appelant (PAS security definer) : current_user distingue ainsi un appel
-- direct du navigateur (anon / authenticated) d'une fonction serveur (propriétaire postgres / service_role).
create or replace function public.tr_appliquer_parametres_restaurant()
returns trigger language plpgsql set search_path = public as $$
declare
  navigateur boolean := current_user in ('anon', 'authenticated');
  e jsonb; cle text; imposee boolean; avant boolean; apres boolean;
  paiements constant text[] := array['wave', 'orange_money', 'card', 'cash', 'on_delivery'];
begin
  -- Canal de notification ---------------------------------------------------------------------
  if tg_op = 'INSERT' then
    new.order_notification_channel := public.tr_canal_par_defaut();
    -- Canal e-mail sans adresse : l'adresse confirmée du propriétaire est utilisée (comme le gestionnaire).
    if new.order_notification_channel = 'email' and coalesce(new.order_notification_email, '') = '' then
      select lower(u.email), true into new.order_notification_email, new.order_notification_email_verified
        from auth.users u where u.id = new.owner_id and u.email_confirmed_at is not null;
      new.order_notification_email_verified := coalesce(new.order_notification_email_verified, false);
    end if;
  elsif new.order_notification_channel is distinct from old.order_notification_channel and navigateur
        and not public.tr_est_admin_plateforme() then
    if new.order_notification_channel is not null then
      e := public.tr_canal_effectif(new.order_notification_channel);
      if not (e->>'utilisable')::boolean or ((e->>'verrouille')::boolean and coalesce(e->>'etat_force','') <> 'active') then
        raise exception '%', coalesce(e->>'message', 'Ce canal ne peut pas être activé.') using errcode = '42501';
      end if;
    end if;
    if old.order_notification_channel is not null then
      e := public.tr_canal_effectif(old.order_notification_channel);
      if e->>'etat_force' = 'active' and (e->>'utilisable')::boolean then
        raise exception '%', coalesce(e->>'message', 'Ce canal est imposé par la plateforme.') using errcode = '42501';
      end if;
    end if;
  end if;

  -- Moyens de paiement ------------------------------------------------------------------------
  if jsonb_typeof(coalesce(new.payment_toggles, '{}'::jsonb)) = 'object' then
    foreach cle in array paiements loop
      imposee := public.tr_fonction_valeur_imposee('paiement_' || cle);
      apres := coalesce((new.payment_toggles->>cle)::boolean, false);
      if tg_op = 'INSERT' then
        if imposee is not null then
          new.payment_toggles := jsonb_set(coalesce(new.payment_toggles, '{}'::jsonb), array[cle], to_jsonb(imposee));
        elsif not (new.payment_toggles ? cle) then
          new.payment_toggles := jsonb_set(coalesce(new.payment_toggles, '{}'::jsonb), array[cle],
            to_jsonb((public.tr_fonction_effective('paiement_' || cle)->>'active_par_defaut')::boolean));
        end if;
      elsif navigateur and imposee is not null then
        avant := coalesce((old.payment_toggles->>cle)::boolean, false);
        if apres is distinct from avant and apres is distinct from imposee then
          raise exception '%', coalesce(public.tr_fonction_effective('paiement_' || cle)->>'message',
            'Ce moyen de paiement est verrouillé par la plateforme.') using errcode = '42501';
        end if;
      end if;
    end loop;
  end if;

  -- Livraison ---------------------------------------------------------------------------------
  imposee := public.tr_fonction_valeur_imposee('livraison');
  if imposee is not null and jsonb_typeof(coalesce(new.delivery, '{}'::jsonb)) = 'object' then
    apres := coalesce((new.delivery->>'enabled')::boolean, false);
    if tg_op = 'INSERT' then
      new.delivery := jsonb_set(coalesce(new.delivery, '{}'::jsonb), '{enabled}', to_jsonb(imposee));
    elsif navigateur and apres is distinct from coalesce((old.delivery->>'enabled')::boolean, false)
          and apres is distinct from imposee then
      raise exception '%', coalesce(public.tr_fonction_effective('livraison')->>'message',
        'La livraison est verrouillée par la plateforme.') using errcode = '42501';
    end if;
  end if;
  return new;
end $$;
drop trigger if exists zz_tr_appliquer_parametres_restaurant on public.restaurants;
create trigger zz_tr_appliquer_parametres_restaurant
  before insert or update of order_notification_channel, payment_toggles, delivery on public.restaurants
  for each row execute function public.tr_appliquer_parametres_restaurant();

-- 5b. Commandes : un moyen de paiement désactivé pour la plateforme est refusé (filet de sécurité).
create or replace function public.tr_controle_commande_plateforme()
returns trigger language plpgsql security definer set search_path = public as $$
declare e jsonb;
begin
  if new.pay is not null and exists (select 1 from public.tr_fonctionnalites_plateforme where cle = 'paiement_' || new.pay) then
    e := public.tr_fonction_effective('paiement_' || new.pay);
    if not (e->>'autorisee')::boolean then
      raise exception '%', coalesce(e->>'message', 'Ce moyen de paiement est indisponible.') using errcode = '42501';
    end if;
  end if;
  return new;
end $$;
drop trigger if exists zz_tr_controle_commande_plateforme on public.orders;
create trigger zz_tr_controle_commande_plateforme before insert on public.orders
  for each row execute function public.tr_controle_commande_plateforme();

-- 5c. Envois de notifications : un canal inutilisable ne peut plus rien envoyer, même pour un restaurant
--     qui l'avait choisi avant le verrouillage. La fonction d'envoi reçoit une erreur et n'envoie rien.
create or replace function public.tr_controle_envoi_canal()
returns trigger language plpgsql security definer set search_path = public as $$
declare e jsonb;
begin
  if new.status in ('pending', 'processing') then
    e := public.tr_canal_effectif(new.channel);
    if not (e->>'utilisable')::boolean then
      raise exception 'CANAL_DESACTIVE_PLATEFORME: %', coalesce(e->>'message', new.channel) using errcode = '42501';
    end if;
  end if;
  return new;
end $$;
drop trigger if exists zz_tr_controle_envoi_canal on public.order_notification_deliveries;
create trigger zz_tr_controle_envoi_canal before insert or update of status on public.order_notification_deliveries
  for each row execute function public.tr_controle_envoi_canal();

-- 5d. Avis et domaines.
create or replace function public.tr_controle_fonction_insertion()
returns trigger language plpgsql security definer set search_path = public as $$
declare e jsonb;
begin
  e := public.tr_fonction_effective(tg_argv[0]);
  if not (e->>'autorisee')::boolean then
    raise exception '%', coalesce(e->>'message', 'Fonctionnalité indisponible.') using errcode = '42501';
  end if;
  return new;
end $$;
drop trigger if exists zz_tr_controle_avis on public.reviews;
create trigger zz_tr_controle_avis before insert on public.reviews
  for each row execute function public.tr_controle_fonction_insertion('avis_clients');
drop trigger if exists zz_tr_controle_domaines on public.domain_orders;
create trigger zz_tr_controle_domaines before insert on public.domain_orders
  for each row execute function public.tr_controle_fonction_insertion('domaines_personnalises');

-- 6. FONCTION PUBLIQUE (gestionnaire des restaurants) -----------------------------------------------
create or replace function public.tr_parametres_publics()
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'canaux', coalesce((select jsonb_agg(public.tr_canal_effectif(canal) order by ordre) from public.tr_canaux_plateforme), '[]'::jsonb),
    'fonctionnalites', coalesce((select jsonb_agg(public.tr_fonction_effective(cle) order by ordre) from public.tr_fonctionnalites_plateforme), '[]'::jsonb));
$$;
revoke all on function public.tr_parametres_publics() from public;
grant execute on function public.tr_parametres_publics() to anon, authenticated;

-- 7. FONCTIONS D'ADMINISTRATION ---------------------------------------------------------------------
create or replace function public.tr_admin_pa_reglages()
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  perform public.tr_exiger_admin_plateforme();
  return jsonb_build_object(
    'canaux', coalesce((select jsonb_agg(to_jsonb(c) || jsonb_build_object('effectif', public.tr_canal_effectif(c.canal),
        'restaurants_utilisant', (select count(*) from public.restaurants r where r.order_notification_channel = c.canal))
        order by c.ordre) from public.tr_canaux_plateforme c), '[]'::jsonb),
    'fonctionnalites', coalesce((select jsonb_agg(to_jsonb(f) || jsonb_build_object('effectif', public.tr_fonction_effective(f.cle)) order by f.ordre)
        from public.tr_fonctionnalites_plateforme f), '[]'::jsonb),
    'restaurants_sans_canal', (select count(*) from public.restaurants where order_notification_channel is null));
end $$;

-- Impact d'un changement de canal avant enregistrement (affiché dans la fenêtre de confirmation).
create or replace function public.tr_admin_pa_impact_canal(p_canal text)
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  perform public.tr_exiger_admin_plateforme();
  return jsonb_build_object(
    'restaurants_utilisant', (select count(*) from public.restaurants where order_notification_channel = p_canal),
    'restaurants_total', (select count(*) from public.restaurants),
    'envois_en_attente', (select count(*) from public.order_notification_deliveries where channel = p_canal and status in ('pending','processing')));
end $$;

-- Enregistrement d'un canal. p_portee : 'nouveaux' (réglages seulement), 'existants' ou 'tous'
-- (réglages + mise en conformité des restaurants existants).
create or replace function public.tr_admin_pa_enregistrer_canal(p_canal text, p_reglages jsonb, p_portee text default 'tous')
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  avant jsonb; apres jsonb; e jsonb; repli text; n_bascules int := 0; n_forces int := 0; n_envois int := 0; n_courriels int := 0;
  m jsonb;
begin
  perform public.tr_exiger_admin_plateforme();
  if p_portee not in ('nouveaux', 'existants', 'tous') then raise exception 'Portée invalide.' using errcode = '22023'; end if;
  select to_jsonb(c) into avant from public.tr_canaux_plateforme c where canal = p_canal for update;
  if avant is null then raise exception 'Canal inconnu.' using errcode = 'P0002'; end if;
  m := coalesce(p_reglages->'messages', avant->'messages');
  if jsonb_typeof(m) <> 'object' then raise exception 'Messages invalides.' using errcode = '22023'; end if;
  m := (select coalesce(jsonb_object_agg(k, left(btrim(v), 600)), '{}'::jsonb) from jsonb_each_text(m) t(k, v)
        where k in ('desactive_global','maintenance','panne','activation_impossible','attente_admin'));
  update public.tr_canaux_plateforme set
    disponible = coalesce((p_reglages->>'disponible')::boolean, disponible),
    actif_par_defaut = coalesce((p_reglages->>'actif_par_defaut')::boolean, actif_par_defaut),
    modifiable_par_restaurant = coalesce((p_reglages->>'modifiable_par_restaurant')::boolean, modifiable_par_restaurant),
    etat_force = coalesce(p_reglages->>'etat_force', etat_force),
    etat_service = coalesce(p_reglages->>'etat_service', etat_service),
    fournisseur = coalesce(nullif(left(btrim(p_reglages->>'fournisseur'), 40), ''), fournisseur),
    fournisseur_pret = coalesce((p_reglages->>'fournisseur_pret')::boolean, fournisseur_pret),
    messages = messages || m,
    maj_par = auth.uid(), maj_le = now()
  where canal = p_canal;
  select to_jsonb(c) into apres from public.tr_canaux_plateforme c where canal = p_canal;
  e := public.tr_canal_effectif(p_canal);

  if p_portee in ('existants', 'tous') then
    if not (e->>'utilisable')::boolean then
      -- Canal inutilisable : les restaurants qui l'utilisaient passent au premier autre canal utilisable.
      select canal into repli from public.tr_canaux_plateforme c where c.canal <> p_canal
        and (public.tr_canal_effectif(c.canal)->>'utilisable')::boolean order by (c.etat_force = 'active') desc, c.actif_par_defaut desc, c.ordre limit 1;
      if repli = 'email' then
        -- Sans adresse de notification, l'adresse confirmée du propriétaire est utilisée.
        update public.restaurants r set order_notification_email = lower(u.email), order_notification_email_verified = true
          from auth.users u where u.id = r.owner_id and r.order_notification_channel = p_canal
           and coalesce(r.order_notification_email, '') = '' and u.email_confirmed_at is not null;
        get diagnostics n_courriels = row_count;
      end if;
      update public.restaurants set order_notification_channel = repli where order_notification_channel = p_canal;
      get diagnostics n_bascules = row_count;
      update public.order_notification_deliveries set status = 'failed', error = 'CANAL_DESACTIVE_PLATEFORME', updated_at = now()
        where channel = p_canal and status in ('pending', 'processing');
      get diagnostics n_envois = row_count;
    elsif e->>'etat_force' = 'active' then
      update public.restaurants set order_notification_channel = p_canal where order_notification_channel is distinct from p_canal;
      get diagnostics n_forces = row_count;
    end if;
  end if;

  perform public.tr_journaliser(case when avant->'messages' is distinct from apres->'messages'
                                       and (avant - 'messages' - 'maj_le' - 'maj_par') = (apres - 'messages' - 'maj_le' - 'maj_par')
                                     then 'message' else 'canal' end,
    'canal:' || p_canal, avant - 'maj_le' - 'maj_par', apres - 'maj_le' - 'maj_par', 'succes',
    jsonb_build_object('portee', p_portee, 'restaurants_bascules', n_bascules, 'canal_de_repli', repli,
                       'restaurants_forces', n_forces, 'envois_annules', n_envois, 'adresses_completees', n_courriels));
  return jsonb_build_object('ok', true, 'canal', apres, 'effectif', e, 'portee', p_portee,
    'restaurants_bascules', n_bascules, 'canal_de_repli', repli, 'restaurants_forces', n_forces,
    'envois_annules', n_envois, 'adresses_completees', n_courriels);
end $$;

create or replace function public.tr_admin_pa_ajouter_canal(p_canal text, p_libelle text, p_description text)
returns jsonb language plpgsql security definer set search_path = public as $$
begin
  perform public.tr_exiger_admin_plateforme();
  insert into public.tr_canaux_plateforme (canal, libelle, description, ordre, disponible, actif_par_defaut, modifiable_par_restaurant,
      etat_force, fournisseur, fournisseur_pret, messages)
  values (lower(btrim(p_canal)), left(btrim(p_libelle), 60), left(btrim(p_description), 300), 100, false, false, false,
      'desactive', 'aucun', false,
      jsonb_build_object('desactive_global', 'Ce canal n''est pas encore disponible.', 'maintenance', 'Ce canal est en maintenance.',
        'panne', 'Ce canal rencontre une panne.', 'activation_impossible', 'Ce canal ne peut pas être activé pour le moment.',
        'attente_admin', 'Ce canal attend une intervention de l''équipe TerangaResto.'));
  perform public.tr_journaliser('canal', 'canal:' || lower(btrim(p_canal)), null,
    jsonb_build_object('libelle', p_libelle, 'etat', 'créé désactivé'), 'succes', null);
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.tr_admin_pa_impact_fonctionnalite(p_cle text)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare n int;
begin
  perform public.tr_exiger_admin_plateforme();
  if p_cle like 'paiement\_%' then
    select count(*) into n from public.restaurants where coalesce((payment_toggles->>substr(p_cle, 10))::boolean, false);
  elsif p_cle = 'livraison' then
    select count(*) into n from public.restaurants where coalesce((delivery->>'enabled')::boolean, false);
  else n := null; end if;
  return jsonb_build_object('restaurants_utilisant', n, 'restaurants_total', (select count(*) from public.restaurants));
end $$;

create or replace function public.tr_admin_pa_enregistrer_fonctionnalite(p_cle text, p_reglages jsonb, p_portee text default 'tous')
returns jsonb language plpgsql security definer set search_path = public as $$
declare avant jsonb; apres jsonb; imposee boolean; n int := 0;
begin
  perform public.tr_exiger_admin_plateforme();
  if p_portee not in ('nouveaux', 'existants', 'tous') then raise exception 'Portée invalide.' using errcode = '22023'; end if;
  select to_jsonb(f) into avant from public.tr_fonctionnalites_plateforme f where cle = p_cle for update;
  if avant is null then raise exception 'Fonctionnalité inconnue.' using errcode = 'P0002'; end if;
  if p_reglages->>'etat_force' = 'active' and not (avant->>'forcage_actif_possible')::boolean then
    raise exception 'Cette fonctionnalité demande une configuration propre à chaque restaurant : elle ne peut pas être imposée « toujours activée ».' using errcode = '22023';
  end if;
  update public.tr_fonctionnalites_plateforme set
    autorisee = coalesce((p_reglages->>'autorisee')::boolean, autorisee),
    active_par_defaut = coalesce((p_reglages->>'active_par_defaut')::boolean, active_par_defaut),
    modifiable_par_restaurant = coalesce((p_reglages->>'modifiable_par_restaurant')::boolean, modifiable_par_restaurant),
    etat_force = coalesce(p_reglages->>'etat_force', etat_force),
    message = coalesce(nullif(left(btrim(p_reglages->>'message'), 600), ''), message),
    maj_par = auth.uid(), maj_le = now()
  where cle = p_cle;
  select to_jsonb(f) into apres from public.tr_fonctionnalites_plateforme f where cle = p_cle;
  imposee := public.tr_fonction_valeur_imposee(p_cle);
  if p_portee in ('existants', 'tous') and imposee is not null then
    if p_cle like 'paiement\_%' then
      update public.restaurants set payment_toggles = jsonb_set(coalesce(payment_toggles, '{}'::jsonb), array[substr(p_cle, 10)], to_jsonb(imposee))
        where coalesce((payment_toggles->>substr(p_cle, 10))::boolean, false) is distinct from imposee;
      get diagnostics n = row_count;
    elsif p_cle = 'livraison' then
      update public.restaurants set delivery = jsonb_set(coalesce(delivery, '{}'::jsonb), '{enabled}', to_jsonb(imposee))
        where jsonb_typeof(coalesce(delivery, '{}'::jsonb)) = 'object'
          and coalesce((delivery->>'enabled')::boolean, false) is distinct from imposee;
      get diagnostics n = row_count;
    end if;
  end if;
  perform public.tr_journaliser('fonctionnalite', 'fonctionnalite:' || p_cle, avant - 'maj_le' - 'maj_par', apres - 'maj_le' - 'maj_par',
    'succes', jsonb_build_object('portee', p_portee, 'restaurants_mis_en_conformite', n));
  return jsonb_build_object('ok', true, 'fonctionnalite', apres, 'effectif', public.tr_fonction_effective(p_cle),
                            'restaurants_mis_en_conformite', n);
end $$;

create or replace function public.tr_admin_pa_journal(p_page int default 1, p_categorie text default null, p_recherche text default null)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare taille int := 25; total int;
begin
  perform public.tr_exiger_admin_plateforme();
  select count(*) into total from public.tr_journal_plateforme j
   where (p_categorie is null or j.categorie = p_categorie)
     and (coalesce(p_recherche, '') = '' or j.element ilike '%' || p_recherche || '%' or j.admin_email ilike '%' || p_recherche || '%');
  return jsonb_build_object('total', total, 'page', greatest(p_page, 1), 'taille', taille,
    'lignes', coalesce((select jsonb_agg(to_jsonb(j) order by j.cree_le desc) from (
        select * from public.tr_journal_plateforme j
         where (p_categorie is null or j.categorie = p_categorie)
           and (coalesce(p_recherche, '') = '' or j.element ilike '%' || p_recherche || '%' or j.admin_email ilike '%' || p_recherche || '%')
         order by cree_le desc limit taille offset (greatest(p_page, 1) - 1) * taille) j), '[]'::jsonb));
end $$;

do $grants$
declare f text;
begin
  foreach f in array array['tr_admin_pa_reglages()', 'tr_admin_pa_impact_canal(text)', 'tr_admin_pa_enregistrer_canal(text, jsonb, text)',
                           'tr_admin_pa_ajouter_canal(text, text, text)', 'tr_admin_pa_impact_fonctionnalite(text)',
                           'tr_admin_pa_enregistrer_fonctionnalite(text, jsonb, text)', 'tr_admin_pa_journal(int, text, text)'] loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $grants$;

-- Le déclencheur historique forçait « whatsapp » à la création : il est neutralisé au profit des
-- réglages de la plateforme (zz_tr_appliquer_parametres_restaurant décide en dernier).
create or replace function public.trg_default_order_notification_channel()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  return new;
end $$;

commit;
-- Retour arrière : voir 20261201_parametres_avances_retour.sql
