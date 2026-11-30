-- APPLIQUÉ le 30/11 à ~20:55 (correctif urgent).
-- Le déclencheur tr_appliquer_parametres_restaurant s'exécute avec les droits de l'utilisateur connecté et appelle
-- ces deux fonctions. Sans ce droit, toute modification d'un restaurant depuis le gestionnaire échouait (erreur 42501
-- « permission denied for function tr_fonction_valeur_imposee », relevée dans les journaux depuis 18:28).
-- Ces fonctions ne renvoient que des règles publiques de la plateforme.
grant execute on function public.tr_fonction_valeur_imposee(text) to authenticated;
grant execute on function public.tr_canal_par_defaut() to authenticated;
-- Retour arrière : revoke execute on function public.tr_fonction_valeur_imposee(text), public.tr_canal_par_defaut() from authenticated;
