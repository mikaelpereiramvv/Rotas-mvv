'use strict';
// Página "Backup e dados": backup em JSON, planilhas CSV, dados de demonstração e sincronização opcional.
// Carregado antes de app.js; as funções de app.js (db, render, acceptData…) só são usadas depois, nos eventos.
const BACKUP_MAX_BYTES=5*1024*1024;

const today=()=>{const d=new Date();return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');};
const dateTime=value=>{const d=new Date(value);return Number.isNaN(d.getTime())?'':d.toLocaleString('pt-BR',{dateStyle:'short',timeStyle:'short'});};
const dataSummary=data=>plural(data.rotas.length,'rota','rotas')+', '+plural(data.motoristas.length,'motorista','motoristas')+' e '+plural(data.passageiros.length,'passageiro','passageiros');
function downloadFile(name,content,type){
 const link=document.createElement('a');
 link.href=URL.createObjectURL(new Blob([content],{type}));
 link.download=name;
 document.body.append(link);link.click();link.remove();
 setTimeout(()=>URL.revokeObjectURL(link.href),1000);
}

// ---- CSV (Excel em português: UTF-8 com BOM e separador ";") ----
// Células que começam com = + - @ (ou tabulação/retorno) seriam interpretadas como fórmula pelo Excel,
// LibreOffice e Google Planilhas: recebem um apóstrofo na frente (proteção contra injeção de fórmulas).
function csvCell(value){
 let text=value===null||value===undefined?'':String(value);
 if(/^[\s]*[=+\-@]|^[\t\r]/.test(text))text="'"+text;
 return /[";\r\n]/.test(text)?'"'+text.replace(/"/g,'""')+'"':text;
}
const toCsv=rows=>'﻿'+rows.map(row=>row.map(csvCell).join(';')).join('\r\n')+'\r\n';
const decimal=(value,digits=1)=>Number.isFinite(value)?value.toLocaleString('pt-BR',{maximumFractionDigits:digits,useGrouping:false}):'';
const csvTables={
 motoristas:{nome:'motoristas',rows:()=>[['Nome','Categoria da CNH','Telefone','Status'],...db.motoristas.map(m=>[m.nome,m.cnh,m.telefone,m.status])]},
 passageiros:{nome:'passageiros',rows:()=>[['Nome','Setor','Rota','Parada de embarque','Status'],...db.passageiros.map(p=>{
  const route=db.rotas.find(r=>r.id===p.rota);
  return [p.nome,p.setor,route?.nome||'',route?.pontos.find(s=>s.id===p.parada)?.nome||'',p.status];
 })]},
 rotas:{nome:'rotas',rows:()=>[['Código','Nome','Motorista','Saída','Turno','Veículo','Capacidade','Passageiros ativos','Paradas','Itinerário','Distância (km)','Duração (min)','Status'],...routesOrdered().map(r=>[
  r.codigo,r.nome,db.motoristas.find(m=>m.id===r.motorista)?.nome||'',r.saida,r.turno,r.veiculo,r.vagas,occupants(r.id),r.pontos.length,
  r.pontos.map(p=>p.nome).join(' > '),hasMetrics(r)?decimal(r.distanciaKm):'',hasMetrics(r)?decimal(r.duracaoMin,0):'',r.status])]}
};
function exportCsv(type){
 const table=csvTables[type];
 const rows=table.rows();
 downloadFile('rotas-mvv-'+table.nome+'-'+today()+'.csv',toCsv(rows),'text/csv;charset=utf-8');
 showToast('Planilha gerada: '+plural(rows.length-1,'registro','registros')+' de '+table.nome+'.');
}
function exportBackup(){
 downloadFile('rotas-mvv-backup-'+today()+'.json',JSON.stringify(exportEnvelope(),null,2)+'\n','application/json');
 showToast('Backup gerado com '+dataSummary(db)+'.');
}

// ---- Confirmações dentro da página (sem window.confirm) ----
const pageChoices={};
function askInPage(id,message,choices){
 const box=document.getElementById(id);
 if(!box)return;
 pageChoices[id]=choices;
 box.innerHTML='<p id="'+id+'-text" role="alert">'+escape(message)+'</p><div class="confirm-actions">'+choices.map((choice,i)=>action(choice.label,choice.icon,'data-choice="'+id+'" data-index="'+i+'"','btn '+(choice.kind||''))).join('')+'</div>';
 box.hidden=false;
 box.querySelector('button').focus();
}
function closeInPage(id){
 const box=document.getElementById(id);
 if(box){box.hidden=true;box.innerHTML='';}
 delete pageChoices[id];
}
const setText=(selector,text)=>{const el=$(selector);if(el)el.textContent=text;};
const focusAfterRender=selector=>($(selector)||root).focus({preventScroll:true});

// ---- Importação ----
async function readBackupFile(file){
 if(!file)return;
 setText('#import-error','');closeInPage('import-confirm');
 try{
  if(!/\.json$/i.test(file.name)&&!/json/.test(file.type))throw Error('Selecione um arquivo .json gerado pelo botão “Exportar backup (JSON)”.');
  if(!file.size)throw Error('O arquivo está vazio.');
  if(file.size>BACKUP_MAX_BYTES)throw Error('O arquivo tem '+decimal(file.size/1048576)+' MB; o limite é '+(BACKUP_MAX_BYTES/1048576)+' MB.');
  let raw;
  try{raw=JSON.parse(await file.text());}catch{throw Error('O arquivo não é um JSON válido. Verifique se ele foi gerado pelo aplicativo e não foi editado.');}
  const data=acceptData(raw);
  const when=raw.exportedAt?dateTime(raw.exportedAt):'';
  askInPage('import-confirm','O arquivo “'+file.name+'”'+(when?' (exportado em '+when+')':'')+' contém '+dataSummary(data)+'. Ele vai substituir todos os cadastros deste navegador ('+dataSummary(db)+'). Deseja continuar?',[
   {label:'Cancelar',icon:'times',run:()=>focusAfterRender('#backup-file')},
   {label:'Substituir dados',icon:'check',kind:'primary',run:()=>{
    if(!replaceData(data,'import')){setText('#import-error','O navegador bloqueou o armazenamento local. Libere o armazenamento e tente novamente.');return;}
    focusAfterRender('#backup-file');
    showToast('Backup importado: '+dataSummary(data)+'.');
   }}
  ]);
 }catch(err){setText('#import-error','Não foi possível importar: '+err.message);}
}
function restoreDemo(){
 askInPage('demo-confirm','Todos os cadastros deste navegador ('+dataSummary(db)+') serão substituídos pelos dados de demonstração ('+dataSummary(seed)+'). Esta ação não pode ser desfeita: exporte um backup antes, se precisar.',[
  {label:'Cancelar',icon:'times',run:()=>focusAfterRender('[data-demo]')},
  {label:'Restaurar demonstração',icon:'refresh',kind:'danger',run:()=>{
   if(!replaceData(structuredClone(seed),'demo')){showToast('O navegador bloqueou o armazenamento local.');return;}
   focusAfterRender('[data-demo]');
   showToast('Dados de demonstração restaurados.');
  }}
 ]);
}

// ---- Sincronização (opcional) ----
function syncSummary(){
 const config=syncConfig(),session=syncSession(),meta=syncMeta();
 if(!config.url)return 'Sincronização não configurada: os dados ficam só neste navegador.';
 if(!config.enabled)return 'Sincronização desativada: os dados ficam só neste navegador.';
 return [session?'Conectado como '+(session.email||'usuário')+'.':'Sem login: entre com seu usuário para enviar ou baixar.',
  meta.lastSync?'Última sincronização: '+dateTime(meta.lastSync)+'.':'Este navegador ainda não sincronizou.',
  meta.conflict?'Há um conflito com a nuvem: use “Enviar para a nuvem” para escolher qual versão manter.':hasLocalChanges()?'Há alterações locais não enviadas.':'Tudo sincronizado.'].join(' ');
}
function onSyncChange(){setText('#sync-summary',syncSummary());}
function syncSection(){
 const config=syncConfig(),session=syncSession(),ready=syncReady();
 const check=(name,label,checked,hint)=>'<label class="check"><input type="checkbox" name="'+name+'" '+(checked?'checked':'')+'><span>'+label+(hint?'<small class="muted">'+hint+'</small>':'')+'</span></label>';
 const offline=ready&&session?'':'disabled';
 return '<section class="panel" aria-labelledby="sync-title"><div class="panel-head"><div><h2 id="sync-title">Sincronização (opcional)</h2><p class="muted">Compartilhe os cadastros entre aparelhos com um projeto gratuito do Supabase. Veja o passo a passo no README.</p></div>'+badge(ready?'Ativa':'Inativa')+'</div><div class="data-body">'+
 '<p id="sync-summary" class="sync-summary">'+escape(syncSummary())+'</p>'+
 '<form id="sync-config" class="form-grid" novalidate>'+
  field('Endereço do projeto','url',config.url,'url','placeholder="https://seu-projeto.supabase.co" autocomplete="off" spellcheck="false" required')+
  field('Chave pública (anon ou publishable)','key',config.key,'text','placeholder="sb_publishable_… ou eyJ…" autocomplete="off" spellcheck="false" required aria-describedby="key-hint"')+
  '<p class="muted span" id="key-hint">Use somente a chave pública. Nunca informe a chave secreta (secret/service_role).</p>'+
  check('enabled','Ativar sincronização',config.enabled)+check('autoSend','Enviar automaticamente após cada alteração',config.autoSend,'Alguns segundos depois de salvar, se houver login.')+
  '<div class="data-actions span"><button type="submit" class="btn primary">'+icons('save')+'Salvar configuração</button>'+(config.url?action('Remover configuração','trash','data-sync="forget"','btn danger'):'')+'</div></form>'+
 (config.url?(session?
  '<div class="data-actions"><span>'+icons('user')+' Conectado como <strong>'+escape(session.email||'usuário')+'</strong></span>'+action('Sair','sign-out','data-sync="logout"')+'</div>':
  '<form id="sync-login" class="form-grid" novalidate><h3 class="span">Entrar no Supabase</h3>'+field('E-mail','email','','email','autocomplete="username" required')+field('Senha','password','','password','autocomplete="current-password" required')+
  '<div class="data-actions span"><button type="submit" class="btn" '+(ready?'':'disabled')+'>'+icons('sign-in')+'Entrar</button>'+(ready?'':'<small class="muted">Ative a sincronização e salve a configuração para entrar.</small>')+'</div></form>'):'')+
 '<div class="data-actions">'+action('Testar conexão','wifi','data-sync="test" '+(ready?'':'disabled'))+action('Enviar para a nuvem','cloud-upload','data-sync="push" '+offline)+action('Baixar da nuvem','cloud-download','data-sync="pull" '+offline)+'</div>'+
 '<p id="sync-status" class="sync-status" role="status"></p><p class="err" id="sync-error" role="alert"></p>'+
 '<div class="confirm" id="sync-confirm" role="group" aria-labelledby="sync-confirm-text" hidden></div></div></section>';
}
function dataPage(){
 return heading('Backup e dados','Exporte, importe e sincronize os cadastros guardados neste navegador.')+
 '<section class="panel" aria-labelledby="backup-title"><div class="panel-head"><div><h2 id="backup-title">Backup completo</h2><p class="muted">Neste navegador: '+escape(dataSummary(db))+'.</p></div>'+icons('database')+'</div><div class="data-body">'+
 '<p>O arquivo JSON guarda todos os cadastros. Use-o como cópia de segurança ou para levar os dados a outro aparelho. Ele contém dados pessoais: guarde-o em local seguro.</p>'+
 '<div class="data-actions">'+action('Exportar backup (JSON)','download','data-backup-export','btn primary')+
 '<label class="btn file-btn">'+icons('upload')+'<span>Importar backup (JSON)</span><input id="backup-file" class="visually-hidden" type="file" accept=".json,application/json" aria-describedby="import-hint"></label></div>'+
 '<small class="muted" id="import-hint">A importação substitui todos os cadastros atuais, depois de confirmar. Tamanho máximo: '+(BACKUP_MAX_BYTES/1048576)+' MB.</small>'+
 '<p class="err" id="import-error" role="alert"></p><div class="confirm" id="import-confirm" role="group" aria-labelledby="import-confirm-text" hidden></div></div></section>'+
 '<section class="panel" aria-labelledby="csv-title"><div class="panel-head"><div><h2 id="csv-title">Planilhas (CSV)</h2><p class="muted">Abre direto no Excel em português (UTF-8, separador ponto e vírgula).</p></div>'+icons('file-excel')+'</div><div class="data-body"><div class="data-actions">'+
 action('Exportar CSV de motoristas','id-card','data-csv="motoristas"')+action('Exportar CSV de passageiros','users','data-csv="passageiros"')+action('Exportar CSV de rotas','directions','data-csv="rotas"')+'</div></div></section>'+
 '<section class="panel" aria-labelledby="demo-title"><div class="panel-head"><div><h2 id="demo-title">Dados de demonstração</h2><p class="muted">Volta aos cadastros fictícios iniciais do protótipo.</p></div>'+icons('replay')+'</div><div class="data-body"><div class="data-actions">'+
 action('Restaurar dados de demonstração','refresh','data-demo','btn danger')+'</div><div class="confirm" id="demo-confirm" role="group" aria-labelledby="demo-confirm-text" hidden></div></div></section>'+
 syncSection();
}
// Executa uma ação da nuvem mostrando andamento, desabilitando os botões e exibindo erros em português.
async function syncAction(button,busyText,task){
 const buttons=[...root.querySelectorAll('[data-sync]')],previous=buttons.map(b=>b.disabled);
 setText('#sync-error','');setText('#sync-status',busyText);closeInPage('sync-confirm');
 buttons.forEach(b=>{b.disabled=true;});button.setAttribute('aria-busy','true');
 try{await task();}
 catch(err){setText('#sync-status','');setText('#sync-error',err.message);}
 finally{
  if(button.isConnected){buttons.forEach((b,i)=>{b.disabled=previous[i];});button.removeAttribute('aria-busy');}
  onSyncChange();
 }
}
function applyPulled(pulled){
 applyRemote(pulled);
 focusAfterRender('[data-sync="pull"]');
 setText('#sync-status','Dados baixados da nuvem: '+dataSummary(pulled.data)+'.');
 showToast('Dados da nuvem aplicados neste navegador.');
}
async function pushNow(force){
 const result=await pushState(force);
 if(result.conflict){
  saveMeta({conflict:true});setText('#sync-status','');
  askInPage('sync-confirm','A nuvem foi atualizada'+(result.remoteAt?' em '+dateTime(result.remoteAt):'')+', depois da última sincronização deste navegador. Qual versão deseja manter?',[
   {label:'Cancelar',icon:'times',run:()=>focusAfterRender('[data-sync="push"]')},
   {label:'Manter a da nuvem',icon:'cloud-download',run:()=>syncAction($('[data-sync="pull"]'),'Baixando da nuvem…',async()=>{
    const pulled=await pullState();
    if(!pulled){setText('#sync-status','A nuvem não tem dados.');return;}
    applyPulled(pulled);
   })},
   {label:'Manter a deste navegador',icon:'cloud-upload',kind:'primary',run:()=>syncAction($('[data-sync="push"]'),'Enviando para a nuvem…',()=>pushNow(true))}
  ]);
  return;
 }
 setText('#sync-status','Dados enviados para a nuvem às '+new Date(result.remoteAt||Date.now()).toLocaleTimeString('pt-BR',{timeStyle:'short'})+': '+dataSummary(db)+'.');
}
const syncHandlers={
 test:button=>syncAction(button,'Testando conexão…',async()=>{
  const row=await testConnection();
  setText('#sync-status','Conexão OK com o Supabase. '+(row?'Última atualização na nuvem: '+dateTime(row.atualizado_em)+'.':syncSession()?'Ainda não há dados na nuvem.':'Sem login, os dados protegidos não aparecem: entre com seu usuário.'));
 }),
 push:button=>syncAction(button,'Enviando para a nuvem…',()=>pushNow(false)),
 pull:button=>syncAction(button,'Baixando da nuvem…',async()=>{
  const pulled=await pullState();
  if(!pulled){setText('#sync-status','A nuvem ainda não tem dados. Use “Enviar para a nuvem” primeiro.');return;}
  if(!hasLocalChanges()){applyPulled(pulled);return;}
  setText('#sync-status','');
  askInPage('sync-confirm','Os dados da nuvem (atualizados em '+dateTime(pulled.remoteAt)+': '+dataSummary(pulled.data)+') vão substituir os deste navegador, que têm alterações não enviadas ('+dataSummary(db)+'). Deseja continuar?',[
   {label:'Cancelar',icon:'times',run:()=>focusAfterRender('[data-sync="pull"]')},
   {label:'Substituir pelos da nuvem',icon:'cloud-download',kind:'primary',run:()=>applyPulled(pulled)}
  ]);
 }),
 logout:button=>syncAction(button,'Saindo…',async()=>{
  await signOut();render();focusAfterRender('[name="email"]');showToast('Sessão encerrada.');
 }),
 forget:button=>syncAction(button,'Removendo configuração…',async()=>{
  await signOut();clearSyncConfig();render();focusAfterRender('[name="url"]');showToast('Configuração da sincronização removida. Os cadastros deste navegador foram mantidos.');
 })
};

document.addEventListener('click',event=>{
 const button=event.target.closest('button');
 if(!button||!root.contains(button))return;
 const data=button.dataset;
 if(data.choice){
  const choice=pageChoices[data.choice]?.[Number(data.index)];
  closeInPage(data.choice);choice?.run?.();return;
 }
 if(data.backupExport!==undefined)exportBackup();
 if(data.csv)exportCsv(data.csv);
 if(data.demo!==undefined)restoreDemo();
 if(data.sync)syncHandlers[data.sync]?.(button);
});
document.addEventListener('change',event=>{
 if(event.target.id!=='backup-file')return;
 const file=event.target.files[0];
 readBackupFile(file).finally(()=>{event.target.value='';});
});
document.addEventListener('submit',event=>{
 const formEl=event.target;
 if(formEl.id!=='sync-config'&&formEl.id!=='sync-login')return;
 event.preventDefault();
 const values=new FormData(formEl);
 setText('#sync-error','');setText('#sync-status','');
 if(formEl.id==='sync-config'){
  try{
   const {url,key}=checkSyncConfig(values.get('url'),values.get('key'));
   saveSyncConfig({url,key,enabled:values.has('enabled'),autoSend:values.has('autoSend')});
  }catch(err){setText('#sync-error',err.message);return;}
  render();focusAfterRender('#sync-config [type="submit"]');
  showToast('Configuração da sincronização salva.');
  return;
 }
 const submit=formEl.querySelector('[type="submit"]');
 syncAction(submit,'Entrando…',async()=>{
  const session=await signIn(values.get('email'),values.get('password'));
  render();focusAfterRender('[data-sync="test"]');
  showToast('Conectado como '+(session.email||'usuário')+'.');
 });
});
