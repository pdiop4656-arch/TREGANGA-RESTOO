/* TerangaResto — 10-navigation-domaines (niveau gestionnaire). Extrait de index.html (a816971), ordre d'origine conservé. */

const MOBILE_PRIMARY = ['overview','orders','products','customers','qrcode'];
renderDashNav();
function requestedDashSection(){
  const p = new URLSearchParams(window.location.search).get('page');
  return p && DASH_URL_ALIASES[p] ? DASH_URL_ALIASES[p] : null;
}

function savePayTechReturnSection(section){
  try{
    sessionStorage.setItem('teranga_paytech_return_section', String(section || state.dashSection || 'overview'));
  }catch(e){}
}
function consumePayTechReturnSection(fallback='overview'){
  try{
    const saved=sessionStorage.getItem('teranga_paytech_return_section');
    sessionStorage.removeItem('teranga_paytech_return_section');
    return DASH_URL_ALIASES[saved] ? saved : fallback;
  }catch(e){
    return fallback;
  }
}
function syncDashUrl(key, replace=false){
  if(!DASH_URL_ALIASES[key]) return;
  const url = new URL(window.location.href);
  url.searchParams.set('page', key);
  const method = replace ? 'replaceState' : 'pushState';
  window.history[method]({dashboardSection:key}, '', url.pathname + '?' + url.searchParams.toString() + url.hash);
}

function setDashSection(key){
  // Garde-fou de navigation : simule une vraie protection de page — si le
  // rôle actuellement prévisualisé n'a pas accès à cette section, l'accès
  // est refusé et l'utilisateur est renvoyé vers une section autorisée.
  // (Rappel : ceci est une démonstration d'UX, pas une sécurité réelle —
  // voir la note dans ROLE_SECTIONS.)
  if(!canSeeSection(key)){
    toast(ic('lock',14)+` Accès non autorisé pour le rôle ${simulatedRole}.`, true);
    key = firstAllowedSection();
  }
  state.dashSection = key;
  syncDashUrl(key, false);
  document.querySelectorAll('#dashNav .nav-item').forEach(n=>n.classList.toggle('active', n.dataset.key===key));
  document.querySelectorAll('.mbn-item').forEach(n=>n.classList.toggle('active', n.dataset.key===key || (key==='more'&&n.dataset.key==='more')));
  closeMoreSheet();
  renderDashSection(key);
  hydrateIcons();
}

window.addEventListener('popstate', ()=>{
  if(state.view==='dashboard' && viewerIsStaff){
    const target = requestedDashSection() || 'overview';
    if(target !== state.dashSection) setDashSection(target);
  }
});

function openMoreSheet(){
  // "settings" est volontairement exclu ici : il a désormais son propre
  // accès direct et bien visible depuis Accueil (bloc "Mon compte"),
  // pas besoin de l'avoir aussi dans cette grille secondaire.
  const rest = NAV_ITEMS.filter(([k])=>!MOBILE_PRIMARY.includes(k) && k!=='settings' && canSeeSection(k));
  if(canSeeSection('settings')) rest.push(['abonnement','wallet','Abonnement']);
  document.getElementById('moreSheetGrid').innerHTML = rest.map(([key,icon,label])=>{
    const locked = (key==='staff' && !isPremiumActive());
    return `<button class="more-tile ${locked?'locked':''}" onclick="setDashSection('${key}')">
      <span style="position:relative;display:flex;">${ic(icon,22)}${locked?`<span style="position:absolute;top:-4px;right:-6px;">${ic('lock',11)}</span>`:''}</span>
      ${label}
    </button>`;
  }).join('');
  document.getElementById('moreSheetOverlay').classList.remove('hidden');
  hydrateIcons(document.getElementById('moreSheetGrid'));
}
function closeMoreSheet(){ document.getElementById('moreSheetOverlay').classList.add('hidden'); }

function closeNotifPanel(){
  const el = document.getElementById('notifPanelOverlay');
  if(el) el.remove();
}
function toggleNotifPanel(){
  if(!RESTAURANT.notificationsEnabled){ toast(ic('bell',14)+' Notifications désactivées — activez-les dans Paramètres.', true); return; }
  const existing = document.getElementById('notifPanelOverlay');
  if(existing){ existing.remove(); return; }
  const latest = [...DEMO_ORDERS]
    .sort((a,b)=>new Date(b.createdAt||0)-new Date(a.createdAt||0))
    .slice(0,10);
  const overlay = document.createElement('div');
  overlay.id = 'notifPanelOverlay';
  overlay.style.cssText='position:fixed;inset:0;z-index:1250;background:rgba(0,0,0,.28);display:flex;align-items:flex-start;justify-content:flex-end;padding:76px 18px 18px;';
  overlay.onclick = (e)=>{ if(e.target===overlay) closeNotifPanel(); };
  overlay.innerHTML = `
    <div style="width:min(390px,calc(100vw - 24px));max-height:min(72vh,620px);overflow:auto;background:#131C30;color:#fff;border:1px solid rgba(255,255,255,.10);border-radius:18px;box-shadow:0 18px 55px rgba(0,0,0,.35);">
      <div style="position:sticky;top:0;z-index:2;background:#131C30;border-bottom:1px solid rgba(255,255,255,.09);padding:15px 16px;display:flex;align-items:center;justify-content:space-between;gap:12px;">
        <div><p style="font-size:15px;font-weight:700;">Notifications</p><p style="font-size:11px;color:rgba(255,255,255,.58);margin-top:2px;">Les 10 dernières commandes</p></div>
        <button type="button" onclick="closeNotifPanel()" aria-label="Fermer" style="width:34px;height:34px;border-radius:999px;background:rgba(255,255,255,.06);color:#fff;display:flex;align-items:center;justify-content:center;">${ic('x',17)}</button>
      </div>
      <div style="padding:8px;">
        ${latest.length ? latest.map((o,i)=>`
          <button type="button" onclick="closeNotifPanel();setDashSection('orders')" style="width:100%;text-align:left;padding:12px 10px;border-radius:12px;display:flex;gap:10px;align-items:flex-start;color:#fff;background:${i===0?'rgba(232,135,30,.10)':'transparent'};">
            <span style="width:32px;height:32px;border-radius:10px;background:rgba(232,135,30,.14);display:flex;align-items:center;justify-content:center;flex-shrink:0;color:#F5B24E;">${ic('receipt',16)}</span>
            <span style="min-width:0;flex:1;"><strong style="font-size:12.5px;display:block;">Commande #${String(o.num||'').replace(/</g,'&lt;')}</strong><span style="font-size:11.5px;color:rgba(255,255,255,.72);display:block;margin-top:3px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${String(o.client||'Client').replace(/</g,'&lt;')} · ${fmt(Number(o.total)||0)}</span><span style="font-size:10.5px;color:rgba(255,255,255,.45);display:block;margin-top:3px;">${timeAgo(new Date(o.createdAt||Date.now()))}</span></span>
            <span class="pill ${toneClass(ORDER_STATUS_TONE[o.status])}" style="flex-shrink:0;">${escapeHtml(ORDER_STATUS_LABELS[o.status]||o.status||'Nouvelle')}</span>
          </button>`).join('') : `<div style="padding:28px 14px;text-align:center;color:rgba(255,255,255,.55);font-size:12.5px;">Aucune commande pour le moment.</div>`}
      </div>
    </div>`;
  document.body.appendChild(overlay);
  hydrateIcons(overlay);
  markNotifsSeen();
}
function markNotifsSeen(){
  // Dans la démo, "vu" ne change pas le statut réel de la commande —
  // seule l'action du restaurateur (Commandes → changer le statut) le fait.
  refreshNotifDot();
}
async function logoutDashboard(){
  simulatedRole = null;
  simulatedPermissions = null;
  realAccessKind = null;
  realAccessRole = null;
  realAccessPermissions = null;
  try{ await signOutSupabase(); }
  catch(e){ console.error('Déconnexion locale:',e?.message||'échec'); }
  finally{
    unsubscribeOrdersRealtime();
    unsubscribeReviewsRealtime();
    accessibleRestaurants=[];
    activeRestaurantId=null;
    currentUser=null;
    viewerIsStaff=false;
    try{ localStorage.removeItem('tg_returning_user'); }catch(e){}
    setView('landing');
  }
  toast('Déconnecté.');
}

function dashboardHomeButton(){
  return `<div class="dashboard-home-return" style="margin:0 0 14px;">
    <button type="button" class="btn btn-outline btn-sm" onclick="setDashSection('overview')" style="min-height:38px;">
      ${ic('arrowLeft',15)} Retour à l'accueil
    </button>
  </div>`;
}


/* ---------------- DOMAINE — V2 ---------------- */
const DOMAINE_CADEAU_LIMITE_XOF = 10000;
const DOMAINE_MARGE_XOF = 2000;
const DOMAIN_EDGE_SEARCH = 'recherche-domaines';
const DOMAIN_EDGE_MANAGE = 'gestion-domaines';
const DOMAIN_EDGE_CONFIRM = 'confirmation-paiement-domaines';
let domainSearchResults = [];
let domainSearchBusy = false;
let domainActionBusy = false;
let domainPaymentStatus = '';

function domainNormalizeName(value){
  return String(value || '')
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//i,'')
    .replace(/\/$/,'');
}

