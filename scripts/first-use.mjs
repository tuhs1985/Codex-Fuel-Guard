// Explicit Windows integration test. No credentials, automatic trust or signed-in home.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {fixtureId,fixtureReading,rehearseKit,rehearseTransfer,restrictedPreview,verifyRegistration,hash} from './first-use-common.mjs';
import {spawnSync} from 'node:child_process';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {audit} from './audit.mjs';
import {discoverCodex} from '../src/discovery.mjs';

const repo=fileURLToPath(new URL('../',import.meta.url));
const version=JSON.parse(fs.readFileSync(path.join(repo,'package.json'))).version;
const zip=path.join(repo,'dist','fuel-guard-'+version+'-windows.zip');
const system=process.env.SystemRoot;
assert.equal(process.platform,'win32','Run the first-use suite on Windows');
const codex=discoverCodex();
const shell=path.join(system,'System32','WindowsPowerShell','v1.0','powershell.exe');
const staging=path.join(repo,'.local');
fs.mkdirSync(staging,{recursive:true});
const lab=fs.mkdtempSync(path.join(staging,'onboarding-'));
const join=(...p)=>path.join(lab,...p);
const user=join('Zoë Müller 東京');
const home=path.join(user,'.codex');
const data=path.join(home,'plugins','data','fuel-guard-preview-fuel-guard-lab');
const source=join('Fuel Guard ZIP');
const projects=[join('project one'),join('Köln 二')];
const temp=join('Temp');
const cleanPath=[path.dirname(codex),path.dirname(shell),path.join(system,'System32'),system].join(';');
const env={SystemRoot:system,WINDIR:system,ComSpec:process.env.ComSpec,ProgramFiles:process.env.ProgramFiles,
  USERPROFILE:user,HOME:user,APPDATA:path.join(user,'Roaming'),LOCALAPPDATA:path.join(user,'Local'),
  TEMP:temp,TMP:temp,CODEX_HOME:home,PATH:cleanPath,PLUGIN_DATA:data,CODEX_THREAD_ID:fixtureId,
  PATHEXT:'.COM;.EXE;.BAT;.CMD',TZ:'Europe/Berlin'};
for(const dir of [home,env.APPDATA,env.LOCALAPPDATA,temp,...projects])fs.mkdirSync(dir,{recursive:true});
const run=(exe,args,{cwd=lab,input,extra={},fail=false}={})=>{
  const r=spawnSync(exe,args,{cwd,env:{...env,...extra},input,encoding:'utf8',windowsHide:true,timeout:30000});
  if(r.error)throw r.error;
  assert.ok(Number.isInteger(r.status)&&(fail?r.status!==0:r.status===0),
    path.basename(exe)+' exit '+r.status+' '+r.stderr.slice(-600));
  return fail?r.stderr:r.stdout.trim();
};
const ps=(cmd,opts)=>run(shell,['-NoProfile','-NonInteractive','-Command',"$ErrorActionPreference='Stop'; "+cmd],opts);
const plugin='fuel-guard-preview@fuel-guard-lab';
const entry=path.join(home,'plugins','cache','fuel-guard-lab','fuel-guard-preview',version,'plugin.mjs');
const cli=(...args)=>JSON.parse(run(process.execPath,[entry,args[0],'--profile',...args.slice(1)]));
const id=fixtureId;
const hook=(name,session=id,opts={})=>{
  const cwd=session===id?projects[0]:projects[1];
  return ps(commands.get(name.toLowerCase()),{cwd,input:JSON.stringify({hook_event_name:name,session_id:session,cwd}),...opts});
};
const commands=new Map();
console.log('Disposable evidence:',lab);

