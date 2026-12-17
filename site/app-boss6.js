import {Soundscape} from './soundscape.js?v=moon2';
const $=id=>document.getElementById(id);
const storage={get(k,fallback=''){try{return localStorage.getItem('monster-'+k)||fallback;}catch{return fallback;}},set(k,v){try{localStorage.setItem('monster-'+k,v);}catch{}}};
const local=location.hostname==='127.0.0.1'||location.hostname==='localhost';
const API=local?'/monster-run-api':'https://zine3dranking.duckdns.org/monster-run-api';
const audio=new Soundscape();audio.setEffects(storage.get('effects','on')==='on');audio.setMusic(storage.get('music','on')==='on');
let game,loadingGame,lastResult,runToken,ranked=false,starting=false,feedbackUntil=0,launchId=0;
$('local-best').textContent=Number(storage.get('boss6-best','0')).toLocaleString()+' m';$('nickname').value=storage.get('nickname');
async function request(path,body){
  let res;try{res=await fetch(API+path,{method:body?'POST':'GET',headers:body?{'Content-Type':'application/json'}:undefined,body:body?JSON.stringify(body):undefined,signal:AbortSignal.timeout(8000)});}catch{throw Error('랭킹 서버 연결이 어려워요. 잠시 후 다시 시도해 주세요.');}
  const data=await res.json();if(!res.ok)throw Error(data.error||'서버에 연결하지 못했어요.');return data;
}
async function ranking(){
  const rows=$('ranking-rows');try{const d=await request('/leaderboard?rules=6');rows.replaceChildren();if(!d.entries.length){const td=rows.insertRow().insertCell();td.colSpan=4;td.textContent='아직 기록이 없어요. 솔바람 초원에서 첫 기록을 남겨보세요.';}
    for(const [i,e]of d.entries.entries()){const tr=rows.insertRow();[String(i+1).padStart(2,'0'),e.nickname,Number(e.distance).toLocaleString()+' m',e.wolves].forEach(v=>tr.insertCell().textContent=v);}
    // Earlier rules keep separate boards; show each board's champion so a
    // past record never looks erased when a new rules board starts empty.
    const legacy=[];
    for(const [label,path] of [['5','/leaderboard?rules=5'],['4','/leaderboard?rules=4'],['3','/leaderboard?rules=3'],['1·2','/leaderboard']]){
      try{const old=await request(path);if(old.entries?.length)legacy.push({label,e:old.entries[0]});}catch{}
    }
    if(legacy.length){
      const div=rows.insertRow();const td=div.insertCell();td.colSpan=4;td.textContent='이전 규칙 최고 기록 (기록은 그대로 남아 있어요)';
      for(const {label,e} of legacy){const tr=rows.insertRow();['역대',e.nickname,Number(e.distance).toLocaleString()+' m',`규칙${label} · 늑대 ${e.wolves}마리`].forEach(v=>tr.insertCell().textContent=v);}
    }
    $('ranking-note').textContent='추격 보스전 랭킹 · 거리순 · 동률은 늑대 격파 수순';
  }catch{rows.replaceChildren();const td=rows.insertRow().insertCell();td.colSpan=4;td.textContent='랭킹 연결이 잠시 어려워요. 새로고침으로 다시 시도해 주세요.';$('ranking-note').textContent='최고 기록은 이 브라우저에도 저장됩니다.';}
}
$('refresh-ranking').addEventListener('click',ranking);ranking();
const hints={Mouse:'↑ 점프로 쥐를 밟아 충전 +25% · 그냥 부딪히면 피해!',Hawk:'매가 두 레인으로 접근 · ↓ 슬라이드 또는 빈 레인',Human:'칼을 높이 들어 휘두릅니다 · ↓ 슬라이드 또는 레인 이동',Arrow:'화살! · ↑ 점프 / ↓ 슬라이드 / 레인 이동',Fox:'여우의 앞발 · 붉지 않은 레인으로 ← →'};
function rearText(m){const b=m.boss,hit=Array.isArray(b.attackLanes)&&b.attackLanes.length?b.attackLanes:[b.attackLane],safe=[0,1,2].find(l=>!hit.includes(l));return '뒤쪽 대각 돌진! 붉은 두 레인을 벗어나 '+['왼쪽','가운데','오른쪽'][safe]+' 레인으로 ← →';}
function bossHint(m){if(m.wolves>=1)return '';return{arrive:'거대 늑대 출현 · 격파해야 앞으로 진행해요',supply:m.charge===100?'충전 완료 · 늑대의 앞발을 주의하세요':'쥐를 밟아 충전 · 옆에서 지켜보는 늑대를 주의하세요',sideTell:m.boss.phaseTime<.65?'앞발을 높이 듭니다 · 먼저 가운데로 이동 ← →':'지금 ↓ 슬라이드! 가운데 레인 유지',sideAttack:'가운데 레인에서 ↓ 슬라이드!',dropBack:'늑대가 뒤로 돌아갑니다 · 대각 돌진 주의',rearTell:rearText(m),rearAttack:rearText(m),stagger:m.charge===100?'반격! 가운데에서 ↑ 충전 점프':'늑대의 빈틈 · 다음 쥐를 잡아 충전하세요',hit:'강한 일격 명중! 늑대가 아직 추격합니다',defeat:'늑대 격파! 다시 초원으로'}[m.boss.phase]||'';}
function update(m,e){
  $('distance').textContent=Math.floor(m.distance).toLocaleString();$('health').textContent='♥ '.repeat(m.health)+'♡ '.repeat(3-m.health);$('health').setAttribute('aria-label','남은 체력 '+m.health);
  $('charge-bar').style.width=m.charge+'%';$('charge-label').textContent=m.charge===100?'강한 일격 준비 완료!':'발길질 충전 '+m.charge+'%';$('mice').textContent=m.mice;$('xp').textContent=m.mice*10;$('wolves').textContent=m.wolves;
  $('boss-hud').hidden=!m.boss||m.gameOver;
  if(m.boss){const b=m.boss,text=bossHint(m);$('boss-health-fill').style.width=(b.hp/b.maxHp*100)+'%';$('boss-health').setAttribute('aria-valuenow',b.hp);$('boss-hp').textContent=b.hp+' / '+b.maxHp;if($('boss-phase').textContent!==text)$('boss-phase').textContent=text;}
  $('threat').hidden=!!m.boss||!m.running||!e||m.wolves>=1;if(e&&!m.boss){$('threat').textContent=hints[e.kind]||'';$('threat').classList.remove('boss');}
  if(performance.now()>feedbackUntil)$('feedback').textContent='';
}
function feedback(action,m){
  const text=action==='stomp'?'발길질! +25%':action==='hit'?'피격!':action==='dodge'?'회피!':action==='wolf-hit'?'강한 일격! 늑대 피격':action==='wolf'?(m.message==='Wolf down!'?'강한 일격! 늑대 격파':'패턴 회피!'):'';
  if(text){$('feedback').textContent=text;feedbackUntil=performance.now()+950;}
  if(action==='hit'){$('game-shell').classList.add('hit-flash');setTimeout(()=>$('game-shell').classList.remove('hit-flash'),350);}
}
function showPause(){if(!game?.started||game.model.gameOver)return;audio.pause();$('pause-overlay').hidden=false;$('touch-controls').hidden=true;}
function finish(result){
  audio.pause();lastResult=result;$('end-overlay').hidden=false;$('pause').hidden=true;$('touch-controls').hidden=true;$('end-distance').textContent=result.distance.toLocaleString();$('end-summary').textContent=`쥐 ${result.mice}마리 · ${result.mice*10} XP · 늑대 ${result.wolves}마리 격파`;
  $('score-form').hidden=!ranked;$('submit-score').disabled=false;$('score-status').textContent=ranked?'이번 기록을 온라인 랭킹에 남길 수 있어요.':'오프라인 연습 기록입니다. 온라인 연결 후 다시 달려 주세요.';
  const best=Math.max(Number(storage.get('boss6-best','0')),result.distance);storage.set('boss6-best',String(best));$('local-best').textContent=best.toLocaleString()+' m';
}
async function loadGame(){
  if(game)return game;if(!loadingGame){loadingGame=import('./game-view-boss6.js?v=boss6').then(({GameView})=>{
    game=new GameView($('game-canvas'),{onUpdate:update,onFeedback:feedback,onFinish:finish,onPause:showPause,onSound:kind=>{if(audio.active)audio.fx(kind);}});
    game.setVisible(!$('game-modal').hidden);$('game-canvas').tabIndex=0;$('start').disabled=false;$('start').textContent='달리기 시작 ↗';$('loading-text').textContent='쥐를 밟아 충전하고, 늑대의 금빛 빈틈에 강한 일격!';
    window.monsterRunState=()=>({rules:'6',...Object.fromEntries(['lane','health','charge','mice','wolves','distance','running','gameOver','jumpRemaining','slideRemaining','jumpGrace','slideGrace'].map(k=>[k,game.model[k]])),frames:game.steps,boss:game.model.boss?{...game.model.boss}:null,enemies:game.model.enemies.map(e=>({...e}))});
    window.monsterRunVisualState=()=>game.visualDiagnostics();return game;
  }).catch(error=>{console.error(error);$('loading-text').textContent='WebGL을 지원하는 최신 브라우저에서 다시 열어 주세요.';$('start').textContent='게임을 준비하지 못했어요';loadingGame=null;throw error;});}
  return loadingGame;
}
function soundButtons(){
  $('sound').textContent=audio.effects?'효과음 ON':'효과음 OFF';$('sound').setAttribute('aria-label',audio.effects?'효과음 끄기':'효과음 켜기');$('sound').setAttribute('aria-pressed',String(audio.effects));
  $('music').textContent=audio.music?'BGM ON':'BGM OFF';$('music').setAttribute('aria-label',audio.music?'배경음악 끄기':'배경음악 켜기');$('music').setAttribute('aria-pressed',String(audio.music));
}
soundButtons();
async function start(){
  if(starting)return;starting=true;const id=launchId;audio.unlock();$('start').disabled=true;$('restart').disabled=true;ranked=false;runToken=null;
  let seed=crypto.getRandomValues(new Uint32Array(1))[0],nextToken=null,nextRanked=false,nextPlayer=null;
  try{await loadGame();await game.ready;try{const r=await request('/runs',{playerToken:storage.get('player'),rules:'6'});if(r.rules==='6'){seed=r.seed;nextToken=r.runToken;nextRanked=true;nextPlayer=r.playerToken;}}catch{}
    if(id!==launchId||$('game-modal').hidden)return;runToken=nextToken;ranked=nextRanked;if(nextPlayer)storage.set('player',nextPlayer);
    $('start-overlay').hidden=true;$('end-overlay').hidden=true;$('pause-overlay').hidden=true;$('hud').hidden=false;$('pause').hidden=false;$('touch-controls').hidden=false;$('feedback').textContent='';
    game.setVisible(true);game.start(seed);audio.start();$('game-canvas').focus({preventScroll:true});
  }catch{/* The loading overlay explains WebGL startup failures. */}finally{if(id===launchId){starting=false;$('start').disabled=!game;$('restart').disabled=false;}}
}
async function openGame(){
  audio.unlock();$('game-modal').hidden=false;document.body.classList.add('modal-open');$('close-game').focus({preventScroll:true});
  if(game){game.setVisible(true);if(game.started&&!game.model.gameOver){showPause();return;}}
  await start();
}
function closeGame(){
  launchId++;starting=false;game?.pause();game?.setVisible(false);audio.pause();$('game-modal').hidden=true;document.body.classList.remove('modal-open');
  if(document.fullscreenElement)document.exitFullscreen().catch(()=>{});$('solbaram').focus({preventScroll:true});
}
$('solbaram').addEventListener('click',openGame);$('close-game').addEventListener('click',closeGame);$('pause-to-map').addEventListener('click',closeGame);$('end-to-map').addEventListener('click',closeGame);
$('start').addEventListener('click',start);$('restart').addEventListener('click',start);$('pause').addEventListener('click',()=>game?.pause());
$('resume').addEventListener('click',()=>{audio.unlock();$('pause-overlay').hidden=true;$('touch-controls').hidden=false;game?.resume();audio.start();$('game-canvas').focus({preventScroll:true});});
$('sound').addEventListener('click',()=>{audio.unlock();audio.setEffects(!audio.effects);storage.set('effects',audio.effects?'on':'off');soundButtons();});
$('music').addEventListener('click',()=>{audio.unlock();audio.setMusic(!audio.music);storage.set('music',audio.music?'on':'off');soundButtons();});
$('expand').addEventListener('click',async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else if($('game-shell').requestFullscreen)await $('game-shell').requestFullscreen();}catch{}});
for(const b of document.querySelectorAll('[data-action]'))b.addEventListener('pointerdown',e=>{e.preventDefault();game?.action(b.dataset.action);});
const keyActions={ArrowLeft:'left',ArrowRight:'right',ArrowUp:'jump',ArrowDown:'slide'};
window.addEventListener('keydown',e=>{
  if($('game-modal').hidden)return;
  if(e.key==='Escape'){e.preventDefault();closeGame();return;}
  if(e.key==='Tab'){
    const controls=[...$('game-modal').querySelectorAll('button,input,[tabindex="0"]')].filter(el=>!el.disabled&&el.getClientRects().length);
    const first=controls[0],last=controls.at(-1);if(e.shiftKey&&document.activeElement===first){e.preventDefault();last?.focus();}else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first?.focus();}return;
  }
  if(!game?.model.running||e.target instanceof HTMLInputElement)return;
  if(keyActions[e.key]){e.preventDefault();if(!e.repeat)game.action(keyActions[e.key]);}
});
window.addEventListener('blur',()=>game?.pause());document.addEventListener('visibilitychange',()=>{if(document.hidden)game?.pause();});
$('score-form').addEventListener('submit',async e=>{
  e.preventDefault();if(!lastResult||!runToken)return;const nickname=$('nickname').value.trim();if(!nickname)return;
  $('submit-score').disabled=true;$('score-status').textContent='플레이 기록을 검증하고 있어요…';
  try{const r=await request('/scores',{runToken,nickname,frames:lastResult.frames,actions:lastResult.actions});storage.set('nickname',nickname);$('score-status').textContent=r.improved?'최고 기록을 랭킹에 남겼어요!':'기존 최고 기록을 유지했어요.';runToken=null;await ranking();}catch(error){$('submit-score').disabled=false;$('score-status').textContent=error.message;}
});
window.monsterRunAudioState=()=>audio.diagnostics();
