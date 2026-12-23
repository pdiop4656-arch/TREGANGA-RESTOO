-- =====================================================================
-- TerangaResto — Notifications : suivi réel des e-mails Resend + modèle graphique commun
-- (migration 20261224_notifications_resend ; retour : 20261224_notifications_resend.retour.sql)
--
--  * Journal : tr_notif_messages (un e-mail Resend = une ligne, identifiant Resend unique),
--    tr_notif_evenements (événements de livraison, dédoublonnés par identifiant Svix et par
--    (message, type, instant)). Alimenté UNIQUEMENT par la fonction serveur tr-notifications :
--    webhook Resend signé (temps réel) + relecture de l'API Resend (rattrapage).
--    Aucun deuxième système d'envoi : Mail collectif (Gmail API) n'est pas concerné.
--  * Codes OTP et liens de connexion : masqués AVANT tout enregistrement (tr__notif_masquer).
--  * Bibliothèque : tr_notif_modeles (modèles graphiques paramétrables) ; tr_notif_config (modèle
--    actif + personnalisation). Moteur central : tr_notif_habiller(type, sujet, contenu, aperçu)
--    appelé par les fonctions d'envoi : contenu propre à chaque e-mail + apparence commune.
--  * Accès : RLS sans politique ; lecture admin par fonctions SECURITY DEFINER vérifiant
--    tr_exiger_admin_plateforme() ; écriture du journal réservée au rôle service.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. Tables
-- ---------------------------------------------------------------------
create table if not exists public.tr_notif_messages (
  id                 text primary key,                 -- identifiant Resend
  cree_le            timestamptz not null,
  destinataires      text[] not null default '{}',
  expediteur         text,
  sujet              text,
  type               text not null default 'autre',
  origine            text not null default 'inconnue',
  statut             text not null default 'accepte',
  dernier_evenement  text,
  livre_le           timestamptz,
  ouvert_le          timestamptz,
  clique_le          timestamptz,
  echec_le           timestamptz,
  erreur             text,
  rebond             jsonb,
  etiquettes         jsonb,
  html               text,
  texte              text,
  contenu_masque     boolean not null default false,
  details_recuperes  boolean not null default false,
  source             text not null default 'api',
  maj_le             timestamptz not null default now(),
  constraint tr_notif_messages_statut_ck check (statut in ('accepte','en_attente','envoye','livre','ouvert','clique','echec','rejete','rebond','plainte','annule')),
  constraint tr_notif_messages_taille_ck check (coalesce(length(html),0) <= 400000 and coalesce(length(texte),0) <= 100000)
);
create index if not exists tr_notif_messages_cree_idx on public.tr_notif_messages (cree_le desc);
create index if not exists tr_notif_messages_type_idx on public.tr_notif_messages (type, cree_le desc);
create index if not exists tr_notif_messages_statut_idx on public.tr_notif_messages (statut, cree_le desc);
create index if not exists tr_notif_messages_details_idx on public.tr_notif_messages (cree_le desc) where not details_recuperes;

create table if not exists public.tr_notif_evenements (
  id          bigserial primary key,
  message_id  text not null references public.tr_notif_messages(id) on delete cascade,
  type        text not null,
  survenu_le  timestamptz not null,
  source      text not null,
  svix_id     text unique,
  donnees     jsonb,
  recu_le     timestamptz not null default now(),
  constraint tr_notif_evenements_unique unique (message_id, type, survenu_le)
);
create index if not exists tr_notif_evenements_msg_idx on public.tr_notif_evenements (message_id, survenu_le);

create table if not exists public.tr_notif_modeles (
  cle          text primary key,
  nom          text not null,
  description  text not null,
  style        text not null,
  ordre        int not null default 0,
  html         text not null
);

create table if not exists public.tr_notif_config (
  cle                   text primary key default 'principal' check (cle = 'principal'),
  modele_actif          text not null references public.tr_notif_modeles(cle),
  personnalisation      jsonb not null default '{}'::jsonb,
  modifie_par           text,
  modifie_le            timestamptz,
  derniere_synchro      timestamptz,
  derniere_synchro_bilan jsonb,
  derniere_erreur_synchro text,
  webhook_id            text,
  webhook_installe_le   timestamptz,
  dernier_webhook_le    timestamptz,
  auth_appliques_le     timestamptz,
  auth_empreinte        text
);

create table if not exists public.tr_notif_secrets (
  cle    text primary key,
  valeur text not null,
  maj_le timestamptz not null default now()
);

create table if not exists public.tr_notif_historique_modele (
  id          bigserial primary key,
  le          timestamptz not null default now(),
  admin_email text,
  action      text not null,
  avant       jsonb,
  apres       jsonb
);

alter table public.tr_notif_messages enable row level security;
alter table public.tr_notif_evenements enable row level security;
alter table public.tr_notif_modeles enable row level security;
alter table public.tr_notif_config enable row level security;
alter table public.tr_notif_secrets enable row level security;
alter table public.tr_notif_historique_modele enable row level security;
revoke all on public.tr_notif_messages, public.tr_notif_evenements, public.tr_notif_modeles, public.tr_notif_config,
              public.tr_notif_secrets, public.tr_notif_historique_modele from anon, authenticated, public;
revoke all on sequence public.tr_notif_evenements_id_seq, public.tr_notif_historique_modele_id_seq from anon, authenticated, public;

-- ---------------------------------------------------------------------
-- 2. Classification, statuts, masquage
-- ---------------------------------------------------------------------
create or replace function public.tr__notif_classer(p_sujet text, p_expediteur text, p_etiquettes jsonb)
returns text[] language plpgsql immutable set search_path to 'pg_catalog' as $$
declare s text := lower(coalesce(p_sujet, '')); t text; o text;
begin
  -- Étiquettes posées par les fonctions TerangaResto (envois à partir de cette version).
  if p_etiquettes is not null and jsonb_typeof(p_etiquettes) = 'object' then
    t := p_etiquettes->>'type'; o := p_etiquettes->>'origine';
  elsif p_etiquettes is not null and jsonb_typeof(p_etiquettes) = 'array' then
    select max(e->>'value') filter (where e->>'name' = 'type'), max(e->>'value') filter (where e->>'name' = 'origine')
      into t, o from jsonb_array_elements(p_etiquettes) e;
  end if;
  if t in ('otp','verification','securite','rappel_abonnement','rappel_expiration','notification','alerte','test','autre') then
    return array[t, coalesce(nullif(o, ''), 'inconnue')];
  end if;
  return case
    when s like '[test]%' or s like 'test %' then array['test', 'tests']
    when s ~ '(e-mail|email) des commandes' then array['verification', 'rapid-processor']
    when s ~ '(sign-in link|magic link|lien de connexion|code de connexion|code de v[ée]rification|your login code|one-time)' then array['otp', 'supabase-auth']
    when s ~ '(confirm your (signup|email|mail)|confirmez votre (inscription|adresse)|confirm signup|v[ée]rifiez votre adresse)' then array['verification', 'supabase-auth']
    when s ~ '(reset (your )?password|r[ée]initialis|mot de passe|change (of )?email|changement d.adresse|reauthentication|invitation)' then array['securite', 'supabase-auth']
    when s ~ '^nouvelle commande' then array['notification', 'send-order-email']
    when s ~ '(mail collectif|autorisation gmail)' then array['alerte', 'admin-gmail-surveillance']
    when s ~ '(expire dans|dernier jour avant la fin|expire bient[oô]t|renouvel)' then array['rappel_abonnement', 'clever-subscription-reminders']
    when s ~ '(toujours disponible|dernier rappel concernant|a expir[ée]|abonnement expir)' then array['rappel_expiration', 'clever-subscription-reminders']
    else array['autre', 'inconnue'] end;
end $$;

create or replace function public.tr__notif_statut(p_evenement text) returns text
language sql immutable set search_path to 'pg_catalog' as $$
  select case lower(coalesce(p_evenement, ''))
    when 'queued' then 'en_attente' when 'scheduled' then 'en_attente' when 'delivery_delayed' then 'en_attente'
    when 'sent' then 'envoye' when 'delivered' then 'livre' when 'opened' then 'ouvert' when 'clicked' then 'clique'
    when 'bounced' then 'rebond' when 'complained' then 'plainte' when 'failed' then 'echec'
    when 'suppressed' then 'rejete' when 'canceled' then 'annule' when 'cancelled' then 'annule'
    else 'accepte' end
