# Corrections Supabase préparées — NON EXÉCUTÉES

Rien ici n'a été appliqué à la base. Toutes ces corrections attendent la levée de la restriction
HTTP 402 et votre accord explicite. Ordre recommandé : 1 → 6.

| # | Problème | Solution | Fichier / fonction | Risque | Retour arrière | Tests nécessaires |
|---|---|---|---|---|---|---|
| 1 | Le rôle `anon` lit les 38 colonnes de `restaurants`, dont `owner_id`, les e-mails de réception et l'empreinte du code de vérification | Droits par colonne pour `anon` (30 colonnes d'affichage) ; retrait de TRUNCATE/TRIGGER/REFERENCES. **Le site est déjà prêt** (branche) : un visiteur sans session ne demande plus ces colonnes | `01-colonnes-publiques.sql` ; `assets/js/commun/02-session-donnees.js` (`publicRestaurantPrivateColumns`) | Faible si le site de la branche est en ligne avant le SQL ; sinon la vitrine échouerait (42501) | `grant select on public.restaurants to anon` | Vitrine (slug, sous-domaine, domaine personnalisé), gestionnaire, refus de `owner_id` en anon |
| 2 | Tout visiteur peut créer un avis sur n'importe quel restaurant visible (spam) | RPC `submit_public_review` : commande réelle du restaurant + même téléphone + un avis par commande, toujours non publié ; puis retrait de la politique d'insertion publique | `02-avis.sql` ; site : `submitReview` (09-vitrine.js) à faire appeler la RPC | Moyen : le parcours d'avis doit passer par la RPC avant le retrait de la politique | Recréer `reviews_public_insert`, supprimer la RPC | Avis valide, doublon, mauvais téléphone, insert direct refusé |
| 3 | Survente : la commande est acceptée même sans stock ; le déclencheur remet le stock à 0 | Déclencheur `BEFORE INSERT` avec verrou de ligne qui refuse une quantité supérieure au stock suivi | `03-stock.sql` | Moyen : la vitrine affiche la commande avant la réponse du serveur ; il faudra adapter le message de `submitOrder` en cas de refus | `drop trigger trg_order_stock_check` | Stock suffisant / insuffisant, deux commandes simultanées, produit sans stock suivi, caisse |
| 4 | Double renouvellement de domaine possible : un appel répété au statut `paid` peut relancer `renewDomain` (NameSilo, payant) | Dans `confirmation-paiement-domaines` : « réserver » la commande par une mise à jour conditionnelle (`update domain_orders set status='renewing' where id=… and status='paid' returning *`) et n'appeler NameSilo que si une ligne est renvoyée ; statut final `renewed` / `failed` | Edge Function `confirmation-paiement-domaines` v47 | Élevé (achat réel) : à tester sur une commande de test sans appel NameSilo réel | Redéployer la v47 (source à exporter avant) | Deux confirmations simultanées → un seul renouvellement ; webhook rejoué → aucun |
| 5 | Cron 1 : en-tête `apikey` fictif `TA_PUBLISHABLE_KEY` ; 284 Mo d'historique cron non rendus au système | `cron.alter_job` avec la clé publique ; `VACUUM FULL cron.job_run_details` (avec votre accord) | `04-cron.sql` | Faible ; VACUUM FULL : verrou de quelques secondes sur l'historique cron | Inverser l'`alter_job` ; le VACUUM n'a rien à annuler | Exécution suivante du cron 1 réussie ; taille de la base |
| 6 | Egress : logos et couvertures en base64 (1,1 Mo en moyenne par vitrine) | Migration vers Storage avec sauvegarde et vérification | `../migration-images/` | Faible : originaux sauvegardés, remplacement seulement si la valeur n'a pas changé | `migrer-images.mjs --rollback` | Voir `../migration-images/README.md` |

## Optimisations de requêtes préparées (site, non appliquées)

| Requête | Constat | Proposition | Précaution |
|---|---|---|---|
| `loadRestaurantSecondaryData` : `orders.select('*')` sans limite | Toutes les commandes à chaque ouverture du gestionnaire | Colonnes explicites + 200 dernières commandes, « Charger plus » | Les statistiques et la comptabilité calculent sur `DEMO_ORDERS` en mémoire : prévoir une RPC d'agrégats avant de paginer |
| `loadRestaurantCore` : `restaurants.select('*')` | Logo et couverture base64 transférés à chaque ouverture | Après migration des images : plus de gain à attendre (URL courtes) | Aucune |
| `reviews.select('*')` (vitrine et gestionnaire) | Petit volume | `limit(50)` côté vitrine | Le bouton « voir plus » des avis |
| Résolution des domaines personnalisés : `select('id,slug,social')` | `social` complet ; 2 domaines actifs, ~0,6 Ko : gain négligeable | `custom_domain:social->>custom_domain` | Aucune |
