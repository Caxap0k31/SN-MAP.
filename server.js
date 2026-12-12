'use strict';
const express = require('express');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const jwt = require('jsonwebtoken');
const { Pool } = require('pg');
const crypto = require('crypto');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3000;
const DATABASE_URL = process.env.DATABASE_URL;
const JWT_SECRET = process.env.JWT_SECRET;
const ADMIN_USERNAME = process.env.ADMIN_USERNAME || 'admin';
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD;

if (!DATABASE_URL || !JWT_SECRET || !ADMIN_PASSWORD) {
  console.error('Missing required environment variables: DATABASE_URL, JWT_SECRET, ADMIN_PASSWORD');
  process.exit(1);
}
const pool = new Pool({
  connectionString: DATABASE_URL,
  ssl: process.env.PGSSLMODE === 'disable' ? false : { rejectUnauthorized: false },
  max: 10,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 10000
});
app.disable('x-powered-by');
app.use(helmet({ contentSecurityPolicy: false }));
app.use(express.json({ limit: '32kb' }));
app.use(express.static(__dirname));

const REGIONS = [
  'Ивня','Прохоровка','Губкин','Старый Оскол','Чернянка','Красное',
  'Ракитное','Строитель','Короча','Новый Оскол','Бирюч','Алексеевка',
  'Грайворон','Белгородский район','Шебекино','Волоконовка','Валуйки','Вейделевка','Ровеньки'
];
const VALID = new Set(['normal','watch','danger']);
const clients = new Set();
const publicState = async () => {
  const [regions, events] = await Promise.all([
    pool.query('SELECT id,name,status,updated_at FROM regions ORDER BY sort_order'),
    pool.query('SELECT id,region_id,region_name,status,title,message,created_at FROM events ORDER BY created_at DESC LIMIT 100')
  ]);
  return {
    regions: regions.rows,
    events: events.rows,
    counts: {
      normal: regions.rows.filter(r=>r.status==='normal').length,
      watch: regions.rows.filter(r=>r.status==='watch').length,
      danger: regions.rows.filter(r=>r.status==='danger').length
    },
    serverTime: new Date().toISOString(),
    disclaimer: 'Вымышленная развлекательная симуляция. Не является официальным источником оповещений.'
  };
};
function broadcast(payload) {
  const data = 'event: state\ndata: ' + JSON.stringify(payload) + '\n\n';
  for (const res of clients) res.write(data);
}
function requireAdmin(req,res,next) {
  const token = (req.headers.authorization || '').replace(/^Bearer\s+/i,'');
  if (!token) return res.status(401).json({error:'Требуется вход администратора'});
  try { req.admin = jwt.verify(token, JWT_SECRET); next(); }
  catch { return res.status(401).json({error:'Сессия истекла. Войдите снова.'}); }
}
const loginLimiter = rateLimit({windowMs:15*60*1000,max:8,standardHeaders:true,legacyHeaders:false,message:{error:'Слишком много попыток. Попробуйте позже.'}});
app.get('/api/health', async (_req,res) => {
  try { await pool.query('SELECT 1'); res.json({ok:true,service:'SN_Maps',database:'connected'}); }
  catch { res.status(503).json({ok:false,database:'unavailable'}); }
});
app.get('/api/state', async (_req,res) => {
  try { res.set('Cache-Control','no-store'); res.json(await publicState()); }
  catch (e) { console.error(e); res.status(503).json({error:'Состояние карты временно недоступно'}); }
});
app.get('/api/stream', async (req,res) => {
  res.set({'Content-Type':'text/event-stream','Cache-Control':'no-cache, no-transform','Connection':'keep-alive','X-Accel-Buffering':'no'});
  res.flushHeaders?.();
  res.write('event: ready\ndata: {}\n\n');
  clients.add(res);
  const keepAlive=setInterval(()=>res.write(': ping\n\n'),25000);
  req.on('close',()=>{clearInterval(keepAlive);clients.delete(res);});
});
app.post('/api/admin/login',loginLimiter,async(req,res)=>{
  const {username,password}=req.body||{};
  if(typeof username!=='string'||typeof password!=='string'||username.length>80||password.length>200)
    return res.status(400).json({error:'Проверьте логин и пароль'});
  const a=Buffer.from(username),b=Buffer.from(ADMIN_USERNAME);
  const p=Buffer.from(password),q=Buffer.from(ADMIN_PASSWORD);
  const valid=a.length===b.length&&p.length===q.length&&crypto.timingSafeEqual(a,b)&&crypto.timingSafeEqual(p,q);
  if(!valid) return res.status(401).json({error:'Неверный логин или пароль'});
  const token=jwt.sign({role:'admin',username:ADMIN_USERNAME},JWT_SECRET,{expiresIn:'8h',issuer:'sn-maps'});
  res.json({token,expiresIn:28800,username:ADMIN_USERNAME});
});
app.get('/api/admin/me',requireAdmin,(req,res)=>res.json({authenticated:true,username:req.admin.username}));
app.put('/api/admin/regions/:id',requireAdmin,async(req,res)=>{
  const id=Number(req.params.id),{status}=req.body||{};
  if(!Number.isInteger(id)||id<1||!VALID.has(status)) return res.status(400).json({error:'Некорректный район или режим'});
  try{
    const q=await pool.query('UPDATE regions SET status=$1,updated_at=NOW() WHERE id=$2 RETURNING id,name,status,updated_at',[status,id]);
    if(!q.rowCount)return res.status(404).json({error:'Район не найден'});
    const event=await pool.query('INSERT INTO events(region_id,region_name,status,title,message) VALUES($1,$2,$3,$4,$5) RETURNING id,region_id,region_name,status,title,message,created_at',[id,q.rows[0].name,status,'Изменён шуточный режим района','Администратор обновил статус территории.']);
    const state=await publicState();broadcast({type:'state',state});
    res.json({region:q.rows[0],event:event.rows[0]});
  }catch(e){console.error(e);res.status(500).json({error:'Не удалось обновить район'});}
});
app.post('/api/admin/bulk',requireAdmin,async(req,res)=>{
 const {status,ids}=req.body||{};
 if(!VALID.has(status))return res.status(400).json({error:'Некорректный режим'});
 const hasIds=Array.isArray(ids);
 const selected=hasIds?[...new Set(ids.map(Number).filter(Number.isInteger))]:null;
 if(hasIds&&(!selected.length||selected.length!==ids.length||selected.some(id=>id<1||id>REGIONS.length)))
  return res.status(400).json({error:'Выберите один или несколько корректных районов'});
 const client=await pool.connect();
 try{
  await client.query('BEGIN');
  if(hasIds){
   await client.query('UPDATE regions SET status=$1,updated_at=NOW() WHERE id=ANY($2::int[])',[status,selected]);
   await client.query("INSERT INTO events(region_id,region_name,status,title,message) SELECT id,name,$1,'Массовое изменение выбранных зон','Администратор применил режим к выбранным зонам.' FROM regions WHERE id=ANY($2::int[])",[status,selected]);
  }else{
   await client.query('UPDATE regions SET status=$1,updated_at=NOW()',[status]);
   await client.query("INSERT INTO events(region_id,region_name,status,title,message) SELECT id,name,$1,'Массовое изменение всех зон','Администратор применил режим ко всем зонам.' FROM regions",[status]);
  }
  await client.query('COMMIT');
  const state=await publicState();broadcast({type:'state',state});res.json(state);
 }catch(e){await client.query('ROLLBACK');console.error(e);res.status(500).json({error:'Не удалось применить режим'});}finally{client.release();}
});
app.post('/api/admin/events',requireAdmin,async(req,res)=>{
 const {regionId,status,title,message}=req.body||{};
 if(!Number.isInteger(Number(regionId))||!VALID.has(status)||typeof title!=='string'||!title.trim()||title.length>100||typeof message!=='string'||message.length>600)
  return res.status(400).json({error:'Проверьте поля оповещения'});
 try{
  const region=await pool.query('SELECT id,name FROM regions WHERE id=$1',[Number(regionId)]);
  if(!region.rowCount)return res.status(404).json({error:'Район не найден'});
  await pool.query('UPDATE regions SET status=$1,updated_at=NOW() WHERE id=$2',[status,Number(regionId)]);
  const event=await pool.query('INSERT INTO events(region_id,region_name,status,title,message) VALUES($1,$2,$3,$4,$5) RETURNING id,region_id,region_name,status,title,message,created_at',[Number(regionId),region.rows[0].name,status,title.trim(),message.trim()]);
  const state=await publicState();broadcast({type:'state',state});res.status(201).json({event:event.rows[0],state});
 }catch(e){console.error(e);res.status(500).json({error:'Не удалось создать оповещение'});}
});
app.use('/api',( _req,res)=>res.status(404).json({error:'API endpoint not found'}));
async function start(){
 await pool.query(`CREATE TABLE IF NOT EXISTS regions(id SERIAL PRIMARY KEY,name TEXT NOT NULL UNIQUE,status TEXT NOT NULL DEFAULT 'normal' CHECK(status IN ('normal','watch','danger')),sort_order INTEGER NOT NULL,updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW())`);
 await pool.query(`CREATE TABLE IF NOT EXISTS events(id BIGSERIAL PRIMARY KEY,region_id INTEGER REFERENCES regions(id) ON DELETE SET NULL,region_name TEXT NOT NULL,status TEXT NOT NULL CHECK(status IN ('normal','watch','danger')),title VARCHAR(100) NOT NULL,message VARCHAR(600) NOT NULL DEFAULT '',created_at TIMESTAMPTZ NOT NULL DEFAULT NOW())`);
 const n=await pool.query('SELECT COUNT(*)::int AS n FROM regions');
 if(n.rows[0].n===0){for(let i=0;i<REGIONS.length;i++){const status='normal';await pool.query('INSERT INTO regions(name,status,sort_order) VALUES($1,$2,$3) ON CONFLICT(name) DO NOTHING',[REGIONS[i],status,i]);}}
 const server=app.listen(PORT,'0.0.0.0',()=>console.log('SN_Maps listening on '+PORT));
 const shutdown=()=>{server.close(()=>pool.end(()=>process.exit(0)));setTimeout(()=>process.exit(1),10000).unref();};
 process.on('SIGTERM',shutdown);process.on('SIGINT',shutdown);
}
start().catch(e=>{console.error('Startup failed',e);process.exit(1);});
