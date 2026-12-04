'use strict';
// Camada de armazenamento: toda leitura e gravação dos cadastros passa por aqui.
// O adaptador padrão usa o localStorage do navegador (comportamento original do protótipo).
// Para trocar o local de gravação (por exemplo, IndexedDB), crie um objeto com read/write/remove
// síncronos e atribua-o a storageAdapter antes de app.js carregar.
// Dados que chegam de fora (arquivos de backup, nuvem) NÃO são gravados direto: passam antes por
// acceptData() em app.js, que reaproveita a mesma migração/validação usada ao abrir o app.
const STORAGE_VERSION=2;
const storageKey='mvv-rotas-transporte-v2', legacyKey='mvv-rotas-transporte-v1';

const localStorageAdapter={
 name:'local',
 // Devolve o valor guardado já convertido de JSON, ou null se não houver ou estiver corrompido.
 read(key){try{return JSON.parse(localStorage.getItem(key));}catch{return null;}},
 // Lança erro se o navegador bloquear o armazenamento ou a cota acabar: quem chama decide a mensagem.
 write(key,value){localStorage.setItem(key,JSON.stringify(value));},
 remove(key){try{localStorage.removeItem(key);}catch{}}
};
let storageAdapter=localStorageAdapter;

// Avisados depois de cada gravação bem-sucedida dos cadastros (ex.: envio automático para a nuvem).
const storageListeners=new Set();
const dataStore={
 readCurrent:()=>storageAdapter.read(storageKey),
 readLegacy:()=>storageAdapter.read(legacyKey),
 removeLegacy:()=>storageAdapter.remove(legacyKey),
 // origin: 'local' (edição no app), 'import' (arquivo de backup), 'demo' ou 'remote' (baixado da nuvem).
 save(data,origin='local'){
  storageAdapter.write(storageKey,data);
  storageListeners.forEach(listener=>{try{listener(data,origin);}catch(err){console.warn(err);}});
 },
 onSave(listener){storageListeners.add(listener);}
};

// Preferências pequenas (configuração da sincronização, sessão), fora do documento principal.
const settingsStore={
 get:key=>storageAdapter.read(key),
 set(key,value){try{storageAdapter.write(key,value);return true;}catch{return false;}},
 remove:key=>storageAdapter.remove(key)
};
