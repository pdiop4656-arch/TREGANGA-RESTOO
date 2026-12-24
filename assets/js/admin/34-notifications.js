/* ============================================================
   NOTIFICATIONS (administration) — suivi des e-mails réellement envoyés par Resend
   et modèle graphique commun des e-mails automatiques.
   Serveur : migration 20261224_notifications_resend (tr_notif_tableau, _liste, _message, _automatismes,
   _bibliotheque, _apercu, _appliquer, _modeles_auth, _marquer_auth) + fonction tr-notifications
   (webhook signé, synchronisation, détail, envoi de test, état). Chaque appel est revérifié côté serveur.
   Aucune clé Resend dans le navigateur. Mail collectif (Gmail API) n'est pas concerné.
   ============================================================ */
(function () {
  'use strict';
  const S = window.trNotif = {vue: 'apercu', periode: 'mois', du: '', au: '', page: 1, taille: 25,
    f: {recherche: '', type: '', statut: '', origine: '', groupe: '', periode: 'tout', du: '', au: ''},
    tableau: null, liste: null, fiche: null, biblio: null, choix: null, largeur: 'bureau', typeApercu: 'rappel_abonnement', etat: null, minuteur: null, apercuMinuteur: null};
  const E = v => (typeof trAdminEscape === 'function' ? trAdminEscape(v) : String(v == null ? '' : v).replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c])));
  const TYPES = {otp: 'Code OTP', verification: 'Vérification', securite: 'Sécurité du compte', rappel_abonnement: 'Rappel d’abonnement', rappel_expiration: 'Rappel d’expiration',
    notification: 'Notification', alerte: 'Alerte interne', test: 'Test', autre: 'Autre'};
  const STATUTS = {accepte: ['Accepté par Resend', 'blue'], en_attente: ['En attente', 'warn'], envoye: ['Envoyé (non confirmé)', 'blue'], livre: ['Livré', 'good'], ouvert: ['Ouvert', 'good'],
    clique: ['Cliqué', 'good'], echec: ['Échec', 'bad'], rejete: ['Rejeté', 'bad'], rebond: ['Rebond', 'bad'], plainte: ['Signalé comme spam', 'bad'], annule: ['Annulé', '']};
  const ORIGINES = {'supabase-auth': 'Supabase Auth (connexion et sécurité)', 'clever-subscription-reminders': 'Rappels d’abonnement automatiques', 'send-order-email': 'E-mail de nouvelle commande',
    'rapid-processor': 'Vérification de l’e-mail des commandes', 'admin-gmail-surveillance': 'Surveillance de Mail collectif', 'tr-notifications': 'Envoi de test (Notifications)', tests: 'Tests', inconnue: 'Origine non identifiée'};
  const EVENEMENTS = {sent: 'Envoyé au serveur du destinataire', delivered: 'Livré', delivery_delayed: 'Livraison retardée', opened: 'Ouvert', clicked: 'Lien cliqué', bounced: 'Rebond',
    complained: 'Signalé comme spam', failed: 'Échec', suppressed: 'Rejeté (adresse bloquée)', queued: 'En file d’attente', scheduled: 'Programmé', canceled: 'Annulé'};
  const PERIODES = [['aujourdhui', 'Aujourd’hui'], ['hier', 'Hier'], ['semaine', 'Cette semaine'], ['semaine_derniere', 'Semaine dernière'], ['mois', 'Ce mois'], ['mois_dernier', 'Mois dernier'], ['annee', 'Cette année'], ['perso', 'Personnalisée']];
  const POLICES = [['arial', 'Arial'], ['helvetica', 'Helvetica'], ['verdana', 'Verdana'], ['trebuchet', 'Trebuchet MS'], ['georgia', 'Georgia'], ['tahoma', 'Tahoma']];
  const TYPES_APERCU = [['rappel_abonnement', 'Rappel d’abonnement'], ['rappel_expiration', 'Rappel d’expiration'], ['otp', 'Code OTP'], ['verification', 'Vérification'], ['securite', 'Sécurité du compte'], ['notification', 'Nouvelle commande']];

  async function rpc(nom, args) {
    const {data, error} = await supabaseClient.rpc(nom, args || {});
    if (error) {
      const brut = String(error.message || 'Erreur serveur.');
      throw new Error(/Could not find the function|does not exist|schema cache/i.test(brut) ? 'Fonctions serveur absentes : la migration « Notifications » n’est pas installée.' : brut);
    }
    return data;
  }
  async function fonction(corps) {
    const {data, error} = await supabaseClient.functions.invoke('tr-notifications', {body: corps});
    if (error) {
      let msg = error.message || 'Fonction serveur indisponible.';
      try { const j = await error.context.json(); if (j && j.error) msg = j.error; } catch (_e) { /* message générique */ }
      throw new Error(msg);
    }
    if (data && data.error) throw new Error(data.error);
    return data;
  }
  const notice = (m, err) => { if (typeof toast === 'function') toast(m, !!err); };
  const nb = v => new Intl.NumberFormat('fr-SN').format(Number(v) || 0);
  const pct = v => (v == null ? '—' : String(v).replace('.', ',') + ' %');
  const moment = v => (v ? new Intl.DateTimeFormat('fr-FR', {timeZone: 'Africa/Dakar', day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit'}).format(new Date(v)) : '—');
  const jourCourt = v => (v ? new Intl.DateTimeFormat('fr-FR', {timeZone: 'UTC', day: '2-digit', month: 'short'}).format(new Date(v + 'T12:00:00Z')) : '');
  const chip = st => { const s = STATUTS[st] || [st || '—', '']; return `<span class="tr-admin-chip ${s[1]}">${E(s[0])}</span>`; };
  const typeChip = t => `<span class="trn-type trn-type-${E(t)}">${E(TYPES[t] || t)}</span>`;
  const idCourt = id => `<code class="trn-id" title="${E(id)}">${E(String(id || '').slice(0, 8))}…</code>`;
  const contenu = () => document.getElementById('trAdminContent');

  function styles() {
    if (document.getElementById('trNotifStyles')) return;
    const s = document.createElement('style'); s.id = 'trNotifStyles';
    s.textContent = `
    .trn-nav{display:flex;flex-wrap:wrap;gap:6px;margin:0 0 16px;padding:5px;border:1px solid var(--tr-admin-border,#e4eaf2);border-radius:14px;background:#fff;width:max-content;max-width:100%}
    .trn-nav button{border:0;background:transparent;border-radius:10px;padding:9px 14px;font:inherit;font-size:13px;font-weight:700;color:#475369;cursor:pointer}
    .trn-nav button[aria-current=page]{background:var(--tr-admin-navy,#111827);color:#fff}
    .trn-periodes{display:flex;flex-wrap:wrap;gap:6px;align-items:center;margin-bottom:14px}
    .trn-periodes button{border:1px solid #dfe5ee;background:#fff;border-radius:999px;padding:7px 12px;font:inherit;font-size:12.5px;font-weight:700;color:#475369;cursor:pointer}
    .trn-periodes button[aria-pressed=true]{background:#111827;color:#fff;border-color:#111827}
    .trn-periodes input{border:1px solid #dfe5ee;border-radius:10px;padding:6px 8px;font:inherit;font-size:12.5px}
    .trn-cards{display:grid;grid-template-columns:repeat(auto-fill,minmax(185px,1fr));gap:12px;margin-bottom:16px}
    .trn-card{all:unset;display:block;cursor:pointer;border-radius:16px}.trn-card:focus-visible{outline:3px solid #356ae6;outline-offset:2px}
    .trn-card .tr-admin-stat{height:100%;box-sizing:border-box;transition:transform .12s,box-shadow .12s}.trn-card:hover .tr-admin-stat{transform:translateY(-2px);box-shadow:0 10px 24px rgba(15,23,42,.08)}
    .trn-voir{margin-top:8px;font-size:11.5px;font-weight:700;color:#356ae6}
    .trn-titre-bloc{font-size:12px;font-weight:800;letter-spacing:.06em;text-transform:uppercase;color:#6b778b;margin:6px 0 10px}
    .trn-grille2{display:grid;grid-template-columns:minmax(0,1.4fr) minmax(0,1fr);gap:16px}@media(max-width:980px){.trn-grille2{grid-template-columns:1fr}}
    .trn-barres{display:flex;gap:3px;align-items:flex-end;height:150px;padding-top:6px;overflow-x:auto}
    .trn-barre{flex:1 0 14px;display:flex;flex-direction:column;justify-content:flex-end;align-items:center;gap:4px;height:100%;font-size:10px;color:#6b778b;min-width:14px}
    .trn-barre i{display:block;width:100%;max-width:30px;border-radius:6px 6px 2px 2px;background:linear-gradient(180deg,#356ae6,#5b3fa3);min-height:2px}
    .trn-barre i.p{background:#c23b45;border-radius:0 0 2px 2px}.trn-barre i.h{border-radius:6px 6px 0 0}
    .trn-derniers td{white-space:normal}.trn-derniers td:first-child{white-space:nowrap}
    .trn-filtres{display:grid;grid-template-columns:2fr repeat(4,1fr);gap:8px;margin-bottom:12px}@media(max-width:900px){.trn-filtres{grid-template-columns:1fr 1fr}}
    .trn-filtres input,.trn-filtres select,.trn-form input,.trn-form select{width:100%;box-sizing:border-box;border:1px solid #dfe5ee;border-radius:10px;padding:9px 10px;font:inherit;font-size:13px;background:#fff}
    .trn-table td,.trn-table th{vertical-align:middle}.trn-ligne{cursor:pointer}.trn-ligne:hover td{background:#f7f9fc}
    .trn-id{font-family:ui-monospace,Menlo,Consolas,monospace;font-size:11.5px;background:#f2f5f9;border-radius:6px;padding:2px 6px;color:#475369}
    .trn-type{display:inline-block;border-radius:999px;padding:3px 9px;font-size:11.5px;font-weight:700;background:#eef2f7;color:#41506a;white-space:nowrap}
    .trn-type-otp,.trn-type-verification,.trn-type-securite{background:#efe9fb;color:#5b3fa3}.trn-type-rappel_abonnement{background:#fff3e2;color:#a35a00}.trn-type-rappel_expiration{background:#fde9ea;color:#a3262f}
    .trn-type-notification{background:#e6f4ec;color:#1f6b45}.trn-type-test{background:#e8f0fe;color:#2456c4}
    .trn-pagination{display:flex;gap:8px;align-items:center;justify-content:flex-end;margin-top:12px;font-size:12.5px;color:#6b778b}
    .trn-vide{padding:26px;text-align:center;color:#6b778b;font-size:13px}.trn-mini{font-size:11.5px;color:#6b778b}
    .trn-frise{list-style:none;margin:0;padding:0}.trn-frise li{position:relative;padding:0 0 14px 22px;font-size:13px}.trn-frise li:before{content:"";position:absolute;left:5px;top:5px;width:9px;height:9px;border-radius:50%;background:#356ae6}
    .trn-frise li:after{content:"";position:absolute;left:9px;top:16px;bottom:0;width:1px;background:#dfe5ee}.trn-frise li:last-child:after{display:none}.trn-frise li.bad:before{background:#c23b45}.trn-frise li.good:before{background:#1f8a5b}
    .trn-cadre{border:1px solid #e4eaf2;border-radius:14px;overflow:hidden;background:#f4f1eb}
    .trn-cadre iframe{display:block;width:100%;border:0;background:#fff}
    .trn-modeles{display:grid;grid-template-columns:repeat(auto-fill,minmax(250px,1fr));gap:14px}
    .trn-modele{border:1px solid #e4eaf2;border-radius:16px;background:#fff;overflow:hidden;display:flex;flex-direction:column}
    .trn-modele.actif{border-color:#1f8a5b;box-shadow:0 0 0 2px rgba(31,138,91,.25)}.trn-modele.choisi{border-color:#356ae6;box-shadow:0 0 0 2px rgba(53,106,230,.25)}
    .trn-vignette{height:230px;overflow:hidden;position:relative;background:#f4f1eb;border-bottom:1px solid #eef1f5}
    .trn-vignette iframe{position:absolute;top:0;left:0;width:680px;height:640px;border:0;transform:scale(.38);transform-origin:0 0;pointer-events:none}
    .trn-modele-corps{padding:12px 14px;display:grid;gap:6px;flex:1}.trn-modele-corps h4{margin:0;font-size:15px}.trn-modele-corps p{margin:0;font-size:12.5px;color:#56627a;line-height:1.5}
    .trn-modele-pied{display:flex;gap:6px;padding:0 14px 14px;flex-wrap:wrap}
    .trn-editeur{display:grid;grid-template-columns:340px minmax(0,1fr);gap:16px;align-items:start}@media(max-width:1100px){.trn-editeur{grid-template-columns:1fr}}
    .trn-form{display:grid;gap:10px}.trn-form label{display:grid;gap:4px;font-size:12px;font-weight:700;color:#475369}
    .trn-form .trn-ligne2{display:grid;grid-template-columns:1fr 1fr;gap:8px}
    .trn-couleur{display:flex;gap:6px;align-items:center}.trn-couleur input[type=color]{width:42px;height:36px;padding:2px;border-radius:10px}
    .trn-bascule{display:inline-flex;border:1px solid #dfe5ee;border-radius:10px;overflow:hidden}.trn-bascule button{border:0;background:#fff;padding:7px 12px;font:inherit;font-size:12.5px;font-weight:700;color:#475369;cursor:pointer}
    .trn-bascule button[aria-pressed=true]{background:#111827;color:#fff}
    .trn-scene{display:flex;justify-content:center;padding:16px;background:#e9ecf1;border-radius:14px}
    .trn-scene iframe{border:0;background:#fff;border-radius:10px;box-shadow:0 10px 30px rgba(15,23,42,.12);transition:width .2s}
    .trn-etat{display:grid;grid-template-columns:repeat(auto-fill,minmax(240px,1fr));gap:12px}
    .trn-etat>div{border:1px solid #e4eaf2;border-radius:14px;padding:14px;background:#fff}.trn-etat b{display:block;font-size:14px;margin-bottom:4px}.trn-etat p{margin:0;font-size:12.5px;color:#56627a;line-height:1.5}
    .trn-code{font-family:ui-monospace,Menlo,Consolas,monospace;font-size:11px;background:#0f172a;color:#e2e8f0;border-radius:10px;padding:10px;max-height:160px;overflow:auto;white-space:pre-wrap;word-break:break-all}
    .trn-modal-fond{position:fixed;inset:0;background:rgba(15,23,42,.45);display:grid;place-items:center;z-index:9990;padding:16px}
    .trn-modal{background:#fff;border-radius:18px;max-width:560px;width:100%;max-height:90vh;overflow:auto;padding:20px;box-shadow:0 30px 80px rgba(15,23,42,.35)}
    .trn-modal h3{margin:0 0 6px;font-size:18px}.trn-modal p{color:#56627a;font-size:13px;line-height:1.55}.trn-modal footer{display:flex;justify-content:flex-end;gap:8px;margin-top:16px}
    .trn-alerte{border-radius:12px;padding:10px 12px;font-size:12.5px;line-height:1.5;background:#fff7e6;color:#7a4b00;border:1px solid #f5d9a8;margin-bottom:12px}
    .trn-alerte.ok{background:#eaf7f0;color:#155c3b;border-color:#bfe6d0}`;
    document.head.appendChild(s);
  }

  /* ---------- Enregistrement : remplace l'ancienne vue Notifications ---------- */
  function enregistrer() {
    if (typeof trAdminLoadSection !== 'function' || window.__trNotifPret) return;
    window.__trNotifPret = true;
    const original = trAdminLoadSection;
    window.trAdminLoadSection = async function (section) {
      if (section !== 'notifications') { arreter(); return original(section); }
      if (!trAdminSessionVerified) return;
      trAdminSetHeader('notifications'); if (typeof trAdminSetNotice === 'function') trAdminSetNotice('', false);
      if (typeof trAdminSetSystemHealthVisibility === 'function') trAdminSetSystemHealthVisibility(section);
      await afficher();
    };
    if (typeof trAdminRenderNav === 'function') trAdminRenderNav();
  }
  function arreter() { if (S.minuteur) { clearInterval(S.minuteur); S.minuteur = null; } }

  function nav() {
    const v = S.vue === 'fiche' ? 'messages' : S.vue;
    const b = (id, t) => `<button type="button" aria-current="${v === id ? 'page' : 'false'}" onclick="trnVue('${id}')">${t}</button>`;
    return `<nav class="trn-nav" aria-label="Notifications">${b('apercu', 'Vue d’ensemble')}${b('messages', 'Tous les messages')}${b('automatismes', 'Rappels et automatismes')}${b('bibliotheque', 'Bibliothèque')}${b('config', 'Configuration')}</nav>`;
  }
  function chargement() { const el = contenu(); if (el) el.innerHTML = nav() + '<div class="tr-admin-loading"><span class="tr-admin-spinner"></span><p>Chargement des données autorisées…</p></div>'; }
  function erreur(e) { const el = contenu(); if (el) el.innerHTML = nav() + `<section class="tr-admin-panel"><h2>Notifications indisponibles</h2><p class="tr-admin-muted" style="margin-top:8px">${E(e && e.message || e)}</p><button type="button" class="tr-admin-btn tr-admin-btn-light" onclick="trnVue(trNotif.vue)" style="margin-top:12px">Réessayer</button></section>`; }

  async function afficher() {
    styles(); arreter();
    try {
      if (S.vue === 'apercu') { chargement(); await vueApercu(); S.minuteur = setInterval(() => { if (document.hidden) return; /* onglet en arrière-plan : aucune requête */ if (trAdminState.section === 'notifications' && S.vue === 'apercu' && !document.querySelector('.trn-modal-fond')) vueApercu(); else arreter(); }, 60000); }
      else if (S.vue === 'messages') { chargement(); await vueMessages(); }
      else if (S.vue === 'fiche') { chargement(); await vueFiche(); }
      else if (S.vue === 'automatismes') { chargement(); await vueAutomatismes(); }
      else if (S.vue === 'bibliotheque') { chargement(); await vueBibliotheque(); }
      else if (S.vue === 'config') { chargement(); await vueConfig(); }
    } catch (e) { erreur(e); }
  }
  window.trnVue = v => { S.vue = v; afficher(); };

  /* ---------- Vue d'ensemble ---------- */
  function selecteurPeriode(fn) {
    const b = PERIODES.map(([k, t]) => `<button type="button" aria-pressed="${S.periode === k}" onclick="${fn}('${k}')">${t}</button>`).join('');
    const perso = S.periode === 'perso' ? `<input type="date" id="trnDu" value="${E(S.du)}" aria-label="Du"> <input type="date" id="trnAu" value="${E(S.au)}" aria-label="Au"> <button type="button" onclick="trnPerso('${fn}')">Appliquer</button>` : '';
    return `<div class="trn-periodes" role="group" aria-label="Période">${b}${perso}</div>`;
  }
  window.trnPeriode = p => { S.periode = p; if (p !== 'perso') afficher(); else { const t = new Intl.DateTimeFormat('en-CA', {timeZone: 'Africa/Dakar'}).format(new Date()); S.du = S.du || t; S.au = S.au || t; afficher(); } };
  window.trnPerso = fn => { S.du = document.getElementById('trnDu').value; S.au = document.getElementById('trnAu').value; if (!S.du || !S.au) return notice('Choisissez les deux dates.', true); if (S.au < S.du) return notice('La date de fin précède la date de début.', true); afficher(); };
  const argsPeriode = () => ({p_periode: S.periode, p_du: S.periode === 'perso' ? S.du : null, p_au: S.periode === 'perso' ? S.au : null});

  async function vueApercu() {
    const t = S.tableau = await rpc('tr_notif_tableau', argsPeriode());
    if (trAdminState.section !== 'notifications' || S.vue !== 'apercu') return;
    const g = t.global || {}, i = t.indicateurs || {}, sy = t.synchro || {};
    const carte = (titre, val, aide, ton, action) => `<button type="button" class="trn-card" onclick="${action}" aria-label="${E(titre)} : ${E(val)}. Ouvrir la liste"><div class="tr-admin-stat" data-tone="${ton}"><div class="tr-admin-stat-label">${E(titre)}</div><div class="tr-admin-stat-value">${val}</div><div class="tr-admin-stat-hint">${E(aide)}</div><div class="trn-voir">Voir les messages →</div></div></button>`;
    const globales = [
      carte('Total des e-mails suivis', nb(g.total), g.premier ? `Depuis le ${moment(g.premier)}` : 'Aucun e-mail enregistré', 'blue', "trnOuvrir({periode:'tout'})"),
      carte('Aujourd’hui', nb(g.aujourdhui), 'Heure de Dakar', 'teal', "trnOuvrir({periode:'aujourdhui'})"),
      carte('Cette semaine', nb(g.semaine), 'Depuis lundi', 'neutral', "trnOuvrir({periode:'semaine'})"),
      carte('Ce mois', nb(g.mois), 'Depuis le 1er', 'neutral', "trnOuvrir({periode:'mois'})")].join('');
    const P = `periode:'${S.periode}'`;
    const periode = [
      carte('E-mails envoyés', nb(i.envoyes), 'Acceptés par Resend sur la période', 'blue', `trnOuvrir({${P}})`),
      carte('Livrés', nb(i.livres), 'Livraison confirmée par Resend', 'success', `trnOuvrir({${P},groupe:'livres'})`),
      carte('En attente', nb(i.en_attente + i.envoyes_non_confirmes), `${nb(i.envoyes_non_confirmes)} envoyés sans confirmation de livraison`, 'warning', `trnOuvrir({${P},groupe:'en_attente'})`),
      carte('Échecs', nb(i.echoues), 'Envoi impossible', 'danger', `trnOuvrir({${P},groupe:'echoues'})`),
      carte('Rejetés', nb(i.rejetes), 'Adresse bloquée, spam ou annulé', 'danger', `trnOuvrir({${P},groupe:'rejetes'})`),
      carte('Rebonds', nb(i.rebonds), 'Refusés par le serveur du destinataire', 'danger', `trnOuvrir({${P},groupe:'rebonds'})`),
      carte('Codes OTP', nb(i.otp), 'Connexion par code (Supabase Auth)', 'premium', `trnOuvrir({${P},type:'otp'})`),
      carte('Rappels d’abonnement', nb(i.rappels_abonnement), 'J-5, J-3, J-1', 'warning', `trnOuvrir({${P},type:'rappel_abonnement'})`),
      carte('Rappels d’expiration', nb(i.rappels_expiration), 'J+10, J+20, J+30', 'danger', `trnOuvrir({${P},type:'rappel_expiration'})`),
      carte('Autres automatiques', nb(i.autres_automatises), 'Commandes, vérifications, sécurité, alertes', 'neutral', `trnOuvrir({${P},groupe:'autres_automatises'})`)].join('');
    const taux = `<div class="trn-cards" style="grid-template-columns:repeat(auto-fill,minmax(200px,1fr))">
      <div class="tr-admin-stat" data-tone="success"><div class="tr-admin-stat-label">Taux de livraison</div><div class="tr-admin-stat-value">${pct(i.taux_livraison)}</div><div class="tr-admin-stat-hint">Parmi les e-mails au statut final connu</div></div>
      <div class="tr-admin-stat" data-tone="danger"><div class="tr-admin-stat-label">Taux d’échec</div><div class="tr-admin-stat-value">${pct(i.taux_echec)}</div><div class="tr-admin-stat-hint">Échecs, rejets et annulations</div></div>
      <div class="tr-admin-stat" data-tone="warning"><div class="tr-admin-stat-label">Taux de rebond</div><div class="tr-admin-stat-value">${pct(i.taux_rebond)}</div><div class="tr-admin-stat-hint">Rebonds et signalements spam</div></div>
      <div class="tr-admin-stat" data-tone="neutral"><div class="tr-admin-stat-label">Dernier envoi</div><div class="tr-admin-stat-value" style="font-size:17px">${i.dernier_envoi ? moment(i.dernier_envoi) : '—'}</div><div class="tr-admin-stat-hint">Sur la période choisie</div></div>
      ${t.derniere_erreur ? `<button type="button" class="trn-card" onclick="trnFiche('${E(t.derniere_erreur.id)}')"><div class="tr-admin-stat" data-tone="danger"><div class="tr-admin-stat-label">Dernière erreur</div><div class="tr-admin-stat-value" style="font-size:15px">${moment(t.derniere_erreur.le)}</div><div class="tr-admin-stat-hint">${E((t.derniere_erreur.erreur || STATUTS[t.derniere_erreur.statut]?.[0] || '').slice(0, 90))}</div><div class="trn-voir">Ouvrir la fiche →</div></div></button>`
      : `<div class="tr-admin-stat" data-tone="success"><div class="tr-admin-stat-label">Dernière erreur</div><div class="tr-admin-stat-value" style="font-size:17px">Aucune</div><div class="tr-admin-stat-hint">Aucun échec ni rebond enregistré</div></div>`}</div>`;
    const serie = t.serie || [], max = Math.max(1, ...serie.map(x => x.envoyes));
    const barres = serie.length ? `<div class="trn-barres">${serie.map(x => `<div class="trn-barre" title="${E(jourCourt(x.jour))} : ${nb(x.envoyes)} envoyés, ${nb(x.livres)} livrés, ${nb(x.problemes)} problèmes"><i class="${x.problemes ? 'h' : ''}" style="height:${Math.round((x.envoyes - x.problemes) / max * 120)}px"></i>${x.problemes ? `<i class="p" style="height:${Math.max(3, Math.round(x.problemes / max * 120))}px;margin-top:-4px"></i>` : ''}${serie.length <= 31 ? `<span>${E(jourCourt(x.jour).split(' ')[0])}</span>` : ''}</div>`).join('')}</div><p class="trn-mini">Barres bleues : envoyés · rouge : échecs, rejets et rebonds. Jours de Dakar.</p>`
      : '<div class="trn-vide">Période trop longue pour un graphique journalier.</div>';
    const derniers = (t.derniers || []).length ? `<div class="tr-admin-table-wrap"><table class="trn-table trn-derniers"><thead><tr><th>Date</th><th>Destinataire</th><th>Statut</th></tr></thead><tbody>${t.derniers.map(m => `<tr class="trn-ligne" onclick="trnFiche('${E(m.id)}')"><td>${moment(m.le)}</td><td><strong>${E(m.destinataire || '—')}</strong><div class="trn-mini">${E((m.sujet || '').slice(0, 48))}${(m.sujet || '').length > 48 ? '…' : ''}</div><div style="margin-top:4px">${typeChip(m.type)}</div></td><td>${chip(m.statut)}</td></tr>`).join('')}</tbody></table></div>`
      : '<div class="trn-vide">Aucun e-mail Resend enregistré pour le moment. La première synchronisation remplira l’historique disponible chez Resend.</div>';
    const synchro = `<div class="trn-alerte ${sy.erreur ? '' : 'ok'}">${sy.derniere ? `Dernière synchronisation avec Resend : <b>${moment(sy.derniere)}</b>` : 'Aucune synchronisation encore effectuée.'} · Webhook temps réel : <b>${sy.webhook ? 'installé' : 'non installé'}</b>${sy.dernier_webhook ? ` (dernier événement ${moment(sy.dernier_webhook)})` : ''}${sy.erreur ? `<br>Dernière erreur de synchronisation : ${E(sy.erreur)}` : ''}
      <button type="button" class="tr-admin-btn tr-admin-btn-light" style="margin-left:8px" onclick="trnSynchro(this)">Synchroniser maintenant</button></div>`;
    const el = contenu(); if (!el) return;
    el.innerHTML = nav() + synchro + `<div class="trn-titre-bloc">Volumes globaux</div><div class="trn-cards">${globales}</div>`
      + `<div class="trn-titre-bloc">Période analysée</div>` + selecteurPeriode('trnPeriode')
      + `<p class="trn-mini" style="margin:-6px 0 12px">Du ${E(jourCourt(t.periode.du))} au ${E(jourCourt(t.periode.au))} · calculé ${moment(t.calcule_le)} · uniquement des e-mails réellement enregistrés (aucune estimation).</p>`
      + `<div class="trn-cards">${periode}</div>${taux}`
      + `<div class="trn-grille2"><section class="tr-admin-panel"><h2>Envois par jour</h2>${barres}</section><section class="tr-admin-panel"><h2>Derniers e-mails</h2>${derniers}<button type="button" class="tr-admin-btn tr-admin-btn-light" style="margin-top:10px" onclick="trnOuvrir({periode:'tout'})">Tous les messages →</button></section></div>`;
  }
  window.trnOuvrir = o => { S.f = {recherche: '', type: '', statut: '', origine: '', groupe: '', periode: 'tout', du: '', au: '', ...o}; if (o.periode === 'perso') { S.f.du = S.du; S.f.au = S.au; } S.page = 1; S.vue = 'messages'; afficher(); };
  window.trnSynchro = async btn => {
    if (btn) { btn.disabled = true; btn.textContent = 'Synchronisation…'; }
    try { const b = await fonction({action: 'synchroniser'}); notice(`Synchronisation terminée : ${nb(b.nouveaux)} nouveaux, ${nb(b.statuts_mis_a_jour)} statuts mis à jour${b.erreurs && b.erreurs.length ? ' — ' + b.erreurs[0] : ''}.`, b.erreurs && b.erreurs.length); }
    catch (e) { notice(e.message, true); }
    afficher();
  };

  /* ---------- Tous les messages ---------- */
  async function vueMessages() {
    const f = S.f;
    const l = S.liste = await rpc('tr_notif_liste', {p_page: S.page, p_taille: S.taille, p_recherche: f.recherche || null, p_type: f.type || null, p_statut: f.statut || null,
      p_origine: f.origine || null, p_periode: f.periode || 'tout', p_du: f.periode === 'perso' ? f.du : null, p_au: f.periode === 'perso' ? f.au : null, p_groupe: f.groupe || null});
    if (trAdminState.section !== 'notifications' || S.vue !== 'messages') return;
    const opt = (obj, v, tous) => `<option value="">${tous}</option>` + Object.entries(obj).map(([k, t]) => `<option value="${k}" ${v === k ? 'selected' : ''}>${E(Array.isArray(t) ? t[0] : t)}</option>`).join('');
    const per = [['tout', 'Toutes les dates'], ...PERIODES].map(([k, t]) => `<option value="${k}" ${f.periode === k ? 'selected' : ''}>${t}</option>`).join('');
    const GROUPES = {livres: 'Livrés', en_attente: 'En attente', echoues: 'Échecs', rejetes: 'Rejetés', rebonds: 'Rebonds', problemes: 'Tous les problèmes', ouverts: 'Ouverts', autres_automatises: 'Autres automatiques'};
    const filtres = `<form class="trn-filtres" onsubmit="event.preventDefault();trnFiltrer()">
      <input id="trnRech" type="search" placeholder="Destinataire, objet ou ID Resend" value="${E(f.recherche)}" aria-label="Recherche">
      <select id="trnType" aria-label="Type" onchange="trnFiltrer()">${opt(TYPES, f.type, 'Tous les types')}</select>
      <select id="trnStatut" aria-label="Statut" onchange="trnFiltrer()">${opt(STATUTS, f.statut, 'Tous les statuts')}</select>
      <select id="trnPer" aria-label="Période" onchange="trnFiltrer()">${per}</select>
      <select id="trnOrig" aria-label="Origine" onchange="trnFiltrer()">${opt(ORIGINES, f.origine, 'Toutes les origines')}</select>
      ${f.periode === 'perso' ? `<input type="date" id="trnFDu" value="${E(f.du)}" aria-label="Du" onchange="trnFiltrer()"><input type="date" id="trnFAu" value="${E(f.au)}" aria-label="Au" onchange="trnFiltrer()">` : ''}</form>
      ${f.groupe ? `<p class="trn-mini">Filtre de la carte : <b>${E(GROUPES[f.groupe] || f.groupe)}</b> · <a href="#" onclick="event.preventDefault();trNotif.f.groupe='';trNotif.page=1;trnVue('messages')">retirer</a></p>` : ''}`;
    const lignes = (l.lignes || []).map(m => `<tr class="trn-ligne" onclick="trnFiche('${E(m.id)}')">
      <td style="white-space:nowrap">${moment(m.le)}</td><td><strong>${E((m.destinataires || [])[0] || '—')}</strong>${(m.destinataires || []).length > 1 ? `<div class="trn-mini">+${m.destinataires.length - 1}</div>` : ''}</td>
      <td>${E((m.sujet || '—').slice(0, 70))}</td><td>${typeChip(m.type)}</td><td class="trn-mini">${E(ORIGINES[m.origine] || m.origine)}</td><td>Resend</td><td>${chip(m.statut)}${m.erreur ? `<div class="trn-mini" style="color:#a3262f">${E(m.erreur.slice(0, 50))}</div>` : ''}</td>
      <td>${idCourt(m.id)}</td><td><button type="button" class="tr-admin-btn tr-admin-btn-light" onclick="event.stopPropagation();trnFiche('${E(m.id)}')">Voir</button></td></tr>`).join('');
    const pages = Math.max(1, Math.ceil(l.total / l.taille));
    const el = contenu(); if (!el) return;
    el.innerHTML = nav() + `<section class="tr-admin-panel"><h2>Tous les messages <span class="trn-mini">(${nb(l.total)})</span></h2>${filtres}
      ${lignes ? `<div class="tr-admin-table-wrap"><table class="trn-table"><thead><tr><th>Date</th><th>Destinataire</th><th>Objet</th><th>Type</th><th>Origine</th><th>Fournisseur</th><th>Statut</th><th>ID Resend</th><th></th></tr></thead><tbody>${lignes}</tbody></table></div>`
      : '<div class="trn-vide">Aucun message ne correspond à ces critères.</div>'}
      <div class="trn-pagination"><span>Page ${nb(l.page)} / ${nb(pages)}</span><button type="button" class="tr-admin-btn tr-admin-btn-light" ${l.page <= 1 ? 'disabled' : ''} onclick="trnPage(-1)">← Précédente</button><button type="button" class="tr-admin-btn tr-admin-btn-light" ${l.page >= pages ? 'disabled' : ''} onclick="trnPage(1)">Suivante →</button></div></section>`;
  }
  window.trnFiltrer = () => {
    const v = id => (document.getElementById(id) || {}).value || '';
    S.f = {...S.f, recherche: v('trnRech').trim(), type: v('trnType'), statut: v('trnStatut'), periode: v('trnPer') || 'tout', origine: v('trnOrig'), du: v('trnFDu') || S.f.du, au: v('trnFAu') || S.f.au};
    if (S.f.periode === 'perso' && (!S.f.du || !S.f.au)) { const t = new Intl.DateTimeFormat('en-CA', {timeZone: 'Africa/Dakar'}).format(new Date()); S.f.du = S.f.du || t; S.f.au = S.f.au || t; }
    S.page = 1; afficher();
  };
  window.trnPage = d => { S.page = Math.max(1, S.page + d); afficher(); };

  /* ---------- Fiche d'un message ---------- */
  window.trnFiche = id => { S.ficheId = id; S.vue = 'fiche'; afficher(); };
  async function vueFiche() {
    const m = S.fiche = await rpc('tr_notif_message', {p_id: S.ficheId});
    if (trAdminState.section !== 'notifications' || S.vue !== 'fiche') return;
    const ev = (m.evenements || []).map(e => { const bad = ['bounced', 'failed', 'complained', 'suppressed'].includes(e.type), good = ['delivered', 'opened', 'clicked'].includes(e.type);
      const det = e.details && (e.details.bounce || e.details.failed) ? `<div class="trn-mini">${E(JSON.stringify(e.details.bounce || e.details.failed).slice(0, 220))}</div>` : '';
      return `<li class="${bad ? 'bad' : good ? 'good' : ''}"><b>${E(EVENEMENTS[e.type] || e.type)}</b> <span class="trn-mini">${moment(e.le)} · ${e.source === 'webhook' ? 'webhook Resend' : 'relevé API Resend'}</span>${det}</li>`; }).join('');
    const d = (k, v) => `<div class="tr-admin-detail-item"><span>${E(k)}</span><strong>${v}</strong></div>`;
    const el = contenu(); if (!el) return;
    el.innerHTML = nav() + `<p><button type="button" class="tr-admin-btn tr-admin-btn-light" onclick="trnVue('messages')">← Retour à la liste</button></p>
      <section class="tr-admin-panel"><h2>${E(m.sujet || '(sans objet)')}</h2><p style="margin:6px 0 14px">${chip(m.statut)} ${typeChip(m.type)}</p>
      <div class="tr-admin-detail-grid">${d('Destinataire(s)', E((m.destinataires || []).join(', ') || '—'))}${d('Expéditeur', E(m.expediteur || '—'))}${d('Créé le', moment(m.cree_le))}
      ${d('Livré le', moment(m.livre_le))}${d('Ouvert le', moment(m.ouvert_le))}${d('Cliqué le', moment(m.clique_le))}${m.echec_le ? d('Problème le', moment(m.echec_le)) : ''}
      ${d('Fournisseur', 'Resend')}${d('ID Resend', `<code class="trn-id">${E(m.id)}</code>`)}${d('Origine technique', E(ORIGINES[m.origine] || m.origine) + ` <span class="trn-mini">(${E(m.origine)})</span>`)}
      ${d('Source du suivi', m.source === 'webhook' ? 'Webhook Resend' : m.source === 'envoi' ? 'Envoi depuis Notifications' : 'Relevé API Resend')}${d('Dernière mise à jour', moment(m.maj_le))}</div>
      ${m.erreur ? `<div class="trn-alerte" style="margin-top:14px"><b>Erreur :</b> ${E(m.erreur)}${m.rebond ? `<div class="trn-mini">${E(JSON.stringify(m.rebond))}</div>` : ''}</div>` : ''}</section>
      <div class="trn-grille2"><section class="tr-admin-panel"><h2>Contenu envoyé</h2>${m.contenu_masque ? '<div class="trn-alerte">Les codes de sécurité et liens de connexion de cet e-mail ont été masqués avant enregistrement : ils ne sont jamais conservés en clair.</div>' : ''}
        ${m.html ? '<div class="trn-cadre"><iframe id="trnFicheHtml" sandbox="" title="Contenu de l’e-mail" style="height:620px"></iframe></div>'
        : m.texte ? `<pre class="trn-code" style="max-height:420px;background:#f7f9fc;color:#1f2937">${E(m.texte)}</pre>`
        : m.details_recuperes ? '<div class="trn-vide">Contenu non disponible chez Resend (durée de conservation dépassée).</div>'
        : '<div class="trn-vide">Contenu pas encore récupéré.<br><button type="button" class="tr-admin-btn tr-admin-btn-light" style="margin-top:10px" onclick="trnDetail(this)">Charger le contenu depuis Resend</button></div>'}</section>
      <section class="tr-admin-panel"><h2>Événements de livraison</h2>${ev ? `<ul class="trn-frise">${ev}</ul>` : '<div class="trn-vide">Aucun événement reçu pour le moment.</div>'}
        <p class="trn-mini">Un e-mail n’est indiqué « Livré » que lorsque Resend confirme la livraison ; l’acceptation de l’envoi ne suffit pas.</p></section></div>`;
    const f = document.getElementById('trnFicheHtml'); if (f) f.srcdoc = m.html;
  }
  window.trnDetail = async btn => { btn.disabled = true; btn.textContent = 'Chargement…'; try { await fonction({action: 'detail', id: S.ficheId}); } catch (e) { notice(e.message, true); } afficher(); };

  /* ---------- Rappels et automatismes ---------- */
  async function vueAutomatismes() {
    const a = await rpc('tr_notif_automatismes', argsPeriode());
    if (trAdminState.section !== 'notifications' || S.vue !== 'automatismes') return;
    const DESC = {'clever-subscription-reminders': 'Rappels avant expiration (J-5, J-3, J-1) et après expiration (J+10, J+20, J+30), vérifiés chaque heure. Anti-doublon par restaurant, étape et échéance.',
      'supabase-auth': 'Codes de connexion (OTP), confirmations d’adresse et e-mails de sécurité envoyés par Supabase Auth via Resend.',
      'send-order-email': 'Nouvelle commande envoyée au restaurant lorsque le canal e-mail est activé.',
      'rapid-processor': 'Code de vérification de l’adresse qui reçoit les commandes (validité 15 minutes).',
      'admin-gmail-surveillance': 'Alerte interne si l’autorisation Gmail de Mail collectif doit être renouvelée.', 'tr-notifications': 'E-mails de test envoyés depuis la Bibliothèque.'};
    const PLANIF = {'cron-rappels-abonnement-terangaresto': 'Rappels d’abonnement', 'tr-notifications-synchro': 'Synchronisation des statuts Resend', 'tr-admin-gmail-surveillance': 'Surveillance Mail collectif', 'terangaresto-expire-subscriptions': 'Expiration des abonnements'};
    const FREQ = {'5 * * * *': 'chaque heure (à hh:05)', '*/15 * * * *': 'toutes les 15 minutes', '17 */6 * * *': 'toutes les 6 heures', '0 * * * *': 'chaque heure'};
    const origines = (a.origines || []).map(o => `<tr class="trn-ligne" onclick="trnOuvrir({periode:'${S.periode}',origine:'${E(o.origine)}'})"><td><strong>${E(ORIGINES[o.origine] || o.origine)}</strong><div class="trn-mini">${E(DESC[o.origine] || '')}</div></td>
      <td>${(o.types || []).map(typeChip).join(' ')}</td><td><b>${nb(o.periode)}</b></td><td>${nb(o.livres)}</td><td>${o.problemes ? `<span class="tr-admin-chip bad">${nb(o.problemes)}</span>` : '0'}</td><td>${nb(o.total)}</td><td>${moment(o.dernier)}</td></tr>`).join('');
    const planif = (a.planifications || []).map(p => `<tr><td><strong>${E(PLANIF[p.nom] || p.nom)}</strong><div class="trn-mini">${E(p.nom)}</div></td><td>${E(FREQ[p.frequence] || p.frequence)}</td><td>${p.actif ? '<span class="tr-admin-chip good">Active</span>' : '<span class="tr-admin-chip warn">Inactive</span>'}</td></tr>`).join('');
    const r = a.rappels_consignes || {}, c = a.commandes_consignees || {};
    const RT = {j5: 'J-5', j3: 'J-3', j1: 'J-1', j10: 'J+10', j20: 'J+20', j30: 'J+30'};
    const el = contenu(); if (!el) return;
    el.innerHTML = nav() + selecteurPeriode('trnPeriodeAuto') + `<section class="tr-admin-panel"><h2>E-mails automatiques par origine</h2>
      ${origines ? `<div class="tr-admin-table-wrap"><table class="trn-table"><thead><tr><th>Automatisme</th><th>Types</th><th>Période</th><th>Livrés</th><th>Problèmes</th><th>Total suivi</th><th>Dernier envoi</th></tr></thead><tbody>${origines}</tbody></table></div>` : '<div class="trn-vide">Aucun e-mail automatique suivi pour le moment.</div>'}</section>
      <div class="trn-grille2"><section class="tr-admin-panel"><h2>Journaux internes des automatismes</h2>
        <div class="tr-admin-detail-grid"><div class="tr-admin-detail-item"><span>Rappels d’abonnement consignés (période)</span><strong>${nb(r.periode)}</strong></div><div class="tr-admin-detail-item"><span>Rappels consignés (total)</span><strong>${nb(r.total)}</strong></div>
        <div class="tr-admin-detail-item"><span>Dernier rappel consigné</span><strong>${moment(r.dernier)}</strong></div><div class="tr-admin-detail-item"><span>Par étape (période)</span><strong>${Object.entries(r.par_type || {}).map(([k, v]) => `${E(RT[k] || k)} : ${nb(v)}`).join(' · ') || '—'}</strong></div>
        <div class="tr-admin-detail-item"><span>E-mails de commande envoyés (période)</span><strong>${nb(c.periode)}</strong></div><div class="tr-admin-detail-item"><span>Échecs de commande (période)</span><strong>${nb(c.echecs)}</strong></div></div>
        <p class="trn-mini" style="margin-top:10px">Ces chiffres proviennent des journaux de chaque fonction ; le statut de livraison réel est celui de Resend, visible dans « Tous les messages ».</p></section>
      <section class="tr-admin-panel"><h2>Planifications</h2>${planif ? `<div class="tr-admin-table-wrap"><table><thead><tr><th>Tâche</th><th>Fréquence</th><th>État</th></tr></thead><tbody>${planif}</tbody></table></div>` : '<div class="trn-vide">Aucune planification trouvée.</div>'}</section></div>`;
  }
  window.trnPeriodeAuto = p => { window.trnPeriode(p); };

  /* ---------- Bibliothèque ---------- */
  async function vueBibliotheque() {
    const b = S.biblio = await rpc('tr_notif_bibliotheque');
    if (!S.choix) S.choix = {modele: b.actif, perso: {...b.personnalisation}};
    if (trAdminState.section !== 'notifications' || S.vue !== 'bibliotheque') return;
    const modif = S.choix.modele !== b.actif || JSON.stringify(S.choix.perso) !== JSON.stringify(b.personnalisation);
    const cartes = (b.modeles || []).map(m => `<article class="trn-modele ${m.cle === b.actif ? 'actif' : ''} ${m.cle === S.choix.modele && m.cle !== b.actif ? 'choisi' : ''}">
      <div class="trn-vignette"><iframe data-vignette="${E(m.cle)}" sandbox="" title="Aperçu du modèle ${E(m.nom)}" loading="lazy"></iframe></div>
      <div class="trn-modele-corps"><h4>${E(m.nom)} ${m.cle === b.actif ? '<span class="tr-admin-chip good">Actif</span>' : ''}${m.cle === S.choix.modele && m.cle !== b.actif ? '<span class="tr-admin-chip blue">En aperçu</span>' : ''}</h4><div class="trn-mini">${E(m.style)}</div><p>${E(m.description)}</p></div>
      <div class="trn-modele-pied"><button type="button" class="tr-admin-btn ${m.cle === S.choix.modele ? 'tr-admin-btn-light' : 'tr-admin-btn-gold'}" onclick="trnChoisir('${E(m.cle)}')">${m.cle === S.choix.modele ? 'Sélectionné' : 'Sélectionner'}</button>
      <button type="button" class="tr-admin-btn tr-admin-btn-light" onclick="trnChoisir('${E(m.cle)}',true)">Aperçu détaillé</button></div></article>`).join('');
    const p = S.choix.perso, coul = (k, t) => `<label>${t}<span class="trn-couleur"><input type="color" value="${E(p[k])}" oninput="trnPerso2('${k}',this.value,true)"><input type="text" value="${E(p[k])}" maxlength="7" onchange="trnPerso2('${k}',this.value)"></span></label>`;
    const sel = (k, opts) => `<select onchange="trnPerso2('${k}',this.value)">${opts.map(([v, t]) => `<option value="${v}" ${p[k] === v ? 'selected' : ''}>${t}</option>`).join('')}</select>`;
    const txt = (k, t, max) => `<label>${t}<input type="text" value="${E(p[k])}" maxlength="${max || 300}" onchange="trnPerso2('${k}',this.value)"></label>`;
    const nomChoisi = ((b.modeles || []).find(m => m.cle === S.choix.modele) || {}).nom || S.choix.modele;
    const auth = `<section class="tr-admin-panel" id="trnAuth"><h2>E-mails de connexion Supabase (OTP)</h2>
      <p class="tr-admin-muted">Les codes OTP, confirmations d’adresse et e-mails de sécurité sont envoyés par Supabase Auth. Leurs modèles sont générés depuis le modèle actif ; le code, sa durée de validité et les liens restent gérés par Supabase (variables <code>{{ .Token }}</code>, <code>{{ .ConfirmationURL }}</code> conservées).</p>
      <div class="trn-alerte ${b.auth_a_jour ? 'ok' : ''}">${b.auth_a_jour ? `Modèles Auth à jour (appliqués ${moment(b.auth_appliques_le)}).` : b.auth_appliques_le ? 'Le modèle actif a changé depuis la dernière application : les modèles Auth doivent être réappliqués dans Supabase.' : 'Modèles Auth pas encore appliqués dans Supabase.'}</div>
      <button type="button" class="tr-admin-btn tr-admin-btn-light" onclick="trnAuthModeles()">Afficher les modèles Auth générés</button><div id="trnAuthListe"></div></section>`;
    const hist = (b.historique || []).length ? `<div class="tr-admin-table-wrap"><table><thead><tr><th>Date</th><th>Opération</th><th>Administrateur</th></tr></thead><tbody>${b.historique.map(h => `<tr><td>${moment(h.le)}</td><td>${E({changement_modele: 'Changement de modèle', personnalisation: 'Personnalisation', modeles_auth_appliques: 'Modèles Auth appliqués'}[h.action] || h.action)}${h.apres && h.apres.modele ? ` → <b>${E(h.apres.modele)}</b>` : ''}</td><td>${E(h.admin || '—')}</td></tr>`).join('')}</tbody></table></div>` : '<div class="trn-vide">Aucune modification pour le moment.</div>';
    const el = contenu(); if (!el) return;
    el.innerHTML = nav() + `<div class="trn-alerte ok">Modèle actif : <b>${E(((b.modeles || []).find(m => m.cle === b.actif) || {}).nom || b.actif)}</b>${b.modifie_le ? ` · modifié ${moment(b.modifie_le)}${b.modifie_par ? ' par ' + E(b.modifie_par) : ''}` : ''}. Il s’applique à tous les e-mails automatiques Resend (rappels, expiration, commandes, vérifications) ; le contenu de chaque e-mail reste propre à son type. Mail collectif garde ses propres modèles.</div>
      <section class="tr-admin-panel"><h2>Modèles graphiques</h2><div class="trn-modeles">${cartes}</div></section>
      <section class="tr-admin-panel" id="trnEditeur"><h2>Personnaliser et prévisualiser — ${E(nomChoisi)}</h2>
      ${modif ? '<div class="trn-alerte">Modifications en aperçu, pas encore appliquées aux e-mails réels.</div>' : ''}
      <div class="trn-editeur"><form class="trn-form" onsubmit="event.preventDefault()">
        <label>Logo${sel('logo', [['image', 'Logo TerangaResto (image)'], ['texte', 'Nom en texte']])}</label>
        <div class="trn-ligne2">${coul('couleur_principale', 'Couleur principale')}${coul('couleur_secondaire', 'Couleur secondaire')}</div>
        <div class="trn-ligne2">${coul('couleur_fond', 'Fond')}${coul('couleur_texte', 'Texte')}</div>
        <div class="trn-ligne2"><label>Police${sel('police', POLICES)}</label><label>Boutons${sel('bouton', [['plein', 'Pleins'], ['arrondi', 'Arrondis'], ['contour', 'Contour']])}</label></div>
        <label>Mise en page du contenu${sel('alignement', [['gauche', 'Aligné à gauche'], ['centre', 'Centré']])}</label>
        ${txt('entete', 'Texte d’en-tête', 120)}${txt('pied', 'Pied de page', 300)}
        <div class="trn-ligne2">${txt('contact_email', 'E-mail de contact', 120)}${txt('contact_telephone', 'Téléphone', 40)}</div>${txt('adresse', 'Adresse', 160)}
        <button type="button" class="tr-admin-btn tr-admin-btn-light" onclick="trnReinit()">Annuler les modifications</button>
      </form>
      <div><div style="display:flex;flex-wrap:wrap;gap:8px;align-items:center;justify-content:space-between;margin-bottom:10px">
        <select onchange="trNotif.typeApercu=this.value;trnApercu()" aria-label="E-mail prévisualisé" style="border:1px solid #dfe5ee;border-radius:10px;padding:8px;font:inherit;font-size:13px">${TYPES_APERCU.map(([v, t]) => `<option value="${v}" ${S.typeApercu === v ? 'selected' : ''}>${t}</option>`).join('')}</select>
        <span class="trn-bascule" role="group" aria-label="Largeur"><button type="button" aria-pressed="${S.largeur === 'bureau'}" onclick="trnLargeur('bureau')">Ordinateur</button><button type="button" aria-pressed="${S.largeur === 'mobile'}" onclick="trnLargeur('mobile')">Mobile</button></span></div>
        <div class="trn-scene"><iframe id="trnApercu" sandbox="" title="Aperçu de l’e-mail" style="width:${S.largeur === 'mobile' ? 375 : 700}px;height:760px"></iframe></div>
        <div style="display:flex;flex-wrap:wrap;gap:8px;margin-top:12px;align-items:center">
          <input id="trnTestAdresse" type="email" placeholder="Adresse de test" style="flex:1;min-width:200px;border:1px solid #dfe5ee;border-radius:10px;padding:9px 10px;font:inherit;font-size:13px" value="${E(S.testAdresse || '')}">
          <button type="button" class="tr-admin-btn tr-admin-btn-light" onclick="trnTester(this)">Envoyer un e-mail de test</button>
          <button type="button" class="tr-admin-btn tr-admin-btn-gold" ${modif ? '' : 'disabled'} onclick="trnAppliquer()">Appliquer à tous les e-mails automatiques</button></div>
        <p class="trn-mini">Le test part uniquement vers l’adresse saisie, avec un contenu d’exemple : aucun restaurant ni bénéficiaire n’est contacté et aucune campagne n’est lancée.</p></div></div></section>
      ${auth}<section class="tr-admin-panel"><h2>Historique du modèle</h2>${hist}</section>`;
    trnApercu(); setTimeout(vignettes, 250);
  }
  async function vignettes() {
    for (const f of document.querySelectorAll('iframe[data-vignette]')) {
      try { const h = await rpc('tr_notif_apercu', {p_modele: f.dataset.vignette, p_type: 'rappel_abonnement', p_perso: S.choix.perso}); if (f.isConnected) f.srcdoc = h; } catch (_e) { /* vignette vide */ }
    }
  }
  window.trnApercu = () => {
    clearTimeout(S.apercuMinuteur);
    S.apercuMinuteur = setTimeout(async () => {
      const f = document.getElementById('trnApercu'); if (!f) return;
      try { f.srcdoc = await rpc('tr_notif_apercu', {p_modele: S.choix.modele, p_type: S.typeApercu, p_perso: S.choix.perso}); } catch (e) { notice(e.message, true); }
    }, 180);
  };
  window.trnChoisir = (cle, defiler) => { S.choix.modele = cle; afficher().then(() => { if (defiler) { const e = document.getElementById('trnEditeur'); if (e) e.scrollIntoView({behavior: 'smooth'}); } }); };
  window.trnPerso2 = (k, v, direct) => {
    if (/^couleur/.test(k) && !/^#[0-9a-f]{6}$/i.test(v)) return notice('Couleur invalide : format #RRGGBB attendu.', true);
    S.choix.perso[k] = v;
    if (direct) { const t = document.activeElement && document.activeElement.parentElement && document.activeElement.parentElement.querySelector('input[type=text]'); if (t) t.value = v; trnApercu(); vignettesDiff(); return; }
    afficher();
  };
  let vigMin = null; function vignettesDiff() { clearTimeout(vigMin); vigMin = setTimeout(vignettes, 600); }
  window.trnLargeur = l => { S.largeur = l; const f = document.getElementById('trnApercu'); if (f) f.style.width = l === 'mobile' ? '375px' : '700px'; document.querySelectorAll('.trn-bascule button').forEach(b => b.setAttribute('aria-pressed', String(b.textContent === (l === 'mobile' ? 'Mobile' : 'Ordinateur')))); };
  window.trnReinit = () => { S.choix = {modele: S.biblio.actif, perso: {...S.biblio.personnalisation}}; afficher(); };
  window.trnTester = async btn => {
    const a = (document.getElementById('trnTestAdresse').value || '').trim(); S.testAdresse = a;
    if (!/^[^\s@,;]+@[^\s@,;]+\.[a-z]{2,}$/i.test(a)) return notice('Saisissez une seule adresse e-mail valide.', true);
    btn.disabled = true; btn.textContent = 'Envoi…';
    try { const r = await fonction({action: 'tester', destinataire: a, type: S.typeApercu, modele: S.choix.modele, personnalisation: S.choix.perso}); notice(`E-mail de test accepté par Resend pour ${r.destinataire}. Son statut de livraison apparaîtra dans « Tous les messages ».`); }
    catch (e) { notice(e.message, true); }
    btn.disabled = false; btn.textContent = 'Envoyer un e-mail de test';
  };
  window.trnAppliquer = () => {
    const nom = ((S.biblio.modeles || []).find(m => m.cle === S.choix.modele) || {}).nom || S.choix.modele;
    modale(`<h3>Appliquer le modèle « ${E(nom)} » ?</h3><p>Il deviendra l’apparence de tous les prochains e-mails automatiques Resend : rappels d’abonnement et d’expiration, notifications de commande et vérifications. Les textes, variables et conditions d’envoi ne changent pas. Les e-mails déjà envoyés ne sont pas modifiés.</p><p>Les e-mails de connexion Supabase (OTP) devront ensuite être réappliqués depuis la section « E-mails de connexion Supabase ».</p>`,
      'Appliquer', async () => { await rpc('tr_notif_appliquer', {p_modele: S.choix.modele, p_perso: S.choix.perso}); S.choix = null; notice('Modèle appliqué aux e-mails automatiques.'); afficher(); });
  };
  window.trnAuthModeles = async () => {
    const zone = document.getElementById('trnAuthListe'); if (!zone) return;
    zone.innerHTML = '<p class="trn-mini">Génération…</p>';
    try {
      const r = await rpc('tr_notif_modeles_auth'); S.authModeles = r;
      zone.innerHTML = `<p class="trn-mini" style="margin-top:10px">À coller dans Supabase → Authentication → Emails → Templates (un modèle par type). Le sujet et les réglages de sécurité de Supabase restent inchangés.</p>` + r.modeles.map((m, i) => `<div style="margin-top:12px"><b>${E(m.libelle)}</b> <button type="button" class="tr-admin-btn tr-admin-btn-light" onclick="trnCopier(${i})">Copier le HTML</button><div class="trn-code" style="margin-top:6px">${E(m.html.slice(0, 600))}…</div></div>`).join('')
        + `<button type="button" class="tr-admin-btn tr-admin-btn-gold" style="margin-top:14px" onclick="trnAuthFait()">J’ai appliqué ces modèles dans Supabase</button>`;
    } catch (e) { zone.innerHTML = `<p class="trn-mini">${E(e.message)}</p>`; }
  };
  window.trnCopier = async i => { try { await navigator.clipboard.writeText(S.authModeles.modeles[i].html); notice('HTML copié.'); } catch (_e) { notice('Copie impossible dans ce navigateur.', true); } };
  window.trnAuthFait = () => modale('<h3>Confirmer l’application ?</h3><p>Confirmez uniquement si les modèles ont bien été enregistrés dans Supabase. Cette information sert à signaler quand ils devront être réappliqués.</p>', 'Confirmer',
    async () => { await rpc('tr_notif_marquer_auth', {p_empreinte: S.authModeles.empreinte}); notice('Modèles Auth marqués comme appliqués.'); afficher(); });

  function modale(html, libelle, action) {
    const fond = document.createElement('div'); fond.className = 'trn-modal-fond';
    fond.innerHTML = `<div class="trn-modal" role="dialog" aria-modal="true">${html}<footer><button type="button" class="tr-admin-btn tr-admin-btn-light" data-x>Annuler</button><button type="button" class="tr-admin-btn tr-admin-btn-gold" data-ok>${E(libelle)}</button></footer></div>`;
    document.body.appendChild(fond);
    const fermer = () => fond.remove();
    fond.querySelector('[data-x]').onclick = fermer; fond.onclick = e => { if (e.target === fond) fermer(); };
    fond.querySelector('[data-ok]').onclick = async e => { e.target.disabled = true; try { await action(); fermer(); } catch (err) { e.target.disabled = false; notice(err.message, true); } };
  }

  /* ---------- Configuration ---------- */
  async function vueConfig() {
    let et = null, err = '';
    try { et = S.etat = await fonction({action: 'etat'}); } catch (e) { err = e.message; }
    if (trAdminState.section !== 'notifications' || S.vue !== 'config') return;
    const el = contenu(); if (!el) return;
    if (!et) { el.innerHTML = nav() + `<section class="tr-admin-panel"><h2>Configuration</h2><div class="trn-alerte">Fonction serveur « tr-notifications » injoignable : ${E(err)}</div></section>`; return; }
    const ok = v => v ? '<span class="tr-admin-chip good">Oui</span>' : '<span class="tr-admin-chip bad">Non</span>';
    const sy = et.synchro || {}, bil = sy.bilan || {};
    el.innerHTML = nav() + `<section class="tr-admin-panel"><h2>Connexion à Resend</h2><div class="trn-etat">
      <div><b>Clé API Resend</b><p>Présente côté serveur : ${ok(et.api.cle_presente)}<br>Lecture de l’historique : ${ok(et.api.lecture)}${et.api.message ? `<br>${E(et.api.message)}` : ''}</p><p class="trn-mini" style="margin-top:6px">La clé n’est jamais transmise au navigateur.</p></div>
      <div><b>Webhook temps réel</b><p>Installé : ${ok(et.webhook.installe)}${et.webhook.id_partiel ? ` <span class="trn-mini">(${E(et.webhook.id_partiel)})</span>` : ''}<br>Dernier événement reçu : ${moment(et.webhook.dernier_evenement)}</p>
        ${et.webhook.installe ? '' : '<button type="button" class="tr-admin-btn tr-admin-btn-gold" style="margin-top:8px" onclick="trnWebhook(this)">Installer le webhook</button>'}<p class="trn-mini" style="margin-top:6px">Adresse : ${E(et.url_webhook)} · signature vérifiée (Svix).</p></div>
      <div><b>Synchronisation de rattrapage</b><p>Dernière : ${moment(sy.derniere)}<br>${bil.pages != null ? `${nb(bil.recus)} e-mails relus, ${nb(bil.nouveaux)} nouveaux, ${nb(bil.statuts_mis_a_jour)} statuts, ${nb(bil.details)} contenus` : ''}${sy.erreur ? `<br><span style="color:#a3262f">${E(sy.erreur)}</span>` : ''}</p>
        <button type="button" class="tr-admin-btn tr-admin-btn-light" style="margin-top:8px" onclick="trnSynchro(this)">Synchroniser maintenant</button><p class="trn-mini" style="margin-top:6px">Automatique toutes les 15 minutes, ≤ 2 requêtes par seconde vers Resend.</p></div>
      <div><b>Expéditeur des e-mails automatiques</b><p>${E(et.expediteur)}<br>Domaine authentifié (SPF, DKIM, DMARC).</p></div>
      <div><b>Mail collectif</b><p>Reste envoyé par l’API Gmail, avec ses propres modèles, quotas et suivi (rubrique « Mail collectif »). Il n’apparaît pas ici.</p></div>
      <div><b>Données conservées</b><p>Historique complet en base TerangaResto, même après expiration chez Resend. Codes OTP et liens de connexion masqués avant enregistrement.</p></div></div></section>`;
  }
  window.trnWebhook = async btn => { btn.disabled = true; btn.textContent = 'Installation…'; try { await fonction({action: 'installer_webhook'}); notice('Webhook Resend installé.'); } catch (e) { notice(e.message, true); } afficher(); };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', enregistrer); else enregistrer();
  setTimeout(enregistrer, 0);
})();
