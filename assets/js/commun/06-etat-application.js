/* TerangaResto — 06-etat-application (niveau commun). Extrait de index.html (a816971), ordre d'origine conservé. */

/* ============================================================
   TERANGARESTO — DÉMO INTERACTIVE (données fictives, en mémoire)
   ============================================================ */

/* ---------------- FILTRE DE PÉRIODE — partagé par Vue d'ensemble,
   Analyses, Caisse et Comptabilité. Change réellement les données
   affichées ; jamais décoratif. ---------------- */
/* ---------------- RÔLES ET PERMISSIONS ----------------
   IMPORTANT — honnêteté sur la portée de cette démo : ce fichier est un
   aperçu HTML autonome, sans backend ni base de données. Le filtrage de
   menu ci-dessous est une VRAIE logique d'interface (le menu change
   réellement selon le rôle simulé), mais ce n'est PAS une sécurité
   réelle — n'importe qui avec les outils de développement du navigateur
   pourrait la contourner. La sécurité réelle (comptes uniques, sessions,
   e-mails d'invitation, isolation multi-restaurant au niveau base de
   données) existe déjà dans la vraie application Next.js + Supabase
   livrée séparément, où elle est appliquée par de vraies politiques RLS
   côté serveur, pas par du JavaScript côté client. */
const ROLE_SECTIONS = {
  'Administrateur': ['overview','orders','products','inventory','pos','analytics','accounting','categories','variants','payments','customers','qrcode','staff','library','settings'],
  'Gestionnaire': ['overview','orders','products','inventory','categories','variants','analytics','customers','library'],
  'Caissier': ['pos','orders'],
  'Cuisine': ['orders'],
};
let simulatedRole = null; // null = Administrateur (propriétaire), sinon un des STAFF_ROLES
let simulatedPermissions = null; // permissions réellement associées au rôle affiché
let realAccessRole = 'Administrateur';
let realAccessPermissions = null;
let realAccessKind = 'owner';

function canSeeSection(key){
  if(realAccessKind === 'staff'){
    const perms = realAccessPermissions || ROLE_SECTIONS[realAccessRole] || [];
    return perms.includes(key);
  }
  if(!simulatedRole) return true;
  if(simulatedPermissions) return simulatedPermissions.includes(key);
  return (ROLE_SECTIONS[simulatedRole]||[]).includes(key);
}

let dashPeriod = 'today';
let dashPeriodFrom = '';
let dashPeriodTo = '';
const PERIOD_LABELS_DASH = {today:"Aujourd'hui", yesterday:'Hier', '7d':'7 derniers jours', '30d':'30 derniers jours', custom:'Période personnalisée'};

/* Catalogue vide au départ — un restaurant qui vient d'être créé n'a
   réellement aucun produit tant que le restaurateur n'en ajoute pas,
   que ce soit manuellement ou depuis la Plats prédéfinis
   (LIBRARY_ITEMS, plus bas, reste un catalogue de référence à part :
   ce n'est jamais la liste de produits du restaurant lui-même). */
const PRODUCTS = [];

/* Plats prédéfinis — importée depuis l'export produits fourni.
   Ce sont des données de référence en LECTURE SEULE : ajouter un produit
   depuis les plats prédéfinis crée une COPIE indépendante dans PRODUCTS ; modifier
   ou supprimer cette copie ne touche jamais aux entrées ci-dessous. */
