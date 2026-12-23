/* TerangaResto — 15-ambassadeurs (niveau partage). Extrait de index.html (a816971), ordre d'origine conservé. */

(function(){
  const API='ambassador-api';
  let taOtpResendInterval=null;
  let taRecoveryResendInterval=null;
  let taRecoveryEmail='';
  let taRecoveryResendAt=0;
  let taRecoverySession=null;
  let taState={mode:'public',busy:false,profile:null,data:null,adminTab:'overview',adminSearch:'',adminStatus:'',adminPage:1,adminPageSize:20,adminTotal:0,adminWithdrawalPage:1,adminWithdrawalPageSize:20,adminWithdrawalTotal:0,adminDetail:null,adminDetailId:null,adminDetailPages:{referrals:1,ledger:1,withdrawals:1},withdrawals:null,pendingSignup:null,otpResendAvailableAt:0,pages:{referrals:1,ledger:1,withdrawals:1,notifications:1},openPanels:{taSettingsPanel:false,taStatsPanel:false,taHistoryPanel:false}};
  let taRealtimeChannel=null,taRealtimeProfileId='',taRealtimeRefreshTimer=0,taRealtimeRefreshBusy=false;
  let taAdminRealtimeChannel=null,taAdminRealtimeRefreshTimer=0,taAdminRealtimeRefreshBusy=false;
  function esc(v){return String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}
  function money(v){return new Intl.NumberFormat('fr-FR',{maximumFractionDigits:0}).format(Number(v)||0)+' FCFA';}
  function date(v){if(!v)return '—';const d=new Date(v);return Number.isNaN(d.getTime())?'—':d.toLocaleDateString('fr-FR',{day:'2-digit',month:'short',year:'numeric'});}
  async function call(action,args={}){
    const {data:s,error:se}=await supabaseClient.auth.getSession();
    if(se)throw se;
    const token=s?.session?.access_token;
    if(!token){const e=new Error('Connectez-vous puis réessayez.');e.code='AUTH_REQUIRED';throw e;}
    const {data,error}=await supabaseClient.functions.invoke(API,{body:{action,...args},headers:{Authorization:'Bearer '+token}});
    if(error){
      // Supabase Functions often exposes non-2xx JSON only through error.context.
      // Preserve the server error code so PROFILE_NOT_FOUND and other typed cases work.
      let payload=data||null;
      try{const context=error.context;if(!payload&&context&&typeof context.clone==='function')payload=await context.clone().json();}catch{}
      if(payload&&(payload.code||payload.message)){const err=new Error(payload.message||error.message||'Opération refusée.');err.code=payload.code||null;throw err;}
      throw new Error(error.message||'Service momentanément indisponible.');
    }
    if(!data?.ok){const err=new Error(data?.message||'Opération refusée.');err.code=data?.code||null;throw err;}
    return data.result;
  }
  function root(){return document.getElementById('view-ambassadors');}
  function setContent(html){
    document.body.classList.toggle('ta-ambassador-dashboard-mode',['dashboard','onboarding','signup','login','otp','recovery-otp','recovery-new-password','suspended'].includes(taState.mode));
    const adminRoot=taState.mode==='admin'&&document.getElementById('trAdminContent');
    if(adminRoot){adminRoot.innerHTML='<div class="ta-admin-scope"><div class="ta-wrap">'+html+'</div></div>';return;}
    const r=root();if(r)r.innerHTML='<div class="ta-wrap">'+html+'</div>';
  }
  function topBack(){return '<div style="margin-bottom:18px"><button class="ta-btn secondary" onclick="trAmbassadorPublic()">← Retour à TerangaResto</button></div>';}
  const AMBASSADOR_RETURN_KEY='tr_ambassador_resume_v4';
  function setAmbassadorResume(value){try{if(value)localStorage.setItem(AMBASSADOR_RETURN_KEY,'1');else localStorage.removeItem(AMBASSADOR_RETURN_KEY);}catch{}}
  function hasAmbassadorResume(){try{return localStorage.getItem(AMBASSADOR_RETURN_KEY)==='1';}catch{return false;}}
  async function currentAuthSession(){const {data,error}=await supabaseClient.auth.getSession();if(error)throw error;return data?.session||null;}
  async function enterAmbassadorView(){
    taState.mode='public';
    try{
      const session=await currentAuthSession();
      if(session?.user?.id){await loadDashboard();return;}
    }catch(e){console.warn('ambassador session restore',e?.message||'');}
    taState.mode='public';renderPublic();
  }
  window.trAmbassadorPublic=()=>{setView('ambassadors');};
  window.trAmbassadorAuth=(mode)=>{taState.mode=mode;renderAuth(mode);};
  window.trAmbassadorLogout=async()=>{
    // Only this explicit action clears the ambassador return marker and the local Supabase session.
    setAmbassadorResume(false);
    try{await supabaseClient.auth.signOut({scope:'local'});}catch(e){console.error('ambassador sign-out failed',e?.message||'');}
    taState.mode='public';taState.profile=null;taState.data=null;taState.pendingSignup=null;
    document.body.classList.remove('ta-ambassador-dashboard-mode');renderPublic();
  };
  window.trAmbassadorSubmitAuth=async(mode)=>{
    const email=(document.getElementById('taEmail')?.value||'').trim().toLowerCase();
    const password=document.getElementById('taPassword')?.value||'';
    const passwordConfirm=document.getElementById('taPasswordConfirm')?.value||'';
    const msg=document.getElementById('taAuthMsg');const btn=document.getElementById('taAuthSubmit');
    if(msg)msg.textContent='';if(btn){btn.disabled=true;btn.textContent=mode==='signup'?'Création du compte…':'Connexion…';}
    try{
      if(!email||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))throw new Error('Entrez une adresse e-mail valide.');
      const passwordError=validateStrongPassword(password);if(passwordError)throw new Error(passwordError);
      if(mode==='signup'){
        if(password!==passwordConfirm)throw new Error('Les deux mots de passe ne correspondent pas.');
        const session=await currentAuthSession();
        if(session?.user?.id){
          const activeEmail=String(session.user.email||'').trim().toLowerCase();
          if(activeEmail&&activeEmail!==email)throw new Error('Un autre compte est déjà connecté dans ce navigateur. Déconnectez-vous volontairement avant de créer un autre compte.');
          await trAmbassadorActivateAccount();return;
        }
        const {data,error}=await supabaseClient.auth.signUp({email,password,options:{emailRedirectTo:getPublicSiteOrigin()}});
        if(error)throw error;
        const user=data?.user||null;
        if(!user)throw new Error("Supabase n’a pas retourné le compte. Vérifiez l’adresse e-mail puis réessayez.");
        if(Array.isArray(user.identities)&&user.identities.length===0){
          if(msg)msg.textContent='Cette adresse est déjà associée à un compte. S’il s’agit de votre compte ambassadeur, connectez-vous. S’il s’agit d’un compte restaurant, créez votre compte ambassadeur avec une autre adresse e-mail : les deux comptes sont séparés.';
          return;
        }
        if(data?.session&&(user.email_confirmed_at||user.confirmed_at)){
          const created=await call('register',{});taState.profile=created.profile||null;setAmbassadorResume(true);await routeAfterAmbassadorProfile(created.profile);return;
        }
        taState.pendingSignup={email};taState.otpResendAvailableAt=Date.now()+30000;
        renderOtp('Votre compte a été préparé. Saisissez le code envoyé à votre adresse e-mail pour continuer.');
      }else{
        const {data,error}=await supabaseClient.auth.signInWithPassword({email,password});if(error)throw error;
        const session=data?.session;if(!session?.user?.id)throw new Error('La connexion n’a pas établi de session. Réessayez.');
        await loadDashboard();
      }
    }catch(e){if(msg)msg.textContent=supabaseErrorFr(e,e?.message||'Impossible de continuer.');}
    finally{const current=document.getElementById('taAuthSubmit');if(current){current.disabled=false;current.textContent=mode==='signup'?'Créer mon compte':'Se connecter';}}
  };
  async function renderAuth(mode){
    taState.mode=mode;
    setContent(`<main class="ta-v4-auth"><button type="button" class="ta-v4-back" onclick="trAmbassadorPublic()">← Retour</button><section class="ta-v4-auth-card"><span class="ta-v4-eyebrow">TERANGARESTO · ESPACE PARTENAIRE</span><h1>${mode==='signup'?'Créer mon compte':'Bon retour'}</h1><p class="ta-v4-lead">${mode==='signup'?'Créez votre accès avec votre adresse e-mail. Après confirmation, vous pourrez compléter votre profil si vous le souhaitez.':'Retrouvez votre espace, vos commissions et vos demandes de retrait.'}</p><label for="taEmail">Adresse e-mail</label><input class="ta-field" id="taEmail" type="email" autocomplete="email" placeholder="vous@exemple.com" required><label for="taPassword">Mot de passe</label><div class="ta-v4-password"><input class="ta-field" id="taPassword" type="password" autocomplete="${mode==='signup'?'new-password':'current-password'}" placeholder="8 caractères minimum" minlength="8" required><button type="button" class="ta-v4-show" onclick="trAmbassadorTogglePassword()">Afficher</button></div>${mode==='signup'?'<label for="taPasswordConfirm">Confirmer le mot de passe</label><input class="ta-field" id="taPasswordConfirm" type="password" autocomplete="new-password" minlength="8" placeholder="Saisissez-le à nouveau" required onkeydown="if(event.key===\'Enter\')trAmbassadorSubmitAuth(\'signup\')"><p class="ta-v4-help">Votre code ambassadeur sera attribué automatiquement. Votre nom, votre profil et vos informations de réseaux sociaux pourront être ajoutés après confirmation, sans obligation.</p>':'<p class="ta-v4-forgot"><a href="#" onclick="trAmbassadorForgotPassword();return false">Mot de passe oublié ?</a></p>'}<button id="taAuthSubmit" type="button" class="ta-v4-primary" onclick="trAmbassadorSubmitAuth('${mode}')">${mode==='signup'?'Créer mon compte':'Se connecter'}</button><p id="taAuthMsg" class="ta-v4-status" aria-live="polite"></p><p class="ta-v4-switch">${mode==='signup'?'Vous avez déjà un compte ?':'Pas encore de compte ?'} <a href="#" onclick="trAmbassadorAuth('${mode==='signup'?'login':'signup'}');return false">${mode==='signup'?'Se connecter':'Créer un compte'}</a></p></section></main>`);
  }
  // Récupération du mot de passe ambassadeur : même service Supabase Auth
  // que le reste de TerangaResto, rendu dans la vue ambassadeur sans détourner le formulaire principal.
  window.trAmbassadorForgotPassword=async()=>{
    const email=(document.getElementById('taEmail')?.value||'').trim().toLowerCase();
    const msg=document.getElementById('taAuthMsg');
    if(!email||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)){
      if(msg)msg.textContent='Saisissez votre adresse e-mail, puis cliquez sur « Mot de passe oublié ? ».';
      document.getElementById('taEmail')?.focus();return;
    }
    const link=document.querySelector('#view-ambassadors .ta-v4-forgot a, #view-ambassadors .ta-forgot-password a');
    if(link){link.setAttribute('aria-disabled','true');link.style.pointerEvents='none';link.style.opacity='.6';link.textContent='Envoi du code…';}
    try{
      const {error}=await supabaseClient.auth.resetPasswordForEmail(email,{redirectTo:getPublicSiteOrigin()});
      if(error)throw error;
      taRecoveryEmail=email;
      taRecoveryResendAt=Date.now()+30000;
      renderAmbassadorRecoveryOtp('Demande acceptée. Consultez votre boîte de réception et vos courriers indésirables.');
      startAmbassadorRecoveryCountdown(30);
    }catch(e){
      if(msg)msg.textContent=supabaseErrorFr(e,'Impossible d’envoyer le code de réinitialisation. Réessayez plus tard.');
      if(link){link.setAttribute('aria-disabled','false');link.style.pointerEvents='';link.style.opacity='';link.textContent='Mot de passe oublié ?';}
    }
  };
  function startAmbassadorRecoveryCountdown(seconds=30){
    if(taRecoveryResendInterval)clearInterval(taRecoveryResendInterval);
    let remaining=Math.max(0,Math.ceil(Number(seconds)||0));
    const tick=()=>{
      const btn=document.getElementById('taRecoveryResendBtn');
      const label=document.getElementById('taRecoveryResendLabel');
      if(!btn||!label){if(taRecoveryResendInterval)clearInterval(taRecoveryResendInterval);taRecoveryResendInterval=null;return;}
      btn.disabled=remaining>0;btn.style.opacity=remaining>0?'.55':'';btn.style.cursor=remaining>0?'not-allowed':'';
      label.textContent=remaining>0?`Renvoyer le code (${remaining}s)`:'Renvoyer le code';
      if(remaining<=0){if(taRecoveryResendInterval)clearInterval(taRecoveryResendInterval);taRecoveryResendInterval=null;return;}
      remaining--;
    };
    tick();if(remaining>0)taRecoveryResendInterval=setInterval(tick,1000);
  }
  function renderAmbassadorRecoveryOtp(message=''){
    taState.mode='recovery-otp';
    setContent(topBack()+`<div class="ta-card ta-recovery-card"><p class="ta-eyebrow">Sécurité du compte</p><h1 style="font-size:clamp(28px,4vw,38px);margin:16px 0 8px">Réinitialiser le mot de passe</h1><p class="ta-muted" style="margin-bottom:20px">Un code de réinitialisation a été demandé pour <b>${esc(taRecoveryEmail)}</b>. Saisissez le code reçu pour choisir un nouveau mot de passe.</p><label for="taRecoveryOtp">Code de vérification</label><input class="ta-field" id="taRecoveryOtp" inputmode="numeric" autocomplete="one-time-code" maxlength="8" pattern="[0-9]{8}" placeholder="Code à 8 chiffres" oninput="this.value=this.value.replace(/\\D/g,'').slice(0,8)" onkeydown="if(event.key==='Enter')trAmbassadorVerifyRecoveryOtp()"><button id="taRecoveryVerifyBtn" class="ta-btn" onclick="trAmbassadorVerifyRecoveryOtp()">Vérifier le code</button><button id="taRecoveryResendBtn" class="ta-btn secondary" style="margin-left:8px" onclick="trAmbassadorResendRecoveryOtp()"><span id="taRecoveryResendLabel">Renvoyer le code</span></button><p id="taRecoveryMsg" class="ta-muted" aria-live="polite" style="margin-top:12px">${esc(message)}</p><p class="ta-muted" style="margin-top:14px">Le code expire. Si vous ne le recevez pas, vérifiez les courriers indésirables avant de demander un nouvel envoi.</p><button class="ta-btn secondary" style="margin-top:10px" onclick="trAmbassadorBackToLogin()">Retour à la connexion</button></div>`);
    startAmbassadorRecoveryCountdown(Math.max(0,Math.ceil((taRecoveryResendAt-Date.now())/1000)));
    requestAnimationFrame(()=>document.getElementById('taRecoveryOtp')?.focus());
  }
  window.trAmbassadorResendRecoveryOtp=async()=>{
    const msg=document.getElementById('taRecoveryMsg');
    const wait=Math.ceil((taRecoveryResendAt-Date.now())/1000);
    if(wait>0){startAmbassadorRecoveryCountdown(wait);if(msg)msg.textContent=`Patientez encore ${wait} seconde(s) avant de renvoyer le code.`;return;}
    const btn=document.getElementById('taRecoveryResendBtn');if(btn)btn.disabled=true;
    if(msg)msg.textContent='Demande de renvoi en cours…';
    try{
      const {error}=await supabaseClient.auth.resetPasswordForEmail(taRecoveryEmail,{redirectTo:getPublicSiteOrigin()});
      if(error)throw error;
      taRecoveryResendAt=Date.now()+30000;startAmbassadorRecoveryCountdown(30);
      if(msg)msg.textContent='Demande d’envoi acceptée. Consultez votre boîte de réception et vos courriers indésirables.';
    }catch(e){
      if(msg)msg.textContent=supabaseErrorFr(e,'Impossible de renvoyer le code de réinitialisation.');
      if(btn){btn.disabled=false;btn.style.opacity='';btn.style.cursor='';}
    }
  };
  window.trAmbassadorVerifyRecoveryOtp=async()=>{
    const token=(document.getElementById('taRecoveryOtp')?.value||'').trim();
    const msg=document.getElementById('taRecoveryMsg');
    const btn=document.getElementById('taRecoveryVerifyBtn');
    if(!/^\d{8}$/.test(token)){if(msg)msg.textContent='Entrez le code de réinitialisation à 8 chiffres.';return;}
    if(btn){btn.disabled=true;btn.textContent='Vérification…';}
    try{
      const {data,error}=await supabaseClient.auth.verifyOtp({email:taRecoveryEmail,token,type:'recovery'});
      if(error)throw error;
      if(!data?.session)throw new Error('Supabase n’a pas établi la session de récupération. Demandez un nouveau code.');
      taRecoverySession=data.session;
      const {data:sessionData}=await supabaseClient.auth.getSession();
      if(!sessionData?.session||sessionData.session.user?.id!==data.session.user?.id){
        const {error:setError}=await supabaseClient.auth.setSession({access_token:data.session.access_token,refresh_token:data.session.refresh_token});
        if(setError)throw setError;
      }
      if(taRecoveryResendInterval)clearInterval(taRecoveryResendInterval);taRecoveryResendInterval=null;
      renderAmbassadorNewPassword();
    }catch(e){
      if(msg)msg.textContent=supabaseErrorFr(e,'Code incorrect ou expiré. Vérifiez le code et réessayez.');
      if(btn){btn.disabled=false;btn.textContent='Vérifier le code';}
    }
  };
  function renderAmbassadorNewPassword(){
    taState.mode='recovery-new-password';
    setContent(topBack()+`<div class="ta-card ta-recovery-card"><p class="ta-eyebrow">Sécurité du compte</p><h1 style="font-size:clamp(28px,4vw,38px);margin:16px 0 8px">Choisir un nouveau mot de passe</h1><p class="ta-muted" style="margin-bottom:20px">Votre code est vérifié. Choisissez maintenant un mot de passe d’au moins 8 caractères.</p><label for="taNewRecoveryPassword">Nouveau mot de passe</label><input class="ta-field" id="taNewRecoveryPassword" type="password" autocomplete="new-password" minlength="8" placeholder="8 caractères minimum"><label for="taNewRecoveryPasswordConfirm">Confirmer le nouveau mot de passe</label><input class="ta-field" id="taNewRecoveryPasswordConfirm" type="password" autocomplete="new-password" minlength="8" placeholder="Saisissez-le à nouveau" onkeydown="if(event.key==='Enter')trAmbassadorSaveRecoveredPassword()"><button class="ta-btn" onclick="trAmbassadorSaveRecoveredPassword()">Enregistrer le nouveau mot de passe</button><p id="taRecoverySaveMsg" class="ta-muted" aria-live="polite" style="margin-top:12px"></p></div>`);
    requestAnimationFrame(()=>document.getElementById('taNewRecoveryPassword')?.focus());
  }
  window.trAmbassadorSaveRecoveredPassword=async()=>{
    const pw=document.getElementById('taNewRecoveryPassword')?.value||'';
    const pw2=document.getElementById('taNewRecoveryPasswordConfirm')?.value||'';
    const msg=document.getElementById('taRecoverySaveMsg');
    if(pw.length<8){if(msg)msg.textContent='Le nouveau mot de passe doit contenir au moins 8 caractères.';return;}
    if(pw!==pw2){if(msg)msg.textContent='Les deux mots de passe ne correspondent pas.';return;}
    if(msg)msg.textContent='Enregistrement…';
    try{
      const {error}=await supabaseClient.auth.updateUser({password:pw});
      if(error)throw error;
      if(taRecoveryResendInterval)clearInterval(taRecoveryResendInterval);taRecoveryResendInterval=null;
      // A password change is not an explicit logout. Keep the valid Supabase
      // session and immediately restore the ambassador area; only the logout
      // action below is allowed to clear the persistent session/return marker.
      taRecoveryEmail='';taRecoverySession=null;taRecoveryResendAt=0;
      setAmbassadorResume(true);
      await loadDashboard();
      toast('Votre mot de passe a été modifié. Votre session reste ouverte.');
    }catch(e){if(msg)msg.textContent=supabaseErrorFr(e,'Impossible d’enregistrer le nouveau mot de passe.');}
  };
  window.trAmbassadorBackToLogin=()=>{
    if(taRecoveryResendInterval)clearInterval(taRecoveryResendInterval);taRecoveryResendInterval=null;
    taRecoveryEmail='';taRecoverySession=null;taRecoveryResendAt=0;renderAuth('login');
  };

  window.trAmbassadorTogglePassword=()=>{
    const input=document.getElementById('taPassword');
    const button=document.querySelector('#view-ambassadors .ta-v4-show, #view-ambassadors .ta-password-toggle');
    if(!input||!button)return;
    const reveal=input.type==='password';
    input.type=reveal?'text':'password';
    button.setAttribute('aria-pressed',String(reveal));
    button.setAttribute('aria-label',reveal?'Masquer le mot de passe':'Afficher le mot de passe');
    button.setAttribute('title',reveal?'Masquer le mot de passe':'Afficher le mot de passe');
    button.textContent=reveal?'Masquer':'Afficher';
    button.style.opacity='1';
  };

  window.trAmbassadorPasswordStrength=(input)=>{
    const pw=String(input?.value||'');
    let score=0;
    if(pw.length>=8)score++;
    if(pw.length>=12)score++;
    if(/[a-z]/.test(pw)&&/[A-Z]/.test(pw))score++;
    if(/\d/.test(pw))score++;
    if(/[^A-Za-z0-9\s]/.test(pw))score++;
    const label=document.getElementById('taStrengthLabel'),bar=document.getElementById('taStrengthBar');
    let level='weak',name='Faible';
    if(!pw){level='weak';name='Non évaluée';}
    else if(score<=1){level='weak';name='Faible';}
    else if(score<=2){level='medium';name='Moyenne';}
    else if(score<=4){level='strong';name='Forte';}
    else{level='verystrong';name='Très forte';}
    if(label)label.textContent=name;
    if(bar){bar.dataset.level=level;bar.style.width=(pw?Math.max(10,score*20):0)+'%';}
    return {score,level,label:name};
  };
  function startAmbassadorOtpResendCountdown(seconds=30){
    if(taOtpResendInterval)clearInterval(taOtpResendInterval);
    let remaining=Math.max(0,Math.ceil(Number(seconds)||0));
    const tick=()=>{
      const btn=document.getElementById('taResendOtpBtn');
      const label=document.getElementById('taResendOtpLabel');
      if(!btn||!label){if(taOtpResendInterval)clearInterval(taOtpResendInterval);taOtpResendInterval=null;return;}
      btn.disabled=remaining>0;
      btn.style.opacity=remaining>0?'.55':'';
      btn.style.cursor=remaining>0?'not-allowed':'';
      label.textContent=remaining>0?`Renvoyer le code (${remaining}s)`:'Renvoyer le code';
      if(remaining<=0){if(taOtpResendInterval)clearInterval(taOtpResendInterval);taOtpResendInterval=null;return;}
      remaining--;
    };
    tick();
    if(remaining>0)taOtpResendInterval=setInterval(tick,1000);
  }
  function renderOtp(message=''){
    const pending=taState.pendingSignup;
    if(!pending){renderAuth('signup');return;}
    taState.mode='otp';
    const remaining=Math.max(0,Math.ceil((Number(taState.otpResendAvailableAt||0)-Date.now())/1000));
    setContent(`<main class="ta-v4-auth"><button type="button" class="ta-v4-back" onclick="trAmbassadorPublic()">← Retour</button><section class="ta-v4-auth-card"><span class="ta-v4-eyebrow">CONFIRMATION DU COMPTE</span><h1>Vérifiez votre e-mail</h1><p class="ta-v4-lead">Un code à 8 chiffres a été demandé pour <b>${esc(pending.email)}</b>. Saisissez-le ci-dessous. Vérifiez aussi les courriers indésirables.</p><label for="taOtpToken">Code de confirmation</label><input class="ta-field" id="taOtpToken" type="text" inputmode="numeric" autocomplete="one-time-code" maxlength="8" pattern="[0-9]{8}" placeholder="12345678" oninput="this.value=this.value.replace(/\\D/g,'').slice(0,8)" onkeydown="if(event.key==='Enter')trAmbassadorVerifyOtp()"><button id="taVerifyOtpBtn" class="ta-v4-primary" style="width:100%;margin-top:14px" onclick="trAmbassadorVerifyOtp()">Vérifier le code</button><button id="taResendOtpBtn" class="ta-v4-secondary" style="width:100%;margin-top:8px" onclick="trAmbassadorResendOtp()"><span id="taResendOtpLabel">Renvoyer le code</span></button><p id="taOtpMsg" class="ta-v4-status" aria-live="polite">${esc(message)}</p><p class="ta-v4-footnote">Après confirmation, votre espace s’ouvrira automatiquement. Les informations de profil supplémentaires sont facultatives.</p></section></main>`);
    startAmbassadorOtpResendCountdown(remaining);
    requestAnimationFrame(()=>document.getElementById('taOtpToken')?.focus());
  }
  window.trAmbassadorVerifyOtp=async()=>{
    const pending=taState.pendingSignup;const token=(document.getElementById('taOtpToken')?.value||'').trim();
    const msg=document.getElementById('taOtpMsg');const btn=document.getElementById('taVerifyOtpBtn');
    if(!pending){if(msg)msg.textContent='Cette demande a expiré. Recommencez la création du compte.';return;}
    if(!/^\d{8}$/.test(token)){if(msg)msg.textContent='Entrez le code à 8 chiffres reçu par e-mail.';return;}
    if(msg)msg.textContent='Vérification du code…';if(btn){btn.disabled=true;btn.textContent='Vérification…';}
    try{
      const {data,error}=await supabaseClient.auth.verifyOtp({email:pending.email,token,type:'signup'});
      if(error||!data?.user)throw error||new Error('Code incorrect ou expiré.');
      let session=data.session||null;
      if(!session){const {data:current}=await supabaseClient.auth.getSession();session=current?.session||null;}
      if(!session||session.user?.id!==data.user.id){
        if(data.session){const {error:setError}=await supabaseClient.auth.setSession({access_token:data.session.access_token,refresh_token:data.session.refresh_token});if(setError)throw setError;session=data.session;}
      }
      if(!session||session.user?.id!==data.user.id)throw new Error('Adresse confirmée, mais la session ne s’est pas ouverte. Connectez-vous avec votre compte.');
      taState.pendingSignup=null;
      if(taOtpResendInterval)clearInterval(taOtpResendInterval);taOtpResendInterval=null;
      setAmbassadorResume(true);
      try{
        const created=await call('register',{});taState.profile=created.profile||null;
        await routeAfterAmbassadorProfile(created.profile);
      }catch(profileError){
        // The OTP is already consumed and the Auth session is valid. Never ask for
        // that one-time code again; show the retryable activation path instead.
        await loadDashboard();
        toast('Adresse confirmée. Votre profil peut être activé dès que le service est disponible.');
      }
    }catch(e){if(msg)msg.textContent=supabaseErrorFr(e,e?.message||'Impossible de vérifier le code.');if(btn){btn.disabled=false;btn.textContent='Vérifier le code';}}
  };
  window.trAmbassadorResendOtp=async()=>{
    const pending=taState.pendingSignup;
    const msg=document.getElementById('taOtpMsg');
    const btn=document.getElementById('taResendOtpBtn');
    if(!pending){if(msg)msg.textContent='La demande de vérification a expiré. Recommencez l’inscription.';return;}
    const waitMs=Number(taState.otpResendAvailableAt||0)-Date.now();
    if(waitMs>0){
      startAmbassadorOtpResendCountdown(Math.ceil(waitMs/1000));
      if(msg)msg.textContent='Patientez jusqu’à la fin du compte à rebours avant de demander un nouveau code.';
      return;
    }
    if(btn){btn.disabled=true;btn.style.opacity='.65';btn.style.cursor='not-allowed';}
    if(msg)msg.textContent='Demande de renvoi en cours…';
    try{
      const {error}=await supabaseClient.auth.resend({type:'signup',email:pending.email,options:{emailRedirectTo:(typeof getPublicSiteOrigin==='function'?getPublicSiteOrigin():window.location.origin)}});
      if(error)throw error;
      taState.otpResendAvailableAt=Date.now()+30000;
      startAmbassadorOtpResendCountdown(30);
      if(msg)msg.textContent='La demande de renvoi a été acceptée. Consultez votre boîte de réception et vos courriers indésirables.';
    }catch(e){
      const raw=String(e?.message||'');
      if(msg)msg.textContent=/rate.?limit|too many|after.*second|email rate/i.test(raw)
        ?'Trop de demandes rapprochées. Attendez un instant avant de réessayer.'
        :raw||'Impossible de renvoyer le code pour le moment. Vérifiez la configuration e-mail Supabase si le problème persiste.';
      if(btn){btn.disabled=false;btn.style.opacity='';btn.style.cursor='';}
    }
  };
  window.trAmbassadorCreateProfile=async()=>window.trAmbassadorActivateAccount();
  window.trAmbassadorActivateAccount=async()=>{
    const msg=document.getElementById('taActivationMsg');
    if(msg)msg.textContent='Préparation de votre espace…';
    try{
      const created=await call('register',{});taState.profile=created.profile||null;setAmbassadorResume(true);
      await routeAfterAmbassadorProfile(created.profile);
    }catch(e){if(msg)msg.textContent=e.message||'Impossible d’activer le profil.';}
  };
  async function renderPublic(){
    setContent(`<section class="ta-hero">
      <div class="ta-hero-copy">
        <span class="ta-eyebrow">Le programme partenaire</span>
        <h1 style="margin-top:18px">Faites grandir les restaurants. <span style="color:#a66c16">Gagnez avec eux.</span></h1>
        <p>Recommandez TerangaResto aux restaurants de votre réseau. Quand un restaurant règle un abonnement admissible avec votre code, vous recevez une commission calculée sur le paiement réellement confirmé.</p>
        <div class="ta-hero-pills"><span>20 % de commission</span><span>Code permanent</span><span>Retrait dès 2 000 FCFA</span></div>
        <div class="ta-row" style="margin-top:25px"><button class="ta-btn" onclick="trAmbassadorAuth('signup')">Devenir ambassadeur <span aria-hidden="true">→</span></button><button class="ta-btn secondary" onclick="trAmbassadorAuth('login')">Se connecter</button></div>
        <p class="ta-muted" style="font-size:12px;margin-top:13px">Inscription gratuite. Aucun revenu garanti : tout dépend des abonnements admissibles réellement payés.</p>
      </div>
      <div class="ta-hero-visual" aria-label="Schéma du fonctionnement du programme ambassadeur">
        <div class="ta-hero-schematic">
          <div class="ta-schematic-heading"><span class="ta-schematic-mark" aria-hidden="true">✦</span><div><strong>Comment ça fonctionne</strong><span>Les étapes de votre recommandation</span></div></div>
          <div class="ta-schematic-flow">
            <div class="ta-schematic-step"><span class="ta-schematic-icon" aria-hidden="true">01</span><div><strong>Votre code ambassadeur</strong><span>Le restaurant saisit votre code</span></div><span class="ta-schematic-check" aria-hidden="true">✓</span></div>
            <div class="ta-schematic-connector" aria-hidden="true"></div>
            <div class="ta-schematic-step"><span class="ta-schematic-icon" aria-hidden="true">02</span><div><strong>Paiement confirmé</strong><span>L’abonnement est vérifié côté serveur</span></div><span class="ta-schematic-check" aria-hidden="true">✓</span></div>
            <div class="ta-schematic-connector" aria-hidden="true"></div>
            <div class="ta-schematic-step ta-schematic-step-result"><span class="ta-schematic-icon" aria-hidden="true">03</span><div><strong>Votre commission</strong><span>Calculée sur le montant admissible payé</span></div><b>20 %</b></div>
          </div>
          <p class="ta-schematic-footnote">Schéma explicatif · aucune donnée ni aucun gain simulé n’est présenté comme réel.</p>
        </div>
      </div>
    </section>

    <section class="ta-section">
      <div class="ta-section-head"><span class="ta-eyebrow">Simple et transparent</span><h2 style="font-size:clamp(26px,3.5vw,38px);margin-top:14px">Une recommandation. Un paiement confirmé. Une commission.</h2><p>Le code ambassadeur identifie la recommandation : il ne réduit pas le prix du restaurant. Le serveur calcule la commission après confirmation du paiement.</p></div>
      <div class="ta-steps">
        <article class="ta-step"><h3 style="font-size:18px">Créez votre compte</h3><p>Inscrivez-vous avec votre nom, votre e-mail et un mot de passe, puis confirmez l’adresse grâce au code à 8 chiffres reçu.</p></article>
        <article class="ta-step"><h3 style="font-size:18px">Recevez votre code</h3><p>Votre code permanent est rattaché à votre profil. Transmettez-le aux restaurateurs que vous accompagnez.</p></article>
        <article class="ta-step"><h3 style="font-size:18px">Le restaurant paie</h3><p>Le restaurateur saisit le code avant son paiement d’abonnement. Le prix du forfait ne change pas.</p></article>
        <article class="ta-step"><h3 style="font-size:18px">La commission est calculée</h3><p>Une commission de 20 % est calculée sur le montant admissible réellement payé et confirmé côté serveur.</p></article>
        <article class="ta-step"><h3 style="font-size:18px">Suivez vos résultats</h3><p>Consultez les restaurants associés, le détail de vos commissions, vos bonus et vos demandes de retrait.</p></article>
        <article class="ta-step"><h3 style="font-size:18px">Demandez un retrait</h3><p>À partir de 2 000 FCFA disponibles, envoyez une demande. L’équipe vérifie puis effectue le versement manuellement.</p></article>
      </div>
    </section>

    <section class="ta-section">
      <div class="ta-section-head"><span class="ta-eyebrow">Les montants</span><h2 style="font-size:clamp(26px,3.5vw,38px);margin-top:14px">Combien rapporte un abonnement ?</h2><p>Le calcul est basé sur les tarifs mensuels actuels et le taux de commission de 20 %.</p></div>
      <div class="ta-rates">
        <article class="ta-rate-card"><div><div class="ta-rate-label">Forfait Starter</div><div class="ta-rate-price">4 000 FCFA <span style="font-size:13px;font-weight:600;color:#776c5f">/ mois</span></div><p class="ta-muted" style="margin-top:7px">20 % du tarif mensuel avant remise ambassadeur</p></div><div class="ta-rate-commission">800 FCFA</div></article>
        <article class="ta-rate-card"><div><div class="ta-rate-label">Forfait Premium</div><div class="ta-rate-price">8 000 FCFA <span style="font-size:13px;font-weight:600;color:#776c5f">/ mois</span></div><p class="ta-muted" style="margin-top:7px">20 % du tarif mensuel avant remise ambassadeur</p></div><div class="ta-rate-commission">1 600 FCFA</div></article>
      </div>
    </section>

    <section class="ta-section ta-calculator" aria-labelledby="taCalcTitle">
      <div class="ta-section-head" style="text-align:left;margin:0;max-width:750px"><span class="ta-eyebrow">Simulateur indicatif</span><h2 id="taCalcTitle" style="font-size:clamp(26px,3.5vw,38px);margin-top:14px">Simulez vos commissions potentielles</h2><p class="ta-muted">Choisissez combien de restaurants pourraient souscrire à chaque forfait. Cette simulation ne crée aucune écriture ni aucun solde dans votre compte.</p></div>
      <div class="ta-calc-grid">
        <div class="ta-calc-field"><label for="taCalcStarter">Nombre de restaurants e-Startup</label><input id="taCalcStarter" type="number" min="0" max="1000" step="1" value="5" inputmode="numeric" oninput="trAmbassadorCalculate()"></div>
        <div class="ta-calc-field"><label for="taCalcPremium">Nombre de restaurants Premium</label><input id="taCalcPremium" type="number" min="0" max="1000" step="1" value="5" inputmode="numeric" oninput="trAmbassadorCalculate()"></div>
      </div>
      <div class="ta-calc-results" aria-live="polite">
        <div class="ta-calc-result"><span class="ta-muted">Commission potentielle e-Startup · 20 %</span><strong id="taCalcStarterCommission">4 000 FCFA</strong><span id="taCalcStarterHint" class="ta-calc-result-hint">5 restaurants × 800 FCFA</span></div>
        <div class="ta-calc-result featured"><span style="font-size:12px;font-weight:800">Commission potentielle Premium · 20 %</span><strong id="taCalcPremiumCommission">8 000 FCFA</strong><span id="taCalcPremiumHint" class="ta-calc-result-hint">5 restaurants × 1 600 FCFA</span></div>
      </div>
      <p class="ta-muted" style="font-size:11px;margin-top:13px">Exemple pédagogique uniquement : les commissions réelles dépendent des montants admissibles confirmés, des attributions et des règles du programme. Les inscriptions gratuites, paiements échoués et transactions en attente ne génèrent pas de commission.</p>
    </section>

    <section class="ta-section">
      <div class="ta-section-head"><span class="ta-eyebrow">Les règles à connaître</span><h2 style="font-size:clamp(26px,3.5vw,38px);margin-top:14px">Un programme clair, sans surprise</h2></div>
      <div class="ta-grid">
        <article class="ta-card ta-benefit"><h3 style="font-size:19px">Votre code reste le vôtre</h3><p>Le code est unique et lié à votre profil. Une attribution déjà verrouillée ne peut pas être remplacée simplement en entrant un autre code.</p></article>
        <article class="ta-card ta-benefit"><h3 style="font-size:19px">Les commissions sont vérifiées</h3><p>Un clic, une inscription ou un retour sur le site ne suffit pas. Le paiement doit être authentique, confirmé et admissible.</p></article>
        <article class="ta-card ta-benefit"><h3 style="font-size:19px">Les retraits sont contrôlés</h3><p>Le minimum demandé est de 2 000 FCFA. Le montant est réservé pendant le traitement et le paiement est confirmé manuellement.</p></article>
      </div>
      <div class="ta-card" style="display:flex;align-items:center;justify-content:space-between;gap:18px;flex-wrap:wrap;background:linear-gradient(110deg,#fff,#fcf1dd);border-color:#ead6ad;margin-top:22px"><div style="max-width:620px"><h2 style="font-size:24px">Prêt à rejoindre le programme ?</h2><p class="ta-muted" style="margin-top:6px">Créez votre compte, confirmez votre adresse e-mail, puis découvrez votre code permanent.</p></div><div class="ta-row"><button class="ta-btn" onclick="trAmbassadorAuth('signup')">Créer mon compte</button><button class="ta-btn secondary" onclick="trAmbassadorAuth('login')">J’ai déjà un compte</button></div></div>
    </section>
    <p class="ta-muted" style="text-align:center;font-size:11px;margin:28px auto 0;max-width:780px">Simulation indicative : la commission de 20 % est calculée sur les abonnements admissibles réellement payés et confirmés. Les tarifs annuels suivent les montants réellement enregistrés. Aucun gain n’est garanti.</p>`);
    window.trAmbassadorCalculate();
  }
  window.trAmbassadorCalculate=()=>{
    const read=(id)=>{const el=document.getElementById(id);const raw=Number(el?.value??0);const n=Number.isFinite(raw)?Math.floor(raw):0;const bounded=Math.max(0,Math.min(1000,n));if(el&&String(bounded)!==String(el.value))el.value=String(bounded);return bounded;};
    const starter=read('taCalcStarter'),premium=read('taCalcPremium');
    // Prix mensuels officiels déjà affichés par TerangaResto : Starter 4 000 FCFA,
    // Premium 8 000 FCFA. Le simulateur calcule uniquement les commissions; il
    // n'envoie aucune requête et n'écrit jamais dans la comptabilité.
    const starterCommission=starter*Math.floor(4000*.20);
    const premiumCommission=premium*Math.floor(8000*.20);
    const fmt=(n)=>new Intl.NumberFormat('fr-FR',{maximumFractionDigits:0}).format(n)+' FCFA';
    const starterEl=document.getElementById('taCalcStarterCommission');
    const premiumEl=document.getElementById('taCalcPremiumCommission');
    const starterHint=document.getElementById('taCalcStarterHint');
    const premiumHint=document.getElementById('taCalcPremiumHint');
    if(starterEl)starterEl.textContent=fmt(starterCommission);
    if(premiumEl)premiumEl.textContent=fmt(premiumCommission);
    if(starterHint)starterHint.textContent=`${starter} restaurant${starter===1?'':'s'} × 800 FCFA`;
    if(premiumHint)premiumHint.textContent=`${premium} restaurant${premium===1?'':'s'} × 1 600 FCFA`;
    return {starter,premium,starterCommission,premiumCommission};
  };
  async function routeAfterAmbassadorProfile(profile){
    if(profile&&profile.onboarding_completed_at){await loadDashboard();return;}
    if(!taState.profile)taState.profile=profile||null;
    await renderOnboarding();
  }
  async function uploadAmbassadorAvatar(file){
    if(!file)return null;
    if(!['image/jpeg','image/png','image/webp'].includes(file.type))throw new Error('Choisissez une image JPG, PNG ou WebP.');
    if(file.size>2*1024*1024)throw new Error('La photo ne doit pas dépasser 2 Mo.');
    const {data:authData,error:authError}=await supabaseClient.auth.getUser();
    if(authError||!authData?.user?.id)throw new Error('Votre session a expiré. Reconnectez-vous.');
    const ext=file.type==='image/png'?'png':file.type==='image/webp'?'webp':'jpg';
    const path=`${authData.user.id}/${Date.now()}-${crypto.randomUUID()}.${ext}`;
    const {error:uploadError}=await supabaseClient.storage.from('ambassador-avatars').upload(path,file,{upsert:false,contentType:file.type,cacheControl:'3600'});
    if(uploadError)throw new Error('La photo n’a pas pu être enregistrée. Vérifiez le stockage des photos ambassadeurs.');
    return supabaseClient.storage.from('ambassador-avatars').getPublicUrl(path).data.publicUrl;
  }
  async function renderOnboarding(){
    taState.mode='onboarding';setAmbassadorResume(true);
    let user=null;try{const r=await supabaseClient.auth.getUser();user=r.data?.user||null;}catch{}
    const p=taState.profile||{};const email=String(p.email||user?.email||'');
    setContent(`<main class="ta-v4-onboarding"><header class="ta-v4-brand"><span class="ta-v4-mark">T</span><span><b>TerangaResto</b><small>Espace ambassadeur</small></span><button class="ta-v4-icon-btn" type="button" onclick="trAmbassadorToggleSetupHelp()" aria-label="Informations">?</button></header><section class="ta-v4-onboarding-card"><span class="ta-v4-eyebrow">CHOIX DU CODE · OBLIGATOIRE</span><h1>Choisissez votre code promo</h1><p class="ta-v4-lead">Choisissez un code composé de 6 à 15 lettres ou chiffres. Après son enregistrement, il sera définitif et ne pourra plus être modifié. Toutes les informations suivantes restent facultatives.</p><div class="ta-v4-email-confirmed"><span class="ta-v4-check">✓</span><div><small>Compte confirmé</small><strong>${esc(email||'Adresse e-mail confirmée')}</strong></div></div><div class="ta-v4-form-grid"><div class="ta-v4-full"><label for="taOnboardCode">Votre code promotionnel <span>(obligatoire · 6 à 15 caractères)</span></label><input class="ta-field" id="taOnboardCode" type="text" autocomplete="off" autocapitalize="characters" spellcheck="false" maxlength="15" minlength="6" pattern="[A-Za-z0-9]{6,15}" placeholder="TERANGA26" oninput="this.value=this.value.toUpperCase().replace(/[^A-Z0-9]/g,'').slice(0,15)" required><small class="ta-v4-field-help">Utilisez 6 à 15 lettres ou chiffres, sans espace ni symbole. Vous ne pourrez pas le changer après validation.</small></div><div><label for="taOnboardName">Nom à afficher <span>(facultatif)</span></label><input class="ta-field" id="taOnboardName" autocomplete="name" maxlength="120" value="${esc(p.full_name||'')}" placeholder="Votre nom"></div><div><label for="taOnboardSocialName">Nom sur les réseaux <span>(facultatif)</span></label><input class="ta-field" id="taOnboardSocialName" maxlength="120" value="${esc(p.social_display_name||'')}" placeholder="Nom utilisé en public"></div><div class="ta-v4-full"><label for="taOnboardSocialUser">Nom d’utilisateur sur les réseaux <span>(facultatif)</span></label><input class="ta-field" id="taOnboardSocialUser" maxlength="120" value="${esc(p.social_username||'')}" placeholder="@votrecompte"><small class="ta-v4-field-help">Vous pouvez le laisser vide ou l’ajouter plus tard.</small></div><div class="ta-v4-full"><label for="taOnboardSocialLink">Lien de votre profil Instagram ou TikTok <span>(facultatif)</span></label><input class="ta-field" id="taOnboardSocialLink" type="url" inputmode="url" maxlength="500" value="${esc(p.social_link||'')}" placeholder="https://www.instagram.com/votrecompte"><small class="ta-v4-field-help">Collez le lien direct vers votre profil Instagram ou TikTok.</small></div><div class="ta-v4-full"><label for="taOnboardAvatar">Photo de profil <span>(facultatif)</span></label><input class="ta-field" id="taOnboardAvatar" type="file" accept="image/jpeg,image/png,image/webp"><small class="ta-v4-field-help">JPG, PNG ou WebP · 2 Mo maximum. Sans photo, votre avatar utilisera vos initiales.</small></div></div><div id="taOnboardMsg" class="ta-v4-status" aria-live="polite"></div><div class="ta-v4-onboarding-actions"><button class="ta-v4-secondary" id="taOnboardSkip" type="button" onclick="trAmbassadorFinishOnboarding(true)">Continuer sans compléter le profil</button><button class="ta-v4-primary" id="taOnboardSave" type="button" onclick="trAmbassadorFinishOnboarding(false)">Enregistrer mon code et continuer</button></div><p class="ta-v4-footnote">Votre code promo sera définitif après validation. Les autres informations peuvent être ajoutées plus tard dans les paramètres.</p><div id="taSetupHelp" class="ta-v4-help-panel" hidden>Le code promo de 6 à 15 lettres ou chiffres est obligatoire et ne pourra plus être modifié après validation. Vous pouvez ignorer les autres champs facultatifs.</div></section></main>`);
  }
  window.trAmbassadorToggleSetupHelp=()=>{const e=document.getElementById('taSetupHelp');if(e)e.hidden=!e.hidden;};
  window.trAmbassadorFinishOnboarding=async(skipOptional=false)=>{
    const msg=document.getElementById('taOnboardMsg');const save=document.getElementById('taOnboardSave');const bypass=document.getElementById('taOnboardSkip');
    const code=String(document.getElementById('taOnboardCode')?.value||'').trim().toUpperCase();
    if(!/^[A-Z0-9]{6,15}$/.test(code)){if(msg)msg.textContent='Choisissez un code de 6 à 15 lettres ou chiffres, sans espace ni symbole.';document.getElementById('taOnboardCode')?.focus();return;}
    if(save)save.disabled=true;if(bypass)bypass.disabled=true;if(msg)msg.textContent=skipOptional?'Enregistrement du code et passage des champs facultatifs…':'Enregistrement de votre code…';
    try{
      let avatar_url=taState.profile?.avatar_url||null;
      let full_name=String(document.getElementById('taOnboardName')?.value||'').trim();
      let social_display_name=String(document.getElementById('taOnboardSocialName')?.value||'').trim();
      let social_username=String(document.getElementById('taOnboardSocialUser')?.value||'').trim();
      let social_link=String(document.getElementById('taOnboardSocialLink')?.value||'').trim();
      if(!skipOptional){const file=document.getElementById('taOnboardAvatar')?.files?.[0]||null;if(file)avatar_url=await uploadAmbassadorAvatar(file);}
      else {full_name=String(taState.profile?.full_name||'').trim();social_display_name=String(taState.profile?.social_display_name||'').trim();social_username=String(taState.profile?.social_username||'').trim();social_link=String(taState.profile?.social_link||'').trim();}
      const payload={skip:skipOptional,code,full_name,social_display_name,social_username,social_link,avatar_url};
      const result=await call('complete_onboarding',payload);
      if(result?.profile)taState.profile=result.profile;
      setAmbassadorResume(true);
      await loadDashboard();
      if(result?.email_sent===false)toast('Votre espace est prêt. La notification à l’équipe n’a pas été confirmée.');
      else toast('Votre espace ambassadeur est prêt. Votre code promo est maintenant définitif.');
    }catch(e){if(msg)msg.textContent=e.message||'Impossible d’enregistrer pour le moment.';if(save)save.disabled=false;if(bypass)bypass.disabled=false;}
  };
  window.trAmbassadorRetryAdminNotice=async()=>{
    const msg=document.getElementById('taOnboardingMailNotice');if(msg)msg.textContent='Envoi de la notification…';
    try{const result=await call('notify_onboarding_admin',{});if(result?.sent){if(msg)msg.textContent='Notification envoyée à l’équipe TerangaResto.';await loadDashboard();}else{if(msg)msg.textContent='Envoi non confirmé. Vérifiez les secrets Resend de la fonction puis réessayez.';}}
    catch(e){if(msg)msg.textContent=e.message||'Envoi impossible pour le moment.';}
  };
  function taStopRealtime(){
    if(taRealtimeRefreshTimer){window.clearTimeout(taRealtimeRefreshTimer);taRealtimeRefreshTimer=0;}
    if(taRealtimeChannel){try{void supabaseClient.removeChannel(taRealtimeChannel);}catch(e){console.warn('Nettoyage Realtime différé.',e?.message||'');}taRealtimeChannel=null;}
    taRealtimeProfileId='';
  }
  function taScheduleRealtimeRefresh(){
    if(taRealtimeRefreshTimer)window.clearTimeout(taRealtimeRefreshTimer);
    taRealtimeRefreshTimer=window.setTimeout(async()=>{
      taRealtimeRefreshTimer=0;
      if(taRealtimeRefreshBusy||document.visibilityState!=='visible'||taState.mode!=='dashboard'||typeof state==='undefined'||state.view!=='ambassadors')return;
      const settingsPanel=document.getElementById('taSettingsPanel');
      if(settingsPanel&&!settingsPanel.hidden)return; // Do not replace an open, potentially unsaved profile form.
      if(document.activeElement&&/^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement.tagName))return;
      if(document.getElementById('taAdminActionModal'))return;
      const withdrawalModal=document.getElementById('taWithdrawalModal');if(withdrawalModal&&!withdrawalModal.hidden)return;
      taRealtimeRefreshBusy=true;
      try{await loadDashboard({silent:true});}
      catch(e){console.warn('Actualisation Realtime différée.',e?.message||'');}
      finally{taRealtimeRefreshBusy=false;}
    },300);
  }
  function taStartRealtime(profileId){
    const id=String(profileId||'');
    if(!id||!supabaseClient||typeof supabaseClient.channel!=='function')return;
    if(taRealtimeChannel&&taRealtimeProfileId===id)return;
    taStopRealtime();taRealtimeProfileId=id;
    let channel=supabaseClient.channel('ta-ambassador-dashboard-'+id);
    const tables=[
      ['ambassador_profiles','id'],
      ['ambassador_referrals','ambassador_id'],
      ['ambassador_ledger','ambassador_id'],
      ['ambassador_withdrawals','ambassador_id'],
      ['ambassador_notifications','ambassador_id']
    ];
    for(const [table,column] of tables){
      channel=channel.on('postgres_changes',{event:'*',schema:'public',table,filter:column+'=eq.'+id},()=>taScheduleRealtimeRefresh());
    }
    taRealtimeChannel=channel;
    channel.subscribe(status=>{if(status==='CHANNEL_ERROR'||status==='TIMED_OUT')console.warn('Realtime Ambassadeur indisponible; la synchronisation périodique reste active.');});
  }
  let taDashboardLoadInFlight=null;
  let taDashboardRenderPending=false;
  function taDashboardIsMounted(){
    return typeof state!=='undefined'&&state.view==='ambassadors'&&taState.mode==='dashboard'&&!!root()?.querySelector('.ta-v4-dashboard');
  }
  function taDashboardSyncShouldPause(){
    if(!taDashboardIsMounted())return false;
    const settingsPanel=document.getElementById('taSettingsPanel');
    if(settingsPanel&&!settingsPanel.hidden)return true;
    const withdrawalModal=document.getElementById('taWithdrawalModal');
    if(withdrawalModal&&!withdrawalModal.hidden)return true;
    if(document.getElementById('taAdminActionModal'))return true;
    const active=document.activeElement;
    if(active&&/^(INPUT|TEXTAREA|SELECT)$/.test(active.tagName)&&!active.closest('[hidden]'))return true;
    return false;
  }
  function taDashboardDataSignature(data){
    try{return JSON.stringify(data??null);}catch(e){return null;}
  }
  async function loadDashboard(options={}){
    // Coalesce Realtime, polling, session restoration and explicit refreshes.
    // Background syncs pause while a form/modal is in use, just like the existing timers.
    if(options.silent&&taDashboardSyncShouldPause())return;
    if(taDashboardLoadInFlight){
      if(options.silent)return taDashboardLoadInFlight;
      try{await taDashboardLoadInFlight;}catch(e){}
    }
    const currentLoad=loadDashboardRequest(options);
    taDashboardLoadInFlight=currentLoad;
    try{return await currentLoad;}
    finally{if(taDashboardLoadInFlight===currentLoad)taDashboardLoadInFlight=null;}
  }
  async function loadDashboardRequest(options={}){
    const dashboardWasMounted=taDashboardIsMounted();
    taStopAdminRealtime();taState.mode='dashboard';setAmbassadorResume(true);
    // Never replace an already-visible dashboard with a spinner during refresh.
    if(!options.silent&&!dashboardWasMounted)setContent('<main class="ta-v4-loading"><div class="ta-v4-spinner"></div><p>Récupération de votre espace…</p></main>');
    try{
      const pages=taState.pages||{referrals:1,ledger:1,withdrawals:1,notifications:1};
      const previousData=taState.data;
      const previousSignature=previousData===null||previousData===undefined?null:taDashboardDataSignature(previousData);
      const latestData=await call('dashboard',{referrals_page:pages.referrals,ledger_page:pages.ledger,withdrawals_page:pages.withdrawals,notifications_page:pages.notifications,page_size:50});
      const dataUnchanged=previousSignature!==null&&previousSignature===taDashboardDataSignature(latestData);
      taState.data=latestData;
      taState.profile=taState.data.profile;
      if(!taState.profile?.onboarding_completed_at){taStopRealtime();await renderOnboarding();return;}
      taStartRealtime(taState.profile.id);
      const dashboardStillMounted=taDashboardIsMounted();
      // A successful response alone is not a reason to rebuild the visible DOM.
      if(dataUnchanged&&dashboardStillMounted&&!taDashboardRenderPending)return;
      // If a form or modal is being used, keep its DOM and inputs intact. The next
      // refresh after it closes will render the newest authoritative data.
      if(dashboardStillMounted&&taDashboardSyncShouldPause()){
        if(!dataUnchanged)taDashboardRenderPending=true;
        return;
      }
      const preserveScrollY=dashboardStillMounted?window.scrollY:null;
      taDashboardRenderPending=false;
      const active=document.activeElement;
      const preserveFocusId=dashboardStillMounted&&active&&root()?.contains(active)?String(active.id||''):'';
      renderDashboard();
      if(preserveScrollY!==null)requestAnimationFrame(()=>{
        if(preserveFocusId){const next=document.getElementById(preserveFocusId);if(next&&typeof next.focus==='function')next.focus({preventScroll:true});}
        window.scrollTo({top:preserveScrollY,behavior:'instant' in window?'instant':'auto'});
      });
    }catch(e){
      // Temporary failures preserve the current UI; explicit server-side access
      // failures below must still remove private data and stop Realtime.
      const accessCode=String(e?.code||'').toUpperCase();
      const explicitAccessFailure=['PROFILE_SUSPENDED','PROFILE_NOT_FOUND','INVALID_SESSION','AUTH_REQUIRED','EMAIL_NOT_CONFIRMED','AMBASSADOR_FORBIDDEN','AMBASSADOR_ACCOUNT_DELETED','ACCOUNT_ROLE_CONFLICT'].includes(accessCode);
      if((options.silent||dashboardWasMounted)&&!explicitAccessFailure){console.warn('Actualisation de l’espace ambassadeur différée :',e?.message||'erreur serveur');return;}
      if(explicitAccessFailure){
        taStopRealtime();
        taDashboardRenderPending=false;
        taState.data=null;taState.profile=null;
        taState.mode=accessCode==='PROFILE_SUSPENDED'?'suspended':'public';
      }
      if(accessCode==='PROFILE_SUSPENDED'){
        setContent(`<main class="ta-v4-message"><span class="ta-v4-eyebrow">ACCÈS TEMPORAIREMENT SUSPENDU</span><h1>Votre espace est suspendu</h1><p>Votre code et votre historique sont conservés. Contactez l’équipe TerangaResto pour plus d’informations.</p><button class="ta-v4-secondary" onclick="trAmbassadorLogout()">Se déconnecter</button></main>`);
      }else if(accessCode==='PROFILE_NOT_FOUND'){
        // Replace the private DOM immediately; do not await another network call here.
        setContent(`<main class="ta-v4-message"><span class="ta-v4-eyebrow">ESPACE PARTENAIRE</span><h1>Bienvenue</h1><p>Votre compte TerangaResto est connecté. Activez votre espace ambassadeur pour recevoir votre code personnel et suivre vos résultats.</p><button class="ta-v4-primary" onclick="trAmbassadorActivateAccount()">Activer mon espace</button><p id="taActivationMsg" class="ta-v4-status" aria-live="polite"></p><button class="ta-v4-text-btn" onclick="trAmbassadorLogout()">Se déconnecter</button></main>`);
      }else{
        setContent(`<main class="ta-v4-message"><span class="ta-v4-eyebrow">ESPACE AMBASSADEUR</span><h1>Nous n’avons pas pu charger votre espace.</h1><p>${esc(e.message||'Service momentanément indisponible.')}</p><button class="ta-v4-primary" onclick="trAmbassadorRefresh()">Réessayer</button><button class="ta-v4-text-btn" onclick="trAmbassadorLogout()">Se déconnecter</button></main>`);
      }
    }
  }
  function dashboardPager(key,page,total,size){
    const pages=Math.max(1,Math.ceil((Number(total)||0)/(Number(size)||50)));
    if(pages<=1)return '';
    return `<div class="ta-row" style="justify-content:flex-end;align-items:center;margin-top:12px"><span class="ta-muted">Page ${page} sur ${pages} · ${total} élément(s)</span><button class="ta-btn secondary" ${page<=1?'disabled':''} onclick="trAmbassadorPage('${key}',-1)">Précédent</button><button class="ta-btn secondary" ${page>=pages?'disabled':''} onclick="trAmbassadorPage('${key}',1)">Suivant</button></div>`;
  }
  window.trAmbassadorPage=async(key,delta)=>{
    if(!['referrals','ledger','withdrawals','notifications'].includes(key))return;
    const d=taState.data||{};const pageKey=({referrals:'referrals_page',ledger:'ledger_page',withdrawals:'withdrawals_page',notifications:'notifications_page'})[key];
    const countKey=({referrals:'referrals_count',ledger:'ledger_count',withdrawals:'withdrawals_count',notifications:'notifications_count'})[key];
    const total=Number(d[countKey])||0,size=Number(d.page_size)||50,current=Number(d[pageKey])||1,max=Math.max(1,Math.ceil(total/size));
    taState.pages[key]=Math.max(1,Math.min(max,current+delta));await loadDashboard();
  };
  window.trAmbassadorMarkNotificationsRead=async()=>{
    try{await call('notifications_mark_read',{});await loadDashboard();}
    catch(e){toast(e.message||'Impossible de mettre les notifications à jour.');}
  };
  // Dashboard is composed from real server data; the reference screenshot is only used on the public page.
  // Do not render a personal referral URL or a Messages section in this private interface.
  function dashboardInitials(name){
    return String(name||'A').trim().split(/\s+/).filter(Boolean).slice(0,2).map(x=>x.charAt(0).toUpperCase()).join('')||'A';
  }
  function safeAmbassadorSocialUrl(value){
    try{
      const url=new URL(String(value||''));
      const host=url.hostname.toLowerCase();
      const allowed=host==='instagram.com'||host.endsWith('.instagram.com')||host==='tiktok.com'||host.endsWith('.tiktok.com');
      return url.protocol==='https:'&&allowed?url.href:'';
    }catch(e){return '';}
  }
  function renderDashboard(){
    const d=taState.data||{},p=d.profile||{},b=Array.isArray(d.balance)?(d.balance[0]||{}):(d.balance||{});
    const refs=d.referrals||[],ledger=d.ledger||[],withdrawals=d.withdrawals||[],notifications=d.notifications||[],monthly=d.monthly_commissions||[];
    const name=String(p.full_name||p.social_display_name||'').trim();const email=String(p.email||'');
    const shownName=name||email.split('@')[0]||'Ambassadeur';
    const unread=notifications.filter(n=>!n.read_at).length;
    const totalEarned=(Number(b.total_commissions)||0)+(Number(b.total_bonus)||0);
    const avatar=String(p.avatar_url||'');
    const initials=dashboardInitials(name||email||'A');
    const avatarHtml=avatar?`<span class="ta-v4-avatar"><img src="${esc(avatar)}" alt="Photo de profil" onerror="this.parentElement.innerHTML='${esc(initials)}'"></span>`:`<span class="ta-v4-avatar" aria-label="Avatar par défaut">${esc(initials)}</span>`;
    const icons={
      bell:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4"/></svg>',
      settings:'<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="3"/><path d="M19 13.5a7.5 7.5 0 0 0 0-3l2-1.5-2-3.5-2.4 1a7.8 7.8 0 0 0-2.6-1.5L13.6 2h-4l-.4 3a7.8 7.8 0 0 0-2.6 1.5l-2.4-1-2 3.5 2 1.5a7.5 7.5 0 0 0 0 3l-2 1.5 2 3.5 2.4-1a7.8 7.8 0 0 0 2.6 1.5l.4 3h4l.4-3a7.8 7.8 0 0 0 2.6-1.5l2.4 1 2-3.5z" transform="translate(1 0) scale(.92)"/></svg>',
      restaurant:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 10h16v10H4zM3 10l2-6h14l2 6M8 20v-6h4v6M15 14h2M3 10c0 1.2.9 2 2 2s2-.8 2-2c0 1.2.9 2 2 2s2-.8 2-2c0 1.2.9 2 2 2s2-.8 2-2c0 1.2.9 2 2 2s2-.8 2-2"/></svg>',
      wallet:'<svg viewBox="0 0 48 48" aria-hidden="true"><path d="M7 13.5h28a4 4 0 0 1 4 4V21h-7a7 7 0 0 0 0 14h7v2.5a4 4 0 0 1-4 4H10a5 5 0 0 1-5-5V17.5a4 4 0 0 1 4-4Z"/><path d="M7 13.5 28 6h7a4 4 0 0 1 4 4v4M32 28h.2"/></svg>',
      earned:'<svg viewBox="0 0 40 40" aria-hidden="true"><rect x="4" y="22" width="8" height="14" rx="2"/><rect x="16" y="13" width="8" height="23" rx="2"/><rect x="28" y="4" width="8" height="32" rx="2"/></svg>',
      pending:'<svg viewBox="0 0 40 40" aria-hidden="true"><circle cx="20" cy="20" r="15"/><path d="M20 11v10l7 4"/></svg>',
      stats:'<svg viewBox="0 0 40 40" aria-hidden="true"><rect x="4" y="23" width="7" height="13" rx="2"/><rect x="16" y="14" width="7" height="22" rx="2"/><rect x="28" y="4" width="7" height="32" rx="2"/></svg>',
      history:'<svg viewBox="0 0 40 40" aria-hidden="true"><path d="M8 13a14 14 0 1 1-2 13M6 6v9h9M20 11v10l7 4"/></svg>',
      copy:'<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="8" y="8" width="12" height="13" rx="2"/><path d="M16 8V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v11a2 2 0 0 0 2 2h3"/></svg>'
    };
    const notificationRows=notifications.map(n=>`<article class="ta-v4-notification ${n.read_at?'':'is-unread'}"><span class="ta-v4-notif-icon">${icons.bell}</span><div class="ta-v4-notif-copy"><b>${esc(n.title)}</b><p>${esc(n.message)}</p><small>${date(n.created_at)} · ${n.read_at?'Lue':'Nouvelle'}</small></div></article>`).join('');
    const graph=monthly.length?`<div class="ta-v4-chart">${monthly.map(m=>{const amount=Number(m.amount)||0;const max=Math.max(1,...monthly.map(x=>Number(x.amount)||0));const height=amount?Math.max(8,Math.round(amount/max*105)):3;const dt=new Date(String(m.month_start||'')+'T00:00:00');const label=Number.isNaN(dt.getTime())?'—':dt.toLocaleDateString('fr-FR',{month:'short'});return `<div class="ta-v4-chart-column" title="${esc(label)} : ${esc(money(amount))}"><strong>${amount?esc(money(amount)):''}</strong><span class="ta-v4-chart-bar" style="height:${height}px"></span><small>${esc(label)}</small></div>`;}).join('')}</div>`:'<p class="ta-v4-empty">Aucune commission enregistrée pour le moment.</p>';
    const profileName=p.full_name||'';const socialName=p.social_display_name||'';const socialUsername=p.social_username||'';
    const refRows=refs.length?`<div class="ta-v4-table-wrap"><table class="ta-v4-table"><thead><tr><th>Restaurant</th><th>Date d’association</th></tr></thead><tbody>${refs.map(r=>`<tr><td>${esc(r.restaurants?.name||'Restaurant')}</td><td>${date(r.attributed_at)}</td></tr>`).join('')}</tbody></table></div>${dashboardPager('referrals',Number(d.referrals_page)||1,Number(d.referrals_count)||0,Number(d.page_size)||50)}`:'<p class="ta-v4-empty">Aucun restaurant associé pour le moment.</p>';
    const ledgerRows=p.history_visible!==false?(ledger.length?`<div class="ta-v4-table-wrap"><table class="ta-v4-table"><thead><tr><th>Date</th><th>Opération</th><th>Montant</th><th>Détail</th></tr></thead><tbody>${ledger.map(x=>`<tr><td>${date(x.created_at)}</td><td>${esc(x.entry_type)}</td><td>${money(x.amount)}</td><td>${esc(x.note)}</td></tr>`).join('')}</tbody></table></div>${dashboardPager('ledger',Number(d.ledger_page)||1,Number(d.ledger_count)||0,Number(d.page_size)||50)}`:'<p class="ta-v4-empty">Aucune opération enregistrée.</p>'):'<p class="ta-v4-empty">L’historique détaillé n’est pas activé pour ce compte.</p>';
    const withdrawalRows=withdrawals.length?`<div class="ta-v4-table-wrap"><table class="ta-v4-table"><thead><tr><th>Date</th><th>Demandé</th><th>Frais</th><th>Net à recevoir</th><th>Moyen</th><th>Statut</th></tr></thead><tbody>${withdrawals.map(x=>`<tr><td>${date(x.requested_at)}</td><td>${money(x.amount)}</td><td>${x.fee_amount!=null?money(x.fee_amount):'À vérifier côté serveur'}</td><td>${x.payout_amount!=null?money(x.payout_amount):'À vérifier côté serveur'}</td><td>${esc(x.payment_method)}</td><td>${({pending:'En attente',processing:'En traitement',paid:'Payé',rejected:'Rejeté'})[x.status]||esc(x.status)}</td></tr>`).join('')}</tbody></table></div>${dashboardPager('withdrawals',Number(d.withdrawals_page)||1,Number(d.withdrawals_count)||0,Number(d.page_size)||50)}`:'<p class="ta-v4-empty">Aucune demande de retrait enregistrée.</p>';
    setContent(`<main class="ta-v4-dashboard">
      <header class="ta-v4-top"><div class="ta-v4-person">${avatarHtml}<div class="ta-v4-person-copy"><span class="ta-v4-eyebrow">ESPACE AMBASSADEUR</span><h1>${esc(shownName)}</h1><p>${esc(email)}</p>${p.social_username?`<small>${esc(p.social_username)}</small>`:''}</div></div><div class="ta-v4-top-actions"><button type="button" class="ta-v4-icon-btn" onclick="trAmbassadorToggleNotifications()" aria-label="Notifications" title="Notifications">${icons.bell}${unread?`<span class="ta-v4-badge">${unread>99?'99+':unread}</span>`:''}</button><button type="button" class="ta-v4-icon-btn" onclick="trAmbassadorToggleSettings()" aria-label="Paramètres" title="Paramètres">${icons.settings}</button></div></header>
      <div id="taSettingsPanel" class="ta-v4-settings" ${taState.openPanels.taSettingsPanel?'':'hidden'}><div class="ta-v4-settings-head"><div><span class="ta-v4-eyebrow">VOTRE ESPACE</span><h2>Paramètres</h2></div><button type="button" class="ta-v4-icon-btn" onclick="trAmbassadorToggleSettings(false)" aria-label="Fermer">×</button></div><p class="ta-v4-lead">Vos informations sont facultatives. Votre code personnel est attribué automatiquement et ne change pas ici.</p><div class="ta-v4-form-grid"><div><label for="taEditName">Nom à afficher <span>(facultatif)</span></label><input class="ta-field" id="taEditName" maxlength="120" value="${esc(profileName)}" placeholder="Votre nom"></div><div><label for="taEditSocialName">Nom sur les réseaux <span>(facultatif)</span></label><input class="ta-field" id="taEditSocialName" maxlength="120" value="${esc(socialName)}" placeholder="Nom public"></div><div class="ta-v4-full"><label for="taEditSocialUser">Nom d’utilisateur sur les réseaux <span>(facultatif)</span></label><input class="ta-field" id="taEditSocialUser" maxlength="120" value="${esc(socialUsername)}" placeholder="@votrecompte"></div><div class="ta-v4-full"><label for="taEditAvatar">Photo de profil <span>(facultatif)</span></label><input class="ta-field" id="taEditAvatar" type="file" accept="image/png,image/jpeg,image/webp"><small class="ta-v4-field-help">JPG, PNG ou WebP · 2 Mo maximum.</small><p id="taProfileMsg" class="ta-v4-status" aria-live="polite"></p></div></div><div class="ta-v4-settings-actions"><button class="ta-v4-primary" onclick="trAmbassadorSaveProfile()">Enregistrer</button><button class="ta-v4-secondary" onclick="trAmbassadorRefresh()">Actualiser</button><button class="ta-v4-text-btn" onclick="trAmbassadorLogout()">Se déconnecter</button></div></div>
      <section class="ta-v4-identity-row"><div class="ta-v4-inline-metric"><span class="ta-v4-inline-icon">${icons.restaurant}</span><div><strong>${Number(d.referrals_count)||0}</strong><small>Restaurants recommandés</small></div></div><div class="ta-v4-code-card"><div><small>Votre code ambassadeur</small><strong>${esc(p.code||'—')}</strong></div><button type="button" class="ta-v4-copy" onclick="trAmbassadorCopyCode()" aria-label="Copier le code" title="Copier le code">${icons.copy}</button></div></section>
      <section class="ta-v4-balance"><div class="ta-v4-wallet-icon">${icons.wallet}</div><div class="ta-v4-balance-copy"><small>Solde disponible</small><strong>${money(b.available_balance)}</strong></div><button type="button" class="ta-v4-withdraw" onclick="trAmbassadorOpenWithdrawal()">Demander un retrait <span>›</span></button></section>
      <section class="ta-v4-metrics"><article class="ta-v4-metric ta-v4-metric-earned"><span class="ta-v4-metric-icon">${icons.earned}</span><div><small>Total gagné</small><strong>${money(totalEarned)}</strong></div></article><article class="ta-v4-metric ta-v4-metric-pending"><span class="ta-v4-metric-icon">${icons.pending}</span><div><small>Retraits en attente</small><strong>${money(b.pending_withdrawals)}</strong></div></article><button type="button" class="ta-v4-metric ta-v4-metric-button" onclick="trAmbassadorTogglePanel('taStatsPanel')"><span class="ta-v4-metric-icon">${icons.stats}</span><span><small>Mes statistiques</small><strong>Consulter</strong></span></button><button type="button" class="ta-v4-metric ta-v4-metric-button ta-v4-history-button" onclick="trAmbassadorTogglePanel('taHistoryPanel')"><span class="ta-v4-metric-icon">${icons.history}</span><span><small>Historique complet</small><strong>Consulter</strong></span></button></section>
      <section id="taNotificationsPanel" class="ta-v4-panel ta-v4-notifications"><div class="ta-v4-panel-title"><div><span class="ta-v4-eyebrow">ACTUALITÉS DE VOTRE COMPTE</span><h2>Notifications</h2></div><div class="ta-v4-panel-actions">${notifications.some(n=>!n.read_at)?'<button class="ta-v4-text-btn" onclick="trAmbassadorMarkNotificationsRead()">Tout marquer comme lu</button>':''}<button class="ta-v4-secondary" onclick="trAmbassadorToggleNotifications()">${taState.showAllNotifications?'Voir moins':'Voir tout'}</button></div></div>${notifications.length?notifications.map((n,i)=>`<article class="ta-v4-notification ${n.read_at?'':'is-unread'}" ${i>=3&&!taState.showAllNotifications?'hidden':''}><span class="ta-v4-notif-icon">${icons.bell}</span><div class="ta-v4-notif-copy"><b>${esc(n.title)}</b><p>${esc(n.message)}</p><small>${date(n.created_at)} · ${n.read_at?'Lue':'Nouvelle'}</small></div></article>`).join(''):'<p class="ta-v4-empty">Aucune notification pour le moment.</p>'}${dashboardPager('notifications',Number(d.notifications_page)||1,Number(d.notifications_count)||0,Number(d.page_size)||50)}</section>
      <section id="taStatsPanel" class="ta-v4-panel ta-v4-detail-panel" ${taState.openPanels.taStatsPanel?'':'hidden'}><div class="ta-v4-panel-title"><div><span class="ta-v4-eyebrow">VOS RÉSULTATS</span><h2>Mes statistiques</h2></div><button class="ta-v4-secondary" onclick="trAmbassadorTogglePanel('taStatsPanel')">Fermer</button></div><div class="ta-v4-detail-metrics"><div><small>Commissions validées</small><strong>${money(b.total_commissions)}</strong></div><div><small>Bonus reçus</small><strong>${money(b.total_bonus)}</strong></div></div><h3>Évolution des commissions</h3>${graph}<h3>Restaurants recommandés</h3>${refRows}</section>
      <section id="taHistoryPanel" class="ta-v4-panel ta-v4-detail-panel" ${taState.openPanels.taHistoryPanel?'':'hidden'}><div class="ta-v4-panel-title"><div><span class="ta-v4-eyebrow">VOS OPÉRATIONS</span><h2>Historique complet</h2></div><button class="ta-v4-secondary" onclick="trAmbassadorTogglePanel('taHistoryPanel')">Fermer</button></div><h3>Commissions et opérations</h3>${ledgerRows}<h3>Mes demandes de retrait</h3>${withdrawalRows}</section>
      <div id="taWithdrawalModal" class="ta-v4-modal-backdrop" hidden onclick="if(event.target===this)trAmbassadorCloseWithdrawal()"><section class="ta-v4-modal" role="dialog" aria-modal="true" aria-labelledby="taWithdrawalTitle"><div class="ta-v4-panel-title"><div><span class="ta-v4-eyebrow">VOTRE SOLDE</span><h2 id="taWithdrawalTitle">Demander un retrait</h2></div><button type="button" class="ta-v4-icon-btn" onclick="trAmbassadorCloseWithdrawal()" aria-label="Fermer">×</button></div><p class="ta-v4-lead">Minimum : 2 000 FCFA. Les transferts Wave et Orange Money comportent des frais de 1 %. Le traitement prend généralement 24 à 48 heures.</p><label for="taWithdrawName">Nom du bénéficiaire</label><input class="ta-field" id="taWithdrawName" autocomplete="name" maxlength="120" placeholder="Nom et prénom"><label for="taWithdrawAmount">Montant demandé (FCFA)</label><input class="ta-field" id="taWithdrawAmount" type="number" min="2000" step="1" max="${Number(b.available_balance)||0}" placeholder="2 000" oninput="trAmbassadorUpdateWithdrawalFee()"><label for="taWithdrawMethod">Moyen de paiement</label><select class="ta-field" id="taWithdrawMethod" onchange="trAmbassadorUpdateWithdrawalFee()"><option value="Wave" selected>Wave</option><option value="Orange Money">Orange Money</option></select><label for="taWithdrawIdentifier">Numéro de téléphone du bénéficiaire</label><input class="ta-field" id="taWithdrawIdentifier" inputmode="tel" autocomplete="tel" maxlength="24" placeholder="Ex. 77 123 45 67"><div id="taWithdrawalFeeSummary" class="ta-v4-fee-box" aria-live="polite">Frais de transfert : 1 % du montant demandé.</div><button class="ta-v4-primary ta-v4-submit-withdraw" onclick="trAmbassadorRequestWithdrawal()">Envoyer la demande</button><p id="taWithdrawMsg" class="ta-v4-status" aria-live="polite"></p></section></div>
    </main>`);
    trAmbassadorUpdateWithdrawalFee();
  }
  window.trAmbassadorToggleSettings=(force)=>{const panel=document.getElementById('taSettingsPanel');if(!panel)return;panel.hidden=typeof force==='boolean'?!force:!panel.hidden;taState.openPanels.taSettingsPanel=!panel.hidden;if(!panel.hidden){document.getElementById('taEditName')?.focus();panel.scrollIntoView({behavior:'smooth',block:'nearest'});}else if(taDashboardRenderPending){const y=window.scrollY;taDashboardRenderPending=false;renderDashboard();requestAnimationFrame(()=>window.scrollTo({top:y,behavior:'instant' in window?'instant':'auto'}));}};
  window.trAmbassadorTogglePanel=(id)=>{const panel=document.getElementById(id);if(!panel)return;panel.hidden=!panel.hidden;if(Object.prototype.hasOwnProperty.call(taState.openPanels,id))taState.openPanels[id]=!panel.hidden;if(!panel.hidden)panel.scrollIntoView({behavior:'smooth',block:'start'});};
  window.trAmbassadorToggleNotifications=()=>{taState.showAllNotifications=!taState.showAllNotifications;renderDashboard();document.getElementById('taNotificationsPanel')?.scrollIntoView({behavior:'smooth',block:'start'});};
  window.trAmbassadorOpenWithdrawal=()=>{const m=document.getElementById('taWithdrawalModal');if(m){m.hidden=false;trAmbassadorUpdateWithdrawalFee();document.getElementById('taWithdrawName')?.focus();}};
  window.trAmbassadorCloseWithdrawal=()=>{const m=document.getElementById('taWithdrawalModal');if(m)m.hidden=true;if(taDashboardRenderPending&&taDashboardIsMounted()&&!taDashboardSyncShouldPause()){const y=window.scrollY;taDashboardRenderPending=false;renderDashboard();requestAnimationFrame(()=>window.scrollTo({top:y,behavior:'instant' in window?'instant':'auto'}));}};
  window.trAmbassadorUpdateWithdrawalFee=()=>{
    const amount=Number(document.getElementById('taWithdrawAmount')?.value||0),method=document.getElementById('taWithdrawMethod')?.value||'Wave',summary=document.getElementById('taWithdrawalFeeSummary');if(!summary)return;
    const valid=Number.isSafeInteger(amount)&&amount>=2000;const fee=valid?Math.round(amount*0.01):0;const payout=valid?amount-fee:0;
    summary.innerHTML=valid?`Frais ${esc(method)} (1 %) : <b>${money(fee)}</b>. Montant net à recevoir : <b>${money(payout)}</b>. Solde réservé : <b>${money(amount)}</b>.`:'Frais de transfert Wave / Orange Money : 1 %. Le montant minimum est de 2 000 FCFA.';
  };
  window.trAmbassadorCopyReferralLink=async()=>{};
  window.trAmbassadorSaveProfile=async()=>{
    const msg=document.getElementById('taProfileMsg');
    try{
      if(msg)msg.textContent='Enregistrement…';
      const file=document.getElementById('taEditAvatar')?.files?.[0]||null;
      const avatar_url=file?await uploadAmbassadorAvatar(file):(taState.profile?.avatar_url||null);
      const result=await call('update_profile',{
        full_name:String(document.getElementById('taEditName')?.value||'').trim(),
        social_display_name:String(document.getElementById('taEditSocialName')?.value||'').trim(),
        social_username:String(document.getElementById('taEditSocialUser')?.value||'').trim(),
        avatar_url
      });
      taState.profile=result.profile||taState.profile;toast('Paramètres enregistrés.');await loadDashboard();
    }catch(e){if(msg)msg.textContent=e.message||'Modification impossible.';}
  };
  window.trAmbassadorCopyCode=async()=>{try{await navigator.clipboard.writeText(taState.profile.code);toast('Code ambassadeur copié.');}catch{toast('Copie impossible dans ce navigateur.');}};
  window.trAmbassadorRefresh=()=>loadDashboard();
  window.trAmbassadorRequestWithdrawal=async()=>{
    const msg=document.getElementById('taWithdrawMsg');
    try{
      const amount=Number(document.getElementById('taWithdrawAmount')?.value);
      const payment_method=document.getElementById('taWithdrawMethod')?.value;
      const payout_name=String(document.getElementById('taWithdrawName')?.value||'').trim();
      const payout_identifier=String(document.getElementById('taWithdrawIdentifier')?.value||'').trim();
      if(!Number.isSafeInteger(amount)||amount<2000)throw new Error('Le minimum de retrait est de 2 000 FCFA.');
      const balance=Number(taState.data?.balance?.[0]?.available_balance??taState.data?.balance?.available_balance??0);
      if(amount>balance)throw new Error('Le montant dépasse votre solde disponible.');
      if(!['Wave','Orange Money'].includes(payment_method))throw new Error('Choisissez Wave ou Orange Money.');
      if(payout_name.length<2)throw new Error('Renseignez le nom du bénéficiaire.');
      if(payout_identifier.replace(/\D/g,'').length<8)throw new Error('Renseignez un numéro de téléphone valide.');
      const fee=Math.round(amount*0.01),payout=amount-fee;
      if(!confirm(`Demande : ${money(amount)}\nFrais de transfert (1 %) : ${money(fee)}\nMontant net à recevoir : ${money(payout)}\nMoyen : ${payment_method}\nLe traitement peut prendre 24 à 48 heures. Confirmer ?`))return;
      if(msg)msg.textContent='Envoi de la demande…';
      await call('request_withdrawal',{amount,payment_method,payout_name,payout_identifier});
      trAmbassadorCloseWithdrawal();
      toast('Demande de retrait envoyée. Le délai indicatif est de 24 à 48 heures.');
      await loadDashboard();
    }catch(e){if(msg)msg.textContent=e.message||'Demande impossible.';}
  };
  let taActionArms=Object.create(null),taPendingAdminModal=null,taModalPreviousFocus=null;
  const taArmKey=(id,action)=>String(id)+'::'+String(action);
  function taCreateOperationId(){try{if(typeof crypto!=='undefined'&&typeof crypto.randomUUID==='function')return crypto.randomUUID();}catch{}return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g,c=>{const r=Math.random()*16|0;return (c==='x'?r:(r&3|8)).toString(16);});}
  const taIsArmed=(id,action)=>taActionArms[taArmKey(id,action)]===true;
  function taClearAllArms(){for(const key of Object.keys(taActionArms))delete taActionArms[key];}
  function taAnyArmed(){return Object.values(taActionArms).some(Boolean);}
  function taSetArmed(id,action,on){
    taActionArms[taArmKey(id,action)]=!!on;
    const sw=document.getElementById(`taArm_${action}_${id}`),btn=document.getElementById(`taDo_${action}_${id}`);
    if(sw){sw.classList.toggle('is-on',!!on);sw.setAttribute('aria-checked',on?'true':'false');const label=sw.querySelector('.ta-switch-label');if(label)label.textContent=on?'Activé':'Désactivé';}
    if(btn)btn.disabled=!on;
  }
  function taStopAdminRealtime(){
    if(taAdminRealtimeRefreshTimer){window.clearTimeout(taAdminRealtimeRefreshTimer);taAdminRealtimeRefreshTimer=0;}
    if(taAdminRealtimeChannel){try{void supabaseClient.removeChannel(taAdminRealtimeChannel);}catch(e){console.warn('Nettoyage Realtime admin différé.',e?.message||'');}taAdminRealtimeChannel=null;}
  }
  function taScheduleAdminRealtimeRefresh(){
    if(taAdminRealtimeRefreshTimer)window.clearTimeout(taAdminRealtimeRefreshTimer);
    taAdminRealtimeRefreshTimer=window.setTimeout(async()=>{
      taAdminRealtimeRefreshTimer=0;
      if(taAdminRealtimeRefreshBusy||document.visibilityState!=='visible'||taState.mode!=='admin')return;
      if(typeof trAdminSessionVerified==='undefined'||!trAdminSessionVerified||taAnyArmed())return;
      if(document.getElementById('taAdminActionModal'))return;
      if(document.activeElement&&/^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement.tagName))return;
      taAdminRealtimeRefreshBusy=true;
      try{await renderAdmin({silent:true});}
      catch(e){console.warn('Actualisation Realtime admin différée.',e?.message||'');}
      finally{taAdminRealtimeRefreshBusy=false;}
    },300);
  }
  function taStartAdminRealtime(){
    if(!supabaseClient||typeof supabaseClient.channel!=='function'||taAdminRealtimeChannel)return;
    let channel=supabaseClient.channel('ta-admin-ambassadors-updates');
    for(const table of ['ambassador_profiles','ambassador_referrals','ambassador_ledger','ambassador_withdrawals','ambassador_notifications']){
      channel=channel.on('postgres_changes',{event:'*',schema:'public',table},()=>taScheduleAdminRealtimeRefresh());
    }
    taAdminRealtimeChannel=channel;
    channel.subscribe(status=>{if(status==='CHANNEL_ERROR'||status==='TIMED_OUT')console.warn('Realtime admin indisponible; le rafraîchissement périodique reste actif.');});
  }
  function renderAdminLoading(){setContent('<div class="ta-card">Chargement de la console Ambassadeurs…</div>');}
  async function adminCall(action,args={}){return call(action,args);}
  /* Console administrateur — chargement (24/12/2026) :
     - un seul appel serveur « admin_console » (statistiques, liste, retraits calculés en parallèle côté serveur)
       au lieu de trois appels et trois pré-requêtes réseau ; repli automatique sur les trois anciens appels ;
     - délai maximal de 20 s : plus d'écran « Chargement… » sans fin ;
     - chaque bloc peut échouer seul sans masquer les autres ;
     - une réponse plus ancienne ne remplace jamais une réponse plus récente (filtre, page, fiche) ;
     - actualisation automatique sans reconstruction de la page si rien n'a changé. */
  let taAdminRenderSeq=0,taAdminLastSignature=null;
  function taAvecDelai(promise,ms){let t;return Promise.race([promise,new Promise((_,ko)=>{t=setTimeout(()=>{const e=new Error('Le serveur met trop de temps à répondre. Vérifiez la connexion puis réessayez.');e.code='TIMEOUT';ko(e);},ms);})]).finally(()=>clearTimeout(t));}
  async function taAdminConsoleData(){
    const args={page:taState.adminPage,page_size:taState.adminPageSize,search:taState.adminSearch,status:taState.adminStatus,withdrawals_page:taState.adminWithdrawalPage,withdrawals_page_size:taState.adminWithdrawalPageSize};
    try{return await adminCall('admin_console',args);}
    catch(e){
      if(String(e?.code||'')!=='ACTION_NOT_SUPPORTED')throw e;
      const parts=await Promise.allSettled([adminCall('admin_overview'),adminCall('admin_list',{page:args.page,page_size:args.page_size,search:args.search,status:args.status}),adminCall('admin_withdrawals',{page:args.withdrawals_page,page_size:args.withdrawals_page_size})]);
      const part=r=>r.status==='fulfilled'?{ok:true,data:r.value}:{ok:false,code:r.reason?.code||'ERROR',message:r.reason?.message||'Indisponible.'};
      return {overview:part(parts[0]),list:part(parts[1]),withdrawals:part(parts[2])};
    }
  }
  function taAdminBlocErreur(message,colspan){return `<tr><td colspan="${colspan}"><span style="color:#b42318">${esc(message||'Données momentanément indisponibles.')}</span> <button class="ta-btn secondary" onclick="trAmbassadorAdminReload()">Réessayer</button></td></tr>`;}
  async function renderAdmin(options={}){
    taState.mode='admin';if(!options.silent){taClearAllArms();renderAdminLoading();}
    const seq=++taAdminRenderSeq;
    try{
      const detailWanted=taState.adminDetailId;
      const [consoleData,detailResult]=await taAvecDelai(Promise.all([taAdminConsoleData(),detailWanted?adminCall('admin_detail',{ambassador_id:detailWanted,referrals_page:taState.adminDetailPages.referrals,ledger_page:taState.adminDetailPages.ledger,withdrawals_page:taState.adminDetailPages.withdrawals,page_size:25}):Promise.resolve(null)]),20000);
      // Une réponse dépassée (filtre, page ou section changés entre-temps) est ignorée.
      if(seq!==taAdminRenderSeq||taState.mode!=='admin')return;
      if(!consoleData?.overview?.ok&&!consoleData?.list?.ok&&!consoleData?.withdrawals?.ok){const e=new Error(consoleData?.list?.message||consoleData?.overview?.message||'Console Ambassadeurs indisponible.');e.code=consoleData?.list?.code;throw e;}
      const signature=JSON.stringify([consoleData.overview,consoleData.list,consoleData.withdrawals,detailResult,taState.adminDetailId]);
      const monte=!!document.querySelector('#trAdminContent .ta-admin-scope');
      if(options.silent&&monte&&signature===taAdminLastSignature)return;
      taAdminLastSignature=signature;
      const ovOk=!!consoleData.overview?.ok,listOk=!!consoleData.list?.ok,wOk=!!consoleData.withdrawals?.ok;
      const overview=ovOk?consoleData.overview.data:{};
      const list=listOk?consoleData.list.data:{rows:[],total:taState.adminTotal,page:taState.adminPage,page_size:taState.adminPageSize};
      const withdrawals=wOk?consoleData.withdrawals.data:{rows:[],total:taState.adminWithdrawalTotal,page:taState.adminWithdrawalPage,page_size:taState.adminWithdrawalPageSize};
      if(listOk)taState.adminTotal=Number(list.total)||0;if(wOk){taState.adminWithdrawalTotal=Number(withdrawals.total)||0;taState.withdrawals=withdrawals.rows||[];}else taState.withdrawals=[]; // jamais d'anciennes lignes affichées comme si elles étaient à jour
      if(detailResult&&taState.adminDetailId===detailWanted)taState.adminDetail=detailResult;
      taStartAdminRealtime();
      const scrollAvant=options.silent?window.scrollY:null;
      const nd=v=>ovOk?v:'—',nm=v=>ovOk?money(v):'—';
      const stats=[['Ambassadeurs inscrits',nd(overview.total_profiles)],['Ambassadeurs actifs',nd(overview.active_profiles)],['Restaurants recommandés',nd(overview.referrals)],['Commissions totales générées',nm(overview.commissions)],['Retraits en attente',nm(overview.pending_withdrawals)],['Retraits payés',nm(overview.paid)]];
      const adminMonthly=overview.monthly_commissions||[];const adminMonthlyMax=Math.max(1,...adminMonthly.map(x=>Number(x.amount)||0));
      const adminGraph=adminMonthly.length?`<div style="display:flex;align-items:flex-end;gap:12px;min-height:165px;padding:12px 4px 0;border-bottom:1px solid #e7e2d8">${adminMonthly.map(m=>{const value=Number(m.amount)||0;const h=value>0?Math.max(8,Math.round(value/adminMonthlyMax*110)):3;const dt=new Date(String(m.month_start||'')+'T00:00:00');const label=Number.isNaN(dt.getTime())?'—':dt.toLocaleDateString('fr-FR',{month:'short'});return `<div style="flex:1;display:flex;flex-direction:column;justify-content:flex-end;align-items:center;gap:6px;height:145px" title="${esc(label)} : ${esc(money(value))}"><small style="font-size:10px;text-align:center">${value?esc(money(value)):''}</small><div style="width:min(48px,80%);height:${h}px;border-radius:7px 7px 0 0;background:linear-gradient(180deg,#d2b46a,#2d6a4f)"></div><span style="font-size:11px;color:#66736a;text-transform:capitalize">${esc(label)}</span></div>`;}).join('')}</div>`:(ovOk?'<p class="ta-muted">Aucune donnée mensuelle disponible.</p>':`<p style="color:#b42318">${esc(consoleData.overview?.message||'Statistiques momentanément indisponibles.')}</p>`);
      setContent(`<div class="ta-row" style="justify-content:space-between"><div><p class="ta-muted">CONSOLE ADMINISTRATEUR</p><h1 style="font-size:32px">Programme Ambassadeurs</h1></div><button class="ta-btn secondary" onclick="trAmbassadorAdminReload()">Actualiser</button></div><div class="ta-grid">${stats.map(s=>`<div class="ta-card"><p class="ta-muted">${esc(s[0])}</p><div class="ta-stat" style="font-size:22px">${typeof s[1]==='number'?new Intl.NumberFormat('fr-FR').format(s[1]):esc(s[1])}</div></div>`).join('')}</div><div class="ta-row" style="gap:10px;flex-wrap:wrap;margin:16px 0"><button class="ta-btn" onclick="trAmbassadorAdminOpenWithdrawals()">Voir les demandes de retrait</button><button class="ta-btn secondary" onclick="trAmbassadorAdminOpenSuspensionsBonuses(${Number(overview.suspended_profiles)||0}, '${esc(money(overview.bonus))}')">Suspensions et bonus</button></div><div class="ta-card"><h2 style="font-size:22px">Évolution mensuelle des commissions</h2><p class="ta-muted" style="margin-top:5px">Montants enregistrés en base sur les six derniers mois.</p>${adminGraph}</div><div class="ta-card"><h2 style="font-size:22px">Tous les ambassadeurs</h2><div class="ta-row" style="margin:12px 0"><input class="ta-field" style="max-width:320px;margin:0" id="taAdminSearch" placeholder="Nom, e-mail ou code" value="${esc(taState.adminSearch)}"><select class="ta-field" style="max-width:180px;margin:0" id="taAdminStatus"><option value="">Tous les statuts</option><option value="active" ${taState.adminStatus==='active'?'selected':''}>Actifs</option><option value="suspended" ${taState.adminStatus==='suspended'?'selected':''}>Suspendus</option></select><button class="ta-btn" onclick="trAmbassadorAdminFilter()">Rechercher</button></div><div class="ta-table-wrap"><table class="ta-table"><thead><tr><th>Créateur</th><th>Code promo</th><th>Restaurants</th><th>Gains totaux</th><th>À retirer</th><th>Statut</th><th>Action</th></tr></thead><tbody>${list.rows.map(x=>`<tr><td><div style="display:flex;align-items:center;gap:9px;min-width:180px"><img src="${esc(x.profile.avatar_url||'')}" alt="" loading="lazy" style="width:38px;height:38px;flex:0 0 38px;border-radius:50%;object-fit:cover;background:#f4eee3;${x.profile.avatar_url?'':'display:none'}"><div><button type="button" class="ta-link-button" style="border:0;padding:0;background:transparent;color:inherit;font:inherit;font-weight:800;text-align:left;cursor:pointer" onclick="trAmbassadorAdminDetail('${x.profile.id}')">${esc(x.profile.full_name||'Ambassadeur')}</button><br><small>${esc(x.profile.social_display_name||x.profile.email||'')}</small><br><small>${esc(x.profile.email||'')}</small></div></div></td><td><b>${esc(x.profile.code)}</b></td><td>${Number(x.referral_count)||0}</td><td><b>${money(x.balance?.total_commissions??x.total_commissions??0)}</b></td><td><b>${money(x.balance?.available_balance??0)}</b></td><td>${esc(x.profile.status==='active'?'Actif':x.profile.status==='suspended'?'Suspendu':x.profile.status||'Inconnu')}</td><td><button class="ta-btn" onclick="trAmbassadorAdminDetail('${x.profile.id}')">Voir</button></td></tr>`).join('')||(listOk?'<tr><td colspan="7">Aucun ambassadeur trouvé.</td></tr>':taAdminBlocErreur(consoleData.list?.message,7))}</tbody></table></div><div class="ta-row" style="justify-content:flex-end;align-items:center;margin-top:12px"><span class="ta-muted">Page ${list.page} sur ${Math.max(1,Math.ceil((Number(list.total)||0)/(Number(list.page_size)||20)))} · ${list.total} compte(s)</span><button class="ta-btn secondary" ${list.page<=1?'disabled':''} onclick="trAmbassadorAdminPage(-1)">Précédent</button><button class="ta-btn secondary" ${list.page>=Math.max(1,Math.ceil((Number(list.total)||0)/(Number(list.page_size)||20)))?'disabled':''} onclick="trAmbassadorAdminPage(1)">Suivant</button></div></div><div class="ta-card" id="taAdminWithdrawalsSection" style="margin-top:18px"><h2 style="font-size:22px">Demandes de retrait <span class="ta-muted" style="font-size:13px">(${taState.withdrawals.filter(w=>['pending','processing'].includes(w.status)).length} à traiter)</span></h2><p class="ta-muted" style="margin:4px 0 12px">Vérifiez le bénéficiaire, le numéro, le moyen et le montant net. « Confirmer paiement effectué » ne doit être utilisé qu’après le transfert réel.</p><div class="ta-table-wrap"><table class="ta-table"><thead><tr><th>Ambassadeur</th><th>Demandé</th><th>Frais 1 %</th><th>Net à verser</th><th>Moyen / bénéficiaire / numéro</th><th>Date</th><th>Statut</th><th>Action</th></tr></thead><tbody>${taState.withdrawals.map(w=>`<tr><td>${esc(w.ambassador_profiles?.full_name||'Ambassadeur')}<br>${esc(w.ambassador_profiles?.email||'')}</td><td>${money(w.amount)}</td><td>${w.fee_amount!=null?money(w.fee_amount):'À vérifier côté serveur'}</td><td><b>${w.payout_amount!=null?money(w.payout_amount):'À vérifier côté serveur'}</b></td><td>${esc(w.payment_method)}<br>${esc(w.payout_name||'')}<br>${esc(w.payout_identifier)}</td><td>${date(w.requested_at)}</td><td>${({pending:'En attente',processing:'En traitement',paid:'Payé',rejected:'Rejeté'})[w.status]||esc(w.status)}</td><td>${w.status==='paid'?'Paiement déjà confirmé':w.status==='rejected'?'Rejet définitif · nouvelle demande requise':w.status==='pending'?`<button class="ta-btn secondary" onclick="trAmbassadorAdminWithdrawalAmount('${w.id}')">Modifier montant</button> <button class="ta-btn secondary" onclick="trAmbassadorAdminWithdrawal('${w.id}','processing')">En traitement</button> <button class="ta-btn" style="background:#11834b;border-color:#11834b;color:#fff" onclick="trAmbassadorAdminWithdrawal('${w.id}','paid')">Approuver / confirmer le paiement</button> <button class="ta-btn secondary" onclick="trAmbassadorAdminWithdrawal('${w.id}','rejected')">Rejeter</button>`:w.status==='processing'?`<button class="ta-btn" style="background:#11834b;border-color:#11834b;color:#fff" onclick="trAmbassadorAdminWithdrawal('${w.id}','paid')">Approuver / confirmer le paiement</button> <button class="ta-btn secondary" onclick="trAmbassadorAdminWithdrawal('${w.id}','rejected')">Rejeter</button>`:'—'}</td></tr>`).join('')||(wOk?'<tr><td colspan="8">Aucune demande.</td></tr>':taAdminBlocErreur(consoleData.withdrawals?.message,8))}</tbody></table></div><div class="ta-row" style="justify-content:flex-end;align-items:center;margin-top:12px"><span class="ta-muted">Page ${withdrawals.page} sur ${Math.max(1,Math.ceil((Number(withdrawals.total)||0)/(Number(withdrawals.page_size)||20)))} · ${withdrawals.total} demande(s)</span><button class="ta-btn secondary" ${withdrawals.page<=1?'disabled':''} onclick="trAmbassadorAdminWithdrawalPage(-1)">Précédent</button><button class="ta-btn secondary" ${withdrawals.page>=Math.max(1,Math.ceil((Number(withdrawals.total)||0)/(Number(withdrawals.page_size)||20)))?'disabled':''} onclick="trAmbassadorAdminWithdrawalPage(1)">Suivant</button></div></div>${taState.adminDetail?renderAdminDetail(taState.adminDetail):''}`);
      if(scrollAvant!==null)requestAnimationFrame(()=>window.scrollTo(0,scrollAvant));
      taAdminLastAutoRefresh=Date.now();
    }catch(e){if(seq!==taAdminRenderSeq)return;if(options.silent){console.warn('Actualisation administrative Ambassadeurs différée :',e?.message||'erreur serveur');return;}setContent(`<div class="ta-card"><h1 style="font-size:28px">Console Ambassadeurs indisponible</h1><p style="margin-top:10px">${esc(e.message)}</p><p class="ta-muted" style="margin-top:8px">Vérifiez que la migration SQL et la fonction ambassador-api ont été déployées.</p><button class="ta-btn" style="margin-top:14px" onclick="trAmbassadorAdminReload()">Réessayer</button></div>`);}
  }
  function adminDetailPager(key,page,total,size){const pages=Math.max(1,Math.ceil((Number(total)||0)/(Number(size)||25)));if(pages<=1)return '';return `<div class="ta-row" style="justify-content:flex-end;align-items:center;margin-top:10px"><span class="ta-muted">Page ${page} sur ${pages} · ${total} élément(s)</span><button class="ta-btn secondary" ${page<=1?'disabled':''} onclick="trAmbassadorAdminDetailPage('${key}',-1)">Précédent</button><button class="ta-btn secondary" ${page>=pages?'disabled':''} onclick="trAmbassadorAdminDetailPage('${key}',1)">Suivant</button></div>`;}
     function renderAdminDetail(d){
     const p=d.profile||{};
     const historyVisible=p.history_visible!==false;
     const id=esc(p.id||'');
     const count=Number(d.withdrawals_count)||0;
     const rows=Array.isArray(d.withdrawals)?d.withdrawals:[];
     const metric=(label,value,target)=>`<article class="ta-card ta-admin-financial-card"><div class="ta-admin-financial-card-head"><p class="ta-muted">${label}</p><button type="button" class="ta-admin-pencil" aria-label="Modifier ${label}" title="${target==='pending_withdrawals'?'Voir et corriger les demandes individuelles en attente':'Corriger par une écriture financière auditée'}" onclick="trAmbassadorAdminEditMetric('${id}','${target}')">✎</button></div><div class="ta-stat">${value==null?'Non disponible':money(value)}</div></article>`;
     const action=(key,label,text,kind='')=>{
       const api=key==='bonus'?`trAmbassadorAdminMoney('${id}','admin_bonus')`:key==='adjustment'?`trAmbassadorAdminMoney('${id}','admin_adjustment')`:key==='suspend'?`trAmbassadorAdminStatus('${id}','${p.status==='active'?'suspended':'active'}')`:`trAmbassadorAdminDelete('${id}')`;
       return `<article class="ta-admin-action-card"><div class="ta-admin-action-copy"><strong>${label}</strong><small>Activez l’interrupteur avant d’agir</small></div><button type="button" id="taArm_${key}_${id}" class="ta-safety-switch" role="switch" aria-checked="false" onclick="trAmbassadorArmAction('${id}','${key}')" aria-label="Autoriser : ${label}"><span class="ta-switch-knob" aria-hidden="true"></span><span class="ta-switch-label">Désactivé</span></button><button type="button" id="taDo_${key}_${id}" class="ta-btn ${kind}" disabled onclick="${api}">${text}</button></article>`;
     };
     const icon=historyVisible?'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/></svg>':'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 3l18 18M10.6 5.2A11.7 11.7 0 0 1 12 5c6.5 0 10 7 10 7a17 17 0 0 1-3.4 4.1M6.2 6.3C3.4 8.2 2 12 2 12s3.5 7 10 7c1.7 0 3.2-.5 4.5-1.2"/></svg>';
     const withdrawals=count>0?`<section class="ta-admin-detail-section" id="taAdminDetailWithdrawalsSection"><h3>Demandes de retrait (${count})</h3><p class="ta-muted">Les montants proviennent des demandes enregistrées. Confirmez un paiement uniquement après le transfert réel.</p>${rows.length?`<div class="ta-table-wrap ta-admin-wide-table"><table class="ta-table"><thead><tr><th>Date</th><th>Brut demandé</th><th>Frais 1 %</th><th>Net à verser</th><th>Moyen</th><th>Bénéficiaire</th><th>Téléphone / identifiant</th><th>Statut</th><th>Action</th></tr></thead><tbody>${rows.map(w=>`<tr><td>${date(w.requested_at)}</td><td>${money(w.amount)}</td><td>${w.fee_amount!=null?money(w.fee_amount):'À vérifier côté serveur'}</td><td><b>${w.payout_amount!=null?money(w.payout_amount):'À vérifier côté serveur'}</b></td><td>${esc(w.payment_method||'—')}</td><td>${esc(w.payout_name||'—')}</td><td class="ta-admin-break">${esc(w.payout_identifier||'—')}</td><td>${({pending:'En attente',processing:'En traitement',paid:'Payé',rejected:'Rejeté'})[w.status]||esc(w.status||'Inconnu')}</td><td>${['pending','processing'].includes(w.status)?`<div class="ta-admin-row-actions">${w.status==='pending'?`<button class="ta-btn secondary" onclick="trAmbassadorAdminWithdrawalAmount('${esc(w.id)}')">Modifier montant</button>`:''}<button class="ta-btn ta-btn-success" onclick="trAmbassadorAdminWithdrawal('${esc(w.id)}','paid')">Confirmer paiement</button><button class="ta-btn secondary" onclick="trAmbassadorAdminWithdrawal('${esc(w.id)}','rejected')">Rejeter</button></div>`:'<span class="ta-muted">Finalisée</span>'}</td></tr>`).join('')}</tbody></table></div>`:'<p class="ta-muted">Aucune ligne sur cette page.</p>'}${adminDetailPager('withdrawals',Number(d.withdrawals_page)||1,count,Number(d.page_size)||25)}</section>`:'';
     return `<section id="taAdminAmbassadorDetail" class="ta-card ta-admin-ambassador-detail" style="margin-top:18px;scroll-margin-top:24px" aria-labelledby="taAdminDetailTitle">
       <div class="ta-admin-detail-header"><div><span class="ta-eyebrow">FICHE AMBASSADEUR</span><h2 id="taAdminDetailTitle">${esc(p.full_name||'Ambassadeur')}</h2></div><button class="ta-btn secondary" onclick="trAmbassadorAdminCloseDetail()">Fermer la fiche</button></div>
       <div class="ta-admin-identity"><span><b>E-mail</b>${esc(p.email||'—')}</span><span><b>Code ambassadeur</b><strong class="ta-admin-code">${esc(p.code||'—')}</strong></span><span><b>Statut</b>${esc(p.status==='active'?'Actif':p.status==='suspended'?'Suspendu':p.status||'Inconnu')}</span><span><b>Profil social</b>${safeAmbassadorSocialUrl(p.social_link)?`<a href="${esc(safeAmbassadorSocialUrl(p.social_link))}" target="_blank" rel="noopener noreferrer">Ouvrir le profil ↗</a>`:'Non renseigné'}</span></div>
       <div class="ta-grid ta-admin-financial-grid">${metric('Commissions',d.balance?.total_commissions,'commissions')}${metric('Disponible',d.balance?.available_balance,'available_balance')}${metric('Retraits en attente',d.balance?.pending_withdrawals,'pending_withdrawals')}</div>
       <p class="ta-admin-backend-note">Toute correction des commissions ou du solde crée une écriture compensatrice et une trace d’audit côté serveur. Le total des retraits en attente reste calculé à partir des demandes individuelles, qui seules peuvent être corrigées.</p>
       <section class="ta-admin-detail-section"><span class="ta-eyebrow">ACTIONS SENSIBLES</span><h3>Actions nécessitant une autorisation distincte</h3><div class="ta-admin-action-grid">${action('bonus','Ajouter un bonus','Ajouter un bonus')}${action('adjustment','Correction négative','Effectuer la correction','ta-action-negative')}${action('suspend',p.status==='active'?'Suspendre le compte':'Réactiver le compte',p.status==='active'?'Suspendre':'Réactiver','secondary')}${action('delete','Suppression définitive','Supprimer définitivement','secondary')}</div></section>
       <section class="ta-admin-history-control"><div><strong>Historique visible par l’ambassadeur</strong><p class="ta-muted">Désactiver la visibilité ne doit pas supprimer les écritures : l’historique comptable reste consultable par l’administration.</p></div><button class="ta-visibility-switch ${historyVisible?'is-on':'is-off'}" role="switch" aria-checked="${historyVisible?'true':'false'}" onclick="trAmbassadorAdminHistory('${id}',${historyVisible?'false':'true'})"><span class="ta-visibility-icon">${icon}</span><span>${historyVisible?'Activé':'Désactivé'}</span></button></section>
       ${withdrawals}
       <section class="ta-admin-detail-section"><h3>Restaurants recommandés (${Number(d.referrals_count)||0})</h3>${(d.referrals||[]).length?'<div class="ta-table-wrap"><table class="ta-table"><thead><tr><th>Restaurant</th><th>Code/slug</th><th>Forfait</th><th>Statut</th><th>Date</th></tr></thead><tbody>'+(d.referrals||[]).map(x=>`<tr><td>${esc(x.restaurants?.name||'Restaurant')}</td><td>${esc(x.restaurants?.slug||'—')}</td><td>${esc(x.restaurants?.plan||'—')}</td><td>${esc(x.restaurants?.subscription_status||'—')}</td><td>${date(x.attributed_at)}</td></tr>`).join('')+'</tbody></table></div>':'<p class="ta-muted">Aucun restaurant attribué.</p>'}${adminDetailPager('referrals',Number(d.referrals_page)||1,Number(d.referrals_count)||0,Number(d.page_size)||25)}</section>
       <section class="ta-admin-detail-section"><h3>Historique comptable complet (${Number(d.ledger_count)||0})</h3><p class="ta-muted">Réservé à l’administration autorisée, même si l’historique est masqué dans l’espace ambassadeur.</p>${(d.ledger||[]).length?'<div class="ta-table-wrap"><table class="ta-table"><thead><tr><th>Date</th><th>Type</th><th>Montant</th><th>Motif</th></tr></thead><tbody>'+(d.ledger||[]).map(x=>`<tr><td>${date(x.created_at)}</td><td>${esc(x.entry_type)}</td><td>${money(x.amount)}</td><td>${esc(x.note)}</td></tr>`).join('')+'</tbody></table></div>':'<p class="ta-muted">Aucune écriture sur cette page.</p>'}${adminDetailPager('ledger',Number(d.ledger_page)||1,Number(d.ledger_count)||0,Number(d.page_size)||25)}</section>
       <section class="ta-admin-detail-section"><h3>Journal d’audit administratif (${Number(d.admin_audit_count)||0})</h3><p class="ta-muted">Journal des corrections, retraits modifiés, changements de visibilité et de statut. Il ne remplace pas le registre comptable.</p>${(d.admin_audit||[]).length?'<div class="ta-table-wrap ta-admin-wide-table"><table class="ta-table"><thead><tr><th>Date</th><th>Action</th><th>Administrateur (UUID)</th><th>Avant</th><th>Après</th><th>Motif</th></tr></thead><tbody>'+(d.admin_audit||[]).map(x=>`<tr><td>${date(x.created_at)}</td><td>${esc(x.action||'—')}</td><td class="ta-admin-break">${esc(x.admin_user_id||'—')}</td><td class="ta-admin-audit-json">${esc(JSON.stringify(x.before_data||{}))}</td><td class="ta-admin-audit-json">${esc(JSON.stringify(x.after_data||{}))}</td><td>${esc(x.note||'—')}</td></tr>`).join('')+'</tbody></table></div>':'<p class="ta-muted">Aucune entrée d’audit n’est enregistrée pour le profil dans les 100 entrées récentes.</p>'}</section>
     </section>`;
   }
