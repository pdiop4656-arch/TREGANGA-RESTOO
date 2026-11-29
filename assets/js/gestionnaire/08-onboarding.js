/* TerangaResto — 08-onboarding (niveau gestionnaire). Extrait de index.html (a816971), ordre d'origine conservé. */


function generateUniqueSlug(name){
  const base = slugify(name) || 'mon-restaurant';
  let candidate = base;
  let n = 2;
  while(TAKEN_SLUGS_DEMO.includes(candidate)){
    candidate = `${base}-${n}`;
    n++;
  }
  return { base, slug: candidate, wasTaken: candidate !== base };
}

async function resolveUniqueSlugForRename(name, currentSlug){
  const base = slugify(name) || 'mon-restaurant';
  let candidate = base;
  for(let n=2; n<=1000; n++){
    if(candidate !== currentSlug){
      try{
        const {data:available, error} = await supabaseClient.rpc(
          'is_slug_available',
          {p_slug:candidate}
        );
        if(!error && available) return candidate;
      }catch(e){
        console.warn('Vérification du sous-domaine:', e);
      }
    }else{
      return candidate;
    }
    candidate = `${base}-${n}`;
  }
  return `${base}-${Date.now()}`;
}

function rememberPreviousSlug(previousSlug, nextSlug){
  if(!previousSlug || !nextSlug || previousSlug === nextSlug) return;
  const social = cleanSlugRedirects(RESTAURANT.social);
  const redirects = Array.isArray(social.slug_redirects) ? social.slug_redirects : [];
  const now = Date.now();
  const kept = redirects.filter(r => r.slug !== previousSlug);
  kept.push({
    slug: previousSlug,
    to_slug: nextSlug,
    created_at: now,
    expires_at: now + SLUG_REDIRECT_TTL_MS
  });
  RESTAURANT.social = {...social, slug_redirects: kept};
}

/* Vérification RÉELLE contre Supabase (pas seulement la petite liste
   locale ci-dessus, qui ne sert qu'à l'aperçu instantané pendant la
   saisie) — appelée juste avant la création effective du restaurant,
   pour ne jamais tenter un slug déjà pris par un AUTRE restaurant,
   y compris un restaurant encore en brouillon que RLS ne nous montre
   pas directement (voir is_slug_available dans supabase_schema.sql). */
async function resolveUniqueSlugForCreation(name){
  const base = slugify(name) || 'mon-restaurant';
  for(let n=1; n<=1000; n++){
    const candidate = n===1 ? base : `${base}-${n}`;
    try{
      const {data: available, error} = await supabaseClient.rpc('is_slug_available', {p_slug:candidate});
      if(!error && available) return candidate;
      if(error) console.error('is_slug_available:', error);
    }catch(e){
      console.error('is_slug_available:', e);
    }
  }
  return `${base}-${Date.now()}`;
}

/* ---------------- VÉRIFICATION E-MAIL DU COMPTE ----------------
   Après la création du compte, si Supabase demande une confirmation
   d'e-mail, l'utilisateur reste dans l'assistant et saisit directement
   le code reçu par e-mail. Aucun lien e-mail n'est nécessaire pour
   continuer l'onboarding. */
function renderOnboardingOtpScreen(){
  const card = document.getElementById('obCard');
  if(!card) return;

  const email = otpPendingEmail || obState.pendingEmail || obState.accountEmail || '';
  card.innerHTML = `
    <div class="text-center">
      <div style="display:flex;justify-content:center;color:var(--amber-deep);margin-bottom:12px;">${ic('mail',42)}</div>
      <h2 class="font-display" style="font-size:20px;margin-bottom:6px;">Vérifiez votre e-mail</h2>
      <p style="font-size:13px;color:var(--ink-soft);margin:0 auto 6px;max-width:390px;">
        Un code de vérification à 8 chiffres a été envoyé à
        <strong>${escapeHtml(email)}</strong>.
      </p>
      <p style="font-size:12px;color:var(--ink-faint);margin:0 auto 18px;max-width:390px;">
        Entrez le code reçu pour continuer la création de votre compte.
      </p>
      <input
        id="onboardingOtpInput"
        class="field-input"
        inputmode="numeric"
        autocomplete="one-time-code"
        maxlength="8"
        pattern="[0-9]{8}"
        placeholder="00000000"
        style="text-align:center;letter-spacing:.28em;font-size:24px;font-weight:800;max-width:280px;margin:0 auto 12px;"
        oninput="this.value=this.value.replace(/\\D/g,'').slice(0,8)"
        onkeydown="if(event.key==='Enter') verifyOnboardingOtp()">
      <button id="verifyOnboardingOtpBtn" class="btn btn-secondary btn-lg w-full" onclick="verifyOnboardingOtp()">
        Vérifier le code
      </button>
      <button id="resendOnboardingOtpBtn" class="btn btn-ghost w-full" style="margin-top:6px;" onclick="resendOnboardingConfirmationEmail()">
        <span id="resendOnboardingOtpLabel">Renvoyer le code</span>
      </button>
      <button class="btn btn-ghost w-full" style="margin-top:6px;" onclick="renderOnboarding()">
        Retour
      </button>
    </div>`;
  hydrateIcons(card);
  requestAnimationFrame(()=>document.getElementById('onboardingOtpInput')?.focus());
}

