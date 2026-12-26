import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {execFileSync,spawnSync} from 'node:child_process';
import {runInNewContext} from 'node:vm';
import {packageInput} from '../scripts/package-input.mjs';
import {targetFor,targets} from '../scripts/targets.mjs';
import {classifyHooks} from '../src/diagnostics.mjs';

const repo=fileURLToPath(new URL('../',import.meta.url));
const read=file=>fs.readFileSync(file,'utf8');
const events=['SessionStart','UserPromptSubmit','PostToolUse'];
const windows=process.platform==='win32';
function build(t,advisories=true){
  const args=['scripts/build-plugin.mjs','--target=universal'];
  if(advisories)args.push('--advisories');
  const root=execFileSync(process.execPath,args,{cwd:repo,encoding:'utf8'}).trim();
  assert.equal(path.dirname(root),path.join(repo,'.local'));
  t.after(()=>fs.rmSync(root,{recursive:true,force:true,maxRetries:3}));
  const plugin=path.join(root,'plugins/fuel-guard-preview');
  const sourcePath=path.join(plugin,'hooks/hooks.json');
  const {hooks}=JSON.parse(read(sourcePath));
  return {root,plugin,hooks,sourcePath};
}

test('universal artifact stays separate from native platform targets and passes the package audit',t=>{
  assert.throws(()=>targetFor('universal'),/Unknown Fuel Guard target/);
  const {root,plugin}=build(t);
  const hashes=packageInput(repo,root,{unix:true});
  assert.ok(hashes.has('plugins/fuel-guard-preview/launch.sh'));
  assert.equal(JSON.parse(read(path.join(plugin,'.codex-plugin/plugin.json'))).name,'fuel-guard-preview');
  const sh=read(path.join(plugin,'launch.sh'));
  assert.doesNotMatch(sh,/\r/);
  for(const target of Object.values(targets))
    for(const node of target.nodes??[])assert.ok(sh.includes(node));
  if(!windows)execFileSync('/bin/sh',['-n',path.join(plugin,'launch.sh')]);
});

for(const mode of [false,true])test('one platform-aware command per event, advisories='+mode,t=>{
  const {hooks}=build(t,mode);
  assert.deepEqual(Object.keys(hooks),events);
  for(const event of events){
    assert.equal(hooks[event].length,1);
    const {hooks:handlers}=hooks[event][0];
    assert.equal(handlers.length,1);
    const h=handlers[0];
    assert.equal(h.type,'command');
    assert.equal(h.timeout,3);
    assert.equal(h.command,'case "$PLUGIN_ROOT" in /*) ;; *) exit 1 ;; esac; exec /bin/sh "$PLUGIN_ROOT/launch.sh"'+(mode?' --advisories':''));
    assert.match(h.commandWindows,/\$env:ProgramFiles.*nodejs\\node\.exe/);
    assert.match(h.commandWindows,/\$env:NODE_OPTIONS=\$null.*\$env:NODE_PATH=\$null.*& \$node/);
    assert.ok(h.commandWindows.endsWith('"$env:PLUGIN_ROOT/plugin.mjs"'+(mode?' --advisories':'')+'; exit $LASTEXITCODE'));
    assert.doesNotMatch(h.commandWindows,/\/bin\/sh|\$\{PLUGIN_ROOT\}/);
  }
});

test('entry guard accepts only the four supported Node platform pairs',t=>{
  const {plugin}=build(t);
  const body=read(path.join(repo,'src/plugin.mjs')),generated=read(path.join(plugin,'plugin.mjs'));
  assert.ok(generated.endsWith(body));
  const guard=generated.slice(0,-body.length);
  for(const platform of ['win32','darwin','linux','freebsd']){
    for(const arch of ['x64','arm64','ia32']){
      const supported=['win32-x64','darwin-arm64','linux-x64','linux-arm64'].includes(platform+'-'+arch);
      let exitCode=0;
      runInNewContext(guard,{process:{platform,arch,exit:code=>{exitCode=code;}},console:{error(){}}});
      assert.equal(exitCode,supported?0:1,platform+'-'+arch);
    }
  }
});

