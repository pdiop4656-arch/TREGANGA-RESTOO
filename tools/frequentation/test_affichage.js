// Test local (SIMULATION) de l'affichage assets/js/admin/21-frequentation.js avec des données fictives.
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const code = fs.readFileSync(path.join(__dirname, '../../assets/js/admin/21-frequentation.js'), 'utf8');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#039;' }[c]));
const ctx = { console, Intl, Date, Math, JSON, Number, String, Object, Array, Set, sessionStorage: { getItem: () => null, setItem() {} },
  trAdminEscape: esc, trAdminStat: (l, v, h) => `<stat>${esc(l)}|${esc(v)}|${esc(h)}</stat>`, trAdminPanel: (t, b, d) => `<panel>${esc(t)}${b}</panel>` };
vm.createContext(ctx); vm.runInContext(code, ctx);
const auj = new Date().toISOString().slice(0, 10);
const jours = []; for (let d = new Date('2026-12-01T00:00:00Z'); d.toISOString().slice(0, 10) <= auj; d = new Date(d.getTime() + 86400000)) jours.push({ jour: d.toISOString().slice(0, 10), visites: 3, visiteurs: 2, visiteurs_connus: true, site: 1, menus: 2, demo: 0 });
const ok = { etat: 'ok', active_le: '2026-12-01T13:00:00Z', debut_mesure: '2026-12-01', fenetre: { debut: '2026-12-01', fin: auj, conservation_jours: 30 }, jours, lu_le: new Date().toISOString() };
const insc = { genere_le: new Date().toISOString(), comptes: { total: 75, premier: '2026-08-15T06:17:58Z', note: 'n1', par_mois: [{ mois: '2026-08', total: 16 }, { mois: '2026-09', total: 39 }, { mois: '2026-10', total: 18 }, { mois: '2026-11', total: 2 }] }, restaurants: { total: 32, note: 'n2', par_mois: [{ mois: '2026-08', total: 8 }, { mois: '2026-09', total: 23 }, { mois: '2026-11', total: 1 }] } };
let n = 0; const t = (c, m) => { assert.ok(c, m); console.log('OK   ' + m); n++; };
const v = ctx.trFreqBlocVisites(ok);
t(!/undefined|NaN/.test(v), 'bloc visites : ni « undefined » ni « NaN »');
t(v.includes('Visites aujourd’hui|3|'), 'visites du jour affichées');
t(v.includes('<svg') && v.includes('<table'), 'graphique et tableau présents');
t(/Visites hier\|—\|Avant le début/.test(v) === (auj === '2026-12-01'), 'hier avant le début de la collecte : « — », jamais 0 inventé');
t(v.includes('aucune donnée avant cette date'), 'date de début de collecte indiquée');
t(v.includes('une même personne revenue plusieurs jours compte plusieurs fois'), 'visiteurs uniques présentés comme estimation');
const p = ctx.trFreqBlocPlateforme(insc, null);
t(!/undefined|NaN/.test(p), 'bloc plateforme : ni « undefined » ni « NaN »');
t(p.includes('<td>75</td>') && p.includes('<td>32</td>'), 'cumuls finaux : 75 comptes, 32 restaurants');
t(p.includes('incomplet'), 'historique des restaurants marqué incomplet');
for (const etat of ['cle_absente', 'non_active', 'cle_refusee']) t(ctx.trFreqBlocVisites({ etat }).includes('tr-admin-empty'), `état « ${etat} » : message, aucun chiffre`);
t(ctx.trFreqBlocPlateforme(null, 'Erreur X').includes('Erreur X'), 'inscriptions indisponibles : message');
console.log(`\n${n} contrôles réussis`);