$$;

-- Rang d'avancement : un événement plus ancien ou moins avancé ne fait jamais reculer le statut.
create or replace function public.tr__notif_rang(p_statut text) returns int
language sql immutable set search_path to 'pg_catalog' as $$
  select case p_statut when 'accepte' then 0 when 'en_attente' then 1 when 'envoye' then 2 when 'livre' then 3
    when 'ouvert' then 4 when 'clique' then 5 when 'annule' then 6 when 'echec' then 7 when 'rejete' then 7
    when 'rebond' then 8 when 'plainte' then 9 else 0 end
$$;

-- Codes OTP, liens magiques et jetons : jamais conservés en clair.
create or replace function public.tr__notif_masquer(p_contenu text, p_type text) returns text
language plpgsql immutable set search_path to 'pg_catalog' as $$
declare r text := p_contenu;
begin
  if r is null then return null; end if;
  r := regexp_replace(r, '(https?://[^\s"''<>]*(token|code|otp|confirm|verify|recovery|magiclink|type=)[^\s"''<>]*)', '[lien de connexion masqué]', 'gi');
  if p_type in ('otp','verification','securite') or r ~* '(code de v[ée]rification|one-time|code de connexion)' then
    r := regexp_replace(r, '(^|[^0-9#&A-Za-z])([0-9][0-9 ]{2,10}[0-9])(?![0-9])', '\1••••••', 'g');
  end if;
  return r;
end $$;

-- ---------------------------------------------------------------------
-- 3. Écriture du journal (rôle service uniquement : fonction tr-notifications)
-- ---------------------------------------------------------------------
create or replace function public.tr__notif_appliquer_statut(p_id text, p_evenement text, p_le timestamptz, p_erreur text, p_rebond jsonb)
returns void language plpgsql security definer set search_path to 'public' as $$
declare m public.tr_notif_messages; st text := public.tr__notif_statut(p_evenement);
begin
  select * into m from public.tr_notif_messages where id = p_id for update;
  if not found then return; end if;
  update public.tr_notif_messages set
    statut = case when public.tr__notif_rang(st) >= public.tr__notif_rang(statut) then st else statut end,
    dernier_evenement = case when public.tr__notif_rang(st) >= public.tr__notif_rang(statut) then lower(p_evenement) else dernier_evenement end,
    livre_le  = case when st in ('livre','ouvert','clique') then coalesce(livre_le, p_le) else livre_le end,
    ouvert_le = case when st in ('ouvert','clique') then coalesce(ouvert_le, p_le) else ouvert_le end,
    clique_le = case when st = 'clique' then coalesce(clique_le, p_le) else clique_le end,
    echec_le  = case when st in ('echec','rejete','rebond','plainte') then coalesce(echec_le, p_le) else echec_le end,
    erreur = coalesce(left(p_erreur, 1000), erreur),
    rebond = coalesce(p_rebond, rebond),
    maj_le = now()
  where id = p_id;
end $$;

