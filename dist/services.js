'use strict';
// Integrações com serviços públicos gratuitos e sem chave de API.
// Todos são servidores comunitários de uso leve: respeite as políticas de uso de cada um.

// Nominatim (OpenStreetMap): máximo de 1 requisição por segundo, sem autocompletar a cada tecla,
// resultados guardados em cache e atribuição visível. https://operations.osmfoundation.org/policies/nominatim/
const NOMINATIM_BASE='https://nominatim.openstreetmap.org';
// Área preferencial das buscas (Alagoas): esquerda, topo, direita, base. bounded=0 permite resultados fora dela.
const ALAGOAS_VIEWBOX='-38.24,-8.81,-35.15,-10.51';

const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
// Busca JSON com tempo limite e mensagens de erro em português.
async function fetchJson(url,service,timeout=12000){
 if(navigator.onLine===false)throw Error('Sem conexão com a internet. Verifique a rede e tente novamente.');
 const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),timeout);
 try{
  let response;
  try{response=await fetch(url,{signal:controller.signal,headers:{Accept:'application/json'}});}
  catch(err){throw Error(err.name==='AbortError'?'O '+service+' demorou a responder. Tente novamente em instantes.':'Não foi possível acessar o '+service+'. Verifique a conexão e tente novamente.');}
  if(response.status===429)throw Error('O '+service+' recebeu consultas demais. Aguarde um pouco e tente novamente.');
  let data=null;
  try{data=await response.json();}catch{if(controller.signal.aborted)throw Error('O '+service+' demorou a responder. Tente novamente em instantes.');}
  if(!response.ok&&!data)throw Error('O '+service+' está indisponível no momento (erro '+response.status+'). Tente novamente mais tarde.');
  return {status:response.status,data};
 }finally{clearTimeout(timer);}
}

// Fila única para o Nominatim: uma requisição por vez, com intervalo mínimo de 1,1 s, e cache em memória.
const nominatimCache=new Map();
let nominatimQueue=Promise.resolve(),nominatimNext=0;
function nominatim(path,params){
 const url=NOMINATIM_BASE+path+'?'+new URLSearchParams({format:'jsonv2','accept-language':'pt-BR',...params});
 if(nominatimCache.has(url))return nominatimCache.get(url);
 const run=async()=>{
  const wait=nominatimNext-Date.now();if(wait>0)await sleep(wait);
  try{
   const {status,data}=await fetchJson(url,'serviço de endereços');
   if(status>=400)throw Error('O serviço de endereços está indisponível no momento (erro '+status+'). Tente novamente mais tarde.');
   return data;
  }finally{nominatimNext=Date.now()+1100;}
 };
 const job=nominatimQueue.then(run,run);
 nominatimQueue=job.catch(()=>{});
 nominatimCache.set(url,job);
 if(nominatimCache.size>200)nominatimCache.delete(nominatimCache.keys().next().value);
 job.catch(()=>nominatimCache.delete(url));
 return job;
}
// Nome curto e legível para uma parada a partir de um resultado do Nominatim.
function placeName(item){
 const a=item?.address||{};
 const road=a.road||a.pedestrian||a.footway||a.square||a.hamlet;
 const area=a.suburb||a.neighbourhood||a.quarter||a.village||a.town||a.city;
 const name=String(item?.name||'').trim()||(road?road+(area&&area!==road?', '+area:''):'')||String(item?.display_name||'').split(',').slice(0,2).join(',');
 return name.trim().slice(0,80);
}

