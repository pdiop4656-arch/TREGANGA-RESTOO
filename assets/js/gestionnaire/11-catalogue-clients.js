/* TerangaResto — 11-catalogue-clients (niveau gestionnaire). Extrait de index.html (a816971), ordre d'origine conservé. */

let expandedCat = 'plats';
function dashCategories(){
  const atLimit = !canAddCategory();
  return `
  
  <h1 class="font-display" style="font-size:22px;margin-bottom:4px;">Catégories</h1>
  <p style="font-size:13px;color:var(--ink-soft);margin-bottom:18px;">Organisez votre menu dans l'ordre de votre choix — ${Object.keys(catsState).length} catégorie${Object.keys(catsState).length>1?'s':''}${!isPaidPlanActive()?` / ${FREE_MAX_CATEGORIES} (forfait Gratuit)`:''}. La gestion des produits se fait dans la section Produits.</p>
  ${atLimit?`<div class="card" style="padding:12px 16px;margin-bottom:16px;max-width:640px;display:flex;align-items:center;gap:10px;">${ic('alertTriangle',16,{stroke:'var(--amber-deep)'})}<p style="font-size:12.5px;color:var(--ink-soft);">Limite de ${FREE_MAX_CATEGORIES} catalogues atteinte avec le forfait Gratuit. <a href="#" onclick="setView('pricing');return false;" style="color:var(--amber-ink);font-weight:600;">Passer à Starter ou Premium</a> pour continuer.</p></div>`:''}
  <div class="flex gap-2" style="margin-bottom:18px;max-width:560px;">
    <input class="field-input" id="newCatInput" placeholder="Nouvelle catégorie (ex : Menus)" ${atLimit?'disabled':''}>
    <button class="btn btn-secondary" onclick="addCategory()" ${atLimit?'style="opacity:.5;cursor:not-allowed;"':''}>${atLimit?ic('lock',15):ic('plus',15)} Ajouter</button>
  </div>
  <div class="card" style="max-width:640px;" id="catList">${renderCatList()}</div>`;
}
function renderCatList(){
  return Object.entries(catsState).map(([key,label])=>{
    const items = PRODUCTS.filter(p=>p.cat===key);
    const open = expandedCat===key;
    return `<div style="border-top:1px solid var(--cream-line);">
      <button onclick="toggleCat('${key}')" class="flex items-center justify-between w-full" style="padding:13px 16px;">
        <span style="display:flex;align-items:center;gap:8px;font-size:13.5px;font-weight:600;">${ic(CAT_ICON[key]||'tag',15,{stroke:'var(--amber-deep)'})}${label} <span style="color:var(--ink-faint);font-weight:400;">(${items.length})</span></span>
        <span style="color:var(--ink-faint);">${ic(open?'chevronUp':'chevronDown',15)}</span>
      </button>
      ${open?`<div style="background:var(--cream);padding:10px 16px 16px;">
        <div class="flex items-center justify-between" style="padding:8px 0 12px;border-bottom:1px solid var(--cream-line);margin-bottom:10px;">
          <div><p style="font-size:12.5px;font-weight:600;">Visible sur la page d'accueil du site public</p><p style="font-size:11px;color:var(--ink-faint);">Désactivez pour garder ce catalogue disponible sans l'afficher en vitrine.</p></div>
          <div class="toggle ${catsHomeVisible[key]!==false?'on':''}" onclick="toggleCategoryHomeVisibility('${key}')"><div class="dot"></div></div>
        </div>
        ${items.length===0?`<p style="font-size:12px;color:var(--ink-faint);padding:6px 2px 12px;">Aucun produit dans cette catégorie.</p>`:
        items.map(p=>`<div class="flex items-center gap-3" style="background:var(--surface);border:1px solid var(--cream-line);border-radius:12px;padding:8px 12px;margin-bottom:6px;">
          ${productThumb(p,32)}<span style="flex:1;font-size:13px;">${escapeHtml(p.name)}</span><span class="font-tabular" style="font-size:12px;color:var(--ink-faint);">${fmt(p.price)}</span>
          <span class="pill ${p.active?'pill-forest':'pill-neutral'}" style="font-size:10px;">${p.active?'Actif':'Inactif'}</span>
        </div>`).join('')}
        <button class="btn btn-outline btn-sm" onclick="setDashSection('products')">${ic('utensils',13)} Gérer les produits</button>
      </div>`:''}
    </div>`;
  }).join('');
}
function toggleCat(key){ expandedCat = expandedCat===key ? null : key; document.getElementById('catList').innerHTML = renderCatList(); hydrateIcons(); }
async function toggleCategoryHomeVisibility(key){
  const previous = catsHomeVisible[key] !== false;
  catsHomeVisible[key] = !previous;
  document.getElementById('catList').innerHTML = renderCatList();
  hydrateIcons();
  if(!RESTAURANT.id) return;
  const {data,error} = await supabaseClient.from('categories')
    .update({visible_on_home: catsHomeVisible[key]})
    .eq('restaurant_id', RESTAURANT.id).eq('key', key).select('id').maybeSingle();
  if(error || !data?.id){
    console.error('TerangaResto — catégorie non enregistrée:', error || 'Aucune ligne confirmée');
    catsHomeVisible[key] = previous;
    document.getElementById('catList').innerHTML = renderCatList();
    hydrateIcons();
    toast('❌ La modification n’a pas pu être enregistrée.');
    return;
  }
  toast('✅ Modifications enregistrées avec succès.');
}

/* ---------------- PRODUITS (gestion centrale du catalogue) ---------------- */
let productSearch = '';
let productForm = null; // {id?, name, desc, price, cat, prep, active, available}
let libraryOpen = false;

function dashProducts(){
  const atLimit = !canAddProduct();
  return `
  <div class="flex items-center justify-between" style="margin-bottom:16px;flex-wrap:wrap;gap:10px;">
    <div><h1 class="font-display" style="font-size:22px;">Produits</h1><p style="font-size:13px;color:var(--ink-soft);">Le catalogue de <span class="resto-name">${escapeHtml(RESTO_NAME)}</span> — ${PRODUCTS.length} produit${PRODUCTS.length>1?'s':''}${!isPaidPlanActive()?` / ${FREE_MAX_PRODUCTS} (forfait Gratuit)`:''}.</p></div>
    <div class="flex gap-2">
      <button class="btn btn-outline btn-sm" onclick="openLibrary()">${ic('plus',15)} Plats prédéfinis</button>
      <button class="btn btn-secondary btn-sm" onclick="openProductForm()" ${atLimit?'style="opacity:.5;cursor:not-allowed;"':''}>${atLimit?ic('lock',15):ic('plus',15)} ${atLimit?'Limite atteinte':'Nouveau produit'}</button>
    </div>
  </div>
  ${atLimit?`<div class="card" style="padding:12px 16px;margin-bottom:16px;display:flex;align-items:center;gap:10px;">${ic('alertTriangle',16,{stroke:'var(--amber-deep)'})}<p style="font-size:12.5px;color:var(--ink-soft);">Limite de ${FREE_MAX_PRODUCTS} produits atteinte avec le forfait Gratuit. <a href="#" onclick="setView('pricing');return false;" style="color:var(--amber-ink);font-weight:600;">Passer à Starter ou Premium</a> pour ajouter plus de produits.</p></div>`:''}
  <div style="position:relative;max-width:320px;margin-bottom:16px;">
    <span style="position:absolute;left:12px;top:50%;transform:translateY(-50%);color:var(--ink-faint);">${ic('search',15)}</span>
    <input class="field-input" style="padding-left:36px;" placeholder="Rechercher un produit..." value="${productSearch}" oninput="productSearch=this.value;document.getElementById('productsList').innerHTML=productsListHtml();hydrateIcons();">
  </div>
  <div id="productsList">${productsListHtml()}</div>
  <div id="productFormModal"></div>
  <div id="libraryModal"></div>`;
}

function productsListHtml(){
  const q = productSearch.trim().toLowerCase();
  const list = PRODUCTS.filter(p=>!q || p.name.toLowerCase().includes(q));

  if(PRODUCTS.length===0){
    return `<div class="empty-state">
      ${ic('utensils',28,{stroke:'var(--amber-deep)'})}
      <p style="margin-top:10px;font-size:14px;font-weight:600;">Aucun produit pour le moment</p>
      <p style="font-size:13px;color:var(--ink-soft);margin:4px 0 16px;max-width:340px;margin-left:auto;margin-right:auto;">Votre catalogue est vide. Ajoutez des plats depuis les plats prédéfinis ou créez-en un vous-même.</p>
      <div class="flex gap-2" style="justify-content:center;flex-wrap:wrap;">
        <button class="btn btn-secondary btn-sm" onclick="openLibrary()">${ic('plus',14)} Ajouter depuis les plats prédéfinis</button>
        <button class="btn btn-outline btn-sm" onclick="openProductForm()">${ic('plus',14)} Créer un produit</button>
      </div>
    </div>`;
  }
  if(list.length===0){
    return `<div class="empty-state">${ic('search',26,{stroke:'var(--ink-faint)'})}<p style="margin-top:10px;font-size:13.5px;color:var(--ink-soft);">Aucun produit ne correspond à « ${escapeHtml(productSearch)} ».</p></div>`;
  }
  return `<div class="grid" style="grid-template-columns:repeat(3,1fr);gap:12px;align-items:stretch;">
    ${list.map(p=>`
    <div class="card" style="padding:14px;display:flex;flex-direction:column;${!p.active?'opacity:.65;':''}">
      <div class="flex items-center gap-3" style="margin-bottom:10px;">
        ${productThumb(p,44)}
        <div style="flex:1;min-width:0;">
          <p style="font-size:13.5px;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${escapeHtml(p.name)}</p>
          <p style="font-size:11.5px;color:var(--ink-faint);">${escapeHtml(catsState[p.cat]||'—')}</p>
        </div>
      </div>
      <div class="flex items-center justify-between" style="margin-bottom:10px;">
        <span class="font-tabular" style="font-size:14px;font-weight:700;">${fmt(p.price)}</span>
        <span style="font-size:11px;color:var(--ink-faint);display:flex;align-items:center;gap:4px;">${ic('clock',12)}${p.prep} min</span>
      </div>
      <div class="flex items-center justify-between" style="margin-bottom:6px;">
        <span style="font-size:11.5px;color:var(--ink-soft);">Actif (visible publiquement)</span>
        <div class="toggle ${p.active?'on':''}" onclick="toggleProductActive('${p.id}')"><div class="dot"></div></div>
      </div>
      <div class="flex items-center justify-between" style="margin-bottom:10px;">
        <span style="font-size:11.5px;color:var(--ink-soft);">Disponible</span>
        <div class="toggle ${p.available?'on':''}" onclick="toggleProductAvailable('${p.id}')"><div class="dot"></div></div>
      </div>
      <div class="flex gap-2" style="margin-top:auto;">
        <button class="btn btn-outline btn-sm" style="flex:1;" onclick="openProductForm('${p.id}')">${ic('pencil',13)} Modifier</button>
        <button class="btn btn-outline btn-sm" onclick="deleteProduct('${p.id}')" style="color:var(--terracotta);border-color:rgba(193,68,14,.25);">${ic('trash',13)}</button>
      </div>
    </div>`).join('')}
  </div>`;
}

