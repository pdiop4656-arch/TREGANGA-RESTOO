# Laboratoire de thèmes : point de restauration et retour arrière

## Point de restauration

| Élément | Valeur |
|---|---|
| Nom | `TERANGARESTO_THEME_LAB_BASELINE_2026-12-14_1320` |
| Commit de référence | `4cb16d2c8857c107b9819f07d7aed87a1fe54af9` |
| Branche de sauvegarde (poussée sur GitHub) | `backup/theme-lab-baseline-2026-12-14_1320` |
| Étiquette Git annotée | `TERANGARESTO_THEME_LAB_BASELINE_2026-12-14_1320`, créée le 2026-12-14 à 13:24:19 UTC (= heure de Dakar). Elle existe **dans le dépôt local seulement** : le proxy de l'environnement de travail refuse l'envoi des étiquettes. La branche de sauvegarde fait foi. |
| Branche d'origine | `parametres/canaux-pilotage` (1 commit d'avance sur `main` `bd8e969`). Arbre de travail propre au moment du point. |
| Branche de travail | `feature/laboratoire-themes` (créée à partir de `4cb16d2`) |
| Base de données (avant Laboratoire) | Sauvegarde dans le schéma privé `sauvegarde_avant_theme_lab` (14/12/2026) : copie de `restaurants`, définitions de toutes les fonctions, déclencheurs et politiques du schéma `public`, empreintes (restaurants, produits, commandes). |
| Production Vercel avant Laboratoire | Déploiement `dpl_ETuAJ64nHQ6kWWmh5cQAe7giQLbe` (commit `bd8e969`, branche `main`) — cible de retour arrière instantané. |

Les secrets (clés, jetons, mots de passe) ne figurent ni dans les branches, ni dans ce document.

## État de production (14/12/2026)

* Migrations Supabase appliquées (projet `nkbvzfdnhsyyjrwwtjfc`) : `sauvegarde_avant_laboratoire_themes_20261214`,
  `laboratoire_themes_1_tables` … `laboratoire_themes_4_gestionnaire_vitrine_droits`, `laboratoire_themes_5_themes_initiaux`, `laboratoire_themes_6_search_path`.
  Texte de référence : `supabase/migrations-appliquees/2026-12-14/`.
* **Phase 1 « administration uniquement »** : `tr_theme_reglages.exposition_restaurants = false`. Ce verrou n'est pas modifiable depuis l'interface ;
  il ne sera levé que par une migration dédiée, sur autorisation explicite du propriétaire.
* **Interrupteur d'urgence** : Administration → Laboratoire de thèmes → Options avancées → « Laboratoire de thèmes actif ».

## Mot-clé « REVIENS »

Quand le propriétaire écrit **REVIENS**, il demande de revenir au point de restauration ci-dessus.
Procédure, dans cet ordre, sans aucun `git reset --hard`, nettoyage destructif ou écrasement :

1. **Sauvegarder l'état actuel** avant toute chose :
   `git switch <branche courante>` puis `git branch sauvegarde/avant-reviens-<AAAAMMJJ_HHMM>` et `git push -u origin sauvegarde/avant-reviens-<AAAAMMJJ_HHMM>`.
   Si des fichiers non validés existent : les valider sur cette branche de sauvegarde (jamais de `git stash drop` ni de `git checkout -- .`).
2. **Préserver les changements indépendants** : lister `git log --oneline 4cb16d2..HEAD` et identifier les commits qui ne
   concernent pas le Laboratoire. Ils resteront sur leur branche ; ils seront réappliqués après coup par `git cherry-pick` si le propriétaire le demande.
3. **Code** : créer une branche de retour à partir du point de référence et la proposer en Pull Request :
   `git switch -c retour/theme-lab-baseline origin/backup/theme-lab-baseline-2026-12-14_1320`.
   Pour retirer seulement le Laboratoire d'une branche qui a continué d'évoluer, préférer `git revert <commits du Laboratoire>` (historique conservé).
