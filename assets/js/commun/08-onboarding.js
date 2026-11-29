/* TerangaResto — 08-onboarding (niveau commun). Extrait de index.html (a816971), ordre d'origine conservé. */

/* ============================================================
   ONBOARDING — espace de création, séparé du tableau de bord.
   Compte → Restaurant → Thème → Configuration → Abonnement → Paiement → Confirmation
   ============================================================ */
const OB_STEPS = ['Compte'];

/* ---------------- SOUS-DOMAINE — génération automatique et unique ----------------
   Reproduit ce que ferait le vrai backend à la création du restaurant :
   nom → identifiant URL propre (accents supprimés, espaces gérés,
   caractères problématiques retirés) → vérification de disponibilité →
   variante -2, -3... si le sous-domaine existe déjà. */
const TAKEN_SLUGS_DEMO = ['le-petit-dakar','restaurant-teranga','dibiterie-du-coin','saveurs-locales'];

function slugify(name){
  return (name||'')
    .toString()
    .normalize('NFD').replace(/[\u0300-\u036f]/g,'')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g,'')
    .replace(/\s+/g,'-')
    .replace(/-+/g,'-')
    .replace(/^-+|-+$/g,'');
}

/* ---------------- CHANGEMENT AUTOMATIQUE DU SOUS-DOMAINE ----------------
   Le sous-domaine suit toujours le nom du restaurant.
   L'ancien slug reste une adresse de redirection pendant 48 h, puis
   est retiré de l'historique. Les redirections sont conservées dans
   la colonne JSON `social` déjà existante : aucune nouvelle colonne
   Supabase n'est nécessaire. */
const SLUG_REDIRECT_TTL_MS = 48 * 60 * 60 * 1000;

function cleanSlugRedirects(social){
  const source = (social && typeof social === 'object') ? social : {};
  const redirects = Array.isArray(source.slug_redirects) ? source.slug_redirects : [];
  const now = Date.now();
  const valid = redirects.filter(r =>
    r && r.slug && r.to_slug && Number(r.expires_at) > now
  );
  return {...source, slug_redirects: valid};
}

function markPublicLoadError(slug, restaurantId=''){
  RESTAURANT.id = restaurantId || '';
  RESTAURANT.created = true;
  RESTAURANT.name = 'Ce restaurant';
  RESTAURANT.slug = slug || '';
  RESTAURANT.isPublished = true;
  RESTAURANT.subscriptionStatus = 'load_error';
  RESTAURANT.trialEndsAt = null;
  RESTAURANT.currentPeriodEnd = null;
  RESTAURANT.logoDataUrl = '';
  RESTAURANT.coverDataUrl = '';
  RESTAURANT.primary = '#E8871E';
  RESTAURANT.secondary = '#D97706';
  RESTAURANT.textColor = '#2B1810';
  applyRestaurantName(RESTAURANT.name);
  applyThemeColors(RESTAURANT.primary, RESTAURANT.secondary, RESTAURANT.textColor);
}

/* Recherche d'un ancien sous-domaine pendant sa fenêtre de 48 h.
   Après expiration, il n'est plus reconnu et devient introuvable. */
async function loadRestaurantPublicGateState(slug){
  /* Vérification 100 % côté HTML : si la lecture publique du restaurant
     échoue parce que RLS masque une boutique non publique, l'RPC déjà
     présent dans Supabase `is_slug_available()` permet de savoir si le slug
     existe sans exposer aucune donnée du restaurant.

     - false  => le slug existe mais n'est pas publiquement lisible :
                  on conserve un état métier non public.
     - true   => aucun restaurant n'existe pour ce slug : on conserve
                  le vrai message "Restaurant introuvable".
     - erreur => problème technique : on affiche une erreur de lecture,
                 jamais un faux état métier "indisponible". */
  try{
    const {data, error} = await awaitPublicStorefrontQuery(supabaseClient.rpc('is_slug_available', {p_slug: slug}));
    if(error){
      markPublicLoadError(slug);
      console.error('is_slug_available:', error);
      return true;
    }
    if(data !== false) return false;

    RESTAURANT.id = '';
    RESTAURANT.created = true;
    RESTAURANT.name = 'Ce restaurant';
    RESTAURANT.slug = slug;
    RESTAURANT.isPublished = true;
    // Existence du slug confirmée, mais l'état public réel n'est pas
    // suffisamment déterminé ici : ne jamais inventer 'expired'.
    RESTAURANT.subscriptionStatus = 'unavailable';
    RESTAURANT.trialEndsAt = null;
    RESTAURANT.currentPeriodEnd = null;
    RESTAURANT.logoDataUrl = '';
    RESTAURANT.coverDataUrl = '';
    RESTAURANT.primary = '#E8871E';
    RESTAURANT.secondary = '#D97706';
    RESTAURANT.textColor = '#2B1810';
    applyRestaurantName(RESTAURANT.name);
    applyThemeColors(RESTAURANT.primary, RESTAURANT.secondary, RESTAURANT.textColor);
    return true;
  }catch(e){
    markPublicLoadError(slug);
    console.error('is_slug_available:', e);
    return true;
  }
}

