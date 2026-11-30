/* TerangaResto — 06-etat-application (niveau gestionnaire). Extrait de index.html (a816971), ordre d'origine conservé. */
 // 'owner' ou 'staff' — déterminé depuis Supabase

async function resolveRealAccess(restaurantId, knownUserId=null){
  const userId = knownUserId || (await supabaseClient.auth.getUser()).data?.user?.id;
  if(!userId || !restaurantId) return null;
  if(typeof TR_ASSISTANCE!=='undefined' && TR_ASSISTANCE && String(TR_ASSISTANCE.restaurantId)===String(restaurantId)){
    realAccessKind = 'owner'; realAccessRole = 'Administrateur'; realAccessPermissions = null; simulatedRole = null; simulatedPermissions = null;
    return {kind:'assistance', role:'Administrateur', permissions:null, restaurantId};
  }

  const {data:staffRow, error:staffErr} = await supabaseClient
    .from('staff')
    .select('restaurant_id,role,permissions,status,user_id')
    .eq('restaurant_id', restaurantId)
    .eq('user_id', userId)
    .eq('status', 'Actif')
    .maybeSingle();

  if(!staffErr && staffRow){
    realAccessKind = 'staff';
    realAccessRole = staffRow.role || 'Caissier';
    realAccessPermissions = Array.isArray(staffRow.permissions) && staffRow.permissions.length
      ? staffRow.permissions.slice()
      : (ROLE_SECTIONS[realAccessRole] || ['orders']).slice();
    simulatedRole = realAccessRole;
    simulatedPermissions = realAccessPermissions.slice();
    return {kind:'staff', role:realAccessRole, permissions:realAccessPermissions.slice(), restaurantId};
  }

  const {data:ownerRow, error:ownerErr} = await supabaseClient
    .from('restaurants')
    .select('owner_id')
    .eq('id', restaurantId)
    .maybeSingle();

  if(!ownerErr && ownerRow?.owner_id === userId){
    realAccessKind = 'owner';
    realAccessRole = 'Administrateur';
    realAccessPermissions = null;
    simulatedRole = null;
    simulatedPermissions = null;
    return {kind:'owner', role:'Administrateur', permissions:null, restaurantId};
  }

  realAccessKind = null;
  realAccessRole = null;
  realAccessPermissions = null;
  simulatedRole = null;
  simulatedPermissions = null;
  return null;
}
function firstAllowedSection(){
  if(realAccessKind === 'staff') return (realAccessPermissions || ROLE_SECTIONS[realAccessRole] || ['orders'])[0];
  if(!simulatedRole) return 'overview';
  const list = simulatedPermissions || ROLE_SECTIONS[simulatedRole] || ['orders'];
  return list[0];
}
async function setSimulatedRole(role, permissions){
  // Un compte staff ne peut jamais choisir, réinitialiser ou simuler son rôle depuis le client.
  // Relecture obligatoire de l'accès réel depuis Supabase avant toute modification.
  if(viewerIsStaff || realAccessKind === 'staff'){
    const access = RESTAURANT.id ? await resolveRealAccess(RESTAURANT.id) : null;
    if(access?.kind === 'staff'){
      simulatedRole = access.role;
      simulatedPermissions = access.permissions.slice();
      renderDashNav();
      renderRoleSimBanner();
      if(state.view === 'dashboard') setDashSection(firstAllowedSection());
      return;
    }
    simulatedRole = null;
    simulatedPermissions = null;
    return;
  }
  simulatedRole = role || null;
  simulatedPermissions = role ? (permissions || null) : null;
  toast(role ? `Aperçu activé — vous voyez le tableau de bord comme un(e) ${role}.` : 'Retour à la vue Administrateur.', false);
  setView('dashboard');
  setDashSection(firstAllowedSection());
  renderDashNav();
  renderRoleSimBanner();
}
function renderRoleSimBanner(){
  const el = document.getElementById('roleSimBanner');
  if(!el) return;
  el.innerHTML = '';
}

