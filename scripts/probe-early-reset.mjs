import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
import {execFileSync} from 'node:child_process';
import {recover} from './recover-early-reset.mjs';
process.env.TZ='America/New_York';
const lab=fs.mkdtempSync(path.join(os.tmpdir(),'fg-repair-fixture-'));
const git=(...args)=>execFileSync('git',args,{encoding:'utf8',windowsHide:true});
try{
  for(const file of git('ls-tree','--name-only','18aba83:src').trim().split(/\r?\n/)){
    assert.match(file,/^[\w-]+\.mjs$/);
    fs.writeFileSync(path.join(lab,file),git('show','18aba83:src/'+file));
  }
  const old=await import(pathToFileURL(path.join(lab,'plugin.mjs')));
  const dir=path.join(lab,'data');
  const oldReset=1798261057,newReset=1798322317;
  let clock=Date.parse('2026-12-19T22:32:00Z');
  const now=()=>clock,wait=async ms=>{clock+=ms;};
  const raw=(n,reset,id='fixture')=>({accountId:id,rateLimits:{limitId:'codex',planType:'pro',
    primary:{usedPercent:100-n,windowDurationMins:10080,resetsAt:reset}}});
  const poll=async(n,reset)=>{
    clock+=20000;
    return old.observe({session_id:'fixture-main',hook_event_name:'PostToolUse'},
      {dir,initialize:true,now,read:async()=>raw(n,reset),deliver:async()=>{}});
  };
  await poll(100,oldReset);
  old.changeAllowance(dir,{operation:'configure',issuer:'fixture-main',date:'2026-12-19',authorized:true,changes:{dailyLimit:15,creditStep:5}},clock);
  await poll(13,oldReset);
  await poll(99,newReset);
  const status=()=>old.doctor(dir,clock);
  assert.equal(status().daily.left,null);
  const options={day:'2026-12-19',oldReset,newReset,floor:85,low:98};
  const env={now,wait,read:async()=>raw(99,newReset)};
  const before=fs.readFileSync(path.join(dir,'daily-recovery.json'));
  for(const invalid of [raw(99,newReset,'other'),raw(85,newReset),raw(99,newReset+1)])
    await assert.rejects(recover(dir,{...options,apply:true},{...env,read:async()=>invalid}));
  await assert.rejects(recover(dir,{...options,apply:true,floor:80},env));
  const plan=await recover(dir,options,env);
  assert.equal(plan.left,13);
  assert.deepEqual(fs.readFileSync(path.join(dir,'daily-recovery.json')),before);
  const result=await recover(dir,{...options,apply:true},env);
  assert.equal(result.previousUsed,87);
  assert.deepEqual(fs.readFileSync(path.join(result.saved,'daily-recovery.json')),before);
  assert.equal(old.doctor(result.saved,clock).daily.low,13);
  assert.equal(status().health,'healthy');
  assert.equal(status().daily.left,13);
  await poll(97,newReset);
  assert.deepEqual([status().daily.left,status().daily.floor,status().daily.used],[12,85,3]);
  await assert.rejects(recover(dir,{...options,apply:true},env));
  console.log('PASS 0.7.9 blocked reset, refusal, preview, prior pair, apply, subsequent hook and replay');
}finally{fs.rmSync(lab,{recursive:true,force:true,maxRetries:4});}