const LIBRARY_ITEMS = [
  {name:'amberger',desc:'',price:3000,cat:'plats',prep:20,photo:'https://cdn.shopify.com/s/files/1/0696/6768/4540/files/435f51ca-e0be-4464-b3b4-38f2b7a10e41.jpg?v=1785949962'},
  {name:'Attiéké Poisson',desc:'',price:3000,cat:'plats',prep:20,photo:'https://cdn.shopify.com/s/files/1/0696/6768/4540/files/4ae03a0f-a1e6-485d-ab08-a4bf4f97ca80.jpg?v=1785952057'},
  {name:'beignet dougoup',desc:'',price:1000,cat:'desserts',prep:5,photo:'https://cdn.shopify.com/s/files/1/0696/6768/4540/files/14cabf01-7be3-4563-9552-74412c5bbf24.jpg?v=1785949794'},
  {name:'Beignets Farine',desc:'',price:1000,cat:'desserts',prep:5,photo:'https://cdn.shopify.com/s/files/1/0696/6768/4540/files/0b708fed-1018-457f-95b9-51204e48bef4.jpg?v=1785949031'},
  {name:'Beignets Recipe',desc:'',price:1000,cat:'desserts',prep:5,photo:'https://cdn.shopify.com/s/files/1/0696/6768/4540/files/567fc517-c615-44dd-9126-47074e119bcb.jpg?v=1785949159'},
  {name:'C\'est bon',desc:'',price:3000,cat:'plats',prep:20,photo:'https://cdn.shopify.com/s/files/1/0696/6768/4540/files/04cc262e-3d12-4ecf-81cb-a7bbc3076d4e.jpg?v=1785947495'},
  {name:'café touba',desc:'',price:500,cat:'boissons',prep:5,photo:'https://cdn.shopify.com/s/files/1/0696/6768/4540/files/3d8dff86-995d-4cb4-93ff-a121bae2220f.jpg?v=1785948689'},
  {name:'Canette Red Bull',desc:'',price:1500,cat:'boissons',prep:5,photo:'https://cdn.shopify.com/s/files/1/0696/6768/4540/files/73f95f38-9c7b-4bee-95d2-19c7fa15bb85.jpg?v=1785972096'},
  {name:'DIBI',desc:'',price:4000,cat:'grillades',prep:20,photo:'https://cdn.shopify.com/s/files/1/0696/6768/4540/files/e24aed35-d989-4852-aff1-ffb370273995.jpg?v=1785950116'},
  {name:'domoda boulette',desc:'',price:3000,cat:'plats',prep:20,photo:'https://cdn.shopify.com/s/files/1/0696/6768/4540/files/c07dbc75-7135-4fab-8ebd-86e54f350ad3.png?v=1785947839'},
  {name:'fataya',desc:'',price:3000,cat:'plats',prep:20,photo:'https://cdn.shopify.com/s/files/1/0696/6768/4540/files/52e7e906-c3ca-4f4f-942d-2b09c084cf75.jpg?v=1785949371'},
  {name:'firire',desc:'',price:3000,cat:'plats',prep:20,photo:'https://cdn.shopify.com/s/files/1/0696/6768/4540/files/e29161d4-1234-4cdf-a54e-00dee8437e67.jpg?v=1785953591'},
  {name:'gâteau',desc:'',price:1500,cat:'desserts',prep:5,photo:'https://cdn.shopify.com/s/files/1/0696/6768/4540/files/816c9192-993b-4cb5-b285-79ce909e2b1c.jpg?v=1785951530'},
  {name:'jus bouye',desc:'',price:600,cat:'boissons',prep:5,photo:'https://cdn.shopify.com/s/files/1/0696/6768/4540/files/f25b7482-eaf4-4b72-813a-68a7681ba6bc.jpg?v=1785946977'},
  {name:'jus dakhar',desc:'',price:600,cat:'boissons',prep:5,photo:'https://cdn.shopify.com/s/files/1/0696/6768/4540/files/bc0f1ab6-c55b-40ce-a21a-4ca05762adeb.jpg?v=1785947032'},
  {name:'jus ginger',desc:'',price:600,cat:'boissons',prep:5,photo:'https://cdn.shopify.com/s/files/1/0696/6768/4540/files/b2c633cc-e076-4aed-81e1-d051060e6249.jpg?v=1785947073'},
  {name:'Jus Guitakh',desc:'',price:600,cat:'boissons',prep:5,photo:'https://cdn.shopify.com/s/files/1/0696/6768/4540/files/aff6cd91-2ac9-463d-b1ab-3c11592fd5af.jpg?v=1785946759'},
  {name:'Jus limo',desc:'',price:600,cat:'boissons',prep:5,photo:'https://cdn.shopify.com/s/files/1/0696/6768/4540/files/2df19c0d-8bd3-4742-ba55-e188b28be7d3.jpg?v=1785946916'},
  {name:'kouss kouss',desc:'',price:3000,cat:'plats',prep:20,photo:'https://cdn.shopify.com/s/files/1/0696/6768/4540/files/f3bd619b-64e9-4509-b63b-51ee54aefb59.jpg?v=1785947987'},
  {name:'LAKH',desc:'',price:1000,cat:'desserts',prep:5,photo:'https://cdn.shopify.com/s/files/1/0696/6768/4540/files/9e785dfc-b226-4bb0-b7f5-e0160b36a3d6.jpg?v=1785954246'},
  {name:'Lakh Neuteuri',desc:'',price:3000,cat:'plats',prep:20,photo:'https://cdn.shopify.com/s/files/1/0696/6768/4540/files/174d7330-8091-43c7-977e-4727f9d951bb.jpg?v=1785954393'},
  {name:'Lakhou Bissap',desc:'',price:3000,cat:'plats',prep:20,photo:'https://cdn.shopify.com/s/files/1/0696/6768/4540/files/abaf7744-3119-421d-88a1-f4b2a7ca5daa.jpg?v=1785954844'},
  {name:'Latchiri',desc:'',price:800,cat:'desserts',prep:5,photo:'https://cdn.shopify.com/s/files/1/0696/6768/4540/files/1f0ea53f-8351-4c18-a209-0ebb8da6c5f8.jpg?v=1785960842'},
  {name:'Macaroni',desc:'',price:2000,cat:'plats',prep:20,photo:'https://cdn.shopify.com/s/files/1/0696/6768/4540/files/8a44fb1f-e9f6-407a-a9b3-0f065b72d9e5.jpg?v=1785970932'},
  {name:'Mafé',desc:'',price:3000,cat:'plats',prep:20,photo:'https://cdn.shopify.com/s/files/1/0696/6768/4540/files/152663a3-d620-48d2-b683-e35180cb4932.jpg?v=1785947763'},
  {name:'mbakhal',desc:'',price:3000,cat:'plats',prep:20,photo:'https://cdn.shopify.com/s/files/1/0696/6768/4540/files/164913a4-fecd-4c14-8027-acb527711bd9.jpg?v=1785947656'},
  {name:'Mborokhé',desc:'',price:3000,cat:'plats',prep:20,photo:'https://cdn.shopify.com/s/files/1/0696/6768/4540/files/349bde99-9cf4-49b2-9b9b-cf92dcd30f6d.jpg?v=1785953198'},
  {name:'Mojito',desc:'',price:3000,cat:'boissons',prep:5,photo:'https://cdn.shopify.com/s/files/1/0696/6768/4540/files/69e9c444-9deb-4115-9c2a-ab4931defd46.jpg?v=1785970053'},
  {name:'ngalakh',desc:'',price:1000,cat:'desserts',prep:5,photo:'https://cdn.shopify.com/s/files/1/0696/6768/4540/files/17623045-2930-464a-bd81-326ce1e38bfc.jpg?v=1785948988'},
  {name:'Sandwich Au Poulet',desc:'',price:2000,cat:'plats',prep:20,photo:'https://cdn.shopify.com/s/files/1/0696/6768/4540/files/dc5f0dd5-10eb-4614-801f-c3bb64de2e5a.jpg?v=1785950928'},
  {name:'Souloukhou',desc:'',price:3000,cat:'plats',prep:20,photo:'https://cdn.shopify.com/s/files/1/0696/6768/4540/files/6d20256d-15b7-49e5-93cf-e2bc2c184bf8.jpg?v=1785952372'},
  {name:'soupe kandia',desc:'',price:3000,cat:'plats',prep:20,photo:'https://cdn.shopify.com/s/files/1/0696/6768/4540/files/ccd489ea-4c3b-4415-a667-44bb63cacfbc.jpg?v=1785947925'},
  {name:'Soupe YEL',desc:'',price:3000,cat:'plats',prep:20,photo:'https://cdn.shopify.com/s/files/1/0696/6768/4540/files/7a2c0248-8bde-4a83-bde7-e2eacdb9bfa5.jpg?v=1785952757'},
  {name:'Spaghetty',desc:'',price:2000,cat:'plats',prep:20,photo:'https://cdn.shopify.com/s/files/1/0696/6768/4540/files/3b958f9c-4f23-420f-b319-964453cf4dee.jpg?v=1785971414'},
  {name:'Tacos',desc:'',price:3000,cat:'plats',prep:20,photo:'https://cdn.shopify.com/s/files/1/0696/6768/4540/files/5cfbe3eb-8f05-46d7-9340-f580e6dcbc57.jpg?v=1785950240'},
  {name:'Tacos de poulet',desc:'',price:3000,cat:'plats',prep:20,photo:'https://cdn.shopify.com/s/files/1/0696/6768/4540/files/411ce9f4-de0a-4738-a57b-b26c3bb719bc.jpg?v=1785950533'},
  {name:'thiakry',desc:'',price:1000,cat:'desserts',prep:5,photo:'https://cdn.shopify.com/s/files/1/0696/6768/4540/files/0fba0878-af51-4d6b-b4b6-6ef7c484de13.jpg?v=1785948941'},
  {name:'thiebou dieune bou khonk',desc:'',price:3000,cat:'plats',prep:20,photo:'https://cdn.shopify.com/s/files/1/0696/6768/4540/files/4fb4eb75-c0dc-4458-a741-684f5d4c81c3.png?v=1785947435'},
  {name:'thiebou dieune bou wekh',desc:'',price:3000,cat:'plats',prep:20,photo:'https://cdn.shopify.com/s/files/1/0696/6768/4540/files/2d5b3c8b-5f04-4b75-838d-e41fb3d5576a.jpg?v=1785947306'},
  {name:'thiere',desc:'',price:500,cat:'plats',prep:5,photo:'https://cdn.shopify.com/s/files/1/0696/6768/4540/files/90b873d4-75f1-4c1e-9216-aaaaadc93e4f.jpg?v=1785948263'},
  {name:'vermicelle Poulet',desc:'',price:3000,cat:'plats',prep:20,photo:'https://cdn.shopify.com/s/files/1/0696/6768/4540/files/6adf4ad9-d3b3-4c37-82d4-1c6a86811fdb.jpg?v=1785970251'},
  {name:'WASS',desc:'',price:500,cat:'boissons',prep:5,photo:'https://cdn.shopify.com/s/files/1/0696/6768/4540/files/d377ade4-69d4-4e7e-8a64-58cc325b744b.jpg?v=1785951861'},
  {name:'Yassa poulet',desc:'',price:3000,cat:'plats',prep:20,photo:'https://cdn.shopify.com/s/files/1/0696/6768/4540/files/09a09680-d2ed-49ba-a2d8-133d55ab6f6a.png?v=1785947553'},
];
const CAT_LABELS = {plats:'Plats sénégalais',grillades:'Grillades',desserts:'Desserts',boissons:'Boissons'};

