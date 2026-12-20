// Only for a reviewed, extracted lab ZIP. Does not grant hook trust.
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {pathToFileURL} from 'node:url';
import {execFile,execFileSync,spawnSync} from 'node:child_process';
import {promisify} from 'node:util';
import assert from 'node:assert/strict';
import {fixtureId,fixtureReading,hash,verifyRegistration} from './first-use-common.mjs';

const win=process.platform==='win32', [, ,src,cli]=process.argv;
assert.ok(path.isAbsolute(src)&&path.isAbsolute(cli));
const lab=fs.mkdtempSync(path.join(win?path.resolve('.local'):os.tmpdir(),'runtime Ü test '));
const home=path.join(lab,'.codex'),cwd=path.join(lab,'project');
const catalog=path.join(lab,'catalog'),name='fuel-guard-preview',market='fuel-guard-lab';
const data=path.join(home,'plugins/data',name+'-'+market);
const env={HOME:lab,USERPROFILE:lab,CODEX_HOME:home,CODEX_THREAD_ID:fixtureId,TMP:path.join(lab,'temp'),TEMP:path.join(lab,'temp'),
  PATH:win?path.join(process.env.SystemRoot,'System32'):'/usr/bin:/bin',LANG:'C.UTF-8'};
if(win)Object.assign(env,{SystemRoot:process.env.SystemRoot,WINDIR:process.env.SystemRoot,
  PATHEXT:'.COM;.EXE;.BAT;.CMD',ProgramFiles:lab,ComSpec:process.env.ComSpec,LOCALAPPDATA:path.join(lab,'Local'),APPDATA:path.join(lab,'Roaming')});
