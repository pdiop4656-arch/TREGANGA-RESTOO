/* TerangaResto — administration : « Statistiques et fréquentation ».
   Source des visites : Vercel Web Analytics, lu côté serveur par /api/admin-frequentation
   (la clé Vercel ne quitte jamais le serveur). Source des inscriptions : agrégats Supabase
   en lecture seule, renvoyés par la même route.
   Économie : une requête par période choisie, mémorisée 1 h dans l'onglet ; aucun
   rafraîchissement automatique ; « Actualiser » est limité côté serveur (1 relecture / 5 min).
   Honnêteté : un jour que Vercel ne fournit pas reste « non mesuré » (jamais 0), et toute
   comparaison incomplète est signalée au lieu d'être calculée. */

const TR_FREQ_CACHE_PREFIXE = 'tr_admin_freq_v2|';
const TR_FREQ_CACHE_MS = 60 * 60 * 1000;
const TR_FREQ_COULEURS = {site:'#3868aa', menus:'#c9962f', demo:'#19835c', comptes:'#3868aa', restaurants:'#c9962f', non_mesure:'#e5eaf2'};
const TR_FREQ_PRESETS = [
  ['aujourdhui','Aujourd’hui'],['hier','Hier'],['7j','7 derniers jours'],['30j','30 derniers jours'],
  ['semaine','Cette semaine'],['mois','Mois en cours'],['mois_prec','Mois précédent'],
  ['annee','Cette année'],['annee_prec','Année précédente'],['perso','Période personnalisée']
];
const trFreqState = {regroupement:'auto', preset:'7j', debut:'', fin:'', comparer:'precedente', donnees:null, erreur:'', chargement:false};
const trFreqRequetes = new Map();

/* ---------- utilitaires ---------- */
function trFreqNombre(v){return v===null||v===undefined||!Number.isFinite(Number(v))?'—':new Intl.NumberFormat('fr-FR',{maximumFractionDigits:1}).format(Number(v));}
function trFreqJourFr(iso){const s=String(iso||'').slice(0,10);if(!/^\d{4}-\d{2}-\d{2}$/.test(s))return String(iso||'');const [a,m,j]=s.split('-');return `${j}/${m}/${a}`;}
function trFreqMoisFr(ym){const noms=['janv.','févr.','mars','avr.','mai','juin','juil.','août','sept.','oct.','nov.','déc.'];const [a,m]=String(ym).split('-');return `${noms[Number(m)-1]||m} ${a}`;}
function trFreqHeure(iso){try{return new Date(iso).toLocaleString('fr-FR',{timeZone:'Africa/Dakar',day:'2-digit',month:'2-digit',year:'numeric',hour:'2-digit',minute:'2-digit'});}catch(e){return '';}}
function trFreqAuj(){return new Date().toISOString().slice(0,10);}
function trFreqAjouter(j,n){return new Date(Date.parse(j+'T00:00:00Z')+n*86400000).toISOString().slice(0,10);}
function trFreqEcart(a,b){return Math.round((Date.parse(b+'T00:00:00Z')-Date.parse(a+'T00:00:00Z'))/86400000);}
function trFreqDelta(actuel,reference){
  if(actuel===null||reference===null||actuel===undefined||reference===undefined)return null;
  if(reference===0)return actuel===0?{texte:'stable',ton:''}:{texte:'nouveau (référence à 0)',ton:'good'};
  const p=Math.round(((actuel-reference)/reference)*1000)/10;
  return {texte:`${p>0?'+':''}${new Intl.NumberFormat('fr-FR').format(p)} %`,ton:p>0?'good':p<0?'bad':''};
}

/* Période correspondant à un préréglage (jours UTC = heure de Dakar). */
function trFreqBornes(preset,debutPerso,finPerso){
  const j=trFreqAuj(),a=Number(j.slice(0,4)),m=Number(j.slice(5,7));
  const dow=(new Date(j+'T00:00:00Z').getUTCDay()+6)%7;
  switch(preset){
    case 'aujourdhui':return [j,j];
    case 'hier':return [trFreqAjouter(j,-1),trFreqAjouter(j,-1)];
    case '30j':return [trFreqAjouter(j,-29),j];
    case 'semaine':return [trFreqAjouter(j,-dow),j];
    case 'mois':return [j.slice(0,7)+'-01',j];
    case 'mois_prec':{const d=new Date(Date.UTC(a,m-2,1)),f=new Date(Date.UTC(a,m-1,0));return [d.toISOString().slice(0,10),f.toISOString().slice(0,10)];}
    case 'annee':return [`${a}-01-01`,j];
    case 'annee_prec':return [`${a-1}-01-01`,`${a-1}-12-31`];
    case 'perso':return [debutPerso||trFreqAjouter(j,-6),finPerso||j];
    default:return [trFreqAjouter(j,-6),j];
  }
}

/* ---------- chargement ---------- */
function trFreqCleCache(d,f,c){return `${TR_FREQ_CACHE_PREFIXE}${d}|${f}|${c}|${trFreqAuj()}`;}
function trFreqLireCache(cle){try{const b=sessionStorage.getItem(cle);if(!b)return null;const c=JSON.parse(b);return c&&Date.now()-c.t<TR_FREQ_CACHE_MS?c.d:null;}catch(e){return null;}}
function trFreqEcrireCache(cle,d){try{sessionStorage.setItem(cle,JSON.stringify({t:Date.now(),d}));}catch(e){}}

async function trFreqLire(debut,fin,comparer,forcer){
  const cle=trFreqCleCache(debut,fin,comparer);
  if(!forcer){const c=trFreqLireCache(cle);if(c)return {...c,_memorise:true};}
  if(trFreqRequetes.has(cle))return trFreqRequetes.get(cle);
  // Démonstration (prévisualisation) : aucune donnée réelle n'est lue, rien n'est inventé.
  if(typeof window!=='undefined'&&window.__TR_DEMO)throw new Error('Mode démonstration : les statistiques réelles de fréquentation ne sont pas affichées et aucune donnée fictive n’est générée pour elles.');
  const promesse=(async()=>{
    const {data:s}=await supabaseClient.auth.getSession();
    const jeton=s?.session?.access_token;
    if(!jeton)throw new Error('Session expirée : reconnectez-vous.');
    const q=new URLSearchParams({debut,fin,comparer});if(forcer)q.set('actualiser','1');
    const rep=await fetch('/api/admin-frequentation?'+q.toString(),{headers:{Authorization:`Bearer ${jeton}`},cache:'no-store'});
    let corps=null;try{corps=await rep.json();}catch(e){}
    if(!rep.ok||!corps?.ok)throw new Error(corps?.message||`Statistiques indisponibles (${rep.status}).`);
    trFreqEcrireCache(cle,corps);
    return corps;
  })();
  trFreqRequetes.set(cle,promesse);
  try{return await promesse;}finally{trFreqRequetes.delete(cle);}
}

