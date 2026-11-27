/* TerangaResto — 04-connexion (niveau gestionnaire). Extrait de index.html (a816971), ordre d'origine conservé. */

function goToAnchor(id){
  setView('landing');
  const jump=()=>{ const el=document.getElementById(id); if(el) el.scrollIntoView({behavior:'smooth'}); };
  if(document.readyState==='loading') document.addEventListener('DOMContentLoaded',jump,{once:true});
  else requestAnimationFrame(jump);
}
function closeMobileNav(){ document.getElementById('gnavTabs').classList.remove('mobile-open'); }
function openLogin(tab){ document.getElementById('loginOverlay').classList.remove('hidden'); setLoginTab(tab||'login'); }
function closeLogin(){ document.getElementById('loginOverlay').classList.add('hidden'); }
/* État de vérification visible DANS la modale (jamais un délai
   artificiel — dure exactement le temps des vraies requêtes réseau en
   cours). Désactive le bouton pour empêcher un second clic pendant la
   vérification. Réutilisable pour n'importe quel bouton de la modale
   (connexion, acceptation d'invitation...). */
function setLoginVerifying(on, btnId, label){
  const btn = document.getElementById(btnId || 'loginSubmitBtn');
  if(!btn) return;
  if(on){
    btn.dataset.originalLabel = btn.innerHTML;
    btn.disabled = true;
    btn.style.opacity = '.7';
    btn.innerHTML = `${ic('loader',15,{className:'spin'})} ${label || 'Vérification de vos informations…'}`;
    hydrateIcons(btn);
  } else {
    btn.disabled = false;
    btn.style.opacity = '';
    if(btn.dataset.originalLabel) btn.innerHTML = btn.dataset.originalLabel;
  }
}
function setLoginTab(tab){
  loginTab = tab;
  if(tab==='login') passwordRecoveryActive = false;
  ['login','signup','invite'].forEach(t=>{
    const btn = document.getElementById('loginTab'+t.charAt(0).toUpperCase()+t.slice(1));
    if(btn){ btn.className = t===tab ? 'btn btn-sm' : 'btn btn-sm btn-ghost'; btn.style.background = t===tab ? '#fff' : ''; }
  });
  const body = document.getElementById('loginTabBody');
  if(tab==='login'){
    body.innerHTML = `
      <p style="font-size:12.5px;color:var(--ink-soft);text-align:center;margin-bottom:18px;">Pour les restaurateurs qui ont déjà un compte.</p>
      <label class="field-label">E-mail</label>
      <input class="field-input" id="loginEmail" type="email" inputmode="email" autocomplete="email" autocapitalize="none" spellcheck="false" placeholder="vous@restaurant.sn" style="margin-bottom:12px;">
      <label class="field-label">Mot de passe</label>
      <div style="position:relative;margin-bottom:8px;">
        <input class="field-input" id="loginPassword" type="password" placeholder="••••••••" style="padding-right:40px;">
        <button type="button" onclick="togglePasswordVisibility('loginPassword',this)" style="position:absolute;right:10px;top:50%;transform:translateY(-50%);color:var(--ink-faint);">${ic('eye',15)}</button>
      </div>
      <a href="#" onclick="sendPasswordReset();return false;" style="font-size:11.5px;color:var(--amber-ink);">Mot de passe oublié ?</a>
      <button id="loginSubmitBtn" class="btn btn-secondary btn-lg w-full" onclick="submitLogin()" style="margin-top:14px;">Se connecter</button>`;
  } else if(tab==='signup'){
    body.innerHTML = `
      <p style="font-size:12.5px;color:var(--ink-soft);text-align:center;margin-bottom:18px;">Créez votre compte pour ensuite créer votre restaurant.</p>
      <label class="field-label">Nom complet</label>
      <input class="field-input" id="signupName" placeholder="Fatou Diop" style="margin-bottom:12px;">
      <label class="field-label">E-mail</label>
      <input class="field-input" id="signupEmail" type="email" inputmode="email" autocomplete="email" autocapitalize="none" spellcheck="false" placeholder="vous@restaurant.sn" style="margin-bottom:12px;">
      <label class="field-label">Mot de passe</label>
      <div style="position:relative;">
        <input class="field-input" id="signupPassword" type="password" placeholder="8 caractères minimum" style="padding-right:40px;" oninput="renderPasswordStrength(this.value,'signupPwStrength')">
        <button type="button" onclick="togglePasswordVisibility('signupPassword',this)" style="position:absolute;right:10px;top:50%;transform:translateY(-50%);color:var(--ink-faint);">${ic('eye',15)}</button>
      </div>
      <div id="signupPwStrength" style="margin-bottom:10px;"></div>
      <label class="field-label">Confirmer le mot de passe</label>
      <input class="field-input" id="signupPassword2" type="password" placeholder="••••••••" style="margin-bottom:16px;">
      <button id="signupSubmitBtn" class="btn btn-secondary btn-lg w-full" onclick="submitSignup()">Créer mon compte</button>
      <p style="font-size:11px;color:var(--ink-faint);text-align:center;margin-top:14px;">Une fois le compte créé, vous continuez vers la création de votre restaurant.</p>`;
  } else {
    body.innerHTML = `
      <p style="font-size:12.5px;color:var(--ink-soft);text-align:center;margin-bottom:18px;">Vous avez été invité(e) à rejoindre un restaurant sur TerangaResto.</p>
      <label class="field-label">Adresse e-mail invitée</label>
      <input class="field-input" id="inviteEmail" type="email" inputmode="email" autocomplete="email" autocapitalize="none" spellcheck="false" placeholder="vous@exemple.com" style="margin-bottom:12px;">
      <label class="field-label">Code d'invitation</label>
      <input class="field-input" id="inviteCode" placeholder="TR-XXXXXX" style="margin-bottom:12px;text-transform:uppercase;">
      <button id="inviteSubmitBtn" class="btn btn-secondary btn-lg w-full" onclick="submitInviteAccept()">Accepter l'invitation</button>
      <p style="font-size:11px;color:var(--ink-faint);text-align:center;margin-top:14px;">Votre e-mail et votre code sont vérifiés de manière sécurisée avant l'accès à l'espace invité.</p>`;
  }
  hydrateIcons(body);
}

