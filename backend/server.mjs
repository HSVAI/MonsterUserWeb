import http from 'node:http';
import {DatabaseSync} from 'node:sqlite';
import {randomBytes,createHash} from 'node:crypto';
import {mkdirSync,readFileSync,statSync} from 'node:fs';
import {resolve,extname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {RunnerModel} from '../site/runner-model-boss7.js';
import {RunnerModel as Rules6RunnerModel} from '../site/runner-model-boss6.js';
import {RunnerModel as Rules5RunnerModel} from '../site/runner-model-boss5.js';
import {RunnerModel as Rules4RunnerModel} from '../site/runner-model-boss4.js';
import {RunnerModel as Rules3RunnerModel} from '../site/runner-model-boss3.js';
import {RunnerModel as LegacyRunnerModel} from './rules-v1.mjs';
import {RunnerModel as Rules2RunnerModel} from './rules-v2.mjs';
const ROOT=resolve(fileURLToPath(new URL('../site',import.meta.url))),DATA=process.env.DATA_DIR||fileURLToPath(new URL('./data',import.meta.url));mkdirSync(DATA,{recursive:true});
const db=new DatabaseSync(resolve(DATA,'ranking.sqlite'));db.exec('PRAGMA journal_mode=WAL; CREATE TABLE IF NOT EXISTS runs(token TEXT PRIMARY KEY,seed INTEGER,player TEXT,started INTEGER,used INTEGER DEFAULT 0); CREATE TABLE IF NOT EXISTS scores(player TEXT PRIMARY KEY,nickname TEXT,distance INTEGER,wolves INTEGER,mice INTEGER,updated INTEGER);');
if(!db.prepare('PRAGMA table_info(runs)').all().some(c=>c.name==='rules'))db.exec("ALTER TABLE runs ADD COLUMN rules TEXT NOT NULL DEFAULT '1'");
db.exec('CREATE TABLE IF NOT EXISTS scores_v3(player TEXT PRIMARY KEY,nickname TEXT,distance INTEGER,wolves INTEGER,mice INTEGER,updated INTEGER)');
db.exec('CREATE TABLE IF NOT EXISTS scores_v4(player TEXT PRIMARY KEY,nickname TEXT,distance INTEGER,wolves INTEGER,mice INTEGER,updated INTEGER)');
db.exec('CREATE TABLE IF NOT EXISTS scores_v5(player TEXT PRIMARY KEY,nickname TEXT,distance INTEGER,wolves INTEGER,mice INTEGER,updated INTEGER)');
db.exec('CREATE TABLE IF NOT EXISTS scores_v6(player TEXT PRIMARY KEY,nickname TEXT,distance INTEGER,wolves INTEGER,mice INTEGER,updated INTEGER)');
db.exec('CREATE TABLE IF NOT EXISTS scores_v7(player TEXT PRIMARY KEY,nickname TEXT,distance INTEGER,wolves INTEGER,mice INTEGER,updated INTEGER)');
const allowed=new Set(['https://hsvai.github.io','http://127.0.0.1:8792','http://localhost:8792','https://zine3dranking.duckdns.org']);
if(process.env.NODE_ENV!=='production'){const previewPort=process.env.PORT||8792;allowed.add('http://127.0.0.1:'+previewPort);allowed.add('http://localhost:'+previewPort);}
const hash=s=>createHash('sha256').update(s).digest('hex'),token=()=>randomBytes(24).toString('hex');
const rate=new Map();const sweep=setInterval(()=>{const cutoff=Date.now()-120000;for(const [key,value] of rate)if(value.at<cutoff)rate.delete(key);},120000);sweep.unref();function limited(req){let key=req.socket.remoteAddress+'|'+(req.headers['x-real-ip']||'');let now=Date.now(),r=rate.get(key)||{at:now,n:0};if(now-r.at>60000)r={at:now,n:0};r.n++;rate.set(key,r);return r.n>80;}
function json(res,status,data){res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'});res.end(JSON.stringify(data));}
async function body(req){let bytes=0,data='';for await(const c of req){bytes+=c.length;if(bytes>400000)throw Error('기록이 너무 커요.');data+=c;}return JSON.parse(data||'{}');}
function simulate(seed,frames,actions,rules='7'){if(!Number.isInteger(frames)||frames<1||frames>108000||!Array.isArray(actions)||actions.length>20000)throw Error('플레이 기록 형식이 올바르지 않아요.');let prev=-1,count=0,frame=-1;for(let a of actions){if(!Array.isArray(a)||a.length!==2||!Number.isInteger(a[0])||a[0]<prev||a[0]>=frames||!['left','right','jump','slide'].includes(a[1]))throw Error('입력 기록이 올바르지 않아요.');if(a[0]===frame){if(++count>4)throw Error('입력 빈도가 너무 높아요.');}else{frame=a[0];count=1;}prev=a[0];}
 const Model={'1':LegacyRunnerModel,'2':Rules2RunnerModel,'3':Rules3RunnerModel,'4':Rules4RunnerModel,'5':Rules5RunnerModel,'6':Rules6RunnerModel,'7':RunnerModel}[rules];if(!Model)throw Error('게임 규칙을 확인해 주세요.');const m=new Model();m.reset(seed);m.start();let at=0;
 for(let f=0;f<frames;f++){while(at<actions.length&&actions[at][0]===f){let a=actions[at++][1];if(a==='left')m.move(-1);if(a==='right')m.move(1);if(a==='jump')m.jump();if(a==='slide')m.slide();}m.tick(1/60);if(m.gameOver&&f!==frames-1)throw Error('플레이 종료 시점이 일치하지 않아요.');}if(!m.gameOver)throw Error('종료된 플레이만 등록할 수 있어요.');return m;}
export const server=http.createServer(async(req,res)=>{res.setHeader('X-Content-Type-Options','nosniff');const origin=req.headers.origin;if(origin&&allowed.has(origin)){res.setHeader('Access-Control-Allow-Origin',origin);res.setHeader('Vary','Origin');res.setHeader('Access-Control-Allow-Methods','GET, POST, OPTIONS');res.setHeader('Access-Control-Allow-Headers','Content-Type');}
 const url=new URL(req.url,'http://localhost');let path=url.pathname;
 if(req.method==='OPTIONS'){res.writeHead(origin&&allowed.has(origin)?204:403);return res.end();}
 try{
 if(path==='/monster-run-api/health')return json(res,200,{ok:true,game:'monster-run',rules:'7'});
 if(path==='/monster-run-api/leaderboard'&&req.method==='GET'){const boardRule=url.searchParams.get('rules');
  if(boardRule===null){
   // Unified board (the one current clients show): merge every scores
   // table, keeping each player's best row, so records carry across
   // rules updates instead of resetting when a new board starts.
   const tables=db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name LIKE 'scores%'").all().map(r=>r.name);
   const bestByPlayer=new Map();
   for(const t of tables)for(const row of db.prepare('SELECT player,nickname,distance,wolves,mice,updated FROM '+t).all()){
    const cur=bestByPlayer.get(row.player);
    if(!cur||row.distance>cur.distance||(row.distance===cur.distance&&(row.wolves>cur.wolves||(row.wolves===cur.wolves&&row.updated<cur.updated))))bestByPlayer.set(row.player,row);
   }
   const entries=[...bestByPlayer.values()].sort((a,b)=>b.distance-a.distance||b.wolves-a.wolves||a.updated-b.updated).slice(0,20).map(({nickname,distance,wolves,mice})=>({nickname,distance,wolves,mice}));
   return json(res,200,{entries});
  }
  if(!['1','2','3','4','5','6','7'].includes(boardRule))throw Error('게임 규칙을 확인해 주세요.');const table=boardRule==='7'?'scores_v7':boardRule==='6'?'scores_v6':boardRule==='5'?'scores_v5':boardRule==='4'?'scores_v4':boardRule==='3'?'scores_v3':'scores';const entries=db.prepare('SELECT nickname,distance,wolves,mice FROM '+table+' ORDER BY distance DESC,wolves DESC,updated ASC LIMIT 20').all();return json(res,200,{entries});}
 if(path.startsWith('/monster-run-api/')&&req.method==='POST'){
  if(!origin||!allowed.has(origin))return json(res,403,{error:'허용되지 않은 접속이에요.'});
  if(limited(req))return json(res,429,{error:'잠시 후 다시 시도해 주세요.'});const b=await body(req);
  if(path==='/monster-run-api/runs'){const rules=b.rules??'1';if(!['1','2','3','4','5','6','7'].includes(rules))throw Error('게임을 새로고침해 주세요.');let playerToken=typeof b.playerToken==='string'&&/^[a-f0-9]{48}$/.test(b.playerToken)?b.playerToken:token();const runToken=token(),seed=randomBytes(4).readUInt32LE();db.prepare('INSERT INTO runs(token,seed,player,started,rules) VALUES(?,?,?,?,?)').run(hash(runToken),seed,hash(playerToken),Date.now(),rules);db.prepare('DELETE FROM runs WHERE started<?').run(Date.now()-7200000);return json(res,201,{runToken,seed,playerToken,rules});}
  if(path==='/monster-run-api/scores'){if(typeof b.runToken!=='string')throw Error('플레이 인증이 없어요.');const run=db.prepare('SELECT * FROM runs WHERE token=?').get(hash(b.runToken));if(!run||run.used||Date.now()-run.started>7200000)throw Error('이미 등록했거나 만료된 플레이예요.');let nickname=String(b.nickname||'').trim().normalize('NFKC');if(nickname.length<1||nickname.length>16||!/^[-\p{L}\p{N}_ ]+$/u.test(nickname))throw Error('이름은 글자·숫자·공백 1~16자로 적어 주세요.');const m=simulate(run.seed,b.frames,b.actions,run.rules);if(m.elapsed*1000>(Date.now()-run.started)*1.15+2000)throw Error('실제 플레이 시간과 기록이 일치하지 않아요.');const scoreTable=run.rules==='7'?'scores_v7':run.rules==='6'?'scores_v6':run.rules==='5'?'scores_v5':run.rules==='4'?'scores_v4':run.rules==='3'?'scores_v3':'scores';let distance=Math.floor(m.distance),old=db.prepare('SELECT * FROM '+scoreTable+' WHERE player=?').get(run.player),improved=!old||distance>old.distance||(distance===old.distance&&m.wolves>old.wolves);
   db.exec('BEGIN IMMEDIATE');try{db.prepare('UPDATE runs SET used=1 WHERE token=?').run(hash(b.runToken));if(improved)db.prepare('INSERT INTO '+scoreTable+'(player,nickname,distance,wolves,mice,updated) VALUES(?,?,?,?,?,?) ON CONFLICT(player) DO UPDATE SET nickname=excluded.nickname,distance=excluded.distance,wolves=excluded.wolves,mice=excluded.mice,updated=excluded.updated').run(run.player,nickname,distance,m.wolves,m.mice,Date.now());db.exec('COMMIT');}catch(e){db.exec('ROLLBACK');throw e;}return json(res,200,{ok:true,improved,distance,wolves:m.wolves});}
  return json(res,404,{error:'경로를 찾지 못했어요.'});
 }
 // Local preview only; public website is served by GitHub Pages.
 if(req.method==='GET'&&!path.startsWith('/monster-run-api')){let name=resolve(ROOT,'.'+decodeURIComponent(path==='/'?'/index.html':path));if(!name.startsWith(ROOT+'/'))return json(res,403,{error:'Forbidden'});try{if(statSync(name).isDirectory())name=resolve(name,'index.html');let mime={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.svg':'image/svg+xml','.png':'image/png','.wasm':'application/wasm','.json':'application/json','.data':'application/octet-stream','.jpg':'image/jpeg'}[extname(name)]||'application/octet-stream';res.writeHead(200,{'Content-Type':mime,'Cache-Control':'no-cache'});res.end(readFileSync(name));return;}catch{}}
 return json(res,404,{error:'찾을 수 없어요.'});
 }catch(e){return json(res,400,{error:e instanceof SyntaxError?'요청을 읽지 못했어요.':e.message||'기록을 처리하지 못했어요.'});}
});
server.requestTimeout=15000;server.headersTimeout=20000;
if(process.env.NODE_ENV!=='test')server.listen(Number(process.env.PORT||8792),'127.0.0.1',()=>console.log('Monster Run listening on loopback port '+(process.env.PORT||8792)));
export {simulate};
