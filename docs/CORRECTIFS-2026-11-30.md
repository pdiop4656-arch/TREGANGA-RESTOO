# TerangaResto — Correctifs de sécurité et préparation des premiers clients (30/11/2026)

**Statut : rien n'a été publié en production.** La production reste `dpl_4ZRXxwJxF2BZKrsD6bjHigxhnEdc` (commit `9e325ce`). Aucune migration n'a été appliquée, aucune donnée modifiée, `main` est intact (`a816971`), rien n'a été fusionné.

| Branche | Commit | Contenu |
|---|---|---|
| `securite/roles-abonnements` | `5044eea` | migration de sécurité préparée + banc de tests annulés |
| `whatsapp/secours` | `bdbbe91` (+ ce rapport) | solution WhatsApp de secours + politique de lecture préparée |

Les deux branches partent de `feature/separation-site-gestionnaire` (production actuelle) et sont indépendantes.
Un envoi de branche crée seulement un aperçu Vercel, jamais une mise en production.

---

## A. Les trois failles — corrigées sur la branche (non appliquées)

Fichier : `supabase/migrations-preparees/20261130_securite_roles_abonnements.sql`.
La protection est **dans la base** : droits SQL, déclencheurs et politiques. Elle ne dépend pas seulement de l'interface.

**Faille 1 — Premium sans paiement**
- Les visiteurs et les utilisateurs connectés n'ont plus le droit d'insérer directement dans `restaurants` :
  `revoke insert … from anon, authenticated`.
- La création passe obligatoirement par `create_my_restaurant()`, qui force un essai de 10 jours.
- Un déclencheur refuse toute modification par le navigateur de ces champs :
  - `subscription_status`, `current_period_end`, `trial_ends_at`, `last_renewed_at`, `billing_cycle`, `owner_id`.
- Changer de formule (`plan`) est réservé au propriétaire ou à un administrateur.
- `payments` n'est plus modifiable depuis le navigateur.
- Seul le serveur, à la réception de l'avis PayTech signé, peut activer un abonnement :
  `paytech-webhook` → `tr_finalize_subscription_payment`.

**Faille 2 — Un employé se promeut administrateur**
- Suppression de la politique trop large `staff_owner_manage`.
- Un déclencheur refuse :
  - de modifier ses propres rôle, permissions ou statut ;
  - de déplacer un employé vers un autre restaurant ;
  - de nommer un Administrateur, sauf pour le propriétaire.
- Un administrateur garde la gestion des autres employés non administrateurs.

**Faille 3 — Un employé modifie les numéros Wave / Orange Money**
- Les moyens de paiement (`payment_toggles`) ne sont modifiables qu'avec :
  - la section **Paiements**, ou
  - le rôle propriétaire / Administrateur.
- Le canal de notification, l'activation des notifications et le téléphone exigent la section **Paramètres**.
- Le reste de l'enregistrement général fonctionne comme avant.

**Changement de comportement à valider :** les destinataires WhatsApp des commandes ne sont plus modifiables que par une personne ayant la section Paramètres. Aujourd'hui, tout employé le peut.
- Les rôles Cuisine et Caissier gardent la **lecture**.
- Ils perdent la **modification**.
- Aucun rôle existant n'est renommé et aucune permission enregistrée n'est changée.

## B. Preuves des tests

Tous les tests ont tourné sur la base réelle dans un bloc qui se termine par une erreur volontaire. **La transaction entière est annulée**, y compris l'installation de la migration.
Script : `tools/securite/banc_annule.py` + `tools/securite/tests_securite.plpgsql`.

