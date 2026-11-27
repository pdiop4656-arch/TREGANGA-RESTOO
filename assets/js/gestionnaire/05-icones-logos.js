/* TerangaResto — 05-icones-logos (niveau gestionnaire). Extrait de index.html (a816971), ordre d'origine conservé. */


/* Sélecteur de fichier RÉEL — ouvre la galerie du téléphone ou le
   sélecteur de fichiers de l'ordinateur, lit l'image choisie et la
   convertit en data URL pour un affichage immédiat, sans backend. */
function triggerImagePicker(onSelected){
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
    reader.onload = (e) => onSelected(e.target.result, file);
    reader.onerror = () => toast("Impossible de lire ce fichier.");
    reader.readAsDataURL(file);
  }, { once:true });
  input.click();
}

/* Sélecteur multiple dédié à la galerie du restaurant : permet de choisir
   plusieurs photos en une seule fois, jusqu'à la limite de 3. */
function triggerMultipleImagePicker(maxCount,onSelected){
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
      reader.onload=e=>{
        results[index]=e.target.result;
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