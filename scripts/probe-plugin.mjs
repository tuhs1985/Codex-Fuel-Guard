// Local-only marketplace installation. No changes to the signed-in profile.
import {root as marketplace} from './build-plugin.mjs';
import {DatabaseSync} from 'node:sqlite';
import {execFileSync,spawnSync} from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import {pathToFileURL,fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';
import {discoverCodex} from '../src/discovery.mjs';
import {AppServer} from '../src/protocol.mjs';

const root=fileURLToPath(new URL('../.local/',import.meta.url));
const lab=fs.mkdtempSync(path.join(root,'isolated-'));
const executable=discoverCodex();
if(process.argv.includes('--clean')){
  process.env.USERPROFILE=path.join(lab,'Test User');
  process.env.LOCALAPPDATA=path.join(process.env.USERPROFILE,'AppData','Local');
  fs.mkdirSync(process.env.LOCALAPPDATA,{recursive:true});
  assert.equal(discoverCodex(),executable,'Clean test requires the desktop CLI on PATH');
}
const env={...process.env,CODEX_HOME:lab,PLUGIN_DATA:path.join(lab,'test-data')};
const run=(exe,args,input)=>execFileSync(exe,args,{env,input,encoding:'utf8',windowsHide:true,timeout:10000});
const install=(...args)=>JSON.parse(run(executable,['plugin',...args,'--json']));
const advisories=process.argv.includes('--advisories');
const other=JSON.stringify({hooks:{SessionStart:[{hooks:[{type:'command',command:'Write-Output independent'}]}]}});
const outside=path.join(lab,'hooks.json');
fs.writeFileSync(outside,other);
let source=marketplace;
if(process.argv.includes('--package')){
  source=path.join(lab,'release unpacked');
  fs.mkdirSync(source);
  run('tar.exe',['-xf',path.resolve(process.argv[process.argv.indexOf('--package')+1]),'-C',source]);
}
if(process.argv.includes('--archive')){
  const zip=path.join(lab,'distribution.zip');
  run('tar.exe',['-a','-cf',zip,'-C',marketplace,'.']);
  for(const args of [['add',zip],['marketplace','add',zip]]){
    const r=spawnSync(executable,['plugin',...args],{env,encoding:'utf8',windowsHide:true,timeout:8000});
    console.log('ZIP',args[0],r.status,r.stderr.slice(-350));
    assert.ok(r.status>0,'Archive behavior changed. Inspect the disposable profile.');
  }
  source=path.join(lab,'extracted source');
  fs.mkdirSync(source);
  run('tar.exe',['-xf',zip,'-C',source]);
}
if(process.argv.includes('--git')){
  // Exercise Codex Git acquisition without contacting any remote host.
  const checkout=path.join(lab,'repository');
  fs.cpSync(marketplace,checkout,{recursive:true});
  const git=(...args)=>run('git',['-C',checkout,...args]);
  env.GIT_CONFIG_GLOBAL=path.join(lab,'fixture.gitconfig');
  env.GIT_CONFIG_NOSYSTEM='1';
  env.GIT_ALLOW_PROTOCOL='file';
  env.GIT_TERMINAL_PROMPT='0';
  git('init','-q','-b','main');
  git('add','.');
  git('-c','user.name=Fixture','-c','user.email=test@example.invalid','commit','-qm','fixture');
  source='https://example.invalid/fuel-fixture.git';
  git('config','--global','url.'+pathToFileURL(checkout).href+'.insteadOf',source);
}
install('marketplace','add',source);
const {installedPath,pluginId}=install('add','fuel-guard-preview@fuel-guard-lab');
const rpc=new AppServer({executable,codexHome:lab});
const cwds=['alpha','beta'].map(name=>path.join(lab,name));
for(const dir of cwds)fs.mkdirSync(dir);
const commands=new Map();
try{
  await rpc.connect();
  const listing=await rpc.rpc('skills/list',{cwds,forceReload:true});
  for(const project of listing.data){
    const names=project.skills.filter(s=>s.pluginId===pluginId&&s.enabled).map(s=>s.name.split(':').at(-1)).sort();
    assert.deepEqual(names,['fuel-configure','fuel-doctor','fuel-override','fuel-status']);
  }
  const {data}=await rpc.rpc('hooks/list',{cwds});
  assert.equal(data.length,2);
  for(const project of data){
    const hooks=project.hooks.filter(h=>h.pluginId===pluginId&&h.enabled);
    for(const h of hooks)commands.set(h.eventName.toLowerCase(),h.command);
    assert.deepEqual(hooks.map(h=>h.eventName).sort(),['postToolUse','sessionStart','userPromptSubmit']);
    console.log(path.basename(project.cwd),hooks.map(h=>h.trustStatus));
  }
}finally{rpc.close();}

const entry=path.join(installedPath,'plugin.mjs');
const {observe,doctor,armTest}=await import(pathToFileURL(entry));
const payload=(id,event)=>({session_id:id,hook_event_name:event,cwd:cwds[0]});
await observe(payload('fixture-seed','SessionStart'),{dir:env.PLUGIN_DATA,
  read:async()=>({rateLimits:{limitId:'codex',primary:{usedPercent:90,windowDurationMins:300}}})});
for(const [i,event] of ['SessionStart','UserPromptSubmit','PostToolUse'].entries()){
  const input=JSON.stringify({...payload('fixture-'+i,event),cwd:cwds[i%2]});
  const invoke=()=>run('powershell.exe',['-NoProfile','-NonInteractive','-Command',commands.get(event.toLowerCase())],input);
  const first=invoke();
  if(advisories)assert.match(JSON.parse(first).hookSpecificOutput.additionalContext,/5-hour.*10%/);
  else assert.equal(first,'');
  assert.equal(invoke(),'');
  const report=doctor(env.PLUGIN_DATA);
  assert.equal(report.history.length,i+2);
  assert.equal(report.history.at(-1).threshold,10);
  assert.equal(report.history.at(-1).event,event);
  console.log(event,'one recorded 10% crossing',advisories?'first output only':'both silent');
}
armTest(env.PLUGIN_DATA,'fixture-2');
const post=id=>run('powershell.exe',['-NoProfile','-NonInteractive','-Command',commands.get('posttooluse')],
  JSON.stringify(payload(id,'PostToolUse')));
assert.equal(post('fixture-1'),'');
assert.match(JSON.parse(post('fixture-2')).hookSpecificOutput.additionalContext,/SYNTHETIC.*21% to 20%/);
assert.equal(post('fixture-2'),'');
console.log('One targeted simulated crossing. Manual handler invocation only. No trust edits or model turns. Lab:',lab);

// Exercise the installed package with a cached failure, then a verified
// fresh sample. No signed-in account or network access is needed.
env.PLUGIN_DATA=path.join(lab,'plugins','data','fuel-guard-preview-fuel-guard-lab');
const seed=payload('fixture-seed','PostToolUse');
await observe(seed,{dir:env.PLUGIN_DATA,read:async()=>{throw Error('fixture')}});
const check=text=>{
  const first=post('fixture-affected');
  if(advisories)assert.match(JSON.parse(first).hookSpecificOutput.additionalContext,text);
  else assert.equal(first,'');
  assert.equal(post('fixture-affected'),'');
};
check(/quota unavailable/);
const sql=new DatabaseSync(path.join(env.PLUGIN_DATA,'shadow.sqlite'));
sql.exec("UPDATE cache SET body=json_set(body,'$.at',0)");
sql.close();
const reset=Math.floor(Date.now()/1000)+7200;
await observe(seed,{dir:env.PLUGIN_DATA,read:async()=>({rateLimits:{limitId:'codex',planType:'prolite',
  primary:{windowDurationMins:10080,usedPercent:38,resetsAt:reset}}})});
check(/Monitoring restored/);
const date=doctor(env.PLUGIN_DATA).daily.date;
env.CODEX_THREAD_ID='fixture-seed';
assert.equal(doctor(env.PLUGIN_DATA).daily.status,'unconfigured');
run(process.execPath,[entry,'configure',env.PLUGIN_DATA,date,'--user-authorized','dailyLimit=15']);
check(/shared ledger/);
run(process.execPath,[entry,'reconcile',env.PLUGIN_DATA,date,'69','7',String(reset),'--from-ledger']);
check(/Monitoring restored/);
assert.equal(doctor(env.PLUGIN_DATA).daily.left,8);
console.log('Packaged outage, ledger reconciliation and recovery passed.');
const cli=(...args)=>JSON.parse(run(process.execPath,[entry,args[0],'--profile',...args.slice(1)]));
const checkup=cli('status','--hooks');
assert.equal(checkup.daily.left,8);
assert.equal(checkup.windows[0].resetsAt,reset);
assert.equal(checkup.hooks.status,'attention');
if(process.argv.includes('--clean')){
  assert.equal(checkup.hooks.cliVersion,run(executable,['--version']).trim().split(' ').at(-1));
  console.log('Clean profile CLI',checkup.hooks.cliVersion);
}
assert.equal(checkup.hooks.handlers.length,3);
assert.ok(checkup.hooks.handlers.every(h=>h.status==='review-required'));
assert.equal(cli('doctor').health,'healthy');
for(const args of [['configure',date,'dailyLimit=80'],['override',date,'thread','20'],['reconcile',date,'69','7',String(reset)]]){
  const denied=spawnSync(process.execPath,[entry,args[0],'--profile',...args.slice(1)],{env,windowsHide:true,timeout:5000});
  assert.equal(denied.status,1);
}
assert.equal(cli('status').daily.left,8);
cli('configure',date,'--user-authorized','creditStep=50');
assert.equal(cli('status').settings.creditStep,50);
assert.equal(spawnSync(process.execPath,[entry,'override','--profile',date,'thread','20','--user-authorized'],
  {env,windowsHide:true,timeout:5000}).status,1);
assert.equal(cli('status').daily.left,8);
console.log('Four registered skills, scoped CLI and missing authorization checks passed.');
const missing=spawnSync('powershell.exe',['-NoProfile','-NonInteractive','-Command','$env:ProgramFiles=$env:PLUGIN_DATA; '+commands.get('posttooluse')],{
  input:'{}',encoding:'utf8',windowsHide:true,env:{...env,ProgramFiles:lab},timeout:5000});
assert.notEqual(missing.status,0);
assert.match(missing.stderr,/Node\.js 24/);
install('remove',pluginId);
assert.equal(fs.readFileSync(outside,'utf8'),other);
assert.ok(!fs.existsSync(entry));
console.log('Missing Node and uninstall isolation passed.');
