import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {nextAction} from '../src/diagnostics.mjs';
import {track,daily} from '../src/allowance.mjs';
import {Guard} from '../src/core.mjs';
import {observe,doctor} from '../src/plugin.mjs';

process.env.TZ='UTC';
const at=Date.parse('2026-12-19T22:33:00Z'),prev=1798261057,next=1798322317;
const weekly='codex:10080';
const sample=(n,r=next,id='fixture',mins=10080)=>({accountId:id,rateLimits:{limitId:'codex',planType:'pro',
  primary:{windowDurationMins:mins,usedPercent:100-n,resetsAt:r}}});
function fixture(t){
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'fg-early-'));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true,maxRetries:4}));
  const send=async(ms,data)=>{
    await observe({session_id:'fixture-user',hook_event_name:'PostToolUse'},{dir,initialize:true,
      now:()=>at+ms,read:async()=>{if(!data)throw Error('offline');return data;},deliver:async()=>{}});
    return doctor(dir,at+ms);
  };
  return {dir,send};
}
test('early weekly refill persists across callbacks, preserves carry and re-arms subsequent warnings',async t=>{
  const {send}=fixture(t);
  await send(0,sample(100,prev));
  await send(16000,sample(13,prev));
  const pending=await send(32000,sample(98));
  assert.equal(pending.daily.resetCheck,'awaiting-confirmation');
  assert.equal(pending.daily.left,null);
  assert.equal((await send(33000,sample(99))).daily.left,null);
  const r=await send(49000,sample(99));
  assert.equal(r.health,'degraded');
  assert.equal(r.coverage.weekly,'fresh');
  assert.equal(r.daily.left,null);
  assert.deepEqual([r.daily.used,r.daily.low,r.daily.reset],[89,98,next]);
  assert.equal(r.daily.earlyReset.priorLow,13);
  assert.equal((await send(66000,sample(13,prev))).daily.left,null);
  const later=await send(83000,sample(19));
  assert.equal(later.daily.used,168);
  assert.ok(later.history.some(x=>x.at===at+83000&&x.threshold===20));
});
test('missing primary during an early reset still requires two fresh readings',async t=>{
  const {dir,send}=fixture(t);
  await send(0,sample(80,prev));
  await send(16000,sample(70,prev));
  fs.unlinkSync(path.join(dir,'shadow.sqlite'));
  assert.equal((await send(32000,sample(99))).daily.left,null);
  assert.equal((await send(48000,sample(98))).daily.used,12);
});
test('reader outage cannot corroborate a previous candidate',async t=>{
  const {send}=fixture(t);
  await send(0,sample(13,prev));
  await send(16000,sample(99));
  await send(32000,null);
  assert.equal((await send(48000,sample(99))).daily.left,null);
  assert.equal((await send(64000,sample(98))).daily.used,2);
});
test('false positives stay unconfirmed and a valid old sample clears pending evidence',()=>{
  for(const bad of [sample(99,next,null),sample(99,next+604800),sample(99,next+1000),sample(13),sample(99,next,'fixture',300),
    {...sample(99),rateLimits:{...sample(99).rateLimits,limitId:null}}]){
    const g=new Guard();
    g.update(sample(13,prev),at);
    g.update(sample(99),at+1000);
    g.update(bad,at+20000);
    g.update(sample(99),at+40000);
    assert.equal(g.state.windows[weekly].resetsAt,prev);
    g.update(sample(12,prev),at+60000);
    assert.equal(g.state.windows[weekly].available,true);
    assert.equal(g.state.windows[weekly].refill,undefined);
  }
});
test('cached, partial, out-of-order, stale and too-close evidence cannot confirm',()=>{
  const g=new Guard();
  g.update(sample(13,prev),at);
  for(const [ms,partial] of [[5000,false],[5000,false],[4000,false],[8000,false],[25000,true],[45000,false],[3800000,false]]){
    g.update(sample(99),at+ms,partial);
    assert.equal(g.state.windows[weekly].resetsAt,prev);
  }
  g.update(sample(98),at+3820000);
  assert.equal(g.state.windows[weekly].resetsAt,next);
});

