/* TerangaResto — 02-session-donnees (niveau commun). Extrait de index.html (a816971), ordre d'origine conservé. */

/* ============================================================
   SUPABASE — état d'authentification + chargement des données
   ============================================================
   Principe : on garde EXACTEMENT les mêmes variables globales que la
   démo d'origine (RESTAURANT, catsState, PRODUCTS, DEMO_ORDERS,
   staffState, state.plan, state.toggles) — tout le reste du fichier
   (rendu, formulaires, calculs d'analyses/comptabilité) continue de
   fonctionner sans modification. Ces fonctions se contentent de les
   remplir depuis Supabase au lieu de tableaux vides, et de pousser
   chaque modification vers la base au moment où l'utilisateur agit.

   Hypothèse : ce fichier HTML sert UN SEUL restaurant à la fois (pas
   de routage multi-tenant par sous-domaine/slug dans l'URL). Le site
   public affiche donc le restaurant Supabase le plus récemment créé. */
let currentUser = null; // session Supabase courante, ou null si visiteur anonyme
let viewerIsStaff = false; // true si le visiteur actuel est propriétaire/personnel du restaurant chargé (autorise la prévisualisation même non publiée)
let accessibleRestaurants = [];
let activeRestaurantId = null;
let restaurantSetupMeta = {version:1,eligible:false,closed:false,completed:false,hoursConfigured:false,deliveryConfigured:false};
let signupRestaurantCreationInFlight = false;

/* ---------------- REALTIME — nouvelles commandes ----------------
   Un seul canal actif à la fois (on se désabonne de l'ancien avant
   d'en ouvrir un nouveau, pour ne jamais accumuler d'abonnements —
   sinon une même commande déclencherait plusieurs alertes identiques
   après plusieurs connexions/déconnexions dans la même page). */
let ordersRealtimeChannel = null;
/* Mêmes principes que les commandes en temps réel ci-dessus, appliqués
   aux avis : le personnel passe déjà la policy RLS reviews_staff_read
   (contrairement à un client anonyme sur son propre suivi de commande,
   qui n'y a pas droit — c'est pour ça que ce dernier utilise un
   sondage périodique plutôt que Realtime), donc Supabase Realtime
   fonctionne ici directement, sans contournement. */
let reviewsRealtimeChannel = null;

/* ---------------- SON — nouvelle commande ----------------
   Un AudioContext créé sans interaction préalable de la personne est
   généralement bloqué ("politique autoplay") par les navigateurs — on
   en crée donc UN SEUL, réutilisé à chaque alerte, et on le débloque
   dès la toute première interaction (clic/tap) sur la page. Si le
   navigateur bloque quand même l'audio, aucun son n'est simulé —
   l'erreur est simplement absorbée, jamais annoncée comme un succès. */
let sharedAudioCtx = null;
let audioUnlocked = false;
function unlockAudioOnce(){
  if(audioUnlocked) return;
  try{
    sharedAudioCtx = sharedAudioCtx || new (window.AudioContext||window.webkitAudioContext)();
    if(sharedAudioCtx.state === 'suspended') sharedAudioCtx.resume();
    audioUnlocked = true;
  }catch(e){ /* Web Audio indisponible dans ce navigateur */ }
}
document.addEventListener('click', unlockAudioOnce, {once:true});
document.addEventListener('touchstart', unlockAudioOnce, {once:true});

/* ---------------- SUIVI DE COMMANDE CLIENT ----------------
   localStorage sert UNIQUEMENT à retenir QUELLES commandes proposer
   dans "Suivre ma commande" sur CE navigateur — jamais comme source du
   statut réel, qui est toujours redemandé à Supabase via track_order()
   au moment d'ouvrir la fenêtre. Usage conforme : état pratique côté
   client, jamais une donnée métier stockée à la place de Supabase. */
const MY_ORDERS_KEY = 'tg_my_orders';
function orderItemsLabelHtml(items){
  return (Array.isArray(items)?items:[]).map(item=>{
    const pair=orderItemNameQty(item);
    return `${escapeHtml(pair[1])}× ${escapeHtml(pair[0])}`;
  }).join(', ');
}
document.addEventListener('click', event=>{
  const target=event.target instanceof Element ? event.target : null;
  if(!target) return;
  const category=target.closest('[data-set-active-category]');
  if(category){ event.preventDefault(); setActiveCategory(category.dataset.setActiveCategory||'all'); return; }
  const openProduct=target.closest('[data-open-product-id]');
  if(openProduct){ event.preventDefault(); openProductModal(openProduct.dataset.openProductId||''); return; }
  const quickAdd=target.closest('[data-quick-add-product-id]');
  if(quickAdd){ event.preventDefault(); quickAddToCart(quickAdd.dataset.quickAddProductId||''); return; }
  const qtyButton=target.closest('[data-cart-qty-key]');
  if(qtyButton){ event.preventDefault(); changeLineQty(qtyButton.dataset.cartQtyKey||'', Number(qtyButton.dataset.cartQtyDelta)||0); return; }
  const removeButton=target.closest('[data-cart-remove-key]');
  if(removeButton){ event.preventDefault(); removeLine(removeButton.dataset.cartRemoveKey||''); return; }
  const orderButton=target.closest('[data-open-order-number]');
  if(orderButton){ event.preventDefault(); openOrderDetailByNum(orderButton.dataset.openOrderNumber||''); return; }
  const track=target.closest('[data-track-order-num]');
  if(track){
    event.preventDefault();
    if(track.dataset.closeConfirmation==='1') document.getElementById('confirmationOverlay')?.classList.add('hidden');
    void openOrderTrackingDetail(track.dataset.trackOrderNum||'',track.dataset.trackOrderPhone||'');
    return;
  }
  const review=target.closest('[data-review-order-num]');
  if(review){
    event.preventDefault();
    if(review.dataset.closeConfirmation==='1') document.getElementById('confirmationOverlay')?.classList.add('hidden');
    if(review.dataset.closeReviewOrders==='1') closeReviewOrdersModal();
    void openReviewModal(review.dataset.reviewOrderNum||'');
    return;
  }
  const reviewFromList=target.closest('[data-review-close-order-num]');
  if(reviewFromList){
    event.preventDefault();
    closeReviewOrdersModal();
    void openReviewModal(reviewFromList.dataset.reviewCloseOrderNum||'');
  }
});
function getMyOrders(){
  if(!RESTAURANT.id) return [];
  try{
    const all = JSON.parse(localStorage.getItem(MY_ORDERS_KEY) || '{}');
    return all[RESTAURANT.id] || [];
  }catch(e){ return []; }
}
function rememberMyOrder(num, phone){
  if(!RESTAURANT.id || !num) return;
  try{
    const all = JSON.parse(localStorage.getItem(MY_ORDERS_KEY) || '{}');
    const list = all[RESTAURANT.id] || [];
    if(!list.some(o=>o.num===num)) list.unshift({num, phone: phone||''});
    all[RESTAURANT.id] = list.slice(0, 10); // garde les 10 dernières commandes sur ce restaurant
    localStorage.setItem(MY_ORDERS_KEY, JSON.stringify(all));
  }catch(e){ /* localStorage indisponible (navigation privée stricte...) — pas bloquant */ }
}
function syncRememberedMyOrderNumber(oldNum, newNum, phone){
  if(!RESTAURANT.id || !newNum) return;
  try{
    const all = JSON.parse(localStorage.getItem(MY_ORDERS_KEY) || '{}');
    const list = Array.isArray(all[RESTAURANT.id]) ? all[RESTAURANT.id] : [];
    const oldIndex = list.findIndex(o=>String(o.num)===String(oldNum));
    const newExists = list.some(o=>String(o.num)===String(newNum));
    if(oldIndex >= 0){
      if(newExists && String(list[oldIndex].num)!==String(newNum)) list.splice(oldIndex,1);
      else list[oldIndex] = {num:String(newNum), phone:phone||list[oldIndex].phone||''};
    }else if(!newExists){
      list.unshift({num:String(newNum), phone:phone||''});
    }
    all[RESTAURANT.id] = list.slice(0, 10);
    localStorage.setItem(MY_ORDERS_KEY, JSON.stringify(all));
  }catch(e){ /* localStorage indisponible — pas bloquant */ }
}
function renderTrackOrderButton(){
  const hasOrders = !viewerIsStaff && getMyOrders().length > 0;
  const btn = document.getElementById('trackOrderBtn');
  if(btn) btn.classList.toggle('hidden', !hasOrders);
}
async function openTrackOrderModal(){
  unsubscribeFromOrderTracking();
  const overlay = document.getElementById('trackOrderOverlay');
  overlay.classList.remove('hidden');
  const body = document.getElementById('trackOrderBody');
  const myOrders = getMyOrders();

  body.innerHTML = `<div class="text-center" style="padding:30px 0;">${ic('loader',26,{className:'spin', stroke:'var(--amber-deep)'})}</div>`;
  hydrateIcons(body);

  const results = await Promise.all(myOrders.map(async ref => {
    const {data, error} = await supabaseClient.rpc('track_order', {
      p_restaurant_id: RESTAURANT.id,
      p_num: ref.num,
      p_phone: ref.phone
    });
    return {ref, row: Array.isArray(data) ? data[0] : data, error};
  }));

  body.innerHTML = `
    <div class="grid order-action-tabs" style="grid-template-columns:1fr 1fr;gap:10px;margin-bottom:16px;">
      <button type="button" class="btn" style="background:var(--amber);color:#fff;min-height:52px;">
        ${ic('receipt',18)} <span style="margin-left:6px;">Suivi commande</span>
      </button>
      <button type="button" class="btn btn-outline" style="min-height:52px;" onclick="closeTrackOrderModal();openReviewOrdersModal();">
        ${ic('star',18)} <span style="margin-left:6px;">Avis client</span>
      </button>
    </div>
    <div style="padding:2px 0 8px;">
      <p style="font-size:12.5px;color:var(--ink-soft);text-align:center;margin-bottom:14px;">
        Retrouvez toutes vos commandes. Ouvrez une commande pour suivre son état.
      </p>
    </div>
    ${results.map(({ref,row}) => {
      if(!row) return `<div class="card" style="padding:14px;margin-bottom:10px;">
        <p style="font-size:13px;color:var(--ink-faint);">Commande #${escapeHtml(ref.num)} — introuvable.</p>
      </div>`;
      const itemsLabel = orderItemsLabelHtml(row.items);
      return `<button type="button" data-track-order-num="${escapeAttr(row.num)}" data-track-order-phone="${escapeAttr(ref.phone)}"
        class="card" style="padding:14px;margin-bottom:10px;text-align:left;width:100%;display:block;cursor:pointer;">
        <div class="flex items-center justify-between" style="margin-bottom:6px;">
          <span class="font-tabular font-display" style="font-size:15px;">#${escapeHtml(row.num)}</span>
          <span class="pill ${toneClass(ORDER_STATUS_TONE[row.status])}">${escapeHtml(ORDER_STATUS_LABELS[row.status]||row.status||'')}</span>
        </div>
        <p style="font-size:12px;color:var(--ink-faint);">${itemsLabel}</p>
        <div class="flex justify-between" style="margin-top:8px;font-size:13px;font-weight:600;">
          <span>Total</span><span class="font-tabular">${fmt(row.total)}</span>
        </div>
        <div style="margin-top:10px;border-top:1px solid var(--cream-line);padding-top:9px;text-align:center;font-size:12.5px;font-weight:600;color:var(--amber-deep);">
          Voir les détails ${ic('arrowRight',13)}
        </div>
      </button>`;
    }).join('') || `<p style="text-align:center;color:var(--ink-faint);font-size:13px;padding:20px 0;">Aucune commande à afficher.</p>`
  }`;
  hydrateIcons(body);
}
function closeTrackOrderModal(){ document.getElementById('trackOrderOverlay').classList.add('hidden'); unsubscribeFromOrderTracking(); }

