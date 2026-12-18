// Banc LOCAL — présence des restaurants (administration). Données réelles de la base locale tl_ui.
const { chromium, path, OUT, HOTE, ADMIN, PROPRIO, journal, sql, contexte, etape, attendre, execFileSync } = require('./banc_commun');
const psql = q => execFileSync('psql', ['-h', '/tmp/pgtl', '-p', '5499', '-U', 'postgres', '-d', 'tl_ui', '-qAt', '-v', 'ON_ERROR_STOP=1', '-c', q], { encoding: 'utf8' }).trim();
const A = '00000000-0000-4000-8000-0000000000a1', R = n => `00000000-0000-4000-8000-0000000000c${n}`;
const SANS = { waitForTimeout: async () => {} };
(async () => {
  psql(`delete from public.tr_presence_gestionnaires`);
  for (const n of [1, 2, 3, 4]) psql(`insert into public.restaurants (id, name, slug, owner_id) values ('${R(n)}', 'Resto ${n}', 'resto-${n}', '00000000-0000-0000-0000-0000000${n}c0c0') on conflict do nothing`);
  // Présences réelles : A via la vraie fonction de battement ; autres via lignes horodatées (7 min, 2 h, 5 j) ; R4 jamais connecté.
  const sig = sql(PROPRIO, 'tr_presence_signal', { p_restaurant: A, p_page: 'dashboard' });
  psql(`insert into public.tr_presence_gestionnaires (user_id, restaurant_id, dernier_signal_le) values
    ('00000000-0000-0000-0000-0000000001aa', '${R(1)}', now() - interval '7 minutes 10 seconds'),
    ('00000000-0000-0000-0000-0000000002aa', '${R(2)}', now() - interval '2 hours 5 minutes'),
    ('00000000-0000-0000-0000-0000000003aa', '${R(3)}', now() - interval '5 days 1 hour')`);
  await etape(SANS, 'Battement : signal réel enregistré, rafale ignorée (20 s), anonyme refusé', async () => {
    const bis = sql(PROPRIO, 'tr_presence_signal', { p_restaurant: A, p_page: 'dashboard' });
    psql(`update public.tr_presence_gestionnaires set dernier_signal_le = now() - interval '25 seconds' where restaurant_id='${A}'`);
    const ter = sql(PROPRIO, 'tr_presence_signal', { p_restaurant: A, p_page: 'dashboard' });
    const age = Number(psql(`select extract(epoch from now() - dernier_signal_le)::int from public.tr_presence_gestionnaires where restaurant_id='${A}'`));
    const anon = sql(null, 'tr_presence_signal', { p_restaurant: A });
    const gerant = sql(PROPRIO, 'tr_admin_presence_restaurants', { p_restaurants: [A] });
    if (!sig.ok || !bis.data.ignore || ter.data.ignore || age > 2 || anon.ok || gerant.ok) throw new Error(JSON.stringify({ sig, bis: bis.data, ter: ter.data, age, anon: anon.ok, gerant: gerant.ok }));
    return 'signal, anti-rafale, nouveau signal après 25 s ; anonyme et gestionnaire refusés pour la lecture admin';
  });
  const browser = await chromium.launch();
  const { ctx, page } = await contexte(browser, 'admin', false);
  await page.goto(`https://${HOTE}/?demo=admin&admin=1`, { waitUntil: 'load' });
  await attendre(page, () => typeof trAdminRenderRestaurants === 'function' && typeof trPresenceListe === 'function' && document.getElementById('trAdminContent'), null, 30000);
  await page.waitForTimeout(2500);
  const rows = [A, R(1), R(2), R(3), R(4)].map((id, i) => ({ id, name: i ? `Resto ${i}` : 'Mon restaurant', slug: 's' + i, owner_email: 'x@exemple.sn', created_at: '2026-12-01', plan: 'free', subscription_status: 'trialing' }));
  await etape(page, 'Liste : point vert uniquement pour le restaurant réellement en ligne', async () => {
    await page.evaluate(r => trAdminRenderRestaurants({ rows: r, total: r.length, page: 1, pageSize: 20 }, 'restaurants', {}), rows);
    await attendre(page, () => document.querySelectorAll('.tr-pres-point').length === 5 && document.querySelector('.tr-pres-point').title !== 'Hors ligne', null, 8000);
    const r = await page.evaluate(() => [...document.querySelectorAll('.tr-pres-point')].map(p => (p.classList.contains('en-ligne') ? 'VERT ' : 'gris ') + p.title));
    if (!r[0].startsWith('VERT') || r.slice(1).some(x => x.startsWith('VERT'))) throw new Error(JSON.stringify(r));
    return r.join(' | ');
  }, 'presence_liste');
  const fiche = async (id, attendu) => {
    await page.evaluate(id => trAdminRenderDetail({ restaurant: { id, name: 'Fiche banc' } }), id);
    await attendre(page, () => { const z = document.getElementById('trPresFiche'); return z && !/Présence…/.test(z.textContent); }, null, 8000);
    const t = await page.evaluate(() => document.getElementById('trPresFiche').textContent.trim());
    if (!attendu.test(t)) throw new Error(t); return t;
  };
  await etape(page, 'Fiche : « Actuellement en ligne » / 7 minutes / 2 heures / 5 jours / aucune présence', async () => {
    const t = [await fiche(A, /^Actuellement en ligne$/), await fiche(R(1), /^Déconnecté depuis 7 minutes$/), await fiche(R(2), /^Déconnecté depuis 2 heures$/), await fiche(R(3), /^Déconnecté depuis 5 jours$/), await fiche(R(4), /^Aucune présence enregistrée$/)];
    return t.join(' | ');
  }, 'presence_fiche');
  await etape(page, 'Expiration : sans signal depuis 95 s → hors ligne ; déconnexion explicite → hors ligne immédiatement', async () => {
    psql(`update public.tr_presence_gestionnaires set dernier_signal_le = now() - interval '95 seconds' where restaurant_id='${A}'`);
    const t1 = await fiche(A, /^Déconnecté depuis 1 minute$/);
    sql(PROPRIO, 'tr_presence_signal', { p_restaurant: A }); const on = await fiche(A, /^Actuellement en ligne$/);
    sql(PROPRIO, 'tr_presence_signal', { p_restaurant: A, p_fin: true }); const t2 = await fiche(A, /^Déconnecté depuis moins d’une minute$/);
    return [t1, on, t2].join(' → ');
  });
  await etape(page, 'Actualisation automatique (30 s) : la fiche passe en ligne sans recharger', async () => {
    await fiche(R(1), /^Déconnecté/);
    psql(`update public.tr_presence_gestionnaires set dernier_signal_le = now(), fin_le = null where restaurant_id='${R(1)}'`);
    await attendre(page, () => /Actuellement en ligne/.test(document.getElementById('trPresFiche').textContent), null, 36000);
    return 'mise à jour automatique observée';
  }, 'presence_auto');
  await ctx.close(); await browser.close();
  for (const e of journal.etapes) console.log(`${e.ok ? 'OK    ' : 'ECHEC '}${e.nom} — ${e.detail}`);
  console.log(`${journal.etapes.filter(e => e.ok).length}/${journal.etapes.length} étapes réussies`);
})().catch(e => { console.error(e); process.exit(1); });
