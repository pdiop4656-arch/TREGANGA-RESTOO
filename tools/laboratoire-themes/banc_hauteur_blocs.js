// Banc LOCAL : hauteur des blocs de code isolés (espace blanc après le pied de page).
// Rend des thèmes avec le vrai moteur (17-themes-rendu.js) dans Chromium et vérifie, après chaque changement
// de largeur, que le cadre s'arrête exactement au bas réel du contenu (écart toléré : 2 px).
// Usage : node banc_hauteur_blocs.js <definition_naya.json> <dossier_sortie>
const { chromium } = require('playwright'); const fs = require('fs'); const path = require('path');
const ROOT = path.resolve(__dirname, '../..');
const NAYA = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
const OUT = process.argv[3] || '/tmp/banc_hauteur'; fs.mkdirSync(OUT, { recursive: true });
const sec = (id, html, css, js) => ({ schema: 2, pages: [{ id: 'a', nom: 'A', chemin: '', sections: [{ id: 's-' + id, type: 'section', props: {}, styles: { d: {}, t: {}, m: {} },
  children: [{ id: 'c-' + id, type: 'code', props: { rendu: 'isole', html, css: css || '', js: js || '' }, styles: { d: {}, t: {}, m: {} } }] }] }] });
const CAS = {
  naya: NAYA,
  court: sec('court', '<footer id="fin" style="background:#222;color:#fff;padding:20px">Pied de page</footer>'),
  vh: sec('vh', '<section style="background:#333" class="hero">Hero</section><footer id="fin" style="background:#222;color:#fff;padding:20px">Pied</footer>', '.hero{min-height:100vh;color:#fff}'),
  dynamique: sec('dyn', '<main id="m"><p>Début</p></main><footer id="fin" style="padding:20px;background:#222;color:#fff">Pied</footer>', '',
    "setTimeout(function(){var d=document.createElement('div');d.id='ajout';d.style.height='900px';d.style.background='#ccc';document.getElementById('m').appendChild(d)},800);setTimeout(function(){document.getElementById('ajout').remove()},2200);"),
  fixe_et_cache: sec('fx', '<div style="position:fixed;top:0;right:0;width:300px;height:3000px;background:#f00;transform:translateX(102%)">tiroir</div><div style="height:120px;overflow:hidden"><div style="height:2000px;background:#ddd">long caché</div></div><footer id="fin" style="padding:20px;background:#222;color:#fff">Pied</footer>'),
};
const PARCOURS = { 'tel-tab-ordi': [390, 834, 1440], 'ordi-tab-tel': [1440, 834, 390], 'successifs': [390, 1440, 390, 1024, 360, 1440] };
(async () => {
  const b = await chromium.launch(); const res = []; let echecs = 0;
  for (const [nomCas, def] of Object.entries(CAS)) for (const [nomP, largeurs] of Object.entries(nomCas === 'naya' ? PARCOURS : { 'tel-tab-ordi': PARCOURS['tel-tab-ordi'], 'ordi-tab-tel': PARCOURS['ordi-tab-tel'] })) {
    const ctx = await b.newContext({ viewport: { width: largeurs[0], height: 800 } }); const page = await ctx.newPage();
    await page.route('**/*', r => { const u = new URL(r.request().url()); if (u.hostname === 'local.test') return r.fulfill({ body: fs.readFileSync(ROOT + u.pathname), contentType: 'text/javascript' }); return r.abort(); });
    await page.setContent('<!doctype html><html><head><meta charset="utf-8"></head><body style="margin:0"><div id="trbPage"></div><div id="apres" style="height:1px"></div></body></html>');
    await page.addScriptTag({ url: 'http://local.test/assets/js/commun/17-themes-rendu.js' });
    await page.evaluate(d => TRB.rendre(d, document.getElementById('trbPage'), { donnees: 'demo' }), def);
    for (let i = 0; i < largeurs.length; i++) {
      await page.setViewportSize({ width: largeurs[i], height: 800 });
      await page.waitForTimeout(nomCas === 'dynamique' && i === 0 ? 3200 : 1800);
      const cadre = await page.evaluate(() => document.querySelector('iframe.trb-code-cadre').getBoundingClientRect().height);
      const fr = page.frames()[1];
      const bas = await fr.evaluate(() => { // bas réel, mesuré indépendamment : bas du pied de page ou du dernier enfant visible
        const f = document.querySelector('footer#fin') || document.querySelector('footer.footer') || document.body.lastElementChild;
        return Math.round(f.getBoundingClientRect().bottom + scrollY); });
      const vh = nomCas === 'vh' ? await fr.evaluate(() => Math.round(document.querySelector('.hero').getBoundingClientRect().height)) : null;
      const ecart = Math.round(cadre - bas);
      const ok = Math.abs(ecart) <= 2 && (vh === null || Math.abs(vh - 800) <= 2);
      if (!ok) echecs++;
      res.push({ cas: nomCas, parcours: nomP, etape: i, largeur: largeurs[i], cadre: Math.round(cadre), bas_reel: bas, ecart, hero_vh: vh, ok });
      if (nomCas === 'naya' && nomP === 'successifs' && i === largeurs.length - 1) await page.screenshot({ path: path.join(OUT, 'naya_fin_page.png'), clip: { x: 0, y: Math.max(0, cadre - 900), width: largeurs[i], height: 900 } }).catch(() => {});
    }
    await ctx.close();
  }
  await b.close();
  for (const r of res) console.log(`${r.ok ? 'OK    ' : 'ECHEC '}${r.cas.padEnd(14)} ${r.parcours.padEnd(13)} ${String(r.largeur).padStart(5)} px  cadre ${String(r.cadre).padStart(5)}  bas réel ${String(r.bas_reel).padStart(5)}  écart ${r.ecart}${r.hero_vh !== null ? '  hero(100vh)=' + r.hero_vh : ''}`);
  fs.writeFileSync(path.join(OUT, 'resultats.json'), JSON.stringify(res, null, 1));
  console.log(`${res.length - echecs}/${res.length} mesures conformes`); process.exit(echecs ? 1 : 0);
})();
