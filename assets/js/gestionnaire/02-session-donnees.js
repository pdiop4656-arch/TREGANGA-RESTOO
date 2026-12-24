/* TerangaResto — 02-session-donnees (niveau gestionnaire). Extrait de index.html (a816971), ordre d'origine conservé. */


/* CORRECTION ARCHITECTURALE (pas juste une re-vérification) :
   auparavant, une seule fonction attendait TOUJOURS les 7 requêtes
   (restaurant + catégories + produits + commandes + personnel +
   paiements + avis) avant d'afficher quoi que ce soit — si UNE seule
   traînait (typiquement "orders", qui accumule le plus de lignes au
   fil des tests), tout le tableau de bord restait bloqué derrière
   elle. Désormais séparé en deux phases : la phase "cœur" (rapide,
   nécessaire pour afficher immédiatement l'espace) et la phase
   "secondaire" (commandes/personnel/paiements/avis — chargée APRÈS
   affichage du tableau de bord, en arrière-plan, jamais bloquante).
   loadRestaurantIntoState() reste inchangée en apparence (toujours les
   deux phases, toujours awaited) pour le site public (loadRestaurantBySlug),
   qui n'a de toute façon jamais chargé la partie secondaire
   (isLoggedIn=false). Les chemins de connexion appellent maintenant
   directement les deux phases séparément. */
function applyRestaurantCatalogState(cats,prods){
  catsState = {};
  catsHomeVisible = {};
  (cats||[]).forEach(c => { catsState[c.key] = c.label; catsHomeVisible[c.key] = c.visible_on_home !== false; });
  PRODUCTS.length = 0;
  (prods||[]).forEach(p => PRODUCTS.push({
    id:p.id, name:p.name, desc:p.desc, price:Number(p.price), cat:p.cat, prep:p.prep,
    active:p.active, available:p.available, photo:p.photo, variants:p.variants||[],
    variantsRequired: !!p.variants_required, stock:p.stock, threshold:p.threshold,
  }));
  renderPlanBadgeAndBanner();
}

async function loadRestaurantCatalogSecondaryData(restaurantId){
  try{
    const [catsRes,prodsRes] = await Promise.all([
      supabaseClient.from('categories').select('*').eq('restaurant_id', restaurantId).order('sort_order'),
      supabaseClient.from('products').select('*').eq('restaurant_id', restaurantId).order('created_at'),
    ]);
    if((state.view==='dashboard' || viewerIsStaff) && String(activeRestaurantId)!==String(restaurantId)) return;
    applyRestaurantCatalogState(catsRes?.data,prodsRes?.data);
    variantsSelectedProduct = null;
    if(state.view==='dashboard') renderDashSection(state.dashSection);
  }catch(e){
    console.warn('Chargement différé du catalogue:',e);
  }
}

async function loadRestaurantCore(restaurantId, fastDashboard=false, deferCatalog=false){
  const restaurantPromise = supabaseClient.from('restaurants').select('*').eq('id', restaurantId).single();
  const catalogPromise = deferCatalog ? null : Promise.all([
    supabaseClient.from('categories').select('*').eq('restaurant_id', restaurantId).order('sort_order'),
    supabaseClient.from('products').select('*').eq('restaurant_id', restaurantId).order('created_at'),
  ]);
  const {data:r} = await restaurantPromise;
  if(!r) return false;
  if((state.view==='dashboard' || viewerIsStaff) && String(activeRestaurantId)!==String(restaurantId)) return false;

  RESTAURANT.id = r.id;
  activeRestaurantId = String(r.id);
  RESTAURANT.created = true;
  RESTAURANT.createdAt = new Date(r.created_at).getTime();
  RESTAURANT.name = r.name; RESTAURANT.slug = r.slug; RESTAURANT.type = r.type;
  RESTAURANT.logoDataUrl = r.logo_data_url; RESTAURANT.coverDataUrl = r.cover_data_url;
  RESTAURANT.primary = r.primary_color; RESTAURANT.secondary = r.secondary_color; RESTAURANT.textColor = r.text_color;
  // Le logo du restaurateur devient immédiatement l'icône de son site public.
  if(typeof setRestaurantFavicon === 'function') setRestaurantFavicon();
  RESTAURANT.address = r.address; RESTAURANT.city = r.city; RESTAURANT.phone = r.phone;
  // Remplacement INCONDITIONNEL (jamais "seulement si non vide") : un
  // restaurant qui a RÉELLEMENT des horaires/livraison/réseaux vides
  // ne doit jamais hériter des valeurs encore en mémoire d'un AUTRE
  // restaurant chargé plus tôt dans le même onglet (changement de
  // compte sans recharger la page). defaultHours()/defaultDelivery()/
  // defaultSocial() renvoient toujours un objet neuf, jamais partagé.
  RESTAURANT.hours = (r.hours && r.hours.length) ? r.hours : defaultHours();
  RESTAURANT.delivery = (r.delivery && Object.keys(r.delivery).length) ? r.delivery : defaultDelivery();
  if(!Array.isArray(RESTAURANT.delivery.zones) || RESTAURANT.delivery.zones.length===0){
    RESTAURANT.delivery.zones=[{id:'zone-general',name:'Zone générale',fee:Number(RESTAURANT.delivery.fee)||1000,enabled:true}];
  }
  RESTAURANT.social = cleanSlugRedirects((r.social && Object.keys(r.social).length) ? r.social : defaultSocial());
  restaurantSetupMeta = restaurantSetupMetaFromSocial();
  RESTAURANT.social.galleryPhotos = Array.isArray(RESTAURANT.social.galleryPhotos) ? RESTAURANT.social.galleryPhotos.filter(Boolean).slice(0,3) : [];
  RESTAURANT.galleryPhotos = RESTAURANT.social.galleryPhotos.slice();
  RESTAURANT.showMap = r.show_map; RESTAURANT.mapsLink = r.maps_link;
  RESTAURANT.notificationsEnabled = r.notifications_enabled;
  // L'IA est activée par défaut pour un nouveau restaurant, mais une préférence
  // explicite du restaurateur (0/1) reste prioritaire au rechargement.
  let aiSavedPreference = null;
  try{
    const rawAiPreference = localStorage.getItem('tg_ai_enabled_'+String(r.id));
    if(rawAiPreference === '0' || rawAiPreference === '1') aiSavedPreference = rawAiPreference;
  }catch(e){}
  RESTAURANT.aiEnabled = aiSavedPreference !== null ? aiSavedPreference === '1' : ((r.ai_enabled === null || r.ai_enabled === undefined) ? true : !!r.ai_enabled);
  RESTAURANT.orderNotificationEmail = r.order_notification_email || '';
  RESTAURANT.orderNotificationEmailVerified = !!r.order_notification_email_verified;
  RESTAURANT.orderNotificationEmailPending = r.order_notification_email_pending || '';
  // Choix enregistré par la base, sans valeur supposée : null = aucun canal activé par le restaurant
  // (l'e-mail est désactivé par défaut et chaque restaurant décide lui-même de l'activer).
  RESTAURANT.orderNotificationChannel = r.order_notification_channel === 'whatsapp' ? 'whatsapp' : r.order_notification_channel === 'email' ? 'email' : null;
  RESTAURANT.orderNotificationWhatsappRecipients = [];
  RESTAURANT.isPublished = !!r.is_published;
  RESTAURANT.heroTitle = r.hero_title || '';
  RESTAURANT.heroSubtitle = r.hero_subtitle || '';
  trIdentiteEnregistree = trEmpreinteIdentite();
  RESTAURANT.subscriptionStatus = r.subscription_status || 'trialing';
  RESTAURANT.billingCycle = r.billing_cycle || 'monthly';
  RESTAURANT.trialEndsAt = r.trial_ends_at ? new Date(r.trial_ends_at).getTime() : null;
  RESTAURANT.currentPeriodEnd = r.current_period_end ? new Date(r.current_period_end).getTime() : null;
  RESTAURANT.lastRenewedAt = r.last_renewed_at ? new Date(r.last_renewed_at).getTime() : null;
  // Fait avancer trialing/active/cancelled → expired si la date est
  // dépassée, et répercute ce changement dans Supabase — sans cron :
  // c'est vérifié à chaque chargement, ce qui suffit pour un fichier
  // HTML autonome. Passe par une fonction RPC dédiée, à sens unique
  // vers l'expiration (jamais vers l'activation) — voir "VERROU
  // CRITIQUE" dans supabase_schema.sql ; subscription_status n'est
  // plus modifiable par une simple mise à jour de paramètres. Lancée
  // SANS attendre (fire-and-forget) : ne doit jamais retarder
  // l'affichage du tableau de bord pour une simple synchronisation de
  // routine.
  if(!!currentUser && computeEffectiveSubscriptionStatus() !== (r.subscription_status || 'trialing')){
    supabaseClient.rpc('sync_my_subscription_expiry').then(({error}) => {
      if(error) console.error('sync_my_subscription_expiry:', error.message);
    });
  }
  // r.plan ne devrait plus jamais être vide pour un restaurant créé via
  // create_my_restaurant (qui l'exige) — 'free' n'est ici qu'un filet
  // de sécurité pour d'éventuelles lignes plus anciennes, jamais un
  // nouveau choix silencieux à la création.
  state.plan = r.plan || 'free';
  state.toggles = Object.assign({wave:false,orange_money:false,cash:true,on_delivery:true,wave_link:'',orange_money_link:''}, r.payment_toggles || {});
  applyRestaurantName(r.name);
  applyThemeColors(r.primary_color, r.secondary_color, r.text_color);

  // Remplacement inconditionnel également : un restaurant qui a
  // réellement zéro catégorie (toutes supprimées, ou pas encore créées)
  // ne doit jamais hériter de celles d'un restaurant précédent chargé
  // plus tôt dans le même onglet.
  catsState = {};
  catsHomeVisible = {};
  if(!deferCatalog){
    if(fastDashboard){
      loadRestaurantCatalogSecondaryData(restaurantId);
    }else{
      const [{data:cats},{data:prods}] = await catalogPromise;
      if((state.view==='dashboard' || viewerIsStaff) && String(activeRestaurantId)!==String(restaurantId)) return false;
      applyRestaurantCatalogState(cats,prods);
    }
  }

  // Réinitialise les sélections d'écran qui pointaient peut-être vers
  // un produit/forfait d'un AUTRE restaurant chargé plus tôt dans le
  // même onglet (changement de compte sans recharger la page).
  variantsSelectedProduct = null;
  abonSelectedPlan = null;
  abonSelectedCycle = null;
  renderPlanBadgeAndBanner();
  return true;
}

