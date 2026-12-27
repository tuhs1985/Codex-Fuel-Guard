import test from 'node:test';
import assert from 'node:assert/strict';
import {track,daily,dailyWarning,waiverChange} from '../src/allowance.mjs';

process.env.TZ='America/New_York';
const at=Date.parse('2027-03-13T23:00:00-05:00');
const until='2027-03-15T16:30:00Z',end=Date.parse(until);
const id='issuer-main',worker='worker-task';
function sample(r,t,n,account='A',reset=end/1000+3600){
  const state=r.state={account,lastSample:t,windows:{'codex:10080':{
    remaining:n,available:true,resetsAt:reset,seenAt:t}}};
  track(r,state,t,true);
  return daily(r,state,t,id);
}
function start(){
  const r={accountObserved:true,bucketObserved:true};
  sample(r,at,80);
  waiverChange(r,id,'shared '+until,at,true);
  return r;
}
test('DST weekend, restart, two midnights, usage, exact expiry and one warning',()=>{
  const r=JSON.parse(JSON.stringify(start()));
  const next=at+3600000;
  assert.equal(sample(r,next,74).baseline,74);
  assert.equal(daily(r,r.state,next,worker).status,'waived');
  assert.equal(sample(r,next+1000,50).used,24);
  assert.equal(sample(r,end-2000,49).used,0);
  assert.equal(sample(r,end-1000,22).status,'waived');
  assert.equal(dailyWarning(r,r.state,end-1,worker).key,'daily-waiver');
  assert.equal(daily(r,r.state,end,worker).status,'limit-reached');
  assert.equal(daily(r,r.state,end,worker).used,27);
  assert.equal(dailyWarning(r,r.state,end,worker).threshold,0);
  assert.equal(dailyWarning(r,r.state,end,worker),undefined);
});
test('issuer-only withdrawal after skipped day leaves a narrower waiver intact',()=>{
  const r=start();
  waiverChange(r,id,'thread '+until,at,true);
  sample(r,end-5000,60);
  assert.throws(()=>waiverChange(r,worker,'shared withdraw',end-5000,true));
  waiverChange(r,id,'shared withdraw',end-5000,true);
  assert.equal(daily(r,r.state,end-3000,id).status,'waived');
  assert.equal(daily(r,r.state,end-3000,worker).status,'active');
  assert.equal(r.day.policyRevision,3);
});
test('no transfer to new or unverified identity, conflicted recovery or different zone',()=>{
  for(const patch of [{accountObserved:false},{day:{accountConflict:true}},{day:{unverified:true}},{day:{timeZone:'UTC'}},{swap:true}]){
    const r=start();
    if(patch.day)Object.assign(r.day,patch.day);
    if(patch.accountObserved===false)r.accountObserved=false;
    sample(r,end-5000,51,patch.swap?'B':'A');
    assert.equal(r.day.waivers?.length??0,0);
  }
});
