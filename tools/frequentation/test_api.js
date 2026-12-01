// Test local (SIMULATION) de api/admin-frequentation.js : aucun réseau réel.
'use strict';
const assert = require('assert');
let appels = [];
let mode = {};
global.fetch = async (url, opt = {}) => {
  url = String(url); appels.push(url);
  const rep = (statut, corps) => ({ status: statut, ok: statut < 300, text: async () => JSON.stringify(corps) });
  if (url.includes('/rest/v1/rpc/tr_admin_frequentation_inscriptions')) {
    const jeton = (opt.headers.Authorization || '').slice(7);
    if (jeton === 'expire') return rep(401, { message: 'JWT expired' });
    if (jeton === 'client') return rep(403, { code: '42501', message: 'Accès réservé' });
    return rep(200, { comptes: { total: 75, par_mois: [{ mois: '2026-08', total: 16 }] }, restaurants: { total: 32, par_mois: [] } });
  }
  if (url.includes('/v9/projects/')) return mode.cleRefusee ? rep(403, {}) : rep(200, { webAnalytics: { enabledAt: 1796130000000 } });
  if (url.includes('/visits/aggregate')) {
    if (mode.nonActive) return rep(400, { error: { code: 'web_analytics_not_enabled' } });
    const u = new URL(url);
    if (u.searchParams.getAll('by').length !== 2) return rep(400, { error: { code: 'bad_request' } });
    const auj = new Date().toISOString().slice(0, 10);
    return rep(200, { data: [
      { timestamp: auj + 'T00:00:00.000Z', requestPath: '/site', pageviews: 5, visitors: 3 },
      { timestamp: auj + 'T00:00:00.000Z', requestPath: '/menu', pageviews: 7, visitors: 4 },
    ] });
  }
  throw new Error('réseau interdit ' + url);
};
function req(jeton, q = {}) { return { method: 'GET', headers: jeton ? { authorization: 'Bearer ' + jeton } : {}, query: q }; }
function res() { return { statusCode: 0, h: {}, setHeader(k, v) { this.h[k] = v; }, end(b) { this.corps = JSON.parse(b); } }; }
(async () => {
  let ok = 0; const t = (c, m) => { assert.ok(c, m); console.log('OK   ' + m); ok++; };
  const charger = () => { delete require.cache[require.resolve('../../api/admin-frequentation.js')]; return require('../../api/admin-frequentation.js'); };
  let h = charger(), r;
  r = res(); await h(req(null), r); t(r.statusCode === 401 && appels.length === 0, 'sans session : 401, aucun appel réseau');
  r = res(); await h({ method: 'POST', headers: {} }, r); t(r.statusCode === 405, 'méthode POST refusée');
  r = res(); await h(req('expire'), r); t(r.statusCode === 401, 'session expirée : 401');
  appels = []; r = res(); await h(req('client'), r); t(r.statusCode === 403 && !appels.some(u => u.includes('vercel')), 'non-administrateur : 403 et Vercel jamais appelé');
  delete process.env.VERCEL_ANALYTICS_TOKEN;
  r = res(); await h(req('admin'), r); t(r.statusCode === 200 && r.corps.frequentation.etat === 'cle_absente' && r.corps.inscriptions.comptes.total === 75, 'admin sans clé : inscriptions OK, état « clé absente »');
  t(r.h['Cache-Control'] === 'no-store, private', 'réponse jamais mise en cache par le CDN');
  process.env.VERCEL_ANALYTICS_TOKEN = 'cle-test-secrete';
  h = charger(); appels = [];
  r = res(); await h(req('admin'), r);
  const f = r.corps.frequentation, auj = f.jours[f.jours.length - 1];
  t(f.etat === 'ok' && auj.visites === 12 && auj.site === 5 && auj.menus === 7 && auj.visiteurs === 7, 'agrégation du jour : 12 visites (5 site + 7 menus), 7 visiteurs estimés');
  t(f.jours.every(j => j.jour >= '2026-12-01'), 'aucun jour avant le début de la mesure');
  t(!JSON.stringify(r.corps).includes('cle-test-secrete'), 'la clé Vercel n’apparaît jamais dans la réponse');
  const nVercel = appels.filter(u => u.includes('api.vercel.com')).length;
  appels = []; r = res(); await h(req('admin'), r);
  t(r.corps.frequentation.depuis_cache === true && !appels.some(u => u.includes('api.vercel.com')), `2e ouverture : cache 1 h, Vercel non rappelé (1re ouverture : ${nVercel} appels)`);
  appels = []; r = res(); await h(req('admin', { actualiser: '1' }), r);
  t(!appels.some(u => u.includes('api.vercel.com')), '« Actualiser » moins de 5 min après : pas de nouvel appel Vercel');
  mode = { nonActive: true }; h = charger(); r = res(); await h(req('admin'), r); t(r.corps.frequentation.etat === 'non_active', 'Analytics non activé : message clair');
  mode = { cleRefusee: true }; h = charger(); r = res(); await h(req('admin'), r); t(r.corps.frequentation.etat === 'cle_refusee', 'clé refusée : message clair');
  console.log(`\n${ok} contrôles réussis`);
})().catch(e => { console.error('ÉCHEC', e.message); process.exit(1); });
