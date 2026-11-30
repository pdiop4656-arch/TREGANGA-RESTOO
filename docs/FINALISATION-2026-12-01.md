# TerangaResto — Finalisation avant les 20 premiers restaurants

**Rien n'est publié en production.**

| Élément | État |
|---|---|
| Production Vercel | inchangée : `dpl_4ZRXxwJxF2BZKrsD6bjHigxhnEdc`, commit `9e325ce` |
| `main` | intact |
| Base de données | aucune migration appliquée ; 55 restaurants, 276 commandes, 110 paiements, comme avant |
| Tests sensibles | exécutés sur la base réelle dans des transactions **entièrement annulées** |
| Suppressions | uniquement sur des restaurants de test créés puis effacés avec la transaction |

## A. Branches et commits

| Branche | Rôle | État |
|---|---|---|
| `finalisation/lancement` (`701ec97`, 16 commits depuis la production) | Travail de cette mission. Part de la version en production et intègre les correctifs de sécurité `5044eea`. | **À valider** |
| `securite/roles-abonnements` (`5044eea`) | Correctifs de sécurité seuls | intégrés ci-dessus |
| `whatsapp/secours` | Solution WhatsApp manuelle refusée | **à ne pas fusionner** (conservée, non supprimée) |

## B. Fichiers modifiés (site)

**Gestionnaire**
- `assets/js/gestionnaire/02-session-donnees.js` : correctif de l'enregistrement général (adresse et textes d'accueil passent par une fonction autorisée).
- `assets/js/gestionnaire/12-personnel-parametres.js` :
  - canaux verrouillés : cadenas, message de l'administration, interrupteur inactif ;
  - carte « Assistance TerangaResto » (propriétaire seulement) ;
  - correctif d'une boucle de requêtes détectée par les tests.
- `assets/js/gestionnaire/11-catalogue-clients.js` : moyens de paiement verrouillés par la plateforme.