/* Horodatage réel des commandes — calculé par rapport à "maintenant" pour
   que la démo reste cohérente peu importe quand elle est ouverte. Toute
   nouvelle commande passée depuis le site public (voir submitOrder) est
   ajoutée à ce même tableau avec un vrai timestamp, ce qui la fait
   immédiatement apparaître dans le tableau de bord — commandes, chiffre
   d'affaires, clients, ventes par produit, tout provient de cette seule
   source de données. */
function timeAgo(date){
  const diffMs = Date.now() - date.getTime();
  const mins = Math.floor(diffMs/60000);
  if(mins < 1) return "à l'instant";
  if(mins < 60) return `il y a ${mins} min`;
  const hrs = Math.floor(mins/60);
  if(hrs < 24) return `il y a ${hrs} h`;
  const days = Math.floor(hrs/24);
  if(days === 1) return 'hier';
  return `il y a ${days} j`;
}

/* Aucune donnée fictive de départ : commandes, personnel et avis
   n'existent que lorsqu'une vraie action a lieu dans cette session
   (commande passée sur le site public, invitation envoyée depuis
   Personnel). Un restaurant qui vient d'être créé démarre à zéro,
   exactement comme dans la vraie application. */
const DEMO_ORDERS = [];

const DEMO_STAFF = [];

const PAYMENT_LABELS = {wave:'Wave',orange_money:'Orange Money',cash:'Espèces',on_delivery:'Paiement à la livraison',card:'Carte bancaire',credit_card:'Carte bancaire',bank_card:'Carte bancaire'};
const ORDER_STATUS_LABELS = {new:'Nouvelle',preparing:'En préparation',ready:'Prête',delivering:'En livraison',completed:'Terminée',cancelled:'Annulée'};
const ORDER_STATUS_TONE = {new:'amber',preparing:'amber',ready:'forest',delivering:'forest',completed:'ink',cancelled:'terracotta'};
/* Action suivante UNIQUE pour le restaurateur — jamais plusieurs
   boutons de statut affichés en même temps. S'adapte automatiquement
   au type de commande : une commande à emporter/sur place passe
   directement de "Prête" à "Terminée" (pas d'étape "En livraison"),
   une livraison passe par "En livraison" avant "Terminée". */
function isDeliveryOrder(type){ return /livraison/i.test(type||''); }
const PAY_STATUS_LABELS = {paid:'Payé',pending:'En attente',failed:'Échoué'};
const PAY_STATUS_TONE = {paid:'forest',pending:'amber',failed:'terracotta'};
const CAT_ICON = {plats:'utensils',grillades:'flame',desserts:'cake',boissons:'cup'};
/* Équivalent FontAwesome (utilisé dans le thème public .tg-classic, qui
   charge FontAwesome, contrairement au reste du tableau de bord qui
   utilise le jeu d'icônes SVG maison). */
const CAT_FA_ICON = {plats:'fa-utensils',grillades:'fa-fire',desserts:'fa-ice-cream',boissons:'fa-mug-hot'};
const DAY_LABELS_FULL = ['Lundi','Mardi','Mercredi','Jeudi','Vendredi','Samedi','Dimanche'];

/* ---------------- RÉGLAGES DU RESTAURANT (source unique de vérité) ----------------
   Tout ce que le restaurateur modifie dans Paramètres se lit ici, et le site
   public (renderStorefrontHero) se ré-affiche à partir de cet objet — c'est
   ce qui rend la synchronisation tableau de bord → site public réelle.
   Les valeurs par défaut sont des FONCTIONS (jamais un objet/tableau
   partagé) : chaque appel renvoie une copie neuve, pour qu'un restaurant
   chargé plus tard dans le même onglet ne puisse jamais muter en place
   les horaires/livraison/réseaux d'un restaurant chargé précédemment. */
