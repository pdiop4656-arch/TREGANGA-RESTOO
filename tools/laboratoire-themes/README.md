# Laboratoire de thèmes — bancs de test locaux

Aucun de ces outils ne contacte Supabase ni Vercel : tout s'exécute sur une base PostgreSQL **locale et jetable**.

* `socle_local.sql` : reproduit le strict nécessaire de Supabase (rôles `anon`/`authenticated`, `auth.users`, `auth.uid()`)
  et les fonctions TerangaResto déjà en production dont dépend la migration (copiées des migrations appliquées le 30/11).
* `tests_serveur.sql` + `lancer_tests.sh` : 71 tests de sécurité et de fonctionnement des fonctions de la base
  (droits, isolation entre restaurants, Premium, achats, retraits, versions, journal, données métier intactes),
  puis contrôle du script de retour arrière (refus si achats confirmés, sauvegarde préalable, retrait complet).
* `pont_local.sql` + `banc_ui.js` + `lancer_banc_ui.sh` : parcours réels dans un navigateur (Playwright) de
  l'administration, du gestionnaire et de la vitrine publique. Le mode démonstration existant fournit la session
  et les données fictives ; les appels du Laboratoire sont exécutés sur la base locale.
* `resultats/` : sorties des dernières exécutions.

Prérequis : PostgreSQL 16 local (`initdb`/`pg_ctl`, socket `/tmp/pgtl`, port 5499), Playwright et
`@supabase/supabase-js@2.119.2` installés **hors du dépôt** (ne pas ajouter de `package.json` à la racine).
