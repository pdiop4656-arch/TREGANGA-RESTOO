/* TerangaResto — 02-session-donnees (niveau admin). Extrait de index.html (a816971), ordre d'origine conservé. */

let trAdminInitializing = null;
let trAdminLoadToken = 0;
function trAdminEnsureAdminPasswordEye(){
  if(!document.body.classList.contains('admin-auth-flow'))return;
  const input=document.getElementById('loginPassword');if(!input||input.dataset.trAdminEyeReady==='1')return;
  const host=input.parentElement;if(!host)return;
  if(host.querySelector('button[onclick*="togglePasswordVisibility"]')||host.querySelector('.tr-admin-auth-password-eye')){input.dataset.trAdminEyeReady='1';return;}
  if(getComputedStyle(host).position==='static')host.style.position='relative';
  input.style.paddingRight='46px';
  const button=document.createElement('button');button.type='button';button.className='tr-admin-auth-password-eye';button.setAttribute('aria-label','Afficher le mot de passe');button.setAttribute('aria-pressed','false');button.style.cssText='position:absolute;right:9px;top:50%;transform:translateY(-50%);width:32px;height:32px;border:0;border-radius:8px;background:transparent;color:#66748a;cursor:pointer;display:grid;place-items:center;';button.textContent='◉';
  button.addEventListener('click',()=>{const showing=input.type==='text';input.type=showing?'password':'text';button.setAttribute('aria-pressed',String(!showing));button.setAttribute('aria-label',showing?'Afficher le mot de passe':'Masquer le mot de passe');button.textContent=showing?'◉':'◎';input.focus({preventScroll:true});});
  host.appendChild(button);input.dataset.trAdminEyeReady='1';
}
function trAdminToggleMobileNav(){
  const root=document.getElementById('view-admin-console');if(!root)return;
  const open=!root.classList.contains('tr-admin-mobile-nav-open');root.classList.toggle('tr-admin-mobile-nav-open',open);
  const back=document.getElementById('trAdminMobileBackdrop');if(back)back.hidden=!open;
  const button=root.querySelector('.tr-admin-mobile-menu');if(button){button.setAttribute('aria-expanded',String(open));button.setAttribute('aria-label',open?'Fermer le menu administrateur':'Ouvrir le menu administrateur');}
  if(open){const active=root.querySelector('.tr-admin-nav button.active');if(active)active.focus({preventScroll:true});}
}
function trAdminCloseMobileNav(){
  const root=document.getElementById('view-admin-console');if(!root)return;
  root.classList.remove('tr-admin-mobile-nav-open');const back=document.getElementById('trAdminMobileBackdrop');if(back)back.hidden=true;
  const button=root.querySelector('.tr-admin-mobile-menu');if(button){button.setAttribute('aria-expanded','false');button.setAttribute('aria-label','Ouvrir le menu administrateur');}
}
function trAdminDate(value){
  if(!value)return '—';const d=new Date(value);if(Number.isNaN(d.getTime()))return '—';
  return new Intl.DateTimeFormat('fr-SN',{timeZone:'Africa/Dakar',dateStyle:'medium',timeStyle:'short'}).format(d);
}
function trAdminDay(value){
  if(!value)return '—';const d=new Date(value);if(Number.isNaN(d.getTime()))return '—';
  return new Intl.DateTimeFormat('fr-SN',{timeZone:'Africa/Dakar',dateStyle:'medium'}).format(d);
}
function trAdminMoney(value){
  if(value===null||value===undefined||value==='')return '—';const n=Number(value);if(!Number.isFinite(n))return '—';
  return new Intl.NumberFormat('fr-SN',{maximumFractionDigits:0}).format(n)+'\u00A0FCFA';
}
function trAdminPlanLabel(value){return ({free:'Gratuit',starter:'Starter',pro:'Premium',premium:'Premium'})[String(value||'').toLowerCase()]||'Inconnu';}
function trAdminStatus(value){
  const key=String(value??'').toLowerCase();
  const text=({active:'Actif',trialing:'Essai',expired:'Expiré',cancelled:'Annulé',pending_payment:'Paiement en attente',confirmed:'Confirmé',failed:'Échoué',pending:'En attente',unknown:'Inconnu'})[key]|| (key?String(value):'Inconnu');
  const tone=['active','confirmed'].includes(key)?'good':['expired','failed'].includes(key)?'bad':['trialing','pending','pending_payment'].includes(key)?'warn':['cancelled'].includes(key)?'blue':'';
  return `<span class="tr-admin-chip ${tone}">${trAdminEscape(text)}</span>`;
}
function trAdminSetNotice(message,show=true){
  const el=document.getElementById('trAdminNotice');if(!el)return;el.textContent=String(message||'');el.hidden=!show||!message;
}
function trAdminRenderLoading(){const el=document.getElementById('trAdminContent');if(el)el.innerHTML='<div class="tr-admin-loading"><span class="tr-admin-spinner"></span><p>Chargement des données autorisées…</p></div>';}
function trAdminSetHeader(section){
  const meta=TR_ADMIN_SECTIONS.find(x=>x.id===section)||TR_ADMIN_SECTIONS[0];
  const title=document.getElementById('trAdminTitle'),subtitle=document.getElementById('trAdminSubtitle');
  if(title)title.textContent=meta.title;
  if(subtitle)subtitle.textContent=meta.subtitle;
  const identity=document.getElementById('trAdminIdentity');
  if(identity)identity.textContent=trAdminSessionVerified?'Session administrateur vérifiée':'Session non vérifiée';
  trAdminRenderNav();
}
function trAdminLockConsole(message){
  trAdminStopUserCounterRefresh();
  trAdminSessionVerified=false;trAdminState.identity=null;trAdminState.overview=null;trAdminState.list=null;
  const content=document.getElementById('trAdminContent');if(content)content.innerHTML='';
  trAdminSetSystemHealthVisibility('');
  trAdminSetLoginMode(isAdminRouteRequested());
  setView('landing');
  if(isAdminRouteRequested()){trAdminSetLoginMode(true);openLogin('login');}
  toast(message||'Session administrative expirée.');
}
async function trAdminRequest(action,args={}){
  const {data:sessionData,error:sessionError}=await supabaseClient.auth.getSession();
  const token=sessionData?.session?.access_token;
  if(sessionError||!token){if(trAdminSessionVerified)trAdminLockConsole('Votre session a expiré. Reconnectez-vous.');throw new Error('Votre session a expiré. Reconnectez-vous pour continuer.');}
  const {data,error}=await supabaseClient.functions.invoke('admin-console-api',{body:{action,...args},headers:{Authorization:`Bearer ${token}`}});
  if(error){
    const status=Number(error?.context?.status||error?.status||0);
    if(trAdminSessionVerified&&(status===401||status===403))trAdminLockConsole('Session ou autorisation administrative refusée par le serveur.');
    throw new Error(error.message||'La fonction administrative est inaccessible.');
  }
  if(!data?.ok) {
    const code=data?.code||'ADMIN_REQUEST_FAILED';
    if(trAdminSessionVerified&&['AUTH_REQUIRED','INVALID_SESSION','ADMIN_FORBIDDEN','EMAIL_NOT_CONFIRMED'].includes(code))trAdminLockConsole(data?.message||'Accès administrateur refusé.');
    const e=new Error(data?.message||'La requête administrative a été refusée.');e.code=code;throw e;
  }
  return data.result;
}
async function initializeAdminConsole(){
  if(trAdminInitializing)return trAdminInitializing;
  trAdminInitializing=(async()=>{
    trAdminSessionVerified=false;trAdminSetLoginMode(true);hideAuthCheckSplash();
    try{
      const {data:{session},error}=await supabaseClient.auth.getSession();
      if(error||!session?.access_token){currentUser=null;setView('landing');trAdminSetLoginMode(true);hideRestoSplash();openLogin('login');toast('Connectez-vous avec un compte administrateur autorisé.');return false;}
      currentUser=session.user;
      const identity=await trAdminRequest('session');
      if(!identity?.administrator||!['pdiop4656@gmail.com','jawlinersenegal@gmail.com'].includes(String(identity.email||'').toLowerCase()))throw new Error('Cette session ne fait pas partie des deux comptes administrateurs autorisés.');
      trAdminState.identity=identity;trAdminSessionVerified=true;viewerIsStaff=false;
      closeLogin();setView('admin-console');hideRestoSplash();hideAuthCheckSplash();
      await trAdminLoadSection(trAdminState.section);
      return true;
    }catch(error){
      trAdminSessionVerified=false;viewerIsStaff=false;
      console.warn('TerangaResto admin guard:',error?.code||error?.message||'failed');
      setView('landing');trAdminSetLoginMode(isAdminRouteRequested());hideRestoSplash();hideAuthCheckSplash();
      toast(String(error?.message||'Accès administratif refusé. Vérifiez le déploiement sécurisé et la migration.'));
      return false;
    }finally{trAdminInitializing=null;}
  })();
  return trAdminInitializing;
}
function trAdminOpenSection(section){
  if(!trAdminSessionVerified)return;
  if(section!=='campaigns')trAdminCampaignStopProgressPolling();
  if(!TR_ADMIN_SECTIONS.some(x=>x.id===section))return;
  trAdminCloseMobileNav();
  trAdminSetSystemHealthVisibility(section);
  if(typeof trAdminCampaignState!=='undefined'&&trAdminCampaignState.historySelectedIds)trAdminCampaignState.historySelectedIds.clear();
  if(section==='campaigns'&&trAdminCampaignState.campaignId){trAdminCampaignState.campaignId='';trAdminCampaignState.detailPage=1;trAdminCampaignStopProgressPolling();}
  trAdminState.section=section;trAdminState.page=1;trAdminState.search='';trAdminState.plan='';trAdminState.status='';trAdminState.createdFrom='';trAdminState.createdTo='';trAdminState.presence='';trAdminState.restaurantId='';trAdminState.detailId='';
  trAdminSetHeader(section);trAdminSetNotice('',false);void trAdminLoadSection(section);
}
async function trAdminRefresh(){if(!trAdminSessionVerified)return;trAdminSetNotice('',false);await trAdminLoadSection(trAdminState.section);}
function trAdminLeave(){
  trAdminStopUserCounterRefresh();trAdminCampaignStopProgressPolling();
  trAdminSessionVerified=false;trAdminState.identity=null;trAdminState.overview=null;trAdminState.list=null;
  const content=document.getElementById('trAdminContent');if(content)content.innerHTML='';
  trAdminSetSystemHealthVisibility('');
  trAdminSetLoginMode(false);
  try{const u=new URL(location.href);u.searchParams.delete('admin');history.replaceState({},'',u.pathname+u.search+u.hash);}catch(_e){}
  setView('landing');hideRestoSplash();
}
async function trAdminLogout(){
  trAdminSessionVerified=false;trAdminState.identity=null;trAdminSetLoginMode(false);
  try{await supabaseClient.auth.signOut({scope:'local'});}catch(_e){}
  currentUser=null;trAdminLeave();toast('Session locale déconnectée.');
}
function trAdminDateKey(date){return `${date.getUTCFullYear()}-${String(date.getUTCMonth()+1).padStart(2,'0')}-${String(date.getUTCDate()).padStart(2,'0')}`;}
function trAdminSetQuickRange(period){
  const today=new Date();today.setUTCHours(0,0,0,0);
  let start=new Date(today),end=new Date(today);
  if(period==='yesterday'){start.setUTCDate(start.getUTCDate()-1);end=new Date(start);}
  else if(period==='30d'){start.setUTCDate(start.getUTCDate()-29);}
  else if(period==='previous_month'){
    start=new Date(Date.UTC(today.getUTCFullYear(),today.getUTCMonth()-1,1));
    end=new Date(Date.UTC(today.getUTCFullYear(),today.getUTCMonth(),0));
  }
  trAdminState.from=trAdminDateKey(start);trAdminState.to=trAdminDateKey(end);
}
function trAdminPeriodControls(){
  const selected=trAdminState.period;
  const quickRange=['yesterday','30d','previous_month'].includes(selected);
  return `<div class="tr-admin-filters tr-admin-period-toolbar"><label for="trAdminPeriod" class="tr-admin-muted" style="margin:0;font-weight:750">Période</label><select id="trAdminPeriod" class="tr-admin-select" onchange="trAdminChangePeriod(this.value)"><option value="today" ${selected==='today'?'selected':''}>Aujourd’hui</option><option value="yesterday" ${selected==='yesterday'?'selected':''}>Hier</option><option value="7d" ${selected==='7d'?'selected':''}>7 derniers jours</option><option value="30d" ${selected==='30d'?'selected':''}>30 derniers jours</option><option value="month" ${selected==='month'?'selected':''}>Ce mois-ci</option><option value="previous_month" ${selected==='previous_month'?'selected':''}>Mois précédent</option><option value="year" ${selected==='year'?'selected':''}>Cette année</option><option value="custom" ${selected==='custom'?'selected':''}>Période personnalisée</option></select>${selected==='custom'?`<input class="tr-admin-input" type="date" id="trAdminFrom" aria-label="Date de début" value="${trAdminEscape(trAdminState.from)}"><input class="tr-admin-input" type="date" id="trAdminTo" aria-label="Date de fin" value="${trAdminEscape(trAdminState.to)}">`:quickRange?`<span class="tr-admin-muted" style="margin:0">${trAdminEscape(trAdminState.from)} — ${trAdminEscape(trAdminState.to)}</span>`:''}<button type="button" class="tr-admin-btn tr-admin-btn-light" onclick="trAdminApplyPeriod()">Appliquer</button></div>`;
}
function trAdminChangePeriod(value){
  trAdminState.period=['today','yesterday','7d','30d','month','previous_month','year','custom'].includes(value)?value:'7d';
  if(typeof trAdminNotificationsState!=='undefined')trAdminNotificationsState.page=1;
  if(typeof trAdminOrdersTopExpanded!=='undefined')trAdminOrdersTopExpanded=false;
  if(['yesterday','30d','previous_month'].includes(trAdminState.period))trAdminSetQuickRange(trAdminState.period);
  else if(trAdminState.period==='custom'){
    const end=new Date();end.setUTCHours(0,0,0,0);const start=new Date(end);start.setUTCDate(start.getUTCDate()-6);
    trAdminState.to=trAdminDateKey(end);trAdminState.from=trAdminDateKey(start);
  }else{trAdminState.from='';trAdminState.to='';}
  trAdminSetHeader(trAdminState.section);void trAdminLoadSection(trAdminState.section);
}
function trAdminApplyPeriod(){
  if(trAdminState.period==='custom'){
    const from=String(document.getElementById('trAdminFrom')?.value||''),to=String(document.getElementById('trAdminTo')?.value||'');
    if(!from||!to||from>to){trAdminSetNotice('Choisissez une date de début et une date de fin valides.');return;}
    if((new Date(to+'T00:00:00Z')-new Date(from+'T00:00:00Z'))/86400000>365){trAdminSetNotice('La période personnalisée ne peut pas dépasser 366 jours.');return;}
    trAdminState.from=from;trAdminState.to=to;
  }
  if(typeof trAdminNotificationsState!=='undefined')trAdminNotificationsState.page=1;
  if(typeof trAdminOrdersTopExpanded!=='undefined')trAdminOrdersTopExpanded=false;
  void trAdminLoadSection(trAdminState.section);
}
function trAdminPeriodArgs(){
  if(['custom','yesterday','30d','previous_month'].includes(trAdminState.period))return {period:'custom',from:trAdminState.from,to:trAdminState.to};
  return {period:trAdminState.period};
}
function trAdminStat(label,value,hint=''){
  const text=String(label||'').toLowerCase();
  let tone='blue';
  if(/premium/.test(text))tone='premium';
  else if(/starter|standard/.test(text))tone='starter';
  else if(/gratuit|restaurants enregistrés|restaurants concernés|offre non classée/.test(text))tone='neutral';
  else if(/expir|échou|annul/.test(text))tone='danger';
  else if(/attente|essai|autres statut|inconnu|non actif/.test(text))tone='warning';
  else if(/confirm|actif|réussi|montant encaissé|revenu/.test(text))tone='success';
  else if(/inscription|commande|paiement|domaine/.test(text))tone='blue';
  else if(/whatsapp|canal e-mail|e-mail choisi/.test(text))tone='teal';
  return `<div class="tr-admin-stat" data-tone="${tone}"><div class="tr-admin-stat-label">${trAdminEscape(label)}</div><div class="tr-admin-stat-value">${trAdminEscape(value)}</div>${hint?`<div class="tr-admin-stat-hint">${trAdminEscape(hint)}</div>`:''}</div>`;
}
function trAdminPanel(title,body,description=''){return `<section class="tr-admin-panel"><div class="tr-admin-panel-head"><div><h2>${trAdminEscape(title)}</h2>${description?`<p class="tr-admin-muted">${trAdminEscape(description)}</p>`:''}</div></div>${body}</section>`;}
function trAdminRenderTrend(data){
  const rows=Array.isArray(data?.trend)?data.trend:[];
  if(!rows.length)return '<div class="tr-admin-empty">Aucun historique d’inscriptions disponible pour cette période.</div>';
  if(rows.some(r=>!r||!r.day||r.signups===null||r.signups===undefined||!Number.isFinite(Number(r.signups)))){
    return '<div class="tr-admin-empty">L’historique quotidien est incomplet ; la courbe n’est pas affichée afin de ne pas inventer de valeurs.</div>';
  }
  const values=rows.map(r=>Math.max(0,Number(r.signups)));
  const maxValue=Math.max(1,...values);
  const niceMax=maxValue<=4?maxValue:Math.ceil(maxValue/5)*5;
  const W=760,H=224,padL=44,padR=18,padT=18,padB=38;
  const plotW=W-padL-padR,plotH=H-padT-padB;
  const x=i=>rows.length===1?padL+plotW/2:padL+(i/(rows.length-1))*plotW;
  const y=v=>padT+plotH-(v/niceMax)*plotH;
  const points=values.map((v,i)=>`${x(i).toFixed(2)},${y(v).toFixed(2)}`).join(' ');
  const ticks=[0,Math.round(niceMax/2),niceMax].filter((v,i,a)=>a.indexOf(v)===i);
  const grid=ticks.map(v=>`<line x1="${padL}" y1="${y(v)}" x2="${W-padR}" y2="${y(v)}" stroke="#e8edf5" stroke-width="1"/><text x="${padL-10}" y="${y(v)+3.5}" fill="#7b8798" font-size="10" text-anchor="end">${v}</text>`).join('');
  const area=`${padL},${padT+plotH} ${points} ${W-padR},${padT+plotH}`;
  const markers=rows.length<=70?rows.map((r,i)=>`<circle cx="${x(i)}" cy="${y(values[i])}" r="3.5" fill="#356AE6" stroke="#fff" stroke-width="1.5"><title>${trAdminEscape(trAdminDay(r.day))} · ${values[i]} inscription(s)</title></circle>`).join(''):'';
  const labelIndexes=[0,Math.floor((rows.length-1)/2),rows.length-1].filter((v,i,a)=>a.indexOf(v)===i);
  const labels=labelIndexes.map(i=>`<text x="${x(i)}" y="${H-12}" fill="#7b8798" font-size="10" text-anchor="${i===0?'start':i===rows.length-1?'end':'middle'}">${trAdminEscape(trAdminDay(rows[i].day))}</text>`).join('');
  return `<div class="tr-admin-chart-wrap"><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Nombre réel d’inscriptions quotidiennes pendant la période sélectionnée" style="width:100%;height:auto;display:block"><title>Évolution quotidienne des inscriptions</title><desc>Une seule série est représentée : le nombre d’inscriptions enregistrées par jour.</desc>${grid}<polygon points="${area}" fill="rgba(53,106,230,.08)"/><polyline points="${points}" fill="none" stroke="#356AE6" stroke-width="2.8" stroke-linejoin="round" stroke-linecap="round"/>${markers}${labels}</svg><div class="tr-admin-chart-legend"><span class="tr-admin-chart-key"><i style="background:#356AE6"></i>Inscriptions quotidiennes</span></div><p class="tr-admin-muted tr-admin-chart-note">Les dates de renouvellement ne sont pas mélangées aux inscriptions : elles ne représentent pas une série quotidienne comparable.</p></div>`;
}
function trAdminRenderPlanDistribution(data){
  const totalValue=data?.restaurants?.total;
  if(totalValue===null||totalValue===undefined||!Number.isFinite(Number(totalValue))||Number(totalValue)<0){
    return '<div class="tr-admin-empty">La répartition des offres n’est pas disponible.</div>';
  }
  const total=Number(totalValue),plans=data?.plans||{};
  const planValues=[plans.free,plans.starter,plans.premium];
  if(planValues.some(value=>value===null||value===undefined||!Number.isFinite(Number(value))||Number(value)<0))return '<div class="tr-admin-empty">Les effectifs des offres sont incomplets ; la répartition n’est pas affichée.</div>';
  const items=[
    {key:'free',label:'Gratuit',value:Number(plans.free),color:'#7B8798'},
    {key:'starter',label:'Starter',value:Number(plans.starter),color:'#4778C7'},
    {key:'premium',label:'Premium',value:Number(plans.premium),color:'#8064D8'}
  ];
  const known=items.reduce((sum,item)=>sum+item.value,0);
  if(known>total){return `<div class="tr-admin-inline-note is-warning"><strong>Répartition indisponible.</strong> Les agrégats des offres dépassent le total enregistré ; les pourcentages ne sont pas calculés.</div>`;}
  const unknown=total-known;
  if(unknown>0)items.push({key:'unknown',label:'Offre non classée',value:unknown,color:'#c6cfdb'});
  let cursor=0;
  const stops=items.map(item=>{const begin=cursor;cursor+=total?item.value/total*100:0;return `${item.color} ${begin.toFixed(3)}% ${cursor.toFixed(3)}%`;});
  const background=total?`conic-gradient(${stops.join(',')})`:'conic-gradient(#e8edf4 0% 100%)';
  const fmtCount=v=>new Intl.NumberFormat('fr-SN',{maximumFractionDigits:0}).format(v);
  const legend=items.map(item=>{const pct=total?item.value/total*100:0;return `<div class="tr-admin-plan-row"><i class="tr-admin-plan-dot" style="background:${item.color}"></i><div class="tr-admin-plan-name">${trAdminEscape(item.label)}<small>${pct.toFixed(1).replace('.',',')} %</small></div><strong>${fmtCount(item.value)}</strong></div>`;}).join('');
  return `<div class="tr-admin-plan-layout"><div class="tr-admin-plan-donut" role="img" aria-label="Répartition des offres parmi ${total} restaurants enregistrés" style="background:${background}"><div class="tr-admin-plan-center"><strong>${fmtCount(total)}</strong><span>restaurants</span></div></div><div class="tr-admin-plan-legend">${legend}</div></div><p class="tr-admin-muted">Les catégories correspondent aux plans enregistrés. Les restaurants dont le plan ne correspond pas aux trois offres connues restent dans « Offre non classée ».</p>`;
}
let trAdminUserCounterTimer = null;
let trAdminUserCounterRequest = 0;
function trAdminStopUserCounterRefresh(){
  if(trAdminUserCounterTimer!==null){clearInterval(trAdminUserCounterTimer);trAdminUserCounterTimer=null;}
  trAdminUserCounterRequest++;
}
async function trAdminRefreshUserCounter(manual=false){
  if(!trAdminSessionVerified||trAdminState.section!=='overview'||document.hidden)return;
  const countEl=document.getElementById('trAdminAuthUserCount');
  const timeEl=document.getElementById('trAdminAuthUserCountUpdated');
  const statusEl=document.getElementById('trAdminAuthUserCountStatus');
  const button=document.getElementById('trAdminAuthUserCountRefresh');
  if(!countEl||!timeEl)return;
  const request=++trAdminUserCounterRequest;
  if(statusEl)statusEl.textContent='Actualisation en cours…';
  if(button)button.disabled=true;
  try{
    const result=await trAdminRequest('users_count');
    if(request!==trAdminUserCounterRequest||!trAdminSessionVerified||trAdminState.section!=='overview'||document.hidden)return;
    const count=Number(result?.count);
    if(!Number.isSafeInteger(count)||count<0)throw new Error('Le serveur a retourné un total de comptes invalide.');
    countEl.textContent=new Intl.NumberFormat('fr-SN').format(count);
    timeEl.textContent='Dernière lecture : '+trAdminDate(result.last_updated_at);
    if(statusEl)statusEl.textContent=manual?'Compteur actualisé.':'Source : Supabase Auth · actualisation périodique toutes les 60 secondes.';
  }catch(error){
    if(request!==trAdminUserCounterRequest)return;
    if(statusEl)statusEl.textContent='Compteur indisponible : '+String(error?.message||'lecture impossible');
    if(countEl.textContent==='—')timeEl.textContent='Aucune lecture réussie.';
  }finally{
    if(request===trAdminUserCounterRequest&&button)button.disabled=false;
  }
}
function trAdminStartUserCounterRefresh(){
  if(!trAdminSessionVerified||trAdminState.section!=='overview'||document.hidden)return;
  if(trAdminUserCounterTimer!==null)clearInterval(trAdminUserCounterTimer);
  void trAdminRefreshUserCounter(false);
  trAdminUserCounterTimer=setInterval(()=>{
    if(document.hidden||!trAdminSessionVerified||trAdminState.section!=='overview'){trAdminStopUserCounterRefresh();return;}
    void trAdminRefreshUserCounter(false);
  },60000);
}
if(!window.__trAdminUserCounterVisibilityBound){
  window.__trAdminUserCounterVisibilityBound=true;
  document.addEventListener('visibilitychange',()=>{
    if(document.hidden)trAdminStopUserCounterRefresh();
    else trAdminStopUserCounterRefresh();
  });
}

