import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {DatabaseSync} from 'node:sqlite';
import {summary,storageReason,classifyHooks} from '../src/diagnostics.mjs';
import {observe,doctor} from '../src/plugin.mjs';

const handlers=['sessionStart','userPromptSubmit','postToolUse'].map(eventName=>({
  eventName,pluginId:'fuel-guard-preview@fuel-guard-lab',enabled:true,trustStatus:'trusted'
}));

test('distinguish disabled, missing, untrusted, duplicate and unrelated handlers',()=>{
  const [first,...rest]=handlers;
  assert.equal(classifyHooks(handlers,{id:first.pluginId}).status,'ready');
  for(const [h,status] of [[[{...first,enabled:false}],'disabled'],[[],'missing'],
    [[{...first,trustStatus:'modified'}],'review-required'],[[first,first],'duplicate']]){
    const result=classifyHooks([...h,...rest,{...first,pluginId:'other'}],{id:first.pluginId});
    assert.equal(result.status,'attention');
    assert.equal(result.handlers[0].status,status);
  }
});
test('storage diagnosis separates open denial, contention, unreadable data and genuine idle profiles',t=>{
  for(const e of [{code:'EACCES'},{code:'EPERM'},{errcode:14},{errcode:8}])
    assert.equal(storageReason(e),'access-or-open-denied');
  assert.equal(storageReason({errcode:5}),'busy');
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'fg-diagnose-'));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true,maxRetries:4}));
  assert.equal(doctor(dir).health,'unobserved');
  const file=path.join(dir,'shadow.sqlite');
  const lock=new DatabaseSync(file);
  try{
    lock.exec('CREATE TABLE cache(id INTEGER PRIMARY KEY, body TEXT); BEGIN EXCLUSIVE');
    assert.equal(doctor(dir).reason,'busy');
  }finally{lock.close();}
  fs.writeFileSync(file,'bad sqlite');
  assert.equal(doctor(dir).reason,'invalid-data');
});
test('status excludes other threads and separates sample freshness from hook activity',async t=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'fg-diagnose-'));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true,maxRetries:4}));
  const base=Date.now(),id='private-user';
  await observe({session_id:id,hook_event_name:'PostToolUse'},{dir,now:()=>base,
    read:async()=>{throw Error('sensitive');}});
  const failure=summary(doctor(dir,base,id));
  assert.equal(failure.observation.status,'fresh');
  assert.equal(failure.health,'unavailable');
  assert.equal(summary(doctor(dir,base+91000,id)).observation.status,'stale');
  const redacted=summary({...failure,daily:{overrides:[{issuer:id}],reconciled:{issuer:id}},history:[id]});
  assert.doesNotMatch(JSON.stringify(redacted),/private-user|sensitive/);
});

test('next action distinguishes dependencies, storage, duplicate sources, trust and activity',async()=>{
  const {nextAction}=await import('../src/diagnostics.mjs');
  const healthy={health:'healthy'};
  for(const [input,text] of [
    [{health:'storage-unavailable'},/storage/],[{recovery:'conflict'},/conflicting/],
    [{health:'stale'},/retry/],[{reason:'codex-not-found'},/executable/],
    [{hooks:{otherEnabled:['other']}},/duplicate/],[{hooks:{status:'attention'}},/trust/],
    [{hooks:{status:'unverified',handlers:[{activity:'fresh',savedTrust:'recorded'}]}},/live trust/],
    ...['unobserved','stale'].map(activity=>[{hooks:{handlers:[{activity}]}},/ordinary tool/]),
    [healthy,/No action/]
  ])assert.match(nextAction(input),text);
});
