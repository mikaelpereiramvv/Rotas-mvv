'use strict';
// Registra o service worker (instalação como aplicativo e uso offline).
// Só em HTTPS ou localhost: navegadores não permitem service workers em HTTP comum.
(() => {
 const local=['localhost','127.0.0.1','[::1]'].includes(location.hostname);
 if(!('serviceWorker' in navigator)||!(location.protocol==='https:'||local))return;
 window.addEventListener('load',()=>{
  navigator.serviceWorker.register('sw.js').catch(err=>console.warn('Não foi possível ativar o modo offline:',err));
 });
})();
