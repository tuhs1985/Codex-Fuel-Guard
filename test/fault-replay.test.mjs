import test from 'node:test';
import {spawnSync} from 'node:child_process';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {AppServer} from '../src/protocol.mjs';
import {doctor,observe} from '../src/plugin.mjs';
import fixture from './fixtures/reset-replay.json' with {type:'json'};

process.env.TZ='UTC';
test('timed out read, malformed reply and late response cannot satisfy the next read',async t=>{
  t.mock.timers.enable({apis:['setTimeout']});
  const rpc=new AppServer(),sent=[];
  rpc.send=x=>sent.push(x);
  const method='account/rateLimits/read';
  const timeout=assert.rejects(rpc.rpc(method),/timeout/);
  t.mock.timers.tick(10001);
  await timeout;
  const next=rpc.rpc(method);
  rpc.receive('{');
  rpc.receive(JSON.stringify({id:sent[0].id,result:'old'}));
  assert.equal(rpc.pending.size,1);
  rpc.receive(JSON.stringify({id:sent[1].id,result:'fresh'}));
  assert.equal(await next,'fresh');
  assert.deepEqual(sent.map(x=>x.method),[method,method]);
  rpc.send=()=>{throw Error('broken pipe');};
  await assert.rejects(rpc.rpc(method),/broken pipe/);
  assert.equal(rpc.pending.size,0);
});

test('replay weekly reset across persistent hook calls with a lost delivery response',async t=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'fg-replay-'));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true,maxRetries:3}));
  let lost=false;
  for(const [offset,left,period,used] of fixture.steps){
    const now=Date.parse('2026-12-19T22:33:00Z')+offset;
    const raw={accountId:'fixture',rateLimits:{limitId:'codex',planType:'pro',
      primary:{windowDurationMins:10080,resetsAt:[1798261057,1798322317][period],usedPercent:100-left}}};
    const send=()=>observe({session_id:'fixture-reader',hook_event_name:'PostToolUse'},
        {dir,initialize:true,now:()=>now,read:async()=>raw,deliver:async()=>{
          if(offset===16000&&!lost){lost=true;throw Error('lost delivery');}
        }});
    if(offset===16000){
      await assert.rejects(send(),/lost delivery/);
      assert.equal(doctor(dir,now).daily.used,87);
      continue; // the next sample belongs to a new week
    }
    await send();
    const report=doctor(dir,now);
    if(used===null)assert.equal(report.daily.left,null);
    else assert.equal(report.daily.used,used);
  }
  assert.ok(lost);
});
import {snapshot} from '../src/plugin.mjs';
test('monitoring snapshot only requests quota and closes transport',async t=>{
  const home=fs.mkdtempSync(path.join(os.tmpdir(),'fg-offline-'));
  const bin=path.join(home,'.local','bin');
  const cwd=process.cwd();
  const project=path.join(home,'project');
  fs.mkdirSync(project);
  const prior={HOME:process.env.HOME,PATH:process.env.PATH};
  t.after(()=>{
    process.chdir(cwd);
    for(const [key,value] of Object.entries(prior)){
      if(value==null)delete process.env[key];
      else process.env[key]=value;
    }
    fs.rmSync(home,{recursive:true,force:true,maxRetries:3});
  });
  fs.mkdirSync(bin,{recursive:true});
  fs.writeFileSync(path.join(bin,process.platform==='win32'?'codex.exe':'codex'),'',{mode:0o755});
  process.chdir(project);
  process.env.HOME=home;
  process.env.PATH=bin;
  const calls=[];
  t.mock.method(AppServer.prototype,'connect',async()=>calls.push('connect'));
  t.mock.method(AppServer.prototype,'rpc',async method=>calls.push(method));
  t.mock.method(AppServer.prototype,'close',()=>calls.push('close'));
  await snapshot(new AbortController().signal);
  assert.deepEqual(calls,['connect','account/rateLimits/read','close']);
});