function periodRange(key, customFrom, customTo){
  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const endOfToday = new Date(startOfToday.getTime() + 86400000);
  switch(key){
    case 'today': return {from:startOfToday, to:endOfToday};
    case 'yesterday': { const from = new Date(startOfToday.getTime()-86400000); return {from, to:startOfToday}; }
    case '7d': { const from = new Date(startOfToday.getTime()-6*86400000); return {from, to:endOfToday}; }
    case '30d': { const from = new Date(startOfToday.getTime()-29*86400000); return {from, to:endOfToday}; }
    case 'custom': return {
      from: customFrom ? new Date(customFrom) : startOfToday,
      to: customTo ? new Date(new Date(customTo).getTime()+86400000) : endOfToday,
    };
    default: return {from:startOfToday, to:endOfToday};
  }
}
function ordersForPeriod(){
  const {from,to} = periodRange(dashPeriod, dashPeriodFrom, dashPeriodTo);
  return DEMO_ORDERS.filter(o => o.createdAt >= from && o.createdAt < to);
}
function setDashPeriod(key){
  dashPeriod = key;
  renderDashSection(state.dashSection);
}
function setDashPeriodCustom(from, to){
  dashPeriodFrom = from; dashPeriodTo = to; dashPeriod = 'custom';
  renderDashSection(state.dashSection);
}
function periodPickerHtml(){
  return `<div class="flex gap-2" style="flex-wrap:wrap;align-items:center;">
    ${['today','yesterday','7d','30d'].map(k=>`<button onclick="setDashPeriod('${k}')" class="pill ${dashPeriod===k?'pill-ink':'pill-neutral'}" style="cursor:pointer;">${PERIOD_LABELS_DASH[k]}</button>`).join('')}
    <button onclick="document.getElementById('customPeriodRow').classList.toggle('hidden')" class="pill ${dashPeriod==='custom'?'pill-ink':'pill-neutral'}" style="cursor:pointer;">${PERIOD_LABELS_DASH.custom}</button>
    <div id="customPeriodRow" class="hidden flex items-center gap-2" style="width:100%;margin-top:4px;">
      <input type="date" class="field-input" style="padding:6px 10px;width:auto;" value="${dashPeriodFrom}" onchange="dashPeriodFrom=this.value;">
      <span style="color:var(--ink-soft);display:flex;">${ic('arrowRight',13)}</span>
      <input type="date" class="field-input" style="padding:6px 10px;width:auto;" value="${dashPeriodTo}" onchange="dashPeriodTo=this.value;">
      <button class="btn btn-secondary btn-sm" onclick="setDashPeriodCustom(dashPeriodFrom,dashPeriodTo)">Appliquer</button>
    </div>
  </div>`;
}

/* Présentation des commandes pour le restaurateur : une seule logique de
   conversion des valeurs techniques vers des libellés français. Les données
   enregistrées restent inchangées ; cette conversion ne sert qu'à l'affichage. */
function orderDisplayType(order){
  const rawOrderType = String(order?.orderType ?? order?.order_type ?? '').trim().toLowerCase();
  const rawDeliveryMode = String(order?.deliveryMode ?? order?.delivery_mode ?? '').trim().toLowerCase();
  const rawType = String(order?.type ?? '').trim();
  const normalizedType = rawType.toLowerCase();

  if(rawOrderType === 'delivery' || normalizedType === 'delivery' || normalizedType.startsWith('livraison')){
    return (rawDeliveryMode === 'express' || normalizedType.includes('express')) ? 'Livraison express' : 'Livraison';
  }
  if(rawOrderType === 'dine_in' || normalizedType === 'dine_in' || normalizedType.startsWith('sur place')) return 'Sur place';
  if(['pickup','take_away','takeaway'].includes(rawOrderType) || ['pickup','take_away','takeaway'].includes(normalizedType) || normalizedType.startsWith('à emporter') || normalizedType.startsWith('a emporter')) return 'À emporter';
  if(normalizedType === 'express') return 'Livraison express';
  if(rawDeliveryMode === 'express') return 'Livraison express';
  if(normalizedType === 'delivery') return 'Livraison';
  return 'Type de commande';
}

function orderDisplayPayment(value){
  const raw = String(value ?? '').trim();
  const key = raw.toLowerCase();
  if(PAYMENT_LABELS[key]) return PAYMENT_LABELS[key];
  if(['wave'].includes(key)) return 'Wave';
  if(['orange money','orange-money','orange_money'].includes(key)) return 'Orange Money';
  if(['espèces','especes'].includes(key)) return 'Espèces';
  if(['paiement à la livraison','paiement a la livraison'].includes(key)) return 'Paiement à la livraison';
  if(['carte bancaire','carte','credit card','bank card'].includes(key)) return 'Carte bancaire';
  return raw ? 'Autre moyen de paiement' : 'Moyen de paiement non précisé';
}
function nextStatusAction(o){
  const delivery = isDeliveryOrder(o.type);
  if(o.status==='new') return {next:'preparing', label:'Démarrer la préparation', icon:'flame'};
  if(o.status==='preparing') return {next:'ready', label:'Marquer comme prête', icon:'package'};
  if(o.status==='ready') return delivery ? {next:'delivering', label:'Passer en livraison', icon:'bike'} : {next:'completed', label:'Terminer la commande', icon:'checkCircle'};
  if(o.status==='delivering') return {next:'completed', label:'Terminer la commande', icon:'checkCircle'};
  return null; // completed/cancelled : plus aucune action de progression
}

/* Vignette produit — affiche la vraie photo si elle existe, sinon une
   icône selon la catégorie (jamais un emoji). */
