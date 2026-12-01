/* TerangaResto — Vue d'ensemble : fréquentation (Vercel Web Analytics) et inscriptions.
   - Une seule requête vers /api/admin-frequentation à l'ouverture de la Vue d'ensemble,
     puis mise en cache 1 h dans l'onglet (sessionStorage). Aucun rafraîchissement automatique.
   - Le bouton « Actualiser » force une nouvelle lecture (le serveur la limite à une toutes les 5 min).
   - Aucune donnée inventée : un jour sans mesure n'est jamais affiché comme mesuré. */

const TR_FREQ_CACHE_CLE = 'tr_admin_frequentation_v1';
const TR_FREQ_CACHE_MS = 60 * 60 * 1000;
let trFreqRequeteEnCours = null;

function trFreqNombre(v){return v===null||v===undefined||!Number.isFinite(Number(v))?'—':new Intl.NumberFormat('fr-SN',{maximumFractionDigits:0}).format(Number(v));}
function trFreqJourFr(iso){try{const [a,m,j]=String(iso).slice(0,10).split('-');return `${j}/${m}/${a}`;}catch(e){return String(iso||'');}}
function trFreqMoisFr(ym){const noms=['janv.','févr.','mars','avr.','mai','juin','juil.','août','sept.','oct.','nov.','déc.'];const [a,m]=String(ym).split('-');return `${noms[Number(m)-1]||m} ${a}`;}
function trFreqHeure(iso){try{return new Date(iso).toLocaleString('fr-FR',{timeZone:'Africa/Dakar',day:'2-digit',month:'2-digit',year:'numeric',hour:'2-digit',minute:'2-digit'});}catch(e){return '';}}

function trFreqLireCache(){
  try{const brut=sessionStorage.getItem(TR_FREQ_CACHE_CLE);if(!brut)return null;const c=JSON.parse(brut);if(!c||Date.now()-c.t>TR_FREQ_CACHE_MS)return null;return c.d;}catch(e){return null;}
}
function trFreqEcrireCache(d){try{sessionStorage.setItem(TR_FREQ_CACHE_CLE,JSON.stringify({t:Date.now(),d}));}catch(e){}}

async function trAdminChargerFrequentation(forcer=false){
  const zone=document.getElementById('trAdminFrequentation');if(!zone)return;
  if(!forcer){const c=trFreqLireCache();if(c){trFreqAfficher(zone,c,true);return;}}
  if(trFreqRequeteEnCours)return trFreqRequeteEnCours;
  zone.innerHTML=trAdminPanel('Fréquentation et inscriptions','<div class="tr-admin-empty">Lecture des statistiques…</div>');
  trFreqRequeteEnCours=(async()=>{
    try{
      const {data:s}=await supabaseClient.auth.getSession();
      const jeton=s?.session?.access_token;
      if(!jeton)throw new Error('Session expirée : reconnectez-vous.');
      const rep=await fetch('/api/admin-frequentation'+(forcer?'?actualiser=1':''),{headers:{Authorization:`Bearer ${jeton}`},cache:'no-store'});
      let corps=null;try{corps=await rep.json();}catch(e){}
      if(!rep.ok||!corps?.ok)throw new Error(corps?.message||`Statistiques indisponibles (${rep.status}).`);
      trFreqEcrireCache(corps);
      const z=document.getElementById('trAdminFrequentation');if(z)trFreqAfficher(z,corps,false);
    }catch(err){
      const z=document.getElementById('trAdminFrequentation');
      if(z)z.innerHTML=trAdminPanel('Fréquentation et inscriptions',`<div class="tr-admin-empty">${trAdminEscape(err?.message||'Statistiques indisponibles.')}</div><p><button type="button" class="tr-admin-btn tr-admin-btn-light" onclick="trAdminChargerFrequentation(true)">Réessayer</button></p>`);
    }finally{trFreqRequeteEnCours=null;}
  })();
  return trFreqRequeteEnCours;
}

function trFreqGraphique(jours){
  if(!jours.length)return '';
  const W=760,H=200,pl=40,pr=12,pt=14,pb=34,w=W-pl-pr,h=H-pt-pb;
  const max=Math.max(1,...jours.map(j=>j.visites));
  const pas=w/jours.length,lb=Math.max(2,pas*0.7);
  const barres=jours.map((j,i)=>{
    const bh=Math.round(h*j.visites/max),x=pl+i*pas+(pas-lb)/2,y=pt+h-bh;
    return `<rect x="${x.toFixed(1)}" y="${y}" width="${lb.toFixed(1)}" height="${bh}" rx="2" fill="#2f6fde"><title>${trFreqJourFr(j.jour)} : ${j.visites} visite(s)</title></rect>`;
  }).join('');
  const etiquettes=jours.map((j,i)=>(i===0||i===jours.length-1||i%7===0)?`<text x="${(pl+i*pas+pas/2).toFixed(1)}" y="${H-12}" font-size="10" text-anchor="middle" fill="#728097">${trFreqJourFr(j.jour).slice(0,5)}</text>`:'').join('');
  return `<div class="tr-admin-orders-chart"><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Visites par jour"><line x1="${pl}" y1="${pt+h}" x2="${W-pr}" y2="${pt+h}" stroke="#e3e9f2"/><text x="${pl-6}" y="${pt+8}" font-size="10" text-anchor="end" fill="#728097">${max}</text><text x="${pl-6}" y="${pt+h}" font-size="10" text-anchor="end" fill="#728097">0</text>${barres}${etiquettes}</svg></div>`;
}