test('verify ZIP, extract with PowerShell and follow README installation steps',()=>{
  const digest=hash(zip);
  assert.equal(digest,fs.readFileSync(zip+'.sha256','utf8').split(/\s/)[0]);
  console.log('Artifact',version,digest);
  assert.deepEqual(fs.readdirSync(home),[]);
  assert.deepEqual(fs.readdirSync(env.LOCALAPPDATA),[]);
  console.log('CLI',run(codex,['--version']));
  ps('Expand-Archive -LiteralPath $env:ZIP -DestinationPath $env:DEST',{extra:{ZIP:zip,DEST:source}});
  const files=audit(source);
  const manifest=JSON.parse(fs.readFileSync(path.join(source,'plugins/fuel-guard-preview/.codex-plugin/plugin.json'),'utf8'));
  assert.equal(manifest.version,version);
  assert.equal(manifest.license,'MIT');
  assert.equal(manifest.extensions['com.openai'].onboardingSkill,'./skills/fuel-configure/SKILL.md');
  assert.ok(files.has('plugins/fuel-guard-preview/skills/fuel-configure/SKILL.md'));
  assert.equal(manifest.author.name,'Chaosbrand Workshop');
  assert.equal(manifest.interface.category,'Other');
  assert.equal(manifest.interface.developerName,'Chaosbrand Workshop');
  const steps=fs.readFileSync(path.join(source,'README.md'),'utf8').split(/\r?\n/).filter(l=>l.startsWith('codex plugin '));
  assert.deepEqual(steps,['codex plugin marketplace add (Resolve-Path .).Path','codex plugin add '+plugin]);
  for(const step of steps)ps(step+'; exit $LASTEXITCODE',{cwd:source});
  assert.ok(entry.startsWith(home+path.sep));
  for(const [member,sum] of files){
    const prefix='plugins/fuel-guard-preview/';
    if(member.startsWith(prefix))assert.equal(hash(path.join(path.dirname(entry),member.slice(prefix.length))),sum,member);
  }
  assert.equal(cli('status').health,'unobserved');
});

function registrations(cwd){
  const code=`import {AppServer} from './protocol.mjs';
    import {discoverCodex} from './discovery.mjs';
    const rpc=new AppServer({executable:discoverCodex()});
    try{
      await rpc.connect();
      const cwds=JSON.parse(process.env.PROJECTS);
      const list=await rpc.rpc('hooks/list',{cwds});
      const skills=await rpc.rpc('skills/list',{cwds,forceReload:true});
      console.log(JSON.stringify(list.data.map((p,i)=>({
        hooks:p.hooks.filter(h=>h.pluginId===process.env.PLUGIN_ID),
        skills:skills.data[i].skills.filter(s=>s.pluginId===process.env.PLUGIN_ID&&s.enabled).map(s=>s.name.split(':').at(-1)).sort()
      }))));
    }finally{rpc.close()}`;
  return JSON.parse(run(process.execPath,['--input-type=module','-e',code],
    {cwd,extra:{PROJECTS:JSON.stringify(projects),PLUGIN_ID:plugin}}));
}
test('PATH-only reader and exact untrusted registration in two projects after reinstall',()=>{
  run(codex,['plugin','add',plugin],{cwd:source});
  const rows=registrations(path.dirname(entry));
  assert.equal(rows.length,2);
  for(const {hooks,skills} of rows){
    verifyRegistration(hooks,skills,entry);
    for(const h of hooks){
      commands.set(h.eventName.toLowerCase(),h.command);
    }
  }
  const report=cli('status','--hooks');
  assert.equal(report.hooks.cliVersion,run(codex,['--version']).split(' ').at(-1));
  assert.equal(report.hooks.status,'attention');
});