/* Suivi d'UNE commande précise — barre de progression visuelle basée
   uniquement sur le vrai statut Supabase (jamais un statut fictif). Se
   met à jour automatiquement via Realtime quand le restaurateur change
   le statut depuis son tableau de bord — pas besoin d'actualiser. */
/* Icône + titre + courte description par étape — matches exactement
   les statuts déjà utilisés dans orders.status, aucun statut nouveau
   ou incompatible introduit. */
const STEP_INFO = {
  new:        {icon:'bag',         label:'Commande reçue', desc:'Votre commande a été reçue par le restaurant.'},
  preparing:  {icon:'flame',       label:'En préparation', desc:'Votre restaurant prépare votre commande.'},
  ready:      {icon:'package',     label:'Prête',          desc:'Votre commande est prête.'},
  delivering: {icon:'bike',        label:'En livraison',   desc:'Votre commande est en route.'},
  completed:  {icon:'checkCircle', label:'Terminée',       desc:'Votre commande est terminée.'},
};
async function openOrderTrackingDetail(num, phone){
  const overlay = document.getElementById('trackOrderOverlay');
  overlay.classList.remove('hidden');
  const body = document.getElementById('trackOrderBody');
  body.innerHTML = `<div class="text-center" style="padding:30px 0;">${ic('loader',26,{className:'spin', stroke:'var(--amber-deep)'})}</div>`;
  hydrateIcons(body);
  rememberMyOrder(num, phone);
  const {data, error} = await supabaseClient.rpc('track_order', {p_restaurant_id: RESTAURANT.id, p_num: num, p_phone: phone});
  const row = Array.isArray(data) ? data[0] : data;
  if(!row){
    body.innerHTML = `<p style="text-align:center;color:var(--ink-faint);font-size:13px;padding:20px 0;">Commande introuvable.</p>
      <button class="btn btn-outline w-full" style="margin-top:14px;" onclick="openTrackOrderModal()">${ic('arrowLeft',14)} Toutes mes commandes</button>`;
    hydrateIcons(body);
    return;
  }
  renderOrderTrackingDetail(row, phone);
  subscribeToOrderTracking(num, phone);
  renderTrackOrderButton();
}
function renderOrderTrackingDetail(row, phone){
  const body = document.getElementById('trackOrderBody');
  const delivery = isDeliveryOrder(row.type);
  const steps = ['new','preparing','ready','delivering','completed'].filter(s => s!=='delivering' || delivery);
  const currentIdx = steps.indexOf(row.status);
  const itemsLabel = (row.items||[]).map(orderItemNameQty);
  body.innerHTML = `
    <div class="grid order-action-tabs" style="grid-template-columns:1fr 1fr;gap:10px;margin-bottom:16px;">
      <button class="btn" style="background:var(--amber);color:#fff;min-height:52px;" data-track-order-num="${escapeAttr(row.num)}" data-track-order-phone="${escapeAttr(phone||'')}"
        >${ic('receipt',18)} <span style="margin-left:6px;">Suivi commande</span>
      </button>
      <button class="btn btn-outline" style="min-height:52px;" data-review-order-num="${escapeAttr(row.num)}">
        ${ic('star',18)} <span style="margin-left:6px;">Avis client</span>
      </button>
    </div>
    <div class="text-center" style="margin-bottom:18px;">
      <p class="font-tabular font-display" style="font-size:22px;">#${escapeHtml(row.num)}</p>
      <p class="resto-name" style="font-size:12.5px;color:var(--ink-faint);margin-top:2px;">${escapeHtml(RESTO_NAME)}</p>
    </div>
    ${row.status==='cancelled' ? `<div class="card" style="padding:14px;text-align:center;background:rgba(200,60,40,.06);margin-bottom:14px;">${ic('x',22,{stroke:'var(--terracotta)'})}<p style="font-size:13px;color:var(--terracotta);margin-top:6px;">Cette commande a été annulée.</p></div>` : `
    <!-- Progression VERTICALE : icône + titre + description par étape,
         ligne de connexion, étape actuelle mise en valeur — jamais un
         simple texte. -->
    <div style="margin-bottom:22px;">
      ${steps.map((s,i)=>{
        const info = STEP_INFO[s];
        const done = i < currentIdx, active = i === currentIdx, upcoming = i > currentIdx;
        return `<div style="display:flex;gap:14px;">
          <div style="display:flex;flex-direction:column;align-items:center;">
            <div style="width:36px;height:36px;border-radius:999px;display:flex;align-items:center;justify-content:center;flex-shrink:0;transition:all .3s ease;background:${done||active?'var(--amber)':'var(--cream-line)'};color:${done||active?'#fff':'var(--ink-faint)'};${active?'box-shadow:0 0 0 5px rgba(232,135,30,.18);transform:scale(1.06);':''}">
              ${done ? ic('check',16) : ic(info.icon,16)}
            </div>
            ${i<steps.length-1?`<div style="width:2px;flex:1;min-height:26px;background:${done?'var(--amber)':'var(--cream-line)'};margin:2px 0;transition:background .3s ease;"></div>`:''}
          </div>
          <div style="padding-bottom:22px;">
            <p style="font-size:13.5px;font-weight:${active?'700':'600'};color:${upcoming?'var(--ink-faint)':'var(--ink)'};">${info.label}</p>
            ${active ? `<p style="font-size:11.5px;color:var(--ink-soft);margin-top:2px;">${info.desc}</p>` : ''}
            ${active ? `<span class="pill pill-amber" style="margin-top:5px;font-size:10px;">Étape actuelle</span>` : ''}
          </div>
        </div>`;
      }).join('')}
    </div>`}
    <div class="card" style="padding:14px;margin-bottom:12px;">
      <p style="font-size:11px;font-weight:700;text-transform:uppercase;color:var(--ink-faint);margin-bottom:8px;">Votre commande</p>
      ${itemsLabel.map(([n,q])=>`<p style="font-size:13px;color:var(--ink-soft);padding:3px 0;">${escapeHtml(q)}× ${escapeHtml(n)}</p>`).join('')}
      <div class="flex justify-between" style="border-top:1px solid var(--cream-line);margin-top:8px;padding-top:8px;font-size:13.5px;font-weight:600;"><span>Total</span><span class="font-tabular">${fmt(row.total)}</span></div>
      ${delivery && row.address ? `<div style="border-top:1px solid var(--cream-line);margin-top:8px;padding-top:8px;display:flex;align-items:flex-start;gap:7px;"><span style="flex-shrink:0;margin-top:1px;">${ic('home',13,{stroke:'var(--ink-faint)'})}</span><span style="font-size:12.5px;color:var(--ink-soft);">${escapeHtml(row.address)}</span></div>` : ''}
    </div>
    <div style="margin-top:12px;">
      <button class="btn btn-outline w-full" onclick="openTrackOrderModal()">${ic('arrowLeft',14)} Toutes mes commandes</button>
    </div>`;
  hydrateIcons(body);
}
// REMPLACE une tentative initiale par Supabase Realtime : postgres_changes
// respecte les policies RLS de SELECT pour décider ce qu'une connexion
// peut recevoir, et orders_staff_read réserve la lecture de `orders`
// au propriétaire/personnel — un client anonyme ne recevrait donc
// JAMAIS ces événements, même avec un filtre correct. Plutôt que de
// laisser un "suivi en temps réel" qui semble actif mais ne se
// déclenche jamais, on interroge simplement track_order() (RPC qui,
// elle, autorise volontairement cet accès étroit) à intervalle
// régulier tant que la fenêtre de suivi reste ouverte.
let trackingPollTimer = null;
function subscribeToOrderTracking(num, phone){
  unsubscribeFromOrderTracking();
  trackingPollTimer = setInterval(async () => {
    if(!RESTAURANT.id) return;
    const {data} = await supabaseClient.rpc('track_order', {p_restaurant_id: RESTAURANT.id, p_num: num, p_phone: phone});
    const row = Array.isArray(data) ? data[0] : data;
    if(row) renderOrderTrackingDetail(row, phone);
  }, 8000);
}
function unsubscribeFromOrderTracking(){
  if(trackingPollTimer){ clearInterval(trackingPollTimer); trackingPollTimer = null; }
}

