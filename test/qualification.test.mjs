import test from 'node:test';
import assert from 'node:assert/strict';
import {targets} from '../scripts/targets.mjs';
import {functional,gates,checks,fieldReady} from '../scripts/gates.mjs';

test('a skipped or renamed incident cannot satisfy the regression gate',()=>{
  const report='ok 1 - example\n# pass 1\n# skipped 0\n# todo 0';
  const run=t=>functional(t,{issue:'example'},'win32').valid;
  assert.ok(run(report));
  assert.ok(!run(report.replace('example','other')));
  assert.ok(!run(report.replace('example','example # SKIP')));
});
test('missing, simulated, stale, unreviewed or incomplete evidence blocks promotion',()=>{
  const results={perTarget:{},functional:true,stress:true,handoff:true,mutations:true,packaging:true,firstUse:true,upgrade:true,reset:true};
  const field={source:'native-workload',reviewed:true,consecutiveFailures:0,missedRefreshWrites:0,
    days:[{date:'2026-12-20',attempts:50,successes:50},{date:'2026-12-21',attempts:50,successes:49}]};
  assert.ok(fieldReady(field));
  for(const patch of [{source:'simulation'},{reviewed:false},{consecutiveFailures:1},{missedRefreshWrites:1},
    {days:[field.days[0],field.days[0]]},{days:[field.days[0],{...field.days[1],successes:48}]},
    {days:[field.days[0],{...field.days[1],date:'2026-02-30'}]},{days:[field.days[0]]},
    {days:[field.days[0],{...field.days[1],attempts:49}]}])assert.equal(fieldReady({...field,...patch}),false);
  const review={version:'fixture',openCritical:0,targets:{}},hashes={};
  const check=()=>gates(results,'fixture',hashes,review,true);
  assert.equal(check().rc,false);
  for(const target of Object.keys(targets)){
    hashes[target]='a'.repeat(64);
    results.perTarget[target]={packaging:true,firstUse:true,launcher:true,rollback:true,reset:true,upgrade:true};
    review.targets[target]={target,variant:'picker',ci:'pass',openCritical:0,selfApproved:false,maintainerApproved:true,supportReviewed:true,field,kind:'native-desktop',independent:true,reviewed:true,sha256:hashes[target],
      ...Object.fromEntries(checks.map(k=>[k,'pass']))};
  }
  assert.ok(check().stable);
  const scoped=(target,variant)=>gates(results,'fixture',hashes,review,true,target,variant);
  assert.throws(()=>scoped('unknown'));
  assert.throws(()=>scoped('linux-arm64','catalog'));
  assert.equal(scoped('windows-x64','catalog').rc,false);
  assert.equal(scoped('windows-x64','universal').rc,false);
  review.targets['windows-x64'].variant='universal';
  assert.equal(scoped('windows-x64','universal').rc,true);
  assert.equal(scoped('linux-x64','universal').rc,false);
  review.targets['windows-x64'].variant='picker';
  const linux=review.targets['linux-x64'];
  for(const patch of [{target:'windows-x64'},{ci:null},{selfApproved:true},{openCritical:1},{variant:'catalog'}]){
    review.targets['linux-x64']={...linux,...patch};
    assert.equal(check().rc,false);
    assert.ok(scoped('windows-x64').stable);
  }
  review.targets['linux-x64']=linux;
  linux.maintainerApproved=false;
  assert.equal(check().matrix['linux-x64'].level,'rc');
  linux.maintainerApproved=true;
  results.perTarget['linux-arm64'].launcher=false;
  assert.equal(check().beta,false);
  assert.equal(check().matrix['linux-arm64'].level,'experimental');
  assert.ok(scoped('windows-x64').stable);
  results.perTarget['linux-arm64'].launcher=true;
  delete hashes['linux-arm64'];
  assert.equal(check().matrix['linux-arm64'].level,'unavailable');
  hashes['linux-arm64']=review.targets['linux-arm64'].sha256;
  assert.equal(fieldReady({...field,days:[field.days[0],{...field.days[1],successes:48}]}),false);
  for(const key of checks){
    delete review.targets['linux-x64'][key];
    assert.equal(check().rc,false);
    review.targets['linux-x64'][key]='pass';
  }
  const row=review.targets['macos-arm64'];
  for(const [key,value] of Object.entries({field:null,kind:'simulation',reviewed:false,independent:false,sha256:'b'.repeat(64),restart:'blocked'})){
    const prior=row[key];row[key]=value;
    assert.equal(check().rc,false);
    row[key]=prior;
  }
  assert.equal(gates(results,'other',hashes,review,true).rc,false);
  assert.equal(gates(results,'fixture',hashes,review,false).rc,false);
  review.openCritical=1;
  assert.equal(scoped("windows-x64").rc,false);
  assert.equal(check().stable,false);
  results.mutations=false;
  assert.equal(check().alpha,false);
  assert.equal(check().beta,false);
});
