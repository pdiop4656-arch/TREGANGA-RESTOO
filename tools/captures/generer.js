// TerangaResto — génération des images réelles (captures) des thèmes.
// Exécuté par .github/workflows/captures-themes.yml (réseau ouvert : vraies polices, vraies photos).
// 1. Demande à la fonction Edge tr-theme-captures les versions à capturer (preuve : jeton OIDC GitHub).
// 2. Rend chaque version avec le code du site (servi depuis ce dépôt) et les données de démonstration,
//    exactement comme la prévisualisation de la boutique (?resto=apercu-demo&tr_apercu_theme=…&tr_miniature=1).
// 3. Encode en WebP (ordinateur 480/800/1280 px en 4:3, téléphone 360/720 px) et envoie les images.
// Modes : --verifier (compte seulement, sans navigateur) ; --local <versions.json> <dossier> (essai hors ligne).
'use strict';
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const ROOT = path.resolve(__dirname, '../..');
const FONCTION = 'https://nkbvzfdnhsyyjrwwtjfc.supabase.co/functions/v1/tr-theme-captures';
const CLE_PUBLIQUE = 'sb_publishable_l0CDdHRkWwB4diCv2w4nWQ_ATHWFi37';   // clé publique déjà présente dans le site
const FICHIERS_MOTEUR = ['assets/js/commun/16-themes-moteur.js', 'assets/js/commun/17-themes-rendu.js', 'assets/js/commun/09-vitrine.js',
  'assets/css/commun-corps-1.css', 'assets/css/commun-corps-2.css', 'tools/captures/generer.js'];
const HOTE = 'http://localhost:8123';

function empreinteMoteur() {
  const h = crypto.createHash('sha256');
  for (const f of FICHIERS_MOTEUR) { const p = path.join(ROOT, f); if (fs.existsSync(p)) h.update(fs.readFileSync(p)); }
  return h.digest('hex').slice(0, 16);
}
async function jetonOidc() {
  const u = process.env.ACTIONS_ID_TOKEN_REQUEST_URL, t = process.env.ACTIONS_ID_TOKEN_REQUEST_TOKEN;
  if (!u || !t) throw new Error('Jeton OIDC indisponible (permission id-token: write requise).');
  const r = await fetch(`${u}&audience=terangaresto-captures`, { headers: { authorization: `Bearer ${t}` } });
  if (!r.ok) throw new Error(`Jeton OIDC : HTTP ${r.status}`);
  return (await r.json()).value;
}
async function appel(jeton, corps) {
  const r = await fetch(FONCTION, { method: 'POST', headers: { authorization: `Bearer ${jeton}`, apikey: CLE_PUBLIQUE, 'content-type': 'application/json' }, body: JSON.stringify(corps) });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(`${corps.action} : HTTP ${r.status} ${d.erreur || ''}`);
  return d;
}

