'use strict';
const $=id=>document.getElementById(id);
const NS='http://www.w3.org/2000/svg';
const COLORS={normal:'#35b85a',watch:'#d6a91c',danger:'#d9443f'};
const LABELS={normal:'Зелёный — всё спокойно',watch:'Жёлтый — интрига',danger:'Красный — полный абсурд'};
const NAMES=['Губкин','Старый Оскол','Ивня','Прохоровка','Чернянка','Красное','Ракитное','Строитель','Короча','Новый Оскол','Бирюч','Грайворон','Белгородский район','Шебекино','Волоконовка','Алексеевка','Валуйки','Вейделевка','Ровеньки'];
let state={regions:[],events:[],counts:{normal:0,watch:0,danger:0}};
let adminToken=sessionStorage.getItem('snmaps_admin')||'',selected=null,zoom=1,live=false;
const selectedBulk=new Set();
const auth=()=>adminToken?{'Authorization':'Bearer '+adminToken}:{};
async function api(url,opts={}){const headers={...auth(),...(opts.headers||{})};if(opts.body)headers['Content-Type']='application/json';const r=await fetch(url,{...opts,headers});let d={};try{d=await r.json()}catch{}if(!r.ok)throw Error(d.error||('HTTP '+r.status));return d}
function initialState(){const statuses=NAMES.map(()=>'normal');const regions=NAMES.map((name,i)=>({id:i+1,name,status:statuses[i],updated_at:new Date().toISOString()}));return {regions,events:[],counts:{normal:regions.filter(x=>x.status==='normal').length,watch:regions.filter(x=>x.status==='watch').length,danger:regions.filter(x=>x.status==='danger').length}}}
function esc(s){return String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))}
function toast(msg){let el=$('sn-toast');if(!el){el=document.createElement('div');el.id='sn-toast';el.style.cssText='position:fixed;z-index:5000;left:50%;bottom:22px;transform:translateX(-50%);background:#14232e;border:1px solid #49606e;color:#eff8f5;padding:10px 15px;border-radius:9px;box-shadow:0 8px 25px #0009;font-size:12px;max-width:90vw';document.body.append(el)}el.textContent=msg;el.hidden=false;clearTimeout(window.__snToast);window.__snToast=setTimeout(()=>el.hidden=true,2800)}
const CELLS=MAP_DISTRICTS;
function pathCenter(d){const v=(d.match(/-?\d+(?:\.\d+)?/g)||[]).map(Number);let area=0,cx=0,cy=0;for(let i=0,j=v.length-2;i<v.length;i+=2){const cross=v[j]*v[i+1]-v[i]*v[j+1];area+=cross;cx+=(v[j]+v[i])*cross;cy+=(v[j+1]+v[i+1])*cross;j=i;}return area?{x:cx/(3*area),y:cy/(3*area)}:{x:0,y:0};}
function renderMap(){
 const root=$('regions');if(!root)return;root.innerHTML='';
 const filter=$('layer')?.value||'all',showLabels=$('labels-toggle')?.checked!==false;
 for(const cell of CELLS){
  const region=state.regions.find(r=>r.name===cell.name);if(!region)continue;
  const g=document.createElementNS(NS,'g');g.setAttribute('class','map-region'+(selected===region.id?' selected':''));
  g.dataset.id=region.id;g.setAttribute('role','button');g.setAttribute('tabindex','0');g.setAttribute('aria-label',cell.name+', '+LABELS[region.status]);
  const poly=document.createElementNS(NS,'path');poly.setAttribute('class','region');poly.setAttribute('d',cell.d);poly.setAttribute('fill',COLORS[region.status]||'#65727c');poly.setAttribute('stroke',selected===region.id?'#ffffff':'#e8d37a');poly.setAttribute('stroke-width',selected===region.id?'4':'2.4');poly.setAttribute('stroke-linejoin','round');poly.style.opacity=filter==='all'||filter===region.status?'1':'.13';
  const title=document.createElementNS(NS,'title');title.textContent=cell.name+' — '+LABELS[region.status];poly.append(title);g.append(poly);
  const center=pathCenter(cell.d);const text=document.createElementNS(NS,'text');text.setAttribute('x',center.x);text.setAttribute('y',center.y);text.setAttribute('class','region-label');text.setAttribute('font-size',cell.name.length>16?'10':cell.name.length>11?'11':'13');text.textContent=cell.name;text.style.display=showLabels?'':'none';g.append(text);
  const choose=()=>pickRegion(region.id);g.addEventListener('click',choose);g.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();choose()}});root.append(g);
 }
}
function counts(){const c={normal:0,watch:0,danger:0};state.regions.forEach(r=>{if(c[r.status]!==undefined)c[r.status]++});state.counts=c;return c}
function render(){
 const c=counts();
 $('count-normal').textContent=c.normal;$('count-watch').textContent=c.watch;$('count-danger').textContent=c.danger;$('count-unknown').textContent=0;
 $('a-total').textContent=state.regions.length;$('a-normal').textContent=c.normal;$('a-watch').textContent=c.watch;$('a-danger').textContent=c.danger;
 $('total-count').textContent=state.regions.length;
 if($('selected-count'))$('selected-count').textContent=selectedBulk.size;
 renderMap();
 const q=($('search')?.value||'').trim().toLowerCase();
 $('region-list').innerHTML=state.regions.filter(r=>r.name.toLowerCase().includes(q)).map(r=>'<div class="region-row '+(adminToken?'admin-row':'')+'">'+(adminToken?'<input type="checkbox" data-bulk-id="'+r.id+'" aria-label="Выбрать '+esc(r.name)+'" '+(selectedBulk.has(Number(r.id))?'checked':'')+'><span title="'+esc(r.name)+'" data-pick="'+r.id+'">'+esc(r.name)+'</span><select data-region="'+r.id+'" aria-label="Статус '+esc(r.name)+'"><option value="normal" '+(r.status==='normal'?'selected':'')+'>🟢 Зелёный</option><option value="watch" '+(r.status==='watch'?'selected':'')+'>🟡 Жёлтый</option><option value="danger" '+(r.status==='danger'?'selected':'')+'>🔴 Красный</option></select>':'<span title="'+esc(r.name)+'" data-pick="'+r.id+'">'+esc(r.name)+'</span><small style="color:'+COLORS[r.status]+'">'+LABELS[r.status]+'</small>')+'</div>').join('')||'<div class="empty">Районы не найдены</div>';
 const options=state.regions.map(r=>'<option value="'+r.id+'">'+esc(r.name)+'</option>').join('');
 const old=$('map-select').value;$('map-select').innerHTML='<option value="all">Выбор района</option>'+options;if(state.regions.some(r=>String(r.id)===old))$('map-select').value=old;
 $('event-region').innerHTML=options;
 const events=state.events||[];
 $('alerts-list').innerHTML=events.map(eventCard).join('')||'<div class="empty">Пока нет шуточных оповещений.</div>';
 $('history-list').innerHTML=events.map(eventCard).join('')||'<div class="empty">История пока пуста.</div>';
 $('analytics-list').innerHTML=['normal','watch','danger'].map(s=>'<div class="event"><b>'+LABELS[s]+'</b><p>'+c[s]+' из '+state.regions.length+' районов</p><div style="height:7px;border-radius:8px;background:#253440;overflow:hidden"><div style="height:100%;width:'+(state.regions.length?c[s]/state.regions.length*100:0)+'%;background:'+COLORS[s]+'"></div></div></div>').join('');
 $('objects-list').innerHTML=state.regions.map(r=>'<article class="event"><b>'+esc(r.name)+'</b><p style="color:'+COLORS[r.status]+'">'+LABELS[r.status]+'</p></article>').join('');
 if(selected){const r=state.regions.find(x=>x.id===selected);if(r){$('detail-name').textContent=r.name;$('detail-status').textContent=LABELS[r.status];$('detail-status').style.color=COLORS[r.status];$('detail-code').textContent='Район №'+r.id;$('detail-time').textContent='Последнее обновление: '+new Date(r.updated_at||Date.now()).toLocaleString('ru-RU');$('detail-card').classList.add('open');$('detail-new-status').value=r.status;$('detail-comment').textContent='Шуточная отметка для демонстрации интерфейса.';$('detail-source').textContent='Источник: SN_Maps · демо';}}
}
function eventCard(e){return '<article class="event"><span class="pill '+esc(e.status)+'">'+esc(LABELS[e.status]||'Событие')+'</span><b>'+esc(e.title||'Шуточное оповещение')+'</b><p>'+esc(e.region_name||'')+' · '+esc(e.message||'')+'</p><small>'+new Date(e.created_at||Date.now()).toLocaleString('ru-RU')+'</small></article>'}
function pickRegion(id){selected=Number(id);const r=state.regions.find(x=>x.id===selected);if(!r)return;render();$('map-select').value=String(id);if(adminToken){$('region-list').querySelector('[data-region="'+id+'"]')?.focus()} }
async function loadState(){
 try{const fresh=await api('/api/state');state=fresh;live=true;$('connection-status').textContent='СЕРВЕР ОНЛАЙН';$('connection-status').style.borderColor='#287449';$('connection-status').style.background='#10291e';$('connection-status').style.color='#a8edc2';}
 catch(e){if(!state.regions.length)state=initialState();live=false;$('connection-status').textContent='ЛОКАЛЬНЫЙ ПРОСМОТР · БЕЗ СИНХРОНИЗАЦИИ';}
 render();
}
function setAdmin(on){
 if(!on)selectedBulk.clear();
 document.querySelectorAll('.admin-nav,.admin-only').forEach(el=>el.style.display=on?'':'none');
 $('admin-entry').textContent=on?'Выйти из панели':'Вход администратора';
 $('guest-hint').style.display=on?'none':'';
 render();
}
function navigate(id){if(id==='control'&&!adminToken)id='login';document.querySelectorAll('.section').forEach(s=>s.classList.toggle('active',s.id===id));document.querySelectorAll('[data-page]').forEach(b=>b.classList.toggle('active',b.dataset.page===id));window.scrollTo(0,0)}
async function changeRegion(id,status){
 if(!adminToken){toast('Изменять карту может только администратор');return}
 try{await api('/api/admin/regions/'+id,{method:'PUT',body:JSON.stringify({status})});await loadState();toast('Цвет района изменён и сохранён')}
 catch(e){toast(e.message)}
}
document.querySelectorAll('[data-page]').forEach(b=>b.addEventListener('click',()=>navigate(b.dataset.page)));
document.querySelectorAll('[data-goto]').forEach(b=>b.addEventListener('click',()=>navigate(b.dataset.goto)));
$('admin-entry').addEventListener('click',()=>{if(adminToken){adminToken='';sessionStorage.removeItem('snmaps_admin');setAdmin(false);navigate('dashboard');toast('Вы вышли из панели')}else navigate('login')});
$('login-form').addEventListener('submit',async e=>{e.preventDefault();$('login-error').textContent='';try{const r=await api('/api/admin/login',{method:'POST',body:JSON.stringify({username:$('login-user').value,password:$('login-pass').value})});adminToken=r.token;sessionStorage.setItem('snmaps_admin',adminToken);$('login-pass').value='';setAdmin(true);navigate('control');toast('Вход выполнен')}catch(err){$('login-error').textContent=err.message}});
$('region-list').addEventListener('click',e=>{const target=e.target.closest('[data-pick]');if(target)pickRegion(Number(target.dataset.pick))});
$('region-list').addEventListener('change',e=>{const cb=e.target.closest('input[data-bulk-id]');if(cb){const id=Number(cb.dataset.bulkId);if(cb.checked)selectedBulk.add(id);else selectedBulk.delete(id);if($('selected-count'))$('selected-count').textContent=selectedBulk.size;return}const s=e.target.closest('select[data-region]');if(s)changeRegion(s.dataset.region,s.value)});
$('select-all').addEventListener('click',()=>{state.regions.forEach(r=>selectedBulk.add(Number(r.id)));render()});
$('select-none').addEventListener('click',()=>{selectedBulk.clear();render()});
$('bulk-apply').addEventListener('click',async()=>{if(!adminToken)return toast('Только администратор');const ids=[...selectedBulk];if(!ids.length)return toast('Сначала отметьте районы флажками');try{await api('/api/admin/bulk',{method:'POST',body:JSON.stringify({status:$('bulk-status').value,ids})});selectedBulk.clear();await loadState();toast('Изменения выбранных районов сохранены')}catch(err){toast(err.message)}});
$('search').addEventListener('input',render);$('layer').addEventListener('change',renderMap);$('labels-toggle').addEventListener('change',renderMap);
$('map-select').addEventListener('change',e=>{if(e.target.value!=='all')pickRegion(Number(e.target.value));else{selected=null;$('detail-card').classList.remove('open');renderMap()}});
$('detail-close').addEventListener('click',()=>$('detail-card').classList.remove('open'));
$('detail-edit').addEventListener('click',()=>{if(!adminToken)return;navigate('control');$('event-region').value=String(selected||state.regions[0]?.id)});
$('save-detail-status').addEventListener('click',()=>{if(selected)changeRegion(selected,$('detail-new-status').value)});
$('detail-history').addEventListener('click',()=>navigate('history'));
document.querySelectorAll('[data-quick]').forEach(b=>b.addEventListener('click',async()=>{if(!adminToken)return toast('Только администратор');if(!confirm('Окрасить все районы в выбранный режим?'))return;try{await api('/api/admin/bulk',{method:'POST',body:JSON.stringify({status:b.dataset.quick})});await loadState();toast('Все районы обновлены')}catch(e){toast(e.message)}}));
$('event-form').addEventListener('submit',async e=>{e.preventDefault();if(!adminToken)return toast('Только администратор');try{await api('/api/admin/events',{method:'POST',body:JSON.stringify({regionId:Number($('event-region').value),status:$('event-status').value,title:$('event-title').value.trim()||'Шуточное оповещение',message:$('event-message').value.trim()||'Статус района изменён администратором.'})});e.target.reset();await loadState();navigate('alerts');toast('Запись опубликована')}catch(err){toast(err.message)}});
$('export').addEventListener('click',()=>{const blob=new Blob([JSON.stringify({exportedAt:new Date().toISOString(),...state},null,2)],{type:'application/json'});const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download='sn-maps-export.json';a.click();URL.revokeObjectURL(a.href)});
$('reset-data').addEventListener('click',()=>{adminToken='';sessionStorage.removeItem('snmaps_admin');setAdmin(false);navigate('dashboard')});
$('seed-demo').addEventListener('click',()=>{toast('Демо-статусы загружаются с сервера при его запуске')});
$('zoom-in').addEventListener('click',()=>{zoom=Math.min(1.45,zoom+.1);$('territory-map').style.transform='scale('+zoom+')'});
$('zoom-out').addEventListener('click',()=>{zoom=Math.max(.85,zoom-.1);$('territory-map').style.transform='scale('+zoom+')'});
$('reset-map').addEventListener('click',()=>{zoom=1;$('territory-map').style.transform='scale(1)';selected=null;$('detail-card').classList.remove('open');renderMap()});
async function init(){
 setAdmin(false);
 if(!state.regions.length)state=initialState();
 render();
 await loadState();
 if(adminToken){try{await api('/api/admin/me');setAdmin(true)}catch{adminToken='';sessionStorage.removeItem('snmaps_admin');setAdmin(false)}}
 const es=new EventSource('/api/stream');
 es.addEventListener('state',e=>{try{const d=JSON.parse(e.data);if(d.state){state=d.state;live=true;$('connection-status').textContent='СЕРВЕР ОНЛАЙН';render()}}catch{}});
 es.onerror=()=>{};
 setInterval(loadState,60000);
}
init();
if('serviceWorker'in navigator&&location.protocol.startsWith('http'))window.addEventListener('load',()=>navigator.serviceWorker.register('./sw.js').catch(()=>{}));
