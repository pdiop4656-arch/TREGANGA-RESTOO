// Test local (SIMULATION) de l'affichage assets/js/admin/21-frequentation.js.
// Les données ci-dessous sont FICTIVES et servent uniquement à vérifier le rendu.
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const code = fs.readFileSync(path.join(__dirname, '../../assets/js/admin/21-frequentation.js'), 'utf8');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#039;' }[c]));
const ctx = { console, Intl, Date, Math, JSON, Number, String, Object, Array, Set, Map, URLSearchParams, sessionStorage: { getItem: () => null, setItem() {} },
  trAdminEscape: esc, trAdminStat: (l, v, h) => `<stat>${esc(l)}|${esc(v)}|${esc(h)}</stat>`, trAdminPanel: (t, b, d) => `<panel>${esc(t)}${b}</panel>` };
vm.createContext(ctx); vm.runInContext(code, ctx);
const AUJ = new Date().toISOString().slice(0, 10);
const aj = (j, n) => new Date(Date.parse(j + 'T00:00:00Z') + n * 86400000).toISOString().slice(0, 10);
const debut = aj(AUJ, -6);
const serie = []; for (let j = debut; j <= AUJ; j = aj(j, 1)) { const m = j >= aj(AUJ, -1); serie.push(m ? { jour: j, mesure: true, en_cours: j === AUJ, visites: 6, visiteurs: 4, site: 3, menus: 2, demo: 1 } : { jour: j, mesure: false, visites: null, visiteurs: null, site: null, menus: null, demo: null }); }
const cov = { etat: 'partielle', debut: aj(AUJ, -1), fin: AUJ, avant_collecte: true, hors_fenetre: false };
const rep = (v) => ({ debut: AUJ, fin: AUJ, couverture: { etat: 'complete', debut: AUJ, fin: AUJ }, visites: v, visiteurs: 2, moyenne_jour: v });
const d = {
  ok: true, genere_le: new Date().toISOString(), demande: { debut, fin: AUJ, comparer: 'precedente' },
  vercel: { etat: 'ok', active_le: '2026-12-01T13:05:58Z', debut_collecte: aj(AUJ, -1), fenetre: { debut: aj(AUJ, -30), fin: AUJ, jours: 31 }, lu_le: new Date().toISOString(), depuis_cache: false,
    reperes: { aujourdhui: rep(6), hier: rep(6), semaine: rep(12), mois: rep(12), annee: { ...rep(12), couverture: { etat: 'partielle', debut: aj(AUJ, -1), fin: AUJ } }, quota: { mois: AUJ.slice(0, 7), evenements_projet: 12, limite_hobby: 50000, pourcentage: 0, mois_complet: false, mesure_depuis: aj(AUJ, -1) } },
    periode: { debut, fin: AUJ, couverture: cov, totaux: { visites: 12, visiteurs: 8, site: { visites: 6, visiteurs: 4 }, menus: { visites: 4, visiteurs: 3 }, demo: { visites: 2, visiteurs: 1 } }, serie,
      pages: [{ chemin: '/menu/www.terangaresto.com/chez-awa', categorie: 'menus', domaine: 'www.terangaresto.com', restaurant: 'chez-awa', visites: 4, visiteurs: 3 }, { chemin: '/site/www.terangaresto.com', categorie: 'site', domaine: 'www.terangaresto.com', restaurant: null, visites: 6, visiteurs: 4 }],
      domaines: [{ domaine: 'www.terangaresto.com', categorie: 'site', visites: 6 }], referents: [{ valeur: 'google.com', visites: 5, visiteurs: 3 }], pays: [{ valeur: 'SN', visites: 10, visiteurs: 6 }], appareils: [{ valeur: 'mobile', visites: 9, visiteurs: 6 }], navigateurs: [], systemes: [],
      comparaison: { mode: 'precedente', debut: aj(debut, -7), fin: aj(debut, -1), couverture: { etat: 'aucune', raison: 'avant_collecte' }, totaux: null } } },
  inscriptions: { genere_le: new Date().toISOString(), comptes: { total: 75, premier: '2026-08-15T06:17:58Z', note: 'n1', par_jour: [{ jour: '2026-08-15', total: 16 }, { jour: AUJ, total: 2 }] }, restaurants: { total: 32, note: 'n2', par_jour: [{ jour: '2026-08-15', total: 8 }, { jour: aj(AUJ, -2), total: 1 }] } },
};
vm.runInContext(`trFreqState.debut='${debut}';trFreqState.fin='${AUJ}';`, ctx);
let n = 0; const t = (c, m) => { assert.ok(c, m); console.log('OK   ' + m); n++; };
const html = ctx.trFreqRendreSection(d, '');
t(!/undefined|NaN|\[object/.test(html), 'section : ni « undefined », ni « NaN », ni objet brut');
t(html.includes('Visites (pages vues)|12|'), 'total de la période affiché');
t(html.includes('impossible : les deux périodes ne sont pas entièrement mesurées'), 'comparaison incomplète signalée au lieu d’un pourcentage trompeur');
t(html.includes('Période mesurée partiellement'), 'couverture partielle expliquée');
t((html.match(/Non mesuré/g) || []).length >= 5, 'jours non mesurés affichés « Non mesuré », jamais 0');
t(html.includes('<svg') && html.includes('Pages les plus consultées') && html.includes('Menu « chez-awa »'), 'graphique, pages et restaurant');
t(html.includes('Sénégal (SN)') || html.includes('(SN)'), 'pays traduit');
t(html.includes('Mobile') && html.includes('google.com'), 'appareils et référents');
t(html.includes('Nouveaux comptes sur la période|2|') && html.includes('Nouveaux restaurants sur la période*|1|'), 'inscriptions de la période (comptes et restaurants séparés)');
t(html.includes('historique <strong>incomplet</strong>') && html.includes('Un compte n’est pas un restaurant'), 'historique incomplet et distinction comptes/restaurants');
t(/50[\s\u202f\u00a0]000/.test(html) && html.includes('partagé par tous les projets'), 'quota Hobby affiché');
t(html.includes('Exporter en CSV') && html.includes('Actualiser') && html.includes('Données Vercel lues le'), 'export, actualisation manuelle, dernière lecture');
const csv = ctx.trFreqConstruireCsv(d);
const lignes = csv.split('\r\n');
t(csv.startsWith('﻿') && lignes.some(l => l.startsWith(debut + ';non;;;;;;')), 'CSV : jours non mesurés vides (pas 0)');
t(lignes.some(l => l === `${AUJ};oui;6;3;2;1;4;2;0`), 'CSV : ligne du jour exacte (visites, catégories, inscriptions)');
t(lignes.some(l => l.startsWith('/menu/www.terangaresto.com/chez-awa;')), 'CSV : pages détaillées');
for (const etat of ['cle_absente', 'non_active', 'cle_refusee']) {
  const h = ctx.trFreqRendreSection({ ...d, vercel: { etat } }, '');
  t(h.includes('tr-admin-empty') && !h.includes('Visites (pages vues)') && h.includes('Restaurants enregistrés|32|'), `état « ${etat} » : message clair, aucun chiffre de visite, plateforme toujours affichée`);
}
t(ctx.trFreqRendreSection(null, 'Erreur X').includes('Erreur X'), 'erreur réseau : message et bouton Réessayer');
const res = ctx.trFreqResume(d, '');
t(res.includes('Visites aujourd’hui|6|') && !/undefined|NaN/.test(res), 'résumé de la Vue d’ensemble');
// Préréglages de période
const b = (p) => ctx.trFreqBornes(p).join('→');
t(b('aujourdhui') === `${AUJ}→${AUJ}` && b('30j') === `${aj(AUJ, -29)}→${AUJ}` && b('mois').startsWith(AUJ.slice(0, 7) + '-01'), 'préréglages : aujourd’hui, 30 jours, mois');
const y = Number(AUJ.slice(0, 4));
t(b('annee_prec') === `${y - 1}-01-01→${y - 1}-12-31` && b('annee') === `${y}-01-01→${AUJ}`, 'préréglages : année et année précédente');
const mp = ctx.trFreqBornes('mois_prec');
t(mp[0].endsWith('-01') && aj(mp[1], 1).endsWith('-01') && mp[1] < AUJ.slice(0, 7) + '-01', 'préréglage : mois précédent complet');
const sem = ctx.trFreqBornes('semaine')[0];
t(new Date(sem + 'T00:00:00Z').getUTCDay() === 1, 'préréglage : semaine commençant le lundi');
for (const r of ['semaine', 'mois', 'annee']) {
  vm.runInContext(`trFreqState.regroupement='${r}'`, ctx);
  const h = ctx.trFreqRendreSection(d, '');
  const g = vm.runInContext(`trFreqRegrouper(${JSON.stringify(serie)},['visites'])`, ctx);
  const somme = g.lignes.reduce((a, l) => a + (l.visites || 0), 0);
  t(!/undefined|NaN/.test(h) && somme === 12 && h.includes('ne s’additionnent pas'), `regroupement « ${r} » : total conservé (12), visiteurs uniques non cumulés`);
}
vm.runInContext(`trFreqState.regroupement='auto'`, ctx);
console.log(`\n${n} contrôles réussis`);
