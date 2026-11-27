// Vérifie les points d'entrée /demo/* : hôte de prévisualisation -> redirection en démo ; production -> refus
const { chromium } = require('playwright'); const fs=require('fs'), path=require('path');
const ROOT='/home/claude/treganga-restoo';
(async()=>{ const b=await chromium.launch(); const out=[];
 for (const [host,p] of [['treganga-restoo-abc123xyz-jawliner-senegal.vercel.app','/demo/vitrine/'],['treganga-restoo-abc123xyz-jawliner-senegal.vercel.app','/demo/gestionnaire/'],['treganga-restoo-abc123xyz-jawliner-senegal.vercel.app','/demo/admin/'],['www.terangaresto.com','/demo/admin/'],['treganga-restoo-jawliner-senegal.vercel.app','/demo/gestionnaire/']]){
  const ctx=await b.newContext(); let sb=0;
  await ctx.route('**/*',async r=>{ const u=new URL(r.request().url()); if(u.hostname.endsWith('supabase.co')){sb++;return r.abort();}
    if(u.hostname===host){ let f=path.join(ROOT,decodeURIComponent(u.pathname)); if(f.endsWith('/')) f+='index.html'; if(fs.existsSync(f)) return r.fulfill({status:200,contentType:f.endsWith('.html')?'text/html; charset=utf-8':f.endsWith('.js')?'text/javascript':f.endsWith('.css')?'text/css':'application/octet-stream',body:fs.readFileSync(f)}); return r.fulfill({status:404,body:''}); }
    if(u.hostname==='cdn.jsdelivr.net') return r.fulfill({status:200,contentType:'text/javascript',body:fs.readFileSync(__dirname+'/node_modules/@supabase/supabase-js/dist/umd/supabase.js')});
    return r.fulfill({status:200,body:''}); });
  const pg=await ctx.newPage(); await pg.goto('https://'+host+p); await pg.waitForTimeout(3500);
  const r=await pg.evaluate(()=>({url:location.pathname+location.search,demo:window.__TR_DEMO?window.__TR_DEMO.mode:null,view:typeof state!=='undefined'?state.view:null,txt:document.body.innerText.slice(0,80).replace(/\s+/g,' ')}));
  out.push({host,p,...r,supabase:sb}); await ctx.close(); }
 console.log(JSON.stringify(out,null,1)); await b.close(); })();
