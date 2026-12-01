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




## 11. PayTech — paiement réel du 01/12/2026 : ⑤ VALIDÉ DE BOUT EN BOUT
| Contrôle | Preuve en production |
|---|---|
| Transaction | `payments` : référence `starter_d1773df1-…_1792939579824_d41c5379`, restaurant « Pape Diop ». La page de paiement a réutilisé la tentative en attente créée le 25/10 (récupération prévue par le code) |
| Notification PayTech | journal `paytech-webhook` à 11:34:52 : « notification reçue », `type_event = sale_complete`, `application/x-www-form-urlencoded` |
| Signature | « IPN authentifiée via HMAC » (11:34:52) |
| Montant | **4 000 FCFA** = montant enregistré (contrôle strict passé). C'est le tarif Starter mensuel actuel, celui affiché sur le site et dans la page de paiement (le chiffre de 3 000 FCFA de mes rapports précédents était faux) |
| Confirmation | `status = confirmed`, `confirmed_at = 2026-12-01 11:34:54` ; journal « paiement finalisé, already_confirmed: false » (11:34:54) |
| Activation | restaurant : `plan = starter`, `subscription_status = active`, `billing_cycle = monthly`, `last_renewed_at = 11:34:54` |
| Durée et nouvelle échéance | payé avant l'échéance du 01/12 à 16:54 → **31/12/2026 à 16:54:32**, soit l'ancienne échéance + 30 jours exactement (cumul correct, aucun jour perdu) |
| Doublons | 1 seule ligne pour cette référence ; 1 seul paiement confirmé en 24 h ; plus aucune tentative en attente pour ce restaurant |
| Effet secondaire à connaître | la tentative du 25/10 portait le code ambassadeur **ABOU24** : une commission de **800 FCFA** a été inscrite automatiquement dans `ambassador_ledger`. C'est le comportement du code, mais vous avez payé votre propre abonnement. À vous de décider s'il faut la conserver ou l'annuler |