function defaultHours(){
  return DAY_LABELS_FULL.map((d,i)=>({open:true, from: i>=5?'12:00':'11:00', to: i>=5?'23:00':'22:00'}));
}
function defaultDelivery(){
  return {
    enabled:true, fee:1000, min:2000,
    modes:{
      own:{enabled:true, allowCashOnDelivery:true},
      express:{enabled:false, fee:1500},
    },
    zones:[{id:'zone-general',name:'Zone générale',fee:1000,enabled:true}],
  };
}
function defaultSocial(){
  return {
    whatsapp:{enabled:false, value:''},
    instagram:{enabled:false, value:''},
    tiktok:{enabled:false, value:''},
    facebook:{enabled:false, value:''},
    galleryPhotos:[],
  };
}
const RESTAURANT = {
  created:false, // devient true uniquement après une vraie création via l'onboarding
  createdAt:null, // vraie date de création — sert de base réelle au compteur d'essai gratuit
  name:'',
  slug:'',
  type:'',
  logoDataUrl:null, coverDataUrl:null,
  galleryPhotos:[],
  primary:'#E8871E', secondary:'#1F6B45', textColor:'#2B1810',
  address:'', city:'', phone:'',
  hours: defaultHours(),
  delivery: defaultDelivery(),
  social: defaultSocial(),
  showMap:false,
  mapsLink:'',
  notificationsEnabled:true,
  aiEnabled:null,
  orderNotificationEmail:'',
  orderNotificationEmailVerified:false,
  orderNotificationEmailPending:'',
  orderNotificationChannel:'whatsapp',
  orderNotificationWhatsappRecipients:[],
  isPublished:false, // le site public n'est visible aux clients qu'une fois publié (bouton "Publier" dans Paramètres)
  heroTitle:'', heroSubtitle:'', // vides = texte générique honnête utilisé côté client (voir renderStorefrontHero)
  subscriptionStatus:'trialing', // 'trialing' | 'active' | 'cancelled' | 'expired' — jamais 'active' sans action explicite du restaurateur, jamais via un faux paiement
  billingCycle:'monthly', // 'monthly' | 'annual'
  trialEndsAt:null,
  currentPeriodEnd:null,
  lastRenewedAt:null,
};

/* ---------------- MODES DE LIVRAISON — le paiement à la livraison n'est
   compatible qu'avec une remise physique réellement assurée par le
   restaurant. Le mode Express (coursier tiers) ne permet structurellement
   jamais l'encaissement à la remise ; seule la livraison assurée par le
   restaurant lui-même peut l'autoriser, et seulement si le restaurateur
   l'active explicitement. ---------------- */
/* ---------------- ESSAI GRATUIT — limites réelles, pas seulement
   affichées sur la page Tarifs. Le compteur se calcule à partir de la
   vraie date de création du restaurant (RESTAURANT.createdAt), jamais
   d'un nombre fictif. ---------------- */
const FREE_TRIAL_DAYS = 10;
const FREE_MAX_CATEGORIES = 5;
const FREE_MAX_PRODUCTS = 10;
const SUBSCRIPTION_PERIOD_DAYS = {monthly:30, annual:365};
/* Source UNIQUE des tarifs des forfaits payants — utilisée PARTOUT dans
   le fichier (page tarifs, onboarding, tableau de bord Abonnement,
   appel à la fonction Edge paytech-checkout). Ne jamais dupliquer ces
   valeurs ailleurs sous forme de nombre écrit en dur : c'est exactement
   ce genre de duplication qui avait laissé un ancien tarif figé quelque part
   alors que Starter utilisait une autre valeur. */
const STARTER_PRICE = 4000;
const PREMIUM_PRICE = 8000;

/* ---------------- ABONNEMENT — machine à états réelle, persistée dans
   Supabase (subscription_status / trial_ends_at / current_period_end).
   Aucun paiement réel n'existe dans ce fichier : "active" signifie
   uniquement "le restaurateur a choisi ce forfait", jamais "une somme
   a été prélevée". Les transitions dues au temps qui passe (trial ou
   période expirée) sont calculées à chaque chargement — pas de cron
   dans un fichier HTML autonome, donc pas de transition en arrière-plan
   pendant que personne n'a la page ouverte ; elle se met à jour dès que
   quelqu'un revient. ---------------- */
function computeEffectiveSubscriptionStatus(){
  const now = Date.now();
  // Règle absolue de l'essai Gratuit : tant que la vraie date de fin
  // d'essai est dans le futur, le site est en essai — même si une ancienne
  // valeur 'expired' est restée enregistrée par erreur. L'expiration n'est
  // prononcée qu'une fois la date réellement dépassée.
  if(RESTAURANT.trialEndsAt){
    if(now < RESTAURANT.trialEndsAt && (state.plan==='free' || !state.plan)){
      RESTAURANT.subscriptionStatus = 'trialing';
      return 'trialing';
    }
    if(now >= RESTAURANT.trialEndsAt && (RESTAURANT.subscriptionStatus==='trialing' || (state.plan==='free' || !state.plan))){
      RESTAURANT.subscriptionStatus = 'expired';
      return 'expired';
    }
  }
  if((RESTAURANT.subscriptionStatus==='active' || RESTAURANT.subscriptionStatus==='cancelled') && RESTAURANT.currentPeriodEnd && now > RESTAURANT.currentPeriodEnd){
    RESTAURANT.subscriptionStatus = 'expired';
  }
  return RESTAURANT.subscriptionStatus;
}
function isAccessBlocked(){
  return computeEffectiveSubscriptionStatus()==='expired';
}
/* Les fonctionnalités réservées à Premium ne se débloquent QUE si le
   paiement PayTech a été réellement confirmé (subscription_status
   passé à 'active' par le webhook — jamais par le simple fait d'avoir
   choisi "Premium" à l'inscription, qui met seulement plan='pro' en
   attente de paiement). Choisir Premium sans payer garde l'accès du
   forfait Gratuit jusqu'à confirmation réelle. */
function isPremiumActive(){
  return state.plan==='pro' && computeEffectiveSubscriptionStatus()==='active';
}

function enabledDeliveryModes(){
  if(!RESTAURANT.delivery.enabled) return [];
  const m = RESTAURANT.delivery.modes;
  return ['own','express'].filter(k => m[k] && m[k].enabled);
}
const DELIVERY_MODE_LABELS = {own:'Livraison du restaurant', express:'Livraison Express'};
function enabledDeliveryZones(){
  const zones=Array.isArray(RESTAURANT.delivery.zones)?RESTAURANT.delivery.zones:[];
  return zones.filter(z=>z && z.enabled!==false && String(z.name||'').trim());
}
function deliveryFeeFor(modeKey, zoneId){
  const zone = deliveryZoneById(zoneId);
  if(!zone) return 0;
  const zoneFee = Math.max(0, Number(zone.fee)||0);
  if(modeKey==='express') return zoneFee + Math.max(0, Number(RESTAURANT.delivery.modes.express.fee)||0);
  return zoneFee;
}
function deliveryZoneById(id){
  const wanted = String(id ?? '').trim();
  return enabledDeliveryZones().find(z=>String(z.id ?? '').trim()===wanted)||null;
}
function deliveryModeAllowsCashOnDelivery(modeKey){
  if(modeKey!=='own' && modeKey!=='express') return false;
  return !!RESTAURANT.delivery.modes.own.allowCashOnDelivery;
}
/* Les moyens de paiement réellement proposés au client = moyens activés
   par le restaurateur, filtrés par ce que le mode de commande / de
   livraison en cours permet réellement — jamais une liste statique.
   DISCONTINUED_PAYMENT_METHODS est une exclusion explicite, en plus de
   ne plus jamais être écrit nulle part : même si cette clé apparaissait
   un jour dans state.toggles par erreur, elle ne pourrait jamais être
   proposée au client. */
