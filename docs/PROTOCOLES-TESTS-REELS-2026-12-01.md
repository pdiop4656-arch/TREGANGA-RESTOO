# Protocoles des tests réels — TerangaResto (à exécuter avec l'administrateur)

Ces tests ne peuvent pas être prouvés par du code ou une simulation : ils exigent une action humaine réelle (payer, recevoir un e-mail dans une vraie boîte). Chaque étape indique **qui agit** et **la preuve attendue**.

## A. Notification de commande par e-mail — preuve de bout en bout (≈ 10 min)
Restaurant utilisé : le vôtre, « Pape Diop » (aucun client réel touché).

| # | Qui | Action | Preuve attendue |
|---|---|---|---|
| 1 | Vous | Gestionnaire › Paramètres › Général › activer **Gmail** (adresse : pdiop4656@gmail.com, déjà vérifiée) | Le bouton passe à « Canal actif » ; Paramètres avancés › Canaux : E-mail « L'utilisent : 1 » |
| 2 | Vous | Sur votre vitrine, passer une petite commande (nom « TEST NOTIFICATION », votre téléphone) | Écran « commande confirmée » avec un numéro |
| 3 | Moi | Lire `tr_envois_email_commande` et le journal centralisé | Ligne `envoye` pour cette commande + identifiant Resend |
| 4 | Vous | Ouvrir la boîte pdiop4656@gmail.com (et « Indésirables ») | E-mail « Nouvelle commande #… — Pape Diop » reçu, avec plats, total, bouton « Appeler le client » |
| 5 | Vous | Dans le gestionnaire, passer la commande en « Annulée » | La commande de test n'est pas comptée comme vente |

Échec possible et diagnostic : ligne `ignore` = canal non activé ; `echec` = refus de Resend (le motif est enregistré) ; aucune ligne = la vitrine n'a pas appelé la fonction (à examiner).

## B. PayTech — paiement réel de bout en bout (≈ 15 min, 3 000 FCFA)
Opportunité : votre abonnement Starter expire le **01/12 à 16:54 UTC**. Le renouveler est un vrai test, sans client exposé.

| # | Qui | Action | Preuve attendue |
|---|---|---|---|
| 1 | Moi | Relever l'état avant : `subscription_status`, `current_period_end`, nombre de paiements | Valeurs notées dans le rapport |
| 2 | Vous | Gestionnaire › Abonnement › Starter mensuel › Payer avec PayTech (Wave ou Orange Money) | Page PayTech ouverte avec le bon montant |
| 3 | Vous | Payer réellement | Message de succès PayTech + SMS de l'opérateur |
| 4 | Moi | Vérifier `payments` (ligne `confirmed`, `confirmed_at`), journaux `paytech-webhook` (200, « paiement finalisé ») | IPN authentifiée, montant identique |
| 5 | Moi | Vérifier le restaurant : `subscription_status = active`, `current_period_end` prolongé de 30 jours **à partir de l'ancienne échéance** si payé avant, sinon à partir du paiement | Dates relevées avant/après |
| 6 | Vous | Recharger le gestionnaire | Bandeau « Abonnement actif — Plan Starter », nouvelle durée |
| 7 | Moi | Centre de pilotage | « Paiements confirmés (30 j) : 1 », plus d'alerte « paiement non vérifié » |

Cas d'échec à observer : paiement réussi chez PayTech mais aucune IPN → alerte « paiement sans confirmation depuis plus de 20 min » dans le Centre de pilotage ; réconciliation manuelle avant tout remboursement.
Historique réel déjà observé : 5 paiements confirmés (11/09, 16/09, 02/10, 16/10, 25/10), activations et renouvellements corrects (périodes cumulées).

## C. Test d'envoi d'un modèle d'e-mail (≈ 2 min, après publication)
Paramètres avancés › Modèles d'e-mail › ouvrir un modèle › « Envoyer un test à mon adresse ». Preuve : e-mail « [TEST] … » reçu + ligne `modele_email · test:…` dans le journal centralisé.

## D. Message aux 32 restaurants (à valider avant toute diffusion)
Diffusion possible par « Messages aux restaurants » (bandeau dans leur gestionnaire). Aucun envoi n'a été fait.

**Titre :** Recevez vos commandes par e-mail

**Texte (bandeau, 1 phrase) :**
Pour être prévenu à chaque nouvelle commande, activez la réception par e-mail dans Paramètres › Général › « Notification de nouvelle commande » (Gmail) — cela prend 10 secondes.

**Version e-mail (si Gmail est reconnecté) :**
> Objet : Activez la réception de vos commandes par e-mail
>
> Bonjour,
>
> Pour que vous ne manquiez aucune commande, TerangaResto peut vous prévenir par e-mail à chaque nouvelle commande passée sur votre vitrine.
>
> Cette option est désactivée par défaut : c'est vous qui choisissez. Pour l'activer :
> 1. Connectez-vous à votre espace sur www.terangaresto.com ;
> 2. Ouvrez **Paramètres › Général** ;
> 3. Dans « Notification de nouvelle commande », activez **Gmail**.
>
> Les e-mails sont envoyés à l'adresse de votre compte. Vous pouvez les désactiver à tout moment au même endroit.
>
> L'équipe TerangaResto
