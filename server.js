'use strict';
const express = require('express');
const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { Server } = require('socket.io');

const app = express();
const server = http.createServer(app);
const io = new Server(server);
const PORT = Number(process.env.PORT || 3000);
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || 'change-this-password';
const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, 'data');
const DATA_FILE = path.join(DATA_DIR, 'state.json');
const NAMES = ['Губкин','Старый Оскол','Ивня','Прохоровка','Чернянка','Красное','Ракитное','Строитель','Короча','Новый Оскол','Бирюч','Алексеевка','Грайворон','Белгородский район','Шебекино','Волоконовка','Валуйки','Вейделевка','Ровеньки'];
const valid = new Set(['green','yellow','red']);
const sessions = new Map();
const loginAttempts = new Map();
const SESSION_TTL = 12 * 60 * 60 * 1000;

app.disable('x-powered-by');
app.set('trust proxy', 1);
app.use(express.json({limit:'32kb'}));
app.get('/operator',(_req,res)=>res.sendFile(path.join(__dirname,'index.html')));
app.use(express.static(__dirname));

function initialState() {
  return {areas:NAMES.map((name,i)=>({id:i+1,name,status:'green',updatedAt:new Date().toISOString()})),messages:[],history:[]};
}
function loadState() {
  try { return JSON.parse(fs.readFileSync(DATA_FILE,'utf8')); }
  catch (_) { return initialState(); }
}
let state = loadState();
function saveState() {
  fs.mkdirSync(DATA_DIR,{recursive:true});
  fs.writeFileSync(DATA_FILE,JSON.stringify(state,null,2));
}
function log(type,text,area) {
  state.history.unshift({id:crypto.randomUUID(),type,text,area:area||null,at:new Date().toISOString()});
  state.history = state.history.slice(0,250);
}
function admin(req,res,next) {
  const token = String(req.headers.authorization||'').replace(/^Bearer\s+/i,'');
  const expiresAt=sessions.get(token);
  if (!expiresAt || expiresAt<Date.now()) { sessions.delete(token); return res.status(401).json({error:'Сессия истекла. Войдите снова.'}); }
  next();
}
app.get('/api/health',(_req,res)=>res.json({ok:true,service:'JOKE ALERT'}));
app.get('/api/state',(_req,res)=>{res.set('Cache-Control','no-store');res.json(state);});
app.get('/api/session',admin,(_req,res)=>res.json({ok:true}));
app.post('/api/login',(req,res)=>{
  const ip=req.ip||req.socket.remoteAddress||'unknown';
  const attempt=loginAttempts.get(ip)||{count:0,until:0};
  if(attempt.until>Date.now() && attempt.count>=5)return res.status(429).json({error:'Слишком много попыток. Подождите минуту и попробуйте снова.'});
  const password = String((req.body||{}).password||'');
  const a=Buffer.from(password),b=Buffer.from(ADMIN_PASSWORD);
  const ok=a.length===b.length && crypto.timingSafeEqual(a,b);
  if(!ok){attempt.count++;if(attempt.count>=5)attempt.until=Date.now()+60*1000;loginAttempts.set(ip,attempt);return res.status(401).json({error:'Неверный пароль'});}
  loginAttempts.delete(ip);
  const token=crypto.randomBytes(32).toString('hex');
  sessions.set(token,Date.now()+SESSION_TTL);
  res.json({token});
});
app.post('/api/areas/:id',admin,(req,res)=>{
  const area=state.areas.find(x=>x.id===Number(req.params.id));
  const status=(req.body||{}).status;
  if(!area)return res.status(404).json({error:'Локация не найдена'});
  if(!valid.has(status))return res.status(400).json({error:'Некорректный статус'});
  area.status=status; area.updatedAt=new Date().toISOString();
  log('status','Статус изменён: '+area.name+' — '+status,area.name);
  saveState(); io.emit('state',state); res.json({ok:true,state});
});
app.post('/api/messages',admin,(req,res)=>{
  const text=String((req.body||{}).text||'').trim().slice(0,240);
  if(!text)return res.status(400).json({error:'Введите текст сообщения'});
  state.messages.unshift({id:crypto.randomUUID(),text,at:new Date().toISOString()});
  state.messages=state.messages.slice(0,100);
  log('message',text,null); saveState(); io.emit('state',state);
  res.json({ok:true,state});
});
app.get('/api/export.json',admin,(_req,res)=>res.json(state));
app.get('/api/export.csv',admin,(_req,res)=>{
  const rows=['id,name,status,updatedAt'].concat(state.areas.map(a=>[a.id,'"'+a.name.replace(/"/g,'""')+'"',a.status,a.updatedAt].join(',')));
  res.type('text/csv; charset=utf-8').send('\uFEFF'+rows.join('\n'));
});
io.on('connection',socket=>socket.emit('state',state));
server.listen(PORT,'0.0.0.0',()=>console.log('JOKE ALERT listening on '+PORT));