function geoSearchTools(){
 return '<div class="geo-search" role="search" aria-label="Buscar endereço"><label for="geo-q">Buscar endereço ou local</label>'+
 '<div class="geo-search-row"><input id="geo-q" type="search" maxlength="200" autocomplete="off" placeholder="Ex.: Praça Marques da Silva, Arapiraca" aria-describedby="geo-search-hint">'+
 '<button type="button" class="btn" data-geo-search>'+icons('search')+'Buscar</button>'+
 '<button type="button" class="btn" data-geo-here>'+icons('compass')+'Usar minha localização</button></div>'+
 '<small class="muted" id="geo-search-hint">Pressione Enter ou Buscar. Dados © <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap</a> / Nominatim.</small>'+
 '<p class="muted" id="geo-search-status" role="status"></p><ul class="geo-results" id="geo-results" aria-label="Resultados da busca de endereço"></ul></div>';
}
const geoTip=message=>{const el=document.querySelector('#geo-tip');if(el)el.textContent=message;};
const searchStatus=message=>{const el=document.querySelector('#geo-search-status');if(el)el.textContent=message;};
let searchResults=[];
async function searchAddress(){
 const input=document.querySelector('#geo-q'),button=document.querySelector('[data-geo-search]');
 if(!input||button.disabled)return;
 const q=input.value.trim();
 if(q.length<3){searchStatus('Digite pelo menos 3 caracteres para buscar.');input.focus();return;}
 const owner=draft;button.disabled=true;searchStatus('Buscando endereço…');
 try{
  const data=await nominatim('/search',{q,countrycodes:'br',viewbox:ALAGOAS_VIEWBOX,bounded:'0',limit:'6',addressdetails:'1'});
  if(draft!==owner||!dialog.open)return;
  searchResults=(Array.isArray(data)?data:[]).map(item=>({lat:Number(item.lat),lng:Number(item.lon),nome:placeName(item),label:String(item.display_name||'')})).filter(r=>validCoordinate(r.lat,r.lng));
  document.querySelector('#geo-results').innerHTML=searchResults.map((r,i)=>'<li><button type="button" class="geo-result" data-geo-result="'+i+'"><strong>'+escape(r.nome||'Local sem nome')+'</strong><small>'+escape(r.label)+'</small></button></li>').join('');
  const target=pendingPoint!==null?'reposicionar a parada '+(pendingPoint+1):'adicioná-lo como parada';
  searchStatus(searchResults.length?plural(searchResults.length,'resultado encontrado','resultados encontrados')+'. Escolha um para '+target+'.':'Nenhum endereço encontrado. Tente incluir a cidade, por exemplo “Rua X, Arapiraca”.');
 }catch(err){if(draft===owner)searchStatus(err.message);}
 finally{button.disabled=false;}
}
function chooseResult(index){
 const result=searchResults[index];if(!result)return;
 const relocating=pendingPoint!==null;
 const i=placeStop(result.lat,result.lng,result.nome);
 geoViews.get(true)?.map.setView([result.lat,result.lng],16);
 searchResults=[];document.querySelector('#geo-results').innerHTML='';
 searchStatus('Parada '+(i+1)+(relocating?' reposicionada para o local':' adicionada em')+' “'+result.nome+'”. Revise o nome se necessário.');
}

// Geocodificação reversa: sugere um nome para paradas marcadas sem nome. Nunca sobrescreve o que foi digitado.
const suggesting=new Set();
const stopInput=id=>document.querySelector('[data-stop-id="'+CSS.escape(id)+'"]');
function markSuggesting(id,on){
 on?suggesting.add(id):suggesting.delete(id);
 const input=stopInput(id);if(input)input.placeholder=on?'Buscando nome sugerido…':'';
}
async function suggestStopName(point){
 const owner=draft,{id,lat,lng}=point;
 markSuggesting(id,true);
 try{
  const data=await nominatim('/reverse',{lat:lat.toFixed(5),lon:lng.toFixed(5),zoom:'18',addressdetails:'1'});
  if(draft!==owner||!dialog.open)return;
  const index=draft.pontos.findIndex(p=>p.id===id),current=draft.pontos[index];
  const nome=data&&!data.error?placeName(data):'';
  if(!current||current.nome.trim()||current.lat!==lat||current.lng!==lng)return;
  if(!nome){geoTip('Não há nome sugerido para a parada '+(index+1)+'. Informe o nome manualmente.');return;}
  current.nome=nome;
  const input=stopInput(id);if(input&&!input.value.trim())input.value=nome;
  geoTip('Nome sugerido para a parada '+(index+1)+': “'+nome+'”. Você pode editá-lo.');
 }catch(err){
  if(draft===owner&&dialog.open&&draft.pontos.some(p=>p.id===id&&!p.nome.trim()))geoTip('Não foi possível sugerir um nome para a parada. '+err.message+' Informe o nome manualmente.');
 }finally{markSuggesting(id,false);}
}

