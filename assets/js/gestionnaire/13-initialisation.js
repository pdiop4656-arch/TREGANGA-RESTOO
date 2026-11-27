/* TerangaResto — 13-initialisation (niveau gestionnaire). Extrait de index.html (a816971), ordre d'origine conservé. */


/* Nettoyage défensif lors d'une déconnexion ou d'un changement de compte.
   L'auth Supabase est partagée entre les vues dans cet onglet : aucun ancien
   tableau de bord ne doit rester rendu après un changement d'identité. */
function clearPrivateClientStateForAuthChange(){
  accessibleRestaurants=[];
  activeRestaurantId=null;
  viewerIsStaff=false;
  simulatedRole=null;simulatedPermissions=null;
  realAccessKind=null;realAccessRole=null;realAccessPermissions=null;
  try{unsubscribeOrdersRealtime();}catch(e){}
  try{unsubscribeReviewsRealtime();}catch(e){}
  try{PRODUCTS.length=0;}catch(e){}
  try{DEMO_ORDERS.length=0;}catch(e){}
  try{staffState.length=0;}catch(e){}
  try{REVIEWS.length=0;}catch(e){}
  try{catsState={};catsHomeVisible={};}catch(e){}
  try{if(typeof paymentsHistory!=='undefined')paymentsHistory=[];}catch(e){}
  const dashContent=document.getElementById('dashContent');if(dashContent)dashContent.replaceChildren();
  ['orderDetailOverlay','trackOrderOverlay','reviewOverlay','reviewOrdersOverlay','confirmationOverlay'].forEach(id=>document.getElementById(id)?.classList.add('hidden'));
  trAdminSessionVerified=false;
  trAdminState.identity=null;trAdminState.overview=null;trAdminState.list=null;
  const adminContent=document.getElementById('trAdminContent');if(adminContent)adminContent.replaceChildren();
}