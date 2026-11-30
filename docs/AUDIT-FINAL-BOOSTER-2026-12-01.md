# Audit général TerangaResto avant la phase BOOSTER
Date : 30/11/2026, nuit (UTC). Toutes les vérifications ont été faites sur les ressources réelles : base Supabase de production, journaux des fonctions et de la base, Vercel et GitHub. Les tests qui modifiaient des données ont été faits dans des transactions annulées : aucune donnée réelle n'a été changée.

## 1. Verdict : **2 — PRÊT AVEC QUELQUES CONDITIONS**

Vous pouvez accueillir progressivement et accompagner vos premiers restaurants dès que le paiement PayTech et la notification par e-mail ont été validés en réel (voir les protocoles).
**Ne lancez pas de publicité payante ni de prospection massive tant que les conditions 3 à 5 ne sont pas remplies.**
Valider PayTech seul **ne suffit pas**. Le risque principal n'est pas le code : c'est l'**infrastructure gratuite**. Les 29 et 30/11, elle a déjà bloqué toute la plateforme (refus HTTP 402) pendant plus de 13 heures.

### Conditions avant la phase BOOSTER

| # | Condition | Pourquoi c'est indispensable | Qui agit |
|---|---|---|---|
| 1 | Payer réellement par PayTech, de bout en bout (protocole B) | Aucun paiement depuis le 25/10 ; c'est votre chiffre d'affaires | Vous, avec moi |
| 2 | Recevoir réellement une notification de commande par e-mail (protocole A) | Aujourd'hui, aucun restaurant ne reçoit ses commandes par e-mail ; le parcours n'a pas encore été prouvé de bout en bout | Vous, avec moi |
| 3 | **Passer Supabase à une offre payante (Pro)** avant toute publicité | Offre gratuite : 5 Go de trafic sortant par mois. Le 29/11, son dépassement a bloqué commandes, paiements, e-mails et tâches automatiques (HTTP 402 de 13:05 au 30/11 vers 02:05–03:01). Le modèle de capacité du 29/11 estime la limite de l'offre gratuite à environ 20 restaurants en usage normal, après les corrections | Vous (décision de facturation) |
| 4 | **Faire une sauvegarde externe chiffrée et tester sa restauration** | Il n'existe qu'un point de restauration à l'intérieur de la même base. Il ne contient ni les comptes ni les fichiers, et l'offre gratuite ne fait aucune sauvegarde automatique | Vous lancez `tools/sauvegarde/sauvegarde.sh` puis `tester-restauration.sh` (scripts écrits ce soir, **jamais exécutés** : je n'ai pas le mot de passe de la base, et c'est voulu), je vérifie |
| 5 | **Vérifier l'offre Vercel** | Je n'ai pas pu lire l'offre de l'équipe depuis Vercel. Si c'est l'offre gratuite « Hobby », ses conditions la réservent à un usage personnel et non commercial | Vous |
| 6 | Demander aux restaurants d'activer l'e-mail (message prêt, protocole D) | Sinon, aucun restaurant n'est prévenu des nouvelles commandes | Vous |
| 7 | Reconnecter Gmail | Les e-mails collectifs sont impossibles tant que ce n'est pas fait (aucun effet sur les commandes) | Vous |

## 2. Classement des éléments

### Développés et publiés
Ces éléments sont en production. Leur fonctionnement réel est détaillé dans les sections suivantes.
- Inscription et création de restaurant ; essai gratuit de 10 jours.
- Gestionnaire complet : produits, catégories, variantes, commandes, caisse, employés.
- Vitrines et suivi de commande.
- Abonnements PayTech.
- Rappels d'abonnement.
- Assistance sur demande.
- Paramètres avancés : canaux, messages, modèles, restaurants avec fiche, suppression, Centre de pilotage.

### Prêts mais NON publiés (attendent votre accord)
- Test d'envoi des modèles d'e-mail : nouvelle fonction `admin-modele-test`, qui n'envoie qu'à l'adresse de l'administrateur connecté.
- Journal centralisé : 6 sources réelles.
- Alertes préventives : refus 402, appels en erreur, tâches arrêtées, contrôle de santé trop ancien, paiements non confirmés, abonnements échus, rappels manquants, commandes sans e-mail, volume de la base. Elles s'affichent dans « État des services » et dans le Centre de pilotage.
- Vérification réelle du point de restauration (rubrique Sauvegardes).

### Testés en simulation uniquement
- Interfaces de l'administration et du gestionnaire : 23 parcours rejoués avec des données de démonstration. 22 sont identiques ; les écarts restants viennent de l'heure (« Fermé actuellement ») ou des nouveaux menus de l'administration.

