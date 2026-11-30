-- TerangaResto — BIBLIOTHÈQUE DE MODÈLES D'E-MAIL (PRÉPARÉ, NON APPLIQUÉ). Dépend de 20261201_parametres_avances.sql.
-- Principe :
--   - chaque e-mail automatique a un TYPE (événement existant : rappels J-5/J-3/J-1, J+10/J+20/J+30, etc.)
--     avec la liste des VARIABLES autorisées ({{nom_restaurant}}, {{date_expiration}}, …) ;
--   - plusieurs modèles par type (brouillon / actif / archivé) ; UN SEUL actif par type (index unique) ;
--   - chaque enregistrement crée une version dans l'historique : retour possible à une version précédente ;
--   - tr_rendre_modele(type, variables) : rendu côté serveur, valeurs échappées (HTML), variables inconnues
--     refusées à l'enregistrement et absentes du rendu. Les fonctions d'envoi l'appellent au moment de
--     l'envoi : le PROCHAIN e-mail utilise le modèle actif, sans redéployer le site. Les e-mails déjà envoyés
--     ne sont jamais modifiés. Sans modèle actif, la fonction d'envoi garde son contenu intégré actuel.
-- Les dates et la fréquence des rappels NE sont PAS modifiées (elles restent dans les fonctions d'envoi).
begin;

create table if not exists public.tr_types_email (
  type text primary key,
  libelle text not null,
  description text not null,
  declencheur text not null,          -- événement existant et fonction qui envoie
  branche boolean not null default false, -- la fonction d'envoi lit déjà la bibliothèque
  fournisseur text not null default 'resend',
  variables jsonb not null,           -- [{cle, libelle, exemple}]
  ordre int not null default 100
);
alter table public.tr_types_email enable row level security;
revoke all on table public.tr_types_email from anon, authenticated;

create table if not exists public.tr_modeles_email (
  id uuid primary key default gen_random_uuid(),
  type text not null references public.tr_types_email(type),
  nom text not null,
  sujet text not null,
  html text not null,
  statut text not null default 'brouillon' check (statut in ('brouillon', 'actif', 'archive')),
  version int not null default 1,
  cree_par uuid, cree_le timestamptz not null default now(),
  maj_par uuid, maj_le timestamptz not null default now(),
  active_le timestamptz
);
create unique index if not exists tr_modeles_email_un_actif on public.tr_modeles_email (type) where statut = 'actif';
alter table public.tr_modeles_email enable row level security;
revoke all on table public.tr_modeles_email from anon, authenticated;

create table if not exists public.tr_modeles_email_versions (
  id bigint generated always as identity primary key,
  modele_id uuid not null references public.tr_modeles_email(id) on delete cascade,
  version int not null,
  sujet text not null,
  html text not null,
  action text not null,               -- creation, modification, activation, archivage, restauration
  par uuid, le timestamptz not null default now(),
  unique (modele_id, version, action)
);
alter table public.tr_modeles_email_versions enable row level security;
revoke all on table public.tr_modeles_email_versions from anon, authenticated;

-- Variables communes
create or replace function public.tr__vars(extra jsonb) returns jsonb language sql immutable as $$
  select jsonb_build_array(
    jsonb_build_object('cle', 'nom_restaurant', 'libelle', 'Nom du restaurant', 'exemple', 'Chez Fatou'),
    jsonb_build_object('cle', 'nom_proprietaire', 'libelle', 'Nom du propriétaire', 'exemple', 'Fatou Ndiaye'),
    jsonb_build_object('cle', 'email', 'libelle', 'Adresse e-mail', 'exemple', 'contact@exemple.sn'),
    jsonb_build_object('cle', 'lien_espace', 'libelle', 'Lien vers l''espace', 'exemple', 'https://www.terangaresto.com/'))
    || extra;
$$;

insert into public.tr_types_email (type, libelle, description, declencheur, branche, variables, ordre) values
 ('abonnement_j5', 'Rappel d''abonnement J-5', 'Cinq jours avant la fin de l''essai ou de la période payée.',
  'clever-subscription-reminders (toutes les heures, inchangé)', false,
  public.tr__vars(jsonb_build_array(
    jsonb_build_object('cle','nom_forfait','libelle','Nom du forfait','exemple','Premium'),
    jsonb_build_object('cle','date_expiration','libelle','Date d''expiration','exemple','05/12/2026'),
    jsonb_build_object('cle','jours_restants','libelle','Jours restants','exemple','5'),
    jsonb_build_object('cle','montant','libelle','Montant','exemple','7 000 FCFA'),
    jsonb_build_object('cle','lien_renouvellement','libelle','Lien de renouvellement','exemple','https://www.terangaresto.com/?page=abonnement'))), 10),
 ('abonnement_j3', 'Rappel d''abonnement J-3', 'Trois jours avant la fin de la période.', 'clever-subscription-reminders', false,
  public.tr__vars(jsonb_build_array(
    jsonb_build_object('cle','nom_forfait','libelle','Nom du forfait','exemple','Premium'),
    jsonb_build_object('cle','date_expiration','libelle','Date d''expiration','exemple','03/12/2026'),
    jsonb_build_object('cle','jours_restants','libelle','Jours restants','exemple','3'),
    jsonb_build_object('cle','montant','libelle','Montant','exemple','7 000 FCFA'),
    jsonb_build_object('cle','lien_renouvellement','libelle','Lien de renouvellement','exemple','https://www.terangaresto.com/?page=abonnement'))), 20),
 ('abonnement_j1', 'Rappel d''abonnement J-1', 'Dernier jour avant la fin de la période.', 'clever-subscription-reminders', false,
  public.tr__vars(jsonb_build_array(
    jsonb_build_object('cle','nom_forfait','libelle','Nom du forfait','exemple','Premium'),
    jsonb_build_object('cle','date_expiration','libelle','Date d''expiration','exemple','01/12/2026'),
    jsonb_build_object('cle','jours_restants','libelle','Jours restants','exemple','1'),
    jsonb_build_object('cle','montant','libelle','Montant','exemple','7 000 FCFA'),
    jsonb_build_object('cle','lien_renouvellement','libelle','Lien de renouvellement','exemple','https://www.terangaresto.com/?page=abonnement'))), 30),
 ('abonnement_expire', 'Abonnement expiré (J+10, J+20, J+30)', 'Relances après expiration ; le compte reste conservé.',
  'clever-subscription-reminders', false,
  public.tr__vars(jsonb_build_array(
    jsonb_build_object('cle','nom_forfait','libelle','Nom du forfait','exemple','Starter'),
    jsonb_build_object('cle','date_expiration','libelle','Date d''expiration','exemple','20/11/2026'),
    jsonb_build_object('cle','jours_depuis_expiration','libelle','Jours depuis l''expiration','exemple','10'),
    jsonb_build_object('cle','lien_renouvellement','libelle','Lien de renouvellement','exemple','https://www.terangaresto.com/?page=abonnement'))), 40),
 ('bienvenue', 'Bienvenue après inscription', 'Envoyé à la création d''un espace restaurant.',
  'Aucun envoi automatique existant aujourd''hui : modèle prêt, à brancher sur la création de restaurant.', false,
  public.tr__vars('[]'::jsonb), 50),
 ('essai_active', 'Activation de l''essai gratuit', 'Confirme le début de l''essai de 10 jours.',
  'Aucun envoi automatique existant aujourd''hui : modèle prêt.', false,
  public.tr__vars(jsonb_build_array(jsonb_build_object('cle','date_expiration','libelle','Fin de l''essai','exemple','10/12/2026'))), 60),
 ('paiement_confirme', 'Confirmation de paiement', 'Après confirmation PayTech d''un abonnement.',
  'Aucun envoi automatique existant aujourd''hui : modèle prêt, à brancher sur paytech-webhook.', false,
  public.tr__vars(jsonb_build_array(
    jsonb_build_object('cle','nom_forfait','libelle','Nom du forfait','exemple','Premium'),
    jsonb_build_object('cle','montant','libelle','Montant','exemple','7 000 FCFA'),
    jsonb_build_object('cle','date_renouvellement','libelle','Prochaine échéance','exemple','30/12/2026'))), 70),
 ('paiement_echec', 'Échec de paiement', 'Après un paiement refusé ou annulé.',
  'Aucun envoi automatique existant aujourd''hui : modèle prêt.', false,
  public.tr__vars(jsonb_build_array(
    jsonb_build_object('cle','montant','libelle','Montant','exemple','7 000 FCFA'),
    jsonb_build_object('cle','lien_renouvellement','libelle','Lien pour réessayer','exemple','https://www.terangaresto.com/?page=abonnement'))), 80),
 ('domaine_rappel', 'Rappel de domaine', 'Rappel avant l''échéance d''un domaine personnalisé.',
  'Domaines (automatiser-domaines-cron) : à brancher.', false,
  public.tr__vars(jsonb_build_array(
    jsonb_build_object('cle','nom_domaine','libelle','Nom de domaine','exemple','chezfatou.sn'),
    jsonb_build_object('cle','date_expiration','libelle','Date d''échéance','exemple','15/01/2027'),
    jsonb_build_object('cle','montant','libelle','Montant','exemple','15 000 FCFA'),
    jsonb_build_object('cle','lien_renouvellement','libelle','Lien de renouvellement','exemple','https://www.terangaresto.com/?page=domaine'))), 90),
 ('domaine_bientot_expire', 'Domaine bientôt expiré', 'Quelques jours avant l''expiration du domaine.', 'Domaines : à brancher.', false,
  public.tr__vars(jsonb_build_array(
    jsonb_build_object('cle','nom_domaine','libelle','Nom de domaine','exemple','chezfatou.sn'),
    jsonb_build_object('cle','date_expiration','libelle','Date d''échéance','exemple','15/01/2027'),
    jsonb_build_object('cle','lien_renouvellement','libelle','Lien de renouvellement','exemple','https://www.terangaresto.com/?page=domaine'))), 100),
 ('domaine_expire', 'Domaine expiré', 'Après l''expiration du domaine.', 'Domaines : à brancher.', false,
  public.tr__vars(jsonb_build_array(
    jsonb_build_object('cle','nom_domaine','libelle','Nom de domaine','exemple','chezfatou.sn'),
    jsonb_build_object('cle','date_expiration','libelle','Date d''expiration','exemple','15/01/2027'),
    jsonb_build_object('cle','lien_renouvellement','libelle','Lien de renouvellement','exemple','https://www.terangaresto.com/?page=domaine'))), 110),
 ('domaine_renouvele', 'Renouvellement de domaine', 'Après un renouvellement confirmé.', 'Domaines : à brancher.', false,
  public.tr__vars(jsonb_build_array(
    jsonb_build_object('cle','nom_domaine','libelle','Nom de domaine','exemple','chezfatou.sn'),
    jsonb_build_object('cle','date_renouvellement','libelle','Nouvelle échéance','exemple','15/01/2028'),
    jsonb_build_object('cle','montant','libelle','Montant','exemple','15 000 FCFA'))), 120)
on conflict (type) do nothing;

-- Variables utilisées dans un texte : {{cle}}
create or replace function public.tr__variables_utilisees(p_texte text) returns text[] language sql immutable as $$
  select coalesce(array_agg(distinct m[1]), '{}') from regexp_matches(coalesce(p_texte, ''), '\{\{\s*([a-z_]+)\s*\}\}', 'g') m;
$$;

create or replace function public.tr__valider_modele(p_type text, p_sujet text, p_html text) returns void
language plpgsql stable security definer set search_path = public as $$
declare autorisees text[]; inconnues text[];
begin
  select array_agg(v->>'cle') into autorisees from public.tr_types_email t, jsonb_array_elements(t.variables) v where t.type = p_type;
  if autorisees is null then raise exception 'Type d''e-mail inconnu.' using errcode = '22023'; end if;
  select array_agg(x) into inconnues from unnest(public.tr__variables_utilisees(p_sujet || ' ' || p_html)) x where not (x = any (autorisees));
  if inconnues is not null then
    raise exception 'Variables inconnues pour ce type d''e-mail : %', array_to_string(inconnues, ', ') using errcode = '22023';
  end if;
  if length(btrim(coalesce(p_sujet, ''))) < 3 or length(p_sujet) > 200 then raise exception 'Objet invalide (3 à 200 caractères).' using errcode = '22023'; end if;
  if length(coalesce(p_html, '')) < 20 or length(p_html) > 200000 then raise exception 'Contenu invalide.' using errcode = '22023'; end if;
  if p_html ~* '<\s*script|javascript:|\son[a-z]+\s*=' then
    raise exception 'Le contenu ne doit contenir ni script ni attribut d''événement.' using errcode = '22023';
  end if;
end $$;

create or replace function public.tr__echapper_html(p text) returns text language sql immutable as $$
  select replace(replace(replace(replace(replace(coalesce(p, ''), '&', '&amp;'), '<', '&lt;'), '>', '&gt;'), '"', '&quot;'), '''', '&#039;');
$$;

-- RENDU (appelé par les fonctions d'envoi avec la clé serveur, et par l'aperçu de l'administration).
create or replace function public.tr_rendre_modele(p_type text, p_variables jsonb, p_modele_id uuid default null)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare m public.tr_modeles_email%rowtype; s text; h text; k text; v text;
begin
  if p_modele_id is not null then
    perform public.tr_exiger_admin_plateforme();
    select * into m from public.tr_modeles_email where id = p_modele_id;
  else
    -- Fonction SECURITY DEFINER : current_user est toujours le propriétaire ; on lit donc le rôle de la requête.
    if coalesce(nullif(current_setting('request.jwt.claims', true), '')::jsonb->>'role', '') not in ('service_role', '')
       and not public.tr_est_admin_plateforme() then
      raise exception 'Accès réservé au serveur.' using errcode = '42501';
    end if;
    select * into m from public.tr_modeles_email where type = p_type and statut = 'actif';
  end if;
  if m.id is null then return jsonb_build_object('modele_actif', false); end if;
  s := m.sujet; h := m.html;
  for k, v in select key, value from jsonb_each_text(coalesce(p_variables, '{}'::jsonb)) where key ~ '^[a-z_]{1,40}$' loop
    s := regexp_replace(s, '\{\{\s*' || k || '\s*\}\}', replace(coalesce(v, ''), '\', '\\'), 'g');
    h := regexp_replace(h, '\{\{\s*' || k || '\s*\}\}', replace(public.tr__echapper_html(v), '\', '\\'), 'g');
  end loop;
  -- Variable sans valeur : retirée plutôt qu'affichée « {{…}} »
  s := regexp_replace(s, '\{\{\s*[a-z_]+\s*\}\}', '', 'g');
  h := regexp_replace(h, '\{\{\s*[a-z_]+\s*\}\}', '', 'g');
  return jsonb_build_object('modele_actif', true, 'modele_id', m.id, 'version', m.version, 'nom', m.nom, 'sujet', s, 'html', h);
end $$;
revoke all on function public.tr_rendre_modele(text, jsonb, uuid) from public, anon;
grant execute on function public.tr_rendre_modele(text, jsonb, uuid) to authenticated, service_role;

-- ADMINISTRATION
create or replace function public.tr_admin_modeles_liste()
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  perform public.tr_exiger_admin_plateforme();
  return jsonb_build_object(
    'types', coalesce((select jsonb_agg(to_jsonb(t) order by t.ordre) from public.tr_types_email t), '[]'::jsonb),
    'modeles', coalesce((select jsonb_agg(to_jsonb(m) - 'html' order by m.type, m.statut, m.maj_le desc) from public.tr_modeles_email m), '[]'::jsonb));
end $$;

create or replace function public.tr_admin_modele_lire(p_id uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  perform public.tr_exiger_admin_plateforme();
  return jsonb_build_object('modele', (select to_jsonb(m) from public.tr_modeles_email m where id = p_id),
    'versions', coalesce((select jsonb_agg(jsonb_build_object('id', v.id, 'version', v.version, 'action', v.action, 'le', v.le, 'sujet', v.sujet) order by v.id desc)
                          from public.tr_modeles_email_versions v where v.modele_id = p_id), '[]'::jsonb));
end $$;

-- Créer (p_id null) ou modifier un modèle. Un modèle actif modifié reste actif (nouvelle version).
create or replace function public.tr_admin_modele_enregistrer(p_id uuid, p_type text, p_nom text, p_sujet text, p_html text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare m public.tr_modeles_email%rowtype; avant jsonb;
begin
  perform public.tr_exiger_admin_plateforme();
  if p_id is null then
    perform public.tr__valider_modele(p_type, p_sujet, p_html);
    insert into public.tr_modeles_email (type, nom, sujet, html, cree_par, maj_par)
      values (p_type, left(btrim(p_nom), 120), btrim(p_sujet), p_html, auth.uid(), auth.uid()) returning * into m;
    insert into public.tr_modeles_email_versions (modele_id, version, sujet, html, action, par) values (m.id, 1, m.sujet, m.html, 'creation', auth.uid());
    perform public.tr_journaliser('modele_email', 'modele:' || m.type || ':' || m.nom, null, jsonb_build_object('id', m.id, 'statut', m.statut));
  else
    select * into m from public.tr_modeles_email where id = p_id for update;
    if m.id is null then raise exception 'Modèle introuvable.' using errcode = 'P0002'; end if;
    if m.statut = 'archive' then raise exception 'Un modèle archivé doit être dupliqué avant modification.' using errcode = '22023'; end if;
    perform public.tr__valider_modele(m.type, p_sujet, p_html);
    avant := jsonb_build_object('version', m.version, 'sujet', m.sujet, 'nom', m.nom);
    update public.tr_modeles_email set nom = left(btrim(p_nom), 120), sujet = btrim(p_sujet), html = p_html,
      version = version + 1, maj_par = auth.uid(), maj_le = now() where id = p_id returning * into m;
    insert into public.tr_modeles_email_versions (modele_id, version, sujet, html, action, par) values (m.id, m.version, m.sujet, m.html, 'modification', auth.uid());
    perform public.tr_journaliser('modele_email', 'modele:' || m.type || ':' || m.nom, avant,
      jsonb_build_object('version', m.version, 'sujet', m.sujet, 'nom', m.nom, 'statut', m.statut));
  end if;
  return jsonb_build_object('ok', true, 'modele', to_jsonb(m) - 'html');
end $$;

create or replace function public.tr_admin_modele_dupliquer(p_id uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare src public.tr_modeles_email%rowtype;
begin
  perform public.tr_exiger_admin_plateforme();
  select * into src from public.tr_modeles_email where id = p_id;
  if src.id is null then raise exception 'Modèle introuvable.' using errcode = 'P0002'; end if;
  return public.tr_admin_modele_enregistrer(null, src.type, left(src.nom || ' (copie)', 120), src.sujet, src.html);
end $$;

-- Activer : l'ancien modèle actif du même type redevient brouillon. Effet immédiat sur le prochain envoi.
create or replace function public.tr_admin_modele_activer(p_id uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare m public.tr_modeles_email%rowtype; ancien uuid;
begin
  perform public.tr_exiger_admin_plateforme();
  select * into m from public.tr_modeles_email where id = p_id for update;
  if m.id is null then raise exception 'Modèle introuvable.' using errcode = 'P0002'; end if;
  if m.statut = 'archive' then raise exception 'Un modèle archivé ne peut pas être activé ; dupliquez-le.' using errcode = '22023'; end if;
  select id into ancien from public.tr_modeles_email where type = m.type and statut = 'actif' and id <> p_id for update;
  update public.tr_modeles_email set statut = 'brouillon' where id = ancien;
  update public.tr_modeles_email set statut = 'actif', active_le = now(), maj_par = auth.uid(), maj_le = now() where id = p_id;
  insert into public.tr_modeles_email_versions (modele_id, version, sujet, html, action, par)
    values (m.id, m.version, m.sujet, m.html, 'activation', auth.uid()) on conflict do nothing;
  perform public.tr_journaliser('modele_email', 'modele actif:' || m.type, jsonb_build_object('modele_actif', ancien),
    jsonb_build_object('modele_actif', m.id, 'nom', m.nom, 'version', m.version));
  return jsonb_build_object('ok', true, 'type', m.type, 'actif', m.id, 'ancien_actif', ancien);
end $$;

-- Désactiver la bibliothèque pour un type : retour au contenu intégré de la fonction d'envoi.
create or replace function public.tr_admin_modele_desactiver_type(p_type text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare ancien uuid;
begin
  perform public.tr_exiger_admin_plateforme();
  update public.tr_modeles_email set statut = 'brouillon', maj_par = auth.uid(), maj_le = now()
    where type = p_type and statut = 'actif' returning id into ancien;
  perform public.tr_journaliser('modele_email', 'modele actif:' || p_type, jsonb_build_object('modele_actif', ancien),
    jsonb_build_object('modele_actif', null, 'note', 'contenu intégré de la fonction d''envoi'));
  return jsonb_build_object('ok', true, 'ancien_actif', ancien);
end $$;

create or replace function public.tr_admin_modele_archiver(p_id uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare m public.tr_modeles_email%rowtype;
begin
  perform public.tr_exiger_admin_plateforme();
  select * into m from public.tr_modeles_email where id = p_id for update;
  if m.statut = 'actif' then raise exception 'Activez d''abord un autre modèle avant d''archiver le modèle actif.' using errcode = '22023'; end if;
  update public.tr_modeles_email set statut = 'archive', maj_par = auth.uid(), maj_le = now() where id = p_id;
  insert into public.tr_modeles_email_versions (modele_id, version, sujet, html, action, par) values (m.id, m.version, m.sujet, m.html, 'archivage', auth.uid()) on conflict do nothing;
  perform public.tr_journaliser('modele_email', 'modele:' || m.type || ':' || m.nom, jsonb_build_object('statut', m.statut), jsonb_build_object('statut', 'archive'));
  return jsonb_build_object('ok', true);
end $$;

-- Revenir à une version précédente (devient une nouvelle version : rien n'est effacé).
create or replace function public.tr_admin_modele_restaurer_version(p_version_id bigint)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v public.tr_modeles_email_versions%rowtype; m public.tr_modeles_email%rowtype;
begin
  perform public.tr_exiger_admin_plateforme();
  select * into v from public.tr_modeles_email_versions where id = p_version_id;
  if v.id is null then raise exception 'Version introuvable.' using errcode = 'P0002'; end if;
  select * into m from public.tr_modeles_email where id = v.modele_id;
  return public.tr_admin_modele_enregistrer(m.id, m.type, m.nom, v.sujet, v.html) || jsonb_build_object('restaure_depuis_version', v.version);
end $$;

create or replace function public.tr_admin_modele_apercu(p_id uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare m public.tr_modeles_email%rowtype; exemples jsonb;
begin
  perform public.tr_exiger_admin_plateforme();
  select * into m from public.tr_modeles_email where id = p_id;
  select jsonb_object_agg(v->>'cle', v->>'exemple') into exemples from public.tr_types_email t, jsonb_array_elements(t.variables) v where t.type = m.type;
  return public.tr_rendre_modele(m.type, exemples, p_id) || jsonb_build_object('donnees_demo', exemples);
end $$;

do $grants$
declare f text;
begin
  foreach f in array array['tr_admin_modeles_liste()', 'tr_admin_modele_lire(uuid)', 'tr_admin_modele_enregistrer(uuid, text, text, text, text)',
     'tr_admin_modele_dupliquer(uuid)', 'tr_admin_modele_activer(uuid)', 'tr_admin_modele_desactiver_type(text)', 'tr_admin_modele_archiver(uuid)',
     'tr_admin_modele_restaurer_version(bigint)', 'tr_admin_modele_apercu(uuid)'] loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $grants$;
revoke all on function public.tr__valider_modele(text, text, text) from public, anon, authenticated;

commit;