/* Section complète (appelée par trAdminLoadSection). */
async function trFreqChargerSection(token,forcer=false){
  const content=document.getElementById('trAdminContent');if(!content)return;
  const [debut,fin]=trFreqBornes(trFreqState.preset,trFreqState.debut,trFreqState.fin);
  trFreqState.debut=debut;trFreqState.fin=fin;trFreqState.chargement=true;trFreqState.erreur='';
  content.innerHTML=trFreqBarre()+'<div class="tr-admin-loading"><span class="tr-admin-spinner"></span><p>Lecture des statistiques de la période…</p></div>';
  try{
    const d=await trFreqLire(debut,fin,trFreqState.comparer,forcer);
    if(typeof trAdminLoadToken!=='undefined'&&token!==undefined&&token!==trAdminLoadToken)return;
    trFreqState.donnees=d;
  }catch(err){
    if(typeof trAdminLoadToken!=='undefined'&&token!==undefined&&token!==trAdminLoadToken)return;
    trFreqState.donnees=null;trFreqState.erreur=String(err?.message||'Statistiques indisponibles.');
  }finally{trFreqState.chargement=false;}
  const zone=document.getElementById('trAdminContent');if(zone)zone.innerHTML=trFreqRendreSection(trFreqState.donnees,trFreqState.erreur);
}
function trFreqRecharger(forcer){const t=typeof trAdminLoadToken!=='undefined'?++trAdminLoadToken:undefined;return trFreqChargerSection(t,forcer);}
function trFreqChoisirPreset(v){trFreqState.preset=TR_FREQ_PRESETS.some(p=>p[0]===v)?v:'7j';if(trFreqState.preset==='perso'){const [d,f]=trFreqBornes('7j');trFreqState.debut=d;trFreqState.fin=f;}void trFreqRecharger(false);}
function trFreqChoisirComparaison(v){trFreqState.comparer=['precedente','annee','aucune'].includes(v)?v:'precedente';void trFreqRecharger(false);}
function trFreqAppliquerPerso(){
  const d=String(document.getElementById('trFreqDebut')?.value||''),f=String(document.getElementById('trFreqFin')?.value||'');
  const msg=(t)=>{if(typeof trAdminSetNotice==='function')trAdminSetNotice(t);};
  if(!d||!f||d>f){msg('Choisissez une date de début et une date de fin valides.');return;}
  if(f>trFreqAuj()){msg('La date de fin ne peut pas être dans le futur.');return;}
  if(trFreqEcart(d,f)>365){msg('La période personnalisée ne peut pas dépasser 366 jours.');return;}
  if(typeof trAdminSetNotice==='function')trAdminSetNotice('',false);
  trFreqState.preset='perso';trFreqState.debut=d;trFreqState.fin=f;void trFreqRecharger(false);
}

/* ---------- barre d'outils ---------- */
function trFreqBarre(d){
  const s=trFreqState;
  const options=TR_FREQ_PRESETS.map(([v,l])=>`<option value="${v}" ${s.preset===v?'selected':''}>${trAdminEscape(l)}</option>`).join('');
  const perso=s.preset==='perso'?`<input class="tr-admin-input" type="date" id="trFreqDebut" aria-label="Date de début" max="${trFreqAuj()}" value="${trAdminEscape(s.debut)}"><input class="tr-admin-input" type="date" id="trFreqFin" aria-label="Date de fin" max="${trFreqAuj()}" value="${trAdminEscape(s.fin)}"><button type="button" class="tr-admin-btn tr-admin-btn-dark" onclick="trFreqAppliquerPerso()">Appliquer</button>`:'';
  const comp=`<select id="trFreqComparer" class="tr-admin-select" aria-label="Comparer avec" onchange="trFreqChoisirComparaison(this.value)"><option value="precedente" ${s.comparer==='precedente'?'selected':''}>Comparer à la période précédente</option><option value="annee" ${s.comparer==='annee'?'selected':''}>Comparer à la même période l’an dernier</option><option value="aucune" ${s.comparer==='aucune'?'selected':''}>Sans comparaison</option></select>`;
  const lu=d?.vercel?.lu_le?`Données Vercel lues le ${trFreqHeure(d.vercel.lu_le)}${d.vercel.depuis_cache?' (copie serveur, 1 h max.)':''}`:d?.genere_le?`Mis à jour le ${trFreqHeure(d.genere_le)}`:'';
  const actions=`<button type="button" class="tr-admin-btn tr-admin-btn-light" onclick="trFreqRecharger(true)" ${s.chargement?'disabled':''}>Actualiser</button><button type="button" class="tr-admin-btn tr-admin-btn-gold" onclick="trFreqExporterCsv()" ${d?'':'disabled'}>Exporter en CSV</button>`;
  return `<div class="tr-admin-filters tr-admin-period-toolbar tr-freq-barre" style="flex-wrap:wrap;gap:8px;align-items:center"><label for="trFreqPreset" class="tr-admin-muted" style="margin:0;font-weight:750">Période</label><select id="trFreqPreset" class="tr-admin-select" onchange="trFreqChoisirPreset(this.value)">${options}</select>${perso}${comp}<select id="trFreqRegroupement" class="tr-admin-select" aria-label="Regrouper par" onchange="trFreqChoisirRegroupement(this.value)">${[['auto','Regroupement automatique'],['jour','Par jour'],['semaine','Par semaine'],['mois','Par mois'],['annee','Par année']].map(([k,l])=>`<option value="${k}" ${s.regroupement===k?'selected':''}>${l}</option>`).join('')}</select><span style="flex:1 1 auto"></span>${actions}</div><p class="tr-admin-muted" style="margin:6px 0 16px">Du <strong>${trFreqJourFr(s.debut)}</strong> au <strong>${trFreqJourFr(s.fin)}</strong> inclus (jours civils, heure de Dakar = UTC).${lu?' '+trAdminEscape(lu)+'.':''}</p>`;
}

