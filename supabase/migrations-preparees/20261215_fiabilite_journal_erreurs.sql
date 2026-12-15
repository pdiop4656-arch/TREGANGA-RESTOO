-- TerangaResto — JOURNAL DES ERREURS D'APPELS, TAUX DE RÉUSSITE ET ALERTES (15/12/2026)
-- Migration ADDITIVE : trois nouvelles tables, quatre fonctions. Aucune table existante n'est modifiée.
-- Retour arrière : 20261215_fiabilite_journal_erreurs_retour.sql (copie de sauvegarde puis suppression des seuls objets créés ici).
--
-- Écriture : tr_signaler_erreurs (anonymes et connectés, assaini, limité en fréquence).
-- Lecture  : tr_admin_erreurs_tableau et tr_admin_erreur_alerte_resoudre (administrateurs de la plateforme uniquement).
-- Jamais de jeton, de mot de passe ni d'adresse e-mail : ils sont masqués côté navigateur ET côté base.

create table if not exists public.tr_erreurs_client (
  id bigint generated always as identity primary key,
  cree_le timestamptz not null default now(),
  user_id uuid,
  fonction text not null check (length(fonction) between 1 and 80),
  operation text not null default '' check (length(operation) <= 60),
  statut int,
  code text not null default '' check (length(code) <= 60),
  categorie text not null check (categorie in ('authentification','permission','validation','temporaire','reseau','configuration','service_externe','base','interne')),
  message text not null default '' check (length(message) <= 500),
  reference text not null default '' check (length(reference) <= 40),
  page text not null default '' check (length(page) <= 200),
  decalage_horloge_s int,
  nouvelle_tentative boolean not null default false,
  resolu_par_tentative boolean not null default false
);
create index if not exists tr_erreurs_client_date on public.tr_erreurs_client (cree_le desc);
create index if not exists tr_erreurs_client_fonction on public.tr_erreurs_client (fonction, code, cree_le desc);
create index if not exists tr_erreurs_client_user on public.tr_erreurs_client (user_id, cree_le desc);

create table if not exists public.tr_appels_compteurs (
  jour date not null,
  fonction text not null check (length(fonction) between 1 and 80),
  succes bigint not null default 0,
  echecs bigint not null default 0,
  primary key (jour, fonction)
);

create table if not exists public.tr_erreurs_alertes (
  id bigint generated always as identity primary key,
  fonction text not null,
  code text not null default '',
  categorie text not null,
  niveau text not null check (niveau in ('attention','critique')),
  occurrences int not null default 0,
  utilisateurs int not null default 0,
  premiere timestamptz not null default now(),
  derniere timestamptz not null default now(),
  resolue_le timestamptz,
  resolue_par uuid,
  message text not null default ''
);
create unique index if not exists tr_erreurs_alertes_ouverte on public.tr_erreurs_alertes (fonction, code) where resolue_le is null;

do $$
declare t text;
begin
  foreach t in array array['tr_erreurs_client','tr_appels_compteurs','tr_erreurs_alertes'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on table public.%I from anon, authenticated', t);
  end loop;
end $$;

create or replace function public.tr__assainir(t text, n int)
returns text language sql immutable set search_path = public as $$
  select left(regexp_replace(regexp_replace(regexp_replace(regexp_replace(coalesce(t, ''),
    'eyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+', '[jeton]', 'g'),
    'Bearer\s+\S+', 'Bearer [masqué]', 'gi'),
    '[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}', '[e-mail]', 'g'),
    '(key|token|secret|password|apikey)=([^&\s]+)', '\1=[masqué]', 'gi'), n);
$$;
revoke all on function public.tr__assainir(text, int) from public, anon, authenticated;

create or replace function public.tr_signaler_erreurs(p_evenements jsonb default '[]'::jsonb, p_compteurs jsonb default '{}'::jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare e jsonb; k text; v jsonb; recus int := 0; uid uuid := auth.uid(); recent int; plafond int; occ int; users int; cat text; fn text; cd text;
begin
  -- Limites : 60 événements par utilisateur et 600 anonymes au total par tranche de 10 minutes.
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
      -- Détection des erreurs répétitives (les échecs résolus par renouvellement ne comptent pas).
      if not coalesce((e->>'resolu_par_tentative')::boolean, false) then
        select count(*), count(distinct coalesce(user_id::text, 'anon')) into occ, users from public.tr_erreurs_client
          where fonction = fn and code = cd and not resolu_par_tentative and cree_le > now() - interval '15 minutes';
        if occ >= 10 or (cat in ('configuration','interne','base') and occ >= 3) then
          insert into public.tr_erreurs_alertes (fonction, code, categorie, niveau, occurrences, utilisateurs, message)
          values (fn, cd, cat, case when cat in ('configuration','interne','base') or users >= 3 then 'critique' else 'attention' end, occ, users,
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
      insert into public.tr_appels_compteurs (jour, fonction, succes, echecs)
      values (current_date, fn, least(greatest(coalesce((v->>'ok')::int, 0), 0), 1000), least(greatest(coalesce((v->>'ko')::int, 0), 0), 1000))
      on conflict (jour, fonction) do update set succes = tr_appels_compteurs.succes + excluded.succes, echecs = tr_appels_compteurs.echecs + excluded.echecs;
    end loop;
  end if;
  return jsonb_build_object('recus', recus);
exception when others then
  return jsonb_build_object('recus', 0);   -- le journal ne doit jamais faire échouer l'application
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
    'par_fonction', coalesce((select jsonb_agg(x order by x.echecs desc, x.fonction) from (
        select c.fonction, sum(c.succes)::bigint succes, sum(c.echecs)::bigint echecs,
               round(100.0 * sum(c.succes) / nullif(sum(c.succes) + sum(c.echecs), 0), 1) taux_reussite
        from public.tr_appels_compteurs c where c.jour >= (now() - make_interval(hours => h))::date group by c.fonction) x), '[]'::jsonb),
    'par_cause', coalesce((select jsonb_agg(x order by x.n desc) from (
        select fonction, code, categorie, statut, count(*) n, count(distinct coalesce(user_id::text, 'anon')) utilisateurs,
               count(*) filter (where resolu_par_tentative) resolus_automatiquement, max(cree_le) derniere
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

create or replace function public.tr_admin_erreur_alerte_resoudre(p_id bigint)
returns jsonb language plpgsql security definer set search_path = public as $$
begin
  perform public.tr_exiger_admin_plateforme();
  update public.tr_erreurs_alertes set resolue_le = now(), resolue_par = auth.uid() where id = p_id and resolue_le is null;
  return jsonb_build_object('ok', found);
end $$;
revoke all on function public.tr_admin_erreur_alerte_resoudre(bigint) from public, anon;
grant execute on function public.tr_admin_erreur_alerte_resoudre(bigint) to authenticated;