4. **Base de données** — vérifier avant tout :
   * la migration du Laboratoire **est appliquée en production** depuis le 14/12/2026. D'abord couper l'interrupteur d'urgence (sans perte) ;
     si un retrait complet est décidé, lire les conséquences ci-dessous, puis exécuter
     `supabase/migrations-preparees/20261214_laboratoire_themes_retour.sql`. Ce script :
     - copie d'abord toutes les tables du Laboratoire dans le schéma `sauvegarde_theme_lab` (copies horodatées) ;
     - **refuse de continuer** si des achats de thèmes confirmés existent, sauf décision explicite du propriétaire
       (`set tr.forcer_retour_theme_lab = 'oui';` dans la même session) ;
     - retire le déclencheur ajouté sur `restaurants`, les fonctions et les tables du Laboratoire, et rien d'autre.
     Aucune table ni donnée antérieure au Laboratoire n'est touchée (restaurants, produits, commandes, paiements, abonnements).
5. **Déploiement** : revenir au déploiement de production précédent `dpl_ETuAJ64nHQ6kWWmh5cQAe7giQLbe` depuis Vercel (« Instant Rollback »),
   puis aligner `main` par un `git revert` des commits du Laboratoire (jamais de réécriture de l'historique). Le code d'avant fonctionne sans
   problème avec la base qui contient le Laboratoire (tables et fonctions simplement inutilisées).
6. Consigner le retour dans ce document (date, auteur, commit obtenu).

### Conséquences d'un retour arrière (si la migration a été appliquée)

* Les sites publics reviennent à l'apparence classique (le moteur côté navigateur ignore l'absence des fonctions).
* La rubrique « Thèmes et personnalisation » disparaît pour les gestionnaires ; l'entrée « Laboratoire de thèmes » de l'administration affiche « Migration non appliquée ».
* Les thèmes, versions, achats, affectations et événements ne sont plus en service mais restent copiés dans `sauvegarde_theme_lab`.
* Le journal de la plateforme (`tr_journal_plateforme`) conserve toutes ses lignes.

## Retour arrière partiel (sans tout annuler)

| Besoin | Action réversible |
|---|---|
| Geler tout le Laboratoire (lecture seule, aucun thème appliqué nulle part) | Options avancées → décocher « Laboratoire de thèmes actif ». Réversible, rien n'est supprimé. |
| Couper la rubrique des gestionnaires | Administration → Laboratoire → Options avancées → décocher « Activer Thèmes et personnalisation » (rien n'est supprimé). |
| Remettre tous les sites en apparence classique | Options avancées → décocher « Application aux sites publics ». |
| Un thème pose problème | Publications → « Suspension d'urgence » (motif obligatoire, restaurants concernés indiqués, journalisé, réversible par « Réactiver »). |
| Une nouvelle version pose problème | Restaurants et utilisations → fiche du restaurant → « Appliquer cette version » (version précédente). |
| Code seulement | `git revert` des commits du Laboratoire sur la branche concernée. |

## Fichiers du Laboratoire

* Base : `supabase/migrations-appliquees/2026-12-14/20261214_laboratoire_themes.sql`, `…_amorce.sql` (7 thèmes initiaux en test), `…_retour.sql`.
* Navigateur : `assets/js/commun/16-themes-moteur.js`, `assets/js/gestionnaire/16-themes-gestionnaire.js`, `assets/js/admin/22-laboratoire-themes.js`.
* Points d'accroche (modifications ciblées d'une à trois lignes) : `commun/02-session-donnees.js` (entrée de menu admin, icône, données de démonstration de l'aperçu),
  `admin/02-session-donnees.js` (aiguillage), `commun/06-etat-application.js` (visibilité de la rubrique), `commun/10-navigation-domaines.js` (menu),
  `partage/10-navigation-domaines.js` (adresse `?page=themes`), `gestionnaire/10-navigation-domaines.js` (rendu), `commun/09-vitrine.js` (application du thème, blocage des commandes en prévisualisation),
  `assets/js/chargeur.js` et `index.html` (empreintes de cache).
* Tests : `tools/laboratoire-themes/` (base locale jetable ; aucune connexion distante).