**Contre-vérification programmée du 01/12 à 17:20 UTC (lecture seule, rien n'a été modifié) :**
- toujours un seul paiement confirmé depuis le 30/11 à 23:45, pour cette seule référence, et aucune tentative en attente ;
- un seul passage de `paytech-webhook` (11:34:52 → 11:34:54, réponse 200) ;
- le restaurant est toujours `starter` / `active`, avec une échéance au 31/12/2026 à 16:54:32 ; il n'a donc pas expiré à 16:54.

Incohérence trouvée, sans effet sur le paiement : les e-mails de rappel d'abonnement indiquent encore « Starter : 3 000 FCFA / Premium : 7 000 FCFA », alors que les tarifs actuels sont 4 000 et 8 000 FCFA.

## 10. Relevés réels du 30/11 à 23:50 UTC — tableaux de bord Supabase et Vercel

### Supabase › Usage, organisation « JAWLINER SENEGAL » — **offre gratuite**, cycle du 30/11 au 30/12/2026
⚠️ **Bandeau affiché :** « Votre période de grâce a expiré le 21 novembre 2026. La politique d'utilisation équitable s'applique désormais. Si votre organisation a dépassé son quota, vos projets peuvent être restreints et les requêtes recevront un code d'erreur 402. »
Le prochain dépassement entraînera donc un **blocage immédiat**, sans délai de grâce.

| Ressource | Consommé (1er jour du cycle) | Quota gratuit | Quota Pro |
|---|---|---|---|
| Trafic sortant **non mis en cache** | **0,242 Go (5 %)** | 5 Go | 250 Go (puis 0,09 $/Go) |
| Trafic sortant **mis en cache** | 0,002 Go (< 1 %) | 5 Go | 250 Go (puis 0,03 $/Go) |
| Taille de la base | **0,338 Go (68 %)** | 0,5 Go | 8 Go par projet (puis 0,125 $/Go) |
| Stockage de fichiers | 0,044 Go (4 %) | 1 Go | 100 Go |
| Appels de fonctions Edge | 486 (< 1 %) | 500 000 | 2 000 000 |
| Utilisateurs actifs mensuels | 2 | 50 000 | 100 000 |
| Connexions temps réel simultanées (pic) | 4 / 200 | 200 | 500 |
| Ingestion des journaux | 0,009 Go | 1 Go | — |

**Ce que montrent ces relevés :**
- **Les deux catégories de trafic sont distinctes, et c'est le trafic non mis en cache qui compte.** Presque tout passe aujourd'hui en non mis en cache : 0,242 Go contre 0,002 Go, car le CDN est rarement sollicité avec peu de visiteurs.
- J'ai corrigé mon estimation en conséquence : le trafic des images des vitrines doit être compté presque entièrement dans le quota non mis en cache.
- Ce premier jour a consommé 0,242 Go avec très peu de vrais visiteurs. Ce volume comprend environ 0,07–0,08 Go de téléchargements ponctuels liés à la migration des images, ainsi que la console d'administration et l'audit.
- **Consommation de fond sans clients :** environ 0,1–0,16 Go par jour, soit **3 à 5 Go par mois à elle seule**.

### Estimation révisée — 20 restaurants pendant 30 jours (trafic non mis en cache)
| Scénario | Vitrines et gestionnaires | Plus la consommation de fond | Total sur 30 jours | Offre gratuite (5 Go) | Offre Pro (250 Go) |
|---|---|---|---|---|---|
| Utilisation normale (25 visiteurs par jour et par restaurant) | ≈ 7,5 Go | 3–5 Go | **≈ 10–12 Go** | **bloquée vers le 12e–15e jour** | ≈ 5 % → marge × 20 |
| Plusieurs commandes par jour (10 par jour et par restaurant) | ≈ 7,6 Go | 3–5 Go | ≈ 11–13 Go | bloquée vers le 12e–14e jour | ≈ 5 % |
| Forte activité (80 visiteurs par jour et par restaurant) | ≈ 22 Go | 3–5 Go | ≈ 25–27 Go | **bloquée vers le 5e–6e jour** | ≈ 11 % → marge × 9 |
| Campagne publicitaire (≈ 3 000 visiteurs par jour) | ≈ 70 Go | 3–5 Go | ≈ 75 Go | **bloquée en 1 à 2 jours** | ≈ 30 % → marge × 3 |

**Base de données :** 68 % utilisés. 279 Mo viennent de l'historique des tâches, pour 36 Mo de données vivantes. Les 20 restaurants ajouteraient environ 10 Mo par mois. Sur l'offre gratuite, la marge est de 162 Mo ; avec Pro (8 Go), il n'y a plus aucun risque.

### Réponse définitive
- **Les quotas actuels ne peuvent pas supporter 20 restaurants pendant 30 jours.** Le premier quota dépassé est le **trafic sortant non mis en cache**, vers le 12e–15e jour en utilisation normale et en 1 à 2 jours pendant une campagne. Comme le délai de grâce a expiré, le blocage 402 serait immédiat et toucherait vitrines, commandes, paiements et e-mails.
- **Supabase Pro est obligatoire avant le BOOSTER.**
  - **Prix affiché : 25 $ par mois**, premier projet compris (projets supplémentaires à partir de 10 $ par mois).
  - **Contenu :** 250 Go de trafic non mis en cache, 250 Go de trafic mis en cache, base de 8 Go, 100 Go de fichiers, 100 000 utilisateurs actifs par mois, sauvegardes quotidiennes conservées 7 jours, journaux conservés 7 jours, assistance par e-mail.
  - **Marge :** environ 20 fois en utilisation normale, et 3 fois pendant une campagne.
- **Comment souscrire :** l'organisation est gérée par la place de marché Vercel (« Les plans d'organisation sont gérés par Vercel Marketplace »). Le changement se fait par le bouton « Modifier mon forfait sur la place de marché Vercel », à partir de Supabase › Facturation › Changer d'abonnement › Pro.