/* Phase secondaire — commandes, personnel, paiements, avis. Toujours
   appelée APRÈS que le tableau de bord soit déjà affiché avec les
   données "cœur" ; redessine la section actuellement visible une fois
   arrivée, pour que les vrais chiffres remplacent silencieusement les
   listes vides initiales, sans jamais avoir bloqué l'accès au compte. */
async function loadRestaurantSecondaryData(restaurantId){
  const [ordersRes, staffRes, paymentsRes, reviewsRes] = await Promise.all([
    supabaseClient.from('orders').select('*').eq('restaurant_id', restaurantId).order('created_at', {ascending:false}),
    supabaseClient.from('staff').select('*').eq('restaurant_id', restaurantId),
    supabaseClient.from('payments').select('*').eq('restaurant_id', restaurantId).order('created_at', {ascending:false}).limit(10),
    supabaseClient.from('reviews').select('*').eq('restaurant_id', restaurantId).order('created_at', {ascending:false}),
  ]);
  if((state.view==='dashboard' || viewerIsStaff) && String(activeRestaurantId)!==String(restaurantId)) return;

  DEMO_ORDERS.length = 0;
  ((ordersRes && ordersRes.data)||[]).forEach(o => DEMO_ORDERS.push({
    id:o.id, num:o.num, client:o.client, phone:o.phone, type:o.type, orderType:o.orderType ?? o.order_type ?? '', table:o.table ?? o.table_number ?? '', deliveryMode:o.deliveryMode ?? o.delivery_mode ?? '', deliveryZone:o.deliveryZone ?? o.delivery_zone ?? '', items:o.items,
    subtotal:Number(o.subtotal||0), deliveryFee:Number(o.deliveryFee ?? o.delivery_fee ?? 0), total:Number(o.total), pay:o.pay, payStatus:o.pay_status, status:o.status, notes:o.notes, address:o.address,
    createdAt:new Date(o.created_at),
  }));

  staffState.length = 0;
  ((staffRes && staffRes.data)||[]).forEach(s => staffState.push({
    id:s.id, name:s.name, email:s.email, role:s.role, permissions:s.permissions,
    status:s.status, code:s.code, createdAt:new Date(s.invited_at).getTime(),
    expiresAt:s.expires_at ? new Date(s.expires_at).getTime() : null, userId:s.user_id,
  }));

  // Historique des paiements PayTech (abonnement du restaurateur —
  // jamais mélangé avec les commandes de ses propres clients).
  paymentsHistory = (paymentsRes && paymentsRes.data) || [];
  REVIEWS = (reviewsRes && reviewsRes.data) || [];

  subscribeToOrdersRealtime(restaurantId);
  subscribeToReviewsRealtime(restaurantId);
  loadOrderWhatsappRecipients(restaurantId);
  if(typeof trResaCharger==='function') trResaCharger(restaurantId); // réservations de table (liste distincte)
  if(typeof trCommCharger==='function') trCommCharger(restaurantId); // Communications de l'administration (messages internes)

  // Le tableau de bord était déjà affiché (avec des listes vides) avant
  // que ces données n'arrivent — on redessine la section actuellement
  // visible pour qu'elle reflète les vrais chiffres, exactement le
  // même principe que le rafraîchissement déjà utilisé pour une
  // nouvelle commande en temps réel.
  if(state.view==='dashboard' && ['overview','orders','pos','analytics','accounting','customers','staff','payments'].includes(state.dashSection)){
    renderDashSection(state.dashSection);
  }
  refreshNotifDot();
}