| # | Test | Attendu | Avant correctif | Après correctif |
|---|---|---|---|---|
| 1 | Créer un restaurant « active » directement | refus | **accepté** | refusé (42501) |
| 1b | Création normale | essai de 10 jours | — | `trialing`, 10 jours, pas de fin de période |
| 2 | Passer son abonnement à `active` / +1 an | refus | — | refusé (42501) |
| 2b | Changer de formule sans payer | refus | — | refusé (42501) |
| 3 | Employé : s'attribuer Administrateur, toutes les permissions, se réactiver | 0 ligne | **accepté** | 0 ligne |
| 4 | Employé sans section Paiements : changer Wave | refus | **accepté** | refusé (42501) |
| 5 | Idem pour Orange Money | refus | **accepté** | refusé (42501) |
| 6 | Cuisine met à jour une commande | autorisé | — | 181 lignes |
| 6b | Enregistrement général sans toucher aux paiements | autorisé | — | 1 |
| 6c | Cuisine change le canal de notification | refus | **accepté** | refusé (42501) |
| 6d / 6e | Employé ayant Paiements, ou Administrateur, change Wave | autorisé | — | 1 / 1 |
| 6f | Un administrateur (non propriétaire) nomme un autre administrateur | refus | **accepté** | refusé (42501) |
| 7 | Propriétaire : paiements, employés, nommer un admin, supprimer | autorisé | — | 1 / 1 / 1 / 1 |
| 8a | Un utilisateur appelle la finalisation de paiement | refus | — | refusé (42501) |
| 8b | Avis de paiement avec un mauvais montant | refus | — | `PAYMENT_AMOUNT_MISMATCH` |
| 8c | Avis de paiement valide (simulé côté serveur, annulé) | activation | — | formule starter, +30 jours |
| 8d | Second avis identique | sans effet | — | `already_confirmed = true` |

**Contrôle réel du point d'entrée PayTech** : un appel non signé ou avec une fausse signature reçoit `401 Signature invalide`. Aucune donnée n'est touchée.
**PayTech n'est pas déclaré entièrement testé.** Seul un vrai paiement de bout en bout, que vous autoriseriez, le prouverait.

**Vérification après tests (production intacte)** :
- 0 fonction ou déclencheur ajouté ;
- `staff_owner_manage` toujours présent ;
- 55 restaurants, 110 paiements, 276 commandes, 0 ligne d'audit ;
- personnel identique ;
- Pape Diop toujours actif jusqu'au 01/12 16:54 ;
- 13 destinataires WhatsApp.

## C. Fichiers et migrations

- `supabase/migrations-preparees/20261130_securite_roles_abonnements.sql` : 18 instructions, retour arrière complet en fin de fichier.
- `supabase/migrations-preparees/20261130_whatsapp_etat_notifications.sql` : lecture de l'état des notifications par l'équipe du restaurant.
- `tools/securite/*` : banc de tests annulés, rejouable.
- Interface :
  - `commun/06-etat-application.js` : fonctions de lien `wa.me` ;
  - `commun/09-vitrine.js` : bouton de confirmation ;
  - `gestionnaire/10-navigation-domaines.js` : bloc WhatsApp de la fiche commande ;
  - empreintes de cache mises à jour.

## D. Non-régression

**Base de données (tests annulés)** :

| Test | Résultat |
|---|---|
| Vitrine publique | OK |
| Commande publique | n° 1037 créé puis annulé |
| Enregistrement par le propriétaire | OK |
| Cuisine lit le personnel | 3 lignes |
| Cuisine lit les destinataires | 2 lignes |
| Propriétaire supprime un destinataire | OK |

**Interface (23 parcours automatisés, branche `whatsapp/secours`)** :
- 20 parcours sont strictement identiques : texte, étapes, pixels, aucune nouvelle erreur, aucun fichier manquant.
- `demo-vitrine` (ordinateur et mobile) : seul écart, le nouveau bouton facultatif sur « Commande envoyée ». C'est attendu.
- `demo-admin` varie toujours à cause des dates du jour.

**Bug préexistant découvert (non corrigé, hors périmètre)** : l'enregistrement général du gestionnaire envoie `slug`, `hero_title` et `hero_subtitle`, colonnes que le navigateur n'a pas le droit de modifier.
- Conséquence : l'enregistrement complet du propriétaire échoue (42501). Sans ces trois champs, il réussit.
- Correctif proposé : retirer ces champs de l'envoi général, ou leur donner un enregistrement dédié côté serveur.
- **À autoriser.**

## E. WhatsApp de secours (branche `whatsapp/secours`)