### Vercel › Facturation, équipe « JAWLINER SENEGAL »
- **Offre active : Hobby** (« Plan de loisirs — Actif »). Cette offre est réservée à un usage personnel et non commercial : **elle ne permet pas d'exploiter commercialement TerangaResto.**
- **Offre Pro affichée : 20 $ par mois**, avec 20 $ de crédit d'utilisation inclus chaque mois. Elle comprend le CDN à tarif fixe avec protection contre les pics de trafic, la collaboration d'équipe, l'observabilité et le pare-feu applicatif (WAF).
- **Attention :** les machines de compilation « Elastic » sont activées par défaut sur Pro et peuvent entraîner des frais de compilation (couverts par le crédit pour un site statique comme TerangaResto).
- Moyen de paiement déjà enregistré : Visa prépayée •••• 6110, valable jusqu'en mai 2027.
- **Où souscrire :** Vercel › Settings › Billing › « Mise à niveau ». Les domaines et les DNS ne changent pas.

## 0. Mise à jour du 30/11 à 23:45 UTC — tests réels validés
- **Notification réelle de commande : ⑤ VALIDÉE.**
  - Restaurant « Pape Diop » : canal `email` activé par le restaurant, adresse pdiop4656@gmail.com vérifiée.
  - Commande n° 1037 enregistrée à 23:32:38, total 1 000 FCFA.
  - Ligne `tr_envois_email_commande` au statut **`envoye`** à 23:32:40, soit 2,4 s plus tard.
  - Réception dans la boîte confirmée par l'administrateur.
  - Seul ce restaurant a activé l'e-mail ; les 31 autres n'ont pas été touchés.
- **E-mail de test d'un modèle : ⑤ VALIDÉ** (voir le tableau ci-dessous).
- **PayTech :** aucun nouveau paiement à 23:45 (0 paiement depuis 48 h). La vérification aura lieu dès que le paiement est fait (section 6).

## 6. PayTech — ce qui sera contrôlé dès le paiement
1. Ligne `payments` : montant de 3 000 FCFA (Starter mensuel), statut passé de `pending` à `confirmed`, `confirmed_at` renseigné.
2. Journaux de `paytech-webhook` : réponse 200, « IPN authentifiée » (HMAC ou SHA256), « paiement finalisé ».
3. Restaurant : `subscription_status = active`, `plan = starter`, `last_renewed_at` égal à l'heure de confirmation.
4. Nouvelle échéance :
   - si vous payez avant le 01/12 à 16:54, elle doit être l'**ancienne échéance + 30 jours**, soit le 31/12 à 16:54 ;
   - si vous payez après, elle doit être l'heure du paiement + 30 jours.
5. Pas de double activation : un seul paiement `confirmed` pour cette référence.
6. Centre de pilotage : « Paiements confirmés (30 j) : 1 », et l'alerte « paiement non vérifié » disparaît.

## 7. Supabase — peut-il supporter 20 restaurants pendant 30 jours ?

