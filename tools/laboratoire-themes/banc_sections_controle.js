// Banc LOCAL (interface) — rubriques « Sections » et « Centre de contrôle », et rendu des sections sur le site public.
// Base tl_ui uniquement. Usage : node banc_sections_controle.js <dossier_sortie>
const { chromium, fs, path, OUT, HOTE, ADMIN, journal, sql, contexte, etape, attendre, debordement, execFileSync } = require('./banc_commun');
const psql = q => execFileSync('psql', ['-h', '/tmp/pgtl', '-p', '5499', '-U', 'postgres', '-d', 'tl_ui', '-qAt', '-v', 'ON_ERROR_STOP=1', '-c', q], { encoding: 'utf8' }).trim();
const RESTO = '00000000-0000-4000-8000-0000000000a1';
const ouvrir = async (page, rubrique, pret) => {
  await attendre(page, () => typeof trAdminOpenSection === 'function' && document.querySelector('#trAdminNav'), null, 30000);
  for (let k = 0; k < 4; k++) { await page.waitForTimeout(2000); await page.evaluate(r => trAdminOpenSection(r), rubrique); try { await attendre(page, pret, null, 10000); return; } catch (e) { if (k === 3) throw e; } }
};
(async () => {
  psql(`set session_replication_role = replica; delete from public.tr_sections_versions; delete from public.tr_sections`);
  const browser = await chromium.launch();
  let { ctx, page } = await contexte(browser, 'admin', false);
  page.on('dialog', d => d.accept());
  await page.goto(`https://${HOTE}/?demo=admin&admin=1`, { waitUntil: 'load' });

  await etape(page, 'Navigation : rubriques « Sections » et « Centre de contrôle » présentes (19 rubriques)', async () => {
    await attendre(page, () => document.querySelector('#trAdminNav'), null, 30000);
    const r = await page.evaluate(() => ({ n: TR_ADMIN_SECTIONS.length, nav: document.querySelector('#trAdminNav').innerText }));
    if (r.n !== 19 || !/Sections/.test(r.nav) || !/Centre de contrôle/.test(r.nav)) throw new Error(JSON.stringify(r));
    return `${r.n} rubriques`;
  });

  await etape(page, 'Centre de contrôle : chiffres réels identiques à la base, graphiques SVG, donut', async () => {
    await ouvrir(page, 'control-center', () => document.querySelector('.trcc-kpi'));
    await page.evaluate(() => { trCc.periode = '30j'; return trCcCharger(); }); await page.waitForTimeout(1200);
    const ui = await page.evaluate(() => ({ kpi: [...document.querySelectorAll('.trcc-kpi b')].slice(0, 2).map(b => b.textContent), barres: document.querySelectorAll('.trcc-barre-svg').length, donuts: document.querySelectorAll('.trcc-arc').length, nd: /non disponible/.test(document.querySelector('.trcc').innerText) }));
    const restos = psql(`select count(*) from public.restaurants`), cmd = psql(`select count(*) from public.orders where created_at >= date_trunc('day', now()) - interval '29 days'`);
    const n = s => s.replace(/\s/g, '');
    if (n(ui.kpi[0]) !== restos || n(ui.kpi[1]) !== cmd || ui.barres < 30 || !ui.donuts || !ui.nd) throw new Error(JSON.stringify({ ui, restos, cmd }));
    return `restaurants ${restos}, commandes ${cmd}, ${ui.barres} barres, temps passé signalé « non disponible »`;
  }, 'cc_tableau');
  await etape(page, 'Centre de contrôle : filtres de période (aujourd’hui, année, personnalisée)', async () => {
    const r = [];
    for (const p of ['aujourdhui', 'hier', '7j', 'mois', 'annee']) { await page.evaluate(x => { trCc.periode = x; return trCcCharger(); }, p); await page.waitForTimeout(500); r.push(await page.evaluate(() => trCc.donnees && trCc.donnees.periode && Math.round((new Date(trCc.donnees.periode.fin) - new Date(trCc.donnees.periode.debut)) / 864e5))); }
    await page.evaluate(() => { trCc.periode = 'perso'; trCc.du = '2026-12-01'; trCc.au = '2026-12-10'; return trCcCharger(); }); await page.waitForTimeout(600);
    const perso = await page.evaluate(() => trCc.donnees.commandes.serie.length);
    if (r.some(x => x == null) || perso !== 10) throw new Error(JSON.stringify({ r, perso }));
    return `jours : ${r.join(', ')} ; personnalisée : ${perso} jours`;
  });
  await etape(page, 'Centre de contrôle : CSS dangereux refusé, CSS valide versionné puis restauré, zones masquées', async () => {
    await page.evaluate(() => { trCc.onglet = 'perso'; return trCcCharger(); }); await page.waitForTimeout(500);
    await page.fill('#trCcCssSaisie', '@import url(https://x.example/a.css);'); await page.evaluate(() => trCcEnregistrer(true)); await page.waitForTimeout(700);
    const refuse = psql(`select css_personnalise from public.tr_controle_reglages`) === '';
    await page.fill('#trCcCssSaisie', '.trcc-carte{border-radius:28px}'); await page.evaluate(() => trCcEnregistrer(true)); await page.waitForTimeout(700);
    const ok = psql(`select css_personnalise from public.tr_controle_reglages`) === '.trcc-carte{border-radius:28px}';
    const v = Number(psql(`select min(id) from public.tr_controle_reglages_versions`));
    await page.evaluate(id => trCcRestaurer(id), v); await page.waitForTimeout(800);
    const restaure = psql(`select css_personnalise from public.tr_controle_reglages`) === '';
    await page.evaluate(() => { trCc.onglet = 'modif'; return trCcCharger(); }); await page.waitForTimeout(400);
    await page.evaluate(() => trCcMasquer('frequentation', true)); await page.waitForTimeout(800);
    await page.evaluate(() => { trCc.onglet = 'tableau'; return trCcCharger(); }); await page.waitForTimeout(900);
    const masque = await page.evaluate(() => !/Fréquentation/.test(document.querySelector('.trcc-grille').innerText));
    if (!refuse || !ok || !restaure || !masque) throw new Error(JSON.stringify({ refuse, ok, restaure, masque }));
    return 'refus, version, restauration et masquage vérifiés en base';
  }, 'cc_perso');

  let idCode, idVisuel;
  await etape(page, 'Sections : création code (éditeur partagé + aperçu isolé), enregistrement en brouillon', async () => {
    await ouvrir(page, 'sections', () => document.querySelector('.trsec-barre'));
    await page.evaluate(() => trSecNouvelle('code')); await attendre(page, () => document.getElementById('trSecCode'), null, 10000);
    await page.fill('#trSecCode', '<div id="banc-code" style="padding:20px;background:#123">Bonjour {{restaurant.nom}}</div>');
    await page.waitForTimeout(700);
    const sandbox = await page.evaluate(() => { const f = document.querySelector('#trSecScene iframe.trs-cadre'); return f && f.getAttribute('sandbox'); });
    await page.evaluate(() => { trSec.ed.nom = 'Banc code'; trSec.ed.section_position = 'apres_entete'; return trSecEnregistrer(); }); await page.waitForTimeout(900);
    idCode = psql(`select id from public.tr_sections where nom='Banc code'`);
    const etat = psql(`select statut || ':' || (contenu_publie is null) from public.tr_sections where id='${idCode}'`);
    if (sandbox !== 'allow-scripts' || etat !== 'brouillon:true') throw new Error(JSON.stringify({ sandbox, etat }));
    return `cadre isolé (${sandbox}), ${etat}`;
  }, 'sections_code');
  await etape(page, 'Sections : visuelle depuis la bibliothèque, ciblée sur un restaurant, publiée avant les produits', async () => {
    await page.evaluate(() => { trSec.vue = 'bibliotheque'; trSec.ed = null; return trSecCharger(); }); await page.waitForTimeout(600);
    const modeles = await page.evaluate(() => document.querySelectorAll('.trsec-modele').length);
    await page.evaluate(() => trSecDepuisModele(0)); await page.waitForTimeout(400);
    await page.evaluate(id => { trSec.ed.nom = 'Banc visuel'; trSec.ed.section_position = 'avant_produits'; trSec.ed.portee = 'ciblee'; trSec.ed.restaurants = [id]; return trSecPublier(); }, RESTO);
    await page.waitForTimeout(1500);
    idVisuel = psql(`select id from public.tr_sections where nom='Banc visuel'`);
    const etat = psql(`select statut || ':' || portee || ':' || cardinality(restaurants) from public.tr_sections where id='${idVisuel}'`);
    if (modeles < 6 || etat !== 'publiee:ciblee:1') throw new Error(JSON.stringify({ modeles, etat }));
    return `${modeles} modèles, ${etat}`;
  }, 'sections_visuel');
  await etape(page, 'Sections : conflit d’écriture détecté (modification concurrente)', async () => {
    await page.evaluate(id => trSecOuvrir(id), idVisuel); await page.waitForTimeout(800);
    psql(`update public.tr_sections set maj_le = now() + interval '1 second' where id='${idVisuel}'`);
    const r = await page.evaluate(() => trSecEnregistrer(true)); await page.waitForTimeout(500);
    if (r !== false) throw new Error('conflit non détecté');
    return 'enregistrement refusé, rien écrasé';
  });
  await etape(page, 'Fiche restaurant (IMG-03) : 5 raccourcis en haut à droite, cartes en lecture seule inchangées', async () => {
    await page.evaluate(id => trAdminRenderDetail({restaurant: {id, name: 'Chez Fatou (démo)', is_published: true}, product_count: 3}), RESTO);
    await attendre(page, () => document.querySelectorAll('#trFicheRacc > *').length >= 5, null, 15000);
    const r = await page.evaluate(() => ({ racc: [...document.querySelectorAll('#trFicheRacc > *')].map(x => x.textContent.trim()), cartes: document.querySelectorAll('.tr-admin-detail-item').length, droite: getComputedStyle(document.getElementById('trFicheRacc')).justifyContent }));
    if (r.racc.length !== 5 || !/Sections : 1/.test(r.racc.join('|')) || r.cartes !== 18) throw new Error(JSON.stringify(r));
    return r.racc.join(' | ');
  }, 'fiche_raccourcis');
  const listeSections = await page.evaluate(() => { trSec.vue = 'liste'; trSec.ed = null; trSec.modifie = false; return trSecCharger().then(() => document.querySelectorAll('.trsec-barre + * tbody tr, .tr-admin-table tbody tr').length); });
  await page.screenshot({ path: path.join(OUT, 'sections_liste.png'), fullPage: false });
  await ctx.close();

  // Site public : la section ciblée publiée s'affiche avant les produits ; le brouillon jamais.
  ({ ctx, page } = await contexte(browser, 'vitrine', true));
  await page.goto(`https://${HOTE}/?demo=gestionnaire`, { waitUntil: 'load' });
  await etape(page, 'Site public : section publiée ciblée affichée avant les produits, brouillon absent', async () => {
    await attendre(page, () => typeof RESTAURANT !== 'undefined' && RESTAURANT && RESTAURANT.id && window.TRS, null, 30000);
    await page.evaluate(() => { if (typeof setView === 'function') setView('storefront'); }); await page.waitForTimeout(1500);
    const n = await page.evaluate(id => TRS.appliquer(id), RESTO); await page.waitForTimeout(600);
    const r = await page.evaluate(() => { const s = [...document.querySelectorAll('.trs-section')]; const menu = document.getElementById('tgMenu'); return { n: s.length, avantMenu: s.length ? !!(s[0].compareDocumentPosition(menu) & Node.DOCUMENT_POSITION_FOLLOWING) : false, texte: s.map(x => x.innerText.slice(0, 40)) }; });
    const d = await debordement(page);
    if (n !== 1 || r.n !== 1 || !r.avantMenu || d > 0) throw new Error(JSON.stringify({ n, r, d }));
    return `${r.n} section, placée avant les produits, débordement ${d}px`;
  }, 'site_section');
  await etape(page, 'Site public : un autre restaurant ne reçoit pas la section ciblée', async () => {
    psql(`insert into public.restaurants (id, name, slug, owner_id) values ('00000000-0000-4000-8000-0000000000b2', 'Autre banc', 'autre-banc', '00000000-0000-0000-0000-00000000c0c0') on conflict do nothing`);
    const autre = '00000000-0000-4000-8000-0000000000b2';
    const r = sql(null, 'tr_sections_vitrine', { p_restaurant: autre });
    if (!r.ok || r.data.length !== 0) throw new Error(JSON.stringify(r));
    return 'aucune section pour un autre restaurant';
  });
  await ctx.close(); await browser.close();
  for (const e of journal.etapes) console.log(`${e.ok ? 'OK    ' : 'ECHEC '}${e.nom} — ${e.detail}${e.erreurs.length ? ' | ' + e.erreurs.join(' | ') : ''}`);
  console.log(`(liste : ${listeSections} lignes)`);
  console.log(`${journal.etapes.filter(e => e.ok).length}/${journal.etapes.length} étapes réussies`);
})().catch(e => { console.error(e); process.exit(1); });