-- Webhook Resend (signature Svix vérifiée par la fonction serveur avant l'appel).
create or replace function public.tr_notif_webhook(p_svix_id text, p_charge jsonb) returns jsonb
language plpgsql security definer set search_path to 'public' as $$
declare d jsonb := p_charge->'data'; v_id text := p_charge->'data'->>'email_id'; v_type text := p_charge->>'type';
        v_ev text; v_le timestamptz; cls text[]; n int;
begin
  if v_id is null or v_type is null or v_type not like 'email.%' then return jsonb_build_object('ignore', true); end if;
  v_ev := replace(v_type, 'email.', '');
  v_le := coalesce((p_charge->>'created_at')::timestamptz, now());
  cls := public.tr__notif_classer(d->>'subject', d->>'from', d->'tags');
  insert into public.tr_notif_messages (id, cree_le, destinataires, expediteur, sujet, type, origine, etiquettes, source)
  values (v_id, coalesce((d->>'created_at')::timestamptz, v_le),
          coalesce((select array_agg(x) from jsonb_array_elements_text(case when jsonb_typeof(d->'to') = 'array' then d->'to' else '[]'::jsonb end) x), '{}'),
          d->>'from', public.tr__notif_masquer(d->>'subject', cls[1]), cls[1], cls[2], d->'tags', 'webhook')
  on conflict (id) do nothing;
  insert into public.tr_notif_evenements (message_id, type, survenu_le, source, svix_id, donnees)
  values (v_id, v_ev, v_le, 'webhook', p_svix_id, d - 'html' - 'text' - 'subject')
  on conflict do nothing;
  get diagnostics n = row_count;
  if n = 0 then return jsonb_build_object('doublon', true); end if;
  perform public.tr__notif_appliquer_statut(v_id, v_ev, v_le,
    coalesce(d->'bounce'->>'message', d->'failed'->>'reason', d->>'reason'),
    case when v_ev = 'bounced' then d->'bounce' end);
  update public.tr_notif_config set dernier_webhook_le = now() where cle = 'principal';
  return jsonb_build_object('enregistre', true, 'message', v_id, 'evenement', v_ev);
end $$;

-- Relecture de l'API Resend : liste (id, to, from, subject, created_at, last_event).
create or replace function public.tr_notif_import_liste(p_elements jsonb) returns jsonb
language plpgsql security definer set search_path to 'public' as $$
declare e jsonb; cls text[]; v_nouveaux int := 0; v_maj int := 0; v_connus int := 0; m public.tr_notif_messages; v_ev text;
begin
  for e in select * from jsonb_array_elements(coalesce(p_elements, '[]'::jsonb)) loop
    continue when e->>'id' is null;
    select * into m from public.tr_notif_messages where id = e->>'id';
    v_ev := lower(coalesce(e->>'last_event', ''));
    if not found then
      cls := public.tr__notif_classer(e->>'subject', e->>'from', e->'tags');
      insert into public.tr_notif_messages (id, cree_le, destinataires, expediteur, sujet, type, origine, source)
      values (e->>'id', (e->>'created_at')::timestamptz,
              coalesce((select array_agg(x) from jsonb_array_elements_text(case when jsonb_typeof(e->'to') = 'array' then e->'to' else '[]'::jsonb end) x), '{}'),
              e->>'from', public.tr__notif_masquer(e->>'subject', cls[1]), cls[1], cls[2], 'api');
      v_nouveaux := v_nouveaux + 1;
    else
      v_connus := v_connus + 1;
    end if;
    if v_ev <> '' then
      insert into public.tr_notif_evenements (message_id, type, survenu_le, source, donnees)
      select e->>'id', v_ev, now(), 'api', jsonb_build_object('last_event', v_ev)
       where not exists (select 1 from public.tr_notif_evenements x where x.message_id = e->>'id' and x.type = v_ev);
      if found then
        perform public.tr__notif_appliquer_statut(e->>'id', v_ev, now(), null, null);
        v_maj := v_maj + 1;
      end if;
    end if;
  end loop;
  return jsonb_build_object('nouveaux', v_nouveaux, 'connus', v_connus, 'statuts_mis_a_jour', v_maj);
end $$;

create or replace function public.tr_notif_import_detail(p_id text, p_detail jsonb) returns void
language plpgsql security definer set search_path to 'public' as $$
declare m public.tr_notif_messages; cls text[]; v_type text;
begin
  select * into m from public.tr_notif_messages where id = p_id for update;
  if not found then return; end if;
  v_type := m.type;
  if p_detail ? 'tags' and p_detail->'tags' is not null and jsonb_typeof(p_detail->'tags') in ('array','object') then
    cls := public.tr__notif_classer(coalesce(p_detail->>'subject', m.sujet), m.expediteur, p_detail->'tags');
    if cls[1] <> 'autre' then v_type := cls[1]; end if;
  end if;
  update public.tr_notif_messages set
    html = left(public.tr__notif_masquer(p_detail->>'html', v_type), 400000),
    texte = left(public.tr__notif_masquer(p_detail->>'text', v_type), 100000),
    contenu_masque = (p_detail->>'html') is distinct from public.tr__notif_masquer(p_detail->>'html', v_type)
                  or (p_detail->>'text') is distinct from public.tr__notif_masquer(p_detail->>'text', v_type),
    type = v_type, origine = case when cls is not null and cls[1] <> 'autre' then cls[2] else origine end,
    etiquettes = coalesce(p_detail->'tags', etiquettes),
    details_recuperes = true, maj_le = now()
  where id = p_id;
  if coalesce(p_detail->>'last_event', '') <> '' then
    insert into public.tr_notif_evenements (message_id, type, survenu_le, source, donnees)
    select p_id, lower(p_detail->>'last_event'), now(), 'api', jsonb_build_object('last_event', p_detail->>'last_event')
     where not exists (select 1 from public.tr_notif_evenements x where x.message_id = p_id and x.type = lower(p_detail->>'last_event'));
    if found then perform public.tr__notif_appliquer_statut(p_id, p_detail->>'last_event', now(), null, null); end if;
  end if;
end $$;

-- Message envoyé par tr-notifications (e-mail de test) : enregistré dès l'acceptation par Resend.
create or replace function public.tr_notif_enregistrer_envoi(p_id text, p_destinataire text, p_expediteur text, p_sujet text, p_type text, p_origine text, p_html text)
returns void language sql security definer set search_path to 'public' as $$
  insert into public.tr_notif_messages (id, cree_le, destinataires, expediteur, sujet, type, origine, html, details_recuperes, source)
  values (p_id, now(), array[p_destinataire], p_expediteur, p_sujet, p_type, p_origine, public.tr__notif_masquer(p_html, p_type), true, 'envoi')
  on conflict (id) do nothing;
$$;

create or replace function public.tr_notif_bilan_synchro(p_bilan jsonb, p_erreur text) returns void
language sql security definer set search_path to 'public' as $$
  update public.tr_notif_config set derniere_synchro = now(), derniere_synchro_bilan = p_bilan, derniere_erreur_synchro = p_erreur where cle = 'principal';
$$;

create or replace function public.tr_notif_secret(p_cle text) returns text
language sql stable security definer set search_path to 'public' as $$ select valeur from public.tr_notif_secrets where cle = p_cle $$;

create or replace function public.tr_notif_secret_enregistrer(p_cle text, p_valeur text, p_webhook_id text) returns void
language plpgsql security definer set search_path to 'public' as $$
begin
  insert into public.tr_notif_secrets (cle, valeur) values (p_cle, p_valeur)
    on conflict (cle) do update set valeur = excluded.valeur, maj_le = now();
  if p_webhook_id is not null then
    update public.tr_notif_config set webhook_id = p_webhook_id, webhook_installe_le = now() where cle = 'principal';
  end if;
end $$;

-- ---------------------------------------------------------------------
-- 4. Moteur de rendu commun
-- ---------------------------------------------------------------------
create or replace function public.tr__notif_perso(p jsonb) returns jsonb
language plpgsql immutable set search_path to 'pg_catalog' as $$
declare d jsonb := jsonb_build_object(
  'couleur_principale', '#E8871E', 'couleur_secondaire', '#1F6B45', 'couleur_fond', '#F4F1EB', 'couleur_texte', '#2B2B2B',
  'police', 'arial', 'logo', 'image', 'entete', 'Le partenaire digital de votre restaurant',
  'pied', 'Vous recevez cet e-mail dans le cadre de votre utilisation de TerangaResto.',
  'contact_email', 'terangaresto221@gmail.com', 'contact_telephone', '', 'adresse', 'Dakar, Sénégal',
  'bouton', 'plein', 'alignement', 'gauche');
  r jsonb := d || coalesce(p, '{}'::jsonb); k text;
begin
  foreach k in array array['couleur_principale','couleur_secondaire','couleur_fond','couleur_texte'] loop
    if coalesce(r->>k, '') !~ '^#[0-9A-Fa-f]{6}$' then r := jsonb_set(r, array[k], d->k); end if;
  end loop;
  if r->>'police' not in ('arial','helvetica','verdana','trebuchet','georgia','tahoma') then r := jsonb_set(r, '{police}', '"arial"'); end if;
  if r->>'logo' not in ('image','texte') then r := jsonb_set(r, '{logo}', '"image"'); end if;
  if r->>'bouton' not in ('plein','arrondi','contour') then r := jsonb_set(r, '{bouton}', '"plein"'); end if;
  if r->>'alignement' not in ('gauche','centre') then r := jsonb_set(r, '{alignement}', '"gauche"'); end if;
  foreach k in array array['entete','pied','contact_email','contact_telephone','adresse'] loop
    r := jsonb_set(r, array[k], to_jsonb(left(coalesce(r->>k, ''), 300)));
  end loop;
  return r;
end $$;

create or replace function public.tr__notif_esc(t text) returns text
language sql immutable set search_path to 'pg_catalog' as $$
  select replace(replace(replace(replace(replace(coalesce(t, ''), '&', '&amp;'), '<', '&lt;'), '>', '&gt;'), '"', '&quot;'), '''', '&#39;')
$$;

-- Applique un modèle (actif par défaut) et une personnalisation (active par défaut) à un contenu.
-- Le contenu garde ses textes et variables ; seule l'apparence est commune.
create or replace function public.tr_notif_habiller(p_type text, p_sujet text, p_contenu text, p_apercu text default null,
                                                    p_modele text default null, p_perso jsonb default null) returns text
language plpgsql stable security definer set search_path to 'public' as $$
declare c public.tr_notif_config; m public.tr_notif_modeles; p jsonb; h text; corps text := coalesce(p_contenu, '');
        police text; c1 text; c2 text; fond text; txt text; aligne text; btn text; logo_clair text; logo_sombre text; contact text;
        site text := 'https://www.terangaresto.com';
begin
  select * into c from public.tr_notif_config where cle = 'principal';
  select * into m from public.tr_notif_modeles where cle = coalesce(p_modele, c.modele_actif, 'signature');
  if not found then select * into m from public.tr_notif_modeles order by ordre limit 1; end if;
  p := public.tr__notif_perso(coalesce(p_perso, c.personnalisation));
  c1 := p->>'couleur_principale'; c2 := p->>'couleur_secondaire'; fond := p->>'couleur_fond'; txt := p->>'couleur_texte';
  police := case p->>'police' when 'helvetica' then 'Helvetica,Arial,sans-serif' when 'verdana' then 'Verdana,Geneva,sans-serif'
    when 'trebuchet' then '''Trebuchet MS'',Arial,sans-serif' when 'georgia' then 'Georgia,''Times New Roman'',serif'
    when 'tahoma' then 'Tahoma,Verdana,sans-serif' else 'Arial,Helvetica,sans-serif' end;
  aligne := case when p->>'alignement' = 'centre' then 'center' else 'left' end;
  btn := case p->>'bouton'
    when 'contour' then 'display:inline-block;padding:12px 24px;border:2px solid ' || c1 || ';border-radius:10px;color:' || c1 || ';background:#ffffff;font-weight:700;font-size:15px;text-decoration:none;'
    when 'arrondi' then 'display:inline-block;padding:13px 28px;border-radius:999px;background:' || c1 || ';color:#ffffff;font-weight:700;font-size:15px;text-decoration:none;'
    else 'display:inline-block;padding:13px 26px;border-radius:10px;background:' || c1 || ';color:#ffffff;font-weight:700;font-size:15px;text-decoration:none;' end;
  logo_clair := case when p->>'logo' = 'image'
    then '<img src="' || site || '/assets/images/email/logo-email-horizontal.png" width="190" alt="TerangaResto" style="display:block;width:190px;max-width:100%;height:auto;border:0;">'
    else '<span style="font-size:24px;font-weight:800;color:' || txt || ';font-family:' || police || ';">Teranga<span style="color:' || c1 || ';">Resto</span></span>' end;
  logo_sombre := case when p->>'logo' = 'image'
    then '<table role="presentation" cellspacing="0" cellpadding="0" border="0"><tr><td style="padding-right:10px;"><img src="' || site || '/assets/images/email/logo-email-icone.png" width="42" height="42" alt="" style="display:block;width:42px;height:42px;border:0;"></td><td style="font-size:22px;font-weight:800;color:#ffffff;font-family:' || police || ';">TerangaResto</td></tr></table>'
    else '<span style="font-size:24px;font-weight:800;color:#ffffff;font-family:' || police || ';">TerangaResto</span>' end;
  contact := concat_ws(' · ', nullif(public.tr__notif_esc(p->>'adresse'), ''),
    case when coalesce(p->>'contact_email', '') <> '' then '<a href="mailto:' || public.tr__notif_esc(p->>'contact_email') || '" style="color:inherit;">' || public.tr__notif_esc(p->>'contact_email') || '</a>' end,
    nullif(public.tr__notif_esc(p->>'contact_telephone'), ''));

  -- Habillage des éléments de contenu (classes sémantiques posées par les fonctions d'envoi).
  corps := replace(corps, '<h1 class="tr-titre">', '<h1 style="margin:0 0 16px 0;font-family:' || police || ';font-size:22px;line-height:1.3;font-weight:800;color:' || txt || ';text-align:' || aligne || ';">');
  corps := replace(corps, '<h2 class="tr-sous-titre">', '<h2 style="margin:22px 0 10px 0;font-family:' || police || ';font-size:16px;line-height:1.35;font-weight:800;color:' || txt || ';">');
  corps := replace(corps, '<p class="tr-petit">', '<p style="margin:14px 0 0 0;font-family:' || police || ';font-size:12.5px;line-height:1.6;color:#777777;text-align:' || aligne || ';">');
  corps := replace(corps, '<p>', '<p style="margin:0 0 14px 0;font-family:' || police || ';font-size:15px;line-height:1.65;color:' || txt || ';text-align:' || aligne || ';">');
  corps := replace(corps, '<a class="tr-bouton" ', '<a style="' || btn || '" ');
  corps := replace(corps, '<div class="tr-bouton-zone">', '<div style="margin:22px 0;text-align:' || aligne || ';">');
  corps := replace(corps, '<div class="tr-code">', '<div style="margin:22px auto;padding:16px 20px;max-width:300px;border-radius:14px;background:' || fond || ';border:1px solid ' || c1 || '33;text-align:center;font-family:''Courier New'',Courier,monospace;font-size:30px;font-weight:800;letter-spacing:6px;color:' || txt || ';">');
  corps := replace(corps, '<div class="tr-encadre">', '<div style="margin:18px 0;padding:14px 16px;border-radius:12px;background:' || fond || ';border-left:4px solid ' || c1 || ';font-family:' || police || ';font-size:14px;line-height:1.6;color:' || txt || ';">');
  corps := replace(corps, '<div class="tr-fort">', '<div style="margin:18px 0;padding:16px 18px;border-radius:12px;background:' || c2 || ';color:#ffffff;font-family:' || police || ';font-size:15px;line-height:1.5;">');
  corps := replace(corps, '<td class="tr-cellule">', '<td style="padding:10px 0;border-bottom:1px solid #ece6dc;font-family:' || police || ';font-size:14px;color:' || txt || ';vertical-align:middle;">');
  corps := replace(corps, '<td class="tr-cellule-droite">', '<td style="padding:10px 0;border-bottom:1px solid #ece6dc;font-family:' || police || ';font-size:14px;color:' || txt || ';text-align:right;white-space:nowrap;vertical-align:middle;font-weight:700;">');

  h := m.html;
  h := replace(h, '{{CONTENU}}', corps);
  h := replace(h, '{{SUJET}}', public.tr__notif_esc(p_sujet));
  h := replace(h, '{{APERCU}}', public.tr__notif_esc(coalesce(p_apercu, p_sujet)));
  h := replace(h, '{{C1}}', c1); h := replace(h, '{{C2}}', c2); h := replace(h, '{{FOND}}', fond); h := replace(h, '{{TEXTE}}', txt);
  h := replace(h, '{{POLICE}}', police);
  h := replace(h, '{{LOGO_CLAIR}}', logo_clair); h := replace(h, '{{LOGO_SOMBRE}}', logo_sombre);
  h := replace(h, '{{ENTETE}}', public.tr__notif_esc(p->>'entete'));
  h := replace(h, '{{PIED}}', public.tr__notif_esc(p->>'pied'));
  h := replace(h, '{{CONTACT}}', coalesce(contact, ''));
  h := replace(h, '{{SITE}}', site);
  h := replace(h, '{{ANNEE}}', to_char(now() at time zone 'Africa/Dakar', 'YYYY'));
  return h;
end $$;

-- Contenus d'exemple (aperçus et e-mails de test), rédigés comme les vrais messages.
create or replace function public.tr_notif_exemple(p_type text) returns jsonb
language sql immutable set search_path to 'pg_catalog' as $$
  select case p_type
    when 'otp' then jsonb_build_object('sujet', 'Votre code de connexion TerangaResto', 'apercu', 'Votre code de vérification',
      'contenu', '<h1 class="tr-titre">Votre code de vérification</h1><p>Utilisez le code ci-dessous dans TerangaResto pour continuer.</p><div class="tr-code">482 913</div><p class="tr-petit">Ce code est personnel et expire rapidement. Si vous n’êtes pas à l’origine de cette demande, ignorez cet e-mail.</p>')
    when 'verification' then jsonb_build_object('sujet', 'Vérification de l’e-mail des commandes — Chez Fatou', 'apercu', 'Code de vérification',
      'contenu', '<h1 class="tr-titre">Vérifiez l’e-mail des commandes</h1><p>Cette adresse deviendra l’adresse de réception des nouvelles commandes de <strong>Chez Fatou</strong>.</p><div class="tr-code">48 291 375</div><p class="tr-petit">Ce code expire dans 15 minutes. Si vous n’avez pas demandé ce changement, ignorez cet e-mail.</p>')
    when 'rappel_expiration' then jsonb_build_object('sujet', 'Votre compte TerangaResto est toujours disponible', 'apercu', 'Votre abonnement a expiré il y a 10 jours',
      'contenu', '<h1 class="tr-titre">Votre compte est toujours disponible</h1><p>Bonjour,</p><p>Votre abonnement a expiré il y a <strong>10 jours</strong> (le 13/12/2026).</p><p>Votre espace <strong>Chez Fatou</strong> est toujours conservé. Si vous souhaitez reprendre votre activité, vous pouvez réactiver votre abonnement depuis votre espace TerangaResto.</p><div class="tr-encadre"><strong>Starter : 4 000 FCFA / mois</strong><br><strong>Premium : 8 000 FCFA / mois</strong></div><div class="tr-bouton-zone"><a class="tr-bouton" href="https://www.terangaresto.com/?page=abonnement">Réactiver mon abonnement</a></div><p>Nous serions heureux de vous revoir.</p>')
    when 'notification' then jsonb_build_object('sujet', 'Nouvelle commande #1042 — Chez Fatou', 'apercu', 'Nouvelle commande #1042',
      'contenu', '<h1 class="tr-titre">Nouvelle commande #1042</h1><p class="tr-petit">23 décembre 2026 · 12:40</p><div class="tr-encadre"><strong>Awa Diop</strong><br>Téléphone — 77 000 00 00<br>Mode — Livraison · Paiement — Wave</div><table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="border-collapse:collapse;"><tr><td class="tr-cellule">2 × Thiéboudienne</td><td class="tr-cellule-droite">7 000 FCFA</td></tr><tr><td class="tr-cellule">1 × Bissap</td><td class="tr-cellule-droite">1 000 FCFA</td></tr></table><div class="tr-fort"><strong>Total à payer : 9 000 FCFA</strong></div><div class="tr-bouton-zone"><a class="tr-bouton" href="tel:770000000">Appeler le client</a></div>')
    when 'securite' then jsonb_build_object('sujet', 'Réinitialisation de votre mot de passe', 'apercu', 'Lien de réinitialisation',
      'contenu', '<h1 class="tr-titre">Réinitialisation demandée</h1><p>Une demande de réinitialisation a été faite pour votre compte TerangaResto.</p><div class="tr-bouton-zone"><a class="tr-bouton" href="https://www.terangaresto.com/">Choisir un nouveau mot de passe</a></div><p class="tr-petit">Si vous n’êtes pas à l’origine de cette demande, ignorez cet e-mail : votre compte reste protégé.</p>')
    else jsonb_build_object('sujet', 'Votre abonnement TerangaResto expire dans 3 jours', 'apercu', 'Plus que 3 jours',
      'contenu', '<h1 class="tr-titre">Plus que 3 jours</h1><p>Bonjour,</p><p>Votre espace <strong>Chez Fatou</strong> utilise actuellement <strong>Premium</strong>.</p><p>⏳ Il vous reste <strong>3 jours</strong> avant la fin de votre période actuelle (fin le <strong>26/12/2026</strong>).</p><p>Pour continuer à utiliser TerangaResto sans interruption, pensez à renouveler votre abonnement avant son expiration.</p><div class="tr-encadre"><strong>Starter : 4 000 FCFA / mois</strong><br><strong>Premium : 8 000 FCFA / mois</strong></div><div class="tr-bouton-zone"><a class="tr-bouton" href="https://www.terangaresto.com/?page=abonnement">Renouveler mon abonnement</a></div><p>Merci pour votre confiance.</p>')
  end
$$;

-- ---------------------------------------------------------------------
-- 5. Modèles graphiques (paramétrés : couleurs, police, logo, en-tête, pied, contact)
-- ---------------------------------------------------------------------
insert into public.tr_notif_modeles (cle, nom, description, style, ordre, html) values
('signature', 'Signature', 'Carte blanche sur fond doux, liseré de couleur principale et logo centré. Sobre et chaleureux.', 'Classique élégant', 1, $html$<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"><title>{{SUJET}}</title><style>@media (max-width:620px){.tr-w{width:100%!important}.tr-px{padding-left:20px!important;padding-right:20px!important}}</style></head>
<body style="margin:0;padding:0;background:{{FOND}};"><div style="display:none;max-height:0;overflow:hidden;opacity:0;">{{APERCU}}</div>
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background:{{FOND}};"><tr><td align="center" style="padding:28px 12px;">
<table role="presentation" class="tr-w" width="600" cellspacing="0" cellpadding="0" border="0" style="width:600px;max-width:600px;background:#ffffff;border-radius:16px;overflow:hidden;border:1px solid #e9e2d6;">
<tr><td style="height:6px;line-height:6px;font-size:0;background:{{C1}};">&nbsp;</td></tr>
<tr><td align="center" class="tr-px" style="padding:26px 36px 8px 36px;">{{LOGO_CLAIR}}<div style="margin-top:8px;font-family:{{POLICE}};font-size:12px;letter-spacing:.06em;color:#8a8073;">{{ENTETE}}</div></td></tr>
<tr><td class="tr-px" style="padding:22px 40px 30px 40px;font-family:{{POLICE}};color:{{TEXTE}};">{{CONTENU}}</td></tr>
<tr><td class="tr-px" style="padding:18px 40px 24px 40px;background:#faf7f2;border-top:1px solid #efe8dc;font-family:{{POLICE}};font-size:12px;line-height:1.6;color:#8a8073;text-align:center;">{{PIED}}<br>{{CONTACT}}<br><a href="{{SITE}}" style="color:{{C2}};text-decoration:none;font-weight:700;">www.terangaresto.com</a> · © {{ANNEE}} TerangaResto</td></tr>
</table></td></tr></table></body></html>$html$),
('bandeau', 'Bandeau', 'En-tête pleine largeur dans la couleur principale, logo clair, contenu aéré. Identité forte et moderne.', 'Moderne affirmé', 2, $html$<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"><title>{{SUJET}}</title><style>@media (max-width:620px){.tr-w{width:100%!important}.tr-px{padding-left:20px!important;padding-right:20px!important}}</style></head>
<body style="margin:0;padding:0;background:{{FOND}};"><div style="display:none;max-height:0;overflow:hidden;opacity:0;">{{APERCU}}</div>
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background:{{FOND}};"><tr><td align="center" style="padding:28px 12px;">
<table role="presentation" class="tr-w" width="600" cellspacing="0" cellpadding="0" border="0" style="width:600px;max-width:600px;background:#ffffff;border-radius:18px;overflow:hidden;">
<tr><td class="tr-px" style="padding:26px 36px;background:{{C1}};">{{LOGO_SOMBRE}}<div style="margin-top:10px;font-family:{{POLICE}};font-size:13px;color:#ffffff;opacity:.9;">{{ENTETE}}</div></td></tr>
<tr><td class="tr-px" style="padding:32px 40px 30px 40px;font-family:{{POLICE}};color:{{TEXTE}};">{{CONTENU}}</td></tr>
<tr><td class="tr-px" style="padding:20px 40px;background:{{C2}};font-family:{{POLICE}};font-size:12px;line-height:1.6;color:#ffffff;">{{PIED}}<br><span style="opacity:.85;">{{CONTACT}}</span><br><a href="{{SITE}}" style="color:#ffffff;font-weight:700;text-decoration:underline;">www.terangaresto.com</a></td></tr>
</table></td></tr></table></body></html>$html$),
('epure', 'Épuré', 'Mise en page minimaliste : logo à gauche, filet fin, beaucoup de blanc. Idéal pour les codes et messages courts.', 'Minimaliste', 3, $html$<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"><title>{{SUJET}}</title><style>@media (max-width:620px){.tr-w{width:100%!important}.tr-px{padding-left:20px!important;padding-right:20px!important}}</style></head>
<body style="margin:0;padding:0;background:#ffffff;"><div style="display:none;max-height:0;overflow:hidden;opacity:0;">{{APERCU}}</div>
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background:#ffffff;"><tr><td align="center" style="padding:24px 12px;">
<table role="presentation" class="tr-w" width="580" cellspacing="0" cellpadding="0" border="0" style="width:580px;max-width:580px;">
<tr><td class="tr-px" style="padding:8px 24px 18px 24px;border-bottom:2px solid {{C1}};">{{LOGO_CLAIR}}</td></tr>
<tr><td class="tr-px" style="padding:30px 24px 26px 24px;font-family:{{POLICE}};color:{{TEXTE}};">{{CONTENU}}</td></tr>
<tr><td class="tr-px" style="padding:16px 24px;border-top:1px solid #eeeeee;font-family:{{POLICE}};font-size:12px;line-height:1.6;color:#9a9a9a;">{{ENTETE}} — {{PIED}}<br>{{CONTACT}} · <a href="{{SITE}}" style="color:{{C1}};text-decoration:none;">terangaresto.com</a></td></tr>
</table></td></tr></table></body></html>$html$),
('officiel', 'Officiel', 'Cadre structuré type correspondance officielle : en-tête logo + mention, pied gris avec coordonnées complètes.', 'Institutionnel', 4, $html$<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"><title>{{SUJET}}</title><style>@media (max-width:620px){.tr-w{width:100%!important}.tr-px{padding-left:20px!important;padding-right:20px!important}.tr-hide{display:none!important}}</style></head>
<body style="margin:0;padding:0;background:#eef1f5;"><div style="display:none;max-height:0;overflow:hidden;opacity:0;">{{APERCU}}</div>
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background:#eef1f5;"><tr><td align="center" style="padding:28px 12px;">
<table role="presentation" class="tr-w" width="600" cellspacing="0" cellpadding="0" border="0" style="width:600px;max-width:600px;background:#ffffff;border:1px solid #d9dee6;">
<tr><td class="tr-px" style="padding:22px 32px;border-bottom:3px solid {{C2}};"><table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0"><tr><td>{{LOGO_CLAIR}}</td><td class="tr-hide" align="right" style="font-family:{{POLICE}};font-size:11px;letter-spacing:.08em;text-transform:uppercase;color:#6b7686;">{{ENTETE}}</td></tr></table></td></tr>
<tr><td class="tr-px" style="padding:30px 36px 28px 36px;font-family:{{POLICE}};color:{{TEXTE}};">{{CONTENU}}</td></tr>
<tr><td class="tr-px" style="padding:18px 36px;background:#f6f7f9;border-top:1px solid #e3e7ed;font-family:{{POLICE}};font-size:11.5px;line-height:1.7;color:#6b7686;">{{PIED}}<br>{{CONTACT}}<br>TerangaResto · <a href="{{SITE}}" style="color:{{C2}};">www.terangaresto.com</a> · © {{ANNEE}}</td></tr>
</table></td></tr></table></body></html>$html$),
('teranga', 'Teranga', 'Tons sable et terre cuite, coins généreux, ambiance accueillante inspirée de l’hospitalité sénégalaise.', 'Chaleureux', 5, $html$<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"><title>{{SUJET}}</title><style>@media (max-width:620px){.tr-w{width:100%!important}.tr-px{padding-left:20px!important;padding-right:20px!important}}</style></head>
<body style="margin:0;padding:0;background:#f3e7d3;"><div style="display:none;max-height:0;overflow:hidden;opacity:0;">{{APERCU}}</div>
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background:#f3e7d3;"><tr><td align="center" style="padding:30px 12px;">
<table role="presentation" class="tr-w" width="600" cellspacing="0" cellpadding="0" border="0" style="width:600px;max-width:600px;background:#fffaf2;border-radius:24px;overflow:hidden;border:1px solid #e6d2b0;">
<tr><td align="center" class="tr-px" style="padding:28px 36px 18px 36px;background:#fffaf2;">{{LOGO_CLAIR}}</td></tr>
<tr><td align="center" style="padding:0 36px;"><div style="height:3px;width:80px;background:{{C1}};border-radius:3px;line-height:3px;font-size:0;">&nbsp;</div><div style="margin:10px 0 0 0;font-family:{{POLICE}};font-size:12.5px;font-style:italic;color:#9a6b2f;">{{ENTETE}}</div></td></tr>
<tr><td class="tr-px" style="padding:26px 42px 30px 42px;font-family:{{POLICE}};color:{{TEXTE}};">{{CONTENU}}</td></tr>
<tr><td class="tr-px" style="padding:20px 42px 26px 42px;background:{{C2}};font-family:{{POLICE}};font-size:12px;line-height:1.6;color:#f7ecd9;text-align:center;">{{PIED}}<br>{{CONTACT}}<br><a href="{{SITE}}" style="color:#ffffff;font-weight:700;text-decoration:none;">www.terangaresto.com</a></td></tr>
</table></td></tr></table></body></html>$html$),
('nuit', 'Nuit', 'En-tête et pied sombres, corps clair très lisible. Élégant et premium, contraste maîtrisé.', 'Premium sombre', 6, $html$<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"><title>{{SUJET}}</title><style>@media (max-width:620px){.tr-w{width:100%!important}.tr-px{padding-left:20px!important;padding-right:20px!important}}</style></head>
<body style="margin:0;padding:0;background:#e9ebef;"><div style="display:none;max-height:0;overflow:hidden;opacity:0;">{{APERCU}}</div>
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background:#e9ebef;"><tr><td align="center" style="padding:28px 12px;">
<table role="presentation" class="tr-w" width="600" cellspacing="0" cellpadding="0" border="0" style="width:600px;max-width:600px;background:#ffffff;border-radius:16px;overflow:hidden;">
<tr><td class="tr-px" style="padding:24px 36px;background:#121826;border-bottom:4px solid {{C1}};">{{LOGO_SOMBRE}}<div style="margin-top:8px;font-family:{{POLICE}};font-size:12px;letter-spacing:.05em;color:#aab3c5;">{{ENTETE}}</div></td></tr>
<tr><td class="tr-px" style="padding:32px 40px 30px 40px;font-family:{{POLICE}};color:{{TEXTE}};">{{CONTENU}}</td></tr>
<tr><td class="tr-px" style="padding:20px 40px;background:#121826;font-family:{{POLICE}};font-size:12px;line-height:1.6;color:#aab3c5;">{{PIED}}<br>{{CONTACT}}<br><a href="{{SITE}}" style="color:{{C1}};font-weight:700;text-decoration:none;">www.terangaresto.com</a> · © {{ANNEE}}</td></tr>
</table></td></tr></table></body></html>$html$)
on conflict (cle) do update set nom = excluded.nom, description = excluded.description, style = excluded.style, ordre = excluded.ordre, html = excluded.html;

insert into public.tr_notif_config (cle, modele_actif, personnalisation) values ('principal', 'signature', '{}'::jsonb)
  on conflict (cle) do nothing;

-- ---------------------------------------------------------------------
-- 6. Administration (lecture et réglages, administrateurs vérifiés uniquement)
-- ---------------------------------------------------------------------
create or replace function public.tr__notif_bornes(p_periode text, p_du date, p_au date) returns tstzrange
language plpgsql stable set search_path to 'pg_catalog' as $$
declare j date := (now() at time zone 'Africa/Dakar')::date; a date; b date;   -- b exclu
begin
  case coalesce(p_periode, 'mois')
    when 'aujourdhui' then a := j; b := j + 1;
    when 'hier' then a := j - 1; b := j;
    when 'semaine' then a := date_trunc('week', j)::date; b := a + 7;
    when 'semaine_derniere' then a := date_trunc('week', j)::date - 7; b := a + 7;
    when 'mois' then a := date_trunc('month', j)::date; b := (date_trunc('month', j) + interval '1 month')::date;
    when 'mois_dernier' then a := (date_trunc('month', j) - interval '1 month')::date; b := date_trunc('month', j)::date;
    when 'annee' then a := date_trunc('year', j)::date; b := (date_trunc('year', j) + interval '1 year')::date;
    when 'tout' then a := '2000-01-01'; b := j + 1;
    else a := coalesce(p_du, j); b := coalesce(p_au, j) + 1;
  end case;
  if b <= a then b := a + 1; end if;
  return tstzrange((a::timestamp at time zone 'Africa/Dakar'), (b::timestamp at time zone 'Africa/Dakar'), '[)');
end $$;

create or replace function public.tr_notif_tableau(p_periode text default 'mois', p_du date default null, p_au date default null) returns jsonb
language plpgsql stable security definer set search_path to 'public' as $$
declare r tstzrange := public.tr__notif_bornes(p_periode, p_du, p_au); res jsonb; c public.tr_notif_config;
begin
  perform public.tr_exiger_admin_plateforme();
  select * into c from public.tr_notif_config where cle = 'principal';
  select jsonb_build_object(
    'periode', jsonb_build_object('cle', p_periode, 'debut', lower(r), 'fin', upper(r),
       'du', (lower(r) at time zone 'Africa/Dakar')::date, 'au', ((upper(r) at time zone 'Africa/Dakar')::date - 1)),
    'global', (select jsonb_build_object('total', count(*),
        'aujourdhui', count(*) filter (where cree_le <@ public.tr__notif_bornes('aujourdhui', null, null)),
        'semaine', count(*) filter (where cree_le <@ public.tr__notif_bornes('semaine', null, null)),
        'mois', count(*) filter (where cree_le <@ public.tr__notif_bornes('mois', null, null)),
        'premier', min(cree_le), 'dernier', max(cree_le)) from public.tr_notif_messages),
    'indicateurs', (select jsonb_build_object(
        'envoyes', count(*),
        'livres', count(*) filter (where statut in ('livre','ouvert','clique')),
        'en_attente', count(*) filter (where statut in ('accepte','en_attente')),
        'envoyes_non_confirmes', count(*) filter (where statut = 'envoye'),
        'echoues', count(*) filter (where statut = 'echec'),
        'rebonds', count(*) filter (where statut = 'rebond'),
        'rejetes', count(*) filter (where statut in ('rejete','plainte','annule')),
        'ouverts', count(*) filter (where ouvert_le is not null),
        'cliques', count(*) filter (where clique_le is not null),
        'otp', count(*) filter (where type = 'otp'),
        'verifications', count(*) filter (where type = 'verification'),
        'securite', count(*) filter (where type = 'securite'),
        'rappels_abonnement', count(*) filter (where type = 'rappel_abonnement'),
        'rappels_expiration', count(*) filter (where type = 'rappel_expiration'),
        'notifications', count(*) filter (where type = 'notification'),
        'autres_automatises', count(*) filter (where type in ('notification','alerte','securite','verification','autre')),
        'tests', count(*) filter (where type = 'test'),
        'taux_livraison', case when count(*) filter (where statut not in ('accepte','en_attente','envoye')) > 0 then round(100.0 * count(*) filter (where statut in ('livre','ouvert','clique')) / count(*) filter (where statut not in ('accepte','en_attente','envoye')), 1) end,
        'taux_echec', case when count(*) > 0 then round(100.0 * count(*) filter (where statut in ('echec','rejete','annule')) / count(*), 1) end,
        'taux_rebond', case when count(*) > 0 then round(100.0 * count(*) filter (where statut in ('rebond','plainte')) / count(*), 1) end,
        'dernier_envoi', max(cree_le))
      from public.tr_notif_messages where cree_le <@ r),
    'derniere_erreur', (select jsonb_build_object('id', id, 'le', coalesce(echec_le, cree_le), 'sujet', sujet, 'statut', statut, 'erreur', erreur, 'destinataire', destinataires[1])
        from public.tr_notif_messages where statut in ('echec','rebond','rejete','plainte') order by coalesce(echec_le, cree_le) desc limit 1),
    'par_type', coalesce((select jsonb_object_agg(type, n) from (select type, count(*) n from public.tr_notif_messages where cree_le <@ r group by type) x), '{}'::jsonb),
    'par_statut', coalesce((select jsonb_object_agg(statut, n) from (select statut, count(*) n from public.tr_notif_messages where cree_le <@ r group by statut) x), '{}'::jsonb),
    'serie', coalesce((select jsonb_agg(jsonb_build_object('jour', d::date, 'envoyes', coalesce(x.n, 0), 'livres', coalesce(x.l, 0), 'problemes', coalesce(x.p, 0)) order by d)
        from generate_series((lower(r) at time zone 'Africa/Dakar')::date, ((upper(r) at time zone 'Africa/Dakar')::date - 1), interval '1 day') d
        left join (select (cree_le at time zone 'Africa/Dakar')::date jour, count(*) n, count(*) filter (where statut in ('livre','ouvert','clique')) l,
                          count(*) filter (where statut in ('echec','rebond','rejete','plainte')) p
                     from public.tr_notif_messages where cree_le <@ r group by 1) x on x.jour = d::date
        where (upper(r) - lower(r)) <= interval '400 days'), '[]'::jsonb),
    'derniers', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'le', cree_le, 'destinataire', destinataires[1], 'sujet', sujet, 'type', type, 'statut', statut) order by cree_le desc)
        from (select * from public.tr_notif_messages order by cree_le desc limit 8) x), '[]'::jsonb),
    'synchro', jsonb_build_object('derniere', c.derniere_synchro, 'bilan', c.derniere_synchro_bilan, 'erreur', c.derniere_erreur_synchro,
        'webhook', c.webhook_id is not null, 'dernier_webhook', c.dernier_webhook_le),
    'calcule_le', now())
  into res;
  return res;
