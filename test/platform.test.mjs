import test from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync,spawnSync} from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {targetFor,targets,adaptPackage,hookCommand} from '../scripts/targets.mjs';
import {discoverCodex} from '../src/discovery.mjs';
import {sameDirectory} from '../src/core.mjs';
import {classifyHooks} from '../src/diagnostics.mjs';

function temporary(t){
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'FG ü fixture '));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true,maxRetries:3}));
  return dir;
}
test('GUI discovery ignores Unix project decoys and Windows environment leaks',()=>{
  for(const platform of ['darwin','linux']){
    const cwd='/work/Alpha', env={HOME:'/home/test',PATH:'.:/work/Alpha/bin:/other/project',LOCALAPPDATA:'/temp'};
    const resolve=files=>discoverCodex({platform,env,cwd,configured:cwd+'/codex',exists:f=>files.includes(f)});
    assert.throws(()=>resolve([cwd+'/codex',cwd+'/bin/codex','/other/project/codex']),{code:'CODEX_NOT_FOUND'});
    assert.equal(resolve(['/home/test/.local/bin/codex']),'/home/test/.local/bin/codex');
    const mac='/Applications/Codex.app/Contents/Resources/codex';
    assert.equal(resolve([mac,'/usr/local/bin/codex']),platform==='darwin'?mac:'/usr/local/bin/codex');
  }
  assert.equal(sameDirectory('/Users/Test','/users/test'),false);
});
test('a volume-root GUI launch can resolve installed tools but never a root decoy',()=>{
  const exists=()=>true;
  assert.equal(discoverCodex({platform:'darwin',cwd:'/',env:{},exists}),'/Applications/ChatGPT.app/Contents/Resources/codex-cli/CodexCLI.app/Contents/MacOS/codex');
  assert.equal(discoverCodex({platform:'win32',cwd:'C:/',env:{PATH:'C:/;C:/Tools'},exists}),'C:\\Tools\\codex.exe');
  assert.throws(()=>discoverCodex({platform:'win32',cwd:'C:/Project',env:{PATH:'/bin'},exists}),{code:'CODEX_NOT_FOUND'});
});
test('Windows discovery skips project subdirectories and empty entries',()=>{
  const found=discoverCodex({platform:'win32',cwd:'C:/Project',env:{PATH:';.;C:/Project/bin;C:/Tools'},exists:()=>true});
  assert.equal(found,'C:\\Tools\\codex.exe');
});
test('Unix executable permissions and symlink targets matter',{skip:process.platform==='win32'},t=>{
  const dir=temporary(t),cwd=path.join(dir,'project'),executable=path.join(cwd,'decoy');
  fs.mkdirSync(cwd);fs.writeFileSync(executable,'test',{mode:0o755});
  const configured=path.join(dir,'candidate');
  const check=()=>{try{return discoverCodex({cwd,configured});}catch(e){assert.equal(e.code,'CODEX_NOT_FOUND');}};
  fs.symlinkSync(executable,configured);
  assert.notEqual(check(),configured);
  fs.unlinkSync(configured);fs.writeFileSync(configured,'test',{mode:0o644});
  assert.notEqual(check(),configured);
  fs.chmodSync(configured,0o755);
  try{fs.accessSync(configured,fs.constants.X_OK);}catch{t.diagnostic('noexec temp directory');assert.notEqual(check(),configured);return;}
  assert.equal(check(),configured);
});
test('Unix live listing binds launcher to the requested version',t=>{
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'fg-native-'));
  t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
  const active={id:'fuel-guard-preview@fixture',entry:path.join(root,'plugin.mjs'),launcher:path.join(root,'launch.sh')};
  const sourcePath=path.join(root,'hooks','hooks.json');
  fs.mkdirSync(path.dirname(sourcePath));
  const hooks={},command='/bin/sh "$'+'{PLUGIN_ROOT}/launch.sh" --advisories';
  const rows=['SessionStart','UserPromptSubmit','PostToolUse'].map(key=>{
    hooks[key]=[{hooks:[{type:'command',command}]}];
    return {eventName:key[0].toLowerCase()+key.slice(1),enabled:true,pluginId:active.id,trustStatus:'trusted',
      source:'plugin',sourcePath,command:'/bin/sh "'+active.launcher.replaceAll('\\','/')+'" --advisories'};
  });
  fs.writeFileSync(sourcePath,JSON.stringify({hooks}));
  assert.equal(classifyHooks(rows,active).status,'ready');
  rows[0].command='/bin/sh "/old/launch.sh"';
  assert.equal(classifyHooks(rows,active).handlers[0].status,'entry-mismatch');
});
test('target names fail closed',()=>assert.throws(()=>targetFor('../bad'),/Unknown/));
for(const [name,target] of Object.entries(targets))test(name+' packages hook and skill commands together and rejects foreign binaries',t=>{
  const dir=temporary(t);
  fs.cpSync(fileURLToPath(new URL('../skills',import.meta.url)),path.join(dir,'skills'),{recursive:true});
  const entry=path.join(dir,'plugin.mjs');
  fs.writeFileSync(entry,'console.log("ok")');
  adaptPackage(dir,target);
  const cmd=hookCommand(target,true);
  assert.ok(cmd.endsWith(' --advisories'));
  assert.ok(!hookCommand(target,false).includes('--advisories'));
  if(target.nodes){
    assert.match(cmd,/^\/bin\/sh .*launch\.sh"/);
    const launch=fs.readFileSync(path.join(dir,'launch.sh'),'utf8');
    assert.ok(!launch.includes('\r'));
    for(const skill of fs.readdirSync(path.join(dir,'skills'))){
      const s=fs.readFileSync(path.join(dir,'skills',skill,'SKILL.md'),'utf8');
      assert.match(s,/\/bin\/sh "\$entry"/);
      assert.doesNotMatch(s,/PowerShell|ProgramFiles|\$node/);
    }
    if(process.platform!=='win32')execFileSync('/bin/sh',['-n',path.join(dir,'launch.sh')]);
  }else assert.match(cmd,/ProgramFiles/);
  const r=spawnSync(process.execPath,[entry],{encoding:'utf8'});
  if(target.os===process.platform&&target.arch===process.arch)assert.equal(r.stdout.trim(),'ok');
  else{assert.equal(r.status,1);assert.match(r.stderr,/package requires/);assert.equal(r.stdout,'');}
});
test('Mac desktop bundles resolve nested and flat CLIs without PATH or a second installation',()=>{
  const home='/Users/Tester Name',cwd='/work/sample';
  const find=(files,env={HOME:home},platform='darwin')=>discoverCodex({
    platform,cwd,env,exists:file=>files.includes(file)});
  const paths=[];
  for(const root of ['/Applications',home+'/Applications']){
    for(const app of ['ChatGPT','Codex']){
      const res=root+'/'+app+'.app/Contents/Resources/';
      for(const suffix of ['codex-cli/CodexCLI.app/Contents/MacOS/codex','codex']){
        const file=res+suffix;
        assert.equal(find([file]),file);
        paths.push(file);
      }
    }
  }
  paths.push('/opt/homebrew/bin/codex','/usr/local/bin/codex');
  for(let i=0;i<paths.length;i++)assert.equal(find(paths.slice(i).reverse()),paths[i]);
  assert.equal(find([paths[0]],{}),paths[0]);
  const decoy=cwd+paths[0];
  assert.throws(()=>find([decoy],{HOME:cwd,PATH:cwd,CODEX_CLI_PATH:decoy}),{code:'CODEX_NOT_FOUND'});
  assert.throws(()=>find(paths.slice(0,8),{HOME:home},'linux'),{code:'CODEX_NOT_FOUND'});
});

test('pre-install check-cli reports the selected path without spawning the CLI or touching a profile',t=>{
  const dir=temporary(t);
  const file=path.join(dir,'probe.mjs');
  const plugin=new URL('../src/plugin.mjs',import.meta.url).href;
  fs.writeFileSync(file,`import fs from 'node:fs';
    import {fileURLToPath} from 'node:url';
    const entry=${JSON.stringify(plugin)};
    const realAccess=fs.accessSync,realStat=fs.statSync,realPath=fs.realpathSync;
    const expected='/Applications/ChatGPT.app/Contents/Resources/codex-cli/CodexCLI.app/Contents/MacOS/codex';
    Object.defineProperty(process,'platform',{value:'darwin'});
    fs.accessSync=(p,...args)=>p===expected?undefined:realAccess(p,...args);
    fs.statSync=(p,...args)=>p===expected?{isFile:()=>true}:realStat(p,...args);
    fs.realpathSync=(p,...args)=>p===expected?p:realPath(p,...args);
    process.argv=[process.execPath,fileURLToPath(entry),'check-cli'];
    await import(entry);`);
  const home=path.join(dir,'missing');
  const r=spawnSync(process.execPath,[file],{env:{...process.env,CODEX_HOME:home},encoding:'utf8'});
  assert.equal(r.status,0,r.stderr);
  assert.match(JSON.parse(r.stdout).executable,/ChatGPT\.app.*CodexCLI\.app/);
  assert.ok(!fs.existsSync(home));
});

test('project directory alias excludes real project executables from CLI discovery',t=>{
  const dir=temporary(t),project=path.join(dir,'project'),cwd=path.join(dir,'alias');
  fs.mkdirSync(project);
  fs.symlinkSync(project,cwd,process.platform==='win32'?'junction':'dir');
  const configured=path.join(project,process.platform==='win32'?'codex.exe':'codex');
  fs.writeFileSync(configured,'fixture',{mode:0o755});
  try{assert.notEqual(discoverCodex({configured,cwd,env:{}}),configured);}
  catch(e){assert.equal(e.code,'CODEX_NOT_FOUND');}
});
