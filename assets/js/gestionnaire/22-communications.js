/* =====================================================================
   COMMUNICATIONS — affichage dans l'espace gestionnaire (tous les restaurants, tous secteurs, tous écrans).
   Serveur : tr_comm_mes_messages (équipe du restaurant vérifiée), tr_comm_signaler (affichage, consultation, fermeture).
   - messages normaux : croix ; la fermeture est enregistrée côté serveur (ne revient pas après actualisation) ;
   - messages obligatoires : aucune fermeture ; voile bloquant tant que le verrouillage est actif ;
   - compte à rebours : échéance du serveur + heure du serveur (aucun compteur indépendant) ;
   - synchronisation SANS interrogation répétée : signal temps réel (une ligne tr_comm_signal), minuteur sur le
     prochain changement annoncé par le serveur (publication programmée, fin, échéance), retour sur l'onglet.
   ===================================================================== */
(function () {
  'use strict';
  const C = window.trComm = {restaurant: null, hote: null, donnees: null, vus: new Set(), masquesSession: new Set(), dernier: 0, minuteur: null, canal: null, encours: null, rebond: null};

  function hote() {
    if (C.hote && document.body.contains(C.hote)) return C.hote;
    C.hote = TRC.hote(document.body, true); C.hote.classList.add('trc-gestion');
    if (!document.getElementById('trcGestionStyle')) { const s = document.createElement('style'); s.id = 'trcGestionStyle'; s.textContent = 'body.storefront-active .trc-gestion{display:none}'; document.head.appendChild(s); }
    return C.hote;
  }
  async function rpc(nom, args) { const {data, error} = await supabaseClient.rpc(nom, args); if (error) throw error; return data; }

  window.trCommCharger = function (restaurantId) {
    if (!restaurantId || typeof supabaseClient === 'undefined' || typeof TRC === 'undefined') return;
    if (C.restaurant !== restaurantId) { C.restaurant = restaurantId; C.vus = new Set(); C.masquesSession = new Set(); vider(); }
    abonner(); void lire();
  };

  async function lire() {
    if (!C.restaurant) return;
    if (C.encours) return C.encours;
    const id = C.restaurant;
    C.encours = (async () => {
      try {
        const d = await rpc('tr_comm_mes_messages', {p_restaurant: id});
        if (C.restaurant !== id) return;
        C.donnees = d || {}; C.dernier = Date.now();
        afficher();
        programmer();
      } catch (e) { /* lecture impossible (réseau, droits) : rien n'est affiché, nouvel essai au prochain signal ou retour sur l'onglet */ }
      finally { C.encours = null; }
    })();
    return C.encours;
  }

  function vider() { if (C.hote) C.hote.innerHTML = ''; TRC.majComptes(); }

  function afficher() {
    const d = C.donnees || {}, h = hote(), decalage = d.maintenant ? new Date(d.maintenant).getTime() - Date.now() : 0;
    h.innerHTML = '';
    const verrou = d.verrouillage_actif !== false;
    let liste = (d.messages || []).filter(m => !C.masquesSession.has(m.id));
    // Verrouillage en cours : seuls les messages obligatoires sont affichés (aucun message normal par-dessus, rien de cliquable hors du message).
    if (verrou && liste.some(m => m.mode === 'obligatoire')) liste = liste.filter(m => m.mode === 'obligatoire');
    const nouveaux = [];
    liste.forEach(m => {
      TRC.rendre(h, m, {
        verrouillageActif: verrou, decalage,
        pied: '<button type="button" data-trc-deconnexion>Se déconnecter</button><span>Message de l’administration TerangaResto</span>',
        onFermer: fermer, onConsulter: consulter, onLien: ouvrirLien
      });
      if (!C.vus.has(m.id)) { C.vus.add(m.id); nouveaux.push(m.id); }
    });
    // Site public suspendu sans message verrouillant visible : information permanente (non fermable).
    if (d.suspension && !liste.some(m => m.mode === 'obligatoire' && verrou)) {
      TRC.rendre(h, {id: 'suspension', position: 'haut', format: 'bandeau', mode: 'normal', contenu: {icone: 'cadenas', style: {fond: '#7f1d1d', couleurTexte: '#fee2e2', couleurTitre: '#ffffff', tailleTitre: 15, tailleTexte: 14, padding: 12, fondIcone: 'rgba(255,255,255,.14)', couleurIcone: '#ffffff'},
        blocs: [{type: 'titre', texte: 'Site public suspendu'}, {type: 'texte', texte: 'Votre site est hors ligne sur décision de l’administration TerangaResto. Vos données sont conservées. Contactez-nous pour le réactiver.'}]}}, {sansFermeture: true});
    }
    h.querySelectorAll('[data-trc-deconnexion]').forEach(b => b.addEventListener('click', () => { if (typeof logoutDashboard === 'function') logoutDashboard(); }));
    document.body.classList.toggle('trc-verrouille', liste.some(m => m.mode === 'obligatoire' && verrou));
    if (nouveaux.length) void rpc('tr_comm_signaler', {p_restaurant: C.restaurant, p_evenement: 'affichage', p_messages: nouveaux}).catch(() => {});
  }

  async function fermer(m, groupe) {
    if (m.mode === 'obligatoire') { C.masquesSession.add(m.id); groupe.remove(); return; } // verrouillage désactivé globalement : masqué pour cette visite seulement
    groupe.remove();
    C.donnees.messages = (C.donnees.messages || []).filter(x => x.id !== m.id);
    try { await rpc('tr_comm_signaler', {p_restaurant: C.restaurant, p_evenement: 'fermeture', p_messages: [m.id]}); }
    catch (e) { if (typeof toast === 'function') toast('La fermeture n’a pas pu être enregistrée : le message pourra réapparaître.', true); }
  }
  function consulter(m, groupe) {
    void rpc('tr_comm_signaler', {p_restaurant: C.restaurant, p_evenement: 'consultation', p_messages: [m.id]}).catch(() => {});
    if (m.mode !== 'obligatoire') fermer(m, groupe); // « J'ai compris » sur un message normal : lu et fermé
  }
  const DESTINATIONS = {abonnement: 'abonnement', parametres: 'settings', commandes: 'orders', menu: 'products', themes: 'themes'};
  function ouvrirLien(u, m) {
    void rpc('tr_comm_signaler', {p_restaurant: C.restaurant, p_evenement: 'consultation', p_messages: [m.id]}).catch(() => {});
    const k = /^tr:([a-z]+)$/.exec(u);
    if (!k) return true;
    if (m.mode === 'obligatoire' && C.donnees && C.donnees.verrouillage_actif !== false) return false; // pas de navigation sous un verrouillage
    if (k[1] === 'abonnement' && typeof goUpgrade === 'function') goUpgrade();
    else if (DESTINATIONS[k[1]] && typeof setDashSection === 'function') { if (typeof setView === 'function') setView('dashboard'); setDashSection(DESTINATIONS[k[1]]); }
    return false;
  }

  /* Prochain changement annoncé par le serveur (publication programmée, fin, échéance) : une seule lecture à ce moment. */
  function programmer() {
    clearTimeout(C.minuteur);
    const d = C.donnees || {}; if (!d.prochain) return;
    const decalage = d.maintenant ? new Date(d.maintenant).getTime() - Date.now() : 0;
    const dans = new Date(d.prochain).getTime() - (Date.now() + decalage) + 1500;
    C.minuteur = setTimeout(() => void lire(), Math.max(2000, Math.min(dans, 2147000000)));
  }

  /* Temps réel : un changement côté administration incrémente tr_comm_signal ; relecture légèrement étalée (0 à 2 s)
     pour ne pas solliciter le serveur au même instant depuis tous les restaurants. */
  function abonner() {
    if (C.canal || typeof supabaseClient.channel !== 'function') return;
    try {
      C.canal = supabaseClient.channel('tr-communications')
        .on('postgres_changes', {event: 'UPDATE', schema: 'public', table: 'tr_comm_signal'}, () => { clearTimeout(C.rebond); C.rebond = setTimeout(() => void lire(), 300 + Math.random() * 1700); })
        .subscribe();
    } catch (e) { C.canal = null; }
  }
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && C.restaurant && Date.now() - C.dernier > 60000) void lire(); });
  window.addEventListener('online', () => { if (C.restaurant) void lire(); });
})();
