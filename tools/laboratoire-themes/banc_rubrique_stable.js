// Banc LOCAL : la rubrique « Thèmes et personnalisation » ne disparaît plus du gestionnaire.
// Cause trouvée : à chaque retour sur l'onglet, l'état du module était remis à « inconnu » (rubrique invisible pendant
// la relecture) et toute erreur de lecture (réseau, session en cours de renouvellement) le passait à « désactivé ».
// Ce banc rejoue ces situations sur le code ACTUEL et, avec ANCIEN=<fichier>, sur l'ancienne version pour preuve.
// Usage : [ANCIEN=/chemin/16-themes-gestionnaire.ancien.js] node banc_rubrique_stable.js <dossier_sortie>
const { chromium, fs, execFileSync, OUT, HOTE, journal, contexte, etape, attendre } = require('./banc_commun');
const reglerModule = actif => execFileSync('psql', ['-h', '/tmp/pgtl', '-p', '5499', '-U', 'postgres', '-d', 'tl_ui', '-qAt', '-c',
  `update public.tr_theme_reglages set laboratoire_actif = ${actif}, exposition_restaurants = ${actif}, module_actif = ${actif} where id = 1`]);
const ANCIEN = process.env.ANCIEN || '';
(async () => {
  reglerModule(true);
  const browser = await chromium.launch();
  const { ctx, page } = await contexte(browser, 'gestionnaire', false);
  let panne = null; // 'erreur' : réponse 503 ; 'lent' : réponse retardée de 3 s
  await ctx.route(/banc-themes\.invalid\/rpc\/tr_theme_module_etat/, async route => {
    if (panne === 'erreur') return route.fulfill({ status: 503, headers: { 'access-control-allow-origin': '*', 'content-type': 'application/json' }, body: '{"message":"Service indisponible"}' });
    if (panne === 'lent') await new Promise(r => setTimeout(r, 3000));
    return route.fallback();
  });
  if (ANCIEN) await ctx.route(/\/assets\/js\/gestionnaire\/16-themes-gestionnaire\.js/, r => r.fulfill({ status: 200, contentType: 'text/javascript', body: fs.readFileSync(ANCIEN) }));
  const T = ANCIEN ? '[ancien code]' : '[nouveau code]';
  const entree = () => page.evaluate(() => !!document.querySelector('#dashNav [data-key="themes"]'));
  const retourOnglet = () => page.evaluate(() => { Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'visible' }); document.dispatchEvent(new Event('visibilitychange')); });
  await page.goto(`https://${HOTE}/?demo=gestionnaire`, { waitUntil: 'load' });
  await attendre(page, () => typeof setDashSection === 'function' && document.querySelector('#dashNav [data-key="themes"]'), null, 30000);

  await etape(page, `${T} S1 Retour sur l'onglet pendant une lecture lente : la rubrique reste dans le menu et s'ouvre`, async () => {
    panne = 'lent'; await retourOnglet(); await page.waitForTimeout(150);
    await page.evaluate(() => renderDashNav()); // un redessin du menu (nouvelle commande, temps réel…) pendant la lecture
    const pendant = await entree();
    await page.evaluate(() => setDashSection('themes')); await page.waitForTimeout(200);
    const section = await page.evaluate(() => state.dashSection);
    panne = null; await page.waitForTimeout(3500);
    if (!pendant || section !== 'themes') throw new Error(JSON.stringify({ pendant, section })); return 'entrée présente pendant la relecture ; rubrique ouverte';
  });
  await etape(page, `${T} S2 Lecture en échec (réseau, session en renouvellement) : la rubrique reste, nouvelle lecture automatique`, async () => {
    await page.evaluate(() => setDashSection('overview'));
    panne = 'erreur'; await retourOnglet(); await page.waitForTimeout(800);
    await page.evaluate(() => renderDashNav());
    const apres = await entree();
    panne = null; await page.waitForTimeout(2600);
    const relu = await entree();
    if (!apres || !relu) throw new Error(JSON.stringify({ apres, relu })); return 'entrée conservée pendant la panne puis confirmée par le serveur';
  });
  await etape(page, `${T} S3 Module réellement désactivé par l'administration : la rubrique est retirée (comportement voulu)`, async () => {
    await page.evaluate(() => setDashSection('themes')); reglerModule(false);
    await retourOnglet(); await page.waitForTimeout(1500);
    const r = { entree: await entree(), section: await page.evaluate(() => state.dashSection) };
    reglerModule(true); await retourOnglet(); await page.waitForTimeout(1500);
    const retour = await entree();
    if (r.entree || r.section === 'themes' || !retour) throw new Error(JSON.stringify({ r, retour })); return `retirée (rubrique affichée : ${r.section}) puis rétablie à la réactivation`;
  });
  await browser.close();
  fs.writeFileSync(OUT + '/journal_rubrique.json', JSON.stringify(journal, null, 1));
  journal.etapes.forEach(e => console.log((e.ok ? 'OK  ' : 'KO  ') + e.nom + (e.detail ? ' — ' + e.detail : '') + (e.erreurs.length ? ' ⚠ ' + e.erreurs.join(' / ') : '')));
  console.log(`== ${journal.etapes.filter(e => e.ok).length}/${journal.etapes.length}`);
})().catch(e => { console.error(e); process.exit(1); });