/* ---------------- AVIS CLIENT ---------------- */
async function openReviewOrdersModal(){
  unsubscribeFromOrderTracking();
  const overlay = document.getElementById('reviewOrdersOverlay');
  const body = document.getElementById('reviewOrdersBody');
  if(!overlay || !body) return;
  overlay.classList.remove('hidden');
  const myOrders = getMyOrders();
  body.innerHTML = myOrders.length
    ? `<div class="text-center" style="padding:24px 0;">${ic('loader',26,{className:'spin', stroke:'var(--amber-deep)'})}</div>`
    : `<p style="text-align:center;color:var(--ink-faint);font-size:13px;padding:20px 0;">Aucune commande à afficher.</p>`;
  hydrateIcons(body);
  if(!myOrders.length) return;

  const results = await Promise.all(myOrders.map(async ref => {
    const {data, error} = await supabaseClient.rpc('track_order', {p_restaurant_id: RESTAURANT.id, p_num: ref.num, p_phone: ref.phone});
    return {ref, row:Array.isArray(data) ? data[0] : data, error};
  }));

  body.innerHTML = `
    <div class="grid order-action-tabs" style="grid-template-columns:1fr 1fr;gap:10px;margin-bottom:16px;">
      <button type="button" class="btn btn-outline" style="min-height:52px;" onclick="closeReviewOrdersModal();openTrackOrderModal();">
        ${ic('receipt',18)} <span style="margin-left:6px;">Suivi commande</span>
      </button>
      <button type="button" class="btn" style="background:var(--amber);color:#fff;min-height:52px;">
        ${ic('star',18)} <span style="margin-left:6px;">Avis client</span>
      </button>
    </div>
    <p style="font-size:12.5px;color:var(--ink-soft);margin-bottom:12px;text-align:center;">Sélectionnez la commande sur laquelle vous souhaitez laisser un avis.</p>` +
    results.map(({ref,row})=>{
      if(!row) return `<div class="card" style="padding:14px;margin-bottom:10px;"><p style="font-size:13px;color:var(--ink-faint);">Commande #${escapeHtml(ref.num)} — introuvable.</p></div>`;
      const itemsLabel=orderItemsLabelHtml(row.items);
      return `<button type="button" data-review-close-order-num="${escapeAttr(row.num)}" class="card" style="padding:14px;margin-bottom:10px;text-align:left;width:100%;display:block;">
        <div class="flex items-center justify-between" style="margin-bottom:6px;">
          <span class="font-tabular font-display" style="font-size:15px;">#${escapeHtml(row.num)}</span>
          <span class="pill ${toneClass(ORDER_STATUS_TONE[row.status])}">${escapeHtml(ORDER_STATUS_LABELS[row.status]||row.status||'')}</span>
        </div>
        <p style="font-size:12px;color:var(--ink-faint);">${itemsLabel}</p>
        <div class="flex justify-between" style="margin-top:8px;font-size:13px;font-weight:600;"><span>Total</span><span class="font-tabular">${fmt(row.total)}</span></div>
      </button>`;
    }).join('');
  hydrateIcons(body);
}
function closeReviewOrdersModal(){ document.getElementById('reviewOrdersOverlay')?.classList.add('hidden'); }
let reviewRating = 0;
let reviewOrderNum = null;
function openReviewModal(orderNum){
  reviewRating = 0;
  reviewOrderNum = orderNum || null;
  document.getElementById('reviewOverlay').classList.remove('hidden');
  renderReviewModal();
}
function closeReviewModal(){ document.getElementById('reviewOverlay').classList.add('hidden'); }
function setReviewRating(n){ reviewRating = n; renderReviewModal(); }
function renderReviewModal(){
  document.getElementById('reviewBody').innerHTML = `
    <p style="font-size:12.5px;color:var(--ink-soft);margin-bottom:14px;text-align:center;">Comment était votre expérience chez <span class="resto-name">${escapeHtml(RESTO_NAME)}</span> ?</p>
    <div class="flex items-center justify-center gap-2" style="margin-bottom:18px;">
      ${[1,2,3,4,5].map(n=>`<button onclick="setReviewRating(${n})" style="padding:2px;">${ic('star',30,{fill: n<=reviewRating?'var(--amber)':'none', stroke: n<=reviewRating?'var(--amber)':'var(--cream-line)'})}</button>`).join('')}
    </div>
    <textarea class="field-input" id="reviewComment" rows="3" placeholder="Écrivez votre avis…" style="margin-bottom:16px;"></textarea>
    <button class="btn btn-secondary btn-lg w-full" onclick="submitReview()">Envoyer mon avis</button>`;
  hydrateIcons(document.getElementById('reviewBody'));
}
async function submitReview(){
  if(reviewRating < 1 || reviewRating > 5){
    toast('Choisissez une note de 1 à 5 étoiles avant d\'envoyer.');
    return;
  }
  if(!RESTAURANT.id) return;
  const comment = (document.getElementById('reviewComment').value || '').trim();
  const btn = document.querySelector('#reviewBody .btn-secondary');
  if(btn){ btn.disabled = true; btn.textContent = 'Envoi…'; }

  let orderId = null;
  if(reviewOrderNum){
    const found = DEMO_ORDERS.find(o=>o.num===reviewOrderNum);
    if(found) orderId = found.id;
  }

  const { error } = await supabaseClient.from('reviews').insert({
    restaurant_id: RESTAURANT.id,
    order_id: orderId,
    client: state.checkout.firstName ? `${state.checkout.firstName} ${state.checkout.lastName||''}`.trim() : null,
    rating: reviewRating,
    comment: comment || null,
    is_published: false,
  });

  if(error){
    toast("Votre avis n'a pas pu être enregistré : " + supabaseErrorFr(error,'Réessayez dans quelques instants.'));
    if(btn){ btn.disabled = false; btn.textContent = 'Envoyer mon avis'; }
    return;
  }

  document.getElementById('reviewBody').innerHTML = `
    <div class="text-center" style="padding:20px 0;">
      <div style="display:flex;justify-content:center;color:var(--forest);margin-bottom:10px;">${ic('checkCircle',36)}</div>
      <p class="font-display" style="font-size:17px;">Merci pour votre avis !</p>
    </div>`;
  hydrateIcons(document.getElementById('reviewBody'));
  setTimeout(closeReviewModal, 1800);
}
let notifPermissionAsked = false;

/* Sauvegarde l'intégralité de l'objet RESTAURANT (+ plan/moyens de
   paiement) courant dans Supabase. Appelée après chaque modification
   commise dans Paramètres (nom, horaires, livraison, réseaux sociaux,
   notifications, carte...). Échec silencieux avec toast — la personne
   ne perd jamais sa saisie locale même si le réseau flanche. */
let restaurantSaveInFlight = null;
let restaurantSavePending = false;
let restaurantSaveTimer = null;

let publishActionInFlight = false;

/* Charge un restaurant précis par son identifiant public (slug) —
   c'est le lien que chaque restaurant partage à ses clients :
   https://votre-site.vercel.app/?resto=SLUG-DU-RESTAURANT
   (En attendant un vrai sous-domaine slug.terangaresto.com, configurable
   séparément via une règle de rewrite Vercel — voir le résumé en fin
   de réponse — ce paramètre d'URL joue le même rôle dans un fichier
   HTML autonome.) */
/* Brouillon vs publié : tant que le restaurant n'a pas cliqué sur
   "Publier" dans Paramètres, sa boutique publique n'est pas visible
   pour un client — seul le propriétaire/personnel peut la prévisualiser
   (bouton "Voir mon site" dans le tableau de bord). Idem si l'essai
   gratuit ou l'abonnement est expiré/annulé : la boutique publique
   devient indisponible (mais reste visible en prévisualisation pour
   le propriétaire/personnel, et aucune donnée n'est supprimée). */
/* Reflet CÔTÉ CLIENT de is_restaurant_live() en base — DOIT rester
   strictement synchronisé avec cette fonction SQL, sinon le client peut
   croire la boutique accessible alors que Supabase refuse déjà les
   insertions (RLS) — c'est exactement le bug corrigé ici : un
   restaurant ayant choisi Starter/Premium mais pas encore payé a
   subscription_status='pending_payment', que isAccessBlocked() (qui ne
   testait que 'expired') laissait passer comme "accessible" côté
   client ; le client et le serveur doivent donc rester strictement alignés
   sur la même règle de période valide, y compris pour 'pending_payment'. */
