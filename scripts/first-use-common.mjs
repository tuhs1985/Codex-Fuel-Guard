import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';

export const fixtureId='fixture-owner';
export const hash=f=>createHash('sha256').update(fs.readFileSync(f)).digest('hex');
export const fixtureReading=reset=>({rateLimits:{limitId:'codex',planType:'pro',
  primary:{windowDurationMins:10080,usedPercent:30,resetsAt:reset}}});

export function verifyRegistration(hooks,skills,launcher){
  assert.deepEqual(skills,['fuel-configure','fuel-doctor','fuel-override','fuel-status']);
  assert.deepEqual(hooks.map(h=>h.eventName).sort(),['postToolUse','sessionStart','userPromptSubmit']);
  for(const h of hooks){
    assert.ok(h.enabled&&h.trustStatus==='untrusted');
    assert.ok(h.command.replaceAll('\\','/').includes(launcher.replaceAll('\\','/')),h.command);
  }
}

export function restrictedPreview(target,status,call){
  const original=hash(path.join(target,'shadow.sqlite'));
  assert.throws(()=>fs.writeFileSync(path.join(target,'canary'),'fixture'),/EACCES|EPERM|EROFS/);
  const restricted=status('--read-only');
  assert.equal(restricted.readMode,'verified-copy',JSON.stringify(restricted));
  const setup=JSON.parse(call('setup'));
  assert.equal(setup.daily.left,null);
  assert.equal(setup.coverage.fiveHour,'not-applicable');
  assert.equal(setup.hooks.handlers.length,3);
  assert.equal(JSON.parse(call('report')).plugin,setup.installation.version);
  assert.match(JSON.parse(call('preview-test')).confirmation,/^Fuel Guard test /);
  const confirmation=JSON.parse(call('preview','creditStep=5','dailyLimit=15','weeklyThresholds=35,15,5')).confirmation;
  assert.equal(hash(path.join(target,'shadow.sqlite')),original);
  assert.equal(restricted.settings.creditStep,25);
  return confirmation;
}

// Invoke the installed commands only in an isolated, signed-out fixture. The
// caller supplies fake readings and a local copy. This cannot establish trust.
export async function rehearseKit({observe,data,call,invoke}){
  assert.equal(JSON.parse(call('setup')).health,'unobserved');
  const reset=Math.floor(Date.now()/1000)+86400;
  const seed=async()=>observe({session_id:fixtureId,hook_event_name:'UserPromptSubmit'},
    {dir:data,read:async()=>fixtureReading(reset)});
  await seed();
  const status=()=>JSON.parse(call('status','--read-only'));
  for(const event of ['SessionStart','UserPromptSubmit','PostToolUse'])invoke(event);
  assert.equal(status().daily.status,'unconfigured');
  const save=JSON.parse(call('preview','dailyLimit=off','creditStep=5'));
  assert.equal(status().settings.creditStep,25);
  assert.match(invoke('UserPromptSubmit',save.confirmation),/confirmation accepted/);
  await seed(); // Changing the credit interval invalidates cached quota.
  const before=status();
  assert.equal(before.settings.creditStep,5);
  assert.equal(before.daily.status,'disabled');
  const p=JSON.parse(call('preview-test','gap'));
  assert.match(invoke('UserPromptSubmit',p.confirmation),/Test armed/);
  assert.doesNotMatch(invoke('PostToolUse','','kit-peer-project'),/SYNTHETIC/);
  const first=invoke('PostToolUse');
  assert.match(first,/SYNTHETIC.*21% to 4%.*checkpoint/i);
  assert.equal(first.match(/SYNTHETIC/g).length,1);
  assert.doesNotMatch(invoke('PostToolUse'),/SYNTHETIC/);
  const result=status();
  assert.deepEqual(result.windows,before.windows);
  assert.deepEqual(result.daily,before.daily);
  assert.equal(result.deliveryTest.scenario,'gap');
  assert.equal(result.deliveryTest.output,'written');
  assert.equal(result.deliveryTest.receipt,'unverified');
  const report=JSON.parse(call('report'));
  assert.equal(report.test,'written');
  assert.equal(report.receipt,'unverified');
  assert.ok(!JSON.stringify(report).includes(fixtureId));
  return result;
}
