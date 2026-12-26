import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {buildKit,pickerName} from '../scripts/beta-kit.mjs';
import {targets} from '../scripts/targets.mjs';

function fixture(t,name){
  const repo=fs.mkdtempSync(path.join(os.tmpdir(),'kit-fixture-'));
  t.after(()=>fs.rmSync(repo,{recursive:true,force:true,maxRetries:3}));
  fs.mkdirSync(path.join(repo,'docs'));
  for(const file of ['beta-checklist','beta-evidence','device-handoff'])
    fs.writeFileSync(path.join(repo,'docs',file+'.md'),file);
  const version='0.8.0',file=pickerName(version,name),archive=path.join(repo,file);
  fs.writeFileSync(archive,'fixture');
  const digest=createHash('sha256').update('fixture').digest('hex');
  fs.writeFileSync(archive+'.sha256',digest+'  '+file+'\n');
  return {archive,repo,file,digest,build:()=>buildKit(repo,name,version,archive)};
}

test('universal kit names one artifact and describes both launchers',t=>{
  const {build,file,digest}=fixture(t,'universal');
  assert.equal(file,'fuel-guard-0.8.0-universal-picker.zip');
  const text=fs.readFileSync(path.join(build(),'START-HERE.md'),'utf8');
  for(const item of [digest,'PowerShell','/bin/sh','macOS','Linux','Windows'])assert.ok(text.includes(item));
});

for(const [name,target] of Object.entries(targets))test(name+' private kit is deterministic and excludes other artifacts',t=>{
  const {build,file,digest}=fixture(t,name),dir=build();
  assert.equal(build(),dir);
  assert.deepEqual(fs.readdirSync(dir).sort(),[file,file+'.sha256','START-HERE.md','EVIDENCE.md','PRIVATE-HANDOFF.md'].sort());
  const start=fs.readFileSync(path.join(dir,'START-HERE.md'),'utf8');
  assert.ok(start.includes(file)&&start.includes(digest)&&start.includes(target.label));
  if(name==='macos-arm64'){
    assert.ok(start.includes('/Applications/ChatGPT.app/Contents/Resources/codex-cli/CodexCLI.app/Contents/MacOS/codex'));
    assert.ok(start.includes('/bin/sh "$PWD/launch.sh" check-cli'));
  }
  assert.match(start,/Node\.js 24/);
  for(const dir of target.nodes??['ProgramFiles'])assert.ok(start.includes(dir));
  fs.writeFileSync(path.join(dir,'EVIDENCE.md'),'keep tester notes');
  assert.throws(build,/Preserve/);
  assert.equal(fs.readFileSync(path.join(dir,'EVIDENCE.md'),'utf8'),'keep tester notes');
});

test('kit rejects changed archive, foreign files, private text and invalid destinations',t=>{
  const {build,archive,repo}=fixture(t,'windows-x64');
  fs.writeFileSync(archive,'changed');
  assert.throws(build,/checksum/);
  fs.writeFileSync(archive,'fixture');
  const file=path.join(repo,'docs','beta-checklist.md');
  fs.writeFileSync(file,'C:/Users/tester/private');
  assert.throws(build,/Sensitive/);
  fs.writeFileSync(file,'restored');
  fs.writeFileSync(path.join(build(),'shadow.sqlite'),'private');
  assert.throws(build,/Preserve/);
  assert.throws(()=>pickerName('0.8.0','../private'));
  assert.throws(()=>pickerName('../private','windows-x64'));
});