end $$;

create or replace function public.tr_notif_liste(p_page int default 1, p_taille int default 25, p_recherche text default null, p_type text default null,
  p_statut text default null, p_origine text default null, p_periode text default 'tout', p_du date default null, p_au date default null,
  p_groupe text default null) returns jsonb
language plpgsql stable security definer set search_path to 'public' as $$
declare r tstzrange := public.tr__notif_bornes(p_periode, p_du, p_au); q text := nullif(lower(btrim(coalesce(p_recherche, ''))), '');
        taille int := least(greatest(coalesce(p_taille, 25), 5), 100); page int := greatest(coalesce(p_page, 1), 1); res jsonb;
begin
  perform public.tr_exiger_admin_plateforme();
  with f as (
    select * from public.tr_notif_messages m where cree_le <@ r
      and (q is null or lower(array_to_string(destinataires, ' ')) like '%' || q || '%' or lower(coalesce(sujet, '')) like '%' || q || '%' or id = q)
      and (p_type is null or type = p_type) and (p_statut is null or statut = p_statut) and (p_origine is null or origine = p_origine)
      and (p_groupe is null or case p_groupe
            when 'livres' then statut in ('livre','ouvert','clique') when 'en_attente' then statut in ('accepte','en_attente')
            when 'echoues' then statut = 'echec' when 'rebonds' then statut = 'rebond' when 'rejetes' then statut in ('rejete','plainte','annule')
            when 'problemes' then statut in ('echec','rebond','rejete','plainte') when 'ouverts' then ouvert_le is not null
            when 'autres_automatises' then type in ('notification','alerte','securite','verification','autre') else true end))
  select jsonb_build_object('total', (select count(*) from f), 'page', page, 'taille', taille,
    'lignes', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'le', cree_le, 'destinataires', destinataires, 'sujet', sujet, 'type', type,
        'origine', origine, 'statut', statut, 'expediteur', expediteur, 'erreur', erreur) order by cree_le desc)
        from (select * from f order by cree_le desc limit taille offset (page - 1) * taille) x), '[]'::jsonb))
  into res;
  return res;
