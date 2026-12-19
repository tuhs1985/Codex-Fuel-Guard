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
