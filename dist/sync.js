'use strict';
// Sincronização opcional com o Supabase (plano gratuito), pela API REST (PostgREST e Auth), sem SDK.
// Desligada por padrão. Modelo simples: um único documento JSON (tabela mvv_estado, linha "principal"),
// "o último envio vence", com verificação de conflito pelo campo atualizado_em: se a nuvem mudou desde
// a última sincronização deste navegador, o envio é interrompido e a pessoa escolhe qual versão manter.
// Segurança: a chave anon/publishable é pública; quem protege os dados é o RLS do banco
// (supabase/schema.sql exige usuário autenticado). As requisições usam o token do usuário logado.
const syncConfigKey='mvv-rotas-sync-config-v1', syncSessionKey='mvv-rotas-sync-sessao-v1', syncMetaKey='mvv-rotas-sync-meta-v1';
const SYNC_TABLE='mvv_estado', SYNC_ROW='principal', SYNC_TIMEOUT=15000, AUTO_SEND_DELAY=2000;
const SUPABASE_URL=/^https:\/\/[a-z0-9][a-z0-9-]*\.supabase\.co$/;
const isObject=value=>value!==null&&typeof value==='object'&&!Array.isArray(value);

function syncConfig(){
 const stored=settingsStore.get(syncConfigKey);
 const config=isObject(stored)?stored:{};
 return {url:String(config.url||''),key:String(config.key||''),enabled:config.enabled===true,autoSend:config.autoSend===true};
}
function syncReady(){const config=syncConfig();return config.enabled&&!!config.url&&!!config.key;}
// Papel gravado em uma chave JWT (chaves anon antigas). Não valida a assinatura: só evita erros de configuração.
function jwtRole(token){
 try{
  const part=String(token).split('.')[1].replace(/-/g,'+').replace(/_/g,'/');
  return String(JSON.parse(atob(part.padEnd(Math.ceil(part.length/4)*4,'='))).role||'');
 }catch{return '';}
}
// Valida e normaliza o endereço do projeto e a chave pública. Lança Error com mensagem em português.
function checkSyncConfig(url,key){
 url=String(url||'').trim().replace(/\/+$/,'').toLowerCase();
 key=String(key||'').trim();
 if(!SUPABASE_URL.test(url))throw Error('Informe o endereço do projeto no formato https://seu-projeto.supabase.co.');
 if(!key)throw Error('Informe a chave pública do projeto (anon ou publishable).');
 if(/^sb_secret_/.test(key)||jwtRole(key)==='service_role')throw Error('Esta é uma chave secreta (secret/service_role). Nunca use essa chave no navegador: copie a chave pública (anon ou publishable).');
 if(!/^sb_publishable_[\w-]+$/.test(key)&&jwtRole(key)!=='anon')throw Error('Chave não reconhecida. Use a chave "publishable" (começa com sb_publishable_) ou a chave "anon" (começa com eyJ).');
 return {url,key};
}
function saveSyncConfig(next){
 const previous=syncConfig();
 // Outro projeto: a sessão e o histórico de sincronização anteriores não valem mais.
 if(previous.url!==next.url){settingsStore.remove(syncSessionKey);settingsStore.remove(syncMetaKey);}
 if(!settingsStore.set(syncConfigKey,next))throw Error('O navegador bloqueou o armazenamento local. Libere o armazenamento e tente novamente.');
}
function clearSyncConfig(){[syncConfigKey,syncSessionKey,syncMetaKey].forEach(key=>settingsStore.remove(key));clearTimeout(autoSendTimer);}

// Sessão do Supabase Auth (token de acesso curto + token de renovação). A senha nunca é guardada.
function syncSession(){
 const session=settingsStore.get(syncSessionKey);
 return isObject(session)&&session.access_token&&session.refresh_token&&session.url===syncConfig().url?session:null;
}
function storeSession(data){
 const now=Math.floor(Date.now()/1000);
 const session={url:syncConfig().url,access_token:String(data.access_token),refresh_token:String(data.refresh_token),
  expires_at:Number(data.expires_at)||now+(Number(data.expires_in)||3600),email:String(data.user?.email||syncSession()?.email||'')};
 settingsStore.set(syncSessionKey,session);
 return session;
}
// Estado da última sincronização: atualizado_em visto na nuvem e se há alterações locais não enviadas.
function syncMeta(){const meta=settingsStore.get(syncMetaKey);return isObject(meta)?meta:{};}
function saveMeta(changes){settingsStore.set(syncMetaKey,{...syncMeta(),...changes});}
// "Pendente" também quando este navegador nunca sincronizou: os dados locais podem não estar na nuvem.
const hasLocalChanges=()=>{const meta=syncMeta();return meta.dirty===true||!meta.remoteAt;};