function trAdminRenderOverview(data, reports=false){
  const el=document.getElementById('trAdminContent');if(!el)return;
  const r=data?.restaurants||{},plans=data?.plans||{},subs=data?.subscriptions||{},reg=data?.registrations||{},renew=data?.renewals||{},pay=data?.payments||{},domains=data?.domains||{},channels=data?.channels||{};
  const period=trAdminPeriodControls();
  const fmtCount=value=>value===null||value===undefined||!Number.isFinite(Number(value))?'—':new Intl.NumberFormat('fr-SN',{maximumFractionDigits:0}).format(Number(value));
  const registrationValue=fmtCount(reg.period);
  const activeValue=fmtCount(subs.active);
  const amountValue=pay.confirmed_amount===null||pay.confirmed_amount===undefined?'—':trAdminMoney(pay.confirmed_amount);
  const summaryNote=`<p class="tr-admin-inline-note">Le total des restaurants et les abonnements actifs décrivent l’état actuellement enregistré. Les nouvelles inscriptions et les paiements confirmés suivent la période sélectionnée.</p>`;
  const metrics=`<div class="tr-admin-grid tr-admin-grid-4">${trAdminStat('Restaurants enregistrés',fmtCount(r.total),'Total actuel de la plateforme')}${trAdminStat('Nouvelles inscriptions',registrationValue,'Pendant la période sélectionnée')}${trAdminStat('Abonnements actifs',activeValue,'Statut enregistré actuellement')}${trAdminStat('Montant confirmé',amountValue,'Paiements confirmés de la période')}</div>`;
  const distribution=trAdminPanel('Répartition des offres',trAdminRenderPlanDistribution(data),'Effectifs et pourcentages parmi les restaurants enregistrés.');
  const trend=trAdminPanel('Inscriptions au fil du temps',trAdminRenderTrend(data),'Nombre d’inscriptions par jour, avec une échelle et une unité cohérentes.');
  if(!reports){
    el.innerHTML=period+metrics+summaryNote+`<div class="tr-admin-overview-grid">${distribution}${trend}</div><div id="trAdminFrequentation"></div>`;
    trAdminStopUserCounterRefresh();
    if(typeof trAdminChargerFrequentation==='function')void trAdminChargerFrequentation(false);
    return;
  }
  const subscriptionStats=`<div class="tr-admin-grid tr-admin-grid-3">${trAdminStat('Abonnements actifs',fmtCount(subs.active),'Statut active')}${trAdminStat('En période d’essai',fmtCount(subs.trialing),'Statut trialing')}${trAdminStat('Abonnements expirés',fmtCount(subs.expired),'Statut expired, distinct du plan')}${trAdminStat('Paiement en attente',fmtCount(subs.pending_payment),'Statut d’abonnement enregistré')}${trAdminStat('Annulés',fmtCount(subs.cancelled),'Statut cancelled')}</div>`;
  const paymentStats=`<div class="tr-admin-grid tr-admin-grid-4">${trAdminStat('Paiements confirmés',fmtCount(pay.confirmed),'payments.status = confirmed')}${trAdminStat('Montant confirmé',amountValue,'Somme des paiements confirmés')}${trAdminStat('Paiements échoués',fmtCount(pay.failed),'payments.status = failed')}${trAdminStat('En attente / autres états',fmtCount(pay.other_status),'Statuts différents de confirmed et failed')}</div><p class="tr-admin-muted">Les compteurs par offre pour les paiements ne sont pas fournis par l’agrégat administratif actuel ; ils ne sont pas estimés à partir d’une page de résultats.</p>`;
  const domainStats=`<div class="tr-admin-grid tr-admin-grid-3">${trAdminStat('Domaines personnalisés',fmtCount(domains.configured),'Domaine renseigné')}${trAdminStat('Domaines marqués actifs',fmtCount(domains.active),'Statut stocké « active », pas une nouvelle vérification DNS')}${trAdminStat('Autres états de domaine',fmtCount(domains.non_active_or_unknown),'Non actifs ou statut inconnu')}</div>`;
  const channelStats=`<div class="tr-admin-grid tr-admin-grid-3">${trAdminStat('Canal e-mail choisi',fmtCount(channels.email),'Préférence enregistrée')}${trAdminStat('Canal WhatsApp choisi',fmtCount(channels.whatsapp),'Préférence enregistrée')}${trAdminStat('Canal non reconnu',fmtCount(channels.unknown),'Aucun canal connu ou valeur autre')}</div><p class="tr-admin-muted">Ces chiffres reflètent les préférences stockées. Ils ne prouvent ni l’envoi, ni la livraison, ni la lecture d’un message.</p>`;
  const renewalStats=`<div class="tr-admin-stat" data-tone="neutral"><div class="tr-admin-stat-label">Restaurants avec une date de dernier renouvellement connue</div><div class="tr-admin-stat-value">${fmtCount(renew.restaurants_with_last_renewal_date_in_period)}</div><div class="tr-admin-stat-hint">Valeur de last_renewed_at dans la période ; pas un journal exhaustif des renouvellements.</div></div>`;
  const ordersNote=`<div class="tr-admin-report-empty"><span class="tr-admin-empty-icon">${trAdminIcon('receipt')}</span><div><strong>Indicateurs de commandes indisponibles</strong><p>Les résultats restent masqués tant que des données vérifiables ne sont pas disponibles.</p><button type="button" class="tr-admin-btn tr-admin-btn-light" onclick="trAdminOpenSection('orders')">Ouvrir Commandes</button></div></div>`;
  const notificationsNote=`<div class="tr-admin-report-links"><button type="button" class="tr-admin-btn tr-admin-btn-light" onclick="trAdminOpenSection('notifications')">Consulter les notifications</button><button type="button" class="tr-admin-btn tr-admin-btn-light" onclick="trAdminOpenSection('reminders')">Consulter les rappels</button><p class="tr-admin-muted">Les événements détaillés sont consultés dans leurs rubriques dédiées. Aucun total n’est ajouté ici sans agrégat vérifié.</p></div>`;
  el.innerHTML=period+`<div class="tr-admin-report-intro"><span class="tr-admin-report-kicker">RAPPORTS OPÉRATIONNELS</span><p>Les indicateurs ci-dessous réutilisent les mêmes définitions que les rubriques de supervision. Les absences d’historique sont signalées sans être converties en zéro.</p></div><div class="tr-admin-report-grid">${trAdminPanel('Restaurants et inscriptions',metrics+trend,'Total actuel et nouvelles inscriptions pendant la période choisie.')}${trAdminPanel('Offres et abonnements',distribution+subscriptionStats,'Les plans et les statuts représentent deux dimensions différentes.')}${trAdminPanel('Paiements',paymentStats,'Les montants affichés comprennent uniquement les transactions dont le statut est confirmé.')}${trAdminPanel('Domaines personnalisés',domainStats,'Un statut enregistré « active » n’est pas présenté comme une vérification DNS en direct.')}${trAdminPanel('Canaux de réception',channelStats,'Une préférence de canal ne prouve pas qu’un message a été livré.')}${trAdminPanel('Renouvellements connus',renewalStats,'Le champ de dernier renouvellement n’est pas un historique complet d’événements.')}${trAdminPanel('Commandes et revenus',ordersNote,'Aucun chiffre n’est simulé lorsque la source de commandes manque.')}${trAdminPanel('Notifications et rappels',notificationsNote,'Accéder aux journaux dédiés sans dupliquer des chiffres non vérifiés.')}</div>`;
  trAdminStopUserCounterRefresh();
}
function trAdminFilterBar(kind){
  const search=kind==='payments'?'':`<input id="trAdminSearch" class="tr-admin-input search" type="search" placeholder="Rechercher par nom, e-mail de réception, slug ou ID…" value="${trAdminEscape(trAdminState.search)}" onkeydown="if(event.key==='Enter')trAdminApplyFilters()">`;
  let filters='';
  if(['restaurants','subscriptions'].includes(kind))filters+=`<select id="trAdminPlanFilter" class="tr-admin-select" aria-label="Filtrer par offre"><option value="">Toutes les offres</option><option value="free" ${trAdminState.plan==='free'?'selected':''}>Gratuit</option><option value="starter" ${trAdminState.plan==='starter'?'selected':''}>Starter</option><option value="pro" ${trAdminState.plan==='pro'?'selected':''}>Premium</option></select><select id="trAdminStatusFilter" class="tr-admin-select" aria-label="Filtrer par statut"><option value="">Tous les statuts</option><option value="active" ${trAdminState.status==='active'?'selected':''}>Actif</option><option value="trialing" ${trAdminState.status==='trialing'?'selected':''}>Essai</option><option value="expired" ${trAdminState.status==='expired'?'selected':''}>Expiré</option><option value="cancelled" ${trAdminState.status==='cancelled'?'selected':''}>Annulé</option><option value="pending_payment" ${trAdminState.status==='pending_payment'?'selected':''}>Paiement en attente</option></select><input class="tr-admin-input" type="date" id="trAdminCreatedFrom" aria-label="Inscription depuis le" title="Inscription depuis le" value="${trAdminEscape(trAdminState.createdFrom)}"><input class="tr-admin-input" type="date" id="trAdminCreatedTo" aria-label="Inscription jusqu’au" title="Inscription jusqu’au" value="${trAdminEscape(trAdminState.createdTo)}">`;
  if(kind==='restaurants')filters+=`<select id="trAdminPresenceFilter" class="tr-admin-select" aria-label="Filtrer par présence"><option value="">Présence : tous</option><option value="en_ligne" ${trAdminState.presence==='en_ligne'?'selected':''}>En ligne</option><option value="hors_ligne" ${trAdminState.presence==='hors_ligne'?'selected':''}>Hors ligne</option><option value="recente" ${trAdminState.presence==='recente'?'selected':''}>Déconnexion récente</option></select>`;
  if(kind==='payments')filters+=`<input class="tr-admin-input search" id="trAdminRestaurantId" type="text" inputmode="text" aria-label="Identifiant restaurant" placeholder="ID du restaurant (facultatif)" value="${trAdminEscape(trAdminState.restaurantId)}"><select id="trAdminStatusFilter" class="tr-admin-select" aria-label="Filtrer par statut"><option value="">Tous les statuts</option><option value="confirmed" ${trAdminState.status==='confirmed'?'selected':''}>Confirmé</option><option value="failed" ${trAdminState.status==='failed'?'selected':''}>Échoué</option></select>`;
  return `<div class="tr-admin-filters">${search}${filters}<button type="button" class="tr-admin-btn tr-admin-btn-gold" onclick="trAdminApplyFilters()">Rechercher</button></div>`;
}
function trAdminApplyFilters(){
  if(trAdminState.section!=='payments')trAdminState.search=String(document.getElementById('trAdminSearch')?.value||'').trim().slice(0,100);
  trAdminState.plan=String(document.getElementById('trAdminPlanFilter')?.value||'');trAdminState.status=String(document.getElementById('trAdminStatusFilter')?.value||'');
  if(['restaurants','subscriptions'].includes(trAdminState.section)){
    const from=String(document.getElementById('trAdminCreatedFrom')?.value||''),to=String(document.getElementById('trAdminCreatedTo')?.value||'');
    if((from&&!to)||(!from&&to)){trAdminSetNotice('Pour filtrer par date d’inscription, choisissez les deux dates ou laissez les deux vides.');return;}
    if(from&&to){if(from>to){trAdminSetNotice('La date de début doit précéder la date de fin.');return;}if((new Date(to+'T00:00:00Z')-new Date(from+'T00:00:00Z'))/86400000>365){trAdminSetNotice('La période d’inscription ne peut pas dépasser 366 jours.');return;}}
    trAdminState.createdFrom=from;trAdminState.createdTo=to;
  }
  trAdminState.presence=trAdminState.section==='restaurants'?String(document.getElementById('trAdminPresenceFilter')?.value||''):'';
  if(trAdminState.section==='payments')trAdminState.restaurantId=String(document.getElementById('trAdminRestaurantId')?.value||'').trim();
  trAdminState.page=1;trAdminSetNotice('',false);void trAdminLoadSection(trAdminState.section);
}
function trAdminPagination(data){
  const page=Number(data.page||1),size=Number(data.page_size||20),total=Number(data.total||0),maxPage=Math.max(1,Math.ceil(total/size));
  return `<div class="tr-admin-pagination"><span>${total?`Affichage de ${Math.min((page-1)*size+1,total)} à ${Math.min(page*size,total)} sur ${total}`:'Aucun résultat'}</span><div class="tr-admin-page-buttons"><button class="tr-admin-btn tr-admin-btn-light" type="button" onclick="trAdminGoPage(-1)" ${page<=1?'disabled':''}>← Précédent</button><span style="align-self:center">Page ${page} / ${maxPage}</span><button class="tr-admin-btn tr-admin-btn-light" type="button" onclick="trAdminGoPage(1)" ${page>=maxPage?'disabled':''}>Suivant →</button></div></div>`;
}
function trAdminGoPage(delta){trAdminState.page=Math.max(1,trAdminState.page+delta);void trAdminLoadSection(trAdminState.section);}
function trAdminCell(primary,secondary=''){return `<span class="tr-admin-table-primary">${trAdminEscape(primary??'—')}</span>${secondary?`<span class="tr-admin-table-sub">${trAdminEscape(secondary)}</span>`:''}`;}
function trAdminRenderRestaurants(data,kind,overviewData=null){
  const el=document.getElementById('trAdminContent');if(!el)return;
  const rows=Array.isArray(data?.rows)?data.rows:[];
  const ov=overviewData||{};const p=ov.plans||{};const subs=ov.subscriptions||{};const rStats=ov.restaurants||{};const domainStats=ov.domains||{};const channelStats=ov.channels||{};
  const fmtCount=value=>value===null||value===undefined||!Number.isFinite(Number(value))?'—':new Intl.NumberFormat('fr-SN',{maximumFractionDigits:0}).format(Number(value));
  const minus=(a,b)=>a===null||a===undefined||b===null||b===undefined||!Number.isFinite(Number(a))||!Number.isFinite(Number(b))?'—':fmtCount(Math.max(0,Number(a)-Number(b)));
  const heading=kind==='subscriptions'?'Abonnements et échéances':kind==='domains'?'Domaines enregistrés':kind==='channels'?'Canaux et destinataires':'Tous les restaurants';
  let summary='';
  if(kind==='restaurants'){
    summary=`<div class="tr-admin-grid tr-admin-grid-4">${trAdminStat('Gratuit',fmtCount(p.free),'Plan enregistré : free')}${trAdminStat('Starter',fmtCount(p.starter),'Plan enregistré : starter')}${trAdminStat('Premium',fmtCount(p.premium),'Plans pro / premium')}${trAdminStat('Expirés',fmtCount(subs.expired),'Statut subscription_status = expired ; recoupe les plans')}</div>`;
  }else if(kind==='subscriptions'){
    summary=`<div class="tr-admin-grid tr-admin-grid-5">${trAdminStat('Restaurants enregistrés',fmtCount(rStats.total),'Total actuel, indépendamment du statut')}${trAdminStat('Gratuit',fmtCount(p.free),'Plan enregistré')}${trAdminStat('Starter',fmtCount(p.starter),'Plan enregistré')}${trAdminStat('Premium',fmtCount(p.premium),'Plans pro / premium')}${trAdminStat('Expirés',fmtCount(subs.expired),'Statut indépendant du plan')}</div><p class="tr-admin-inline-note">Les compteurs par offre et par statut peuvent se recouper : un abonnement expiré conserve son offre enregistrée.</p>`;
  }else if(kind==='domains'){
    summary=`<div class="tr-admin-grid tr-admin-grid-3">${trAdminStat('Domaines personnalisés',fmtCount(domainStats.configured),'Domaine personnalisé renseigné')}${trAdminStat('Domaines par défaut',minus(rStats.total,domainStats.configured),'Calculé à partir du total actuel et des domaines renseignés')}${trAdminStat('Autres états',fmtCount(domainStats.non_active_or_unknown),'Domaines personnalisés non actifs ou au statut inconnu')}</div>`;
  }else if(kind==='channels'){
    summary=`<div class="tr-admin-grid tr-admin-grid-3">${trAdminStat('WhatsApp choisi',fmtCount(channelStats.whatsapp),'Préférence actuellement enregistrée')}${trAdminStat('E-mail choisi',fmtCount(channelStats.email),'Préférence actuellement enregistrée')}${trAdminStat('Sans canal reconnu',fmtCount(channelStats.unknown),'Aucun canal connu ou valeur autre')}</div><p class="tr-admin-inline-note">Le modèle utilise un seul champ de canal par restaurant. Ces compteurs décrivent le choix enregistré, pas la livraison réelle des notifications.</p>`;
  }
  let headers='',body='';
  if(kind==='restaurants'){
    headers='<th>Restaurant</th><th>Propriétaire</th><th>Inscription</th><th>Offre</th><th>Statut enregistré</th><th>Canal</th><th></th>';
    body=rows.map(row=>{const restaurantName=String(row.name||'').trim()||'Restaurant sans nom';return `<tr><td>${trAdminCell(restaurantName,row.slug)}</td><td>${trAdminCell(row.owner_email||'E-mail indisponible',String(row.owner_id||''))}</td><td>${trAdminEscape(trAdminDay(row.created_at))}</td><td>${trAdminEscape(trAdminPlanLabel(row.plan))}</td><td>${trAdminStatus(row.subscription_status)}</td><td>${trAdminEscape(({email:'E-mail',whatsapp:'WhatsApp'})[String(row.order_notification_channel||'').toLowerCase()]||'Inconnu')}</td><td><button type="button" class="tr-admin-inline-link" onclick="trAdminOpenDetail('${trAdminEscape(String(row.id))}')">Fiche <span aria-hidden="true">→</span></button></td></tr>`;}).join('');
  }else if(kind==='subscriptions'){
    headers='<th>Restaurant</th><th>Offre enregistrée</th><th>Statut enregistré</th><th>Facturation</th><th>Fin d’essai</th><th>Échéance</th><th>Dernier renouvellement connu</th><th></th>';
    body=rows.map(row=>`<tr><td>${trAdminCell(String(row.name||'').trim()||'Restaurant sans nom',row.owner_email||row.slug)}</td><td>${trAdminEscape(trAdminPlanLabel(row.plan))}</td><td>${trAdminStatus(row.subscription_status)}</td><td>${trAdminEscape(({monthly:'Mensuelle',annual:'Annuelle'})[row.billing_cycle]||'—')}</td><td>${trAdminEscape(trAdminDate(row.trial_ends_at))}</td><td>${trAdminEscape(trAdminDate(row.current_period_end))}</td><td>${trAdminEscape(trAdminDate(row.last_renewed_at))}</td><td><button type="button" class="tr-admin-inline-link" onclick="trAdminOpenDetail('${trAdminEscape(String(row.id))}')">Fiche <span aria-hidden="true">→</span></button></td></tr>`).join('');
  }else if(kind==='domains'){
    headers='<th>Restaurant</th><th>Domaine</th><th>Statut enregistré</th><th>Dernière mise à jour connue</th><th></th>';
    body=rows.map(row=>`<tr><td>${trAdminCell(String(row.name||'').trim()||'Restaurant sans nom',row.slug)}</td><td>${row.custom_domain?`<span class="tr-admin-table-primary">${trAdminEscape(row.custom_domain)}</span>`:'Domaine par défaut'}</td><td>${trAdminStatus(row.domain_status||row.custom_domain_status||'unknown')}</td><td>${trAdminEscape(trAdminDate(row.custom_domain_updated_at))}</td><td><button type="button" class="tr-admin-inline-link" onclick="trAdminOpenDetail('${trAdminEscape(String(row.id))}')">Fiche <span aria-hidden="true">→</span></button></td></tr>`).join('');
  }else{
    headers='<th>Restaurant</th><th>Canal paramétré</th><th>Adresse e-mail</th><th>Destinataires WhatsApp actifs</th><th>Configuration</th><th></th>';
    body=rows.map(row=>{const ch=String(row.order_notification_channel||'').toLowerCase();const phones=Array.isArray(row.whatsapp_phones)?row.whatsapp_phones:[];const label=ch==='email'?'E-mail':ch==='whatsapp'?'WhatsApp':'Inconnu';const state=row.channel_status==='configured'?'Coordonnées disponibles':row.channel_status==='missing_recipient'?'Numéro manquant':row.channel_status==='missing_email'?'E-mail manquant':'Canal non reconnu';return `<tr><td>${trAdminCell(String(row.name||'').trim()||'Restaurant sans nom',row.slug)}</td><td>${trAdminEscape(label)}</td><td>${trAdminEscape(row.order_notification_email||'—')}${row.order_notification_email_verified===false?'<span class="tr-admin-table-sub">Adresse non vérifiée</span>':''}</td><td>${trAdminEscape(ch==='whatsapp'?(phones.length?phones.join(' · '):'—'):'Non sélectionné')}</td><td>${trAdminStatus(row.channel_status==='configured'?'active':row.channel_status==='unknown'?'unknown':'pending')}</td><td>${trAdminEscape(state)} <button type="button" class="tr-admin-inline-link" onclick="trAdminOpenDetail('${trAdminEscape(String(row.id))}')">Fiche <span aria-hidden="true">→</span></button></td></tr>`;}).join('');
  }
  const empty=`<div class="tr-admin-empty">${data.total?'Aucun résultat pour les filtres choisis.':'Aucune donnée correspondante n’est disponible.'}</div>`;
  const searchAndFilters=trAdminFilterBar(kind);
  const extraNote=kind==='subscriptions'?'Lecture seule : cette page ne déclenche ni résiliation, ni facturation, ni modification d’offre.':kind==='domains'?'Un domaine renseigné ne prouve pas qu’une vérification DNS récente a réussi.':kind==='restaurants'?'Les résultats sont paginés côté serveur ; un nom absent est signalé explicitement.':'';
  el.innerHTML=summary+trAdminPanel(heading,`${searchAndFilters}${rows.length?`<div class="tr-admin-table-wrap"><table><thead><tr>${headers}</tr></thead><tbody>${body}</tbody></table></div>`:empty}${trAdminPagination(data)}`,extraNote);
  if(kind==='restaurants'&&typeof trPresenceListe==='function')void trPresenceListe(rows);
}
function trAdminRenderPayments(data,overviewData=null){
  const el=document.getElementById('trAdminContent');if(!el)return;
  const rows=Array.isArray(data?.rows)?data.rows:[];const pay=overviewData?.payments||{};
  const fmtCount=value=>value===null||value===undefined||!Number.isFinite(Number(value))?'—':new Intl.NumberFormat('fr-SN',{maximumFractionDigits:0}).format(Number(value));
  const summary=`<div class="tr-admin-grid tr-admin-grid-4">${trAdminStat('Montant confirmé',pay.confirmed_amount===null||pay.confirmed_amount===undefined?'—':trAdminMoney(pay.confirmed_amount),'Somme des paiements confirmés de la période')}${trAdminStat('Paiements confirmés',fmtCount(pay.confirmed),'Statut confirmed')}${trAdminStat('Paiements échoués',fmtCount(pay.failed),'Statut failed')}${trAdminStat('En attente / autres états',fmtCount(pay.other_status),'Autres statuts, distincts des paiements confirmés')}</div>`;
  const body=rows.map(row=>`<tr><td>${trAdminEscape(trAdminDate(row.created_at))}</td><td>${trAdminCell(row.restaurant_name||'Restaurant sans nom',row.restaurant_id)}</td><td>${trAdminEscape(trAdminPlanLabel(row.plan))}<span class="tr-admin-table-sub">${trAdminEscape(({monthly:'Mensuel',annual:'Annuel'})[row.billing_cycle]||'Cycle inconnu')}</span></td><td>${trAdminEscape(trAdminMoney(row.amount))}</td><td>${trAdminStatus(row.status)}</td><td>${trAdminEscape(String(row.id||''))}</td></tr>`).join('');
  const heads='<th>Date</th><th>Restaurant</th><th>Offre/cycle enregistré</th><th>Montant</th><th>Statut</th><th>Identifiant</th>';
  const note=`<p class="tr-admin-inline-note">Seuls les paiements au statut « confirmé » sont inclus dans le montant confirmé. Le compteur « En attente / autres états » regroupe les statuts autres que confirmed et failed ; il ne prétend pas isoler un statut unique.</p>`;
  el.innerHTML=trAdminPeriodControls()+summary+note+trAdminPanel('Transactions d’abonnement',`${trAdminFilterBar('payments')}${rows.length?`<div class="tr-admin-table-wrap"><table><thead><tr>${heads}</tr></thead><tbody>${body}</tbody></table></div>`:'<div class="tr-admin-empty">Aucun paiement enregistré pour la période et les filtres sélectionnés.</div>'}${trAdminPagination(data)}`,`Période sélectionnée : ${trAdminEscape(trAdminDay(data?.period?.start))} — ${trAdminEscape(trAdminDay(data?.period?.end))}.`);
}
function trAdminOpenDetail(id){if(!trAdminSessionVerified||!id)return;trAdminState.detailId=String(id);trAdminState.section='detail';trAdminSetHeader('restaurants');const t=document.getElementById('trAdminTitle'),sub=document.getElementById('trAdminSubtitle');if(t)t.textContent='Fiche restaurant';if(sub)sub.textContent='Informations administratives utiles, sans consultation des commandes individuelles.';trAdminRenderNav();void trAdminLoadSection('detail');}
function trAdminRenderDetail(data){
  const el=document.getElementById('trAdminContent');if(!el)return;const r=data.restaurant||{};
  const items=[['Identifiant',r.id],['Propriétaire',r.owner_email||'E-mail indisponible'],['Inscription',trAdminDate(r.created_at)],['Offre',trAdminPlanLabel(r.plan)],['Statut abonnement enregistré',r.subscription_status||'Inconnu'],['Cycle de facturation',r.billing_cycle||'—'],['Fin d’essai',trAdminDate(r.trial_ends_at)],['Fin de période',trAdminDate(r.current_period_end)],['Dernier renouvellement connu',trAdminDate(r.last_renewed_at)],['Domaine personnalisé',r.custom_domain||'Domaine par défaut'],['État du domaine',r.custom_domain_status==='default'?'Domaine par défaut':(r.custom_domain_status||'Inconnu')],['Canal de réception',({email:'E-mail',whatsapp:'WhatsApp'})[String(r.order_notification_channel||'').toLowerCase()]||'Inconnu'],['E-mail de réception',r.order_notification_email||'—'],['E-mail vérifié',r.order_notification_email_verified===true?'Oui':r.order_notification_email_verified===false?'Non':'Inconnu'],['Produits enregistrés',data.product_count??'—'],['Employés enregistrés',data.staff_count??'—'],['Paiements enregistrés',data.payment_count??'—'],['Destinataires WhatsApp actifs',Array.isArray(data.whatsapp_phones)&&data.whatsapp_phones.length?data.whatsapp_phones.join(' · '):'Aucun numéro actif']];
  el.innerHTML=`<div style="margin-bottom:12px"><button class="tr-admin-btn tr-admin-btn-light" onclick="trAdminOpenSection('restaurants')">← Retour aux restaurants</button></div>${trAdminPanel(String(r.name||'').trim()||'Restaurant sans nom',`<div class="tr-admin-detail-grid">${items.map(([label,value])=>`<div class="tr-admin-detail-item"><span>${trAdminEscape(label)}</span><strong>${trAdminEscape(value??'—')}</strong></div>`).join('')}</div>`,'Données et nombres issus des tables actuellement vérifiées. Aucune opération de modification n’est proposée ici.')}`;
  if(typeof trFicheRaccourcis==='function')trFicheRaccourcis(r);
  if(typeof trPresenceFiche==='function')void trPresenceFiche(r);
}
const TR_ADMIN_CAMPAIGN_DEFAULT_BODY = `Bonjour,\n\nNous vous informons que les notifications WhatsApp peuvent actuellement rencontrer un problème technique.\n\nNous travaillons à résoudre le problème et nous vous informerons lorsque la situation sera rétablie.\n\nMerci pour votre compréhension et votre confiance.`;
const trAdminCampaignState = {
  page: 1, pageSize: 20, search: '', plan: '', status: '',
  selectionMode: 'manual', selectedEmails: new Set(), excludedEmails: new Set(),
  eligibleTotal: 0, eligibleSelectedCount: 0, recipientRows: [], campaignId: '', detailPage: 1, historyPage: 1,
  subject: 'Information importante concernant les notifications WhatsApp', bodyText: TR_ADMIN_CAMPAIGN_DEFAULT_BODY,
  attachments: [], busy: false, providerCounts: null, historyArchived:false, historySelectedIds:new Set(), historyBusy:false,
};
let trAdminCampaignProgressTimer = null;
function trAdminCampaignStopProgressPolling(){if(trAdminCampaignProgressTimer!==null){clearInterval(trAdminCampaignProgressTimer);trAdminCampaignProgressTimer=null;}}
function trAdminCampaignStartProgressPolling(){if(trAdminCampaignProgressTimer!==null||!trAdminSessionVerified)return;trAdminCampaignProgressTimer=setInterval(async()=>{if(!trAdminSessionVerified||trAdminState.section!=='campaigns'||!trAdminCampaignState.campaignId||document.hidden){if(!trAdminSessionVerified||trAdminState.section!=='campaigns'||document.hidden)trAdminCampaignStopProgressPolling();return;}try{const data=await trAdminRequest('campaign_detail',{campaign_id:trAdminCampaignState.campaignId,page:trAdminCampaignState.detailPage,page_size:20});if(trAdminSessionVerified&&trAdminState.section==='campaigns'&&trAdminCampaignState.campaignId===data.campaign?.id)trAdminCampaignRenderDetail(data);}catch(error){const note=document.getElementById('trAdminCampaignProgress');if(note)note.textContent='Suivi temporairement indisponible : '+String(error?.message||'erreur de lecture');}},5000);}
const trAdminReminderState = {
  month: (()=>{const p=new Intl.DateTimeFormat('en-CA',{timeZone:'Africa/Dakar',year:'numeric',month:'2-digit'}).formatToParts(new Date());return `${p.find(x=>x.type==='year')?.value||'2026'}-${p.find(x=>x.type==='month')?.value||'01'}`;})(),
  page:1,pageSize:20,status:'',search:'',detailId:'',summary:null,list:null,
};
function trAdminCampaignFilters(){return {search:trAdminCampaignState.search,plan:trAdminCampaignState.plan,status:trAdminCampaignState.status};}
function trAdminCampaignSelectedCount(){return trAdminCampaignState.selectionMode==='all'?Math.max(0,Number(trAdminCampaignState.eligibleSelectedCount)||0):trAdminCampaignState.selectedEmails.size;}
function trAdminCampaignChecked(email){return trAdminCampaignState.selectionMode==='all'?!trAdminCampaignState.excludedEmails.has(email):trAdminCampaignState.selectedEmails.has(email);}
function trAdminCampaignSelectionLabel(){return trAdminCampaignState.selectionMode==='all'?'Tous les destinataires éligibles des filtres actuels (avec exclusions)':'Sélection manuelle conservée entre les pages et les filtres';}
function trAdminCampaignRefreshSelectionUI(){
  const root=document.getElementById('trAdminContent');
  if(root)root.querySelectorAll('input[data-tr-admin-campaign-email]').forEach(input=>{input.checked=trAdminCampaignChecked(input.getAttribute('data-tr-admin-campaign-email')||'');});
  const count=document.getElementById('trAdminCampaignSelectedCount');if(count)count.textContent=String(trAdminCampaignSelectedCount());
  const mode=document.getElementById('trAdminCampaignSelectionMode');if(mode)mode.textContent=trAdminCampaignSelectionLabel();
}
function trAdminCampaignToggleRecipient(encodedEmail,checked){
  let email='';try{email=decodeURIComponent(String(encodedEmail||''));}catch{return;}
  email=email.trim().toLowerCase();
  if(!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email))return;
  if(trAdminCampaignState.selectionMode==='all'){
    const wasExcluded=trAdminCampaignState.excludedEmails.has(email);
    if(checked){if(wasExcluded)trAdminCampaignState.eligibleSelectedCount=Math.min(trAdminCampaignState.eligibleTotal,trAdminCampaignState.eligibleSelectedCount+1);trAdminCampaignState.excludedEmails.delete(email);}
    else{if(!wasExcluded)trAdminCampaignState.eligibleSelectedCount=Math.max(0,trAdminCampaignState.eligibleSelectedCount-1);trAdminCampaignState.excludedEmails.add(email);}
  }else{if(checked)trAdminCampaignState.selectedEmails.add(email);else trAdminCampaignState.selectedEmails.delete(email);}
  trAdminCampaignRefreshSelectionUI();
}
function trAdminCampaignSelectAll(){
  trAdminCampaignState.selectionMode='all';trAdminCampaignState.selectedEmails.clear();trAdminCampaignState.excludedEmails.clear();
  trAdminCampaignState.eligibleSelectedCount=trAdminCampaignState.eligibleTotal;
  trAdminCampaignRefreshSelectionUI();
}
function trAdminCampaignDeselectAll(){
  trAdminCampaignState.selectionMode='manual';trAdminCampaignState.selectedEmails.clear();trAdminCampaignState.excludedEmails.clear();
  trAdminCampaignState.eligibleSelectedCount=0;
  trAdminCampaignRefreshSelectionUI();
}
function trAdminCampaignApplyFilters(){
  trAdminCampaignState.search=String(document.getElementById('trAdminCampaignSearch')?.value||'').trim();
  trAdminCampaignState.plan=String(document.getElementById('trAdminCampaignPlan')?.value||'');
  trAdminCampaignState.status=String(document.getElementById('trAdminCampaignStatus')?.value||'');
  // Manual picks persist across filters. In 'all' mode, the active filters
  // define the population; server-side counts are recomputed for that scope.
  trAdminCampaignState.page=1;
  void trAdminLoadSection('campaigns');
}
function trAdminCampaignChangePage(page){trAdminCampaignState.page=Math.max(1,Number(page)||1);void trAdminLoadSection('campaigns');}
function trAdminCampaignChangeHistoryPage(page){trAdminCampaignState.historySelectedIds.clear();trAdminCampaignState.historyPage=Math.max(1,Number(page)||1);void trAdminLoadSection('campaigns');}
function trAdminCampaignSetHistoryArchive(archived){trAdminCampaignState.historyArchived=archived===true;trAdminCampaignState.historySelectedIds.clear();trAdminCampaignState.historyPage=1;void trAdminLoadSection('campaigns');}
function trAdminCampaignToggleHistoryRow(id,checked){const key=String(id||'');if(!key)return;if(checked)trAdminCampaignState.historySelectedIds.add(key);else trAdminCampaignState.historySelectedIds.delete(key);const root=document.getElementById('trAdminCampaignHistoryTable');if(root){const inputs=[...root.querySelectorAll('input[data-campaign-history-id]')];const master=root.querySelector('thead input[type=checkbox]');if(master){master.checked=inputs.length>0&&inputs.every(input=>trAdminCampaignState.historySelectedIds.has(input.getAttribute('data-campaign-history-id')));master.indeterminate=inputs.some(input=>trAdminCampaignState.historySelectedIds.has(input.getAttribute('data-campaign-history-id')))&&!master.checked;}}const count=document.getElementById('trAdminCampaignHistorySelected');if(count)count.textContent=String(trAdminCampaignState.historySelectedIds.size);}
function trAdminCampaignToggleHistorySelectPage(checked){const root=document.getElementById('trAdminCampaignHistoryTable');if(!root)return;const ids=[...root.querySelectorAll('input[data-campaign-history-id]')].map(input=>input.getAttribute('data-campaign-history-id')).filter(Boolean);ids.forEach(id=>{if(checked)trAdminCampaignState.historySelectedIds.add(id);else trAdminCampaignState.historySelectedIds.delete(id);});root.querySelectorAll('input[data-campaign-history-id]').forEach(input=>input.checked=checked);const count=document.getElementById('trAdminCampaignHistorySelected');if(count)count.textContent=String(trAdminCampaignState.historySelectedIds.size);}
async function trAdminCampaignArchiveSelected(archived){if(!trAdminSessionVerified||trAdminCampaignState.historyBusy)return;const ids=[...trAdminCampaignState.historySelectedIds];if(!ids.length){toast('Sélectionnez au moins une campagne de la liste actuelle.',false);return;}const verb=archived?'archiver':'désarchiver';if(!confirm(`Confirmer : ${verb} ${ids.length} campagne(s) ? Le statut et l’historique d’envoi resteront inchangés.`))return;trAdminCampaignState.historyBusy=true;try{const result=await trAdminRequest('campaign_archive',{campaign_ids:ids,archived});trAdminCampaignState.historySelectedIds.clear();trAdminCampaignState.historyBusy=false;toast(result?.message||`Campagnes ${archived?'archivées':'désarchivées'}.`);await trAdminLoadSection('campaigns');}catch(error){toast(String(error?.message||'Impossible de modifier l’archivage.'),false);}finally{trAdminCampaignState.historyBusy=false;}}
async function trAdminCampaignArchiveOne(id,archived){if(!trAdminSessionVerified||trAdminCampaignState.historyBusy||!id)return;const label=archived?'archiver':'désarchiver';if(archived&&!confirm(`Archiver cette campagne ? Le statut et l’historique d’envoi seront conservés.`))return;trAdminCampaignState.historyBusy=true;try{const result=await trAdminRequest('campaign_archive',{campaign_ids:[id],archived});trAdminCampaignState.historySelectedIds.delete(String(id));trAdminCampaignState.historyBusy=false;toast(result?.message||`Campagne ${archived?'archivée':'désarchivée'}.`);await trAdminLoadSection('campaigns');}catch(error){toast(String(error?.message||`Impossible de ${label} la campagne.`),false);}finally{trAdminCampaignState.historyBusy=false;}}
function trAdminCampaignPagination(result,callback){
  const page=Number(result?.page||1),pageSize=Number(result?.page_size||20),total=Number(result?.total||0),pages=Math.max(1,Math.ceil(total/pageSize));
  return `<div class="tr-admin-pagination"><span>${total.toLocaleString('fr-FR')} résultat(s) · page ${page} / ${pages}</span><div style="display:flex;gap:6px"><button type="button" class="tr-admin-btn tr-admin-btn-light" ${page<=1?'disabled':''} onclick="${callback}(${page-1})">Précédent</button><button type="button" class="tr-admin-btn tr-admin-btn-light" ${page>=pages?'disabled':''} onclick="${callback}(${page+1})">Suivant</button></div></div>`;
}
function trAdminCampaignAttachmentList(){
  if(!trAdminCampaignState.attachments.length)return '<p class="tr-admin-muted">Aucun PDF joint pour le moment.</p>';
  return `<div style="display:grid;gap:7px">${trAdminCampaignState.attachments.map((file,index)=>`<div style="display:flex;justify-content:space-between;align-items:center;gap:10px;border:1px solid #e7e9ef;padding:9px 11px;border-radius:8px"><span style="font-size:12px;overflow-wrap:anywhere">📎 ${trAdminEscape(file.name)} · ${(file.size/1024).toFixed(0)} Ko</span><button type="button" class="tr-admin-btn tr-admin-btn-light" onclick="trAdminCampaignRemoveAttachment(${index})">Retirer</button></div>`).join('')}</div>`;
}
function trAdminCampaignHandleFiles(fileList){
  const incoming=Array.from(fileList||[]);let total=trAdminCampaignState.attachments.reduce((s,f)=>s+f.size,0);let added=0;
  for(const file of incoming){
    if(!file.name.toLowerCase().endsWith('.pdf')||file.type!=='application/pdf'){toast(`« ${file.name} » refusé : choisissez un PDF valide.`);continue;}
    if(file.size<1||file.size>2*1024*1024){toast(`« ${file.name} » dépasse la limite de 2 Mio par PDF.`);continue;}
    if(trAdminCampaignState.attachments.length>=5||total+file.size>3*1024*1024){toast('Maximum : 5 PDF et 3 Mio au total.');break;}
    trAdminCampaignState.attachments.push(file);total+=file.size;added++;
  }
  const list=document.getElementById('trAdminCampaignAttachmentList');if(list)list.innerHTML=trAdminCampaignAttachmentList();
  const input=document.getElementById('trAdminCampaignFiles');if(input)input.value='';
  if(added)toast(`${added} pièce(s) jointe(s) ajoutée(s).`);
}
function trAdminCampaignRemoveAttachment(index){trAdminCampaignState.attachments.splice(Number(index),1);const list=document.getElementById('trAdminCampaignAttachmentList');if(list)list.innerHTML=trAdminCampaignAttachmentList();}
function trAdminCampaignBuildEmailHtml(body,templateInput=TR_ADMIN_EMAIL_TEMPLATE_ACTIVE){
  const d=trAdminEmailTemplateNormalize(templateInput);const escape=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const formatText=value=>escape(value).replace(/https:\/\/[^\s<]+/g,url=>`<a href="${url}" style="color:${d.primary_color};text-decoration:underline;word-break:break-word">${url}</a>`).replace(/\r?\n/g,'<br>');
  const intro=d.intro_text.trim()?`<p style="margin:0 0 16px;line-height:1.7">${formatText(d.intro_text)}</p>`:'';
  const message=String(body??'').trim().split(/\n{2,}/).filter(Boolean).map(part=>`<p style="margin:0 0 16px;line-height:1.75;color:#273444">${formatText(part)}</p>`).join('');
  return `<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"><title>TerangaResto</title></head><body style="margin:0;padding:0;background:${d.footer_color};font-family:Arial,Helvetica,sans-serif;color:#273444"><table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="border-collapse:collapse;background:${d.footer_color}"><tr><td align="center" style="padding:24px 10px"><table role="presentation" width="600" cellspacing="0" cellpadding="0" border="0" style="width:100%;max-width:600px;border-collapse:separate;background:#fff;border-radius:12px;overflow:hidden"><tr><td style="background:${d.header_color};padding:25px 28px;border-bottom:5px solid ${d.primary_color}"><div style="font-size:24px;font-weight:800;color:#fff">Teranga<span style="color:${d.primary_color}">Resto</span></div><div style="margin-top:7px;font-size:11px;color:${d.secondary_color}">${escape(d.tagline)}</div></td></tr><tr><td style="padding:28px">${intro}${message}<p style="margin:24px 0 0;font-weight:700;color:${d.header_color}">${escape(d.signature)}</p></td></tr><tr><td style="padding:18px 28px;background:${d.footer_color};border-top:1px solid ${d.secondary_color};font-size:12px"><a href="https://www.terangaresto.com" style="color:${d.header_color}">www.terangaresto.com</a> · <a href="mailto:terangaresto221@gmail.com" style="color:${d.header_color}">Contacter TerangaResto</a></td></tr></table></td></tr></table>
<style id="ta-dashboard-v3-polish">
#view-ambassadors .ta-dashboard-v2{max-width:1120px;margin:0 auto;padding:clamp(10px,2vw,24px)}
#view-ambassadors .ta-dash-top{display:flex;align-items:center;justify-content:space-between;gap:16px;margin-bottom:14px;flex-wrap:nowrap}
#view-ambassadors .ta-profile-intro{flex:1;min-width:0}
#view-ambassadors .ta-dash-actions{flex-shrink:0;display:flex;gap:9px;align-items:center}
#view-ambassadors .ta-icon-action.ta-icon-only{width:46px;height:46px;min-height:46px;padding:10px;display:inline-flex;align-items:center;justify-content:center;border-radius:14px;background:#fffaf1;color:#805315;border:1px solid #ecd8b7}
#view-ambassadors .ta-icon-action svg{width:24px;height:24px;fill:none;stroke:currentColor;stroke-width:1.9;stroke-linecap:round;stroke-linejoin:round}
#view-ambassadors .ta-notif-count{position:absolute;top:-6px;right:-6px;margin:0;width:21px;height:21px;padding:0;background:#b91c1c;border:2px solid #fff}
#view-ambassadors .ta-profile-strip{display:flex;align-items:center;gap:clamp(12px,2vw,28px);margin:16px 0 14px;padding:0 8px;background:transparent;border:0;border-radius:0;min-width:0}
#view-ambassadors .ta-profile-mini.ta-profile-plain{flex:1;min-width:0;display:flex;align-items:center;justify-content:flex-start;gap:12px;padding:8px 0;border:0;border-radius:0;background:transparent;box-shadow:none}
#view-ambassadors .ta-profile-mini.ta-profile-plain>div{min-width:0;display:flex;flex-direction:column;gap:2px}
#view-ambassadors .ta-profile-mini.ta-profile-plain strong{font-size:clamp(18px,2.4vw,28px);line-height:1.1;letter-spacing:-.035em;color:#211a14}
#view-ambassadors .ta-profile-mini.ta-profile-plain small{font-size:13px;color:#5d554a;margin:0;order:2}
#view-ambassadors .ta-profile-mini.ta-profile-plain .ta-inline-code{font-size:clamp(17px,2vw,24px);color:#805315;letter-spacing:.045em;overflow-wrap:anywhere}
#view-ambassadors .ta-metric-symbol{width:42px;height:42px;flex:0 0 42px;border-radius:12px;background:#fff3d8;display:flex;align-items:center;justify-content:center;color:#b77912}
#view-ambassadors .ta-metric-symbol svg{width:30px;height:30px;fill:currentColor;stroke:currentColor;stroke-width:1;stroke-linecap:round;stroke-linejoin:round}
#view-ambassadors .ta-profile-separator{width:1px;height:42px;background:#d8b06b;flex:0 0 1px}
#view-ambassadors .ta-copy-code-icon{width:40px;height:40px;flex:0 0 40px;border:1px solid #efdfc2;background:#fff5df;color:#805315;border-radius:50%;display:flex;align-items:center;justify-content:center;cursor:pointer}
#view-ambassadors .ta-copy-code-icon svg{width:22px;height:22px;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round}
#view-ambassadors .ta-balance-hero{min-height:118px;border-radius:18px;padding:18px clamp(16px,2.4vw,27px);background:linear-gradient(105deg,#c98b20,#f3bd43);color:#fff;display:flex;align-items:center;justify-content:space-between;gap:18px;margin:6px 0 14px;box-shadow:0 9px 24px #8b5e191c;flex-wrap:nowrap}
#view-ambassadors .ta-balance-left{display:flex;align-items:center;gap:14px;min-width:0}
#view-ambassadors .ta-balance-icon{width:58px;height:58px;border-radius:15px;background:#805008;color:#fff;display:flex;align-items:center;justify-content:center;flex:0 0 58px}
#view-ambassadors .ta-balance-icon svg{width:41px;height:41px;fill:none;stroke:currentColor;stroke-width:3.1;stroke-linecap:round;stroke-linejoin:round}
#view-ambassadors .ta-balance-copy{min-width:0}
#view-ambassadors .ta-balance-hero small{display:block;color:#fff8e8;font-weight:700;font-size:14px}
#view-ambassadors .ta-balance-hero strong{font-size:clamp(22px,3.8vw,42px);line-height:1.2;display:block;margin-top:4px;overflow-wrap:anywhere;white-space:nowrap}
#view-ambassadors .ta-withdraw-open{display:inline-flex;align-items:center;justify-content:center;gap:9px;background:#fff!important;color:#332719!important;border:0!important;border-radius:13px!important;padding:13px clamp(12px,2vw,23px)!important;min-height:48px;font-weight:900!important;white-space:nowrap;flex:0 0 auto}
#view-ambassadors .ta-primary-grid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:11px;margin:0 0 17px}
#view-ambassadors .ta-primary-card,#view-ambassadors .ta-primary-shortcut{min-width:0;min-height:112px;border-radius:17px;padding:14px;display:flex;align-items:center;gap:12px;overflow:hidden}
#view-ambassadors .ta-primary-card{border:1px solid transparent}
#view-ambassadors .ta-earned-card{background:#e7f7ed;border-color:#d3efde;color:#145c35}
#view-ambassadors .ta-pending-card{background:#fff0f0;border-color:#f9dddd;color:#bc2020}
#view-ambassadors .ta-primary-card>div{min-width:0}
#view-ambassadors .ta-primary-card small{display:block;font-size:13px;font-weight:750;line-height:1.3;margin-bottom:7px;color:inherit}
#view-ambassadors .ta-primary-card strong{display:block;font-size:clamp(16px,1.65vw,23px);font-weight:900;line-height:1.2;letter-spacing:-.035em;overflow-wrap:anywhere;color:inherit}
#view-ambassadors .ta-primary-icon{display:flex;align-items:center;justify-content:center;width:52px;height:52px;flex:0 0 52px;border-radius:14px;background:#fff9;}
#view-ambassadors .ta-primary-icon svg{width:35px;height:35px;fill:none;stroke:currentColor;stroke-width:2.8;stroke-linecap:round;stroke-linejoin:round}
#view-ambassadors .ta-earned-card .ta-primary-icon{background:#b9efd0;color:#087a40}
#view-ambassadors .ta-earned-card .ta-primary-icon svg rect{fill:currentColor;stroke:currentColor}
#view-ambassadors .ta-pending-card .ta-primary-icon{background:#ffdede;color:#d71920}
#view-ambassadors .ta-primary-shortcut{border:1px solid #e4e9f6;background:#edf3ff;color:#121d3a;text-align:left;font:inherit;font-weight:850;cursor:pointer;transition:transform .18s ease,box-shadow .18s ease}
#view-ambassadors .ta-primary-shortcut:hover{transform:translateY(-1px);box-shadow:0 8px 22px #17274712}
#view-ambassadors .ta-primary-shortcut .ta-primary-icon{background:#1760e9;color:#fff}
#view-ambassadors .ta-stat-shortcut .ta-primary-icon svg rect{fill:currentColor;stroke:currentColor}
#view-ambassadors .ta-primary-shortcut.ta-history-shortcut{background:#f5edff;border-color:#e9dcff}
#view-ambassadors .ta-history-shortcut .ta-primary-icon{background:#7938df;color:#fff}
#view-ambassadors .ta-primary-shortcut>span:last-child{font-size:15px;line-height:1.3}
#view-ambassadors .ta-notifications-card{margin-top:0;border:1px solid #eee6da;border-radius:18px;background:#fff;padding:17px}
#view-ambassadors .ta-notifications-card h2{display:flex;align-items:center;gap:10px;margin:0}
#view-ambassadors .ta-notification-heading-icon{width:35px;height:35px;display:inline-flex;align-items:center;justify-content:center;background:#fff2d7;border-radius:11px;color:#b77912}
#view-ambassadors .ta-notification-heading-icon svg{width:24px;height:24px;fill:none;stroke:currentColor;stroke-width:1.9;stroke-linecap:round;stroke-linejoin:round}
#view-ambassadors .ta-dash-notification{padding:14px 6px;border-top:1px solid #f1ece4}
#view-ambassadors .ta-notification-bullet{background:#fff2d7;color:#b77912}
#view-ambassadors .ta-forgot-password{margin:-4px 0 14px;text-align:right;font-size:13px}
#view-ambassadors .ta-forgot-password a{color:#956214;font-weight:800;text-decoration:underline;text-underline-offset:3px}
#view-ambassadors .ta-forgot-password a[aria-disabled=true]{pointer-events:none;opacity:.6}
#view-ambassadors .ta-recovery-card{max-width:530px;margin:24px auto}
#view-ambassadors .ta-recovery-card .ta-field{margin-bottom:13px}
@media(max-width:850px){#view-ambassadors .ta-primary-grid{grid-template-columns:repeat(2,minmax(0,1fr))}#view-ambassadors .ta-primary-card,#view-ambassadors .ta-primary-shortcut{min-height:104px}#view-ambassadors .ta-primary-card strong{font-size:clamp(17px,2.5vw,23px)}}
@media(max-width:620px){
 #view-ambassadors .ta-dashboard-v2{padding:8px}
 #view-ambassadors .ta-dash-top{align-items:center;gap:10px;flex-wrap:nowrap}
 #view-ambassadors .ta-avatar{width:60px;height:60px;flex-basis:60px}
 #view-ambassadors .ta-dash-actions{width:auto;justify-content:flex-end;gap:6px}
 #view-ambassadors .ta-icon-action.ta-icon-only{width:40px;height:40px;min-height:40px;padding:8px}
 #view-ambassadors .ta-icon-action svg{width:22px;height:22px}
 #view-ambassadors .ta-profile-strip{gap:10px;margin-top:12px;padding:0}
 #view-ambassadors .ta-profile-mini.ta-profile-plain{gap:7px}
 #view-ambassadors .ta-metric-symbol{width:33px;height:33px;flex-basis:33px;border-radius:10px}
 #view-ambassadors .ta-metric-symbol svg{width:24px;height:24px}
 #view-ambassadors .ta-profile-mini.ta-profile-plain strong{font-size:18px}
 #view-ambassadors .ta-profile-mini.ta-profile-plain small{font-size:11px}
 #view-ambassadors .ta-profile-mini.ta-profile-plain .ta-inline-code{font-size:clamp(13px,3.8vw,18px);letter-spacing:.02em}
 #view-ambassadors .ta-copy-code-icon{width:32px;height:32px;flex-basis:32px}
 #view-ambassadors .ta-copy-code-icon svg{width:18px;height:18px}
 #view-ambassadors .ta-profile-separator{height:36px}
 #view-ambassadors .ta-balance-hero{flex-wrap:nowrap;align-items:center;gap:8px;padding:13px 11px;min-height:88px}
 #view-ambassadors .ta-balance-left{gap:8px;flex:1}
 #view-ambassadors .ta-balance-icon{width:40px;height:40px;flex-basis:40px;border-radius:11px}
 #view-ambassadors .ta-balance-icon svg{width:30px;height:30px;stroke-width:3}
 #view-ambassadors .ta-balance-hero small{font-size:11px}
 #view-ambassadors .ta-balance-hero strong{font-size:clamp(16px,4.2vw,22px);white-space:normal;letter-spacing:-.025em}
 #view-ambassadors .ta-withdraw-open{padding:9px 9px!important;min-height:42px;font-size:12px!important;gap:4px;max-width:43%;white-space:normal;text-align:center;line-height:1.2}
 #view-ambassadors .ta-primary-grid{grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;margin-bottom:13px}
 #view-ambassadors .ta-primary-card,#view-ambassadors .ta-primary-shortcut{min-height:93px;padding:10px;gap:9px;border-radius:14px}
 #view-ambassadors .ta-primary-icon{width:42px;height:42px;flex-basis:42px;border-radius:11px}
 #view-ambassadors .ta-primary-icon svg{width:29px;height:29px}
 #view-ambassadors .ta-primary-card small{font-size:11px;margin-bottom:6px}
 #view-ambassadors .ta-primary-card strong{font-size:clamp(14px,3.6vw,18px)}
 #view-ambassadors .ta-primary-shortcut>span:last-child{font-size:13px}
 #view-ambassadors .ta-notifications-card{padding:12px}
 #view-ambassadors .ta-notifications-card h2{font-size:18px!important}
 #view-ambassadors .ta-settings-grid{grid-template-columns:1fr}
}
@media(max-width:360px){
 #view-ambassadors .ta-dash-top{align-items:flex-start}
 #view-ambassadors .ta-avatar{width:50px;height:50px;flex-basis:50px}
 #view-ambassadors .ta-profile-intro{gap:8px}
 #view-ambassadors .ta-profile-intro h1{font-size:22px!important}
 #view-ambassadors .ta-profile-strip{gap:7px}
 #view-ambassadors .ta-copy-code-icon{display:none}
 #view-ambassadors .ta-balance-icon{display:none}
 #view-ambassadors .ta-withdraw-open{font-size:11px!important;max-width:45%}
 #view-ambassadors .ta-primary-card,#view-ambassadors .ta-primary-shortcut{gap:6px;padding:8px}
 #view-ambassadors .ta-primary-icon{width:34px;height:34px;flex-basis:34px}
 #view-ambassadors .ta-primary-card strong{font-size:13px}
}
</style>

</body></html>`;
}
function trAdminCampaignUpdatePreview(){
  const subject=document.getElementById('trAdminCampaignSubject');const body=document.getElementById('trAdminCampaignBody');
  if(subject)trAdminCampaignState.subject=subject.value;
  if(body)trAdminCampaignState.bodyText=body.value;
  const sub=document.getElementById('trAdminCampaignPreviewSubject');if(sub)sub.textContent=trAdminCampaignState.subject||'(Objet vide)';
  const frame=document.getElementById('trAdminCampaignPreviewFrame');if(frame)frame.srcdoc=trAdminCampaignBuildEmailHtml(trAdminCampaignState.bodyText,TR_ADMIN_EMAIL_TEMPLATE_ACTIVE);
}
function trAdminCampaignRowsHtml(result){
  const rows=result?.rows||[];
  if(!rows.length)return '<tr><td colspan="5" class="tr-admin-empty">Aucune adresse propriétaire confirmée et éligible dans ce filtre.</td></tr>';
  return rows.map(row=>`<tr><td><input type="checkbox" data-tr-admin-campaign-email="${trAdminEscape(row.email)}" aria-label="Sélectionner ${trAdminEscape(row.email)}" ${trAdminCampaignChecked(row.email)?'checked':''} onchange="trAdminCampaignToggleRecipient('${trAdminEscape(encodeURIComponent(row.email))}',this.checked)"></td><td><span class="tr-admin-table-primary">${trAdminEscape(row.restaurant_name||'Restaurant')}</span>${Number(row.restaurant_count)>1?`<span class="tr-admin-table-sub">Même adresse liée à ${row.restaurant_count} restaurants</span>`:''}</td><td>${trAdminEscape(row.email)}</td><td>${trAdminPlanLabel(row.plan)}</td><td>${trAdminEscape(({active:'Actif',trialing:'Essai',expired:'Expiré',cancelled:'Annulé',pending_payment:'Paiement en attente'})[row.status]||row.status||'Inconnu')}</td></tr>`).join('');
}
function trAdminCampaignHistoryHtml(result){
  const rows=result?.rows||[];const archived=trAdminCampaignState.historyArchived===true;const selected=trAdminCampaignState.historySelectedIds;
  const toolbar=`<div class="tr-admin-history-toolbar"><div class="tr-admin-history-tabs"><button type="button" class="tr-admin-history-tab" aria-pressed="${!archived}" onclick="trAdminCampaignSetHistoryArchive(false)">Campagnes normales (${Number(result?.normal_total??0).toLocaleString('fr-FR')})</button><button type="button" class="tr-admin-history-tab" aria-pressed="${archived}" onclick="trAdminCampaignSetHistoryArchive(true)">Archivé (${Number(result?.archived_total??0).toLocaleString('fr-FR')})</button></div><div class="tr-admin-history-bulk"><span class="tr-admin-muted"><span id="trAdminCampaignHistorySelected">${selected.size}</span> sélectionnée(s) sur cette page</span><button type="button" class="tr-admin-btn tr-admin-btn-light" onclick="trAdminCampaignArchiveSelected(${!archived})" ${!selected.size||trAdminCampaignState.historyBusy?'disabled':''}>${archived?'Désarchiver la sélection':'Archiver la sélection'}</button></div></div>`;
  const rowsHtml=rows.length?`<div class="tr-admin-table-wrap" id="trAdminCampaignHistoryTable"><table><thead><tr><th><input class="tr-admin-history-check" type="checkbox" aria-label="Sélectionner toutes les campagnes de cette page" onchange="trAdminCampaignToggleHistorySelectPage(this.checked)"></th><th>Créée</th><th>Objet</th><th>Statut d’envoi</th><th>Acceptés</th><th>Échecs</th><th>Indéterminés</th><th>Différés</th><th>Actions</th></tr></thead><tbody>${rows.map(row=>`<tr><td><input class="tr-admin-history-check" type="checkbox" data-campaign-history-id="${trAdminEscape(row.id)}" aria-label="Sélectionner la campagne ${trAdminEscape(row.subject||'sans objet')}" ${selected.has(String(row.id))?'checked':''} onchange="trAdminCampaignToggleHistoryRow('${trAdminEscape(row.id)}',this.checked)"></td><td>${trAdminEscape(trAdminDate(row.created_at))}</td><td><span class="tr-admin-table-primary">${trAdminEscape(row.subject)}</span><span class="tr-admin-table-sub">${Number(row.expected_count||0).toLocaleString('fr-FR')} destinataire(s) prévu(s)${row.started_at?` · début ${trAdminEscape(trAdminDate(row.started_at))}`:''}</span></td><td>${trAdminCampaignStatus(row.status)}</td><td>${Number(row.accepted_count||0).toLocaleString('fr-FR')}</td><td>${Number(row.failed_count||0).toLocaleString('fr-FR')}</td><td>${Number(row.indeterminate_count||0).toLocaleString('fr-FR')}</td><td>${Number(row.deferred_count||0).toLocaleString('fr-FR')}</td><td><div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap"><button type="button" class="tr-admin-btn tr-admin-btn-light" onclick="trAdminCampaignOpenDetail('${trAdminEscape(row.id)}')">Détails</button>${archived?`<button type="button" class="tr-admin-icon-action" aria-label="Désarchiver ${trAdminEscape(row.subject||'cette campagne')}" title="Désarchiver" onclick="trAdminCampaignArchiveOne('${trAdminEscape(row.id)}',false)">×</button>`:`<button type="button" class="tr-admin-icon-action" aria-label="Archiver ${trAdminEscape(row.subject||'cette campagne')}" title="Archiver" onclick="trAdminCampaignArchiveOne('${trAdminEscape(row.id)}',true)"><span aria-hidden="true">↧</span></button>`}</div></td></tr>`).join('')}</tbody></table></div>`:`<div class="tr-admin-empty">${archived?'Aucune campagne archivée. Les campagnes désarchivées réapparaissent dans la liste normale.':'Aucune campagne normale enregistrée. Les campagnes archivées restent consultables dans l’onglet « Archivé ». '}</div>`;
  return `${toolbar}${rowsHtml}${trAdminCampaignPagination(result,'trAdminCampaignChangeHistoryPage')}<p class="tr-admin-muted">L’archivage ne change jamais le statut de la campagne, son historique ni ses résultats d’envoi. « Accepté » ne signifie pas livré ni lu. « Tout sélectionner » ne sélectionne que les lignes de la liste et de la page affichées.</p>`;
}
function trAdminCampaignStatus(status){
  const labels={draft:'Brouillon',sending:'En cours (worker Gmail)',paused:'Suspendue',completed:'Terminé',completed_with_errors:'Terminé avec incidents',quota_deferred:'En attente de quota',deferred_quota:'Différé par le quota',pending:'En attente',processing:'En cours / état à vérifier',accepted:'Accepté par le fournisseur',failed:'Échec fournisseur',indeterminate:'Résultat indéterminé'};
  const classes={draft:'',sending:'warn',paused:'bad',completed:'good',completed_with_errors:'bad',quota_deferred:'warn',deferred_quota:'warn',pending:'warn',processing:'warn',accepted:'good',failed:'bad',indeterminate:'bad'};
  return `<span class="tr-admin-chip ${classes[status]||''}">${trAdminEscape(labels[status]||status||'Inconnu')}</span>`;
}
function trAdminCampaignRenderComposer(recipients,history){
  const el=document.getElementById('trAdminContent');if(!el)return;
  trAdminCampaignState.eligibleTotal=Number(recipients?.eligible_count??recipients?.total??0);
  trAdminCampaignState.recipientRows=recipients?.rows||[];
  trAdminCampaignState.eligibleSelectedCount=Number(recipients?.selected_count??Math.max(0,trAdminCampaignState.eligibleTotal-trAdminCampaignState.excludedEmails.size));
  const selected=trAdminCampaignSelectedCount();
  el.innerHTML=`
    ${trAdminPanel('Nouvelle campagne',`<div class="tr-admin-callout"><strong>Utilisation opérationnelle</strong>Les destinataires sont les e-mails de compte propriétaire confirmés dans Supabase Auth. Les adresses sont dédupliquées. Les messages collectifs doivent servir aux communications opérationnelles, pas à des campagnes promotionnelles sans consentement vérifié.</div>
    <div style="display:grid;grid-template-columns:minmax(0,1fr);gap:12px">
      <label style="display:grid;gap:6px;font-size:11.5px;font-weight:700;color:#475467">Objet de l’e-mail<input id="trAdminCampaignSubject" class="tr-admin-input" maxlength="180" style="width:100%;height:40px" value="${trAdminEscape(trAdminCampaignState.subject)}" oninput="trAdminCampaignUpdatePreview()"></label>
      <label style="display:grid;gap:6px;font-size:11.5px;font-weight:700;color:#475467">Message<textarea id="trAdminCampaignBody" class="tr-admin-input" maxlength="20000" rows="8" style="height:auto;min-height:180px;width:100%;resize:vertical;line-height:1.6" oninput="trAdminCampaignUpdatePreview()">${trAdminEscape(trAdminCampaignState.bodyText)}</textarea><span class="tr-admin-muted">Éditeur texte : le HTML saisi n’est jamais exécuté. La signature TerangaResto sera ajoutée au message.</span></label>
      <div class="tr-admin-panel" style="margin-bottom:0;background:#fafbfc"><div class="tr-admin-panel-head"><div><h2>Aperçu de l’e-mail</h2><p class="tr-admin-muted">Aucun message n’est envoyé pendant l’aperçu.</p></div></div><div style="border:1px solid #e4e7ec;background:#f5f7f4;border-radius:9px;padding:8px"><div style="padding:8px 8px 12px"><strong id="trAdminCampaignPreviewSubject">${trAdminEscape(trAdminCampaignState.subject||'(Objet vide)')}</strong><p class="tr-admin-muted" style="margin:5px 0 0">Rendu du modèle HTML réellement utilisé lors de l’envoi.</p></div><iframe id="trAdminCampaignPreviewFrame" title="Aperçu du modèle d’e-mail TerangaResto" sandbox="" referrerpolicy="no-referrer" style="display:block;width:100%;height:500px;border:0;background:#f5f7f4;border-radius:7px"></iframe></div></div>
      <div><h2 style="font-size:13px;margin:0 0 7px">Pièces jointes PDF</h2><input id="trAdminCampaignFiles" type="file" accept="application/pdf,.pdf" multiple onchange="trAdminCampaignHandleFiles(this.files)" style="font-size:12px;max-width:100%"><p class="tr-admin-muted">Maximum 5 fichiers · 2 Mio par fichier · 3 Mio au total. Les fichiers ne sont téléversés dans le stockage privé qu’à la préparation du brouillon.</p><div id="trAdminCampaignAttachmentList" style="margin-top:8px">${trAdminCampaignAttachmentList()}</div></div>
    </div>`,'Rédigez et prévisualisez le message, puis sélectionnez les destinataires. La préparation crée un brouillon et n’envoie aucun e-mail.')}
    ${trAdminPanel('Destinataires éligibles',`<div class="tr-admin-filters"><input id="trAdminCampaignSearch" class="tr-admin-input search" aria-label="Rechercher un restaurant" placeholder="Rechercher un restaurant" value="${trAdminEscape(trAdminCampaignState.search)}"><select id="trAdminCampaignPlan" class="tr-admin-select" aria-label="Filtrer par offre"><option value="">Toutes les offres</option><option value="free" ${trAdminCampaignState.plan==='free'?'selected':''}>Gratuit</option><option value="starter" ${trAdminCampaignState.plan==='starter'?'selected':''}>Starter</option><option value="pro" ${trAdminCampaignState.plan==='pro'?'selected':''}>Premium</option></select><select id="trAdminCampaignStatus" class="tr-admin-select" aria-label="Filtrer par abonnement"><option value="">Tous les statuts</option><option value="active" ${trAdminCampaignState.status==='active'?'selected':''}>Actif</option><option value="trialing" ${trAdminCampaignState.status==='trialing'?'selected':''}>Essai</option><option value="expired" ${trAdminCampaignState.status==='expired'?'selected':''}>Expiré</option><option value="cancelled" ${trAdminCampaignState.status==='cancelled'?'selected':''}>Annulé</option><option value="pending_payment" ${trAdminCampaignState.status==='pending_payment'?'selected':''}>Paiement en attente</option></select><button type="button" class="tr-admin-btn tr-admin-btn-light" onclick="trAdminCampaignApplyFilters()">Appliquer</button></div>
      <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:10px"><button type="button" class="tr-admin-btn tr-admin-btn-light" onclick="trAdminCampaignSelectAll()">Sélectionner tous les destinataires</button><button type="button" class="tr-admin-btn tr-admin-btn-light" onclick="trAdminCampaignDeselectAll()">Tout désélectionner</button><span class="tr-admin-chip good">Sélection : <strong id="trAdminCampaignSelectedCount">${selected}</strong></span></div><p id="trAdminCampaignSelectionMode" class="tr-admin-muted" style="margin:0 0 12px">${trAdminCampaignSelectionLabel()}</p>
      <div class="tr-admin-table-wrap"><table><thead><tr><th>Sélection</th><th>Restaurant(s)</th><th>E-mail vérifié du propriétaire</th><th>Offre</th><th>Statut</th></tr></thead><tbody>${trAdminCampaignRowsHtml(recipients)}</tbody></table></div>${trAdminCampaignPagination(recipients,'trAdminCampaignChangePage')}<p class="tr-admin-muted">Éligibilité : adresse propriétaire valide et confirmée par Supabase Auth. Les adresses sans e-mail confirmé ne seront pas comptées ni contactées. Le nombre affiché est dédupliqué par adresse e-mail.</p>
      <div style="display:flex;justify-content:flex-end;gap:8px;flex-wrap:wrap;margin-top:14px"><button type="button" class="tr-admin-btn tr-admin-btn-light" onclick="trAdminCampaignSendTest()">Envoyer un e-mail de test à mon adresse admin</button><button type="button" class="tr-admin-btn tr-admin-btn-gold" onclick="trAdminCampaignCreateDraft()" ${trAdminCampaignState.busy?'disabled':''}>Envoyer la campagne aux destinataires sélectionnés →</button></div>`,'Un clic lance une vérification serveur, affiche une confirmation récapitulative, puis crée et démarre la campagne en arrière-plan. Les PDF restent privés.')}
    ${trAdminPanel('Historique du Mail collectif',trAdminCampaignHistoryHtml(history),'Nombre d’e-mails acceptés par le fournisseur, échecs et résultats indéterminés. « Accepté » ne signifie pas livré ni lu.')}`;
}
async function trAdminLoadCampaignSection(token){
  if(trAdminCampaignState.campaignId){await trAdminCampaignLoadDetail(token);return;}
  try{
    const [recipients,history,templateResult]=await Promise.all([
      trAdminRequest('campaign_recipients',{page:trAdminCampaignState.page,page_size:trAdminCampaignState.pageSize,filters:trAdminCampaignFilters(),selection_mode:trAdminCampaignState.selectionMode,excluded_emails:Array.from(trAdminCampaignState.excludedEmails)}),
      trAdminRequest('campaigns_list',{page:trAdminCampaignState.historyPage,page_size:trAdminCampaignState.pageSize,archived:trAdminCampaignState.historyArchived}),
      trAdminRequest('email_template_get').catch(()=>null)
    ]);
    if(templateResult?.template)TR_ADMIN_EMAIL_TEMPLATE_ACTIVE=trAdminEmailTemplateNormalize(templateResult.template);
    if(token!==trAdminLoadToken)return;
    trAdminCampaignRenderComposer(recipients,history);
    trAdminCampaignUpdatePreview();
  }catch(error){if(token!==trAdminLoadToken)return;const el=document.getElementById('trAdminContent');if(el)el.innerHTML=`<div class="tr-admin-panel"><h2>Mail collectif indisponible</h2><p class="tr-admin-muted" style="margin-top:8px">${trAdminEscape(error?.message||'Le stockage du Mail collectif n’est pas prêt.')}</p><p class="tr-admin-muted">Vérifiez la migration complémentaire, le bucket privé et la configuration du fournisseur serveur. Aucune campagne n’a été envoyée par le chargement de cette page.</p><button type="button" class="tr-admin-btn tr-admin-btn-light" onclick="trAdminRefresh()" style="margin-top:12px">Réessayer</button></div>`;}
}
function trAdminFileToBase64(file){return file.arrayBuffer().then(buffer=>{const bytes=new Uint8Array(buffer);let binary='';for(let i=0;i<bytes.length;i+=0x8000)binary+=String.fromCharCode(...bytes.subarray(i,i+0x8000));return btoa(binary);});}
async function trAdminCampaignSendTest(){
  if(!trAdminSessionVerified||trAdminCampaignState.busy)return;
  trAdminCampaignUpdatePreview();
  const subject=trAdminCampaignState.subject.trim(),body=trAdminCampaignState.bodyText.trim();
  const adminEmail=String(trAdminState.identity?.email||'').trim().toLowerCase();
  if(!['pdiop4656@gmail.com','jawlinersenegal@gmail.com'].includes(adminEmail)){toast('Adresse administrateur non autorisée pour le test.',false);return;}
  if(!subject||!body){toast('Renseignez l’objet et le message avant le test.');return;}
  if(!confirm(`Un e-mail de test va être envoyé via Gmail à ${adminEmail}.

Objet : [TEST TerangaResto] ${subject}
Pièces jointes : ${trAdminCampaignState.attachments.length}

Le test consomme aussi le quota Gmail. Continuer ?`))return;
  trAdminCampaignState.busy=true;trAdminSetNotice('Préparation de la campagne de test…');
  try{
    const attachments=[];for(const file of trAdminCampaignState.attachments)attachments.push({name:file.name,content_base64:await trAdminFileToBase64(file)});
    const created=await trAdminRequest('campaign_create_test_draft',{subject,body_text:body,attachments});
    trAdminCampaignState.campaignId=created.campaign.id;trAdminCampaignState.detailPage=1;
    await trAdminRequest('campaign_begin',{campaign_id:created.campaign.id});
    trAdminSetNotice('',false);toast('Campagne de test mise en file pour Gmail. Le worker serveur la traitera au prochain passage planifié.');
    await trAdminCampaignLoadDetail(trAdminLoadToken);
  }catch(error){trAdminSetNotice(error?.message||'Impossible de créer la campagne de test. Aucun autre destinataire n’a été contacté.',true);}
  finally{trAdminCampaignState.busy=false;}
}
async function trAdminCampaignCreateDraft(){
  if(!trAdminSessionVerified||trAdminCampaignState.busy)return;
  trAdminCampaignUpdatePreview();
  const subject=trAdminCampaignState.subject.trim(),body=trAdminCampaignState.bodyText.trim();
  if(!subject||!body){toast('Renseignez l’objet et le message avant de continuer.');return;}
  const manualCount=trAdminCampaignSelectedCount();
  if(!manualCount){toast('Sélectionnez au moins un destinataire éligible.');return;}
  trAdminCampaignState.busy=true;trAdminSetNotice('Vérification de Gmail, des destinataires et du quota opérationnel…');
  try{
    const selection={
      filters:trAdminCampaignFilters(),selection_mode:trAdminCampaignState.selectionMode,
      selected_emails:Array.from(trAdminCampaignState.selectedEmails),excluded_emails:Array.from(trAdminCampaignState.excludedEmails)
    };
    const preflight=await trAdminRequest('campaign_preflight',selection);
    const n=v=>new Intl.NumberFormat('fr-FR').format(Math.max(0,Number(v)||0));
    const selected=Number(preflight.selected_count)||0;
    if(!selected)throw new Error('Le serveur ne trouve aucun destinataire éligible pour cette sélection. Aucun e-mail n’a été envoyé.');
    const plannedNow=Math.min(selected,Math.max(0,Number(preflight.effective_remaining)||0));
    const deferred=Math.max(0,selected-plannedNow);
    const fileList=trAdminCampaignState.attachments.length?trAdminCampaignState.attachments.map(f=>`• ${f.name} (${n(f.size/1024)} Ko)`).join('\n'):'Aucune pièce jointe';
    const message=`CONFIRMATION DE CAMPAGNE TERANGARESTO\n\nFournisseur réel : Gmail API\nCompte expéditeur : ${preflight.gmail_email} (nom affiché : TerangaResto)\nObjet : ${subject}\nDestinataires uniques vérifiés côté serveur : ${n(selected)}\nDéjà comptabilisés aujourd’hui par TerangaResto : ${n(preflight.already_counted_today)}\nPlafond opérationnel quotidien : ${n(preflight.app_daily_limit)}\nCapacité restante du plafond applicatif : ${n(preflight.effective_remaining)}\nÉligibles selon le plafond applicatif aujourd’hui : ${n(plannedNow)}\nDifférés si la campagne dépasse ce plafond : ${n(deferred)}\n\nPièces jointes :\n${fileList}\n\nGoogle applique aussi ses propres limites, qui ne sont pas exposées sous forme d’un compteur quotidien exact par Gmail API. Tout refus de quota suspendra le traitement. Les résultats indéterminés ne seront jamais renvoyés automatiquement.\n\nLe serveur va figer les destinataires, comparer leur empreinte à la prévalidation et démarrer le worker. Continuer ?`;
    if(!confirm(message)){trAdminSetNotice('',false);return;}
    const attachments=[];
    for(const file of trAdminCampaignState.attachments)attachments.push({name:file.name,content_base64:await trAdminFileToBase64(file)});
    trAdminSetNotice('Création de la campagne et enregistrement privé des pièces jointes…');
    const created=await trAdminRequest('campaign_create_draft',{subject,body_text:body,...selection,attachments});
    trAdminCampaignState.campaignId=created.campaign.id;trAdminCampaignState.detailPage=1;
    if(Number(created.recipient_count)!==selected||String(created.selection_hash||'')!==String(preflight.selection_hash||'')){
      trAdminSetNotice('La population éligible a changé pendant la préparation. Aucun e-mail n’a été envoyé. Vérifiez le brouillon et confirmez-le explicitement si la liste affichée est correcte.',true);
      trAdminCampaignState.busy=false;
      await trAdminCampaignLoadDetail(trAdminLoadToken);
      return;
    }
    trAdminSetNotice('Démarrage du worker Gmail en arrière-plan…');
    await trAdminRequest('campaign_begin',{campaign_id:created.campaign.id});
    trAdminCampaignState.attachments=[];trAdminSetNotice('',false);
    toast(`Campagne Gmail lancée pour ${n(selected)} destinataire(s). Le worker continuera même si vous quittez cette page.`);
    trAdminCampaignState.busy=false;
    await trAdminCampaignLoadDetail(trAdminLoadToken);
  }catch(error){
    const text=String(error?.message||'Impossible de lancer la campagne. Aucun e-mail supplémentaire n’a été demandé par le navigateur.');
    trAdminSetNotice(text,true);
    trAdminCampaignState.busy=false;
    if(trAdminCampaignState.campaignId)await trAdminCampaignLoadDetail(trAdminLoadToken);
  }finally{trAdminCampaignState.busy=false;}
}
function trAdminCampaignOpenDetail(id){trAdminCampaignState.historySelectedIds.clear();trAdminCampaignState.campaignId=String(id||'');trAdminCampaignState.detailPage=1;void trAdminCampaignLoadDetail(trAdminLoadToken);}
function trAdminCampaignBackToList(){trAdminCampaignState.historySelectedIds.clear();trAdminCampaignState.campaignId='';trAdminCampaignState.detailPage=1;void trAdminLoadSection('campaigns');}
function trAdminCampaignChangeDetailPage(page){trAdminCampaignState.detailPage=Math.max(1,Number(page)||1);void trAdminCampaignLoadDetail(trAdminLoadToken);}
function trAdminCampaignRenderDetail(data){
  const el=document.getElementById('trAdminContent');if(!el)return;const c=data.campaign||{},counts=data.counts||{},attach=data.attachments||[],rows=data.rows||[];
  const unresolved=Number(counts.pending||0)+Number(counts.processing||0);
  const deferredCount=Number(counts.deferred_quota||0);
  const summary=`<div class="tr-admin-grid tr-admin-grid-3">${trAdminStat('Destinataires uniques',c.expected_count??data.total??0,'Instantané du brouillon')}${trAdminStat('Acceptés par le fournisseur',counts.accepted??0,'Ne confirme ni livraison ni lecture')}${trAdminStat('Échecs',counts.failed??0,'Rejet explicite par le fournisseur')}${trAdminStat('Indéterminés',counts.indeterminate??0,'Aucun renvoi automatique')}${trAdminStat('En attente',counts.pending??0,'N’ont pas encore été traités')}${trAdminStat('En cours / résultat à vérifier',counts.processing??0,'Jamais renvoyés automatiquement')}${trAdminStat('Différés par le quota',deferredCount,'Non envoyés ; reprise explicite requise')}</div>`;
  const attachmentHtml=attach.length?attach.map(a=>`<div style="font-size:12px;margin:5px 0">📎 ${trAdminEscape(a.file_name)} · ${(Number(a.size_bytes)/1024).toFixed(0)} Ko</div>`).join(''):'<p class="tr-admin-muted">Aucune pièce jointe.</p>';
  const recipientRows=rows.length?rows.map(r=>`<tr><td>${trAdminEscape((r.restaurant_names||[]).join(', ')||'Restaurant')}</td><td>${trAdminEscape(r.recipient_email)}</td><td>${trAdminCampaignStatus(r.status)}</td><td>${trAdminEscape(trAdminDate(r.accepted_at||r.completed_at||r.created_at))}</td><td>${trAdminEscape(r.provider_message_id||r.error_code||'—')}</td></tr>`).join(''):'<tr><td colspan="5" class="tr-admin-empty">Aucun destinataire.</td></tr>';
  el.innerHTML=`<div style="display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap;margin-bottom:12px"><button type="button" class="tr-admin-btn tr-admin-btn-light" onclick="trAdminCampaignBackToList()">← Retour à la liste</button><button type="button" class="tr-admin-btn tr-admin-btn-light" onclick="trAdminCampaignLoadDetail(trAdminLoadToken)">Actualiser les résultats</button></div>
    ${trAdminPanel(`Campagne · ${c.subject||''}`,`<div class="tr-admin-detail-grid"><div class="tr-admin-detail-item"><span>Créée le</span><strong>${trAdminEscape(trAdminDate(c.created_at))}</strong></div><div class="tr-admin-detail-item"><span>Début de l’envoi</span><strong>${trAdminEscape(trAdminDate(c.started_at))}</strong></div><div class="tr-admin-detail-item"><span>Fin du traitement</span><strong>${trAdminEscape(trAdminDate(c.finished_at))}</strong></div><div class="tr-admin-detail-item"><span>Statut</span><strong>${trAdminCampaignStatus(c.status)}</strong></div><div class="tr-admin-detail-item"><span>Fournisseur</span><strong>${trAdminEscape(c.provider||'Gmail API')}</strong></div>${c.is_test?'<div class="tr-admin-detail-item"><span>Type</span><strong>Test administrateur</strong></div>':''}</div><h3 style="font-size:12px;margin:18px 0 8px">Objet</h3><p style="font-size:13px">${trAdminEscape(c.subject)}</p><h3 style="font-size:12px;margin:18px 0 8px">Contenu conservé</h3><div style="border:1px solid #e7e9ef;border-radius:9px;padding:14px;white-space:pre-wrap;font-size:12px;line-height:1.7">${trAdminEscape(c.body_text)}\n\nL’équipe TerangaResto</div><h3 style="font-size:12px;margin:18px 0 8px">Pièces jointes privées</h3>${attachmentHtml}`,'Le message et ses destinataires sont figés pour cette campagne. Les PDF restent privés.')}
    ${summary}
    ${trAdminPanel('Résultats par destinataire',`<div class="tr-admin-table-wrap"><table><thead><tr><th>Restaurant(s)</th><th>Adresse e-mail</th><th>Résultat</th><th>Date/heure</th><th>Référence fournisseur / code</th></tr></thead><tbody>${recipientRows}</tbody></table></div>${trAdminCampaignPagination(data,'trAdminCampaignChangeDetailPage')}<p class="tr-admin-muted">Les références fournisseur et les statuts sont les seules confirmations disponibles. Aucun statut de livraison ou de lecture n’est supposé.</p>`,'Liste figée et paginée ; les erreurs et états inconnus restent distincts.')}
    ${c.status==='draft'?`<div class="tr-admin-panel"><div class="tr-admin-callout"><strong>Confirmation obligatoire</strong>Vous allez lancer ${c.expected_count} e-mail(s) individuels. Un seul destinataire figure dans chaque message. Les erreurs et résultats indéterminés ne seront jamais renvoyés automatiquement.</div><button type="button" class="tr-admin-btn tr-admin-btn-gold" onclick="trAdminCampaignStartProcessing()" ${trAdminCampaignState.busy?'disabled':''}>Confirmer et envoyer la campagne</button></div>`:''}
    ${c.status==='sending'&&unresolved>0?`<div class="tr-admin-panel"><p class="tr-admin-muted" id="trAdminCampaignProgress">Traitement restant : ${unresolved} destinataire(s). Les résultats indéterminés ne seront jamais renvoyés automatiquement.</p><button type="button" class="tr-admin-btn tr-admin-btn-gold" onclick="trAdminCampaignStartProcessing()" ${trAdminCampaignState.busy?'disabled':''}>${trAdminCampaignState.busy?'Traitement…':'Continuer le traitement'}</button></div>`:''}
    ${c.status==='quota_deferred'&&deferredCount>0?`<div class="tr-admin-panel"><div class="tr-admin-callout"><strong>Quota Gmail ou plafond opérationnel atteint</strong>${deferredCount} destinataire(s) n’ont pas été envoyés et restent enregistrés comme différés. Aucun n’est compté comme envoyé. Une reprise explicite est nécessaire après vérification du quota Gmail.</div><button type="button" class="tr-admin-btn tr-admin-btn-gold" onclick="trAdminCampaignStartProcessing()" ${trAdminCampaignState.busy?'disabled':''}>Vérifier et reprendre les différés</button></div>`:''}
    ${c.status==='paused'?`<div class="tr-admin-panel"><div class="tr-admin-callout"><strong>Campagne suspendue</strong>Raison enregistrée : ${trAdminEscape(c.pause_reason||'incident technique')}. Les messages dont l’issue est indéterminée ne seront pas renvoyés. Vérifiez Gmail et la cause avant de reprendre.</div><button type="button" class="tr-admin-btn tr-admin-btn-gold" onclick="trAdminCampaignStartProcessing()" ${trAdminCampaignState.busy?'disabled':''}>Reprendre les destinataires encore en attente</button></div>`:''}`;
  if(c.status==='sending'&&unresolved>0)trAdminCampaignStartProgressPolling();else trAdminCampaignStopProgressPolling();
}
async function trAdminCampaignLoadDetail(token){
  if(!trAdminSessionVerified||!trAdminCampaignState.campaignId)return;
  const el=document.getElementById('trAdminContent');if(el)el.innerHTML='<div class="tr-admin-loading"><span class="tr-admin-spinner"></span><p>Chargement du détail de campagne…</p></div>';
  try{const data=await trAdminRequest('campaign_detail',{campaign_id:trAdminCampaignState.campaignId,page:trAdminCampaignState.detailPage,page_size:20});if(token!==trAdminLoadToken)return;trAdminCampaignRenderDetail(data);}
  catch(error){const host=document.getElementById('trAdminContent');if(host)host.innerHTML=`<div class="tr-admin-panel"><h2>Détail de campagne indisponible</h2><p class="tr-admin-muted">${trAdminEscape(error?.message||'Erreur de lecture.')}</p><button class="tr-admin-btn tr-admin-btn-light" onclick="trAdminCampaignBackToList()">Retour</button></div>`;}
}
async function trAdminCampaignStartProcessing(){
  if(!trAdminSessionVerified||trAdminCampaignState.busy||!trAdminCampaignState.campaignId)return;
  trAdminCampaignState.busy=true;
  try{
    const preflight=await trAdminRequest('campaign_quota_status',{campaign_id:trAdminCampaignState.campaignId});
    const f=n=>new Intl.NumberFormat('fr-SN').format(Math.max(0,Number(n)||0));
    const message=`Objet : ${preflight.subject||'—'}
Fournisseur : Gmail API (${preflight.gmail_email||'compte à vérifier'})

Destinataires uniques de la campagne : ${f(preflight.selected_total)}
À traiter dans cette reprise : ${f(preflight.pending_to_send)}
Déjà comptabilisés aujourd’hui par TerangaResto : ${f(preflight.already_counted_today)}
Plafond opérationnel configuré : ${f(preflight.app_daily_limit)} e-mails / jour (Africa/Dakar)
Capacité restante selon le compteur de l’application : ${f(preflight.effective_remaining)}
Destinataires que le plafond de l’application pourrait différer : ${f(preflight.deferred_if_started_today)}

Google peut appliquer des limites additionnelles qui ne disposent pas d’un compteur restant fiable via Gmail API. Un refus de quota suspendra proprement le traitement. Les résultats indéterminés ne seront jamais renvoyés automatiquement.

Confirmez-vous le lancement ou la reprise côté serveur ?`;
    if(!confirm(message))return;
    if(preflight.status==='quota_deferred')await trAdminRequest('campaign_resume_deferred',{campaign_id:trAdminCampaignState.campaignId});
    else await trAdminRequest('campaign_begin',{campaign_id:trAdminCampaignState.campaignId});
    toast('Campagne confiée au worker serveur Gmail. Le traitement continuera même si vous quittez cette page.');
  }catch(error){toast(String(error?.message||'Le lancement de la campagne a échoué.'),false);}
  finally{trAdminCampaignState.busy=false;await trAdminCampaignLoadDetail(trAdminLoadToken);}
}

