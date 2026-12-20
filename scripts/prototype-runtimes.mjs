// No runtime downloads here. See docs/runtime-0.7.11.md for verified input preparation.
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {targets} from './targets.mjs';
import {unixBundle,windowsBundle} from './bundled-launcher.mjs';
import {packageInput} from './package-input.mjs';

const repo=fileURLToPath(new URL('../',import.meta.url));
const pins=JSON.parse(fs.readFileSync(new URL('./runtime-pins.json',import.meta.url)));
const {version}=JSON.parse(fs.readFileSync(path.join(repo,'package.json')));
const inputs=path.join(repo,'.local','runtime-0711');
const sha=file=>createHash('sha256').update(fs.readFileSync(file)).digest('hex');
const stage=fs.mkdtempSync(path.join(inputs,'lab-'));
console.log(stage);
const args=process.argv.slice(2);
if(args.length)assert.ok(args.length===1&&Object.keys(targets).some(t=>args[0]==='--target='+t),'Invalid target');
for(const [name,target] of Object.entries(targets)){
  if(args.length&&args[0]!=='--target='+name)continue;
  const pin=pins[name],win=target.os==='win32';
  assert.equal(sha(path.join(inputs,pin.archive)),pin.archiveHash);
  const extracted=path.join(inputs,pin.archive.replace(/\.(zip|tar.gz|tar.xz)$/,''));
  const files={'runtime/LICENSE': ['LICENSE',pin.license],
    [win?'runtime/node.exe':'runtime/node']:[win?'node.exe':'bin/node',pin.binary]};
  const root=execFileSync(process.execPath,['scripts/build-plugin.mjs','--advisories','--target='+name],
    {cwd:repo,encoding:'utf8'}).trim();
  const prefix='plugins/fuel-guard-preview/';
  const plugin=path.join(root,prefix);
  const members=[...packageInput(repo,root,{unix:!win}).keys()].filter(x=>x.startsWith(prefix)).map(x=>x.slice(prefix.length));
  // Keep the normal archive audit strict. Only these known generated files change.
  function rewrite(file,fn){
    assert.ok(members.includes(file));
    const dest=path.join(plugin,file);
    fs.writeFileSync(dest,fn(fs.readFileSync(dest,'utf8').replaceAll('\r\n','\n')));
  }
  rewrite('.codex-plugin/plugin.json',s=>{
    const manifest=JSON.parse(s);
    manifest.interface.displayName='Fuel Guard (runtime lab)';
    manifest.interface.longDescription=target.label+' private Node 24.24.0 prototype for isolated profiles only.';
    return JSON.stringify(manifest,null,2);
  });
  if(win){
    const {command,check}=windowsBundle(pin.binary);
    rewrite('hooks/hooks.json',s=>{
      const hooks=JSON.parse(s);
      for(const group of Object.values(hooks.hooks))group[0].hooks[0].command=command;
      return JSON.stringify(hooks,null,2);
    });
    for(const file of members.filter(f=>f.endsWith('SKILL.md')))rewrite(file,s=>{
      const out=s.replace(/^On Windows set .+$/m,()=> 'Set `$entry` to the absolute installed [plugin.mjs](../../plugin.mjs) path. Run this check before each command in the same PowerShell process. If it fails, stop. Never substitute another runtime.\n\n```powershell\n'+check+'\n```');
      assert.ok(out.includes(pin.binary)&&!out.includes('ProgramFiles'));
      return out;
    });
  }else{
    rewrite('launch.sh',()=>unixBundle(target.os,pin.binary));
    for(const file of members.filter(f=>f.endsWith('SKILL.md')))rewrite(file,s=>
      s.replace(/Requires Node\.js 24 in .+$/m,'This private build verifies its bundled Node. Stop on verification failure.'));
  }
  fs.mkdirSync(path.join(plugin,'runtime'));
  const hashes=Object.fromEntries(members.map(f=>[f,sha(path.join(plugin,f))]));
  for(const [member,[src,digest]] of Object.entries(files)){
    const file=path.join(extracted,src);
    assert.equal(sha(file),digest,src);
    fs.copyFileSync(file,path.join(plugin,member),fs.constants.COPYFILE_EXCL);
    hashes[member]=digest;
  }
  const zip=path.join(stage,'fuel-guard-'+version+'-'+name+'-lab.zip');
  const limits=execFileSync('python',['-I',path.join(repo,'scripts/runtime-zip.py'),plugin,zip],
    {input:JSON.stringify(hashes),windowsHide:true});
  console.log(name,fs.statSync(zip).size,sha(zip),limits.toString().trim());
}
