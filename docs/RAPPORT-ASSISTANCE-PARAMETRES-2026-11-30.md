# TerangaResto — Assistance, Paramètres avancés et Centre de pilotage
Rapport du 30/11/2026 (soir). Tout ce qui est décrit ci-dessous est **en production** (www.terangaresto.com, branche `main`) sauf mention contraire.

## 1. Assistance sur demande
- **Demande :** seul un administrateur de la plateforme peut demander l'accès. Il cherche le restaurant (nom, identifiant, e-mail du propriétaire, adresse) et précise le motif, le problème, le type d'intervention, ce qu'il pourra modifier et la durée.
- **Visibilité :** seul le restaurant visé voit la demande, dans Paramètres › Général, avec le texte de consentement exact et les boutons Autoriser / Refuser. Les autres restaurants ne voient rien.
- **Qui décide :** seuls le propriétaire, un administrateur du restaurant ou un employé ayant la permission « assistance » peuvent répondre. Un restaurant ne peut pas créer de demande, ni répondre à une demande adressée à un autre restaurant.
- **Après l'accord :** le « Centre d'assistance » ouvre le vrai gestionnaire du restaurant, avec ses vraies données. L'administrateur y fait de vraies modifications, limitées au périmètre accordé.
- **Contrôle côté serveur :**
  - l'accès est limité dans le temps, peut être révoqué par le restaurant et expire tout seul ;
  - chaque modification est enregistrée dans le journal avec la valeur avant et après ;
  - une demande refusée ou expirée ne donne aucun accès.
- **Test d'intervention réelle :** fait sur la base de production, puis entièrement annulé. Résultats dans `tools/securite/resultats/2026-11-30_assistance_intervention.txt`.
  - Ce qui fonctionne : paramètres généraux, activation de l'e-mail, titre de la vitrine, prix et disponibilité d'un produit, création d'une catégorie, mise à jour d'une commande.
  - Isolement : aucune modification possible sur un autre restaurant ; 11 actions enregistrées ; aucun accès après la révocation.
- **Corrigé ce soir :**
  - pendant une assistance, l'administrateur respecte désormais les verrous de canaux (WhatsApp ne peut pas être activé) ;
  - le bandeau « Centre d'assistance » ne recouvre plus le menu latéral, sur ordinateur comme sur mobile.
- **Limite :** sous assistance, les actions qui passent par une fonction serveur réservée au propriétaire ne sont pas possibles. Exemples : vérifier une nouvelle adresse e-mail de réception, payer un abonnement.

## 2. Canaux de notification
- **Trois notions distinctes, affichées pour chaque canal :**
  1. disponibilité pour toute la plateforme ;
  2. activation par défaut des nouveaux restaurants ;
  3. choix de chaque restaurant.
- **E-mail :** disponible pour tous, désactivé par défaut. Chaque restaurant l'active ou le désactive lui-même.
- **WhatsApp :** bloqué pour toute la plateforme, comme vous l'avez décidé.
- **Ce qu'affiche la console, pour chaque canal :**
  - le nombre de restaurants qui l'utilisent, qui l'ont désactivé eux-mêmes ou qui sont bloqués par TerangaResto ;
  - le message affiché aux restaurants, la date et l'auteur de la dernière modification, l'historique ;
  - l'état réel du service : e-mails envoyés, en échec ou non envoyés sur 7 jours, d'après un nouveau journal d'envois ;
  - un tableau « Choix de chaque restaurant ».
- **Côté restaurant :** le gestionnaire affiche « Désactivé — vous pouvez l'activer », « Bloqué par TerangaResto » ou « Canal actif », selon ce que contient la base.
- **Problème trouvé et corrigé :** le site considérait « aucun canal » comme « e-mail ». Résultat : les restaurants voyaient « Gmail actif » alors que la base disait le contraire, et la vitrine envoyait l'e-mail quand même. Maintenant :
  - le site affiche ce que contient la base ;
  - la fonction `send-order-email` (version 62) n'envoie que si le restaurant a activé l'e-mail et que le canal est disponible.