async function loadRestaurantBySlug(slug){
  const clean = slugify(slug);
  if(!clean) return false;

  const {data, error} = await awaitPublicStorefrontQuery(supabaseClient
    .from('restaurants')
    .select('id')
    .eq('slug', clean)
    .maybeSingle());

  if(error){
    markPublicLoadError(clean);
    console.error('Lecture publique du restaurant:', error);
    return true;
  }

  if(data){
    return await loadRestaurantPublicFast(data.id);
  }

  if(await loadRestaurantPublicGateState(clean)) return true;

  try{
    const {data:redirectRows, error:redirectError} = await awaitPublicStorefrontQuery(supabaseClient
      .from('restaurants')
      .select('id,social')
      .contains('social', {slug_redirects:[{slug:clean}]}));
    if(redirectError){
      markPublicLoadError(clean);
      console.warn('Redirection ancien sous-domaine:', redirectError);
      return true;
    }

    const now = Date.now();
    const row = (redirectRows || []).find(r => {
      const redirects = Array.isArray(r.social?.slug_redirects) ? r.social.slug_redirects : [];
      return redirects.some(x =>
        x && x.slug === clean &&
        x.to_slug &&
        Number(x.expires_at) > now
      );
    });

    if(row){
      const redirect = row.social.slug_redirects.find(x =>
        x && x.slug === clean && x.to_slug && Number(x.expires_at) > now
      );
      if(redirect){
        window.location.replace(publicRestaurantUrl(redirect.to_slug));
        return true;
      }
    }
  }catch(e){
    console.warn('Redirection ancien sous-domaine:', e);
  }

  return false;
}

const obState = {
  step:0,
  accountName:'', accountEmail:'', accountPassword:'', accountPassword2:'',
  restoName:'Mon restaurant', restoType:'Cuisine sénégalaise', city:'Dakar', phone:'', slug:null,
  obPrimary:'#E8871E', obSecondary:'#1F6B45', obTextColor:'#2B1810', logoPhoto:null, coverPhoto:null, galleryPhotos:[],
  address:'', deliveryEnabled:true,
  paymentToggles:{cash:true,on_delivery:true,wave:false,orange_money:false,card:false},
  plan:'free', billing:'monthly', paymentMethod:'',
  paying:false,
  emailConfirmationPending:false, pendingEmail:'',
};

/* ---------------- ONBOARDING EN ATTENTE DE CONFIRMATION E-MAIL ----------------
   Quand Supabase exige la confirmation de l'adresse avant d'ouvrir une
   session, le parcours est mis en pause sur l'étape e-mail : les données
   saisies sont sauvegardées afin que, lors de la confirmation, le client
   reprenne à l'étape 2/7 et continue normalement jusqu'à la fin. */