Rien n'est envoyé automatiquement. Un lien `wa.me` ouvre WhatsApp avec un message prérempli : **le message ne part que si la personne appuie sur « Envoyer »**.

| Qui clique | Où | Ce qui se passe |
|---|---|---|
| Le client, facultatif | Écran « Commande envoyée » de la vitrine, seulement si le restaurant reçoit ses commandes par WhatsApp | WhatsApp s'ouvre sur **son** téléphone, vers le numéro du restaurant, avec le récapitulatif. La commande est **déjà** enregistrée avant. |
| Le restaurant | Fiche commande du gestionnaire : « Écrire au client » | WhatsApp s'ouvre sur l'appareil du restaurant, vers le client, avec la confirmation. |
| Le restaurant | Fiche commande : « Partager la commande » | WhatsApp s'ouvre sans destinataire ; il choisit la cuisine, le livreur ou un groupe. |
| Personne | Fiche commande : état de la notification automatique | Affiche « envoyée ✓ », « en cours… », « en échec (motif) — utilisez Partager » ou « aucune trace ». |

**Retrouver la commande** : toute commande est enregistrée dans TerangaResto avant tout envoi WhatsApp.
- Elle apparaît dans le gestionnaire en temps réel, avec une alerte du navigateur, tant que l'onglet est ouvert.
- **Si le gestionnaire est fermé**, rien ne sonne. La commande s'affiche à la prochaine ouverture.
- C'est pourquoi le bouton client facultatif reste utile tant que l'envoi automatique est en pause.

**Dépendance importante** : sans la politique `20261130_whatsapp_etat_notifications.sql`, la base renvoie une liste vide. L'interface afficherait alors toujours « aucune trace », ce qui est trompeur.
- Il faut **appliquer la migration avant de publier l'interface**.
- Test annulé de cette politique :

| Qui lit | Résultat |
|---|---|
| Propriétaire, avant | 0 ligne |
| Propriétaire, après | 2 lignes |
| Propriétaire, écriture | refusée (42501) |
| Autre restaurant | 0 ligne |
| Visiteur anonyme | 0 ligne |

**Liens générés** (vérifiés dans le gestionnaire de démonstration) :
- `https://wa.me/221700000010?text=Bonjour Awa N., Chez Fatou (démo) a bien reçu votre commande. / Commande #1001 / … / Total : 5 500 FCFA / …`
- `https://wa.me/?text=Nouvelle commande — Chez Fatou (démo) / …`

## F. Envoi automatique officiel : WhatsApp Cloud API (Meta)

- **Tarifs** (changement du 1er octobre 2026) :
  - 1 000 messages « service » gratuits par numéro et par mois.
  - Les modèles « utilité », comme une confirmation de commande, sont **tous payants**.
  - Ordre de grandeur pour le Sénégal : environ 0,004 $ par message utilité, soit environ 2,4 FCFA. Ce tarif est à reconfirmer sur la grille officielle au moment de l'inscription.
- **Contrainte clé pour TerangaResto** : prévenir un restaurant d'une nouvelle commande est un message *à l'initiative de l'entreprise*.
  - Il exige un **modèle approuvé**, donc payant.
  - Exception : le destinataire a écrit au numéro dans les 24 dernières heures.
  - Ordre de grandeur : 6 000 commandes par mois ≈ 14 400 FCFA par mois.
- **Numéro** : il faut un numéro dédié à TerangaResto, qui reçoit un code de vérification.
  - Un numéro enregistré sur l'API ne peut plus servir dans l'application WhatsApp classique.
  - La « coexistence » avec WhatsApp Business App passe par un partenaire.
  - Il faut aussi un compte Meta Business, idéalement vérifié pour lever les limites d'envoi.
- **Plusieurs restaurants** : un seul numéro TerangaResto suffit pour prévenir tous les restaurants, sans qu'ils créent quoi que ce soit.
- **Risque de suspension** : faible avec l'API officielle. Les bibliothèques non officielles (Baileys, whatsapp-web.js) sont écartées.
- **Travail d'intégration** :
  - remplacer l'appel `callWasender` de la fonction v29 par un appel `POST /{phone_number_id}/messages` avec un modèle ;
  - ajouter un secret dans Supabase (jeton Meta) ;
  - ajouter un webhook de statut, facultatif.
  - Estimation : une journée, plus le délai d'approbation du modèle par Meta.
