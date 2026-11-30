# Architecture du frontend TerangaResto

Le site reste un site **statique** servi par Vercel (aucune étape de build). Les adresses publiques,
les QR codes, les domaines personnalisés, les sous-domaines `*.terangaresto.com`, les paramètres
`?resto=`, `?page=` et `?admin=1`, la connexion Supabase et les sessions sont **inchangés**.

## Trois niveaux de code

| Niveau | Dossier | Chargé quand |
|---|---|---|
| **commun** | `assets/js/commun/`, `assets/css/commun-*.css` | toujours : vitrines des restaurants, commande, suivi, avis, et socle de l'application |
| **partage** | `assets/js/partage/`, `assets/css/partage-*.css` | application et administration (pas la vitrine) : connexion, module ambassadeurs |
| **gestionnaire** | `assets/js/gestionnaire/`, `assets/css/gestionnaire-*.css` | application : inscription, tableau de bord, caisse, assistant IA (plus l'accueil public depuis le 29/11) |
| **admin** | `assets/js/admin/`, `assets/css/admin-*.css` | seulement avec `?admin=1` |

Le choix est fait par `assets/js/chargeur.js`, à partir de l'adresse seulement, avec le même ordre de
priorité que `restoreSession()` :

1. domaine personnalisé → **vitrine** (commun) ;
2. `?admin=1` sans `?resto=` → **admin** (commun + partage + admin, sans le gestionnaire) ;
3. sous-domaine `xxx.terangaresto.com` (hors `www`) ou `?resto=` → **vitrine** (commun) ;
4. **accueil** public (commun + partage) : adresse sans paramètre applicatif (seuls `utm_*`, `fbclid`,
   `gclid`, `ambassador`, `ref` sont tolérés), aucun jeton dans le fragment (`access_token`, `type=`…),
   aucune session Supabase enregistrée dans le navigateur et pas de démonstration en cours ;
   le gestionnaire est chargé à la demande (connexion, inscription) par les bouchons ;
5. tout le reste → **application** (commun + partage + gestionnaire) : gérant connecté, `?page=`,
   invitation, retour de paiement, récupération de mot de passe, démonstration.

Mesures (banc local, 29/11) : accueil public 1 088 Ko → 632 Ko (36 → 24 fichiers, 343 → 220 Ko
compressés) ; vitrine 436 Ko ; administration 871 Ko ; tableau de bord 1 294 Ko (inchangé).
Les 5 fonctions dont l'accueil avait besoin (`trConsumePublicNavigationDuringSessionCheck`,
`toggleFaq`, `setPricingPeriod`, `togglePeriod`, `tryResumePendingOnboarding`) ont été déplacées,
texte inchangé, du niveau gestionnaire vers le fichier commun de même numéro ; les deux fichiers
gestionnaire devenus vides (`03-ecran-chargement`, `07-accueil-tarifs`) ont été retirés.

## Filet de sécurité

Si une page charge un niveau partiel et qu'un code appelle une fonction d'un niveau non chargé
(par exemple « Connexion » depuis une vitrine), un bouchon charge ce niveau **à la demande**, de
manière synchrone, puis exécute l'appel d'origine. Le comportement reste donc identique, seul le
délai augmente pour ce cas rare. `window.__TR_RESSOURCES.chargementsDiffere` en garde la trace.

## Ordre d'exécution

Chaque ancien bloc `<script>` de `index.html` est devenu un fichier par niveau
(`NN-nom.js`), dans le même ordre qu'avant. Dans un fichier, les déclarations gardent leur
ordre d'origine. Le CSS est réparti en `commun-entete.css` (ancien `<head>`) puis, dans le corps,
une suite de fichiers par niveau (`commun-corps-1`, `admin-1`, `commun-corps-2`, `gestionnaire-1`,
`partage-1`, `admin-2`, `partage-2`, `admin-3`) dans l'ordre exact des anciennes balises `<style>`
(cascade identique) ; chaque page n'écrit que ceux de ses niveaux.

## Images

Les images qui étaient encodées en base64 dans `index.html` (1,25 Mo) sont des fichiers dans
`assets/images/`. Les logos masqués au démarrage utilisent `loading="lazy"`.

## Cache

`vercel.json` met en cache un an les fichiers de `assets/` appelés avec `?v=<empreinte>`.
`index.html` n'est pas mis en cache durablement (revalidé à chaque visite).