async function loadRestaurantIntoState(restaurantId){
  const ok = await loadRestaurantCore(restaurantId);
  if(!ok) return false;
  if(!!currentUser){
    await loadRestaurantSecondaryData(restaurantId);
  } else {
    // Site public (visiteur anonyme) : commandes/personnel/paiements restent privés.
    // Les avis publiables sont les seules données secondaires chargées publiquement.
    DEMO_ORDERS.length = 0; staffState.length = 0; paymentsHistory = [];
    publicReviewsExpanded = false;
    const {data:publicReviews} = await supabaseClient
      .from('reviews')
      .select('*')
      .eq('restaurant_id', restaurantId)
      .eq('is_published', true)
      .order('created_at', {ascending:false});
    REVIEWS = Array.isArray(publicReviews) ? publicReviews : [];
    renderPublicReviews();
  }
  return true;
}
function subscribeToOrdersRealtime(restaurantId){
  if(ordersRealtimeChannel){ supabaseClient.removeChannel(ordersRealtimeChannel); ordersRealtimeChannel = null; }
  ordersRealtimeChannel = supabaseClient
    .channel('orders-restaurant-'+restaurantId)
    .on('postgres_changes', {event:'INSERT', schema:'public', table:'orders', filter:`restaurant_id=eq.${restaurantId}`}, (payload) => {
      onRealtimeNewOrder(payload.new);
    })
    // AJOUT (audit) : le canal n'écoutait auparavant que les nouvelles
    // commandes (INSERT) — un changement de statut fait par un AUTRE
    // membre du personnel (ou depuis un autre onglet/appareil) n'était
    // donc jamais répercuté ailleurs sans un rechargement manuel de la
    // page. RLS s'applique de la même façon aux deux types
    // d'événements (le filtre restaurant_id=eq.${restaurantId}
    // combiné à la policy orders_staff_read garantit qu'aucune session
    // ne reçoit jamais les commandes d'un AUTRE restaurant).
    .on('postgres_changes', {event:'UPDATE', schema:'public', table:'orders', filter:`restaurant_id=eq.${restaurantId}`}, (payload) => {
      onRealtimeOrderUpdated(payload.new);
    })
    .subscribe();
}
function unsubscribeOrdersRealtime(){
  if(ordersRealtimeChannel){ supabaseClient.removeChannel(ordersRealtimeChannel); ordersRealtimeChannel = null; }
}
function subscribeToReviewsRealtime(restaurantId){
  if(reviewsRealtimeChannel){ supabaseClient.removeChannel(reviewsRealtimeChannel); reviewsRealtimeChannel = null; }
  reviewsRealtimeChannel = supabaseClient
    .channel('reviews-restaurant-'+restaurantId)
    .on('postgres_changes', {event:'INSERT', schema:'public', table:'reviews', filter:`restaurant_id=eq.${restaurantId}`}, (payload) => {
      onRealtimeNewReview(payload.new);
    })
    .subscribe();
}
function unsubscribeReviewsRealtime(){
  if(reviewsRealtimeChannel){ supabaseClient.removeChannel(reviewsRealtimeChannel); reviewsRealtimeChannel = null; }
}
function onRealtimeNewReview(row){
  // Déduplication : si cet avis est déjà dans REVIEWS (par exemple
  // parce que ce même onglet vient de le charger), ne le duplique pas.
  if(REVIEWS.some(r => r.id === row.id)) return;
  REVIEWS.unshift(row);
  // Ne redessine QUE si la section "Avis clients" est actuellement
  // affichée — jamais un rafraîchissement de toute la page, exactement
  // comme le principe déjà utilisé pour les nouvelles commandes.
  if(state.dashSection==='customers' && dashCustomersTab==='reviews'){
    const body = document.getElementById('dashCustomersBody');
    if(body){ body.innerHTML = dashReviewsHtml(); hydrateIcons(body); }
  }
}
function onRealtimeNewOrder(row){
  // Déduplication : si cette commande est déjà dans DEMO_ORDERS (par
  // exemple parce que ce même onglet vient de la créer via submitOrder),
  // ne déclenche pas une seconde alerte pour la même commande.
  if(DEMO_ORDERS.some(o => o.id === row.id)) return;
  const order = {
    id:row.id, num:row.num, client:row.client, phone:row.phone, type:row.type, orderType:row.orderType ?? row.order_type ?? '', table:row.table ?? row.table_number ?? '', deliveryMode:row.deliveryMode ?? row.delivery_mode ?? '', items:row.items,
    total:Number(row.total), pay:row.pay, payStatus:row.pay_status, status:row.status, notes:row.notes, address:row.address,
    createdAt:new Date(row.created_at),
  };
  DEMO_ORDERS.unshift(order);
  refreshNotifDot();
  if(RESTAURANT.notificationsEnabled){
    toast(ic('bell',14)+` Nouvelle commande — #${order.num} (${fmt(order.total)})`, true);
    playNotificationSound();
    showBrowserNotification(order);
  }
  // Rafraîchit les vues du tableau de bord actuellement affichées, pour
  // que la commande apparaisse immédiatement sans que l'utilisateur
  // ait à changer de section.
  if(state.view==='dashboard' && ['overview','orders','pos','analytics','accounting','customers'].includes(state.dashSection)){
    renderDashSection(state.dashSection);
  }
}
/* AJOUT (audit) : répercute un changement de commande fait ailleurs
   (autre appareil, autre membre du personnel, autre onglet) — jamais
   de nouvelle alerte sonore/notification ici, uniquement pour une
   VRAIE nouvelle commande (onRealtimeNewOrder ci-dessus) ; une mise à
   jour de statut doit rester silencieuse mais visible immédiatement. */
