/* =====================================================================
   Réservations de table — site public du restaurant.
   - Fenêtre de réservation TerangaResto (ouverte par un bouton « Réserver » du thème) ;
   - relais des formulaires de réservation intégrés aux thèmes « bloc de code » (cadre isolé) ;
   - enregistrement réel par la fonction serveur tr_reserver : aucune confirmation n'est affichée
     tant que le serveur n'a pas renvoyé la référence de la réservation enregistrée.
   ===================================================================== */
(function () {
  'use strict';
  const E = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
  const cleNeuve = () => { const a = new Uint8Array(16); crypto.getRandomValues(a); return Array.from(a, b => b.toString(16).padStart(2, '0')).join(''); };
  const aujourdhui = () => { const d = new Date(); return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10); };
  const restoId = () => (typeof RESTAURANT !== 'undefined' && RESTAURANT && RESTAURANT.id) || null;
  const restoNom = () => (typeof RESTAURANT !== 'undefined' && RESTAURANT && (RESTAURANT.name || RESTAURANT.nom)) || '';
  function apercu() {
    try { return (typeof trThemeParametresApercu === 'function' && !!trThemeParametresApercu()) || /[?&]tr_editeur=/.test(location.search); } catch (e) { return false; }
  }
  function messageErreur(e) {
    const m = String((e && e.message) || '');
    if (/^[A-ZÀ-Ý]/.test(m) && m.length < 200 && !/function|relation|column|syntax|permission denied|violates|JWT|fetch/i.test(m)) return m;
    return "La demande n'a pas pu être enregistrée. Réessayez ou appelez le restaurant.";
  }
  async function envoyer(d, cle) {
    if (apercu()) return {ok: false, message: "Aperçu : aucune réservation n'est envoyée depuis l'éditeur. Elle le sera depuis votre site publié."};
    const id = restoId();
    if (!id || typeof supabaseClient === 'undefined') return {ok: false, message: 'Réservation indisponible pour le moment. Appelez le restaurant.'};
    try {
      const r = await supabaseClient.rpc('tr_reserver', {p_restaurant_id: id, p_donnees: d, p_cle: cle});
      if (r.error) return {ok: false, message: messageErreur(r.error)};
      const v = r.data || {};
      if (!v.ok || !v.numero) return {ok: false, message: "La demande n'a pas pu être enregistrée. Réessayez."};
      // Notification e-mail au restaurant (selon le canal qu'il a choisi) : jeton à usage unique, sans bloquer le client.
      if (v.id && v.jeton && supabaseClient.functions) { try { supabaseClient.functions.invoke('send-order-email', {body: {restaurant_id: id, reservation_id: v.id, token: v.jeton}}).catch(() => {}); } catch (e) {} }
      return {ok: true, numero: String(v.numero), deja: !!v.deja};
    } catch (e) { return {ok: false, message: 'Connexion impossible. Vérifiez votre connexion puis réessayez.'}; }
  }
  const nettoyer = (v, n) => String(v == null ? '' : v).trim().slice(0, n);
  function donneesPropres(x, source) {
    const p = parseInt(x.personnes, 10);
    return {nom: nettoyer(x.nom, 80), telephone: nettoyer(x.telephone, 25), email: nettoyer(x.email, 120), date: nettoyer(x.date, 10), heure: nettoyer(x.heure, 8),
      personnes: Number.isFinite(p) ? p : 0, occasion: nettoyer(x.occasion, 80), message: nettoyer(x.message, 1000), source};
  }
  function dateLongue(d) { try { return new Date(d + 'T12:00:00').toLocaleDateString('fr-FR', {weekday: 'long', day: 'numeric', month: 'long'}); } catch (e) { return d; } }

  /* ---------- Réglages publics du restaurant (activation, créneaux, taille des groupes) ----------
     Lus une fois par restaurant. Réservation ACTIVÉE par défaut : seul un « désactivé » explicite masque les boutons. */
  const configs = {};
  window.trResaConfigCharger = function (id, forcer) {
    if (!id || typeof supabaseClient === 'undefined') return Promise.resolve(null);
    if (configs[id] && !forcer) return configs[id];
    configs[id] = Promise.resolve(supabaseClient.rpc('tr_reservation_config', {p_restaurant_id: id}))
      .then(r => { if (r && r.error) throw r.error; const c = (r && r.data) || {actif: false}; if (restoId() === id) { window.__trResaConfig = c; try { window.trResaMarquerBoutons(); } catch (e) {} } return c; })
      .catch(() => { delete configs[id]; if (restoId() === id && !window.__trResaConfig) window.__trResaConfig = {actif: false, indisponible: true}; return null; });
    return configs[id];
  };
  const cfg = () => window.__trResaConfig || null;
  /* Thèmes construits (hors blocs isolés) : boutons « Réserver » masqués quand le restaurant n'accepte pas les
     réservations en ligne (jamais un bouton qui mène à une fonction indisponible). */
  window.trResaMarquerBoutons = function (racine) {
    const c = cfg(), ferme = !!c && !c.actif && !c.indisponible;
    // Vitrine native (sans thème) : boutons « Réserver une table » affichés seulement quand le restaurant les accepte.
    if (document.body) document.body.classList.toggle('tr-resa-on', !!c && !!c.actif);
    if (!document.getElementById('trrNatif')) { const st = document.createElement('style'); st.id = 'trrNatif'; st.textContent = 'body:not(.tr-resa-on) .tr-resa-natif{display:none!important}.tr-resa-hero{margin-left:10px;background:rgba(255,255,255,.12);color:#fff;border:1.5px solid rgba(255,255,255,.75);backdrop-filter:blur(4px)}.tr-resa-hero:hover{background:#fff;color:#1c1714}@media(max-width:520px){.tr-resa-hero{margin:10px 0 0}}'; (document.head || document.documentElement).appendChild(st); }
    const page = racine || document.getElementById('trbPage'); if (!page) return;
    if (page.classList.contains('trb-mode-edition') || /[?&]tr_editeur=/.test(location.search)) return;
    page.querySelectorAll('a,button,[data-tr-reserver]').forEach(a => {
      if (a.closest('iframe') || a.closest('form')) return;
      const t = (a.textContent || '').trim(), h = a.getAttribute('href') || '';
      const resa = a.hasAttribute('data-tr-reserver') || /^#\/?(r[ée]serv|booking)/i.test(h) || (/r[ée]serv/i.test(t) && t.length < 60 && !/command/i.test(t));
      if (resa) a.classList.toggle('tr-resa-indispo', ferme);
    });
    if (!document.getElementById('trrMasque')) { const st = document.createElement('style'); st.id = 'trrMasque'; st.textContent = '#trbPage .tr-resa-indispo{display:none!important}'; document.head.appendChild(st); }
  };
  function dateOk(d) {
    const c = cfg(); if (!c || !Array.isArray(c.horaires) || c.horaires.length !== 7) return true;
    const j = new Date(d + 'T12:00:00').getDay(), h = c.horaires[j === 0 ? 6 : j - 1];
    return !(h && h.open === false);
  }

  /* ---------- Formulaire intégré à un thème « bloc de code » : réponse au cadre isolé ---------- */
  window.trReservationDepuisCadre = async function (cadre, d, edition) {
    const repondre = o => { try { cadre.contentWindow.postMessage(Object.assign({trbResa: cadre.dataset.trbCode, req: d.req}, o), '*'); } catch (e) {} };
    if (edition) return repondre({ok: false, message: "Aperçu : aucune réservation n'est envoyée depuis l'éditeur."});
    const x = d && typeof d.donnees === 'object' && d.donnees ? d.donnees : {};
    const cle = typeof x.cle === 'string' && /^[A-Za-z0-9_-]{16,64}$/.test(x.cle) ? x.cle : cleNeuve();
    repondre(await envoyer(donneesPropres(x, 'theme'), cle));
  };

  /* ---------- Fenêtre de réservation TerangaResto ---------- */
  const CSS = `.trr-fond{position:fixed;inset:0;z-index:2147483000;background:rgba(15,12,10,.55);backdrop-filter:blur(3px);display:flex;align-items:center;justify-content:center;padding:16px;animation:trrIn .18s ease}
@keyframes trrIn{from{opacity:0}to{opacity:1}}
.trr-carte{position:relative;width:min(520px,100%);max-height:calc(100vh - 32px);overflow:auto;background:#fffdf9;color:#1c1714;border-radius:22px;box-shadow:0 30px 80px rgba(0,0,0,.35);font-family:system-ui,-apple-system,"Segoe UI",sans-serif}
.trr-tete{padding:26px 28px 18px;background:linear-gradient(135deg,#1f2a24,#2d3b33);color:#fff;border-radius:22px 22px 0 0}
.trr-sur{margin:0 0 6px;font-size:11px;letter-spacing:.16em;text-transform:uppercase;color:#e7c48d;font-weight:600}
.trr-tete h2{margin:0;font:600 26px/1.15 Georgia,"Times New Roman",serif}
.trr-tete p{margin:8px 0 0;font-size:13px;line-height:1.5;color:rgba(255,255,255,.78)}
.trr-fermer{position:absolute;top:14px;right:14px;width:36px;height:36px;border-radius:50%;border:0;background:rgba(255,255,255,.14);color:#fff;font-size:20px;line-height:1;cursor:pointer}
.trr-fermer:hover{background:rgba(255,255,255,.26)}
.trr-form{padding:22px 28px 26px;display:grid;grid-template-columns:1fr 1fr;gap:14px}
.trr-champ{display:flex;flex-direction:column;gap:6px;min-width:0}.trr-large{grid-column:1/-1}
.trr-champ label{font-size:12px;font-weight:600;color:#5b4d44}
.trr-champ input,.trr-champ select,.trr-champ textarea{width:100%;box-sizing:border-box;padding:12px 13px;border:1px solid #e3d9cf;border-radius:12px;background:#fff;color:#1c1714;font:15px system-ui,sans-serif;outline:none;transition:border-color .15s,box-shadow .15s}
.trr-champ textarea{min-height:78px;resize:vertical}
.trr-champ input:focus,.trr-champ select:focus,.trr-champ textarea:focus{border-color:#b8873f;box-shadow:0 0 0 3px rgba(184,135,63,.18)}
.trr-champ .trr-faux{border-color:#d4483b!important;box-shadow:0 0 0 3px rgba(212,72,59,.12)!important}
.trr-pers{display:flex;align-items:center;border:1px solid #e3d9cf;border-radius:12px;background:#fff;overflow:hidden}
.trr-pers button{width:44px;height:46px;border:0;background:#f6efe7;font-size:20px;cursor:pointer;color:#1c1714}
.trr-pers input{border:0!important;box-shadow:none!important;text-align:center;font-weight:600}
.trr-etat{grid-column:1/-1;font-size:13px;line-height:1.5;border-radius:12px;padding:0}
.trr-etat:not(:empty){padding:11px 13px;background:#fdf0ee;color:#8a2a1f;border:1px solid #f2c4bd}
.trr-btn{grid-column:1/-1;padding:15px 18px;border:0;border-radius:14px;background:#1f2a24;color:#fff;font:600 15px system-ui,sans-serif;cursor:pointer;transition:transform .15s,opacity .15s}
.trr-btn:hover{transform:translateY(-1px)}.trr-btn:disabled{opacity:.6;cursor:wait;transform:none}
.trr-mention{grid-column:1/-1;margin:-4px 0 0;font-size:11.5px;color:#8a7a6e;text-align:center}
.trr-ok{padding:30px 28px 28px;text-align:center}
.trr-coche{width:62px;height:62px;margin:0 auto 14px;border-radius:50%;background:#e8f5ec;color:#1f7a45;display:flex;align-items:center;justify-content:center;font-size:30px}
.trr-ok h3{margin:0 0 6px;font:600 24px Georgia,serif}.trr-ok>p{margin:0 0 18px;color:#5b4d44;font-size:14px;line-height:1.55}
.trr-recap{text-align:left;background:#f8f2ea;border-radius:16px;padding:14px 16px;margin-bottom:18px;display:grid;gap:8px;font-size:14px}
.trr-recap div{display:flex;justify-content:space-between;gap:12px}.trr-recap span{color:#7a6a5e}.trr-recap b{text-align:right}
@media(max-width:520px){.trr-form{grid-template-columns:1fr;padding:18px 18px 22px}.trr-tete{padding:22px 20px 16px}.trr-ok{padding:24px 18px}}`;
  /* Heures proposées : créneaux du restaurant, sinon toutes les 30 min pendant l'ouverture du jour choisi
     (la dernière une demi-heure avant la fermeture). Même règle que le serveur (tr_reserver). */
  const mn = t => { const m = /^(\d{1,2}):(\d{2})$/.exec(String(t || '')); return m ? (+m[1]) * 60 + (+m[2]) : null; };
  const hm = x => { x = ((x % 1440) + 1440) % 1440; return String(Math.floor(x / 60)).padStart(2, '0') + ':' + String(x % 60).padStart(2, '0'); };
  const plage = j => { const de = mn(j && j.from); let a = mn(j && j.to); if (de == null || a == null || de === a) return null; if (a < de) a += 1440; return [de, a]; };
  const jourDe = d => { const c = cfg(), h = c && Array.isArray(c.horaires) && c.horaires.length === 7 ? c.horaires : null; return h && d ? h[(new Date(d + 'T12:00:00').getDay() + 6) % 7] : undefined; };
  function heures(d) {
    const c = cfg(); if (c && Array.isArray(c.creneaux) && c.creneaux.length) return c.creneaux.slice();
    const j = jourDe(d), p = j === undefined ? [11 * 60, 23 * 60] : (j && j.open !== false ? plage(j) : null), l = [];
    if (p) for (let x = Math.ceil(p[0] / 30) * 30; x <= p[1] - 30; x += 30) l.push(hm(x));
    return l;
  }
  function heureOk(d, h) {
    const c = cfg(); if (c && Array.isArray(c.creneaux) && c.creneaux.length) return true;
    const j = jourDe(d), p = j ? plage(j) : null; if (!p || j.open === false) return true;
    let x = mn(h); if (x == null) return true; if (x < p[0]) x += 1440; return x >= p[0] && x < p[1];
  }
  let cleFenetre = null;
  function fermer() { const f = document.getElementById('trrFenetre'); if (f) f.remove(); document.removeEventListener('keydown', echap); }
  function echap(e) { if (e.key === 'Escape') fermer(); }
  window.trOuvrirReservation = function () {
    const c = cfg();
    if (!apercu() && c && !c.actif) { if (typeof toast === 'function') toast(c.indisponible ? 'Réservation momentanément indisponible : appelez le restaurant.' : 'Ce restaurant ne prend pas de réservation en ligne : appelez-le directement.'); return; }
    const pmax = (c && Number(c.personnes_max)) || 200, jmax = (c && Number(c.jours_max)) || 365;
    if (!document.getElementById('trrStyle')) { const s = document.createElement('style'); s.id = 'trrStyle'; s.textContent = CSS; document.head.appendChild(s); }
    fermer(); cleFenetre = cleNeuve();
    const nom = restoNom(), d0 = aujourdhui();
    const el = document.createElement('div');
    el.className = 'trr-fond'; el.id = 'trrFenetre'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-labelledby', 'trrTitre');
    el.innerHTML = `<div class="trr-carte">
      <button type="button" class="trr-fermer" aria-label="Fermer" data-trr-fermer>×</button>
      <div class="trr-tete">${nom ? `<p class="trr-sur">${E(nom)}</p>` : ''}<h2 id="trrTitre">Réserver une table</h2><p>Votre demande est transmise directement au restaurant, qui vous confirmera la disponibilité.</p></div>
      <form class="trr-form" novalidate>
        <div class="trr-champ"><label for="trrDate">Date</label><input id="trrDate" name="date" type="date" min="${d0}" max="${new Date(Date.now() + jmax * 864e5).toISOString().slice(0, 10)}" value="${d0}" required></div>
        <div class="trr-champ"><label for="trrHeure">Heure</label><select id="trrHeure" name="heure" required><option value="">Choisir</option>${heures(d0).map(h => `<option>${h}</option>`).join('')}</select></div>
        <div class="trr-champ"><label for="trrPers">Personnes</label><div class="trr-pers"><button type="button" data-trr-pers="-1" aria-label="Une personne de moins">−</button><input id="trrPers" name="personnes" type="number" min="1" max="${pmax}" value="2" inputmode="numeric"><button type="button" data-trr-pers="1" aria-label="Une personne de plus">+</button></div></div>
        <div class="trr-champ"><label for="trrOcc">Occasion <span style="font-weight:400;color:#9a8a7e">(facultatif)</span></label><select id="trrOcc" name="occasion"><option value="">—</option><option>Repas</option><option>Anniversaire</option><option>Rendez-vous professionnel</option><option>Célébration</option><option>Rendez-vous en amoureux</option></select></div>
        <div class="trr-champ trr-large"><label for="trrNom">Nom et prénom</label><input id="trrNom" name="nom" autocomplete="name" maxlength="80" placeholder="Votre nom" required></div>
        <div class="trr-champ trr-large"><label for="trrTel">Téléphone</label><input id="trrTel" name="telephone" type="tel" autocomplete="tel" maxlength="25" placeholder="+221 77 000 00 00" required></div>
        <div class="trr-champ trr-large"><label for="trrMsg">Message <span style="font-weight:400;color:#9a8a7e">(facultatif)</span></label><textarea id="trrMsg" name="message" maxlength="1000" placeholder="Allergie, chaise bébé, table en terrasse…"></textarea></div>
        <div class="trr-etat" role="alert" aria-live="polite"></div>
        <button type="submit" class="trr-btn">Envoyer ma demande de réservation</button>
        <p class="trr-mention">Aucun paiement n'est demandé. Le restaurant vous recontacte pour confirmer.</p>
      </form></div>`;
    document.body.appendChild(el);
    document.addEventListener('keydown', echap);
    el.addEventListener('click', e => { if (e.target === el || e.target.closest('[data-trr-fermer]')) fermer(); const b = e.target.closest('[data-trr-pers]'); if (b) { const i = el.querySelector('#trrPers'); i.value = Math.max(1, Math.min(pmax, (parseInt(i.value, 10) || 1) + Number(b.dataset.trrPers))); } });
    const form = el.querySelector('form');
    form.elements.date.addEventListener('change', () => { const sel = form.elements.heure, v0 = sel.value, l = heures(form.elements.date.value);
      sel.innerHTML = '<option value="">' + (l.length ? 'Choisir' : 'Fermé ce jour-là') + '</option>' + l.map(h => `<option>${h}</option>`).join(''); if (l.includes(v0)) sel.value = v0; });
    form.addEventListener('submit', async e => {
      e.preventDefault();
      const etat = form.querySelector('.trr-etat'), btn = form.querySelector('.trr-btn');
      form.querySelectorAll('.trr-faux').forEach(x => x.classList.remove('trr-faux'));
      const v = n => String(form.elements[n].value || '').trim();
      const faux = (n, m) => { const x = form.elements[n]; x.classList.add('trr-faux'); x.focus(); etat.textContent = m; return false; };
      const ok = (v('date') && v('date') >= aujourdhui() || faux('date', 'Choisissez une date à partir d’aujourd’hui.'))
        && (dateOk(v('date')) || faux('date', 'Le restaurant est fermé ce jour-là : choisissez une autre date.'))
        && ((parseInt(v('personnes'), 10) || 0) <= pmax || faux('personnes', `Pour plus de ${pmax} personnes, appelez directement le restaurant.`))
        && (v('heure') || faux('heure', 'Choisissez une heure.'))
        && (heureOk(v('date'), v('heure')) || faux('heure', 'Le restaurant est fermé à cette heure-là : choisissez une heure pendant l’ouverture.'))
        && ((parseInt(v('personnes'), 10) || 0) >= 1 || faux('personnes', 'Indiquez le nombre de personnes.'))
        && (v('nom').length >= 2 || faux('nom', 'Indiquez votre nom.'))
        && (/^[+0-9 ().-]{7,25}$/.test(v('telephone')) && v('telephone').replace(/\D/g, '').length >= 7 || faux('telephone', 'Indiquez un numéro de téléphone valide.'));
      if (!ok) return;
      etat.textContent = ''; btn.disabled = true; btn.textContent = 'Envoi en cours…';
      const d = donneesPropres({nom: v('nom'), telephone: v('telephone'), date: v('date'), heure: v('heure'), personnes: v('personnes'), occasion: v('occasion'), message: v('message')}, 'fenetre');
      const r = await envoyer(d, cleFenetre);
      btn.disabled = false; btn.textContent = 'Envoyer ma demande de réservation';
      if (!r.ok) { etat.textContent = r.message; return; }
      cleFenetre = cleNeuve();
      const carte = el.querySelector('.trr-carte');
      carte.querySelector('form').remove();
      carte.insertAdjacentHTML('beforeend', `<div class="trr-ok" role="status"><div class="trr-coche">✓</div><h3>Demande envoyée</h3>
        <p>${nom ? E(nom) + ' a bien reçu' : 'Le restaurant a bien reçu'} votre demande. Vous serez recontacté(e) au <b>${E(d.telephone)}</b> pour la confirmation.</p>
        <div class="trr-recap"><div><span>Date</span><b>${E(dateLongue(d.date))}</b></div><div><span>Heure</span><b>${E(d.heure)}</b></div><div><span>Personnes</span><b>${d.personnes}</b></div><div><span>Au nom de</span><b>${E(d.nom)}</b></div><div><span>Référence</span><b>${E(r.numero)}</b></div></div>
        <button type="button" class="trr-btn" data-trr-fermer style="width:100%">Fermer</button></div>`);
    });
    setTimeout(() => { const h = el.querySelector('#trrHeure'); if (h) h.focus(); }, 60);
  };

  /* ---------- Boutons « Réserver » des thèmes construits (hors blocs de code) ---------- */
  document.addEventListener('click', e => {
    if (e.defaultPrevented) return;
    const page = document.getElementById('trbPage');
    if (!page || page.classList.contains('trb-mode-edition')) return;
    const a = e.target.closest && e.target.closest('a,[data-tr-reserver]');
    if (!a || !page.contains(a) || a.closest('form')) return;
    const href = a.getAttribute('href') || '', txt = (a.textContent || '').trim();
    const marque = a.hasAttribute('data-tr-reserver') || /^#\/?(r[ée]serv|booking)/i.test(href) || (/r[ée]serv/i.test(txt) && txt.length < 60);
    if (!marque) return;
    if (href && !href.startsWith('#')) return;                 // lien externe voulu par le thème (téléphone, WhatsApp…)
    if (/^#\//.test(href)) return;                             // page « Réservation » du thème
    if (href.length > 1) { try { const c = page.querySelector(href); if (c && c.querySelector('form')) return; } catch (x) {} }
    e.preventDefault();
    window.trOuvrirReservation();
  });
})();