- **Conséquence pour les 32 restaurants actuels :** aucun n'a activé l'e-mail. Chacun doit l'activer dans Paramètres › Général pour recevoir ses commandes par e-mail. C'est le résultat de votre règle « désactivé par défaut ».

## 3. Messages aux restaurants (nouveau)
- **Ce que vous pouvez faire :** créer, modifier, prévisualiser, programmer (date de début et de fin facultative), désactiver puis réactiver un message.
- **Emplacement :** bandeau en haut de toutes les pages du gestionnaire, ou page « Vue d'ensemble ».
- **Destinataires :** tous les restaurants, ou une liste choisie. Seuls les restaurants visés voient le message, ce qui a été vérifié sur deux restaurants réels. Le restaurant peut masquer un message pour la durée de sa session.
- **Journal :** chaque action est enregistrée.
- Les messages d'indisponibilité des canaux restent modifiables sur la même page.

## 4. Modèles d'e-mail
Inchangés, et ils fonctionnent : bibliothèque par type, éditeur visuel ou code, aperçu, activation, copie, archivage, versions et restauration. Les rappels d'abonnement passent par `tr_rendre_modele` (fonction `clever-subscription-reminders`, version 80).
**Pas encore fait :** l'envoi d'un e-mail de test depuis l'éditeur.

## 5. Restaurants
La recherche, les filtres et la suppression sécurisée sont inchangés : aperçu, sélection multiple, double confirmation, journal et archives comptables.
**Nouveau :** une **fiche détaillée**, en lecture seule. Elle regroupe :
- propriétaire et dernière connexion ;
- abonnement et paiements ;
- commandes et chiffre d'affaires sur 30 jours ;
- catalogue et personnel ;
- canaux et derniers e-mails ;
- domaines et rappels ;
- demandes d'assistance et historique des interventions.

La fiche propose aussi un raccourci « Demander un accès d'assistance ».

## 6. Rubrique Assistance (administration)
Voir le point 1. Le tableau des demandes indique le statut de chacune. Une demande acceptée s'ouvre avec « Ouvrir le gestionnaire » ; on peut aussi fermer ou annuler une demande. Le journal montre la valeur avant et après chaque modification.

## 7. E-mails collectifs
Pas de changement. **La connexion Gmail n'est plus valide** et le Centre de pilotage le signale comme « Important ». Aucune campagne n'a été lancée.

## 8. Journal
Le journal de la plateforme ne peut pas être modifié. Il enregistre désormais aussi les messages aux restaurants. Les actions faites sous assistance sont dans un journal séparé, consultable dans la rubrique Assistance et dans la fiche du restaurant.
**Pas encore fait :** une vue unique qui fusionne les deux journaux.

## 9. État des services
Pas de changement. L'état réel des e-mails de commande s'affiche désormais aussi dans la rubrique Canaux et dans le Centre de pilotage.

## 10. Sauvegardes
Pas de changement. Il n'existe que le point de restauration interne `tr_restauration_20261201`. **Aucune sauvegarde externe ni aucune restauration n'a été testée**, et la console l'affiche tel quel.

## 11. Centre de pilotage (nouveau, première page des Paramètres avancés)
- **Interventions requises :** elles sont déduites automatiquement des mesures. Chacune a un bouton qui ouvre la rubrique concernée.
- **14 tuiles, toutes calculées par la base :**
  - abonnements et paiements PayTech ;
  - notifications de commande et intégrations ;
  - contrôles de santé et tâches automatiques ;
  - sécurité et accès, quotas ;
  - sauvegardes, évènements inhabituels ;
  - performance et volumes, fonctionnalités verrouillées ;
  - domaines, rappels et campagnes.
- **Vérifié en production avec votre session administrateur, à 21:25.** Interventions affichées :
  - Reconnecter Gmail ;
  - aucun restaurant ne reçoit ses commandes par notification ;
  - paiement réel non vérifié depuis 30 jours (dernier paiement confirmé le 25/10) ;
  - 1 abonnement ou essai expire sous 7 jours ;
  - aucune restauration testée.

