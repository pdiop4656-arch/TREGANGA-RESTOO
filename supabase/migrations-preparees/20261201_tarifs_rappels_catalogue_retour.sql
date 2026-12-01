-- Retour arrière exact de 20261201_tarifs_rappels_catalogue.sql (contrôle par empreintes md5).
begin;
update public.tr_types_email
   set variables = (select coalesce(jsonb_agg(e order by o), '[]'::jsonb)
                      from jsonb_array_elements(variables) with ordinality x(e, o)
                     where e->>'cle' not in ('prix_starter','prix_premium')
                       and not (type = 'abonnement_expire' and e->>'cle' = 'montant'))
 where type in ('abonnement_j5','abonnement_j3','abonnement_j1','abonnement_expire');
update public.tr_types_email t
   set variables = (select jsonb_agg(case when e->>'cle' = 'montant' then jsonb_set(e, '{exemple}', '"7 000 FCFA"') else e end order by o)
                      from jsonb_array_elements(t.variables) with ordinality x(e, o))
 where t.type in ('abonnement_j5','abonnement_j3','abonnement_j1','paiement_confirme','paiement_echec');
do $$ declare attendu jsonb := '{"abonnement_j5":"7df8ea4387ec45662d00c0ea5a12df2b","abonnement_j3":"d8877e84885b5fc230774ea04c923de6","abonnement_j1":"05ebc26435907b654f6ee916450a0d2b","abonnement_expire":"5f9c7a34294ae0e6c760e8d7f3128a85","paiement_confirme":"70d4507c9159da59204a49a6714602c0","paiement_echec":"458f82f8794ed09cb9c0466b3f3a49ef"}';
  r record;
begin
  for r in select type, md5(variables::text) h from public.tr_types_email where attendu ? type loop
    if r.h <> attendu->>r.type then raise exception 'Empreinte inattendue pour % : %', r.type, r.h; end if;
  end loop;
end $$;
commit;
