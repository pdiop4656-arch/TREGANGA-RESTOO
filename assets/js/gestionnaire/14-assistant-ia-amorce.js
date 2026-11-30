/* TerangaResto — amorce de l'assistant IA (niveau gestionnaire).
   Le module complet (14-assistant-ia.js, ~69 Ko) n'est plus chargé à chaque ouverture du tableau
   de bord : il l'est au premier usage (clic sur le bouton flottant, ouverture, ou bascule dans
   Paramètres). Cette amorce reproduit à l'identique l'affichage du bouton flottant (mêmes
   conditions, mêmes attributs, même instant : 300 ms après le chargement), puis délègue tout au
   module dès qu'il est chargé ; le module remplace alors ces fonctions par les siennes. */
(function(){
  'use strict';
  var chargement=null;
  function urlModule(){
    var M=window.__TR_RESSOURCES&&window.__TR_RESSOURCES.urlAssistantIa;
    return M||'/assets/js/gestionnaire/14-assistant-ia.js';
  }
  function charger(){
    if(window.__trAssistantIaCharge) return Promise.resolve();
    if(chargement) return chargement;
    chargement=new Promise(function(ok,ko){
      var s=document.createElement('script'); s.type='module'; s.src=urlModule();
      s.onload=function(){ window.__trAssistantIaCharge=true; ok(); };
      s.onerror=function(){ chargement=null; ko(new Error('Assistant IA indisponible')); };
      document.head.appendChild(s);
    });
    return chargement;
  }
  function puisAppeler(nom,args){
    return charger().then(function(){
      var f=window[nom];
      if(typeof f==='function'&&!f.__trAmorce) return f.apply(null,args);
    }).catch(function(e){ try{ console.warn('assistant_ia',e); }catch(_){} });
  }
  function aiSvg(){
    return '<svg viewBox="0 0 80 80" preserveAspectRatio="xMidYMid meet" aria-hidden="true"><path d="M40 7l6.4 24.8L71 40l-24.6 6.2L40 73l-6.4-26.8L9 40l24.6-8.2L40 7zM63 17l1.9 7.1L72 26l-7.1 1.9L63 35l-1.9-7.1L54 26l7.1-1.9L63 17zM16 47l1.7 6.2L24 55l-6.3 1.8L16 63l-1.8-6.2L8 55l6.2-1.8L16 47z" fill="currentColor"/></svg>';
  }
  function autorise(){
    try{
      return !!currentUser&&!!viewerIsStaff&&state.view==='dashboard'&&(RESTAURANT&&RESTAURANT.aiEnabled===true)&&!isAccessBlocked();
    }catch(e){ return false; }
  }
  function toggleAi(){ return puisAppeler('toggleAi',[]); }
  function syncAiVisibility(){
    if(!autorise()){
      var f=document.getElementById('tgAiFloating'); if(f) f.remove();
      var p=document.getElementById('tgAiPanel'); if(p) p.remove();
      return;
    }
    var b=document.getElementById('tgAiFloating');
    if(!b){
      b=document.createElement('button'); b.id='tgAiFloating'; b.className='tg-ai-floating'; b.type='button';
      b.title='Ouvrir / fermer votre assistante'; b.setAttribute('aria-label','Ouvrir / fermer votre assistante');
      b.innerHTML=aiSvg();
      b.onclick=function(){ var t=window.toggleAi; return (typeof t==='function'&&!t.__trAmorce)?t():toggleAi(); };
      document.body.appendChild(b);
    }
    b.setAttribute('aria-expanded','false');
  }
  function openAi(){ return puisAppeler('openAi',[]); }
  function closeAi(){
    if(window.__trAssistantIaCharge) return;
    var p=document.getElementById('tgAiPanel'); if(p) p.remove();
    var b=document.getElementById('tgAiFloating'); if(b) b.setAttribute('aria-expanded','false');
  }
  function toggleTerangaAI(ev){
    if(ev&&ev.preventDefault) ev.preventDefault();
    if(ev&&ev.stopPropagation) ev.stopPropagation();
    return puisAppeler('toggleTerangaAI',[ev]);
  }
  [toggleAi,syncAiVisibility,openAi,closeAi,toggleTerangaAI].forEach(function(f){ f.__trAmorce=true; });
  window.toggleTerangaAI=toggleTerangaAI; window.openAi=openAi; window.closeAi=closeAi;
  window.toggleAi=toggleAi; window.syncAiVisibility=syncAiVisibility;
  function synchroniser(){ var s=window.syncAiVisibility; if(typeof s==='function') s(); }
  window.addEventListener('hashchange',synchroniser); window.addEventListener('popstate',synchroniser);
  function demarrer(){ setTimeout(synchroniser,300); }
  if(document.readyState==='loading') document.addEventListener('DOMContentLoaded',demarrer); else demarrer();
})();