function toggleProductActive(id){
  const p = PRODUCTS.find(x=>String(x.id)===String(id)); if(!p){toast('Ce produit n’est plus disponible. Actualisez le catalogue.');return;} p.active = !p.active;
  document.getElementById('productsList').innerHTML = productsListHtml(); hydrateIcons();
  if(state.view==='storefront') renderProductSections();
  toast(p.active ? `${p.name} est de nouveau visible sur le site public.` : `${p.name} est masqué du site public.`);
  persistProduct(p);
}
function toggleProductAvailable(id){
  const p = PRODUCTS.find(x=>String(x.id)===String(id)); if(!p){toast('Ce produit n’est plus disponible. Actualisez le catalogue.');return;} p.available = !p.available;
  document.getElementById('productsList').innerHTML = productsListHtml(); hydrateIcons();
  if(state.view==='storefront') renderProductSections();
  persistProduct(p);
}
function deleteProduct(id){
  const p = PRODUCTS.find(x=>String(x.id)===String(id));
  if(!p){toast('Ce produit n’est plus disponible. Actualisez le catalogue.');return;}
  if(!confirm(`Supprimer « ${p.name} » ?`)) return;
  const idx = PRODUCTS.indexOf(p); PRODUCTS.splice(idx,1);
  document.getElementById('productsList').innerHTML = productsListHtml(); hydrateIcons();
  if(state.view==='storefront') renderProductSections();
  toast('Produit supprimé.');
  deleteProductRow(id);
}
function productPhotosForForm(source){
  return normalizeProductPhotos(source && source.photos, source && source.photo);
}
function openProductForm(id){
  if(!id && !canAddProduct()){ showUpgradeBlock(`Le forfait Gratuit est limité à ${FREE_MAX_PRODUCTS} produits.`); return; }
  const existing = id ? PRODUCTS.find(p=>p.id===id) : null;
  productForm = existing
    ? {...existing, photos:productPhotosForForm(existing)}
    : {id:null,name:'',desc:'',price:'',cat:Object.keys(catsState)[0],prep:15,active:true,available:true,variants:[],photo:null,photos:[]};
  productForm.photo = productForm.photos[0] || null;
  renderProductForm();
}
function closeProductForm(){ productForm=null; document.getElementById('productFormModal').innerHTML=''; }
function pfField(key,val){ productForm[key]=val; }
function pfSyncPhotos(){
  productForm.photos = normalizeProductPhotos(productForm.photos, productForm.photo);
  productForm.photos = productForm.photos.slice(0,3);
  productForm.photo = productForm.photos[0] || null;
}
function pfPickPhotos(){
  const remaining = Math.max(1, 3 - (productForm.photos||[]).length);
  triggerMultipleImagePicker(remaining, (dataUrls)=>{
    const current = normalizeProductPhotos(productForm.photos, productForm.photo);
    productForm.photos = current.concat(dataUrls||[]).filter(Boolean).slice(0,3);
    productForm.photo = productForm.photos[0] || null;
    renderProductForm();
  }, 'produit');
}
function pfReplacePhoto(index){
  triggerImagePicker((dataUrl)=>{
    const photos = normalizeProductPhotos(productForm.photos, productForm.photo);
    photos[index] = dataUrl;
    productForm.photos = photos.filter(Boolean).slice(0,3);
    productForm.photo = productForm.photos[0] || null;
    renderProductForm();
  }, 'produit');
}
function pfRemovePhoto(index){
  const photos = normalizeProductPhotos(productForm.photos, productForm.photo);
  photos.splice(index,1);
  productForm.photos = photos.slice(0,3);
  productForm.photo = productForm.photos[0] || null;
  renderProductForm();
}

function renderProductForm(){
  if(!productForm){ document.getElementById('productFormModal').innerHTML=''; return; }
  const f = productForm;
  document.getElementById('productFormModal').innerHTML = `
  <div style="position:fixed;inset:0;z-index:110;display:flex;align-items:center;justify-content:center;padding:16px;">
    <div style="position:absolute;inset:0;background:rgba(43,24,16,.4);" onclick="closeProductForm()"></div>
    <div class="card" style="position:relative;width:100%;max-width:440px;max-height:90vh;overflow-y:auto;">
      <div class="flex items-center justify-between" style="padding:16px 20px;border-bottom:1px solid var(--cream-line);">
        <h2 class="font-display" style="font-size:17px;">${f.id?'Modifier le produit':'Nouveau produit'}</h2>
        <button onclick="closeProductForm()">${ic('x',17)}</button>
      </div>
      <div style="padding:18px 20px;">
        <label class="field-label">Photos du produit <span style="font-weight:500;color:var(--ink-faint);">(${(f.photos||[]).length}/3)</span></label>
        <div style="margin-bottom:16px;">
          <div class="grid" style="grid-template-columns:repeat(3,1fr);gap:8px;">
            ${[0,1,2].map(i=>{
              const ph=(f.photos||[])[i]||null;
              return `<div style="position:relative;aspect-ratio:1/1;min-width:0;">
                <button type="button" onclick="${ph?`pfReplacePhoto(${i})`:`pfPickPhotos()`}" aria-label="${ph?`Remplacer la photo ${i+1}`:`Ajouter la photo ${i+1}`}" style="width:100%;height:100%;border-radius:14px;overflow:hidden;border:2px ${ph?'solid var(--cream-line)':'dashed var(--cream-line)'};display:flex;align-items:center;justify-content:center;background:var(--cream-deep);">
                  ${ph ? `<img src="${escapeAttr(safeImageSrc(ph))}" alt="Photo ${i+1}" style="width:100%;height:100%;object-fit:cover;">` : ic('plus',22,{stroke:'var(--amber-deep)'})}
                </button>
                ${ph?`<button type="button" aria-label="Supprimer la photo ${i+1}" title="Supprimer" onclick="pfRemovePhoto(${i})" style="position:absolute;top:-7px;right:-7px;width:24px;height:24px;border-radius:999px;background:#EF4444;color:#fff;display:flex;align-items:center;justify-content:center;border:2px solid #fff;padding:0;cursor:pointer;box-shadow:0 2px 7px rgba(0,0,0,.28);z-index:5;font:700 16px/16px Arial,sans-serif;"><span aria-hidden="true">×</span></button>`:''}
                ${i===0 && ph?`<span style="position:absolute;left:6px;bottom:6px;padding:3px 6px;border-radius:7px;background:rgba(43,24,16,.82);color:#fff;font-size:9px;font-weight:700;">Principale</span>`:''}
              </div>`;
            }).join('')}
          </div>
          <button type="button" class="btn btn-outline btn-sm" onclick="pfPickPhotos()" ${((f.photos||[]).length>=3)?'disabled style="opacity:.5;cursor:not-allowed;"':''}>${ic('upload',13)} Ajouter plusieurs photos</button>
          <p style="font-size:10.5px;color:var(--ink-faint);margin-top:5px;">Jusqu’à 3 photos : une photo principale + 2 photos supplémentaires. Sélection multiple possible depuis votre appareil.</p>
        </div>
        <label class="field-label">Nom</label>
        <input class="field-input" style="margin-bottom:12px;" value="${escapeAttr(f.name)}" oninput="pfField('name',this.value)" placeholder="Ex : Thiéboudienne">
        <label class="field-label">Description</label>
        <textarea class="field-input" rows="2" style="margin-bottom:12px;" oninput="pfField('desc',this.value)" placeholder="Facultatif">${escapeHtml(f.desc)}</textarea>
        <div class="grid" style="grid-template-columns:1fr 1fr;gap:12px;margin-bottom:12px;">
          <div><label class="field-label">Prix (FCFA)</label><input class="field-input" type="number" value="${f.price}" oninput="pfField('price',this.value)"></div>
          <div><label class="field-label">Préparation (min)</label><input class="field-input" type="number" value="${f.prep}" oninput="pfField('prep',this.value)"></div>
        </div>
        <label class="field-label">Catégorie</label>
        <select class="field-input" style="margin-bottom:14px;" onchange="pfField('cat',this.value);renderProductForm();">
          ${Object.entries(catsState).map(([k,l])=>`<option value="${escapeAttr(k)}" ${f.cat===k?'selected':''}>${escapeHtml(l)}</option>`).join('')}
        </select>
        <div class="flex gap-6">
          <label class="flex items-center gap-2" style="font-size:13px;"><input type="checkbox" ${f.active?'checked':''} onchange="pfField('active',this.checked)"> Actif (visible publiquement)</label>
          <label class="flex items-center gap-2" style="font-size:13px;"><input type="checkbox" ${f.available?'checked':''} onchange="pfField('available',this.checked)"> Disponible</label>
        </div>
      </div>
      <div class="flex gap-3" style="padding:16px 20px;border-top:1px solid var(--cream-line);">
        <button class="btn btn-outline" style="flex:1;" onclick="closeProductForm()">Annuler</button>
        <button class="btn btn-secondary" style="flex:1;" onclick="saveProductForm()">${ic('save',15)} Enregistrer</button>
      </div>
    </div>
  </div>`;
  hydrateIcons();
}
async function saveProductForm(){
  const f = productForm;
  if(!f.name.trim()){ toast('Le nom du produit est requis.'); return; }
  if(!f.price || Number(f.price)<0){ toast('Indiquez un prix valide.'); return; }
  const productPhotos = normalizeProductPhotos(f.photos, f.photo);
  const payload = {name:f.name.trim(), desc:f.desc, price:Number(f.price), cat:f.cat, prep:Number(f.prep)||15, active:f.active, available:f.available, variants:f.variants||[], photo:productPhotos[0]||null, photos:productPhotos};
  let p;
  if(f.id){
    p = PRODUCTS.find(x=>x.id===f.id);
    Object.assign(p, payload);
    p.photos = normalizeProductPhotos(p.photos, p.photo);
    p.photo = p.photos[0] || null;
    toast('Produit mis à jour.');
  } else {
    p = {id:'p_'+Date.now(), stock:20, threshold:5, ...payload};
    p.photos = normalizeProductPhotos(p.photos, p.photo);
    p.photo = p.photos[0] || null;
    PRODUCTS.push(p);
    toast('Produit ajouté à votre catalogue.');
  }
  closeProductForm();
  document.getElementById('productsList').innerHTML = productsListHtml(); hydrateIcons();
  if(state.view==='storefront') renderProductSections();
  await persistProduct(p);
  if(RESTAURANT.id && Array.isArray(PRODUCTS) && PRODUCTS.length>0 && state.view==='dashboard') renderDashSection(state.dashSection);
}

/* ---------------- BIBLIOTHÈQUE TERANGARESTO (données de référence,
   jamais modifiées — chaque "Ajouter" crée une copie indépendante) ---------------- */
