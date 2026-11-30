/* TerangaResto — PARAMÈTRES AVANCÉS (administration privée uniquement).
   Module indépendant chargé avec le niveau « admin ». Toutes les lectures et écritures passent par des
   fonctions de la base (tr_admin_pa_*, tr_admin_modele_*, tr_admin_restaurants_gestion, tr_admin_suppression_*,
   tr_admin_assistance_*, tr_admin_diagnostics, tr_admin_sauvegardes) qui refusent tout compte qui n'est pas
   administrateur de la plateforme : masquer ce menu n'est pas la protection, la base l'est.
   Migrations : supabase/migrations-preparees/20261201_*.sql */
'use strict';

const TR_PA_PAGES = [
  {id:'pilotage', label:'Centre de pilotage'},
  {id:'vue', label:'Vue générale'},
  {id:'canaux', label:'Canaux et fonctionnalités'},
  {id:'messages', label:'Messages et notifications'},
  {id:'modeles', label:'Modèles d’e-mail'},
  {id:'restaurants', label:'Restaurants et suppression'},
  {id:'assistance', label:'Assistance'},
  {id:'collectifs', label:'E-mails collectifs'},
  {id:'journal', label:'Journal'},
  {id:'diagnostics', label:'État des services'},
  {id:'sauvegardes', label:'Sauvegardes'}
];
const TR_PA_MESSAGES = [
  ['desactive_global', 'Canal désactivé pour toute la plateforme'],
  ['maintenance', 'Canal en maintenance'],
  ['panne', 'Panne du fournisseur'],
  ['activation_impossible', 'Le restaurant ne peut pas activer / modifier ce canal'],
  ['attente_admin', 'En attente d’une intervention de l’administration']
];
const TR_PA_ETATS = {
  fonctionnel:['Fonctionnel','good'], degrade:['Dégradé','warn'], desactive_volontairement:['Désactivé volontairement','blue'],
  indisponible:['Indisponible','bad'], erreur_a_examiner:['Erreur à examiner','bad'], non_teste:['Non testé','warn'], non_verifiable_ici:['Non vérifiable ici','']
};
const trPa = {page:'pilotage', token:0, reglages:null, rest:{page:1, q:'', statut:'', formule:'', tri:'creation_desc', selection:new Map()},
  modeles:{liste:null, courant:null, mode:'visuel', type:''}, journal:{page:1, cat:'', q:''}, assistance:{q:''}};

function trPaE(v){ return trAdminEscape(v==null?'':v); }
function trPaChip(texte, ton){ return `<span class="tr-admin-chip ${ton||''}">${trPaE(texte)}</span>`; }
function trPaOuiNon(v){ return v ? trPaChip('Oui','good') : trPaChip('Non',''); }
function trPaOctets(n){ n=Number(n)||0; if(n>=1073741824)return (n/1073741824).toFixed(2)+' Go'; if(n>=1048576)return (n/1048576).toFixed(1)+' Mo'; return Math.round(n/1024)+' Ko'; }
async function trPaRpc(nom, args){
  const {data, error} = await supabaseClient.rpc(nom, args||{});
  if(error){
    const absent = error.code==='PGRST202' || /Could not find the function|does not exist/i.test(error.message||'');
    const e = new Error(absent ? 'MIGRATION_ABSENTE' : (error.message||'Erreur serveur.')); e.code = absent ? 'MIGRATION_ABSENTE' : error.code; throw e;
  }
  return data;
}
function trPaErreurHtml(error){
  if(error && error.code==='MIGRATION_ABSENTE') return trAdminPanel('Migration non appliquée',
    `<div class="tr-admin-callout"><strong>Paramètres avancés n’est pas encore installé sur le serveur.</strong>Les fonctions de la base (fichiers <code>supabase/migrations-preparees/20261201_*.sql</code>) doivent être appliquées après votre validation. Aucune action n’est possible d’ici là ; rien n’a été modifié.</div>`);
  return trAdminPanel('Action refusée ou impossible', `<p class="tr-admin-muted">${trPaE(error && error.message || 'Erreur inconnue.')}</p>`);
}
function trPaNav(){
  return `<nav class="tr-admin-filters" aria-label="Sous-rubriques des paramètres avancés" style="flex-wrap:wrap;gap:6px;margin-bottom:14px">${TR_PA_PAGES.map(p=>
    `<button type="button" class="tr-admin-btn ${trPa.page===p.id?'tr-admin-btn-gold':'tr-admin-btn-light'}" aria-current="${trPa.page===p.id?'page':'false'}" onclick="trPaAller('${p.id}')">${trPaE(p.label)}</button>`).join('')}</nav>`;
}
function trPaAller(page){ trPa.page = TR_PA_PAGES.some(p=>p.id===page) ? page : 'pilotage'; void trPaCharger(trAdminLoadToken); }
async function trPaCharger(token){
  const el = document.getElementById('trAdminContent'); if(!el) return;
  const t = ++trPa.token;
  el.innerHTML = trPaNav() + '<div class="tr-admin-loading"><span class="tr-admin-spinner"></span><p>Chargement des réglages vérifiés par le serveur…</p></div>';
  let corps;
  try{ corps = await ({pilotage:trPaPilotage, vue:trPaVue, canaux:trPaCanaux, messages:trPaMessages, modeles:trPaModeles, restaurants:trPaRestaurants,
      assistance:trPaAssistance, collectifs:trPaCollectifs, journal:trPaJournal, diagnostics:trPaDiagnostics, sauvegardes:trPaSauvegardes}[trPa.page])(); }
  catch(error){ corps = trPaErreurHtml(error); }
  if(t !== trPa.token || (token && token !== trAdminLoadToken)) return;
  el.innerHTML = trPaNav() + corps;
}

/* 0. CENTRE DE PILOTAGE ------------------------------------------------------------------------------
   Synthèse en lecture seule calculée par la base (tr_admin_pilotage) : chaque chiffre provient d'une table ou
   d'une mesure réelle (restaurants, paiements, journaux d'envoi, tâches planifiées, contrôles de santé, journal). */
const TR_PA_NIVEAUX = {important:['Important','bad'], attention:['À surveiller','warn'], info:['Information','blue']};
function trPaTuile(titre, etat, lignes, rubrique){
  return `<section class="tr-admin-panel" style="margin:0"><div style="display:flex;justify-content:space-between;gap:8px;align-items:flex-start;margin-bottom:8px"><h3 style="font-size:14px;margin:0">${trPaE(titre)}</h3>${etat}</div>
    <dl style="margin:0;display:grid;grid-template-columns:1fr auto;gap:4px 12px;font-size:12.5px">${lignes.filter(Boolean).map(([k,v])=>`<dt class="tr-admin-muted" style="margin:0">${trPaE(k)}</dt><dd style="margin:0;font-weight:700;text-align:right">${trPaE(v==null?'—':v)}</dd>`).join('')}</dl>
    ${rubrique?`<button type="button" class="tr-admin-inline-link" style="margin-top:8px" onclick="trPaAller('${rubrique}')">Voir le détail <span aria-hidden="true">→</span></button>`:''}</section>`;
}
function trPaEtatTuile(ok, attention, texteOk, texteAtt, texteKo){ return ok ? trPaChip(texteOk||'Normal','good') : attention ? trPaChip(texteAtt||'À surveiller','warn') : trPaChip(texteKo||'À traiter','bad'); }
async function trPaPilotage(){
  const [p, al] = await Promise.all([trPaRpc('tr_admin_pilotage'), trPaRpc('tr_admin_alertes_preventives').catch(()=>({alertes:[]}))]);
  const interventionsFusion = [...(al.alertes||[]), ...(p.interventions||[])].sort((x,y)=>({important:0,attention:1,info:2}[x.niveau]??3)-({important:0,attention:1,info:2}[y.niveau]??3));
  const d = v => v ? trAdminDate(v) : 'Jamais';
  const iv = interventionsFusion;
  const services = p.services||[], taches = p.taches||[], q = p.quotas||{}, a = p.abonnements||{}, pay = p.paiements||{}, n = p.notifications||{}, s = p.securite||{}, inh = p.inhabituel||{}, perf = p.performance||{}, sv = p.sauvegardes||{}, dom = p.domaines||{}, camp = p.campagnes||{};
  const servKo = services.filter(x=>['erreur_a_examiner','indisponible'].includes(x.etat)), servDeg = services.filter(x=>['degrade','non_teste'].includes(x.etat));
  const tachesKo = taches.filter(t=>t.echecs_24h>0), tachesInactives = taches.filter(t=>t.active===false);
  const ec = n.emails_commande_7j||{}, wa = n.whatsapp_7j||{};
  const pctBase = q.base_limite_octets ? Math.round(100*q.base_octets/q.base_limite_octets) : null, pctSto = q.stockage_limite_octets ? Math.round(100*q.stockage_octets/q.stockage_limite_octets) : null;
  const sante = p.sante||{}, santeKo = (sante.services||[]).filter(x=>x.statut && x.statut!=='healthy');
  const canaux = p.canaux||[];
  const interventions = iv.length ? `<div style="display:flex;flex-direction:column;gap:8px">${iv.map(i=>{ const nv=TR_PA_NIVEAUX[i.niveau]||[i.niveau,'']; return `<div class="tr-admin-callout" style="display:flex;gap:12px;justify-content:space-between;align-items:center;flex-wrap:wrap;margin:0"><div><p style="margin:0 0 3px">${trPaChip(nv[0],nv[1])} <strong>${trPaE(i.titre)}</strong></p><p class="tr-admin-muted" style="margin:0">${trPaE(i.detail||'')}</p></div>${i.rubrique?`<button type="button" class="tr-admin-btn tr-admin-btn-light" onclick="trPaAller('${trPaE(i.rubrique)}')">Ouvrir</button>`:''}</div>`; }).join('')}</div>` : '<p class="tr-admin-muted">Aucune intervention requise d’après les mesures actuelles.</p>';
  const tuiles = [
    trPaTuile('Abonnements', trPaEtatTuile(!a.expirent_7j, true, 'Stable', `${a.expirent_7j} expire(nt) bientôt`), [['Restaurants', a.total], ['Abonnements actifs', a.actifs], ['Essais en cours', a.essais], ['Expirés', a.expires], ['Expirent sous 7 jours', a.expirent_7j], ['Vitrines publiées', a.publies]], 'restaurants'),
    trPaTuile('Paiements PayTech', trPaEtatTuile(pay.confirmes_30j>0 && !pay.echecs_7j && !pay.en_attente_plus_1h, !pay.echecs_7j, 'Paiements confirmés', 'Aucun paiement récent', 'Échecs ou blocages'), [['Confirmés (30 j)', pay.confirmes_30j], ['Montant (30 j)', (Number(pay.montant_30j)||0).toLocaleString('fr-FR')+' FCFA'], ['Dernier paiement confirmé', d(pay.dernier_confirme)], ['En attente > 1 h', pay.en_attente_plus_1h], ['Échecs (7 j)', pay.echecs_7j]], 'diagnostics'),
    trPaTuile('Notifications de commande', trPaEtatTuile(!ec.echecs && canaux.some(c=>c.utilisable&&c.utilisent>0), !ec.echecs, 'Fonctionnelles', 'Aucun restaurant abonné'), [...canaux.map(c=>[`${c.libelle} — ${c.utilisable?'disponible':'bloqué'}`, `${c.utilisent} restaurant(s)`]), ['E-mails envoyés (7 j)', ec.envoyes], ['E-mails en échec (7 j)', ec.echecs], ['WhatsApp en échec (7 j)', wa.echecs_7j]], 'canaux'),
    trPaTuile('Intégrations', trPaEtatTuile(!servKo.length && !servDeg.length, !servKo.length, 'Toutes fonctionnelles', `${servDeg.length} à vérifier`, `${servKo.length} en erreur`), services.filter(x=>x.etat!=='non_verifiable_ici').map(x=>[x.service, (TR_PA_ETATS[x.etat]||[x.etat])[0]]), 'diagnostics'),
    trPaTuile('Contrôles de santé', trPaEtatTuile(!santeKo.length && (p.incidents||[]).length===0, !(p.incidents||[]).length, 'Aucun incident', `${santeKo.length} service(s) à vérifier`, `${(p.incidents||[]).length} incident(s) ouvert(s)`), [['Dernière mesure', d(sante.derniere_mesure)], ['Services mesurés', (sante.services||[]).length], ['Non sains', santeKo.length], ['Incidents ouverts', (p.incidents||[]).length]], 'diagnostics'),
    trPaTuile('Tâches automatiques', trPaEtatTuile(!tachesKo.length, false, 'Sans échec', '', `${tachesKo.length} en échec`), [['Tâches planifiées', taches.length], ['Désactivées', tachesInactives.length], ['En échec (24 h)', tachesKo.length], ...tachesKo.slice(0,3).map(t=>[t.tache, t.echecs_24h+' échec(s)'])], 'diagnostics'),
    trPaTuile('Sécurité et accès', trPaEtatTuile(!s.assistances_actives, true, 'Aucun accès ouvert', `${s.assistances_actives} assistance(s) en cours`), [['Administrateurs', s.administrateurs], ['Assistances en cours', s.assistances_actives], ['Demandes en attente', s.assistances_en_attente], ['Actions sous assistance (7 j)', s.actions_assistance_7j], ['Actions sensibles (7 j)', s.actions_sensibles_7j], s.derniere_action_sensible?['Dernière', `${d(s.derniere_action_sensible.le)} · ${s.derniere_action_sensible.element}`]:null], 'journal'),
    trPaTuile('Quotas', trPaEtatTuile((pctBase||0)<70 && (pctSto||0)<70, (pctBase||0)<85 && (pctSto||0)<85, 'Marge suffisante', 'Plus de 70 %', 'Plus de 85 %'), [['Base de données', `${trPaOctets(q.base_octets)} / ${trPaOctets(q.base_limite_octets)} (${pctBase??'—'} %)`], ['Stockage', `${trPaOctets(q.stockage_octets)} / ${trPaOctets(q.stockage_limite_octets)} (${pctSto??'—'} %)`], ['Historique des tâches', trPaOctets(q.historique_taches_octets)], ['E-mails collectifs envoyés aujourd’hui', (p.quota_mail&&p.quota_mail.aujourdhui)?p.quota_mail.aujourdhui.accepted_count:0]], 'diagnostics'),
    trPaTuile('Sauvegardes', trPaEtatTuile(sv.derniere_declaree && sv.derniere_declaree.restauration_testee_le, (sv.points_de_restauration||[]).length>0, 'Restauration testée', 'Point interne seulement', 'Aucune sauvegarde'), [['Sauvegarde automatique Supabase', 'Non (offre gratuite)'], ['Dernière sauvegarde déclarée', sv.derniere_declaree?d(sv.derniere_declaree.le):'Aucune'], ['Restauration testée', sv.derniere_declaree&&sv.derniere_declaree.restauration_testee_le?d(sv.derniere_declaree.restauration_testee_le):'Jamais'], ['Points de restauration internes', (sv.points_de_restauration||[]).join(', ')||'Aucun']], 'sauvegardes'),
    trPaTuile('Évènements inhabituels', trPaEtatTuile(!inh.restaurants_supprimes_7j, true, 'Rien d’inhabituel', 'Suppressions récentes'), [['Commandes (24 h)', inh.commandes_24h], ['Moyenne par jour (30 j)', inh.moyenne_jour_30j], ['Restaurants créés (24 h)', inh.restaurants_crees_24h], ['Restaurants supprimés (7 j)', inh.restaurants_supprimes_7j]], 'journal'),
    trPaTuile('Performance et volumes', trPaChip('Mesuré','blue'), (perf.plus_grosses_tables||[]).map(t=>[t.table, trPaOctets(t.octets)]), 'diagnostics'),
    trPaTuile('Fonctionnalités verrouillées', ((p.fonctionnalites_restreintes||[]).length+canaux.filter(c=>!c.utilisable).length)?trPaChip(((p.fonctionnalites_restreintes||[]).length+canaux.filter(c=>!c.utilisable).length)+' restreint(s)','warn'):trPaChip('Aucune','good'), [...(p.fonctionnalites_restreintes||[]).map(f=>[f.libelle, f.etat==='desactivee'?'Désactivée':'Verrouillée']), ...canaux.filter(c=>!c.utilisable).map(c=>['Canal '+c.libelle, 'Bloqué'])], 'canaux'),
    trPaTuile('Domaines personnalisés', trPaEtatTuile(!dom.echecs_30j && !dom.paiement_en_attente_30j, !dom.echecs_30j, 'Normal', 'Paiements en attente', 'Échecs'), [['Domaines enregistrés', dom.enregistres], ['Paiements en attente (30 j)', dom.paiement_en_attente_30j], ['Échecs (30 j)', dom.echecs_30j], ['Expirent sous 30 jours', dom.expirent_30j]], null),
    trPaTuile('Rappels et campagnes', trPaChip('Mesuré','blue'), [['Rappels d’abonnement (7 j)', n.rappels_abonnement_7j], ['Dernier rappel envoyé', d(n.dernier_rappel)], ['Campagnes non archivées en cours ou en pause', camp.en_cours], camp.derniere_campagne?['Dernière campagne', `${d(camp.derniere_campagne.le)} · ${camp.derniere_campagne.statut}`]:null], 'collectifs')
  ];
  return trAdminPanel('Interventions requises', interventions, `Déduites automatiquement des mesures — ${trAdminDate(p.mesure_le)}.`)
    + `<div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(280px,1fr));gap:14px;margin-top:14px">${tuiles.join('')}</div>`
    + `<p class="tr-admin-muted" style="margin-top:12px">Sources : restaurants, payments, domain_orders, tr_envois_email_commande, order_notification_deliveries, cron.job_run_details, tr_system_health_checks/incidents, tr_journal_plateforme, tr_sauvegardes. Vercel et les journaux des fonctions Edge ne sont pas lisibles depuis la base.</p>`;
}