async function useMyLocation(button){
 const owner=draft;button.disabled=true;geoTip('Obtendo sua localização…');
 try{
  const pos=await currentPosition();
  if(draft!==owner||!dialog.open)return;
  geoViews.get(true)?.map.setView([pos.lat,pos.lng],16);
  const i=placeStop(pos.lat,pos.lng);
  geoTip('Parada '+(i+1)+' marcada na sua localização (precisão de cerca de '+Math.round(pos.accuracy)+' m).');
 }catch(err){if(draft===owner)geoTip(err.message);}
 finally{button.disabled=false;}
}

document.addEventListener('click',event=>{
 const button=event.target.closest('button');
 if(!button)return;
 if(button.hasAttribute('data-geo-search'))searchAddress();
 if(button.hasAttribute('data-geo-result'))chooseResult(Number(button.dataset.geoResult));
 if(button.hasAttribute('data-geo-here'))useMyLocation(button);
});
document.addEventListener('keydown',event=>{
 // Busca só com Enter ou botão (nada de consulta a cada tecla), sem enviar o formulário da rota.
 if(event.key==='Enter'&&event.target.id==='geo-q'){event.preventDefault();searchAddress();}
});

// OSRM: servidor PÚBLICO DE DEMONSTRAÇÃO, apenas para uso leve (sem garantia de disponibilidade e
// limitado a cerca de 1 requisição por segundo). https://github.com/Project-OSRM/osrm-backend/wiki/Demo-server
// Em produção, troque esta constante pelo endereço de um OSRM próprio (mesma API) ou adapte
// osrmRoute() para o OpenRouteService (chave gratuita).
const OSRM_BASE='https://router.project-osrm.org';
const MAX_ROUTE_STOPS=25;
const routeCache=new Map();
let osrmNext=0,routedSignature='',metricsCleared=false;
const stopSignature=points=>points.filter(located).map(p=>p.lat.toFixed(6)+','+p.lng.toFixed(6)).join(';');
const hasMetrics=route=>Number.isFinite(route?.distanciaKm)&&Number.isFinite(route?.duracaoMin);
function formatDistance(km){return km.toLocaleString('pt-BR',{minimumFractionDigits:km<10?1:0,maximumFractionDigits:1})+' km';}
function formatDuration(min){
 min=Math.max(1,Math.round(min));
 if(min<60)return min+' min';
 const h=Math.floor(min/60),m=min%60;
 return h+' h'+(m?' '+String(m).padStart(2,'0')+' min':'');
}
function routeMetrics(route){return hasMetrics(route)?formatDistance(route.distanciaKm)+' · cerca de '+formatDuration(route.duracaoMin):'';}
async function osrmRoute(stops){
 const coords=stops.map(p=>p.lng.toFixed(6)+','+p.lat.toFixed(6)).join(';');
 const url=OSRM_BASE+'/route/v1/driving/'+coords+'?overview=full&geometries=geojson';
 if(routeCache.has(url))return routeCache.get(url);
 if(navigator.onLine===false)throw Error('Sem conexão com a internet. Verifique a rede e tente novamente.');
 const wait=osrmNext-Date.now();if(wait>0)await sleep(wait);
 let response;
 try{response=await fetchJson(url,'serviço de rotas',20000);}finally{osrmNext=Date.now()+1100;}
 const {status,data}=response,best=data?.routes?.[0];
 if(data?.code!=='Ok'||!best){
  const known={NoRoute:'Não foi encontrado um caminho por ruas entre as paradas. Verifique se todas estão em vias acessíveis.',NoSegment:'Alguma parada está longe demais de uma via. Aproxime-a de uma rua e tente novamente.',TooBig:'Há paradas demais para o serviço de rotas.'}[data?.code];
  throw Error(known||'O serviço de rotas não conseguiu calcular o caminho'+(status>=400?' (erro '+status+')':'')+'. Tente novamente mais tarde.');
 }
 const tracado=(best.geometry?.coordinates||[]).map(([lng,lat])=>[lat,lng]).filter(pos=>validCoordinate(...pos));
 if(tracado.length<2||!Number.isFinite(best.distance)||!Number.isFinite(best.duration))throw Error('O serviço de rotas devolveu uma resposta inválida. Tente novamente mais tarde.');
 const result={tracado,distanciaKm:Math.round(best.distance/100)/10,duracaoMin:Math.max(1,Math.round(best.duration/60))};
 routeCache.set(url,result);
 return result;
}
function routingTools(){
 return '<div class="geo-route"><button type="button" class="btn" data-route-streets>'+icons('directions')+'Traçar pelas ruas</button>'+
 '<p id="route-metrics" role="status"></p>'+
 '<small class="muted">Liga as paradas pela ordem usando o servidor público de demonstração do OSRM (uso leve; tempo estimado para carro, sem trânsito). Dados © OpenStreetMap. O traçado atual é substituído.</small></div>';
}
// Chamado ao abrir o editor: considera o traçado salvo como atualizado em relação às paradas.
function resetRouting(){routedSignature=hasMetrics(draft)?stopSignature(draft.pontos):'';metricsCleared=false;}
// Traçado alterado à mão (desenho, desfazer ou GPX): a distância e a duração deixam de valer.
function clearRouteMetrics(){
 if(!draft)return;
 if(hasMetrics(draft))metricsCleared=true;
 delete draft.distanciaKm;delete draft.duracaoMin;routedSignature='';
}
function metricsStatus(){
 const el=document.querySelector('#route-metrics');if(!el||!draft)return;
 if(!hasMetrics(draft)){el.textContent=metricsCleared?'Traçado alterado manualmente: a distância e a duração estimadas foram removidas.':'';return;}
 const stale=routedSignature&&routedSignature!==stopSignature(draft.pontos);
 el.textContent='Percurso pelas ruas: '+routeMetrics(draft)+(stale?'. As paradas mudaram desde o último cálculo: use “Traçar pelas ruas” para atualizar.':'.');
}
async function traceStreets(button){
 const el=document.querySelector('#route-metrics'),stops=draft.pontos.filter(located);
 if(stops.length<2){el.textContent='Marque pelo menos duas paradas com localização para traçar pelas ruas.';return;}
 if(stops.length>MAX_ROUTE_STOPS){el.textContent='O traçado automático aceita até '+MAX_ROUTE_STOPS+' paradas.';return;}
 const owner=draft,signature=stopSignature(draft.pontos),skipped=draft.pontos.length-stops.length;
 button.disabled=true;button.setAttribute('aria-busy','true');el.textContent='Calculando o caminho pelas ruas…';
 try{
  const result=await osrmRoute(stops);
  if(draft!==owner||!dialog.open)return;
  draft.tracado=[result.tracado.map(pos=>[...pos])];draft.distanciaKm=result.distanciaKm;draft.duracaoMin=result.duracaoMin;
  routedSignature=signature;metricsCleared=false;
  drawEditor();trackStatus();
  geoViews.get(true)?.map.fitBounds(result.tracado,{padding:[16,16],maxZoom:16});
  if(skipped)el.textContent+=' '+plural(skipped,'parada sem localização foi ignorada.','paradas sem localização foram ignoradas.');
 }catch(err){if(draft===owner)el.textContent=err.message;}
 finally{button.disabled=false;button.removeAttribute('aria-busy');}
}
document.addEventListener('click',event=>{
 const button=event.target.closest('button[data-route-streets]');
 if(button&&!button.disabled)traceStreets(button);
});