let libSearch = '';
let libCatFilter = 'all';
function isInMyProducts(item){
  return PRODUCTS.some(p=>p.name.trim().toLowerCase()===item.name.trim().toLowerCase());
}
function openLibrary(){
  libSearch = ''; libCatFilter = 'all';
  document.getElementById('libraryModal').innerHTML = `
  <div style="position:fixed;inset:0;z-index:110;display:flex;align-items:center;justify-content:center;padding:16px;">
    <div style="position:absolute;inset:0;background:rgba(43,24,16,.4);" onclick="closeLibrary()"></div>
    <div class="card" style="position:relative;width:100%;max-width:560px;max-height:85vh;overflow-y:auto;display:flex;flex-direction:column;">
      <div class="flex items-center justify-between" style="padding:16px 20px;border-bottom:1px solid var(--cream-line);flex-shrink:0;">
        <div><h2 class="font-display" style="font-size:17px;">Plats prédéfinis</h2><p style="font-size:12px;color:var(--ink-soft);">${LIBRARY_ITEMS.length} plats prêts à l'emploi — ajoutez, puis personnalisez.</p></div>
        <button onclick="closeLibrary()">${ic('x',17)}</button>
      </div>
      <div style="padding:12px 20px;border-bottom:1px solid var(--cream-line);flex-shrink:0;">
        <div style="position:relative;margin-bottom:10px;">
          <span style="position:absolute;left:11px;top:50%;transform:translateY(-50%);color:var(--ink-faint);">${ic('search',14)}</span>
          <input class="field-input" style="padding-left:32px;" placeholder="Rechercher..." oninput="libSearch=this.value;renderLibraryList();">
        </div>
        <div class="flex gap-2 overflow-x-auto" id="libCatTabs">
          ${['all',...Object.keys(catsState)].map(c=>`<button class="btn ${libCatFilter===c?'btn-primary':'btn-outline'} btn-sm" onclick="libCatFilter='${c}';renderLibraryList();document.querySelectorAll('#libCatTabs button').forEach(b=>b.className='btn btn-outline btn-sm');this.className='btn btn-primary btn-sm';">${c==='all'?'Tout':catsState[c]}</button>`).join('')}
        </div>
      </div>
      <div style="padding:8px 20px 20px;overflow-y:auto;" id="libraryListBody"></div>
    </div>
  </div>`;
  renderLibraryList();
  hydrateIcons();
}
function renderLibraryList(){
  const q = libSearch.trim().toLowerCase();
  const list = LIBRARY_ITEMS
    .map((item,i)=>({item,i}))
    .filter(({item}) => (libCatFilter==='all' || item.cat===libCatFilter) && (!q || item.name.toLowerCase().includes(q)));
  const body = document.getElementById('libraryListBody');
  if(!body) return;
  body.innerHTML = list.length===0
    ? `<p style="text-align:center;font-size:13px;color:var(--ink-faint);padding:24px 0;">Aucun résultat.</p>`
    : list.map(({item,i})=>{
        const added = isInMyProducts(item);
        return `<div class="flex items-center gap-3" style="padding:9px 0;border-top:1px solid var(--cream-line);">
          <span style="width:44px;height:44px;border-radius:10px;overflow:hidden;flex-shrink:0;background:var(--cream-deep);display:flex;align-items:center;justify-content:center;">
            ${item.photo ? `<img ${trImageVignetteAttrs(item.photo)} alt="" style="width:100%;height:100%;object-fit:cover;" loading="lazy">` : ic(CAT_ICON[item.cat]||'utensils',18,{stroke:'var(--amber-deep)'})}
          </span>
          <div style="flex:1;min-width:0;">
            <p style="font-size:13px;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${escapeHtml(item.name)}</p>
            <p style="font-size:11px;color:var(--ink-faint);">${escapeHtml(catsState[item.cat]||item.cat)} · ${fmt(item.price)}</p>
          </div>
          <button class="btn ${added?'btn-outline':'btn-secondary'} btn-sm" style="flex-shrink:0;" onclick="toggleLibraryItem(${i})">
            ${added ? ic('check',14,{stroke:'var(--forest)'}) + ' Ajouté' : ic('plus',14) }
          </button>
        </div>`;
      }).join('');
  hydrateIcons(body);
}
function closeLibrary(){ document.getElementById('libraryModal').innerHTML=''; }
function toggleLibraryItem(i){
  const item = LIBRARY_ITEMS[i];
  if(isInMyProducts(item)){
    const p = PRODUCTS.find(x=>x.name.trim().toLowerCase()===item.name.trim().toLowerCase());
    PRODUCTS.splice(PRODUCTS.indexOf(p),1);
    toast(`${item.name} retiré de votre restaurant.`);
    deleteProductRow(p.id);
  } else {
    if(!canAddProduct()){ showUpgradeBlock(`Le forfait Gratuit est limité à ${FREE_MAX_PRODUCTS} produits.`); return; }
    const p = {id:'p_'+Date.now(), name:item.name, desc:item.desc, price:item.price, cat:item.cat, prep:item.prep, active:true, available:true, variants:[], photo:item.photo||null, stock:20, threshold:5};
    PRODUCTS.push(p);
    toast(`${item.name} ajouté à votre catalogue — vous pouvez le modifier.`);
    persistProduct(p).then(()=>{if(RESTAURANT.id && state.view==='dashboard') renderDashSection(state.dashSection);});
  }
  renderLibraryList();
  if(state.dashSection==='products'){ document.getElementById('productsList').innerHTML = productsListHtml(); hydrateIcons(); }
  if(state.dashSection==='library'){ document.getElementById('dashContent').innerHTML = dashLibrary(); hydrateIcons(); }
  if(state.view==='storefront') renderProductSections();
}
async function addCategory(){
  const input = document.getElementById('newCatInput');
  if(!input.value.trim()) return;
  if(!canAddCategory()){ showUpgradeBlock(`Le forfait Gratuit est limité à ${FREE_MAX_CATEGORIES} catalogues.`); return; }
  const key = 'cat_'+Date.now();
  const label = input.value.trim();
  catsState[key] = label;
  input.value='';
  document.getElementById('catList').innerHTML = renderCatList();
  toast('Catégorie ajoutée');
  if(RESTAURANT.id){
    const {data,error} = await supabaseClient.from('categories').insert({
      restaurant_id: RESTAURANT.id, key, label, sort_order: Object.keys(catsState).length-1,
    }).select('id').single();
    if(error || !data?.id){
      delete catsState[key];
      document.getElementById('catList').innerHTML = renderCatList();
      hydrateIcons();
      toast('❌ La catégorie n’a pas pu être enregistrée.');
      return;
    }
    toast('✅ Catégorie enregistrée avec succès.');
    renderPlanBadgeAndBanner();
  }
}

/* ---------------- INVENTAIRE — lié réellement aux produits et aux commandes ---------------- */
function dashInventory(){
  const rows = PRODUCTS.map(p=>{
    const stock = typeof p.stock === 'number' ? p.stock : null;
    let state_, tone;
    if(stock===null){ state_='Non suivi'; tone='pill-neutral'; }
    else if(stock===0){ state_='Rupture'; tone='pill-terracotta'; }
    else if(stock<=p.threshold){ state_='Stock faible'; tone='pill-amber'; }
    else { state_='OK'; tone='pill-forest'; }
    return {p, stock, state_, tone};
  });
  const lowStock = rows.filter(r=>r.stock!==null && r.stock<=r.p.threshold).length;

  return `
  
  <h1 class="font-display" style="font-size:22px;margin-bottom:4px;">Inventaire</h1>
  <p style="font-size:13px;color:var(--ink-soft);margin-bottom:16px;">Le stock diminue automatiquement à chaque commande validée sur votre site public.</p>
  ${lowStock>0 ? `<div class="card" style="padding:12px 16px;margin-bottom:16px;display:flex;align-items:center;gap:10px;">
    ${ic('alertTriangle',16,{stroke:'var(--terracotta)'})}
    <p style="font-size:12.5px;color:var(--ink-soft);">${lowStock} produit${lowStock>1?'s':''} en stock faible ou en rupture — pensez à réapprovisionner.</p>
  </div>` : ''}
  <div class="card" style="overflow-x:auto;">
    <table class="data-table">
      <thead><tr><th>Produit</th><th>Stock actuel</th><th>Seuil d'alerte</th><th>État</th><th>Actions</th></tr></thead>
      <tbody>
        ${rows.map(({p,stock,state_,tone})=>`<tr>
          <td><div class="flex items-center gap-2">${productThumb(p,30)}<span>${escapeHtml(p.name)}</span></div></td>
          <td class="font-tabular">${stock===null?'—':stock+' unités'}</td>
          <td class="font-tabular" style="color:var(--ink-soft);">${stock===null?'—':p.threshold}</td>
          <td><span class="pill ${tone}">${state_}</span></td>
          <td>
            <div class="flex items-center gap-1">
              <button onclick="adjustStock('${p.id}',-1)" class="btn btn-outline btn-sm" style="padding:5px 9px;">${ic('minus',12)}</button>
              <span class="font-tabular" style="width:20px;text-align:center;font-size:12.5px;">${stock===null?'-':''}</span>
              <button onclick="adjustStock('${p.id}',1)" class="btn btn-outline btn-sm" style="padding:5px 9px;">${ic('plus',12)}</button>
              <button onclick="restockProduct('${p.id}')" class="btn btn-outline btn-sm">${ic('upload',12)} +20</button>
            </div>
          </td>
        </tr>`).join('')}
      </tbody>
    </table>
  </div>`;
}
async function adjustStock(id, delta){
  const p = PRODUCTS.find(x=>x.id===id); if(!p) return;
  const oldStock=typeof p.stock==='number'?p.stock:0, oldAvailable=p.available;
  p.stock=Math.max(0,oldStock+delta);
  if(p.stock>0 && !p.available) p.available=true;
  if(p.stock===0) p.available=false;
  const saved=await persistProduct(p);
  if(!saved){p.stock=oldStock;p.available=oldAvailable;toast('Le stock n’a pas pu être enregistré.');return;}
  renderDashSection('inventory');
  if(state.view==='storefront') renderProductSections();
}
async function restockProduct(id){
  const p = PRODUCTS.find(x=>x.id===id); if(!p) return;
  const oldStock=p.stock||0, oldAvailable=p.available;
  p.stock=oldStock+20;p.available=true;
  const saved=await persistProduct(p);
  if(!saved){p.stock=oldStock;p.available=oldAvailable;toast('Le réapprovisionnement n’a pas pu être enregistré.');return;}
  renderDashSection('inventory');
  if(state.view==='storefront') renderProductSections();
  toast(`${escapeHtml(p.name)} réapprovisionné : +20 unités.`);
}