function startOnboardingOtpResendCountdown(seconds){
  if(otpResendInterval) clearInterval(otpResendInterval);
  otpResendTimer = Math.max(0, Number(seconds)||0);
  const tick = () => {
    const btn = document.getElementById('resendOnboardingOtpBtn');
    const label = document.getElementById('resendOnboardingOtpLabel');
    if(!btn || !label){
      if(otpResendInterval) clearInterval(otpResendInterval);
      otpResendInterval = null;
      return;
    }
    if(otpResendTimer > 0){
      btn.disabled = true;
      btn.style.opacity = '.55';
      label.textContent = `Renvoyer le code (${otpResendTimer}s)`;
      otpResendTimer--;
    }else{
      btn.disabled = false;
      btn.style.opacity = '';
      label.textContent = 'Renvoyer le code';
      clearInterval(otpResendInterval);
      otpResendInterval = null;
    }
  };
  tick();
  if(otpResendTimer > 0) otpResendInterval = setInterval(tick, 1000);
}

async function resendSignupOtp(){
  const email = (otpPendingEmail || obState.pendingEmail || obState.accountEmail || '').trim().toLowerCase();
  if(!email){ toast("Adresse e-mail introuvable."); return false; }

  const btn = document.getElementById('resendOnboardingOtpBtn');
  if(btn){ btn.disabled = true; btn.style.opacity = '.7'; }
  const {error} = await supabaseClient.auth.resend({
    type: 'signup',
    email,
    options: { emailRedirectTo:getPublicSiteOrigin() }
  });
  if(error){
    if(btn){ btn.disabled = false; btn.style.opacity = ''; }
    toast(supabaseErrorFr(error,'Impossible de renvoyer le code.'));
    return false;
  }
  startOnboardingOtpResendCountdown(30);
  toast('Un nouveau code de vérification a été envoyé à votre adresse e-mail.', true);
  return true;
}

async function verifyOnboardingOtp(){
  const token = (document.getElementById('onboardingOtpInput')?.value || '').trim();
  if(!/^\d{8}$/.test(token)){
    toast('Entrez le code de vérification à 8 chiffres reçu par e-mail.');
    return;
  }

  const email = (otpPendingEmail || obState.pendingEmail || obState.accountEmail || '').trim().toLowerCase();
  if(!email){
    toast("Adresse e-mail introuvable.");
    return;
  }

  const btn = document.getElementById('verifyOnboardingOtpBtn');
  if(btn){
    btn.disabled = true;
    btn.style.opacity = '.7';
    btn.textContent = 'Vérification…';
  }

  try{
    const {data, error} = await supabaseClient.auth.verifyOtp({
      email,
      token,
      type: 'signup'
    });

    if(error || !data?.user){
      if(btn){
        btn.disabled = false;
        btn.style.opacity = '';
        btn.textContent = 'Vérifier le code';
      }
      toast(supabaseErrorFr(error,'Code incorrect ou expiré.'));
      return;
    }

    currentUser = data.user;
    otpPendingEmail = email;
    obState.emailConfirmationPending = false;
    obState.pendingEmail = email;
    obState.step = 0;

    if(otpResendInterval) clearInterval(otpResendInterval);
    otpResendInterval = null;
    otpResendTimer = 0;

    clearPendingOnboarding();
    await completeSignupAfterAuth();
  }catch(e){
    console.error('Vérification e-mail du compte:', e);
    if(btn){
      btn.disabled = false;
      btn.style.opacity = '';
      btn.textContent = 'Vérifier le code';
    }
    toast('Impossible de vérifier le code. Vérifiez le code reçu puis réessayez.');
  }
}
function savePendingOnboarding(){
  // Les mots de passe restent uniquement en mémoire, jamais dans localStorage.
  // Cela efface aussi les anciennes copies lors de la prochaine sauvegarde.
  try{
    const safeState = {...obState, accountPassword:'', accountPassword2:''};
    localStorage.setItem(PENDING_ONBOARDING_KEY, JSON.stringify(safeState));
  }catch(e){ /* stockage indisponible — pas bloquant */ }
}
function savePendingOnboardingIfNeeded(){
  if(obState.emailConfirmationPending) savePendingOnboarding();
}
function clearPendingOnboarding(){
  try{ localStorage.removeItem(PENDING_ONBOARDING_KEY); }catch(e){ /* rien à nettoyer */ }
}
/* Reprise après confirmation d'e-mail : restaurer l'onboarding sans
   terminer automatiquement la création. Après confirmation, on revient
   à l'étape Restaurant (2/7) et le parcours continue normalement. */