test('a large refill remains detectable after heavy post-reset work, but small changes do not count',()=>{
  for(const [old,first,second,ok] of [[13,99,86,true],[13,76,72,true],[70,77,77,false],[96,97,98,false],[80,98,96,true]]){
    const g=new Guard();
    g.update(sample(old,prev),at);
    g.update(sample(first),at+16000);
    g.update(sample(second),at+32000);
    assert.equal(g.state.windows[weekly].resetsAt,ok?next:prev);
  }
});
test('malformed data breaks consecutive evidence and an account change cannot inherit the candidate',()=>{
  const g=new Guard();
  g.update(sample(13,prev),at);
  g.update(sample(99),at+16000);
  assert.throws(()=>g.update({},at+32000));
  g.update(sample(98),at+48000);
  assert.equal(g.state.windows[weekly].available,false);
  g.update(sample(98,next,'different-account'),at+64000);
  assert.equal(g.state.windows[weekly].early,undefined);
});
test('confirmed early reset leaves five-hour and credit state independent',()=>{
  const g=new Guard();
  const combined=(n,r)=>{
    const raw=sample(n,r);
    raw.rateLimits.secondary={windowDurationMins:300,usedPercent:91,resetsAt:at/1000+15000};
    raw.rateLimits.credits={hasCredits:true,unlimited:false,balance:'45'};
    return raw;
  };
  g.update(combined(13,prev),at);
  const before=g.state.windows['codex:300'].event.id;
  for(const ms of [16000,32000]){
    g.update(combined(98,next),at+ms);
    assert.equal(g.state.windows['codex:300'].event.id,before);
    assert.equal(g.state.credits.codex.available,true);
  }
  assert.equal(g.state.windows[weekly].resetsAt,next);
});

// LynxTWO's issue #5 sequence, with the fixed outcome asserted for all openings.
test('issue 5 near-full weekly refill recovers before midnight and opens tomorrow at 95',()=>{
  const t=Date.parse('2026-10-13T16:00:00Z'),prior=t/1000+5*86400,later=t/1000+7*86400;
  for(const opening of [99,98,97]){
    const g=new Guard(),r={state:g.state,accountObserved:true,bucketObserved:true};
    function observeAt(time,n,reset){
      g.update(sample(n,reset),time);
      track(r,g.state,time,true);
      return daily(r,g.state,time,'fixture-chat');
    }
    observeAt(t-60000,opening,prior);
    r.day.settings={dailyLimit:20,thresholds:[10,5],creditStep:20};
    assert.equal(observeAt(t,100,later).status,'provisional');
    const same=observeAt(t+20000,100,later);
    const tomorrow=observeAt(t+86400000,95,later);
    assert.deepEqual([same.status,tomorrow.status],['provisional','active'],'opening '+opening);
    assert.deepEqual([tomorrow.baseline,tomorrow.low,tomorrow.used,tomorrow.left],[95,95,0,20]);
  }
});
test('small refill must reach full twice with uninterrupted, fresh, matching evidence',()=>{
  for(const [first,second] of [[98,99],[99,100],[100,99],[100,98],[100,95]]){
    const g=new Guard();
    g.update(sample(98,prev),at);
    g.update(sample(first),at+1000);
    g.update(sample(second),at+21000);
    assert.equal(g.state.windows[weekly].available,false);
  }
  for(const [raw,partial] of [[sample(100,next,null)],[sample(100,next+1000)],[sample(100),true],
    [sample(100,next,'fixture',300)],[sample(100,next+604800)],[sample(99)]]){
    const g=new Guard();
    g.update(sample(99,prev),at);
    g.update(sample(100),at+1000);
    g.update(raw,at+18000,partial);
    g.update(sample(100),at+36000);
    assert.equal(g.state.windows[weekly].resetsAt,prev);
  }
  const g=new Guard();
  g.update(sample(99,prev),at);
  g.update(sample(100),at+1000);
  g.update(sample(100),at+15999);
  g.update(sample(100),at+3601001);
  assert.equal(g.state.windows[weekly].available,false);
  g.update(sample(100,next,'different-account'),at+3620000);
  assert.equal(g.state.windows[weekly].early,undefined);
});
test('doctor distinguishes insufficient increase, pending full samples and an offline reader',async t=>{
  const {send}=fixture(t);
  await send(0,sample(100,prev));
  await send(16000,sample(98,prev));
  const weak=await send(32000,sample(99));
  assert.equal(weak.daily.resetCheck,'insufficient-increase');
  assert.equal(weak.daily.left,null);
  assert.match(nextAction(weak),/increase cannot confirm/);
  assert.equal((await send(48000,sample(100))).daily.resetCheck,'awaiting-confirmation');
  const failed=await send(64000,null);
  assert.equal(failed.daily.resetCheck,undefined);
  assert.equal(failed.health,'unavailable');
  assert.equal((await send(80000,sample(100))).daily.left,null);
  const confirmed=await send(96000,sample(100));
  assert.deepEqual([confirmed.daily.used,confirmed.daily.earlyReset.priorLow],[2,98]);
  assert.equal((await send(112000,sample(95))).daily.used,7);
  const jitter=await send(128000,sample(97));
  assert.deepEqual([jitter.daily.used,jitter.daily.low],[7,95]);
});

