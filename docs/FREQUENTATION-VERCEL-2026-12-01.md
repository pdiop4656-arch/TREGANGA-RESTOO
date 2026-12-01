# Statistiques de fréquentation dans la Vue d'ensemble — 01/12/2026

## Architecture
| Élément | Rôle | Ressource consommée |
|---|---|---|
| `index.html` (bloc « Mesure d'audience ») | Charge le script Vercel Web Analytics (sans cookie). Filtre `beforeSend` : **une page vue par chargement**, réécrite en `/site`, `/menu` ou `/demo` ; jamais comptés : administration, gestionnaire, personnes connectées sur l'accueil, URL `*.vercel.app`, local. Ni le slug du restaurant ni les paramètres d'URL ne sont transmis. | 1 événement Web Analytics par visite (Hobby : 50 000/mois inclus, pause sans facture au-delà) |
| `api/admin-frequentation.js` (fonction Vercel) | Vérifie l'administrateur (1 lecture SQL agrégée), lit Vercel Web Analytics avec `VERCEL_ANALYTICS_TOKEN` (variable Sensitive, serveur uniquement), cache mémoire 1 h, « Actualiser » limité à 1 lecture / 5 min | 1 appel de fonction par ouverture de la Vue d'ensemble (au plus 1 par heure grâce au cache navigateur) |
| `assets/js/admin/21-frequentation.js` | Tableaux et graphique ; cache `sessionStorage` 1 h ; aucun rafraîchissement automatique | — |
| `tr_admin_frequentation_inscriptions()` (Supabase) | Seule modification Supabase : fonction SQL en **lecture seule**, réservée aux administrateurs, renvoyant les inscriptions de comptes (auth.users) et de restaurants par mois. Indispensable : auth.users n'est lisible que côté base. | 1 requête légère par ouverture ; aucune table, aucune écriture, aucune visite enregistrée |

## Indicateurs
- Visites aujourd'hui, hier, du mois, de l'année (marquée « partielle » si des jours ont expiré chez Vercel), par jour (graphique + 14 derniers jours), répartition site / menus / démo.
- Visiteurs uniques **estimés** (somme des visiteurs distincts par jour : une personne revenue plusieurs jours compte plusieurs fois).
- Utilisateurs réellement identifiés : comptes Supabase Auth.
- Restaurants enregistrés et inscriptions mensuelles : comptes (dates réelles de création des comptes existants) ; restaurants (historique **incomplet** : les restaurants supprimés n'apparaissent plus).
- Début de la collecte : date d'activation Vercel + mise en ligne du script (01/12/2026). Aucune donnée antérieure.

## Limites de l'offre gratuite Vercel (Hobby)
- 50 000 événements / mois, collecte en pause au-delà (pas de facture).
- 1 mois de données conservées : l'« année » n'est complète que tant que la fenêtre la couvre.
- Si l'équipe passe en **Vercel Pro**, les événements Web Analytics deviennent **facturés à l'usage** (0,03 $ / 1 000) : à surveiller ou désactiver avant le passage.

## Retour arrière
1. Front + fonction : `git revert <commit>` puis push sur `main` (ou « Instant Rollback » Vercel vers le déploiement précédent `dpl_J313aD8prKBkHnU9sewBMBzL7sb2`).
2. Base : exécuter `supabase/migrations-preparees/20261201_frequentation_inscriptions_retour.sql (la migration appliquée est dans migrations-appliquees/2026-12-01/)` (supprime uniquement la fonction de lecture).
3. Vercel : supprimer la variable `VERCEL_ANALYTICS_TOKEN`, révoquer la clé dans Account Settings → Tokens, désactiver Web Analytics (onglet Analytics) si souhaité.

## Tests
- `node tools/frequentation/test_mesure.js` — 13 contrôles du filtre de mesure.
- `node tools/frequentation/test_api.js` — 13 contrôles de la fonction (accès, cache, clé jamais renvoyée).
- `node tools/frequentation/test_affichage.js` — 13 contrôles de l'affichage (aucune valeur inventée).
- SQL : fonction testée dans une transaction annulée (admin : données ; non-admin : 42501 ; anonyme : refusé).

---

## Version 2 — section « Statistiques et fréquentation » (01/12/2026)

### Ce qui change
- **Administration** : nouvelle section « Statistiques et fréquentation » (menu de gauche, 2e entrée), et un résumé avec un bouton d'accès dans la Vue d'ensemble.
  - Filtres : aujourd'hui, hier, 7 et 30 derniers jours, cette semaine (à partir du lundi), mois en cours, mois précédent, cette année, année précédente, période personnalisée (366 jours au plus).
  - Comparaison : avec la période précédente, avec la même période l'année précédente, ou aucune.
  - Repères : visites d'aujourd'hui, d'hier, de la semaine, du mois et de l'année, et moyenne quotidienne du mois.
  - Contenu : graphique d'évolution site / menus / démo, tableau quotidien (mensuel au-delà de 62 jours), pages et domaines les plus consultés, référents, pays, appareils, navigateurs et systèmes.
  - Plateforme : inscriptions par jour, mois et année ; comptes et restaurants sont comptés séparément.
  - Pied de page : quota Hobby, méthode et limites.
  - Export CSV construit dans le navigateur, sans aucun stockage.
- **Mesure** (`index.html`) : le chemin envoyé à Vercel encode la catégorie, le domaine et l'identifiant public du restaurant : `/site/<domaine>`, `/menu/<domaine>[/<restaurant>]`, `/demo/<domaine>`. Les anciens chemins `/site`, `/menu` et `/demo` restent pris en compte (les filtres utilisent `startswith`).
- **API** (`api/admin-frequentation.js`) :
  - paramètres `debut`, `fin`, `comparer` et `actualiser` ;
  - par chargement non mis en cache, environ 20 lectures Vercel en parallèle (comptages, séries quotidiennes par catégorie, dimensions) ;
  - cache serveur d'une heure par période ; relecture forcée au plus toutes les 5 minutes ; cache d'une heure dans l'onglet.
- **Supabase** : `tr_admin_frequentation_inscriptions` passe en v2 et ajoute `par_jour` pour les comptes et les restaurants. Elle reste en lecture seule, n'expose que des agrégats et reste réservée aux administrateurs.
  - Fichier appliqué : `supabase/migrations-appliquees/2026-12-01/20261201_frequentation_inscriptions_v2.sql`.
  - Retour arrière (rétablit la v1) : `supabase/migrations-preparees/20261201_frequentation_inscriptions_v2_retour.sql`.

### Contraintes Vercel vérifiées sur l'API réelle
- **Fenêtre Hobby** : l'API refuse toute requête qui remonte au-delà des **31 derniers jours** (« the hobby plan only grants access to the latest 31 days of data »).
  - Les jours plus anciens sont affichés « non mesurés » (valeur `null`, jamais 0).
  - Les mois et années plus anciens ne sont donc pas consultables en offre Hobby.
- **Arrondi de `until`** :
  - avec une date seule, un comptage ou un regroupement par jour couvre la journée entière ;
  - un regroupement par dimension arrondit à l'heure : il reçoit donc des bornes horodatées (`T00:00:00.000Z` → `T23:59:59.999Z`).
- **Filtre** `startswith(requestPath,'/menu')` : accepté par l'API.
- **Comparaison** : elle n'est calculée que si les deux périodes sont entièrement mesurées ; sinon elle est signalée comme impossible.

### Tests
- `node tools/frequentation/test_api.js` : 28 contrôles.
- `node tools/frequentation/test_mesure.js` : 14 contrôles.
- `node tools/frequentation/test_affichage.js` : 24 contrôles.
- Banc navigateur (Chrome sans interface) : console d'administration en démonstration servie localement ; réponse d'API produite par le vrai code serveur avec Vercel simulé.
  - Points vérifiés : section, filtres, comparaison, export CSV, affichage mobile, Vue d'ensemble et ouverture de toutes les autres sections.
- En mode démonstration, la section n'appelle pas l'API et n'invente aucun chiffre.

### Retour arrière v2
1. Revenir au commit précédent dans Git, ou promouvoir l'ancien déploiement dans Vercel.
2. Exécuter `20261201_frequentation_inscriptions_v2_retour.sql`. Ce n'est pas obligatoire : la v2 est compatible avec l'ancien affichage.

### Complément v2.1 (01/12/2026, 17:45 UTC)
- **Démonstration** : sur terangaresto.com, la démo est désactivée (voir `chargeur.js`) ; elle n'existe que sur les prévisualisations Vercel du projet.
  - Le bloc de mesure compte donc `/demo/<vitrine|gestionnaire|admin>` uniquement sur ces prévisualisations, et seulement quand une démo est active (environnement `preview` chez Vercel).
  - Un `?demo` sur le domaine de production est compté comme le site.
- **Filtres de l'API** :
  - public = `environment eq 'production' or (environment eq 'preview' and startswith(requestPath,'/demo'))` ;
  - quota = tous les environnements.
  - Ces filtres composés ont été acceptés par l'API réelle et vérifiés sur des données réelles.
- **Regroupement** au choix : jour, semaine (à partir du lundi), mois, année ou automatique. Les visiteurs uniques ne sont jamais additionnés au-delà du jour.
- **Collecte vérifiée de bout en bout le 01/12 à 17:38 UTC** :
  - le chargement de www.terangaresto.com dans un vrai navigateur, sans session, a émis `POST /_vercel/insights/view` ;
  - l'API Vercel restitue `/site/www.terangaresto.com` : 2 pages vues, 1 visiteur, appareil desktop ;
  - `?admin=1` n'a émis aucun événement.
  - Ces 2 pages vues sont mes visites de contrôle.

### Validation finale en production (01/12/2026, 18:05 UTC)
- **Clé `VERCEL_ANALYTICS_TOKEN`** : ajoutée en Production avec le type « Sensitive ».
  - Une première clé, saisie par erreur dans le champ « nom » de la variable, a été révoquée et remplacée.
  - Redéploiement : `dpl_ETuAJ64nHQ6kWWmh5cQAe7giQLbe` (READY).
- **Section ouverte avec la session administrateur réelle** : état `ok`, données lues sur l'API Vercel à 18:04 UTC.
  - Visites : 3 = 2 « site » (`/site/www.terangaresto.com`) + 1 « démo » (`/demo/vitrine`) + 0 « menus ».
  - Provenance : 1 visiteur, desktop, Chrome, Sénégal.
  - Concordance exacte avec `count_pageviews` côté Vercel (3 pages vues, 1 visiteur).
- **Préréglages contrôlés** : aujourd'hui, hier, 30 jours, semaine, mois, mois précédent, année, année précédente et période personnalisée.
  - Pour chaque préréglage, la somme de la série quotidienne est égale au total.
  - Les jours avant la collecte sont « non mesurés », et aucun « NaN » ni « undefined » n'apparaît.
- **Export CSV** : jour mesuré `2026-12-01;oui;3;2;0;1;1;0;0` ; jour antérieur à la collecte laissé vide pour les visites.
- **Administration** : l'ouvrir n'a ajouté aucune visite chez Vercel (toujours 3).
- **Vue d'ensemble** : fonctionne et affiche le résumé.
- **Erreurs** : aucune erreur d'exécution sur Vercel.
- Les 3 visites du jour sont mes visites de contrôle.
