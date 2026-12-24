// Banc LOCAL (base tl_ui) — chaîne complète des images dans l'éditeur visuel, sur le thème « Saveurs d'Or »
// (thème réellement utilisé par le restaurant de test en production) et sa situation réelle :
//  - photo de couverture du thème introuvable chez l'hébergeur (Unsplash : 404) ;
//  - image posée par erreur dans le VOILE transparent qui couvre la photo (« image à la place du texte »).
// I0 constat · I1 clic sur la photo = la photo (pas le voile), vignette « indisponible » claire · I2 transfert de
// l'image sur la photo (panneau = canvas) · I3 enregistrement puis éditeur rouvert après actualisation · I4 publication
// puis site public · I5 poids des images téléchargées · I6 aperçu en échec : rechargement auto puis message clair ·
// I7 lecture publique : une coupure réseau est retentée automatiquement.
// Usage : BANC_THEMES=<dossier des exports JSON> node banc_images_editeur.js <dossier_sortie>
const { chromium, fs, path, OUT, HOTE, ADMIN, PROPRIO, journal, sql, contexte, etape, attendre, execFileSync } = require('./banc_commun');
const psql = q => execFileSync('psql', ['-h', '/tmp/pgtl', '-p', '5499', '-U', 'postgres', '-d', 'tl_ui', '-qAt', '-v', 'ON_ERROR_STOP=1', '-c', q], { encoding: 'utf8' }).trim();
const RESTO = '00000000-0000-4000-8000-0000000000a1';
const DEFS = process.env.BANC_THEMES || '/home/claude/vivant/defs';
const VOILE = 'body>main:nth-of-type(1)>section:nth-of-type(1)>div:nth-of-type(2)';
const PHOTO = 'body>main:nth-of-type(1)>section:nth-of-type(1)>div:nth-of-type(1)';
const IMG_A = 'https://cdn.shopify.com/s/files/1/0696/6768/4540/files/3d8dff86-995d-4cb4-93ff-a121bae2220f.jpg?v=1785948689';
const MORTE = 'photo-1515003197210-e0cd7184f8b5';
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
let TH;
function preparer() {
  psql(`update public.tr_theme_reglages set laboratoire_actif=true, exposition_restaurants=true, module_actif=true, boutique_active=true, utilisation_active=true, personnalisation_active=true, previsualisations_autorisees=true, consultations_autorisees=true where id=1`);
  psql(`set session_replication_role = replica; delete from public.tr_theme_perso_versions; delete from public.tr_theme_perso_sites; delete from public.tr_theme_affectations where restaurant_id='${RESTO}'; delete from public.tr_themes where slug='images-or'`);
  const d = JSON.parse(fs.readFileSync(path.join(DEFS, 'or.json'), 'utf8'));
  const c = sql(ADMIN, 'tr_admin_theme_creer', { p_meta: { nom: "Saveurs d'Or images", slug: 'images-or' }, p_definition: d.definition }); if (!c.ok) throw new Error(c.message);
  TH = psql(`select id from public.tr_themes where slug='images-or'`);
  const p = sql(ADMIN, 'tr_admin_theme_publier', { p_theme: TH, p_confirmation: 'je confirme que je publie' });
  if (!p.ok && !/déjà/.test(p.message || '')) for (const a of ['demander_validation', 'valider', 'publier', 'rendre_disponible']) sql(ADMIN, 'tr_admin_theme_action', { p_theme: TH, p_action: a });
  sql(ADMIN, 'tr_admin_theme_commerce', { p_theme: TH, p_reglages: { type_acces: 'gratuit', visible_boutique: true, utilisation_autorisee: true } });
  const u = sql(PROPRIO, 'tr_theme_utiliser', { p_restaurant: RESTO, p_theme: TH }); if (!u.ok) throw new Error(u.message);
}
const demandes = [];
async function routes(ctx) {
  await ctx.route(/images\.unsplash\.com|cdn\.shopify\.com/, r => { const u = r.request().url(); demandes.push(u); return u.includes(MORTE) ? r.fulfill({ status: 404, body: 'introuvable' }) : r.fulfill({ status: 200, contentType: 'image/png', body: PNG, headers: { 'access-control-allow-origin': '*' } }); });
}
const cadreSite = page => page.frames().find(f => f.url() === 'about:srcdoc' && f.parentFrame() === page.mainFrame());
const cadreEditeur = page => { const ap = page.frames().find(f => /tr_editeur=perso/.test(f.url())); return ap && ap.childFrames().find(f => f.url() === 'about:srcdoc'); };
async function ouvrirEditeur(page) {
  await page.evaluate(() => { setView('dashboard'); if (typeof trp !== 'undefined') { trp.codes = []; trp.arbre = []; } trpOuvrir(); });
  await attendre(page, () => typeof trp !== 'undefined' && trp.ouvert && trp.codes && trp.codes.length && trp.apercu && trp.apercu.etat === 'pret', null, 40000);
  const t0 = Date.now(); while (Date.now() - t0 < 15000) { const f = cadreEditeur(page); if (f) { try { if (await f.evaluate(() => !!document.querySelector('section.hero') && document.readyState === 'complete')) break; } catch (e) {} } await page.waitForTimeout(200); }
  await page.waitForTimeout(1800);
}
async function cliquerPhoto(page) {
  // Zone de la couverture SANS texte (à droite, en haut) : sous le doigt, il n'y a que le voile puis la photo.
  const f = cadreEditeur(page); const box = await f.evaluate(() => { const r = document.querySelector('section.hero').getBoundingClientRect(); return { x: r.left + r.width * 0.92, y: r.top + 70 }; });
  await f.evaluate(({ x, y }) => { const t = document.elementFromPoint(x, y); t.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, clientX: x, clientY: y, view: window })); }, box);
  await attendre(page, () => trp.sel && trp.sel.kind === 'code', null, 8000);
  return page.evaluate(() => trp.sel.info);
}
const fondPhoto = f => f.evaluate(() => getComputedStyle(document.querySelector('.hero-image')).backgroundImage);
const base = u => String(u || '').split('?')[0];

