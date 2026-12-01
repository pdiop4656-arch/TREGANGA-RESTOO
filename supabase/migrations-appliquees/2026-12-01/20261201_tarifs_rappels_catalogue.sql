-- Catalogue des variables d'e-mails (tr_types_email) : exemples de montant alignés sur les tarifs réels.
-- Ne touche ni aux modèles, ni aux abonnements, ni aux paiements. Retour : 20261201_tarifs_rappels_catalogue_retour.sql
-- Empreintes AVANT (md5(variables::text)) :
--   abonnement_j5 7df8ea4387ec45662d00c0ea5a12df2b · abonnement_j3 d8877e84885b5fc230774ea04c923de6
--   abonnement_j1 05ebc26435907b654f6ee916450a0d2b · abonnement_expire 5f9c7a34294ae0e6c760e8d7f3128a85
--   paiement_confirme 70d4507c9159da59204a49a6714602c0 · paiement_echec 458f82f8794ed09cb9c0466b3f3a49ef
begin;
-- 1. Exemple « 7 000 FCFA » -> montant réellement envoyé par clever-subscription-reminders v81
update public.tr_types_email t
   set variables = (select jsonb_agg(case when e->>'cle' = 'montant'
                                      then jsonb_set(e, '{exemple}', to_jsonb(case when t.type = 'paiement_confirme' or t.type = 'paiement_echec'
                                                                                    then '8 000 FCFA' else '8 000 FCFA / mois' end))
                                      else e end order by o)
                      from jsonb_array_elements(t.variables) with ordinality x(e, o))
 where t.type in ('abonnement_j5','abonnement_j3','abonnement_j1','paiement_confirme','paiement_echec')
   and t.variables @> '[{"cle":"montant","exemple":"7 000 FCFA"}]';
-- 2. Variables déjà fournies par la v81 aux rappels, rendues visibles dans l'éditeur de modèles
update public.tr_types_email
   set variables = variables
     || case when type = 'abonnement_expire' then '[{"cle":"montant","libelle":"Montant du forfait","exemple":"4 000 FCFA / mois"}]'::jsonb else '[]'::jsonb end
     || '[{"cle":"prix_starter","libelle":"Tarif Starter","exemple":"4 000 FCFA / mois"},{"cle":"prix_premium","libelle":"Tarif Premium","exemple":"8 000 FCFA / mois"}]'::jsonb
 where type in ('abonnement_j5','abonnement_j3','abonnement_j1','abonnement_expire')
   and not variables @> '[{"cle":"prix_starter"}]';
do $$ begin
  if exists (select 1 from public.tr_types_email where variables::text ~ '[37] 000 FCFA') then
    raise exception 'Un ancien tarif reste dans le catalogue';
  end if;
end $$;
commit;