// Compartilhamento do itinerário e exportação GPX (tudo gerado no navegador).
const coordText=p=>p.lat.toFixed(6)+','+p.lng.toFixed(6);
const STOPS_PER_LINK=5; // origem, até três intermediárias e destino no navegador móvel
function directionsUrl(stops){
 const params=new URLSearchParams({api:'1',origin:coordText(stops[0]),destination:coordText(stops.at(-1)),travelmode:'driving'});
 const middle=stops.slice(1,-1);
 if(middle.length)params.set('waypoints',middle.map(coordText).join('|'));
 return 'https://www.google.com/maps/dir/?'+params;
}
function shareText(route){
 const lines=['Itinerário: '+route.nome+(route.codigo?' ('+route.codigo+')':''),'Saída: '+route.saida+(route.turno?' · '+route.turno:''),'Motorista: '+driver(route.motorista)];
 if(route.veiculo)lines.push('Veículo: '+route.veiculo);
 if(hasMetrics(route))lines.push('Percurso: '+routeMetrics(route)+' (estimativa)');
 lines.push('','Paradas:',...route.pontos.map((p,i)=>(i+1)+'. '+p.nome));
 const stops=route.pontos;
 if(stops.length>=2 && stops.every(located)){
  for(let start=0;start<stops.length-1;start+=STOPS_PER_LINK-1){
   const trecho=stops.slice(start,start+STOPS_PER_LINK);
   lines.push('', 'Google Maps · '+trecho[0].nome+' → '+trecho.at(-1).nome+': '+directionsUrl(trecho));
  }
 }else lines.push('Localize todas as paradas para gerar os links do percurso.');
 return lines.join('\n');
}
const whatsappUrl=route=>'https://wa.me/?text='+encodeURIComponent(shareText(route));
function shareActions(route){
 return '<div class="share-actions">'+action('Compartilhar itinerário','share-alt','data-share="'+escape(route.id)+'"')+
 '<a class="btn" target="_blank" rel="noopener noreferrer" href="'+escape(whatsappUrl(route))+'" aria-label="Enviar itinerário pelo WhatsApp (abre em nova aba)">'+icons('whatsapp')+'WhatsApp</a>'+
 action('Exportar GPX','download','data-gpx="'+escape(route.id)+'"')+'</div>';
}
async function copyText(text){
 try{if(navigator.clipboard&&window.isSecureContext){await navigator.clipboard.writeText(text);return true;}}catch{}
 const area=document.createElement('textarea');
 area.value=text;area.setAttribute('readonly','');area.style.cssText='position:fixed;top:-1000px;opacity:0';
 const previous=document.activeElement;document.body.append(area);area.select();
 let ok=false;try{ok=document.execCommand('copy');}catch{}
 area.remove();previous?.focus?.({preventScroll:true});
 return ok;
}
async function shareRoute(route){
 const text=shareText(route);
 if(navigator.share){
  try{await navigator.share({title:'Itinerário '+route.nome,text});showToast('Itinerário compartilhado.');return;}
  catch(err){if(err.name==='AbortError')return;}
 }
 showToast(await copyText(text)?'Itinerário copiado para a área de transferência. Cole na conversa ou no e-mail desejado.':'Não foi possível copiar o itinerário. Use o botão WhatsApp ou Exportar GPX.');
}
const xmlText=value=>String(value??'').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F￾￿]/g,'').replace(/[<>&'"]/g,c=>({'<':'&lt;','>':'&gt;','&':'&amp;',"'":'&apos;','"':'&quot;'})[c]);
function routeGpx(route){
 const name=xmlText(route.nome||'Rota');
 const wpts=route.pontos.map((p,i)=>located(p)?' <wpt lat="'+p.lat+'" lon="'+p.lng+'"><name>'+xmlText(p.nome||'Parada '+(i+1))+'</name><desc>Parada '+(i+1)+' · '+name+'</desc></wpt>':'').filter(Boolean);
 const segments=(route.tracado||[]).filter(s=>s.length).map(s=>'  <trkseg>\n'+s.map(([lat,lng])=>'   <trkpt lat="'+lat+'" lon="'+lng+'"/>').join('\n')+'\n  </trkseg>');
 return '<?xml version="1.0" encoding="UTF-8"?>\n<gpx version="1.1" creator="Rotas do Transporte MVV" xmlns="http://www.topografix.com/GPX/1/1">\n <metadata><name>'+name+'</name></metadata>\n'+
  (wpts.length?wpts.join('\n')+'\n':'')+(segments.length?' <trk><name>'+name+'</name>\n'+segments.join('\n')+'\n </trk>\n':'')+'</gpx>\n';
}
function exportGpx(route){
 if(!route.pontos.some(located)&&!(route.tracado||[]).some(s=>s.length)){showToast('Esta rota ainda não tem paradas localizadas nem traçado para exportar.');return;}
 const blob=new Blob([routeGpx(route)],{type:'application/gpx+xml'});
 const link=document.createElement('a');
 link.href=URL.createObjectURL(blob);
 link.download=String(route.codigo||route.nome||'rota').normalize('NFD').replace(/[̀-ͯ]/g,'').replace(/[^\w-]+/g,'-').replace(/^-+|-+$/g,'')+'.gpx';
 document.body.append(link);link.click();link.remove();
 setTimeout(()=>URL.revokeObjectURL(link.href),1000);
 showToast('Arquivo GPX gerado: '+link.download+'.');
}
document.addEventListener('click',event=>{
 const button=event.target.closest('button[data-share],button[data-gpx]');
 if(!button)return;
 const route=db.rotas.find(r=>r.id===(button.dataset.share??button.dataset.gpx));
 if(!route)return;
 if(button.hasAttribute('data-share'))shareRoute(route);else exportGpx(route);
});