end $$;

create or replace function public.tr_notif_message(p_id text) returns jsonb
language plpgsql stable security definer set search_path to 'public' as $$
declare m public.tr_notif_messages;
begin
  perform public.tr_exiger_admin_plateforme();
  select * into m from public.tr_notif_messages where id = p_id;
  if not found then raise exception 'Message introuvable.' using errcode = 'P0002'; end if;
  return to_jsonb(m) || jsonb_build_object('evenements', coalesce((select jsonb_agg(jsonb_build_object('type', type, 'le', survenu_le, 'source', source,
      'details', donnees - 'email_id' - 'from' - 'to' - 'created_at' - 'tags') order by survenu_le, id) from public.tr_notif_evenements where message_id = p_id), '[]'::jsonb));
end $$;

create or replace function public.tr_notif_automatismes(p_periode text default 'mois', p_du date default null, p_au date default null) returns jsonb
language plpgsql stable security definer set search_path to 'public' as $$
declare r tstzrange := public.tr__notif_bornes(p_periode, p_du, p_au);
begin
  perform public.tr_exiger_admin_plateforme();
  return jsonb_build_object('periode', jsonb_build_object('debut', lower(r), 'fin', upper(r)),
    'origines', coalesce((select jsonb_agg(jsonb_build_object('origine', origine, 'types', types, 'periode', n_p, 'total', n_t, 'dernier', dernier,
        'livres', livres, 'problemes', problemes) order by n_t desc)
      from (select origine, array_agg(distinct type) types, count(*) filter (where cree_le <@ r) n_p, count(*) n_t, max(cree_le) dernier,
                   count(*) filter (where cree_le <@ r and statut in ('livre','ouvert','clique')) livres,
                   count(*) filter (where cree_le <@ r and statut in ('echec','rebond','rejete','plainte')) problemes
              from public.tr_notif_messages group by origine) x), '[]'::jsonb),
    'planifications', coalesce((select jsonb_agg(jsonb_build_object('nom', jobname, 'frequence', schedule, 'actif', active) order by jobname)
      from cron.job where jobname in ('cron-rappels-abonnement-terangaresto','tr-notifications-synchro','tr-admin-gmail-surveillance','terangaresto-expire-subscriptions')), '[]'::jsonb),
    'rappels_consignes', (select jsonb_build_object('periode', count(*) filter (where sent_at <@ r), 'total', count(*), 'dernier', max(sent_at),
        'par_type', coalesce((select jsonb_object_agg(reminder_type, n) from (select reminder_type, count(*) n from public.subscription_reminders where sent_at <@ r group by 1) y), '{}'::jsonb))
      from public.subscription_reminders),
    'commandes_consignees', (select jsonb_build_object('periode', count(*) filter (where cree_le <@ r and statut = 'envoye'), 'total', count(*) filter (where statut = 'envoye'),
        'echecs', count(*) filter (where cree_le <@ r and statut = 'echec'), 'dernier', max(cree_le)) from public.tr_envois_email_commande));
