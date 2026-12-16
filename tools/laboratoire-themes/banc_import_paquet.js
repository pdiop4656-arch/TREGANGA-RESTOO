// Banc LOCAL : passe un paquet .zip de thème dans la VRAIE analyse d'import du Studio (administration, mode démonstration),
// puis importe le thème dans la base locale et vérifie que la définition relue est identique.
// Usage : PAQUET=<paquet.zip> node banc_import_paquet.js <dossier_sortie>
const { chromium, fs, path, OUT, HOTE, journal, contexte, etape, attendre } = require('./banc_commun');
const PAQUET = process.env.PAQUET;
(async () => {
  const browser = await chromium.launch();
  const { ctx, page } = await contexte(browser, 'admin', false);
  // Stockage simulé : on accepte l'envoi des images et on renvoie une adresse publique de test.
  await ctx.route('**/storage/v1/object/theme-medias/**', r => r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify({ Key: 'theme-medias/x' }) }));
  await page.goto(`https://${HOTE}/?demo=admin&admin=1`, { waitUntil: 'load' });
  await etape(page, 'Studio → Importer / exporter ouvert', async () => {
    await attendre(page, () => typeof trLabPage === 'function', null, 30000);
    await page.evaluate(() => trLabPage('studio', 'importexport'));
    await attendre(page, () => !!document.getElementById('trIexFichier'), null, 30000);
  });
  let rapport;
  await etape(page, 'Analyse du paquet par le vrai code d’import', async () => {
    await page.setInputFiles('#trIexFichier', PAQUET);
    await attendre(page, () => trIex.analyse && (trIex.analyse.err.length || trIex.analyse.nom), null, 60000);
    rapport = await page.evaluate(() => ({ type: trIex.analyse.type, err: trIex.analyse.err, avert: trIex.analyse.avert, infos: trIex.analyse.infos, pages: trIex.analyse.pages, nom: trIex.analyse.nom, slug: trIex.analyse.slug, ressources: trIex.analyse.ressources.length }));
    if (rapport.err.length) throw new Error(rapport.err.join(' | '));
    return JSON.stringify(rapport);
  }, 'import_analyse');
  await etape(page, 'Import en brouillon et relecture identique', async () => {
    await page.click('#trIexGoImport');
    await attendre(page, () => trIex.resultat || /Import impossible/.test(document.body.innerText), null, 60000);
    const r = await page.evaluate(() => trIex.resultat);
    if (!r || !r.identique) throw new Error(JSON.stringify(r) + ' ' + (await page.evaluate(() => (document.querySelector('.tr-admin-notice') || {}).textContent || '')));
    return JSON.stringify(r);
  }, 'import_resultat');
  await browser.close();
  for (const e of journal.etapes) console.log(`${e.ok ? 'OK    ' : 'ECHEC '}${e.nom} — ${e.detail.slice(0, 900)}${e.erreurs.length ? ' | ' + e.erreurs.join(' | ').slice(0, 400) : ''}`);
  console.log(`${journal.etapes.filter(e => e.ok).length}/${journal.etapes.length} étapes réussies`);
})().catch(e => { console.error(e); process.exit(1); });
