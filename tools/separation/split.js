// Découpage de index.html (commit a816971) en ressources séparées.
// Usage : node split.js <index.html d'origine> <dossier de sortie> <coverage vitrine...> -- <coverage app...>
// Ne modifie aucune logique : déplace le texte des déclarations, remplace les images
// base64 par des fichiers, et génère un chargeur qui choisit les niveaux selon l'URL.
'use strict';
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const acorn = require('acorn'), walk = require('acorn-walk');

const [SRC, OUT, ...rest] = process.argv.slice(2);
const sep = rest.indexOf('--');
const sep2 = rest.indexOf('--', sep + 1);
const covStore = rest.slice(0, sep), covApp = rest.slice(sep + 1, sep2 < 0 ? undefined : sep2), covAdminFiles = sep2 < 0 ? [] : rest.slice(sep2 + 1);
const html = fs.readFileSync(SRC, 'utf8');
const lines = html.split('\n');
const lineStart = []; { let o = 0; for (const l of lines) { lineStart.push(o); o += l.length + 1; } }
const lineOf = off => { let lo = 0, hi = lineStart.length - 1; while (lo < hi) { const m = (lo + hi + 1) >> 1; if (lineStart[m] <= off) lo = m; else hi = m - 1; } return lo + 1; };
const hash = buf => crypto.createHash('sha256').update(buf).digest('hex').slice(0, 10);
const rm = d => fs.rmSync(d, { recursive: true, force: true });
rm(path.join(OUT, 'assets')); fs.mkdirSync(OUT, { recursive: true });
const write = (rel, content) => { const f = path.join(OUT, rel); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, content); return '/' + rel + '?v=' + hash(Buffer.from(content)); };

// ---------- 1. Images base64 -> fichiers ----------
const IMG_NAMES = { 55: 'og-terangaresto.jpg', 67: 'icone-terangaresto-512.png', 68: 'icone-terangaresto-512.png', 1218: 'logo-admin.png',
  6256: 'logo-terangaresto.png', 6257: 'wave.png', 6258: 'orange-money.png', 7086: 'paiement-mobile-wave', 7087: 'paiement-mobile-orange-money',
  12901: 'logo-whatsapp.png', 12902: 'logo-gmail', 14105: 'icone-apple-touch.png' };
const imgUrl = {};
let body = html.replace(/data:image\/([a-z]+);base64,([A-Za-z0-9+/=]{2000,})/g, (m, type, data, off) => {
  const ln = lineOf(off); const buf = Buffer.from(data, 'base64');
  const ext = type === 'jpeg' ? 'jpg' : type;
  let name = IMG_NAMES[ln] || ('image-' + ln); name = name.replace(/\.(png|jpg|webp)$/, '') + '.' + ext;
  const url = write('assets/images/' + name, buf); imgUrl[ln] = url;
  return ln === 55 ? 'https://www.terangaresto.com' + url : url; // og:image doit être absolue
});
// les décalages ont changé : on retravaille sur le texte sans base64, ligne par ligne inchangée
const L = body.split('\n');
if (L.length !== lines.length) throw new Error('nombre de lignes modifié');
const seg = (a, b) => L.slice(a - 1, b).join('\n');

// ---------- 2. Blocs ----------
const BLOCKS = [ // ligne de début du contenu <script>, nom, niveau "maison"
  [2752, '01-supabase-init', 'commun'], [2950, '02-session-donnees', 'commun'], [5994, '03-ecran-chargement', 'commun'],
  [6027, '04-connexion', 'commun'], [6253, '05-icones-logos', 'commun'], [6491, '06-etat-application', 'commun'],
  [7734, '07-accueil-tarifs', 'commun'], [7882, '08-onboarding', 'commun'], [8846, '09-vitrine', 'commun'],
  [9881, '10-navigation-domaines', 'gestionnaire'], [10961, '11-catalogue-clients', 'gestionnaire'],
  [12061, '12-personnel-parametres', 'gestionnaire'], [14085, '13-initialisation', 'commun'],
  [14340, '14-assistant-ia', 'gestionnaire', 'module'], [15067, '15-ambassadeurs', 'gestionnaire']];