const base=Date.UTC(2026,11,19,12);
function account(left,reset=base/1000+120){
  return {accountId:'fixture',rateLimits:{limitId:'codex',planType:'pro',
    primary:{windowDurationMins:10080,resetsAt:reset,usedPercent:100-left}}};
}
async function setup(t){
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'fg-durable-'));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true,maxRetries:4}));
  const send=(offset,raw,deliver,id='fixture-main',extra={})=>observe(
    {session_id:id,hook_event_name:'PostToolUse'},
    {dir,initialize:true,now:()=>base+offset,read:async()=>raw,deliver,...extra});
  await send(0,account(35),async()=>{});
  return {dir,send};
}
test('crash in warning callback preserves spend across scheduled reset without a retry',async t=>{
  const {dir,send}=await setup(t);
  const script="import {observe} from './src/plugin.mjs';await observe({session_id:'fixture-main',hook_event_name:'PostToolUse'},"+
    "{dir:process.argv[1],now:()=>"+(base+16000)+",read:async()=>("+JSON.stringify(account(20))+"),deliver:async()=>process.exit(37)});";
  const child=spawnSync(process.execPath,['--input-type=module','-e',script,dir],{timeout:15000,encoding:'utf8'});
  assert.equal(child.status,37,child.stderr);
  assert.equal(doctor(dir,base+16000).daily.used,15);
  assert.equal(JSON.parse(fs.readFileSync(path.join(dir,'daily-recovery.json'))).day.low,20);
  const messages=[];
  await send(130000,account(99,base/1000+604900),msg=>messages.push(msg));
  assert.equal(doctor(dir,base+130000).daily.used,16);
  assert.equal(messages.length,1);
  assert.doesNotMatch(messages[0].hookSpecificOutput.additionalContext,/Weekly.*Pace/);
});
test('timed out warning retains spend and concurrent retries deliver once per recipient',async t=>{
  const {dir,send}=await setup(t);
  await assert.rejects(send(16000,account(20),()=>new Promise(()=>{}),'fixture-main',{budget:350}),/output-timeout/);
  assert.equal(doctor(dir,base+16000).daily.used,15);
  const deliveries=[];
  await Promise.all(Array.from({length:12},(_,i)=>{
    const id=i%2?'fixture-main':'fixture-peer';
    return send(17000,account(2),async msg=>{
      assert.match(msg.hookSpecificOutput.additionalContext,/Weekly.*Pace.*\n.*authorization/);
      deliveries.push(id);
    },id);
  }));
  assert.deepEqual(deliveries.sort(),['fixture-main','fixture-peer']);
  assert.equal(doctor(dir,base+17000).daily.used,15);
});

test('first failed warning leaves a readable baseline without claiming successful output',async t=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'fg-first-'));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true,maxRetries:3}));
  const id='fixture-first';
  await assert.rejects(observe({session_id:id,hook_event_name:'PostToolUse'},
    {dir,initialize:true,now:()=>base,read:async()=>account(10),
      deliver:async()=>{throw Error('first output lost');}}),/first output lost/);
  const report=doctor(dir,base,id);
  assert.equal(report.daily.baseline,10);
  assert.equal(report.health,'degraded');
  assert.equal(report.observation.status,'unobserved');
  assert.deepEqual(report.history,[]);
});

test('successful cached retry backs up the daily receipt before primary loss',async t=>{
  const {dir,send}=await setup(t);
  const messages=[];
  const deliver=async msg=>messages.push(msg.hookSpecificOutput.additionalContext);
  await assert.rejects(send(16000,account(20),async()=>{throw Error('pipe lost');}),/pipe lost/);
  await send(17000,account(20),deliver);
  fs.unlinkSync(path.join(dir,'shadow.sqlite'));
  await send(33000,account(20),deliver);
  assert.equal(doctor(dir,base+33000).daily.used,15);
  assert.equal(messages.filter(text=>text.includes('0 points left')).length,1);
});
