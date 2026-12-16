// Banc LOCAL : publication d'un thème en une action (bouton « Publier » + phrase de confirmation).
// Usage : node banc_publication.js <dossier_sortie>  (base locale tl_ui, migration 20261216_publication_directe appliquée)
const { chromium, fs, path, OUT, HOTE, journal, contexte, etape, attendre, execFileSync } = require('./banc_commun');
const psql = q => execFileSync('psql', ['-h', '/tmp/pgtl', '-p', '5499', '-U', 'postgres', '-d', 'tl_ui', '-qAt', '-v', 'ON_ERROR_STOP=1', '-c', q], { encoding: 'utf8' }).trim();
(async () => {
  execFileSync('psql', ['-h', '/tmp/pgtl', '-p', '5499', '-U', 'postgres', '-d', 'tl_ui', '-qAt', '-f', path.join(__dirname, '../../supabase/migrations-appliquees/2026-12-16/20261216_publication_directe.sql')]);
  psql(`update public.tr_theme_reglages set laboratoire_actif=true, publication_active=true where id=1`);
  const ID = psql(`select id from public.tr_themes where slug='neo'`), NOM = psql(`select nom from public.tr_themes where slug='neo'`);
  const browser = await chromium.launch();
  for (const mobile of [false, true]) {
    const tag = mobile ? 'téléphone' : 'ordinateur';
    psql(`update public.tr_theme_commerce set disponible_catalogue=false where theme_id='${ID}'`);
    const avant = psql(`select statut||'|'||coalesce(version_publiee_id::text,'') from public.tr_themes where id='${ID}'`);
    const { ctx, page } = await contexte(browser, 'admin', mobile);
    await page.goto(`https://${HOTE}/?demo=admin&admin=1`, { waitUntil: 'load' });
    await etape(page, `[${tag}] Studio : la carte du thème affiche « Publier » et l'état simplifié`, async () => {
      await attendre(page, () => typeof trAdminOpenSection === 'function' && document.querySelector('#trAdminNav'), null, 30000);
      // L'accueil de l'administration se charge d'abord : on ouvre le Laboratoire ensuite (sinon l'accueil le remplace).
      for (let k = 0; k < 4; k++) { await page.waitForTimeout(2500); await page.evaluate(() => trAdminOpenSection('theme-lab')); try { await attendre(page, () => document.querySelector('.trlab-cartes'), null, 8000); break; } catch (e) { if (k === 3) throw e; } }
      await page.evaluate(() => trLabPage('studio', 'editeur'));
      await attendre(page, n => [...document.querySelectorAll('.trv3-theme')].some(a => a.textContent.includes(n)), NOM, 30000);
      const r = await page.evaluate(n => { const a = [...document.querySelectorAll('.trv3-theme')].find(x => x.querySelector('strong').textContent === n);
        return { boutons: [...a.querySelectorAll('button')].map(b => b.textContent.trim()), etapes: /Envoyer en test|Demander la validation|Valider/.test(document.body.innerText), statut: a.querySelector('.tr-admin-chip').textContent }; }, NOM);
      if (!r.boutons.some(b => /^Publier/.test(b)) || r.etapes) throw new Error(JSON.stringify(r));
      return JSON.stringify(r);
    });
    await etape(page, `[${tag}] Phrase incorrecte : bouton bloqué ; phrase exacte : publié et disponible`, async () => {
      await page.evaluate(n => { const a = [...document.querySelectorAll('.trv3-theme')].find(x => x.querySelector('strong').textContent === n); [...a.querySelectorAll('button')].find(b => /^Publier/.test(b.textContent.trim())).click(); }, NOM);
      await attendre(page, () => !!document.getElementById('trLabPhrase'), null, 15000);
      await page.fill('#trLabPhrase', 'je publie');
      const bloque = await page.evaluate(() => document.getElementById('trLabPublierOk').disabled);
      await page.fill('#trLabPhrase', 'Je confirme que je publie');
      const libre = await page.evaluate(() => !document.getElementById('trLabPublierOk').disabled);
      await page.screenshot({ path: path.join(OUT, `publication_${tag}.png`) });
      await page.click('#trLabPublierOk');
      await attendre(page, () => !document.getElementById('trLabModale'), null, 20000);
      await page.waitForTimeout(800);
      const apres = psql(`select t.statut||'|'||t.version_publiee_id||'|'||c.disponible_catalogue||'|'||c.visible_boutique from public.tr_themes t join public.tr_theme_commerce c on c.theme_id=t.id where t.id='${ID}'`);
      const notice = await page.evaluate(() => (document.querySelector('.tr-admin-notice') || document.body).innerText.match(/est publié et disponible[^.]*\./) || '');
      if (!bloque || !libre || !/^publie\|\d+\|(t|true)\|(t|true)$/.test(apres) || !notice) throw new Error(JSON.stringify({ bloque, libre, avant, apres, notice }));
      return `avant ${avant} → après ${apres}`;
    });
    await ctx.close();
  }
  await browser.close();
  for (const e of journal.etapes) console.log(`${e.ok ? 'OK    ' : 'ECHEC '}${e.nom} — ${e.detail.slice(0, 300)}${e.erreurs.length ? ' | ' + e.erreurs.join(' | ').slice(0, 300) : ''}`);
  console.log(`${journal.etapes.filter(e => e.ok).length}/${journal.etapes.length} étapes réussies`);
})().catch(e => { console.error(e); process.exit(1); });