/* 1. VUE GÉNÉRALE ------------------------------------------------------------------------------- */
async function trPaVue(){
  const [r, g, d, j] = await Promise.all([trPaRpc('tr_admin_pa_reglages'), trPaRpc('tr_admin_restaurants_gestion', {p_page:1}),
    trPaRpc('tr_admin_diagnostics'), trPaRpc('tr_admin_pa_journal', {p_page:1})]);
  trPa.reglages = r;
  const c = g.compteurs || {};
  const alertes = (d.services||[]).filter(s=>['erreur_a_examiner','indisponible','degrade'].includes(s.etat));
  const canaux = (r.canaux||[]).map(k=>{ const e=k.effectif||{}; return `<tr><td><strong>${trPaE(k.libelle)}</strong></td><td>${e.utilisable?trPaChip('Utilisable','good'):trPaChip(k.etat_force==='desactive'?'Désactivé':'Indisponible','bad')}</td><td>${trPaE(k.restaurants_utilisant)}</td><td>${trPaOuiNon(k.actif_par_defaut)}</td><td>${trPaE({aucun:'Aucun',active:'Toujours activé',desactive:'Toujours désactivé'}[k.etat_force])}</td></tr>`; }).join('');
  const verrous = (r.fonctionnalites||[]).filter(f=>!f.effectif.autorisee || f.effectif.verrouillee);
  return `<div class="tr-admin-grid tr-admin-grid-3">${trAdminStat('Restaurants', c.total, 'Enregistrés aujourd’hui')}${trAdminStat('Abonnements actifs', c.actifs, 'Période payée en cours')}${trAdminStat('Essais en cours', c.essais, 'Essai gratuit non expiré')}${trAdminStat('Expirés', c.expires, 'Essai ou période terminés')}${trAdminStat('Supprimés', c.supprimes, 'Par Paramètres avancés')}${trAdminStat('Alertes de service', alertes.length, 'Voir « État des services »')}</div>
    ${alertes.length?trAdminPanel('À examiner', alertes.map(s=>`<div class="tr-admin-callout" style="margin-bottom:8px"><strong>${trPaE(s.service)} — ${trPaE((TR_PA_ETATS[s.etat]||[s.etat])[0])}</strong>${trPaE(typeof s.detail==='string'?s.detail:JSON.stringify(s.detail))}</div>`).join('')):''}
    ${trAdminPanel('Canaux de notification', `<div class="tr-admin-table-wrap"><table><thead><tr><th>Canal</th><th>État effectif</th><th>Restaurants qui l’utilisent</th><th>Activé par défaut</th><th>Verrouillage</th></tr></thead><tbody>${canaux}</tbody></table></div><button type="button" class="tr-admin-btn tr-admin-btn-light" onclick="trPaAller('canaux')">Gérer les canaux</button>`, 'État appliqué par la base à tous les restaurants.')}
    ${trAdminPanel('Fonctionnalités restreintes', verrous.length?verrous.map(f=>`<p style="font-size:13px;margin:4px 0"><strong>${trPaE(f.libelle)}</strong> — ${f.effectif.autorisee?trPaChip('Verrouillée','warn'):trPaChip('Désactivée','bad')}</p>`).join(''):'<p class="tr-admin-muted">Aucune : toutes les fonctionnalités sont autorisées et laissées au choix des restaurants.</p>')}
    ${trAdminPanel('Dernières modifications', trPaJournalTable(j.lignes||[]), 'Journal inaltérable de la plateforme.')}`;
}

