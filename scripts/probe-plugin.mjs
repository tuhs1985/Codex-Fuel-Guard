// Local-only marketplace installation. No changes to the signed-in profile.
import './build-plugin.mjs';
import {execFileSync} from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import {pathToFileURL,fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';
import {discoverCodex} from '../src/discovery.mjs';
import {AppServer} from '../src/protocol.mjs';

const root=fileURLToPath(new URL('../.local/',import.meta.url));
const lab=fs.mkdtempSync(path.join(root,'isolated-'));
const executable=discoverCodex({env:{LOCALAPPDATA:path.join(process.env.USERPROFILE,'AppData','Local'),PATH:''}});
const env={...process.env,CODEX_HOME:lab,PLUGIN_DATA:path.join(lab,'test-data')};
const run=(exe,args,input)=>execFileSync(exe,args,{env,input,encoding:'utf8',windowsHide:true,timeout:10000});
const install=(...args)=>JSON.parse(run(executable,['plugin',...args,'--json']));
const advisories=process.argv.includes('--advisories');
install('marketplace','add',path.join(root,advisories?'plan-advisories':'plan-shadow'));
const {installedPath,pluginId}=install('add','fuel-guard-preview@fuel-guard-lab');
const rpc=new AppServer({executable,codexHome:lab});
const cwds=['alpha','beta'].map(name=>path.join(lab,name));
for(const dir of cwds)fs.mkdirSync(dir);
const commands=new Map();
try{
  await rpc.connect();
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