### Mesures réelles (journaux Supabase des dernières 24 h, base et stockage)
| Ressource | Mesure réelle | Limite de l'offre gratuite |
|---|---|---|
| Base PostgreSQL | 308 Mo (dont 279 Mo d'historique des tâches pour 36 Mo de données vivantes) ; commandes ≈ 225 octets chacune | 500 Mo |
| Stockage de fichiers | 77 Mo (images 3,3 Mo, originaux de migration 64 Mo, avatars 9 Mo) | 1 Go |
| Images servies par Supabase (24 h) | 60 requêtes, 4,8 Mo, dont seulement 22 % depuis le cache du CDN | trafic : 5 Go non mis en cache + 5 Go en cache par mois |
| Une image de produit ou de logo | 78 Ko en moyenne (WebP) ; vignettes 640 px seulement pour 3 images sur 44 | — |
| Appels de l'API base de données (24 h) | 2 319 requêtes, réponses de quelques Ko (texte) | compris dans le trafic |
| Connexions (Auth, 24 h) | 685 requêtes | 50 000 utilisateurs actifs par mois |
| Fonctions Edge (24 h) | environ 1 000 appels (dont ambassadeurs 338, console 188) | 500 000 par mois |
| Notification de commande | 1 appel par commande ; l'e-mail passe par Resend et ne compte pas dans le trafic Supabase | — |

Le compteur cumulé du mois n'est lisible que dans Supabase › Usage, que je ne peux pas consulter. Le blocage s'est levé le 30/11 entre 02:05 et 03:01, ce qui laisse penser que le compteur a été remis à zéro à ce moment-là.

### Estimation pour 20 restaurants sur 30 jours
Hypothèse principale : une première visite de vitrine charge environ 0,8 Mo d'images (logo, couverture et une dizaine de photos à 78 Ko). Les visites suivantes passent par le cache du navigateur (1 an). On compte aussi environ 40 Ko d'API par visite et 0,5 Mo par session de gestionnaire.

| Scénario | Hypothèse | Trafic sur 30 jours | Le premier quota dépassé | Blocage estimé |
|---|---|---|---|---|
| Utilisation normale | 25 visiteurs par jour et par restaurant, la moitié nouveaux ; 3 sessions de gestionnaire par jour | ≈ 7,5 Go (≈ 250 Mo/jour) | trafic sortant | **vers le 18e–22e jour** |
| Plusieurs commandes par jour | identique, plus 10 commandes par jour et par restaurant (6 000 commandes) | ≈ 7,6 Go : les commandes ajoutent moins de 0,1 Go ; c'est la visite de la vitrine qui coûte | trafic sortant | vers le 18e–20e jour |
| Forte activité | 80 visiteurs par jour et par restaurant | ≈ 22 Go | trafic sortant | **vers le 6e–7e jour** |
| Campagne publicitaire | environ 3 000 visiteurs par jour au total | ≈ 70 Go | trafic sortant | **en 2 à 3 jours** |

Les autres ressources gardent de la marge sur 30 jours dans tous les scénarios :
- base : environ +10 Mo ;
- stockage : environ +35 Mo pour 20 nouveaux menus ;
- fonctions Edge : moins de 10 % du quota ;
- comptes : moins de 1 %.

### Réponses
- **Les quotas actuels peuvent-ils supporter 20 restaurants pendant 30 jours ? Non, pas de façon fiable.** Même en activité normale, l'estimation dépasse le quota de trafic avant la fin du mois. Il ne reste aucune marge de sécurité : on est à environ 150 % du quota.
- **Le premier quota dépassé est le trafic sortant**, à cause des images des vitrines. C'est lui qui a provoqué le blocage 402 du 29/11.
- **Que se passe-t-il quand il est dépassé ?** Supabase répond 402 sur tout le projet : vitrines, commandes, paiements PayTech et e-mails. C'est exactement le blocage du 29/11.
- **Faut-il passer à Supabase Pro avant le BOOSTER ? Oui, obligatoirement.**
  - Pro coûte 25 $ par mois et comprend 250 Go de trafic, une base de 8 Go, 100 Go de stockage et des sauvegardes quotidiennes.
  - Pour une campagne publicitaire, gardez le plafond de dépenses activé, car il évite toute facture surprise. Avec ce plafond, Pro laisse encore plus de 3 fois de marge dans le scénario « campagne ».
  - C'est votre décision, depuis Supabase › Billing. Je n'ai rien modifié.

## 8. Vercel — usage commercial
Aucune facturation n'existe pour l'équipe « JAWLINER SENEGAL » (l'API Vercel répond « costs_not_found » pour octobre et novembre). L'équipe est donc **très probablement sur l'offre gratuite Hobby**. Les conditions de Vercel réservent cette offre à un usage personnel et non commercial.
**Vendre des abonnements TerangaResto demande l'offre Vercel Pro (20 $ par mois et par membre).** C'est votre décision, dans Vercel › Settings › Billing.

## 9. Verdict final BOOSTER : **PRÊT AVEC QUELQUES CONDITIONS — GO différé**
| Condition fixée | État |
|---|---|
| Sécurité validée | ✅ ③ ④ |
| Inscription et création de restaurant | ✅ ⑤ |
| Commandes fonctionnelles | ✅ ⑤ (commande n° 1037) |
| Notification de commande reçue réellement | ✅ ⑤ |
| Administration opérationnelle | ✅ ④ ; test des modèles ⑤ |
| Aucun incident critique non résolu | ✅ (droits du déclencheur, permissions et affichage du canal corrigés) |
| Paiement PayTech récent de bout en bout | ✅ ⑤ le 01/12 à 11:34 (section 11) |
| Quotas suffisants pour l'activité prévue | ❌ relevé réel : offre gratuite, délai de grâce expiré, blocage estimé vers le 12e–15e jour → **Supabase Pro (25 $ par mois)** |
| Hébergement compatible avec un usage commercial | ❌ relevé réel : Hobby actif → **Vercel Pro (20 $ par mois)** |
| Sauvegarde externe restaurée avec succès | ❌ en attente des secrets GitHub (le flux est prêt) |

**Réponse à votre question :** aujourd'hui, TerangaResto **ne peut pas** faire tourner 20 restaurants pendant un mois sans interruption évitable. La seule cause est le quota de trafic de l'offre gratuite de Supabase ; le code n'est pas en cause.
Avec Supabase Pro, Vercel Pro, un paiement PayTech validé et une sauvegarde restaurée, toutes les conditions seront remplies et je donnerai le GO.

## 1. Ce qui a été corrigé ou complété pendant la mission
Toutes ces opérations sont réversibles. Aucune donnée de restaurant n'a été modifiée.

| Élément | État avant | Problème constaté (vérifié 3 fois) | Correction | Ressources / commit | Tests | Résultat en production | Retour arrière |
|---|---|---|---|---|---|---|---|
| Permissions des employés | Seule l'interface contrôlait les droits | Un employé « Cuisine », sans permission catalogue, pouvait modifier 20 produits et les paramètres (reproduit sur la vraie base) | Contrôle dans la base pour les produits, les catégories, les paramètres et l'identité visuelle | `20261201_permissions_employes.sql`, `b6bca24` | ③ 6 profils d'employé, 8 contournements, isolation | ④ appliqué à 22:57 ; données identiques (empreintes) | `…_retour.sql` |
| Droit manquant sur le déclencheur des restaurants | Les enregistrements du gestionnaire échouaient depuis 18:28 (journaux) | `permission denied for function tr_fonction_valeur_imposee` | Droit d'exécution ajouté | `20261201_correctif_droits_declencheur.sql`, `37d1e84` | ③ | ④ plus aucune erreur depuis 20:55 | révocation documentée |
| Affichage du canal e-mail | « aucun canal » était traité comme « e-mail » | Le gestionnaire affichait « Gmail actif » à tort | Le site affiche ce que contient la base ; le serveur vérifie le choix du restaurant | `22d2f9b`, fonction `send-order-email` v62 | ② ③ | ④ | version 61 conservée dans le fichier |
| Verrous de canaux pendant l'assistance | L'administrateur pouvait activer WhatsApp en contournant le blocage | Reproduit | Règles du restaurant appliquées pendant l'assistance | `20261201_assistance_regles_canaux.sql` | ③ 15 contrôles | ④ | `…_retour.sql` |
| Test d'envoi des modèles | Absent | — | Fonction `admin-modele-test` : envoi uniquement à l'administrateur connecté, 10 par heure au maximum, inscrit au journal | `acd4cf7` | ③ ④ | **⑤ VALIDÉ** : envoi accepté par Resend (`01a22ec2-…`) à 23:20:29, variables remplacées, journal `modele_email · test:f34840c5…` ; **réception confirmée par l'administrateur** | fonction supprimable |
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
