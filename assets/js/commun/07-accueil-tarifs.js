/* TerangaResto — 07-accueil-tarifs (niveau commun). Extrait de index.html (a816971), ordre d'origine conservé. */

/* ---------------- LANDING: features & steps ---------------- */
const FEATURES = [
  ['rocket','Création rapide',"Créez votre restaurant, ajoutez votre logo et publiez votre menu en quelques minutes."],
  ['utensils','Menu numérique',"Un catalogue de produits organisé par catégories, avec photos, prix et variantes."],
  ['qrcode','QR Code',"Chaque restaurant reçoit son propre QR Code, prêt à imprimer et à poser sur les tables."],
  ['bag','Commandes',"Sur place, à emporter ou en livraison — recevez et suivez chaque commande en temps réel."],
  ['card','Paiements',"Wave, Orange Money, espèces ou paiement à la livraison — vous choisissez."],
  ['dashboard','Gestion complète',"Personnel, permissions, bibliothèque de médias, paramètres — tout depuis un seul tableau de bord."],
];
const STEPS = [
  ['Créez votre restaurant',"Nom, type de restaurant, adresse — la base de votre espace en une minute."],
  ['Personnalisez votre menu',"Choisissez un thème, vos couleurs, votre logo et votre couverture."],
  ['Ajoutez vos produits',"Depuis zéro ou depuis les plats prédéfinis, en quelques clics."],
  ['Configurez vos paiements',"Wave, Orange Money, espèces ou carte — activez ce que vous acceptez."],
  ['Recevez votre QR Code',"Généré automatiquement, prêt à imprimer et à poser sur vos tables."],
  ['Partagez votre site',"Votre lien public est prêt à être diffusé à vos clients."],
  ['Recevez et gérez vos commandes',"Suivez chaque commande en temps réel depuis votre tableau de bord."],
];

const FAQ_ITEMS = [
  ['Comment créer mon restaurant ?', "Cliquez sur « Créer mon restaurant », créez votre compte puis suivez l'assistant : informations du restaurant, thème, configuration et abonnement. Votre site est prêt en quelques minutes."],
  ['Combien de temps faut-il pour créer mon site ?', "La plupart des restaurateurs terminent la configuration initiale — nom, thème, premiers produits — en moins de 10 minutes. Vous pourrez toujours l'enrichir ensuite."],
  ['Puis-je utiliser un QR Code ?', "Oui. Chaque restaurant reçoit automatiquement son propre QR Code, généré dès la publication, pointant directement vers votre site public."],
  ['Comment recevoir les commandes ?', "Les commandes arrivent en temps réel dans la section Commandes de votre tableau de bord, avec une notification à chaque nouvelle commande."],
  ['Quels moyens de paiement sont disponibles ?', "Wave, Orange Money, carte bancaire, espèces et paiement à la livraison. Vous choisissez ceux que vous acceptez depuis Paramètres → Paiements."],
  ['Puis-je modifier mon menu ?', "Oui, à tout moment. Ajoutez, modifiez, désactivez ou supprimez vos produits et catégories depuis la section Produits."],
  ['Puis-je changer mon thème ?', "Oui. Depuis Paramètres → Thème, votre choix s'applique immédiatement à votre site public."],
  ['Puis-je utiliser TerangaResto depuis mon téléphone ?', "Oui, le tableau de bord est pensé mobile en priorité : vous pouvez gérer commandes, produits et paramètres entièrement depuis votre smartphone."],
  ['Quelle est la différence entre Starter et Premium ?', "Starter couvre l'essentiel (catalogue, QR Code, commandes). Premium débloque en plus Wave et Orange Money, la gestion du personnel et les analyses avancées."],
];

let faqOpenIndex = null;
function renderFaq(){
  document.getElementById('faqAccordion').innerHTML = FAQ_ITEMS.map(([q,a],i)=>{
    const open = faqOpenIndex===i;
    return `<div class="card" style="margin-bottom:10px;overflow:hidden;">
      <button onclick="toggleFaq(${i})" class="flex items-center justify-between w-full" style="padding:16px 18px;text-align:left;">
        <span style="font-size:13.5px;font-weight:600;padding-right:12px;">${q}</span>
        <span style="color:var(--ink-faint);flex-shrink:0;">${ic(open?'chevronUp':'chevronDown',16)}</span>
      </button>
      ${open?`<div style="padding:0 18px 16px;font-size:13px;color:var(--ink-soft);line-height:1.6;">${a}</div>`:''}
    </div>`;
  }).join('');
  hydrateIcons(document.getElementById('faqAccordion'));
}
renderFaq();

