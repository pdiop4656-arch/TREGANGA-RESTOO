// Test local (SIMULATION) du filtre de mesure inséré dans index.html (beforeSend).
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const html = fs.readFileSync(path.join(__dirname, '../../index.html'), 'utf8');
const bloc = html.match(/<script>\s*\(function\(\)\{\s*var envoye=false;[\s\S]*?<\/script>/);
assert.ok(bloc, 'bloc de mesure introuvable');
const code = bloc[0].replace(/^<script>/, '').replace(/<\/script>$/, '');
assert.ok(html.includes('<script defer src="/_vercel/insights/script.js"></script>'), 'script Vercel absent');
function essai(url, session = false, evts = [{ type: 'pageview', url }]) {
  const u = new URL(url);
  const stockage = session ? { 'sb-nkbvzfdnhsyyjrwwtjfc-auth-token': '{"x":1}' } : { autre: '1' };
  const localStorage = { get length() { return Object.keys(stockage).length; }, key: i => Object.keys(stockage)[i], getItem: k => stockage[k] ?? null };
  const window = {};
  const ctx = { window, location: { hostname: u.hostname, search: u.search, origin: u.origin }, localStorage, URLSearchParams };
  vm.runInNewContext(code, ctx);
  const beforeSend = window.vaq.find(a => a[0] === 'beforeSend')[1];
  return evts.map(e => { const r = beforeSend(e); return r ? new URL(r.url).pathname : null; });
}
let ok = 0; const t = (c, m) => { assert.ok(c, m); console.log('OK   ' + m); ok++; };
t(essai('https://www.terangaresto.com/')[0] === '/site/www.terangaresto.com', 'accueil public → /site/<domaine>');
t(essai('https://terangaresto.com/?ambassador=ABC')[0] === '/site/terangaresto.com', 'lien ambassadeur → /site/<domaine> (code ambassadeur jamais transmis)');
t(essai('https://www.terangaresto.com/?resto=chez-awa')[0] === '/menu/www.terangaresto.com/chez-awa', 'menu ?resto= → /menu/<domaine>/<restaurant>');
t(essai('https://www.terangaresto.com/?resto=%3Cscript%3E"x')[0] === '/menu/www.terangaresto.com/scriptx', 'identifiant de restaurant nettoyé (aucun caractère dangereux)');
t(essai('https://chez-awa.terangaresto.com/')[0] === '/menu/chez-awa.terangaresto.com', 'sous-domaine restaurant → /menu/<sous-domaine>');
t(essai('https://www.restaurant-exemple.sn/')[0] === '/menu/www.restaurant-exemple.sn', 'domaine personnalisé → /menu/<domaine personnalisé>');
t(essai('https://www.terangaresto.com/?demo=1')[0] === '/demo/www.terangaresto.com', 'démonstration → /demo/<domaine>');
t(essai('https://www.terangaresto.com/?admin=1')[0] === null, 'administration → non comptée');
t(essai('https://www.terangaresto.com/?page=orders')[0] === null, 'gestionnaire (?page=) → non compté');
t(essai('https://www.terangaresto.com/', true)[0] === null, 'personne connectée sur l’accueil (gestionnaire/admin) → non comptée');
t(essai('https://www.terangaresto.com/?resto=chez-awa', true)[0] === '/menu/www.terangaresto.com/chez-awa', 'menu ouvert par une personne connectée → compté comme menu');
t(essai('https://treganga-restoo-git-main-jawliner-senegal.vercel.app/')[0] === null, 'URL technique Vercel → non comptée');
t(essai('http://localhost:3000/')[0] === null, 'développement local → non compté');
const seq = essai('https://www.terangaresto.com/', false, [{ type: 'pageview', url: 'https://www.terangaresto.com/' }, { type: 'pageview', url: 'https://www.terangaresto.com/?x' }, { type: 'event', url: 'https://www.terangaresto.com/' }]);
t(seq[0] === '/site/www.terangaresto.com' && seq[1] === null && seq[2] === null, 'une seule page vue par chargement, aucun événement personnalisé');
console.log(`\n${ok} contrôles réussis`);