function onRealtimeOrderUpdated(row){
  const i = DEMO_ORDERS.findIndex(o => o.id === row.id);
  if(i === -1){
    // Commande pas encore connue de cet onglet (ex: créée sur cet
    // appareil avant que la session ne soit ouverte) — on l'ajoute
    // proprement plutôt que d'ignorer la mise à jour.
    DEMO_ORDERS.push({
      id:row.id, num:row.num, client:row.client, phone:row.phone, type:row.type, orderType:row.orderType ?? row.order_type ?? '', table:row.table ?? row.table_number ?? '', deliveryMode:row.deliveryMode ?? row.delivery_mode ?? '', items:row.items,
      total:Number(row.total), pay:row.pay, payStatus:row.pay_status, status:row.status, notes:row.notes, address:row.address,
      createdAt:new Date(row.created_at),
    });
  } else {
    Object.assign(DEMO_ORDERS[i], {
      client:row.client, phone:row.phone, type:row.type, orderType:row.orderType ?? row.order_type ?? '', table:row.table ?? row.table_number ?? '', deliveryMode:row.deliveryMode ?? row.delivery_mode ?? '', items:row.items,
      total:Number(row.total), pay:row.pay, payStatus:row.pay_status, status:row.status, notes:row.notes, address:row.address,
    });
  }
  refreshNotifDot();

  // Si la commande mise à jour est précisément celle que le restaurateur
  // regarde, on ne reconstruit PAS tout #dashContent : cela fermerait le
  // panneau et obligerait à rouvrir la commande après chaque étape.
  // On actualise seulement le tableau en arrière-plan et le panneau ouvert.
  const overlay = document.getElementById('orderDetailOverlay');
  const sameOpenOrder = overlay && !overlay.classList.contains('hidden') &&
    String(window.__terangaOpenOrderId||'') === String(row.id||'');
  if(sameOpenOrder){
    const tbody = document.getElementById('ordersTableBody');
    if(tbody) tbody.innerHTML = ordersRowsHtml();
    const currentIndex = DEMO_ORDERS.findIndex(o => String(o.id) === String(row.id));
    if(currentIndex !== -1) openOrderDetail(currentIndex);
    return;
  }

  if(state.view==='dashboard' && ['overview','orders','pos','analytics','accounting','customers'].includes(state.dashSection)){
    renderDashSection(state.dashSection);
  }
}

function playNotificationSound(){
  try{
    if(!sharedAudioCtx) sharedAudioCtx = new (window.AudioContext||window.webkitAudioContext)();
    if(sharedAudioCtx.state === 'suspended') sharedAudioCtx.resume();

    const now = sharedAudioCtx.currentTime;

    // Notification courte, élégante et clairement audible :
    // deux notes ascendantes + une petite résonance finale.
    const notes = [
      { f: 987.77,  d: 0.00, len: 0.16, v: 0.16 },
      { f: 1318.51, d: 0.09, len: 0.22, v: 0.20 },
      { f: 1567.98, d: 0.19, len: 0.28, v: 0.10 }
    ];

    notes.forEach(({f,d,len,v})=>{
      const start = now + d;
      const osc = sharedAudioCtx.createOscillator();
      const gain = sharedAudioCtx.createGain();

      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, start);

      osc.connect(gain);
      gain.connect(sharedAudioCtx.destination);

      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(v, start + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + len);

      osc.start(start);
      osc.stop(start + len + 0.025);
    });
  }catch(e){ /* audio non disponible dans ce navigateur */ }
}

/* ---------------- NOTIFICATIONS NAVIGATEUR — nouvelle commande ----------------
   En plus du toast déjà affiché dans la page (visible seulement si
   l'onglet est ouvert et visible), une vraie notification système du
   navigateur — utile si l'onglet est en arrière-plan. Ne fonctionne QUE
   si la permission a été explicitement accordée ; jamais présumée. */
function requestNotificationPermission(){
  if(!('Notification' in window)) return;
  if(Notification.permission === 'default') Notification.requestPermission();
}
function requestNotificationPermissionOnce(){
  if(notifPermissionAsked) return;
  notifPermissionAsked = true;
  requestNotificationPermission();
}
function showBrowserNotification(order){
  if(!('Notification' in window) || Notification.permission !== 'granted') return;
  if(!document.hidden) return; // onglet déjà au premier plan : le toast + le son suffisent
  try{
    new Notification(`Nouvelle commande #${order.num}`, { body: `${fmt(order.total)} — ${order.client}`, icon: LOGO_SRC });
  }catch(e){ /* notifications système indisponibles dans ce contexte */ }
}
/* Bannière honnête si les notifications sont bloquées au niveau du
   navigateur — une fois "denied", AUCUN site ne peut re-déclencher la
   demande par JavaScript ; on ne prétend donc pas pouvoir "activer en
   un clic", on explique où le faire réellement. */
function notificationBlockedBannerHtml(){
  if(!('Notification' in window) || Notification.permission !== 'denied') return '';
  return `<div class="card" style="padding:10px 14px;margin-bottom:14px;display:flex;align-items:center;gap:10px;background:rgba(200,60,40,.06);">
    ${ic('bellOff',15,{stroke:'var(--terracotta)'})}
    <p style="font-size:12px;color:var(--ink-soft);">Les notifications sont bloquées par votre navigateur. Ouvrez les réglages du site (icône à gauche de l'adresse) pour les autoriser.</p>
  </div>`;
}

function setRestaurantSaveState(state){
  const btn = document.getElementById('settingsSaveBtn');
  const status = document.getElementById('settingsSaveStatus');
  if(btn){
    btn.disabled = state === 'saving';
    btn.style.opacity = state === 'saving' ? '.72' : '1';
    btn.style.pointerEvents = state === 'saving' ? 'none' : '';
    btn.innerHTML = state === 'saving'
      ? '<span class="tg-save-spinner" aria-hidden="true"></span> Enregistrement…'
      : state === 'saved'
        ? '<span style="font-size:16px;line-height:1">✓</span> Enregistré'
        : 'Enregistrer';
  }
  if(status){
    status.textContent = '';
    status.style.color = '';
    status.setAttribute('aria-hidden','true');
  }
}

