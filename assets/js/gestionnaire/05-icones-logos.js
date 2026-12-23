/* TerangaResto — 05-icones-logos (niveau gestionnaire). Extrait de index.html (a816971), ordre d'origine conservé. */


/* Téléversement des images (logo, couverture, galerie, photos produits).
   1. Compression dans le navigateur : WebP, 1 600 px au plus, transparence conservée.
   2. Envoi dans Supabase Storage (bucket public « restaurant-media », dossier du restaurant,
      nom = empreinte SHA-256 du contenu : cache d'un an, jamais de collision).
   3. La base reçoit l'URL publique au lieu du base64 (~1 à 3 Mo par image auparavant).
   Repli : sans restaurant enregistré, sans session, en démonstration ou si l'envoi échoue,
   l'image compressée reste en data URL, comme avant. Aucune image existante n'est modifiée. */
const TR_MEDIA_BUCKET='restaurant-media';
const TR_MEDIA_MAX_SIDE=1600;
// Côté maximal par usage (mêmes valeurs que la migration des anciennes images) : un logo affiché
// en petit n'a pas besoin de 1600 px ; cartes produit et galerie 1200 px suffisent.
const TR_MEDIA_SIDES={logo:512,couverture:1600,galerie:1200,produit:1200};
const TR_MEDIA_VIGNETTE=640; // cartes produits de la vitrine (fichier « -v640.webp » à côté de l'image)
function trCompressImage(dataUrl,maxSide){
  const side=Number(maxSide)>0?Number(maxSide):TR_MEDIA_MAX_SIDE;
  return new Promise(resolve=>{
    try{
      // Formats lisibles par le navigateur (JPEG, PNG, WebP, et selon l'appareil GIF, AVIF, HEIC…) : tous recompressés en WebP.
      if(!/^data:image\/(png|jpe?g|webp|gif|avif|bmp|heic|heif)/i.test(String(dataUrl||''))){ resolve({dataUrl,blob:null}); return; }
      const img=new Image();
      img.onload=()=>{
        try{
          const w0=img.naturalWidth||1,h0=img.naturalHeight||1,sc=Math.min(1,side/Math.max(w0,h0));
          const c=document.createElement('canvas'); c.width=Math.max(1,Math.round(w0*sc)); c.height=Math.max(1,Math.round(h0*sc));
          const ctx=c.getContext('2d'); if(!ctx){ resolve({dataUrl,blob:null}); return; }
          ctx.drawImage(img,0,0,c.width,c.height);
          const out=c.toDataURL('image/webp',0.85);
          if(!/^data:image\/webp/.test(out) || out.length>=String(dataUrl).length){ resolve({dataUrl,blob:null}); return; }
          c.toBlob(b=>resolve({dataUrl:out,blob:b}),'image/webp',0.85);
        }catch(e){ resolve({dataUrl,blob:null}); }
      };
      img.onerror=()=>resolve({dataUrl,blob:null,illisible:true});
      img.src=dataUrl;
    }catch(e){ resolve({dataUrl,blob:null}); }
  });
}
/* Conversion d'une data URL d'image en fichier (envoi de l'original quand la recompression ne l'allège pas). */
function trDataUrlVersBlob(d){
  const m=/^data:(image\/(?:png|jpe?g|webp));base64,([a-z0-9+/=\s]+)$/i.exec(String(d||'')); if(!m) return null;
  try{ const bin=atob(m[2].replace(/\s+/g,'')), a=new Uint8Array(bin.length); for(let i=0;i<bin.length;i++) a[i]=bin.charCodeAt(i); return new Blob([a],{type:m[1].toLowerCase().replace('jpg','jpeg')}); }catch(e){ return null; }
}
/* Raison du dernier échec d'envoi (message clair dans l'éditeur) : format, session, envoi. */
let trDernierEchecImage=null;
function trMessageEchecImage(){
  const e=trDernierEchecImage||{};
  if(e.raison==='format') return 'Ce format de photo n’est pas lisible par votre navigateur (HEIC, RAW…). Enregistrez-la en JPEG, PNG ou WebP puis réessayez.';
  if(e.raison==='session') return 'Votre session a expiré : reconnectez-vous puis réessayez.';
  if(e.raison==='demo') return 'Mode démonstration : les photos ne sont pas envoyées.';
  return 'Envoi impossible'+(e.detail?` (${String(e.detail).slice(0,120)})`:'')+'. Vérifiez votre connexion puis réessayez.';
}
async function trStoreUploadedImage(dataUrl,kind){
  trDernierEchecImage=null;
  if(/^https:\/\//.test(String(dataUrl||''))) return dataUrl;   // déjà envoyée (image de la médiathèque)
  const maxSide=typeof kind==='number'?kind:(TR_MEDIA_SIDES[kind]||TR_MEDIA_MAX_SIDE);
  const c=await trCompressImage(dataUrl,maxSide), small=c.dataUrl;
  // Recompression sans gain (photo déjà légère) : l'ORIGINAL est envoyé tel quel. Auparavant, l'image restait alors
  // en data URL : l'éditeur affichait « Envoi impossible » une fois sur deux selon la photo choisie.
  let blob=c.blob||trDataUrlVersBlob(small);
  // Limite du stockage : 2 Mo par image. Au-delà, nouvelle optimisation à une taille légèrement plus petite (jamais floue).
  if(blob && blob.size>1.9*1024*1024){ const c2=await trCompressImage(dataUrl,Math.min(maxSide,1400)); if(c2.blob && c2.blob.size<blob.size) blob=c2.blob; }
  if(blob && blob.size>2*1024*1024){ trDernierEchecImage={raison:'envoi',detail:'photo trop lourde, même optimisée (2 Mo au plus)'}; return small; }
  try{
    const rid=String((typeof RESTAURANT!=='undefined'&&RESTAURANT&&RESTAURANT.id)||'');
    if(c.illisible && !blob){ trDernierEchecImage={raison:'format'}; return small; }
    if(window.__TR_DEMO){ trDernierEchecImage={raison:'demo'}; return small; }
    if(!blob || !/^[0-9a-f-]{36}$/i.test(rid) || typeof supabaseClient==='undefined'){ trDernierEchecImage={raison:blob?'envoi':'format'}; return small; }
    const {data:sess}=await supabaseClient.auth.getSession(); if(!sess||!sess.session){ trDernierEchecImage={raison:'session'}; return small; }
    const digest=await crypto.subtle.digest('SHA-256',await blob.arrayBuffer());
    const hex=Array.from(new Uint8Array(digest)).map(b=>b.toString(16).padStart(2,'0')).join('').slice(0,24);
    const ext=blob.type==='image/png'?'png':blob.type==='image/jpeg'?'jpg':'webp';
    const key=rid+'/'+hex+'.'+ext;
    const bucket=supabaseClient.storage.from(TR_MEDIA_BUCKET);
    let {error}=await bucket.upload(key,blob,{contentType:blob.type||'image/webp',cacheControl:'31536000',upsert:false});
    if(error && !/exist|duplicate/i.test(String(error.message||''))){
      // Un second essai (réseau mobile instable) avant d'abandonner.
      await new Promise(r=>setTimeout(r,1200));
      ({error}=await bucket.upload(key,blob,{contentType:blob.type||'image/webp',cacheControl:'31536000',upsert:false}));
    }
    if(error && !/exist|duplicate/i.test(String(error.message||''))){ trDernierEchecImage={raison:'envoi',detail:error.message||String(error)}; console.warn('Téléversement Storage impossible, image conservée en local :',error.message||error); return small; }
    const url=bucket.getPublicUrl(key)?.data?.publicUrl;
    if(kind==='produit' && ext==='webp' && /^https:\/\//.test(String(url||''))){
      // Vignette best effort : si elle échoue, la vitrine affiche l'image complète (repli onerror).
      try{ const v=await trCompressImage(dataUrl,TR_MEDIA_VIGNETTE);
        if(v.blob) await bucket.upload(key.replace(/\.webp$/,'-v640.webp'),v.blob,{contentType:'image/webp',cacheControl:'31536000',upsert:false});
      }catch(e){ console.warn('Vignette non créée :',e); }
    }
    if(!/^https:\/\//.test(String(url||''))) trDernierEchecImage={raison:'envoi'};
    return /^https:\/\//.test(String(url||''))?url:small;
  }catch(e){ trDernierEchecImage={raison:'envoi',detail:e&&e.message}; console.warn('Téléversement Storage impossible, image conservée en local :',e); return small; }
}

/* Sélecteur de fichier RÉEL — ouvre la galerie du téléphone ou le
   sélecteur de fichiers de l'ordinateur, lit l'image choisie et la
   convertit en data URL pour un affichage immédiat, sans backend. */
function triggerImagePicker(onSelected,kind){
  const input = document.createElement('input');
  input.type = 'file';
  input.accept = 'image/*';
  input.style.display = 'none';
  document.body.appendChild(input);
  input.addEventListener('change', () => {
    const file = input.files && input.files[0];
    document.body.removeChild(input);
    if(!file) return;
    if(!file.type.startsWith('image/')){ toast("Le fichier doit être une image."); return; }
    if(file.size > 8*1024*1024){ toast("L'image ne doit pas dépasser 8 Mo."); return; }
    const reader = new FileReader();
    reader.onload = async (e) => onSelected(await trStoreUploadedImage(e.target.result,kind), file);
    reader.onerror = () => toast("Impossible de lire ce fichier.");
    reader.readAsDataURL(file);
  }, { once:true });
  input.click();
}

/* Sélecteur multiple dédié à la galerie du restaurant : permet de choisir
   plusieurs photos en une seule fois, jusqu'à la limite de 3. */
function triggerMultipleImagePicker(maxCount,onSelected,kind){
  const limit=Math.max(1,Math.min(3,Number(maxCount)||3));
  const input=document.createElement('input');
  input.type='file';
  input.accept='image/*';
  input.multiple=true;
  input.style.display='none';
  document.body.appendChild(input);
  input.addEventListener('change',()=>{
    const files=Array.from(input.files||[]).filter(f=>f && f.type && f.type.startsWith('image/')).slice(0,limit);
    document.body.removeChild(input);
    if(!files.length) return;
    if(files.some(f=>f.size>8*1024*1024)){
      toast("Chaque image ne doit pas dépasser 8 Mo.");
      return;
    }
    const results=[];
    let remaining=files.length;
    files.forEach((file,index)=>{
      const reader=new FileReader();
      reader.onload=async e=>{
        results[index]=await trStoreUploadedImage(e.target.result,kind);
        remaining--;
        if(remaining===0) onSelected(results.filter(Boolean),files);
      };
      reader.onerror=()=>{
        remaining--;
        if(remaining===0) onSelected(results.filter(Boolean),files);
      };
      reader.readAsDataURL(file);
    });
  },{once:true});
  input.click();
}