function isRestaurantLiveClientSide(){
  if(!RESTAURANT.isPublished) return false;
  const status = computeEffectiveSubscriptionStatus();
  if(status === 'trialing') return !RESTAURANT.trialEndsAt || Date.now() < RESTAURANT.trialEndsAt;
  if(status === 'active' || status === 'cancelled') return !RESTAURANT.currentPeriodEnd || Date.now() < RESTAURANT.currentPeriodEnd;
  if(status === 'pending_payment') return !RESTAURANT.currentPeriodEnd || Date.now() < RESTAURANT.currentPeriodEnd; // ne bloque pas la visibilité publique par lui-même ; les fonctions Premium restent verrouillées
  return false; // 'expired' ou tout autre état réellement non public : indisponible
}
function isStorefrontGated(){
  if(!RESTAURANT.created || viewerIsStaff) return false;
  return !isRestaurantLiveClientSide();
}
function renderStorefrontGateOverlay(){
  const container = document.getElementById('view-storefront');
  if(!container) return;

  let overlay = document.getElementById('storefrontGateOverlay');
  if(isStorefrontGated()){
    if(!overlay){
      overlay = document.createElement('div');
      overlay.id = 'storefrontGateOverlay';
      overlay.style.cssText = [
        'position:fixed',
        'inset:0',
        'z-index:1200',
        'background:#ffffff',
        'display:flex',
        'align-items:center',
        'justify-content:center',
        'padding:28px 18px',
        'text-align:center',
        'box-sizing:border-box',
        'overflow:auto'
      ].join(';');
      container.appendChild(overlay);
    }

    const status = computeEffectiveSubscriptionStatus();
    const unpublished = !RESTAURANT.isPublished;

    if(status === 'load_error'){
      overlay.innerHTML = `
        <div style="width:min(100%,430px);padding:24px 18px;box-sizing:border-box;">
          <div style="width:76px;height:76px;margin:0 auto 26px;border-radius:50%;background:#FFF5EA;display:flex;align-items:center;justify-content:center;">
            ${ic('alertTriangle',34,{stroke:'var(--amber-deep)',strokeWidth:1.8})}
          </div>
          <h1 class="font-display" style="font-size:clamp(27px,7vw,40px);line-height:1.12;margin:0 0 18px;color:#172033;font-weight:800;">Impossible de charger ce restaurant.</h1>
          <div style="width:64px;height:3px;background:var(--amber-deep);margin:0 auto 26px;border-radius:99px;"></div>
          <p style="font-size:16px;line-height:1.65;color:#667085;margin:0 auto;max-width:380px;">Une erreur technique empêche actuellement la lecture de cette boutique. Réessayez dans un instant.</p>
          <div style="width:150px;height:1px;background:#E9E9E9;margin:30px auto 22px;"></div>
          <a href="https://www.terangaresto.com/" style="display:inline-flex;align-items:center;justify-content:center;gap:10px;padding:13px 21px;border:1.5px solid var(--amber-deep);border-radius:10px;background:#fff;color:var(--amber-deep);font-size:15px;font-weight:700;text-decoration:none;min-width:190px;box-sizing:border-box;">
            <span style="font-size:22px;line-height:1;">←</span> TERANGA RESTO
          </a>
        </div>`;
    } else if(unpublished){
      overlay.innerHTML = `
        <div style="width:min(100%,430px);padding:24px 18px;box-sizing:border-box;">
          <div style="width:76px;height:76px;margin:0 auto 26px;border-radius:50%;background:#FFF5EA;display:flex;align-items:center;justify-content:center;">
            ${ic('lock',34,{stroke:'var(--amber-deep)',strokeWidth:1.8})}
          </div>
          <h1 class="font-display" style="font-size:clamp(27px,7vw,40px);line-height:1.12;margin:0 0 18px;color:#172033;font-weight:800;">Cette boutique n'est pas encore disponible.</h1>
          <div style="width:64px;height:3px;background:var(--amber-deep);margin:0 auto 26px;border-radius:99px;"></div>
          <p style="font-size:16px;line-height:1.65;color:#667085;margin:0 auto;max-width:380px;">${escapeHtml(RESTO_NAME)} prépare encore son site. Revenez bientôt.</p>
          <div style="width:150px;height:1px;background:#E9E9E9;margin:30px auto 22px;"></div>
          <a href="https://www.terangaresto.com/" style="display:inline-flex;align-items:center;justify-content:center;gap:10px;padding:13px 21px;border:1.5px solid var(--amber-deep);border-radius:10px;background:#fff;color:var(--amber-deep);font-size:15px;font-weight:700;text-decoration:none;min-width:190px;box-sizing:border-box;">
            <span style="font-size:22px;line-height:1;">←</span> TERANGA RESTO
          </a>
        </div>`;
    } else if(status === 'unavailable'){
      overlay.innerHTML = `
        <div style="width:min(100%,430px);padding:24px 18px;box-sizing:border-box;">
          <div style="width:76px;height:76px;margin:0 auto 26px;border-radius:50%;background:#FFF5EA;display:flex;align-items:center;justify-content:center;">
            ${ic('lock',34,{stroke:'var(--amber-deep)',strokeWidth:1.8})}
          </div>
          <h1 class="font-display" style="font-size:clamp(27px,7vw,40px);line-height:1.12;margin:0 0 18px;color:#172033;font-weight:800;">Le site web n'est pas disponible pour l'instant.</h1>
          <div style="width:64px;height:3px;background:var(--amber-deep);margin:0 auto 26px;border-radius:99px;"></div>
          <p style="font-size:16px;line-height:1.65;color:#667085;margin:0 auto;max-width:380px;">Ce restaurant n'est pas accessible publiquement pour le moment.</p>
          <div style="width:150px;height:1px;background:#E9E9E9;margin:30px auto 22px;"></div>
          <a href="https://www.terangaresto.com/" style="display:inline-flex;align-items:center;justify-content:center;gap:10px;padding:13px 21px;border:1.5px solid var(--amber-deep);border-radius:10px;background:#fff;color:var(--amber-deep);font-size:15px;font-weight:700;text-decoration:none;min-width:190px;box-sizing:border-box;">
            <span style="font-size:22px;line-height:1;">←</span> TERANGA RESTO
          </a>
        </div>`;
    } else {
      overlay.innerHTML = `
        <div style="width:min(100%,430px);padding:24px 18px;box-sizing:border-box;">
          <div style="width:76px;height:76px;margin:0 auto 26px;border-radius:50%;background:#FFF5EA;display:flex;align-items:center;justify-content:center;">
            ${ic('lock',34,{stroke:'var(--amber-deep)',strokeWidth:1.8})}
          </div>
          <h1 class="font-display" style="font-size:clamp(27px,7vw,40px);line-height:1.12;margin:0 0 18px;color:#172033;font-weight:800;">Abonnement expiré</h1>
          <div style="width:64px;height:3px;background:var(--amber-deep);margin:0 auto 26px;border-radius:99px;"></div>
          <p style="font-size:16px;line-height:1.65;color:#667085;margin:0 auto;max-width:380px;">Le site de ce restaurant est actuellement indisponible.</p>
          <div style="margin:24px auto 0;max-width:380px;padding:16px 18px;border-radius:16px;background:#FFF8EF;border:1px solid #F0DEC5;text-align:left;">
            <div style="font-weight:800;color:#4A2A1D;font-size:14px;">Toutes les données sont conservées</div>
            <div style="margin-top:6px;font-size:13px;line-height:1.55;color:#7A665B;">Les produits, menus, commandes et informations du restaurant restent en sécurité. Pour réactiver le site, le propriétaire doit renouveler son abonnement.</div>
          </div>
          <div style="width:150px;height:1px;background:#E9E9E9;margin:30px auto 22px;"></div>
          <a href="https://www.terangaresto.com/" style="display:inline-flex;align-items:center;justify-content:center;gap:10px;padding:13px 21px;border:1.5px solid var(--amber-deep);border-radius:10px;background:#fff;color:var(--amber-deep);font-size:15px;font-weight:700;text-decoration:none;min-width:190px;box-sizing:border-box;">
            <span style="font-size:22px;line-height:1;">←</span> TERANGA RESTO
          </a>
        </div>`;
    }
    hydrateIcons(overlay);
  } else if(overlay){
    overlay.remove();
  }
}



/* ---------------- CHARGEMENT PUBLIC ULTRA-RAPIDE ----------------
   Le visiteur public n'a pas besoin des images pour entrer dans la boutique.
   On charge d'abord uniquement les données nécessaires au premier affichage,
   puis les images (logo/couverture/photos produits) en arrière-plan.
   Le chemin propriétaire/dashboard reste inchangé. */
let publicRealtimeChannel = null;
let publicRealtimeRefreshTimer = null;
let publicRealtimeRestaurantId = null;

function unsubscribePublicRealtime(){
  if(publicRealtimeRefreshTimer){ clearTimeout(publicRealtimeRefreshTimer); publicRealtimeRefreshTimer=null; }
  if(publicRealtimeChannel){ supabaseClient.removeChannel(publicRealtimeChannel); publicRealtimeChannel=null; }
  publicRealtimeRestaurantId = null;
}
function schedulePublicRealtimeRefresh(restaurantId){
  if(!restaurantId || state.view!=='storefront') return;
  clearTimeout(publicRealtimeRefreshTimer);
  publicRealtimeRefreshTimer=setTimeout(async()=>{
    publicRealtimeRefreshTimer=null;
    if(state.view!=='storefront' || publicRealtimeRestaurantId!==restaurantId) return;
    const ok=await loadRestaurantPublicFast(restaurantId,true);
    if(ok){
      renderStorefrontHero();
      renderProductSections();
      updateFloatingCartButton();
      renderStorefrontGateOverlay();
      renderTrackOrderButton();
    }
  },120);
}
function subscribeToPublicRealtime(restaurantId){
  if(publicRealtimeChannel && publicRealtimeRestaurantId===restaurantId) return;
  unsubscribePublicRealtime();
  publicRealtimeRestaurantId=restaurantId;
  publicRealtimeChannel=supabaseClient
    .channel('public-storefront-'+restaurantId)
    .on('postgres_changes',{event:'*',schema:'public',table:'restaurants',filter:`id=eq.${restaurantId}`},()=>schedulePublicRealtimeRefresh(restaurantId))
    .on('postgres_changes',{event:'*',schema:'public',table:'categories',filter:`restaurant_id=eq.${restaurantId}`},()=>schedulePublicRealtimeRefresh(restaurantId))
    .on('postgres_changes',{event:'*',schema:'public',table:'products',filter:`restaurant_id=eq.${restaurantId}`},()=>schedulePublicRealtimeRefresh(restaurantId))
    .subscribe();
}

/* Les e-mails de réception d'un restaurant ne sont demandés qu'avec une session connectée :
   un visiteur anonyme n'en a pas besoin (les notifications partent côté serveur), ce qui permet
   de retirer ces colonnes au rôle anon (prototypes/supabase-corrections/01-colonnes-publiques.sql). */
async function publicRestaurantPrivateColumns(){
  try{
    const {data} = await supabaseClient.auth.getSession();
    if(data && data.session) return 'order_notification_email,order_notification_email_verified,order_notification_email_pending,';
  }catch(e){}
  return '';
}

