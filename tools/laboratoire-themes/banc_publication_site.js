// Banc LOCAL : « je modifie, j'enregistre, je publie et je retrouve mes modifications sur le site public ».
// Parcours réels du restaurateur (gestionnaire en mode démonstration + base PostgreSQL locale tl_ui) :
//  P1 site déjà ouvert dans l'application (« Voir mon site ») après publication ;
//  P2 nouvel onglet du même navigateur (copie locale du thème présente) : jamais l'ancienne version, même un instant ;
//  P3 site public déjà ouvert dans un autre onglet pendant la publication : mis à jour sans recharger ;
//  P4 publication vérifiée : le message de réussite n'apparaît que si le site public lit bien la nouvelle version ;
//  P5 enregistrement : « Enregistrer » confirme un brouillon réellement relu sur le serveur, non visible publiquement.
// Usage : BANC_THEMES=<dossier soleil.json> node banc_publication_site.js <dossier_sortie>
const { chromium, fs, path, OUT, HOTE, ADMIN, PROPRIO, journal, sql, contexte, etape, attendre, execFileSync } = require('./banc_commun');
const psql = q => execFileSync('psql', ['-h', '/tmp/pgtl', '-p', '5499', '-U', 'postgres', '-d', 'tl_ui', '-qAt', '-v', 'ON_ERROR_STOP=1', '-c', q], { encoding: 'utf8' }).trim();
const RESTO = '00000000-0000-4000-8000-0000000000a1';
const DEFS = process.env.BANC_THEMES || '/home/claude/vivant/defs';
const CHEMIN = 'body>main:nth-of-type(1)>section:nth-of-type(2)>div:nth-of-type(2)>p:nth-of-type(1)';
let TH;
function preparer() {
  psql(`update public.tr_theme_reglages set laboratoire_actif=true, exposition_restaurants=true, module_actif=true, boutique_active=true, utilisation_active=true, personnalisation_active=true, previsualisations_autorisees=true, consultations_autorisees=true where id=1`);
  psql(`set session_replication_role = replica; delete from public.tr_theme_perso_versions; delete from public.tr_theme_perso_sites; delete from public.tr_theme_affectations where restaurant_id='${RESTO}'; delete from public.tr_themes where slug='publication-soleil'`);
  const d = JSON.parse(fs.readFileSync(path.join(DEFS, 'soleil.json'), 'utf8'));
  const c = sql(ADMIN, 'tr_admin_theme_creer', { p_meta: { nom: 'Soleil publication', slug: 'publication-soleil' }, p_definition: d.definition }); if (!c.ok) throw new Error(c.message);
  TH = psql(`select id from public.tr_themes where slug='publication-soleil'`);
  const p = sql(ADMIN, 'tr_admin_theme_publier', { p_theme: TH, p_confirmation: 'je confirme que je publie' });
  if (!p.ok && !/déjà/.test(p.message || '')) for (const a of ['demander_validation', 'valider', 'publier', 'rendre_disponible']) sql(ADMIN, 'tr_admin_theme_action', { p_theme: TH, p_action: a });
  sql(ADMIN, 'tr_admin_theme_commerce', { p_theme: TH, p_reglages: { type_acces: 'gratuit', visible_boutique: true, utilisation_autorisee: true } });
  const u = sql(PROPRIO, 'tr_theme_utiliser', { p_restaurant: RESTO, p_theme: TH }); if (!u.ok) throw new Error(u.message);
}
// Texte du paragraphe d'introduction dans le cadre du site (page d'accueil), ou null si absent.
async function texteSite(page) {
  const f = page.frames().find(x => x.url() === 'about:srcdoc' && x.parentFrame() === page.mainFrame());
  if (!f) return null;
  try { return await f.evaluate(c => { const e = document.querySelector(c); return e ? e.textContent.trim() : null; }, CHEMIN); } catch (e) { return null; }
}
async function attendreTexte(page, attendu, ms) { const t0 = Date.now(); let t; while (Date.now() - t0 < ms) { t = await texteSite(page); if (t === attendu) return t; await page.waitForTimeout(150); } return t; }
async function publierDepuisEditeur(page, texte) {
  await page.evaluate(() => { setView('dashboard'); if (typeof trp !== 'undefined') { trp.codes = []; trp.arbre = []; } trpOuvrir(); });
  await attendre(page, () => typeof trp !== 'undefined' && trp.ouvert && trp.codes && trp.codes.length, null, 30000);
  await page.evaluate(([c, t]) => trpSetCode(trp.codes[0], c, 'texte', t), [CHEMIN, texte]);
  await page.evaluate(() => trpPublier()); await attendre(page, () => document.getElementById('trpPublierOk'), null, 10000);
  await page.click('#trpPublierOk');
  try { await attendre(page, () => !trp.modifie && trp.publieLe, null, 15000); } catch (e) { const dd = await page.evaluate(() => window.__trpDiff); console.log('DIFF', JSON.stringify(dd)); throw new Error('publication non confirmée'); }
  await page.waitForTimeout(400);
  return page.evaluate(() => ({ etat: trp.etat, toast: [...document.querySelectorAll('.toast,#toast,[class*=toast]')].map(x => x.textContent).join(' | ').slice(0, 200) }));
}
(async () => {
  preparer();
  const browser = await chromium.launch();
  const { ctx, page } = await contexte(browser, 'gestionnaire', false);
  page.on('dialog', d => d.accept());
  await page.goto(`https://${HOTE}/?demo=gestionnaire`, { waitUntil: 'load' });
  await attendre(page, () => typeof trpOuvrir === 'function' && typeof RESTAURANT !== 'undefined' && RESTAURANT.id && PRODUCTS.length, null, 30000);
  // Le site public est d'abord ouvert une fois dans l'application (comme le restaurateur qui consulte son site).
  await page.evaluate(() => setView('storefront'));
  const origine = await attendreTexte(page, '__jamais__', 6000);

  await etape(page, 'P1 Publication puis « Voir mon site » dans la même application : la nouvelle version est affichée', async () => {
    const r = await publierDepuisEditeur(page, 'Texte publié numéro 1');
    await page.evaluate(() => { trpFermer(true); setView('storefront'); });
    const t = await attendreTexte(page, 'Texte publié numéro 1', 6000);
    if (t !== 'Texte publié numéro 1') throw new Error(JSON.stringify({ origine, affiche: t, r }));
    return `avant : « ${origine} » → après : « ${t} » (${r.etat})`;
  }, 'pb01_meme_application');

  await etape(page, 'P2 Nouvel onglet (copie locale du thème présente) : aucune ancienne version affichée, même un instant', async () => {
    await publierDepuisEditeur(page, 'Texte publié numéro 2'); await page.evaluate(() => trpFermer(true));
    const p2 = await ctx.newPage();
    await p2.addInitScript(() => { window.__vus = []; const t0 = performance.now(); const sonde = () => { const f = document.querySelector('iframe.trb-code-cadre'); if (f) { try { /* contenu non lisible (origine opaque) : on garde le srcdoc */ const s = f.getAttribute('srcdoc') || ''; const m = /Texte publié numéro (\d)/.exec(s); const v = m ? 'publié n°' + m[1] : 'thème d’origine'; if (window.__vus[window.__vus.length - 1] !== v) window.__vus.push(v); } catch (e) {} } if (performance.now() - t0 < 9000) requestAnimationFrame(sonde); }; requestAnimationFrame(sonde); });
    await p2.goto(`https://${HOTE}/?demo=gestionnaire`, { waitUntil: 'load' });
    await attendre(p2, () => typeof RESTAURANT !== 'undefined' && RESTAURANT.id, null, 30000);
    await p2.evaluate(() => setView('storefront'));
    const t = await attendreTexte(p2, 'Texte publié numéro 2', 8000); await p2.waitForTimeout(1500);
    const vus = await p2.evaluate(() => window.__vus);
    await p2.close();
    // Les retouches du restaurateur sont appliquées dans le cadre : le srcdoc contient le texte publié (retouche) ou celui du thème.
    if (t !== 'Texte publié numéro 2' || vus.some(v => /n°1/.test(v))) throw new Error(JSON.stringify({ t, vus }));
    return `affiché : « ${t} » ; versions vues pendant le chargement : ${vus.join(' → ')}`;
  }, 'pb02_nouvel_onglet');

  await etape(page, 'P3 Site public déjà ouvert dans un autre onglet pendant la publication : mis à jour sans recharger', async () => {
    const p3 = await ctx.newPage();
    await p3.goto(`https://${HOTE}/?demo=gestionnaire`, { waitUntil: 'load' });
    await attendre(p3, () => typeof RESTAURANT !== 'undefined' && RESTAURANT.id, null, 30000);
    await p3.evaluate(() => setView('storefront'));
    const avant = await attendreTexte(p3, 'Texte publié numéro 2', 8000);
    await publierDepuisEditeur(page, 'Texte publié numéro 3'); await page.evaluate(() => trpFermer(true));
    const apres = await attendreTexte(p3, 'Texte publié numéro 3', 8000);
    await p3.close();
    if (avant !== 'Texte publié numéro 2' || apres !== 'Texte publié numéro 3') throw new Error(JSON.stringify({ avant, apres }));
    return `autre onglet : « ${avant} » → « ${apres} » sans rechargement`;
  }, 'pb03_autre_onglet');

  await etape(page, 'P4 Publication vérifiée : le site public relit bien la version publiée avant le message de réussite', async () => {
    const r = await publierDepuisEditeur(page, 'Texte publié numéro 4');
    const pub = sql(null, 'tr_theme_perso_public', { p_restaurant: RESTO }).data;
    await page.evaluate(() => trpFermer(true));
    const ok = JSON.stringify(pub.surcharges).includes('Texte publié numéro 4');
    if (!ok || !/vérifi|en ligne/i.test(r.etat + ' ' + r.toast)) throw new Error(JSON.stringify({ r, ok })); return `${r.etat} — ${r.toast}`;
  }, 'pb04_verifie');

  await etape(page, 'P5 « Enregistrer » : brouillon confirmé par le serveur, site public inchangé tant que non publié', async () => {
    await page.evaluate(() => { setView('dashboard'); if (typeof trp !== 'undefined') { trp.codes = []; trp.arbre = []; } trpOuvrir(); });
    await attendre(page, () => typeof trp !== 'undefined' && trp.ouvert && trp.codes && trp.codes.length, null, 30000);
    await page.evaluate(c => trpSetCode(trp.codes[0], c, 'texte', 'Brouillon seulement'), CHEMIN);
    await page.evaluate(() => trpEnregistrer && trpEnregistrer());
    await attendre(page, () => /enregistré/i.test(trp.etat || ''), null, 10000);
    const e = await page.evaluate(() => ({ etat: trp.etat, barre: (document.getElementById('trpStatut') || {}).textContent }));
    const brouillon = psql(`select brouillon::text like '%Brouillon seulement%' from public.tr_theme_perso_sites where restaurant_id='${RESTO}'`);
    const pub = JSON.stringify(sql(null, 'tr_theme_perso_public', { p_restaurant: RESTO }).data);
    await page.evaluate(() => trpFermer(true));
    if (brouillon !== 't' || pub.includes('Brouillon seulement') || !/non publi/i.test(e.barre || '')) throw new Error(JSON.stringify({ e, brouillon }));
    return `${e.etat} ; barre « ${e.barre} » ; public inchangé`;
  }, 'pb05_brouillon');

  await browser.close();
  fs.writeFileSync(path.join(OUT, 'journal_publication_site.json'), JSON.stringify(journal, null, 1));
  journal.etapes.forEach(e => console.log((e.ok ? 'OK  ' : 'KO  ') + e.nom + (e.detail ? ' — ' + e.detail : '') + (e.erreurs.length ? ' ⚠ ' + e.erreurs.join(' / ') : '')));
  console.log(`== ${journal.etapes.filter(e => e.ok).length}/${journal.etapes.length}`);
})().catch(e => { console.error(e); process.exit(1); });
