// Test du module assets/js/commun/01b-fiabilite.js dans un vrai navigateur (Playwright), avec la vraie
// bibliothèque supabase-js 2.119.2 et une horloge d'appareil truquée (−9 h 43, valeur mesurée en production).
// Le « serveur » (authentification, fonctions, base) est simulé par interception réseau : aucun appel réel.
// Usage : NODE_PATH=$(npm root -g) node tools/fiabilite/test_horloge_session.js
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '../..');
const NM = process.env.BANC_NM || '/home/claude/banc_nm/node_modules/';
const HOTE = 'https://essai-fiabilite.terangaresto.test';
const SB = 'https://nkbvzfdnhsyyjrwwtjfc.supabase.co';
const DECALAGE_S = 35034; // retard mesuré sur l'appareil de l'administrateur le 15/12/2026

const b64u = o => Buffer.from(JSON.stringify(o)).toString('base64').replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_');
const jeton = (iat, exp) => `${b64u({alg: 'ES256', typ: 'JWT'})}.${b64u({sub: 'u-test', role: 'authenticated', iat, exp, session_id: 's1'})}.signature`;
const charge = t => JSON.parse(Buffer.from(t.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString());

async function scenario(browser, nom, opts) {
  const maintenant = Math.floor(Date.now() / 1000);
  const etat = {rafraichissements: 0, appels: 0, statuts: [], journal: []};
  const ctx = await browser.newContext();
  const page = await ctx.newPage();
  if (opts.decalage) await page.clock.install({time: (maintenant - opts.decalage) * 1000});
  await ctx.route('**/*', async route => {
    const req = route.request(), u = new URL(req.url());
    if (req.url().startsWith(HOTE)) {
      if (u.pathname === '/') return route.fulfill({contentType: 'text/html; charset=utf-8', body: `<!doctype html><html><head><meta charset="utf-8"></head><body><script src="/sb.js"></script><script src="/assets/js/commun/01-supabase-init.js"></script>${opts.sansCorrectif ? '' : '<script src="/assets/js/commun/01b-fiabilite.js"></script>'}</body></html>`});
      if (u.pathname === '/sb.js') return route.fulfill({contentType: 'text/javascript', body: fs.readFileSync(NM + '@supabase/supabase-js/dist/umd/supabase.js')});
      const f = path.join(ROOT, u.pathname);
      if (fs.existsSync(f)) return route.fulfill({contentType: 'text/javascript; charset=utf-8', headers: {date: new Date().toUTCString()}, body: req.method() === 'HEAD' ? '' : fs.readFileSync(f)});
      return route.fulfill({status: 404, headers: {date: new Date().toUTCString()}, body: ''});
    }
    if (req.url().startsWith(SB)) {
      const h = {'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'content-type': 'application/json'};
      if (req.method() === 'OPTIONS') return route.fulfill({status: 200, headers: h, body: ''});
      if (u.pathname === '/auth/v1/token') {
        etat.rafraichissements++;
        if (opts.refreshRefuse) return route.fulfill({status: 400, headers: h, body: JSON.stringify({code: 'refresh_token_not_found', message: 'Invalid Refresh Token: Refresh Token Not Found'})});
        const iat = Math.floor(Date.now() / 1000);
        return route.fulfill({status: 200, headers: h, body: JSON.stringify({access_token: jeton(iat, iat + 3600), token_type: 'bearer', expires_in: 3600, expires_at: iat + 3600, refresh_token: 'r' + etat.rafraichissements, user: {id: 'u-test', aud: 'authenticated', role: 'authenticated'}})});
      }
      if (u.pathname === '/auth/v1/user') return route.fulfill({status: 200, headers: h, body: JSON.stringify({id: 'u-test', aud: 'authenticated', role: 'authenticated'})});
      if (u.pathname.startsWith('/functions/v1/')) {
        etat.appels++;
        const a = (req.headers()['authorization'] || '').replace(/^Bearer\s+/, '');
        let p = null; try { p = charge(a); } catch (e) {}
        const st = !p || p.exp * 1000 < Date.now() ? 401 : (opts.fonction503 ? 503 : 200);
        etat.statuts.push(st);
        if (st === 401) return route.fulfill({status: 401, headers: h, body: JSON.stringify({code: 'UNAUTHORIZED_ASYMMETRIC_JWT', message: 'Invalid JWT'})});
        if (st === 503) return route.fulfill({status: 503, headers: h, body: JSON.stringify({ok: false, code: 'FOURNISSEUR_INDISPONIBLE', error: 'Le fournisseur de domaines est momentanément surchargé.', reference: 'SRVREF1', retry_after_s: 5})});
        return route.fulfill({status: 200, headers: h, body: JSON.stringify({ok: true})});
      }
      if (u.pathname === '/rest/v1/rpc/lecture_test') {
        const a = (req.headers()['authorization'] || '').replace(/^Bearer\s+/, ''); let p = null; try { p = charge(a); } catch (e) {}
        const st = !p || p.exp * 1000 < Date.now() ? 401 : 200; etat.statuts.push(st);
        return route.fulfill({status: st, headers: h, body: st === 200 ? '{"ok":true}' : '{"code":"PGRST301","message":"JWT expired"}'});
      }
      if (u.pathname === '/rest/v1/rpc/tr_signaler_erreurs') { etat.journal.push(JSON.parse(req.postData() || '{}')); return route.fulfill({status: 200, headers: h, body: '{"recus":1}'}); }
      return route.fulfill({status: 200, headers: h, body: '[]'});
    }
    return route.abort();
  });
  // Session stockée telle que l'administrateur l'avait : émise à t-61 min, expirée depuis 1 min (heure réelle).
  const iat = opts.jetonValide ? maintenant - 60 : maintenant - 3660, exp = iat + 3600;
  await page.addInitScript(([cle, s]) => { localStorage.setItem(cle, JSON.stringify(s)); }, ['sb-nkbvzfdnhsyyjrwwtjfc-auth-token',
    {access_token: jeton(iat, exp), token_type: 'bearer', expires_in: 3600, expires_at: exp, refresh_token: 'r0', user: {id: 'u-test', aud: 'authenticated', role: 'authenticated'}}]);
  await page.goto(HOTE + '/');
  await page.waitForTimeout(300);
  const r = await page.evaluate(async (n) => {
    const un = async () => { const {data, error} = await supabaseClient.functions.invoke('admin-console-api', {body: {action: 'lire'}}); return error ? {ok: false, message: error.message, tr: error.tr || null} : {ok: true}; };
    if (n === 'concurrence') return Promise.all(Array.from({length: 10}, un));
    if (n === 'base') { const {error} = await supabaseClient.rpc('lecture_test'); return [error ? {ok: false, message: error.message} : {ok: true}]; }
    return [await un()];
  }, opts.concurrence ? 'concurrence' : opts.base ? 'base' : 'un');
  await page.waitForTimeout(1800);
  const avis = await page.evaluate(() => (document.getElementById('trAvisHorloge') || {}).textContent || '');
  await ctx.close();
  return {nom, resultats: r, rafraichissements: etat.rafraichissements, appels: etat.appels, statuts: etat.statuts, avis: avis.trim().slice(0, 90), journal: etat.journal.flatMap(j => j.p_evenements || []).map(e => `${e.fonction} ${e.statut} ${e.code} ${e.categorie}${e.resolu_par_tentative ? ' (résolu)' : ''} décalage=${e.decalage_horloge_s}s`)};
}

(async () => {
  const browser = await chromium.launch();
  const tests = [
    ['A. AVANT correctif : horloge −9 h 43, jeton expiré', {decalage: DECALAGE_S, sansCorrectif: true}, r => !r.resultats[0].ok && r.rafraichissements === 0 && r.statuts[0] === 401],
    ['B. APRÈS correctif : même situation', {decalage: DECALAGE_S}, r => r.resultats[0].ok && r.rafraichissements === 1 && r.statuts.join() === '200' && /retard de 9 h 4\d min/.test(r.avis)],
    ['C. 10 appels simultanés : un seul renouvellement', {decalage: DECALAGE_S, concurrence: true}, r => r.resultats.every(x => x.ok) && r.rafraichissements === 1 && r.statuts.every(s => s === 200)],
    ['D. Session révoquée : message clair, pas de boucle', {decalage: DECALAGE_S, refreshRefuse: true}, r => !r.resultats[0].ok && r.resultats[0].tr && r.resultats[0].tr.categorie === 'authentification' && /session a expiré/.test(r.resultats[0].message) && r.appels <= 2 && r.journal.length >= 1],
    ['E. Fournisseur 503 : catégorie temporaire, AUCUNE nouvelle tentative aveugle', {jetonValide: true, fonction503: true}, r => !r.resultats[0].ok && r.resultats[0].tr.categorie === 'temporaire' && r.appels === 1 && /réf\. SRVREF1/.test(r.resultats[0].message)],
    ['G. Requête de données (base) avec horloge −9 h 43 : jeton renouvelé avant envoi', {decalage: DECALAGE_S, base: true}, r => r.resultats[0].ok && r.statuts.join() === '200' && r.rafraichissements === 1],
    ['G0. Même requête AVANT correctif', {decalage: DECALAGE_S, base: true, sansCorrectif: true}, r => !r.resultats[0].ok && r.statuts.join() === '401'],
    ['F. Horloge juste, jeton valide : aucun renouvellement, aucun avis', {jetonValide: true}, r => r.resultats[0].ok && r.rafraichissements === 0 && !r.avis],
  ];
  let ok = 0;
  for (const [nom, opts, verif] of tests) {
    const r = await scenario(browser, nom, opts); const reussi = verif(r); if (reussi) ok++;
    console.log(`${reussi ? 'OK    ' : 'ECHEC '} ${nom}\n        appels fonction=${r.appels} statuts=${r.statuts.join(',')} renouvellements=${r.rafraichissements} résultat=${JSON.stringify(r.resultats.map(x => x.ok ? 'ok' : (x.tr ? x.tr.categorie : '') + ' « ' + x.message + ' »')).slice(0, 200)}${r.avis ? '\n        avis : ' + r.avis : ''}${r.journal.length ? '\n        journal : ' + r.journal.join(' | ') : ''}`);
  }
  await browser.close();
  console.log(`${ok}/${tests.length} scénarios réussis`);
})();