function productThumb(p,size){
  size = size||44;
  if(p.photo){
    return `<span style="display:inline-flex;width:${size}px;height:${size}px;border-radius:12px;overflow:hidden;flex-shrink:0;"><img ${trImageVignetteAttrs(p.photo)} style="width:100%;height:100%;object-fit:cover;"></span>`;
  }
  return icBadge(CAT_ICON[p.cat]||'utensils', {size, bg:'var(--cream-deep)', color:'var(--amber-deep)', round:false});
}
function priceForPlan(plan){ return plan==='pro' ? PREMIUM_PRICE : STARTER_PRICE; }
function priceForPlanCycle(plan, cycle='monthly'){
  const monthly = priceForPlan(plan);
  return cycle==='annual' ? Math.round(monthly*12*0.84) : monthly;
}
function monthlyEquivalent(plan, cycle='monthly'){
  return cycle==='annual' ? Math.round(priceForPlanCycle(plan,cycle)/12) : priceForPlan(plan);
}
/* Même principe pour Starter : choisir Starter ne débloque rien tant
   que le paiement PayTech n'est pas confirmé. Premium inclut tout ce
   que Starter débloque, donc "actif sur un forfait payant" couvre les
   deux plans dès que l'un des deux est réellement payé. */
function isPaidPlanActive(){
  return (state.plan==='starter' || state.plan==='pro') && computeEffectiveSubscriptionStatus()==='active';
}
/* Un restaurant peut utiliser Gratuit uniquement avant son premier paiement.
   lastRenewedAt est la preuve persistée d'au moins un abonnement payé ;
   les états active/cancelled/expired d'un plan payant couvrent aussi le cas
   où cette preuve n'est pas encore disponible localement. */
function hasEverPaidSubscription(){
  const status = computeEffectiveSubscriptionStatus();
  return Number.isFinite(RESTAURANT.lastRenewedAt) ||
    ((state.plan==='starter' || state.plan==='pro') &&
     ['active','cancelled','expired'].includes(status));
}
function trialDaysRemaining(){
  if(!RESTAURANT.trialEndsAt) return FREE_TRIAL_DAYS;
  return Math.max(0, Math.ceil((RESTAURANT.trialEndsAt - Date.now()) / 86400000));
}
function periodDaysRemaining(){
  if(!RESTAURANT.currentPeriodEnd) return 0;
  return Math.max(0, Math.ceil((RESTAURANT.currentPeriodEnd - Date.now()) / 86400000));
}
function canAddCategory(){
  return !(!isPaidPlanActive() && Object.keys(catsState).length >= FREE_MAX_CATEGORIES);
}
function canAddProduct(){
  return !(!isPaidPlanActive() && PRODUCTS.length >= FREE_MAX_PRODUCTS);
}
function showUpgradeBlock(reason){
  toast(ic('lock',14)+` ${reason} Passez à Starter ou Premium pour continuer.`, true);
}

function mobileSubscriptionPaymentLogo(method, alt){
  const src = method === 'wave' ? MOBILE_PAY_WAVE_SRC : MOBILE_PAY_OM_SRC;
  return `<img src="${src}" alt="${escapeAttr(alt||'')}" style="display:block;width:132px;height:72px;object-fit:contain;object-position:center;margin:0 auto;">`;
}

/* Bandeau/carte affiché à la place d'une fonctionnalité réservée au plan Premium. */
function lockedNotice(label, compact){
  return `<div style="background:rgba(232,135,30,.08);border:1.5px dashed var(--amber);border-radius:${compact?'12px':'16px'};padding:${compact?'10px 14px':'16px 18px'};display:flex;align-items:center;gap:12px;flex-wrap:wrap;">
    <span style="display:flex;align-items:center;gap:8px;font-size:${compact?'12.5px':'13.5px'};color:var(--amber-ink);flex:1;min-width:180px;">${ic('lock',15)}<span><b>${label}</b> — Passez au forfait Premium pour débloquer cette fonctionnalité.</span></span>
    <button class="btn btn-secondary btn-sm" onclick="goUpgrade()">Passer à Premium</button>
  </div>`;
}
function goUpgrade(){ setView('dashboard'); setDashSection('abonnement'); }

/* Affiche le vrai logo (image réellement sélectionnée par le
   restaurateur) dans la sidebar, ou l'état "aucun logo" sinon. */
function renderSidebarLogo(){
  const el = document.getElementById('sbLogoBadge');
  if(!el) return;
  el.innerHTML = RESTAURANT.logoDataUrl
    ? `<img src="${escapeAttr(safeImageSrc(RESTAURANT.logoDataUrl))}" style="width:100%;height:100%;object-fit:cover;">`
    : ic('chefHat', 17, {stroke:'var(--amber-deep)'});
}

function trialDurationForPlan(plan){
  return plan==='free' ? FREE_TRIAL_DAYS : 14;
}
/* Messages de la plateforme (Paramètres avancés › Messages) : seulement ceux qui visent CE restaurant, décidés par la
   base (tr_messages_restaurant). Masquables pour la session. */