const ADMIN_REGION = [4691, 5837]; // ADMINISTRATION PRIVÉE dans le bloc 2950 (avant restoreSession)
const RANK = { commun: 0, gestionnaire: 1, admin: 2 };
const scripts = [];
for (const m of body.matchAll(/<script([^>]*)>([\s\S]*?)<\/script>/g)) scripts.push({ ln: lineOf(m.index), attrs: m[1], text: m[2], start: m.index, end: m.index + m[0].length });
// lineOf utilise les offsets d'origine : recalcule pour le texte courant
{ const st = []; let o = 0; for (const l of L) { st.push(o); o += l.length + 1; } for (const s of scripts) { let lo = 0, hi = st.length - 1; while (lo < hi) { const m = (lo + hi + 1) >> 1; if (st[m] <= s.start) lo = m; else hi = m - 1; } s.ln = lo + 1; } }

const units = []; // {block, idx, text, kind, names, refsNow, refsLater, tier, fnName, absStart}
const blocks = BLOCKS.map(([startLn, name, home, type]) => {
  const s = scripts.find(x => x.ln === startLn && x.text.trim());
  if (!s) throw new Error('bloc introuvable ' + startLn);
  const src = s.text; const isModule = type === 'module';
  const blk = { startLn, name, home, isModule, src, units: [], scriptLn: s.ln };
  const ast = acorn.parse(src, { ecmaVersion: 'latest', sourceType: isModule ? 'module' : 'script', allowHashBang: true, locations: false });
  let prev = 0;
  ast.body.forEach((node, i) => {
    const end = (i === ast.body.length - 1) ? src.length : node.end;
    const text = src.slice(prev, end); prev = end;
    const u = { block: blk, idx: i, text, node, names: new Set(), fnName: null, kind: node.type, srcStart: node.start, srcEnd: node.end };
    if (node.type === 'FunctionDeclaration') { u.fnName = node.id.name; u.names.add(node.id.name); }
    else if (node.type === 'ClassDeclaration') u.names.add(node.id.name);
    else if (node.type === 'VariableDeclaration') for (const d of node.declarations) walk.fullAncestor(d.id, (n) => { if (n.type === 'Identifier') u.names.add(n.name); });
    // window.X = ... au niveau supérieur ou dans une IIFE : nom global exposé
    walk.simple(node, { AssignmentExpression(a) { if (a.left.type === 'MemberExpression' && !a.left.computed && a.left.object.type === 'Identifier' && a.left.object.name === 'window') {
      const r = a.right; const fnLike = /Function/.test(r.type) || r.type === 'Identifier';
      if (fnLike) (u.exposes ||= new Map()).set(a.left.property.name, r.type === 'Identifier' ? r.name : null); } } });
    // références : immédiates (exécutées au chargement) / différées (dans une fonction)
    u.refsNow = new Set(); u.refsLater = new Set();
    walk.fullAncestor(node, (n, st, anc) => {
      if (n.type !== 'Identifier') return;
      const p = anc[anc.length - 2];
      if (p && p.type === 'MemberExpression' && p.property === n && !p.computed) return;
      if (p && (p.type === 'Property' || p.type === 'MethodDefinition' || p.type === 'PropertyDefinition') && p.key === n && !p.computed && !p.shorthand) return;
      const deferred = anc.slice(0, -1).some(a => /Function/.test(a.type));
      (deferred || node.type === 'FunctionDeclaration' ? u.refsLater : u.refsNow).add(n.name);
    });
    // références textuelles (gestionnaires onclick dans des chaînes) — servent aux bouchons
    u.words = new Set(text.match(/[A-Za-z_$][\w$]*/g) || []);
    const absLine = blk.scriptLn + src.slice(0, node.start).split('\n').length - 1;
    u.line = absLine;
    let tier = home;
    if (startLn === 2950 && absLine >= ADMIN_REGION[0] && absLine <= ADMIN_REGION[1]) tier = 'admin';
    u.homeTier = tier; blk.units.push(u); units.push(u);
  });
  return blk;
});