async function rendre(browser, v, local) {
  const sortie = {};
  const formats = [
    { nom: 'd', vp: { width: 1280, height: 960 }, dpr: 1, tailles: [['d1280', 1280], ['d800', 800], ['d480', 480]] },
    { nom: 'm', vp: { width: 390, height: 780 }, dpr: 2, tailles: [['m720', 720], ['m360', 360]] }
  ];
  const sharp = require(local ? path.join(local.nm, 'sharp') : 'sharp');
  for (const f of formats) {
    const ctx = await browser.newContext({ viewport: f.vp, deviceScaleFactor: f.dpr, isMobile: f.nom === 'm', hasTouch: f.nom === 'm', locale: 'fr-FR' });
    await ctx.route('**/*', async route => {
      const req = route.request(), u = new URL(req.url());
      if (u.origin === HOTE) {
        let p = decodeURIComponent(u.pathname); if (p === '/') p = '/index.html';
        const fichier = path.join(ROOT, p);
        if (!fichier.startsWith(ROOT) || !fs.existsSync(fichier) || !fs.statSync(fichier).isFile()) return route.fulfill({ status: 404, body: '' });
        const ct = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.json': 'application/json', '.ico': 'image/x-icon' }[path.extname(fichier)] || 'application/octet-stream';
        return route.fulfill({ status: 200, contentType: ct, body: fs.readFileSync(fichier) });
      }
      if (/\.supabase\.co$/.test(u.hostname)) {
        if (/\/rpc\/tr_theme_apercu$/.test(u.pathname)) return route.fulfill({ status: 200, contentType: 'application/json',
          body: JSON.stringify({ theme_id: v.theme_id, nom: v.nom, version_id: v.version_id, numero: v.numero, etat: v.etat, definition: v.definition, css: v.css, empreinte: v.empreinte }) });
        return route.fulfill({ status: 200, contentType: 'application/json', body: /\/rest\/v1\//.test(u.pathname) ? '[]' : '{}' });
      }
      if (local) {   // essai hors ligne : bibliothèque Supabase locale, aucun autre accès réseau
        if (u.hostname === 'cdn.jsdelivr.net' && req.url().includes('supabase-js')) return route.fulfill({ status: 200, contentType: 'text/javascript', body: fs.readFileSync(path.join(local.nm, '@supabase/supabase-js/dist/umd/supabase.js')) });
        return route.fulfill({ status: 404, body: '' });
      }
      if (/(^|\.)vercel-insights\.com$|\/_vercel\//.test(u.hostname + u.pathname)) return route.fulfill({ status: 204, body: '' });
      return route.continue();
    });
    const page = await ctx.newPage();
    await page.goto(`${HOTE}/?resto=apercu-demo&tr_apercu_theme=${v.theme_id}&tr_apercu_version=${v.version_id}&tr_miniature=1`, { waitUntil: 'load', timeout: 60000 });
    await page.waitForFunction(() => { const sf = document.getElementById('view-storefront'), sp = document.getElementById('restoSplash');
      return sf && sf.classList.contains('tr-theme-actif') && (!sp || sp.classList.contains('hidden') || getComputedStyle(sp).display === 'none'); }, null, { timeout: 45000 });
    await page.evaluate(async () => {
      try { await document.fonts.ready; } catch (e) {}
      const imgs = [...document.images].filter(i => i.getBoundingClientRect().top < innerHeight * 1.2);
      await Promise.race([Promise.all(imgs.map(i => i.complete ? 0 : new Promise(r => { i.onload = i.onerror = r; }))), new Promise(r => setTimeout(r, 12000))]);
    });
    await page.waitForTimeout(local ? 800 : 3500);   // blocs de code isolés (images, polices, animations d'entrée)
    const png = await page.screenshot({ type: 'png' });
    for (const [nom, l] of f.tailles) sortie[nom] = await sharp(png).resize({ width: l }).webp({ quality: nom.endsWith('480') || nom.endsWith('360') ? 72 : 78, effort: 5 }).toBuffer();
    await ctx.close();
  }
  return sortie;
}

(async () => {
  const args = process.argv.slice(2), moteur = empreinteMoteur();
  if (args[0] === '--local') {
    const versions = JSON.parse(fs.readFileSync(args[1], 'utf8')), dossier = args[2]; fs.mkdirSync(dossier, { recursive: true });
    const nm = process.env.BANC_NM || '/home/claude/banc_nm/node_modules/';
    const { chromium } = require(fs.existsSync(path.join(nm, 'playwright')) ? path.join(nm, 'playwright') : 'playwright');
    const browser = await chromium.launch();
    for (const v of versions) {
      const t0 = Date.now(), s = await rendre(browser, v, { nm });
      for (const [n, b] of Object.entries(s)) fs.writeFileSync(path.join(dossier, `${v.version_id}-${n}.webp`), b);
      console.log(`${v.nom} v${v.numero} : ${Object.entries(s).map(([n, b]) => `${n} ${Math.round(b.length / 1024)} Ko`).join(', ')} (${Date.now() - t0} ms)`);
    }
    await browser.close(); return;
  }
  const jeton = await jetonOidc();
  const { versions } = await appel(jeton, { action: 'liste', moteur, tous: process.env.TOUS === 'true' });
  console.log(`Moteur ${moteur} : ${versions.length} version(s) à capturer.`);
  if (args[0] === '--verifier') { if (process.env.GITHUB_OUTPUT) fs.appendFileSync(process.env.GITHUB_OUTPUT, `nombre=${versions.length}\n`); return; }
  if (!versions.length) return;
  const { chromium } = require('playwright');
  const browser = await chromium.launch();
  let echecs = 0;
  for (const v of versions) {
    try {
      const t0 = Date.now(), s = await rendre(browser, v, null);
      const fichiers = Object.fromEntries(Object.entries(s).map(([n, b]) => [n, b.toString('base64')]));
      const jeton2 = await jetonOidc();   // un jeton neuf par envoi (durée de vie courte)
      await appel(jeton2, { action: 'envoyer', moteur, version_id: v.version_id, fichiers });
      console.log(`OK  ${v.nom} v${v.numero} (${v.etat}) : ${Object.entries(s).map(([n, b]) => `${n} ${Math.round(b.length / 1024)} Ko`).join(', ')} en ${Date.now() - t0} ms`);
    } catch (e) { echecs++; console.log(`::warning::${v.nom} v${v.numero} : ${e.message}`); }
  }
  await browser.close();
  if (echecs) process.exitCode = 1;
})().catch(e => { console.error(`::error::${e.message}`); process.exit(1); });
