// Banc d'interface LOCAL du Laboratoire de thèmes v3 (Playwright) — tests obligatoires de la directive :
// structure, Mode visuel (15 étapes), Mode code (8), Importer/exporter (6), Bibliothèques (7), Classement,
// Tarifs, Paramètres, et vérification que les restaurants ne voient toujours rien.
// Aucune requête vers Supabase ni Vercel : base PostgreSQL locale (voir banc_commun.js).
// Usage : node banc_v3.js <dossier_sortie>
const { chromium, fs, path, execFileSync, OUT, HOTE, ADMIN, journal, sql, contexte, etape, attendre, debordement } = require('./banc_commun.js');

(async () => {
  const browser = await chromium.launch();
  const { ctx, page } = await contexte(browser, 'admin');
  const reponses = []; page.on('dialog', d => { if (d.type() !== 'prompt') return d.accept(); const r = reponses.length ? reponses.shift() : undefined; d.accept(r == null ? '' : r); });
  await page.goto(`https://${HOTE}/?admin=1&demo=admin`, { waitUntil: 'load' });
  await page.waitForTimeout(2500);
  const canevas = () => page.frames().find(f => /tr_editeur=1/.test(f.url()));
  const ide = () => page.frames().find(f => f.parentFrame() === page.mainFrame() && f !== page.mainFrame() && f.url() === 'about:srcdoc' && f.name() === '' && f._trIde) || page.frames().find(f => /about:srcdoc/.test(f.url()) && f.parentFrame() === page.mainFrame());
  const pret = () => page.waitForFunction(() => trStu.canevasPret, null, { timeout: 20000 });
  const deposer = (donnees, selecteur, position) => canevas().evaluate(([d, sel, pos]) => {
    const cible = typeof sel === 'number' ? document.querySelectorAll('#trbPage > [data-trb]')[sel] : document.querySelector(sel); if (!cible) throw new Error('cible introuvable ' + sel);
    const r = cible.getBoundingClientRect(); const dt = new DataTransfer(); dt.setData('application/x-trb', JSON.stringify(d));
    const o = { bubbles: true, cancelable: true, dataTransfer: dt, clientX: r.left + r.width / 2, clientY: pos === 'avant' ? r.top + 4 : pos === 'apres' ? r.bottom - 4 : r.top + r.height / 2 };
    cible.dispatchEvent(new DragEvent('dragover', o)); cible.dispatchEvent(new DragEvent('drop', o)); return true;
  }, [donnees, selecteur, position]);
  const def = () => page.evaluate(() => JSON.parse(JSON.stringify(trStuDef())));
  const T = {};

  /* ============================== STRUCTURE ============================== */
  await etape(page, 'S01 cinq rubriques ; Vue d’ensemble conservée (version en production)', async () => {
    await attendre(page, () => typeof TR_ADMIN_SECTIONS !== 'undefined' && document.querySelector('#trAdminNav'));
    await page.evaluate(() => trAdminOpenSection('theme-lab')); await attendre(page, () => document.querySelector('.trlab-cartes'));
    const r = await page.evaluate(() => ({ rubriques: [...document.querySelectorAll('.trlab-nav button')].map(b => b.textContent.trim()), cartes: document.querySelectorAll('.trlab-carte').length, panneaux: [...document.querySelectorAll('.tr-admin-panel h2, .tr-admin-panel h3')].map(h => h.textContent.trim()).slice(0, 4) }));
    if (r.rubriques.length !== 5) throw new Error(JSON.stringify(r)); return r;
  }, 'v3-01-vue-ensemble');
  await etape(page, 'S02 Studio : exactement trois sous-rubriques', async () => {
    await page.evaluate(() => trLabPage('studio', 'editeur')); await attendre(page, () => document.querySelector('.trv3-themes'));
    const s = await page.evaluate(() => [...document.querySelectorAll('.trlab-tabs button')].map(b => b.textContent.trim()));
    if (JSON.stringify(s) !== JSON.stringify(['Mode visuel', 'Mode code avancé', 'Importer / exporter un thème'])) throw new Error(JSON.stringify(s)); return s;
  });
  await etape(page, 'S03 Studio : cartes des thèmes avec aperçus réels (moteur public)', async () => {
    await page.waitForTimeout(3500);
    const r = await page.evaluate(() => ({ cartes: document.querySelectorAll('.trv3-theme').length, rendus: [...document.querySelectorAll('[data-v3-theme]')].filter(d => d.shadowRoot && d.shadowRoot.querySelector('[data-trb]')).length }));
    if (r.cartes < 10 || r.rendus < 4) throw new Error(JSON.stringify(r)); return r;
  }, 'v3-02-studio-accueil');

  /* ============================== MODE VISUEL (15) ============================== */
  await etape(page, 'VIS01 nouveau thème « page vide » : canevas réellement vide', async () => {
    await page.evaluate(() => trLabNouveauTheme('vide')); await attendre(page, () => document.getElementById('trLabNvNom'));
    await page.fill('#trLabNvNom', 'Banc Visuel'); await page.dispatchEvent('#trLabNvNom', 'input');
    await page.click('#trLabModale .tr-admin-btn-gold'); await attendre(page, () => document.getElementById('trStuIframe')); await pret();
    T.visuel = await page.evaluate(() => trLab.studio.themeId);
    const r = await canevas().evaluate(() => ({ vide: !!document.querySelector('.trb-page-vide'), sections: document.querySelectorAll('#trbPage > [data-trb]').length, entete: !!document.querySelector('#tgHeader:not(.trb-natif #tgHeader)') && getComputedStyle(document.querySelector('#tgHeader')).display !== 'none' }));
    const d = await def(); if (!r.vide || r.sections || d.pages[0].sections.length) throw new Error(JSON.stringify(r)); return r;
  }, 'vis-01-vide');
  await etape(page, 'VIS02 ajout d’un Hero par glisser-déposer depuis la bibliothèque visuelle', async () => {
    const id = await page.evaluate(async () => { await trStuChargerPropositions(); return TR_STU_PROPOSITIONS.propositions.find(p => p.categorie === 'Accueil et Hero').id; });
    await deposer({ proposition: id }, '.trb-page-vide-in'); await page.waitForTimeout(1500);
    const n = await canevas().evaluate(() => document.querySelectorAll('#trbPage > [data-trb]').length);
    const d = await def(); if (n !== 1 || d.pages[0].sections.length !== 1) throw new Error('sections : ' + n); return { proposition: id, sections: n };
  }, 'vis-02-hero');
  await etape(page, 'VIS03 ajout de produits (grille dynamique) déposée sous le Hero', async () => {
    await deposer({ type: 'grille_produits' }, 0, 'apres'); await page.waitForTimeout(1500);
    const r = await canevas().evaluate(() => ({ sections: document.querySelectorAll('#trbPage > [data-trb]').length, produits: document.querySelectorAll('[data-trb-type=grille_produits] .trb-p').length }));
    if (r.sections !== 2 || !r.produits) throw new Error(JSON.stringify(r)); return r;
  }, 'vis-03-produits');
  await etape(page, 'VIS04 déplacement d’une section (glisser la poignée avant le Hero)', async () => {
    const avant = (await def()).pages[0].sections.map(s => s.id);
    await deposer({ deplacer: avant[1] }, 0, 'avant'); await page.waitForTimeout(1200);
    const apres = (await def()).pages[0].sections.map(s => s.id);
    if (apres[0] !== avant[1] || apres[1] !== avant[0]) throw new Error(JSON.stringify({ avant, apres })); return { avant, apres };
  });
  await etape(page, 'VIS05 modification du contenu (titre du Hero) → canevas mis à jour', async () => {
    const tid = await page.evaluate(() => { let id = null; TRB.parcourir(trStuSections(), n => { if (!id && n.type === 'titre') id = n.id; }); return id; });
    if (!tid) throw new Error('aucun titre'); await page.evaluate(id => trStuChoisir(id), tid); await page.waitForTimeout(500);
    await page.evaluate(() => { trStu.reglages = 'contenu'; trStuMajReglages(); }); await page.waitForTimeout(300);
    const champ = await page.$('#trStuFormulaire [data-chemin="props.texte"]'); await champ.fill('Le goût de Dakar — banc v3'); await champ.dispatchEvent('input'); await page.waitForTimeout(1200);
    const t = await canevas().evaluate(id => document.querySelector(`[data-trb="${id}"]`).innerText, tid);
    if (!/banc v3/.test(t)) throw new Error(t); T.titre = tid; return t;
  }, 'vis-05-contenu');
  await etape(page, 'VIS06 ajout d’une image personnelle (envoi réel par le sélecteur de fichier)', async () => {
    await deposer({ type: 'image' }, 0, 'apres'); await page.waitForTimeout(1000);
    const iid = await page.evaluate(() => trStu.sel);
    const [fc] = await Promise.all([page.waitForEvent('filechooser'), page.evaluate(() => trStuImporterMedia('props.src'))]);
    await fc.setFiles({ name: 'ma-photo.png', mimeType: 'image/png', buffer: fs.readFileSync(path.join(__dirname, '../../assets/images/logo-admin.png')) });
    await page.waitForTimeout(2500);
    const src = await page.evaluate(id => trStuTrouver(id).noeud.props.src, iid);
    const media = sql(ADMIN, 'tr_admin_theme_ressources', { p_bibliotheque: 'media', p_taille: 50 }).data.lignes.find(x => (x.contenu || {}).url === src);
    const img = await canevas().evaluate(id => (document.querySelector(`[data-trb="${id}"] img`) || {}).src, iid);
    if (!/theme-medias/.test(src || '') || !media || img !== src) throw new Error(JSON.stringify({ src, media: !!media, img })); return { src: src.slice(-48), mediatheque: true };
  }, 'vis-06-image');
  await etape(page, 'VIS07 couleurs du thème (jetons) → canevas', async () => {
    await page.evaluate(() => { trStuJeton('primary', '#0b6e4f'); }); await page.waitForTimeout(1200);
    const v = await canevas().evaluate(() => getComputedStyle(document.getElementById('trbPage')).getPropertyValue('--primary').trim() || getComputedStyle(document.body).getPropertyValue('--primary').trim());
    const d = await def(); if (d.tokens.primary !== '#0b6e4f' || !/0b6e4f/i.test(v)) throw new Error(v); return v;
  });
  await etape(page, 'VIS08 animation d’entrée et au clic sur une section', async () => {
    await page.evaluate(id => { trStuChoisir(trStuAncetreRacine(id).noeud.id); trStuFixerDirect('anim', { entree: { type: 'glisser_haut', duree: 800 }, clic: { type: 'pulsation' } }); }, T.titre); await page.waitForTimeout(1200);
    const css = await canevas().evaluate(() => document.getElementById('trbStyle').textContent);
    if (!/trb-glisser_haut|glisser-haut|trb-glisser/.test(css)) throw new Error('keyframes absents'); return 'entrée glisser_haut + clic pulsation';
  }, 'vis-08-animation');
  await etape(page, 'VIS09 section de code (HTML/CSS) insérée et rendue', async () => {
    await page.evaluate(() => { trStu.indexAjout = 3; trStuInsererCode(); }); await attendre(page, () => document.getElementById('trStuCodeZone'));
    await page.fill('#trStuCodeZone', '<div class="banc-promo"><h3>Offre du midi</h3><p>Plat + boisson : 3 000 FCFA</p></div>'); await page.evaluate(() => document.getElementById('trStuCodeZone').dispatchEvent(new Event('input')));
    await page.evaluate(() => trStuCodeOnglet('css')); await page.fill('#trStuCodeZone', '.banc-promo{background:#0b6e4f;color:#fff;padding:24px;border-radius:16px}'); await page.evaluate(() => document.getElementById('trStuCodeZone').dispatchEvent(new Event('input')));
    await page.evaluate(() => trStuCodeAppliquer()); await page.waitForTimeout(1500);
    const r = await canevas().evaluate(() => { const e = document.querySelector('.banc-promo'); return e && { texte: e.innerText, fond: getComputedStyle(e).backgroundColor }; });
    if (!r || r.fond !== 'rgb(11, 110, 79)') throw new Error(JSON.stringify(r)); T.code = await page.evaluate(() => trStu.sel); return r;
  }, 'vis-09-code');
  await etape(page, 'VIS10 enregistrement de la section de code dans la bibliothèque', async () => {
    await page.evaluate(() => { trStu.biblio.type = 'section'; trStuPanneau('composants'); }); await page.waitForTimeout(800);
    reponses.push('Promo du midi (banc)', 'Promotions');
    await page.evaluate(() => trStuEnregistrerDansBiblio('section')); await page.waitForTimeout(1500);
    const r = sql(ADMIN, 'tr_admin_theme_ressources', { p_bibliotheque: 'section', p_recherche: 'Promo du midi' }).data.lignes[0];
    if (!r || r.origine !== 'admin') throw new Error('absente'); T.ressCode = r.id; return { id: r.id, nom: r.nom };
  });
  await etape(page, 'VIS11 enregistrement du thème (validé par le serveur)', async () => {
    await page.evaluate(() => trStuEnregistrer(false)); await page.waitForTimeout(2000);
    const f = sql(ADMIN, 'tr_admin_theme_lire', { p_theme: T.visuel }).data;
    if (!f.brouillon || f.brouillon.definition.pages[0].sections.length !== 4) throw new Error('sections : ' + (f.brouillon && f.brouillon.definition.pages[0].sections.length));
    T.defVisuel = f.brouillon.definition; return `brouillon v${f.brouillon.numero}, ${f.brouillon.definition.pages[0].sections.length} sections`;
  });
  await etape(page, 'VIS12 la section enregistrée se retrouve dans un autre thème (Épure) et s’y insère', async () => {
    const ep = sql(ADMIN, 'tr_admin_theme_liste', { p_filtre: 'tous', p_recherche: 'epure' }).data.lignes[0]; T.epure = ep.id;
    await page.evaluate(id => trLabOuvrirStudio(id, 'editeur'), ep.id); await attendre(page, () => document.getElementById('trStuIframe')); await pret();
    await page.evaluate(() => { trStu.biblio.type = 'perso'; trStu.biblio.lignes = null; trStuPanneau('composants'); }); await page.waitForTimeout(1500);
    const visible = await page.evaluate(id => !!document.querySelector(`#trStuEditeur [data-trb-glisser*="${id}"]`), T.ressCode);
    await deposer({ ressource: T.ressCode }, 1, 'apres'); await page.waitForTimeout(1800);
    const r = await canevas().evaluate(() => !!document.querySelector('.banc-promo'));
    if (!visible || !r) throw new Error(JSON.stringify({ visible, r })); T.epure = ep.id; return 'trouvée dans « Mes créations » et insérée';
  }, 'vis-12-autre-theme');
  await etape(page, 'VIS13 rechargement complet du Studio', async () => {
    await page.evaluate(() => trStuEnregistrer(false)); await page.waitForTimeout(1500);
    await page.reload({ waitUntil: 'load' }); await page.waitForTimeout(2500); await page.evaluate(() => { window.confirm = () => true; });
    await attendre(page, () => typeof trAdminOpenSection === 'function' && document.querySelector('#trAdminNav')); await page.evaluate(() => trAdminOpenSection('theme-lab'));
    await page.evaluate(id => trLabOuvrirStudio(id, 'editeur'), T.visuel); await attendre(page, () => document.getElementById('trStuIframe')); await pret(); await page.waitForTimeout(1200);
    return 'Studio rechargé';
  });
  await etape(page, 'VIS14 persistance : thème identique après rechargement', async () => {
    const d = await def(); const s = JSON.stringify(d.pages), a = JSON.stringify(T.defVisuel.pages);
    const r = await canevas().evaluate(() => ({ promo: !!document.querySelector('.banc-promo'), produits: document.querySelectorAll('[data-trb-type=grille_produits] .trb-p').length, img: !!document.querySelector('[data-trb-type=image] img[src*="theme-medias"]') }));
    if (s !== a || !r.promo || !r.produits || !r.img) throw new Error(JSON.stringify(r)); return r;
  }, 'vis-14-persistance');
  await etape(page, 'VIS15 aperçu complet ordinateur puis téléphone', async () => {
    await page.evaluate(() => trStuApercuComplet()); await attendre(page, () => document.getElementById('trStuApercuCadre'));
    await page.waitForTimeout(4500);
    const f = page.frames().find(x => /tr_apercu_theme=/.test(x.url()) && !/tr_editeur=1/.test(x.url()));
    const d1 = await f.evaluate(() => ({ titre: /banc v3/.test(document.body.innerText), promo: !!document.querySelector('.banc-promo'), largeur: innerWidth }));
    await page.screenshot({ path: path.join(OUT, 'vis-15a-apercu-ordinateur.png') });
    await page.click('#trLabModale .trstu-appareil button:nth-child(3)'); await page.waitForTimeout(1500);
    const d2 = await f.evaluate(() => ({ largeur: innerWidth, debord: document.documentElement.scrollWidth - innerWidth }));
    await page.screenshot({ path: path.join(OUT, 'vis-15b-apercu-telephone.png') });
    await page.evaluate(() => trLabFermerModale());
    if (!d1.titre || !d1.promo || d2.largeur > 400 || d2.debord > 2) throw new Error(JSON.stringify({ d1, d2 })); return { ordinateur: d1, telephone: d2 };
  });

  /* ============================== MODE CODE (8) ============================== */
  const ideFrame = () => page.frames().find(f => { try { return f.parentFrame() === page.mainFrame() && f.url() === 'about:srcdoc'; } catch (e) { return false; } });
  await etape(page, 'COD01 projet de code vide', async () => {
    await page.evaluate(() => { trLab.sous.studio = 'code'; trLabNouveauTheme('code'); }); await attendre(page, () => document.getElementById('trLabNvNom'));
    await page.fill('#trLabNvNom', 'Banc Code'); await page.dispatchEvent('#trLabNvNom', 'input'); await page.click('#trLabModale .tr-admin-btn-gold');
    await attendre(page, () => document.getElementById('trIdeZone') && document.getElementById('trIdeApercu')); await page.waitForTimeout(2500);
    T.code = await page.evaluate(() => trLab.studio.themeId);
    const f = await page.evaluate(() => ({ fichier: trIde.fichier, contenu: document.getElementById('trIdeZone').value }));
    if (!/pages\/accueil\.html/.test(f.fichier) || f.contenu !== '') throw new Error(JSON.stringify(f)); return f;
  }, 'cod-01-vide');
  await etape(page, 'COD02 aucun faux site : aperçu vide', async () => {
    const r = await ideFrame().evaluate(() => ({ vide: getComputedStyle(document.getElementById('vide')).display, contenu: document.getElementById('trbPage').innerHTML.length, produits: document.querySelectorAll('.product-card,.trb-p,#tgHeader').length }));
    if (r.vide === 'none' || r.contenu || r.produits) throw new Error(JSON.stringify(r)); return r;
  });
  await etape(page, 'COD03 collage de HTML puis de CSS', async () => {
    await page.fill('#trIdeZone', '<header class="b-h"><h1>Maison Banc</h1><p id="b-p">Cuisine du marché</p></header>');
    await page.waitForTimeout(900);
    await page.evaluate(() => trIdeOuvrir('pages/accueil.css')); await attendre(page, () => trIde.fichier === 'pages/accueil.css' && document.getElementById('trIdeZone'));
    await page.fill('#trIdeZone', '.b-h{background:#1d3557;color:#f1faee;padding:40px;text-align:center}.b-h h1{font-size:48px;margin:0}'); await page.waitForTimeout(1500);
    return await page.evaluate(() => (trIde.diag.err || []).length + ' erreur(s)');
  });
  await etape(page, 'COD04 le résultat affiché correspond exactement au code', async () => {
    await page.waitForTimeout(1200);
    const r = await ideFrame().evaluate(() => { const h = document.querySelector('.b-h'); return h && { titre: h.querySelector('h1').textContent, fond: getComputedStyle(h).backgroundColor, taille: getComputedStyle(h.querySelector('h1')).fontSize, vide: getComputedStyle(document.getElementById('vide')).display }; });
    if (!r || r.fond !== 'rgb(29, 53, 87)' || r.taille !== '48px' || r.vide !== 'none') throw new Error(JSON.stringify(r)); return r;
  }, 'cod-04-rendu');
  await etape(page, 'COD05 modification du code', async () => {
    await page.fill('#trIdeZone', '.b-h{background:#e63946;color:#fff;padding:40px;text-align:center}.b-h h1{font-size:56px;margin:0}'); return 'CSS modifié';
  });
  await etape(page, 'COD06 l’aperçu se met à jour en direct', async () => {
    await page.waitForTimeout(1500);
    const r = await ideFrame().evaluate(() => { const h = document.querySelector('.b-h'); return { fond: getComputedStyle(h).backgroundColor, taille: getComputedStyle(h.querySelector('h1')).fontSize }; });
    if (r.fond !== 'rgb(230, 57, 70)' || r.taille !== '56px') throw new Error(JSON.stringify(r)); return r;
  }, 'cod-06-direct');
  await etape(page, 'COD07 enregistrement comme composant de bibliothèque', async () => {
    await page.evaluate(() => trIdeOuvrir('pages/accueil.html')); await attendre(page, () => trIde.fichier === 'pages/accueil.html');
    reponses.push('En-tête Maison Banc', 'Créé en mode code', 'En-têtes et navigation');
    await page.evaluate(() => trIdeEnregistrerComposant()); await page.waitForTimeout(2000);
    await page.evaluate(() => trIdeEnregistrer()); await page.waitForTimeout(1500);
    const r = sql(ADMIN, 'tr_admin_theme_ressources', { p_bibliotheque: 'composant', p_recherche: 'Maison Banc' }).data.lignes[0];
    if (!r) throw new Error('absent'); T.comp = r.id;
    const f = sql(ADMIN, 'tr_admin_theme_lire', { p_theme: T.code }).data; const html = JSON.stringify(f.brouillon.definition);
    if (!/Maison Banc/.test(html)) throw new Error('thème non enregistré'); return { composant: r.nom, categorie: r.categorie };
  });
  await etape(page, 'COD08 le composant apparaît dans le Mode visuel et s’y insère', async () => {
    await page.evaluate(() => trLabSous('studio', 'editeur')); await attendre(page, () => document.getElementById('trStuIframe')); await pret();
    await page.evaluate(() => { trStu.biblio.type = 'perso'; trStu.biblio.lignes = null; trStuPanneau('composants'); }); await page.waitForTimeout(1500);
    const visible = await page.evaluate(id => !!document.querySelector(`#trStuEditeur [data-trb-glisser*="${id}"]`), T.comp);
    await deposer({ ressource: T.comp }, 0, 'apres'); await page.waitForTimeout(1500);
    const n = await canevas().evaluate(() => document.querySelectorAll('.b-h').length);
    if (!visible || n < 2) throw new Error(JSON.stringify({ visible, n })); return `visible dans « Mes créations », ${n} occurrences rendues`;
  }, 'cod-08-visuel');

  /* ============================== IMPORT / EXPORT (6) ============================== */
  await etape(page, 'IE01 export : modale (thème, version, informations) puis téléchargement de l’archive', async () => {
    await page.evaluate(() => trStuEnregistrer(false)); await page.waitForTimeout(1000);
    await page.evaluate(() => trLabSous('studio', 'importexport')); await attendre(page, () => document.getElementById('trIexTheme'));
    await page.evaluate(id => trIexExporterModale(id), T.visuel); await attendre(page, () => document.getElementById('trIexGo'));
    const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 30000 }), page.click('#trIexGo')]);
    T.zip = path.join(OUT, 'export-banc-visuel.zip'); await dl.saveAs(T.zip); await page.waitForTimeout(500);
    await page.screenshot({ path: path.join(OUT, 'ie-01-export.png') });
    return { fichier: dl.suggestedFilename(), octets: fs.statSync(T.zip).size };
  });
  await etape(page, 'IE02 vérification du fichier (structure documentée, intégrité)', async () => {
    const l = execFileSync('python3', ['-c', 'import zipfile,sys,json;z=zipfile.ZipFile(sys.argv[1]);assert z.testzip() is None;n=z.namelist();m=json.loads(z.read("theme.json"));print(json.dumps({"fichiers":n,"format":m["format"],"pages":len(m["pages"]),"ressources":len(m["ressources"])}))', T.zip], { encoding: 'utf8' });
    const r = JSON.parse(l); const att = ['theme.json', 'definition.json', 'styles/theme.css', 'pages/accueil.json', 'ressources/manifeste.json', 'LISEZMOI.md'];
    if (r.format !== 'terangaresto-theme-zip' || att.some(a => !r.fichiers.includes(a)) || !r.ressources) throw new Error(l); return r;
  });
  await etape(page, 'IE03 réimport du fichier (analyse puis import)', async () => {
    await page.evaluate(() => trLabFermerModale());
    await page.setInputFiles('#trIexFichier', T.zip); await attendre(page, () => trIex.analyse && document.getElementById('trIexGoImport') || (trIex.analyse && trIex.analyse.err.length), null, 30000);
    const a = await page.evaluate(() => ({ err: trIex.analyse.err, avert: trIex.analyse.avert, infos: trIex.analyse.infos, slug: trIex.analyse.slug }));
    await page.screenshot({ path: path.join(OUT, 'ie-03-analyse.png') });
    if (a.err.length) throw new Error(JSON.stringify(a.err));
    await page.click('#trIexGoImport'); await attendre(page, () => trIex.resultat, null, 30000);
    T.importe = await page.evaluate(() => trIex.resultat.theme); await page.screenshot({ path: path.join(OUT, 'ie-03-import.png') });
    return { slug: a.slug, infos: a.infos };
  });
  const original = () => sql(ADMIN, 'tr_admin_theme_lire', { p_theme: T.visuel }).data.brouillon, copie = () => sql(ADMIN, 'tr_admin_theme_lire', { p_theme: T.importe }).data.brouillon;
  await etape(page, 'IE04 pages, images, sections et styles présents dans le thème importé', async () => {
    const c = copie().definition; const imgs = JSON.stringify(c).match(/theme-medias[^"]+/g) || [];
    const r = { pages: c.pages.length, sections: c.pages[0].sections.length, jetons: c.tokens.primary, images: imgs.length, css: (copie().css || '').length };
    if (r.sections !== 4 || r.jetons !== '#0b6e4f' || !r.images) throw new Error(JSON.stringify(r)); return r;
  });
  await etape(page, 'IE05 comparaison avec l’original : définition et CSS identiques', async () => {
    const canon = x => JSON.stringify(x, (k, v) => v && typeof v === 'object' && !Array.isArray(v) ? Object.keys(v).sort().reduce((o, c) => (o[c] = v[c], o), {}) : v);
    const o = original(), c = copie();
    if (canon(o.definition) !== canon(c.definition) || (o.css || '') !== (c.css || '')) throw new Error('différences'); return 'identiques (' + canon(o.definition).length + ' caractères)';
  });
  await etape(page, 'IE06 apparence non modifiée : rendus des deux thèmes identiques au pixel près', async () => {
    const capt = async id => {
      await page.evaluate(id => trLabV3Apercu(id), id); await attendre(page, () => document.getElementById('trV3Cadre')); await page.waitForTimeout(5000);
      const b = await page.locator('#trV3Cadre').screenshot(); await page.evaluate(() => trLabFermerModale()); return b;
    };
    const a = await capt(T.visuel), b = await capt(T.importe);
    fs.writeFileSync(path.join(OUT, 'ie-06-original.png'), a); fs.writeFileSync(path.join(OUT, 'ie-06-importe.png'), b);
    if (!a.equals(b)) throw new Error(`captures différentes (${a.length} / ${b.length} octets)`); return `captures identiques octet pour octet (${a.length} octets)`;
  });

  await etape(page, 'IE07 import d’un site statique .zip (compressé) : pages HTML/CSS/images conservées à l’identique', async () => {
    const zip = path.join(OUT, 'site-statique.zip');
    execFileSync('python3', ['-c', `import zipfile,sys
z=zipfile.ZipFile(sys.argv[1],'w',zipfile.ZIP_DEFLATED)
z.writestr('site/index.html','<!doctype html><html><head><title>Chez Awa</title><link rel="stylesheet" href="css/style.css"></head><body><section class="awa"><h1>Chez Awa</h1><img src="img/plat.png" alt="plat"><a href="carte.html">La carte</a></section></body></html>')
z.writestr('site/carte.html','<!doctype html><html><head><title>La carte</title><link rel="stylesheet" href="css/style.css"></head><body><section class="awa"><h1>Notre carte</h1></section></body></html>')
z.writestr('site/css/style.css','.awa{background:#264653;color:#e9c46a;padding:32px}.awa h1{font-size:40px}')
z.write(sys.argv[2],'site/img/plat.png')
z.close()`, zip, path.join(__dirname, '../../assets/images/logo-admin.png')]);
    await page.evaluate(() => { trIex.analyse = null; trIex.resultat = null; trLabSous('studio', 'importexport'); }); await attendre(page, () => document.getElementById('trIexFichier'));
    await page.setInputFiles('#trIexFichier', zip); await attendre(page, () => trIex.analyse && (document.getElementById('trIexGoImport') || trIex.analyse.err.length), null, 30000);
    const a = await page.evaluate(() => ({ type: trIex.analyse.type, err: trIex.analyse.err, infos: trIex.analyse.infos, pages: trIex.analyse.pages }));
    await page.screenshot({ path: path.join(OUT, 'ie-07-site-statique.png') });
    if (a.err.length) throw new Error(JSON.stringify(a.err));
    await page.click('#trIexGoImport'); await attendre(page, () => trIex.resultat, null, 30000);
    const id = await page.evaluate(() => trIex.resultat.theme), d = sql(ADMIN, 'tr_admin_theme_lire', { p_theme: id }).data.brouillon.definition;
    const n = d.pages[0].sections[0].children[0];
    if (d.pages.length !== 2 || !/theme-medias/.test(n.props.html) || !/#264653/.test(n.props.css) || !/#\/carte/.test(n.props.html)) throw new Error(JSON.stringify({ pages: d.pages.map(p => p.chemin), html: n.props.html.slice(0, 200) }));
    return { type: a.type, pages: d.pages.map(p => `${p.nom} (#/${p.chemin})`), image: 'envoyée dans le stockage des thèmes', lien: 'carte.html → #/carte' };
  });
  await etape(page, 'IE08 import d’un export .json TerangaResto (format 2) et refus d’un fichier non pris en charge', async () => {
    const ep = sql(ADMIN, 'tr_admin_theme_exporter', { p_theme: T.epure }).data; const j = path.join(OUT, 'export-epure.json'); fs.writeFileSync(j, JSON.stringify(ep));
    const wp = path.join(OUT, 'theme-wordpress.zip'); execFileSync('python3', ['-c', "import zipfile,sys\nz=zipfile.ZipFile(sys.argv[1],'w');z.writestr('mon-theme/style.css','/* Theme Name: X */');z.writestr('mon-theme/index.php','<?php get_header(); ?>');z.writestr('mon-theme/page.html','<p>x</p>');z.close()", wp]);
    await page.evaluate(() => { trIex.analyse = null; trIex.resultat = null; trLabRecharger(); }); await attendre(page, () => document.getElementById('trIexFichier'));
    await page.setInputFiles('#trIexFichier', wp); await attendre(page, () => trIex.analyse, null, 30000);
    const refus = await page.evaluate(() => trIex.analyse.err.join(' | '));
    await page.setInputFiles('#trIexFichier', j); await attendre(page, () => trIex.analyse && trIex.analyse.fichier.endsWith('.json'), null, 30000);
    const a = await page.evaluate(() => ({ type: trIex.analyse.type, err: trIex.analyse.err, pages: trIex.analyse.pages.length }));
    if (!/WordPress/.test(refus) || a.err.length || a.pages !== 3) throw new Error(JSON.stringify({ refus, a }));
    await page.click('#trIexGoImport'); await attendre(page, () => trIex.resultat, null, 30000);
    const ok = await page.evaluate(() => trIex.resultat.identique);
    if (!ok) throw new Error('définition différente'); return { wordpress: refus.slice(0, 90), json: a.type + ', 3 pages, importé à l’identique' };
  });

  /* ============================== BIBLIOTHÈQUES (7) ============================== */
  await etape(page, 'BIB01 disposition horizontale : grandes cartes en rangées', async () => {
    await page.evaluate(() => trLabPage('bibliotheque', 'accueil')); await attendre(page, () => document.querySelectorAll('.trv3-rangee').length); await page.waitForTimeout(2500);
    const r = await page.evaluate(() => [...document.querySelectorAll('.trv3-rangee')].map(x => { const t = x.querySelector('.tete').getBoundingClientRect(), b = x.querySelector('.trv3-bande').getBoundingClientRect(); return { nom: x.querySelector('strong').textContent, cote: b.left > t.right - 2 && Math.abs(b.top - t.top) < 40, nb: x.querySelector('.nb').textContent }; }));
    if (r.length < 11 || r.some(x => !x.cote)) throw new Error(JSON.stringify(r)); return r.map(x => `${x.nom} (${x.nb.replace(' →', '')})`);
  }, 'bib-01-accueil');
  await etape(page, 'BIB02 aperçus visuels réels dans les bandes', async () => {
    const r = await page.evaluate(() => ({ rendus: [...document.querySelectorAll('.trv3-bande [data-mini], .trv3-bande [data-v3-theme]')].filter(d => d.shadowRoot && d.shadowRoot.querySelector('[data-trb]')).length, images: document.querySelectorAll('.trv3-bande img').length, icones: document.querySelectorAll('.trv3-bande i').length }));
    if (r.rendus < 6) throw new Error(JSON.stringify(r)); return r;
  });
  await etape(page, 'BIB03 ressources disponibles (sections, modèles, typographies, animations, palettes, icônes)', async () => {
    const c = sql(ADMIN, 'tr_admin_theme_ressources_compteurs', {}).data.ressources; const n = k => (c[k] || {}).total || 0;
    await page.evaluate(() => trLabPage('bibliotheque', 'icones')); await attendre(page, () => document.querySelectorAll('.trv3-icones button').length > 50);
    const ico = await page.evaluate(() => document.querySelectorAll('.trv3-icones button').length);
    await page.screenshot({ path: path.join(OUT, 'bib-03-icones.png') });
    const r = { sections: n('section'), modeles: n('modele'), typographies: n('typographie'), animations: n('animation'), palettes: n('palette'), composants: n('composant'), icones: ico };
    if (r.sections < 20 || r.modeles < 10 || r.typographies < 5 || r.animations < 10 || ico < 200) throw new Error(JSON.stringify(r)); return r;
  });
  await etape(page, 'BIB04 filtres (recherche et catégorie)', async () => {
    await page.evaluate(() => trLabOuvrirBiblioV2('section')); await attendre(page, () => document.querySelectorAll('#trV3Ress article').length > 5);
    const tous = await page.evaluate(() => document.querySelectorAll('#trV3Ress article').length);
    const cat = await page.evaluate(() => [...document.querySelectorAll('.trlab-barre select[aria-label=Catégorie] option')].map(o => o.textContent).filter(Boolean)[1]);
    await page.evaluate(c => { trLab.ress.categorie = c; trLabRecharger(); }, cat); await page.waitForTimeout(1500);
    const filtre = await page.evaluate(() => document.querySelectorAll('#trV3Ress article').length);
    await page.evaluate(() => { trLab.ress.categorie = ''; trLab.ress.q = 'Bannière'; trLabRecharger(); }); await page.waitForTimeout(1500);
    const rech = await page.evaluate(() => [...document.querySelectorAll('#trV3Ress article strong')].map(x => x.textContent));
    await page.evaluate(() => { trLab.ress.q = ''; trLabRecharger(); }); await page.waitForTimeout(1200);
    if (!(filtre < tous) || !rech.length) throw new Error(JSON.stringify({ tous, filtre, rech })); return { tous, [`catégorie « ${cat} »`]: filtre, 'recherche « Bannière »': rech.length };
  }, 'bib-04-filtres');
  await etape(page, 'BIB05 sélection multiple : masquer puis réafficher dans le Studio (sans suppression)', async () => {
    const ids = await page.evaluate(() => trLab.cache.ressources.slice(0, 2).map(x => x.id));
    for (const id of ids) await page.check(`#trV3Ress article input.coche[onchange*="${id}"]`).catch(async () => { await page.evaluate(id => { trV3.sel.add(id); trLabRecharger(); }, id); });
    await attendre(page, () => document.querySelector('.trv3-lot')); await page.screenshot({ path: path.join(OUT, 'bib-05-selection.png') });
    await page.evaluate(() => trV3Lot('masquer')); await page.waitForTimeout(1500);
    const masques = sql(ADMIN, 'tr_admin_theme_ressources', { p_bibliotheque: 'section', p_taille: 200 }).data.lignes.filter(x => ids.includes(x.id) && x.masque_studio).length;
    const studio = sql(ADMIN, 'tr_admin_theme_ressources', { p_bibliotheque: 'section', p_taille: 200, p_studio: true }).data.lignes.filter(x => ids.includes(x.id)).length;
    await page.evaluate(() => trV3Lot('afficher')); await page.waitForTimeout(1500);
    const remis = sql(ADMIN, 'tr_admin_theme_ressources', { p_bibliotheque: 'section', p_taille: 200, p_studio: true }).data.lignes.filter(x => ids.includes(x.id)).length;
    if (masques !== 2 || studio !== 0 || remis !== 2) throw new Error(JSON.stringify({ masques, studio, remis })); return { masques, visiblesStudioPendant: studio, visiblesApres: remis };
  });
  await etape(page, 'BIB06 insertion de la sélection dans le Studio', async () => {
    await page.evaluate(id => trLabOuvrirStudio(id, 'editeur'), T.epure); await attendre(page, () => document.getElementById('trStuIframe')); await pret();
    const avant = await canevas().evaluate(() => document.querySelectorAll('#trbPage > [data-trb]').length);
    await page.evaluate(() => trLabOuvrirBiblioV2('section')); await attendre(page, () => document.querySelectorAll('#trV3Ress article').length > 2);
    await page.evaluate(() => { trV3.sel = new Set(trLab.cache.ressources.slice(2, 4).map(x => x.id)); trLabRecharger(); }); await attendre(page, () => document.querySelector('.trv3-lot .tr-admin-btn-gold'));
    await page.click('.trv3-lot .tr-admin-btn-gold'); await attendre(page, () => document.getElementById('trStuIframe')); await pret(); await page.waitForTimeout(2000);
    const apres = await canevas().evaluate(() => document.querySelectorAll('#trbPage > [data-trb]').length);
    if (apres !== avant + 2) throw new Error(JSON.stringify({ avant, apres })); return { avant, apres };
  }, 'bib-06-insertion');
  await etape(page, 'BIB07 bibliothèque Produits : données réelles et styles de présentation', async () => {
    await page.evaluate(() => { trLab.produits.resto = '00000000-0000-4000-8000-0000000000a1'; trLab.produits.slug = 'chez-fatou-demo'; trLabPage('bibliotheque', 'produits'); });
    await attendre(page, () => document.querySelectorAll('.trlab-ress').length > 0 && document.getElementById('trV3ProdRendu')); await page.waitForTimeout(2500);
    const noms = await page.evaluate(() => [...document.querySelectorAll('.trlab-ress strong')].map(x => x.textContent));
    const styles = {};
    for (const k of ['carte', 'premium', 'liste']) { await page.evaluate(k => { trV3.produitsStyle = k; trV3ApercuProduits(); }, k); await page.waitForTimeout(600); styles[k] = await page.evaluate(() => { const z = document.getElementById('trV3ProdRendu'); return [...z.shadowRoot.querySelectorAll('.trb-p')].map(p => p.innerText.split('\n')[0]).filter(Boolean); }); }
    await page.screenshot({ path: path.join(OUT, 'bib-07-produits.png') });
    const base = sql(ADMIN, 'tr_admin_theme_produits', { p_restaurant: '00000000-0000-4000-8000-0000000000a1' }).data.produits.map(p => p.nom);
    if (!noms.length || base.some(n => !noms.includes(n)) || !styles.carte.length) throw new Error(JSON.stringify({ noms, base, styles })); return { produits: noms, rendusParStyle: Object.fromEntries(Object.entries(styles).map(([k, v]) => [k, v.length])) };
  });

  /* ============================== CLASSEMENT, TARIFS, PARAMÈTRES ============================== */
  await etape(page, 'CLA01 classement : affichage avec aperçu en direct ; ordre ; fiches de présentation', async () => {
    await page.evaluate(() => trLabPage('classement', 'affichage')); await attendre(page, () => document.getElementById('trLabVitApercu'));
    await page.evaluate(() => trLabPage('classement', 'presentation')); await attendre(page, () => document.getElementById('trLabPresApercu') && document.getElementById('trLabPresApercu').innerHTML.length > 50);
    await page.screenshot({ path: path.join(OUT, 'cla-01-presentation.png') });
    await page.evaluate(() => trLabPage('classement', 'ordre')); await attendre(page, () => document.querySelectorAll('.trv3-h .trv3-hp').length);
    const n = await page.evaluate(() => document.querySelectorAll('.trv3-h .trv3-hp').length); await page.screenshot({ path: path.join(OUT, 'cla-01-ordre.png') }); return n + ' panneaux de mise en avant';
  });
  await etape(page, 'TAR01 tarifs et accès : panneaux horizontaux (titre, explication, état, réglage, conséquence)', async () => {
    await page.evaluate(() => trLabPage('classement', 'tarifs')); await attendre(page, () => document.querySelectorAll('.trv3-hp').length > 6);
    const r = await page.evaluate(() => [...document.querySelectorAll('.tr-admin-panel')][0].querySelectorAll('.trv3-hp').length);
    await page.screenshot({ path: path.join(OUT, 'tar-01-tarifs.png'), fullPage: true });
    if (r < 6) throw new Error(r); return r + ' panneaux de règles';
  });
  await etape(page, 'PAR01 paramètres avancés : trois groupes de panneaux ; exposition FERMÉE ; bascule effective côté serveur', async () => {
    await page.evaluate(() => trLabPage('parametres', 'general')); await attendre(page, () => document.querySelectorAll('.trv3-groupe-titre').length === 3);
    const etat0 = sql(ADMIN, 'tr_admin_theme_reglages', { p_valeurs: null }).data;
    await page.evaluate(() => trLabReglage({ consultations_autorisees: false })); await page.waitForTimeout(1200);
    const etat1 = sql(ADMIN, 'tr_admin_theme_reglages', { p_valeurs: null }).data;
    await page.evaluate(v => trLabReglage({ consultations_autorisees: v }), etat0.consultations_autorisees); await page.waitForTimeout(1200);
    await page.screenshot({ path: path.join(OUT, 'par-01-parametres.png'), fullPage: true });
    if (etat0.exposition_restaurants || etat1.consultations_autorisees !== false) throw new Error(JSON.stringify({ etat0, etat1 })); return { exposition: 'fermée', bascule: 'consultation coupée puis rétablie' };
  });
  await etape(page, 'PAR02 contenu fourni : réinstallation idempotente depuis l’interface', async () => {
    const avant = sql(ADMIN, 'tr_admin_theme_ressources_compteurs', {}).data;
    await page.evaluate(() => trLabV3InstallerFournis()); await page.waitForTimeout(6000);
    const apres = sql(ADMIN, 'tr_admin_theme_ressources_compteurs', {}).data;
    const msg = await page.evaluate(() => (document.querySelector('.tr-admin-notice, #trAdminNotice') || {}).textContent || '');
    if (JSON.stringify(avant) !== JSON.stringify(apres)) throw new Error('éléments recréés'); return msg.slice(0, 160) || 'aucun ajout';
  });
  await etape(page, 'TYP01 typographies : créer et enregistrer une paire', async () => {
    await page.evaluate(() => trLabOuvrirBiblioV2('typographie')); await attendre(page, () => document.querySelectorAll('#trV3Ress article').length);
    await page.evaluate(() => trV3NouvelleTypo()); await attendre(page, () => document.getElementById('trV3TyNom'));
    await page.fill('#trV3TyNom', 'Paire du banc'); await page.selectOption('[data-typo=fontHeading]', 'Fraunces');
    await page.screenshot({ path: path.join(OUT, 'typ-01-paire.png') });
    await page.click('#trLabModale .tr-admin-btn-gold'); await page.waitForTimeout(1500);
    const r = sql(ADMIN, 'tr_admin_theme_ressources', { p_bibliotheque: 'typographie', p_recherche: 'Paire du banc' }).data.lignes[0];
    if (!r || r.contenu.tokens.fontHeading !== 'Fraunces') throw new Error('absente'); return r.contenu.tokens;
  });
  await etape(page, 'ANI01 animations : aperçu en direct et animation personnalisée (CSS vérifié)', async () => {
    await page.evaluate(() => trLabOuvrirBiblioV2('animation')); await attendre(page, () => document.querySelectorAll('#trV3Ress article').length);
    await page.evaluate(() => trV3NouvelleAnim()); await attendre(page, () => document.getElementById('trV3AnNom'));
    await page.fill('#trV3AnNom', 'Rebond du banc'); await page.waitForTimeout(600);
    const anim = await page.evaluate(() => getComputedStyle(document.querySelector('#trV3AnScene > div')).animationName);
    await page.fill('#trV3AnCss', '@import url(https://x.test/a.css);'); await page.dispatchEvent('#trV3AnCss', 'input'); const refus = await page.evaluate(() => document.getElementById('trV3AnErr').textContent);
    await page.fill('#trV3AnCss', '@keyframes rebond-banc{0%{transform:scale(.6)}100%{transform:none}}'); await page.dispatchEvent('#trV3AnCss', 'input');
    await page.click('#trLabModale .tr-admin-btn-gold'); await page.waitForTimeout(1500);
    const r = sql(ADMIN, 'tr_admin_theme_ressources', { p_bibliotheque: 'animation', p_recherche: 'Rebond du banc' }).data.lignes[0];
    if (anim !== 'rebond-doux' || !/refus/i.test(refus) || !r) throw new Error(JSON.stringify({ anim, refus, r: !!r })); return { apercu: anim, dangereux: refus, enregistree: r.contenu.anim.entree.nom };
  });
  await etape(page, 'MOB01 téléphone : bibliothèque et Studio (accueil) sans débordement', async () => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.evaluate(() => trLabPage('bibliotheque', 'accueil')); await page.waitForTimeout(2500); const d1 = await debordement(page);
    await page.screenshot({ path: path.join(OUT, 'mob-01-bibliotheque.png') });
    await page.evaluate(() => { trLab.studio.themeId = null; trLabPage('studio', 'editeur'); }); await page.waitForTimeout(2500); const d2 = await debordement(page);
    await page.setViewportSize({ width: 1440, height: 950 });
    if (d1 > 2 || d2 > 2) throw new Error(`${d1}/${d2}`); return 'aucun débordement';
  });
  await ctx.close();

  /* ============================== RESTAURANTS : TOUJOURS RIEN ============================== */
  {
    const { ctx, page } = await contexte(browser, 'gestionnaire');
    await page.goto(`https://${HOTE}/?demo=gestionnaire&page=themes`, { waitUntil: 'load' }); await page.waitForTimeout(5000);
    await etape(page, 'G01 gestionnaire : aucune entrée Thèmes, adresse directe refusée', async () => {
      await attendre(page, () => document.querySelectorAll('#dashNav .nav-item').length > 3);
      const r = await page.evaluate(() => ({ nav: [...document.querySelectorAll('#dashNav .nav-item')].map(b => b.dataset.key).includes('themes'), section: state.dashSection, studio: typeof trIexEcran !== 'undefined' || typeof trLabV3AccueilStudio !== 'undefined' }));
      if (r.nav || r.section === 'themes' || r.studio) throw new Error(JSON.stringify(r)); return r;
    });
    await etape(page, 'G02 gestionnaire : fonctions d’administration et d’installation refusées par le serveur', async () => {
      const r = await page.evaluate(async () => { const o = {}; for (const [f, a] of [['tr_admin_theme_installer_fournis', { p_ressources: [], p_themes: [] }], ['tr_admin_theme_ressources', {}], ['tr_admin_theme_securite', {}], ['tr_theme_catalogue', { p_restaurant: RESTAURANT.id }]]) { const { error } = await supabaseClient.rpc(f, a); o[f] = error ? 'refus' : 'accepté'; } return o; });
      if (Object.entries(r).some(([f, v]) => f !== 'tr_theme_catalogue' && v !== 'refus')) throw new Error(JSON.stringify(r)); return r;
    });
    await ctx.close();
  }
  {
    const { ctx, page } = await contexte(browser, 'vitrine', true);
    await page.goto(`https://${HOTE}/?resto=chez-fatou-demo&demo=vitrine`, { waitUntil: 'load' }); await page.waitForTimeout(5000);
    await etape(page, 'P01 site public : apparence classique (aucun thème appliqué automatiquement)', async () => {
      const r = await page.evaluate(() => ({ theme: document.getElementById('view-storefront')?.classList.contains('tr-theme-actif'), produits: document.querySelectorAll('.product-card').length }));
      if (r.theme || !r.produits) throw new Error(JSON.stringify(r)); return r;
    }, 'public-01');
    await ctx.close();
  }
  await browser.close();
  fs.writeFileSync(path.join(OUT, 'journal.json'), JSON.stringify(journal, null, 1));
  for (const e of journal.etapes) console.log(`${e.ok ? 'OK    ' : 'ECHEC '} ${e.nom}${e.detail ? ' — ' + e.detail.slice(0, 260) : ''}${e.erreurs.length ? '\n        erreurs : ' + e.erreurs.join(' | ').slice(0, 600) : ''}`);
  console.log(`${journal.etapes.filter(e => e.ok).length}/${journal.etapes.length} étapes réussies ; ${journal.appels.length} appels serveur (${journal.appels.filter(a => !a.ok).length} refusés)`);
})();
