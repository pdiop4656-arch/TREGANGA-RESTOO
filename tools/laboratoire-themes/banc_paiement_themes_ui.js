// Banc LOCAL — parcours d'achat d'un thème payant côté gestionnaire (base tl_ui, navigateur réel).
// La page PayTech est remplacée par un retour direct (jamais de paiement réel) ; la préparation et la
// confirmation passent par les VRAIES fonctions de base (tr_theme_paiement_preparer / _finaliser).
// Vérifie : bouton « Acheter · 100 FCFA », double clic sans seconde tentative, retour navigateur sans
// confirmation (thème non activé), confirmation serveur détectée, activation proposée puis appliquée.
const { chromium, fs, path, OUT, HOTE, ADMIN, journal, sql, contexte, etape, attendre, execFileSync } = require('./banc_commun');
const psql = q => execFileSync('psql', ['-h', '/tmp/pgtl', '-p', '5499', '-U', 'postgres', '-d', 'tl_ui', '-qAt', '-v', 'ON_ERROR_STOP=1', '-c', q], { encoding: 'utf8' }).trim();
const RESTO = '00000000-0000-4000-8000-0000000000a1';
let THEME;
function preparer() {
  psql(`update public.tr_theme_reglages set laboratoire_actif=true, exposition_restaurants=true, module_actif=true, boutique_active=true, achats_autorises=true, utilisation_active=true, previsualisations_autorisees=true, consultations_autorisees=true where id=1`);
  for (const [slug, reg] of [['audace', { type_acces: 'gratuit' }], ['prestige', { type_acces: 'payant', prix_fcfa: 100 }]]) {
    const id = psql(`select id from public.tr_themes where slug='${slug}'`);
    for (const a of ['demander_validation', 'valider', 'publier', 'rendre_disponible']) sql(ADMIN, 'tr_admin_theme_action', { p_theme: id, p_action: a });
    const r = sql(ADMIN, 'tr_admin_theme_commerce', { p_theme: id, p_reglages: Object.assign({ visible_boutique: true, achat_autorise: true, utilisation_autorisee: true }, reg) });
    if (!r.ok) throw new Error(`${slug} : ${r.message}`);
    if (slug === 'prestige') THEME = id;
  }
  psql(`delete from public.tr_theme_affectations where restaurant_id='${RESTO}'`);
  psql(`insert into public.tr_theme_affectations (restaurant_id, theme_id, version_id, acces) select '${RESTO}', id, version_publiee_id, 'gratuit' from public.tr_themes where slug='audace'`);
}
// Remplace l'appel à la fonction Edge par : vraie préparation en base + « page PayTech » = retour immédiat.
const bouchon = () => {
  window.__appelsPaiement = 0;
  window.trThPaiementDemarrer = async (corps) => { const o = { body: corps };
    window.__appelsPaiement++;
    await new Promise(r => setTimeout(r, 400));
    const { data, error } = await supabaseClient.rpc('tr_theme_paiement_preparer', { p_restaurant: o.body.restaurant_id, p_theme: o.body.theme_id });
    if (error) return { data: null, error: { context: { json: async () => ({ error: error.message }) } } };
    const u = `${location.origin}/?demo=gestionnaire&page=themes&tr_paiement_theme=retour&theme=${o.body.theme_id}&restaurant=${o.body.restaurant_id}&issue=succes`;
    return { data: data.deja_achete ? { etat: 'deja_achete' } : { etat: 'redirection', redirect_url: u, ref: data.ref_commande }, error: null };
  };
};
(async () => {
  preparer();
  const browser = await chromium.launch();
  const { ctx, page } = await contexte(browser, 'gestionnaire', false);
  const dialogues = [];
  page.on('dialog', d => { dialogues.push(d.message().split('\n')[0]); void d.accept(); });
  await page.goto(`https://${HOTE}/?demo=gestionnaire`, { waitUntil: 'load' });
  await etape(page, 'Boutique : bouton « Acheter · 100 FCFA » sur le thème payant', async () => {
    await attendre(page, () => typeof setDashSection === 'function' && typeof RESTAURANT !== 'undefined' && RESTAURANT && RESTAURANT.id);
    await page.waitForTimeout(1200);
    await page.evaluate(() => setDashSection('themes'));
    await attendre(page, () => document.querySelectorAll('#trThListe .tr-theme-carte').length > 0, null, 20000);
    const b = await page.evaluate(id => { const c = [...document.querySelectorAll('.trth-ajouter')].find(x => (x.getAttribute('onclick') || '').includes(id)); return c && c.textContent.trim(); }, THEME);
    if (!/^Acheter · 100 FCFA$/.test(b || '')) throw new Error(String(b));
    return b;
  }, 'paiement_1_boutique');
  await etape(page, 'Double clic sur « Acheter » : une seule demande, une seule tentative en base, redirection vers le paiement', async () => {
    await page.evaluate(bouchon);
    const nav = page.waitForURL(/tr_paiement_theme=retour/, { timeout: 15000 });
    await page.evaluate(id => { const c = [...document.querySelectorAll('.trth-ajouter')].find(x => (x.getAttribute('onclick') || '').includes(id)); c.click(); c.click(); }, THEME);
    try { await nav; } catch (e) { const dbg = await page.evaluate(() => ({ appels: window.__appelsPaiement, toast: [...document.querySelectorAll('.toast,#toast,[class*=toast]')].map(x => x.textContent.trim()).join(' | ').slice(0, 300) })); throw new Error(JSON.stringify(dbg)); }
    const n = psql(`select count(*) from public.tr_theme_paiements where theme_id='${THEME}'`);
    if (n !== '1') throw new Error(`${n} tentatives`);
    return `tentatives : ${n}`;
  });
  await etape(page, 'Retour navigateur sans confirmation PayTech : thème NON activé, état « en attente »', async () => {
    await page.waitForTimeout(4000);
    const actif = psql(`select theme_id from public.tr_theme_affectations where restaurant_id='${RESTO}'`);
    const etat = psql(`select statut from public.tr_theme_achats where theme_id='${THEME}' and restaurant_id='${RESTO}' order by cree_le desc limit 1`);
    if (actif === THEME || etat !== 'en_attente') throw new Error(`${actif} ${etat}`);
    return `achat ${etat}, thème actif inchangé`;
  }, 'paiement_2_retour_attente');
  await etape(page, 'Confirmation serveur (IPN simulée) : détectée par la page, activation proposée puis appliquée', async () => {
    const ref = psql(`select ref_commande from public.tr_theme_paiements where theme_id='${THEME}'`);
    psql(`select public.tr_theme_paiement_demande('${ref}', 'envoye', 'tok', 'https://paytech.sn/payment/checkout/tok', null)`);
    psql(`select public.tr_theme_paiement_finaliser('${ref}', 'sale_complete', 100)`);
    for (let i = 0; i < 30 && psql(`select coalesce((select theme_id::text from public.tr_theme_affectations where restaurant_id='${RESTO}'), '')`) !== THEME; i++) await page.waitForTimeout(500);
    const actif = psql(`select theme_id || ':' || acces from public.tr_theme_affectations where restaurant_id='${RESTO}'`);
    if (actif !== `${THEME}:achete`) throw new Error(`${actif} | dialogues : ${dialogues.join(' / ')}`);
    return `appliqué (${actif.split(':')[1]}) — dialogues : ${dialogues.join(' / ')}`;
  }, 'paiement_3_confirme');
  await etape(page, 'Thème acheté : plus de bouton d\'achat (aucune double facturation possible)', async () => {
    await page.evaluate(() => trThAller('catalogue')); await page.waitForTimeout(800);
    const b = await page.evaluate(id => { const c = [...document.querySelectorAll('.trth-ajouter')].find(x => (x.getAttribute('onclick') || '').includes(id)); return c && c.textContent.trim(); }, THEME);
    if (/Acheter|Finaliser/.test(b || '')) throw new Error(b);
    return b;
  });
  await ctx.close(); await browser.close();
  psql(`delete from public.tr_theme_affectations where restaurant_id='${RESTO}'`);
  for (const e of journal.etapes) console.log(`${e.ok ? 'OK    ' : 'ECHEC '}${e.nom} — ${e.detail}${e.erreurs.length ? ' | ' + e.erreurs.join(' | ') : ''}`);
  console.log(`${journal.etapes.filter(e => e.ok).length}/${journal.etapes.length} étapes réussies`);
})().catch(e => { console.error(e); process.exit(1); });
