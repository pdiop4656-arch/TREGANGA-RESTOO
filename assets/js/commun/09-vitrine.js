
/* ---------------- HERO / FOOTER — rendus depuis RESTAURANT (synchronisation réelle) ---------------- */
function trSeoSetMeta(name, content){
  const matching = Array.from(document.head.querySelectorAll('meta[name]'))
    .filter(tag => String(tag.getAttribute('name') || '').toLowerCase() === name.toLowerCase());
  let meta = matching.shift();
  matching.forEach(tag => tag.remove());
  if(!meta){
    meta = document.createElement('meta');
    meta.setAttribute('name', name);
    document.head.appendChild(meta);
  }
  meta.setAttribute('content', String(content || ''));
  return meta;
}

function trSeoSetCanonical(url){
  const matching = Array.from(document.head.querySelectorAll('link[rel]'))
    .filter(link => String(link.getAttribute('rel') || '').toLowerCase().split(/\s+/).includes('canonical'));
  let canonical = matching.shift();
  matching.forEach(link => link.remove());

  // Une page indisponible/introuvable ne doit pas canoniser vers l'accueil
  // ni vers un autre restaurant : on retire alors toute canonique existante.
  if(!url){
    if(canonical) canonical.remove();
    return;
  }
  if(!canonical){
    canonical = document.createElement('link');
    canonical.setAttribute('rel', 'canonical');
    document.head.appendChild(canonical);
  }
  canonical.setAttribute('href', url);
}

function trSeoRestaurantCanonical(){
  const hostname = String(location.hostname || '').toLowerCase().replace(/\.+$/,'');
  const isPlatformRoot = hostname === 'terangaresto.com' || hostname === 'www.terangaresto.com' || isVercelDeploymentHost(hostname);
  const slug = String(RESTAURANT?.slug || new URLSearchParams(location.search).get('resto') || '').trim();
  const customDomainStatus = String(RESTAURANT?.social?.custom_domain_status || '').trim().toLowerCase();
  const customDomain = String(RESTAURANT?.social?.custom_domain || '').trim();

  // Si le restaurant dispose d'un domaine personnalisé actif, celui-ci est
  // l'adresse publique de référence, quel que soit l'alias utilisé pour
  // ouvrir le même site (URL ?resto=slug, sous-domaine ou domaine personnalisé).
  // publicRestaurantUrl applique les règles de normalisation déjà utilisées
  // par l'application ; aucune marque ni aucun domaine n'est codé en dur.
  if(customDomainStatus === 'active' && customDomain && slug){
    return new URL('/', publicRestaurantUrl(slug)).href;
  }

  // Sur le domaine principal, ?resto=slug identifie le restaurant. En
  // l'absence de domaine personnalisé actif, on conserve ce sélecteur et
  // la destination officielle www existante.
  if(isPlatformRoot){
    const canonical = new URL(`${PRODUCTION_SITE_ORIGIN}/`);
    if(slug) canonical.searchParams.set('resto', slug);
    return canonical.href;
  }

  // Sous-domaine ou domaine personnalisé : canonique sur l'hôte demandé.
  return new URL('/', location.origin).href;
}

function trSeoSetHeadingTag(id, tagName){
  const current = document.getElementById(id);
  if(!current || current.tagName.toLowerCase() === tagName) return;
  const replacement = document.createElement(tagName);
  Array.from(current.attributes).forEach(attr => replacement.setAttribute(attr.name, attr.value));
  while(current.firstChild) replacement.appendChild(current.firstChild);
  current.replaceWith(replacement);
}
function trSeoSyncPrimaryHeading(view){
  const notFound = !!document.getElementById('restaurantNotFoundOverlay');
  const targetId = notFound ? null : ({
    landing:'trPlatformHeroTitle',
    pricing:'trPricingHeroTitle',
    storefront:'tgHeroTitle',
    'admin-console':'trAdminTitle'
  })[String(view || '')] || null;
  [
    ['trPlatformHeroTitle','trPlatformHeroTitle'],
    ['trPricingHeroTitle','trPricingHeroTitle'],
    ['tgHeroTitle','tgHeroTitle'],
    ['trAdminTitle','trAdminTitle']
  ].forEach(([id]) => trSeoSetHeadingTag(id, id === targetId ? 'h1' : 'h2'));
}

function updateRestaurantSeo(){
  const view = String(state?.view || 'landing');
  const notFound = !!document.getElementById('restaurantNotFoundOverlay');
  trSeoSyncPrimaryHeading(view);

  if(notFound){
    document.title = 'Restaurant introuvable — TerangaResto';
    trSeoSetMeta('description', 'Cette adresse ne correspond à aucun site de restaurant actuellement disponible. Vérifiez le lien ou contactez directement le restaurant.');
    trSeoSetMeta('robots', 'noindex,follow');
    trSeoSetCanonical(null);
    return;
  }

  if(view === 'storefront'){
    const hasRestaurantRecord = !!(RESTAURANT?.id && RESTAURANT?.created);
    let status = String(RESTAURANT?.subscriptionStatus || '').toLowerCase();
    let isPubliclyAvailable = false;
    if(hasRestaurantRecord){
      try{
        if(typeof computeEffectiveSubscriptionStatus === 'function'){
          status = String(computeEffectiveSubscriptionStatus() || status).toLowerCase();
        }
        isPubliclyAvailable = typeof isRestaurantLiveClientSide === 'function'
          ? !!isRestaurantLiveClientSide()
          : status !== 'expired' && status !== 'unavailable' && status !== 'load_error' && !!RESTAURANT?.isPublished;
      }catch(_seoAvailabilityError){
        isPubliclyAvailable = false;
      }
    }

    if(!isPubliclyAvailable){
      const configuredName = String(RESTAURANT?.name || RESTO_NAME || '').trim();
      const usableName = configuredName && !['ce restaurant','votre restaurant','terangaresto'].includes(configuredName.toLowerCase())
        ? configuredName
        : '';
      if(!hasRestaurantRecord || status === 'unavailable'){
        document.title = 'Restaurant introuvable — TerangaResto';
        trSeoSetMeta('description', 'Ce restaurant n’est pas actuellement accessible publiquement. Vérifiez l’adresse ou contactez directement le restaurant.');
      }else if(status === 'expired'){
        document.title = `${usableName || 'Restaurant'} — Abonnement expiré`;
        trSeoSetMeta('description', `Le site de ${usableName || 'ce restaurant'} est actuellement indisponible. Le restaurant doit réactiver son accès pour remettre son site en ligne.`);
      }else if(!RESTAURANT?.isPublished){
        document.title = `${usableName || 'Restaurant'} — Site non publié`;
        trSeoSetMeta('description', `Le site public de ${usableName || 'ce restaurant'} n’est pas encore disponible.`);
      }else{
        document.title = `${usableName || 'Restaurant'} — Site temporairement indisponible`;
        trSeoSetMeta('description', `Le site de ${usableName || 'ce restaurant'} ne peut pas être chargé pour le moment. Réessayez ultérieurement.`);
      }
      trSeoSetMeta('robots', 'noindex,follow');
      trSeoSetCanonical(null);
      return;
    }

    const restaurantName = String(RESTAURANT?.name || RESTO_NAME || 'Restaurant').trim();
    const restaurantCity = String(RESTAURANT?.city || '').trim();
    const configuredDescription = [
      RESTAURANT?.seoDescription,
      RESTAURANT?.seo_description,
      RESTAURANT?.description,
      RESTAURANT?.desc,
      RESTAURANT?.social?.seo_description,
      RESTAURANT?.social?.seoDescription,
      RESTAURANT?.social?.meta_description,
      RESTAURANT?.social?.metaDescription,
      RESTAURANT?.social?.description
    ].map(value => String(value || '').replace(/\s+/g,' ').trim())
      .find(value => value.length >= 20);
    const restaurantDescription = (configuredDescription ||
      `Découvrez le menu et les informations de ${restaurantName}${restaurantCity ? ` à ${restaurantCity}` : ''} sur le site du restaurant.`
    ).slice(0, 320);
    document.title = `${restaurantName} — Menu en ligne`;
    trSeoSetMeta('description', restaurantDescription);
    trSeoSetMeta('robots', 'index,follow');
    trSeoSetCanonical(trSeoRestaurantCanonical());
    return;
  }

  // Les vues privées et d'administration ne sont pas des pages publiques
  // et ne doivent jamais conserver la canonique du restaurant précédent.
  if(!['landing','pricing'].includes(view)){
    trSeoSetMeta('description', 'Espace de gestion TerangaResto.');
    trSeoSetMeta('robots', 'noindex,nofollow');
    trSeoSetCanonical(null);
    return;
  }

  if(view === 'pricing'){
    document.title = 'Tarifs TerangaResto — Offres pour restaurants';
    trSeoSetMeta('description', 'Consultez les offres TerangaResto et choisissez la formule adaptée à votre restaurant.');
  }else{
    document.title = 'TerangaResto | Plateforme web pour les restaurants en Afrique';
    trSeoSetMeta('description', 'TerangaResto aide les restaurateurs en Afrique à présenter leur établissement en ligne, créer leur site web, publier leurs menus et gérer leurs commandes depuis une seule plateforme.');
  }
  trSeoSetMeta('robots', 'index,follow');
  trSeoSetCanonical(`${PRODUCTION_SITE_ORIGIN}/`);
}

