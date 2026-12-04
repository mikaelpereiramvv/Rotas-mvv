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
