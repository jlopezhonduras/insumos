'use strict';
const $=s=>document.querySelector(s);
const escapeHTML=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const categoryColors={'Hotel':'#305e9b','Compras':'#a57535','Navidad':'#ae4452','Para niños':'#dd813d','Naturaleza':'#43865b','Cultura':'#7d61a2','Restaurantes':'#bf6650'};
const hasLocation=p=>Number.isFinite(p.lat)&&Number.isFinite(p.lng)&&Boolean(p.coordinateSource);
const list=$('#list'),dialog=$('#place-dialog'),backdrop=$('#backdrop');
let selected=null,hoverTimer=null,hideTimer=null,pinned=false,lastTrigger=null;
let mapInstance=null;const placeMarkers=new Map();
const removedKey='guatemala2026-removed-v1';
let removed=new Set();
try{const saved=JSON.parse(localStorage.getItem(removedKey)||'[]');if(Array.isArray(saved))removed=new Set(saved.filter(id=>typeof id==='string'&&PLACES.some(p=>p.id===id)))}catch(e){showStorageNotice()}
function showStorageNotice(){$('#storage-notice').hidden=false;$('#storage-notice').textContent='No se pudieron guardar los cambios en este dispositivo; podrían perderse al recargar.'}
function saveRemoved(){try{localStorage.setItem(removedKey,JSON.stringify([...removed]))}catch(e){showStorageNotice()}}
function googleSearch(q){return 'https://www.google.com/search?'+new URLSearchParams({q})}
function mapsUrl(p){return 'https://www.google.com/maps/search/?'+new URLSearchParams({api:'1',query:p.name+', '+p.address})}
function directions(p){return 'https://www.google.com/maps/dir/?'+new URLSearchParams({api:'1',origin:'Wyndham Garden Guatemala City, 1era Avenida 12-46 zona 10, Guatemala',destination:p.name+', '+p.address,travelmode:'driving'})}
function render(){
  const query=$('#search').value.trim().toLocaleLowerCase('es');
  const matches=PLACES.filter(p=>!removed.has(p.id)&&[p.name,p.city,p.category,p.address,p.description,...p.tags].join(' ').toLocaleLowerCase('es').includes(query));
  $('#count').textContent=matches.length+' LUGARES';$('#restore-places').hidden=removed.size===0;
  const hidden=PLACES.filter(p=>removed.has(p.id));$('#hidden-count').textContent=hidden.length;
  $('#hidden-list').innerHTML=hidden.map(p=>`<div class="hidden-row"><span><strong>${escapeHTML(p.name)}</strong><small>${escapeHTML(p.category)} · ${escapeHTML(p.city)}</small></span><button type="button" data-restore="${escapeHTML(p.id)}" aria-label="Mostrar ${escapeHTML(p.name)}">Mostrar</button></div>`).join('')||'<p class="hidden-empty">No hay sitios ocultos.</p>';
  list.innerHTML=matches.map(p=>`<div class="place-row"><button class="place-item ${selected===p.id?'selected':''}" data-id="${escapeHTML(p.id)}" aria-label="Ver información de ${escapeHTML(p.name)}"><span class="place-icon ${hasLocation(p)?'located':'unlocated'}" style="--place-color:${categoryColors[p.category]||'#536a5c'}" aria-hidden="true"><span></span></span><span><span class="place-name">${escapeHTML(p.name)}</span><span class="place-meta">${escapeHTML(p.category)} · ${escapeHTML(p.city)}${hasLocation(p)?'':' · Sin ubicación confirmada'}</span></span><span class="arrow" aria-hidden="true">↗</span></button><button class="remove-place" type="button" data-remove="${escapeHTML(p.id)}" aria-label="Ocultar ${escapeHTML(p.name)}" title="Ocultar ${escapeHTML(p.name)}">×</button></div>`).join('')||'<p class="empty">No hay lugares para mostrar. Ajusta la búsqueda o muestra los sitios ocultos.</p>';
}
function updateMapStatus(){if(!mapInstance)return;const active=PLACES.filter(p=>!removed.has(p.id));$('#map-status').textContent=`${active.filter(hasLocation).length} de ${active.length} lugares ubicados · Confirma la sede antes de viajar.`}
function removePlace(id){
  if(!PLACES.some(p=>p.id===id))return;
  removed.add(id);saveRemoved();clearTimeout(hoverTimer);closePlace();if(selected===id)selected=null;
  const marker=placeMarkers.get(id);if(marker&&mapInstance)mapInstance.removeLayer(marker);
  render();updateMapStatus();
}
function restorePlace(id){
  if(!removed.has(id))return;
  removed.delete(id);saveRemoved();const marker=placeMarkers.get(id);
  if(marker&&mapInstance&&!mapInstance.hasLayer(marker))marker.addTo(mapInstance);
  render();updateMapStatus();
}
function restorePlaces(){
  removed.clear();saveRemoved();
  if(mapInstance)for(const marker of placeMarkers.values())if(!mapInstance.hasLayer(marker))marker.addTo(mapInstance);
  render();updateMapStatus();
}
function openPlace(id,lock,trigger){const p=PLACES.find(x=>x.id===id);if(!p)return;clearTimeout(hideTimer);selected=id;pinned=lock;lastTrigger=trigger||lastTrigger;showPhoto(p);$('#dialog-category').textContent=p.category+'  /  GUATEMALA 2026';$('#dialog-title').textContent=p.name;$('#dialog-location').textContent='⌖  '+p.address;$('#dialog-description').textContent=p.description;let details=[];if(p.durationMinutes.min)details.push(`<p><strong>Tiempo recomendado:</strong> ${p.durationMinutes.min}–${p.durationMinutes.max} minutos</p>`);if(p.pricing.notes)details.push(`<p><strong>Precio:</strong> ${escapeHTML(p.pricing.notes)}</p>`);if(p.openingHours.regular)details.push(`<p><strong>Horario:</strong> ${escapeHTML(p.openingHours.regular)}</p>`);if(p.openingHours.holiday.length)details.push(`<p><strong>Fechas festivas:</strong> ${escapeHTML(p.openingHours.holiday.join(' '))}</p>`);$('#dialog-details').innerHTML=details.join('');const socialQuery=p.name+' '+p.city+' Guatemala';$('#tiktok-search').href='https://www.tiktok.com/search?'+new URLSearchParams({q:socialQuery});$('#instagram-search').href='https://www.instagram.com/explore/search/keyword/?'+new URLSearchParams({q:socialQuery});$('#youtube-search').href='https://www.youtube.com/results?'+new URLSearchParams({search_query:socialQuery});$('#search-link').href=googleSearch(p.name+' '+p.city+' Guatemala');$('#directions-link').href=directions(p);$('#official-link').hidden=!p.website;if(p.website)$('#official-link').href=p.website;dialog.hidden=false;backdrop.hidden=!lock||!matchMedia('(max-width: 700px)').matches;list.querySelectorAll("[data-id]").forEach(button=>button.classList.toggle("selected",button.dataset.id===id))}
function showPhoto(place){
  const photo=PLACE_PHOTOS[place.id],figure=$('#dialog-photo'),img=$('#place-photo'),missing=$('#photo-missing'),credit=$('#photo-credit');
  $('#photo-search').href='https://www.google.com/search?'+new URLSearchParams({tbm:'isch',q:place.name+' '+place.city+' Guatemala'});
  figure.hidden=true;missing.hidden=true;img.removeAttribute('src');credit.replaceChildren();
  if(!photo){missing.hidden=false;return}
  img.alt=photo.alt;img.onerror=()=>{if(selected===place.id){figure.hidden=true;missing.hidden=false}};
  const author=document.createElement('a');author.href=photo.source;author.target='_blank';author.rel='noopener noreferrer';author.textContent=photo.publisher||photo.author+' / Wikimedia Commons';
  credit.append(document.createTextNode((photo.context?photo.context+' · ':'')+'Foto: '),author);
  if(photo.license&&photo.licenseUrl){const license=document.createElement('a');license.href=photo.licenseUrl;license.target='_blank';license.rel='noopener noreferrer';license.textContent=photo.license;credit.append(document.createTextNode(' · '),license)}
  if(photo.changes)credit.append(document.createTextNode(' · '+photo.changes));
  figure.hidden=false;img.src=photo.url;
}
function closePlace(restoreFocus=false){clearTimeout(hoverTimer);clearTimeout(hideTimer);dialog.hidden=true;backdrop.hidden=true;pinned=false;if(restoreFocus&&lastTrigger)list.querySelector(`[data-id="${CSS.escape(selected)}"]`)?.focus()}
list.addEventListener('click',e=>{const remove=e.target.closest('[data-remove]');if(remove){removePlace(remove.dataset.remove);return}const button=e.target.closest('[data-id]');if(button){focusPlace(button.dataset.id);openPlace(button.dataset.id,true,button)}});
$('#restore-places').addEventListener('click',restorePlaces);
$('#export-data').addEventListener('click',()=>{
  const data={format:'guatemala-2026-seleccion',version:1,hiddenPlaces:[...removed]};
  const url=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}));
  const link=document.createElement('a');link.href=url;link.download='guatemala-2026-seleccion.json';link.click();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
  $('#transfer-status').textContent='Selección exportada. Comparte el archivo para importarlo en otro dispositivo.';
});
$('#import-data').addEventListener('change',async e=>{
  const file=e.target.files?.[0];if(!file)return;
  try{
    if(file.size>100000)throw new Error('El archivo es demasiado grande.');
    const data=JSON.parse(await file.text());
    if(!data||data.format!=='guatemala-2026-seleccion'||data.version!==1||!Array.isArray(data.hiddenPlaces)||data.hiddenPlaces.some(id=>typeof id!=='string'||!PLACES.some(p=>p.id===id)))throw new Error('El archivo no es una selección válida de esta guía.');
    removed=new Set(data.hiddenPlaces);saveRemoved();closePlace();selected=null;
    if(mapInstance)for(const [id,marker] of placeMarkers){
      if(removed.has(id)&&mapInstance.hasLayer(marker))mapInstance.removeLayer(marker);
      else if(!removed.has(id)&&!mapInstance.hasLayer(marker))marker.addTo(mapInstance);
    }
    render();updateMapStatus();
    $('#transfer-status').textContent=`Selección importada: ${removed.size} sitios ocultos. Se reemplazó la selección anterior de este navegador.`;
  }catch(error){$('#transfer-status').textContent=error instanceof SyntaxError?'No se pudo leer el JSON. La selección anterior sigue igual.':error.message+' La selección anterior sigue igual.'}
  finally{e.target.value=''}
});
$('#hidden-list').addEventListener('click',e=>{const button=e.target.closest('[data-restore]');if(button)restorePlace(button.dataset.restore)});
$('#remove-dialog-place').addEventListener('click',e=>{e.stopPropagation();if(selected){removePlace(selected);$('#restore-places').focus()}});
list.addEventListener('pointerover',e=>{if(e.pointerType!=='mouse'||pinned)return;const button=e.target.closest('[data-id]');if(!button||button.contains(e.relatedTarget))return;clearTimeout(hoverTimer);clearTimeout(hideTimer);hoverTimer=setTimeout(()=>openPlace(button.dataset.id,false,button),350)});
list.addEventListener('pointerout',e=>{if(e.pointerType!=='mouse'||pinned)return;const button=e.target.closest('[data-id]');if(!button||button.contains(e.relatedTarget))return;clearTimeout(hoverTimer);hideTimer=setTimeout(()=>{if(!pinned)closePlace()},900)});
dialog.addEventListener('pointerenter',()=>clearTimeout(hideTimer));dialog.addEventListener('pointerleave',()=>{if(!pinned)hideTimer=setTimeout(()=>closePlace(),900)});dialog.addEventListener('click',()=>{pinned=true});$('#close-dialog').addEventListener('click',e=>{e.stopPropagation();closePlace(true)});backdrop.addEventListener('click',()=>closePlace(true));document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!dialog.hidden)closePlace(true)});$('#search').addEventListener('input',()=>{closePlace();render()});window.addEventListener('online',()=>$('#offline').hidden=true);window.addEventListener('offline',()=>$('#offline').hidden=false);$('#offline').hidden=navigator.onLine;render();



