// Banc d'interface LOCAL du Laboratoire de thèmes (Playwright).
// - Sert le dépôt sous un nom d'hôte de prévisualisation Vercel FICTIF (jamais contacté) ;
// - le mode démonstration existant (assets/js/demo/simulation.js) fournit session et données fictives ;
// - les appels aux fonctions du Laboratoire (tr_theme_*, tr_admin_theme_*) sont exécutés sur une base
//   PostgreSQL LOCALE où la migration préparée est appliquée (aucune requête vers Supabase ni Vercel).
// Usage : node banc_ui.js <dossier_sortie>
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path'), { execFileSync } = require('child_process');
const ROOT = path.resolve(__dirname, '../..'), OUT = process.argv[2] || '/tmp/banc_ui';
const NM = process.env.BANC_NM || '/home/claude/banc_nm/node_modules/';
const HOTE = 'treganga-restoo-banc1-jawliner-senegal.vercel.app';
const ADMIN = '00000000-0000-0000-0000-00000000a001', PROPRIO = '00000000-0000-0000-0000-00000000b0b0';
fs.mkdirSync(OUT, { recursive: true });
const journal = { appels: [], erreurs: [], etapes: [] };
function sql(user, fn, args) {
  const q = `select banc.appel(${user ? `'${user}'` : 'null'}, '${fn.replace(/'/g, '')}', $j$${JSON.stringify(args || {})}$j$::jsonb)`;
  const out = execFileSync('psql', ['-h', '/tmp/pgtl', '-p', '5499', '-U', 'postgres', '-d', 'tl_ui', '-At', '-c', q], { encoding: 'utf8' });
  return JSON.parse(out.trim());
}
async function contexte(browser, mode, mobile) {
  const ctx = await browser.newContext({ viewport: mobile ? { width: 390, height: 844 } : { width: 1440, height: 950 }, deviceScaleFactor: 1 });
  // Le mode démonstration est chargé par chargeur.js (?demo=...). On intercale ici, AVANT et APRÈS lui,
  // un relais qui envoie UNIQUEMENT les fonctions du Laboratoire vers le pont local (le reste reste simulé).
  await ctx.addInitScript(() => {
    const natif = window.fetch.bind(window); let courant = natif;
    const relais = function (input, init) {
      const url = typeof input === 'string' ? input : (input && input.url) || '';
      const m = /\/rest\/v1\/rpc\/(tr_theme_[a-z_]+|tr_admin_theme_[a-z_]+)/.exec(url);
      if (m) {
        const h = init && init.headers; let auth = '';
        try { auth = h ? (typeof h.get === 'function' ? h.get('authorization') : (h.Authorization || h.authorization)) || '' : ''; } catch (e) {}
        return natif('https://banc-themes.invalid/rpc/' + m[1], { method: 'POST', body: init && init.body, headers: { 'content-type': 'application/json', 'x-banc-auth': auth } });
      }
      return courant.apply(this, arguments);
    };
    Object.defineProperty(window, 'fetch', { configurable: true, get() { return relais; }, set(v) { courant = v; } });
  });
  await ctx.route('**/*', async route => {
    const req = route.request(), u = new URL(req.url());
    if (u.hostname === 'banc-themes.invalid') {
      const fn = u.pathname.split('/').pop(); let args = {}; try { args = JSON.parse(req.postData() || '{}'); } catch (e) {}
      const auth = req.headers()['x-banc-auth'] || '';
      const user = mode !== 'vitrine' && /\.demo$/.test(auth) ? (mode === 'admin' ? ADMIN : PROPRIO) : null;
      const r = sql(user, fn, args); journal.appels.push({ fn, user: user ? (user === ADMIN ? 'admin' : 'proprietaire') : 'anon', ok: r.ok, msg: r.ok ? '' : r.message });
      const h = { 'access-control-allow-origin': '*', 'content-type': 'application/json' };
      if (!r.ok) return route.fulfill({ status: r.code === '42501' ? 403 : 400, headers: h, body: JSON.stringify({ code: r.code, message: r.message }) });
      return route.fulfill({ status: 200, headers: h, body: JSON.stringify(r.data) });
    }
    if (u.hostname === HOTE) {
      let p = decodeURIComponent(u.pathname); if (p === '/') p = '/index.html';
      const f = path.join(ROOT, p);
      if (fs.existsSync(f) && fs.statSync(f).isFile()) {
        const ct = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.json': 'application/json' }[path.extname(f)] || 'application/octet-stream';
        return route.fulfill({ status: 200, contentType: ct, body: fs.readFileSync(f) });
      }
      return route.fulfill({ status: 404, body: '' });
    }
    if (u.hostname === 'cdn.jsdelivr.net' && req.url().includes('supabase-js')) return route.fulfill({ status: 200, contentType: 'text/javascript', headers: { 'access-control-allow-origin': '*' }, body: fs.readFileSync(NM + '@supabase/supabase-js/dist/umd/supabase.js') });
    if (u.hostname === 'cdn.jsdelivr.net') return route.fulfill({ status: 200, contentType: 'text/javascript', body: '' });
    if (req.resourceType() === 'stylesheet' || req.resourceType() === 'font') return route.fulfill({ status: 200, contentType: 'text/css', body: '' });
    if (req.resourceType() === 'image') return route.fulfill({ status: 200, contentType: 'image/png', body: fs.readFileSync(path.join(ROOT, 'assets/images/logo-admin.png')) });
    return route.abort();
  });
  const page = await ctx.newPage();
  page.on('pageerror', e => journal.erreurs.push(`[${mode}] ${String(e.message || e).slice(0, 300)}`));
  page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|ERR_FAILED|net::/.test(m.text())) journal.erreurs.push(`[${mode} console] ${m.text().slice(0, 200)}`); });
  return { ctx, page };
}
async function etape(page, nom, fn, capture) {
  const avant = journal.erreurs.length; let ok = true, detail = '';
  try { const r = await fn(); if (r !== undefined) detail = typeof r === 'string' ? r : JSON.stringify(r); } catch (e) { ok = false; detail = String(e.message || e).slice(0, 300); }
  await page.waitForTimeout(400);
  if (capture) await page.screenshot({ path: path.join(OUT, capture + '.png'), fullPage: false });
  journal.etapes.push({ nom, ok: ok && journal.erreurs.length === avant, detail, erreurs: journal.erreurs.slice(avant) });
}
const attendre = (page, fn, arg, ms = 15000) => page.waitForFunction(fn, arg, { timeout: ms });
const debordement = page => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);