const readBody=async response=>{try{return await response.json();}catch{return null;}};
async function supabaseRequest(path,{method='GET',body,headers={},token=null}={}){
 const config=syncConfig();
 if(!config.url||!config.key)throw Error('Configure o endereço e a chave do Supabase primeiro.');
 if(navigator.onLine===false)throw Error('Sem conexão com a internet. Verifique a rede e tente novamente.');
 const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),SYNC_TIMEOUT);
 const all={apikey:config.key,Accept:'application/json',...headers};
 if(body!==undefined)all['Content-Type']='application/json';
 if(token)all.Authorization='Bearer '+token;
 try{
  const response=await fetch(config.url+path,{method,headers:all,body:body===undefined?undefined:JSON.stringify(body),
   signal:controller.signal,cache:'no-store',credentials:'omit',referrerPolicy:'no-referrer'});
  return {response,data:await readBody(response)};
 }catch(err){
  throw Error(err.name==='AbortError'?'O Supabase demorou a responder. Tente novamente em instantes.':'Não foi possível acessar o Supabase. Verifique a conexão e o endereço do projeto.');
 }finally{clearTimeout(timer);}
}
function authError(response,data){
 const code=String(data?.error_code||data?.code||data?.error||'');
 if(response.status===429)return Error('Muitas tentativas de acesso. Aguarde alguns minutos e tente novamente.');
 if(/invalid_credentials|invalid_grant/.test(code))return Error('E-mail ou senha incorretos.');
 if(/email_not_confirmed/.test(code))return Error('Confirme o e-mail do usuário no Supabase antes de entrar.');
 if(/api key/i.test(String(data?.message||'')))return Error('A chave do Supabase foi recusada. Confira a chave pública na configuração.');
 return Error('Não foi possível entrar (erro '+response.status+'). Confira o e-mail, a senha e a configuração.');
}
async function signIn(email,password){
 email=String(email||'').trim();
 if(!email||!password)throw Error('Informe o e-mail e a senha.');
 const {response,data}=await supabaseRequest('/auth/v1/token?grant_type=password',{method:'POST',body:{email,password}});
 if(!response.ok||!data?.access_token)throw authError(response,data);
 return storeSession(data);
}
// Renova o token de acesso. Uma única renovação por vez (o token de renovação só pode ser usado uma vez).
let refreshing=null;
function refreshSession(){
 refreshing=refreshing||(async()=>{
  const session=syncSession();
  if(!session)throw Error('Entre com seu e-mail e senha do Supabase.');
  const {response,data}=await supabaseRequest('/auth/v1/token?grant_type=refresh_token',{method:'POST',body:{refresh_token:session.refresh_token}});
  if(!response.ok||!data?.access_token){
   if(response.status>=400&&response.status<500&&response.status!==429){settingsStore.remove(syncSessionKey);throw Error('Sua sessão expirou. Entre novamente com seu e-mail e senha.');}
   throw authError(response,data);
  }
  return storeSession(data).access_token;
 })().finally(()=>{refreshing=null;});
 return refreshing;
}
async function accessToken(){
 const session=syncSession();
 if(!session)return null;
 return session.expires_at-60>Date.now()/1000?session.access_token:refreshSession();
}
async function signOut(){
 const session=syncSession();
 settingsStore.remove(syncSessionKey);
 if(!session)return;
 // Encerra a sessão também no servidor; se falhar (sem rede), o token local já foi descartado.
 try{await supabaseRequest('/auth/v1/logout?scope=local',{method:'POST',token:session.access_token});}catch{}
}
// Requisição autenticada: usa o token do usuário (se houver) e renova uma vez quando o servidor responde 401.
async function restRequest(path,options={}){
 const token=await accessToken();
 let result=await supabaseRequest(path,{...options,token});
 if(result.response.status===401&&token)result=await supabaseRequest(path,{...options,token:await refreshSession()});
 return result;
}
function restError({response,data}){
 const code=String(data?.code||''),message=String(data?.message||'');
 if(/api key/i.test(message))return Error('A chave do Supabase foi recusada. Confira a chave pública na configuração.');
 if(code==='PGRST205'||code==='42P01'||response.status===404)return Error('A tabela mvv_estado não foi encontrada. Execute o arquivo supabase/schema.sql no SQL Editor do projeto.');
 if(response.status===401||response.status===403||code==='42501')return Error(syncSession()?'Seu usuário não tem permissão para acessar estes dados. Confira as políticas (RLS) de supabase/schema.sql.':'Acesso negado. Entre com seu e-mail e senha do Supabase.');
 if(response.status===429)return Error('O Supabase recebeu requisições demais. Aguarde um pouco e tente novamente.');
 if(response.status===413)return Error('Os dados são grandes demais para enviar ao Supabase.');
 if(response.status>=500)return Error('O Supabase está indisponível no momento (erro '+response.status+'). Projetos gratuitos pausados precisam ser reativados no painel.');
 return Error('O Supabase recusou a operação (erro '+response.status+(message?': '+message:'')+').');
}
const rowUrl=(select,extra='')=>'/rest/v1/'+SYNC_TABLE+'?id=eq.'+SYNC_ROW+extra+'&select='+select;
async function remoteState(withData=false){
 const result=await restRequest(rowUrl(withData?'dados,atualizado_em':'atualizado_em'));
 if(!result.response.ok)throw restError(result);
 if(!Array.isArray(result.data))throw Error('Resposta inesperada do Supabase.');
 return result.data[0]||null;
}
// Testa endereço, chave, tabela e permissões. Devolve a linha remota (só a data) ou null.
const testConnection=()=>remoteState(false);

