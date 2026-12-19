// Native POSIX integration. Supply the extracted picker directory and a Codex CLI.
// Run as an ordinary user. No user profile, auth, trust or model calls.
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {pathToFileURL} from 'node:url';
import {fixtureId,fixtureReading,rehearseKit,rehearseTransfer,restrictedPreview,verifyRegistration,hash} from './first-use-common.mjs';

assert.ok(['darwin','linux'].includes(process.platform)&&process.getuid()!==0);
const [, ,source,cli]=process.argv;
assert.ok(path.isAbsolute(source)&&path.isAbsolute(cli));
const lab=fs.mkdtempSync(path.join(os.tmpdir(),'fuel ü 東京 '));
const home=path.join(lab,'.codex'),project=path.join(lab,'untrusted project');
const catalog=path.join(lab,'catalog'),name='fuel-guard-preview',market='fuel-guard-lab';
const data=path.join(home,'plugins/data',name+'-'+market);
const env={HOME:lab,CODEX_HOME:home,PATH:'/usr/bin:/bin',CODEX_THREAD_ID:fixtureId,LANG:'C.UTF-8'};
for(const dir of [home,project,path.join(catalog,'.agents/plugins')])fs.mkdirSync(dir,{recursive:true});
const run=(exe,args,input,extra={})=>execFileSync(exe,args,{cwd:project,env:{...env,...extra},input,timeout:10000,encoding:'utf8'});
try{
  fs.cpSync(source,path.join(catalog,'plugins',name),{recursive:true});
  fs.writeFileSync(path.join(catalog,'.agents/plugins/marketplace.json'),JSON.stringify({
    name:market,interface:{displayName:'Qualification'},plugins:[{name,source:{source:'local',path:'./plugins/'+name},
      policy:{installation:'AVAILABLE',authentication:'ON_INSTALL'}}]}));
  console.log(process.platform,process.arch,process.version,run(cli,['--version']).trim());
  run(cli,['plugin','marketplace','add',catalog]);
  const {installedPath:root}=JSON.parse(run(cli,['plugin','add',name+'@'+market,'--json']));
  assert.ok(root.startsWith(home+'/plugins/cache/'));
  const entry=path.join(root,'plugin.mjs'),launcher=path.join(root,'launch.sh');
  for(const file of ['plugin.mjs','launch.sh'])assert.equal(hash(path.join(root,file)),hash(path.join(source,file)));
  const load=file=>import(pathToFileURL(path.join(root,file)));
  const {AppServer}=await load('protocol.mjs');
  const {discoverCodex}=await load('discovery.mjs');
  const executable=discoverCodex({env,cwd:project});
  assert.equal(fs.realpathSync(executable),fs.realpathSync(cli));
  const rpc=new AppServer({executable,codexHome:home});
  let hooks;
  try{
    await rpc.connect();
    const cwds=[project],own=x=>x.pluginId===name+'@'+market;
    hooks=(await rpc.rpc('hooks/list',{cwds})).data[0].hooks.filter(own);
    const skills=(await rpc.rpc('skills/list',{cwds,forceReload:true})).data[0].skills
      .filter(s=>own(s)&&s.enabled).map(s=>s.name.split(':').at(-1)).sort();
    verifyRegistration(hooks,skills,launcher);
  }finally{rpc.close();}
  const call=(cmd,...args)=>run('/bin/sh',[launcher,cmd,'--profile',...args]);
  const status=(...args)=>JSON.parse(call('status',...args));
  const initial=status('--read-only');
  assert.equal(initial.health,'unobserved');
  assert.equal(initial.runtime.source,'external');
  const listing=status('--read-only','--hooks');
  assert.equal(listing.hooks.handlers.length,3);
  assert.ok(listing.hooks.handlers.every(h=>h.status==='review-required'),JSON.stringify(listing.hooks));
  const {observe}=await load('plugin.mjs');
  const reset=Math.floor(Date.now()/1000)+86400;
  await observe({session_id:fixtureId,hook_event_name:'UserPromptSubmit'},{dir:data,read:async()=>fixtureReading(reset)});
  let confirmation;
  fs.chmodSync(data,0o500);
  try{confirmation=restrictedPreview(data,status,call);}
  finally{fs.chmodSync(data,0o700);}
  for(const event of ['sessionStart','postToolUse','userPromptSubmit']){
    const command=hooks.find(h=>h.eventName===event).command;
    const payload={session_id:fixtureId,hook_event_name:event[0].toUpperCase()+event.slice(1)};
    if(event==='userPromptSubmit')payload.prompt=confirmation;
    const start=performance.now();
    const out=run('/bin/sh',['-c',command],JSON.stringify(payload),{PLUGIN_DATA:data});
    const ms=Math.ceil(performance.now()-start);
    console.log(event,ms+'ms');
    assert.ok(ms<3000);
    if(payload.prompt)assert.match(out,/confirmation accepted/);
  }
  const r=status('--read-only');
  assert.equal(r.settings.creditStep,5);
  assert.deepEqual(r.settings.weeklyThresholds,[35,15,5]);
  assert.equal(r.recovery,'backed-up');
  for(const h of hooks)assert.ok(r.observation.hookRuns[h.eventName]);
  // Replay the tester instructions through a new cache with no global instructions.
  const fresh=path.join(lab,'clean kit','.codex'),other=path.join(fresh,'plugins','data',name+'-'+market);
  const plugin=path.join(fresh,'plugins','cache',market,name,path.basename(root));
  fs.cpSync(root,plugin,{recursive:true});
  const runKit=(args,input,extra)=>run('/bin/sh',[path.join(plugin,'launch.sh'),...args],input,{CODEX_HOME:fresh,...extra});
  await rehearseKit({observe,data:other,
    call:(cmd,...args)=>runKit([cmd,'--profile',...args]),
    invoke:(hook_event_name,prompt='',session_id=fixtureId)=>runKit(['--advisories'],
      JSON.stringify({hook_event_name,session_id,prompt}),{PLUGIN_DATA:other})});
  await rehearseTransfer(lab,root,env);
  const saved=['shadow.sqlite','daily-recovery.json'].map(f=>hash(path.join(data,f)));
  run(cli,['plugin','remove',name+'@'+market]);
  run(cli,['plugin','marketplace','remove',market]);
  assert.ok(!fs.existsSync(entry));
  const clean=new AppServer({executable,codexHome:home});
  try{
    await clean.connect();
    const cwds=[project],own=x=>x.pluginId===name+'@'+market;
    assert.equal((await clean.rpc('hooks/list',{cwds})).data[0].hooks.filter(own).length,0);
    assert.equal((await clean.rpc('skills/list',{cwds,forceReload:true})).data[0].skills.filter(own).length,0);
  }finally{clean.close();}
  assert.deepEqual(['shadow.sqlite','daily-recovery.json'].map(f=>hash(path.join(data,f))),saved);
  console.log('PASS registration, restricted read, preview, advisory handlers, save, gap, recovery and removal');
}finally{fs.rmSync(lab,{recursive:true,force:true});}
