'use strict';
const $ = (selector, parent = document) => parent.querySelector(selector);
const icons = (name) => '<i class="pi pi-' + name + '" aria-hidden="true"></i>';
const escape = (value) => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
const options = (items, value) => items.map(([id,name]) => '<option value="'+escape(id)+'" '+(id===value?'selected':'')+'>'+escape(name)+'</option>').join('');
const action = (label, icon, attrs, kind='btn') => '<button type="button" class="'+kind+'" '+attrs+'>'+icons(icon)+label+'</button>';
const iconButton = (label, icon, attrs) => action('',icon,'aria-label="'+label+'" title="'+label+'" '+attrs,'icon-btn');
// Coordenadas demonstrativas na região de Arapiraca, Craíbas e Igaci (AL).
const stop = (id,nome,lat,lng) => ({id,nome,lat,lng});
const portaria = ['Portaria MVV (exemplo)',-9.65000,-36.73000];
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
const storageKey='mvv-rotas-transporte-v2', legacyKey='mvv-rotas-transporte-v1';
const newId = () => globalThis.crypto?.randomUUID?.() || 'id-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,10);
const plain = value => value!==null && typeof value==='object' && !Array.isArray(value);
// Valida a estrutura salva e converte dados antigos (v1) para o formato atual.
function normalizeData(data){
 if(!plain(data)||!['motoristas','rotas','passageiros'].every(key=>Array.isArray(data[key])))return null;
 const records = key => data[key].filter(item=>plain(item)&&item.id!==undefined&&item.id!=='').map(item=>({...item,id:String(item.id),nome:String(item.nome??''),status:String(item.status??'')}));
 const motoristas=records('motoristas');
 const rotas=records('rotas').map(route=>{
  const pontos=(Array.isArray(route.pontos)?route.pontos:[]).filter(plain).map(point=>{
   const {x,y,...rest}=point;
   const stopData={...rest,nome:String(rest.nome??''),id:rest.id?String(rest.id):''};
   if(!located(stopData)){
    delete stopData.lat;delete stopData.lng;

   }
   return stopData;
  });
  const used=new Set();
  pontos.forEach(point=>{if(!point.id||used.has(point.id))point.id=newId();used.add(point.id);});
  let tracado=Array.isArray(route.tracado)?route.tracado.filter(segment=>Array.isArray(segment)&&segment.every(pos=>Array.isArray(pos)&&validCoordinate(pos[0],pos[1]))):[];
  const normalized={...route,codigo:String(route.codigo??''),saida:String(route.saida??''),pontos,tracado};
  if(!(hasMetrics(route)&&route.distanciaKm>=0&&route.duracaoMin>=0)){delete normalized.distanciaKm;delete normalized.duracaoMin;}
  return normalized;
 });
 const passageiros=normalizeLinks(records('passageiros'),rotas);
 return {motoristas,rotas,passageiros};
}
function loadData(){
 const read = key => {try{return JSON.parse(localStorage.getItem(key));}catch{return null;}};
 const current=normalizeData(read(storageKey));
 if(current)return current;
 const migrated=normalizeData(read(legacyKey));
 if(migrated){
  try{localStorage.setItem(storageKey,JSON.stringify(migrated));localStorage.removeItem(legacyKey);}catch{}
  return migrated;
 }
 return structuredClone(seed);
}
let db;
const pages={
 painel:{nome:'Visão geral',url:'',icon:'th-large'},
 ocupacao:{nome:'Ocupação',url:'/ocupacao',icon:'chart-pie'},
 rotas:{nome:'Rotas',url:'/consulta',icon:'directions'},
 mapa:{nome:'Mapa de rotas',url:'/mapa',icon:'map'},
 motoristas:{nome:'Motoristas',url:'/cadastros/motoristas',icon:'id-card'},
 passageiros:{nome:'Passageiros',url:'/cadastros/passageiros',icon:'users'}
};
const singular={rotas:'rota',motoristas:'motorista',passageiros:'passageiro'};
const colors=['#1D5735','#A6871C','#306F38','#D9822B','#143021','#F1BE49','#B87333','#F2B880'];
const color = id => colors[Math.max(0,db.rotas.findIndex(r=>r.id===id))%colors.length];
const badge = status => '<span class="badge '+({Planejada:'plan',Inativo:'off',Inativa:'off'}[status]||'')+'">'+icons(({Planejada:'clock',Inativo:'ban',Inativa:'ban'})[status]||'check-circle')+escape(status)+'</span>';
const href = page => '#/rotas-transporte'+pages[page].url;
const driver = id => db.motoristas.find(item=>item.id===id)?.nome || '-';
const routeName = id => db.rotas.find(item=>item.id===id)?.nome || '-';
const stopName = (routeId,stopId) => db.rotas.find(r=>r.id===routeId)?.pontos.find(p=>p.id===stopId)?.nome || '-';
const boarding = (routeId,stopId) => routeLinks(routeId).filter(link=>link.parada===stopId).length;
const occupants = id => routeLinks(id).length;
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
function capacityMeter(route){
 const {used,total,free,rate}=occupancyInfo(route);
 return '<button class="mvv-meter" data-cabin="'+escape(route.id)+'" aria-label="Ver poltronas de '+escape(route.nome)+', '+free+' livres">'+
  '<span>'+used+' / '+total+'</span><small>'+free+' livres</small>'+
  '<progress class="'+(rate>=.8?'mvv-busy':'')+'" max="100" value="'+Math.min(100,rate*100)+'"></progress></button>';
}
function departureRow(route){
 return '<li><button class="mvv-departure" data-view="'+escape(route.id)+'" style="--route:'+color(route.id)+'">'+
  '<time>'+escape(route.saida)+'</time><span><strong>'+escape(route.nome)+'</strong><small>'+
  escape([route.veiculo,driver(route.motorista)].filter(Boolean).join(' · '))+'</small></span>'+badge(route.status)+'</button></li>';
}
function dashboard(){
 const active=db.rotas.filter(r=>r.status==='Ativa');
 const trips=routesOrdered().filter(r=>r.status!=='Inativa').slice(0,4);
 return heading('Visão geral','Acompanhe os itinerários, as saídas e os cadastros do transporte.',action('Cadastrar rota','plus','data-edit="rotas"','btn primary'))+
 '<div class="stats">'+countCard('Rotas ativas',active.length,db.rotas.length+' rotas cadastradas','directions','rotas','Ativa')+countCard('Motoristas ativos',db.motoristas.filter(r=>r.status==='Ativo').length,db.motoristas.length+' motoristas cadastrados','id-card','motoristas','Ativo')+countCard('Passageiros ativos',db.passageiros.filter(r=>r.status==='Ativo').length,db.passageiros.filter(r=>passengerLinks(r).length&&r.status==='Ativo').length+' vinculados a rotas','users','passageiros','Ativo')+countCard('Paradas ativas',active.reduce((total,r)=>total+r.pontos.length,0),'Pontos nos itinerários ativos','map-marker','mapa')+'</div>'+
 '<div class="overview"><section class="panel"><div class="panel-head"><div><h2>Mapa de rotas</h2><p class="muted">Itinerários ativos e pontos de embarque</p></div><a class="btn" href="'+href('mapa')+'">'+icons('map')+'Abrir mapa</a></div>'+mapFrame('route-map')+legend()+'</section>'+
 '<section class="panel"><div class="panel-head"><div><h2>Horários de saída</h2><p class="muted">Selecione uma saída para ver o trajeto</p></div>'+icons('clock')+'</div><ul class="departures">'+(trips.length?trips.map(departureRow).join(''):'<li>Sem saídas programadas.</li>')+'</ul><div class="departure-foot"><a class="text-btn" href="'+href('rotas')+'">Ver todas as rotas</a></div></section></div>'+
 '<section class="panel"><div class="panel-head"><h2>Rotas cadastradas</h2><a class="text-btn" href="'+href('rotas')+'">Abrir consulta</a></div>'+table('rotas',routesOrdered().slice(0,4))+'</section>';
}
const columns={rotas:['Rota','Motorista','Saída','Ocupação','Status','Ações'],motoristas:['Motorista','Categoria da CNH','Telefone','Status','Ações'],passageiros:['Passageiro','Setor','Rota','Parada de embarque','Status','Ações']};
function table(type, records){
 const cell = (value,index) => '<td data-label="'+columns[type][index]+'">'+value+'</td>';
 return '<div class="table-wrap" tabindex="0" aria-label="Tabela de '+type+'"><table aria-label="'+type+'"><thead><tr>'+columns[type].map(c=>'<th scope="col">'+c+'</th>').join('')+'</tr></thead><tbody>'+
 (records.length?records.map(r=>{
 const initials=r.nome.trim().split(/\s+/).slice(0,2).map(word=>word[0]).join('').toUpperCase();
 let cells=['<div class="mvv-person"><span class="avatar" aria-hidden="true">'+escape(initials)+'</span><strong>'+escape(r.nome)+'</strong></div>'];
 if(type==='rotas')cells=[
  '<div class="mvv-name" style="--route:'+color(r.id)+'"><strong>'+escape(r.nome)+'</strong><small><code>'+escape(r.codigo)+'</code> · '+r.pontos.length+' paradas</small></div>',
  escape(driver(r.motorista))+'<small>'+escape(r.veiculo)+'</small>',
  '<strong>'+escape(r.saida)+'</strong><small>'+escape(r.sentido||r.turno)+'</small>',capacityMeter(r)
 ];
 if(type==='motoristas')cells.push(escape(r.cnh),escape(r.telefone||'-'));
 if(type==='passageiros')cells.push(escape(r.setor),linksLabel(r),linksLabel(r,true));
 return '<tr>'+[...cells,badge(r.status),(type==='rotas'?iconButton('Ver no mapa: '+escape(r.nome),'map-marker','data-view="'+escape(r.id)+'"')+' ':'')+iconButton('Editar '+singular[type]+': '+escape(r.nome),'pencil','data-edit="'+type+'" data-id="'+escape(r.id)+'"')].map(cell).join('')+'</tr>';
 }).join(''):'<tr><td class="empty" style="text-align:center" colspan="'+columns[type].length+'">Nenhum registro encontrado para os filtros informados.</td></tr>')+
 '</tbody></table></div>';
}
function list(type){
 const status=type==='rotas'?['Ativa','Planejada','Inativa']:['Ativo','Inativo'];
 const normalize=s=>String(s).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
 const source= type==='rotas'?routesOrdered():db[type];
 const rows=source.filter(r=>(!filter||r.status===filter)&&normalize([r.nome,r.codigo,r.veiculo,r.setor,r.cnh,r.telefone,driver(r.motorista),passengerLinks(r).map(l=>routeName(l.rota)+' '+stopName(l.rota,l.parada)).join(' ')].join(' ')).includes(normalize(query)));
 const pagesCount=Math.max(1,Math.ceil(rows.length/10));
 listPage=Math.min(listPage,pagesCount-1);
 return heading(pages[type].nome,({rotas:'Gerencie horários, veículos, motoristas e paradas.',motoristas:'Mantenha atualizados os motoristas do transporte.',passageiros:'Cadastre passageiros e vincule cada pessoa à sua rota.'})[type],action('Cadastrar '+singular[type],'plus','data-edit="'+type+'"','btn primary'))+
 '<section class="panel"><div class="panel-head"><h2>Consulta de '+type+'</h2></div><form id="filters" class="filters"><label>Buscar<input name="busca" type="search" value="'+escape(query)+'" placeholder="'+({rotas:'Rota, código, veículo ou motorista',passageiros:'Nome, setor, rota ou parada',motoristas:'Nome, telefone ou categoria'})[type]+'"></label><label>Status<select name="status">'+options([['','Todos'],...status.map(s=>[s,s])],filter)+'</select></label><button class="btn" type="submit">'+icons('search')+'Pesquisar</button>'+action('Limpar','filter-slash','data-clear')+'</form>'+
 table(type,rows.slice(listPage*10,listPage*10+10))+'<div class="table-foot"><small>'+rows.length+' '+(rows.length===1?'registro':'registros')+' · Página '+(listPage+1)+' de '+pagesCount+'</small><div class="pagination">'+iconButton('Página anterior','chevron-left','data-page="-1" '+(listPage?'':'disabled'))+iconButton('Próxima página','chevron-right','data-page="1" '+(listPage+1<pagesCount?'':'disabled'))+'</div></div></section>';
}
function unassignedNote(routeId){
 const count=routeLinks(routeId).filter(l=>!l.parada).length;
 return count?'<p><strong>Sem parada informada</strong> '+plural(count,'passageiro','passageiros')+'</p>':'';
}
function itineraryStop(route,point,index){
 const name=escape(point.nome);
 const title=located(point)?'<button class="mvv-stop" data-point="'+index+'" title="Centralizar no mapa">'+name+icons('map-marker')+'</button>':name;
 return '<li><span class="point-num">'+(index+1)+'</span><div>'+title+'<small class="boarding">'+icons('users')+
  plural(boarding(route.id,point.id),'passageiro embarca','passageiros embarcam')+' nesta parada</small>'+navigationLinks(point)+'</div></li>';
}
function itineraryRoute(route){
 return '<li><button class="mvv-map-route" data-map-select="'+escape(route.id)+'" style="--route:'+color(route.id)+'">'+
  '<span class="line-key"></span><span><strong>'+escape(route.nome)+'</strong><small>'+
  escape([route.saida,route.veiculo,route.pontos.length+' paradas',route.status].filter(Boolean).join(' · '))+
  '</small></span>'+icons('chevron-right')+'</button></li>';
}
function mapPage(){
 const route=db.rotas.find(r=>r.id===selected);
 return heading('Mapa de rotas',route?'Selecione uma parada para centralizá-la no mapa.':'Explore os trajetos ou escolha uma rota para ver suas paradas.',route?action('Editar rota','pencil','data-edit="rotas" data-id="'+escape(route.id)+'"','btn primary'):'')+
 '<div class="overview mvv-atlas"><section class="panel"><div class="panel-head"><h2>Trajetos e paradas</h2><label class="map-select">Itinerário<select id="map-select">'+options([['','Todas as rotas'],...db.rotas.map(r=>[r.id,r.nome])],selected)+'</select></label></div>'+mapFrame('route-map',true)+'</section>'+
 '<section class="panel"><div class="panel-head"><h2>'+(route?escape(route.nome):'Itinerários cadastrados')+'</h2>'+(route?badge(route.status):'')+'</div>'+(route?
 '<div class="detail"><p><strong>Saída</strong> '+escape(route.saida)+' · '+escape(route.turno)+'</p><p><strong>Motorista</strong> '+escape(driver(route.motorista))+'</p><p><strong>Ocupação</strong> '+occupants(route.id)+' de '+escape(route.vagas)+' vagas</p>'+(hasMetrics(route)?'<p><strong>Percurso</strong> '+escape(routeMetrics(route))+' <small>(estimativa)</small></p>':'')+unassignedNote(route.id)+capacityMeter(route)+'</div>'+shareActions(route)+
 '<ol class="itinerary mvv-timeline" style="--route:'+color(route.id)+'">'+route.pontos.map((p,i)=>itineraryStop(route,p,i)).join('')+'</ol>':
 '<ol class="itinerary">'+routesOrdered().map(itineraryRoute).join('')+'</ol>' )+'</section></div>';
}
function render(){releaseMap(false);
 root.dataset.page=page;
 $('#navigation').innerHTML='<span class="menu-label">Gestão de transporte</span>'+Object.entries(pages).map(([key,p])=>'<a class="nav-link" href="'+href(key)+'" '+(key===page?'aria-current="page"':'')+'>'+icons(p.icon)+p.nome+'</a>').join('');
 root.innerHTML=page==='painel'?dashboard():page==='mapa'?mapPage():page==='ocupacao'?occupancyPage():list(page);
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
function openEditor(type,id,seatAssignment){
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
 if(type==='rotas')fields+=selectField('Sentido da rota','sentido',[['','Não informado'],...optionValues(travelDirections)],draft.sentido,false)+selectField('Arranjo de poltronas','layout',[['','Automático pela capacidade'],...optionValues(Object.keys(vehicleLayouts))],draft.layout,false);
 if(type==='passageiros')fields+=field('Setor *','setor',draft.setor,'text','required maxlength="80"');
 const links=type==='passageiros'?[...passengerLinks(draft)]:[];
 if(seatAssignment){
  const index=links.findIndex(link=>link.rota===seatAssignment.rota);
  if(index<0)links.push(seatAssignment);
  else links[index]={...links[index],...seatAssignment};
 }
 fields+=selectField('Status *','status',optionValues(statuses),draft.status);
 form.innerHTML='<div class="dialog-head"><h2 id="editor-title">'+icons(pages[type].icon)+(current?'Editar ':'Cadastrar ')+singular[type]+'</h2>'+iconButton('Fechar formulário','times','data-close')+'</div>'+
 '<div class="dialog-body"><div class="mvv-form-section"><h2>'+({rotas:'Dados da rota',motoristas:'Dados do motorista',passageiros:'Dados do passageiro'})[type]+'</h2><small>* Campos obrigatórios</small></div><div class="form-grid">'+fields+'</div>'+
 (type==='passageiros'?'<section class="travel-links"><h2>Viagens vinculadas</h2><p class="muted">Use a mesma parada residencial para a ida e a volta. Cada saída reserva sua própria poltrona.</p><div id="travel-rows">'+(links.length?links:[{}]).map(linkFields).join('')+'</div>'+action('Adicionar viagem','plus','data-add-travel')+'</section>':'')+
 (type==='rotas'?'<section class="stops"><h2>Paradas do itinerário *</h2><p class="muted">Busque um endereço, clique no mapa ou informe as coordenadas para marcar uma parada. Use o ícone de localização para reposicionar uma parada.</p>'+geoSearchTools()+mapFrame('edit-map')+routingTools()+geoEditorTools()+'<ol class="points" id="points"></ol></section>':'')+
 '<p class="err" id="form-error" role="alert"></p></div><div class="dialog-foot"><div class="foot-actions">'+(current?action('Excluir','trash','data-delete','btn danger'):'')+action('Cancelar','times','data-close')+'<button type="submit" class="btn primary">'+icons('check')+'Salvar '+singular[type]+'</button></div>'+
 '<div class="confirm" id="confirm" role="group" aria-labelledby="confirm-text" hidden><p id="confirm-text" role="alert"></p><div class="confirm-actions" id="confirm-actions"></div></div></div>';
 dialog.showModal();
 if(type==='rotas'){refreshPoints();trackStatus();}
 if(type==='passageiros')form.querySelectorAll('[data-travel]').forEach(row=>updateTravelRow(row));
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
 next={...next,passageiros:normalizeLinks(next.passageiros,next.rotas)};
 try{localStorage.setItem(storageKey,JSON.stringify(next));}
 catch{showError('O navegador bloqueou o armazenamento local. Libere o armazenamento e tente novamente.');return false;}
 db=next;return true;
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
 const affected=type==='rotas'?db.passageiros.filter(p=>passengerLinks(p).some(l=>l.rota===id)):[];
 const message='Excluir '+(feminine?'a ':'o ')+singular[type]+' “'+current.nome+'”? '+
  (affected.length?plural(affected.length,'pessoa perderá','pessoas perderão')+' o vínculo com esta rota. ':'')+'Esta ação não pode ser desfeita.';
 askConfirm(message,[
  {label:'Voltar',icon:'arrow-left'},
  {label:'Excluir '+singular[type],icon:'trash',kind:'danger',run:()=>{
   const next={...db,[type]:db[type].filter(item=>item.id!==id)};
   if(type==='rotas')next.passageiros=db.passageiros.map(p=>({...p,vinculos:passengerLinks(p).filter(l=>l.rota!==id)}));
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
  if(!Number.isInteger(Number(values.vagas))||Number(values.vagas)<1||Number(values.vagas)>1000){showError('Informe de 1 a 1.000 poltronas.');return;}
  if(routeLinks(id).some(link=>link.poltrona>Number(values.vagas))){showError('Há poltronas ocupadas acima da nova capacidade. Realoque as pessoas antes de reduzir.');return;}
  const currentRoute=db.rotas.find(route=>route.id===id);
  if(currentRoute){
   const changedSharedStop=db.passageiros.some(person=>{
    const links=passengerLinks(person);
    const link=links.find(l=>l.rota===id);
    if(!link||links.length<2||!link.parada)return false;
    const before=currentRoute.pontos.find(p=>p.id===link.parada);
    const after=draft.pontos.find(p=>p.id===link.parada);
    if(before&&after&&before.lat===after.lat&&before.lng===after.lng)return false;
    return !links.filter(l=>l.rota!==id).every(l=>sameHomeStop(after,db.rotas.find(r=>r.id===l.rota)?.pontos.find(p=>p.id===l.parada)));
   });
   if(changedSharedStop){showError('Uma parada compartilhada ficaria diferente entre as viagens. Ajuste os vínculos da pessoa antes de mover ou remover a parada.');return;}
  }
  if(occupants(id)>Number(values.vagas)){showError('Informe uma capacidade igual ou superior ao número de passageiros ativos já vinculados.');return;}
 }
 if(type==='motoristas'&&values.status==='Inativo'&&id){
  const linked=db.rotas.filter(r=>r.motorista===id&&r.status!=='Inativa');
  if(linked.length){showError('Não é possível inativar este motorista: ele está atribuído '+(linked.length===1?'à rota ativa ou planejada ':'às rotas ativas ou planejadas ')+nameList(linked)+'. Atribua outro motorista ou inative '+(linked.length===1?'a rota':'as rotas')+' antes.');return;}
 }
 const record={...values,id:id||newId()};
 if(type==='passageiros'){
  try{record.vinculos=readTravelRows(values,id);}
  catch(error){showError(error.message);return;}
  delete record.rota;delete record.parada;delete record.sentido;delete record.poltrona;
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
   next.passageiros=next.passageiros.map(p=>({...p,vinculos:passengerLinks(p).map(l=>l.rota===id&&l.parada&&!stopIds.has(l.parada)?{...l,parada:''}:l)}));
  }
  if(unlink)next.passageiros=next.passageiros.map(p=>{
   if(p.status!=='Ativo'||!passengerLinks(p).some(l=>l.rota===id))return p;
   unlinked++;return {...p,vinculos:passengerLinks(p).filter(l=>l.rota!==id)};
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
 if(event.target.name==='rota')updateTravelRow(event.target.closest('[data-travel]'),true);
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
 if(button?.hasAttribute('data-add-travel')){
  $('#travel-rows').insertAdjacentHTML('beforeend',linkFields());
  const row=$('#travel-rows').lastElementChild;updateTravelRow(row);$('[name="rota"]',row).focus();return;
 }
 if(button?.hasAttribute('data-remove-travel')){button.closest('[data-travel]').remove();$('[data-add-travel]',form).focus();return;}
 if(button?.hasAttribute('data-delete')){deleteRecord();return;}
 if(button?.hasAttribute('data-close')){requestClose();return;}
 if(button?.hasAttribute('data-remove')){
  const index=Number(button.dataset.remove);
  const point=draft.pontos[index];
  const linked=db.passageiros.filter(p=>passengerLinks(p).some(l=>l.rota===editing.id&&l.parada===point.id)).length;
  const remove=()=>{
   pendingPoint=null;draft.pontos.splice(index,1);
   refreshPoints(Math.min(index,draft.pontos.length-1));
   if(!draft.pontos.length)$('#edit-map').focus();
  };
  if(linked)askConfirm('Ao salvar, '+plural(linked,'passageiro ficará','passageiros ficarão')+' sem parada de embarque.',[
   {label:'Voltar',icon:'arrow-left'},{label:'Remover parada',icon:'trash',kind:'danger',run:remove}
  ]);
  else remove();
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
 if(event.target.closest('[data-support-link]')){event.preventDefault();($('#nearby-stop')||$('#support')).focus();$('#support').scrollIntoView({block:'start'});return;}
 const nav=event.target.closest('.nav-link');
 if(nav){query='';filter='';listPage=0;if(location.hash===nav.getAttribute('href'))syncNavigation();return;}
 const button=event.target.closest('button');
 if(!button||dialog.contains(button))return;
 const data=button.dataset;
 if(button.id==='menu'){
  const open=$('.sidebar').classList.toggle('open');button.setAttribute('aria-expanded',String(open));
  if(open) $('.nav-link').focus();
 }
 if(button.id==='print-manifest')window.print();
 if(data.go)navigate(data.go,data.status);
 if(data.cabin){
  window.addEventListener('hashchange',()=>$('.seat-head')?.scrollIntoView({block:'start'}),{once:true});
  occupiedRoute=data.cabin;nearbyStop='';fleetFilter='todas';navigate('ocupacao');
 }
 if(data.point!==undefined){
  const view=geoViews.get(false);
  const marker=view?.markers.get(Number(data.point));
  if(marker){
   view.map.setView(marker.getLatLng(),16,{animate:false});
   marker.openPopup();
   view.el.scrollIntoView({block:'nearest'});
  }
 }
 if(data.occupiedRoute){
  if(button.closest('.alternatives'))fleetFilter='todas';
  occupiedRoute=data.occupiedRoute;
  nearbyStop='';
  render();
  $('.seat-head')?.scrollIntoView({block:'start'});
 }
 if(button.id==='cabin-fit'||button.id==='cabin-vacancies'){
  const active=button.getAttribute('aria-pressed')!=='true';
  button.setAttribute('aria-pressed',String(active));
  $('.cabin-stage').classList.toggle(button.id==='cabin-fit'?'mvv-fit':'mvv-vacancies',active);
  if(button.id==='cabin-fit')$('.mvv-cabin-tools').scrollIntoView({block:'start'});
 }
 if(data.freeSeat){
  $('.seat[aria-pressed="true"]')?.removeAttribute('aria-pressed');
  button.setAttribute('aria-pressed','true');
  const assign=$('#seat-assign');assign.hidden=false;assign.dataset.seat=data.freeSeat;
  assign.querySelector('button').textContent='Vincular à poltrona '+data.freeSeat;
  assign.querySelector('select').focus();
 }
 if(data.edit)openEditor(data.edit,data.id);
 if(data.view){selected=data.view;navigate('mapa');}
 if(data.mapSelect){selected=page==='painel'&&selected===data.mapSelect?'':data.mapSelect;render();
  if(page==='mapa')$('#route-map').scrollIntoView({block:'nearest'});
  $('[data-map-select="'+CSS.escape(data.mapSelect)+'"]')?.focus({preventScroll:true});}
 if(data.clear!==undefined){query='';filter='';listPage=0;render();$('[name="busca"]').focus();}
 if(data.page){listPage+=Number(data.page);render();($('[data-page="'+data.page+'"]:not(:disabled)')||$('.table-wrap')).focus();}
});
root.addEventListener('submit',event=>{
 if(event.target.id==='support-filters'){
  event.preventDefault();
  groupSize=Number(event.target.elements.group.value);
  departureWindow=Number(event.target.elements.window.value);
  render();$('#support-results').focus();return;
 }
 if(event.target.id==='seat-assign'){
  event.preventDefault();
  openEditor('passageiros',new FormData(event.target).get('passenger'),{rota:occupiedRoute,poltrona:Number(event.target.dataset.seat)});return;
 }
 if(event.target.id!=='filters')return;
 event.preventDefault();
 const data=new FormData(event.target);
 query=data.get('busca').trim();filter=data.get('status');listPage=0;render();$('[name="busca"]').focus();
});
root.addEventListener('change',event=>{
 if(event.target.id==='fleet-filter'){fleetFilter=event.target.value;occupiedRoute='';nearbyStop='';render();$('#fleet-filter').focus();}
 if(event.target.id==='occupancy-order'){occupancyOrder=event.target.value;render();$('#occupancy-order').focus();}
 if(event.target.id==='nearby-stop'){
  const controls=$('#support-filters').elements;
  if(controls.group.validity.valid)groupSize=controls.group.valueAsNumber;
  departureWindow=Number(controls.window.value);
  nearbyStop=event.target.value;render();$('#nearby-stop').focus();}
 if(event.target.id==='map-select'){selected=event.target.value;render();$('#map-select').focus();}
});
dialog.addEventListener('keydown',event=>{if(event.key==='Escape')handleEscape(event);});
dialog.addEventListener('cancel',handleEscape);
dialog.addEventListener('close',()=>releaseMap(true));
let redraw;
window.addEventListener('resize',()=>{cancelAnimationFrame(redraw);redraw=requestAnimationFrame(()=>{drawOverview();if(dialog.open)drawEditor();});});
window.addEventListener('hashchange',()=>{syncNavigation();root.focus({preventScroll:true});window.scrollTo({top:0});});
const travelDirections = ['Ida', 'Volta'];
const vehicleLayouts = {'1+1':[1,1], '1+2':[1,2], '2+2':[2,2]};
const passengerLinks = person => Array.isArray(person.vinculos)?person.vinculos: (person.rota ? [{rota:person.rota,parada:person.parada||'',sentido:''}] : []);
const routeLinks = (routeId, exceptId) => db.passageiros.flatMap(person =>
 person.status==='Ativo' && person.id!==exceptId
  ? passengerLinks(person).filter(link=>link.rota===routeId).map(link=>({...link,person}))
  : []);
const capacity = route => Math.max(0,Math.min(1000,Math.trunc(Number(route.vagas)||0)));

function normalizeLinks(people,routes){
 const byId=new Map(routes.map(route=>[route.id,route]));
 const reserved=new Map(routes.map(route=>[route.id,new Set()]));
 const passengers=people.map(person=>{
  const seen=new Set();
  const vinculos=passengerLinks(person).flatMap(link=>{
   const route=byId.get(link?.rota);
   if(!route||seen.has(route.id))return [];
   seen.add(route.id);
   const seats=reserved.get(route.id), seat=Number(link.poltrona);
   const poltrona=person.status==='Ativo'&&Number.isInteger(seat)&&seat>=1&&seat<=capacity(route)&&!seats.has(seat)?seat:null;
   if(poltrona)seats.add(poltrona);
   return [{rota:route.id,parada:route.pontos.some(p=>p.id===link.parada)?link.parada:'',
    sentido:travelDirections.includes(link.sentido)?link.sentido:route.sentido||'',poltrona}];
  });
  const {rota,parada,...details}=person;
  return {...details,vinculos};
 });
 const nextSeat=new Map();
 for(const person of passengers){
  if(person.status!=='Ativo')continue;
  for(const link of person.vinculos){
   if(link.poltrona)continue;
   const route=byId.get(link.rota), seats=reserved.get(link.rota);
   let seat=nextSeat.get(link.rota)||1;
   while(seats.has(seat))seat++;
   if(seat<=capacity(route)){link.poltrona=seat;seats.add(seat);}
   nextSeat.set(link.rota,seat);
  }
 }
 return passengers;
}
function distanceMeters(a,b){
 if(!a||!b||!located(a)||!located(b))return Infinity;
 const rad=Math.PI/180;
 const lat=(b.lat-a.lat)*rad, lng=(b.lng-a.lng)*rad;
 const h=Math.sin(lat/2)**2+Math.cos(a.lat*rad)*Math.cos(b.lat*rad)*Math.sin(lng/2)**2;
 return 12742000*Math.asin(Math.sqrt(Math.min(1,h)));
}
function sameHomeStop(a,b){
 return a&&b&&(a===b || (located(a)&&located(b)&&distanceMeters(a,b)<=25));
}
function linksLabel(person,showStops=false){
 return passengerLinks(person).map(link=>escape(showStops?(link.parada?stopName(link.rota,link.parada):'Não informada'):routeName(link.rota))+
  (link.sentido?' <small>'+escape(link.sentido)+'</small>':'')).join('<br>')||'-';
}
function linkFields(link={}){
 const available=db.rotas.filter(route=>route.status!=='Inativa'||route.id===link.rota);
 return '<fieldset class="travel-row" data-travel><legend>Viagem</legend>'+
  selectField('Rota','rota',[['','Sem rota'],...recordOptions(available)],link.rota,false)+
  selectField('Sentido','sentido',[['','Conforme a rota'],...optionValues(travelDirections)],link.sentido,false)+
  '<label>Parada residencial<select aria-label="Parada de embarque ou desembarque residencial" name="parada">'+stopOptions(link.rota,link.parada)+'</select></label>'+
  '<label>Poltrona<select name="poltrona" data-seat-value="'+escape(link.poltrona)+'"></select></label>'+
  action('Remover vínculo','times','data-remove-travel','text-btn')+'</fieldset>';
}
function updateTravelRow(row, changedRoute=false){
 const routeId=$('[name="rota"]',row).value, route=db.rotas.find(r=>r.id===routeId);
 const stop=$('[name="parada"]',row), seat=$('[name="poltrona"]',row);
 const source=$('[name="sentido"]',row);
 const value=changedRoute?'':seat.value||seat.dataset.seatValue;
 stop.innerHTML=stopOptions(routeId,changedRoute?'':stop.value);
 const occupied=new Set(routeLinks(routeId,editing.id).map(link=>link.poltrona));
 const seats=Array.from({length:route?capacity(route):0},(_,i)=>i+1).filter(n=>!occupied.has(n)).map(n=>[String(n),String(n).padStart(2,'0')]);
 seat.innerHTML=options([['','Primeira livre'],...seats],String(value||''));
 seat.dataset.seatValue='';
 stop.disabled=!route;seat.disabled=!route;
 if(route?.sentido){source.value=route.sentido;}
 if(changedRoute&&route){
  const reference=[...form.querySelectorAll('[data-travel]')].filter(other=>other!==row)
   .map(other=>db.rotas.find(r=>r.id===$('[name="rota"]',other).value)?.pontos.find(p=>p.id===$('[name="parada"]',other).value))
   .find(Boolean);
  const matching=route.pontos.find(point=>sameHomeStop(reference,point));
  if(matching)stop.value=matching.id;
 }
}
function readTravelRows(values,id){
 const links=[], seen=new Set(), stops=[];
 for(const row of form.querySelectorAll('[data-travel]')){
  const route=db.rotas.find(r=>r.id===$('[name="rota"]',row).value);
  if(!route)continue;
  if(seen.has(route.id))throw Error('Vincule a pessoa apenas uma vez à mesma rota.');
  seen.add(route.id);
  const linked=routeLinks(route.id,id);
  const poltrona=Number($('[name="poltrona"]',row).value)||null;
  const parada=route.pontos.find(p=>p.id===$('[name="parada"]',row).value);
  if(values.status==='Ativo'&&linked.length>=capacity(route))throw Error('A rota “'+route.nome+'” está lotada. Consulte as alternativas na tela Ocupação.');
  if(values.status==='Ativo'&&poltrona&&(poltrona>capacity(route)||linked.some(l=>l.poltrona===poltrona)))throw Error('A poltrona selecionada já está ocupada em “'+route.nome+'”.');
  const sentido=route.sentido||$('[name="sentido"]',row).value;
  links.push({rota:route.id,parada:parada?.id||'',sentido,poltrona});
  stops.push(parada);
 }
 if(links.length>1&&!stops.every(p=>sameHomeStop(p,stops[0])))
  throw Error('Para vincular mais de uma rota, localize a mesma parada residencial em todas elas (diferença máxima de 25 metros).');
 return links;
}

let occupiedRoute='', occupancyOrder='cheias', fleetFilter='todas', nearbyStop='';
let groupSize=1, departureWindow=60;
function departureDifference(a,b){
 const minutes=time=>/^([01]\d|2[0-3]):[0-5]\d$/.test(time)?Number(time.slice(0,2))*60+Number(time.slice(3)):NaN;
 return Math.abs(minutes(a)-minutes(b));
}
function occupancyInfo(route){
 const used=occupants(route.id), total=capacity(route), free=Math.max(0,total-used), rate=total?used/total:0;
 const state=used>=total&&total?'Lotada':rate>=.8?'Perto de lotar':total?'Com vagas':'Sem capacidade';
 return {used,total,free,rate,state};
}
function nearestRoutes(route,stop){
 if(!stop||!located(stop))return [];
 const matches=[];
 for(const candidate of db.rotas){
  if(candidate.id===route.id||candidate.status!=='Ativa')continue;
  if(route.sentido&&candidate.sentido&&route.sentido!==candidate.sentido)continue;
  const free=occupancyInfo(candidate).free;
  const difference=departureDifference(route.saida,candidate.saida);
  if(free<groupSize||!Number.isFinite(difference)||difference>departureWindow)continue;
  const nearest=candidate.pontos.map(point=>({point,distance:distanceMeters(stop,point)}))
   .sort((a,b)=>a.distance-b.distance)[0];
  if(nearest?.distance<=500)matches.push({route:candidate,...nearest,free,difference});
 }
 return matches.sort((a,b)=>a.difference-b.difference||a.distance-b.distance||b.free-a.free);
}
function tripManifest(route,links){
 const groups=new Map(route.pontos.map(p=>[p.id,[]]));
 const pending=[];
 for(const link of links)(groups.get(link.parada)||pending).push(link);
 function stopGroup(name,people){
  const rows=people.map(link=>'<li><span>'+escape(link.person.nome)+'</span><small>'+
   escape([link.sentido||route.sentido,link.poltrona?'Poltrona '+link.poltrona:'Sem poltrona'].filter(Boolean).join(' · '))+'</small></li>');
  return '<section><h3>'+escape(name)+' <small>('+people.length+')</small></h3>'+
   (rows.length?'<ul>'+rows.join('')+'</ul>':'<p class="muted">Nenhuma reserva.</p>')+'</section>';
 }
 return '<details class="trip-manifest"><summary>Lista de passageiros por parada · '+links.length+'</summary>'+
  '<div class="manifest-title"><h2>'+escape(route.nome)+'</h2><p>'+escape([route.veiculo,route.saida,driver(route.motorista)].filter(Boolean).join(' · '))+'</p></div>'+
  '<button type="button" class="btn" id="print-manifest">Imprimir lista da viagem</button>'+
  route.pontos.map((p,i)=>stopGroup((i+1)+'. '+p.nome,groups.get(p.id))).join('')+
  (pending.length?stopGroup('Parada a definir',pending):'')+'</details>';
}
function seatDiagram(route,info){
 const links=routeLinks(route.id);
 const occupied=new Map(links.filter(l=>l.poltrona).map(l=>[l.poltrona,l]));
 const [left,right]=Object.hasOwn(vehicleLayouts,route.layout)?vehicleLayouts[route.layout]:(info.total<=20?[1,2]:[2,2]);
 const name=String(route.veiculo||'');
 const van=/\bvan\b|sprinter|ducato/i.test(name)||(!/[oô]nibus/i.test(name)&&info.total<=20);
 const seats=Array.from({length:info.total},(_,i)=>{
  const link=occupied.get(i+1), number=String(i+1).padStart(2,'0');
  const label='Poltrona '+number+' · '+(link?link.person.nome:'livre');
  return '<button type="button" class="seat'+(link?' taken':'')+'" aria-label="'+escape(label)+'" title="'+escape(label)+'" style="--col:'+(i%(left+right)+1+(i%(left+right)>=left?1:0))+'" '+(link?'data-edit="passageiros" data-id="'+escape(link.person.id)+'"':'data-free-seat="'+(i+1)+'"')+'><span>'+(link?icons('check'):'')+number+'</span></button>';
 }).join('');
 const rows=Math.ceil(info.total/(left+right));
 // A cabine e a traseira têm tamanho fixo em relação à largura. O salão cresce por fileira.
 const bodyRatio=van ? .92 : 1;
 const rowRatio=(van ? .62 : .70)*1.12*.90/(left+right)+.025;
 const compactWidth=Math.max(120,Math.floor(570/(bodyRatio+rows*rowRatio)));
 return tripManifest(route,links)+
  '<div class="mvv-cabin-tools"><button type="button" id="cabin-fit" aria-pressed="false">'+icons('expand')+'Vista compacta</button>'+
  '<button type="button" id="cabin-vacancies" aria-pressed="false">'+icons('ticket')+'Destacar livres</button></div>'+
  '<figure class="cabin-stage" style="--compact:'+compactWidth+'px"><figcaption>'+icons('arrow-up')+' Frente do veículo</figcaption><div class="vehicle-frame '+(van?'van':'coach')+'">'+
  '<div class="vehicle" style="--left:'+left+';--right:'+right+'"><div class="seat-grid">'+seats+'</div></div></div></figure>'+
  '<p class="muted">Toque em uma poltrona livre para reservar ou em uma ocupada para consultar o passageiro.</p>'+
  (links.some(l=>!l.poltrona)?'<p class="err">Há passageiros vinculados sem poltrona. Verifique a capacidade cadastrada.</p>':'')+
  '<form id="seat-assign" hidden><label>Pessoa<select name="passenger">'+options([['','Cadastrar nova pessoa'],...recordOptions(db.passageiros.filter(p=>p.status==='Ativo'))],'')+'</select></label><button class="btn primary" type="submit">Vincular à poltrona</button></form>';
}
function occupancyPage(){
 const rows=routesOrdered().map(r=>({route:r,...occupancyInfo(r)}));
 const active=rows.filter(row=>row.route.status==='Ativa');
 const count=(label,value,icon)=>'<div class="panel occupancy-kpi"><small>'+label+'</small><strong>'+value+'</strong><span class="symbol">'+icons(icon)+'</span></div>';
 const sortBy=occupancyOrder==='livres'?(a,b)=>b.free-a.free:occupancyOrder==='horario'?(a,b)=>a.route.saida.localeCompare(b.route.saida):(a,b)=>b.rate-a.rate;
 const visible=rows.filter(row=>fleetFilter==='todas'||(row.route.status==='Ativa'&&
  (fleetFilter==='apoio'?row.free>0:row.state==='Lotada'||row.state==='Perto de lotar')));
 visible.sort(sortBy);
 const route=visible.find(row=>row.route.id===occupiedRoute)?.route||visible[0]?.route;
 occupiedRoute=route?.id||'';
 const info=route&&occupancyInfo(route);
 const locatedStops=route?.pontos.filter(located)||[];
 const point=locatedStops.find(p=>p.id===nearbyStop)||locatedStops[0];
 const alternatives=route&&nearestRoutes(route,point);
 return heading('Ocupação das rotas','Ocupação prevista pelos vínculos ativos. Cada viagem de ida ou volta reserva uma poltrona.')+
 '<div class="stats">'+count('Rotas cadastradas',rows.length,'directions')+count('Vagas livres nas rotas ativas',active.reduce((n,r)=>n+r.free,0),'ticket')+count('Ativas perto de lotar',active.filter(r=>r.state==='Perto de lotar').length,'chart-pie')+count('Ativas lotadas',active.filter(r=>r.state==='Lotada').length,'users')+'</div>'+
 '<div class="occupancy-layout"><div class="mvv-fleet"><section class="panel occupancy-panel"><h2>Rotas cadastradas</h2><div class="mvv-sort"><label>Mostrar<select id="fleet-filter">'+options([['todas','Todas as rotas'],['pressao','Ativas lotadas ou perto de lotar'],['apoio','Ativas com vagas']],fleetFilter)+'</select></label><label>Ordenar por<select id="occupancy-order">'+options([['cheias','Mais cheias'],['livres','Mais vagas livres'],['horario','Horário de saída']],occupancyOrder)+'</select></label></div>'+
 (visible.length?visible.map(r=>'<button type="button" class="occupancy-route" style="--route:'+color(r.route.id)+'" data-occupied-route="'+escape(r.route.id)+'" aria-pressed="'+(r.route.id===occupiedRoute)+'"><span><strong>'+escape(r.route.nome)+'</strong><small>'+escape([r.route.veiculo,r.route.saida,r.route.sentido,r.route.status].filter(Boolean).join(' · '))+'</small></span><span><strong>'+r.used+' / '+r.total+'</strong><small>'+r.free+' livres</small></span><span class="mvv-capacity">'+icons(r.rate>=.8?'exclamation-circle':'check-circle')+r.state+' · '+Math.round(r.rate*100)+'%</span><progress class="'+(r.rate>=.8?'mvv-busy':'')+'" aria-label="Ocupação de '+escape(r.route.nome)+'" max="100" value="'+Math.round(Math.min(1,r.rate)*100)+'"></progress></button>').join(''):'<p>Nenhuma rota com esses critérios.</p>')+
 '</section>'+(route?'<section class="panel alternatives" id="support" tabindex="-1"><h2>Rotas de apoio</h2>'+(point?'<label>Parada de referência<select id="nearby-stop">'+options(recordOptions(locatedStops),point.id)+'</select></label><form id="support-filters"><label>Pessoas sem vaga<input name="group" type="number" min="1" max="1000" required value="'+groupSize+'"></label><label>Diferença entre saídas<select name="window">'+options([['15','Até 15 min'],['30','Até 30 min'],['60','Até 1 hora'],['120','Até 2 horas'],['1440','Qualquer horário']],String(departureWindow))+'</select></label><button class="btn" type="submit">Buscar apoio</button></form><p class="muted">Paradas a até 500 m em linha reta. Compare as saídas no mesmo dia e confirme o horário de passagem, o sentido e o caminho a pé.</p><p id="support-results" tabindex="-1">'+(alternatives.length?plural(alternatives.length,'rota com lugar para o grupo','rotas com lugar para o grupo'):'Nenhuma rota atende aos critérios selecionados')+'.</p>'+
 (alternatives.length?'<ul>'+alternatives.map(a=>'<li><strong>'+escape(a.route.nome)+'</strong><small>'+escape([a.route.saida,route.sentido&&a.route.sentido?a.route.sentido:'Confirmar sentido',a.point.nome].join(' · '))+' · '+Math.round(a.distance)+' m · '+a.free+' vagas livres · diferença de '+a.difference+' min entre saídas</small>'+action('Ver poltronas','th-large','data-occupied-route="'+escape(a.route.id)+'"')+'</li>').join('')+'</ul>':''):'<p>Localize uma parada desta rota para buscar alternativas.</p>')+'</section>':'')+'</div><section class="panel occupancy-panel">'+(route?
 '<div class="seat-head"><div><h2>'+escape(route.nome)+'</h2><p>'+escape([route.veiculo,route.saida,route.sentido,driver(route.motorista)].filter(Boolean).join(' · '))+'</p></div>'+
  '<div class="mvv-tools">'+iconButton('Ver no mapa','map','data-view="'+escape(route.id)+'"')+iconButton('Editar rota','pencil','data-edit="rotas" data-id="'+escape(route.id)+'"')+'</div></div>'+
 (info.rate>=.8?'<a class="support-link" href="#support" data-support-link>Consultar rotas de apoio</a>':'')+
 '<div class="seat-legend"><span>'+icons('check-circle')+info.used+' ocupadas</span><span>'+icons('circle')+info.free+' livres</span><strong>'+Math.round(info.rate*100)+'% de ocupação</strong></div>'+seatDiagram(route,info):'<h2>Mapa de poltronas</h2><p>Escolha outro filtro ou cadastre uma rota para visualizar o veículo.</p>')+'</section></div>';
}

db=loadData();
db.passageiros=normalizeLinks(db.passageiros,db.rotas);
syncNavigation();
