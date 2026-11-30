-- APPLIQUÉE en production le 30/11/2026 vers 22:57 avec l'autorisation écrite de l'administrateur (message de 22:53).
-- TerangaResto — Permissions des employés appliquées par la base (et plus seulement par l'interface).
-- Avant : tout employé actif pouvait modifier produits, catégories et paramètres généraux du restaurant,
-- même sans la section correspondante. Après :
--   produits    : sections « products », « inventory », « variants » ou « library » ;
--   catégories  : sections « categories », « products » ou « library » ;
--   paramètres généraux (nom, adresse, horaires, livraison, publication, carte) : section « settings » ;
--   identité visuelle (logo, couverture, couleurs) : section « settings » ou « library ».
-- Le propriétaire, le rôle « Administrateur » et l'assistance acceptée (dans son périmètre) ne changent pas.
-- La lecture reste ouverte à tout le personnel du restaurant. Retour arrière : 20261201_permissions_employes_retour.sql
create or replace function public.tr_restaurant_peut_un(r_id uuid, p_sections text[])
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from unnest(p_sections) s where public.tr_restaurant_can(r_id, s));
$$;
revoke all on function public.tr_restaurant_peut_un(uuid, text[]) from public, anon;
grant execute on function public.tr_restaurant_peut_un(uuid, text[]) to authenticated;

drop policy if exists products_staff_write on public.products;
create policy products_staff_read on public.products for select using (public.is_restaurant_staff(restaurant_id));
create policy products_staff_insert on public.products for insert with check (public.tr_restaurant_peut_un(restaurant_id, array['products','inventory','variants','library']));
create policy products_staff_update on public.products for update using (public.tr_restaurant_peut_un(restaurant_id, array['products','inventory','variants','library']))
  with check (public.tr_restaurant_peut_un(restaurant_id, array['products','inventory','variants','library']));
create policy products_staff_delete on public.products for delete using (public.tr_restaurant_peut_un(restaurant_id, array['products','inventory','variants','library']));

drop policy if exists categories_staff_write on public.categories;
create policy categories_staff_read on public.categories for select using (public.is_restaurant_staff(restaurant_id));
create policy categories_staff_insert on public.categories for insert with check (public.tr_restaurant_peut_un(restaurant_id, array['categories','products','library']));
create policy categories_staff_update on public.categories for update using (public.tr_restaurant_peut_un(restaurant_id, array['categories','products','library']))
  with check (public.tr_restaurant_peut_un(restaurant_id, array['categories','products','library']));
create policy categories_staff_delete on public.categories for delete using (public.tr_restaurant_peut_un(restaurant_id, array['categories','products','library']));

create or replace function public.tr_garde_permissions_restaurant()
returns trigger language plpgsql set search_path = public as $$
begin
  if current_user not in ('anon', 'authenticated') then return new; end if;
  if (new.name, new.address, new.city, new.type, new.hours, new.delivery, new.maps_link, new.show_map, new.is_published)
       is distinct from (old.name, old.address, old.city, old.type, old.hours, old.delivery, old.maps_link, old.show_map, old.is_published)
     and not public.tr_restaurant_can(new.id, 'settings') then
    raise exception 'Vous n''avez pas la permission de modifier les paramètres du restaurant.' using errcode = '42501';
  end if;
  if (new.logo_data_url, new.cover_data_url, new.primary_color, new.secondary_color, new.text_color)
       is distinct from (old.logo_data_url, old.cover_data_url, old.primary_color, old.secondary_color, old.text_color)
     and not public.tr_restaurant_peut_un(new.id, array['settings','library']) then
    raise exception 'Vous n''avez pas la permission de modifier l''identité visuelle du restaurant.' using errcode = '42501';
  end if;
  return new;
end $$;
drop trigger if exists tr_garde_permissions_restaurant on public.restaurants;
create trigger tr_garde_permissions_restaurant before update on public.restaurants for each row execute function public.tr_garde_permissions_restaurant();