(async () => {
  const browser = await chromium.launch();
  /* ---------------- ADMINISTRATION ---------------- */
  {
    const { ctx, page } = await contexte(browser, 'admin');
    await page.goto(`https://${HOTE}/?admin=1&demo=admin`, { waitUntil: 'load' });
    await page.waitForTimeout(2500);
    await etape(page, 'A01 menu admin : entrée « Laboratoire de thèmes » présente', async () => {
      await attendre(page, () => typeof TR_ADMIN_SECTIONS !== 'undefined' && document.querySelector('#trAdminNav'));
      const ok = await page.evaluate(() => TR_ADMIN_SECTIONS.some(s => s.id === 'theme-lab') && [...document.querySelectorAll('#trAdminNav button')].some(b => /Laboratoire de thèmes/.test(b.textContent)));
      if (!ok) throw new Error('entrée absente'); return 'présente';
    });
    await etape(page, 'A02 vue d’ensemble : compteurs réels (7 thèmes initiaux en test)', async () => {
      await page.evaluate(() => trAdminOpenSection('theme-lab'));
      await attendre(page, () => document.querySelector('.trlab-cartes'));
      const v = await page.evaluate(() => [...document.querySelectorAll('.trlab-carte')].slice(0, 3).map(c => c.innerText.replace(/\s+/g, ' ')));
      if (!/^7 /.test(v[0])) throw new Error('compteur tous = ' + v[0]); return v;
    }, 'admin-01-vue-ensemble');
    await etape(page, 'A03 carte cliquable → bibliothèque filtrée « En test »', async () => {
      await page.evaluate(() => trLabOuvrirBiblio('test'));
      await attendre(page, () => document.querySelectorAll('.trlab-table tbody tr').length > 0);
      return await page.evaluate(() => document.querySelectorAll('.trlab-table tbody tr').length + ' ligne(s)');
    }, 'admin-02-bibliotheque-test');
    await etape(page, 'A04 bibliothèque vide : état explicatif', async () => {
      await page.evaluate(() => trLabOuvrirBiblio('vente'));
      await attendre(page, () => document.querySelector('.tr-admin-empty'));
      return await page.evaluate(() => document.querySelector('.tr-admin-empty').innerText);
    });
    await etape(page, 'A05 studio : ouverture d’un thème initial', async () => {
      const id = sql(ADMIN, 'tr_admin_theme_liste', { p_filtre: 'test', p_recherche: 'teranga-soleil' }).data.lignes[0].id;
      await page.evaluate(id => trLabOuvrirStudio(id), id);
      await attendre(page, () => document.getElementById('trLabSections') && document.getElementById('trLabIframe'));
      await page.waitForTimeout(3500);
      return id;
    }, 'admin-03-studio-visuel');
    await etape(page, 'A06 studio : l’aperçu applique le thème dans la vraie vitrine', async () => {
      const fr = page.frame({ url: /tr_apercu_theme=/ });
      await fr.waitForFunction(() => document.getElementById('view-storefront')?.classList.contains('tr-theme-actif'), null, { timeout: 15000 });
      return await fr.evaluate(() => ({ primary: getComputedStyle(document.getElementById('view-storefront')).getPropertyValue('--primary').trim(), bandeau: document.getElementById('trThemeBandeauApercu')?.textContent }));
    });
    await etape(page, 'A07 studio : modification visuelle (couleur + ordre) et aperçu instantané', async () => {
      await page.evaluate(() => { trLabJeton('primary', '#0a7d5a'); trLabDeplacer(2, -1); });
      await page.waitForTimeout(1200);
      const fr = page.frame({ url: /tr_apercu_theme=/ });
      return await fr.evaluate(() => ({ primary: getComputedStyle(document.getElementById('view-storefront')).getPropertyValue('--primary').trim(), ordre: [...document.querySelectorAll('#view-storefront > section')].map(s => s.id).filter(Boolean).slice(0, 4) }));
    }, 'admin-04-studio-modifie');
    await etape(page, 'A08 studio : enregistrement du brouillon (serveur)', async () => {
      await page.evaluate(() => trLabEnregistrer()); await page.waitForTimeout(1500);
      const id = await page.evaluate(() => trLab.studio.themeId);
      const f = sql(ADMIN, 'tr_admin_theme_lire', { p_theme: id }).data;
      if (!f.brouillon || f.brouillon.definition.tokens.primary !== '#0a7d5a') throw new Error('brouillon non enregistré');
      return `brouillon v${f.brouillon.numero}, ${f.revisions.length} révisions`;
    });
    await etape(page, 'A09 studio : code avancé, CSS dangereuse refusée localement', async () => {
      await page.evaluate(() => trLabMode('code')); await attendre(page, () => document.getElementById('trLabCodeCss'));
      await page.fill('#trLabCodeCss', 'a{background:url(javascript:alert(1))}');
      const ok = await page.evaluate(() => trLabLireCode()); if (ok) throw new Error('CSS acceptée');
      await page.fill('#trLabCodeCss', '.product-card{outline:2px solid var(--primary)}');
      return await page.evaluate(() => trLabLireCode());
    }, 'admin-05-studio-code');
    await etape(page, 'A10 versions : comparaison (diff) et historique', async () => {
      await page.evaluate(() => trLabMode('versions')); await attendre(page, () => document.querySelector('#trLabPanneau .trlab-table'));
      const vid = await page.evaluate(() => trLab.studio.fiche.versions.find(v => v.etat === 'test').id);
      await page.evaluate(v => trLabComparer('version', v), vid); await attendre(page, () => document.querySelector('.trlab-diff'));
      return await page.evaluate(() => document.querySelectorAll('.trlab-diff .plus').length + ' ajout(s), ' + document.querySelectorAll('.trlab-diff .moins').length + ' retrait(s)');
    }, 'admin-06-versions-diff');
    // Circuit de publication sur 3 thèmes : test -> validation -> publication interne -> mise à disposition
    const liste = sql(ADMIN, 'tr_admin_theme_liste', { p_filtre: 'tous', p_tri: 'nom', p_taille: 50 }).data.lignes;
    const idDe = s => liste.find(t => t.slug === s).id;
    await etape(page, 'A11 publication : envoi en test + validation + mise à disposition (via l’interface)', async () => {
      await page.evaluate(() => { window.confirm = () => true; window.prompt = () => 'REF-BANC-1'; });
      for (const s of ['teranga-soleil', 'ker-cafe', 'baobab-nuit']) {
        await page.evaluate(id => trLabOuvrirApercu(id), idDe(s)); await attendre(page, () => document.getElementById('trLabIframe'));
        if (s === 'teranga-soleil') await page.evaluate(id => trLabTransition(id, 'envoyer_test'), idDe(s)), await page.waitForTimeout(600);
        await page.evaluate(id => trLabTransition(id, 'valider'), idDe(s)); await page.waitForTimeout(600);
        await page.evaluate(id => trLabTransition(id, 'rendre_disponible'), idDe(s)); await page.waitForTimeout(600);
      }
      return sql(ADMIN, 'tr_admin_theme_tableau', {}).data.compteurs;
    }, 'admin-07-apercu-tests');
    await etape(page, 'A12 tarification : Baobab Nuit payant 25 000 FCFA (via l’interface)', async () => {
      await page.evaluate(() => trLabPage('tarifs')); await attendre(page, () => document.querySelector('[id^=trLabTarif-]'));
      const id = idDe('baobab-nuit');
      await page.selectOption(`#trLabTarif-${id} [data-champ=type_acces]`, 'payant');
      await page.fill(`#trLabTarif-${id} [data-champ=prix_fcfa]`, '25000');
      await page.evaluate(id => trLabEnregistrerTarif(id), id); await page.waitForTimeout(1000);
      const c = sql(ADMIN, 'tr_admin_theme_lire', { p_theme: id }).data.commerce; return `${c.type_acces} ${c.prix_fcfa}`;
    }, 'admin-08-tarifs');
    await etape(page, 'A13 boutique : ordre et présentation', async () => {
      await page.evaluate(() => trLabPage('boutique')); await attendre(page, () => document.getElementById('trLabOrdre'));
      await page.evaluate(() => { const b = document.querySelector('#trLabOrdre li:last-child .trlab-icone'); trLabOrdreBouger(b, -1); });
      await page.evaluate(() => trLabEnregistrerOrdre()); await page.waitForTimeout(800);
      return await page.evaluate(() => [...document.querySelectorAll('#trLabOrdre li strong')].map(x => x.textContent));
    }, 'admin-09-boutique');
    await etape(page, 'A14 étiquettes : création + suppression refusée si utilisée', async () => {
      await page.evaluate(() => trLabPage('etiquettes')); await attendre(page, () => document.getElementById('trLabNvEti'));
      await page.fill('#trLabNvEti', 'Ramadan'); await page.click('button[onclick^="trLabEtiquette(\'creer\'"]'); await page.waitForTimeout(1000);
      const r = sql(ADMIN, 'tr_admin_theme_etiquette', { p_action: 'liste' }).data; if (!r.some(e => e.nom === 'Ramadan')) throw new Error('non créée');
      return r.length + ' étiquettes';
    }, 'admin-10-etiquettes');
    await etape(page, 'A15 options avancées : activation de la rubrique gestionnaire VERROUILLÉE (phase 1)', async () => {
      await page.evaluate(() => trLabPage('options')); await attendre(page, () => document.querySelector('#trLabCats'));
      const desactive = await page.evaluate(() => [...document.querySelectorAll('input[type=checkbox]')].find(i => /module_actif/.test(i.getAttribute('onchange') || '')).disabled);
      await page.evaluate(() => trLabReglage({ module_actif: true }, true)); await page.waitForTimeout(1000);
      const r = sql(ADMIN, 'tr_admin_theme_reglages', { p_valeurs: null }).data;
      if (r.module_actif || r.exposition_restaurants || !desactive) throw new Error('verrou franchi'); return 'case désactivée, serveur refuse, module_actif=false';
    }, 'admin-11-options');
    await etape(page, 'A15b interrupteur d’urgence : coupe puis rétablit sans perte', async () => {
      await page.evaluate(() => trLabInterrupteur(false)); await page.waitForTimeout(1200);
      await page.evaluate(() => trLabPage('vue')); await attendre(page, () => document.querySelector('.trlab-cartes'));
      const bandeau = await page.evaluate(() => /Laboratoire désactivé/.test(document.getElementById('trAdminContent').innerText));
      const refus = sql(ADMIN, 'tr_admin_theme_creer', { p_meta: { slug: 'refus-banc', nom: 'Refus' } });
      await page.screenshot({ path: path.join(OUT, 'admin-11b-interrupteur.png') });
      await page.evaluate(() => trLabInterrupteur(true)); await page.waitForTimeout(1200);
      if (!bandeau || refus.ok) throw new Error('interrupteur inopérant'); return 'lecture seule puis réactivé';
    });
    await etape(page, 'A16 publications : liste et retraits', async () => {
      await page.evaluate(() => trLabPage('publications')); await attendre(page, () => document.querySelector('.trlab-table'));
    }, 'admin-12-publications');
    await etape(page, 'A17 restaurants et utilisations : liste, recherche et fiche détaillée', async () => {
      await page.evaluate(() => { trLab.resto.q = 'fatou'; trLabPage('restaurants'); }); await attendre(page, () => document.querySelector('.trlab-table tbody tr'));
      await page.evaluate(() => { trLab.resto.detail = '00000000-0000-4000-8000-0000000000a1'; trLabRecharger(); }); await attendre(page, () => document.querySelector('.tr-admin-detail-grid'));
      return await page.evaluate(() => document.querySelector('.tr-admin-detail-grid').innerText.replace(/\s+/g, ' ').slice(0, 160));
    }, 'admin-13-restaurant-detail');
    await etape(page, 'A18 création d’un nouveau thème depuis l’interface (brouillon)', async () => {
      await page.evaluate(() => { trLab.resto.detail = null; trLabNouveauTheme(); }); await attendre(page, () => document.getElementById('trLabNvNom'));
      await page.fill('#trLabNvNom', 'Thème du banc'); await page.dispatchEvent('#trLabNvNom', 'input');
      await page.evaluate(() => trLabCreer()); await attendre(page, () => trLab.page === 'studio' && document.getElementById('trLabSections'));
      const t = sql(ADMIN, 'tr_admin_theme_liste', { p_filtre: 'commences', p_recherche: 'theme-du-banc' }).data.lignes[0];
      if (!t || t.statut !== 'brouillon') throw new Error('non créé'); return t.slug + ' / ' + t.statut;
    }, 'admin-14-nouveau-theme');
    await ctx.close();
  }
  /* --------- affectation directe par la base (cas extrême) pour prouver le verrou public --------- */
  execFileSync('psql', ['-h', '/tmp/pgtl', '-p', '5499', '-U', 'postgres', '-d', 'tl_ui', '-c',
    "insert into public.tr_theme_affectations (restaurant_id, theme_id, version_id, acces) select '00000000-0000-4000-8000-0000000000a1', id, version_publiee_id, 'administration' from public.tr_themes where slug = 'teranga-soleil' on conflict do nothing"]);
  /* ---------------- GESTIONNAIRE (phase 1 : rien ne doit apparaître) ---------------- */
  {
    const { ctx, page } = await contexte(browser, 'gestionnaire');
    await page.goto(`https://${HOTE}/?demo=gestionnaire&page=themes`, { waitUntil: 'load' });
    await page.waitForTimeout(5000);
    await etape(page, 'G01 menu du gestionnaire : aucune entrée Thèmes', async () => {
      await attendre(page, () => document.querySelectorAll('#dashNav .nav-item').length > 3);
      const k = await page.evaluate(() => [...document.querySelectorAll('#dashNav .nav-item')].map(b => b.dataset.key));
      const texte = await page.evaluate(() => document.body.innerText);
      if (k.includes('themes') || /Thèmes et personnalisation|Laboratoire de thèmes/.test(texte)) throw new Error('visible'); return k.slice(-3);
    }, 'gest-01-menu-sans-themes');
    await etape(page, 'G02 adresse directe ?page=themes : refusée (redirigée)', async () => {
      const sec = await page.evaluate(() => state.dashSection); if (sec === 'themes') throw new Error('rubrique ouverte'); return 'section affichée : ' + sec;
    });
    await etape(page, 'G03 formulaire du personnel : aucune permission « Thèmes » proposée', async () => {
      const r = await page.evaluate(() => ({ nav: NAV_ITEMS.some(([k]) => k === 'themes'), labels: Object.keys(typeof SECTION_LABELS_MAP !== 'undefined' ? SECTION_LABELS_MAP : {}).includes('themes') }));
      if (r.nav || r.labels) throw new Error(JSON.stringify(r)); return r;
    });
    await etape(page, 'G04 appels directs à l’API par le propriétaire : refusés par le serveur', async () => {
      const r = await page.evaluate(async () => {
        const out = {};
        for (const [f, a] of [['tr_theme_catalogue', { p_restaurant: RESTAURANT.id }], ['tr_admin_theme_tableau', {}], ['tr_admin_theme_liste', {}], ['tr_theme_module_etat', {}]]) {
          const { data, error } = await supabaseClient.rpc(f, a); out[f] = error ? 'refus : ' + (error.message || '').slice(0, 60) : data;
        }
        return out;
      });
      if (!/refus/.test(r.tr_admin_theme_tableau) || !/refus/.test(r.tr_admin_theme_liste) || r.tr_theme_module_etat.actif !== false) throw new Error(JSON.stringify(r));
      return r;
    });
    await ctx.close();
  }
  /* ---------------- VITRINE PUBLIQUE (phase 1) ---------------- */
  {
    const { ctx, page } = await contexte(browser, 'vitrine', true);
    await page.goto(`https://${HOTE}/?resto=chez-fatou-demo&demo=vitrine`, { waitUntil: 'load' }); await page.waitForTimeout(5000);
    await etape(page, 'V01 site public : apparence classique malgré une affectation existante', async () => {
      const r = await page.evaluate(() => ({ theme: document.getElementById('view-storefront')?.classList.contains('tr-theme-actif'), produits: document.querySelectorAll('.product-card').length }));
      if (r.theme || !r.produits) throw new Error(JSON.stringify(r)); return r;
    }, 'vitrine-01-classique');
    const t = sql(ADMIN, 'tr_admin_theme_liste', { p_filtre: 'tous', p_recherche: 'teranga-soleil' }).data.lignes[0];
    await page.goto(`https://${HOTE}/?resto=chez-fatou-demo&demo=vitrine&tr_apercu_theme=${t.id}`, { waitUntil: 'load' }); await page.waitForTimeout(5000);
    await etape(page, 'V02 visiteur anonyme avec une adresse de prévisualisation : refusé', async () => {
      const r = await page.evaluate(() => ({ theme: document.getElementById('view-storefront')?.classList.contains('tr-theme-actif'), bandeau: document.getElementById('trThemeBandeauApercu')?.textContent || '' }));
      const bloque = await page.evaluate(() => !!window.__TR_APERCU_THEME);
      if (r.theme || r.bandeau || bloque) throw new Error('trace de prévisualisation chez un anonyme ' + JSON.stringify(r)); return 'site normal, aucun bandeau, commandes non bloquées';
    }, 'vitrine-02-apercu-anonyme');
    await ctx.close();
  }
  await browser.close();
  fs.writeFileSync(path.join(OUT, 'journal.json'), JSON.stringify(journal, null, 1));
  for (const e of journal.etapes) console.log(`${e.ok ? 'OK    ' : 'ECHEC '} ${e.nom}${e.detail ? ' — ' + e.detail.slice(0, 220) : ''}${e.erreurs.length ? '\n        erreurs : ' + e.erreurs.join(' | ').slice(0, 400) : ''}`);
  console.log(`${journal.etapes.filter(e => e.ok).length}/${journal.etapes.length} étapes réussies ; ${journal.appels.length} appels serveur (${journal.appels.filter(a => !a.ok).length} refusés)`);
})();
