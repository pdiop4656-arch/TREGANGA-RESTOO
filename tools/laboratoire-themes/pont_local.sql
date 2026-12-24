-- Pont LOCAL pour le banc d'interface : exécute une fonction du Laboratoire avec l'identité demandée
-- (anon ou authenticated + auth.uid()), comme PostgREST. Base locale jetable uniquement.
create schema if not exists banc;
create or replace function banc.appel(p_user uuid, p_fn text, p_args jsonb)
returns jsonb language plpgsql as $$
declare morceaux text[] := '{}'; a record; t text; v jsonb; res jsonb;
begin
  if p_fn !~ '^(tr_reserver|tr_reservations?_[a-z_]+|tr_comm_[a-z_]+|tr_(theme|admin_theme|admin_controle|admin_presence|admin_restaurants|admin_section|admin_sections|admin_themes|presence|sections)_?[a-z_]*)$' then raise exception 'fonction non autorisée par le pont'; end if;
  for a in select n.nom, n.typ from pg_proc p, lateral (select unnest(p.proargnames) nom, unnest(p.proargtypes::regtype[]::text[]) typ) n
            where p.proname = p_fn and p.pronamespace = 'public'::regnamespace loop
    if not (coalesce(p_args, '{}') ? a.nom) then continue; end if;
    v := p_args -> a.nom;
    if jsonb_typeof(v) = 'null' then morceaux := morceaux || format('%I => null::%s', a.nom, a.typ);
    elsif a.typ = 'jsonb' then morceaux := morceaux || format('%I => %L::jsonb', a.nom, v::text);
    elsif a.typ like '%[]' then morceaux := morceaux || format('%I => (select coalesce(array_agg(x), ''{}'') from jsonb_array_elements_text(%L::jsonb) x)::%s', a.nom, v::text, a.typ);
    else morceaux := morceaux || format('%I => %L::%s', a.nom, v #>> '{}', a.typ); end if;
  end loop;
  perform set_config('request.jwt.claim.sub', coalesce(p_user::text, ''), true);
  if p_user is null then set local role anon; else set local role authenticated; end if;
  execute format('select to_jsonb(public.%I(%s))', p_fn, array_to_string(morceaux, ', ')) into res;
  reset role;
  return jsonb_build_object('ok', true, 'data', res);
exception when others then
  return jsonb_build_object('ok', false, 'code', sqlstate, 'message', sqlerrm);
end $$;
-- Données du banc d'interface : alignées sur la base fictive du mode démonstration (simulation.js).
insert into auth.users (id, email) values ('00000000-0000-0000-0000-00000000a001', 'admin@banc.invalid'), ('00000000-0000-0000-0000-00000000b0b0', 'proprio@banc.invalid') on conflict do nothing;
insert into public.tr_admins_plateforme (user_id) values ('00000000-0000-0000-0000-00000000a001') on conflict do nothing;
insert into public.restaurants (id, owner_id, name, slug, plan, subscription_status, current_period_end)
values ('00000000-0000-4000-8000-0000000000a1', '00000000-0000-0000-0000-00000000b0b0', 'Chez Fatou (démo)', 'chez-fatou-demo', 'pro', 'active', now() + interval '30 days') on conflict do nothing;
insert into public.categories (restaurant_id, key, label, sort_order) values ('00000000-0000-4000-8000-0000000000a1', 'plats', 'Plats', 1), ('00000000-0000-4000-8000-0000000000a1', 'boissons', 'Boissons', 2);
insert into public.products (restaurant_id, name, price, cat, "desc") values ('00000000-0000-4000-8000-0000000000a1', 'Thiéboudienne', 3500, 'plats', 'Riz au poisson'),
  ('00000000-0000-4000-8000-0000000000a1', 'Yassa poulet', 3000, 'plats', 'Poulet aux oignons'), ('00000000-0000-4000-8000-0000000000a1', 'Bissap', 800, 'boissons', 'Jus d''hibiscus');
