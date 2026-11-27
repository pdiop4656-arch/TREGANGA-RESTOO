# Prototype — notifications de commande par l'API WhatsApp officielle (Meta Cloud API)

**Statut : prototype testé localement, NON déployé.** Wasender reste en service. Rien n'est branché
sur la production.

## Ce que fait le prototype

- Même logique que `send-order-whatsapp-notification` v28 : jeton de commande + identifiant du
  restaurant obligatoires, destinataires lus dans `restaurant_order_whatsapp_recipients`
  (1 numéro, ou 3 pour un abonnement Premium actif), déduplication par
  `order_notification_deliveries` (contrainte d'unicité commande × destinataire), échecs
  enregistrés et relançables par le restaurateur.
- Fournisseur choisi par `WHATSAPP_PROVIDER` : `wasender` (défaut, comportement actuel) ou `meta`.
- Webhook Meta (`?webhook`) : vérification d'abonnement et statuts signés
  (`X-Hub-Signature-256`). Un statut `failed` remet l'envoi en échec pour qu'il soit relançable.
- Destinataire par défaut : `WHATSAPP_DEFAULT_RECIPIENT_MODE` = `platform` (actuel),
  `restaurant_phone` (numéro du restaurant) ou `none` (le restaurateur saisit son numéro).
  Cela corrige le numéro commun `WASENDER_DEFAULT_RECIPIENT` attribué à chaque nouveau restaurant.

Tests : `deno test prototypes/whatsapp-meta/` (9 tests, aucune requête réseau réelle).

## Modèle à faire approuver par Meta

Nom `nouvelle_commande_v1`, catégorie **UTILITY**, langue **fr** :

```
🔔 Nouvelle commande #{{1}}
Client : {{2}} ({{3}})
Produits : {{4}}
Type : {{5}}
Adresse : {{6}}
Paiement : {{7}}
Total : {{8}}
Notes : {{9}}
```

Meta interdit les retours à la ligne dans les variables : la liste des produits est sur une ligne.

## Mise en service (après validation explicite)

1. Créer un portefeuille Meta Business, une application, un compte WhatsApp Business et un numéro
   TerangaResto dédié (pas un numéro déjà utilisé dans l'application WhatsApp). Faire la
   vérification de l'entreprise (elle relève la limite de 250 à 2 000 destinataires par 24 h).
2. Ajouter un moyen de paiement dans Meta (facturation par message).
3. Faire approuver le modèle ci-dessus.
4. Secrets Supabase (noms seulement) : `META_WA_ACCESS_TOKEN`, `META_WA_PHONE_NUMBER_ID`,
   `META_WA_APP_SECRET`, `META_WA_VERIFY_TOKEN`, `META_WA_TEMPLATE`, `META_WA_TEMPLATE_LANG`,
   `META_WA_GRAPH_VERSION`, `WHATSAPP_PROVIDER`, `WHATSAPP_DEFAULT_RECIPIENT_MODE`.
5. Déployer comme **nouvelle** fonction `send-order-whatsapp-v2` (`verify_jwt=false`, la sécurité
   repose sur le jeton de commande et la signature Meta), avec `WHATSAPP_PROVIDER=wasender` d'abord :
   comportement identique à l'actuel.
6. Déclarer l'URL `…/functions/v1/send-order-whatsapp-v2?webhook` dans Meta.
7. Tester avec un restaurant de test, puis passer `WHATSAPP_PROVIDER=meta`, puis pointer le site
   vers la v2. Wasender reste disponible en repli jusqu'à la validation finale.

## Migration proposée (NON appliquée)

Voir `migration-proposee.sql` : ajoute `delivered_at` et `read_at` pour tracer la réception.
