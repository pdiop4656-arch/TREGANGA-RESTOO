-- Tests SERVEUR du Laboratoire de thèmes, exécutés sur une base PostgreSQL LOCALE jetable
-- (socle_local.sql + migration préparée). Chaque test enregistre un résultat réel (OK/ECHEC).
-- Usage : voir tools/laboratoire-themes/lancer_tests.sh
\set ON_ERROR_STOP 1
set client_min_messages = warning;
create schema banc;
create table banc.res (n serial, test text, ok boolean, detail text);
grant usage on schema banc to anon, authenticated;
grant all on banc.res to anon, authenticated; grant usage on sequence banc.res_n_seq to anon, authenticated;
create function banc.ok(t text, c boolean, d text default '') returns void language sql as $$ insert into banc.res(test, ok, detail) values (t, coalesce(c, false), d) $$;
-- Exécute une requête qui DOIT échouer ; renvoie le message d'erreur (ou null si elle a réussi).
create function banc.erreur(q text) returns text language plpgsql as $$
begin execute q; return null; exception when others then return sqlstate || ' ' || sqlerrm; end $$;
create function banc.qui(u uuid) returns void language sql as $$ select set_config('request.jwt.claim.sub', coalesce(u::text, ''), false) $$;
grant execute on all functions in schema banc to anon, authenticated;

-- Acteurs et données (identifiants fixes pour la lisibilité).
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-00000000a001', 'admin@test.local'),
  ('00000000-0000-0000-0000-00000000b001', 'proprio-gratuit@test.local'),
  ('00000000-0000-0000-0000-00000000b002', 'proprio-premium@test.local'),
  ('00000000-0000-0000-0000-00000000b003', 'proprio-starter@test.local'),
  ('00000000-0000-0000-0000-00000000b004', 'proprio-expire@test.local'),
  ('00000000-0000-0000-0000-00000000c001', 'employe-sans-droit@test.local'),
  ('00000000-0000-0000-0000-00000000c002', 'employe-themes@test.local');
insert into public.tr_admins_plateforme (user_id) values ('00000000-0000-0000-0000-00000000a001');
insert into public.restaurants (id, owner_id, name, slug, plan, subscription_status, trial_ends_at, current_period_end) values
  ('10000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-00000000b001', 'Chez Gratuit', 'chez-gratuit', 'free', 'trialing', now() + interval '5 days', null),
  ('10000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-00000000b002', 'Premium Grill', 'premium-grill', 'pro', 'active', null, now() + interval '20 days'),
  ('10000000-0000-0000-0000-000000000003', '00000000-0000-0000-0000-00000000b003', 'Starter Café', 'starter-cafe', 'starter', 'active', null, now() + interval '20 days'),
  ('10000000-0000-0000-0000-000000000004', '00000000-0000-0000-0000-00000000b004', 'Expiré Resto', 'expire-resto', 'pro', 'expired', null, now() - interval '3 days');
insert into public.staff (restaurant_id, user_id, status, role, permissions) values
  ('10000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-00000000c001', 'Actif', 'Serveur', '["orders"]'),
  ('10000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-00000000c002', 'Actif', 'Gérant', '["themes"]');
insert into public.products (restaurant_id, name, price) select r.id, 'Produit ' || g, 1000 * g from public.restaurants r, generate_series(1, 3) g;
insert into public.orders (restaurant_id, total) select r.id, 5000 from public.restaurants r;
create table banc.empreinte_metier as
  select (select md5(string_agg(t::text, ',' order by id)) from public.restaurants t) as r,
         (select md5(string_agg(t::text, ',' order by id)) from public.products t) as p,
         (select md5(string_agg(t::text, ',' order by id)) from public.orders t) as o;

create temp table etq as select id from public.tr_theme_etiquettes where nom = 'Nouveau'; grant select on etq to authenticated;

-- ============================ 1. Accès directs refusés ============================
set role anon;
select banc.ok('T01 anon : lecture directe de tr_themes refusée', banc.erreur('select * from public.tr_themes') like '42501%');
select banc.ok('T01b anon : appel d''une fonction d''administration refusé', banc.erreur('select public.tr_admin_theme_tableau()') like '42501%');
select banc.ok('T01c anon : vitrine sans thème -> apparence classique (null)', public.tr_theme_vitrine('10000000-0000-0000-0000-000000000001') is null);
reset role;

set role authenticated;
select banc.qui('00000000-0000-0000-0000-00000000b002');
select banc.ok('T02 gestionnaire : lecture directe des achats refusée', banc.erreur('select * from public.tr_theme_achats') like '42501%');
select banc.ok('T02b gestionnaire : écriture directe d''une affectation refusée',
  banc.erreur($q$insert into public.tr_theme_affectations(restaurant_id, theme_id, version_id, acces) values ('10000000-0000-0000-0000-000000000002', gen_random_uuid(), 1, 'achete')$q$) like '42501%');
select banc.ok('T03 gestionnaire : fonctions d''administration refusées', banc.erreur('select public.tr_admin_theme_liste()') like '42501%'
  and banc.erreur($q$select public.tr_admin_theme_reglages('{"module_actif":true}')$q$) like '42501%');
select banc.ok('T04 module désactivé : catalogue refusé côté serveur (pas seulement masqué)',
  banc.erreur($q$select public.tr_theme_catalogue('10000000-0000-0000-0000-000000000002')$q$) ilike '%pas activée%');
select banc.ok('T04b module désactivé : état lisible = inactif', (public.tr_theme_module_etat()->>'actif')::boolean = false);
reset role;

-- ============================ 2. Création, brouillon, validation ============================
set role authenticated;
select banc.qui('00000000-0000-0000-0000-00000000a001');
create temp table ids (cle text primary key, id uuid);
grant all on ids to authenticated;
insert into ids select 'gratuit', (public.tr_admin_theme_creer('{"slug":"test-gratuit","nom":"Test Gratuit"}',
  '{"tokens":{"primary":"#112233","fontHeading":"Fraunces"},"sections":[{"id":"menu"},{"id":"hero"}]}', '.product-card{border-width:2px}')->>'id')::uuid;
insert into ids select 'payant', (public.tr_admin_theme_creer('{"slug":"test-payant","nom":"Test Payant"}')->>'id')::uuid;
insert into ids select 'premium', (public.tr_admin_theme_creer('{"slug":"test-premium","nom":"Test Premium"}')->>'id')::uuid;
select banc.ok('T05 création : thèmes créés en brouillon avec version 1',
  jsonb_array_length(public.tr_admin_theme_liste('commences')->'lignes') = 3);
select banc.ok('T06 validation : script refusé dans la CSS',
  banc.erreur($q$select public.tr_admin_theme_enregistrer_brouillon((select id from ids where cle='gratuit'), '{}', '</style><script>alert(1)</script>')$q$) ilike '%CSS refusé%');
