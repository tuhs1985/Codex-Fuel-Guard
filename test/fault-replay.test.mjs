import test from 'node:test';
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
      assert.equal(doctor(dir,now).daily.used,0); // uncommitted callback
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