function trFreqBlocVisites(f){
  if(!f||f.etat!=='ok'){
    const messages={
      cle_absente:'La mesure est installée, mais la clé de lecture Vercel n’est pas encore configurée côté serveur. Aucune visite ne peut être affichée pour l’instant.',
      non_active:'Vercel Web Analytics n’est pas encore activé sur le projet : la collecte n’a pas commencé.',
      cle_refusee:'La clé de lecture Vercel est refusée (expirée ou révoquée). Créez une nouvelle clé dans Vercel.',
    };
    return `<div class="tr-admin-empty">${trAdminEscape(messages[f?.etat]||f?.message||'Statistiques Vercel indisponibles.')}</div>`;
  }
  const jours=Array.isArray(f.jours)?f.jours:[];
  const auj=new Date().toISOString().slice(0,10);
  const hier=new Date(Date.now()-86400000).toISOString().slice(0,10);
  const debutMesure=f.debut_mesure||'';
  const debutFenetre=f.fenetre?.debut||'';
  const somme=(depuis)=>jours.filter(j=>j.jour>=depuis).reduce((a,j)=>a+j.visites,0);
  const moisDebut=auj.slice(0,7)+'-01',anDebut=auj.slice(0,4)+'-01-01';
  const partiel=(depuis)=>{const d=depuis>debutMesure?depuis:debutMesure;return d<debutFenetre;};
  const jAuj=jours.find(j=>j.jour===auj),jHier=jours.find(j=>j.jour===hier);
  const visiteursConnus=jours.every(j=>j.visiteurs_connus!==false);
  const visiteurs30=visiteursConnus?jours.reduce((a,j)=>a+j.visiteurs,0):null;
  const mois=jours.filter(j=>j.jour>=moisDebut);
  const repartition=mois.reduce((a,j)=>({site:a.site+j.site,menus:a.menus+j.menus,demo:a.demo+j.demo}),{site:0,menus:0,demo:0});
  const libAn=partiel(anDebut)?`Partiel : Vercel (offre gratuite) ne conserve que ${f.fenetre?.conservation_jours||30} jours`:`Depuis le ${trFreqJourFr(anDebut>debutMesure?anDebut:debutMesure)}`;
  const libMois=partiel(moisDebut)?'Partiel : jours les plus anciens expirés chez Vercel':`Depuis le ${trFreqJourFr(moisDebut>debutMesure?moisDebut:debutMesure)}`;
  const stats=`<div class="tr-admin-grid tr-admin-grid-5">${trAdminStat('Visites aujourd’hui',trFreqNombre(jAuj?.visites??0),'Chargements de pages mesurés depuis minuit (UTC)')}${trAdminStat('Visites hier',hier<debutMesure?'—':trFreqNombre(jHier?.visites??0),hier<debutMesure?'Avant le début de la collecte':'Journée complète')}${trAdminStat('Visites du mois',trFreqNombre(somme(moisDebut)),libMois)}${trAdminStat('Visites de l’année',trFreqNombre(somme(anDebut)),libAn)}${trAdminStat('Visiteurs uniques estimés',visiteurs30===null?'—':trFreqNombre(visiteurs30),visiteurs30===null?'Non fourni par l’API Vercel':'Somme des visiteurs distincts de chaque jour : une même personne revenue plusieurs jours compte plusieurs fois')}</div>`;
  const rep=`<p class="tr-admin-inline-note">Ce mois : <strong>${trFreqNombre(repartition.site)}</strong> visite(s) du site TerangaResto, <strong>${trFreqNombre(repartition.menus)}</strong> visite(s) des menus/vitrines des restaurants, <strong>${trFreqNombre(repartition.demo)}</strong> de la démonstration.</p>`;
  const derniers=[...jours].reverse().slice(0,14);
  const tableau=`<div class="tr-admin-table-wrap"><table style="min-width:0"><thead><tr><th>Jour</th><th>Visites</th><th>Site TerangaResto</th><th>Menus des restaurants</th><th>Démo</th><th>Visiteurs uniques estimés</th></tr></thead><tbody>${derniers.map(j=>`<tr><td>${trFreqJourFr(j.jour)}${j.jour===auj?' (en cours)':''}</td><td><strong>${trFreqNombre(j.visites)}</strong></td><td>${trFreqNombre(j.site)}</td><td>${trFreqNombre(j.menus)}</td><td>${trFreqNombre(j.demo)}</td><td>${j.visiteurs_connus===false?'—':trFreqNombre(j.visiteurs)}</td></tr>`).join('')}</tbody></table></div>`;
  const source=`<p class="tr-admin-muted">Source : Vercel Web Analytics (sans cookie). Une « visite » = un chargement de page du site public ou d’un menu de restaurant ; l’administration, le gestionnaire et les personnes connectées ne sont pas comptés. Début de la collecte : ${f.active_le?`activation Vercel le ${trFreqHeure(f.active_le)}, `:''}mesure en ligne depuis le ${trFreqJourFr(debutMesure)} — aucune donnée avant cette date. Données Vercel lues le ${trFreqHeure(f.lu_le)}${f.depuis_cache?' (copie en cache, 1 h maximum)':''}.</p>`;
  return stats+rep+`<h3 style="margin:18px 0 8px;font-size:13px">Visites par jour (fenêtre conservée par Vercel : du ${trFreqJourFr(f.fenetre?.debut)} au ${trFreqJourFr(f.fenetre?.fin)})</h3>`+trFreqGraphique(jours)+`<h3 style="margin:18px 0 8px;font-size:13px">Détail des 14 derniers jours</h3>`+tableau+source;
}