function showDashboardBootScreen(section='overview'){
  viewerIsStaff = true;
  state.dashSection = DASH_URL_ALIASES[section] ? section : 'overview';
  setView('dashboard');
  const el = document.getElementById('dashContent');
  if(el){
    el.innerHTML = `<div class="empty-state" style="max-width:460px;margin:40px auto;text-align:center;">${ic('loader',28,{className:'spin',stroke:'var(--amber-deep)'})}<h2 class="font-display" style="font-size:18px;margin-top:14px;">Chargement de votre espace…</h2><p style="font-size:13px;color:var(--ink-soft);margin-top:6px;">Connexion réussie. Vos données arrivent…</p></div>`;
    hydrateIcons(el);
  }
}


async function submitSignup(){
  const name=(document.getElementById('signupName')?.value||'').trim();
  const email=(document.getElementById('signupEmail')?.value||'').trim().toLowerCase();
  const password=document.getElementById('signupPassword')?.value||'';
  const password2=document.getElementById('signupPassword2')?.value||'';
  if(!name||!email||!password||!password2){toast('Complétez toutes les informations pour créer votre compte.');return;}
  const pwError=validateStrongPassword(password);if(pwError){toast(pwError);return;}
  if(password!==password2){toast('Les deux mots de passe ne correspondent pas.');return;}
  setLoginVerifying(true,'signupSubmitBtn','Création de votre compte…');
  try{
    const {data,error}=await supabaseClient.auth.signUp({email,password,options:{data:{name},emailRedirectTo:getPublicSiteOrigin()}});
    const alreadyExists=!!(data?.user&&Array.isArray(data.user.identities)&&data.user.identities.length===0);
    if(error||alreadyExists){toast(alreadyExists?'Ce compte existe déjà. Connectez-vous avec cet e-mail.':supabaseErrorFr(error,'Impossible de créer ce compte.'));return;}
    Object.assign(obState,{step:0,accountName:name,accountEmail:email,accountPassword:password,emailConfirmationPending:!data.session,pendingEmail:email,plan:'free',billing:'monthly'});
    otpPendingEmail=email;otpPendingName=name;otpPendingSource='onboarding';
    if(!data.session){savePendingOnboarding();closeLogin();setView('onboarding');renderOnboardingOtpScreen();startOnboardingOtpResendCountdown(30);return;}
    currentUser=data.user;obState.emailConfirmationPending=false;closeLogin();await completeSignupAfterAuth();
  }catch(e){console.error('Création du compte:',e);toast('Impossible de créer votre compte. Vérifiez votre connexion Internet puis réessayez.');}
  finally{setLoginVerifying(false,'signupSubmitBtn');}
}
async function submitLogin(){
  const email=(document.getElementById('loginEmail')?.value||'').trim().toLowerCase();
  const password=document.getElementById('loginPassword')?.value||'';
  if(!email||!password){toast('Entrez votre e-mail et votre mot de passe.');return;}
  setLoginVerifying(true);
  try{
    const {data,error}=await supabaseClient.auth.signInWithPassword({email,password});
    if(error) throw error;
    if(!data?.user?.id) throw new Error('La connexion n’a pas retourné de compte valide.');
    currentUser=data.user;viewerIsStaff=true;state.dashSection=requestedDashSection()||'overview';
    if(isAdminRouteRequested()){
      await initializeAdminConsole();
      return;
    }
    const rows=await loadAccessibleRestaurants(data.user.id);
    if(!rows.length){viewerIsStaff=false;closeLogin();startOnboarding();return;}
    const last=(()=>{try{return localStorage.getItem('tg_last_restaurant_'+String(data.user.id));}catch(e){return null;}})();
    const target=rows.find(r=>String(r.id)===String(last))||rows.find(r=>r.access_kind==='owner')||rows[0];
    const switched=await switchActiveRestaurant(target.id,state.dashSection);
    if(!switched) throw new Error('L’accès au restaurant n’a pas pu être confirmé. Réessayez.');
    closeLogin();hideRestoSplash();hideAuthCheckSplash();toast('Connecté — bienvenue sur votre tableau de bord.');
  }catch(e){
    console.error('Connexion — chargement des restaurants:',e);
    viewerIsStaff=false;
    toast(supabaseErrorFr(e,'Impossible de charger votre espace. Réessayez.'));
  }finally{
    setLoginVerifying(false);
  }
}
async function submitInviteAccept(){
  const email = document.getElementById('inviteEmail')?.value.trim().toLowerCase() || '';
  const code = document.getElementById('inviteCode')?.value.trim().toUpperCase() || '';
  if(!email || !code){
    toast('Complétez l’e-mail et le code d’invitation.');
    return;
  }

  setLoginVerifying(true, 'inviteSubmitBtn', 'Vérification de votre invitation…');

  try{
    const {data:result, error:functionError} = await supabaseClient.functions.invoke('accept-staff-invite', {
      body:{ email, code }
    });

    if(functionError){
      throw functionError;
    }

    if(!result?.session?.access_token || !result?.session?.refresh_token || !result?.restaurant_id){
      throw new Error('Réponse d’acceptation incomplète.');
    }

    const {data:sessionData, error:sessionError} = await supabaseClient.auth.setSession({
      access_token: result.session.access_token,
      refresh_token: result.session.refresh_token
    });

    if(sessionError || !sessionData?.session?.user){
      throw sessionError || new Error('La session invitée n’a pas pu être établie.');
    }

    currentUser = sessionData.session.user;
    viewerIsStaff = true;

    // Relecture obligatoire depuis Supabase après authentification :
    // restaurant_id, rôle et permissions ne viennent jamais du navigateur.
    const access = await resolveRealAccess(result.restaurant_id,currentUser.id);
    if(!access || access.kind !== 'staff'){
      await signOutSupabase();
      throw new Error('L’accès personnel associé à cette invitation n’a pas pu être confirmé.');
    }

    state.dashSection = firstAllowedSection();

    const loaded = await loadRestaurantCore(access.restaurantId, true, true);
    if(!loaded){
      throw new Error('L’espace du restaurant n’a pas pu être chargé.');
    }
    setLoginVerifying(false, 'inviteSubmitBtn');
    closeLogin();
    hideRestoSplash();
    hideAuthCheckSplash();
    setView('dashboard');
    setDashSection(firstAllowedSection());
    try{ localStorage.setItem('tg_last_restaurant_' + String(currentUser.id), String(access.restaurantId)); }catch(e){}
    if(typeof window.syncAiVisibility==='function') window.syncAiVisibility();
    loadRestaurantCatalogSecondaryData(access.restaurantId);
    loadRestaurantSecondaryData(access.restaurantId);
    toast(`Invitation acceptée — bienvenue, accès ${access.role}.`);
  }catch(e){
    console.error('Acceptation invitation:', e);
    setLoginVerifying(false, 'inviteSubmitBtn');
    toast(supabaseErrorFr(e, 'E-mail ou code d’invitation incorrect.'));
  }
}

async function signOutSupabase(){
  try{
    const {error}=await supabaseClient.auth.signOut({scope:'local'});
    if(error) throw error;
  }finally{
    // Ne jamais conserver un ancien espace privé visible en mémoire après la déconnexion.
    currentUser = null;
    accessibleRestaurants = [];
    activeRestaurantId = null;
    viewerIsStaff = false;
    const dashContent=document.getElementById('dashContent');
    if(dashContent) dashContent.replaceChildren();
  }
}