/* ---------- graphiques SVG ---------- */
function trFreqBarresEmpilees(points,series,options={}){
  // points : [{etiquette, valeurs:{cle:nombre|null}, mesure:bool, info}] ; series : [[cle,libelle,couleur]]
  if(!points.length)return '<div class="tr-admin-empty">Aucune donnée pour cette période.</div>';
  const W=780,H=230,pl=44,pr=12,pt=16,pb=40,w=W-pl-pr,h=H-pt-pb;
  const totaux=points.map(p=>p.mesure?series.reduce((a,[k])=>a+(Number(p.valeurs[k])||0),0):0);
  const max=Math.max(1,...totaux);
  const pas=w/points.length,lb=Math.max(1.5,Math.min(36,pas*0.72));
  const grille=[0,0.5,1].map(f=>{const y=pt+h-h*f;return `<line x1="${pl}" y1="${y.toFixed(1)}" x2="${W-pr}" y2="${y.toFixed(1)}" stroke="#eef1f6"/><text x="${pl-6}" y="${(y+3).toFixed(1)}" font-size="10" text-anchor="end" fill="#728097">${trFreqNombre(Math.round(max*f))}</text>`;}).join('');
  const barres=points.map((p,i)=>{
    const x=pl+i*pas+(pas-lb)/2;
    if(!p.mesure)return `<rect x="${x.toFixed(1)}" y="${pt}" width="${lb.toFixed(1)}" height="${h}" fill="${TR_FREQ_COULEURS.non_mesure}" opacity=".55"><title>${trAdminEscape(p.etiquette)} : non mesuré${p.info?' — '+trAdminEscape(p.info):''}</title></rect>`;
    let y=pt+h;
    return series.map(([k,lib,coul])=>{const v=Number(p.valeurs[k])||0;const bh=h*v/max;y-=bh;return bh>0?`<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${lb.toFixed(1)}" height="${bh.toFixed(1)}" fill="${coul}"><title>${trAdminEscape(p.etiquette)} — ${trAdminEscape(lib)} : ${trFreqNombre(v)}</title></rect>`:'';}).join('')+`<rect x="${(pl+i*pas).toFixed(1)}" y="${pt}" width="${pas.toFixed(1)}" height="${h}" fill="transparent"><title>${trAdminEscape(p.etiquette)} : ${trFreqNombre(totaux[i])} ${trAdminEscape(options.unite||'')}${series.length>1?' ('+series.map(([k,l])=>`${l} ${trFreqNombre(p.valeurs[k])}`).join(', ')+')':''}</title></rect>`;
  }).join('');
  const tous=Math.max(1,Math.ceil(points.length/12));
  const etiquettes=points.map((p,i)=>(i%tous===0||i===points.length-1)?`<text x="${(pl+i*pas+pas/2).toFixed(1)}" y="${H-22}" font-size="10" text-anchor="middle" fill="#728097">${trAdminEscape(p.court||p.etiquette)}</text>`:'').join('');
  const legende=series.map(([k,l,c])=>`<span style="display:inline-flex;align-items:center;gap:5px;margin-right:14px"><i style="display:inline-block;width:10px;height:10px;border-radius:2px;background:${c}"></i>${trAdminEscape(l)}</span>`).join('')+(points.some(p=>!p.mesure)?`<span style="display:inline-flex;align-items:center;gap:5px"><i style="display:inline-block;width:10px;height:10px;border-radius:2px;background:${TR_FREQ_COULEURS.non_mesure}"></i>Non mesuré</span>`:'');
  return `<div class="tr-admin-orders-chart"><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${trAdminEscape(options.titre||'Graphique')}" style="width:100%;height:auto">${grille}<line x1="${pl}" y1="${pt+h}" x2="${W-pr}" y2="${pt+h}" stroke="#d9e0ea"/>${barres}${etiquettes}</svg><div class="tr-admin-muted" style="font-size:11px;margin-top:4px">${legende}</div></div>`;
}

/* ---------- blocs ---------- */
const TR_FREQ_MESSAGES={
  cle_absente:'La mesure est active en production, mais la clé de lecture Vercel (VERCEL_ANALYTICS_TOKEN) n’est pas encore configurée côté serveur : aucune visite ne peut être lue pour l’instant. Les statistiques de la plateforme ci-dessous restent exactes.',
  non_active:'Vercel Web Analytics n’est pas activé sur le projet : la collecte n’a pas lieu.',
  cle_refusee:'La clé de lecture Vercel est refusée (expirée, révoquée ou sans accès à l’équipe). Créez une nouvelle clé dans Vercel et remplacez VERCEL_ANALYTICS_TOKEN.',
  limite:'Vercel limite momentanément les requêtes de lecture. Réessayez dans quelques minutes.',
};
function trFreqCouvertureTexte(cov,v){
  if(!cov)return '';
  if(cov.etat==='complete')return '';
  if(cov.etat==='aucune'){
    if(cov.raison==='avant_collecte')return `Aucune visite mesurable : la collecte a commencé le ${trFreqJourFr(v.debut_collecte)}.`;
    return `Aucune visite consultable : l’offre gratuite (Hobby) de Vercel ne donne accès qu’aux ${v.fenetre?.jours||31} derniers jours (depuis le ${trFreqJourFr(v.fenetre?.debut)}).`;
  }
  const raisons=[];
  if(cov.avant_collecte)raisons.push(`la collecte a commencé le ${trFreqJourFr(v.debut_collecte)}`);
  if(cov.hors_fenetre)raisons.push(`l’offre gratuite de Vercel ne donne accès qu’aux ${v.fenetre?.jours||31} derniers jours`);
  return `Période mesurée partiellement : seuls les jours du ${trFreqJourFr(cov.debut)} au ${trFreqJourFr(cov.fin)} sont disponibles (${raisons.join(' ; ')||'données partielles'}). Les autres jours sont « non mesurés », pas égaux à zéro.`;
}

function trFreqBlocReperes(v){
  const r=v.reperes||{};
  const carte=(nom,lib)=>{
    const x=r[nom];if(!x)return trAdminStat(lib,'—','');
    const cov=x.couverture||{};
    const hint=cov.etat==='aucune'?(cov.raison==='avant_collecte'?'Avant le début de la collecte':'Hors des 31 jours accessibles'):cov.etat==='partielle'?`Mesuré depuis le ${trFreqJourFr(cov.debut)} seulement`:nom==='aujourdhui'?'Journée en cours':`Du ${trFreqJourFr(x.debut)} au ${trFreqJourFr(x.fin)}`;
    return trAdminStat(lib,cov.etat==='aucune'?'—':trFreqNombre(x.visites),hint);
  };
  const m=r.mois;
  const moy=m&&m.moyenne_jour!==null?trFreqNombre(m.moyenne_jour):'—';
  return `<div class="tr-admin-grid tr-admin-grid-3" style="margin-bottom:12px">${carte('aujourdhui','Visites aujourd’hui')}${carte('hier','Visites hier')}${carte('semaine','Visites cette semaine')}</div><div class="tr-admin-grid tr-admin-grid-3">${carte('mois','Visites ce mois-ci')}${carte('annee','Visites cette année')}${trAdminStat('Moyenne de visites par jour (mois)',moy,m&&m.couverture?.etat!=='aucune'?`Sur les jours mesurés du mois (depuis le ${trFreqJourFr(m.couverture.debut)})`:'Aucun jour mesuré')}</div>`;
}

