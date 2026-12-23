// Banc LOCAL (base tl_ui) — thèmes « vivants » : les thèmes Teranga (Soleil, Saveurs, Braise, Marché, Patio) reliés aux
// vraies données du restaurant, de bout en bout dans un navigateur (ordinateur et téléphone).
// Pour chaque thème : identité réelle, plats réels, navigation entre pages (aucun retour à l'accueil, cadre jamais
// rechargé sur le site complet), filtres de la carte, ajout au panier TerangaResto, fiche produit, réservation réelle
// (créneaux du restaurant), réservations désactivées (page et boutons masqués), contact par WhatsApp, galerie,
// réglages du restaurateur (plats mis en avant, catégories, pages masquées), affichage mobile.
// Les définitions des thèmes sont lues dans BANC_THEMES (dossier de fichiers JSON exportés : {nom, slug, definition}).
// Usage : BANC_THEMES=/chemin/defs node banc_themes_vivants.js <dossier_sortie>
const { chromium, fs, path, OUT, HOTE, ADMIN, PROPRIO, journal, sql, contexte, etape, attendre, debordement, execFileSync } = require('./banc_commun');
const psql = q => execFileSync('psql', ['-h', '/tmp/pgtl', '-p', '5499', '-U', 'postgres', '-d', 'tl_ui', '-qAt', '-v', 'ON_ERROR_STOP=1', '-c', q], { encoding: 'utf8' }).trim();
const RESTO = '00000000-0000-4000-8000-0000000000a1';
const DEFS = process.env.BANC_THEMES || '/home/claude/vivant/defs';
const NOMS = (process.env.BANC_LISTE || 'soleil,saveurs,braise,marche,patio').split(',').filter(n => fs.existsSync(path.join(DEFS, n + '.json')));
const J3 = new Date(Date.now() + 3 * 864e5).toISOString().slice(0, 10);
const IDS = {};
function publier(id) {
  const p = sql(ADMIN, 'tr_admin_theme_publier', { p_theme: id, p_confirmation: 'je confirme que je publie' });
  if (!p.ok && !/déjà/.test(p.message || '')) for (const a of ['demander_validation', 'valider', 'publier', 'rendre_disponible']) sql(ADMIN, 'tr_admin_theme_action', { p_theme: id, p_action: a });
  const r = sql(ADMIN, 'tr_admin_theme_commerce', { p_theme: id, p_reglages: { type_acces: 'gratuit', visible_boutique: true, utilisation_autorisee: true } }); if (!r.ok) throw new Error(r.message);
}
function preparer() {
  psql(`update public.tr_theme_reglages set laboratoire_actif=true, exposition_restaurants=true, module_actif=true, boutique_active=true, utilisation_active=true, personnalisation_active=true, previsualisations_autorisees=true, consultations_autorisees=true where id=1`);
  psql(`set session_replication_role = replica; delete from public.tr_reservations; delete from public.tr_reservation_reglages; delete from public.tr_theme_perso_versions; delete from public.tr_theme_perso_sites; delete from public.tr_theme_affectations where restaurant_id='${RESTO}'; delete from public.tr_themes where slug like 'vivant-%'`);
  for (const n of NOMS) {
    const d = JSON.parse(fs.readFileSync(path.join(DEFS, n + '.json'), 'utf8'));
    const c = sql(ADMIN, 'tr_admin_theme_creer', { p_meta: { nom: d.nom.split(/ [—|]/)[0], slug: 'vivant-' + n }, p_definition: d.definition });
    if (!c.ok) throw new Error('création ' + n + ' : ' + c.message);
    IDS[n] = psql(`select id from public.tr_themes where slug='vivant-${n}'`); publier(IDS[n]);
  }
  reglagesResa({ actif: true, creneaux: ['12:30', '13:00', '19:30', '20:00', '20:30'], personnes_max: 10, capacite_creneau: 40, delai_minutes: 60, jours_max: 60 });
}
function reglagesResa(r) { const x = sql(PROPRIO, 'tr_reservation_reglages_maj', { p_restaurant_id: RESTO, p_reglages: r }); if (!x.ok) throw new Error('réglages : ' + x.message); }
function appliquer(n, vivant) {
  const u = sql(PROPRIO, 'tr_theme_utiliser', { p_restaurant: RESTO, p_theme: IDS[n] }); if (!u.ok && !/déjà/.test(u.message || '')) throw new Error('application : ' + u.message);
  psql(`set session_replication_role = replica; delete from public.tr_theme_perso_versions; delete from public.tr_theme_perso_sites`);
  if (vivant) {
    const e = sql(PROPRIO, 'tr_theme_perso_enregistrer', { p_restaurant: RESTO, p_theme: IDS[n], p_contenu: { v: 1, vivant } }); if (!e.ok) throw new Error('perso : ' + e.message);
    const p = sql(PROPRIO, 'tr_theme_perso_publier', { p_restaurant: RESTO, p_theme: IDS[n] }); if (!p.ok) throw new Error('publication perso : ' + p.message);
  }
}
const lignes = () => JSON.parse(psql(`select coalesce(json_agg(r order by created_at),'[]') from public.tr_reservations r`));

