# Retour arrière — procédure préparée le 29/11/2026 (avant toute mise en production)

Vérifié le 29/11/2026 entre 18:35 et 19:05 UTC. Aucune mise en production n'a été faite.

## 1. Les deux points de restauration

| | Point « 27 novembre » | Point « production juste avant le déploiement » |
|---|---|---|
| Référence Git | branche `baseline/2026-11-27` (créée sur GitHub le **27/11/2026 à 19:06:10 UTC**, non protégée) | branche `main` |
| Commit | `a816971863be9a30687bec6911d87fb0a28363ef` (« Add files via upload », 09/11/2026 14:34 UTC) | **le même** : `a816971` |
| Déploiement Vercel | — | `dpl_AAbHwuYhmSvZrA9pVoqnk3wvbfDQ` (créé le 09/11/2026 14:34 UTC, `isRollbackCandidate: true`) |
| Contenu servi | — | `index.html` servi = `a816971:index.html` **octet pour octet** (2 508 475 octets, SHA-256 `7b14b695…`, vérifié le 29/11) |
| Fichiers | `index.html` (monolithique, images en base64), `favicon.ico`, `favicon.png`, `sitemap.xml`, `README.md` | identiques |
| Configuration | aucun `vercel.json` | aucun `vercel.json` |

**Aujourd'hui les deux points sont identiques.** Ils ne divergeraient que si une autre mise en
production avait lieu entre-temps. Production précédente plus ancienne : `dpl_HHTX6j8omZnigxdNaiMyHsvKwyoP`
(`6d7c2c6`, 25/10/2026) — non retenue.

Fonctionnalités de `a816971` : tout le site actuel (vitrines, commande, suivi, avis, accueil,
tarifs, inscription, tableau de bord complet, caisse, stocks, personnel, paiements PayTech,
domaines, QR, assistant IA, ambassadeurs, administration), en un seul fichier de 2,5 Mo.
Il **ne contient pas** : la séparation, la confirmation de commande après enregistrement serveur,
l'idempotence des commandes, les téléversements vers Storage, la démo.

## 2. Domaines et routes (inchangés par le déploiement comme par le retour arrière)
`terangaresto.com` → redirection 308 vers `www.terangaresto.com` ; `www.terangaresto.com` ;
`*.terangaresto.com`. Aucune redirection ni réécriture de route dans le projet. Le déploiement
n'ajoute qu'un en-tête de cache (`vercel.json`, ressources `/assets/*?v=`). Ni les domaines ni les
DNS ne sont touchés, ni à l'aller ni au retour.

## 3. Méthode de mise en production prévue (après votre validation)
1. Choisir le déploiement d'aperçu **déjà testé** de la branche (son identifiant sera noté).
2. Le **promouvoir** en production (`request_promote`) : Vercel ne reconstruit pas, ce sont
   exactement les octets testés qui passent en production.
3. Aligner Git : avance rapide de `main` sur la branche (test à blanc du 29/11 accepté :
   `a816971..77c2b67`, droits « push » confirmés, `main` non protégée). Si le proxy de la
   session refusait l'envoi, `main` resterait sur `a816971` : à faire par vous, sinon un futur
   envoi sur `main` remettrait l'ancienne version en ligne.
4. Vérifier les vraies adresses (§ 6).

## 4. « REVIENS À LA VERSION PRÉCÉDENTE » — ce que je ferai, dans l'ordre
1. **Vercel (quelques secondes, sans reconstruction)** : `request_rollback` vers
   `dpl_AAbHwuYhmSvZrA9pVoqnk3wvbfDQ`. Sur le forfait Hobby, Vercel n'autorise le retour
   instantané que vers la production **immédiatement précédente** : c'est le cas tant qu'une seule
   mise en production a eu lieu après celle-ci.
2. **Contrôle** : `index.html` servi par `www.terangaresto.com` = SHA-256 `7b14b695…` (a816971).
3. **Git, sans rien perdre** : sur `main`, un commit qui remet exactement l'arborescence de
   `a816971` (`git checkout a816971 -- . && git commit`), sans réécriture d'historique ;
   la branche `feature/separation-site-gestionnaire` et tous ses commits restent intacts.
   Après un retour instantané, Vercel suspend l'attribution automatique des domaines : ce commit
   ne repart en ligne que par une promotion explicite. Rien ne se remet en ligne par accident.
4. **Supabase** : aucune action (voir § 5).
5. **Vérifications** : accueil, une vitrine réelle, connexion gestionnaire, `?admin=1`,
   console sans erreur, appel API Supabase réussi (si le 402 est levé).
6. Si un second déploiement de production a eu lieu entre-temps (le retour instantané Hobby ne
   remonte que d'un cran) : promotion d'un déploiement construit depuis `baseline/2026-11-27`.

Retour à la référence du 27 novembre : aujourd'hui, **même procédure, même résultat** (même commit).

## 5. Données et Supabase : rien n'est restauré, rien n'est supprimé
- Un retour arrière du code **ne touche jamais la base** : comptes, restaurants, produits,
  commandes, avis, paiements, images restent tels quels.
- Les 6 migrations appliquées depuis le 27/11 sont **additives** (colonne `client_request_id`,
  fonctions `save_public_order_idem`, `tr_whatsapp_orders_without_delivery`, `tr_media_inventory`,
  compartiments Storage, clé publique du cron n°1). L'ancienne version ne les utilise pas et
  fonctionne avec elles (rien n'a été renommé ni supprimé).
- Commandes passées via la nouvelle version : lignes `orders` ordinaires (la colonne
  supplémentaire est ignorée par l'ancienne version).
- Images migrées vers Storage : l'ancienne version les affiche (`safeImageSrc` accepte `https://`,
  vérifié dans `a816971`). Les originaux restent dans `restaurant-media-originaux` (SHA-256) ;
  `{"mode":"retour"}` de `tr-migrer-images` peut remettre le base64 image par image, mais ce n'est
  pas recommandé (le trafic remonterait).
- Fonctions Supabase : non concernées par un retour Vercel. La v29 WhatsApp, si elle est déployée,
  garde le même contrat que la v28 (compatible avec l'ancienne version) ; la v28 est archivée dans
  `prototypes/whatsapp-wasender-v29/v28-production/` pour un retour séparé si nécessaire.
- Adresse et clé publique Supabase : **identiques** dans la production et la branche
  (`https://nkbvzfdnhsyyjrwwtjfc.supabase.co`, `sb_publishable_l0CD…`).

## 6. Vraies adresses (identiques avant et après)
- Vitrine : `https://<slug>.terangaresto.com/` ou `https://www.terangaresto.com/?resto=<slug>`
  (ex. vérifié le 29/11 : `https://pape-diop-2.terangaresto.com/`), domaines personnalisés actifs.
- Gestionnaire : `https://www.terangaresto.com/` puis « Connexion » ; sections `?page=…`.
- Administration : `https://www.terangaresto.com/?admin=1`.
