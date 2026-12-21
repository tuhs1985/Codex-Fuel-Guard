import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {observe,doctor,changeAllowance} from '../src/plugin.mjs';
import {localDay} from '../src/allowance.mjs';

// Only this test process uses a controlled zone. Production follows the OS.
process.env.TZ='America/New_York';

const start=Date.parse('2026-12-13T19:00:00Z'),reset=start/1000+86400;
const root='thread-aaa',other='thread-bbb';
function setup(t){
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'fg-daily-'));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  let clock=start;
  const now=()=>clock;
  function raw(remaining,planType='prolite',resetsAt=reset){
    return {rateLimits:{limitId:'codex',planType,primary:{windowDurationMins:10080,usedPercent:100-remaining,resetsAt}}};
  }
  return {dir,raw,at:time=>clock=time,report:(id=root)=>doctor(dir,clock,id),
    async send(data,id=root,event='PostToolUse'){
      clock+=16000;
      return observe({session_id:id,hook_event_name:event},{dir,initialize:true,now,read:async()=>data});
    },
    change:options=>changeAllowance(dir,{issuer:root,date:'2026-12-13',scope:'thread',authorized:true,...options},clock)};
}

test('Pro weekly-only is healthy, Plus needs both, unknown is conservative and live buckets win',async t=>{
  const {send,report,raw}=setup(t);
  await send({rateLimitsByLimitId:{codex:raw(50).rateLimits}});
  assert.equal(report().plan.type,'prolite');
  assert.equal(report().health,'healthy');
  assert.equal(report().coverage.fiveHour,'not-applicable');
  await send(raw(49,'plus'));
  assert.equal(report().health,'degraded');
  assert.equal(report().coverage.fiveHour,'unavailable');
  await send(raw(48,'unrecognized'));
  assert.equal(report().plan.family,'unknown');
  assert.equal(report().health,'degraded');
  const both=raw(47,'pro');
  both.rateLimits.secondary={windowDurationMins:300,usedPercent:95};
  const result=await send(both);
  assert.equal(report().coverage.fiveHour,'fresh');
  assert.match(result.advice.join(' '),/5-hour.*5%/);
});

test('shared usage survives process boundaries, upward jitter, missing data and repeated hook calls',async t=>{
  const {send,report,raw}=setup(t);
  await send(raw(70),root,'SessionStart');
  assert.equal(report().daily.status,'uninitialized');
  await send(raw(69),root,'UserPromptSubmit');
  assert.match((await send(raw(59,'prolite',reset+9),other)).advice.join(' '),/5 points/);
  assert.deepEqual((await send(raw(59),other)).advice,[]);
  await send(raw(61));
  assert.equal(report().daily.used,10);
  assert.equal(report().daily.floor,54);
  await send(raw(55,'prolite',null));
  assert.equal(report().daily.status,'unknown');
  assert.equal(report().daily.left,null);
  assert.match((await send(raw(54))).advice.join(' '),/authorization/i);
  assert.equal(report(other).daily.used,15);
});

test('override requires explicit consent, valid scope and exact day, applies only to bound recipient',async t=>{
  const {send,report,raw,change}=setup(t);
  await send(raw(69));
  await send(raw(54),other);
  for(const invalid of [{authorized:false},{date:'2026-12-12'},{scope:'all'},{limit:-1},{issuer:null}])
    assert.throws(()=>change({limit:20,...invalid}));
  change({limit:20});
  assert.equal(report().daily.left,5);
  assert.equal(report(other).daily.left,0);
  change({scope:'shared',limit:18});
  assert.equal(report(other).daily.left,3);
  change({revoke:true});
  assert.equal(report().daily.left,3);
  change({scope:'shared',revoke:true});
  assert.equal(report().daily.left,0);
  assert.equal(report().daily.overrides.length,4);
});

test('local midnight expires overrides in winter and summer and excludes prior samples',async t=>{
  const {send,report,raw,change,at}=setup(t);
  await send(raw(69));
  change({limit:20});
  at(Date.parse('2026-12-14T04:59:40Z'));
  await send(raw(63));
  at(Date.parse('2026-12-14T05:00:01Z'));
  assert.equal(report().daily.status,'uninitialized');
  await send(raw(62));
  assert.equal(report().daily.baseline,62);
  assert.equal(report().daily.limit,15);
  at(Date.parse('2027-07-01T03:59:40Z'));
  await send(raw(60,'pro',1900000000));
  assert.equal(report().daily.date,'2027-06-30');
  await send(raw(59,'pro',1900000000));
  assert.equal(report().daily.date,'2027-07-01');
});

test('Berlin uses local midnight and handles 23 and 25 hour days',async t=>{
  const {send,report,raw,at}=setup(t);
  process.env.TZ='Europe/Berlin';
  try{
    for(const [before,after,date] of [
      ['2026-03-29T21:59:59Z','2026-03-29T22:00:00Z','2026-03-30'],
      ['2026-10-25T22:59:59Z','2026-10-25T23:00:00Z','2026-10-26']
    ]){
      assert.notEqual(localDay(Date.parse(before)),date);
      assert.equal(localDay(Date.parse(after)),date);
    }
    at(Date.parse('2026-12-13T22:59:40Z'));
    await send(raw(69));
    assert.equal(report().daily.timeZone,'Europe/Berlin');
    await send(raw(65));
    assert.equal(report().daily.date,'2026-12-14');
    assert.equal(report().daily.baseline,65);
  }finally{process.env.TZ='America/New_York';}
});

