'use strict';

// Verifica novas versões enquanto o app está visível e ao voltar para ele.
(() => {
 const serviceWorker=navigator.serviceWorker;
 if(!serviceWorker||!window.isSecureContext)return;

 let registration, checking=false, updatePending=false;
 let hasController=Boolean(serviceWorker.controller);
 const applyUpdate=()=>{
  if(!updatePending||document.hidden||document.querySelector('dialog[open]'))return;
  updatePending=false;
  location.reload();
 };
 serviceWorker.addEventListener('controllerchange',()=>{
  if(hasController){updatePending=true;applyUpdate();}
  hasController=Boolean(serviceWorker.controller);
 });
 document.addEventListener('close',applyUpdate,true);

 async function checkUpdate(){
  if(!registration||checking||document.hidden||!navigator.onLine)return;
  checking=true;
  try{await registration.update();}
  catch{/* A versão instalada permanece disponível se a rede oscilar. */}
  finally{checking=false;}
 }
 document.addEventListener('visibilitychange',()=>{applyUpdate();checkUpdate();});
 window.addEventListener('pageshow',checkUpdate);
 window.addEventListener('online',checkUpdate);

 window.addEventListener('load',async()=>{
  try{
   registration=await serviceWorker.register('sw.js',{updateViaCache:'none'});
   window.setInterval(checkUpdate,20000);
  }catch(err){console.warn('Não foi possível ativar o modo offline:',err);}
 });
})();
