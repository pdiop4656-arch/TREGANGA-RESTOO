-- Assistance : un administrateur intervenant dans le gestionnaire d'un restaurant respecte les mêmes règles de canal
-- que le restaurant (il ne peut pas activer un canal bloqué pour la plateforme, ex. WhatsApp).
-- Le contournement réservé à l'administration reste valable hors assistance (aucun usage navigateur actuel).
-- Retour arrière : 20261201_assistance_regles_canaux_retour.sql (remet la condition d'origine).
-- Indicateur booléen (aucune donnée exposée) utilisable par le déclencheur, qui s'exécute avec les droits de l'utilisateur.
create or replace function public.tr_assistance_en_cours(r_id uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select (public.tr_assistance_active(r_id)).id is not null;
$$;
revoke all on function public.tr_assistance_en_cours(uuid) from public, anon;
grant execute on function public.tr_assistance_en_cours(uuid) to authenticated;

do $m$
declare d text; n text;
begin
  d := pg_get_functiondef('public.tr_appliquer_parametres_restaurant()'::regprocedure);
  n := replace(d, 'and not public.tr_est_admin_plateforme() then',
                  'and not (public.tr_est_admin_plateforme() and not public.tr_assistance_en_cours(new.id)) then');
  if n = d then raise exception 'Condition attendue introuvable : migration non appliquée.'; end if;
  execute n;
end $m$;