window.trAmbassadorAdminReload=()=>renderAdmin();
  window.trAmbassadorAdminOpenWithdrawals=()=>{
    const section=[...document.querySelectorAll('#trAdminContent h2')].find(el=>el.textContent.trim()==='Demandes de retrait');
    if(section){section.scrollIntoView({behavior:'smooth',block:'start'});section.setAttribute('tabindex','-1');section.focus({preventScroll:true});}
  };
  window.trAmbassadorAdminOpenSuspensionsBonuses=(suspendedCount,bonusTotal)=>{
    document.getElementById('taSuspensionBonusModal')?.remove();
    const overlay=document.createElement('div');overlay.id='taSuspensionBonusModal';
    overlay.style.cssText='position:fixed;inset:0;z-index:99999;background:rgba(12,18,29,.58);display:flex;align-items:center;justify-content:center;padding:20px';
    overlay.innerHTML=`<section role="dialog" aria-modal="true" aria-labelledby="taSuspensionBonusTitle" style="width:min(520px,100%);background:#fffdf8;border:1px solid #eadfcd;border-radius:20px;padding:24px;box-shadow:0 24px 80px #0003;color:#201b14"><div style="display:flex;justify-content:space-between;align-items:center;gap:12px"><h2 id="taSuspensionBonusTitle" style="margin:0;font-size:25px">Suspensions et bonus</h2><button type="button" class="ta-btn secondary" onclick="document.getElementById('taSuspensionBonusModal')?.remove()" aria-label="Fermer">Fermer</button></div><div class="ta-grid" style="margin-top:18px"><div class="ta-card"><p class="ta-muted">Ambassadeurs suspendus</p><div class="ta-stat" style="font-size:26px">${Number(suspendedCount)||0}</div></div><div class="ta-card"><p class="ta-muted">Total des bonus accordés</p><div class="ta-stat" style="font-size:26px">${String(bonusTotal||'0 FCFA')}</div></div></div><p class="ta-muted" style="margin:16px 0">Pour suspendre ou réactiver un compte, utilisez l’action correspondante dans la liste des ambassadeurs. Les bonus individuels sont visibles dans le détail financier de chaque profil.</p><div style="display:flex;justify-content:flex-end"><button type="button" class="ta-btn" onclick="document.getElementById('taSuspensionBonusModal')?.remove();const s=document.getElementById('taAdminStatus');if(s){s.value='suspended';trAmbassadorAdminFilter();}">Voir les comptes suspendus</button></div></section>`;
    overlay.addEventListener('click',event=>{if(event.target===overlay)overlay.remove();});
    document.body.appendChild(overlay);
  };
  window.trAmbassadorAdminFilter=()=>{taState.adminSearch=document.getElementById('taAdminSearch')?.value||'';taState.adminStatus=document.getElementById('taAdminStatus')?.value||'';taState.adminPage=1;renderAdmin();};
  window.trAmbassadorAdminPage=(delta)=>{const pages=Math.max(1,Math.ceil((taState.adminTotal||0)/(taState.adminPageSize||20)));taState.adminPage=Math.max(1,Math.min(pages,taState.adminPage+delta));renderAdmin();};
  window.trAmbassadorAdminWithdrawalPage=(delta)=>{const pages=Math.max(1,Math.ceil((taState.adminWithdrawalTotal||0)/(taState.adminWithdrawalPageSize||20)));taState.adminWithdrawalPage=Math.max(1,Math.min(pages,taState.adminWithdrawalPage+delta));renderAdmin();};
   window.trAmbassadorArmAction=(id,action)=>{if(['bonus','adjustment','suspend','delete'].includes(action))taSetArmed(id,action,!taIsArmed(id,action));};
   function taCloseModal(reset=true){
     const pending=taPendingAdminModal;document.getElementById('taAdminActionModal')?.remove();taPendingAdminModal=null;
     if(reset&&pending?.armAction)taSetArmed(pending.id,pending.armAction,false);
     if(taModalPreviousFocus&&document.contains(taModalPreviousFocus))taModalPreviousFocus.focus();taModalPreviousFocus=null;
   }
   window.trAmbassadorCloseAdminAction=()=>taCloseModal(true);
   function taShowModal(title,body,confirmText='Confirmer'){
     document.getElementById('taAdminActionModal')?.remove();taModalPreviousFocus=document.activeElement;
     const el=document.createElement('div');el.id='taAdminActionModal';el.className='ta-admin-modal-backdrop';
     el.innerHTML=`<section class="ta-admin-modal" role="dialog" aria-modal="true" aria-labelledby="taAdminActionModalTitle" tabindex="-1"><header class="ta-admin-modal-header"><div><span class="ta-eyebrow">TERANGARESTO · ADMINISTRATION</span><h2 id="taAdminActionModalTitle">${esc(title)}</h2></div><button type="button" class="ta-admin-modal-close" aria-label="Fermer" onclick="trAmbassadorCloseAdminAction()">×</button></header><div class="ta-admin-modal-body">${body}<p id="taAdminActionModalMessage" class="ta-admin-modal-message" aria-live="polite"></p></div><footer class="ta-admin-modal-footer"><button type="button" class="ta-btn secondary" onclick="trAmbassadorCloseAdminAction()">Annuler</button><button type="button" id="taAdminActionConfirm" class="ta-btn" onclick="trAmbassadorSubmitAdminAction()">${esc(confirmText)}</button></footer></section>`;
     el.addEventListener('click',e=>{if(e.target===el)taCloseModal(true);});el.addEventListener('keydown',e=>{if(e.key==='Escape'){e.preventDefault();taCloseModal(true);}});document.body.appendChild(el);el.querySelector('.ta-admin-modal')?.focus();
   }
   window.trAmbassadorAdminDetail=async(id)=>{
     try{taClearAllArms();taState.adminDetailId=id;taState.adminDetailPages={referrals:1,ledger:1,withdrawals:1};taState.adminDetail=await adminCall('admin_detail',{ambassador_id:id,referrals_page:1,ledger_page:1,withdrawals_page:1,page_size:25});await renderAdmin();requestAnimationFrame(()=>{const panel=document.getElementById('taAdminAmbassadorDetail');if(panel){panel.scrollIntoView({behavior:'smooth',block:'start'});panel.setAttribute('tabindex','-1');panel.focus({preventScroll:true});}});}catch(e){toast(e.message);}
   };
   window.trAmbassadorAdminDetailPage=async(key,delta)=>{
     if(!taState.adminDetailId||!['referrals','ledger','withdrawals'].includes(key))return;const d=taState.adminDetail||{},count=Number(d[key+'_count'])||0,size=Number(d.page_size)||25,current=Number(d[key+'_page'])||1,max=Math.max(1,Math.ceil(count/size));taState.adminDetailPages[key]=Math.max(1,Math.min(max,current+delta));
     try{const pg=taState.adminDetailPages;taState.adminDetail=await adminCall('admin_detail',{ambassador_id:taState.adminDetailId,referrals_page:pg.referrals,ledger_page:pg.ledger,withdrawals_page:pg.withdrawals,page_size:25});await renderAdmin();requestAnimationFrame(()=>document.getElementById('taAdminAmbassadorDetail')?.scrollIntoView({behavior:'smooth',block:'start'}));}catch(e){toast(e.message);}
   };
   window.trAmbassadorAdminCloseDetail=()=>{taClearAllArms();taState.adminDetail=null;taState.adminDetailId=null;taState.adminDetailPages={referrals:1,ledger:1,withdrawals:1};renderAdmin();};
   window.trAmbassadorAdminHistory=async(id,visible)=>{try{await adminCall('admin_history_visibility',{ambassador_id:id,visible:!!visible});taState.adminDetail=await adminCall('admin_detail',{ambassador_id:id,referrals_page:taState.adminDetailPages.referrals,ledger_page:taState.adminDetailPages.ledger,withdrawals_page:taState.adminDetailPages.withdrawals,page_size:25});await renderAdmin();}catch(e){toast(e.message||'Impossible de modifier la visibilité de l’historique.');}};
   window.trAmbassadorAdminMoney=(id,action)=>{
     const arm=action==='admin_bonus'?'bonus':action==='admin_adjustment'?'adjustment':null;if(!arm||!taIsArmed(id,arm)){toast('Activez d’abord l’interrupteur de sécurité associé.');return;}
     const bonus=action==='admin_bonus';taPendingAdminModal={type:'money',id,apiAction:action,armAction:arm,operationId:taCreateOperationId()};
     taShowModal(bonus?'Ajouter un bonus':'Correction négative',`<label class="ta-admin-modal-label" for="taAdminMoneyAmount">${bonus?'Montant du bonus':'Montant positif à soustraire'} (FCFA)</label><input id="taAdminMoneyAmount" class="ta-field" type="number" min="1" max="1000000000" step="1" inputmode="numeric" required placeholder="Ex. 2 000"><label class="ta-admin-modal-label" for="taAdminMoneyNote">Motif</label><textarea id="taAdminMoneyNote" class="ta-field" rows="3" maxlength="500">${bonus?'Bonus ajouté par l’administration':'Correction négative effectuée par l’administration'}</textarea><p class="ta-admin-modal-hint">La page attend la réponse réelle du serveur ; aucun solde n’est changé localement.</p>`,bonus?'Confirmer le bonus':'Confirmer la correction');
   };
   window.trAmbassadorAdminEditMetric=(id,target)=>{
     if(String(taState.adminDetailId||'')!==String(id)||!taState.adminDetail){toast('Ouvrez d’abord la fiche de cet ambassadeur.');return;}
     if(target==='pending_withdrawals'){
       taPendingAdminModal={type:'pending_summary',id:String(id)};
       taShowModal('Retraits en attente : total calculé',`<p>Ce montant est calculé à partir des demandes en attente et en cours de traitement. Il ne peut pas être écrasé indépendamment des demandes réelles sans désynchroniser les réservations de solde.</p><p>Pour corriger ce total, modifiez le montant d’une demande encore en attente grâce au bouton <strong>Modifier montant</strong>. Le serveur recalculera les frais de 1 %, le net à verser et le solde réservé de manière transactionnelle.</p>`,'Voir les demandes');
       return;
     }
     if(!['commissions','available_balance'].includes(target)){toast('Indicateur financier non modifiable.');return;}
     const current=Number(taState.adminDetail.balance?.[target]);
     if(!Number.isSafeInteger(current)||current<0){toast('La valeur actuelle du serveur est indisponible.');return;}
     const label=target==='commissions'?'commissions':'solde disponible';
     taPendingAdminModal={type:'financial_edit',id:String(id),target,current,operationId:taCreateOperationId()};
     taShowModal('Corriger le total des '+label,`<p>Valeur actuelle enregistrée : <strong>${money(current)}</strong>.</p><label class="ta-admin-modal-label" for="taAdminFinancialNewValue">Nouvelle valeur (FCFA)</label><input id="taAdminFinancialNewValue" class="ta-field" type="number" min="0" max="100000000000" step="1" inputmode="numeric" value="${current}" required><label class="ta-admin-modal-label" for="taAdminFinancialNote">Motif de la correction</label><textarea id="taAdminFinancialNote" class="ta-field" rows="3" maxlength="500" required>${target==='commissions'?'Correction administrative du total des commissions':'Correction administrative du solde disponible'}</textarea><p class="ta-admin-modal-hint">Cette action crée une écriture financière compensatrice et une trace d’audit côté serveur. Elle ne modifie pas directement le chiffre affiché.</p>`,'Confirmer la correction');
   };
   window.trAmbassadorAdminWithdrawalAmount=(id)=>{
     const w=taFindWithdrawal(id);if(!w){toast('Demande introuvable. Actualisez les données.');return;}
     if(String(w.status)!=='pending'){toast('Seules les demandes en attente peuvent être modifiées.');return;}
     taPendingAdminModal={type:'withdrawal_amount',id:String(w.id),withdrawal:w,operationId:taCreateOperationId()};
     taShowModal('Modifier le montant de la demande',`<dl class="ta-admin-withdrawal-summary"><div><dt>Bénéficiaire</dt><dd>${esc(w.payout_name||'Non renseigné')}</dd></div><div><dt>Montant actuel</dt><dd>${money(w.amount)}</dd></div><div><dt>Moyen</dt><dd>${esc(w.payment_method||'—')}</dd></div><div><dt>Téléphone / identifiant</dt><dd class="ta-admin-break">${esc(w.payout_identifier||'—')}</dd></div><div><dt>Statut</dt><dd>En attente</dd></div></dl><label class="ta-admin-modal-label" for="taAdminWithdrawalNewAmount">Nouveau montant brut (FCFA)</label><input id="taAdminWithdrawalNewAmount" class="ta-field" type="number" min="2000" max="100000000" step="1" inputmode="numeric" value="${Number(w.amount)||2000}" required><label class="ta-admin-modal-label" for="taAdminWithdrawalEditNote">Motif (obligatoire)</label><textarea id="taAdminWithdrawalEditNote" class="ta-field" rows="3" maxlength="1000" required>Correction du montant de la demande par l’administration</textarea><p class="ta-admin-modal-hint">Le serveur verrouille la demande et recalcule les frais (1 %), le net à verser et le solde réservé. Une demande déjà payée, rejetée ou en traitement sera refusée.</p>`,'Enregistrer le nouveau montant');
   };
   window.trAmbassadorAdminStatus=(id,status)=>{
     if(!taIsArmed(id,'suspend')){toast('Activez d’abord l’interrupteur de sécurité de la suspension / réactivation.');return;}const suspended=status==='suspended';taPendingAdminModal={type:'status',id,status,armAction:'suspend'};
     taShowModal(suspended?'Confirmer la suspension':'Confirmer la réactivation',`<p>${suspended?'Le compte sera suspendu et le code ne devra plus être accepté pour de nouvelles attributions.':'Le compte sera réactivé selon les règles serveur existantes.'}</p><label class="ta-admin-confirm-check"><input id="taAdminStatusConfirmed" type="checkbox"><span>Je confirme explicitement cette modification de statut.</span></label>`,suspended?'Confirmer la suspension':'Confirmer la réactivation');
   };
   window.trAmbassadorAdminDelete=(id)=>{
     if(!taIsArmed(id,'delete')){toast('Activez d’abord l’interrupteur de sécurité de la suppression.');return;}taPendingAdminModal={type:'delete',id,armAction:'delete'};
     taShowModal('Suppression définitive du profil',`<p><strong>Attention :</strong> la suppression peut être irréversible. Les protections serveur doivent refuser l’opération si des retraits, des écritures ou des références historiques l’exigent. L’identité Supabase Auth ne doit pas être supprimée.</p><label class="ta-admin-modal-label" for="taAdminDeleteWord">Tapez <code>SUPPRIMER</code> pour confirmer.</label><input id="taAdminDeleteWord" class="ta-field" type="text" autocomplete="off" spellcheck="false" placeholder="SUPPRIMER" required>`,'Supprimer définitivement');
   };
   function taFindWithdrawal(id){const all=[...(Array.isArray(taState.withdrawals)?taState.withdrawals:[]),...(Array.isArray(taState.adminDetail?.withdrawals)?taState.adminDetail.withdrawals:[])];return all.find(w=>String(w.id)===String(id))||null;}
   window.trAmbassadorAdminWithdrawal=(id,status)=>{
     const w=taFindWithdrawal(id);if(!w){toast('Demande introuvable dans les données chargées. Actualisez la console.');return;}
     if(!['pending','processing'].includes(String(w.status))||!['processing','paid','rejected'].includes(status)){toast('Cette demande est déjà finalisée ou ne permet pas cette action.');return;}
     taPendingAdminModal={type:'withdrawal',id:String(w.id),status,withdrawal:w};
     const label=status==='paid'?'Confirmer le paiement réel':status==='rejected'?'Rejeter la demande':'Passer en traitement';
     const body=`<p>Contrôlez les informations de la demande enregistrée.</p><dl class="ta-admin-withdrawal-summary"><div><dt>Bénéficiaire</dt><dd>${esc(w.payout_name||'Non renseigné')}</dd></div><div><dt>Montant brut</dt><dd>${money(w.amount)}</dd></div><div><dt>Frais (1 %)</dt><dd>${w.fee_amount!=null?money(w.fee_amount):'À vérifier côté serveur'}</dd></div><div><dt>Net à verser</dt><dd>${w.payout_amount!=null?money(w.payout_amount):'À vérifier côté serveur'}</dd></div><div><dt>Moyen de paiement</dt><dd>${esc(w.payment_method||'—')}</dd></div><div><dt>Téléphone / identifiant</dt><dd class="ta-admin-break">${esc(w.payout_identifier||'—')}</dd></div><div><dt>Date de demande</dt><dd>${date(w.requested_at)}</dd></div><div><dt>Statut actuel</dt><dd>${esc(w.status)}</dd></div></dl>${status==='paid'?'<label class="ta-admin-confirm-check"><input id="taAdminRealTransferConfirmed" type="checkbox"><span>Je confirme que le transfert réel a déjà été effectué au bénéficiaire.</span></label>':''}${status==='rejected'?'<label class="ta-admin-modal-label" for="taAdminWithdrawalNote">Motif du rejet (obligatoire)</label><textarea id="taAdminWithdrawalNote" class="ta-field" rows="3" maxlength="500" required></textarea>':''}${status==='processing'?'<p class="ta-admin-modal-hint">Cette action ne confirme pas un versement.</p>':''}`;
     taShowModal(label,body,label);
   };
   window.trAmbassadorSubmitAdminAction=async()=>{
     const p=taPendingAdminModal;if(!p)return;const btn=document.getElementById('taAdminActionConfirm'),msg=document.getElementById('taAdminActionModalMessage');if(btn){btn.disabled=true;btn.textContent='Traitement…';}
     try{
       if(p.type==='pending_summary'){taCloseModal(false);requestAnimationFrame(()=>{const panel=document.getElementById('taAdminDetailWithdrawalsSection')||document.getElementById('taAdminWithdrawalsSection');if(panel){panel.scrollIntoView({behavior:'smooth',block:'start'});panel.setAttribute('tabindex','-1');panel.focus({preventScroll:true});}});return;}
       if(p.type==='financial_edit'){
         const newValue=Number(document.getElementById('taAdminFinancialNewValue')?.value??'');const note=(document.getElementById('taAdminFinancialNote')?.value??'').trim();if(!Number.isSafeInteger(newValue)||newValue<0||newValue>100000000000)throw new Error('Saisissez un montant entier positif ou nul en FCFA.');if(note.length<3)throw new Error('Le motif doit contenir au moins 3 caractères.');
         await adminCall('admin_financial_edit',{ambassador_id:p.id,target:p.target,new_value:newValue,note,operation_id:p.operationId});
       }else if(p.type==='withdrawal_amount'){
         const newAmount=Number(document.getElementById('taAdminWithdrawalNewAmount')?.value??'');const note=(document.getElementById('taAdminWithdrawalEditNote')?.value??'').trim();if(!Number.isSafeInteger(newAmount)||newAmount<2000||newAmount>100000000)throw new Error('Le montant doit être un entier compris entre 2 000 et 100 000 000 FCFA.');if(note.length<3)throw new Error('Le motif doit contenir au moins 3 caractères.');
         await adminCall('admin_withdrawal_amount_update',{withdrawal_id:p.id,new_amount:newAmount,admin_note:note,operation_id:p.operationId});
       }else if(p.type==='money'){
         const amount=Number(document.getElementById('taAdminMoneyAmount')?.value??'');const note=(document.getElementById('taAdminMoneyNote')?.value??'').trim();if(!Number.isSafeInteger(amount)||amount<=0)throw new Error('Saisissez un montant entier positif en FCFA.');
         await adminCall(p.apiAction,{ambassador_id:p.id,amount,note,operation_id:p.operationId});
       }else if(p.type==='status'){
         if(!document.getElementById('taAdminStatusConfirmed')?.checked)throw new Error('Cochez la confirmation explicite.');await adminCall('admin_status',{ambassador_id:p.id,status:p.status});
       }else if(p.type==='delete'){
         if(document.getElementById('taAdminDeleteWord')?.value!=='SUPPRIMER')throw new Error('Tapez exactement SUPPRIMER.');const result=await adminCall('admin_delete',{ambassador_id:p.id,confirmation:'SUPPRIMER DEFINITIVEMENT'});if(result?.auth_identity_retained)toast('Profil supprimé ; identité de connexion conservée.');if(taState.adminDetailId===p.id){taState.adminDetail=null;taState.adminDetailId=null;}
       }else if(p.type==='withdrawal'){
         let note='';if(p.status==='paid'&&!document.getElementById('taAdminRealTransferConfirmed')?.checked)throw new Error('Confirmez que le transfert réel a déjà été effectué.');if(p.status==='rejected'){note=(document.getElementById('taAdminWithdrawalNote')?.value||'').trim();if(note.length<3)throw new Error('Le motif du rejet doit contenir au moins 3 caractères.');}
         await adminCall('admin_withdrawal_update',{withdrawal_id:p.id,status:p.status,admin_note:note});
       }
       const id=p.id;taClearAllArms();taPendingAdminModal=null;document.getElementById('taAdminActionModal')?.remove();taModalPreviousFocus=null;
       toast(p.type==='withdrawal'?(p.status==='paid'?'Paiement enregistré côté serveur.':p.status==='rejected'?'Demande rejetée.':'Demande passée en traitement.'):p.type==='withdrawal_amount'?'Montant de la demande corrigé ; frais et net recalculés côté serveur.':p.type==='financial_edit'?'Correction financière enregistrée et auditée côté serveur.':p.type==='money'?(p.apiAction==='admin_bonus'?'Bonus enregistré.':'Correction enregistrée.'):p.type==='status'?'Statut mis à jour.':'Action terminée.');
       await renderAdmin();if(taState.adminDetailId)requestAnimationFrame(()=>document.getElementById('taAdminAmbassadorDetail')?.scrollIntoView({behavior:'smooth',block:'start'}));
     }catch(e){if(msg)msg.textContent=e?.message||'Échec de l’opération. Aucune réussite n’est annoncée sans confirmation du serveur.';else toast(e?.message||'Échec de l’opération.');}
     finally{const current=document.getElementById('taAdminActionConfirm');if(current&&taPendingAdminModal){current.disabled=false;current.textContent=p.type==='financial_edit'?'Confirmer la correction':p.type==='withdrawal_amount'?'Enregistrer le nouveau montant':p.type==='money'?(p.apiAction==='admin_bonus'?'Confirmer le bonus':'Confirmer la correction'):p.type==='status'?(p.status==='suspended'?'Confirmer la suspension':'Confirmer la réactivation'):p.type==='delete'?'Supprimer définitivement':p.status==='paid'?'Confirmer le paiement réel':p.status==='rejected'?'Rejeter la demande':'Passer en traitement';}}
   };
