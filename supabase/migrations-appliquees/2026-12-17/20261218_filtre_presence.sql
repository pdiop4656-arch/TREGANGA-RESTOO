-- Filtre « Présence » de la liste « Tous les restaurants » (administration).
-- Utilisée UNIQUEMENT quand le filtre Présence n'est pas « Tous » ; sinon la liste reste servie par admin-console-api.
-- Mêmes règles que admin-console-api (recherche nom/slug/e-mail de réception/ID, offre, statut, dates d'inscription),
-- puis présence réelle (tr_presence_gestionnaires) : en ligne = signal < 90 s et session non fermée.
-- « recente » = restaurants hors ligne déjà vus, du plus récent au plus ancien. Pagination côté serveur (20 au plus).
-- Retour : drop function public.tr_admin_restaurants_presence(text, text, text, text, date, date, int, int);
create or replace function public.tr_admin_restaurants_presence(p_presence text, p_search text default '', p_plan text default '', p_status text default '',
  p_from date default null, p_to date default null, p_page int default 1, p_page_size int default 20)
returns jsonb language plpgsql stable security definer set search_path = public, auth as $$
declare taille int := least(20, greatest(1, coalesce(p_page_size, 20))); pg int := greatest(1, coalesce(p_page, 1));
        s text := left(btrim(coalesce(p_search, '')), 100); motif text; r jsonb;
begin
  if not public.tr_est_admin_plateforme() then raise exception 'Réservé à l''administration.' using errcode = '42501'; end if;
  if p_presence not in ('en_ligne', 'hors_ligne', 'recente') then raise exception 'Filtre de présence invalide.' using errcode = '22023'; end if;
  if (p_from is null) <> (p_to is null) or p_from > p_to or p_to - p_from > 366 then raise exception 'Période d''inscription invalide.' using errcode = '22023'; end if;
  motif := '%' || replace(replace(replace(s, '\', '\\'), '%', '\%'), '_', '\_') || '%';
  with pres as (
    select restaurant_id, bool_or(fin_le is null and dernier_signal_le > now() - interval '90 seconds') en_ligne,
           max(greatest(dernier_signal_le, coalesce(fin_le, dernier_signal_le))) derniere
      from public.tr_presence_gestionnaires where restaurant_id is not null group by restaurant_id),
  base as (
    select x.*, p.en_ligne, p.derniere from public.restaurants x left join pres p on p.restaurant_id = x.id
     where (s = '' or (s ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' and x.id::text = lower(s))
            or (s !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' and (x.name ilike motif or x.slug ilike motif or (to_jsonb(x)->>'order_notification_email') ilike motif)))
       and (coalesce(p_plan, '') not in ('free', 'starter', 'pro', 'premium') or x.plan = case when p_plan = 'premium' then 'pro' else p_plan end)
       and (coalesce(p_status, '') not in ('active', 'trialing', 'expired', 'cancelled', 'pending_payment') or x.subscription_status = p_status)
       and (p_from is null or (x.created_at >= p_from::timestamptz and x.created_at < (p_to + 1)::timestamptz))
       and case p_presence when 'en_ligne' then coalesce(p.en_ligne, false)
                           when 'hors_ligne' then not coalesce(p.en_ligne, false)
                           else p.derniere is not null and not p.en_ligne end),
  tri as (select b.*, count(*) over () total,
            row_number() over (order by case when p_presence = 'recente' then b.derniere end desc nulls last, b.created_at desc, b.id) rang from base b)
  select jsonb_build_object('page', pg, 'page_size', taille, 'total', coalesce(max(total), 0),
    'rows', coalesce(jsonb_agg(jsonb_build_object('id', t.id, 'name', coalesce(t.name, ''), 'slug', coalesce(t.slug, ''), 'owner_id', t.owner_id,
      'owner_email', (select u.email from auth.users u where u.id = t.owner_id), 'created_at', t.created_at, 'plan', t.plan, 'subscription_status', t.subscription_status,
      'order_notification_channel', to_jsonb(t)->>'order_notification_channel', 'derniere_presence', t.derniere) order by t.rang) filter (where t.rang > (pg - 1) * taille and t.rang <= pg * taille), '[]'::jsonb))
    into r from tri t;
  return r;
end $$;
revoke all on function public.tr_admin_restaurants_presence(text, text, text, text, date, date, int, int) from public, anon;
grant execute on function public.tr_admin_restaurants_presence(text, text, text, text, date, date, int, int) to authenticated;