/* ---------------- COMPTABILITÉ — revenus réels + historique des paiements d'abonnement ---------------- */
function dashAccounting(){
  const validOrders = ordersForPeriod().filter(o=>o.status!=='cancelled');
  const grossRevenue = validOrders.reduce((s,o)=>s+o.total,0);
  const byMethod = {};
  validOrders.forEach(o=>{ byMethod[o.pay] = (byMethod[o.pay]||0) + o.total; });

  return `
  
  <h1 class="font-display" style="font-size:22px;margin-bottom:4px;">Comptabilité</h1>
  <p style="font-size:13px;color:var(--ink-soft);margin-bottom:14px;">Vue d'ensemble financière de <span class="resto-name">${escapeHtml(RESTO_NAME)}</span>, calculée à partir de vos commandes.</p>
  <div style="margin-bottom:18px;">${periodPickerHtml()}</div>
  <div class="grid" style="grid-template-columns:repeat(3,1fr);gap:14px;margin-bottom:18px;align-items:stretch;">
    <div class="stat-card">${icBadge('wallet',{size:34,bg:'var(--forest-soft)',color:'var(--forest)'})}<p class="font-tabular" style="font-size:19px;font-weight:700;margin-top:8px;">${fmt(grossRevenue)}</p><p style="font-size:11px;color:var(--ink-soft);">Chiffre d'affaires brut</p></div>
    <div class="stat-card">${icBadge('receipt',{size:34,bg:'rgba(43,24,16,.06)',color:'var(--ink)'})}<p class="font-tabular" style="font-size:19px;font-weight:700;margin-top:8px;">${validOrders.length}</p><p style="font-size:11px;color:var(--ink-soft);">Transactions</p></div>
    <div class="stat-card">${icBadge('card',{size:34,bg:'rgba(232,135,30,.12)',color:'var(--amber-ink)'})}<p class="font-tabular" style="font-size:19px;font-weight:700;margin-top:8px;">${state.plan==='pro'?fmt(priceForPlanCycle('pro',RESTAURANT.billingCycle)):state.plan==='starter'?fmt(priceForPlanCycle('starter',RESTAURANT.billingCycle)):'0 FCFA'}</p><p style="font-size:11px;color:var(--ink-soft);">Coût abonnement (${state.plan==='pro'?'Premium':state.plan==='starter'?'Starter':'Gratuit'}) ${RESTAURANT.billingCycle==='annual'?' /an':' /mois'}</p></div>
  </div>
  <div class="card" style="padding:18px;margin-bottom:18px;">
    <h2 class="font-display" style="font-size:16px;margin-bottom:12px;">Revenus par moyen de paiement</h2>
    ${Object.keys(byMethod).length===0 ? `<p style="font-size:13px;color:var(--ink-faint);text-align:center;padding:16px 0;">Aucun revenu sur cette période.</p>` : Object.entries(byMethod).map(([m,amt])=>`<div class="flex items-center gap-3" style="margin-bottom:10px;">
      ${paymentMark(m,26)}<span style="flex:1;font-size:13px;">${PAYMENT_LABELS[m]}</span><span class="font-tabular" style="font-size:13px;">${fmt(amt)}</span>
    </div>`).join('')}
  </div>
  <div class="flex gap-2">
    <button class="btn btn-outline" onclick="toast('Export CSV non disponible dans cet aperçu — fonctionnalité de la version réelle.')">${ic('download',15)} Exporter (CSV)</button>
  </div>`;
}
function dashVariants(){
  // Auto-correction : si le produit mémorisé n'existe plus (supprimé,
  // ou "p2" resté d'un ancien état de démo, ou produit d'un AUTRE
  // restaurant chargé plus tôt dans le même onglet), on retombe sur le
  // premier produit réel du restaurant actuellement chargé — jamais un
  // id qui ne correspond à rien, qui faisait planter tout l'écran.
  if(!PRODUCTS.some(p=>p.id===variantsSelectedProduct)){
    variantsSelectedProduct = PRODUCTS.length ? PRODUCTS[0].id : null;
  }
  if(!PRODUCTS.length){
    return `
    
    <h1 class="font-display" style="font-size:24px;margin-bottom:4px;">Variantes</h1>
    <p style="font-size:13px;color:var(--ink-soft);margin-bottom:18px;">Ajoutez des tailles, suppléments ou options à vos produits.</p>
    <div class="empty-state" style="max-width:460px;text-align:center;padding:30px 20px;">
      ${ic('sliders',30,{stroke:'var(--ink-faint)'})}
      <p style="font-size:13.5px;color:var(--ink-soft);margin-top:12px;">Créez d'abord un produit dans la section Produits — vous pourrez ensuite lui ajouter des variantes ici.</p>
      <button class="btn btn-secondary" style="margin-top:14px;" onclick="setDashSection('products');openProductForm();">${ic('plus',15)} Créer un produit</button>
    </div>`;
  }
  return `
  
  <h1 class="font-display" style="font-size:24px;margin-bottom:4px;">Variantes</h1>
  <p style="font-size:13px;color:var(--ink-soft);margin-bottom:18px;">Ajoutez des tailles, suppléments ou options à vos produits.</p>
  <div style="max-width:480px;">
    <label class="field-label">Produit</label>
    <select class="field-input" style="margin-bottom:16px;" onchange="variantsSelectedProduct=this.value;renderVariantsCard();">
      ${PRODUCTS.map(p=>`<option value="${p.id}" ${p.id===variantsSelectedProduct?'selected':''}>${escapeHtml(p.name)}</option>`).join('')}
    </select>
    <div class="card" style="padding:18px;" id="variantsCard">${variantsCardHtml()}</div>
  </div>`;
}
function variantsCardHtml(){
  const p = PRODUCTS.find(x=>x.id===variantsSelectedProduct);
  if(!p) return `<p style="text-align:center;color:var(--ink-faint);font-size:13px;padding:20px 0;">Sélectionnez un produit.</p>`;
  return `
  <div class="flex items-center justify-between" style="margin-bottom:14px;padding-bottom:14px;border-bottom:1px solid var(--cream-line);">
    <div><p style="font-size:13px;font-weight:600;">Sélection obligatoire</p><p style="font-size:11px;color:var(--ink-faint);">Le client doit choisir une option avant d'ajouter au panier.</p></div>
    <div class="toggle ${p.variantsRequired?'on':''}" onclick="toggleVariantsRequired()"><div class="dot"></div></div>
  </div>
  <div class="flex gap-2" style="margin-bottom:14px;">
    <input class="field-input" id="newVariantName" placeholder="Ex : Grand format">
    <input class="field-input" id="newVariantDelta" placeholder="+ 500" style="width:90px;">
    <button class="btn btn-secondary" onclick="addVariant()">+</button>
  </div>
  ${p.variants.length===0?`<p style="text-align:center;color:var(--ink-faint);font-size:13px;padding:20px 0;">Aucune variante pour ce produit.</p>`:
    p.variants.map((v,i)=>`<div class="flex items-center gap-3" style="padding:8px 0;border-top:1px solid var(--cream-line);">
      <span style="color:var(--amber);">${ic('star',14,{fill:'currentColor',stroke:'none'})}</span><span style="flex:1;font-size:13.5px;">${escapeHtml(v.name)}</span>
      <span class="font-tabular" style="font-size:13px;color:var(--ink-soft);">${v.delta>=0?'+':''}${fmt(v.delta)}</span>
      <button onclick="removeVariant(${i})" style="color:var(--terracotta);">${ic('trash',14)}</button>
    </div>`).join('')}`;
}
function renderVariantsCard(){ document.getElementById('variantsCard').innerHTML = variantsCardHtml(); hydrateIcons(); }
function toggleVariantsRequired(){
  const p = PRODUCTS.find(x=>x.id===variantsSelectedProduct);
  if(!p) return;
  p.variantsRequired = !p.variantsRequired;
  renderVariantsCard();
  persistProduct(p);
}
function addVariant(){
  const p = PRODUCTS.find(x=>x.id===variantsSelectedProduct);
  if(!p) return;
  const name = document.getElementById('newVariantName').value.trim();
  const delta = Number(document.getElementById('newVariantDelta').value)||0;
  if(!name) return;
  p.variants.push({name,delta});
  renderVariantsCard();
  toast('Variante ajoutée');
  persistProduct(p);
}
function removeVariant(i){
  const p = PRODUCTS.find(x=>x.id===variantsSelectedProduct);
  if(!p) return;
  p.variants.splice(i,1);
  renderVariantsCard();
  persistProduct(p);
}

/* ---------------- PAYMENTS ---------------- */
// CORRECTION : PAYMENT_DETAILS_FIELDS (numéro + nom de compte) a été
// entièrement retiré — ces champs n'étaient de toute façon JAMAIS
// enregistrés dans Supabase (simple objet JS en mémoire, perdu à
// chaque actualisation), et le principe même (demander un numéro de
// téléphone) ne correspond plus à ce qui est demandé : un lien de
// paiement, réellement stocké dans payment_toggles (colonne déjà
// existante et déjà couverte par les permissions actuelles — aucune
// modification SQL nécessaire), donc disponible après actualisation,
// reconnexion, ou changement d'appareil.
const PAYMENT_LINK_FIELD = {
  wave: {key:'wave_link', label:'Lien de paiement Wave'},
  orange_money: {key:'orange_money_link', label:'Lien de paiement Orange Money'},
};
function dashPayments(){
  const methods = ['cash','on_delivery','wave','orange_money'];
  return `
  
  <h1 class="font-display" style="font-size:22px;margin-bottom:4px;">Paiements</h1>
  <p style="font-size:13px;color:var(--ink-soft);margin-bottom:18px;">Choisissez les moyens de paiement que vos clients peuvent utiliser.</p>
  <div class="flex-col gap-3" style="max-width:560px;" id="paymentsList">${paymentsListHtml(methods)}</div>
  <details style="max-width:560px;margin-top:14px;border:1px solid var(--cream-line);border-radius:14px;background:rgba(232,135,30,.04);overflow:hidden;">
    <summary style="cursor:pointer;padding:12px 14px;font-size:12.5px;font-weight:600;color:var(--amber-deep);list-style:none;display:flex;align-items:center;justify-content:space-between;gap:10px;">
      <span style="display:inline-flex;align-items:center;gap:8px;">${ic('link',15,{stroke:'var(--amber-deep)'})}Où trouver mon lien de paiement ?</span>
      <span style="font-size:15px;line-height:1;">⌄</span>
    </summary>
    <div style="padding:0 14px 14px;font-size:12px;color:var(--ink-soft);line-height:1.55;">
      <p style="margin:0 0 8px;">Utilisez le <b>lien de paiement marchand (Checkout)</b> fourni par votre compte Wave ou Orange Money. Collez ce lien ici tel quel.</p>
      <p style="margin:0;">Quand un client choisit ce moyen de paiement, TerangaResto l’enverra vers ce lien.</p>
    </div>
  </details>
  <div style="background:var(--forest-soft);color:var(--forest);border-radius:16px;padding:14px 18px;margin-top:14px;max-width:560px;font-size:12.5px;">
    <span style="display:inline-flex;align-items:center;gap:8px;">${ic('lock',15)}Les liens de paiement sont enregistrés avec les paramètres de votre restaurant. Vérifiez toujours que le lien provient bien de votre compte marchand Wave ou Orange Money.</span>
  </div>`;
}
function paymentsListHtml(methods){
  if(typeof TR_PARAMETRES_PLATEFORME!=='undefined' && !TR_PARAMETRES_PLATEFORME && typeof trChargerParametresPlateforme==='function'){
    trChargerParametresPlateforme().then(()=>{
      const el=document.getElementById('paymentsList');
      if(el && !(TR_PARAMETRES_PLATEFORME && TR_PARAMETRES_PLATEFORME.indisponible)){ el.innerHTML=paymentsListHtml(methods); hydrateIcons(el); }
    });
  }
  return methods.map(m=>{
    const on = state.toggles[m];
    const locked = PRO_ONLY_METHODS.includes(m) && !isPremiumActive();
    const plateforme = (typeof trEtatFonction==='function') ? trEtatFonction('paiement_'+m) : null;
    const verrouPlateforme = !!(plateforme && plateforme.verrouillee);
    const linkField = PAYMENT_LINK_FIELD[m];
    const hasDetails = linkField && on && !locked;
    return `<div class="card" style="padding:14px;${locked?'opacity:.85;':''}">
      <div class="flex items-center gap-3">
        ${paymentMark(m,36)}
        <div style="flex:1;">
          <p style="font-size:13.5px;font-weight:600;">${PAYMENT_LABELS[m]} ${locked?`<span class="pill pill-amber" style="margin-left:6px;font-size:10px;display:inline-flex;align-items:center;gap:3px;">${ic('lock',10)}Premium</span>`:''}</p>
        </div>
        <div class="toggle ${on && !locked?'on':''}" data-paiement-verrouille="${verrouPlateforme?'1':''}" style="${locked||verrouPlateforme?'cursor:not-allowed;':''}${verrouPlateforme?'opacity:.45;':''}" onclick="togglePayment('${m}')"><div class="dot"></div></div>
      </div>
      ${locked?`<div style="margin-top:10px;">${lockedNotice(PRO_ONLY_LABEL[m], true)}</div>`:''}
      ${verrouPlateforme && typeof trCanalVerrouHtml==='function' ? trCanalVerrouHtml({verrouille:true, canal:m, message:plateforme.message || 'Ce réglage est fixé par TerangaResto.'}, on) : ''}
      ${hasDetails?`<div style="margin-top:12px;padding-top:12px;border-top:1px solid var(--cream-line);">
        <label class="field-label" style="font-size:11px;">${linkField.label}</label>
        <input class="field-input" type="url" placeholder="https://..." value="${escapeAttr(state.toggles[linkField.key]||'')}" oninput="state.toggles['${linkField.key}']=this.value;schedulePaymentPersist()">
        <p style="font-size:11px;color:var(--ink-faint);margin-top:5px;">Le client sera redirigé vers ce lien au moment de payer avec ${PAYMENT_LABELS[m]}.</p>
      </div>`:''}
    </div>`;
  }).join('');
}
let paymentSaveTimer=null;
function schedulePaymentPersist(){
  clearTimeout(paymentSaveTimer);
  paymentSaveTimer=setTimeout(()=>persistRestaurant(),250);
}
function togglePayment(m){
  if(DISCONTINUED_PAYMENT_METHODS.includes(m)) return; // Carte bancaire retirée définitivement
  { const plateforme = (typeof trEtatFonction==='function') ? trEtatFonction('paiement_'+m) : null;
    if(plateforme && plateforme.verrouillee){ toast(plateforme.message || 'Ce moyen de paiement est fixé par TerangaResto.'); return; } }
  if(PRO_ONLY_METHODS.includes(m) && !isPremiumActive()){
    toast(ic('lock',14)+' '+PRO_ONLY_LABEL[m]+" nécessite le forfait Premium.", true);
    return;
  }
  state.toggles[m] = !state.toggles[m];
  document.getElementById('paymentsList').innerHTML = paymentsListHtml(['cash','on_delivery','wave','orange_money']);
  hydrateIcons();
  schedulePaymentPersist();
}

