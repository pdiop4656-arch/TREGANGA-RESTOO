# Migration des images base64 vers Supabase Storage — PRÉPARÉE, NON EXÉCUTÉE

## Inventaire mesuré (lecture seule, 27/11/2026)

| Champ | Images | Restaurants | Volume | Moyenne | Max |
|---|---:|---:|---:|---:|---:|
| `restaurants.logo_data_url` | 20 (12 PNG, 8 JPEG) | 20 | 31 Mo | 1,6 Mo | 2,7 Mo |
| `restaurants.cover_data_url` | 17 (10 PNG, 7 JPEG) | 17 | 30 Mo | 1,8 Mo | 2,9 Mo |
| `restaurants.social.galleryPhotos` | 3 (JPEG) | 1 | 0,9 Mo | 291 Ko | 380 Ko |
| `products.photo` | 3 | 2 | 3,1 Mo | 1,0 Mo | 2,4 Mo |
| `products.gallery_photos` | 5 | 2 | 3,7 Mo | 740 Ko | 2,4 Mo |
| **Total** | **48** | **20** | **68 Mo** | 1,45 Mo | 2,9 Mo |

Les 208 autres photos de produits sont déjà des liens `cdn.shopify.com`. Storage : 10 avatars d'ambassadeurs (9 Mo).

## Fonctionnement

1. `01-preparation.sql` : bucket public `restaurant-media` (écriture service_role uniquement) et table de sauvegarde.
2. `migrer-images.mjs --dry-run` : inventaire, conversion WebP en local (`migration-apercu/`), rapport ; **aucune écriture**.
3. `migrer-images.mjs --execute --limit 1` puis sans limite : envoi (nom = empreinte du contenu, cache d'un an),
   **vérification du fichier servi** (taille + SHA-256), sauvegarde de l'original, remplacement par l'URL
   seulement si la valeur n'a pas changé. Aucune image n'est supprimée.
4. `02-verification.sql` : contrôle des restes en base64, des sauvegardes et du gain.
5. Retour arrière : `migrer-images.mjs --rollback` (originaux remis à l'identique, contrôle SHA-256).

Compatibilité : le site accepte déjà une URL https dans `logo_data_url`, `cover_data_url`, `photo` et les
galeries (`safeImageSrc`) ; ces images ne sont jamais dessinées dans un canvas. **Aucun changement du site
n'est nécessaire.** Les nouveaux téléversements resteront en base64 tant que l'étape 2 du site (compression
et envoi direct vers Storage) n'est pas faite : à prévoir ensuite.

## Test effectué (local, sans réseau)

`node test-migration.mjs <dossier contenant sharp> ../../assets/images` : vraie conversion `sharp`, base
et Storage simulés. Validés : migration, vérification, refus d'écraser une valeur modifiée entre-temps,
idempotence (second passage sans effet), retour arrière à l'identique.

## Gain attendu (estimation)

Logos 512 px et couvertures 1 600 px en WebP : ~30 à 150 Ko par image, soit **~68 Mo → ~3 à 5 Mo**.
L'Egress non mis en cache d'une vitrine lourde passe de ~1 à 5 Mo à quelques Ko ; les images passent par
le CDN de Storage (« cached egress », quota séparé) et par le cache du navigateur.
