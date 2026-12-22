/* ============================================================
   ACCÈS PRIVILÉGIÉS (espace restaurant).
   L'exemption est appliquée par la base (migration 20261223_acces_privilegies) : l'état commercial
   du restaurant est projeté sur le niveau accordé, donc toutes les vérifications existantes donnent
   déjà les vraies fonctionnalités Starter / Premium. Ce fichier ne débloque RIEN lui-même ; il :
     1) synchronise l'accès au chargement (tr_mon_acces_privilegie) et recharge l'état si la base l'a modifié ;
     2) affiche le message personnalisé tout en haut de Paiements → Gérer mon paiement (page Abonnement) ;
     3) remplace, pour un bénéficiaire actif, le badge et le bandeau d'abonnement (pas d'« expiré », pas de renouvellement obligatoire).
   ============================================================ */
(function () {
  'use strict';
  if (typeof loadRestaurantCore !== 'function' || typeof dashAbonnement !== 'function' || typeof renderPlanBadgeAndBanner !== 'function') return;
  const P = window.trAccesPrivilegie = {restaurant: null, etat: null, enCours: null};
  const esc = v => (typeof escapeHtml === 'function' ? escapeHtml(v) : String(v == null ? '' : v).replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c])));
  const NIVEAU = n => (n === 'pro' ? 'Premium' : 'Starter');
  const dateFr = d => { try { return new Intl.DateTimeFormat('fr-FR', {dateStyle: 'long', timeZone: 'UTC'}).format(new Date(String(d) + 'T12:00:00Z')); } catch (e) { return String(d || ''); } };
  const actif = () => !!(P.etat && P.etat.actif && String(P.restaurant) === String(RESTAURANT && RESTAURANT.id));

  async function synchroniser(restaurantId, recharger) {
    if (!currentUser || !restaurantId || typeof supabaseClient === 'undefined' || !supabaseClient) return;
    if (P.enCours) return P.enCours;
    P.enCours = (async () => {
      try {
        const {data, error} = await supabaseClient.rpc('tr_mon_acces_privilegie', {p_restaurant_id: restaurantId});
        if (error || !data) { P.restaurant = restaurantId; P.etat = null; return; }
        P.restaurant = restaurantId; P.etat = data;
        if (data.changement && recharger) await recharger();
        if (String(RESTAURANT.id) === String(restaurantId)) {
          renderPlanBadgeAndBanner();
          if (typeof state !== 'undefined' && state.view === 'dashboard' && typeof renderDashSection === 'function' && (state.dashSection === 'abonnement' || data.changement)) renderDashSection(state.dashSection);
        }
      } catch (e) { /* réseau indisponible : l'état serveur reste la référence, rien n'est débloqué localement */ }
      finally { P.enCours = null; }
    })();
    return P.enCours;
  }

  const coreOriginal = loadRestaurantCore;
  window.loadRestaurantCore = async function (restaurantId, fastDashboard, deferCatalog) {
    const ok = await coreOriginal.apply(this, arguments);
    if (ok && currentUser && (typeof viewerIsStaff !== 'undefined' && viewerIsStaff || (typeof state !== 'undefined' && state.view === 'dashboard') || String(RESTAURANT.id) === String(restaurantId))) {
      if (String(P.restaurant) !== String(restaurantId)) P.etat = null;
      synchroniser(restaurantId, () => coreOriginal(restaurantId, true, false));
    }
    return ok;
  };

  const bandeauOriginal = renderPlanBadgeAndBanner;
  window.renderPlanBadgeAndBanner = function () {
    bandeauOriginal.apply(this, arguments);
    if (!actif()) return;
    const badge = document.getElementById('planBadgeTop');
    if (badge) badge.innerHTML = `<span class="pill pill-forest" title="Accès privilégié accordé par TerangaResto">★ Accès privilégié · ${esc(NIVEAU(P.etat.niveau))}</span>`;
    const banner = document.getElementById('planBanner');
    if (banner) { banner.innerHTML = ''; const annonces = typeof trMessagesHtml === 'function' ? trMessagesHtml('bandeau') : ''; if (annonces) banner.insertAdjacentHTML('beforeend', annonces); }
  };

  function messageHtml(e) {
    const periode = e.permanent ? 'Accès permanent' : `Du ${dateFr(e.date_debut)} au ${dateFr(e.date_fin)} inclus`;
    const m = e.message;
    return `<section id="trAccesPrivilegieMessage" aria-label="Accès privilégié" style="max-width:560px;margin:0 0 18px;border-radius:18px;padding:18px 20px;background:linear-gradient(135deg,#fbf3e2 0%,#f4e6c8 100%);border:1px solid #e8d3a6;box-shadow:0 10px 26px rgba(139,94,20,.10);color:#3a2a0f;position:relative;overflow:hidden;">
      <div aria-hidden="true" style="position:absolute;right:-24px;top:-24px;width:110px;height:110px;border-radius:50%;background:radial-gradient(circle,rgba(232,135,30,.22),transparent 70%);"></div>
      <div style="display:flex;align-items:center;gap:10px;margin-bottom:8px;">
        <span aria-hidden="true" style="width:34px;height:34px;border-radius:11px;background:#2b1810;color:#f6c76b;display:inline-flex;align-items:center;justify-content:center;font-size:17px;">★</span>
        <div><p style="font-size:11px;letter-spacing:.08em;text-transform:uppercase;font-weight:700;color:#8a5a12;margin:0;">Accès privilégié · ${esc(NIVEAU(e.niveau))}</p>
        <h2 class="font-display" style="font-size:18px;margin:2px 0 0;line-height:1.25;">${esc(m ? m.titre : 'Accès privilégié TerangaResto')}</h2></div></div>
      ${m ? `<p style="font-size:13.5px;line-height:1.65;margin:0;">${esc(m.texte)}</p>` : ''}
      <p style="font-size:12px;margin:10px 0 0;color:#6b4a14;font-weight:600;">${esc(periode)}${m && m.info ? ' · ' + esc(m.info) : ''}</p>
    </section>`;
  }
  function carteStatut(e) {
    return `<div class="card" style="padding:18px;max-width:560px;margin-bottom:16px;">
      <div class="flex justify-between items-center"><div><p style="font-size:12px;color:var(--ink-soft);">Votre accès</p><p class="font-display" style="font-size:19px;">${esc(NIVEAU(e.niveau))} — accès privilégié</p></div>
      <span class="pill pill-forest">Actif</span></div>
      <p style="font-size:11.5px;color:var(--ink-faint);margin-top:10px;">Aucun abonnement à souscrire ni à renouveler pendant la période accordée${e.permanent ? ' (accès permanent)' : ` (jusqu’au ${esc(dateFr(e.date_fin))} inclus)`}. Les offres ci-dessous restent consultables, sans obligation.</p></div>`;
  }

  const abonnementOriginal = dashAbonnement;
  window.dashAbonnement = function () {
    const html = abonnementOriginal.apply(this, arguments);
    if (!actif()) return html;
    const tpl = document.createElement('template'); tpl.innerHTML = html;
    const carteForfait = Array.from(tpl.content.querySelectorAll('.card')).find(c => /Forfait actuel/.test(c.textContent) && c.id !== 'abonCard');
    if (carteForfait) { const t = document.createElement('template'); t.innerHTML = carteStatut(P.etat); carteForfait.replaceWith(t.content); }
    const t2 = document.createElement('template'); t2.innerHTML = messageHtml(P.etat);
    tpl.content.insertBefore(t2.content, tpl.content.firstChild);
    const hote = document.createElement('div'); hote.appendChild(tpl.content); return hote.innerHTML;
  };

  if (typeof RESTAURANT !== 'undefined' && RESTAURANT && RESTAURANT.id && typeof currentUser !== 'undefined' && currentUser) synchroniser(RESTAURANT.id, () => coreOriginal(RESTAURANT.id, true, false));
})();