select banc.ok('T06b validation : @import et url(javascript:) refusés',
  banc.erreur($q$select public.tr_admin_theme_enregistrer_brouillon((select id from ids where cle='gratuit'), '{}', '@import url(https://x.y/a.css);')$q$) ilike '%CSS refusé%'
  and banc.erreur($q$select public.tr_admin_theme_enregistrer_brouillon((select id from ids where cle='gratuit'), '{}', 'a{background:url(javascript:alert(1))}')$q$) ilike '%CSS refusé%');
select banc.ok('T06c validation : couleur, police et section inconnues refusées',
  banc.erreur($q$select public.tr_admin_theme_enregistrer_brouillon((select id from ids where cle='gratuit'), '{"tokens":{"primary":"red;}"}}', '')$q$) ilike '%Couleur invalide%'
  and banc.erreur($q$select public.tr_admin_theme_enregistrer_brouillon((select id from ids where cle='gratuit'), '{"tokens":{"fontBody":"Comic Sans"}}', '')$q$) ilike '%Police%'
  and banc.erreur($q$select public.tr_admin_theme_enregistrer_brouillon((select id from ids where cle='gratuit'), '{"sections":[{"id":"paiement"}]}', '')$q$) ilike '%Section inconnue%');
select public.tr_admin_theme_enregistrer_brouillon((select id from ids where cle='gratuit'),
  '{"tokens":{"primary":"#224466","fontHeading":"Fraunces"},"sections":[{"id":"menu"},{"id":"hero"}]}', '.product-card{border-width:3px}');
select banc.ok('T07 révisions : chaque enregistrement est conservé',
  jsonb_array_length(public.tr_admin_theme_lire((select id from ids where cle='gratuit'))->'revisions') = 2);
select banc.ok('T08 publication interdite sans test ni validation',
  banc.erreur($q$select public.tr_admin_theme_action((select id from ids where cle='gratuit'), 'rendre_disponible')$q$) ilike '%Seul un thème publié%'
  and banc.erreur($q$select public.tr_admin_theme_action((select id from ids where cle='gratuit'), 'valider')$q$) ilike '%Aucune version de test%');
select public.tr_admin_theme_action(id, 'envoyer_test') from ids;
select banc.ok('T09 test privé : statut test, invisible des gestionnaires', jsonb_array_length(public.tr_admin_theme_liste('test','test-')->'lignes') = 3);
select banc.ok('T10 version figée : la version de test ne peut plus être modifiée',
  banc.erreur($q$update public.tr_theme_versions set css = 'a{}' where etat = 'test'$q$) is not null);
select public.tr_admin_theme_action(id, 'demander_validation') from ids;
select public.tr_admin_theme_action(id, 'valider') from ids;
select public.tr_admin_theme_action(id, 'publier') from ids;
select banc.ok('T11 publication interne : publié mais PAS disponible au catalogue',
  jsonb_array_length(public.tr_admin_theme_liste('publies')->'lignes') = 3 and jsonb_array_length(public.tr_admin_theme_liste('publics')->'lignes') = 0);
-- Réglages commerciaux séparés
select public.tr_admin_theme_commerce((select id from ids where cle='payant'), '{"type_acces":"payant","prix_fcfa":15000,"formules_incluses":["pro"]}');
select public.tr_admin_theme_commerce((select id from ids where cle='premium'), '{"type_acces":"abonnement","formules_incluses":["pro"]}');
select banc.ok('T12 commerce : thème payant sans prix refusé',
  banc.erreur($q$select public.tr_admin_theme_commerce((select id from ids where cle='gratuit'), '{"type_acces":"payant","prix_fcfa":0}')$q$) is not null);
select public.tr_admin_theme_action(id, 'rendre_disponible') from ids;
-- ===== PHASE 1 « administration uniquement » (verrou serveur) =====
select banc.ok('P01 verrou : activer la rubrique gestionnaire est refusé tant que l''exposition est fermée', banc.erreur($q$select public.tr_admin_theme_reglages('{"module_actif":true}')$q$) ilike '%Exposition aux restaurants fermée%');
select banc.ok('P02 verrou : ouvrir aux restaurants exige une confirmation explicite', banc.erreur($q$select public.tr_admin_theme_reglages('{"exposition_restaurants":true}')$q$) ilike '%confirmation explicite%'
  and banc.erreur($q$select public.tr_admin_theme_reglages('{"exposition_restaurants":true,"confirmation":"oui"}')$q$) ilike '%confirmation explicite%');
select banc.ok('P03 verrou : thème par défaut refusé', banc.erreur($q$select public.tr_admin_theme_reglages(jsonb_build_object('theme_defaut_id', (select id from ids where cle='gratuit')))$q$) ilike '%Exposition aux restaurants fermée%');
reset role;
update public.tr_theme_reglages set module_actif = true where id = 1;   -- même forcé, le verrou d'exposition doit tenir
set role authenticated;
select banc.qui('00000000-0000-0000-0000-00000000b002');
select banc.ok('P04 verrou : propriétaire refusé (rubrique) même module forcé', banc.erreur($q$select public.tr_theme_catalogue('10000000-0000-0000-0000-000000000002')$q$) ilike '%pas activée%'
  and (public.tr_theme_module_etat()->>'actif')::boolean = false);
select banc.ok('P05 verrou : prévisualisation gestionnaire refusée', banc.erreur($q$select public.tr_theme_apercu((select id from ids where cle='gratuit'), null, '10000000-0000-0000-0000-000000000002')$q$) ilike '%pas activée%');
select banc.qui('00000000-0000-0000-0000-00000000c002');
select banc.ok('P06 verrou : employé avec permission « themes » refusé', banc.erreur($q$select public.tr_theme_catalogue('10000000-0000-0000-0000-000000000002')$q$) ilike '%pas activée%');
select banc.qui('00000000-0000-0000-0000-00000000a001');
select banc.ok('P07 phase 1 : l''administrateur prévisualise normalement', (public.tr_theme_apercu((select id from ids where cle='gratuit'))->>'etat') = 'publiee');
reset role;
insert into public.tr_theme_affectations (restaurant_id, theme_id, version_id, acces)
  select '10000000-0000-0000-0000-000000000003', id, (select version_publiee_id from public.tr_themes where id = ids.id), 'administration' from ids where cle = 'gratuit';
set role anon;
select banc.ok('P08 verrou : aucun thème sur les sites publics, même avec une affectation existante', public.tr_theme_vitrine('10000000-0000-0000-0000-000000000003') is null);
reset role;
delete from public.tr_theme_affectations where restaurant_id = '10000000-0000-0000-0000-000000000003';
insert into public.restaurants (id, owner_id, name, slug) values ('10000000-0000-0000-0000-000000000008', null, 'Créé en phase 1', 'cree-phase-1');
select banc.ok('P09 verrou : aucun thème par défaut appliqué aux nouveaux restaurants', not exists (select 1 from public.tr_theme_affectations where restaurant_id = '10000000-0000-0000-0000-000000000008'));
delete from public.restaurants where id = '10000000-0000-0000-0000-000000000008';
-- ===== Interrupteur d'urgence =====
set role authenticated;
select banc.qui('00000000-0000-0000-0000-00000000a001');
select public.tr_admin_theme_reglages('{"laboratoire_actif":false}');
select banc.ok('K01 interrupteur : écritures d''administration refusées, lectures conservées',
  banc.erreur($q$select public.tr_admin_theme_creer('{"slug":"interdit-k01","nom":"Interdit"}')$q$) ilike '%désactivé%'
  and banc.erreur($q$select public.tr_admin_theme_action((select id from ids where cle='gratuit'), 'archiver')$q$) ilike '%désactivé%'
  and (public.tr_admin_theme_tableau()->'compteurs'->>'tous')::int > 0);