const PENDING_ONBOARDING_KEY = 'tg_pending_onboarding';
let resumingOnboarding = false;
let otpPendingEmail = '';
let otpPendingName = '';
let otpPendingSource = 'onboarding';
let otpResendTimer = 0;
let otpResendInterval = null;
function loadPendingOnboarding(){
  try{
    const raw = localStorage.getItem(PENDING_ONBOARDING_KEY);
    if(!raw) return null;
    const saved = JSON.parse(raw);
    if(!saved || typeof saved !== 'object' || Array.isArray(saved)){
      localStorage.removeItem(PENDING_ONBOARDING_KEY);
      return null;
    }
    // Nettoyage de sécurité des données laissées par les anciennes versions.
    if('accountPassword' in saved || 'accountPassword2' in saved){
      saved.accountPassword = '';
      saved.accountPassword2 = '';
      localStorage.setItem(PENDING_ONBOARDING_KEY, JSON.stringify(saved));
    }
    return saved;
  }catch(e){ return null; }
}
// Scrub à chaque ouverture, même si la session active évite le parcours de reprise OTP.
try{ loadPendingOnboarding(); }catch(e){}
/* Échappement minimal pour du texte inséré dans un attribut/contenu
   HTML généré ici — évite qu'un nom de restaurant ou un e-mail
   contenant des caractères spéciaux ne casse le balisage. */
function escapeAttr(s){ return String(s==null?'':s).replace(/[&<>"']/g, c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); }
function escapeHtml(s){
  return String(s==null?'':s).replace(/[&<>"']/g, c=>({
    '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'
  }[c]));
}
function supabaseErrorFr(error, fallback='Une erreur est survenue.'){ 
  const msg=String(error?.message||'').toLowerCase();
  const code=String(error?.code||'').toLowerCase();
  if(msg.includes('invalid login credentials') || msg.includes('invalid credentials')) return 'E-mail ou mot de passe incorrect.';
  if(msg.includes('email not confirmed')) return 'Votre adresse e-mail n’est pas encore confirmée.';
  if(msg.includes('user already registered') || msg.includes('already registered')) return 'Cette adresse e-mail est déjà utilisée.';
  if(msg.includes('new password should be different from the old password') || code.includes('same_password')) return 'Mot de passe identique à l’ancien. Choisissez-en un nouveau.';
  if(msg.includes('password') && (msg.includes('weak') || msg.includes('too short'))) return 'Mot de passe trop faible. Utilisez au moins 8 caractères, une majuscule, une minuscule et un chiffre.';
  if(msg.includes('expired') || code.includes('expired')) return 'Le code a expiré. Demandez un nouveau code.';
  if(msg.includes('invalid') && msg.includes('otp')) return 'Code incorrect ou expiré.';
  if(msg.includes('rate limit') || msg.includes('too many')) return 'Trop de tentatives. Attendez quelques instants avant de réessayer.';
  if(msg.includes('network') || msg.includes('fetch')) return 'Connexion au serveur impossible. Vérifiez votre connexion Internet.';
  if(msg.includes('row-level security') || msg.includes('permission')) return 'Vous n’avez pas l’autorisation d’effectuer cette action.';
  return fallback;
}
function isSafeHttpUrl(value){
  try{ const u=new URL(String(value||''),location.origin); return u.protocol==='http:' || u.protocol==='https:'; }catch(e){ return false; }
}
function safeImageSrc(value){
  const v=String(value||'');
  if(/^data:image\/(png|jpe?g|gif|webp|svg\+xml);/i.test(v)) return v;
  return isSafeHttpUrl(v) ? v : '';
}
function safeCssUrl(value){
  // Empêche une URL d'échapper à url('...') lorsqu'elle vient d'un réglage
  // du restaurant. La source reste limitée aux images HTTP(S)/data autorisées.
  return safeImageSrc(value).replace(/[\\'"()\r\n]/g, ch => encodeURIComponent(ch));
}

/* Déplacé du niveau gestionnaire (29/11) : utilisé par l'accueil public sans session,
   texte inchangé. */
async function tryResumePendingOnboarding(){
  if(!currentUser||resumingOnboarding)return !!currentUser;
  const saved=loadPendingOnboarding();if(!saved)return false;
  const savedEmail=(saved.pendingEmail||saved.accountEmail||'').toLowerCase();const sessionEmail=(currentUser.email||'').toLowerCase();
  if(savedEmail&&sessionEmail&&savedEmail!==sessionEmail)return false;
  resumingOnboarding=true;
  try{Object.assign(obState,saved,{emailConfirmationPending:false,pendingEmail:sessionEmail||saved.pendingEmail||saved.accountEmail});return await completeSignupAfterAuth();}
  finally{resumingOnboarding=false;}
}