function trFreqBlocPeriode(v){
  const p=v.periode||{},t=p.totaux,cov=p.couverture||{};
  const note=trFreqCouvertureTexte(cov,v);
  if(!t)return (note?`<p class="tr-admin-inline-note">${trAdminEscape(note)}</p>`:'')+'<div class="tr-admin-empty">Aucune visite mesurée sur cette période.</div>';
  const nbJours=cov.debut?trFreqEcart(cov.debut,cov.fin)+1:0;
  const c=p.comparaison;
  let comp='Sans comparaison';
  if(c){
    const lib=c.mode==='annee'?'même période l’an dernier':'période précédente';
    if(cov.etat!=='complete'||!c.couverture||c.couverture.etat!=='complete')comp=`Comparaison avec la ${lib} (${trFreqJourFr(c.debut)} – ${trFreqJourFr(c.fin)}) impossible : les deux périodes ne sont pas entièrement mesurées.`;
    else{const dl=trFreqDelta(t.visites,c.totaux?.visites);comp=`${dl?dl.texte:'—'} par rapport à la ${lib} (${trFreqNombre(c.totaux?.visites)} visites du ${trFreqJourFr(c.debut)} au ${trFreqJourFr(c.fin)})`;}
  }
  const part=(x)=>t.visites?` (${Math.round(x/t.visites*100)} %)`:'';
  return (note?`<p class="tr-admin-inline-note">${trAdminEscape(note)}</p>`:'')+
    `<div class="tr-admin-grid tr-admin-grid-4" style="margin-bottom:12px">${trAdminStat('Visites (pages vues)',trFreqNombre(t.visites),comp)}${trAdminStat('Visiteurs uniques estimés',trFreqNombre(t.visiteurs),'Estimation anonyme de Vercel : un même visiteur revenu un autre jour peut être compté plusieurs fois')}${trAdminStat('Moyenne par jour mesuré',nbJours?trFreqNombre(Math.round(t.visites/nbJours*10)/10):'—',`${nbJours} jour(s) mesuré(s)`)}${trAdminStat('Pages vues par visiteur',t.visiteurs?trFreqNombre(Math.round(t.visites/t.visiteurs*10)/10):'—','Indicateur d’engagement, estimé')}</div>`+
    `<div class="tr-admin-grid tr-admin-grid-3">${trAdminStat('Site TerangaResto',trFreqNombre(t.site?.visites)+part(t.site?.visites||0),`${trFreqNombre(t.site?.visiteurs)} visiteur(s) estimé(s) — accueil public, offres`)}${trAdminStat('Menus et vitrines des restaurants',trFreqNombre(t.menus?.visites)+part(t.menus?.visites||0),`${trFreqNombre(t.menus?.visiteurs)} visiteur(s) estimé(s) — ?resto=, sous-domaines et domaines personnalisés`)}${trAdminStat('Démonstration',trFreqNombre(t.demo?.visites)+part(t.demo?.visites||0),`${trFreqNombre(t.demo?.visiteurs)} visiteur(s) estimé(s) — démos sur les prévisualisations Vercel`)}</div>`;
}

/* Regroupement choisi (jour, semaine du lundi, mois, année) ; « auto » = jour jusqu'à 62 jours, sinon mois.
   Les pages vues s'additionnent exactement ; les visiteurs uniques ne s'additionnent pas d'un jour
   à l'autre et ne sont donc affichés qu'au niveau du jour. */
function trFreqPas(n){const r=trFreqState.regroupement;return r==='auto'?(n<=62?'jour':'mois'):r;}
function trFreqCleGroupe(j,pas){if(pas==='mois')return j.slice(0,7);if(pas==='annee')return j.slice(0,4);if(pas==='semaine'){const d=(new Date(j+'T00:00:00Z').getUTCDay()+6)%7;return trFreqAjouter(j,-d);}return j;}
function trFreqRegrouper(serie,cle){
  const pas=trFreqPas(serie.length);
  if(pas==='jour')return {pas,lignes:serie};
  const m=new Map();
  for(const j of serie){const k=trFreqCleGroupe(j.jour,pas);const x=m.get(k)||{jour:k,mesure:false,jours_mesures:0,jours:0,en_cours:false};x.jours++;x.en_cours=x.en_cours||!!j.en_cours;x.mesure=x.mesure||j.mesure;if(j.mesure){x.jours_mesures++;for(const c of cle)x[c]=(x[c]||0)+(Number(j[c])||0);}m.set(k,x);}
  return {pas,lignes:[...m.values()].map(x=>{if(!x.mesure)for(const c of cle)x[c]=null;return x;})};
}
function trFreqLibelle(pas,l,court){
  if(pas==='mois')return trFreqMoisFr(l.jour);
  if(pas==='annee')return l.jour;
  if(pas==='semaine')return (court?'':'Semaine du ')+(court?trFreqJourFr(l.jour).slice(0,5):trFreqJourFr(l.jour));
  return court?trFreqJourFr(l.jour).slice(0,5):trFreqJourFr(l.jour)+(l.en_cours?' (en cours)':'');
}
const TR_FREQ_PAS_LIB={jour:['Jour','quotidien'],semaine:['Semaine','hebdomadaire'],mois:['Mois','mensuel'],annee:['Année','annuel']};
function trFreqChoisirRegroupement(v){trFreqState.regroupement=['auto','jour','semaine','mois','annee'].includes(v)?v:'auto';const z=document.getElementById('trAdminContent');if(z&&trFreqState.donnees)z.innerHTML=trFreqRendreSection(trFreqState.donnees,'');}

