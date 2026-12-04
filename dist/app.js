'use strict';
const $ = (selector, parent = document) => parent.querySelector(selector);
const icons = (name) => '<i class="pi pi-' + name + '" aria-hidden="true"></i>';
const escape = (value) => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
const options = (items, value) => items.map(([id,name]) => '<option value="'+escape(id)+'" '+(id===value?'selected':'')+'>'+escape(name)+'</option>').join('');
const action = (label, icon, attrs, kind='btn') => '<button type="button" class="'+kind+'" '+attrs+'>'+icons(icon)+label+'</button>';
const iconButton = (label, icon, attrs) => action('',icon,'aria-label="'+label+'" title="'+label+'" '+attrs,'icon-btn');
// Coordenadas demonstrativas na região de Arapiraca, Craíbas e Igaci (AL).
const stop = (id,nome,lat,lng) => ({id,nome,lat,lng});
const portaria = ['Portaria MVV',-9.65000,-36.73000];
const seed = {
 motoristas:[
  {id:'m1',nome:'André Lima',cnh:'D',telefone:'(82) 90000-0101',status:'Ativo'},
  {id:'m2',nome:'Marina Santos',cnh:'D',telefone:'(82) 90000-0102',status:'Ativo'},
  {id:'m3',nome:'Rafael Costa',cnh:'E',telefone:'(82) 90000-0103',status:'Ativo'},
  {id:'m4',nome:'Patrícia Melo',cnh:'D',telefone:'(82) 90000-0104',status:'Ativo'},
  {id:'m5',nome:'João Rocha',cnh:'D',telefone:'(82) 90000-0105',status:'Inativo'}
 ],
 rotas:[
  {id:'r1',codigo:'ROT-000001',nome:'Arapiraca · Unidade MVV',motorista:'m1',saida:'05:40',turno:'Manhã',veiculo:'Ônibus 01',vagas:32,status:'Ativa',pontos:[stop('r1-1','Terminal Arapiraca',-9.75250,-36.66120),stop('r1-2','Ponto Primavera',-9.73880,-36.67460),stop('r1-3','Ponto Planalto',-9.71520,-36.69380),stop('r1-4',...portaria)]},
  {id:'r2',codigo:'ROT-000002',nome:'Craíbas · Unidade MVV',motorista:'m2',saida:'06:10',turno:'Manhã',veiculo:'Micro-ônibus 02',vagas:20,status:'Ativa',pontos:[stop('r2-1','Praça de Craíbas',-9.61800,-36.77000),stop('r2-2','Ponto Centro',-9.62240,-36.76390),stop('r2-3','Ponto Alto',-9.63460,-36.74870),stop('r2-4',...portaria)]},
  {id:'r3',codigo:'ROT-000003',nome:'Igaci · Unidade MVV',motorista:'m3',saida:'13:20',turno:'Tarde',veiculo:'Micro-ônibus 03',vagas:20,status:'Ativa',pontos:[stop('r3-1','Terminal Igaci',-9.53700,-36.63400),stop('r3-2','Ponto Lagoa',-9.56950,-36.66280),stop('r3-3','Ponto Leste',-9.60820,-36.69940),stop('r3-4',...portaria)]},
  {id:'r4',codigo:'ROT-000004',nome:'Unidade MVV · Arapiraca',motorista:'m4',saida:'18:00',turno:'Noite',veiculo:'Ônibus 04',vagas:32,status:'Planejada',pontos:[stop('r4-1',...portaria),stop('r4-2','Ponto Primavera',-9.73880,-36.67460),stop('r4-3','Terminal Arapiraca',-9.75250,-36.66120)]}
 ].map(r=>({...r,tracado:[r.pontos.map(p=>[p.lat,p.lng])]})),
 passageiros:[['Alice Ribeiro','r1','Operações','r1-1'],['Bruno Nunes','r1','Manutenção','r1-2'],['Camila Alves','r1','Operações','r1-2'],['Daniel Silva','r2','Logística','r2-1'],['Elisa Pereira','r2','Administrativo','r2-3'],['Felipe Gomes','r2','Manutenção',''],['Gabriela Dias','r3','Operações','r3-1'],['Henrique Ramos','r3','Logística','r3-2']].map(([nome,rota,setor,parada],i)=>({id:'p'+i,nome,rota,parada,setor,status:'Ativo'}))
};
const newId = () => globalThis.crypto?.randomUUID?.() || 'id-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,10);
const plain = value => value!==null && typeof value==='object' && !Array.isArray(value);
const sameName = (a,b) => String(a??'').trim().toLowerCase()===String(b??'').trim().toLowerCase();
// Valida a estrutura salva e converte dados antigos (v1) para o formato atual.
// É o ponto único de validação: usado ao abrir o app, ao importar backups e ao baixar da nuvem.
function normalizeData(data, legacy=false){
 if(!plain(data)||!['motoristas','rotas','passageiros'].every(key=>Array.isArray(data[key])))return null;
 const records = key => {
  const seen=new Set();
  // Ignora itens sem identificador e identificadores repetidos (mantém o primeiro).
  return data[key].filter(item=>plain(item)&&item.id!==undefined&&item.id!==null&&item.id!==''&&!seen.has(String(item.id))&&seen.add(String(item.id))).map(item=>({...item,id:String(item.id),nome:String(item.nome??''),status:String(item.status??'')}));
 };
 const motoristas=records('motoristas');
 const rotas=records('rotas').map(route=>{
  const model=legacy?seed.rotas.find(r=>r.id===route.id):null;
  const pontos=(Array.isArray(route.pontos)?route.pontos:[]).filter(plain).map(point=>{
   const {x,y,...rest}=point;
   const stopData={...rest,nome:String(rest.nome??''),id:rest.id?String(rest.id):''};
   if(!located(stopData)){
    delete stopData.lat;delete stopData.lng;
    const match=model?.pontos.find(p=>sameName(p.nome,stopData.nome));
    if(match)Object.assign(stopData,{lat:match.lat,lng:match.lng,id:stopData.id||match.id});
   }
   return stopData;
  });
  const used=new Set();
  pontos.forEach(point=>{if(!point.id||used.has(point.id))point.id=newId();used.add(point.id);});
  let tracado=Array.isArray(route.tracado)?route.tracado.filter(segment=>Array.isArray(segment)&&segment.every(pos=>Array.isArray(pos)&&validCoordinate(pos[0],pos[1]))):[];
  if(model&&!tracado.length&&pontos.length===model.pontos.length&&pontos.every((p,i)=>sameName(p.nome,model.pontos[i].nome)))tracado=structuredClone(model.tracado);
  const normalized={...route,codigo:String(route.codigo??''),saida:String(route.saida??''),pontos,tracado};
  if(!(hasMetrics(route)&&route.distanciaKm>=0&&route.duracaoMin>=0)){delete normalized.distanciaKm;delete normalized.duracaoMin;}
  return normalized;
 });
 const passageiros=records('passageiros').map(passenger=>{
  const route=rotas.find(r=>r.id===passenger.rota);
  const parada=route?.pontos.some(p=>p.id===passenger.parada)?passenger.parada:'';
  return {...passenger,rota:route?route.id:'',parada};
 });
 return {motoristas,rotas,passageiros};
}
function loadData(){
 const current=normalizeData(dataStore.readCurrent());
 if(current)return current;
 const migrated=normalizeData(dataStore.readLegacy(),true);
 if(migrated){
  try{dataStore.save(migrated,'migration');dataStore.removeLegacy();}catch{}
  return migrated;
 }
 return structuredClone(seed);
}
// Entrada de dados externos (arquivo de backup ou nuvem). Aceita o envelope de exportação
// ({app, version, exportedAt, motoristas, rotas, passageiros}) ou só as três listas.
// Lança Error com mensagem em português quando o conteúdo não é aproveitável.
function acceptData(raw){
 if(!plain(raw))throw Error('O conteúdo não está no formato de backup do Rotas MVV.');
 if(raw.app!==undefined&&raw.app!=='rotas-mvv')throw Error('Este arquivo não é um backup do Rotas MVV.');
 const version=raw.version===undefined?STORAGE_VERSION:Number(raw.version);
 if(!Number.isInteger(version)||version<1)throw Error('A versão informada no backup é inválida.');
 if(version>STORAGE_VERSION)throw Error('Este backup foi gerado por uma versão mais nova do aplicativo (versão '+version+'). Atualize a página e tente novamente.');
 const data=normalizeData(raw,version===1);
 if(!data)throw Error('O backup não tem as listas de motoristas, rotas e passageiros esperadas.');
 return data;
}
// Documento completo, com versão e data, usado no backup em arquivo e na nuvem.
const exportEnvelope = (data=db) => ({app:'rotas-mvv',version:STORAGE_VERSION,exportedAt:new Date().toISOString(),...structuredClone(data)});
let db=loadData();
const pages={
 painel:{nome:'Visão geral',url:'',icon:'th-large'},
 rotas:{nome:'Rotas',url:'/consulta',icon:'directions'},
 mapa:{nome:'Mapa de rotas',url:'/mapa',icon:'map'},
 motoristas:{nome:'Motoristas',url:'/cadastros/motoristas',icon:'id-card'},
 passageiros:{nome:'Passageiros',url:'/cadastros/passageiros',icon:'users'},
 dados:{nome:'Backup e dados',url:'/dados',icon:'database'}
};
const singular={rotas:'rota',motoristas:'motorista',passageiros:'passageiro'};
const colors=['#1d5735','#947616','#517563','#9b5429','#254b62'];
const color = id => colors[Math.max(0,db.rotas.findIndex(r=>r.id===id))%colors.length];
const badge = status => '<span class="badge '+({Planejada:'plan',Inativo:'off',Inativa:'off'}[status]||'')+'">'+icons(({Planejada:'clock',Inativo:'ban',Inativa:'ban'})[status]||'check-circle')+escape(status)+'</span>';
const href = page => '#/rotas-transporte'+pages[page].url;
const driver = id => db.motoristas.find(item=>item.id===id)?.nome || '-';
const routeName = id => db.rotas.find(item=>item.id===id)?.nome || '-';
const stopName = (routeId,stopId) => db.rotas.find(r=>r.id===routeId)?.pontos.find(p=>p.id===stopId)?.nome || '-';
const boarding = (routeId,stopId) => db.passageiros.filter(p=>p.rota===routeId&&p.parada===stopId&&p.status==='Ativo').length;
const occupants = id => db.passageiros.filter(item=>item.rota===id && item.status==='Ativo').length;
const codeNumber = code => {const match=/^ROT-(\d{1,15})$/.exec(String(code??'').trim());return match?Number(match[1]):0;};
const routesOrdered = () => [...db.rotas].sort((a,b)=>a.saida.localeCompare(b.saida));
let page='painel', selected='', query='', filter='', listPage=0, toastTimer, draft, editing;
const root=$('#conteudo'), dialog=$('#editor'), form=$('#record-form');
function showToast(message){
 clearTimeout(toastTimer); $('#toast').textContent=message;
 toastTimer=setTimeout(()=>$('#toast').textContent='',5000);
}
function navigate(target, status=''){
 query='';filter=status;listPage=0;
 if(location.hash===href(target)){render();root.focus({preventScroll:true});}
 else location.hash=href(target);
}
function syncNavigation(){
 const next=Object.keys(pages).find(key=>href(key)===location.hash)||'painel';
 if(next!==page&&next!=='mapa') selected='';
 page=next; render();
 $('.sidebar').classList.remove('open');$('#menu').setAttribute('aria-expanded','false');
}
function heading(title,desc,btn=''){
 return '<div class="crumb"><a href="'+href('painel')+'">Transporte</a>'+icons('chevron-right')+'<span>'+title+'</span></div><div class="page-head"><div><h1>'+title+'</h1><p>'+desc+'</p></div>'+btn+'</div>';
}
function countCard(label,count,description,icon,target,status=''){
 return '<button class="stat" data-go="'+target+'" data-status="'+status+'"><span class="label">'+label+'</span><strong class="number">'+count+'</strong><small>'+description+'</small><span class="symbol">'+icons(icon)+'</span></button>';
}
function mapFrame(id, large=false){
 return '<div class="map-frame '+(large?'large':'')+'"><div class="geo-map" id="'+id+'" aria-label="Mapa geográfico de Alagoas"></div></div><p class="geo-status" role="status"></p>';
}
function legend(){
 return '<div class="legend">'+db.rotas.filter(r=>r.status==='Ativa').map(r=>'<button data-map-select="'+escape(r.id)+'" aria-pressed="'+(selected===r.id)+'"><span class="line-key" style="--route:'+color(r.id)+'"></span>'+escape(r.nome.split(' · ')[0])+'</button>').join('')+'</div>';
}
function dashboard(){
 const active=db.rotas.filter(r=>r.status==='Ativa');
 const trips=routesOrdered().filter(r=>r.status!=='Inativa').slice(0,4);
 return heading('Visão geral','Acompanhe os itinerários, as saídas e os cadastros do transporte.',action('Cadastrar rota','plus','data-edit="rotas"','btn primary'))+
 '<div class="stats">'+countCard('Rotas ativas',active.length,db.rotas.length+' rotas cadastradas','directions','rotas','Ativa')+countCard('Motoristas ativos',db.motoristas.filter(r=>r.status==='Ativo').length,db.motoristas.length+' motoristas cadastrados','id-card','motoristas','Ativo')+countCard('Passageiros ativos',db.passageiros.filter(r=>r.status==='Ativo').length,db.passageiros.filter(r=>r.rota&&r.status==='Ativo').length+' vinculados a rotas','users','passageiros','Ativo')+countCard('Paradas ativas',active.reduce((total,r)=>total+r.pontos.length,0),'Pontos nos itinerários ativos','map-marker','mapa')+'</div>'+
 '<div class="overview"><section class="panel"><div class="panel-head"><div><h2>Mapa de rotas</h2><p class="muted">Itinerários ativos e pontos de embarque</p></div><a class="btn" href="'+href('mapa')+'">'+icons('map')+'Abrir mapa</a></div>'+mapFrame('route-map')+legend()+'</section>'+
 '<section class="panel"><div class="panel-head"><div><h2>Horários de saída</h2><p class="muted">Programação por turno</p></div>'+icons('clock')+'</div><ul class="departures">'+(trips.length?trips.map(r=>'<li><span class="time">'+escape(r.saida)+'</span><div><strong>'+escape(r.nome)+'</strong><small>'+escape(r.turno)+' · '+escape(driver(r.motorista))+'</small></div>'+badge(r.status)+'</li>').join(''):'<li>Sem saídas programadas.</li>')+'</ul><div class="departure-foot"><a class="text-btn" href="'+href('rotas')+'">Ver todas as rotas</a></div></section></div>'+
 '<section class="panel"><div class="panel-head"><h2>Rotas cadastradas</h2><a class="text-btn" href="'+href('rotas')+'">Abrir consulta</a></div>'+table('rotas',routesOrdered().slice(0,4))+'</section>';
}
const columns={rotas:['Rota','Motorista','Saída','Ocupação','Status','Ações'],motoristas:['Motorista','Categoria da CNH','Telefone','Status','Ações'],passageiros:['Passageiro','Setor','Rota','Parada de embarque','Status','Ações']};
function table(type, records){
 const cell = value => '<td>'+value+'</td>';
 return '<div class="table-wrap" tabindex="0" aria-label="Tabela de '+type+'"><table aria-label="'+type+'"><thead><tr>'+columns[type].map(c=>'<th scope="col">'+c+'</th>').join('')+'</tr></thead><tbody>'+
 (records.length?records.map(r=>{
 let cells=[escape(r.nome)];
 if(type==='rotas')cells=['<strong>'+escape(r.nome)+'</strong><small><code>'+escape(r.codigo)+'</code></small>',escape(driver(r.motorista)),escape(r.saida),occupants(r.id)+' / '+escape(r.vagas)];
 if(type==='motoristas')cells.push(escape(r.cnh),escape(r.telefone||'-'));
 if(type==='passageiros')cells.push(escape(r.setor),escape(routeName(r.rota)),escape(r.rota&&r.parada?stopName(r.rota,r.parada):'Não informada'));
 return '<tr>'+[...cells,badge(r.status),(type==='rotas'?iconButton('Ver no mapa: '+escape(r.nome),'map-marker','data-view="'+escape(r.id)+'"')+' ':'')+iconButton('Editar '+singular[type]+': '+escape(r.nome),'pencil','data-edit="'+type+'" data-id="'+escape(r.id)+'"')].map(cell).join('')+'</tr>';
 }).join(''):'<tr><td class="empty" style="text-align:center" colspan="'+columns[type].length+'">Nenhum registro encontrado para os filtros informados.</td></tr>')+
 '</tbody></table></div>';
}
function list(type){
 const status=type==='rotas'?['Ativa','Planejada','Inativa']:['Ativo','Inativo'];
 const normalize=s=>String(s).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
 const source= type==='rotas'?routesOrdered():db[type];
 const rows=source.filter(r=>(!filter||r.status===filter)&&normalize([r.nome,r.codigo,r.setor,r.cnh,r.telefone,driver(r.motorista),routeName(r.rota),r.parada?stopName(r.rota,r.parada):''].join(' ')).includes(normalize(query)));
 const pagesCount=Math.max(1,Math.ceil(rows.length/10));
 listPage=Math.min(listPage,pagesCount-1);
 return heading(pages[type].nome,({rotas:'Gerencie horários, veículos, motoristas e paradas.',motoristas:'Mantenha atualizados os motoristas do transporte.',passageiros:'Cadastre passageiros e vincule cada pessoa à sua rota.'})[type],action('Cadastrar '+singular[type],'plus','data-edit="'+type+'"','btn primary'))+
 '<section class="panel"><div class="panel-head"><h2>Consulta de '+type+'</h2></div><form id="filters" class="filters"><label>Buscar<input name="busca" type="search" value="'+escape(query)+'" placeholder="Digite um nome ou termo"></label><label>Status<select name="status">'+options([['','Todos'],...status.map(s=>[s,s])],filter)+'</select></label><button class="btn" type="submit">'+icons('search')+'Pesquisar</button>'+action('Limpar','filter-slash','data-clear')+'</form>'+
 table(type,rows.slice(listPage*10,listPage*10+10))+'<div class="table-foot"><small>'+rows.length+' '+(rows.length===1?'registro':'registros')+' · Página '+(listPage+1)+' de '+pagesCount+'</small><div class="pagination">'+iconButton('Página anterior','chevron-left','data-page="-1" '+(listPage?'':'disabled'))+iconButton('Próxima página','chevron-right','data-page="1" '+(listPage+1<pagesCount?'':'disabled'))+'</div></div></section>';
}
function unassignedNote(routeId){
 const count=db.passageiros.filter(p=>p.rota===routeId&&p.status==='Ativo'&&!p.parada).length;
 return count?'<p><strong>Sem parada informada</strong> '+plural(count,'passageiro','passageiros')+'</p>':'';
}
function mapPage(){
 const route=db.rotas.find(r=>r.id===selected);
 return heading('Mapa de rotas','Selecione um itinerário para consultar suas paradas na ordem de embarque.',route?action('Editar rota','pencil','data-edit="rotas" data-id="'+escape(route.id)+'"','btn primary'):'')+
 '<div class="overview"><section class="panel"><div class="panel-head"><h2>Trajetos e paradas</h2><label class="map-select">Itinerário<select id="map-select">'+options([['','Todas as rotas'],...db.rotas.map(r=>[r.id,r.nome])],selected)+'</select></label></div>'+mapFrame('route-map',true)+'</section>'+
 '<section class="panel"><div class="panel-head"><h2>'+(route?escape(route.nome):'Itinerários cadastrados')+'</h2>'+(route?badge(route.status):'')+'</div>'+(route?
 '<div class="detail"><p><strong>Saída</strong> '+escape(route.saida)+' · '+escape(route.turno)+'</p><p><strong>Motorista</strong> '+escape(driver(route.motorista))+'</p><p><strong>Ocupação</strong> '+occupants(route.id)+' de '+escape(route.vagas)+' vagas</p>'+(hasMetrics(route)?'<p><strong>Percurso</strong> '+escape(routeMetrics(route))+' <small>(estimativa)</small></p>':'')+unassignedNote(route.id)+'</div>'+shareActions(route)+'<ol class="itinerary">'+route.pontos.map((p,i)=>'<li><span class="point-num">'+(i+1)+'</span><div>'+escape(p.nome)+'<small class="boarding">'+icons('users')+plural(boarding(route.id,p.id),'passageiro embarca','passageiros embarcam')+' nesta parada</small>'+navigationLinks(p)+'</div></li>').join('')+'</ol>':
 '<ol class="itinerary">'+db.rotas.map(r=>'<li><span class="line-key" style="--route:'+color(r.id)+'"></span><button class="text-btn" data-map-select="'+escape(r.id)+'">'+escape(r.nome)+'</button></li>').join('')+'</ol>')+'</section></div>';
}
function render(){releaseMap(false);
 $('#navigation').innerHTML='<span class="menu-label">Gestão de transporte</span>'+Object.entries(pages).map(([key,p])=>'<a class="nav-link" href="'+href(key)+'" '+(key===page?'aria-current="page"':'')+'>'+icons(p.icon)+p.nome+'</a>').join('');
 root.innerHTML=page==='painel'?dashboard():page==='mapa'?mapPage():page==='dados'?dataPage():list(page);
 drawOverview();
}
function drawOverview(){
 const container=$('#route-map');
 if(!container)return;
 const routes=db.rotas.filter(r=>selected?r.id===selected:page==='mapa'||r.status==='Ativa');
 displayMap(container,routes,false);
}
const field = (label,name,value,type='text',attrs='') => '<label>'+label+'<input '+attrs+' name="'+name+'" type="'+type+'" value="'+escape(value)+'"></label>';
const selectField = (label,name,items,value,required=true) => '<label>'+label+'<select name="'+name+'" '+(required?'required':'')+'>'+options(items,value)+'</select></label>';
const optionValues = items => items.map(item=>[item,item]);
const recordOptions = items => items.map(item=>[item.id,item.nome]);
let pendingPoint=null;
function stopOptions(routeId,value){
 const route=db.rotas.find(r=>r.id===routeId);
 return options([['',route?'Não informada':'Selecione uma rota primeiro'],...(route?.pontos||[]).map((p,i)=>[p.id,(i+1)+'. '+p.nome])],value);
}
function refreshStopSelect(){
 const select=$('[name="parada"]',form),route=$('[name="rota"]',form)?.value;
 if(!select)return;
 select.innerHTML=stopOptions(route,select.value);
 select.disabled=!route;
}
function openEditor(type,id){
 const current=db[type].find(item=>item.id===id);
 editing={type,id:current?.id};
 draft=structuredClone(current||{status:type==='rotas'?'Planejada':'Ativo',pontos:[]});
 pendingPoint=null;
 if(type==='rotas')resetRouting();
 const statuses=type==='rotas'?['Ativa','Planejada','Inativa']:['Ativo','Inativo'];
 let fields=field('Nome *','nome',draft.nome,'text','required maxlength="100"');
 if(type==='rotas')fields+=
  selectField('Motorista *','motorista',[['','Selecione'],...recordOptions(db.motoristas.filter(m=>m.status==='Ativo'||m.id===draft.motorista))],draft.motorista)+
  field('Horário de saída *','saida',draft.saida,'time','required')+
  selectField('Turno *','turno',optionValues(['Manhã','Tarde','Noite']),draft.turno)+
  field('Veículo *','veiculo',draft.veiculo,'text','required maxlength="60"')+
  field('Capacidade de passageiros *','vagas',draft.vagas,'number','required min="1" max="1000" step="1"');
 if(type==='motoristas')fields+=selectField('Categoria da CNH *','cnh',[['','Selecione'],...optionValues(['B','C','D','E'])],draft.cnh)+field('Telefone','telefone',draft.telefone,'tel','maxlength="25"');
 if(type==='passageiros')fields+=field('Setor *','setor',draft.setor,'text','required maxlength="80"')+
  selectField('Rota','rota',[['','Sem rota'],...recordOptions(db.rotas.filter(r=>r.status!=='Inativa'||r.id===draft.rota))],draft.rota,false)+
  '<label>Parada de embarque<select name="parada" aria-describedby="parada-hint">'+stopOptions(draft.rota,draft.parada)+'</select><small class="muted" id="parada-hint">Opcional. Lista as paradas da rota selecionada.</small></label>';
 fields+=selectField('Status *','status',optionValues(statuses),draft.status);
 form.innerHTML='<div class="dialog-head"><h2 id="editor-title">'+(current?'Editar ':'Cadastrar ')+singular[type]+'</h2>'+iconButton('Fechar formulário','times','data-close')+'</div>'+
 '<div class="dialog-body"><p class="muted" style="margin-bottom:8px">* Campos obrigatórios</p><div class="form-grid">'+fields+'</div>'+
 (type==='rotas'?'<section class="stops"><h2>Paradas do itinerário *</h2><p class="muted">Busque um endereço, clique no mapa ou informe as coordenadas para marcar uma parada. Use o ícone de localização para reposicionar uma parada.</p>'+geoSearchTools()+mapFrame('edit-map')+routingTools()+geoEditorTools()+'<ol class="points" id="points"></ol></section>':'')+
 '<p class="err" id="form-error" role="alert"></p></div><div class="dialog-foot"><div class="foot-actions">'+(current?action('Excluir','trash','data-delete','btn danger'):'')+action('Cancelar','times','data-close')+'<button type="submit" class="btn primary">'+icons('check')+'Salvar '+singular[type]+'</button></div>'+
 '<div class="confirm" id="confirm" role="group" aria-labelledby="confirm-text" hidden><p id="confirm-text" role="alert"></p><div class="confirm-actions" id="confirm-actions"></div></div></div>';
 dialog.showModal();
 if(type==='rotas'){refreshPoints();trackStatus();}
 if(type==='passageiros')refreshStopSelect();
 pristine=snapshot();
 $('[name="nome"]',form).focus();
}
function refreshPoints(focusIndex){
 const points=$('#points');
 points.innerHTML=draft.pontos.map((p,i)=>'<li><span class="point-num">'+(i+1)+'</span><label><span class="muted">Nome da parada '+(i+1)+' *</span><input aria-label="Nome da parada '+(i+1)+'" data-point-name="'+i+'" data-stop-id="'+escape(p.id)+'" placeholder="'+(suggesting.has(p.id)?'Buscando nome sugerido…':'')+'" required maxlength="80" value="'+escape(p.nome)+'"><small>'+positionLabel(p)+'</small></label>'+iconButton('Localizar parada '+(i+1),'map-marker','data-locate="'+i+'"')+
 iconButton('Subir parada '+(i+1),'arrow-up','data-move="'+i+'" data-offset="-1" '+(i?'':'disabled'))+
 iconButton('Descer parada '+(i+1),'arrow-down','data-move="'+i+'" data-offset="1" '+(i+1<draft.pontos.length?'':'disabled'))+
 iconButton('Remover parada '+(i+1),'trash','data-remove="'+i+'"')+'</li>').join('');
 drawEditor();
 if(focusIndex!==undefined) $('[data-point-name="'+focusIndex+'"]',form)?.focus();
}
function drawEditor(){
 if(draft?.pontos){displayMap($('#edit-map'),[{...draft,id:editing.id}],true);metricsStatus();}
}
function addPoint(point){
 draft.pontos.push({nome:'',...point,id:newId()});
 refreshPoints(draft.pontos.length-1);
}
const showError = message => {const el=$('#form-error');if(el)el.textContent=message;};
const plural = (count,one,many) => count+' '+(count===1?one:many);
const nameList = records => records.map(r=>'“'+r.nome+'”').join(', ');
const capitalize = text => text[0].toUpperCase()+text.slice(1);
let confirmChoices=[], confirmReturn=null, pristine='';
const snapshot = () => JSON.stringify([[...new FormData(form)],draft?.pontos||[],draft?.tracado||[],draft?.distanciaKm??null,draft?.duracaoMin??null]);
// Fechar (Esc, Cancelar ou X) com alterações pede confirmação antes de descartar o rascunho.
function requestClose(){
 if(!dialog.open)return;
 if(snapshot()===pristine){dialog.close();return;}
 askConfirm('Há alterações não salvas neste formulário. Deseja descartá-las?',[
  {label:'Continuar editando',icon:'arrow-left'},
  {label:'Descartar alterações',icon:'trash',kind:'danger',run:()=>dialog.close()}
 ]);
}
function handleEscape(event){
 event.preventDefault();
 if(!dismissConfirm())requestClose();
}
// Etapa de confirmação exibida dentro do próprio formulário (sem window.confirm).
function askConfirm(message,choices){
 confirmChoices=choices;confirmReturn=document.activeElement;
 showError('');
 $('.foot-actions',form).hidden=true;
 const box=$('#confirm');box.hidden=false;
 $('#confirm-text').textContent=message;
 $('#confirm-actions').innerHTML=choices.map((choice,i)=>action(choice.label,choice.icon,'data-confirm="'+i+'"','btn '+(choice.kind||''))).join('');
 $('[data-confirm]',box).focus();
}
function dismissConfirm(restoreFocus=true){
 const box=$('#confirm');
 if(!box||box.hidden)return false;
 box.hidden=true;$('.foot-actions',form).hidden=false;confirmChoices=[];
 $('#confirm-actions').innerHTML='';
 if(restoreFocus)(confirmReturn?.isConnected&&!confirmReturn.closest('[hidden]')?confirmReturn:$('[name="nome"]',form))?.focus();
 return true;
}
function persist(next){
 try{dataStore.save(next,'local');}
 catch{showError('O navegador bloqueou o armazenamento local. Libere o armazenamento e tente novamente.');return false;}
 db=next;return true;
}
// Substitui todos os cadastros por dados já validados por acceptData() (backup, demonstração ou nuvem).
function replaceData(next,origin){
 try{dataStore.save(next,origin);}catch{return false;}
 db=next;selected='';
 if(dialog.open)dialog.close();
 render();return true;
}
function finishEdit(message,focusId){
 dialog.close();
 render();
 const nextFocus=focusId?$('[data-id="'+CSS.escape(focusId)+'"]',root):$('.page-head .primary',root);
 (nextFocus||root).focus({preventScroll:true});
 showToast(message);
}
function deleteRecord(){
 const {type,id}=editing;
 const current=db[type].find(item=>item.id===id);
 if(!current)return;
 const feminine=type==='rotas';
 if(type==='motoristas'){
  const linked=db.rotas.filter(r=>r.motorista===id);
  if(linked.length){showError('Não é possível excluir este motorista: ele está atribuído '+(linked.length===1?'à rota ':'às rotas ')+nameList(linked)+'. Atribua outro motorista antes de excluir.');return;}
 }
 const affected=type==='rotas'?db.passageiros.filter(p=>p.rota===id):[];
 const message='Excluir '+(feminine?'a ':'o ')+singular[type]+' “'+current.nome+'”? '+
  (affected.length?plural(affected.length,'passageiro vinculado ficará','passageiros vinculados ficarão')+' sem rota. ':'')+'Esta ação não pode ser desfeita.';
 askConfirm(message,[
  {label:'Voltar',icon:'arrow-left'},
  {label:'Excluir '+singular[type],icon:'trash',kind:'danger',run:()=>{
   const next={...db,[type]:db[type].filter(item=>item.id!==id)};
   if(type==='rotas')next.passageiros=db.passageiros.map(p=>p.rota===id?{...p,rota:'',parada:''}:p);
   if(!persist(next))return;
   if(selected===id)selected='';
   finishEdit(capitalize(singular[type])+(feminine?' excluída':' excluído')+' com sucesso.'+(affected.length?' '+plural(affected.length,'passageiro desvinculado.','passageiros desvinculados.'):''));
  }}
 ]);
}
function saveRecord(event){
 event.preventDefault();
 const {type,id}=editing;
 const values=Object.fromEntries([...new FormData(form)].map(([key,value])=>[key,value.trim()]));
 if(!values.nome || (type==='passageiros'&&!values.setor) || (type==='rotas'&&!values.veiculo)){
  showError('Preencha os campos obrigatórios com um nome ou uma descrição.');return;
 }
 if(type==='rotas'){
  if(draft.pontos.length<2||draft.pontos.some(p=>!p.nome.trim())){showError('Marque pelo menos duas paradas e preencha o nome de cada uma.');$('#edit-map').focus();return;}
  if(occupants(id)>Number(values.vagas)){showError('Informe uma capacidade igual ou superior ao número de passageiros ativos já vinculados.');return;}
 }
 if(type==='motoristas'&&values.status==='Inativo'&&id){
  const linked=db.rotas.filter(r=>r.motorista===id&&r.status!=='Inativa');
  if(linked.length){showError('Não é possível inativar este motorista: ele está atribuído '+(linked.length===1?'à rota ativa ou planejada ':'às rotas ativas ou planejadas ')+nameList(linked)+'. Atribua outro motorista ou inative '+(linked.length===1?'a rota':'as rotas')+' antes.');return;}
 }
 if(type==='passageiros'&&values.rota&&values.status==='Ativo'){
  const route=db.rotas.find(r=>r.id===values.rota);
  const count=db.passageiros.filter(p=>p.id!==id&&p.rota===values.rota&&p.status==='Ativo').length;
  if(route&&count>=Number(route.vagas)){showError('A rota selecionada está lotada. Selecione outra rota ou aumente a capacidade.');return;}
 }
 const record={...values,id:id||newId()};
 if(type==='passageiros'){
  const route=db.rotas.find(r=>r.id===values.rota);
  record.parada=route?.pontos.some(p=>p.id===values.parada)?values.parada:'';
 }
 if(type==='rotas'){
  const lastCode=Math.max(0,...db.rotas.map(r=>codeNumber(r.codigo)));
  record.codigo=draft.codigo||'ROT-'+String(lastCode+1).padStart(6,'0');
  record.vagas=Number(values.vagas);record.tracado=draft.tracado||[];
  if(hasMetrics(draft))Object.assign(record,{distanciaKm:draft.distanciaKm,duracaoMin:draft.duracaoMin});
  record.pontos=draft.pontos.map(p=>({...p,nome:p.nome.trim()}));
 }
 const store = (unlink=false) => {
  const next={...db,[type]:id?db[type].map(r=>r.id===id?record:r):[...db[type],record]};
  let unlinked=0;
  if(type==='rotas'){
   const stopIds=new Set(record.pontos.map(p=>p.id));
   next.passageiros=next.passageiros.map(p=>p.rota===id&&p.parada&&!stopIds.has(p.parada)?{...p,parada:''}:p);
  }
  if(unlink)next.passageiros=next.passageiros.map(p=>{
   if(p.rota!==id||p.status!=='Ativo')return p;
   unlinked++;return {...p,rota:'',parada:''};
  });
  if(!persist(next))return;
  finishEdit(capitalize(singular[type])+(type==='rotas'?' salva':' salvo')+' com sucesso.'+(unlinked?' '+plural(unlinked,'passageiro desvinculado.','passageiros desvinculados.'):''),id);
 };
 const previous=db[type].find(r=>r.id===id);
 const linkedActive=type==='rotas'&&id&&record.status==='Inativa'&&previous?.status!=='Inativa'?occupants(id):0;
 if(linkedActive){
  askConfirm('Esta rota será inativada e '+plural(linkedActive,'passageiro ativo está vinculado','passageiros ativos estão vinculados')+' a ela. Deseja desvinculá-'+(linkedActive===1?'lo':'los')+'?',[
   {label:'Voltar',icon:'arrow-left'},
   {label:'Manter vínculos',icon:'link',run:()=>store(false)},
   {label:'Desvincular e salvar',icon:'check',kind:'primary',run:()=>store(true)}
  ]);
  return;
 }
 store();
}
form.addEventListener('submit',saveRecord);
form.addEventListener('change',event=>{
 if(event.target.name==='rota')refreshStopSelect();
});
form.addEventListener('input',event=>{
 if(event.target.matches('[data-point-name]'))draft.pontos[Number(event.target.dataset.pointName)].nome=event.target.value;
});
form.addEventListener('click',event=>{
 const button=event.target.closest('button');
 if(button?.hasAttribute('data-confirm')){
  const choice=confirmChoices[Number(button.dataset.confirm)];
  dismissConfirm(!choice?.run);choice?.run?.();return;
 }
 if(button?.hasAttribute('data-delete')){deleteRecord();return;}
 if(button?.hasAttribute('data-close')){requestClose();return;}
 if(button?.hasAttribute('data-remove')){
  pendingPoint=null;const index=Number(button.dataset.remove);draft.pontos.splice(index,1);refreshPoints(Math.min(index,draft.pontos.length-1));
  if(!draft.pontos.length)$('#edit-map').focus();
  return;
 }
 if(button?.hasAttribute('data-move')){
  pendingPoint=null;const index=Number(button.dataset.move), destination=index+Number(button.dataset.offset);
  [draft.pontos[index],draft.pontos[destination]]=[draft.pontos[destination],draft.pontos[index]];
  refreshPoints(destination);return;
 }
 if(button?.hasAttribute('data-locate')){pendingPoint=Number(button.dataset.locate);setMode('parada');$('#geo-tip').textContent='Marque a posição de '+draft.pontos[pendingPoint].nome+' no mapa ou informe as coordenadas.';$('#edit-map').scrollIntoView({block:'center'});}
 if(button?.hasAttribute('data-coords'))insertCoords();
 if(button?.hasAttribute('data-undo')){draft.tracado?.pop();clearRouteMetrics();drawEditor();trackStatus();}
});
document.addEventListener('click',event=>{
 const nav=event.target.closest('.nav-link');
 if(nav){query='';filter='';listPage=0;if(location.hash===nav.getAttribute('href'))syncNavigation();return;}
 const button=event.target.closest('button');
 if(!button||dialog.contains(button))return;
 const data=button.dataset;
 if(button.id==='menu'){
  const open=$('.sidebar').classList.toggle('open');button.setAttribute('aria-expanded',String(open));
  if(open) $('.nav-link').focus();
 }
 if(data.go)navigate(data.go,data.status);
 if(data.edit)openEditor(data.edit,data.id);
 if(data.view){selected=data.view;navigate('mapa');}
 if(data.mapSelect){selected=page==='painel'&&selected===data.mapSelect?'':data.mapSelect;render();$('[data-map-select="'+CSS.escape(data.mapSelect)+'"]')?.focus({preventScroll:true});}
 if(data.clear!==undefined){query='';filter='';listPage=0;render();$('[name="busca"]').focus();}
 if(data.page){listPage+=Number(data.page);render();($('[data-page="'+data.page+'"]:not(:disabled)')||$('.table-wrap')).focus();}
});
root.addEventListener('submit',event=>{
 if(event.target.id!=='filters')return;
 event.preventDefault();
 const data=new FormData(event.target);
 query=data.get('busca').trim();filter=data.get('status');listPage=0;render();$('[name="busca"]').focus();
});
root.addEventListener('change',event=>{
 if(event.target.id==='map-select'){selected=event.target.value;render();$('#map-select').focus();}
});
dialog.addEventListener('keydown',event=>{if(event.key==='Escape')handleEscape(event);});
dialog.addEventListener('cancel',handleEscape);
dialog.addEventListener('close',()=>releaseMap(true));
let redraw;
window.addEventListener('resize',()=>{cancelAnimationFrame(redraw);redraw=requestAnimationFrame(()=>{drawOverview();if(dialog.open)drawEditor();});});
window.addEventListener('hashchange',()=>{syncNavigation();root.focus({preventScroll:true});window.scrollTo({top:0});});
syncNavigation();