**Après toute modification d'un fichier de `assets/`, lancer :**

```
node tools/maj-versions.js
```

Ce script recalcule les empreintes dans `assets/js/chargeur.js` et `index.html`.
`node tools/maj-versions.js --check` vérifie sans rien modifier.

## Ajouter une fonction

- Utilisée par la vitrine : la placer dans un fichier `assets/js/commun/`.
- Utilisée seulement par le gestionnaire : `assets/js/gestionnaire/`.
- Si une fonction du gestionnaire est appelée depuis le code commun, la vitrine la chargera à la
  demande (filet de sécurité) uniquement si son nom figure dans la liste des bouchons du chargeur ;
  sinon, la placer dans le niveau commun.

## Outils

`tools/separation/` contient l'outil de découpage utilisé une seule fois pour cette séparation
(à partir du commit `a816971`) et le banc de test local (données simulées, aucune requête réelle).

## Mode démonstration

Voir `docs/DEMO.md`. Le simulateur `assets/js/demo/simulation.js` n'est chargé que sur une
prévisualisation Vercel de ce projet et seulement avec `?demo=vitrine|gestionnaire|admin`.

## Optimisations du 29/11 au soir (mesurées)
- **Icônes** : sous-ensemble Font Awesome 6.4.0 servi par le site (`assets/css/icones.css` 1,5 Ko,
  `assets/fonts/fa-solid-900-sous-ensemble.woff2` 2 Ko) au lieu de `all.min.css` (102 Ko, bloquant)
  + `fa-solid-900.woff2` (150 Ko) depuis cdnjs. Rendu des 15 icônes identique au pixel
  (`tools/icones/test-icones.js`). Nouvelle icône : relancer `tools/icones/construire.py`.
- **supabase-js** figé en 2.119.2 avec SRI (fichier identique à ce que servait `@2`).
- **Vignettes** : photos produit du compartiment `restaurant-media` affichées en `…-v640.webp` sur
  les cartes et couvertures de catégories, repli automatique sur l'image complète.
- **CSS par espace — non retenu** : la vitrine n'utilise qu'environ un tiers de son CSS d'après la
  couverture, mais la part retirable sans risque (règles jamais utilisées ET dont aucune classe
  n'apparaît dans le code de la vitrine ni dans `index.html`) n'est que de 15 Ko bruts (~3 Ko
  compressés, < 2 % du transfert de la vitrine). Le reste correspond à des états réels de la vitrine
  (survol, fenêtres, erreurs) non déclenchés par les parcours : le retirer risquerait de casser
  l'affichage. Les fichiers CSS restent donc partagés, à l'identique, par les trois espaces.
- Transfert compressé (première visite, banc local) : vitrine 1 412 → 174 Ko (−88 %) ;
  accueil 1 265 → 345 Ko (−73 %, inscription comprise) ; administration 1 265 → 276 Ko (−79 %) ;
  tableau de bord 1 265 → 546 Ko (−57 %).
- **Assistant IA au premier usage (30/11)** : le module `gestionnaire/14-assistant-ia.js`
  (69 Ko bruts, 19 Ko compressés) n'est plus chargé à l'ouverture du tableau de bord. L'amorce
  `gestionnaire/14-assistant-ia-amorce.js` affiche le même bouton flottant (mêmes conditions,
  300 ms après le chargement) et charge le module au premier clic, à la première ouverture ou à la
  première bascule dans Paramètres › Horaires & IA ; le module remplace ensuite l'amorce. Dans le
  chargeur, l'entrée porte `"d":true` (différée). Tableau de bord : environ 19 Ko compressés de
  moins à la première visite. Vérifié : 23 parcours identiques et sonde `AI_TEST` (bouton, ouverture,
  fermeture, désactivation, réactivation, bascule avant tout chargement) identique à l'original.
- **Vignettes dans le gestionnaire (30/11)** : les listes de produits du tableau de bord
  (`productThumb`), la médiathèque (Paramètres) et la bibliothèque de plats utilisent aussi
  `trImageVignetteAttrs` : `…-v640.webp` pour les photos du compartiment `restaurant-media`, repli
  automatique sur l'image complète (vérifié avec la vignette absente, sonde `GVIG_TEST`). Images
  base64 ou externes : balise inchangée.

