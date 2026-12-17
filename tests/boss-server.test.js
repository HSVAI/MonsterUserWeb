import test from 'node:test';import assert from 'node:assert/strict';import {mkdtempSync} from 'node:fs';import {tmpdir} from 'node:os';import {join} from 'node:path';import {DatabaseSync} from 'node:sqlite';
import {RunnerModel} from '../site/runner-model-boss3.js';import {controls,apply} from './controller.mjs';
process.env.NODE_ENV='test';process.env.DATA_DIR=mkdtempSync(join(tmpdir(),'monster-boss-api-test-'));
const {server,simulate}=await import('../backend/server.mjs');
await new Promise(r=>server.listen(0,'127.0.0.1',r));const base=`http://127.0.0.1:${server.address().port}/monster-run-api`;
const post=(path,data,origin='http://127.0.0.1:8792')=>fetch(base+path,{method:'POST',headers:{'Content-Type':'application/json',Origin:origin},body:JSON.stringify(data)});
const ageRuns=()=>{const db=new DatabaseSync(join(process.env.DATA_DIR,'ranking.sqlite'));db.exec('UPDATE runs SET started=started-2000000');db.close();};
function trace(Model,seed,defeat=false){const m=new Model();m.reset(seed);m.start();const actions=[];let frames=0;while(!m.gameOver&&frames<30000){if(defeat&&m.wolves<1)for(const a of controls(m)){actions.push([frames,a]);apply(m,a);}m.tick(1/60);frames++;}assert.ok(m.gameOver);if(defeat)assert.equal(m.wolves,1);return{m,frames,actions};}
test('rules3 boss replay, separate ranking and preserved rules1/2 clients',async()=>{try{
 assert.equal((await(await fetch(base+'/health')).json()).rules,'3');assert.equal((await post('/runs',{},'https://evil.invalid')).status,403);assert.equal((await post('/runs',{rules:'4'})).status,400);
 const run=await(await post('/runs',{rules:'3'})).json();assert.equal(run.rules,'3');const play=trace(RunnerModel,run.seed,true);assert.equal(simulate(run.seed,play.frames,play.actions,'3').distance,play.m.distance);ageRuns();
 const score={runToken:run.runToken,nickname:'추격전 검증',frames:play.frames,actions:play.actions};assert.equal((await post('/scores',{...score,actions:[[0,'hack']]})).status,400);assert.equal((await post('/scores',{...score,nickname:'<script>'})).status,400);
 let response=await post('/scores',score);assert.equal(response.status,200);const result=await response.json();assert.equal(result.distance,Math.floor(play.m.distance));assert.equal(result.wolves,1);assert.equal((await post('/scores',score)).status,400);
 const newBoard=await(await fetch(base+'/leaderboard?rules=3')).json();assert.equal(newBoard.entries.length,1);assert.equal(newBoard.entries[0].wolves,1);assert.equal((await(await fetch(base+'/leaderboard')).json()).entries.length,0);
 for(const [rule,file] of [['1','rules-v1.mjs'],['2','rules-v2.mjs']]){const {RunnerModel:Old}=await import('../backend/'+file);const oldRun=await(await post('/runs',rule==='1'?{}:{rules:rule})).json();assert.equal(oldRun.rules,rule);const old=trace(Old,oldRun.seed);assert.equal(simulate(oldRun.seed,old.frames,[],rule).distance,old.m.distance);ageRuns();response=await post('/scores',{runToken:oldRun.runToken,nickname:'이전 규칙 '+rule,frames:old.frames,actions:[]});assert.equal(response.status,200);}
 assert.equal((await(await fetch(base+'/leaderboard')).json()).entries.length,2);assert.equal((await(await fetch(base+'/leaderboard?rules=2')).json()).entries.length,2);assert.equal((await(await fetch(base+'/leaderboard?rules=3')).json()).entries.length,1);
 assert.throws(()=>simulate(run.seed,play.frames+1,play.actions,'3'));assert.throws(()=>simulate(run.seed,play.frames,[[play.frames,'jump']],'3'));
}finally{await new Promise(r=>server.close(r));}});