async function preloadRestaurantPublicBySlug(slug){
  const clean = slugify(slug);
  if(!clean) return {clean,found:false};

  const restaurantResult = await awaitPublicStorefrontQuery(supabaseClient.from('restaurants').select(
    'id,created_at,name,slug,type,primary_color,secondary_color,text_color,' +
    'address,city,phone,hours,delivery,social,show_map,maps_link,' +
    'notifications_enabled,' + (await publicRestaurantPrivateColumns()) + 'order_notification_channel,is_published,hero_title,hero_subtitle,logo_data_url,cover_data_url,' +
    'subscription_status,billing_cycle,trial_ends_at,current_period_end,last_renewed_at,' +
    'plan,payment_toggles'
  ).eq('slug', clean).maybeSingle());

  if(restaurantResult.error || !restaurantResult.data){
    return {clean,found:false,error:restaurantResult.error||null};
  }

  const restaurantId = restaurantResult.data.id;
  const reviewsPromise = supabaseClient.from('reviews').select('*').eq('restaurant_id', restaurantId).eq('is_published', true).order('created_at', {ascending:false});
  const [categoriesResult, productsResult] = await Promise.all([
    awaitPublicStorefrontQuery(supabaseClient.from('categories').select(
      'key,label,visible_on_home,sort_order'
    ).eq('restaurant_id', restaurantId).order('sort_order')),
    awaitPublicStorefrontQuery(supabaseClient.from('products').select(
      'id,name,desc,price,cat,prep,active,available,variants,variants_required,stock,threshold'
    ).eq('restaurant_id', restaurantId).order('created_at'))
  ]);
  const categoryCoverPhotosPromise = loadPublicCategoryCoverPhotos(restaurantId, categoriesResult.data || [], productsResult.data || []);

  return {
    clean,
    found:true,
    restaurantId,
    restaurantResult,
    categoriesResult,
    productsResult,
    categoryCoverPhotosPromise,
    reviewsPromise
  };
}

async function loadRestaurantPublicReviewsSecondaryData(restaurantId, reviewsPromise=null){
  try{
    const reviewsResult = reviewsPromise
      ? await reviewsPromise
      : await supabaseClient.from('reviews').select('*').eq('restaurant_id', restaurantId).eq('is_published', true).order('created_at', {ascending:false});
    if(String(RESTAURANT.id||'') !== String(restaurantId||'')) return;
    REVIEWS = Array.isArray(reviewsResult?.data) ? reviewsResult.data : [];
    publicReviewsExpanded = false;
    if(state.view==='storefront') renderPublicReviews();
  }catch(e){
    console.warn('Chargement différé des avis publics:',e);
  }
}

async function loadRestaurantPublicFast(restaurantId, skipRealtimeSubscribe=false, preloaded=null){
  let restaurantResult;
  let categoriesResult;
  let productsResult;
  let categoryCoverPhotos = [];
  let categoryCoverPhotosPromise = null;

  if(preloaded){
    restaurantResult = preloaded.restaurantResult;
    categoriesResult = preloaded.categoriesResult;
    productsResult = preloaded.productsResult;
    categoryCoverPhotos = Array.isArray(preloaded.categoryCoverPhotos) ? preloaded.categoryCoverPhotos : [];
    categoryCoverPhotosPromise = preloaded.categoryCoverPhotosPromise || null;
  }else{
    [restaurantResult, categoriesResult, productsResult] = await Promise.all([
    awaitPublicStorefrontQuery(supabaseClient.from('restaurants').select(
      'id,created_at,name,slug,type,primary_color,secondary_color,text_color,' +
      'address,city,phone,hours,delivery,social,show_map,maps_link,' +
      'notifications_enabled,' + (await publicRestaurantPrivateColumns()) + 'order_notification_channel,is_published,hero_title,hero_subtitle,logo_data_url,cover_data_url,' +
      'subscription_status,billing_cycle,trial_ends_at,current_period_end,last_renewed_at,' +
      'plan,payment_toggles'
    ).eq('id', restaurantId).single()),
    awaitPublicStorefrontQuery(supabaseClient.from('categories').select(
      'key,label,visible_on_home,sort_order'
    ).eq('restaurant_id', restaurantId).order('sort_order')),
    awaitPublicStorefrontQuery(supabaseClient.from('products').select(
      'id,name,desc,price,cat,prep,active,available,variants,variants_required,stock,threshold'
    ).eq('restaurant_id', restaurantId).order('created_at'))
  ]);
    categoryCoverPhotosPromise = loadPublicCategoryCoverPhotos(restaurantId, categoriesResult.data || [], productsResult.data || []);
  }

  if(restaurantResult.error || categoriesResult.error || productsResult.error || !restaurantResult.data){
    markPublicLoadError('', restaurantId);
    console.error('Chargement public du restaurant:', restaurantResult.error || categoriesResult.error || productsResult.error);
    return true;
  }

  const r = restaurantResult.data;
  const cats = categoriesResult.data;
  const prods = productsResult.data;

  RESTAURANT.id = r.id;
  RESTAURANT.created = true;
  RESTAURANT.createdAt = new Date(r.created_at).getTime();
  RESTAURANT.name = r.name; RESTAURANT.slug = r.slug; RESTAURANT.type = r.type;
  // Le logo et la couverture font partie des données critiques du premier affichage :
  // ils sont chargés avec le restaurant, pas dans le chargement secondaire.
  RESTAURANT.logoDataUrl = r.logo_data_url || '';
  RESTAURANT.coverDataUrl = r.cover_data_url || '';
  RESTAURANT.primary = r.primary_color; RESTAURANT.secondary = r.secondary_color; RESTAURANT.textColor = r.text_color;
  RESTAURANT.address = r.address; RESTAURANT.city = r.city; RESTAURANT.phone = r.phone;
  RESTAURANT.hours = (r.hours && r.hours.length) ? r.hours : defaultHours();
  RESTAURANT.delivery = (r.delivery && Object.keys(r.delivery).length) ? r.delivery : defaultDelivery();
  if(!Array.isArray(RESTAURANT.delivery.zones) || RESTAURANT.delivery.zones.length===0){
    RESTAURANT.delivery.zones=[{id:'zone-general',name:'Zone générale',fee:Number(RESTAURANT.delivery.fee)||1000,enabled:true}];
  }
  RESTAURANT.social = cleanSlugRedirects((r.social && Object.keys(r.social).length) ? r.social : defaultSocial());
  RESTAURANT.social.galleryPhotos = Array.isArray(RESTAURANT.social.galleryPhotos) ? RESTAURANT.social.galleryPhotos.filter(Boolean).slice(0,3) : [];
  RESTAURANT.galleryPhotos = RESTAURANT.social.galleryPhotos.slice();
  RESTAURANT.showMap = r.show_map; RESTAURANT.mapsLink = r.maps_link;
  RESTAURANT.notificationsEnabled = r.notifications_enabled;
  // Colonnes privées : présentes seulement pour une session connectée (voir publicRestaurantPrivateColumns).
  if('order_notification_email' in r) RESTAURANT.orderNotificationEmail = r.order_notification_email || '';
  if('order_notification_email_verified' in r) RESTAURANT.orderNotificationEmailVerified = !!r.order_notification_email_verified;
  if('order_notification_email_pending' in r) RESTAURANT.orderNotificationEmailPending = r.order_notification_email_pending || '';
  // Choix enregistré par la base, sans valeur supposée : null = aucun canal activé par le restaurant
  // (l'e-mail est désactivé par défaut et chaque restaurant décide lui-même de l'activer).
  RESTAURANT.orderNotificationChannel = r.order_notification_channel === 'whatsapp' ? 'whatsapp' : r.order_notification_channel === 'email' ? 'email' : null;
  RESTAURANT.isPublished = !!r.is_published;
  RESTAURANT.heroTitle = r.hero_title || '';
  RESTAURANT.heroSubtitle = r.hero_subtitle || '';
  RESTAURANT.subscriptionStatus = r.subscription_status || 'trialing';
  RESTAURANT.billingCycle = r.billing_cycle || 'monthly';
  RESTAURANT.trialEndsAt = r.trial_ends_at ? new Date(r.trial_ends_at).getTime() : null;
  RESTAURANT.currentPeriodEnd = r.current_period_end ? new Date(r.current_period_end).getTime() : null;
  RESTAURANT.lastRenewedAt = r.last_renewed_at ? new Date(r.last_renewed_at).getTime() : null;

  state.plan = r.plan || 'free';
  state.toggles = Object.assign(
    {wave:false,orange_money:false,cash:true,on_delivery:true,wave_link:'',orange_money_link:''},
    r.payment_toggles || {}
  );

  applyRestaurantName(r.name);
  applyThemeColors(r.primary_color, r.secondary_color, r.text_color);

  catsState = {};
  catsHomeVisible = {};
  (cats||[]).forEach(c => {
    catsState[c.key] = c.label;
    catsHomeVisible[c.key] = c.visible_on_home !== false;
  });

  PRODUCTS.length = 0;
  (prods||[]).forEach(p => {
    const productPhotos = normalizeProductPhotos(p.gallery_photos, p.photo);
    PRODUCTS.push({
      id:p.id, name:p.name, desc:p.desc, price:Number.isFinite(Number(p.price)) ? Math.round(Number(p.price)) : 0, cat:p.cat, prep:p.prep,
      active:p.active, available:p.available, photo:productPhotos[0]||'', photos:productPhotos, variants:p.variants||[],
      variantsRequired:!!p.variants_required, stock:p.stock, threshold:p.threshold
    });
  });

  variantsSelectedProduct = null;
  abonSelectedPlan = null;
  abonSelectedCycle = null;

  // Les photos de couverture sont secondaires : leur réponse ne bloque plus
  // le premier affichage. Elles sont appliquées si elles arrivent ensuite.
  if(categoryCoverPhotos.length)applyPublicProductPhotoRows(categoryCoverPhotos);
  const coverIds = categoryCoverPhotos.length ? categoryCoverPhotos.map(x => String(x.id)) : (categoryCoverPhotosPromise ? publicCategoryCoverProductIds(cats, prods) : []);
  if(categoryCoverPhotosPromise){
    Promise.resolve(categoryCoverPhotosPromise).then(async rows=>{
      if(String(RESTAURANT.id||'')!==String(restaurantId||''))return;
      if(Array.isArray(rows)&&rows.length)applyPublicProductPhotoRows(rows);
      if(rows===null && coverIds.length){
        // Échec du chargement des couvertures : rattrapage unique pour ces seuls produits.
        const {data,error} = await supabaseClient.from('products').select('id,photo,gallery_photos').in('id', coverIds);
        if(!error && String(RESTAURANT.id||'')===String(restaurantId||'')) applyPublicProductPhotoRows(data||[]);
      }
    }).catch(error=>console.warn('Chargement différé des photos de couverture:',error));
  }
  loadRestaurantPublicImagesFast(restaurantId, coverIds);
  loadRestaurantPublicReviewsSecondaryData(restaurantId, preloaded?.reviewsPromise || null);
  if(!skipRealtimeSubscribe) subscribeToPublicRealtime(restaurantId);
  return true;
}

