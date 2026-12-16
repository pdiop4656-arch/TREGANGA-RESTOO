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
const NOMS = {};
function preparer() {
  psql(`update public.tr_theme_reglages set laboratoire_actif=true, exposition_restaurants=true, module_actif=true, boutique_active=true, achats_autorises=true, utilisation_active=true, previsualisations_autorisees=true, consultations_autorisees=true where id=1`);
  for (const [slug, reglages] of JEU) {
    const id = psql(`select id from public.tr_themes where slug='${slug}'`); NOMS[slug] = psql(`select nom from public.tr_themes where slug='${slug}'`);
    for (const a of ['demander_validation', 'valider', 'publier', 'rendre_disponible']) sql(ADMIN, 'tr_admin_theme_action', { p_theme: id, p_action: a });
    const r = sql(ADMIN, 'tr_admin_theme_commerce', { p_theme: id, p_reglages: Object.assign({ visible_boutique: true, achat_autorise: true, utilisation_autorisee: true }, reglages) });
    if (!r.ok) throw new Error(`${slug} : ${r.message}`);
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
    await page.goto(`https://${HOTE}/?demo=gestionnaire`, { waitUntil: 'load' });
    await etape(page, `[${nom}] boutique : ouverture, cartes affichées`, async () => {
      await attendre(page, () => typeof setDashSection === 'function' && typeof RESTAURANT !== 'undefined' && RESTAURANT && RESTAURANT.id);
      await page.waitForTimeout(1500);
      await page.evaluate(() => setDashSection('themes'));
      await attendre(page, () => document.querySelectorAll('#trThListe .tr-theme-carte').length > 0, null, 20000);
      return page.evaluate(() => document.querySelectorAll('#trThListe .tr-theme-carte').length);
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
    await etape(page, `[${nom}] miniatures réelles : vrai site du thème, sans bandeau, nombre limité`, async () => {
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
  fs.writeFileSync(path.join(OUT, 'boutique_visuelle.json'), JSON.stringify(journal, null, 1));
  console.log(`${journal.etapes.filter(e => e.ok).length}/${journal.etapes.length} étapes réussies`);
})().catch(e => { console.error(e); process.exit(1); });