async function tryResumePendingOnboarding(){
  if(!currentUser||resumingOnboarding)return !!currentUser;
  const saved=loadPendingOnboarding();if(!saved)return false;
  const savedEmail=(saved.pendingEmail||saved.accountEmail||'').toLowerCase();const sessionEmail=(currentUser.email||'').toLowerCase();
  if(savedEmail&&sessionEmail&&savedEmail!==sessionEmail)return false;
  resumingOnboarding=true;
  try{Object.assign(obState,saved,{emailConfirmationPending:false,pendingEmail:sessionEmail||saved.pendingEmail||saved.accountEmail});return await completeSignupAfterAuth();}
  finally{resumingOnboarding=false;}
}
function startOnboarding(){
  Object.assign(obState,{step:0,accountName:'',accountEmail:'',accountPassword:'',accountPassword2:'',restoName:'Mon restaurant',restoType:'Cuisine sénégalaise',city:'Dakar',phone:'',slug:null,obPrimary:'#E8871E',obSecondary:'#1F6B45',obTextColor:'#2B1810',logoPhoto:null,coverPhoto:null,galleryPhotos:[],address:'',deliveryEnabled:true,paymentToggles:{cash:true,on_delivery:true,wave:false,orange_money:false,card:false},plan:'free',billing:'monthly',paymentMethod:'',paying:false,emailConfirmationPending:false,pendingEmail:''});
  if(currentUser?.id){
    if(accessibleRestaurants.length)return;
  }
  setView('onboarding');renderOnboarding();
}
function obField(key,val){obState[key]=val;savePendingOnboarding();}
function obGoStep(){return;}
async function obNext(){
  if(obState.step!==0)return;
  const name=(document.getElementById('obAccountName')?.value||'').trim();
  const email=(document.getElementById('obAccountEmail')?.value||'').trim().toLowerCase();
  const password=document.getElementById('obAccountPassword')?.value||'';
  const password2=document.getElementById('obAccountPassword2')?.value||'';
  if(name.length<2){toast('Entrez votre nom complet.');return;}
  if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)){toast('Entrez une adresse e-mail valide.');return;}
  const passwordError=validateStrongPassword(password);if(passwordError){toast(passwordError);return;}
  if(password!==password2){toast('Les deux mots de passe ne correspondent pas.');return;}
  Object.assign(obState,{accountName:name,accountEmail:email,accountPassword:password,accountPassword2:password2,emailConfirmationPending:false,pendingEmail:email});
  savePendingOnboarding();
  setLoginVerifying(true,'obNextBtn','Création de votre compte…');
  try{
    const {data,error}=await supabaseClient.auth.signUp({email,password,options:{data:{full_name:name},emailRedirectTo:getPublicSiteOrigin()}});
    if(error){toast(supabaseErrorFr(error,'Impossible de créer votre compte.'));return;}
    if(data?.user && Array.isArray(data.user.identities) && data.user.identities.length===0){
      toast('Cette adresse e-mail est déjà associée à un compte. Connectez-vous ou utilisez la récupération du mot de passe.');
      return;
    }
    if(!data?.user?.id){toast('Supabase n’a pas confirmé la création du compte. Réessayez.');return;}
    currentUser=data.user;
    otpPendingEmail=email; otpPendingName=name;
    if(!data?.session){
      obState.emailConfirmationPending=true; obState.pendingEmail=email; savePendingOnboarding();
      renderOnboardingOtpScreen();
      startOnboardingOtpResendCountdown(30);
      return;
    }
    clearPendingOnboarding();
    await completeSignupAfterAuth();
  }catch(e){
    console.error('Création du compte:',e);
    toast('Impossible de créer le compte. Vérifiez vos informations puis réessayez.');
  }finally{
    setLoginVerifying(false,'obNextBtn');
  }
}
function obPrev(){return;}
async function createRestaurantFromOnboarding(){
  // Source de vérité pour owner_id : jamais la variable JS `currentUser`
  // (qui peut être en retard d'une frappe sur la vraie session — c'est
  // exactement ce qui provoquait "new row violates row-level security
  // policy for table restaurants", car owner_id envoyé ne correspondait
  // plus forcément à auth.uid() calculé côté serveur au moment de la
  // requête). On revalide la session EN DIRECT auprès de Supabase juste
  // avant l'INSERT, et on utilise exclusivement user.id — jamais un id
  // de démonstration, jamais une valeur locale mise en cache.
  const { data: userData, error: userError } = await supabaseClient.auth.getUser();
  const user = userData ? userData.user : null;
  if(userError || !user){
    toast("Session invalide ou expirée — reconnectez-vous puis reprenez la création de votre restaurant.");
    currentUser = null;
    closeLogin(); setLoginTab('login'); setView('landing');
    document.getElementById('loginOverlay')?.classList.remove('hidden');
    return null;
  }
  currentUser = user; // resynchronise la variable globale sur la vraie session

  // Vérification réelle avant CHAQUE création : les limites sont basées sur
  // les restaurants réellement possédés par le compte, jamais sur le navigateur.
  await loadAccessibleRestaurants(user.id);
  const ownedCountBeforeCreation = accessibleRestaurants.filter(r=>r.access_kind==='owner').length;
  if(ownedCountBeforeCreation >= 1){
    toast('Un seul restaurant est autorisé par compte.');
    return null;
  }

  // Le nouvel onboarding crée automatiquement le restaurant sur Gratuit.
  obState.plan='free'; obState.billing='monthly';
  RESTAURANT.created = true;
  RESTAURANT.createdAt = Date.now();
  state.plan = obState.plan;
  Object.assign(state.toggles, obState.paymentToggles);
  RESTAURANT.type = obState.restoType;
  RESTAURANT.city = obState.city;
  RESTAURANT.phone = obState.phone;
  RESTAURANT.address = obState.address;
  RESTAURANT.logoDataUrl = obState.logoPhoto;
  RESTAURANT.coverDataUrl = obState.coverPhoto;
  RESTAURANT.galleryPhotos = Array.isArray(obState.galleryPhotos) ? obState.galleryPhotos.filter(Boolean).slice(0,3) : [];
  RESTAURANT.social.galleryPhotos = RESTAURANT.galleryPhotos.slice();
  RESTAURANT.delivery.enabled = obState.deliveryEnabled;
  // Vérifié contre la VRAIE base juste avant l'insertion — jamais
  // seulement contre la petite liste locale utilisée pour l'aperçu
  // pendant la saisie (voir resolveUniqueSlugForCreation).
  RESTAURANT.slug = await resolveUniqueSlugForCreation(obState.restoName);
  if(!RESTAURANT.slug){
    toast('Ce nom est déjà utilisé pour un lien public. Choisissez un autre nom.');
    return null;
  }
  RESTAURANT.name = obState.restoName;
  applyThemeColors(obState.obPrimary, obState.obSecondary, obState.obTextColor);
  applyRestaurantName(obState.restoName);

  // Machine à états de l'abonnement — réelle, pas décorative :
  // 'plan' enregistre le CHOIX du client (Gratuit / Starter / Premium) ;
  // mais un forfait payant ne devient réellement actif
  // (subscription_status='active') qu'après confirmation RÉELLE du
  // paiement PayTech (voir paytech-webhook) — jamais au moment de la
  // simple sélection. En attendant cette confirmation, le statut est
  // 'pending_payment', et isPremiumActive()/isPaidPlanActive() restent
  // faux tant qu'il n'est pas passé à 'active'. Aucun essai gratuit
  // n'est accordé sur Starter/Premium, conformément à la consigne.
  RESTAURANT.billingCycle = obState.billing === 'annual' ? 'annual' : 'monthly';
  if(obState.plan === 'free'){
    RESTAURANT.subscriptionStatus = 'trialing';
    RESTAURANT.trialEndsAt = Date.now() + FREE_TRIAL_DAYS*86400000;
    RESTAURANT.currentPeriodEnd = null;
  } else {
    RESTAURANT.subscriptionStatus = 'pending_payment';
    RESTAURANT.trialEndsAt = null;
    RESTAURANT.currentPeriodEnd = null;
  }

  // Le nouveau restaurant doit être éligible à la checklist dès sa création.
  // On l'inscrit dans le social envoyé au RPC afin que l'état survive au
  // rechargement immédiat du restaurant depuis Supabase.
  restaurantSetupMeta={version:1,eligible:true,closed:false,completed:false,hoursConfigured:false,deliveryConfigured:false};
  syncRestaurantSetupMetaToSocial();

  // Création réelle du restaurant via une fonction RPC côté serveur
  // (voir create_my_restaurant dans supabase_schema.sql). Le client
  // n'envoie JAMAIS owner_id — la fonction calcule elle-même auth.uid()
  // à partir du token de LA REQUÊTE, ce qui rend structurellement
  // impossible le décalage "id local ≠ id réellement authentifié" qui
  // provoquait le rejet RLS "new row violates row-level security
  // policy for table restaurants". RLS reste pleinement actif ; cette
  // fonction est appelable avec la clé publishable normale, par un
  // utilisateur connecté uniquement — aucune clé service_role.
  let data, error;
  for(let attempt=0; attempt<3; attempt++){
    ({data, error} = await supabaseClient.rpc('create_my_restaurant', {
      p_name:RESTAURANT.name, p_slug:RESTAURANT.slug, p_type:RESTAURANT.type,
      p_logo_data_url:RESTAURANT.logoDataUrl, p_cover_data_url:RESTAURANT.coverDataUrl,
      p_primary_color:RESTAURANT.primary, p_secondary_color:RESTAURANT.secondary, p_text_color:RESTAURANT.textColor,
      p_address:RESTAURANT.address, p_city:RESTAURANT.city, p_phone:RESTAURANT.phone,
      p_hours:RESTAURANT.hours, p_delivery:RESTAURANT.delivery, p_social:RESTAURANT.social,
      p_payment_toggles:state.toggles, p_plan:state.plan,
      p_subscription_status:RESTAURANT.subscriptionStatus, p_billing_cycle:RESTAURANT.billingCycle,
      p_trial_ends_at: RESTAURANT.trialEndsAt ? new Date(RESTAURANT.trialEndsAt).toISOString() : null,
      p_current_period_end: RESTAURANT.currentPeriodEnd ? new Date(RESTAURANT.currentPeriodEnd).toISOString() : null,
    }));
    if(!error) break;
    if(error.code === '23505' && /slug/i.test(error.message||'')){
      toast('Ce nom est déjà utilisé. Choisissez un autre nom de restaurant.');
    }
    break; // aucune variante automatique : un restaurant = un nom/lien choisi explicitement
  }
  // La RPC renvoie un objet unique (type composite, pas SETOF) — mais
  // on gère aussi le cas où PostgREST le renverrait dans un tableau
  // d'un élément, selon la version.
  const restaurantRow = Array.isArray(data) ? data[0] : data;

  if(error || !restaurantRow){
    // On ne prétend JAMAIS que la création a réussi si Supabase l'a
    // refusée — pas de redirection vers le tableau de bord, pas de
    // toast de succès qui écraserait visuellement ce message d'erreur.
    // Le message affiché au client ne mentionne jamais "Supabase" —
    // c'est un détail d'infrastructure interne, pas quelque chose que
    // l'utilisateur a besoin de voir. Les fonctions RPC (comme
    // create_my_restaurant) renvoient déjà des messages rédigés pour
    // être lus directement par une personne (ex: "Ce compte a déjà un
    // restaurant."), donc on les affiche tels quels plutôt que de les
    // envelopper dans une phrase technique.
    RESTAURANT.created = false;
    toast(error ? supabaseErrorFr(error,"Le restaurant n'a pas pu être enregistré. Réessayez dans un instant.") : "Le restaurant n'a pas pu être enregistré. Réessayez dans un instant.");
    return null;
  }

  RESTAURANT.id = restaurantRow.id;
  activeRestaurantId=String(RESTAURANT.id);
  restaurantSetupMeta={version:1,eligible:true,closed:false,completed:false,hoursConfigured:false,deliveryConfigured:false};
  syncRestaurantSetupMetaToSocial();
  // Nouveau restaurant : WhatsApp est le canal de réception par défaut.
  // Le destinataire est le numéro du restaurant (jamais un numéro commun de la plateforme) ;
  // sans numéro valide, le serveur renvoie needs_configuration et le gestionnaire est prévenu.
  RESTAURANT.orderNotificationChannel = 'whatsapp';
  RESTAURANT.orderNotificationWhatsappRecipients = [];
  Promise.resolve(supabaseClient.functions.invoke('send-order-whatsapp-notification', {
    body:{action:'ensure_default', restaurant_id:RESTAURANT.id}
  })).then(result=>{
    if(result?.error || result?.data?.error) console.warn('Notification WhatsApp — destinataire par défaut:', result.error || result.data.error);
    else if(Array.isArray(result?.data?.recipients)){
      RESTAURANT.orderNotificationWhatsappRecipients = result.data.recipients;
      if(result.data.needs_configuration || !result.data.recipients.length) toast("Ajoutez le numéro WhatsApp qui recevra vos commandes dans Paramètres › Général.");
    }
  }).catch(error=>console.warn('Notification WhatsApp — destinataire par défaut:', error));
  // Par défaut, l'adresse de réception des commandes est celle du compte créateur.
  // Elle devient ensuite indépendante et modifiable depuis Paramètres après vérification.
  RESTAURANT.orderNotificationEmail = (currentUser?.email || '').toLowerCase();
  RESTAURANT.orderNotificationEmailVerified = !!RESTAURANT.orderNotificationEmail;
  RESTAURANT.orderNotificationEmailPending = '';

  // Publication réelle en base avant d'ouvrir le tableau de bord.
  RESTAURANT.isPublished = true;
  RESTAURANT.aiEnabled = true;
  try{ localStorage.setItem('tg_ai_enabled_'+String(RESTAURANT.id),'1'); }catch(e){}
  // Si aucune couverture n'a été fournie pendant l'inscription, utiliser
  // une couverture existante de la bibliothèque intégrée. Une couverture
  // choisie par le restaurateur reste prioritaire.
  if(!RESTAURANT.coverDataUrl && Array.isArray(LIBRARY_ITEMS) && LIBRARY_ITEMS[0]?.photo){
    RESTAURANT.coverDataUrl = LIBRARY_ITEMS[0].photo;
  }
  const {data:publishedRow,error:publishError} = await supabaseClient
    .from('restaurants')
    .update({is_published:true})
    .eq('id',RESTAURANT.id)
    .select('id,is_published')
    .maybeSingle();
  if(publishError || !publishedRow?.id || publishedRow.is_published !== true){
    RESTAURANT.created = false;
    toast('Le restaurant a été créé, mais sa publication n’a pas pu être confirmée. Réessayez dans un instant.');
    return null;
  }
  RESTAURANT.isPublished = true;

  // Zéro produit créé automatiquement pour un nouveau restaurant.
  PRODUCTS.length = 0;

  viewerIsStaff = true;
  subscribeToOrdersRealtime(RESTAURANT.id);
  subscribeToReviewsRealtime(RESTAURANT.id);

  // Le restaurant vient d’être réellement créé par create_my_restaurant.
  // Les synchronisations secondaires ne doivent jamais bloquer l’accès au dashboard.
  void (async()=>{
    try{
      const initialPersisted=await persistRestaurant();
      if(!initialPersisted){
        console.warn('Synchronisation initiale du restaurant non confirmée après sa création.');
      }
    }catch(e){
      console.warn('Synchronisation initiale du restaurant:',e);
    }

    try{
      const catRows = Object.entries(catsState).map(([key,label],i) => ({
        restaurant_id: RESTAURANT.id, key, label, sort_order:i,
      }));
      if(catRows.length){
        const {error:catErr} = await supabaseClient.from('categories').insert(catRows);
        if(catErr) console.warn('Catégories par défaut non enregistrées:', catErr);
      }
    }catch(e){
      console.warn('Données secondaires de création du restaurant:',e);
    }
  })();

  // L’id retourné par create_my_restaurant est la preuve de la création réelle.
  // On retourne immédiatement la ligne afin que completeSignupAfterAuth()
  // puisse charger le restaurant et ouvrir le dashboard sans reconnexion.
  return restaurantRow;
}

