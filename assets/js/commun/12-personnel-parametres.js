/* TerangaResto — 12-personnel-parametres (niveau commun). Extrait de index.html (a816971), ordre d'origine conservé. */


/* ---------------- SÉLECTEUR DE PAYS — Téléphone / WhatsApp uniquement ---------------- */
const TERANGA_PHONE_COUNTRIES = Object.freeze([
  {code:'+221',flag:'🇸🇳',name:'Sénégal'},
  {code:'+225',flag:'🇨🇮',name:'Côte d’Ivoire'},
  {code:'+223',flag:'🇲🇱',name:'Mali'},
  {code:'+226',flag:'🇧🇫',name:'Burkina Faso'},
  {code:'+237',flag:'🇨🇲',name:'Cameroun'},
  {code:'+243',flag:'🇨🇩',name:'RD Congo'},
  {code:'+224',flag:'🇬🇳',name:'Guinée'},
  {code:'+232',flag:'🇸🇱',name:'Sierra Leone'}
]);
function parseTerangaPhone(value){
  let raw=String(value||'').trim().replace(/[\s().-]/g,'');
  if(!raw) return {country:TERANGA_PHONE_COUNTRIES[0],local:''};
  if(/^00\d+$/.test(raw)) raw='+'+raw.slice(2);
  if(!raw.startsWith('+') && /^\d+$/.test(raw)){
    const byCode=TERANGA_PHONE_COUNTRIES
      .slice().sort((a,b)=>b.code.length-a.code.length)
      .find(c=>raw.startsWith(c.code.slice(1)) && raw.length>c.code.length);
    if(byCode) raw='+'+raw;
    else if(raw.length===9) raw='+221'+raw;
  }
  const country=TERANGA_PHONE_COUNTRIES
    .slice().sort((a,b)=>b.code.length-a.code.length)
    .find(c=>raw.startsWith(c.code));
  if(country) return {country,local:raw.slice(country.code.length).replace(/\D/g,'')};
  return {country:TERANGA_PHONE_COUNTRIES[0],local:raw.replace(/\D/g,'')};
}
function normalizeTerangaPhoneValue(value){
  const parsed=parseTerangaPhone(value);
  return parsed.local ? parsed.country.code+parsed.local : '';
}
function closeTerangaCountryMenus(exceptId=''){
  document.querySelectorAll('.tr-country-menu').forEach(menu=>{
    if(menu.id!==exceptId) menu.classList.add('hidden');
  });
  document.querySelectorAll('.tr-country-button').forEach(button=>{
    if(!button.closest('.tr-country-picker')?.querySelector('.tr-country-menu:not(.hidden)')){
      button.setAttribute('aria-expanded','false');
    }
  });
}

/* ---------------- ABONNEMENT — machine à états réelle ---------------- */
let abonSelectedPlan = null;
let abonSelectedCycle = null;
/* Avis clients réellement enregistrés dans Supabase pour CE restaurant
   uniquement — jamais mélangés avec ceux d'un autre restaurant, jamais
   de note ou de nombre d'avis inventé pour l'affichage. */
let REVIEWS = [];