select banc.ok('K02 interrupteur : autres réglages refusés tant qu''il est coupé', banc.erreur($q$select public.tr_admin_theme_reglages('{"boutique_active":false}')$q$) ilike '%désactivé%');
select public.tr_admin_theme_reglages('{"laboratoire_actif":true}');
select banc.ok('K03 interrupteur : réactivation, aucune donnée perdue', (public.tr_admin_theme_tableau()->'compteurs'->>'tous')::int = 20);
reset role;
-- ===== Simulation de l'AUTORISATION FUTURE du propriétaire (migration dédiée, hors interface) =====
-- Les tests suivants vérifient le fonctionnement complet une fois l'ouverture autorisée.
set role authenticated;
select banc.qui('00000000-0000-0000-0000-00000000a001');
select banc.ok('P10 ouverture explicite par l''interface (phrase de confirmation) : journalisée',
  (public.tr_admin_theme_reglages('{"exposition_restaurants":true,"confirmation":"OUVRIR AUX RESTAURANTS"}')->>'exposition_restaurants')::boolean);
reset role;
select banc.ok('P10b ouverture journalisée', exists (select 1 from public.tr_journal_plateforme where element = 'exposition_restaurants:true'));
update public.tr_theme_reglages set module_actif = false where id = 1;
set role authenticated;
select banc.qui('00000000-0000-0000-0000-00000000a001');
select public.tr_admin_theme_reglages('{"module_actif":true}');
reset role;

-- ============================ 3. Gestionnaires : droits ============================
set role authenticated;
select banc.qui('00000000-0000-0000-0000-00000000c001');
select banc.ok('T13 employé sans permission « themes » : refusé', banc.erreur($q$select public.tr_theme_catalogue('10000000-0000-0000-0000-000000000002')$q$) ilike '%Accès refusé%');
select banc.qui('00000000-0000-0000-0000-00000000b001');
select banc.ok('T14 isolation : un propriétaire ne peut pas lire le catalogue d''un autre restaurant',
  banc.erreur($q$select public.tr_theme_catalogue('10000000-0000-0000-0000-000000000002')$q$) ilike '%Accès refusé%');
select banc.ok('T15 catalogue : 3 thèmes visibles, sans chiffres de ventes',
  jsonb_array_length(public.tr_theme_catalogue('10000000-0000-0000-0000-000000000001')->'themes') = 3
  and not (public.tr_theme_catalogue('10000000-0000-0000-0000-000000000001')->'themes'->0 ? 'revenus_fcfa'));
select banc.ok('T16 prévisualisation sans droit : autorisée mais n''accorde aucun droit',
  (public.tr_theme_apercu((select id from ids where cle='payant'), null, '10000000-0000-0000-0000-000000000001')->>'etat') = 'publiee'
  and banc.erreur($q$select public.tr_theme_utiliser('10000000-0000-0000-0000-000000000001', (select id from ids where cle='payant'))$q$) ilike '%achat_requis%');
select banc.ok('T16b prévisualisation gestionnaire : brouillon/test d''une autre version refusés (version publiée imposée)',
  (public.tr_theme_apercu((select id from ids where cle='payant'), 1, '10000000-0000-0000-0000-000000000001')->>'etat') = 'publiee');
select banc.ok('T17 Premium refusé à un restaurant Gratuit',
  banc.erreur($q$select public.tr_theme_utiliser('10000000-0000-0000-0000-000000000001', (select id from ids where cle='premium'))$q$) ilike '%formule_requise%');
select banc.ok('T18 thème gratuit : utilisation autorisée', (public.tr_theme_utiliser('10000000-0000-0000-0000-000000000001', (select id from ids where cle='gratuit'))->>'ok')::boolean);
select banc.ok('T19 demande d''achat : en attente, ne donne PAS le droit',
  (public.tr_theme_acheter('10000000-0000-0000-0000-000000000001', (select id from ids where cle='payant'))->>'statut') = 'en_attente'
  and banc.erreur($q$select public.tr_theme_utiliser('10000000-0000-0000-0000-000000000001', (select id from ids where cle='payant'))$q$) ilike '%achat_requis%');
select banc.ok('T19b double demande d''achat refusée', banc.erreur($q$select public.tr_theme_acheter('10000000-0000-0000-0000-000000000001', (select id from ids where cle='payant'))$q$) ilike '%existe déjà%');
select banc.ok('T19c achat d''un thème gratuit refusé', banc.erreur($q$select public.tr_theme_acheter('10000000-0000-0000-0000-000000000001', (select id from ids where cle='gratuit'))$q$) ilike '%ne peut pas être acheté%');
select banc.qui('00000000-0000-0000-0000-00000000b002');
select banc.ok('T20 Premium actif : thème Premium inclus', (public.tr_theme_utiliser('10000000-0000-0000-0000-000000000002', (select id from ids where cle='premium'))->>'acces') = 'inclus');
select banc.qui('00000000-0000-0000-0000-00000000b004');
select banc.ok('T21 abonnement expiré : même un thème gratuit est refusé', banc.erreur($q$select public.tr_theme_utiliser('10000000-0000-0000-0000-000000000004', (select id from ids where cle='gratuit'))$q$) ilike '%abonnement_expire%');
select banc.qui('00000000-0000-0000-0000-00000000c002');
select banc.ok('T22 employé avec permission « themes » : personnalisation limitée aux clés autorisées',
  (public.tr_theme_personnaliser('10000000-0000-0000-0000-000000000002', '{"primary":"#aa0000"}')->>'ok')::boolean
  and banc.erreur($q$select public.tr_theme_personnaliser('10000000-0000-0000-0000-000000000002', '{"css":"body{}"}')$q$) ilike '%non autorisé%'
  and banc.erreur($q$select public.tr_theme_personnaliser('10000000-0000-0000-0000-000000000002', '{"primary":"url(x)"}')$q$) ilike '%Couleur invalide%');
select banc.ok('T22b employé « themes » sans « payments » : achat refusé', banc.erreur($q$select public.tr_theme_acheter('10000000-0000-0000-0000-000000000002', (select id from ids where cle='payant'))$q$) ilike '%Seul le propriétaire%');
reset role;

