import {createHash} from 'node:crypto';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {DatabaseSync} from 'node:sqlite';
import {readSnapshot} from '../src/snapshot.mjs';
import {observe,doctor,changeAllowance} from '../src/plugin.mjs';

const id='sandbox-owner',base=Date.parse('2026-12-14T15:30Z'),reset=base/1000+604800;
const event={hook_event_name:'UserPromptSubmit',session_id:id};
function fixture(t){
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'fuel-fixture-'));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true,maxRetries:3}));
  const active={id:'fuel-guard-preview@fixture',version:'0.7.8',data:dir};
  const send=(prompt,extra={},now=base,target=active)=>observe({...event,prompt,...extra},{dir,now:()=>now,active:target,
    deliver:async()=>{},read:async()=>({rateLimits:{limitId:'codex',planType:'pro',
      primary:{windowDurationMins:10080,usedPercent:30,resetsAt:reset}}})});
  const report=(body,at=base)=>doctor(dir,at,id,body?{proposal:{active,body}}:{});
  return {dir,active,send,report};
}
test('exact user confirmation is single-use, time-limited and bound to profile and thread',async t=>{
  const {report,send,active}=fixture(t);
  await send('hello');
  const {confirmation}=report('creditStep=8').preview;
  assert.equal(report().settings.creditStep,25);
  for(const patch of [{session_id:'another-chat'},{agent_id:'other-worker'},{permission_mode:'plan'},
    {thread_id:'another-chat'},{hook_event_name:'PostToolUse'}])await send(confirmation,patch);
  for(const text of ['please '+confirmation,confirmation+'\n',confirmation.replace('=8','=7')])await send(text);
  await send(confirmation,{},base,{...active,id:'fuel-guard-preview@elsewhere'});
  assert.equal(report().settings.creditStep,25);
  assert.match((await send(confirmation)).advice.join(),/accepted/);
  assert.equal(report().settings.creditStep,8);
  assert.match((await send(confirmation,{},base+1)).advice.join(),/rejected/);
  const expired=report('creditStep=10',base+1).preview.confirmation;
  await send(expired,{},base+300001);
  assert.equal(report(undefined,base+300001).settings.creditStep,8);
});
test('invalid or stale requests cannot grant spending, write paths or overwrite a newer policy',async t=>{
  const {dir,send,report}=fixture(t);
  await send('hello');
  for(const s of ['creditStep=0','override 100','dailyLimit=off; dir','path=foo','weeklyThresholds=5,5'])
    assert.equal(report(s).preview,undefined);
  const p=report('dailyLimit=15').preview;
  changeAllowance(dir,{operation:'configure',issuer:id,authorized:true,date:report().daily.date,changes:{creditStep:11}},base);
  await send(p.confirmation);
  assert.equal(report().settings.dailyLimit,null);
  assert.equal(report('creditStep=13',base+100000).preview,undefined);
});
test('daily opt-in stays unverified until a separate validated reconciliation',async t=>{
  const {report,send}=fixture(t);
  await send('hello');
  await send(report('dailyLimit=15').preview.confirmation);
  assert.equal(report().daily.left,null);
  await send(report('reconcile baseline=74 used=4 reset='+reset+' low=70').preview.confirmation);
  assert.equal(report().daily.left,11);
  assert.equal(report('reconcile baseline=74 used=0 reset='+reset+' low=70').preview,undefined);
});
test('temporary read includes committed WAL frames and removes the copy',t=>{
  const {dir}=fixture(t);
  const db=new DatabaseSync(path.join(dir,'shadow.sqlite'));
  let tmp;
  try{
    db.exec('pragma journal_mode=wal; create table fixture(n); insert into fixture values(77)');
    const value=readSnapshot(dir,copy=>{
      tmp=copy;
      const reader=new DatabaseSync(path.join(copy,'shadow.sqlite'),{readOnly:true});
      try{return reader.prepare('select n from fixture').get().n;}finally{reader.close();}
    });
    assert.equal(value,77);
    assert.ok(!fs.existsSync(tmp));
    assert.throws(()=>readSnapshot(dir,copy=>{
      tmp=copy;
      db.exec('insert into fixture values(42)');
    }),/concurrent update/);
    assert.ok(!fs.existsSync(tmp));
  }finally{db.close();}
});
test('snapshot preserves the account, rejects conflicts and refuses active rollback journals',async t=>{
  const {dir,report,send}=fixture(t);
  await send('hello');
  const snap=()=>readSnapshot(dir,copy=>doctor(copy,base,id));
  assert.deepEqual(snap().daily,report().daily);
  const day={date:'wrong'};
  fs.writeFileSync(path.join(dir,'daily-recovery.json'),JSON.stringify({day,
    digest:createHash('sha256').update(JSON.stringify(day)).digest('hex')}));
  assert.equal(snap().recovery,'conflict');
  fs.writeFileSync(path.join(dir,'shadow.sqlite-journal'),'fixture');
  assert.throws(snap,/journal/);
});

test('advisory timestamps persist per handler, recipient and version only',async t=>{
  const {send,report,active,dir}=fixture(t);
  for(const hook_event_name of ['SessionStart','UserPromptSubmit','PostToolUse'])
    await send('hello',{hook_event_name});
  assert.deepEqual(report().observation.hookRuns,{id:active.id,version:active.version,
    sessionStart:base,userPromptSubmit:base,postToolUse:base});
  assert.equal(doctor(dir,base,'other-chat').observation.hookRuns,undefined);
  await send('hello',{},base+1,{...active,version:'0.7.9'});
  assert.deepEqual(report(undefined,base+1).observation.hookRuns,
    {id:active.id,version:'0.7.9',userPromptSubmit:base+1});
});
