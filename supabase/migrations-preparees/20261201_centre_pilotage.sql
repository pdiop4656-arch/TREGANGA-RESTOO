-- TerangaResto — CENTRE DE PILOTAGE : synthèse en lecture seule, chaque indicateur lu dans une source réelle.
-- Migration ADDITIVE (une fonction). Retour arrière : 20261201_centre_pilotage_retour.sql
create or replace function public.tr_admin_pilotage()
returns jsonb language plpgsql stable security definer set search_path = public, cron as $$
declare
  diag jsonb; services jsonb; taches jsonb; quotas jsonb;
  abo jsonb; pay jsonb; dom jsonb; notif jsonb; sec jsonb; inhab jsonb; perf jsonb; sauv jsonb; verrous jsonb; canaux jsonb;
  incidents jsonb; sante jsonb; mail jsonb; camp jsonb; fichiers jsonb;
  interventions jsonb := '[]'::jsonb;
  n bigint; m bigint; t timestamptz;
begin
  perform public.tr_exiger_admin_plateforme();
  diag := public.tr_admin_diagnostics();
  services := diag->'services'; taches := diag->'taches'; quotas := diag->'quotas';

  -- Abonnements (colonnes réelles des restaurants)
  select jsonb_build_object(
      'total', count(*),
      'actifs', count(*) filter (where subscription_status = 'active' and coalesce(current_period_end, now() + interval '1 day') > now()),
      'essais', count(*) filter (where subscription_status = 'trialing' and coalesce(trial_ends_at, now() + interval '1 day') > now()),
      'expires', count(*) filter (where (subscription_status = 'trialing' and trial_ends_at <= now()) or (subscription_status = 'active' and current_period_end <= now()) or subscription_status in ('expired', 'canceled', 'past_due')),
      'expirent_7j', count(*) filter (where (subscription_status = 'active' and current_period_end between now() and now() + interval '7 days')
                                         or (subscription_status = 'trialing' and trial_ends_at between now() and now() + interval '7 days')),
      'crees_24h', count(*) filter (where created_at > now() - interval '24 hours'),
      'crees_7j', count(*) filter (where created_at > now() - interval '7 days'),
      'publies', count(*) filter (where is_published))
    into abo from public.restaurants;

  select jsonb_build_object(
      'confirmes_30j', count(*) filter (where status = 'confirmed' and confirmed_at > now() - interval '30 days'),
      'montant_30j', coalesce(sum(amount) filter (where status = 'confirmed' and confirmed_at > now() - interval '30 days'), 0),
      'dernier_confirme', max(confirmed_at) filter (where status = 'confirmed'),
      'en_attente_plus_1h', count(*) filter (where status in ('pending', 'pending_payment') and created_at < now() - interval '1 hour' and created_at > now() - interval '30 days'),
      'echecs_7j', count(*) filter (where status = 'failed' and created_at > now() - interval '7 days'))
    into pay from public.payments;

  select jsonb_build_object(
      'enregistres', count(*) filter (where status = 'registered'),
      'paiement_en_attente_30j', count(*) filter (where status = 'pending_payment' and created_at > now() - interval '30 days'),
      'echecs_30j', count(*) filter (where status = 'failed' and created_at > now() - interval '30 days'),
      'expirent_30j', count(*) filter (where expires_at between now() and now() + interval '30 days'),
      'total', count(*))
    into dom from public.domain_orders;

  select jsonb_build_object(
      'rappels_abonnement_7j', (select count(*) from public.subscription_reminders where sent_at > now() - interval '7 days'),
      'dernier_rappel', (select max(sent_at) from public.subscription_reminders),
      'emails_commande_7j', (select jsonb_build_object('envoyes', count(*) filter (where statut = 'envoye'), 'echecs', count(*) filter (where statut = 'echec'), 'non_envoyes', count(*) filter (where statut = 'ignore'))
                               from public.tr_envois_email_commande where cree_le > now() - interval '7 days'),
      'whatsapp_7j', diag->'notifications')
    into notif;

  select jsonb_build_object(
      'derniere_campagne', (select jsonb_build_object('sujet', subject, 'statut', status, 'le', created_at, 'acceptes', accepted_count, 'echecs', failed_count, 'test', is_test)
                              from public.tr_admin_campaigns order by created_at desc limit 1),
      'en_cours', (select count(*) from public.tr_admin_campaigns where status in ('queued', 'sending', 'running', 'paused') and archived_at is null))
    into camp;

  select jsonb_build_object('aujourdhui', (select to_jsonb(q) - 'quota_date' from public.tr_admin_mail_quota_daily q where quota_date = current_date)) into mail;

  select jsonb_build_object('en_attente', count(*) filter (where statut = 'en_attente'), 'en_echec', count(*) filter (where statut not in ('en_attente', 'supprime', 'fait', 'termine')))
    into fichiers from public.tr_fichiers_a_supprimer;

  -- Incidents et dernières mesures du contrôle de santé (system-health-api)
  select coalesce(jsonb_agg(jsonb_build_object('service', service_name, 'gravite', severity, 'message', message, 'depuis', started_at, 'vu_le', last_seen_at) order by started_at desc), '[]'::jsonb)
    into incidents from public.tr_system_health_incidents where resolved_at is null;
  select max(checked_at) into t from public.tr_system_health_checks;
  select jsonb_build_object('derniere_mesure', t,
      'services', coalesce((select jsonb_agg(jsonb_build_object('service', service_name, 'statut', status, 'latence_ms', latency_ms, 'message', message) order by service_name)
                              from public.tr_system_health_checks c where c.run_id = (select run_id from public.tr_system_health_checks order by checked_at desc limit 1)), '[]'::jsonb))
    into sante;

  -- Sécurité et accès
  select jsonb_build_object(
      'administrateurs', (select count(*) from public.tr_admins_plateforme),
      'assistances_actives', (select count(*) from public.tr_acces_assistance where statut = 'acceptee' and expire_le > now() and revoque_le is null),
      'assistances_en_attente', (select count(*) from public.tr_acces_assistance where statut = 'en_attente' and demande_par is not null and coalesce(demande_expire_le, now() + interval '1 day') > now()),
      'actions_assistance_7j', (select count(*) from public.tr_actions_assistance where le > now() - interval '7 days'),
      'actions_sensibles_7j', (select count(*) from public.tr_journal_plateforme where cree_le > now() - interval '7 days' and categorie in ('suppression', 'canal', 'fonctionnalite', 'assistance', 'configuration')),
      'derniere_action_sensible', (select jsonb_build_object('le', cree_le, 'par', admin_email, 'categorie', categorie, 'element', element) from public.tr_journal_plateforme
                                     where categorie in ('suppression', 'canal', 'fonctionnalite', 'assistance', 'configuration') order by cree_le desc limit 1))
    into sec;

  -- Évènements inhabituels (comparaison à la moyenne des 30 derniers jours)
  select count(*) into n from public.orders where created_at > now() - interval '24 hours';
  select count(*) into m from public.orders where created_at > now() - interval '30 days';
  select jsonb_build_object(
      'commandes_24h', n, 'moyenne_jour_30j', round(m / 30.0, 1),
      'restaurants_supprimes_7j', (select coalesce(sum((nouvelle_valeur->>'supprimes')::int), 0) from public.tr_journal_plateforme where categorie = 'suppression' and element = 'restaurants' and cree_le > now() - interval '7 days'),
      'restaurants_crees_24h', abo->'crees_24h')
    into inhab;

  -- Performance et volumes
  select jsonb_build_object(
      'base_octets', quotas->'base_octets', 'base_limite_octets', quotas->'base_limite_octets',
      'historique_taches_octets', quotas->'historique_taches_octets',
      'plus_grosses_tables', (select jsonb_agg(jsonb_build_object('table', relname, 'octets', o) order by o desc) from
          (select c.relname, pg_total_relation_size(c.oid) o from pg_class c join pg_namespace s on s.oid = c.relnamespace
            where s.nspname in ('public', 'cron', 'storage', 'auth') and c.relkind = 'r' order by 2 desc limit 5) x))
    into perf;

  -- Sauvegardes : uniquement ce qui existe réellement
  select jsonb_build_object(
      'derniere_declaree', (select jsonb_build_object('le', faite_le, 'emplacement', emplacement, 'restauration_testee_le', restauration_testee_le) from public.tr_sauvegardes order by faite_le desc limit 1),
      'points_de_restauration', (select coalesce(jsonb_agg(nspname order by nspname), '[]'::jsonb) from pg_namespace where nspname like 'tr\_restauration\_%'),
      'automatique_supabase', false)
    into sauv;

  select coalesce(jsonb_agg(jsonb_build_object('cle', f.cle, 'libelle', f.libelle, 'etat', case when not (e->>'autorisee')::boolean then 'desactivee' else 'verrouillee' end) order by f.ordre), '[]'::jsonb)
    into verrous from public.tr_fonctionnalites_plateforme f cross join lateral (select public.tr_fonction_effective(f.cle) e) x
   where not (e->>'autorisee')::boolean or (e->>'verrouillee')::boolean;

  select coalesce(jsonb_agg(jsonb_build_object('canal', c.canal, 'libelle', c.libelle, 'utilisable', (public.tr_canal_effectif(c.canal)->>'utilisable')::boolean,
         'utilisent', (select count(*) from public.restaurants r where r.order_notification_channel = c.canal)) order by c.ordre), '[]'::jsonb)
    into canaux from public.tr_canaux_plateforme c;

  -- Interventions requises : déduites des mesures ci-dessus, jamais saisies à la main
  if exists (select 1 from jsonb_array_elements(services) s where s->>'service' like 'Gmail%' and s->>'etat' <> 'fonctionnel') then
    interventions := interventions || jsonb_build_object('niveau', 'important', 'titre', 'Reconnecter Gmail', 'detail', 'Les e-mails collectifs ne peuvent pas partir : l''autorisation Google n''est plus valide.', 'rubrique', 'collectifs');
  end if;
  if exists (select 1 from jsonb_array_elements(taches) x where (x->>'echecs_24h')::int > 0) then
    interventions := interventions || jsonb_build_object('niveau', 'important', 'titre', 'Tâches automatiques en échec', 'detail',
      (select string_agg(x->>'tache' || ' (' || (x->>'echecs_24h') || ' échecs)', ', ') from jsonb_array_elements(taches) x where (x->>'echecs_24h')::int > 0), 'rubrique', 'diagnostics');
  end if;
  if jsonb_array_length(incidents) > 0 then
    interventions := interventions || jsonb_build_object('niveau', 'important', 'titre', jsonb_array_length(incidents) || ' incident(s) ouvert(s)', 'detail', 'Voir le détail dans État des services.', 'rubrique', 'diagnostics');
  end if;
  if coalesce((notif->'emails_commande_7j'->>'echecs')::int, 0) > 0 then
    interventions := interventions || jsonb_build_object('niveau', 'important', 'titre', 'E-mails de commande en échec', 'detail', (notif->'emails_commande_7j'->>'echecs') || ' échec(s) sur 7 jours.', 'rubrique', 'canaux');
  end if;
  if not exists (select 1 from jsonb_array_elements(canaux) c where (c->>'utilisable')::boolean and (c->>'utilisent')::int > 0) then
    interventions := interventions || jsonb_build_object('niveau', 'attention', 'titre', 'Aucun restaurant ne reçoit ses commandes par notification',
      'detail', 'Aucun restaurant n''a activé un canal utilisable (l''e-mail est désactivé par défaut). Les commandes restent visibles dans le gestionnaire.', 'rubrique', 'canaux');
  end if;
  if (pay->>'en_attente_plus_1h')::int > 0 then
    interventions := interventions || jsonb_build_object('niveau', 'attention', 'titre', 'Paiements en attente', 'detail', (pay->>'en_attente_plus_1h') || ' paiement(s) PayTech en attente depuis plus d''une heure (30 derniers jours).', 'rubrique', 'diagnostics');
  end if;
  if pay->>'dernier_confirme' is null or (pay->>'dernier_confirme')::timestamptz < now() - interval '30 days' then
    interventions := interventions || jsonb_build_object('niveau', 'attention', 'titre', 'Paiement réel non vérifié récemment', 'detail', 'Aucun paiement PayTech confirmé depuis 30 jours : le parcours de paiement n''est pas prouvé.', 'rubrique', 'diagnostics');
  end if;
  if (abo->>'expirent_7j')::int > 0 then
    interventions := interventions || jsonb_build_object('niveau', 'info', 'titre', (abo->>'expirent_7j') || ' abonnement(s) ou essai(s) expirent sous 7 jours', 'detail', 'Les rappels automatiques utilisent les modèles d''e-mail actifs.', 'rubrique', 'restaurants');
  end if;
  if sauv->'derniere_declaree' is null or jsonb_typeof(sauv->'derniere_declaree') = 'null' or (sauv->'derniere_declaree'->>'restauration_testee_le') is null then
    interventions := interventions || jsonb_build_object('niveau', 'attention', 'titre', 'Aucune restauration testée', 'detail', 'Aucune sauvegarde hors Supabase déclarée avec une restauration vérifiée.', 'rubrique', 'sauvegardes');
  end if;
  if (sec->>'assistances_en_attente')::int > 0 then
    interventions := interventions || jsonb_build_object('niveau', 'info', 'titre', (sec->>'assistances_en_attente') || ' demande(s) d''assistance en attente du restaurant', 'detail', 'L''accès ne s''ouvre qu''après l''accord du restaurant.', 'rubrique', 'assistance');
  end if;
  if (quotas->>'base_octets')::bigint > 0.8 * (quotas->>'base_limite_octets')::bigint then
    interventions := interventions || jsonb_build_object('niveau', 'important', 'titre', 'Base de données proche de la limite', 'detail', pg_size_pretty((quotas->>'base_octets')::bigint) || ' utilisés sur ' || pg_size_pretty((quotas->>'base_limite_octets')::bigint) || '.', 'rubrique', 'diagnostics');
  end if;
  if (fichiers->>'en_echec')::int > 0 then
    interventions := interventions || jsonb_build_object('niveau', 'attention', 'titre', 'Fichiers non supprimés', 'detail', (fichiers->>'en_echec') || ' fichier(s) de restaurants supprimés restent dans le stockage.', 'rubrique', 'restaurants');
  end if;

  return jsonb_build_object('mesure_le', now(), 'interventions', interventions, 'services', services, 'sante', sante, 'incidents', incidents,
    'taches', taches, 'quotas', quotas, 'abonnements', abo, 'paiements', pay, 'domaines', dom, 'notifications', notif, 'campagnes', camp,
    'quota_mail', mail, 'fichiers', fichiers, 'securite', sec, 'inhabituel', inhab, 'performance', perf, 'sauvegardes', sauv,
    'fonctionnalites_restreintes', verrous, 'canaux', canaux);
end $$;
revoke all on function public.tr_admin_pilotage() from public, anon;
grant execute on function public.tr_admin_pilotage() to authenticated;
