// Standalone fixture. No plugin profile, Codex process, network or model.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {fork} from 'node:child_process';
import {once} from 'node:events';
import {fileURLToPath} from 'node:url';
import {observe,deviceHandoff,doctor} from '../src/plugin.mjs';
import {applyHandoff,exportHandoff,previewHandoff,freshEvidence,HandoffError} from '../src/handoff.mjs';
import {daily,track} from '../src/allowance.mjs';
import {Guard} from '../src/core.mjs';

process.env.TZ='UTC';
const initial=Date.parse('2026-12-15T10:00Z'),at=initial+40000,epoch=initial/1000+600000;
const profile={id:'fuel-guard-preview@fixture',version:'0.8.1',data:'isolated-fixture'};
const reading=(remaining,reset=epoch)=>({accountId:'synthetic-only',rateLimits:{
  limitId:'codex',planType:'pro',primary:{usedPercent:100-remaining,windowDurationMins:10080,resetsAt:reset}
}});

function permutations(){
  // Exhaust all orders of three devices, including replay. Compare to the
  // independently accumulated minimum at each period, never to a device sum.
  let seed=0x081abcd;
  const random=n=>((seed=(Math.imul(1664525,seed)+1013904223)>>>0)%n);
  const orders=[[0,1,2],[0,2,1],[1,0,2],[1,2,0],[2,0,1],[2,1,0]];
  for(let run=0;run<160;run++){
    const size=1+run%8,limit=1+random(100),start=random(101);
    const values=Array.from({length:3},()=>Array.from({length:size},(_,p)=>random(p?101:start+1)));
    const first=initial/1000+120,last=first+(size-1)*120;
    const now=last*1000-30000;
    const form=lows=>{
      const record={accountObserved:true,bucketObserved:true};
      const g=new Guard();
      function note(left,when,reset){
        g.update(reading(left,reset),when);
        record.state=g.state;
        track(record,g.state,when,true);
      }
      note(start,initial,first);
      record.day.settings={thresholds:[20,10,5],creditStep:25,dailyLimit:limit};
      for(const [i,n] of lows.entries()){
        const t=initial+i*120000+20000,reset=first+i*120;
        note(n,t,reset);
        note(Math.min(100,n+random(6)),t+20000,reset+random(30));
      }
      return record;
    };
    const fresh=freshEvidence(reading(100,last),now);
    const codes=values.map(row=>exportHandoff(form(row),fresh,now));
    const minima=values[0].map((_,i)=>Math.min(...values.map(row=>row[i])));
    const spent=minima.reduce((sum,n,i)=>sum+(i?100:start)-n,0);
    const floor=Math.min(100,Math.max(0,spent+minima.at(-1)-limit));
    let canonical;
    for(const order of orders){
      const r=form(Array.from({length:size},(_,i)=>i?100:start));
      let before=0;
      for(const index of [...order,...order]){
        const code=codes[index],p=previewHandoff(r,profile,fresh,code,now);
        if(p.confirmation)applyHandoff(r,profile,fresh,code,p.confirmation,now);
        const d=daily(r,r.state,now);
        assert.ok(d.used>=before);
        before=d.used;
      }
      const d=daily(r,r.state,now);
      assert.deepEqual([d.used,d.left,d.floor],[spent,Math.max(0,limit-spent),floor]);
      const code=exportHandoff(r,fresh,now);
      canonical??=code;
      assert.equal(code,canonical);
    }
  }
  console.log('PASS 160 ledgers, 1–8 periods, 960 merge orders, 5,760 previews with replay and upward jitter');
}

const rpc=(dir,command,code,confirmation,remaining=74)=>deviceHandoff({...profile,data:dir},
  'handoff-'+command,code,confirmation,{read:async()=>reading(remaining),now:()=>at});
const poll=(dir,when,n)=>observe({session_id:'fixture-thread',hook_event_name:'PostToolUse'},
  {dir,now:()=>when,read:async()=>reading(n),initialize:true,deliver:async()=>{}});
