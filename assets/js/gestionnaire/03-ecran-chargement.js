/* TerangaResto — 03-ecran-chargement (niveau gestionnaire). Extrait de index.html (a816971), ordre d'origine conservé. */

function trConsumePublicNavigationDuringSessionCheck(){
  if(window.__trPublicNavigationChosenDuringSessionCheck!==true)return false;
  const requested=window.__trPublicNavigationRequestedView;
  window.__trPublicNavigationChosenDuringSessionCheck=false;
  window.__trPublicNavigationRequestedView=null;
  viewerIsStaff=false;
  hideAuthCheckSplash();
  if(['landing','pricing','onboarding'].includes(requested)&&typeof state!=='undefined'&&state.view!==requested)setView(requested);
  return true;
}