function trAdminReminderApplyFilters(){
  trAdminReminderState.month=String(document.getElementById('trAdminReminderMonth')?.value||trAdminReminderState.month);
  trAdminReminderState.status=String(document.getElementById('trAdminReminderStatus')?.value||'');
  trAdminReminderState.search=String(document.getElementById('trAdminReminderSearch')?.value||'').trim();
  trAdminReminderState.page=1;trAdminReminderState.detailId='';void trAdminLoadSection('reminders');
}
function trAdminReminderChangePage(page){trAdminReminderState.page=Math.max(1,Number(page)||1);void trAdminLoadSection('reminders');}
function trAdminReminderOpenDetail(id){trAdminReminderState.detailId=String(id||'');void trAdminLoadSection('reminders');}
function trAdminReminderBack(){trAdminReminderState.detailId='';void trAdminLoadSection('reminders');}
function trAdminReminderStatus(status){return trAdminCampaignStatus(status);}
function trAdminReminderRender(data,list){
  const el=document.getElementById('trAdminContent');if(!el)return;const summary=data||{};const rows=list?.rows||[];
  const max=Math.max(1,...(summary.daily||[]).map(x=>Number(x.accepted)||0));
  const daily=Array.isArray(summary.daily)&&summary.daily.length?`<div class="tr-admin-table-wrap"><table><thead><tr><th>Jour (${trAdminEscape(summary.month||trAdminReminderState.month)})</th><th>Rappels acceptés par le fournisseur</th><th>Volume relatif</th></tr></thead><tbody>${summary.daily.map(day=>`<tr><td>${trAdminEscape(day.day)}</td><td>${Number(day.accepted||0)}</td><td><div style="background:#f0f2f6;height:9px;border-radius:6px;min-width:90px;overflow:hidden"><div style="height:9px;background:#13835b;width:${Math.max(0,Math.min(100,(Number(day.accepted||0)/max)*100))}%"></div></div></td></tr>`).join('')}</tbody></table></div>`:'<div class="tr-admin-empty">Aucun comptage journalier enregistré pour ce mois.</div>';
  const table=rows.length?`<div class="tr-admin-table-wrap"><table><thead><tr><th>Date réelle / journal</th><th>Restaurant</th><th>Destinataire</th><th>Type</th><th>Objet</th><th>Résultat</th><th></th></tr></thead><tbody>${rows.map(row=>`<tr><td>${trAdminEscape(trAdminDate(row.accepted_at||row.created_at))}</td><td>${trAdminEscape(row.restaurant_name||'Restaurant')}</td><td>${trAdminEscape(row.recipient_email)}</td><td>${trAdminEscape(row.reminder_type)}</td><td>${trAdminEscape(row.subject||'Non conservé')}</td><td>${trAdminReminderStatus(row.status)}</td><td><button type="button" class="tr-admin-btn tr-admin-btn-light" onclick="trAdminReminderOpenDetail('${trAdminEscape(row.id)}')">Détails</button></td></tr>`).join('')}</tbody></table></div>${trAdminCampaignPagination(list,'trAdminReminderChangePage')}`:'<div class="tr-admin-empty">Aucun événement n’est enregistré pour cette période dans l’historique disponible. L’absence d’une ligne ne garantit pas qu’aucun rappel n’a eu lieu.</div>';
  el.innerHTML=`<div class="tr-admin-filters"><label class="tr-admin-muted" for="trAdminReminderMonth" style="margin:0">Mois</label><input id="trAdminReminderMonth" class="tr-admin-input" type="month" value="${trAdminEscape(trAdminReminderState.month)}"><select id="trAdminReminderStatus" class="tr-admin-select" aria-label="Statut"><option value="">Tous les résultats</option><option value="accepted" ${trAdminReminderState.status==='accepted'?'selected':''}>Acceptés par le fournisseur</option><option value="failed" ${trAdminReminderState.status==='failed'?'selected':''}>Échecs</option><option value="indeterminate" ${trAdminReminderState.status==='indeterminate'?'selected':''}>Indéterminés</option></select><input id="trAdminReminderSearch" class="tr-admin-input search" placeholder="Rechercher restaurant, adresse, type…" value="${trAdminEscape(trAdminReminderState.search)}"><button type="button" class="tr-admin-btn tr-admin-btn-light" onclick="trAdminReminderApplyFilters()">Appliquer</button></div>
    <div class="tr-admin-callout"><strong>À propos des statuts</strong>Cette page est en consultation seule et ne déclenche aucun rappel ni renvoi. Un e-mail « accepté » par le fournisseur n’est pas une preuve de livraison ou de lecture.</div>
    <div class="tr-admin-grid tr-admin-grid-3">${trAdminStat('Acceptés aujourd’hui',summary.sent_today??'—','Fournisseur · Africa/Dakar · journal raccordé')}${trAdminStat('Acceptés ce mois-ci',summary.sent_this_month??'—','Fournisseur · journal raccordé')}${trAdminStat('Acceptés le mois sélectionné',summary.sent_selected_month??'—',summary.month||trAdminReminderState.month)}${trAdminStat('Échecs du mois',summary.failed_selected_month??'—','Résultat explicitement échoué')}${trAdminStat('Résultats indéterminés',summary.indeterminate_selected_month??'—','Pas de renvoi automatique')}${trAdminStat('En attente / planifiés','—','Aucune valeur vérifiée disponible')}</div>
    ${trAdminPanel('Comptage journalier',daily,'Nombre d’e-mails de rappel acceptés par le fournisseur, par date réelle d’acceptation dans le mois sélectionné.')}
    ${trAdminPanel('Historique des rappels',table,'Le détail donne le destinataire, le type, l’échéance d’abonnement et le contenu uniquement lorsqu’il a été conservé.')}`;
}
async function trAdminLoadReminderSection(token){
  if(trAdminReminderState.detailId){
    try{const row=await trAdminRequest('reminder_detail',{reminder_id:trAdminReminderState.detailId});if(token!==trAdminLoadToken)return;const el=document.getElementById('trAdminContent');if(!el)return;
      const details=[['Restaurant',row.restaurant_name],['Destinataire',row.recipient_email],['Type',row.reminder_type],['Résultat',trAdminReminderStatus(row.status)],['Heure d’acceptation',trAdminDate(row.accepted_at)],['Journal créé le',trAdminDate(row.created_at)],['Échéance concernée',trAdminDate(row.subscription_end)],['Fournisseur',row.provider_name],['Référence fournisseur',row.provider_message_id],['Code d’erreur',row.error_code]];
      const savedBody=row.body_text
        ? `<div style="white-space:pre-wrap;overflow-wrap:anywhere;border:1px solid #e7e9ef;padding:12px;border-radius:8px;font-size:12px;line-height:1.65">${trAdminEscape(row.body_text)}</div>`
        : row.body_html
          ? `<p class="tr-admin-muted">Seul le HTML était conservé. La source ci-dessous est échappée pour empêcher l’exécution de scripts ou de balises.</p><pre style="white-space:pre-wrap;overflow-wrap:anywhere;max-height:420px;overflow:auto;border:1px solid #e7e9ef;padding:12px;border-radius:8px;font-size:11px;line-height:1.55">${trAdminEscape(row.body_html)}</pre>`
          : `<div class="tr-admin-empty">Le corps du message n’a pas été conservé dans le journal disponible. Il n’est pas reconstitué.</div>`;
      const detailBody=`<div class="tr-admin-detail-grid">${details.map(([label,value])=>`<div class="tr-admin-detail-item"><span>${trAdminEscape(label)}</span><strong>${label==='Résultat'?value:trAdminEscape(value||'—')}</strong></div>`).join('')}</div><h3 style="font-size:12px;margin:18px 0 8px">Objet conservé</h3><p style="font-size:12px">${trAdminEscape(row.subject||'Objet non conservé dans le journal')}</p><h3 style="font-size:12px;margin:18px 0 8px">Corps du message conservé</h3>${savedBody}`;
      el.innerHTML=`<div style="margin-bottom:12px"><button type="button" class="tr-admin-btn tr-admin-btn-light" onclick="trAdminReminderBack()">← Retour aux rappels</button></div>`+trAdminPanel('Détail du rappel',detailBody,'Vue en lecture seule. Aucun envoi ni aucune modification ne sont déclenchés.');return;
    }catch(error){const el=document.getElementById('trAdminContent');if(el)el.innerHTML=`<div class="tr-admin-panel"><h2>Détail indisponible</h2><p class="tr-admin-muted">${trAdminEscape(error?.message||'Erreur de lecture.')}</p><button class="tr-admin-btn tr-admin-btn-light" onclick="trAdminReminderBack()">Retour</button></div>`;return;}
  }
  try{const [summary,list]=await Promise.all([
    trAdminRequest('reminder_summary',{month:trAdminReminderState.month}),
    trAdminRequest('reminders_list',{month:trAdminReminderState.month,page:trAdminReminderState.page,page_size:trAdminReminderState.pageSize,status:trAdminReminderState.status,search:trAdminReminderState.search})
  ]);if(token!==trAdminLoadToken)return;trAdminReminderState.summary=summary;trAdminReminderState.list=list;trAdminReminderRender(summary,list);}
  catch(error){if(token!==trAdminLoadToken)return;const el=document.getElementById('trAdminContent');if(el)el.innerHTML=`<div class="tr-admin-panel"><div class="tr-admin-empty-state tr-admin-empty-state-compact"><h2>Historique de rappels indisponible</h2><p>Impossible de consulter les événements pour le moment. Aucun rappel ne sera recréé ou renvoyé depuis cette page.</p><button type="button" class="tr-admin-btn tr-admin-btn-light" onclick="trAdminRefresh()">Réessayer</button></div></div>`;}
}

