/* TerangaResto — chargeur des ressources (généré, ne pas modifier à la main : voir docs/ARCHITECTURE.md).
   Choisit, à partir de l'adresse uniquement, les niveaux de code à charger :
   - vitrine   : domaine personnalisé, sous-domaine de restaurant, ?resto=  -> commun
   - admin     : ?admin=1 (sans ?resto=, hors domaine personnalisé)         -> commun + partage + admin
   - accueil   : page publique sans session ni paramètre applicatif          -> commun + partage
   - application : tout le reste (connexion, tableau de bord, inscription…) -> commun + partage + gestionnaire
   Même ordre de priorité que restoreSession(). Les fonctions d'un niveau non chargé
   sont remplacées par des bouchons qui chargent ce niveau à la demande (filet de sécurité). */
(function(){
  var M={"js":[{"b":"01-supabase-init","n":"commun","u":"/assets/js/commun/01-supabase-init.js?v=af673972dd"},{"b":"01b-fiabilite","n":"commun","u":"/assets/js/commun/01b-fiabilite.js?v=a9fe53e597"},{"b":"02-session-donnees","n":"commun","u":"/assets/js/commun/02-session-donnees.js?v=3a3a60c4f0"},{"b":"02-session-donnees","n":"gestionnaire","u":"/assets/js/gestionnaire/02-session-donnees.js?v=d21d020ed7"},{"b":"02-session-donnees","n":"admin","u":"/assets/js/admin/02-session-donnees.js?v=74602bb4d0"},{"b":"20-parametres-avances","n":"admin","u":"/assets/js/admin/20-parametres-avances.js?v=34688cabc5"},{"b":"21-frequentation","n":"admin","u":"/assets/js/admin/21-frequentation.js?v=6fbb654a59"},{"b":"22-laboratoire-themes","n":"admin","u":"/assets/js/admin/22-laboratoire-themes.js?v=75f6233508"},{"b":"23-studio-editeur","n":"admin","u":"/assets/js/admin/23-studio-editeur.js?v=2670d24f6b"},{"b":"24-studio-code","n":"admin","u":"/assets/js/admin/24-studio-code.js?v=850f6a7034"},{"b":"25-studio-canevas","n":"admin","u":"/assets/js/admin/25-studio-canevas.js?v=f2bd1f1441","d":true},{"b":"26-studio-propositions","n":"admin","u":"/assets/js/admin/26-studio-propositions.js?v=4bf5f474af","d":true},{"b":"27-studio-import-export","n":"admin","u":"/assets/js/admin/27-studio-import-export.js?v=0fe7435ed2"},{"b":"28-laboratoire-v3","n":"admin","u":"/assets/js/admin/28-laboratoire-v3.js?v=017fbcb80e"},{"b":"29-fiabilite-appels","n":"admin","u":"/assets/js/admin/29-fiabilite-appels.js?v=f047491139"},{"b":"30-centre-controle","n":"admin","u":"/assets/js/admin/30-centre-controle.js?v=8f387cad9a"},{"b":"31-sections","n":"admin","u":"/assets/js/admin/31-sections.js?v=77207ef491"},{"b":"32-modeles-email","n":"admin","u":"/assets/js/admin/32-modeles-email.js?v=f6188fc292"},{"b":"33-acces-privilegies","n":"admin","u":"/assets/js/admin/33-acces-privilegies.js?v=398f523373"},{"b":"34-notifications","n":"admin","u":"/assets/js/admin/34-notifications.js?v=452bffb332"},{"b":"35-communications","n":"admin","u":"/assets/js/admin/35-communications.js?v=5bc6762944"},{"b":"03-ecran-chargement","n":"commun","u":"/assets/js/commun/03-ecran-chargement.js?v=bfc007821e"},{"b":"04-connexion","n":"commun","u":"/assets/js/commun/04-connexion.js?v=cb1fa4ebe1"},{"b":"04-connexion","n":"partage","u":"/assets/js/partage/04-connexion.js?v=cf2a04a5e9"},{"b":"05-icones-logos","n":"commun","u":"/assets/js/commun/05-icones-logos.js?v=45f7449d73"},{"b":"05-icones-logos","n":"gestionnaire","u":"/assets/js/gestionnaire/05-icones-logos.js?v=1918fda271"},{"b":"06-etat-application","n":"commun","u":"/assets/js/commun/06-etat-application.js?v=da96b4b368"},{"b":"06-etat-application","n":"gestionnaire","u":"/assets/js/gestionnaire/06-etat-application.js?v=dc559597f1"},{"b":"07-accueil-tarifs","n":"commun","u":"/assets/js/commun/07-accueil-tarifs.js?v=dc2bd1ed00"},{"b":"08-onboarding","n":"commun","u":"/assets/js/commun/08-onboarding.js?v=c15c6569a4"},{"b":"08-onboarding","n":"gestionnaire","u":"/assets/js/gestionnaire/08-onboarding.js?v=c5ba713184"},{"b":"09-vitrine","n":"commun","u":"/assets/js/commun/09-vitrine.js?v=79b90f2442"},{"b":"16-themes-moteur","n":"commun","u":"/assets/js/commun/16-themes-moteur.js?v=ec8a7a25ce"},{"b":"18-sections-rendu","n":"commun","u":"/assets/js/commun/18-sections-rendu.js?v=c4e3a629ee"},{"b":"19-reservations","n":"commun","u":"/assets/js/commun/19-reservations.js?v=1a7783e933"},{"b":"17-themes-rendu","n":"commun","u":"/assets/js/commun/17-themes-rendu.js?v=deb47a8cc7","d":true},{"b":"10-navigation-domaines","n":"commun","u":"/assets/js/commun/10-navigation-domaines.js?v=a6ff136270"},{"b":"10-navigation-domaines","n":"partage","u":"/assets/js/partage/10-navigation-domaines.js?v=6e56b0112d"},{"b":"10-navigation-domaines","n":"gestionnaire","u":"/assets/js/gestionnaire/10-navigation-domaines.js?v=b2ffdeb81a"},{"b":"11-catalogue-clients","n":"commun","u":"/assets/js/commun/11-catalogue-clients.js?v=cd8cd4a36b"},{"b":"11-catalogue-clients","n":"gestionnaire","u":"/assets/js/gestionnaire/11-catalogue-clients.js?v=f9a4df0244"},{"b":"12-personnel-parametres","n":"commun","u":"/assets/js/commun/12-personnel-parametres.js?v=eba958a083"},{"b":"12-personnel-parametres","n":"gestionnaire","u":"/assets/js/gestionnaire/12-personnel-parametres.js?v=98360f092f"},{"b":"16-themes-gestionnaire","n":"gestionnaire","u":"/assets/js/gestionnaire/16-themes-gestionnaire.js?v=8c8e9fc837"},{"b":"17-presence","n":"gestionnaire","u":"/assets/js/gestionnaire/17-presence.js?v=693301ff16"},{"b":"19-mon-theme-editeur","n":"gestionnaire","u":"/assets/js/gestionnaire/19-mon-theme-editeur.js?v=72a00bafed"},{"b":"22-acces-privilegies","n":"gestionnaire","u":"/assets/js/gestionnaire/22-acces-privilegies.js?v=1106d7f9b6"},{"b":"20-mon-theme-inspecteur","n":"gestionnaire","u":"/assets/js/gestionnaire/20-mon-theme-inspecteur.js?v=34a6814c78","d":true},{"b":"21-reservations","n":"gestionnaire","u":"/assets/js/gestionnaire/21-reservations.js?v=922ce17b8f"},{"b":"13-initialisation","n":"commun","u":"/assets/js/commun/13-initialisation.js?v=0bb3b78494"},{"b":"13-initialisation","n":"gestionnaire","u":"/assets/js/gestionnaire/13-initialisation.js?v=2915f3da17"},{"b":"14-assistant-ia","n":"gestionnaire","u":"/assets/js/gestionnaire/14-assistant-ia.js?v=0a262a6c6a","m":true,"d":true},{"b":"14-assistant-ia-amorce","n":"gestionnaire","u":"/assets/js/gestionnaire/14-assistant-ia-amorce.js?v=5b02762723"},{"b":"22-communications","n":"gestionnaire","u":"/assets/js/gestionnaire/22-communications.js?v=d029e35017"},{"b":"15-ambassadeurs","n":"partage","u":"/assets/js/partage/15-ambassadeurs.js?v=95b4cdb740"},{"b":"16-communications-rendu","n":"partage","u":"/assets/js/partage/16-communications-rendu.js?v=dca77f71c9"}],"css":[{"n":"commun","u":"/assets/css/commun-corps-1.css?v=e1faa97976"},{"n":"admin","u":"/assets/css/admin-1.css?v=e146d276d5"},{"n":"commun","u":"/assets/css/commun-corps-2.css?v=eabb891350"},{"n":"gestionnaire","u":"/assets/css/gestionnaire-1.css?v=72a27caeb1"},{"n":"partage","u":"/assets/css/partage-1.css?v=f71c1beb62"},{"n":"admin","u":"/assets/css/admin-2.css?v=bb29ebee93"},{"n":"partage","u":"/assets/css/partage-2.css?v=da627abe5a"},{"n":"admin","u":"/assets/css/admin-3.css?v=81714f7f8c"}],"stubs":{"vitrine":{"gestionnaire":["clearPrivateClientStateForAuthChange","closeMoreSheet","dashOverview","loadAccessibleRestaurants","loadRestaurantIntoState","loadRestaurantSecondaryData","logoutDashboard","openOrderDetailByNum","openProductForm","renderDashSection","renderOnboarding","renderOnboardingOtpScreen","renderPlanBadgeAndBanner","renderRoleSimBanner","renderSidebarLogo","requestNotificationPermissionOnce","requestedDashSection","setDashSection","showPasswordRecoveryFormFromSession","startOnboarding","switchActiveRestaurant","toggleNotifPanel"],"admin":["initializeAdminConsole","trAdminCloseMobileNav","trAdminEnsureAdminPasswordEye","trAdminLogout","trAdminOpenSection","trAdminRefresh","trAdminSetHeader","trAdminToggleMobileNav"],"partage":["closeLogin","closeMobileNav","goToAnchor","openLogin","setLoginTab"]},"application":{"admin":["initializeAdminConsole","trAdminCloseMobileNav","trAdminEnsureAdminPasswordEye","trAdminLoadSection","trAdminLogout","trAdminOpenSection","trAdminRefresh","trAdminSetHeader","trAdminToggleMobileNav"]},"admin":{"gestionnaire":["clearPrivateClientStateForAuthChange","closeMoreSheet","completeSignupAfterAuth","dashOverview","firstAllowedSection","loadAccessibleRestaurants","loadRestaurantCatalogSecondaryData","loadRestaurantCore","loadRestaurantIntoState","loadRestaurantSecondaryData","logoutDashboard","openOrderDetailByNum","openProductForm","periodRange","priceForPlanCycle","renderDashSection","renderOnboarding","renderOnboardingOtpScreen","renderPasswordStrength","renderPlanBadgeAndBanner","renderRoleSimBanner","renderSidebarLogo","requestNotificationPermissionOnce","requestedDashSection","resolveRealAccess","savePendingOnboarding","sendPasswordReset","setDashSection","showPasswordRecoveryFormFromSession","startOnboarding","startOnboardingOtpResendCountdown","switchActiveRestaurant","toggleNotifPanel","togglePasswordVisibility","validateStrongPassword"]},"accueil":{"gestionnaire":["clearPrivateClientStateForAuthChange","closeMoreSheet","completeSignupAfterAuth","dashOverview","firstAllowedSection","loadAccessibleRestaurants","loadRestaurantCatalogSecondaryData","loadRestaurantCore","loadRestaurantIntoState","loadRestaurantSecondaryData","logoutDashboard","openOrderDetailByNum","openProductForm","periodRange","priceForPlanCycle","renderDashSection","renderOnboarding","renderOnboardingOtpScreen","renderPasswordStrength","renderPlanBadgeAndBanner","renderRoleSimBanner","renderSidebarLogo","requestNotificationPermissionOnce","requestedDashSection","resolveRealAccess","savePendingOnboarding","sendPasswordReset","setDashSection","showPasswordRecoveryFormFromSession","startOnboarding","startOnboardingOtpResendCountdown","switchActiveRestaurant","toggleNotifPanel","togglePasswordVisibility","validateStrongPassword"],"admin":["initializeAdminConsole","trAdminCloseMobileNav","trAdminEnsureAdminPasswordEye","trAdminLoadSection","trAdminLogout","trAdminOpenSection","trAdminRefresh","trAdminSetHeader","trAdminToggleMobileNav"]}}};
  function contexte(){
    try{
      var host=String(location.hostname||'').toLowerCase().replace(/\.+$/,'');
      var teranga=host==='terangaresto.com'||host.endsWith('.terangaresto.com');
      var vercel=host==='vercel.app'||host.endsWith('.vercel.app');
      var local=/^(localhost|127\.0\.0\.1|0\.0\.0\.0)$/i.test(host);
      if(host&&!teranga&&!vercel&&!local&&host.indexOf('.')>=0) return 'vitrine';
      var q=new URLSearchParams(location.search);
      if(q.get('admin')==='1'&&!q.has('resto')) return 'admin';
      if(host.endsWith('.terangaresto.com')&&host!=='www.terangaresto.com'){
        var prefix=host.slice(0,-'.terangaresto.com'.length);
        if(prefix&&prefix.indexOf('.')<0) return 'vitrine';
      }
      if(q.get('resto')) return 'vitrine';
      // Accueil public : visiteur sans session, adresse sans paramètre applicatif ni jeton.
      // Le code du gestionnaire n'est alors chargé qu'à la demande (connexion, inscription…).
      if(accueilPublic(q)) return 'accueil';
    }catch(e){}
    return 'application';
  }
  function accueilPublic(q){
    var cles=[]; q.forEach(function(v,k){ cles.push(k); });
    var neutres=/^(utm_[a-z]+|fbclid|gclid|ambassador|ref)$/i;
    for(var i=0;i<cles.length;i++){ if(!neutres.test(cles[i])) return false; }
    if(/access_token|refresh_token|type=|error=/.test(String(location.hash||''))) return false;
    try{
      if(sessionStorage.getItem('tr_demo')) return false;
      for(var j=0;j<localStorage.length;j++){ var k=localStorage.key(j)||''; if(/^sb-.*-auth-token/.test(k)) return false; }
    }catch(e){ return false; }
    return true;
  }
  // Mode démonstration : uniquement sur une prévisualisation Vercel de ce projet, jamais sur
  // terangaresto.com, un sous-domaine, un domaine personnalisé, l'alias de production ou git-main.
  var DEMO_URL="/assets/js/demo/simulation.js?v=bd45d25a8a";
  (function(){
    try{
      var h=String(location.hostname||'').toLowerCase();
      var hoteDemo=h==='localhost'||h==='127.0.0.1'||(/^treganga-restoo-[a-z0-9-]+-jawliner-senegal.vercel.app$/.test(h)&&h!=='treganga-restoo-jawliner-senegal.vercel.app'&&h.indexOf('treganga-restoo-git-main-')!==0);
      var d=new URLSearchParams(location.search).get('demo');
      if(!hoteDemo){ sessionStorage.removeItem('tr_demo'); return; }
      if(d==='off'||d==='reset'){ sessionStorage.removeItem('tr_demo'); ['tr_demo_db_v1','sb-nkbvzfdnhsyyjrwwtjfc-auth-token','tg_returning_user'].forEach(function(k){try{localStorage.removeItem(k);}catch(e){}}); if(d==='reset'){} }
      else if(d==='vitrine'||d==='gestionnaire'||d==='admin'){ if(sessionStorage.getItem('tr_demo')!==d){ try{localStorage.removeItem('sb-nkbvzfdnhsyyjrwwtjfc-auth-token');}catch(e){} } sessionStorage.setItem('tr_demo',d); }
      if(DEMO_URL&&sessionStorage.getItem('tr_demo')) document.write('<script src="'+DEMO_URL+'"></script>');
    }catch(e){}
  })();
  var ctx=contexte();
  var niveaux={vitrine:['commun'],accueil:['commun','partage'],application:['commun','partage','gestionnaire'],admin:['commun','partage','admin']}[ctx];
  var charges={}; niveaux.forEach(function(n){charges[n]=true;});
  var TR=window.__TR_RESSOURCES={contexte:ctx,niveaux:niveaux.slice(),chargementsDiffere:[]};
  function attr(s){return String(s).replace(/&/g,'&amp;').replace(/"/g,'&quot;');}
  // préchargement des scripts du contexte (découverte précoce, en parallèle)
  // Module chargé au premier usage (d) : son amorce le charge à la demande (voir 14-assistant-ia-amorce.js).
  M.js.forEach(function(f){ if(f.d){ if(f.b==='14-assistant-ia') TR.urlAssistantIa=f.u; TR.differes=TR.differes||{}; TR.differes[f.b]=f.u; } });
  M.js.forEach(function(f){ if(charges[f.n]&&!f.m) document.write('<link rel="preload" as="script" href="'+attr(f.u)+'">'); });
  TR.ecrireCss=function(i){ var c=M.css[i]; if(c&&charges[c.n]) document.write('<link rel="stylesheet" href="'+attr(c.u)+'">'); };
  TR.ecrireScripts=function(){
    M.js.forEach(function(f){ if(!charges[f.n]||f.d) return;
      document.write(f.m?'<script type="module" src="'+attr(f.u)+'"><\/script>':'<script src="'+attr(f.u)+'"><\/script>'); });
  };
  // Chargement à la demande, synchrone, pour que l'appel d'origine se poursuive normalement.
  function charger(niveau,raison){
    if(charges[niveau]) return;
    var avant=niveau==='partage'?['partage']:['partage',niveau];
    avant.forEach(function(nv){
      if(charges[nv]) return; charges[nv]=true; TR.niveaux.push(nv);
      TR.chargementsDiffere.push({niveau:nv,raison:raison,t:Date.now()});
      try{console.info('[TerangaResto] chargement à la demande du niveau '+nv+' ('+raison+')');}catch(e){}
      M.css.forEach(function(c){ if(c.n===nv){ var l=document.createElement('link'); l.rel='stylesheet'; l.href=c.u; document.head.appendChild(l);} });
      M.js.forEach(function(f){ if(f.n!==nv||f.d) return;
        if(f.m){ var sm=document.createElement('script'); sm.type='module'; sm.src=f.u; document.head.appendChild(sm); return; }
        var x=new XMLHttpRequest(); x.open('GET',f.u,false); x.send(null);
        if(x.status!==200) throw new Error('Ressource indisponible : '+f.u);
        var s=document.createElement('script'); s.text=x.responseText+'\n//# sourceURL='+f.u; document.head.appendChild(s);
      });
    });
  }
  TR.charger=charger;
  var liste=M.stubs[ctx]||{};
  Object.keys(liste).forEach(function(niveau){
    liste[niveau].forEach(function(nom){
      var bouchon=function(){
        charger(niveau,nom);
        var reel=window[nom];
        if(reel===bouchon||typeof reel!=='function') throw new ReferenceError(nom+' is not defined');
        return reel.apply(this,arguments);
      };
      bouchon.__trBouchon=true;
      window[nom]=bouchon;
    });
  });
})();
