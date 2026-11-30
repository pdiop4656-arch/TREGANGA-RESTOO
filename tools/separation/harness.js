// Banc de test local : sert un dossier du dépôt sous les vrais noms d'hôte,
// simule Supabase (aucune requête réelle), mesure réseau, erreurs, coverage.
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const ROOT = process.argv[2], SCEN = process.argv[3], OUT = process.argv[4], COV = process.argv[5]==='cov';
const NM = __dirname + '/node_modules/';
const PNG1 = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=','base64');
const now = Date.now(), iso = d => new Date(now + d*864e5).toISOString();
const RID = '11111111-1111-4111-8111-111111111111', UID = '22222222-2222-4222-8222-222222222222';
const restaurant = { id: RID, owner_id: UID, created: true, name: 'Chez Test', slug: 'demo', type: 'Café / Pâtisserie',
  logo_data_url: 'data:image/png;base64,'+PNG1.toString('base64'), cover_data_url: 'data:image/png;base64,'+PNG1.toString('base64'), primary_color: '#E8871E', secondary_color: '#1F6B45', text_color: '#2B1810',
  address: '1 rue Test', city: 'Dakar', phone: '+221770000000',
  hours: Array.from({length:7},()=>({from:'00:00',to:'23:59',open:true})),
  delivery: {fee:1000,min:2000,zones:[{id:'z1',name:'Plateau',fee:1000}],modes:{own:{enabled:true,allowCashOnDelivery:true},express:{fee:1500,enabled:false}},enabled:true},
  social: {whatsapp:{enabled:true,value:'+221770000000'},instagram:{enabled:true,value:'https://instagram.com/test'},tiktok:{enabled:false,value:''},facebook:{enabled:true,value:'https://facebook.com/test'},galleryPhotos:[]}, payment_toggles: {card:false,cash:true,wave:true,wave_link:'',on_delivery:true,orange_money:true,orange_money_link:''},
  show_map: false, maps_link: '', notifications_enabled: true, plan: 'pro', is_published: true, subscription_status: 'active',
  billing_cycle: 'monthly', trial_ends_at: iso(-30), current_period_end: iso(20), last_renewed_at: iso(-10), created_at: iso(-60),
  hero_title: 'Bienvenue', hero_subtitle: 'Cuisine maison', order_notification_email: 'o@test.invalid',
  order_notification_email_verified: true, order_notification_email_pending: '', order_notification_channel: 'email' };
