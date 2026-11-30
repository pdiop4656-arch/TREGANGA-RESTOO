/* TerangaResto — 12-personnel-parametres (niveau gestionnaire). Extrait de index.html (a816971), ordre d'origine conservé. */

/* ---------------- STAFF / PERSONNEL ---------------- */
const STAFF_ROLES = ['Administrateur','Caissier','Cuisine','Gestionnaire'];
const STAFF_ROLE_DESC = {
  'Administrateur':'Accès complet à toutes les sections.',
  'Caissier':'Accès à la caisse et aux commandes.',
  'Cuisine':'Accès aux commandes et à leur préparation.',
  'Gestionnaire':'Accès aux produits, à l\'inventaire, aux catégories et aux analyses.',
};
const SECTION_LABELS_MAP = Object.fromEntries(NAV_ITEMS.map(([k,,l])=>[k,l]));
let staffState = JSON.parse(JSON.stringify(DEMO_STAFF));
let inviteRole = 'Caissier';
let invitePermissions = null; // null = suivre les permissions par défaut du rôle
let editingStaffIndex = null;

function genInviteCode(){
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = 'TR-';
  for(let i=0;i<6;i++) code += chars[Math.floor(Math.random()*chars.length)];
  return code;
}

function dashStaff(){
  if(!isPremiumActive()){
    return `
    
    <h1 class="font-display" style="font-size:22px;margin-bottom:4px;">Personnel</h1>
    <p style="font-size:13px;color:var(--ink-soft);margin-bottom:18px;">Invitez des membres de votre équipe et définissez leurs permissions.</p>
    <div class="card" style="padding:28px;max-width:560px;display:flex;align-items:flex-start;gap:14px;">
      ${icBadge('lock',{size:42,bg:'rgba(232,135,30,.12)',color:'var(--amber-deep)'})}
      <div>
        <p style="font-size:14px;font-weight:600;margin-bottom:4px;">La gestion du personnel fait partie du plan Premium</p>
        <p style="font-size:13px;color:var(--ink-soft);margin-bottom:14px;">Passez au plan Premium pour inviter des administrateurs, caissiers, cuisine ou gestionnaires.</p>
        <button class="btn btn-secondary btn-sm" onclick="goUpgrade()">Passer au plan Premium</button>
      </div>
    </div>`;
  }
  const active = staffState.filter(s=>s.status==='Actif');
  const pending = staffState.filter(s=>s.status==='En attente');
  invitePermissions = invitePermissions || ROLE_SECTIONS[inviteRole];

  return `
  
  <h1 class="font-display" style="font-size:22px;margin-bottom:4px;">Personnel</h1>
  <p style="font-size:13px;color:var(--ink-soft);margin-bottom:6px;">Invitez des membres de votre équipe et définissez précisément ce qu'ils peuvent voir.</p>
  <div class="card" style="padding:16px;max-width:680px;margin-bottom:20px;">
    <p style="font-size:13px;font-weight:600;margin-bottom:10px;">${ic('plus',14)} Inviter une personne</p>
    <div class="grid" style="grid-template-columns:1fr 1fr;gap:10px;margin-bottom:12px;">
      <input class="field-input" id="staffEmail" type="email" inputmode="email" autocomplete="email" autocapitalize="none" spellcheck="false" placeholder="email@exemple.com">
      <select class="field-input" id="staffRole" onchange="inviteRole=this.value;invitePermissions=ROLE_SECTIONS[this.value];renderDashSection('staff');">
        ${STAFF_ROLES.map(r=>`<option ${inviteRole===r?'selected':''}>${r}</option>`).join('')}
      </select>
    </div>
    <p style="font-size:11px;color:var(--ink-faint);margin-bottom:10px;">${STAFF_ROLE_DESC[inviteRole]}</p>
    <p style="font-size:12px;font-weight:600;margin-bottom:8px;">Accès autorisés</p>
    <div class="grid" style="grid-template-columns:repeat(3,1fr);gap:7px;margin-bottom:14px;">
      ${NAV_ITEMS.map(([key,,label])=>`<label class="flex items-center gap-2" style="font-size:12px;cursor:pointer;">
        <input type="checkbox" ${invitePermissions.includes(key)?'checked':''} onchange="toggleInvitePermission('${key}',this.checked)"> ${label}
      </label>`).join('')}
    </div>
    <button class="btn btn-secondary" onclick="inviteStaff()">${ic('send',15)} Envoyer l'invitation</button>
  </div>

  <p style="font-size:12px;font-weight:700;text-transform:uppercase;letter-spacing:.03em;color:var(--ink-faint);margin-bottom:10px;">Membres (${active.length})</p>
  <div class="card" style="max-width:680px;margin-bottom:22px;" id="staffActiveList">${staffActiveListHtml()}</div>

  <p style="font-size:12px;font-weight:700;text-transform:uppercase;letter-spacing:.03em;color:var(--ink-faint);margin-bottom:10px;">Invitations en attente (${pending.length})</p>
  <div class="card" style="max-width:680px;" id="staffPendingList">${staffPendingListHtml()}</div>
  <div id="staffEditModal"></div>`;
}

function toggleInvitePermission(key, checked){
  invitePermissions = invitePermissions.slice();
  if(checked && !invitePermissions.includes(key)) invitePermissions.push(key);
  if(!checked) invitePermissions = invitePermissions.filter(k=>k!==key);
}

function staffActiveListHtml(){
  const active = staffState.filter(s=>s.status==='Actif');
  if(active.length===0) return `<div class="empty-state">${ic('userGroup',22,{stroke:'var(--amber-deep)'})}<p style="margin-top:8px;font-size:13px;color:var(--ink-soft);">Aucun membre actif.</p></div>`;
  return active.map((s)=>{
    const i = staffState.indexOf(s);
    const perms = s.permissions || ROLE_SECTIONS[s.role] || [];
    return `<div style="padding:12px 16px;border-top:1px solid var(--cream-line);">
      <div class="flex items-center gap-3">
        <div style="flex:1;min-width:0;">
          <p style="font-size:13.5px;font-weight:500;">${escapeHtml(s.name)}</p>
          <p style="font-size:11.5px;color:var(--ink-faint);">${escapeHtml(s.email)} · ${escapeHtml(s.role)}</p>
        </div>
        <span class="pill pill-forest">Actif</span>
        <button class="btn btn-outline btn-sm" onclick="openStaffEdit(${i})">${ic('pencil',13)} Modifier</button>
        <button class="btn btn-outline btn-sm" onclick="deactivateStaff(${i})" style="color:var(--terracotta);border-color:rgba(193,68,14,.25);">${ic('x',13)} Désactiver</button>
      </div>
      <p style="font-size:10.5px;color:var(--ink-faint);margin-top:6px;">${perms.length} section${perms.length>1?'s':''} autorisée${perms.length>1?'s':''} : ${perms.map(k=>SECTION_LABELS_MAP[k]).join(', ')||'aucune'}</p>
    </div>`;
  }).join('');
}
function staffPendingListHtml(){
  const pending = staffState.filter(s=>s.status==='En attente');
  if(pending.length===0) return `<div class="empty-state">${ic('send',22,{stroke:'var(--amber-deep)'})}<p style="margin-top:8px;font-size:13px;color:var(--ink-soft);">Aucune invitation en attente.</p></div>`;
  return pending.map((s)=>{
    const i = staffState.indexOf(s);
    return `<div class="flex items-center gap-3" style="padding:12px 16px;border-top:1px solid var(--cream-line);">
      <div style="flex:1;min-width:0;">
        <p style="font-size:13.5px;font-weight:500;">${escapeHtml(s.name)}</p>
        <p style="font-size:11.5px;color:var(--ink-faint);">${escapeHtml(s.email)} · ${escapeHtml(s.role)} · Code ${escapeHtml(s.code)}</p>
      </div>
      <span class="pill pill-amber">Invitation envoyée</span>
      <button class="btn btn-outline btn-sm" onclick="resendInvite(${i})">${ic('send',13)} Renvoyer</button>
      <button class="btn btn-outline btn-sm" onclick="cancelInvite(${i})" style="color:var(--terracotta);border-color:rgba(193,68,14,.25);">${ic('trash',13)}</button>
    </div>`;
  }).join('');
}

function refreshStaffLists(){
  const a = document.getElementById('staffActiveList'); if(a) a.innerHTML = staffActiveListHtml();
  const p = document.getElementById('staffPendingList'); if(p) p.innerHTML = staffPendingListHtml();
  hydrateIcons();
}

async function inviteStaff(){
  const email = document.getElementById('staffEmail').value.trim().toLowerCase();
  if(!email){ toast('Entrez un e-mail.'); return; }
  if(!/^\S+@\S+\.\S+$/.test(email)){ toast('Adresse e-mail invalide.'); return; }
  if(staffState.some(s=>s.email.toLowerCase()===email.toLowerCase())){
    toast('Cette adresse a déjà été invitée à ce restaurant.');
    return;
  }
  const defaults = ROLE_SECTIONS[inviteRole] || [];
  const isCustomized = invitePermissions.length !== defaults.length
    || invitePermissions.slice().sort().join(',') !== defaults.slice().sort().join(',');
  const s = {
    name: email.split('@')[0].replace(/[._]/g,' ').replace(/\b\w/g,c=>c.toUpperCase()),
    email, role: inviteRole, status:'En attente', code: genInviteCode(),
    permissions: isCustomized ? invitePermissions.slice() : null,
    createdAt: Date.now(),
    expiresAt: Date.now() + 7*24*60*60*1000,
  };

  // On crée d'abord la ligne réelle dans Supabase : le code d'invitation
  // existe ainsi avant tout envoi d'e-mail et reste vérifiable côté serveur.
  await persistStaffInsert(s);
  if(!s.id){ toast('L’invitation n’a pas pu être enregistrée.'); return; }

  const {error: inviteEmailError} = await supabaseClient.auth.signInWithOtp({
    email,
    options: { shouldCreateUser: true, data: { invitation_code: s.code, invitation_role: s.role, restaurant_name: RESTO_NAME } }
  });
  if(inviteEmailError){
    staffState.push(s);
    refreshStaffLists();
    renderDashSection('staff');
    toast('Invitation créée, mais l’e-mail n’a pas pu être envoyé. Vous pouvez la renvoyer.');
    return;
  }

  staffState.push(s);
  document.getElementById('staffEmail').value = '';
  refreshStaffLists();
  renderDashSection('staff');
  toast(`Invitation envoyée à ${email}. Le code d’invitation est ${s.code}.`);
}

async function resendInvite(i){
  const s=staffState[i];
  if(!s) return;
  const {error} = await supabaseClient.auth.signInWithOtp({
    email: s.email,
    options: { shouldCreateUser: true, data: { invitation_code: s.code, invitation_role: s.role, restaurant_name: RESTO_NAME } }
  });
  if(error){
    toast(supabaseErrorFr(error,'Impossible de renvoyer l’e-mail d’invitation.'));
    return;
  }
  s.expiresAt = Date.now() + 7*24*60*60*1000;
  toast(`Invitation renvoyée à ${s.email}.`);
  await persistStaffUpdate(s);
}

async function cancelInvite(i){
  if(!confirm(`Annuler l'invitation de ${staffState[i].email} ?`)) return;
  const id = staffState[i].id;
  staffState.splice(i,1);
  refreshStaffLists();
  await deleteStaffRow(id);
}
async function deactivateStaff(i){
  if(!confirm(`Désactiver l'accès de ${staffState[i].name} à ce restaurant ?`)) return;
  staffState[i].status = 'En attente';
  staffState[i].code = genInviteCode();
  staffState[i].expiresAt = Date.now() + 7*24*60*60*1000;
  refreshStaffLists();
  toast(`${staffState[i].name} n'a plus accès à ${RESTO_NAME}. Son compte TerangaResto reste actif.`);
  await persistStaffUpdate(staffState[i]);
}

function openStaffEdit(i){
  editingStaffIndex = i;
  const s = staffState[i];
  const perms = s.permissions || ROLE_SECTIONS[s.role] || [];
  document.getElementById('staffEditModal').innerHTML = `
  <div style="position:fixed;inset:0;z-index:110;display:flex;align-items:center;justify-content:center;padding:16px;">
    <div style="position:absolute;inset:0;background:rgba(43,24,16,.4);" onclick="closeStaffEdit()"></div>
    <div class="card" style="position:relative;width:100%;max-width:440px;max-height:85vh;overflow-y:auto;">
      <div class="flex items-center justify-between" style="padding:16px 20px;border-bottom:1px solid var(--cream-line);">
        <h2 class="font-display" style="font-size:16px;">${escapeHtml(s.name)}</h2>
        <button onclick="closeStaffEdit()">${ic('x',17)}</button>
      </div>
      <div style="padding:16px 20px;">
        <label class="field-label">Rôle</label>
        <select class="field-input" id="editStaffRole" style="margin-bottom:14px;" onchange="staffState[${i}].role=this.value;staffState[${i}].permissions=null;openStaffEdit(${i});">
          ${STAFF_ROLES.map(r=>`<option ${s.role===r?'selected':''}>${r}</option>`).join('')}
        </select>
        <p style="font-size:12px;font-weight:600;margin-bottom:8px;">Accès autorisés</p>
        <div class="grid" style="grid-template-columns:1fr 1fr;gap:7px;">
          ${NAV_ITEMS.map(([key,,label])=>`<label class="flex items-center gap-2" style="font-size:12px;cursor:pointer;">
            <input type="checkbox" ${perms.includes(key)?'checked':''} onchange="editStaffPermission(${i},'${key}',this.checked)"> ${label}
          </label>`).join('')}
        </div>
      </div>
      <div class="flex gap-3" style="padding:16px 20px;border-top:1px solid var(--cream-line);">
        <button class="btn btn-outline" style="flex:1;" onclick="closeStaffEdit()">Fermer</button>
        <button class="btn btn-secondary" style="flex:1;" onclick="saveStaffEdit(${i})">${ic('save',15)} Enregistrer</button>
      </div>
    </div>
  </div>`;
  hydrateIcons();
}
function editStaffPermission(i,key,checked){
  const s = staffState[i];
  let perms = s.permissions || ROLE_SECTIONS[s.role].slice();
  perms = checked ? [...new Set([...perms,key])] : perms.filter(k=>k!==key);
  s.permissions = perms;
}
function saveStaffEdit(i){
  closeStaffEdit();
  refreshStaffLists();
  toast(`Permissions de ${staffState[i].name} mises à jour.`);
  persistStaffUpdate(staffState[i]);
}
function closeStaffEdit(){ editingStaffIndex=null; document.getElementById('staffEditModal').innerHTML=''; }

/* ---------------- BIBLIOTHÈQUE (médias : logo, couverture, photos produits) ---------------- */
let libraryTab = 'all';
function dashLibrary(){
  return `
  <div class="lib-header">
    <div>
      <h1 class="font-display" style="font-size:22px;">Plats prédéfinis</h1>
      <p style="font-size:13px;color:var(--ink-soft);margin-top:2px;">Logo, couverture et photos produits de <span class="resto-name">${escapeHtml(RESTO_NAME)}</span>.</p>
    </div>
    <button class="btn btn-secondary btn-sm lib-add-btn" onclick="toast('Sélecteur de fichiers (démo)')">${ic('upload',14)}<span>Ajouter des images</span></button>
  </div>
  <div class="flex gap-2" style="margin:14px 0 16px;">
    ${[['all','Tout'],['brand','Logo & couverture'],['products','Produits']].map(([key,label])=>
      `<button class="btn ${libraryTab===key?'btn-primary':'btn-outline'} btn-sm" onclick="libraryTab='${key}';renderDashSection('library');">${label}</button>`).join('')}
  </div>
  <div class="lib-grid">${libraryCardsHtml()}</div>`;
}

function libCardShell({imageHtml, name, meta, actions}){
  return `<div class="lib-card">
    <div class="lib-thumb">${imageHtml}</div>
    <div class="lib-card-body">
      <p class="lib-card-name">${name}</p>
      <p class="lib-card-meta">${meta}</p>
      <div class="lib-card-actions">${actions}</div>
    </div>
  </div>`;
}

function libraryCardsHtml(){
  const cards = [];

  if(libraryTab!=='products'){
    cards.push(libCardShell({
      imageHtml: RESTAURANT.logoDataUrl ? `<img src="${escapeAttr(safeImageSrc(RESTAURANT.logoDataUrl))}" style="width:100%;height:100%;object-fit:cover;">` : `<span class="lib-empty">${ic('image',22,{stroke:'var(--ink-faint)'})}</span>`,
      name:'Logo', meta: RESTAURANT.logoDataUrl ? 'Image active' : 'Aucune image',
      actions: RESTAURANT.logoDataUrl
        ? `<button onclick="pickLogo()">${ic('pencil',13)}</button><button onclick="RESTAURANT.logoDataUrl=null;renderDashSection('library');renderSidebarLogo();toast('Logo supprimé')" style="color:var(--terracotta);">${ic('trash',13)}</button>`
        : `<button onclick="pickLogo()" style="color:var(--amber-ink);">${ic('upload',13)}</button>`,
    }));
    cards.push(libCardShell({
      imageHtml: RESTAURANT.coverDataUrl ? `<img src="${escapeAttr(safeImageSrc(RESTAURANT.coverDataUrl))}" alt="" style="width:100%;height:100%;object-fit:cover;">` : `<span class="lib-empty">${ic('image',22,{stroke:'var(--ink-faint)'})}</span>`,
      name:'Couverture', meta: RESTAURANT.coverDataUrl ? 'Image active' : 'Aucune image',
      actions: RESTAURANT.coverDataUrl
        ? `<button onclick="pickCover()">${ic('pencil',13)}</button><button onclick="RESTAURANT.coverDataUrl=null;renderDashSection('library');toast('Couverture supprimée')" style="color:var(--terracotta);">${ic('trash',13)}</button>`
        : `<button onclick="pickCover()" style="color:var(--amber-ink);">${ic('upload',13)}</button>`,
    }));
  }

  if(libraryTab!=='brand'){
    PRODUCTS.forEach(p=>{
      cards.push(libCardShell({
        imageHtml: p.photo ? `<img ${trImageVignetteAttrs(p.photo)} style="width:100%;height:100%;object-fit:cover;">` : `<span style="color:var(--amber-ink);">${ic(CAT_ICON[p.cat]||'utensils',24)}</span>`,
        name: p.name, meta: (p.photo?'Photo produit':'Aucune image') + ' — ' + (catsState[p.cat]||''),
        actions: `<button onclick="setDashSection('products');openProductForm('${p.id}')">${ic('pencil',13)}</button>`,
      }));
    });
  }

  if(cards.length===0) return `<div class="empty-state">${ic('plus',24,{stroke:'var(--amber-deep)'})}<p style="margin-top:8px;font-size:13px;color:var(--ink-soft);">Aucun plat prédéfini dans cette catégorie.</p></div>`;
  return cards.join('');
}