function trFreqBlocPlateforme(insc,erreur){
  if(!insc)return `<div class="tr-admin-empty">${trAdminEscape(erreur||'Inscriptions indisponibles.')}</div>`;
  const c=insc.comptes||{},r=insc.restaurants||{};
  const mois=[...new Set([...(c.par_mois||[]).map(x=>x.mois),...(r.par_mois||[]).map(x=>x.mois)])].sort();
  const comptesM=Object.fromEntries((c.par_mois||[]).map(x=>[x.mois,Number(x.total)]));
  const restosM=Object.fromEntries((r.par_mois||[]).map(x=>[x.mois,Number(x.total)]));
  let cumulC=0,cumulR=0;
  const lignes=mois.map(m=>{cumulC+=comptesM[m]||0;cumulR+=restosM[m]||0;return `<tr><td>${trFreqMoisFr(m)}</td><td>${trFreqNombre(comptesM[m]||0)}</td><td>${trFreqNombre(cumulC)}</td><td>${trFreqNombre(restosM[m]||0)}</td><td>${trFreqNombre(cumulR)}</td></tr>`;}).join('');
  const stats=`<div class="tr-admin-grid tr-admin-grid-3">${trAdminStat('Restaurants enregistrés',trFreqNombre(r.total),'Total actuel (Supabase)')}${trAdminStat('Comptes utilisateurs',trFreqNombre(c.total),'Personnes réellement identifiées (comptes Supabase Auth)')}${trAdminStat('Premier compte créé',c.premier?trFreqJourFr(String(c.premier).slice(0,10)):'—','Début de l’historique disponible')}</div>`;
  const tableau=`<div class="tr-admin-table-wrap"><table style="min-width:0"><thead><tr><th>Mois</th><th>Nouveaux comptes</th><th>Comptes (cumul)</th><th>Nouveaux restaurants*</th><th>Restaurants (cumul)*</th></tr></thead><tbody>${lignes||'<tr><td colspan="5">Aucune inscription enregistrée.</td></tr>'}</tbody></table></div>`;
  const notes=`<p class="tr-admin-muted">Comptes : ${trAdminEscape(c.note||'')}<br>* Restaurants : historique <strong>incomplet</strong> — ${trAdminEscape(r.note||'')} Les mois sans ligne n’ont aucune inscription enregistrée. Calculé le ${trFreqHeure(insc.genere_le)} (fuseau Africa/Dakar).</p>`;
  return stats+tableau+notes;
}

function trFreqAfficher(zone,d,depuisCache){
  const bouton=`<p style="margin:10px 0 0"><button type="button" class="tr-admin-btn tr-admin-btn-light" onclick="trAdminChargerFrequentation(true)">Actualiser les statistiques</button> <span class="tr-admin-muted">${depuisCache?'Affichage mémorisé pendant 1 h pour économiser les ressources.':''}</span></p>`;
  zone.innerHTML=trAdminPanel('Fréquentation du site (visites)',trFreqBlocVisites(d.frequentation),'Visites et visiteurs uniques estimés mesurés par Vercel ; aucune visite n’est enregistrée dans la base de données.')
    +trAdminPanel('Plateforme : restaurants et comptes',trFreqBlocPlateforme(d.inscriptions,d.inscriptions_erreur),'Évolution mensuelle des inscriptions, en distinguant l’historique complet (comptes) de l’historique incomplet (restaurants).')
    +bouton;
}