function trFreqBlocEvolution(v){
  const serie=v.periode?.serie||[];
  if(!serie.length)return '<div class="tr-admin-empty">Aucune donnée.</div>';
  const g=trFreqRegrouper(serie,['visites','site','menus','demo','visiteurs']);
  const pts=g.lignes.map(l=>({etiquette:trFreqLibelle(g.pas,l,false)+(g.pas!=='jour'&&l.mesure&&l.jours_mesures<l.jours?` — ${l.jours_mesures} j mesuré(s) sur ${l.jours}`:''),court:trFreqLibelle(g.pas,l,true),mesure:l.mesure,valeurs:{site:l.site,menus:l.menus,demo:l.demo}}));
  const graph=trFreqBarresEmpilees(pts,[['site','Site TerangaResto',TR_FREQ_COULEURS.site],['menus','Menus des restaurants',TR_FREQ_COULEURS.menus],['demo','Démo',TR_FREQ_COULEURS.demo]],{titre:'Évolution des visites',unite:'visite(s)'});
  const lignes=[...g.lignes].reverse().map(l=>{
    const lib=trFreqLibelle(g.pas,l,false)+(g.pas!=='jour'&&l.mesure&&l.jours_mesures<l.jours?` (${l.jours_mesures} j mesuré(s) sur ${l.jours})`:'');
    if(!l.mesure)return `<tr><td>${trAdminEscape(lib)}</td><td colspan="5" class="tr-admin-muted">Non mesuré</td></tr>`;
    return `<tr><td>${trAdminEscape(lib)}</td><td><strong>${trFreqNombre(l.visites)}</strong></td><td>${trFreqNombre(l.site)}</td><td>${trFreqNombre(l.menus)}</td><td>${trFreqNombre(l.demo)}</td><td>${g.pas!=='jour'?'<span class="tr-admin-muted" title="Les visiteurs uniques ne s’additionnent pas d’un jour à l’autre">—</span>':trFreqNombre(l.visiteurs)}</td></tr>`;
  }).join('');
  const tableau=`<div class="tr-admin-table-wrap" style="max-height:420px;overflow:auto"><table style="min-width:0"><thead><tr><th>${TR_FREQ_PAS_LIB[g.pas][0]}</th><th>Visites</th><th>Site</th><th>Menus</th><th>Démo</th><th>Visiteurs uniques estimés</th></tr></thead><tbody>${lignes}</tbody></table></div>`;
  return graph+`<h3 style="margin:18px 0 8px;font-size:13px">Détail ${TR_FREQ_PAS_LIB[g.pas][1]}</h3>`+tableau+(g.pas!=='jour'?'<p class="tr-admin-muted">Visiteurs uniques : affichés seulement par jour, car une même personne revenue plusieurs jours serait comptée plusieurs fois dans un cumul.</p>':'');
}

function trFreqTableDim(titre,lignes,colonne,total,vide){
  if(!lignes||!lignes.length)return `<div><h3 style="margin:0 0 8px;font-size:13px">${trAdminEscape(titre)}</h3><div class="tr-admin-empty">${trAdminEscape(vide||'Aucune donnée sur la période.')}</div></div>`;
  const corps=lignes.slice(0,12).map(l=>`<tr><td style="overflow-wrap:anywhere">${trAdminEscape(l.valeur==='Others'?'Autres (regroupés par Vercel)':l.valeur)}</td><td><strong>${trFreqNombre(l.visites)}</strong></td><td>${total?Math.round(l.visites/total*100)+' %':'—'}</td></tr>`).join('');
  return `<div><h3 style="margin:0 0 8px;font-size:13px">${trAdminEscape(titre)}</h3><div class="tr-admin-table-wrap"><table style="min-width:0"><thead><tr><th>${trAdminEscape(colonne)}</th><th>Visites</th><th>Part</th></tr></thead><tbody>${corps}</tbody></table></div>${lignes.length>12?`<p class="tr-admin-muted">${lignes.length-12} autre(s) valeur(s) dans l’export CSV.</p>`:''}</div>`;
}
const TR_FREQ_CATEGORIE_LIB={site:'Site TerangaResto',menus:'Menu / vitrine',demo:'Démo',autres:'Autre'};
const TR_FREQ_APPAREILS={mobile:'Mobile',desktop:'Ordinateur',tablet:'Tablette'};
function trFreqBlocDetails(v){
  const p=v.periode||{},total=p.totaux?.visites||0;
  if(!p.totaux)return '<div class="tr-admin-empty">Aucune visite mesurée sur cette période : pas de répartition à afficher.</div>';
  const pages=p.pages||[];
  const tPages=pages.length?`<div class="tr-admin-table-wrap"><table style="min-width:0"><thead><tr><th>Page</th><th>Type</th><th>Domaine</th><th>Visites</th><th>Visiteurs estimés</th></tr></thead><tbody>${pages.slice(0,15).map(x=>`<tr><td>${x.regroupe?'Autres pages (regroupées par Vercel)':x.restaurant?`Menu « ${trAdminEscape(x.restaurant)} »`:x.categorie==='menus'?'Menu / vitrine (domaine du restaurant)':x.categorie==='site'?'Site TerangaResto':x.categorie==='demo'?`Démonstration${x.demo?' — '+trAdminEscape(x.demo):''}`:trAdminEscape(x.chemin)}</td><td>${trAdminEscape(TR_FREQ_CATEGORIE_LIB[x.categorie]||'Autre')}</td><td style="overflow-wrap:anywhere">${trAdminEscape(x.domaine||'—')}</td><td><strong>${trFreqNombre(x.visites)}</strong></td><td>${trFreqNombre(x.visiteurs)}</td></tr>`).join('')}</tbody></table></div>${pages.length>15?`<p class="tr-admin-muted">${pages.length-15} autre(s) page(s) dans l’export CSV.</p>`:''}`:'<div class="tr-admin-empty">Aucune page.</div>';
  const domaines=(p.domaines||[]).map(d=>({valeur:`${d.domaine} — ${TR_FREQ_CATEGORIE_LIB[d.categorie]||'Autre'}`,visites:d.visites}));
  const appareils=(p.appareils||[]).map(a=>({...a,valeur:TR_FREQ_APPAREILS[String(a.valeur).toLowerCase()]||a.valeur}));
  let pays=p.pays||[];
  try{const dn=new Intl.DisplayNames(['fr'],{type:'region'});pays=pays.map(x=>({...x,valeur:/^[A-Z]{2}$/.test(x.valeur)?`${dn.of(x.valeur)} (${x.valeur})`:x.valeur}));}catch(e){}
  const referents=(p.referents||[]).map(r=>({...r,valeur:r.valeur==='(inconnu)'?'Accès direct ou source masquée':r.valeur}));
  return `<h3 style="margin:0 0 8px;font-size:13px">Pages les plus consultées</h3>${tPages}`+
    `<div style="margin-top:16px;display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:16px">${trFreqTableDim('Répartition par domaine',domaines,'Domaine',total)}${trFreqTableDim('Sites référents',referents,'Provenance',total)}${trFreqTableDim('Pays',pays,'Pays',total)}${trFreqTableDim('Appareils',appareils,'Appareil',total)}${trFreqTableDim('Navigateurs',p.navigateurs,'Navigateur',total)}${trFreqTableDim('Systèmes',p.systemes,'Système',total)}</div>`+
    (p.pages_regroupees?'<p class="tr-admin-muted">Vercel regroupe au-delà de 100 pages distinctes sous « Autres » ; les totaux restent exacts.</p>':'');
}

