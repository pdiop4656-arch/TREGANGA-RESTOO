/* TerangaResto — 11-catalogue-clients (niveau commun). Extrait de index.html (a816971), ordre d'origine conservé. */

/* ---------------- CATEGORIES (gestion des catégories uniquement — les
   produits sont gérés dans la section Produits dédiée) ---------------- */
let catsState = JSON.parse(JSON.stringify(CAT_LABELS));
/* Visibilité de chaque catalogue sur la page d'accueil du site public —
   { [catKey]: boolean }. Absent d'une clé = considéré visible par
   défaut (catsHomeVisible[c] !== false), pour que les catégories
   existantes avant l'ajout de cette fonctionnalité restent visibles
   sans surprise. Persisté par catégorie (categories.visible_on_home). */
let catsHomeVisible = {};

function normalizeProductPhotos(value, fallback){
  const list = Array.isArray(value) ? value.filter(v=>typeof v==='string' && v.trim()) : [];
  if(list.length) return list.slice(0,3);
  return (fallback && typeof fallback==='string') ? [fallback] : [];
}
/* ---------------- VARIANTS ---------------- */
let variantsSelectedProduct = null;
/* Avis publics : seule une sélection explicite du restaurateur
   (`is_published = true`) rend un avis visible sur le site public.
   La simple présence de l'avis dans la base ou dans le tableau de bord
   ne suffit jamais. */
let publicReviewsExpanded = false;
function isPublicReviewActive(review){
  return !!review && review.is_published === true;
}
function publicReviewsList(){
  return (Array.isArray(REVIEWS)?REVIEWS:[]).filter(isPublicReviewActive);
}
function publicReviewCardHtml(r){
  const rating = Math.max(0, Math.min(5, Number(r?.rating||0)));
  const client = String(r?.client||'Client').trim() || 'Client';
  const comment = String(r?.comment||'').trim();
  const createdAt = r?.created_at ? timeAgo(new Date(r.created_at)) : '';
  return `<div class="card" style="padding:16px;">
    <div class="flex items-center justify-between" style="gap:12px;margin-bottom:7px;">
      <div style="display:flex;gap:1px;">${[1,2,3,4,5].map(n=>ic('star',13,{fill:n<=rating?'var(--amber)':'none',stroke:'var(--amber)'})).join('')}</div>
      <span style="font-size:11.5px;color:var(--ink-faint);">${escapeHtml(client)}</span>
    </div>
    ${comment?`<p style="font-size:13px;color:var(--ink-soft);line-height:1.55;">${escapeHtml(comment)}</p>`:''}
    ${createdAt?`<p style="font-size:10.5px;color:var(--ink-faint);margin-top:7px;">${escapeHtml(createdAt)}</p>`:''}
  </div>`;
}
function renderPublicReviews(){
  const section = document.getElementById('tgReviewsSection');
  const list = document.getElementById('tgReviewsList');
  const moreWrap = document.getElementById('tgReviewsMoreWrap');
  if(!section || !list || !moreWrap) return;
  const reviews = publicReviewsList();
  if(reviews.length===0){
    section.style.display = 'none';
    list.innerHTML = '';
    moreWrap.innerHTML = '';
    moreWrap.style.display = 'none';
    return;
  }
  section.style.display = '';
  const visible = publicReviewsExpanded ? reviews : reviews.slice(0,5);
  list.innerHTML = visible.map(publicReviewCardHtml).join('');
  if(reviews.length>5 && !publicReviewsExpanded){
    moreWrap.style.display = '';
    moreWrap.innerHTML = `<button type="button" class="btn btn-outline btn-sm" onclick="publicReviewsExpanded=true;renderPublicReviews();">Voir plus</button>`;
  }else{
    moreWrap.innerHTML = '';
    moreWrap.style.display = 'none';
  }
  hydrateIcons(section);
}