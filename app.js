'use strict';
const $=id=>document.getElementById(id);
const labels={green:'Спокойно',yellow:'Внимание',red:'Тревога · игра'};
let state={areas:[],messages:[],history:[]},token=localStorage.getItem('snmap-admin')||'',selected=null;
const socket=io();
socket.on('connect',()=>{$('connection').textContent='соединение активно';});
socket.on('disconnect',()=>{$('connection').textContent='переподключение…';});
socket.on('state',s=>render(s));
async function request(url,options={}) {
 const headers=Object.assign({'Content-Type':'application/json'},options.headers||{});
 if(token)headers.Authorization='Bearer '+token;
 const res=await fetch(url,Object.assign({},options,{headers,cache:'no-store'}));
 const data=await res.json().catch(()=>({}));
 if(!res.ok)throw new Error(data.error||'Ошибка запроса');
 return data;
}
function esc(v){return String(v).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}
function time(v){return new Date(v).toLocaleString('ru-RU',{day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'});}
function labelPoint(d){
 const pairs=[...d.matchAll(/(-?\d+(?:\.\d+)?),\s*(-?\d+(?:\.\d+)?)/g)].map(m=>[+m[1],+m[2]]);
 if(!pairs.length)return [0,0];
 const xs=pairs.map(p=>p[0]),ys=pairs.map(p=>p[1]);
 return [(Math.min(...xs)+Math.max(...xs))/2,(Math.min(...ys)+Math.max(...ys))/2];
}
function renderMap(areas){
 if(typeof MAP_DISTRICTS==='undefined'||!Array.isArray(MAP_DISTRICTS)){ $('map').innerHTML='<div class="map-loading">Не удалось загрузить контуры карты.</div>';return; }
 const byName=new Map(areas.map(a=>[a.name,a]));
 const shapes=MAP_DISTRICTS.map((district,i)=>{
  const area=byName.get(district.name);if(!area)return '';
  const [x,y]=labelPoint(district.d);
  return '<g class="district-group"><path class="district-shape status-'+area.status+(selected===area.id?' selected':'')+'" data-id="'+area.id+'" d="'+district.d+'" tabindex="0" role="button" aria-label="'+esc(area.name)+': '+labels[area.status]+'"><title>'+esc(area.name)+' — '+labels[area.status]+'</title></path><text class="district-label" x="'+x+'" y="'+y+'" pointer-events="none">'+esc(area.name)+'</text></g>';
 }).join('');
 $('map').innerHTML='<svg class="region-svg" viewBox="0 0 980 690" role="group" aria-label="Интерактивная схема муниципалитетов Белгородской области"><defs><filter id="mapGlow" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="4" result="blur"/><feMerge><feMergeNode in="blur"/><feMergeNode in="SourceGraphic"/></feMerge></filter></defs><g class="districts">'+shapes+'</g></svg>';
 $('map').querySelectorAll('[data-id]').forEach(el=>{
  el.addEventListener('click',()=>choose(Number(el.dataset.id)));
  el.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();choose(Number(el.dataset.id));}});
 });
}
function render(s){
 state=s;
 const counts={green:0,yellow:0,red:0};s.areas.forEach(a=>counts[a.status]=(counts[a.status]||0)+1);
 $('greenCount').textContent=counts.green||0;$('yellowCount').textContent=counts.yellow||0;$('redCount').textContent=counts.red||0;$('totalCount').textContent=s.areas.length;
 $('lastUpdate').textContent=new Date().toLocaleTimeString('ru-RU',{hour:'2-digit',minute:'2-digit',second:'2-digit'});
 renderMap(s.areas);
 $('areaList').innerHTML=s.areas.map(a=>'<button class="area-row '+(selected===a.id?'selected':'')+'" data-id="'+a.id+'"><span class="signal '+a.status+'"></span><b>'+esc(a.name)+'</b><small>'+labels[a.status]+'</small></button>').join('');
 $('areaList').querySelectorAll('[data-id]').forEach(el=>el.addEventListener('click',()=>choose(Number(el.dataset.id))));
 $('messages').innerHTML=s.messages.length?s.messages.map(m=>'<article class="message"><small>'+time(m.at)+'</small><p>'+esc(m.text)+'</p></article>').join(''):'<div class="empty">Пока тихо. Даже самовар отдыхает.</div>';
 $('messageCount').textContent=s.messages.length;
 $('history').innerHTML=s.history.length?s.history.slice(0,10).map(h=>'<article class="event"><small>'+time(h.at)+'</small><p>'+esc(h.text)+'</p></article>').join(''):'<div class="empty">Изменений пока нет.</div>';
 updateSelected();
}
function choose(id){selected=id;renderMap(state.areas);$('areaList').querySelectorAll('[data-id]').forEach(el=>el.classList.toggle('selected',Number(el.dataset.id)===id));updateSelected();}
function updateSelected(){
 const a=state.areas.find(x=>x.id===selected);
 $('selectedInfo').textContent=a?a.name+' · '+labels[a.status]+' · обновлено '+time(a.updatedAt):'Выберите территорию на карте, чтобы посмотреть её статус.';
 $('adminSelected').textContent=a?'Выбрано: '+a.name+' · '+labels[a.status]:'Территория не выбрана';
}
$('adminOpen').onclick=()=>{$('adminModal').classList.remove('hidden');$('loginBox').classList.toggle('hidden',!!token);$('adminBox').classList.toggle('hidden',!token);};
$('closeModal').onclick=()=>$('adminModal').classList.add('hidden');
$('adminModal').addEventListener('click',e=>{if(e.target===$('adminModal'))$('adminModal').classList.add('hidden');});
$('login').onclick=async()=>{try{const r=await request('/api/login',{method:'POST',body:JSON.stringify({password:$('password').value})});token=r.token;localStorage.setItem('snmap-admin',token);$('loginBox').classList.add('hidden');$('adminBox').classList.remove('hidden');$('loginError').textContent='';}catch(e){$('loginError').textContent=e.message;}};
document.querySelectorAll('[data-status]').forEach(b=>b.onclick=async()=>{
 if(!selected){$('adminHint').textContent='Сначала выберите территорию на карте.';return;}
 try{await request('/api/areas/'+selected,{method:'POST',body:JSON.stringify({status:b.dataset.status})});$('adminHint').textContent='Статус сохранён на сервере и отправлен всем подключённым гостям.';}
 catch(e){$('adminHint').textContent=e.message;}
});
$('sendMessage').onclick=async()=>{try{await request('/api/messages',{method:'POST',body:JSON.stringify({text:$('messageInput').value})});$('messageInput').value='';$('adminHint').textContent='Сообщение опубликовано.';}catch(e){$('adminHint').textContent=e.message;}};
$('logout').onclick=()=>{token='';localStorage.removeItem('snmap-admin');$('adminBox').classList.add('hidden');$('loginBox').classList.remove('hidden');};
function download(url,name){fetch(url,{headers:{Authorization:'Bearer '+token}}).then(r=>{if(!r.ok)throw new Error('Не удалось экспортировать');return r.blob();}).then(b=>{const a=document.createElement('a');a.href=URL.createObjectURL(b);a.download=name;a.click();URL.revokeObjectURL(a.href);}).catch(e=>$('adminHint').textContent=e.message);}
$('exportJson').onclick=()=>download('/api/export.json','sn-map.json');$('exportCsv').onclick=()=>download('/api/export.csv','sn-map.csv');
request('/api/state').then(render).catch(e=>{$('connection').textContent=e.message;$('map').innerHTML='<div class="map-loading">Нет соединения с сервером.</div>';});