const DISCONTINUED_PAYMENT_METHODS = ['card'];
function availablePaymentMethods(){
  const enabled = ['wave','orange_money','cash','on_delivery']
    .filter(m=>state.toggles[m] && !DISCONTINUED_PAYMENT_METHODS.includes(m));
  return enabled.filter(m=>{
    if(PRO_ONLY_METHODS.includes(m) && !isPremiumActive()) return false;
    if(m === 'wave' && !isSafeHttpUrl(state.toggles.wave_link)) return false;
    if(m === 'orange_money' && !isSafeHttpUrl(state.toggles.orange_money_link)) return false;
    if(m === 'cash' && state.checkout.orderType === 'delivery') return false;
    if(m !== 'on_delivery') return true;
    if(state.checkout.orderType !== 'delivery') return false; // "à la livraison" n'a de sens que pour une livraison
    return deliveryModeAllowsCashOnDelivery(state.checkout.deliveryMode);
  });
}

function isOpenNow(){
  const now = new Date();
  const jsDay = now.getDay(); // 0=dimanche..6=samedi
  const idx = jsDay===0 ? 6 : jsDay-1; // convertit vers DAY_LABELS_FULL (0=Lundi..6=Dimanche)
  const h = RESTAURANT.hours[idx];
  if(!h || !h.open) return false;
  const cur = now.getHours()*60+now.getMinutes();
  const [fh,fm] = h.from.split(':').map(Number);
  const [th,tm] = h.to.split(':').map(Number);
  const from = fh*60+fm, to = th*60+tm;
  return to>from ? (cur>=from && cur<to) : (cur>=from || cur<to);
}

function whatsappLink(){
  const phone = normalizeTerangaPhoneValue(RESTAURANT.social.whatsapp.value);
  return phone ? `https://wa.me/${phone.replace(/^\+/,'')}` : '#';
}

/* Secours WhatsApp (30/11) — liens « wa.me » : ils n'envoient RIEN automatiquement. WhatsApp s'ouvre
   sur l'appareil de la personne qui clique, avec un message prérempli ; elle doit appuyer sur « Envoyer ».
   Ces liens n'interviennent qu'APRÈS l'enregistrement de la commande dans TerangaResto. */
function trNumeroWhatsappRestaurant(){
  const social = RESTAURANT.social && RESTAURANT.social.whatsapp && RESTAURANT.social.whatsapp.value;
  const n = normalizeTerangaPhoneValue(social || RESTAURANT.phone || '');
  return n ? n.replace(/^\+/,'') : '';
}
function trNumeroWhatsappClient(phone){
  const n = normalizeTerangaPhoneValue(phone || '');
  return n ? n.replace(/^\+/,'') : '';
}
function trLienWhatsapp(numero, texte){
  const t = encodeURIComponent(String(texte || '').slice(0, 1500));
  return numero ? `https://wa.me/${numero}?text=${t}` : `https://wa.me/?text=${t}`;
}
function trTexteCommandeWhatsapp(o, entete){
  const items = Array.isArray(o && o.items) ? o.items : [];
  const lignes = items.map(it => {
    const ancien = Array.isArray(it);
    const nom = String(ancien ? it[0] : (it && it.name) || 'Produit');
    const qte = Math.max(1, Number(ancien ? it[1] : it && it.qty) || 1);
    const variante = !ancien && it && it.variant ? ` (${it.variant})` : '';
    return `• ${nom}${variante} × ${qte}`;
  });
  const champs = [
    entete || '',
    `Commande #${o.num}`,
    o.client ? `Client : ${o.client}` : '',
    o.phone ? `Téléphone : ${o.phone}` : '',
    ...lignes,
    `Total : ${fmt(Number(o.total) || 0)}`,
    o.typeLabel ? `Type : ${o.typeLabel}` : '',
    o.address ? `Adresse : ${o.address}` : '',
    o.paymentLabel ? `Paiement : ${o.paymentLabel}` : '',
    o.notes ? `Notes : ${o.notes}` : ''
  ];
  return champs.filter(Boolean).join('\n');
}

/* Applique les couleurs de thème choisies aux variables CSS globales —
   c'est ce qui fait que changer de thème change RÉELLEMENT le site public,
   pas seulement une case colorée dans les paramètres. */
/* Couleurs du site public — choisies librement par le restaurateur
   (plus de thèmes prédéfinis). Appliquées en SCOPANT les variables CSS
   sur #view-storefront uniquement (jamais sur tout le document) : le
   tableau de bord, l'assistant de création et le site TerangaResto
   gardent leur propre identité, seule la boutique du restaurant change
   de couleurs. Le panier, le checkout et la confirmation sont tous des
   descendants DOM de #view-storefront, donc hérités automatiquement. */
function applyThemeColors(primary, secondary, textColor){
  RESTAURANT.primary = primary;
  RESTAURANT.secondary = secondary;
  if(textColor) RESTAURANT.textColor = textColor;
  const sf = document.getElementById('view-storefront');
  if(sf){
    sf.style.setProperty('--amber', primary);
    sf.style.setProperty('--amber-deep', shadeColor(primary,-18));
    sf.style.setProperty('--brand-secondary', secondary);
    sf.style.setProperty('--brand-secondary-deep', shadeColor(secondary,-15));
    const tc = RESTAURANT.textColor || '#2B1810';
    sf.style.setProperty('--ink', tc);
    sf.style.setProperty('--ink-soft', shadeColor(tc,55));
    sf.style.setProperty('--ink-faint', shadeColor(tc,78));
  }
  if(typeof renderStorefrontHero==='function') renderStorefrontHero();
  if(typeof updateFloatingCartButton==='function') updateFloatingCartButton();
}
function shadeColor(hex, percent){
  const f = parseInt(hex.slice(1),16), t = percent<0?0:255, p = Math.abs(percent)/100;
  const R = f>>16, G = f>>8&0x00FF, B = f&0x0000FF;
  const c = (v)=>Math.round((t-v)*p)+v;
  return '#'+(0x1000000 + c(R)*0x10000 + c(G)*0x100 + c(B)).toString(16).slice(1);
}

function toneClass(t){ return {amber:'pill-amber',forest:'pill-forest',terracotta:'pill-terracotta',neutral:'pill-neutral',ink:'pill-ink'}[t] || 'pill-neutral'; }
function fmt(n){ return new Intl.NumberFormat('fr-SN',{maximumFractionDigits:0}).format(Math.round(n)) + ' FCFA'; }