(async () => {
  preparer();
  const browser = await chromium.launch();
  const { ctx, page } = await contexte(browser, 'gestionnaire', false);
  await routes(ctx); page.on('dialog', d => d.accept());
  await page.goto(`https://${HOTE}/?demo=gestionnaire`, { waitUntil: 'load' });
  await attendre(page, () => typeof trpOuvrir === 'function' && typeof RESTAURANT !== 'undefined' && RESTAURANT.id && PRODUCTS.length, null, 30000);

  await etape(page, "I0 CONSTAT (situation de production reproduite) : image posée dans le voile → petite image, photo de couverture inchangée", async () => {
    await ouvrirEditeur(page);
    await page.evaluate(([c, ch, u]) => trpSetCode(c, ch, 'image', u), [await page.evaluate(() => trp.codes[0]), VOILE, IMG_A]);
    await page.evaluate(() => trpPublier()); await attendre(page, () => document.getElementById('trpPublierOk'), null, 10000); await page.click('#trpPublierOk');
    await attendre(page, () => !trp.modifie && trp.publieLe, null, 20000); await page.evaluate(() => { const b = document.querySelector('[onclick*="trpFermerModale"]'); if (b) b.click(); });
    const f = cadreEditeur(page); await page.waitForTimeout(800);
    const r = await f.evaluate(v => { const e = document.querySelector('.hero-shade'), i = e && e.querySelector('img.trp-logo-img'); return { petite: i ? Math.round(i.getBoundingClientRect().height) + 'px' : null, fond: getComputedStyle(document.querySelector('.hero-image')).backgroundImage.slice(0, 90) }; }, VOILE);
    if (!r.petite || !/unsplash/.test(r.fond)) throw new Error(JSON.stringify(r));
    return `image du panneau ≠ photo affichée : petite image de ${r.petite} dans le voile ; photo de couverture toujours « ${r.fond.slice(0, 70)}… » (introuvable)`;
  }, 'im0_constat');

  await etape(page, "I1 Clic sur la photo de couverture : la PHOTO est sélectionnée (pas le voile) ; vignette « Image indisponible » claire ; image du voile signalée", async () => {
    const i = await cliquerPhoto(page);
    await page.waitForTimeout(2500);
    const p = await page.evaluate(() => { const pa = document.getElementById('trpPanneau'); const v = [...pa.querySelectorAll('.trp-vign')]; return { texte: pa.innerText.slice(0, 900), ko: v.filter(x => x.classList.contains('ko')).length, vign: v.length }; });
    const okSel = i.chemin === PHOTO || (i.dessous && i.dessous.chemin === PHOTO) || (i.dessus || []).includes(VOILE);
    if (!okSel || !/Photo de couverture|posée par erreur/i.test(p.texte) || !p.ko || !/Image indisponible/.test(p.texte)) throw new Error(JSON.stringify({ chemin: i.chemin, dessous: i.dessous, dessus: i.dessus, p }));
    return `sélection : ${i.chemin === PHOTO ? 'la photo' : 'le voile → photo dessous ' + (i.dessous && i.dessous.chemin)} ; ${p.ko} vignette « Image indisponible » ; panneau : « ${p.texte.replace(/\s+/g, ' ').slice(0, 160)}… »`;
  }, 'im1_selection');

  await etape(page, "I2 « Utiliser cette image comme photo de couverture » : brouillon, panneau et canvas montrent la MÊME image ; petite image retirée", async () => {
    await page.click('#trpPanneau button:has-text("comme photo")');
    await page.waitForTimeout(1500);
    const S = await page.evaluate(() => (trp.S.code || {})[trp.codes[0]] || {});
    const f = cadreEditeur(page), fond = await fondPhoto(f), petite = await f.evaluate(() => !!document.querySelector('.hero-shade img.trp-logo-img'));
    const st = (S[PHOTO] || {}).style || {};
    if (st.fondImage !== IMG_A || (S[VOILE] || {}).image || petite || !fond.includes(base(IMG_A))) throw new Error(JSON.stringify({ st, voile: S[VOILE], petite, fond: fond.slice(0, 160) }));
    return `brouillon : photo = image choisie, voile vidé ; canvas : ${fond.slice(5, 120)}…`;
  }, 'im2_transfert');

  await etape(page, "I3 Enregistrer, actualiser la page, rouvrir l'éditeur : la même image au même endroit, panneau = canvas", async () => {
    await page.evaluate(() => trpEnregistrer()); await attendre(page, () => !trp.sauverT && !trp.enCours && !trp.erreur, null, 15000); await page.waitForTimeout(500);
    await page.reload({ waitUntil: 'load' });
    await attendre(page, () => typeof trpOuvrir === 'function' && typeof RESTAURANT !== 'undefined' && RESTAURANT.id && PRODUCTS.length, null, 30000);
    await ouvrirEditeur(page);
    const i = await cliquerPhoto(page); await page.waitForTimeout(1500);
    const v = await page.evaluate(() => { const im = document.querySelector('#trpPanneau .trp-vign img'); return im ? { pleine: im.dataset.pleine, ko: im.parentNode.classList.contains('ko') } : null; });
    const fond = await fondPhoto(cadreEditeur(page));
    if (!v || v.pleine !== IMG_A || v.ko || !fond.includes(base(IMG_A))) throw new Error(JSON.stringify({ chemin: i.chemin, v, fond: fond.slice(0, 160) }));
    return `après actualisation : panneau « ${base(v.pleine).slice(-40)} » = canvas « ${base(fond.replace(/^url\("?/, '')).slice(-40)} »`;
  }, 'im3_reouverture');

  await etape(page, "I4 Publier puis ouvrir le site public : la photo de couverture est l'image choisie, plus de petite image", async () => {
    await page.evaluate(() => trpPublier()); await attendre(page, () => document.getElementById('trpPublierOk'), null, 10000); await page.click('#trpPublierOk');
    await attendre(page, () => !trp.modifie && trp.publieLe, null, 20000);
    const p2 = await ctx.newPage();
    await p2.goto(`https://${HOTE}/?demo=gestionnaire`, { waitUntil: 'load' });
    await attendre(p2, () => typeof RESTAURANT !== 'undefined' && RESTAURANT.id, null, 30000);
    await p2.evaluate(() => setView('storefront'));
    let fond = '', petite = true; const t0 = Date.now();
    while (Date.now() - t0 < 15000) { const f = cadreSite(p2); if (f) { try { fond = await fondPhoto(f); petite = await f.evaluate(() => !!document.querySelector('.hero-shade img.trp-logo-img')); if (fond.includes(base(IMG_A))) break; } catch (e) {} } await p2.waitForTimeout(300); }
    await p2.screenshot({ path: path.join(OUT, 'im4_site_public.png') }); await p2.close();
    if (!fond.includes(base(IMG_A)) || petite) throw new Error(JSON.stringify({ fond: fond.slice(0, 160), petite }));
    return 'site public : photo de couverture = image choisie ; aucune petite image';
  });

  await etape(page, "I5 Poids : photos du thème et images externes demandées à la largeur de l'écran (≤ 1600 px), jamais 2200 px", async () => {
    const un = demandes.filter(u => /images\.unsplash\.com/.test(u)), sh = demandes.filter(u => /cdn\.shopify\.com/.test(u));
    const w = u => +((/[?&]w=(\d+)/.exec(u) || [])[1] || 0), ws = u => +((/[?&]width=(\d+)/.exec(u) || [])[1] || 0);
    const trop = un.filter(u => !(w(u) > 0 && w(u) <= 1600)).concat(sh.filter(u => !(ws(u) > 0 && ws(u) <= 1600)));
    if (!un.length || trop.length) throw new Error(JSON.stringify({ un: un.length, sh: sh.length, trop: trop.slice(0, 4) }));
    return `${un.length} demandes Unsplash (largeur ${Math.max(...un.map(w))} px max, au lieu de 2200) ; ${sh.length} demandes Shopify (largeur ${sh.length ? Math.max(...sh.map(ws)) : '—'} px)`;
  });

  await etape(page, "I6 Aperçu qui ne se charge pas : rechargement automatique, puis message clair et bouton « Recharger l'aperçu » qui fonctionne", async () => {
    await page.evaluate(() => { trp.arbre = []; trp.sel = null; trp.apercu = { etat: 'chargement', debut: Date.now() - 41000, essais: 1 }; trpSurveillerApercu(); });
    await attendre(page, () => /n’a pas pu se charger/.test(document.getElementById('trpPanneau').innerText), null, 8000);
    const msg = await page.evaluate(() => document.querySelector('.trp-apercu-ko').innerText.replace(/\s+/g, ' '));
    await page.evaluate(() => document.querySelector('.trp-apercu-ko button').click());
    await attendre(page, () => trp.apercu && trp.apercu.etat === 'pret', null, 40000);
    return `message : « ${msg.slice(0, 150)} » ; après « Recharger l'aperçu » : aperçu prêt`;
  }, 'im6_apercu');

  await etape(page, "I7 Lecture publique coupée une fois (réseau) : nouvelle tentative automatique, aucune erreur affichée ; une vraie erreur du serveur n'est pas retentée", async () => {
    const r = await page.evaluate(async () => {
      let n = 0; const coupe = { abortSignal() { return this; }, then(ok, ko) { n++; return Promise.resolve(n === 1 ? { data: null, error: { message: 'TypeError: Failed to fetch' } } : { data: [{ id: 1 }], error: null }).then(ok, ko); } };
      const a = await awaitPublicStorefrontQuery(coupe, 3000);
      let m = 0; const refus = { abortSignal() { return this; }, then(ok, ko) { m++; return Promise.resolve({ data: null, error: { code: '42501', message: 'permission denied' } }).then(ok, ko); } };
      const b = await awaitPublicStorefrontQuery(refus, 3000);
      return { essaisCoupe: n, donnees: a.data, erreurA: a.error && a.error.message, essaisRefus: m, erreurB: b.error && b.error.code };
    });
    if (r.essaisCoupe !== 2 || !r.donnees || r.erreurA || r.essaisRefus !== 1 || r.erreurB !== '42501') throw new Error(JSON.stringify(r));
    return `coupure : 2 essais, données reçues ; refus du serveur : 1 seul essai, erreur conservée`;
  });

  await browser.close();
  fs.writeFileSync(path.join(OUT, 'journal_images.json'), JSON.stringify(journal, null, 1));
  journal.etapes.forEach(e => console.log((e.ok ? 'OK  ' : 'KO  ') + e.nom + (e.detail ? ' — ' + e.detail : '') + (e.erreurs.length ? ' ⚠ ' + e.erreurs.join(' / ') : '')));
  console.log(`== ${journal.etapes.filter(e => e.ok).length}/${journal.etapes.length}`);
})().catch(e => { console.error(e); process.exit(1); });