test('no hooks yet, premature configuration is rejected without creating SQLite',()=>{
  const stderr=run(process.execPath,[entry,'configure','--profile','2026-12-13','--user-authorized','creditStep=50'],{fail:true});
  assert.match(stderr,/fresh weekly/i);
  assert.equal(fs.existsSync(path.join(data,'shadow.sqlite')),false);
});
test('missing Node and missing SQLite support cannot produce healthy observations',()=>{
  const missing=hook('SessionStart',id,{fail:true,extra:{ProgramFiles:lab}});
  assert.match(missing,/Node\.js 24/);
  const incompatible=hook('SessionStart',id,{fail:true,extra:{NODE_OPTIONS:'--no-experimental-sqlite'}});
  const direct=run(process.execPath,[entry,'doctor','--profile'],{fail:true,extra:{NODE_OPTIONS:'--no-experimental-sqlite'}});
  for(const error of [incompatible,direct]){
    assert.match(error,/Node\.js 24/);
    assert.match(error,/SQLite/);
    assert.match(error,/NODE_OPTIONS/);
    assert.doesNotMatch(error,/ERR_UNKNOWN_BUILTIN_MODULE|node:internal/);
  }
  assert.equal(cli('status').health,'unobserved');
});
test('no Codex on PATH and no AppData build yields an actionable alert',()=>{
  const extra={PATH:[path.dirname(shell),system,path.join(system,'System32')].join(';'),PLUGIN_DATA:join('no-cli')};
  const msg=JSON.parse(hook('SessionStart',id,{extra}));
  assert.match(msg.hookSpecificOutput.additionalContext,/executable missing/);
  assert.equal(hook('PostToolUse',id,{extra}),'');
  const r=JSON.parse(run(process.execPath,[entry,'status',extra.PLUGIN_DATA,'--hooks'],{extra}));
  assert.equal(r.reason,'codex-not-found');
  assert.equal(r.hooks.reason,'codex-not-found');
});
test('Windows denies writes in one disposable data directory',()=>{
  const dir=join('restricted');
  fs.mkdirSync(dir);
  const acl=path.join(system,'System32','icacls.exe');
  // Fixture directory only. No inherited deny rule or changes to an existing profile.
  run(acl,[dir,'/deny','*S-1-1-0:(WD,AD)']);
  try{
    assert.throws(()=>fs.writeFileSync(path.join(dir,'canary'),'fixture'),/EACCES|EPERM/);
    const extra={PLUGIN_DATA:dir};
    assert.match(hook('SessionStart',id,{extra}),/Storage unavailable/);
    assert.equal(hook('PostToolUse',id,{extra}),'');
    assert.deepEqual(fs.readdirSync(dir),[]);
    const status=JSON.parse(run(process.execPath,[entry,'status',dir]));
    for(const result of [status,JSON.parse(run(process.execPath,[entry,'doctor',dir]))]){
      assert.equal(result.health,'storage-unavailable');
      assert.equal(result.reason,'access-or-open-denied');
    }
    const passive=JSON.parse(run(process.execPath,[entry,'status',dir,'--read-only']));
    assert.equal(passive.storageCheck,'unverified');
    assert.deepEqual(fs.readdirSync(dir),[]);
  }finally{run(acl,[dir,'/remove:d','*S-1-1-0']);}
  const ready=JSON.parse(run(process.execPath,[entry,'status',dir]));
  assert.equal(ready.health,'unobserved');
  assert.equal(ready.storageCheck,'writable');
  assert.deepEqual(fs.readdirSync(dir),[]);
  fs.writeFileSync(path.join(dir,'canary'),'restored');
});
test('Unicode paths, process restart, warning deduplication and recipient isolation',async()=>{
  const api=await import(pathToFileURL(entry));
  const seed='fixture-seed';
  const event={session_id:seed,hook_event_name:'UserPromptSubmit'};
  const reset=Math.floor(Date.now()/1000)+86400;
  for(const [offset,usedPercent] of [[-20000,79],[0,80]]){
    const at=Date.now()+offset;
    await api.observe(event,{dir:data,now:()=>at,read:async()=>({rateLimits:{limitId:'codex',planType:'pro',
      primary:{windowDurationMins:10080,resetsAt:reset,usedPercent}}})});
  }
  for(const who of [id,'fixture-peer']){
    const first=JSON.parse(hook('UserPromptSubmit',who)).hookSpecificOutput.additionalContext;
    assert.match(first,/Weekly.*20%/);
    assert.match(first,/unconfigured/);
    assert.equal(hook('PostToolUse',who),'');
  }
  run(process.execPath,[entry,'arm-test',data]);
  assert.equal(hook('PostToolUse','fixture-peer'),'');
  assert.match(hook('PostToolUse'),/SYNTHETIC/);
  assert.equal(hook('PostToolUse'),'');
  const initial=cli('doctor','--read-only').reliability;
  assert.equal(initial.version,version);
  assert.ok(initial.days.reduce((n,d)=>n+d.attempts,0)>=2);
  assert.equal(initial.detailsUntil,null);
  assert.ok(cli('diagnostics','on').detailsUntil>Date.now());
  assert.deepEqual(cli('doctor','--read-only','--details').reliability.events,[]);
  assert.equal(cli('diagnostics','off').detailsUntil,null);
  const date=cli('status').daily.date;
  cli('configure',date,'--user-authorized','dailyLimit=10');
  cli('reconcile',date,'24','4',String(reset),'--from-ledger');
  assert.equal(cli('status').daily.left,6);
  const storage=cli('status').storage;
  assert.equal(storage.retainedSessions,3);
  assert.ok(storage.databaseBytes>0&&storage.walBytes>=0);
  assert.equal(cli('doctor').storage.retainedSessions,3);
  assert.equal(cli('status').health,'healthy');
});
for(const [TZ,midnight] of [
  ['Europe/Berlin','2026-03-29T22:00:00Z'],['America/New_York','2026-11-02T05:00:00Z'],
  ['Asia/Kathmandu','2026-12-13T18:15:00Z']
]){
  test('local midnight and fresh-process recovery in '+TZ,()=>{
    const dir=join(TZ.replace('/','-'));
    const sample=`import {observe,doctor,changeAllowance} from './plugin.mjs';
      const dir=process.env.PLUGIN_DATA,id=process.env.CODEX_THREAD_ID;
      const at=Number(process.env.AT),reset=Number(process.env.RESET);
      await observe({session_id:id,hook_event_name:'UserPromptSubmit'},{dir,now:()=>at,
        read:async()=>({rateLimits:{limitId:'codex',planType:'pro',primary:{
          windowDurationMins:10080,resetsAt:reset,usedPercent:30}}})});
      if(process.env.SETUP==='yes'){
        const options={issuer:id,scope:'shared',authorized:true,date:doctor(dir,at,id).daily.date};
        changeAllowance(dir,{...options,operation:'configure',changes:{dailyLimit:10}},at);
        changeAllowance(dir,{...options,operation:'reconcile',baseline:74,used:4,reset},at);
      }
      console.log(JSON.stringify(doctor(dir,at,id).daily));`;
    const epoch=Date.parse(midnight);
    const read=(offset,setup=false)=>JSON.parse(run(process.execPath,['--input-type=module','-e',sample],
      {cwd:path.dirname(entry),extra:{TZ,PLUGIN_DATA:dir,AT:String(epoch+offset),RESET:String(epoch/1000+86400),SETUP:setup?'yes':'no'}}));
    const prior=read(-30000,true);
    assert.equal(prior.timeZone,new Intl.DateTimeFormat('en',{timeZone:TZ}).resolvedOptions().timeZone);
    assert.equal(prior.left,6);
    assert.equal(read(-1).left,6);
    const next=read(1);
    assert.notEqual(next.date,prior.date);
    assert.equal(next.left,10);
  });
}
test('fresh processes recover a missing database and quarantine complete policy loss',()=>{
  const dir=join('lost storage');
  fs.mkdirSync(dir);
  for(const file of ['shadow.sqlite','daily-recovery.json'])
    fs.copyFileSync(path.join(data,file),path.join(dir,file));
  const sample=who=>JSON.parse(run(process.execPath,['--input-type=module','-e',`
    import {observe,doctor} from './plugin.mjs';
    const dir=process.env.PLUGIN_DATA,id=process.env.CODEX_THREAD_ID;
    const notices=[];
    await observe({session_id:id,hook_event_name:'UserPromptSubmit'},{
      deliver:async m=>notices.push(m.hookSpecificOutput.additionalContext),
      read:async()=>({rateLimits:{limitId:'codex',planType:'pro',primary:{
        windowDurationMins:10080,usedPercent:80,resetsAt:Math.floor(Date.now()/1000)+86400}}})});
    const {health,daily}=doctor(dir,Date.now(),id);
    console.log(JSON.stringify({health,daily,notices}));`],
    {cwd:path.dirname(entry),extra:{PLUGIN_DATA:dir,CODEX_THREAD_ID:who}}));
  fs.unlinkSync(path.join(dir,'shadow.sqlite'));
  assert.equal(sample(id).daily.left,6);
  for(const file of ['shadow.sqlite','daily-recovery.json'])fs.unlinkSync(path.join(dir,file));
  for(const who of [id,'fixture-peer']){
    const first=sample(who);
    assert.equal(first.health,'degraded');
    assert.equal(first.daily.status,'unconfigured');
    assert.equal(first.daily.left,null);
    assert.match(first.notices.join(),/shared ledger/);
    assert.deepEqual(sample(who).notices,[]);
  }
});
test('picker ZIP and local marketplace coexist without borrowing settings, trust or receipts',async()=>{
  const picker=path.join(repo,'dist','private-'+version,'windows-x64','fuel-guard-'+version+'-picker.zip');
  assert.equal(hash(picker),hash(zip.replace('-windows.zip','-picker.zip')));
  assert.equal(hash(picker),fs.readFileSync(picker+'.sha256','utf8').split(/\s/)[0]);
  const folder=path.join(home,'plugins','cache','created-by-me-remote','fuel-guard-preview',version);
  const remote=path.join(folder,'plugin.mjs');
  const target=path.join(home,'plugins','data','fuel-guard-preview-created-by-me-remote');
  ps('Expand-Archive -LiteralPath $env:ZIP -DestinationPath $env:DEST',{extra:{ZIP:picker,DEST:folder}});
  assert.equal(hash(remote),hash(entry));
  // Simulate a picker exposing only one read-only skill.
  for(const visible of ['doctor','status']){
    const file=path.join(folder,'skills','fuel-'+visible,'SKILL.md');
    const text=fs.readFileSync(file,'utf8');
    for(const sibling of ['configure','override']){
      const link='../fuel-'+sibling+'/SKILL.md';
      assert.ok(text.includes('('+link+')'));
      assert.match(fs.readFileSync(path.resolve(path.dirname(file),link),'utf8'),
        sibling==='configure'?/setup --profile/:/preview-override --profile/);
    }
  }
  for(const location of [folder,path.dirname(entry)]){
    assert.equal(fs.readFileSync(path.join(location,'LICENSE'),'utf8').trim().replaceAll('\r\n','\n'),
      fs.readFileSync(path.join(repo,'LICENSE'),'utf8').trim().replaceAll('\r\n','\n'));
  }
  const labels=JSON.parse(fs.readFileSync(path.join(folder,'hooks','hooks.json'))).hooks;
  for(const group of Object.values(labels))assert.ok(group[0].hooks[0].statusMessage.includes(version));
  const before=['shadow.sqlite','daily-recovery.json','delivery-test.json'].map(file=>hash(path.join(data,file)));
  // A normal tool CLI has no hook-supplied PLUGIN_DATA.
  const call=(cmd,...args)=>run(process.execPath,[remote,cmd,'--profile',...args],{extra:{PLUGIN_DATA:undefined}});
  const status=(...args)=>JSON.parse(call('status',...args));
  assert.equal(status().health,'unobserved');
  assert.ok(!fs.existsSync(target));
  const api=await import(pathToFileURL(remote));
  const reset=Math.floor(Date.now()/1000)+86400;
  await api.observe({session_id:id,hook_event_name:'UserPromptSubmit'},{dir:target,
    read:async()=>fixtureReading(reset)});
  const report=status('--hooks');
  assert.equal(report.installation.id,'fuel-guard-preview@created-by-me-remote');
  assert.equal(report.installation.version,version);
  assert.equal(report.runtime.source,'external');
  assert.ok(report.installation.otherCached.some(x=>x.id===plugin));
  assert.deepEqual(report.hooks.otherEnabled,[plugin]);
  assert.equal(report.hooks.status,'unverified');
  const day=report.daily.date;
  const acl=path.join(system,'System32','icacls.exe');
  // A prior status read can leave existing sidecars usable even under a create deny.
  const {DatabaseSync}=await import('node:sqlite');
  const writer=new DatabaseSync(path.join(target,'shadow.sqlite'));
  try{writer.exec('PRAGMA wal_checkpoint(TRUNCATE)');}finally{writer.close();}
  assert.ok(!fs.existsSync(path.join(target,'shadow.sqlite-wal')));
  let confirmation;
  run(acl,[target,'/deny','*S-1-1-0:(WD,AD)']);
  try{
    confirmation=restrictedPreview(target,status,call);
  }finally{run(acl,[target,'/remove:d','*S-1-1-0']);}
  const submit=prompt=>run(process.execPath,[remote,'--advisories'],{extra:{PLUGIN_DATA:target},
    input:JSON.stringify({session_id:id,hook_event_name:'UserPromptSubmit',prompt})});
  assert.equal(status().settings.creditStep,25);
  assert.match(submit(confirmation),/confirmation accepted/);
  const afterSave=status('--hooks');
  const promptRow=afterSave.hooks.handlers.find(h=>h.event==='userPromptSubmit');
  assert.equal(afterSave.hooks.reason,'source-not-listed');
  assert.equal(promptRow.status,'unverified');
  assert.equal(promptRow.activity,'fresh');
  assert.equal(afterSave.observation.hookRuns.version,version);
  assert.deepEqual(status().settings.weeklyThresholds,[35,15,5]);
  assert.deepEqual(status().settings.thresholds,[20,10,5]);
  call('reconcile',day,'71','1',String(reset),'--from-ledger');
  const active={...report.installation,data:target};
  const read=async()=>({...fixtureReading(reset),accountId:'fixture-account'});
  await api.observe({session_id:id,hook_event_name:'PostToolUse'},{dir:target,active,read,deliver:async()=>{}});
  for(const value of ['floor=53','revoke']){
    let preview;
    run(acl,[target,'/deny','*S-1-1-0:(WD,AD)']);
    try{
      preview=JSON.parse(call('preview-override','thread',value));
    }finally{run(acl,[target,'/remove:d','*S-1-1-0']);}
    const prompt=preview.confirmation;
    await api.observe({session_id:id,hook_event_name:'UserPromptSubmit',prompt},
      {dir:target,active,read,deliver:async()=>{}});
    assert.equal(status().daily.threadGrant,value==='revoke'?null:18);
    assert.equal(status().daily.policyRevision,preview.revision);
  }
  for(const value of [new Date(Date.now()+60000).toISOString().split('.')[0]+'Z','withdraw']){
    let preview;
    run(acl,[target,'/deny','*S-1-1-0:(WD,AD)']);
    try{preview=JSON.parse(call('preview-waiver','shared',value));}
    finally{run(acl,[target,'/remove:d','*S-1-1-0']);}
    await api.observe({session_id:id,hook_event_name:'UserPromptSubmit',prompt:preview.confirmation},
      {dir:target,active,read,deliver:async()=>{}});
    assert.equal(status().daily.status,value==='withdraw'?'active':'waived');
    assert.equal(status().daily.policyRevision,preview.revision);
  }
  call('override',day,'thread','18','--user-authorized');
  assert.equal(status().daily.left,17);
  call('override',day,'thread','revoke','--user-authorized');
  assert.equal(JSON.parse(call('doctor','--read-only')).settings.creditStep,5);
  assert.equal(status().daily.left,14);
  call('arm-test');
  assert.ok(fs.existsSync(path.join(target,'delivery-test.json')));
  for(const cmd of ['configure','override','reconcile','arm-test']){
    const stderr=run(process.execPath,[remote,cmd,'--profile',day,'--user-authorized','creditStep=9'],{fail:true});
    assert.match(stderr,/No profile selected/);
  }
  assert.deepEqual(['shadow.sqlite','daily-recovery.json','delivery-test.json'].map(file=>hash(path.join(data,file))),before);
});
for(const variant of ['windows-x64','universal'])test(variant+' private picker kit in a fresh Windows profile, prompts and synthetic gap through packaged callbacks',async()=>{
  const profile=join('tester kit '+variant,'.codex');
  const root=path.join(profile,'plugins/cache/created-by-me-remote/fuel-guard-preview',version);
  const dir=path.join(profile,'plugins/data/fuel-guard-preview-created-by-me-remote');
  const shared=variant==='universal';
  const picker=path.join(repo,'dist','private-'+version,variant,'fuel-guard-'+version+(shared?'-universal':'')+'-picker.zip');
  assert.equal(hash(picker),fs.readFileSync(picker+'.sha256','utf8').split(/\s/)[0]);
  const extra={CODEX_HOME:profile,PLUGIN_DATA:undefined};
  fs.mkdirSync(profile,{recursive:true});
  assert.deepEqual(fs.readdirSync(profile),[]);
  ps('Expand-Archive -LiteralPath $env:ZIP -DestinationPath $env:DEST',{extra:{...extra,ZIP:picker,DEST:root}});
  const file=path.join(root,'plugin.mjs');
  const {observe}=await import(pathToFileURL(file));
  const {hooks}=JSON.parse(fs.readFileSync(path.join(root,'hooks/hooks.json')));
  await rehearseKit({observe,data:dir,
    call:(cmd,...args)=>run(process.execPath,[file,cmd,'--profile',...args],{extra}),
    invoke:(hook_event_name,prompt='',session_id=id)=>{
      const handler=hooks[hook_event_name][0].hooks[0];
      const command=shared?handler.commandWindows:handler.command.replace('${PLUGIN_ROOT}',root.replaceAll('\\','/'));
      const cwd=projects[session_id===id?0:1];
      return ps(command,{extra:{...extra,PLUGIN_ROOT:root,PLUGIN_DATA:dir},cwd,input:JSON.stringify({hook_event_name,session_id,prompt,cwd})});
    }});
});

