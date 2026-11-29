-- TEST DU 29/11 (transaction annulée, via save_public_order sur un produit réel à stock 20) :
-- qty 21 refusée « Stock insuffisant… (20 disponible(s)) » ; qty 1 acceptée, stock 20 -> 19 ;
-- 0 ligne résiduelle, déclencheur absent après annulation. Clé des articles vérifiée : productId.
-- À appliquer après fusion (la production actuelle confirme la commande avant la réponse serveur).
-- PRÉPARÉ, NON EXÉCUTÉ. Stocks : aujourd'hui une commande est acceptée même si le stock est
-- insuffisant ; le déclencheur apply_order_stock_decrement ramène simplement le stock à 0 (survente).
-- Correction : contrôle AVANT insertion, avec verrou de ligne, dans la même transaction que la
-- décrémentation existante (inchangée). Les produits sans stock suivi (stock null) ne sont pas concernés.
create or replace function public.check_order_stock()
returns trigger language plpgsql security definer set search_path to 'public' as $$
declare item jsonb; pid uuid; qty int; dispo int; nom text;
begin
  for item in select * from jsonb_array_elements(coalesce(new.items,'[]'::jsonb)) loop
    begin pid := (item->>'productId')::uuid; exception when others then pid := null; end;
    qty := coalesce((item->>'qty')::int, 0);
    if pid is not null and qty > 0 then
      select stock, name into dispo, nom from public.products
       where id = pid and restaurant_id = new.restaurant_id for update;
      if dispo is not null and dispo < qty then
        raise exception 'Stock insuffisant pour « % » (% disponible(s)).', nom, dispo using errcode = 'P0001';
      end if;
    end if;
  end loop;
  return new;
end $$;
revoke all on function public.check_order_stock() from public, anon, authenticated;
create trigger trg_order_stock_check before insert on public.orders
  for each row execute function public.check_order_stock();

-- RETOUR ARRIÈRE :
-- drop trigger if exists trg_order_stock_check on public.orders;
-- drop function if exists public.check_order_stock();

-- TESTS : commande qty <= stock (OK, stock décrémenté) ; qty > stock (refus, message affiché par
-- la vitrine via submitOrder) ; deux commandes simultanées sur le dernier article (une seule acceptée) ;
-- produit stock null (toujours accepté) ; caisse (POS) : même contrôle.
