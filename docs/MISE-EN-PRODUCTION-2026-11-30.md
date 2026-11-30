# TerangaResto — Mise en production du 30/11/2026

## 1. Ce qui est en ligne

| Élément | Valeur |
|---|---|
| Commit en production | `0b8a64c` (branche `main`) |
| Déploiement Vercel | `dpl_DFWeFDaRfQrS2Vu3PAoBahpa3Diz` — **READY**, cible production, construit depuis `main` |
| Branche GitHub de production | `main` |
| Avance de `main` | `a816971 → 096ce23 → 0b8a64c`, en avance rapide, sans envoi forcé ; historique conservé |
| Republication de l'ancienne version | n'est plus possible par un envoi sur `main` : `main` contient la nouvelle version |
| Branche `whatsapp/secours` (solution manuelle) | **non publiée**, conservée |

**Vérification du domaine réel.** www.terangaresto.com sert les mêmes empreintes de fichiers que le commit final (`20-parametres-avances.js?v=a6a079504b`).

## 2. Migrations appliquées (dans l'ordre, chacune contrôlée)

**0. Point de restauration**, schéma `tr_restauration_20261201` (non exposé par l'API) :
- copie des 34 tables : 55 restaurants, 276 commandes, 110 paiements ;
- 166 définitions de fonctions, règles d'accès et droits.

| # | Migration | Résultat du contrôle |
|---|---|---|
| 1 | `20261130_securite_roles_abonnements` | 2 déclencheurs ; ancienne règle d'accès supprimée ; plus d'insertion de restaurant ni de modification de paiement depuis le navigateur |
| 2 | `20261201_enregistrement_identite` | fonction présente |
| 3 | `20261201_parametres_avances` | 2 administrateurs, 2 canaux, 8 fonctionnalités, 5 déclencheurs ; WhatsApp désactivé |
| 4 à 7 | modèles d'e-mail (12 types), suppression, assistance et diagnostics, désabonnements | aucune fonction d'administration accessible sans connexion |
| 8 | `20261201_desabonnements_application` | adresses désabonnées exclues et mention « STOP » ajoutée par la base ; testé avant application |
| — | Correctif diagnostics | délai dépassé (plus de 8 s) en production, ramené à 3 s |

**WhatsApp appliqué aux restaurants existants**
- 27 restaurants sont passés de WhatsApp à l'e-mail, avec l'adresse confirmée du propriétaire.
- L'opération est inscrite au journal.
- Pourquoi 27 et non 55 : seuls 27 des 55 restaurants utilisaient WhatsApp. Les autres utilisaient l'e-mail (4) ou aucun canal (24).
- Aucun restaurant n'a été supprimé et aucune donnée commerciale n'a été modifiée.

## 3. Fonctions serveur

| Fonction | Version | Rôle |
|---|---|---|
| `admin-suppression-fichiers` (nouvelle) | v1 | réservée aux administrateurs |
| `clever-subscription-reminders` | v80 | rappels J-5 à J+30 : utilise le modèle actif s'il existe, sinon le texte actuel ; dates inchangées |

**Non redéployée : `admin-console-api`.** Ses deux corrections (désabonnements, mention « STOP ») sont désormais appliquées par la base. Il reste un seul défaut mineur : l'écran Gmail « Mail collectif » interroge Google en direct, mais la base garde le statut « connected ». Paramètres avancés › État des services affiche l'état réel : **Erreur à examiner**.

## 4. Vérifications après publication (www.terangaresto.com)

| Vérification | Résultat |
|---|---|
| Accueil | OK |
| Vitrine Pape Diop | 15 produits, 0 erreur dans la console |
| Administration (session déjà ouverte dans votre navigateur ; aucun identifiant saisi) | vue d'ensemble OK, 0 échec dans l'administration depuis le déploiement |
| Paramètres avancés : les 10 sous-rubriques | données réelles affichées ; restaurants 55 / actifs 1 / expirés 54 / supprimés 0 |
| Gestionnaire (Pape Diop) | paramètres ouverts ; canal e-mail ; WhatsApp verrouillé avec le message ; carte Assistance présente |
| Écran de connexion | champs e-mail et mot de passe présents |
| Commande et suivi (transaction annulée sur la base de production) | commande n° 1037 enregistrée ; suivi client OK ; avancement par le restaurant OK |
| Abonnement Premium sans paiement | refusé (42501) |
| Réactivation de WhatsApp par requête directe | refusée, avec votre message |
| Paramètres avancés pour un restaurant | refusé (42501) |
| Auto-promotion d'un employé | 0 ligne |
| Modification de Wave par un employé | refusée |
| Tâches automatiques (24 h) | 7 tâches, 0 échec |
| Quotas | base 307 Mo / 500 Mo ; stockage 80 Mo / 1 Go ; trafic sortant consultable dans Supabase › Usage |
| Tests annulés (avant application) | les 159 instructions et toutes les séries de tests passent |
| 23 parcours | 22 identiques ; `demo-admin` : nouveau menu seulement |

## 5. Encore bloqué

**E-mails collectifs (Gmail) : non réparés en réception.**
- La connexion lancée à 17:49 n'est jamais revenue de Google.
- Aucune campagne réelle n'a été lancée.
- Il faut passer l'application OAuth du projet Google `glass-arcanum-511423-f3` en « Production », puis reconnecter Gmail et faire un test d'envoi.
- La notification Google concerne de nouveaux quotas de l'API Gmail et une facturation au-delà d'un seuil, annoncée avec 90 jours de préavis. **Elle ne bloque rien aujourd'hui** : nos volumes restent très faibles.

**WhatsApp automatique : désactivé pour toute la plateforme**, comme vous l'avez demandé. Aucun bouton manuel n'a été ajouté.

## 6. Problèmes qui restent à régler

1. **Gmail** (ci-dessus).
2. **Protection de `main` sur GitHub** : refusée depuis cette session. À faire vous-même : GitHub › Settings › Branches › Add rule › `main` › « Do not allow force pushes » et « Do not allow deletions ».
3. **Sauvegarde hors site chiffrée** : il n'en existe pas. Le point de restauration est dans la base, donc il ne protège pas contre la perte du projet Supabase.
4. **Paiement PayTech** : aucun paiement réel validé de bout en bout depuis le 25/10.
5. **Restaurants sans adresse de notification** : 4 restaurants sur le canal e-mail n'ont pas d'adresse. Ils ne recevront pas d'e-mail de commande tant qu'ils ne l'auront pas renseignée.
6. **Incident pendant les tests** : vers 17:46–17:47, les tests annulés ont brièvement bloqué des tables, et l'administration a renvoyé quelques erreurs. Aucune perte de données. Les prochains tests de ce type devront se faire hors des heures d'activité.
7. **Rappels de domaine** : les modèles sont prêts, mais aucun envoi automatique de ce type n'existe encore.
8. **Quotas** : les images resteront à surveiller si les visites sont nombreuses (voir le rapport précédent).

## 7. Verdict

**PRÊT AVEC QUELQUES CONDITIONS.**

**Ce qui fonctionne en production**
- Espaces, commandes, suivi et paramètres du gestionnaire.
- Sécurité des abonnements et du personnel.
- Paramètres avancés.
- Verrouillage de WhatsApp.
- Notifications de commande par e-mail.
- Rappels d'abonnement automatiques.

**Conditions**
- Les e-mails collectifs ne fonctionneront qu'après la reconnexion de Gmail.
- WhatsApp n'est pas disponible.
- Aucun paiement PayTech réel n'a été validé : faites-en un avant d'encaisser vos premiers clients.