- **Rien n'a été créé ni souscrit.** La création du compte Meta et du numéro vous revient.

## G. Quotas Supabase (offre gratuite) — 20 et 30 restaurants sur 30 jours

**Hypothèses par restaurant et par jour** :
- 30 visites de vitrine ;
- 10 commandes ;
- 10 ouvertures du gestionnaire ;
- suivi de commande ouvert environ 10 minutes.

Les tailles moyennes ont été mesurées sur les données réelles.

**D'où vient « 2,7 à 7,2 Go d'images » pour 20 restaurants**
- 20 restaurants × 30 visites × 30 jours = **18 000 visites**.
- Visiteur déjà venu, ou qui ne descend pas dans le menu : logo 28 Ko + couverture 124 Ko ≈ **150 Ko**, soit 18 000 × 0,15 Mo = **2,7 Go**.
- Nouveau visiteur qui fait défiler le menu : 150 Ko + environ 5 vignettes de 49 Ko ≈ **400 Ko**, soit 18 000 × 0,4 Mo = **7,2 Go**.

| Poste (30 jours) | 20 restaurants | 30 restaurants |
|---|---|---|
| Images | 2,7 – 7,2 Go | 4,1 – 10,8 Go |
| Données de vitrine (12,5 Ko par visite) | 0,23 Go | 0,34 Go |
| Gestionnaire : chargement de **toutes** les commandes (0,75 Ko par commande) | ≈ 0,7 Go | ≈ 1,5 Go |
| Suivi de commande (≈ 0,8 Ko toutes les 8 s pendant 10 min) | ≈ 0,36 Go | ≈ 0,54 Go |
| **Total** | **≈ 4,0 – 8,5 Go** | **≈ 6,5 – 13,2 Go** |

**Quota** : 5 Go de trafic non mis en cache + 5 Go mis en cache.
- Les images servies depuis le cache du CDN comptent dans le second quota.
- La répartition réelle entre les deux ne peut pas être mesurée à l'avance.

**Conditions précises.** Les données hors images représentent environ 1,3 Go pour 20 restaurants. Il reste donc environ 3,7 Go non mis en cache pour les images.

| Situation | Limite tenue par l'offre gratuite |
|---|---|
| 20 restaurants, visiteurs surtout nouveaux (400 Ko) | **≤ 15 visites par jour et par restaurant** |
| 20 restaurants, visiteurs surtout réguliers (150 Ko) | **≤ 41 visites par jour et par restaurant** |
| 30 restaurants | environ 9 visites/jour (nouveaux) ou 25 visites/jour (réguliers) par restaurant |
| Avec une bonne part des images servies par le cache | ces seuils peuvent presque doubler, sans garantie |

- **Ne suffit pas** : campagne publicitaire, ou 30 restaurants actifs avec des menus riches en photos.
- **Autres limites** :

| Limite | 20 restaurants | 30 restaurants |
|---|---|---|
| Realtime : 200 connexions simultanées | ≈ 140 en pointe, OK | ≈ 210 en pointe, **dépassement possible** |
| Base de données : 500 Mo | 304 Mo aujourd'hui, + ≈ 18 Mo de commandes par mois | idem, OK plusieurs mois |
| Fonctions : 500 000 appels | ≈ 28 000 par mois, OK | OK |

**Optimisations étudiées, non appliquées** (à autoriser) :
1. Ne charger dans le gestionnaire que les 30 derniers jours de commandes, avec un chargement à la demande pour l'historique.
2. Une couverture de vitrine en version 640 px. Gain de 70 à 80 Ko par visite.
3. Après une modification de stock, recharger seulement le produit concerné, pas toute la vitrine.
4. Suivi de commande toutes les 15 s, arrêté une fois la commande terminée.
5. En-têtes de cache longs sur les images, qui ne changent pas de nom.