/* Écran affiché tant que l'e-mail n'est pas confirmé : les données
   sont déjà sauvegardées et, après confirmation, l'utilisateur reprend
   au début de l'étape Restaurant sans création automatique. */
function renderOnboardingEmailPendingScreen(){
  otpPendingEmail=obState.pendingEmail||obState.accountEmail;
  otpPendingName=obState.accountName||'';
  otpPendingSource='onboarding';
  renderOnboardingOtpScreen();
}
async function resendOnboardingConfirmationEmail(){
  otpPendingEmail=obState.pendingEmail||obState.accountEmail;
  otpPendingName=obState.accountName||'';
  otpPendingSource='onboarding';
  return resendSignupOtp();
}

function validateStrongPassword(pw){
  if(pw.length < 8) return 'Le mot de passe doit contenir au moins 8 caractères.';
  if(!/[A-Z]/.test(pw)) return 'Ajoutez au moins une lettre majuscule.';
  if(!/[a-z]/.test(pw)) return 'Ajoutez au moins une lettre minuscule.';
  if(!/\d/.test(pw)) return 'Ajoutez au moins un chiffre.';
  return '';
}


async function finishOnboarding(){
  if(obState.emailConfirmationPending){renderOnboardingEmailPendingScreen();return;}
  await completeSignupAfterAuth();
}
async function createRestaurantAndPay(){
  const ambassadorCodeForThisCheckout = window.trAmbassadorGetCode ? window.trAmbassadorGetCode('obPayBtn') : '';
  if(obState.emailConfirmationPending){
    savePendingOnboarding();
    renderOnboardingEmailPendingScreen();
    return;
  }
  const planName = obState.plan==='pro' ? 'Premium' : 'Starter';
  const cycle = obState.billing === 'annual' ? 'annual' : 'monthly';
  const price = priceForPlanCycle(obState.plan, cycle);
  const paymentMethod = String(obState.paymentMethod||'').trim();
  const customerName = String(obState.accountName||'').trim();
  const customerPhone = String(obState.phone||'').replace(/\D/g,'');
  const clientDevice = window.matchMedia('(max-width: 900px)').matches ? 'mobile' : 'desktop';
  if(!['Wave','Orange Money'].includes(paymentMethod)){
    trPayTechNotice('Choisissez Wave ou Orange Money pour continuer.','error');
    return;
  }
  const btn = document.getElementById('obPayBtn');
  if(btn){ btn.disabled = true; btn.innerHTML = 'Création de votre restaurant…'; }

  const row = await createRestaurantFromOnboarding();
  if(!row){
    if(btn){ btn.disabled = false; btn.innerHTML = `${ic('externalLink',15)} Payer ${fmt(price)}`; hydrateIcons(); }
    return;
  }
  clearPendingOnboarding();

  if(btn) btn.innerHTML = 'Préparation du paiement PayTech…';
  const checkoutIdempotencyKey = getPayTechCheckoutAttemptKey(RESTAURANT.id, obState.plan, cycle, ambassadorCodeForThisCheckout);
  const ambassadorOffer = window.trAmbassadorGetOffer ? window.trAmbassadorGetOffer('obPayBtn', ambassadorCodeForThisCheckout, obState.plan, cycle) : {base_amount:price,discount_amount:0,amount:price,offer_quote_checked:!ambassadorCodeForThisCheckout,offer_quote_code:ambassadorCodeForThisCheckout};
  savePayTechReturnSection('abonnement');
  // Le montant réellement facturé est déterminé côté serveur par
  // paytech-checkout à partir de "plan" (le forfait explicitement
  // choisi ici, jamais une valeur fixe côté client) — cette fonction
  // La fonction Edge valide toujours le forfait et son montant côté serveur ;
  // le parcours mobile lui transmet en plus le moyen et les informations client.
  const { data, error } = await supabaseClient.functions.invoke('paytech-checkout', {
    body: {
      restaurant_id: RESTAURANT.id,
      plan: obState.plan,
      billing_cycle: cycle,
      target_payment: paymentMethod,
      customer_name: customerName,
      customer_phone: customerPhone,
      client_device: clientDevice,
      ambassador_code: ambassadorCodeForThisCheckout,
      expected_base_amount: ambassadorOffer.base_amount,
      expected_discount_amount: ambassadorOffer.discount_amount,
      expected_amount: ambassadorOffer.amount,
      offer_quote_checked: ambassadorOffer.offer_quote_checked,
      offer_quote_code: ambassadorOffer.offer_quote_code,
      checkout_idempotency_key: checkoutIdempotencyKey,
    },
  });
  const mobileRedirectUrl = clientDevice === 'mobile' && isSafeHttpUrl(data?.mobile_redirect_url) ? data.mobile_redirect_url : '';
  const paymentUrl = mobileRedirectUrl || data?.redirect_url;
  if(!error && data?.checkout_state === 'offer_changed'){
    try { window.sessionStorage.setItem('tr_ambassador_checkout_code_v1', ambassadorCodeForThisCheckout); } catch {}
    abonSelectedPlan = obState.plan === 'pro' ? 'pro' : 'starter';
    abonSelectedCycle = cycle;
    viewerIsStaff = true;
    setView('dashboard');
    setDashSection('abonnement');
    toast('Le code ou le montant a changé pendant la vérification. Vérifiez le nouveau tarif affiché, puis cliquez de nouveau sur le paiement.');
    return;
  }
  if(!error && data?.checkout_state === 'previous_checkout_requires_cancel'){
    try { window.sessionStorage.setItem('tr_ambassador_checkout_code_v1', ambassadorCodeForThisCheckout); } catch {}
    trSavePendingPayTechPlanIntent(RESTAURANT.id,obState.plan,cycle,ambassadorCodeForThisCheckout);
    abonSelectedPlan = obState.plan === 'pro' ? 'pro' : 'starter';
    abonSelectedCycle = cycle;
    viewerIsStaff = true;
    setView('dashboard');
    setDashSection('abonnement');
    abonPaymentMethod = paymentMethod;
    abonCustomerName = customerName;
    abonCustomerPhone = customerPhone;
    trShowPendingPayTechChoice(data,{plan:obState.plan,cycle,requestedAmount:Number(ambassadorOffer.amount??price)});
    return;
  }
  if(error || !data || !paymentUrl){
    if(String(data?.code||'')==='PREVIOUS_CHECKOUT_STILL_UNRESOLVED'||String(data?.checkout_state||'')==='indeterminate'||!data||error){
      trSavePendingPayTechPlanIntent(RESTAURANT.id,obState.plan,cycle,ambassadorCodeForThisCheckout);
    }
    trClearIntentIfPayTechReportsPreviousPaymentPaid(data,RESTAURANT.id);
    explainPayTechCheckoutFailure(
      data, error, RESTAURANT.id, obState.plan, cycle,
      "Impossible de démarrer le paiement PayTech. Votre restaurant a été créé et son site public est accessible ; le forfait payant reste en attente de paiement. Vous pouvez reprendre depuis Abonnement.",
      ambassadorCodeForThisCheckout
    );
    viewerIsStaff = true;
    setView('dashboard');
    setDashSection('abonnement');
    return;
  }
  // Ne pas supprimer la clé ici : la redirection peut échouer ou la réponse
  // peut ne pas être reçue côté navigateur. Le serveur garde la même URL dans
  // un stockage privé et la prochaine action peut reprendre cette tentative.
  window.location.href = paymentUrl;
}

