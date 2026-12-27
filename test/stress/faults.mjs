import test from 'node:test';
import assert from 'node:assert/strict';
import {setTimeout as wait} from 'node:timers/promises';
import {DatabaseSync} from 'node:sqlite';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {observe,changeAllowance,doctor} from '../../src/plugin.mjs';

process.env.TZ='UTC';
const base=Date.parse('2026-12-13T12:00Z'),reset=base/1000+86400;
const root='root-test',peer='peer-test';
const raw=(remaining,epoch=reset,accountId='account-one')=>({
  accountId,rateLimits:{limitId:'codex',planType:'prolite',
    primary:{usedPercent:100-remaining,windowDurationMins:10080,resetsAt:epoch}}
});
function setup(t){
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'fg-faults-'));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true,maxRetries:5}));
  const messages=[];
  let time=base;
  return {dir,messages,report:()=>doctor(dir,time,root),
    override:()=>changeAllowance(dir,{issuer:root,date:'2026-12-13',authorized:true,scope:'thread',limit:20},time),
    send(ms,data,id=root,options={}){
      time=base+ms;
      return observe({hook_event_name:'PostToolUse',session_id:id},{
        dir,initialize:true,now:()=>base+ms,read:async()=>data,
        deliver:async msg=>messages.push(msg.hookSpecificOutput.additionalContext),...options});
    }};
}

test('one premature weekly reset cannot poison the following valid week of telemetry',async t=>{
  const {send,report,messages}=setup(t);
  await send(0,raw(69));
  await send(16000,raw(4,reset+604800));
  assert.equal(report().daily.status,'unknown');
  await send(32000,raw(58));
  assert.equal(report().daily.used,11);
  assert.equal(report().daily.left,4);
  assert.equal(messages.length,2);
  assert.match(messages[0],/unavailable/);
  assert.match(messages[1],/4 points left.*[\s\S]*restored/);
});

test('missing reset cannot erase the anchor or allow an obsolete snapshot',async t=>{
  const {send,report,messages}=setup(t);
  await send(0,raw(69));
  await send(16000,raw(63,null));
  assert.equal(report().daily.left,null);
  await send(32000,raw(2,reset-3600));
  assert.equal(messages.length,1);
  assert.match(messages[0],/unavailable/);
  assert.doesNotMatch(messages[0],/Weekly/);
  await send(48000,raw(60));
  assert.equal(report().daily.used,9);
});

test('rolling the clock backwards cannot replay a future warning to another session',async t=>{
  const {send,messages,report}=setup(t);
  await send(0,raw(10));
  await send(-60000,raw(80),peer);
  assert.equal(messages.length,2);
  assert.match(messages[1],/unavailable/);
  assert.doesNotMatch(messages[1],/Weekly/);
  assert.equal(report().daily.left,null);
  await send(20000,raw(9),peer);
  assert.equal(messages.length,3);
  assert.match(messages[2],/Weekly[\s\S]*restored/);
});

test('reset during cache lifetime demands a new sample on the next boundary',async t=>{
  const {send,report}=setup(t);
  const end=base/1000+10;
  await send(0,raw(40,end));
  await send(11000,raw(98,reset));
  assert.equal(report().daily.left,13);
  assert.equal(report().windows[0].remaining,98);
});

test('partial account switch cannot silently restore the original spending authorization',async t=>{
  const {send,report,override}=setup(t);
  await send(0,raw(69));
  override();
  await send(16000,{accountId:'other-account',rateLimits:{limitId:'codex',credits:{balance:'100',hasCredits:true}}});
  await send(32000,raw(63));
  assert.equal(report().daily.status,'unknown');
  assert.equal(report().daily.left,null);
});

test('shadow and advisory receipts remain independent through alternating sessions',async t=>{
  const {send,messages}=setup(t);
  await send(0,raw(35));
  await send(16000,raw(20),root,{deliver:undefined});
  await send(17000,raw(20));
  await send(18000,raw(20),root,{deliver:undefined});
  await send(19000,raw(20));
  assert.equal(messages.length,1);
  assert.match(messages[0],/Weekly.*20%/);
  assert.match(messages[0],/0 points left/);
});

test('a stalled output must release the writer by deadline and allow a retry',async t=>{
  const {send,messages}=setup(t);
  await send(0,raw(69));
  const start=performance.now();
  await assert.rejects(send(16000,raw(54),root,{budget:150,deliver:()=>wait(650)}),/output-timeout/);
  assert.ok(performance.now()-start<450);
  await send(17000,raw(54));
  assert.equal(messages.length,1);
});

test('corrupt daily counters cannot manufacture spendable allowance',async t=>{
  const {send,report,dir,override}=setup(t);
  await send(0,raw(69));
  const db=new DatabaseSync(path.join(dir,'shadow.sqlite'));
  db.exec("UPDATE cache SET body=json_set(body,'$.day.carry',-50)");
  db.close();
  assert.equal(report().daily?.left??null,null);
  assert.notEqual(report().health,'healthy');
  assert.throws(override);
});

test('migration preserves old acknowledgements and per-thread permissions across rollback and retry',async t=>{
  const {dir,send,override,report,messages}=setup(t);
  await send(0,raw(20));
  override();
  const db=new DatabaseSync(path.join(dir,'shadow.sqlite'));
  try{
    const old=JSON.parse(db.prepare('SELECT body FROM cache WHERE id=1').get().body);
    old.state.sessions[root]=JSON.parse(db.prepare('SELECT body FROM recipients WHERE id=?').get(root).body);
    db.prepare('UPDATE cache SET body=? WHERE id=1').run(JSON.stringify(old));
    db.exec('DROP TABLE recipients');
  }finally{db.close();}
  await assert.rejects(send(1000,raw(20),peer,{deliver:async()=>{throw Error('pipe failure')}}));
  await send(2000,raw(20),root);
  assert.equal(messages.length,1);
  assert.equal(report().daily.limit,20);
  await send(3000,raw(20),peer);
  assert.equal(messages.length,2);
});

test('another week on the same account still warns after premature epoch noise',async t=>{
  const {send,messages,report}=setup(t);
  const end=base/1000+120;
  await send(0,raw(9,end));
  await send(20000,raw(95,reset));
  await send(40000,raw(9,end));
  await send(130000,raw(9,reset));
  assert.equal(messages.filter(x=>x.includes('Weekly')).length,2);
  // Fresh weekly coverage returns, but the unobserved interval remains.
  assert.equal(messages.filter(x=>x.includes('restored')).length,0);
  assert.equal(messages.filter(x=>x.includes('provisional')).length,1);
  assert.equal(report().coverage.weekly,'fresh');
  assert.equal(report().daily.left,null);
  assert.equal(report().daily.used,91);
});

test('an unrelated shared grant cannot reissue identical advice for a larger thread grant',async t=>{
  const {send,messages,dir,override}=setup(t);
  await send(0,raw(69));
  override();
  await send(16000,raw(54));
  changeAllowance(dir,{issuer:peer,date:'2026-12-13',scope:'shared',authorized:true,limit:18},base+17000);
  await send(18000,raw(54));
  assert.equal(messages.length,1);
});

test('same displaced period crossing the old deadline cannot repeat a warning or a charge',async t=>{
  const {send,messages,report}=setup(t);
  await send(0,raw(26,base/1000+120));
  await send(20000,raw(9,reset));
  await send(130000,raw(8,reset));
  assert.equal(messages.filter(x=>x.includes('Weekly')).length,1);
  assert.equal(report().daily.used,18);
  assert.equal(report().daily.status,'provisional');
});