/* 2. CANAUX ET FONCTIONNALITÉS ------------------------------------------------------------------------ */
function trPaSelect(id, valeur, options){ return `<select id="${id}" class="tr-admin-select">${options.map(([v,l])=>`<option value="${v}" ${v===valeur?'selected':''}>${trPaE(l)}</option>`).join('')}</select>`; }
function trPaCase(id, coche, libelle){ return `<label style="display:flex;gap:8px;align-items:center;font-size:13px;margin:6px 0"><input type="checkbox" id="${id}" ${coche?'checked':''}> ${trPaE(libelle)}</label>`; }
const TR_PA_PORTEES = [['tous','Restaurants existants et nouveaux'],['existants','Restaurants existants seulement'],['nouveaux','Nouveaux restaurants seulement (réglages)']];
const TR_PA_STATUT_CANAL = {actif:['Activé par le restaurant','good'], impose:['Imposé par TerangaResto','blue'], desactive_restaurant:['Désactivé par le restaurant',''], bloque_global:['Bloqué par TerangaResto','bad']};
function trPaEtatGlobalCanal(k){
  const e=k.effectif||{};
  if(!k.disponible || k.etat_force==='desactive') return trPaChip('Bloqué pour toute la plateforme','bad');
  if(k.etat_service==='maintenance') return trPaChip('En maintenance','warn');
  if(k.etat_service==='panne') return trPaChip('Panne du fournisseur','bad');
  if(!k.fournisseur_pret) return trPaChip('Fournisseur non prêt','warn');
  if(k.etat_force==='active') return trPaChip('Imposé à tous les restaurants','blue');
  return e.utilisable ? trPaChip('Disponible pour tous les restaurants','good') : trPaChip('Indisponible','bad');
}
function trPaServiceReelHtml(k){
  const s=k.service_reel||{}, d=v=>v?trAdminDate(v):'—';
  if(s.envoyes_7j==null) return `<p class="tr-admin-muted">${trPaE(s.source||'Aucun suivi d’envoi.')}</p>`;
  const etat = (s.echecs_7j>0 && !s.envoyes_7j) ? trPaChip('Erreur à examiner','bad') : s.echecs_7j>0 ? trPaChip('Dégradé','warn') : s.envoyes_7j>0 ? trPaChip('Envois réussis','good') : trPaChip('Aucun envoi sur 7 jours','');
  return `<p style="margin:0 0 6px">${etat}</p><div class="tr-admin-detail-grid">
    <div class="tr-admin-detail-item"><span>Envoyés (7 j)</span><strong>${trPaE(s.envoyes_7j)}</strong></div>
    <div class="tr-admin-detail-item"><span>Échecs (7 j)</span><strong>${trPaE(s.echecs_7j)}</strong></div>
    ${s.ignores_7j!=null?`<div class="tr-admin-detail-item"><span>Non envoyés (canal non activé ou bloqué)</span><strong>${trPaE(s.ignores_7j)}</strong></div>`:''}
    ${s.en_attente!=null?`<div class="tr-admin-detail-item"><span>En attente</span><strong>${trPaE(s.en_attente)}</strong></div>`:''}
    <div class="tr-admin-detail-item"><span>Dernier envoi réussi</span><strong>${trPaE(d(s.dernier_envoi_reussi))}</strong></div>
    ${s.derniere_erreur?`<div class="tr-admin-detail-item"><span>Dernière erreur</span><strong style="font-weight:500">${trPaE(s.derniere_erreur)}</strong></div>`:''}
  </div><p class="tr-admin-muted" style="margin-top:4px">Source : ${trPaE(s.source)}.</p>`;
}
async function trPaCanaux(){
  const [r, det] = await Promise.all([trPaRpc('tr_admin_pa_reglages'), trPaRpc('tr_admin_pa_canaux_detail')]);
  trPa.reglages = r; trPa.canauxDetail = det;
  const total = det.restaurants_total||0;
  const canaux = (det.canaux||[]).map(k=>{ const id='trPaC_'+k.canal, e=k.effectif||{}, c=k.compteurs||{};
    const hist = (k.historique||[]).map(h=>`<tr><td>${trPaE(trAdminDate(h.le))}</td><td>${trPaE(h.par||'—')}</td><td>${h.avant?trPaE(`disponible ${h.avant.disponible?'oui':'non'} · défaut ${h.avant.actif_par_defaut?'oui':'non'} · forcé ${h.avant.etat_force||'—'}`):'—'}</td><td>${h.apres?trPaE(`disponible ${h.apres.disponible?'oui':'non'} · défaut ${h.apres.actif_par_defaut?'oui':'non'} · forcé ${h.apres.etat_force||'—'}`):'—'}</td></tr>`).join('');
    return trAdminPanel(k.libelle, `
      <p style="margin-bottom:10px;display:flex;gap:6px;flex-wrap:wrap">${trPaEtatGlobalCanal(k)}${k.modifiable_par_restaurant&&k.etat_force==='aucun'?trPaChip('Choix libre des restaurants','good'):trPaChip('Choix verrouillé','warn')}</p>
      <div class="tr-admin-grid tr-admin-grid-3" style="margin-bottom:10px">
        ${trAdminStat('1 · Disponibilité globale', e.utilisable?'Oui':'Non', 'Décidée par l’administration')}
        ${trAdminStat('2 · Nouveaux restaurants', k.nouveaux_restaurants_recevront?'Activé':'Désactivé', 'Réglage à la création du restaurant')}
        ${trAdminStat('3 · Choix des restaurants', `${c.utilisent||0} / ${total}`, 'Restaurants qui l’utilisent')}
      </div>
      <div class="tr-admin-detail-grid">
        <div class="tr-admin-detail-item"><span>L’utilisent</span><strong>${trPaE(c.utilisent||0)}</strong></div>
        <div class="tr-admin-detail-item"><span>Désactivé par le restaurant</span><strong>${trPaE(c.desactive_par_restaurant||0)}</strong></div>
        <div class="tr-admin-detail-item"><span>Bloqués par TerangaResto</span><strong>${trPaE(c.bloques_globalement||0)}</strong></div>
        ${c.choix_conserves_mais_bloques?`<div class="tr-admin-detail-item"><span>Choix conservé mais bloqué</span><strong>${trPaE(c.choix_conserves_mais_bloques)}</strong></div>`:''}
        ${c.adresse_ou_numero_manquant?`<div class="tr-admin-detail-item"><span>Activé sans ${k.canal==='whatsapp'?'numéro':'adresse'}</span><strong>${trPaE(c.adresse_ou_numero_manquant)}</strong></div>`:''}
        <div class="tr-admin-detail-item"><span>Message affiché aux restaurants</span><strong style="font-weight:500">${trPaE(e.message||'Aucun (canal utilisable)')}</strong></div>
        <div class="tr-admin-detail-item"><span>Dernière modification</span><strong style="font-weight:500">${trPaE(k.maj_le?trAdminDate(k.maj_le):'—')}${k.maj_par?' · '+trPaE(k.maj_par):''}</strong></div>
      </div>
      <h3 style="font-size:13px;margin:14px 0 6px">État réel du service</h3>${trPaServiceReelHtml(k)}
      <details style="margin-top:12px"><summary style="cursor:pointer;font-weight:700;font-size:13px">Modifier les réglages de ${trPaE(k.libelle)}</summary>
      ${trPaCase(id+'_dispo', k.disponible, '1 · Disponible pour toute la plateforme')}
      ${trPaCase(id+'_defaut', k.actif_par_defaut, '2 · Activé automatiquement pour les nouveaux restaurants')}
      ${trPaCase(id+'_modif', k.modifiable_par_restaurant, '3 · Chaque restaurant peut l’activer ou le désactiver')}
      ${trPaCase(id+'_pret', k.fournisseur_pret, 'Fournisseur connecté et prêt (testé)')}
      <div class="tr-admin-filters" style="margin-top:8px"><label class="tr-admin-muted" style="margin:0">Verrouillage</label>${trPaSelect(id+'_force', k.etat_force, [['aucun','Aucun (choix du restaurant)'],['active','Imposé à tous'],['desactive','Bloqué pour tous']])}
        <label class="tr-admin-muted" style="margin:0">Service</label>${trPaSelect(id+'_service', k.etat_service, [['normal','Normal'],['maintenance','Maintenance'],['panne','Panne du fournisseur']])}
        <label class="tr-admin-muted" style="margin:0">Fournisseur</label><input id="${id}_fourn" class="tr-admin-input" value="${trPaE(k.fournisseur||'')}" maxlength="40" style="max-width:140px"></div>
      <div class="tr-admin-filters"><label class="tr-admin-muted" style="margin:0">Appliquer à</label>${trPaSelect(id+'_portee','nouveaux',TR_PA_PORTEES)}
        <button type="button" class="tr-admin-btn tr-admin-btn-gold" onclick="trPaEnregistrerCanal('${k.canal}')">Enregistrer ${trPaE(k.libelle)}</button></div>
      <p class="tr-admin-muted">« Nouveaux restaurants seulement » ne touche à aucun restaurant existant. « Restaurants existants » peut retirer ce canal aux restaurants qui l’ont activé si vous le bloquez : une confirmation détaillée est demandée.</p>
      </details>
      ${hist?`<details style="margin-top:8px"><summary style="cursor:pointer;font-size:13px">Historique des modifications (${(k.historique||[]).length})</summary><div class="tr-admin-table-wrap"><table><thead><tr><th>Date</th><th>Par</th><th>Avant</th><th>Après</th></tr></thead><tbody>${hist}</tbody></table></div></details>`:''}`,
      'Trois réglages distincts : disponibilité pour toute la plateforme, activation par défaut des nouveaux restaurants, et choix individuel de chaque restaurant.'); }).join('');
  const q = (trPa.canauxQ||'').toLowerCase();
  const lignes = (det.restaurants||[]).filter(x=>!q || String(x.nom||'').toLowerCase().includes(q) || String(x.slug||'').includes(q) || String(x.email||'').toLowerCase().includes(q));
  const choix = trAdminPanel('Choix de chaque restaurant', `<div class="tr-admin-filters"><input id="trPaCanQ" class="tr-admin-input" placeholder="Rechercher un restaurant ou une adresse" value="${trPaE(trPa.canauxQ||'')}" onkeydown="if(event.key==='Enter'){trPa.canauxQ=this.value;void trPaCharger(trAdminLoadToken);}"><button type="button" class="tr-admin-btn tr-admin-btn-light" onclick="trPa.canauxQ=trPaVal('trPaCanQ');void trPaCharger(trAdminLoadToken)">Rechercher</button></div>
    <div class="tr-admin-table-wrap"><table><thead><tr><th>Restaurant</th>${(det.canaux||[]).map(k=>`<th>${trPaE(k.libelle)}</th>`).join('')}<th>Adresse de réception</th><th>Dernier e-mail de commande</th></tr></thead><tbody>${lignes.map(x=>`<tr><td><strong>${trPaE(x.nom||'Sans nom')}</strong><div class="tr-admin-muted" style="margin:0">${trPaE(x.slug||'')}</div></td>${(det.canaux||[]).map(k=>{ const st=TR_PA_STATUT_CANAL[(x.statuts||{})[k.canal]]||['—','']; return `<td>${trPaChip(st[0],st[1])}</td>`; }).join('')}<td>${trPaE(x.email||'Adresse du propriétaire')}${x.email&&!x.email_verifie?'<div class="tr-admin-muted" style="margin:0">non vérifiée</div>':''}</td><td>${x.dernier_email?trPaE(trAdminDate(x.dernier_email.le)+' · '+({envoye:'envoyé',echec:'échec',ignore:'non envoyé'}[x.dernier_email.statut]||x.dernier_email.statut)):'—'}</td></tr>`).join('')||'<tr><td colspan="6">Aucun restaurant.</td></tr>'}</tbody></table></div>`,
    'Lecture seule : chaque restaurant active ou désactive lui-même ses canaux dans Paramètres › Général. « Bloqué par TerangaResto » signifie que le canal est coupé pour toute la plateforme.');
  const fonctions = (r.fonctionnalites||[]).map(f=>{ const id='trPaF_'+f.cle, e=f.effectif||{};
    return `<tr><td><strong>${trPaE(f.libelle)}</strong><div class="tr-admin-muted" style="margin:2px 0 0">${trPaE(f.description)}</div><div style="font-size:11.5px;color:#9a5b12;margin-top:4px">Conséquence : ${trPaE(f.consequence)}</div></td>
      <td>${e.autorisee?(e.verrouillee?trPaChip('Verrouillée','warn'):trPaChip('Libre','good')):trPaChip('Désactivée','bad')}</td>
      <td>${trPaCase(id+'_auto', f.autorisee, 'Autorisée')}${trPaCase(id+'_defaut', f.active_par_defaut, 'Activée par défaut')}${trPaCase(id+'_modif', f.modifiable_par_restaurant, 'Modifiable par le restaurant')}
        ${trPaSelect(id+'_force', f.etat_force, [['aucun','Aucun forçage'],...(f.forcage_actif_possible?[['active','Toujours activée']]:[]),['desactive','Toujours désactivée']])}
        <textarea id="${id}_msg" class="tr-admin-input" rows="2" style="width:100%;margin-top:6px" placeholder="Message affiché si indisponible">${trPaE(f.message||'')}</textarea>
        <div class="tr-admin-filters" style="margin-top:6px">${trPaSelect(id+'_portee','tous',TR_PA_PORTEES)}<button type="button" class="tr-admin-btn tr-admin-btn-light" onclick="trPaEnregistrerFonction('${f.cle}')">Enregistrer</button></div></td></tr>`; }).join('');
  return canaux + choix + trAdminPanel('Ajouter un canal', `<div class="tr-admin-filters"><input id="trPaNvCanal" class="tr-admin-input" placeholder="identifiant (ex. sms)" maxlength="30"><input id="trPaNvLib" class="tr-admin-input" placeholder="Libellé (ex. SMS)" maxlength="60"><input id="trPaNvDesc" class="tr-admin-input" placeholder="Description" maxlength="300" style="min-width:240px"><button type="button" class="tr-admin-btn tr-admin-btn-light" onclick="trPaAjouterCanal()">Ajouter (désactivé)</button></div>`, 'Un nouveau canal est créé désactivé : il ne sera proposé qu’une fois son fournisseur branché et testé.')
    + trAdminPanel('Fonctionnalités de la plateforme', `<div class="tr-admin-table-wrap"><table><thead><tr><th>Fonctionnalité</th><th>État</th><th>Réglages</th></tr></thead><tbody>${fonctions}</tbody></table></div>`, 'Chaque réglage est contrôlé par la base (moyens de paiement, livraison, avis, domaines). Les commandes et les paiements ne sont jamais bloqués sans votre décision explicite.');
}
function trPaVal(id){ const el=document.getElementById(id); return el ? (el.type==='checkbox' ? el.checked : el.value) : undefined; }
async function trPaEnregistrerCanal(canal){
  const id='trPaC_'+canal;
  const reglages = {disponible:trPaVal(id+'_dispo'), actif_par_defaut:trPaVal(id+'_defaut'), modifiable_par_restaurant:trPaVal(id+'_modif'),
    fournisseur_pret:trPaVal(id+'_pret'), etat_force:trPaVal(id+'_force'), etat_service:trPaVal(id+'_service'), fournisseur:trPaVal(id+'_fourn')};
  const portee = trPaVal(id+'_portee');
  try{
    const imp = await trPaRpc('tr_admin_pa_impact_canal', {p_canal:canal});
    const coupe = !reglages.disponible || reglages.etat_force==='desactive' || reglages.etat_service!=='normal' || !reglages.fournisseur_pret;
    const msg = `Canal : ${canal}\nDisponible : ${reglages.disponible?'oui':'non'} · État forcé : ${reglages.etat_force} · Service : ${reglages.etat_service} · Fournisseur prêt : ${reglages.fournisseur_pret?'oui':'non'}\nApplication : ${TR_PA_PORTEES.find(p=>p[0]===portee)[1]}\n\n`
      + (coupe ? `CONSÉQUENCE : le canal devient inutilisable. ${imp.restaurants_utilisant} restaurant(s) l’utilisent ; ${portee==='nouveaux'?'ils le garderont dans leurs réglages mais AUCUN envoi ne partira (la base bloque l’envoi).':'ils basculeront sur le premier autre canal utilisable (e-mail), et '+imp.envois_en_attente+' envoi(s) en attente seront annulés.'}`
               : (reglages.etat_force==='active' && portee!=='nouveaux' ? `CONSÉQUENCE : ce canal sera imposé aux ${imp.restaurants_total} restaurants.` : 'Aucun restaurant ne perd ce canal.'))
      + '\n\nConfirmer ?';
    if(!confirm(msg)) return;
    const res = await trPaRpc('tr_admin_pa_enregistrer_canal', {p_canal:canal, p_reglages:reglages, p_portee:portee});
    toast(`Canal enregistré. Restaurants basculés : ${res.restaurants_bascules||0}, imposés : ${res.restaurants_forces||0}.`);
    void trPaCharger(trAdminLoadToken);
  }catch(error){ trAdminSetNotice(error.code==='MIGRATION_ABSENTE'?'Migration non appliquée.':error.message, true); }
}
async function trPaEnregistrerFonction(cle){
  const id='trPaF_'+cle, f=(trPa.reglages.fonctionnalites||[]).find(x=>x.cle===cle)||{};
  const reglages = {autorisee:trPaVal(id+'_auto'), active_par_defaut:trPaVal(id+'_defaut'), modifiable_par_restaurant:trPaVal(id+'_modif'), etat_force:trPaVal(id+'_force'), message:trPaVal(id+'_msg')};
  const portee = trPaVal(id+'_portee');
  try{
    const imp = await trPaRpc('tr_admin_pa_impact_fonctionnalite', {p_cle:cle});
    const restreint = !reglages.autorisee || reglages.etat_force!=='aucun' || !reglages.modifiable_par_restaurant;
    if(restreint || f.sensible){
      const msg = `${f.libelle}\n\nCe que cela change pour les restaurants :\n${f.consequence}\n\n`
        + (imp.restaurants_utilisant!=null?`Restaurants qui l’utilisent aujourd’hui : ${imp.restaurants_utilisant} / ${imp.restaurants_total}\n`:'')
        + `Application : ${TR_PA_PORTEES.find(p=>p[0]===portee)[1]}\n\nConfirmer ?`;
      if(!confirm(msg)) return;
    }
    const res = await trPaRpc('tr_admin_pa_enregistrer_fonctionnalite', {p_cle:cle, p_reglages:reglages, p_portee:portee});
    toast(`Fonctionnalité enregistrée. Restaurants mis en conformité : ${res.restaurants_mis_en_conformite||0}.`);
    void trPaCharger(trAdminLoadToken);
  }catch(error){ trAdminSetNotice(error.code==='MIGRATION_ABSENTE'?'Migration non appliquée.':error.message, true); }
}
async function trPaAjouterCanal(){
  try{ await trPaRpc('tr_admin_pa_ajouter_canal', {p_canal:trPaVal('trPaNvCanal'), p_libelle:trPaVal('trPaNvLib'), p_description:trPaVal('trPaNvDesc')}); toast('Canal ajouté (désactivé).'); void trPaCharger(trAdminLoadToken); }
  catch(error){ trAdminSetNotice(error.message, true); }
}

/* 3. MESSAGES ET NOTIFICATIONS --------------------------------------------------------------------- */
const TR_PA_MSG_ETATS = {en_cours:['Affiché en ce moment','good'], programme:['Programmé','blue'], termine:['Terminé',''], desactive:['Désactivé','bad']};
const TR_PA_MSG_NIVEAUX = {info:['Information','#28599e','#eaf1ff'], attention:['Attention','#875b0c','#fff4d9'], important:['Important','#a82f3a','#fdeced']};
function trPaApercuAnnonceHtml(titre, texte, niveau){ const n=TR_PA_MSG_NIVEAUX[niveau]||TR_PA_MSG_NIVEAUX.info;
  return `<div style="background:${n[2]};color:${n[1]};padding:9px 14px;border-radius:9px;font-size:13px;max-width:640px"><strong>${trPaE(titre||'(titre)')}</strong> — ${trPaE(texte||'(texte)')}</div>`; }
