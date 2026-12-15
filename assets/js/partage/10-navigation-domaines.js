/* TerangaResto — 10-navigation-domaines (niveau partage). Extrait de index.html (a816971), ordre d'origine conservé. */


/* ---------------- STABLE DASHBOARD URLS ----------------
   Each dashboard section now has its own shareable URL while keeping the
   existing single-page application architecture unchanged.
   Examples: ?page=abonnement, ?page=inventory, ?page=orders.
*/
const DASH_URL_ALIASES = {
  overview:'overview', orders:'orders', products:'products', inventory:'inventory',
  pos:'pos', analytics:'analytics', accounting:'accounting', categories:'categories',
  variants:'variants', payments:'payments', customers:'customers', qrcode:'qrcode',
  staff:'staff', themes:'themes', settings:'settings', abonnement:'abonnement'
};