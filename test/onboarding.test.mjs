import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {discoverCodex} from '../src/discovery.mjs';
import {observe,doctor,changeAllowance} from '../src/plugin.mjs';
import {localDay} from '../src/allowance.mjs';

const root='first-install-owner';
function setup(t){
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'fuel first use '));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true,maxRetries:3}));
  let now=Date.now();
  const reset=Math.floor(now/1000)+604800;
  const report=()=>doctor(dir,now,root),out=[];
  return {dir,report,out,reset,tick:ms=>now+=ms,
    set:(changes,extra={})=>changeAllowance(dir,{issuer:root,authorized:true,date:localDay(now),operation:'configure',changes,...extra},now),
    send:(id=root,hook='UserPromptSubmit',end=reset)=>observe({session_id:id,hook_event_name:hook},{
      dir,now:()=>now,deliver:async m=>out.push(m.hookSpecificOutput.additionalContext),
      read:async()=>({rateLimits:{limitId:'codex',planType:'pro',primary:{usedPercent:30,windowDurationMins:10080,resetsAt:end}}})})};
}
test('only absolute executable paths, including PATH-only desktop CLI',t=>{
  const {dir}=setup(t);
  const file=process.platform==='win32'?path.join(dir,'codex.exe'):'/usr/local/bin/codex';
  // Simulated existence only. Never create an executable in a system directory.
  const env={PATH:['','relative',dir].join(path.delimiter)};
  // Simulate only this fallback. On macOS a present app bundle wins first.
  assert.equal(discoverCodex({env,exists:candidate=>candidate===file}),file);
  assert.throws(()=>discoverCodex({env:{PATH:''},exists:()=>false}),{code:'CODEX_NOT_FOUND'});
});
test('desktop PATH wins over an old build, then redirected AppData remains usable',{skip:process.platform!=='win32'},t=>{
  const {dir}=setup(t);
  const env={ProgramFiles:path.join(dir,'Program Files'),LOCALAPPDATA:path.join(dir,'redirected')};
  const old=path.join(env.LOCALAPPDATA,'OpenAI','Codex','bin','old','codex.exe');
  const desktop=path.join(env.ProgramFiles,'WindowsApps','OpenAI.Codex_fixture','app','resources','codex.exe');
  for(const f of [old,desktop]){
    fs.mkdirSync(path.dirname(f),{recursive:true});
    fs.writeFileSync(f,'fixture');
  }
  env.PATH=path.dirname(desktop);
  if(process.platform==='win32')assert.equal(discoverCodex({env}),desktop);
  env.PATH='';
  assert.equal(discoverCodex({env}),old);
});
test('before the first hook configure creates nothing',t=>{
  const {dir,set,report}=setup(t);
  assert.throws(()=>set({creditStep:50}),/prompt or tool/i);
  assert.deepEqual(fs.readdirSync(dir),[]);
  assert.equal(report().health,'unobserved');
});
test('unusable data location surfaces even without a receipt directory',async t=>{
  const {dir}=setup(t);
  const file=path.join(dir,'blocked');
  fs.writeFileSync(file,'untouched');
  let message;
  await assert.rejects(observe({session_id:root,hook_event_name:'SessionStart'},
    {dir:file,deliver:async m=>message=m.hookSpecificOutput.additionalContext}));
  assert.match(message,/Storage unavailable/);
  assert.equal(doctor(file).health,'storage-unavailable');
  assert.equal(fs.readFileSync(file,'utf8'),'untouched');
});
test('missing reset or work event prevents ready status',async t=>{
  for(const [event,reset] of [['SessionStart',undefined],['UserPromptSubmit',null]]){
    const {send,report,set}=setup(t);
    await send(root,event,reset);
    assert.equal(report().health,'degraded');
    assert.equal(report().daily.status,'uninitialized');
    assert.throws(()=>set({creditStep:50}),/prompt or tool/i);
  }
});
test('stale configuration is rejected without changing preferences',async t=>{
  const {send,set,tick,report}=setup(t);
  await send();tick(100000);
  assert.throws(()=>set({dailyLimit:9}),/fresh/i);
  assert.equal(report().settings.dailyLimit,null);
});
test('lost settings stay unconfigured across days and reach each chat once',async t=>{
  const {send,set,reset,report,dir,out,tick}=setup(t);
  await send();set({dailyLimit:10});
  set(null,{operation:'reconcile',baseline:70,used:0,scope:'shared',reset});
  assert.equal(report().daily.left,10);
  for(const f of ['shadow.sqlite','daily-recovery.json'])fs.unlinkSync(path.join(dir,f));
  out.length=0;
  await send();await send();await send('other-install-owner');await send('other-install-owner');
  assert.equal(out.length,2);
  assert.ok(out.every(m=>/ledger/i.test(m)));
  tick(86400000);await send();
  assert.equal(report().health,'degraded');
  assert.equal(report().daily.status,'unconfigured');
  set({dailyLimit:null});
  assert.equal(report().daily.status,'disabled');
  assert.equal(report().health,'healthy');
});