end $$;

create or replace function public.tr_notif_bibliotheque() returns jsonb
language plpgsql stable security definer set search_path to 'public' as $$
declare c public.tr_notif_config;
begin
  perform public.tr_exiger_admin_plateforme();
  select * into c from public.tr_notif_config where cle = 'principal';
  return jsonb_build_object('actif', c.modele_actif, 'personnalisation', public.tr__notif_perso(c.personnalisation),
    'modifie_le', c.modifie_le, 'modifie_par', c.modifie_par, 'auth_appliques_le', c.auth_appliques_le,
    'auth_a_jour', c.auth_empreinte is not null and c.auth_empreinte = md5(c.modele_actif || public.tr__notif_perso(c.personnalisation)::text),
    'modeles', coalesce((select jsonb_agg(jsonb_build_object('cle', cle, 'nom', nom, 'description', description, 'style', style) order by ordre) from public.tr_notif_modeles), '[]'::jsonb),
    'historique', coalesce((select jsonb_agg(jsonb_build_object('le', le, 'admin', admin_email, 'action', action, 'apres', apres) order by le desc)
       from (select * from public.tr_notif_historique_modele order by le desc limit 15) h), '[]'::jsonb));
end $$;

create or replace function public.tr_notif_apercu(p_modele text, p_type text default 'rappel_abonnement', p_perso jsonb default null) returns text
language plpgsql stable security definer set search_path to 'public' as $$
declare e jsonb := public.tr_notif_exemple(p_type);
begin
  perform public.tr_exiger_admin_plateforme();
  return public.tr_notif_habiller(p_type, e->>'sujet', e->>'contenu', e->>'apercu', p_modele, p_perso);