/* Barre du restaurateur sur SON site (jamais pour un client : même condition que le bouton « Tableau de bord »).
   « Retour à mon espace » et « Modifier mon site » (rouvre l'éditeur) ; dans l'application ou dans un nouvel onglet. */
function trProprioBarre(){
  let b=document.getElementById('trProprioBarre');
  const voir=!!viewerIsStaff && !(typeof trThemeParametresApercu==='function' && trThemeParametresApercu());
  if(!voir){ if(b) b.remove(); document.body.classList.remove('tr-proprio'); return; }
  document.body.classList.add('tr-proprio');
  if(b) return;
  if(!document.getElementById('trProprioStyle')){ const st=document.createElement('style'); st.id='trProprioStyle';
    st.textContent='#trProprioBarre{position:fixed;left:50%;bottom:14px;transform:translateX(-50%);z-index:1060;display:flex;gap:6px;padding:6px;border-radius:999px;background:rgba(28,22,18,.9);backdrop-filter:blur(8px);box-shadow:0 10px 30px rgba(0,0,0,.3);font:600 13px system-ui,sans-serif}#trProprioBarre button{border:0;border-radius:999px;padding:9px 14px;cursor:pointer;background:transparent;color:#fff;white-space:nowrap}#trProprioBarre button.principal{background:#e8871e}#trProprioBarre small{color:rgba(255,255,255,.6);align-self:center;padding:0 6px 0 10px;font-weight:500}body.tr-proprio #ownerBackBtn{display:none!important}body:not(.storefront-active) #trProprioBarre{display:none}@media(max-width:520px){#trProprioBarre small{display:none}#trProprioBarre button{padding:9px 11px;font-size:12px}}';
    document.head.appendChild(st); }
  b=document.createElement('div'); b.id='trProprioBarre'; b.setAttribute('role','toolbar'); b.setAttribute('aria-label','Outils du restaurateur (invisibles pour vos clients)');
  b.innerHTML='<small>Vous seul voyez cette barre</small><button type="button" data-a="espace">← Retour à mon espace</button><button type="button" class="principal" data-a="editer">✎ Modifier mon site</button>';
  b.addEventListener('click',e=>{ const x=e.target.closest('[data-a]'); if(!x) return;
    const dansApp=typeof setDashSection==='function' && !!document.getElementById('view-dashboard');
    if(x.dataset.a==='espace'){ if(dansApp) setView('dashboard'); else location.href='/?page=overview'; return; }
    if(dansApp && typeof trpOuvrir==='function'){ setView('dashboard'); setDashSection('themes'); setTimeout(()=>trpOuvrir(),60); }
    else location.href='/?page=themes&editer=1';
  });
  document.body.appendChild(b);
}