function focusPlace(id){
  const place=PLACES.find(p=>p.id===id),marker=placeMarkers.get(id);
  if(!place||!marker||!mapInstance)return;
  mapInstance.setView(marker.getLatLng(),Math.max(mapInstance.getZoom(),16),{animate:true});
  marker.getElement()?.classList.add('marker-selected');
  setTimeout(()=>marker.getElement()?.classList.remove('marker-selected'),1800);
  if(matchMedia('(max-width: 700px)').matches)document.querySelector('.map-section').scrollIntoView({behavior:'smooth',block:'start'});
}
function initMap(){
  if(!window.L||!L.esri){$('#map-status').textContent='No se pudo cargar el mapa. Revisa tu conexión a internet.';return}
  const map=L.map('map').setView([14.60,-90.60],10);mapInstance=map;
  const streets=L.esri.basemapLayer('Streets');
  const imagery=L.esri.basemapLayer('Imagery');
  const labels=L.esri.basemapLayer('ImageryLabels');
  for(const layer of [streets,imagery,labels]){
    layer.on('tileerror',()=>{$('#map-status').textContent='No se pudo cargar la vista del mapa. Comprueba tu conexión o cambia de vista.'});
    layer.on('load',()=>updateMapStatus());
  }
  $('#map-style').value='satellite';
  imagery.addTo(map);labels.addTo(map);
  $('#map-style').addEventListener('change',e=>{
    if(e.target.value==='satellite'){
      if(map.hasLayer(streets))map.removeLayer(streets);
      imagery.addTo(map);labels.addTo(map);
    }else{
      if(map.hasLayer(imagery))map.removeLayer(imagery);
      if(map.hasLayer(labels))map.removeLayer(labels);
      streets.addTo(map);
    }
  });
  const grouped=new Map();
  for(const p of PLACES){if(!hasLocation(p))continue;const key=p.lat+','+p.lng;if(!grouped.has(key))grouped.set(key,[]);grouped.get(key).push(p)}
  const bounds=[];
  for(const places of grouped.values())for(const [index,place] of places.entries()){
    const color=categoryColors[place.category]||'#536a5c';
    // Desplazamiento solo visual: la coordenada compartida permanece intacta.
    const offset=(index-(places.length-1)/2)*26;
    const isHotel=place.id==='hotel-wyndham';
    const icon=L.divIcon({className:isHotel?'category-map-icon hotel-map-icon':'category-map-icon',html:'<span style="background:'+color+'">'+(isHotel?'H':'')+'</span>',iconSize:isHotel?[36,36]:[22,22],iconAnchor:isHotel?[18,18]:[11-offset,11]});
    const marker=L.marker([place.lat,place.lng],{icon,title:place.name,keyboard:true,zIndexOffset:isHotel?1000:0});if(!removed.has(place.id))marker.addTo(map);
    marker.bindTooltip(place.id==='atitlan'?'Panajachel · referencia del pueblo (no embarcadero)':place.name);marker.on('click',()=>{focusPlace(place.id);openPlace(place.id,true)});
    placeMarkers.set(place.id,marker);if(!removed.has(place.id))bounds.push([place.lat,place.lng]);
  }

  if(bounds.length)map.fitBounds(bounds,{padding:[40,40],maxZoom:12});
  updateMapStatus();
}
initMap();











