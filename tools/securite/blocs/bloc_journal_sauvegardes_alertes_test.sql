do $t$ declare adm uuid; own uuid; r jsonb; o text := ''; t0 timestamptz; begin
  set local lock_timeout = '3s';
  execute $q0$create or replace function public.tr_admin_journal_central(p_page int default 1, p_source text default null, p_q text default null, p_jours int default 30)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare taille constant int := 50; depuis timestamptz := now() - make_interval(days => greatest(1, least(coalesce(p_jours, 30), 365)));
  q text := nullif(lower(btrim(coalesce(p_q, ''))), ''); res jsonb;
begin
  perform public.tr_exiger_admin_plateforme();
  with ev as (
    select j.cree_le le, 'plateforme' source, coalesce(j.admin_email, '—') acteur, j.categorie || ' · ' || j.element action, j.resultat,
           null::text restaurant, jsonb_build_object('avant', j.ancienne_valeur, 'apres', j.nouvelle_valeur, 'details', j.details) donnees
      from public.tr_journal_plateforme j where j.cree_le > depuis
    union all
    select a.le, 'assistance', coalesce(a.admin_email, '—'), a.action || coalesce(' · ' || a.cible, ''), a.resultat,
           (select r.name from public.restaurants r where r.id = a.restaurant_id), jsonb_build_object('avant', a.avant, 'apres', a.apres)
      from public.tr_actions_assistance a where a.le > depuis
    union all
    select l.created_at, 'console', coalesce(l.actor_email, '—'), l.action || coalesce(' · ' || l.target_type, ''), l.result, null, l.metadata
      from public.tr_admin_audit_log l where l.created_at > depuis and l.action not in ('admin.session', 'admin.overview', 'admin.audit_log')
    union all
    select e.cree_le, 'email_commande', 'send-order-email', 'E-mail de commande', e.statut,
           (select r.name from public.restaurants r where r.id = e.restaurant_id), jsonb_build_object('motif', e.motif, 'commande', e.order_id)
      from public.tr_envois_email_commande e where e.cree_le > depuis
    union all
    select s.sent_at, 'rappel_abonnement', 'clever-subscription-reminders', 'Rappel ' || s.reminder_type, 'envoye',
           (select r.name from public.restaurants r where r.id = s.restaurant_id), jsonb_build_object('fin_abonnement', s.subscription_end)
      from public.subscription_reminders s where s.sent_at > depuis
    union all
    select coalesce(p.confirmed_at, p.created_at), 'paiement', 'PayTech', 'Paiement ' || coalesce(p.plan, '') || ' ' || coalesce(p.billing_cycle, '') || ' — ' || p.amount || ' FCFA', p.status,
           (select r.name from public.restaurants r where r.id = p.restaurant_id), jsonb_build_object('reference', p.ref_command)
      from public.payments p where coalesce(p.confirmed_at, p.created_at) > depuis
  ), f as (
    select * from ev where (p_source is null or p_source = '' or source = p_source)
      and (q is null or lower(acteur || ' ' || action || ' ' || coalesce(restaurant, '') || ' ' || coalesce(resultat, '')) like '%' || q || '%')
  )
  select jsonb_build_object('total', (select count(*) from f), 'page', greatest(1, coalesce(p_page, 1)), 'taille', taille,
      'par_source', (select jsonb_object_agg(source, n) from (select source, count(*) n from f group by 1) s),
      'lignes', coalesce((select jsonb_agg(to_jsonb(x) order by x.le desc) from (select * from f order by le desc offset (greatest(1, coalesce(p_page, 1)) - 1) * taille limit taille) x), '[]'::jsonb))
    into res;
  return res;
end $$$q0$;
  execute $q1$create or replace function public.tr_admin_sauvegardes_verification()
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare s text; t record; n_copie bigint; n_actuel bigint; tables jsonb := '[]'::jsonb; points jsonb := '[]'::jsonb;
begin
  perform public.tr_exiger_admin_plateforme();
  for s in select nspname from pg_namespace where nspname like 'tr\_restauration\_%' order by 1 loop
    tables := '[]'::jsonb;
    for t in select table_name from information_schema.tables where table_schema = s and table_name <> '_definitions' order by 1 loop
      execute format('select count(*) from %I.%I', s, t.table_name) into n_copie;
      n_actuel := null;
      if to_regclass('public.' || quote_ident(t.table_name)) is not null then
        execute format('select count(*) from public.%I', t.table_name) into n_actuel;
      end if;
      tables := tables || jsonb_build_object('table', t.table_name, 'lignes_copie', n_copie, 'lignes_actuelles', n_actuel);
    end loop;
    points := points || jsonb_build_object('point', s,
      'taille_octets', (select coalesce(sum(pg_total_relation_size(c.oid)), 0) from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = s),
      'tables', tables,
      'non_couvert', (select coalesce(jsonb_agg(c.relname order by c.relname), '[]'::jsonb) from pg_class c join pg_namespace n on n.oid = c.relnamespace
                        where n.nspname = 'public' and c.relkind = 'r' and not exists (select 1 from information_schema.tables x where x.table_schema = s and x.table_name = c.relname)));
  end loop;
  return jsonb_build_object('mesure_le', now(), 'points', points,
    'limites', jsonb_build_array(
      'Le point de restauration est dans la même base : il ne protège pas contre une perte du projet Supabase.',
      'Les comptes de connexion (auth.users) et les fichiers (Storage) ne sont pas copiés.',
      'Aucune sauvegarde automatique Supabase sur l''offre gratuite ; aucune sauvegarde externe déclarée.'),
    'declarees', coalesce((select jsonb_agg(to_jsonb(x) order by x.faite_le desc) from public.tr_sauvegardes x), '[]'::jsonb));
