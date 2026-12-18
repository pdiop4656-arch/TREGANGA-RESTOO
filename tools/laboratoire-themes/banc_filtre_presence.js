// Banc LOCAL — filtre « Présence » de la liste des restaurants (fonction serveur réelle, base tl_ui).
const { sql, ADMIN, PROPRIO, execFileSync } = require('./banc_commun');
const psql = q => execFileSync('psql', ['-h', '/tmp/pgtl', '-p', '5499', '-U', 'postgres', '-d', 'tl_ui', '-qAt', '-v', 'ON_ERROR_STOP=1', '-c', q], { encoding: 'utf8' }).trim();
const id = c => `00000000-0000-4000-8000-0000000009${c}0`;
psql(`set session_replication_role = replica; delete from public.tr_presence_gestionnaires; delete from public.restaurants where id::text like '00000000-0000-4000-8000-0000000009%'`);
const R = [['a', 'pro', 'active', 1], ['b', 'free', 'trialing', 2], ['c', 'pro', 'active', 3], ['d', 'starter', 'expired', 4], ['e', 'free', 'trialing', 5], ['f', 'free', 'trialing', 6]];
R.forEach(([c, plan, st, j]) => psql(`insert into public.restaurants (id, name, slug, owner_id, plan, subscription_status, created_at) values ('${id(c)}', 'Banc ${c.toUpperCase()}', 'banc-${c}', '00000000-0000-0000-0000-0000000009${c}0', '${plan}', '${st}', '2026-12-0${j}')`));
psql(`insert into public.tr_presence_gestionnaires (user_id, restaurant_id, dernier_signal_le, fin_le) values
  ('00000000-0000-0000-0000-000000000a01', '${id('a')}', now() - interval '20 seconds', null),
  ('00000000-0000-0000-0000-000000000a02', '${id('b')}', now() - interval '8 minutes', null),
  ('00000000-0000-0000-0000-000000000a03', '${id('c')}', now() - interval '3 hours', null),
  ('00000000-0000-0000-0000-000000000a04', '${id('d')}', now() - interval '25 minutes', null),
  ('00000000-0000-0000-0000-000000000a05', '${id('e')}', now() - interval '30 seconds', now() - interval '10 seconds'),
  ('00000000-0000-0000-0000-000000000a06', '${id('e')}', now() - interval '5 days', null)`);
const L = a => { const r = sql(ADMIN, 'tr_admin_restaurants_presence', Object.assign({ p_search: 'banc' }, a)); if (!r.ok) return 'ERREUR ' + r.message; return r.data.rows.map(x => x.name.slice(-1).toLowerCase()).join(',') + ` (total ${r.data.total})`; };
const tests = [
  ['En ligne', { p_presence: 'en_ligne' }, 'a (total 1)'],
  ['Hors ligne', { p_presence: 'hors_ligne' }, 'f,e,d,c,b (total 5)'],
  ['Déconnexion récente : classement réel', { p_presence: 'recente' }, 'e,b,d,c (total 4)'],
  ['Premium + Actif + En ligne', { p_presence: 'en_ligne', p_plan: 'premium', p_status: 'active' }, 'a (total 1)'],
  ['Premium + Actif + Hors ligne', { p_presence: 'hors_ligne', p_plan: 'premium', p_status: 'active' }, 'c (total 1)'],
  ['Récente + Gratuit', { p_presence: 'recente', p_plan: 'free' }, 'e,b (total 2)'],
  ['Récente + dates 2026-12-03 → 2026-12-05', { p_presence: 'recente', p_from: '2026-12-03', p_to: '2026-12-05' }, 'e,d,c (total 3)'],
  ['Récente, page 2 (2 par page)', { p_presence: 'recente', p_page: 2, p_page_size: 2 }, 'd,c (total 4)'],
  ['Recherche par ID', { p_presence: 'hors_ligne', p_search: id('d') }, 'd (total 1)'],
];
let n = 0; for (const [nom, a, att] of tests) { const r = L(a); const ok = r === att; if (ok) n++; console.log((ok ? 'OK    ' : 'ECHEC ') + nom + ' → ' + r + (ok ? '' : `  (attendu ${att})`)); }
const der = sql(ADMIN, 'tr_admin_restaurants_presence', { p_presence: 'recente', p_search: 'banc' }).data.rows[0];
const s = Math.round((Date.now() - Date.parse(der.derniere_presence)) / 1000); const okd = s >= 8 && s <= 14; if (okd) n++;
console.log((okd ? 'OK    ' : 'ECHEC ') + `Dernière présence de E = déconnexion explicite (${s} s)`);
const g = sql(PROPRIO, 'tr_admin_restaurants_presence', { p_presence: 'en_ligne' }), an = sql(null, 'tr_admin_restaurants_presence', { p_presence: 'en_ligne' });
const okp = !g.ok && !an.ok; if (okp) n++; console.log((okp ? 'OK    ' : 'ECHEC ') + 'Gestionnaire et anonyme refusés');
console.log(`${n}/${tests.length + 2} vérifications réussies`);