function extractDomainRows(data){
  const candidates = data?.results ?? data?.domains ?? data?.data ?? data;
  const arr = Array.isArray(candidates) ? candidates : [];
  return arr.map((r,i)=>{
    if(typeof r === 'string') return {domain:r, price:null, available:true, _i:i};
    const domain = r.domain || r.name || r.fqdn || r.domain_name || r.domainName || '';
    const price = r.customer_price_xof ?? r.client_price_xof ?? r.client_price ?? r.price_client ?? r.customer_price ?? r.price ?? r.amount ?? null;
    const available = r.available ?? r.is_available ?? r.purchasable ?? r.can_purchase ?? true;
    const isStandard = r.isStandard ?? r.is_standard ?? r.standard ?? /\\.(com|net|org)$/i.test(domain);
    const giftEligible = r.gift_eligible ?? r.eligible_for_gift ?? r.eligible ?? false;
    return {...r, domain, price, customer_price_xof:price, available, isStandard, giftEligible, _i:i};
  }).filter(r=>r.domain);
}

function domainPriceNumber(value){
  if(typeof value === 'number') return Number.isFinite(value) ? value : NaN;
  const raw = String(value ?? '').trim();
  if(!raw) return NaN;
  // Accepte aussi une valeur déjà formatée par le backend, ex.
  // "12 374 FCFA" ou "12 374 FCFA/an", sans doubler l'unité.
  const cleaned = raw
    .replace(/FCFA/gi,'')
    .replace(/\/an/gi,'')
    .replace(/[^0-9,.-]/g,'')
    .replace(/,/g,'.');
  return Number(cleaned);
}

function domainFormatPrice(value){
  const n=domainPriceNumber(value);
  return Number.isFinite(n) ? fmt(Math.round(n))+'/an' : 'Prix indisponible';
}

async function appelerFonctionDomaine(nom, corps){
  const {data,error}=await supabaseClient.functions.invoke(nom,{body:corps});
  if(error) throw new Error(error.message || 'Erreur du service domaine.');
  if(data?.error) throw new Error(typeof data.error==='string' ? data.error : (data.error.message || 'Erreur du service domaine.'));
  return data;
}

function isDomainGiftEligible(row){
  return !!row?.giftEligible &&
    state.plan === 'pro' &&
    RESTAURANT.billingCycle === 'annual' &&
    computeEffectiveSubscriptionStatus() === 'active' &&
    RESTAURANT.social?.domain_gift_used !== true &&
    Number(row.price || 0) <= DOMAINE_CADEAU_LIMITE_XOF;
}

function renderDomainSearchResults(){
  const box=document.getElementById('domainSearchResults');
  if(!box) return;
  if(!domainSearchResults.length){
    box.innerHTML='<p style="font-size:12.5px;color:rgba(255,255,255,.70);">Aucun domaine disponible pour cette recherche.</p>';
    return;
  }
  const statusHtml = domainPaymentStatus ? `<div style="margin-bottom:12px;padding:10px 12px;border:1px solid rgba(20,122,72,.22);background:rgba(20,122,72,.06);border-radius:10px;color:var(--forest);font-size:12.5px;font-weight:700;display:flex;align-items:center;gap:7px;">${ic('loader',14,{className:'spin',stroke:'var(--forest)'})}${escapeHtml(domainPaymentStatus)}</div>` : '';
  box.innerHTML=statusHtml + domainSearchResults.map((r,i)=>{
    const gift=isDomainGiftEligible(r);
    const price=gift ? '<span style="font-weight:700;color:var(--forest);">Offert pendant 1 an</span>' : `<span class="font-tabular">${domainFormatPrice(r.price)}</span>`;
    const disabled=r.available===false;
    return `<div class="tr-domain-result domain-result-row">
      <div class="domain-result-main" style="min-width:0;flex:1;">
        <div class="domain-result-name">${escapeHtml(r.domain)}</div>
        <div class="domain-result-price">${price}</div>
      </div>
      <button type="button" class="btn ${gift?'btn-secondary':'btn-outline'} btn-sm" onclick="purchaseDomainByIndex(${i})" ${disabled?'disabled':''}>
        ${gift?'🎁 Offert':'Acheter'}
      </button>
    </div>`;
  }).join('');
  if(typeof hydrateIcons==='function') hydrateIcons(box);
}

async function lancerRechercheDomaine(){
  const input=document.getElementById('domainSearchInput');
  const box=document.getElementById('domainSearchResults');
  const query=domainNormalizeName(input?.value || '');

  if(!query){
    toast('Entrez un nom de domaine.');
    return;
  }

  if(domainSearchBusy) return;

  domainSearchBusy=true;
  domainPaymentStatus='';
  domainSearchResults=[];

  /* Cache local : affichage immédiat sans attendre le réseau. */
  try{
    const cacheRaw=localStorage.getItem('tg_domain_search_cache_'+query);
    const cache=cacheRaw ? JSON.parse(cacheRaw) : null;
    if(cache && Array.isArray(cache.results) && Date.now()-Number(cache.ts||0)<60000){
      domainSearchResults=cache.results.map((r,i)=>({...r,_i:i}));
    }
  }catch(e){}

  if(domainSearchResults.length){
    renderDomainSearchResults();
  }else if(box){
    box.innerHTML='<p style="font-size:12.5px;color:var(--ink-faint);">Recherche des domaines disponibles…</p>';
  }

  try{
    const seen=new Set(domainSearchResults.map(r=>String(r?.domain||'').toLowerCase()).filter(Boolean));
    let batch=0;
    let hasMore=true;
    let firstVisibleBatch=!domainSearchResults.length;
    let pendingDomainRows=[];
    let currentBackendHasMore=false;
    let currentBackendNextBatch=null;

    const fetchDomainBatch=async(batchIndex)=>{
      const body={
        action:'search',
        operation:'search',
        query,
        search:query,
        domain:query,
        restaurant_id:RESTAURANT.id,
        batch:batchIndex,
        limit:5
      };
      try{
        return await appelerFonctionDomaine(DOMAIN_EDGE_SEARCH,body);
      }catch(firstError){
        return await appelerFonctionDomaine(DOMAIN_EDGE_SEARCH,{
          action:'search',
          query,
          restaurant_id:RESTAURANT.id,
          batch:batchIndex,
          limit:5
        });
      }
    };

    const appendBatch=async(batchIndex)=>{
      if(!pendingDomainRows.length){
        const data=await fetchDomainBatch(batchIndex);
        const rows=extractDomainRows(data);
        const fresh=[];
        for(const row of rows){
          const key=String(row?.domain||'').toLowerCase();
          if(!key || seen.has(key)) continue;
          seen.add(key);
          fresh.push(row);
        }
        pendingDomainRows.push(...fresh);
        currentBackendHasMore=data?.has_more === true;
        currentBackendNextBatch=Number.isFinite(Number(data?.next_batch))
          ? Number(data.next_batch)
          : (currentBackendHasMore ? batchIndex + 1 : null);
      }

      const fresh=pendingDomainRows.splice(0,5);
      if(fresh.length){
        const previousCount=domainSearchResults.length;
        domainSearchResults.push(...fresh.map((r,i)=>({...r,_i:previousCount+i})));
        renderDomainSearchResults();
        try{
          localStorage.setItem(
            'tg_domain_search_cache_'+query,
            JSON.stringify({ts:Date.now(),results:domainSearchResults})
          );
        }catch(e){}
      }

      const continueCurrentBatch=pendingDomainRows.length>0;
      return {
        count:fresh.length,
        hasMore:continueCurrentBatch || currentBackendHasMore,
        nextBatch:continueCurrentBatch ? batchIndex : currentBackendNextBatch,
      };
    };

    /* Premier bloc : 5 domaines visibles immédiatement. */
    if(firstVisibleBatch){
      const firstResult=await appendBatch(0);
      hasMore=firstResult.hasMore;
      if(!firstResult.count && !hasMore){
        if(box) box.innerHTML='<p style="font-size:12.5px;color:rgba(255,255,255,.70);">Aucun domaine disponible pour cette recherche.</p>';
        toast('Aucun domaine disponible pour cette recherche.');
        hasMore=false;
      }
      if(hasMore && firstResult.nextBatch !== null) batch=firstResult.nextBatch;
    }else{
      /* Le cache est affiché immédiatement ; on reprend au bloc suivant. */
      batch=Math.max(0,Math.ceil(domainSearchResults.length/5));
      hasMore=true;
    }

    /* Précharge automatiquement le bloc suivant pendant que l'utilisateur
       consulte le précédent. Chaque bloc reste limité à 5 domaines. */
    while(hasMore){
      const result=await appendBatch(batch);
      hasMore=result.hasMore;
      if(hasMore && result.nextBatch !== null) batch=result.nextBatch;
    }

  }catch(e){
    console.error('recherche-domaines:',e);
    if(domainSearchResults.length){
      renderDomainSearchResults();
    }else{
      if(box) box.innerHTML='';
      toast(e.message || 'Recherche impossible. Vérifiez la fonction recherche-domaines dans Supabase.');
    }
  }finally{
    domainSearchBusy=false;
  }
}

function purchaseDomainByIndex(index){
  const row=domainSearchResults[Number(index)];
  if(!row) { toast('Domaine introuvable. Relancez la recherche.'); return; }
  const gift=isDomainGiftEligible(row);
  purchaseDomain(row,gift);
}