end $$$q1$;
  execute $q2$create or replace function public.tr_admin_alertes_preventives()
returns jsonb language plpgsql stable security definer set search_path = public, cron, net as $$
declare a jsonb := '[]'::jsonb; n bigint; t timestamptz; x record;
begin
  perform public.tr_exiger_admin_plateforme();
  select count(*), max(created) into n, t from net._http_response where status_code = 402;
  if n > 0 then a := a || jsonb_build_object('niveau', 'important', 'titre', 'Supabase refuse des appels (HTTP 402 : quota dépassé)',
      'detail', n || ' réponse(s) 402 récente(s), dernière le ' || to_char(t at time zone 'UTC', 'DD/MM HH24:MI') || ' UTC. Fonctions, e-mails et paiements peuvent être bloqués.', 'rubrique', 'diagnostics'); end if;
  select count(*), max(created) into n, t from net._http_response where status_code >= 500 or (status_code is null and error_msg is not null);
  if n >= 3 then a := a || jsonb_build_object('niveau', 'attention', 'titre', 'Appels automatiques en erreur ou sans réponse',
      'detail', n || ' appel(s) en erreur ou délai dépassé (≈ 6 h), dernier le ' || to_char(t at time zone 'UTC', 'DD/MM HH24:MI') || ' UTC.', 'rubrique', 'diagnostics'); end if;
  for x in select j.jobname, (select max(d.start_time) from cron.job_run_details d where d.jobid = j.jobid and d.runid > (select max(runid) from cron.job_run_details) - 3000) dernier
             from cron.job j where j.active and j.schedule in ('0 * * * *', '5 * * * *') loop
    if x.dernier is null or x.dernier < now() - interval '2 hours' then
      a := a || jsonb_build_object('niveau', 'important', 'titre', 'Tâche arrêtée : ' || x.jobname, 'detail', 'Dernière exécution : ' || coalesce(to_char(x.dernier at time zone 'UTC', 'DD/MM HH24:MI') || ' UTC', 'aucune'), 'rubrique', 'diagnostics');
    end if;
  end loop;
  select max(checked_at) into t from public.tr_system_health_checks;
  if t is null or t < now() - interval '24 hours' then
    a := a || jsonb_build_object('niveau', 'attention', 'titre', 'Contrôle de santé non exécuté depuis plus de 24 h', 'detail', 'Dernier : ' || coalesce(to_char(t at time zone 'UTC', 'DD/MM HH24:MI') || ' UTC', 'jamais') || '. Ouvrez « Santé du système » pour le relancer.', 'rubrique', 'diagnostics');
  end if;
  select count(*) into n from public.payments where status in ('pending', 'pending_payment') and created_at between now() - interval '48 hours' and now() - interval '20 minutes';
  if n > 0 then a := a || jsonb_build_object('niveau', 'important', 'titre', n || ' paiement(s) PayTech sans confirmation depuis plus de 20 min',
      'detail', 'Vérifiez dans PayTech si le client a payé : l''abonnement n''est activé qu''à réception de la confirmation (IPN).', 'rubrique', 'journal'); end if;
  select count(*) into n from public.restaurants where subscription_status in ('active', 'trialing') and coalesce(current_period_end, trial_ends_at) < now() - interval '2 hours';
  if n > 0 then a := a || jsonb_build_object('niveau', 'attention', 'titre', n || ' abonnement(s) échu(s) encore affiché(s) comme actif(s)', 'detail', 'La tâche d''expiration horaire semble en retard.', 'rubrique', 'diagnostics'); end if;
  select count(*) into n from public.restaurants r where r.subscription_status in ('active', 'trialing')
     and coalesce(r.current_period_end, r.trial_ends_at) between now() and now() + interval '48 hours'
     and not exists (select 1 from public.subscription_reminders s where s.restaurant_id = r.id and s.subscription_end = coalesce(r.current_period_end, r.trial_ends_at));
  if n > 0 then a := a || jsonb_build_object('niveau', 'attention', 'titre', n || ' abonnement(s) expirent sous 48 h sans rappel envoyé',
      'detail', 'Le rappel peut être bloqué par le filtre d''envoi (adresse exclue) ou par un incident. Contactez le restaurant si besoin.', 'rubrique', 'restaurants'); end if;
  select count(*) into n from public.orders o join public.restaurants r on r.id = o.restaurant_id
   where r.order_notification_channel = 'email' and o.created_at between now() - interval '24 hours' and now() - interval '5 minutes'
     and not exists (select 1 from public.tr_envois_email_commande e where e.order_id = o.id and e.statut = 'envoye');
  if n > 0 then a := a || jsonb_build_object('niveau', 'important', 'titre', n || ' commande(s) sans e-mail envoyé au restaurant (24 h)',
      'detail', 'Le restaurant a activé l''e-mail mais aucun envoi réussi n''est enregistré pour ces commandes.', 'rubrique', 'canaux'); end if;
  select count(*) into n from public.restaurants r left join auth.users u on u.id = r.owner_id
   where r.order_notification_channel = 'email' and not coalesce(r.order_notification_email_verified, false) and u.email_confirmed_at is null;
  if n > 0 then a := a || jsonb_build_object('niveau', 'attention', 'titre', n || ' restaurant(s) avec e-mail activé sans adresse confirmée', 'detail', 'Ces restaurants risquent de ne rien recevoir.', 'rubrique', 'canaux'); end if;
  if pg_total_relation_size('cron.job_run_details'::regclass) > 200 * 1024 * 1024 then
    a := a || jsonb_build_object('niveau', 'attention', 'titre', 'Historique des tâches volumineux', 'detail', pg_size_pretty(pg_total_relation_size('cron.job_run_details'::regclass)) || ' : il occupe une grande part des 500 Mo de la base gratuite.', 'rubrique', 'diagnostics');
  end if;
  return jsonb_build_object('mesure_le', now(), 'alertes', a);