// ---------- 3. Mesures d'exécution (coverage) ----------
function covered(files) {
  const set = new Set(); // "bloc:nom"
  for (const f of files) for (const e of JSON.parse(fs.readFileSync(f, 'utf8')).coverage || []) {
    // retrouve le bloc par son texte d'origine
    const origText = e.source;
    const blk = blocks.find(b => b.origText === origText) || blocks.find(b => origSources.get(b.startLn) === origText);
    if (!blk) continue;
    for (const fn of e.functions) if (fn.name) set.add(blk.startLn + ':' + fn.name);
  }
  return set;
}
// textes d'origine (avant remplacement base64) pour l'appariement avec la coverage
const origSources = new Map();
for (const m of html.matchAll(/<script([^>]*)>([\s\S]*?)<\/script>/g)) { const ln = lineOf(m.index); const b = BLOCKS.find(x => x[0] === ln || x[0] === ln + 1); if (b) origSources.set(b[0], m[2]); }
const covS = covered(covStore), covA = covered(covApp), covAd = covered(covAdminFiles);
// Fonctions de la vitrine forcées dans le niveau commun (déclenchées par des gestionnaires
// d'événements du formulaire de commande, des avis ou par Realtime, difficiles à couvrir en test).
const FORCE_VITRINE = new Set(['availablePaymentMethods','ckField','ckNext','ckPrev','ckPhoneInput','ckTableInput','closePrivacyPolicy',
  'deliveryModeAllowsCashOnDelivery','enabledDeliveryModes','refreshRestaurantAfterLocalOrderSignal','setReviewRating','submitReview',
  'scrollToId','publicRestaurantUrl','markPublicLoadError','getPublicSiteOrigin','isPremiumActive','supabaseErrorFr','isAccessBlocked']);
const isCov0 = (u, set) => u.fnName && set.has(u.block.startLn + ':' + u.fnName);
const isCov = (u, set) => isCov0(u, set) || (set === covS && u.fnName && FORCE_VITRINE.has(u.fnName));

// ---------- 4. Attribution des niveaux ----------
// Règle : une unité descend au niveau le plus bas qui en a besoin.
//  - fonctions : selon exécution mesurée (vitrine -> commun, app -> gestionnaire)
//  - unités non-fonctions des blocs "commun" restent commun (code exécuté au chargement)
//  - dépendances : variables/classes référencées -> même niveau ; fonctions référencées
//    au chargement -> même niveau ; fonctions référencées en différé -> seulement si exécutées
const decl = new Map(); for (const u of units) for (const n of u.names) { if (!decl.has(n)) decl.set(n, []); decl.get(n).push(u); }

for (const u of units) {
  if (u.fnName) {
    let t = u.homeTier;
    if (RANK[t] > 0 && isCov(u, covS)) t = 'commun';
    else if (u.homeTier === 'commun' && !isCov(u, covS)) t = isCov(u, covA) ? 'gestionnaire' : 'gestionnaire';
    else if (u.homeTier === 'admin' && isCov(u, covA)) t = 'gestionnaire';
    if (u.homeTier === 'admin' && isCov(u, covS)) t = 'commun';
    u.tier = t;
  } else u.tier = u.homeTier;
}
// les fonctions du niveau commun non exécutées sur la vitrine restent "gestionnaire" (chargées hors vitrine)
let changed = true;
const lower = (u, t) => { if (RANK[t] < RANK[u.tier]) { u.tier = t; changed = true; } };
while (changed) {
  changed = false;
  for (const u of units) {
    const mine = u.tier;
    const visit = (name, deferred) => {
      for (const d of decl.get(name) || []) {
        if (d === u || d.block.isModule) continue;
        if (!d.fnName) lower(d, mine);
        else if (!deferred) lower(d, mine);
        else if (mine === 'commun' && isCov(d, covS)) lower(d, 'commun');
        else if (mine === 'gestionnaire' && (isCov(d, covA) || isCov(d, covS))) lower(d, 'gestionnaire');
      }
    };
    u.refsNow.forEach(n => visit(n, false)); u.refsLater.forEach(n => visit(n, true));
  }
  // fonctions déclarées plusieurs fois : les définitions postérieures ne peuvent pas être plus hautes
  for (const [n, ds] of decl) if (ds.length > 1) { let best = 'admin'; for (const d of ds) { if (RANK[d.tier] < RANK[best]) best = d.tier; } for (const d of ds) if (d.fnName) lower(d, best); }
}
// Les modules et IIFE restent entiers : une unité module est indivisible
for (const b of blocks) if (b.isModule) for (const u of b.units) u.tier = b.home;