window.trAmbassadorAdminOpen=()=>{taClearAllArms();taState.adminDetail=null;taState.adminDetailId=null;taState.adminDetailPages={referrals:1,ledger:1,withdrawals:1};taState.mode='admin';renderAdmin();};
  // Public route and navigation entry.
  const main=document.getElementById('app');
  if(main&&!document.getElementById('view-ambassadors'))main.insertAdjacentHTML('beforeend','<section class="view" id="view-ambassadors"></section>');
  const nav=document.getElementById('gnavTabs');
  if(nav&&!nav.querySelector('[data-view="ambassadors"]'))nav.insertAdjacentHTML('beforeend','<button class="gnav-tab" data-view="ambassadors" onclick="trAmbassadorPublic();closeMobileNav();">Ambassadeurs</button>');
  // Route setView through existing navigation while rendering only the new view.
  const originalSetView=window.setView;
  if(typeof originalSetView==='function'){
    window.setView=function(view){
      originalSetView(view);
      if(view==='ambassadors'){
        window.setTimeout(()=>{void enterAmbassadorView();},0);
      }else{
        taStopRealtime();taStopAdminRealtime();
        // Navigation away from this view must not log the ambassador out or clear
        // the persisted return preference. Only an explicit sign-out clears it.
        document.body.classList.remove('ta-ambassador-dashboard-mode');
      }
    };
  }
  // Add one native admin-console section and route its loader without touching existing admin actions.
  if(typeof TR_ADMIN_SECTIONS!=='undefined'&&!TR_ADMIN_SECTIONS.some(x=>x.id==='ambassadors'))TR_ADMIN_SECTIONS.push({id:'ambassadors',label:'Ambassadeurs',icon:'users',title:'Ambassadeurs',subtitle:'Profils, commissions et demandes de retrait du programme.'});
  // The original admin console may have rendered its navigation before this
  // extension initialized, so refresh it after registering the new section.
  if(typeof trAdminRenderNav==='function')trAdminRenderNav();
  if(typeof trAdminLoadSection==='function'){
    const originalAdminLoad=trAdminLoadSection;
    window.trAdminLoadSection=async function(section){if(section==='ambassadors'){if(!trAdminSessionVerified)return;taStopRealtime();taState.mode='admin';renderAdmin();return;}if(taState.mode==='admin'){taStopAdminRealtime();taState.mode='public';}return originalAdminLoad(section);};
  }
  // Subscription-only ambassador discount quote: all discount eligibility and
  // payable amounts come from paytech-checkout, never from browser-side logic.
  const TR_AMBASSADOR_CHECKOUT_CODE_KEY='tr_ambassador_checkout_code_v1';
  function trAmbassadorNormalizeCode(value){return String(value||'').toUpperCase().replace(/\s+/g,'').slice(0,24);}
  function trAmbassadorPlanCycle(buttonId){
    if(buttonId==='obPayBtn')return {plan:(typeof obState!=='undefined'&&obState.plan==='pro')?'pro':'starter',cycle:(typeof obState!=='undefined'&&obState.billing==='annual')?'annual':'monthly'};
    return {plan:(typeof abonSelectedPlan!=='undefined'&&abonSelectedPlan==='pro')?'pro':'starter',cycle:(typeof abonSelectedCycle!=='undefined'&&abonSelectedCycle==='annual')?'annual':'monthly'};
  }
  function trAmbassadorApplyQuote(buttonId,quote,code,plan,cycle,verificationFailed=false){
    const inputId='trAmbassadorCodeInput_'+buttonId,box=document.getElementById('trAmbassadorCodeBox_'+buttonId);
    const input=document.getElementById(inputId),current=trAmbassadorPlanCycle(buttonId);
    if(!box||!input||trAmbassadorNormalizeCode(input.value)!==trAmbassadorNormalizeCode(code)||String(current.plan)!==String(plan)||String(current.cycle)!==String(cycle))return;
    const base=Number(quote?.base_amount),discount=Number(quote?.discount_amount),amount=Number(quote?.amount);
    const price=priceForPlanCycle(plan,cycle);
    const validAmounts=Number.isSafeInteger(base)&&Number.isSafeInteger(discount)&&Number.isSafeInteger(amount)&&base>=0&&discount>=0&&amount>=0&&base-discount===amount;
    const verified=!verificationFailed&&validAmounts&&quote?.offer_quote_checked===true;
    box.dataset.offerChecked=verified?'true':'false';
    box.dataset.offerCode=trAmbassadorNormalizeCode(code);
    box.dataset.offerPlan=String(plan);
    box.dataset.offerCycle=String(cycle);
    box.dataset.offerBaseAmount=String(verified?base:price);
    box.dataset.offerDiscountAmount=String(verified?discount:0);
    box.dataset.offerAmount=String(verified?amount:price);
    box.dataset.offerValid=verified&&quote?.valid===true&&quote?.discount_applied===true?'true':'false';
    box.dataset.offerVerificationError=(!verified||quote?.verification_error===true)?'true':'false';
    const msg=box.querySelector('.ta-msg'),preview=box.querySelector('.ta-price-preview');
    if(msg){
      if(!code){msg.textContent='';msg.className='ta-msg';msg.style.color='';}
      else if(!verified||quote?.verification_error===true){msg.textContent='Impossible de vérifier ce code pour le moment. Aucune réduction ne sera appliquée. Vous pouvez continuer au tarif normal.';msg.className='ta-msg bad';msg.style.color='#b42318';}
      else if(quote?.valid===true&&quote?.discount_applied===true){msg.textContent='Code ambassadeur validé ! Vous bénéficiez d’une réduction de 10 %.';msg.className='ta-msg good';msg.style.color='#167447';}
      else{msg.textContent='Code ambassadeur invalide ou non actif. Aucune réduction ne sera appliquée. Vous pouvez continuer au tarif normal.';msg.className='ta-msg bad';msg.style.color='#b42318';}
    }
    const showBase=verified?base:price,showDiscount=verified?discount:0,showAmount=verified?amount:price,suffix=cycle==='annual'?'/ an':'/mois';
    if(preview){preview.textContent=showDiscount>0?('Tarif applicable : '+fmt(showBase)+' − remise de 10 % ('+fmt(showDiscount)+') = '+fmt(showAmount)+' '+suffix):('Montant à payer : '+fmt(showAmount)+' '+suffix);}
    if(buttonId==='paytechBtn'){
      const total=document.getElementById('abonTotalAmountDisplay'),description=document.getElementById('abonPaymentDescription'),btn=document.getElementById('paytechBtn');
      if(total)total.textContent=fmt(showAmount)+' '+suffix;
      if(description)description.textContent='Vous allez être redirigé vers PayTech pour régler '+fmt(showAmount)+' '+suffix+'. Ce forfait ne s’active qu’après confirmation réelle du paiement — jamais avant, jamais automatiquement. Aucun essai gratuit sur Starter ou Premium.';
      if(btn&&!btn.disabled){btn.innerHTML=`${ic('externalLink',15)} Payer ${fmt(showAmount)}`;hydrateIcons();}
    }else{
      const btn=document.getElementById('obPayBtn');
      if(btn&&!btn.disabled){btn.innerHTML=`${ic('externalLink',15)} Payer ${fmt(showAmount)}`;hydrateIcons();}
    }
  }
  window.trAmbassadorApplyQuote=trAmbassadorApplyQuote;
  window.trAmbassadorGetOffer=(buttonId,code,plan,cycle)=>{
    const normalized=trAmbassadorNormalizeCode(code),box=document.getElementById('trAmbassadorCodeBox_'+buttonId),base=priceForPlanCycle(plan,cycle);
    if(!normalized)return {base_amount:base,discount_amount:0,amount:base,offer_quote_checked:true,offer_quote_code:''};
    const checked=!!box&&box.dataset.offerChecked==='true'&&box.dataset.offerCode===normalized&&box.dataset.offerPlan===String(plan)&&box.dataset.offerCycle===String(cycle);
    if(!checked)return {base_amount:base,discount_amount:0,amount:base,offer_quote_checked:false,offer_quote_code:normalized};
    return {base_amount:Number(box.dataset.offerBaseAmount),discount_amount:Number(box.dataset.offerDiscountAmount),amount:Number(box.dataset.offerAmount),offer_quote_checked:true,offer_quote_code:normalized};
  };
  function ensureCodeField(buttonId){
    const button=document.getElementById(buttonId),boxId='trAmbassadorCodeBox_'+buttonId,inputId='trAmbassadorCodeInput_'+buttonId;
    if(!button||document.getElementById(boxId))return;
    const box=document.createElement('div');box.id=boxId;box.className='tr-ambassador-code-box';
    box.style.cssText='margin:10px 0;padding:10px 12px;border:1px solid #eadcc2;border-radius:12px;background:#fffaf2;min-width:0;max-width:100%;box-sizing:border-box;';
    box.innerHTML='<label for="'+inputId+'" style="display:block;font-size:12px;font-weight:700;margin:0 0 6px;color:#805514">Code ambassadeur (facultatif)</label><input id="'+inputId+'" autocomplete="off" maxlength="24" placeholder="Saisissez le code de votre ambassadeur" style="display:block;width:100%;min-width:0;max-width:100%;box-sizing:border-box;min-height:44px;padding:10px 12px;border:1px solid #d9d1c3;border-radius:9px;background:#fff;font-size:14px;color:#2b1810"><div class="ta-msg" aria-live="polite"></div><div class="ta-price-preview" aria-live="polite" style="font-size:12px;font-weight:700;color:#5e4928;margin-top:7px">Montant à payer : —</div><p style="font-size:11px;color:#777;margin:6px 0 0">Facultatif : un code invalide ou une indisponibilité n’empêche pas le paiement au tarif normal.</p>';
    button.parentNode.insertBefore(box,button);
    const input=box.querySelector('input');let timer=null,sequence=0;box.__trCancelAmbassadorQuote=()=>{sequence++;clearTimeout(timer);timer=null;};
    let initialCode='';
    try{initialCode=new URLSearchParams(location.search).get('ambassador')||window.sessionStorage.getItem(TR_AMBASSADOR_CHECKOUT_CODE_KEY)||'';}catch{}
    if(initialCode)input.value=trAmbassadorNormalizeCode(initialCode);
    const refreshPrice=()=>{const cfg=trAmbassadorPlanCycle(buttonId),base=priceForPlanCycle(cfg.plan,cfg.cycle);box.dataset.offerChecked='false';box.dataset.offerCode=trAmbassadorNormalizeCode(input.value);box.dataset.offerPlan=cfg.plan;box.dataset.offerCycle=cfg.cycle;box.dataset.offerBaseAmount=String(base);box.dataset.offerDiscountAmount='0';box.dataset.offerAmount=String(base);box.dataset.offerValid='false';box.dataset.offerVerificationError=input.value.trim()?'true':'false';const msg=box.querySelector('.ta-msg');if(msg){msg.textContent='';msg.className='ta-msg';msg.style.color='';}const preview=box.querySelector('.ta-price-preview');if(preview)preview.textContent='Montant à payer : '+fmt(base)+' '+(cfg.cycle==='annual'?'/ an':'/mois');if(buttonId==='paytechBtn'){const total=document.getElementById('abonTotalAmountDisplay');if(total)total.textContent=fmt(base)+' '+(cfg.cycle==='annual'?'/ an':'/mois');const desc=document.getElementById('abonPaymentDescription');if(desc)desc.textContent='Vous allez être redirigé vers PayTech pour régler '+fmt(base)+' '+(cfg.cycle==='annual'?'/ an':'/mois')+'. Ce forfait ne s’active qu’après confirmation réelle du paiement. Aucun essai gratuit sur Starter ou Premium.';}}
    async function validateCurrentCode(){
      const code=trAmbassadorNormalizeCode(input.value),cfg=trAmbassadorPlanCycle(buttonId),thisSequence=++sequence;
      clearTimeout(timer);
      try{if(code)window.sessionStorage.setItem(TR_AMBASSADOR_CHECKOUT_CODE_KEY,code);else window.sessionStorage.removeItem(TR_AMBASSADOR_CHECKOUT_CODE_KEY);}catch{}
      refreshPrice();
      if(!code){trAmbassadorApplyQuote(buttonId,{base_amount:priceForPlanCycle(cfg.plan,cfg.cycle),discount_amount:0,amount:priceForPlanCycle(cfg.plan,cfg.cycle),offer_quote_checked:true,valid:false,discount_applied:false},'',cfg.plan,cfg.cycle);return;}
      const msg=box.querySelector('.ta-msg');if(msg){msg.textContent='Vérification du code…';msg.className='ta-msg wait';msg.style.color='#946716';}
      timer=setTimeout(async()=>{
        try{
          const restaurantId=(typeof RESTAURANT!=='undefined'&&RESTAURANT?.id)||(typeof activeRestaurantId!=='undefined'&&activeRestaurantId)||(typeof obState!=='undefined'&&(obState.restaurantId||obState.createdRestaurantId))||'';
          const {data,error}=await supabaseClient.functions.invoke('paytech-checkout',{body:{action:'quote_ambassador_code',restaurant_id:String(restaurantId),plan:cfg.plan,billing_cycle:cfg.cycle,ambassador_code:code}});
          if(thisSequence!==sequence||trAmbassadorNormalizeCode(input.value)!==code)return;
          if(error||!data||data.checkout_state!=='quote')trAmbassadorApplyQuote(buttonId,null,code,cfg.plan,cfg.cycle,true);
          else trAmbassadorApplyQuote(buttonId,data,code,cfg.plan,cfg.cycle,false);
        }catch(e){if(thisSequence===sequence&&trAmbassadorNormalizeCode(input.value)===code)trAmbassadorApplyQuote(buttonId,null,code,cfg.plan,cfg.cycle,true);}
      },300);
    }
    input.addEventListener('input',validateCurrentCode);
    // Immediately quote a URL-prefilled or restored code; the checkout always rechecks it server-side.
    validateCurrentCode();
  }
  window.trAmbassadorGetCode=(buttonId)=>{
    const allowed={obPayBtn:'trAmbassadorCodeInput_obPayBtn',paytechBtn:'trAmbassadorCodeInput_paytechBtn'};
    const inputId=allowed[buttonId];
    let input=inputId?document.getElementById(inputId):null;
    if(!input){
      const candidates=['trAmbassadorCodeInput_obPayBtn','trAmbassadorCodeInput_paytechBtn'].map(id=>document.getElementById(id)).filter(Boolean);
      input=candidates.find(el=>el.value.trim()&&el.getClientRects().length>0&&!el.closest('details:not([open])'))||null;
    }
    const code=trAmbassadorNormalizeCode(input?.value||'');
    if(!code)return '';
    const box=document.getElementById('trAmbassadorCodeBox_'+(buttonId||''));
    const cfg=trAmbassadorPlanCycle(buttonId||'paytechBtn');
    const quoteMatches=!!box&&box.dataset.offerChecked==='true'
      &&box.dataset.offerCode===code
      &&box.dataset.offerPlan===String(cfg.plan)
      &&box.dataset.offerCycle===String(cfg.cycle);
    const verificationFailed=!quoteMatches||box?.dataset.offerVerificationError==='true';
    if(verificationFailed){
      // Cancel the pending quote response as well: it must not later repaint this
      // offer as discounted after checkout has already chosen the normal price.
      if(typeof box?.__trCancelAmbassadorQuote==='function')box.__trCancelAmbassadorQuote();
      // Explicitly proceed at the server's normal price without relying on an
      // unverified promotional code. Do not alter the input value or its styling.
      const base=priceForPlanCycle(cfg.plan,cfg.cycle);
      if(box){
        box.dataset.offerChecked='false';
        box.dataset.offerCode=code;
        box.dataset.offerPlan=String(cfg.plan);
        box.dataset.offerCycle=String(cfg.cycle);
        box.dataset.offerBaseAmount=String(base);
        box.dataset.offerDiscountAmount='0';
        box.dataset.offerAmount=String(base);
        box.dataset.offerValid='false';
        box.dataset.offerVerificationError='true';
        const msg=box.querySelector('.ta-msg');
        if(msg){msg.textContent='Impossible de vérifier ce code pour le moment. Aucune réduction ne sera appliquée. Vous pouvez continuer au tarif normal.';msg.className='ta-msg bad';msg.style.color='#b42318';}
        const preview=box.querySelector('.ta-price-preview');
        if(preview)preview.textContent='Montant à payer : '+fmt(base)+' '+(cfg.cycle==='annual'?'/ an':'/mois');
      }
      if(buttonId==='paytechBtn'){
        const total=document.getElementById('abonTotalAmountDisplay'),description=document.getElementById('abonPaymentDescription');
        if(total)total.textContent=fmt(base)+' '+(cfg.cycle==='annual'?'/ an':'/mois');
        if(description)description.textContent='Vous allez être redirigé vers PayTech pour régler '+fmt(base)+' '+(cfg.cycle==='annual'?'/ an':'/mois')+'. La réduction ambassadeur n’a pas pu être vérifiée ; vous pouvez continuer au tarif normal.';
      }
      return '';
    }
    return code;
  };
  const observer=new MutationObserver(()=>{ensureCodeField('paytechBtn');ensureCodeField('obPayBtn');});
  observer.observe(document.body,{childList:true,subtree:true});
  ensureCodeField('paytechBtn');ensureCodeField('obPayBtn');
  // Strong session restoration for the ambassador area. Supabase's existing shared client
  // already persists refresh tokens in localStorage; this layer restores the ambassador
  // route and reloads server-backed figures. Only an explicit sign-out clears the session.
  let taRestoreInFlight=null;
  async function restoreAmbassadorWorkspace(forceRoute=false){
    // pageshow, INITIAL_SESSION and visibilitychange can fire almost together.
    // Share one restoration operation so a single saved session doesn't cause
    // concurrent dashboard calls or flicker between the public and private views.
    if(taRestoreInFlight)return taRestoreInFlight;
    taRestoreInFlight=(async()=>{
      try{
        const session=await currentAuthSession();
        if(!session?.user?.id)return;
        const routeWanted=forceRoute||hasAmbassadorResume();
        if(routeWanted){
          if(typeof originalSetView==='function'&&(typeof state==='undefined'||state.view!=='ambassadors'))originalSetView('ambassadors');
          await loadDashboard({silent:taDashboardIsMounted()});
        }else if(typeof state!=='undefined'&&state.view==='ambassadors'){
          await loadDashboard({silent:taDashboardIsMounted()});
        }
      }catch(e){console.warn('ambassador restore deferred',e?.message||'');}
    })();
    try{return await taRestoreInFlight;}finally{taRestoreInFlight=null;}
  }
  try{
    supabaseClient.auth.onAuthStateChange((event,session)=>{
      if(event==='SIGNED_OUT'){
        taStopRealtime();taStopAdminRealtime();setAmbassadorResume(false);taState.profile=null;taState.data=null;taState.pendingSignup=null;
        document.body.classList.remove('ta-ambassador-dashboard-mode');
        if(typeof state!=='undefined'&&state.view==='ambassadors'){taState.mode='public';renderPublic();}
        return;
      }
      if(session&&(['INITIAL_SESSION','SIGNED_IN','USER_UPDATED'].includes(event))&&((typeof state!=='undefined'&&state.view==='ambassadors')||hasAmbassadorResume())){
        // Defer outside the auth callback to avoid doing Supabase queries while
        // the auth lock/callback is active. TOKEN_REFRESHED only rotates credentials;
        // load dashboard data on the periodic/Realtime path instead of rebuilding here.
        window.setTimeout(()=>{void restoreAmbassadorWorkspace(event==='INITIAL_SESSION'&&hasAmbassadorResume());},80);
      }
    });
  }catch(e){console.warn('ambassador auth listener unavailable',e?.message||'');}
  window.addEventListener('pageshow',()=>{if(hasAmbassadorResume())window.setTimeout(()=>{void restoreAmbassadorWorkspace(true);},80);});
  document.addEventListener('visibilitychange',()=>{if(!document.hidden&&((typeof state!=='undefined'&&state.view==='ambassadors')||hasAmbassadorResume()))window.setTimeout(()=>{void restoreAmbassadorWorkspace(false);},80);});
  window.setTimeout(()=>{if(hasAmbassadorResume())void restoreAmbassadorWorkspace(true);},100);

  // Realtime couvre le dashboard ambassadeur ; l’API serveur reste la source de vérité et le polling ci-dessous sert de filet de secours pour l’administration.
  let taAutoRefreshBusy=false,taAdminLastAutoRefresh=Date.now();
  window.setInterval(async()=>{
    if(taAutoRefreshBusy||document.visibilityState!=='visible')return;
    if(typeof state!=='undefined'&&state.view==='ambassadors'&&taState.mode==='dashboard'){
      const settingsPanel=document.getElementById('taSettingsPanel');
      if(settingsPanel&&!settingsPanel.hidden)return; // Keep settings edits stable until the user closes or saves them.
    }
    if(taAnyArmed())return;
    if(taState.mode==='dashboard'&&taState.data?.profile&&!taState.data.profile.onboarding_completed_at)return;
    if(document.activeElement&&/^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement.tagName))return;
    if(document.getElementById('taAdminActionModal'))return;
    try{
      if(taState.mode==='admin'&&typeof trAdminSessionVerified!=='undefined'&&trAdminSessionVerified){
        // Console admin : actualisation toutes les 60 s (au lieu de 15 s), sans reconstruction si rien n'a changé.
        if(Date.now()-taAdminLastAutoRefresh<60000)return;
        taAdminLastAutoRefresh=Date.now();taAutoRefreshBusy=true;await renderAdmin({silent:true});}
      else if(taState.mode==='dashboard'&&typeof state!=='undefined'&&state.view==='ambassadors'){
        const modal=document.getElementById('taWithdrawalModal');if(modal&&!modal.hidden)return;
        taAutoRefreshBusy=true;await loadDashboard({silent:true});
      }
    }catch(e){console.warn('Synchronisation Ambassadeurs différée:',e?.message||'');}
    finally{taAutoRefreshBusy=false;}
  },15000);
  // Deep-link admin action: ?admin=1 remains handled by existing code; menu is available after auth.
})();
