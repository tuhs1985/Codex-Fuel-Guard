// Native check for a clean checkout. No installer, hook trust or model requests.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {AppServer} from '../src/protocol.mjs';
import {packageInput} from './package-input.mjs';

const cli=process.argv[2],win=process.platform==='win32';
assert.ok(cli&&path.isAbsolute(cli)&&fs.statSync(cli).isFile(),'Pass the absolute Codex CLI path');
const repo=fileURLToPath(new URL('../',import.meta.url));
const lab=fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(),'fg lab ü $test ')));
const profile=path.join(lab,'.codex'),cwd=path.join(lab,'project');
const name='fuel-guard-preview',market='fuel-guard-lab',id=name+'@'+market;
const home=path.join(profile,'plugins','cache',market,name);
const prefix='plugins/'+name;
const read=file=>fs.readFileSync(file,'utf8');
let stage;
try{
  // Only allow system paths into child processes. AppServer inherits process.env.
  const env={HOME:lab,USERPROFILE:lab,CODEX_HOME:profile,TEMP:lab,TMP:lab,TMPDIR:lab,
    LANG:'en_US.UTF-8',XDG_CONFIG_HOME:lab,XDG_DATA_HOME:lab,XDG_CACHE_HOME:lab,
    APPDATA:path.join(lab,'Roaming'),LOCALAPPDATA:path.join(lab,'Local'),PATH:'/usr/bin:/bin'};
  if(win){
    for(const key of ['SystemRoot','windir','ProgramFiles','ProgramData','ComSpec','PATHEXT'])
      if(process.env[key])env[key]=process.env[key];
    env.PATH=[path.dirname(cli),path.join(env.SystemRoot,'System32'),env.SystemRoot].join(';');
  }
  for(const key of Object.keys(process.env))delete process.env[key];
  Object.assign(process.env,env);
  for(const dir of [cwd,profile,env.APPDATA,env.LOCALAPPDATA])fs.mkdirSync(dir,{recursive:true});
  const run=(exe,args,options={})=>execFileSync(exe,args,
    {cwd,timeout:15000,windowsHide:true,encoding:'utf8',...options});
  const output=run(process.execPath,['scripts/build-plugin.mjs','--target=universal','--advisories'],{cwd:repo}).trim();
  assert.equal(path.dirname(output),path.join(repo,'.local'));
  assert.match(path.basename(output),/^fuel-\d+\.\d+\.\d+-advisories-/);
  stage=output;
  packageInput(repo,stage,{unix:true});
  const built=path.join(stage,prefix);
  const {version}=JSON.parse(read(path.join(built,'.codex-plugin/plugin.json')));
  const root=path.join(home,version),entry=path.join(root,'plugin.mjs');
  // Node 24.13 on Windows can silently skip this unfiltered recursive copy.
  // Select the filtered copy path and reject unexpected non-file entries.
  fs.cpSync(built,root,{recursive:true,filter:source=>{
    const type=fs.lstatSync(source);
    assert.ok(type.isDirectory()||type.isFile(),"Unexpected staged entry: "+path.basename(source));
    return true;
  }});
  fs.writeFileSync(path.join(profile,'config.toml'),'[plugins."'+id+'"]\nenabled = true\n');
  const {hooks}=JSON.parse(read(path.join(root,'hooks/hooks.json')));
  const {installation,classifyHooks}=await import(pathToFileURL(path.join(root,'diagnostics.mjs')));
  const active=installation(entry);
  process.chdir(cwd);
  const versionString=run(cli,['--version']).trim();
  console.log(process.platform,process.arch,process.version,versionString);
  let rows;
  // Starting twice exercises cache reload without installing or trusting any hook.
  for(let pass=0;pass<2;pass++){
    const rpc=new AppServer({executable:cli,codexHome:profile});
    try{
      await rpc.connect();
      const cwds=[cwd],own=x=>x.pluginId===id;
      rows=(await rpc.rpc('hooks/list',{cwds})).data[0].hooks;
      assert.ok(rows.every(own),'Unexpected non-lab hook in disposable profile');
      const skills=(await rpc.rpc('skills/list',{cwds,forceReload:true})).data[0].skills;
      assert.deepEqual(skills.filter(s=>own(s)&&s.enabled).map(s=>s.name.split(':').at(-1)).sort(),
        ['fuel-configure','fuel-doctor','fuel-override','fuel-status']);
      assert.deepEqual(rows.map(h=>h.eventName).sort(),['postToolUse','sessionStart','userPromptSubmit']);
      assert.ok(rows.every(h=>h.enabled&&h.trustStatus==='untrusted'&&h.timeoutSec===3));
      const review=classifyHooks(rows,active);
      assert.ok(review.handlers.every(h=>h.status==='review-required'));
      for(const h of rows){
        const event=h.eventName[0].toUpperCase()+h.eventName.slice(1);
        const spec=hooks[event][0].hooks[0];
        assert.equal(h.command,win?spec.commandWindows:spec.command);
      }
    }finally{rpc.close();}
  }
  console.log('PASS two CLI listings, three untrusted native hooks, four enabled skills, doctor binding');
  const node=win?path.join(env.ProgramFiles,'nodejs','node.exe'):'/bin/sh';
  const args=win?[entry]:[path.join(root,'launch.sh')];
  const status=JSON.parse(run(node,[...args,'status','--profile','--read-only']));
  assert.equal(status.health,'unobserved');
  assert.equal(status.installation.version,version);
  assert.equal(status.runtime.platform,process.platform);
  assert.equal(status.runtime.arch,process.arch);
  console.log('PASS native read-only status in empty profile');

  // Exercise native stdin and argv transport using an inert echo entry. Never
  // execute commands from an existing profile or dispatch real Fuel Guard events.
  const echo=path.join(lab,'echo ü $test'),data=path.join(lab,'empty data');
  fs.mkdirSync(echo);
  fs.mkdirSync(data);
  fs.copyFileSync(path.join(root,'launch.sh'),path.join(echo,'launch.sh'));
  fs.writeFileSync(path.join(echo,'plugin.mjs'),`
    import fs from 'node:fs';
    if(process.env.NODE_OPTIONS||process.env.NODE_PATH)process.exit(9);
    console.log(JSON.stringify({args:process.argv.slice(2),input:fs.readFileSync(0,'utf8'),
      data:process.env.PLUGIN_DATA,arch:process.arch,platform:process.platform}));
  `);
  const shells=win?[path.join(env.SystemRoot,'System32/WindowsPowerShell/v1.0/powershell.exe')]:
    process.platform==='darwin'?['/bin/sh','/bin/zsh']:['/bin/sh'];
  for(const shell of shells)for(const h of rows){
    const input=JSON.stringify({event:h.eventName,fixture:true});
    const flags=win?['-NoProfile','-NonInteractive','-Command']:['-c'];
    const result=run(shell,[...flags,h.command],{timeout:3000,input,
      env:{...env,PLUGIN_ROOT:echo,PLUGIN_DATA:data,NODE_OPTIONS:'--invalid-fixture-option',NODE_PATH:cwd}});
    assert.deepEqual(JSON.parse(result),{args:['--advisories'],input,data,
      arch:process.arch,platform:process.platform});
  }
  assert.deepEqual(fs.readdirSync(data),[]);
  assert.equal(fs.existsSync(path.join(active.data,'shadow.sqlite')),false);
  console.log('PASS all three echo launches per shell within timeout, no ledger created',shells.map(s=>path.basename(s)).join(', '));
}finally{
  process.chdir(repo);
  if(stage)fs.rmSync(stage,{recursive:true,force:true,maxRetries:3});
  fs.rmSync(lab,{recursive:true,force:true,maxRetries:3});
}