let publicImageLoadGeneration = 0;

/* Identifiants des produits dont la photo sert de couverture de catégorie (même règle que
   loadPublicCategoryCoverPhotos) : connus dès le premier affichage, ils évitent que le
   chargement différé télécharge une seconde fois les mêmes photos. */
function publicCategoryCoverProductIds(cats, prods){
  const homeCats = new Set((cats||[]).filter(c => c && c.visible_on_home !== false).map(c => c.key).filter(Boolean));
  const seen = new Set(), ids = [];
  (prods||[]).forEach(p => {
    if(!p || !p.active || !p.id || !homeCats.has(p.cat) || seen.has(p.cat)) return;
    seen.add(p.cat); ids.push(String(p.id));
  });
  return ids;
}

async function loadPublicCategoryCoverPhotos(restaurantId, cats, prods){
  const homeCats = new Set((cats||[])
    .filter(c => c && c.visible_on_home !== false)
    .map(c => c.key)
    .filter(Boolean));
  if(!homeCats.size) return [];

  // `products` est déjà trié par created_at dans le chargement public.
  // On ne récupère ici que la première photo du premier produit actif
  // de chaque catégorie visible sur l'accueil — jamais toutes les photos.
  const firstProductByCat = new Map();
  (prods||[]).forEach(p => {
    if(!p || !p.active || !p.id || !homeCats.has(p.cat) || firstProductByCat.has(p.cat)) return;
    firstProductByCat.set(p.cat, p);
  });
  const ids = Array.from(firstProductByCat.values()).map(p => p.id);
  if(!ids.length) return [];

  try{
    const {data,error} = await supabaseClient
      .from('products')
      .select('id,photo,gallery_photos')
      .in('id', ids);
    if(error) return null;

    const rowsById = new Map((data||[]).map(row => [String(row.id), row]));
    return ids.map(id => {
      const row = rowsById.get(String(id));
      const photos = normalizeProductPhotos(row?.gallery_photos, row?.photo);
      const source = firstProductByCat.get((prods||[]).find(p => String(p.id)===String(id))?.cat);
      return row && photos.length
        ? {id:row.id,photo:photos[0],photos,cat:source?.cat||''}
        : null;
    }).filter(Boolean);
  }catch(e){
    return null;
  }
}

function applyPublicProductPhotoRows(photoRows){
  (photoRows||[]).forEach(row => {
    const p = PRODUCTS.find(item => String(item.id) === String(row?.id));
    if(!p) return;
    const photos = normalizeProductPhotos(row.gallery_photos, row.photo);
    if(!photos.length) return;
    p.photos = photos;
    p.photo = photos[0] || '';
    updatePublicProductPhotoDom(p);
  });
}

/* Vignette 640 px des images du compartiment restaurant-media (`…-v640.webp`, créée au téléversement
   et à la migration). Les cartes l'affichent ; si elle n'existe pas, l'image complète prend le relais. */
