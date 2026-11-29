# Autres migrations appliquées le 29/11/2026

- `tr_20261129_cron1_cle_publique` : la tâche planifiée n°1 (rappels d'abonnement) envoyait la
  chaîne fictive `TA_PUBLISHABLE_KEY` comme apikey ; remplacée par la clé publishable du projet.
  Retour arrière : remplacement inverse dans `cron.job.command` (jobid 1).
- `tr_20261129_bucket_restaurant_media` : compartiment public `restaurant-media` (2 Mo, webp/jpeg/png),
  politiques d'insertion/mise à jour réservées au personnel du restaurant
  (`<restaurant_id>/…` + `is_restaurant_staff`), aucune politique de suppression ;
  table `tr_media_migration_backup` (RLS, aucun accès anon/authenticated).
  Retour arrière : supprimer les deux politiques, la table, puis le compartiment s'il est vide.