test('all four skills preserve each original argument list for both launchers',t=>{
  const {plugin}=build(t);
  const names=fs.readdirSync(path.join(plugin,'skills')).sort();
  assert.deepEqual(names,['fuel-configure','fuel-doctor','fuel-override','fuel-status']);
  for(const name of names){
    const file=path.join('skills',name,'SKILL.md');
    const source=read(path.join(repo,file)),skill=read(path.join(plugin,file));
    const args=[...source.matchAll(/`& \$node \$entry ([^`]+)`/g)].map(m=>m[1]);
    assert.ok(args.length>0&&skill.includes('../../plugin.mjs')&&skill.includes('../../launch.sh'));
    assert.deepEqual([...skill.matchAll(/`& \$node \$entry ([^`]+)`/g)].map(m=>m[1]),args);
    assert.deepEqual([...skill.matchAll(/`\/bin\/sh "\$entry" ([^`]+)`/g)].map(m=>m[1]),args);
  }
});

test('doctor checks the active file, selected command, trust and duplicates separately',t=>{
  const {plugin,hooks,sourcePath}=build(t);
  const active={id:'fuel-guard-preview@lab',entry:path.join(plugin,'plugin.mjs')};
  const rows=events.map(key=>{
    const h=hooks[key][0].hooks[0];
    return {eventName:key[0].toLowerCase()+key.slice(1),pluginId:active.id,source:'plugin',sourcePath,
      enabled:true,trustStatus:'untrusted',command:windows?h.commandWindows:h.command};
  });
  const first=()=>classifyHooks(rows,active).handlers[0].status;
  assert.equal(first(),'review-required');
  for(const r of rows)r.trustStatus='trusted';
  assert.equal(classifyHooks(rows,active).status,'ready');
  rows[0].sourcePath=path.join(plugin,'old','hooks','hooks.json');
  assert.equal(first(),'entry-mismatch');
  rows[0].command='node "'+active.entry+'" "'+path.join(plugin,'launch.sh')+'"';
  assert.equal(first(),'entry-mismatch');
  rows[0].sourcePath=sourcePath;
  assert.equal(first(),'entry-mismatch');
  rows[0].command=windows?hooks.SessionStart[0].hooks[0].commandWindows:hooks.SessionStart[0].hooks[0].command;
  const saved=rows[0].command;
  const other=hooks.SessionStart[0].hooks[0];
  rows[0].command=windows?other.command:other.commandWindows;
  assert.equal(first(),'entry-mismatch');
  rows[0].command=saved+' --extra';
  assert.equal(first(),'entry-mismatch');
  rows[0].command=saved;
  rows.push(rows[0]);
  assert.equal(first(),'duplicate');
});

test('missing and relative hook roots never execute a project entry',t=>{
  const {root,hooks}=build(t);
  const h=hooks.SessionStart[0].hooks[0];
  const dir=path.join(root,'relative');
  fs.mkdirSync(dir);
  fs.writeFileSync(path.join(dir,'plugin.mjs'),"console.log('fixture')");
  fs.writeFileSync(path.join(dir,'launch.sh'),'echo fixture\n');
  const exe=windows?path.join(process.env.SystemRoot,'System32/WindowsPowerShell/v1.0/powershell.exe'):'/bin/sh';
  // Set the special folder inside the child so startup cannot reset it to
  // the runner's system installation. Pass the fixture as data, never code.
  const args=windows?['-NoProfile','-NonInteractive','-Command',
    '$env:ProgramFiles=$env:FG_FIXTURE_DIR; '+h.commandWindows]:['-c',h.command];
  // setup-node can supply Node from the tool cache. Exercise the unchanged
  // Program Files lookup with the test runner's own binary in a disposable tree.
  const env={...process.env};
  if(windows){
    env.FG_FIXTURE_DIR=path.join(root,'Program Files');
    fs.mkdirSync(path.join(env.FG_FIXTURE_DIR,'nodejs'),{recursive:true});
    fs.copyFileSync(process.execPath,path.join(env.FG_FIXTURE_DIR,'nodejs','node.exe'));
    const major=execFileSync(exe,[...args.slice(0,-1),
      '(Get-Item -LiteralPath (Join-Path $env:FG_FIXTURE_DIR "nodejs/node.exe")).VersionInfo.FileMajorPart'],
      {env,encoding:'utf8',timeout:5000,windowsHide:true});
    assert.equal(Number(major),Number(process.versions.node.split('.')[0]));
  }
  for(const value of ['relative','',dir]){
    const result=spawnSync(exe,args,{cwd:root,env:{...env,PLUGIN_ROOT:value},encoding:'utf8',timeout:5000,windowsHide:true});
    assert.ifError(result.error);
    if(value===dir){
      if(result.status!==0){
        const reasons=[/Absolute Fuel Guard/,/requires standard Windows Node/,/cannot find/i,/access is denied/i,
          /ParserError/i,/bad option/i,/not recognized/i,/cannot be loaded/i,/invalid/i,/not found/i,/ERR_MODULE/];
        const reason=reasons.findIndex(pattern=>pattern.test(result.stderr));
        throw Error('FG_LAUNCH_'+(reason<0?'UNKNOWN':reason)+' '+result.stderr);
      }
      assert.equal(result.stdout.trim(),'fixture');
    }else{
      assert.notEqual(result.status,0);
      assert.equal(result.stdout,'');
    }
  }
});
