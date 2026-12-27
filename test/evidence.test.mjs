import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {checks,gates} from '../scripts/gates.mjs';
import {binding,validate,record} from '../scripts/evidence.mjs';

const expected={version:'0.8.9',target:'linux-x64',sha256:'a'.repeat(64)};
const row={...expected,kind:'simulation',osVersion:'6.11',cli:null,node:'24.17.0',desktop:null,
  promptCount:1,latency:null,outcomes:Object.fromEntries(checks.map(k=>[k,'pass']))};
function lab(t){
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'evidence-'));
  t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
  return root;
}
test('preview and cancellation are write free, replay is idempotent and conflicts preserve evidence',t=>{
  const dir=path.join(lab(t),'reports');
  assert.deepEqual(record('preview',row,expected,dir),row);
  assert.equal(record('cancel',row,expected,dir),'cancelled');
  for(const mode of ['export','import'])assert.throws(()=>record(mode,row,expected,dir));
  assert.ok(!fs.existsSync(dir));
  for(const mode of ['export','import']){
    const dest=path.join(dir,mode);
    assert.match(record(mode,row,expected,dest,true),/manual/);
    assert.equal(record(mode,row,expected,dest,true),'already recorded');
    assert.throws(()=>record(mode,{...row,promptCount:2},expected,dest,true),/Conflicting/);
    assert.deepEqual(JSON.parse(fs.readFileSync(path.join(dest,fs.readdirSync(dest)[0]))),row);
  }
});
test('private evidence rejects identifiers, secrets, free text, malformed input and approval fields',()=>{
  for(const value of ['sk-private-token','C:/Users/alice','user@example.org','session-abc','please paste prompt',{},[],-42]){
    for(const key of Object.keys(row))assert.throws(()=>validate({...row,[key]:value},expected));
    assert.throws(()=>validate({...row,outcomes:{...row.outcomes,trust:value}},expected));
  }
  for(const patch of [{version:'0.9.0'},{sha256:'b'.repeat(64)},{target:'windows-x64'},{reviewed:true},
    {independent:true},{promptCount:1.5},{outcomes:{...row.outcomes,nested:{prompt:'hidden'}}}])
    assert.throws(()=>validate({...row,...patch},expected));
  for(const malformed of [null,[],{},false])assert.throws(()=>validate(malformed,expected));
  for(const outcome of ['blocked','untested','fail']){
    const safe=validate({...row,outcomes:{...row.outcomes,trust:outcome}},expected);
    assert.equal(safe.outcomes.trust,outcome);
  }
  const report=validate(row,expected);
  const all=Object.fromEntries(['functional','stress','handoff','mutations','packaging','firstUse','upgrade','reset'].map(k=>[k,true]));
  assert.ok(gates(all,row.version,{[row.target]:row.sha256},{version:row.version,targets:{[row.target]:report}},true).missing.includes(row.target));
});
test('binding verifies actual picker bytes against report and sidecar',t=>{
  const root=lab(t),folder=path.join(root,'private-0.8.9',row.target);
  fs.mkdirSync(folder,{recursive:true});
  const zip=path.join(folder,'fuel-guard-0.8.9-linux-x64-picker.zip');
  fs.writeFileSync(zip,'fixture');
  const hash=createHash('sha256').update('fixture').digest('hex');
  const report={version:row.version,hashes:{[row.target]:hash}};
  fs.writeFileSync(zip+'.sha256',hash);
  assert.equal(binding(report,row.target,root).sha256,hash);
  fs.writeFileSync(zip,'tamper');
  assert.throws(()=>binding(report,row.target,root));
});

test('one universal digest binds separate platform records without borrowing native archives',t=>{
  const root=lab(t),folder=path.join(root,'private-0.8.9','universal');
  fs.mkdirSync(folder,{recursive:true});
  const zip=path.join(folder,'fuel-guard-0.8.9-universal-picker.zip');
  fs.writeFileSync(zip,'shared');
  const sha256=createHash('sha256').update('shared').digest('hex');
  fs.writeFileSync(zip+'.sha256',sha256);
  const report={version:row.version,variant:'universal',hashes:{'linux-x64':sha256,'windows-x64':sha256}};
  for(const target of Object.keys(report.hashes))
    assert.deepEqual(binding(report,target,root),{version:row.version,target,sha256});
  assert.throws(()=>binding(report,'macos-arm64',root));
  assert.throws(()=>binding({...report,variant:'picker'},'linux-x64',root));
});
