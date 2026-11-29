-- PARTIE a) APPLIQUÉE le 29/11 (migration tr_20261129_cron1_cle_publique). Partie b) : décision du propriétaire.
-- PRÉPARÉ, NON EXÉCUTÉ.
-- a) Le cron 1 (rappels d'abonnement) envoie l'en-tête apikey = 'TA_PUBLISHABLE_KEY' (texte fictif).
--    Sans effet tant que la fonction est en verify_jwt=false ; à corriger pour éviter un échec si la
--    passerelle exige un jour une clé valide. La clé « publishable » est publique (déjà dans le site).
select cron.alter_job(1, command := replace((select command from cron.job where jobid = 1), '''TA_PUBLISHABLE_KEY''', '''sb_publishable_l0CDdHRkWwB4diCv2w4nWQ_ATHWFi37'''));
-- Retour arrière : même appel en inversant les deux chaînes.

-- b) Espace disque : cron.job_run_details occupe ~284 Mo physiques pour ~44 000 lignes (le nettoyage
--    à 14 jours fonctionne, mais l'espace n'est que réutilisable). VACUUM FULL le rend au système
--    (base ~380 Mo -> ~100 Mo estimés). Verrou exclusif sur cette seule table pendant quelques
--    secondes : les écritures d'historique cron attendent. Aucune donnée métier touchée.
--    Nécessite votre accord explicite (interdit lors d'une mission précédente).
-- vacuum full cron.job_run_details;
-- Vérification : select pg_size_pretty(pg_total_relation_size('cron.job_run_details')), pg_size_pretty(pg_database_size(current_database()));