/* ---------------- PARAMÈTRES — entièrement branchés sur RESTAURANT ---------------- */
let settingsTab = 'Général';

/* ---------------- CARTES RÉSEAUX SOCIAUX (état clair, vrais logos) ---------------- */
let socialEditingKey = null;
let socialDraft = '';

function terangaCountryByCode(code){
  return TERANGA_PHONE_COUNTRIES.find(c=>c.code===String(code||'')) || TERANGA_PHONE_COUNTRIES[0];
}
function composeTerangaPhone(code,local){
  const country=terangaCountryByCode(code);
  let digits=String(local||'').replace(/\D/g,'');
  const cc=country.code.slice(1);
  if(digits===cc) digits='';
  else if(digits.startsWith(cc) && digits.length>cc.length) digits=digits.slice(cc.length);
  return digits ? country.code+digits : '';
}
function terangaPhoneDisplay(value){
  const parsed=parseTerangaPhone(value);
  return parsed.local ? `${parsed.country.code} ${parsed.local}` : '';
}
function toggleTerangaCountryMenu(target,event){
  if(event?.stopPropagation) event.stopPropagation();
  const menu=document.getElementById(target+'Menu');
  if(!menu) return;
  const willOpen=menu.classList.contains('hidden');
  closeTerangaCountryMenus(menu.id);
  const button=document.getElementById(target+'Button');
  if(willOpen){
    menu.classList.remove('hidden');
    if(button) button.setAttribute('aria-expanded','true');
  }else if(button){
    button.setAttribute('aria-expanded','false');
  }
}
function selectTerangaCountry(target,code){
  const country=terangaCountryByCode(code);
  const hidden=document.getElementById(target+'Country');
  const input=document.getElementById(target+'Local');
  let local=String(input?.value||'').replace(/\D/g,'');
  const cc=country.code.slice(1);
  if(local===cc) local='';
  if(hidden) hidden.value=country.code;
  if(input) input.value=local;
  const button=document.getElementById(target+'Button');
  if(button){
    button.innerHTML=`<span aria-hidden="true">${country.flag}</span><span>${country.code}</span><span aria-hidden="true">▼</span>`;
    button.setAttribute('aria-expanded','false');
  }
  closeTerangaCountryMenus();
  if(target==='socialWhatsapp') socialDraft=composeTerangaPhone(country.code,local);
}
function onTerangaLocalPhoneInput(target,input){
  if(!input) return;
  const countryCode=document.getElementById(target+'Country')?.value || '+221';
  const cc=countryCode.slice(1);
  let digits=input.value.replace(/\D/g,'');
  if(digits.startsWith(cc) && digits.length>cc.length) digits=digits.slice(cc.length);
  input.value=digits;
  if(target==='socialWhatsapp') socialDraft=composeTerangaPhone(countryCode,digits);
}
function countryPickerHtml(target,value,placeholder='Numéro'){
  const parsed=parseTerangaPhone(value);
  const country=parsed.country;
  return `<div class="tr-phone-control">
    <div class="tr-country-picker">
      <input type="hidden" id="${target}Country" value="${country.code}">
      <button type="button" class="tr-country-button" id="${target}Button" onclick="toggleTerangaCountryMenu('${target}',event)" aria-haspopup="listbox" aria-expanded="false">
        <span aria-hidden="true">${country.flag}</span><span>${country.code}</span><span aria-hidden="true">▼</span>
      </button>
      <div id="${target}Menu" class="tr-country-menu hidden" role="listbox">
        ${TERANGA_PHONE_COUNTRIES.map(c=>`<button type="button" class="tr-country-option ${c.code===country.code?'is-active':''}" role="option" aria-selected="${c.code===country.code}" onclick="selectTerangaCountry('${target}','${c.code}')">
          <span aria-hidden="true">${c.flag}</span><span class="tr-country-name">${escapeHtml(c.name)}</span><span class="tr-country-code">${c.code}</span>
        </button>`).join('')}
      </div>
    </div>
    <input class="field-input tr-local-phone-input" id="${target}Local" inputmode="tel" autocomplete="tel" placeholder="${escapeAttr(placeholder)}" value="${escapeAttr(parsed.local)}" oninput="onTerangaLocalPhoneInput('${target}',this)">
  </div>`;
}
if(!window.__terangaCountryMenuBound){
  window.__terangaCountryMenuBound=true;
  document.addEventListener('click',()=>closeTerangaCountryMenus());
}

function socialCardHtml(key,label,fieldLabel,placeholder){
  const net = RESTAURANT.social[key];
  const configured = net.value.trim().length > 0;
  const editing = socialEditingKey === key;

  return `<div class="card social-card">
    <div class="social-card-top">
      ${socialLogo(key,38)}
      <div class="social-card-info">
        <p class="social-card-name">${label}</p>
        ${!editing ? `<p class="social-card-status ${configured?'is-on':''}">${configured ? (net.enabled?'Connecté':'Configuré · masqué') : 'Non configuré'}</p>` : ''}
      </div>
      ${configured && !editing ? `<div class="toggle ${net.enabled?'on':''}" onclick="toggleSocialEnabled('${key}')" title="Afficher sur mon site"><div class="dot"></div></div>` : ''}
    </div>

    ${!editing && configured ? `
      <div class="social-card-value">
        <span class="social-card-value-label">${fieldLabel}</span>
        <span class="social-card-value-text">${key==='whatsapp' ? formatWhatsappDisplay(net.value) : net.value}</span>
      </div>
      <div class="social-card-actions">
        <button class="btn btn-outline btn-sm" onclick="openSocialEdit('${key}')">${ic('pencil',13)} Modifier</button>
        <button class="btn btn-outline btn-sm" style="color:var(--terracotta);border-color:rgba(193,68,14,.25);" onclick="removeSocial('${key}')">${ic('trash',13)} Retirer</button>
      </div>
    ` : ''}

    ${!editing && !configured ? `
      <button class="btn btn-secondary btn-sm" style="margin-top:10px;" onclick="openSocialEdit('${key}')">${ic('plus',13)} Ajouter</button>
    ` : ''}

    ${editing ? `
      <div class="social-card-form">
        <label class="field-label" style="font-size:11px;">${fieldLabel}</label>
        ${key==='whatsapp'
          ? countryPickerHtml('socialWhatsapp',socialDraft,placeholder)
          : `<input class="field-input" id="socialDraftInput" placeholder="${placeholder}" value="${socialDraft}" type="text" oninput="onSocialDraftInput('${key}', this)">`}
        <div class="flex gap-2" style="margin-top:10px;">
          <button class="btn btn-outline btn-sm" style="flex:1;" onclick="closeSocialEdit()">Annuler</button>
          <button class="btn btn-secondary btn-sm" style="flex:1;" onclick="saveSocialEdit('${key}')">${ic('save',13)} Enregistrer</button>
        </div>
      </div>
    ` : ''}
  </div>`;
}

function formatWhatsappDisplay(value){
  return terangaPhoneDisplay(value);
}
function onSocialDraftInput(key, el){
  if(key==='whatsapp'){
    const digitsOnly = el.value.replace(/\D/g,'');
    el.value = digitsOnly;
    socialDraft = digitsOnly;
  } else {
    socialDraft = el.value;
  }
}
function openSocialEdit(key){
  socialEditingKey = key;
  socialDraft = RESTAURANT.social[key].value;
  refreshSocialCards();
  setTimeout(()=>document.getElementById('socialDraftInput')?.focus(), 0);
}
function closeSocialEdit(){
  socialEditingKey = null;
  socialDraft = '';
  refreshSocialCards();
}
async function saveSocialEdit(key){
  let nextValue=socialDraft.trim();
  if(key==='whatsapp'){
    const country=document.getElementById('socialWhatsappCountry')?.value || '+221';
    const local=document.getElementById('socialWhatsappLocal')?.value || '';
    nextValue=composeTerangaPhone(country,local);
  }
  if(!nextValue){ toast('Ce champ ne peut pas être vide.'); return; }
  RESTAURANT.social[key].value = nextValue;
  RESTAURANT.social[key].enabled = true;
  socialEditingKey = null;
  socialDraft = '';
  refreshSocialCards();
  if(state.view==='storefront') renderStorefrontHero();
  await persistRestaurant();
  toast('Réseau enregistré — visible sur votre site public.');
}
async function toggleSocialEnabled(key){
  RESTAURANT.social[key].enabled = !RESTAURANT.social[key].enabled;
  refreshSocialCards();
  if(state.view==='storefront') renderStorefrontHero();
  await persistRestaurant();
}
async function removeSocial(key){
  if(!confirm('Retirer ce réseau ? Ses informations seront supprimées (différent de le masquer).')) return;
  RESTAURANT.social[key] = {enabled:false, value:''};
  refreshSocialCards();
  if(state.view==='storefront') renderStorefrontHero();
  await persistRestaurant();
  toast('Réseau retiré.');
}
function refreshSocialCards(){
  if(document.getElementById('socialCards')) renderDashSection('settings');
}

/* Bouton "Retour à l'accueil" — identique partout où il apparaît,
   uniquement visible sur téléphone/tablette (voir .mobile-tablet-only).
   Centralisé ici pour que Paramètres et toutes ses sous-sections
   (Inventaire, Caisse, Analyses, Comptabilité, Catégories, Variantes,
   Paiements, Personnel, Abonnement) utilisent EXACTEMENT le même
   système de navigation, comme demandé — plutôt que de répéter le même
   balisage neuf fois avec un risque d'incohérence. */
function backToHomeBtnHtml(){
  return `<button class="mobile-tablet-only" onclick="setDashSection('overview')" style="align-items:center;gap:6px;font-size:13px;font-weight:600;color:var(--ink-soft);margin-bottom:14px;padding:6px 2px;border:none;background:none;">${ic('arrowLeft',15)} Retour à l'accueil</button>`;
}
function dashSettings(){
  return `
  
  <div class="flex items-center justify-between" style="margin-bottom:16px;flex-wrap:wrap;gap:8px;">
    <div><h1 class="font-display" style="font-size:22px;">Paramètres</h1><p style="font-size:13px;color:var(--ink-soft);">Toute modification, une fois enregistrée, apparaît sur votre site public.</p></div>
    <a href="#" onclick="setDashSection('abonnement');return false;" style="font-size:13px;color:var(--amber-ink);font-weight:600;">Gérer mon abonnement</a>
  </div>
  ${restaurantSettingsSwitcherHtml()}
  <div class="flex gap-2 overflow-x-auto" style="margin-bottom:16px;">
    ${['Général','Horaires & IA','Livraison','Réseaux & carte','Domaine'].map(t=>`<button class="btn ${settingsTab===t?'btn-primary':'btn-outline'} btn-sm" onclick="settingsTab='${t}';renderDashSection('settings');">${t}</button>`).join('')}
  </div>
  <div class="card" style="padding:22px;max-width:640px;" id="settingsBody">${settingsBodyHtml()}</div>
  <div style="display:flex;align-items:center;gap:12px;flex-wrap:wrap;margin-top:18px;"><button id="settingsSaveBtn" class="btn btn-secondary btn-lg" onclick="saveSettings()">${ic('save',16)} Enregistrer</button><span id="settingsSaveStatus" aria-live="polite" style="font-size:12px;color:var(--ink-soft);"></span></div>`;
}