function domainPurchaseBody(row,isGift){
  const price=domainPriceNumber(row.price) || 0;
  const cycle=RESTAURANT.billingCycle || 'monthly';
  const plan=state.plan || 'free';
  return {
    // Compatibilité avec la fonction gestion-domaines déjà déployée.
    action:'register',
    operation:isGift?'gift':'purchase',
    mode:isGift?'gift':'purchase',
    type:isGift?'gift':'purchase',
    kind:isGift?'gift':'paid',
    restaurant_id:RESTAURANT.id,
    domain:row.domain,
    domain_name:row.domain,
    price,
    client_price:price,
    customer_price_xof:price,
    plan,
    billing_cycle:cycle,
    is_gift:!!isGift,
    gift:!!isGift
  };
}

function extractRedirectUrl(data){
  return data?.redirect_url || data?.redirectUrl || data?.payment_url || data?.paymentUrl || data?.checkout_url || data?.checkoutUrl || data?.url || data?.payment?.redirect_url || data?.payment?.url || null;
}

async function purchaseDomain(row,isGift=false){
  if(domainActionBusy) return;
  if(!RESTAURANT?.id){ toast('Restaurant introuvable. Reconnectez-vous puis réessayez.'); return; }
  if(!row?.domain){ toast('Domaine invalide.'); return; }
  if(row.available===false){ toast('Ce domaine est indisponible.'); return; }
  if(isGift && !isDomainGiftEligible(row)){ toast('Ce domaine ne peut pas utiliser le cadeau Premium annuel.'); return; }
  if(!isGift && !Number.isFinite(domainPriceNumber(row.price))){ toast('Le prix de ce domaine est indisponible.'); return; }

  domainActionBusy=true;
  try{
    savePayTechReturnSection('settings');
    domainPaymentStatus=isGift ? 'Activation du cadeau…' : 'Préparation du paiement PayTech…';
    renderDomainSearchResults();
    const data=await appelerFonctionDomaine(DOMAIN_EDGE_MANAGE,domainPurchaseBody(row,isGift));
    const redirectUrl=extractRedirectUrl(data);

    if(redirectUrl){
      // Le paiement est créé par Supabase/PayTech. Aucune clé secrète n'est exposée ici.
      window.location.assign(redirectUrl);
      return;
    }

    if(isGift && (data?.ok || data?.success || data?.status==='active' || data?.domain_registered)){
      domainPaymentStatus='';
      toast('Domaine offert activé.');
      await loadRestaurantIntoState(RESTAURANT.id);
      renderDashSection('settings');
      return;
    }

    throw new Error('PayTech n’a pas retourné de lien de paiement. Vérifiez la réponse de gestion-domaines dans Supabase.');
  }catch(e){
    domainPaymentStatus='';
    renderDomainSearchResults();
    console.error('gestion-domaines:',e);
    toast(e.message || 'Impossible de démarrer le paiement du domaine.');
  }finally{
    domainActionBusy=false;
  }
}

async function renouvelerDomaineDepuisInterface(domain,customerPriceXof){
  if(!confirm(`Renouveler ${domain} pour ${fmt(customerPriceXof)} ?`)) return;
  try{
    savePayTechReturnSection('settings');
    const data=await appelerFonctionDomaine(DOMAIN_EDGE_MANAGE,{
      action:'renew',
      operation:'renew',
      kind:'paid',
      domain,
      domain_name:domain,
      restaurant_id:RESTAURANT.id,
      customer_price_xof:Number(customerPriceXof),
      price:Number(customerPriceXof)
    });
    const redirectUrl=extractRedirectUrl(data);
    if(redirectUrl) window.location.assign(redirectUrl);
    else if(data?.ok) toast('Renouvellement lancé.');
    else throw new Error('PayTech n’a pas retourné de lien de paiement.');
  }catch(e){ toast(e.message || 'Renouvellement impossible.'); }
}

function renderDashSection(key){
  const el = document.getElementById('dashContent');
  // Accès qui se termine réellement à la fin de l'essai gratuit OU d'un
  // abonnement expiré : seule la page Abonnement reste accessible pour
  // permettre de renouveler — aucune autre section ne s'affiche tant
  // que le restaurateur n'a pas réactivé son accès. Les données restent
  // toutes intactes dans Supabase, rien n'est supprimé.
  if(isAccessBlocked() && key!=='abonnement'){
    el.innerHTML = `<div class="empty-state" style="max-width:460px;margin:40px auto;text-align:center;">
      ${ic('lock',30,{stroke:'var(--terracotta)'})}
      <h2 class="font-display" style="font-size:18px;margin-top:14px;">${RESTAURANT.trialEndsAt && !RESTAURANT.lastRenewedAt ? "Votre essai gratuit est terminé" : "Votre abonnement est expiré"}</h2>
      <p style="font-size:13px;color:var(--ink-soft);margin-top:8px;">Vos ${PRODUCTS.length} produits, vos ${Object.keys(catsState).length} catalogues et toutes vos données restent conservés. Choisissez un forfait pour retrouver l'accès à votre tableau de bord.</p>
      <button class="btn btn-secondary btn-lg" style="margin-top:18px;" onclick="setDashSection('abonnement')">${ic('arrowRight',15)} Choisir un forfait</button>
    </div>`;
    hydrateIcons();
    return;
  }
  const renderers = {
    overview: dashOverview, orders: dashOrders, products: dashProducts, inventory: dashInventory, pos: dashPos, analytics: dashAnalytics,
    accounting: dashAccounting, categories: dashCategories, variants: dashVariants,
    payments: dashPayments, customers: dashCustomers, qrcode: dashQrcode,
    staff: dashStaff, library: dashLibrary, settings: dashSettings, abonnement: dashAbonnement,
  };
  const bodyHtml = (renderers[key]||dashOverview)();
  const setupHtml = restaurantSetupChecklistHtml();
  el.innerHTML = setupHtml + (key==='overview' ? bodyHtml : dashboardHomeButton() + bodyHtml);
  renderRestaurantSwitcher();
  if(key==='qrcode'){ void renderSavedCustomizedQr(); }
  if(key==='analytics') drawRevenueChart();
  hydrateIcons();
}