### Testés en production (transactions annulées)
- **Isolation des restaurants :** aucune modification possible chez un autre restaurant, sur toutes les tables, pour un visiteur anonyme, un employé ou un autre propriétaire. En lecture, seuls les menus des vitrines publiées sont visibles, ce qui est voulu.
- **Permissions des employés :** faille trouvée et **corrigée en production** avec votre accord.
  - Testé pour 6 profils d'employé et 8 tentatives de contournement par requête directe.
  - Le propriétaire, le rôle Administrateur et l'assistance gardent leurs droits.
  - Les données sont identiques avant et après (empreintes vérifiées).
- **Assistance :** demande, accord, intervention réelle (paramètres, catalogue, commandes), révocation, journal.
- **Canaux :** activation et désactivation par le restaurant, refus quand le canal est bloqué.
- **Messages aux restaurants :** ciblage vérifié avec deux restaurants réels.
- Les nouvelles fonctions d'administration sont refusées aux propriétaires et aux visiteurs anonymes.

### Validés de bout en bout en réel
- **PayTech (historique) :** 5 paiements réels confirmés entre le 11/09 et le 25/10.
  - Signature, montant et devise sont vérifiés ; une notification reçue deux fois n'active pas deux fois.
  - Les abonnements ont été activés, et les renouvellements cumulent correctement les périodes (25/10 → échéance prolongée jusqu'au 01/12).
  - **À refaire maintenant**, car la plateforme a beaucoup changé depuis.
- **Expiration :** la tâche horaire marque bien les abonnements expirés (30 restaurants concernés).
- **Rappels d'abonnement :** la fonction tourne toutes les heures et a envoyé de vrais rappels (dernier le 15/11). Votre adresse est exclue manuellement du filtre d'envoi, donc vous ne recevez pas vos propres rappels.
- **Création de restaurant :** dernière création réelle le 30/11 à 18:28.
- **Suivi de commande :** le client doit fournir le numéro de commande et son téléphone ; aucune fuite de données.
- **Vercel :** aucune erreur d'exécution sur 7 jours ; les déploiements sont vérifiés après chaque publication.

## 3. Risques encore présents
1. **Quota Supabase gratuit (critique pour la publicité).**
   - Cause du blocage du 29/11 : le trafic sortant de la base, gonflé par les images enregistrées dans les lignes des restaurants. C'est corrigé : les images sont maintenant dans le stockage en WebP (76 Ko en moyenne) avec un cache d'un an.
   - Le prochain quota qui sera atteint est le trafic des images. Le compteur exact n'est visible que dans le tableau de bord Supabase › Usage.
   - Fonctions touchées pendant le blocage : rappels d'abonnement, vérification des domaines, migration des images, file d'attente WhatsApp, e-mails de commande et réception des confirmations PayTech. En réalité, tout le projet était refusé.
2. **Base de données : 305 Mo sur 500 Mo**, dont 284 Mo pour l'historique des tâches automatiques. Une tâche de rétention sur 14 jours empêche la croissance, mais l'espace n'est pas rendu au système. La seule récupération serait un VACUUM FULL, interdit sans votre accord.
3. **Aucune sauvegarde externe.** Constat : la rubrique Sauvegardes renvoyait vers des scripts `tools/sauvegarde/` qui n'existaient pas dans le dépôt ; ils sont maintenant écrits (non testés). Une perte du projet Supabase serait aujourd'hui irréversible.
4. **E-mail de commande non activé par les restaurants** : pas de notification tant qu'ils ne l'activent pas.
5. **Avertissements de sécurité Supabase, sans faille exploitable trouvée :**
   - 29 fonctions sont appelables par un visiteur anonyme. Elles sont publiques par nature (commande, suivi de commande, invitation d'employé) ou ne font rien sans connexion.
   - La protection contre les mots de passe compromis n'est pas activée dans Supabase Auth. C'est un réglage de votre côté.
6. **Dépôt GitHub public, sans protection de la branche `main`.** Aucun secret n'y est stocké.
7. **Gmail déconnecté** : e-mails collectifs impossibles.

## 4. Preuves
- Les résultats bruts des tests sont dans `tools/securite/resultats/` :
  - `2026-11-30_permissions_employes.txt` : avant et après application, empreintes des données ;
  - `2026-11-30_assistance_intervention.txt` ;
  - `2026-11-30_messages_canaux_pilotage.txt`.
- Les migrations et leurs retours arrière sont dans `supabase/migrations-preparees/`.
- Les protocoles des tests réels sont dans `docs/PROTOCOLES-TESTS-REELS-2026-12-01.md`.