end $$;

create or replace function public.tr_notif_appliquer(p_modele text, p_perso jsonb) returns jsonb
language plpgsql security definer set search_path to 'public' as $$
declare c public.tr_notif_config; v_admin text; p jsonb;
begin
  perform public.tr_exiger_admin_plateforme();
  if not exists (select 1 from public.tr_notif_modeles where cle = p_modele) then raise exception 'Modèle inconnu.' using errcode = '22023'; end if;
  select * into c from public.tr_notif_config where cle = 'principal' for update;
  select lower(email) into v_admin from auth.users where id = auth.uid();
  p := public.tr__notif_perso(coalesce(p_perso, c.personnalisation));
  update public.tr_notif_config set modele_actif = p_modele, personnalisation = p, modifie_le = now(), modifie_par = v_admin where cle = 'principal';
  insert into public.tr_notif_historique_modele (admin_email, action, avant, apres)
  values (v_admin, case when c.modele_actif is distinct from p_modele then 'changement_modele' else 'personnalisation' end,
          jsonb_build_object('modele', c.modele_actif, 'personnalisation', c.personnalisation), jsonb_build_object('modele', p_modele, 'personnalisation', p));
  return public.tr_notif_bibliotheque();
end $$;

-- Modèles des e-mails d'authentification Supabase (OTP, confirmation, sécurité), générés depuis le
-- modèle actif ; variables Supabase ({{ .Token }}, {{ .ConfirmationURL }}, {{ .Email }}) conservées telles quelles.
create or replace function public.tr_notif_modeles_auth() returns jsonb
language plpgsql stable security definer set search_path to 'public' as $$
declare c public.tr_notif_config;
begin
  perform public.tr_exiger_admin_plateforme();
  select * into c from public.tr_notif_config where cle = 'principal';
  return jsonb_build_object('empreinte', md5(c.modele_actif || public.tr__notif_perso(c.personnalisation)::text), 'modeles', jsonb_build_array(
    jsonb_build_object('cle', 'magic_link', 'libelle', 'Magic Link / code OTP', 'html', public.tr_notif_habiller('otp', 'Votre code de connexion', '<h1 class="tr-titre">Votre code de vérification</h1><p>Utilisez le code ci-dessous dans TerangaResto pour continuer.</p><p>Adresse : <strong>{{ .Email }}</strong></p><div class="tr-code">{{ .Token }}</div><p class="tr-petit">Ce code est personnel et expire rapidement. Si vous n’êtes pas à l’origine de cette demande, ignorez cet e-mail.</p>', 'Votre code de vérification')),
    jsonb_build_object('cle', 'confirmation', 'libelle', 'Confirmation d’inscription', 'html', public.tr_notif_habiller('verification', 'Confirmez votre adresse', '<h1 class="tr-titre">Confirmez votre adresse</h1><p>Bienvenue sur TerangaResto. Confirmez votre adresse <strong>{{ .Email }}</strong> pour activer votre compte.</p><div class="tr-code">{{ .Token }}</div><div class="tr-bouton-zone"><a class="tr-bouton" href="{{ .ConfirmationURL }}">Confirmer mon adresse</a></div><p class="tr-petit">Si vous n’avez pas créé de compte, ignorez cet e-mail.</p>', 'Confirmez votre adresse')),
    jsonb_build_object('cle', 'recovery', 'libelle', 'Réinitialisation', 'html', public.tr_notif_habiller('securite', 'Réinitialisation', '<h1 class="tr-titre">Réinitialisation demandée</h1><p>Une demande de réinitialisation a été faite pour <strong>{{ .Email }}</strong>.</p><div class="tr-code">{{ .Token }}</div><div class="tr-bouton-zone"><a class="tr-bouton" href="{{ .ConfirmationURL }}">Continuer</a></div><p class="tr-petit">Si vous n’êtes pas à l’origine de cette demande, ignorez cet e-mail.</p>', 'Réinitialisation demandée')),
    jsonb_build_object('cle', 'email_change', 'libelle', 'Changement d’adresse', 'html', public.tr_notif_habiller('securite', 'Changement d’adresse', '<h1 class="tr-titre">Confirmez votre nouvelle adresse</h1><p>Vous avez demandé à remplacer <strong>{{ .Email }}</strong> par <strong>{{ .NewEmail }}</strong>.</p><div class="tr-code">{{ .Token }}</div><div class="tr-bouton-zone"><a class="tr-bouton" href="{{ .ConfirmationURL }}">Confirmer le changement</a></div>', 'Changement d’adresse')),
    jsonb_build_object('cle', 'reauthentication', 'libelle', 'Réauthentification', 'html', public.tr_notif_habiller('securite', 'Confirmation de sécurité', '<h1 class="tr-titre">Confirmation de sécurité</h1><p>Saisissez ce code pour confirmer l’opération en cours.</p><div class="tr-code">{{ .Token }}</div>', 'Code de confirmation'))));
