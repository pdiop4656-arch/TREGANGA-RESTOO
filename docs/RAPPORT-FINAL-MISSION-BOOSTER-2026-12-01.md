# Rapport final — mission de finalisation avant BOOSTER
Rapport rédigé le 30/11/2026 à 23:30 UTC.
- **Version publiée :** commit `e225ca7` sur `main`.
- **Déploiement Vercel :** `dpl_6Y2NrAmxa4bksRVhehi7nT6wg3eg` (READY), servi sur www.terangaresto.com avec le fichier de démarrage `chargeur.js?v=8b477dc0c6`.
- **Ce qui a été vérifié sur le vrai domaine :** les fonctions du code validé sont présentes, et les rubriques Centre de pilotage, Journal, État des services et Sauvegardes se chargent sans erreur avec votre session d'administrateur.

**Niveaux de preuve utilisés :**
- ① vérifié dans le code ;
- ② testé en simulation ;
- ③ testé sur la vraie base dans une transaction annulée ;
- ④ testé en production ;
- ⑤ validé de bout en bout par une action réelle ;
- ⑥ impossible sans une action de votre part.

## 1. Ce qui a été corrigé ou complété pendant la mission
Toutes ces opérations sont réversibles. Aucune donnée de restaurant n'a été modifiée.

| Élément | État avant | Problème constaté (vérifié 3 fois) | Correction | Ressources / commit | Tests | Résultat en production | Retour arrière |
|---|---|---|---|---|---|---|---|
| Permissions des employés | Seule l'interface contrôlait les droits | Un employé « Cuisine », sans permission catalogue, pouvait modifier 20 produits et les paramètres (reproduit sur la vraie base) | Contrôle dans la base pour les produits, les catégories, les paramètres et l'identité visuelle | `20261201_permissions_employes.sql`, `b6bca24` | ③ 6 profils d'employé, 8 contournements, isolation | ④ appliqué à 22:57 ; données identiques (empreintes) | `…_retour.sql` |
| Droit manquant sur le déclencheur des restaurants | Les enregistrements du gestionnaire échouaient depuis 18:28 (journaux) | `permission denied for function tr_fonction_valeur_imposee` | Droit d'exécution ajouté | `20261201_correctif_droits_declencheur.sql`, `37d1e84` | ③ | ④ plus aucune erreur depuis 20:55 | révocation documentée |
| Affichage du canal e-mail | « aucun canal » était traité comme « e-mail » | Le gestionnaire affichait « Gmail actif » à tort | Le site affiche ce que contient la base ; le serveur vérifie le choix du restaurant | `22d2f9b`, fonction `send-order-email` v62 | ② ③ | ④ | version 61 conservée dans le fichier |
| Verrous de canaux pendant l'assistance | L'administrateur pouvait activer WhatsApp en contournant le blocage | Reproduit | Règles du restaurant appliquées pendant l'assistance | `20261201_assistance_regles_canaux.sql` | ③ 15 contrôles | ④ | `…_retour.sql` |
| Test d'envoi des modèles | Absent | — | Fonction `admin-modele-test` : envoi uniquement à l'administrateur connecté, 10 par heure au maximum, inscrit au journal | `acd4cf7` | ③ ④ | ⑤ partiel : Resend a accepté l'envoi (`01a22ec2-…`) ; les variables sont bien remplacées (« Chez Fatou… dans 1 jour ») ; le journal contient l'envoi. **Réception dans votre boîte à confirmer** ⑥ | fonction supprimable |
| Journal centralisé | 3 journaux séparés | — | Vue unique sur 6 sources réelles | `20261201_journal_sauvegardes_alertes.sql` | ③ | ④ | `…_retour.sql` |
| Alertes préventives | Absentes | — | 10 contrôles réels : refus 402, appels en erreur, tâches arrêtées, contrôle de santé, paiement non confirmé après 20 min, abonnements échus, rappels manquants, commandes sans e-mail, adresses non confirmées, volume de la base | même migration | ③ | ④ 3 alertes réelles affichées | idem |
| Sauvegardes | La console renvoyait vers des scripts `tools/sauvegarde/` **qui n'existaient pas** | Vérifié dans l'historique git | Scripts manuels + flux GitHub Actions automatique (sauvegarde chiffrée, restauration dans une base isolée, comparaison avec la production, inscription dans le journal) ; vérification réelle du point de restauration interne | `aa243b6`, `e225ca7` | ① YAML valide | **Jamais exécuté : les secrets manquent** ⑥ | fichiers supprimables |
| Messages aux restaurants, fiche restaurant, Centre de pilotage, assistance, canaux | publiés plus tôt dans la soirée | — | — | voir `RAPPORT-ASSISTANCE-PARAMETRES-2026-11-30.md` | ③ | ④ | `…_retour.sql` |

Le modèle « Vérification envoi test (brouillon) » est un **brouillon** : il ne modifie aucun envoi réel. Il a été créé parce que la bibliothèque était vide.

## 2. Vérifié sans problème, laissé tel quel
- **Inscription et création de restaurant :** ⑤ dernière création réelle le 30/11 à 18:28 ; essai gratuit de 10 jours imposé par la base.
- **Isolation entre restaurants :** ③, sur toutes les tables, pour un visiteur anonyme, un employé, un propriétaire et un autre propriétaire.
- **Suivi de commande :** ③ le client doit donner le numéro et le téléphone ; aucune donnée d'une autre commande n'est exposée.
- **Webhook PayTech :** ①
  - signature HMAC ou SHA256 ;
  - le montant doit être exactement celui attendu ; devise XOF ; environnement ;
  - une notification reçue deux fois n'active pas deux fois ; finalisation atomique ;
  - une annulation ne touche jamais un paiement déjà confirmé ;
  - aucune activation sans paiement enregistré.
