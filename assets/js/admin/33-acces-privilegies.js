/* ============================================================
   ACCÈS PRIVILÉGIÉS (administration) — accès gratuits Starter / Premium, temporaires ou permanents.
   Serveur (migration 20261223_acces_privilegies) : tr_acces_priv_tableau, _liste, _rechercher, _creer,
   _modifier, _action, _historique, _fiche. Chaque appel est revérifié côté serveur (tr_exiger_admin_plateforme).
   L'exemption d'abonnement est appliquée par la base (projection de l'état commercial), jamais par le navigateur.
   ============================================================ */
(function () {
  'use strict';
  const S = window.trAccesPriv = {vue: 'tableau', page: 1, taille: 20, recherche: '', niveau: '', statut: '', type: '', carte: '',
    dateChamp: 'attribution', du: '', au: '', tri: 'attribue_le', sens: 'desc', ficheId: '', histPage: 1, histAction: '',
    tableau: null, liste: null, fiche: null, recherche_compte: null, ajout: null, minuteur: null};
  const E = v => (typeof trAdminEscape === 'function' ? trAdminEscape(v) : String(v == null ? '' : v).replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c])));
  const NIVEAUX = {starter: 'Starter', pro: 'Premium'};
  const TYPES = {artiste: 'Artiste', partenaire: 'Partenaire', test: 'Compte de test', invitation: 'Invitation spéciale', autre: 'Autre'};
  const STATUTS = {actif: ['Actif', 'good'], en_attente: ['En attente du compte', 'warn'], programme: ['Programmé', 'blue'], suspendu: ['Suspendu', 'warn'], expire: ['Expiré', 'bad'], retire: ['Retiré', '']};
  const ACTIONS = {creation: 'Création de l’accès', association_automatique: 'Association automatique au compte vérifié', modification_dates: 'Modification des dates',
    prolongation: 'Prolongation', passage_permanent: 'Passage en accès permanent', changement_niveau: 'Changement de niveau', changement_message: 'Changement du message',
    modification_infos: 'Modification des informations', suspension: 'Suspension', reactivation: 'Réactivation', retrait: 'Retrait du privilège',
    expiration: 'Expiration', alerte_30j: 'Alerte : fin dans 30 jours', alerte_7j: 'Alerte : fin dans 7 jours', paiement_conserve: 'Paiement réel conservé'};
  const MESSAGE_DEFAUT = 'Votre compte bénéficie d’un accès privilégié à TerangaResto. Vous profitez des fonctionnalités de votre niveau d’accès sans obligation de souscrire ou de renouveler un abonnement pendant la période qui vous a été accordée.';
  const DUREES = [[2, 'mois', '2 mois'], [7, 'mois', '7 mois'], [9, 'mois', '9 mois'], [1, 'ans', '1 an'], [2, 'ans', '2 ans'], [3, 'ans', '3 ans'], [4, 'ans', '4 ans'], [5, 'ans', '5 ans'], [6, 'ans', '6 ans']];
  const CARTES = [
    ['total', 'Comptes privilégiés', 'Tous les accès non retirés', 'blue'],
    ['associes', 'Comptes créés et vérifiés', 'Associés à une adresse vérifiée', 'teal'],
    ['en_attente', 'En attente de création', 'Invitations sans compte vérifié', 'warning'],
    ['actifs', 'Accès actifs', 'Exemption appliquée maintenant', 'success'],
    ['premium', 'Accès Premium', 'Niveau Premium accordé', 'premium'],
    ['starter', 'Accès Starter', 'Niveau Starter accordé', 'starter'],
    ['temporaires', 'Accès temporaires', 'Avec une date de fin', 'neutral'],
    ['permanents', 'Accès permanents', 'Sans date de fin', 'neutral'],
    ['suspendus', 'Accès suspendus', 'Règles normales pendant la suspension', 'warning'],
    ['expires', 'Accès expirés', 'Période accordée terminée', 'danger'],
    ['bientot', 'Expiration prochaine', 'Actifs, fin dans 30 jours ou moins', 'warning']];

  async function rpc(nom, args) {
    const {data, error} = await supabaseClient.rpc(nom, args || {});
    if (error) {
      const brut = String(error.message || 'Erreur serveur.');
      const e = new Error(/Could not find the function|does not exist|schema cache/i.test(brut) ? 'Fonctions serveur absentes : la migration « Accès privilégiés » n’est pas installée.' : brut);
      e.code = error.code; throw e;
    }
    return data;
  }
  const notice = (m, err) => { if (typeof trAdminSetNotice === 'function') trAdminSetNotice(m, true); if (typeof toast === 'function') toast(m, !!err); };
  const jour = v => (v ? (typeof trAdminDay === 'function' ? trAdminDay(String(v).length === 10 ? v + 'T12:00:00Z' : v) : v) : '—');
  const moment = v => (v ? (typeof trAdminDate === 'function' ? trAdminDate(v) : v) : '—');
  const argent = v => (typeof trAdminMoney === 'function' ? trAdminMoney(v) : String(v));
  const nb = v => new Intl.NumberFormat('fr-SN').format(Number(v) || 0);
  const chip = st => { const s = STATUTS[st] || [st || '—', '']; return `<span class="tr-admin-chip ${s[1]}">${E(s[0])}</span>`; };
  const niveauChip = n => `<span class="trap-niv trap-niv-${n === 'pro' ? 'pro' : 'starter'}">${E(NIVEAUX[n] || n)}</span>`;
  const aujourdhui = () => new Intl.DateTimeFormat('en-CA', {timeZone: 'Africa/Dakar'}).format(new Date());
  function finDuree(debut, valeur, unite) {   // miroir exact de tr__acces_priv_fin (dernier jour inclus)
    const [y, m, d] = String(debut).split('-').map(Number); if (!y || !(valeur >= 1)) return '';
    let Y = y, M = m - 1, D = d;
    if (unite === 'jours') { const t = new Date(Date.UTC(y, m - 1, d + valeur - 1)); return t.toISOString().slice(0, 10); }
    if (unite === 'mois') M += valeur; else if (unite === 'ans') Y += valeur; else return '';
    Y += Math.floor(M / 12); M = ((M % 12) + 12) % 12;
    D = Math.min(D, new Date(Date.UTC(Y, M + 1, 0)).getUTCDate());
    const t = new Date(Date.UTC(Y, M, D - 1)); return t.toISOString().slice(0, 10);
  }
  function dureeTexte(l) {
    if (l.permanent || !l.date_fin) return 'Permanent';
    const j = Number(l.duree_jours) || 0; if (j >= 365 && j % 365 <= 1) return `${Math.round(j / 365)} an${Math.round(j / 365) > 1 ? 's' : ''}`;
    if (j >= 28) { const mo = Math.round(j / 30.44); return `${mo} mois`; } return `${j} jour${j > 1 ? 's' : ''}`;
  }

  function styles() {
    if (document.getElementById('trapStyles')) return;
    const s = document.createElement('style'); s.id = 'trapStyles';
    s.textContent = `
    .trap-nav{display:flex;flex-wrap:wrap;gap:6px;margin:0 0 16px;padding:5px;border:1px solid var(--tr-admin-border,#e4eaf2);border-radius:14px;background:#fff;width:max-content;max-width:100%}
    .trap-nav button{border:0;background:transparent;border-radius:10px;padding:9px 14px;font:inherit;font-size:13px;font-weight:700;color:#475369;cursor:pointer}
    .trap-nav button[aria-current=page]{background:var(--tr-admin-navy,#111827);color:#fff}
    .trap-cards{display:grid;grid-template-columns:repeat(auto-fill,minmax(190px,1fr));gap:12px;margin-bottom:16px}
    .trap-card{all:unset;box-sizing:border-box;cursor:pointer;display:block}.trap-card:focus-visible .tr-admin-stat{outline:2px solid var(--tr-admin-blue,#356ae6);outline-offset:2px}
    .trap-card .tr-admin-stat{height:100%;transition:transform .12s,box-shadow .12s}.trap-card:hover .tr-admin-stat{transform:translateY(-2px);box-shadow:0 10px 24px rgba(22,39,69,.09)}
    .trap-card .trap-voir{font-size:10.5px;font-weight:750;color:var(--tr-admin-blue,#356ae6);margin-top:8px}
    .trap-grid2{display:grid;grid-template-columns:minmax(0,1.3fr) minmax(0,1fr);gap:16px;align-items:start}@media(max-width:980px){.trap-grid2{grid-template-columns:1fr}}
    .trap-niv{display:inline-flex;align-items:center;border-radius:999px;padding:4px 10px;font-size:10.5px;font-weight:800;letter-spacing:.02em}
    .trap-niv-pro{background:linear-gradient(135deg,#2b2140,#5b3fa3);color:#fff}.trap-niv-starter{background:#e8f0fd;color:#28599e}
    .trap-filtres{display:grid;grid-template-columns:minmax(200px,2fr) repeat(4,minmax(130px,1fr));gap:8px;margin-bottom:10px}
    .trap-filtres2{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin-bottom:12px;font-size:12.5px;color:#56627a}
    .trap-table th button{all:unset;cursor:pointer;font-weight:750;display:inline-flex;gap:4px;align-items:center}.trap-table th button:focus-visible{outline:2px solid #356ae6}
    .trap-table td{vertical-align:middle}.trap-table tr.trap-ligne{cursor:pointer}.trap-table tr.trap-ligne:hover td{background:#f7f9fc}
    .trap-actif-filtre{display:inline-flex;align-items:center;gap:6px;background:#eef3ff;color:#28599e;border-radius:999px;padding:5px 10px;font-weight:700;font-size:12px}
    .trap-actif-filtre button{all:unset;cursor:pointer;font-size:14px;line-height:1}
    .trap-form{display:grid;gap:14px}.trap-champ{display:grid;gap:6px;font-size:12.5px;font-weight:700;color:#2c3a52}
    .trap-champ input,.trap-champ select,.trap-champ textarea{font:inherit;font-weight:500;padding:10px 11px;border:1px solid var(--tr-admin-border,#dfe5ee);border-radius:10px;background:#fff;color:#111827;min-width:0}
    .trap-champ textarea{min-height:92px;resize:vertical}.trap-aide{font-size:11.5px;font-weight:500;color:#6b778b}
    .trap-2col{display:grid;grid-template-columns:1fr 1fr;gap:12px}@media(max-width:720px){.trap-2col,.trap-filtres{grid-template-columns:1fr}}
    .trap-choix{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:8px}
    .trap-choix button{border:1.5px solid var(--tr-admin-border,#dfe5ee);background:#fff;border-radius:12px;padding:11px 12px;text-align:left;font:inherit;cursor:pointer;color:#1d2740}
    .trap-choix button[aria-pressed=true]{border-color:var(--tr-admin-navy,#111827);box-shadow:0 0 0 2px rgba(17,24,39,.08);background:#f8fafc}
    .trap-choix b{display:block;font-size:13.5px}.trap-choix small{display:block;font-size:11.5px;color:#6b778b;margin-top:3px}
    .trap-pilules{display:flex;flex-wrap:wrap;gap:6px}.trap-pilules button{border:1px solid var(--tr-admin-border,#dfe5ee);background:#fff;border-radius:999px;padding:7px 12px;font:inherit;font-size:12.5px;font-weight:700;cursor:pointer;color:#30405a}
    .trap-pilules button[aria-pressed=true]{background:#111827;color:#fff;border-color:#111827}
    .trap-recap{border:1px dashed #c7d3e6;border-radius:12px;padding:12px 14px;background:#f8fbff;font-size:13px;line-height:1.6}
    .trap-compte{border-radius:12px;padding:12px 14px;font-size:13px;line-height:1.55}.trap-compte.ok{background:#e9f8f0;color:#135f3d}.trap-compte.attente{background:#fff6df;color:#7a5208}.trap-compte.alerte{background:#fdeced;color:#8f2731}
    .trap-message{border-radius:16px;padding:16px 18px;background:linear-gradient(135deg,#fbf6ec,#f3ead8);border:1px solid #ead9b8;color:#3b2a10}
    .trap-message h4{margin:0 0 6px;font-size:15px}.trap-message p{margin:0;font-size:13px;line-height:1.6}.trap-message small{display:block;margin-top:8px;font-size:12px;opacity:.8}
    .trap-entete{display:flex;flex-wrap:wrap;gap:14px;align-items:flex-start;justify-content:space-between;margin-bottom:14px}
    .trap-entete h3{margin:0;font-size:22px;letter-spacing:-.02em;color:#111827}.trap-entete p{margin:4px 0 0;color:#6b778b;font-size:13px}
    .trap-boutons{display:flex;flex-wrap:wrap;gap:8px}
    .trap-barres{display:grid;grid-template-columns:repeat(6,1fr);gap:8px;align-items:end;height:150px;padding-top:8px}
    .trap-barre{display:grid;gap:5px;justify-items:center;font-size:10.5px;color:#6b778b;height:100%;align-content:end}
    .trap-barre i{display:block;width:100%;max-width:46px;border-radius:8px 8px 3px 3px;background:linear-gradient(180deg,#5b3fa3,#356ae6);min-height:3px}
    .trap-modal-fond{position:fixed;inset:0;background:rgba(15,23,42,.45);display:grid;place-items:center;z-index:9990;padding:16px}
    .trap-modal{background:#fff;border-radius:18px;max-width:560px;width:100%;max-height:90vh;overflow:auto;padding:20px;box-shadow:0 30px 80px rgba(15,23,42,.35)}
    .trap-modal h3{margin:0 0 6px;font-size:18px}.trap-modal p{color:#56627a;font-size:13px;line-height:1.55}
    .trap-modal footer{display:flex;justify-content:flex-end;gap:8px;margin-top:16px}
    .tr-admin-btn.trap-danger{background:#c23b45;color:#fff;border-color:#c23b45}
    .trap-vide{padding:26px;text-align:center;color:#6b778b;font-size:13px}
    .trap-mini{font-size:11.5px;color:#6b778b}
    .trap-hist-val{font-family:ui-monospace,Menlo,Consolas,monospace;font-size:11px;color:#56627a;word-break:break-word}`;
    document.head.appendChild(s);
  }

  /* ---------- Enregistrement de la rubrique (sans modifier la console existante) ---------- */
  function enregistrer() {
    if (typeof TR_ADMIN_SECTIONS === 'undefined' || TR_ADMIN_SECTIONS.some(x => x.id === 'privileges')) return;
    const i = TR_ADMIN_SECTIONS.findIndex(x => x.id === 'subscriptions');
    TR_ADMIN_SECTIONS.splice(i >= 0 ? i + 1 : TR_ADMIN_SECTIONS.length, 0, {id: 'privileges', label: 'Accès privilégiés', icon: 'star', title: 'Accès privilégiés',
      subtitle: 'Accès gratuits Starter ou Premium, temporaires ou permanents, exemptés des règles commerciales d’abonnement. Exemption appliquée et vérifiée côté serveur.'});
    if (typeof trAdminRenderNav === 'function') trAdminRenderNav();
    if (typeof trAdminLoadSection === 'function') {
      const original = trAdminLoadSection;
      window.trAdminLoadSection = async function (section) {
        if (section !== 'privileges') { arreterMinuteur(); return original(section); }
        if (!trAdminSessionVerified) return;
        trAdminSetHeader('privileges'); trAdminSetNotice('', false);
        if (typeof trAdminSetSystemHealthVisibility === 'function') trAdminSetSystemHealthVisibility(section);
        await afficher();
      };
    }
  }

  function contenu() { return document.getElementById('trAdminContent'); }
  function nav() {
    const v = S.vue === 'fiche' ? 'liste' : S.vue;
    const b = (id, t) => `<button type="button" aria-current="${v === id ? 'page' : 'false'}" onclick="trapVue('${id}')">${t}</button>`;
    return `<nav class="trap-nav" aria-label="Accès privilégiés">${b('tableau', 'Tableau de bord')}${b('liste', 'Tous les accès')}${b('ajout', '+ Ajouter un accès')}${b('historique', 'Historique')}</nav>`;
  }
  function chargement() { const el = contenu(); if (el) el.innerHTML = nav() + '<div class="tr-admin-loading"><span class="tr-admin-spinner"></span><p>Chargement des données autorisées…</p></div>'; }
  function erreur(e) { const el = contenu(); if (el) el.innerHTML = nav() + `<section class="tr-admin-panel"><h2>Accès privilégiés indisponibles</h2><p class="tr-admin-muted" style="margin-top:8px">${E(e && e.message || e)}</p><button type="button" class="tr-admin-btn tr-admin-btn-light" onclick="trAdminRefresh()" style="margin-top:12px">Réessayer</button></section>`; }
  function arreterMinuteur() { if (S.minuteur) { clearInterval(S.minuteur); S.minuteur = null; } }

  async function afficher() {
    styles(); arreterMinuteur();
    try {
      if (S.vue === 'tableau') { chargement(); await vueTableau(); S.minuteur = setInterval(() => { if (document.hidden) return; /* onglet en arrière-plan : aucune requête */ if (trAdminState.section === 'privileges' && S.vue === 'tableau' && !document.querySelector('.trap-modal-fond')) vueTableau(true); else arreterMinuteur(); }, 60000); }
      else if (S.vue === 'liste') { chargement(); await vueListe(); }
      else if (S.vue === 'ajout') vueAjout();
      else if (S.vue === 'fiche') { chargement(); await vueFiche(); }
      else if (S.vue === 'historique') { chargement(); await vueHistorique(); }
    } catch (e) { erreur(e); }
  }
  window.trapVue = v => { S.vue = v; if (v === 'ajout') S.ajout = null; trAdminSetNotice('', false); afficher(); };

  /* ---------- Tableau de bord ---------- */
  async function vueTableau(silencieux) {
    const t = S.tableau = await rpc('tr_acces_priv_tableau');
    if (trAdminState.section !== 'privileges' || S.vue !== 'tableau') return;
    const cartes = CARTES.map(([cle, titre, aide, ton]) => `<button type="button" class="trap-card" onclick="trapCarte('${cle}')" aria-label="${E(titre)} : ${nb(t[cle])}. Ouvrir la liste">
      <div class="tr-admin-stat" data-tone="${ton}"><div class="tr-admin-stat-label">${E(titre)}</div><div class="tr-admin-stat-value">${nb(t[cle])}</div><div class="tr-admin-stat-hint">${E(aide)}</div><div class="trap-voir">Voir la liste →</div></div></button>`).join('');
    const extra = `<div class="trap-cards" style="grid-template-columns:repeat(auto-fill,minmax(220px,1fr))">
      <button type="button" class="trap-card" onclick="trapCarte('programmes')"><div class="tr-admin-stat" data-tone="blue"><div class="tr-admin-stat-label">Accès programmés</div><div class="tr-admin-stat-value">${nb(t.programmes)}</div><div class="tr-admin-stat-hint">Début dans le futur</div><div class="trap-voir">Voir la liste →</div></div></button>
      <button type="button" class="trap-card" onclick="trapCarte('retires')"><div class="tr-admin-stat" data-tone="neutral"><div class="tr-admin-stat-label">Privilèges retirés</div><div class="tr-admin-stat-value">${nb(t.retires)}</div><div class="tr-admin-stat-hint">Comptes et données conservés</div><div class="trap-voir">Voir la liste →</div></div></button>
      <div class="tr-admin-stat" data-tone="success"><div class="tr-admin-stat-label">Chiffre d’affaires des bénéficiaires actifs</div><div class="tr-admin-stat-value">${argent(t.ventes_beneficiaires && t.ventes_beneficiaires.chiffre_affaires)}</div><div class="tr-admin-stat-hint">${nb(t.ventes_beneficiaires && t.ventes_beneficiaires.ventes)} ventes (commandes non annulées)</div></div>
      <div class="tr-admin-stat" data-tone="premium"><div class="tr-admin-stat-label">Actifs par niveau</div><div class="tr-admin-stat-value">${nb(t.premium_actifs)} <span style="font-size:13px;font-weight:700;color:#6b778b">Premium</span> · ${nb(t.starter_actifs)} <span style="font-size:13px;font-weight:700;color:#6b778b">Starter</span></div><div class="tr-admin-stat-hint">Niveau effectivement appliqué</div></div></div>`;
    const ech = (t.echeances || []).length ? `<div class="tr-admin-table-wrap"><table class="trap-table"><thead><tr><th>Bénéficiaire</th><th>Niveau</th><th>Fin</th><th>Reste</th><th></th></tr></thead><tbody>${t.echeances.map(l => `<tr class="trap-ligne" onclick="trapOuvrir('${l.id}')"><td><strong>${E(l.restaurant || l.email)}</strong><div class="trap-mini">${E(l.email)}</div></td><td>${niveauChip(l.niveau)}</td><td>${jour(l.date_fin)}</td><td><span class="tr-admin-chip ${l.jours_restants <= 7 ? 'bad' : 'warn'}">${nb(l.jours_restants)} j</span></td><td><button type="button" class="tr-admin-btn tr-admin-btn-light" onclick="event.stopPropagation();trapOuvrir('${l.id}')">Prolonger…</button></td></tr>`).join('')}</tbody></table></div>`
      : '<div class="trap-vide">Aucun accès actif n’arrive à expiration dans les 30 prochains jours.</div>';
    const act = (t.activite || []).length ? `<div class="tr-admin-table-wrap"><table><thead><tr><th>Date</th><th>Opération</th></tr></thead><tbody>${t.activite.map(h => `<tr class="trap-ligne" onclick="trapOuvrir('${h.acces_id}')"><td>${moment(h.le)}</td><td><b>${E(ACTIONS[h.action] || h.action)}</b><div class="trap-mini">${E(h.restaurant || h.email)} · ${E(h.admin || 'Automatique')}</div></td></tr>`).join('')}</tbody></table></div>`
      : '<div class="trap-vide">Aucune opération pour le moment.</div>';
    const types = Object.entries(t.par_type || {}).map(([k, v]) => `<button type="button" class="tr-admin-btn tr-admin-btn-light" onclick="trapFiltreType('${k}')">${E(TYPES[k])} · <b>${nb(v)}</b></button>`).join(' ');
    const el = contenu(); if (!el) return;
    el.innerHTML = nav() + `<div class="trap-cards">${cartes}</div>${extra}
      <div class="trap-grid2">${trAdminPanel('Échéances à venir', ech, 'Alertes administratives à 30 et 7 jours. Aucune demande de paiement n’est envoyée au bénéficiaire.')}
      ${trAdminPanel('Activité récente', act, 'Dernières opérations sur les accès privilégiés.')}</div>
      ${trAdminPanel('Répartition par type de bénéficiaire', `<div class="trap-boutons">${types}</div>`, 'Accès non retirés. Cliquez pour filtrer la liste.')}
      <p class="tr-admin-muted">Chiffres calculés par la base à ${moment(t.calcule_le)} · actualisation automatique toutes les minutes.</p>`;
    if (silencieux) return;
  }
  window.trapCarte = cle => { Object.assign(S, {vue: 'liste', page: 1, carte: cle, statut: '', niveau: '', type: ''}); afficher(); };
  window.trapFiltreType = k => { Object.assign(S, {vue: 'liste', page: 1, carte: '', statut: '', niveau: '', type: k}); afficher(); };

  /* ---------- Tous les accès ---------- */
  async function vueListe() {
    const l = S.liste = await rpc('tr_acces_priv_liste', {p_page: S.page, p_taille: S.taille, p_recherche: S.recherche || null, p_niveau: S.niveau || null,
      p_statut: S.statut || null, p_type: S.type || null, p_carte: S.carte || null, p_date_champ: S.dateChamp, p_du: S.du || null, p_au: S.au || null, p_tri: S.tri, p_sens: S.sens});
    if (trAdminState.section !== 'privileges' || S.vue !== 'liste') return;
    const opt = (o, v, tous) => `<option value="">${tous}</option>` + Object.entries(o).map(([k, t]) => `<option value="${k}" ${v === k ? 'selected' : ''}>${E(Array.isArray(t) ? t[0] : t)}</option>`).join('');
    const col = (cle, t) => `<th><button type="button" onclick="trapTri('${cle}')">${t}${S.tri === cle ? (S.sens === 'asc' ? ' ▲' : ' ▼') : ''}</button></th>`;
    const carte = S.carte ? (CARTES.find(c => c[0] === S.carte) || [S.carte, S.carte === 'programmes' ? 'Accès programmés' : S.carte === 'retires' ? 'Privilèges retirés' : S.carte])[1] : '';
    const lignes = (l.lignes || []).map(r => `<tr class="trap-ligne" onclick="trapOuvrir('${r.id}')">
      <td><strong>${E(r.restaurant || '— compte non créé —')}</strong></td><td>${E(r.email)}${r.restaurant_id ? '' : ''}</td><td>${E(TYPES[r.type] || r.type)}</td><td>${niveauChip(r.niveau)}</td>
      <td>${jour(r.attribue_le)}</td><td>${jour(r.date_debut)}</td><td>${r.permanent ? '<span class="tr-admin-chip blue">Permanent</span>' : jour(r.date_fin)}</td><td>${E(dureeTexte(r))}</td>
      <td>${chip(r.statut)}${r.statut === 'actif' && r.jours_restants != null && r.jours_restants <= 30 ? `<div class="trap-mini">fin dans ${nb(r.jours_restants)} j</div>` : ''}</td>
      <td>${moment(r.derniere_connexion)}</td><td style="text-align:right">${argent(r.chiffre_affaires)}</td><td style="text-align:right">${nb(r.ventes)}</td>
      <td><button type="button" class="tr-admin-btn tr-admin-btn-light" onclick="event.stopPropagation();trapOuvrir('${r.id}')">Gérer</button></td></tr>`).join('');
    const pages = Math.max(1, Math.ceil((l.total || 0) / (l.taille || S.taille)));
    const el = contenu(); if (!el) return;
    el.innerHTML = nav() + `<section class="tr-admin-panel">
      <div class="trap-filtres">
        <input class="tr-admin-input" type="search" placeholder="Rechercher un restaurant ou une adresse e-mail" value="${E(S.recherche)}" onkeydown="if(event.key==='Enter'){trapFiltre('recherche',this.value)}" aria-label="Recherche">
        <select class="tr-admin-select" onchange="trapFiltre('niveau',this.value)" aria-label="Niveau">${opt(NIVEAUX, S.niveau, 'Tous les niveaux')}</select>
        <select class="tr-admin-select" onchange="trapFiltre('statut',this.value)" aria-label="Statut">${opt(STATUTS, S.statut, 'Tous les statuts')}</select>
        <select class="tr-admin-select" onchange="trapFiltre('type',this.value)" aria-label="Type">${opt(TYPES, S.type, 'Tous les types')}</select>
        <button type="button" class="tr-admin-btn tr-admin-btn-gold" onclick="trapVue('ajout')">+ Ajouter un accès</button>
      </div>
      <div class="trap-filtres2">Date
        <select class="tr-admin-select" onchange="trapFiltre('dateChamp',this.value)" aria-label="Champ de date"><option value="attribution" ${S.dateChamp === 'attribution' ? 'selected' : ''}>d’attribution</option><option value="debut" ${S.dateChamp === 'debut' ? 'selected' : ''}>de début</option><option value="fin" ${S.dateChamp === 'fin' ? 'selected' : ''}>de fin</option></select>
        du <input class="tr-admin-input" type="date" value="${E(S.du)}" onchange="trapFiltre('du',this.value)" aria-label="Du"> au <input class="tr-admin-input" type="date" value="${E(S.au)}" onchange="trapFiltre('au',this.value)" aria-label="Au">
        ${carte ? `<span class="trap-actif-filtre">${E(carte)} <button type="button" aria-label="Retirer ce filtre" onclick="trapFiltre('carte','')">×</button></span>` : ''}
        ${(S.recherche || S.niveau || S.statut || S.type || S.du || S.au || S.carte) ? `<button type="button" class="tr-admin-btn tr-admin-btn-light" onclick="trapReinit()">Réinitialiser les filtres</button>` : ''}
        <span style="margin-left:auto"><b>${nb(l.total)}</b> accès</span>
      </div>
      ${lignes ? `<div class="tr-admin-table-wrap"><table class="trap-table"><thead><tr>${col('restaurant', 'Restaurant / bénéficiaire')}${col('email', 'Adresse e-mail')}${col('type', 'Type')}${col('niveau', 'Niveau')}${col('attribue_le', 'Attribution')}${col('date_debut', 'Début')}${col('date_fin', 'Fin')}${col('duree', 'Durée')}${col('statut', 'Statut')}${col('derniere_connexion', 'Dernière connexion')}${col('chiffre_affaires', 'Chiffre d’affaires')}${col('ventes', 'Ventes')}<th>Actions</th></tr></thead><tbody>${lignes}</tbody></table></div>`
        : `<div class="trap-vide">Aucun accès ne correspond à ces critères.<br><button type="button" class="tr-admin-btn tr-admin-btn-gold" style="margin-top:10px" onclick="trapVue('ajout')">Ajouter un accès privilégié</button></div>`}
      <div class="tr-admin-pagination" style="display:flex;gap:8px;align-items:center;justify-content:flex-end;margin-top:12px">
        <button type="button" class="tr-admin-btn tr-admin-btn-light" ${S.page <= 1 ? 'disabled' : ''} onclick="trapPage(${S.page - 1})">Précédent</button><span class="tr-admin-muted">Page ${S.page} / ${pages}</span>
        <button type="button" class="tr-admin-btn tr-admin-btn-light" ${S.page >= pages ? 'disabled' : ''} onclick="trapPage(${S.page + 1})">Suivant</button></div>
      <p class="tr-admin-muted" style="margin-top:8px">Chiffre d’affaires et ventes : commandes non annulées, comme dans l’espace restaurant. Dernière connexion : compte du propriétaire.</p></section>`;
  }
  window.trapFiltre = (k, v) => { S[k] = v; S.page = 1; afficher(); };
  window.trapReinit = () => { Object.assign(S, {recherche: '', niveau: '', statut: '', type: '', carte: '', du: '', au: '', page: 1}); afficher(); };
  window.trapTri = k => { if (S.tri === k) S.sens = S.sens === 'asc' ? 'desc' : 'asc'; else { S.tri = k; S.sens = ['restaurant', 'email', 'type', 'niveau', 'statut'].includes(k) ? 'asc' : 'desc'; } afficher(); };
  window.trapPage = p => { S.page = Math.max(1, p); afficher(); };
  window.trapOuvrir = id => { S.vue = 'fiche'; S.ficheId = id; afficher(); };

  /* ---------- Ajouter un accès ---------- */
  function ajoutEtat() {
    if (!S.ajout) S.ajout = {email: '', compte: null, restaurant_id: '', type: 'partenaire', niveau: 'pro', date_debut: aujourdhui(), mode_fin: 'duree', duree_valeur: 1, duree_unite: 'ans',
      date_fin: '', note: '', message_titre: 'Accès privilégié TerangaResto', message_texte: MESSAGE_DEFAUT, message_info: '', message_actif: true, confirmer: false, envoi: false, erreur: ''};
    return S.ajout;
  }
  function finCalculee(a) {
    if (a.mode_fin === 'permanent') return null;
    if (a.mode_fin === 'date') return a.date_fin || '';
    return finDuree(a.date_debut, Number(a.duree_valeur), a.duree_unite);
  }
  function vueAjout() {
    const a = ajoutEtat(); const c = a.compte;
    let compte = '';
    if (c && c.valide === false) compte = `<div class="trap-compte alerte">Adresse e-mail invalide.</div>`;
    else if (c && !c.compte_existe) compte = `<div class="trap-compte attente"><b>Aucun compte pour cette adresse.</b> L’accès sera enregistré <b>en attente</b> et associé automatiquement dès que le propriétaire aura créé son compte, <b>vérifié son adresse</b> et créé son restaurant.${c.invitation_en_attente ? '<br><b>Attention : une invitation est déjà en attente pour cette adresse.</b>' : ''}</div>`;
    else if (c && !c.email_verifie) compte = `<div class="trap-compte attente"><b>Compte existant, adresse non vérifiée.</b> Par sécurité, l’accès restera en attente jusqu’à la vérification de l’adresse.</div>`;
    else if (c && !(c.restaurants || []).length) compte = `<div class="trap-compte attente"><b>Compte vérifié sans restaurant.</b> L’accès sera associé dès la création de son restaurant.</div>`;
    else if (c) compte = `<div class="trap-compte ok"><b>Compte vérifié.</b> Choisissez le restaurant concerné :<div style="display:grid;gap:6px;margin-top:8px">${c.restaurants.map((r, i) => `<label style="display:flex;gap:8px;align-items:center;font-weight:600"><input type="radio" name="trapResto" value="${r.id}" ${(a.restaurant_id ? a.restaurant_id === r.id : i === 0) ? 'checked' : ''} ${r.privilege ? 'disabled' : ''} onchange="trapAjout('restaurant_id',this.value)"> ${E(r.nom)} <span class="trap-mini">· ${E(typeof trAdminPlanLabel === 'function' ? trAdminPlanLabel(r.formule) : r.formule)} · ${E(r.statut)}${r.fin ? ' jusqu’au ' + jour(r.fin) : ''}</span>${r.privilege ? ` <span class="tr-admin-chip warn">Déjà privilégié (${E((STATUTS[r.privilege] || [r.privilege])[0])})</span>` : ''}${r.abonnement_payant_actif ? ' <span class="tr-admin-chip blue">Abonnement payé en cours</span>' : ''}</label>`).join('')}</div></div>`;
    const fin = finCalculee(a);
    const paye = c && (c.restaurants || []).find(r => r.id === (a.restaurant_id || (c.restaurants[0] || {}).id) && r.abonnement_payant_actif);
    const el = contenu(); if (!el) return;
    el.innerHTML = nav() + `<div class="trap-grid2"><section class="tr-admin-panel"><div class="tr-admin-panel-head"><div><h2>Attribuer un accès privilégié</h2><p class="tr-admin-muted">Le bénéficiaire obtient les vraies fonctionnalités du niveau choisi, sans obligation d’abonnement pendant la période accordée.</p></div></div>
      <div class="trap-form">
        <div class="trap-champ">Adresse e-mail du bénéficiaire
          <div style="display:flex;gap:8px"><input type="email" id="trapEmail" value="${E(a.email)}" placeholder="exemple@domaine.com" style="flex:1" oninput="trapAjout('email',this.value,true)" onkeydown="if(event.key==='Enter'){event.preventDefault();trapVerifier()}">
          <button type="button" class="tr-admin-btn tr-admin-btn-light" onclick="trapVerifier()">Vérifier le compte</button></div>
          <span class="trap-aide">Compte existant ou adresse pas encore inscrite : les deux sont possibles.</span></div>
        ${compte}
        <div class="trap-champ">Type de bénéficiaire<div class="trap-pilules">${Object.entries(TYPES).map(([k, t]) => `<button type="button" aria-pressed="${a.type === k}" onclick="trapAjout('type','${k}')">${E(t)}</button>`).join('')}</div></div>
        <div class="trap-champ">Niveau accordé<div class="trap-choix" style="grid-template-columns:1fr 1fr">
          <button type="button" aria-pressed="${a.niveau === 'starter'}" onclick="trapAjout('niveau','starter')"><b>Starter</b><small>Fonctionnalités du forfait Starter existant</small></button>
          <button type="button" aria-pressed="${a.niveau === 'pro'}" onclick="trapAjout('niveau','pro')"><b>Premium</b><small>Toutes les fonctionnalités Premium existantes</small></button></div></div>
        <div class="trap-2col"><label class="trap-champ">Date de début<input type="date" value="${E(a.date_debut)}" onchange="trapAjout('date_debut',this.value)"></label>
          <div class="trap-champ">Fin de l’accès<div class="trap-pilules"><button type="button" aria-pressed="${a.mode_fin === 'duree'}" onclick="trapAjout('mode_fin','duree')">Durée</button><button type="button" aria-pressed="${a.mode_fin === 'date'}" onclick="trapAjout('mode_fin','date')">Date précise</button><button type="button" aria-pressed="${a.mode_fin === 'permanent'}" onclick="trapAjout('mode_fin','permanent')">Permanent</button></div></div></div>
        ${a.mode_fin === 'duree' ? `<div class="trap-champ">Durée<div class="trap-pilules">${DUREES.map(([v, u, t]) => `<button type="button" aria-pressed="${Number(a.duree_valeur) === v && a.duree_unite === u}" onclick="trapDuree(${v},'${u}')">${t}</button>`).join('')}</div>
          <div style="display:flex;gap:8px;align-items:center;margin-top:6px"><span class="trap-aide">Personnalisée :</span><input type="number" min="1" max="36500" value="${E(a.duree_valeur)}" style="width:110px" onchange="trapAjout('duree_valeur',this.value)"><select onchange="trapAjout('duree_unite',this.value)"><option value="jours" ${a.duree_unite === 'jours' ? 'selected' : ''}>jours</option><option value="mois" ${a.duree_unite === 'mois' ? 'selected' : ''}>mois</option><option value="ans" ${a.duree_unite === 'ans' ? 'selected' : ''}>ans</option></select></div></div>` : ''}
        ${a.mode_fin === 'date' ? `<label class="trap-champ">Date de fin (dernier jour inclus)<input type="date" min="${E(a.date_debut)}" value="${E(a.date_fin)}" onchange="trapAjout('date_fin',this.value)"></label>` : ''}
        <label class="trap-champ">Note administrative (privée)<textarea maxlength="2000" oninput="trapAjout('note',this.value,true)" placeholder="Contexte, accord, contact…">${E(a.note)}</textarea></label>
      </div></section>
      <section class="tr-admin-panel"><div class="tr-admin-panel-head"><div><h2>Message du bénéficiaire</h2><p class="tr-admin-muted">Affiché uniquement dans Paiements → Gérer mon paiement (page Abonnement), tout en haut.</p></div></div>
        <div class="trap-form">
          <label class="trap-champ">Titre<input maxlength="160" value="${E(a.message_titre)}" oninput="trapAjout('message_titre',this.value,true);trapApercuMsg()"></label>
          <label class="trap-champ">Contenu<textarea maxlength="2000" oninput="trapAjout('message_texte',this.value,true);trapApercuMsg()">${E(a.message_texte)}</textarea></label>
          <label class="trap-champ">Information complémentaire (facultatif)<input maxlength="300" value="${E(a.message_info)}" placeholder="Ex. : Offert dans le cadre de notre partenariat" oninput="trapAjout('message_info',this.value,true);trapApercuMsg()"></label>
          <label style="display:flex;gap:8px;align-items:center;font-size:13px;font-weight:600"><input type="checkbox" ${a.message_actif ? 'checked' : ''} onchange="trapAjout('message_actif',this.checked,true);trapApercuMsg()"> Afficher ce message au bénéficiaire</label>
          <div id="trapApercuMsg">${apercuMessage(a)}</div>
          <div class="trap-recap"><b>Récapitulatif</b><br>${E(a.email || '— adresse à saisir —')} · ${E(TYPES[a.type])} · <b>${E(NIVEAUX[a.niveau])}</b><br>Du <b>${jour(a.date_debut)}</b> ${fin === null ? '— <b>accès permanent</b>' : fin ? `au <b>${jour(fin)}</b> inclus` : '— <b>date de fin à préciser</b>'}</div>
          ${paye ? `<label class="trap-compte attente" style="display:flex;gap:8px;align-items:flex-start"><input type="checkbox" ${a.confirmer ? 'checked' : ''} onchange="trapAjout('confirmer',this.checked,true)"> <span>Ce restaurant a un <b>abonnement payé en cours</b>. Je confirme l’attribution : son abonnement payé est conservé et réappliqué à la fin du privilège.</span></label>` : ''}
          ${a.erreur ? `<div class="trap-compte alerte">${E(a.erreur)}</div>` : ''}
          <div class="trap-boutons"><button type="button" class="tr-admin-btn tr-admin-btn-gold" ${a.envoi ? 'disabled' : ''} onclick="trapCreer()">${a.envoi ? 'Enregistrement…' : 'Attribuer l’accès privilégié'}</button><button type="button" class="tr-admin-btn tr-admin-btn-light" onclick="trapVue('liste')">Annuler</button></div>
        </div></section></div>`;
  }
  function apercuMessage(a) {
    if (!a.message_actif) return '<p class="trap-mini">Message désactivé : rien ne sera affiché au bénéficiaire.</p>';
    return `<div class="trap-message"><h4>★ ${E(a.message_titre || 'Accès privilégié TerangaResto')}</h4><p>${E(a.message_texte || MESSAGE_DEFAUT)}</p>${a.message_info ? `<small>${E(a.message_info)}</small>` : ''}</div>`;
  }
  window.trapApercuMsg = () => { const el = document.getElementById('trapApercuMsg'); if (el) el.innerHTML = apercuMessage(ajoutEtat()); };
  window.trapAjout = (k, v, sansRedessin) => { const a = ajoutEtat(); a[k] = v; a.erreur = ''; if (k === 'email') { a.compte = null; a.restaurant_id = ''; } if (!sansRedessin) vueAjout(); };
  window.trapDuree = (v, u) => { const a = ajoutEtat(); a.duree_valeur = v; a.duree_unite = u; vueAjout(); };
  window.trapVerifier = async () => {
    const a = ajoutEtat(); const champ = document.getElementById('trapEmail'); if (champ) a.email = champ.value;
    if (!a.email.trim()) { a.erreur = 'Saisissez une adresse e-mail.'; return vueAjout(); }
    try { a.compte = await rpc('tr_acces_priv_rechercher', {p_email: a.email}); a.restaurant_id = ((a.compte.restaurants || []).find(r => !r.privilege) || {}).id || ''; a.erreur = ''; }
    catch (e) { a.erreur = e.message; }
    vueAjout();
  };
  window.trapCreer = async () => {
    const a = ajoutEtat(); const champ = document.getElementById('trapEmail'); if (champ) a.email = champ.value;
    if (!a.compte || a.compte.email !== a.email.trim().toLowerCase()) { await window.trapVerifier(); if (!a.compte || a.compte.valide === false) return; }
    if (a.mode_fin === 'date' && !a.date_fin) { a.erreur = 'Indiquez la date de fin.'; return vueAjout(); }
    a.envoi = true; vueAjout();
    try {
      const r = await rpc('tr_acces_priv_creer', {p: {email: a.email, restaurant_id: a.restaurant_id || null, type: a.type, niveau: a.niveau, date_debut: a.date_debut,
        mode_fin: a.mode_fin, date_fin: a.date_fin, duree_valeur: Number(a.duree_valeur), duree_unite: a.duree_unite, note: a.note,
        message_titre: a.message_titre, message_texte: a.message_texte, message_info: a.message_info, message_actif: a.message_actif, confirmer_abonnement_payant: !!a.confirmer}});
      S.ajout = null;
      notice(r.statut === 'en_attente' ? 'Accès enregistré en attente : il sera associé dès la vérification du compte.' : `Accès ${NIVEAUX[r.niveau]} attribué à ${r.restaurant || r.email}.`);
      window.trapOuvrir(r.id);
    } catch (e) {
      a.envoi = false; a.erreur = /CONFIRMATION_REQUISE/.test(e.message) ? 'Ce restaurant a un abonnement payé en cours : cochez la confirmation ci-dessus.' : e.message.replace(/^DOUBLON : /, 'Doublon : ');
      vueAjout();
    }
  };

  /* ---------- Fiche du bénéficiaire ---------- */
  async function vueFiche() {
    const f = S.fiche = await rpc('tr_acces_priv_fiche', {p_id: S.ficheId});
    if (trAdminState.section !== 'privileges' || S.vue !== 'fiche') return;
    const a = f.acces, r = f.restaurant, s = f.stats, c = f.compte;
    const item = (t, v) => `<div class="tr-admin-detail-item"><span>${E(t)}</span><strong>${v}</strong></div>`;
    const actifOuProg = ['actif', 'programme', 'en_attente', 'expire'].includes(a.statut);
    const boutons = a.statut === 'retire'
      ? `<button type="button" class="tr-admin-btn tr-admin-btn-gold" onclick="trapAction('reactiver')">Réactiver le privilège</button>`
      : `<button type="button" class="tr-admin-btn tr-admin-btn-light" onclick="trapModale('modifier')">Modifier</button>
         ${a.permanent ? '' : `<button type="button" class="tr-admin-btn tr-admin-btn-gold" onclick="trapModale('prolonger')">Prolonger</button><button type="button" class="tr-admin-btn tr-admin-btn-light" onclick="trapConfirmer('permanent')">Rendre permanent</button>`}
         <button type="button" class="tr-admin-btn tr-admin-btn-light" onclick="trapModale('message')">Message</button>
         ${a.statut_admin === 'suspendu' ? `<button type="button" class="tr-admin-btn tr-admin-btn-gold" onclick="trapAction('reactiver')">Réactiver</button>` : actifOuProg ? `<button type="button" class="tr-admin-btn tr-admin-btn-light" onclick="trapConfirmer('suspendre')">Suspendre</button>` : ''}
         <button type="button" class="tr-admin-btn trap-danger" onclick="trapConfirmer('retirer')">Retirer le privilège</button>`;
    const evo = f.evolution || []; const max = Math.max(1, ...evo.map(x => Number(x.ca) || 0));
    const barres = evo.length ? `<div class="trap-barres">${evo.map(x => `<div class="trap-barre" title="${E(x.mois)} : ${argent(x.ca)} · ${nb(x.ventes)} ventes"><span>${Number(x.ca) ? nb(Math.round(x.ca / 1000)) + ' k' : '0'}</span><i style="height:${Math.max(2, Math.round((Number(x.ca) || 0) / max * 110))}px"></i><span>${E(new Intl.DateTimeFormat('fr-SN', {month: 'short', timeZone: 'UTC'}).format(new Date(x.mois + '-15T00:00:00Z')))}</span></div>`).join('')}</div>` : '<div class="trap-vide">Aucune donnée.</div>';
    const ops = (f.dernieres_operations || []).length ? `<div class="tr-admin-table-wrap"><table><thead><tr><th>Date</th><th>Commande</th><th>Montant</th><th>Statut</th></tr></thead><tbody>${f.dernieres_operations.map(o => `<tr><td>${moment(o.le)}</td><td>#${E(o.numero)}${o.type ? ` <span class="trap-mini">${E(o.type)}</span>` : ''}</td><td>${argent(o.montant)}</td><td>${typeof trAdminStatus === 'function' && ['completed', 'cancelled'].includes(o.statut) ? `<span class="tr-admin-chip ${o.statut === 'completed' ? 'good' : 'bad'}">${o.statut === 'completed' ? 'Terminée' : 'Annulée'}</span>` : `<span class="tr-admin-chip">${E({new: 'Nouvelle', preparing: 'En préparation', ready: 'Prête', delivering: 'En livraison'}[o.statut] || o.statut)}</span>`}</td></tr>`).join('')}</tbody></table></div>` : '<div class="trap-vide">Aucune commande.</div>';
    const stat = (t, v, h, ton) => `<div class="tr-admin-stat" data-tone="${ton || 'blue'}"><div class="tr-admin-stat-label">${E(t)}</div><div class="tr-admin-stat-value">${v}</div>${h ? `<div class="tr-admin-stat-hint">${E(h)}</div>` : ''}</div>`;
    const stats = s ? `<div class="trap-cards">${stat('Chiffre d’affaires total', argent(s.ca_total), 'Commandes non annulées', 'success')}${stat('Aujourd’hui', argent(s.ca_jour), 'Heure de Dakar', 'success')}${stat('Ce mois-ci', argent(s.ca_mois), '', 'success')}${stat('Cette année', argent(s.ca_annee), '', 'success')}
        ${stat('Ventes', nb(s.ventes), 'Commandes non annulées')}${stat('Commandes', nb(s.commandes), `${nb(s.en_cours)} en cours`)}${stat('Terminées', nb(s.terminees), '', 'success')}${stat('Annulées', nb(s.annulees), '', 'danger')}
        ${stat('Visiteurs', 'Non mesuré', 'Aucune mesure de visites par restaurant n’existe : aucun chiffre estimé', 'neutral')}${stat('Produits', nb(s.produits), '', 'neutral')}${stat('Catégories', nb(s.categories), '', 'neutral')}${stat('Personnel', nb(s.personnel), (s.personnel_liste || []).map(p => p.nom).slice(0, 3).join(', '), 'neutral')}</div>`
      : '<div class="trap-vide">Le compte n’est pas encore créé ou vérifié : les statistiques apparaîtront après l’association.</div>';
    const histo = historiqueTable(f.historique, true);
    const el = contenu(); if (!el) return;
    el.innerHTML = nav() + `<div style="margin-bottom:12px"><button type="button" class="tr-admin-btn tr-admin-btn-light" onclick="trapVue('liste')">← Tous les accès</button></div>
      <section class="tr-admin-panel"><div class="trap-entete"><div><h3>${E(r ? r.nom : a.email)}</h3><p>${E(a.email)} · ${E(TYPES[a.type] || a.type)}</p>
        <div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:8px">${chip(a.statut)} ${niveauChip(a.niveau)} ${a.permanent ? '<span class="tr-admin-chip blue">Permanent</span>' : a.statut === 'actif' ? `<span class="tr-admin-chip ${a.jours_restants <= 7 ? 'bad' : a.jours_restants <= 30 ? 'warn' : ''}">Fin dans ${nb(a.jours_restants)} j</span>` : ''}
        ${r ? (r.en_ligne ? '<span class="tr-admin-chip good">● En ligne</span>' : '<span class="tr-admin-chip">Hors ligne</span>') : ''}</div></div>
        <div class="trap-boutons">${boutons}</div></div>
        ${a.statut === 'suspendu' ? '<div class="trap-compte attente" style="margin-bottom:12px">Privilège suspendu : les règles normales d’abonnement s’appliquent tant que la suspension est active. Les données du restaurant restent intactes.</div>' : ''}
        ${a.statut === 'expire' ? '<div class="trap-compte alerte" style="margin-bottom:12px">Période accordée terminée : le restaurant est revenu aux règles normales d’abonnement (aucune donnée supprimée). Vous pouvez prolonger l’accès.</div>' : ''}
        ${a.statut === 'en_attente' ? '<div class="trap-compte attente" style="margin-bottom:12px">En attente : associé automatiquement dès que le propriétaire de cette adresse aura un compte vérifié et un restaurant.</div>' : ''}
        <div class="tr-admin-detail-grid">${item('Nom du restaurant', E(r ? r.nom : '—'))}${item('Adresse e-mail', E(a.email))}${item('Identifiant du compte', `<span class="trap-hist-val">${E(c && c.id || '—')}</span>`)}${item('Type de bénéficiaire', E(TYPES[a.type] || a.type))}
          ${item('Compte créé le', moment(c && c.inscrit_le))}${item('Restaurant créé le', moment(r && r.cree_le))}${item('Privilège attribué le', moment(a.attribue_le))}${item('Attribué par', E(a.attribue_par || '—'))}
          ${item('Date de début', jour(a.date_debut))}${item('Date de fin', a.permanent ? 'Permanent' : jour(a.date_fin) + ' (inclus)')}${item('Durée', E(dureeTexte(a)))}${item('Niveau', E(NIVEAUX[a.niveau]))}
          ${item('Statut', E((STATUTS[a.statut] || [a.statut])[0]))}${item('Adresse vérifiée', c && c.email_verifie ? 'Oui' : 'Non')}${item('Dernière connexion', moment(c && c.derniere_connexion))}${item('Dernière activité dans l’espace', moment(r && r.dernier_signal))}</div>
        ${a.note ? `<p class="tr-admin-muted" style="margin-top:12px"><b>Note administrative :</b> ${E(a.note)}</p>` : ''}</section>
      ${trAdminPanel('Informations commerciales et statistiques', stats, 'Calculées par la base à partir des commandes, produits, catégories et personnel réels du restaurant.')}
      <div class="trap-grid2">${trAdminPanel('Évolution du chiffre d’affaires (6 mois)', barres, 'Commandes non annulées, par mois (heure de Dakar).')}${trAdminPanel('Dernières opérations', ops, 'Dix dernières commandes (sans données personnelles des clients).')}</div>
      ${trAdminPanel('Message affiché au bénéficiaire', a.message_actif ? apercuMessage({message_actif: true, message_titre: a.message_titre, message_texte: a.message_texte, message_info: a.message_info}) : '<p class="tr-admin-muted">Message désactivé.</p>', 'Visible uniquement dans Paiements → Gérer mon paiement (page Abonnement).')}
      ${trAdminPanel('Historique de l’accès', histo, 'Toutes les opérations : administrateur responsable, date et valeurs modifiées.')}`;
  }
  const CLES = {date_debut: 'Début', date_fin: 'Fin', niveau: 'Niveau', type: 'Type', statut: 'Statut', titre: 'Titre', texte: 'Texte', info: 'Information', actif: 'Message affiché',
    note: 'Note', jours_restants: 'Jours restants', restaurant_id: 'Restaurant', email: 'Adresse', permanent: 'Permanent', plan: 'Forfait', subscription_status: 'Abonnement', current_period_end: 'Fin de période'};
  const GARDER = ['email', 'restaurant', 'type', 'niveau', 'date_debut', 'date_fin', 'statut', 'titre', 'texte', 'info', 'actif', 'note', 'jours_restants', 'plan', 'subscription_status', 'current_period_end'];
  function val(k, v) {
    if (v === null || v === undefined || v === '') return k === 'date_fin' ? 'permanent' : '—';
    if (k === 'niveau' || k === 'plan') return NIVEAUX[v] || (v === 'free' ? 'Gratuit' : v);
    if (k === 'type') return TYPES[v] || v; if (k === 'statut') return (STATUTS[v] || [v])[0];
    if (typeof v === 'boolean') return v ? 'oui' : 'non';
    if (/^\d{4}-\d{2}-\d{2}/.test(String(v))) return jour(String(v).slice(0, 10));
    const t = String(v); return t.length > 80 ? t.slice(0, 80) + '…' : t;
  }
  function valeurs(o) { if (!o) return ''; return Object.entries(o).filter(([k]) => GARDER.includes(k)).map(([k, v]) => `${CLES[k] || k} : ${val(k, v)}`).join(' · '); }
  function historiqueTable(h, compact) {
    const lignes = (h && h.lignes) || [];
    if (!lignes.length) return '<div class="trap-vide">Aucune opération.</div>';
    return `<div class="tr-admin-table-wrap"><table><thead><tr><th>Date</th><th>Opération</th>${compact ? '' : '<th>Bénéficiaire</th>'}<th>Responsable</th><th>Avant → Après</th></tr></thead><tbody>${lignes.map(x => `<tr ${compact ? '' : `class="trap-ligne" onclick="trapOuvrir('${x.acces_id}')"`}><td>${moment(x.le)}</td><td><b>${E(ACTIONS[x.action] || x.action)}</b>${x.details ? `<div class="trap-mini">${E(x.details)}</div>` : ''}</td>${compact ? '' : `<td>${E(x.restaurant || x.email)}</td>`}<td>${E(x.admin || 'Automatique (serveur)')}</td><td><div class="trap-hist-val">${E(valeurs(x.avant))}${x.avant || x.apres ? ' → ' : ''}${E(valeurs(x.apres))}</div></td></tr>`).join('')}</tbody></table></div>${h.total > lignes.length && compact ? `<p class="tr-admin-muted">${nb(h.total)} opérations au total — voir l’onglet Historique.</p>` : ''}`;
  }

  /* ---------- Actions et fenêtres ---------- */
  function modale(html) {
    fermer(); const hote = document.getElementById('view-admin-console') || document.body;
    hote.insertAdjacentHTML('beforeend', `<div class="trap-modal-fond" id="trapModale" role="dialog" aria-modal="true" onclick="if(event.target===this)trapFermer()"><div class="trap-modal">${html}</div></div>`);
    const premier = document.querySelector('#trapModale input, #trapModale select, #trapModale textarea, #trapModale button'); if (premier) premier.focus();
  }
  function fermer() { const m = document.getElementById('trapModale'); if (m) m.remove(); }
  window.trapFermer = fermer;
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && document.getElementById('trapModale')) fermer(); });
  window.trapConfirmer = act => {
    const a = S.fiche.acces, nom = E(S.fiche.restaurant ? S.fiche.restaurant.nom : a.email);
    const t = {retirer: ['Retirer le privilège ?', `Le régime privilégié de <b>${nom}</b> prend fin immédiatement et les règles normales d’abonnement sont réappliquées (état commercial d’origine, ou abonnement payé s’il en existe un). <b>Le compte restaurant, ses commandes, produits, catégories, ventes et utilisateurs ne sont jamais supprimés.</b>`, 'Retirer le privilège', 'trap-danger'],
      suspendre: ['Suspendre le privilège ?', `Tant que la suspension est active, <b>${nom}</b> repasse aux règles normales d’abonnement. Vous pourrez réactiver le privilège à tout moment. Aucune donnée n’est modifiée.`, 'Suspendre', 'tr-admin-btn-gold'],
      permanent: ['Rendre l’accès permanent ?', `L’accès de <b>${nom}</b> n’aura plus de date de fin.`, 'Rendre permanent', 'tr-admin-btn-gold']}[act];
    modale(`<h3>${t[0]}</h3><p>${t[1]}</p>${act !== 'permanent' ? '<label class="trap-champ" style="margin-top:10px">Motif (facultatif, conservé dans l’historique)<input id="trapMotif" maxlength="300"></label>' : ''}
      <footer><button type="button" class="tr-admin-btn tr-admin-btn-light" onclick="trapFermer()">Annuler</button><button type="button" class="tr-admin-btn ${t[3]}" onclick="trapAction('${act}')">${t[2]}</button></footer>`);
  };
  window.trapAction = async (act, extra) => {
    const motif = (document.getElementById('trapMotif') || {}).value || '';
    try {
      await rpc('tr_acces_priv_action', {p_id: S.ficheId, p_action: act, p: Object.assign({motif}, extra || {})});
      fermer(); notice({retirer: 'Privilège retiré. Compte et données conservés.', suspendre: 'Privilège suspendu.', reactiver: 'Privilège réactivé.', prolonger: 'Accès prolongé sans interruption.', permanent: 'Accès rendu permanent.'}[act] || 'Enregistré.');
      await vueFiche();
    } catch (e) { const err = document.getElementById('trapErreurModale'); if (err) { err.textContent = e.message; err.hidden = false; } else { fermer(); notice(e.message, true); } }
  };
  window.trapModale = type => {
    const a = S.fiche.acces;
    if (type === 'prolonger') {
      modale(`<h3>Prolonger l’accès</h3><p>Fin actuelle : <b>${jour(a.date_fin)}</b>. La prolongation démarre le lendemain de la fin actuelle (ou aujourd’hui si l’accès a déjà expiré) : aucune interruption de service.</p>
        <div class="trap-pilules" style="margin:10px 0">${DUREES.map(([v, u, t]) => `<button type="button" onclick="trapProlonger(${v},'${u}')">+ ${t}</button>`).join('')}</div>
        <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap"><span class="trap-aide">Personnalisée : +</span><input id="trapProV" type="number" min="1" value="1" style="width:90px" class="tr-admin-input"><select id="trapProU" class="tr-admin-select"><option value="jours">jours</option><option value="mois" selected>mois</option><option value="ans">ans</option></select>
        <button type="button" class="tr-admin-btn tr-admin-btn-gold" onclick="trapProlonger(Number(document.getElementById('trapProV').value),document.getElementById('trapProU').value)">Prolonger</button></div>
        <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-top:10px"><span class="trap-aide">Ou nouvelle date de fin :</span><input id="trapProD" type="date" class="tr-admin-input" min="${E(a.date_fin)}"><button type="button" class="tr-admin-btn tr-admin-btn-light" onclick="trapAction('prolonger',{date_fin:document.getElementById('trapProD').value})">Appliquer</button></div>
        <p id="trapErreurModale" class="trap-compte alerte" hidden style="margin-top:10px"></p><footer><button type="button" class="tr-admin-btn tr-admin-btn-light" onclick="trapFermer()">Fermer</button></footer>`);
    } else if (type === 'message') {
      modale(`<h3>Message du bénéficiaire</h3><p>Affiché uniquement en haut de Paiements → Gérer mon paiement. La nouvelle version est visible dès le prochain affichage de la page.</p><div class="trap-form">
        <label class="trap-champ">Titre<input id="trapMT" maxlength="160" value="${E(a.message_titre || 'Accès privilégié TerangaResto')}"></label>
        <label class="trap-champ">Contenu<textarea id="trapMX" maxlength="2000">${E(a.message_texte || MESSAGE_DEFAUT)}</textarea></label>
        <label class="trap-champ">Information complémentaire<input id="trapMI" maxlength="300" value="${E(a.message_info || '')}"></label>
        <label style="display:flex;gap:8px;align-items:center;font-size:13px;font-weight:600"><input id="trapMA" type="checkbox" ${a.message_actif ? 'checked' : ''}> Message activé</label></div>
        <p id="trapErreurModale" class="trap-compte alerte" hidden style="margin-top:10px"></p>
        <footer><button type="button" class="tr-admin-btn tr-admin-btn-light" onclick="trapFermer()">Annuler</button><button type="button" class="tr-admin-btn tr-admin-btn-gold" onclick="trapEnregistrer({message_titre:document.getElementById('trapMT').value,message_texte:document.getElementById('trapMX').value,message_info:document.getElementById('trapMI').value,message_actif:document.getElementById('trapMA').checked})">Enregistrer le message</button></footer>`);
    } else {
      modale(`<h3>Modifier l’accès</h3><div class="trap-form">
        <label class="trap-champ">Type de bénéficiaire<select id="trapET">${Object.entries(TYPES).map(([k, t]) => `<option value="${k}" ${a.type === k ? 'selected' : ''}>${E(t)}</option>`).join('')}</select></label>
        <label class="trap-champ">Niveau<select id="trapEN"><option value="starter" ${a.niveau === 'starter' ? 'selected' : ''}>Starter</option><option value="pro" ${a.niveau === 'pro' ? 'selected' : ''}>Premium</option></select><span class="trap-aide">Pris en compte immédiatement, sans perte de données.</span></label>
        <div class="trap-2col"><label class="trap-champ">Date de début<input id="trapED" type="date" value="${E(a.date_debut)}"></label>
          <label class="trap-champ">Date de fin<input id="trapEF" type="date" value="${E(a.date_fin || '')}" ${a.permanent ? 'disabled' : ''}></label></div>
        <label style="display:flex;gap:8px;align-items:center;font-size:13px;font-weight:600"><input id="trapEP" type="checkbox" ${a.permanent ? 'checked' : ''} onchange="document.getElementById('trapEF').disabled=this.checked"> Accès permanent (sans date de fin)</label>
        <label class="trap-champ">Note administrative<textarea id="trapEO" maxlength="2000">${E(a.note || '')}</textarea></label></div>
        <p id="trapErreurModale" class="trap-compte alerte" hidden style="margin-top:10px"></p>
        <footer><button type="button" class="tr-admin-btn tr-admin-btn-light" onclick="trapFermer()">Annuler</button><button type="button" class="tr-admin-btn tr-admin-btn-gold" onclick="trapEnregistrer({type:document.getElementById('trapET').value,niveau:document.getElementById('trapEN').value,date_debut:document.getElementById('trapED').value,mode_fin:document.getElementById('trapEP').checked?'permanent':'date',date_fin:document.getElementById('trapEF').value,note:document.getElementById('trapEO').value})">Enregistrer</button></footer>`);
    }
  };
  window.trapProlonger = (v, u) => { if (!(v >= 1)) return; window.trapAction('prolonger', {duree_valeur: v, duree_unite: u}); };
  window.trapEnregistrer = async p => {
    try { await rpc('tr_acces_priv_modifier', {p_id: S.ficheId, p}); fermer(); notice('Modifications enregistrées.'); await vueFiche(); }
    catch (e) { const err = document.getElementById('trapErreurModale'); if (err) { err.textContent = e.message; err.hidden = false; } }
  };

  /* ---------- Historique général ---------- */
  async function vueHistorique() {
    const h = await rpc('tr_acces_priv_historique', {p_acces: null, p_page: S.histPage, p_action: S.histAction || null});
    if (trAdminState.section !== 'privileges' || S.vue !== 'historique') return;
    const pages = Math.max(1, Math.ceil((h.total || 0) / (h.taille || 25)));
    const el = contenu(); if (!el) return;
    el.innerHTML = nav() + trAdminPanel('Historique des accès privilégiés', `<div class="trap-filtres2"><select class="tr-admin-select" onchange="trapHist('histAction',this.value)" aria-label="Type d’opération"><option value="">Toutes les opérations</option>${Object.entries(ACTIONS).map(([k, t]) => `<option value="${k}" ${S.histAction === k ? 'selected' : ''}>${E(t)}</option>`).join('')}</select><span style="margin-left:auto"><b>${nb(h.total)}</b> opérations</span></div>
      ${historiqueTable(h, false)}<div style="display:flex;gap:8px;align-items:center;justify-content:flex-end;margin-top:12px"><button type="button" class="tr-admin-btn tr-admin-btn-light" ${S.histPage <= 1 ? 'disabled' : ''} onclick="trapHist('histPage',${S.histPage - 1})">Précédent</button><span class="tr-admin-muted">Page ${S.histPage} / ${pages}</span><button type="button" class="tr-admin-btn tr-admin-btn-light" ${S.histPage >= pages ? 'disabled' : ''} onclick="trapHist('histPage',${S.histPage + 1})">Suivant</button></div>`,
      'Créations, modifications de dates, changements de niveau et de message, suspensions, réactivations, expirations, retraits et alertes, avec l’administrateur responsable.');
  }
  window.trapHist = (k, v) => { S[k] = v; if (k !== 'histPage') S.histPage = 1; afficher(); };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', enregistrer); else enregistrer();
})();