-- ============================ 4. Achat confirmé, vitrine, retraits ============================
create temp table achat as select id from public.tr_theme_achats limit 1; grant select on achat to authenticated;
set role authenticated;
select banc.qui('00000000-0000-0000-0000-00000000a001');
select banc.ok('T23 confirmation d''achat sans référence de paiement refusée',
  banc.erreur($q$select public.tr_admin_theme_achat_decision((select id from achat), 'confirmer', '')$q$) ilike '%référence%');
reset role;
set role authenticated;
select banc.qui('00000000-0000-0000-0000-00000000a001');
select public.tr_admin_theme_achat_decision((select id from achat), 'confirmer', 'WAVE-TEST-001');
select banc.qui('00000000-0000-0000-0000-00000000b001');
select banc.ok('T24 achat confirmé : utilisation autorisée (accès « achete »)',
  (public.tr_theme_utiliser('10000000-0000-0000-0000-000000000001', (select id from ids where cle='payant'))->>'acces') = 'achete');
reset role;
set role anon;
select banc.ok('T25 vitrine publique : définition renvoyée sans données commerciales',
  public.tr_theme_vitrine('10000000-0000-0000-0000-000000000001') ? 'definition'
  and not (public.tr_theme_vitrine('10000000-0000-0000-0000-000000000001') ? 'prix_fcfa'));
reset role;
set role authenticated;
select banc.qui('00000000-0000-0000-0000-00000000a001');
select public.tr_admin_theme_action((select id from ids where cle='payant'), 'retirer_catalogue');
select public.tr_admin_theme_commerce((select id from ids where cle='payant'), '{"commercialisation_arretee":true}');
reset role;
set role anon;
select banc.ok('T26 retrait commercial : l''acheteur conserve son thème', public.tr_theme_vitrine('10000000-0000-0000-0000-000000000001') is not null);
reset role;
set role authenticated;
select banc.qui('00000000-0000-0000-0000-00000000b003');
select banc.ok('T26b retrait commercial : invisible pour les nouveaux restaurants',
  not exists (select 1 from jsonb_array_elements(public.tr_theme_catalogue('10000000-0000-0000-0000-000000000003')->'themes') x where x->>'slug' = 'test-payant'));
select banc.qui('00000000-0000-0000-0000-00000000a001');
select banc.ok('T27 suspension d''urgence : motif obligatoire', banc.erreur($q$select public.tr_admin_theme_action((select id from ids where cle='payant'), 'suspendre')$q$) ilike '%motif%');
select banc.ok('T27b suspension : restaurants impactés indiqués',
  (public.tr_admin_theme_action((select id from ids where cle='payant'), 'suspendre', 'Contraste insuffisant')->>'restaurants_concernes')::int = 1);
reset role;
set role anon;
select banc.ok('T27c suspension : la vitrine revient immédiatement à l''apparence classique', public.tr_theme_vitrine('10000000-0000-0000-0000-000000000001') is null);
reset role;
set role authenticated;
select banc.qui('00000000-0000-0000-0000-00000000a001');
select public.tr_admin_theme_action((select id from ids where cle='payant'), 'reactiver');
reset role;
set role anon;
select banc.ok('T27d réactivation : l''acheteur retrouve son thème', public.tr_theme_vitrine('10000000-0000-0000-0000-000000000001') is not null);
reset role;

-- ============================ 5. Versions et migration contrôlée ============================
set role authenticated;
select banc.qui('00000000-0000-0000-0000-00000000a001');
select public.tr_admin_theme_enregistrer_brouillon((select id from ids where cle='gratuit'), '{"tokens":{"primary":"#990000"}}', '');
select public.tr_admin_theme_action((select id from ids where cle='gratuit'), 'envoyer_test');
select public.tr_admin_theme_action((select id from ids where cle='gratuit'), 'valider');
select public.tr_admin_theme_action((select id from ids where cle='gratuit'), 'publier');
reset role;
set role authenticated;
select banc.qui('00000000-0000-0000-0000-00000000b003');
select public.tr_theme_utiliser('10000000-0000-0000-0000-000000000003', (select id from ids where cle='gratuit'));
select banc.qui('00000000-0000-0000-0000-00000000a001');
select public.tr_admin_theme_enregistrer_brouillon((select id from ids where cle='gratuit'), '{"tokens":{"primary":"#007700"}}', '');
select public.tr_admin_theme_action((select id from ids where cle='gratuit'), 'envoyer_test');
select public.tr_admin_theme_action((select id from ids where cle='gratuit'), 'valider');
select public.tr_admin_theme_action((select id from ids where cle='gratuit'), 'publier');
reset role;
set role anon;
select banc.ok('T28b nouvelle version publiée : le restaurant conserve la version qu''il utilisait',
  (public.tr_theme_vitrine('10000000-0000-0000-0000-000000000003')->'definition'->'tokens'->>'primary') = '#990000');
reset role;
set role authenticated;
select banc.qui('00000000-0000-0000-0000-00000000a001');
select banc.ok('T29 migration contrôlée des restaurants sélectionnés',
  (public.tr_admin_theme_migrer_version((select id from ids where cle='gratuit'), array['10000000-0000-0000-0000-000000000003']::uuid[])->>'mis_a_jour')::int = 1);
reset role;
set role anon;
select banc.ok('T29b après migration : nouvelle version appliquée', (public.tr_theme_vitrine('10000000-0000-0000-0000-000000000003')->'definition'->'tokens'->>'primary') = '#007700');
reset role;
set role authenticated;
select banc.qui('00000000-0000-0000-0000-00000000a001');
select public.tr_admin_theme_fixer_version('10000000-0000-0000-0000-000000000003',
  (select (x->>'id')::bigint from jsonb_array_elements(public.tr_admin_theme_lire((select id from ids where cle='gratuit'))->'versions') x where (x->>'numero')::int = 2));
reset role;
set role anon;
select banc.ok('T29c migration réversible : retour à la version précédente', (public.tr_theme_vitrine('10000000-0000-0000-0000-000000000003')->'definition'->'tokens'->>'primary') = '#990000');
reset role;
set role authenticated;
select banc.qui('00000000-0000-0000-0000-00000000a001');
select public.tr_admin_theme_restaurer((select id from ids where cle='gratuit'), (select (x->>'id')::bigint from jsonb_array_elements(public.tr_admin_theme_lire((select id from ids where cle='gratuit'))->'versions') x where (x->>'numero')::int = 1));
select banc.ok('T30 restauration d''une ancienne version dans le brouillon (rien publié)',
  (public.tr_admin_theme_lire((select id from ids where cle='gratuit'))->'brouillon'->'definition'->'tokens'->>'primary') = '#224466'
  and (public.tr_admin_theme_lire((select id from ids where cle='gratuit'))->'version_publiee'->>'numero')::int = 3);
select banc.ok('T31 duplication : nouveau thème en brouillon', (public.tr_admin_theme_dupliquer((select id from ids where cle='gratuit'))->>'statut') = 'brouillon');