end $$;

create or replace function public.tr_notif_marquer_auth(p_empreinte text) returns void
language plpgsql security definer set search_path to 'public' as $$
begin
  perform public.tr_exiger_admin_plateforme();
  update public.tr_notif_config set auth_appliques_le = now(), auth_empreinte = p_empreinte where cle = 'principal';
  insert into public.tr_notif_historique_modele (admin_email, action, apres)
  values ((select lower(email) from auth.users where id = auth.uid()), 'modeles_auth_appliques', jsonb_build_object('empreinte', p_empreinte));
end $$;

-- ---------------------------------------------------------------------
-- 7. Droits
-- ---------------------------------------------------------------------
do $$ declare f text; begin
  foreach f in array array[
    'public.tr__notif_classer(text,text,jsonb)', 'public.tr__notif_statut(text)', 'public.tr__notif_rang(text)', 'public.tr__notif_masquer(text,text)',
    'public.tr__notif_appliquer_statut(text,text,timestamptz,text,jsonb)', 'public.tr_notif_webhook(text,jsonb)', 'public.tr_notif_import_liste(jsonb)',
    'public.tr_notif_import_detail(text,jsonb)', 'public.tr_notif_enregistrer_envoi(text,text,text,text,text,text,text)', 'public.tr_notif_bilan_synchro(jsonb,text)',
    'public.tr_notif_secret(text)', 'public.tr_notif_secret_enregistrer(text,text,text)', 'public.tr__notif_perso(jsonb)', 'public.tr__notif_esc(text)',
    'public.tr_notif_habiller(text,text,text,text,text,jsonb)', 'public.tr_notif_exemple(text)', 'public.tr__notif_bornes(text,date,date)'] loop
    execute 'revoke all on function ' || f || ' from public, anon, authenticated';
    execute 'grant execute on function ' || f || ' to service_role';
  end loop;
  foreach f in array array[
    'public.tr_notif_tableau(text,date,date)', 'public.tr_notif_liste(int,int,text,text,text,text,text,date,date,text)', 'public.tr_notif_message(text)',
    'public.tr_notif_automatismes(text,date,date)', 'public.tr_notif_bibliotheque()', 'public.tr_notif_apercu(text,text,jsonb)', 'public.tr_notif_appliquer(text,jsonb)',
    'public.tr_notif_modeles_auth()', 'public.tr_notif_marquer_auth(text)'] loop
    execute 'revoke all on function ' || f || ' from public, anon';
    execute 'grant execute on function ' || f || ' to authenticated';
  end loop;
end $$;