/* Inscriptions : séries quotidiennes Supabase (Dakar) filtrées sur la période. */
function trFreqInscriptionsPeriode(insc,debut,fin){
  const somme=(liste,a,b)=>(liste||[]).filter(x=>x.jour>=a&&x.jour<=b).reduce((s,x)=>s+Number(x.total||0),0);
  const c=insc?.comptes||{},r=insc?.restaurants||{};
  const n=trFreqEcart(debut,fin);
  const pd=trFreqAjouter(debut,-(n+1)),pf=trFreqAjouter(debut,-1);
  const cumul=(liste,b)=>(liste||[]).filter(x=>x.jour<=b).reduce((s,x)=>s+Number(x.total||0),0);
  return {comptes:somme(c.par_jour,debut,fin),restaurants:somme(r.par_jour,debut,fin),comptes_prec:somme(c.par_jour,pd,pf),restaurants_prec:somme(r.par_jour,pd,pf),prec:{debut:pd,fin:pf},cumul_comptes:cumul(c.par_jour,fin),cumul_restaurants:cumul(r.par_jour,fin)};
}
function trFreqSerieInscriptions(insc,debut,fin){
  const mc=new Map((insc?.comptes?.par_jour||[]).map(x=>[x.jour,Number(x.total)]));
  const mr=new Map((insc?.restaurants?.par_jour||[]).map(x=>[x.jour,Number(x.total)]));
  const s=[];for(let j=debut;j<=fin;j=trFreqAjouter(j,1))s.push({jour:j,mesure:true,comptes:mc.get(j)||0,restaurants:mr.get(j)||0});
  return s;
}
function trFreqBlocPlateforme(insc,erreur,debut,fin){
  if(!insc)return `<div class="tr-admin-empty">${trAdminEscape(erreur||'Inscriptions indisponibles.')}</div>`;
  const c=insc.comptes||{},r=insc.restaurants||{};
  if(!Array.isArray(c.par_jour))return '<div class="tr-admin-empty">Le détail quotidien des inscriptions n’est pas disponible.</div>';
  const p=trFreqInscriptionsPeriode(insc,debut,fin);
  const dc=trFreqDelta(p.comptes,p.comptes_prec),dr=trFreqDelta(p.restaurants,p.restaurants_prec);
  const stats=`<div class="tr-admin-grid tr-admin-grid-4">${trAdminStat('Restaurants enregistrés',trFreqNombre(r.total),'Total actuel')}${trAdminStat('Comptes utilisateurs',trFreqNombre(c.total),'Comptes réels (Supabase Auth)')}${trAdminStat('Nouveaux comptes sur la période',trFreqNombre(p.comptes),`${dc?dc.texte:'—'} vs ${trFreqNombre(p.comptes_prec)} du ${trFreqJourFr(p.prec.debut)} au ${trFreqJourFr(p.prec.fin)}`)}${trAdminStat('Nouveaux restaurants sur la période*',trFreqNombre(p.restaurants),`${dr?dr.texte:'—'} vs ${trFreqNombre(p.restaurants_prec)} sur la période précédente`)}</div>`;
  const serie=trFreqSerieInscriptions(insc,debut,fin);
  const g=trFreqRegrouper(serie,['comptes','restaurants']);
  const pts=g.lignes.map(l=>({etiquette:trFreqLibelle(g.pas,l,false),court:trFreqLibelle(g.pas,l,true),mesure:true,valeurs:{comptes:l.comptes,restaurants:l.restaurants}}));
  const graph=trFreqBarresEmpilees(pts,[['comptes','Nouveaux comptes',TR_FREQ_COULEURS.comptes],['restaurants','Nouveaux restaurants*',TR_FREQ_COULEURS.restaurants]],{titre:'Inscriptions sur la période',unite:'inscription(s)'});
  // Historique complet par mois et par année, avec cumuls.
  const mois=[...new Set([...(c.par_jour||[]),...(r.par_jour||[])].map(x=>x.jour.slice(0,7)))].sort();
  const parMois=(liste,m)=>(liste||[]).filter(x=>x.jour.startsWith(m)).reduce((s,x)=>s+Number(x.total||0),0);
  let cc=0,cr=0;
  const lignesMois=mois.map(m=>{const a=parMois(c.par_jour,m),b=parMois(r.par_jour,m);cc+=a;cr+=b;return `<tr><td>${trFreqMoisFr(m)}</td><td>${trFreqNombre(a)}</td><td>${trFreqNombre(cc)}</td><td>${trFreqNombre(b)}</td><td>${trFreqNombre(cr)}</td></tr>`;}).reverse().join('');
  const annees=[...new Set(mois.map(m=>m.slice(0,4)))];
  const lignesAn=annees.map(a=>`<tr><td>${a}</td><td>${trFreqNombre(parMois(c.par_jour,a))}</td><td>${trFreqNombre(parMois(r.par_jour,a))}</td></tr>`).reverse().join('');
  const tables=`<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(280px,1fr));gap:16px;margin-top:16px"><div><h3 style="margin:0 0 8px;font-size:13px">Par mois (historique complet)</h3><div class="tr-admin-table-wrap" style="max-height:340px;overflow:auto"><table style="min-width:0"><thead><tr><th>Mois</th><th>Comptes</th><th>Cumul</th><th>Restaurants*</th><th>Cumul*</th></tr></thead><tbody>${lignesMois||'<tr><td colspan="5">Aucune inscription.</td></tr>'}</tbody></table></div></div><div><h3 style="margin:0 0 8px;font-size:13px">Par année</h3><div class="tr-admin-table-wrap"><table style="min-width:0"><thead><tr><th>Année</th><th>Comptes</th><th>Restaurants*</th></tr></thead><tbody>${lignesAn||'<tr><td colspan="3">Aucune inscription.</td></tr>'}</tbody></table></div></div></div>`;
  const notes=`<p class="tr-admin-muted">Comptes : ${trAdminEscape(c.note||'')} Premier compte : ${c.premier?trFreqJourFr(String(c.premier).slice(0,10)):'—'}.<br>* Restaurants : historique <strong>incomplet</strong> — ${trAdminEscape(r.note||'')} Un compte n’est pas un restaurant : un compte peut exister sans restaurant (gestionnaire, ambassadeur, inscription inachevée). Calculé le ${trFreqHeure(insc.genere_le)} (fuseau Africa/Dakar).</p>`;
  return stats+`<h3 style="margin:18px 0 8px;font-size:13px">Évolution des inscriptions du ${trFreqJourFr(debut)} au ${trFreqJourFr(fin)}</h3>`+graph+tables+notes;
}

