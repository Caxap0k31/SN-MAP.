'use strict';
const names=['Кофейный округ','Округ Прокрастинации','Пельменный край','Сонный район','Диванный округ','Республика Понедельника','Зона Низкого Заряда','Район Потерянных Ключей','Носочный край','Батарейная область','Округ Очередей','Земли Долгожданных Выходных'];
const defaults=names.map((name,i)=>({name,status:i<4?'normal':i<8?'watch':'danger'}));
const key='snmap-fun-v1';
let state;try{state=JSON.parse(localStorage.getItem(key))}catch{}
if(!state||!Array.isArray(state.regions)||state.regions.length!==12)state={regions:defaults,events:[
{id:'seed1',region:names[1],status:'watch',title:'Обнаружена критическая прокрастинация',message:'Дедлайн уже виден на горизонте. Рекомендуется закрыть лишние вкладки и сделать хотя бы один пункт.',at:new Date(Date.now()-3600000).toISOString()},
{id:'seed2',region:names[2],status:'danger',title:'Пельменный резерв на исходе',message:'Последняя пачка обнаружена в морозилке. Ситуация требует немедленного кипячения воды.',at:new Date(Date.now()-7200000).toISOString()},
{id:'seed3',region:names[10],status:'normal',title:'Очередь рассосалась сама собой',message:'Можно спокойно пройти к кассе. Повторяем: можно спокойно пройти к кассе.',at:new Date(Date.now()-10800000).toISOString()}
]};
const $=id=>document.getElementById(id);
const labels={normal:'Всё спокойно',watch:'Пора насторожиться',danger:'Локальная катастрофа'};
const colors={normal:'#31b968',watch:'#d6ae19',danger:'#d74747'};
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let selected=null,zoom=1;
function save(){localStorage.setItem(key,JSON.stringify(state));render()}
function time(v){return new Date(v).toLocaleString('ru-RU',{dateStyle:'short',timeStyle:'short'})}
function toast(msg){let el=$('toast');if(!el){el=document.createElement('div');el.id='toast';el.style.cssText='position:fixed;z-index:3000;left:50%;bottom:24px;transform:translateX(-50%);background:#172a36;border:1px solid #3c5b68;color:#eff8f5;padding:11px 16px;border-radius:9px;box-shadow:0 8px 30px #0009;font-size:12px;max-width:90vw;text-align:center';document.body.append(el)}el.textContent=msg;el.style.display='block';clearTimeout(window.__toastTimer);window.__toastTimer=setTimeout(()=>el.style.display='none',2400)}
function eventCard(e){return '<article class="event"><span class="pill '+e.status+'">'+labels[e.status]+'</span><b>'+esc(e.title)+'</b><p>'+esc(e.region)+' · '+esc(e.message)+'</p><small>'+time(e.at)+' · шуточное событие</small></article>'}
function render(){
 const count=s=>state.regions.filter(r=>r.status===s).length;
 $('count-normal').textContent=count('normal');$('count-watch').textContent=count('watch');$('count-danger').textContent=count('danger');$('total-count').textContent=state.regions.length;
 $('a-total').textContent=state.regions.length;$('a-events').textContent=state.events.length;
 const busiest=state.events.reduce((a,e)=>(a[e.region]=(a[e.region]||0)+1,a),{});const top=Object.entries(busiest).sort((a,b)=>b[1]-a[1])[0];$('a-busy').textContent=top?top[0]:'—';
 document.querySelectorAll('.region').forEach(p=>{const i=+p.dataset.id,r=state.regions[i];p.style.fill=colors[r.status];p.classList.toggle('selected',selected===i);p.style.opacity=$('layer').value==='all'||$('layer').value===r.status?1:.14});
 const search=$('search').value.toLowerCase();$('region-list').innerHTML=state.regions.map((r,i)=>({r,i})).filter(x=>x.r.name.toLowerCase().includes(search)).map(({r,i})=>'<div class="region-row"><span title="'+esc(r.name)+'" onclick="window.pickRegion('+i+')" style="cursor:pointer">'+esc(r.name)+'</span><select data-region="'+i+'" aria-label="Статус '+esc(r.name)+'"><option value="normal" '+(r.status==='normal'?'selected':'')+'>🟢 Спокойно</option><option value="watch" '+(r.status==='watch'?'selected':'')+'>🟡 Внимание</option><option value="danger" '+(r.status==='danger'?'selected':'')+'>🔴 Катастрофа</option></select></div>').join('')||'<div class="empty">Районы не найдены</div>';
 const options=state.regions.map((r,i)=>'<option value="'+i+'">'+esc(r.name)+'</option>').join('');
 const old=$('map-select').value;$('map-select').innerHTML='<option value="all">Выбор района</option>'+options;$('map-select').value=old;
 $('event-region').innerHTML=options;
 const ev=state.events.slice().reverse();$('alerts-list').innerHTML=ev.map(eventCard).join('')||'<div class="empty">Оповещений пока нет.</div>';$('history-list').innerHTML=ev.map(eventCard).join('')||'<div class="empty">История пока пуста.</div>';
 $('analytics-list').innerHTML=['normal','watch','danger'].map(s=>'<div class="event"><b>'+labels[s]+'</b><p>'+count(s)+' из '+state.regions.length+' районов</p><div style="height:7px;border-radius:9px;background:#253440;overflow:hidden"><div style="height:100%;width:'+(count(s)/state.regions.length*100)+'%;background:'+colors[s]+'"></div></div></div>').join('');
}
function pickRegion(i){selected=i;const p=document.querySelector('.region[data-id="'+i+'"]');render();if('serviceWorker'in navigator&&location.protocol.startsWith('http'))window.addEventListener('load',()=>navigator.serviceWorker.register('./sw.js').catch(()=>{}));$('map-select').value=String(i);toast('Выбран район: '+state.regions[i].name)}
window.pickRegion=pickRegion;
function navigate(page){document.querySelectorAll('.section').forEach(s=>s.classList.toggle('active',s.id===page));document.querySelectorAll('[data-page]').forEach(b=>b.classList.toggle('active',b.dataset.page===page));window.scrollTo(0,0)}
document.querySelectorAll('[data-page]').forEach(b=>b.addEventListener('click',()=>navigate(b.dataset.page)));
document.querySelectorAll('[data-goto]').forEach(b=>b.addEventListener('click',()=>navigate(b.dataset.goto)));
document.querySelectorAll('.region').forEach(p=>p.addEventListener('click',()=>pickRegion(+p.dataset.id)));
$('region-list').addEventListener('change',e=>{const sel=e.target.closest('select[data-region]');if(!sel)return;const i=+sel.dataset.region;state.regions[i].status=sel.value;state.events.push({id:crypto.randomUUID?.()||String(Date.now()),region:state.regions[i].name,status:sel.value,title:'Режим района изменён',message:'Оператор обновил шуточный статус территории.',at:new Date().toISOString()});selected=i;save();toast('Шуточный режим обновлён')});
$('search').addEventListener('input',render);$('layer').addEventListener('change',render);
$('labels-toggle').addEventListener('change',e=>document.querySelectorAll('.region-label').forEach(t=>t.style.display=e.target.checked?'':'none'));
$('map-select').addEventListener('change',e=>{if(e.target.value==='all'){selected=null;render()}else pickRegion(+e.target.value)});
document.querySelectorAll('[data-quick]').forEach(b=>b.addEventListener('click',()=>{const targets=selected===null?state.regions:[state.regions[selected]];if(!confirm((selected===null?'Установить режим для всех районов?':'Изменить режим выбранного района?')+' Это только шуточная симуляция.'))return;targets.forEach(r=>{r.status=b.dataset.quick;state.events.push({id:crypto.randomUUID?.()||String(Date.now()+Math.random()),region:r.name,status:r.status,title:'Массовое изменение режима',message:'Шуточный режим установлен оператором.',at:new Date().toISOString()})});save();toast('Готово! Шуточные статусы обновлены')}));
$('event-form').addEventListener('submit',e=>{e.preventDefault();const i=+$('event-region').value,r=state.regions[i],status=$('event-status').value,title=$('event-title').value.trim();if(!r||!title)return;state.regions[i].status=status;state.events.push({id:crypto.randomUUID?.()||String(Date.now()),region:r.name,status,title,message:$('event-message').value.trim()||'Подробности происшествия уточняются. Просьба сохранять чувство юмора.',at:new Date().toISOString()});e.target.reset();save();navigate('alerts');toast('Шуточное оповещение опубликовано')});
$('export').addEventListener('click',()=>{const blob=new Blob([JSON.stringify({exportedAt:new Date().toISOString(),disclaimer:'Fictional joke alerts only',...state},null,2)],{type:'application/json'});const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download='sn-map-fun-export.json';a.click();URL.revokeObjectURL(a.href)});
$('reset-data').addEventListener('click',()=>{if(!confirm('Сбросить все локальные изменения и восстановить демонстрационные данные?'))return;localStorage.removeItem(key);location.reload()});
$('zoom-in').addEventListener('click',()=>{zoom=Math.min(1.5,zoom+.1);$('territory-map').style.transform='scale('+zoom+')'});
$('zoom-out').addEventListener('click',()=>{zoom=Math.max(.8,zoom-.1);$('territory-map').style.transform='scale('+zoom+')'});
$('reset-map').addEventListener('click',()=>{zoom=1;$('territory-map').style.transform='scale(1)';selected=null;render()});
render();