const opts={env,cwd,encoding:'utf8',timeout:15000,windowsHide:true};
const shell=win?path.join(env.SystemRoot,'System32/WindowsPowerShell/v1.0/powershell.exe'):'/bin/sh';
const flags=win?['-NoProfile','-NonInteractive','-Command']:['-c'];
const run=(cmd,args)=>execFileSync(cmd,args,opts).trim();
const exe=win?'node.exe':'node';
const rel='runtime/'+exe;
try{
  for(const dir of [home,cwd,env.TMP,path.join(catalog,'.agents/plugins')])fs.mkdirSync(dir,{recursive:true});
  fs.writeFileSync(path.join(cwd,exe),'decoy');
  assert.equal(spawnSync('node',['-v'],opts).status,null);
  fs.cpSync(src,path.join(catalog,'plugins',name),{recursive:true});
  fs.writeFileSync(path.join(catalog,'.agents/plugins/marketplace.json'),JSON.stringify({
    name:market,interface:{displayName:'Lab'},plugins:[{name,source:{source:'local',path:'./plugins/'+name},
      policy:{installation:'AVAILABLE',authentication:'ON_INSTALL'}}]}));
  run(cli,['plugin','marketplace','add',catalog]);
  const id=name+'@'+market;
  const {installedPath:root}=JSON.parse(run(cli,['plugin','add',id,'--json']));
  assert.ok(root.startsWith(home+path.sep+'plugins'+path.sep+'cache'+path.sep));
  const runtime=path.join(root,rel),entry=path.join(root,'plugin.mjs');
  for(const f of [rel,'runtime/LICENSE','plugin.mjs','hooks/hooks.json'])
    assert.equal(hash(path.join(root,f)),hash(path.join(src,f)));
  const load=file=>import(pathToFileURL(path.join(root,file)));
  const {AppServer}=await load('protocol.mjs');
  const rpc=new AppServer({executable:cli,codexHome:home});
  let hooks;
  try{
    await rpc.connect();
    const cwds=[cwd],own=x=>x.pluginId===id;
    hooks=(await rpc.rpc('hooks/list',{cwds})).data[0].hooks.filter(own);
    const skills=(await rpc.rpc('skills/list',{cwds,forceReload:true})).data[0].skills
      .filter(s=>own(s)&&s.enabled).map(s=>s.name.split(':').at(-1)).sort();
    verifyRegistration(hooks,skills,win?entry:path.join(root,'launch.sh'));
  }finally{rpc.close();}
  const statusCmd=win?hooks[0].command.replace('--advisories','status --profile --read-only'):null;
  const status=()=>JSON.parse(run(shell,win?[...flags,statusCmd]:[path.join(root,'launch.sh'),'status','--profile','--read-only']));
  const initial=status();
  assert.equal(initial.health,'unobserved');
  assert.equal(initial.runtime.source,'bundled');
  assert.equal(initial.runtime.version,'24.24.0');
  console.log('Imported',initial.runtime,run(cli,['--version']));
  const cold=hooks.find(h=>h.eventName==='sessionStart').command;
  const coldDir=path.join(lab,'cold');
  const before=performance.now();
  execFileSync(shell,[...flags,cold],{...opts,env:{...env,PLUGIN_DATA:coldDir,
    PATH:path.dirname(cli)+path.delimiter+env.PATH},timeout:3000,
    input:JSON.stringify({session_id:fixtureId,hook_event_name:'SessionStart'})});
  const elapsed=Math.ceil(performance.now()-before);
  const coldReport=JSON.parse(run(runtime,[entry,'status',coldDir,'--read-only']));
  assert.equal(coldReport.reason,'quota-read','expected signed-out CLI response');
  assert.ok(elapsed<3000);
  console.log('cold signed-out reader ms',elapsed);
  // Cold cache, independent processes, one simulated quota read under the SQLite lock.
  const seed=`import {observe} from ${JSON.stringify(pathToFileURL(entry).href)};
    import fs from 'node:fs';
    await observe({session_id:process.argv[1],hook_event_name:'UserPromptSubmit'},{
      dir:process.env.PLUGIN_DATA,read:async()=>{fs.appendFileSync('reads','x');
      await new Promise(r=>setTimeout(r,100));
      return ${JSON.stringify(fixtureReading(Math.floor(Date.now()/1000)+86400))};}});`;
  const start=performance.now();
  await Promise.all(Array.from({length:6},(_,i)=>promisify(execFile)(runtime,
    ['--input-type=module','-e',seed,'fixture-'+i],{...opts,env:{...env,PLUGIN_DATA:data}})));
  assert.equal(fs.readFileSync(path.join(cwd,'reads'),'utf8'),'x');
  console.log('six concurrent SQLite workers, one read, ms',Math.ceil(performance.now()-start));
  for(const {eventName,command} of hooks){
    const input=JSON.stringify({session_id:fixtureId,hook_event_name:eventName[0].toUpperCase()+eventName.slice(1)});
    const begin=performance.now();
    execFileSync(shell,[...flags,command],{...opts,env:{...env,PLUGIN_DATA:data},input,timeout:3000});
    const ms=Math.ceil(performance.now()-begin);
    assert.ok(ms<3000);
    console.log(eventName,ms+'ms');
  }
  const result=status();
  assert.equal(result.recovery,'backed-up');
  for(const h of hooks)assert.ok(result.observation.hookRuns[h.eventName]);
  assert.equal(result.storage.retainedSessions,7);
  const reject=()=>{
    const r=spawnSync(shell,win?[...flags,statusCmd]:[path.join(root,'launch.sh'),'status','--profile'],opts);
    assert.ok(r.status>0,r.stderr);
    assert.match(r.stderr,/missing|blocked|integrity|verification failed/i);
  };
  assert.equal(run(runtime,['-e',"new (require('node:sqlite').DatabaseSync)(':memory:').close();console.log(process.arch)"]),process.arch);
  if(win){
    const folder=path.dirname(runtime),other=path.join(lab,'redirect');
    fs.renameSync(folder,other);
    fs.symlinkSync(other,folder,'junction');
    try{reject();}finally{fs.unlinkSync(folder);fs.renameSync(other,folder);}
    assert.equal(fs.statSync(runtime).nlink,1);
    const sid=run('whoami.exe',['/user','/fo','csv','/nh']).match(/S-1-[0-9-]+/)[0];
    run('icacls.exe',[runtime,'/deny','*'+sid+':(X)']);
    try{
      const denied=spawnSync(runtime,['-v'],opts);
      assert.ok(['EPERM','EACCES'].includes(denied.error?.code),String(denied.error));
      const blocked=spawnSync(shell,[...flags,statusCmd],opts);
      assert.ok(blocked.status>0&&!blocked.stdout.trim());
    }finally{run('icacls.exe',[runtime,'/remove:d','*'+sid]);}
  }
  if(!win){fs.chmodSync(runtime,0o644);reject();fs.chmodSync(runtime,0o755);}
  fs.unlinkSync(runtime);
  fs.writeFileSync(runtime,'corrupt',{mode:0o755});
  reject();
  fs.unlinkSync(runtime);
  reject();
  console.log('PASS restart, activity, missing and corrupt runtime refusal');
}finally{
  try{fs.rmSync(lab,{recursive:true,force:true,maxRetries:5});}
  catch(e){console.warn('Disposable lab retained',lab,e.code);}
}
