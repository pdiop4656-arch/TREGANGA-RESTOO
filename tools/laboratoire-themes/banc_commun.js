// Banc d'interface LOCAL du Laboratoire de thèmes (Playwright).
// - Sert le dépôt sous un nom d'hôte de prévisualisation Vercel FICTIF (jamais contacté) ;
// - le mode démonstration existant (assets/js/demo/simulation.js) fournit session et données fictives ;
// - les appels aux fonctions du Laboratoire (tr_theme_*, tr_admin_theme_*) sont exécutés sur une base
//   PostgreSQL LOCALE où la migration préparée est appliquée (aucune requête vers Supabase ni Vercel).
// Usage : node banc_ui.js <dossier_sortie>
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path'), { execFileSync } = require('child_process');
const ROOT = path.resolve(__dirname, '../..'), OUT = process.argv[2] || '/tmp/banc_ui';
const NM = process.env.BANC_NM || '/home/claude/banc_nm/node_modules/';
const HOTE = 'treganga-restoo-banc1-jawliner-senegal.vercel.app';
const ADMIN = '00000000-0000-0000-0000-00000000a001', PROPRIO = '00000000-0000-0000-0000-00000000b0b0';
fs.mkdirSync(OUT, { recursive: true });
const journal = { appels: [], erreurs: [], etapes: [] };
function sql(user, fn, args) {
  const q = `select banc.appel(${user ? `'${user}'` : 'null'}, '${fn.replace(/'/g, '')}', $j$${JSON.stringify(args || {})}$j$::jsonb)`;
  const out = execFileSync('psql', ['-h', '/tmp/pgtl', '-p', '5499', '-U', 'postgres', '-d', 'tl_ui', '-At', '-f', '-'], { encoding: 'utf8', input: q, maxBuffer: 64 * 1024 * 1024 });
  return JSON.parse(out.trim());
}
async function contexte(browser, mode, mobile) {
  const ctx = await browser.newContext({ viewport: mobile ? { width: 390, height: 844 } : { width: 1440, height: 950 }, deviceScaleFactor: 1 });
  // Le mode démonstration est chargé par chargeur.js (?demo=...). On intercale ici, AVANT et APRÈS lui,
  // un relais qui envoie UNIQUEMENT les fonctions du Laboratoire vers le pont local (le reste reste simulé).
  await ctx.addInitScript(() => {
    const natif = window.fetch.bind(window); let courant = natif;
    const relais = function (input, init) {
      const url = typeof input === 'string' ? input : (input && input.url) || '';
      const m = /\/rest\/v1\/rpc\/(tr_theme_[a-z_]+|tr_admin_theme_[a-z_]+|tr_admin_themes_[a-z_]+|tr_sections_vitrine|tr_admin_sections?_[a-z_]+|tr_admin_controle_[a-z_]+|tr_admin_presence_restaurants|tr_admin_restaurants_presence|tr_admin_presence|tr_presence_signal|tr_theme_perso_[a-z_]+|tr_reserver|tr_reservations?_[a-z_]+|tr_comm_[a-z_]+)/.exec(url);
      if (m) {
        const h = init && init.headers; let auth = '';
        try { auth = h ? (typeof h.get === 'function' ? h.get('authorization') : (h.Authorization || h.authorization)) || '' : ''; } catch (e) {}
        return natif('https://banc-themes.invalid/rpc/' + m[1], { method: 'POST', body: init && init.body, headers: { 'content-type': 'application/json', 'x-banc-auth': auth } });
      }
      if (!/\.supabase\.(co|in)\//.test(url)) return natif(input, init); // fichiers du site : jamais via la simulation (évite une boucle relais ↔ simulation)
      return courant.apply(this, arguments);
    };
    Object.defineProperty(window, 'fetch', { configurable: true, get() { return relais; }, set(v) { courant = v; } });
  });
  await ctx.route('**/*', async route => {
    const req = route.request(), u = new URL(req.url());
    if (u.hostname === 'banc-themes.invalid') {
      const fn = u.pathname.split('/').pop(); let args = {}; try { args = JSON.parse(req.postData() || '{}'); } catch (e) {}
      const auth = req.headers()['x-banc-auth'] || '';
      const user = mode !== 'vitrine' && /\.demo$/.test(auth) ? (mode === 'admin' ? ADMIN : PROPRIO) : null;
      const r = sql(user, fn, args); journal.appels.push({ fn, user: user ? (user === ADMIN ? 'admin' : 'proprietaire') : 'anon', ok: r.ok, msg: r.ok ? '' : r.message });
      const h = { 'access-control-allow-origin': '*', 'content-type': 'application/json' };
      if (!r.ok) return route.fulfill({ status: r.code === '42501' ? 403 : 400, headers: h, body: JSON.stringify({ code: r.code, message: r.message }) });
      return route.fulfill({ status: 200, headers: h, body: JSON.stringify(r.data) });
    }
    if (u.hostname === HOTE) {
      let p = decodeURIComponent(u.pathname); if (p === '/') p = '/index.html';
      const f = path.join(ROOT, p);
      if (fs.existsSync(f) && fs.statSync(f).isFile()) {
        const ct = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.json': 'application/json' }[path.extname(f)] || 'application/octet-stream';
        return route.fulfill({ status: 200, contentType: ct, body: fs.readFileSync(f) });
      }
      return route.fulfill({ status: 404, body: '' });
    }
    if (u.hostname === 'cdn.jsdelivr.net' && req.url().includes('supabase-js')) return route.fulfill({ status: 200, contentType: 'text/javascript', headers: { 'access-control-allow-origin': '*' }, body: fs.readFileSync(NM + '@supabase/supabase-js/dist/umd/supabase.js') });
    if (u.hostname === 'cdn.jsdelivr.net') return route.fulfill({ status: 200, contentType: 'text/javascript', body: '' });
    if (req.resourceType() === 'stylesheet' || req.resourceType() === 'font') return route.fulfill({ status: 200, contentType: 'text/css', body: '' });
    if (req.resourceType() === 'image') return route.fulfill({ status: 200, contentType: 'image/png', body: fs.readFileSync(path.join(ROOT, 'assets/images/logo-admin.png')) });
    return route.abort();
  });
  const page = await ctx.newPage();
  page.on('pageerror', e => journal.erreurs.push(`[${mode}] ${String(e.message || e).slice(0, 300)}`));
  page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|ERR_FAILED|net::/.test(m.text())) journal.erreurs.push(`[${mode} console] ${m.text().slice(0, 200)}`); });
  return { ctx, page };
}
async function etape(page, nom, fn, capture) {
  const avant = journal.erreurs.length; let ok = true, detail = '';
  try { const r = await fn(); if (r !== undefined) detail = typeof r === 'string' ? r : JSON.stringify(r); } catch (e) { ok = false; detail = String(e.message || e).slice(0, 300); }
  await page.waitForTimeout(400);
  if (capture) await page.screenshot({ path: path.join(OUT, capture + '.png'), fullPage: false });
  journal.etapes.push({ nom, ok: ok && journal.erreurs.length === avant, detail, erreurs: journal.erreurs.slice(avant) });
}
const attendre = (page, fn, arg, ms = 15000) => page.waitForFunction(fn, arg, { timeout: ms });
const debordement = page => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);

module.exports = { chromium, fs, path, execFileSync, ROOT, OUT, HOTE, ADMIN, PROPRIO, journal, sql, contexte, etape, attendre, debordement };
