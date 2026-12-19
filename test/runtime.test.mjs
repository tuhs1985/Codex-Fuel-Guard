import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {createHash} from 'node:crypto';
import {unixBundle,windowsBundle} from '../scripts/bundled-launcher.mjs';
import {unixLauncher,targets} from '../scripts/targets.mjs';
const win=process.platform==='win32';
const pins=JSON.parse(fs.readFileSync(new URL('../scripts/runtime-pins.json',import.meta.url)));
const digest=data=>createHash('sha256').update(data).digest('hex');
function setup(t){
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'FG runtime ü '));
  t.after(()=>fs.rmSync(root,{recursive:true,force:true,maxRetries:4}));
  return root;
}

test('runtime pins cover each build and each launcher checks the corresponding digest',()=>{
  assert.deepEqual(Object.keys(pins).sort(),Object.keys(targets).sort());
  for(const [name,target] of Object.entries(targets)){
    const pin=pins[name];
    assert.match(pin.archive,/^node-v24\.24\.0-/);
    for(const value of [pin.binary,pin.license,pin.archiveHash])assert.match(value,/^[a-f0-9]{64}$/);
    const command=target.nodes?unixBundle(target.os,pin.binary):windowsBundle(pin.binary).command;
    assert.ok(command.includes(pin.binary));
    assert.doesNotMatch(command,/Get-FileHash|curl |wget |npm /);
  }
});

test('bundle refuses missing, altered and linked binaries before launching any code',t=>{
  const root=setup(t),dir=path.join(root,'runtime');
  fs.mkdirSync(dir);
  const binary=path.join(dir,win?'node.exe':'node'),launcher=path.join(root,'launch.sh');
  const pin=digest('original');
  const cmd=windowsBundle(pin).command.replace('${PLUGIN_ROOT}',root);
  fs.writeFileSync(launcher,unixBundle(process.platform,pin));
  const reject=()=>{
    const r=win?spawnSync(path.join(process.env.SystemRoot,'System32/WindowsPowerShell/v1.0/powershell.exe'),
      ['-NoProfile','-NonInteractive','-Command',cmd],{encoding:'utf8',windowsHide:true}):
      spawnSync('/bin/sh',[launcher],{encoding:'utf8'});
    assert.ok(r.status>0);
    assert.match(r.stderr,/missing|blocked|integrity/);
    assert.equal(r.stdout,'');
  };
  reject();
  fs.writeFileSync(binary,'#!/bin/sh\necho unexpected',{mode:0o755});
  reject();
  if(!win){
    fs.unlinkSync(binary);
    fs.symlinkSync('/bin/sh',binary);
    reject();
    fs.unlinkSync(binary);
    fs.writeFileSync(binary,'original',{mode:0o644});
    reject();
  }
});

test('external Unix launcher ignores project decoys, handles absent and incompatible runtimes',{skip:win},t=>{
  const root=setup(t),launcher=path.join(root,'launch.sh');
  const candidate=path.join(root,'candidate');
  fs.writeFileSync(launcher,unixLauncher({nodes:['"'+candidate+'"']}));
  fs.writeFileSync(path.join(root,'node'),'#!/bin/sh\necho decoy',{mode:0o755});
  for(const v of ['absent','incompatible']){
    if(v==='incompatible')fs.writeFileSync(candidate,'#!/bin/sh\nexit 1',{mode:0o755});
    const r=spawnSync('/bin/sh',[launcher],{cwd:root,env:{PATH:root},encoding:'utf8'});
    assert.equal(r.stdout,'');
    assert.equal(r.status,1);
    assert.match(r.stderr,/requires Node.js 24/);
  }
});
