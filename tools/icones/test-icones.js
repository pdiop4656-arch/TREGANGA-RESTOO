// Compare le rendu de chaque icône : Font Awesome 6.4.0 complète (cdnjs simulé) vs sous-ensemble du site.
const { chromium } = require('playwright'); const fs=require('fs'), path=require('path');
const { PNG } = (()=>{try{return require('pngjs')}catch(e){return {}}})();
const REPO='/home/claude/treganga-restoo', FA=path.join(__dirname,'fa');
const CSSI=fs.readFileSync(REPO+'/assets/css/icones.css','utf8');
const noms=[...new Set((CSSI.match(/(^|,)\.fa-([a-z0-9-]+):before/gm)||[]).map(s=>s.replace(/^,/,'').slice(4,-7)))];
const MARQUES=new Set((CSSI.match(/\.fa-brands\.fa-([a-z0-9-]+):before/g)||[]).map(s=>s.slice(14,-7)));
const page=(css)=>`<!doctype html><html><head>${css}<style>body{margin:0;background:#fff}i{display:inline-block;width:72px;height:72px;font-size:56px;line-height:72px;text-align:center;color:#111}</style></head><body>${noms.map(n=>`<i class="${MARQUES.has(n)?'fa-brands':'fa-solid'} fa-${n}" id="${n}"></i>`).join('')}<p id="ok"></p></body></html>`;
(async()=>{
  const b=await chromium.launch(); const ctx=await b.newContext({viewport:{width:72*noms.length,height:80}});
  await ctx.route('**/*', r=>{ const u=new URL(r.request().url());
    if(u.hostname==='cdnjs.cloudflare.com'){ const rel=u.pathname.split('/font-awesome/6.4.0/')[1]; return r.fulfill({status:200,headers:{'access-control-allow-origin':'*'},body:fs.readFileSync(path.join(FA,rel))}); }
    if(u.hostname==='site.test'){ if(u.pathname==='/orig') return r.fulfill({contentType:'text/html',body:page('<link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.4.0/css/all.min.css">')});
      if(u.pathname==='/nouveau') return r.fulfill({contentType:'text/html',body:page('<link rel="stylesheet" href="/assets/css/icones.css">')});
      const f=path.join(REPO,u.pathname); return fs.existsSync(f)?r.fulfill({body:fs.readFileSync(f)}):r.fulfill({status:404,body:''}); }
    return r.abort(); });
  const res={};
  for(const v of ['orig','nouveau']){ const p=await ctx.newPage(); await p.goto('https://site.test/'+v); await p.evaluate(()=>document.fonts.ready); await p.waitForTimeout(300);
    res[v]={png:await p.screenshot(), police:await p.evaluate(()=>document.fonts.check('900 56px "Font Awesome 6 Free"')), largeurs:await p.evaluate(()=>[...document.querySelectorAll('i')].map(i=>getComputedStyle(i,'::before').content))}; await p.close(); }
  await b.close();
  const diff=Buffer.compare(res.orig.png,res.nouveau.png)===0;
  fs.writeFileSync('/home/claude/essais/icones-orig.png',res.orig.png); fs.writeFileSync('/home/claude/essais/icones-nouveau.png',res.nouveau.png);
  console.log(JSON.stringify({icones:noms.length, police_orig:res.orig.police, police_nouveau:res.nouveau.police, contenus_identiques:JSON.stringify(res.orig.largeurs)===JSON.stringify(res.nouveau.largeurs), captures_identiques_octet_pour_octet:diff}));
})();
