-- Fiabilité v2 (additive) : les refus attendus (4xx de validation / permission : saisie invalide,
-- profil absent, droit manquant) ne sont plus comptés comme des échecs de service.
-- Retour arrière : alter table public.tr_appels_compteurs drop column refus; puis réappliquer
-- 20261215_fiabilite_journal_erreurs.sql (fonctions tr_signaler_erreurs et tr_admin_erreurs_tableau). Aucune donnée supprimée.
alter table public.tr_appels_compteurs add column if not exists refus bigint not null default 0;

create or replace function public.tr_signaler_erreurs(p_evenements jsonb default '[]'::jsonb, p_compteurs jsonb default '{}'::jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare e jsonb; k text; v jsonb; recus int := 0; uid uuid := auth.uid(); recent int; plafond int; occ int; users int; cat text; fn text; cd text; seuil int;
begin
  if uid is not null then select count(*) into recent from public.tr_erreurs_client where user_id = uid and cree_le > now() - interval '10 minutes';
  else select count(*) into recent from public.tr_erreurs_client where user_id is null and cree_le > now() - interval '10 minutes'; end if;
  plafond := 60; if uid is null then plafond := 600; end if;
  if jsonb_typeof(coalesce(p_evenements, '[]'::jsonb)) = 'array' and recent < plafond then
    for e in select * from jsonb_array_elements(p_evenements) limit 20 loop
      cat := e->>'categorie';
      if cat is null or cat not in ('authentification','permission','validation','temporaire','reseau','configuration','service_externe','base','interne') then continue; end if;
      fn := left(regexp_replace(coalesce(e->>'fonction', ''), '[^a-zA-Z0-9_.:-]', '', 'g'), 80);
      if fn = '' then continue; end if;
      cd := left(regexp_replace(coalesce(e->>'code', ''), '[^A-Za-z0-9_.:-]', '', 'g'), 60);
      insert into public.tr_erreurs_client (user_id, fonction, operation, statut, code, categorie, message, reference, page, decalage_horloge_s, nouvelle_tentative, resolu_par_tentative)
      values (uid, fn, left(regexp_replace(coalesce(e->>'operation', ''), '[^a-zA-Z0-9_.:-]', '', 'g'), 60),
              case when (e->>'statut') ~ '^\d{1,3}$' then (e->>'statut')::int end, cd, cat,
              public.tr__assainir(e->>'message', 500), left(regexp_replace(coalesce(e->>'reference', ''), '[^A-Za-z0-9-]', '', 'g'), 40),
              public.tr__assainir(e->>'page', 200),
              case when (e->>'decalage_horloge_s') ~ '^-?\d{1,9}$' then (e->>'decalage_horloge_s')::int end,
              coalesce((e->>'nouvelle_tentative')::boolean, false), coalesce((e->>'resolu_par_tentative')::boolean, false));
      recus := recus + 1;
      if not coalesce((e->>'resolu_par_tentative')::boolean, false) then
        select count(*), count(distinct coalesce(user_id::text, 'anon')) into occ, users from public.tr_erreurs_client
          where fonction = fn and code = cd and not resolu_par_tentative and cree_le > now() - interval '15 minutes';
        -- Refus attendus : alerte seulement en cas d'afflux anormal (signe probable d'un défaut de l'interface).
        seuil := case when cat in ('configuration','interne','base') then 3 when cat in ('validation','permission') then 30 else 10 end;
        if occ >= seuil then
          insert into public.tr_erreurs_alertes (fonction, code, categorie, niveau, occurrences, utilisateurs, message)
          values (fn, cd, cat, case when cat in ('configuration','interne','base') or (users >= 3 and cat not in ('validation','permission')) then 'critique' else 'attention' end, occ, users,
                  format('%s échec(s) « %s » sur %s en 15 min (%s utilisateur(s)).', occ, coalesce(nullif(cd, ''), cat), fn, users))
          on conflict (fonction, code) where resolue_le is null do update set occurrences = excluded.occurrences, utilisateurs = excluded.utilisateurs,
            derniere = now(), niveau = case when excluded.niveau = 'critique' then 'critique' else tr_erreurs_alertes.niveau end, message = excluded.message;
        end if;
      end if;
    end loop;
  end if;
  if jsonb_typeof(coalesce(p_compteurs, '{}'::jsonb)) = 'object' then
    for k, v in select key, value from jsonb_each(p_compteurs) limit 40 loop
      fn := left(regexp_replace(k, '[^a-zA-Z0-9_.:-]', '', 'g'), 80);
      if fn = '' or jsonb_typeof(v) <> 'object' then continue; end if;
      insert into public.tr_appels_compteurs (jour, fonction, succes, echecs, refus)
      values (current_date, fn, least(greatest(coalesce((v->>'ok')::int, 0), 0), 1000), least(greatest(coalesce((v->>'ko')::int, 0), 0), 1000),
              least(greatest(coalesce((v->>'refus')::int, 0), 0), 1000))
      on conflict (jour, fonction) do update set succes = tr_appels_compteurs.succes + excluded.succes, echecs = tr_appels_compteurs.echecs + excluded.echecs,
        refus = tr_appels_compteurs.refus + excluded.refus;
    end loop;
  end if;
  return jsonb_build_object('recus', recus);
exception when others then
  return jsonb_build_object('recus', 0);
end $$;
revoke all on function public.tr_signaler_erreurs(jsonb, jsonb) from public;
grant execute on function public.tr_signaler_erreurs(jsonb, jsonb) to anon, authenticated;

create or replace function public.tr_admin_erreurs_tableau(p_heures int default 24)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare h int := least(greatest(coalesce(p_heures, 24), 1), 720);
begin
  perform public.tr_exiger_admin_plateforme();
  return jsonb_build_object(
    'periode_heures', h,
    -- Taux de réussite = réponses servies / (réponses servies + échecs de service). Les refus attendus sont à part.
    'par_fonction', coalesce((select jsonb_agg(x order by x.echecs desc, x.fonction) from (
        select c.fonction, sum(c.succes)::bigint succes, sum(c.echecs)::bigint echecs, sum(c.refus)::bigint refus,
               round(100.0 * (sum(c.succes) + sum(c.refus)) / nullif(sum(c.succes) + sum(c.refus) + sum(c.echecs), 0), 1) taux_reussite
        from public.tr_appels_compteurs c where c.jour >= (now() - make_interval(hours => h))::date group by c.fonction) x), '[]'::jsonb),
    'par_cause', coalesce((select jsonb_agg(x order by x.n desc) from (
        select fonction, code, categorie, statut, count(*) n, count(distinct coalesce(user_id::text, 'anon')) utilisateurs,
               count(*) filter (where resolu_par_tentative) resolus_automatiquement, max(cree_le) derniere,
               categorie in ('validation','permission') refus_attendu
        from public.tr_erreurs_client where cree_le > now() - make_interval(hours => h) group by 1, 2, 3, 4 limit 50) x), '[]'::jsonb),
    'horloges_decalees', (select count(distinct coalesce(user_id::text, reference)) from public.tr_erreurs_client
        where cree_le > now() - make_interval(hours => h) and abs(coalesce(decalage_horloge_s, 0)) > 300),
    'dernieres', coalesce((select jsonb_agg(x order by x.cree_le desc) from (
        select cree_le, fonction, operation, statut, code, categorie, message, reference, page, decalage_horloge_s, nouvelle_tentative, resolu_par_tentative
        from public.tr_erreurs_client where cree_le > now() - make_interval(hours => h) order by cree_le desc limit 60) x), '[]'::jsonb),
    'alertes', coalesce((select jsonb_agg(to_jsonb(a) order by a.resolue_le nulls first, a.derniere desc) from (
        select * from public.tr_erreurs_alertes where resolue_le is null or resolue_le > now() - interval '7 days' order by derniere desc limit 30) a), '[]'::jsonb));
end $$;
revoke all on function public.tr_admin_erreurs_tableau(int) from public, anon;
grant execute on function public.tr_admin_erreurs_tableau(int) to authenticated;