function trPaDateLocale(v){ if(!v) return ''; const d=new Date(v); if(isNaN(d)) return ''; const z=n=>String(n).padStart(2,'0'); return `${d.getFullYear()}-${z(d.getMonth()+1)}-${z(d.getDate())}T${z(d.getHours())}:${z(d.getMinutes())}`; }
function trPaFormulaireMessage(m){
  m = m || {niveau:'info', emplacement:'bandeau', cible:'tous', restaurants:[]};
  trPa.msgEdition = m; trPa.msgSelection = new Set(m.restaurants||[]);
  const restos = (trPa.msgRestos||[]);
  const el = document.getElementById('trPaMsgForm'); if(!el) return;
  el.innerHTML = `<div class="tr-admin-callout" style="margin:0">
    <div class="tr-admin-filters"><input id="trPaMsgTitre" class="tr-admin-input" maxlength="120" placeholder="Titre" value="${trPaE(m.titre||'')}" style="min-width:260px" oninput="trPaMsgApercu()">
      ${trPaSelect('trPaMsgNiveau', m.niveau, [['info','Information'],['attention','Attention'],['important','Important']])}
      ${trPaSelect('trPaMsgEmpl', m.emplacement, [['bandeau','Bandeau en haut de toutes les pages'],['vue_ensemble','Page « Vue d’ensemble »']])}</div>
    <textarea id="trPaMsgTexte" class="tr-admin-input" rows="3" maxlength="800" style="width:100%" placeholder="Texte affiché aux restaurants" oninput="trPaMsgApercu()">${trPaE(m.texte||'')}</textarea>
    <div class="tr-admin-filters"><label class="tr-admin-muted" style="margin:0">Début</label><input id="trPaMsgDebut" type="datetime-local" class="tr-admin-input" value="${trPaDateLocale(m.debut)}">
      <label class="tr-admin-muted" style="margin:0">Fin (facultative)</label><input id="trPaMsgFin" type="datetime-local" class="tr-admin-input" value="${trPaDateLocale(m.fin)}">
      ${trPaSelect('trPaMsgCible', m.cible, [['tous','Tous les restaurants'],['selection','Restaurants choisis']])}</div>
    <details ${m.cible==='selection'?'open':''}><summary style="cursor:pointer;font-size:13px">Restaurants choisis (${trPa.msgSelection.size})</summary>
      <input class="tr-admin-input" placeholder="Filtrer" oninput="document.querySelectorAll('#trPaMsgListe label').forEach(l=>l.hidden=!l.textContent.toLowerCase().includes(this.value.toLowerCase()))" style="margin:6px 0">
      <div id="trPaMsgListe" style="max-height:200px;overflow:auto;columns:2">${restos.map(r=>`<label style="display:block;font-size:12.5px"><input type="checkbox" value="${trPaE(r.id)}" ${trPa.msgSelection.has(r.id)?'checked':''} onchange="this.checked?trPa.msgSelection.add(this.value):trPa.msgSelection.delete(this.value)"> ${trPaE(r.nom||r.slug)}</label>`).join('')}</div></details>
    <p class="tr-admin-muted" style="margin:8px 0 4px">Aperçu dans le gestionnaire :</p><div id="trPaMsgApercu">${trPaApercuAnnonceHtml(m.titre, m.texte, m.niveau)}</div>
    <div class="tr-admin-filters" style="margin-top:8px"><button type="button" class="tr-admin-btn tr-admin-btn-gold" onclick="trPaEnregistrerMessage()">${m.id?'Enregistrer les modifications':'Publier le message'}</button><button type="button" class="tr-admin-btn tr-admin-btn-light" onclick="document.getElementById('trPaMsgForm').innerHTML=''">Annuler</button></div></div>`;
  document.getElementById('trPaMsgNiveau').onchange = trPaMsgApercu;
}
function trPaMsgApercu(){ const a=document.getElementById('trPaMsgApercu'); if(a) a.innerHTML = trPaApercuAnnonceHtml(trPaVal('trPaMsgTitre'), trPaVal('trPaMsgTexte'), trPaVal('trPaMsgNiveau')); }
async function trPaEnregistrerMessage(){
  const m = trPa.msgEdition||{}, iso = v => v ? new Date(v).toISOString() : '';
  const p = {id:m.id||'', titre:trPaVal('trPaMsgTitre'), texte:trPaVal('trPaMsgTexte'), niveau:trPaVal('trPaMsgNiveau'), emplacement:trPaVal('trPaMsgEmpl'),
    debut:iso(trPaVal('trPaMsgDebut')), fin:iso(trPaVal('trPaMsgFin')), cible:trPaVal('trPaMsgCible'), restaurants:[...(trPa.msgSelection||[])]};
  const n = p.cible==='tous' ? (trPa.msgRestos||[]).length : p.restaurants.length;
  if(!confirm(`${m.id?'Modifier':'Publier'} ce message pour ${n} restaurant(s) ?\n\n« ${p.titre} »\n${p.debut?'À partir du '+new Date(p.debut).toLocaleString('fr-FR'):'Dès maintenant'}${p.fin?' jusqu’au '+new Date(p.fin).toLocaleString('fr-FR'):''}`)) return;
  try{ await trPaRpc('tr_admin_message_enregistrer', {p}); toast('Message enregistré.'); void trPaCharger(trAdminLoadToken); }
  catch(error){ trAdminSetNotice(error.message, true); }
}
async function trPaActiverMessage(id, actif){
  if(!confirm(actif?'Réactiver ce message ?':'Désactiver ce message ? Il disparaît immédiatement des gestionnaires.')) return;
  try{ await trPaRpc('tr_admin_message_activer', {p_id:id, p_actif:actif}); toast(actif?'Message réactivé.':'Message désactivé.'); void trPaCharger(trAdminLoadToken); }
  catch(error){ trAdminSetNotice(error.message, true); }
}
async function trPaMessages(){
  const [r, l, det] = await Promise.all([trPaRpc('tr_admin_pa_reglages'), trPaRpc('tr_admin_messages_liste'), trPaRpc('tr_admin_pa_canaux_detail')]);
  trPa.reglages = r; trPa.msgRestos = det.restaurants||[]; trPa.msgListe = l.messages||[];
  const lignes = (l.messages||[]).map(m=>{ const e=TR_PA_MSG_ETATS[m.etat]||[m.etat,''];
    return `<tr><td><strong>${trPaE(m.titre)}</strong><div class="tr-admin-muted" style="margin:2px 0 0">${trPaE(m.texte.length>120?m.texte.slice(0,120)+'…':m.texte)}</div></td><td>${trPaChip(e[0],e[1])}</td>
      <td>${trPaE(m.emplacement==='bandeau'?'Bandeau (toutes les pages)':'Vue d’ensemble')}</td><td>${trPaE(trAdminDate(m.debut))}${m.fin?'<br>→ '+trPaE(trAdminDate(m.fin)):''}</td>
      <td>${m.cible==='tous'?`Tous (${m.restaurants_cibles})`:trPaE((m.noms_cibles||[]).join(', '))}</td>
      <td><button type="button" class="tr-admin-inline-link" onclick="trPaFormulaireMessage(trPa.msgListe.find(x=>x.id==='${m.id}'))">Modifier</button> · <button type="button" class="tr-admin-inline-link" onclick="trPaActiverMessage('${m.id}', ${!m.actif})">${m.actif?'Désactiver':'Réactiver'}</button></td></tr>`; }).join('');
  return trAdminPanel('Messages aux restaurants', `<button type="button" class="tr-admin-btn tr-admin-btn-gold" onclick="trPaFormulaireMessage()">Nouveau message</button><div id="trPaMsgForm" style="margin:10px 0"></div>
      <div class="tr-admin-table-wrap"><table><thead><tr><th>Message</th><th>État</th><th>Emplacement</th><th>Période</th><th>Destinataires</th><th></th></tr></thead><tbody>${lignes||'<tr><td colspan="6">Aucun message créé.</td></tr>'}</tbody></table></div>`,
      'Affichés dans le gestionnaire des restaurants visés uniquement, pendant la période choisie. Chaque création, modification ou désactivation est inscrite au journal.')
    + (r.canaux||[]).map(k=>trAdminPanel(`Messages d’indisponibilité — ${k.libelle}`, TR_PA_MESSAGES.map(([cle, lib])=>{ const id=`trPaM_${k.canal}_${cle}`;
    return `<div style="margin-bottom:12px"><label for="${id}" style="font-size:12px;font-weight:700">${trPaE(lib)}</label>
      <textarea id="${id}" class="tr-admin-input" rows="2" maxlength="600" style="width:100%" oninput="trPaApercuMessage('${id}')">${trPaE((k.messages||{})[cle]||'')}</textarea>
      <div id="${id}_apercu" style="margin-top:6px">${trPaApercuMessageHtml((k.messages||{})[cle]||'')}</div></div>`; }).join('')
    + `<button type="button" class="tr-admin-btn tr-admin-btn-gold" onclick="trPaEnregistrerMessages('${k.canal}')">Enregistrer les messages de ${trPaE(k.libelle)}</button>`,
    'L’aperçu reproduit l’encadré verrouillé affiché dans le gestionnaire du restaurant.')).join('');
}
function trPaApercuMessageHtml(texte){
  return `<div style="display:flex;gap:8px;align-items:flex-start;padding:8px 10px;border-radius:9px;background:rgba(195,59,50,.07);border:1px solid rgba(195,59,50,.18);max-width:520px"><span aria-hidden="true">🔒</span><p style="font-size:12px;line-height:1.45;margin:0">${trPaE(texte||'(message vide)')}</p></div>`;
}
function trPaApercuMessage(id){ const el=document.getElementById(id+'_apercu'); if(el) el.innerHTML = trPaApercuMessageHtml(trPaVal(id)); }
async function trPaEnregistrerMessages(canal){
  const messages = {}; TR_PA_MESSAGES.forEach(([cle])=>{ messages[cle] = trPaVal(`trPaM_${canal}_${cle}`); });
  if(!confirm('Enregistrer ces messages ? Ils seront affichés immédiatement dans le gestionnaire des restaurants concernés.')) return;
  try{ await trPaRpc('tr_admin_pa_enregistrer_canal', {p_canal:canal, p_reglages:{messages}, p_portee:'nouveaux'}); toast('Messages enregistrés.'); }
  catch(error){ trAdminSetNotice(error.message, true); }
}

/* 4. BIBLIOTHÈQUE DE MODÈLES ----------------------------------------------------------------------- */
async function trPaModeles(){
  const l = trPa.modeles.liste = await trPaRpc('tr_admin_modeles_liste');
  const types = (l.types||[]).map(t=>{ const ms=(l.modeles||[]).filter(m=>m.type===t.type); const actif=ms.find(m=>m.statut==='actif');
    return `<tr><td><strong>${trPaE(t.libelle)}</strong><div class="tr-admin-muted" style="margin:2px 0 0">${trPaE(t.declencheur)}</div></td>
      <td>${actif?trPaChip(actif.nom+' · v'+actif.version,'good'):trPaChip('Contenu intégré de la fonction','')}</td>
      <td>${ms.map(m=>`<button type="button" class="tr-admin-btn tr-admin-btn-light" style="margin:2px" onclick="trPaOuvrirModele('${m.id}')">${trPaE(m.nom)} ${m.statut==='actif'?'✓':m.statut==='archive'?'(archivé)':''}</button>`).join('')}
        <button type="button" class="tr-admin-btn tr-admin-btn-light" style="margin:2px" onclick="trPaNouveauModele('${t.type}')">+ Nouveau</button>
        ${actif?`<button type="button" class="tr-admin-btn tr-admin-btn-light" style="margin:2px" onclick="trPaDesactiverType('${t.type}')">Revenir au contenu intégré</button>`:''}</td></tr>`; }).join('');
  return `<div id="trPaEditeur"></div>` + trAdminPanel('Modèles par type d’e-mail', `<div class="tr-admin-table-wrap"><table><thead><tr><th>E-mail automatique</th><th>Modèle actif</th><th>Modèles</th></tr></thead><tbody>${types}</tbody></table></div>`,
    'Le modèle actif est lu par la fonction d’envoi au moment de l’envoi : le prochain client concerné le reçoit, sans redéployer le site. Les e-mails déjà envoyés ne changent pas. Les dates et la fréquence des rappels ne sont pas modifiées.');
}
function trPaNouveauModele(type){
  const t=(trPa.modeles.liste.types||[]).find(x=>x.type===type);
  trPa.modeles.courant = {id:null, type, nom:'Nouveau modèle', sujet:t?t.libelle:'', html:'<div style="font-family:Arial,sans-serif;max-width:600px;margin:auto"><h1 style="color:#0F1830">Bonjour {{nom_restaurant}},</h1><p>…</p><p style="color:#777;font-size:12px">TerangaResto — votre solution de gestion pour restaurant.</p></div>', statut:'brouillon', version:0};
  trPaAfficherEditeur([]);
}
async function trPaOuvrirModele(id){
  try{ const r = await trPaRpc('tr_admin_modele_lire', {p_id:id}); trPa.modeles.courant = r.modele; trPaAfficherEditeur(r.versions||[]); }
  catch(error){ trAdminSetNotice(error.message, true); }
}
function trPaAfficherEditeur(versions){
  const m = trPa.modeles.courant, t = (trPa.modeles.liste.types||[]).find(x=>x.type===m.type)||{variables:[]};
  const el = document.getElementById('trPaEditeur'); if(!el) return;
  el.innerHTML = trAdminPanel(`Modèle — ${t.libelle||m.type}`, `
    <p style="margin-bottom:6px">${m.statut==='actif'?trPaChip('Actif','good'):m.statut==='archive'?trPaChip('Archivé',''):trPaChip('Brouillon','warn')}</p>
    <div class="tr-admin-filters"><input id="trPaMNom" class="tr-admin-input" value="${trPaE(m.nom)}" maxlength="120" aria-label="Nom du modèle"><input id="trPaMSujet" class="tr-admin-input" value="${trPaE(m.sujet)}" maxlength="200" style="min-width:320px" aria-label="Objet de l’e-mail"></div>
    <p class="tr-admin-muted">Variables disponibles (cliquer pour insérer) : ${(t.variables||[]).map(v=>`<button type="button" class="tr-admin-chip blue" style="border:0;cursor:pointer" title="${trPaE(v.libelle)} — ex. ${trPaE(v.exemple)}" onclick="trPaInsererVariable('${v.cle}')">{{${trPaE(v.cle)}}}</button>`).join(' ')}</p>
    <div class="tr-admin-filters"><button type="button" class="tr-admin-btn ${trPa.modeles.mode==='visuel'?'tr-admin-btn-gold':'tr-admin-btn-light'}" onclick="trPaModeEditeur('visuel')">Éditeur visuel</button><button type="button" class="tr-admin-btn ${trPa.modeles.mode==='code'?'tr-admin-btn-gold':'tr-admin-btn-light'}" onclick="trPaModeEditeur('code')">Code HTML</button>
      <button type="button" class="tr-admin-btn tr-admin-btn-light" onclick="trPaOutil('bold')"><b>G</b></button><button type="button" class="tr-admin-btn tr-admin-btn-light" onclick="trPaOutil('lien')">Lien</button><button type="button" class="tr-admin-btn tr-admin-btn-light" onclick="trPaOutil('image')">Image</button>
      <label class="tr-admin-muted" style="margin:0">Couleur du titre <input type="color" id="trPaMCouleur" value="#0F1830" onchange="trPaOutil('couleur')"></label></div>
    <div id="trPaMVisuel" contenteditable="true" style="${trPa.modeles.mode==='visuel'?'':'display:none;'}border:1px solid #e7e9ef;border-radius:9px;padding:14px;min-height:220px;background:#fff">${m.html}</div>
    <textarea id="trPaMCode" class="tr-admin-input" rows="14" style="${trPa.modeles.mode==='code'?'':'display:none;'}width:100%;font-family:monospace;font-size:12px">${trPaE(m.html)}</textarea>
    <div class="tr-admin-filters" style="margin-top:10px">
      <button type="button" class="tr-admin-btn tr-admin-btn-gold" onclick="trPaEnregistrerModele()">Enregistrer${m.id?' (nouvelle version)':''}</button>
      ${m.id?`<button type="button" class="tr-admin-btn tr-admin-btn-light" onclick="trPaApercuModele()">Aperçu fidèle (données de démonstration)</button><button type="button" class="tr-admin-btn tr-admin-btn-light" onclick="trPaTestModele()">Envoyer un test à mon adresse</button>`:''}
      ${m.id&&m.statut!=='actif'&&m.statut!=='archive'?`<button type="button" class="tr-admin-btn tr-admin-btn-gold" onclick="trPaActiverModele()">Définir comme modèle actif</button>`:''}
      ${m.id?`<button type="button" class="tr-admin-btn tr-admin-btn-light" onclick="trPaDupliquerModele()">Dupliquer</button>`:''}
      ${m.id&&m.statut==='brouillon'?`<button type="button" class="tr-admin-btn tr-admin-btn-light" onclick="trPaArchiverModele()">Archiver</button>`:''}</div>
    <div id="trPaMApercu"></div>
    ${versions.length?`<h3 style="font-size:12px;margin:16px 0 6px">Historique</h3><div class="tr-admin-table-wrap"><table><thead><tr><th>Version</th><th>Action</th><th>Date</th><th>Objet</th><th></th></tr></thead><tbody>${versions.map(v=>`<tr><td>v${trPaE(v.version)}</td><td>${trPaE(v.action)}</td><td>${trPaE(trAdminDate(v.le))}</td><td>${trPaE(v.sujet)}</td><td><button type="button" class="tr-admin-btn tr-admin-btn-light" onclick="trPaRestaurerVersion(${Number(v.id)})">Revenir à cette version</button></td></tr>`).join('')}</tbody></table></div>`:''}`,
    'Les scripts et attributs d’événement sont refusés par le serveur ; une variable inconnue est refusée à l’enregistrement.');
  el.scrollIntoView({behavior:'smooth', block:'start'});
}
function trPaHtmlCourant(){ return trPa.modeles.mode==='code' ? trPaVal('trPaMCode') : (document.getElementById('trPaMVisuel')||{}).innerHTML||''; }
function trPaModeEditeur(mode){ const html=trPaHtmlCourant(); trPa.modeles.mode=mode; const v=document.getElementById('trPaMVisuel'), c=document.getElementById('trPaMCode');
  if(v&&c){ v.innerHTML=html; c.value=html; v.style.display=mode==='visuel'?'':'none'; c.style.display=mode==='code'?'':'none'; } }