-- ============================ 6. Étiquettes, réglages, journal ============================
select banc.ok('T32 étiquette liée : suppression refusée tant qu''elle est utilisée',
  (public.tr_admin_theme_etiquette('lier', (select id from etq), jsonb_build_object('theme_id', (select id from ids where cle='gratuit')))->>'ok')::boolean
  and banc.erreur($q$select public.tr_admin_theme_etiquette('supprimer', (select id from etq))$q$) ilike '%encore utilisée%');
reset role;
select banc.ok('T32b (lecture superutilisateur du banc) étiquette toujours présente', exists (select 1 from public.tr_theme_etiquettes where nom = 'Nouveau'));
set role authenticated;
select banc.qui('00000000-0000-0000-0000-00000000a001');
select banc.ok('T33 thème par défaut : un thème payant est refusé',
  banc.erreur($q$select public.tr_admin_theme_reglages(jsonb_build_object('theme_defaut_id', (select id from ids where cle='premium')))$q$) ilike '%gratuit%');
select public.tr_admin_theme_reglages(jsonb_build_object('theme_defaut_id', (select id from ids where cle='gratuit')));
reset role;
insert into public.restaurants (id, owner_id, name, slug) values ('10000000-0000-0000-0000-000000000009', null, 'Nouveau Resto', 'nouveau-resto');
select banc.ok('T33b thème par défaut appliqué au NOUVEAU restaurant uniquement',
  exists (select 1 from public.tr_theme_affectations where restaurant_id = '10000000-0000-0000-0000-000000000009' and acces = 'defaut')
  and (select theme_id from public.tr_theme_affectations where restaurant_id = '10000000-0000-0000-0000-000000000002') = (select id from ids where cle='premium'));
set role authenticated;
select banc.qui('00000000-0000-0000-0000-00000000a001');
select public.tr_admin_theme_reglages('{"module_actif":false}');
select banc.qui('00000000-0000-0000-0000-00000000b002');
select banc.ok('T34 désactivation du module : rubrique bloquée côté serveur',
  banc.erreur($q$select public.tr_theme_catalogue('10000000-0000-0000-0000-000000000002')$q$) ilike '%pas activée%');
reset role;
select banc.ok('T34b désactivation : aucune donnée supprimée (affectations et achats conservés)',
  (select count(*) from public.tr_theme_affectations) = 4 and (select count(*) from public.tr_theme_achats) = 1);
select banc.ok('T35 achats jamais supprimables', banc.erreur('delete from public.tr_theme_achats') ilike '%jamais être supprimé%');
select banc.ok('T36 journal : actions importantes enregistrées (qui, quand, quoi)',
  (select count(*) from public.tr_journal_plateforme where categorie = 'theme' and admin_id is not null) >= 20
  and exists (select 1 from public.tr_journal_plateforme where categorie = 'theme' and element like 'suspendre:%')
  and exists (select 1 from public.tr_journal_plateforme where categorie = 'theme' and element like 'achat_confirmer%'));
select banc.ok('T37 données métier intactes (restaurants, produits, commandes)',
  (select r from banc.empreinte_metier) = (select md5(string_agg(t::text, ',' order by id)) from public.restaurants t where id <> '10000000-0000-0000-0000-000000000009')
  and (select p from banc.empreinte_metier) = (select md5(string_agg(t::text, ',' order by id)) from public.products t)
  and (select o from banc.empreinte_metier) = (select md5(string_agg(t::text, ',' order by id)) from public.orders t));
set role authenticated;
select banc.qui('00000000-0000-0000-0000-00000000a001');
select banc.ok('T38 vue d''ensemble : compteurs réels cohérents avec les listes',
  (public.tr_admin_theme_tableau()->'compteurs'->>'tous')::int = (public.tr_admin_theme_liste('tous')->>'total')::int
  and (public.tr_admin_theme_tableau()->>'achats_confirmes')::int = 1 and (public.tr_admin_theme_tableau()->>'revenus_fcfa')::int = 15000);
select banc.ok('T39 thèmes initiaux : 7 thèmes v1 + 10 thèmes de démonstration en test, jamais disponibles au catalogue',
  jsonb_array_length(public.tr_admin_theme_liste('test', null, 'nom', 1, 50)->'lignes') = 17
  and not exists (select 1 from jsonb_array_elements(public.tr_admin_theme_liste('test', null, 'nom', 1, 50)->'lignes') x where (x->'commerce'->>'disponible_catalogue')::boolean));
select banc.ok('T39b thèmes initiaux : aucune vente ni statistique inventée',
  not exists (select 1 from jsonb_array_elements(public.tr_admin_theme_liste('test', null, 'nom', 1, 50)->'lignes') x
              where (x->>'achats')::int > 0 or (x->>'previsualisations')::int > 0 or (x->>'restaurants')::int > 0));
reset role;


-- ============================ v2 : constructeur, bibliothèque, réglages ============================
set role authenticated;
select banc.qui('00000000-0000-0000-0000-00000000a001');
create temp table v2t as select (public.tr_admin_theme_creer('{"nom":"Thème v2","slug":"theme-v2"}'::jsonb)->>'id')::uuid as id;
select banc.ok('V01 page construite valide acceptée (sections, colonnes, produits dynamiques, animations)',
  banc.erreur($q$select public.tr_admin_theme_enregistrer_brouillon((select id from v2t), '{"schema":2,"tokens":{"primary":"#112233"},"page":{"sections":[{"id":"s1","type":"section","props":{"nom":"A"},"styles":{"d":{"pt":"40px"}},"anim":{"entree":{"type":"fondu"}},"children":[{"id":"c1","type":"colonnes","props":{},"children":[{"id":"k1","type":"conteneur","children":[{"id":"t1","type":"titre","props":{"texte":"Bonjour"}}]},{"id":"k2","type":"conteneur","children":[{"id":"g1","type":"grille_produits","props":{"source":"meilleures_ventes"}}]}]}]}]},"animations":{"css":"@keyframes vague{from{opacity:0}to{opacity:1}}"}}'::jsonb, '', null, false)$q$) is null);
