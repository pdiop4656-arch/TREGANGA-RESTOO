// Banc LOCAL (base tl_ui) — réservation de bout en bout, sur les 5 thèmes Teranga + NAYA, ordinateur et téléphone.
// Site public : réservations fermées (aucune fonction inutilisable), ouvertes (créneaux, personnes, dates du
// restaurant), contrôles avant envoi (jour fermé), capacité, doublon, enregistrement réel, notification e-mail demandée.
// Espace gestionnaire : réservation affichée, modifiée (date, heure, personnes), confirmée, annulée.
// + défaut sans réglage (activée), réglages illisibles, vitrine native, horaires d'ouverture côté serveur.
// Usage : BANC_THEMES=<dossier des exports JSON> node banc_reservation_complete.js <dossier_sortie>
const { chromium, fs, path, OUT, HOTE, ADMIN, PROPRIO, journal, sql, contexte, etape, attendre, execFileSync } = require('./banc_commun');
const psql = q => execFileSync('psql', ['-h', '/tmp/pgtl', '-p', '5499', '-U', 'postgres', '-d', 'tl_ui', '-qAt', '-v', 'ON_ERROR_STOP=1', '-c', q], { encoding: 'utf8' }).trim();
const RESTO = '00000000-0000-4000-8000-0000000000a1';
const DEFS = process.env.BANC_THEMES || '/home/claude/vivant/defs';
const THEMES = (process.env.BANC_LISTE || 'soleil,saveurs,braise,marche,patio,naya,or').split(',');
const MOBILES = (process.env.BANC_MOBILES || 'soleil,patio,or').split(',');
const IDS = {};
const jour = n => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);
// Prochain lundi (jour fermé dans les horaires de test) et prochain mardi (ouvert).
const prochain = jd => { for (let i = 2; i < 12; i++) { const d = new Date(Date.now() + i * 864e5); if (d.getUTCDay() === jd) return d.toISOString().slice(0, 10); } };
const LUNDI = prochain(1), MARDI = prochain(2);
function defDe(n) { if (n === 'naya') return { nom: 'NAYA', definition: JSON.parse(fs.readFileSync(path.join(DEFS, 'naya_def.json'), 'utf8')) }; return JSON.parse(fs.readFileSync(path.join(DEFS, n + '.json'), 'utf8')); }
function publier(id) {
  const p = sql(ADMIN, 'tr_admin_theme_publier', { p_theme: id, p_confirmation: 'je confirme que je publie' });
  if (!p.ok && !/déjà/.test(p.message || '')) for (const a of ['demander_validation', 'valider', 'publier', 'rendre_disponible']) sql(ADMIN, 'tr_admin_theme_action', { p_theme: id, p_action: a });
  sql(ADMIN, 'tr_admin_theme_commerce', { p_theme: id, p_reglages: { type_acces: 'gratuit', visible_boutique: true, utilisation_autorisee: true } });
}
function preparer() {
  psql(`update public.tr_theme_reglages set laboratoire_actif=true, exposition_restaurants=true, module_actif=true, boutique_active=true, utilisation_active=true, personnalisation_active=true, previsualisations_autorisees=true, consultations_autorisees=true where id=1`);
  psql(`set session_replication_role = replica; delete from public.tr_reservations; delete from public.tr_reservation_reglages; delete from public.tr_theme_perso_versions; delete from public.tr_theme_perso_sites; delete from public.tr_theme_affectations where restaurant_id='${RESTO}'; delete from public.tr_themes where slug like 'resa-%'`);
  // Horaires de test : fermé le lundi, ouvert les autres jours.
  psql(`update public.restaurants set hours=(select jsonb_agg(jsonb_build_object('open', i<>0,'from','10:00','to','23:00') order by i) from generate_series(0,6) i) where id='${RESTO}'`);
  for (const n of THEMES) {
    const d = defDe(n);
    const c = sql(ADMIN, 'tr_admin_theme_creer', { p_meta: { nom: 'Résa ' + n, slug: 'resa-' + n }, p_definition: d.definition }); if (!c.ok) throw new Error(n + ' : ' + c.message);
    IDS[n] = psql(`select id from public.tr_themes where slug='resa-${n}'`); publier(IDS[n]);
  }
}
const reglages = r => { const x = sql(PROPRIO, 'tr_reservation_reglages_maj', { p_restaurant_id: RESTO, p_reglages: r }); if (!x.ok) throw new Error(x.message); };
const lignes = () => JSON.parse(psql(`select coalesce(json_agg(r order by created_at),'[]') from public.tr_reservations r`));

