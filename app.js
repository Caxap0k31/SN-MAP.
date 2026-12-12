'use strict';
const $=id=>document.getElementById(id);
const labels={green:'Спокойно',yellow:'Внимание',red:'Тревога · шутка'};
let state={areas:[],messages:[],history:[]},token=localStorage.getItem('ja-admin')||'',selected=null;
const socket=io();
socket.on('connect',()=>{$('connection').textContent='соединение активно';});
socket.on('disconnect',()=>{$('connection').textContent='переподключение…';});
socket.on('state',s=>render(s));
async function request(url,options={}) {
 const headers=Object.assign({'Content-Type':'application/json'},options.headers||{});
 if(token)headers.Authorization='Bearer '+token;
 const res=await fetch(url,Object.assign({},options,{headers}));
 const data=await res.json().catch(()=>({}));
 if(!res.ok)throw new Error(data.error||'Ошибка запроса');
 return data;
}
function render(s) {
 state=s; const counts={green:0,yellow:0,red:0};
 s.areas.forEach(a=>counts[a.status]=(counts[a.status]||0)+1);
 $('greenCount').textContent=counts.green||0;$('yellowCount').textContent=counts.yellow||0;$('redCount').textContent=counts.red||0;$('totalCount').textContent=s.areas.length;
 $('lastUpdate').textContent=new Date().toLocaleTimeString('ru-RU',{hour:'2-digit',minute:'2-digit',second:'2-digit'});
 $('map').innerHTML=s.areas.map(a=>'<button class="area-tile '+a.status+(selected===a.id?' selected':'')+'" data-id="'+a.id+'"><span>'+String(a.id).padStart(2,'0')+'</span><b>'+escapeHtml(a.name)+'</b><small>'+labels[a.status]+'</small></button>').join('');
 $('areaList').innerHTML=s.areas.map(a=>'<button class="area-row '+(selected===a.id?'selected':'')+'" data-id="'+a.id+'"><span class="signal '+a.status+'"></span><b>'+escapeHtml(a.name)+'</b><small>'+labels[a.status]+'</small></button>').join('');
 $('messages').innerHTML=s.messages.length?s.messages.map(m=>'<article class="message"><small>'+time(m.at)+'</small><p>'+escapeHtml(m.text)+'</p></article>').join(''):'<div class="empty">Пока тихо. Даже чайник не шумит.</div>';
 $('messageCount').textContent=s.messages.length;
 $('history').innerHTML=s.history.length?s.history.slice(0,8).map(h=>'<article class="event"><small>'+time(h.at)+'</small><p>'+escapeHtml(h.text)+'</p></article>').join(''):'<div class="empty">Ожидаем события…</div>';
 document.querySelectorAll('[data-id]').forEach(el=>el.addEventListener('click',()=>choose(Number(el.dataset.id))));
}
function escapeHtml(v){return String(v).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}
function time(v){return new Date(v).toLocaleString('ru-RU',{day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'});}
function choose(id){selected=id;const a=state.areas.find(x=>x.id===id);$('adminHint').textContent=a?'Выбрано: '+a.name+' · текущий статус: '+labels[a.status]:'Локация не найдена';render(state);}
$('adminOpen').onclick=()=>{$('adminModal').classList.remove('hidden');$('loginBox').classList.toggle('hidden',!!token);$('adminBox').classList.toggle('hidden',!token);};
$('closeModal').onclick=()=>$('adminModal').classList.add('hidden');
$('adminModal').addEventListener('click',e=>{if(e.target===$('adminModal'))$('adminModal').classList.add('hidden');});
$('login').onclick=async()=>{try{const r=await request('/api/login',{method:'POST',body:JSON.stringify({password:$('password').value})});token=r.token;localStorage.setItem('ja-admin',token);$('loginBox').classList.add('hidden');$('adminBox').classList.remove('hidden');$('loginError').textContent='';}catch(e){$('loginError').textContent=e.message;}};
document.querySelectorAll('[data-status]').forEach(b=>b.onclick=async()=>{if(!selected){$('adminHint').textContent='Сначала выбери локацию на карте или в списке.';return;}try{await request('/api/areas/'+selected,{method:'POST',body:JSON.stringify({status:b.dataset.status})});$('adminHint').textContent='Сохранено: '+state.areas.find(a=>a.id===selected).name+' — '+labels[b.dataset.status];}catch(e){$('adminHint').textContent=e.message;}});
$('sendMessage').onclick=async()=>{try{await request('/api/messages',{method:'POST',body:JSON.stringify({text:$('messageInput').value})});$('messageInput').value='';$('adminHint').textContent='Сообщение опубликовано у всех гостей.';}catch(e){$('adminHint').textContent=e.message;}};
$('logout').onclick=()=>{token='';localStorage.removeItem('ja-admin');$('adminBox').classList.add('hidden');$('loginBox').classList.remove('hidden');};
function download(url,name){fetch(url,{headers:{Authorization:'Bearer '+token}}).then(r=>{if(!r.ok)throw new Error('Не удалось экспортировать');return r.blob();}).then(b=>{const a=document.createElement('a');a.href=URL.createObjectURL(b);a.download=name;a.click();URL.revokeObjectURL(a.href);}).catch(e=>$('adminHint').textContent=e.message);}
$('exportJson').onclick=()=>download('/api/export.json','joke-alert.json');$('exportCsv').onclick=()=>download('/api/export.csv','joke-alert.csv');
request('/api/state').then(render).catch(e=>{$('connection').textContent=e.message;});
