// Banc LOCAL du lot 3 — boutique de thèmes visuelle côté gestionnaire.
// Vérifie : filtres en pastilles (plus de grandes rubriques), contenu complet de chaque carte (nom, image réelle
// ou miniature réelle, catégorie, accès, prix FCFA, formules, état pour CE restaurant, badges), miniatures
// réelles chargées à la demande et limitées, aucun débordement horizontal, téléphone / tablette / ordinateur.
// Base PostgreSQL locale (tl_ui) uniquement. Usage : node banc_boutique_visuelle.js <dossier_sortie>
const { chromium, fs, path, OUT, HOTE, ADMIN, journal, sql, contexte, etape, attendre, debordement, execFileSync } = require('./banc_commun');
const psql = q => execFileSync('psql', ['-h', '/tmp/pgtl', '-p', '5499', '-U', 'postgres', '-d', 'tl_ui', '-qAt', '-v', 'ON_ERROR_STOP=1', '-c', q], { encoding: 'utf8' }).trim();
const RESTO = '00000000-0000-4000-8000-0000000000a1';
// Jeu d'essai : chaque cas d'accès et de mise en avant est représenté.
const JEU = [
  ['audace', { type_acces: 'gratuit', mis_en_avant: true, position: 1 }, 'Actif sur votre site'],
  ['epure', { type_acces: 'gratuit', nouveaute: true, position: 2 }, 'Disponible pour vous'],
  ['prestige', { type_acces: 'payant', prix_fcfa: 15000, populaire: true, position: 3 }, 'À acheter'],
  ['elegance', { type_acces: 'payant', prix_fcfa: 20000, promo_prix_fcfa: 12000, position: 4 }, 'À acheter'],
  ['neo', { type_acces: 'abonnement', formules_incluses: ['pro'], position: 5 }, 'Inclus dans votre formule'],
  ['gazette', { type_acces: 'gratuit', formules_autorisees: ['starter'], position: 6 }, 'Proposé pour : Starter'],
  ['ker-cafe', { type_acces: 'gratuit', collections: ['Cafés'], position: 7 }, 'Disponible pour vous'],
  ['baobab-nuit', { type_acces: 'gratuit', position: 8 }, 'Disponible pour vous']
];
const NOMS = {}, MESURES = [];
const CAPTURES = process.env.BANC_CAPTURES || '';   // dossier d'images générées par tools/captures/generer.js --local
const STOCK = 'https://nkbvzfdnhsyyjrwwtjfc.supabase.co/storage/v1/object/public/theme-medias/captures/banc/';
function preparer() {
  execFileSync('psql', ['-h', '/tmp/pgtl', '-p', '5499', '-U', 'postgres', '-d', 'tl_ui', '-qAt', '-f', require('path').join(__dirname, '../../supabase/migrations-appliquees/2026-12-16/20261216_captures_themes.sql')], { encoding: 'utf8' });
  psql(`update public.tr_theme_versions set captures = null`);
  psql(`update public.tr_theme_reglages set laboratoire_actif=true, exposition_restaurants=true, module_actif=true, boutique_active=true, achats_autorises=true, utilisation_active=true, previsualisations_autorisees=true, consultations_autorisees=true where id=1`);
  for (const [slug, reglages] of JEU) {
    const id = psql(`select id from public.tr_themes where slug='${slug}'`); NOMS[slug] = psql(`select nom from public.tr_themes where slug='${slug}'`);
    for (const a of ['demander_validation', 'valider', 'publier', 'rendre_disponible']) sql(ADMIN, 'tr_admin_theme_action', { p_theme: id, p_action: a });
    const r = sql(ADMIN, 'tr_admin_theme_commerce', { p_theme: id, p_reglages: Object.assign({ visible_boutique: true, achat_autorise: true, utilisation_autorisee: true }, reglages) });
    if (!r.ok) throw new Error(`${slug} : ${r.message}`);
  }
  if (CAPTURES) for (const [slug] of JEU) {
    const vid = psql(`select version_publiee_id from public.tr_themes where slug='${slug}'`);
    const f = n => `${STOCK}${vid}-${n}.webp`;
    if (fs.existsSync(path.join(CAPTURES, `${vid}-d800.webp`)))
      psql(`update public.tr_theme_versions set captures = '${JSON.stringify({ fichiers: { d480: f('d480'), d800: f('d800'), d1280: f('d1280'), m360: f('m360'), m720: f('m720') }, empreinte: '', moteur: 'banc', le: new Date().toISOString() })}'::jsonb where id = ${vid}`);
  }
  psql(`delete from public.tr_theme_affectations where restaurant_id='${RESTO}'`);
  psql(`insert into public.tr_theme_affectations (restaurant_id, theme_id, version_id, acces) select '${RESTO}', id, version_publiee_id, 'gratuit' from public.tr_themes where slug='audace'`);
}
const APPAREILS = [['telephone', { width: 390, height: 844 }], ['tablette', { width: 834, height: 1112 }], ['ordinateur', { width: 1440, height: 950 }]];
(async () => {
  preparer();
  const browser = await chromium.launch();
  for (const [nom, vp] of APPAREILS) {
    const { ctx, page } = await contexte(browser, 'gestionnaire', nom === 'telephone');
    await page.setViewportSize(vp);
    if (CAPTURES) await ctx.route('**/storage/v1/object/public/theme-medias/captures/banc/**', r => { const n = r.request().url().split('/').pop(); const f = path.join(CAPTURES, n);
      return fs.existsSync(f) ? r.fulfill({ status: 200, contentType: 'image/webp', headers: { 'cache-control': 'public, max-age=31536000' }, body: fs.readFileSync(f) }) : r.fulfill({ status: 404, body: '' }); });
    await page.goto(`https://${HOTE}/?demo=gestionnaire`, { waitUntil: 'load' });
    await etape(page, `[${nom}] boutique : ouverture, cartes affichées`, async () => {
      await attendre(page, () => typeof setDashSection === 'function' && typeof RESTAURANT !== 'undefined' && RESTAURANT && RESTAURANT.id);
      await page.waitForTimeout(1500);
      const t0 = Date.now();
      await page.evaluate(() => setDashSection('themes'));
      await attendre(page, () => document.querySelectorAll('#trThListe .tr-theme-carte').length > 0, null, 20000);
      const tCartes = Date.now() - t0;
      // Première vraie image visible : capture pré-générée chargée, ou à défaut miniature réelle prête.
      await attendre(page, () => [...document.querySelectorAll('img[data-tr-capture]')].some(i => i.complete && i.naturalWidth > 0) || !!document.querySelector('[data-tr-miniature-etat="pret"]'), null, 45000);
      const tImage = Date.now() - t0;
      const r = await page.evaluate(() => ({ cartes: document.querySelectorAll('#trThListe .tr-theme-carte').length, captures: document.querySelectorAll('#trThListe img[data-tr-capture]').length,
        prioritaires: [...document.querySelectorAll('#trThListe img[data-tr-capture][fetchpriority="high"]')].length }));
      MESURES.push({ appareil: nom, mode: CAPTURES ? 'captures' : 'miniatures', cartes_ms: tCartes, premiere_image_ms: tImage, ...r });
      return `${r.cartes} cartes en ${tCartes} ms, première vraie image en ${tImage} ms (${r.captures} images pré-générées, ${r.prioritaires} prioritaires)`;
    }, `boutique_${nom}_haut`);
    await etape(page, `[${nom}] filtres en pastilles, aucune grande rubrique`, async () => {
      const r = await page.evaluate(() => ({ rubriques: document.querySelectorAll('.trth-rubrique').length,
        puces: [...document.querySelectorAll('.trth-puce')].map(b => b.textContent.trim()), compte: (document.querySelector('.trth-compte') || {}).textContent }));
      const attendues = ['Tous', 'Disponibles pour moi', 'Gratuits', 'Payants', 'Inclus dans une formule', 'En promotion', 'À la une', 'Nouveautés', 'Populaires', 'Cafés'];
      const manque = attendues.filter(a => !r.puces.some(p => p.startsWith(a)));
      if (r.rubriques || manque.length || !/^8 thèmes$/.test(r.compte || '')) throw new Error(JSON.stringify({ r, manque }));
      return `${r.puces.length} pastilles, ${r.compte}`;
    });
    await etape(page, `[${nom}] chaque carte : nom, image, catégorie/état, prix ou accès, badges`, async () => {
      const cartes = await page.evaluate(() => [...document.querySelectorAll('#trThListe .tr-theme-carte:not([hidden])')].map(c => ({
        nom: (c.querySelector('strong') || {}).textContent, image: !!c.querySelector('img,[data-tr-miniature],.tr-theme-vignette'),
        etat: (c.querySelector('.trth-infos .trth-etat') || {}).textContent, texte: c.innerText, pastilles: [...c.querySelectorAll('.trth-pastille')].map(p => p.textContent) })));
      const erreurs = [];
      for (const [slug, reglages, etat] of JEU) {
        const c = cartes.find(x => x.nom === NOMS[slug]);
        if (!c) continue;   // carte au-delà de « Voir plus » sur petit écran
        if (!c.image) erreurs.push(`${slug} sans image`);
        if (c.etat !== etat) erreurs.push(`${slug} état « ${c.etat} » au lieu de « ${etat} »`);
        const prix = reglages.type_acces === 'gratuit' ? 'Gratuit' : reglages.type_acces === 'abonnement' ? 'Inclus avec Premium' : (reglages.promo_prix_fcfa || reglages.prix_fcfa).toLocaleString('fr-FR').replace(/\s/g, ' ') + ' FCFA';
        if (!c.texte.replace(/\s/g, ' ').includes(prix.replace(/\s/g, ' '))) erreurs.push(`${slug} : prix « ${prix} » absent`);
        if (reglages.mis_en_avant && !c.pastilles.includes('À la une')) erreurs.push(`${slug} sans badge À la une`);
        if (reglages.promo_prix_fcfa && !c.pastilles.includes('Promotion')) erreurs.push(`${slug} sans badge Promotion`);
      }
      if (erreurs.length) throw new Error(erreurs.join(' ; '));
      return `${cartes.length} cartes vérifiées`;
    });
    if (!CAPTURES) await etape(page, `[${nom}] miniatures réelles : vrai site du thème, sans bandeau, nombre limité`, async () => {
      await attendre(page, () => document.querySelectorAll('[data-tr-miniature-etat="pret"]').length >= 1, null, 40000);
      await page.waitForTimeout(1500);
      const r = await page.evaluate(() => {
        const prets = [...document.querySelectorAll('[data-tr-miniature-etat="pret"]')];
        return { prets: prets.length, cadres: document.querySelectorAll('iframe.tr-theme-mini-cadre').length, echecs: document.querySelectorAll('[data-tr-miniature-etat="echec"]').length,
          details: prets.map(b => { const f = b.querySelector('iframe'), d = f && f.contentDocument, sf = d && d.getElementById('view-storefront'), band = d && d.getElementById('trThemeBandeauApercu');
            return { theme: !!(sf && sf.classList.contains('tr-theme-actif')), bandeau: !!(band && getComputedStyle(band).display !== 'none'), opacite: f && getComputedStyle(f).opacity, largeur: f && f.getBoundingClientRect().width, cadre: b.getBoundingClientRect().width }; }) };
      });
      const lim = nom === 'telephone' ? 3 : 6;
      const ko = r.details.filter(x => !x.theme || x.bandeau || x.opacite !== '1' || Math.abs(x.largeur - x.cadre) > 2);
      if (ko.length || r.cadres > lim || r.echecs) throw new Error(JSON.stringify(r));
      return `${r.prets} miniature(s) prête(s), ${r.cadres} cadre(s) vivant(s) (limite ${lim})`;
    }, `boutique_${nom}_miniatures`);
    await etape(page, `[${nom}] pastille « Gratuits » puis « Tous »`, async () => {
      await page.click('.trth-puce[data-v="gratuit"]'); await page.waitForTimeout(500);
      const n1 = await page.evaluate(() => document.querySelector('.trth-compte').textContent);
      await page.click('.trth-puce:not([data-v])'); await page.waitForTimeout(500);
      const n2 = await page.evaluate(() => document.querySelector('.trth-compte').textContent);
      if (n1 !== '5 thèmes' || n2 !== '8 thèmes') throw new Error(`${n1} / ${n2}`);
      return `${n1} → ${n2}`;
    });
    await etape(page, `[${nom}] deux actions par carte, thème actif en tête, aucun clic ambigu`, async () => {
      const r = await page.evaluate(() => [...document.querySelectorAll('#trThListe .tr-theme-carte')].map(c => ({ nom: (c.querySelector('strong') || {}).textContent,
        boutons: [...c.querySelectorAll('button')].map(b => b.textContent.trim()), marque: c.classList.contains('tr-theme-carte-marquee') })));
      const premier = r[0], erreurs = [];
      if (!premier || premier.nom !== NOMS.audace || !premier.marque || premier.boutons.join('|') !== 'Voir le thème|Personnaliser') erreurs.push('actif : ' + JSON.stringify(premier));
      r.slice(1).forEach(c => { if (c.boutons.length !== 2 || c.boutons[0] !== 'Voir le thème' || !/^(Ajouter|Acheter|Activer)/.test(c.boutons[1])) erreurs.push(JSON.stringify(c)); });
      await page.click('#trThListe .tr-theme-carte:nth-child(2) img, #trThListe .tr-theme-carte:nth-child(2) .tr-theme-vignette', { force: true }).catch(() => {});
      await page.click('#trThListe .tr-theme-carte:nth-child(2) p', { force: true }).catch(() => {});
      await page.waitForTimeout(400);
      const vue = await page.evaluate(() => trThemesG.vue);
      if (vue !== 'catalogue') erreurs.push('clic hors bouton : vue ' + vue);
      if (erreurs.length) throw new Error(erreurs.join(' ; '));
      return `${r.length} cartes : « Voir le thème » + « Ajouter » ; ${premier.nom} en tête avec « Personnaliser »`;
    });
    await etape(page, `[${nom}] « Voir le thème » : présentation complète en grand, retour au catalogue`, async () => {
      await page.evaluate(n => { const c = [...document.querySelectorAll('#trThListe .tr-theme-carte')].find(x => (x.querySelector('strong') || {}).textContent === n); c.querySelector('.trth-voir').click(); }, NOMS.prestige);
      await attendre(page, () => { const f = document.getElementById('trThIframe'); return f && f.classList.contains('pret'); }, null, 30000);
      await page.waitForTimeout(600);
      const r = await page.evaluate(() => { const f = document.getElementById('trThIframe'), sc = document.getElementById('trThPresScene'), d = f.contentDocument;
        return { largeur_rendu: parseInt(f.style.width, 10), scene: Math.round(sc.getBoundingClientRect().width), hauteur: Math.round(sc.getBoundingClientRect().height),
          visible: Math.round(f.getBoundingClientRect().width), theme: !!d.querySelector('#view-storefront.tr-theme-actif'), pied: !!d.querySelector('footer'), boutons: [...document.querySelectorAll('.trth-pres-barre button')].map(b => b.textContent.trim()) }; });
      const attendu = nom === 'telephone' ? 390 : nom === 'tablette' ? 820 : 1280;
      if (!r.theme || r.largeur_rendu !== attendu || r.visible > r.scene + 2 || r.hauteur < 440 || !r.boutons.some(b => /Retour au catalogue/.test(b)) || !r.boutons.some(b => /^(Ajouter|Acheter|Activer)/.test(b))) throw new Error(JSON.stringify(r));
      await page.screenshot({ path: path.join(OUT, `presentation_${nom}.png`) });
      await page.click('.trth-pres-barre button:first-child'); await page.waitForTimeout(500);
      const vue = await page.evaluate(() => trThemesG.vue);
      if (vue !== 'catalogue') throw new Error('retour : ' + vue);
      return `site rendu à ${r.largeur_rendu} px, affiché sur ${r.visible} px × ${r.hauteur} px, retour au catalogue OK`;
    });
    await etape(page, `[${nom}] « Ajouter » selon les droits : formule, achat, activation`, async () => {
      const clic = n => page.evaluate(n => { const c = [...document.querySelectorAll('#trThListe .tr-theme-carte')].find(x => (x.querySelector('strong') || {}).textContent === n); c.querySelector('.trth-ajouter').click(); }, n);
      const toasts = []; await page.exposeFunction('__trToast', m => toasts.push(m)).catch(() => {});
      await page.evaluate(() => { const o = window.toast; window.toast = function (m) { try { window.__trToast(String(m)); } catch (e) {} return o && o.apply(this, arguments); }; });
      await clic(NOMS.gazette); await page.waitForTimeout(300);
      // Paiement PayTech : la vraie préparation en base est appelée ; la page PayTech n'est pas ouverte (réponse « incertain »).
      await page.evaluate(() => { window.trThPaiementDemarrer = async c => { const { error } = await supabaseClient.rpc('tr_theme_paiement_preparer', { p_restaurant: c.restaurant_id, p_theme: c.theme_id }); return { data: error ? { error: error.message } : { etat: 'incertain', error: 'PayTech simulé (banc)' }, error: null }; }; });
      const dialogues = []; page.on('dialog', dl => { dialogues.push(dl.message()); dl.accept(); });
      await clic(NOMS.prestige); await page.waitForTimeout(1500);
      await clic(NOMS.epure); await page.waitForTimeout(2500);
      const actif = await page.evaluate(() => (trThemesG.donnees.actuel || {}).nom);
      const attente = psql(`select count(*) from public.tr_theme_achats a join public.tr_themes t on t.id=a.theme_id where t.slug='prestige' and a.restaurant_id='${RESTO}' and a.statut='en_attente'`);
      if (!toasts.some(m => /Starter/.test(m)) || !dialogues.some(m => /Acheter le thème/.test(m)) || !dialogues.some(m => /Appliquer le thème/.test(m)) || actif !== NOMS.epure || attente !== '1') throw new Error(JSON.stringify({ toasts, dialogues, actif, attente }));
      page.removeAllListeners('dialog');
      // remise en place pour l'appareil suivant
      psql(`set session_replication_role = replica; delete from public.tr_theme_paiements where restaurant_id='${RESTO}'; delete from public.tr_theme_achats where restaurant_id='${RESTO}'`);   // base locale jetable uniquement
      psql(`update public.tr_theme_affectations set theme_id=(select id from public.tr_themes where slug='audace'), version_id=(select version_publiee_id from public.tr_themes where slug='audace') where restaurant_id='${RESTO}'`);
      await page.evaluate(() => { trThemesG.vue = 'catalogue'; return trThCharger(); }); await page.waitForTimeout(1200);
      return `formule → message « Starter » ; payant → paiement PayTech préparé (achat en attente, aucun droit) ; gratuit → « ${actif} » activé après confirmation`;
    });
    await etape(page, `[${nom}] recherche et défilement jusqu'en bas, sans débordement`, async () => {
      await page.fill('.trth-filtres input[type=search]', 'presti'); await page.waitForTimeout(400);
      const n = await page.evaluate(() => document.querySelector('.trth-compte').textContent);
      await page.fill('.trth-filtres input[type=search]', ''); await page.waitForTimeout(400);
      await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight)); await page.waitForTimeout(2500);
      const d = await debordement(page);
      if (n !== '1 thème' || d > 0) throw new Error(`${n}, débordement ${d}px`);
      return `${n}, débordement ${d}px`;
    }, `boutique_${nom}_bas`);
    await ctx.close();
  }
  await browser.close();
  psql(`delete from public.tr_theme_affectations where restaurant_id='${RESTO}'`);
  for (const e of journal.etapes) console.log(`${e.ok ? 'OK    ' : 'ECHEC '}${e.nom} — ${e.detail}${e.erreurs.length ? ' | ' + e.erreurs.join(' | ') : ''}`);
  fs.writeFileSync(path.join(OUT, `boutique_visuelle${CAPTURES ? '_captures' : ''}.json`), JSON.stringify({ journal, MESURES }, null, 1));
  console.log('Mesures : ' + JSON.stringify(MESURES));
  console.log(`${journal.etapes.filter(e => e.ok).length}/${journal.etapes.length} étapes réussies`);
})().catch(e => { console.error(e); process.exit(1); });
