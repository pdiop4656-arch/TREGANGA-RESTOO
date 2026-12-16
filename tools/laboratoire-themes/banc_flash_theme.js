// Banc LOCAL : chargement de la vitrine publique sans « flash » de l'apparence classique (lot 2).
// Filme chaque image (requestAnimationFrame) depuis le début du chargement et relève ce que le visiteur peut voir :
// écran de chargement, apparence classique, ou thème actif. Base PostgreSQL locale (tl_ui) uniquement.
// Usage : node banc_flash_theme.js <dossier_sortie> [avant]   (« avant » = moteur de thèmes de origin/main, pour comparaison)
const { chromium, fs, path, execFileSync, ROOT, OUT, HOTE, contexte } = require('./banc_commun');
const AVANT = process.argv[3] === 'avant';
const DEMO = '00000000-0000-4000-8000-0000000000a1';
const psql = q => execFileSync('psql', ['-h', '/tmp/pgtl', '-p', '5499', '-U', 'postgres', '-d', 'tl_ui', '-qAt', '-v', 'ON_ERROR_STOP=1', '-c', q], { encoding: 'utf8' }).trim();
function affecter(themeSlug) {
  psql(`delete from public.tr_theme_affectations where restaurant_id = '${DEMO}'`);
  if (!themeSlug) return;
  psql(`insert into public.tr_theme_affectations (restaurant_id, theme_id, version_id, acces)
        select '${DEMO}', t.id, coalesce(t.version_publiee_id, t.version_test_id), 'administration' from public.tr_themes t where t.slug = '${themeSlug}'`);
}
const MOTEUR_AVANT = AVANT ? execFileSync('git', ['-C', ROOT, 'show', 'origin/main:assets/js/commun/16-themes-moteur.js'], { encoding: 'utf8' }) : null;
// État visible à chaque image : 'chargement' (écran de chargement), 'classique', 'theme', 'vide'.
const SONDE = () => {
  const t0 = performance.now(), images = [];
  const etat = () => {
    const sp = document.getElementById('restoSplash'), sf = document.getElementById('view-storefront');
    if (sp && !sp.classList.contains('hidden') && getComputedStyle(sp).display !== 'none') return 'chargement';
    if (!sf || getComputedStyle(sf).display === 'none' || !sf.children.length) return 'vide';
    return sf.classList.contains('tr-theme-actif') ? 'theme' : 'classique';
  };
  const boucle = () => { const e = etat(); const d = images[images.length - 1]; if (!d || d.e !== e) images.push({ e, t: Math.round(performance.now() - t0) }); if (performance.now() - t0 < 12000) requestAnimationFrame(boucle); };
  window.__trSonde = images; requestAnimationFrame(boucle);
};
const SCENARIOS = [
  { nom: 'Thème du Studio actif', theme: 'audace', attendu: 'theme' },
  { nom: 'Thème importé (NAYA) actif', theme: 'naya-banc', attendu: 'theme' },
  { nom: 'Thème actif, serveur lent (1,5 s)', theme: 'audace', attendu: 'theme', delai: 1500 },
  { nom: 'Aucun thème (apparence classique)', theme: null, attendu: 'classique' },
  { nom: 'Thème indisponible (erreur serveur)', theme: 'audace', attendu: 'classique', erreur: true },
  { nom: 'Thème très lent (6 s) : repli', theme: 'audace', attendu: 'theme', delai: 6000, repli: true },
];
(async () => {
  const browser = await chromium.launch(); const res = [];
  psql(`update public.tr_theme_reglages set laboratoire_actif = true, exposition_restaurants = true, module_actif = true, utilisation_active = true where id = 1`);
  for (const sc of SCENARIOS) {
    affecter(sc.theme);
    for (const mobile of [false, true]) {
      const { ctx, page } = await contexte(browser, 'vitrine', mobile);
      await ctx.addInitScript(SONDE);
      if (MOTEUR_AVANT) await page.route(/\/assets\/js\/commun\/16-themes-moteur\.js/, r => r.fulfill({ body: MOTEUR_AVANT, contentType: 'text/javascript' }));
      if (sc.delai || sc.erreur) await page.route('https://banc-themes.invalid/rpc/tr_theme_vitrine', async r => {
        if (sc.erreur) return r.fulfill({ status: 500, contentType: 'application/json', body: '{"message":"indisponible"}' });
        await new Promise(x => setTimeout(x, sc.delai)); return r.fallback();
      });
      await page.goto(`https://${HOTE}/?resto=chez-fatou-demo&demo=vitrine`, { waitUntil: 'load' });
      await page.waitForTimeout((sc.delai || 0) + 5000);
      const images = await page.evaluate(() => window.__trSonde || []);
      const final = images.length ? images[images.length - 1].e : '?';
      const fin_chargement = (images.find(i => i.e !== 'chargement' && i.e !== 'vide') || {}).t;
      const classiqueVu = images.some(i => i.e === 'classique');
      const ok = final === sc.attendu && (sc.attendu === 'classique' || sc.repli || !classiqueVu);
      res.push({ scenario: sc.nom, appareil: mobile ? 'téléphone' : 'ordinateur', ok, final, classique_affiche: classiqueVu, sequence: images.map(i => `${i.e}@${i.t}ms`).join(' → '), fin_chargement_ms: fin_chargement });
      await page.screenshot({ path: path.join(OUT, `flash_${AVANT ? 'avant' : 'apres'}_${res.length}.png`) }).catch(() => {});
      await ctx.close();
    }
  }
  affecter(null);
  await browser.close();
  for (const r of res) console.log(`${r.ok ? 'OK    ' : 'ECHEC '}${r.scenario} [${r.appareil}] : ${r.sequence}`);
  fs.writeFileSync(path.join(OUT, `flash_${AVANT ? 'avant' : 'apres'}.json`), JSON.stringify(res, null, 1));
  console.log(`${res.filter(r => r.ok).length}/${res.length} chargements conformes${AVANT ? ' (moteur AVANT correction)' : ''}`);
})().catch(e => { console.error(e); process.exit(1); });