## 12. Tests et vérifications
- **Tests sur la base :** à chaque étape, des tests ont été faits sur la base de production dans une transaction annulée, en se connectant comme administrateur, comme propriétaire d'un restaurant A, comme propriétaire d'un restaurant B et comme visiteur anonyme.
  - Isolement vérifié : chaque fonction d'administration est refusée aux propriétaires et aux visiteurs anonymes.
  - Résultats dans `tools/securite/resultats/`.
- **Non-régression :** 23 parcours rejoués après chaque modification. 22 sont identiques au pixel près. La console de démonstration (`demo-admin`) diffère, ce qui est attendu puisque ses menus ont changé.
- **Production :** vérifiée après chaque publication (bonne version du site, fonctions présentes, aucune erreur dans la console, fonction `send-order-email` v62 active).

## 13. Incident trouvé et corrigé
Depuis la mise en production de 18:00, **tout enregistrement d'un restaurant depuis son gestionnaire échouait**. Les journaux de la base montrent l'erreur 42501 « permission denied for function tr_fonction_valeur_imposee » à 18:28, 18:35, 18:41, 18:44, 19:09 et 20:35.
- **Cause :** un droit manquant sur deux fonctions appelées par le contrôle automatique des paramètres d'un restaurant.
- **Correction :** appliquée vers 20:55 (`20261201_correctif_droits_declencheur.sql`), avec le retour arrière documenté. Aucune nouvelle erreur depuis.
- **Ce qui n'était pas touché :** la création d'un restaurant et les commandes des clients.
- **À faire de votre côté :** un restaurant qui a voulu enregistrer un réglage entre 18:00 et 20:55 doit le refaire.

## 14. Migrations de ce soir
Toutes sont appliquées et toutes ont un retour arrière.
- `20261201_assistance_sur_demande` : assistance sur demande.
- `20261201_canaux_detail` : détail des canaux et journal des envois e-mail.
- `20261201_correctif_droits_declencheur` : correctif de l'incident du point 13.
- `20261201_assistance_regles_canaux` : verrous de canaux pendant une assistance.
- `20261201_centre_pilotage` : Centre de pilotage.
- `20261201_messages_plateforme` : messages aux restaurants.
- `20261201_fiche_restaurant` : fiche détaillée d'un restaurant.

Autres changements :
- **Données modifiées :** 3 anciennes autorisations d'assistance marquées « terminée » ; e-mail remis selon votre règle (disponible, désactivé par défaut).
- **Rien n'a été supprimé.** DNS, WhatsApp et facturation sont intacts, et aucune campagne n'a été lancée.

---

## TerangaResto est-il prêt pour ses 20 premiers restaurants ?
**Oui pour un démarrage accompagné, à condition de régler les trois points de votre ressort ci-dessous.**

**Opérationnel et vérifié**
- Inscription, création du restaurant, gestionnaire complet, vitrine et commandes des clients.
- Assistance sur demande avec consentement, intervention réelle, révocation et journal.
- Canaux de notification gérés par chaque restaurant.
- Paramètres avancés : canaux, messages, modèles, restaurants avec fiche, suppression sécurisée, Centre de pilotage.
- Isolement entre restaurants, contrôlé par la base.

**Encore à tester en conditions réelles**
- Un **paiement PayTech réel** (aucun paiement confirmé depuis le 25/10).
- **Un e-mail de commande reçu de bout en bout**, après qu'un restaurant a activé l'e-mail. Le journal des envois le montrera dans la rubrique Canaux.
- Une intervention d'assistance complète faite depuis votre navigateur, avec un restaurant volontaire.

**Ce qui demande votre intervention**
1. **Reconnecter Gmail** : passer l'application OAuth du projet Google `glass-arcanum-511423-f3` en « Production », puis la reconnecter. Sans cela, les e-mails collectifs ne partent pas.
2. **Demander aux restaurants d'activer l'e-mail** dans Paramètres › Général. Vous pouvez le faire avec un message aux restaurants (point 3). Sinon, aucun restaurant n'est prévenu des nouvelles commandes, qui restent visibles dans le gestionnaire.
3. **Faire une sauvegarde externe chiffrée et tester sa restauration.** Pour l'instant, seul le point de restauration interne existe.

À faire aussi : protéger la branche `main` sur GitHub.