end $$$q2$;
  execute $q3$revoke all on function public.tr_admin_journal_central(int, text, text, int), public.tr_admin_sauvegardes_verification(), public.tr_admin_alertes_preventives() from public, anon$q3$;
  execute $q4$grant execute on function public.tr_admin_journal_central(int, text, text, int), public.tr_admin_sauvegardes_verification(), public.tr_admin_alertes_preventives() to authenticated$q4$;
  select user_id into adm from tr_admins_plateforme limit 1;
  select owner_id into own from restaurants where owner_id not in (select user_id from tr_admins_plateforme) limit 1;
  perform set_config('request.jwt.claims', json_build_object('sub',adm,'role','authenticated')::text, true); set local role authenticated;
  t0 := clock_timestamp(); r := tr_admin_journal_central(1, null, null, 30);
  o := o || 'JOURNAL total=' || (r->>'total') || ' par_source=' || (r->'par_source')::text || ' ms=' || round(extract(epoch from clock_timestamp()-t0)*1000) || E'\n';
  o := o || 'premiere=' || left((r->'lignes'->0)::text, 220) || E'\n';
  r := tr_admin_journal_central(1, 'paiement', null, 365); o := o || 'paiements 365j=' || (r->>'total') || E'\n';
  r := tr_admin_journal_central(1, null, 'canal', 30); o := o || 'recherche canal=' || (r->>'total') || E'\n';
  t0 := clock_timestamp(); r := tr_admin_sauvegardes_verification();
  o := o || 'SAUVEGARDE ms=' || round(extract(epoch from clock_timestamp()-t0)*1000) || ' point=' || (r->'points'->0->>'point') || ' taille=' || (r->'points'->0->>'taille_octets') || ' non_couvert=' || (r->'points'->0->'non_couvert')::text || E'\n';
  o := o || 'exemples=' || (select string_agg(x->>'table' || ':' || (x->>'lignes_copie') || '/' || coalesce(x->>'lignes_actuelles','-'), ' ') from jsonb_array_elements(r->'points'->0->'tables') x where x->>'table' in ('restaurants','products','orders','payments','staff','categories')) || E'\n';
  t0 := clock_timestamp(); r := tr_admin_alertes_preventives();
  o := o || 'ALERTES ms=' || round(extract(epoch from clock_timestamp()-t0)*1000) || ' ' || (r->'alertes')::text || E'\n';
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub',own,'role','authenticated')::text, true); set local role authenticated;
  begin perform tr_admin_journal_central(); o := o || E'PROPRIO journal: FUITE\n'; exception when others then o := o || E'PROPRIO journal refusé\n'; end;
  begin perform tr_admin_sauvegardes_verification(); o := o || E'PROPRIO sauvegardes: FUITE\n'; exception when others then o := o || E'PROPRIO sauvegardes refusé\n'; end;
  begin perform tr_admin_alertes_preventives(); o := o || E'PROPRIO alertes: FUITE\n'; exception when others then o := o || E'PROPRIO alertes refusé\n'; end;
  reset role; set local role anon;
  begin perform tr_admin_alertes_preventives(); o := o || E'ANON: FUITE\n'; exception when others then o := o || E'ANON refusé\n'; end;
  reset role;
  raise exception E'RESULTATS\n%', o;
end $t$;