- **Historique PayTech :** ⑤ 5 paiements réels (septembre et octobre), avec activation et cumul des périodes corrects.
- **Expiration et rappels :** ④ la tâche horaire tourne. Les rappels sont bien partis jusqu'au 15/11 ; votre adresse est exclue du filtre d'envoi, c'est voulu.
- **Images :** ① stockage en WebP, 76 Ko en moyenne, cache d'un an, plus aucune image dans les lignes de la base.
- **Vercel :** ④ aucune erreur d'exécution sur 7 jours.
- **GitHub :** ① aucun secret dans l'historique (recherche des clés Supabase, Resend, GitHub, AWS).
- **Gmail collectif :** ① la base indique « connected », mais la dernière vérification réussie date du 19/10. L'autorisation Google est très probablement révoquée. Aucune campagne ne part toute seule : 4 terminées, 3 en pause. 0 désabonnement enregistré.

## 3. Supabase — quotas et saturation
- **Offre :** gratuite (organisation créée via Vercel). **Trafic sortant mesuré : illisible par l'API**, seulement dans le tableau de bord Supabase › Usage ⑥.
- **Base :** 308 Mo sur 500 Mo. L'historique des tâches occupe 279 Mo pour seulement **36 Mo de données vivantes** (40 767 lignes, rétention de 14 jours) : environ 243 Mo récupérables, mais **uniquement** par une réécriture de la table (VACUUM FULL).
  - Je ne l'ai pas fait. Ce n'est pas nécessaire aujourd'hui : l'espace est réutilisé et la base ne grossit plus.
  - Et aucune sauvegarde restaurable n'existe encore.
  - À faire après la première restauration réussie, si la base dépasse 400 Mo.
- **Stockage :** 77 Mo sur 1 Go.
- **Incident 402 :** le trafic sortant a été dépassé à cause des images enregistrées dans la base (corrigé). Tout le projet a été refusé du 29/11 vers 13:05 au 30/11 entre 02:05 et 03:01 : commandes, confirmations PayTech, e-mails, rappels, domaines, WhatsApp. Une alerte préventive détecte maintenant les réponses 402.
- **Estimation (modèle `tools/capacite`, après corrections) :**

| Scénario | Offre gratuite (5 Go + 5 Go en cache par mois) |
|---|---|
| 20 restaurants, activité normale | à la limite du trafic en cache des images, sans marge |
| 30 restaurants, activité normale | dépassement probable dans le mois → nouveau blocage 402 |
| Forte activité ou campagne publicitaire | dépassement en quelques jours |

- **Conclusion : l'offre gratuite ne peut pas supporter 20 restaurants pendant un mois de manière fiable.** L'offre Pro (250 Go de trafic, base de 8 Go, sauvegardes quotidiennes incluses) supprime ce risque. Décision financière à prendre par vous ⑥.

## 4. Points bloquants qui dépendent de vous ⑥
1. **PayTech :** renouveler votre abonnement Starter avant le 01/12 à 16:54 UTC (protocole B). Je vérifie ensuite le paiement, la confirmation de PayTech, l'activation et les dates.
2. **Notification de commande :** activer l'e-mail sur votre restaurant, passer une commande de test, puis confirmer que l'e-mail est arrivé (protocole A).
3. **E-mail de test du modèle :** confirmer que « [TEST] Chez Fatou : votre abonnement expire dans 1 jour » est arrivé dans pdiop4656@gmail.com (vérifiez aussi les indésirables).
4. **Supabase :** consulter la page Usage, puis passer à l'offre Pro avant toute publicité.
5. **Sauvegarde :** créer une paire de clés age, ajouter les secrets `SUPABASE_DB_URL`, `AGE_RECIPIENT` et `AGE_IDENTITY` dans GitHub, puis lancer le flux « Sauvegarde chiffrée et test de restauration ». La restauration ne sera considérée comme réussie qu'avec une ligne `restauration_testee_le` renseignée.
6. **GitHub :** protéger `main` (interdire les envois forcés et la suppression) dans Settings › Branches. L'accès par l'API m'est refusé (HTTP 403). Envisagez aussi de rendre le dépôt privé.
7. **Vercel :** vérifier l'offre de l'équipe « JAWLINER SENEGAL ». L'offre Hobby est réservée à un usage non commercial ; l'offre Pro est nécessaire pour vendre des abonnements.
8. **Gmail :** passer l'application OAuth du projet `glass-arcanum-511423-f3` en « Production », puis la reconnecter.
9. **Restaurants :** diffuser le message du protocole D, qui est prêt.

## 5. Verdict : **PRÊT AVEC QUELQUES CONDITIONS**
**Ce qui est prouvé :**
- le code, la sécurité et l'isolation sont vérifiés ; aucune faille connue n'est ouverte ;
- l'administration est opérationnelle ;
- l'inscription, les commandes et l'historique PayTech fonctionnent.

**Le GO BOOSTER ne peut pas être donné aujourd'hui**, car 4 des conditions que vous avez fixées ne sont pas encore remplies :
- paiement PayTech récent ;
- notification de commande reçue ;
- sauvegarde restaurée ;
- quotas et hébergement compatibles avec un usage commercial.

Ces quatre conditions dépendent d'actions de votre part (points 1, 2, 4, 5 et 7). Aucune ne demande de nouveau développement.

Quand ces actions seront faites, je contrôlerai les preuves et je donnerai le GO.