function trFreqBlocQuota(v){
  const q=v.reperes?.quota;if(!q)return '';
  const pct=q.pourcentage;
  const ton=pct===null?'':pct>=90?'var(--tra-red)':pct>=70?'var(--tra-orange)':'var(--tra-green)';
  const barre=pct===null?'':`<div style="height:8px;border-radius:6px;background:#eef1f6;overflow:hidden;margin:8px 0"><div style="height:100%;width:${Math.min(100,pct)}%;background:${ton}"></div></div>`;
  const alerte=pct!==null&&pct>=100?'<p class="tr-admin-inline-note"><strong>Limite gratuite atteinte :</strong> Vercel met la collecte en pause jusqu’au mois suivant (aucune facturation en offre Hobby). Les visites manquantes ne seront pas comptées.</p>':pct!==null&&pct>=80?'<p class="tr-admin-inline-note">Attention : plus de 80 % du quota mensuel gratuit est utilisé par ce projet.</p>':'';
  return `<p style="margin:0">Ce mois-ci (${trFreqMoisFr(q.mois)}) : <strong>${trFreqNombre(q.evenements_projet)}</strong> événement(s) collecté(s) par ce projet sur <strong>${trFreqNombre(q.limite_hobby)}</strong> inclus dans l’offre Hobby${pct===null?'':` (${trFreqNombre(pct)} %)`}.</p>${barre}${alerte}<p class="tr-admin-muted">Chaque visite comptée = 1 événement ; aucun événement personnalisé n’est envoyé. Le quota Hobby est partagé par tous les projets de l’équipe Vercel ; au-delà, la collecte se met en pause sans aucune facture.${q.mois_complet?'':` Mesure du mois depuis le ${trFreqJourFr(q.mesure_depuis)}.`} La lecture des statistiques (API) ne consomme pas ce quota ; elle est mise en cache 1 h.</p>`;
}

function trFreqBlocMethode(v){
  return `<ul class="tr-admin-muted" style="margin:0;padding-left:18px;line-height:1.7"><li><strong>Visite</strong> = un chargement de page publique (site, menu ou vitrine d’un restaurant, démo). Les changements d’écran sans rechargement ne sont pas recomptés.</li><li><strong>Non comptés</strong> : l’administration, le gestionnaire, les personnes connectées sur l’accueil, les adresses Vercel hors démonstration et les robots détectés par Vercel.</li><li><strong>Démonstration</strong> : elle n’existe que sur les prévisualisations Vercel (jamais sur terangaresto.com) ; seules ses pages actives (?demo=vitrine, gestionnaire, admin) sont comptées.</li><li><strong>Visiteurs uniques</strong> : estimation anonyme de Vercel (sans cookie, identifiant renouvelé chaque jour). Un même visiteur revenu un autre jour peut être compté plusieurs fois ; ce chiffre ne s’additionne pas d’un jour à l’autre.</li><li><strong>Historique</strong> : collecte depuis le ${trFreqJourFr(v.debut_collecte)}${v.active_le?` (Web Analytics activé le ${trFreqHeure(v.active_le)})`:''}. L’offre Hobby ne donne accès qu’aux ${v.fenetre?.jours||31} derniers jours : les mois et années plus anciens ne sont plus consultables chez Vercel.</li><li>Les chiffres correspondent à ceux du tableau de bord Vercel (même source agrégée), en production uniquement.</li></ul>`;
}

function trFreqRendreSection(d,erreur){
  const barre=trFreqBarre(d);
  if(!d)return barre+trAdminPanel('Statistiques indisponibles',`<div class="tr-admin-empty">${trAdminEscape(erreur||'Statistiques indisponibles.')}</div><p><button type="button" class="tr-admin-btn tr-admin-btn-light" onclick="trFreqRecharger(false)">Réessayer</button></p>`);
  const v=d.vercel||{};
  const debut=d.demande?.debut||trFreqState.debut,fin=d.demande?.fin||trFreqState.fin;
  let visites;
  if(v.etat!=='ok'){
    visites=trAdminPanel('Fréquentation du site',`<div class="tr-admin-empty">${trAdminEscape(TR_FREQ_MESSAGES[v.etat]||v.message||'Statistiques Vercel indisponibles.')}</div>`,'Source : Vercel Web Analytics.');
  }else{
    visites=trAdminPanel('Repères',trFreqBlocReperes(v),'Visites des périodes de référence, indépendamment du filtre.')
      +trAdminPanel('Fréquentation de la période',trFreqBlocPeriode(v),'Visites, visiteurs uniques estimés et répartition site / menus des restaurants / démo.')
      +trAdminPanel('Évolution des visites',trFreqBlocEvolution(v),'Par jour, semaine, mois ou année (sélecteur « Regroupement »). Les jours non mesurés apparaissent en gris.')
      +trAdminPanel('Pages, domaines et provenance',trFreqBlocDetails(v),'Pages et domaines les plus consultés, sites référents, pays, appareils et navigateurs fournis par Vercel.');
  }
  const plateforme=trAdminPanel('Plateforme : restaurants et comptes',trFreqBlocPlateforme(d.inscriptions,d.inscriptions_erreur,debut,fin),'Inscriptions par jour, mois et année (Supabase, lecture seule). Les comptes et les restaurants sont comptés séparément.');
  const fin2=v.etat==='ok'?trAdminPanel('Quota et coûts Vercel',trFreqBlocQuota(v),'Offre Hobby : gratuite, collecte suspendue au-delà de la limite.')+trAdminPanel('Méthode et limites',trFreqBlocMethode(v)):'';
  return barre+visites+plateforme+fin2;
}

