
/* ============================================================
   SUPABASE — connexion au projet existant
   Ce fichier est un HTML autonome (pas un projet Next.js), donc
   `process` n'existe pas dans le navigateur : on utilise directement
   les valeurs publiques fournies. Si ce fichier est un jour servi par
   un build Next.js, les variables NEXT_PUBLIC_* prendront le dessus.
   ============================================================ */
const SUPABASE_URL =
  (typeof process !== "undefined" && process.env && process.env.NEXT_PUBLIC_SUPABASE_URL)
    ? process.env.NEXT_PUBLIC_SUPABASE_URL
    : "https://nkbvzfdnhsyyjrwwtjfc.supabase.co";

const SUPABASE_PUBLISHABLE_KEY =
  (typeof process !== "undefined" && process.env && process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY)
    ? process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY
    : "sb_publishable_l0CDdHRkWwB4diCv2w4nWQ_ATHWFi37";

// Client global, utilisé par toutes les fonctions du fichier.
// Clé PUBLISHABLE uniquement — jamais de clé service_role ici.
const supabaseClient = window.supabase.createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: true,
    storage: window.localStorage,
  }
});

// Domaine public officiel TerangaResto. En production, tous les liens
// restaurant, QR Codes et partages utilisent ce domaine; en local,
// l'origine locale reste utilisable pour les tests.
const PRODUCTION_SITE_ORIGIN = "https://www.terangaresto.com";
const RESTAURANT_SUBDOMAIN_BASE = "https://terangaresto.com";
function isVercelDeploymentHost(hostname=location.hostname){
  const host = String(hostname || '').trim().toLowerCase().replace(/\.+$/,'');
  return host === 'vercel.app' || host.endsWith('.vercel.app');
}
function isLocalDevelopmentHost(hostname=location.hostname){
  return /^(localhost|127\.0\.0\.1|0\.0\.0\.0)$/i.test(String(hostname || '').trim().toLowerCase());
}
function isKnownPlatformHost(hostname=location.hostname){
  const host = String(hostname || '').trim().toLowerCase().replace(/\.+$/,'');
  return host === 'terangaresto.com' || host.endsWith('.terangaresto.com') ||
    isVercelDeploymentHost(host) || isLocalDevelopmentHost(host);
}
function getPublicSiteOrigin(){
  const host = String(location.hostname || '').trim().toLowerCase().replace(/\.+$/,'');
  if(isLocalDevelopmentHost(host)) return location.origin;
  return isKnownPlatformHost(host) ? PRODUCTION_SITE_ORIGIN : location.origin;
}
function publicRestaurantUrl(slug){
  const custom = (typeof RESTAURANT !== 'undefined' && RESTAURANT.social && RESTAURANT.social.custom_domain_status==='active')
    ? String(RESTAURANT.social.custom_domain || '').trim().replace(/^https?:\/\//i,'').replace(/\/$/,'')
    : '';
  if(custom) return `https://${custom}`;
  const clean = String(slug || '').trim().toLowerCase();
  if(!clean) return PRODUCTION_SITE_ORIGIN;
  // URL publique immédiate et autonome : elle n'exige pas de wildcard DNS.
  return `${getPublicSiteOrigin()}/?resto=${encodeURIComponent(clean)}`;
}

// Support futur des liens par sous-domaine si *.terangaresto.com est
// configuré dans Vercel/DNS. Tant que ce wildcard n'est pas configuré,
// le lien canonique ?resto=slug reste utilisé pour garantir un lien
// immédiatement fonctionnel.
function restaurantSlugFromLocation(){
  const host = location.hostname.toLowerCase();
  if(host.endsWith('.terangaresto.com') && host !== 'www.terangaresto.com') {
    const prefix = host.slice(0, -'.terangaresto.com'.length);
    if(prefix && !prefix.includes('.')) return decodeURIComponent(prefix);
  }
  return new URLSearchParams(location.search).get('resto');
}

// Empêche une lecture publique Supabase qui ne répond jamais de laisser
// l'écran de chargement bloqué. Les délais dépassés restent des erreurs :
// ils ne sont jamais interprétés comme une boutique chargée ou vide.
// Connexions lentes (mesuré en production : 2,5 à 5,6 s par requête depuis Dakar) : un délai dépassé ou une
// coupure réseau déclenche UNE nouvelle tentative automatique, avec un délai plus long, avant toute erreur.
// Une vraie réponse du serveur (introuvable, refus, erreur SQL) n'est jamais retentée. Lectures uniquement.
function trLectureRetentable(err){
  if(!err) return false;
  if(err.__trDelai) return true;
  const m = String(err.message || err.details || err || '');
  return !err.code && /failed to fetch|networkerror|load failed|network request failed|fetch|aborted|timeout|délai/i.test(m);
}
function trLecturePublique(query, timeoutMs){
  return new Promise(resolve=>{
    let settled=false, timer=null, controller=null;
    const finish=result=>{
      if(settled)return;
      settled=true;
      if(timer!==null)clearTimeout(timer);
      resolve(result && typeof result==='object' ? result : {data:null,error:new Error('Réponse invalide lors du chargement de la boutique.')});
    };
    try{
      if(typeof AbortController==='function')controller=new AbortController();
      const request=controller && query && typeof query.abortSignal==='function'
        ? query.abortSignal(controller.signal)
        : query;
      timer=setTimeout(()=>{
        try{controller?.abort();}catch(e){}
        const e=new Error('Le chargement de la boutique a dépassé le délai prévu. Vérifiez la connexion puis rechargez la page.'); e.__trDelai=true;
        finish({data:null,error:e});
      },timeoutMs);
      Promise.resolve(request).then(finish,error=>finish({data:null,error:error instanceof Error?error:new Error('La lecture de la boutique a échoué.')}));
    }catch(error){
      finish({data:null,error:error instanceof Error?error:new Error('La lecture de la boutique a échoué.')});
    }
  });
}
async function awaitPublicStorefrontQuery(query, timeoutMs=15000){
  const r1 = await trLecturePublique(query, timeoutMs);
  if(!trLectureRetentable(r1 && r1.error) || !query || typeof query.then!=='function') return r1;
  try{ console.warn('Lecture lente ou coupée, nouvelle tentative :', r1.error && r1.error.message); }catch(e){}
  return trLecturePublique(query, Math.max(timeoutMs, 25000)); // le constructeur Supabase relance la requête à chaque exécution
}

/* Résolution publique d'un domaine personnalisé.
   - Les hôtes TerangaResto restent gérés par le routage existant.
   - Un domaine personnalisé actif est prioritaire sur ?resto= et sur la session.
   - Une correspondance multiple est considérée comme non résolue : jamais de
     sélection arbitraire d'un restaurant. */
function normaliseDomainePublic(value){
  return String(value || '')
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//i,'')
    .replace(/^www\./i,'')
    .replace(/\.+$/,'')
    .split('/')[0];
}

async function resolvePublicRestaurantFromHostname(){
  const rawHost = String(location.hostname || '')
    .trim()
    .toLowerCase()
    .replace(/\.+$/,'');

  if(!rawHost) return null;

  // Les hôtes de la plateforme et les URL techniques Vercel ne sont pas
  // des domaines personnalisés, même s'ils contiennent un point.
  if(isKnownPlatformHost(rawHost)) return null;

  const host = normaliseDomainePublic(rawHost);

  try{
    const {data,error} = await awaitPublicStorefrontQuery(supabaseClient
      .from('restaurants')
      .select('id,slug,social')
      .eq('social->>custom_domain_status','active')
      .eq('social->>custom_domain',host));

    if(error){
      console.error('Résolution du domaine personnalisé:', error);
      return {slug:null,restaurantId:null,customDomain:true,error:true};
    }

    if(!Array.isArray(data) || data.length !== 1){
      if(Array.isArray(data) && data.length > 1){
        console.error(
          'Anomalie: plusieurs restaurants utilisent le domaine personnalisé',
          host
        );
      }
      return {
        slug:null,
        restaurantId:null,
        customDomain:true,
        notFound:true
      };
    }

    const row = data[0];
    const storedDomain = normaliseDomainePublic(row?.social?.custom_domain);
    const storedStatus = String(
      row?.social?.custom_domain_status || ''
    ).trim().toLowerCase();

    if(
      row?.id &&
      storedDomain === host &&
      storedStatus === 'active'
    ){
      return {
        slug:row.slug || null,
        restaurantId:row.id,
        customDomain:true
      };
    }

    return {
      slug:null,
      restaurantId:null,
      customDomain:true,
      notFound:true
    };
  }catch(error){
    console.error('Résolution du domaine personnalisé:', error);
    return {
      slug:null,
      restaurantId:null,
      customDomain:true,
      error:true
    };
  }
}