(async () => {
  preparer();
  const browser = await chromium.launch();
  const resume = {};
  for (const mobile of [false, true]) for (const n of NOMS) {
    const suf = (mobile ? 'mobile_' : '') + n, T = `[${n}${mobile ? ' · mobile' : ''}]`;
    appliquer(n, null); reglagesResa({ actif: true });
    let { ctx, page } = await contexte(browser, 'vitrine', mobile);
    await ctx.addInitScript(() => { window.__ouverts = []; window.open = u => { window.__ouverts.push(String(u)); return {}; }; });
    const cadre = () => page.frames().find(f => f.url() === 'about:srcdoc' && f.parentFrame() === page.mainFrame());
    const pret = async () => {
      const t0 = Date.now(); while (Date.now() - t0 < 15000) { const f = cadre(); if (f) { try { if (await f.evaluate(() => !!document.querySelector('main') && document.readyState === 'complete')) return f; } catch (e) {} } await page.waitForTimeout(150); }
      throw new Error('cadre du thème absent');
    };
    const site = async h => {
      await page.goto(`https://${HOTE}/?demo=gestionnaire${h || ''}`, { waitUntil: 'load' });
      await attendre(page, () => typeof RESTAURANT !== 'undefined' && RESTAURANT && RESTAURANT.id && typeof trThemeCharger === 'function' && PRODUCTS.length, null, 30000);
      await page.evaluate(() => { if (typeof setView === 'function') setView('storefront'); }); await page.waitForTimeout(400);
      await page.evaluate(async id => { trThemeEtat.restaurantId = id; trThemeEtat.promesse = null; const t = await trThemeCharger(id); trThemeEtat.theme = t; trThemeEtat.pret = true; trThemeAppliquerDom(t); }, RESTO);
      await page.waitForTimeout(500); return pret();
    };
    const cliquer = async (sel, txt) => { const f = cadre(); const l = f.locator(sel); const el = txt ? l.filter({ hasText: txt }).first() : l.first(); await el.scrollIntoViewIfNeeded(); await el.click(); };
    const changerPage = async (avant) => { const t0 = Date.now(); while (Date.now() - t0 < 8000) { const h = await page.evaluate(() => location.hash); if (h !== avant) break; await page.waitForTimeout(100); } await page.waitForTimeout(500); return pret(); };
    const reels = await page.evaluate ? null : null;

    await etape(page, `${T} V1 Accueil : nom réel du restaurant, plats réels, aucune mention de démonstration, couverture prioritaire`, async () => {
      const f = await site();
      const r = await f.evaluate(() => ({ marque: (document.querySelector('.site-header .brand') || {}).innerText, pied: (document.querySelector('.footer-bottom') || {}).innerText,
        plats: [...document.querySelectorAll('[data-tr-produit] h3')].map(x => x.textContent), demo: /Thiof grillé|Plateau du large|Modèle de démonstration|Prix d.exemple|à personnaliser/i.test([...document.querySelectorAll('body *:not(script):not(style)')].filter(e => !e.children.length && e.offsetParent !== null).map(e => e.textContent).join(' ')),
        prio: !!document.querySelector('img[fetchpriority=high]') }));
      const nom = await page.evaluate(() => RESTAURANT.name), prods = await page.evaluate(() => PRODUCTS.filter(p => p.active).map(p => p.name));
      if (!r.marque || !r.marque.toLowerCase().includes(nom.toLowerCase().slice(0, 6)) || !r.plats.length || !r.plats.every(p => prods.includes(p)) || r.demo || !r.prio) throw new Error(JSON.stringify({ r, nom }));
      return `« ${nom} » ; ${r.plats.length} plats réels : ${r.plats.join(', ')}`;
    }, `vv_${suf}_01_accueil`);

    await etape(page, `${T} V1b Réglages des réservations lus APRÈS le premier affichage : bouton « Réserver » rétabli (jamais bloqué sur « Commander »)`, async () => {
      await page.route(/banc-themes\.invalid\/rpc\/tr_reservation_config/, async r => { await new Promise(x => setTimeout(x, 1500)); return r.fallback(); });
      const f = await site('#/'); await page.waitForTimeout(3500);
      const r = await cadre().evaluate(() => ({ cta: (document.querySelector('.header-cta') || {}).textContent, href: (document.querySelector('.header-cta') || {}).getAttribute('href'), resa: [...document.querySelectorAll('.site-nav a[href="#/reservation"]')].filter(a => !a.classList.contains('tr-masque')).length }));
      await page.unroute(/banc-themes\.invalid\/rpc\/tr_reservation_config/);
      if (r.href !== '#/reservation' || /Commander/.test(r.cta) || r.resa !== 1) throw new Error(JSON.stringify(r)); return `en-tête « ${r.cta.trim()} » → ${r.href}`;
    });
    await etape(page, `${T} V2 Bouton « La carte » / « Découvrir la carte » : page Carte (adresse #/menu), jamais l'accueil ni un cadre blanc`, async () => {
      if (mobile) { await cliquer('.nav-toggle'); await page.waitForTimeout(300); }
      const avant = await page.evaluate(() => location.hash);
      await cliquer('.site-nav a[href="#/menu"]'); const f = await changerPage(avant);
      const r = await f.evaluate(() => ({ cartes: document.querySelectorAll('.menu-grid [data-tr-produit]').length, h1: (document.querySelector('main h1') || {}).textContent, url: location.href }));
      const h = await page.evaluate(() => ({ hash: location.hash, page: document.getElementById('trbPage').dataset.trbPageCourante }));
      if (h.hash !== '#/menu' || h.page !== 'menu' || !r.cartes || r.url !== 'about:srcdoc') throw new Error(JSON.stringify({ r, h })); return `#/menu, ${r.cartes} plats sur la carte`;
    }, `vv_${suf}_02_carte`);

    await etape(page, `${T} V3 Carte : tous les plats actifs, filtres = catégories réelles, filtrage fonctionnel`, async () => {
      const f = cadre();
      const att = await page.evaluate(() => PRODUCTS.filter(p => p.active).length);
      const r = await f.evaluate(() => ({ n: document.querySelectorAll('.menu-grid [data-tr-produit]').length, filtres: [...document.querySelectorAll('[data-filter]')].map(b => b.dataset.filter) }));
      const cible = r.filtres[1];
      await cliquer(`[data-filter="${cible}"]`); await page.waitForTimeout(200);
      const v = await f.evaluate(c => { const l = [...document.querySelectorAll('.menu-grid [data-tr-produit]')].filter(x => !x.hidden); return { n: l.length, ok: l.every(x => x.dataset.category === c) }; }, cible);
      await cliquer('[data-filter="Tous"]');
      if (r.n !== att || r.filtres[0] !== 'Tous' || r.filtres.length < 2 || !v.n || !v.ok) throw new Error(JSON.stringify({ att, r, v })); return `${r.n}/${att} plats ; filtre « ${cible} » : ${v.n} plats`;
    });

    await etape(page, `${T} V4 « Ajouter + » : article dans le VRAI panier TerangaResto, bouton Panier du thème mis à jour`, async () => {
      const f = cadre();
      const id = await f.evaluate(() => { const b = [...document.querySelectorAll('.menu-grid [data-tr-ajouter]')].find(x => x.getAttribute('aria-disabled') !== 'true' && /Ajouter/.test(x.textContent)); return b && b.dataset.trAjouter; });
      await cliquer(`[data-tr-ajouter="${id}"]`); await page.waitForTimeout(1900);
      const r = await page.evaluate(i => ({ n: cartCount(), ligne: state.cart.some(l => String(l.id || l.productId || l.key).startsWith(i)) }), id);
      const b = await cadre().evaluate(() => { const x = document.querySelector('.tr-panier-btn'); return x && !x.classList.contains('tr-masque') && x.textContent; });
      if (r.n !== 1 || !r.ligne || !/1/.test(b || '')) throw new Error(JSON.stringify({ id, r, b })); return `panier : ${r.n} article ; bouton du thème « ${String(b).trim()} »`;
    }, `vv_${suf}_04_panier`);

    await etape(page, `${T} V5 Panier du thème → tiroir du panier → « Commander » ouvre la validation de commande`, async () => {
      await cliquer('.tr-panier-btn'); await page.waitForTimeout(400);
      const ouvert = await page.evaluate(() => !document.getElementById('cartDrawerOverlay').classList.contains('hidden'));
      await page.evaluate(() => openCheckout()); await page.waitForTimeout(400);
      const co = await page.evaluate(() => { const x = [...document.querySelectorAll('[id*=heckout]')].find(e => e.offsetParent !== null); return x ? x.id : null; });
      await page.evaluate(() => { document.querySelectorAll('[id*=heckout],#cartDrawerOverlay').forEach(x => { if (x.id && /Overlay$/.test(x.id)) x.classList.add('hidden'); }); state.cart.length = 0; if (typeof renderCart === 'function') renderCart(); });
      if (!ouvert || !co) throw new Error(JSON.stringify({ ouvert, co })); return `tiroir ouvert ; validation « ${co} »`;
    });

    await etape(page, `${T} V6 Clic sur un plat : fiche produit TerangaResto (variantes, quantité)`, async () => {
      const f = cadre();
      const id = await f.evaluate(() => { const c = [...document.querySelectorAll('.menu-grid [data-tr-produit]')].find(x => !x.classList.contains('tr-indispo')); return c.dataset.trProduit; });
      await f.locator(`[data-tr-produit="${id}"] h3`).click(); await page.waitForTimeout(400);
      const r = await page.evaluate(() => ({ ouvert: !document.getElementById('productModalOverlay').classList.contains('hidden'), nom: modalProduct && modalProduct.name }));
      await page.evaluate(() => closeProductModal());
      if (!r.ouvert) throw new Error(JSON.stringify(r)); return `fiche « ${r.nom} »`;
    }, `vv_${suf}_06_fiche`);

    await etape(page, `${T} V7 Réservation : page atteinte depuis le bouton du site, créneaux du restaurant, demande enregistrée`, async () => {
      if (mobile) { await cliquer('.nav-toggle'); await page.waitForTimeout(300); }
      const avant = await page.evaluate(() => location.hash);
      await cliquer('.site-nav a[href="#/reservation"]'); const f = await changerPage(avant);
      const opts = await f.evaluate(() => [...document.querySelectorAll('select[name=time] option')].map(o => o.value).filter(Boolean));
      const nb = lignes().length;
      await f.fill('input[name=name]', 'Awa Ndiaye ' + n); await f.fill('input[name=phone]', '+221 77 123 45 6' + NOMS.indexOf(n) + (mobile ? 5 : 0)); await f.fill('input[name=date]', J3);
      await f.selectOption('select[name=time]', '20:00'); await f.selectOption('select[name=guests]', '4');
      await f.locator('form button[type=submit]').click();
      await f.waitForFunction(() => /référence R-/.test((document.querySelector('.tr-resa-etat') || {}).textContent || ''), null, { timeout: 10000 });
      const l = lignes(), r = l[l.length - 1];
      if (opts.join() !== '12:30,13:00,19:30,20:00,20:30' || l.length !== nb + 1 || r.personnes !== 4 || r.heure !== '20:00' || r.source !== 'theme') throw new Error(JSON.stringify({ opts, r }));
      return `${r.numero} enregistrée (créneaux proposés : ${opts.join(' ')})`;
    }, `vv_${suf}_07_resa`);

    await etape(page, `${T} V8 Contact : coordonnées réelles, message envoyé au restaurant par WhatsApp (aucun faux envoi)`, async () => {
      const avant = await page.evaluate(() => location.hash);
      await page.evaluate(() => { location.hash = '#/contact'; }); const f = await changerPage(avant);
      const info = await f.evaluate(() => [...document.querySelectorAll('.contact-detail')].filter(x => !x.classList.contains('tr-masque')).map(x => x.innerText.replace(/\s+/g, ' ')));
      await f.fill('input[name=name]', 'Client test'); await f.fill('input[name=email]', 'client@exemple.sn'); await f.fill('textarea[name=message]', 'Avez-vous une terrasse ?');
      await f.locator('form button[type=submit]').click(); await page.waitForTimeout(400);
      const o = await page.evaluate(() => window.__ouverts.slice());
      const fb = await f.evaluate(() => (document.querySelector('.form-feedback') || {}).textContent);
      const tel = await page.evaluate(() => RESTAURANT.phone);
      if (!o.some(u => /^https:\/\/wa\.me\/\d+\?text=.*terrasse/.test(u)) || /Démo/.test(fb) || !info.some(x => x.includes(tel))) throw new Error(JSON.stringify({ o, fb, info, tel }));
      return `coordonnées : ${info.join(' | ')} ; WhatsApp ouvert`;
    }, `vv_${suf}_08_contact`);

    await etape(page, `${T} V9 Galerie : la photo agrandie s'affiche dans la partie visible de l'écran`, async () => {
      const avant = await page.evaluate(() => location.hash);
      await page.evaluate(() => { location.hash = '#/galerie'; }); const f = await changerPage(avant);
      const b = f.locator('[data-gallery]').nth(2); if (!(await b.count())) return 'pas de galerie agrandissable dans ce thème';
      await b.scrollIntoViewIfNeeded(); await b.click(); await page.waitForTimeout(700);
      const r = await page.evaluate(() => { const fr = document.querySelector('iframe.trb-code-cadre').getBoundingClientRect(); return { top: fr.top, h: innerHeight }; });
      const lb = await f.evaluate(() => { const x = document.querySelector('.lightbox'); const r = x.getBoundingClientRect(); return { hidden: x.hidden, top: r.top, h: r.height }; });
      const haut = r.top + lb.top;
      await f.evaluate(() => { const c = document.querySelector('.lightbox-close'); if (c) c.click(); });
      if (lb.hidden || haut < -5 || haut > 40 || Math.abs(lb.h - r.h) > 40) throw new Error(JSON.stringify({ r, lb })); return `visionneuse à ${Math.round(haut)} px du haut de l'écran`;
    }, `vv_${suf}_09_galerie`);

    if (!mobile) {
      await etape(page, `${T} V10 Réservations désactivées : lien et page masqués, bouton d'en-tête « Commander », adresse directe redirigée vers la carte`, async () => {
        reglagesResa({ actif: false });
        let f = await site('#/reservation');
        await page.waitForTimeout(2500); f = await pret();
        const r = await f.evaluate(() => ({ lien: [...document.querySelectorAll('a[href="#/reservation"]')].filter(a => !a.classList.contains('tr-masque') && a.offsetParent !== null).length, cta: (document.querySelector('.header-cta') || {}).textContent }));
        const h = await page.evaluate(() => location.hash);
        reglagesResa({ actif: true });
        if (r.lien || !/Commander/.test(r.cta || '') || h !== '#/menu') throw new Error(JSON.stringify({ r, h })); return `liens visibles : ${r.lien} ; en-tête « ${r.cta.trim()} » ; adresse → ${h}`;
      }, `vv_${suf}_10_sans_resa`);

      await etape(page, `${T} V11 Choix du restaurateur : plats mis en avant (ordre), catégorie masquée, page masquée`, async () => {
        const p = await page.evaluate(() => { const l = PRODUCTS.filter(x => x.active && x.available); return { ids: [l[3].id, l[0].id], noms: [l[3].name, l[0].name], cat: l[5].cat }; });
        appliquer(n, { vedettes: p.ids, nbAccueil: 2, categoriesMasquees: [p.cat], pagesMasquees: ['histoire'] });
        let f = await site('#/');
        const r = await f.evaluate(() => ({ plats: [...document.querySelectorAll('[data-tr-produit] h3')].map(x => x.textContent), hist: [...document.querySelectorAll('a[href="#/histoire"]')].filter(a => !a.classList.contains('tr-masque')).length }));
        const avant = await page.evaluate(() => location.hash);
        await page.evaluate(() => { location.hash = '#/menu'; }); f = await changerPage(avant);
        const m = await f.evaluate(c => ({ filtres: [...document.querySelectorAll('[data-filter]')].map(b => b.dataset.filter) }), p.cat);
        const lib = await page.evaluate(c => catsState[c], p.cat);
        appliquer(n, null);
        if (r.plats.join('|') !== p.noms.join('|') || r.hist || m.filtres.includes(lib)) throw new Error(JSON.stringify({ r, m, p, lib })); return `accueil : ${r.plats.join(', ')} ; « ${lib} » masquée ; page Histoire masquée`;
      }, `vv_${suf}_11_choix`);
    }
    if (!mobile && n === NOMS[0]) {
      // ---------- Éditeur « Mon thème » : contenu dynamique, couverture, publication, site public ----------
      appliquer(n, null); await ctx.close();
      ({ ctx, page } = await contexte(browser, 'gestionnaire', false)); page.on('dialog', d => d.accept());
      await page.goto(`https://${HOTE}/?demo=gestionnaire`, { waitUntil: 'load' });
      await attendre(page, () => typeof trpOuvrir === 'function' && typeof RESTAURANT !== 'undefined' && RESTAURANT.id && PRODUCTS.length, null, 30000);
      const cadreEd = () => page.frames().find(f => f.url() === 'about:srcdoc' && f.parentFrame() && /tr_editeur=perso/.test(f.parentFrame().url()));
      const platsEd = async () => { const f = cadreEd(); return f ? f.evaluate(() => [...document.querySelectorAll('.dish-grid [data-tr-produit] h3')].map(x => x.textContent)) : null; };
      const cible = await page.evaluate(() => { const l = PRODUCTS.filter(x => x.active && x.available); return { id: String(l[4].id), nom: l[4].name }; });
      await etape(page, `${T} V13 Éditeur : l'aperçu montre les vrais plats ; onglet « Contenu » : choix d'un plat mis en avant, aperçu mis à jour`, async () => {
        await page.evaluate(() => trpOuvrir()); await attendre(page, () => trp.arbre && trp.arbre.length > 0, null, 30000);
        const t0 = Date.now(); let av; while (Date.now() - t0 < 20000) { try { av = await platsEd(); if (av && av.length) break; } catch (e) {} await page.waitForTimeout(300); }
        await page.click('.trp-onglets button:nth-child(2)'); await page.waitForTimeout(200);
        const sections = await page.evaluate(() => [...document.querySelectorAll('#trpPanneau .trp-acc summary')].map(x => x.textContent));
        await page.click('#trpPanneau details[data-viv-ajout] > summary'); await page.waitForTimeout(150);
        await page.locator('#trpPanneau .trp-viv-l', { hasText: cible.nom }).locator('button', { hasText: 'Ajouter' }).click();
        // Mode démonstration : l'aperçu de l'éditeur utilise un jeu de données de démonstration distinct (« apercu-demo ») ;
        // le plat choisi n'y existe pas, l'aperçu doit alors revenir à la sélection automatique (jamais une section vide).
        // L'effet du choix sur les vrais plats est vérifié sur le site public (V16).
        await page.waitForTimeout(2500); let ap; const t1 = Date.now(); while (Date.now() - t1 < 15000) { try { ap = await platsEd(); if (ap && ap.length) break; } catch (e) {} await page.waitForTimeout(300); }
        const s = await page.evaluate(() => trp.S.vivant);
        if (!av || !av.length || !ap || !ap.length || !(s.vedettes || []).includes(cible.id) || !sections.some(x => /Plats mis en avant/.test(x))) throw new Error(JSON.stringify({ av, ap, s, sections }));
        return `aperçu avant : ${av.join(', ')} ; après : ${ap.join(', ')}`;
      }, `vv_${suf}_13_editeur_contenu`);
      await etape(page, `${T} V14 Éditeur : navigation entre pages depuis l'aperçu (lien « La carte ») synchronisée avec la liste des pages`, async () => {
        await page.evaluate(() => trpInspecteur(false));
        await cadreEd().locator('.site-nav a[href="#/menu"]').click();
        await attendre(page, () => trp.page === 'menu', null, 8000);
        const t0 = Date.now(); let m = 0; while (Date.now() - t0 < 10000) { try { m = await cadreEd().evaluate(() => document.querySelectorAll('.menu-grid [data-tr-produit]').length); if (m) break; } catch (e) {} await page.waitForTimeout(300); }
        await page.evaluate(() => { trpInspecteur(true); trpAllerPage(''); });
        if (!m) throw new Error('carte vide dans l’aperçu'); return `page « menu » affichée dans l'éditeur (${m} plats)`;
      });
      await etape(page, `${T} V15 Éditeur : couverture remplacée (photo 1) puis publication`, async () => {
        const t0 = Date.now(); for (;;) { try { await page.waitForTimeout(600); await cadreEd().evaluate(() => document.querySelector('.hero-slide.is-active h1').click()); await attendre(page, () => trp.sel && trp.sel.info && trp.sel.info.diaporama, null, 3000); break; } catch (e) { if (Date.now() - t0 > 20000) throw e; } }
        await page.evaluate(() => trpDiapo('remplacer', 0, 'https://images.exemple.sn/couverture-perso.jpg'));
        await page.waitForTimeout(1500);
        await page.evaluate(() => trpPublier()); await attendre(page, () => document.getElementById('trpPublierOk'), null, 8000); await page.click('#trpPublierOk');
        await attendre(page, () => !trp.modifie && trp.publieLe, null, 10000);
        const pub = sql(null, 'tr_theme_perso_public', { p_restaurant: RESTO }).data;
        if (!JSON.stringify(pub.surcharges.code || {}).includes('couverture-perso') || !(pub.surcharges.vivant.vedettes || []).includes(cible.id)) throw new Error(JSON.stringify(pub.surcharges).slice(0, 400));
        return 'publié : couverture + plat mis en avant';
      }, `vv_${suf}_15_editeur_publie`);
      await ctx.close(); ({ ctx, page } = await contexte(browser, 'vitrine', false));
      await etape(page, `${T} V16 Site public rechargé : nouvelle couverture et plat choisi affichés`, async () => {
        const f = await site('#/');
        const r = await f.evaluate(() => ({ couv: document.querySelector('.hero-slide img').getAttribute('src'), plats: [...document.querySelectorAll('.dish-grid [data-tr-produit] h3')].map(x => x.textContent) }));
        if (r.couv !== 'https://images.exemple.sn/couverture-perso.jpg' || r.plats[0] !== cible.nom) throw new Error(JSON.stringify(r)); return `couverture ${r.couv} ; accueil : ${r.plats.join(', ')}`;
      }, `vv_${suf}_16_public`);
      await etape(page, `${T} V17 Envoi de photo (stockage simulé) : photo déjà légère envoyée telle quelle, format illisible signalé clairement`, async () => {
        const r = await page.evaluate(async () => {
          if (typeof trStoreUploadedImage !== 'function') { await new Promise(res => { const s = document.createElement('script'); s.src = '/assets/js/gestionnaire/05-icones-logos.js'; s.onload = res; document.head.appendChild(s); }); }
          const envois = []; const demo = window.__TR_DEMO; window.__TR_DEMO = false;
          const st = supabaseClient.storage, ancien = st.from, id = RESTAURANT.id;
          st.from = () => ({ upload: async (k, b, o) => { envois.push({ k, type: b.type, taille: b.size, ct: o.contentType }); return { error: null }; }, getPublicUrl: k => ({ data: { publicUrl: 'https://stockage.exemple/' + k } }) });
          // JPEG 1×1 (déjà minuscule : la recompression WebP ne l'allège pas).
          const jpeg = 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wgALCAABAAEBAREA/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPxA=';
          const u1 = await trStoreUploadedImage(jpeg, 1920);
          const u2 = await trStoreUploadedImage('data:image/heic;base64,AAAAGGZ0eXBoZWlj', 1920); const m2 = trMessageEchecImage();
          st.from = ancien; window.__TR_DEMO = demo;
          return { u1, envois, u2: String(u2).slice(0, 30), m2, id };
        });
        if (!/^https:\/\/stockage\.exemple\/.+\.(jpg|webp)$/.test(r.u1) || r.envois.length !== 1 || !/HEIC/.test(r.m2) || /^https/.test(r.u2)) throw new Error(JSON.stringify(r));
        return `envoyée : ${r.u1.split('/').pop()} (${r.envois[0].ct}) ; HEIC : « ${r.m2} »`;
      });
    }
    if (mobile) await etape(page, `${T} V12 Téléphone : aucun débordement horizontal, menu mobile fonctionnel`, async () => {
      await site('#/');
      const d = await debordement(page); if (d > 2) throw new Error('débordement ' + d + ' px'); return 'aucun débordement';
    }, `vv_${suf}_12_mobile`);
    resume[suf] = journal.etapes.filter(e => e.nom.startsWith(T)).map(e => e.ok);
    await ctx.close();
  }
  await browser.close();
  fs.writeFileSync(path.join(OUT, 'journal_vivants.json'), JSON.stringify(journal, null, 1));
  const ok = journal.etapes.filter(e => e.ok).length;
  journal.etapes.forEach(e => console.log((e.ok ? 'OK  ' : 'KO  ') + e.nom + (e.detail ? ' — ' + e.detail : '') + (e.erreurs.length ? ' ⚠ ' + e.erreurs.join(' / ') : '')));
  console.log(`== ${ok}/${journal.etapes.length} étapes réussies`);
})().catch(e => { console.error(e); process.exit(1); });