function renderOnboarding(){
  const p=document.getElementById('obProgress');if(p)p.innerHTML='<div class="flex items-center" style="padding:2px 0 16px;"><span style="height:28px;width:28px;border-radius:999px;background:var(--amber-deep);color:#fff;display:flex;align-items:center;justify-content:center;font-size:11px;font-weight:700;">1</span><span style="height:1px;flex:1;background:var(--cream-line);margin-left:8px;"></span></div>';
  const c=document.getElementById('obCard');if(c){c.innerHTML=obStepHtml();hydrateIcons(c);}
}
function updateSlugPreview(){
  const el = document.getElementById('obSlugPreview');
  if(!el) return;
  const name = obState.restoName.trim();
  if(!name){
    el.innerHTML = `<p style="font-size:11.5px;color:var(--ink-faint);">Votre adresse publique apparaîtra ici — générée automatiquement.</p>`;
    return;
  }
  const { candidate, wasTaken } = (() => {
    const r = generateUniqueSlug(name);
    return { candidate: r.slug, wasTaken: r.wasTaken };
  })();
  obState.slug = candidate;
  el.innerHTML = `
    <div style="display:flex;align-items:center;gap:7px;font-size:12.5px;">
      ${ic('link',13,{stroke:'var(--forest)'})}
      <span style="color:var(--ink-soft);">Votre sous-domaine, une fois publié :</span>
      <span class="font-tabular" style="font-weight:600;overflow-wrap:anywhere;">${publicRestaurantUrl(candidate)}</span>
    </div>
    ${wasTaken ? `<p style="font-size:11px;color:var(--amber-deep);margin-top:4px;">« ${slugify(name)} » est déjà pris — nous avons généré cette variante disponible.</p>` : ''}`;
  hydrateIcons(el);
}

