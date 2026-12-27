import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import os from 'node:os';
import fs from 'node:fs';
import {installation,classifyHooks,otherCopies,hookEvidence} from '../src/diagnostics.mjs';

const name='fuel-guard-preview',version='0.7.6';
function profile(t){
  const home=fs.mkdtempSync(path.join(os.tmpdir(),'fuel identity '));
  t.after(()=>fs.rmSync(home,{recursive:true,force:true}));
  function install(source){
    const folder=path.join(home,'plugins','cache',source,name,version);
    fs.mkdirSync(path.join(folder,'.codex-plugin'),{recursive:true});
    fs.writeFileSync(path.join(folder,'.codex-plugin','plugin.json'),JSON.stringify({name,version}));
    const entry=path.join(folder,'plugin.mjs');
    fs.writeFileSync(entry,'');
    return {home,entry,id:name+'@'+source,data:path.join(home,'plugins','data',name+'-'+source)};
  }
  return {home,install};
}
test('installed entry uniquely binds to marketplace and profile',t=>{
  const {install,home}=profile(t);
  for(const source of ['created-by-me-remote','fuel-guard-lab','other.catalog_1']){
    const {entry,id,data}=install(source);
    const result=installation(entry,{CODEX_HOME:home});
    assert.equal(result.id,id);
    assert.equal(result.data,data);
    assert.equal(result.version,version);
    assert.equal(installation(entry,{CODEX_HOME:home,PLUGIN_DATA:data}).id,id);
    assert.throws(()=>installation(entry,{CODEX_HOME:home,PLUGIN_DATA:home}));
    assert.throws(()=>installation(entry,{CODEX_HOME:path.dirname(home)}));
    assert.throws(()=>installation(entry,{CODEX_HOME:'relative'}));
    fs.writeFileSync(path.join(path.dirname(entry),'.codex-plugin','plugin.json'),JSON.stringify({name,version:'0.3.3'}));
    assert.throws(()=>installation(entry,{CODEX_HOME:home}));
  }
  assert.throws(()=>installation(path.join(home,'plugin.mjs'),{CODEX_HOME:home}));
});
test('another trusted source cannot prove picker trust, and two enabled sources are flagged',t=>{
  const {install}=profile(t);
  const a=install('created-by-me-remote'),b=install('fuel-guard-lab');
  const rows=p=>{
    const folder=path.dirname(p.entry),sourcePath=path.join(folder,'hooks','hooks.json');
    fs.mkdirSync(path.dirname(sourcePath),{recursive:true});
    const hooks={},command='node "$'+'{PLUGIN_ROOT}/plugin.mjs"';
    const result=['SessionStart','UserPromptSubmit','PostToolUse'].map(key=>{
      hooks[key]=[{hooks:[{type:'command',command}]}];
      return {eventName:key[0].toLowerCase()+key.slice(1),pluginId:p.id,source:'plugin',sourcePath,
        command:'node "'+p.entry.replaceAll('\\','/')+'"',enabled:true,trustStatus:'trusted'};
    });
    fs.writeFileSync(sourcePath,JSON.stringify({hooks}));
    return result;
  };
  assert.equal(classifyHooks(rows(b),a).status,'unverified');
  const both=classifyHooks([...rows(a),...rows(b)],a);
  assert.equal(both.status,'attention');
  assert.deepEqual(both.otherEnabled,[b.id]);
  assert.equal(classifyHooks([...rows(a),...rows(b).map(x=>({...x,enabled:false}))],a).status,'ready');
  assert.equal(classifyHooks(rows(a).map(x=>({...x,command:'node stale-version'})),a).status,'attention');
  assert.equal(classifyHooks(rows(a),null).status,'unverified');
});
test('peer cache is reported separately from proof of enabled hooks',t=>{
  const {install,home}=profile(t);
  const a=install('created-by-me-remote'),b=install('fuel-guard-lab');
  fs.mkdirSync(path.join(home,'plugins','cache','unrelated'));
  const result=otherCopies(installation(a.entry,{CODEX_HOME:home}));
  assert.deepEqual(result,[{id:b.id,version}]);
});

const saved=(id,event='post_tool_use')=>`[hooks.state."${id}:hooks/hooks.json:${event}:0:0"]
trusted_hash = "sha256:${'a'.repeat(64)}"
trusted_content_hash = "sha256:${'b'.repeat(64)}"
`;
test('saved decisions require both hashes for this exact source and never establish trust',t=>{
  const {install,home}=profile(t);
  const a=installation(install('created-by-me-remote').entry,{CODEX_HOME:home});
  const config=path.join(home,'config.toml');
  const read=()=>hookEvidence(classifyHooks([],a),a);
  assert.equal(read().handlers[0].savedTrust,'unknown');
  fs.writeFileSync(config,saved(a.id)+saved(name+'@other','session_start')+
    saved(a.id,'user_prompt_submit').replace('trusted_hash','unrelated'));
  const r=read();
  assert.equal(r.reason,'source-not-listed');
  assert.deepEqual(r.handlers.map(h=>h.savedTrust),['unknown','unknown','unknown']);
  fs.writeFileSync(config,saved(a.id)+saved(name+'@other','session_start')+'[misc]\nvalue="private"');
  const result=read();
  assert.deepEqual(result.handlers.map(h=>h.savedTrust),['not-found','not-found','recorded']);
  assert.ok(result.handlers.every(h=>h.status==='unverified'));
  assert.doesNotMatch(JSON.stringify(result),/private|sha256/);
  for(const content of [saved(a.id).repeat(2),'text="""\n'+saved(a.id)+'"""',saved(a.id).replace('sha256','sha1')]){
    fs.writeFileSync(config,content);
    assert.equal(read().handlers[2].savedTrust,'unknown');
  }
  const partial=classifyHooks([{pluginId:a.id,enabled:false,eventName:'postToolUse'}],a);
  assert.equal(hookEvidence(partial,a),partial);
  assert.equal(partial.handlers[2].status,'disabled');
});
test('hook fallback scopes activity to version and source and rejects future timestamps',t=>{
  const {install,home}=profile(t);
  const a=installation(install('created-by-me-remote').entry,{CODEX_HOME:home});
  const now=100000;
  const check=patch=>hookEvidence({status:'unverified',reason:'app-server-start'},a,{
    hookRuns:{id:a.id,version:a.version,sessionStart:1,userPromptSubmit:now,postToolUse:now+1,...patch}
  },now).handlers.map(h=>h.activity);
  assert.deepEqual(check({}),['stale','fresh','unobserved']);
  for(const patch of [{id:'other'},{version:'0.1.0'}])assert.deepEqual(check(patch),Array(3).fill('unobserved'));
});
