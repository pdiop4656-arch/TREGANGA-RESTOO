-- Synchronisation Resend toutes les 15 minutes (rattrapage des statuts ; le webhook assure le temps réel).
-- Même mécanisme que les autres tâches internes : secret « internal_cron_secret » conservé dans Vault.
select cron.unschedule(jobid) from cron.job where jobname = 'tr-notifications-synchro';
select cron.schedule('tr-notifications-synchro', '*/15 * * * *', $cron$
  select net.http_post(
    url := 'https://nkbvzfdnhsyyjrwwtjfc.supabase.co/functions/v1/tr-notifications',
    headers := jsonb_build_object('Content-Type', 'application/json',
      'x-cron-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'internal_cron_secret' limit 1)),
    body := '{}'::jsonb, timeout_milliseconds := 30000) as request_id;
$cron$);