/* ---------------- CUSTOMERS ---------------- */
let dashCustomersTab = 'clients';
function dashCustomers(){
  return `
  <h1 class="font-display" style="font-size:22px;margin-bottom:4px;">Clients</h1>
  <p style="font-size:13px;color:var(--ink-soft);margin-bottom:16px;">Calculés à partir des commandes réelles de <span class="resto-name">${escapeHtml(RESTO_NAME)}</span>.</p>
  <div class="flex gap-2" style="margin-bottom:18px;">
    <button class="btn btn-sm ${dashCustomersTab==='clients'?'btn-secondary':'btn-outline'}" onclick="setDashCustomersTab('clients')">Clients</button>
    <button class="btn btn-sm ${dashCustomersTab==='reviews'?'btn-secondary':'btn-outline'}" onclick="setDashCustomersTab('reviews')">${ic('star',13)} Avis clients${REVIEWS.length?` (${REVIEWS.length})`:''}</button>
  </div>
  <div id="dashCustomersBody">${dashCustomersTab==='clients' ? dashClientsListHtml() : dashReviewsHtml()}</div>`;
}
function setDashCustomersTab(tab){ dashCustomersTab = tab; renderDashSection('customers'); }
function dashClientsListHtml(){
  return `
  <div style="position:relative;max-width:280px;margin-bottom:16px;"><span style="position:absolute;left:12px;top:50%;transform:translateY(-50%);color:var(--ink-faint);">${ic('search',14)}</span><input class="field-input" id="customerSearch" style="padding-left:34px;" placeholder="Rechercher un client..." oninput="document.getElementById('customersTableBody').innerHTML=customersRowsHtml(this.value)"></div>
  <div class="card overflow-x-auto">
    <table class="data-table">
      <thead><tr><th>Nom</th><th>Téléphone</th><th>Commandes</th><th>Total dépensé</th><th>Dernière commande</th><th>En cours</th></tr></thead>
      <tbody id="customersTableBody">${customersRowsHtml('')}</tbody>
    </table>
  </div>`;
}
function computeCustomersFromOrders(){
  const byPhone = {};
  DEMO_ORDERS.forEach(o=>{
    if(!byPhone[o.phone]) byPhone[o.phone] = {name:o.client, phone:o.phone, orders:0, spent:0, lastOrder:o.createdAt};
    const c = byPhone[o.phone];
    if(o.status!=='cancelled'){ c.orders++; c.spent += o.total; }
    if(o.createdAt > c.lastOrder) c.lastOrder = o.createdAt;
  });
  return Object.values(byPhone).sort((a,b)=>b.spent-a.spent);
}
function customersRowsHtml(query){
  const q = (query||'').trim().toLowerCase();
  const customers = computeCustomersFromOrders().filter(c=>!q || c.name.toLowerCase().includes(q) || c.phone.includes(q));
  if(customers.length===0) return `<tr><td colspan="6" style="text-align:center;padding:24px;color:var(--ink-faint);">${q?'Aucun client ne correspond à votre recherche.':'Aucun client pour le moment.'}</td></tr>`;
  return customers.map(c=>{
    // "En cours" = ni terminée ni annulée — visible et cliquable
    // directement depuis la fiche client, sans devoir la rechercher
    // dans la liste générale des commandes.
    const inProgress = DEMO_ORDERS.filter(o=>o.phone===c.phone && !['completed','cancelled'].includes(o.status));
    return `<tr>
      <td>${escapeHtml(c.name)}</td><td class="font-tabular" style="color:var(--ink-soft);">${escapeHtml(c.phone)}</td><td>${c.orders}</td><td class="font-tabular">${fmt(c.spent)}</td><td style="color:var(--ink-faint);font-size:12px;">${timeAgo(c.lastOrder)}</td>
      <td>${inProgress.length ? inProgress.map(o=>`<button data-open-order-number="${escapeAttr(o.num)}" class="pill ${toneClass(ORDER_STATUS_TONE[o.status])}" style="margin:2px;cursor:pointer;">#${escapeHtml(o.num)}</button>`).join('') : `<span style="color:var(--ink-faint);font-size:12px;">—</span>`}</td>
    </tr>`;
  }).join('');
}
function openOrderDetailByNum(num){
  const i = DEMO_ORDERS.findIndex(o=>o.num===num);
  if(i!==-1) openOrderDetail(i);
}

/* Moyenne et nombre d'avis calculés directement à partir de REVIEWS
   (vraies lignes Supabase pour CE restaurant) — jamais un chiffre codé
   en dur. */
function dashReviewsHtml(){
  if(REVIEWS.length===0){
    return `<div class="empty-state">${ic('star',24,{stroke:'var(--ink-faint)'})}<p style="margin-top:8px;font-size:13px;color:var(--ink-soft);">Aucun avis pour le moment — les avis apparaissent ici après que des clients en laissent depuis la page de confirmation de commande.</p></div>`;
  }
  const avg = REVIEWS.reduce((s,r)=>s+r.rating,0) / REVIEWS.length;
  return `
  <div class="card" style="padding:18px;margin-bottom:16px;display:flex;align-items:center;gap:20px;max-width:400px;">
    <div class="text-center">
      <p class="font-display font-tabular" style="font-size:30px;">${avg.toFixed(1)}</p>
      <div style="display:flex;gap:1px;justify-content:center;">${[1,2,3,4,5].map(n=>ic('star',13,{fill:n<=Math.round(avg)?'var(--amber)':'none', stroke:'var(--amber)'})).join('')}</div>
    </div>
    <div style="border-left:1px solid var(--cream-line);padding-left:18px;">
      <p style="font-size:22px;font-weight:700;">${REVIEWS.length}</p>
      <p style="font-size:12px;color:var(--ink-faint);">avis reçu${REVIEWS.length>1?'s':''}</p>
    </div>
  </div>
  <p style="font-size:11.5px;color:var(--ink-faint);margin:-4px 0 10px;">Lorsque le bouton + est vert, cet avis est publié et visible par les visiteurs de votre site.</p>
  <div class="flex-col gap-2" style="max-width:560px;">
    ${REVIEWS.map(r=>{
      const published = r.is_published === true;
      return `<div class="card" style="padding:14px;">
      <div class="flex items-center justify-between" style="margin-bottom:6px;">
        <div style="display:flex;gap:1px;">${[1,2,3,4,5].map(n=>ic('star',13,{fill:n<=r.rating?'var(--amber)':'none', stroke:'var(--amber)'})).join('')}</div>
        <div class="flex items-center" style="gap:6px;">
          <button type="button" onclick="toggleReviewPublication('${r.id}')" title="${published?'Dépublier cet avis du site public':'Publier cet avis sur le site public'}" aria-label="${published?'Dépublier cet avis du site public':'Publier cet avis sur le site public'}" aria-pressed="${published?'true':'false'}" style="width:27px;height:27px;border-radius:999px;border:1px solid ${published?'#2f8f57':'var(--cream-line)'};background:${published?'#2f8f57':'#fff'};color:${published?'#fff':'var(--amber-deep)'};display:flex;align-items:center;justify-content:center;cursor:pointer;">${ic('plus',13,{stroke:published?'#fff':'var(--amber-deep)',strokeWidth:2.1})}</button>
          <button type="button" onclick="deleteReview('${r.id}')" title="Supprimer" aria-label="Supprimer" style="color:var(--ink-faint);">${ic('trash',13)}</button>
        </div>
      </div>
      ${r.comment?`<p style="font-size:13px;color:var(--ink-soft);margin-bottom:6px;">${escapeHtml(r.comment)}</p>`:''}
      <p style="font-size:11.5px;color:var(--ink-faint);">${escapeHtml(r.client||'Client anonyme')} · ${timeAgo(new Date(r.created_at))}${r.order_id?' · commande liée':''}</p>
    </div>`;
    }).join('')}
  </div>`;
}
async function toggleReviewPublication(id){
  const reviewIndex = REVIEWS.findIndex(r => String(r.id) === String(id));
  if(reviewIndex === -1) return;

  const current = REVIEWS[reviewIndex].is_published === true;
  const next = !current;

  const { data, error } = await supabaseClient
    .from('reviews')
    .update({ is_published: next })
    .eq('id', id)
    .eq('restaurant_id', RESTAURANT.id)
    .select('*')
    .single();

  if(error){
    toast(
      (next ? 'Publication impossible : ' : 'Dépublication impossible : ')
      + supabaseErrorFr(error,'Réessayez dans quelques instants.')
    );
    return;
  }

  REVIEWS[reviewIndex] = data || {
    ...REVIEWS[reviewIndex],
    is_published: next
  };

  const body = document.getElementById('dashCustomersBody');
  if(body){
    body.innerHTML = dashReviewsHtml();
    hydrateIcons(body);
  }

  renderPublicReviews();
}
async function deleteReview(id){
  if(!confirm('Supprimer cet avis ?')) return;
  const {error} = await supabaseClient.from('reviews').delete().eq('id', id);
  if(error){ toast('Suppression impossible : ' + supabaseErrorFr(error,'Réessayez dans quelques instants.')); return; }
  REVIEWS = REVIEWS.filter(r=>r.id!==id);
  document.getElementById('dashCustomersBody').innerHTML = dashReviewsHtml();
  hydrateIcons();
}

/* ---------------- QR CODE ---------------- */
let qrCustomizationTab='colors';
let qrCustomizationDraft=null;
let qrCustomizationRenderSerial=0;
let qrCustomizationLibrariesPromise=null;
let qrCustomizationCurrentDataUrl='';
let qrCustomizationLastValidation={valid:true,scanValid:true,message:''};

function qrCustomizationDefaults(){
  return {enabled:false,foregroundColor:'#111111',backgroundColor:'#FFFFFF',gradientEnabled:false,gradientStart:'#E8871E',gradientEnd:'#D84A1F',style:'square'};
}
function getSavedQrCustomization(){
  const saved=RESTAURANT.social&&typeof RESTAURANT.social==='object'?RESTAURANT.social.qrCustomization:null;
  const base=qrCustomizationDefaults();
  if(!saved||typeof saved!=='object')return base;
  return {
    enabled:!!saved.enabled,
    foregroundColor:saved.foregroundColor||base.foregroundColor,
    backgroundColor:saved.backgroundColor||base.backgroundColor,
    gradientEnabled:!!saved.gradientEnabled,
    gradientStart:saved.gradientStart||base.gradientStart,
    gradientEnd:saved.gradientEnd||base.gradientEnd,
    style:saved.style||base.style
  };
}
function qrCustomizationIsAccessible(){ return isPaidPlanActive(); }
function loadQrCustomizationLibraries(){
  if(qrCustomizationLibrariesPromise) return qrCustomizationLibrariesPromise;
  const load=(src,name)=>new Promise((resolve,reject)=>{
    if(window[name]){resolve(window[name]);return;}
    const s=document.createElement('script');s.src=src;s.async=true;
    s.onload=()=>window[name]?resolve(window[name]):reject(new Error('Bibliothèque QR indisponible'));
    s.onerror=()=>reject(new Error('Bibliothèque QR indisponible'));
    document.head.appendChild(s);
  });
  qrCustomizationLibrariesPromise=Promise.all([
    load('https://cdn.jsdelivr.net/npm/qr-code-styling@1.9.2/lib/qr-code-styling.js','QRCodeStyling'),
    load('https://cdn.jsdelivr.net/npm/jsqr@1.4.0/dist/jsQR.js','jsQR')
  ]).catch(e=>{qrCustomizationLibrariesPromise=null;throw e;});
  return qrCustomizationLibrariesPromise;
}
function qrHexToRgb(v){
  const s=String(v||'').replace('#','').trim();if(!/^[0-9a-f]{6}$/i.test(s))return null;
  return {r:parseInt(s.slice(0,2),16),g:parseInt(s.slice(2,4),16),b:parseInt(s.slice(4,6),16)};
}
function qrLuminance(v){
  const c=qrHexToRgb(v);if(!c)return 1;
  const f=x=>{const n=x/255;return n<=.03928?n/12.92:Math.pow((n+.055)/1.055,2.4);};
  return .2126*f(c.r)+.7152*f(c.g)+.0722*f(c.b);
}
function qrContrastRatio(a,b){
  const x=qrLuminance(a),y=qrLuminance(b),hi=Math.max(x,y),lo=Math.min(x,y);return (hi+.05)/(lo+.05);
}
function qrCustomizationValidation(d){
  d={...qrCustomizationDefaults(),...(d||{})};
  if(!d.enabled)return {valid:true,scanValid:true,message:''};
  const bg=d.backgroundColor;
  const ratios=[qrContrastRatio(d.foregroundColor,bg)];
  if(d.gradientEnabled)ratios.push(qrContrastRatio(d.gradientStart,bg),qrContrastRatio(d.gradientEnd,bg));
  if(ratios.some(x=>!Number.isFinite(x)||x<2.5))return {valid:false,scanValid:false,message:'Le contraste ou les éléments choisis peuvent empêcher le scan du QR Code. Modifiez les couleurs ou l’arrière-plan pour obtenir un QR Code lisible.'};
  return {valid:true,scanValid:null,message:''};
}
function qrCustomizationTabHtml(){
  const d=qrCustomizationDraft||getSavedQrCustomization();
  if(qrCustomizationTab==='colors')return `
    <div>
      <p style="font-size:12.5px;font-weight:700;margin-bottom:9px;">Couleur du QR Code</p>
      <div style="display:flex;gap:8px;flex-wrap:wrap;">${['#111111','#E8871E','#1F6B45','#2B1810','#6D28D9','#0F3D66','#8E2446','#FFFFFF'].map(c=>`<button type="button" aria-label="${escapeAttr(c)}" title="${escapeAttr(c)}" onclick="setQrCustomizationField('foregroundColor','${c}')" style="width:34px;height:34px;border-radius:999px;border:2px solid ${d.foregroundColor.toLowerCase()===c.toLowerCase()?'var(--amber-deep)':'var(--cream-line)'};background:${c};cursor:pointer;${c==='#FFFFFF'?'box-shadow:inset 0 0 0 1px #d6d1c8;':''}"></button>`).join('')}</div>
      <label style="display:block;font-size:12px;font-weight:600;margin-top:14px;">Couleur personnalisée<input type="color" value="${escapeAttr(d.foregroundColor)}" onchange="setQrCustomizationField('foregroundColor',this.value)" style="display:block;width:100%;height:38px;margin-top:6px;padding:2px;border:1px solid var(--cream-line);border-radius:9px;background:var(--surface);"></label>
      <div style="margin-top:18px;border-top:1px solid var(--cream-line);padding-top:16px;">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;"><div><p style="font-size:12.5px;font-weight:700;">Dégradé</p><p style="font-size:11px;color:var(--ink-faint);margin-top:3px;">Deux couleurs pour le QR Code.</p></div><button type="button" onclick="setQrCustomizationField('gradientEnabled',${!d.gradientEnabled})" style="padding:7px 10px;border-radius:999px;border:1px solid ${d.gradientEnabled?'var(--amber-deep)':'var(--cream-line)'};background:${d.gradientEnabled?'rgba(232,135,30,.12)':'var(--surface)'};font-size:11px;font-weight:700;cursor:pointer;">${d.gradientEnabled?'Activé':'Désactivé'}</button></div>
        ${d.gradientEnabled?`<div style="display:grid;gap:10px;margin-top:12px;"><div style="display:grid;grid-template-columns:1fr 1fr;gap:9px;"><label style="font-size:11px;color:var(--ink-soft);">Départ<input type="color" value="${escapeAttr(d.gradientStart)}" onchange="setQrCustomizationField('gradientStart',this.value)" style="display:block;width:100%;height:36px;margin-top:5px;padding:2px;border:1px solid var(--cream-line);border-radius:9px;"></label><label style="font-size:11px;color:var(--ink-soft);">Arrivée<input type="color" value="${escapeAttr(d.gradientEnd)}" onchange="setQrCustomizationField('gradientEnd',this.value)" style="display:block;width:100%;height:36px;margin-top:5px;padding:2px;border:1px solid var(--cream-line);border-radius:9px;"></label></div>${[['#E8871E','#D84A1F','Orange → rouge'],['#E8871E','#F2C94C','Orange → jaune'],['#1F6B45','#F2C94C','Vert → jaune'],['#2563EB','#7C3AED','Bleu → violet'],['#EC4899','#7C3AED','Rose → violet']].map(([a,b,label])=>`<button type="button" onclick="setQrCustomizationGradient('${a}','${b}')" style="display:flex;align-items:center;gap:8px;width:100%;padding:8px 10px;border:1px solid ${d.gradientStart===a&&d.gradientEnd===b?'var(--amber-deep)':'var(--cream-line)'};border-radius:10px;background:var(--surface);cursor:pointer;text-align:left;"><span style="width:44px;height:22px;border-radius:7px;background:linear-gradient(90deg,${a},${b});flex:0 0 auto;"></span><span style="font-size:12px;">${label}</span></button>`).join('')}</div>`:''}
      </div>
    </div>`;
  if(qrCustomizationTab==='background')return `
    <div><p style="font-size:12.5px;font-weight:700;margin-bottom:6px;">Arrière-plan</p>
      <label style="display:block;font-size:11px;color:var(--ink-soft);margin-top:14px;">Couleur d’arrière-plan<input type="color" value="${escapeAttr(d.backgroundColor)}" onchange="setQrCustomizationField('backgroundColor',this.value)" style="display:block;width:100%;height:38px;margin-top:6px;padding:2px;border:1px solid var(--cream-line);border-radius:9px;"></label>
    </div>`;
  return `<div><p style="font-size:12.5px;font-weight:700;margin-bottom:6px;">Style</p><div style="display:grid;gap:8px;">${[['square','Modules classiques'],['rounded','Modules légèrement arrondis'],['dots','Points modernes']].map(([k,label])=>`<button type="button" onclick="setQrCustomizationField('style','${k}')" style="padding:11px 12px;border:1px solid ${d.style===k?'var(--amber-deep)':'var(--cream-line)'};border-radius:10px;background:var(--surface);text-align:left;cursor:pointer;"><span style="font-size:12px;font-weight:600;">${label}</span><span style="display:block;font-size:10.5px;color:var(--ink-faint);margin-top:3px;">Les trois marqueurs restent préservés.</span></button>`).join('')}</div></div>`;
}
function refreshQrCustomizationModal(){
  const m=document.getElementById('qrCustomizationModal');if(!m||!qrCustomizationDraft)return;
  const tabs=[['colors','Couleurs'],['background','Arrière-plan'],['style','Style']];
  const tabsEl=m.querySelector('[data-qr-custom-tabs]'),body=m.querySelector('[data-qr-custom-body]');
  if(tabsEl)tabsEl.innerHTML=tabs.map(([k,label])=>`<button type="button" onclick="qrCustomizationTab='${k}';refreshQrCustomizationModal();void renderQrCustomizationPreview();" style="padding:8px 10px;border:none;border-bottom:2px solid ${qrCustomizationTab===k?'var(--amber-deep)':'transparent'};background:none;color:${qrCustomizationTab===k?'var(--ink)':'var(--ink-soft)'};font-size:11px;font-weight:${qrCustomizationTab===k?700:600};cursor:pointer;">${label}</button>`).join('');
  if(body)body.innerHTML=qrCustomizationTabHtml();
}
function setQrCustomizationField(key,value){
  if(!qrCustomizationDraft)return;
  qrCustomizationDraft[key]=value;
  const saveStatus=document.querySelector('[data-qr-custom-save-status]');
  if(saveStatus){saveStatus.style.display='none';saveStatus.textContent='';}
  qrCustomizationCurrentDataUrl='';qrCustomizationRenderSerial++;
  refreshQrCustomizationModal();void renderQrCustomizationPreview();
}
function setQrCustomizationGradient(a,b){
  if(!qrCustomizationDraft)return;
  qrCustomizationDraft.gradientEnabled=true;qrCustomizationDraft.gradientStart=a;qrCustomizationDraft.gradientEnd=b;
  const saveStatus=document.querySelector('[data-qr-custom-save-status]');
  if(saveStatus){saveStatus.style.display='none';saveStatus.textContent='';}
  qrCustomizationCurrentDataUrl='';qrCustomizationRenderSerial++;
  refreshQrCustomizationModal();void renderQrCustomizationPreview();
}
function openQrSubscriptionModal(){
  const old=document.getElementById('qrCustomizationModal');if(old)old.remove();
  const m=document.createElement('div');m.id='qrCustomizationModal';
  m.innerHTML=`<div style="position:fixed;inset:0;background:rgba(15,24,48,.42);z-index:10000;display:flex;align-items:center;justify-content:center;padding:18px;"><div role="dialog" aria-modal="true" aria-labelledby="qrRestrictionTitle" style="width:min(430px,100%);background:var(--surface);border:1px solid var(--cream-line);border-radius:18px;box-shadow:0 24px 60px rgba(15,24,48,.2);padding:22px;"><div style="display:flex;align-items:flex-start;gap:12px;"><div style="width:38px;height:38px;border-radius:12px;background:rgba(232,135,30,.10);display:flex;align-items:center;justify-content:center;flex:0 0 auto;">${ic('lock',18,{stroke:'var(--amber-deep)'})}</div><div style="flex:1;min-width:0;"><h2 id="qrRestrictionTitle" class="font-display" style="font-size:18px;">Personnalisation réservée aux abonnés</h2><p style="font-size:12.5px;color:var(--ink-soft);line-height:1.55;margin-top:8px;">La personnalisation du QR Code est disponible avec les abonnements Starter et Premium.</p><p style="font-size:12px;color:var(--ink-faint);line-height:1.55;margin-top:8px;">Vous pourrez choisir les couleurs, utiliser un dégradé, choisir un arrière-plan et modifier le style du QR Code.</p></div><button type="button" onclick="closeQrCustomizationModal()" aria-label="Fermer" style="border:none;background:none;font-size:24px;line-height:1;color:var(--ink-faint);cursor:pointer;padding:2px 4px;">×</button></div><div style="display:flex;gap:9px;justify-content:flex-end;flex-wrap:wrap;margin-top:20px;"><button type="button" class="btn btn-outline" onclick="closeQrCustomizationModal()">Plus tard</button><button type="button" class="btn btn-secondary" onclick="closeQrCustomizationModal();goUpgrade()">Voir les abonnements</button></div></div></div>`;
  document.body.appendChild(m);
}
async function openQrCustomizationEditor(){
  try{await loadQrCustomizationLibraries();}catch(e){toast('L’éditeur de personnalisation est momentanément indisponible.');return;}
  const old=document.getElementById('qrCustomizationModal');if(old)old.remove();
  qrCustomizationDraft={...getSavedQrCustomization(),enabled:true};qrCustomizationTab='colors';qrCustomizationCurrentDataUrl='';qrCustomizationLastValidation=qrCustomizationValidation(qrCustomizationDraft);
  const m=document.createElement('div');m.id='qrCustomizationModal';
  m.innerHTML=`<style>#qrCustomizationModal .qr-custom-grid{display:grid;grid-template-columns:minmax(0,380px) minmax(0,1fr);gap:20px;margin-top:18px;align-items:start;}@media (max-width:720px){#qrCustomizationModal .qr-custom-grid{grid-template-columns:minmax(0,1fr);gap:14px;}#qrCustomizationModal .qr-custom-dialog{padding:14px!important;max-height:calc(100vh - 20px)!important;}#qrCustomizationModal .qr-custom-preview-image{width:min(320px,82vw)!important;}#qrCustomizationModal .qr-custom-tabs{overflow-x:auto;} }</style><div style="position:fixed;inset:0;background:rgba(15,24,48,.42);z-index:10000;display:flex;align-items:center;justify-content:center;padding:10px;"><div class="qr-custom-dialog" role="dialog" aria-modal="true" aria-labelledby="qrEditorTitle" style="width:min(940px,100%);max-height:calc(100vh - 20px);overflow:auto;background:var(--surface);border:1px solid var(--cream-line);border-radius:18px;box-shadow:0 24px 60px rgba(15,24,48,.2);padding:20px;"><div style="display:flex;align-items:center;justify-content:space-between;gap:10px;"><div><p style="font-size:11px;color:var(--ink-faint);text-transform:uppercase;letter-spacing:.08em;">QR Code</p><h2 id="qrEditorTitle" class="font-display" style="font-size:20px;margin-top:3px;">Personnalisation mon QR code</h2></div><button type="button" onclick="closeQrCustomizationModal()" aria-label="Fermer" style="border:none;background:none;font-size:25px;line-height:1;color:var(--ink-faint);cursor:pointer;padding:2px 4px;">×</button></div><div class="qr-custom-grid"><div style="display:flex;flex-direction:column;align-items:center;"><div data-qr-custom-preview style="width:100%;display:flex;justify-content:center;"></div><p style="font-size:10.5px;color:var(--ink-faint);text-align:center;margin-top:8px;overflow-wrap:anywhere;">${escapeHtml(publicRestaurantUrl(RESTAURANT.slug))}</p><div data-qr-custom-status style="display:none;width:100%;margin-top:10px;background:rgba(185,56,56,.08);border:1px solid rgba(185,56,56,.35);color:var(--terracotta);padding:10px 12px;border-radius:10px;font-size:11px;line-height:1.5;"></div></div><div><div class="qr-custom-tabs" data-qr-custom-tabs style="display:flex;gap:2px;overflow-x:auto;border-bottom:1px solid var(--cream-line);"></div><div data-qr-custom-body style="padding-top:16px;"></div><div style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;margin-top:18px;border-top:1px solid var(--cream-line);padding-top:14px;"><div style="width:100%;"><div data-qr-custom-save-status aria-live="polite" style="display:none;width:100%;padding:9px 11px;border-radius:10px;font-size:11.5px;line-height:1.45;"></div></div><p style="font-size:10.5px;color:var(--ink-faint);max-width:430px;">Le QR Code conserve toujours le vrai lien public du restaurant. L’enregistrement est bloqué si le contraste ou le décodage n’est pas satisfaisant.</p><div style="display:flex;gap:8px;flex-wrap:wrap;"><button type="button" class="btn btn-outline" onclick="closeQrCustomizationModal()">Annuler</button><button type="button" class="btn btn-secondary" data-qr-custom-save onclick="saveQrCustomization()" disabled>Enregistrer</button></div></div></div></div></div></div>`;
  document.body.appendChild(m);refreshQrCustomizationModal();await renderQrCustomizationPreview();
}
function closeQrCustomizationModal(){
  const m=document.getElementById('qrCustomizationModal');if(m)m.remove();
  qrCustomizationDraft=null;qrCustomizationCurrentDataUrl='';qrCustomizationRenderSerial++;
}
function openQrCustomization(){
  if(!qrCustomizationIsAccessible()){openQrSubscriptionModal();return;}
  void openQrCustomizationEditor();
}
async function renderQrCustomizationPreview(){
  const preview=document.querySelector('[data-qr-custom-preview]'),status=document.querySelector('[data-qr-custom-status]'),save=document.querySelector('[data-qr-custom-save]');
  if(!preview||!qrCustomizationDraft)return;
  const serial=++qrCustomizationRenderSerial;
  const heuristic=qrCustomizationValidation(qrCustomizationDraft);
  qrCustomizationLastValidation=heuristic;
  if(status){status.style.display=heuristic.valid?'none':'block';status.innerHTML=heuristic.valid?'':`<strong style="display:block;margin-bottom:4px;">QR Code non adapté</strong>${escapeHtml(heuristic.message)}`;}
  if(save)save.disabled=!heuristic.valid;
  if(!heuristic.valid){preview.innerHTML='';return;}
  preview.innerHTML=`<div style="width:min(360px,78vw);aspect-ratio:1/1;display:flex;align-items:center;justify-content:center;border:1px dashed var(--cream-line);border-radius:16px;background:var(--surface);font-size:11px;color:var(--ink-faint);">Génération de l’aperçu…</div>`;
  let host=null;
  try{
    await loadQrCustomizationLibraries();if(serial!==qrCustomizationRenderSerial)return;
    const d={...qrCustomizationDefaults(),...qrCustomizationDraft};
    host=document.createElement('div');host.style.cssText='position:absolute;left:-100000px;top:-100000px;width:360px;height:360px;overflow:hidden;pointer-events:none;';document.body.appendChild(host);
    const sm={square:{dotsType:'square',cornerSquareType:'square',cornerDotType:'square'},rounded:{dotsType:'rounded',cornerSquareType:'extra-rounded',cornerDotType:'dot'},dots:{dotsType:'dots',cornerSquareType:'extra-rounded',cornerDotType:'dot'}}[d.style]||{dotsType:'square',cornerSquareType:'square',cornerDotType:'square'};
    const qr=new QRCodeStyling({type:'canvas',width:360,height:360,data:publicRestaurantUrl(RESTAURANT.slug),margin:12,dotsOptions:{type:sm.dotsType,color:d.gradientEnabled?d.gradientStart:d.foregroundColor,gradient:d.gradientEnabled?{type:'linear',rotation:0,colorStops:[{offset:0,color:d.gradientStart},{offset:1,color:d.gradientEnd}]}:undefined},cornersSquareOptions:{type:sm.cornerSquareType,color:d.gradientEnabled?d.gradientStart:d.foregroundColor},cornersDotOptions:{type:sm.cornerDotType,color:d.gradientEnabled?d.gradientStart:d.foregroundColor},backgroundOptions:{color:'transparent'}});
    qr.append(host);await new Promise(r=>setTimeout(r,80));
    const source=host.querySelector('canvas');if(!source)throw new Error('QR indisponible');
    const canvas=document.createElement('canvas');canvas.width=420;canvas.height=420;const ctx=canvas.getContext('2d');if(!ctx)throw new Error('Canvas indisponible');
    ctx.fillStyle=d.backgroundColor;ctx.fillRect(0,0,420,420);
    ctx.drawImage(source,30,30,360,360);
    const decoded=typeof window.jsQR==='function'?window.jsQR(ctx.getImageData(0,0,420,420).data,420,420,{inversionAttempts:'attemptBoth'}):null;
    if(serial!==qrCustomizationRenderSerial){host.remove();return;}
    const scanOk=!!decoded&&decoded.data===publicRestaurantUrl(RESTAURANT.slug);
    qrCustomizationLastValidation={...heuristic,scanValid:scanOk,message:scanOk?'':('Le QR Code généré n’a pas pu être décodé correctement. Modifiez les couleurs, l’arrière-plan ou le style.')};
    const dataUrl=canvas.toDataURL('image/png');qrCustomizationCurrentDataUrl=scanOk?dataUrl:'';
    preview.innerHTML=`<img src="${scanOk?dataUrl:''}" alt="Aperçu du QR Code personnalisé" class="qr-custom-preview-image" style="display:${scanOk?'block':'none'};width:min(360px,78vw);height:auto;aspect-ratio:1/1;object-fit:contain;">`;
    if(!scanOk)preview.innerHTML=qrCustomizationLibraryMissingMessage();
    if(status){status.style.display=scanOk?'none':'block';status.innerHTML=scanOk?'':`<strong style="display:block;margin-bottom:4px;">QR Code non adapté</strong>${escapeHtml(qrCustomizationLastValidation.message)}`;}
    if(save)save.disabled=!scanOk;
  }catch(e){
    qrCustomizationLastValidation={valid:false,scanValid:false,message:e?.message||'Impossible de générer le QR Code personnalisé.'};
    if(status){status.style.display='block';status.innerHTML=`<strong style="display:block;margin-bottom:4px;">QR Code non adapté</strong>${escapeHtml(qrCustomizationLastValidation.message)}`;}
    if(save)save.disabled=true;
  }finally{if(host?.parentNode)host.remove();}
}
function qrCustomizationLibraryMissingMessage(){return `<div style="padding:18px;border:1px solid var(--cream-line);border-radius:12px;background:var(--surface);font-size:11px;color:var(--ink-soft);">Prévisualisation QR indisponible pour le moment.</div>`;}
let qrCustomizationSaveChain=Promise.resolve();
function setQrCustomizationSaveStatus(message,type){
  const status=document.querySelector('[data-qr-custom-save-status]');
  if(!status)return;
  const success=type==='success';
  const error=type==='error';
  status.style.display='block';
  status.style.color=success?'var(--forest)':(error?'var(--terracotta)':'var(--amber-ink)');
  status.style.background=success?'rgba(52,211,153,.10)':(error?'rgba(240,101,58,.10)':'rgba(232,135,30,.10)');
  status.style.border='1px solid '+(success?'rgba(52,211,153,.25)':(error?'rgba(240,101,58,.25)':'rgba(232,135,30,.25)'));
  status.innerHTML=success?'✓ '+escapeHtml(message):escapeHtml(message);
}
async function saveQrCustomization(){
  if(!qrCustomizationDraft)return;
  if(!qrCustomizationLastValidation.valid||qrCustomizationLastValidation.scanValid===false||!qrCustomizationCurrentDataUrl){toast('Le QR Code doit être adapté avant l’enregistrement.');return;}
  const value={...qrCustomizationDefaults(),...qrCustomizationDraft,enabled:true};
  const socialToSave={...((RESTAURANT.social&&typeof RESTAURANT.social==='object')?RESTAURANT.social:defaultSocial()),qrCustomization:value};
  setQrCustomizationSaveStatus('Enregistrement…','pending');
  qrCustomizationSaveChain=qrCustomizationSaveChain.catch(()=>{}).then(async()=>{
    if(!RESTAURANT.id)throw new Error('Restaurant introuvable.');
    const {data,error}=await supabaseClient
      .from('restaurants')
      .update({social:socialToSave})
      .eq('id',RESTAURANT.id)
      .select('id')
      .maybeSingle();
    if(error||!data?.id)throw error||new Error('Aucune ligne confirmée après enregistrement.');
    RESTAURANT.social=socialToSave;
    setQrCustomizationSaveStatus('Enregistrement réussi.','success');
    void renderSavedCustomizedQr();
    return true;
  });
  try{
    await qrCustomizationSaveChain;
  }catch(e){
    console.error('TerangaResto — personnalisation QR:',e);
    setQrCustomizationSaveStatus('La personnalisation n’a pas pu être enregistrée.','error');
    toast('La personnalisation n’a pas pu être enregistrée.');
  }
}
async function renderSavedCustomizedQr(){
  const d=getSavedQrCustomization(),url=publicRestaurantUrl(RESTAURANT.slug),standard=`https://api.qrserver.com/v1/create-qr-code/?size=360x360&margin=8&data=${encodeURIComponent(url)}`;
  const img=document.querySelector('[data-main-qr-preview]'),download=document.querySelector('[data-main-qr-download]');
  if(!d.enabled){qrCustomizationCurrentDataUrl='';if(img)img.src=standard;if(download){download.href=standard;download.target='_blank';download.removeAttribute('download');}return;}
  try{
    await loadQrCustomizationLibraries();
    const host=document.createElement('div');host.style.cssText='position:absolute;left:-100000px;top:-100000px;width:360px;height:360px;overflow:hidden;';document.body.appendChild(host);
    const sm={square:{dotsType:'square',cornerSquareType:'square',cornerDotType:'square'},rounded:{dotsType:'rounded',cornerSquareType:'extra-rounded',cornerDotType:'dot'},dots:{dotsType:'dots',cornerSquareType:'extra-rounded',cornerDotType:'dot'}}[d.style]||{dotsType:'square',cornerSquareType:'square',cornerDotType:'square'};
    const qr=new QRCodeStyling({type:'canvas',width:360,height:360,data:url,margin:12,dotsOptions:{type:sm.dotsType,color:d.gradientEnabled?d.gradientStart:d.foregroundColor,gradient:d.gradientEnabled?{type:'linear',rotation:0,colorStops:[{offset:0,color:d.gradientStart},{offset:1,color:d.gradientEnd}]}:undefined},cornersSquareOptions:{type:sm.cornerSquareType,color:d.gradientEnabled?d.gradientStart:d.foregroundColor},cornersDotOptions:{type:sm.cornerDotType,color:d.gradientEnabled?d.gradientStart:d.foregroundColor},backgroundOptions:{color:'transparent'}});
    qr.append(host);await new Promise(r=>setTimeout(r,80));const source=host.querySelector('canvas');if(!source)throw new Error('QR indisponible');
    const canvas=document.createElement('canvas');canvas.width=420;canvas.height=420;const ctx=canvas.getContext('2d');if(!ctx)throw new Error('Canvas indisponible');
    ctx.fillStyle=d.backgroundColor;ctx.fillRect(0,0,420,420);
    ctx.drawImage(source,30,30,360,360);
    const decoded=typeof window.jsQR==='function'?window.jsQR(ctx.getImageData(0,0,420,420).data,420,420,{inversionAttempts:'attemptBoth'}):null;
    host.remove();if(!decoded||decoded.data!==url)throw new Error('QR personnalisé non décodable');
    const dataUrl=canvas.toDataURL('image/png');qrCustomizationCurrentDataUrl=dataUrl;if(img)img.src=dataUrl;
    if(download){download.href=dataUrl;download.download='QR-code-'+slugify(RESTAURANT.name||'restaurant')+'.png';download.target='_blank';}
  }catch(e){qrCustomizationCurrentDataUrl='';}
}
function printQrCode(){
  const d=getSavedQrCustomization();if(!d.enabled){window.print();return;}
  const img=document.querySelector('[data-main-qr-preview]');if(!img?.src){window.print();return;}
  const w=window.open('','_blank','width=560,height=680');if(!w){window.print();return;}
  w.document.write(`<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>QR Code</title><style>body{margin:0;font-family:Arial,sans-serif;display:flex;align-items:center;justify-content:center;min-height:100vh;text-align:center}div{display:flex;flex-direction:column;align-items:center;gap:18px}img{width:420px;height:420px;object-fit:contain;max-width:90vw}h1{font-size:22px}</style></head><body><div><h1>${escapeHtml(RESTO_NAME)}</h1><img src="${img.src}" alt="QR Code ${escapeAttr(RESTO_NAME)}"></div><script>window.onload=function(){window.print();};<\/script></body></html>`);w.document.close();
}
function dashQrcode(){
  const url = publicRestaurantUrl(RESTAURANT.slug);
  const qrImgUrl = `https://api.qrserver.com/v1/create-qr-code/?size=360x360&margin=8&data=${encodeURIComponent(url)}`;
  const saved=getSavedQrCustomization();
  return `
  <h1 class="font-display" style="font-size:22px;margin-bottom:4px;">Votre QR Code</h1>
  <p style="font-size:13px;color:var(--ink-soft);margin-bottom:18px;">Le QR Code de <span class="resto-name">${escapeHtml(RESTO_NAME)}</span> pointe vers votre site public — prêt à imprimer. (Généré via l'API publique api.qrserver.com, à partir de votre vrai lien ci-dessous — pas une image décorative.)</p>
  <div class="card text-center" style="padding:32px;max-width:340px;">
    <div style="display:inline-block;border:1px solid var(--cream-line);border-radius:16px;padding:14px;background:var(--surface);"><img data-main-qr-preview src="${qrImgUrl}" width="240" height="240" alt="QR Code ${escapeAttr(RESTO_NAME)}" style="display:block;width:min(240px,68vw);height:auto;aspect-ratio:1/1;"></div>
    <p class="font-display resto-name" style="font-size:16px;margin-top:14px;">${escapeHtml(RESTO_NAME)}</p>
    <p class="font-tabular" style="font-size:11.5px;color:var(--ink-soft);margin-top:2px;overflow-wrap:anywhere;">${url}</p>
    <p style="font-size:11px;color:var(--ink-faint);margin-top:2px;">Scannez pour voir le menu et commander</p>
    ${saved.enabled?`<p style="font-size:11px;color:var(--forest);margin-top:8px;">Votre QR Code personnalisé est actif.</p>`:''}
    ${!RESTAURANT.isPublished ? `<p style="font-size:11px;color:var(--terracotta);margin-top:8px;">Votre site est encore en brouillon — publiez-le dans Paramètres avant de diffuser ce QR Code.</p>` : ''}
  </div>
  <div class="flex gap-2" style="margin-top:16px;flex-wrap:wrap;">
    <a class="btn btn-secondary" data-main-qr-download href="${qrImgUrl}" target="_blank" rel="noreferrer">${ic('download',15)} Télécharger</a>
    <button class="btn btn-outline" onclick="printQrCode()">${ic('printer',15)} Imprimer</button>
    <button class="btn btn-outline" onclick="shareQr()">${ic('share',15)} Partager</button>
    <button class="btn btn-outline" onclick="copyPublicSiteLink()">${ic('copy',15)} Copier le lien</button>
    <button class="btn btn-ghost" onclick="setView('storefront')">${ic('externalLink',14)} Voir mon site</button>
  </div>
  <div style="margin-top:14px;"><button class="btn btn-outline" onclick="openQrCustomization()">${ic('sliders',15)} PERSONNALISATION MON QR CODE</button></div>`;
}
function shareQr(){
  const publicUrl = publicRestaurantUrl(RESTAURANT.slug);
  if(navigator.share){
    navigator.share({title:RESTO_NAME, text:'Découvrez le menu de '+RESTO_NAME, url:publicUrl}).catch(()=>{});
  } else {
    copyPublicSiteLink();
  }
}
/* drawQr() a été retiré : il dessinait un motif décoratif aléatoire
   (pas un vrai QR Code scannable). Remplacé par une vraie image QR
   générée via l'API publique api.qrserver.com dans dashQrcode(),
   qui encode le vrai lien du site public. */