/* ---------------- OVERVIEW ---------------- */
function dashOverview(){
  const periodOrders = ordersForPeriod();
  const paidOrders = periodOrders.filter(o=>o.status!=='cancelled');
  const revenue = paidOrders.reduce((s,o)=>s+o.total,0);
  const avgBasket = paidOrders.length ? revenue/paidOrders.length : 0;
  const pending = periodOrders.filter(o=>['new','preparing','ready','delivering'].includes(o.status)).length;
  const completedCount = periodOrders.filter(o=>o.status==='completed').length;
  const uniqueClients = new Set(periodOrders.map(o=>o.phone)).size;
  const activeProducts = PRODUCTS.filter(p=>p.active).length;
  const inactiveProducts = PRODUCTS.filter(p=>!p.active).length;

  const tally = {};
  periodOrders.forEach(o=>o.items.forEach(it=>{ const [name,qty]=orderItemNameQty(it); tally[name]=(tally[name]||0)+qty; }));
  const popular = Object.entries(tally).sort((a,b)=>b[1]-a[1]).slice(0,5);

  return `
  <div class="tr-overview-flow">
    <div class="tr-overview-main">
  ${notificationBlockedBannerHtml()}
  <div class="flex items-center justify-between" style="margin-bottom:14px;flex-wrap:wrap;gap:10px;">
    <div><h1 class="font-display" style="font-size:22px;">Vue d'ensemble</h1><p style="font-size:13px;color:var(--ink-soft);">Suivez l'activité de <span class="resto-name">${escapeHtml(RESTO_NAME)}</span> en un coup d'œil.</p></div>
  </div>
  <div style="margin-bottom:18px;">${periodPickerHtml()}</div>
  ${periodOrders.length===0 ? `<div class="empty-state" style="margin-bottom:20px;">${ic('receipt',24,{stroke:'var(--ink-faint)'})}<p style="margin-top:8px;font-size:13px;color:var(--ink-soft);">Aucune donnée pour cette période.</p></div>` : ''}
  <div class="grid" style="grid-template-columns:repeat(4,1fr);gap:14px;margin-bottom:14px;">
    <div class="stat-card">${icBadge('wallet',{size:36,bg:'rgba(232,135,30,.12)',color:'var(--amber-deep)'})}<p class="font-tabular" style="font-size:21px;font-weight:700;margin-top:10px;">${fmt(revenue)}</p><p style="font-size:11.5px;color:var(--ink-soft);">Chiffre d'affaires</p></div>
    <div class="stat-card">${icBadge('bag',{size:36,bg:'var(--forest-soft)',color:'var(--forest)'})}<p class="font-tabular" style="font-size:21px;font-weight:700;margin-top:10px;">${periodOrders.length}</p><p style="font-size:11.5px;color:var(--ink-soft);">Commandes</p></div>
    <div class="stat-card">${icBadge('receipt',{size:36,bg:'rgba(43,24,16,.06)',color:'var(--ink)'})}<p class="font-tabular" style="font-size:21px;font-weight:700;margin-top:10px;">${fmt(avgBasket)}</p><p style="font-size:11.5px;color:var(--ink-soft);">Panier moyen</p></div>
    <div class="stat-card">${icBadge('users',{size:36,bg:'var(--terracotta-soft)',color:'var(--terracotta)'})}<p class="font-tabular" style="font-size:21px;font-weight:700;margin-top:10px;">${uniqueClients}</p><p style="font-size:11.5px;color:var(--ink-soft);">Clients uniques</p></div>
  </div>
  <div class="grid" style="grid-template-columns:repeat(4,1fr);gap:14px;margin-bottom:20px;">
    <div class="stat-card">${icBadge('clock',{size:32,bg:'rgba(232,135,30,.12)',color:'var(--amber-deep)'})}<p class="font-tabular" style="font-size:18px;font-weight:700;margin-top:8px;">${pending}</p><p style="font-size:11px;color:var(--ink-soft);">Commandes en attente</p></div>
    <div class="stat-card">${icBadge('checkCircle',{size:32,bg:'var(--forest-soft)',color:'var(--forest)'})}<p class="font-tabular" style="font-size:18px;font-weight:700;margin-top:8px;">${completedCount}</p><p style="font-size:11px;color:var(--ink-soft);">Commandes terminées</p></div>
    <div class="stat-card">${icBadge('utensils',{size:32,bg:'rgba(43,24,16,.06)',color:'var(--ink)'})}<p class="font-tabular" style="font-size:18px;font-weight:700;margin-top:8px;">${activeProducts}</p><p style="font-size:11px;color:var(--ink-soft);">Produits actifs</p></div>
    <div class="stat-card">${icBadge('eyeOff',{size:32,bg:'var(--terracotta-soft)',color:'var(--terracotta)'})}<p class="font-tabular" style="font-size:18px;font-weight:700;margin-top:8px;">${inactiveProducts}</p><p style="font-size:11px;color:var(--ink-soft);">Produits indisponibles</p></div>
  </div>
  <div class="grid" style="grid-template-columns:repeat(2,1fr);gap:20px;">
    <div class="card" style="padding:18px;">
      <div class="flex justify-between items-center" style="margin-bottom:12px;"><h2 class="font-display" style="font-size:16px;">Commandes récentes</h2><a href="#" onclick="setDashSection('orders');return false;" style="font-size:12px;color:var(--amber-ink);font-weight:600;display:flex;align-items:center;gap:3px;">Tout voir ${ic('arrowRight',12)}</a></div>
      ${periodOrders.length===0 ? `<p style="font-size:13px;color:var(--ink-faint);text-align:center;padding:20px 0;">Aucune commande sur cette période.</p>` : periodOrders.slice(0,5).map(o=>`<div class="flex items-center justify-between" style="padding:9px 0;border-top:1px solid var(--cream-line);">
        <div><p class="font-tabular" style="font-size:13px;font-weight:600;">#${escapeHtml(o.num)}</p><p style="font-size:11px;color:var(--ink-faint);">${timeAgo(o.createdAt)}</p></div>
        <span class="font-tabular" style="font-size:13px;">${fmt(o.total)}</span>
        <span class="pill ${toneClass(ORDER_STATUS_TONE[o.status])}">${escapeHtml(ORDER_STATUS_LABELS[o.status]||o.status||'Nouvelle')}</span>
      </div>`).join('')}
    </div>
    <div class="card" style="padding:18px;">
      <h2 class="font-display" style="font-size:16px;margin-bottom:12px;">Produits populaires</h2>
      ${popular.length===0 ? `<p style="font-size:13px;color:var(--ink-faint);text-align:center;padding:20px 0;">Aucun produit vendu pendant cette période.</p>` : popular.map(([name,qty],i)=>`<div class="flex items-center gap-3" style="padding:7px 0;">
        <span class="font-display" style="color:rgba(245,178,78,.75);width:18px;">${i+1}</span>
        <span style="flex:1;font-size:13px;">${name}</span>
        <span class="font-tabular pill pill-neutral" style="font-size:11px;">${qty} vendus</span>
      </div>`).join('')}
    </div>
  </div>
  </div>

  <!-- Action principale mobile : ajout d’un nouveau produit, volontairement
       placée juste au-dessus du QR Code sur l’Accueil pour être immédiatement visible. -->
  <div class="mobile-tablet-only tr-mobile-add" style="margin-top:18px;">
    ${canAddProduct() ? `
      <button onclick="setDashSection('products');openProductForm();" class="card" style="width:100%;padding:17px 18px;border:1.5px solid rgba(232,135,30,.45);background:linear-gradient(135deg,#fff,#fffaf2);color:#0F1830;display:flex;align-items:center;justify-content:center;gap:10px;text-align:center;box-shadow:0 10px 24px rgba(232,135,30,.14);border-radius:16px;">
        <span style="width:40px;height:40px;border-radius:12px;background:var(--amber);display:flex;align-items:center;justify-content:center;flex-shrink:0;color:#fff;box-shadow:0 6px 14px rgba(232,135,30,.22);">${ic('plus',20,{stroke:'#fff'})}</span>
        <span style="font-size:15px;font-weight:800;letter-spacing:-.01em;">Ajouter un nouveau plat</span>
      </button>` : `
      <div class="card" style="width:100%;padding:15px 16px;border:1.5px solid rgba(240,101,58,.25);background:#fff9f7;color:#0F1830;display:flex;align-items:center;gap:10px;text-align:left;border-radius:16px;">
        <span style="width:40px;height:40px;border-radius:12px;background:rgba(240,101,58,.12);display:flex;align-items:center;justify-content:center;flex-shrink:0;color:var(--terracotta);">${ic('lock',18,{stroke:'var(--terracotta)'})}</span>
        <span style="flex:1;min-width:0;">
          <span style="display:block;font-size:14px;font-weight:800;">Limite de produits atteinte</span>
          <span style="display:block;font-size:11.5px;color:#5b4b45;margin-top:2px;">Passez à Starter ou Premium pour ajouter un nouveau produit.</span>
        </span>
      </div>`}
  </div>

  <!-- QR Code mobile : aperçu directement sur Accueil pour éviter de
       devoir ouvrir un menu secondaire. Le même lien canonique est utilisé
       partout dans le tableau de bord. -->
  <div class="mobile-tablet-only tr-mobile-qr" style="margin-top:18px;">
    <div class="card mobile-qr-card" style="padding:16px;display:flex;align-items:center;gap:14px;">
      <div style="flex:1;min-width:0;">
        <p style="font-size:11px;font-weight:700;text-transform:uppercase;color:var(--ink-faint);margin-bottom:4px;">QR Code</p>
        <p style="font-size:13.5px;font-weight:700;margin-bottom:4px;">Votre QR Code est prêt</p>
        <p style="font-size:11.5px;color:var(--ink-soft);">Scannez-le ou partagez votre lien public.</p>
        <button class="btn btn-secondary btn-sm" style="margin-top:10px;" onclick="setDashSection('qrcode')">${ic('qrcode',14)} Afficher le QR Code</button>
      </div>
      <img src="${`https://api.qrserver.com/v1/create-qr-code/?size=160x160&margin=8&data=${encodeURIComponent(publicRestaurantUrl(RESTAURANT.slug))}` }" alt="QR Code ${escapeAttr(RESTO_NAME)}" width="112" height="112" loading="lazy" style="width:112px;height:112px;object-fit:contain;background:#fff;border:1px solid var(--cream-line);border-radius:14px;flex-shrink:0;">
    </div>
  </div>

  <!-- Accueil mobile/tablette : accès direct aux 9 sections demandées.
       Les mêmes destinations, icônes et permissions existantes sont réutilisées.
       Le clic passe toujours par setDashSection(), comme la navigation existante. -->
  <div class="mobile-tablet-only tr-mobile-direct-sections">
    ${[
      ['inventory','layers','Inventaire'],
      ['pos','calculator','Caisse'],
      ['analytics','chart','Analyses'],
      ['accounting','wallet','Comptabilité'],
      ['categories','grid','Catégories'],
      ['variants','sliders','Variantes'],
      ['payments','card','Paiements'],
      ['staff','userGroup','Personnel'],
      ['abonnement','wallet','Abonnement']
    ].filter(([key])=>canSeeSection(key)).map(([key,icon,label])=>{
      const locked = key==='staff' && !isPremiumActive();
      return `<button type="button" class="more-tile ${locked?'locked':''}" onclick="setDashSection('${key}')">
        <span style="position:relative;display:flex;">${ic(icon,22)}${locked?`<span style="position:absolute;top:-4px;right:-6px;">${ic('lock',11)}</span>`:''}</span>
        <span>${label}</span>
      </button>`;
    }).join('')}
  </div>

  <!-- Mobile/tablette : "Plus de fonctionnalités" en haut et en blanc,
       puis "Mon compte" en bas. -->
  <div class="mobile-tablet-only tr-mobile-account" style="flex-direction:column;gap:10px;margin-top:20px;">
    <button onclick="openMoreSheet()" class="card mobile-more-card flex items-center gap-3" style="padding:16px;width:100%;text-align:left;background:#fff;color:#0F1830;border:1px solid rgba(15,24,48,.12);box-shadow:0 10px 26px rgba(15,24,48,.12);">
      <span style="width:36px;height:36px;border-radius:11px;background:#0F1830;display:flex;align-items:center;justify-content:center;flex-shrink:0;color:#fff;">${ic('grid',17,{stroke:'#fff'})}</span>
      <span style="flex:1;">
        <span style="display:block;font-size:13.5px;font-weight:700;color:#0F1830;">Plus de fonctionnalités</span>
        <span style="display:block;font-size:11px;color:#4b5563;">Analyses, comptabilité, catégories, variantes, paiements, personnel, inventaire</span>
      </span>
      ${ic('arrowRight',15,{stroke:'#0F1830'})}
    </button>

    <div class="card" style="padding:16px;">
      <p style="font-size:11px;font-weight:700;text-transform:uppercase;color:var(--ink-faint);margin-bottom:10px;">Mon compte</p>
      <div class="flex-col gap-2">
        <button onclick="setDashSection('settings')" class="flex items-center gap-3" style="width:100%;padding:10px 4px;text-align:left;">
          <span style="width:34px;height:34px;border-radius:10px;background:var(--cream);display:flex;align-items:center;justify-content:center;flex-shrink:0;">${ic('settings',16)}</span>
          <span style="flex:1;font-size:13.5px;font-weight:500;">Paramètres</span>
          ${ic('arrowRight',14,{stroke:'var(--ink-faint)'})}
        </button>
        <button onclick="logoutDashboard()" class="flex items-center gap-3" style="width:100%;padding:10px 4px;text-align:left;">
          <span style="width:34px;height:34px;border-radius:10px;background:var(--terracotta-soft);display:flex;align-items:center;justify-content:center;flex-shrink:0;color:var(--terracotta);">${ic('logout',16)}</span>
          <span style="flex:1;font-size:13.5px;font-weight:500;color:var(--terracotta);">Déconnexion</span>
        </button>
      </div>
    </div>
    </div>
  </div>`;
}

/* ---------------- ORDERS ---------------- */
let orderSearch = '';
let orderStatusFilter = 'all';
const ORDER_STATUS_FILTERS = [['all','Toutes'],['new','Nouvelles'],['preparing','En préparation'],['ready','Prêtes'],['delivering','En livraison'],['completed','Terminées'],['cancelled','Annulées']];

function dashOrders(){
  return `
  <h1 class="font-display" style="font-size:24px;margin-bottom:4px;">Commandes</h1>
  <p style="font-size:13px;color:var(--ink-soft);margin-bottom:14px;">Toutes les commandes reçues par ${escapeHtml(RESTO_NAME)}.</p>
  ${DEMO_ORDERS.length===0 ? `<div class="empty-state">${ic('receipt',26,{stroke:'var(--amber-deep)'})}<p style="margin-top:10px;font-size:13.5px;color:var(--ink-soft);">Aucune commande pour le moment.</p><p style="font-size:12px;color:var(--ink-faint);margin-top:4px;">Les commandes passées sur votre site public apparaîtront ici automatiquement.</p></div>` : `
  <div style="position:relative;max-width:280px;margin-bottom:12px;"><span style="position:absolute;left:12px;top:50%;transform:translateY(-50%);color:var(--ink-faint);">${ic('search',14)}</span><input class="field-input" style="padding-left:34px;" placeholder="Rechercher (nom, n° commande)..." value="${escapeAttr(orderSearch)}" oninput="orderSearch=this.value;document.getElementById('ordersTableBody').innerHTML=ordersRowsHtml();"></div>
  <div class="flex gap-2 overflow-x-auto" style="margin-bottom:14px;">
    ${ORDER_STATUS_FILTERS.map(([key,label])=>`<button class="pill ${orderStatusFilter===key?'pill-ink':'pill-neutral'}" style="cursor:pointer;flex-shrink:0;" onclick="orderStatusFilter='${key}';renderDashSection('orders');">${label}</button>`).join('')}
  </div>
  <div class="card overflow-x-auto">
    <table class="data-table">
      <thead><tr><th>Commande</th><th>Client</th><th>Type</th><th>Paiement</th><th>Total</th><th>Statut</th></tr></thead>
      <tbody id="ordersTableBody">${ordersRowsHtml()}</tbody>
    </table>
  </div>`}
  <div id="orderDetailOverlay" class="hidden" style="position:fixed;inset:0;z-index:100;">
    <div style="position:absolute;inset:0;background:rgba(43,24,16,.4);" onclick="closeOrderDetail()"></div>
    <div id="orderDetailPanel" style="position:absolute;right:0;top:0;bottom:0;width:100%;max-width:420px;background:var(--surface);overflow-y:auto;box-shadow:-10px 0 30px rgba(0,0,0,.15);"></div>
  </div>`;
}
function filteredOrders(){
  const q = String(orderSearch||'').trim().toLowerCase();
  return DEMO_ORDERS.filter(o => {
    if(!o || typeof o!=='object') return false;
    const client=String(o.client||'').toLowerCase();
    const num=String(o.num||'').toLowerCase();
    const phone=String(o.phone||'').toLowerCase();
    return (orderStatusFilter==='all' || o.status===orderStatusFilter) &&
      (!q || client.includes(q) || num.includes(q) || phone.includes(q));
  });
}
function ordersRowsHtml(){
  const list = filteredOrders();
  if(list.length===0) return `<tr><td colspan="6" style="text-align:center;padding:24px;color:var(--ink-faint);">Aucune commande ne correspond à ces critères.</td></tr>`;
  return list.map((o)=>{
    const i = DEMO_ORDERS.indexOf(o);
    return `<tr onclick="openOrderDetail(${i})">
      <td><p class="font-tabular" style="font-weight:600;">#${escapeHtml(o.num)}</p><p style="font-size:11px;color:var(--ink-faint);">${timeAgo(o.createdAt)}</p></td>
      <td style="color:var(--ink-soft);">${escapeHtml(o.client)}</td>
      <td style="color:var(--ink-soft);">${escapeHtml(orderDisplayType(o))}</td>
      <td><div class="flex items-center gap-2">${paymentMark(o.pay,20)}<span class="pill ${toneClass(PAY_STATUS_TONE[o.payStatus])}">${PAY_STATUS_LABELS[o.payStatus]}</span></div></td>
      <td class="font-tabular">${fmt(o.total)}</td>
      <td><span class="pill ${toneClass(ORDER_STATUS_TONE[o.status])}">${escapeHtml(ORDER_STATUS_LABELS[o.status]||o.status||'Nouvelle')}</span></td>
    </tr>`;
  }).join('');
}
function orderProgressHtml(o){
  const delivery = isDeliveryOrder(o.type);
  const steps = delivery
    ? [['new','receipt','Nouvelle'],['preparing','flame','Préparation'],['ready','package','Prête'],['delivering','bike','En livraison'],['completed','checkCircle','Terminée']]
    : [['new','receipt','Nouvelle'],['preparing','flame','Préparation'],['ready','package','Prête'],['completed','checkCircle','Terminée']];
  const idx = steps.findIndex(s=>s[0]===o.status);
  const current = idx < 0 ? 0 : idx;
  return `<div style="display:flex;align-items:flex-start;gap:0;margin:0 0 18px;padding:2px 0 0;">
    ${steps.map((s,i)=>{
      const done=i<current, active=i===current;
      return `<div style="flex:1;min-width:0;text-align:center;position:relative;">
        ${i<steps.length-1?`<div style="position:absolute;left:50%;right:-50%;top:18px;height:2px;background:${i<current?'var(--amber)':'var(--cream-line)'};z-index:0;"></div>`:''}
        <div style="position:relative;z-index:1;margin:0 auto;width:36px;height:36px;border-radius:50%;display:flex;align-items:center;justify-content:center;background:${done||active?'var(--amber)':'#E8E2D9'};color:${done||active?'#fff':'var(--ink-faint)'};${active?'box-shadow:0 0 0 5px rgba(232,135,30,.14);':''}">${done?ic('check',16):ic(s[1],16)}</div>
        <p style="font-size:10.5px;font-weight:${active?'700':'600'};color:${active?'var(--amber-ink)':done?'var(--ink-soft)':'var(--ink-faint)'};margin-top:7px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${s[2]}</p>
      </div>`;
    }).join('')}
  </div>`;
}
function printOrderDetail(i){
  const panel=document.getElementById('orderDetailPanel');
  const o=DEMO_ORDERS[i];
  if(!panel || !o) return;
  const w=window.open('','_blank','width=760,height=900');
  if(!w){ toast('Autorisez les fenêtres contextuelles pour imprimer la commande.'); return; }
  w.document.write(`<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>Commande #${escapeAttr(o.num)}</title><style>body{font-family:Arial,sans-serif;color:#222;padding:28px;max-width:760px;margin:auto}h1{font-size:24px;margin:0 0 4px}p{margin:6px 0}.line{display:flex;justify-content:space-between;padding:9px 0;border-bottom:1px solid #ddd}.muted{color:#666;font-size:12px}.total{font-size:20px;font-weight:700;margin-top:14px}</style></head><body><h1>Commande #${escapeAttr(o.num)}</h1><p class="muted">${escapeHtml(RESTO_NAME)} · ${escapeHtml(timeAgo(o.createdAt))}</p><hr><p><b>Client :</b> ${escapeHtml(o.client)}</p><p><b>Téléphone :</b> ${escapeHtml(o.phone)}</p><p><b>Type :</b> ${escapeHtml(orderDisplayType(o))}</p>${o.orderType==='dine_in' && String(o.table||'').trim()?`<p><b>Numéro de table :</b> ${escapeHtml(o.table)}</p>`:''}${o.address?`<p><b>Adresse :</b> ${escapeHtml(o.address)}</p>`:''}<h2>Produits</h2>${(o.items||[]).map(it=>{const isLegacy=Array.isArray(it),name=isLegacy?it[0]:it.name,qty=Math.max(1,Number(isLegacy?it[1]:it.qty)||1),u=orderItemPrice(it),t=u===null?null:u*qty;return `<div class="line"><span>${qty} × ${escapeHtml(name)}</span><span>${t===null?'—':fmt(t)}</span></div>`}).join('')}<p class="total">Total : ${fmt(o.total)}</p>


</body></html>`);
  w.document.close(); w.focus(); setTimeout(()=>w.print(),150);
}
function openOrderDetail(i){
  const o = DEMO_ORDERS[i];
  if(!o) return;
  // Mémorise la commande actuellement ouverte pour que les mises à jour
  // Realtime de cette même commande ne reconstruisent jamais tout le dashboard.
  window.__terangaOpenOrderId = o.id;
  const action = nextStatusAction(o);
  const isTerminal = o.status==='completed' || o.status==='cancelled';
  const phone = String(o.phone||'').replace(/[^0-9+]/g,'');
  const items = Array.isArray(o.items)?o.items:[];
  const subtotal = items.reduce((sum,it)=>{const u=orderItemPrice(it); const q=Math.max(1,Number(Array.isArray(it)?it[1]:it.qty)||1); return sum+(u===null?0:u*q);},0);
  const delivery = isDeliveryOrder(o.type);
  const deliveryFee = delivery ? Math.max(0, Number(o.total||0)-subtotal) : 0;
  const hasPricedItems = items.some(it=>orderItemPrice(it)!==null);
  document.getElementById('orderDetailPanel').innerHTML = `
    <div style="background:#0F1830;color:#fff;min-height:100%;">
      <div style="padding:18px 20px 14px;display:flex;align-items:center;justify-content:space-between;position:sticky;top:0;z-index:2;background:#0F1830;">
        <div><p class="font-tabular" style="font-size:18px;font-weight:700;">#${escapeHtml(o.num)}</p><p style="font-size:11px;color:#AAB4C7;margin-top:2px;">${escapeHtml(timeAgo(o.createdAt))}</p></div>
        <button type="button" onclick="closeOrderDetail()" style="width:38px;height:38px;border-radius:50%;border:1px solid rgba(255,255,255,.14);background:rgba(255,255,255,.06);color:#fff;display:flex;align-items:center;justify-content:center;">${ic('x',18,{stroke:'#fff'})}</button>
      </div>
      <div style="padding:0 18px 28px;">
        ${orderProgressHtml(o)}
        <div style="background:#18233D;border-radius:16px;padding:14px 15px;margin-bottom:12px;">
          <p style="font-size:10.5px;font-weight:700;text-transform:uppercase;letter-spacing:.06em;color:#B8C2D5;margin-bottom:9px;">Client</p>
          <p style="font-size:14px;display:flex;align-items:center;gap:8px;margin-bottom:8px;">${ic('users',15,{stroke:'#D8E0EF'})}${escapeHtml(o.client)}</p>
          <p style="font-size:14px;display:flex;align-items:center;gap:8px;margin-bottom:8px;">${ic('phone',15,{stroke:'#D8E0EF'})}${escapeHtml(o.phone)}</p>
          <p style="font-size:14px;display:flex;align-items:flex-start;gap:8px;">${ic('mapPin',15,{stroke:'#D8E0EF'})}<span>${escapeHtml(orderDisplayType(o))}</span></p>
          ${o.orderType==='dine_in' && String(o.table||'').trim()?`<p style="font-size:14px;display:flex;align-items:flex-start;gap:8px;margin-top:8px;">${ic('utensils',15,{stroke:'#D8E0EF'})}<span>Numéro de table : ${escapeHtml(o.table)}</span></p>`:''}
          ${o.address?`<p style="font-size:13px;display:flex;align-items:flex-start;gap:8px;margin-top:8px;color:#D8E0EF;">${ic('home',15,{stroke:'#D8E0EF'})}<span>${escapeHtml(o.address)}</span></p>`:''}
        </div>
        <div style="display:flex;gap:9px;margin-bottom:12px;">
          ${phone?`<a href="tel:${phone}" style="flex:1;display:flex;align-items:center;justify-content:center;gap:8px;padding:12px;border:1px solid #4DA3FF;border-radius:10px;color:#67B5FF;font-weight:700;text-decoration:none;font-size:13px;">${ic('phone',16,{stroke:'#67B5FF'})} Appeler</a>`:''}
          <button type="button" onclick="printOrderDetail(${i})" style="flex:1;display:flex;align-items:center;justify-content:center;gap:8px;padding:12px;border:1px solid #4DA3FF;border-radius:10px;background:transparent;color:#67B5FF;font-weight:700;font-size:13px;">${ic('printer',16,{stroke:'#67B5FF'})} Imprimer</button>
        </div>
        <div style="background:#18233D;border-radius:16px;padding:15px;margin-bottom:12px;">
          <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:10px;">
            <p style="font-size:10.5px;font-weight:700;text-transform:uppercase;letter-spacing:.06em;color:#B8C2D5;">Produits commandés</p>
            <span style="font-size:10px;color:#9DA9BE;">Prix unitaire · Total</span>
          </div>
          <div style="display:grid;grid-template-columns:minmax(0,1fr) auto auto;gap:10px;color:#8F9BB0;font-size:10px;padding-bottom:6px;"><span>Produit</span><span>Qté</span><span>Total</span></div>
          ${items.length?items.map(orderItemLine).join(''):'<p style="font-size:13px;color:#9DA9BE;padding:10px 0;">Aucun produit.</p>'}
          ${o.notes?`<div style="background:rgba(232,135,30,.09);border-radius:10px;padding:10px 12px;margin-top:10px;"><p style="font-size:10px;font-weight:700;text-transform:uppercase;color:#F5B24E;margin-bottom:3px;">Note du client</p><p style="font-size:12.5px;color:#D8E0EF;">${escapeHtml(o.notes)}</p></div>`:''}
          <div style="border-top:1px solid rgba(255,255,255,.12);margin-top:12px;padding-top:12px;">
            <div style="display:flex;justify-content:space-between;font-size:13px;color:#C9D2E2;margin-bottom:8px;"><span>Sous-total</span><span class="font-tabular">${hasPricedItems?fmt(subtotal):'—'}</span></div>
            ${delivery?`<div style="display:flex;justify-content:space-between;font-size:13px;color:#C9D2E2;margin-bottom:8px;"><span>Livraison</span><span class="font-tabular">${fmt(deliveryFee)}</span></div>`:''}
            <div style="display:flex;justify-content:space-between;font-size:18px;font-weight:800;padding-top:10px;border-top:1px solid rgba(255,255,255,.12);"><span>Total à payer</span><span class="font-tabular" style="color:#F5B24E;">${fmt(o.total)}</span></div>
            <div style="display:flex;align-items:center;gap:8px;margin-top:10px;">${paymentMark(o.pay,21)}<span style="font-size:12.5px;color:#C9D2E2;">${orderDisplayPayment(o.pay)}</span><span class="pill" style="margin-left:auto;${o.payStatus==='paid'?'background:#234B32;color:#8DE0A8;':'background:rgba(232,135,30,.16);color:#F5B24E;'}">${escapeHtml(PAY_STATUS_LABELS[o.payStatus]||o.payStatus||'Statut inconnu')}</span></div>
          </div>
        </div>
        ${orderWhatsappSecoursHtml(o)}
        ${action?`<button type="button" onclick="changeOrderStatus(${i},'${action.next}',event)" class="btn btn-secondary btn-lg w-full" style="margin-top:2px;">${ic(action.icon,16)} ${action.label}</button>`:''}
        ${!isTerminal?`<button type="button" onclick="if(confirm('Annuler cette commande ?'))changeOrderStatus(${i},'cancelled',event)" style="margin-top:10px;font-size:12px;color:#F07A63;text-align:center;width:100%;padding:8px;background:transparent;border:0;">Annuler la commande</button>`:''}
      </div>
    </div>`;
  hydrateIcons(document.getElementById('orderDetailPanel'));
  document.getElementById('orderDetailOverlay').classList.remove('hidden');
  chargerEtatNotificationWhatsapp(o);
}

/* Secours WhatsApp (30/11) — dans la fiche commande du gestionnaire :
   - l'état réel de la notification automatique (envoyée / en échec / en cours / aucune) ;
   - « Écrire au client » : ouvre WhatsApp SUR L'APPAREIL DU RESTAURANT vers le numéro du client ;
   - « Partager la commande » : ouvre WhatsApp sans destinataire (cuisine, livreur, groupe…).
   Aucun envoi automatique : la personne choisit le contact et appuie sur « Envoyer ». */
function orderWhatsappSecoursHtml(o){
  const client = trNumeroWhatsappClient(o.phone);
  const details = {num:o.num, client:o.client||'', phone:o.phone||'', items:o.items, total:o.total,
    typeLabel:orderDisplayType(o), address:o.address||'', paymentLabel:orderDisplayPayment(o.pay), notes:o.notes||''};
  const texteClient = trTexteCommandeWhatsapp(details, `Bonjour ${o.client||''}, ${RESTAURANT.name||'le restaurant'} a bien reçu votre commande.`);
  const textePartage = trTexteCommandeWhatsapp(details, `Nouvelle commande — ${RESTAURANT.name||'TerangaResto'}`);
  const bouton = 'flex:1;display:flex;align-items:center;justify-content:center;gap:8px;padding:12px;border:1px solid #1FA855;border-radius:10px;color:#5BD68A;font-weight:600;font-size:13px;text-decoration:none;';
  const etat = RESTAURANT.orderNotificationChannel === 'whatsapp'
    ? `<p id="waNotifEtat" data-order-id="${escapeAttr(o.id||'')}" style="font-size:12px;color:#B8C2D5;margin-bottom:8px;">Notification WhatsApp automatique : vérification…</p>`
    : '';
  return `<div style="background:#18233D;border-radius:16px;padding:14px 15px;margin-bottom:12px;">
      <p style="font-size:10.5px;font-weight:700;text-transform:uppercase;letter-spacing:.06em;color:#B8C2D5;margin-bottom:9px;">WhatsApp</p>
      ${etat}
      <div style="display:flex;gap:9px;">
        ${client?`<a data-wa-client="1" href="${escapeAttr(trLienWhatsapp(client, texteClient))}" target="_blank" rel="noopener" style="${bouton}">${ic('phone',15)} Écrire au client</a>`:''}
        <a data-wa-partage="1" href="${escapeAttr(trLienWhatsapp('', textePartage))}" target="_blank" rel="noopener" style="${bouton}">${ic('receipt',15)} Partager la commande</a>
      </div>
      <p style="font-size:11px;color:#8F9BB0;margin-top:8px;">Ouvre WhatsApp avec le message prêt ; rien n'est envoyé tant que vous n'appuyez pas sur « Envoyer ».</p>
    </div>`;
}
async function chargerEtatNotificationWhatsapp(o){
  const zone = document.getElementById('waNotifEtat');
  if(!zone || !o || !o.id || typeof supabaseClient === 'undefined') return;
  const libelle = t => { if(zone.dataset.orderId===String(o.id)) zone.textContent = 'Notification WhatsApp automatique : ' + t; };
  try{
    const {data, error} = await supabaseClient.from('order_notification_deliveries')
      .select('status,attempts,sent_at,error').eq('order_id', o.id).eq('channel','whatsapp');
    if(error) return libelle('état indisponible — utilisez « Partager la commande » si besoin.');
    const rows = data || [];
    if(!rows.length) return libelle('aucune trace d\'envoi pour l\'instant (la commande reste enregistrée ici).');
    if(rows.some(r=>r.status==='sent')) return libelle('envoyée ✓');
    if(rows.some(r=>r.status==='processing' || r.status==='pending')) return libelle('en cours…');
    const err = String((rows.find(r=>r.error)||{}).error||'').slice(0,90);
    libelle('en échec' + (err ? ` (${err})` : '') + ' — utilisez « Partager la commande ».');
  }catch(e){ libelle('état indisponible.'); }
}
function closeOrderDetail(){
  document.getElementById('orderDetailOverlay').classList.add('hidden');
  window.__terangaOpenOrderId = null;
}
/* Seul véritable point d'écriture du statut d'une commande — la
   fonction persistOrderUpdate() existait déjà mais n'était appelée par
   AUCUNE action de l'interface (aucun contrôle de changement de statut
   n'existait), ce qui rendait le suivi client → statut réel côté
   restaurateur impossible à déclencher. Corrigé ici : met à jour l'état
   local immédiatement (retour visuel instantané), puis persiste dans
   Supabase — protégé par la policy RLS orders_staff_update, donc même
   un appel direct par un rôle non autorisé échouerait côté serveur. */
/* CORRECTION DE LA RÉGRESSION SIGNALÉE (le restaurateur était éjecté de
   la commande à chaque changement de statut) : orderDetailOverlay/
   orderDetailPanel font partie du HTML retourné par dashOrders()
   elle-même — appeler renderDashSection(state.dashSection) juste après
   avoir rouvert le panneau remplaçait TOUT #dashContent, y compris ce
   panneau qu'on venait de rouvrir, qui repartait dans son état "hidden"
   par défaut. Corrigé : on ne rafraîchit plus que le tableau en
   arrière-plan (ordersTableBody), qui existe indépendamment du
   panneau — jamais tout #dashContent. */
function changeOrderStatus(i, newStatus, ev){
  if(ev && typeof ev.preventDefault==='function') ev.preventDefault();
  if(ev && typeof ev.stopPropagation==='function') ev.stopPropagation();
  const o = DEMO_ORDERS[i];
  if(!o || o.status === newStatus) return false;
  o.status = newStatus;
  // Met à jour uniquement le panneau de LA MÊME commande : aucune navigation,
  // aucun changement de section et aucun fermeture automatique.
  openOrderDetail(i);
  const tbody = document.getElementById('ordersTableBody');
  if(tbody) tbody.innerHTML = ordersRowsHtml();
  refreshNotifDot();
  persistOrderUpdate(o);
  return false;
}

/* ---------------- CAISSE (POS) ---------------- */
function dashPos(){
  const periodOrders = ordersForPeriod();
  // CORRECTION : "Total encaissé" restait à 0 FCFA car il filtrait sur
  // payStatus==='paid' — un champ qui n'est en réalité JAMAIS mis à
  // jour nulle part dans le projet (aucun système de confirmation de
  // paiement électronique n'existe pour les commandes clients ; Wave/
  // Orange Money restent des moyens déclaratifs, encaissés en réalité
  // à la livraison/au retrait, comme les espèces). Le signal réel et
  // déjà disponible qu'un encaissement a effectivement eu lieu est le
  // statut de la commande : une commande marquée "Terminée" a été
  // réellement remise au client, donc réellement payée. Les commandes
  // annulées restent explicitement exclues.
  const paid = periodOrders.filter(o=>o.status==='completed');
  const total = paid.reduce((s,o)=>s+o.total,0);
  const byMethod = {};
  paid.forEach(o=>{ byMethod[o.pay]=(byMethod[o.pay]||0)+o.total; });
  const pending = periodOrders.filter(o=>['new','preparing','ready','delivering'].includes(o.status)).length;
  const cancelled = periodOrders.filter(o=>o.status==='cancelled').length;

  return `
  
  <h1 class="font-display" style="font-size:22px;margin-bottom:4px;">Caisse</h1>
  <p style="font-size:13px;color:var(--ink-soft);margin-bottom:14px;">Suivi des encaissements de ${escapeHtml(RESTO_NAME)}.</p>
  <div style="margin-bottom:18px;">${periodPickerHtml()}</div>
  <div class="grid" style="grid-template-columns:repeat(3,1fr);gap:14px;margin-bottom:20px;">
    <div class="stat-card">${icBadge('wallet',{size:36,bg:'var(--forest-soft)',color:'var(--forest)'})}<p class="font-tabular" style="font-size:22px;font-weight:700;margin-top:10px;">${fmt(total)}</p><p style="font-size:11.5px;color:var(--ink-soft);">Total encaissé · ${paid.length} commande${paid.length>1?'s':''}</p></div>
    <div class="stat-card">${icBadge('clock',{size:36,bg:'rgba(232,135,30,.12)',color:'var(--amber-deep)'})}<p class="font-tabular" style="font-size:22px;font-weight:700;margin-top:10px;">${pending}</p><p style="font-size:11.5px;color:var(--ink-soft);">Commandes en attente</p></div>
    <div class="stat-card">${icBadge('rotateCcw',{size:36,bg:'var(--terracotta-soft)',color:'var(--terracotta)'})}<p class="font-tabular" style="font-size:22px;font-weight:700;margin-top:10px;">${cancelled}</p><p style="font-size:11.5px;color:var(--ink-soft);">Annulations</p></div>
  </div>
  <div class="card" style="padding:18px;">
    <h2 class="font-display" style="font-size:16px;margin-bottom:14px;">Ventilation par moyen de paiement</h2>
    ${Object.keys(byMethod).length===0 ? `<p style="font-size:13px;color:var(--ink-faint);text-align:center;padding:16px 0;">Aucun encaissement sur cette période.</p>` : Object.entries(byMethod).map(([m,amt])=>`
      <div class="flex items-center gap-3" style="margin-bottom:14px;">
        ${paymentMark(m,28)}
        <div style="flex:1;">
          <p style="font-size:13px;font-weight:500;">${PAYMENT_LABELS[m]}</p>
          <div style="height:6px;border-radius:999px;background:var(--cream-deep);margin-top:4px;overflow:hidden;"><div style="height:100%;background:var(--amber-deep);width:${total?Math.round(amt/total*100):0}%;"></div></div>
        </div>
        <span class="font-tabular" style="font-size:13px;">${fmt(amt)}</span>
      </div>`).join('')}
  </div>
  <div class="card" style="padding:18px;margin-top:16px;">
    <h2 class="font-display" style="font-size:16px;margin-bottom:4px;">Détail des commandes encaissées de la période</h2>
    <p style="font-size:11.5px;color:var(--ink-faint);margin-bottom:14px;">Ce sont exactement les ${paid.length} commande${paid.length>1?'s':''} additionnées ci-dessus — chaque montant vient directement de la commande enregistrée dans Supabase, jamais recalculé séparément.</p>
    ${paid.length===0 ? `<p style="font-size:13px;color:var(--ink-faint);text-align:center;padding:10px 0;">Aucune commande encaissée sur cette période.</p>` : `
    <table class="data-table">
      <thead><tr><th>Commande</th><th>Date</th><th>Paiement</th><th style="text-align:right;">Montant</th></tr></thead>
      <tbody>
        ${paid.map(o=>`<tr><td class="font-tabular">#${escapeHtml(o.num)}</td><td style="color:var(--ink-faint);font-size:12px;">${o.createdAt.toLocaleDateString('fr-FR')} ${o.createdAt.toLocaleTimeString('fr-FR',{hour:'2-digit',minute:'2-digit'})}</td><td>${orderDisplayPayment(o.pay)}</td><td class="font-tabular" style="text-align:right;">${fmt(o.total)}</td></tr>`).join('')}
      </tbody>
      <tfoot><tr style="font-weight:700;"><td colspan="3">Total</td><td class="font-tabular" style="text-align:right;">${fmt(total)}</td></tr></tfoot>
    </table>`}
  </div>`;
}

/* ---------------- ANALYTICS ---------------- */
function dashAnalytics(){
  const periodOrders = ordersForPeriod();
  const validOrders = periodOrders.filter(o=>o.status!=='cancelled');
  const revenue = validOrders.reduce((s,o)=>s+o.total,0);
  const cancelledCount = periodOrders.filter(o=>o.status==='cancelled').length;

  const tally = {};
  validOrders.forEach(o=>o.items.forEach(it=>{ const [name,qty]=orderItemNameQty(it); tally[name]=(tally[name]||0)+qty; }));
  const topProductEntry = Object.entries(tally).sort((a,b)=>b[1]-a[1])[0];

  /* Analyses avancées — uniquement pour Premium.
     Les deux listes utilisent exclusivement les commandes réelles de la période :
     - meilleures commandes : classement par montant total décroissant ;
     - meilleurs produits : classement par chiffre d'affaires généré, avec quantité vendue. */
  const topOrders = validOrders.slice().sort((a,b)=>Number(b.total||0)-Number(a.total||0)).slice(0,3);
  const advancedProducts = {};
  validOrders.forEach(o=>{
    (o.items||[]).forEach(it=>{
      const [name,qtyRaw] = orderItemNameQty(it);
      const qty = Math.max(1, Number(qtyRaw)||1);
      if(!name) return;
      const key = String(name).trim();
      if(!advancedProducts[key]) advancedProducts[key] = {name:key,qty:0,revenue:0};
      advancedProducts[key].qty += qty;
      const unit = orderItemPrice(it);
      if(unit!==null) advancedProducts[key].revenue += unit * qty;
    });
  });
  const topProducts = Object.values(advancedProducts).sort((a,b)=>{
    if(b.revenue!==a.revenue) return b.revenue-a.revenue;
    return b.qty-a.qty;
  }).slice(0,3);

  return `
  
  <h1 class="font-display" style="font-size:22px;margin-bottom:4px;">Analyses</h1>
  <p style="font-size:13px;color:var(--ink-soft);margin-bottom:14px;">La performance de ${escapeHtml(RESTO_NAME)}, calculée à partir des commandes réelles.</p>
  <div style="margin-bottom:18px;">${periodPickerHtml()}</div>
  <div class="grid" style="grid-template-columns:repeat(4,1fr);gap:14px;margin-bottom:20px;">
    <div class="stat-card"><p class="font-tabular" style="font-size:19px;font-weight:700;">${fmt(revenue)}</p><p style="font-size:11.5px;color:var(--ink-soft);">Chiffre d'affaires</p></div>
    <div class="stat-card"><p class="font-tabular" style="font-size:19px;font-weight:700;">${periodOrders.length}</p><p style="font-size:11.5px;color:var(--ink-soft);">Commandes</p></div>
    <div class="stat-card"><p style="font-size:15px;font-weight:700;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${topProductEntry?topProductEntry[0]:'—'}</p><p style="font-size:11.5px;color:var(--ink-soft);">Produit le plus vendu</p></div>
    <div class="stat-card"><p class="font-tabular" style="font-size:19px;font-weight:700;">${cancelledCount}</p><p style="font-size:11.5px;color:var(--ink-soft);">Commande${cancelledCount>1?'s':''} annulée${cancelledCount>1?'s':''}</p></div>
  </div>
  <div class="card" style="padding:18px;margin-bottom:16px;">
    <h2 class="font-display" style="font-size:16px;margin-bottom:14px;">Évolution du chiffre d'affaires (7 derniers jours)</h2>
    <div id="revenueChart"></div>
  </div>
  ${!isPremiumActive() ? lockedNotice('Analyses avancées (comparaison de périodes, cohortes clients)') : `
  <style>
    #advancedAnalyticsGrid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:14px;}
    #advancedAnalyticsGrid .aa-panel{min-width:0;border:1px solid var(--cream-line);border-radius:16px;padding:14px;background:rgba(255,255,255,.018);}
    #advancedAnalyticsGrid .aa-row{display:grid;grid-template-columns:auto minmax(0,1fr) auto;gap:10px;align-items:center;padding:11px 0;border-top:1px solid var(--cream-line);}
    #advancedAnalyticsGrid .aa-row:first-child{border-top:none;padding-top:2px;}
    #advancedAnalyticsGrid .aa-rank{width:28px;height:28px;border-radius:9px;background:rgba(232,135,30,.12);color:var(--amber-ink);display:flex;align-items:center;justify-content:center;font-size:11px;font-weight:800;flex:0 0 28px;}
    #advancedAnalyticsGrid .aa-title{font-size:12.5px;font-weight:700;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}
    #advancedAnalyticsGrid .aa-sub{font-size:10.5px;color:var(--ink-faint);margin-top:3px;}
    #advancedAnalyticsGrid .aa-value{font-size:12.5px;font-weight:700;text-align:right;white-space:nowrap;}
    @media(max-width:720px){#advancedAnalyticsGrid{grid-template-columns:1fr;gap:10px;}#advancedAnalyticsGrid .aa-panel{padding:13px;}#advancedAnalyticsGrid .aa-value{font-size:12px;}}
  </style>
  <div class="card" style="padding:18px;">
    <div style="margin-bottom:12px;">
      <h2 class="font-display" style="font-size:16px;margin-bottom:4px;">Analyses avancées</h2>
      <p style="font-size:11.5px;color:var(--ink-soft);">Les informations les plus utiles de la période sélectionnée.</p>
    </div>
    <div id="advancedAnalyticsGrid">
      <div class="aa-panel">
        <p style="font-size:12px;font-weight:800;margin-bottom:8px;">3 meilleures commandes</p>
        ${topOrders.length===0 ? `<p style="font-size:11.5px;color:var(--ink-faint);padding:8px 0;">Aucune commande sur cette période.</p>` : topOrders.map((o,i)=>`
          <div class="aa-row">
            <span class="aa-rank">${i+1}</span>
            <div style="min-width:0;">
              <p class="aa-title">#${escapeHtml(o.num)}</p>
              <p class="aa-sub">${escapeHtml(o.client||'Client')}</p>
            </div>
            <span class="aa-value font-tabular">${fmt(o.total)}</span>
          </div>`).join('')}
      </div>
      <div class="aa-panel">
        <p style="font-size:12px;font-weight:800;margin-bottom:8px;">3 meilleurs produits</p>
        ${topProducts.length===0 ? `<p style="font-size:11.5px;color:var(--ink-faint);padding:8px 0;">Aucune vente sur cette période.</p>` : topProducts.map((p,i)=>`
          <div class="aa-row">
            <span class="aa-rank">${i+1}</span>
            <div style="min-width:0;">
              <p class="aa-title">${escapeHtml(p.name)}</p>
              <p class="aa-sub">${p.qty} vendu${p.qty>1?'s':''}</p>
            </div>
            <span class="aa-value font-tabular">${fmt(p.revenue)}</span>
          </div>`).join('')}
      </div>
    </div>
  </div>`}`;
}
function drawRevenueChart(){
  const el = document.getElementById('revenueChart');
  if(!el) return;
  // Série réelle : somme du chiffre d'affaires (commandes non annulées)
  // par jour calendaire, sur les 7 derniers jours — calculée à partir
  // de DEMO_ORDERS, jamais une courbe inventée.
  const days = [];
  const labels = [];
  for(let i=6; i>=0; i--){
    const d = new Date(); d.setHours(0,0,0,0); d.setDate(d.getDate()-i);
    const next = new Date(d.getTime()+86400000);
    const total = DEMO_ORDERS.filter(o=>o.status!=='cancelled' && o.createdAt>=d && o.createdAt<next).reduce((s,o)=>s+o.total,0);
    days.push(total);
    labels.push(d.toLocaleDateString('fr-FR',{weekday:'short'}).replace('.','').slice(0,3));
  }
  const max = Math.max(...days, 1);
  const w=560,h=180,pad=28;
  const step = (w-pad*2)/(days.length-1);
  const pts = days.map((v,i)=>[pad+i*step, h-pad-((v/max)*(h-pad*2))]);
  const path = 'M'+pts.map(p=>p.join(',')).join(' L');
  const area = path + ` L${pts[pts.length-1][0]},${h-pad} L${pts[0][0]},${h-pad} Z`;
  if(days.every(v=>v===0)){
    el.innerHTML = `<div class="empty-state">${ic('chart',22,{stroke:'var(--ink-faint)'})}<p style="margin-top:8px;font-size:13px;color:var(--ink-soft);">Aucune vente sur les 7 derniers jours.</p></div>`;
    return;
  }
  el.innerHTML = `<svg viewBox="0 0 ${w} ${h}" style="width:100%;height:200px;">
    <defs><linearGradient id="rg" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#E8871E" stop-opacity="0.35"/><stop offset="100%" stop-color="#E8871E" stop-opacity="0"/></linearGradient></defs>
    <path d="${area}" fill="url(#rg)"/>
    <path d="${path}" fill="none" stroke="#F5B24E" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/>
    ${pts.map((p,i)=>`<circle cx="${p[0]}" cy="${p[1]}" r="3.5" fill="#F5B24E"><title>${fmt(days[i])}</title></circle>`).join('')}
    ${labels.map((d,i)=>`<text x="${pad+i*step}" y="${h-6}" font-size="10" fill="#CBD5E1" text-anchor="middle">${d}</text>`).join('')}
  </svg>`;
}
