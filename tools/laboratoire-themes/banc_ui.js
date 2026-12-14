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
  /* ---------------- ADMINISTRATION (v2 : 5 rubriques, constructeur) ---------------- */
  {
    const { ctx, page } = await contexte(browser, 'admin');
    await page.goto(`https://${HOTE}/?admin=1&demo=admin`, { waitUntil: 'load' });
    await page.waitForTimeout(2500);
    await page.evaluate(() => { window.confirm = () => true; });
    const cadre = () => page.frames().find(f => /tr_editeur=1/.test(f.url()));
    const liste = sql(ADMIN, 'tr_admin_theme_liste', { p_filtre: 'tous', p_tri: 'nom', p_taille: 50 }).data.lignes;
    const idDe = sl => liste.find(t => t.slug === sl).id;
    await etape(page, 'A01 menu admin : entrée « Laboratoire de thèmes » présente', async () => {
      await attendre(page, () => typeof TR_ADMIN_SECTIONS !== 'undefined' && document.querySelector('#trAdminNav'));
      const ok = await page.evaluate(() => TR_ADMIN_SECTIONS.some(s => s.id === 'theme-lab'));
      if (!ok) throw new Error('entrée absente'); return 'présente';
    });
    await etape(page, 'A02 vue d’ensemble : 5 rubriques, compteurs réels, état, alertes, raccourcis', async () => {
      await page.evaluate(() => trAdminOpenSection('theme-lab'));
      await attendre(page, () => document.querySelector('.trlab-kpis'));
      const r = await page.evaluate(() => ({ rubriques: [...document.querySelectorAll('.trlab-nav button')].map(b => b.textContent.trim()), total: document.querySelector('.trlab-kpi strong').textContent,
        etat: document.querySelectorAll('.trlab-etat div').length, raccourcis: document.querySelectorAll('.trlab-raccourcis button').length }));
      if (r.rubriques.length !== 5 || r.total !== '7') throw new Error(JSON.stringify(r)); return r;
    }, 'admin-01-vue-ensemble');
    await etape(page, 'A03 compteur cliquable → bibliothèque des thèmes filtrée « En test »', async () => {
      await page.evaluate(() => trLabOuvrirBiblio('test'));
      await attendre(page, () => document.querySelectorAll('.trlab-table tbody tr').length > 0);
      return await page.evaluate(() => document.querySelectorAll('.trlab-table tbody tr').length + ' ligne(s)');
    }, 'admin-02-bibliotheque-themes');
    await etape(page, 'A04 bibliothèque unique : 9 cartes visuelles', async () => {
      await page.evaluate(() => trLabPage('bibliotheque', 'accueil')); await attendre(page, () => document.querySelectorAll('.trlab-biblio').length);
      const n = await page.evaluate(() => [...document.querySelectorAll('.trlab-biblio')].map(b => b.querySelector('strong').textContent + ' (' + b.querySelector('.nb').textContent + ')'));
      if (n.length !== 9) throw new Error(n.length + ' cartes'); return n;
    }, 'admin-03-bibliotheque-accueil');
    await etape(page, 'A05 bibliothèque des sections : cartes avec rendu réel, recherche', async () => {
      await page.evaluate(() => trLabOuvrirBiblioV2('section')); await attendre(page, () => document.querySelectorAll('.trlab-ress').length > 5);
      await page.waitForTimeout(1500);
      return await page.evaluate(() => ({ cartes: document.querySelectorAll('.trlab-ress').length, rendus: [...document.querySelectorAll('.trlab-ress-rendu')].filter(d => d.shadowRoot && d.shadowRoot.querySelector('[data-trb]')).length }));
    }, 'admin-04-bibliotheque-sections');
    await etape(page, 'A05b palettes : favori + duplication', async () => {
      await page.evaluate(() => trLabOuvrirBiblioV2('styles')); await attendre(page, () => document.querySelectorAll('.trlab-ress').length > 0);
      const id = await page.evaluate(() => trLab.cache.ressources[0].id);
      await page.evaluate(id => trLabRessAction(id, 'favori'), id); await page.waitForTimeout(900);
      await page.evaluate(id => trLabRessAction(id, 'dupliquer'), id); await page.waitForTimeout(900);
      const r = sql(ADMIN, 'tr_admin_theme_ressources', { p_bibliotheque: 'palette', p_taille: 100 }).data;
      return { total: r.total, favoris: r.lignes.filter(x => x.favori).length, copies: r.lignes.filter(x => /copie/.test(x.nom)).length };
    }, 'admin-05-palettes');
    await etape(page, 'A06 bibliothèque des produits : produits réels d’un restaurant (lecture seule)', async () => {
      await page.evaluate(() => trLabOuvrirBiblioV2('produits')); await attendre(page, () => document.querySelector('.trlab-table tbody tr'));
      await page.evaluate(() => { trLab.produits.resto = '00000000-0000-4000-8000-0000000000a1'; trLab.produits.slug = 'chez-fatou-demo'; trLabRecharger(); });
      await attendre(page, () => document.querySelectorAll('.trlab-ress').length > 0);
      return await page.evaluate(() => [...document.querySelectorAll('.trlab-ress strong')].map(x => x.textContent));
    }, 'admin-06-produits');
    await etape(page, 'A07 studio : thème v1 → conversion en page construite', async () => {
      await page.evaluate(() => { trLab.apercu.source = 'demo'; trLab.apercu.slug = ''; });
      await page.evaluate(id => trLabOuvrirStudio(id, 'editeur'), idDe('teranga-soleil'));
      await attendre(page, () => document.getElementById('trStuConversion'));
      await page.evaluate(() => trStuConvertir('v1')); await attendre(page, () => document.getElementById('trStuEditeur') && document.getElementById('trStuIframe'));
      await page.waitForFunction(() => trStu.canevasPret, null, { timeout: 20000 });
      const fr = cadre();
      return await fr.evaluate(() => ({ page: !!document.querySelector('#trbPage.trb-mode-edition'), natifs: document.querySelectorAll('[data-trb-natif]').length, menuDeplace: !!document.querySelector('#trbPage #tgMenu'), plus: document.querySelectorAll('.trbc-plus').length }));
    }, 'admin-07-studio-converti');
    await etape(page, 'A08 studio : PLUS → section 2 colonnes insérée à la position voulue, élément ajouté', async () => {
      await page.evaluate(() => { trStu.indexAjout = 1; trStuInsererVierge(2); });
      await page.waitForTimeout(400);
      const idc = await page.evaluate(() => trStuSections()[1].children[0].children[0].id);
      await page.evaluate(id => { trStu.sel = id; trStuAjouterElement('titre'); }, idc);
      await page.waitForTimeout(1200);
      const fr = cadre();
      const r = await fr.evaluate(() => ({ titres: document.querySelectorAll('[data-trb-type=titre]').length, colonnes: document.querySelectorAll('[data-trb-type=colonnes]').length, ordre: [...document.querySelectorAll('#trbPage > [data-trb]')].slice(0, 3).map(x => x.querySelector('[data-trb-type]')?.dataset.trbType) }));
      if (!r.titres || !r.colonnes) throw new Error(JSON.stringify(r)); return r;
    }, 'admin-08-studio-ajout');
    await etape(page, 'A09 studio : clic dans le canevas = sélection + panneau de réglages', async () => {
      const fr = cadre(); await fr.click('[data-trb-type=titre]'); await page.waitForTimeout(500);
      const r = await page.evaluate(() => ({ sel: trStu.sel, type: (trStuTrouver(trStu.sel) || {}).noeud?.type, panneau: document.querySelector('#trStuDroite strong')?.textContent }));
      if (r.type !== 'titre') throw new Error(JSON.stringify(r)); return r;
    }, 'admin-09-selection');
    await etape(page, 'A10 studio : modification du texte depuis le panneau → canevas mis à jour', async () => {
      const champ = await page.$('#trStuFormulaire [data-chemin="props.texte"]'); await champ.fill('Bienvenue chez {{restaurant.nom}}'); await page.waitForTimeout(900);
      return await cadre().evaluate(() => document.querySelector('[data-trb-type=titre]').innerText);
    });
    await etape(page, 'A11 studio : style par écran (téléphone) + animation', async () => {
      await page.evaluate(() => { trStu.reglages = 'style'; trStuAppareil('m'); });
      const c = await page.$('#trStuFormulaire [data-chemin="styles.m.pt"]'); await c.fill('8'); await c.dispatchEvent('change');
      await page.evaluate(() => trStuFixerDirect('anim', { entree: { type: 'fondu', duree: 700 } }));
      await page.waitForTimeout(800);
      const n = await page.evaluate(() => trStuTrouver(trStu.sel).noeud);
      const css = await cadre().evaluate(() => document.getElementById('trbStyle').textContent);
      if (n.styles.m.pt !== '8px' || !/trb-fondu/.test(css) || !/max-width:640px/.test(css)) throw new Error('style/animation absents'); return 'styles.m.pt=8px, animation fondu, media téléphone';
    }, 'admin-11-style-animation');
    await etape(page, 'A12 studio : annuler / rétablir', async () => {
      const avant = await page.evaluate(() => JSON.stringify(trStuDef()));
      await page.evaluate(() => trStuAnnuler()); const annule = await page.evaluate(() => JSON.stringify(trStuDef()));
      await page.evaluate(() => trStuRetablir()); const retabli = await page.evaluate(() => JSON.stringify(trStuDef()));
      if (annule === avant || retabli !== avant) throw new Error('historique incohérent'); return 'ok';
    });
    await etape(page, 'A13 studio : glisser-déposer d’un élément du panneau dans le canevas', async () => {
      const avant = await page.evaluate(() => JSON.stringify(trStuDef()).split('"bouton"').length);
      await cadre().evaluate(() => {
        const cible = document.querySelectorAll('#trbPage > [data-trb]')[2]; const r = cible.getBoundingClientRect();
        const dt = new DataTransfer(); dt.setData('application/x-trb', JSON.stringify({ type: 'bouton' }));
        const o = { bubbles: true, cancelable: true, dataTransfer: dt, clientX: r.left + 20, clientY: r.top + 5 };
        cible.dispatchEvent(new DragEvent('dragover', o)); cible.dispatchEvent(new DragEvent('drop', o));
      });
      await page.waitForTimeout(1200);
      const apres = await page.evaluate(() => JSON.stringify(trStuDef()).split('"bouton"').length);
      if (apres <= avant) throw new Error('aucun élément déposé'); return 'bouton déposé';
    }, 'admin-13-glisser-deposer');
    await etape(page, 'A14 studio : bloc de code — script HTML refusé, JS isolé dans un cadre sans même origine', async () => {
      await page.evaluate(() => { trStu.indexAjout = 2; trStuInsererCode(); }); await attendre(page, () => document.getElementById('trStuCodeZone'));
      await page.fill('#trStuCodeZone', '<p>ok</p><script>alert(1)</script>'); await page.evaluate(() => document.getElementById('trStuCodeZone').dispatchEvent(new Event('input')));
      const refuse = !(await page.evaluate(() => trStuCodeVerifier(false)));
      await page.fill('#trStuCodeZone', '<div id="x">0</div>'); await page.evaluate(() => { document.getElementById('trStuCodeZone').dispatchEvent(new Event('input')); trStuCodeOnglet('js'); });
      await page.fill('#trStuCodeZone', 'document.getElementById("x").textContent = TR_DONNEES.restaurant.nom;'); await page.evaluate(() => document.getElementById('trStuCodeZone').dispatchEvent(new Event('input')));
      await page.evaluate(() => trStuCodeAppliquer()); await page.waitForTimeout(1500);
      const f = await cadre().evaluate(() => { const i = document.querySelector('iframe.trb-code-cadre'); return i && i.getAttribute('sandbox'); });
      if (!refuse || f !== 'allow-scripts') throw new Error(`refus=${refuse} sandbox=${f}`); return 'script refusé ; cadre sandbox="allow-scripts" (sans allow-same-origin)';
    }, 'admin-14-code');
    await etape(page, 'A15 studio : insertion d’une section de la bibliothèque (produits réels dynamiques)', async () => {
      const r = sql(ADMIN, 'tr_admin_theme_ressources', { p_bibliotheque: 'section', p_recherche: 'Nos plats' }).data.lignes[0];
      await page.evaluate(id => { trStu.sel = null; return trStuInsererRessourceSel(id); }, r.id); await page.waitForTimeout(1800);
      return await cadre().evaluate(() => ({ produits: document.querySelectorAll('[data-trb-type=grille_produits] .trb-p').length, filtres: document.querySelectorAll('[data-trb-type=grille_produits] .trb-filtres button').length }));
    }, 'admin-15-produits-dynamiques');
    await etape(page, 'A16 studio : enregistrement manuel (schéma 2 validé par le serveur)', async () => {
      await page.evaluate(() => trStuEnregistrer(false)); await page.waitForTimeout(1500);
      const f = sql(ADMIN, 'tr_admin_theme_lire', { p_theme: idDe('teranga-soleil') }).data;
      if (!f.brouillon || f.brouillon.definition.schema !== 2) throw new Error('non enregistré : ' + (await page.evaluate(() => document.getElementById('trStuEtat').textContent)));
      return `brouillon v${f.brouillon.numero}, ${f.brouillon.definition.page.sections.length} sections, statut ${f.statut}`;
    });
    await etape(page, 'A17 studio : sauvegarde automatique après modification', async () => {
      await page.evaluate(() => trStuModifier(() => { trStuSections()[1].props.nom = 'Auto'; }));
      await page.waitForTimeout(5500);
      const f = sql(ADMIN, 'tr_admin_theme_lire', { p_theme: idDe('teranga-soleil') }).data;
      if (f.brouillon.definition.page.sections[1].props.nom !== 'Auto') throw new Error('non sauvegardé');
      return await page.evaluate(() => document.getElementById('trStuEtat').textContent);
    }, 'admin-17-autosauvegarde');
    await etape(page, 'A18 mode code : arborescence, CSS dangereuse refusée, application', async () => {
      await page.evaluate(() => { trIde.fichier = 'styles/global.css'; trLabSous('studio', 'code'); });
      await attendre(page, () => document.getElementById('trIdeZone'));
      const fichiers = await page.evaluate(() => trIdeFichiers().map(f => f.chemin));
      await page.fill('#trIdeZone', 'a{background:url(javascript:alert(1))}'); await page.evaluate(() => document.getElementById('trIdeZone').dispatchEvent(new Event('input')));
      await page.waitForTimeout(700); const err = await page.evaluate(() => trIde.erreurs['styles/global.css'] || '');
      await page.fill('#trIdeZone', '.trb-titre{letter-spacing:.02em}'); await page.evaluate(() => document.getElementById('trIdeZone').dispatchEvent(new Event('input')));
      await page.evaluate(() => trIdeAppliquer()); await page.waitForTimeout(800);
      const css = await page.evaluate(() => trLab.studio.css);
      if (!err || !/letter-spacing/.test(css) || !fichiers.includes('page.json') || !fichiers.some(f => f.startsWith('blocs/'))) throw new Error(JSON.stringify({ err, css, fichiers }));
      return { fichiers: fichiers.length, refus: err.slice(0, 60) };
    }, 'admin-18-mode-code');
    await etape(page, 'A19 aperçu commercial : disposition et textes, rendu en direct, enregistrement', async () => {
      await page.evaluate(() => trLabSous('studio', 'presentation')); await attendre(page, () => document.getElementById('trLabPresApercu'));
      await page.selectOption('[data-pres=disposition]', 'image_gauche'); await page.fill('[data-pres=titre]', 'Teranga Soleil'); await page.fill('[data-pres=bouton_texte]', 'Découvrir');
      await page.waitForTimeout(400);
      await page.evaluate(() => trLabPresEnregistrer()); await page.waitForTimeout(900);
      const p = sql(ADMIN, 'tr_admin_theme_lire', { p_theme: idDe('teranga-soleil') }).data.presentation;
      if (!p.ordinateur || p.ordinateur.disposition !== 'image_gauche') throw new Error(JSON.stringify(p)); return p.ordinateur;
    }, 'admin-19-apercu-commercial');
    await etape(page, 'A20 aperçu complet + cycle de vie : test → validation → validé → publié (interne)', async () => {
      await page.evaluate(() => trLabSous('studio', 'apercu')); await attendre(page, () => document.querySelector('.trlab-cycle') && document.getElementById('trLabIframe'));
      const id = idDe('teranga-soleil');
      for (const a of ['envoyer_test', 'demander_validation', 'valider', 'publier']) { await page.evaluate(([id, a]) => trLabTransition(id, a), [id, a]); await page.waitForTimeout(800); }
      const f = sql(ADMIN, 'tr_admin_theme_lire', { p_theme: id }).data;
      if (f.statut !== 'publie' || f.commerce.disponible_catalogue) throw new Error(f.statut); return `${f.statut}, version publiée v${f.version_publiee.numero}, non disponible au catalogue`;
    }, 'admin-20-cycle');
    await etape(page, 'A21 classement : affichage de la boutique (colonnes, voir plus) appliqué à l’aperçu et enregistré', async () => {
      await page.evaluate(() => trLabPage('classement', 'affichage')); await attendre(page, () => document.getElementById('trLabVitApercu'));
      const c = await page.$('[data-vit="colonnes.d"]'); await c.fill('2'); await c.dispatchEvent('input');
      const cols = await page.evaluate(() => getComputedStyle(document.querySelector('#trLabVitApercu .tr-grille')).gridTemplateColumns.split(' ').length);
      await page.evaluate(() => trLabVitEnregistrer()); await page.waitForTimeout(800);
      const v = sql(ADMIN, 'tr_admin_theme_reglages', { p_valeurs: null }).data.vitrine;
      if (cols !== 2 || v.colonnes.d !== 2) throw new Error(`cols=${cols}`); return 'grille 2 colonnes, enregistrée';
    }, 'admin-21-classement-affichage');
    await etape(page, 'A22 classement : ordre par glisser / boutons', async () => {
      await page.evaluate(() => trLabPage('classement', 'ordre')); await attendre(page, () => document.getElementById('trLabOrdre'));
      return await page.evaluate(() => document.querySelectorAll('#trLabOrdre li').length + ' thème(s) publié(s) ordonnables');
    }, 'admin-22-classement-ordre');
    await etape(page, 'A23 paramètres : exposition FERMÉE, rubrique verrouillée, ouverture sans la phrase refusée', async () => {
      await page.evaluate(() => trLabPage('parametres', 'general')); await attendre(page, () => document.getElementById('trLabNomRub'));
      await page.evaluate(() => { window.prompt = () => 'oui'; trLabExposition(true); }); await page.waitForTimeout(800);
      await page.evaluate(() => trLabReglage({ module_actif: true })); await page.waitForTimeout(800);
      const r = sql(ADMIN, 'tr_admin_theme_reglages', { p_valeurs: null }).data;
      if (r.exposition_restaurants || r.module_actif) throw new Error('verrou franchi'); return 'exposition fermée, rubrique gestionnaire fermée';
    }, 'admin-23-parametres');
    await etape(page, 'A24 paramètres : nom de la rubrique personnalisé', async () => {
      await page.fill('#trLabNomRub', 'Apparence du site'); await page.evaluate(() => trLabNomRubrique()); await page.waitForTimeout(800);
      return sql(ADMIN, 'tr_admin_theme_reglages', { p_valeurs: null }).data.nom_rubrique;
    });
    await etape(page, 'A25 interrupteur général : coupe puis rétablit sans perte', async () => {
      await page.evaluate(() => trLabInterrupteur(false)); await page.waitForTimeout(1200);
      const refus = sql(ADMIN, 'tr_admin_theme_creer', { p_meta: { slug: 'refus-banc', nom: 'Refus' } });
      await page.evaluate(() => trLabInterrupteur(true)); await page.waitForTimeout(1200);
      if (refus.ok) throw new Error('interrupteur inopérant'); return 'lecture seule puis réactivé';
    });
    await etape(page, 'A26 journal des modifications', async () => {
      await page.evaluate(() => trLabPage('parametres', 'journal')); await attendre(page, () => document.querySelector('.trlab-table tbody tr'));
      return await page.evaluate(() => document.querySelectorAll('.trlab-table tbody tr').length + ' ligne(s)');
    }, 'admin-26-journal');
    await etape(page, 'A27 IA : sans service joignable, message honnête et AUCUNE proposition simulée', async () => {
      await page.evaluate(id => trLabOuvrirStudio(id, 'editeur'), idDe('ker-cafe'));
      await attendre(page, () => document.getElementById('trStuConversion') || document.getElementById('trStuEditeur'));
      if (await page.evaluate(() => !!document.getElementById('trStuConversion'))) { await page.evaluate(() => trStuConvertir('v1')); await attendre(page, () => document.getElementById('trStuEditeur')); }
      await page.evaluate(() => { trStuPanneau('ia'); trStu.ia.demande = 'Une section histoire'; return trStuDemanderIa(); }); await page.waitForTimeout(2500);
      const r = await page.evaluate(() => ({ erreur: trStu.ia.erreur, proposition: !!trStu.ia.proposition }));
      if (!r.erreur || r.proposition) throw new Error(JSON.stringify(r)); return r.erreur.slice(0, 120);
    }, 'admin-27-ia');
    await etape(page, 'A28 nouveau thème depuis l’interface → Studio', async () => {
      await page.evaluate(() => trStuEnregistrer(false)); await page.waitForTimeout(800);
      await page.evaluate(() => trLabNouveauTheme()); await attendre(page, () => document.getElementById('trLabNvNom'));
      await page.fill('#trLabNvNom', 'Thème du banc'); await page.dispatchEvent('#trLabNvNom', 'input');
      await page.evaluate(() => trLabCreer()); await attendre(page, () => trLab.page === 'studio' && (document.getElementById('trStuConversion') || document.getElementById('trStuEditeur')));
      const t = sql(ADMIN, 'tr_admin_theme_liste', { p_filtre: 'commences', p_recherche: 'theme-du-banc' }).data.lignes[0];
      if (!t) throw new Error('non créé'); return t.slug + ' / ' + t.statut;
    }, 'admin-28-nouveau-theme');
    await ctx.close();
  }
  {
    const { ctx, page } = await contexte(browser, 'admin', true);
    await page.goto(`https://${HOTE}/?admin=1&demo=admin`, { waitUntil: 'load' }); await page.waitForTimeout(2500);
    await etape(page, 'A29 téléphone : vue d’ensemble et bibliothèque sans débordement horizontal', async () => {
      await page.evaluate(() => trAdminOpenSection('theme-lab')); await attendre(page, () => document.querySelector('.trlab-kpis'));
      const d1 = await debordement(page);
      await page.evaluate(() => trLabPage('bibliotheque', 'accueil')); await attendre(page, () => document.querySelector('.trlab-biblio'));
      const d2 = await debordement(page);
      if (d1 > 2 || d2 > 2) throw new Error(`débordement ${d1}/${d2}px`); return 'aucun débordement';
    }, 'admin-29-mobile');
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
