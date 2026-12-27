import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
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
  assert.equal(r.health,'healthy');
  assert.deepEqual([r.daily.used,r.daily.low,r.daily.reset],[89,98,next]);
  assert.equal(r.daily.earlyReset.priorLow,13);
  assert.equal((await send(66000,sample(13,prev))).daily.left,null);
  const later=await send(83000,sample(19));
  assert.equal(later.daily.used,168);
  assert.ok(later.history.some(x=>x.at===at+83000&&x.threshold===20));
});
test('small weekly refill stays blocked across midnight and is distinct from a reader failure',async t=>{
  for(const opening of [98,99]){
    const {send}=fixture(t);
    await send(0,sample(opening,prev));
    await send(16000,sample(100));
    const same=await send(36000,sample(100));
    assert.equal(same.daily.status,'unknown');
    assert.equal(same.daily.resetCheck,'insufficient-increase');
    const tomorrow=await send(86400000,sample(95));
    assert.equal(tomorrow.daily.status,'uninitialized');
    assert.equal(tomorrow.daily.left,null);
    assert.equal(tomorrow.coverage.weekly,'unavailable');
    assert.equal(tomorrow.daily.resetCheck,'insufficient-increase');
    const outage=await send(86420000,null);
    assert.equal(outage.reason,'quota-read');
    assert.equal(outage.daily.resetCheck,undefined);
    assert.equal((await send(86440000,sample(95))).daily.resetCheck,'insufficient-increase');
    assert.equal((await send(86460000,sample(95,prev))).daily.resetCheck,undefined);
  }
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
