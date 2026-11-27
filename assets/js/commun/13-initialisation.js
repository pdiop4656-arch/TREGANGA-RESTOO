/* TerangaResto — 13-initialisation (niveau commun). Extrait de index.html (a816971), ordre d'origine conservé. */

/* ---------------- INIT ---------------- */
function checkMobile(){
  document.getElementById('mobileBottomNav').classList.toggle('active-grid', state.view==='dashboard' && window.innerWidth<=900);
}
window.addEventListener('resize', checkMobile);

/* Favicon — source stable et crawlable, utilisable par le navigateur
   et par les moteurs de recherche. Le fichier favicon.png est servi
   à la racine du site et conserve une URL fixe. */
function setRestaurantFavicon(){
  const fav = document.getElementById('faviconLink');
  const touch = document.getElementById('appleTouchIconLink');
  // Favicon TerangaResto fixe pour la plateforme.
  // Sur le site public d'un restaurant, on conserve le comportement existant :
  // le logo réel du restaurant devient son favicon.
  const iconSrc = '/favicon.png';
  if(fav) fav.href = iconSrc;
  if(touch) touch.href = (state.view === 'storefront' && RESTAURANT.logoDataUrl)
    ? RESTAURANT.logoDataUrl
    : '/assets/images/icone-apple-touch.png?v=2c1eeada92';
}
setRestaurantFavicon();
document.querySelectorAll('.logo-asset').forEach(img=>{ img.src = LOGO_SRC; });

/* Charge d'abord la session + les données Supabase (restaurant du
   visiteur ou du propriétaire connecté), PUIS rend la page — évite
   d'afficher un état vide qui clignoterait avant que les vraies
   données n'arrivent. */
(async function init(){
  await restoreSession();
  // Le premier chargement de la page d'accueil ne passe pas forcément par
  // setView(); applique donc les métadonnées qui correspondent à l'état
  // réellement restauré après la résolution du domaine et du restaurant.
  if(typeof updateRestaurantSeo === 'function') updateRestaurantSeo();
  renderPricing();
  renderStorefrontHero();
  renderProductSections();
  updateFloatingCartButton();
  checkMobile();
  hydrateIcons();
})();

/* Recharge automatiquement les données quand l'état de connexion
   change ailleurs (autre onglet, expiration de session, etc.). */
supabaseClient.auth.onAuthStateChange((event, session) => {
  if(event === 'SIGNED_OUT'){
    currentUser = null;
    clearPrivateClientStateForAuthChange();
    if(state.view==='admin-console'){
      trAdminSetLoginMode(false);
      setView('landing');
      toast('Session terminée : l’administration est verrouillée.');
    }else if(state.view==='dashboard'){
      setView('landing');
      toast('Session terminée. Reconnectez-vous pour rouvrir votre espace.');
    }
  }
  if(event === 'PASSWORD_RECOVERY' && session){ showPasswordRecoveryFormFromSession(session); return; }
  // Filet de sécurité event-driven pour la confirmation d'e-mail : le
  // client Supabase détecte et établit automatiquement la session à
  // partir de l'URL de retour du lien de confirmation (comportement
  // par défaut, "detectSessionInUrl") et déclenche SIGNED_IN à ce
  // moment précis — potentiellement avant, après, ou en même temps que
  // le premier appel de restoreSession() au chargement de la page.
  if(event === 'SIGNED_IN' && session){
    const previousUserId=String(currentUser?.id||'');
    const nextUserId=String(session.user?.id||'');
    const hasPrivateState=!!activeRestaurantId || accessibleRestaurants.length>0 || state.view==='dashboard' || state.view==='admin-console';
    if((previousUserId && nextUserId && previousUserId!==nextUserId) || (!previousUserId && hasPrivateState)){
      clearPrivateClientStateForAuthChange();
      if(state.view==='dashboard' || state.view==='admin-console'){
        if(state.view==='admin-console')trAdminSetLoginMode(false);
        setView('landing');
      }
    }
    currentUser = session.user;
    // L’entrée admin est un parcours distinct : ne pas laisser un ancien
    // onboarding en attente détourner la navigation pendant une connexion admin.
    if(!isAdminRouteRequested() && !passwordRecoveryActive) tryResumePendingOnboarding();
  }
});