// Operações em fila: nunca há dois envios/recebimentos ao mesmo tempo.
let syncQueue=Promise.resolve(),localChanges=0;
function queued(task){const run=syncQueue.then(task,task);syncQueue=run.catch(()=>{});return run;}
// Envia o documento local. Sem force, devolve {conflict:true, remoteAt} se a nuvem mudou desde a última
// sincronização (ou se este navegador nunca sincronizou e a nuvem já tem dados).
function pushState(force=false){
 return queued(async()=>{
  const remote=await remoteState(false);
  if(remote&&!force&&remote.atualizado_em!==syncMeta().remoteAt)return {conflict:true,remoteAt:remote.atualizado_em};
  const changesAtStart=localChanges,dados=exportEnvelope();
  const options={body:{dados},headers:{Prefer:'return=representation'}};
  let result;
  if(remote){
   // Atualização condicional: só grava se ninguém tiver enviado algo entre a consulta e este envio.
   result=await restRequest(rowUrl('atualizado_em',force?'':'&atualizado_em=eq.'+encodeURIComponent(remote.atualizado_em)),{...options,method:'PATCH'});
  }else{
   result=await restRequest('/rest/v1/'+SYNC_TABLE+'?select=atualizado_em',{...options,method:'POST',body:{id:SYNC_ROW,dados}});
   if(result.response.status===409)return {conflict:true,remoteAt:(await remoteState(false))?.atualizado_em};
  }
  if(!result.response.ok)throw restError(result);
  const row=Array.isArray(result.data)?result.data[0]:null;
  if(!row){
   // Nenhuma linha alterada: outra pessoa enviou antes (conflito) ou o RLS não permite gravar.
   const now=await remoteState(false);
   if(now&&now.atualizado_em!==remote?.atualizado_em)return {conflict:true,remoteAt:now.atualizado_em};
   throw Error('Seu usuário não tem permissão para gravar na nuvem. Confira as políticas (RLS) de supabase/schema.sql.');
  }
  saveMeta({remoteAt:row.atualizado_em,lastSync:new Date().toISOString(),dirty:localChanges!==changesAtStart,conflict:false});
  return {ok:true,remoteAt:row.atualizado_em};
 });
}
// Baixa e valida o documento da nuvem (sem aplicar). Devolve null se a nuvem ainda estiver vazia.
function pullState(){
 return queued(async()=>{
  const remote=await remoteState(true);
  if(!remote)return null;
  return {data:acceptData(remote.dados),remoteAt:remote.atualizado_em,exportedAt:remote.dados?.exportedAt};
 });
}
function applyRemote({data,remoteAt}){
 if(!replaceData(data,'remote'))throw Error('O navegador bloqueou o armazenamento local. Libere o armazenamento e tente novamente.');
 saveMeta({remoteAt,lastSync:new Date().toISOString(),dirty:false,conflict:false});
}

// Envio automático (opcional): alguns segundos depois da última alteração, se houver login.
let autoSendTimer;
function scheduleAutoSend(){
 clearTimeout(autoSendTimer);
 const config=syncConfig();
 if(!syncReady()||!config.autoSend||!syncSession())return;
 autoSendTimer=setTimeout(async()=>{
  try{
   const result=await pushState(false);
   if(result.conflict){saveMeta({conflict:true});showToast('A nuvem tem alterações mais recentes. Abra “Backup e dados” para escolher qual versão manter.');}
   onSyncChange();
  }catch(err){showToast('Envio automático para a nuvem falhou: '+err.message);}
 },AUTO_SEND_DELAY);
}
dataStore.onSave((data,origin)=>{
 // Dados baixados da nuvem e a migração automática do formato antigo não são alterações locais.
 if(origin==='remote'||origin==='migration')return;
 localChanges++;
 if(syncConfig().url)saveMeta({dirty:true});
 scheduleAutoSend();
});
