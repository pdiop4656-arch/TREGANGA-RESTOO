-- APPLIQUÉE le 29/11/2026 sur nkbvzfdnhsyyjrwwtjfc (migration tr_20261129_commande_idempotente).
-- Additive : save_public_order est inchangée et reste utilisée par la production actuelle.
-- Testée dans une transaction annulée : même identifiant -> même commande ; identifiant
-- différent -> nouvelle commande ; identifiant invalide -> refus 22023 ; 0 ligne résiduelle.
-- Retour arrière :
--   drop function public.save_public_order_idem(uuid,jsonb,text);
--   drop index if exists public.orders_client_request_uniq;
--   alter table public.orders drop column if exists client_request_id;
alter table public.orders add column if not exists client_request_id text;
create unique index if not exists orders_client_request_uniq
  on public.orders (restaurant_id, client_request_id) where client_request_id is not null;

create or replace function public.save_public_order_idem(p_restaurant_id uuid, p_order jsonb, p_client_request_id text)
returns public.orders
language plpgsql security definer set search_path = public
as $$
declare
  existing public.orders;
  created public.orders;
  rid text := nullif(btrim(coalesce(p_client_request_id,'')), '');
begin
  if rid is null or rid !~ '^[A-Za-z0-9_-]{16,64}$' then
    raise exception 'Identifiant de requête invalide.' using errcode = '22023';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(p_restaurant_id::text || ':' || rid, 0));
  select * into existing from public.orders
   where restaurant_id = p_restaurant_id and client_request_id = rid limit 1;
  if found then
    return existing;
  end if;
  created := public.save_public_order(p_restaurant_id, p_order);
  update public.orders set client_request_id = rid where id = created.id
  returning * into created;
  return created;
end;
$$;
revoke all on function public.save_public_order_idem(uuid,jsonb,text) from public;
grant execute on function public.save_public_order_idem(uuid,jsonb,text) to anon, authenticated;
