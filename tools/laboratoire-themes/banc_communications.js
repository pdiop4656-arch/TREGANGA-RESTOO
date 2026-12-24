// Banc LOCAL (base tl_ui) — rubrique Communications : administration (vraie interface) + espace gestionnaire (vrai affichage).
// Restaurant de test « Chez Fatou (démo) » (a1) et un second restaurant de test (b2). Aucun restaurant réel.
// Usage : node banc_communications.js <dossier_sortie>
const { chromium, fs, path, OUT, HOTE, ADMIN, PROPRIO, journal, sql, contexte, etape, attendre, execFileSync } = require('./banc_commun');
const etapeT = (p, n, fn, c) => etape(p, n, () => Promise.race([fn(), new Promise((_, rej) => setTimeout(() => rej(new Error('délai de 120 s dépassé')), 120000))]), c);
const psql = q => execFileSync('psql', ['-h', '/tmp/pgtl', '-p', '5499', '-U', 'postgres', '-d', 'tl_ui', '-qAt', '-v', 'ON_ERROR_STOP=1', '-c', q], { encoding: 'utf8' }).trim();
const A = '00000000-0000-4000-8000-0000000000a1', B = '00000000-0000-4000-8000-0000000000b2', PB = '00000000-0000-0000-0000-0000000000c3';
function preparer() {
  psql(`insert into auth.users (id,email) values ('${PB}','autre@banc.invalid') on conflict do nothing`);
  psql(`insert into public.restaurants (id, owner_id, name, slug, plan, subscription_status, current_period_end, is_published) values ('${B}','${PB}','Autre resto (test)','autre-resto-test','starter','active', now()+interval '30 days', true) on conflict (id) do update set is_published = true`);
  psql(`update public.restaurants set is_published = true where id = '${A}'`);
  psql(`set session_replication_role = replica; delete from tr_comm_lectures; delete from tr_comm_destinataires; delete from tr_comm_suspensions; delete from tr_comm_journal; delete from tr_comm_messages; delete from tr_comm_modeles; update tr_comm_config set verrouillage_actif = true`);
}
const ids = () => JSON.parse(psql(`select coalesce(json_agg(json_build_object('id',id,'nom',nom,'statut',statut,'nb',nb_destinataires,'mode',mode) order by cree_le),'[]') from tr_comm_messages`));
async function admin(browser) {
  const { ctx, page } = await contexte(browser, 'admin', false); page.on('dialog', d => d.accept());
  await page.goto(`https://${HOTE}/?demo=admin&admin=1`, { waitUntil: 'load' });
  await attendre(page, () => typeof trAdminOpenSection === 'function' && document.querySelector('#trAdminNav') && typeof TR_ADMIN_SECTIONS !== 'undefined' && TR_ADMIN_SECTIONS.some(x => x.id === 'communications') && typeof trAdminSessionVerified !== 'undefined' && trAdminSessionVerified, null, 30000);
  for (let k = 0; k < 3; k++) { await page.evaluate(() => trAdminOpenSection('communications')); try { await attendre(page, () => document.querySelector('.trcm-nav'), null, 8000); break; } catch (e) { if (k === 2) { await page.screenshot({ path: path.join(OUT, 'admin_echec.png') }); throw e; } } }
  return { ctx, page };
}
async function gestion(browser, mobile) {
  const { ctx, page } = await contexte(browser, 'gestionnaire', mobile); page.on('dialog', d => d.accept());
  await page.goto(`https://${HOTE}/?demo=gestionnaire`, { waitUntil: 'load' });
  await attendre(page, () => typeof RESTAURANT !== 'undefined' && RESTAURANT && RESTAURANT.id && typeof trCommCharger === 'function', null, 30000);
  return { ctx, page };
}
async function relire(page) { await page.evaluate(id => { window.trComm.restaurant = null; trCommCharger(id); }, A); await page.waitForTimeout(1500); }
const msgs = page => page.evaluate(() => [...document.querySelectorAll('.trc-gestion .trc-msg')].map(m => { const r = m.getBoundingClientRect(); return { cls: m.className, x: !!m.querySelector('.trc-x'), t: m.innerText.slice(0, 80), l: r.left, t0: r.top, r: r.right, b: r.bottom, w: innerWidth, h: innerHeight }; }));