const MOBILE_PAY_WAVE_SRC = "/assets/images/paiement-mobile-wave.png?v=fd8007dc62";
const MOBILE_PAY_OM_SRC = "/assets/images/paiement-mobile-orange-money.png?v=5bb0af72e2";

function paymentMark(method,size){
  size = size||26;
  if(method==='wave') return `<img src="${WAVE_SRC}" style="width:${size}px;height:${size}px;object-fit:cover;border-radius:8px;">`;
  if(method==='orange_money') return `<span style="display:inline-flex;align-items:center;justify-content:center;width:${size}px;height:${size}px;background:#000;border-radius:8px;padding:2px;"><img src="${OM_SRC}" style="width:100%;height:100%;object-fit:contain;"></span>`;
  const map = {cash:'banknote',on_delivery:'bike'};
  return `<span style="display:inline-flex;align-items:center;justify-content:center;width:${size}px;height:${size}px;background:rgba(43,24,16,.06);border-radius:8px;color:var(--ink-soft);">${ic(map[method]||'card', Math.round(size*0.55))}</span>`;
}

/* ---------------- STATE ---------------- */
let RESTO_NAME = 'Votre restaurant';

const state = {
  view:'landing',
  cart:[], // {id,name,price,qty,variant,emoji}
  activeCategory:'all',
  storefrontSearch:'',
  yearly:true,
  dashSection:'overview',
  checkoutStep:0,
  checkout:{firstName:'',lastName:'',phone:'',orderType:'takeaway',table:'',address:'',notes:'',payment:null,deliveryMode:null,deliveryZone:null},
  lastOrder:null,
  toggles:{wave:false,orange_money:false,cash:true,on_delivery:true,wave_link:'',orange_money_link:''},
  plan:'starter', // 'starter' | 'pro' — débloqué uniquement après confirmation de paiement (même simulée en démo)
};

const PRO_ONLY_METHODS = ['wave','orange_money'];
const PRO_ONLY_LABEL = {wave:'Paiement Wave',orange_money:'Paiement Orange Money'};

function applyRestaurantName(name){
  RESTO_NAME = name || 'Votre restaurant';
  document.querySelectorAll('.resto-name').forEach(el => el.textContent = RESTO_NAME);
  // Le site public d'un restaurant est indépendant de la plateforme :
  // l'onglet du navigateur affiche uniquement son nom, jamais
  // "— TerangaResto" — cette mention ne reste que pour le tableau de
  // bord et les pages de la plateforme elle-même.
  document.title = state.view==='storefront' ? RESTO_NAME : RESTO_NAME + ' — TerangaResto';
}

