do $m$
declare d text; n text;
begin
  d := pg_get_functiondef('public.tr_appliquer_parametres_restaurant()'::regprocedure);
  n := replace(d, 'and not (public.tr_est_admin_plateforme() and not public.tr_assistance_en_cours(new.id)) then',
                  'and not public.tr_est_admin_plateforme() then');
  if n = d then raise exception 'Condition attendue introuvable.'; end if;
  execute n;
end $m$;
drop function if exists public.tr_assistance_en_cours(uuid);