document.getElementById('featuresGrid').innerHTML = FEATURES.map(([icon,title,text])=>`
  <div class="card" style="padding:22px;">
    ${icBadge(icon,{size:40,bg:'rgba(232,135,30,.12)',color:'var(--amber-deep)'})}
    <div style="margin-top:14px;"></div>
    <h3 class="font-display" style="font-size:17px;margin-bottom:6px;">${title}</h3>
    <p style="font-size:13.5px;color:var(--ink-soft);line-height:1.5;">${text}</p>
  </div>`).join('');

document.getElementById('stepsGrid').innerHTML = STEPS.map(([title,text],i)=>`
  <div>
    <span class="font-display" style="font-size:34px;color:rgba(232,135,30,.4);">${String(i+1).padStart(2,'0')}</span>
    <h3 class="font-display" style="font-size:17px;margin:8px 0 6px;">${title}</h3>
    <p style="font-size:13.5px;color:var(--ink-soft);line-height:1.5;">${text}</p>
  </div>`).join('');

/* ---------------- PRICING ---------------- */
const PLANS = [
  {code:'free',name:'Gratuit',tagline:'Pour découvrir TerangaResto et publier votre premier menu.',monthly:0,yearly:0,duration:'10 jours',
   features:['Site restaurant','QR Code','Jusqu\'à 5 catalogues','Jusqu\'à 10 produits','Gestion de base du restaurant']},
  {code:'starter',name:'Starter',tagline:'Pour un restaurant qui commence réellement à vendre et à gérer ses commandes.',monthly:STARTER_PRICE,yearly:Math.round(STARTER_PRICE*12*0.84),
   features:['1 restaurant','Catalogue et commandes sans limite','QR Code personnalisé','Paiement à la livraison et espèces','Gestion essentielle du restaurant']},
  {code:'pro',name:'Premium',tagline:'Pour un restaurant qui veut toutes les fonctionnalités avancées.',monthly:PREMIUM_PRICE,yearly:Math.round(PREMIUM_PRICE*12*0.84),
   features:['Tout Starter','Paiements Wave et Orange Money','Gestion du personnel et des permissions','Analyses avancées','Livraison configurable']},
];

