import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {observe,changeAllowance,doctor} from '../src/plugin.mjs';
import {parseChanges} from '../src/settings.mjs';

process.env.TZ='Europe/Berlin';
const start=Date.parse('2026-12-13T21:50Z'),reset=start/1000+604800;
const root='owner-settings',peer='other-settings';

function fixture(t){
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'fg-settings-'));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true,maxRetries:3}));
  let at=start;
  const sent=[];
  const change=options=>changeAllowance(dir,{date:'2026-12-13',scope:'thread',issuer:root,authorized:true,...options},at);
  return {dir,sent,report:(id=root)=>doctor(dir,at,id),change,
    set:changes=>change({operation:'configure',changes}),
    async send(n,balance='101.1',plus=false,ms=20000){
      at+=ms;
      await observe({session_id:root,hook_event_name:'PostToolUse'},{dir,now:()=>at,
        read:async()=>({rateLimits:{planType:plus?'plus':'prolite',limitId:'codex',
          primary:{usedPercent:100-n,windowDurationMins:10080,resetsAt:reset},
          secondary:plus?{usedPercent:100-n,windowDurationMins:300}:null,
          credits:{hasCredits:true,balance,unlimited:false}}}),
        deliver:async m=>sent.push(m.hookSpecificOutput.additionalContext)});
    }};
}

test('fresh profiles do not acquire a daily limit at setup or rollover',async t=>{
  const {report,send,change,sent}=fixture(t);
  await send(70);await send(50);await send(49,'101',false,4200000);
  assert.equal(report().daily.status,'unconfigured');
  assert.equal(report().daily.left,null);
  assert.equal(report().settings.dailyLimit,null);
  assert.equal(report().windows[0].resetsAt,reset);
  assert.equal(sent.filter(x=>x.includes('points left')).length,0);
  assert.throws(()=>change({limit:20}));
});
test('custom weekly, dual window and exact fractional credit bands survive SQLite loss',async t=>{
  const {send,set,report,sent,dir}=fixture(t);
  await send(40,'100.0001');
  set({creditStep:50,thresholds:[7,30]});
  await send(29,'100');
  assert.match(sent.at(-1),/Weekly.*29%[\s\S]*100-credit/);
  await send(26,'74');
  assert.equal(sent.length,2);
  fs.unlinkSync(path.join(dir,'shadow.sqlite'));
  await send(35,'54',true);
  assert.doesNotMatch(sent.at(-1),/credit boundary/);
  await send(7,'49.99',true);
  assert.deepEqual(report().settings,{creditStep:50,thresholds:[30,7],dailyLimit:null});
  assert.match(sent.at(-1),/5-hour[\s\S]*50-credit/);
});
test('opt-in requires known spending, preserves scoped grants and respects Berlin midnight',async t=>{
  const {send,set,report,change}=fixture(t);
  await send(65);set({dailyLimit:8});
  assert.equal(report().daily.left,null);
  change({operation:'reconcile',baseline:69,used:4,reset});
  assert.equal(report().daily.left,4);
  change({limit:13});
  assert.equal(report().daily.left,9);
  assert.equal(report(peer).daily.left,4);
  assert.throws(()=>set({dailyLimit:22}));
  change({revoke:true});
  assert.throws(()=>set({dailyLimit:null}),/request-limit/);await send(63);
  assert.equal(report().daily.status,'active');
  set({dailyLimit:8});assert.equal(report().daily.left,2);
  await send(60,'100',false,4200000);
  assert.equal(report().daily.date,'2026-12-14');
  assert.equal(report().daily.left,8);
  assert.deepEqual(report().daily.overrides,[]);
});
test('malformed and unapproved settings leave state unchanged',async t=>{
  const {send,change,set,report}=fixture(t);
  await send(71);const prior=report().settings;
  for(const changes of [{},{thresholds:[]},{thresholds:[10,10]},{thresholds:[-1]},
    {thresholds:[0.1]},{unexpected:1},{creditStep:0},{creditStep:1.5},{dailyLimit:0},{dailyLimit:101}])
    assert.throws(()=>set(changes));
  for(const extra of [{authorized:false},{issuer:'?'},{date:'2026-12-14'}])
    assert.throws(()=>change({operation:'configure',changes:{dailyLimit:50},...extra}));
  assert.throws(()=>parseChanges(['dailyLimit=10','dailyLimit=80']));
  assert.deepEqual(report().settings,prior);
});

test('weekly customization, inheritance and recovery keep separate warning histories',async t=>{
  const {send,set,report,sent,dir}=fixture(t);
  await send(60,'110',true);
  set(parseChanges(['weeklyThresholds=8,35','thresholds=20,5']));
  assert.deepEqual(report().settings.weeklyThresholds,[35,8]);
  sent.length=0;
  await send(34,'110',true);
  assert.match(sent[0],/Weekly/);
  assert.doesNotMatch(sent[0],/5-hour/);
  await send(20,'110',true);
  assert.match(sent[1],/5-hour/);
  assert.doesNotMatch(sent[1],/Weekly/);
  set({thresholds:[19,5]});
  await send(19,'110',true);
  assert.doesNotMatch(sent.at(-1),/Weekly/);
  fs.unlinkSync(path.join(dir,'shadow.sqlite'));
  await send(60,'110',true);
  assert.deepEqual(report().settings.weeklyThresholds,[35,8]);
  set(parseChanges(['weeklyThresholds=inherit']));
  assert.equal(report().settings.weeklyThresholds,undefined);
  await send(18,'110',true);
  assert.match(sent.at(-1),/Weekly/);
  assert.match(sent.at(-1),/5-hour/);
});
test('invalid weekly choices never alter preferences or grant spending',async t=>{
  const {send,set,report}=fixture(t);
  await send(70);
  const before=report().settings;
  for(const value of ['0','100','12,12','1,2,3,4,5,6,7,8,9,10,11','off','x'])
    assert.throws(()=>set(parseChanges(['weeklyThresholds='+value])));
  assert.throws(()=>set(parseChanges(['dailyLimit=inherit'])));
  assert.deepEqual(report().settings,before);
  assert.equal(report().daily.left,null);
});
