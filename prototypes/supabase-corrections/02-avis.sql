-- TEST DU 29/11 (transaction annulée) : la fonction compile sur le schéma réel.
-- PRÉPARÉ, NON EXÉCUTÉ. Avis clients : aujourd'hui, la politique reviews_public_insert autorise
-- n'importe quel visiteur à insérer un avis (non publié) sur tout restaurant visible -> spam possible.
-- Correction : un avis n'est accepté que pour une commande réelle du restaurant, avec le bon
-- téléphone, une seule fois par commande, et reste non publié (modération du restaurateur inchangée).
create or replace function public.submit_public_review(p_restaurant_id uuid, p_order_num text, p_phone text, p_rating int, p_comment text, p_client text default null)
returns uuid language plpgsql security definer set search_path to 'public' as $$
declare o public.orders; new_id uuid;
begin
  if not public.is_restaurant_live(p_restaurant_id) then raise exception 'Restaurant indisponible.' using errcode = '42501'; end if;
  if p_rating is null or p_rating < 1 or p_rating > 5 then raise exception 'Note invalide.' using errcode = '22023'; end if;
  select * into o from public.orders
   where restaurant_id = p_restaurant_id and num = p_order_num
     and regexp_replace(coalesce(phone,''), '\D', '', 'g') = regexp_replace(coalesce(p_phone,''), '\D', '', 'g')
   limit 1;
  if o.id is null then raise exception 'Commande introuvable.' using errcode = 'P0002'; end if;
  if exists (select 1 from public.reviews where order_id = o.id) then raise exception 'Un avis existe déjà pour cette commande.' using errcode = '23505'; end if;
  insert into public.reviews (restaurant_id, order_id, client, rating, comment, is_published)
  values (p_restaurant_id, o.id, left(coalesce(nullif(btrim(p_client),''), o.client, 'Client'), 80), p_rating, left(coalesce(p_comment,''), 1000), false)
  returning id into new_id;
  return new_id;
end $$;
revoke all on function public.submit_public_review(uuid, text, text, int, text, text) from public;
grant execute on function public.submit_public_review(uuid, text, text, int, text, text) to anon, authenticated;

-- À appliquer APRÈS le correctif du site qui appelle submit_public_review au lieu de insert direct :
-- drop policy reviews_public_insert on public.reviews;
-- create policy reviews_staff_insert on public.reviews for insert with check (is_restaurant_staff(restaurant_id));

-- RETOUR ARRIÈRE :
-- create policy reviews_public_insert on public.reviews for insert with check (is_restaurant_live(restaurant_id) or is_restaurant_staff(restaurant_id));
-- drop policy if exists reviews_staff_insert on public.reviews;
-- drop function if exists public.submit_public_review(uuid, text, text, int, text, text);

-- TESTS : avis sur commande existante (OK, non publié) ; second avis même commande (refus) ;
-- mauvais téléphone (refus) ; insert direct anon après suppression de la politique (refus).