let trAdminOrdersTopExpanded=false;
let trAdminOrdersLastData=null;
function trAdminRenderOrders(data){
  const el=document.getElementById('trAdminContent');if(!el)return;
  trAdminOrdersLastData=data;
  const n=value=>Number.isFinite(Number(value))?Math.max(0,Number(value)):0;
  const total=n(data?.total_orders),eligible=n(data?.eligible_orders),revenue=data?.order_revenue===null||data?.order_revenue===undefined?null:data.order_revenue;
  const confirmed=data?.confirmed_amount===null||data?.confirmed_amount===undefined?null:data.confirmed_amount;
  const average=data?.average_basket===null||data?.average_basket===undefined?null:data.average_basket;
  const stats=`<div class="tr-admin-grid tr-admin-grid-4">${trAdminStat('Nombre total de commandes',total.toLocaleString('fr-SN'),'Commandes créées sur la période, y compris annulées')}${trAdminStat('Chiffre d’affaires des commandes',revenue===null?'—':trAdminMoney(revenue),`${eligible.toLocaleString('fr-SN')} commande(s) non annulée(s) incluses`)}${trAdminStat('Montant réellement confirmé',confirmed===null?'—':trAdminMoney(confirmed),confirmed===null?'Aucun statut de paiement confirmé reconnu sur cette période':'Selon les statuts de paiement confirmés enregistrés')}${trAdminStat('Panier moyen',average===null?'—':trAdminMoney(average),'Chiffre d’affaires éligible ÷ commandes non annulées')}</div>`;
  const daily=Array.isArray(data?.daily)?data.daily.filter(row=>row&&/^\d{4}-\d{2}-\d{2}$/.test(String(row.day||''))&&Number.isFinite(Number(row.orders))):[];
  let chart='<div class="tr-admin-empty">Aucun historique quotidien exploitable n’est disponible pour cette période.</div>';
  if(daily.length){
    const W=820,H=260,L=48,R=18,T=22,B=50,plotW=W-L-R,plotH=H-T-B,vals=daily.map(row=>Math.max(0,Number(row.orders))),max=Math.max(1,...vals),nice=max<=4?max:Math.ceil(max/5)*5;
    const x=i=>daily.length===1?L+plotW/2:L+i/(daily.length-1)*plotW;const y=v=>T+plotH-(v/nice)*plotH;
    const points=vals.map((v,i)=>`${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(' ');
    const tickLabels=[0,Math.round(nice/2),nice].filter((v,i,a)=>a.indexOf(v)===i);
    const grid=tickLabels.map(v=>`<line x1="${L}" y1="${y(v)}" x2="${W-R}" y2="${y(v)}" stroke="#e8edf5" stroke-width="1"/><text x="${L-10}" y="${y(v)+4}" text-anchor="end" font-size="11" fill="#7b8798">${v}</text>`).join('');
    const step=Math.max(1,Math.ceil(daily.length/7));const dates=daily.map((row,i)=>({row,i})).filter(({i})=>i%step===0||i===daily.length-1).map(({row,i})=>`<text x="${x(i)}" y="${H-18}" text-anchor="middle" font-size="10" fill="#68758b">${trAdminEscape(row.day.slice(8,10)+'/'+row.day.slice(5,7))}</text>`).join('');
    const circles=daily.map((row,i)=>`<circle cx="${x(i)}" cy="${y(vals[i])}" r="3.8" fill="#356AE6" stroke="#fff" stroke-width="1.5"><title>${trAdminEscape(row.day)} : ${vals[i]} commande(s)</title></circle>`).join('');
    chart=`<div class="tr-admin-orders-chart"><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Évolution quotidienne des commandes non annulées"><title>Commandes non annulées par jour, heure locale de Dakar</title>${grid}<polyline points="${points}" fill="none" stroke="#356AE6" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>${circles}${dates}</svg><p class="tr-admin-muted">Les dates suivent le fuseau Africa/Dakar. Les jours sans commandes enregistrées sont affichés à zéro à partir du registre réel.</p></div>`;
  }
  const rankHtml=`<div id="trAdminOrdersRankingHost">${trAdminOrdersRankingHtml(data)}</div>`;
  const active=n(data?.active_restaurants_30d);const definitions=data?.definitions||{};
  el.innerHTML=trAdminPeriodControls()+stats+`<div class="tr-admin-source-note"><span aria-hidden="true">ⓘ</span><div><strong>${active.toLocaleString('fr-SN')} restaurants actifs sur 30 jours glissants.</strong> Règle : plus de trois commandes non annulées par restaurant. Le chiffre d’affaires des commandes n’est pas équivalent à l’argent encaissé. ${trAdminEscape(String(definitions.confirmed_amount||''))}</div></div>`+trAdminPanel('Évolution quotidienne des commandes',chart,`Période affichée : ${trAdminEscape(trAdminDay(data?.requested_period?.start||data?.period?.start))} — ${trAdminEscape(trAdminDay(data?.requested_period?.end||data?.period?.end))}.`)+trAdminPanel('Top 10 des restaurants',rankHtml,'Classement par nombre de commandes non annulées enregistrées sur la période. Affichage initial des trois premiers, puis accès aux suivants.');
}
function trAdminOrdersRankingHtml(data){
  const n=value=>Number.isFinite(Number(value))?Math.max(0,Number(value)):0;
  const top=Array.isArray(data?.top_restaurants)?data.top_restaurants.slice(0,10):[];
  if(!top.length)return '<div class="tr-admin-empty">Aucun restaurant n’a de commande non annulée pendant la période sélectionnée.</div>';
  const shown=trAdminOrdersTopExpanded?top:top.slice(0,3);
  return `<div class="tr-admin-order-ranking">${shown.map((row,i)=>`<div class="tr-admin-order-rank-row"><span class="tr-admin-order-rank-number">${i+1}</span><span class="tr-admin-order-rank-name">${trAdminEscape(String(row.name||'Restaurant sans nom'))}</span><span class="tr-admin-order-rank-count">${n(row.orders).toLocaleString('fr-SN')} <small>commandes</small></span></div>`).join('')}</div>${top.length>3?`<div style="display:flex;justify-content:center;margin-top:12px"><button type="button" class="tr-admin-btn tr-admin-btn-light" onclick="trAdminOrdersToggleTop()" aria-expanded="${trAdminOrdersTopExpanded}">${trAdminOrdersTopExpanded?'Réduire à 3 restaurants':'Afficher les 7 suivants ('+(top.length-3)+')'} <span aria-hidden="true">${trAdminOrdersTopExpanded?'↑':'↓'}</span></button></div>`:''}`;
}
function trAdminOrdersToggleTop(){trAdminOrdersTopExpanded=!trAdminOrdersTopExpanded;const host=document.getElementById('trAdminOrdersRankingHost');if(host)host.innerHTML=trAdminOrdersRankingHtml(trAdminOrdersLastData);}

function trAdminRenderUnsupported(section){
  const el=document.getElementById('trAdminContent');if(!el)return;
  if(section==='notifications'){
    el.innerHTML=`<section class="tr-admin-panel"><div class="tr-admin-empty-state tr-admin-empty-state-compact"><span class="tr-admin-empty-icon">${trAdminIcon('bell')}</span><h2>Historique des notifications non chargé</h2><p>La page est raccordée aux journaux disponibles. Actualisez ou vérifiez la migration de la source de notifications.</p><button type="button" class="tr-admin-btn tr-admin-btn-light" onclick="trAdminRefresh()">Réessayer</button></div></section>`;
    return;
  }
  const title=section==='reminders'?'Historique des rappels non disponible':'Cette rubrique n’est pas disponible';
  el.innerHTML=`<section class="tr-admin-panel"><div class="tr-admin-empty-state tr-admin-empty-state-compact"><span class="tr-admin-empty-icon">${trAdminIcon(section==='reminders'?'calendar-clock':'inbox')}</span><h2>${trAdminEscape(title)}</h2><p>Les données nécessaires ne sont pas disponibles depuis les sources actuellement raccordées. Aucun résultat fictif n’est affiché.</p></div></section>`;
}
const TR_ADMIN_EMAIL_TEMPLATE_DEFAULTS={primary_color:'#356AE6',secondary_color:'#13A89E',header_color:'#111827',footer_color:'#F4F7FB',tagline:'Le partenaire digital de votre restaurant',intro_text:'',signature:'L’équipe TerangaResto'};
let TR_ADMIN_EMAIL_TEMPLATE_ACTIVE={...TR_ADMIN_EMAIL_TEMPLATE_DEFAULTS};
let trAdminEmailTemplatePersisted=false;
let trAdminEmailTemplateUpdatedAt=null;
let trAdminEmailTemplateDirty=false;
function trAdminEmailTemplateNormalize(value){const d={...TR_ADMIN_EMAIL_TEMPLATE_DEFAULTS,...(value||{})};for(const key of ['primary_color','secondary_color','header_color','footer_color'])if(!/^#[0-9a-f]{6}$/i.test(String(d[key]||'')))d[key]=TR_ADMIN_EMAIL_TEMPLATE_DEFAULTS[key];return {primary_color:d.primary_color,secondary_color:d.secondary_color,header_color:d.header_color,footer_color:d.footer_color,tagline:String(d.tagline??'').slice(0,180),intro_text:String(d.intro_text??'').slice(0,2000),signature:String(d.signature??'').slice(0,160)};}
function trAdminEmailTemplateDesignerHtml(templateResult={}){
  const d=trAdminEmailTemplateNormalize(templateResult.template||TR_ADMIN_EMAIL_TEMPLATE_ACTIVE);TR_ADMIN_EMAIL_TEMPLATE_ACTIVE=d;trAdminEmailTemplatePersisted=templateResult.persisted!==false;trAdminEmailTemplateUpdatedAt=templateResult.updated_at||null;trAdminEmailTemplateDirty=false;
  const colorField=(id,label,key)=>`<div class="tr-admin-template-field"><label for="${id}">${label}</label><div class="tr-admin-color-field"><input id="${id}" type="color" value="${d[key]}" oninput="trAdminEmailTemplatePreview()" aria-label="${label}"><code>${d[key]}</code></div></div>`;
  const stateLabel=templateResult.error?'Sauvegarde indisponible — migration à vérifier':(trAdminEmailTemplateUpdatedAt?'Modèle enregistré le '+trAdminEscape(trAdminDate(trAdminEmailTemplateUpdatedAt)):'Valeurs par défaut — aucun modèle personnalisé enregistré');
  const warning=templateResult.error?`<div class="tr-admin-inline-note is-warning"><strong>Enregistrement serveur indisponible.</strong> ${trAdminEscape(templateResult.error)} Les changements restent locaux à cette page tant que le backend n’est pas prêt.</div>`:`<div class="tr-admin-inline-note"><strong>Modèle persistant.</strong> Après enregistrement confirmé, les nouvelles campagnes utiliseront un instantané du modèle au moment de leur création. Les campagnes déjà préparées conservent leur rendu initial.</div>`;
  return trAdminPanel('Personnaliser les modèles e-mail',`${warning}<div class="tr-admin-template-layout"><div><div class="tr-admin-template-fields">${colorField('trAdminTplPrimary','Couleur principale','primary_color')}${colorField('trAdminTplSecondary','Couleur secondaire','secondary_color')}${colorField('trAdminTplHeader','Couleur de l’en-tête','header_color')}${colorField('trAdminTplFooter','Couleur du pied de page','footer_color')}<div class="tr-admin-template-field" style="grid-column:1/-1"><label for="trAdminTplTagline">Description sous le nom</label><input id="trAdminTplTagline" class="tr-admin-input" value="${trAdminEscape(d.tagline)}" oninput="trAdminEmailTemplatePreview()" maxlength="180"></div><div class="tr-admin-template-field" style="grid-column:1/-1"><label for="trAdminTplIntro">Texte d’introduction (facultatif)</label><textarea id="trAdminTplIntro" class="tr-admin-textarea" oninput="trAdminEmailTemplatePreview()" maxlength="2000" rows="4">${trAdminEscape(d.intro_text)}</textarea></div><div class="tr-admin-template-field" style="grid-column:1/-1"><label for="trAdminTplSignature">Signature autorisée</label><input id="trAdminTplSignature" class="tr-admin-input" value="${trAdminEscape(d.signature)}" oninput="trAdminEmailTemplatePreview()" maxlength="160"></div></div><div class="tr-admin-template-actions"><button type="button" class="tr-admin-btn tr-admin-btn-light" onclick="trAdminEmailTemplateReset()">Réinitialiser au modèle par défaut</button><button type="button" class="tr-admin-btn tr-admin-btn-gold" onclick="trAdminEmailTemplateSave()">Enregistrer le modèle</button><span id="trAdminEmailTemplateStatus" class="tr-admin-template-status" data-state="saved" aria-live="polite">${trAdminEscape(stateLabel)}</span></div></div><div class="tr-admin-template-preview-wrap"><p class="tr-admin-muted tr-admin-template-eyebrow">APERÇU DU MODÈLE — aucun e-mail n’est envoyé</p><div id="trAdminEmailTemplatePreviewHost" aria-live="polite"></div></div></div>`,'La sauvegarde utilise la table sécurisée côté serveur ; les secrets d’envoi restent hors du navigateur.');
}
function trAdminEmailTemplateRead(id,fallback,max=2000){const el=document.getElementById(id);return String(el?.value??fallback).slice(0,max);}
function trAdminEmailTemplateHex(id,fallback){const value=trAdminEmailTemplateRead(id,fallback,7);return /^#[0-9a-f]{6}$/i.test(value)?value:fallback;}
function trAdminEmailTemplateCurrent(){return trAdminEmailTemplateNormalize({primary_color:trAdminEmailTemplateHex('trAdminTplPrimary',TR_ADMIN_EMAIL_TEMPLATE_ACTIVE.primary_color),secondary_color:trAdminEmailTemplateHex('trAdminTplSecondary',TR_ADMIN_EMAIL_TEMPLATE_ACTIVE.secondary_color),header_color:trAdminEmailTemplateHex('trAdminTplHeader',TR_ADMIN_EMAIL_TEMPLATE_ACTIVE.header_color),footer_color:trAdminEmailTemplateHex('trAdminTplFooter',TR_ADMIN_EMAIL_TEMPLATE_ACTIVE.footer_color),tagline:trAdminEmailTemplateRead('trAdminTplTagline',TR_ADMIN_EMAIL_TEMPLATE_ACTIVE.tagline,180),intro_text:trAdminEmailTemplateRead('trAdminTplIntro',TR_ADMIN_EMAIL_TEMPLATE_ACTIVE.intro_text,2000),signature:trAdminEmailTemplateRead('trAdminTplSignature',TR_ADMIN_EMAIL_TEMPLATE_ACTIVE.signature,160)});}
function trAdminEmailTemplatePreview(markDirty=true){
  const host=document.getElementById('trAdminEmailTemplatePreviewHost');if(!host)return;if(markDirty)trAdminEmailTemplateDirty=true;
  const d=trAdminEmailTemplateCurrent();
  [['trAdminTplPrimary',d.primary_color],['trAdminTplSecondary',d.secondary_color],['trAdminTplHeader',d.header_color],['trAdminTplFooter',d.footer_color]].forEach(([id,value])=>{const code=document.querySelector(`#view-admin-console #${id}`)?.closest('.tr-admin-color-field')?.querySelector('code');if(code)code.textContent=value;});
  const tagline=trAdminEscape(d.tagline);const intro=trAdminEscape(d.intro_text).replace(/\r?\n/g,'<br>');const signature=trAdminEscape(d.signature);
  host.innerHTML=`<div class="tr-admin-template-preview"><div class="tr-admin-template-preview-head" style="background:${d.header_color};border-bottom:5px solid ${d.primary_color}"><strong>Teranga<span style="color:${d.primary_color}">Resto</span></strong><span style="color:${d.secondary_color}">${tagline||'TerangaResto'}</span></div><div class="tr-admin-template-preview-body" style="background:#fff">${intro?`<div>${intro}</div>`:'<span style="color:#8a95a6">Aucun texte d’introduction configuré.</span>'}<div class="tr-admin-template-preview-sign" style="color:${d.header_color}">${signature}</div></div><div class="tr-admin-template-preview-foot" style="background:${d.footer_color};border-top:1px solid ${d.secondary_color}"><a href="https://www.terangaresto.com" style="color:${d.header_color}">www.terangaresto.com</a> · <span style="color:${d.header_color}">Contacter TerangaResto</span></div></div>`;
  const status=document.getElementById('trAdminEmailTemplateStatus');if(status&&markDirty){status.dataset.state='dirty';status.textContent='Modifications non enregistrées';}
}
async function trAdminEmailTemplateSave(){
  if(!trAdminSessionVerified)return;const status=document.getElementById('trAdminEmailTemplateStatus');const template=trAdminEmailTemplateCurrent();
  const button=document.querySelector('#view-admin-console button[onclick="trAdminEmailTemplateSave()"]');if(button)button.disabled=true;
  if(status){status.dataset.state='dirty';status.textContent='Enregistrement en cours…';}
  try{const result=await trAdminRequest('email_template_save',template);TR_ADMIN_EMAIL_TEMPLATE_ACTIVE=trAdminEmailTemplateNormalize(result.template||template);trAdminEmailTemplatePersisted=true;trAdminEmailTemplateDirty=false;trAdminEmailTemplateUpdatedAt=result.updated_at||null;if(status){status.dataset.state='saved';status.textContent='Enregistrement confirmé'+(trAdminEmailTemplateUpdatedAt?' · '+trAdminDate(trAdminEmailTemplateUpdatedAt):'');}trAdminEmailTemplatePreview(false);toast(result.message||'Modèle enregistré côté serveur.');}
  catch(error){if(status){status.dataset.state='dirty';status.textContent='Échec de sauvegarde';}toast(String(error?.message||'Impossible d’enregistrer le modèle.'),false);}
  finally{if(button)button.disabled=false;}
}
async function trAdminEmailTemplateReset(){
  if(!trAdminSessionVerified||!confirm('Réinitialiser le modèle enregistré côté serveur aux valeurs par défaut ?'))return;
  try{const result=await trAdminRequest('email_template_reset');TR_ADMIN_EMAIL_TEMPLATE_ACTIVE=trAdminEmailTemplateNormalize(result.template||TR_ADMIN_EMAIL_TEMPLATE_DEFAULTS);trAdminEmailTemplatePersisted=true;trAdminEmailTemplateUpdatedAt=null;
    for(const [id,key] of [['trAdminTplPrimary','primary_color'],['trAdminTplSecondary','secondary_color'],['trAdminTplHeader','header_color'],['trAdminTplFooter','footer_color'],['trAdminTplTagline','tagline'],['trAdminTplIntro','intro_text'],['trAdminTplSignature','signature']]){const input=document.getElementById(id);if(input)input.value=TR_ADMIN_EMAIL_TEMPLATE_ACTIVE[key];}
    trAdminEmailTemplateDirty=false;trAdminEmailTemplatePreview(false);const status=document.getElementById('trAdminEmailTemplateStatus');if(status){status.dataset.state='saved';status.textContent='Modèle par défaut enregistré';}toast(result.message||'Modèle réinitialisé côté serveur.');
  }catch(error){toast(String(error?.message||'Impossible de réinitialiser le modèle enregistré.'),false);}
}

const trAdminNotificationsState={page:1,pageSize:20,type:'all',status:'',data:null};
function trAdminNotificationsSetFilter(key,value){if(!['type','status'].includes(key))return;trAdminNotificationsState[key]=String(value||'');trAdminNotificationsState.page=1;void trAdminLoadSection('notifications');}
function trAdminNotificationsChangePage(page){trAdminNotificationsState.page=Math.max(1,Number(page)||1);void trAdminLoadSection('notifications');}
async function trAdminLoadNotifications(token){
  const el=document.getElementById('trAdminContent');if(!el)return;
  const result=await trAdminRequest('notifications',{...trAdminPeriodArgs(),page:trAdminNotificationsState.page,page_size:trAdminNotificationsState.pageSize,type:trAdminNotificationsState.type,status:trAdminNotificationsState.status});
  if(token!==trAdminLoadToken)return;trAdminNotificationsState.data=result;trAdminRenderNotifications(result);
}
function trAdminRenderNotifications(data){
  const el=document.getElementById('trAdminContent');if(!el)return;
  const daily=data?.daily||{},period=data?.period_summary||{};
  const n=value=>Number.isFinite(Number(value))?Math.max(0,Number(value)):0;
  const metric=value=>value===null||value===undefined?'—':n(value).toLocaleString('fr-SN');
  const periodRange=`${trAdminEscape(trAdminDay(data?.requested_period?.start||data?.period?.start))} — ${trAdminEscape(trAdminDay(data?.requested_period?.end||data?.period?.end))}`;
  const cards=`<div class="tr-admin-notification-summary">${trAdminStat('Événements consignés sur la période',metric(period.total_events),'Commandes + rappels présents dans les journaux pour la période choisie')}${trAdminStat('Notifications de commandes avec horodatage d’envoi',metric(period.order_notifications_with_sent_at),'Horodatage sent_at dans la période — pas une preuve de livraison finale')}${trAdminStat('Rappels acceptés par le fournisseur',metric(period.reminders_with_accepted_at),'Horodatage accepted_at dans la période sélectionnée')}${trAdminStat('Échecs consignés sur la période',metric(period.failed_events),'Statuts failed / error enregistrés dans les journaux')}</div><p class="tr-admin-muted" style="margin:6px 0 14px">Statistiques de la période sélectionnée : ${periodRange}. Elles ne sont pas les compteurs d’aujourd’hui.</p>`;
  const kinds=`${trAdminPanel('Compteurs d’aujourd’hui (indépendants de la période sélectionnée)',`<div class="tr-admin-grid tr-admin-grid-2">${trAdminStat('Notifications de commandes créées aujourd’hui',metric(daily.order_notifications_created),'Lignes avec created_at aujourd’hui')}${trAdminStat('Notifications de commandes avec sent_at aujourd’hui',metric(daily.order_notifications_with_sent_at),'Horodatages sent_at enregistrés aujourd’hui')}${trAdminStat('Rappels créés dans le journal aujourd’hui',metric(daily.reminders_created),'Lignes avec created_at aujourd’hui')}${trAdminStat('Rappels acceptés aujourd’hui',metric(daily.reminders_with_accepted_at),'Horodatages accepted_at enregistrés aujourd’hui')}</div>`,'Les compteurs journaliers peuvent être à zéro même si des événements existent sur une période antérieure.')}<div class="tr-admin-notification-kinds">${trAdminPanel('Codes de vérification',`<strong>Volume non disponible</strong><p class="tr-admin-muted">Aucune source historique vérifiée n’est raccordée à cette rubrique. Aucun chiffre n’est estimé.</p>`)}</div>`;
  const rows=Array.isArray(data?.rows)?data.rows:[];const sourceLabel=type=>type==='orders'?'Notification de commande':type==='reminders'?'Rappel d’abonnement':type||'Événement';
  const table=rows.length?`<div class="tr-admin-table-wrap"><table><thead><tr><th>Date / heure</th><th>Catégorie</th><th>Événement</th><th>Canal / fournisseur</th><th>Statut consigné</th><th>Tentatives</th></tr></thead><tbody>${rows.map(row=>`<tr><td>${trAdminEscape(trAdminDate(row.event_at))}</td><td>${trAdminEscape(sourceLabel(row.type))}</td><td>${trAdminEscape(row.title||'—')}</td><td>${trAdminEscape(row.channel||'Non précisé')}</td><td>${trAdminStatus(row.status)}</td><td>${row.attempts===null||row.attempts===undefined?'—':trAdminEscape(String(row.attempts))}</td></tr>`).join('')}</tbody></table></div>`:'<div class="tr-admin-empty">Aucun événement correspondant aux filtres et à la période. Vérifiez la période et l’état de la source ; aucune ligne n’est inventée.</div>';
  const typeValue=trAdminNotificationsState.type,statusValue=trAdminNotificationsState.status;
  const filters=`<div class="tr-admin-filters"><label class="tr-admin-muted" for="trAdminNotifType">Type</label><select id="trAdminNotifType" class="tr-admin-select" onchange="trAdminNotificationsSetFilter('type',this.value)"><option value="all" ${typeValue==='all'?'selected':''}>Toutes les catégories</option><option value="orders" ${typeValue==='orders'?'selected':''}>Notifications de commandes</option><option value="reminders" ${typeValue==='reminders'?'selected':''}>Rappels d’abonnement</option></select><label class="tr-admin-muted" for="trAdminNotifStatus">Statut</label><select id="trAdminNotifStatus" class="tr-admin-select" onchange="trAdminNotificationsSetFilter('status',this.value)"><option value="" ${!statusValue?'selected':''}>Tous les statuts consignés</option>${['sent','accepted','delivered','success','pending','failed','indeterminate','processing','error'].map(value=>`<option value="${value}" ${statusValue===value?'selected':''}>${trAdminEscape(value)}</option>`).join('')}</select></div>`;
  const sourceNote=`<div class="tr-admin-source-note ${data?.sources?.verification_codes?'' :'warning'}"><span aria-hidden="true">ⓘ</span><div><strong>Portée des données.</strong> Les lignes viennent de journaux réels. « Accepté » ou la présence d’un horodatage n’est pas une preuve certaine de livraison finale. Les chiffres du résumé couvrent toute la période sélectionnée, indépendamment des filtres appliqués au tableau. Le volume historique des codes de vérification n’est pas confirmé.</div></div>`;
  el.innerHTML=trAdminPeriodControls()+cards+sourceNote+kinds+trAdminPanel('Historique disponible',filters+table+trAdminPagination(data,'trAdminNotificationsChangePage'),`Événements correspondant aux filtres dans la période : ${periodRange}.`);
}
function trAdminGmailStatusLabel(status){return ({connected:'Connecté et vérifié',disconnected:'Déconnecté',not_configured:'Configuration serveur manquante',authorization_expired:'Autorisation expirée',wrong_account:'Mauvais compte Google',error:'Erreur'})[status]||status||'Inconnu';}
function trAdminGmailSettingsHtml(info){
  const status=String(info?.status||'not_configured');
  const isConnected=info?.connected===true&&status==='connected';
  const checked=info?.last_verified_at?trAdminDate(info.last_verified_at):'Jamais vérifiée';
  const connected=info?.connected_email?String(info.connected_email):'Aucun compte vérifié';
  const detail=info?.message||(!info?.configured?'Configurez les identifiants OAuth Google et la clé de chiffrement côté serveur.':'Seul terangaresto221@gmail.com est autorisé pour les campagnes collectives.');
  return trAdminPanel('Expéditeur des campagnes e-mail',`<div class="tr-admin-detail-grid"><div class="tr-admin-detail-item"><span>Fournisseur des campagnes</span><strong>Gmail API</strong></div><div class="tr-admin-detail-item"><span>Compte attendu</span><strong>terangaresto221@gmail.com</strong></div><div class="tr-admin-detail-item"><span>Compte connecté</span><strong>${trAdminEscape(connected)}</strong></div><div class="tr-admin-detail-item"><span>État</span><strong>${trAdminEscape(trAdminGmailStatusLabel(status))}</strong></div><div class="tr-admin-detail-item"><span>Dernière vérification réelle</span><strong>${trAdminEscape(checked)}</strong></div></div><p class="tr-admin-muted" style="margin-top:10px">${trAdminEscape(detail)}</p><p class="tr-admin-muted">Les campagnes collectives utiliseront Gmail après autorisation OAuth vérifiée. Les e-mails automatiques déjà configurés restent sur leur fournisseur existant (notamment Resend lorsque c’est déjà son rôle). Les jetons OAuth sont conservés chiffrés côté serveur et ne sont jamais retournés au navigateur.</p><div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:12px"><button type="button" class="tr-admin-btn tr-admin-btn-gold" onclick="trAdminGmailConnect()">${isConnected?'Reconnecter Gmail':'Connecter Gmail'}</button><button type="button" class="tr-admin-btn tr-admin-btn-light" onclick="trAdminGmailVerify()">Vérifier la connexion</button>${info?.configured&&info?.connected_email?`<button type="button" class="tr-admin-btn tr-admin-btn-light" onclick="trAdminGmailDisconnect()">Déconnecter Gmail</button>`:''}</div><p id="trAdminGmailActionMessage" class="tr-admin-muted" aria-live="polite" style="margin-top:8px"></p>`,'Le nom d’expéditeur visible est « TerangaResto ». Le From réel demeure le compte Gmail autorisé.');
}
async function trAdminGmailReloadSettings(){
  if(!trAdminSessionVerified||trAdminState.section!=='settings')return;
  const host=document.getElementById('trAdminGmailSettingsHost');if(!host)return;
  host.innerHTML='<div class="tr-admin-loading"><span class="tr-admin-spinner"></span><p>Vérification réelle auprès de Google…</p></div>';
  try{const info=await trAdminRequest('gmail_status');if(!trAdminSessionVerified||trAdminState.section!=='settings')return;host.innerHTML=trAdminGmailSettingsHtml(info);}
  catch(error){if(host)host.innerHTML=trAdminPanel('Expéditeur des campagnes e-mail',`<p class="tr-admin-muted">${trAdminEscape(error?.message||'Vérification indisponible. Aucune connexion n’est simulée.')}</p><button type="button" class="tr-admin-btn tr-admin-btn-light" onclick="trAdminGmailReloadSettings()">Réessayer</button>`);}
}
async function trAdminGmailConnect(){
  if(!trAdminSessionVerified)return;
  const note=document.getElementById('trAdminGmailActionMessage');if(note)note.textContent='Ouverture de l’autorisation officielle Google…';
  const popup=window.open('about:blank','trAdminGmailOAuth','popup=yes,width=620,height=760');
  if(!popup){if(note)note.textContent='Le navigateur a bloqué la fenêtre de connexion. Autorisez les fenêtres surgissantes et réessayez.';return;}
  try{const result=await trAdminRequest('gmail_oauth_start');if(!result?.authorization_url)throw new Error('Google OAuth n’a pas retourné d’URL d’autorisation.');popup.location.href=result.authorization_url;if(note)note.textContent='Connectez uniquement terangaresto221@gmail.com dans la fenêtre Google.';}
  catch(error){try{popup.close();}catch{}if(note)note.textContent=String(error?.message||'Impossible de démarrer OAuth Google.');}
}
async function trAdminGmailVerify(){if(!trAdminSessionVerified)return;try{await trAdminRequest('gmail_verify');await trAdminGmailReloadSettings();toast('État Gmail réévalué auprès de Google.');}catch(error){toast(String(error?.message||'Vérification Gmail impossible.'),false);await trAdminGmailReloadSettings();}}
async function trAdminGmailDisconnect(){if(!trAdminSessionVerified||!confirm('Déconnecter le compte Gmail utilisé uniquement pour les campagnes collectives ? Les e-mails automatiques ne seront pas modifiés.'))return;try{const result=await trAdminRequest('gmail_disconnect');toast(result?.message||'Connexion Gmail supprimée.');await trAdminGmailReloadSettings();}catch(error){toast(String(error?.message||'Impossible de déconnecter Gmail.'),false);}}
if(!window.__trAdminGmailOAuthMessageBound){window.__trAdminGmailOAuthMessageBound=true;window.addEventListener('message',event=>{let expected='';try{expected=new URL(SUPABASE_URL).origin;}catch{}if(!expected||event.origin!==expected||event.data?.type!=='TR_ADMIN_GMAIL_OAUTH'||!['success','error','cancelled'].includes(event.data?.status))return;if(event.data.status==='success')toast(String(event.data.message||'Gmail connecté et vérifié.'));else toast(String(event.data.message||'Connexion Gmail non finalisée.'),false);if(trAdminSessionVerified&&trAdminState.section==='settings')void trAdminGmailReloadSettings();});}

function trAdminSetSystemHealthVisibility(section){
  const standard=document.getElementById('trAdminContent');
  const health=document.getElementById('trAdminSystemHealthRoot');
  const active=section==='system-health';
  if(standard)standard.hidden=active;
  if(health){
    health.hidden=!active;
    health.setAttribute('aria-busy','false');
    if(!active)health.innerHTML='';
  }
}
function trAdminHealthStatusLabel(status){
  return ({healthy:'Sain',warning:'Avertissement',critical:'Critique',unknown:'Inconnu'})[String(status||'unknown')]||'Inconnu';
}
function trAdminHealthStatusClass(status){
  return ['healthy','warning','critical','unknown'].includes(String(status))?String(status):'unknown';
}
function trAdminHealthRender(checks,incidents,unverified,checkedAt,cached,cacheSeconds){
  const serviceAccent={site:'#3267a8',supabase_data_api:'#7c52b8',system_health_api:'#b58520',vercel_deployments:'#27394f',resend_api:'#167c78'};
  const safeChecks=Array.isArray(checks)?checks:[];
  const safeIncidents=Array.isArray(incidents)?incidents:[];
  const safeUnverified=Array.isArray(unverified)?unverified:[];
  const critical=safeChecks.filter(x=>x.status==='critical').length;
  const warnings=safeChecks.filter(x=>x.status==='warning').length;
  const unknown=safeChecks.filter(x=>trAdminHealthStatusClass(x.status)==='unknown').length;
  const activeIncidents=safeIncidents.filter(x=>!x.resolved_at).length;
  const overall = critical
    ? 'critical'
    : warnings
      ? 'warning'
      : (unknown > 0 || safeUnverified.length > 0 || safeChecks.length === 0)
        ? 'unknown'
        : 'healthy';
  const overallText=critical?'Incident critique parmi les contrôles exécutés':warnings?'Avertissement parmi les contrôles exécutés':(unknown > 0 || safeUnverified.length > 0)?'État global inconnu : certains contrôles ne sont pas concluants':safeChecks.length?'Tous les contrôles exécutés sont sains':'Aucun contrôle disponible';
  const cards=safeChecks.map(check=>{
    const key=String(check.service_key||'');
    const status=trAdminHealthStatusClass(check.status);
    const accent=serviceAccent[key]||'#68758a';
    const measurement=check.measurement&&typeof check.measurement==='object'?check.measurement:{};
    const metricParts=[];
    if(Number.isFinite(Number(check.latency_ms))&&check.latency_ms!==null)metricParts.push(`${Math.round(Number(check.latency_ms))} ms mesurés`);
    if(Number.isInteger(Number(check.http_status))&&check.http_status!==null)metricParts.push(`HTTP ${Number(check.http_status)}`);
    if(measurement.deployment_state)metricParts.push(`Déploiement ${String(measurement.deployment_state)}`);
    if(measurement.created_at)metricParts.push(`Créé le ${trAdminDate(measurement.created_at)}`);
    const metrics=metricParts.length?`<div class="tr-health-metrics">${metricParts.map(item=>`<span>${trAdminEscape(item)}</span>`).join('')}</div>`:'<p class="tr-health-no-metric">Aucune latence ou mesure chiffrée disponible pour ce contrôle.</p>';
    return `<article class="tr-health-service-card"><div class="tr-health-service-head"><span class="tr-health-ring" style="--tr-health-accent:${accent}" aria-hidden="true"><svg viewBox="0 0 44 44"><circle cx="22" cy="22" r="17" fill="none" stroke="currentColor" stroke-width="4"/></svg></span><div class="tr-health-service-title"><h3>${trAdminEscape(check.service_name||key||'Service')}</h3><span class="tr-health-status tr-health-status-${status}">${trAdminEscape(trAdminHealthStatusLabel(status))}</span></div></div><p class="tr-health-service-message">${trAdminEscape(check.message||'Aucun détail fourni.')}</p>${metrics}<p class="tr-health-checked">Dernier contrôle : ${trAdminEscape(trAdminDate(check.checked_at||checkedAt))}</p><details class="tr-health-method"><summary>Source, méthode et limites</summary><dl><dt>Source</dt><dd>${trAdminEscape(check.source||'Non documentée')}</dd><dt>Méthode</dt><dd>${trAdminEscape(check.method||'Non documentée')}</dd><dt>Formule et règle d’état</dt><dd>${trAdminEscape(check.formula||'Aucune formule documentée')}</dd><dt>Période</dt><dd>${trAdminEscape(check.period||'Instantané')}</dd><dt>Limites</dt><dd>${trAdminEscape(check.limitations||'Non documentées')}</dd></dl></details></article>`;
  }).join('');
  const incidentRows=safeIncidents.length?safeIncidents.map(item=>`<tr><td>${trAdminEscape(trAdminDate(item.started_at))}</td><td>${trAdminEscape(item.service_name||item.service_key||'Service')}</td><td><span class="tr-health-status tr-health-status-${trAdminHealthStatusClass(item.severity)}">${trAdminEscape(trAdminHealthStatusLabel(item.severity))}</span></td><td>${trAdminEscape(item.message||'—')}</td><td>${item.resolved_at?`Résolu le ${trAdminEscape(trAdminDate(item.resolved_at))}`:'<strong>En cours</strong>'}</td></tr>`).join(''):'<tr><td colspan="5">Aucun incident enregistré dans les contrôles réellement exécutés.</td></tr>';
  const unknownRows=safeUnverified.length?safeUnverified.map(item=>`<article class="tr-health-unverified-item"><div><strong>${trAdminEscape(item.name||'Service')}</strong><span class="tr-health-status tr-health-status-unknown">Non vérifié</span></div><p>${trAdminEscape(item.reason||'Aucune méthode de contrôle disponible.')}</p><small>Source / motif : ${trAdminEscape(item.source||'Non confirmé')}</small></article>`).join(''):'<p class="tr-health-muted">Tous les contrôles présentés ont une source de mesure déclarée. Cela ne garantit pas une couverture exhaustive de la plateforme.</p>';
  return `<div class="tr-health-page"><div class="tr-health-toolbar"><div><p class="tr-health-eyebrow">SUPERVISION TECHNIQUE</p><h2>État vérifié des services</h2><p>Une carte n’affiche un état coloré que si un contrôle réel a été exécuté. Aucun score global ni pourcentage estimé n’est calculé.</p></div><div class="tr-health-toolbar-meta"><span class="tr-health-status tr-health-status-${overall}">${trAdminEscape(overallText)}</span><span>Relevé : ${trAdminEscape(trAdminDate(checkedAt))}</span>${cached?`<span>Relevé mis en cache (${Number(cacheSeconds)||60} s maximum)</span>`:'<span>Nouveau relevé enregistré</span>'}</div></div><div class="tr-health-legend" aria-label="Légende des statuts"><span><i class="tr-health-legend-dot healthy"></i>Sain</span><span><i class="tr-health-legend-dot warning"></i>Avertissement</span><span><i class="tr-health-legend-dot critical"></i>Critique</span><span><i class="tr-health-legend-dot unknown"></i>Inconnu / non vérifié</span></div><div class="tr-health-summary"><div><span>Contrôles exécutés</span><strong>${safeChecks.length}</strong></div><div><span>Contrôles critiques</span><strong>${critical}</strong></div><div><span>Avertissements mesurés</span><strong>${warnings}</strong></div><div><span>Incidents actifs</span><strong>${activeIncidents}</strong></div></div><section class="tr-health-section"><div class="tr-health-section-head"><h2>Services contrôlés</h2><p>La couleur de l’anneau identifie le service; le badge séparé décrit la gravité de son état.</p></div><div class="tr-health-service-grid">${cards||'<div class="tr-health-empty">Aucun contrôle réel n’a pu être affiché.</div>'}</div></section><section class="tr-health-section"><div class="tr-health-section-head"><h2>Historique des incidents</h2><p>Historique des avertissements et incidents critiques enregistrés. Un statut inconnu ne ferme pas un incident actif.</p></div><div class="tr-health-table-wrap"><table class="tr-health-table"><thead><tr><th>Début</th><th>Service</th><th>Gravité</th><th>Message</th><th>État</th></tr></thead><tbody>${incidentRows}</tbody></table></div></section><section class="tr-health-section"><div class="tr-health-section-head"><h2>Services non vérifiés</h2><p>Ces services restent gris tant qu’une source sûre et vérifiable n’est pas disponible. Aucun test métier n’est déclenché pour les faire passer au vert.</p></div><div class="tr-health-unverified-grid">${unknownRows}</div></section><p class="tr-health-footnote">Politique de mesure : historique des contrôles conservé 90 jours et incidents résolus conservés 180 jours. L’actualisation manuelle peut réutiliser un relevé pendant ${Number(cacheSeconds)||60} secondes afin de limiter les appels externes. Les mesures sont ponctuelles et ne représentent pas une disponibilité sur 24 heures.</p></div>`;
}
async function trAdminLoadSystemHealth(token){
  const host=document.getElementById('trAdminSystemHealthRoot');
  if(!host||!trAdminSessionVerified||trAdminState.section!=='system-health')return;
  host.hidden=false;host.setAttribute('aria-busy','true');
  host.innerHTML='<div class="tr-admin-loading"><span class="tr-admin-spinner"></span><p>Contrôle des services configurés…</p></div>';
  try{
    const {data:sessionData,error:sessionError}=await supabaseClient.auth.getSession();
    const accessToken=sessionData?.session?.access_token;
    if(sessionError||!accessToken)throw new Error('Session expirée. Reconnectez-vous pour consulter la santé du système.');
    const {data,error}=await supabaseClient.functions.invoke('system-health-api',{body:{action:'snapshot'},headers:{Authorization:`Bearer ${accessToken}`}});
    if(error||!data?.ok){
      const serverMessage=data?.message||data?.error?.message;
      throw new Error(String(serverMessage||error?.message||'L’API Santé du système est indisponible. Vérifiez la migration et les journaux serveur.'));
    }
    if(token!==trAdminLoadToken||trAdminState.section!=='system-health')return;
    const result=data.result||{};
    host.innerHTML=trAdminHealthRender(result.checks,result.incidents,result.unverified_services,result.checked_at,result.cached,result.cache_seconds);
  }catch(error){
    if(token!==trAdminLoadToken||trAdminState.section!=='system-health')return;
    host.innerHTML=`<section class="tr-health-error"><h2>Supervision indisponible</h2><p>${trAdminEscape(error?.message||'Le relevé n’a pas pu être chargé.')}</p><p>Ce message ne prouve pas une panne des autres services. Vérifiez que la migration additive est appliquée, que system-health-api est déployée en préproduction et que ses secrets serveur sont configurés.</p><button type="button" class="tr-admin-btn tr-admin-btn-light" onclick="trAdminRefresh()">Réessayer</button></section>`;
  }finally{
    if(token===trAdminLoadToken&&trAdminState.section==='system-health')host.setAttribute('aria-busy','false');
  }
}

async function trAdminLoadSection(section){
  if(section!=='overview')trAdminStopUserCounterRefresh();
  if(section!=='campaigns')trAdminCampaignStopProgressPolling();
  if(!trAdminSessionVerified)return;
  const token=++trAdminLoadToken;trAdminSetHeader(section==='detail'?'restaurants':section);
  if(section==='detail'){
    const title=document.getElementById('trAdminTitle'),subtitle=document.getElementById('trAdminSubtitle');
    if(title)title.textContent='Fiche restaurant';
    if(subtitle)subtitle.textContent='Informations administratives utiles, sans consultation des commandes individuelles.';
  }
  trAdminSetNotice('',false);trAdminSetSystemHealthVisibility(section);
  if(section!=='system-health')trAdminRenderLoading();
  const content=document.getElementById('trAdminContent');
  try{
    let result;
    if(section==='system-health'){await trAdminLoadSystemHealth(token);return;}
    if(section==='advanced'){if(typeof trPaCharger==='function')await trPaCharger(token);else trAdminRenderUnsupported(section);return;}
    if(section==='frequentation'){if(typeof trFreqChargerSection==='function')await trFreqChargerSection(token);else trAdminRenderUnsupported(section);return;}
    if(section==='sections'){if(typeof trSecCharger==='function')await trSecCharger(token);else trAdminRenderUnsupported(section);return;}
    if(section==='control-center'){if(typeof trCcCharger==='function')await trCcCharger(token);else trAdminRenderUnsupported(section);return;}
    if(section==='theme-lab'){if(typeof trLabCharger==='function')await trLabCharger(token);else trAdminRenderUnsupported(section);return;}
    if(['notifications','reminders','campaigns','settings'].includes(section)){
      if(token!==trAdminLoadToken)return;
      if(section==='reminders'){await trAdminLoadReminderSection(token);return;}
      if(section==='campaigns'){await trAdminLoadCampaignSection(token);return;}
      if(section==='notifications'){await trAdminLoadNotifications(token);return;}
      if(section==='settings'){
        const [auditResult,gmailResult,templateResult]=await Promise.all([
          trAdminRequest('audit_log',{page:trAdminState.page,page_size:trAdminState.pageSize}),
          trAdminRequest('gmail_status'),
          trAdminRequest('email_template_get').catch(error=>({template:{...TR_ADMIN_EMAIL_TEMPLATE_DEFAULTS},persisted:false,updated_at:null,error:String(error?.message||'La sauvegarde serveur est indisponible.')}))
        ]);
        result=auditResult;
        if(templateResult?.template)TR_ADMIN_EMAIL_TEMPLATE_ACTIVE=trAdminEmailTemplateNormalize(templateResult.template);
        if(token!==trAdminLoadToken)return;
        const allow='<p class="tr-admin-muted">L’accès est limité aux comptes autorisés dans la configuration serveur. L’autorisation est revérifiée côté serveur pour chaque requête.</p>';
        const security=trAdminPanel('Accès administrateur',`<div class="tr-admin-detail-grid"><div class="tr-admin-detail-item"><span>Session administrateur</span><strong>Autorisée et vérifiée</strong></div><div class="tr-admin-detail-item"><span>Contrôle d’autorisation</span><strong>Vérification serveur à chaque opération</strong></div><div class="tr-admin-detail-item"><span>Clé privilégiée</span><strong>Conservée côté serveur uniquement</strong></div><div class="tr-admin-detail-item"><span>Modifications globales</span><strong>Aucune depuis cette vue</strong></div></div>${allow}`,'Aucun formulaire de réglage décoratif ou de changement d’abonnement n’a été ajouté.');
        const auditRows=(result.rows||[]).map(row=>`<tr><td>${trAdminEscape(trAdminDate(row.created_at))}</td><td>${trAdminEscape(row.actor_email||'—')}</td><td>${trAdminEscape(row.action||'—')}</td><td>${trAdminEscape([row.target_type,row.target_id].filter(Boolean).join(' · ')||'Plateforme')}</td><td>${trAdminStatus(row.result)}</td></tr>`).join('');
        const auditTable=`${(result.rows||[]).length?`<div class="tr-admin-table-wrap"><table><thead><tr><th>Date et heure</th><th>Compte</th><th>Action</th><th>Cible</th><th>Résultat</th></tr></thead><tbody>${auditRows}</tbody></table></div>`:'<div class="tr-admin-empty">Aucune action enregistrée dans le journal pour le moment.</div>'}${trAdminPagination(result)}<p class="tr-admin-muted">Le journal enregistre les appels administratifs pris en charge par cette Edge Function. Il ne remplace pas les journaux métier des notifications ou des rappels qui restent à auditer.</p>`;
        content.innerHTML=`<div id="trAdminGmailSettingsHost">${trAdminGmailSettingsHtml(gmailResult)}</div>`+trAdminEmailTemplateDesignerHtml(templateResult)+security+trAdminPanel('Journal d’activité administratif',auditTable,'Historique paginé des accès et opérations passés par cette interface.');trAdminEmailTemplatePreview(false);return;
      }
      trAdminRenderUnsupported(section);return;
    }
    if(section==='overview'||section==='reports'){
      result=await trAdminRequest('overview',trAdminPeriodArgs());
      if(token!==trAdminLoadToken)return;trAdminState.overview=result;trAdminRenderOverview(result,section==='reports');return;
    }
    if(section==='orders'){
      result=await trAdminRequest('order_analytics',trAdminPeriodArgs());
      if(token!==trAdminLoadToken)return;trAdminRenderOrders(result);return;
    }
    const args={page:trAdminState.page,page_size:trAdminState.pageSize,search:trAdminState.search,plan:trAdminState.plan,status:trAdminState.status,created_from:trAdminState.createdFrom,created_to:trAdminState.createdTo,...(section==='payments'?{...trAdminPeriodArgs(),restaurant_id:trAdminState.restaurantId}:{})};
    let overviewForSection=null;
    if(section==='detail'){
      result=await trAdminRequest('restaurant_detail',{restaurant_id:trAdminState.detailId});
    }else if(['restaurants','subscriptions','payments','domains','channels'].includes(section)){
      // Filtre « Présence » : liste filtrée et paginée par le serveur (tr_admin_restaurants_presence) ; sinon liste habituelle.
      const listPromise=section==='restaurants'&&trAdminState.presence?supabaseClient.rpc('tr_admin_restaurants_presence',{p_presence:trAdminState.presence,p_search:trAdminState.search||'',p_plan:trAdminState.plan||'',p_status:trAdminState.status||'',p_from:trAdminState.createdFrom||null,p_to:trAdminState.createdTo||null,p_page:trAdminState.page,p_page_size:trAdminState.pageSize}).then(({data,error})=>{if(error)throw new Error(error.message||'Filtre de présence indisponible.');return data;}):trAdminRequest(section,args);
      const overviewPromise=trAdminRequest('overview',trAdminPeriodArgs()).catch(()=>null);
      const loaded=await Promise.all([listPromise,overviewPromise]);
      result=loaded[0];overviewForSection=loaded[1];
      if(overviewForSection)trAdminState.overview=overviewForSection;
    }else throw new Error('Cette section n’est pas prise en charge.');
    if(token!==trAdminLoadToken)return;trAdminState.list=result;
    if(section==='detail')trAdminRenderDetail(result);else if(section==='payments')trAdminRenderPayments(result,overviewForSection);else trAdminRenderRestaurants(result,section,overviewForSection);
  }catch(error){
    if(token!==trAdminLoadToken)return;
    if(!trAdminSessionVerified){if(content)content.innerHTML='';return;}
    console.error('Chargement admin échoué:',error?.code||error?.message||'unknown');
    const msg=String(error?.message||'Une erreur est survenue.');
    if(content)content.innerHTML=`<div class="tr-admin-panel"><h2>Impossible de charger ces données</h2><p class="tr-admin-muted" style="margin-top:8px">${trAdminEscape(msg)}</p><p class="tr-admin-muted" style="margin-top:8px">Aucune donnée de remplacement n’a été affichée. Vérifiez les migrations, les autorisations et les journaux de admin-console-api.</p><button type="button" class="tr-admin-btn tr-admin-btn-light" onclick="trAdminRefresh()" style="margin-top:14px">Réessayer</button></div>`;
  }
}