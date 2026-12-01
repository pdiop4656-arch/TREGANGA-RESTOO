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
1. Front + fonction : `git revert <commit>` puis push sur `main` (ou « Instant Rollback » Vercel vers le déploiement précédent `dpl_CnpoZQqiFdhESooLpw1dMTwKkJa3`).
2. Base : exécuter `supabase/migrations-preparees/20261201_frequentation_inscriptions_retour.sql (la migration appliquée est dans migrations-appliquees/2026-12-01/)` (supprime uniquement la fonction de lecture).
3. Vercel : supprimer la variable `VERCEL_ANALYTICS_TOKEN`, révoquer la clé dans Account Settings → Tokens, désactiver Web Analytics (onglet Analytics) si souhaité.

## Tests
- `node tools/frequentation/test_mesure.js` — 13 contrôles du filtre de mesure.
- `node tools/frequentation/test_api.js` — 13 contrôles de la fonction (accès, cache, clé jamais renvoyée).
- `node tools/frequentation/test_affichage.js` — 13 contrôles de l'affichage (aucune valeur inventée).
- SQL : fonction testée dans une transaction annulée (admin : données ; non-admin : 42501 ; anonyme : refusé).