select banc.ok('V02 type d''élément inconnu refusé', banc.erreur($q$select public.tr_admin_theme_enregistrer_brouillon((select id from v2t), '{"page":{"sections":[{"id":"s1","type":"iframe_libre"}]}}'::jsonb, '', null, false)$q$) ilike '%inconnu%');
select banc.ok('V03 bloc de code : <script> dans le HTML refusé', banc.erreur($q$select public.tr_admin_theme_enregistrer_brouillon((select id from v2t), '{"page":{"sections":[{"id":"s1","type":"code","props":{"html":"<p>x</p><script>alert(1)</script>"}}]}}'::jsonb, '', null, false)$q$) ilike '%script%');
select banc.ok('V03b bloc de code : attribut onclick refusé', banc.erreur($q$select public.tr_admin_theme_enregistrer_brouillon((select id from v2t), '{"page":{"sections":[{"id":"s1","type":"code","props":{"html":"<img src=x onerror=alert(1)>"}}]}}'::jsonb, '', null, false)$q$) is not null);
select banc.ok('V03c bloc de code : JS accepté (exécuté seulement dans le cadre isolé)', banc.erreur($q$select public.tr_admin_theme_enregistrer_brouillon((select id from v2t), '{"page":{"sections":[{"id":"s1","type":"code","props":{"html":"<div id=a></div>","js":"document.getElementById(\"a\").textContent=1"}}]}}'::jsonb, '', null, false)$q$) is null);
select banc.ok('V04 CSS d''élément dangereux refusé (@import / javascript:)', banc.erreur($q$select public.tr_admin_theme_enregistrer_brouillon((select id from v2t), '{"page":{"sections":[{"id":"s1","type":"section","css":"@import url(https://x)"}]}}'::jsonb, '', null, false)$q$) ilike '%css%');
select banc.ok('V05 profondeur > 10 refusée', banc.erreur(format('select public.tr_admin_theme_enregistrer_brouillon(%L, %L::jsonb, %L, null, false)', (select id from v2t),
  '{"page":{"sections":[' || repeat('{"id":"x","type":"conteneur","children":[', 12) || '{"id":"z","type":"titre"}' || repeat(']}', 12) || ']}}', '')) ilike '%profonde%');
select banc.ok('V06 identifiant d''élément invalide refusé', banc.erreur($q$select public.tr_admin_theme_enregistrer_brouillon((select id from v2t), '{"page":{"sections":[{"id":"a b<","type":"titre"}]}}'::jsonb, '', null, false)$q$) ilike '%identifiant%');
-- sauvegarde automatique : pas de journal, révisions espacées
reset role;
create temp table v2j as select count(*) n from public.tr_journal_plateforme where categorie = 'theme'; grant select on v2j to authenticated;
set role authenticated; select banc.qui('00000000-0000-0000-0000-00000000a001');
select public.tr_admin_theme_enregistrer_brouillon((select id from v2t), '{"schema":2,"page":{"sections":[{"id":"s1","type":"section"}]}}'::jsonb, '', null, true);
select public.tr_admin_theme_enregistrer_brouillon((select id from v2t), '{"schema":2,"page":{"sections":[{"id":"s2","type":"section"}]}}'::jsonb, '', null, true);
reset role;
select banc.ok('V07 sauvegarde automatique : non journalisée et une seule révision automatique par 5 min',
  (select count(*) from public.tr_journal_plateforme where categorie = 'theme') = (select n from v2j)
  and (select count(*) from public.tr_theme_revisions where theme_id = (select id from v2t) and action = 'sauvegarde_auto') = 1);
select banc.ok('V07b statut passé « en création » après enregistrement', (select statut from public.tr_themes where id = (select id from v2t)) = 'creation');
set role authenticated;
select banc.qui('00000000-0000-0000-0000-00000000a001');
select banc.ok('V08 cycle : publier refusé avant validation', banc.erreur($q$select public.tr_admin_theme_action((select id from v2t), 'publier')$q$) is not null);
select public.tr_admin_theme_action((select id from v2t), 'envoyer_test');
select public.tr_admin_theme_action((select id from v2t), 'demander_validation');
select public.tr_admin_theme_action((select id from v2t), 'valider');
reset role;
select banc.ok('V08b cycle : valider ne publie pas (statut « valide », aucune version publiée)',
  (select statut = 'valide' and version_publiee_id is null from public.tr_themes where id = (select id from v2t)));
set role authenticated; select banc.qui('00000000-0000-0000-0000-00000000a001');
select public.tr_admin_theme_action((select id from v2t), 'publier');
reset role;
select banc.ok('V08c cycle : publier crée la version officielle sans mise à disposition',
  (select statut = 'publie' and version_publiee_id is not null from public.tr_themes where id = (select id from v2t))
  and not (select disponible_catalogue from public.tr_theme_commerce where theme_id = (select id from v2t)));
set role authenticated; select banc.qui('00000000-0000-0000-0000-00000000a001');
-- présentation commerciale
select banc.ok('V09 présentation : disposition connue acceptée', banc.erreur($q$select public.tr_admin_theme_presentation((select id from v2t), '{"ordinateur":{"disposition":"image_gauche","titre":"Beau"},"telephone":{"disposition":"maquette_telephone"}}'::jsonb)$q$) is null);
select banc.ok('V09b présentation : javascript: refusé', banc.erreur($q$select public.tr_admin_theme_presentation((select id from v2t), '{"ordinateur":{"image":"javascript:alert(1)"}}'::jsonb)$q$) ilike '%interdit%');
select banc.ok('V09c présentation : disposition inconnue refusée', banc.erreur($q$select public.tr_admin_theme_presentation((select id from v2t), '{"ordinateur":{"disposition":"n_importe"}}'::jsonb)$q$) ilike '%inconnue%');
-- bibliothèque
select banc.ok('V10 bibliothèque : ressources système présentes (sections, modèles, palettes)',
  (public.tr_admin_theme_ressources_compteurs()->'ressources'->'section'->>'total')::int >= 10
  and (public.tr_admin_theme_ressources_compteurs()->'ressources'->'modele'->>'total')::int >= 3
  and (public.tr_admin_theme_ressources_compteurs()->'ressources'->'palette'->>'total')::int >= 5);
create temp table v2r as select (public.tr_admin_theme_ressource_enregistrer(null, '{"bibliotheque":"section","nom":"Ma section","contenu":{"noeud":{"id":"q1","type":"section","children":[]}}}'::jsonb)->>'id')::uuid id;
select banc.ok('V10b bibliothèque : liste paginée, recherche et catégories', (public.tr_admin_theme_ressources('section', 'Grille de la carte')->>'total')::int = 1 and (public.tr_admin_theme_ressources('palette', null, null, false, false, 1, 3)->>'total')::int >= 5 and jsonb_array_length(public.tr_admin_theme_ressources('palette', null, null, false, false, 1, 3)->'lignes') = 3);
select banc.ok('V11 ressource : contenu invalide refusé', banc.erreur($q$select public.tr_admin_theme_ressource_enregistrer(null, '{"bibliotheque":"section","nom":"X","contenu":{"noeud":{"id":"q1","type":"pirate"}}}'::jsonb)$q$) ilike '%inconnu%');
select public.tr_admin_theme_ressource_enregistrer((select id from v2r), '{"contenu":{"noeud":{"id":"q1","type":"section","props":{"nom":"v2"},"children":[]}}}'::jsonb);
reset role;
select banc.ok('V12 ressource : nouvelle version + ancienne conservée',
  (public.tr_admin_theme_ressource_versions((select id from v2r))->'versions'->0->>'version')::int = 1
  and (select version from public.tr_theme_ressources where id = (select id from v2r)) = 2);