function trPaInsererVariable(cle){ const t='{{'+cle+'}}';
  if(trPa.modeles.mode==='code'){ const c=document.getElementById('trPaMCode'); const p=c.selectionStart||c.value.length; c.value=c.value.slice(0,p)+t+c.value.slice(p); }
  else { document.getElementById('trPaMVisuel').focus(); document.execCommand('insertText', false, t); } }
function trPaOutil(o){
  if(trPa.modeles.mode==='code'){ toast('Utilisez l’éditeur visuel pour ces outils, ou écrivez le HTML directement.'); return; }
  const v=document.getElementById('trPaMVisuel'); v.focus();
  if(o==='bold') document.execCommand('bold');
  else if(o==='lien'){ const u=prompt('Adresse du lien (https://…) ou variable {{lien_renouvellement}}'); if(u && (/^https:\/\//.test(u)||/^\{\{[a-z_]+\}\}$/.test(u))) document.execCommand('createLink', false, u); }
  else if(o==='image'){ const u=prompt('Adresse HTTPS de l’image (hébergée publiquement)'); if(u && /^https:\/\//.test(u)) document.execCommand('insertHTML', false, `<img src="${trPaE(u)}" alt="" style="max-width:100%;height:auto">`); }
  else if(o==='couleur'){ const h=v.querySelector('h1'); if(h) h.style.color=trPaVal('trPaMCouleur'); }
}
async function trPaEnregistrerModele(){
  const m = trPa.modeles.courant;
  try{ const r = await trPaRpc('tr_admin_modele_enregistrer', {p_id:m.id, p_type:m.type, p_nom:trPaVal('trPaMNom'), p_sujet:trPaVal('trPaMSujet'), p_html:trPaHtmlCourant()});
    toast(m.id?`Version ${r.modele.version} enregistrée.`:'Modèle créé (brouillon).'); await trPaCharger(trAdminLoadToken); await trPaOuvrirModele(r.modele.id); }
  catch(error){ trAdminSetNotice(error.message, true); }
}
async function trPaApercuModele(){
  try{ const r = await trPaRpc('tr_admin_modele_apercu', {p_id:trPa.modeles.courant.id}); const el=document.getElementById('trPaMApercu'); if(!el) return;
    el.innerHTML = `<h3 style="font-size:12px;margin:16px 0 6px">Aperçu — objet : ${trPaE(r.sujet)}</h3><div class="tr-admin-filters"><button type="button" class="tr-admin-btn tr-admin-btn-light" onclick="document.getElementById('trPaMFrame').style.width='375px'">Téléphone</button><button type="button" class="tr-admin-btn tr-admin-btn-light" onclick="document.getElementById('trPaMFrame').style.width='100%'">Ordinateur</button></div><iframe id="trPaMFrame" title="Aperçu de l’e-mail" sandbox="" style="width:100%;height:520px;border:1px solid #e7e9ef;border-radius:9px;background:#fff"></iframe>`;
    document.getElementById('trPaMFrame').srcdoc = r.html; }
  catch(error){ trAdminSetNotice(error.message, true); }
}
async function trPaTestModele(){
  const m=trPa.modeles.courant; if(!m||!m.id) return;
  if(!confirm('Envoyer un e-mail de TEST de ce modèle (version enregistrée, données de démonstration) à votre propre adresse d’administrateur ?\n\nAucun restaurant ne le reçoit.')) return;
  try{
    const {data, error} = await supabaseClient.functions.invoke('admin-modele-test', {body:{modele_id:m.id}});
    if(error){ let msg=error.message; try{ const b=await error.context.json(); msg=b.error||msg; }catch(e){} throw new Error(msg); }
    toast(`Test envoyé à ${data.destinataire}. Vérifiez votre boîte de réception (et les indésirables).`);
  }catch(error){ trAdminSetNotice('Test non envoyé : '+error.message, true); }
}
async function trPaActiverModele(){ const m=trPa.modeles.courant;
  if(!confirm(`Activer « ${m.nom} » ? Le prochain e-mail « ${m.type} » utilisera ce modèle. L’ancien modèle actif redevient un brouillon.`)) return;
  try{ await trPaRpc('tr_admin_modele_activer', {p_id:m.id}); toast('Modèle activé.'); await trPaCharger(trAdminLoadToken); await trPaOuvrirModele(m.id); } catch(error){ trAdminSetNotice(error.message, true); } }
async function trPaDupliquerModele(){ try{ const r=await trPaRpc('tr_admin_modele_dupliquer', {p_id:trPa.modeles.courant.id}); toast('Copie créée.'); await trPaCharger(trAdminLoadToken); await trPaOuvrirModele(r.modele.id); } catch(error){ trAdminSetNotice(error.message, true); } }
async function trPaArchiverModele(){ if(!confirm('Archiver ce modèle ? Il ne pourra plus être activé (dupliquez-le pour le réutiliser).')) return;
  try{ await trPaRpc('tr_admin_modele_archiver', {p_id:trPa.modeles.courant.id}); toast('Modèle archivé.'); void trPaCharger(trAdminLoadToken); } catch(error){ trAdminSetNotice(error.message, true); } }
async function trPaRestaurerVersion(id){ if(!confirm('Revenir à cette version ? Elle devient une nouvelle version ; rien n’est effacé.')) return;
  try{ const r=await trPaRpc('tr_admin_modele_restaurer_version', {p_version_id:id}); toast('Version restaurée.'); await trPaOuvrirModele(r.modele.id); } catch(error){ trAdminSetNotice(error.message, true); } }
async function trPaDesactiverType(type){ if(!confirm('Revenir au contenu intégré de la fonction d’envoi pour ce type d’e-mail ?')) return;
  try{ await trPaRpc('tr_admin_modele_desactiver_type', {p_type:type}); toast('Contenu intégré rétabli.'); void trPaCharger(trAdminLoadToken); } catch(error){ trAdminSetNotice(error.message, true); } }

/* 5. GESTION ET SUPPRESSION DES RESTAURANTS --------------------------------------------------------- */
async function trPaRestaurants(){
  const s = trPa.rest;
  const g = await trPaRpc('tr_admin_restaurants_gestion', {p_page:s.page, p_recherche:s.q||null, p_statut:s.statut||null, p_formule:s.formule||null, p_tri:s.tri});
  const c = g.compteurs||{};
  const lignes = (g.lignes||[]).map(r=>`<tr><td><input type="checkbox" aria-label="Sélectionner ${trPaE(r.nom)}" ${s.selection.has(r.id)?'checked':''} onchange="trPaSelection('${r.id}', this.checked, ${trPaE(JSON.stringify(r.nom))})"></td>
    <td><strong>${trPaE(r.nom)}</strong><div class="tr-admin-muted" style="margin:0;font-size:11px">${trPaE(r.id)}</div><button type="button" class="tr-admin-inline-link" onclick="trPaOuvrirFiche('${r.id}')">Fiche <span aria-hidden="true">→</span></button></td><td>${trPaE(r.proprietaire_nom||'—')}<div class="tr-admin-muted" style="margin:0;font-size:11px">${trPaE(r.proprietaire_email||'—')}</div></td>
    <td>${trPaE(trAdminDay(r.cree_le))}</td><td>${trAdminStatus(r.abonnement)}</td><td>${trPaE(trAdminPlanLabel(r.formule))}</td><td>${r.publie?trPaChip('Publié','good'):trPaChip('Non publié','')}</td>
    <td>${trPaE(r.domaine||r.slug||'—')}</td><td>${trPaE(r.produits)}</td><td>${trPaE(r.commandes)}</td><td>${trPaE(trAdminDay(r.derniere_activite))}</td></tr>`).join('');
  const pages = Math.max(1, Math.ceil((g.total_filtre||0)/(g.taille||25)));
  return `<div class="tr-admin-grid tr-admin-grid-3">${trAdminStat('Restaurants', c.total)}${trAdminStat('Actifs', c.actifs)}${trAdminStat('Expirés', c.expires)}${trAdminStat('Supprimés', c.supprimes, 'Total des opérations de suppression')}</div>
    ${trAdminPanel('Restaurants', `<div class="tr-admin-filters"><input id="trPaRQ" class="tr-admin-input" placeholder="Nom, adresse, e-mail ou identifiant" value="${trPaE(s.q)}" onkeydown="if(event.key==='Enter')trPaFiltrer()">
      ${trPaSelect('trPaRStatut', s.statut, [['','Tous les statuts'],['active','Actif'],['trialing','Essai'],['expired','Expiré'],['cancelled','Annulé'],['pending_payment','Paiement en attente']])}
      ${trPaSelect('trPaRFormule', s.formule, [['','Toutes les formules'],['free','Gratuit'],['starter','Starter'],['pro','Premium']])}
      ${trPaSelect('trPaRTri', s.tri, [['creation_desc','Plus récents'],['creation_asc','Plus anciens'],['nom','Nom']])}
      <button type="button" class="tr-admin-btn tr-admin-btn-light" onclick="trPaFiltrer()">Filtrer</button></div>
      <div class="tr-admin-callout" style="margin:8px 0"><strong>${s.selection.size} restaurant(s) sélectionné(s)</strong>${s.selection.size?[...s.selection.values()].map(n=>trPaE(n)).join(', '):'Cochez les restaurants à supprimer. Aucune sélection automatique.'}
        <div style="margin-top:8px"><button type="button" class="tr-admin-btn tr-admin-btn-gold" ${s.selection.size?'':'disabled'} onclick="trPaSuppressionEtape1()">Supprimer définitivement</button> ${s.selection.size?`<button type="button" class="tr-admin-btn tr-admin-btn-light" onclick="trPa.rest.selection.clear();void trPaCharger(trAdminLoadToken)">Vider la sélection</button>`:''}</div></div>
      <div class="tr-admin-table-wrap"><table><thead><tr><th></th><th>Restaurant</th><th>Propriétaire</th><th>Création</th><th>Abonnement</th><th>Formule</th><th>Statut</th><th>Domaine / adresse</th><th>Produits</th><th>Commandes</th><th>Dernière activité</th></tr></thead><tbody>${lignes||'<tr><td colspan="11" class="tr-admin-empty">Aucun restaurant.</td></tr>'}</tbody></table></div>
      <div class="tr-admin-filters" style="margin-top:8px"><button type="button" class="tr-admin-btn tr-admin-btn-light" ${s.page<=1?'disabled':''} onclick="trPa.rest.page--;void trPaCharger(trAdminLoadToken)">←</button><span class="tr-admin-muted" style="margin:0">Page ${s.page} / ${pages} · ${g.total_filtre} résultat(s)</span><button type="button" class="tr-admin-btn tr-admin-btn-light" ${s.page>=pages?'disabled':''} onclick="trPa.rest.page++;void trPaCharger(trAdminLoadToken)">→</button></div>`)}
    <div id="trPaFiche"></div>
    <div id="trPaSuppression"></div>
    ${trAdminPanel('Historique des suppressions', (g.historique||[]).length?`<div class="tr-admin-table-wrap"><table><thead><tr><th>Date</th><th>Administrateur</th><th>Demandés</th><th>Supprimés</th><th>Échecs</th><th>Statut</th></tr></thead><tbody>${g.historique.map(h=>`<tr><td>${trPaE(trAdminDate(h.le))}</td><td>${trPaE(h.admin)}</td><td>${trPaE(h.demandes)}</td><td>${trPaE(h.supprimes)}</td><td>${trPaE(h.echecs)}</td><td>${trPaE(h.statut)}</td></tr>`).join('')}</tbody></table></div>`:'<p class="tr-admin-muted">Aucune suppression.</p>', 'Sans nom, e-mail ni donnée commerciale des restaurants supprimés.')}`;
}
async function trPaOuvrirFiche(id){
  const el=document.getElementById('trPaFiche'); if(!el) return;
  el.innerHTML='<div class="tr-admin-loading"><span class="tr-admin-spinner"></span><p>Chargement de la fiche…</p></div>';
  try{
    const f=await trPaRpc('tr_admin_restaurant_fiche', {p_id:id}), r=f.restaurant||{}, pr=f.proprietaire||{}, a=f.abonnement||{}, c=f.commandes||{}, ca=f.canaux||{}, d=v=>v?trAdminDate(v):'—';
    const item=(k,v)=>`<div class="tr-admin-detail-item"><span>${trPaE(k)}</span><strong style="font-weight:600">${trPaE(v==null||v===''?'—':v)}</strong></div>`;
    const table=(titre, cols, lignes)=>`<h3 style="font-size:13px;margin:14px 0 6px">${trPaE(titre)}</h3>${lignes.length?`<div class="tr-admin-table-wrap"><table><thead><tr>${cols.map(x=>`<th>${trPaE(x)}</th>`).join('')}</tr></thead><tbody>${lignes.map(l=>`<tr>${l.map(x=>`<td>${trPaE(x==null?'—':x)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`:'<p class="tr-admin-muted">Aucun.</p>'}`;
    el.innerHTML = trAdminPanel(`Fiche — ${r.nom||''}`, `<div class="tr-admin-filters"><button type="button" class="tr-admin-btn tr-admin-btn-light" onclick="document.getElementById('trPaFiche').innerHTML=''">Fermer la fiche</button>
        <button type="button" class="tr-admin-btn tr-admin-btn-light" onclick="trPa.assistance.q=${trPaE(JSON.stringify(r.id))};trPaAller('assistance')">Demander un accès d’assistance</button></div>
      <div class="tr-admin-detail-grid">${item('Identifiant', r.id)}${item('Adresse', r.slug)}${item('Créé le', d(r.cree_le))}${item('Vitrine', r.publie?'Publiée':'Non publiée')}${item('Ville', r.ville)}${item('Téléphone', r.telephone)}
        ${item('Propriétaire', pr.email)}${item('E-mail confirmé', pr.confirme?'Oui':'Non')}${item('Dernière connexion', d(pr.derniere_connexion))}
        ${item('Formule', trAdminPlanLabel(a.formule))}${item('Statut d’abonnement', ({active:'Actif',trialing:'Essai',expired:'Expiré',cancelled:'Annulé',pending_payment:'Paiement en attente'})[a.statut]||a.statut)}${item('Fin d’essai', d(a.fin_essai))}${item('Fin de période', d(a.fin_periode))}${item('Dernier renouvellement', d(a.dernier_renouvellement))}
        ${item('Commandes (total)', c.total)}${item('Commandes (30 j)', c['30j'])}${item('Chiffre (30 j)', (Number(c.chiffre_30j)||0).toLocaleString('fr-FR')+' FCFA')}${item('Dernière commande', d(c.derniere))}
        ${item('Produits', (f.catalogue||{}).produits)}${item('Catégories', (f.catalogue||{}).categories)}
        ${item('Canal e-mail', (TR_PA_STATUT_CANAL[(ca.statuts||{}).email]||['—'])[0])}${item('Canal WhatsApp', (TR_PA_STATUT_CANAL[(ca.statuts||{}).whatsapp]||['—'])[0])}${item('Adresse de réception', ca.email||'Adresse du propriétaire')}
        ${item('Paiements confirmés', `${(f.paiements||{}).confirmes||0} · ${(Number((f.paiements||{}).montant_total)||0).toLocaleString('fr-FR')} FCFA`)}</div>
      ${table('Personnel', ['Nom','E-mail','Rôle','Statut'], (f.personnel||[]).map(x=>[x.nom,x.email,x.role,x.statut]))}
      ${table('Derniers paiements', ['Date','Montant','Statut','Formule'], ((f.paiements||{}).derniers||[]).map(x=>[d(x.le),(Number(x.montant)||0).toLocaleString('fr-FR')+' FCFA',x.statut,x.formule]))}
      ${table('Domaines', ['Domaine','Statut','Expire le'], (f.domaines||[]).map(x=>[x.domaine,x.statut,d(x.expire_le)]))}
      ${table('Rappels d’abonnement', ['Type','Envoyé le'], (f.rappels||[]).map(x=>[x.type,d(x.envoye_le)]))}
      ${table('Derniers e-mails de commande', ['Date','Résultat','Motif'], (ca.derniers_emails||[]).map(x=>[d(x.le),x.statut,x.motif]))}
      ${table('Demandes d’assistance', ['Demandée le','Statut','Motif','Fin d’accès'], (f.assistance||[]).map(x=>[d(x.demande_le),(TR_PA_STATUTS_ASS[x.statut]||[x.statut])[0],x.motif,d(x.expire_le)]))}
      ${table('Historique des interventions', ['Date','Action','Par'], (f.historique||[]).map(x=>[d(x.le),x.action,x.par]))}`,
      'Données réelles lues par la base au moment de l’ouverture (lecture seule).');
    el.scrollIntoView({behavior:'smooth', block:'start'});
  }catch(error){ el.innerHTML = trPaErreurHtml(error); }
}
function trPaFiltrer(){ Object.assign(trPa.rest, {q:trPaVal('trPaRQ')||'', statut:trPaVal('trPaRStatut')||'', formule:trPaVal('trPaRFormule')||'', tri:trPaVal('trPaRTri')||'creation_desc', page:1}); void trPaCharger(trAdminLoadToken); }
function trPaSelection(id, coche, nom){ if(coche) trPa.rest.selection.set(id, nom); else trPa.rest.selection.delete(id); void trPaCharger(trAdminLoadToken); }
async function trPaSuppressionEtape1(){
  const el=document.getElementById('trPaSuppression'); if(!el) return;
  try{
    const a = await trPaRpc('tr_admin_suppression_apercu', {p_ids:[...trPa.rest.selection.keys()]});
    trPa.rest.apercu = a;
    const lib = {commandes:'commandes', produits:'produits', categories:'catégories', employes:'employés', avis:'avis', images:'images', domaines:'domaines', numeros_whatsapp:'numéros WhatsApp', rappels:'rappels', parrainages:'parrainages', paiements_archives:'paiements (archivés en comptabilité minimale)', paiements_en_cours:'paiements en cours', notifications_commandes:'notifications de commande'};
    el.innerHTML = trAdminPanel(`Étape 1 / 3 — ${a.nombre} restaurant(s) seront supprimés définitivement`, a.restaurants.map(r=>`<div class="tr-admin-callout" style="margin-bottom:8px"><strong>${trPaE(r.nom)}</strong>Identifiant : ${trPaE(r.id)} · Propriétaire : ${trPaE(r.proprietaire_email||'—')} · ${trPaE(trAdminPlanLabel(r.formule))} / ${trPaE(r.abonnement)}<br>
      ${Object.entries(r.elements||{}).filter(([,n])=>Number(n)>0).map(([k,n])=>`${n} ${lib[k]||k}`).join(' · ')||'Aucune donnée liée'}<br>${r.compte_proprietaire_supprimable?'Le compte du propriétaire peut être supprimé (aucun autre rôle).':'Le compte du propriétaire sera conservé (autre rôle sur la plateforme).'}</div>`).join('')
      + `<p style="font-size:13px">Ce qui sera supprimé : la fiche, le personnel, les produits, catégories, variantes et stocks, les commandes et leur suivi, les avis, les numéros, les domaines, les rappels, les fichiers d’images. Les ventes ne seront plus comptées dans les statistiques. Les paiements reçus par TerangaResto sont conservés uniquement sous forme comptable minimale et anonyme (obligation de conservation de 10 ans, OHADA).</p>
      ${trPaCase('trPaSupComptes', false, 'Supprimer aussi les comptes propriétaires qui n’ont plus aucun rôle sur la plateforme')}
      <div class="tr-admin-filters"><button type="button" class="tr-admin-btn tr-admin-btn-gold" onclick="trPaSuppressionEtape2()">Je confirme la liste ci-dessus</button><button type="button" class="tr-admin-btn tr-admin-btn-light" onclick="document.getElementById('trPaSuppression').innerHTML=''">Annuler</button></div>`,
      'Confirmation valable 10 minutes, liée à cette liste exacte.');
    el.scrollIntoView({behavior:'smooth'});
  }catch(error){ el.innerHTML = trPaErreurHtml(error); }
}
function trPaSuppressionEtape2(){
  const a = trPa.rest.apercu, el=document.getElementById('trPaSuppression'); if(!a||!el) return;
  trPa.rest.comptes = !!trPaVal('trPaSupComptes');
  el.innerHTML = trAdminPanel('Étape 2 / 3 — deuxième confirmation', `<p style="font-size:13px">Saisissez exactement : <strong>${trPaE(a.phrase)}</strong></p>
    <input id="trPaSupPhrase" class="tr-admin-input" autocomplete="off" style="min-width:280px">
    <p style="font-size:13px;margin-top:12px"><strong>Étape 3 / 3 — vérification de votre identité.</strong> Saisissez le mot de passe de votre compte administrateur : une nouvelle session sera ouverte, puis la suppression sera lancée. Le mot de passe n’est envoyé qu’au service de connexion.</p>
    <input id="trPaSupMdp" class="tr-admin-input" type="password" autocomplete="current-password" style="min-width:280px">
    <div class="tr-admin-filters" style="margin-top:10px"><button type="button" class="tr-admin-btn tr-admin-btn-gold" onclick="trPaSuppressionExecuter()">Supprimer définitivement ${a.nombre} restaurant(s)</button><button type="button" class="tr-admin-btn tr-admin-btn-light" onclick="document.getElementById('trPaSuppression').innerHTML=''">Annuler</button></div>`);
}
async function trPaSuppressionExecuter(){
  const a = trPa.rest.apercu, el=document.getElementById('trPaSuppression'); if(!a||!el) return;
  const phrase = trPaVal('trPaSupPhrase'), mdp = trPaVal('trPaSupMdp');
  if(phrase !== a.phrase){ toast('La phrase de confirmation ne correspond pas.'); return; }
  if(!mdp){ toast('Mot de passe requis pour la vérification d’identité.'); return; }
  const email = String(trAdminState.identity && trAdminState.identity.email || '');
  const {error:authError} = await supabaseClient.auth.signInWithPassword({email, password:mdp});
  const champ=document.getElementById('trPaSupMdp'); if(champ) champ.value='';
  if(authError){ toast('Vérification d’identité refusée.'); return; }
  try{
    const r = await trPaRpc('tr_admin_supprimer_restaurants', {p_jeton:a.jeton, p_ids:a.restaurants.map(x=>x.id), p_phrase:phrase, p_supprimer_comptes:!!trPa.rest.comptes});
    const parRang = a.restaurants.slice().sort((x,y)=>String(x.id)<String(y.id)?-1:1);
    let fichiers = '';
    try{ const {data} = await supabaseClient.functions.invoke('admin-suppression-fichiers', {body:{operation:r.operation}});
      fichiers = data && data.ok ? `Fichiers effacés : ${data.supprimes} · en échec : ${data.echecs}` : 'Effacement des fichiers en attente (fonction serveur indisponible).'; }
    catch(_e){ fichiers = 'Effacement des fichiers en attente : la fonction serveur admin-suppression-fichiers n’est pas encore déployée.'; }
    el.innerHTML = trAdminPanel(`Résultat — ${r.supprimes} supprimé(s), ${r.echecs} échec(s)`, (r.resultats||[]).map(x=>{ const nom=(parRang[x.rang-1]||{}).nom||('Restaurant '+x.rang);
      return `<p style="font-size:13px">${x.ok?'✅':'❌'} <strong>${trPaE(nom)}</strong> — ${x.ok?'supprimé'+(x.compte_proprietaire==='supprime'?' (compte propriétaire supprimé)':''):trPaE(x.erreur)}</p>`; }).join('') + `<p class="tr-admin-muted">${trPaE(fichiers)} · ${r.fichiers_en_file} fichier(s) concerné(s).</p>`);
    trPa.rest.selection.clear(); trPa.rest.apercu = null;
  }catch(error){ el.innerHTML = trPaErreurHtml(error); }
}

/* 6. ASSISTANCE (sur demande de l'administration ; consentement explicite du restaurant) ------------------ */
const TR_PA_PERIMETRES = [['catalogue','Produits, catégories, variantes, prix, images, stocks'],['commandes','Commandes, statuts et avis'],['parametres','Paramètres généraux, vitrine, horaires, notifications'],['personnel','Employés et permissions'],['paiements','Moyens de paiement (Wave, Orange Money…)']];
const TR_PA_STATUTS_ASS = {en_attente:['En attente du restaurant','warn'], acceptee:['Acceptée — accès ouvert','good'], refusee:['Refusée','bad'], expiree:['Expirée',''], revoquee:['Révoquée par le restaurant',''], terminee:['Terminée',''], annulee:['Annulée','']};
async function trPaAssistance(){
  const s = trPa.assistance;
  const l = await trPaRpc('tr_admin_assistance_liste');
  let resultats = '';
  if(s.q){
    const g = await trPaRpc('tr_admin_restaurants_gestion', {p_page:1, p_recherche:s.q});
    resultats = (g.lignes||[]).length ? `<div class="tr-admin-table-wrap"><table><thead><tr><th>Restaurant</th><th>Propriétaire</th><th>Adresse</th><th>Abonnement</th><th></th></tr></thead><tbody>${g.lignes.map(r=>`<tr><td><strong>${trPaE(r.nom)}</strong><div class="tr-admin-muted" style="margin:0;font-size:11px">${trPaE(r.id)}</div></td><td>${trPaE(r.proprietaire_email||'—')}</td><td>${trPaE(r.slug||'—')}</td><td>${trAdminStatus(r.abonnement)}</td><td><button type="button" class="tr-admin-btn tr-admin-btn-gold" onclick="trPaFormulaireDemande('${r.id}', ${trPaE(JSON.stringify(r.nom))})">Demander un accès d’assistance</button></td></tr>`).join('')}</tbody></table></div>` : '<p class="tr-admin-muted">Aucun restaurant ne correspond.</p>';
  }
  const lignes = (l.demandes||[]).map(d=>{ const e=TR_PA_STATUTS_ASS[d.statut]||[d.statut,''];
    return `<tr><td><strong>${trPaE(d.restaurant)}</strong><div class="tr-admin-muted" style="margin:0;font-size:11px">${trPaE(d.motif)}</div></td><td>${trPaChip(e[0],e[1])}</td>
      <td style="font-size:12px">${(d.perimetres||[]).length?trPaE(d.perimetres.join(', ')):'Lecture seule'}</td><td style="font-size:12px">Demandée le ${trPaE(trAdminDate(d.demande_le))}${d.statut==='acceptee'?`<br>Accès jusqu’au ${trPaE(trAdminDate(d.expire_le))}`:d.statut==='en_attente'?`<br>Valable jusqu’au ${trPaE(trAdminDate(d.demande_expire_le))}`:''}</td>
      <td>${d.statut==='acceptee'?`<button type="button" class="tr-admin-btn tr-admin-btn-gold" onclick="trPaOuvrirCentreAssistance('${d.id}')">Ouvrir le gestionnaire</button> `:''}${['acceptee','en_attente'].includes(d.statut)?`<button type="button" class="tr-admin-btn tr-admin-btn-light" onclick="trPaFermerAssistance('${d.id}', '${d.statut}')">${d.statut==='en_attente'?'Annuler la demande':'Fermer l’accès'}</button>`:''}</td></tr>`; }).join('');
  const court = v => v==null ? '—' : trPaE(JSON.stringify(v).slice(0,160));
  return `<div id="trPaFormDemande"></div>`
    + trAdminPanel('Rechercher un restaurant', `<div class="tr-admin-filters"><input id="trPaAssQ" class="tr-admin-input" style="min-width:320px" placeholder="Nom, identifiant, e-mail du propriétaire ou sous-domaine" value="${trPaE(s.q||'')}" onkeydown="if(event.key==='Enter'){trPa.assistance.q=trPaVal('trPaAssQ');void trPaCharger(trAdminLoadToken)}"><button type="button" class="tr-admin-btn tr-admin-btn-light" onclick="trPa.assistance.q=trPaVal('trPaAssQ');void trPaCharger(trAdminLoadToken)">Rechercher</button></div>${resultats}`,
      'La demande n’apparaît que dans les paramètres généraux du restaurant choisi. Aucun autre restaurant ne voit l’assistance.')
    + trAdminPanel('Demandes et accès', lignes?`<div class="tr-admin-table-wrap"><table><thead><tr><th>Restaurant</th><th>Statut</th><th>Périmètre</th><th>Dates</th><th></th></tr></thead><tbody>${lignes}</tbody></table></div>`:'<p class="tr-admin-muted">Aucune demande envoyée.</p>',
      'Le gestionnaire ne s’ouvre qu’après l’accord explicite du restaurant ; l’accès expire automatiquement et le restaurant peut le révoquer à tout moment.')
    + trAdminPanel('Journal des interventions', (l.journal||[]).length?`<div class="tr-admin-table-wrap"><table><thead><tr><th>Date</th><th>Restaurant</th><th>Par</th><th>Action</th><th>Élément</th><th>Avant</th><th>Après</th><th>Résultat</th></tr></thead><tbody>${l.journal.map(x=>`<tr><td>${trPaE(trAdminDate(x.le))}</td><td>${trPaE(x.restaurant)}</td><td>${trPaE(x.admin||'Restaurant')}</td><td>${trPaE(x.action)}</td><td style="font-size:11px">${trPaE(x.cible||'—')}</td><td style="font-size:11px;max-width:200px;overflow-wrap:anywhere">${court(x.avant)}</td><td style="font-size:11px;max-width:200px;overflow-wrap:anywhere">${court(x.apres)}</td><td>${trPaE(x.resultat)}</td></tr>`).join('')}</tbody></table></div>`:'<p class="tr-admin-muted">Aucune intervention.</p>');
}
function trPaFormulaireDemande(id, nom){
  const el=document.getElementById('trPaFormDemande'); if(!el) return;
  el.innerHTML = trAdminPanel(`Demande d’assistance — ${nom}`, `
    <label style="font-size:12px;font-weight:700">Motif (visible par le restaurant)</label><input id="trPaDMotif" class="tr-admin-input" maxlength="300" style="width:100%" placeholder="Ex. : mise à jour de votre carte et de vos prix">
    <label style="font-size:12px;font-weight:700;margin-top:8px;display:block">Problème signalé</label><textarea id="trPaDProbleme" class="tr-admin-input" rows="3" maxlength="1000" style="width:100%"></textarea>
    <div class="tr-admin-filters" style="margin-top:8px"><label class="tr-admin-muted" style="margin:0">Type d’intervention</label>${trPaSelect('trPaDType','Assistance technique',[['Assistance technique','Assistance technique'],['Modification demandée par le restaurant','Modification demandée par le restaurant'],['Diagnostic d’un problème','Diagnostic d’un problème'],['Configuration initiale','Configuration initiale']])}
      <label class="tr-admin-muted" style="margin:0">Durée de l’accès</label>${trPaSelect('trPaDDuree','60',[['30','30 minutes'],['60','1 heure'],['120','2 heures'],['240','4 heures'],['1440','24 heures']])}</div>
    <p style="font-size:12px;font-weight:700;margin-top:8px">Ce que vous pourrez modifier (aucune case = consultation seule)</p>
    ${TR_PA_PERIMETRES.map(([k,lib])=>trPaCase('trPaDP_'+k, k==='catalogue', lib)).join('')}
    <div class="tr-admin-filters" style="margin-top:10px"><button type="button" class="tr-admin-btn tr-admin-btn-gold" onclick="trPaEnvoyerDemande('${id}')">Envoyer la demande au restaurant</button><button type="button" class="tr-admin-btn tr-admin-btn-light" onclick="document.getElementById('trPaFormDemande').innerHTML=''">Annuler</button></div>`,
    'Le restaurant verra ce motif, le périmètre et la durée, puis choisira d’autoriser ou de refuser. Demande valable 48 heures.');
  el.scrollIntoView({behavior:'smooth'});
}
async function trPaEnvoyerDemande(id){
  const perimetres = TR_PA_PERIMETRES.map(([k])=>k).filter(k=>trPaVal('trPaDP_'+k));
  try{ await trPaRpc('tr_admin_assistance_demander', {p_restaurant_id:id, p_motif:trPaVal('trPaDMotif'), p_probleme:trPaVal('trPaDProbleme'), p_type:trPaVal('trPaDType'), p_perimetres:perimetres, p_duree_minutes:Number(trPaVal('trPaDDuree'))});
    toast('Demande envoyée : elle apparaît dans les paramètres de ce restaurant uniquement.'); trPa.assistance.q=''; void trPaCharger(trAdminLoadToken); }
  catch(error){ trAdminSetNotice(error.message, true); }
}
function trPaOuvrirCentreAssistance(id){ window.open('/?page=overview&assistance='+encodeURIComponent(id), '_blank', 'noopener'); }
async function trPaFermerAssistance(id, statut){
  if(!confirm(statut==='en_attente'?'Annuler cette demande ?':'Fermer immédiatement cet accès d’assistance ?')) return;
  try{ await trPaRpc('tr_admin_assistance_fermer', {p_acces:id}); toast('Fait.'); void trPaCharger(trAdminLoadToken); } catch(error){ trAdminSetNotice(error.message, true); }
}

/* 7. E-MAILS COLLECTIFS (le système existant « Mail collectif » est conservé) ------------------------- */
async function trPaCollectifs(){
  const [d, des] = await Promise.all([trPaRpc('tr_admin_diagnostics'), trPaRpc('tr_admin_desabonnements', {p_action:'liste'}).catch(e=>({erreur:e.message}))]);
  const gm = (d.services||[]).find(s=>/Gmail/.test(s.service))||{};
  const e = TR_PA_ETATS[gm.etat]||[gm.etat,''];
  return trAdminPanel('Envoi des campagnes (Gmail)', `<p style="margin-bottom:6px">${trPaChip(e[0], e[1])}</p><p style="font-size:13px">${trPaE(gm.detail||'')}</p>
    <div class="tr-admin-callout"><strong>Pourquoi les campagnes ne partaient pas</strong>Depuis le 19/10, Google refuse le renouvellement de l’autorisation du compte d’envoi : le serveur refuse donc de créer la campagne (« GMAIL_NOT_READY ») et aucun e-mail ne part. Une application Google OAuth laissée en mode « Test » voit son autorisation expirer tous les 7 jours. Solution : passer l’application en « Production » dans Google Cloud, puis reconnecter Gmail dans Sécurité et paramètres.</div>
    <div class="tr-admin-filters" style="margin-top:10px"><button type="button" class="tr-admin-btn tr-admin-btn-gold" onclick="trAdminOpenSection('settings')">Reconnecter Gmail (Sécurité et paramètres)</button><button type="button" class="tr-admin-btn tr-admin-btn-light" onclick="trAdminOpenSection('campaigns')">Ouvrir Mail collectif</button></div>`,
    'Les campagnes utilisent Gmail ; les e-mails automatiques restent sur Resend. Les deux systèmes sont distincts.')
    + trAdminPanel('Désabonnements', `${des.erreur?`<p class="tr-admin-muted">${trPaE(des.erreur)}</p>`:`<p class="tr-admin-muted">${(des.rows||[]).length} adresse(s) exclue(s) de toutes les campagnes.</p>${(des.rows||[]).map(r=>`<span class="tr-admin-chip" style="margin:2px">${trPaE(r.email)} <button type="button" style="border:0;background:none;cursor:pointer" aria-label="Retirer ${trPaE(r.email)}" onclick="trPaDesabonnement('${trPaE(r.email)}', false)">×</button></span>`).join('')}`}
      <div class="tr-admin-filters" style="margin-top:8px"><input id="trPaDesEmail" class="tr-admin-input" type="email" placeholder="Adresse ayant répondu STOP"><button type="button" class="tr-admin-btn tr-admin-btn-light" onclick="trPaDesabonnement(trPaVal('trPaDesEmail'), true)">Enregistrer le désabonnement</button></div>`,
      'Chaque campagne indique au destinataire comment se désabonner (réponse « STOP »). Les adresses enregistrées ici ne reçoivent plus aucune campagne.');
}
async function trPaDesabonnement(email, ajouter){
  if(!ajouter && !confirm('Réautoriser les campagnes pour '+email+' ? À faire uniquement si la personne l’a demandé.')) return;
  try{ await trPaRpc('tr_admin_desabonnements', {p_action:ajouter?'ajouter':'retirer', p_email:email}); toast('Enregistré.'); void trPaCharger(trAdminLoadToken); }
  catch(error){ trAdminSetNotice(error.message, true); }
}

/* 8. JOURNAL ------------------------------------------------------------------------------------------ */
function trPaJournalTable(lignes){
  if(!lignes.length) return '<p class="tr-admin-muted">Aucune modification enregistrée.</p>';
  const court = v => v==null ? '—' : trPaE(JSON.stringify(v).slice(0, 220));
  return `<div class="tr-admin-table-wrap"><table><thead><tr><th>Date et heure</th><th>Administrateur</th><th>Catégorie</th><th>Élément</th><th>Ancienne valeur</th><th>Nouvelle valeur</th><th>Résultat</th></tr></thead><tbody>${lignes.map(l=>`<tr><td>${trPaE(trAdminDate(l.cree_le))}</td><td>${trPaE(l.admin_email||'Système')}</td><td>${trPaE(l.categorie)}</td><td>${trPaE(l.element)}</td><td style="font-size:11px;max-width:240px;overflow-wrap:anywhere">${court(l.ancienne_valeur)}</td><td style="font-size:11px;max-width:240px;overflow-wrap:anywhere">${court(l.nouvelle_valeur)}</td><td>${trAdminStatus(l.resultat==='succes'?'confirmed':l.resultat==='echec'?'failed':'pending')}</td></tr>`).join('')}</tbody></table></div>`;
}
const TR_PA_SOURCES = [['','Toutes les sources'],['plateforme','Paramètres avancés'],['assistance','Interventions d’assistance'],['console','Console d’administration'],['email_commande','E-mails de commande'],['rappel_abonnement','Rappels d’abonnement'],['paiement','Paiements PayTech']];
async function trPaJournal(){
  trPa.central = trPa.central || {page:1, source:'', q:'', jours:30};
  const c = trPa.central, s = trPa.journal;
  const [g, j] = await Promise.all([trPaRpc('tr_admin_journal_central', {p_page:c.page, p_source:c.source||null, p_q:c.q||null, p_jours:c.jours}),
    trPaRpc('tr_admin_pa_journal', {p_page:s.page, p_categorie:s.cat||null, p_recherche:s.q||null})]);
  const gp = Math.max(1, Math.ceil((g.total||0)/(g.taille||50))), lib = Object.fromEntries(TR_PA_SOURCES);
  const ok = r => ['succes','success','envoye','confirmed','ok'].includes(String(r||'').toLowerCase()), ko = r => ['echec','failed','error','refuse'].includes(String(r||'').toLowerCase());
  const central = trAdminPanel('Journal centralisé', `<div class="tr-admin-filters">${trPaSelect('trPaGSrc', c.source, TR_PA_SOURCES)}${trPaSelect('trPaGJ', String(c.jours), [['1','24 heures'],['7','7 jours'],['30','30 jours'],['90','90 jours'],['365','1 an']])}<input id="trPaGQ" class="tr-admin-input" placeholder="Restaurant, acteur, action…" value="${trPaE(c.q)}"><button type="button" class="tr-admin-btn tr-admin-btn-light" onclick="Object.assign(trPa.central,{source:trPaVal('trPaGSrc'),jours:Number(trPaVal('trPaGJ')),q:trPaVal('trPaGQ'),page:1});void trPaCharger(trAdminLoadToken)">Filtrer</button></div>
    <p class="tr-admin-muted">${trPaE(g.total)} évènement(s) — ${Object.entries(g.par_source||{}).map(([k,v])=>`${lib[k]||k} : ${v}`).join(' · ')||'aucun'}</p>
    <div class="tr-admin-table-wrap"><table><thead><tr><th>Date</th><th>Source</th><th>Acteur</th><th>Action</th><th>Restaurant</th><th>Résultat</th><th>Détail</th></tr></thead><tbody>${(g.lignes||[]).map(l=>`<tr><td>${trPaE(trAdminDate(l.le))}</td><td>${trPaE(lib[l.source]||l.source)}</td><td>${trPaE(l.acteur)}</td><td>${trPaE(l.action)}</td><td>${trPaE(l.restaurant||'—')}</td><td>${ok(l.resultat)?trPaChip(l.resultat,'good'):ko(l.resultat)?trPaChip(l.resultat,'bad'):trPaChip(l.resultat||'—','')}</td><td style="font-size:11px;max-width:260px;overflow-wrap:anywhere">${l.donnees?trPaE(JSON.stringify(l.donnees).slice(0,200)):'—'}</td></tr>`).join('')||'<tr><td colspan="7">Aucun évènement.</td></tr>'}</tbody></table></div>
    <div class="tr-admin-filters"><button type="button" class="tr-admin-btn tr-admin-btn-light" ${c.page<=1?'disabled':''} onclick="trPa.central.page--;void trPaCharger(trAdminLoadToken)">←</button><span class="tr-admin-muted" style="margin:0">Page ${c.page} / ${gp}</span><button type="button" class="tr-admin-btn tr-admin-btn-light" ${c.page>=gp?'disabled':''} onclick="trPa.central.page++;void trPaCharger(trAdminLoadToken)">→</button></div>`,
    'Toutes les sources réelles réunies par ordre chronologique : décisions de l’administration, actions sous assistance, consultations de la console, e-mails de commande, rappels d’abonnement et paiements.');
  const pages = Math.max(1, Math.ceil((j.total||0)/(j.taille||25)));
  return central + trAdminPanel('Journal des modifications (avant / après)', `<div class="tr-admin-filters">${trPaSelect('trPaJCat', s.cat, [['','Toutes les catégories'],['canal','Canaux'],['fonctionnalite','Fonctionnalités'],['message','Messages'],['modele_email','Modèles d’e-mail'],['suppression','Suppressions'],['assistance','Assistance'],['configuration','Configuration'],['tache','Tâches automatiques']])}<input id="trPaJQ" class="tr-admin-input" placeholder="Recherche" value="${trPaE(s.q)}"><button type="button" class="tr-admin-btn tr-admin-btn-light" onclick="Object.assign(trPa.journal,{cat:trPaVal('trPaJCat'),q:trPaVal('trPaJQ'),page:1});void trPaCharger(trAdminLoadToken)">Filtrer</button></div>${trPaJournalTable(j.lignes||[])}
    <div class="tr-admin-filters"><button type="button" class="tr-admin-btn tr-admin-btn-light" ${s.page<=1?'disabled':''} onclick="trPa.journal.page--;void trPaCharger(trAdminLoadToken)">←</button><span class="tr-admin-muted" style="margin:0">Page ${s.page} / ${pages}</span><button type="button" class="tr-admin-btn tr-admin-btn-light" ${s.page>=pages?'disabled':''} onclick="trPa.journal.page++;void trPaCharger(trAdminLoadToken)">→</button></div>`,
    'Inaltérable : la base refuse toute modification ou suppression, y compris par le serveur.');
}

/* 9. ÉTAT DES SERVICES ET DIAGNOSTICS ------------------------------------------------------------------- */
function trPaAlertesHtml(alertes){
  if(!(alertes||[]).length) return '<p class="tr-admin-muted">Aucune alerte : aucune anomalie détectée par les contrôles préventifs.</p>';
  return `<div style="display:flex;flex-direction:column;gap:8px">${alertes.map(i=>{ const nv=TR_PA_NIVEAUX[i.niveau]||[i.niveau,'']; return `<div class="tr-admin-callout" style="margin:0"><p style="margin:0 0 3px">${trPaChip(nv[0],nv[1])} <strong>${trPaE(i.titre)}</strong></p><p class="tr-admin-muted" style="margin:0">${trPaE(i.detail||'')}</p></div>`; }).join('')}</div>`;
}
async function trPaDiagnostics(){
  const [d, al] = await Promise.all([trPaRpc('tr_admin_diagnostics'), trPaRpc('tr_admin_alertes_preventives')]), q = d.quotas||{};
  const barre = (n, max) => { const p=Math.min(100, Math.round(100*Number(n)/Number(max))); return `<div style="background:#eef0f4;border-radius:6px;height:10px;overflow:hidden"><div style="width:${p}%;height:100%;background:${p>85?'#c33b32':p>65?'#d99a1e':'#2f8f5b'}"></div></div><p class="tr-admin-muted" style="margin:4px 0 0">${trPaOctets(n)} / ${trPaOctets(max)} (${p} %)</p>`; };
  const lien = 'https://supabase.com/dashboard/project/nkbvzfdnhsyyjrwwtjfc';
  return trAdminPanel('Alertes préventives', trPaAlertesHtml(al.alertes), 'Contrôles réels : refus 402 de Supabase, appels en erreur, tâches arrêtées, contrôle de santé, paiements non confirmés, abonnements échus, rappels manquants, commandes sans e-mail, volume de la base.')
    + trAdminPanel(`Services — mesure du ${trAdminDate(d.mesure_le)}`, `<div class="tr-admin-table-wrap"><table><thead><tr><th>Service</th><th>État</th><th>Détail</th></tr></thead><tbody>${(d.services||[]).map(s=>{ const e=TR_PA_ETATS[s.etat]||[s.etat,'']; return `<tr><td><strong>${trPaE(s.service)}</strong></td><td>${trPaChip(e[0],e[1])}</td><td style="font-size:12px">${trPaE(typeof s.detail==='string'?s.detail:JSON.stringify(s.detail))}</td></tr>`; }).join('')}</tbody></table></div>
      <p class="tr-admin-muted">Un service n’est déclaré fonctionnel que sur une mesure réelle. Journaux : <a href="${lien}/logs/edge-functions-logs" target="_blank" rel="noopener">fonctions Edge</a> · <a href="${lien}/logs/postgres-logs" target="_blank" rel="noopener">base de données</a> · <a href="${lien}/settings/billing/usage" target="_blank" rel="noopener">consommation Supabase</a> · <a href="https://vercel.com/jawliner-senegal/treganga-restoo" target="_blank" rel="noopener">Vercel</a></p>`)
    + trAdminPanel('Quotas (offre gratuite Supabase)', `<p style="font-size:12px;font-weight:700">Base de données</p>${barre(q.base_octets, q.base_limite_octets)}<p class="tr-admin-muted">dont historique des tâches automatiques : ${trPaOctets(q.historique_taches_octets)}</p>
      <p style="font-size:12px;font-weight:700;margin-top:10px">Stockage des fichiers</p>${barre(q.stockage_octets, q.stockage_limite_octets)}
      <p style="font-size:12px;font-weight:700;margin-top:10px">Trafic sortant</p><p class="tr-admin-muted">${trPaE(q.trafic_sortant)}</p>`, 'Mesures réelles lues dans la base ; aucun compteur n’est inventé.')
    + trAdminPanel('Tâches automatiques', `<div class="tr-admin-table-wrap"><table><thead><tr><th>Tâche</th><th>Planification</th><th>Dernière exécution</th><th>Exécutions 24 h</th><th>Échecs 24 h</th></tr></thead><tbody>${(d.taches||[]).map(t=>`<tr><td>${trPaE(t.tache)}</td><td><code>${trPaE(t.planification)}</code></td><td>${trPaE(trAdminDate(t.derniere_execution))}</td><td>${trPaE(t.executions_24h)}</td><td>${Number(t.echecs_24h)>0?trPaChip(t.echecs_24h,'bad'):'0'}</td></tr>`).join('')}</tbody></table></div>`);
}

/* 10. SAUVEGARDES ET RÉCUPÉRATION ---------------------------------------------------------------------- */
async function trPaSauvegardes(){
  const [s, v] = await Promise.all([trPaRpc('tr_admin_sauvegardes', {p_declarer:null}), trPaRpc('tr_admin_sauvegardes_verification')]);
  const points = (v.points||[]).map(pt=>{ const cles=['restaurants','products','categories','orders','payments','staff','reviews','domain_orders'];
    return `<h3 style="font-size:13px;margin:10px 0 6px">${trPaE(pt.point)} — ${trPaOctets(pt.taille_octets)}</h3>
      <div class="tr-admin-table-wrap"><table><thead><tr><th>Table</th><th>Lignes dans la copie</th><th>Lignes aujourd’hui</th></tr></thead><tbody>${(pt.tables||[]).filter(t=>cles.includes(t.table)).map(t=>`<tr><td>${trPaE(t.table)}</td><td>${trPaE(t.lignes_copie)}</td><td>${trPaE(t.lignes_actuelles??'—')}</td></tr>`).join('')}</tbody></table></div>
      <p class="tr-admin-muted">${(pt.tables||[]).length} tables copiées. Non couvertes (créées après la copie) : ${trPaE((pt.non_couvert||[]).join(', ')||'aucune')}.</p>`; }).join('') || '<p class="tr-admin-muted">Aucun point de restauration interne.</p>';
  return trAdminPanel('Point de restauration interne — vérification réelle', `${points}<div class="tr-admin-callout" style="margin-top:8px"><strong>Limites</strong>${(v.limites||[]).map(l=>trPaE(l)).join('<br>')}</div>`, `Mesuré le ${trAdminDate(v.mesure_le)} : contenu relu dans la base, rien n’est restauré depuis cette page.`)
    + trAdminPanel('Sauvegardes externes', `<div class="tr-admin-callout"><strong>Aucune sauvegarde automatique</strong>${trPaE(s.explication)}</div>
    <p style="font-size:13px;margin-top:10px"><strong>Automatique :</strong> le flux GitHub Actions « Sauvegarde chiffrée et test de restauration » exporte la base chaque nuit (03:17 UTC), la chiffre, la restaure dans une base isolée, compare les nombres avec la production et l’inscrit ci-dessous — dès que les secrets <code>SUPABASE_DB_URL</code>, <code>AGE_RECIPIENT</code> et <code>AGE_IDENTITY</code> sont créés dans GitHub. Les fichiers images se copient à part (<code>tools/sauvegarde/telecharger-fichiers.md</code>).</p>
    <ol style="font-size:13px;line-height:1.7;margin-top:6px"><li>Manuel : exporter la base avec <code>tools/sauvegarde/sauvegarde.sh</code> (historique des tâches exclu).</li><li>Le fichier est chiffré avec votre clé publique <code>age</code> ; la clé privée reste hors ligne, chez vous.</li><li>Ranger le fichier dans un dépôt <strong>privé</strong> ou un stockage externe — jamais dans le dépôt public.</li><li>Tester la restauration sur une base séparée (<code>tools/sauvegarde/tester-restauration.sh</code>), jamais sur la production.</li><li>Déclarer la sauvegarde ci-dessous.</li></ol>
    ${(s.sauvegardes||[]).length?`<div class="tr-admin-table-wrap"><table><thead><tr><th>Date</th><th>Taille</th><th>Empreinte</th><th>Emplacement</th><th>Restauration testée</th></tr></thead><tbody>${s.sauvegardes.map(b=>`<tr><td>${trPaE(trAdminDate(b.faite_le))}</td><td>${trPaOctets(b.taille_octets)}</td><td><code>${trPaE(String(b.empreinte_sha256||'').slice(0,16))}</code></td><td>${trPaE(b.emplacement)}</td><td>${trPaE(trAdminDate(b.restauration_testee_le))}</td></tr>`).join('')}</tbody></table></div>`:'<p class="tr-admin-muted">Aucune sauvegarde déclarée.</p>'}
    <div class="tr-admin-filters" style="margin-top:10px"><input id="trPaBDate" class="tr-admin-input" type="datetime-local" aria-label="Date de la sauvegarde"><input id="trPaBTaille" class="tr-admin-input" type="number" placeholder="Taille (octets)"><input id="trPaBSha" class="tr-admin-input" placeholder="Empreinte SHA-256"><input id="trPaBLieu" class="tr-admin-input" placeholder="Emplacement (dépôt privé…)"><button type="button" class="tr-admin-btn tr-admin-btn-light" onclick="trPaDeclarerSauvegarde()">Déclarer</button></div>`,
    'Aucune restauration n’est lancée depuis cette page.');
}
async function trPaDeclarerSauvegarde(){
  const date = trPaVal('trPaBDate'), lieu = trPaVal('trPaBLieu');
  if(!date || !lieu){ toast('Date et emplacement requis.'); return; }
  try{ await trPaRpc('tr_admin_sauvegardes', {p_declarer:{faite_le:new Date(date).toISOString(), taille_octets:Number(trPaVal('trPaBTaille'))||null, empreinte_sha256:trPaVal('trPaBSha'), emplacement:lieu}});
    toast('Sauvegarde déclarée.'); void trPaCharger(trAdminLoadToken); } catch(error){ trAdminSetNotice(error.message, true); }
}
