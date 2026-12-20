import test from 'node:test';
import assert from 'node:assert/strict';
import {targets} from '../scripts/targets.mjs';
import {functional,gates,checks} from '../scripts/gates.mjs';

test('a skipped or renamed incident cannot satisfy the regression gate',()=>{
  const report='ok 1 - example\n# pass 1\n# skipped 0\n# todo 0';
  const run=t=>functional(t,{issue:'example'},'win32').valid;
  assert.ok(run(report));
  assert.ok(!run(report.replace('example','other')));
  assert.ok(!run(report.replace('example','example # SKIP')));
});
test('missing, simulated, stale, unreviewed or incomplete evidence blocks promotion',()=>{
  const results={functional:true,stress:true,handoff:true,mutations:true,packaging:true,firstUse:true,upgrade:true,reset:true};
  const review={version:'fixture',openCritical:0,targets:{}},hashes={};
  const check=()=>gates(results,'fixture',hashes,review,true);
  assert.equal(check().rc,false);
  for(const target of Object.keys(targets)){
    hashes[target]='a'.repeat(64);
    review.targets[target]={kind:'native-desktop',independent:true,reviewed:true,sha256:hashes[target],
      ...Object.fromEntries(checks.map(k=>[k,'pass']))};
  }
  assert.ok(check().stable);
  const row=review.targets['macos-arm64'];
  for(const [key,value] of Object.entries({kind:'simulation',reviewed:false,independent:false,sha256:'b'.repeat(64),restart:'blocked'})){
    const prior=row[key];row[key]=value;
    assert.equal(check().rc,false);
    row[key]=prior;
  }
  assert.equal(gates(results,'other',hashes,review,true).rc,false);
  assert.equal(gates(results,'fixture',hashes,review,false).rc,false);
  review.openCritical=1;
  assert.equal(check().stable,false);
  results.mutations=false;
  assert.equal(check().alpha,false);
  assert.equal(check().beta,false);
});
