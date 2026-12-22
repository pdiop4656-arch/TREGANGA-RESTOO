/* =====================================================================
   Mail collectif — Bibliothèque de modèles e-mail et éditeur HTML.
   Le modèle choisi ne change QUE l'apparence : le message rédigé (objet + texte) est injecté dans sa zone
   {{CONTENU}}. Le choix est enregistré côté serveur (tr_admin_modele_action) et appliqué par la base au moment
   où la campagne est créée, juste avant l'envoi par le worker Gmail (aucune modification de la chaîne d'envoi).
   ===================================================================== */
(function () {
  'use strict';
  const LOGO_H = 'https://www.terangaresto.com/assets/images/email/logo-email-horizontal.png';
  const LOGO_I = 'https://www.terangaresto.com/assets/images/email/logo-email-icone.png';
  const SITE = 'https://www.terangaresto.com';
  const EXEMPLE_SUJET = 'Du nouveau dans votre espace TerangaResto';
  const EXEMPLE_TEXTE = "Bonjour,\n\nNous avons le plaisir de vous présenter les nouveautés de votre espace TerangaResto : réservations en ligne, nouveaux thèmes et suivi des commandes plus rapide.\n\nPour en profiter, connectez-vous dès aujourd'hui : https://www.terangaresto.com.\n\nMerci pour votre confiance.";
  const E = s => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const A = s => E(s).replace(/'/g, '&#39;');

  /* ---------- Rendu (identique à public.tr_email_rendre côté serveur) ---------- */
  const directive = (html, cle, defaut) => { const m = new RegExp('<!--\\s*tr-' + cle + ':\\s*([^>]*)-->').exec(html); return (m ? m[1].trim() : defaut).replace(/["<>]/g, ''); };
  function rendre(html, texte, sujet) {
    html = String(html || '');
    const pst = directive(html, 'p', 'margin:0 0 16px 0;font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:1.7;color:#2b2b2b');
    const ast = directive(html, 'a', 'color:#c2410c;text-decoration:underline');
    let contenu = '';
    for (let b of String(texte || '').replace(/\r/g, '').trim().split(/\n[ \t]*\n/)) {
      b = b.trim(); if (!b) continue;
      contenu += '<p style="' + pst + '">' + E(b).replace(/(https:\/\/[^\s<]+?)([.,;:!?)]*)(\s|$)/g, (m, u, p, s) => '<a href="' + u + '" style="' + ast + '">' + u + '</a>' + p + s).replace(/\n/g, '<br>') + '</p>';
    }
    return html.split('{{SUJET}}').join(E(sujet)).split('{{APERCU}}').join(E(String(texte || '').replace(/\s+/g, ' ').trim().slice(0, 110)))
      .split('{{ANNEE}}').join(String(new Date().getFullYear())).split('{{LOGO_HORIZONTAL}}').join(LOGO_H).split('{{LOGO_ICONE}}').join(LOGO_I)
      .split('{{SITE}}').join(SITE).split('{{CONTENU}}').join(contenu);
  }
  window.trEmailRendre = rendre;

  /* ---------- État ---------- */
  const T = window.trModeles = { liste: [], choisi: null, filtre: 'tous', charge: false, erreur: '', ed: null, apercuMode: 'bureau' };
  const modele = id => T.liste.find(m => m.id === id) || null;
  async function rpc(nom, args) {
    const { data, error } = await supabaseClient.rpc(nom, args || {});
    if (error) throw new Error(/^[A-ZÀ-Ý]/.test(error.message || '') ? error.message : 'Action impossible pour le moment.');
    return data;
  }
  async function charger() {
    try { const d = await rpc('tr_admin_bibliotheque_liste'); T.liste = d.modeles || []; T.choisi = d.choisi || null; T.masques = d.masques || 0; T.erreur = ''; }
    catch (e) { T.erreur = e.message; }
    T.charge = true; dessiner(); majApercu();
  }
  const texteCampagne = () => (typeof trAdminCampaignState !== 'undefined' && trAdminCampaignState.bodyText) || '';
  const sujetCampagne = () => (typeof trAdminCampaignState !== 'undefined' && trAdminCampaignState.subject) || '';

  /* ---------- Intégration à Mail collectif (enveloppes, sans modifier le code existant) ---------- */
  let rendreClassique = null;
  if (typeof trAdminCampaignBuildEmailHtml === 'function') {
    const avant = rendreClassique = trAdminCampaignBuildEmailHtml;
    window.trAdminCampaignBuildEmailHtml = trAdminCampaignBuildEmailHtml = function (body, tpl) {
      const m = modele(T.choisi);
      return m ? rendre(m.html, body, sujetCampagne() || EXEMPLE_SUJET) : avant(body, tpl);
    };
  }
  if (typeof trAdminCampaignRenderComposer === 'function') {
    const avant = trAdminCampaignRenderComposer;
    window.trAdminCampaignRenderComposer = trAdminCampaignRenderComposer = function () {
      avant.apply(this, arguments);
      const el = document.getElementById('trAdminContent');
      if (el && !document.getElementById('trmBibliotheque')) {
        styles();
        el.insertAdjacentHTML('afterbegin', `<nav class="trm-sousnav" id="trmSousNav" aria-label="Mail collectif"></nav>`);
        el.insertAdjacentHTML('beforeend', '<section class="tr-admin-panel trm-panel" id="trmBibliotheque"></section>');
        ameliorerApercu();
        vue(T.vue); dessiner();
        if (!T.charge) charger(); else majApercu();
      }
      const note = document.querySelector('#trAdminContent textarea#trAdminCampaignBody + .tr-admin-muted');
      if (note) note.textContent = 'Éditeur texte : le HTML saisi n’est jamais exécuté. Votre message sera présenté avec le modèle choisi dans la bibliothèque.';
    };
  }
  // Juste avant l'envoi (test ou campagne), on confirme côté serveur le modèle affiché à l'écran.
  for (const nom of ['trAdminCampaignCreateDraft', 'trAdminCampaignSendTest']) {
    if (typeof window[nom] !== 'function') continue;
    const avant = window[nom];
    const enveloppe = async function () {
      try { await rpc('tr_admin_modele_action', { p_id: T.choisi, p_action: T.choisi ? 'choisir' : 'defaut' }); }
      catch (e) { if (typeof toast === 'function') toast('Modèle non confirmé : ' + e.message); return; }
      return avant.apply(this, arguments);
    };
    window[nom] = enveloppe;
    if (nom === 'trAdminCampaignCreateDraft') trAdminCampaignCreateDraft = enveloppe; else trAdminCampaignSendTest = enveloppe;
  }
  /* ---------- Sous-rubriques : Administration → Mail collectif → Campagne | Bibliothèque ---------- */
  T.vue = (() => { try { return sessionStorage.getItem('trmVue') === 'bibliotheque' ? 'bibliotheque' : 'campagne'; } catch (e) { return 'campagne'; } })();
  function vue(v) {
    T.vue = v === 'bibliotheque' ? 'bibliotheque' : 'campagne';
    try { sessionStorage.setItem('trmVue', T.vue); } catch (e) {}
    const el = document.getElementById('trAdminContent'); if (!el) return;
    el.classList.toggle('trm-vue-biblio', T.vue === 'bibliotheque');
    el.classList.toggle('trm-vue-campagne', T.vue === 'campagne');
    const nav = document.getElementById('trmSousNav');
    if (nav) nav.innerHTML = `<button type="button" class="${T.vue === 'campagne' ? 'on' : ''}" onclick="trmVue('campagne')" aria-current="${T.vue === 'campagne' ? 'page' : 'false'}"><span>✉</span> Préparer une campagne</button>
      <button type="button" class="${T.vue === 'bibliotheque' ? 'on' : ''}" onclick="trmVue('bibliotheque')" aria-current="${T.vue === 'bibliotheque' ? 'page' : 'false'}"><span>▦</span> Bibliothèque <em>${T.liste.length + 1}</em></button>`;
    if (T.vue === 'bibliotheque') requestAnimationFrame(echelle);
  }
  window.trmVue = v => { vue(v); window.scrollTo({ top: 0, behavior: 'smooth' }); };

  /* Aperçu existant conservé (même cadre, même mise à jour) : présentation améliorée autour de lui. */
  function ameliorerApercu() {
    const cadre = document.getElementById('trAdminCampaignPreviewFrame'); if (!cadre || cadre.dataset.trm) return;
    cadre.dataset.trm = '1';
    const panneau = cadre.closest('.tr-admin-panel'); if (!panneau) return;
    panneau.classList.add('trm-apercu-pro');
    const tete = panneau.querySelector('.tr-admin-panel-head');
    if (tete) tete.insertAdjacentHTML('beforeend', `<div class="trm-ap-outils"><button type="button" class="trm-ap-modele" onclick="trmVue('bibliotheque')" title="Choisir un autre modèle dans la Bibliothèque"><span class="trm-ap-pastille"></span><span id="trmApModele">TerangaResto classique</span><b>Changer</b></button>${bascule('trmApercuCampagne')}</div>`);
    const sujet = document.getElementById('trAdminCampaignPreviewSubject'), bloc = sujet && sujet.parentElement;
    if (bloc) {
      bloc.classList.add('trm-ap-enveloppe');
      bloc.insertAdjacentHTML('afterbegin', `<div class="trm-ap-exp"><span class="trm-ap-avatar">TR</span><div><b>TerangaResto</b> <span>&lt;terangaresto221@gmail.com&gt;</span><small>À : <span id="trmApDest">0 destinataire sélectionné</span> · envoi par Gmail</small></div></div>`);
      sujet.classList.add('trm-ap-objet');
    }
    const boite = cadre.parentElement; boite.classList.add('trm-ap-boite');
    cadre.insertAdjacentHTML('beforebegin', '<div class="trm-ap-chrome" aria-hidden="true"><i></i><i></i><i></i><span>Boîte de réception</span></div>');
    const ecran = document.createElement('div'); ecran.className = 'trm-ap-ecran ' + T.apercuMode; cadre.parentNode.insertBefore(ecran, cadre); ecran.appendChild(cadre);
    majEnveloppe();
  }
  window.trmApercuCampagne = mode => {
    T.apercuMode = mode;
    const e = document.querySelector('.trm-ap-ecran'); if (e) e.className = 'trm-ap-ecran ' + mode;
    document.querySelectorAll('.trm-apercu-pro .trm-bascule button').forEach(b => b.classList.toggle('on', b.dataset.mode === mode));
  };
  function majEnveloppe() {
    const m = modele(T.choisi), n = document.getElementById('trmApModele'); if (n) n.textContent = m ? m.nom : 'TerangaResto classique';
    const c = Number((document.getElementById('trAdminCampaignSelectedCount') || {}).textContent || 0), d = document.getElementById('trmApDest');
    if (d) d.textContent = c ? `${c.toLocaleString('fr-FR')} destinataire${c > 1 ? 's' : ''} sélectionné${c > 1 ? 's' : ''}` : 'aucun destinataire sélectionné';
  }
  if (typeof trAdminCampaignUpdatePreview === 'function') {
    const avantMaj = trAdminCampaignUpdatePreview;
    window.trAdminCampaignUpdatePreview = trAdminCampaignUpdatePreview = function () { const r = avantMaj.apply(this, arguments); majEnveloppe(); return r; };
  }
  if (typeof trAdminCampaignRefreshSelectionUI === 'function') {
    const avantSel = trAdminCampaignRefreshSelectionUI;
    window.trAdminCampaignRefreshSelectionUI = trAdminCampaignRefreshSelectionUI = function () { const r = avantSel.apply(this, arguments); majEnveloppe(); return r; };
  }
  function majApercu() { if (typeof trAdminCampaignUpdatePreview === 'function' && document.getElementById('trAdminCampaignPreviewFrame')) trAdminCampaignUpdatePreview(); }

  /* ---------- Bibliothèque ---------- */
  const FILTRES = [['tous', 'Tous les modèles'], ['favoris', '★ Mes favoris'], ['perso', 'Mes modèles personnalisés'], ['predefinis', 'Modèles professionnels']];
  function filtres(l) {
    return T.filtre === 'favoris' ? l.filter(m => m.favori) : T.filtre === 'perso' ? l.filter(m => m.categorie === 'personnalise') : T.filtre === 'predefinis' ? l.filter(m => m.categorie === 'predefini') : l;
  }
  function vignette(m) {
    const doc = rendre(m.html, EXEMPLE_TEXTE, EXEMPLE_SUJET);
    return `<div class="trm-vig"><iframe title="Aperçu ${A(m.nom)}" sandbox="" loading="lazy" tabindex="-1" scrolling="no" srcdoc="${A(doc)}"></iframe></div>`;
  }
  function carte(m) {
    const sel = T.choisi === m.id;
    return `<article class="trm-carte${sel ? ' trm-sel' : ''}" data-modele="${A(m.id)}">
      <button type="button" class="trm-vig-btn" onclick="trmChoisir('${A(m.id)}')" aria-label="Utiliser le modèle ${A(m.nom)}">${vignette(m)}${sel ? '<span class="trm-badge">✓ Sélectionné</span>' : ''}</button>
      <button type="button" class="trm-fav${m.favori ? ' on' : ''}" onclick="trmFavori('${A(m.id)}')" aria-pressed="${m.favori}" title="${m.favori ? 'Retirer des favoris' : 'Ajouter aux favoris'}">${m.favori ? '★' : '☆'}</button>
      <div class="trm-info"><div class="trm-titre"><strong>${E(m.nom)}</strong><span class="trm-type ${m.categorie === 'personnalise' ? 'perso' : ''}">${m.categorie === 'personnalise' ? 'Personnalisé' : E(m.style || 'Professionnel')}</span></div>
        <p>${E(m.description || 'Modèle personnalisé.')}</p>
        <div class="trm-actions">
          <button type="button" class="trm-b trm-b-main" onclick="trmChoisir('${A(m.id)}')">${sel ? 'Sélectionné' : 'Utiliser'}</button>
          <button type="button" class="trm-b" onclick="trmApercu('${A(m.id)}')">Aperçu</button>
          <button type="button" class="trm-b" onclick="trmEditer('${A(m.id)}')" title="Modifier le code">Modifier</button>
          <button type="button" class="trm-b" onclick="trmAction('${A(m.id)}','dupliquer')" title="Dupliquer">Dupliquer</button>
          ${m.modifie ? `<button type="button" class="trm-b" onclick="trmAction('${A(m.id)}','reinitialiser')" title="Revenir à la version d’origine">Réinitialiser</button>` : ''}
          <button type="button" class="trm-b trm-b-danger" onclick="trmSupprimer('${A(m.id)}')" title="Supprimer">Supprimer</button>
        </div></div></article>`;
  }
  function carteClassique() {
    const sel = !T.choisi, doc = rendreClassique ? rendreClassique(EXEMPLE_TEXTE, typeof TR_ADMIN_EMAIL_TEMPLATE_ACTIVE !== 'undefined' ? TR_ADMIN_EMAIL_TEMPLATE_ACTIVE : undefined) : '';
    return `<article class="trm-carte${sel ? ' trm-sel' : ''}" data-modele="classique">
      <button type="button" class="trm-vig-btn" onclick="trmChoisir(null)" aria-label="Utiliser le modèle TerangaResto classique"><div class="trm-vig"><iframe title="Aperçu TerangaResto classique" sandbox="" loading="lazy" tabindex="-1" scrolling="no" srcdoc="${A(doc)}"></iframe></div>${sel ? '<span class="trm-badge">✓ Sélectionné</span>' : ''}</button>
      <div class="trm-info"><div class="trm-titre"><strong>TerangaResto classique</strong><span class="trm-type">Par défaut</span></div>
        <p>Le modèle historique de Mail collectif, réglable dans Sécurité et paramètres. Utilisé quand aucun autre modèle n’est choisi.</p>
        <div class="trm-actions"><button type="button" class="trm-b trm-b-main" onclick="trmChoisir(null)">${sel ? 'Sélectionné' : 'Utiliser'}</button></div></div></article>`;
  }
  function dessiner() {
    if (document.getElementById('trmSousNav')) vue(T.vue);
    majEnveloppe();
    const el = document.getElementById('trmBibliotheque'); if (!el) return;
    const l = filtres(T.liste), m = modele(T.choisi);
    const n = { tous: T.liste.length + 1, favoris: T.liste.filter(x => x.favori).length, perso: T.liste.filter(x => x.categorie === 'personnalise').length, predefinis: T.liste.filter(x => x.categorie === 'predefini').length + 1 };
    el.innerHTML = `<div class="trm-tete"><div><h2>Bibliothèque</h2><p class="tr-admin-muted">Parcourez les modèles, choisissez celui de votre prochaine campagne ou créez le vôtre. Le modèle ne change que la présentation : l’objet et le message restent ceux que vous rédigez dans « Préparer une campagne ».</p></div>
      <button type="button" class="tr-admin-btn tr-admin-btn-gold trm-code" onclick="trmEditer(null)">&lt;/&gt; Créer un modèle avec du code</button></div>
      <div class="trm-barre"><div class="trm-filtres">${FILTRES.map(([k, l]) => `<button type="button" class="trm-f${T.filtre === k ? ' on' : ''}" onclick="trmFiltre('${k}')">${l} <span>${n[k]}</span></button>`).join('')}</div>
        <div class="trm-utilise">Modèle de la campagne : <strong>${m ? E(m.nom) : 'TerangaResto classique'}</strong> <button type="button" class="tr-admin-btn tr-admin-btn-light trm-retour" onclick="trmVue('campagne')">Revenir à ma campagne →</button></div></div>
      ${T.erreur ? `<div class="tr-admin-callout" style="border-color:#f3b4b4"><strong>Bibliothèque indisponible</strong>${E(T.erreur)} <button type="button" class="trm-lien" onclick="trmRecharger()">Réessayer</button></div>`
        : !T.charge ? '<p class="tr-admin-muted">Chargement des modèles…</p>'
        : (l.length || T.filtre === 'tous' || T.filtre === 'predefinis') ? `<div class="trm-grille">${T.filtre === 'tous' || T.filtre === 'predefinis' ? carteClassique() : ''}${l.map(carte).join('')}</div>`
        : `<div class="trm-vide">${T.filtre === 'favoris' ? 'Aucun favori pour l’instant : touchez l’étoile ☆ d’un modèle pour l’ajouter.' : T.filtre === 'perso' ? 'Aucun modèle personnalisé. Créez le vôtre avec « Créer un modèle avec du code » ou dupliquez un modèle existant.' : 'Aucun modèle.'}</div>`}
      ${T.masques ? `<p class="tr-admin-muted" style="margin-top:10px">${T.masques} modèle(s) professionnel(s) supprimé(s). <button type="button" class="trm-lien" onclick="trmAction(null,'restaurer_predefinis')">Les restaurer</button></p>` : ''}`;
    echelle();
  }
  // Les vignettes affichent le vrai e-mail (640 px) réduit à la largeur exacte de la carte.
  function echelle() { document.querySelectorAll('#trmBibliotheque .trm-vig').forEach(v => { if (v.clientWidth) v.style.setProperty('--trm-s', (v.clientWidth / 640).toFixed(4)); }); }
  window.addEventListener('resize', () => { clearTimeout(echelle.t); echelle.t = setTimeout(echelle, 120); });
  window.trmRecharger = () => { T.charge = false; dessiner(); charger(); };
  window.trmFiltre = k => { T.filtre = k; dessiner(); };
  window.trmChoisir = async id => {
    const avant = T.choisi; T.choisi = id; dessiner(); majApercu();
    try { await rpc('tr_admin_modele_action', { p_id: id, p_action: id ? 'choisir' : 'defaut' }); if (typeof toast === 'function') toast(id ? `Modèle « ${modele(id).nom} » sélectionné` : 'Modèle TerangaResto classique sélectionné'); }
    catch (e) { T.choisi = avant; dessiner(); majApercu(); if (typeof toast === 'function') toast(e.message); }
  };
  window.trmFavori = async id => {
    const m = modele(id); if (!m) return; m.favori = !m.favori; dessiner();
    try { await rpc('tr_admin_modele_action', { p_id: id, p_action: m.favori ? 'favori' : 'non_favori' }); }
    catch (e) { m.favori = !m.favori; dessiner(); if (typeof toast === 'function') toast(e.message); }
  };
  window.trmAction = async (id, action) => {
    try { const r = await rpc('tr_admin_modele_action', { p_id: id, p_action: action }); await charger();
      if (typeof toast === 'function') toast({ dupliquer: 'Modèle dupliqué dans « Mes modèles personnalisés »', reinitialiser: 'Modèle remis dans sa version d’origine', restaurer_predefinis: 'Modèles professionnels restaurés', supprimer: 'Modèle supprimé' }[action] || 'Fait');
      if (action === 'dupliquer' && r && r.id) { T.filtre = 'perso'; dessiner(); }
    } catch (e) { if (typeof toast === 'function') toast(e.message); }
  };
  window.trmSupprimer = id => {
    const m = modele(id); if (!m) return;
    modale(`<h3>Supprimer « ${E(m.nom)} » ?</h3><p>Le modèle disparaîtra de la bibliothèque${T.choisi === id ? ' et Mail collectif reviendra au modèle classique' : ''}. Les campagnes déjà envoyées ne sont pas modifiées.${m.categorie === 'predefini' ? ' Un modèle professionnel supprimé peut être restauré.' : ''}</p>
      <div class="trm-pied"><button type="button" class="tr-admin-btn tr-admin-btn-light" onclick="trmFermer()">Annuler</button><button type="button" class="tr-admin-btn trm-danger" id="trmConfSuppr">Supprimer</button></div>`, 'trm-petite');
    document.getElementById('trmConfSuppr').onclick = async () => { trmFermer(); if (T.choisi === id) T.choisi = null; await window.trmAction(id, 'supprimer'); majApercu(); };
  };

  /* ---------- Fenêtres : aperçu et éditeur ---------- */
  function modale(html, cls) {
    const ancien = document.getElementById('trmFond'); if (ancien) ancien.remove();
    (document.getElementById('view-admin-console') || document.body).insertAdjacentHTML('beforeend', `<div class="trm-fond" id="trmFond" role="dialog" aria-modal="true"><div class="trm-modale ${cls || ''}">${html}</div></div>`);
    document.getElementById('trmFond').addEventListener('mousedown', e => { if (e.target.id === 'trmFond' && !T.ed) trmFermer(); });
  }
  window.trmFermer = () => { const f = document.getElementById('trmFond'); if (f) f.remove(); T.ed = null; };
  const bascule = (fn) => `<div class="trm-bascule" role="group" aria-label="Format d’aperçu"><button type="button" data-mode="bureau" class="${T.apercuMode === 'bureau' ? 'on' : ''}" onclick="${fn}('bureau')">🖥 Ordinateur</button><button type="button" data-mode="mobile" class="${T.apercuMode === 'mobile' ? 'on' : ''}" onclick="${fn}('mobile')">📱 Téléphone</button></div>`;
  window.trmApercu = id => {
    const m = modele(id); if (!m) return;
    const t = texteCampagne().trim() || EXEMPLE_TEXTE, s = sujetCampagne().trim() || EXEMPLE_SUJET;
    modale(`<div class="trm-mtete"><div><h3>${E(m.nom)}</h3><p class="tr-admin-muted">Aperçu avec ${texteCampagne().trim() ? 'votre message' : 'un message d’exemple'}.</p></div>${bascule('trmApercuMode')}<button type="button" class="trm-x" onclick="trmFermer()" aria-label="Fermer">×</button></div>
      <div class="trm-scene ${T.apercuMode}"><iframe id="trmApercuCadre" sandbox="" title="Aperçu du modèle" srcdoc="${A(rendre(m.html, t, s))}"></iframe></div>
      <div class="trm-pied"><button type="button" class="tr-admin-btn tr-admin-btn-light" onclick="trmFermer()">Fermer</button><button type="button" class="tr-admin-btn tr-admin-btn-gold" onclick="trmFermer();trmChoisir('${A(m.id)}')">Utiliser ce modèle</button></div>`, 'trm-grande');
  };
  window.trmApercuMode = mode => { T.apercuMode = mode; const sc = document.querySelector('#trmFond .trm-scene'); if (sc) sc.className = 'trm-scene ' + mode; document.querySelectorAll('#trmFond .trm-bascule button').forEach(b => b.classList.toggle('on', b.dataset.mode === mode)); };

  const DEPART = `<!doctype html>
<html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>{{SUJET}}</title></head>
<!--tr-p: margin:0 0 16px 0;font-family:Arial,Helvetica,sans-serif;font-size:16px;line-height:1.7;color:#333333-->
<!--tr-a: color:#ea580c;text-decoration:underline-->
<body style="margin:0;padding:0;background:#f4f4f4">
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" bgcolor="#f4f4f4"><tr><td align="center" style="padding:24px 12px">
  <table role="presentation" class="carte" width="600" cellspacing="0" cellpadding="0" border="0" style="width:600px;max-width:100%;background:#ffffff;border-radius:12px">
    <tr><td align="center" style="padding:28px"><img src="{{LOGO_HORIZONTAL}}" width="200" alt="TerangaResto" style="display:block;width:200px;max-width:100%;height:auto;border:0"></td></tr>
    <tr><td style="padding:0 32px 8px 32px"><h1 style="margin:0 0 18px 0;font-family:Arial,Helvetica,sans-serif;font-size:26px;color:#111111">{{SUJET}}</h1>{{CONTENU}}</td></tr>
    <tr><td style="padding:20px 32px 28px 32px;font-family:Arial,Helvetica,sans-serif;font-size:12px;color:#888888">© {{ANNEE}} TerangaResto · <a href="{{SITE}}" style="color:#888888">terangaresto.com</a></td></tr>
  </table>
</td></tr></table>
</body></html>`;
  const CSS_RE = /<style data-tr-css>([\s\S]*?)<\/style>\s*/;
  function separer(html) { const m = CSS_RE.exec(html); return { html: m ? html.replace(CSS_RE, '') : html, css: m ? m[1].trim() : '' }; }
  function assembler(html, css) {
    css = String(css || '').trim(); if (!css) return html;
    const bloc = `<style data-tr-css>\n${css.replace(/<\/style/gi, '')}\n</style>\n`;
    return /<\/head>/i.test(html) ? html.replace(/<\/head>/i, bloc + '</head>') : bloc + html;
  }
  window.trmEditer = id => {
    const m = id ? modele(id) : null, parts = separer(m ? m.html : DEPART);
    const ed = { id: m ? m.id : null, onglet: 'html', html: parts.html, css: parts.css || (m ? '' : '@media only screen and (max-width:620px){ .carte{ width:100% !important; } }') };
    T.ed = null;
    modale(`<div class="trm-mtete"><div><h3>${m ? 'Modifier « ' + E(m.nom) + ' »' : 'Créer un modèle avec du code'}</h3><p class="tr-admin-muted">Code HTML d’e-mail, aperçu instantané. Zones disponibles : <code>{{CONTENU}}</code> (votre message, obligatoire), <code>{{SUJET}}</code>, <code>{{LOGO_HORIZONTAL}}</code>, <code>{{LOGO_ICONE}}</code>, <code>{{SITE}}</code>, <code>{{ANNEE}}</code>.</p></div><button type="button" class="trm-x" onclick="trmFermer()" aria-label="Fermer">×</button></div>
      <div class="trm-ed">
        <div class="trm-ed-g">
          <div class="trm-champs"><label>Nom du modèle<input id="trmNom" class="tr-admin-input" maxlength="80" value="${A(m ? (m.categorie === 'predefini' ? m.nom : m.nom) : '')}" placeholder="Ex. Newsletter de fin d’année"></label>
            <label>Description courte<input id="trmDesc" class="tr-admin-input" maxlength="300" value="${A(m ? m.description : '')}" placeholder="À quoi sert ce modèle ?"></label></div>
          <div class="trm-onglets"><button type="button" data-o="html" class="on" onclick="trmOnglet('html')">HTML</button><button type="button" data-o="css" onclick="trmOnglet('css')">CSS</button>
            <span class="trm-ins">Insérer : ${['CONTENU', 'SUJET', 'LOGO_HORIZONTAL', 'LOGO_ICONE', 'SITE'].map(z => `<button type="button" onclick="trmInserer('{{${z}}}')">{{${z}}}</button>`).join('')}</span></div>
          <textarea id="trmCode" spellcheck="false" autocomplete="off" aria-label="Code du modèle"></textarea>
          <p class="trm-etat" id="trmEtat"></p>
        </div>
        <div class="trm-ed-d"><div class="trm-ed-barre">${bascule('trmApercuMode')}<span class="tr-admin-muted">Aperçu en direct avec ${texteCampagne().trim() ? 'votre message' : 'un message d’exemple'}</span></div>
          <div class="trm-scene ${T.apercuMode}"><iframe id="trmEdCadre" sandbox="" title="Aperçu en direct"></iframe></div></div>
      </div>
      <div class="trm-pied"><button type="button" class="tr-admin-btn tr-admin-btn-light" onclick="trmFermer()">Annuler</button><button type="button" class="tr-admin-btn tr-admin-btn-gold" id="trmEnregistrer" onclick="trmEnregistrer()">Enregistrer dans la bibliothèque</button></div>`, 'trm-plein');
    T.ed = ed;
    const ta = document.getElementById('trmCode'); ta.value = T.ed.html;
    let minuterie = null;
    ta.addEventListener('input', () => { T.ed[T.ed.onglet] = ta.value; clearTimeout(minuterie); minuterie = setTimeout(rafraichir, 180); });
    ta.addEventListener('keydown', e => { if (e.key === 'Tab') { e.preventDefault(); const p = ta.selectionStart; ta.setRangeText('  ', p, ta.selectionEnd, 'end'); ta.dispatchEvent(new Event('input')); } });
    rafraichir(); ta.focus(); ta.setSelectionRange(0, 0); ta.scrollTop = 0;
  };
  window.trmOnglet = o => { if (!T.ed) return; T.ed.onglet = o; const ta = document.getElementById('trmCode'); ta.value = T.ed[o]; document.querySelectorAll('#trmFond .trm-onglets [data-o]').forEach(b => b.classList.toggle('on', b.dataset.o === o)); ta.focus(); };
  window.trmInserer = z => { const ta = document.getElementById('trmCode'); if (!ta) return; if (T.ed.onglet !== 'html') trmOnglet('html'); const p = ta.selectionStart; ta.setRangeText(z, p, ta.selectionEnd, 'end'); ta.focus(); ta.dispatchEvent(new Event('input')); };
  function controle(code) {
    const pb = [];
    if (!code.includes('{{CONTENU}}')) pb.push('la zone {{CONTENU}} est absente : votre message ne pourrait pas être affiché');
    if (/<script|\son[a-z]+\s*=|javascript:/i.test(code)) pb.push('scripts et événements JavaScript seront retirés (non pris en charge par les messageries)');
    if (/<(iframe|form|input|button|embed|object)\b/i.test(code)) pb.push('cadres et formulaires seront retirés (bloqués par les messageries)');
    if (/display\s*:\s*(flex|grid)/i.test(code)) pb.push('flex/grid ne s’affichent pas dans Outlook : préférez les tableaux');
    return pb;
  }
  function rafraichir() {
    if (!T.ed) return;
    const code = assembler(T.ed.html, T.ed.css), cadre = document.getElementById('trmEdCadre'), etat = document.getElementById('trmEtat');
    if (cadre) cadre.srcdoc = rendre(code, texteCampagne().trim() || EXEMPLE_TEXTE, sujetCampagne().trim() || EXEMPLE_SUJET);
    const pb = controle(code);
    if (etat) { etat.className = 'trm-etat' + (pb.length ? ' alerte' : ' ok'); etat.textContent = pb.length ? '⚠ ' + pb.join(' · ') : `✓ Modèle valide · ${code.length.toLocaleString('fr-FR')} caractères`; }
  }
  window.trmEnregistrer = async () => {
    if (!T.ed) return;
    const nom = document.getElementById('trmNom').value.trim(), desc = document.getElementById('trmDesc').value.trim(), code = assembler(T.ed.html, T.ed.css);
    const etat = document.getElementById('trmEtat'), btn = document.getElementById('trmEnregistrer');
    if (!nom) { etat.className = 'trm-etat alerte'; etat.textContent = 'Donnez un nom au modèle.'; document.getElementById('trmNom').focus(); return; }
    if (!code.includes('{{CONTENU}}')) { etat.className = 'trm-etat alerte'; etat.textContent = 'Ajoutez la zone {{CONTENU}} : c’est là que votre message sera placé.'; return; }
    btn.disabled = true; btn.textContent = 'Enregistrement…';
    try {
      const r = await rpc('tr_admin_modele_enregistrer', { p_id: T.ed.id, p_nom: nom, p_description: desc, p_html: code });
      const nouveau = !T.ed.id; trmFermer(); await charger();
      if (nouveau) { T.filtre = 'perso'; dessiner(); }
      if (typeof toast === 'function') toast(r && r.nettoye ? 'Modèle enregistré (éléments non compatibles retirés par sécurité)' : 'Modèle enregistré dans la bibliothèque');
    } catch (e) { btn.disabled = false; btn.textContent = 'Enregistrer dans la bibliothèque'; etat.className = 'trm-etat alerte'; etat.textContent = e.message; }
  };
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && document.getElementById('trmFond')) trmFermer(); });

  function styles() {
    if (document.getElementById('trmStyle')) return;
    const s = document.createElement('style'); s.id = 'trmStyle';
    s.textContent = `.trm-panel .trm-tete{display:flex;justify-content:space-between;gap:16px;align-items:flex-start;flex-wrap:wrap;margin-bottom:14px}
.trm-panel h2{font-size:17px;margin:0 0 4px}.trm-code{font-family:ui-monospace,Menlo,Consolas,monospace}
.trm-barre{display:flex;justify-content:space-between;gap:10px;align-items:center;flex-wrap:wrap;margin-bottom:14px}
.trm-filtres{display:flex;gap:6px;flex-wrap:wrap}.trm-f{border:1px solid #e4e7ec;background:#fff;border-radius:999px;padding:7px 12px;font-size:12px;font-weight:650;cursor:pointer;color:#344054}
.trm-f span{color:#98a2b3;font-weight:600;margin-left:3px}.trm-f.on{background:#1b2432;color:#fff;border-color:#1b2432}.trm-f.on span{color:#d0d5dd}
.trm-utilise{font-size:12px;color:#475467}.trm-lien{border:0;background:none;color:#b7791f;text-decoration:underline;cursor:pointer;font-size:12px;padding:0 0 0 4px}
.trm-grille{display:grid;grid-template-columns:repeat(auto-fill,minmax(232px,1fr));gap:14px}
.trm-carte{position:relative;border:1px solid #e4e7ec;border-radius:14px;background:#fff;overflow:hidden;transition:box-shadow .15s,border-color .15s,transform .15s}
.trm-carte:hover{box-shadow:0 10px 28px rgba(16,24,40,.10);transform:translateY(-2px)}.trm-carte.trm-sel{border-color:#d5a33c;box-shadow:0 0 0 3px rgba(213,163,60,.35)}
.trm-vig-btn{display:block;width:100%;padding:0;border:0;background:#f2f4f7;cursor:pointer;position:relative}
.trm-vig{height:260px;overflow:hidden;position:relative;pointer-events:none}.trm-vig iframe{width:640px;height:900px;border:0;transform:scale(var(--trm-s,.37));transform-origin:0 0;position:absolute;left:0;top:0;background:#fff}
.trm-badge{position:absolute;left:10px;bottom:10px;background:#1b2432;color:#fff;font-size:11px;font-weight:700;padding:4px 9px;border-radius:999px}
.trm-fav{position:absolute;top:8px;right:8px;width:34px;height:34px;border-radius:50%;border:0;background:rgba(255,255,255,.95);box-shadow:0 2px 8px rgba(0,0,0,.15);font-size:18px;line-height:1;cursor:pointer;color:#98a2b3}
.trm-fav.on{color:#e0a100}.trm-fav:hover{transform:scale(1.08)}
.trm-info{padding:12px 13px 13px}.trm-titre{display:flex;align-items:center;justify-content:space-between;gap:8px}.trm-titre strong{font-size:14px}
.trm-type{font-size:10px;font-weight:700;color:#7a5a12;background:#fdf3dc;border-radius:999px;padding:3px 8px;white-space:nowrap;max-width:60%;overflow:hidden;text-overflow:ellipsis}.trm-type.perso{color:#1d4ed8;background:#e0ecff}
.trm-info p{margin:6px 0 10px;font-size:11.5px;line-height:1.5;color:#667085;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;min-height:34px}
.trm-actions{display:flex;flex-wrap:wrap;gap:5px}.trm-b{border:1px solid #e4e7ec;background:#fff;border-radius:8px;padding:5px 8px;font-size:11px;font-weight:650;cursor:pointer;color:#344054}
.trm-b:hover{background:#f9fafb}.trm-b-main{background:#1b2432;color:#fff;border-color:#1b2432}.trm-b-main:hover{background:#2c3a52}.trm-b-danger{color:#b42318}
.trm-vide{padding:26px;text-align:center;color:#667085;border:1px dashed #d0d5dd;border-radius:12px;font-size:13px}
.trm-fond{position:fixed;inset:0;z-index:2147480000;background:rgba(15,20,30,.6);display:flex;align-items:center;justify-content:center;padding:16px}
.trm-modale{background:#fff;border-radius:16px;width:min(1000px,100%);max-height:calc(100vh - 32px);display:flex;flex-direction:column;overflow:hidden;box-shadow:0 30px 80px rgba(0,0,0,.35);font-size:13px;color:#1d2939}
.trm-modale.trm-petite{width:min(460px,100%);padding:22px}.trm-modale.trm-petite h3{margin:0 0 8px;font-size:17px}.trm-modale.trm-petite p{color:#475467;line-height:1.55}
.trm-modale.trm-plein{width:min(1380px,100%);height:calc(100vh - 32px)}
.trm-mtete{display:flex;gap:14px;align-items:flex-start;justify-content:space-between;padding:16px 18px;border-bottom:1px solid #eaecf0}.trm-mtete h3{margin:0;font-size:16px}.trm-mtete p{margin:4px 0 0}
.trm-mtete code{background:#f2f4f7;border-radius:4px;padding:1px 4px;font-size:11px}
.trm-x{border:0;background:#f2f4f7;width:34px;height:34px;border-radius:50%;font-size:20px;cursor:pointer;flex-shrink:0}
.trm-bascule{display:inline-flex;background:#f2f4f7;border-radius:10px;padding:3px;gap:2px;flex-shrink:0}.trm-bascule button{border:0;background:none;border-radius:8px;padding:6px 10px;font-size:12px;font-weight:650;cursor:pointer;color:#475467}
.trm-bascule button.on{background:#fff;color:#1d2939;box-shadow:0 1px 3px rgba(0,0,0,.12)}
.trm-scene{flex:1;min-height:0;background:#e9ecf1;display:flex;justify-content:center;overflow:auto;padding:18px}
.trm-scene iframe{border:0;background:#fff;width:100%;max-width:760px;height:100%;min-height:520px;border-radius:8px;box-shadow:0 2px 10px rgba(0,0,0,.08)}
.trm-scene.mobile iframe{width:390px;max-width:390px;border-radius:26px;border:10px solid #1d2939;min-height:640px}
.trm-modale.trm-grande .trm-scene{height:70vh}
.trm-pied{display:flex;justify-content:flex-end;gap:8px;padding:12px 18px;border-top:1px solid #eaecf0}.trm-modale.trm-petite .trm-pied{border:0;padding:12px 0 0}
.trm-danger{background:#d92d20!important;color:#fff!important;border-color:#d92d20!important}
.trm-ed{flex:1;min-height:0;display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr)}
.trm-ed-g{display:flex;flex-direction:column;min-height:0;padding:14px 16px;gap:10px;border-right:1px solid #eaecf0}
.trm-champs{display:grid;grid-template-columns:1fr 1.4fr;gap:10px}.trm-champs label{display:grid;gap:5px;font-size:11.5px;font-weight:700;color:#475467}
.trm-onglets{display:flex;gap:4px;align-items:center;flex-wrap:wrap}.trm-onglets>button{border:1px solid #e4e7ec;background:#fff;border-radius:8px;padding:6px 12px;font-weight:700;font-size:12px;cursor:pointer}
.trm-onglets>button.on{background:#1b2432;color:#fff;border-color:#1b2432}.trm-ins{margin-left:auto;font-size:11px;color:#667085;display:flex;gap:4px;align-items:center;flex-wrap:wrap}
.trm-ins button{border:1px dashed #d0d5dd;background:#fafafa;border-radius:6px;padding:3px 6px;font:11px ui-monospace,Menlo,Consolas,monospace;cursor:pointer;color:#7a5a12}
#trmCode{flex:1;min-height:260px;width:100%;resize:none;border:1px solid #1f2937;border-radius:10px;background:#0f172a;color:#e2e8f0;font:12.5px/1.55 ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;padding:12px 14px;tab-size:2;white-space:pre;overflow:auto}
.trm-etat{margin:0;font-size:12px}.trm-etat.ok{color:#067647}.trm-etat.alerte{color:#b54708}
.trm-ed-d{display:flex;flex-direction:column;min-height:0}.trm-ed-barre{display:flex;gap:10px;align-items:center;padding:10px 14px;border-bottom:1px solid #eaecf0;flex-wrap:wrap}
.trm-sousnav{display:flex;gap:6px;padding:5px;margin:0 0 16px;background:#eef1f5;border-radius:14px;width:max-content;max-width:100%;overflow-x:auto}
.trm-sousnav button{display:inline-flex;align-items:center;gap:8px;border:0;background:transparent;border-radius:10px;padding:10px 18px;font-size:13px;font-weight:750;color:#475467;cursor:pointer;white-space:nowrap}
.trm-sousnav button span{font-size:14px;opacity:.8}.trm-sousnav button em{font-style:normal;font-size:11px;background:#d0d5dd;color:#1d2939;border-radius:999px;padding:1px 7px}
.trm-sousnav button.on{background:#fff;color:#1b2432;box-shadow:0 1px 4px rgba(16,24,40,.12)}.trm-sousnav button.on em{background:#d5a33c;color:#1b2432}
#trAdminContent.trm-vue-biblio>*:not(#trmSousNav):not(#trmBibliotheque){display:none!important}
#trAdminContent.trm-vue-campagne>#trmBibliotheque{display:none!important}
.trm-retour{margin-left:8px;min-height:32px!important;padding:6px 11px!important}
.trm-apercu-pro{background:linear-gradient(180deg,#f8f9fb,#eef1f6)!important;border:1px solid #e4e7ec!important;border-radius:16px!important}
.trm-apercu-pro .tr-admin-panel-head{display:flex;align-items:flex-start;justify-content:space-between;gap:12px;flex-wrap:wrap}
.trm-ap-outils{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
.trm-ap-modele{display:inline-flex;align-items:center;gap:8px;border:1px solid #e4e7ec;background:#fff;border-radius:10px;padding:7px 10px;font-size:12px;font-weight:650;color:#1d2939;cursor:pointer}
.trm-ap-modele b{color:#b7791f;font-weight:750}.trm-ap-modele:hover{border-color:#d5a33c}
.trm-ap-pastille{width:9px;height:9px;border-radius:50%;background:linear-gradient(135deg,#f59e0b,#ea580c)}
.trm-ap-enveloppe{background:#fff;padding:16px 18px 14px!important}
.trm-ap-exp{display:flex;gap:10px;align-items:center;margin-bottom:10px}.trm-ap-exp>div{min-width:0;font-size:12.5px;color:#1d2939}
.trm-ap-exp>div>span{color:#667085}.trm-ap-exp small{display:block;color:#667085;font-size:11.5px;margin-top:2px}
.trm-ap-avatar{width:36px;height:36px;border-radius:50%;background:linear-gradient(135deg,#1c1611,#3b2f24);color:#f5c46b;display:flex;align-items:center;justify-content:center;font-weight:800;font-size:12px;flex-shrink:0}
.trm-ap-objet{display:block;font-size:17px;line-height:1.35;color:#101828;letter-spacing:-.01em}
.trm-ap-enveloppe>p{display:none}
.trm-ap-boite{background:#fff!important;border:1px solid #e4e7ec!important;border-radius:14px!important;padding:0!important;overflow:hidden;box-shadow:0 18px 40px rgba(16,24,40,.08)}
.trm-ap-chrome{display:flex;align-items:center;gap:6px;padding:8px 14px;background:#f2f4f7;border-top:1px solid #e4e7ec;border-bottom:1px solid #e4e7ec}
.trm-ap-chrome i{width:9px;height:9px;border-radius:50%;background:#d0d5dd}.trm-ap-chrome i:first-child{background:#f97066}.trm-ap-chrome i:nth-child(2){background:#fdb022}.trm-ap-chrome i:nth-child(3){background:#32d583}
.trm-ap-chrome span{margin-left:8px;font-size:11px;color:#667085}
.trm-ap-ecran{background:#e9ecf1;display:flex;justify-content:center;padding:18px;transition:padding .2s}
.trm-ap-ecran iframe{height:640px!important;max-width:700px;border-radius:8px!important;box-shadow:0 2px 12px rgba(0,0,0,.08);background:#fff!important;transition:width .25s,max-width .25s}
.trm-ap-ecran.mobile iframe{width:390px!important;max-width:390px;height:700px!important;border-radius:28px!important;border:10px solid #1d2939!important}
@media(max-width:900px){.trm-ed{grid-template-columns:1fr;overflow:auto}.trm-ed-g{border-right:0;border-bottom:1px solid #eaecf0}.trm-champs{grid-template-columns:1fr}#trmCode{min-height:300px}.trm-ed-d{min-height:560px}.trm-ins{margin-left:0}}`;
    document.head.appendChild(s);
  }
})();