for(const prior of ['0.9.0','0.9.1'])test('Windows picker to universal and rollback from '+prior,async()=>{
  const profile=join('universal upgrade '+prior,'.codex'),name='fuel-guard-preview';
  const cache=path.join(profile,'plugins/cache/created-by-me-remote',name);
  const dir=path.join(profile,'plugins/data',name+'-created-by-me-remote');
  const extra={CODEX_HOME:profile,PLUGIN_DATA:dir};
  const install=(v,suffix)=>{
    const archive=path.join(repo,'dist','fuel-guard-'+v+suffix+'-picker.zip');
    assert.equal(hash(archive),fs.readFileSync(archive+'.sha256','utf8').split(/\s/)[0]);
    const root=path.join(cache,v);
    ps('Expand-Archive -LiteralPath $env:ZIP -DestinationPath $env:DEST',
      {extra:{...extra,ZIP:archive,DEST:root}});
    const file=path.join(root,'plugin.mjs');
    const call=(cmd,...args)=>JSON.parse(run(process.execPath,[file,cmd,'--profile',...args],{extra}));
    return {file,root,call,status:()=>call('status','--read-only')};
  };
  const old=install(prior,''),reset=Math.floor(Date.now()/1000)+86400;
  const seed=async(entry,used,at)=>{
    const {observe}=await import(pathToFileURL(entry));
    const reading=fixtureReading(reset);
    reading.accountId='fixture-account';
    reading.rateLimits.primary.usedPercent=used;
    await observe({session_id:id,hook_event_name:'UserPromptSubmit'},
      {dir,initialize:true,now:()=>at,read:async()=>reading});
  };
  await seed(old.file,30,Date.now()-20000);
  const date=old.status().daily.date;
  old.call('configure',date,'--user-authorized','creditStep=5','dailyLimit=12');
  old.call('override',date,'shared','18','--user-authorized');
  const before=old.status();
  assert.equal(before.daily.sharedGrant,18);
  const current=install(version,'-universal');
  assert.deepEqual(current.status().settings,before.settings);
  assert.deepEqual(current.status().daily,before.daily);
  await seed(current.file,33,Date.now());
  const after=current.status();
  assert.equal(after.daily.used,3);
  assert.equal(after.daily.left,15);
  assert.equal(after.daily.sharedGrant,18);
  assert.equal(after.recovery,'backed-up');
  // Make the candidate unavailable, then reopen the same current ledger.
  fs.renameSync(current.root,join('removed candidate '+prior));
  assert.deepEqual(old.status().daily,after.daily);
  assert.deepEqual(old.status().settings,before.settings);
});

