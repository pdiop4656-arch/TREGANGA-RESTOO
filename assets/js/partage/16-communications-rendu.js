/* =====================================================================
   COMMUNICATIONS — moteur de rendu COMMUN (aperçu de l'administration = affichage réel dans l'espace gestionnaire).
   - 7 positions (haut, bas, centre, gauche, droite, plein écran, haut + bas), 4 formats (bandeau, compact, standard, grand) ;
   - styles libres (toute couleur, tailles, graisse, alignement, espacements, dimensions, arrondis, ombres, dégradés),
     réglables pour le message et pour chaque bloc ;
   - mise en page par requêtes de conteneur (@container) : le même message se comporte de la même façon dans le cadre
     d'aperçu (ordinateur / tablette / téléphone) et dans l'écran réel ; grandes fenêtres : défilement interne ;
   - messages normaux : croix « X » obligatoire ; obligatoires : aucune croix, voile bloquant (si le verrouillage est actif) ;
   - compte à rebours calculé à partir de l'échéance enregistrée côté serveur et de l'heure du serveur.
   Le contenu est assaini à l'affichage (couleurs et tailles validées, texte échappé, liens http(s)/mailto/tel seulement).
   ===================================================================== */
(function () {
  'use strict';
  const E = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
  const COULEUR = v => { v = String(v == null ? '' : v).trim(); return /^#[0-9a-f]{3,8}$/i.test(v) || /^rgba?\(\s*[\d.\s,%]+\)$/i.test(v) || /^(transparent|white|black)$/i.test(v) ? v : ''; };
  const NB = (v, min, max, def) => { const n = parseFloat(v); return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : def; };
  const ALIGN = v => ['left', 'center', 'right'].includes(v) ? v : '';
  const GRAISSE = v => ['300', '400', '500', '600', '700', '800', '900'].includes(String(v)) ? String(v) : '';
  const POLICES = {systeme: 'system-ui,-apple-system,"Segoe UI",Roboto,sans-serif', elegante: 'Georgia,"Times New Roman",serif', moderne: '"Trebuchet MS","Segoe UI",sans-serif', mono: 'ui-monospace,Menlo,Consolas,monospace'};
  const OMBRES = {aucune: 'none', douce: '0 6px 20px rgba(15,23,42,.10)', moyenne: '0 14px 40px rgba(15,23,42,.18)', forte: '0 28px 80px rgba(15,23,42,.32)'};
  const POSITIONS = {haut: 'En haut', bas: 'En bas', centre: 'Au centre', gauche: 'Côté gauche', droite: 'Côté droit', plein_ecran: 'Plein écran', haut_bas: 'En haut et en bas'};
  const FORMATS = {bandeau: 'Bandeau discret', compact: 'Compact', standard: 'Standard', grand: 'Grande fenêtre'};
  const SCENARIOS = {suspension: 'Suspension programmée', regularisation: 'Date limite de régularisation', intervention: 'Intervention administrative obligatoire', blocage_temporaire: 'Blocage temporaire', reactivation: 'Décision de réactivation'};
  const ACTIONS = {aucune: 'Aucune action automatique', suspendre: 'Suspendre le compte (site hors ligne)', lever_verrouillage: 'Lever le verrouillage', reactiver: 'Réactiver le compte'};
  const LIBELLES_COMPTE = {suspension: 'Temps restant avant la suspension', regularisation: 'Temps restant pour régulariser', blocage_temporaire: 'Fin du blocage dans', reactivation: 'Réactivation dans', intervention: 'Échéance dans'};
  const ICONES = {
    info: '<circle cx="12" cy="12" r="10"/><path d="M12 16v-4M12 8h.01"/>',
    alerte: '<path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z"/><path d="M12 9v4M12 17h.01"/>',
    succes: '<circle cx="12" cy="12" r="10"/><path d="m8 12 3 3 5-6"/>',
    outil: '<path d="M14.7 6.3a4 4 0 0 0-5.4 5.4L3 18l3 3 6.3-6.3a4 4 0 0 0 5.4-5.4l-2.6 2.6-2.3-.7-.7-2.3z"/>',
    etoile: '<path d="m12 2 3.1 6.3 6.9 1-5 4.9 1.2 6.8L12 17.8 5.8 21l1.2-6.8-5-4.9 6.9-1z"/>',
    cadeau: '<rect x="3" y="8" width="18" height="4" rx="1"/><path d="M12 8v13M5 12v9h14v-9M7.5 8a2.5 2.5 0 1 1 0-5C10 3 12 8 12 8s2-5 4.5-5a2.5 2.5 0 1 1 0 5"/>',
    calendrier: '<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/>',
    cadenas: '<rect x="4" y="11" width="16" height="11" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
    megaphone: '<path d="m3 11 18-5v12L3 14v-3z"/><path d="M11.6 16.8a3 3 0 1 1-5.8-1.6"/>',
    tarif: '<path d="M20.6 13.4 13.4 20.6a2 2 0 0 1-2.8 0L2 12V2h10l8.6 8.6a2 2 0 0 1 0 2.8z"/><path d="M7 7h.01"/>',
    horloge: '<circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/>',
    coeur: '<path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1-1.1a5.5 5.5 0 0 0-7.8 7.8l1 1.1L12 21l7.8-7.5 1-1.1a5.5 5.5 0 0 0 0-7.8z"/>'
  };
  const icone = (k, taille, couleur) => ICONES[k] ? `<svg viewBox="0 0 24 24" width="${taille}" height="${taille}" fill="none" stroke="${couleur || 'currentColor'}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONES[k]}</svg>` : '';

  /* Texte riche : **gras**, *italique*, [texte](https://lien), lignes vides = paragraphes. Échappé avant transformation. */
  function lien(u) { u = String(u || '').trim(); return /^(https?:\/\/|mailto:|tel:)[^\s"'<>]{1,500}$/i.test(u) || /^tr:(abonnement|parametres|commandes|menu|themes|contact)$/.test(u) ? u : ''; }
  function texteRiche(src) {
    const p = String(src == null ? '' : src).replace(/\r/g, '').split(/\n{2,}/).map(par => {
      let h = E(par.trim());
      h = h.replace(/\[([^\]]{1,200})\]\(([^)\s]{1,500})\)/g, (m, t, u) => { const l = lien(u.replace(/&amp;/g, '&')); return l ? `<a href="${E(l)}" data-trc-lien="${E(l)}" target="_blank" rel="noopener noreferrer">${t}</a>` : t; });
      h = h.replace(/\*\*([^*]{1,500})\*\*/g, '<strong>$1</strong>').replace(/(^|[^*])\*([^*\n]{1,500})\*/g, '$1<em>$2</em>').replace(/\n/g, '<br>');
      return h ? `<p>${h}</p>` : '';
    });
    return p.join('');
  }

  /* Durée restante en clair. ms <= 0 : « Échéance atteinte ». */
  function duree(ms) {
    if (!(ms > 0)) return null;
    const s = Math.floor(ms / 1000), j = Math.floor(s / 86400), h = Math.floor(s % 86400 / 3600), m = Math.floor(s % 3600 / 60), sec = s % 60;
    const d2 = n => String(n).padStart(2, '0');
    return {j, h, m, s: sec, texte: `${d2(j)} jour${j > 1 ? 's' : ''}, ${d2(h)} heure${h > 1 ? 's' : ''}, ${d2(m)} minute${m > 1 ? 's' : ''}, ${d2(sec)} s`};
  }

  /* ----- styles ----- */
  const CSS = `
.trc-hote{position:absolute;inset:0;pointer-events:none;container-type:size;container-name:trc;z-index:2147482000;font-family:system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;line-height:1.5;color:#1f2937}
.trc-hote.trc-fixe{position:fixed}
.trc-hote *{box-sizing:border-box}
.trc-voile{position:absolute;inset:0;pointer-events:auto;background:rgba(15,23,42,var(--trc-voile,.45));animation:trcFondu .25s ease}
.trc-msg{position:absolute;pointer-events:auto;display:flex;flex-direction:column;overflow:hidden;animation:trcEntre .35s cubic-bezier(.2,.8,.2,1);max-width:calc(100cqw - 16px);max-height:calc(100cqh - 16px)}
.trc-corps{position:relative;overflow:auto;overscroll-behavior:contain;-webkit-overflow-scrolling:touch;flex:1 1 auto;min-height:0}
.trc-interieur{display:flex;gap:var(--trc-gap,14px);align-items:flex-start}
.trc-ic{flex:0 0 auto;display:flex;align-items:center;justify-content:center;border-radius:14px}
.trc-blocs{flex:1 1 auto;min-width:0;display:flex;flex-direction:column;gap:var(--trc-gap,12px)}
.trc-b-titre{margin:0;font-weight:800;line-height:1.2;letter-spacing:-.01em}
.trc-b-sous{margin:0;font-weight:600;opacity:.92}
.trc-b-texte p{margin:0 0 .65em}.trc-b-texte p:last-child{margin-bottom:0}.trc-b-texte a{color:inherit;text-decoration:underline;font-weight:600}
.trc-b-info{padding:10px 12px;border-radius:10px;font-size:.92em;background:rgba(127,127,127,.12)}
.trc-b-sep{height:1px;background:currentColor;opacity:.15;margin:2px 0}
.trc-boutons{display:flex;flex-wrap:wrap;gap:10px}
.trc-btn{display:inline-flex;align-items:center;justify-content:center;gap:6px;min-height:40px;padding:10px 18px;font:inherit;font-weight:700;font-size:.95em;text-decoration:none;cursor:pointer;border:2px solid transparent;transition:transform .15s,filter .15s}
.trc-btn:hover{transform:translateY(-1px);filter:brightness(1.05)}
.trc-compte{padding:12px 14px;border-radius:12px;background:rgba(0,0,0,.18);display:flex;flex-direction:column;gap:6px}
.trc-compte-lib{font-size:.82em;font-weight:700;letter-spacing:.06em;text-transform:uppercase;opacity:.85}
.trc-compte-val{display:flex;gap:8px;flex-wrap:wrap;font-variant-numeric:tabular-nums}
.trc-compte-u{display:flex;flex-direction:column;align-items:center;min-width:56px;padding:6px 8px;border-radius:10px;background:rgba(255,255,255,.14)}
.trc-compte-u b{font-size:1.6em;line-height:1.1}.trc-compte-u small{font-size:.72em;opacity:.8}
.trc-compte-fin{font-weight:800}
.trc-x{position:absolute;top:8px;right:8px;width:34px;height:34px;border-radius:50%;border:0;background:rgba(127,127,127,.18);color:inherit;font-size:20px;line-height:1;cursor:pointer;display:flex;align-items:center;justify-content:center;z-index:2}
.trc-x:hover{background:rgba(127,127,127,.32)}
.trc-pied{font-size:.78em;opacity:.75;display:flex;gap:12px;flex-wrap:wrap;align-items:center}
.trc-pied button{background:none;border:0;padding:0;color:inherit;text-decoration:underline;cursor:pointer;font:inherit}
/* positions */
.trc-haut{top:8px;left:50%;transform:translateX(-50%)}.trc-bas{bottom:8px;left:50%;transform:translateX(-50%)}
.trc-haut.trc-f-bandeau{top:0;left:0;right:0;transform:none;max-width:100cqw;border-radius:0!important}.trc-bas.trc-f-bandeau{bottom:0;left:0;right:0;transform:none;max-width:100cqw;border-radius:0!important}
.trc-centre{top:50%;left:50%;transform:translate(-50%,-50%)}
.trc-gauche{left:8px;bottom:8px}.trc-droite{right:8px;bottom:8px}
.trc-gauche.trc-f-standard,.trc-gauche.trc-f-grand{top:8px}.trc-droite.trc-f-standard,.trc-droite.trc-f-grand{top:8px}
.trc-plein_ecran{inset:0;max-width:100cqw;max-height:100cqh;border-radius:0!important;align-items:stretch}
.trc-plein_ecran .trc-corps{display:flex;flex-direction:column}
.trc-plein_ecran .trc-interieur{width:min(860px,100%);margin:auto}  /* centré sans jamais rogner le haut d'un texte long */
.trc-haut_bas-h{top:0;left:0;right:0;max-width:100cqw;max-height:30cqh;border-radius:0!important}.trc-haut_bas-b{bottom:0;left:0;right:0;max-width:100cqw;max-height:calc(70cqh - 12px);border-radius:0!important}
.trc-haut.trc-f-bandeau,.trc-bas.trc-f-bandeau{max-height:50cqh}
.trc-haut.trc-f-bandeau .trc-interieur,.trc-bas.trc-f-bandeau .trc-interieur,.trc-haut_bas-h .trc-interieur,.trc-haut_bas-b .trc-interieur{align-items:center;max-width:1180px;margin:0 auto}
.trc-haut.trc-f-bandeau .trc-blocs,.trc-bas.trc-f-bandeau .trc-blocs{flex-direction:row;flex-wrap:wrap;align-items:center;column-gap:16px;row-gap:6px}
.trc-haut.trc-f-bandeau .trc-b-texte p,.trc-bas.trc-f-bandeau .trc-b-texte p{margin:0}
@keyframes trcFondu{from{opacity:0}to{opacity:1}}
@keyframes trcEntre{from{opacity:0;translate:0 10px}to{opacity:1;translate:0 0}}
/* petits écrans (largeur du conteneur, identique en aperçu et en réel) */
@container trc (max-width: 640px){
  .trc-gauche,.trc-droite{left:6px!important;right:6px!important;top:auto!important;bottom:6px!important;width:auto!important;max-width:calc(100cqw - 12px)!important;max-height:min(78cqh,calc(100cqh - 12px))!important}
  .trc-centre{width:calc(100cqw - 16px)!important;max-height:calc(100cqh - 16px)}
  .trc-haut:not(.trc-f-bandeau),.trc-bas:not(.trc-f-bandeau){width:calc(100cqw - 12px)!important}
  .trc-interieur{flex-direction:column}
  .trc-ic{width:42px!important;height:42px!important}
  .trc-haut.trc-f-bandeau .trc-interieur,.trc-bas.trc-f-bandeau .trc-interieur{flex-direction:row}
  .trc-btn{flex:1 1 auto}
  .trc-compte-u{min-width:48px}
}
@container trc (max-height: 520px){ .trc-centre,.trc-gauche,.trc-droite{max-height:calc(100cqh - 12px)} }
@media (prefers-reduced-motion: reduce){.trc-msg,.trc-voile{animation:none}}`;
  function styles() { if (document.getElementById('trcStyle')) return; const s = document.createElement('style'); s.id = 'trcStyle'; s.textContent = CSS; (document.head || document.documentElement).appendChild(s); }

  /* ----- dimensions par position et format ----- */
  const LARGEURS = {
    haut: {bandeau: null, compact: 560, standard: 760, grand: 980}, bas: {bandeau: null, compact: 560, standard: 760, grand: 980},
    centre: {bandeau: 520, compact: 420, standard: 580, grand: 860}, gauche: {bandeau: 340, compact: 360, standard: 420, grand: 540},
    droite: {bandeau: 340, compact: 360, standard: 420, grand: 540}, plein_ecran: {}, haut_bas: {}};

  function fondCss(st) {
    const f = COULEUR(st.fond) || '#ffffff', f2 = COULEUR(st.fond2);
    return st.degrade && f2 ? `linear-gradient(${NB(st.angle, 0, 360, 135)}deg, ${f}, ${f2})` : f;
  }
  function blocHtml(b, st, ctx) {
    const coulT = COULEUR(b.couleur), al = ALIGN(b.align) || ALIGN(st.align), gr = GRAISSE(b.graisse);
    const base = (extra) => `style="${al ? `text-align:${al};` : ''}${coulT ? `color:${coulT};` : ''}${gr ? `font-weight:${gr};` : ''}${extra || ''}"`;
    switch (b.type) {
      case 'titre': return `<h2 class="trc-b-titre" ${base(`font-size:${NB(b.taille, 12, 72, NB(st.tailleTitre, 12, 72, 22))}px;${!coulT && COULEUR(st.couleurTitre) ? `color:${COULEUR(st.couleurTitre)};` : ''}`)}>${E(b.texte)}</h2>`;
      case 'sous_titre': return `<p class="trc-b-sous" ${base(`font-size:${NB(b.taille, 11, 40, NB(st.tailleTexte, 11, 28, 15) + 1)}px;`)}>${E(b.texte)}</p>`;
      case 'texte': return `<div class="trc-b-texte" ${base(`font-size:${NB(b.taille, 11, 32, NB(st.tailleTexte, 11, 28, 15))}px;`)}>${texteRiche(b.texte)}</div>`;
      case 'info': { const fi = COULEUR(b.fond); return `<div class="trc-b-info" ${base(fi ? `background:${fi};` : '')}>${texteRiche(b.texte)}</div>`; }
      case 'separateur': return '<div class="trc-b-sep" role="presentation"></div>';
      case 'compte': return compteHtml(b, st, ctx);
      default: return '';
    }
  }
  function boutonsHtml(l, st) {
    if (!l.length) return '';
    const al = ALIGN(st.align);
    return `<div class="trc-boutons" style="${al === 'center' ? 'justify-content:center;' : al === 'right' ? 'justify-content:flex-end;' : ''}">${l.map(b => {
      const fond = COULEUR(b.fond) || COULEUR(st.couleurBouton) || '#111827', txt = COULEUR(b.couleur) || COULEUR(st.couleurBoutonTexte) || '#ffffff', r = NB(b.rayon, 0, 40, NB(st.rayonBouton, 0, 40, 10));
      const contour = b.style === 'contour', l2 = lien(b.lien);
      const css = `border-radius:${r}px;${contour ? `background:transparent;color:${fond};border-color:${fond};` : `background:${fond};color:${txt};`}`;
      return l2 ? `<a class="trc-btn" href="${E(l2)}" data-trc-lien="${E(l2)}" target="_blank" rel="noopener noreferrer" style="${css}">${E(b.texte || 'Ouvrir')}</a>` : `<button type="button" class="trc-btn" data-trc-action="consulter" style="${css}">${E(b.texte || 'J’ai compris')}</button>`;
    }).join('')}</div>`;
  }
  function compteHtml(b, st, ctx) {
    if (!ctx.echeance) return ctx.apercu ? '<div class="trc-compte"><span class="trc-compte-lib">Compte à rebours</span><span>Choisissez une date d’échéance.</span></div>' : '';
    const lib = b.libelle || LIBELLES_COMPTE[ctx.scenario] || 'Temps restant';
    return `<div class="trc-compte" data-trc-compte="${E(ctx.echeance)}" style="${COULEUR(b.fond) ? `background:${COULEUR(b.fond)};` : ''}${COULEUR(b.couleur) ? `color:${COULEUR(b.couleur)};` : ''}"><span class="trc-compte-lib">${E(lib)}</span><div class="trc-compte-val" aria-live="polite"></div></div>`;
  }

  /* Un « panneau » de message (une boîte). parts : 'tout' | 'haut' | 'bas' (position haut + bas). */
  function panneau(m, ctx, parts) {
    const c = m.contenu || {}, st = c.style || {}, blocs = Array.isArray(c.blocs) ? c.blocs : [];
    const sansBoutons = blocs.filter(b => b && b.type !== 'bouton'), boutons = blocs.filter(b => b && b.type === 'bouton');
    let liste = sansBoutons, btns = boutons;
    if (parts === 'haut') { liste = sansBoutons.filter(b => ['titre', 'sous_titre'].includes(b.type)); btns = []; }
    if (parts === 'bas') { liste = sansBoutons.filter(b => !['titre', 'sous_titre'].includes(b.type)); }
    const pos = m.position || 'haut', fmt = m.format || 'standard';
    const largeurDef = (LARGEURS[pos] || {})[fmt], largeur = NB(st.largeur, 240, 1400, largeurDef || 0);
    const hauteur = NB(st.hauteur, 0, 1400, 0);
    const pad = NB(st.padding, 6, 64, fmt === 'bandeau' ? 12 : fmt === 'grand' ? 32 : 22);
    const rayon = NB(st.rayon, 0, 48, fmt === 'bandeau' ? 0 : 16);
    const bordure = COULEUR(st.bordure), bl = NB(st.bordureLargeur, 0, 12, bordure ? 1 : 0);
    const coulTexte = COULEUR(st.couleurTexte) || '#1f2937';
    const police = POLICES[st.police] || POLICES.systeme;
    const ic = c.icone && ICONES[c.icone] && parts !== 'bas' ? (() => { const t = fmt === 'bandeau' ? 30 : fmt === 'grand' ? 60 : 46, fi = COULEUR(st.fondIcone) || 'rgba(127,127,127,.14)';
      return `<div class="trc-ic" style="width:${t}px;height:${t}px;background:${fi};">${icone(c.icone, Math.round(t * .55), COULEUR(st.couleurIcone) || coulTexte)}</div>`; })() : '';
    const cls = parts === 'haut' ? 'trc-haut_bas-h' : parts === 'bas' ? 'trc-haut_bas-b' : `trc-${pos} trc-f-${fmt}`;
    const dim = `${largeur && !['plein_ecran', 'haut_bas'].includes(pos) && !(fmt === 'bandeau' && (pos === 'haut' || pos === 'bas')) ? `width:${largeur}px;` : ''}${hauteur && !['plein_ecran', 'haut_bas'].includes(pos) ? `height:${hauteur}px;` : ''}`;
    const fermable = ctx.fermable && parts !== 'haut';
    const pied = ctx.verrouille && parts !== 'haut' && ctx.pied ? `<div class="trc-pied">${ctx.pied}</div>` : '';
    return `<section class="trc-msg ${cls}" role="${ctx.verrouille ? 'alertdialog' : 'dialog'}" aria-modal="${ctx.verrouille ? 'true' : 'false'}" aria-label="${E((blocs.find(b => b.type === 'titre') || {}).texte || 'Message de TerangaResto')}" data-trc-msg="${E(m.id || '')}"
      style="${dim}background:${fondCss(st)};color:${coulTexte};font-family:${police};border-radius:${rayon}px;${bl ? `border:${bl}px solid ${bordure || 'rgba(127,127,127,.3)'};` : ''}box-shadow:${OMBRES[st.ombre] || (fmt === 'bandeau' ? OMBRES.douce : OMBRES.moyenne)};--trc-gap:${NB(st.espacement, 4, 40, 12)}px;">
      ${fermable ? `<button type="button" class="trc-x" data-trc-action="fermer" aria-label="Fermer ce message" title="Fermer">×</button>` : ''}
      <div class="trc-corps" style="padding:${pad}px ${fermable ? pad + 30 : pad}px ${pad}px ${pad}px;"><div class="trc-interieur">${ic}<div class="trc-blocs">${liste.map(b => blocHtml(b, st, ctx)).join('')}${boutonsHtml(btns, st)}${pied}</div></div></div></section>`;
  }

  /* Rendu complet d'un message dans un hôte. opts : {apercu, verrouillageActif, maintenant (heure serveur ISO), onFermer, onConsulter, onLien, pied} */
  function rendre(hote, m, opts) {
    styles(); opts = opts || {};
    const obligatoire = m.mode === 'obligatoire', verrouille = obligatoire && opts.verrouillageActif !== false;
    const ctx = {apercu: !!opts.apercu, echeance: m.echeance || null, scenario: m.scenario, verrouille, fermable: !verrouille && !opts.sansFermeture, pied: opts.pied || ''};
    const st = (m.contenu || {}).style || {};
    const voile = verrouille || m.position === 'centre' || m.position === 'plein_ecran';
    const g = document.createElement('div'); g.className = 'trc-groupe'; g.dataset.trcGroupe = m.id || '';
    g.innerHTML = (voile ? `<div class="trc-voile" style="--trc-voile:${NB(st.voile, 0, .95, verrouille ? .72 : .45)}" ${verrouille ? '' : 'data-trc-action="fermer-voile"'}></div>` : '')
      + (m.position === 'haut_bas' ? panneau(m, ctx, 'haut') + panneau(m, ctx, 'bas') : panneau(m, ctx, 'tout'));
    hote.appendChild(g);
    g.addEventListener('click', e => {
      const a = e.target.closest('[data-trc-action],[data-trc-lien]'); if (!a) return;
      if (a.dataset.trcLien) { if (opts.onLien) { const r = opts.onLien(a.dataset.trcLien, m); if (r === false) e.preventDefault(); } return; }
      const act = a.dataset.trcAction;
      if (act === 'fermer') { e.preventDefault(); if (opts.onFermer) opts.onFermer(m, g); else g.remove(); }
      if (act === 'consulter') { e.preventDefault(); if (opts.onConsulter) opts.onConsulter(m, g); }
    });
    TRC.majComptes(opts.decalage || 0);
    return g;
  }

  /* Comptes à rebours : un seul minuteur partagé, uniquement s'il y en a à l'écran. decalage = heureServeur - heureLocale. */
  let minuteur = null, decalageCourant = 0;
  function majComptes(decalage) {
    if (decalage != null) decalageCourant = decalage;
    const l = document.querySelectorAll('[data-trc-compte]');
    l.forEach(el => {
      const ms = new Date(el.dataset.trcCompte).getTime() - (Date.now() + decalageCourant), d = duree(ms), v = el.querySelector('.trc-compte-val'); if (!v) return;
      const cle = d ? `${d.j}|${d.h}|${d.m}|${d.s}` : 'fin'; if (v.dataset.cle === cle) return; v.dataset.cle = cle;
      v.innerHTML = d ? [[d.j, 'jours'], [d.h, 'heures'], [d.m, 'minutes'], [d.s, 'secondes']].map(([n, u]) => `<span class="trc-compte-u"><b>${String(n).padStart(2, '0')}</b><small>${u}</small></span>`).join('')
        : '<span class="trc-compte-fin">Échéance atteinte</span>';
      v.setAttribute('aria-label', d ? d.texte : 'Échéance atteinte');
    });
    if (l.length && !minuteur) minuteur = setInterval(() => majComptes(), 1000);
    if (!l.length && minuteur) { clearInterval(minuteur); minuteur = null; }
  }

  function hote(parent, fixe) {
    styles();
    const h = document.createElement('div'); h.className = 'trc-hote' + (fixe ? ' trc-fixe' : ''); (parent || document.body).appendChild(h); return h;
  }

  /* ----- bibliothèque de modèles (designs distincts) ----- */
  const B = (type, o) => Object.assign({type}, o || {});
  const MODELES = [
    {id: 'sys-info', nom: 'Bandeau d’information', categorie: 'Informations générales', description: 'Bandeau discret en haut, bleu nuit.',
      message: {position: 'haut', format: 'bandeau', mode: 'normal', contenu: {icone: 'info', style: {fond: '#0f2547', couleurTexte: '#e6eefc', couleurTitre: '#ffffff', couleurBouton: '#4f8cff', tailleTitre: 15, tailleTexte: 14, padding: 12, fondIcone: 'rgba(255,255,255,.12)', couleurIcone: '#9fc2ff', ombre: 'douce'},
        blocs: [B('titre', {texte: 'Information'}), B('texte', {texte: 'Nos horaires d’assistance évoluent à partir du 2 janvier : **8 h – 20 h**, 7 jours sur 7.'}), B('bouton', {texte: 'En savoir plus', lien: 'https://www.terangaresto.com'})]}}},
    {id: 'sys-annonce', nom: 'Annonce importante', categorie: 'Annonces importantes', description: 'Fenêtre centrale en dégradé indigo.',
      message: {position: 'centre', format: 'standard', mode: 'normal', contenu: {icone: 'megaphone', style: {fond: '#3b2a8f', fond2: '#7b3fe4', degrade: true, angle: 135, couleurTexte: '#efeaff', couleurTitre: '#ffffff', couleurBouton: '#ffffff', couleurBoutonTexte: '#3b2a8f', tailleTitre: 26, rayon: 22, ombre: 'forte', fondIcone: 'rgba(255,255,255,.16)', couleurIcone: '#ffffff', align: 'left'},
        blocs: [B('titre', {texte: 'Une annonce importante'}), B('sous_titre', {texte: 'À lire avant votre prochain service'}), B('texte', {texte: 'Nous déployons une nouvelle version de votre espace.\n\nVos données, vos commandes et vos réglages restent **exactement** les mêmes.'}), B('bouton', {texte: 'J’ai compris'})]}}},
    {id: 'sys-tarifs', nom: 'Évolution tarifaire', categorie: 'Modifications tarifaires', description: 'Panneau latéral droit, crème et or.',
      message: {position: 'droite', format: 'standard', mode: 'normal', contenu: {icone: 'tarif', style: {fond: '#fffaf0', couleurTexte: '#3d3426', couleurTitre: '#7a5b12', bordure: '#d4a73a', bordureLargeur: 2, couleurBouton: '#b8862a', rayon: 18, ombre: 'moyenne', fondIcone: '#f6e7c1', couleurIcone: '#8a6514', police: 'elegante'},
        blocs: [B('titre', {texte: 'Évolution de nos tarifs'}), B('texte', {texte: 'À compter du **1er février 2027**, le forfait Starter passe à 9 900 FCFA par mois.\n\nVotre tarif actuel reste garanti jusqu’à la fin de votre période en cours.'}), B('info', {texte: 'Aucune action n’est nécessaire de votre part.', fond: '#f6ecd3'}), B('bouton', {texte: 'Voir les forfaits', lien: 'tr:abonnement'})]}}},
    {id: 'sys-nouveaute', nom: 'Nouvelle fonctionnalité', categorie: 'Nouvelles fonctionnalités', description: 'Grande fenêtre en dégradé émeraude, deux boutons.',
      message: {position: 'centre', format: 'grand', mode: 'normal', contenu: {icone: 'etoile', style: {fond: '#04695a', fond2: '#12b886', degrade: true, angle: 160, couleurTexte: '#e7fff7', couleurTitre: '#ffffff', couleurBouton: '#ffe066', couleurBoutonTexte: '#073b32', tailleTitre: 32, tailleTexte: 16, rayon: 26, padding: 36, ombre: 'forte', fondIcone: 'rgba(255,255,255,.18)', couleurIcone: '#ffe066', align: 'center'},
        blocs: [B('titre', {texte: 'Nouveau : les réservations en ligne'}), B('sous_titre', {texte: 'Vos clients réservent leur table depuis votre site'}), B('texte', {texte: 'Activez-les en un clic dans **Commandes › Réservations**. Vous recevez chaque demande instantanément et vous la confirmez quand vous voulez.'}), B('bouton', {texte: 'Découvrir', lien: 'tr:commandes'}), B('bouton', {texte: 'Plus tard', style: 'contour', fond: '#ffffff'})]}}},
    {id: 'sys-maintenance', nom: 'Maintenance programmée', categorie: 'Maintenance', description: 'Haut et bas simultanément, ambre et anthracite.',
      message: {position: 'haut_bas', format: 'bandeau', mode: 'normal', contenu: {icone: 'outil', style: {fond: '#1f2328', couleurTexte: '#ffd8a8', couleurTitre: '#ffa94d', couleurBouton: '#ffa94d', couleurBoutonTexte: '#1f2328', tailleTitre: 16, tailleTexte: 14, padding: 12, fondIcone: 'rgba(255,169,77,.15)', couleurIcone: '#ffa94d'},
        blocs: [B('titre', {texte: 'Maintenance programmée'}), B('sous_titre', {texte: 'Dimanche de 2 h à 4 h (heure de Dakar)'}), B('texte', {texte: 'Votre espace restera accessible ; quelques lenteurs sont possibles pendant l’intervention.'}), B('bouton', {texte: 'Noté'})]}}},
    {id: 'sys-interruption', nom: 'Interruption de service', categorie: 'Interruptions de service', description: 'Bandeau rouge orangé en haut.',
      message: {position: 'haut', format: 'bandeau', mode: 'normal', contenu: {icone: 'alerte', style: {fond: '#c92a2a', fond2: '#e8590c', degrade: true, angle: 90, couleurTexte: '#fff5f5', couleurTitre: '#ffffff', tailleTitre: 15, tailleTexte: 14, padding: 12, fondIcone: 'rgba(255,255,255,.18)', couleurIcone: '#ffffff', couleurBouton: '#ffffff', couleurBoutonTexte: '#c92a2a'},
        blocs: [B('titre', {texte: 'Incident en cours'}), B('texte', {texte: 'Les notifications WhatsApp sont momentanément retardées. Vos commandes restent visibles dans **Commandes**.'})]}}},
    {id: 'sys-bonne-nouvelle', nom: 'Bonne nouvelle', categorie: 'Bonnes nouvelles', description: 'Carte compacte en bas, vert tendre.',
      message: {position: 'bas', format: 'compact', mode: 'normal', contenu: {icone: 'cadeau', style: {fond: '#ebfbee', couleurTexte: '#1b4d2b', couleurTitre: '#2b8a3e', bordure: '#8ce99a', bordureLargeur: 1, couleurBouton: '#2b8a3e', rayon: 999, padding: 16, ombre: 'moyenne', fondIcone: '#d3f9d8', couleurIcone: '#2b8a3e'},
        blocs: [B('titre', {texte: 'Bonne nouvelle !', taille: 17}), B('texte', {texte: 'Un mois offert sur votre abonnement : il a été ajouté automatiquement.'})]}}},
    {id: 'sys-felicitations', nom: 'Félicitations', categorie: 'Félicitations', description: 'Petite fenêtre dorée, très arrondie.',
      message: {position: 'centre', format: 'compact', mode: 'normal', contenu: {icone: 'coeur', style: {fond: '#fff3bf', fond2: '#ffd43b', degrade: true, angle: 180, couleurTexte: '#5c4813', couleurTitre: '#3d2f00', couleurBouton: '#3d2f00', couleurBoutonTexte: '#fff3bf', tailleTitre: 28, rayon: 32, padding: 30, ombre: 'forte', fondIcone: '#ffffff', couleurIcone: '#e8590c', align: 'center'},
        blocs: [B('titre', {texte: 'Félicitations 🎉'}), B('texte', {texte: 'Votre restaurant vient de passer le cap des **100 commandes en ligne**. Merci pour votre confiance !'}), B('bouton', {texte: 'Merci !'})]}}},
    {id: 'sys-avertissement', nom: 'Avertissement', categorie: 'Avertissements', description: 'Carte à gauche, bordure jaune épaisse.',
      message: {position: 'gauche', format: 'compact', mode: 'normal', contenu: {icone: 'alerte', style: {fond: '#ffffff', couleurTexte: '#3b3b3b', couleurTitre: '#a66a00', bordure: '#fab005', bordureLargeur: 3, couleurBouton: '#fab005', couleurBoutonTexte: '#2b2b2b', rayon: 12, ombre: 'moyenne', fondIcone: '#fff3bf', couleurIcone: '#e67700'},
        blocs: [B('titre', {texte: 'Informations incomplètes', taille: 18}), B('texte', {texte: 'Vos horaires d’ouverture ne sont pas renseignés : vos clients ne savent pas quand commander.'}), B('bouton', {texte: 'Compléter', lien: 'tr:parametres'})]}}},
    {id: 'sys-urgent', nom: 'Alerte urgente', categorie: 'Alertes urgentes', description: 'Plein écran rouge profond, fermable.',
      message: {position: 'plein_ecran', format: 'grand', mode: 'normal', contenu: {icone: 'alerte', style: {fond: '#2b0a0a', fond2: '#8b1111', degrade: true, angle: 200, couleurTexte: '#ffe3e3', couleurTitre: '#ffffff', couleurBouton: '#ffffff', couleurBoutonTexte: '#8b1111', tailleTitre: 38, tailleTexte: 17, padding: 40, fondIcone: 'rgba(255,255,255,.12)', couleurIcone: '#ff8787', align: 'center'},
        blocs: [B('titre', {texte: 'Alerte de sécurité'}), B('texte', {texte: 'Une tentative de connexion inhabituelle a été détectée.\n\nPar précaution, **changez votre mot de passe** dès maintenant.'}), B('bouton', {texte: 'Changer mon mot de passe', lien: 'tr:parametres'})]}}},
    {id: 'sys-rappel', nom: 'Rappel administratif', categorie: 'Rappels administratifs', description: 'Carte standard en bas, gris bleuté sobre.',
      message: {position: 'bas', format: 'standard', mode: 'normal', contenu: {icone: 'calendrier', style: {fond: '#f1f3f5', couleurTexte: '#343a40', couleurTitre: '#1c3d5a', bordure: '#ced4da', bordureLargeur: 1, couleurBouton: '#1c3d5a', rayon: 14, ombre: 'douce', fondIcone: '#dee2e6', couleurIcone: '#1c3d5a'},
        blocs: [B('titre', {texte: 'Rappel : votre abonnement arrive à échéance', taille: 18}), B('texte', {texte: 'Renouvelez avant le **31 décembre** pour éviter toute interruption de votre site.'}), B('bouton', {texte: 'Renouveler', lien: 'tr:abonnement'})]}}},
    {id: 'sys-suspension', nom: 'Suspension programmée', categorie: 'Messages de suspension', description: 'Obligatoire, plein écran ardoise, compte à rebours, suspension à l’échéance.',
      message: {position: 'plein_ecran', format: 'grand', mode: 'obligatoire', scenario: 'suspension', action_echeance: 'suspendre', contenu: {icone: 'cadenas', style: {fond: '#0b1220', fond2: '#1e293b', degrade: true, angle: 180, couleurTexte: '#cbd5e1', couleurTitre: '#ffffff', couleurBouton: '#f59f00', couleurBoutonTexte: '#0b1220', tailleTitre: 34, tailleTexte: 16, padding: 40, fondIcone: 'rgba(245,159,0,.14)', couleurIcone: '#f59f00', align: 'left'},
        blocs: [B('titre', {texte: 'Votre compte nécessite une intervention administrative'}), B('texte', {texte: 'Une suspension est programmée. Veuillez prendre connaissance des informations ci-dessous.'}), B('compte', {}), B('info', {texte: 'Motif : **régularisation requise**. Pour l’éviter, contactez l’équipe TerangaResto avant l’échéance.', fond: 'rgba(255,255,255,.06)'}), B('bouton', {texte: 'Contacter TerangaResto', lien: 'mailto:contact@terangaresto.com'})]}}},
    {id: 'sys-regularisation', nom: 'Date limite de régularisation', categorie: 'Messages de suspension', description: 'Obligatoire, grande fenêtre orange, compte à rebours.',
      message: {position: 'centre', format: 'grand', mode: 'obligatoire', scenario: 'regularisation', action_echeance: 'aucune', contenu: {icone: 'horloge', style: {fond: '#fff4e6', couleurTexte: '#5f3b00', couleurTitre: '#d9480f', bordure: '#ff922b', bordureLargeur: 2, couleurBouton: '#d9480f', rayon: 20, padding: 32, ombre: 'forte', fondIcone: '#ffe8cc', couleurIcone: '#d9480f'},
        blocs: [B('titre', {texte: 'Régularisation requise'}), B('texte', {texte: 'Merci de régulariser votre situation avant la date limite indiquée ci-dessous.'}), B('compte', {fond: '#ffe8cc', couleur: '#5f3b00'}), B('bouton', {texte: 'Régulariser maintenant', lien: 'tr:abonnement'})]}}},
    {id: 'sys-intervention', nom: 'Intervention administrative', categorie: 'Messages de suspension', description: 'Obligatoire, fenêtre centrale bleu marine, levée manuelle.',
      message: {position: 'centre', format: 'standard', mode: 'obligatoire', scenario: 'intervention', action_echeance: 'aucune', contenu: {icone: 'cadenas', style: {fond: '#102a43', couleurTexte: '#d9e2ec', couleurTitre: '#ffffff', couleurBouton: '#48bb78', couleurBoutonTexte: '#102a43', rayon: 18, padding: 28, ombre: 'forte', fondIcone: 'rgba(255,255,255,.1)', couleurIcone: '#9fb3c8'},
        blocs: [B('titre', {texte: 'Intervention administrative en cours'}), B('texte', {texte: 'L’accès à votre espace est momentanément restreint. Notre équipe vous contactera très prochainement.'}), B('bouton', {texte: 'Nous écrire', lien: 'mailto:contact@terangaresto.com'})]}}},
    {id: 'sys-blocage', nom: 'Blocage temporaire', categorie: 'Messages de suspension', description: 'Obligatoire, plein écran violet, levée automatique à l’échéance.',
      message: {position: 'plein_ecran', format: 'grand', mode: 'obligatoire', scenario: 'blocage_temporaire', action_echeance: 'lever_verrouillage', fin_au_terme: true, contenu: {icone: 'horloge', style: {fond: '#2b1b4f', fond2: '#5f3dc4', degrade: true, angle: 140, couleurTexte: '#e5dbff', couleurTitre: '#ffffff', tailleTitre: 32, padding: 40, fondIcone: 'rgba(255,255,255,.14)', couleurIcone: '#d0bfff', align: 'center'},
        blocs: [B('titre', {texte: 'Accès temporairement bloqué'}), B('texte', {texte: 'Votre espace sera de nouveau accessible automatiquement à la fin du décompte.'}), B('compte', {})]}}},
    {id: 'sys-reactivation', nom: 'Compte réactivé', categorie: 'Bonnes nouvelles', description: 'Fenêtre compacte verte, décision de réactivation.',
      message: {position: 'centre', format: 'compact', mode: 'normal', scenario: null, contenu: {icone: 'succes', style: {fond: '#ffffff', couleurTexte: '#2f3e46', couleurTitre: '#2b8a3e', bordure: '#2b8a3e', bordureLargeur: 2, couleurBouton: '#2b8a3e', rayon: 20, padding: 26, ombre: 'forte', fondIcone: '#d3f9d8', couleurIcone: '#2b8a3e', align: 'center'},
        blocs: [B('titre', {texte: 'Votre compte est réactivé'}), B('texte', {texte: 'Votre site est de nouveau en ligne. Merci pour votre réactivité.'}), B('bouton', {texte: 'Continuer'})]}}}
  ];

  const TRC = window.TRC = {rendre, hote, majComptes, texteRiche, duree, styles, lien, COULEUR, MODELES, POSITIONS, FORMATS, SCENARIOS, ACTIONS, ICONES: Object.keys(ICONES), icone, POLICES: Object.keys(POLICES), OMBRES: Object.keys(OMBRES)};
})();