async function child(){
  const ready=once(process,'message');
  process.send('ready');
  const [{dir,mode,code,confirmation}]=await ready;
  const rename=fs.renameSync;
  fs.renameSync=(a,b)=>{
    if(b!==path.join(dir,'daily-recovery.json'))return rename(a,b);
    if(mode==='before-rename')process.exit(41);
    rename(a,b);
    if(mode==='after-rename')process.exit(42);
  };
  try{
    await rpc(dir,'apply',code,confirmation);
    if(mode==='lost-reply')process.exit(43);
    process.exit(0);
  }catch(e){
    if(e instanceof HandoffError&&/already committed/.test(e.message))process.exit(10);
    throw e;
  }
}

async function compete(count,input){
  const group=[];
  try{
    const env=Object.fromEntries(['TZ','TMP','TEMP','TMPDIR','SystemRoot'].filter(k=>process.env[k]).map(k=>[k,process.env[k]]));
    for(let i=0;i<count;i++){
      const proc=fork(fileURLToPath(import.meta.url),['fixture'],{windowsHide:true,env,
        execArgv:[],stdio:['ignore','ignore','inherit','ipc']});
      const done=once(proc,'exit');
      const ready=Promise.race([once(proc,'message'),done]);
      group.push({proc,ready,done,timer:setTimeout(()=>proc.kill(),15000)});
    }
    for(const [r] of await Promise.all(group.map(x=>x.ready)))assert.equal(r,'ready');
    for(const {proc} of group)proc.send(input);
    return (await Promise.all(group.map(x=>x.done))).map(([code])=>code);
  }finally{
    for(const {timer,proc} of group){
      clearTimeout(timer);
      if(proc.exitCode===null&&!proc.signalCode)proc.kill();
    }
    await Promise.allSettled(group.map(x=>x.done));
  }
}

async function races(){
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'fg-private-handoff-'));
  try{
    const source=path.join(root,'source');
    await poll(source,initial,80);
    await poll(source,initial+20000,72);
    const code=await rpc(source,'export',null,null,72);
    for(const mode of ['race','before-rename','after-rename','lost-reply']){
      const dir=path.join(root,mode);
      await poll(dir,initial,80);
      await poll(dir,initial+30000,74);
      const p=await rpc(dir,'preview',code);
      assert.equal(p.after.used,8);
      const count=mode==='race'?12:1;
      const results=await compete(count,{mode,dir,code,confirmation:p.confirmation});
      const r=doctor(dir,at,'fixture-thread');
      if(mode==='race'){
        assert.deepEqual(results.sort((a,b)=>a-b),[0,...Array(count-1).fill(10)]);
      }else assert.deepEqual(results,[{'before-rename':41,'after-rename':42,'lost-reply':43}[mode]]);
      if(mode==='after-rename'){
        assert.equal(r.recovery,'conflict');
        assert.equal(r.daily.left,null);
        await assert.rejects(rpc(dir,'apply',code,p.confirmation),/storage/);
        continue;
      }
      const committed=mode!=='before-rename';
      assert.equal(r.recovery,'backed-up');
      assert.equal(r.daily.policyRevision,p.revision+Number(committed));
      assert.equal(r.daily.used,committed?8:6);
      const retry=await rpc(dir,'preview',code);
      assert.equal(retry.status,committed?'already-covered':'review');
      if(!committed)await rpc(dir,'apply',code,retry.confirmation);
      await assert.rejects(rpc(dir,'apply',code,p.confirmation),/already committed/);
      await poll(dir,at+20000,71);
      assert.equal(doctor(dir,at+20000,'fixture-thread').daily.used,9);
    }
    console.log('PASS 12 competing processes, process exits before/after recovery replacement and after commit without acknowledgement');
  }finally{
    fs.rmSync(root,{recursive:true,force:true,maxRetries:5});
  }
}
if(process.argv[2]==='fixture'&&process.send)await child();
else{
  permutations();
  await races();
}