function renderPricing(){
  const lm=document.getElementById('periodLabelM');
  const ly=document.getElementById('periodLabelY');
  if(lm){
    lm.style.background = state.yearly ? 'transparent' : 'var(--amber-deep)';
    lm.style.color = state.yearly ? '#000' : '#fff';
    lm.setAttribute('aria-pressed', state.yearly ? 'false' : 'true');
  }
  if(ly){
    ly.style.background = state.yearly ? 'var(--amber-deep)' : 'transparent';
    ly.style.color = state.yearly ? '#fff' : '#000';
    ly.setAttribute('aria-pressed', state.yearly ? 'true' : 'false');
  }
  const discountBadge = document.getElementById('periodDiscountBadge');
  if(discountBadge){
    discountBadge.textContent = 'Économisez 16 %';
    discountBadge.style.color = '#008000';
    discountBadge.style.borderColor = state.yearly ? '#008000' : 'rgba(255,255,255,.45)';
  }
  const offerNote = document.getElementById('domainOfferRuleNote');
  if(offerNote){
    offerNote.style.border = `1.5px solid ${state.yearly ? 'var(--amber)' : '#D85C5C'}`;
    offerNote.style.background = state.yearly ? 'rgba(232,135,30,.06)' : 'transparent';
    offerNote.innerHTML = state.yearly
      ? '<b style="color:var(--ink);">🎁 Domaine personnalisé offert avec Premium annuel.</b> Un domaine offert pendant 1 an.'
      : '<b style="color:var(--ink);">Domaine personnalisé non inclus.</b> Disponible uniquement avec Premium annuel. Vous pouvez acheter un domaine séparément en abonnement mensuel.';
  }
  document.getElementById('pricingCards').innerHTML = PLANS.map(p=>{
    const isPro = p.code==='pro';
    const isFree = p.code==='free';
    const monthlyEq = state.yearly ? Math.round(p.yearly/12) : p.monthly;
    const ctaLabel = isFree
      ? 'Commencer gratuitement'
      : (state.yearly ? `Choisir ${p.name} — ${fmt(p.yearly)} / an` : `Choisir ${p.name} — ${fmt(p.monthly)} / mois`);
    const giftBlock = isPro ? `
      <div class="tr-domain-gift ${state.yearly?'annual':'monthly'}" style="margin-top:16px;padding:12px 13px;border-radius:13px;border:1.5px solid ${state.yearly?'var(--amber)':'#D85C5C'};background:${state.yearly?'rgba(232,135,30,.10)':'transparent'};">
        <div style="display:flex;align-items:flex-start;gap:9px;">
          <span style="flex-shrink:0;display:flex;color:${state.yearly?'var(--amber)':'#D85C5C'};">${ic('gift',18)}</span>
          <div>
            <p style="font-size:12px;font-weight:700;color:${isPro?'rgba(251,243,228,.95)':'var(--ink)'};">${state.yearly?'Domaine personnalisé offert avec Premium annuel.':'Domaine personnalisé non inclus.'}</p>
            <p style="font-size:10.8px;line-height:1.45;margin-top:3px;color:${isPro?'rgba(251,243,228,.72)':'var(--ink-soft)'};">${state.yearly?'Un domaine offert pendant 1 an.':'Disponible uniquement avec Premium annuel. Vous pouvez acheter un domaine séparément en abonnement mensuel.'}</p>
          </div>
        </div>
      </div>` : '';
    return `
    <div class="pricing-plan-card ${isPro?'':'card'}" style="position:relative;padding:32px;border-radius:24px;display:flex;flex-direction:column;height:100%;${isPro?'background:var(--ink);color:var(--cream);box-shadow:0 20px 50px rgba(43,24,16,.15);':''}">
      ${isPro?'<span class="pill" style="position:absolute;top:-12px;left:28px;background:var(--amber);color:#fff;">Le plus choisi</span>':''}
      <h3 class="font-display" style="font-size:22px;margin-bottom:4px;">${p.name}</h3>
      <p style="font-size:13px;margin-bottom:22px;color:${isPro?'rgba(251,243,228,.7)':'var(--ink-soft)'};min-height:36px;">${p.tagline}</p>
      ${isFree ? `
      <div class="font-tabular font-display" style="font-size:32px;">0 FCFA</div>
      <p style="font-size:11.5px;margin:6px 0 20px;color:var(--amber-deep);font-weight:600;">Essai de ${p.duration}</p>` : `
      <div class="font-tabular font-display" style="font-size:32px;">${fmt(monthlyEq)}<span style="font-size:13px;font-weight:400;color:${isPro?'rgba(251,243,228,.6)':'var(--ink-faint)'};"> / mois</span></div>
      <p style="font-size:11.5px;margin:6px 0 20px;color:${isPro?'rgba(251,243,228,.6)':'var(--ink-faint)'};">${state.yearly?('Facturé '+fmt(p.yearly)+' / an'):'&nbsp;'}</p>`}
      <div class="flex-col gap-2" style="margin-bottom:10px;flex:1;">
        ${p.features.map(f=>`<div class="flex items-center gap-2" style="font-size:13.5px;"><span style="color:${isPro?'var(--amber)':'var(--forest)'};display:flex;flex-shrink:0;">${ic('check',15)}</span><span style="color:${isPro?'rgba(251,243,228,.9)':'var(--ink-soft)'};">${f}</span></div>`).join('')}
      </div>
      ${giftBlock}
      <button class="pricing-plan-cta btn ${isPro?'btn-secondary':'btn-outline'} btn-lg w-full" onclick="startOnboarding('${p.code}')" style="margin-top:18px;">${ctaLabel}</button>
      ${!isFree?`<p style="font-size:10.5px;text-align:center;margin-top:10px;color:${isPro?'rgba(251,243,228,.55)':'var(--ink-faint)'};">Paiement immédiat par PayTech — aucun essai gratuit sur ce forfait</p>`:''}
    </div>`;
  }).join('');
}

/* Déplacé du niveau gestionnaire (29/11) : utilisé par l'accueil public sans session,
   texte inchangé. */
function toggleFaq(i){ faqOpenIndex = faqOpenIndex===i ? null : i; renderFaq(); }

function setPricingPeriod(period){
  state.yearly = period === 'annual';
  renderPricing();
}

function togglePeriod(){
  setPricingPeriod(state.yearly ? 'monthly' : 'annual');
}