const categories = [['plats','Plats',0],['desserts','Desserts',1],['boissons','Boissons',2]].map(([key,label,s],i)=>({id:i+1,restaurant_id:RID,key,label,sort_order:s,visible_on_home:true,created_at:iso(-50)}));
const products = Array.from({length:6},(_,i)=>({id:'p'+i,restaurant_id:RID,cat:categories[i%3].key,name:'Produit '+i,desc:'Description '+i,price:1500+i*500,prep:15,active:true,available:true,photo:'https://cdn.shopify.com/test'+i+'.jpg',variants:i===0?[{name:'Grand',price:2500},{name:'Petit',price:1500}]:[],variants_required:i===0,stock:20,threshold:5,created_at:iso(-40+i),gallery_photos:[]}));
const reviews = [{id:'r1',restaurant_id:RID,order_id:null,client:'Awa',rating:5,comment:'Très bon',created_at:iso(-2),is_published:true}];
const orders = Array.from({length:3},(_,i)=>({id:'o'+i,restaurant_id:RID,num:100+i,client:'Client '+i,phone:'+221770000001',type:'À emporter',order_type:'pickup',items:[{name:'Produit 1',qty:1,price:2000}],subtotal:2000,delivery_fee:0,total:2000,pay:'cash',pay_status:'pending',status:i?'Terminée':'Nouvelle',notes:'',address:'',created_at:iso(-i)}));
const user = {id:UID,aud:'authenticated',role:'authenticated',email:'owner@test.invalid',email_confirmed_at:iso(-60),app_metadata:{provider:'email'},user_metadata:{},created_at:iso(-60)};
function b64u(o){return Buffer.from(JSON.stringify(o)).toString('base64url');}
const jwt = b64u({alg:'HS256',typ:'JWT'})+'.'+b64u({sub:UID,role:'authenticated',exp:Math.floor(now/1000)+86400,aud:'authenticated',email:user.email})+'.sig';
function rest(table, url, accept){
  const map={restaurants:[restaurant],categories,products,reviews,orders,staff:[],payments:[],restaurant_order_whatsapp_recipients:[]};
  let rows = map[table] ?? [];
  const one = /vnd\.pgrst\.object/.test(accept||'');
  if (table==='restaurants'){
    const u=new URL(url); const q=u.searchParams;
    if ((q.get('social->>custom_domain_status')||'').startsWith('eq.')) rows = q.get('social->>custom_domain')==='eq.shop.example.sn' ? [{id:RID,slug:'demo',social:{custom_domain:'shop.example.sn',custom_domain_status:'active'}}] : [];
    if ((q.get('slug')||'').startsWith('eq.') && q.get('slug')!=='eq.demo') rows=[];
    if (q.get('social')) rows=[];
  }
  return one ? (rows[0] ?? null) : rows;
}
if (SCEN==='expired'){ restaurant.subscription_status='expired'; restaurant.plan='pro'; restaurant.current_period_end=iso(-40); restaurant.trial_ends_at=iso(-70); }
if (SCEN==='unpublished'){ restaurant.is_published=false; }
(async()=>{
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: SCEN.includes('mobile')?{width:390,height:844}:{width:1366,height:900} });
  const log = {errors:[], console:[], requests:[], scenario:SCEN};
  if (SCEN.startsWith('demo-') && !fs.existsSync(path.join(ROOT,'assets/js/chargeur.js'))){
    const mode = SCEN.replace(/^demo-/,'').replace(/-mobile$/,'');
    const sim = fs.readFileSync('/home/claude/treganga-restoo/assets/js/demo/simulation.js','utf8');
    await ctx.addInitScript({content:`try{sessionStorage.setItem('tr_demo','${mode}')}catch(e){};`+sim});
  }
  if (SCEN.startsWith('dashboard')) await ctx.addInitScript(([jwt,user])=>{ try{
      localStorage.setItem('sb-nkbvzfdnhsyyjrwwtjfc-auth-token', JSON.stringify({access_token:jwt,token_type:'bearer',expires_in:86400,expires_at:Math.floor(Date.now()/1000)+86400,refresh_token:'r',user}));
      localStorage.setItem('tg_returning_user','1'); }catch(e){} }, [jwt,user]);
  await ctx.route('**/*', async route => {
    const req = route.request(), url = req.url(), u = new URL(url);
    if (u.hostname.endsWith('terangaresto.com') || u.hostname==='shop.example.sn' || u.hostname.endsWith('.vercel.app')){
      let p = decodeURIComponent(u.pathname); if (p==='/' ) p='/index.html';
      const f = path.join(ROOT, p);
      if (fs.existsSync(f) && fs.statSync(f).isFile()){
        const ext = path.extname(f), ct = {'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.png':'image/png','.jpg':'image/jpeg','.ico':'image/x-icon','.webp':'image/webp','.svg':'image/svg+xml','.json':'application/json'}[ext]||'application/octet-stream';
        const body = fs.readFileSync(f);
        log.requests.push({url:u.pathname, type:req.resourceType(), bytes:body.length});
        return route.fulfill({status:200, contentType:ct, body});
      }
      log.requests.push({url:u.pathname, type:req.resourceType(), bytes:0, missing:true});
      return route.fulfill({status:404, body:''});
    }
    if (u.hostname==='cdn.jsdelivr.net'){
      const map={'supabase-js':NM+'@supabase/supabase-js/dist/umd/supabase.js','jsqr':NM+'jsqr/dist/jsQR.js','qr-code-styling':NM+'qr-code-styling/lib/qr-code-styling.js'};
      const k=Object.keys(map).find(k=>url.includes(k)); const f=k&&map[k];
      log.requests.push({url, type:req.resourceType(), bytes:0, cdn:true});
      if (f && fs.existsSync(f)) return route.fulfill({status:200, contentType:'text/javascript', headers:{'access-control-allow-origin':'*'}, body:fs.readFileSync(f)});
      return route.fulfill({status:200, contentType:'text/javascript', body:''});
    }
    if (u.hostname==='cdnjs.cloudflare.com' && u.pathname.includes('/font-awesome/6.4.0/')){
      // Vraie Font Awesome 6.4.0 (paquet npm officiel) pour que les comparaisons au pixel couvrent les icônes.
      const rel=u.pathname.split('/font-awesome/6.4.0/')[1]; const f=path.join(__dirname,'fa',rel);
      log.requests.push({url, type:req.resourceType(), bytes:0, cdn:true});
      if (fs.existsSync(f)) return route.fulfill({status:200, headers:{'access-control-allow-origin':'*','content-type':rel.endsWith('.css')?'text/css':'font/woff2'}, body:fs.readFileSync(f)});
      return route.fulfill({status:404, body:''});
    }
    if (u.hostname.endsWith('supabase.co') && /\/storage\/v1\/object\/restaurant-media\//.test(u.pathname) && req.method()==='POST'){
      const k=u.pathname.split('/object/restaurant-media/')[1]; log.envois=(log.envois||[]).concat({cle:k, octets:(req.postDataBuffer()||Buffer.alloc(0)).length, type:req.headers()['content-type']});
      return route.fulfill({status:200, headers:{'access-control-allow-origin':'*','content-type':'application/json'}, body:JSON.stringify({Key:'restaurant-media/'+k, Id:'x'})});
    }
    if (u.hostname.endsWith('supabase.co') && req.method()==='OPTIONS' && u.pathname.includes('/storage/')) return route.fulfill({status:200, headers:{'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'*'}, body:''});
    if (u.hostname.endsWith('supabase.co') && u.pathname.includes('/storage/v1/object/public/restaurant-media/')){
      log.storage=(log.storage||[]).concat(u.pathname.split('/restaurant-media/')[1]);
      if (u.pathname.endsWith('-v640.webp') && process.env.VIGNETTE_404) return route.fulfill({status:404, body:''});
      return route.fulfill({status:200, contentType:'image/png', body:fs.readFileSync('/home/claude/treganga-restoo/assets/images/logo-admin.png')});
    }
    if (u.hostname.endsWith('supabase.co')){
      log.requests.push({url:u.pathname+u.search.slice(0,80), type:'supabase', method:req.method(), privee:/order_notification_email/.test(decodeURIComponent(u.search))});
      const h={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'*','content-type':'application/json'};
      if (req.method()==='OPTIONS') return route.fulfill({status:200,headers:h,body:''});
      if (u.pathname.startsWith('/rest/v1/rpc/')){ const fn=u.pathname.split('/').pop();
        const saved={id:'o9',restaurant_id:RID,num:109,email_notify_token:'tok',status:'Nouvelle',client:'Test Client',phone:'+221770000002',items:[{name:'Produit 1',qty:1,price:2000}],total:2000,subtotal:2000,created_at:iso(0)};
        const isSave=fn==='save_public_order'||fn==='save_public_order_idem'; const body = isSave?saved: fn==='track_order'?[saved]: fn==='is_slug_available'?true:null;
        if (isSave && process.env.ORDER_FAIL) return route.fulfill({status:Number(process.env.ORDER_FAIL),headers:h,body:JSON.stringify({code:'PGRST000',message:'Service restricted'})});
        if (isSave){ let a={}; try{a=JSON.parse(req.postData()||'{}')}catch(e){}; const k=a.p_client_request_id||('v1-'+Math.random()); log.ids=log.ids||{}; const fresh=!log.ids[k]; log.ids[k]=(log.ids[k]||0)+1; log.saves=(log.saves||0)+1; if(fresh) log.created=(log.created||0)+1; log.fns=(log.fns||[]).concat(fn);
          if (process.env.ORDER_HANG && log.saves===1) return; }
        return route.fulfill({status:200,headers:h,body:JSON.stringify(body)}); }
      if (u.pathname.startsWith('/rest/v1/')){
        const t=u.pathname.split('/')[3];
        if (req.method()!=='GET' && req.method()!=='HEAD') return route.fulfill({status:201,headers:h,body:JSON.stringify(rest(t,url,req.headers()['accept']))});
        return route.fulfill({status:200,headers:h,body:JSON.stringify(rest(t,url,req.headers()['accept']))});
      }
      if (SCEN.startsWith('login-accueil') && u.pathname.startsWith('/auth/v1/token')){ log.connecte=true; return route.fulfill({status:200,headers:h,body:JSON.stringify({access_token:jwt,token_type:'bearer',expires_in:86400,expires_at:Math.floor(Date.now()/1000)+86400,refresh_token:'r',user})}); }
      if (SCEN.startsWith('login-accueil') && u.pathname.startsWith('/auth/v1/user')) return route.fulfill({status:log.connecte?200:401,headers:h,body:JSON.stringify(log.connecte?user:{msg:'no'})});
      if (u.pathname.startsWith('/auth/v1/user')) return route.fulfill({status:SCEN.startsWith('dashboard')?200:401,headers:h,body:JSON.stringify(SCEN.startsWith('dashboard')?user:{msg:'no'})});
      if (u.pathname.startsWith('/auth/v1/')) return route.fulfill({status:200,headers:h,body:'{}'});
      if (u.pathname.startsWith('/functions/v1/')) return route.fulfill({status:200,headers:h,body:'{}'});
      if (u.pathname.startsWith('/storage/')) return route.fulfill({status:200,contentType:'image/png',body:PNG1});
      if (u.protocol==='wss:'||u.pathname.startsWith('/realtime')) return route.abort();
      return route.fulfill({status:200,headers:h,body:'{}'});
    }
    if (/\.(png|jpe?g|webp|gif)(\?|$)/i.test(url) || req.resourceType()==='image') return route.fulfill({status:200,contentType:'image/png',body:PNG1});
    if (req.resourceType()==='stylesheet' || req.resourceType()==='font') return route.fulfill({status:200,contentType:'text/css',body:''});
    return route.abort();
  });
  await ctx.addInitScript(()=>{ window.TR_VITALS={lcp:0,cls:0,fcp:0}; try{ new PerformanceObserver(l=>{ for(const e of l.getEntries()) window.TR_VITALS.lcp=e.startTime; }).observe({type:'largest-contentful-paint',buffered:true}); new PerformanceObserver(l=>{ for(const e of l.getEntries()) if(!e.hadRecentInput) window.TR_VITALS.cls+=e.value; }).observe({type:'layout-shift',buffered:true}); new PerformanceObserver(l=>{ for(const e of l.getEntries()) if(e.name==='first-contentful-paint') window.TR_VITALS.fcp=e.startTime; }).observe({type:'paint',buffered:true}); }catch(e){} });
  const page = await ctx.newPage();
  page.on('pageerror', e => log.errors.push(String(e.message||e).slice(0,300)));
  page.on('console', m => { if (m.type()==='error') log.console.push(m.text().slice(0,200)); });
  if (process.env.CPU){ const c=await ctx.newCDPSession(page); await c.send('Emulation.setCPUThrottlingRate',{rate:Number(process.env.CPU)}); }
  if (COV) await page.coverage.startJSCoverage({resetOnNavigation:false, reportAnonymousFunctions:true});
  if (process.env.CSSCOV) await page.coverage.startCSSCoverage({resetOnNavigation:false});
  const host = {storefront:'https://demo.terangaresto.com/', 'storefront-mobile':'https://demo.terangaresto.com/', resto:'https://www.terangaresto.com/?resto=demo', custom:'https://shop.example.sn/', landing:'https://www.terangaresto.com/', 'landing-mobile':'https://www.terangaresto.com/', admin:'https://www.terangaresto.com/?admin=1', notfound:'https://www.terangaresto.com/?resto=inconnu', 'demo-vitrine':'https://treganga-restoo-abc123xyz-jawliner-senegal.vercel.app/?demo=vitrine&resto=chez-fatou-demo', 'demo-vitrine-mobile':'https://treganga-restoo-abc123xyz-jawliner-senegal.vercel.app/?demo=vitrine&resto=chez-fatou-demo', 'demo-gestionnaire':'https://treganga-restoo-abc123xyz-jawliner-senegal.vercel.app/?demo=gestionnaire', 'demo-gestionnaire-mobile':'https://treganga-restoo-abc123xyz-jawliner-senegal.vercel.app/?demo=gestionnaire', 'demo-admin':'https://treganga-restoo-abc123xyz-jawliner-senegal.vercel.app/?demo=admin&admin=1', 'garde-production':'https://www.terangaresto.com/?demo=gestionnaire', 'garde-alias-production':'https://treganga-restoo-jawliner-senegal.vercel.app/?demo=admin&admin=1', expired:'https://demo.terangaresto.com/', fallback:'https://demo.terangaresto.com/', 'fallback-admin':'https://www.terangaresto.com/', navigation:'https://demo.terangaresto.com/', unpublished:'https://demo.terangaresto.com/', dashboard:'https://www.terangaresto.com/', 'dashboard-mobile':'https://www.terangaresto.com/', 'dashboard-page':'https://www.terangaresto.com/?page=commandes', 'dashboard-resto':'https://www.terangaresto.com/?resto=demo', 'login-accueil':'https://www.terangaresto.com/', 'login-accueil-mobile':'https://www.terangaresto.com/'}[SCEN];
  const t0 = Date.now();
  await page.goto(host, {waitUntil:'load', timeout:60000});
  log.loadMs = Date.now()-t0;
  if (process.env.CPU){ await page.waitForFunction(()=>{ const s=document.getElementById('sfProductSections'); const d=document.getElementById('dashContent'); const f=document.getElementById('featuresGrid'); return (typeof state!=='undefined') && ((state.view==='storefront'&&s&&s.children.length)||(state.view==='dashboard'&&d&&d.children.length)||(state.view==='landing'&&f&&f.children.length)); },null,{timeout:60000}).catch(()=>{}); log.readyMs=Date.now()-t0; log.nav=await page.evaluate(()=>{const n=performance.getEntriesByType('navigation')[0];return {dcl:Math.round(n.domContentLoadedEventEnd),load:Math.round(n.loadEventEnd)};}); }
  await page.waitForTimeout(2500);
  log.vitals = await page.evaluate(()=>window.TR_VITALS).catch(()=>null);
  const ev = (fn, ...a) => page.evaluate(fn, ...a).catch(e=>log.errors.push('EVAL '+String(e.message).slice(0,200)));
  log.steps = [];
  const step = async (name, fn) => { const before=log.errors.length; await fn().catch(e=>log.errors.push('STEP '+name+': '+String(e.message).slice(0,200))); await page.waitForTimeout(500); log.steps.push({name, view: await page.evaluate(()=>typeof state!=='undefined'?state.view+'/'+(state.dashSection||''):'?').catch(()=>'?'), newErrors: log.errors.length-before}); };
  if (SCEN==='demo-admin'){ await step('render', async()=>{}); const secs=await page.evaluate(()=>typeof TR_ADMIN_SECTIONS!=='undefined'?TR_ADMIN_SECTIONS.map(x=>x.id):[]).catch(()=>[]); for (const s of secs){ await step('admin:'+s, ()=>ev(s=>trAdminOpenSection(s), s)); await page.waitForTimeout(400); } await step('detail', ()=>ev(()=>{ trAdminOpenSection('restaurants'); })); await page.waitForTimeout(600); await step('fiche', ()=>ev(()=>{ const b=document.querySelector('#trAdminContent [onclick*="trAdminOpenDetail"]'); if(b) b.click(); })); await page.waitForTimeout(600); await step('refresh', ()=>ev(async()=>{ await trAdminRefresh(); })); }
  else if (SCEN.startsWith('garde-')){ await step('render', async()=>{}); }
  else if (SCEN==='fallback'){ await step('render', async()=>{}); await step('openLogin', ()=>ev(()=>openLogin())); await step('signupTab', ()=>ev(()=>setLoginTab('signup'))); await step('closeLogin', ()=>ev(()=>closeLogin())); await step('faq', ()=>ev(()=>{ setView('landing'); toggleFaq(1); })); }
  else if (SCEN==='fallback-admin'){ await step('render', async()=>{}); await step('admin', ()=>ev(async()=>{ await initializeAdminConsole(); })); await page.waitForTimeout(1000); }
  else if (SCEN==='navigation'){ await step('render', async()=>{}); await step('reload', async()=>{ await page.reload({waitUntil:'load'}); await page.waitForTimeout(1500); }); await step('goto-resto', async()=>{ await page.goto('https://www.terangaresto.com/?resto=demo',{waitUntil:'load'}); await page.waitForTimeout(1500); }); await step('back', async()=>{ await page.goBack({waitUntil:'load'}); await page.waitForTimeout(1500); }); await step('forward', async()=>{ await page.goForward({waitUntil:'load'}); await page.waitForTimeout(1500); }); }
  else if (SCEN==='notfound'||SCEN==='expired'||SCEN==='unpublished'){ await step('render', async()=>{}); } else if (SCEN.startsWith('storefront')||SCEN==='resto'||SCEN==='custom'||SCEN.startsWith('demo-vitrine')){
    await step('render', async()=>{});
    await step('openProduct', ()=>ev(()=>{ const c=document.querySelector('#view-storefront [onclick*="openProductModal"]'); if(c) c.click(); else openProductModal(PRODUCTS[0]?.id); }));
    await step('variant', ()=>ev(()=>{ try{setModalVariant(0);}catch(e){} }));
    await step('addToCart', ()=>ev(()=>addToCartFromModal()));
    await step('quickAdd', ()=>ev(()=>quickAddToCart(PRODUCTS[1].id)));
    await step('openCart', ()=>ev(()=>{ const b=document.querySelector('[onclick*="openCart"]'); if(b) b.click(); else if(typeof openCart==='function') openCart(); }));
    await step('search', ()=>ev(()=>{ if(typeof tgSearchProducts==='function') tgSearchProducts('Produit'); }));
    await step('category', ()=>ev(()=>{ if(typeof setActiveCategory==='function') setActiveCategory('desserts'); }));
    await step('trackModal', ()=>ev(()=>{ if(typeof openTrackOrderModal==='function') openTrackOrderModal(); }));
    await step('closeTrack', ()=>ev(()=>{ if(typeof closeTrackOrderModal==='function') closeTrackOrderModal(); }));

    await step('qty', ()=>ev(()=>{ openProductModal(PRODUCTS[1].id); setModalQty(2); setModalPhotoIndex(0); addToCartFromModal(); }));
    await step('lineQty', ()=>ev(()=>{ openCart(); const k=state.cart[0]&&state.cart[0].key; changeLineQty(k,1); changeLineQty(k,-1); }));
    await step('removeLine', ()=>ev(()=>{ const k=state.cart[state.cart.length-1].key; removeLine(k); quickAddToCart(PRODUCTS[2].id); }));
    await step('closeCart', ()=>ev(()=>{ if(typeof closeCart==='function') closeCart(); }));
    for (const ot of ['delivery','dine_in','pickup']){
      await step('checkout-'+ot, ()=>ev((ot)=>{ quickAddToCart(PRODUCTS[3].id); openCart(); openCheckout(); Object.assign(state.checkout,{orderType:ot,firstName:'Test',lastName:'Client',phone:'770000002',notes:'',table:'4',deliveryZone:'z1',deliveryMode:'own',payment:'cash',address:'Rue 1'}); if(typeof renderCheckout==='function') renderCheckout(); }, ot));
      await step('submit-'+ot, ()=>ev(async()=>{ await submitOrder(); await new Promise(r=>setTimeout(r,800)); }));
      if (process.env.PROBE){ const pr=await page.evaluate(()=>({cart:state.cart.length, confirmation:!document.getElementById('confirmationOverlay').classList.contains('hidden'), last:state.lastOrder&&state.lastOrder.num, mine:(getMyOrders()||[]).length, toast:(document.querySelector('.toast, #toast')||{}).textContent||''})).catch(e=>({err:String(e)})); (log.probes=log.probes||[]).push({ot,...pr}); if (process.env.ORDER_HANG && ot==='delivery'){ await ev(async()=>{ await submitOrder(); await new Promise(r=>setTimeout(r,800)); }); const pr2=await page.evaluate(()=>({cart:state.cart.length, confirmation:!document.getElementById('confirmationOverlay').classList.contains('hidden'), last:state.lastOrder&&state.lastOrder.num})); log.probes.push({ot:'delivery-nouvel-essai',...pr2}); } await page.evaluate(()=>{ try{ document.getElementById('confirmationOverlay').classList.add('hidden'); }catch(e){} }).catch(()=>{}); }
    }
    await step('closeCheckout', ()=>ev(()=>{ if(typeof closeCheckout==='function') closeCheckout(); }));
    await step('trackDetail', ()=>ev(async()=>{ openTrackOrderModal(); await new Promise(r=>setTimeout(r,600)); const o=(getMyOrders()||[])[0]; if(o) await openOrderTrackingDetail(o.num, o.phone); }));
    await step('reviews', ()=>ev(async()=>{ if(typeof openReviewOrdersModal==='function') openReviewOrdersModal(); await new Promise(r=>setTimeout(r,300)); openReviewModal(109); if(typeof closeReviewModal==='function') closeReviewModal(); if(typeof closeReviewOrdersModal==='function') closeReviewOrdersModal(); }));
    await step('privacy', ()=>ev(()=>{ openPrivacyPolicy(); }));
    await step('mobileMenu', ()=>ev(()=>{ openTgMobileMenu(); closeTgMobileMenu(); }));
    await step('realtime', ()=>ev(()=>{ try{ schedulePublicRealtimeRefresh(); }catch(e){} try{ handleLocalOrderSignal({key:'x',newValue:'{}'}); }catch(e){} }));
    await page.waitForTimeout(1500);
    if (process.env.VIGNETTE_TEST){ log.vignette = await page.evaluate(async()=>{ const base='https://nkbvzfdnhsyyjrwwtjfc.supabase.co/storage/v1/object/public/restaurant-media/r1/product-abc.webp';
      const d=document.createElement('div'); d.innerHTML=publicProductPhotoMarkup({photo:base,name:'Essai'}); document.body.appendChild(d); const img=d.querySelector('img'); img.loading='eager';
      await new Promise(r=>setTimeout(r,1500)); return {src:img.currentSrc||img.src, charge:img.complete&&img.naturalWidth>0, b64:publicProductPhotoMarkup({photo:'data:image/png;base64,AAAA',name:'x'}).includes('data-pleine')}; }).catch(e=>({err:String(e)})); }
  } else if (SCEN.startsWith('login-accueil')){
    await step('render', async()=>{});
    await step('openLogin', ()=>ev(()=>openLogin()));
    await step('saisie', ()=>ev(()=>{ document.getElementById('loginEmail').value='gerant@exemple.sn'; document.getElementById('loginPassword').value='MotDePasse-Test1'; }));
    await step('submitLogin', ()=>ev(async()=>{ await submitLogin(); await new Promise(r=>setTimeout(r,2500)); }));
    log.apresConnexion = await page.evaluate(()=>({view:state.view, section:state.dashSection, resto:RESTAURANT&&RESTAURANT.name, tableau:(document.getElementById('dashContent')||{children:[]}).children.length, staff:viewerIsStaff})).catch(e=>({err:String(e)}));
    await step('commandes', ()=>ev(async()=>{ setDashSection('orders'); await new Promise(r=>setTimeout(r,800)); }));
    await step('produits', ()=>ev(async()=>{ setDashSection('menu'); await new Promise(r=>setTimeout(r,800)); }));
  } else if (SCEN.startsWith('landing')){
    await step('render', async()=>{});
    await step('pricing', ()=>ev(()=>setView('pricing')));
    await step('faq', ()=>ev(()=>{ setView('landing'); if(typeof toggleFaq==='function') toggleFaq(0); }));
    await step('login', ()=>ev(()=>openLogin()));
    await step('signupTab', ()=>ev(()=>setLoginTab('signup')));
    await step('closeLogin', ()=>ev(()=>closeLogin()));
    if (!process.env.LANDING_PUBLIC) await step('onboarding', ()=>ev(()=>startOnboarding()));
    else { await step('pricingToggle', ()=>ev(()=>{ setView('pricing'); try{ setPricingPeriod('annual'); setPricingPeriod('monthly'); }catch(e){} })); await step('back', ()=>ev(()=>setView('landing'))); }
  } else if (SCEN.startsWith('dashboard')||SCEN.startsWith('demo-gestionnaire')){
    await step('render', async()=>{});
    if (process.env.AI_TEST){ const etat=()=>page.evaluate(()=>({fab:!!document.getElementById('tgAiFloating'), fabExp:(document.getElementById('tgAiFloating')||{getAttribute:()=>null}).getAttribute('aria-expanded'), panel:!!document.getElementById('tgAiPanel'), panelTxt:((document.getElementById('tgAiPanel')||{}).innerText||'').slice(0,300), modules:[...document.scripts].filter(x=>/14-assistant-ia\.js/.test(x.src)).length, ai:!!(RESTAURANT&&RESTAURANT.aiEnabled)}));
      const r={}; await new Promise(x=>setTimeout(x,700)); r.initial=await etat();
      r.loadedBefore=log.requests? log.requests.filter(q=>/14-assistant-ia\.js/.test(q.url)).length : null;
      if(!process.env.AI_TOGGLE_FIRST){
      await page.click('#tgAiFloating').catch(e=>r.clickErr=String(e)); await new Promise(x=>setTimeout(x,1500)); r.apresClic=await etat();
      await page.click('#tgAiFloating').catch(e=>r.clickErr2=String(e)); await new Promise(x=>setTimeout(x,500)); r.apresFermeture=await etat();
      }
      await page.evaluate(()=>{ setDashSection('settings'); settingsTab='Horaires & IA'; document.getElementById('settingsBody').innerHTML=settingsBodyHtml(); }).catch(e=>r.secErr=String(e)); await new Promise(x=>setTimeout(x,500));
      await page.click('#tgAiSettingsToggle',{timeout:5000}).catch(e=>r.tErr=String(e)); await new Promise(x=>setTimeout(x,1200)); r.apresDesactivation=await etat();
      await page.click('#tgAiSettingsToggle',{timeout:5000}).catch(e=>r.tErr2=String(e)); await new Promise(x=>setTimeout(x,1200)); r.apresReactivation=await etat();
      log.ai=r; }
    if (process.env.GVIG_TEST){ log.gvig = await page.evaluate(async()=>{ const base='https://nkbvzfdnhsyyjrwwtjfc.supabase.co/storage/v1/object/public/restaurant-media/r1/product-abc.webp';
      const d=document.createElement('div'); d.id='gvig'; d.innerHTML=productThumb({photo:base,cat:'x'})+renderLibraryCardProbe(); document.body.appendChild(d);
      function renderLibraryCardProbe(){ return '<span id=lib>'+(typeof trImageVignetteAttrs==='function'?'<img '+trImageVignetteAttrs('data:image/png;base64,iVBORw0KGgo=')+'>':'')+'</span>'; }
      await new Promise(r=>setTimeout(r,1500)); const im=[...d.querySelectorAll('img')]; return im.map(i=>({src:i.getAttribute('src').slice(0,120), actuel:(i.currentSrc||'').split('/restaurant-media/')[1]||i.currentSrc.slice(0,30), ok:i.complete&&i.naturalWidth>0})); }).catch(e=>({err:String(e)})); }
    if (process.env.UPLOAD_TEST){ log.upload = await page.evaluate(async()=>{ const c=document.createElement('canvas'); c.width=2400; c.height=1600; const x=c.getContext('2d'); for(let i=0;i<200;i++){x.fillStyle=`hsl(${i*7},60%,50%)`;x.fillRect((i*53)%2400,(i*31)%1600,240,180);} const src=c.toDataURL('image/png');
      const res={}; for(const k of ['produit','galerie','logo']){ res[k]=await trStoreUploadedImage(src,k); } return res; }).catch(e=>({err:String(e)})); }
    const secs = await page.evaluate(()=>typeof NAV_ITEMS!=='undefined'?NAV_ITEMS.map(x=>x[0]):[]).catch(()=>[]);
    for (const s of secs) await step('section:'+s, ()=>ev(s=>setDashSection(s), s));
    if (SCEN.startsWith('demo-')) await step('statut-commande', ()=>ev(async()=>{ setDashSection('orders'); const i=DEMO_ORDERS.findIndex(x=>x.status==='new'); if(i>=0&&typeof changeOrderStatus==='function') await changeOrderStatus(i,'preparing'); }));
    await step('logout-prep', async()=>{});
    await step('orderDetail', ()=>ev(()=>{ if(typeof openOrderDetail==='function'){ setDashSection('orders'); openOrderDetail(DEMO_ORDERS[0]&&DEMO_ORDERS[0].id); } }));
    await step('logout', ()=>ev(async()=>{ await logoutDashboard(); await new Promise(r=>setTimeout(r,800)); }));
  } else if (SCEN==='admin'){
    await step('render', async()=>{});
  }
  log.lazy = await page.evaluate(()=>window.__TR_RESSOURCES?{ctx:__TR_RESSOURCES.contexte,niveaux:__TR_RESSOURCES.niveaux,differe:__TR_RESSOURCES.chargementsDiffere}:null).catch(()=>null);
  log.finalView = await page.evaluate(()=>typeof state!=='undefined'?state.view:'?').catch(()=>'?');
  log.text = (await page.evaluate(()=>document.body.innerText).catch(()=>'')).replace(/\s+/g,' ').slice(0,4000);
  await page.screenshot({path: OUT.replace(/\.json$/,'.png'), fullPage:false});
  if (process.env.CSSCOV){ const c=await page.coverage.stopCSSCoverage(); log.csscov=c.map(e=>({url:e.url.split('?')[0], taille:e.text.length, ranges:e.ranges})); }
  if (COV){ const cov = await page.coverage.stopJSCoverage();
    log.coverage = cov.map(e=>({url:e.url, source:e.source, functions:e.functions.filter(f=>f.ranges[0].count>0).map(f=>({name:f.functionName,start:f.ranges[0].startOffset,end:f.ranges[0].endOffset}))})); }
  log.supabaseRequests = log.requests.filter(r=>r.type==='supabase').length;
  log.demo = await page.evaluate(()=>window.__TR_DEMO?window.__TR_DEMO.mode:null).catch(()=>null);
  log.banner = await page.evaluate(()=>!!document.getElementById('trDemoBanner')).catch(()=>false);
  log.bytes = log.requests.reduce((a,r)=>a+(r.bytes||0),0);
  fs.writeFileSync(OUT, JSON.stringify(log));
  console.log(JSON.stringify({scen:SCEN, view:log.finalView, loadMs:log.loadMs, errors:log.errors.length, consoleErr:log.console.length, bytes:log.bytes, nreq:log.requests.filter(r=>!r.type||r.type!=='supabase').length, steps:log.steps.map(s=>s.name+':'+s.view+(s.newErrors?'!'+s.newErrors:'')).join(' ')}));
  await browser.close();
})();
