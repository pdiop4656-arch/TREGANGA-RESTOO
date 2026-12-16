/* ============================================================
   SECTIONS DES SITES RESTAURANTS — rendu partagé (site public + aperçu administration).
   Lecture publique : tr_sections_vitrine(restaurant) ne renvoie QUE les sections publiées,
   globales ou ciblées sur ce restaurant (filtrage côté serveur).
   Sécurité :
     - section « code » : toujours dans un cadre isolé (iframe sandbox="allow-scripts", sans même origine,
       politique de contenu stricte) ; aucun accès à la page, aux cookies ni à la session ;
     - section « visuelle » : HTML produit ici à partir de champs échappés (aucun HTML libre).
   Emplacements : avant/après l'en-tête, avant les produits, après le menu, avant/après le pied de page,
   ou avant/après une section précise (ancre). Fonctionne avec l'apparence classique et les thèmes construits.
   ============================================================ */
(function () {
  const E = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
  const urlSure = u => /^https:\/\/[^\s"'<>]{3,800}$/.test(String(u || '').trim()) ? String(u).trim() : '';
  const lienSur = u => { const v = String(u || '').trim(); return /^(https:\/\/[^\s"'<>]{3,800}|#[a-z0-9_-]{1,40}|tel:\+?[0-9 ]{4,20}|mailto:[^\s"'<>]{3,120})$/i.test(v) ? v : ''; };
  const couleur = c => /^#[0-9a-f]{3,8}$/i.test(String(c || '')) ? c : '';
  const borne = (n, a, b, d) => { n = Number(n); return Number.isFinite(n) ? Math.min(b, Math.max(a, n)) : d; };
  const reduit = () => { try { return matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { return false; } };

  function donneesResto() {
    const r = (typeof RESTAURANT !== 'undefined' && RESTAURANT) || {};
    return {'restaurant.nom': r.name || '', 'restaurant.telephone': r.phone || '', 'restaurant.ville': r.city || '', 'annee': String(new Date().getFullYear())};
  }
  const variables = (s, echapper) => { const d = donneesResto(); return String(s || '').replace(/\{\{\s*(restaurant\.nom|restaurant\.telephone|restaurant\.ville|annee)\s*\}\}/g, (m, k) => echapper ? E(d[k]) : d[k]); };

  const MESURE = `(function(){var id=__ID__,der=-1,att=0;function h(){if(att)return;att=requestAnimationFrame(function(){att=0;var b=document.body,v=Math.ceil(Math.max(b.scrollHeight,b.offsetHeight,document.documentElement.offsetHeight));if(v!==der){der=v;parent.postMessage({trSection:id,h:v},'*')}})}
addEventListener('load',h);addEventListener('resize',h);try{new ResizeObserver(h).observe(document.body)}catch(e){}try{new MutationObserver(h).observe(document.body,{childList:true,subtree:true,attributes:true})}catch(e){}h();setTimeout(h,400);setTimeout(h,1500)})();`;

  function rendreCode(s) {
    const c = s.contenu || {};
    const css = String(c.css || '').replace(/<\/style/gi, '');
    const js = String(c.js || '').replace(/<\/script/gi, '<\\/script');
    const html = variables(c.html, true).replace(/<\s*base\b[^>]*>/gi, '').replace(/<\s*meta\b[^>]*http-equiv[^>]*>/gi, '');
    const doc = `<!DOCTYPE html><html lang="fr"><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src https: data: blob:; media-src https: data:; style-src 'unsafe-inline' https:; font-src https: data:; script-src 'unsafe-inline' https://cdn.jsdelivr.net https://cdnjs.cloudflare.com https://unpkg.com"><meta name="viewport" content="width=device-width,initial-scale=1"><style>html,body{margin:0;font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif}@media (prefers-reduced-motion:reduce){*,*::before,*::after{animation:none!important;transition:none!important}}${css}</style></head><body>${html}${js.trim() ? `<script>${js}<\/script>` : ''}<script>${MESURE.replace('__ID__', JSON.stringify(String(s.id)))}<\/script></body></html>`;
    return `<iframe class="trs-cadre" data-trs="${E(s.id)}" sandbox="allow-scripts" title="${E(c.titre || 'Section')}" loading="lazy" style="display:block;width:100%;border:0;height:${borne(c.hauteur, 40, 3000, 160)}px" srcdoc="${E(doc)}"></iframe>`;
  }

  function rendreBloc(b) {
    const t = b && b.type;
    if (t === 'titre') { const n = borne(b.niveau, 1, 4, 2); return `<h${n} class="trs-titre">${E(variables(b.texte))}</h${n}>`; }
    if (t === 'texte') return `<p class="trs-texte">${E(variables(b.texte)).replace(/\n/g, '<br>')}</p>`;
    if (t === 'image') { const u = urlSure(b.url); return u ? `<img class="trs-image" src="${E(u)}" alt="${E(b.alt || '')}" loading="lazy" decoding="async">` : ''; }
    if (t === 'bouton') { const u = lienSur(b.lien); return u ? `<a class="trs-bouton" href="${E(u)}"${/^https:/.test(u) ? ' target="_blank" rel="noopener"' : ''}>${E(variables(b.texte || 'Découvrir'))}</a>` : ''; }
    if (t === 'video') {
      const u = urlSure(b.url); if (!u || !/\.(mp4|webm|ogg)(\?|$)/i.test(u)) return '';
      const auto = b.lecture_auto !== false && !reduit();
      return `<video class="trs-video" src="${E(u)}"${urlSure(b.affiche) ? ` poster="${E(urlSure(b.affiche))}"` : ''} ${auto ? 'autoplay muted loop' : 'controls'} playsinline preload="metadata"></video>`;
    }
    if (t === 'espace') return `<div style="height:${borne(b.hauteur, 4, 200, 24)}px" aria-hidden="true"></div>`;
    return '';
  }
  function rendreVisuel(s) {
    const c = s.contenu || {}, blocs = Array.isArray(c.blocs) ? c.blocs.slice(0, 40) : [];
    const st = [`background:${couleur(c.fond) || 'transparent'}`, `color:${couleur(c.couleur) || 'inherit'}`, `text-align:${['left', 'center', 'right'].includes(c.alignement) ? c.alignement : 'center'}`, `padding:${borne(c.marge, 0, 120, 32)}px 16px`];
    const acc = couleur(c.accent) || '#c46a17';
    return `<div class="trs-visuel" style="${st.join(';')};--trs-acc:${acc}"><div class="trs-contenu">${blocs.map(rendreBloc).join('')}</div></div>`;
  }
  function rendreHtml(s) {
    const mode = s.type === 'code' || (s.contenu && s.contenu.mode === 'code') ? 'code' : 'visuel';
    return `<div class="trs-section" data-tr-section="${E(s.id)}">${mode === 'code' ? rendreCode(s) : rendreVisuel(s)}</div>`;
  }

  function styles() {
    if (document.getElementById('trsStyles')) return;
    const st = document.createElement('style'); st.id = 'trsStyles';
    st.textContent = `.trs-section{display:block;width:100%;clear:both}.trs-contenu{max-width:1100px;margin:0 auto;display:grid;gap:14px;justify-items:inherit}
    .trs-visuel[style*="text-align:center"] .trs-contenu{justify-items:center}.trs-visuel[style*="text-align:right"] .trs-contenu{justify-items:end}.trs-visuel[style*="text-align:left"] .trs-contenu{justify-items:start}
    .trs-titre{margin:0;line-height:1.15}.trs-texte{margin:0;max-width:70ch;line-height:1.6}.trs-image,.trs-video{max-width:100%;height:auto;border-radius:14px;display:block}
    .trs-bouton{display:inline-block;padding:12px 22px;border-radius:999px;background:var(--trs-acc);color:#fff;font-weight:700;text-decoration:none}`;
    document.head.appendChild(st);
  }

  /* ---------- emplacements ---------- */
  const visible = el => !!el && el.getClientRects().length > 0 && !el.closest('.tr-theme-cache,[hidden]');
  function premier(racine, sels) { for (const s of sels) { const l = [...racine.querySelectorAll(s)].filter(visible); if (l.length) return l[0]; } return null; }
  function niveauHaut(el, sf) {
    const page = document.getElementById('trbPage'), haut = page && page.contains(el) ? page : sf;
    while (el && el.parentElement && el.parentElement !== haut) el = el.parentElement;
    return el && el.parentElement === haut ? el : null;
  }
  function cible(s, sf) {
    const p = s.section_position;
    const entete = () => premier(sf, ['#trbPage [data-trb-type="entete"]', '#tgHeader']);
    const produits = () => premier(sf, ['#trbPage [data-trb-type="grille_produits"]', '#trbPage [data-trb-type="liste_produits"]', '#tgMenu']);
    const pied = () => premier(sf, ['#trbPage [data-trb-type="pied_de_page"]', ':scope > footer.tg-footer']);
    let el = null, cote = 'apres';
    if (p === 'avant_entete' || p === 'apres_entete') { el = entete(); cote = p === 'avant_entete' ? 'avant' : 'apres'; }
    else if (p === 'avant_produits' || p === 'apres_menu') { el = produits(); cote = p === 'avant_produits' ? 'avant' : 'apres'; }
    else if (p === 'avant_pied' || p === 'apres_pied') { el = pied(); cote = p === 'avant_pied' ? 'avant' : 'apres'; }
    else if (p === 'relatif' && /^[a-z0-9_-]{2,40}$/.test(s.reference || '')) {
      const r = s.reference;
      el = [...sf.querySelectorAll(`[id="${r}"],[data-trb="${r}"],[data-tr-ancre="${r}"]`)].find(visible) || null; cote = s.cote === 'avant' ? 'avant' : 'apres';
    }
    const haut = el && niveauHaut(el, sf);
    return haut ? [haut, cote] : null;
  }

  const etat = {restaurant: null, promesse: null, sections: [], obs: null, minuterie: 0};
  function retirer(racine) { (racine || document).querySelectorAll('.trs-section').forEach(x => x.remove()); }
  function inserer() {
    const sf = document.getElementById('view-storefront'); if (!sf) return 0;
    retirer(sf); styles(); let n = 0;
    // Ordre : « ordre » croissant ; plusieurs sections au même emplacement restent dans cet ordre.
    const groupes = new Map();
    etat.sections.forEach(s => { const c = cible(s, sf); if (!c) return; const k = c[0]; if (!groupes.has(k)) groupes.set(k, {avant: [], apres: []}); groupes.get(k)[c[1]].push(s); });
    groupes.forEach((g, el) => {
      if (g.avant.length) el.insertAdjacentHTML('beforebegin', g.avant.map(rendreHtml).join(''));
      if (g.apres.length) el.insertAdjacentHTML('afterend', g.apres.map(rendreHtml).join(''));
      n += g.avant.length + g.apres.length;
    });
    return n;
  }
  function surveiller() {
    const sf = document.getElementById('view-storefront'); if (!sf || etat.obs) return;
    // Un thème construit peut se redessiner : on replace les sections si elles ont disparu (léger, différé).
    etat.obs = new MutationObserver(() => {
      if (!etat.sections.length) return;
      clearTimeout(etat.minuterie);
      etat.minuterie = setTimeout(() => { if (sf.querySelectorAll('.trs-section').length < etat.sections.length) inserer(); }, 350);
    });
    etat.obs.observe(sf, {childList: true, subtree: true});
  }
  async function appliquer(restaurantId) {
    try {
      if (!restaurantId || !/^[0-9a-f-]{36}$/i.test(String(restaurantId)) || typeof supabaseClient === 'undefined') return 0;
      if (etat.restaurant !== restaurantId || !etat.promesse) {
        etat.restaurant = restaurantId;
        etat.promesse = supabaseClient.rpc('tr_sections_vitrine', {p_restaurant: restaurantId}).then(({data, error}) => (error || !Array.isArray(data)) ? [] : data).catch(() => []);
      }
      const liste = await etat.promesse;
      if (etat.restaurant !== restaurantId) return 0;
      etat.sections = liste.slice().sort((a, b) => (a.ordre || 0) - (b.ordre || 0));
      if (!etat.sections.length) { retirer(document.getElementById('view-storefront')); return 0; }
      const n = inserer(); surveiller(); return n;
    } catch (e) { return 0; }
  }
  window.addEventListener('message', ev => {
    const d = ev.data; if (!d || typeof d !== 'object' || typeof d.trSection !== 'string') return;
    const f = [...document.querySelectorAll('iframe.trs-cadre')].find(x => x.contentWindow === ev.source);
    if (f && f.dataset.trs === d.trSection) f.style.height = Math.min(6000, Math.max(20, Number(d.h) || 0)) + 'px';
  });
  window.TRS = {rendreHtml, appliquer, retirer, inserer, cible, styles, _etat: etat};
})();