test('a pending full refill survives midnight and a restart with no grant or invented spend',async t=>{
  const {send}=fixture(t);
  const midnight=Date.parse('2026-12-20T00:00Z')-at;
  const oldReset=(at+midnight)/1000+86400,newReset=oldReset+86400;
  await send(midnight-30000,sample(99,oldReset));
  const pending=await send(midnight-10000,sample(100,newReset));
  assert.equal(pending.daily.left,null);
  const confirmed=await send(midnight+10000,sample(100,newReset));
  assert.deepEqual([confirmed.daily.date,confirmed.daily.baseline,confirmed.daily.used],
    ['2026-12-20',100,0]);
  assert.equal((await send(midnight+30000,sample(95,newReset))).daily.used,5);
});
test('no near-full inference from missing identity, implicit bucket, partial anchor or zero rise',()=>{
  for(const [raw,partial] of [[sample(99,prev,null)],[sample(99,prev),true],
      [{...sample(99,prev),rateLimits:{...sample(99,prev).rateLimits,limitId:null}}],[sample(100,prev)]]){
    const g=new Guard();
    g.update(sample(98,prev),at);
    g.update(raw,at+1000,partial);
    g.update(sample(100),at+17000);
    g.update(sample(100),at+34000);
    assert.equal(g.state.windows[weekly].resetsAt,prev);
    assert.equal(g.state.windows[weekly].available,false);
  }
});
test('a changed account cannot spend against the previous ledger after a small refill',async t=>{
  const {send}=fixture(t);
  await send(0,sample(99,prev));
  await send(16000,sample(100));
  const changed=await send(32000,sample(100,next,'another-account'));
  assert.equal(changed.daily.left,null);
  assert.equal(changed.daily.earlyReset,undefined);
});

import child from 'node:child_process';
import {requestPolicy,changeAllowance} from '../src/plugin.mjs';
import {preview,commitDecision} from '../src/confirmation.mjs';

test('provisional total needs desktop approval and cannot refund usage or repeat',async t=>{
  const {send,dir}=fixture(t),active={data:dir,id:'fixture',version:'0.9.3'};
  const issuer='fixture-user',when=at+20000;
  await send(0,sample(98,prev));
  const report=await send(20000,sample(94));
  assert.equal(report.daily.observedReset,next);
  assert.equal(report.daily.reset,prev);
  const display=process.env.DISPLAY;
  process.env.DISPLAY=':fixture';
  t.after(()=>{if(display===undefined)delete process.env.DISPLAY;else process.env.DISPLAY=display;});
  let allow=false,calls=0;
  t.mock.method(child,'spawnSync',()=>{
    calls++;
    return allow?{status:0,stdout:'Approved'}:{status:1};
  });
  const ask=(total,kind='reconcile')=>requestPolicy(active,issuer,kind,total,()=>when);
  assert.throws(()=>changeAllowance(dir,{operation:'reconcile',authorized:true,scope:'shared',
    issuer,date:report.daily.date,used:6,low:94,baseline:98,reset:prev},when),/desktop approval/);
  await assert.rejects(ask('3'),/ledger total/);
  await assert.rejects(ask('shared 30','override'));
  await assert.rejects(ask('shared 2027-01-01T00:00:00Z','waiver'));
  assert.equal(calls,0);
  await assert.rejects(ask('6'),/Cancelled/);
  assert.equal(doctor(dir,when).daily.left,null);
  allow=true;
  await ask('6');
  await assert.rejects(ask('6'));
  assert.equal(calls,2);
  const later=await send(40000,sample(91));
  assert.deepEqual([later.daily.used,later.daily.reset,later.daily.status],[9,next,'active']);
  assert.equal(later.recovery,'backed-up');
});

test('dialog bound to current sample, old epoch return never discards provisional declines',()=>{
  const g=new Guard(),r={state:g.state,accountObserved:true,bucketObserved:true};
  const step=(ms,n,reset)=>{
    g.update(sample(n,reset),at+ms);
    track(r,g.state,at+ms,true);
    return daily(r,g.state,at+ms);
  };
  step(0,98,prev);
  step(20000,94,next);
  const args=[r,{id:'fixture',version:'0.9.3',data:'fixture'},'fixture-user'];
  const p=preview(...args,'6',at+20000,at+20000,'reconcile');
  const back=step(40000,96,prev);
  assert.equal(back.used,4);
  assert.equal(back.left,null);
  assert.throws(()=>commitDecision(...args,'reconcile','6',at+20000,at+40000,p),/changed/);
  assert.equal(step(60000,93,prev).used,5);
});

import {waiverChange} from '../src/allowance.mjs';
test('provisional tracking preserves withdrawal and counts declines through original deadline once',()=>{
  const g=new Guard(),r={state:g.state,accountObserved:true,bucketObserved:true};
  const old=at/1000+60,later=old+86400;
  const step=(ms,n,reset)=>{
    g.update(sample(n,reset),at+ms);
    track(r,g.state,at+ms,true);
    return daily(r,g.state,at+ms);
  };
  step(0,98,old);
  waiverChange(r,'fixture-user','shared 2026-12-20T01:00:00Z',at,true);
  assert.equal(step(20000,94,later).waivers.length,1);
  waiverChange(r,'fixture-user','shared withdraw',at+20000,true);
  const d=step(61000,91,later);
  assert.equal(d.waivers,undefined);
  assert.deepEqual([d.status,d.used,d.left],['provisional',7,null]);
  assert.equal(step(80000,89,later).used,9);
});