// ---------- 4b. Niveau partagé (application + administration) ----------
// L'administration ne charge pas le gestionnaire : seules les unités du gestionnaire dont elle a
// besoin (connexion, module ambassadeurs, fonctions exécutées dans les parcours admin) passent
// dans « partage », chargé par l'application ET par l'administration.
const PARTAGE_BLOCS = new Set(['04-connexion', '15-ambassadeurs']);
for (const u of units) if (u.tier === 'gestionnaire' && !u.block.isModule && (PARTAGE_BLOCS.has(u.block.name) || isCov0(u, covAd))) u.tier = 'partage';
{ let ch = true; while (ch) { ch = false;
  for (const u of units) {
    if (u.tier !== 'partage' && u.tier !== 'admin') continue;
    const visit = (name, deferred) => { for (const d of decl.get(name) || []) {
      if (d === u || d.block.isModule || d.tier !== 'gestionnaire') continue;
      if (!d.fnName || !deferred || isCov0(d, covAd)) { d.tier = 'partage'; ch = true; } } };
    u.refsNow.forEach(n => visit(n, false)); u.refsLater.forEach(n => visit(n, true));
  }
  for (const [n, ds] of decl) if (ds.length > 1 && ds.every(d => d.fnName)) { const ts = new Set(ds.map(d => d.tier));
    if (ts.size > 1 && !ts.has('commun') && [...ts].some(t => t !== 'partage')) { for (const d of ds) if (d.tier !== 'partage') { d.tier = 'partage'; ch = true; } } }
} }

// ---------- 5. Écriture des fichiers JS ----------
const manifest = []; // {bloc, niveau, url, module}
for (const b of blocks) {
  for (const tier of ['commun', 'partage', 'gestionnaire', 'admin']) {
    const us = b.units.filter(u => u.tier === tier); if (!us.length) continue;
    let text = us.map(u => u.text).join('');
    if (tier !== 'commun' || us.length !== b.units.length) text = `/* TerangaResto — ${b.name} (niveau ${tier}). Extrait de index.html (a816971), ordre d'origine conservé. */\n` + text;
    const rel = `assets/js/${tier}/${b.name}${tier === 'commun' ? '' : '.' + tier}.js`.replace(/\.(gestionnaire|admin|partage)\.js$/, '.js');
    const url = write(rel, text);
    manifest.push({ bloc: b.name, niveau: tier, url, module: !!b.isModule, bytes: Buffer.byteLength(text) });
  }
}

// ---------- 6. Bouchons (filet de sécurité) ----------
// fonctions d'un niveau non chargé, citées (même dans une chaîne onclick) par du code ou du HTML chargé
const htmlNoScript = body.replace(/<script[^>]*>[\s\S]*?<\/script>/g, '').replace(/<style[^>]*>[\s\S]*?<\/style>/g, '');
const htmlWords = new Set(htmlNoScript.match(/[A-Za-z_$][\w$]*/g) || []);
function stubsFor(loadedTiers) {
  const words = new Set(htmlWords);
  for (const u of units) if (loadedTiers.includes(u.tier)) u.words.forEach(w => words.add(w));
  const out = {};
  for (const u of units) {
    if (loadedTiers.includes(u.tier) || u.block.isModule) continue;
    const ex = [...(u.fnName ? [u.fnName] : []), ...[...(u.exposes || new Map())].filter(([n, id]) => id === null || (decl.get(id) || []).some(d => d.fnName === id)).map(([n]) => n)];
    for (const n of ex) if (words.has(n)) {
      if ((decl.get(n) || []).some(d => loadedTiers.includes(d.tier))) continue; // déjà défini
      (out[u.tier] ||= new Set()).add(n);
    }
  }
  return Object.fromEntries(Object.entries(out).map(([k, v]) => [k, [...v].sort()]));
}
const stubs = { vitrine: stubsFor(['commun']), application: stubsFor(['commun', 'partage', 'gestionnaire']), admin: stubsFor(['commun', 'partage', 'admin']) };

