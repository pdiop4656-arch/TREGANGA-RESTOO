// Test local (SIMULATION) de api/admin-frequentation.js : aucun réseau réel.
// Les réponses Vercel simulées suivent le format documenté (timestamp/pageviews/visitors).
'use strict';
const assert = require('assert');
let appels = [];
let mode = {};
const AUJ = new Date().toISOString().slice(0, 10);
const ajouter = (j, n) => new Date(Date.parse(j + 'T00:00:00Z') + n * 86400000).toISOString().slice(0, 10);
// Pages vues simulées, par jour et chemin (seulement aujourd'hui et hier).
const VISITES = [
  { jour: AUJ, env: 'production', chemin: '/site/www.terangaresto.com', pv: 5, vis: 3 },
  { jour: AUJ, env: 'production', chemin: '/menu/www.terangaresto.com/chez-awa', pv: 4, vis: 2 },
  { jour: AUJ, env: 'production', chemin: '/menu/www.resto-exemple.sn', pv: 3, vis: 2 },
  { jour: AUJ, env: 'preview', chemin: '/demo/vitrine', pv: 2, vis: 1 },
  { jour: AUJ, env: 'preview', chemin: '/ancien-hors-demo', pv: 9, vis: 9 },
  { jour: ajouter(AUJ, -1), env: 'production', chemin: '/site/terangaresto.com', pv: 1, vis: 1 },
];
// Évaluateur minimal des filtres OData utilisés par l'API (environnement + préfixe de chemin).
function correspond(f, v) {
  if (!f) return v.env === 'production'; // défaut Vercel : production
  const ou = f.split(/ or (?![^(]*\))/).map(x => x.startsWith('(') ? x.slice(1, -1) : x);
  return ou.some(clause => clause.split(' and ').every(c => {
    let m = c.match(/^environment eq '([a-z]+)'$/); if (m) return v.env === m[1];
    m = c.match(/^startswith\(requestPath,'([^']+)'\)$/); if (m) return v.chemin.startsWith(m[1]);
    throw new Error('filtre inattendu ' + c);
  }));
}
function filtrer(f, since, until) {
  const a = since.slice(0, 10), b = until.slice(0, 10);
  return VISITES.filter(v => v.jour >= a && v.jour <= b && correspond(f, v));
}
global.fetch = async (url, opt = {}) => {
  url = String(url); appels.push(url);
  const rep = (statut, corps) => ({ status: statut, ok: statut < 300, text: async () => JSON.stringify(corps) });
  if (url.includes('/rest/v1/rpc/tr_admin_frequentation_inscriptions')) {
    const jeton = (opt.headers.Authorization || '').slice(7);
    if (jeton === 'expire') return rep(401, { message: 'JWT expired' });
    if (jeton === 'client') return rep(403, { code: '42501', message: 'Accès réservé' });
    return rep(200, { comptes: { total: 75, par_jour: [{ jour: '2026-08-02', total: 16 }] }, restaurants: { total: 32, par_jour: [] } });
  }
  if (!url.startsWith('https://api.vercel.com/')) throw new Error('réseau interdit ' + url);
  if (opt.headers.Authorization !== 'Bearer cle-test-secrete') return rep(403, {});
  if (mode.cleRefusee) return rep(403, {});
  if (url.includes('/v9/projects/')) return rep(200, { webAnalytics: { enabledAt: Date.parse('2026-12-01T13:05:58Z') } });
  if (mode.nonActive) return rep(400, { error: { code: 'web_analytics_not_enabled' } });
  const u = new URL(url);
  const since = u.searchParams.get('since'), until = u.searchParams.get('until'), f = u.searchParams.get('filter');
  // L'offre Hobby refuse au-delà des 31 derniers jours : l'API ne doit jamais le demander.
  if (since < ajouter(AUJ, -30)) return rep(400, { error: { code: 'bad_request', message: 'the hobby plan only grants access to the latest 31 days of data.' } });
  const rows = filtrer(f, since, until);
  if (url.includes('/visits/count')) {
    return rep(200, { data: { pageviews: rows.reduce((a, r) => a + r.pv, 0), visitors: rows.reduce((a, r) => a + r.vis, 0) } });
  }
  if (url.includes('/visits/aggregate')) {
    const by = u.searchParams.getAll('by');
    if (by.length !== 1) return rep(400, { error: { code: 'bad_request' } });
    const g = new Map();
    for (const r of rows) {
      const k = by[0] === 'day' ? r.jour + 'T00:00:00.000Z' : by[0] === 'requestPath' ? r.chemin : by[0] === 'country' ? 'SN' : by[0] === 'deviceType' ? 'mobile' : 'X';
      const x = g.get(k) || { pageviews: 0, visitors: 0 }; x.pageviews += r.pv; x.visitors += r.vis; g.set(k, x);
    }
    const champ = by[0] === 'day' ? 'timestamp' : by[0];
    return rep(200, { data: [...g].map(([k, v]) => ({ [champ]: k, ...v })) });
  }
  throw new Error('appel Vercel inattendu ' + url);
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
  r = res(); await h(req('admin', { debut: '2026-13-01', fin: AUJ }), r); t(r.statusCode === 400, 'date invalide : 400');
  r = res(); await h(req('admin', { debut: '2024-01-01', fin: '2025-12-31' }), r); t(r.statusCode === 400, 'période de plus de 366 jours : 400');
  delete process.env.VERCEL_ANALYTICS_TOKEN;
  r = res(); await h(req('admin'), r); t(r.statusCode === 200 && r.corps.vercel.etat === 'cle_absente' && r.corps.inscriptions.comptes.total === 75, 'admin sans clé : inscriptions OK, état « clé absente »');
  t(r.h['Cache-Control'] === 'no-store, private', 'réponse jamais mise en cache par le CDN');

  process.env.VERCEL_ANALYTICS_TOKEN = 'cle-test-secrete';
  h = charger(); appels = [];
  r = res(); await h(req('admin', { debut: ajouter(AUJ, -6), fin: AUJ }), r);
  const v = r.corps.vercel, p = v.periode;
  const depuis = ajouter(AUJ, -6) > '2026-12-01' ? ajouter(AUJ, -6) : '2026-12-01';
  const att = (pre) => VISITES.filter(x => x.jour >= depuis && x.chemin.startsWith(pre) && (x.env === 'production' || x.chemin.startsWith('/demo'))).reduce((a, x) => a + x.pv, 0);
  t(v.etat === 'ok' && p.totaux.visites === att('/') && p.totaux.site.visites === att('/site') && p.totaux.menus.visites === att('/menu') && p.totaux.demo.visites === att('/demo'), `7 jours : ${att('/')} visites = ${att('/site')} site + ${att('/menu')} menus + ${att('/demo')} démo (visites antérieures à la collecte exclues)`);
  const jAuj = p.serie.find(j => j.jour === AUJ);
  t(jAuj.visites === 14 && jAuj.site === 5 && jAuj.menus === 7 && jAuj.demo === 2 && jAuj.en_cours === true, 'série du jour : 14 visites (5 site + 7 menus + 2 démo), prévisualisation hors démo exclue, marquée « en cours »');
  t(p.serie.length === 7 && p.serie.filter(j => !j.mesure).every(j => j.visites === null), 'jours avant la collecte : null (jamais 0)');
  t(p.serie.filter(j => j.mesure).reduce((a, j) => a + j.visites, 0) === p.totaux.visites, 'somme de la série = total de la période');
  t(p.couverture.etat === (ajouter(AUJ, -6) < '2026-12-01' ? 'partielle' : 'complete'), 'couverture de la période correctement qualifiée');
  const dom = Object.fromEntries(p.domaines.map(d => [d.domaine + '|' + d.categorie, d.visites]));
  t(dom['www.terangaresto.com|menus'] === 4 && dom['www.resto-exemple.sn|menus'] === 3 && dom['www.terangaresto.com|site'] === 5 && dom['prévisualisation Vercel (démo)|demo'] === 2 && p.domaines.reduce((a, d) => a + d.visites, 0) === p.totaux.visites, 'répartition par domaine (site, menus, domaine personnalisé)');
  t(p.pages.find(x => x.chemin === '/menu/www.terangaresto.com/chez-awa').restaurant === 'chez-awa', 'pages : restaurant identifié');
  t(p.pays[0].valeur === 'SN' && p.appareils[0].valeur === 'mobile', 'pays et appareils transmis');
  t(v.reperes.aujourdhui.visites === 14 && v.reperes.quota.limite_hobby === 50000 && v.reperes.quota.evenements_projet >= 23, 'repères (aujourd’hui : 14 visites publiques) ; quota calculé sur tous les environnements (23 événements)');
  t(!appels.some(u => { const q = new URL(u).searchParams.get('since'); return q && q < ajouter(AUJ, -30); }), 'aucune requête au-delà des 31 jours autorisés');
  const dims = appels.filter(u => u.includes('/aggregate') && !['day'].includes(new URL(u).searchParams.get('by')));
  t(dims.length === 6 && dims.every(u => new URL(u).searchParams.get('until').endsWith('T23:59:59.999Z')) && appels.filter(u => u.includes('/count')).every(u => /^\d{4}-\d{2}-\d{2}$/.test(new URL(u).searchParams.get('until'))), 'bornes : journée entière pour les dimensions (horodatage) et les comptages (dates)');
  t(!JSON.stringify(r.corps).includes('cle-test-secrete'), 'la clé Vercel n’apparaît jamais dans la réponse');
  const nVercel = appels.filter(u => u.includes('api.vercel.com')).length;
  appels = []; r = res(); await h(req('admin', { debut: ajouter(AUJ, -6), fin: AUJ }), r);
  t(r.corps.vercel.depuis_cache === true && !appels.some(u => u.includes('api.vercel.com')), `2e ouverture : cache 1 h, Vercel non rappelé (1re ouverture : ${nVercel} appels)`);
  appels = []; r = res(); await h(req('admin', { debut: ajouter(AUJ, -6), fin: AUJ, actualiser: '1' }), r);
  t(!appels.some(u => u.includes('api.vercel.com')), '« Actualiser » moins de 5 min après : pas de nouvel appel Vercel');
  appels = []; r = res(); await h(req('admin', { debut: '2026-01-01', fin: '2026-01-31' }), r);
  t(r.corps.vercel.periode.couverture.etat === 'aucune' && r.corps.vercel.periode.totaux === null && r.corps.vercel.periode.serie.every(j => j.visites === null), 'période ancienne non mesurée : aucune valeur inventée');
  t(!appels.some(u => u.includes('/visits/') && new URL(u).searchParams.get('since') < ajouter(AUJ, -30)), 'période ancienne : Vercel jamais interrogé hors fenêtre');
  mode = { nonActive: true }; h = charger(); r = res(); await h(req('admin'), r); t(r.corps.vercel.etat === 'non_active', 'Analytics non activé : message clair');
  mode = { cleRefusee: true }; h = charger(); r = res(); await h(req('admin'), r); t(r.corps.vercel.etat === 'cle_refusee', 'clé refusée : message clair');
  const I = h._interne;
  t(I.moinsUnAn('2028-02-29') === '2027-02-28' && I.lundi('2026-12-03') === '2026-11-30', 'calendrier : année précédente (29 févr.) et lundi de la semaine');
  t(I.decrireChemin('Others').regroupe === true && I.decrireChemin('/menu').domaine === null, 'chemins « Others » et anciens chemins sans domaine gérés');
  console.log(`\n${ok} contrôles réussis`);
})().catch(e => { console.error('ÉCHEC', e.message); process.exit(1); });