function settingsBodyHtml(){
  if(settingsTab==='Général') return `
    <div class="card" style="padding:14px 16px;margin-bottom:16px;">
      <div class="flex items-center justify-between" style="margin-bottom:${RESTAURANT.isPublished?'0':'12px'};">
        <div style="display:flex;align-items:center;gap:10px;">
          ${ic(RESTAURANT.isPublished?'globe':'lock',18,{stroke: RESTAURANT.isPublished?'var(--forest)':'var(--amber-deep)'})}
          <div>
            <p style="font-size:13.5px;font-weight:600;">${RESTAURANT.isPublished?'Site publié':'Site en brouillon'}</p>
            <p style="font-size:11px;color:var(--ink-faint);">${RESTAURANT.isPublished?'Visible par vos clients.':'Invisible pour vos clients tant que non publié.'}</p>
          </div>
        </div>
        <button class="btn ${RESTAURANT.isPublished?'btn-outline':'btn-secondary'} btn-sm" onclick="togglePublish()">${RESTAURANT.isPublished?'Dépublier':'Publier'}</button>
      </div>
      ${RESTAURANT.isPublished?`<div style="border-top:1px solid var(--cream-line);margin-top:12px;padding-top:12px;display:flex;align-items:center;gap:10px;">
        ${ic('link',16,{stroke:'var(--forest)'})}
        <div style="flex:1;min-width:0;">
          <p style="font-size:11px;color:var(--ink-faint);">Lien de votre site public</p>
          <p class="font-tabular" style="font-size:12.5px;font-weight:600;overflow-wrap:anywhere;">${publicRestaurantUrl(RESTAURANT.slug)}</p>
        </div>
        <button class="btn btn-outline btn-sm" onclick="copyPublicSiteLink()">${ic('copy',13)}</button>
      </div>`:''}
    </div>
    <label class="field-label">Nom du restaurant</label><input class="field-input" id="setName" value="${escapeAttr(RESTAURANT.name)}" style="margin-bottom:14px;">
    <label class="field-label">Type de restaurant</label>
    <select class="field-input" id="setType" style="margin-bottom:14px;">
      ${['Cuisine sénégalaise','Fast-food','Café / Pâtisserie','Grillades','Autre'].map(t=>`<option value="${escapeAttr(t)}" ${RESTAURANT.type===t?'selected':''}>${escapeHtml(t)}</option>`).join('')}
    </select>
    <div class="grid tr-settings-phone-city-row" style="grid-template-columns:1fr 1fr;gap:12px;margin-bottom:14px;">
      <div><label class="field-label">Téléphone</label>${countryPickerHtml('setPhone',RESTAURANT.phone,'77 123 45 67')}</div>
      <div><label class="field-label">Ville</label><input class="field-input" id="setCity" value="${escapeAttr(RESTAURANT.city)}"></div>
    </div>
    <label class="field-label">Adresse</label><input class="field-input" id="setAddress" value="${escapeAttr(RESTAURANT.address)}" style="margin-bottom:14px;">
    <div class="card" style="padding:14px 16px;margin-bottom:14px;background:var(--cream);">
      <p style="font-size:12px;font-weight:700;text-transform:uppercase;letter-spacing:.03em;color:var(--ink-faint);margin-bottom:10px;">Titre d'accueil (Hero)</p>
      <label class="field-label">Titre principal</label>
      <input class="field-input" id="setHeroTitle" placeholder="Bienvenue chez ${escapeAttr(RESTAURANT.name||'votre restaurant')}" value="${escapeAttr(RESTAURANT.heroTitle)}" style="margin-bottom:10px;">
      <label class="field-label">Sous-titre</label>
      <input class="field-input" id="setHeroSubtitle" placeholder="${escapeAttr((RESTAURANT.type||'Cuisine locale')+(RESTAURANT.city?' · '+RESTAURANT.city:''))}" value="${escapeAttr(RESTAURANT.heroSubtitle)}">
      <p style="font-size:11px;color:var(--ink-faint);margin-top:8px;">Laissez vide pour utiliser un texte généré automatiquement à partir du nom, du type et de la ville.</p>
    </div>
    <div class="flex gap-3" id="setLogoCardWrap">
      <div class="flex-col items-center" id="setLogoCard" style="flex:1;max-width:120px;">
        <label class="field-label w-full">Logo</label>
        <div style="position:relative;width:100%;">
          <button onclick="pickLogo()" style="width:100%;aspect-ratio:1;border-radius:14px;overflow:hidden;border:2px ${RESTAURANT.logoDataUrl?'solid var(--cream-line)':'dashed var(--cream-line)'};display:flex;flex-direction:column;align-items:center;justify-content:center;gap:4px;background:var(--surface);">
            ${RESTAURANT.logoDataUrl?`<img src="${escapeAttr(safeImageSrc(RESTAURANT.logoDataUrl))}" style="width:100%;height:100%;object-fit:cover;">`:`${ic('upload',20,{stroke:'var(--ink-faint)'})}<span style="font-size:10px;color:var(--ink-faint);">Ajouter</span>`}
          </button>
          ${RESTAURANT.logoDataUrl?`<button onclick="RESTAURANT.logoDataUrl=null;applyRestaurantVisuals();toast('Logo supprimé')" style="position:absolute;top:5px;right:5px;width:26px;height:26px;border-radius:999px;background:#EF4444;color:#fff;border:2px solid #fff;display:flex;align-items:center;justify-content:center;box-shadow:0 3px 10px rgba(0,0,0,.25);z-index:5;">${ic('x',12)}</button>`:''}
        </div>
        ${RESTAURANT.logoDataUrl?`<button onclick="pickLogo()" style="font-size:10.5px;color:var(--amber-ink);font-weight:600;margin-top:6px;">Remplacer</button>`:''}
      </div>
      <div class="flex-col items-center" id="setCoverCard" style="flex:2;">
        <label class="field-label w-full">Couverture</label>
        <div style="position:relative;width:100%;">
          <button onclick="pickCover()" style="width:100%;aspect-ratio:2.6;border-radius:14px;overflow:hidden;border:2px ${RESTAURANT.coverDataUrl?'solid var(--cream-line)':'dashed var(--cream-line)'};display:flex;align-items:center;justify-content:center;gap:6px;background:${RESTAURANT.coverDataUrl?`#2b1810 url('${safeCssUrl(RESTAURANT.coverDataUrl)}') center/cover no-repeat`:'var(--surface)'};">
            ${RESTAURANT.coverDataUrl?'':`${ic('upload',18,{stroke:'var(--ink-faint)'})}<span style="font-size:11px;color:var(--ink-faint);">Ajouter une couverture</span>`}
          </button>
          ${RESTAURANT.coverDataUrl?`<button onclick="RESTAURANT.coverDataUrl=null;applyRestaurantVisuals();toast('Couverture supprimée')" style="position:absolute;top:5px;right:5px;width:26px;height:26px;border-radius:999px;background:#EF4444;color:#fff;border:2px solid #fff;display:flex;align-items:center;justify-content:center;box-shadow:0 3px 10px rgba(0,0,0,.25);z-index:5;">${ic('x',12)}</button>`:''}
        </div>
        ${RESTAURANT.coverDataUrl?`<button onclick="pickCover()" style="font-size:10.5px;color:var(--amber-ink);font-weight:600;margin-top:6px;">Remplacer</button>`:`<p style="font-size:10px;color:var(--ink-faint);margin-top:5px;">Format large recommandé (ratio ~2.6:1), sans déformation.</p>`}
      </div>
    </div>
    <div class="flex items-center justify-between" style="border-top:1px solid var(--cream-line);margin-top:16px;padding-top:14px;">
      <span style="font-size:13.5px;font-weight:500;display:flex;align-items:center;gap:8px;">${ic('bell',15)}Notifications de nouvelles commandes</span>
      <div class="toggle ${RESTAURANT.notificationsEnabled?'on':''}" onclick="RESTAURANT.notificationsEnabled=!RESTAURANT.notificationsEnabled;renderDashSection('settings');refreshNotifDot();persistRestaurant();"><div class="dot"></div></div>
    </div>
    ${orderNotificationSettingsHtml()}
    ${trAssistanceCarteHtml()}`;

  if(settingsTab==='Horaires & IA') return `${DAY_LABELS_FULL.map((d,i)=>{
    const h = RESTAURANT.hours[i];
    return `<div class="flex items-center gap-3 flex-wrap" style="padding:9px 0;border-top:1px solid var(--cream-line);">
      <span style="width:84px;font-size:13.5px;font-weight:500;">${d}</span>
      <div class="toggle ${h.open?'on':''}" onclick="RESTAURANT.hours[${i}].open=!RESTAURANT.hours[${i}].open;restaurantSetupMeta.hoursConfigured=true;syncRestaurantSetupMetaToSocial();renderDashSection('settings');persistRestaurant();"><div class="dot"></div></div>
      ${h.open ? `<input type="time" class="field-input" style="width:110px;padding:6px 10px;" value="${escapeAttr(h.from)}" onchange="RESTAURANT.hours[${i}].from=this.value;restaurantSetupMeta.hoursConfigured=true;syncRestaurantSetupMetaToSocial();persistRestaurant();">
        <span style="color:var(--ink-faint);font-size:12px;">à</span>
        <input type="time" class="field-input" style="width:110px;padding:6px 10px;" value="${escapeAttr(h.to)}" onchange="RESTAURANT.hours[${i}].to=this.value;restaurantSetupMeta.hoursConfigured=true;syncRestaurantSetupMetaToSocial();persistRestaurant();">`
        : `<span style="font-size:12px;color:var(--ink-faint);">Fermé</span>`}
    </div>`;
  }).join('')}
  <div class="tr-ai-hours-card" style="margin-top:18px;background:linear-gradient(110deg,#3d404c 0%,#8e9098 100%);color:#fff;border:1px solid rgba(232,135,30,.42);border-radius:22px;padding:18px 22px;box-shadow:0 10px 28px rgba(15,23,42,.14);">
    <div style="display:flex;align-items:center;justify-content:space-between;gap:14px;">
      <div style="display:flex;align-items:center;gap:11px;min-width:0;">
        <span class="tr-ai-settings-icon" style="background:rgba(232,135,30,.13);color:#ffb35b;">${ic('sparkles',17,{stroke:'#ffb35b'})}</span>
        <div style="min-width:0;">
          <p style="font-size:14px;font-weight:800;margin:0;color:#fff;">IA</p>
          <p style="font-size:11.5px;color:rgba(255,255,255,.86);margin:3px 0 0;line-height:1.45;">Activez l’assistant IA de TerangaResto pour vos analyses et actions de gestion.</p>
        </div>
      </div>
      <button type="button" id="tgAiSettingsToggle" class="toggle tr-ai-setting-toggle ${RESTAURANT.aiEnabled?'on':''}" role="switch" aria-checked="${RESTAURANT.aiEnabled?'true':'false'}" aria-label="Activer ou désactiver l’assistant IA" onclick="toggleTerangaAI(event)"><span class="dot"></span></button>
    </div>
    <p style="font-size:10.8px;color:rgba(255,255,255,.9);margin:10px 0 0;">Activée par défaut pour un nouveau restaurant. Si vous la désactivez, elle reste désactivée jusqu’à ce que vous choisissiez de la réactiver.</p>
  </div>`;

  if(settingsTab==='Livraison') return `
    <div class="flex items-center justify-between" style="background:var(--cream);border-radius:14px;padding:12px 16px;margin-bottom:14px;">
      <span style="font-size:13.5px;font-weight:500;">Livraison activée</span>
      <div class="toggle ${RESTAURANT.delivery.enabled?'on':''}" onclick="RESTAURANT.delivery.enabled=!RESTAURANT.delivery.enabled;restaurantSetupMeta.deliveryConfigured=true;syncRestaurantSetupMetaToSocial();renderDashSection('settings');persistRestaurant();"><div class="dot"></div></div>
    </div>
    ${RESTAURANT.delivery.enabled?`
    <div class="grid tg-delivery-main-grid" style="grid-template-columns:1fr 1fr;gap:12px;margin-bottom:18px;">
      <div><label class="field-label">Frais de livraison (FCFA)</label><input class="field-input" id="setDeliveryFee" type="number" value="${escapeAttr(RESTAURANT.delivery.fee)}"></div>
      <div><label class="field-label">Commande minimum (FCFA)</label><input class="field-input" id="setDeliveryMin" type="number" value="${escapeAttr(RESTAURANT.delivery.min)}"></div>
    </div>
    <p style="font-size:12px;font-weight:700;text-transform:uppercase;letter-spacing:.03em;color:var(--ink-faint);margin-bottom:10px;">Modes de livraison</p>
    <p style="font-size:12px;color:var(--ink-soft);margin-bottom:14px;max-width:480px;">Le paiement à la livraison n'a de sens que lorsqu'une vraie remise physique est assurée. Activez-le uniquement pour un mode qui le permet réellement.</p>

    <div class="card" style="padding:14px 16px;margin-bottom:12px;">
      <div class="flex items-center justify-between" style="margin-bottom:${RESTAURANT.delivery.modes.own.enabled?'12px':'0'};">
        <div><p style="font-size:13.5px;font-weight:600;">Livraison du restaurant</p><p style="font-size:11.5px;color:var(--ink-faint);">Remise en main propre par votre propre livreur.</p></div>
        <div class="toggle ${RESTAURANT.delivery.modes.own.enabled?'on':''}" onclick="RESTAURANT.delivery.modes.own.enabled=!RESTAURANT.delivery.modes.own.enabled;restaurantSetupMeta.deliveryConfigured=true;syncRestaurantSetupMetaToSocial();renderDashSection('settings');persistRestaurant();"><div class="dot"></div></div>
      </div>
      ${RESTAURANT.delivery.modes.own.enabled?`
      <div class="flex items-center justify-between" style="border-top:1px solid var(--cream-line);padding-top:12px;">
        <span style="font-size:12.5px;">${ic('card',13)} Autoriser le paiement à la livraison</span>
        <div class="toggle ${RESTAURANT.delivery.modes.own.allowCashOnDelivery?'on':''}" onclick="RESTAURANT.delivery.modes.own.allowCashOnDelivery=!RESTAURANT.delivery.modes.own.allowCashOnDelivery;restaurantSetupMeta.deliveryConfigured=true;syncRestaurantSetupMetaToSocial();renderDashSection('settings');persistRestaurant();"><div class="dot"></div></div>
      </div>`:''}
    </div>

    <div class="card" style="padding:14px 16px;margin-bottom:14px;">
      <div class="flex items-center justify-between" style="margin-bottom:${RESTAURANT.delivery.modes.express.enabled?'12px':'0'};">
        <div><p style="font-size:13.5px;font-weight:600;">Livraison Express</p><p style="font-size:11.5px;color:var(--ink-faint);">Coursier tiers — ne peut pas encaisser pour votre compte.</p></div>
        <div class="toggle ${RESTAURANT.delivery.modes.express.enabled?'on':''}" onclick="RESTAURANT.delivery.modes.express.enabled=!RESTAURANT.delivery.modes.express.enabled;restaurantSetupMeta.deliveryConfigured=true;syncRestaurantSetupMetaToSocial();renderDashSection('settings');persistRestaurant();"><div class="dot"></div></div>
      </div>
      ${RESTAURANT.delivery.modes.express.enabled?`
      <div style="border-top:1px solid var(--cream-line);padding-top:12px;">
        <label class="field-label">Supplément Livraison Express (FCFA)</label>
        <input class="field-input" id="setExpressFee" type="number" value="${RESTAURANT.delivery.modes.express.fee}">
        <p style="font-size:11px;color:var(--ink-faint);margin-top:6px;display:flex;align-items:center;gap:5px;">${ic('info',12)}Le supplément s'ajoute au prix de la zone sélectionnée.</p>
      </div>`:''}
    </div>
    ${enabledDeliveryModes().length===0?`<p style="font-size:12px;color:var(--terracotta);margin-bottom:14px;">Aucun mode de livraison actif — la livraison n'apparaîtra pas au checkout tant qu'un mode n'est pas activé.</p>`:''}
    ${!isPremiumActive() ? lockedNotice('Zones de livraison personnalisées', true) : `<div>
      <label class="field-label">Zones de livraison</label>
      <p style="font-size:11.5px;color:var(--ink-faint);margin:-4px 0 10px;">Ajoutez des quartiers/zones et définissez le coût. 0 FCFA = livraison gratuite.</p>
      <div class="card" style="padding:12px 14px;margin-bottom:10px;">
        ${enabledDeliveryZones().map((z,i)=>`<div class="flex items-center gap-2" style="padding:8px 0;border-top:${i?'1px solid var(--cream-line)':'0'};">
          <input class="field-input" style="flex:1;" value="${escapeAttr(z.name)}" oninput="updateDeliveryZone(${i},'name',this.value)">
          <input class="field-input" style="width:125px;" type="number" min="0" value="${Number(z.fee)||0}" oninput="updateDeliveryZone(${i},'fee',this.value)" placeholder="FCFA">
          <button class="btn btn-outline btn-sm" onclick="removeDeliveryZone(${i})" title="Supprimer">${ic('trash',13)}</button>
        </div>`).join('') || `<p style="font-size:12px;color:var(--ink-faint);">Aucune zone active.</p>`}
      </div>
      <div class="flex gap-2">
        <input class="field-input" id="newDeliveryZoneName" placeholder="Ex. Parcelles, Plateau, Malika" style="flex:1;">
        <input class="field-input" id="newDeliveryZoneFee" type="number" min="0" placeholder="FCFA" style="width:125px;">
        <button class="btn btn-outline btn-sm" onclick="addDeliveryZone()">${ic('plus',13)} Ajouter</button>
      </div>
    </div>`}`
    :`<p style="font-size:12.5px;color:var(--ink-faint);">La livraison n'apparaîtra plus dans le parcours de commande de vos clients.</p>`}`;

  if(settingsTab==='Domaine'){
    const customDomain = String(RESTAURANT.social?.custom_domain||'').trim().replace(/^https?:\/\//i,'').replace(/\/$/,'');
    const domainStatus = String(RESTAURANT.social?.custom_domain_status || '').trim().toLowerCase();
    const currentDomain = customDomain || publicRestaurantUrl(RESTAURANT.slug);
    const hasCustomDomain = !!customDomain;
    const isActiveDomain = hasCustomDomain && domainStatus === 'active';
    const isPendingDomain = hasCustomDomain && ['pending','configuring','processing','provisioning','verifying'].includes(domainStatus);
    const isErrorDomain = hasCustomDomain && ['error','failed','blocked'].includes(domainStatus);
    const domainStatusBadge = hasCustomDomain
      ? (isActiveDomain
          ? `<span class="tr-domain-current-badge"><span class="check">✓</span> Domaine actif</span>`
          : isErrorDomain
            ? `<span class="tr-domain-current-badge" style="background:rgba(210,67,67,.12);border-color:rgba(210,67,67,.38);color:#ff9d9d;"><span class="check" style="background:#d24343;">!</span> Problème de configuration</span>`
            : `<span class="tr-domain-current-badge" style="background:rgba(255,179,91,.12);border-color:rgba(255,179,91,.38);color:#ffcf9e;"><span class="check" style="background:#d58a39;">…</span> Domaine en cours de configuration</span>`)
      : `<span class="tr-domain-current-badge"><span class="check">✓</span> Domaine actuel</span>`;
    const domainText = isActiveDomain
      ? `<a href="https://${escapeAttr(currentDomain)}" target="_blank" rel="noopener noreferrer" class="tr-domain-url" style="margin-top:9px;display:inline-block;text-decoration:none;">${escapeHtml(currentDomain)}</a>`
      : `<p class="tr-domain-url" style="margin-top:9px;">${escapeHtml(currentDomain)}</p>`;
    const domainHelp = isPendingDomain
      ? `<p style="font-size:11.5px;color:rgba(255,255,255,.68);margin-top:8px;line-height:1.45;">Votre domaine a été enregistré. La configuration DNS et la mise en ligne sont en cours. Le domaine deviendra actif dès que la configuration sera confirmée.</p>`
      : isErrorDomain
        ? `<p style="font-size:11.5px;color:#ffb2b2;margin-top:8px;line-height:1.45;">La configuration de votre domaine nécessite une vérification.</p>`
        : isActiveDomain
          ? `<p style="font-size:11.5px;color:rgba(255,255,255,.68);margin-top:8px;line-height:1.45;">Votre domaine personnalisé est maintenant actif et accessible publiquement.</p>`
          : '';
    return `
      <div class="tr-domain-settings">
        <div class="tr-domain-hero">
          <div>
            <span class="tr-domain-badge">${ic('globe',14,{stroke:'#ffb35b'})} Domaine</span>
            <h3 class="font-display tr-domain-hero-title">Votre adresse sur Internet</h3>
            <p class="tr-domain-hero-copy">Gardez votre sous-domaine gratuit ou choisissez un domaine personnalisé.</p>
          </div>
        </div>

        <div class="tr-domain-panel">
          <div class="tr-domain-status-row">
            <div style="min-width:0;">
              <p class="tr-domain-label">${domainStatusBadge}</p>
              ${domainText}
              ${domainHelp}
            </div>
          </div>
        </div>

        <div class="tr-domain-panel">
          <p style="font-size:13px;font-weight:800;color:#fff;">Choisissez votre domaine</p>
          <p class="tr-domain-search-copy">Recherchez un nom pour voir les extensions disponibles et leur prix.</p>
          <div class="flex items-center gap-2" style="margin-top:11px;">
            <input id="domainSearchInput" class="field-input" placeholder="Rechercher n’importe quel domaine" style="flex:1;">
            <button type="button" class="tr-domain-primary" onclick="lancerRechercheDomaine()">${ic('search',15,{stroke:'#fff'})} Rechercher</button>
          </div>
          <div id="domainSearchResults" class="tr-domain-search-results"></div>
        </div>

      </div>`;
  }
  if(settingsTab==='Réseaux & carte'){
    const nets = [
      ['whatsapp','WhatsApp','Numéro WhatsApp','77 XX XX XX XX','tel'],
      ['instagram','Instagram','Lien du profil','https://instagram.com/votre-page','text'],
      ['tiktok','TikTok','Lien du profil','https://tiktok.com/@votre-page','text'],
      ['facebook','Facebook','Lien de la page','https://facebook.com/votre-page','text'],
    ];
    const activeSocials = ['whatsapp','instagram','tiktok','facebook'].filter(k=>RESTAURANT.social[k]?.enabled && RESTAURANT.social[k]?.value?.trim());
    return `
    <p style="font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:.03em;color:var(--ink-faint);margin-bottom:10px;">Réseaux sociaux</p>
    <p style="font-size:12.5px;color:var(--ink-soft);margin-bottom:16px;max-width:480px;">WhatsApp : indiquez simplement votre numéro, le lien est généré automatiquement. Instagram, TikTok et Facebook : collez directement le lien complet de votre profil.</p>
    <div class="flex-col gap-3" id="socialCards" style="margin-bottom:18px;">
      ${nets.map(([key,label,fieldLabel,placeholder])=>socialCardHtml(key,label,fieldLabel,placeholder)).join('')}
    </div>
    <div class="card" style="padding:14px 16px;margin-bottom:24px;">
      <p style="font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:.03em;color:var(--ink-faint);margin-bottom:10px;">Aperçu sur votre site</p>
      ${activeSocials.length===0
        ? `<p style="font-size:12.5px;color:var(--ink-faint);">Aucun réseau affiché pour le moment.</p>`
        : `<div class="flex items-center gap-2">${activeSocials.map(k=>socialLogo(k,30)).join('')}<span style="font-size:12px;color:var(--ink-soft);margin-left:4px;">${activeSocials.map(k=>({whatsapp:'WhatsApp',instagram:'Instagram',tiktok:'TikTok',facebook:'Facebook'}[k])).join(' · ')}</span></div>`}
    </div>

    <p style="font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:.03em;color:var(--ink-faint);margin-bottom:10px;">Localisation</p>
    <div class="card" style="padding:14px 16px;">
      <div class="flex items-center gap-3" style="margin-bottom:12px;">
        ${icBadge('mapPin',{size:32,bg:'rgba(43,24,16,.06)',color:'var(--ink)'})}
        <span style="flex:1;font-size:13.5px;font-weight:600;">Google Maps</span>
      </div>
      <label class="field-label" style="font-size:11px;">Lien Google Maps</label>
      <input class="field-input" id="mapsLinkInput" placeholder="https://maps.google.com/?q=..." value="${escapeAttr(RESTAURANT.mapsLink)}" style="margin-bottom:14px;" oninput="RESTAURANT.mapsLink=this.value;" onchange="persistRestaurant();">
      <div class="flex items-center justify-between" style="border-top:1px solid var(--cream-line);padding-top:12px;">
        <span style="font-size:13.5px;font-weight:500;">Afficher la localisation sur le site public</span>
        <div class="toggle ${RESTAURANT.showMap?'on':''}" onclick="RESTAURANT.showMap=!RESTAURANT.showMap;renderDashSection('settings');persistRestaurant();"><div class="dot"></div></div>
      </div>
      ${!RESTAURANT.mapsLink.trim() && RESTAURANT.showMap ? `<p style="font-size:11.5px;color:var(--amber-ink);margin-top:8px;">Collez un lien Google Maps ci-dessus pour que la localisation s'affiche.</p>`:''}
    </div>`;
  }

  return '';
}

function addDeliveryZone(){
  const name=(document.getElementById('newDeliveryZoneName')?.value||'').trim();
  const fee=Math.max(0,Number(document.getElementById('newDeliveryZoneFee')?.value)||0);
  if(!name){toast('Indiquez le nom de la zone de livraison.');return;}
  if(!Array.isArray(RESTAURANT.delivery.zones)) RESTAURANT.delivery.zones=[];
  RESTAURANT.delivery.zones.push({id:'zone-'+Date.now()+'-'+Math.random().toString(36).slice(2,7),name,fee,enabled:true});
  restaurantSetupMeta.deliveryConfigured=true;syncRestaurantSetupMetaToSocial();
  renderDashSection('settings');
  persistRestaurant();
}
let deliveryZoneSaveTimer=null;
function updateDeliveryZone(index,key,value){
  const z=enabledDeliveryZones()[index];
  if(!z) return;
  if(key==='name') z.name=String(value||'').trim();
  if(key==='fee') z.fee=Math.max(0,Number(value)||0);
  restaurantSetupMeta.deliveryConfigured=true;syncRestaurantSetupMetaToSocial();
  clearTimeout(deliveryZoneSaveTimer);
  deliveryZoneSaveTimer=setTimeout(()=>persistRestaurant(),250);
}
function removeDeliveryZone(index){
  const z=enabledDeliveryZones()[index];
  if(!z) return;
  if(!confirm(`Supprimer la zone « ${z.name} » ?`)) return;
  const all=Array.isArray(RESTAURANT.delivery.zones)?RESTAURANT.delivery.zones:[];
  const realIndex=all.indexOf(z);
  if(realIndex>=0) all.splice(realIndex,1);
  restaurantSetupMeta.deliveryConfigured=true;syncRestaurantSetupMetaToSocial();
  renderDashSection('settings');
  persistRestaurant();
}


const ORDER_WHATSAPP_LOGO = '/assets/images/logo-whatsapp.png?v=6a74bde425';
const ORDER_GMAIL_LOGO = '/assets/images/logo-gmail.png?v=3cfd15de67';

function normalizeOrderWhatsappPhone(value,fallbackCountry='+221'){
  const parsed=parseTerangaPhone(value);
  if(parsed.local) return parsed.country.code+parsed.local;
  return composeTerangaPhone(fallbackCountry,String(value||'').replace(/\D/g,''));
}

function displayOrderWhatsappPhone(value){
  return terangaPhoneDisplay(normalizeOrderWhatsappPhone(value)) || String(value||'');
}

function orderWhatsappLimit(){
  return isPremiumActive() ? 3 : 1;
}

async function loadOrderWhatsappRecipients(restaurantId=RESTAURANT.id){
  if(!restaurantId) return [];
  const {data,error} = await supabaseClient
    .from('restaurant_order_whatsapp_recipients')
    .select('id,phone,position,is_active')
    .eq('restaurant_id',restaurantId)
    .eq('is_active',true)
    .order('position',{ascending:true})
    .limit(3);
  if(error){
    console.warn('Notification WhatsApp — chargement des destinataires:', error);
    if(String(activeRestaurantId)===String(restaurantId)) RESTAURANT.orderNotificationWhatsappRecipients = [];
    return [];
  }
  if(String(activeRestaurantId)!==String(restaurantId)) return [];
  RESTAURANT.orderNotificationWhatsappRecipients = Array.isArray(data) ? data : [];
  // Aucun numéro commun n'est attribué : sans numéro du restaurant, les commandes ne sont pas
  // notifiées par WhatsApp. Le gestionnaire est prévenu une fois par session.
  if(RESTAURANT.orderNotificationChannel==='whatsapp' && !RESTAURANT.orderNotificationWhatsappRecipients.length){
    try{
      const k='tr_wa_sans_numero_'+String(restaurantId);
      if(!sessionStorage.getItem(k)){
        sessionStorage.setItem(k,'1');
        setTimeout(()=>toast("Aucun numéro WhatsApp de réception : vos commandes ne vous sont pas notifiées. Ajoutez votre numéro dans Paramètres › Général."),1500);
      }
    }catch(e){}
  }
  if(state.view==='dashboard' && state.dashSection==='settings' && settingsTab==='Général') renderDashSection('settings');
  return RESTAURANT.orderNotificationWhatsappRecipients;
}

async function setOrderNotificationChannel(channel){
  const next = channel === 'whatsapp' ? 'whatsapp' : channel === 'email' ? 'email' : null;
  if(next === 'email' && !RESTAURANT.orderNotificationEmail){
    RESTAURANT.orderNotificationEmail = (currentUser?.email || '').trim().toLowerCase();
    RESTAURANT.orderNotificationEmailVerified = !!RESTAURANT.orderNotificationEmail;
  }
  const {data,error} = await supabaseClient
    .from('restaurants')
    .update({order_notification_channel:next})
    .eq('id',RESTAURANT.id)
    .select('id,order_notification_channel')
    .maybeSingle();
  if(error || !data?.id){
    // Refus de la plateforme (canal verrouillé) : afficher le message choisi par l'administration.
    toast(error && error.code === '42501' && error.message ? error.message : 'Impossible de modifier le canal de réception.');
    if(error && error.code === '42501') trChargerParametresPlateforme(true).then(()=>{ if(state.dashSection==='settings') renderDashSection('settings'); });
    return;
  }
  RESTAURANT.orderNotificationChannel = next;
  if(state.view==='dashboard') renderDashSection(state.dashSection);
  try{
    const key = 'teranga_order_notification_none_' + String(RESTAURANT.id||'');
    if(next===null) localStorage.setItem(key,'1');
    else localStorage.removeItem(key);
  }catch(e){}
  renderDashSection('settings');
}

function openOrderWhatsappRecipientModal(mode='add', recipientId=''){
  { const etatWa = trEtatCanal('whatsapp');
    if(etatWa && etatWa.verrouille && mode === 'add' && RESTAURANT.orderNotificationChannel !== 'whatsapp'){ toast(etatWa.message || 'WhatsApp est indisponible pour le moment.'); return; } }
  const recipients = Array.isArray(RESTAURANT.orderNotificationWhatsappRecipients) ? RESTAURANT.orderNotificationWhatsappRecipients : [];
  const recipient = recipients.find(r=>String(r.id)===String(recipientId)) || null;
  const isEdit = mode === 'edit';
  const existingValue = recipient?.phone || '';
  let overlay = document.getElementById('orderWhatsappRecipientOverlay');
  if(!overlay){
    overlay = document.createElement('div');
    overlay.id = 'orderWhatsappRecipientOverlay';
    overlay.className = 'hidden';
    overlay.style.cssText='position:fixed;inset:0;z-index:1120;display:flex;align-items:center;justify-content:center;padding:18px;';
    document.body.appendChild(overlay);
  }
  overlay.innerHTML = `
    <div style="position:absolute;inset:0;background:rgba(43,24,16,.5);" onclick="closeOrderWhatsappRecipientModal()"></div>
    <div class="card" role="dialog" aria-modal="true" aria-labelledby="orderWhatsappRecipientTitle" style="position:relative;width:min(100%,460px);padding:20px;box-shadow:0 22px 70px rgba(43,24,16,.25);">
      <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;margin-bottom:16px;">
        <div style="display:flex;align-items:center;gap:10px;min-width:0;">
          <img src="${ORDER_WHATSAPP_LOGO}" alt="WhatsApp" style="width:30px;height:30px;object-fit:contain;border-radius:8px;flex:0 0 30px;">
          <div style="min-width:0;"><p id="orderWhatsappRecipientTitle" style="font-size:15px;font-weight:700;">${isEdit?'Modifier le numéro WhatsApp':'Ajouter un numéro WhatsApp'}</p><p style="font-size:11.5px;color:var(--ink-faint);margin-top:3px;">Numéro de réception des nouvelles commandes.</p></div>
        </div>
        <button type="button" onclick="closeOrderWhatsappRecipientModal()" aria-label="Fermer" style="width:32px;height:32px;border-radius:999px;border:1px solid var(--cream-line);background:#fff;color:var(--ink-soft);display:flex;align-items:center;justify-content:center;">${ic('x',15)}</button>
      </div>
      <label class="field-label" for="orderWhatsappRecipientLocal">Numéro WhatsApp de réception</label>
      ${countryPickerHtml('orderWhatsappRecipient',existingValue,'77 123 45 67')}
      <p style="font-size:11px;color:var(--ink-faint);margin:7px 0 0;">Le sélecteur ajoute l’indicatif international ; ne le saisissez pas une deuxième fois.</p>
      <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:18px;">
        <button type="button" class="btn btn-outline" onclick="closeOrderWhatsappRecipientModal()">Annuler</button>
        <button type="button" class="btn btn-secondary" onclick="saveOrderWhatsappRecipient('${isEdit?'edit':'add'}','${escapeAttr(recipientId)}')">${isEdit?'Enregistrer':'Ajouter le numéro'}</button>
      </div>
    </div>`;
  overlay.classList.remove('hidden');
  setTimeout(()=>document.getElementById('orderWhatsappRecipientLocal')?.focus(),0);
}

function closeOrderWhatsappRecipientModal(){
  document.getElementById('orderWhatsappRecipientOverlay')?.classList.add('hidden');
}

async function saveOrderWhatsappRecipient(mode='add', recipientId=''){
  const country = document.getElementById('orderWhatsappRecipientCountry')?.value || '+221';
  const local = document.getElementById('orderWhatsappRecipientLocal')?.value || '';
  const phone = composeTerangaPhone(country,local);
  if(!phone){ toast('Numéro WhatsApp invalide. Saisissez le numéro local avec le bon indicatif sélectionné.'); return; }
  const recipients = Array.isArray(RESTAURANT.orderNotificationWhatsappRecipients) ? RESTAURANT.orderNotificationWhatsappRecipients : [];
  const limit = orderWhatsappLimit();
  if(mode === 'add' && recipients.length >= limit){
    closeOrderWhatsappRecipientModal();
    if(limit===1){ toast('Plusieurs numéros WhatsApp sont disponibles avec Premium.'); }
    else toast('Limite Premium atteinte : 3 numéros WhatsApp.');
    return;
  }
  const duplicate = recipients.some(r=>String(r.id)!==String(recipientId) && normalizeOrderWhatsappPhone(r.phone)===phone);
  if(duplicate){ toast('Ce numéro WhatsApp est déjà enregistré.'); return; }
  let result;
  if(mode === 'edit'){
    result = await supabaseClient.from('restaurant_order_whatsapp_recipients')
      .update({phone,updated_at:new Date().toISOString()})
      .eq('id',recipientId)
      .eq('restaurant_id',RESTAURANT.id)
      .select('id,phone,position,is_active')
      .maybeSingle();
  }else{
    const usedPositions = new Set(recipients.map(r=>Number(r.position)||0));
    let position = 1;
    while(usedPositions.has(position) && position < 4) position++;
    result = await supabaseClient.from('restaurant_order_whatsapp_recipients')
      .insert({restaurant_id:RESTAURANT.id,phone,position,is_active:true})
      .select('id,phone,position,is_active')
      .single();
  }
  if(result.error || !result.data){
    const message = result.error?.code === '23505' ? 'Ce numéro WhatsApp est déjà enregistré.' : 'Impossible d’enregistrer ce numéro WhatsApp.';
    toast(message);
    return;
  }
  closeOrderWhatsappRecipientModal();
  await loadOrderWhatsappRecipients(RESTAURANT.id);
  if(state.view==='dashboard') renderDashSection(state.dashSection);
  toast(mode === 'edit' ? 'Numéro WhatsApp modifié.' : 'Numéro WhatsApp ajouté.', true);
  if(mode === 'add' && RESTAURANT.orderNotificationChannel !== 'whatsapp'){
    // Le numéro est maintenant réellement configuré ; le restaurateur peut choisir WhatsApp via le toggle.
  }
}

async function deleteOrderWhatsappRecipient(recipientId){
  const recipients = Array.isArray(RESTAURANT.orderNotificationWhatsappRecipients) ? RESTAURANT.orderNotificationWhatsappRecipients : [];
  if(!recipients.some(r=>String(r.id)===String(recipientId))) return;
  if(RESTAURANT.orderNotificationChannel==='whatsapp' && recipients.length===1){
    toast('Ajoutez un autre numéro ou activez Gmail avant de supprimer le dernier destinataire WhatsApp.');
    return;
  }
  const {error} = await supabaseClient.from('restaurant_order_whatsapp_recipients')
    .delete().eq('id',recipientId).eq('restaurant_id',RESTAURANT.id);
  if(error){ toast('Impossible de supprimer ce numéro WhatsApp.'); return; }
  await loadOrderWhatsappRecipients(RESTAURANT.id);
  toast('Numéro WhatsApp supprimé.', true);
}

function goOrderWhatsappPremium(){
  setDashSection('abonnement');
}
function showOrderWhatsappPremiumNotice(){
  const el = document.getElementById('orderWhatsappPremiumNotice');
  if(!el) return;
  el.classList.remove('hidden');
}


function openOrderNotificationDisableConfirm(channel){
  const isWhatsapp = channel === 'whatsapp';
  let overlay = document.getElementById('orderNotificationDisableConfirmOverlay');
  if(!overlay){
    overlay = document.createElement('div');
    overlay.id = 'orderNotificationDisableConfirmOverlay';
    overlay.className = 'hidden';
    overlay.style.cssText='position:fixed;inset:0;z-index:1140;display:flex;align-items:center;justify-content:center;padding:18px;';
    document.body.appendChild(overlay);
  }
  const title = isWhatsapp ? 'Désactiver les notifications WhatsApp ?' : 'Désactiver les notifications Gmail ?';
  const message = isWhatsapp
    ? 'Si vous désactivez cette option, les nouvelles commandes ne seront plus envoyées sur WhatsApp. Aucun autre canal ne sera activé automatiquement.'
    : 'Si vous désactivez cette option, les nouvelles commandes ne seront plus envoyées par e-mail. Aucun autre canal ne sera activé automatiquement.';
  overlay.innerHTML = `
    <div style="position:absolute;inset:0;background:rgba(43,24,16,.5);" onclick="closeOrderNotificationDisableConfirm()"></div>
    <div class="card" role="dialog" aria-modal="true" aria-labelledby="orderNotificationDisableConfirmTitle" style="position:relative;width:min(100%,460px);padding:20px;box-shadow:0 22px 70px rgba(43,24,16,.25);">
      <p id="orderNotificationDisableConfirmTitle" style="font-size:15px;font-weight:700;">${title}</p>
      <p style="font-size:12.5px;line-height:1.55;color:var(--ink-soft);margin-top:8px;">${message}</p>
      <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:18px;">
        <button type="button" class="btn btn-outline" onclick="closeOrderNotificationDisableConfirm()">Annuler</button>
        <button type="button" class="btn btn-secondary" onclick="confirmOrderNotificationDisable()">Confirmer</button>
      </div>
    </div>`;
  overlay.dataset.channel = isWhatsapp ? 'whatsapp' : 'email';
  overlay.classList.remove('hidden');
}
function closeOrderNotificationDisableConfirm(){
  document.getElementById('orderNotificationDisableConfirmOverlay')?.classList.add('hidden');
}
async function confirmOrderNotificationDisable(){
  const overlay = document.getElementById('orderNotificationDisableConfirmOverlay');
  closeOrderNotificationDisableConfirm();
  await setOrderNotificationChannel('none');
}

function handleOrderWhatsappRowClick(event){
  if(event?.target?.closest('button')) return;
  const etatWa = trEtatCanal('whatsapp');
  if(etatWa && etatWa.verrouille && RESTAURANT.orderNotificationChannel !== 'whatsapp'){ toast(etatWa.message || 'WhatsApp est indisponible pour le moment.'); return; }
  const recipients = Array.isArray(RESTAURANT.orderNotificationWhatsappRecipients)
    ? RESTAURANT.orderNotificationWhatsappRecipients.filter(r=>r && r.is_active !== false)
    : [];
  if(!recipients.length) openOrderWhatsappRecipientModal('add');
}

function toggleOrderNotificationGmailDetails(event){
  if(event?.target?.closest('button')) return;
  if(RESTAURANT.orderNotificationChannel !== 'email') return;
  const box = document.getElementById('orderNotificationGmailDetails');
  if(!box) return;
  box.classList.toggle('hidden');
}

function renderOrderWhatsappRecipientRows(){
  const allRecipients = Array.isArray(RESTAURANT.orderNotificationWhatsappRecipients) ? RESTAURANT.orderNotificationWhatsappRecipients : [];
  const limit = orderWhatsappLimit();
  const recipients = allRecipients.slice(0,limit);
  if(!recipients.length){
    return `<div style="border:1px dashed var(--cream-line);border-radius:12px;padding:12px 13px;background:rgba(255,255,255,.46);">
      <p style="font-size:12.5px;font-weight:600;">Aucun numéro WhatsApp configuré</p>
      <p style="font-size:11.5px;color:var(--ink-faint);margin-top:4px;">Ajoutez le numéro WhatsApp qui recevra automatiquement les nouvelles commandes.</p>
      <button type="button" class="btn btn-outline btn-sm" style="margin-top:10px;" onclick="openOrderWhatsappRecipientModal('add')">${ic('plus',13)} Ajouter un numéro</button>
    </div>`;
  }
  return `${recipients.map((r,i)=>`<div style="display:flex;align-items:center;justify-content:space-between;gap:10px;padding:10px 0;${i?'border-top:1px solid var(--cream-line);':''}">
      <div style="min-width:0;display:flex;align-items:center;gap:9px;"><span style="width:30px;height:30px;border-radius:9px;background:rgba(37,211,102,.08);display:flex;align-items:center;justify-content:center;overflow:hidden;"><img src="${ORDER_WHATSAPP_LOGO}" alt="" style="width:22px;height:22px;object-fit:contain;"></span><span style="font-size:13px;font-weight:600;overflow-wrap:anywhere;">${escapeHtml(displayOrderWhatsappPhone(r.phone))}</span></div>
      <div style="display:flex;gap:6px;flex-shrink:0;">
        <button type="button" class="btn btn-outline btn-sm" onclick="openOrderWhatsappRecipientModal('edit','${escapeAttr(r.id)}')">Modifier</button>
        ${(recipients.length>1 || RESTAURANT.orderNotificationChannel!=='whatsapp') ? `<button type="button" class="btn btn-outline btn-sm" onclick="deleteOrderWhatsappRecipient('${escapeAttr(r.id)}')" aria-label="Supprimer">${ic('trash',13)}</button>` : ''}
      </div>
    </div>`).join('')}
    <div style="padding-top:10px;">
      ${recipients.length < limit
        ? `<button type="button" class="btn btn-outline btn-sm" onclick="openOrderWhatsappRecipientModal('add')">${ic('plus',13)} Ajouter un numéro</button>`
        : limit===1
          ? `<button type="button" class="btn btn-outline btn-sm" onclick="showOrderWhatsappPremiumNotice()">${ic('plus',13)} Ajouter un numéro</button>
             <div id="orderWhatsappPremiumNotice" class="hidden" style="margin-top:9px;padding:10px 12px;border:1px solid var(--cream-line);border-radius:11px;background:rgba(232,135,30,.05);">
               <p style="font-size:11.8px;font-weight:700;">Fonctionnalité Premium</p>
               <p style="font-size:11.3px;color:var(--ink-soft);margin-top:3px;line-height:1.45;">Avec Premium, recevez chaque nouvelle commande sur jusqu’à 3 numéros WhatsApp de votre équipe.</p>
               <button type="button" class="btn btn-secondary btn-sm" style="margin-top:7px;" onclick="goOrderWhatsappPremium()">Passer à Premium</button>
             </div>`
          : `<p style="font-size:11.5px;color:var(--ink-faint);">Limite Premium atteinte : 3 numéros WhatsApp.</p>`}
    </div>`;
}

/* Paramètres de la plateforme (Paramètres avancés de l'administration) : état effectif des canaux et des
   fonctionnalités, lu par tr_parametres_publics(). Le verrouillage est appliqué par la base ; cet affichage
   ne fait qu'en rendre compte. Si la fonction n'existe pas encore (migration non appliquée), rien ne change. */
let TR_PARAMETRES_PLATEFORME = null, trParametresPlateformeChargement = null;
function trChargerParametresPlateforme(force){
  if(TR_PARAMETRES_PLATEFORME && !force) return Promise.resolve(TR_PARAMETRES_PLATEFORME);
  if(trParametresPlateformeChargement) return trParametresPlateformeChargement;
  trParametresPlateformeChargement = (async()=>{
    try{
      const {data, error} = await supabaseClient.rpc('tr_parametres_publics');
      TR_PARAMETRES_PLATEFORME = (!error && data && Array.isArray(data.canaux)) ? data : {canaux:[], fonctionnalites:[], indisponible:true};
    }catch(e){ TR_PARAMETRES_PLATEFORME = {canaux:[], fonctionnalites:[], indisponible:true}; }
    finally{ trParametresPlateformeChargement = null; }
    return TR_PARAMETRES_PLATEFORME;
  })();
  return trParametresPlateformeChargement;
}
function trEtatCanal(canal){
  const liste = (TR_PARAMETRES_PLATEFORME && TR_PARAMETRES_PLATEFORME.canaux) || [];
  return liste.find(c => c && c.canal === canal) || null;
}
function trEtatFonction(cle){
  const liste = (TR_PARAMETRES_PLATEFORME && TR_PARAMETRES_PLATEFORME.fonctionnalites) || [];
  return liste.find(f => f && f.cle === cle) || null;
}
function trCanalVerrouHtml(etat, actif){
  if(!etat || !etat.verrouille) return '';
  const texte = etat.message || (actif ? 'Ce canal est imposé par TerangaResto.' : 'Ce canal est indisponible pour le moment.');
  return `<div data-canal-verrou="${escapeAttr(etat.canal||'')}" style="display:flex;gap:8px;align-items:flex-start;margin-top:6px;padding:8px 10px;border-radius:9px;background:rgba(195,59,50,.07);border:1px solid rgba(195,59,50,.18);"><span aria-hidden="true" style="font-size:13px;line-height:1.3;">🔒</span><p style="font-size:11.5px;line-height:1.45;color:var(--ink-soft);">${escapeHtml(texte)}</p></div>`;
}
/* Distingue « désactivé par vous » de « bloqué par TerangaResto » (état décidé par la base). */
function trCanalLibelleEtat(etat, actif){
  const bloque = !!(etat && etat.utilisable === false);
  if(actif && bloque) return 'Indisponible pour le moment — bloqué par TerangaResto (votre choix est conservé)';
  if(actif) return etat && etat.etat_force === 'active' ? 'Canal actif — imposé par TerangaResto' : 'Canal actif';
  if(bloque || (etat && etat.verrouille)) return 'Bloqué par TerangaResto';
  return 'Désactivé — vous pouvez l’activer';
}
function trBoutonCanalVerrouille(etat, actif, libelle){
  return `<button type="button" class="toggle ${actif?'on':''}" role="switch" aria-checked="${actif?'true':'false'}" aria-disabled="true" disabled data-canal-verrouille="1" aria-label="${escapeAttr(libelle)} : réglage verrouillé par TerangaResto" title="${escapeAttr(etat.message||'Réglage verrouillé par TerangaResto')}" style="opacity:.45;cursor:not-allowed;"><span class="dot"></span></button>`;
}
/* Assistance TerangaResto — SUR DEMANDE de l'administration uniquement.
   Rien ne s'affiche tant que TerangaResto n'a pas adressé de demande à CE restaurant (décidé par la base :
   tr_assistance_etat renvoie « visible: false »). Seuls le propriétaire, un Administrateur ou un employé ayant la
   permission « assistance » peuvent autoriser ou refuser. Aucun mot de passe n'est échangé. */
let trAssistanceEtat = null;
const TR_ASSISTANCE_PERIMETRES = {catalogue:'Produits, catégories, prix, images et stocks', commandes:'Commandes et avis', parametres:'Paramètres généraux, vitrine et notifications', personnel:'Employés et permissions', paiements:'Moyens de paiement'};
function trAssistanceCharger(){
  if(!RESTAURANT || !RESTAURANT.id || (typeof TR_ASSISTANCE!=='undefined' && TR_ASSISTANCE)) return;
  trAssistanceEtat = {chargement:true};
  supabaseClient.rpc('tr_assistance_etat', {p_restaurant_id: RESTAURANT.id}).then(({data, error})=>{
    // Jamais « null » : un état vide relancerait le chargement à chaque affichage.
    trAssistanceEtat = (!error && data && data.visible === true && data.demande) ? data : {visible:false};
    const card=document.getElementById('trAssistanceCarte'); if(card) card.outerHTML = trAssistanceCarteHtml();
    if(trAssistanceEtat.visible && trAssistanceEtat.demande.statut==='en_attente' && !trAssistanceEtat.signale){
      trAssistanceEtat.signale = true;
      toast('TerangaResto vous a adressé une demande d’assistance : Paramètres › Général.');
    }
  });
}
function trAssistanceCarteHtml(){
  if(trAssistanceEtat===null) trAssistanceCharger();
  if(!trAssistanceEtat || !trAssistanceEtat.visible) return '<div id="trAssistanceCarte" hidden></div>';
  const d = trAssistanceEtat.demande, journal = trAssistanceEtat.journal || [];
  const fmt = v => { try{ return v ? new Date(v).toLocaleString('fr-FR',{dateStyle:'short',timeStyle:'short'}) : ''; }catch(e){ return ''; } };
  const duree = d.duree_minutes >= 1440 ? (d.duree_minutes/1440)+' jour(s)' : d.duree_minutes >= 60 ? (d.duree_minutes/60)+' heure(s)' : d.duree_minutes+' minutes';
  const perim = (d.perimetres||[]).length ? (d.perimetres||[]).map(p=>`<li>${escapeHtml(TR_ASSISTANCE_PERIMETRES[p]||p)}</li>`).join('') : '<li>Consultation uniquement (aucune modification)</li>';
  const etats = {en_attente:['En attente de votre réponse','#b26a00'], acceptee:['Assistance autorisée','#1f7a4d'], refusee:['Demande refusée','#a33'], expiree:['Demande expirée','#777'], revoquee:['Accès révoqué','#777'], terminee:['Intervention terminée','#777'], annulee:['Demande annulée','#777']};
  const e = etats[d.statut] || [d.statut,'#777'];
  return `<div class="card" id="trAssistanceCarte" style="padding:16px;margin-top:16px;border:1px solid var(--cream-line);background:var(--surface);">
    <p style="font-size:12px;font-weight:800;text-transform:uppercase;letter-spacing:.05em;color:var(--ink-faint);">ASSISTANCE TERANGARESTO</p>
    <p style="font-size:12px;font-weight:700;color:${e[1]};margin:6px 0;">${escapeHtml(e[0])}</p>
    ${d.statut==='en_attente' ? `<p style="font-size:12.5px;line-height:1.55;color:var(--ink-soft);margin:6px 0;">Notre équipe souhaite accéder temporairement à votre espace afin de vous aider à résoudre votre problème technique ou effectuer les modifications nécessaires à votre demande.<br>Cet accès vous permet de bénéficier d’une assistance sans communiquer votre mot de passe.<br>Vous devez autoriser explicitement cette intervention avant que notre équipe puisse accéder à votre espace.<br>L’accès est limité dans le temps et chaque intervention est enregistrée dans un journal de suivi.</p>` : ''}
    <div style="font-size:12.5px;line-height:1.5;margin:8px 0;padding:10px 12px;border-radius:10px;background:var(--cream,#faf7f0);">
      <p><strong>Motif :</strong> ${escapeHtml(d.motif||'')}</p>
      ${d.probleme?`<p><strong>Problème :</strong> ${escapeHtml(d.probleme)}</p>`:''}
      ${d.type_intervention?`<p><strong>Intervention :</strong> ${escapeHtml(d.type_intervention)}</p>`:''}
      <p><strong>Durée de l’accès :</strong> ${escapeHtml(duree)}${d.statut==='acceptee'&&d.expire_le?` — jusqu’au ${escapeHtml(fmt(d.expire_le))}`:''}</p>
      <p style="margin-top:4px;"><strong>Ce que notre équipe pourra faire :</strong></p><ul style="margin:2px 0 0 18px;">${perim}</ul>
    </div>
    ${d.statut==='en_attente' ? `<div style="display:flex;gap:8px;flex-wrap:wrap;"><button type="button" class="btn btn-secondary btn-sm" onclick="trAssistanceRepondre(true)">Autoriser l’assistance</button><button type="button" class="btn btn-outline btn-sm" onclick="trAssistanceRepondre(false)">Refuser la demande</button></div><p style="font-size:11px;color:var(--ink-faint);margin-top:6px;">Demande valable jusqu’au ${escapeHtml(fmt(d.demande_expire_le))}.</p>` : ''}
    ${d.statut==='acceptee' ? `<button type="button" class="btn btn-outline btn-sm" onclick="trAssistanceFermer()">Révoquer immédiatement l’accès</button>` : ''}
    ${journal.length ? `<details style="margin-top:10px;"><summary style="font-size:12px;cursor:pointer;">Journal de l’intervention (${journal.length})</summary>${journal.map(j=>`<p style="font-size:11.5px;color:var(--ink-soft);margin-top:4px;">${escapeHtml(fmt(j.le))} · ${escapeHtml(j.action)}${j.resultat&&j.resultat!=='succes'?' · '+escapeHtml(j.resultat):''}</p>`).join('')}</details>` : ''}
  </div>`;
}
async function trAssistanceRepondre(accepter){
  const d = trAssistanceEtat && trAssistanceEtat.demande; if(!d) return;
  if(!confirm(accepter ? 'Autoriser l’équipe TerangaResto à accéder temporairement à votre espace, dans les limites indiquées ?' : 'Refuser cette demande d’assistance ?')) return;
  const {error} = await supabaseClient.rpc('tr_assistance_repondre', {p_acces: d.id, p_accepter: !!accepter});
  if(error){ toast(error.message || 'Réponse impossible.'); return; }
  toast(accepter ? 'Assistance autorisée.' : 'Demande refusée.');
  trAssistanceEtat = null; const card=document.getElementById('trAssistanceCarte'); if(card) card.outerHTML = trAssistanceCarteHtml();
}
async function trAssistanceFermer(){
  if(!confirm('Révoquer immédiatement l’accès de l’équipe TerangaResto ?')) return;
  const {error} = await supabaseClient.rpc('tr_assistance_revoquer', {p_restaurant_id: RESTAURANT.id});
  if(error){ toast(error.message || 'Révocation impossible.'); return; }
  toast('Accès d’assistance révoqué.'); trAssistanceEtat = null; const card=document.getElementById('trAssistanceCarte'); if(card) card.outerHTML = trAssistanceCarteHtml();
}
function orderNotificationSettingsHtml(){
  if(!TR_PARAMETRES_PLATEFORME){
    trChargerParametresPlateforme().then(()=>{
      const card = document.getElementById('orderNotificationSettingsCard');
      if(card && !(TR_PARAMETRES_PLATEFORME && TR_PARAMETRES_PLATEFORME.indisponible)){ card.outerHTML = orderNotificationSettingsHtml(); }
    });
  }
  const waActive = RESTAURANT.orderNotificationChannel === 'whatsapp';
  const gmailActive = RESTAURANT.orderNotificationChannel === 'email';
  const waEtat = trEtatCanal('whatsapp'), gmailEtat = trEtatCanal('email');
  const waVerrou = !!(waEtat && waEtat.verrouille), gmailVerrou = !!(gmailEtat && gmailEtat.verrouille);
  return `<div class="card" id="orderNotificationSettingsCard" style="padding:16px;margin-top:16px;border:1px solid var(--cream-line);background:var(--surface);">
    <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;margin-bottom:12px;">
      <div><p style="font-size:12px;font-weight:800;text-transform:uppercase;letter-spacing:.05em;color:var(--ink-faint);">NOTIFICATION DE NOUVELLE COMMANDE</p><p style="font-size:11.8px;color:var(--ink-soft);margin-top:4px;">Choisissez un seul canal pour recevoir automatiquement vos nouvelles commandes.</p><p style="font-size:11px;color:var(--ink-faint);margin-top:2px;">Une seule option peut être active à la fois.</p></div>
    </div>
    <div style="display:flex;flex-direction:column;gap:8px;">
      <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;padding:10px 0;cursor:${(!RESTAURANT.orderNotificationWhatsappRecipients?.length)?'pointer':'default'};" onclick="handleOrderWhatsappRowClick(event)">
        <div style="display:flex;align-items:center;gap:10px;min-width:0;">
          <img src="${ORDER_WHATSAPP_LOGO}" alt="WhatsApp" style="width:26px;height:26px;object-fit:contain;border-radius:7px;flex:0 0 26px;">
          <div style="min-width:0;"><p style="font-size:13px;font-weight:700;">WhatsApp</p><p style="font-size:11px;color:var(--ink-faint);">${trCanalLibelleEtat(waEtat, waActive)}</p>${waActive && !RESTAURANT.orderNotificationWhatsappRecipients?.length ? `<p style="font-size:11px;color:#c33b32;margin-top:3px;">Aucun numéro WhatsApp de réception n’est configuré.</p>` : ''}</div>
        </div>
        ${waVerrou ? trBoutonCanalVerrouille(waEtat, waActive, 'WhatsApp') : `<button type="button" class="toggle ${waActive?'on':''}" role="switch" aria-checked="${waActive?'true':'false'}" aria-label="Activer ou désactiver WhatsApp" onclick="event.stopPropagation();${waActive?'openOrderNotificationDisableConfirm(\'whatsapp\')':'setOrderNotificationChannel(\'whatsapp\')'}"><span class="dot"></span></button>`}
      </div>
      ${trCanalVerrouHtml(waEtat, waActive)}
      ${waActive ? `<div style="border-top:1px solid var(--cream-line);padding:12px 0 4px;">
        <p style="font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:.03em;color:var(--ink-faint);margin-bottom:8px;">Numéros de réception</p>
        ${renderOrderWhatsappRecipientRows()}
      </div>` : ''}
      <div style="border-top:1px solid var(--cream-line);display:flex;align-items:center;justify-content:space-between;gap:10px;padding:10px 0 0;cursor:${gmailActive?'pointer':'default'};" onclick="toggleOrderNotificationGmailDetails(event)">
        <div style="display:flex;align-items:center;gap:10px;min-width:0;">
          <img src="${ORDER_GMAIL_LOGO}" alt="Gmail" style="width:26px;height:26px;object-fit:contain;border-radius:7px;flex:0 0 26px;">
          <div><p style="font-size:13px;font-weight:700;">Gmail</p><p style="font-size:11px;color:var(--ink-faint);">${trCanalLibelleEtat(gmailEtat, gmailActive)}</p></div>
        </div>
        ${gmailVerrou ? trBoutonCanalVerrouille(gmailEtat, gmailActive, 'Gmail') : `<button type="button" class="toggle ${gmailActive?'on':''}" role="switch" aria-checked="${gmailActive?'true':'false'}" aria-label="Activer ou désactiver Gmail" onclick="event.stopPropagation();${gmailActive?'openOrderNotificationDisableConfirm(\'email\')':'setOrderNotificationChannel(\'email\')'}"><span class="dot"></span></button>`}
      </div>
      ${trCanalVerrouHtml(gmailEtat, gmailActive)}
      ${gmailActive ? `<div id="orderNotificationGmailDetails" class="hidden" style="margin-top:7px;padding:9px 11px;border:1px solid var(--cream-line);border-radius:10px;background:rgba(255,255,255,.58);">
        <p style="font-size:11px;color:var(--ink-faint);margin-bottom:3px;">Adresse de réception</p>
        <p style="font-size:12.5px;font-weight:600;overflow-wrap:anywhere;">${escapeHtml(RESTAURANT.orderNotificationEmail || currentUser?.email || 'Adresse e-mail non disponible')}</p>
      </div>` : ''}
    </div>
  </div>`;
}

async function requestOrderNotificationEmailChange(){
  if(!RESTAURANT.id) return;
  const input = document.getElementById('orderNotifyEmail');
  const email = (input?.value || '').trim().toLowerCase();
  if(!/^\S+@\S+\.\S+$/.test(email)){ toast('Adresse e-mail invalide.'); return; }
  const {data,error} = await supabaseClient.functions.invoke('manage-order-email', {
    body:{ action:'request', restaurant_id:RESTAURANT.id, email }
  });
  if(error || data?.error){ toast(data?.error || error?.message || 'Impossible d’envoyer le code.'); return; }
  RESTAURANT.orderNotificationEmailPending = email;
  renderDashSection('settings');
  toast('Code envoyé. Vérifiez cette adresse e-mail.');
}

async function verifyOrderNotificationEmail(){
  if(!RESTAURANT.id || !RESTAURANT.orderNotificationEmailPending) return;
  const code = (document.getElementById('orderNotifyCode')?.value || '').replace(/\D/g,'').slice(0,8);
  if(code.length !== 8){ toast('Entrez le code à 8 chiffres.'); return; }
  const {data,error} = await supabaseClient.functions.invoke('manage-order-email', {
    body:{ action:'verify', restaurant_id:RESTAURANT.id, code }
  });
  if(error || data?.error){ toast(data?.error || error?.message || 'Code incorrect ou expiré.'); return; }
  RESTAURANT.orderNotificationEmail = RESTAURANT.orderNotificationEmailPending;
  RESTAURANT.orderNotificationEmailVerified = true;
  RESTAURANT.orderNotificationEmailPending = '';
  renderDashSection('settings');
  toast('Adresse de réception vérifiée.');
}

async function saveSettings(){
  const nameEl = document.getElementById('setName');
  if(nameEl){ RESTAURANT.name = nameEl.value.trim() || RESTAURANT.name; applyRestaurantName(RESTAURANT.name); }
  const typeEl = document.getElementById('setType'); if(typeEl) RESTAURANT.type = typeEl.value;
  const phoneCountry = document.getElementById('setPhoneCountry')?.value || '+221';
  const phoneLocal = document.getElementById('setPhoneLocal')?.value || '';
  RESTAURANT.phone = composeTerangaPhone(phoneCountry,phoneLocal);
  const cityEl = document.getElementById('setCity'); if(cityEl) RESTAURANT.city = cityEl.value;
  const addrEl = document.getElementById('setAddress'); if(addrEl) RESTAURANT.address = addrEl.value;
  const heroTitleEl = document.getElementById('setHeroTitle'); if(heroTitleEl) RESTAURANT.heroTitle = heroTitleEl.value.trim();
  const heroSubtitleEl = document.getElementById('setHeroSubtitle'); if(heroSubtitleEl) RESTAURANT.heroSubtitle = heroSubtitleEl.value.trim();
  const feeEl = document.getElementById('setDeliveryFee'); if(feeEl) RESTAURANT.delivery.fee = Number(feeEl.value)||0;
  if(Array.isArray(RESTAURANT.delivery.zones) && RESTAURANT.delivery.zones.length===1 && RESTAURANT.delivery.zones[0].id==='zone-general'){ RESTAURANT.delivery.zones[0].fee=RESTAURANT.delivery.fee; }
  const minEl = document.getElementById('setDeliveryMin'); if(minEl) RESTAURANT.delivery.min = Number(minEl.value)||0;
  const expressFeeEl = document.getElementById('setExpressFee'); if(expressFeeEl) RESTAURANT.delivery.modes.express.fee = Number(expressFeeEl.value)||0;
  renderStorefrontHero();
  const saved = await persistRestaurant();
  if(saved){
    if(settingsTab==='Livraison') await persistRestaurantSetupMeta({deliveryConfigured:true});
    renderDashSection('settings');
    toast('Modifications enregistrées — visibles sur votre site public.');
  }
}
function applyRestaurantVisuals(){ renderDashSection('settings'); renderSidebarLogo(); if(state.view==='storefront') renderStorefrontHero(); persistRestaurant(); }

async function optimizeGalleryPhoto(dataUrl, maxSide=1600, quality=0.84){
  // Déjà optimisée et envoyée dans Storage (URL) : ne pas la redessiner dans un canvas.
  if(!/^data:/i.test(String(dataUrl||''))) return dataUrl;
  return new Promise((resolve)=>{
    try{
      const img=new Image();
      img.onload=()=>{
        const srcW=img.naturalWidth||img.width||1;
        const srcH=img.naturalHeight||img.height||1;
        const scale=Math.min(1, maxSide/Math.max(srcW,srcH));
        const w=Math.max(1,Math.round(srcW*scale));
        const h=Math.max(1,Math.round(srcH*scale));
        const canvas=document.createElement('canvas');
        canvas.width=w; canvas.height=h;
        const ctx=canvas.getContext('2d');
        if(!ctx){ resolve(dataUrl); return; }
        ctx.drawImage(img,0,0,w,h);
        resolve(canvas.toDataURL('image/jpeg',quality));
      };
      img.onerror=()=>resolve(dataUrl);
      img.src=dataUrl;
    }catch(e){ resolve(dataUrl); }
  });
}

async function addGalleryPhotos(){
  const existing=Array.isArray(RESTAURANT.galleryPhotos)?RESTAURANT.galleryPhotos.filter(Boolean):[];
  const remaining=Math.max(0,3-existing.length);
  if(!remaining){ toast('Vous avez déjà ajouté 3 photos supplémentaires.'); return; }
  triggerMultipleImagePicker(remaining,async(dataUrls)=>{
    const optimized=[];
    for(const dataUrl of dataUrls) optimized.push(await optimizeGalleryPhoto(dataUrl));
    RESTAURANT.galleryPhotos=existing.concat(optimized).filter(Boolean).slice(0,3);
    RESTAURANT.social.galleryPhotos=RESTAURANT.galleryPhotos.slice();
    renderDashSection('settings');
    if(state.view==='storefront') renderStorefrontHero();
    await persistRestaurant();
    toast(`${optimized.length} photo${optimized.length>1?'s':''} supplémentaire${optimized.length>1?'s':''} ajoutée${optimized.length>1?'s':''}.`);
  }, 'galerie');
}
function pickGalleryPhoto(index){
  const slot=Number(index);
  if(!Number.isInteger(slot)||slot<0||slot>2) return;
  triggerImagePicker(async (dataUrl)=>{
    const optimized=await optimizeGalleryPhoto(dataUrl);
    if(!Array.isArray(RESTAURANT.galleryPhotos)) RESTAURANT.galleryPhotos=[];
    RESTAURANT.galleryPhotos[slot]=optimized;
    RESTAURANT.galleryPhotos=RESTAURANT.galleryPhotos.filter(Boolean).slice(0,3);
    RESTAURANT.social.galleryPhotos=RESTAURANT.galleryPhotos.slice();
    renderDashSection('settings');
    if(state.view==='storefront') renderStorefrontHero();
    await persistRestaurant();
    toast('Photo supplémentaire mise à jour.');
  }, 'galerie');
}
function removeGalleryPhoto(index){
  const slot=Number(index);
  if(!Number.isInteger(slot)||slot<0||slot>2) return;
  RESTAURANT.galleryPhotos=(RESTAURANT.galleryPhotos||[]).filter((_,i)=>i!==slot).filter(Boolean).slice(0,3);
  RESTAURANT.social.galleryPhotos=RESTAURANT.galleryPhotos.slice();
  renderDashSection('settings');
  if(state.view==='storefront') renderStorefrontHero();
  persistRestaurant();
  toast('Photo supplémentaire supprimée.');
}

function pickLogo(){
  triggerImagePicker((dataUrl)=>{
    RESTAURANT.logoDataUrl = dataUrl;
    applyRestaurantVisuals();
    toast('Logo mis à jour.');
  }, 'logo');
}
function pickCover(){
  triggerImagePicker((dataUrl)=>{
    RESTAURANT.coverDataUrl = dataUrl;
    applyRestaurantVisuals();
    toast('Couverture mise à jour.');
  }, 'couverture');
}
let abonPaymentMethod = '';
let abonCustomerName = '';
let abonCustomerPhone = '';


/* Intention de changement de forfait : conservée localement pendant qu'une
   tentative PayTech précédente doit encore être réconciliée. Elle ne crée pas
   de paiement et ne remplace jamais le montant calculé par le serveur. */
const TR_PAYTECH_PENDING_INTENT_PREFIX = 'tr_paytech_pending_plan_intent_v1:';
function trPayTechPendingIntentStorageKey(restaurantId){
  return TR_PAYTECH_PENDING_INTENT_PREFIX + String(restaurantId || '');
}
function trSavePendingPayTechPlanIntent(restaurantId, plan, cycle, ambassadorCode=''){
  const normalizedPlan = String(plan || '').toLowerCase();
  const normalizedCycle = String(cycle || '').toLowerCase();
  if(!restaurantId || !['starter','pro'].includes(normalizedPlan) || !['monthly','annual'].includes(normalizedCycle)) return false;
  let code = String(ambassadorCode || '').toUpperCase().replace(/\s+/g,'').slice(0,24);
  if(!code){try{code=String(window.sessionStorage.getItem('tr_ambassador_checkout_code_v1')||'').toUpperCase().replace(/\s+/g,'').slice(0,24);}catch{}}
  const intent = {version:1,restaurant_id:String(restaurantId),plan:normalizedPlan,cycle:normalizedCycle,ambassador_code:code,saved_at:Date.now()};
  const key = trPayTechPendingIntentStorageKey(restaurantId);
  const serialized = JSON.stringify(intent);
  try{window.localStorage.setItem(key,serialized);return true;}catch{}
  try{window.sessionStorage.setItem(key,serialized);return true;}catch{}
  return false;
}
function trReadPendingPayTechPlanIntent(restaurantId){
  if(!restaurantId)return null;
  const key=trPayTechPendingIntentStorageKey(restaurantId);
  let serialized='';
  try{serialized=window.localStorage.getItem(key)||'';}catch{}
  if(!serialized){try{serialized=window.sessionStorage.getItem(key)||'';}catch{}}
  if(!serialized)return null;
  try{
    const value=JSON.parse(serialized);
    const valid=value&&value.version===1&&String(value.restaurant_id)===String(restaurantId)
      &&['starter','pro'].includes(String(value.plan))&&['monthly','annual'].includes(String(value.cycle))
      &&Number.isFinite(Number(value.saved_at))&&Date.now()-Number(value.saved_at)<=30*24*60*60*1000;
    if(!valid){trClearPendingPayTechPlanIntent(restaurantId);return null;}
    return value;
  }catch{trClearPendingPayTechPlanIntent(restaurantId);return null;}
}
function trClearPendingPayTechPlanIntent(restaurantId){
  if(!restaurantId)return;
  const key=trPayTechPendingIntentStorageKey(restaurantId);
  try{window.localStorage.removeItem(key);}catch{}
  try{window.sessionStorage.removeItem(key);}catch{}
}
function trRestorePendingPayTechPlanIntent(){
  const restaurantId=String(RESTAURANT?.id||'');
  const intent=trReadPendingPayTechPlanIntent(restaurantId);
  if(!intent)return null;
  if(abonSelectedPlan===null)abonSelectedPlan=String(intent.plan);
  if(abonSelectedCycle===null)abonSelectedCycle=String(intent.cycle);
  if(intent.ambassador_code){try{window.sessionStorage.setItem('tr_ambassador_checkout_code_v1',String(intent.ambassador_code));}catch{}}
  return intent;
}
function trRememberSelectedPayTechPlanIntent(){
  const restaurantId=String(RESTAURANT?.id||'');
  if(!restaurantId)return;
  trSavePendingPayTechPlanIntent(restaurantId,abonSelectedPlan,abonSelectedCycle,'');
}
function trClearIntentIfPayTechReportsPreviousPaymentPaid(data,restaurantId){
  if(String(data?.code||'')==='PREVIOUS_CHECKOUT_PROVIDER_PAID'||String(data?.checkout_state||'')==='confirmed'){
    trClearPendingPayTechPlanIntent(restaurantId);
  }
}

const SUBSCRIPTION_STATUS_LABELS = {
  trialing:"Essai gratuit", active:"Actif", cancelled:"Annulé", expired:"Expiré", pending_payment:"En attente de paiement",
};
const SUBSCRIPTION_STATUS_TONE = {
  trialing:'pill-amber', active:'pill-forest', cancelled:'pill-neutral', expired:'pill-terracotta', pending_payment:'pill-amber',
};

function trSubscriptionRenewalAvailable(){
  const status = computeEffectiveSubscriptionStatus();
  if(!['starter','pro'].includes(state.plan)) return false;
  return status==='expired' ||
    (status==='cancelled' && (!RESTAURANT.currentPeriodEnd || periodDaysRemaining()<=7)) ||
    (status==='active' && !!RESTAURANT.currentPeriodEnd && periodDaysRemaining()<=7);
}

function trPrepareSubscriptionRenewal(){
  const card = document.getElementById('abonCard');
  if(!card) return;
  abonSelectedPlan = ['starter','pro'].includes(state.plan) ? state.plan : 'starter';
  abonSelectedCycle = RESTAURANT.billingCycle==='annual' ? 'annual' : 'monthly';
  trRememberSelectedPayTechPlanIntent();
  card.innerHTML = abonCardHtml();
  card.scrollIntoView({behavior:'smooth',block:'start'});
}

function trPayTechActionLabel(plan, amount){
  const renewal = trSubscriptionRenewalAvailable() && String(plan)===String(state.plan);
  const label = renewal ? 'Renouveler mon abonnement — ' + fmt(amount) : 'Payer ' + fmt(amount);
  return `${ic('externalLink',15)} ${label}`;
}

function dashAbonnement(){
  abonPaymentMethod = '';
  trRestorePendingPayTechPlanIntent();
  if(abonSelectedPlan===null) abonSelectedPlan = (state.plan==='starter'||state.plan==='pro') ? state.plan : 'starter';
  if(abonSelectedCycle===null) abonSelectedCycle = RESTAURANT.billingCycle==='annual' ? 'annual' : 'monthly';
  const status = computeEffectiveSubscriptionStatus();
  const paidActive = isPaidPlanActive();
  const renewalDue = trSubscriptionRenewalAvailable();
  const planName = state.plan==='pro' ? 'Premium' : state.plan==='starter' ? 'Starter' : 'Gratuit';
  const planLabel = (state.plan==='starter'||state.plan==='pro') && !paidActive ? `${planName} (en attente de paiement)` : planName;
  return `
  
  <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;margin-bottom:4px;">
    <h1 class="font-display" style="font-size:22px;margin:0;">Abonnement</h1>
    <button type="button" aria-label="Descendre vers les offres" title="Voir les offres" onclick="document.getElementById('abonCard')?.scrollIntoView({behavior:'smooth',block:'start'});" style="width:32px;height:32px;border-radius:999px;border:1px solid var(--cream-line);background:#fff;color:var(--amber-deep);display:inline-flex;align-items:center;justify-content:center;cursor:pointer;">${ic('chevronDown',17,{stroke:'var(--amber-deep)'})}</button>
  </div>
  <p style="font-size:13px;color:var(--ink-soft);margin-bottom:18px;">Gérez le forfait de <span class="resto-name">${escapeHtml(RESTO_NAME)}</span>.</p>
  <div class="card" style="padding:18px;max-width:560px;margin-bottom:16px;">
    <div class="flex justify-between items-center">
      <div><p style="font-size:12px;color:var(--ink-soft);">Forfait actuel</p><p class="font-display" style="font-size:19px;">${planLabel}</p></div>
      <span class="pill ${SUBSCRIPTION_STATUS_TONE[status]||'pill-neutral'}">${SUBSCRIPTION_STATUS_LABELS[status]||status}</span>
    </div>
    <p style="font-size:11.5px;color:var(--ink-faint);margin-top:10px;">
      ${(state.plan==='starter'||state.plan==='pro') && !paidActive ? `${planName} sélectionné mais pas encore payé — aucune fonctionnalité payante n'est débloquée. Terminez le paiement PayTech ci-dessous pour l'activer réellement.`
        : status==='trialing' ? `Fin de l'essai dans ${trialDaysRemaining()} jour${trialDaysRemaining()>1?'s':''}.`
        : status==='active' ? `Accès valide encore ${periodDaysRemaining()} jour${periodDaysRemaining()>1?'s':''}.`
        : status==='cancelled' ? `Annulé — accès encore valide ${periodDaysRemaining()} jour${periodDaysRemaining()>1?'s':''}, puis passera automatiquement en Expiré.`
        : `Votre accès complet est suspendu. Choisissez un forfait ci-dessous pour le rétablir.`}
    </p>
    ${renewalDue ? `<button type="button" class="btn btn-secondary btn-sm" style="margin-top:12px;" onclick="trPrepareSubscriptionRenewal()">Renouveler mon abonnement</button>` : ''}
  </div>
  <div class="card" style="padding:18px;max-width:560px;margin-bottom:16px;" id="abonCard">${abonCardHtml()}</div>
  <div class="card" style="padding:18px;max-width:560px;" id="paymentsHistoryCard">${paymentsHistoryHtml()}</div>`;
}

function abonCardHtml(){
  if(abonSelectedCycle===null) abonSelectedCycle = RESTAURANT.billingCycle==='annual' ? 'annual' : 'monthly';
  const cycle = abonSelectedCycle==='annual' ? 'annual' : 'monthly';
  const freeForbidden = hasEverPaidSubscription();
  const price = priceForPlanCycle(abonSelectedPlan, cycle);
  if(!abonCustomerName) abonCustomerName = String(currentUser?.user_metadata?.full_name || currentUser?.user_metadata?.name || '');
  if(!abonCustomerPhone) abonCustomerPhone = String(RESTAURANT?.phone||'').replace(/\D/g,'');
  return `
  <p style="font-size:13.5px;font-weight:600;margin-bottom:10px;">Choisir un forfait</p>
  <div class="grid" style="grid-template-columns:1fr 1fr 1fr;gap:10px;margin-bottom:14px;">
    <button ${freeForbidden?'disabled title="Le forfait Gratuit n’est plus disponible après un premier paiement Starter ou Premium."':''} onclick="${freeForbidden?'return false;':"abonSelectedPlan='free';trClearPendingPayTechPlanIntent(RESTAURANT.id);document.getElementById('abonCard').innerHTML=abonCardHtml();"}" style="border:2px solid ${abonSelectedPlan==='free'?'var(--amber-deep)':'var(--cream-line)'};${abonSelectedPlan==='free'?'background:rgba(232,135,30,.05);':''}${freeForbidden?'opacity:.55;cursor:not-allowed;':''}border-radius:14px;padding:12px;text-align:left;">
      <p style="font-size:13px;font-weight:600;">Gratuit</p><p style="font-size:11.5px;color:var(--ink-faint);">0 FCFA</p></button>
    <button onclick="abonSelectedPlan='starter';trRememberSelectedPayTechPlanIntent();document.getElementById('abonCard').innerHTML=abonCardHtml();" style="border:2px solid ${abonSelectedPlan==='starter'?'var(--amber-deep)':'var(--cream-line)'};${abonSelectedPlan==='starter'?'background:rgba(232,135,30,.05);':''}border-radius:14px;padding:12px;text-align:left;">
      <p style="font-size:13px;font-weight:600;">Starter</p><p style="font-size:11.5px;color:var(--ink-faint);">${fmt(STARTER_PRICE)}/mois</p></button>
    <button onclick="abonSelectedPlan='pro';trRememberSelectedPayTechPlanIntent();document.getElementById('abonCard').innerHTML=abonCardHtml();" style="border:2px solid ${abonSelectedPlan==='pro'?'var(--amber-deep)':'var(--cream-line)'};${abonSelectedPlan==='pro'?'background:rgba(232,135,30,.05);':''}border-radius:14px;padding:12px;text-align:left;">
      <p style="font-size:13px;font-weight:600;">Premium</p><p style="font-size:11.5px;color:var(--ink-faint);">${fmt(PREMIUM_PRICE)}/mois</p></button>
  </div>
  <div style="display:flex;align-items:center;justify-content:center;gap:10px;margin:0 0 16px;background:#fff;border:1px solid var(--cream-line);border-radius:999px;padding:5px;box-shadow:0 4px 14px rgba(43,24,16,.06);">
    <button type="button" aria-pressed="${cycle==='monthly'}" onclick="abonSelectedCycle='monthly';trRememberSelectedPayTechPlanIntent();document.getElementById('abonCard').innerHTML=abonCardHtml();" style="border:0;background:${cycle==='monthly'?'var(--amber-deep)':'transparent'};color:${cycle==='monthly'?'#fff':'#000'};border-radius:999px;padding:11px 22px;font-size:14px;font-weight:700;cursor:pointer;">Mensuel</button>
    <button type="button" aria-pressed="${cycle==='annual'}" onclick="abonSelectedCycle='annual';trRememberSelectedPayTechPlanIntent();document.getElementById('abonCard').innerHTML=abonCardHtml();" style="border:0;background:${cycle==='annual'?'var(--amber-deep)':'transparent'};color:${cycle==='annual'?'#fff':'#000'};border-radius:999px;padding:11px 22px;font-size:14px;font-weight:700;cursor:pointer;display:flex;align-items:center;gap:7px;">Annuel <span style="border:1px solid ${cycle==='annual'?'#008000':'rgba(255,255,255,.45)'};border-radius:999px;padding:4px 9px;font-size:11px;font-weight:700;color:#008000;">Économisez 16 %</span></button>
  </div>
  ${(abonSelectedPlan==='starter'||abonSelectedPlan==='pro') ? `
  <div style="margin-bottom:16px;">
    <p class="field-label">Choisissez votre moyen de paiement</p>
    <div style="display:flex;align-items:center;justify-content:center;gap:12px;">
      ${[['Wave','wave'],['Orange Money','orange_money']].map(([label,key])=>`<button type="button" aria-label="Payer avec ${label}" aria-pressed="${abonPaymentMethod===label?'true':'false'}" onclick="abonPaymentMethod='${label}';document.getElementById('abonCard').innerHTML=abonCardHtml();" style="width:132px;height:132px;flex:0 0 132px;box-sizing:border-box;border:2px solid ${abonPaymentMethod===label?'var(--amber-deep)':'var(--cream-line)'};${abonPaymentMethod===label?'background:rgba(232,135,30,.05);':''}border-radius:14px;padding:8px;display:flex;align-items:center;justify-content:center;cursor:pointer;">${mobileSubscriptionPaymentLogo(key,label)}</button>`).join('')}
    </div>
  </div>
  <div class="flex-col gap-2" style="margin-bottom:18px;">
    <div><label class="field-label">Nom complet</label><input class="field-input" autocomplete="name" value="${escapeAttr(abonCustomerName)}" oninput="abonCustomerName=this.value"></div>
    <div><label class="field-label">Téléphone</label><input class="field-input" type="tel" inputmode="numeric" autocomplete="tel" value="${escapeAttr(abonCustomerPhone)}" oninput="this.value=this.value.replace(/\D/g,'');abonCustomerPhone=this.value"></div>
  </div>
  <div class="card" style="padding:14px 16px;margin-bottom:16px;background:rgba(232,135,30,.08);border:1.5px dashed var(--amber);">
    <p style="font-size:12.5px;color:var(--amber-ink);display:flex;align-items:center;gap:8px;">${ic('shield',15)}<b>Paiement immédiat et sécurisé via PayTech.</b></p>
    <p id="abonPaymentDescription" style="font-size:12px;color:var(--ink-soft);margin-top:6px;">Vous allez être redirigé vers PayTech pour régler ${fmt(price)} ${cycle==='annual'?'/an':'/mois'}. Ce forfait ne s'active qu'après confirmation réelle du paiement — jamais avant, jamais automatiquement. Aucun essai gratuit sur Starter ou Premium.</p>
  </div>
  <div style="border-top:1px solid var(--cream-line);padding-top:14px;">
    <div style="margin-bottom:14px;"><p style="font-size:11px;color:var(--ink-faint);">Total</p><p id="abonTotalAmountDisplay" class="font-tabular font-display" style="font-size:22px;">${fmt(price)} ${cycle==='annual'?'/ an':'/mois'}</p></div>
    <button id="paytechBtn" class="btn btn-secondary btn-lg" style="width:100%;" onclick="abonApplyPlan()">${trPayTechActionLabel(abonSelectedPlan, price)}</button>
     <div id="paytechInlineStatus" role="status" aria-live="polite" hidden style="margin-top:10px;padding:10px 12px;border-radius:10px;font-size:13px;line-height:1.45;font-weight:600;overflow-wrap:anywhere;"></div>
  </div>` : `
  <div class="flex items-center justify-between" style="border-top:1px solid var(--cream-line);padding-top:14px;">
    <p style="font-size:12px;color:var(--ink-soft);">${freeForbidden?'Le forfait Gratuit n’est plus disponible après un paiement Starter ou Premium.':'Aucun paiement requis pour le forfait Gratuit.'}</p>
    <button class="btn btn-secondary" onclick="abonApplyPlan()" ${(state.plan==='free'||freeForbidden)?'disabled':''}>${state.plan==='free'?'Forfait actuel':freeForbidden?'Gratuit indisponible':'Passer en Gratuit'}</button>
  </div>`}`;
}

function paymentsHistoryHtml(){
  if(!paymentsHistory.length){
    return `<p style="font-size:12.5px;color:var(--ink-faint);">Aucun paiement PayTech pour le moment.</p>`;
  }
  return `<p style="font-size:13.5px;font-weight:600;margin-bottom:10px;">Historique des paiements PayTech</p>` +
    paymentsHistory.map(p=>`<div class="flex items-center justify-between" style="padding:8px 0;border-top:1px solid var(--cream-line);">
      <div><p style="font-size:13px;">${fmt(p.amount)} — ${p.billing_cycle==='annual'?'Annuel':'Mensuel'}</p><p style="font-size:11px;color:var(--ink-faint);">${timeAgo(new Date(p.created_at))}</p></div>
      <span class="pill ${p.status==='confirmed'?'pill-forest':p.status==='failed'?'pill-terracotta':'pill-amber'}">${p.status==='confirmed'?'Confirmé':p.status==='failed'?'Échoué':'En attente'}</span>
    </div>`).join('');
}

async function abonApplyPlan(){
  if(abonSelectedPlan === 'free'){
    if(hasEverPaidSubscription()){
      abonSelectedPlan = (state.plan==='starter'||state.plan==='pro') ? state.plan : 'starter';
      renderDashSection('abonnement');
      renderPlanBadgeAndBanner();
      toast('Le forfait Gratuit n’est plus disponible après un premier paiement Starter ou Premium.', true);
      return;
    }
    state.plan = 'free';
    renderDashSection('abonnement');
    renderPlanBadgeAndBanner();
    await persistRestaurant();
    toast('Forfait Gratuit appliqué.');
    return;
  }
  // Starter/Premium ne sont JAMAIS activés ici directement — uniquement
  // après confirmation réelle du paiement par PayTech (voir
  // startPayTechCheckout et la fonction Edge paytech-webhook, qui seule
  // met subscription_status à 'active').
  await startPayTechCheckout(abonSelectedPlan);
}

/* ---------------- Identifiant stable pour les reprises PayTech ----------------
   Le même UUID est conservé au-delà d'un rechargement et, si le navigateur le
   permet, après fermeture/réouverture. Seul cet identifiant non secret est stocké
   côté navigateur — jamais l'URL de checkout ou le token PayTech.
   Il est supprimé uniquement après une réponse serveur terminale confirmée/rejetée. */
const trPayTechAttemptKeyPrefix = 'tr_paytech_checkout_v1:';
const trPayTechAttemptMemory = new Map();
const TR_PAYTECH_ATTEMPT_UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
function trPayTechNewAttemptUuid(){
  if(window.crypto && typeof window.crypto.randomUUID === 'function') return window.crypto.randomUUID();
  if(!window.crypto || typeof window.crypto.getRandomValues !== 'function') throw new Error('Génération sécurisée d’identifiant indisponible.');
  const bytes = window.crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0,8)}-${hex.slice(8,12)}-${hex.slice(12,16)}-${hex.slice(16,20)}-${hex.slice(20)}`;
}
function trPayTechAttemptStorageKey(restaurantId, plan, cycle, ambassadorCode=''){
  const base = `${trPayTechAttemptKeyPrefix}${String(restaurantId)}:${String(plan).toLowerCase()}:${String(cycle).toLowerCase()}`;
  const code = String(ambassadorCode||'').toUpperCase().replace(/\s+/g,'').slice(0,24);
  return code ? `${base}:ambassador:${encodeURIComponent(code)}` : base;
}
function getPayTechCheckoutAttemptKey(restaurantId, plan, cycle, ambassadorCode=''){
  const scope = trPayTechAttemptStorageKey(restaurantId, plan, cycle, ambassadorCode);
  const cached = trPayTechAttemptMemory.get(scope);
  if(cached && TR_PAYTECH_ATTEMPT_UUID_RE.test(cached)) return cached;
  let saved = '';
  try { saved = window.localStorage.getItem(scope) || ''; } catch { /* stockage persistant indisponible */ }
  // Migration transparente des clés créées par V4 dans sessionStorage.
  if(!TR_PAYTECH_ATTEMPT_UUID_RE.test(saved)){
    try {
      const legacy = window.sessionStorage.getItem(scope) || '';
      if(TR_PAYTECH_ATTEMPT_UUID_RE.test(legacy)){
        saved = legacy;
        try { window.localStorage.setItem(scope, saved); } catch { /* sessionStorage reste le fallback */ }
      }
    } catch { /* sessionStorage peut être bloqué */ }
  }
  if(TR_PAYTECH_ATTEMPT_UUID_RE.test(saved)){
    trPayTechAttemptMemory.set(scope, saved);
    return saved;
  }
  const fresh = trPayTechNewAttemptUuid();
  trPayTechAttemptMemory.set(scope, fresh);
  try { window.localStorage.setItem(scope, fresh); }
  catch { try { window.sessionStorage.setItem(scope, fresh); } catch { /* fallback mémoire pour cette page */ } }
  return fresh;
}
function clearPayTechCheckoutAttemptKey(restaurantId, plan, cycle, ambassadorCode=''){
  const scope = trPayTechAttemptStorageKey(restaurantId, plan, cycle, ambassadorCode);
  trPayTechAttemptMemory.delete(scope);
  try { window.localStorage.removeItem(scope); } catch { /* stockage persistant indisponible */ }
  try { window.sessionStorage.removeItem(scope); } catch { /* ancienne clé V4, si présente */ }
}
function trPayTechSetInlineStatus(message, kind='error'){
  const el=document.getElementById('paytechInlineStatus');
  const text=String(message||'').trim();
  if(!el){ if(text) toast(text); return; }
  if(!text){el.hidden=true;el.textContent='';return;}
  el.hidden=false;
  el.textContent=text;
  const styles={
    error:{background:'#fef2f2',color:'#b91c1c',border:'1px solid #fecaca'},
    success:{background:'#f0fdf4',color:'#15803d',border:'1px solid #bbf7d0'},
    info:{background:'#eff6ff',color:'#1d4ed8',border:'1px solid #bfdbfe'}
  };
  const st=styles[kind]||styles.error;
  el.style.background=st.background;el.style.color=st.color;el.style.border=st.border;
}
function trPayTechNotice(message, kind='error'){
  const safeMessage=String(message||'').replace(/\bPayTech\b/gi,'le service de paiement').replace(/\bPaytec\b/gi,'le service de paiement').trim();
  trPayTechSetInlineStatus(safeMessage,kind);
  if(safeMessage) toast(safeMessage);
}
function trShowPayTechConfirmation(message,onConfirm){
  const previous=document.getElementById('trPayTechConfirmOverlay');
  if(previous)previous.remove();
  const overlay=document.createElement('div');
  overlay.id='trPayTechConfirmOverlay';
  overlay.setAttribute('role','dialog');overlay.setAttribute('aria-modal','true');
  overlay.setAttribute('aria-labelledby','trPayTechConfirmTitle');
  overlay.style.cssText='position:fixed;inset:0;z-index:2147483001;background:rgba(8,14,28,.76);display:flex;align-items:center;justify-content:center;padding:12px;box-sizing:border-box;';
  const panel=document.createElement('div');
  panel.style.cssText='position:relative;width:min(100%,520px);max-height:92dvh;overflow:auto;background:#fff;border-radius:18px;padding:22px;box-sizing:border-box;box-shadow:0 24px 80px rgba(0,0,0,.28);font-family:inherit;color:#172033;';
  const close=document.createElement('button');
  close.type='button';close.setAttribute('aria-label','Fermer et annuler');close.textContent='×';
  close.style.cssText='position:absolute;top:10px;right:12px;width:42px;height:42px;border:0;border-radius:50%;background:#fee2e2;color:#991b1b;font-size:32px;line-height:1;cursor:pointer;font-weight:700;';
  const title=document.createElement('h2');title.id='trPayTechConfirmTitle';title.textContent='Confirmer la nouvelle tentative';
  title.style.cssText='margin:0 48px 10px 0;font-size:20px;line-height:1.3;font-weight:800;color:#111827;';
  const body=document.createElement('p');body.textContent=message;
  body.style.cssText='margin:0 0 18px;font-size:14px;line-height:1.6;color:#4b5563;overflow-wrap:anywhere;';
  const actions=document.createElement('div');actions.style.cssText='display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px;';
  const cancel=document.createElement('button');cancel.type='button';cancel.textContent='Annuler';
  cancel.style.cssText='min-height:48px;padding:12px;border-radius:10px;border:1px solid #cbd5e1;background:#fff;color:#172033;font-weight:800;cursor:pointer;';
  const confirm=document.createElement('button');confirm.type='button';confirm.textContent='Confirmer';
  confirm.style.cssText='min-height:48px;padding:12px;border-radius:10px;border:1px solid #b91c1c;background:#b91c1c;color:#fff;font-weight:800;cursor:pointer;';
  const closeModal=()=>{overlay.remove();document.removeEventListener('keydown',onKeyDown);};
  const onKeyDown=event=>{if(event.key==='Escape')closeModal();};
  close.addEventListener('click',closeModal);cancel.addEventListener('click',closeModal);
  overlay.addEventListener('click',event=>{if(event.target===overlay)closeModal();});
  confirm.addEventListener('click',async()=>{closeModal();await onConfirm();});
  actions.append(cancel,confirm);panel.append(close,title,body,actions);overlay.append(panel);
  document.body.append(overlay);document.addEventListener('keydown',onKeyDown);
  confirm.focus();
}

function explainPayTechCheckoutFailure(data, error, restaurantId, plan, cycle, fallbackMessage, ambassadorCode=''){
  const state = String(data?.checkout_state || '');
  if(state === 'rejected' || state === 'confirmed'){
    clearPayTechCheckoutAttemptKey(restaurantId, plan, cycle, ambassadorCode);
    trPayTechNotice(String(data?.error || (state === 'confirmed' ? 'Cette tentative est déjà confirmée. Vérifiez votre abonnement.' : fallbackMessage)), state === 'confirmed' ? 'success' : 'error');
    return;
  }
  if(['indeterminate','submitting','ready','unknown'].includes(state) || (!data && error)){
    const reference = String(data?.ref_command || '').trim();
    const detail = String(data?.error || '').trim();
    const fallback = 'La connexion a été interrompue ou le résultat du paiement reste incertain. Aucun nouveau paiement ne sera lancé tant que la tentative précédente n’aura pas été vérifiée.';
    const suffix = reference && !detail.includes(reference) ? ` Référence : ${reference}.` : '';
    trPayTechNotice(`${detail || fallback}${suffix}`,'error');
    return;
  }
  toast(fallbackMessage);
}

/* ---------------- Choix entre reprise et nouvelle offre ----------------
   Exactement deux boutons visibles. « Reprendre » ouvre directement l'URL stockée,
   sans appel serveur ni nouvelle tentative. « Payer » demande une nouvelle référence;
   la fermeture de l'ancienne page est tentée au mieux, sans bloquer le nouveau choix. */
function trShowPendingPayTechChoice(data, requestedOffer){
  const oldUrl=isSafeHttpUrl(data?.previous_checkout_url)?String(data.previous_checkout_url).trim():'';
  const oldPlanRaw=String(data?.previous_plan||'starter').toLowerCase();
  const oldPlan=oldPlanRaw==='pro'||oldPlanRaw==='premium'?'Premium':'Starter';
  const oldAmount=Number(data?.previous_amount);
  const oldAmountText=Number.isSafeInteger(oldAmount)&&oldAmount>=0?`${fmt(oldAmount)} FCFA`:'montant à vérifier';
  const newPlanRaw=String(requestedOffer?.plan||abonSelectedPlan||'starter').toLowerCase();
  const newPlan=newPlanRaw==='pro'||newPlanRaw==='premium'?'Premium':'Starter';
  const newCycle=String(requestedOffer?.cycle||abonSelectedCycle||'monthly').toLowerCase()==='annual'?'annuel':'mensuel';
  const newAmount=Number(requestedOffer?.requestedAmount);
  const newAmountText=Number.isSafeInteger(newAmount)&&newAmount>=0?`${fmt(newAmount)} FCFA`:'montant à vérifier';
  const requestedPlan=newPlanRaw==='pro'?'pro':'starter';
  const oldRef=String(data?.ref_command||'').trim();
  document.getElementById('trPayTechPendingChoiceOverlay')?.remove();

  const overlay=document.createElement('div');
  overlay.id='trPayTechPendingChoiceOverlay';
  overlay.setAttribute('role','dialog');
  overlay.setAttribute('aria-modal','true');
  overlay.setAttribute('aria-labelledby','trPayTechPendingChoiceTitle');
  overlay.style.cssText='position:fixed;inset:0;z-index:2147483000;background:rgba(8,14,28,.76);display:flex;align-items:center;justify-content:center;padding:12px;box-sizing:border-box;';
  const panel=document.createElement('div');
  panel.style.cssText='position:relative;width:min(100%,520px);max-height:92vh;max-height:92dvh;overflow:auto;background:#fff;border-radius:18px;padding:clamp(16px,4vw,22px);box-sizing:border-box;box-shadow:0 24px 80px rgba(0,0,0,.28);font-family:inherit;color:#172033;';
  const closeButton=document.createElement('button');
  closeButton.type='button';closeButton.setAttribute('aria-label','Fermer la fenêtre');
  closeButton.textContent='×';
  closeButton.style.cssText='position:absolute;top:10px;right:12px;width:42px;height:42px;border:0;border-radius:50%;background:#fee2e2;color:#991b1b;font-size:32px;line-height:1;font-weight:800;cursor:pointer;';
  const title=document.createElement('h2');
  title.id='trPayTechPendingChoiceTitle';
  title.textContent='Choisir le paiement';
  title.style.cssText='margin:0 48px 8px 0;font-size:clamp(18px,4vw,21px);line-height:1.3;font-weight:800;color:#111827;';
  const message=document.createElement('p');
  message.textContent=`Une tentative ${oldPlan} de ${oldAmountText} est encore enregistrée. « Reprendre » rouvre cette tentative sans en créer une autre. « Payer » crée une nouvelle tentative ${newPlan} à ${newAmountText} (${newCycle}), avec une nouvelle référence. La fermeture de l’ancienne page est tentée, mais peut ne pas être confirmée : ne payez pas sur les deux pages.`;
  message.style.cssText='margin:0 0 16px;font-size:13px;line-height:1.55;color:#4b5563;overflow-wrap:anywhere;';
  const actions=document.createElement('div');
  actions.style.cssText=`display:grid;grid-template-columns:${window.matchMedia('(min-width:560px)').matches?'repeat(2,minmax(0,1fr)':'minmax(0,1fr)'};gap:9px;width:100%;`;
  const buttons=[];
  function actionButton(label,variant,handler,disabled=false){
    const button=document.createElement('button');
    button.type='button';button.textContent=label;button.disabled=disabled;
    button.style.cssText='display:flex;align-items:center;justify-content:center;width:100%;min-height:50px;padding:12px 14px;border-radius:10px;font-size:13px;line-height:1.35;font-weight:800;text-align:center;white-space:normal;overflow-wrap:anywhere;cursor:pointer;box-sizing:border-box;touch-action:manipulation;'+(variant==='primary'?'background:#0f1830;color:#fff;border:1px solid #0f1830;':'background:#fff;color:#0f1830;border:1px solid #cbd5e1;')+(disabled?'opacity:.45;cursor:not-allowed;':'');
    button.addEventListener('click',handler);buttons.push(button);return button;
  }
  const setBusy=busy=>buttons.forEach(button=>{button.disabled=busy||button.dataset.done==='true';});
  const resumeButton=actionButton(`Reprendre ${oldPlan} — ${oldAmountText}`,'primary',()=>{
    if(!oldUrl){trPayTechNotice('Le lien de reprise n’est pas disponible. Actualisez la page ou contactez l’assistance.','error');return;}
    window.location.href=oldUrl;
  },!oldUrl);
  // La clé n'est créée que si le bouton Payer est utilisé, puis conservée pour
  // que les clics de reprise après une erreur réseau réutilisent la même requête.
  let switchKey='';
  const payButton=actionButton(`Payer ${newPlan} — ${newAmountText}`,'secondary',()=>{
    if(!oldRef){trPayTechNotice('La référence de l’ancienne tentative est manquante. Actualisez la page puis réessayez.','error');return;}
    trShowPayTechConfirmation(
      `Une tentative ${oldPlan} de ${oldAmountText} est encore enregistrée. Confirmez-vous la création d’une nouvelle tentative ${newPlan} à ${newAmountText} (${newCycle}) ? L’ancienne page peut rester active. Ne validez jamais les deux paiements.`,
      async()=>{
        if(!switchKey){try{switchKey=trPayTechNewAttemptUuid();}catch{switchKey='';}}
        if(!switchKey){trPayTechNotice('Impossible de préparer une référence sécurisée. Actualisez la page puis réessayez.','error');return;}
        setBusy(true);
        try{
          const started=await startPayTechCheckout(requestedPlan,{replaceRefCommand:oldRef,forcedAttemptKey:switchKey});
          if(started){overlay.remove();return;}
        }catch(error){
          console.error('Nouvelle tentative impossible',error);
          trPayTechNotice('Impossible de préparer cette nouvelle offre. Vérifiez l’état du paiement avant de recommencer.','error');
        }finally{
          if(document.body.contains(overlay))setBusy(false);
        }
      }
    );
  },!oldRef);
  const cancelButton=actionButton('Annuler','secondary',()=>closeChoice());
  actions.append(resumeButton,payButton);
  const footerActions=document.createElement('div');
  footerActions.style.cssText='display:flex;justify-content:flex-end;margin-top:10px;';
  footerActions.append(cancelButton);
  panel.append(closeButton,title,message,actions,footerActions);
  overlay.appendChild(panel);
  const closeChoice=()=>{overlay.remove();document.removeEventListener('keydown',onKeyDown);};
  closeButton.addEventListener('click',closeChoice);
  overlay.addEventListener('click',event=>{if(event.target===overlay)closeChoice();});
  const onKeyDown=event=>{if(event.key==='Escape')closeChoice();};
  document.addEventListener('keydown',onKeyDown);
  document.body.appendChild(overlay);
}

/* ---------------- PAYTECH — abonnement du restaurateur à TerangaResto ----------------
   Concerne l'abonnement (Starter ou Premium) du restaurateur envers
   TerangaResto. Ne concerne JAMAIS le paiement des commandes de ses
   propres clients (Wave/Orange Money/espèces — un système entièrement
   séparé, table `orders`, jamais mélangé avec `payments` ci-dessous). */
let paymentsHistory = [];
async function startPayTechCheckout(plan, checkoutOptions={}){
  trPayTechSetInlineStatus('','info');
  const ambassadorCodeForThisCheckout = window.trAmbassadorGetCode ? window.trAmbassadorGetCode('paytechBtn') : '';
  savePayTechReturnSection('abonnement');
  const btn = document.getElementById('paytechBtn');
  const cycle = abonSelectedCycle==='annual' ? 'annual' : 'monthly';
  const checkoutIdempotencyKey = String(checkoutOptions?.forcedAttemptKey||getPayTechCheckoutAttemptKey(RESTAURANT.id, plan, cycle, ambassadorCodeForThisCheckout));
  const price = priceForPlanCycle(plan, cycle);
  const ambassadorOffer = window.trAmbassadorGetOffer ? window.trAmbassadorGetOffer('paytechBtn', ambassadorCodeForThisCheckout, plan, cycle) : {base_amount:price,discount_amount:0,amount:price,offer_quote_checked:!ambassadorCodeForThisCheckout,offer_quote_code:ambassadorCodeForThisCheckout};
  const paymentMethod = String(abonPaymentMethod||'').trim();
  const customerName = String(abonCustomerName||'').trim();
  const customerPhone = String(abonCustomerPhone||'').replace(/\D/g,'');
  const clientDevice = window.matchMedia('(max-width: 900px)').matches ? 'mobile' : 'desktop';
  if(!['Wave','Orange Money'].includes(paymentMethod)){
    toast('Choisissez Wave ou Orange Money pour continuer.');
    return;
  }
  if(btn){ btn.disabled = true; btn.textContent = 'Préparation du paiement PayTech…'; }
  // La session Supabase déjà ouverte est automatiquement jointe à l'appel Edge;
  // aucun aller-retour getSession() supplémentaire n'est nécessaire ici.
  // Appelle la Supabase Edge Function paytech-checkout — jamais PayTech
  // directement depuis le navigateur, et aucune clé PayTech ici (voir
  // supabase/functions/paytech-checkout/index.ts).
  let data, error;
  try {
    const result = await supabaseClient.functions.invoke('paytech-checkout', {
      body: {
        action: checkoutOptions?.replaceRefCommand ? 'switch_offer' : 'checkout',
        replace_ref_command: checkoutOptions?.replaceRefCommand ? String(checkoutOptions.replaceRefCommand) : undefined,
        restaurant_id: RESTAURANT.id,
        plan,
        billing_cycle: cycle,
        target_payment: paymentMethod,
        customer_name: customerName,
        customer_phone: customerPhone,
        client_device: clientDevice,
        ambassador_code: ambassadorCodeForThisCheckout,
        expected_base_amount: ambassadorOffer.base_amount,
        expected_discount_amount: ambassadorOffer.discount_amount,
        expected_amount: ambassadorOffer.amount,
        offer_quote_checked: ambassadorOffer.offer_quote_checked,
        offer_quote_code: ambassadorOffer.offer_quote_code,
        checkout_idempotency_key: checkoutIdempotencyKey,
      },
    });
    data = result.data;
    error = result.error;
  } catch(invokeError) {
    console.error('paytech-checkout invoke failed',invokeError);
    if(btn){btn.disabled=false;btn.innerHTML=trPayTechActionLabel(plan, Number(ambassadorOffer.amount ?? price));hydrateIcons();}
    trPayTechNotice('La réponse du serveur n’a pas été reçue. Le résultat reste incertain ; vérifiez l’état avant de réessayer.','error');
    return false;
  }
  if(!error && data?.checkout_state === 'switch_offer_blocked'){
    trPayTechNotice(String(data?.error||'L’ancienne tentative n’a pas pu être vérifiée en toute sécurité. Aucun nouveau paiement n’a été lancé.'),'error');
    if(btn){btn.disabled=false;btn.innerHTML=trPayTechActionLabel(plan, Number(ambassadorOffer.amount ?? price));hydrateIcons();}
    return false;
  }
  const mobileRedirectUrl = clientDevice === 'mobile' && isSafeHttpUrl(data?.mobile_redirect_url) ? data.mobile_redirect_url : '';
  const paymentUrl = mobileRedirectUrl || data?.redirect_url;
  if(!error && data?.checkout_state === 'offer_changed'){
    if(window.trAmbassadorApplyQuote)window.trAmbassadorApplyQuote('paytechBtn',data,ambassadorCodeForThisCheckout,plan,cycle);
    if(btn){btn.disabled=false;btn.innerHTML=trPayTechActionLabel(plan, Number(data.amount ?? price));hydrateIcons();}
    trPayTechNotice('Le tarif a été revérifié. Contrôlez le nouveau montant affiché puis cliquez de nouveau pour continuer.','info');
    return false;
  }
  // An unresolved PayTech checkout blocks a second charge, but the user must
  // have explicit choices: resume the old attempt, open PayTech to cancel it,
  // or re-check after cancellation before creating the newly selected offer.
  if(!error && data?.checkout_state === 'previous_checkout_requires_cancel'){
    trSavePendingPayTechPlanIntent(RESTAURANT.id,plan,cycle,ambassadorCodeForThisCheckout);
    trClearIntentIfPayTechReportsPreviousPaymentPaid(data,RESTAURANT.id);
    if(btn){btn.disabled=false;btn.innerHTML=trPayTechActionLabel(plan, Number(ambassadorOffer.amount ?? price));hydrateIcons();}
    trShowPendingPayTechChoice(data,{plan,cycle,requestedAmount:Number(ambassadorOffer.amount??price)});
    return false;
  }
  if(error || !data || !paymentUrl){
    if(String(data?.code||'')==='PREVIOUS_CHECKOUT_STILL_UNRESOLVED'||String(data?.checkout_state||'')==='indeterminate'||!data||error){
      trSavePendingPayTechPlanIntent(RESTAURANT.id,plan,cycle,ambassadorCodeForThisCheckout);
    }
    trClearIntentIfPayTechReportsPreviousPaymentPaid(data,RESTAURANT.id);
    explainPayTechCheckoutFailure(
      data, error, RESTAURANT.id, plan, cycle,
      "Impossible de démarrer le paiement. Réessayez après avoir vérifié la connexion.",
      ambassadorCodeForThisCheckout
    );
    if(btn){ btn.disabled = false; btn.innerHTML = trPayTechActionLabel(plan, Number(ambassadorOffer.amount ?? price)); hydrateIcons(); }
    return false;
  }
  // Le choix de continuer a été confirmé dans une fenêtre intégrée avant
  // la création de la nouvelle tentative. Aucun alert navigateur ne doit surgir.
  if(data?.previous_checkout_close_unconfirmed){
    trPayTechSetInlineStatus('La nouvelle tentative est créée. L’ancienne page peut rester active : ne validez pas les deux paiements.','info');
  }else{
    trPayTechSetInlineStatus('La nouvelle tentative est prête. Vous allez être redirigé vers le paiement.','success');
  }
  // La clé est conservée jusqu'à une réponse terminale du serveur. Si la
  // navigation échoue, le même identifiant permet de retrouver l'URL stockée.
  window.location.href = paymentUrl;
  return true;
}

