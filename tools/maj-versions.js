#!/usr/bin/env node
// TerangaResto — met à jour les empreintes de cache (?v=...) après une modification d'un fichier de assets/.
// Usage (à la racine du dépôt) :   node tools/maj-versions.js          -> corrige index.html et assets/js/chargeur.js
//                                   node tools/maj-versions.js --check  -> vérifie seulement (code de sortie 1 si écart)
// Aucune dépendance. Les fichiers versionnés sont mis en cache un an par les navigateurs (voir vercel.json) :
// oublier de lancer ce script après une modification servirait l'ancienne version aux visiteurs déjà venus.
'use strict';
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const ROOT = path.resolve(__dirname, '..');
const check = process.argv.includes('--check');
const h = f => crypto.createHash('sha256').update(fs.readFileSync(path.join(ROOT, f))).digest('hex').slice(0, 10);
const RE = /\/(assets\/[A-Za-z0-9_\-./]+)\?v=([0-9a-f]{10})/g;
let ecarts = 0;
function fix(file) {
  const p = path.join(ROOT, file); const src = fs.readFileSync(p, 'utf8');
  const out = src.replace(RE, (m, rel, v) => {
    if (!fs.existsSync(path.join(ROOT, rel))) { console.error(`MANQUANT : ${rel} (cité dans ${file})`); ecarts++; return m; }
    const nv = h(rel); if (nv !== v) { console.log(`${file} : ${rel} ${v} -> ${nv}`); ecarts++; }
    return `/${rel}?v=${nv}`;
  });
  if (!check && out !== src) fs.writeFileSync(p, out);
}
// le chargeur d'abord (il contient la liste des scripts), puis index.html (qui cite le chargeur)
fix('assets/js/chargeur.js');
fix('index.html');
if (check && ecarts) { console.error(`${ecarts} écart(s). Lancez : node tools/maj-versions.js`); process.exit(1); }
console.log(ecarts ? `${ecarts} empreinte(s) mise(s) à jour.` : 'Toutes les empreintes sont à jour.');
