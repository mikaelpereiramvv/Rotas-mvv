'use strict';
const geoViews=new Map();
const validCoordinate=(lat,lng)=>Number.isFinite(lat)&&Number.isFinite(lng)&&Math.abs(lat)<=85&&Math.abs(lng)<=180;
const located=p=>validCoordinate(p.lat,p.lng);
function positionLabel(p){return located(p)?p.lat.toFixed(5)+', '+p.lng.toFixed(5):'Localização pendente';}
function navigationLinks(p){
 if(!located(p))return '<small class="muted">Localização pendente</small>';
 const coord=p.lat+','+p.lng;
 return '<div class="nav-apps"><a target="_blank" rel="noopener noreferrer" href="https://www.google.com/maps/dir/?api=1&amp;destination='+coord+'&amp;travelmode=driving">Google Maps</a><a target="_blank" rel="noopener noreferrer" href="https://www.waze.com/ul?ll='+coord+'&amp;navigate=yes">Waze</a></div>';
}
// Camadas de fundo gratuitas e sem chave. Não use blocos Esri/Google: exigem contrato ou chave.
const osmAttribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>';
const baseLayers={
 osm:{nome:'Ruas (OpenStreetMap)',url:'https://tile.openstreetmap.org/{z}/{x}/{y}.png',options:{maxZoom:19,attribution:osmAttribution}},
 topo:{nome:'Relevo (OpenTopoMap)',url:'https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png',options:{maxZoom:17,attribution:'Dados: '+osmAttribution+', SRTM | Estilo: &copy; <a href="https://opentopomap.org">OpenTopoMap</a> (<a href="https://creativecommons.org/licenses/by-sa/3.0/">CC-BY-SA</a>)'}}
};
const baseLayerKey='mvv-rotas-camada-base';
function storedBaseLayer(){try{const key=localStorage.getItem(baseLayerKey);return baseLayers[key]?key:'osm';}catch{return 'osm';}}
function addBaseLayers(map,view,status){
 const current=storedBaseLayer(),choices={};
 Object.entries(baseLayers).forEach(([key,def])=>{
  const layer=L.tileLayer(def.url,def.options).on('tileerror',()=>{view.tileError=true;status.textContent='Falha ao carregar o mapa de fundo. Verifique a conexão ou escolha outra camada. Os pontos cadastrados continuam disponíveis.';});
  layer.baseKey=key;choices[def.nome]=layer;
  if(key===current)layer.addTo(map);
 });
 const control=L.control.layers(choices,null,{position:'topright'}).addTo(map);
 const toggle=control.getContainer().querySelector('.leaflet-control-layers-toggle');
 if(toggle){toggle.title='Camadas do mapa';toggle.setAttribute('aria-label','Escolher camada do mapa');}
 map.on('baselayerchange',e=>{
  view.tileError=false;if(status.textContent.startsWith('Falha ao carregar o mapa'))status.textContent='';
  try{localStorage.setItem(baseLayerKey,e.layer.baseKey);}catch{}
 });
}
// Botão "Minha localização": centraliza o mapa na posição do aparelho (sem enviar dados a servidores).
function locateControl(view,status){
 const control=L.control({position:'topleft'});
 control.onAdd=()=>{
  const box=L.DomUtil.create('div','leaflet-bar geo-locate');
  const button=L.DomUtil.create('button','',box);
  button.type='button';button.title='Minha localização';button.setAttribute('aria-label','Mostrar minha localização no mapa');
  button.innerHTML='<i class="pi pi-compass" aria-hidden="true"></i>';
  L.DomEvent.disableClickPropagation(box);
  button.addEventListener('click',async()=>{
   button.disabled=true;status.textContent='Obtendo sua localização…';
   try{const pos=await currentPosition();if(geoViews.get(false)!==view)return;showPosition(view,pos);status.textContent='Mapa centralizado na sua localização (precisão de cerca de '+Math.round(pos.accuracy)+' m).';}
   catch(err){status.textContent=err.message;}
   finally{button.disabled=false;}
  });
  return box;
 };
 return control;
}
function showPosition(view,pos){
 view.locLayer.clearLayers();
 const center=[pos.lat,pos.lng];
 const circle=L.circle(center,{radius:pos.accuracy,color:'#254b62',weight:1,fillOpacity:.12,interactive:false}).addTo(view.locLayer);
 L.circleMarker(center,{radius:7,color:'white',weight:2,fillColor:'#254b62',fillOpacity:1}).addTo(view.locLayer).bindPopup('Você está aqui (precisão de cerca de '+Math.round(pos.accuracy)+' m)');
 view.map.fitBounds(circle.getBounds(),{maxZoom:16});
}
// Localização do aparelho com mensagens de erro em português.
function currentPosition(){
 return new Promise((resolve,reject)=>{
  if(!window.isSecureContext)return reject(Error('A localização só funciona em conexão segura (HTTPS) ou em localhost.'));
  if(!navigator.geolocation)return reject(Error('Este navegador não oferece localização.'));
  navigator.geolocation.getCurrentPosition(
   p=>resolve({lat:p.coords.latitude,lng:p.coords.longitude,accuracy:p.coords.accuracy||0}),
   err=>reject(Error(({1:'Permissão de localização negada. Libere o acesso à localização nas configurações do navegador.',2:'Não foi possível determinar sua localização. Verifique o GPS ou a conexão.',3:'A localização demorou demais para responder. Tente novamente.'})[err.code]||'Não foi possível obter sua localização.')),
   {enableHighAccuracy:true,timeout:15000,maximumAge:60000}
  );
 });
}
function mapTools(view){
 const control=L.control({position:'topleft'});
 control.onAdd=()=>{
  const box=L.DomUtil.create('div','leaflet-bar mvv-map-tools');
  L.DomEvent.disableClickPropagation(box);
  function addTool(label,icon,run){
   const button=L.DomUtil.create('button','',box);
   button.type='button';
   button.title=label;
   button.setAttribute('aria-label',label);
   button.innerHTML=icons(icon);
   button.addEventListener('click',run);
   return button;
  }
  addTool('Enquadrar trajeto','bullseye',()=>fitRoutes(view));
  const expand=addTool('Ampliar mapa','expand',()=>{
   const full=view.el.parentElement.classList.toggle('mvv-expanded');
   const label=full?'Reduzir mapa':'Ampliar mapa';
   expand.title=label;
   expand.setAttribute('aria-label',label);
   expand.innerHTML=icons(full?'window-minimize':'expand');
   view.map.invalidateSize({animate:false});
   fitRoutes(view);
  });
  view.closeExpanded=()=>{if(view.el.parentElement.classList.contains('mvv-expanded'))expand.click();};
  return box;
 };
 return control;
}
document.addEventListener('keydown',event=>{
 if(event.key==='Escape'&&!dialog.open)geoViews.get(false)?.closeExpanded();
});
function fitRoutes(view){
 if(view.bounds.length)view.map.fitBounds(view.bounds,{padding:[36,36],maxZoom:16,animate:false});
}
function releaseMap(edit){geoViews.get(edit)?.map.remove();geoViews.delete(edit);}
function displayMap(el,routes,edit){
 if(!el)return;
 let view=geoViews.get(edit);
 const fresh=!view||view.el!==el;
 const status=el.parentElement.nextElementSibling;
 if(fresh){
  releaseMap(edit);
  const map=L.map(el,{scrollWheelZoom:false,zoomSnap:.25}).setView([-9.67,-36.81],11);
  const layer=L.layerGroup().addTo(map);
  view={el,map,layer,tileError:false};geoViews.set(edit,view);
   addBaseLayers(map,view,status);
  view.locLayer=L.layerGroup().addTo(map);
  if(!edit){
   locateControl(view,status).addTo(map);
   mapTools(view).addTo(map);
   L.control.scale({imperial:false,position:'bottomleft'}).addTo(map);
  }
  if(edit)map.on('click',e=>placeGeo(e.latlng.lat,e.latlng.lng));
 }
 const {map,layer}=view;map.invalidateSize();layer.clearLayers();
 const bounds=[];let missing=0;
 view.bounds=bounds;
 view.markers=new Map();
 routes.forEach(route=>{
  const ink=color(route.id);
  (route.tracado||[]).forEach(segment=>{
   if(!segment.length)return;
   L.polyline(segment,{color:'white',weight:9,opacity:.9,interactive:false}).addTo(layer);
   const line=L.polyline(segment,{color:ink,weight:5,opacity:.96}).addTo(layer);
   bounds.push(...segment);
   if(!edit){
    const popup=document.createElement('div'),title=document.createElement('strong');
    title.textContent=route.nome||'Rota';popup.append(title);
    const metrics=routeMetrics(route);
    if(metrics){const detail=document.createElement('div');detail.textContent='Percurso: '+metrics+' (estimativa)';popup.append(detail);}
    line.bindPopup(popup);
   }
  });
  route.pontos.forEach((p,i)=>{
   if(!located(p)){missing++;return;}
   const pos=[p.lat,p.lng];bounds.push(pos);
   const icon=L.divIcon({
    className:'geo-stop'+(routes.length>1&&i>0&&i<route.pontos.length-1?' mvv-waypoint':''),html:'<span style="--route:'+ink+'">'+(i+1)+'</span>',
    iconSize:[28,28],iconAnchor:[14,14]
   });
   const label=document.createElement('span');label.textContent=(route.nome||'Rota')+' · '+(p.nome||'Parada '+(i+1));
   const marker=L.marker(pos,{icon,title:label.textContent,zIndexOffset:i===0?500:0}).addTo(layer).bindPopup(label);
   view.markers.set(i,marker);
   if(!edit&&i===0&&routes.length>1&&routes.length<=5&&el.clientWidth>=460){
    const title=document.createElement('strong');
    title.textContent=route.nome.split(' · ')[0];
    const left=pos[1]<map.getCenter().lng;
    marker.bindTooltip(title,{permanent:true,direction:left?'left':'right',offset:[left?-13:13,0],className:'mvv-map-label'});
   }
  });
 });
 if(fresh)fitRoutes(view);
 if(!view.tileError)status.textContent=missing?missing+' parada(s) aguardando localização.':(bounds.length?'':'Região de Craíbas e Arapiraca, Alagoas.');
}
function geoEditorTools(){return '<div class="geo-tools"><label>Ação no mapa<select id="geo-mode"><option value="parada">Marcar parada</option><option value="tracado">Desenhar traçado</option></select></label><label>Latitude<input id="geo-lat" type="number" step="any" placeholder="-9.67"></label><label>Longitude<input id="geo-lng" type="number" step="any" placeholder="-36.81"></label><button type="button" class="btn" data-coords>Aplicar coordenadas</button></div><p id="geo-tip" role="status"></p><details><summary>Traçado e importação GPX</summary><p>Desenhe o caminho pelas ruas ou importe uma trilha GPS. O arquivo substitui o traçado deste formulário.</p><label>Importar GPX<input id="geo-gpx" type="file" accept=".gpx,application/gpx+xml"></label><button class="text-btn" type="button" data-undo>Retirar último trecho</button><small id="track-count"></small></details>';}
function trackStatus(){const el=document.querySelector('#track-count');if(el)el.textContent=(draft.tracado||[]).reduce((n,s)=>n+s.length,0)+' pontos no traçado';}
function setMode(mode){document.querySelector('#geo-mode').value=mode;}
function placeGeo(lat,lng){
 if(!validCoordinate(lat,lng))return;
 if(document.querySelector('#geo-mode').value==='tracado'){
  draft.tracado??=[];const last=draft.tracado.at(-1);
  draft.tracado.push(last?.length?[last.at(-1),[lat,lng]]:[[lat,lng]]);clearRouteMetrics();drawEditor();trackStatus();
 }else{document.querySelector('#geo-tip').textContent='';placeStop(lat,lng);return;}
 document.querySelector('#geo-tip').textContent='';
}
// Adiciona uma parada (ou reposiciona a parada pendente) e sugere um nome quando ela estiver sem nome.
function placeStop(lat,lng,nome=''){
 let index;
 if(pendingPoint!==null){
  index=pendingPoint;pendingPoint=null;const point=draft.pontos[index];
  Object.assign(point,{lat,lng});if(!point.nome.trim()&&nome)point.nome=nome;
  refreshPoints(index);
 }else{addPoint({lat,lng,nome});index=draft.pontos.length-1;}
 const point=draft.pontos[index];
 if(!point.nome.trim())suggestStopName(point);
 return index;
}
function insertCoords(){
 const lat=$('#geo-lat'),lng=$('#geo-lng');
 if(!lat.value||!lng.value||!validCoordinate(lat.valueAsNumber,lng.valueAsNumber)){$('#geo-tip').textContent='Informe latitude entre -85 e 85 e longitude entre -180 e 180.';return;}
 geoViews.get(true).map.setView([lat.valueAsNumber,lng.valueAsNumber],16);placeGeo(lat.valueAsNumber,lng.valueAsNumber);
}
document.addEventListener('change',async e=>{
 if(e.target.id==='geo-mode'){pendingPoint=null;$('#geo-tip').textContent='';}
 if(e.target.id!=='geo-gpx')return;
 const input=e.target,file=input.files[0];if(!file)return;
 try{
  if(file.size>5e6)throw Error('Use um arquivo de até 5 MB.');
  const xml=new DOMParser().parseFromString(await file.text(),'application/xml');
  if(!input.isConnected||!dialog.open)return;
  const segments=Array.from(xml.querySelectorAll('trkseg,rte'),s=>Array.from(s.querySelectorAll('trkpt,rtept'),p=>[p.getAttribute('lat'),p.getAttribute('lon')].map(v=>v?.trim()?Number(v):NaN)));
  if(xml.querySelector('parsererror')||!segments.length||segments.some(s=>s.length<2||s.some(p=>!validCoordinate(...p)))||segments.reduce((n,s)=>n+s.length,0)>20000)throw Error('Use um GPX com trilha ou rota válida e até 20.000 pontos.');
  draft.tracado=segments;clearRouteMetrics();drawEditor();trackStatus();geoViews.get(true).map.fitBounds(segments.flat(),{maxZoom:16});$('#geo-tip').textContent='Traçado importado. Salve a rota para confirmar.';
 }catch(err){if(input.isConnected)$('#geo-tip').textContent=err.message;}
 input.value='';
});