test('packaged private handoff through local CLI and isolated profiles',async()=>{
  await rehearseTransfer(lab,path.dirname(entry),env);
});
test('installed ZIP migrates and rolls back synthetic v0.3.3 accounting',()=>{
  const git=process.env.PATH.split(';').find(d=>path.isAbsolute(d)&&fs.existsSync(path.join(d,'git.exe')));
  assert.ok(git,'Git for Windows required');
  const result=run(process.execPath,['scripts/probe-upgrade.mjs',entry],{cwd:repo,extra:{
    PATH:cleanPath+';'+git,GIT_CONFIG_NOSYSTEM:'1',GIT_CONFIG_GLOBAL:join('empty.gitconfig')}});
  assert.match(result,/re-upgrade passed/);
  const legacy=run(process.execPath,['scripts/probe-device-upgrade.mjs',entry],{cwd:repo,extra:{
    PATH:cleanPath+';'+git,GIT_CONFIG_NOSYSTEM:'1',GIT_CONFIG_GLOBAL:join('empty.gitconfig')}});
  assert.match(legacy,/PASS 0.7.9/);
});
for(const prior of ['0.8.0','0.8.4','0.8.6'])test('upgrade and reconcile rollback from '+prior,()=>{
  const previous=path.join(repo,'dist','fuel-guard-'+prior+'-windows.zip');
  assert.equal(hash(previous),fs.readFileSync(previous+'.sha256','utf8').split(/\s/)[0]);
  const base=join('switch versions '+prior);
  const sandbox=path.join(base,'home');
  const catalog=path.join(base,'catalog');
  const dir=path.join(sandbox,'plugins','data','fuel-guard-preview-fuel-guard-lab');
  const extra={CODEX_HOME:sandbox,PLUGIN_DATA:dir};
  fs.mkdirSync(sandbox,{recursive:true});
  const install=(archive,v,first=false)=>{
    // Never overlay a downgrade onto files added by a later release.
    if(fs.existsSync(catalog))fs.renameSync(catalog,path.join(fs.mkdtempSync(path.join(base,'prior-')),'catalog'));
    ps('Expand-Archive -LiteralPath $env:ZIP -DestinationPath $env:DEST',
      {extra:{...extra,ZIP:archive,DEST:catalog}});
    audit(catalog,{legacy080:v==='0.8.0',prior:v===prior?v:null});
    if(first)run(codex,['plugin','marketplace','add',catalog],{extra});
    const {installedPath}=JSON.parse(run(codex,['plugin','add',plugin,'--json'],{extra}));
    const expected=path.join(sandbox,'plugins','cache','fuel-guard-lab','fuel-guard-preview',v);
    assert.equal(path.relative(expected,installedPath),'');
    const file=path.join(expected,'plugin.mjs');
    assert.equal(hash(file),hash(path.join(catalog,'plugins','fuel-guard-preview','plugin.mjs')));
    return (...args)=>JSON.parse(run(process.execPath,[file,args[0],'--profile',...args.slice(1)],{extra}));
  };
  const old=install(previous,prior,true);
  // Seed through the older installed version with no account access.
  const priorEntry=path.join(sandbox,'plugins','cache','fuel-guard-lab','fuel-guard-preview',prior,'plugin.mjs');
  const reset=Math.floor(Date.now()/1000)+86400;
  run(process.execPath,['--input-type=module','-e',`import {observe} from './plugin.mjs';
    await observe({session_id:process.env.CODEX_THREAD_ID,hook_event_name:'PostToolUse'},{
      now:()=>Date.now()-35000,read:async()=>({rateLimits:{limitId:'codex',planType:'pro',primary:{
        windowDurationMins:10080,usedPercent:30,resetsAt:Number(process.env.RESET)}}})});`],
      {cwd:path.dirname(priorEntry),extra:{...extra,RESET:String(reset)}});
  const copy=(from,to)=>{
    fs.mkdirSync(to,{recursive:true});
    for(const name of ['shadow.sqlite','daily-recovery.json'])
      fs.copyFileSync(path.join(from,name),path.join(to,name));
  };
  const date=old('status').daily.date;
  old('configure',date,'--user-authorized','creditStep=75','dailyLimit=10');
  old('reconcile',date,'74','4',String(reset),'--from-ledger');
  const saved=path.join(base,'before');
  copy(dir,saved);
  const partial=path.join(base,'partial');
  fs.mkdirSync(partial);
  fs.copyFileSync(priorEntry,path.join(partial,'plugin.mjs'));
  assert.throws(()=>audit(partial));
  assert.equal(old('status').daily.left,6);
  const neighbor=path.join(sandbox,'plugins','cache','other-source','other-plugin','1.0.0');
  fs.mkdirSync(neighbor,{recursive:true});
  const sentinel=path.join(neighbor,'plugin.mjs');
  fs.writeFileSync(sentinel,'// unrelated');
  const current=install(zip,version);
  assert.equal(current('status').settings.creditStep,75);
  assert.equal(current('status').daily.left,6);
  current('configure',date,'--user-authorized','creditStep=50');
  assert.equal(current('status').settings.creditStep,50);
  run(process.execPath,['--input-type=module','-e',`import {observe} from './plugin.mjs';
    await observe({session_id:process.env.CODEX_THREAD_ID,hook_event_name:'PostToolUse'},{
      read:async()=>({rateLimits:{limitId:'codex',planType:'pro',primary:{
        windowDurationMins:10080,usedPercent:33,resetsAt:Number(process.env.RESET)}}})});`],
      {cwd:path.join(sandbox,'plugins','cache','fuel-guard-lab','fuel-guard-preview',version),extra:{...extra,RESET:String(reset)}});
  assert.equal(current('status').daily.left,3);
  const latest=path.join(base,'latest');
  copy(dir,latest);
  install(previous,prior);
  const restored=path.join(base,'restored');
  copy(saved,restored);
  const result=JSON.parse(run(process.execPath,[priorEntry,'status',restored],{extra}));
  assert.equal(result.settings.creditStep,75);
  assert.equal(result.daily.left,6); // stale backup must never be used as live balance
  const after=JSON.parse(run(process.execPath,[priorEntry,'status',latest],{extra}));
  assert.equal(after.daily.left,3);
  assert.equal(after.settings.creditStep,50);
  run(codex,['plugin','remove',plugin],{extra});
  run(codex,['plugin','marketplace','remove','fuel-guard-lab'],{extra});
  assert.equal(fs.readFileSync(sentinel,'utf8'),'// unrelated');
});
test('uninstall removes callbacks in both projects and preserves independent instructions and recoverable data',async()=>{
  const {doctor}=await import(pathToFileURL(entry));
  const saved=doctor(data);
  const dbHash=hash(path.join(data,'shadow.sqlite'));
  const recoveryHash=hash(path.join(data,'daily-recovery.json'));
  const other=path.join(home,'AGENTS.md');
  fs.writeFileSync(other,'Unrelated fixture instructions',{flag:'wx'});
  run(codex,['plugin','remove',plugin]);
  run(codex,['plugin','marketplace','remove','fuel-guard-lab']);
  assert.equal(fs.existsSync(entry),false);
  assert.equal(fs.readFileSync(other,'utf8'),'Unrelated fixture instructions');
  const rows=registrations(path.join(repo,'src'));
  assert.deepEqual(rows,projects.map(()=>({hooks:[],skills:[]})));
  assert.equal(hash(path.join(data,'shadow.sqlite')),dbHash);
  assert.equal(hash(path.join(data,'daily-recovery.json')),recoveryHash);
  assert.equal(doctor(data).recovery,'backed-up');
  assert.deepEqual(doctor(data).settings,saved.settings);
});
