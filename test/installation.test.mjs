import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import os from 'node:os';
import fs from 'node:fs';
import {installation,classifyHooks,otherCopies} from '../src/diagnostics.mjs';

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
  const rows=p=>['sessionStart','userPromptSubmit','postToolUse'].map(eventName=>({
    eventName,pluginId:p.id,command:'node "'+p.entry+'"',enabled:true,trustStatus:'trusted'}));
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