function obStepHtml(){
  const o=obState;
  return `<h2 class="font-display" style="font-size:19px;margin-bottom:4px;">Créez votre compte</h2><p style="font-size:12.5px;color:var(--ink-soft);margin-bottom:18px;">Après confirmation du code reçu par e-mail, votre restaurant sera créé automatiquement et vous arriverez directement dans le dashboard.</p><label class="field-label">Nom complet</label><input class="field-input" id="obAccountName" style="margin-bottom:12px;" placeholder="Fatou Diop" value="${escapeAttr(o.accountName)}" oninput="obField('accountName',this.value)"><label class="field-label">E-mail</label><input class="field-input" id="obAccountEmail" style="margin-bottom:12px;" type="email" inputmode="email" autocomplete="email" placeholder="vous@restaurant.sn" value="${escapeAttr(o.accountEmail)}" oninput="obField('accountEmail',this.value)"><label class="field-label">Mot de passe</label><div style="position:relative;"><input class="field-input" id="obAccountPassword" type="password" placeholder="8 caractères minimum" style="padding-right:40px;margin-bottom:5px;" value="${escapeAttr(o.accountPassword)}" oninput="obField('accountPassword',this.value);renderPasswordStrength(this.value,'obPwStrength')"><button type="button" onclick="togglePasswordVisibility('obAccountPassword',this)" style="position:absolute;right:10px;top:50%;transform:translateY(-50%);color:var(--ink-faint);">${ic('eye',15)}</button></div><div id="obPwStrength" style="margin-bottom:10px;"></div><label class="field-label">Confirmation du mot de passe</label><input class="field-input" id="obAccountPassword2" type="password" placeholder="••••••••" style="margin-bottom:16px;" value="${escapeAttr(o.accountPassword2||'')}" oninput="obState.accountPassword2=this.value"><button id="obNextBtn" class="btn btn-secondary btn-lg w-full" onclick="obNext()">Créer mon compte</button>`;
}
function addOnboardingGalleryPhotos(){
  const existing=Array.isArray(obState.galleryPhotos)?obState.galleryPhotos.filter(Boolean):[];
  const remaining=Math.max(0,3-existing.length);
  if(!remaining){ toast('Vous avez déjà ajouté 3 photos supplémentaires.'); return; }
  triggerMultipleImagePicker(remaining,(dataUrls)=>{
    obState.galleryPhotos=existing.concat(dataUrls).filter(Boolean).slice(0,3);
    renderOnboarding();
  }, TR_MEDIA_SIDES.galerie);
}
function pickOnboardingGallery(index){
  const slot=Number(index);
  if(!Number.isInteger(slot)||slot<0||slot>2) return;
  triggerImagePicker((dataUrl)=>{
    if(!Array.isArray(obState.galleryPhotos)) obState.galleryPhotos=[];
    obState.galleryPhotos[slot]=dataUrl;
    obState.galleryPhotos=obState.galleryPhotos.filter(Boolean).slice(0,3);
    renderOnboarding();
  }, TR_MEDIA_SIDES.galerie);
}

function obTogglePayMethod(m){
  if(m==='wave' || m==='orange_money'){
    obState.paymentToggles[m]=false;
    toast(ic('lock',14)+' '+PAYMENT_LABELS[m]+' nécessite le forfait Premium.', true);
    renderOnboarding();
    return;
  }
  obState.paymentToggles[m] = !obState.paymentToggles[m];
  renderOnboarding();
}

function obNav(showBack){
  return `<div class="flex gap-3" style="margin-top:22px;">
    ${showBack?`<button class="btn btn-outline" onclick="obPrev()">${ic('arrowLeft',16)}</button>`:''}
    <button class="btn btn-secondary" id="obNextBtn" style="flex:1;" onclick="obNext()">Continuer ${ic('arrowRight',16)}</button>
  </div>`;
}
function obNavBackOnly(){ return `<button class="btn btn-outline w-full" onclick="obPrev()">${ic('arrowLeft',15)} Retour</button>`; }