/* ---------- export CSV (généré dans le navigateur, rien n'est stocké) ---------- */
function trFreqCsvCellule(v){const s=v===null||v===undefined?'':String(v);return /[;"\n\r]/.test(s)?`"${s.replace(/"/g,'""')}"`:s;}
function trFreqConstruireCsv(d){
  const L=[],l=(...c)=>L.push(c.map(trFreqCsvCellule).join(';'));
  const v=d.vercel||{},p=v.periode||{};
  const debut=d.demande?.debut,fin=d.demande?.fin;
  l('TerangaResto — Statistiques et fréquentation');
  l('Période',`${debut} au ${fin} (inclus, heure de Dakar)`);
  l('Généré le',d.genere_le);
  l('Source des visites','Vercel Web Analytics (production ; démo sur prévisualisations Vercel) — état : '+(v.etat||'inconnu'));
  if(v.etat==='ok'){l('Données Vercel lues le',v.lu_le);l('Couverture de la période',p.couverture?.etat==='aucune'?'non mesurée':`${p.couverture?.etat} (${p.couverture?.debut} au ${p.couverture?.fin})`);}
  l('Note','Cellule vide = non mesuré (jamais zéro). Visiteurs uniques = estimation anonyme Vercel.');
  L.push('');
  if(v.etat==='ok'&&p.totaux){
    l('Totaux de la période','Visites','Visiteurs uniques estimés');
    l('Total',p.totaux.visites,p.totaux.visiteurs);
    l('Site TerangaResto',p.totaux.site?.visites,p.totaux.site?.visiteurs);
    l('Menus et vitrines des restaurants',p.totaux.menus?.visites,p.totaux.menus?.visiteurs);
    l('Démonstration',p.totaux.demo?.visites,p.totaux.demo?.visiteurs);
    if(p.comparaison)l(`Référence (${p.comparaison.debut} au ${p.comparaison.fin})`,p.comparaison.totaux?.visites??'',p.comparaison.totaux?.visiteurs??'');
    L.push('');
  }
  const mc=new Map((d.inscriptions?.comptes?.par_jour||[]).map(x=>[x.jour,x.total]));
  const mr=new Map((d.inscriptions?.restaurants?.par_jour||[]).map(x=>[x.jour,x.total]));
  const serie=v.etat==='ok'?(p.serie||[]):[];
  const parJour=new Map(serie.map(j=>[j.jour,j]));
  l('Jour','Mesuré par Vercel','Visites','Site','Menus','Démo','Visiteurs uniques estimés','Nouveaux comptes','Nouveaux restaurants (historique incomplet)');
  for(let j=debut;j&&j<=fin;j=trFreqAjouter(j,1)){
    const x=parJour.get(j);const m=x&&x.mesure;
    l(j,m?'oui':'non',m?x.visites:'',m?x.site:'',m?x.menus:'',m?x.demo:'',m?x.visiteurs:'',d.inscriptions?(mc.get(j)||0):'',d.inscriptions?(mr.get(j)||0):'');
  }
  if(v.etat==='ok'&&p.totaux){
    L.push('');l('Page (chemin mesuré)','Type','Domaine','Restaurant','Visites','Visiteurs estimés');
    for(const x of p.pages||[])l(x.chemin,TR_FREQ_CATEGORIE_LIB[x.categorie]||'Autre',x.domaine||'',x.restaurant||'',x.visites,x.visiteurs);
    L.push('');l('Domaine','Type','Visites');
    for(const x of p.domaines||[])l(x.domaine,TR_FREQ_CATEGORIE_LIB[x.categorie]||'Autre',x.visites);
    for(const [titre,liste] of [['Site référent',p.referents],['Pays',p.pays],['Appareil',p.appareils],['Navigateur',p.navigateurs],['Système',p.systemes]]){
      L.push('');l(titre,'Visites','Visiteurs estimés');for(const x of liste||[])l(x.valeur,x.visites,x.visiteurs);
    }
  }
  return '﻿'+L.join('\r\n');
}
function trFreqExporterCsv(){
  const d=trFreqState.donnees;if(!d)return;
  const csv=trFreqConstruireCsv(d);
  const url=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'}));
  const a=document.createElement('a');a.href=url;a.download=`terangaresto-statistiques-${d.demande?.debut}_${d.demande?.fin}.csv`;
  document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
}

/* ---------- résumé dans la Vue d'ensemble ---------- */
async function trAdminChargerFrequentation(forcer=false){
  const zone=document.getElementById('trAdminFrequentation');if(!zone)return;
  const ouvrir=`<button type="button" class="tr-admin-btn tr-admin-btn-gold" onclick="trAdminOpenSection('frequentation')">Ouvrir Statistiques et fréquentation</button>`;
  zone.innerHTML=trAdminPanel('Statistiques et fréquentation',`<div class="tr-admin-empty">Lecture des statistiques…</div><p style="margin:10px 0 0">${ouvrir}</p>`);
  const [debut,fin]=trFreqBornes('7j');
  let d=null,erreur='';
  try{d=await trFreqLire(debut,fin,'precedente',forcer);}catch(err){erreur=String(err?.message||'Statistiques indisponibles.');}
  const z=document.getElementById('trAdminFrequentation');if(!z)return;
  z.innerHTML=trAdminPanel('Statistiques et fréquentation',trFreqResume(d,erreur)+`<p style="margin:12px 0 0">${ouvrir}</p>`,'Visites mesurées par Vercel Web Analytics et inscriptions de la plateforme. Détail, filtres, comparaisons et export dans la section dédiée.');
}
function trFreqResume(d,erreur){
  if(!d)return `<div class="tr-admin-empty">${trAdminEscape(erreur||'Statistiques indisponibles.')}</div>`;
  const v=d.vercel||{};
  const insc=d.inscriptions;
  const p=insc&&Array.isArray(insc.comptes?.par_jour)?trFreqInscriptionsPeriode(insc,d.demande.debut,d.demande.fin):null;
  const plateforme=insc?`${trAdminStat('Restaurants enregistrés',trFreqNombre(insc.restaurants?.total),p?`${trFreqNombre(p.restaurants)} nouveau(x) sur 7 jours`:'')}${trAdminStat('Comptes utilisateurs',trFreqNombre(insc.comptes?.total),p?`${trFreqNombre(p.comptes)} nouveau(x) sur 7 jours`:'')}`:'';
  if(v.etat!=='ok')return `<p class="tr-admin-inline-note">${trAdminEscape(TR_FREQ_MESSAGES[v.etat]||v.message||'Visites indisponibles.')}</p>`+(plateforme?`<div class="tr-admin-grid tr-admin-grid-3">${plateforme}</div>`:'');
  const r=v.reperes||{};
  const val=(x)=>!x||x.couverture?.etat==='aucune'?'—':trFreqNombre(x.visites);
  const hint=(x)=>!x?'':x.couverture?.etat==='aucune'?'Non mesuré':x.couverture?.etat==='partielle'?`Depuis le ${trFreqJourFr(x.couverture.debut)}`:'';
  return `<div class="tr-admin-grid tr-admin-grid-5">${trAdminStat('Visites aujourd’hui',val(r.aujourdhui),hint(r.aujourdhui)||'Journée en cours')}${trAdminStat('Visites cette semaine',val(r.semaine),hint(r.semaine))}${trAdminStat('Visites ce mois-ci',val(r.mois),hint(r.mois))}${plateforme}</div><p class="tr-admin-muted" style="margin:8px 0 0">Données Vercel lues le ${trFreqHeure(v.lu_le)}${v.depuis_cache?' (copie serveur, 1 h max.)':''}.</p>`;
}
