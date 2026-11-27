/* TerangaResto — 03-ecran-chargement (niveau commun). Extrait de index.html (a816971), ordre d'origine conservé. */

/* ---------------- ÉCRAN DE CHARGEMENT DU RESTAURANT ----------------
   Le petit script juste après <body> se contente de l'AFFICHER
   instantanément (avant que la page d'accueil générale n'ait pu
   apparaître) ; tout le reste — logo/nom réels une fois chargés,
   progression, disparition — est piloté ici, une fois l'application
   réellement démarrée. */
function restoSplashProgress(pct){
  // Le nouveau chargeur est indéterminé : sa barre CSS tourne sans
  // attendre des pourcentages artificiels qui pourraient ralentir l'entrée.
}
function hideRestoSplash(){
  const el = document.getElementById('restoSplash');
  if(!el || el.classList.contains('hidden')) return;
  el.classList.add('hidden');
}
function hideAuthCheckSplash(){
  const el = document.getElementById('authCheckSplash');
  if(el) el.classList.add('hidden');
  document.body.classList.remove('auth-check-in-progress');
}