(async () => {
  // Défaut connu du thème NAYA (antérieur à cette mission) : son HTML déclare deux fois « cart ». Sans effet sur la réservation.
  const push0 = journal.erreurs.push.bind(journal.erreurs); journal.erreurs.push = m => /Identifier 'cart' has already been declared/.test(m) ? journal.erreurs.length : push0(m);
  preparer();
  const browser = await chromium.launch();
  for (const n of THEMES) for (const mobile of (MOBILES.includes(n) ? [false, true] : [false])) {
    const T = `[${n}${mobile ? ' · mobile' : ''}]`;
    psql(`set session_replication_role = replica; delete from public.tr_reservations`); // chaque thème part d'un restaurant sans réservation (capacité)
    const u = sql(PROPRIO, 'tr_theme_utiliser', { p_restaurant: RESTO, p_theme: IDS[n] }); if (!u.ok && !/déjà/.test(u.message || '')) throw new Error(u.message);
    let { ctx, page } = await contexte(browser, 'vitrine', mobile);
    const notifs = [];
    await ctx.route(/functions\/v1\/send-order-email/, r => { try { notifs.push(JSON.parse(r.request().postData() || '{}')); } catch (e) {} return r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: '{"ok":true,"simule":true}' }); });
    const cadre = () => page.frames().find(f => f.url() === 'about:srcdoc' && f.parentFrame() === page.mainFrame());
    const site = async h => {
      await page.goto(`https://${HOTE}/?demo=gestionnaire${h || ''}`, { waitUntil: 'load' });
      await attendre(page, () => typeof RESTAURANT !== 'undefined' && RESTAURANT && RESTAURANT.id && PRODUCTS.length && typeof trThemeCharger === 'function', null, 30000);
      await page.evaluate(() => { if (typeof setView === 'function') setView('storefront'); }); await page.waitForTimeout(300);
      await page.evaluate(async id => { trThemeEtat.restaurantId = id; trThemeEtat.promesse = null; const t = await trThemeCharger(id); trThemeEtat.theme = t; trThemeEtat.pret = true; trThemeAppliquerDom(t); }, RESTO);
      const t0 = Date.now(); while (Date.now() - t0 < 15000) { const f = cadre(); if (f) { try { if (await f.evaluate(() => document.readyState === 'complete' && !!document.forms.length)) break; } catch (e) {} } await page.waitForTimeout(200); }
      // Notification au restaurant : l'appel de la fonction d'envoi est capturé (l'e-mail réel est vérifié en production).
      await page.evaluate(() => { window.__notifs = []; const f = {invoke: (nom, o) => { window.__notifs.push(Object.assign({nom}, (o && o.body) || {})); return Promise.resolve({data: {ok: true}}); }}; Object.defineProperty(supabaseClient, 'functions', {configurable: true, get: () => f}); });
      await page.waitForTimeout(2200); // réglages de réservation transmis au cadre
      return cadre();
    };
    const pageResa = n === 'naya' ? '#/' : '#/reservation';
    const etatForm = f => f.evaluate(() => { const fo = [...document.forms].find(x => /reserv|booking|resa/i.test(x.className + ' ' + x.id)); const k = document.querySelector('.tr-resa-ferme');
      const vis = e => !!e && getComputedStyle(e).display !== 'none' && getComputedStyle(e).visibility !== 'hidden';
      const liens = [...document.querySelectorAll('a,button')].filter(a => !a.closest('form') && !a.closest('.tr-resa-ferme') && /r[ée]serv/i.test(a.textContent) && !/command/i.test(a.textContent) && vis(a) && a.offsetParent !== null).length;
      const sel = fo && (fo.querySelector('select[name=time],select[name=heure]') || fo.querySelector('select[id*=ime],select[id*=eure]'));
      return { form: vis(fo), carte: vis(k) ? k.textContent.trim().slice(0, 120) : null, liens, heures: sel ? [...sel.options].map(o => o.value).filter(Boolean) : null }; });

    const remplir = async (f, o) => {
      const fo = f.locator('form').filter({ has: f.locator('input[type=date]') }).first();
      const champ = async (sels, v, sel) => { for (const s of sels) { const l = fo.locator(s); if (await l.count()) { if (sel) await l.first().selectOption(v); else await l.first().fill(v); return true; } } return false; };
      await champ(['input[name=name]', 'input[name=nom]', 'input[autocomplete=name]', 'input[id*=ame]'], o.nom);
      await champ(['input[name=phone]', 'input[type=tel]', 'input[name=telephone]', 'input[id*=hone]'], o.tel);
      await champ(['input[type=date]'], o.date);
      if (!(await champ(['select[name=time]', 'select[name=heure]', 'select[id*=ime]', 'select[id*=eure]'], o.heure, true))) await champ(['input[type=time]', 'input[name=time]', 'input[id*=ime]'], o.heure);
      if (!(await champ(['select[name=guests]', 'select[name=personnes]', 'select[id*=ount]', 'select[id*=ersonn]'], String(o.pers), true))) await champ(['input[name=guests]', 'input[type=number]', 'input[id*=ount]'], String(o.pers));
      await fo.locator('button[type=submit], button:not([type])').first().click();
    };
    const attendreEtat = async (f, re) => { await f.waitForFunction(r => new RegExp(r).test((document.querySelector('.tr-resa-etat') || {}).textContent || ''), re.source, { timeout: 12000 }); return f.evaluate(() => document.querySelector('.tr-resa-etat').textContent); };

    await etape(page, `${T} F0 AUCUN réglage enregistré (cas de tous les restaurants) : réservation disponible, heures = horaires d'ouverture, enregistrement réel`, async () => {
      psql(`set session_replication_role = replica; delete from public.tr_reservation_reglages`);
      const f = await site(pageResa); const r = await etatForm(f);
      if (!r.form || r.carte || (r.heures && (r.heures[0] !== '10:00' || r.heures[r.heures.length - 1] !== '22:30'))) throw new Error(JSON.stringify(r));
      const nb = lignes().length;
      await remplir(f, { nom: 'Défaut ' + n, tel: '+221 76 400 00 0' + THEMES.indexOf(n) + (mobile ? 9 : 0), date: MARDI, heure: '21:00', pers: 2 });
      const t = await attendreEtat(f, /référence R-/);
      const l = lignes(); if (l.length !== nb + 1 || l[l.length - 1].heure !== '21:00') throw new Error(t);
      return `formulaire affiché sans aucun réglage ; heures ${r.heures ? r.heures[0] + '→' + r.heures[r.heures.length - 1] : '(champ libre)'} ; ${l[l.length - 1].numero} enregistrée`;
    }, `rc_${n}${mobile ? '_m' : ''}_0_defaut`);

    await etape(page, `${T} F7 Réglages ILLISIBLES (réseau) : le formulaire reste disponible, le serveur reste juge`, async () => {
      await ctx.route(/rpc\/tr_reservation_config/, r => r.fulfill({ status: 503, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: '{"message":"indisponible"}' }));
      const f = await site(pageResa); const r = await etatForm(f);
      await ctx.unroute(/rpc\/tr_reservation_config/);
      if (!r.form) throw new Error(JSON.stringify(r)); return `formulaire visible malgré l'échec de lecture des réglages ; boutons « Réserver » : ${r.liens}`;
    }, `rc_${n}${mobile ? '_m' : ''}_7_illisible`);

    await etape(page, `${T} F1 Réservations FERMÉES : aucun formulaire ni bouton « Réserver » inutilisable ; réservation par téléphone proposée`, async () => {
      reglages({ actif: false });
      let f = await site(pageResa); await page.waitForTimeout(800); f = cadre();
      const r = await etatForm(f), h = await page.evaluate(() => location.hash);
      // Thèmes à pages : la page Réservation n'existe plus pour le public (adresse redirigée vers la carte).
      // Thème d'une seule page : le formulaire est remplacé par « Réservation par téléphone ».
      const pageRedirigee = pageResa !== '#/' && h !== '#/reservation';
      if (r.form || r.liens || !(pageRedirigee || /téléphone/i.test(r.carte || ''))) throw new Error(JSON.stringify({ r, h }));
      return pageRedirigee ? `page Réservation retirée (adresse → ${h}) ; aucun bouton « Réserver »` : `formulaire masqué ; carte : « ${r.carte.slice(0, 90)}… »`;
    }, `rc_${n}${mobile ? '_m' : ''}_1_ferme`);

    await etape(page, `${T} F2 Réservations OUVERTES : formulaire affiché avec les créneaux du restaurant`, async () => {
      reglages({ actif: true, creneaux: ['12:30', '19:30', '20:00'], personnes_max: 8, capacite_creneau: 10, delai_minutes: 30, jours_max: 30, respecter_horaires: true });
      const f = await site(pageResa); const r = await etatForm(f);
      if (!r.form || r.carte || (r.heures && r.heures.join() !== '12:30,19:30,20:00')) throw new Error(JSON.stringify(r));
      return `créneaux proposés : ${r.heures ? r.heures.join(' ') : '(champ heure libre)'} ; boutons « Réserver » visibles : ${r.liens}`;
    }, `rc_${n}${mobile ? '_m' : ''}_2_ouvert`);

    await etape(page, `${T} F3 Jour de fermeture : refusé AVANT l'envoi, message clair, rien d'enregistré`, async () => {
      const f = cadre(), nb = lignes().length;
      await remplir(f, { nom: 'Client lundi', tel: '+221 77 100 00 0' + THEMES.indexOf(n), date: LUNDI, heure: '19:30', pers: 2 });
      const t = await attendreEtat(f, /fermé ce jour/);
      if (lignes().length !== nb) throw new Error('enregistrée malgré la fermeture'); return t;
    });
    let numero;
    await etape(page, `${T} F4 Réservation valide : enregistrée pour le bon restaurant, référence affichée, notification demandée`, async () => {
      const f = cadre(), nb = lignes().length;
      await remplir(f, { nom: 'Awa ' + n, tel: '+221 77 200 00 0' + THEMES.indexOf(n) + (mobile ? 9 : 0), date: MARDI, heure: '19:30', pers: 4 });
      const t = await attendreEtat(f, /référence R-/);
      const l = lignes(), r = l[l.length - 1]; numero = r.numero;
      await page.waitForTimeout(500);
      if (l.length !== nb + 1 || r.restaurant_id !== RESTO || r.personnes !== 4 || r.heure !== '19:30' || r.date_souhaitee !== MARDI || !t.includes(r.numero) || !(await page.evaluate(() => window.__notifs)).some(x => x.nom === 'send-order-email' && x.reservation_id === r.id && x.token && x.token === r.notif_jeton))
        throw new Error(JSON.stringify({ t, r, notifs }));
      return `${r.numero} (4 pers., ${MARDI} 19:30) ; e-mail au restaurant demandé avec jeton à usage unique`;
    }, `rc_${n}${mobile ? '_m' : ''}_4_ok`);
    await etape(page, `${T} F5 Même client, même créneau (nouvel envoi) : aucune seconde réservation, même référence`, async () => {
      const f = cadre(), nb = lignes().length;
      await remplir(f, { nom: 'Awa ' + n, tel: '+221 77 200 00 0' + THEMES.indexOf(n) + (mobile ? 9 : 0), date: MARDI, heure: '19:30', pers: 4 });
      const t = await attendreEtat(f, /référence R-/);
      if (lignes().length !== nb || !t.includes(numero) || !/déjà/.test(t)) throw new Error(JSON.stringify({ t, nb, n2: lignes().length })); return t;
    });
    await etape(page, `${T} F6 Créneau complet (capacité 10 couverts) : refus du serveur, message affiché`, async () => {
      const f = cadre(), nb = lignes().length;
      await remplir(f, { nom: 'Grand groupe', tel: '+221 78 300 00 0' + THEMES.indexOf(n) + (mobile ? 9 : 0), date: MARDI, heure: '19:30', pers: 8 });
      const t = await attendreEtat(f, /complet/);
      if (lignes().length !== nb) throw new Error('enregistrée malgré la capacité'); return t;
    });
    await ctx.close();
  }

  // ---------- Vitrine NATIVE (restaurant sans thème) ----------
  {
    psql(`set session_replication_role = replica; delete from public.tr_reservations; delete from public.tr_reservation_reglages; delete from public.tr_theme_affectations where restaurant_id='${RESTO}'`);
    for (const mobile of [false, true]) {
      const T = `[natif${mobile ? ' · mobile' : ''}]`;
      let { ctx, page } = await contexte(browser, 'vitrine', mobile);
      const ouvrir = async () => {
        await page.goto(`https://${HOTE}/?demo=gestionnaire`, { waitUntil: 'load' });
        await attendre(page, () => typeof RESTAURANT !== 'undefined' && RESTAURANT && RESTAURANT.id && typeof renderStorefrontHero === 'function', null, 30000);
        await page.evaluate(() => { trThemeEtat.theme = null; trThemeEtat.pret = true; trThemeAppliquerDom(null); setView('storefront'); renderStorefrontHero(); });
        await page.waitForTimeout(1500);
        await page.evaluate(() => { const f = {invoke: () => Promise.resolve({data: {ok: true}})}; Object.defineProperty(supabaseClient, 'functions', {configurable: true, get: () => f}); });
      };
      const boutons = () => page.evaluate(() => [...document.querySelectorAll('.tr-resa-natif')].filter(e => e.offsetParent !== null).map(e => e.textContent.trim()));
      await etape(page, `${T} N1 Sans réglage : bouton « Réserver une table » visible sur la vitrine native`, async () => {
        await ouvrir(); const b = await boutons(); if (!b.length) throw new Error('aucun bouton'); return `boutons visibles : ${b.join(' | ')}`;
      }, `rc_natif${mobile ? '_m' : ''}_1`);
      await etape(page, `${T} N2 Fenêtre de réservation : heures du jour choisi (horaires), envoi réel, référence affichée`, async () => {
        await page.locator('.tr-resa-hero').click(); await page.waitForSelector('#trrFenetre');
        await page.fill('#trrDate', LUNDI); await page.dispatchEvent('#trrDate', 'change');
        const lundi = await page.$$eval('#trrHeure option', o => o.map(x => x.value).filter(Boolean));
        await page.fill('#trrDate', MARDI); await page.dispatchEvent('#trrDate', 'change');
        const mardi = await page.$$eval('#trrHeure option', o => o.map(x => x.value).filter(Boolean));
        if (lundi.length || mardi[0] !== '10:00' || mardi[mardi.length - 1] !== '22:30') throw new Error(JSON.stringify({ lundi, mardi }));
        await page.selectOption('#trrHeure', '20:00'); await page.fill('#trrNom', 'Natif ' + (mobile ? 'mobile' : 'ordi')); await page.fill('#trrTel', '+221 75 500 00 0' + (mobile ? 1 : 0));
        await page.click('#trrFenetre .trr-btn'); await page.waitForSelector('.trr-ok', { timeout: 12000 });
        const t = await page.textContent('.trr-ok'), l = lignes(), r = l[l.length - 1];
        if (!r || !t.includes(r.numero) || r.heure !== '20:00') throw new Error(t);
        await page.click('.trr-ok [data-trr-fermer]');
        return `lundi (fermé) : aucune heure ; mardi : ${mardi[0]}→${mardi[mardi.length - 1]} ; ${r.numero} enregistrée`;
      }, `rc_natif${mobile ? '_m' : ''}_2`);
      if (!mobile) await etape(page, `${T} N3 Réservation désactivée par le restaurant : plus aucun bouton sur la vitrine native`, async () => {
        reglages({ actif: false }); await ouvrir(); const b = await boutons(); reglages({ actif: true });
        if (b.length) throw new Error(JSON.stringify(b)); return 'aucun bouton « Réserver » visible';
      }, 'rc_natif_3');
      if (!mobile) {
  await etape(page, 'S1 Serveur : sans créneaux propres, une heure hors des horaires d\'ouverture est refusée (même si le formulaire est contourné)', async () => {
        psql(`set session_replication_role = replica; delete from public.tr_reservation_reglages`);
        const x = sql(null, 'tr_reserver', { p_restaurant_id: RESTO, p_cle: 'banc-horaire-000000000001', p_donnees: { nom: 'Hors horaire', telephone: '770000123', date: MARDI, heure: '23:30', personnes: 2 } });
        const y = sql(null, 'tr_reserver', { p_restaurant_id: RESTO, p_cle: 'banc-horaire-000000000002', p_donnees: { nom: 'Dans horaire', telephone: '770000124', date: MARDI, heure: '22:30', personnes: 2 } });
        if (x.ok || !/ouvert de 10h00 à 23h00/.test(x.message || '') || !y.ok) throw new Error(JSON.stringify({ x, y })); return `23:30 refusé (« ${x.message} ») ; 22:30 accepté (${y.data && y.data.numero})`;
          });

      }
      await ctx.close();
    }
  }
  // ---------- Espace gestionnaire : affichage, modification, confirmation, annulation ----------
  let { ctx, page } = await contexte(browser, 'gestionnaire', false); page.on('dialog', d => d.accept());
  await page.goto(`https://${HOTE}/?demo=gestionnaire`, { waitUntil: 'load' });
  await attendre(page, () => typeof trResaCharger === 'function' && typeof RESTAURANT !== 'undefined' && RESTAURANT.id, null, 30000);
  await page.waitForTimeout(1200);
  await etape(page, 'G1 Gestionnaire : toutes les réservations du site affichées dans Commandes › Réservations', async () => {
    await page.evaluate(() => { setDashSection('orders'); trResaCharger(RESTAURANT.id); trResaAller('reservations'); });
    const att = lignes().length;
    await attendre(page, n => document.querySelectorAll('.trr-resa').length === n, att, 10000);
    return `${att} réservations listées`;
  }, 'rc_g1_liste');
  await etape(page, 'G2 Modifier une réservation (date, heure, personnes) : enregistrée en base, carte mise à jour', async () => {
    const r = lignes()[0];
    await page.evaluate(id => trResaOuvrirModif(id), r.id); await page.waitForSelector('#trrModif');
    await page.fill('#trrModif [name=date]', jour(5)); await page.selectOption('#trrModif [name=heure]', '20:15'); await page.fill('#trrModif [name=personnes]', '3');
    await page.click('#trrModif [data-ok]'); await page.waitForSelector('#trrModif', { state: 'detached', timeout: 8000 });
    const x = lignes().find(y => y.id === r.id);
    const carte = await page.evaluate(id => (document.querySelector(`[data-resa="${id}"]`) || {}).innerText || '', r.id);
    if (x.date_souhaitee !== jour(5) || x.heure !== '20:15' || x.personnes !== 3 || !x.modifiee_le || !/modifiée/.test(carte)) throw new Error(JSON.stringify({ x, carte: carte.slice(0, 200) }));
    return `${x.numero} → ${x.date_souhaitee} ${x.heure}, ${x.personnes} pers.`;
  }, 'rc_g2_modif');
  await etape(page, 'G3 Confirmer puis annuler : statuts enregistrés', async () => {
    const r = lignes()[lignes().length - 1];
    await page.evaluate(id => trResaStatut(id, 'confirmee'), r.id); await page.waitForTimeout(600);
    const a = lignes().find(y => y.id === r.id).statut;
    await page.evaluate(id => trResaStatut(id, 'annulee'), r.id); await page.waitForTimeout(600);
    const b = lignes().find(y => y.id === r.id).statut;
    if (a !== 'confirmee' || b !== 'annulee') throw new Error(a + ' / ' + b); return `${r.numero} : confirmée puis annulée`;
  });
  await etape(page, 'G4 Réglages depuis le gestionnaire : désactivation effective côté serveur', async () => {
    await page.evaluate(() => trResaEnregistrerReglages({ actif: false })); await page.waitForTimeout(800);
    const c = sql(null, 'tr_reservation_config', { p_restaurant_id: RESTO }).data;
    const refus = sql(null, 'tr_reserver', { p_restaurant_id: RESTO, p_cle: 'banc-ferme-0000000001', p_donnees: { nom: 'X Y', telephone: '770000099', date: MARDI, heure: '12:30', personnes: 2 } });
    if (c.actif !== false || refus.ok) throw new Error(JSON.stringify({ c, refus })); return 'désactivées ; le serveur refuse toute nouvelle demande';
  });
  await browser.close();
  fs.writeFileSync(path.join(OUT, 'journal_reservation.json'), JSON.stringify(journal, null, 1));
  journal.etapes.forEach(e => console.log((e.ok ? 'OK  ' : 'KO  ') + e.nom + (e.detail ? ' — ' + e.detail : '') + (e.erreurs.length ? ' ⚠ ' + e.erreurs.join(' / ') : '')));
  console.log(`== ${journal.etapes.filter(e => e.ok).length}/${journal.etapes.length}`);
})().catch(e => { console.error(e); process.exit(1); });