function renderStorefrontHero(){
  // Bouton "Tableau de bord" — UNIQUEMENT si le visiteur actuel est
  // réellement le propriétaire/personnel de CE restaurant (viewerIsStaff),
  // jamais simplement parce qu'un restaurant est chargé en mémoire — un
  // visiteur anonyme arrivant via le lien public/QR Code d'un restaurant
  // PUBLIÉ ne doit JAMAIS voir ce bouton, même si RESTAURANT.created
  // est vrai (ce qui est le cas pour n'importe quel restaurant chargé,
  // y compris pour un visiteur public — voir loadRestaurantIntoState).
  const ownerBtn = document.getElementById('ownerBackBtn');
  if(ownerBtn) ownerBtn.classList.toggle('hidden', !viewerIsStaff);
  trProprioBarre();
  // Réservation de table (vitrine native) : réglages publics lus une fois, boutons affichés si le restaurant l'accepte.
  if(typeof trResaMarquerBoutons==='function') trResaMarquerBoutons();
  if(typeof trResaConfigCharger==='function' && RESTAURANT && RESTAURANT.id) trResaConfigCharger(RESTAURANT.id);

  // Logo (header + menu mobile) — vrai logo du restaurateur, sinon une
  // icône générique. Nom du restaurant à côté, comme le thème d'origine.
  const logoHtml = (RESTAURANT.logoDataUrl
    ? `<div class="logo-icon" style="overflow:hidden;padding:0;"><img src="${escapeAttr(safeImageSrc(RESTAURANT.logoDataUrl))}" loading="eager" decoding="async" style="width:100%;height:100%;object-fit:cover;display:block;" onerror="this.style.display='none'"></div>`
    : `<div class="logo-icon"><i class="fa-solid fa-utensils"></i></div>`) + `<span class="resto-name"></span>`;
  document.getElementById('tgLogo').innerHTML = logoHtml;
  document.getElementById('tgMobileLogo').innerHTML = logoHtml;
  document.querySelectorAll('#view-storefront .resto-name').forEach(el=>el.textContent = RESTO_NAME);

  // Hero — une seule image par défaut (RESTAURANT.coverDataUrl), titre et
  // sous-titre personnalisables (RESTAURANT.heroTitle/heroSubtitle),
  // sinon un texte générique honnête plutôt qu'un faux storytelling.
  document.getElementById('tgHeroBg').style.backgroundImage = RESTAURANT.coverDataUrl
    ? `url('${safeCssUrl(RESTAURANT.coverDataUrl)}')` : `linear-gradient(135deg,#2b1810,#4a2c1a)`;
  document.getElementById('tgHeroTitle').textContent = RESTAURANT.heroTitle || `Bienvenue chez ${RESTO_NAME}`;
  document.getElementById('tgHeroSubtitle').textContent = RESTAURANT.heroSubtitle || `${RESTAURANT.type||'Cuisine locale'}${RESTAURANT.city?' · '+RESTAURANT.city:''}`;
  document.getElementById('tgMenuTitle').textContent = 'Le menu de ' + RESTO_NAME;

  // Galerie du restaurant — la couverture reste l'image principale ; les photos supplémentaires
  // sont affichées juste après sous forme de galerie horizontale légère.
  const galleryPhotos = Array.isArray(RESTAURANT.galleryPhotos) ? RESTAURANT.galleryPhotos.filter(Boolean).slice(0,3) : [];
  let gallerySection = document.getElementById('tgGallerySection');
  if(!gallerySection){
    const heroSection = document.getElementById('tgAccueil');
    gallerySection = document.createElement('section');
    gallerySection.id = 'tgGallerySection';
    gallerySection.className = 'menu-section';
    heroSection?.insertAdjacentElement('afterend', gallerySection);
  }
  if(gallerySection){
    if(galleryPhotos.length){
      gallerySection.style.display='';
      gallerySection.innerHTML = `<div class="container">
        <div class="section-title"><span>Découvrez le restaurant</span><h2>Quelques vues</h2></div>
        <div style="display:flex;gap:12px;overflow-x:auto;padding:2px 2px 10px;scroll-snap-type:x mandatory;">
          ${galleryPhotos.map((ph,i)=>`<a href="${safeImageSrc(ph)}" target="_blank" rel="noreferrer" style="display:block;flex:0 0 min(320px,82vw);aspect-ratio:1.6;overflow:hidden;border-radius:var(--radius-md);scroll-snap-align:start;border:1px solid var(--border);background:#fff;box-shadow:0 8px 24px rgba(0,0,0,.06);"><img src="${escapeAttr(safeImageSrc(ph))}" alt="Vue ${i+1} de ${escapeAttr(RESTAURANT.name)}" loading="lazy" style="width:100%;height:100%;object-fit:cover;display:block;"></a>`).join('')}
        </div>
      </div>`;
    }else{
      gallerySection.style.display='none';
      gallerySection.innerHTML='';
    }
  }

  // Catalogues affichés sur l'accueil — uniquement ceux que le
  // restaurateur a choisi de rendre visibles (catsHomeVisible), jamais
  // la totalité automatiquement (voir Catégories dans le tableau de
  // bord). Chaque carte utilise la photo du premier produit actif de
  // cette catégorie comme couverture, à défaut d'une couverture dédiée
  // par catalogue (fonctionnalité non encore construite — voir résumé).
  const catsSection = document.getElementById('tgCategoriesSection');
  const homeCats = Object.keys(catsState).filter(c => catsHomeVisible[c] !== false);
  if(homeCats.length === 0){
    catsSection.style.display = 'none';
  } else {
    catsSection.style.display = '';
    document.getElementById('tgCategories').innerHTML =
      `<div class="category-item ${state.activeCategory==='all'?'active':''}" onclick="setActiveCategory('all')">
        <div class="category-img" style="display:flex;align-items:center;justify-content:center;background:var(--light-bg);"><i class="fa-solid fa-border-all" style="color:var(--primary);font-size:1.3rem;"></i></div>
        <span class="category-name">Tout</span>
      </div>` +
      homeCats.map(c=>{
        const cover = (PRODUCTS.find(p=>p.cat===c && p.active && p.photo)||{}).photo;
        return `<div class="category-item ${state.activeCategory===c?'active':''}" data-set-active-category="${escapeAttr(c)}">
          <div class="category-img">${cover?`<img ${trImageVignetteAttrs(cover)} alt="${escapeAttr(catsState[c])}" loading="lazy" decoding="async">`:`<div style="width:100%;height:100%;display:flex;align-items:center;justify-content:center;background:var(--light-bg);"><i class="fa-solid ${CAT_FA_ICON[c]||'fa-utensils'}" style="color:var(--primary);font-size:1.3rem;"></i></div>`}</div>
          <span class="category-name">${escapeHtml(catsState[c])}</span>
        </div>`;
      }).join('');
  }

  // Horaires — vraies données (Paramètres → Horaires)
  const openPill = document.getElementById('tgOpenStatus');
  const open = isOpenNow();
  openPill.innerHTML = `<span class="pill ${open?'pill-forest':'pill-terracotta'}" style="margin-bottom:1rem;">${open?'Ouvert maintenant':'Fermé actuellement'}</span>`;
  document.getElementById('tgHoursList').innerHTML = RESTAURANT.hours.map((h,i)=>
    `<li class="hours-item"><span>${escapeHtml(DAY_LABELS_FULL[i])}</span><strong>${h.open ? `${escapeHtml(h.from)} - ${escapeHtml(h.to)}` : 'Fermé'}</strong></li>`
  ).join('');

  // Contact — vraies données (Paramètres)
  document.getElementById('sfFooterInfo').innerHTML = `
    ${RESTAURANT.address ? `<p><i class="fa-solid fa-location-dot" style="color:var(--primary);"></i> ${escapeHtml(RESTAURANT.address)}${RESTAURANT.city?', '+escapeHtml(RESTAURANT.city):''}</p>` : ''}
    ${RESTAURANT.phone ? `<p style="margin-top:0.4rem;"><i class="fa-solid fa-phone" style="color:var(--primary);"></i> ${escapeHtml(RESTAURANT.phone)}</p>` : ''}`;

  // Réseaux sociaux — uniquement ceux activés, liens réellement collés par
  // le restaurateur (WhatsApp reste construit automatiquement à partir du numéro).
  function normalizeUrl(v){
    const raw = String(v||'').trim();
    if(!raw) return '#';
    const candidate = /^[a-z][a-z0-9+.-]*:/i.test(raw) ? raw : `https://${raw}`;
    try{
      const parsed = new URL(candidate, location.origin);
      return ['https:','http:'].includes(parsed.protocol) ? parsed.href : '#';
    }catch(_e){ return '#'; }
  }
  const socialHrefMap = {
    whatsapp: whatsappLink(),
    instagram: normalizeUrl(RESTAURANT.social.instagram.value),
    tiktok: normalizeUrl(RESTAURANT.social.tiktok.value),
    facebook: normalizeUrl(RESTAURANT.social.facebook.value),
  };
  const activeSocials = ['whatsapp','instagram','tiktok','facebook'].filter(k=>RESTAURANT.social[k]?.enabled && RESTAURANT.social[k]?.value?.trim());
  document.getElementById('sfSocialIcons').innerHTML = activeSocials.map(k=>
    `<a href="${escapeAttr(socialHrefMap[k])}" target="_blank" rel="noopener noreferrer">${socialLogo(k,28)}</a>`
  ).join('');

  // Localisation — vraie carte intégrée (iframe Google Maps sans clé
  // API, construite à partir de l'adresse RÉELLEMENT enregistrée par le
  // restaurateur — jamais une adresse inventée ni un lieu par défaut).
  // Le lien "Voir sur Google Maps" utilise le lien explicite du
  // restaurateur s'il existe, sinon une recherche construite sur la
  // même adresse réelle, pour ne jamais afficher un lien mort.
  const mapEl = document.getElementById('sfMapContainer');
  const locationCard = document.getElementById('tgLocationCard');
  if(locationCard) locationCard.style.display = RESTAURANT.showMap ? '' : 'none';
  const mapQuery = [RESTAURANT.name, RESTAURANT.address, RESTAURANT.city].filter(Boolean).join(', ').trim();
  if(RESTAURANT.showMap && mapQuery){
    const mapLinkHref = RESTAURANT.mapsLink.trim() ? normalizeUrl(RESTAURANT.mapsLink) : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(mapQuery)}`;
    mapEl.innerHTML = `
      <div style="border-radius:var(--radius-md);overflow:hidden;border:1px solid var(--border);margin-top:0.75rem;">
        <iframe src="https://www.google.com/maps?q=${encodeURIComponent(mapQuery)}&output=embed" width="100%" height="220" style="border:0;display:block;" loading="lazy" referrerpolicy="no-referrer-when-downgrade" title="Localisation de ${escapeAttr(RESTO_NAME)}"></iframe>
      </div>
      <a href="${escapeAttr(mapLinkHref)}" target="_blank" rel="noopener noreferrer" class="btn btn-outline" style="margin-top:0.75rem;"><i class="fa-solid fa-map-location-dot"></i> Itinéraire sur Google Maps</a>`;
  } else {
    mapEl.innerHTML = '';
  }

  // Cadenas de brouillon/expiration — recalculé ici aussi, car ce
  // header/hero peut se redessiner sans repasser par setView().
  renderStorefrontGateOverlay();
  renderPublicReviews();
  hydrateIcons(document.getElementById('view-storefront'));
  if(typeof trThemeVitrineAppliquer === 'function') trThemeVitrineAppliquer(); // Laboratoire de thèmes (apparence seulement)
}

/* Menu mobile du thème public — indépendant du menu hamburger de la
   plateforme (masqué sur le site public, voir body.storefront-active). */
function openTgMobileMenu(){
  document.getElementById('tgMobileMenu').classList.add('open');
  document.getElementById('tgOverlay').classList.add('active');
}
function closeTgMobileMenu(){
  document.getElementById('tgMobileMenu').classList.remove('open');
  document.getElementById('tgOverlay').classList.remove('active');
}

/* ---------------- PRODUCTS ---------------- */
function setActiveCategory(cat){
  state.activeCategory = cat;
  renderStorefrontHero(); // redessine la barre de catégories avec la bonne surbrillance
  renderProductSections();
  document.getElementById('tgMenu').scrollIntoView({behavior:'smooth', block:'start'});
}
/* Barre de recherche réelle, sur les vrais produits du restaurant —
   pas de re-rendu complet de l'input à chaque frappe (juste la grille
   de résultats), pour ne jamais faire sauter le curseur pendant la
   saisie. */
function tgSearchProducts(q){
  state.storefrontSearch = q;
  renderProductSections();
}

function productCardHtml(p){
  return `
  <div class="product-card" style="${!p.available?'opacity:.6;':''}">
    <div class="product-img-wrapper" data-public-product-id="${escapeAttr(p.id)}" data-open-product-id="${escapeAttr(p.id)}">
      ${publicProductPhotoMarkup(p)}
      ${!p.available ? `<span class="badge" style="position:absolute;top:0.6rem;left:0.6rem;background:var(--dark);color:#fff;">Rupture</span>` : ''}
    </div>
    <div class="product-content">
      <h3 class="product-title" data-open-product-id="${escapeAttr(p.id)}">${escapeHtml(p.name)}</h3>
      <p class="product-desc">${escapeHtml(p.desc||'')}</p>
      <div class="product-footer">
        <span class="product-price">${fmt(p.price)}</span>
        <button class="add-cart-btn" data-quick-add-product-id="${escapeAttr(p.id)}" aria-label="Ajouter ${escapeAttr(p.name)}"><i class="fa-solid fa-plus"></i></button>
      </div>
    </div>
  </div>`;
}

function renderProductSections(){
  const visible = PRODUCTS.filter(p=>p.active);
  let items = state.activeCategory==='all' ? visible : visible.filter(p=>p.cat===state.activeCategory);
  const q = (state.storefrontSearch||'').trim().toLowerCase();
  if(q){
    items = items.filter(p => p.name.toLowerCase().includes(q) || (p.desc||'').toLowerCase().includes(q));
  }
  document.getElementById('sfProductSections').innerHTML = items.length ? items.map(productCardHtml).join('') : `
    <div class="no-results" style="grid-column:1/-1;"><i class="fa-solid fa-utensils" style="font-size:2.5rem;margin-bottom:0.8rem;color:#CCC;"></i><h3>${q?'Aucun plat ne correspond à votre recherche.':'Aucun plat disponible pour le moment.'}</h3></div>`;

  // Meilleures ventes — calculées à partir des VRAIES commandes déjà
  // passées sur ce restaurant (jamais un badge "populaire" inventé).
  // Section masquée tant qu'il n'y a pas encore assez de données réelles.
  const tally = {};
  DEMO_ORDERS.forEach(o=>(o.items||[]).forEach(it=>{
    const [name, qty] = orderItemNameQty(it);
    tally[name] = (tally[name]||0) + qty;
  }));
  const topNames = Object.entries(tally).sort((a,b)=>b[1]-a[1]).slice(0,4).map(([name])=>name);
  const bestSellers = topNames.map(name => visible.find(p=>p.name===name)).filter(Boolean);
  const bsSection = document.getElementById('tgBestSellersSection');
  if(bestSellers.length === 0){
    bsSection.style.display = 'none';
  } else {
    bsSection.style.display = '';
    document.getElementById('tgBestSellers').innerHTML = bestSellers.map(productCardHtml).join('');
  }

  hydrateIcons();
}


/* ---------------- PRODUCT MODAL ---------------- */
let modalProduct = null, modalVariant = null, modalQty = 1;

function openProductModal(id){
  modalProduct = PRODUCTS.find(p=>String(p.id)===String(id));
  if(!modalProduct){ toast('Ce produit n’est plus disponible. Actualisez le menu puis réessayez.'); return; }
  if(!modalProduct.available){ toast('Ce produit est actuellement en rupture de stock.'); return; }
  modalVariant = null;
  modalPhotoIndex = 0;
  modalQty = 1;
  renderProductModal();
  document.getElementById('productModalOverlay').classList.remove('hidden');
}
function closeProductModal(){ document.getElementById('productModalOverlay').classList.add('hidden'); }
function setModalVariant(idx){ modalVariant = idx===-1 ? null : modalProduct.variants[idx]; renderProductModal(); }
function setModalQty(delta){ modalQty = Math.max(1, modalQty+delta); renderProductModal(); }

let modalPhotoIndex = 0;
function setModalPhotoIndex(index){ modalPhotoIndex = Math.max(0, Math.min(index, Math.max(0, normalizeProductPhotos(modalProduct?.photos, modalProduct?.photo).length-1))); renderProductModal(); }
function renderProductModal(){
  const p = modalProduct;
  const photos = normalizeProductPhotos(p.photos, p.photo);
  if(modalPhotoIndex >= photos.length) modalPhotoIndex = 0;
  const activePhoto = photos[modalPhotoIndex] || p.photo || '';
  const unit = p.price + (modalVariant?modalVariant.delta:0);
  document.getElementById('productModalBody').innerHTML = `
    <div style="position:relative;aspect-ratio:4/3;background:linear-gradient(135deg,var(--cream-deep),var(--cream));display:flex;align-items:center;justify-content:center;overflow:hidden;">
      ${activePhoto ? `<img src="${escapeAttr(safeImageSrc(activePhoto))}" style="width:100%;height:100%;object-fit:cover;">` : ic(CAT_ICON[p.cat]||'utensils', 60, {stroke:'var(--amber-deep)'})}
      <button onclick="closeProductModal()" style="position:absolute;top:12px;right:12px;width:32px;height:32px;border-radius:999px;background:rgba(255,255,255,.9);box-shadow:0 2px 8px rgba(0,0,0,.15);display:flex;align-items:center;justify-content:center;">${ic('x',16)}</button>
    </div>
    ${photos.length>1?`<div style="display:flex;gap:8px;overflow-x:auto;padding:10px 22px 0;background:#fff;">${photos.map((ph,i)=>`<button type="button" onclick="setModalPhotoIndex(${i})" aria-label="Voir la photo ${i+1}" style="flex:0 0 58px;width:58px;height:58px;padding:0;border-radius:10px;overflow:hidden;border:2px solid ${i===modalPhotoIndex?'var(--amber-deep)':'var(--cream-line)'};background:#fff;"><img src="${escapeAttr(safeImageSrc(ph))}" alt="" style="width:100%;height:100%;object-fit:cover;"></button>`).join('')}</div>`:''}
    <div style="padding:22px;">
      <h2 class="font-display" style="font-size:20px;">${escapeHtml(p.name)}</h2>
      <p style="font-size:13.5px;color:var(--ink-soft);margin:6px 0;">${escapeHtml(p.desc || 'Aucune description pour le moment.')}</p>
      <p style="font-size:11.5px;color:var(--ink-faint);display:flex;align-items:center;gap:6px;">${ic('clock',13)}Préparation : ${p.prep} min</p>
      ${p.variants.length ? `<p style="font-size:13.5px;font-weight:600;margin:16px 0 8px;">Options ${p.variantsRequired?'<span style="color:var(--terracotta);font-weight:500;font-size:11.5px;">· obligatoire</span>':'<span style="color:var(--ink-faint);font-weight:500;font-size:11.5px;">· facultatif</span>'}</p>
        <div class="flex-col gap-2">
          ${p.variants.map((v,i)=>`<button onclick="setModalVariant(${i})" style="display:flex;justify-content:space-between;padding:10px 14px;border-radius:14px;border:2px solid ${modalVariant===v?'var(--amber-deep)':'var(--cream-line)'};${modalVariant===v?'background:rgba(232,135,30,.06);':''}">
            <span style="font-size:13.5px;">${escapeHtml(v.name)}</span><span class="font-tabular" style="font-size:13px;color:var(--ink-soft);">${v.delta>0?'+'+fmt(v.delta):'Inclus'}</span></button>`).join('')}
        </div>
        ${p.variantsRequired && !modalVariant ? `<p style="font-size:11.5px;color:var(--terracotta);margin-top:6px;">Choisissez une option pour continuer.</p>`:''}` : ''}
      <div class="flex items-center justify-between" style="margin-top:18px;">
        <span style="font-size:13.5px;font-weight:600;">Quantité</span>
        <div class="flex items-center gap-3" style="border:1px solid var(--cream-line);border-radius:999px;padding:4px 8px;">
          <button onclick="setModalQty(-1)" style="width:26px;height:26px;display:flex;align-items:center;justify-content:center;">${ic('minus',14)}</button>
          <span class="font-tabular" style="width:16px;text-align:center;">${modalQty}</span>
          <button onclick="setModalQty(1)" style="width:26px;height:26px;display:flex;align-items:center;justify-content:center;">${ic('plus',14)}</button>
        </div>
      </div>
    </div>
    <div style="position:sticky;bottom:0;background:#fff;border-top:1px solid var(--cream-line);padding:16px 22px;">
      <button class="btn btn-secondary btn-lg w-full" onclick="addToCartFromModal()" ${p.variantsRequired && !modalVariant ? 'style="opacity:.5;cursor:not-allowed;"' : ''}>Ajouter · ${fmt(unit*modalQty)}</button>
    </div>`;
  hydrateIcons(document.getElementById('productModalBody'));
}

/* Ajout rapide depuis la grille produits (bouton "+") — n'ouvre PLUS
   systématiquement la fiche produit : ajoute directement au panier si
   le produit n'a pas de variante ou si sa variante est facultative
   (avec la configuration par défaut déjà prévue ailleurs dans le
   projet — la première variante de la liste). N'ouvre l'interface de
   sélection (la fiche produit elle-même, déjà légère) QUE si une
   variante est réellement obligatoire, pour ne jamais ajouter un
   article dont la configuration serait ambiguë. */
function quickAddToCart(id){
  const p = PRODUCTS.find(x=>x.id===id);
  if(!p) return;
  if(!p.available){ toast('Ce produit est actuellement en rupture de stock.'); return; }
  const hasVariants = p.variants && p.variants.length > 0;
  if(hasVariants && p.variantsRequired){
    openProductModal(id);
    return;
  }
  // Une variante facultative ne doit jamais être choisie automatiquement :
  // le prix du produit reste exactement celui affiché dans le catalogue.
  const defaultVariant = (hasVariants && p.variantsRequired) ? p.variants[0] : null;
  const key = p.id + '::' + (defaultVariant ? defaultVariant.name : '');
  const existing = state.cart.find(l=>l.key===key);
  if(existing){ existing.qty += 1; }
  else{ state.cart.push({key, id:p.id, name:p.name, price:Number(p.price), variant:defaultVariant, variantExplicit:false, qty:1, cat:p.cat, photo:p.photo}); }
  updateFloatingCartButton();
  toast(ic('checkCircle',14)+` ${escapeHtml(p.name)} ajouté au panier.`, true);
}

function addToCartFromModal(){
  const p = modalProduct;
  if(p.variants.length && p.variantsRequired && !modalVariant){
    toast('Choisissez une option avant d\'ajouter au panier.');
    return;
  }
  const key = p.id + '::' + (modalVariant?modalVariant.name:'');
  const existing = state.cart.find(l=>l.key===key);
  if(existing){ existing.qty += modalQty; }
  else{ state.cart.push({key,id:p.id,name:p.name,price:Number(p.price),variant:modalVariant,variantExplicit:!!modalVariant,qty:modalQty,cat:p.cat,photo:p.photo}); }
  closeProductModal();
  updateFloatingCartButton();
  openCart();
}

/* ---------------- CART ---------------- */
function cartLineTotal(l){
  const base = Number.isFinite(Number(l.price)) ? Number(l.price) : 0;
  const variantDelta = l.variant && l.variantExplicit ? (Number(l.variant.delta)||0) : 0;
  return (base + variantDelta) * Math.max(1, Number(l.qty)||1);
}
function cartSubtotal(){ return state.cart.reduce((s,l)=>s+cartLineTotal(l),0); }
function cartCount(){ return state.cart.reduce((s,l)=>s+l.qty,0); }

function updateFloatingCartButton(){
  const count = cartCount();
  const btn = document.getElementById('floatingCartBtn');
  if(!btn) return;
  btn.classList.toggle('hidden', count===0);
  document.getElementById('cartCountBadge').textContent = count;
  document.getElementById('cartTotalBadge').textContent = fmt(cartSubtotal());
}

function openCart(){ renderCart(); document.getElementById('cartDrawerOverlay').classList.remove('hidden'); }
function closeCart(){ document.getElementById('cartDrawerOverlay').classList.add('hidden'); }

function changeLineQty(key, delta){
  const line = state.cart.find(l=>String(l.key)===String(key));
  if(!line || !Number.isFinite(Number(delta))) return;
  line.qty += Number(delta);
  if(line.qty<=0) state.cart = state.cart.filter(l=>l.key!==key);
  renderCart(); updateFloatingCartButton();
}
function removeLine(key){ state.cart = state.cart.filter(l=>l.key!==key); renderCart(); updateFloatingCartButton(); }

function renderCart(){
  const linesEl = document.getElementById('cartLines');
  const footerEl = document.getElementById('cartFooter');
  if(state.cart.length===0){
    linesEl.innerHTML = `<div class="empty-state">${ic('bag',24,{stroke:'var(--amber-deep)'})}<p style="margin-top:8px;font-size:13px;color:var(--ink-soft);">Votre panier est vide.</p></div>`;
    footerEl.innerHTML = '';
    hydrateIcons(linesEl);
    return;
  }
  linesEl.innerHTML = state.cart.map(l=>`
    <div class="flex gap-3" style="margin-bottom:16px;">
      <div style="width:56px;height:56px;border-radius:14px;background:var(--cream-deep);display:flex;align-items:center;justify-content:center;flex-shrink:0;overflow:hidden;">${l.photo ? `<img src="${escapeAttr(safeImageSrc(l.photo))}" alt="" style="width:100%;height:100%;object-fit:cover;">` : ic(CAT_ICON[l.cat]||'utensils',22,{stroke:'var(--amber-deep)'})}</div>
      <div style="flex:1;min-width:0;">
        <p style="font-size:13.5px;font-weight:600;">${escapeHtml(l.name)}</p>
        ${l.variant?`<p style="font-size:11.5px;color:var(--ink-faint);">${escapeHtml(l.variant.name)}</p>`:''}
        <div class="flex items-center justify-between" style="margin-top:6px;">
          <div class="flex items-center gap-2" style="border:1px solid var(--cream-line);border-radius:999px;padding:2px 8px;">
            <button data-cart-qty-key="${escapeAttr(l.key)}" data-cart-qty-delta="-1" style="width:20px;height:20px;display:flex;align-items:center;justify-content:center;">${ic('minus',12)}</button>
            <span class="font-tabular" style="font-size:12px;width:14px;text-align:center;">${Math.max(1, Number(l.qty)||1)}</span>
            <button data-cart-qty-key="${escapeAttr(l.key)}" data-cart-qty-delta="1" style="width:20px;height:20px;display:flex;align-items:center;justify-content:center;">${ic('plus',12)}</button>
          </div>
          <span class="font-tabular" style="font-size:13px;">${fmt(cartLineTotal(l))}</span>
        </div>
      </div>
      <button data-cart-remove-key="${escapeAttr(l.key)}" style="color:var(--terracotta);height:fit-content;">${ic('trash',15)}</button>
    </div>`).join('');

  const sub = cartSubtotal();
  const deliveryFee = state.checkout.orderType==='delivery' ? deliveryFeeFor(state.checkout.deliveryMode, state.checkout.deliveryZone) : 0;
  footerEl.innerHTML = `
    <div class="flex justify-between" style="font-size:13.5px;color:var(--ink-soft);margin-bottom:6px;"><span>Sous-total</span><span class="font-tabular">${fmt(sub)}</span></div>
    <div class="flex justify-between" style="font-size:15px;font-weight:600;margin-bottom:14px;"><span>Total</span><span class="font-tabular">${fmt(sub+deliveryFee)}</span></div>
    <button class="btn btn-secondary btn-lg w-full" onclick="closeCart();openCheckout();">Commander</button>`;
  hydrateIcons(linesEl);
}

/* ---------------- CHECKOUT ---------------- */
function openCheckout(){
  if(state.cart.length===0){ toast('Votre panier est vide.'); return; }
  state.checkoutStep = 0;
  state.checkout.tableError = '';
  state.checkout.minOrderError = '';
  state.checkout.requiredError = '';
  state.checkout.requiredField = '';
  renderCheckout();
  document.getElementById('checkoutOverlay').classList.remove('hidden');
}
function closeCheckout(){ document.getElementById('checkoutOverlay').classList.add('hidden'); }

function ckField(key,val){
  state.checkout[key]=val;
  if(key==='orderType' || key==='deliveryMode' || key==='deliveryZone' || key==='address') state.checkout.minOrderError = '';
  if(String(val||'').trim()){
    if(state.checkout.requiredField===key) state.checkout.requiredField='';
    if(state.checkout.requiredError) state.checkout.requiredError='';
  }
  // Si le mode de commande ou le mode de livraison change, un moyen de
  // paiement déjà choisi peut devenir incompatible (ex: passage de
  // "Livraison du restaurant" à "Express") — on l'efface pour forcer un
  // nouveau choix parmi les options réellement valides, plutôt que de
  // laisser passer une sélection devenue impossible.
  if(key==='orderType' && val!=='delivery') state.checkout.deliveryZone=null;
  if((key==='orderType' || key==='deliveryMode') && state.checkout.payment){
    if(!availablePaymentMethods().includes(state.checkout.payment)) state.checkout.payment = null;
  }
}
function ckTableInput(input){
  if(!input) return;
  const digitsOnly = input.value.replace(/\D/g,'');
  if(input.value !== digitsOnly) input.value = digitsOnly;
  state.checkout.table = digitsOnly;
  state.checkout.tableError = '';
  if(digitsOnly){
    if(state.checkout.requiredField==='table') state.checkout.requiredField='';
    state.checkout.requiredError='';
  }
}
/* Téléphone client : chiffres 0-9 uniquement — lettres, espaces, "+" et
   symboles sont retirés au fur et à mesure de la saisie. oninput se
   déclenche aussi après un collage, donc un numéro collé avec des
   espaces ou un préfixe international est nettoyé de la même façon,
   sans handler séparé. On modifie directement la valeur du champ (pas
   de re-rendu complet) pour ne jamais faire sauter la position du
   curseur pendant la frappe. */
function ckPhoneInput(input){
  const digitsOnly = input.value.replace(/\D/g,'');
  if(input.value !== digitsOnly) input.value = digitsOnly;
  state.checkout.phone = digitsOnly;
  if(digitsOnly){
    if(state.checkout.requiredField==='phone') state.checkout.requiredField='';
    state.checkout.requiredError='';
  }
}
function ckNext(){
  const c = state.checkout;
  const requiredMessage = 'Veuillez remplir les champs obligatoires.';
  if(state.checkoutStep===0){
    if(!String(c.firstName||'').trim()){ c.requiredError=requiredMessage; c.requiredField='firstName'; renderCheckout(); return; }
    if(!String(c.lastName||'').trim()){ c.requiredError=requiredMessage; c.requiredField='lastName'; renderCheckout(); return; }
    if(!String(c.phone||'').trim()){ c.requiredError=requiredMessage; c.requiredField='phone'; renderCheckout(); return; }
  }
  if(state.checkoutStep===1){
    if(c.orderType==='dine_in' && !String(c.table||'').trim()){
      c.tableError='Veuillez remplir les champs obligatoires.';
      c.requiredError=requiredMessage;
      c.requiredField='table';
      renderCheckout();
      return;
    }
    if(c.orderType==='delivery' && !String(c.deliveryZone||'').trim()){
      c.requiredError=requiredMessage;
      c.requiredField='deliveryZone';
      renderCheckout();
      return;
    }
    if(c.orderType==='delivery' && !String(c.address||'').trim()){
      c.requiredError=requiredMessage;
      c.requiredField='address';
      renderCheckout();
      return;
    }
  }
  if(state.checkoutStep===1 && c.orderType==='delivery' && cartSubtotal() < Number(RESTAURANT.delivery.min)){
    c.minOrderError = `Le montant minimum de commande pour la livraison est de ${fmt(RESTAURANT.delivery.min)}.`;
    renderCheckout();
    return;
  }
  if(state.checkoutStep===2 && !c.payment){ toast('Choisissez un moyen de paiement.'); return; }
  state.checkoutStep++;
  renderCheckout();
}
function ckPrev(){ state.checkoutStep--; renderCheckout(); }

function renderCheckout(){
  const c = state.checkout;
  const step = state.checkoutStep;
  const sub = cartSubtotal();
  const fee = c.orderType==='delivery' ? deliveryFeeFor(state.checkout.deliveryMode, state.checkout.deliveryZone) : 0;

  const progress = `<div class="flex gap-2" style="margin-bottom:24px;">${[0,1,2].map(i=>`<div style="height:4px;flex:1;border-radius:999px;background:${i<=step?'var(--amber-deep)':'var(--cream-line)'};"></div>`).join('')}</div>`;

  let body = '';
  if(step===0){
    body = `<h1 class="font-display" style="font-size:20px;margin-bottom:16px;">Vos informations</h1>
      <div class="grid" style="grid-template-columns:1fr 1fr;gap:12px;margin-bottom:12px;">
        <div><label class="field-label" style="${c.requiredField==='firstName'?'color:var(--terracotta);':''}">Prénom <span style="color:var(--terracotta);font-weight:700;">*</span></label><input required class="field-input" value="${escapeAttr(c.firstName)}" oninput="ckField('firstName',this.value)" style="${c.requiredField==='firstName'?'border-color:var(--terracotta);background:var(--terracotta-soft);':''}"></div>
        <div><label class="field-label" style="${c.requiredField==='lastName'?'color:var(--terracotta);':''}">Nom <span style="color:var(--terracotta);font-weight:700;">*</span></label><input required class="field-input" value="${escapeAttr(c.lastName)}" oninput="ckField('lastName',this.value)" style="${c.requiredField==='lastName'?'border-color:var(--terracotta);background:var(--terracotta-soft);':''}"></div>
      </div>
      <label class="field-label" style="${c.requiredField==='phone'?'color:var(--terracotta);':''}">Téléphone <span style="color:var(--terracotta);font-weight:700;">*</span></label><input required class="field-input" type="tel" inputmode="numeric" pattern="[0-9]*" autocomplete="tel" placeholder="770000000" value="${escapeAttr(c.phone)}" oninput="ckPhoneInput(this)" style="${c.requiredField==='phone'?'border-color:var(--terracotta);background:var(--terracotta-soft);':''}">`;
  } else if(step===1){
    const opts = [['dine_in','utensils','Sur place'],['takeaway','package','À emporter']];
    if(RESTAURANT.delivery.enabled && enabledDeliveryModes().length>0) opts.push(['delivery','bike','Livraison']);
    const modes = enabledDeliveryModes();
    const deliveryZones = enabledDeliveryZones();
    if(c.orderType==='delivery' && !c.deliveryMode && modes.length>0) c.deliveryMode = modes[0];
    if(c.orderType==='delivery' && deliveryZones.length===1) c.deliveryZone = String(deliveryZones[0].id);
    if(c.orderType==='delivery' && c.deliveryZone && !deliveryZoneById(c.deliveryZone)) c.deliveryZone = null;
    body = `<h1 class="font-display" style="font-size:20px;margin-bottom:16px;">Mode de commande</h1>
      <div class="grid" style="grid-template-columns:repeat(${opts.length},1fr);gap:8px;margin-bottom:16px;">
        ${opts.map(([key,icon,label])=>`<button onclick="ckField('orderType','${key}');renderCheckout();" style="border:2px solid ${c.orderType===key?'var(--amber-deep)':'var(--cream-line)'};${c.orderType===key?'background:rgba(232,135,30,.06);':''}border-radius:16px;padding:16px 8px;text-align:center;">
          <div style="display:flex;justify-content:center;color:${c.orderType===key?'var(--amber-deep)':'var(--ink-soft)'};">${ic(icon,22)}</div><div style="font-size:11.5px;font-weight:600;margin-top:6px;">${label}</div></button>`).join('')}
      </div>
      ${c.orderType==='dine_in'?`<label class="field-label" style="${c.requiredField==='table'?'color:var(--terracotta);':''}">Numéro de table <span style="color:var(--terracotta);font-weight:700;">*</span></label>
        <input required class="field-input" type="tel" inputmode="numeric" pattern="[0-9]*" autocomplete="off" placeholder="Ex : 12" value="${escapeAttr(c.table)}" oninput="ckTableInput(this)" style="${c.requiredField==='table'?'border-color:var(--terracotta);background:var(--terracotta-soft);':''}">
        ${c.tableError?`<p style="font-size:11.5px;color:var(--terracotta);margin-top:5px;display:flex;align-items:center;gap:5px;">${ic('alertTriangle',13)}${escapeHtml(c.tableError)}</p>`:''}`:''}
      ${c.orderType==='delivery'?`
        ${modes.length>1?`<label class="field-label">Type de livraison</label>
        <div class="grid" style="grid-template-columns:repeat(${modes.length},1fr);gap:8px;margin-bottom:14px;">
          ${modes.map(mk=>`<button onclick="ckField('deliveryMode','${mk}');renderCheckout();" style="border:2px solid ${c.deliveryMode===mk?'var(--amber-deep)':'var(--cream-line)'};${c.deliveryMode===mk?'background:rgba(232,135,30,.06);':''}border-radius:14px;padding:10px 8px;text-align:center;">
            <div style="font-size:12px;font-weight:600;">${DELIVERY_MODE_LABELS[mk]}</div>
            <div style="font-size:11px;color:var(--ink-faint);margin-top:2px;">${c.deliveryZone ? (mk==='express' ? `${fmt(deliveryZoneById(c.deliveryZone)?.fee||0)} + ${fmt(Math.max(0,Number(RESTAURANT.delivery.modes.express.fee)||0))} supplément` : (deliveryFeeFor(mk,c.deliveryZone)===0 ? 'Gratuit' : fmt(deliveryFeeFor(mk,c.deliveryZone)))) : 'Sélectionnez une zone'}${c.deliveryZone && deliveryModeAllowsCashOnDelivery(mk) ? ' · Paiement à la livraison possible':''}</div>
            ${c.deliveryZone && mk==='express' ? `<div style="font-size:11.5px;font-weight:600;color:var(--ink);margin-top:3px;">${fmt(deliveryFeeFor(mk,c.deliveryZone))}</div>` : ''}
          </button>`).join('')}
        </div>`:''}
        <label class="field-label" style="${c.requiredField==='deliveryZone'?'color:var(--terracotta);':''}">Zone de livraison <span style="color:var(--terracotta);font-weight:700;">*</span></label>
        <select required class="field-input" onchange="ckField('deliveryZone',this.value);renderCheckout();" style="margin-bottom:12px;${c.requiredField==='deliveryZone'?'border-color:var(--terracotta);background:var(--terracotta-soft);':''}">
          <option value="">Sélectionnez votre zone</option>
          ${enabledDeliveryZones().map(z=>`<option value="${escapeAttr(z.id)}" ${String(c.deliveryZone??'')===String(z.id??'')?'selected':''}>${escapeHtml(z.name)} — ${Number(z.fee)===0?'Gratuit':fmt(Number(z.fee))}</option>`).join('')}
        </select>
        <label class="field-label" style="${c.requiredField==='address'?'color:var(--terracotta);':''}">Adresse de livraison <span style="color:var(--terracotta);font-weight:700;">*</span></label><textarea required class="field-input" rows="2" oninput="ckField('address',this.value)" style="${c.requiredField==='address'?'border-color:var(--terracotta);background:var(--terracotta-soft);':''}">${escapeHtml(c.address)}</textarea>
        ${Number(RESTAURANT.delivery.min)>0?`<p style="font-size:11.5px;color:${c.minOrderError?'var(--terracotta)':'var(--ink-faint)'};margin-top:5px;font-weight:${c.minOrderError?'600':'400'};">Commande minimum : ${fmt(RESTAURANT.delivery.min)} · Frais de livraison : ${deliveryFeeFor(c.deliveryMode,c.deliveryZone)===0?'Gratuit':fmt(deliveryFeeFor(c.deliveryMode,c.deliveryZone))}</p>`:''}`:''}`;
  } else if(step===2){
    const methods = availablePaymentMethods();
    // Cas 1 — un seul moyen réellement activé par le restaurateur (via
    // ses vrais paramètres Supabase, jamais codé en dur) : sélectionné
    // automatiquement, rien à choisir. Cas 2 — plusieurs moyens : le
    // client choisit, comportement inchangé. Cas 3 — aucun : bloqué
    // (déjà appliqué par ckNext(), qui refuse d'avancer sans c.payment).
    if(methods.length === 1 && c.payment !== methods[0]) c.payment = methods[0];
    body = `<h1 class="font-display" style="font-size:20px;margin-bottom:16px;">Paiement</h1>
      ${methods.length===0?`<div class="card" style="padding:16px;background:rgba(200,60,40,.06);"><p style="font-size:13px;color:var(--terracotta);">Aucun moyen de paiement n'est configuré pour ce type de commande. Le restaurateur doit activer au moins un moyen de paiement (Espèces, Wave, Orange Money…) dans ses paramètres avant de pouvoir recevoir des commandes.</p></div>`
      : methods.length===1 ? `
      <div class="card" style="padding:16px;display:flex;align-items:center;gap:12px;border:2px solid var(--amber-deep);background:rgba(232,135,30,.05);">
        ${paymentMark(methods[0],32)}
        <div style="flex:1;"><p style="font-size:13.5px;font-weight:600;">${PAYMENT_LABELS[methods[0]]}</p><p style="font-size:11.5px;color:var(--ink-faint);">Seul moyen de paiement disponible — sélectionné automatiquement.</p></div>
        ${ic('checkCircle',20,{stroke:'var(--amber-deep)'})}
      </div>` : `
      <div class="flex-col gap-2.5">
        ${methods.map(m=>`<button onclick="ckField('payment','${m}');renderCheckout();" class="flex items-center gap-3" style="border:2px solid ${c.payment===m?'var(--amber-deep)':'var(--cream-line)'};${c.payment===m?'background:rgba(232,135,30,.05);':''}border-radius:16px;padding:12px 16px;width:100%;">
          ${paymentMark(m,32)}<span style="font-size:13.5px;font-weight:500;">${PAYMENT_LABELS[m]}</span>
          ${c.payment===m?`<span style="margin-left:auto;">${ic('checkCircle',18,{stroke:'var(--amber-deep)'})}</span>`:''}
        </button>`).join('')}
      </div>`}`;
  } else if(step===3){
    body = `<h1 class="font-display" style="font-size:20px;margin-bottom:16px;">Confirmez votre commande</h1>
      <div class="card" style="padding:16px;margin-bottom:20px;">
        ${state.cart.map(l=>`<div class="flex justify-between" style="font-size:13.5px;margin-bottom:8px;"><span style="color:var(--ink-soft);">${Math.max(1,Number(l.qty)||1)} × ${escapeHtml(l.name)}${l.variant?' ('+escapeHtml(l.variant.name)+')':''}</span><span class="font-tabular">${fmt(cartLineTotal(l))}</span></div>`).join('')}
        <div style="border-top:1px solid var(--cream-line);margin-top:8px;padding-top:8px;">
          <div class="flex justify-between" style="font-size:13.5px;color:var(--ink-soft);"><span>Sous-total</span><span class="font-tabular">${fmt(sub)}</span></div>
          ${fee>0?`<div class="flex justify-between" style="font-size:13.5px;color:var(--ink-soft);"><span>Livraison</span><span class="font-tabular">${fmt(fee)}</span></div>`:''}
          <div class="flex justify-between" style="font-size:15px;font-weight:600;margin-top:4px;"><span>Total</span><span class="font-tabular">${fmt(sub+fee)}</span></div>
        </div>
      </div>
      <label class="field-label">Une précision pour le restaurant ? (facultatif)</label>
      <textarea class="field-input" id="ckNotes" rows="2" placeholder="Ex : sans piment, sonnette cassée, livrer au portail..." style="margin-bottom:18px;" oninput="ckField('notes',this.value)">${escapeHtml(c.notes||'')}</textarea>
      <button id="submitOrderBtn" class="btn btn-secondary btn-lg w-full" onclick="submitOrder()">${ic('check',16)} Confirmer la commande</button>`;
  }

  document.getElementById('checkoutBody').innerHTML = progress + body + `
    <div class="flex gap-3" style="margin-top:28px;">
      ${step>0?`<button class="btn btn-outline" onclick="ckPrev()">${ic('arrowLeft',16)}</button>`:''}
      ${step<3?`<button class="btn btn-secondary" style="flex:1;" onclick="ckNext()">Continuer ${ic('arrowRight',16)}</button>`:''}
    </div>
    ${c.requiredError?`<p role="alert" style="font-size:11.5px;color:var(--terracotta);font-weight:600;margin:7px 0 0;text-align:center;">${ic('alertTriangle',13)} ${c.requiredError}</p>`:''}
    ${step===1 && c.minOrderError?`<p style="font-size:11.5px;color:var(--terracotta);font-weight:600;margin:7px 0 0;text-align:center;">${ic('alertTriangle',13)} ${c.minOrderError}</p>`:''}`;
  hydrateIcons(document.getElementById('checkoutBody'));
}

/* Anti-double-commande : un double-clic, un double-tap tactile ou un
   retry réseau ne doivent jamais créer deux commandes. Le bouton est
   désactivé dès le premier clic, et un verrou en mémoire ignore toute
   tentative d'exécution concurrente de submitOrder() pendant qu'une
   première est encore en cours. */
let orderSubmitInFlight = false;

/* Signal inter-onglets : les données personnelles d'une commande ne sont
   pas sérialisées dans localStorage/BroadcastChannel. L'autre onglet recharge
   ses données avec sa propre session Supabase et ses politiques RLS. */
let lastLocalOrderSignalKey='';
let lastLocalOrderSignalAt=0;
async function refreshRestaurantAfterLocalOrderSignal(restaurantId){
  const rid=String(restaurantId||'');
  if(!rid || !viewerIsStaff || !currentUser?.id || state.view!=='dashboard' || String(activeRestaurantId)!==rid || String(RESTAURANT.id||'')!==rid) return;
  try{ await loadRestaurantSecondaryData(rid); }
  catch(e){ console.warn('Actualisation inter-onglets des commandes:',e?.message||'échec'); }
}
function handleLocalOrderSignal(payload){
  if(!payload || payload.type!=='NEW_ORDER') return;
  const rid=String(payload.restaurantId||'');
  if(!rid || rid!==String(RESTAURANT.id||'')) return;
  const key=`${rid}:${String(payload.orderId||payload.at||'')}`;
  const now=Date.now();
  if(key===lastLocalOrderSignalKey && now-lastLocalOrderSignalAt<1500) return;
  lastLocalOrderSignalKey=key;lastLocalOrderSignalAt=now;
  void refreshRestaurantAfterLocalOrderSignal(rid);
}
(function initLocalOrderBus(){
  try{
    if('BroadcastChannel' in window){
      if(!window.__terangaOrderChannel) window.__terangaOrderChannel = new BroadcastChannel('teranga-orders');
      window.__terangaOrderChannel.onmessage = ev => handleLocalOrderSignal(ev.data);
    }
    window.addEventListener('storage', ev=>{
      if(ev.key!=='teranga_order_event' || !ev.newValue) return;
      try{ handleLocalOrderSignal(JSON.parse(ev.newValue)); }catch(e){}
    });
  }catch(e){ console.warn('Canal local de commandes indisponible:',e); }
})();
async function submitOrder(){
  // Prévisualisation d'un thème : aucune commande réelle ne peut partir.
  if(window.__TR_APERCU_THEME){ toast('Prévisualisation d’un thème : les commandes sont désactivées.'); return; }
  if(orderSubmitInFlight) return;
  orderSubmitInFlight = true;
  const btn = document.getElementById('submitOrderBtn');
  if(btn){ btn.disabled = true; btn.style.opacity = '.6'; btn.textContent = 'Envoi de la commande…'; }
  try{
    await submitOrderInternal();
  } catch(e) {
    // CORRECTION DE LA RÉGRESSION SIGNALÉE : ce bloc n'existait pas
    // (try/finally seul, sans catch) — toute exception JavaScript
    // survenant pendant l'envoi (pas seulement une erreur renvoyée par
    // Supabase, mais une vraie exception) disparaissait en silence
    // (rejet de promesse non intercepté), sans aucun message à
    // l'écran. C'est exactement le symptôme "rien ne se passe, aucune
    // erreur claire" — corrigé : toute défaillance affiche désormais un
    // message visible, et le panier n'est jamais vidé avant succès réel.
    console.error('submitOrder — erreur inattendue :', e);
    toast("Une erreur inattendue a empêché l'envoi de la commande. Votre panier a été conservé — réessayez, et si le problème persiste, contactez le restaurant directement.");
  } finally {
    orderSubmitInFlight = false;
    // Le bouton n'a pas besoin d'être ré-activé après un succès (le
    // panier est vidé et l'écran de confirmation prend le relais) —
    // seulement en cas d'échec, pour permettre de réessayer.
    if(btn && state.cart.length){ btn.disabled = false; btn.style.opacity = ''; btn.innerHTML = `${ic('check',16)} Confirmer la commande`; hydrateIcons(); }
  }
}
async function submitOrderInternal(){
  if(window.__TR_APERCU_THEME) throw new Error('Prévisualisation d’un thème : les commandes sont désactivées.');
  const c = state.checkout;

  if(!state.cart.length){
    toast('Votre panier est vide.');
    return;
  }

  if(c.orderType==='delivery'){
    const zones = enabledDeliveryZones();
    if(!zones.length){ toast("Aucune zone de livraison n'est disponible."); return; }
    if(!c.deliveryZone && zones.length===1) c.deliveryZone = String(zones[0].id);
    const selectedZone = deliveryZoneById(c.deliveryZone);
    if(!selectedZone){ toast('Sélectionnez une zone de livraison.'); return; }
    if(!String(c.address||'').trim()){
      toast('Veuillez remplir les champs obligatoires.');
      return;
    }
  }

  const fee = c.orderType==='delivery'
    ? Number(deliveryFeeFor(c.deliveryMode, c.deliveryZone)) || 0
    : 0;
  const subtotal = cartSubtotal();
  const total = subtotal + fee;

  if(c.orderType==='delivery' && subtotal < Number(RESTAURANT.delivery.min)){
    c.minOrderError = `Le montant minimum de commande pour la livraison est de ${fmt(RESTAURANT.delivery.min)}.`;
    renderCheckout();
    return;
  }

  /* Numéro local instantané : aucune requête réseau avant l'affichage. */
  const orderCounterKey = 'teranga_local_order_counter_' + String(RESTAURANT.id||'default');
  let nextNum = 1030;
  try{
    nextNum = Math.max(1030, Number(localStorage.getItem(orderCounterKey)||1029) + 1);
    localStorage.setItem(orderCounterKey, String(nextNum));
  }catch(e){
    nextNum = 1030 + Math.floor(Math.random()*900000);
  }

  const zone = c.orderType==='delivery' ? deliveryZoneById(c.deliveryZone) : null;
  const now = new Date();
  const orderId = 'local-' + now.getTime() + '-' + Math.random().toString(36).slice(2,8);
  const items = state.cart.map(l => ({
    productId:l.id,
    name:l.name,
    variant:l.variant ? l.variant.name : null,
    price:Number(l.price||l.unitPrice||0),
    qty:Number(l.qty||1)
  }));

  /* Snapshot immuable avant de vider le panier : utilisé par la sauvegarde arrière-plan. */
  const orderSnapshot = {
    id:orderId,
    num:String(nextNum),
    client:`${c.firstName||''} ${c.lastName||''}`.trim() || 'Client',
    phone:c.phone || '—',
    type:c.orderType==='delivery'
      ? 'Livraison' + (zone && zone.name ? ' · ' + zone.name : '')
      : c.orderType==='dine_in'
        ? 'Sur place · Table ' + String(c.table||'')
        : 'À emporter',
    orderType:c.orderType,
    table:c.orderType==='dine_in' ? String(c.table||'').trim() : '',
    deliveryMode:c.orderType==='delivery' ? (c.deliveryMode||'') : '',
    deliveryZone:c.orderType==='delivery' ? (zone?.name || String(c.deliveryZone||'')) : '',
    address:c.orderType==='delivery' ? String(c.address||'').trim() : '',
    items,
    subtotal,
    deliveryFee:fee,
    total,
    pay:c.payment || '',
    payStatus:'pending',
    status:'new',
    notes:c.notes || '',
    createdAt:now,
    restaurant_id:RESTAURANT.id
  };

  /* Enregistrement AVANT confirmation : la commande n'est annoncée au client qu'une fois
     enregistrée par le serveur (numéro définitif). En cas d'échec, le panier est conservé et
     la cause est affichée ; aucune commande « fantôme » n'est confirmée. */
  let saved=null, savedOrderError=null;
  try{
    /* Identifiant de requête conservé tant que la commande n'est pas confirmée : un nouvel essai
       après un délai dépassé renvoie la même commande au lieu d'en créer une seconde. */
    const requestKey = JSON.stringify([orderSnapshot.items, orderSnapshot.orderType, orderSnapshot.total, orderSnapshot.phone]);
    if(state.checkout.requestKey !== requestKey){ state.checkout.requestId=''; state.checkout.requestKey=requestKey; }
    if(!state.checkout.requestId){
      const rnd = (window.crypto && crypto.getRandomValues) ? Array.from(crypto.getRandomValues(new Uint8Array(16)),b=>b.toString(16).padStart(2,'0')).join('') : (Date.now().toString(36)+Math.random().toString(36).slice(2)+Math.random().toString(36).slice(2));
      state.checkout.requestId = rnd.slice(0,32);
    }
    const saveCall = async()=>{
      const r = await supabaseClient.rpc('save_public_order_idem', { p_restaurant_id: RESTAURANT.id, p_order: orderSnapshot, p_client_request_id: state.checkout.requestId });
      if(r && r.error && (r.error.code==='PGRST202' || /save_public_order_idem/.test(String(r.error.message||'')) && /not find|introuvable|does not exist/i.test(String(r.error.message||'')))){
        return supabaseClient.rpc('save_public_order', { p_restaurant_id: RESTAURANT.id, p_order: orderSnapshot });
      }
      return r;
    };
    const res = await Promise.race([
      saveCall(),
      new Promise((_,rej)=>setTimeout(()=>rej(Object.assign(new Error('délai dépassé'),{trTimeout:true})),25000))
    ]);
    savedOrderError = res && res.error;
    saved = res && (Array.isArray(res.data) ? res.data[0] : res.data);
  }catch(e){ savedOrderError = e; }
  if(savedOrderError || !saved || !saved.id){
    console.error('save_public_order:', savedOrderError || 'confirmation serveur absente');
    const serverMsg = savedOrderError && savedOrderError.code === 'P0001' || (savedOrderError && ['22023','42501'].includes(savedOrderError.code)) ? String(savedOrderError.message||'') : '';
    toast(savedOrderError && savedOrderError.trTimeout
      ? "Le serveur ne répond pas. Avant de réessayer, vérifiez dans « Mes commandes » que la commande n'a pas déjà été enregistrée."
      : (serverMsg ? serverMsg + ' Votre panier a été conservé.' : "La commande n'a pas pu être enregistrée. Votre panier a été conservé — réessayez dans un instant."));
    return;
  }
  orderSnapshot.id = saved.id;
  orderSnapshot.num = String(saved.num);
  orderSnapshot.createdAt = saved.created_at ? new Date(saved.created_at) : orderSnapshot.createdAt;

  state.lastOrder = {
    num:orderSnapshot.num,
    items:orderSnapshot.items,
    total:orderSnapshot.total,
    payment:c.payment,
    firstName:c.firstName,
    phone:c.phone,
    address:orderSnapshot.address,
    deliveryZone:orderSnapshot.deliveryZone
  };

  state.cart=[];
  state.checkout.notes='';
  state.checkout.requestId='';
  rememberMyOrder(orderSnapshot.num,c.phone);
  updateFloatingCartButton();
  closeCheckout();
  DEMO_ORDERS.unshift(orderSnapshot);
  refreshNotifDot();
  renderConfirmation();
  document.getElementById('confirmationOverlay').classList.remove('hidden');
  renderProductSections();
  renderTrackOrderButton();

  try{
    const signal={type:'NEW_ORDER',restaurantId:String(RESTAURANT.id||''),orderId:String(saved.id),at:Date.now()};
    if('BroadcastChannel' in window){
      if(!window.__terangaOrderChannel) window.__terangaOrderChannel = new BroadcastChannel('teranga-orders');
      window.__terangaOrderChannel.postMessage(signal);
    }
    // Seul un identifiant technique est conservé pour notifier les autres onglets.
    localStorage.setItem('teranga_order_event', JSON.stringify(signal));
  }catch(e){ console.warn('Diffusion locale de commande:',e); }

  const emailNotifyToken = saved.email_notify_token || null;
  if(emailNotifyToken && RESTAURANT.orderNotificationChannel === 'whatsapp'){
    Promise.resolve(supabaseClient.functions.invoke('send-order-whatsapp-notification', {
      body:{ restaurant_id:RESTAURANT.id, order_id:saved.id, token:emailNotifyToken, action:'send' }
    })).then(whatsappResult=>{
      if(whatsappResult?.error || whatsappResult?.data?.error) console.error('send-order-whatsapp-notification:', whatsappResult.error || whatsappResult.data.error);
    }).catch(whatsappInvokeError=>console.error('send-order-whatsapp-notification:', whatsappInvokeError));
  }else if(emailNotifyToken && RESTAURANT.orderNotificationChannel === 'email'){
    Promise.resolve(supabaseClient.functions.invoke('send-order-email', {
      body:{ restaurant_id:RESTAURANT.id, order_id:saved.id, token:emailNotifyToken }
    })).then(emailResult=>{
      if(emailResult?.error || emailResult?.data?.error) console.error('send-order-email:', emailResult.error || emailResult.data.error);
    }).catch(emailInvokeError=>console.error('send-order-email:', emailInvokeError));
  }

  /* Paiement : liens configurés par le restaurateur inchangés. */
  if(c.payment==='wave' && isSafeHttpUrl(state.toggles.wave_link)){
    window.open(state.toggles.wave_link,'_blank','noopener');
  }else if(c.payment==='orange_money' && isSafeHttpUrl(state.toggles.orange_money_link)){
    window.open(state.toggles.orange_money_link,'_blank','noopener');
  }
}

function renderConfirmation(){
  const o = state.lastOrder;
  document.getElementById('confirmationBody').innerHTML = `
    <div class="text-center" style="margin-bottom:28px;">
      <div style="display:flex;justify-content:center;color:var(--forest);margin-bottom:10px;">${ic('checkCircle',40)}</div>
      <h1 class="font-display" style="font-size:22px;">Commande envoyée</h1>
      <p style="font-size:13.5px;color:var(--ink-soft);margin-top:6px;">Merci ${escapeHtml(o.firstName||'')} ! Votre commande #${escapeHtml(o.num)} a bien été reçue par <span class="resto-name">${escapeHtml(RESTO_NAME)}</span>.</p>
    </div>
    <div class="card" style="padding:18px;">
      <div class="flex justify-between items-center" style="margin-bottom:12px;">
        <span class="font-tabular font-display" style="font-size:16px;">#${escapeHtml(o.num)}</span>
        <span class="pill pill-amber">Nouvelle</span>
      </div>
      ${o.items.map(orderItemLine).join('')}
      <div style="border-top:1px solid var(--cream-line);margin-top:8px;padding-top:8px;">
        <div class="flex justify-between" style="font-size:15px;font-weight:600;"><span>Total</span><span class="font-tabular">${fmt(o.total)}</span></div>
      </div>
      <div class="flex items-center gap-2" style="margin-top:12px;">
        ${paymentMark(o.payment,24)}<span style="font-size:13px;color:var(--ink-soft);">${PAYMENT_LABELS[o.payment]}</span><span class="pill pill-amber">En attente</span>
      </div>
    </div>
    <button class="btn btn-ghost w-full" style="margin-top:20px;" onclick="document.getElementById('confirmationOverlay').classList.add('hidden');">Retourner au menu</button>
    <div class="grid order-action-tabs" style="grid-template-columns:1fr 1fr;gap:10px;margin-top:10px;">
      <button type="button" class="btn" style="background:var(--ink);color:var(--cream);" data-track-order-num="${escapeAttr(o.num)}" data-track-order-phone="${escapeAttr(o.phone||'')}" data-close-confirmation="1">${ic('receipt',15)} Suivre ma commande</button>
      <button type="button" class="btn btn-outline" data-review-order-num="${escapeAttr(o.num)}" data-close-confirmation="1">${ic('star',15)} Avis client</button>
    </div>`;
  hydrateIcons(document.getElementById('confirmationBody'));
}
