import test from 'node:test';
import assert from 'node:assert/strict';
import {setTimeout as wait} from 'node:timers/promises';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {observe,doctor,changeAllowance,armTest,takeTest} from '../src/plugin.mjs';
import {createHash} from 'node:crypto';

process.env.TZ='UTC';
const root='persistent-fixture',child='worker-fixture',peer='unrelated-peer';
const base=Date.parse('2026-12-13T12:00Z'),day=86400000;
const event=(id=root)=>({session_id:root,hook_event_name:'PostToolUse',...(id===root?{}:{agent_id:id})});
function setup(t){
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'fg-gap-'));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true,maxRetries:4}));
  const out=[],reads=[];
  return {dir,out,reads,report:(ms,id=root)=>doctor(dir,base+ms,id),
    run:(ms,n=21,id=root,weekly=70,reset=base/1000+604800)=>observe({
      ...event(id),model:'gpt-6.3-astra',reasoning_effort:'persistent',prompt:'DO-NOT-STORE'},{
      dir,initialize:true,now:()=>base+ms,
      read:async()=>{reads.push(ms);return {rateLimits:{planType:'plus',limitId:'codex',
        primary:{windowDurationMins:300,usedPercent:100-n},
        secondary:{windowDurationMins:10080,usedPercent:100-weekly,resetsAt:reset}}};},
      deliver:async msg=>{await wait(25);out.push({id,text:msg.hookSpecificOutput.additionalContext});}
    })};
}
test('24 hours without hooks offers no continuous coverage and coalesces first fresh crossing',async t=>{
  const {run,report,out,reads}=setup(t);
  await run(0);
  assert.equal(report(day-1).health,'stale');
  assert.deepEqual(reads,[0]);
  assert.equal(out.length,0);
  await run(day,4);
  await run(day+1,4);
  const r=report(day+1);
  assert.equal(r.observation.runtimeMode,'unknown');
  assert.equal(r.observation.maxHookGapMs,day);
  assert.equal(r.observation.lastWarning.receipt,'unverified');
  assert.equal(r.observation.lastWarning.output,'written');
  assert.equal(r.observation.lastWarning.sampleGapMs,day);
  assert.equal(r.observation.lastWarning.thresholds[0].belowBy,1);
  assert.equal(r.history.length,1);
  assert.equal(r.history[0].threshold,5);
  assert.deepEqual(reads,[0,day]);
  assert.equal(out.length,1);
  assert.equal(out[0].id,root);
  assert.match(out[0].text,/5-hour.*4%/);
  assert.ok(!JSON.stringify(r).includes('DO-NOT-STORE'));
  assert.equal(report(day,peer).observation.status,'unobserved');
});
test('restart and compaction boundaries preserve scoped permissions until local midnight',async t=>{
  const {run,report,dir}=setup(t);
  const end=base/1000+60;
  await run(0,60,root,70,end);
  const grant=extra=>changeAllowance(dir,{issuer:root,authorized:true,scope:'thread',date:'2026-12-13',...extra},base+21000);
  await run(20000,60,child,64,end);
  grant({limit:24});grant({revoke:true});grant({limit:22});
  for(const hook_event_name of ['PreCompact','PostCompact']){
    assert.equal(await observe({...event(),hook_event_name},{dir,read:()=>assert.fail('no read')}),undefined);
  }
  await Promise.all([root,child].map(id=>run(80000,60,id,96)));
  assert.equal(report(80000).daily.used,10);
  assert.equal(report(80000).daily.left,12);
  assert.equal(report(80000,child).daily.left,5);
  assert.equal(report(80000).daily.overrides[1].limit,null);
  assert.equal(report(80000).observation.maxHookGapMs,80000);
  await run(day/2,60,child,94);
  assert.equal(report(day/2).daily.limit,15);
  assert.equal(report(day/2).daily.used,0);
  assert.equal(report(day/2).observation.status,'stale');
  assert.equal(report(day/2,child).observation.status,'fresh');
});
test('synthetic receipt goes only to the intended root after a simulated gap',t=>{
  const {dir}=setup(t);
  armTest(dir,root,base);
  assert.equal(takeTest(event(child),dir,base+1000),undefined);
  assert.equal(takeTest({...event(),session_id:peer},dir,base+2000),undefined);
  const message=takeTest(event(),dir,base+42000).hookSpecificOutput.additionalContext;
  const receipt=JSON.parse(fs.readFileSync(path.join(dir,'delivery-test.json')));
  assert.equal(receipt.issuedAt-base,42000);
  assert.equal(receipt.digest,createHash('sha256').update(message.split(' ').at(-1)).digest('hex'));
  assert.equal(takeTest(event(),dir,base+43000),undefined);
  armTest(dir,root,base+50000);
  assert.equal(takeTest(event(),dir,base+day),undefined);
});