## H. Sauvegardes (rien n'a été lancé)

L'offre gratuite **n'a aucune sauvegarde automatique**. Proposition :

1. **Export** : `supabase db dump`, à faire séparément pour les rôles, le schéma et les données.
   - Exclure `cron.job_run_details` (284 Mo d'historique) et `net._http_response`.
   - Taille attendue : quelques Mo.
2. **Chiffrement** avec `age` (ou `gpg`) sur une **clé publique**.
   - La **clé privée reste hors ligne**, chez vous, par exemple dans un gestionnaire de mots de passe.
   - Elle ne va jamais dans un dépôt.
3. **Stockage** : un **nouveau dépôt privé** ou un stockage externe. **Jamais le dépôt public actuel.**
4. **Fréquence** : chaque semaine, et avant chaque migration.
   - Automatisable par une GitHub Action dans le dépôt privé, avec la chaîne de connexion en secret.
   - Vous saisissez vous-même le mot de passe de la base : je ne le manipule pas.
5. **Images** : export séparé du bucket de stockage, chiffré de la même façon.
6. **Test de restauration** sur une base **séparée** (PostgreSQL local ou projet de test), **jamais sur la production**.
   - Puis comparaison du nombre de lignes par table.

## I. GitHub et Vercel

**Constat** :
- La **branche de production Vercel est `main` (`a816971`, ancien code)**. La production actuelle a été publiée manuellement depuis `feature/separation-site-gestionnaire`.
- **Risque** : tout envoi sur `main` republierait automatiquement une version dérivée de l'ancien code.
- `main` **n'est pas protégée**.
- Le dépôt est **public**.

**Plan proposé** (rien n'a été changé) :
1. Après votre validation, ouvrir une demande de fusion `feature/separation-site-gestionnaire` → `main`.
   - `main` est un ancêtre direct de cette branche, donc avance rapide sans conflit (46 commits).
   - Vercel republie alors exactement la version déjà en ligne.
2. Fusionner ensuite `securite/roles-abonnements` et `whatsapp/secours` par demandes de fusion séparées.
3. Protéger `main` : fusion uniquement par demande de fusion, pas d'envoi forcé.
4. Garder `main` comme branche de production : c'est l'usage standard, donc on ne change pas Vercel.
5. Envisager de passer le dépôt en privé : il contient le schéma complet et la logique de sécurité.
   - Aucun secret n'y est, mais il facilite la recherche de failles.

## J. Ce qui attend votre autorisation

| # | Action | Risque | Ordre conseillé |
|---|---|---|---|
| 1 | Appliquer la migration de sécurité | Faible : testée, retour arrière fourni. Cuisine et Caissier perdent la modification des destinataires WhatsApp. | 1 |
| 2 | Corriger le bug d'enregistrement général (`slug` / `hero_*`) | Faible | 2 |
| 3 | Appliquer la politique d'état des notifications, puis publier le secours WhatsApp | Faible | 3 |
| 4 | Aligner `main` (avance rapide) et la protéger | Nul : même code qu'en ligne | 4 |
| 5 | Optimisations G1 à G5 | Moyen : à tester une par une | 5 |
| 6 | Sauvegardes : nouveau dépôt privé + clé de chiffrement | Nul | dès que possible |
| 7 | `VACUUM FULL` de l'historique cron | Verrou de table pendant l'opération | facultatif |
| 8 | Compte Meta et numéro dédié pour l'envoi automatique | Coût d'environ 2,4 FCFA par message | quand vous le décidez |
| 9 | Paiement PayTech réel de bout en bout | Paiement réel | avant le premier client payant |

Sources :
- [Tarifs WhatsApp Business Platform (Meta)](https://developers.facebook.com/documentation/business-messaging/whatsapp/pricing)
- [Enregistrement d'un numéro (Meta)](https://developers.facebook.com/documentation/business-messaging/whatsapp/business-phone-numbers/registration/)
- [Numéros professionnels (Meta)](https://developers.facebook.com/documentation/business-messaging/whatsapp/business-phone-numbers/phone-numbers/)
