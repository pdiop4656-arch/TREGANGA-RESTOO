// Banc LOCAL (base tl_ui) — Réservations de table + couverture à plusieurs photos, de bout en bout.
// Site public (anonyme) : formulaire du thème « bloc de code » et fenêtre TerangaResto -> enregistrement réel (tr_reserver).
// Gestionnaire : onglet Réservations distinct des commandes, alerte « Nouvelle réservation », traitement.
// Éditeur « Mon thème » : 3 emplacements de photos indépendants (remplacer, supprimer, 0/1/2/3 photos, ajout, ordre),
// puis publication et rendu public conservé après rechargement.
// Usage : node banc_reservations.js <dossier_sortie>
const { chromium, OUT, HOTE, ADMIN, PROPRIO, journal, sql, contexte, etape, attendre, debordement, execFileSync } = require('./banc_commun');
const psql = q => execFileSync('psql', ['-h', '/tmp/pgtl', '-p', '5499', '-U', 'postgres', '-d', 'tl_ui', '-qAt', '-v', 'ON_ERROR_STOP=1', '-c', q], { encoding: 'utf8' }).trim();
const RESTO = '00000000-0000-4000-8000-0000000000a1';
const SANS_PAGE = { waitForTimeout: async () => {} };
const J3 = new Date(Date.now() + 3 * 864e5).toISOString().slice(0, 10);
const P = n => `https://images.exemple.sn/couverture-${n}.jpg`;
const slide = (i, t) => `<article class="hero-slide ${i ? '' : 'is-active'}" data-slide="${i}" style="--slide-image:url(&quot;${P('orig' + i)}&quot;)"><div class="slide-back"><img src="${P('orig' + i)}" alt="${t}"></div><div class="slide-copy"><h1>${t}</h1><p>Texte ${i + 1}</p></div></article>`;
const HTML = `<header><a class="brand" href="#/">Maison banc</a><a class="btn" href="#resa">Réserver une table</a></header>
<section class="hero" data-slider="">${slide(0, 'L’océan à votre table')}${slide(1, 'Les saveurs du large')}${slide(2, 'Le goût des beaux jours')}
<div class="slider-controls"><button class="slider-arrow" data-prev="">←</button><div class="slider-dots"></div><button class="slider-arrow" data-next="">→</button><span class="slider-count"><b data-slide-current="">01</b> / 03</span></div></section>
<section id="resa"><h2>Réservation</h2><form class="reservation-form demo-form"><label>Votre nom<input name="name" required autocomplete="name"></label><label>Téléphone<input name="phone" required autocomplete="tel"></label>
<label>Date souhaitée<input type="date" name="date" required></label><label>Heure<select name="time" required><option value="">Choisir</option><option>12:30</option><option>20:00</option></select></label>
<label>Nombre de personnes<select name="guests" required><option value="">Sélectionner</option><option>2 personnes</option><option>4 personnes</option><option>6 personnes et plus</option></select></label>
<label>Occasion (facultatif)<input name="occasion"></label><label>Message<textarea name="message"></textarea></label><button class="button" type="submit">Envoyer une demande</button>
<p class="form-note">Formulaire de démonstration : aucune réservation n’est envoyée.</p><p class="form-feedback" role="status"></p></form></section>`;
const CSS = '.hero{position:relative;height:420px;background:#263c32;color:#fff;overflow:hidden}.hero-slide{position:absolute;inset:0;opacity:0}.hero-slide.is-active{opacity:1}.slide-back img{width:100%;height:420px;object-fit:cover}.slide-copy{position:absolute;left:30px;bottom:60px}.slider-controls{position:absolute;right:20px;bottom:20px;display:flex;gap:8px}#resa{padding:40px}';
const JS = `const $=(s,r=document)=>r.querySelector(s),$$=(s,r=document)=>Array.from(r.querySelectorAll(s));const slider=$('[data-slider]');
if(slider){const slides=$$('.hero-slide',slider),dw=$('.slider-dots',slider);let index=Math.max(0,slides.findIndex(s=>s.classList.contains('is-active')));
slides.forEach((_,i)=>{const b=document.createElement('button');b.className='slider-dot';b.addEventListener('click',()=>show(i));dw.appendChild(b)});
function show(n){index=(n+slides.length)%slides.length;slides.forEach((s,i)=>s.classList.toggle('is-active',i===index));$('[data-slide-current]',slider).textContent=String(index+1).padStart(2,'0')}
$('[data-next]',slider).addEventListener('click',()=>show(index+1));show(index);window.__nbSlides=slides.length}
$$('.demo-form').forEach(f=>f.addEventListener('submit',e=>{e.preventDefault();$('.form-feedback',f).textContent='Démo uniquement : aucune demande transmise.'}));`;
let TH;
function publier(id) { const p = sql(ADMIN, 'tr_admin_theme_publier', { p_theme: id, p_confirmation: 'je confirme que je publie' }); if (!p.ok && !/déjà/.test(p.message || '')) for (const a of ['demander_validation', 'valider', 'publier', 'rendre_disponible']) sql(ADMIN, 'tr_admin_theme_action', { p_theme: id, p_action: a }); const r = sql(ADMIN, 'tr_admin_theme_commerce', { p_theme: id, p_reglages: { type_acces: 'gratuit', visible_boutique: true, utilisation_autorisee: true } }); if (!r.ok) throw new Error(r.message); }
function preparer() {
  psql(`update public.tr_theme_reglages set laboratoire_actif=true, exposition_restaurants=true, module_actif=true, boutique_active=true, utilisation_active=true, personnalisation_active=true, previsualisations_autorisees=true, consultations_autorisees=true where id=1`);
  psql(`set session_replication_role = replica; delete from public.tr_reservations; delete from public.tr_theme_perso_versions; delete from public.tr_theme_perso_sites; delete from public.tr_theme_affectations where restaurant_id='${RESTO}'; delete from public.tr_themes where slug='resa-banc'`);
  const c = sql(ADMIN, 'tr_admin_theme_creer', { p_meta: { nom: 'Réservation banc', slug: 'resa-banc' }, p_definition: { schema: 2, tokens: {}, pages: [{ id: 'pgr', nom: 'Accueil', chemin: '', sections: [{ id: 'cdresa', type: 'code', styles: { d: {}, t: {}, m: {} }, props: { rendu: 'isole', hauteur: 900, html: HTML, css: CSS, js: JS } }] }] } });
  if (!c.ok) throw new Error('création thème : ' + c.message);
  TH = psql(`select id from public.tr_themes where slug='resa-banc'`); publier(TH);
  const u = sql(PROPRIO, 'tr_theme_utiliser', { p_restaurant: RESTO, p_theme: TH }); if (!u.ok) throw new Error('application : ' + u.message);
  // Réservations en ligne activées par le restaurant (désactivées par défaut depuis 20261223_themes_vivants).
  psql(`set session_replication_role = replica; delete from public.tr_reservation_reglages`);
  const g = sql(PROPRIO, 'tr_reservation_reglages_maj', { p_restaurant_id: RESTO, p_reglages: { actif: true, creneaux: ['12:30', '19:30', '20:00'], personnes_max: 20 } }); if (!g.ok) throw new Error('réglages : ' + g.message);
}
const lignes = () => JSON.parse(psql(`select coalesce(json_agg(r order by created_at),'[]') from public.tr_reservations r`));
(async () => {
  preparer();
  const browser = await chromium.launch();
  let { ctx, page } = await contexte(browser, 'vitrine', false);
  const cadre = () => page.frames().find(f => f.url() === 'about:srcdoc' && f.parentFrame() === page.mainFrame());
  const site = async () => {
    await page.goto(`https://${HOTE}/?demo=gestionnaire`, { waitUntil: 'load' });
    await attendre(page, () => typeof RESTAURANT !== 'undefined' && RESTAURANT && RESTAURANT.id && typeof trThemeCharger === 'function', null, 30000);
    await page.evaluate(() => { if (typeof setView === 'function') setView('storefront'); }); await page.waitForTimeout(600);
    await page.evaluate(async id => { const t = await trThemeCharger(id); trThemeEtat.theme = t; trThemeAppliquerDom(t); }, RESTO);
    const t0 = Date.now(); while (!cadre() && Date.now() - t0 < 15000) await page.waitForTimeout(200);
    await cadre().waitForFunction(() => window.__nbSlides !== undefined, null, { timeout: 15000 });
  };
  const etatCouverture = () => cadre().evaluate(() => { const s = [...document.querySelectorAll('.hero-slide')]; return { n: s.length, nb: window.__nbSlides, points: document.querySelectorAll('.slider-dot').length,
    imgs: s.map(x => { const i = x.querySelector('img'); return i && getComputedStyle(i).display !== 'none' ? i.getAttribute('src') : null; }), var: s.map(x => x.getAttribute('style') || ''),
    compte: (document.querySelector('.slider-count') || {}).textContent, commandes: getComputedStyle(document.querySelector('.slider-controls')).display, vide: document.querySelector('.hero').hasAttribute('data-tr-sans-photo'), titre: (document.querySelector('.hero-slide h1') || {}).textContent }; });

  await etape(page, 'R1 Site public : formulaire du thème préparé (mention démo remplacée), bouton « Réserver » mène au formulaire', async () => {
    await site();
    const note = await cadre().evaluate(() => document.querySelector('.form-note').textContent);
    await cadre().click('header a.btn'); await page.waitForTimeout(500);
    const fenetre = await page.evaluate(() => !!document.getElementById('trrFenetre'));
    if (/démo/i.test(note) || fenetre) throw new Error(JSON.stringify({ note, fenetre })); return note;
  }, 'rs01_formulaire');

  await etape(page, 'R2 Réservation via le formulaire du thème : enregistrée réellement, confirmation avec référence', async () => {
    const f = cadre();
    await f.fill('input[name=name]', 'Awa Ndiaye'); await f.fill('input[name=phone]', '+221 77 123 45 67'); await f.fill('input[name=date]', J3);
    await f.selectOption('select[name=time]', '20:00'); await f.selectOption('select[name=guests]', '4 personnes'); await f.fill('input[name=occasion]', 'Anniversaire'); await f.fill('textarea[name=message]', 'Table près de la fenêtre');
    await f.click('button[type=submit]');
    await f.waitForFunction(() => /référence R-/.test((document.querySelector('.tr-resa-etat') || {}).textContent || ''), null, { timeout: 10000 });
    const msg = await f.evaluate(() => ({ etat: document.querySelector('.tr-resa-etat').textContent, demo: document.querySelector('.form-feedback').textContent, nom: document.querySelector('input[name=name]').value }));
    const l = lignes();
    if (l.length !== 1 || l[0].nom !== 'Awa Ndiaye' || l[0].personnes !== 4 || l[0].heure !== '20:00' || l[0].date_souhaitee !== J3 || l[0].source !== 'theme' || l[0].statut !== 'nouvelle' || !msg.etat.includes(l[0].numero) || /Démo/.test(msg.demo) || msg.nom)
      throw new Error(JSON.stringify({ msg, l }));
    return `${l[0].numero} enregistrée (4 pers., ${J3} 20:00) ; formulaire vidé`;
  }, 'rs02_theme_ok');

  await etape(page, 'R3 Refus serveur (date passée) : message d’erreur, aucune fausse confirmation, rien d’enregistré', async () => {
    const f = cadre();
    await f.evaluate(() => { document.querySelector('input[name=date]').min = ''; });
    await f.fill('input[name=name]', 'Test Passé'); await f.fill('input[name=phone]', '770000000'); await f.fill('input[name=date]', '2020-01-01');
    await f.selectOption('select[name=time]', '12:30'); await f.selectOption('select[name=guests]', '2 personnes'); await f.click('button[type=submit]');
    await f.waitForFunction(() => /aujourd/.test((document.querySelector('.tr-resa-etat') || {}).textContent || ''), null, { timeout: 10000 });
    const t = await f.evaluate(() => document.querySelector('.tr-resa-etat').textContent);
    if (lignes().length !== 1 || /référence/.test(t)) throw new Error(t); return t;
  });

  await etape(page, 'R4 Fenêtre de réservation TerangaResto : contrôle des champs puis enregistrement réel', async () => {
    await page.evaluate(() => trOuvrirReservation()); await page.waitForSelector('#trrFenetre form');
    await page.fill('#trrNom', ''); await page.click('#trrFenetre .trr-btn');
    const err = await page.evaluate(() => document.querySelector('#trrFenetre .trr-etat').textContent);
    await page.fill('#trrDate', J3); await page.selectOption('#trrHeure', '19:30'); await page.click('[data-trr-pers="1"]'); await page.click('[data-trr-pers="1"]');
    await page.fill('#trrNom', 'Moussa Diop'); await page.fill('#trrTel', '78 765 43 21'); await page.fill('#trrMsg', 'Chaise bébé');
    await page.click('#trrFenetre .trr-btn'); await page.waitForSelector('#trrFenetre .trr-ok', { timeout: 10000 });
    const recap = await page.evaluate(() => document.querySelector('#trrFenetre .trr-ok').innerText);
    const l = lignes(), r = l[l.length - 1];
    if (!/heure|nom/i.test(err) || l.length !== 2 || r.nom !== 'Moussa Diop' || r.personnes !== 4 || r.source !== 'fenetre' || !recap.includes(r.numero)) throw new Error(JSON.stringify({ err, r, recap }));
    await page.click('#trrFenetre .trr-ok [data-trr-fermer]');
    return `contrôle « ${err} » ; ${r.numero} enregistrée`;
  }, 'rs04_fenetre');
  await ctx.close();

  ({ ctx, page } = await contexte(browser, 'gestionnaire', false)); page.on('dialog', d => d.accept());
  await page.goto(`https://${HOTE}/?demo=gestionnaire`, { waitUntil: 'load' });
  await attendre(page, () => typeof setDashSection === 'function' && typeof RESTAURANT !== 'undefined' && RESTAURANT && RESTAURANT.id && typeof trResaCharger === 'function', null, 30000);
  await page.waitForTimeout(1500);
  await etape(page, 'R5 Gestionnaire : commandes intactes + onglet « Réservations » avec les 2 demandes « Nouvelle réservation »', async () => {
    await page.evaluate(() => { RESTAURANT.notificationsEnabled = true; setDashSection('orders'); });
    await attendre(page, () => document.querySelector('.trr-onglets') && document.getElementById('ordersTableBody'), null, 10000);
    const cmd = await page.evaluate(() => ({ lignes: document.querySelectorAll('#ordersTableBody tr').length, total: DEMO_ORDERS.length }));
    await page.evaluate(() => trResaCharger(RESTAURANT.id)); await page.click('.trr-onglet:nth-child(2)');
    await attendre(page, () => document.querySelectorAll('.trr-resa').length === 2, null, 10000);
    const r = await page.evaluate(() => ({ cartes: [...document.querySelectorAll('.trr-resa')].map(c => c.innerText.replace(/\s+/g, ' ').slice(0, 160)), pastille: (document.querySelector('.trr-pastille') || {}).textContent, point: (document.getElementById('notifDot') || {}).textContent }));
    if (!cmd.total || cmd.lignes < 1 || !r.cartes.every(c => /Nouvelle réservation/.test(c)) || !r.cartes.some(c => /Awa Ndiaye/.test(c) && /4 personnes/.test(c)) || !/2 nouvelles/.test(r.pastille || '')) throw new Error(JSON.stringify({ cmd, r }));
    return `${cmd.lignes} commandes affichées ; réservations : ${r.pastille}`;
  }, 'rs05_gestionnaire');

  await etape(page, 'R6 Alerte temps réel « Nouvelle réservation » (toast + panneau de notifications), distincte des commandes', async () => {
    await page.evaluate(d => trResaArrivee({ id: '00000000-0000-4000-8000-00000000e001', restaurant_id: RESTAURANT.id, numero: 'R-TEMPS1', nom: 'Fatou Sow', telephone: '771112233', date_souhaitee: d, heure: '13:00', personnes: 3, statut: 'nouvelle', created_at: new Date().toISOString() }), J3);
    await page.waitForTimeout(400);
    const t = await page.evaluate(() => [...document.querySelectorAll('body *')].filter(e => e.children.length < 3 && /Nouvelle réservation — /.test(e.textContent || '')).map(e => e.textContent)[0] || '');
    await page.evaluate(() => toggleNotifPanel()); await page.waitForTimeout(300);
    const panneau = await page.evaluate(() => (document.getElementById('notifPanelOverlay') || {}).innerText || '');
    await page.evaluate(() => closeNotifPanel());
    if (!/Fatou Sow/.test(t) || !/Nouvelle réservation/.test(panneau) || !/Commande #/.test(panneau)) throw new Error(JSON.stringify({ t, panneau: panneau.slice(0, 200) }));
    await page.evaluate(() => { RESERVATIONS = RESERVATIONS.filter(r => r.numero !== 'R-TEMPS1'); renderDashSection('orders'); });
    return t.trim().slice(0, 90);
  }, 'rs06_alerte');

  await etape(page, 'R7 Traitement : confirmer puis marquer « client venu » (statuts enregistrés), WhatsApp pré-rempli', async () => {
    const id = lignes()[0].id;
    await page.click(`[data-resa="${id}"] .trr-oui`); await attendre(page, i => (RESERVATIONS.find(r => r.id === i) || {}).statut === 'confirmee', id, 8000);
    const s1 = lignes()[0].statut;
    await page.evaluate(() => { trResaFiltre = 'a_venir'; renderDashSection('orders'); });
    const wa = await page.evaluate(i => (document.querySelector(`[data-resa="${i}"] a[href^="https://wa.me/"]`) || {}).href || '', id);
    await page.click(`[data-resa="${id}"] .trr-oui`); await attendre(page, i => (RESERVATIONS.find(r => r.id === i) || {}).statut === 'honoree', id, 8000);
    const s2 = lignes()[0].statut;
    if (s1 !== 'confirmee' || s2 !== 'honoree' || !/221771234567/.test(wa) || !/confirm/.test(decodeURIComponent(wa))) throw new Error(JSON.stringify({ s1, s2, wa }));
    await page.evaluate(() => { trResaFiltre = 'toutes'; renderDashSection('orders'); });
    return 'nouvelle → confirmée → honorée ; message WhatsApp de confirmation prêt';
  }, 'rs07_traitement');

  await etape(page, 'R8 Retour à l’onglet Commandes : liste et détail de commande inchangés', async () => {
    await page.evaluate(() => trResaAller('commandes')); await attendre(page, () => document.querySelectorAll('#ordersTableBody tr').length > 0, null, 8000);
    await page.click('#ordersTableBody tr'); await page.waitForTimeout(400);
    const ok = await page.evaluate(() => { const o = document.getElementById('orderDetailOverlay'); return o && !o.classList.contains('hidden') && /#/.test(document.getElementById('orderDetailPanel').innerText); });
    await page.evaluate(() => closeOrderDetail());
    if (!ok) throw new Error('détail de commande non affiché'); return 'commandes et détail OK';
  });

  // ---------- Couverture à plusieurs photos : éditeur « Mon thème » ----------
  const apercu = () => page.frames().find(f => /tr_editeur=perso/.test(f.url()));
  const cadreEd = () => page.frames().find(f => f.url() === 'about:srcdoc' && f.parentFrame() && /tr_editeur=perso/.test(f.parentFrame().url()));
  const couvEd = () => cadreEd().evaluate(() => { const s = [...document.querySelectorAll('.hero-slide')]; return { n: s.length, nb: window.__nbSlides, imgs: s.map(x => { const i = x.querySelector('img'); return i && getComputedStyle(i).display !== 'none' ? i.getAttribute('src') : null; }), commandes: getComputedStyle(document.querySelector('.slider-controls')).display, compte: (document.querySelector('.slider-count') || {}).textContent, vide: document.querySelector('.hero').hasAttribute('data-tr-sans-photo') }; });
  const attendreCouv = async test => { const t0 = Date.now(); let c; while (Date.now() - t0 < 10000) { try { c = await couvEd(); if (test(c)) return c; } catch (e) {} await page.waitForTimeout(250); } throw new Error('couverture : ' + JSON.stringify(c)); };
  const action = async (act, i, u) => { await page.evaluate(([a, k, v]) => trpDiapo(a, k, v), [act, i, u]); };
  await etape(page, 'P1 Éditeur : clic sur la couverture -> « 3 emplacements » listés, chacun avec sa photo', async () => {
    await page.evaluate(() => trpOuvrir()); await attendre(page, () => trp.arbre && trp.arbre.length > 0, null, 30000);
    await page.waitForTimeout(1500);
    const t0 = Date.now(); for (;;) { try { await cadreEd().waitForFunction(() => window.__nbSlides === 3, null, { timeout: 3000 }); await page.waitForTimeout(500); await cadreEd().evaluate(() => document.querySelector('.hero-slide.is-active h1').click()); await attendre(page, () => trp.sel && trp.sel.info && trp.sel.info.diaporama, null, 3000); break; } catch (e) { if (Date.now() - t0 > 20000) throw e; await page.waitForTimeout(400); } } await attendre(page, () => trp.sel && trp.sel.info && trp.sel.info.diaporama, null, 8000);
    const r = await page.evaluate(() => ({ n: trp.sel.info.diaporama.diapos.length, items: document.querySelectorAll('.trp-diapo').length, titre: [...document.querySelectorAll('.trp-acc summary')].map(x => x.textContent).find(t => /emplacement/.test(t)) || '', srcs: trp.sel.info.diaporama.diapos.map(d => d.src) }));
    if (r.n !== 3 || r.items !== 3 || !/3 emplacements/.test(r.titre) || r.srcs[1] !== P('orig1')) throw new Error(JSON.stringify(r));
    return r.titre;
  }, 'ps01_emplacements');
  await etape(page, 'P2 Remplacer la 2e photo seule : les 1re et 3e restent identiques', async () => {
    await action('remplacer', 1, P('neuve2'));
    const c = await attendreCouv(c => c.imgs[1] === P('neuve2'));
    if (c.n !== 3 || c.imgs[0] !== P('orig0') || c.imgs[2] !== P('orig2') || c.nb !== 3) throw new Error(JSON.stringify(c)); return c.imgs.join(' | ');
  }, 'ps02_remplacer');
  await etape(page, 'P3 Supprimer la 1re photo seule : diaporama à 2 diapositives (points, compteur « / 02 »)', async () => {
    await action('retirer', 0);
    const c = await attendreCouv(c => c.n === 2);
    if (c.nb !== 2 || c.imgs[0] !== P('neuve2') || c.imgs[1] !== P('orig2') || !/\/ 02/.test(c.compte) || c.commandes === 'none') throw new Error(JSON.stringify(c)); return `2 photos, compteur « ${c.compte.trim()} »`;
  }, 'ps03_deux');
  await etape(page, 'P4 Supprimer encore une photo : couverture simple sans flèches ni défilement', async () => {
    await action('retirer', 0);
    const c = await attendreCouv(c => c.n === 1);
    if (c.nb !== 1 || c.imgs[0] !== P('orig2') || c.commandes !== 'none') throw new Error(JSON.stringify(c)); return 'une photo fixe (la 3e d’origine)';
  }, 'ps04_une');
  await etape(page, 'P5 Supprimer toutes les photos : état vide propre (aucune image, texte conservé), ajout possible', async () => {
    await action('retirer', 0);
    const c = await attendreCouv(c => c.vide);
    const vis = await cadreEd().evaluate(() => { const h = document.querySelector('.hero'); return { img: [...h.querySelectorAll('img')].filter(i => getComputedStyle(i).display !== 'none').length, h1: (h.querySelector('h1') || {}).textContent, hauteur: h.getBoundingClientRect().height }; });
    const btn = await page.evaluate(() => !!document.querySelector('.trp-diapos') && !!document.querySelector('[data-act="ajouter"]') && document.querySelectorAll('[data-act="remettre"]').length === 3);
    if (c.n !== 1 || vis.img !== 0 || !vis.h1 || vis.hauteur < 100 || !btn) throw new Error(JSON.stringify({ c, vis, btn })); return `aucune photo ; titre « ${vis.h1} » conservé`;
  }, 'ps05_vide');
  await etape(page, 'P6 Ajouter une photo puis remettre deux photos d’origine et réordonner', async () => {
    await action('ajouter', 0, P('ajout'));
    await attendreCouv(c => c.n === 1 && c.imgs[0] === P('ajout'));
    await action('remettre', 0); await attendreCouv(c => c.n === 2);
    await action('remettre', 2); await attendreCouv(c => c.n === 3);
    await action('monter', 2);
    const c = await attendreCouv(c => c.imgs[1] === P('orig2'));
    if (c.nb !== 3 || c.imgs[0] !== P('ajout') || c.imgs[2] !== P('orig0') || c.vide) throw new Error(JSON.stringify(c)); return c.imgs.join(' | ');
  }, 'ps06_ajout_ordre');
  await etape(page, 'P7 Publier la couverture personnalisée', async () => {
    await page.evaluate(() => trpPublier()); await attendre(page, () => document.getElementById('trpPublierOk'), null, 8000); await page.click('#trpPublierOk');
    await attendre(page, () => !trp.modifie && trp.publieLe, null, 8000);
    globalThis.__pub = sql(null, 'tr_theme_perso_public', { p_restaurant: RESTO }).data; return 'publié';
  }, 'ps07_publier');
  await ctx.close(); ({ ctx, page } = await contexte(browser, 'vitrine', false));
  await etape(page, 'P7b Site public rechargé : couverture conservée', async () => {
    const pub = globalThis.__pub; await site(); const c = await etatCouverture();
    if (c.n !== 3 || c.nb !== 3 || c.points !== 3 || c.imgs.join() !== [P('ajout'), P('orig2'), P('orig0')].join() || !c.var[0].includes(P('ajout')) || !JSON.stringify(pub.surcharges.code).includes('diapos')) throw new Error(JSON.stringify(c));
    return `public : ${c.imgs.length} photos, ${c.points} points ; débordement ${await debordement(page)}px`;
  }, 'ps07_public');
  await etape(page, 'P8 Site public après rechargement : la réservation fonctionne toujours avec la couverture personnalisée', async () => {
    const f = cadre();
    await f.fill('input[name=name]', 'Ibrahima Fall'); await f.fill('input[name=phone]', '76 555 44 33'); await f.fill('input[name=date]', J3);
    await f.selectOption('select[name=time]', '12:30'); await f.selectOption('select[name=guests]', '6'); await f.click('button[type=submit]');
    await f.waitForFunction(() => /référence R-/.test((document.querySelector('.tr-resa-etat') || {}).textContent || ''), null, { timeout: 10000 });
    const r = lignes().find(x => x.nom === 'Ibrahima Fall');
    // Depuis les réglages du restaurant, la liste propose 1 à N personnes (N = maximum choisi par le restaurant).
    if (!r || r.personnes !== 6) throw new Error(JSON.stringify(r)); return `${r.numero} : 6 personnes`;
  });
  await etape(SANS_PAGE, 'S Serveur : anonyme sans accès à la liste ni au traitement ; doublon (même envoi) non dupliqué', async () => {
    const a = sql(null, 'tr_reservations_liste', { p_restaurant_id: RESTO }), b = sql(null, 'tr_reservation_statut', { p_id: lignes()[0].id, p_statut: 'annulee' });
    const k = 'banc-doublon-0000000001', d = { nom: 'Double Clic', telephone: '770001122', date: J3, heure: '20:00', personnes: 2 };
    const x1 = sql(null, 'tr_reserver', { p_restaurant_id: RESTO, p_donnees: d, p_cle: k }), x2 = sql(null, 'tr_reserver', { p_restaurant_id: RESTO, p_donnees: d, p_cle: k });
    const n = lignes().filter(r => r.nom === 'Double Clic').length;
    if (a.ok || b.ok || !x1.ok || !x2.ok || x2.data.numero !== x1.data.numero || n !== 1) throw new Error(JSON.stringify({ a: a.ok, b: b.ok, x1, x2, n })); return 'refus anonymes ; 1 seule réservation pour 2 envois identiques';
  });
  await ctx.close(); await browser.close();
  psql(`set session_replication_role = replica; delete from public.tr_theme_affectations where restaurant_id='${RESTO}'; delete from public.tr_theme_perso_versions; delete from public.tr_theme_perso_sites`);
  for (const e of journal.etapes) console.log(`${e.ok ? 'OK    ' : 'ECHEC '}${e.nom} — ${e.detail}${e.erreurs && e.erreurs.length ? ' | ' + e.erreurs.join(' | ') : ''}`);
  console.log(`${journal.etapes.filter(e => e.ok).length}/${journal.etapes.length} étapes réussies`);
})().catch(e => { console.error(e); process.exit(1); });
