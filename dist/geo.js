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
function releaseMap(edit){geoViews.get(edit)?.map.remove();geoViews.delete(edit);}
function displayMap(el,routes,edit){
 if(!el)return;
 let view=geoViews.get(edit);
 const fresh=!view||view.el!==el;
 const status=el.parentElement.nextElementSibling;
 if(fresh){
  releaseMap(edit);
  const map=L.map(el,{scrollWheelZoom:false}).setView([-9.67,-36.81],11);
  const layer=L.layerGroup().addTo(map);
  view={el,map,layer,tileError:false};geoViews.set(edit,view);
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:19,attribution:'&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'}).on('tileerror',()=>{view.tileError=true;status.textContent='Falha ao carregar o mapa de ruas. Verifique a conexão. Os pontos cadastrados continuam disponíveis.';}).addTo(map);
  if(edit)map.on('click',e=>placeGeo(e.latlng.lat,e.latlng.lng));
 }
 const {map,layer}=view;map.invalidateSize();layer.clearLayers();
 const bounds=[];let missing=0;
 routes.forEach(route=>{
  const ink=color(route.id);
  (route.tracado||[]).forEach(segment=>{
   if(segment.length){L.polyline(segment,{color:ink,weight:4}).addTo(layer);bounds.push(...segment);}
  });
  route.pontos.forEach((p,i)=>{
   if(!located(p)){missing++;return;}
   const pos=[p.lat,p.lng];bounds.push(pos);
   const icon=L.divIcon({className:'geo-stop',html:String(i+1),iconSize:[24,24],iconAnchor:[12,12]});
   const label=document.createElement('span');label.textContent=(route.nome||'Rota')+' · '+(p.nome||'Parada '+(i+1));
   L.marker(pos,{icon,title:label.textContent}).addTo(layer).bindPopup(label);
  });
 });
 if(fresh&&bounds.length)map.fitBounds(bounds,{padding:[24,24],maxZoom:16,animate:false});
 if(!view.tileError)status.textContent=missing?missing+' parada(s) aguardando localização.':(bounds.length?'':'Região de Craíbas e Arapiraca, Alagoas.');
}
function geoEditorTools(){return '<div class="geo-tools"><label>Ação no mapa<select id="geo-mode"><option value="parada">Marcar parada</option><option value="tracado">Desenhar traçado</option></select></label><label>Latitude<input id="geo-lat" type="number" step="any" placeholder="-9.67"></label><label>Longitude<input id="geo-lng" type="number" step="any" placeholder="-36.81"></label><button type="button" class="btn" data-coords>Aplicar coordenadas</button></div><p id="geo-tip" role="status"></p><details><summary>Traçado e importação GPX</summary><p>Desenhe o caminho pelas ruas ou importe uma trilha GPS. O arquivo substitui o traçado deste formulário.</p><label>Importar GPX<input id="geo-gpx" type="file" accept=".gpx,application/gpx+xml"></label><button class="text-btn" type="button" data-undo>Retirar último trecho</button><small id="track-count"></small></details>';}
function trackStatus(){const el=document.querySelector('#track-count');if(el)el.textContent=(draft.tracado||[]).reduce((n,s)=>n+s.length,0)+' pontos no traçado';}
function setMode(mode){document.querySelector('#geo-mode').value=mode;}
function placeGeo(lat,lng){
 if(!validCoordinate(lat,lng))return;
 if(document.querySelector('#geo-mode').value==='tracado'){
  draft.tracado??=[];const last=draft.tracado.at(-1);
  draft.tracado.push(last?.length?[last.at(-1),[lat,lng]]:[[lat,lng]]);drawEditor();trackStatus();
 }else if(pendingPoint!==null){
  Object.assign(draft.pontos[pendingPoint],{lat,lng});const index=pendingPoint;pendingPoint=null;refreshPoints(index);
 }else addPoint({lat,lng});
 document.querySelector('#geo-tip').textContent='';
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
  draft.tracado=segments;drawEditor();trackStatus();geoViews.get(true).map.fitBounds(segments.flat(),{maxZoom:16});$('#geo-tip').textContent='Traçado importado. Salve a rota para confirmar.';
 }catch(err){if(input.isConnected)$('#geo-tip').textContent=err.message;}
 input.value='';
});
