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