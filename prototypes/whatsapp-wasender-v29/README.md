# WhatsApp — version 29 de `send-order-whatsapp-notification` (Wasender conservé)

Statut : **PRÉPARÉE — TESTÉE EN SIMULATION — NON DÉPLOYÉE** (toute invocation renvoie HTTP 402
tant que la restriction Supabase n'est pas levée). La v28 reste en production, intacte.

## Ce qui change par rapport à la v28
| Problème constaté en v28 | v29 |
|---|---|
| `ensure_default` insère `WASENDER_DEFAULT_RECIPIENT` (numéro commun) pour chaque nouveau restaurant | utilise le numéro du restaurant ; sinon `needs_configuration`, aucune insertion |
| erreurs enregistrées « [object Object] » (18 échecs) | `errorText()` extrait le message lisible |
| aucun délai maximal vers Wasender | 15 s (AbortController) |
| notification déclenchée seulement par le navigateur du client | action `process_queue` (pg_cron, secret interne) : commandes < 24 h sans trace d'envoi |
| relances manuelles uniquement, sans limite | 5 tentatives max, attente 1-2-4-8 min ; erreurs définitives non relancées |
| envoi resté « processing » si la fonction s'arrête | repassé en échec après 10 min puis relancé |
| numéro commun utilisé par 3 restaurants | plus jamais attribué ; les 3 destinataires existants restent servis tant que vous n'avez pas validé (`BLOQUER_NUMERO_COMMUN_EXISTANT = false`) |

Inchangé : fournisseur Wasender, texte du message, déduplication `order_notification_deliveries`
(unique commande × destinataire × canal), jeton de commande, contrôle des droits pour `retry`.

## Déploiement (après levée du 402, quotas et sauvegardes vérifiés)
1. Déployer `index.ts` + `logique.ts` sous le même nom, **verify_jwt = false** (chaque action vérifie
   elle-même : jeton de commande / session + droits / secret interne).
2. Envoyer une commande de test sur un restaurant de test ayant son propre numéro.
3. Appliquer la partie B de `01-file-attente.sql` (tâche planifiée conditionnelle).
4. Retour arrière : redéployer la v28 archivée dans `v28-production/index.ts` (copie de la source
   en production le 29/11, version 28, verify_jwt = true) et `select cron.unschedule('tr-whatsapp-file-attente');`.

## Tests
`deno test prototypes/whatsapp-wasender-v29/logique_test.ts` — 7 tests, aucun réseau, aucun envoi.
