import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {targetFor} from './targets.mjs';
import {universal} from './universal.mjs';
const kitTarget=name=>name==='universal'?universal:targetFor(name);
import {macBundledCLIs} from '../src/discovery.mjs';
import {inspect} from './audit.mjs';

export function pickerName(version,name){
  kitTarget(name);
  if(!/^\d+\.\d+\.\d+$/.test(version))throw Error('Invalid kit version');
  return 'fuel-guard-'+version+(name==='windows-x64'?'':'-'+name)+'-picker.zip';
}

function prerequisites(name,file){
  if(name==='universal')return [
    'Use the same picker ZIP on all supported hosts. Verify its SHA-256 against the maintainer’s published digest before import.',
    'Require native Node.js 24 with SQLite and a current Codex CLI supporting commandWindows. No runtime is bundled.',
    'Windows x64 uses PowerShell and standard Node under %ProgramFiles%. Use Get-FileHash -Algorithm SHA256.',
    'Apple Silicon macOS and Linux x64/arm64 use /bin/sh and launch.sh. Use shasum -a 256 or sha256sum.',
    'Confirm exactly three native hooks before deciding whether to trust them. Daily accounting stays device-local.'
  ].join('\n\n');
  const target=targetFor(name);
  const windows=target.os==='win32',mac=target.os==='darwin';
  const cli=windows?'Use the desktop CLI or a per-user Codex installation.':
    'Check for a working Codex CLI at '+(mac?macBundledCLIs().join(', ')+', the same bundles in $HOME/Applications, /opt/homebrew/bin/codex, ':'')+
      '/usr/local/bin/codex, /usr/bin/codex or $HOME/.local/bin/codex.';
  const engine=windows?'PowerShell and standard Node.js under %ProgramFiles%\\nodejs\\node.exe':
    '/bin/sh and native Node.js at '+target.nodes.join(' or ');
  const check=windows?'Get-FileHash -Algorithm SHA256 -LiteralPath .\\':mac?'shasum -a 256 ':'sha256sum ';
  return [
    'Use '+engine+'. Require Node.js 24 with built-in SQLite, matching '+target.arch+'. No runtime is bundled.',
    cli+' The tested reader floor is Codex CLI 0.167.0-alpha.3.2. Desktop support is under evaluation.',
    'Expected hook entry is '+(windows?'plugin.mjs through PowerShell and Node.':'/bin/sh with the installed launch.sh. A terminal-only version manager may be invisible to a GUI.'),
    'In the kit folder compare the SHA-256 below with a digest obtained from the maintainer through a trusted channel. A matching adjacent file alone cannot authenticate the publisher.',
    '```'+(windows?'powershell':'sh')+'\n'+check+file+'\n```'
  ].join('\n\n');
}

export function buildKit(repo,name,version,archive){
  const file=pickerName(version,name);
  const data=fs.readFileSync(archive);
  const sum=createHash('sha256').update(data).digest('hex');
  const check=sum+'  '+file+'\n';
  if(path.basename(archive)!==file||fs.readFileSync(archive+'.sha256','utf8')!==check)
    throw Error('Picker checksum or target mismatch');
  const doc=base=>{
    const bytes=fs.readFileSync(path.join(repo,'docs',base+'.md'));
    inspect('README.md',bytes);
    return bytes.toString('utf8').replaceAll('\r\n','\n').trim()+'\n';
  };
  const text=['# Fuel Guard '+version+' · '+kitTarget(name).label,'Private desktop candidate · Chaosbrand Workshop',
    'Use only `'+file+'` for this test. If your platform does not match, stop.',
    prerequisites(name,file),'`'+sum+'`',...(name==='macos-arm64'?[
    '## Before installation on Mac',
    'After verifying the digest, extract a separate copy of the picker into an empty folder. In Terminal from that extracted folder run `/bin/sh \"$PWD/launch.sh\" check-cli`. This checks discovery only. It never starts Codex or changes trust. Expect arm64 and a path inside the intended desktop app. Keep the path private. If it fails or chooses the wrong app, stop and report the bundle name and relative layout. No second CLI is required when the bundled one works. Use the original zipped picker in the next step.'
  ]:[]),doc('beta-checklist')].join('\n\n');
  const entries=new Map([[file,data],[file+'.sha256',Buffer.from(check)],
    ['START-HERE.md',Buffer.from(text)],['EVIDENCE.md',Buffer.from(doc('beta-evidence'))],
    ['PRIVATE-HANDOFF.md',Buffer.from(doc('device-handoff'))]]);
  let dir=repo;
  for(const part of ['dist','private-'+version,name]){
    dir=path.join(dir,part);
    if(!fs.existsSync(dir))fs.mkdirSync(dir);
    if(!fs.lstatSync(dir).isDirectory())throw Error('Unsafe kit destination');
  }
  // Do not replace a tester’s notes or include unrelated files on a rebuild.
  for(const item of fs.readdirSync(dir)){
    const full=path.join(dir,item),stat=fs.lstatSync(full);
    if(!entries.has(item)||!stat.isFile()||stat.nlink!==1||!fs.readFileSync(full).equals(entries.get(item)))
      throw Error('Kit folder contains different files. Preserve it separately before rebuilding '+dir);
  }
  for(const [member,bytes] of entries){
    const full=path.join(dir,member);
    if(!fs.existsSync(full))fs.writeFileSync(full,bytes,{flag:'wx'});
  }
  return dir;
}
