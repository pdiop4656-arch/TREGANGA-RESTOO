/* TerangaResto — chargeur des ressources (généré, ne pas modifier à la main : voir docs/ARCHITECTURE.md).
   Choisit, à partir de l'adresse uniquement, les niveaux de code à charger :
   - vitrine   : domaine personnalisé, sous-domaine de restaurant, ?resto=  -> commun
   - admin     : ?admin=1 (sans ?resto=, hors domaine personnalisé)         -> commun + gestionnaire + admin
   - application : tout le reste (accueil, tarifs, connexion, gestionnaire) -> commun + gestionnaire
   Même ordre de priorité que restoreSession(). Les fonctions d'un niveau non chargé
   sont remplacées par des bouchons qui chargent ce niveau à la demande (filet de sécurité). */
(function(){
  var M={"js":[{"b":"01-supabase-init","n":"commun","u":"/assets/js/commun/01-supabase-init.js?v=2a8ba29c00"},{"b":"02-session-donnees","n":"commun","u":"/assets/js/commun/02-session-donnees.js?v=fd9026dee7"},{"b":"02-session-donnees","n":"gestionnaire","u":"/assets/js/gestionnaire/02-session-donnees.js?v=0dcb832169"},{"b":"02-session-donnees","n":"admin","u":"/assets/js/admin/02-session-donnees.js?v=d0f33b0ca6"},{"b":"03-ecran-chargement","n":"commun","u":"/assets/js/commun/03-ecran-chargement.js?v=7b1d7faee8"},{"b":"03-ecran-chargement","n":"gestionnaire","u":"/assets/js/gestionnaire/03-ecran-chargement.js?v=46dccd16f1"},{"b":"04-connexion","n":"commun","u":"/assets/js/commun/04-connexion.js?v=cb1fa4ebe1"},{"b":"04-connexion","n":"gestionnaire","u":"/assets/js/gestionnaire/04-connexion.js?v=7ca860526b"},{"b":"05-icones-logos","n":"commun","u":"/assets/js/commun/05-icones-logos.js?v=45f7449d73"},{"b":"05-icones-logos","n":"gestionnaire","u":"/assets/js/gestionnaire/05-icones-logos.js?v=1dfc519c1d"},{"b":"06-etat-application","n":"commun","u":"/assets/js/commun/06-etat-application.js?v=23deb8ee12"},{"b":"06-etat-application","n":"gestionnaire","u":"/assets/js/gestionnaire/06-etat-application.js?v=2b2d14ed93"},{"b":"07-accueil-tarifs","n":"commun","u":"/assets/js/commun/07-accueil-tarifs.js?v=03e51edc1f"},{"b":"07-accueil-tarifs","n":"gestionnaire","u":"/assets/js/gestionnaire/07-accueil-tarifs.js?v=409c94cc77"},{"b":"08-onboarding","n":"commun","u":"/assets/js/commun/08-onboarding.js?v=bccfb95853"},{"b":"08-onboarding","n":"gestionnaire","u":"/assets/js/gestionnaire/08-onboarding.js?v=ad9119f9d0"},{"b":"09-vitrine","n":"commun","u":"/assets/js/commun/09-vitrine.js?v=8692fe6638"},{"b":"10-navigation-domaines","n":"commun","u":"/assets/js/commun/10-navigation-domaines.js?v=96ba46a8e1"},{"b":"10-navigation-domaines","n":"gestionnaire","u":"/assets/js/gestionnaire/10-navigation-domaines.js?v=9732f150b0"},{"b":"11-catalogue-clients","n":"commun","u":"/assets/js/commun/11-catalogue-clients.js?v=cd8cd4a36b"},{"b":"11-catalogue-clients","n":"gestionnaire","u":"/assets/js/gestionnaire/11-catalogue-clients.js?v=e561cd914c"},{"b":"12-personnel-parametres","n":"commun","u":"/assets/js/commun/12-personnel-parametres.js?v=eba958a083"},{"b":"12-personnel-parametres","n":"gestionnaire","u":"/assets/js/gestionnaire/12-personnel-parametres.js?v=14acb684af"},{"b":"13-initialisation","n":"commun","u":"/assets/js/commun/13-initialisation.js?v=0bb3b78494"},{"b":"13-initialisation","n":"gestionnaire","u":"/assets/js/gestionnaire/13-initialisation.js?v=2915f3da17"},{"b":"14-assistant-ia","n":"gestionnaire","u":"/assets/js/gestionnaire/14-assistant-ia.js?v=0a262a6c6a","m":true},{"b":"15-ambassadeurs","n":"gestionnaire","u":"/assets/js/gestionnaire/15-ambassadeurs.js?v=0711a81acf"}],"css":[{"n":"commun","u":"/assets/css/commun-corps-1.css?v=e1faa97976"},{"n":"admin","u":"/assets/css/admin-1.css?v=e146d276d5"},{"n":"commun","u":"/assets/css/commun-corps-2.css?v=54fae7a2f2"},{"n":"admin","u":"/assets/css/admin-2.css?v=81714f7f8c"}],"stubs":{"vitrine":{"gestionnaire":["clearPrivateClientStateForAuthChange","closeLogin","closeMobileNav","closeMoreSheet","dashOverview","goToAnchor","loadAccessibleRestaurants","loadRestaurantIntoState","loadRestaurantSecondaryData","logoutDashboard","openLogin","openOrderDetailByNum","openProductForm","renderDashSection","renderOnboarding","renderOnboardingOtpScreen","renderPlanBadgeAndBanner","renderRoleSimBanner","renderSidebarLogo","requestNotificationPermissionOnce","requestedDashSection","setDashSection","setLoginTab","setPricingPeriod","showPasswordRecoveryFormFromSession","startOnboarding","switchActiveRestaurant","toggleFaq","toggleNotifPanel","trConsumePublicNavigationDuringSessionCheck","tryResumePendingOnboarding"],"admin":["initializeAdminConsole","trAdminCloseMobileNav","trAdminEnsureAdminPasswordEye","trAdminLogout","trAdminOpenSection","trAdminRefresh","trAdminSetHeader","trAdminToggleMobileNav"]},"application":{"admin":["initializeAdminConsole","trAdminCloseMobileNav","trAdminEnsureAdminPasswordEye","trAdminLoadSection","trAdminLogout","trAdminOpenSection","trAdminRefresh","trAdminSetHeader","trAdminToggleMobileNav"]}}};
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
    }catch(e){}
    return 'application';
  }
  var ctx=contexte();
  var niveaux={vitrine:['commun'],application:['commun','gestionnaire'],admin:['commun','gestionnaire','admin']}[ctx];
  var charges={}; niveaux.forEach(function(n){charges[n]=true;});
  var TR=window.__TR_RESSOURCES={contexte:ctx,niveaux:niveaux.slice(),chargementsDiffere:[]};
  function attr(s){return String(s).replace(/&/g,'&amp;').replace(/"/g,'&quot;');}
  // préchargement des scripts du contexte (découverte précoce, en parallèle)
  M.js.forEach(function(f){ if(charges[f.n]&&!f.m) document.write('<link rel="preload" as="script" href="'+attr(f.u)+'">'); });
  TR.ecrireCss=function(i){ var c=M.css[i]; if(c&&charges[c.n]) document.write('<link rel="stylesheet" href="'+attr(c.u)+'">'); };
  TR.ecrireScripts=function(){
    M.js.forEach(function(f){ if(!charges[f.n]) return;
      document.write(f.m?'<script type="module" src="'+attr(f.u)+'"><\/script>':'<script src="'+attr(f.u)+'"><\/script>'); });
  };
  // Chargement à la demande, synchrone, pour que l'appel d'origine se poursuive normalement.
  function charger(niveau,raison){
    if(charges[niveau]) return;
    var avant=niveau==='admin'&&!charges.gestionnaire?['gestionnaire','admin']:[niveau];
    avant.forEach(function(nv){
      if(charges[nv]) return; charges[nv]=true; TR.niveaux.push(nv);
      TR.chargementsDiffere.push({niveau:nv,raison:raison,t:Date.now()});
      try{console.info('[TerangaResto] chargement à la demande du niveau '+nv+' ('+raison+')');}catch(e){}
      M.css.forEach(function(c){ if(c.n===nv){ var l=document.createElement('link'); l.rel='stylesheet'; l.href=c.u; document.head.appendChild(l);} });
      M.js.forEach(function(f){ if(f.n!==nv) return;
        if(f.m){ var sm=document.createElement('script'); sm.type='module'; sm.src=f.u; document.head.appendChild(sm); return; }
        var x=new XMLHttpRequest(); x.open('GET',f.u,false); x.send(null);
        if(x.status!==200) throw new Error('Ressource indisponible : '+f.u);
        var s=document.createElement('script'); s.text=x.responseText+'\n//# sourceURL='+f.u; document.head.appendChild(s);
      });
    });
  }
  TR.charger=charger;
  var liste=M.stubs[ctx==='vitrine'?'vitrine':'application']||{};
  if(ctx==='admin') liste={};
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
