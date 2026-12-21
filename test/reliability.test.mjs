import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {DatabaseSync} from 'node:sqlite';
import {spawnSync} from 'node:child_process';
import {observe,doctor} from '../src/plugin.mjs';
import {summary,shareReport} from '../src/diagnostics.mjs';
import {recordMetric,reliability,startTiming,setDiagnostics} from '../src/reliability.mjs';

process.env.TZ='America/New_York';
const at=Date.UTC(2026,11,20,12),id='fixture-private-recipient';
const sample={accountId:'private-account',rateLimits:{limitId:'codex',planType:'pro',
  primary:{windowDurationMins:10080,usedPercent:30,resetsAt:at/1000+604800}}};
function fixture(t){
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'fg-reliability-'));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true,maxRetries:4}));
  const messages=[];
  const send=(offset,fail=false,who=id,extra={})=>observe({session_id:who,hook_event_name:'PostToolUse'},
    {dir,initialize:true,now:()=>at+offset,read:async()=>{
      if(fail)throw Error('quota-timeout');
      return sample;
    },deliver:async x=>messages.push([who,x.hookSpecificOutput.additionalContext]),...extra});
  return {dir,messages,send,report:(offset=0)=>doctor(dir,at+offset,id,{details:true})};
}
test('isolated timeout stays quiet and cached hooks never inflate refresh counts',async t=>{
  const {send,report,messages}=fixture(t);
  await send(0);
  await send(16000,true);
  await send(17000,true);
  assert.equal(report(17000).health,'unavailable');
  assert.equal(report(17000).reliability.consecutiveFailures,1);
  await send(32000);
  const stats=report(32000).reliability;
  assert.equal(stats.today.attempts,3);
  assert.equal(stats.today.successes,2);
  assert.equal(stats.today.failures['quota-timeout'],1);
  assert.equal(stats.today.recoveries,1);
  assert.equal(stats.today.longestOutageMs,16000);
  assert.equal(stats.lastSuccess,at+32000);
  assert.equal(stats.events,undefined);
  assert.deepEqual(messages,[]);
});
test('repeated timeout warns once per affected recipient and recovers once',async t=>{
  const {send,messages,report}=fixture(t);
  await send(0);
  await send(16000,true);
  await send(32000,true);
  await send(33000,true,'other-reader');
  await send(48000,true);
  assert.equal(report(49000).reliability.outageMs,33000);
  await send(64000);
  await send(65000,false,'other-reader');
  await send(66000,false,'unaffected-reader');
  await send(67000);
  assert.deepEqual(messages.map(([who])=>who),[id,'other-reader',id,'other-reader']);
  assert.match(messages[0][1],/unavailable/);
  assert.match(messages[2][1],/restored/);
  assert.equal(report(67000).reliability.today.recoveries,1);
});
test('timeout without usable coverage warns immediately',async t=>{
  for(const prior of [true,false]){
    const {send,messages}=fixture(t);
    if(prior)await send(0);
    await send(100000,true);
    assert.equal(messages.length,1);
    assert.match(messages[0][1],/unavailable/);
  }
});
test('rolling reliability uses local calendar dates, bounded timing bins and no phantom days',t=>{
  const {dir}=fixture(t);
  for(let i=0;i<40;i++)recordMetric(dir,at-(39-i)*86400000,{elapsedMs:100});
  for(let i=0;i<18;i++)recordMetric(dir,at,{elapsedMs:100});
  recordMetric(dir,at,{elapsedMs:1700,reason:'quota-timeout'});
  const r=reliability(dir,at);
  assert.equal(r.days.length,30);
  assert.equal(r.today.attempts,20);
  assert.equal(r.today.averageMs,180);
  assert.equal(r.today.p95UpperMs,100);
  assert.equal(r.today.maxMs,1700);
  assert.equal(r.today.successPercent,95);
  assert.equal(reliability(dir,at+86400000).today.successPercent,null);
  assert.equal(reliability(dir,at+31*86400000).days.length,0);
  const midnight=Date.UTC(2027,2,15,4);
  for(const now of [midnight-1,midnight])recordMetric(dir,now,{elapsedMs:83});
  assert.deepEqual(reliability(dir,midnight).days.map(d=>d.date),['2027-03-14','2027-03-15']);
});
test('details require explicit temporary consent, redact input and never enter support exports',async t=>{
  const {dir,send,report}=fixture(t);
  await send(0);
  assert.equal(startTiming(dir,at),undefined);
  assert.throws(()=>setDiagnostics(dir,'yes',at));
  setDiagnostics(dir,'on',at);
  const timing=startTiming(dir,at);
  for(let i=0;i<110;i++)recordMetric(dir,at+i,{elapsedMs:80,timing:{...timing,stage:'connect',connect:33,secret:id}});
  await send(16000,false,id,{read:async(_,timing)=>{
    timing.stage='quota';timing.quota=23;throw Error('private-account');
  }});
  const data=report(16000);
  assert.equal(data.reliability.events.length,100);
  assert.equal(data.reliability.events.at(-1).quota,23);
  assert.equal(data.reliability.today.failures['quota-read'],1);
  assert.doesNotMatch(JSON.stringify(data.reliability),/private-account|fixture-private-recipient/);
  assert.equal(doctor(dir,at+16000,id).reliability.events,undefined);
  assert.equal(summary(data).reliability.events,undefined);
  assert.equal(shareReport(summary(data)).reliability,undefined);
  assert.equal(reliability(dir,at+3600000,true).events,undefined);
  recordMetric(dir,at+3600001,{elapsedMs:1});
  assert.equal(startTiming(dir,at+3600001),undefined);
  setDiagnostics(dir,'on',at+3600100);
  setDiagnostics(dir,'off',at+3600200);
  assert.equal(reliability(dir,at+3600200,true).events,undefined);
});
test('lock and delivery failures are separate from quota failures',async t=>{
  const {dir,send,report}=fixture(t);
  await send(0);
  const db=new DatabaseSync(path.join(dir,'shadow.sqlite'));
  try{
    db.exec('BEGIN IMMEDIATE');
    await assert.rejects(send(1000,false,id,{budget:60}),/lock-timeout/);
  }finally{db.close();}
  await assert.rejects(send(16000,false,id,{read:async()=>({...sample,rateLimits:{...sample.rateLimits,
    primary:{...sample.rateLimits.primary,usedPercent:90}}}),deliver:async()=>{throw Error('no pipe');}}),/no pipe/);
  const r=report(16000);
  assert.equal(r.daily.used,60);
  assert.equal(r.reliability.today.attempts,2);
  assert.equal(r.reliability.today.successes,2);
  assert.equal(r.reliability.today.failures.output,1);
  assert.equal(r.reliability.today.failures['lock-timeout'],1);
});
test('broken metrics store cannot prevent accounting or invent successful reads',async t=>{
  const {dir,send,report}=fixture(t);
  fs.writeFileSync(path.join(dir,'reliability.sqlite'),'invalid store');
  await send(0);
  const r=report();
  assert.equal(r.reliability.status,'unavailable');
  assert.equal(r.reliability.missedRefreshWrites,1);
  assert.equal(r.reliability.missedByBuild[0].count,1);
  assert.equal(r.daily.baseline,70);
});
test('profile diagnostic switch survives process restarts and rejects extra arguments',t=>{
  const original=fixture(t).dir;
  const dir=path.join(original,'alias');
  const real=path.join(original,'real');
  fs.mkdirSync(real);
  fs.symlinkSync(real,dir,process.platform==='win32'?'junction':'dir');
  const cache=path.join(dir,'plugins/cache/lab/fuel-guard-preview/0.8.7');
  const data=path.join(dir,'plugins/data/fuel-guard-preview-lab');
  fs.mkdirSync(data,{recursive:true});
  fs.cpSync('src',cache,{recursive:true});
  fs.mkdirSync(path.join(cache,'.codex-plugin'));
  fs.writeFileSync(path.join(cache,'.codex-plugin/plugin.json'),JSON.stringify({name:'fuel-guard-preview',version:'0.8.7'}));
  new DatabaseSync(path.join(data,'shadow.sqlite')).close();
  const run=(...args)=>spawnSync(process.execPath,[path.join(cache,'plugin.mjs'),'diagnostics','--profile',...args],
    {env:{...process.env,CODEX_HOME:dir,PLUGIN_DATA:data},encoding:'utf8',timeout:5000});
  assert.notEqual(run('on','extra').status,0);
  assert.ok(JSON.parse(run('on').stdout).detailsUntil>Date.now());
  assert.equal(startTiming(data,Date.now()),undefined); // separate development build
  const installed=spawnSync(process.execPath,[path.join(cache,'plugin.mjs'),'doctor','--profile','--read-only'],
    {env:{...process.env,CODEX_HOME:dir,PLUGIN_DATA:data},encoding:'utf8',timeout:5000});
  assert.ok(JSON.parse(installed.stdout).reliability.detailsUntil>Date.now());
  assert.equal(JSON.parse(run('off').stdout).detailsUntil,null);
  assert.equal(startTiming(data,Date.now()),undefined);
});

test('same day upgrade retains separate aggregates without inheriting diagnostic consent',t=>{
  const {dir}=fixture(t);
  setDiagnostics(dir,'on',at);
  recordMetric(dir,at,{elapsedMs:15});
  const db=new DatabaseSync(path.join(dir,'reliability.sqlite'));
  db.exec("UPDATE metrics SET body=json_set(body,'$.version','0.9.0')");
  db.close();
  assert.equal(startTiming(dir,at),undefined);
  recordMetric(dir,at+1,{reason:'quota-timeout',elapsedMs:35,timing:{stage:'connect'}});
  const stats=reliability(dir,at+2,true);
  assert.equal(stats.today.failureStages.connect,1);
  assert.equal(stats.today.attempts,1);
  assert.equal(stats.previousBuilds[0].days[0].successes,1);
  assert.equal(stats.events,undefined);
  assert.equal(reliability(dir,at+31*86400000).previousBuilds.length,0);
});
