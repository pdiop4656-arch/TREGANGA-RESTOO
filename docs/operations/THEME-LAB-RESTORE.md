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
| Base de données | **Aucune migration appliquée** par ce chantier. La base de production n'a pas été modifiée. |
| Production Vercel | Non modifiée. Aucun déploiement en production, aucun changement de domaine ni de DNS. |

Les secrets (clés, jetons, mots de passe) ne figurent ni dans les branches, ni dans ce document.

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
   * si la migration `20261214_laboratoire_themes.sql` **n'a pas été appliquée** (cas actuel) : rien à faire ;
   * si elle a été appliquée : lire les conséquences ci-dessous, puis exécuter
     `supabase/migrations-preparees/20261214_laboratoire_themes_retour.sql`. Ce script :
     - copie d'abord toutes les tables du Laboratoire dans le schéma `sauvegarde_theme_lab` (copies horodatées) ;
     - **refuse de continuer** si des achats de thèmes confirmés existent, sauf décision explicite du propriétaire
       (`set tr.forcer_retour_theme_lab = 'oui';` dans la même session) ;
     - retire le déclencheur ajouté sur `restaurants`, les fonctions et les tables du Laboratoire, et rien d'autre.
     Aucune table ni donnée antérieure au Laboratoire n'est touchée (restaurants, produits, commandes, paiements, abonnements).
5. **Déploiement** : la production n'a jamais reçu le Laboratoire. Si une version contenant le Laboratoire a été promue plus tard,
   revenir au déploiement précédent depuis Vercel (« Instant Rollback ») **après validation du propriétaire**.
6. Consigner le retour dans ce document (date, auteur, commit obtenu).

### Conséquences d'un retour arrière (si la migration a été appliquée)

* Les sites publics reviennent à l'apparence classique (le moteur côté navigateur ignore l'absence des fonctions).
* La rubrique « Thèmes et personnalisation » disparaît pour les gestionnaires ; l'entrée « Laboratoire de thèmes » de l'administration affiche « Migration non appliquée ».
* Les thèmes, versions, achats, affectations et événements ne sont plus en service mais restent copiés dans `sauvegarde_theme_lab`.
* Le journal de la plateforme (`tr_journal_plateforme`) conserve toutes ses lignes.

## Retour arrière partiel (sans tout annuler)

| Besoin | Action réversible |
|---|---|
| Couper la rubrique des gestionnaires | Administration → Laboratoire → Options avancées → décocher « Activer Thèmes et personnalisation » (rien n'est supprimé). |
| Remettre tous les sites en apparence classique | Options avancées → décocher « Application aux sites publics ». |
| Un thème pose problème | Publications → « Suspension d'urgence » (motif obligatoire, restaurants concernés indiqués, journalisé, réversible par « Réactiver »). |
| Une nouvelle version pose problème | Restaurants et utilisations → fiche du restaurant → « Appliquer cette version » (version précédente). |
| Code seulement | `git revert` des commits du Laboratoire sur la branche concernée. |

## Fichiers du Laboratoire

* Base : `supabase/migrations-preparees/20261214_laboratoire_themes.sql`, `…_amorce.sql` (7 thèmes initiaux en test), `…_retour.sql`.
* Navigateur : `assets/js/commun/16-themes-moteur.js`, `assets/js/gestionnaire/16-themes-gestionnaire.js`, `assets/js/admin/22-laboratoire-themes.js`.
* Points d'accroche (modifications ciblées d'une à trois lignes) : `commun/02-session-donnees.js` (entrée de menu admin, icône, données de démonstration de l'aperçu),
  `admin/02-session-donnees.js` (aiguillage), `commun/06-etat-application.js` (visibilité de la rubrique), `commun/10-navigation-domaines.js` (menu),
  `partage/10-navigation-domaines.js` (adresse `?page=themes`), `gestionnaire/10-navigation-domaines.js` (rendu), `commun/09-vitrine.js` (application du thème, blocage des commandes en prévisualisation),
  `assets/js/chargeur.js` et `index.html` (empreintes de cache).
* Tests : `tools/laboratoire-themes/` (base locale jetable ; aucune connexion distante).
