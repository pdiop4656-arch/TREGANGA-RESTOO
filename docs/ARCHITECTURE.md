# Architecture du frontend TerangaResto

Le site reste un site **statique** servi par Vercel (aucune étape de build). Les adresses publiques,
les QR codes, les domaines personnalisés, les sous-domaines `*.terangaresto.com`, les paramètres
`?resto=`, `?page=` et `?admin=1`, la connexion Supabase et les sessions sont **inchangés**.

## Trois niveaux de code

| Niveau | Dossier | Chargé quand |
|---|---|---|
| **commun** | `assets/js/commun/`, `assets/css/commun-*.css` | toujours : vitrines des restaurants, commande, suivi, avis, et socle de l'application |
| **partage** | `assets/js/partage/`, `assets/css/partage-*.css` | application et administration (pas la vitrine) : connexion, module ambassadeurs |
| **gestionnaire** | `assets/js/gestionnaire/`, `assets/css/gestionnaire-*.css` | application : accueil, tarifs, inscription, tableau de bord, caisse, assistant IA |
| **admin** | `assets/js/admin/`, `assets/css/admin-*.css` | seulement avec `?admin=1` |

Le choix est fait par `assets/js/chargeur.js`, à partir de l'adresse seulement, avec le même ordre de
priorité que `restoreSession()` :

1. domaine personnalisé → **vitrine** (commun) ;
2. `?admin=1` sans `?resto=` → **admin** (commun + partage + admin, sans le gestionnaire) ;
3. sous-domaine `xxx.terangaresto.com` (hors `www`) ou `?resto=` → **vitrine** (commun) ;
4. tout le reste → **application** (commun + partage + gestionnaire).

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