let trMessagesPlateforme = {restaurant:null, liste:[], chargement:false};
function trMessagesCharger(){
  const rid = RESTAURANT && RESTAURANT.id; if(!rid || typeof supabaseClient==='undefined' || !supabaseClient) return;
  if(trMessagesPlateforme.restaurant===rid || trMessagesPlateforme.chargement) return;
  trMessagesPlateforme.chargement = true;
  Promise.resolve(supabaseClient.rpc('tr_messages_restaurant', {p_restaurant_id: rid})).then(({data, error})=>{
    trMessagesPlateforme = {restaurant:rid, liste: (!error && Array.isArray(data)) ? data : [], chargement:false};
    if(trMessagesPlateforme.liste.length){ try{ renderPlanBadgeAndBanner(); if(state.view==='dashboard' && state.dashSection==='overview') renderDashSection('overview'); }catch(e){} }
  }).catch(()=>{ trMessagesPlateforme = {restaurant:rid, liste:[], chargement:false}; });
}
function trMessagesHtml(emplacement){
  trMessagesCharger();
  const rid = RESTAURANT && RESTAURANT.id; if(trMessagesPlateforme.restaurant!==rid) return '';
  const couleurs = {info:['#28599e','rgba(40,89,158,.10)'], attention:['#875b0c','rgba(232,135,30,.13)'], important:['#a82f3a','rgba(195,59,50,.10)']};
  let masques = []; try{ masques = JSON.parse(sessionStorage.getItem('tr_messages_masques')||'[]'); }catch(e){}
  return trMessagesPlateforme.liste.filter(m=>m.emplacement===emplacement && !masques.includes(m.id)).map(m=>{ const c=couleurs[m.niveau]||couleurs.info;
    return `<div data-message-plateforme="${escapeAttr(m.id)}" style="background:${c[1]};color:${c[0]};padding:9px 20px;font-size:13px;display:flex;align-items:flex-start;justify-content:space-between;gap:10px;${emplacement==='vue_ensemble'?'border-radius:12px;margin-bottom:12px;':''}"><span>${ic('info',15)} <strong>${escapeHtml(m.titre)}</strong> — ${escapeHtml(m.texte)}</span><button type="button" aria-label="Masquer ce message" onclick="trMessageMasquer('${escapeAttr(m.id)}')" style="background:none;border:0;color:inherit;cursor:pointer;font-size:16px;line-height:1;">×</button></div>`; }).join('');
}
function trMessageMasquer(id){
  try{ const l=JSON.parse(sessionStorage.getItem('tr_messages_masques')||'[]'); l.push(id); sessionStorage.setItem('tr_messages_masques', JSON.stringify(l)); }catch(e){}
  document.querySelectorAll(`[data-message-plateforme="${CSS.escape(id)}"]`).forEach(e=>e.remove());
}
function renderPlanBadgeAndBanner(){
  const badge = document.getElementById('planBadgeTop');
  const status = computeEffectiveSubscriptionStatus();
  const daysLeft = trialDaysRemaining();
  const periodLeft = periodDaysRemaining();
  const planLabel = state.plan==='pro' ? 'Premium' : state.plan==='starter' ? 'Starter' : 'Gratuit';
  if(badge) badge.innerHTML =
    status==='pending_payment' ? `<span class="pill pill-amber">${planLabel} — en attente de paiement</span>`
    : status==='trialing' ? `<span class="pill pill-amber">Essai — ${daysLeft}j</span>`
    : status==='active' ? `<span class="pill ${state.plan==='pro'?'pill-forest':'pill-amber'}">Plan ${planLabel}</span>`
    : status==='cancelled' ? `<span class="pill pill-neutral">Annulé — ${periodLeft}j</span>`
    : `<span class="pill pill-terracotta">Expiré</span>`;

  const banner = document.getElementById('planBanner');
  if(!banner) return;

  if(status==='pending_payment'){
    banner.innerHTML = `<div style="background:rgba(232,135,30,.1);color:var(--amber-ink);padding:9px 20px;font-size:13px;display:flex;align-items:center;gap:8px;flex-wrap:wrap;">${ic('clock',15)}Forfait ${planLabel} choisi mais pas encore payé — aucune fonctionnalité payante n'est débloquée. <a href="#" onclick="setDashSection('abonnement');return false;" style="text-decoration:underline;font-weight:600;">Terminer le paiement PayTech</a></div>`;
  } else if(status==='trialing'){
    banner.innerHTML = `<div style="background:rgba(232,135,30,.1);color:var(--amber-ink);padding:9px 20px;font-size:13px;display:flex;align-items:center;gap:8px;flex-wrap:wrap;">${ic('clock',15)}Essai Gratuit — il vous reste ${daysLeft} jour${daysLeft>1?'s':''}, ${Object.keys(catsState).length}/${FREE_MAX_CATEGORIES} catalogues, ${PRODUCTS.length}/${FREE_MAX_PRODUCTS} produits. <a href="#" onclick="setDashSection('abonnement');return false;" style="text-decoration:underline;font-weight:600;">Passer à Starter ou Premium</a></div>`;
  } else if(status==='expired'){
    banner.innerHTML = `<div style="background:var(--terracotta-soft);color:var(--terracotta);padding:9px 20px;font-size:13px;display:flex;align-items:center;gap:8px;flex-wrap:wrap;">${ic('alertTriangle',15)}Accès restreint — votre ${RESTAURANT.trialEndsAt && !RESTAURANT.currentPeriodEnd ? "essai gratuit" : "abonnement"} est terminé. <a href="#" onclick="setDashSection('abonnement');trPrepareSubscriptionRenewal();return false;" style="text-decoration:underline;font-weight:600;">Renouveler mon abonnement</a></div>`;
  } else if(status==='cancelled'){
    banner.innerHTML = `<div style="background:rgba(43,24,16,.06);color:var(--ink-soft);padding:9px 20px;font-size:13px;display:flex;align-items:center;gap:8px;flex-wrap:wrap;">${ic('info',15)}Abonnement annulé — accès encore valide ${periodLeft} jour${periodLeft>1?'s':''}. <a href="#" onclick="setDashSection('abonnement');return false;" style="text-decoration:underline;font-weight:600;">Voir les offres</a></div>`;
  } else {
    banner.innerHTML = `<div style="background:var(--forest-soft);color:var(--forest);padding:9px 20px;font-size:13px;display:flex;align-items:center;gap:8px;flex-wrap:wrap;">${ic('checkCircle',15)}Abonnement actif — Plan ${planLabel}. Accès valide encore ${periodLeft} jour${periodLeft>1?'s':''}.</div>`;
  }
  const annonces = trMessagesHtml('bandeau'); if(annonces) banner.insertAdjacentHTML('beforeend', annonces);
}
function startPasswordRecoveryResendCountdown(seconds=30){
  passwordRecoveryResendTimer = Math.max(0, Number(seconds)||0);
  if(passwordRecoveryResendInterval) clearInterval(passwordRecoveryResendInterval);
  const update = () => {
    const btn = document.getElementById('resendRecoveryOtpBtn');
    const label = document.getElementById('resendRecoveryOtpLabel');
    if(btn){
      btn.disabled = passwordRecoveryResendTimer > 0;
      btn.style.opacity = passwordRecoveryResendTimer > 0 ? '.65' : '';
      btn.style.cursor = passwordRecoveryResendTimer > 0 ? 'not-allowed' : '';
    }
    if(label){
      label.textContent = passwordRecoveryResendTimer > 0 ? `Renvoyer le code (${passwordRecoveryResendTimer}s)` : 'Renvoyer le code';
    }
    if(passwordRecoveryResendTimer <= 0){
      if(passwordRecoveryResendInterval) clearInterval(passwordRecoveryResendInterval);
      passwordRecoveryResendInterval = null;
      return;
    }
    passwordRecoveryResendTimer--;
  };
  update();
  passwordRecoveryResendInterval = setInterval(update,1000);
}
async function resendPasswordRecoveryOtp(){
  if(passwordRecoveryResendTimer > 0){
    toast(`Veuillez attendre ${passwordRecoveryResendTimer} seconde(s) avant de renvoyer le code.`);
    return;
  }
  const btn=document.getElementById('resendRecoveryOtpBtn');
  if(btn){btn.disabled=true;btn.style.opacity='.7';}
  /* Récupération de mot de passe Supabase : le modèle e-mail "Reset password"
     peut exposer {{ .Token }} pour conserver l'expérience de saisie d'un OTP.
     La vérification ci-dessous utilise ensuite type:'recovery'. */
  passwordRecoveryActive = true;
  const {error}=await supabaseClient.auth.resetPasswordForEmail(
    passwordRecoveryEmail,
    { redirectTo:getPublicSiteOrigin() }
  );
  if(error){
    if(btn){btn.disabled=false;btn.style.opacity='';}
    passwordRecoveryActive = true;
    toast(supabaseErrorFr(error,'Impossible de renvoyer le code de réinitialisation.'));
    return;
  }
  toast('Nouveau code de réinitialisation envoyé.');
  const input=document.getElementById('recoveryOtpInput');
  if(input) input.value='';
  startPasswordRecoveryResendCountdown(30);
  requestAnimationFrame(()=>document.getElementById('recoveryOtpInput')?.focus());
}
async function sendPasswordReset(){
  const email = (document.getElementById('loginEmail')?.value || '').trim().toLowerCase();
  if(!email || !/^\S+@\S+\.\S+$/.test(email)){
    toast('Entrez votre e-mail dans le champ ci-dessus, puis cliquez à nouveau sur « Mot de passe oublié ? ».');
    return;
  }
  setLoginVerifying(true, 'loginSubmitBtn', 'Envoi du code…');
  /* Flux officiel de récupération Supabase : l'e-mail de reset établit le
     contexte de récupération. Le modèle "Reset password" peut utiliser
     {{ .Token }} pour conserver la saisie manuelle du code OTP. */
  passwordRecoveryActive = true;
  const {error} = await supabaseClient.auth.resetPasswordForEmail(
    email,
    { redirectTo:getPublicSiteOrigin() }
  );
  setLoginVerifying(false, 'loginSubmitBtn');
  if(error){
    passwordRecoveryActive = false;
    toast(supabaseErrorFr(error, 'Impossible d’envoyer le code de réinitialisation.'));
    return;
  }
  passwordRecoveryEmail = email;
  renderPasswordRecoveryCodeScreen();
  startPasswordRecoveryResendCountdown(30);
  toast('Un code de réinitialisation a été envoyé à votre adresse e-mail.');
}
function renderPasswordRecoveryCodeScreen(){
  const body=document.getElementById('loginTabBody');
  if(!body) return;
  body.innerHTML=`
    <div class="text-center" style="padding:10px 0 4px;">
      <div style="display:flex;justify-content:center;color:var(--amber-deep);margin-bottom:14px;">${ic('lock',34)}</div>
      <h2 class="font-display" style="font-size:20px;margin-bottom:8px;">Réinitialiser le mot de passe</h2>
      <p style="font-size:13px;color:var(--ink-soft);max-width:390px;margin:0 auto 6px;">Un code de réinitialisation a été envoyé à <strong>${escapeHtml(passwordRecoveryEmail)}</strong>.</p>
      <p style="font-size:12px;color:var(--ink-faint);max-width:390px;margin:0 auto 16px;">Entrez d’abord le code reçu par e-mail. Vous pourrez choisir votre nouveau mot de passe uniquement après vérification du code.</p>
      <input id="recoveryOtpInput" class="field-input" inputmode="numeric" autocomplete="one-time-code" maxlength="8" pattern="[0-9]{6,8}" placeholder="Code reçu" style="text-align:center;letter-spacing:.25em;font-size:24px;font-weight:800;max-width:260px;margin:0 auto 12px;" oninput="this.value=this.value.replace(/\D/g,'').slice(0,8)" onkeydown="if(event.key==='Enter') verifyPasswordRecoveryOtp()">
      <button id="verifyRecoveryOtpBtn" class="btn btn-secondary btn-lg w-full" onclick="verifyPasswordRecoveryOtp()">Vérifier le code</button>
      <button id="resendRecoveryOtpBtn" class="btn btn-ghost w-full" style="margin-top:6px;" onclick="resendPasswordRecoveryOtp()"><span id="resendRecoveryOtpLabel">Renvoyer le code</span></button>
      <button class="btn btn-ghost w-full" style="margin-top:6px;" onclick="setLoginTab('login')">Retour à la connexion</button>
    </div>`;
  hydrateIcons(body);
  requestAnimationFrame(()=>document.getElementById('recoveryOtpInput')?.focus());
}
function renderRecoveredPasswordScreen(){
  const body=document.getElementById('loginTabBody');
  if(!body) return;
  body.innerHTML=`
    <div class="text-center" style="padding:10px 0 4px;">
      <div style="display:flex;justify-content:center;color:var(--amber-deep);margin-bottom:14px;">${ic('lock',34)}</div>
      <h2 class="font-display" style="font-size:20px;margin-bottom:8px;">Nouveau mot de passe</h2>
      <p style="font-size:13px;color:var(--ink-soft);max-width:390px;margin:0 auto 18px;">Code vérifié. Vous pouvez maintenant choisir votre nouveau mot de passe.</p>

      <div style="text-align:left;">
        <label class="field-label">Nouveau mot de passe</label>
        <div style="position:relative;margin-bottom:6px;">
          <input id="recoveryPassword" class="field-input" type="password" placeholder="8 caractères minimum" style="padding-right:40px;" oninput="renderPasswordStrength(this.value,'recoveryPwStrength')">
          <button type="button" onclick="togglePasswordVisibility('recoveryPassword',this)" style="position:absolute;right:10px;top:50%;transform:translateY(-50%);color:var(--ink-faint);">${ic('eye',15)}</button>
        </div>
        <div id="recoveryPwStrength" style="margin-bottom:8px;"></div>

        <label class="field-label">Confirmer le mot de passe</label>
        <input id="recoveryPassword2" class="field-input" type="password" placeholder="••••••••" style="margin-bottom:14px;" onkeydown="if(event.key==='Enter') saveRecoveredPassword()">
      </div>

      <button id="saveRecoveryBtn" class="btn btn-secondary btn-lg w-full" onclick="saveRecoveredPassword()">Enregistrer le nouveau mot de passe</button>
      <button class="btn btn-ghost w-full" style="margin-top:6px;" onclick="setLoginTab('login')">Retour à la connexion</button>
    </div>`;
  hydrateIcons(body);
  requestAnimationFrame(()=>document.getElementById('recoveryPassword')?.focus());
}
async function verifyPasswordRecoveryOtp(){
  const token=(document.getElementById('recoveryOtpInput')?.value||'').trim();
  if(!/^\d{6,8}$/.test(token)){ toast('Entrez le code reçu par e-mail.'); return; }
  const btn=document.getElementById('verifyRecoveryOtpBtn');
  if(btn){btn.disabled=true;btn.style.opacity='.7';btn.textContent='Vérification…';}
  passwordRecoveryActive = true;
  const {data,error}=await supabaseClient.auth.verifyOtp({email:passwordRecoveryEmail,token,type:'recovery'});
  if(error){
    if(btn){btn.disabled=false;btn.style.opacity='';btn.textContent='Vérifier le code';}
    toast(supabaseErrorFr(error,'Code incorrect ou expiré.')); return;
  }

  /* Conserve explicitement la session DE RÉCUPÉRATION retournée par
     verifyOtp(). Elle est la référence d'authentification à utiliser pour
     l'étape suivante : le changement de mot de passe ne doit jamais
     dépendre d'une autre session éventuellement présente dans localStorage. */
  if(!data?.session){
    if(btn){btn.disabled=false;btn.style.opacity='';btn.textContent='Vérifier le code';}
    toast('La vérification du code a réussi, mais aucune session de récupération n’a été établie. Demandez un nouveau code.');
    return;
  }
  passwordRecoverySession=data.session;
  passwordRecoveryActive=true;
  currentUser=data.session.user||data.user||currentUser;
  try{
    const {data:sessionCheck}=await supabaseClient.auth.getSession();
    const currentSession=sessionCheck?.session||null;
    if(!currentSession || currentSession.user?.id!==data.session.user?.id){
      const {error:setSessionError}=await supabaseClient.auth.setSession({
        access_token:data.session.access_token,
        refresh_token:data.session.refresh_token
      });
      if(setSessionError){
        console.error('RECOVERY SESSION RESTORE ERROR', {
          message:setSessionError?.message||null,
          code:setSessionError?.code||null,
          status:setSessionError?.status||null
        });
        if(btn){btn.disabled=false;btn.style.opacity='';btn.textContent='Vérifier le code';}
        toast('Impossible d’établir la session nécessaire à la réinitialisation du mot de passe.');
        return;
      }
    }
  }catch(e){
    console.error('RECOVERY SESSION CHECK ERROR', e);
    if(btn){btn.disabled=false;btn.style.opacity='';btn.textContent='Vérifier le code';}
    toast('Impossible d’établir la session nécessaire à la réinitialisation du mot de passe.');
    return;
  }
  if(passwordRecoveryResendInterval) clearInterval(passwordRecoveryResendInterval);
  passwordRecoveryResendInterval=null;
  passwordRecoveryResendTimer=0;
  toast('Code vérifié. Vous pouvez maintenant choisir votre nouveau mot de passe.',true);
  renderRecoveredPasswordScreen();
}
async function saveRecoveredPassword(){
  const pw=document.getElementById('recoveryPassword')?.value||'';
  const pw2=document.getElementById('recoveryPassword2')?.value||'';
  const validation=validateStrongPassword(pw);
  if(validation){toast(validation);return;}
  if(pw!==pw2){toast('Les mots de passe ne correspondent pas.');return;}

  /* Utilise d'abord la session réellement obtenue par verifyOtp(type:'recovery').
     Si un autre état d'authentification l'a remplacée, on rétablit cette même
     session avant l'appel updateUser(). Cela évite qu'une session normale,
     ancienne ou provenant d'un autre onglet soit utilisée pour le changement. */
  let recoverySession=passwordRecoverySession||null;
  try{
    const {data:sessionData}=await supabaseClient.auth.getSession();
    const currentSession=sessionData?.session||null;
    if(!recoverySession && currentSession) recoverySession=currentSession;

    if(!recoverySession){
      toast('Le code de réinitialisation n’est plus valide. Demandez un nouveau code.');
      return;
    }

    if(currentSession?.user?.id!==recoverySession.user?.id){
      const {error:setSessionError}=await supabaseClient.auth.setSession({
        access_token:recoverySession.access_token,
        refresh_token:recoverySession.refresh_token
      });
      if(setSessionError){
        console.error('RECOVERY SESSION RESTORE BEFORE PASSWORD ERROR', {
          message:setSessionError?.message||null,
          code:setSessionError?.code||null,
          status:setSessionError?.status||null
        });
        toast('La session de récupération n’est plus valide. Demandez un nouveau code.');
        return;
      }
    }

    const {data:verifiedSessionData}=await supabaseClient.auth.getSession();
    const verifiedSession=verifiedSessionData?.session||null;
    if(!verifiedSession || verifiedSession.user?.id!==recoverySession.user?.id){
      toast('La session de récupération n’est plus valide. Demandez un nouveau code.');
      return;
    }
    passwordRecoverySession=verifiedSession;
  }catch(e){
    console.error('RECOVERY SESSION PREPARE ERROR',e);
    toast('Impossible de préparer la session de récupération. Demandez un nouveau code.');
    return;
  }

  const btn=document.getElementById('saveRecoveryBtn');
  if(btn){btn.disabled=true;btn.style.opacity='.7';btn.textContent='Enregistrement…';}
  const {error}=await supabaseClient.auth.updateUser({password:pw});
  if(error){
    console.error('UPDATE PASSWORD ERROR', {
      message:error?.message || null,
      code:error?.code || null,
      status:error?.status || null
    }, error);
    if(btn){btn.disabled=false;btn.style.opacity='';btn.textContent='Enregistrer le nouveau mot de passe';}
    toast(supabaseErrorFr(error,'Impossible de modifier le mot de passe.'));return;
  }

  /* Le changement de mot de passe ne nécessite pas de nouvelle connexion :
     le client Supabase conserve/rafraîchit la session authentifiée. On la
     revalide ici avant de rechercher le restaurant, afin de ne jamais
     rediriger vers un tableau de bord sans session exploitable. */
  const {data:sessionAfterUpdate}=await supabaseClient.auth.getSession();
  if(!sessionAfterUpdate?.session){
    if(btn){btn.disabled=false;btn.style.opacity='';btn.textContent='Enregistrer le nouveau mot de passe';}
    toast('Votre session de récupération a expiré. Demandez un nouveau code.');
    return;
  }

  currentUser=sessionAfterUpdate.session.user||currentUser;
  viewerIsStaff=true;
  const desiredSection=requestedDashSection()||'overview';
  state.dashSection=desiredSection;
  const lastRidKey='tg_last_restaurant_'+String(currentUser.id);
  let rid=null;
  let restaurantLoaded=false;
  try{ rid=localStorage.getItem(lastRidKey)||null; }catch(e){}

  try{
    if(rid){
      restaurantLoaded=await loadRestaurantCore(rid,true);
      if(!restaurantLoaded) rid=null;
    }
    if(!rid) rid=await findMyRestaurantId(currentUser.id);
    if(!rid){
      viewerIsStaff=false;
      if(btn){btn.disabled=false;btn.style.opacity='';btn.textContent='Enregistrer le nouveau mot de passe';}
      toast('Mot de passe modifié, mais aucun restaurant n’a été trouvé pour ce compte.');
      return;
    }

    try{ localStorage.setItem(lastRidKey,String(rid)); }catch(e){}
    if(!restaurantLoaded) restaurantLoaded=await loadRestaurantCore(rid,true);
    const access = restaurantLoaded ? await resolveRealAccess(rid) : null;
    if(!restaurantLoaded || !access){
      viewerIsStaff=false;
      if(btn){btn.disabled=false;btn.style.opacity='';btn.textContent='Enregistrer le nouveau mot de passe';}
      toast('Mot de passe modifié, mais votre restaurant est impossible à charger.');
      return;
    }

    passwordRecoveryEmail='';
    passwordRecoverySession=null;
    passwordRecoveryActive=false;
    if(btn){btn.disabled=false;btn.style.opacity='';btn.textContent='Enregistrer le nouveau mot de passe';}
    toast(ic('checkCircle',14)+' Mot de passe modifié avec succès.',true);
    closeLogin();
    hideRestoSplash();
    hideAuthCheckSplash();
    setView('dashboard');
    setDashSection(desiredSection);
    if(typeof window.syncAiVisibility==='function') window.syncAiVisibility();
    loadRestaurantSecondaryData(rid);
  }catch(e){
    console.error('Récupération du mot de passe — chargement du restaurant:',e);
    viewerIsStaff=false;
    if(btn){btn.disabled=false;btn.style.opacity='';btn.textContent='Enregistrer le nouveau mot de passe';}
    toast('Mot de passe modifié, mais impossible de charger votre espace. Vérifiez votre connexion Internet puis réessayez.');
  }
}
function showPasswordRecoveryFormFromSession(session){
  if(!session) return;
  passwordRecoveryActive = true;
  currentUser=session.user||currentUser;
  passwordRecoveryEmail=session.user?.email||passwordRecoveryEmail||'';
  if(document.getElementById('loginOverlay')) document.getElementById('loginOverlay').classList.remove('hidden');
  renderRecoveredPasswordScreen();
}
function togglePasswordVisibility(inputId, btn){
  const input = document.getElementById(inputId);
  if(!input) return;
  const showing = input.type === 'text';
  input.type = showing ? 'password' : 'text';
  btn.innerHTML = ic(showing?'eye':'eyeOff', 15);
  hydrateIcons(btn);
}
function passwordStrength(pw){
  if(!pw) return {score:0, label:'', color:'var(--cream-line)'};
  let score = 0;
  if(pw.length >= 8) score++;
  if(pw.length >= 12) score++;
  if(/[a-z]/.test(pw) && /[A-Z]/.test(pw)) score++;
  if(/[0-9]/.test(pw)) score++;
  if(/[^a-zA-Z0-9]/.test(pw)) score++;
  const levels = [
    {label:'Trop court', color:'var(--terracotta)'},
    {label:'Faible', color:'var(--terracotta)'},
    {label:'Moyen', color:'var(--amber-deep)'},
    {label:'Fort', color:'var(--forest)'},
    {label:'Très fort', color:'var(--forest)'},
  ];
  const idx = Math.min(score, 4);
  return {score: idx, label: pw.length < 8 ? 'Trop court' : levels[idx].label, color: pw.length < 8 ? 'var(--terracotta)' : levels[idx].color};
}
function renderPasswordStrength(pw, barId){
  const el = document.getElementById(barId);
  if(!el) return;
  const s = passwordStrength(pw);
  if(!pw){ el.innerHTML = ''; return; }
  el.innerHTML = `
    <div style="display:flex;gap:3px;margin-top:6px;margin-bottom:2px;">
      ${[0,1,2,3].map(i=>`<div style="height:3px;flex:1;border-radius:2px;background:${i < s.score ? s.color : 'var(--cream-line)'};"></div>`).join('')}
    </div>
    <p style="font-size:11px;color:${s.color};font-weight:600;">${s.label}</p>`;
}