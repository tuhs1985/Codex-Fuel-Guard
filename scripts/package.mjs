import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {root,targetName} from './build-plugin.mjs';
import {audit} from './audit.mjs';

if(!process.argv.includes('--advisories'))throw Error('Only package the advisory build');
const repo=fileURLToPath(new URL('../',import.meta.url));
const {version}=JSON.parse(fs.readFileSync(path.join(repo,'package.json')));
const windows=targetName==='windows-x64';
const options={unix:!windows};
const name='fuel-guard-'+version+'-windows.zip';
for(const file of ['README.md','PRIVACY.md','NOTICES.md','docs/diagnostics.md',
  'docs/distribution.md','docs/settings.md','docs/compatibility.md']){
  fs.mkdirSync(path.dirname(path.join(root,file)),{recursive:true});
  fs.copyFileSync(path.join(repo,file),path.join(root,file));
}
const readme=path.join(root,'README.md');
fs.writeFileSync(readme,fs.readFileSync(readme,'utf8').replace('(assets/icon.png)','(plugins/fuel-guard-preview/assets/icon.png)').replace('(LICENSE)','(plugins/fuel-guard-preview/LICENSE)'));
// Keep ZIP bytes stable across Windows Git line-ending settings.
for(const member of audit(root,options).keys()){
  if(member.endsWith('.png'))continue;
  const file=path.join(root,member);
  fs.writeFileSync(file,fs.readFileSync(file,'utf8').replaceAll('\r\n','\n'));
}
const hashes=audit(root,options);
function build(name,source,expected){
const work=fs.mkdtempSync(path.join(repo,'.local','archive-'));
const archive=path.join(work,name),check=path.join(work,'extracted');
const script=String.raw`
$ErrorActionPreference='Stop'
Add-Type -AssemblyName System.IO.Compression.FileSystem
$zip=[IO.Compression.ZipFile]::Open($env:FG_ARCHIVE,'Create')
try{
  foreach($name in (ConvertFrom-Json $env:FG_MEMBERS)){
    $file=Join-Path $env:FG_SOURCE $name
    $entry=$zip.CreateEntry($name)
    $entry.LastWriteTime=[DateTimeOffset]::Parse('2000-01-01T00:00:00+00:00')
    $stream=$entry.Open()
    try{
      $bytes=[IO.File]::ReadAllBytes($file)
      $stream.Write($bytes,0,$bytes.Length)
    }finally{$stream.Dispose()}
  }
}finally{$zip.Dispose()}
[IO.Compression.ZipFile]::ExtractToDirectory($env:FG_ARCHIVE,$env:FG_CHECK)
`;
execFileSync('powershell.exe',['-NoProfile','-NonInteractive','-Command',script],{
  windowsHide:true,env:{...process.env,FG_SOURCE:source,FG_MEMBERS:JSON.stringify([...expected.keys()]),
    FG_ARCHIVE:archive,FG_CHECK:check}});
const actual=new Map();
for(const member of fs.readdirSync(check,{recursive:true})){
  const file=path.join(check,member);
  if(fs.statSync(file).isFile())actual.set(member.replaceAll('\\','/'),createHash('sha256').update(fs.readFileSync(file)).digest('hex'));
}
assert.deepEqual(actual,expected);
const target=path.join(repo,'dist',name);
fs.mkdirSync(path.dirname(target),{recursive:true});
const sum=createHash('sha256').update(fs.readFileSync(archive)).digest('hex');
fs.copyFileSync(archive,target);
fs.writeFileSync(target+'.sha256',sum+'  '+name+'\n');
console.log({target,files:expected.size,sha256:sum});
}

if(windows)build(name,root,hashes);
// The desktop picker receives one plugin, without the marketplace wrapper.
const prefix='plugins/fuel-guard-preview/';
const members=new Map([...hashes].filter(([f])=>f.startsWith(prefix)).map(([f,h])=>[f.slice(prefix.length),h]));
assert.ok(members.has('.codex-plugin/plugin.json')&&members.has('hooks/hooks.json'));
build('fuel-guard-'+version+(windows?'':'-'+targetName)+'-picker.zip',path.join(root,prefix),members);