function privacyPolicyHtml(){
  return `
    <div style="display:flex;align-items:center;gap:12px;justify-content:space-between;position:sticky;top:0;z-index:3;background:var(--surface);padding:2px 0 16px;border-bottom:1px solid var(--cream-line);">
      <button type="button" class="btn btn-outline btn-sm" onclick="closePrivacyPolicy()">${ic('arrowLeft',14)} Retour</button>
      <h1 id="privacyPolicyTitle" style="font-family:'Playfair Display',serif;font-size:22px;font-weight:700;text-align:center;margin:0;flex:1;">Politique de confidentialité</h1>
      <button type="button" onclick="closePrivacyPolicy()" aria-label="Fermer" style="width:34px;height:34px;border-radius:999px;border:1px solid var(--cream-line);background:var(--surface);color:var(--ink-soft);display:flex;align-items:center;justify-content:center;flex:0 0 34px;">${ic('x',15)}</button>
    </div>
    <article style="padding:22px 4px 8px;color:var(--ink);line-height:1.68;">
      <section style="margin-bottom:26px;">
        <h2 style="font-size:17px;font-weight:700;margin-bottom:9px;">Notre approche de la confidentialité</h2>
        <p>TerangaResto accorde de l’importance à une utilisation claire et responsable des informations nécessaires au fonctionnement de ses services. Les informations nécessaires peuvent être traitées dans le cadre des fonctionnalités utilisées et du service demandé.</p>
        <p style="margin-top:9px;">Les informations sont utilisées dans la mesure nécessaire au fonctionnement du service, à sa sécurité et aux fonctionnalités effectivement utilisées. Cette politique explique de manière générale comment ces informations peuvent intervenir lorsqu’un visiteur consulte un site de restaurant, passe une commande ou utilise les services proposés par TerangaResto.</p>
      </section>

      <section style="margin-bottom:26px;">
        <h2 style="font-size:17px;font-weight:700;margin-bottom:9px;">Commandes et informations nécessaires au service</h2>
        <p>Lorsqu’un client utilise le système de commande, certaines informations peuvent être nécessaires pour permettre l’exécution du service demandé. Les informations communiquées dans le cadre d’une commande peuvent être utilisées dans la mesure nécessaire à son traitement, à sa préparation, à sa livraison lorsqu’elle est proposée et aux communications nécessaires à son suivi.</p>
        <p style="margin-top:9px;">Le restaurant auprès duquel la commande est effectuée peut disposer des informations nécessaires à la préparation, à l’exécution, à la gestion, à la livraison lorsqu’elle est proposée et au suivi de la commande. Cette transmission constitue une conséquence normale du service demandé par le client.</p>
      </section>

      <section style="margin-bottom:26px;">
        <h2 style="font-size:17px;font-weight:700;margin-bottom:9px;">Notifications WhatsApp et Gmail</h2>
        <p>TerangaResto permet au restaurant de choisir un canal de notification pour recevoir les informations nécessaires relatives à ses nouvelles commandes. Les canaux concernés sont <strong>WhatsApp</strong> et <strong>Gmail</strong>.</p>
        <p style="margin-top:9px;">Lorsqu’un canal est activé, certaines informations nécessaires à la notification peuvent être transmises par ce canal afin de permettre au restaurant de recevoir les éléments utiles au traitement de ses nouvelles commandes.</p>
        <p style="margin-top:9px;">Lorsque aucun canal de notification n’est activé, aucune notification de nouvelle commande n’est envoyée par WhatsApp ou Gmail. Les données nécessaires au fonctionnement de la commande restent traitées par les systèmes nécessaires au service, conformément à l’architecture réelle de TerangaResto.</p>
      </section>

      <section style="margin-bottom:26px;">
        <h2 style="font-size:17px;font-weight:700;margin-bottom:9px;">Paiements</h2>
        <p>Lorsqu’un moyen de paiement électronique est utilisé, certaines informations nécessaires à l’opération peuvent être traitées par le prestataire de paiement concerné. Les modalités de traitement dépendent du service de paiement effectivement utilisé dans le cadre de la transaction.</p>
        <p style="margin-top:9px;">TerangaResto n’affirme pas conserver directement des données bancaires qui ne sont pas nécessaires à son propre fonctionnement. Les informations utiles au suivi de l’opération peuvent toutefois être traitées dans les systèmes nécessaires à la réalisation et à la confirmation du paiement.</p>
      </section>

      <section style="margin-bottom:26px;">
        <h2 style="font-size:17px;font-weight:700;margin-bottom:9px;">Services techniques</h2>
        <p>Pour assurer le fonctionnement de la plateforme, TerangaResto peut s’appuyer sur des services techniques nécessaires à l’hébergement, à la base de données, au stockage, aux paiements, aux communications, aux notifications, à la sécurité et à la disponibilité du service.</p>
        <p style="margin-top:9px;">Selon la fonctionnalité utilisée, certaines informations peuvent donc être traitées par les services techniques nécessaires à son exécution. Lorsqu’un fournisseur particulier n’est pas présenté ici, cette politique privilégie une description générale plutôt que l’invention d’une liste de prestataires qui pourrait devenir inexacte.</p>
      </section>

      <section style="margin-bottom:26px;">
        <h2 style="font-size:17px;font-weight:700;margin-bottom:9px;">Protection et sécurité</h2>
        <p>Des mesures techniques et organisationnelles sont mises en place pour protéger les informations contre les accès non autorisés, la perte, l’altération ou l’utilisation inappropriée. Ces mesures sont adaptées à la nature des services proposés et peuvent évoluer lorsque l’architecture ou les fonctionnalités évoluent.</p>
        <p style="margin-top:9px;">Aucun système ne permet de garantir une sécurité absolument parfaite. TerangaResto cherche néanmoins à limiter les risques liés au traitement des informations et à préserver leur confidentialité, leur intégrité et leur disponibilité dans le cadre des moyens raisonnablement applicables.</p>
      </section>

      <section style="margin-bottom:26px;">
        <h2 style="font-size:17px;font-weight:700;margin-bottom:9px;">Conservation</h2>
        <p>Les informations sont conservées pendant la durée nécessaire à leur finalité et, lorsque cela est applicable, pendant les périodes imposées par les obligations légales, administratives ou de sécurité. La durée peut donc varier selon la nature de l’information, la fonctionnalité concernée et les besoins de fonctionnement du service.</p>
        <p style="margin-top:9px;">TerangaResto évite de présenter une durée unique lorsque celle-ci n’est pas définie de manière uniforme par le système.</p>
      </section>

      <section style="margin-bottom:26px;">
        <h2 style="font-size:17px;font-weight:700;margin-bottom:9px;">Vos droits</h2>
        <p>Selon les conditions applicables, les utilisateurs peuvent disposer de droits concernant leurs informations personnelles, notamment des droits d’accès, de rectification, d’opposition ou de suppression, ainsi que de tout autre droit pertinent reconnu dans le contexte applicable.</p>
        <p style="margin-top:9px;">Toute demande peut être examinée en fonction de sa nature, des informations concernées et des obligations applicables. TerangaResto ne présente pas ici une procédure technique particulière qui ne serait pas effectivement disponible dans le service.</p>
      </section>

      <section style="margin-bottom:26px;">
        <h2 style="font-size:17px;font-weight:700;margin-bottom:9px;">Nous contacter</h2>
        <p>Pour toute question concernant la confidentialité ou l’utilisation des informations dans le cadre des services TerangaResto, vous pouvez contacter l’équipe à l’adresse <a href="mailto:terangaresto221@gmail.com" style="color:var(--amber-ink);text-decoration:underline;">terangaresto221@gmail.com</a> ou utiliser les réseaux officiels visibles sur les pages du site lorsqu’ils sont proposés comme moyen de contact.</p>
        <p style="margin-top:9px;font-weight:600;">Notre équipe est disponible pour vous répondre. Les réponses peuvent prendre jusqu’à 48 heures.</p>
      </section>

      <section style="margin-bottom:26px;">
        <h2 style="font-size:17px;font-weight:700;margin-bottom:9px;">Domaines personnalisés et DNS</h2>
        <p>La configuration d’un domaine personnalisé repose notamment sur sa configuration DNS. Après une configuration DNS correcte et les vérifications nécessaires, le domaine peut passer automatiquement à l’état actif lorsque les conditions techniques prévues par le service sont satisfaites.</p>
        <p style="margin-top:9px;">TerangaResto ne donne pas nécessairement au client une interface permettant de modifier librement tous les enregistrements DNS. Afin de limiter les erreurs susceptibles d’affecter le fonctionnement d’un domaine, certaines opérations DNS peuvent être accompagnées directement par l’équipe TerangaResto plutôt que d’être laissées à une modification libre depuis l’interface.</p>
        <p style="margin-top:9px;">Lorsqu’un client souhaite être accompagné pour la configuration de son domaine ou de ses DNS, il peut contacter directement TerangaResto. L’équipe peut accompagner la configuration et la vérification nécessaires. Les demandes d’assistance DNS peuvent prendre <strong>jusqu’à 72 heures</strong>.</p>
      </section>

      <section style="margin-bottom:18px;">
        <h2 style="font-size:17px;font-weight:700;margin-bottom:9px;">Évolution de cette politique</h2>
        <p>Cette politique peut évoluer lorsque le service évolue, que de nouvelles fonctionnalités sont ajoutées, que les modalités de traitement évoluent ou que les obligations applicables évoluent. Lorsqu’une mise à jour est publiée, la date de dernière mise à jour affichée ci-dessous est actualisée.</p>
      </section>

      <p style="font-size:11.5px;color:var(--ink-faint);padding-top:12px;border-top:1px solid var(--cream-line);">Dernière mise à jour : 19 septembre 2026</p>
    </article>`;
}

