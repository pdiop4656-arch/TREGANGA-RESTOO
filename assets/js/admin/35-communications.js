/* ============================================================
   COMMUNICATIONS (administration) — studio de messages internes affichés dans les espaces gestionnaires.
   Indépendant de Notifications (Resend), Mail collectif (Gmail), Abonnements, Paiements, Accès privilégiés.
   Serveur (migration 20261225_communications) : tr_comm_* — chaque appel est revérifié (tr_exiger_admin_plateforme).
   Rendu : TRC (partage/16-communications-rendu.js), le MÊME que dans l'espace gestionnaire.
   ============================================================ */
(function () {
  'use strict';
  const S = window.trCommAdmin = {vue: 'apercu', edit: null, appareil: 'ordinateur', apercuT: null, cibleT: null, cible: null, recherche: '', selection: new Map(),
    liste: null, filtre: {etat: '', mode: '', recherche: ''}, fiche: null, periode: '30', statMsg: '', histFiltre: {action: '', periode: '30'}, modeles: null, dest: {recherche: '', ciblage: {type: 'tous'}}};
  const E = v => (typeof trAdminEscape === 'function' ? trAdminEscape(v) : String(v == null ? '' : v).replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c])));
  const J = v => E(JSON.stringify(v));
  const PLANS = {free: 'Gratuit', starter: 'Starter', pro: 'Premium'};
  const ABOS = {active: 'Actif', trialing: 'Essai', expired: 'Expiré', cancelled: 'Annulé', pending_payment: 'Paiement en attente'};
  const ETATS = {brouillon: ['Brouillon', ''], programme: ['Programmé', 'blue'], actif: ['Actif', 'good'], expire: ['Expiré', 'warn'], desactive: ['Désactivé', 'bad'], archive: ['Archivé', '']};
  const ACTIONS_JOURNAL = {creation: 'Création', modification: 'Modification', publication: 'Publication', desactiver: 'Désactivation', reactiver: 'Réactivation du message', archiver: 'Archivage',
    duplication: 'Duplication', fermeture: 'Fermeture par un restaurant', verrouillage: 'Verrouillage imposé', levee_verrouillage: 'Levée de verrouillage', action_echeance: 'Action d’échéance exécutée',
    suspension: 'Suspension du compte', reactivation: 'Réactivation du compte', verrouillage_global_active: 'Verrouillage global activé', verrouillage_global_desactive: 'Verrouillage global désactivé',
    modele_enregistre: 'Modèle enregistré', modele_supprime: 'Modèle supprimé'};
  const APPAREILS = {ordinateur: ['Ordinateur', 1280, 800], tablette: ['Tablette', 820, 1100], telephone: ['Téléphone', 390, 820]};
  const VUES = [['apercu', 'Vue d’ensemble'], ['creer', 'Créer un message'], ['modeles', 'Bibliothèque de modèles'], ['publies', 'Messages publiés'], ['destinataires', 'Destinataires'], ['stats', 'Statistiques'], ['historique', 'Historique'], ['config', 'Configuration']];
  const dt = v => { if (!v) return '—'; try { return new Date(v).toLocaleString('fr-FR', {day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit'}); } catch (e) { return v; } };
  const versLocal = v => { if (!v) return ''; const d = new Date(v); if (isNaN(d)) return ''; return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16); };
  const depuisLocal = v => v ? new Date(v).toISOString() : '';
  const clone = o => JSON.parse(JSON.stringify(o));

  async function rpc(nom, args) {
    const {data, error} = await supabaseClient.rpc(nom, args || {});
    if (error) { const b = String(error.message || 'Erreur serveur.'); throw new Error(/Could not find the function|schema cache/i.test(b) ? 'Fonctions serveur absentes : la migration « Communications » n’est pas installée.' : b); }
    return data;
  }
  function notice(t, err) { if (typeof trAdminSetNotice === 'function') trAdminSetNotice(t, !!err); }
  function contenu() { return document.getElementById('trAdminContent'); }

  function styles() {
    if (document.getElementById('trcmStyles')) return;
    const s = document.createElement('style'); s.id = 'trcmStyles';
    s.textContent = `
    .trcm-nav{display:flex;flex-wrap:wrap;gap:6px;margin:0 0 16px;padding:5px;border:1px solid var(--tr-admin-border,#e4eaf2);border-radius:14px;background:#fff;max-width:100%}
    .trcm-nav button{border:0;background:transparent;border-radius:10px;padding:9px 13px;font:inherit;font-size:13px;font-weight:700;color:#475369;cursor:pointer}
    .trcm-nav button[aria-current=page]{background:var(--tr-admin-navy,#111827);color:#fff}
    .trcm-cards{display:grid;grid-template-columns:repeat(auto-fill,minmax(180px,1fr));gap:12px;margin-bottom:16px}
    .trcm-studio{display:grid;grid-template-columns:minmax(340px,440px) minmax(0,1fr);gap:16px;align-items:start}
    @media(max-width:1100px){.trcm-studio{grid-template-columns:1fr}}
    .trcm-form{display:flex;flex-direction:column;gap:10px;max-height:calc(100vh - 170px);overflow:auto;padding-right:4px}
    @media(max-width:1100px){.trcm-form{max-height:none}}
    .trcm-sec{border:1px solid var(--tr-admin-border,#e4eaf2);border-radius:14px;background:#fff}
    .trcm-sec>summary{list-style:none;cursor:pointer;padding:12px 14px;font-weight:800;font-size:13.5px;color:#1d2740;display:flex;justify-content:space-between;align-items:center}
    .trcm-sec>summary::-webkit-details-marker{display:none}.trcm-sec>summary::after{content:'▾';color:#8a94a7}.trcm-sec:not([open])>summary::after{content:'▸'}
    .trcm-sec>div{padding:0 14px 14px;display:grid;gap:10px}
    .trcm-champ{display:grid;gap:5px;font-size:12px;font-weight:700;color:#2c3a52}
    .trcm-champ input:not([type=checkbox]):not([type=radio]):not([type=color]),.trcm-champ select,.trcm-champ textarea{font:inherit;font-weight:500;padding:8px 10px;border:1px solid var(--tr-admin-border,#dfe5ee);border-radius:9px;background:#fff;color:#1d2740;width:100%;box-sizing:border-box}
    .trcm-champ textarea{min-height:84px;resize:vertical}
    .trcm-2{display:grid;grid-template-columns:1fr 1fr;gap:8px}.trcm-3{display:grid;grid-template-columns:repeat(3,1fr);gap:8px}
    .trcm-coul{display:flex;gap:6px;align-items:center}.trcm-coul input[type=color]{width:38px;height:34px;padding:0;border:1px solid #dfe5ee;border-radius:8px;background:#fff;flex:0 0 auto}
    .trcm-coul input[type=text]{flex:1}
    .trcm-aide{font-size:11.5px;font-weight:500;color:#6b778b;line-height:1.45}
    .trcm-bloc{border:1px solid #e9edf3;border-radius:12px;padding:10px;display:grid;gap:8px;background:#fbfcfe}
    .trcm-bloc-t{display:flex;justify-content:space-between;align-items:center;font-size:12px;font-weight:800;color:#3a4760;text-transform:uppercase;letter-spacing:.04em}
    .trcm-mini{border:1px solid #dfe5ee;background:#fff;border-radius:8px;padding:4px 8px;font:inherit;font-size:12px;cursor:pointer}
    .trcm-mini:disabled{opacity:.4;cursor:default}
    .trcm-ajouts{display:flex;flex-wrap:wrap;gap:6px}
    .trcm-pos{display:grid;grid-template-columns:repeat(4,1fr);gap:6px}
    .trcm-pos button{border:1.5px solid #dfe5ee;background:#fff;border-radius:10px;padding:6px;font:inherit;font-size:11px;font-weight:700;color:#3a4760;cursor:pointer;display:grid;gap:4px;justify-items:center}
    .trcm-pos button[aria-pressed=true]{border-color:#111827;box-shadow:0 0 0 2px rgba(17,24,39,.08)}
    .trcm-pos svg{width:44px;height:30px}
    .trcm-choix{display:flex;flex-wrap:wrap;gap:6px}.trcm-choix button{border:1px solid #dfe5ee;background:#fff;border-radius:999px;padding:7px 12px;font:inherit;font-size:12.5px;font-weight:700;cursor:pointer}
    .trcm-choix button[aria-pressed=true]{background:#111827;color:#fff;border-color:#111827}
    .trcm-scene{position:sticky;top:12px;border:1px solid var(--tr-admin-border,#e4eaf2);border-radius:16px;background:#f3f5f9;padding:12px}
    .trcm-scene-barre{display:flex;flex-wrap:wrap;gap:8px;justify-content:space-between;align-items:center;margin-bottom:10px}
    .trcm-cadre-zone{overflow:hidden;display:flex;justify-content:center}
    .trcm-cadre{position:relative;background:#fff;border-radius:14px;box-shadow:0 10px 30px rgba(15,23,42,.12);overflow:hidden;transform-origin:top left}
    .trcm-faux{position:absolute;inset:0;display:grid;grid-template-columns:200px 1fr;font-family:system-ui,sans-serif}
    .trcm-faux aside{background:#1f2a3a;color:#c7d0dd;padding:18px 14px;display:grid;align-content:start;gap:10px;font-size:13px}
    .trcm-faux aside b{color:#fff;font-size:15px}.trcm-faux aside span{padding:8px 10px;border-radius:8px;background:rgba(255,255,255,.05)}
    .trcm-faux main{padding:22px;display:grid;align-content:start;gap:14px;background:#f6f7fb}
    .trcm-faux .k{display:grid;grid-template-columns:repeat(3,1fr);gap:12px}.trcm-faux .k div{height:86px;border-radius:12px;background:#fff;box-shadow:0 1px 3px rgba(0,0,0,.06)}
    .trcm-faux .l{height:260px;border-radius:12px;background:#fff;box-shadow:0 1px 3px rgba(0,0,0,.06)}
    .trcm-faux.etroit{grid-template-columns:1fr}.trcm-faux.etroit aside{display:none}.trcm-faux.etroit .k{grid-template-columns:1fr 1fr}
    .trcm-actions{display:flex;flex-wrap:wrap;gap:8px;position:sticky;bottom:0;background:linear-gradient(180deg,rgba(246,248,251,0),#f6f8fb 30%);padding-top:10px}
    .trcm-compte{font-size:13px;font-weight:800;color:#1d2740;padding:10px 12px;border-radius:10px;background:#eef3ff}
    .trcm-table td,.trcm-table th{vertical-align:middle;font-size:12.5px}
    .trcm-badge{display:inline-flex;align-items:center;border-radius:999px;padding:3px 9px;font-size:11px;font-weight:800;background:#eef1f6;color:#3a4760}
    .trcm-badge.good{background:#e6f7ee;color:#137a46}.trcm-badge.bad{background:#fdecee;color:#b4232f}.trcm-badge.warn{background:#fff4df;color:#8a5a00}.trcm-badge.blue{background:#e8f0fd;color:#28599e}.trcm-badge.lock{background:#1f2937;color:#fff}
    .trcm-modeles{display:grid;grid-template-columns:repeat(auto-fill,minmax(260px,1fr));gap:14px}
    .trcm-modele{border:1px solid var(--tr-admin-border,#e4eaf2);border-radius:14px;background:#fff;overflow:hidden;display:flex;flex-direction:column}
    .trcm-modele-ap{position:relative;height:170px;background:#eef1f6;overflow:hidden}
    .trcm-modele-ap .trcm-cadre{position:absolute;top:0;left:0;box-shadow:none;border-radius:0}
    .trcm-modele-c{padding:12px;display:grid;gap:6px}.trcm-modele-c b{font-size:14px}.trcm-modele-c small{color:#6b778b;font-size:12px}
    .trcm-modele-a{display:flex;gap:6px;padding:0 12px 12px;flex-wrap:wrap}
    .trcm-modal-fond{position:fixed;inset:0;background:rgba(15,23,42,.5);display:grid;place-items:center;z-index:2147483600;padding:16px}
    .trcm-modal{background:#fff;border-radius:18px;max-width:560px;width:100%;max-height:90vh;overflow:auto;padding:20px;box-shadow:0 30px 80px rgba(15,23,42,.35)}
    .trcm-modal h3{margin:0 0 8px;font-size:18px}.trcm-modal p{color:#56627a;font-size:13px;line-height:1.55;margin:0 0 10px}.trcm-modal footer{display:flex;justify-content:flex-end;gap:8px;margin-top:14px;flex-wrap:wrap}
    .tr-admin-btn.trcm-danger{background:#c23b45;color:#fff;border-color:#c23b45}
    .trcm-etat{display:flex;align-items:center;gap:14px;padding:16px;border-radius:14px;font-weight:800}
    .trcm-etat.on{background:#e6f7ee;color:#0f5132}.trcm-etat.off{background:#fdecee;color:#8a1c25}
    .trcm-vide{padding:26px;text-align:center;color:#6b778b;font-size:13px}
    .trcm-sel{max-height:300px;overflow:auto;border:1px solid #e9edf3;border-radius:10px}
    .trcm-sel table{width:100%;border-collapse:collapse}.trcm-sel td,.trcm-sel th{padding:6px 8px;border-bottom:1px solid #f0f2f6;font-size:12px;text-align:left}
    .trcm-avert{border-radius:10px;padding:10px 12px;background:#fff4df;color:#7a5208;font-size:12.5px;line-height:1.5}
    .trcm-danger-zone{border-radius:10px;padding:10px 12px;background:#fdecee;color:#8a1c25;font-size:12.5px;line-height:1.5}`;
    document.head.appendChild(s);
  }

  /* ---------- enregistrement de la rubrique (sans modifier la console existante) ---------- */
  function installer() {
    if (typeof TR_ADMIN_SECTIONS === 'undefined' || TR_ADMIN_SECTIONS.some(x => x.id === 'communications')) return;
    const i = TR_ADMIN_SECTIONS.findIndex(x => x.id === 'notifications');
    TR_ADMIN_SECTIONS.splice(i >= 0 ? i : TR_ADMIN_SECTIONS.length, 0, {id: 'communications', label: 'Communications', icon: 'bell', title: 'Communications',
      subtitle: 'Messages internes affichés dans les espaces gestionnaires : création, modèles, destinataires, messages obligatoires et suivi. Indépendant des e-mails.'});
    if (typeof trAdminRenderNav === 'function') trAdminRenderNav();
    const original = window.trAdminLoadSection;
    if (typeof original === 'function') window.trAdminLoadSection = async function (section) {
      if (section !== 'communications') return original(section);
      if (typeof trAdminSessionVerified !== 'undefined' && !trAdminSessionVerified) return;
      trAdminSetHeader('communications'); notice('', false);
      if (typeof trAdminSetSystemHealthVisibility === 'function') trAdminSetSystemHealthVisibility(section);
      await afficher();
    };
  }
  function nav() {
    const v = S.vue === 'fiche' ? 'publies' : S.vue;
    return `<nav class="trcm-nav" aria-label="Communications">${VUES.map(([id, t]) => `<button type="button" aria-current="${v === id ? 'page' : 'false'}" onclick="trcmVue('${id}')">${t}</button>`).join('')}</nav>`;
  }
  function chargement() { const el = contenu(); if (el) el.innerHTML = nav() + '<div class="tr-admin-loading"><span class="tr-admin-spinner"></span><p>Chargement…</p></div>'; }
  function erreur(e) { const el = contenu(); if (el) el.innerHTML = nav() + `<section class="tr-admin-panel"><h2>Communications indisponibles</h2><p class="tr-admin-muted" style="margin-top:8px">${E(e && e.message || e)}</p><button type="button" class="tr-admin-btn tr-admin-btn-light" onclick="trcmVue('${S.vue}')">Réessayer</button></section>`; }
  window.trcmVue = v => { S.vue = v; if (v === 'creer' && !S.edit) S.edit = nouveauMessage(); notice('', false); afficher(); };
  async function afficher() {
    styles();
    try {
      if (S.vue === 'apercu') { chargement(); await vueApercu(); }
      else if (S.vue === 'creer') vueEditeur();
      else if (S.vue === 'modeles') { chargement(); await vueModeles(); }
      else if (S.vue === 'publies') { chargement(); await vuePublies(); }
      else if (S.vue === 'fiche') { chargement(); await vueFiche(); }
      else if (S.vue === 'destinataires') { chargement(); await vueDestinataires(); }
      else if (S.vue === 'stats') { chargement(); await vueStats(); }
      else if (S.vue === 'historique') { chargement(); await vueHistorique(); }
      else if (S.vue === 'config') { chargement(); await vueConfig(); }
    } catch (e) { erreur(e); }
  }
  function stat(lib, val, aide, ton) { return `<div class="tr-admin-stat" data-tone="${ton || 'neutral'}"><div class="tr-admin-stat-label">${E(lib)}</div><div class="tr-admin-stat-value">${E(val)}</div><div class="tr-admin-stat-hint">${E(aide || '')}</div></div>`; }
  function badgeEtat(e) { const x = ETATS[e] || [e, '']; return `<span class="trcm-badge ${x[1]}">${E(x[0])}</span>`; }

  /* ---------- modales ---------- */
  function modale(html, apres) {
    const f = document.createElement('div'); f.className = 'trcm-modal-fond'; f.innerHTML = `<div class="trcm-modal" role="dialog" aria-modal="true">${html}</div>`;
    document.body.appendChild(f); f.addEventListener('click', e => { if (e.target === f || e.target.closest('[data-fermer]')) f.remove(); });
    if (apres) apres(f); return f;
  }
  function confirmer(titre, texte, libelle, danger) {
    return new Promise(res => { const f = modale(`<h3>${E(titre)}</h3><p>${texte}</p><footer><button type="button" class="tr-admin-btn tr-admin-btn-light" data-fermer>Annuler</button><button type="button" class="tr-admin-btn ${danger ? 'trcm-danger' : 'tr-admin-btn-gold'}" data-ok>${E(libelle)}</button></footer>`);
      f.querySelector('[data-ok]').addEventListener('click', () => { f.remove(); res(true); }); f.addEventListener('click', e => { if (e.target === f || e.target.closest('[data-fermer]')) res(false); }); });
  }
  function demanderTexte(titre, texte, libelle, place) {
    return new Promise(res => { const f = modale(`<h3>${E(titre)}</h3><p>${texte}</p><label class="trcm-champ"><textarea data-t placeholder="${E(place || '')}" style="min-height:70px"></textarea></label><footer><button type="button" class="tr-admin-btn tr-admin-btn-light" data-fermer>Annuler</button><button type="button" class="tr-admin-btn tr-admin-btn-gold" data-ok>${E(libelle)}</button></footer>`);
      f.querySelector('[data-ok]').addEventListener('click', () => { const v = f.querySelector('[data-t]').value; f.remove(); res(v); }); f.addEventListener('click', e => { if (e.target === f || e.target.closest('[data-fermer]')) res(null); }); });
  }

  /* =================================================================== 1. VUE D'ENSEMBLE */
  async function vueApercu() {
    const t = await rpc('tr_comm_tableau', {});
    const el = contenu(); if (!el || S.vue !== 'apercu') return;
    el.innerHTML = nav() + `<div class="trcm-cards">${stat('Communications créées', t.creees, 'Depuis l’ouverture de la rubrique', 'blue')}${stat('Publiées', t.publiees, 'Communications diffusées', 'teal')}${stat('Actives maintenant', t.actives, 'Visibles dans les espaces gestionnaires', 'success')}
      ${stat('Programmées', t.programmees, 'Publication à venir', 'neutral')}${stat('Expirées', t.expirees, 'Date de fin dépassée', 'neutral')}${stat('Messages obligatoires', t.obligatoires, 'Publiés', 'warning')}
      ${stat('Verrouillages actifs', t.verrous_actifs, 'Restaurants actuellement verrouillés', 'warning')}${stat('Suspensions actives', t.suspensions_actives, 'Sites hors ligne sur décision administrative', 'warning')}
      ${stat('Restaurants affichés', t.affiches, 'Message réellement vu (une fois par restaurant)', 'premium')}${stat('Fermetures', t.fermetures, 'Croix cliquée', 'neutral')}</div>
      <div class="trcm-etat ${t.verrouillage_actif ? 'on' : 'off'}" style="margin-bottom:16px">${t.verrouillage_actif ? '🔒 Verrouillage des messages obligatoires : ACTIVÉ' : '🔓 Verrouillage des messages obligatoires : DÉSACTIVÉ'}<button type="button" class="tr-admin-btn tr-admin-btn-light" style="margin-left:auto" onclick="trcmVue('config')">Configuration</button></div>
      <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:16px"><button type="button" class="tr-admin-btn tr-admin-btn-gold" onclick="trcmNouveau()">+ Créer un message</button><button type="button" class="tr-admin-btn tr-admin-btn-light" onclick="trcmVue('modeles')">Partir d’un modèle</button></div>
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(320px,1fr));gap:16px">
      <section class="tr-admin-panel"><h2 style="font-size:16px">Prochaines échéances</h2>${(t.prochaines_echeances || []).length ? `<div class="tr-admin-table-wrap"><table class="trcm-table"><thead><tr><th>Message</th><th>Échéance</th><th>Action</th></tr></thead><tbody>${t.prochaines_echeances.map(x => `<tr><td><a href="#" onclick="trcmOuvrir('${E(x.id)}');return false">${E(x.nom)}</a></td><td>${E(dt(x.echeance))}</td><td>${E(TRC.ACTIONS[x.action] || x.action)}</td></tr>`).join('')}</tbody></table></div>` : '<div class="trcm-vide">Aucune action programmée.</div>'}</section>
      <section class="tr-admin-panel"><h2 style="font-size:16px">Suspensions en cours</h2>${(t.suspensions || []).length ? `<div class="tr-admin-table-wrap"><table class="trcm-table"><thead><tr><th>Restaurant</th><th>Depuis</th><th>Motif</th><th></th></tr></thead><tbody>${t.suspensions.map(x => `<tr><td>${E(x.nom)}</td><td>${E(dt(x.debut))}</td><td>${E(x.motif || '—')}</td><td><button type="button" class="tr-admin-btn tr-admin-btn-light" onclick='trcmReactiver(${J(x.restaurant_id)},${J(x.nom)})'>Réactiver</button></td></tr>`).join('')}</tbody></table></div>` : '<div class="trcm-vide">Aucun restaurant suspendu.</div>'}</section></div>`;
  }
  window.trcmReactiver = async (id, nom) => {
    const motif = await demanderTexte('Réactiver le compte', `Le site de <b>${E(nom)}</b> sera remis dans l’état de publication qu’il avait avant la suspension. Indiquez le motif (enregistré dans l’historique).`, 'Réactiver', 'Ex. : situation régularisée');
    if (motif == null) return;
    try { await rpc('tr_comm_suspension', {p_restaurant: id, p_action: 'reactiver', p_motif: motif}); notice('Compte réactivé.'); afficher(); } catch (e) { notice(e.message, true); }
  };

  /* =================================================================== 2. ÉDITEUR */
  function nouveauMessage(base) {
    const m = base ? clone(base) : clone(TRC.MODELES[0].message);
    return Object.assign({id: null, nom: 'Nouvelle communication', categorie: '', position: 'haut', format: 'standard', mode: 'normal', scenario: null, echeance: '', action_echeance: 'aucune', fin_au_terme: false,
      ciblage: {type: 'selection', ids: []}, debut: '', fin: '', statut: 'brouillon', programmee: false, contenu: {blocs: [], style: {}}}, m, {id: null, statut: 'brouillon', ciblage: {type: 'selection', ids: []}, debut: '', fin: ''});
  }
  window.trcmNouveau = () => { S.edit = nouveauMessage(); S.selection = new Map(); S.vue = 'creer'; afficher(); };
  const ed = () => S.edit;
  const st = () => { const c = ed().contenu = ed().contenu || {}; c.style = c.style || {}; c.blocs = c.blocs || []; return c.style; };
  window.trcmSet = (k, v) => { ed()[k] = v; if (k === 'mode' && v === 'normal') { ed().scenario = null; ed().action_echeance = 'aucune'; ed().fin_au_terme = false; } rafraichir(['mode', 'position', 'format', 'ciblage', 'scenario', 'action_echeance'].includes(k)); };
  window.trcmStyle = (k, v) => { const s = st(); if (v === '' || v == null) delete s[k]; else s[k] = v; rafraichir(false); };
  window.trcmBloc = (i, k, v) => { const b = ed().contenu.blocs[i]; if (!b) return; if (v === '' || v == null) delete b[k]; else b[k] = v; rafraichir(false); };
  window.trcmBlocAction = (i, a) => { const l = ed().contenu.blocs; if (a === 'haut' && i > 0) [l[i - 1], l[i]] = [l[i], l[i - 1]]; if (a === 'bas' && i < l.length - 1) [l[i + 1], l[i]] = [l[i], l[i + 1]]; if (a === 'suppr') l.splice(i, 1); rafraichir(true); };
  window.trcmAjouter = t => { const d = {titre: {texte: 'Titre'}, sous_titre: {texte: 'Sous-titre'}, texte: {texte: 'Votre texte. **Gras**, *italique*, [lien](https://www.terangaresto.com).'}, info: {texte: 'Information complémentaire'}, bouton: {texte: 'En savoir plus', lien: ''}, compte: {}, separateur: {}}[t];
    st(); ed().contenu.blocs.push(Object.assign({type: t}, d)); rafraichir(true); };
  window.trcmBalise = (i, avant, apres) => { const ta = document.querySelector(`[data-bloc-texte="${i}"]`); if (!ta) return; const a = ta.selectionStart, b = ta.selectionEnd, v = ta.value;
    const sel = v.slice(a, b) || (avant === '[' ? 'texte du lien' : 'texte'); const ins = avant === '[' ? `[${sel}](https://)` : avant + sel + apres; ta.value = v.slice(0, a) + ins + v.slice(b); ta.focus(); trcmBloc(i, 'texte', ta.value); };
  function rafraichir(reconstruire) { if (reconstruire) vueEditeur(); else { clearTimeout(S.apercuT); S.apercuT = setTimeout(dessinerApercu, 60); } }

  const coul = (lib, val, appel) => `<label class="trcm-champ">${E(lib)}<span class="trcm-coul"><input type="color" value="${E(/^#[0-9a-f]{6}$/i.test(val || '') ? val : '#ffffff')}" oninput="${appel}(this.value);this.nextElementSibling.value=this.value"><input type="text" value="${E(val || '')}" placeholder="#rrggbb ou rgba()" onchange="${appel}(this.value)"></span></label>`;
  const num = (lib, val, appel, min, max, unite) => `<label class="trcm-champ">${E(lib)}${unite ? ` (${E(unite)})` : ''}<input type="number" min="${min}" max="${max}" value="${E(val == null ? '' : val)}" placeholder="auto" oninput="${appel}(this.value===''?'':Number(this.value))"></label>`;
  const sel = (lib, val, appel, opts) => `<label class="trcm-champ">${E(lib)}<select onchange="${appel}(this.value)">${opts.map(([v, l]) => `<option value="${E(v)}" ${String(val || '') === String(v) ? 'selected' : ''}>${E(l)}</option>`).join('')}</select></label>`;
  const ALIGNS = [['', 'Par défaut'], ['left', 'Gauche'], ['center', 'Centre'], ['right', 'Droite']];
  const GRAISSES = [['', 'Par défaut'], ['400', 'Normale'], ['500', 'Moyenne'], ['600', 'Semi-grasse'], ['700', 'Grasse'], ['800', 'Très grasse'], ['900', 'Noire']];
  const LIB_BLOCS = {titre: 'Titre', sous_titre: 'Sous-titre', texte: 'Texte principal', info: 'Information complémentaire', bouton: 'Bouton d’action', compte: 'Compte à rebours', separateur: 'Séparateur'};

  function blocForm(b, i, n) {
    const f = (k, v) => `trcmBloc(${i},'${k}',${v})`;
    const T = `<div class="trcm-bloc-t"><span>${E(LIB_BLOCS[b.type] || b.type)}</span><span><button type="button" class="trcm-mini" ${i ? '' : 'disabled'} onclick="trcmBlocAction(${i},'haut')" title="Monter">↑</button> <button type="button" class="trcm-mini" ${i < n - 1 ? '' : 'disabled'} onclick="trcmBlocAction(${i},'bas')" title="Descendre">↓</button> <button type="button" class="trcm-mini" onclick="trcmBlocAction(${i},'suppr')" title="Supprimer">✕</button></span></div>`;
    const ap = `trcmBlocApp${i}`; window[ap] = (k) => (v) => trcmBloc(i, k, v);
    const c = k => `trcmBlocApp${i}('${k}')`;
    if (b.type === 'titre' || b.type === 'sous_titre') return `<div class="trcm-bloc">${T}<label class="trcm-champ">Texte<input value="${E(b.texte)}" oninput="${f('texte', 'this.value')}"></label><div class="trcm-3">${num('Taille', b.taille, c('taille'), 11, 72, 'px')}${sel('Graisse', b.graisse, c('graisse'), GRAISSES)}${sel('Alignement', b.align, c('align'), ALIGNS)}</div>${coul('Couleur', b.couleur, c('couleur'))}</div>`;
    if (b.type === 'texte' || b.type === 'info') return `<div class="trcm-bloc">${T}<div class="trcm-ajouts"><button type="button" class="trcm-mini" onclick="trcmBalise(${i},'**','**')"><b>G</b> Gras</button><button type="button" class="trcm-mini" onclick="trcmBalise(${i},'*','*')"><i>I</i> Italique</button><button type="button" class="trcm-mini" onclick="trcmBalise(${i},'[','')">🔗 Lien</button></div>
      <label class="trcm-champ">Texte <span class="trcm-aide">Ligne vide = nouveau paragraphe</span><textarea data-bloc-texte="${i}" oninput="${f('texte', 'this.value')}">${E(b.texte)}</textarea></label><div class="trcm-3">${num('Taille', b.taille, c('taille'), 11, 32, 'px')}${sel('Graisse', b.graisse, c('graisse'), GRAISSES)}${sel('Alignement', b.align, c('align'), ALIGNS)}</div>${coul('Couleur du texte', b.couleur, c('couleur'))}${b.type === 'info' ? coul('Fond de l’encadré', b.fond, c('fond')) : ''}</div>`;
    if (b.type === 'bouton') return `<div class="trcm-bloc">${T}<label class="trcm-champ">Libellé<input value="${E(b.texte)}" oninput="${f('texte', 'this.value')}"></label>
      <label class="trcm-champ">Lien <span class="trcm-aide">https://…, mailto:, tel:, ou dans l’espace : tr:abonnement, tr:parametres, tr:commandes, tr:menu, tr:themes. Vide = « J’ai compris ».</span><input value="${E(b.lien || '')}" placeholder="https://… ou tr:abonnement" onchange="${f('lien', 'this.value.trim()')}"></label>
      <div class="trcm-2">${sel('Style', b.style, c('style'), [['', 'Plein'], ['contour', 'Contour']])}${num('Arrondi', b.rayon, c('rayon'), 0, 40, 'px')}</div><div class="trcm-2">${coul('Couleur du bouton', b.fond, c('fond'))}${coul('Couleur du texte', b.couleur, c('couleur'))}</div></div>`;
    if (b.type === 'compte') return `<div class="trcm-bloc">${T}<label class="trcm-champ">Libellé <span class="trcm-aide">Vide = libellé du scénario (« Temps restant avant la suspension »…)</span><input value="${E(b.libelle || '')}" oninput="${f('libelle', 'this.value')}"></label><div class="trcm-2">${coul('Fond', b.fond, c('fond'))}${coul('Texte', b.couleur, c('couleur'))}</div><p class="trcm-aide">Calculé à partir de l’échéance enregistrée côté serveur (section « Type de message »).</p></div>`;
    return `<div class="trcm-bloc">${T}</div>`;
  }
  const SVG_POS = {haut: '<rect x="2" y="2" width="40" height="6" rx="1" fill="#111827"/>', bas: '<rect x="2" y="22" width="40" height="6" rx="1" fill="#111827"/>', centre: '<rect x="12" y="8" width="20" height="14" rx="2" fill="#111827"/>',
    gauche: '<rect x="2" y="4" width="12" height="22" rx="2" fill="#111827"/>', droite: '<rect x="30" y="4" width="12" height="22" rx="2" fill="#111827"/>', plein_ecran: '<rect x="2" y="2" width="40" height="26" rx="2" fill="#111827"/>',
    haut_bas: '<rect x="2" y="2" width="40" height="5" rx="1" fill="#111827"/><rect x="2" y="23" width="40" height="5" rx="1" fill="#111827"/>'};

  function vueEditeur() {
    const m = ed(); if (!m) { S.edit = nouveauMessage(); return vueEditeur(); }
    const s = st(), publie = m.statut && m.statut !== 'brouillon', blocs = m.contenu.blocs;
    const el = contenu(); if (!el) return;
    const ciblageHtml = publie ? `<p class="trcm-aide">Destinataires figés à la publication (${E(m.nb_destinataires || '—')} restaurants). Pour d’autres destinataires, dupliquez la communication.</p>` : `
      <div class="trcm-choix" role="group" aria-label="Destinataires">${[['tous', 'Tous les restaurants'], ['selection', 'Restaurants sélectionnés'], ['filtres', 'Filtres de ciblage']].map(([v, l]) => `<button type="button" aria-pressed="${m.ciblage.type === v}" onclick="trcmCiblageType('${v}')">${l}</button>`).join('')}</div>
      ${m.ciblage.type === 'selection' ? `<label class="trcm-champ">Rechercher (nom, adresse e-mail, identifiant)<input value="${E(S.recherche)}" oninput="trcmChercher(this.value)" placeholder="Ex. : pape, @gmail.com"></label><div class="trcm-sel" id="trcmSel"><div class="trcm-vide">Chargement…</div></div>` : ''}
      ${m.ciblage.type === 'filtres' ? filtresHtml(m.ciblage.filtres || {}) : ''}
      <div class="trcm-compte" id="trcmCompte">Calcul du nombre de restaurants…</div>`;
    el.innerHTML = nav() + `<div class="trcm-studio"><div class="trcm-form">
      <details class="trcm-sec" open><summary>Communication</summary><div>
        <label class="trcm-champ">Nom interne (non affiché aux restaurants)<input value="${E(m.nom)}" oninput="trcmSet('nom',this.value)"></label>
        <div class="trcm-2"><button type="button" class="tr-admin-btn tr-admin-btn-light" onclick="trcmVue('modeles')">Partir d’un modèle</button><button type="button" class="tr-admin-btn tr-admin-btn-light" onclick="trcmEnregistrerModele()">Enregistrer comme modèle</button></div>
        ${publie ? `<p class="trcm-avert">Communication ${E((ETATS[m.etat] || [m.etat])[0] || '')} : vos modifications d’apparence et de texte s’appliquent immédiatement aux restaurants destinataires après enregistrement.</p>` : ''}</div></details>
      <details class="trcm-sec" open><summary>Contenu</summary><div>
        ${sel('Icône', m.contenu.icone, 'trcmIcone', [['', 'Aucune']].concat(TRC.ICONES.map(k => [k, k.charAt(0).toUpperCase() + k.slice(1)])))}
        ${blocs.map((b, i) => blocForm(b, i, blocs.length)).join('') || '<p class="trcm-aide">Ajoutez au moins un titre ou un texte.</p>'}
        <div class="trcm-ajouts">${Object.keys(LIB_BLOCS).map(t => `<button type="button" class="trcm-mini" onclick="trcmAjouter('${t}')">+ ${LIB_BLOCS[t]}</button>`).join('')}</div></div></details>
      <details class="trcm-sec"><summary>Apparence</summary><div>
        <div class="trcm-2">${coul('Fond', s.fond, 'trcmSt_fond')}${coul('Bordure', s.bordure, 'trcmSt_bordure')}</div>
        <label class="trcm-champ" style="grid-template-columns:auto 1fr;align-items:center"><input type="checkbox" ${s.degrade ? 'checked' : ''} onchange="trcmStyle('degrade',this.checked||'')"> Dégradé</label>
        ${s.degrade ? `<div class="trcm-2">${coul('Seconde couleur', s.fond2, 'trcmSt_fond2')}${num('Angle', s.angle, 'trcmSt_angle', 0, 360, '°')}</div>` : ''}
        <div class="trcm-2">${coul('Couleur du titre', s.couleurTitre, 'trcmSt_couleurTitre')}${coul('Couleur du texte', s.couleurTexte, 'trcmSt_couleurTexte')}</div>
        <div class="trcm-2">${coul('Couleur des boutons', s.couleurBouton, 'trcmSt_couleurBouton')}${coul('Texte des boutons', s.couleurBoutonTexte, 'trcmSt_couleurBoutonTexte')}</div>
        <div class="trcm-2">${coul('Icône', s.couleurIcone, 'trcmSt_couleurIcone')}${coul('Fond de l’icône', s.fondIcone, 'trcmSt_fondIcone')}</div>
        <div class="trcm-3">${num('Taille des titres', s.tailleTitre, 'trcmSt_tailleTitre', 12, 72, 'px')}${num('Taille des textes', s.tailleTexte, 'trcmSt_tailleTexte', 11, 28, 'px')}${sel('Alignement', s.align, 'trcmSt_align', ALIGNS)}</div>
        <div class="trcm-3">${num('Largeur', s.largeur, 'trcmSt_largeur', 240, 1400, 'px')}${num('Hauteur', s.hauteur, 'trcmSt_hauteur', 0, 1400, 'px')}${num('Marges internes', s.padding, 'trcmSt_padding', 6, 64, 'px')}</div>
        <div class="trcm-3">${num('Espacement', s.espacement, 'trcmSt_espacement', 4, 40, 'px')}${num('Coins arrondis', s.rayon, 'trcmSt_rayon', 0, 48, 'px')}${num('Épaisseur bordure', s.bordureLargeur, 'trcmSt_bordureLargeur', 0, 12, 'px')}</div>
        <div class="trcm-3">${sel('Ombre', s.ombre, 'trcmSt_ombre', [['', 'Automatique'], ['aucune', 'Aucune'], ['douce', 'Douce'], ['moyenne', 'Moyenne'], ['forte', 'Forte']])}${sel('Police', s.police, 'trcmSt_police', [['', 'Système'], ['elegante', 'Élégante'], ['moderne', 'Moderne'], ['mono', 'Chasse fixe']])}${num('Voile (0 à 0,95)', s.voile, 'trcmSt_voile', 0, .95, '')}</div>
        <p class="trcm-aide">Toutes les couleurs sont libres (sélecteur ou code). Les réglages de chaque bloc (section Contenu) priment sur ceux du message.</p></div></details>
      <details class="trcm-sec" open><summary>Position et format</summary><div>
        <div class="trcm-pos">${Object.entries(TRC.POSITIONS).map(([k, l]) => `<button type="button" aria-pressed="${m.position === k}" onclick="trcmSet('position','${k}')"><svg viewBox="0 0 44 30"><rect x=".5" y=".5" width="43" height="29" rx="3" fill="#f3f5f9" stroke="#cbd3df"/>${SVG_POS[k]}</svg>${E(l)}</button>`).join('')}</div>
        ${sel('Format', m.format, "trcmSet.bind(null,'format')", Object.entries(TRC.FORMATS))}</div></details>
      <details class="trcm-sec" open><summary>Type de message</summary><div>
        <div class="trcm-choix">${[['normal', 'Normal (avec croix « X »)'], ['obligatoire', 'Obligatoire (verrouillé, sans croix)']].map(([v, l]) => `<button type="button" aria-pressed="${m.mode === v}" onclick="trcmSet('mode','${v}')">${l}</button>`).join('')}</div>
        ${m.mode === 'obligatoire' ? `
          ${sel('Scénario', m.scenario, "trcmSet.bind(null,'scenario')", [['', '—']].concat(Object.entries(TRC.SCENARIOS)))}
          <label class="trcm-champ">Échéance (date et heure, heure de votre appareil)<input type="datetime-local" value="${E(versLocal(m.echeance))}" onchange="trcmSet('echeance',this.value?new Date(this.value).toISOString():'')"></label>
          ${sel('Action programmée à l’échéance', m.action_echeance, "trcmSet.bind(null,'action_echeance')", Object.entries(TRC.ACTIONS))}
          <label class="trcm-champ" style="grid-template-columns:auto 1fr;align-items:center"><input type="checkbox" ${m.fin_au_terme ? 'checked' : ''} onchange="trcmSet('fin_au_terme',this.checked)"> Retirer le message à l’échéance (sinon : jusqu’à la levée par l’administration)</label>
          <p class="trcm-aide">Afficher ce message ne suspend jamais un compte à lui seul. La suspension est une opération distincte : elle n’a lieu que si vous choisissez l’action « Suspendre le compte », à l’échéance, exécutée par le serveur. Elle met le site public hors ligne ; l’abonnement, les paiements et les données ne sont pas touchés.</p>
          ${m.action_echeance === 'suspendre' ? '<p class="trcm-danger-zone">Action à l’échéance : <b>suspension réelle</b> des restaurants destinataires dont le verrouillage n’aura pas été levé.</p>' : ''}` : '<p class="trcm-aide">Le restaurant peut fermer le message ; il ne réapparaît pas après actualisation.</p>'}</div></details>
      <details class="trcm-sec" open><summary>Destinataires</summary><div>${ciblageHtml}</div></details>
      <details class="trcm-sec" open><summary>Dates</summary><div>
        <div class="trcm-choix">${[[false, 'Publication immédiate'], [true, 'Publication programmée']].map(([v, l]) => `<button type="button" aria-pressed="${!!m.programmee === v}" ${publie ? 'disabled' : ''} onclick="trcmSet('programmee',${v})">${l}</button>`).join('')}</div>
        ${m.programmee ? `<label class="trcm-champ">Date de publication<input type="datetime-local" value="${E(versLocal(m.debut))}" onchange="trcmSet('debut',this.value?new Date(this.value).toISOString():'')"></label>` : ''}
        <div class="trcm-2"><label class="trcm-champ">Date de fin (facultative)<input type="datetime-local" value="${E(versLocal(m.fin))}" onchange="trcmSet('fin',this.value?new Date(this.value).toISOString():'')"></label>
        ${sel('Ou durée', '', 'trcmDuree', [['', '—'], ['24', '24 heures'], ['72', '3 jours'], ['168', '7 jours'], ['720', '30 jours']])}</div></div></details>
      <div class="trcm-actions">${publie ? `<button type="button" class="tr-admin-btn tr-admin-btn-gold" onclick="trcmEnregistrer()">Enregistrer les modifications</button><button type="button" class="tr-admin-btn tr-admin-btn-light" onclick="trcmOuvrir('${E(m.id)}')">Retour au suivi</button>`
        : `<button type="button" class="tr-admin-btn tr-admin-btn-light" onclick="trcmEnregistrer()">Enregistrer le brouillon</button><button type="button" class="tr-admin-btn tr-admin-btn-gold" onclick="trcmPublier()">Publier…</button>`}</div>
      </div>
      <div class="trcm-scene"><div class="trcm-scene-barre"><div class="trcm-choix">${Object.entries(APPAREILS).map(([k, [l]]) => `<button type="button" aria-pressed="${S.appareil === k}" onclick="trcmAppareil('${k}')">${l}</button>`).join('')}</div>
        <span class="trcm-aide">${m.mode === 'obligatoire' ? 'Aperçu verrouillé (sans croix), compte à rebours réel.' : 'Aperçu avec croix de fermeture.'} Rendu identique à l’espace gestionnaire.</span></div>
        <div class="trcm-cadre-zone" id="trcmZone"></div></div></div>`;
    ['fond', 'bordure', 'fond2', 'angle', 'couleurTitre', 'couleurTexte', 'couleurBouton', 'couleurBoutonTexte', 'couleurIcone', 'fondIcone', 'tailleTitre', 'tailleTexte', 'align', 'largeur', 'hauteur', 'padding', 'espacement', 'rayon', 'bordureLargeur', 'ombre', 'police', 'voile']
      .forEach(k => { window['trcmSt_' + k] = v => trcmStyle(k, v); });
    dessinerApercu();
    if (!publie) { if (m.ciblage.type === 'selection') chercher(); else compter(); }
  }
  window.trcmIcone = v => { ed().contenu.icone = v || undefined; rafraichir(false); };
  window.trcmAppareil = k => { S.appareil = k; vueEditeur(); };
  window.trcmDuree = h => { if (!h) return; const base = ed().programmee && ed().debut ? new Date(ed().debut) : new Date(); ed().fin = new Date(base.getTime() + Number(h) * 3600000).toISOString(); vueEditeur(); };

  /* Aperçu : cadre à la taille réelle de l'appareil, réduit pour tenir dans la zone (requêtes de conteneur = même rendu). */
  function cadreApercu(zone, m, appareil, largeurMax) {
    const [, w, h] = APPAREILS[appareil], k = Math.min(1, (largeurMax || zone.clientWidth || 800) / w);
    zone.innerHTML = ''; const enveloppe = document.createElement('div'); enveloppe.style.cssText = `width:${w * k}px;height:${h * k}px;position:relative`;
    const c = document.createElement('div'); c.className = 'trcm-cadre'; c.style.cssText = `width:${w}px;height:${h}px;transform:scale(${k});position:absolute;top:0;left:0`;
    c.innerHTML = `<div class="trcm-faux ${w < 700 ? 'etroit' : ''}"><aside><b>Mon restaurant</b><span>Vue d’ensemble</span><span>Commandes</span><span>Menu</span><span>Paramètres</span></aside><main><b style="font-size:20px">Bonjour 👋</b><div class="k"><div></div><div></div><div></div></div><div class="l"></div></main></div>`;
    enveloppe.appendChild(c); zone.appendChild(enveloppe);
    const h2 = TRC.hote(c, false);
    const msg = Object.assign({}, m, {id: m.id || 'apercu', echeance: m.echeance || (m.mode === 'obligatoire' ? new Date(Date.now() + (2 * 86400 + 14 * 3600 + 35 * 60) * 1000).toISOString() : null)});
    TRC.rendre(h2, msg, {apercu: true, verrouillageActif: true, onFermer: (x, g) => { g.style.opacity = '.25'; setTimeout(() => { g.style.opacity = ''; }, 700); }, onLien: () => false, pied: m.mode === 'obligatoire' ? '<button type="button">Se déconnecter</button><span>Message de l’administration TerangaResto</span>' : ''});
    return c;
  }
  window.trcmRedessiner = () => dessinerApercu();
  function dessinerApercu() { const z = document.getElementById('trcmZone'); if (!z || !ed()) return; cadreApercu(z, ed(), S.appareil, Math.max(320, z.clientWidth - 4)); }

  /* ----- ciblage ----- */
  function filtresHtml(f) {
    const coche = (k, v, l) => { const on = (f[k] || []).includes(v); return `<button type="button" aria-pressed="${on}" onclick="trcmFiltreListe('${k}','${E(v)}')">${E(l)}</button>`; };
    const bool = (k, l) => `<button type="button" aria-pressed="${!!f[k]}" onclick="trcmFiltreBool('${k}')">${E(l)}</button>`;
    const r = S.cible || {};
    return `<div class="trcm-champ">Forfait<div class="trcm-choix">${Object.entries(PLANS).map(([v, l]) => coche('plans', v, l)).join('')}</div></div>
      <div class="trcm-champ">Situation<div class="trcm-choix">${bool('actifs', 'Comptes actifs (site en ligne)')}${bool('expires', 'Abonnements expirés / hors ligne')}${bool('privilegies', 'Accès privilégiés')}</div></div>
      <div class="trcm-champ">Statut d’abonnement<div class="trcm-choix">${(r.statuts || Object.keys(ABOS)).map(v => coche('statuts', v, ABOS[v] || v)).join('')}</div></div>
      ${(r.categories || []).length ? `<div class="trcm-champ">Catégorie<div class="trcm-choix">${r.categories.map(v => coche('categories', v, v)).join('')}</div></div>` : '<p class="trcm-aide">Catégories : aucune renseignée pour l’instant.</p>'}`;
  }
  window.trcmCiblageType = t => { const m = ed(); m.ciblage = t === 'tous' ? {type: 'tous'} : t === 'selection' ? {type: 'selection', ids: [...S.selection.keys()]} : {type: 'filtres', filtres: (m.ciblage && m.ciblage.filtres) || {}}; vueEditeur(); };
  window.trcmFiltreListe = (k, v) => { const f = ed().ciblage.filtres = ed().ciblage.filtres || {}; const l = f[k] = f[k] || []; const i = l.indexOf(v); if (i >= 0) l.splice(i, 1); else l.push(v); vueEditeur(); };
  window.trcmFiltreBool = k => { const f = ed().ciblage.filtres = ed().ciblage.filtres || {}; f[k] = !f[k]; if (k === 'actifs' && f.actifs) f.expires = false; if (k === 'expires' && f.expires) f.actifs = false; vueEditeur(); };
  window.trcmChercher = v => { S.recherche = v; clearTimeout(S.cibleT); S.cibleT = setTimeout(chercher, 250); };
  async function chercher() {
    const box = document.getElementById('trcmSel'); if (!box) return;
    try {
      const r = await rpc('tr_comm_restaurants', {p_ciblage: {type: 'tous'}, p_recherche: S.recherche || null, p_limite: 200}); S.cible = r;
      box.innerHTML = r.liste.length ? `<table><thead><tr><th></th><th>Restaurant</th><th>E-mail</th><th>Compte</th><th>Forfait</th><th>Abonnement</th><th>Bénéficiaire</th></tr></thead><tbody>${r.liste.map(x => `<tr>
        <td><input type="checkbox" aria-label="Sélectionner ${E(x.nom)}" ${S.selection.has(x.id) ? 'checked' : ''} onchange='trcmCocher(${J(x.id)},${J(x.nom)},this.checked)'></td><td><b>${E(x.nom)}</b>${x.suspendu ? ' <span class="trcm-badge bad">suspendu</span>' : ''}</td><td>${E(x.email || '—')}</td>
        <td>${x.en_ligne ? '<span class="trcm-badge good">En ligne</span>' : x.publie ? '<span class="trcm-badge warn">Hors ligne</span>' : '<span class="trcm-badge">Non publié</span>'}</td><td>${E(PLANS[x.plan] || x.plan)}</td><td>${E(ABOS[x.abonnement] || x.abonnement || '—')}</td><td>${E(x.beneficiaire)}</td></tr>`).join('')}</tbody></table>` : '<div class="trcm-vide">Aucun restaurant trouvé.</div>';
    } catch (e) { box.innerHTML = `<div class="trcm-vide">${E(e.message)}</div>`; }
    majCompte();
  }
  window.trcmCocher = (id, nom, on) => { if (on) S.selection.set(id, nom); else S.selection.delete(id); ed().ciblage = {type: 'selection', ids: [...S.selection.keys()]}; majCompte(); };
  function majCompte() {
    const el = document.getElementById('trcmCompte'); if (!el) return; const m = ed();
    if (m.ciblage.type === 'selection') { const n = S.selection.size; el.textContent = n ? `${n} restaurant${n > 1 ? 's' : ''} sélectionné${n > 1 ? 's' : ''} : ${[...S.selection.values()].slice(0, 6).join(', ')}${n > 6 ? '…' : ''}` : 'Aucun restaurant sélectionné.'; }
  }
  async function compter() {
    const el = document.getElementById('trcmCompte'); if (!el) return;
    try { const r = await rpc('tr_comm_restaurants', {p_ciblage: ed().ciblage, p_limite: 5}); S.cible = Object.assign({}, S.cible || {}, {statuts: r.statuts, categories: r.categories});
      el.textContent = `${r.total} restaurant${r.total > 1 ? 's' : ''} recevr${r.total > 1 ? 'ont' : 'a'} ce message${r.liste.length ? ' : ' + r.liste.map(x => x.nom).join(', ') + (r.total > r.liste.length ? '…' : '') : ''}.`; }
    catch (e) { el.textContent = e.message; }
  }

  /* ----- enregistrer / publier ----- */
  function charge() {
    const m = ed();
    const d = {nom: m.nom, categorie: m.categorie || '', contenu: m.contenu, position: m.position, format: m.format, mode: m.mode, scenario: m.scenario || '', echeance: m.echeance || '', action_echeance: m.action_echeance || 'aucune',
      fin_au_terme: !!m.fin_au_terme, fin: m.fin || ''};
    if (!m.statut || m.statut === 'brouillon') { d.ciblage = m.ciblage.type === 'selection' ? {type: 'selection', ids: [...S.selection.keys()]} : m.ciblage; d.debut = m.programmee ? (m.debut || '') : ''; }
    return d;
  }
  function verifier() {
    const m = ed(), b = (m.contenu.blocs || []);
    if (!b.some(x => ['titre', 'texte', 'sous_titre'].includes(x.type) && String(x.texte || '').trim())) return 'Ajoutez au moins un titre ou un texte.';
    if (m.mode === 'obligatoire' && m.action_echeance !== 'aucune' && !m.echeance) return 'Choisissez la date et l’heure d’échéance de l’action programmée.';
    if (m.mode === 'obligatoire' && m.echeance && new Date(m.echeance) <= new Date() && (!m.statut || m.statut === 'brouillon')) return 'L’échéance doit être dans le futur.';
    if (m.programmee && !m.debut && (!m.statut || m.statut === 'brouillon')) return 'Choisissez la date de publication programmée.';
    return '';
  }
  window.trcmEnregistrer = async (silencieux) => {
    const err = verifier(); if (err) { notice(err, true); return null; }
    try { const r = await rpc('tr_comm_enregistrer', {p_id: ed().id, p_message: charge()}); Object.assign(ed(), {id: r.id, statut: r.statut, etat: r.etat, nb_destinataires: r.nb_destinataires});
      if (!silencieux) notice(r.statut === 'brouillon' ? 'Brouillon enregistré.' : 'Modifications enregistrées et appliquées aux restaurants destinataires.'); return r; }
    catch (e) { notice(e.message, true); return null; }
  };
  window.trcmPublier = async () => {
    const r = await trcmEnregistrer(true); if (!r) return;
    const m = ed(), tous = m.ciblage.type === 'tous';
    let n = m.ciblage.type === 'selection' ? S.selection.size : null;
    if (n == null) { try { n = (await rpc('tr_comm_restaurants', {p_ciblage: m.ciblage, p_limite: 1})).total; } catch (e) { n = '?'; } }
    if (!n) { notice('Aucun restaurant ne correspond aux destinataires choisis.', true); return; }
    const quand = m.programmee && m.debut ? `le <b>${E(dt(m.debut))}</b>` : '<b>immédiatement</b>';
    const f = modale(`<h3>Publier cette communication ?</h3><p>Elle sera affichée ${quand} dans l’espace gestionnaire de <b>${E(n)} restaurant${n > 1 ? 's' : ''}</b>. La liste des destinataires est figée au moment de la publication.</p>
      ${m.mode === 'obligatoire' ? `<p class="trcm-avert">Message <b>obligatoire</b> : verrouillé, sans croix${m.echeance ? `, échéance le <b>${E(dt(m.echeance))}</b>` : ''}${m.action_echeance !== 'aucune' ? ` — action : <b>${E(TRC.ACTIONS[m.action_echeance])}</b>` : ''}.</p>` : ''}
      ${tous ? '<p class="trcm-danger-zone"><b>Diffusion générale</b> à tous les restaurants. <label style="display:flex;gap:8px;margin-top:8px;align-items:center"><input type="checkbox" data-tous> Je confirme la diffusion à tous les restaurants</label></p>' : ''}
      <footer><button type="button" class="tr-admin-btn tr-admin-btn-light" data-fermer>Annuler</button><button type="button" class="tr-admin-btn tr-admin-btn-gold" data-ok>Publier</button></footer>`);
    f.querySelector('[data-ok]').addEventListener('click', async () => {
      if (tous && !f.querySelector('[data-tous]').checked) { f.querySelector('[data-tous]').focus(); return; }
      try { const p = await rpc('tr_comm_publier', {p_id: ed().id, p_confirmation: tous}); f.remove(); notice(`Communication publiée : ${p.nb_destinataires} restaurant(s) — ${p.etat === 'programme' ? 'programmée' : 'visible maintenant'}.`); S.edit = null; trcmOuvrir(p.id); }
      catch (e) { f.remove(); notice(e.message, true); }
    });
  };
  window.trcmEnregistrerModele = async () => {
    const nom = await demanderTexte('Enregistrer comme modèle', 'Le modèle (apparence, position, format, type de message et textes) sera disponible dans votre bibliothèque personnelle.', 'Enregistrer', 'Nom du modèle');
    if (!nom) return; const m = ed();
    try { await rpc('tr_comm_modele_enregistrer', {p_id: null, p_nom: nom, p_categorie: 'perso', p_description: TRC.POSITIONS[m.position] + ' · ' + TRC.FORMATS[m.format], p_modele: {position: m.position, format: m.format, mode: m.mode, scenario: m.scenario, action_echeance: m.action_echeance, fin_au_terme: m.fin_au_terme, contenu: m.contenu}}); S.modeles = null; notice('Modèle enregistré dans votre bibliothèque.'); }
    catch (e) { notice(e.message, true); }
  };

  /* =================================================================== 3. BIBLIOTHÈQUE */
  async function vueModeles() {
    const perso = S.modeles || (S.modeles = await rpc('tr_comm_modeles_liste', {}));
    const el = contenu(); if (!el || S.vue !== 'modeles') return;
    const cats = [...new Set(TRC.MODELES.map(x => x.categorie))];
    const carte = (x, perso) => `<article class="trcm-modele"><div class="trcm-modele-ap" data-modele-ap="${E(x.id)}"></div><div class="trcm-modele-c"><b>${E(x.nom)}</b><small>${E(x.categorie === 'perso' ? 'Ma bibliothèque' : x.categorie)} · ${E(TRC.POSITIONS[x.message.position] || '')} · ${E(TRC.FORMATS[x.message.format] || '')}${x.message.mode === 'obligatoire' ? ' · <b>obligatoire</b>' : ''}</small><small>${E(x.description || '')}</small></div>
      <div class="trcm-modele-a"><button type="button" class="tr-admin-btn tr-admin-btn-gold" onclick="trcmUtiliser('${E(x.id)}')">Utiliser</button><button type="button" class="tr-admin-btn tr-admin-btn-light" onclick="trcmApercuModele('${E(x.id)}')">Aperçu</button>${perso ? `<button type="button" class="tr-admin-btn tr-admin-btn-light" onclick="trcmSupprimerModele('${E(x.id)}')">Supprimer</button>` : ''}</div></article>`;
    S.tousModeles = TRC.MODELES.concat(perso.map(p => ({id: p.id, nom: p.nom, categorie: 'perso', description: p.description, message: p.modele, perso: true})));
    const filtre = S.catModele || '', visibles = S.tousModeles.filter(x => !filtre || (filtre === 'perso' ? x.perso : x.categorie === filtre));
    el.innerHTML = nav() + `<section class="tr-admin-panel"><div class="trcm-choix" style="margin-bottom:14px" role="group" aria-label="Catégories">${[['', `Tous (${S.tousModeles.length})`], ['perso', `Ma bibliothèque (${perso.length})`]].concat(cats.map(c => [c, c])).map(([v, l]) => `<button type="button" aria-pressed="${filtre === v}" onclick="trcmCatModele(${J(v)})">${E(l)}</button>`).join('')}</div>
      ${visibles.length ? `<div class="trcm-modeles">${visibles.map(x => carte(x, !!x.perso)).join('')}</div>` : '<p class="trcm-aide">Aucun modèle personnel pour l’instant : depuis l’éditeur, « Enregistrer comme modèle ».</p>'}</section>`;
    el.querySelectorAll('[data-modele-ap]').forEach(z => { const x = S.tousModeles.find(y => y.id === z.dataset.modeleAp); if (x) { const c = cadreApercu(z, Object.assign({id: x.id}, x.message), 'ordinateur', z.clientWidth || 260); c.style.pointerEvents = 'none'; } });
  }
  window.trcmCatModele = v => { S.catModele = v; afficher(); };
  window.trcmUtiliser = id => { const x = (S.tousModeles || TRC.MODELES).find(y => y.id === id); if (!x) return; S.edit = nouveauMessage(x.message); S.edit.nom = x.nom; S.edit.categorie = x.categorie === 'perso' ? '' : x.categorie; S.selection = new Map(); S.vue = 'creer'; afficher(); };
  window.trcmApercuModele = id => { const x = (S.tousModeles || TRC.MODELES).find(y => y.id === id); if (!x) return;
    const f = modale(`<h3>${E(x.nom)}</h3><div class="trcm-choix" style="margin-bottom:8px">${Object.entries(APPAREILS).map(([k, [l]]) => `<button type="button" data-app="${k}" aria-pressed="${k === 'ordinateur'}">${l}</button>`).join('')}</div><div class="trcm-cadre-zone" data-z style="background:#f3f5f9;border-radius:12px;padding:8px"></div><footer><button type="button" class="tr-admin-btn tr-admin-btn-light" data-fermer>Fermer</button><button type="button" class="tr-admin-btn tr-admin-btn-gold" data-u>Utiliser ce modèle</button></footer>`);
    f.querySelector('.trcm-modal').style.maxWidth = '980px';
    const z = f.querySelector('[data-z]'), go = k => { cadreApercu(z, Object.assign({id: x.id}, x.message), k, Math.min(900, window.innerWidth - 80)); f.querySelectorAll('[data-app]').forEach(b => b.setAttribute('aria-pressed', b.dataset.app === k)); };
    f.querySelectorAll('[data-app]').forEach(b => b.addEventListener('click', () => go(b.dataset.app))); f.querySelector('[data-u]').addEventListener('click', () => { f.remove(); trcmUtiliser(id); }); go('ordinateur'); };
  window.trcmSupprimerModele = async id => { if (!await confirmer('Supprimer ce modèle ?', 'Le modèle sera retiré de votre bibliothèque. Les communications déjà créées ne sont pas modifiées.', 'Supprimer', true)) return;
    try { await rpc('tr_comm_modele_supprimer', {p_id: id}); S.modeles = null; afficher(); } catch (e) { notice(e.message, true); } };

  /* =================================================================== 4. MESSAGES PUBLIÉS */
  async function vuePublies() {
    const l = await rpc('tr_comm_liste', {p_filtre: S.filtre});
    const el = contenu(); if (!el || S.vue !== 'publies') return;
    el.innerHTML = nav() + `<section class="tr-admin-panel"><div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:12px">
      <input class="tr-admin-input" style="flex:1;min-width:200px;padding:9px 11px;border:1px solid #dfe5ee;border-radius:10px" placeholder="Rechercher une communication" value="${E(S.filtre.recherche)}" onchange="trcmFiltre('recherche',this.value)">
      <select onchange="trcmFiltre('etat',this.value)" style="padding:9px;border:1px solid #dfe5ee;border-radius:10px"><option value="">Tous les états</option>${Object.entries(ETATS).map(([k, [l]]) => `<option value="${k}" ${S.filtre.etat === k ? 'selected' : ''}>${l}</option>`).join('')}</select>
      <select onchange="trcmFiltre('mode',this.value)" style="padding:9px;border:1px solid #dfe5ee;border-radius:10px"><option value="">Normaux et obligatoires</option><option value="normal" ${S.filtre.mode === 'normal' ? 'selected' : ''}>Normaux</option><option value="obligatoire" ${S.filtre.mode === 'obligatoire' ? 'selected' : ''}>Obligatoires</option></select>
      <button type="button" class="tr-admin-btn tr-admin-btn-gold" onclick="trcmNouveau()">+ Créer</button></div>
      ${l.length ? `<div class="tr-admin-table-wrap"><table class="trcm-table"><thead><tr><th>Communication</th><th>État</th><th>Type</th><th>Position</th><th>Destinataires</th><th>Affichés</th><th>Fermés</th><th>Verrous</th><th>Publication</th><th></th></tr></thead><tbody>${l.map(m => `<tr>
        <td><a href="#" onclick="trcmOuvrir('${E(m.id)}');return false"><b>${E(m.nom)}</b></a></td><td>${badgeEtat(m.etat)}</td><td>${m.mode === 'obligatoire' ? '<span class="trcm-badge lock">🔒 Obligatoire</span>' : 'Normal'}</td>
        <td>${E(TRC.POSITIONS[m.position] || m.position)}</td><td>${E(m.nb_destinataires || '—')}</td><td>${E(m.affiches)}</td><td>${E(m.fermes)}</td><td>${E(m.verrous_actifs || '—')}</td><td>${E(dt(m.debut))}</td>
        <td style="white-space:nowrap">${actionsHtml(m)}</td></tr>`).join('')}</tbody></table></div>` : '<div class="trcm-vide">Aucune communication. Créez-en une ou partez d’un modèle.</div>'}</section>`;
  }
  function actionsHtml(m) {
    const b = (t, f, cls) => `<button type="button" class="tr-admin-btn ${cls || 'tr-admin-btn-light'}" style="padding:5px 9px;font-size:12px" onclick="${f}">${t}</button>`;
    return [b('Ouvrir', `trcmOuvrir('${E(m.id)}')`), m.statut !== 'archive' ? b('Modifier', `trcmModifier('${E(m.id)}')`) : '',
      m.statut === 'publie' ? b('Désactiver', `trcmEtat('${E(m.id)}','desactiver')`, 'trcm-danger') : '', m.statut === 'desactive' ? b('Réactiver', `trcmEtat('${E(m.id)}','reactiver')`) : '',
      ['desactive', 'brouillon'].includes(m.statut) ? b('Archiver', `trcmEtat('${E(m.id)}','archiver')`) : '', b('Dupliquer', `trcmDupliquer('${E(m.id)}')`)].join(' ');
  }
  window.trcmFiltre = (k, v) => { S.filtre[k] = v; afficher(); };
  window.trcmEtat = async (id, a) => {
    const t = {desactiver: ['Désactiver cette communication ?', 'Elle disparaît immédiatement des espaces gestionnaires (verrouillages compris). Vous pourrez la réactiver.', 'Désactiver'], reactiver: ['Réactiver cette communication ?', 'Elle réapparaît pour ses destinataires d’origine (sauf ceux qui l’avaient fermée).', 'Réactiver'], archiver: ['Archiver cette communication ?', 'Elle ne pourra plus être publiée ; son historique est conservé.', 'Archiver']}[a];
    const motif = a === 'desactiver' ? await demanderTexte(t[0], t[1] + ' Motif (facultatif, enregistré dans l’historique) :', t[2]) : (await confirmer(t[0], t[1], t[2], a === 'archiver')) ? '' : null;
    if (motif == null) return;
    try { await rpc('tr_comm_changer_etat', {p_id: id, p_action: a, p_motif: motif}); notice({desactiver: 'Communication désactivée : retirée des espaces gestionnaires.', reactiver: 'Communication réactivée.', archiver: 'Communication archivée.'}[a]); afficher(); }
    catch (e) { notice(e.message, true); }
  };
  window.trcmDupliquer = async id => { try { const n = await rpc('tr_comm_dupliquer', {p_id: id}); notice('Copie créée (brouillon).'); trcmModifier(n.id); } catch (e) { notice(e.message, true); } };
  window.trcmModifier = async id => {
    try { const m = await rpc('tr_comm_lire', {p_id: id}); S.edit = Object.assign(nouveauMessage(), m, {programmee: m.statut === 'brouillon' && !!m.debut});
      S.selection = new Map(); if (m.ciblage && m.ciblage.type === 'selection') { const r = await rpc('tr_comm_restaurants', {p_ciblage: m.ciblage, p_limite: 1000}); r.liste.forEach(x => S.selection.set(x.id, x.nom)); }
      S.vue = 'creer'; afficher(); } catch (e) { notice(e.message, true); }
  };
  window.trcmOuvrir = id => { S.ficheId = id; S.vue = 'fiche'; afficher(); };

  async function vueFiche() {
    const m = S.fiche = await rpc('tr_comm_lire', {p_id: S.ficheId});
    const el = contenu(); if (!el || S.vue !== 'fiche') return;
    const d = m.destinataires || [], aff = d.filter(x => x.affiche).length, fer = d.filter(x => x.ferme).length, ver = m.mode === 'obligatoire' ? d.filter(x => !x.verrou_leve_le).length : 0;
    el.innerHTML = nav() + `<div style="display:flex;flex-wrap:wrap;gap:12px;justify-content:space-between;align-items:flex-start;margin-bottom:14px"><div><h3 style="margin:0;font-size:22px">${E(m.nom)}</h3><p class="tr-admin-muted" style="margin:4px 0 0">${badgeEtat(m.etat)} · ${m.mode === 'obligatoire' ? '🔒 Obligatoire' : 'Normal'} · ${E(TRC.POSITIONS[m.position])} · ${E(TRC.FORMATS[m.format])} · publiée ${E(dt(m.publie_le))}${m.fin ? ' · fin ' + E(dt(m.fin)) : ''}</p></div><div style="display:flex;gap:6px;flex-wrap:wrap">${actionsHtml(m)}${m.mode === 'obligatoire' && ver ? `<button type="button" class="tr-admin-btn tr-admin-btn-light" style="padding:5px 9px;font-size:12px" onclick="trcmLever(null)">Lever tous les verrouillages</button>` : ''}</div></div>
      <div class="trcm-cards">${stat('Destinataires', d.length, 'Figés à la publication', 'blue')}${stat('Affiché', aff, 'Restaurants ayant vu le message', 'success')}${stat('Vues totales', d.reduce((a, x) => a + (x.nb || 0), 0), 'Nombre d’affichages', 'neutral')}${stat('Consultés', d.filter(x => x.consulte).length, 'Bouton ou lien utilisé', 'teal')}${stat('Fermés', fer, 'Croix cliquée', 'neutral')}${m.mode === 'obligatoire' ? stat('Verrous actifs', ver, m.echeance ? 'Échéance : ' + dt(m.echeance) : 'Levée manuelle', 'warning') : ''}</div>
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(360px,1fr));gap:16px">
      <section class="tr-admin-panel"><h2 style="font-size:16px">Aperçu</h2><div class="trcm-cadre-zone" id="trcmFicheAp"></div></section>
      <section class="tr-admin-panel"><h2 style="font-size:16px">Destinataires (${d.length})</h2><div class="trcm-sel" style="max-height:420px"><table><thead><tr><th>Restaurant</th><th>Affiché</th><th>Fermé</th>${m.mode === 'obligatoire' ? '<th>Verrou</th><th></th>' : ''}</tr></thead><tbody>${d.map(x => `<tr><td>${E(x.nom)}${x.suspendu ? ' <span class="trcm-badge bad">suspendu</span>' : ''}</td><td>${x.affiche ? E(dt(x.affiche)) : '—'}</td><td>${x.ferme ? E(dt(x.ferme)) : '—'}</td>
        ${m.mode === 'obligatoire' ? `<td>${x.verrou_leve_le ? 'Levé ' + E(dt(x.verrou_leve_le)) : '<span class="trcm-badge lock">Actif</span>'}</td><td>${x.verrou_leve_le ? '' : `<button type="button" class="trcm-mini" onclick='trcmLever(${J(x.restaurant_id)})'>Lever</button>`}${x.suspendu ? ` <button type="button" class="trcm-mini" onclick='trcmReactiver(${J(x.restaurant_id)},${J(x.nom)})'>Réactiver</button>` : ''}</td>` : ''}</tr>`).join('')}</tbody></table></div></section></div>
      <section class="tr-admin-panel" style="margin-top:16px"><h2 style="font-size:16px">Historique de cette communication</h2>${journalHtml(m.journal || [])}</section>`;
    const z = document.getElementById('trcmFicheAp'); if (z) cadreApercu(z, m, 'ordinateur', Math.max(300, z.clientWidth - 4));
  }
  window.trcmLever = async rid => {
    const motif = await demanderTexte(rid ? 'Lever le verrouillage' : 'Lever tous les verrouillages', `${rid ? 'Le message obligatoire disparaît pour ce restaurant.' : 'Le message obligatoire disparaît pour tous les restaurants encore verrouillés.'} L’action programmée ne s’appliquera plus aux restaurants libérés. Motif (enregistré) :`, 'Lever le verrouillage', 'Ex. : situation régularisée');
    if (motif == null) return;
    try { const r = await rpc('tr_comm_lever_verrou', {p_id: S.ficheId, p_restaurant: rid, p_motif: motif}); notice(`Verrouillage levé (${r.leves} restaurant(s)).`); afficher(); } catch (e) { notice(e.message, true); }
  };
  function journalHtml(l) {
    return l.length ? `<div class="tr-admin-table-wrap"><table class="trcm-table"><thead><tr><th>Date</th><th>Opération</th><th>Communication</th><th>Restaurant</th><th>Par</th><th>Détails</th></tr></thead><tbody>${l.map(j => `<tr><td style="white-space:nowrap">${E(dt(j.le))}</td><td><b>${E(ACTIONS_JOURNAL[j.action] || j.action)}</b></td><td>${E(j.message_nom || '')}</td><td>${E(j.restaurant_nom || '')}</td><td>${E(j.admin_email || (j.admin_id ? 'compte ' + String(j.admin_id).slice(0, 8) : 'serveur'))}</td><td class="trcm-aide" style="max-width:340px;word-break:break-word">${E(detailsJournal(j))}</td></tr>`).join('')}</tbody></table></div>` : '<div class="trcm-vide">Aucune opération enregistrée.</div>';
  }
  function detailsJournal(j) { const d = j.details || {}; const p = [];
    if (d.destinataires != null) p.push(`${d.destinataires} destinataire(s)`); if (d.champs && d.champs.length) p.push('modifié : ' + d.champs.join(', ')); if (d.motif) p.push('motif : ' + d.motif);
    if (d.action) p.push('action : ' + (TRC.ACTIONS[d.action] || d.action)); if (d.restaurants != null && typeof d.restaurants === 'number') p.push(`${d.restaurants} restaurant(s)`); if (d.echeance) p.push('échéance : ' + dt(d.echeance));
    if (d.verrous_en_cours != null) p.push(`${d.verrous_en_cours} verrouillage(s) en cours conservés`); if (d.nom && !p.length) p.push(d.nom); return p.join(' · '); }

  /* =================================================================== 5. DESTINATAIRES */
  async function vueDestinataires() {
    const r = await rpc('tr_comm_restaurants', {p_ciblage: S.dest.ciblage, p_recherche: S.dest.recherche || null, p_limite: 500}); S.cible = r;
    const el = contenu(); if (!el || S.vue !== 'destinataires') return;
    const f = S.dest.ciblage.filtres || {};
    const pil = (k, v, l) => `<button type="button" aria-pressed="${(f[k] || []).includes(v)}" onclick="trcmDestListe('${k}','${E(v)}')">${E(l)}</button>`, bo = (k, l) => `<button type="button" aria-pressed="${!!f[k]}" onclick="trcmDestBool('${k}')">${E(l)}</button>`;
    el.innerHTML = nav() + `<section class="tr-admin-panel"><p class="tr-admin-muted" style="margin:0 0 10px">Tous les comptes restaurants, avec les critères de ciblage disponibles dans l’éditeur. Les destinataires d’une communication sont figés à sa publication.</p>
      <div style="display:grid;gap:8px;margin-bottom:12px"><input placeholder="Rechercher (nom, e-mail, identifiant)" value="${E(S.dest.recherche)}" onchange="trcmDestRecherche(this.value)" style="padding:9px 11px;border:1px solid #dfe5ee;border-radius:10px">
      <div class="trcm-choix">${Object.entries(PLANS).map(([v, l]) => pil('plans', v, l)).join('')}${bo('actifs', 'Comptes actifs')}${bo('expires', 'Expirés / hors ligne')}${bo('privilegies', 'Accès privilégiés')}${(r.statuts || []).map(v => pil('statuts', v, ABOS[v] || v)).join('')}${(r.categories || []).map(v => pil('categories', v, v)).join('')}</div></div>
      <div class="trcm-compte" style="margin-bottom:10px">${r.total} restaurant(s) correspondent${S.dest.recherche ? ` · ${r.trouves} affiché(s) pour « ${E(S.dest.recherche)} »` : ''}.</div>
      <div class="tr-admin-table-wrap"><table class="trcm-table"><thead><tr><th>Restaurant</th><th>E-mail</th><th>Compte</th><th>Forfait</th><th>Abonnement</th><th>Bénéficiaire</th><th>Catégorie</th><th></th></tr></thead><tbody>${r.liste.map(x => `<tr><td><b>${E(x.nom)}</b></td><td>${E(x.email || '—')}</td>
        <td>${x.suspendu ? '<span class="trcm-badge bad">Suspendu</span>' : x.en_ligne ? '<span class="trcm-badge good">En ligne</span>' : x.publie ? '<span class="trcm-badge warn">Hors ligne</span>' : '<span class="trcm-badge">Non publié</span>'}</td>
        <td>${E(PLANS[x.plan] || x.plan)}</td><td>${E(ABOS[x.abonnement] || x.abonnement || '—')}</td><td>${E(x.beneficiaire)}</td><td>${E(x.categorie || '—')}</td>
        <td style="white-space:nowrap"><button type="button" class="trcm-mini" onclick='trcmEcrireA(${J(x.id)},${J(x.nom)})'>Écrire</button>${x.suspendu ? ` <button type="button" class="trcm-mini" onclick='trcmReactiver(${J(x.id)},${J(x.nom)})'>Réactiver</button>` : ''}</td></tr>`).join('') || '<tr><td colspan="8" class="trcm-vide">Aucun restaurant.</td></tr>'}</tbody></table></div></section>`;
  }
  const destFiltres = () => { if (S.dest.ciblage.type !== 'filtres') S.dest.ciblage = {type: 'filtres', filtres: {}}; return S.dest.ciblage.filtres; };
  window.trcmDestListe = (k, v) => { const f = destFiltres(), l = f[k] = f[k] || [], i = l.indexOf(v); if (i >= 0) l.splice(i, 1); else l.push(v); afficher(); };
  window.trcmDestBool = k => { const f = destFiltres(); f[k] = !f[k]; if (k === 'actifs' && f.actifs) f.expires = false; if (k === 'expires' && f.expires) f.actifs = false; afficher(); };
  window.trcmDestRecherche = v => { S.dest.recherche = v; afficher(); };
  window.trcmEcrireA = (id, nom) => { S.edit = nouveauMessage(); S.selection = new Map([[id, nom]]); S.edit.ciblage = {type: 'selection', ids: [id]}; S.vue = 'creer'; afficher(); };

  /* =================================================================== 6. STATISTIQUES */
  async function vueStats() {
    const du = S.periode === 'tout' ? null : new Date(Date.now() - Number(S.periode) * 86400000).toISOString();
    const [t, l] = await Promise.all([rpc('tr_comm_tableau', {p_du: du, p_au: null, p_message: S.statMsg || null}), rpc('tr_comm_liste', {p_filtre: {}})]);
    const el = contenu(); if (!el || S.vue !== 'stats') return;
    el.innerHTML = nav() + `<section class="tr-admin-panel" style="margin-bottom:16px"><div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center">
      <div class="trcm-choix">${[['7', '7 jours'], ['30', '30 jours'], ['90', '90 jours'], ['tout', 'Depuis le début']].map(([v, lb]) => `<button type="button" aria-pressed="${S.periode === v}" onclick="trcmPeriode('${v}')">${lb}</button>`).join('')}</div>
      <select onchange="trcmStatMsg(this.value)" style="padding:9px;border:1px solid #dfe5ee;border-radius:10px;min-width:240px"><option value="">Toutes les communications</option>${l.map(m => `<option value="${E(m.id)}" ${S.statMsg === m.id ? 'selected' : ''}>${E(m.nom)}</option>`).join('')}</select></div>
      <p class="trcm-aide" style="margin-top:8px">« Publiée » ≠ « affichée » ≠ « consultée » : un message est compté affiché quand il est réellement apparu à l’écran d’un restaurant, consulté quand un bouton ou un lien a été utilisé.</p></section>
      <div class="trcm-cards">${stat('Communications créées', t.creees, 'Sur la période', 'blue')}${stat('Messages publiés', t.publiees, 'Sur la période', 'teal')}${stat('Messages actifs', t.actives, 'Maintenant', 'success')}${stat('Restaurants ciblés', t.restaurants_cibles, 'Distincts, sur la période', 'premium')}
      ${stat('Messages affichés', t.affiches, 'Premier affichage par restaurant', 'success')}${stat('Vues totales', t.vues, 'Tous les affichages', 'neutral')}${stat('Consultations', t.consultations, 'Bouton ou lien utilisé', 'teal')}${stat('Fermetures', t.fermetures, 'Croix cliquée', 'neutral')}
      ${stat('Messages obligatoires', t.obligatoires, 'Publiés', 'warning')}${stat('Verrouillages actifs', t.verrous_actifs, 'Maintenant', 'warning')}${stat('Communications expirées', t.expirees, 'Date de fin dépassée', 'neutral')}${stat('Suspensions actives', t.suspensions_actives, 'Maintenant', 'warning')}</div>
      <section class="tr-admin-panel"><h2 style="font-size:16px">Par communication</h2><div class="tr-admin-table-wrap"><table class="trcm-table"><thead><tr><th>Communication</th><th>État</th><th>Destinataires</th><th>Affichés</th><th>Taux</th><th>Consultés</th><th>Fermés</th></tr></thead><tbody>${l.filter(m => m.statut !== 'brouillon').map(m => `<tr><td>${E(m.nom)}</td><td>${badgeEtat(m.etat)}</td><td>${E(m.nb_destinataires)}</td><td>${E(m.affiches)}</td><td>${m.nb_destinataires ? Math.round(m.affiches * 100 / m.nb_destinataires) + ' %' : '—'}</td><td>${E(m.consultes)}</td><td>${E(m.fermes)}</td></tr>`).join('') || '<tr><td colspan="7" class="trcm-vide">Aucune communication publiée.</td></tr>'}</tbody></table></div></section>`;
  }
  window.trcmPeriode = v => { S.periode = v; afficher(); };
  window.trcmStatMsg = v => { S.statMsg = v; afficher(); };

  /* =================================================================== 7. HISTORIQUE */
  async function vueHistorique() {
    const f = S.histFiltre, du = f.periode === 'tout' ? '' : new Date(Date.now() - Number(f.periode) * 86400000).toISOString();
    const l = await rpc('tr_comm_historique', {p_filtre: {action: f.action, du, limite: 500}});
    const el = contenu(); if (!el || S.vue !== 'historique') return;
    el.innerHTML = nav() + `<section class="tr-admin-panel"><div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:12px">
      <select onchange="trcmHist('action',this.value)" style="padding:9px;border:1px solid #dfe5ee;border-radius:10px"><option value="">Toutes les opérations</option>${Object.entries(ACTIONS_JOURNAL).map(([k, v]) => `<option value="${k}" ${f.action === k ? 'selected' : ''}>${E(v)}</option>`).join('')}</select>
      <div class="trcm-choix">${[['7', '7 jours'], ['30', '30 jours'], ['90', '90 jours'], ['tout', 'Tout']].map(([v, lb]) => `<button type="button" aria-pressed="${f.periode === v}" onclick="trcmHist('periode','${v}')">${lb}</button>`).join('')}</div></div>${journalHtml(l)}</section>`;
  }
  window.trcmHist = (k, v) => { S.histFiltre[k] = v; afficher(); };

  /* =================================================================== 8. CONFIGURATION */
  async function vueConfig() {
    const c = await rpc('tr_comm_config_lire', {});
    const el = contenu(); if (!el || S.vue !== 'config') return;
    el.innerHTML = nav() + `<section class="tr-admin-panel" style="margin-bottom:16px"><h2 style="font-size:16px;margin-bottom:10px">Verrouillage des messages obligatoires</h2>
      <div class="trcm-etat ${c.verrouillage_actif ? 'on' : 'off'}">${c.verrouillage_actif ? '🔒 ACTIVÉ' : '🔓 DÉSACTIVÉ'}<span style="font-weight:500;font-size:13px">${c.maj_par_email ? `Dernière modification par ${E(c.maj_par_email)} le ${E(dt(c.maj_le))}` : 'Réglage d’origine (activé par défaut)'}</span></div>
      <p class="tr-admin-muted" style="margin:12px 0">${c.verrouillage_actif ? 'Les messages obligatoires recouvrent l’espace gestionnaire, sans croix, jusqu’à la levée du verrouillage ou l’échéance.' : 'Les messages obligatoires restent affichés mais ne bloquent plus l’espace gestionnaire. Les messages, historiques et échéances sont conservés ; les actions programmées (suspension, réactivation) restent exécutées à leur échéance.'}</p>
      ${c.verrouillage_actif ? `<div class="trcm-danger-zone"><b>Désactiver le mécanisme</b><br>Pour éviter toute désactivation accidentelle, saisissez exactement <b>DÉSACTIVER LE VERROUILLAGE</b>.
        <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:10px"><input id="trcmPhrase" autocomplete="off" placeholder="DÉSACTIVER LE VERROUILLAGE" style="flex:1;min-width:240px;padding:9px 11px;border:1px solid #e2a3a9;border-radius:10px"><button type="button" class="tr-admin-btn trcm-danger" onclick="trcmConfig(false)">Désactiver</button></div></div>`
        : `<button type="button" class="tr-admin-btn tr-admin-btn-gold" onclick="trcmConfig(true)">Réactiver le verrouillage</button>`}</section>
      <section class="tr-admin-panel"><h2 style="font-size:16px">Historique de la configuration</h2>${journalHtml(c.historique || [])}</section>`;
  }
  window.trcmConfig = async on => {
    if (on) { if (!await confirmer('Réactiver le verrouillage ?', 'Les messages obligatoires en cours recouvriront de nouveau les espaces gestionnaires concernés.', 'Réactiver')) return; }
    else { const p = (document.getElementById('trcmPhrase') || {}).value || ''; if (p.trim() !== 'DÉSACTIVER LE VERROUILLAGE') { notice('Saisissez exactement « DÉSACTIVER LE VERROUILLAGE ».', true); return; }
      if (!await confirmer('Désactiver le verrouillage ?', 'Les messages obligatoires ne bloqueront plus les espaces gestionnaires. Rien n’est supprimé.', 'Désactiver', true)) return; }
    try { await rpc('tr_comm_config_maj', {p_verrouillage: on, p_confirmation: on ? null : 'DÉSACTIVER LE VERROUILLAGE'}); notice(on ? 'Verrouillage réactivé.' : 'Verrouillage désactivé.'); afficher(); } catch (e) { notice(e.message, true); }
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', installer); else installer();
  setTimeout(installer, 0); setTimeout(installer, 1500);
})();
