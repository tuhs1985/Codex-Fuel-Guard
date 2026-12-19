// Run the actual historical source in a disposable directory. No Codex app,
// shell hook, signed-in profile or production cache entry is invoked here.
import {execFileSync} from 'node:child_process';
import {DatabaseSync,backup} from 'node:sqlite';
import {pathToFileURL} from 'node:url';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';

process.env.TZ='UTC';
const root=fs.mkdtempSync(path.join(os.tmpdir(),'fg-legacy-device-'));
const join=name=>path.join(root,name);
const candidate=await import(process.argv[2]?pathToFileURL(path.resolve(process.argv[2])):'../src/plugin.mjs');
const prior='18aba83';
const git=(...args)=>execFileSync('git',args,{encoding:'utf8',windowsHide:true});
const start=Date.parse('2026-12-16T08:00Z'),reset1=start/1000+50,reset2=reset1+604800;
const issuer='device-fixture',date='2026-12-16';
const sample=(n,reset)=>({accountId:'local-fixture',rateLimits:{limitId:'codex',planType:'pro',
  primary:{windowDurationMins:10080,usedPercent:100-n,resetsAt:reset}}});
async function poll(api,dir,at,left,reset=reset2){
  await api.observe({session_id:issuer,hook_event_name:'PostToolUse'},
    {dir,now:()=>at,initialize:true,read:async()=>sample(left,reset)});
}
async function snapshot(src,dest){
  fs.mkdirSync(dest);
  const db=new DatabaseSync(path.join(src,'shadow.sqlite'),{readOnly:true});
  try{await backup(db,path.join(dest,'shadow.sqlite'));}finally{db.close();}
  fs.copyFileSync(path.join(src,'daily-recovery.json'),path.join(dest,'daily-recovery.json'));
}
try{
  assert.equal(JSON.parse(git('show',prior+':package.json')).version,'0.7.9');
  const history=join('legacy');
  fs.mkdirSync(history);
  for(const file of git('ls-tree','--name-only',prior+':src').trim().split(/\r?\n/)){
    assert.match(file,/^[\w-]+\.mjs$/);
    fs.writeFileSync(path.join(history,file),git('show',prior+':src/'+file));
  }
  const old=await import(pathToFileURL(path.join(history,'plugin.mjs')));
  const dir=join('data'),saved=join('prior-pair'),restored=join('restored'),latest=join('latest-pair');
  await poll(old,dir,start,80,reset1);
  await poll(old,dir,start+20000,74,reset1);
  await poll(old,dir,start+60000,98);
  const policy={issuer,scope:'thread',date,authorized:true};
  old.changeAllowance(dir,{...policy,operation:'configure',changes:{creditStep:7}},start+60001);
  old.changeAllowance(dir,{...policy,limit:22},start+60002);
  const first=old.doctor(dir,start+60003,issuer);
  assert.equal(first.daily.used,8);
  await snapshot(dir,saved);
  const at=start+80000;
  await poll(candidate,dir,at,96);
  const current=candidate.doctor(dir,at,issuer);
  assert.equal(current.daily.used,10);
  assert.equal(current.daily.limit,22);
  assert.equal(current.settings.creditStep,7);
  assert.equal(current.daily.accounting.scope,'provisional');
  const active={id:'fixture',version:'0.8.1',data:dir};
  const transfer=(command,code,when)=>candidate.deviceHandoff(active,command,code,undefined,
    {now:()=>when,read:async()=>sample(96,reset2)});
  await assert.rejects(transfer('handoff-export',null,at+1),/history/);
  const peer=join('peer');
  await poll(candidate,peer,start,80,reset1);
  await poll(candidate,peer,start+60000,96);
  const code=await candidate.deviceHandoff({...active,data:peer},'handoff-export',undefined,undefined,
    {now:()=>at,read:async()=>sample(96,reset2)});
  await assert.rejects(transfer('handoff-preview',code,at+2),/history/);
  assert.equal(candidate.doctor(dir,at+2,issuer).daily.used,10);
  await snapshot(dir,latest);
  await snapshot(saved,restored);
  const rolled=old.doctor(restored,at,issuer);
  assert.deepEqual(rolled.settings,first.settings);
  assert.equal(rolled.daily.limit,22);
  assert.equal(rolled.daily.used,8);
  // The prior pair predates two points. Independently verify and carry
  // that spend forward before treating the restored balance as current.
  old.changeAllowance(restored,{...policy,scope:'shared',operation:'reconcile',baseline:80,
    used:10,reset:reset2,low:96},at+1);
  await poll(old,restored,at+20000,96);
  assert.equal(old.doctor(restored,at+20000,issuer).daily.used,10);
  await poll(candidate,restored,at+40000,95);
  assert.equal(candidate.doctor(restored,at+40000,issuer).daily.used,11);
  assert.equal(candidate.doctor(latest,at,issuer).daily.used,10);
  const tomorrow=start+86400000;
  await poll(candidate,dir,tomorrow,96);
  assert.equal(candidate.doctor(dir,tomorrow,issuer).daily.limit,15);
  assert.match(await transfer('handoff-export',null,tomorrow+1),/^FG1\./);
  console.log('PASS 0.7.9 missing periods, paired rollback, verified intervening usage and next day');
}finally{
  fs.rmSync(root,{recursive:true,force:true,maxRetries:3});
}