async function persistRestaurant(){
  if(!RESTAURANT.id) return false;

  // Le sous-domaine suit automatiquement le nom du restaurant.
  // Un ancien sous-domaine est conservé 48 h comme redirection.
  if(RESTAURANT.name){
    const expectedSlug = slugify(RESTAURANT.name) || 'mon-restaurant';
    if(expectedSlug !== RESTAURANT.slug){
      const previousSlug = RESTAURANT.slug;
      const nextSlug = await resolveUniqueSlugForRename(RESTAURANT.name, previousSlug);
      if(nextSlug && nextSlug !== previousSlug){
        rememberPreviousSlug(previousSlug, nextSlug);
        RESTAURANT.slug = nextSlug;
      }
    }
  }

  RESTAURANT.social = cleanSlugRedirects(RESTAURANT.social);
  RESTAURANT.social.galleryPhotos = Array.isArray(RESTAURANT.galleryPhotos) ? RESTAURANT.galleryPhotos.filter(Boolean).slice(0,3) : [];

  // Si une sauvegarde est déjà en cours, on mémorise seulement la dernière
  // modification. Elle sera envoyée juste après la requête courante.
  if(restaurantSaveInFlight){
    restaurantSavePending = true;
    return restaurantSaveInFlight;
  }

  setRestaurantSaveState('saving');
  restaurantSaveInFlight = (async()=>{
    // IMPORTANT : ne transmettre que les colonnes autorisées par le schéma
    // Supabase. Les champs d'e-mail de notification et les champs hero sont
    // gérés par leurs mécanismes dédiés / le patch SQL associé.
    const payload = {
      name:RESTAURANT.name, type:RESTAURANT.type,
      logo_data_url:RESTAURANT.logoDataUrl, cover_data_url:RESTAURANT.coverDataUrl,
      primary_color:RESTAURANT.primary, secondary_color:RESTAURANT.secondary, text_color:RESTAURANT.textColor,
      address:RESTAURANT.address, city:RESTAURANT.city, phone:RESTAURANT.phone,
      hours:RESTAURANT.hours, delivery:RESTAURANT.delivery, social:RESTAURANT.social,
      payment_toggles:state.toggles, show_map:RESTAURANT.showMap, maps_link:RESTAURANT.mapsLink,
      notifications_enabled:RESTAURANT.notificationsEnabled,
      plan:state.plan, is_published:RESTAURANT.isPublished,
    };

    const {data,error} = await supabaseClient
      .from('restaurants')
      .update(payload)
      .eq('id', RESTAURANT.id)
      .select('id')
      .maybeSingle();

    // Un enregistrement n'est considéré comme réussi que si la requête
    // n'a retourné aucune erreur ET qu'elle confirme bien la ligne modifiée.
    // Cela évite les faux positifs/negatifs lorsque la requête aboutit sans
    // retourner de ligne (ex. ligne introuvable ou accès non confirmé).
    if(error || !data?.id){
      console.error('TerangaResto — sauvegarde:', error || 'Aucune ligne confirmée après enregistrement');
      setRestaurantSaveState('error');
      return false;
    }
    // Adresse publique et textes d'accueil : fonction serveur dédiée (droits vérifiés côté base).
    if(trEmpreinteIdentite() !== trIdentiteEnregistree){
      const envoi = trEmpreinteIdentite();
      const {data:idt, error:idErr} = await supabaseClient.rpc('tr_enregistrer_identite_restaurant', {
        p_restaurant_id: RESTAURANT.id, p_slug: RESTAURANT.slug || '',
        p_hero_title: RESTAURANT.heroTitle || '', p_hero_subtitle: RESTAURANT.heroSubtitle || ''
      });
      if(idErr || !idt?.ok){
        console.error('TerangaResto — adresse / textes d’accueil :', idErr || idt);
        if(idErr?.message) toast(idErr.message);
        setRestaurantSaveState('error');
        return false;
      }
      if(idt.slug) RESTAURANT.slug = idt.slug;
      trIdentiteEnregistree = envoi;
    }
    setRestaurantSaveState('saved');
    setTimeout(()=>{
      if(!restaurantSaveInFlight) setRestaurantSaveState('');
    },2200);
    return true;
  })();

  try{
    return await restaurantSaveInFlight;
  }finally{
    restaurantSaveInFlight = null;
    if(restaurantSavePending){
      restaurantSavePending = false;
      // Une seule nouvelle écriture pour absorber plusieurs changements
      // rapprochés (notamment les horaires).
      clearTimeout(restaurantSaveTimer);
      restaurantSaveTimer = setTimeout(()=>persistRestaurant(),120);
    }
  }
}
/* Empreinte des champs enregistrés par tr_enregistrer_identite_restaurant (slug, textes d'accueil). */
let trIdentiteEnregistree = null;
function trEmpreinteIdentite(){
  return JSON.stringify([String(RESTAURANT.slug||''), String(RESTAURANT.heroTitle||'').trim(), String(RESTAURANT.heroSubtitle||'').trim()]);
}
async function togglePublish(){
  if(publishActionInFlight || !RESTAURANT.id) return;
  publishActionInFlight = true;
  clearTimeout(restaurantSaveTimer);
  try{
    if(restaurantSaveInFlight){ try{ await restaurantSaveInFlight; }catch(e){} }
    const previous = RESTAURANT.isPublished;
    const nextPublished = !previous;
    RESTAURANT.isPublished = nextPublished;
    renderDashSection('settings');
    renderStorefrontGateOverlay();
    const {data,error} = await supabaseClient
      .from('restaurants')
      .update({is_published:nextPublished})
      .eq('id',RESTAURANT.id)
      .select('id,is_published')
      .maybeSingle();
    if(error || !data?.id || Boolean(data.is_published)!==nextPublished){
      RESTAURANT.isPublished = previous;
      renderDashSection('settings');
      renderStorefrontGateOverlay();
      toast("La modification de publication n'a pas pu être enregistrée.");
      return;
    }
    RESTAURANT.isPublished = Boolean(data.is_published);
    renderDashSection('settings');
    renderStorefrontGateOverlay();
    toast(RESTAURANT.isPublished ? 'Votre site est maintenant publié — visible par vos clients.' : 'Votre site est repassé en brouillon — plus visible par vos clients.');
  } finally {
    publishActionInFlight = false;
  }
}
async function activateCustomDomainAfterConfirmation(domain){
  const clean = String(domain||'').trim().replace(/^https?:\/\//i,'').replace(/\/$/,'').toLowerCase();
  if(!clean || /[\s/]/.test(clean) || clean.length>253) throw new Error('Domaine invalide.');
  if(!RESTAURANT.id) throw new Error('Restaurant introuvable.');
  RESTAURANT.social = {...(RESTAURANT.social||{}), custom_domain:clean, custom_domain_status:'active', custom_domain_updated_at:Date.now()};
  const saved = await persistRestaurant();
  if(!saved){ throw new Error('Le domaine n’a pas pu être enregistré.'); }
  renderDashSection('settings');
  if(state.view==='storefront'){ updateRestaurantSeo(); renderStorefrontHero(); }
  return true;
}
function markCustomDomainPending(domain){
  const clean = String(domain||'').trim().replace(/^https?:\/\//i,'').replace(/\/$/,'').toLowerCase();
  if(!clean) return;
  RESTAURANT.social = {...(RESTAURANT.social||{}), custom_domain:clean, custom_domain_status:'pending', custom_domain_updated_at:Date.now()};
}
function copyPublicSiteLink(){
  const link = publicRestaurantUrl(RESTAURANT.slug);
  navigator.clipboard?.writeText(link).then(
    () => toast('Lien copié.'),
    () => toast(link)
  );
}

/* Enregistre un produit (le rôle central du catalogue : nom, prix,
   variantes, stock...) — insert si nouveau (id absent ou local), sinon
   update. Après un insert, l'id local ('p_...') est remplacé par le
   vrai id Supabase pour que les futures opérations le retrouvent. */
async function persistProduct(p){
  if(!RESTAURANT.id) return false;
  const payload = {
    restaurant_id: RESTAURANT.id, cat:p.cat, name:p.name, desc:p.desc, price:p.price,
    prep:p.prep, active:p.active, available:p.available, photo:(normalizeProductPhotos(p.photos, p.photo)[0]||null),
    gallery_photos:normalizeProductPhotos(p.photos, p.photo),
    variants:p.variants||[], variants_required: !!p.variantsRequired, stock:p.stock, threshold:p.threshold,
  };
  const isNew = !p.id || String(p.id).startsWith('p_');
  if(isNew){
    const {data, error} = await supabaseClient.from('products').insert(payload).select().single();
    if(error){ toast('❌ Le produit n’a pas pu être enregistré.'); return false; }
    p.id = data.id;
  } else {
    const {error} = await supabaseClient.from('products').update(payload).eq('id', p.id);
    if(error){ toast('❌ Le produit n’a pas pu être mis à jour.'); return false; }
  }
  renderPlanBadgeAndBanner();
  return true;
}
async function deleteProductRow(id){
  if(!RESTAURANT.id || String(id).startsWith('p_')) return;
  const {error} = await supabaseClient.from('products').delete().eq('id', id);
  renderPlanBadgeAndBanner();
  if(error) toast('Suppression Supabase impossible : ' + supabaseErrorFr(error,'Réessayez dans quelques instants.'));
}

/* Personnel — reflète chaque action de la section "Personnel" dans la
   table staff. */
async function persistStaffInsert(s){
  if(!RESTAURANT.id) return;
  const {data, error} = await supabaseClient.from('staff').insert({
    restaurant_id: RESTAURANT.id, name:s.name, email:s.email, role:s.role,
    permissions:s.permissions, status:s.status, code:s.code,
    invited_at:new Date(s.createdAt).toISOString(), expires_at: s.expiresAt ? new Date(s.expiresAt).toISOString() : null,
  }).select().single();
  if(error){ toast('❌ Le membre du personnel n’a pas pu être enregistré.'); return; }
  s.id = data.id;
}
async function persistStaffUpdate(s){
  if(!RESTAURANT.id || !s.id) return;
  const {error} = await supabaseClient.from('staff').update({
    name:s.name, role:s.role, permissions:s.permissions, status:s.status,
    code:s.code, expires_at: s.expiresAt ? new Date(s.expiresAt).toISOString() : null,
  }).eq('id', s.id);
  if(error) toast('❌ Le membre du personnel n’a pas pu être mis à jour.');
}
async function deleteStaffRow(id){
  if(!RESTAURANT.id || !id) return;
  const {error} = await supabaseClient.from('staff').delete().eq('id', id);
  if(error) toast('Suppression Supabase impossible : ' + supabaseErrorFr(error,'Réessayez dans quelques instants.'));
}

/* La création publique d'une commande est persistée par la RPC
   save_public_order, qui recalcule les données financières côté serveur.
   create_order() reste également une voie RPC sécurisée dans le schéma.
   Seul le statut d'une commande déjà créée est encore modifié directement
   ici, jamais son contenu financier. */
async function persistOrderUpdate(o){
  if(!RESTAURANT.id || !o.id) return;
  const {error} = await supabaseClient.from('orders').update({
    status:o.status, pay_status:o.payStatus,
  }).eq('id', o.id);
  if(error) toast('❌ La commande n’a pas pu être mise à jour.');
}

/* Retrouve le restaurant dont l'utilisateur connecté est propriétaire,
   sinon celui où il est membre actif du personnel. Revalide toujours
   la session EN DIRECT via getUser() plutôt que de faire confiance à
   la variable globale `currentUser`, pour la même raison que dans
   finishOnboarding() : après une connexion, un id local en retard sur
   la vraie session ferait manquer le restaurant existant et relancerait
   l'onboarding à tort. */
/* p_knownUserId : optionnel — évite un aller-retour réseau
   supplémentaire vers auth.getUser() quand l'appelant a DÉJÀ un
   utilisateur fraîchement authentifié sous la main (ex: juste après
   signInWithPassword(), qui vient LUI-MÊME de valider la session).
   Sans paramètre, comportement inchangé pour tous les autres appels
   (restoreSession, etc.) : revalidation en direct, nécessaire quand on
   ne sait pas encore avec certitude si une session existe. */
async function findMyRestaurantId(p_knownUserId){
  let user;
  if(p_knownUserId){
    user = {id: p_knownUserId};
  } else {
    const { data: userData } = await supabaseClient.auth.getUser();
    user = userData ? userData.user : null;
    if(user) currentUser = user;
  }
  if(!user) return null;
  const [{data:owned}, {data:staffRow}] = await Promise.all([
    supabaseClient.from('restaurants').select('id').eq('owner_id', user.id).limit(1).maybeSingle(),
    supabaseClient.from('staff').select('restaurant_id').eq('user_id', user.id).eq('status','Actif').limit(1).maybeSingle(),
  ]);
  if(owned) return owned.id;
  return staffRow ? staffRow.restaurant_id : null;
}


/* ---------------- MULTI-RESTAURANT + CHECKLIST ---------------- */
async function loadAccessibleRestaurants(userId=currentUser?.id){
  accessibleRestaurants=[];
  if(!userId) return [];
  const [ownedRes,staffRes]=await Promise.all([
    supabaseClient.from('restaurants').select('id,name,slug,plan,subscription_status,owner_id,created_at').eq('owner_id',userId).order('created_at',{ascending:true}),
    supabaseClient.from('staff').select('restaurant_id').eq('user_id',userId).eq('status','Actif')
  ]);
  if(ownedRes?.error) throw ownedRes.error;
  if(staffRes?.error) throw staffRes.error;
  const rows=[],seen=new Set();
  (ownedRes?.data||[]).forEach(r=>{if(!r?.id||seen.has(r.id))return;seen.add(r.id);rows.push({...r,access_kind:'owner'});});
  const ids=[...new Set((staffRes?.data||[]).map(x=>x?.restaurant_id).filter(Boolean))].filter(x=>!seen.has(x));
  if(ids.length){
    const {data,error}=await supabaseClient.from('restaurants').select('id,name,slug,plan,subscription_status,owner_id,created_at').in('id',ids);
    if(error) throw error;
    (data||[]).forEach(r=>{if(!r?.id||seen.has(r.id))return;seen.add(r.id);rows.push({...r,access_kind:'staff'});});
  }
  accessibleRestaurants=rows;
  return rows;
}
function restaurantSetupMetaFromSocial(){
  const raw=RESTAURANT.social && typeof RESTAURANT.social==='object' ? RESTAURANT.social.__teranga_setup : null;
  let localClosed=false;
  try{ localClosed=!!RESTAURANT.id && localStorage.getItem('tg_setup_closed_'+String(RESTAURANT.id))==='1'; }catch(e){}
  if(!raw||typeof raw!=='object') return {version:1,eligible:false,closed:localClosed,completed:false,hoursConfigured:false,deliveryConfigured:false};
  return {version:1,eligible:!!raw.eligible,closed:!!raw.closed||localClosed,completed:!!raw.completed,hoursConfigured:!!raw.hoursConfigured,deliveryConfigured:!!raw.deliveryConfigured};
}
function syncRestaurantSetupMetaToSocial(){
  RESTAURANT.social=RESTAURANT.social&&typeof RESTAURANT.social==='object'?RESTAURANT.social:defaultSocial();
  RESTAURANT.social.__teranga_setup={version:1,eligible:!!restaurantSetupMeta.eligible,closed:!!restaurantSetupMeta.closed,completed:!!restaurantSetupMeta.completed,hoursConfigured:!!restaurantSetupMeta.hoursConfigured,deliveryConfigured:!!restaurantSetupMeta.deliveryConfigured};
}
async function persistRestaurantSetupMeta(patch={}){
  if(!RESTAURANT.id) return false;
  restaurantSetupMeta={...restaurantSetupMeta,...patch,version:1};
  syncRestaurantSetupMetaToSocial();
  return await persistRestaurant();
}
function restaurantSetupStatuses(){
  const name=String(RESTAURANT.name||'').trim();
  return {
    restaurant:true,
    info:!!(name && !/^mon restaurant$/i.test(name) && !/^votre restaurant$/i.test(name) && String(RESTAURANT.type||'').trim() && String(RESTAURANT.city||'').trim() && String(RESTAURANT.phone||'').replace(/\D/g,'').length>=6 && String(RESTAURANT.address||'').trim()),
    logoCover:!!(RESTAURANT.logoDataUrl&&RESTAURANT.coverDataUrl),
    products:Array.isArray(PRODUCTS)&&PRODUCTS.length>0,
    whatsapp:RESTAURANT.orderNotificationChannel==='whatsapp'&&Array.isArray(RESTAURANT.orderNotificationWhatsappRecipients)&&RESTAURANT.orderNotificationWhatsappRecipients.length>0,
    hours:!!restaurantSetupMeta.hoursConfigured,
    delivery:!!restaurantSetupMeta.deliveryConfigured,
  };
}
function restaurantSetupFirstPending(){const s=restaurantSetupStatuses();if(!s.info)return 2;if(!s.logoCover)return 3;if(!s.products)return 4;if(!s.whatsapp)return 5;if(!s.hours)return 6;if(!s.delivery)return 7;return 0;}
function restaurantSetupChecklistHtml(){
  if(!RESTAURANT.id||realAccessKind!=='owner'||!restaurantSetupMeta.eligible||restaurantSetupMeta.closed||restaurantSetupMeta.completed)return '';
  const s=restaurantSetupStatuses();
  if(Object.values(s).every(Boolean)){ if(!restaurantSetupMeta.completed){restaurantSetupMeta.completed=true;syncRestaurantSetupMetaToSocial();void persistRestaurant();} return ''; }
  const steps=[
    [1,'restaurant','Créer mon restaurant'],[2,'info','Informations du restaurant'],[3,'logoCover','Ajouter mon logo et ma couverture'],[4,'products','Ajouter mes premiers produits'],[5,'whatsapp','Ajouter le numéro WhatsApp qui reçoit les commandes'],[6,'hours','Ajouter mes horaires'],[7,'delivery','Configurer mes livraisons']
  ];
  return `<section class="tr-setup-card" aria-labelledby="trSetupTitle"><div class="tr-setup-head"><div><p class="tr-setup-eyebrow">Configuration initiale</p><h2 id="trSetupTitle" class="font-display">👋 Bienvenue</h2><p class="tr-setup-subtitle">Configurez votre restaurant étape par étape. L'état affiché vient de vos données enregistrées.</p></div><button type="button" class="tr-setup-close" aria-label="Fermer la configuration" title="Fermer la configuration" onclick="closeRestaurantSetupChecklist()">×</button></div><div class="tr-setup-steps">${steps.map(([n,key,label])=>`<button type="button" class="tr-setup-step ${s[key]?'done':''}" onclick="openRestaurantSetupStep(${n})"><span class="tr-setup-step-icon">${s[key]?ic('check',14,{stroke:'var(--forest)'}):'○'}</span><span class="tr-setup-step-label"><strong>${n}. ${label}</strong>${s[key]?'<span>Terminé</span>':''}</span></button>`).join('')}</div><div class="tr-setup-footer"><button type="button" class="btn btn-secondary btn-sm" onclick="continueRestaurantSetup()">Continuer la configuration</button><span class="tr-setup-hint">7 étapes · aucune étape de publication ni de paiement.</span></div></section>`;
}
async function closeRestaurantSetupChecklist(){
  if(!RESTAURANT.id||realAccessKind!=='owner')return;
  restaurantSetupMeta.closed=true;
  syncRestaurantSetupMetaToSocial();
  try{ localStorage.setItem('tg_setup_closed_'+String(RESTAURANT.id),'1'); }catch(e){}
  renderDashSection(state.dashSection);
  clearTimeout(restaurantSaveTimer);
  restaurantSavePending=false;
  try{
    if(restaurantSaveInFlight){ try{ await restaurantSaveInFlight; }catch(e){} }
    let saved=false;
    for(let attempt=0;attempt<3&&!saved;attempt++){
      const {error}=await supabaseClient
        .from('restaurants')
        .update({social:RESTAURANT.social})
        .eq('id',RESTAURANT.id);
      saved=!error;
      if(!saved) await new Promise(r=>setTimeout(r,250*(attempt+1)));
    }
    if(!saved) throw new Error('La fermeture du panneau n’a pas pu être synchronisée.');
  }catch(e){
    console.error('TerangaResto — fermeture configuration:',e);
  }
  toast('Configuration masquée pour ce restaurant.');
}
function continueRestaurantSetup(){const n=restaurantSetupFirstPending();if(n)openRestaurantSetupStep(n);}
function openRestaurantSetupStep(n){
  n=Number(n);
  if(n===2){settingsTab='Général';setDashSection('settings');setTimeout(()=>document.getElementById('setName')?.focus(),80);return;}
  if(n===3){settingsTab='Général';setDashSection('settings');setTimeout(()=>document.getElementById('setLogoCard')?.scrollIntoView({behavior:'smooth',block:'center'}),100);return;}
  if(n===4){setDashSection('products');setTimeout(()=>openProductForm(),120);return;}
  if(n===5){settingsTab='Général';setDashSection('settings');setTimeout(()=>document.getElementById('orderNotificationSettingsCard')?.scrollIntoView({behavior:'smooth',block:'center'}),100);return;}
  if(n===6){settingsTab='Horaires & IA';setDashSection('settings');setTimeout(()=>document.getElementById('settingsBody')?.scrollIntoView({behavior:'smooth',block:'center'}),100);return;}
  if(n===7){settingsTab='Livraison';setDashSection('settings');setTimeout(()=>document.getElementById('settingsBody')?.scrollIntoView({behavior:'smooth',block:'center'}),100);return;}
  setDashSection('overview');
}
function restaurantSettingsSwitcherHtml(){
  if(accessibleRestaurants.length<2)return '';
  return `<div class="tr-restaurant-list-card"><p class="tr-restaurant-list-title">Mes restaurants</p><p class="tr-restaurant-list-sub">Sélectionnez le restaurant actif.</p><div class="tr-restaurant-settings-list">${accessibleRestaurants.map(r=>`<button type="button" class="tr-restaurant-row ${String(r.id)===String(activeRestaurantId)?'active':''}" onclick="switchActiveRestaurant('${escapeAttr(r.id)}')"><span style="min-width:0;display:flex;align-items:center;gap:7px;">${String(r.id)===String(activeRestaurantId)?ic('check',14,{stroke:'var(--forest)'}):'<span style="width:14px"></span>'}<span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${escapeHtml(r.name||'Restaurant')}</span></span><span style="font-size:10.5px;color:var(--ink-faint);">${r.access_kind==='staff'?'Équipe':'Propriétaire'}</span></button>`).join('')}</div></div>`;
}
function renderRestaurantSwitcher(){
  const host=document.getElementById('restaurantSwitcherHost');if(!host)return;
  if(!accessibleRestaurants.length){host.innerHTML='';return;}
  host.innerHTML=`<div class="tr-restaurant-switcher">${accessibleRestaurants.length>1?`<label class="sr-only" for="trActiveRestaurantSelect">Restaurant actif</label><select id="trActiveRestaurantSelect" onchange="switchActiveRestaurant(this.value)" aria-label="Restaurant actif">${accessibleRestaurants.map(r=>`<option value="${escapeAttr(r.id)}" ${String(r.id)===String(activeRestaurantId)?'selected':''}>${escapeHtml(r.name||'Restaurant')}</option>`).join('')}</select>`:`<span class="tr-single-restaurant">${escapeHtml(RESTAURANT.name||accessibleRestaurants[0]?.name||'Restaurant')}</span>`}</div>`;
  hydrateIcons(host);
}
async function switchActiveRestaurant(rid,section=null){
  const target=accessibleRestaurants.find(r=>String(r.id)===String(rid));if(!target){toast('Restaurant inaccessible.');return false;}
  activeRestaurantId=String(rid);
  if(currentUser?.id && !(typeof TR_ASSISTANCE!=='undefined' && TR_ASSISTANCE)){try{localStorage.setItem('tg_last_restaurant_'+String(currentUser.id),String(rid));}catch(e){}}
  if(typeof trAssistanceEtat!=='undefined') trAssistanceEtat=null;
  const dc=document.getElementById('dashContent');if(dc)dc.innerHTML=`<div class="empty-state" style="max-width:460px;margin:40px auto;text-align:center;">${ic('loader',28,{className:'spin',stroke:'var(--amber-deep)'})}<h2 class="font-display" style="font-size:18px;margin-top:14px;">Chargement du restaurant…</h2><p style="font-size:13px;color:var(--ink-soft);margin-top:6px;">Les données sont en cours de chargement.</p></div>`;
  PRODUCTS.length=0;DEMO_ORDERS.length=0;staffState.length=0;REVIEWS.length=0;catsState={};catsHomeVisible={};
  let access=null, ok=false;
  try{
    // Vérifier d'abord le droit réel lié à la session courante, puis seulement
    // charger les données du restaurant. La liste du navigateur n'est pas une autorisation.
    access=await resolveRealAccess(rid,currentUser?.id||null);
    if(access) ok=await loadRestaurantCore(rid,true,true);
  }catch(e){ console.error('Changement de restaurant refusé/échoué :',e?.message||e); }
  if(String(activeRestaurantId)!==String(rid)) return false;
  if(window.__trPublicNavigationChosenDuringSessionCheck){
    activeRestaurantId=null;viewerIsStaff=false;
    if(dc)dc.replaceChildren();
    return false;
  }
  if(!ok||!access){
    activeRestaurantId=null;viewerIsStaff=false;
    PRODUCTS.length=0;DEMO_ORDERS.length=0;staffState.length=0;REVIEWS.length=0;catsState={};catsHomeVisible={};
    if(dc) dc.replaceChildren();
    if(currentUser?.id){try{localStorage.removeItem('tg_last_restaurant_'+String(currentUser.id));}catch(_e){}}
    setView('landing');
    toast('Accès refusé ou données indisponibles. Reconnectez-vous ou choisissez un restaurant autorisé.');
    return false;
  }
  viewerIsStaff=true;setView('dashboard');renderRestaurantSwitcher();setDashSection(section||'overview');
  void loadRestaurantCatalogSecondaryData(rid);void loadRestaurantSecondaryData(rid);return true;
}
async function completeSignupAfterAuth(){
  if(signupRestaurantCreationInFlight)return false;
  signupRestaurantCreationInFlight=true;
  try{
    const {data:userData,error:userError}=await supabaseClient.auth.getUser();const user=userData?.user;
    if(userError||!user){toast('Session invalide — reconnectez-vous puis réessayez.');return false;}
    currentUser=user;
    const rows=await loadAccessibleRestaurants(user.id);
    if(rows.length){
      const last=(()=>{try{return localStorage.getItem('tg_last_restaurant_'+String(user.id));}catch(e){return null;}})();
      const target=rows.find(r=>String(r.id)===String(last))||rows.find(r=>r.access_kind==='owner')||rows[0];
      await switchActiveRestaurant(target.id,'overview');clearPendingOnboarding();return true;
    }
    Object.assign(obState,{step:0,accountName:obState.accountName||user.user_metadata?.name||'',accountEmail:(user.email||'').toLowerCase(),accountPassword:'',restoName:'Mon restaurant',restoType:'Cuisine sénégalaise',city:'Dakar',phone:'',address:'',logoPhoto:null,coverPhoto:null,galleryPhotos:[],deliveryEnabled:true,plan:'free',billing:'monthly',paymentMethod:'',paying:false,emailConfirmationPending:false,pendingEmail:user.email||''});
    const row=await createRestaurantFromOnboarding();if(!row)return false;
    clearPendingOnboarding();activeRestaurantId=String(row.id);try{localStorage.setItem('tg_last_restaurant_'+String(user.id),String(row.id));}catch(e){}
    const [ok,access]=await Promise.all([loadRestaurantCore(row.id,true,true),resolveRealAccess(row.id,user.id)]);
    if(!ok||!access){toast('Le restaurant a été créé mais son accès n’a pas pu être confirmé.');return false;}
    viewerIsStaff=true;hideRestoSplash();hideAuthCheckSplash();closeLogin();setView('dashboard');setDashSection('overview');renderRestaurantSwitcher();void loadRestaurantCatalogSecondaryData(row.id);void loadRestaurantSecondaryData(row.id);toast(ic('checkCircle',15)+' Compte confirmé — votre restaurant est prêt.',true);return true;
  }finally{signupRestaurantCreationInFlight=false;}
}