function trVignetteUrl(url){
  const u=String(url||'');
  return /\/storage\/v1\/object\/public\/restaurant-media\/[^?#]+\.webp$/i.test(u) && !/-v640\.webp$/i.test(u) ? u.replace(/\.webp$/i,'-v640.webp') : '';
}
function trImageVignetteAttrs(url){
  const full=safeImageSrc(url), v=trVignetteUrl(full);
  return v ? `src="${escapeAttr(v)}" data-pleine="${escapeAttr(full)}" onerror="this.onerror=null;this.src=this.dataset.pleine"` : `src="${escapeAttr(full)}"`;
}

function publicProductPhotoMarkup(p){
  return p.photo
    ? `<img ${trImageVignetteAttrs(p.photo)} alt="${escapeAttr(p.name)}" class="product-img" loading="lazy">`
    : `<div style="width:100%;height:100%;display:flex;align-items:center;justify-content:center;background:var(--light-bg);"><i class="fa-solid ${CAT_FA_ICON[p.cat]||'fa-utensils'}" style="font-size:2rem;color:var(--primary);"></i></div>`;
}

function updatePublicProductPhotoDom(p){
  if(state.view!=='storefront') return;
  const wrappers = document.querySelectorAll('.product-img-wrapper[data-public-product-id]');
  for(const wrapper of wrappers){
    if(String(wrapper.dataset.publicProductId) !== String(p.id)) continue;
    const badge = wrapper.querySelector('.badge')?.outerHTML || '';
    wrapper.innerHTML = publicProductPhotoMarkup(p) + badge;
    return;
  }
}

async function loadRestaurantPublicImagesFast(restaurantId, initialPhotoIds=[]){
  const generation = ++publicImageLoadGeneration;
  const skip = new Set((initialPhotoIds||[]).map(String));
  const queue = PRODUCTS
    .filter(p => p && p.active && p.id && !skip.has(String(p.id)))
    .map(p => String(p.id));

  // Lots de 12 : depuis la migration du 30/11, les photos sont des liens (quelques centaines d'octets),
  // plus du base64 ; moins de requêtes pour le même volume de données (lots de 2 auparavant).
  const LOT = 12;
  for(let offset=0; offset<queue.length; offset+=LOT){
    if(generation !== publicImageLoadGeneration) return;
    if(offset) await new Promise(resolve => requestAnimationFrame(resolve));
    if(generation !== publicImageLoadGeneration) return;
    const batchIds = queue.slice(offset, offset+LOT);
    try{
      const {data,error} = await supabaseClient
        .from('products')
        .select('id,photo,gallery_photos')
        .in('id', batchIds);
      if(generation !== publicImageLoadGeneration) return;
      if(!error) applyPublicProductPhotoRows(data||[]);
    }catch(e){
      if(generation !== publicImageLoadGeneration) return;
      console.warn('Chargement différé des images produits:', e);
    }
  }
}


/* Lien de restaurant qui ne correspond à rien de réel (mauvais slug,
   restaurant supprimé...). Remplace tout — y compris l'en-tête
   plateforme, comme sur le vrai site public — par un message honnête
   et propre, jamais la page d'accueil générale TerangaResto. */
function renderRestaurantNotFound(){
  document.body.classList.add('storefront-active'); // masque l'en-tête plateforme, même logique que le vrai site public
  document.title = 'Restaurant introuvable';
  let overlay = document.getElementById('restaurantNotFoundOverlay');
  if(!overlay){
    overlay = document.createElement('div');
    overlay.id = 'restaurantNotFoundOverlay';
    overlay.style.cssText = 'position:fixed;inset:0;z-index:1201;background:var(--cream);display:flex;align-items:center;justify-content:center;padding:24px;text-align:center;';
    document.body.appendChild(overlay);
  }
  overlay.innerHTML = `
    <div style="max-width:360px;">
      <div style="display:flex;justify-content:center;margin-bottom:14px;">${ic('search',34,{stroke:'var(--ink-faint)'})}</div>
      <h1 class="font-display" style="font-size:20px;margin-bottom:8px;">Restaurant introuvable</h1>
      <p style="font-size:13.5px;color:var(--ink-soft);">Ce lien ne correspond à aucun restaurant actuellement disponible. Vérifiez qu'il est correct, ou contactez directement le restaurant.</p>
    </div>`;
  hydrateIcons(overlay);
  // Évite qu'un titre, une description ou une canonique d'un autre site
  // restent présents lorsque cette SPA affiche une adresse introuvable.
  if(typeof updateRestaurantSeo === 'function') updateRestaurantSeo();
}

/* Empêche définitivement le bug "affiche le restaurant le plus
   récemment créé" : SANS lien direct (?resto=slug) ET sans compte
   connecté possédant un restaurant, la racine du site affiche la page
   TerangaResto générique (celle déjà codée en dur comme vue par
   défaut : "landing"), jamais les données d'un restaurant au hasard.
   Chaque restaurant n'est chargé que par son propre lien ou par la
   session de son propriétaire/personnel — jamais par défaut. */
/* ============================================================
   ADMINISTRATION PRIVÉE — interface isolée et fermée par défaut.
   Toutes les données globales viennent de l'Edge Function protégée
   admin-console-api. Aucune requête administrative directe du navigateur.
   ============================================================ */
const TR_ADMIN_SECTIONS = [
  {id:'overview', label:'Vue d’ensemble', icon:'dashboard', title:'Vue d’ensemble', subtitle:'Les indicateurs essentiels de la plateforme, calculés à partir des données enregistrées.'},
  {id:'frequentation', label:'Statistiques et fréquentation', icon:'chart', title:'Statistiques et fréquentation', subtitle:'Visites mesurées par Vercel Web Analytics (sans cookie) et inscriptions de la plateforme : filtres de période, comparaisons, répartition par page et par domaine, export CSV.'},
  {id:'restaurants', label:'Restaurants', icon:'store', title:'Restaurants', subtitle:'Recherche, filtres et consultation paginée des établissements enregistrés.'},
  {id:'subscriptions', label:'Abonnements', icon:'badge-check', title:'Abonnements', subtitle:'Offres, statuts, essais et échéances tels qu’enregistrés.'},
  {id:'payments', label:'Paiements', icon:'credit-card', title:'Paiements', subtitle:'Historique des transactions et montants confirmés, sans confondre attente et encaissement.'},
  {id:'orders', label:'Commandes', icon:'receipt', title:'Commandes', subtitle:'Consultation des commandes réellement disponibles dans les données administratives.'},
  {id:'domains', label:'Domaines personnalisés', icon:'globe', title:'Domaines personnalisés', subtitle:'Domaines enregistrés et états réellement consignés.'},
  {id:'channels', label:'Canaux de réception', icon:'inbox', title:'Canaux de réception', subtitle:'Canal choisi et coordonnées disponibles pour chaque restaurant.'},
  {id:'notifications', label:'Notifications', icon:'mail-check', title:'Notifications', subtitle:'Suivi des e-mails réellement envoyés par Resend (rappels, OTP, vérifications, notifications) et modèle graphique commun des e-mails automatiques.'},
  {id:'reminders', label:'Rappels d’abonnement', icon:'calendar-clock', title:'Rappels d’abonnement', subtitle:'Historique des rappels consignés, en lecture seule.'},
  {id:'campaigns', label:'Mail collectif', icon:'send', title:'Mail collectif', subtitle:'Préparation, sélection, contrôle de quota et suivi des campagnes Gmail.'},
  {id:'reports', label:'Rapports et statistiques', icon:'chart', title:'Rapports et statistiques', subtitle:'Synthèse structurée des indicateurs réellement disponibles.'},
  {id:'settings', label:'Sécurité et paramètres', icon:'shield-cog', title:'Sécurité et paramètres', subtitle:'Contrôles d’accès, connexion Gmail, journal administratif et personnalisation des modèles.'},
  {id:'theme-lab', label:'Laboratoire de thèmes', icon:'palette', title:'Laboratoire de thèmes', subtitle:'Création, tests, publication, boutique et suivi des thèmes des sites restaurants. Chaque action est vérifiée et journalisée par la base de données.'},
  {id:'sections', label:'Sections', icon:'layers', title:'Sections', subtitle:'Sections de code ou visuelles ajoutées aux sites restaurants : brouillon, publication, ciblage, emplacement et historique. Rien n’apparaît sur un site avant publication.'},
  {id:'control-center', label:'Centre de contrôle', icon:'dashboard', title:'Centre de contrôle', subtitle:'Indicateurs réels de la plateforme par période : restaurants, commandes, abonnements, paiements, présence et système. Une donnée non mesurée est signalée comme telle.'},
  {id:'advanced', label:'Paramètres avancés', icon:'sliders', title:'Paramètres avancés', subtitle:'Centre de contrôle de la plateforme : canaux, fonctionnalités, modèles d’e-mail, restaurants, assistance, journal et diagnostics. Chaque action est vérifiée et appliquée par la base de données.'},
  {id:'system-health', label:'Santé du système', icon:'heart-pulse', title:'Santé du système', subtitle:'Contrôles techniques ponctuels, sources mesurées et incidents; les services non vérifiés restent explicitement inconnus.'}
];
let trAdminSessionVerified = false;
const trAdminState = {section:'overview', period:'7d', from:'', to:'', createdFrom:'', createdTo:'', restaurantId:'', page:1, pageSize:20, search:'', plan:'', status:'', detailId:'', overview:null, list:null, identity:null};
function isAdminRouteRequested(){
  try{const u=new URL(location.href);return u.searchParams.get('admin')==='1'&&!u.searchParams.has('resto');}catch(_e){return false;}
}
function trAdminSetLoginMode(enabled){
  document.body.classList.toggle('admin-auth-flow',!!enabled);
  if(enabled){trAdminEnsureAdminPasswordEye();}else{trAdminRemoveAdminPasswordEye();}
}
function trAdminRemoveAdminPasswordEye(){
  document.querySelectorAll('.tr-admin-auth-password-eye').forEach(button=>button.remove());
  const input=document.getElementById('loginPassword');if(input){delete input.dataset.trAdminEyeReady;input.type='password';}
}
function trAdminEscape(value){return typeof escapeHtml==='function'?escapeHtml(value):String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}
function trAdminIcon(name){
  const shapes={
    dashboard:'<rect x="3" y="3" width="7" height="7" rx="1.4"/><rect x="14" y="3" width="7" height="5" rx="1.4"/><rect x="14" y="12" width="7" height="9" rx="1.4"/><rect x="3" y="13" width="7" height="8" rx="1.4"/>',
    store:'<path d="M3 10.5 5 4h14l2 6.5"/><path d="M4 10v10h16V10"/><path d="M9 20v-6h6v6"/><path d="M3 10.5c0 1.3 1 2.3 2.2 2.3S7.5 11.8 7.5 10.5c0 1.3 1 2.3 2.2 2.3s2.3-1 2.3-2.3c0 1.3 1 2.3 2.3 2.3s2.2-1 2.2-2.3c0 1.3 1 2.3 2.3 2.3S21 11.8 21 10.5"/>',
    'badge-check':'<path d="M12 3 14.4 4.4 17.2 4.2 18.5 6.7 21 8.2 20.4 11 21 13.8 18.5 15.3 17.2 17.8 14.4 17.6 12 19 9.6 17.6 6.8 17.8 5.5 15.3 3 13.8 3.6 11 3 8.2 5.5 6.7 6.8 4.2 9.6 4.4Z"/><path d="m8.5 11.5 2.2 2.2 4.8-5"/>',
    'credit-card':'<rect x="2.5" y="4.5" width="19" height="15" rx="2.2"/><path d="M2.5 9.5h19"/><path d="M6.5 15h4"/>',
    receipt:'<path d="M6 3.5h12v17l-3-1.7-3 1.7-3-1.7-3 1.7z"/><path d="M9 8h6M9 12h6M9 16h3"/>',
    globe:'<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18"/>',
    inbox:'<path d="M4 4h16l2 10v5H2v-5z"/><path d="M2.5 14h5l1.5 2h6l1.5-2h5"/>',
    bell:'<path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9"/><path d="M10 21h4"/>',
    'calendar-clock':'<rect x="3" y="4.5" width="13" height="16" rx="2"/><path d="M7 2.5v4M12 2.5v4M3 9h13"/><circle cx="17.5" cy="16.5" r="4"/><path d="M17.5 14.5v2.2l1.5 1"/>',
    send:'<path d="m22 2-7 20-4-9-9-4Z"/><path d="M22 2 11 13"/>',
    chart:'<path d="M3 3v18h18"/><path d="m7 14 4-4 3 3 6-7"/><path d="M17 6h3v3"/>',
    'shield-cog':'<path d="M12 3 20 6v5c0 5-3.2 8.2-8 10-4.8-1.8-8-5-8-10V6z"/><path d="m9.5 12 1.7 1.7 3.5-3.8"/>',
    sliders:'<path d="M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12M20 18h0"/><circle cx="16" cy="6" r="2"/><circle cx="10" cy="12" r="2"/><circle cx="18" cy="18" r="2"/>',
    'heart-pulse':'<path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1.1-1.1a5.5 5.5 0 0 0-7.8 7.8L12 21l8.8-8.6a5.5 5.5 0 0 0 0-7.8Z"/><path d="M3.5 12h4l2-3.5 3.1 7 2.2-4h5.7"/>',
    palette:'<path d="M12 3a9 9 0 1 0 0 18c1.1 0 1.7-.8 1.7-1.6 0-.9-.7-1.3-.7-2.2 0-.9.7-1.6 1.6-1.6H17a4 4 0 0 0 4-4C21 6.6 17 3 12 3Z"/><circle cx="7.5" cy="11" r="1.2"/><circle cx="10" cy="7" r="1.2"/><circle cx="14.5" cy="7" r="1.2"/>',
    star:'<path d="M12 2.8l2.75 5.6 6.15.9-4.45 4.33 1.05 6.12L12 16.86l-5.5 2.9 1.05-6.12L3.1 9.3l6.15-.9z"/>',
    'mail-check':'<path d="M13 18H4.5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h15a2 2 0 0 1 2 2v6.5"/><path d="m3 5.5 9 6.5 9-6.5"/><path d="m15.5 18.5 2.2 2.2 4.3-4.7"/>'
  };
  return `<svg class="tr-admin-svg-icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${shapes[name]||shapes.dashboard}</svg>`;
}
function trAdminRenderNav(){
  const el=document.getElementById('trAdminNav');if(!el)return;
  el.innerHTML=TR_ADMIN_SECTIONS.map(s=>{const active=trAdminState.section===s.id||(trAdminState.section==='detail'&&s.id==='restaurants');return `<button type="button" class="${active?'active':''}" aria-current="${active?'page':'false'}" onclick="trAdminOpenSection('${s.id}')"><span class="tr-admin-nav-icon">${trAdminIcon(s.icon)}</span><span class="tr-admin-nav-label">${trAdminEscape(s.label)}</span></button>`;}).join('');
}

async function restoreSession(){
  try{
    // PRIORITÉ 1 : domaine personnalisé actif.
    // Il représente toujours une visite publique du restaurant et passe
    // avant ?resto=, la session et le dashboard.
    const hostnameTarget = await resolvePublicRestaurantFromHostname();

    if(hostnameTarget?.customDomain){
      viewerIsStaff = false;
      hideAuthCheckSplash();

      if(hostnameTarget.error){
        markPublicLoadError(hostnameTarget.slug || '', hostnameTarget.restaurantId || '');
        setView('storefront');
        hideRestoSplash();
        return;
      }

      if(hostnameTarget.restaurantId){
        restoSplashProgress(45);

        const found = await loadRestaurantPublicFast(
          hostnameTarget.restaurantId
        );

        if(found){
          setView('storefront');
          hideRestoSplash();
          return;
        }
      }

      // Domaine personnalisé détecté mais introuvable, inactif ou en erreur :
      // jamais de fallback vers ?resto=, la session ou la landing générale.
      renderRestaurantNotFound();
      hideRestoSplash();
      return;
    }

    // ROUTE ADMIN PRIVÉE : seulement sur le domaine de la plateforme et sans ?resto=.
    // Les domaines personnalisés publics gardent la priorité définie plus haut.
    if(isAdminRouteRequested()){
      await initializeAdminConsole();
      return;
    }

    // PRIORITÉ 2 : ?resto=slug / sous-domaine TerangaResto.
    // Ce chemin public passe avant toute session déjà présente.
    const restoSlug = restaurantSlugFromLocation();
    const publicQrPreload = restoSlug
      ? ((typeof trThemeDemoDemande === 'function' && trThemeDemoDemande(restoSlug))
          ? Promise.resolve(trThemeDemoPrecharge())   // prévisualisation de thème avec données fictives
          : preloadRestaurantPublicBySlug(restoSlug))
      : null;

    if(restoSlug){
      restoSplashProgress(45);
      const preloaded = publicQrPreload ? await publicQrPreload : null;
      let found = false;

      if(preloaded?.error){
        markPublicLoadError(restoSlug);
        found = true;
      }else if(preloaded?.found){
        found = await loadRestaurantPublicFast(
          preloaded.restaurantId,
          false,
          preloaded
        );
      }else{
        found = await loadRestaurantBySlug(restoSlug);
      }

      viewerIsStaff = false;

      if(found){
        setView('storefront');
        hideRestoSplash();
        return;
      }

      renderRestaurantNotFound();
      hideRestoSplash();
      return;
    }

    // PRIORITÉ 3 : session TerangaResto / dashboard.
    const {data:{session}}=await supabaseClient.auth.getSession();
    currentUser=session ? session.user : null;
    if(trConsumePublicNavigationDuringSessionCheck())return;
    if(currentUser){
      const desiredSection=requestedDashSection()||'overview';
      viewerIsStaff=true;state.dashSection=desiredSection;
      try{
        // CENTRE D'ASSISTANCE : ?assistance=<demande acceptée> — la base décide (administrateur + accord valide).
        const assistanceId=trAssistanceDemandeeDansUrl();
        if(assistanceId){
          const ouvert=await trOuvrirAssistance(assistanceId,desiredSection);
          if(ouvert){hideAuthCheckSplash();hideRestoSplash();return;}
        }
        const rows=await loadAccessibleRestaurants(currentUser.id);
        if(trConsumePublicNavigationDuringSessionCheck())return;
        if(rows.length){
          let stored=null;try{stored=localStorage.getItem('tg_last_restaurant_'+String(currentUser.id));}catch(e){}
          const target=rows.find(r=>String(r.id)===String(stored))||rows.find(r=>r.access_kind==='owner')||rows[0];
          await switchActiveRestaurant(target.id,desiredSection);
          if(trConsumePublicNavigationDuringSessionCheck())return;
          hideAuthCheckSplash();hideRestoSplash();return;
        }
        const resumedPendingOnboarding=await tryResumePendingOnboarding();
        if(trConsumePublicNavigationDuringSessionCheck())return;
        if(resumedPendingOnboarding)return;
      }catch(e){
        console.error('Chargement des restaurants du compte:',e);
        if(trConsumePublicNavigationDuringSessionCheck())return;
      }
      viewerIsStaff=false;setView('landing');
    }else{hideAuthCheckSplash();}

    // Aucun restaurant ciblé et aucune session : comportement général actuel.
    const pendingOtp = loadPendingOnboarding();
    if(!currentUser && pendingOtp && pendingOtp.emailConfirmationPending && pendingOtp.pendingEmail){
      Object.assign(obState, pendingOtp);
      otpPendingEmail = pendingOtp.pendingEmail;
      otpPendingName = pendingOtp.accountName || '';
      otpPendingSource = 'onboarding';
      hideRestoSplash(); hideAuthCheckSplash();
      setView('onboarding');
      renderOnboardingOtpScreen();
      return;
    }

    const resumedPendingOnboarding=await tryResumePendingOnboarding();
    if(trConsumePublicNavigationDuringSessionCheck())return;
    if(resumedPendingOnboarding)return;

    try{ localStorage.removeItem('tg_returning_user'); }catch(e){}
    hideAuthCheckSplash();
    hideRestoSplash();
  }catch(e){
    console.error('Restauration session:', e);
    const requestedPublicView=window.__trPublicNavigationChosenDuringSessionCheck===true?window.__trPublicNavigationRequestedView:null;
    window.__trPublicNavigationChosenDuringSessionCheck=false;
    window.__trPublicNavigationRequestedView=null;
    currentUser = null;
    viewerIsStaff = false;
    try{ localStorage.removeItem('tg_returning_user'); }catch(_e){}
    // Pour une URL de boutique directe, une exception inattendue doit afficher
    // l'état technique prévu, pas révéler la page d'accueil comme faux succès.
    try{
      const failedPublicSlug=restaurantSlugFromLocation();
      if(failedPublicSlug || !isKnownPlatformHost(location.hostname)){
        markPublicLoadError(failedPublicSlug || '');
        setView('storefront');
      }else if(['landing','pricing','onboarding'].includes(requestedPublicView)&&typeof state!=='undefined'&&state.view!==requestedPublicView){
        setView(requestedPublicView);
      }
    }catch(publicError){console.error('Échec de récupération de la boutique:',publicError);}
    hideAuthCheckSplash();
    hideRestoSplash();
  }
}


/* ================= CENTRE D'ASSISTANCE — TERANGARESTO =================
   L'administrateur ouvre le VRAI gestionnaire d'un restaurant qui a accepté sa demande. Les droits ne viennent pas
   de ce code : les règles de la base (is_restaurant_staff / is_restaurant_admin / tr_restaurant_can) ne les donnent
   que pour CE restaurant, pendant la durée acceptée, et chaque écriture est contrôlée et journalisée. */
let TR_ASSISTANCE = null, trAssistanceMinuteur = null;
function trAssistanceDemandeeDansUrl(){
  try{ const v=new URLSearchParams(location.search).get('assistance'); return /^[0-9a-f-]{36}$/i.test(v||'') ? v : null; }catch(e){ return null; }
}
async function trOuvrirAssistance(id, section){
  const {data, error} = await supabaseClient.rpc('tr_assistance_session', {p_acces:id, p_journaliser:true});
  if(error || !data || !data.valide){
    toast(error ? (error.message||'Accès refusé.') : 'Cet accès d’assistance n’est pas (ou plus) autorisé par le restaurant.');
    return false;
  }
  TR_ASSISTANCE = {id, restaurantId:String(data.restaurant_id), nom:data.restaurant, perimetres:data.perimetres||[], expire:data.expire_le};
  accessibleRestaurants = [{id:data.restaurant_id, name:data.restaurant, access_kind:'assistance'}];
  const ok = await switchActiveRestaurant(data.restaurant_id, section||'overview');
  if(!ok){ TR_ASSISTANCE = null; return false; }
  trAfficherBandeauAssistance();
  clearInterval(trAssistanceMinuteur);
  trAssistanceMinuteur = setInterval(trVerifierAssistance, 60000);
  return true;
}
async function trVerifierAssistance(){
  if(!TR_ASSISTANCE) return;
  const {data} = await supabaseClient.rpc('tr_assistance_session', {p_acces:TR_ASSISTANCE.id, p_journaliser:false});
  if(!data || !data.valide) trQuitterAssistance('L’accès d’assistance a expiré ou a été révoqué par le restaurant.');
}
function trQuitterAssistance(message){
  clearInterval(trAssistanceMinuteur); TR_ASSISTANCE = null;
  const b=document.getElementById('trBandeauAssistance'); if(b) b.remove();
  if(message) alert(message);
  location.href = '/?admin=1';
}
function trAfficherBandeauAssistance(){
  if(!TR_ASSISTANCE) return;
  let b=document.getElementById('trBandeauAssistance');
  if(!b){ b=document.createElement('div'); b.id='trBandeauAssistance'; b.setAttribute('role','status'); document.body.prepend(b); }
  const fin = (()=>{ try{ return new Date(TR_ASSISTANCE.expire).toLocaleTimeString('fr-FR',{hour:'2-digit',minute:'2-digit'}); }catch(e){ return ''; } })();
  const lib = {catalogue:'catalogue', commandes:'commandes', parametres:'paramètres', personnel:'personnel', paiements:'paiements'};
  const perim = TR_ASSISTANCE.perimetres.length ? 'Modification : '+TR_ASSISTANCE.perimetres.map(p=>lib[p]||p).join(', ') : 'Lecture seule';
  b.style.cssText='position:fixed;top:0;left:0;right:0;z-index:99999;background:#9a5b12;color:#fff;font:600 13px/1.3 system-ui,sans-serif;padding:10px 14px;display:flex;gap:12px;align-items:center;justify-content:space-between;flex-wrap:wrap;';
  b.innerHTML = `<span>CENTRE D’ASSISTANCE — TERANGARESTO · ${escapeHtml(TR_ASSISTANCE.nom||'')} · ${escapeHtml(perim)} · jusqu’à ${escapeHtml(fin)}</span><button type="button" style="background:#fff;color:#9a5b12;border:0;border-radius:8px;padding:6px 12px;font-weight:700;cursor:pointer;" onclick="trQuitterAssistance()">Terminer l’assistance</button>`;
  // Le bandeau est fixe en haut : le menu latéral (lui aussi fixe) et la page commencent sous lui, quelle que
  // soit sa hauteur (il passe sur deux lignes sur mobile).
  if(!document.getElementById('trBandeauAssistanceStyle')){
    const st=document.createElement('style'); st.id='trBandeauAssistanceStyle';
    st.textContent='body.tr-assistance-actif{padding-top:var(--tr-bandeau-h,48px)!important}body.tr-assistance-actif #dashSidebar{top:var(--tr-bandeau-h,48px)!important;height:calc(100vh - var(--tr-bandeau-h,48px))!important;height:calc(100dvh - var(--tr-bandeau-h,48px))!important}';
    document.head.appendChild(st);
    window.addEventListener('resize', trAjusterBandeauAssistance);
  }
  document.body.classList.add('tr-assistance-actif');
  trAjusterBandeauAssistance();
}
function trAjusterBandeauAssistance(){
  const b=document.getElementById('trBandeauAssistance'); if(!b) return;
  document.documentElement.style.setProperty('--tr-bandeau-h', Math.ceil(b.getBoundingClientRect().height)+'px');
}