(async () => {
  preparer();
  const browser = await chromium.launch();
  let { ctx, page } = await admin(browser);

  await etapeT(page, 'C1 Rubrique « Communications » dans l’administration : 8 espaces', async () => {
    const t = await page.evaluate(() => [...document.querySelectorAll('.trcm-nav button')].map(b => b.textContent.trim()));
    const menu = await page.evaluate(() => [...document.querySelectorAll('#trAdminNav *')].some(e => e.textContent.trim() === 'Communications'));
    if (t.length !== 8 || !menu) throw new Error(JSON.stringify({ t, menu })); return t.join(' · ');
  }, 'cm01_vue_ensemble');

  await etapeT(page, 'C2 Bibliothèque : modèles prêts, aperçus réels, designs visuellement distincts (fonds, positions, formats)', async () => {
    await page.evaluate(() => trcmVue('modeles')); await attendre(page, () => document.querySelectorAll('.trcm-modele .trc-msg').length >= 16, null, 15000);
    const r = await page.evaluate(() => { const l = [...document.querySelectorAll('.trcm-modele')].map(c => { const m = c.querySelector('.trc-msg'); return { bg: getComputedStyle(m).backgroundImage !== 'none' ? getComputedStyle(m).backgroundImage.slice(0, 60) : getComputedStyle(m).backgroundColor, cls: m.className.replace(/trc-msg\s*/, '') }; });
      return { n: l.length, fonds: new Set(l.map(x => x.bg)).size, mises: new Set(l.map(x => x.cls)).size }; });
    if (r.n < 16 || r.fonds < 14 || r.mises < 8) throw new Error(JSON.stringify(r)); return `${r.n} modèles ; ${r.fonds} fonds différents ; ${r.mises} combinaisons position/format`;
  }, 'cm02_bibliotheque');

  await etapeT(page, 'C3 Modèle → éditeur : texte et couleurs libres, aperçu mis à jour', async () => {
    await page.evaluate(() => trcmUtiliser('sys-info')); await attendre(page, () => document.querySelector('#trcmZone .trc-msg'), null, 8000);
    await page.evaluate(() => { trcmBloc(0, 'texte', 'Titre banc 123'); trcmStyle('fond', '#7a1fa2'); trcmStyle('couleurTitre', '#ffee00'); }); await page.waitForTimeout(400);
    const r = await page.evaluate(() => { const m = document.querySelector('#trcmZone .trc-msg'); return { bg: getComputedStyle(m).backgroundColor, t: m.querySelector('.trc-b-titre').textContent, c: getComputedStyle(m.querySelector('.trc-b-titre')).color }; });
    if (r.bg !== 'rgb(122, 31, 162)' || r.t !== 'Titre banc 123' || r.c !== 'rgb(255, 238, 0)') throw new Error(JSON.stringify(r)); return JSON.stringify(r);
  }, 'cm03_editeur');

  await etapeT(page, 'C4 Chaque position, sur ordinateur, tablette et téléphone : message entièrement visible dans l’écran', async () => {
    const pb = [];
    await page.evaluate(() => { trcmNouveau(); const S_ = window.trCommAdmin; S_.edit.ciblage = { type: 'tous' }; S_.edit.contenu.blocs.push({ type: 'texte', texte: 'Long '.repeat(400) }); });
    for (const app of ['ordinateur', 'tablette', 'telephone']) {
      await page.evaluate(a => trcmAppareil(a), app); await page.waitForTimeout(300);
      for (const pos of ['haut', 'bas', 'centre', 'gauche', 'droite', 'plein_ecran', 'haut_bas']) for (const fmt of ['bandeau', 'grand']) {
        await page.evaluate(([p, f]) => { const S_ = window.trCommAdmin; S_.edit.position = p; S_.edit.format = f; trcmRedessiner(); }, [pos, fmt]);
        await page.waitForTimeout(450); // fin de l'animation d'entrée
        const r = await page.evaluate(() => { const c = document.querySelector('#trcmZone .trcm-cadre'), cb = c.getBoundingClientRect(); return [...c.querySelectorAll('.trc-msg')].map(m => { const b = m.getBoundingClientRect();
          return { dedans: b.left >= cb.left - 1 && b.top >= cb.top - 1 && b.right <= cb.right + 1 && b.bottom <= cb.bottom + 1 }; }); });
        if (!r.length || r.some(x => !x.dedans)) pb.push(`${app}/${pos}/${fmt}`);
      }
    }
    if (pb.length) throw new Error('débordement : ' + pb.join(', ')); return '42 combinaisons : jamais hors de l’écran (défilement interne pour les longs textes)';
  }, 'cm04_positions');

  await etapeT(page, 'C5 Destinataires : recherche et sélection individuelle (nom, e-mail, statut, forfait, abonnement, bénéficiaire), publication immédiate', async () => {
    await page.evaluate(() => { trcmNouveau(); const S_ = window.trCommAdmin; S_.edit.nom = 'Banc normal haut'; S_.edit.position = 'haut'; S_.edit.format = 'standard';
      S_.edit.contenu = { icone: 'info', style: { fond: '#0f2547', couleurTexte: '#ffffff' }, blocs: [{ type: 'titre', texte: 'Message normal du banc' }, { type: 'texte', texte: 'Bonjour **Fatou**' }] }; trcmVue('creer'); });
    await page.fill('#trcmSel', '').catch(() => {}); await page.evaluate(() => trcmChercher('Fatou')); await attendre(page, () => document.querySelectorAll('#trcmSel tbody tr').length === 1, null, 8000);
    const colonnes = await page.evaluate(() => [...document.querySelectorAll('#trcmSel th')].map(x => x.textContent).join('|'));
    await page.click('#trcmSel tbody input[type=checkbox]');
    await page.evaluate(() => trcmPublier()); await attendre(page, () => document.querySelector('.trcm-modal [data-ok]'), null, 8000);
    const txt = await page.textContent('.trcm-modal'); await page.click('.trcm-modal [data-ok]');
    await attendre(page, () => window.trCommAdmin.vue === 'fiche', null, 10000);
    const m = ids().find(x => x.nom === 'Banc normal haut');
    if (!m || m.statut !== 'publie' || m.nb !== 1 || !/1 restaurant/.test(txt)) throw new Error(JSON.stringify({ m, txt: txt.slice(0, 200) }));
    return `colonnes : ${colonnes} ; publié pour 1 restaurant`;
  }, 'cm05_selection');

  await etapeT(page, 'C6 Tous les restaurants : nombre affiché et confirmation explicite obligatoire', async () => {
    await page.evaluate(() => { trcmNouveau(); const S_ = window.trCommAdmin; S_.edit.nom = 'Banc tous'; S_.edit.position = 'bas'; S_.edit.format = 'compact'; S_.edit.contenu = { blocs: [{ type: 'titre', texte: 'Pour tous les restaurants' }] }; trcmVue('creer'); trcmCiblageType('tous'); });
    await attendre(page, () => /restaurants? recevr/.test((document.getElementById('trcmCompte') || {}).textContent || ''), null, 8000);
    const compte = await page.textContent('#trcmCompte');
    await page.evaluate(() => trcmPublier()); await attendre(page, () => document.querySelector('.trcm-modal [data-tous]'), null, 8000);
    await page.click('.trcm-modal [data-ok]'); await page.waitForTimeout(600);
    const avant = ids().find(x => x.nom === 'Banc tous').statut;
    await page.check('.trcm-modal [data-tous]'); await page.click('.trcm-modal [data-ok]'); await attendre(page, () => window.trCommAdmin.vue === 'fiche', null, 10000);
    const m = ids().find(x => x.nom === 'Banc tous');
    if (avant !== 'brouillon' || m.statut !== 'publie' || m.nb < 2) throw new Error(JSON.stringify({ avant, m })); return `${compte.trim()} ; sans la case cochée : non publié ; avec : publié (${m.nb})`;
  });

  await etapeT(page, 'C7 Publication programmée : état « Programmé », invisible avant l’heure', async () => {
    await page.evaluate(() => { trcmNouveau(); const S_ = window.trCommAdmin; S_.edit.nom = 'Banc programmé'; S_.edit.programmee = true; S_.edit.debut = new Date(Date.now() + 3 * 3600e3).toISOString(); S_.edit.contenu = { blocs: [{ type: 'titre', texte: 'Plus tard' }] }; S_.selection = new Map([['00000000-0000-4000-8000-0000000000a1', 'Chez Fatou']]); S_.edit.ciblage = { type: 'selection', ids: ['00000000-0000-4000-8000-0000000000a1'] }; trcmVue('creer'); });
    await page.evaluate(() => trcmPublier()); await attendre(page, () => document.querySelector('.trcm-modal [data-ok]'), null, 8000); await page.click('.trcm-modal [data-ok]'); await attendre(page, () => window.trCommAdmin.vue === 'fiche', null, 10000);
    await page.waitForTimeout(800); const e = psql(`select public.tr__comm_etat(m) from tr_comm_messages m where nom='Banc programmé'`); if (e !== 'programme') throw new Error(e); return 'état : programmé';
  });
  await ctx.close();

  // ---------------- espace gestionnaire ----------------
  ({ ctx, page } = await gestion(browser, false));
  await etapeT(page, 'G1 Ordinateur : messages visibles dans l’espace gestionnaire, croix « X » sur les messages normaux, programmé absent', async () => {
    await relire(page); const l = await msgs(page);
    if (l.length !== 2 || l.some(x => !x.x) || !l.some(x => /Message normal du banc/.test(x.t)) || l.some(x => /Plus tard/.test(x.t))) throw new Error(JSON.stringify(l)); return l.map(x => x.cls.replace('trc-msg ', '')).join(' + ');
  }, 'cm_g1_ordinateur');
  await etapeT(page, 'G2 Fermeture par la croix, puis actualisation : le message ne revient pas (état conservé côté serveur)', async () => {
    await page.click('.trc-gestion .trc-msg:has-text("Message normal du banc") .trc-x'); await page.waitForTimeout(800);
    await page.reload({ waitUntil: 'load' }); await attendre(page, () => typeof trCommCharger === 'function' && typeof RESTAURANT !== 'undefined' && RESTAURANT.id, null, 30000); await relire(page);
    const l = await msgs(page), f = psql(`select count(*) from tr_comm_lectures where ferme_le is not null`);
    if (l.some(x => /Message normal du banc/.test(x.t)) || f !== '1') throw new Error(JSON.stringify({ l, f })); return `après actualisation : ${l.length} message(s) restant(s) ; fermeture enregistrée`;
  }, 'cm_g2_ferme');
  await ctx.close();

  ({ ctx, page } = await gestion(browser, true));
  await etapeT(page, 'G3 Téléphone : grande fenêtre centrale lisible, entièrement dans l’écran, défilement interne', async () => {
    const r = sql(ADMIN, 'tr_comm_enregistrer', { p_id: null, p_message: { nom: 'Banc mobile', position: 'centre', format: 'grand', contenu: { blocs: [{ type: 'titre', texte: 'Grande fenêtre' }, { type: 'texte', texte: 'Texte long. '.repeat(300) }] }, ciblage: { type: 'selection', ids: [A] } } });
    sql(ADMIN, 'tr_comm_publier', { p_id: r.data.id }); await relire(page);
    const l = await page.evaluate(() => { const m = [...document.querySelectorAll('.trc-gestion .trc-msg')].find(x => /Grande fenêtre/.test(x.innerText)); const b = m.getBoundingClientRect(), c = m.querySelector('.trc-corps'); return { l: b.left, t: b.top, r: b.right, b: b.bottom, w: innerWidth, h: innerHeight, defile: c.scrollHeight > c.clientHeight, x: !!m.querySelector('.trc-x') }; });
    if (l.l < 0 || l.t < 0 || l.r > l.w || l.b > l.h || !l.defile || !l.x) throw new Error(JSON.stringify(l));
    await page.click('.trc-gestion .trc-msg:has-text("Grande fenêtre") .trc-x'); return `fenêtre ${Math.round(l.r - l.l)}×${Math.round(l.b - l.t)} dans ${l.w}×${l.h}, défilement interne, croix présente`;
  }, 'cm_g3_mobile');
  await ctx.close();

  ({ ctx, page } = await gestion(browser, false));
  let M4;
  await etapeT(page, 'G4 Message obligatoire : affiché, sans croix, espace recouvert (clics bloqués), compte à rebours sur l’échéance du serveur', async () => {
    const ech = new Date(Date.now() + (2 * 86400 + 14 * 3600 + 35 * 60) * 1000).toISOString();
    const r = sql(ADMIN, 'tr_comm_enregistrer', { p_id: null, p_message: { nom: 'Banc suspension', mode: 'obligatoire', scenario: 'suspension', position: 'plein_ecran', format: 'grand', action_echeance: 'suspendre', echeance: ech,
      contenu: { blocs: [{ type: 'titre', texte: 'Votre compte nécessite une intervention administrative' }, { type: 'texte', texte: 'Une suspension est programmée.' }, { type: 'compte' }] }, ciblage: { type: 'selection', ids: [A] } } });
    M4 = r.data.id; sql(ADMIN, 'tr_comm_publier', { p_id: M4 }); await relire(page);
    const x = await page.evaluate(() => { const m = [...document.querySelectorAll('.trc-gestion .trc-msg')].find(e => /intervention administrative/.test(e.innerText)); const v = m && m.querySelector('.trc-compte-val');
      const sous = document.elementFromPoint(innerWidth - 30, innerHeight - 30); return { m: !!m, croix: m && !!m.querySelector('.trc-x'), compte: v && v.getAttribute('aria-label'), bloque: !!(sous && sous.closest('.trc-gestion')), verrou: document.body.classList.contains('trc-verrouille') }; });
    if (!x.m || x.croix || !x.bloque || !/^02 jours, 14 heures, 3[45] minutes/.test(x.compte || '') || !x.verrou) throw new Error(JSON.stringify(x)); return `compte à rebours : « ${x.compte} » ; aucune croix ; clics bloqués`;
  }, 'cm_g4_obligatoire');
  await etapeT(page, 'G5 Échéance : l’action programmée (suspension) est exécutée par le serveur ; site hors ligne ; message toujours imposé', async () => {
    psql(`update tr_comm_messages set echeance = now() + interval '3 seconds' where id='${M4}'`); await relire(page); await page.waitForTimeout(4000);
    const fin = await page.evaluate(() => (document.querySelector('.trc-gestion .trc-compte-val') || {}).textContent || '');
    const ex = JSON.parse(psql(`select public.tr_comm_executer_echeances()`)), pub = psql(`select is_published from restaurants where id='${A}'`), su = psql(`select count(*) from tr_comm_suspensions where restaurant_id='${A}' and active`);
    await relire(page); const encore = (await msgs(page)).some(m => /intervention administrative/.test(m.t));
    if (!/Échéance atteinte/.test(fin) || ex.messages !== 1 || pub !== 'f' || su !== '1' || !encore) throw new Error(JSON.stringify({ fin, ex, pub, su, encore })); return '« Échéance atteinte » à l’écran ; suspension exécutée par le serveur ; site hors ligne ; message toujours affiché';
  }, 'cm_g5_echeance');
  await etapeT(page, 'G6 Verrouillage global désactivé (phrase exacte) : le message reste mais ne bloque plus ; réactivé : bloque de nouveau', async () => {
    const refus = sql(ADMIN, 'tr_comm_config_maj', { p_verrouillage: false, p_confirmation: 'oui' });
    sql(ADMIN, 'tr_comm_config_maj', { p_verrouillage: false, p_confirmation: 'DÉSACTIVER LE VERROUILLAGE' }); await relire(page);
    const off = await page.evaluate(() => { const m = [...document.querySelectorAll('.trc-gestion .trc-msg')].find(e => /intervention administrative/.test(e.innerText)); return { present: !!m, croix: !!(m && m.querySelector('.trc-x')), verrou: document.body.classList.contains('trc-verrouille'), bloquant: !!document.querySelector('.trc-gestion .trc-voile:not([data-trc-action])') }; });
    sql(ADMIN, 'tr_comm_config_maj', { p_verrouillage: true }); await relire(page);
    const on = await page.evaluate(() => document.body.classList.contains('trc-verrouille'));
    if (refus.ok || !off.present || off.verrou || off.bloquant || !off.croix || !on) throw new Error(JSON.stringify({ refus, off, on })); return 'phrase inexacte refusée ; désactivé : message affiché, non bloquant, masquable ; réactivé : verrouillé';
  });
  await etapeT(page, 'G7 Levée du verrouillage + réactivation du compte par l’administration : message retiré, site remis en ligne', async () => {
    sql(ADMIN, 'tr_comm_lever_verrou', { p_id: M4, p_motif: 'Test terminé' }); sql(ADMIN, 'tr_comm_suspension', { p_restaurant: A, p_action: 'reactiver', p_motif: 'Test terminé' }); await relire(page);
    const encore = (await msgs(page)).some(m => /intervention administrative/.test(m.t)), pub = psql(`select is_published from restaurants where id='${A}'`), verrou = await page.evaluate(() => document.body.classList.contains('trc-verrouille'));
    if (encore || pub !== 't' || verrou) throw new Error(JSON.stringify({ encore, pub, verrou })); return 'message retiré, site en ligne, espace libre';
  });
  await etapeT(page, 'G8 Désactivation immédiate d’une communication depuis l’administration : elle disparaît', async () => {
    const t = ids().find(x => x.nom === 'Banc tous'); const avant = (await msgs(page)).some(m => /Pour tous/.test(m.t));
    sql(ADMIN, 'tr_comm_changer_etat', { p_id: t.id, p_action: 'desactiver' }); await relire(page);
    const apres = (await msgs(page)).some(m => /Pour tous/.test(m.t)); if (!avant || apres) throw new Error(JSON.stringify({ avant, apres })); return 'visible avant, absente après désactivation';
  });
  await ctx.close();

  ({ ctx, page } = await admin(browser));
  await etapeT(page, 'C8 Statistiques et historique : chiffres réels, opérations tracées (création, publication, fermeture, verrouillage, suspension, réactivation, configuration)', async () => {
    await page.evaluate(() => trcmVue('stats')); await attendre(page, () => document.querySelectorAll('.trcm-cards .tr-admin-stat').length >= 12, null, 10000);
    const st = await page.evaluate(() => Object.fromEntries([...document.querySelectorAll('.trcm-cards .tr-admin-stat')].map(s => [s.querySelector('.tr-admin-stat-label').textContent, s.querySelector('.tr-admin-stat-value').textContent])));
    await page.evaluate(() => trcmVue('historique')); await attendre(page, () => document.querySelectorAll('.trcm-table tbody tr').length > 5, null, 10000);
    const h = await page.evaluate(() => [...new Set([...document.querySelectorAll('.trcm-table tbody tr td:nth-child(2)')].map(x => x.textContent))]);
    const attendu = ['Création', 'Publication', 'Fermeture par un restaurant', 'Verrouillage imposé', 'Action d’échéance exécutée', 'Suspension du compte', 'Réactivation du compte', 'Levée de verrouillage', 'Désactivation', 'Verrouillage global désactivé', 'Verrouillage global activé'];
    const manque = attendu.filter(a => !h.includes(a));
    if (st['Fermetures'] !== '2' || Number(st['Messages publiés']) < 4 || manque.length) throw new Error(JSON.stringify({ st, manque })); return `fermetures ${st['Fermetures']}, publiés ${st['Messages publiés']}, affichés ${st['Messages affichés']} ; ${h.length} types d’opérations tracés`;
  }, 'cm_c8_stats');
  await etapeT(page, 'C9 Configuration : verrouillage activé et visible ; la désactivation exige la saisie exacte', async () => {
    await page.evaluate(() => trcmVue('config')); await attendre(page, () => document.getElementById('trcmPhrase'), null, 10000);
    await page.fill('#trcmPhrase', 'désactiver'); await page.evaluate(() => trcmConfig(false)); await page.waitForTimeout(500);
    const toujours = psql(`select verrouillage_actif from tr_comm_config`);
    await page.fill('#trcmPhrase', 'DÉSACTIVER LE VERROUILLAGE'); await page.evaluate(() => { trcmConfig(false); }); await attendre(page, () => document.querySelector('.trcm-modal [data-ok]'), null, 5000); await page.click('.trcm-modal [data-ok]'); await page.waitForTimeout(800);
    const apres = psql(`select verrouillage_actif from tr_comm_config`);
    await page.evaluate(() => { trcmConfig(true); }); await attendre(page, () => document.querySelector('.trcm-modal [data-ok]'), null, 5000); await page.click('.trcm-modal [data-ok]'); await page.waitForTimeout(800);
    const fin = psql(`select verrouillage_actif from tr_comm_config`);
    if (toujours !== 't' || apres !== 'f' || fin !== 't') throw new Error(JSON.stringify({ toujours, apres, fin })); return 'saisie inexacte : refusée ; exacte : désactivé ; réactivé';
  }, 'cm_c9_config');
  await browser.close();
  fs.writeFileSync(path.join(OUT, 'journal_communications.json'), JSON.stringify(journal, null, 1));
  journal.etapes.forEach(e => console.log((e.ok ? 'OK  ' : 'KO  ') + e.nom + (e.detail ? ' — ' + e.detail : '') + (e.erreurs.length ? ' ⚠ ' + e.erreurs.join(' / ') : '')));
  console.log(`== ${journal.etapes.filter(e => e.ok).length}/${journal.etapes.length}`);
})().catch(e => { console.error(e); journal.etapes.forEach(x => console.log((x.ok ? 'OK  ' : 'KO  ') + x.nom + (x.detail ? ' — ' + x.detail : ''))); process.exit(1); });
