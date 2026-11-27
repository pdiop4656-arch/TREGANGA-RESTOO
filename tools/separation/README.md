# Outils de la séparation (vague 1)

- `split.js` : découpage unique de l'ancien `index.html` (commit `a816971`) en niveaux
  commun / gestionnaire / admin, à l'échelle de chaque déclaration. Utilise acorn et les mesures
  d'exécution (coverage V8) des parcours de test. Conservé pour traçabilité ; il n'est pas
  nécessaire au fonctionnement du site.
- `harness.js` : banc de test local (Playwright). Sert un dossier sous les vrais noms d'hôte et
  **simule** Supabase (données fictives) : aucune requête n'atteint la vraie base, aucune commande
  ni aucun paiement réel n'est créé.
- `compare.sh <dossier>` : rejoue tous les parcours et compare texte affiché, étapes, erreurs,
  ressources manquantes et captures d'écran (pixel par pixel) à la version d'origine.

Prérequis (hors dépôt, ne pas ajouter de `package.json` à la racine : Vercel lancerait un build) :

```
npm install acorn acorn-walk playwright @supabase/supabase-js@2 qr-code-styling@1.9.2 jsqr@1.4.0
```