set role authenticated; select banc.qui('00000000-0000-0000-0000-00000000a001');
select banc.ok('V13 suppression refusée tant que non archivée', banc.erreur($q$select public.tr_admin_theme_ressource_action((select id from v2r), 'supprimer')$q$) ilike '%archivez%');
select public.tr_admin_theme_ressource_action((select id from v2r), 'archiver');
select banc.ok('V13b suppression après archivage (non utilisée)', (public.tr_admin_theme_ressource_action((select id from v2r), 'supprimer')->>'supprime')::boolean);
reset role;
select banc.ok('V14 ressource système : ni modifiable ni supprimable',
  banc.erreur($q$select public.tr_admin_theme_ressource_enregistrer((select id from public.tr_theme_ressources where origine='systeme' limit 1), '{"contenu":{}}'::jsonb)$q$) ilike '%dupliquez%');
set role authenticated; select banc.qui('00000000-0000-0000-0000-00000000a001');
reset role;
select banc.ok('V14b ressources système : chaque élément de section/modèle/composant passe la validation serveur',
  not exists (select 1 from public.tr_theme_ressources r where r.origine = 'systeme' and r.bibliotheque in ('section','composant')
              and banc.erreur(format('select public.tr__theme_valider_noeud(%L::jsonb, 1)', r.contenu->'noeud')) is not null)
  and not exists (select 1 from public.tr_theme_ressources r where r.origine = 'systeme' and r.bibliotheque = 'modele'
              and banc.erreur(format('select public.tr__theme_valider(%L::jsonb, %L)', jsonb_build_object('page', jsonb_build_object('sections', r.contenu->'sections')), '')) is not null));
-- accès gestionnaire aux fonctions v2
set role authenticated;
select banc.qui('00000000-0000-0000-0000-00000000b002');
select banc.ok('V15 gestionnaire : bibliothèque, produits admin, présentation, IA et export refusés',
  banc.erreur('select public.tr_admin_theme_ressources()') like '42501%'
  and banc.erreur($q$select public.tr_admin_theme_produits('10000000-0000-0000-0000-000000000001')$q$) like '42501%'
  and banc.erreur($q$select public.tr_admin_theme_presentation((select id from v2t), '{}'::jsonb)$q$) like '42501%'
  and banc.erreur($q$select public.tr_admin_theme_ia_autoriser('section','x')$q$) like '42501%'
  and banc.erreur($q$select public.tr_admin_theme_exporter((select id from v2t))$q$) like '42501%');
reset role; set role anon;
select banc.ok('V15b anonyme : fonctions v2 refusées', banc.erreur('select public.tr_admin_theme_ressources_compteurs()') like '42501%');
reset role; set role authenticated;
select banc.qui('00000000-0000-0000-0000-00000000a001');
reset role;
select banc.ok('V16 produits : lecture admin des produits réels d''un restaurant (isolés par restaurant)',
  jsonb_array_length(public.tr_admin_theme_produits('10000000-0000-0000-0000-000000000001')->'produits') = 3
  and not exists (select 1 from jsonb_array_elements(public.tr_admin_theme_produits('10000000-0000-0000-0000-000000000001')->'produits') x
                  where x->>'id' in (select id::text from public.products where restaurant_id <> '10000000-0000-0000-0000-000000000001')));
set role authenticated; select banc.qui('00000000-0000-0000-0000-00000000a001');
-- IA : quota
select public.tr_admin_theme_reglages('{"ia_quota_jour":2}'::jsonb);
select public.tr_admin_theme_ia_autoriser('section', 'a'); select public.tr_admin_theme_ia_autoriser('palette', 'b');
select banc.ok('V17 IA : quota quotidien appliqué par le serveur', banc.erreur($q$select public.tr_admin_theme_ia_autoriser('section','c')$q$) ilike '%quota%');
select public.tr_admin_theme_reglages('{"ia_active":false}'::jsonb);
select banc.ok('V17b IA : désactivable', banc.erreur($q$select public.tr_admin_theme_ia_autoriser('section','c')$q$) ilike '%désactivée%');
-- export journalisé
select banc.ok('V18 export : format v2 et journalisé', (public.tr_admin_theme_exporter((select id from v2t))->>'format_version')::int = 2);
reset role;
select banc.ok('V18b export journalisé', exists (select 1 from public.tr_journal_plateforme where element = 'export:theme-v2'));
-- nom de rubrique et interrupteurs
set role authenticated; select banc.qui('00000000-0000-0000-0000-00000000a001');
select public.tr_admin_theme_reglages('{"nom_rubrique":"Apparence du site"}'::jsonb);
select banc.ok('V19 nom de rubrique : enregistré', public.tr_admin_theme_reglages(null)->>'nom_rubrique' = 'Apparence du site');
select banc.ok('V19b nom de rubrique : trop court refusé', banc.erreur($q$select public.tr_admin_theme_reglages('{"nom_rubrique":"A"}'::jsonb)$q$) is not null);
select banc.ok('V20 vitrine : contenu dangereux refusé', banc.erreur($q$select public.tr_admin_theme_reglages('{"vitrine":{"bouton":{"texte":"<script>"}}}'::jsonb)$q$) ilike '%invalides%');
select public.tr_admin_theme_reglages('{"vitrine":{"colonnes":{"d":4}}}'::jsonb);
select banc.ok('V20b vitrine : réglages enregistrés', (public.tr_admin_theme_reglages(null)->'vitrine'->'colonnes'->>'d')::int = 4);
reset role;
select banc.ok('V21 stockage theme-medias : compartiment public créé, politiques admin seulement',
  exists (select 1 from storage.buckets where id = 'theme-medias' and public)
  and (select count(*) from pg_policies where tablename = 'objects' and policyname like 'theme medias admin%') = 4);
select banc.ok('V22 données métier toujours intactes après les tests v2',
  (select p from banc.empreinte_metier) = (select md5(string_agg(t::text, ',' order by id)) from public.products t)
  and (select o from banc.empreinte_metier) = (select md5(string_agg(t::text, ',' order by id)) from public.orders t));


-- ============================ v3 : pages, nouveaux éléments, installation, masquage ============================
set role authenticated; select banc.qui('00000000-0000-0000-0000-00000000a001');
select banc.ok('W01 thème multi-pages accepté (diaporama, forme, galerie)', banc.erreur($q$select public.tr_admin_theme_enregistrer_brouillon((select id from v2t), '{"schema":2,"pages":[{"id":"a","nom":"Accueil","chemin":"","sections":[{"id":"s1","type":"section","children":[{"id":"d1","type":"diaporama","props":{}},{"id":"f1","type":"forme","props":{}}]}]},{"id":"b","nom":"Carte","chemin":"carte","sections":[{"id":"s2","type":"section","children":[{"id":"g1","type":"galerie"}]}]}]}'::jsonb, '', null, false)$q$) is null);
select banc.ok('W02 deux pages à la même adresse refusées', banc.erreur($q$select public.tr_admin_theme_enregistrer_brouillon((select id from v2t), '{"pages":[{"id":"a","chemin":"x","sections":[]},{"id":"b","chemin":"x","sections":[]}]}'::jsonb, '', null, false)$q$) ilike '%même adresse%');
select banc.ok('W03 adresse de page invalide refusée', banc.erreur($q$select public.tr_admin_theme_enregistrer_brouillon((select id from v2t), '{"pages":[{"id":"a","chemin":"../x","sections":[]}]}'::jsonb, '', null, false)$q$) ilike '%adresse de page%');
select banc.ok('W04 installation des fournis idempotente (rien n''est recréé)', (public.tr_admin_theme_installer_fournis('[{"bibliotheque":"palette","nom":"Teranga Soleil","contenu":{"tokens":{"primary":"#112233"}}}]'::jsonb, '[{"slug":"epure","nom":"Épure","definition":{"schema":2,"pages":[]}}]'::jsonb)->>'ressources_ajoutees')::int = 0
  and (public.tr_admin_theme_installer_fournis('[]'::jsonb, '[{"slug":"epure","nom":"x","definition":{}}]'::jsonb)->>'themes_ajoutes')::int = 0);