// ---------- 7. CSS ----------
const styleBlocks = [...body.matchAll(/<style([^>]*)>([\s\S]*?)<\/style>/g)].map(m => ({ ln: L.length && body.slice(0, m.index).split('\n').length, attrs: m[1], css: m[2], id: (m[1].match(/id="([^"]+)"/) || [])[1] }));
const inJsString = s => scripts.some(sc => sc.ln < s.ln && s.ln < sc.ln + sc.text.split('\n').length);
const realStyles = styleBlocks.filter(s => !inJsString(s));
// niveau CSS par ligne d'origine (portée vérifiée des sélecteurs) ; le reste est commun
const CSS_TIER = { 1236: 'admin', 14250: 'gestionnaire', 14882: 'partage', 14980: 'admin', 16212: 'partage', 16298: 'partage', 16443: 'admin', 16505: 'admin' };
const head = realStyles.filter(s => s.ln < 500), bodyS = realStyles.filter(s => s.ln > 500);
const cssJoin = arr => arr.map(s => `/* <style${s.attrs}> (ligne ${s.ln} d'origine) */\n${s.css}\n`).join('');
const cssFiles = { entete: write('assets/css/commun-entete.css', cssJoin(head)) };
// corps : on conserve l'ordre exact en alternant commun / admin
const groups = []; for (const s of bodyS) { const t = CSS_TIER[s.ln] || 'commun'; if (!groups.length || groups[groups.length - 1].t !== t) groups.push({ t, items: [] }); groups[groups.length - 1].items.push(s); }
const cssCount = {}; const cssBody = groups.map(g => { cssCount[g.t] = (cssCount[g.t] || 0) + 1; return { t: g.t, url: write(`assets/css/${g.t === 'commun' ? 'commun-corps' : g.t}-${cssCount[g.t]}.css`, cssJoin(g.items)) }; });

// ---------- 7b. Mode démonstration (prévisualisation uniquement) ----------
const DEMO_SRC = process.env.DEMO_SRC || '/home/claude/treganga-restoo/assets/js/demo/simulation.js';
const demoUrl = fs.existsSync(DEMO_SRC) ? write('assets/js/demo/simulation.js', fs.readFileSync(DEMO_SRC)) : null;
// ---------- 8. Chargeur ----------
const chargeur = `/* TerangaResto — chargeur des ressources (généré, ne pas modifier à la main : voir docs/ARCHITECTURE.md).
   Choisit, à partir de l'adresse uniquement, les niveaux de code à charger :
   - vitrine   : domaine personnalisé, sous-domaine de restaurant, ?resto=  -> commun
   - admin     : ?admin=1 (sans ?resto=, hors domaine personnalisé)         -> commun + partage + admin
   - application : tout le reste (accueil, tarifs, connexion, gestionnaire) -> commun + partage + gestionnaire
   Même ordre de priorité que restoreSession(). Les fonctions d'un niveau non chargé
   sont remplacées par des bouchons qui chargent ce niveau à la demande (filet de sécurité). */
(function(){
  var M=${JSON.stringify({ js: manifest.map(m => ({ b: m.bloc, n: m.niveau, u: m.url, m: m.module || undefined })), css: cssBody.map(c => ({ n: c.t, u: c.url })), stubs })};
  function contexte(){
    try{
      var host=String(location.hostname||'').toLowerCase().replace(/\\.+$/,'');
      var teranga=host==='terangaresto.com'||host.endsWith('.terangaresto.com');
      var vercel=host==='vercel.app'||host.endsWith('.vercel.app');
      var local=/^(localhost|127\\.0\\.0\\.1|0\\.0\\.0\\.0)$/i.test(host);
      if(host&&!teranga&&!vercel&&!local&&host.indexOf('.')>=0) return 'vitrine';
      var q=new URLSearchParams(location.search);
      if(q.get('admin')==='1'&&!q.has('resto')) return 'admin';
      if(host.endsWith('.terangaresto.com')&&host!=='www.terangaresto.com'){
        var prefix=host.slice(0,-'.terangaresto.com'.length);
        if(prefix&&prefix.indexOf('.')<0) return 'vitrine';
      }
      if(q.get('resto')) return 'vitrine';
    }catch(e){}
    return 'application';
  }
  // Mode démonstration : uniquement sur une prévisualisation Vercel de ce projet, jamais sur
  // terangaresto.com, un sous-domaine, un domaine personnalisé, l'alias de production ou git-main.
  var DEMO_URL=${JSON.stringify(demoUrl)};
  (function(){
    try{
      var h=String(location.hostname||'').toLowerCase();
      var hoteDemo=h==='localhost'||h==='127.0.0.1'||(/^treganga-restoo-[a-z0-9-]+-jawliner-senegal\.vercel\.app$/.test(h)&&h!=='treganga-restoo-jawliner-senegal.vercel.app'&&h.indexOf('treganga-restoo-git-main-')!==0);
      var d=new URLSearchParams(location.search).get('demo');
      if(!hoteDemo){ sessionStorage.removeItem('tr_demo'); return; }
      if(d==='off'||d==='reset'){ sessionStorage.removeItem('tr_demo'); ['tr_demo_db_v1','sb-nkbvzfdnhsyyjrwwtjfc-auth-token','tg_returning_user'].forEach(function(k){try{localStorage.removeItem(k);}catch(e){}}); if(d==='reset'){} }
      else if(d==='vitrine'||d==='gestionnaire'||d==='admin'){ if(sessionStorage.getItem('tr_demo')!==d){ try{localStorage.removeItem('sb-nkbvzfdnhsyyjrwwtjfc-auth-token');}catch(e){} } sessionStorage.setItem('tr_demo',d); }
      if(DEMO_URL&&sessionStorage.getItem('tr_demo')) document.write('<script src="'+DEMO_URL+'"><\/script>');
    }catch(e){}
  })();
  var ctx=contexte();
  var niveaux={vitrine:['commun'],application:['commun','partage','gestionnaire'],admin:['commun','partage','admin']}[ctx];
  var charges={}; niveaux.forEach(function(n){charges[n]=true;});
  var TR=window.__TR_RESSOURCES={contexte:ctx,niveaux:niveaux.slice(),chargementsDiffere:[]};
  function attr(s){return String(s).replace(/&/g,'&amp;').replace(/"/g,'&quot;');}
  // préchargement des scripts du contexte (découverte précoce, en parallèle)
  M.js.forEach(function(f){ if(charges[f.n]&&!f.m) document.write('<link rel="preload" as="script" href="'+attr(f.u)+'">'); });
  TR.ecrireCss=function(i){ var c=M.css[i]; if(c&&charges[c.n]) document.write('<link rel="stylesheet" href="'+attr(c.u)+'">'); };
  TR.ecrireScripts=function(){
    M.js.forEach(function(f){ if(!charges[f.n]) return;
      document.write(f.m?'<script type="module" src="'+attr(f.u)+'"><\\/script>':'<script src="'+attr(f.u)+'"><\\/script>'); });
  };
  // Chargement à la demande, synchrone, pour que l'appel d'origine se poursuive normalement.
  function charger(niveau,raison){
    if(charges[niveau]) return;
    var avant=niveau==='partage'?['partage']:['partage',niveau];
    avant.forEach(function(nv){
      if(charges[nv]) return; charges[nv]=true; TR.niveaux.push(nv);
      TR.chargementsDiffere.push({niveau:nv,raison:raison,t:Date.now()});
      try{console.info('[TerangaResto] chargement à la demande du niveau '+nv+' ('+raison+')');}catch(e){}
      M.css.forEach(function(c){ if(c.n===nv){ var l=document.createElement('link'); l.rel='stylesheet'; l.href=c.u; document.head.appendChild(l);} });
      M.js.forEach(function(f){ if(f.n!==nv) return;
        if(f.m){ var sm=document.createElement('script'); sm.type='module'; sm.src=f.u; document.head.appendChild(sm); return; }
        var x=new XMLHttpRequest(); x.open('GET',f.u,false); x.send(null);
        if(x.status!==200) throw new Error('Ressource indisponible : '+f.u);
        var s=document.createElement('script'); s.text=x.responseText+'\\n//# sourceURL='+f.u; document.head.appendChild(s);
      });
    });
  }
  TR.charger=charger;
  var liste=M.stubs[ctx]||{};
  Object.keys(liste).forEach(function(niveau){
    liste[niveau].forEach(function(nom){
      var bouchon=function(){
        charger(niveau,nom);
        var reel=window[nom];
        if(reel===bouchon||typeof reel!=='function') throw new ReferenceError(nom+' is not defined');
        return reel.apply(this,arguments);
      };
      bouchon.__trBouchon=true;
      window[nom]=bouchon;
    });
  });
})();
`;
const chargeurUrl = write('assets/js/chargeur.js', chargeur);

// ---------- 9. Nouveau index.html ----------
const out = [];
const scriptLines = new Set(); // lignes couvertes par les grands blocs
for (const b of blocks) { const s = scripts.find(x => x.ln === b.scriptLn); const a = s.ln, z = a + s.text.split('\n').length - 1; for (let i = a; i <= z; i++) scriptLines.add(i); }
const styleRange = s => [s.ln, s.ln + s.css.split('\n').length - 1];
const styleLines = new Map(); realStyles.forEach(s => { const [a, z] = styleRange(s); for (let i = a; i <= z; i++) styleLines.set(i, s); });
let wroteHeadCss = false, cssBodyIdx = 0, wroteScripts = false, lastStyleGroup = null;
const bodyStyleGroupOf = s => groups.findIndex(g => g.items.includes(s));
for (let i = 1; i <= L.length; i++) {
  const line = L[i - 1];
  if (styleLines.has(i)) {
    const s = styleLines.get(i);
    if (s.ln < 500) { if (!wroteHeadCss) { out.push(`<link rel="stylesheet" href="${cssFiles.entete}">`); out.push(`<script src="${chargeurUrl}"></script>`); wroteHeadCss = true; } }
    else { const g = bodyStyleGroupOf(s); if (g !== lastStyleGroup && i === s.ln) { lastStyleGroup = g; out.push(cssBody[g].t !== 'commun' ? `<script>__TR_RESSOURCES.ecrireCss(${g})</script>` : `<link rel="stylesheet" href="${cssBody[g].url}">`); } }
    continue;
  }
  if (scriptLines.has(i)) { if (!wroteScripts) { out.push('<script>__TR_RESSOURCES.ecrireScripts()</script>'); wroteScripts = true; } continue; }
  out.push(line);
}
let newHtml = out.join('\n');
// Images cachées au démarrage (logos de la plateforme, logo de l'administration) :
// chargement différé natif, sans changement visuel.
newHtml = newHtml.replace(/<img class="logo-asset" /g, '<img class="logo-asset" loading="lazy" decoding="async" ')
  .replace(/(<div class="tr-admin-brand-mark"><img )/, '$1loading="lazy" ');
// L'icône extraite est identique octet par octet à /favicon.png : on réutilise ce fichier.
if (fs.readFileSync(path.join(OUT, 'assets/images/icone-terangaresto-512.png')).equals(fs.readFileSync(path.join(path.dirname(SRC), 'favicon.png')))) {
  newHtml = newHtml.split(imgUrl[67]).join('/favicon.png');
  fs.rmSync(path.join(OUT, 'assets/images/icone-terangaresto-512.png'));
}
// lignes vides consécutives laissées par les extractions
newHtml = newHtml.replace(/\n{3,}/g, '\n\n');
fs.writeFileSync(path.join(OUT, 'index.html'), newHtml);

// ---------- 10. Rapport ----------
const rep = { tiers: {}, stubs: Object.fromEntries(Object.entries(stubs).map(([k, v]) => [k, Object.fromEntries(Object.entries(v).map(([a, b]) => [a, b.length]))])), manifest, css: { entete: cssFiles.entete, corps: cssBody }, images: imgUrl };
for (const u of units) { const k = u.block.name + ':' + u.tier; rep.tiers[k] = (rep.tiers[k] || 0) + Buffer.byteLength(u.text); }
fs.writeFileSync(path.join(path.dirname(OUT), path.basename(OUT) + '-rapport.json'), JSON.stringify({ ...rep, stubList: stubs }, null, 1));
console.log(JSON.stringify(rep.tiers, null, 0)); console.log('stubs', JSON.stringify(rep.stubs)); console.log('index.html', Buffer.byteLength(newHtml));
