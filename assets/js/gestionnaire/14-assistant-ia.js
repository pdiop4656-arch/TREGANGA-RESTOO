/* TerangaResto — 14-assistant-ia (niveau gestionnaire). Extrait de index.html (a816971), ordre d'origine conservé. */

(function(){
  'use strict';

  let aiOpen=false, aiThinking=false, aiRecognition=null, aiListening=false;
  let aiChats=[], activeChatId=null, pendingActions=null;
  function defaultAiEntity(){return {customer:null,domainResults:[],product:null,order:null};}
  function chatEntity(chat){if(!chat.entity||typeof chat.entity!=='object')chat.entity=defaultAiEntity();if(!Array.isArray(chat.entity.domainResults))chat.entity.domainResults=[];return chat.entity;}
  const AI_CHATS_KEY='tg_ai_chats_';
  const AI_LEGACY_HISTORY_KEY='tg_ai_history_';
  const AI_ENABLED_FALLBACK_KEY='tg_ai_enabled_';
  const MAX_CHATS=50, MAX_MESSAGES_PER_CHAT=100;

  function aid(){ return RESTAURANT?.id ? String(RESTAURANT.id) : 'anonymous'; }
  function enabled(){ return RESTAURANT?.aiEnabled === true; }
  function saveEnabledLocal(v){try{localStorage.setItem(AI_ENABLED_FALLBACK_KEY+'_'+aid(),v?'1':'0');}catch(e){}}

  function aiSvg(){
    return '<svg viewBox="0 0 80 80" preserveAspectRatio="xMidYMid meet" aria-hidden="true"><path d="M40 7l6.4 24.8L71 40l-24.6 6.2L40 73l-6.4-26.8L9 40l24.6-8.2L40 7zM63 17l1.9 7.1L72 26l-7.1 1.9L63 35l-1.9-7.1L54 26l7.1-1.9L63 17zM16 47l1.7 6.2L24 55l-6.3 1.8L16 63l-1.8-6.2L8 55l6.2-1.8L16 47z" fill="currentColor"/></svg>';
  }
  function esc(v){return String(v??'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));}
  function fmtChatDate(ts){const d=new Date(ts||Date.now());return Number.isNaN(d.getTime())?'':d.toLocaleDateString('fr-FR',{day:'2-digit',month:'2-digit',year:'numeric'});}
  function titleFallback(q){const w=String(q||'').replace(/\s+/g,' ').trim().replace(/[!?.,;:()]/g,'').split(' ').filter(Boolean);return (w.slice(0,6).join(' ')||'Nouveau chat').replace(/^./,m=>m.toUpperCase());}
  function newChat(){
    const now=Date.now(), c={id:'chat_'+now+'_'+Math.random().toString(36).slice(2,8),title:'Nouveau chat',createdAt:now,updatedAt:now,entity:defaultAiEntity(),messages:[{role:'assistant',text:'Bonjour 👋\nJe suis votre assistante TerangaResto. Je peux analyser votre activité et préparer des modifications de votre espace. Les modifications demandant une action sont toujours soumises à votre confirmation.'}]};
    aiChats.unshift(c);aiChats=aiChats.slice(0,MAX_CHATS);activeChatId=c.id;pendingActions=null;persistChats();return c;
  }
  function persistChats(){try{localStorage.setItem(AI_CHATS_KEY+aid(),JSON.stringify(aiChats.map(c=>({...c,messages:(c.messages||[]).slice(-MAX_MESSAGES_PER_CHAT)}))));}catch(e){}}
  function ensureChat(){if(!aiChats.length)return newChat();let c=aiChats.find(x=>x.id===activeChatId)||aiChats[0];activeChatId=c.id;chatEntity(c);return c;}
  function migrateChats(){try{const r=localStorage.getItem(AI_CHATS_KEY+aid());if(r){const p=JSON.parse(r);if(Array.isArray(p)&&p.length){aiChats=p;activeChatId=aiChats[0].id;return;}}const l=localStorage.getItem(AI_LEGACY_HISTORY_KEY+aid());if(l){const p=JSON.parse(l);if(Array.isArray(p)&&p.length){aiChats=[{id:'legacy_'+Date.now(),title:'Ancienne conversation',createdAt:Date.now(),updatedAt:Date.now(),entity:defaultAiEntity(),messages:p.map(m=>({role:m.role==='assistant'?'assistant':'user',text:String(m.text||'')})).filter(m=>m.text).slice(-MAX_MESSAGES_PER_CHAT)}];activeChatId=aiChats[0].id;persistChats();return;}}}catch(e){}if(!aiChats.length)newChat();}
  function addMessage(role,text){const c=ensureChat();c.messages=(c.messages||[]).slice(-MAX_MESSAGES_PER_CHAT+1);c.messages.push({role:role==='assistant'?'assistant':'user',text:String(text??'')});c.updatedAt=Date.now();persistChats();}

  function safeOrder(o){
    return {id:String(o?.id||''),num:String(o?.num||''),client:String(o?.client||''),phone:String(o?.phone||''),table:o?.table==null?'':String(o.table),address:String(o?.address||''),notes:String(o?.notes||''),status:String(o?.status||''),type:String(o?.type||''),orderType:String(o?.orderType||''),deliveryMode:String(o?.deliveryMode||''),deliveryZone:String(o?.deliveryZone||''),items:Array.isArray(o?.items)?o.items.map(it=>({productId:String(it?.productId||''),name:String(it?.name||''),variant:String(it?.variant||''),price:Number(it?.price||0),qty:Number(it?.qty||1)})):[],subtotal:Number(o?.subtotal||0),deliveryFee:Number(o?.deliveryFee||0),total:Number(o?.total||0),pay:String(o?.pay||''),payStatus:String(o?.payStatus||''),createdAt:o?.createdAt instanceof Date?o.createdAt.toISOString():String(o?.createdAt||'')};
  }
  function buildStats(orders){
    const valid=orders.filter(o=>o.status!=='cancelled'), sum=a=>a.reduce((s,o)=>s+Number(o.total||0),0), now=new Date();
    const startToday=new Date(now.getFullYear(),now.getMonth(),now.getDate()), startYesterday=new Date(now.getFullYear(),now.getMonth(),now.getDate()-1), startWeek=new Date(now.getFullYear(),now.getMonth(),now.getDate()-((now.getDay()+6)%7)), startPrevWeek=new Date(startWeek);startPrevWeek.setDate(startPrevWeek.getDate()-7);const endPrevWeek=new Date(startWeek), startMonth=new Date(now.getFullYear(),now.getMonth(),1), startPrevMonth=new Date(now.getFullYear(),now.getMonth()-1,1), endPrevMonth=new Date(startMonth), startYear=new Date(now.getFullYear(),0,1);
    const inRange=(o,a,b=null)=>{const d=new Date(o.createdAt);return !Number.isNaN(d.getTime())&&d>=a&&(!b||d<b)};
    const byMonth={},byYear={},byDay={},productQty={},productRevenue={},payment={},typeDist={},clientAgg={};
    valid.forEach(o=>{const d=new Date(o.createdAt);if(!Number.isNaN(d.getTime())){const m=`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}`,y=d.getFullYear(),day=`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;byMonth[m]=(byMonth[m]||0)+Number(o.total||0);byYear[y]=(byYear[y]||0)+Number(o.total||0);byDay[day]=(byDay[day]||0)+Number(o.total||0);}const pk=o.pay||'non_précisé';payment[pk]=(payment[pk]||0)+1;const tk=o.orderType||o.deliveryMode||o.type||'non_précisé';typeDist[tk]=(typeDist[tk]||0)+1;const ck=(o.phone||o.client||'').trim();if(ck){clientAgg[ck]??={name:o.client||ck,phone:o.phone||'',orders:0,spent:0};clientAgg[ck].orders++;clientAgg[ck].spent+=Number(o.total||0);}for(const it of o.items||[]){const n=String(it.name||'').trim();if(!n)continue;const q=Number(it.qty||1);productQty[n]=(productQty[n]||0)+q;productRevenue[n]=(productRevenue[n]||0)+Number(it.price||0)*q;}});
    const productSales=Object.keys(productQty).map(name=>({name,quantity:productQty[name],revenue:Math.round(productRevenue[name]||0)}));
    const top=productSales.slice().sort((a,b)=>b.quantity-a.quantity||b.revenue-a.revenue), least=productSales.slice().sort((a,b)=>a.quantity-b.quantity||a.revenue-b.revenue);
    const topClients=Object.values(clientAgg).sort((a,b)=>b.orders-a.orders||b.spent-a.spent).slice(0,50), topSpenders=Object.values(clientAgg).sort((a,b)=>b.spent-a.spent).slice(0,50);
    return {orders_count:valid.length,orders_today:valid.filter(o=>inRange(o,startToday)).length,orders_yesterday:valid.filter(o=>inRange(o,startYesterday,startToday)).length,orders_this_week:valid.filter(o=>inRange(o,startWeek)).length,orders_previous_week:valid.filter(o=>inRange(o,startPrevWeek,endPrevWeek)).length,cancelled_orders:orders.length-valid.length,revenue_total:sum(valid),revenue_today:sum(valid.filter(o=>inRange(o,startToday))),revenue_yesterday:sum(valid.filter(o=>inRange(o,startYesterday,startToday))),revenue_week:sum(valid.filter(o=>inRange(o,startWeek))),revenue_previous_week:sum(valid.filter(o=>inRange(o,startPrevWeek,endPrevWeek))),revenue_month:sum(valid.filter(o=>inRange(o,startMonth))),revenue_previous_month:sum(valid.filter(o=>inRange(o,startPrevMonth,endPrevMonth))),revenue_year:sum(valid.filter(o=>inRange(o,startYear))),average_order_value:valid.length?Math.round(sum(valid)/valid.length):0,items_sold_today:Math.round(valid.filter(o=>inRange(o,startToday)).reduce((s,o)=>s+(o.items||[]).reduce((q,it)=>q+Math.max(0,Number(it.qty||1)),0),0)),revenue_by_month:byMonth,revenue_by_year:byYear,revenue_by_day:byDay,top_products:top.slice(0,50),least_sold_products:least.slice(0,50),product_sales:productSales.sort((a,b)=>b.quantity-a.quantity||b.revenue-a.revenue),payment_distribution:payment,order_type_distribution:typeDist,top_clients:topClients,top_spenders:topSpenders};
  }
  function buildContext(){
    const rest={id:String(RESTAURANT?.id||''),name:String(RESTAURANT?.name||RESTO_NAME||'TerangaResto'),slug:String(RESTAURANT?.slug||''),type:String(RESTAURANT?.type||''),city:String(RESTAURANT?.city||''),phone:String(RESTAURANT?.phone||''),address:String(RESTAURANT?.address||''),hours:Array.isArray(RESTAURANT?.hours)?RESTAURANT.hours:[],delivery:RESTAURANT?.delivery||{},social:RESTAURANT?.social||{},show_map:!!RESTAURANT?.showMap,maps_link:String(RESTAURANT?.mapsLink||''),notifications_enabled:!!RESTAURANT?.notificationsEnabled,is_published:!!RESTAURANT?.isPublished,subscription_status:String(RESTAURANT?.subscriptionStatus||''),billing_cycle:String(RESTAURANT?.billingCycle||''),trial_ends_at:RESTAURANT?.trialEndsAt?new Date(RESTAURANT.trialEndsAt).toISOString():null,current_period_end:RESTAURANT?.currentPeriodEnd?new Date(RESTAURANT.currentPeriodEnd).toISOString():null,order_notification_email:String(RESTAURANT?.orderNotificationEmail||'')};
    const categories=Object.entries(catsState||{}).map(([key,label])=>({key:String(key),label:String(label)}));
    const products=(Array.isArray(PRODUCTS)?PRODUCTS:[]).map(p=>({id:String(p?.id||''),name:String(p?.name||''),description:String(p?.desc||''),price:Number(p?.price||0),category:String(p?.cat||''),category_label:String(catsState?.[p?.cat]||''),prep:p?.prep==null?null:Number(p.prep),active:p?.active!==false,available:p?.available!==false,stock:p?.stock==null?null:Number(p.stock),threshold:p?.threshold==null?null:Number(p.threshold),variants:Array.isArray(p?.variants)?p.variants:[],variants_required:!!p?.variantsRequired}));
    const library_products=(Array.isArray(LIBRARY_ITEMS)?LIBRARY_ITEMS:[]).map(p=>({name:String(p.name||''),description:String(p.desc||''),price:Number(p.price||0),category:String(p.cat||''),category_label:String(catsState?.[p.cat]||p.cat||''),prep:Number(p.prep||15),photo:String(p.photo||'')}));
    const orders=(Array.isArray(DEMO_ORDERS)?DEMO_ORDERS:[]).map(safeOrder);
    return {version:'terangaresto-ai-context-v6',generated_at:new Date().toISOString(),restaurant:rest,categories,products,library_products,orders,recent_orders:orders,entity_context:chatEntity(ensureChat()),staff:(Array.isArray(staffState)?staffState:[]).map(s=>({id:String(s?.id||''),name:String(s?.name||''),email:String(s?.email||''),role:String(s?.role||''),status:String(s?.status||''),permissions:Array.isArray(s?.permissions)?s.permissions:[],expires_at:s?.expires_at||null})),reviews:(Array.isArray(REVIEWS)?REVIEWS:[]).map(r=>({id:String(r?.id||''),rating:Number(r?.rating??r?.stars??0),text:String(r?.comment??r?.text??r?.message??''),createdAt:String(r?.created_at??r?.createdAt??'')})),payments:(Array.isArray(paymentsHistory)?paymentsHistory:[]).map(p=>({status:String(p?.status||''),amount:Number(p?.amount||p?.price||0),plan:String(p?.plan||''),billingCycle:String(p?.billing_cycle||p?.billingCycle||''),createdAt:String(p?.created_at||p?.createdAt||'')})),payment_toggles:state.toggles||{},stats:buildStats(orders)};
  }

  function setStatus(html,show=true){const el=document.getElementById('tgAiStatus');if(el){el.innerHTML=html||'';el.hidden=!show;el.classList.toggle('processing',!!show);}}
  function busy(v){['tgAiSend','tgAiMic','tgAiNewChat','tgAiHistory','tgAiClose'].forEach(id=>{const e=document.getElementById(id);if(e)e.disabled=v;});document.querySelectorAll('.tg-ai-action-actions button').forEach(e=>e.disabled=v);}
  function scrollBottom(){const l=document.getElementById('tgAiMessages');if(l)requestAnimationFrame(()=>{l.scrollTop=l.scrollHeight;});}

  let activeSpeechButton=null;
  let customerDetailBusy=false;
  function stopAiSpeech(){try{window.speechSynthesis?.cancel();}catch(e){}if(activeSpeechButton){activeSpeechButton.textContent='🔊';activeSpeechButton.classList.remove('active');activeSpeechButton.title='Lire la réponse';activeSpeechButton=null;}}
  function cleanAiSpeechText(text){
  let s=String(text||'');
  s=s.replace(/```[\s\S]*?```/g,' ').replace(/`([^`]*)`/g,'$1');
  s=s.replace(/!\[[^\]]*\]\([^)]*\)/g,' ').replace(/\[[^\]]*\]\([^)]*\)/g,' ');
  s=s.replace(/https?:\/\/\S+/gi,' ');
  s=s.replace(/(^|\n)\s{0,3}#{1,6}\s*/g,'$1');
  s=s.replace(/\*\*([^*]+)\*\*/g,'$1').replace(/__([^_]+)__/g,'$1');
  s=s.replace(/\*([^*]+)\*/g,'$1').replace(/_([^_]+)_/g,'$1');
  s=s.replace(/(^|\n)\s*[-*•·▪◦]\s+/g,'$1');
  s=s.replace(/(^|\s)[•▪◦·](?=\s|$)/g,'$1');
  s=s.replace(/[→←⇒⇐↔↕]/g,' ');
  s=s.replace(/[😀-🙏🌀-🫿☀-⛿]/gu,' ');
  s=s.replace(/\s*[:;|/\\]+\s*/g,' ');
  s=s.replace(/\s*[-–—]+\s*/g,' ');
  s=s.replace(/\s*[+×=]+\s*/g,' ');
  s=s.replace(/\s{2,}/g,' ').trim();
  return s;
}
function speakAiText(text,button){
  if(!('speechSynthesis' in window)||typeof SpeechSynthesisUtterance==='undefined')return;
  if(activeSpeechButton===button){stopAiSpeech();return;}
  stopAiSpeech();
  const spoken=cleanAiSpeechText(text);
  if(!spoken)return;
  const u=new SpeechSynthesisUtterance(spoken);
  u.lang='fr-FR';u.rate=1;u.pitch=1;u.volume=1;
  const voices=window.speechSynthesis.getVoices?window.speechSynthesis.getVoices():[];
  const sage=voices.find(v=>/\bsage\b/i.test(String(v.name||'')));
  const french=voices.find(v=>/^fr(-|_)/i.test(String(v.lang||''))||/french|français/i.test(String(v.name||'')));
  if(sage)u.voice=sage;else if(french)u.voice=french;
  u.onstart=()=>{activeSpeechButton=button;button.textContent='⏹';button.classList.add('active');button.title='Arrêter la lecture';};
  u.onend=()=>{if(activeSpeechButton===button){button.textContent='🔊';button.classList.remove('active');button.title='Lire la réponse';activeSpeechButton=null;}};
  u.onerror=u.onend;
  window.speechSynthesis.speak(u);
}
  function setLiveProcessing(html,show=true){const el=document.getElementById('tgAiLive');if(el){el.innerHTML=html||'';el.hidden=!show;}}
  function revealSuggestions(){const c=document.getElementById('tgAiChips'),b=document.getElementById('tgAiSuggestionsToggle');if(c)c.style.display='flex';if(b)b.style.display='none';}

  function renderHistory(){
    const p=document.getElementById('tgAiHistoryPanel');if(!p)return;
    const l=p.querySelector('#tgAiHistoryList'), sorted=[...aiChats].sort((a,b)=>(b.updatedAt||0)-(a.updatedAt||0));
    l.innerHTML=sorted.length?sorted.map(c=>`<div class="tg-ai-history-row ${c.id===activeChatId?'active':''}" data-chat-id="${esc(c.id)}"><div class="tg-ai-history-main"><div class="tg-ai-history-name">${esc(c.title||'Nouveau chat')}</div><div class="tg-ai-history-date">${esc(fmtChatDate(c.updatedAt))} · ${(c.messages||[]).length} message${(c.messages||[]).length>1?'s':''}</div></div></div>`).join(''):'<div class="tg-ai-history-empty">Aucune conversation enregistrée.</div>';
    l.querySelectorAll('[data-chat-id]').forEach(r=>r.onclick=()=>{activeChatId=r.dataset.chatId;pendingActions=null;persistChats();renderAi(true);});
  }

  function renderPending(){
    if(!pendingActions?.length)return '';
    return `<div class="tg-ai-action" id="tgAiPendingAction"><div class="tg-ai-action-title">Confirmation requise</div><div class="tg-ai-action-list">${pendingActions.map(a=>`<div class="tg-ai-action-item"><strong>${esc(actionTitle(a))}</strong><span>${esc(a.summary||describeAction(a))}</span></div>`).join('')}</div><div class="tg-ai-action-actions"><button type="button" data-ai-action="cancel">Annuler</button><button type="button" class="primary" data-ai-action="confirm">Confirmer</button></div></div>`;
  }
  function actionTitle(a){
    const n=a.product_name||a.name||a.day_label||a.network||a.domain||'';
    const map={create_product:'Ajouter un produit',update_product:'Modifier un produit',delete_product:'Supprimer un produit',adjust_stock:'Modifier le stock',restock_product:'Réapprovisionner un produit',update_variants:'Modifier les variantes',remove_gallery_photo:'Supprimer une photo produit',update_hours:'Modifier les horaires',update_delivery_settings:'Modifier la livraison',create_delivery_zone:'Ajouter une zone de livraison',update_delivery_zone:'Modifier une zone de livraison',remove_delivery_zone:'Supprimer une zone de livraison',update_restaurant_settings:'Modifier les informations du restaurant',update_branding:'Modifier la présentation du site',clear_logo:'Supprimer le logo',clear_cover:'Supprimer la couverture',update_payment_toggles:'Modifier les moyens de paiement',update_social:'Modifier un réseau social',remove_social:'Supprimer un réseau social',update_map:'Modifier Google Maps',update_notifications:'Modifier les notifications',publish_site:'Modifier la publication du site',set_ai_enabled:'Modifier l’assistant IA',share_qr:'Partager le QR code',update_category:'Modifier une catégorie',create_category:'Ajouter une catégorie',delete_category:'Supprimer une catégorie',update_staff:'Modifier le personnel',create_staff:'Ajouter un membre du personnel',delete_staff:'Supprimer un membre du personnel',invite_staff:'Inviter un membre du personnel',resend_staff_invite:'Renvoyer l’invitation',cancel_staff_invite:'Annuler l’invitation',deactivate_staff:'Désactiver un membre du personnel',update_order_status:'Modifier le statut d’une commande',update_gallery:'Modifier les photos du site',delete_review:'Supprimer un avis',request_notification_email:'Demander la vérification de l’email',verify_notification_email:'Vérifier l’email',search_domain:'Rechercher un domaine',purchase_domain:'Acheter un domaine',renew_domain:'Renouveler le domaine',start_subscription_checkout:'Démarrer l’abonnement',cancel_subscription:'Annuler l’abonnement',reactivate_subscription:'Réactiver l’abonnement'};
    return `${map[a.type]||'Modification'}${n?` — ${n}`:''}`;
  }
  function describeAction(a){return a.summary||'';}


  function formatAiDateTime(v){const d=new Date(v||'');return Number.isNaN(d.getTime())?'':d.toLocaleString('fr-FR',{dateStyle:'long',timeStyle:'short'});}
  function renderDomainUi(meta){
    const rows=Array.isArray(meta?.domain)?meta.domain:[];if(!rows.length)return '';
    return `<div class="tg-ai-entity-card"><div class="tg-ai-entity-name">Résultats de domaine</div><div class="tg-ai-entity-list">${rows.map((r,i)=>{const domain=String(r?.domain||r?.name||r?.fqdn||'');const available=r?.available===false?'Indisponible':(r?.available===true?'Disponible':String(r?.status||'').toLowerCase()==='available'?'Disponible':'');const price=r?.customer_price_xof??r?.client_price_xof??r?.client_price??r?.price_client??r?.customer_price??r?.price??r?.amount??null;return `<div class="tg-ai-entity-row"><div><strong>${esc(domain)}</strong><div class="tg-ai-entity-sub">${esc(available)}${price!=null?` · ${esc(fmt(price))}`:''}</div></div></div>`}).join('')}</div></div>`;
  }

  function renderCustomerUi(meta,index){
    const c=meta?.customer;if(!c)return '';
    if(c.matches?.length>1)return `<div class="tg-ai-entity-card"><div class="tg-ai-entity-name">${esc(c.matchCount||c.matches.length)} client${(c.matchCount||c.matches.length)>1?'s':''} correspondant${(c.matchCount||c.matches.length)>1?'s':''}</div><div class="tg-ai-entity-sub">Sélectionnez le client à consulter.</div><div class="tg-ai-entity-list">${c.matches.map((m)=>`<div class="tg-ai-entity-row"><div><strong>${esc(m.name||'Client')}</strong><div class="tg-ai-entity-sub">${m.phone?`Téléphone : ${esc(m.phone)}`:''}${m.lastOrderNum?`${m.phone?' · ':''}Dernière commande : #${esc(m.lastOrderNum)}`:''}${m.lastOrderAt?`${m.phone||m.lastOrderNum?' · ':''}${esc(formatAiDateTime(m.lastOrderAt))}`:''}</div></div><button type="button" data-ai-customer-select="${esc(String(m.phone||''))}" data-ai-customer-name="${esc(String(m.name||''))}" data-ai-customer-order="${esc(String(m.lastOrderNum||m.firstOrderNum||''))}" data-ai-customer-index="${index}">Voir les détails</button></div>`).join('')}</div></div>`;
    const p=c.profile;
    if(!p)return `<div class="tg-ai-entity-card"><div class="tg-ai-entity-name">${esc(c.name||'Client')}</div><div class="tg-ai-entity-sub">${esc(c.message||'Client retrouvé dans les données disponibles.')}</div><button type="button" data-ai-customer-detail="${esc(String(c.phone||''))}" data-ai-customer-name="${esc(String(c.name||''))}" data-ai-customer-order="${esc(String(c.order_num||''))}" data-ai-customer-index="${index}">Voir les détails</button></div>`;
    const orders=Array.isArray(p.orders)?p.orders:[], last=orders[0]||p.last_order||null;
    if(!orders.length)return `<div class="tg-ai-entity-card"><div class="tg-ai-entity-name">${esc(p.name||c.name||'Client')}</div><div class="tg-ai-entity-stats"><span>Total des commandes : <b>${Number(p.total_orders||0)}</b></span><span>Total dépensé : <b>${esc(fmt(p.total_spent||0))}</b></span></div>${p.cancelled_orders?`<div class="tg-ai-entity-sub">Commandes annulées : ${Number(p.cancelled_orders)}</div>`:''}<div class="tg-ai-entity-sub">${p.last_order_at?`Dernière commande : ${esc(formatAiDateTime(p.last_order_at))}${p.last_order_num?` · #${esc(p.last_order_num)}`:''}`:'Aucune commande disponible.'}</div>${p.phone?`<div class="tg-ai-entity-sub">Téléphone : ${esc(p.phone)}</div>`:''}<button type="button" data-ai-customer-detail="${esc(String(p.phone||c.phone||''))}" data-ai-customer-name="${esc(String(p.name||c.name||''))}" data-ai-customer-order="${esc(String(p.last_order_num||''))}" data-ai-customer-index="${index}">Voir les détails</button></div>`;
    const formatOrder=(o)=>{
      const items=(Array.isArray(o?.items)?o.items:[]).map(it=>`${Number(it?.qty||0)} × ${String(it?.name||'Produit')}${it?.variant?` (${String(it.variant)})`:''} — ${fmt(it?.price||0)}`).join('<br>');
      return `<div class="tg-ai-order-row"><div><strong>Commande #${esc(o?.num||'')}</strong><div class="tg-ai-entity-sub">${esc(formatAiDateTime(o?.createdAt))} · ${esc(fmt(o?.total||0))}</div><div class="tg-ai-entity-sub">${esc(o?.type||o?.orderType||o?.deliveryMode||'')}${o?.table?` · Table ${esc(o.table)}`:''}${o?.pay?` · ${esc(o.pay)}`:''}${o?.status?` · ${esc(o.status)}`:''}</div>${o?.address?`<div class="tg-ai-entity-sub">Adresse : ${esc(o.address)}</div>`:''}${o?.notes?`<div class="tg-ai-entity-sub">Notes : ${esc(o.notes)}</div>`:''}${items?`<div class="tg-ai-entity-sub" style="margin-top:5px;">${items}</div>`:''}<div class="tg-ai-entity-sub">Sous-total : ${esc(fmt(o?.subtotal||0))} · Livraison : ${esc(fmt(o?.deliveryFee||0))} · Total : ${esc(fmt(o?.total||0))}</div></div><button type="button" data-ai-order-num="${esc(String(o?.num||''))}">Voir la commande</button></div>`;
    };
    const rows=orders.map(formatOrder).join('');
    return `<div class="tg-ai-entity-card"><div class="tg-ai-entity-name">${esc(p.name||c.name||'Client')}</div><div class="tg-ai-entity-stats"><span>Total des commandes : <b>${Number(p.total_orders||0)}</b></span><span>Total dépensé : <b>${esc(fmt(p.total_spent||0))}</b></span></div>${p.cancelled_orders?`<div class="tg-ai-entity-sub">Commandes annulées : ${Number(p.cancelled_orders)}</div>`:''}<div class="tg-ai-entity-sub">${p.first_order_at?`Première commande : ${esc(formatAiDateTime(p.first_order_at))}`:'Première commande non disponible.'}${p.last_order_at?` · Dernière commande : ${esc(formatAiDateTime(p.last_order_at))}${last?.num?` · #${esc(last.num)}`:''}`:''}</div>${p.phone?`<div class="tg-ai-entity-sub">Téléphone : ${esc(p.phone)}</div>`:''}<div class="tg-ai-entity-sub" style="margin-top:8px;"><strong>Historique réel</strong></div><div class="tg-ai-entity-list">${rows}</div></div>`;
  }
  function toggleCustomerOrders(button){
    const card=button?.closest('.tg-ai-entity-card');const panel=card?.querySelector('[data-ai-orders-list]');if(!panel)return;panel.hidden=!panel.hidden;button.textContent=panel.hidden?'Voir les commandes':'Masquer les commandes';
  }


  function renderAi(keepBottom=true){
    if(!aiOpen||!enabled())return;
    const c=ensureChat(), old=document.getElementById('tgAiPanel');
    const panel=old||document.createElement('section');panel.id='tgAiPanel';panel.className='tg-ai-panel';
    const showSuggestions=(c.messages||[]).filter(m=>m.role==='user').length===0;
    panel.innerHTML=`<div class="tg-ai-head"><div class="tg-ai-title"><span class="spark">${aiSvg()}</span><div><div class="tg-ai-title-main">Votre assistante</div><div class="tg-ai-title-sub">${esc(c.title||'Nouveau chat')}</div></div></div><div class="tg-ai-head-actions"><button class="tg-ai-icon-btn" id="tgAiNewChat" type="button" title="Nouveau chat">＋</button><button class="tg-ai-icon-btn" id="tgAiHistory" type="button" title="Historique">☰</button><button class="tg-ai-icon-btn" id="tgAiClose" type="button" title="Fermer">×</button></div></div><div class="tg-ai-body"><div class="tg-ai-messages" id="tgAiMessages"></div><div id="tgAiLive" class="tg-ai-live" hidden></div>${renderPending()}<button class="tg-ai-suggestions-toggle" id="tgAiSuggestionsToggle" type="button" ${showSuggestions?'style="display:none"':''}>✦ Suggestions</button><div class="tg-ai-chips" id="tgAiChips" style="${showSuggestions?'':'display:none'}"><button class="tg-ai-chip" data-q="Combien ai-je vendu aujourd’hui ?">Ventes aujourd’hui</button><button class="tg-ai-chip" data-q="Quel est mon chiffre d’affaires ce mois-ci ?">CA du mois</button><button class="tg-ai-chip" data-q="Quels sont mes produits les plus vendus ?">Produits les plus vendus</button><button class="tg-ai-chip" data-q="Quels produits sont en rupture ou sous le seuil ?">Stock à réapprovisionner</button><button class="tg-ai-chip" data-q="Combien de temps me reste-t-il sur mon abonnement ?">Abonnement restant</button><button class="tg-ai-chip" data-q="Donne-moi des conseils concrets et personnalisés pour augmenter mes ventes.">Conseils pour augmenter mes ventes</button></div><form class="tg-ai-form" id="tgAiForm"><input id="tgAiInput" class="tg-ai-input" autocomplete="off" placeholder="Posez votre question…" aria-label="Question à votre assistante"><button class="tg-ai-mic" id="tgAiMic" type="button" aria-label="Parler" title="Parler et ajouter le texte sans effacer votre saisie">🎙</button><button class="tg-ai-send" id="tgAiSend" type="submit" aria-label="Envoyer">➤</button></form><div id="tgAiStatus" class="tg-ai-status" hidden></div><div class="tg-ai-history-panel" id="tgAiHistoryPanel"><div class="tg-ai-history-head"><div class="tg-ai-history-title">Conversations</div><button class="tg-ai-history-new" id="tgAiHistoryNew" type="button">＋</button></div><div class="tg-ai-history-list" id="tgAiHistoryList"></div></div></div>`;
    if(!old)document.body.appendChild(panel);
    const list=panel.querySelector('#tgAiMessages');for(let idx=0;idx<(c.messages||[]).length;idx++){const m=c.messages[idx];if(m.role==='assistant'){const w=document.createElement('div');w.className='tg-ai-msg-wrap';const d=document.createElement('div');d.className='tg-ai-msg ai';d.textContent=m.text;w.appendChild(d);if(m.meta?.customer){const u=document.createElement('div');u.innerHTML=renderCustomerUi(m.meta,m.meta.message_index??idx);const card=u.firstElementChild;if(card){w.appendChild(card);}}if(Array.isArray(m.meta?.domain)&&m.meta.domain.length){const u=document.createElement('div');u.innerHTML=renderDomainUi(m.meta);const card=u.firstElementChild;if(card){w.appendChild(card);}}const b=document.createElement('button');b.type='button';b.className='tg-ai-read';b.dataset.aiReadIndex=String(idx);b.title='Lire la réponse';b.setAttribute('aria-label','Lire la réponse');b.textContent='🔊';w.appendChild(b);list.appendChild(w);}else{const d=document.createElement('div');d.className='tg-ai-msg user';d.textContent=m.text;list.appendChild(d);}}
    panel.querySelector('#tgAiClose').onclick=closeAi;
    panel.querySelector('#tgAiNewChat').onclick=()=>{newChat();renderAi(true);};
    panel.querySelector('#tgAiHistory').onclick=()=>{const hp=panel.querySelector('#tgAiHistoryPanel');hp.classList.add('open');renderHistory();};
    panel.querySelector('#tgAiHistoryNew').onclick=()=>{newChat();panel.querySelector('#tgAiHistoryPanel').classList.remove('open');renderAi(true);};
    panel.querySelector('#tgAiForm').onsubmit=sendAi;
    panel.querySelector('#tgAiMic').onclick=toggleMic;panel.querySelector('#tgAiSuggestionsToggle').onclick=revealSuggestions;panel.querySelectorAll('[data-ai-read-index]').forEach(b=>b.onclick=()=>{const m=ensureChat().messages[Number(b.dataset.aiReadIndex)];if(m?.role==='assistant')speakAiText(m.text,b);});
    panel.querySelectorAll('.tg-ai-chip').forEach(b=>b.onclick=()=>{panel.querySelector('#tgAiInput').value=b.dataset.q||'';panel.querySelector('#tgAiInput').focus();});
    panel.querySelector('[data-ai-action="cancel"]')?.addEventListener('click',()=>{pendingActions=null;renderAi(true);});
    panel.querySelector('[data-ai-action="confirm"]')?.addEventListener('click',confirmActions);
    panel.querySelectorAll('[data-ai-customer-detail]').forEach(b=>b.onclick=()=>openCustomerDetailFromAssistant(String(b.dataset.aiCustomerName||''),String(b.dataset.aiCustomerDetail||''),String(b.dataset.aiCustomerOrder||''),Number(b.dataset.aiCustomerIndex||0)));
    panel.querySelectorAll('[data-ai-customer-select]').forEach(b=>b.onclick=()=>openCustomerDetailFromAssistant(String(b.dataset.aiCustomerName||''),String(b.dataset.aiCustomerSelect||''),String(b.dataset.aiCustomerOrder||''),Number(b.dataset.aiCustomerIndex||0)));
    panel.querySelectorAll('[data-ai-show-orders]').forEach(b=>b.onclick=()=>toggleCustomerOrders(b));
    panel.querySelectorAll('[data-ai-order-num]').forEach(b=>b.onclick=()=>openOrderDetailByNum(String(b.dataset.aiOrderNum||'')));

    const f=document.getElementById('tgAiFloating');if(f)f.setAttribute('aria-expanded','true');
    if(keepBottom)scrollBottom();
  }

  function normalizeAction(a){
    if(!a||typeof a!=='object')return null;const type=String(a.type||'').trim();if(!type)return null;const common={type,summary:String(a.summary||'').trim()};if(!common.summary)return null;
    const boolish=(v,fallback)=>{if(v==null)return fallback;if(typeof v==='boolean')return v;if(typeof v==='number')return v!==0;const x=String(v).trim().toLowerCase();if(['true','1','oui','yes','on'].includes(x))return true;if(['false','0','non','no','off'].includes(x))return false;return fallback;};
    const boolOrNull=v=>v==null?null:boolish(v,false);
    const numOrNull=v=>{if(v==null||String(v).trim()==='')return null;const n=Number(v);return Number.isFinite(n)?n:null;};
    if(type==='create_product')return {...common,source_template:String(a.source_template||''),template_snapshot:a.template_snapshot||null,name:String(a.name||''),description:a.description==null?'':String(a.description),price:Number(a.price),category:String(a.category||''),category_label:String(a.category_label||''),prep:Number(a.prep??15),stock:Number(a.stock),threshold:Number(a.threshold??5),active:boolish(a.active,true),available:boolish(a.available,true),variants:Array.isArray(a.variants)?a.variants:[],variants_required:boolish(a.variants_required,false),photo_data_url:a.photo_data_url||null,gallery_photos:Array.isArray(a.gallery_photos)?a.gallery_photos:[]};
    if(type==='update_product')return {...common,product_id:String(a.product_id||''),product_name:String(a.product_name||a.name||''),changes:{name:a.changes?.name==null?null:String(a.changes.name),description:a.changes?.description==null?null:String(a.changes.description),price:numOrNull(a.changes?.price),category:a.changes?.category==null?null:String(a.changes.category),prep:numOrNull(a.changes?.prep),active:boolOrNull(a.changes?.active),available:boolOrNull(a.changes?.available),stock:numOrNull(a.changes?.stock),threshold:numOrNull(a.changes?.threshold),variants:Array.isArray(a.changes?.variants)?a.changes.variants:null,variants_required:boolOrNull(a.changes?.variants_required),photo_data_url:a.changes?.photo_data_url||null,gallery_photos:Array.isArray(a.changes?.gallery_photos)?a.changes.gallery_photos:null}};
    if(type==='delete_product')return {...common,product_id:String(a.product_id||''),product_name:String(a.product_name||'')};
    if(type==='adjust_stock'||type==='restock_product')return {...common,product_id:String(a.product_id||''),product_name:String(a.product_name||a.name||''),quantity:Number(a.quantity??a.amount??a.delta),mode:String(a.mode||'add').toLowerCase()==='set'?'set':'add'};
    if(type==='update_variants')return {...common,product_id:String(a.product_id||''),product_name:String(a.product_name||''),operation:['add','update','remove','replace'].includes(String(a.operation||'add').toLowerCase())?String(a.operation||'add').toLowerCase():'add',variants:Array.isArray(a.variants)?a.variants:[],variants_required:boolOrNull(a.variants_required)};
    if(type==='remove_gallery_photo')return {...common,product_id:String(a.product_id||''),product_name:String(a.product_name||''),index:a.index==null?null:Number(a.index),photo:a.photo==null?null:String(a.photo)};
    if(type==='update_hours')return {...common,day_index:Number(a.day_index),day_label:String(a.day_label||''),open:boolish(a.open,false),from:String(a.from||''),to:String(a.to||'')};
    if(type==='update_delivery_settings')return {...common,enabled:boolOrNull(a.enabled),fee:numOrNull(a.fee),min:numOrNull(a.min),own_enabled:boolOrNull(a.own_enabled),own_cash_on_delivery:boolOrNull(a.own_cash_on_delivery),express_enabled:boolOrNull(a.express_enabled),express_fee:numOrNull(a.express_fee)};
    if(type==='create_delivery_zone')return {...common,name:String(a.name||''),fee:numOrNull(a.fee)??0,enabled:boolish(a.enabled,true)};
    if(type==='update_delivery_zone')return {...common,zone_id:String(a.zone_id||''),name:a.name==null?null:String(a.name),fee:numOrNull(a.fee),enabled:boolOrNull(a.enabled)};
    if(type==='remove_delivery_zone')return {...common,zone_id:String(a.zone_id||'')};
    if(type==='update_restaurant_settings')return {...common,name:a.name==null?null:String(a.name),type_name:a.type_name==null?null:String(a.type_name),city:a.city==null?null:String(a.city),phone:a.phone==null?null:String(a.phone),address:a.address==null?null:String(a.address),hero_title:a.hero_title==null?null:String(a.hero_title),hero_subtitle:a.hero_subtitle==null?null:String(a.hero_subtitle),order_notification_email:a.order_notification_email==null?null:String(a.order_notification_email)};
    if(type==='update_branding')return {...common,name:a.name==null?null:String(a.name),hero_title:a.hero_title==null?null:String(a.hero_title),hero_subtitle:a.hero_subtitle==null?null:String(a.hero_subtitle),logo_data_url:a.logo_data_url||null,cover_data_url:a.cover_data_url||null,primary_color:a.primary_color==null?null:String(a.primary_color),secondary_color:a.secondary_color==null?null:String(a.secondary_color),text_color:a.text_color==null?null:String(a.text_color)};
    if(type==='clear_logo'||type==='clear_cover'||type==='share_qr'||type==='cancel_subscription'||type==='reactivate_subscription')return {...common};
    if(type==='update_payment_toggles')return {...common,toggles:a.toggles&&typeof a.toggles==='object'?a.toggles:{}};
    if(type==='update_social')return {...common,network:String(a.network||'').toLowerCase(),enabled:boolOrNull(a.enabled),value:a.value==null?null:String(a.value)};
    if(type==='remove_social')return {...common,network:String(a.network||'').toLowerCase()};
    if(type==='update_map')return {...common,show_map:boolOrNull(a.show_map),maps_link:a.maps_link==null?null:String(a.maps_link)};
    if(type==='update_notifications')return {...common,enabled:boolish(a.enabled,false)};
    if(type==='publish_site')return {...common,published:boolish(a.published,false)};
    if(type==='set_ai_enabled')return {...common,enabled:boolish(a.enabled,false)};
    if(type==='update_category')return {...common,category_key:String(a.category_key||''),label:a.label==null?null:String(a.label),visible_on_home:boolOrNull(a.visible_on_home),sort_order:numOrNull(a.sort_order)};
    if(type==='create_category')return {...common,key:String(a.key||''),label:String(a.label||''),visible_on_home:a.visible_on_home!==false,sort_order:a.sort_order==null?0:Number(a.sort_order)};
    if(type==='delete_category')return {...common,category_key:String(a.category_key||''),category_label:String(a.category_label||'')};
    if(type==='update_staff')return {...common,staff_id:String(a.staff_id||''),name:a.name==null?null:String(a.name),role:a.role==null?null:String(a.role),status:a.status==null?null:String(a.status),permissions:Array.isArray(a.permissions)?a.permissions:null};
    if(type==='create_staff')return {...common,name:String(a.name||''),email:String(a.email||''),role:a.role==null?null:String(a.role),status:a.status==null?null:String(a.status),permissions:Array.isArray(a.permissions)?a.permissions:[]};
    if(type==='delete_staff')return {...common,staff_id:String(a.staff_id||''),staff_name:String(a.staff_name||a.name||'')};
    if(type==='invite_staff')return {...common,name:String(a.name||''),email:String(a.email||''),role:a.role==null?null:String(a.role),permissions:Array.isArray(a.permissions)?a.permissions:[]};
    if(type==='resend_staff_invite')return {...common,staff_id:String(a.staff_id||'')};
    if(type==='cancel_staff_invite'||type==='deactivate_staff')return {...common,staff_id:String(a.staff_id||'')};
    if(type==='update_order_status')return {...common,order_id:String(a.order_id||''),order_num:String(a.order_num||''),status:String(a.status||'')};
    if(type==='update_gallery')return {...common,photos:Array.isArray(a.photos)?a.photos.filter(Boolean):[],mode:String(a.mode||'replace').toLowerCase()};
    if(type==='delete_review')return {...common,review_id:String(a.review_id||'')};
    if(type==='request_notification_email')return {...common,email:String(a.email||'')};
    if(type==='verify_notification_email')return {...common,code:String(a.code||'')};
    if(type==='search_domain')return {...common,query:String(a.query||a.domain||''),batch:a.batch==null?0:Number(a.batch),tlds:Array.isArray(a.tlds)?a.tlds.map(String):[]};
    if(type==='purchase_domain')return {...common,domain:String(a.domain||''),kind:String(a.kind||'paid'),customer_price_xof:a.customer_price_xof==null?null:Number(a.customer_price_xof)};
    if(type==='renew_domain')return {...common,domain:String(a.domain||'')};
    if(type==='start_subscription_checkout')return {...common,plan:String(a.plan||''),billing_cycle:String(a.billing_cycle||a.cycle||'')};
    return null;
  }
  function enrichActions(actions){
    const out=[];
    for(const raw of Array.isArray(actions)?actions:[]){const a=normalizeAction(raw);if(!a)continue;
      if(a.type==='create_product'){
        const tpl=LIBRARY_ITEMS.find(x=>String(x.name).trim().toLowerCase()===a.source_template.trim().toLowerCase());if(!tpl)continue;
        a.template_snapshot={name:tpl.name,description:tpl.desc||'',price:Number(tpl.price||0),category:String(tpl.cat||''),category_label:String(catsState?.[tpl.cat]||tpl.cat||''),prep:Number(tpl.prep||15),photo:String(tpl.photo||'')};
        if(!Number.isFinite(a.price)||!Number.isFinite(a.stock)||a.price<0||a.stock<0)continue;
        a.name=tpl.name;a.description=tpl.desc||a.description;a.category=tpl.cat;a.category_label=catsState?.[tpl.cat]||tpl.cat||'';a.prep=Number(tpl.prep||15);
      }
      out.push(a);
    }
    return out;
  }

  function localActionFallback(text){
    const q=String(text||'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/\s+/g,' ').trim();const actions=[];
    const products=Array.isArray(PRODUCTS)?PRODUCTS:[], libs=Array.isArray(LIBRARY_ITEMS)?LIBRARY_ITEMS:[];
    const findByName=(list)=>list.map(p=>({p,n:String(p?.name||'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'')})).filter(x=>x.n&&q.includes(x.n)).sort((a,b)=>b.n.length-a.n.length)[0]?.p;
    const product=findByName(products), library=findByName(libs);
    const prior=(c=>{try{const chat=ensureChat();return (chat.messages||[]).slice(-12).map(m=>String(m.text||'')).join(' ')}catch(e){return ''}})(), priorNorm=prior.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'');
    const libraryFromHistory=library||libs.map(p=>({p,n:String(p?.name||'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'')})).filter(x=>x.n&&priorNorm.includes(x.n)).sort((a,b)=>b.n.length-a.n.length)[0]?.p;
    const price=(()=>{const m=q.match(/(?:prix|a|à|pour|tarif|frais)\D{0,35}(\d{2,7})\s*(?:fcfa|f|francs?)?/);return m?Number(m[1]):null})(), stock=(()=>{const m=q.match(/(?:stock|stocks|quantite|quantité|nombre)\D{0,25}(\d{1,6})/);return m?Number(m[1]):null})(), shortNums=[...q.matchAll(/\b(\d{1,8})\b/g)].map(m=>Number(m[1])).filter(Number.isFinite), fallbackPrice=price!=null?price:shortNums.find(n=>n>=100), fallbackStock=stock!=null?stock:shortNums.find(n=>n<100);
    if(libraryFromHistory&&/(ajouter|ajoute|creer|créer).*produit|ajoute|ajouter/.test(priorNorm+' '+q)&&fallbackPrice!=null&&fallbackStock!=null)actions.push({type:'create_product',summary:`Ajouter ${libraryFromHistory.name} à ${fallbackPrice.toLocaleString('fr-FR')} FCFA avec ${fallbackStock} en stock.`,source_template:libraryFromHistory.name,name:libraryFromHistory.name,description:libraryFromHistory.desc||'',price:fallbackPrice,stock:fallbackStock,category:libraryFromHistory.cat,category_label:catsState?.[libraryFromHistory.cat]||libraryFromHistory.cat,prep:Number(libraryFromHistory.prep||15),threshold:5,active:true,available:true,variants:[],variants_required:false});
    if(product&&price!=null&&/prix/.test(q)&&/(modifier|changer|mettre|passer|fixer|augmenter|baisser)/.test(q))actions.push({type:'update_product',summary:`Modifier le prix de ${product.name} à ${price.toLocaleString('fr-FR')} FCFA.`,product_id:String(product.id||''),product_name:product.name,changes:{price}});
    if(product&&stock!=null&&/(stock|quantite|quantité)/.test(q)&&/(modifier|changer|mettre|passer|fixer)/.test(q))actions.push({type:'update_product',summary:`Modifier le stock de ${product.name} à ${stock}.`,product_id:String(product.id||''),product_name:product.name,changes:{stock}});
    const days=[['lundi',0],['mardi',1],['mercredi',2],['jeudi',3],['vendredi',4],['samedi',5],['dimanche',6]],mentionedDays=/(tous les jours|toute la semaine)/.test(q)?days:days.filter(([d])=>q.includes(d));
    const tm=q.match(/(?:de|a|à)?\s*(\d{1,2})\s*h?\s*(\d{0,2})?\s*(?:a|à|jusqua|jusqu'a|au|et|-)\s*(\d{1,2})\s*h?\s*(\d{0,2})?/);
    if(mentionedDays.length&&/(horaire|heure|ouvre|ouvert|ferme|fermer|activer|désactiver|desactiver)/.test(q)&&tm){const f=`${String(tm[1]).padStart(2,'0')}:${String(tm[2]||'0').padStart(2,'0')}`,t=`${String(tm[3]).padStart(2,'0')}:${String(tm[4]||'0').padStart(2,'0')}`;mentionedDays.forEach(([label,index])=>actions.push({type:'update_hours',summary:`Mettre ${label} de ${f} à ${t}.`,day_index:index,day_label:label,open:true,from:f,to:t}));}
    if(mentionedDays.length&&/(desactiver|désactiver|fermer|ferme|fermé|arreter|arrêter|ferme ce jour)/.test(q)&&!tm)mentionedDays.forEach(([label,index])=>actions.push({type:'update_hours',summary:`Désactiver les horaires du ${label}.`,day_index:index,day_label:label,open:false,from:'',to:''}));
    if(mentionedDays.length&&/(ajouter|prolonger|plus d'heure|une heure de plus|une heure supplementaire|une heure supplémentaire|ajoute une heure)/.test(q))mentionedDays.forEach(([label,index])=>{const h=RESTAURANT?.hours?.[index]||{},end=String(h.to||''),mm=end.match(/^(\d{2}):(\d{2})$/);if(mm){let mins=Math.min(23*60+59,Number(mm[1])*60+Number(mm[2])+60);const t=`${String(Math.floor(mins/60)).padStart(2,'0')}:${String(mins%60).padStart(2,'0')}`;actions.push({type:'update_hours',summary:`Prolonger ${label} d'une heure, jusqu'à ${t}.`,day_index:index,day_label:label,open:true,from:String(h.from||'11:00'),to:t});}});
    const zones=Array.isArray(RESTAURANT?.delivery?.zones)?RESTAURANT.delivery.zones:[],zone=zones.map(z=>({z,n:String(z?.name||'').toLowerCase()})).filter(x=>x.n&&q.includes(x.n)).sort((a,b)=>b.n.length-a.n.length)[0]?.z,zfee=q.match(/(?:prix|frais|tarif)\D{0,25}(\d{2,7})/);if(zone&&zfee&&/(modifier|changer|mettre|fixer)/.test(q)&&/zone|livraison/.test(q))actions.push({type:'update_delivery_zone',summary:`Modifier ${zone.name} à ${Number(zfee[1]).toLocaleString('fr-FR')} FCFA.`,zone_id:String(zone.id),name:zone.name,fee:Number(zfee[1])});
    return actions;
  }


  function normalizeAiName(v){return String(v||'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/^[\s.,!?;:]+|[\s.,!?;:]+$/g,'').replace(/\s+/g,' ').trim();}
  function customerMatchesLocal(query){
    const q=normalizeAiName(query), orders=Array.isArray(DEMO_ORDERS)?DEMO_ORDERS:[], grouped=new Map();
    for(const o of orders){const name=normalizeAiName(o?.client);if(!name||q!==name)continue;const key=String(o?.phone||name);if(!grouped.has(key))grouped.set(key,{key,name:String(o?.client||''),phone:String(o?.phone||''),firstOrderNum:String(o?.num||''),lastOrderAt:String(o?.createdAt||''),lastOrderNum:String(o?.num||''),orders:0,spent:0});const c=grouped.get(key);if(o?.status!=='cancelled'){c.orders++;c.spent+=Number(o?.total||0);}if(String(o?.createdAt||'')>String(c.lastOrderAt||'')){c.lastOrderAt=String(o?.createdAt||'');c.lastOrderNum=String(o?.num||'');} }
    return [...grouped.values()].sort((a,b)=>b.orders-a.orders||b.spent-a.spent);
  }
  function likelyCustomerQuery(text){const q=normalizeAiName(text);return /\b(client|commande|command[eé]|achete|depense|depens[eé]|derniere|dernier|ses commandes|son historique|qui est|combien de fois|combien.*depens|a deja commande|a déjà commandé|il|lui|ses|sa derniere|sa dernière|elle etait|elle était)\b/.test(q)||customerMatchesLocal(text).length>0;}
  function prepareAiEntityContext(text,c){
    const e=chatEntity(c),matches=customerMatchesLocal(text);
    const out={customer:e.customer||null,domainResults:Array.isArray(e.domainResults)?e.domainResults:[],product:e.product||null,order:e.order||null};
    if(matches.length>0)out.customer_query=String(matches[0].name||text).trim();
    return out;
  }
  function domainSearchRequest(text){
    const q=normalizeAiName(text);
    const hasSearchVerb=/(cherche|recherche|trouve)/.test(q);
    const hasAvailabilityIntent=/disponib/.test(q);
    const hasAvailabilityTarget=/(\.com\b|\.sn\b|quel(?:s)? domaine|domaine .*pour|disponib.*pour)/.test(q);
    const hasDomainTarget=/(\bdomaine\b|\.com\b|\.sn\b|nom de domaine)/.test(q);
    if(!hasDomainTarget||(!hasSearchVerb&&!(hasAvailabilityIntent&&hasAvailabilityTarget)))return null;
    const tlds=[];
    if(/\.com\b|uniquement.*com|seulement.*com/.test(q))tlds.push('com');
    if(/\.sn\b|uniquement.*sn|seulement.*sn/.test(q))tlds.push('sn');
    let query=q.replace(/cherche[- ]moi|cherche|recherche|trouve|uniquement|seulement|les? disponibles?|disponibles?|un domaine pour mon restaurant|un domaine|des variantes?|seulement les?|uniquement les?/g,' ').replace(/\s+/g,' ').trim();
    if(!query)query=String(RESTAURANT?.name||RESTO_NAME||'restaurant');
    return {query,tlds};
  }

  async function callEdge(body){
    try{
      if(!supabaseClient?.functions?.invoke)return {success:false,answer:'Je souhaite vous apporter une réponse fiable. Pouvez-vous reformuler ou préciser votre demande ?',actions:[]};
      const {data,error}=await supabaseClient.functions.invoke('ai-agency',{body});
      if(data?.success===true)return data;
      // En exécution d'action, un échec doit rester un échec : il ne faut
      // jamais transformer un human_message d'erreur en success=true.
      if(body?.mode==='execute_action' || body?.mode==='set_ai_enabled'){
        return {success:false,error:data?.error||error?.message||'WRITE',human_message:String(data?.human_message||'La modification n’a pas pu être enregistrée.')};
      }
      if(data?.human_message)return {success:true,answer:String(data.human_message),actions:[],chat_title:'Votre assistante'};
      return {success:false,answer:'Je souhaite vous apporter une réponse fiable. Pouvez-vous reformuler ou préciser votre demande ?',actions:[],chat_title:'Votre assistante'};
    }catch(e){
      console.error('TerangaResto IA',e);
      if(body?.mode==='execute_action' || body?.mode==='set_ai_enabled') return {success:false,error:'ACCESS',human_message:'La modification n’a pas pu être enregistrée.'};
      return {success:false,answer:'Je souhaite vous apporter une réponse fiable. Pouvez-vous reformuler ou préciser votre demande ?',actions:[],chat_title:'Votre assistante'};
    }
  }
  async function ask(text){
    const c=ensureChat(), messages=(c.messages||[]).slice(-60).map(m=>({role:m.role==='assistant'?'assistant':'user',content:String(m.text||'')})), localContext=buildContext();
    const entity_context=prepareAiEntityContext(text,c);
    const domainReq=domainSearchRequest(text);
    let result;
    if(domainReq){
      result=await callEdge({mode:'domain_search',restaurant_id:String(RESTAURANT?.id||''),query:domainReq.query,tlds:domainReq.tlds,entity_context});
      if(Array.isArray(result?.domain_results))c.entity.domainResults=result.domain_results;
      if(result?.answer){return result;}
    }
    result=await callEdge({mode:'chat',question:text,message:text,restaurant_id:String(RESTAURANT?.id||''),restaurant_name:String(RESTAURANT?.name||RESTO_NAME||'TerangaResto'),user_id:String(currentUser?.id||''),messages,context:localContext,entity_context,conversation_title:c.title||''});
    const fallbackActions=localActionFallback(text);
    if((!Array.isArray(result.actions)||!result.actions.length)&&fallbackActions.length){result.actions=fallbackActions;result.answer='En résumé : j’ai compris votre demande et préparé les modifications correspondantes. Vérifiez-les puis confirmez pour les appliquer.';}
    if(result?.customer_card){const card=result.customer_card;if(card.profile){c.entity.customer={name:card.profile.name,phone:card.profile.phone||'',key:card.profile.phone||card.profile.last_order_num||card.profile.name};c.entity.order=Array.isArray(card.profile.orders)&&card.profile.orders.length?card.profile.orders[0]:(card.profile.last_order||{num:card.profile.last_order_num||'',createdAt:card.profile.last_order_at||''});}else if(card.matches?.length===1)c.entity.customer={name:card.matches[0].name,phone:card.matches[0].phone,key:card.matches[0].phone||card.matches[0].key};else if(card.matches?.length>1){c.entity.customer=null;c.entity.order=null;}persistChats();}
    if(!result.answer || /je n[’']ai pas cette information/i.test(String(result.answer))){const qn=text.toLowerCase();if(/augmenter|booster|vendre|clients|marketing|conseil/.test(qn))result.answer='En résumé : je peux vous conseiller sur vos ventes, vos produits, vos prix, votre livraison, votre menu et votre communication. Commencez par mettre en avant vos meilleures ventes, éviter les ruptures, proposer des formules simples et relancer vos clients avec des offres ciblées.';}
    return result;
  }

  function formatCustomerProfileText(p){
    const lines=[String(p?.name||'Client'),''];
    lines.push(`${Number(p?.total_orders||0)} commande${Number(p?.total_orders||0)>1?'s':''}`);
    lines.push(`${fmt(p?.total_spent||0)} dépensés`);
    if(Number(p?.cancelled_orders||0)>0)lines.push(`${Number(p.cancelled_orders)} commande(s) annulée(s)`);
    if(p?.first_order_at)lines.push(`Première commande : ${formatAiDateTime(p.first_order_at)}`);
    if(p?.last_order_at)lines.push(`Dernière commande : ${formatAiDateTime(p.last_order_at)}`);
    lines.push('');
    for(const o of (Array.isArray(p?.orders)?p.orders:[])){
      lines.push(`Commande #${String(o?.num||'')}`);
      if(o?.createdAt)lines.push(formatAiDateTime(o.createdAt));
      if(o?.type||o?.orderType||o?.deliveryMode)lines.push(`Type : ${String(o?.type||o?.orderType||o?.deliveryMode)}`);
      if(o?.pay)lines.push(`Paiement : ${String(o.pay)}`);
      if(o?.status)lines.push(`Statut : ${String(o.status)}`);
      if(o?.table)lines.push(`Table : ${String(o.table)}`);
      if(o?.address)lines.push(`Adresse : ${String(o.address)}`);
      if(o?.notes)lines.push(`Notes : ${String(o.notes)}`);
      const items=Array.isArray(o?.items)?o.items:[];
      if(items.length){lines.push('Produits :');for(const it of items)lines.push(`${Number(it?.qty||0)} × ${String(it?.name||'Produit')}${it?.variant?` (${String(it.variant)})`:''} — ${fmt(it?.price||0)}`);}
      lines.push(`Sous-total : ${fmt(o?.subtotal||0)}`);
      lines.push(`Livraison : ${fmt(o?.deliveryFee||0)}`);
      lines.push(`Total : ${fmt(o?.total||0)}`);
      lines.push('');
    }
    return lines.join('\n').trim();
  }

  async function openCustomerDetailFromAssistant(name,phone,orderNum,index){
    if(aiThinking)return;const c=ensureChat(),msgs=c.messages||[], target=Math.max(0,Math.min(index,msgs.length-1));
    try{
      const res=await callEdge({mode:'customer_detail',restaurant_id:String(RESTAURANT?.id||''),customer:{name,phone,order_num:orderNum}});
      if(res?.success!==true||!res.customer_profile){setStatus('Aucun détail client correspondant n’a été trouvé.',true);return;}
      const p=res.customer_profile,m=msgs[target];
      if(m){m.text=formatCustomerProfileText(p);m.meta={...(m.meta||{}),customer:{name:p.name,key:phone||orderNum||name,phone:p.phone||phone,profile:p}};}
      c.entity=chatEntity(c);c.entity.customer={name:p.name,phone:p.phone||phone,key:phone||orderNum||name};c.entity.order=Array.isArray(p.orders)&&p.orders.length?p.orders[0]:null;persistChats();renderAi(true);
    }catch(e){console.warn('Assistant customer detail',e);setStatus('Les détails du client n’ont pas pu être récupérés.',true);}
  }

  async function applyAction(a){
    const data=await callEdge({mode:'execute_action',restaurant_id:String(RESTAURANT?.id||''),action:a});
    return data;
  }
  function applyLocal(type,result){
    const d=result?.result||result?.data||result||{};
    const upsertProduct=row=>{if(!row?.id)return;const norm={id:String(row.id),name:String(row.name||''),desc:String(row.desc??row.description??''),price:Number(row.price||0),cat:String(row.cat??row.category??''),prep:Number(row.prep??15),active:row.active!==false,available:row.available!==false,stock:row.stock==null?null:Number(row.stock),threshold:row.threshold==null?null:Number(row.threshold),variants:Array.isArray(row.variants)?row.variants:[],variantsRequired:!!(row.variants_required??row.variantsRequired),photo:row.photo||null,photos:Array.isArray(row.gallery_photos)?row.gallery_photos:(row.photo?[row.photo]:[])};const i=PRODUCTS.findIndex(x=>String(x.id)===norm.id);if(i>=0)PRODUCTS[i]={...PRODUCTS[i],...norm};else PRODUCTS.push(norm);};
    if(['update_product','create_product','adjust_stock','restock_product','update_variants','remove_gallery_photo'].includes(type))upsertProduct(d?.data||d?.product||d);
    else if(type==='update_hours'&&Array.isArray(d.hours))RESTAURANT.hours=d.hours;
    else if(['update_delivery_settings','create_delivery_zone','update_delivery_zone','remove_delivery_zone'].includes(type)&&d.delivery)RESTAURANT.delivery=d.delivery;
    else if(type==='update_restaurant_settings'&&d.id){RESTAURANT.name=d.name??RESTAURANT.name;RESTAURANT.type=d.type??RESTAURANT.type;RESTAURANT.city=d.city??RESTAURANT.city;RESTAURANT.phone=d.phone??RESTAURANT.phone;RESTAURANT.address=d.address??RESTAURANT.address;RESTAURANT.heroTitle=d.hero_title??RESTAURANT.heroTitle;RESTAURANT.heroSubtitle=d.hero_subtitle??RESTAURANT.heroSubtitle;applyRestaurantName(RESTAURANT.name);}
    else if(type==='update_branding'&&d.id){RESTAURANT.logoDataUrl=d.logo_data_url??RESTAURANT.logoDataUrl;RESTAURANT.coverDataUrl=d.cover_data_url??RESTAURANT.coverDataUrl;RESTAURANT.heroTitle=d.hero_title??RESTAURANT.heroTitle;RESTAURANT.heroSubtitle=d.hero_subtitle??RESTAURANT.heroSubtitle;}
    else if(type==='clear_logo'&&d.id){RESTAURANT.logoDataUrl=null;}
    else if(type==='clear_cover'&&d.id){RESTAURANT.coverDataUrl=null;}
    else if(type==='update_payment_toggles'&&d.payment_toggles)state.toggles=d.payment_toggles;
    else if(type==='update_social'&&d.social)RESTAURANT.social=d.social;
    else if(type==='remove_social'&&d.social)RESTAURANT.social=d.social;
    else if(type==='update_map'){if('show_map'in d)RESTAURANT.showMap=!!d.show_map;if('maps_link'in d)RESTAURANT.mapsLink=d.maps_link||'';}
    else if(type==='update_notifications'&&'notifications_enabled'in d)RESTAURANT.notificationsEnabled=!!d.notifications_enabled;
    else if(type==='publish_site'&&'is_published'in d)RESTAURANT.isPublished=!!d.is_published;
    else if(type==='set_ai_enabled'&&'ai_enabled'in d){RESTAURANT.aiEnabled=!!d.ai_enabled;saveEnabledLocal(RESTAURANT.aiEnabled);}
    else if((type==='update_category'||type==='create_category')&&d.key)catsState[d.key]=d.label||catsState[d.key]||d.key;
    else if(type==='delete_category'&&d.key)delete catsState[d.key];
    else if(['update_staff','create_staff','invite_staff','resend_staff_invite','cancel_staff_invite','deactivate_staff'].includes(type)&&d.id){const i=staffState.findIndex(x=>String(x.id)===String(d.id));if(type==='cancel_staff_invite'){if(i>=0)staffState.splice(i,1);}else if(i>=0)staffState[i]={...staffState[i],...d};else staffState.push(d);}
    else if(type==='delete_staff'&&d.id){const i=staffState.findIndex(s=>String(s.id)===String(d.id));if(i>=0)staffState.splice(i,1);}
    else if(type==='update_gallery'&&d.social){RESTAURANT.social=d.social;try{RESTAURANT.galleryPhotos=Array.isArray(d.social.galleryPhotos)?d.social.galleryPhotos:RESTAURANT.galleryPhotos;}catch(e){}}
    else if(type==='update_order_status'&&d.id){const i=DEMO_ORDERS.findIndex(o=>String(o.id)===String(d.id));if(i>=0)DEMO_ORDERS[i]={...DEMO_ORDERS[i],status:d.status,payStatus:d.pay_status??DEMO_ORDERS[i].payStatus};}
    else if(type==='delete_review'&&d.id){const i=REVIEWS.findIndex(r=>String(r.id)===String(d.id));if(i>=0)REVIEWS.splice(i,1);}
  }

  function refreshAfter(type){
    if(type.startsWith('update_')||type.includes('delivery')||['create_product','delete_product','adjust_stock','restock_product','update_variants','remove_gallery_photo','create_category','delete_category','create_staff','delete_staff','invite_staff','resend_staff_invite','cancel_staff_invite','deactivate_staff','update_order_status','delete_review','clear_logo','clear_cover','update_branding','update_payment_toggles','update_social','remove_social','update_map','update_notifications','publish_site'].includes(type)){
      try{renderDashSection(state.dashSection);}catch(e){}
      try{if(state.view==='storefront'){renderProductSections();renderStorefrontHero();}}catch(e){}
    }
  }

  async function confirmActions(){
    if(!pendingActions?.length||aiThinking)return;
    const actions=[...pendingActions];pendingActions=null;aiThinking=true;busy(true);
    let completed=0;
    setLiveProcessing('<span class="tg-ai-thinking">⚙️ Application des modifications… <span class="tg-ai-thinking-dots"><i></i><i></i><i></i></span></span><small>Veuillez patienter.</small>',true);setStatus('<span class="tg-ai-thinking">Application des modifications <span class="tg-ai-thinking-dots"><i></i><i></i><i></i></span></span>',true);
    try{
      for(const a of actions){
        const res=await applyAction(a);
        if(res?.success!==true) throw new Error(String(res?.error||'WRITE'));
        if(res?.verification && res.verification.verified===false) throw new Error('VERIFY');
        applyLocal(a.type,res);
        refreshAfter(a.type);
        completed++;
      }
      try{await loadRestaurantIntoState(String(RESTAURANT?.id||''));}catch(refreshErr){console.warn('AI authoritative refresh',refreshErr);}
      addMessage('assistant',actions.length===1?'✅ Modification enregistrée et vérifiée.':'✅ Modifications enregistrées et vérifiées.');
      renderAi(true);
      setStatus('',false);
      setLiveProcessing('',false);
    }catch(err){
      console.error('ai action',err);
      pendingActions=actions.slice(Math.max(0,completed));
      try{await loadRestaurantIntoState(String(RESTAURANT?.id||''));}catch(refreshErr){console.warn('AI partial refresh',refreshErr);}
      if(completed>0){
        const failed=actions.length-completed;
        const msg=failed===1?`⚠️ ${completed} modification${completed>1?'s':''} enregistrée${completed>1?'s':''}. La suivante n’a pas pu être enregistrée. Elle reste prête à être retentée.`:`⚠️ ${completed} modification${completed>1?'s':''} enregistrée${completed>1?'s':''}. ${failed} modification${failed>1?'s':''} n’ont pas pu être enregistrées. Elles restent prêtes à être retentées.`;
        addMessage('assistant',msg);
      }else{
        addMessage('assistant','❌ La modification n’a pas pu être enregistrée. Elle reste prête à être retentée.');
      }
      renderAi(true);
      setStatus(completed>0?'<strong>⚠️ Traitement partiel : certaines modifications ont été enregistrées.</strong>':'<strong>❌ La modification n’a pas pu être enregistrée.</strong>',true);
      setLiveProcessing(completed>0?'<strong>⚠️ Traitement partiel : certaines modifications ont été enregistrées.</strong>':'<strong>❌ La modification n’a pas pu être enregistrée.</strong>',true);
    }finally{aiThinking=false;busy(false);}
  }
  function addAssistantAnimated(text,meta=null){
    const c=ensureChat();
    c.messages=(c.messages||[]).slice(-MAX_MESSAGES_PER_CHAT+1);
    const m={role:'assistant',text:'',...(meta?{meta}: {})};
    c.messages.push(m);c.updatedAt=Date.now();renderAi(true);
    const list=document.getElementById('tgAiMessages');
    const nodes=list?.querySelectorAll('.tg-ai-msg.ai');
    const node=nodes?.[nodes.length-1];
    if(node)node.classList.add('typing');
    const full=String(text??'');
    if(!node){m.text=full;persistChats();return Promise.resolve();}
    let i=0;
    const step=()=>new Promise(resolve=>{
      const n=Math.max(1, Math.ceil(full.length/90));
      const tick=()=>{
        i=Math.min(full.length,i+n);m.text=full.slice(0,i);node.textContent=m.text;scrollBottom();
        if(i<full.length) setTimeout(tick,16); else {node.classList.remove('typing');c.updatedAt=Date.now();persistChats();resolve();}
      };tick();
    });
    return step();
  }

  async function sendAi(e){
    e.preventDefault();if(aiThinking)return;
    const input=document.getElementById('tgAiInput'), text=String(input?.value||'').trim();if(!text)return;
    const c=ensureChat();if(!(c.messages||[]).some(m=>m.role==='user'))c.title=titleFallback(text);
    addMessage('user',text);if(input)input.value='';
    const confirmation=/^(oui|oui\.|ok|d'accord|daccord|confirme|confirmer|c’est bon|c est bon)$/i.test(text),rejection=/^(non|non\.|annule|annuler)$/i.test(text);
    if(pendingActions?.length&&(confirmation||rejection)){if(rejection){pendingActions=null;await addAssistantAnimated('D’accord, aucune modification n’a été appliquée.');renderAi(true);return;}await confirmActions();return;}
    aiThinking=true;busy(true);
    const startedAt=performance.now();
    const long=text.length>120?'Je réfléchis à votre demande…':'Je réfléchis…';setStatus(`<span class="tg-ai-thinking">${long} <span class="tg-ai-thinking-dots"><i></i><i></i><i></i></span></span>`,true);renderAi(true);setLiveProcessing(`<span class="tg-ai-thinking">✨ ${long} <span class="tg-ai-thinking-dots"><i></i><i></i><i></i></span></span><small>Je prépare votre réponse.</small>`,true);
    try{
      const result=await ask(text), current=ensureChat();
      if(result.chat_title&&current.messages.filter(m=>m.role==='user').length<=1)current.title=String(result.chat_title).slice(0,60);
      pendingActions=enrichActions(result.actions);
      // Même en cas de réponse très rapide, garder l'état de réflexion visible
      // un court instant afin que l'utilisateur voie clairement que la demande
      // a bien été prise en charge.
      const elapsed=performance.now()-startedAt, wait=Math.max(0,420-elapsed);
      if(wait) await new Promise(r=>setTimeout(r,wait));
      await addAssistantAnimated(String(result.answer||'Je vais vous aider à partir des informations disponibles.'),result.customer_card||result.domain_results?{...(result.customer_card?{customer:result.customer_card}:{}),...(Array.isArray(result.domain_results)?{domain:result.domain_results}:{} )}:null);
      // Fin du traitement : le bandeau disparaît immédiatement.
      setStatus('',false);setLiveProcessing('',false);renderAi(true);
    }catch(err){
      console.error('TerangaResto IA',err);
      await addAssistantAnimated('Je souhaite vous apporter une réponse fiable. Pouvez-vous reformuler ou préciser votre demande afin que je puisse mieux vous répondre ?');
      setStatus('',false);setLiveProcessing('',false);renderAi(true);
    }finally{aiThinking=false;busy(false);}
  }

  function toggleMic(){
    const C=window.SpeechRecognition||window.webkitSpeechRecognition;if(!C){setStatus('La saisie vocale n’est pas disponible dans ce navigateur.',true);return;}
    const mic=document.getElementById('tgAiMic');if(aiListening){aiRecognition?.stop();return;}
    aiRecognition=new C();aiRecognition.lang='fr-FR';aiRecognition.interimResults=false;aiRecognition.maxAlternatives=1;
    aiRecognition.onstart=()=>{aiListening=true;mic?.classList.add('recording');setStatus('Parlez…',true)};
    aiRecognition.onresult=e=>{const v=String(e.results?.[0]?.[0]?.transcript||'').trim();const i=document.getElementById('tgAiInput');if(i&&v){const before=String(i.value||'').trim();i.value=before?(before+' '+v):v;i.focus();try{i.setSelectionRange(i.value.length,i.value.length);}catch(_e){}}};
    aiRecognition.onerror=()=>{aiListening=false;mic?.classList.remove('recording');setStatus('La saisie vocale n’a pas pu démarrer.',true);};
    aiRecognition.onend=()=>{aiListening=false;mic?.classList.remove('recording');setStatus('',false)};
    try{aiRecognition.start();}catch(e){aiListening=false;mic?.classList.remove('recording');setStatus('La saisie vocale n’a pas pu démarrer.',true);}

  }

  function openAi(){if(!enabled()||!currentUser||!viewerIsStaff)return;migrateChats();aiOpen=true;renderAi(true);}
  function closeAi(){aiOpen=false;pendingActions=null;document.getElementById('tgAiPanel')?.remove();document.getElementById('tgAiFloating')?.setAttribute('aria-expanded','false');}
  function toggleAi(){if(aiOpen)closeAi();else openAi();}

  async function toggleTerangaAI(ev){
    ev?.preventDefault?.();ev?.stopPropagation?.();
    const toggle=document.getElementById('tgAiSettingsToggle');const previous=enabled();const next=!previous;
    RESTAURANT.aiEnabled=next;saveEnabledLocal(next);
    if(toggle){toggle.classList.toggle('on',next);toggle.setAttribute('aria-checked',next?'true':'false');}
    if(next)showAi();else{closeAi();syncVisibility();}
    if(!RESTAURANT?.id){return;}
    try{
      const {data,error}=await supabaseClient
        .from('restaurants')
        .update({ai_enabled:next})
        .eq('id',RESTAURANT.id)
        .select('id,ai_enabled')
        .maybeSingle();
      if(error || !data?.id || Boolean(data.ai_enabled)!==next) throw new Error(error?.message || 'SYNC');
      RESTAURANT.aiEnabled=Boolean(data.ai_enabled);
      saveEnabledLocal(RESTAURANT.aiEnabled);
    }catch(e){
      // En cas d’échec d’écriture, l’état local revient à la dernière valeur connue
      // afin d’éviter une IA affichée différemment de l’état enregistré.
      RESTAURANT.aiEnabled=previous;
      saveEnabledLocal(previous);
      if(toggle){toggle.classList.toggle('on',previous);toggle.setAttribute('aria-checked',previous?'true':'false');}
      if(previous)showAi();else{closeAi();syncVisibility();}
      console.warn('ai_enabled',e);
    }
  }

  function syncAiVisibility(){
    const allowed=!!currentUser&&!!viewerIsStaff&&state.view==='dashboard'&&enabled()&&!isAccessBlocked();
    if(!allowed){
      document.getElementById('tgAiFloating')?.remove();
      document.getElementById('tgAiPanel')?.remove();
      return;
    }
    showAi();
  }
  function syncVisibility(){ syncAiVisibility(); }
  function showAi(){
    if(!currentUser||!viewerIsStaff||state.view!=='dashboard'||!enabled()||isAccessBlocked())return;
    let b=document.getElementById('tgAiFloating');if(!b){b=document.createElement('button');b.id='tgAiFloating';b.className='tg-ai-floating';b.type='button';b.title='Ouvrir / fermer votre assistante';b.setAttribute('aria-label','Ouvrir / fermer votre assistante');b.innerHTML=aiSvg();b.onclick=toggleAi;document.body.appendChild(b);}b.setAttribute('aria-expanded',aiOpen?'true':'false');
  }

  window.toggleTerangaAI=toggleTerangaAI;window.openAi=openAi;window.closeAi=closeAi;window.toggleAi=toggleAi;window.syncAiVisibility=syncAiVisibility;
  window.addEventListener('hashchange',syncVisibility);window.addEventListener('popstate',syncVisibility);
  setTimeout(syncVisibility,300);
})();
