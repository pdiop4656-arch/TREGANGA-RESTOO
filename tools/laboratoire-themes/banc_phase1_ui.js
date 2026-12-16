// Banc LOCAL (interface) — Phase 1 : carte « Libellés des boutons et cartes de thèmes » → boutons du gestionnaire ;
// suppression définitive depuis les cartes du Studio (sélection multiple, analyse, phrase, résultat en base).
const { chromium, fs, path, OUT, HOTE, ADMIN, journal, sql, contexte, etape, attendre, execFileSync } = require('./banc_commun');
const psql = q => execFileSync('psql', ['-h', '/tmp/pgtl', '-p', '5499', '-U', 'postgres', '-d', 'tl_ui', '-qAt', '-v', 'ON_ERROR_STOP=1', '-c', q], { encoding: 'utf8' }).trim();
const ouvrirLabo = async page => {
  await attendre(page, () => typeof trAdminOpenSection === 'function' && document.querySelector('#trAdminNav'), null, 30000);
  for (let k = 0; k < 4; k++) { await page.waitForTimeout(2500); await page.evaluate(() => trAdminOpenSection('theme-lab')); try { await attendre(page, () => document.querySelector('.trlab-cartes'), null, 8000); return; } catch (e) { if (k === 3) throw e; } }
};
(async () => {
  psql(`update public.tr_theme_reglages set laboratoire_actif=true, exposition_restaurants=true, module_actif=true, boutique_active=true, utilisation_active=true, publication_active=true, theme_labels='{}'`);
  for (const s of ['audace', 'epure', 'prestige']) { const id = psql(`select id from public.tr_themes where slug='${s}'`); sql(ADMIN, 'tr_admin_theme_publier', { p_theme: id, p_confirmation: 'je confirme que je publie' }); }
  psql(`update public.tr_theme_commerce set type_acces='payant', prix_fcfa=5000, achat_autorise=true where theme_id=(select id from public.tr_themes where slug='prestige')`);
  const browser = await chromium.launch();
  let { ctx, page } = await contexte(browser, 'admin', false);
  page.on('dialog', d => d.accept());
  await page.goto(`https://${HOTE}/?demo=admin&admin=1`, { waitUntil: 'load' });
  await etape(page, 'Administration : carte des libellés à droite de « Nom affiché », aperçu en direct, enregistrement', async () => {
    await ouvrirLabo(page);
    await page.evaluate(() => trLabPage('parametres'));
    await attendre(page, () => !!document.querySelector('[data-libelle="label_ajouter"]'), null, 20000);
    const place = await page.evaluate(() => { const t = [...document.querySelectorAll('.trv3-hp h4 > span:first-child')].map(x => x.textContent); return t.indexOf('Libellés des boutons et cartes de thèmes') - t.indexOf('Nom affiché'); });
    await page.fill('[data-libelle="label_ajouter"]', 'Prendre ce thème'); await page.fill('[data-libelle="label_voir_theme"]', 'Découvrir');
    const apercu = await page.evaluate(() => document.getElementById('trV3LibApercu').innerText);
    await page.screenshot({ path: path.join(OUT, 'libelles_carte.png'), fullPage: false });
    await page.evaluate(() => [...document.querySelectorAll('button')].find(b => b.textContent.trim() === 'Enregistrer' && b.closest('.trv3-hp') && b.closest('.trv3-hp').querySelector('[data-libelle]')).click());
    await page.waitForTimeout(1500);
    const base = psql(`select theme_labels::text from public.tr_theme_reglages`);
    if (place !== 1 || !/Prendre ce thème/.test(apercu) || !/Prendre ce thème/.test(base) || !/Découvrir/.test(base)) throw new Error(JSON.stringify({ place, apercu, base }));
    return base;
  }, 'libelles_admin');
  await etape(page, 'Studio : sélection de 2 thèmes, analyse, phrase exacte, suppression définitive', async () => {
    await page.evaluate(() => trLabPage('studio', 'editeur'));
    await attendre(page, () => !!document.getElementById('trV3BarreSel'), null, 30000);
    const ids = ['express', 'grand-ecran'].map(s => psql(`select id from public.tr_themes where slug='${s}'`));
    for (const id of ids) await page.check(`[data-coche-theme="${id}"]`);
    const barre = await page.evaluate(() => document.querySelector('#trV3BarreSel .sup').textContent.trim());
    await page.click('#trV3BarreSel .sup');
    await attendre(page, () => !!document.getElementById('trLabSupPhrase'), null, 15000);
    await page.fill('#trLabSupPhrase', 'supprimer');
    const bloque = await page.evaluate(() => document.getElementById('trLabSupOk').disabled);
    await page.fill('#trLabSupPhrase', 'Supprimer définitivement 2 thèmes');
    const libre = await page.evaluate(() => !document.getElementById('trLabSupOk').disabled);
    const texte = await page.evaluate(() => document.getElementById('trLabModale').innerText);
    await page.screenshot({ path: path.join(OUT, 'suppression_modale.png') });
    await page.click('#trLabSupOk'); await page.waitForTimeout(2500);
    const reste = psql(`select count(*) from public.tr_themes where id in ('${ids.join("','")}')`), copies = psql(`select count(*) from public.tr_themes_supprimes where theme_id in ('${ids.join("','")}')`);
    if (!/la sélection \(2 thèmes\)/.test(barre) || !bloque || !libre || !/Express Livraison/.test(texte) || reste !== '0' || copies !== '2') throw new Error(JSON.stringify({ barre, bloque, libre, reste, copies }));
    return `${barre} → supprimés, 2 copies de sécurité`;
  }, 'suppression_resultat');
  await ctx.close();
  ({ ctx, page } = await contexte(browser, 'gestionnaire', true));
  await page.goto(`https://${HOTE}/?demo=gestionnaire`, { waitUntil: 'load' });
  await etape(page, 'Gestionnaire : libellés personnalisés sur les cartes (gratuit → « Prendre ce thème », payant → « Acheter · prix »)', async () => {
    await attendre(page, () => typeof setDashSection === 'function' && typeof RESTAURANT !== 'undefined' && RESTAURANT && RESTAURANT.id, null, 30000);
    await page.waitForTimeout(1500); await page.evaluate(() => setDashSection('themes'));
    await attendre(page, () => document.querySelectorAll('#trThListe .tr-theme-carte').length > 0, null, 20000);
    const b = await page.evaluate(() => [...document.querySelectorAll('#trThListe .tr-theme-carte')].map(c => [...c.querySelectorAll('button')].map(x => x.textContent.trim()).join(' | ')));
    if (!b.some(x => x === 'Découvrir | Prendre ce thème') || !b.some(x => /^Découvrir \| Acheter · 5 000 FCFA$/.test(x.replace(/\s/g, ' ')))) throw new Error(JSON.stringify(b));
    await page.screenshot({ path: path.join(OUT, 'libelles_gestionnaire.png') });
    return JSON.stringify(b);
  });
  await ctx.close(); await browser.close();
  for (const e of journal.etapes) console.log(`${e.ok ? 'OK    ' : 'ECHEC '}${e.nom} — ${e.detail.slice(0, 300)}${e.erreurs.length ? ' | ' + e.erreurs.join(' | ').slice(0, 300) : ''}`);
  console.log(`${journal.etapes.filter(e => e.ok).length}/${journal.etapes.length} étapes réussies`);
})().catch(e => { console.error(e); process.exit(1); });