test('changing zones cannot create another allowance mid-day',async t=>{
  const {send,report,raw,at}=setup(t);
  await send(raw(69));
  at(Date.parse('2026-12-13T23:30:00Z'));
  process.env.TZ='Europe/Berlin';
  try{
    await send(raw(60));
    assert.equal(report().daily.used,9);
    assert.equal(report().daily.timeZone,'America/New_York');
    at(Date.parse('2026-12-14T05:00:00Z'));
    await send(raw(58));
    assert.equal(report().daily.timeZone,'Europe/Berlin');
    assert.equal(report().daily.used,0);
  }finally{process.env.TZ='America/New_York';}
});

test('weekly rollover preserves daily spend, rejects early epoch changes and account switches',async t=>{
  const {send,report,raw,at}=setup(t);
  const end=start/1000+150;
  await send(raw(69,'pro',end));
  await send(raw(62,'pro',end));
  await send(raw(99,'pro',reset));
  assert.equal(report().daily.status,'unknown');
  at(start+151000);
  await send(raw(98,'pro',reset));
  assert.equal(report().daily.used,9);
  assert.equal(report().daily.floor,92);
  await send({...raw(97,'pro',reset),accountId:'a'});
  await send({...raw(96,'pro',reset),accountId:'b'});
  assert.equal(report().daily.status,'unknown');
});

test('Plus and Pro advice differs and Pro credit availability cannot waive daily limits',async t=>{
  const {send,raw,report}=setup(t);
  const plus=raw(35,'plus');
  plus.rateLimits.secondary={windowDurationMins:300,usedPercent:90};
  assert.match((await send(plus)).advice.join(' '),/5-hour.*10%/);
  const pro=raw(20,'pro');
  pro.rateLimits.credits={balance:'400',hasCredits:true,unlimited:false};
  const advice=(await send(pro)).advice.join(' ');
  assert.match(advice,/weekly.*pace/i);
  assert.match(advice,/authorization/i);
  assert.equal(report().daily.left,0);
});

test('midday reconciliation can only increase accounted spend and preserves thread overrides',async t=>{
  const {send,report,change,raw}=setup(t);
  await send(raw(64));
  change({limit:18});
  const reconcile={operation:'reconcile',baseline:69,used:5,reset};
  change(reconcile);
  change(reconcile);
  assert.equal(report().daily.left,13);
  assert.equal(report(other).daily.floor,54);
  assert.equal(report().daily.baseline,69);
  await send(raw(63));
  assert.equal(report().daily.used,6);
  assert.throws(()=>change({...reconcile,used:4}));
  assert.throws(()=>change({...reconcile,reset:reset+1000}));
  assert.equal(report().daily.used,6);
});

test('daily notices coalesce, recover from stale data and never transfer to a child',async t=>{
  const {send,report,change,raw,at,dir}=setup(t);
  await send(raw(69));
  await send(raw(56));
  assert.equal(report().history.at(-1).threshold,2);
  change({limit:25});
  const now=()=>start+33000;
  const result=await observe({session_id:root,agent_id:'worker-test',hook_event_name:'PostToolUse'},
    {dir,now,read:async()=>assert.fail('expected cached reading')});
  assert.match(result.advice.join(' '),/2 points/);
  at(start+150000);
  assert.equal(report().daily.left,null);
  assert.throws(()=>change({limit:30}));
  await send(raw(54));
  assert.equal(report().daily.left,10);
});

test('weekly floor converts once to a total rather than adding points per retry',async t=>{
  const {send,report,change,raw}=setup(t);
  await send(raw(69));
  await send(raw(64));
  change({floor:50});
  await send(raw(63));
  change({floor:50});
  assert.equal(report().daily.floor,50);
  assert.equal(report().daily.limit,19);
  assert.equal(report().daily.overrides.length,1);
  assert.equal(report(other).daily.floor,54);
});

test('opt-in delivery rolls back a failed write and emits daily and Pro advice together once',async t=>{
  const {dir,send,raw,report}=setup(t);
  await send(raw(35));
  const options={dir,now:()=>start+40000,read:async()=>raw(20)};
  const event={session_id:root,hook_event_name:'PostToolUse'};
  await assert.rejects(observe(event,{...options,deliver:async()=>{throw Error('output failed')}}));
  const emitted=[];
  for(let i=0;i<2;i++)await observe(event,{...options,deliver:async x=>emitted.push(x)});
  assert.equal(emitted.length,1);
  assert.match(emitted[0].hookSpecificOutput.additionalContext,/Weekly.*Pace.*\n.*authorization/);
  assert.equal(report().mode,'advisories');
});

test('local fast calendar matches ICU across explicit, system, alias and foreign zones',async()=>{
  const {localZone,localDay}=await import('../src/allowance.mjs');
  const old=process.env.TZ;
  try{
    for(const zone of [undefined,'UTC','America/New_York','America/Los_Angeles','US/Eastern','Asia/Kathmandu','Pacific/Auckland','Australia/Lord_Howe']){
      if(zone===undefined)delete process.env.TZ;else process.env.TZ=zone;
      const active=new Intl.DateTimeFormat().resolvedOptions().timeZone;
      assert.equal(localZone(),active);
      for(const timeZone of [active,'Europe/Berlin','UTC']){
        const fmt=new Intl.DateTimeFormat('en-CA',{timeZone,year:'numeric',month:'2-digit',day:'2-digit'});
        for(let t=Date.UTC(2026,0,1);t<Date.UTC(2027,0,1);t+=13*3600000)
          assert.equal(localDay(t,timeZone),fmt.format(t));
      }
    }
  }finally{if(old===undefined)delete process.env.TZ;else process.env.TZ=old;}
});