**Administration**
- `assets/js/admin/20-parametres-avances.js` (nouveau module, chargé seulement dans l'administration) : les 10 sous-rubriques.
- `assets/js/admin/02-session-donnees.js` : ouverture de la rubrique.
- `assets/js/commun/02-session-donnees.js` : entrée de menu « Paramètres avancés ».

**Chargement**
- `assets/js/chargeur.js` : empreintes de cache mises à jour.

## C. Migrations préparées (`supabase/migrations-preparees/`), dans l'ordre d'application

1. **`20261130_securite_roles_abonnements.sql`** : les 3 failles.
   - Abonnement uniquement par paiement confirmé.
   - Pas d'auto-promotion d'un employé.
   - Wave et Orange Money réservés à la section Paiements.
2. **`20261201_enregistrement_identite.sql`** : fonction `tr_enregistrer_identite_restaurant`.
   - Gère l'adresse publique (vérifiée, unique, mots réservés refusés) et les textes d'accueil.
   - Permission « Paramètres » exigée.
3. **`20261201_parametres_avances.sql`** : administrateurs de la plateforme, journal inaltérable, canaux, fonctionnalités, messages.
   - Le verrouillage est appliqué par la base sur les restaurants, les commandes, les envois, les avis et les domaines.
   - **WhatsApp y est désactivé pour toute la plateforme.**
   - Un fichier de retour arrière est fourni.
4. **`20261201_modeles_email.sql`** : bibliothèque de modèles.
   - 12 types d'e-mail, variables contrôlées, un seul modèle actif par type.
   - Historique des versions et retour arrière.
   - Rendu côté serveur avec valeurs échappées.
5. **`20261201_suppression_restaurants.sql`** : liste, compteurs et suppression complète.
   - Archives comptables minimales et anonymes.
   - File de suppression des fichiers.
   - Jetons de confirmation.
6. **`20261201_assistance_diagnostics.sql`** : mode assistance, état des services, journal des sauvegardes.
7. **`20261201_desabonnements_email.sql`** : adresses exclues des campagnes.

**Fonctions serveur préparées** (`supabase/functions-preparees/`, non déployées)
- `admin-suppression-fichiers` (nouvelle) : efface les images des restaurants supprimés. Réservée aux administrateurs.
- `admin-console-api` : fichier `modifications.diff`. Le dépôt étant public, seule la liste des modifications y figure. Trois changements :
  - enregistre l'expiration Gmail ;
  - exclut les désabonnés ;
  - ajoute en pied de campagne : « répondez STOP ».
- `clever-subscription-reminders/appliquer.py` : branche la bibliothèque de modèles sur les rappels J-5, J-3, J-1 et J+10, J+20, J+30, **sans changer les dates ni la fréquence**.
- `whatsapp-fournisseurs/fournisseurs.ts` : fournisseur WhatsApp interchangeable (Meta Cloud API, Twilio).

## D. Fonctions réellement développées (reliées à la base, testées)

| Domaine | Fonctions | Rôle |
|---|---|---|
| Canaux et fonctionnalités | `tr_admin_pa_reglages`, `tr_admin_pa_impact_canal`, `tr_admin_pa_enregistrer_canal`, `tr_admin_pa_ajouter_canal`, `tr_admin_pa_impact_fonctionnalite`, `tr_admin_pa_enregistrer_fonctionnalite`, `tr_admin_pa_journal`, `tr_parametres_publics` | Réglages globaux, aperçu des conséquences, journal, état lu par les restaurants |
| Modèles d'e-mail | `tr_admin_modele_*` (créer, modifier, dupliquer, activer, archiver, restaurer, aperçu), `tr_rendre_modele` | Bibliothèque et rendu pour les envois |
| Restaurants | `tr_admin_restaurants_gestion`, `tr_admin_suppression_apercu`, `tr_admin_supprimer_restaurants` | Liste, aperçu avant suppression, suppression |
| Assistance | `tr_assistance_accorder/revoquer/etat` (propriétaire), `tr_admin_assistance_liste/ouvrir/modifier/fermer` (administration) | Accès temporaire encadré |
| Diagnostics et sauvegardes | `tr_admin_diagnostics`, `tr_admin_sauvegardes` | État des services, quotas, journal des sauvegardes |

## E. Écrans de Paramètres avancés (terminés, testés avec des données au format réel)

| # | Écran | Contenu |
|---|---|---|
| 1 | Vue générale | Compteurs, alertes, canaux, fonctionnalités restreintes, dernières modifications |
| 2 | Canaux et fonctionnalités | Par canal : disponible, activé par défaut, modifiable par le restaurant, état forcé (aucun / toujours activé / toujours désactivé), service (normal / maintenance / panne), fournisseur prêt, portée (existants / nouveaux / les deux). Une confirmation chiffrée précède l'enregistrement. Ajout d'un canal. Huit fonctionnalités, chacune avec sa conséquence décrite. |
| 3 | Messages | Les 5 messages par canal, avec aperçu du cadenas tel que le restaurant le voit |
| 4 | Modèles d'e-mail | Éditeur visuel et éditeur HTML, variables cliquables, liens, images, couleurs ; aperçu ordinateur et téléphone ; activation, duplication, archivage, historique |
| 5 | Restaurants et suppression | Recherche, filtres, tri, pagination, sélection individuelle uniquement ; compteurs total / actifs / expirés / supprimés ; suppression en 3 étapes ; historique sans données personnelles |
| 6 | Assistance | Autorisations en cours, bandeau « MODE ASSISTANCE », lecture, modification encadrée, fermeture, journal |
| 7 | E-mails collectifs | État Gmail, cause de la panne, accès au système existant « Mail collectif », désabonnements |
| 8 | Journal | Filtres, recherche, ancienne et nouvelle valeur, résultat |
| 9 | État des services | 10 services, tâches automatiques, quotas réels, liens vers les journaux |
| 10 | Sauvegardes | Procédure chiffrée, déclaration des sauvegardes |

**Résultat du test d'interface** : 0 erreur. Fichiers : `tools/parametres-avances/resultats-interface.json` et `capture-restaurants.png`.

## F. E-mails collectifs : cause réelle trouvée, preuve de réception **pas encore obtenue**

**Cause.** Les 11 dernières tentatives (la dernière le 30/10) ont été refusées par le serveur avec le code `GMAIL_NOT_READY`. Aucune campagne n'a été créée depuis le 13/10.
- L'autorisation Google du compte d'envoi a expiré le 19/10, 6 jours après la connexion. C'est le comportement d'une application Google OAuth laissée en mode « Test ».
- La reconnexion du 15/11 n'a pas été menée jusqu'au bout.
- Défaut annexe : la base affichait encore « connecté ». Il est corrigé dans `admin-console-api`.

**Le reste de la chaîne a été vérifié et fonctionne.**
- File d'envoi, verrou, quotas, pas de renvoi en double.
- Statuts distincts : en attente, en cours, accepté, échec, résultat inconnu, reporté pour quota.
- Gmail ne renvoie pas d'accusé de livraison : « livré » ne peut donc pas être affiché, et ne l'est pas.
- Nouveau : désabonnements respectés, et pied de page « répondez STOP ».
- Gmail reste réservé aux campagnes et Resend aux e-mails automatiques.

**Ce qui manque, et dépend de vous.**
1. Dans Google Cloud, passez l'application OAuth en **« Production »**.
2. Dans votre administration, ouvrez **Sécurité et paramètres** puis **Connecter Gmail** ; allez jusqu'au bout avec `terangaresto221@gmail.com`.
3. Indiquez-moi l'adresse de test que vous contrôlez.

J'enverrai alors un e-mail de test et je vérifierai : réception, objet, expéditeur, liens, affichage sur téléphone, absence de doublon. **Je ne déclare pas les campagnes réparées avant cette preuve.**

## G. WhatsApp automatique

**Comparaison des solutions officielles**
| Solution | Abonnement | Coût par confirmation de commande (Sénégal) |
|---|---|---|
| **Meta Cloud API en direct (recommandée)** | aucun | environ 0,004 $, soit environ 2,4 FCFA (modèle « utilité ») |
| Twilio | aucun | tarif Meta + 0,005 $ par message |
| 360dialog | 49 € par numéro et par mois | tarif Meta, sans marge |

- Il faut un numéro dédié TerangaResto, un compte Meta Business et un modèle « nouvelle_commande » approuvé par Meta.
- Un seul numéro suffit pour prévenir tous les restaurants.
- Bibliothèques non officielles écartées.

**Rien n'est prêt aujourd'hui** : aucun compte n'a été créé et rien n'a été souscrit. Le contrôle global s'applique donc :
- WhatsApp est « désactivé pour toute la plateforme » dès l'application de la migration ;
- le bouton est verrouillé avec votre message personnalisable ;
- la base refuse toute réactivation, même par requête directe, et bloque tout envoi WhatsApp, même côté serveur ;
- l'e-mail reste disponible ;
- **aucun bouton WhatsApp manuel n'a été ajouté.**

Lors du test, la décision appliquée à tous a fait basculer **27 restaurants** de WhatsApp vers l'e-mail. Pour 25 d'entre eux, l'adresse confirmée du propriétaire a complété l'adresse de notification.

Le fournisseur se choisit dans Paramètres avancés (`meta_cloud`, `twilio`…) ; le code d'envoi est prêt dans `whatsapp-fournisseurs`.

## H. Tests de sécurité (transactions annulées)

Les résultats bruts sont dans `tools/securite/resultats/`.

| Domaine | Ce qui a été vérifié | Résultat |
|---|---|---|
| Abonnement | Premium sans paiement | refusé |
| | Création d'un restaurant | essai de 10 jours |
| | Paiement : mauvais montant / bon montant / avis en double | refusé / accepté / sans effet |
| Personnel | Auto-promotion | refusée |
| | Nommer un administrateur sans être propriétaire | refusé |
| Paiements | Wave ou Orange Money par un employé sans la section Paiements | refusé |
| | Même modification par un employé autorisé | accepté |
| Enregistrement | Enregistrement complet par le propriétaire | **1 ligne** (échouait avant) |
| | Adresse en double, réservée ou invalide | refusée |
| | Cuisine / autre restaurant / visiteur anonyme | refusés |
| | Employé « Paramètres » : textes d'accueil | acceptés |
| | Employé « Paramètres » : formule et paiements | refusés |
| Paramètres avancés | Lecture ou modification par un propriétaire, un employé ou un anonyme | refusées (42501) |
| | Table et journal | inaccessibles |
| | Désactivation de WhatsApp | appliquée |
| | Réactivation par requête directe | refusée avec votre message |
| | Envoi WhatsApp côté serveur | bloqué |
| | Canal e-mail | toujours choisissable |
| | Nouveau restaurant | e-mail par défaut, adresse renseignée |
| | Wave verrouillé | impact affiché (3/56 restaurants), mise en conformité, réactivation refusée, commande Wave refusée, commande en espèces acceptée |
| | Journal | inaltérable |
| Modèles | Variable inconnue / script | refusés |
| | Aperçu, activation | fonctionnent |
| | Prochain rappel J-5 | utilise le modèle actif, valeurs échappées |
| | Version 2, puis retour à la version 1 | fonctionnent |
| | Modèle « domaine » | rendu |
| | Archiver le modèle actif | refusé |
| Assistance | Employé qui accorde l'accès | refusé |
| | Lecture | ce restaurant seulement, liens de paiement masqués |
| | Modification en lecture seule | refusée |
| | Prix modifié avec autorisation | accepté et tracé |
| | Horaires hors périmètre, paiements, produit d'un autre restaurant | refusés |
| | Accès expiré ou fermé | refusé |
| | Journal | visible par le propriétaire et par l'administration |

## I. Suppression (restaurants de test créés dans la transaction)

**Données de test** : 3 restaurants, avec propriétaire, produits, catégorie, commandes, employé, avis, paiement, domaine, numéro WhatsApp et image.

**Protections**
| Vérification | Résultat |
|---|---|
| Restaurant ordinaire qui tente de lister ou supprimer | refusé |
| Sélection élargie après l'aperçu | refusée |
| Mauvaise phrase de confirmation | refusée |
| Identité non revérifiée | refusée |
| Confirmation rejouée | refusée |

**Suppression de 2 des 3 restaurants**
- 2 supprimés, 0 échec ; comptes propriétaires supprimés.
- Données restantes pour ces 2 restaurants : **0** produit, catégorie, commande, employé, avis, paiement, domaine et numéro.
- 2 fichiers placés en file d'effacement.
- 4 archives comptables anonymes conservées (obligation OHADA de 10 ans) : aucun nom ni e-mail.
- Le 3e restaurant est intact.

**Totaux commerciaux**
| Moment | Commandes | Ventes |
|---|---|---|
| Avant | 276 | 1 156 994 |
| Avec les restaurants de test | 282 | 1 180 994 |
| Après suppression | 278 | 1 164 994 (seul le 3e restaurant de test reste compté) |

- Le compteur « supprimés » passe à 2.
- L'historique ne contient ni nom ni e-mail.

## J. Non-régression

- **23 parcours** : 22 strictement identiques (texte, étapes, pixels, aucune nouvelle erreur).
- `demo-admin` : seul ajout, l'étape « Paramètres avancés », sans erreur.
- Une boucle de requêtes introduite par la carte « Assistance » a été **détectée et corrigée**. Le tableau de bord fait maintenant 15 requêtes au lieu de 13 : 2 petits appels de plus.
- Parcours ajoutés :
  - les 10 écrans de Paramètres avancés et la suppression de bout en bout dans l'interface : 0 erreur ;
  - le verrouillage de WhatsApp et de Wave dans le gestionnaire.

## K. Quotas (offre gratuite Supabase)

**Mesures réelles**
- Base : 305 Mo / 500 Mo, dont environ 284 Mo d'historique des tâches automatiques.
- Stockage : 80 Mo / 1 Go.
- Le trafic sortant n'est pas lisible depuis la base : il se consulte dans Supabase › Usage.

**Estimation pour 20 restaurants sur 30 jours**
| Hypothèse par restaurant | Activité normale (30 visites et 10 commandes par jour) | Activité forte (60 visites par jour) |
|---|---|---|
| Images | 2,7 – 7,2 Go | 5,4 – 14,4 Go |
| Total | ≈ 4 – 8,5 Go | ≈ 7 – 16 Go |
| Pour 30 restaurants | ≈ 6,5 – 13 Go | — |

- Le quota est de 5 Go non mis en cache + 5 Go en cache.
- 20 restaurants tiennent si les visiteurs sont surtout réguliers, ou s'il y a moins d'environ 15 visites par jour et par restaurant quand ce sont surtout de nouveaux visiteurs.
- **Recommandation, non appliquée** :
  - couvertures en 640 px ;
  - commandes du gestionnaire limitées à 30 jours, historique à la demande ;
  - mise à jour du seul produit modifié ;
  - suivi de commande toutes les 15 s, arrêté une fois la commande terminée.
- La page « État des services » affiche les compteurs réels disponibles ; aucun compteur n'est inventé.

## L. Liens

| Usage | Lien |
|---|---|
| Aperçu de la branche (commit `701ec97`) | https://treganga-restoo-9iz1o0kkh-jawliner-senegal.vercel.app |
| Production : site | https://www.terangaresto.com |
| Production : administration | https://www.terangaresto.com/?admin=1 |

- L'aperçu utilise la base réelle, où les migrations ne sont pas appliquées. Paramètres avancés y affiche donc « Migration non appliquée » : c'est attendu.
- La production reste le déploiement `dpl_4ZRXxwJxF2BZKrsD6bjHigxhnEdc`.

## M. Étapes à autoriser, dans l'ordre

1. **Appliquer les migrations 1 à 7** de la section C.
   - Changements de comportement : WhatsApp verrouillé pour tous ; Cuisine et Caissier ne modifient plus les numéros WhatsApp.
2. Depuis Paramètres avancés, **appliquer « WhatsApp désactivé » aux restaurants existants** (27 restaurants passent à l'e-mail).
3. **Déployer les fonctions serveur** : `admin-console-api` (diff), `admin-suppression-fichiers`, `clever-subscription-reminders` (correctif).
4. **Reconnecter Gmail** (vous), puis le **test de réception réelle** (moi).
5. **Publier la branche `finalisation/lancement` en production**, puis aligner `main` sur cette version et la protéger.
6. Plus tard :
   - compte Meta Business, numéro dédié et modèle approuvé pour WhatsApp automatique ;
   - optimisations des quotas ;
   - première sauvegarde chiffrée dans un dépôt privé ;
   - un paiement PayTech réel de bout en bout.

## Verdict

| Question | Réponse |
|---|---|
| Accueillir les 20 premiers restaurants ? | **Oui, après les étapes 1 à 5.** Pas avant : les failles ne sont pas encore corrigées en production. |
| Commandes enregistrées et gérées correctement ? | **Oui.** L'enregistrement et la gestion ne sont pas touchés (23 parcours identiques). Les restaurants sont prévenus par e-mail. |
| E-mails collectifs fonctionnels ? | **Pas encore prouvé.** La cause est identifiée ; il faut reconnecter Gmail, puis faire le test de réception. |
| WhatsApp automatique opérationnel ? | **Non.** |
| WhatsApp correctement verrouillé pour tous ? | **Oui, une fois la migration appliquée** : verrouillage testé, contournement impossible, e-mail indépendant. |
| L'administration avancée contrôle-t-elle vraiment canaux et réglages ? | **Oui** : contrôles appliqués par la base, testés. |
| Supprimer les restaurants de test sans laisser leurs ventes dans les statistiques ? | **Oui** (testé). Les images sont effacées dès que la fonction `admin-suppression-fichiers` est déployée. |
| Prêt pour le lancement commercial ? | **Pas aujourd'hui.** Il le sera après les étapes 1 à 5, le test de réception Gmail et un paiement PayTech réel validé. |