select banc.ok('W05 installation : thème invalide refusé', banc.erreur($q$select public.tr_admin_theme_installer_fournis('[]'::jsonb, '[{"slug":"nouveau-test","nom":"X","definition":{"pages":[{"id":"a","chemin":"","sections":[{"id":"z","type":"pirate"}]}]}}]'::jsonb)$q$) ilike '%inconnu%');
create temp table w6 as select (public.tr_admin_theme_ressources('section', null, null, false, false, 1, 1)->'lignes'->0->>'id')::uuid id;
select public.tr_admin_theme_ressource_action((select id from w6), 'masquer');
select banc.ok('W06 masquer dans le Studio sans supprimer', not exists (select 1 from jsonb_array_elements(public.tr_admin_theme_ressources('section', null, null, false, false, 1, 200, true)->'lignes') x where (x->>'id')::uuid = (select id from w6))
  and exists (select 1 from jsonb_array_elements(public.tr_admin_theme_ressources('section', null, null, false, false, 1, 200, false)->'lignes') x where (x->>'id')::uuid = (select id from w6)));
select public.tr_admin_theme_ressource_action((select id from w6), 'afficher');
select banc.ok('W07 sélection par identifiants (trousse)', (public.tr_admin_theme_ressources(null, null, null, false, false, 1, 50, false, array[(select id from w6)])->>'total')::int = 1);
select banc.ok('W08 dix thèmes de démonstration : 3 pages chacun, en test, invisibles du catalogue',
  (select count(*) from jsonb_array_elements(public.tr_admin_theme_liste('test', null, 'nom', 1, 50)->'lignes') x where x->>'slug' in ('epure','prestige','maison-gastronomique','neo','teranga-revisite','elegance','audace','gazette','express','grand-ecran')) = 10);
reset role;
select banc.ok('W08b thèmes de démonstration : chaque définition a 3 pages',
  (select count(*) from public.tr_theme_versions v join public.tr_themes t on t.id = v.theme_id where t.slug in ('epure','prestige','maison-gastronomique','neo','teranga-revisite','elegance','audace','gazette','express','grand-ecran') and jsonb_array_length(v.definition->'pages') = 3) = 10);
set role authenticated; select banc.qui('00000000-0000-0000-0000-00000000a001');
create temp table x1 as select (public.tr_admin_theme_creer('{"nom":"Vide","slug":"depart-vide"}'::jsonb, '{"schema":2,"tokens":{},"pages":[{"id":"accueil","nom":"Accueil","chemin":"","sections":[]}]}'::jsonb, '')->>'id')::uuid id;
select banc.ok('X02 départ « projet de code vide » accepté', banc.erreur($q$select public.tr_admin_theme_creer('{"nom":"Code","slug":"depart-code"}'::jsonb, '{"schema":2,"tokens":{},"pages":[{"id":"accueil","nom":"Accueil","chemin":"","sections":[{"id":"se-code","type":"section","props":{},"children":[{"id":"cd-accueil","type":"code","props":{"rendu":"integre","html":"","css":"","js":""}}]}]}]}'::jsonb, '')$q$) is null);
create temp table x3 as select banc.erreur($q$select public.tr_admin_theme_enregistrer_brouillon((select id from x1), jsonb_build_object('schema', 2, 'pages', '[{"id":"accueil","nom":"Accueil","chemin":"","sections":[]}]'::jsonb, 'trousse', jsonb_build_object('ressources', jsonb_build_array(jsonb_build_object('id', (select id from w6), 'version', 1)))), '', null, false)$q$) e;
select banc.ok('X04 import : composant de bibliothèque d''origine « import » accepté', (public.tr_admin_theme_ressource_enregistrer(null, '{"bibliotheque":"composant","nom":"Composant importé","origine":"import","contenu":{"noeud":{"id":"c1","type":"code","props":{"html":"<p>x</p>"}}}}'::jsonb)->>'origine') = 'import');
select banc.ok('X05 icône favorite enregistrée dans la bibliothèque', (public.tr_admin_theme_ressource_enregistrer(null, '{"bibliotheque":"icone","nom":"pizza-slice","contenu":{"classe":"fa-solid fa-pizza-slice"}}'::jsonb)->>'bibliotheque') = 'icone');
select banc.ok('X06 animation personnalisée : CSS dangereux refusé', banc.erreur($q$select public.tr_admin_theme_ressource_enregistrer(null, '{"bibliotheque":"animation","nom":"x","contenu":{"anim":{},"css":"@import url(https://x.test/a.css);"}}'::jsonb)$q$) is not null);
select banc.ok('X07 sécurité : état des protections lisible par l''administration', (public.tr_admin_theme_securite()->>'fonctions_admin_anon')::int = 0);
reset role;
select banc.ok('X01 départ « page vide » : thème créé avec un canevas réellement vide', (select jsonb_array_length(v.definition->'pages'->0->'sections') = 0 from public.tr_theme_versions v where v.theme_id = (select id from x1) and v.etat = 'brouillon'));
select banc.ok('X03 trousse : références enregistrées dans le brouillon (pas de copie)', (select e is null from x3) and (select definition->'trousse'->'ressources'->0->>'id' from public.tr_theme_versions where theme_id = (select id from x1) and etat = 'brouillon') = (select id from w6)::text);
set role authenticated; select banc.qui('00000000-0000-0000-0000-00000000b002');
select banc.ok('X08 un gestionnaire ne peut ni installer ni lire la sécurité', banc.erreur($q$select public.tr_admin_theme_installer_fournis('[]'::jsonb,'[]'::jsonb)$q$) is not null and banc.erreur($q$select public.tr_admin_theme_securite()$q$) is not null);
reset role;
select format('%s %s%s', case when ok then 'OK    ' else 'ECHEC ' end, test, case when detail <> '' then ' — ' || detail else '' end) as resultat from banc.res order by n;
select count(*) filter (where ok) as reussis, count(*) filter (where not ok) as echecs, count(*) as total from banc.res;