function openPrivacyPolicy(){
  if(document.getElementById('privacyPolicyOverlay')) return;
  const previousOverflow = document.body.style.overflow || '';
  const overlay = document.createElement('div');
  overlay.id = 'privacyPolicyOverlay';
  overlay.dataset.previousOverflow = previousOverflow;
  overlay.style.cssText='position:fixed;inset:0;z-index:1650;background:rgba(43,24,16,.32);display:flex;align-items:center;justify-content:center;padding:18px;box-sizing:border-box;';
  overlay.innerHTML = `
    <div class="card" role="dialog" aria-modal="true" aria-labelledby="privacyPolicyTitle" style="width:min(100%,920px);max-height:calc(100vh - 36px);overflow:hidden;display:flex;flex-direction:column;padding:20px 22px;box-shadow:0 24px 80px rgba(43,24,16,.24);">
      <div id="privacyPolicyContent" style="overflow:auto;-webkit-overflow-scrolling:touch;padding-right:4px;">${privacyPolicyHtml()}</div>
    </div>`;
  document.body.appendChild(overlay);
  document.body.style.overflow='hidden';
  const content = overlay.querySelector('#privacyPolicyContent');
  if(content) content.focus({preventScroll:true});
}

function closePrivacyPolicy(){
  const overlay = document.getElementById('privacyPolicyOverlay');
  if(!overlay) return;
  document.body.style.overflow = overlay.dataset.previousOverflow || '';
  overlay.remove();
}

/* ---------------- VIEW SWITCHING ---------------- */
function setView(view){
  if(view==='admin-console' && !trAdminSessionVerified){
    if(!currentUser)openLogin('login');
    else toast('Accès administrateur non vérifié côté serveur.');
    return;
  }
  if(view!=='storefront') unsubscribePublicRealtime();
  // Garde d'accès au tableau de bord : ne jamais rendre le vrai
  // contenu du dashboard pour quelqu'un qui n'est pas authentifié comme
  // propriétaire/personnel du restaurant actuellement chargé — sinon un
  // visiteur qui a consulté un site public puis clique sur "Connexion
  // restaurateur" sans se connecter verrait la coquille du tableau de
  // bord (sections, nom du restaurant, thème) avant même de s'être
  // authentifié. On l'oriente vers la connexion à la place.
  if(view==='dashboard' && !viewerIsStaff){
    openLogin('login');
    return;
  }
  state.view = view;
  // Site public du restaurant totalement indépendant de la plateforme :
  // le header TerangaResto (logo, Connexion, Créer, navigation) est
  // masqué dès qu'on est sur le site d'un restaurant — pour un client
  // comme pour le propriétaire qui prévisualise, qui retrouve son
  // tableau de bord via le petit bouton flottant dédié, pas ici.
  document.body.classList.toggle('storefront-active', view==='storefront');
  document.body.classList.toggle('dashboard-active', view==='dashboard' && !!viewerIsStaff);
  document.body.classList.toggle('admin-console-active', view==='admin-console');
  if(view!=='admin-console')trAdminSetLoginMode(false);
  // Lia n'est visible que dans le dashboard : on resynchronise sa visibilité
  // à chaque changement de vue pour éviter un bouton manquant à l'arrivée ou
  // un bouton restant affiché sur une autre page.
  if(typeof window.syncAiVisibility==='function') window.syncAiVisibility();
  document.title = view==='admin-console' ? 'Administration privée — TerangaResto' : (view==='storefront' ? RESTO_NAME : RESTO_NAME + ' — TerangaResto');
  if(typeof trSeoSyncPrimaryHeading==='function') trSeoSyncPrimaryHeading(view);
  if(view!=='admin-console' && typeof updateRestaurantSeo==='function') updateRestaurantSeo();
  if(typeof setRestaurantFavicon === 'function') setRestaurantFavicon();
  document.querySelectorAll('.view').forEach(v=>v.classList.remove('active'));
  document.getElementById('view-'+view).classList.add('active');
  document.querySelectorAll('.gnav-tab').forEach(t=>t.classList.toggle('active', t.dataset.view===view));
  window.scrollTo({top:0,behavior:'instant' in window ? 'instant':'auto'});
  document.getElementById('mobileBottomNav').classList.toggle('active-grid', view==='dashboard' && window.innerWidth<=900);
  document.getElementById('quickAddBtn').style.display = view==='dashboard' ? 'inline-flex' : 'none';
  if(view==='admin-console'){
    trAdminSetHeader(trAdminState.section);
    const identity=document.getElementById('trAdminIdentity');if(identity)identity.textContent='Session administrateur vérifiée';
    trAdminRenderNav();
  }
  if(view==='dashboard') {
    renderDashSection(state.dashSection); renderPlanBadgeAndBanner(); renderSidebarLogo(); refreshNotifDot(); renderRoleSimBanner(); renderDashNav(); requestNotificationPermissionOnce();
    // Marqueur local (jamais une donnée sensible, juste "cette
    // personne a déjà atteint son tableau de bord sur cet appareil")
    // — permet, au prochain chargement de page, de savoir s'il faut
    // afficher un écran de vérification neutre plutôt que la page
    // d'accueil publique pendant que la session est revalidée.
    try{ localStorage.setItem('tg_returning_user','1'); }catch(e){}
  }
  if(view==='pricing') renderPricing();
  if(view==='storefront') { renderStorefrontHero(); renderProductSections(); updateFloatingCartButton(); renderStorefrontGateOverlay(); renderTrackOrderButton(); }
  if(view==='onboarding') renderOnboarding();
  hydrateIcons();
}
function scrollToId(id){ setView('landing'); requestAnimationFrame(()=>{ const el=document.getElementById(id); if(el) el.scrollIntoView({behavior:'smooth'}); }); }

/* Empile plusieurs toasts au lieu de les superposer exactement au même
   endroit — sinon un second toast (ex. "Restaurant créé") peut cacher
   complètement un premier toast d'erreur qui vient de s'afficher une
   fraction de seconde avant lui, rendant l'erreur invisible alors
   qu'elle a bien eu lieu. */
let activeToasts = [];
/* ---------------- MOT DE PASSE — visibilité + indicateur de robustesse ---------------- */
let passwordRecoveryEmail = '';
let passwordRecoveryActive = false;
let passwordRecoverySession = null;
let passwordRecoveryResendTimer = 0;
let passwordRecoveryResendInterval = null;

function toast(msg, isHtml){
  const t = document.createElement('div');
  t.className='toast';
  if(isHtml){ t.style.display='flex'; t.style.alignItems='center'; t.style.gap='8px'; t.innerHTML=msg; }
  else t.textContent=msg;
  document.body.appendChild(t);
  activeToasts.push(t);
  repositionToasts();
  setTimeout(()=>{
    t.remove();
    activeToasts = activeToasts.filter(x=>x!==t);
    repositionToasts();
  }, 3800);
}
function repositionToasts(){
  let offset = 24;
  // Le plus récent en bas (position habituelle), les précédents empilés au-dessus.
  for(let i=activeToasts.length-1; i>=0; i--){
    activeToasts[i].style.bottom = offset+'px';
    offset += activeToasts[i].offsetHeight + 10;
  }
}
