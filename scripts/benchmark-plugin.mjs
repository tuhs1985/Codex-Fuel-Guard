// Run from ordinary Windows with a signed-in Codex profile after building.
import fs from 'node:fs';
import {root as marketplace} from './build-plugin.mjs';
import {execFileSync} from 'node:child_process';
import {DatabaseSync} from 'node:sqlite';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
import assert from 'node:assert/strict';

const root=fileURLToPath(new URL('../.local/',import.meta.url));
const entry=path.join(marketplace,'plugins/fuel-guard-preview/plugin.mjs');
const dir=fs.mkdtempSync(path.join(root,'real-read-'));
console.log('Shadow data',dir);
let sample;
for(const session_id of ['benchmark-one','benchmark-two']){
  const start=performance.now();
  const output=execFileSync(process.execPath,['--disable-warning=ExperimentalWarning',entry],{
    input:JSON.stringify({hook_event_name:'PostToolUse',session_id}),
    windowsHide:true,env:{...process.env,PLUGIN_DATA:dir},timeout:3000});
  assert.equal(output.length,0);
  const elapsed=Math.round(performance.now()-start);
  const db=new DatabaseSync(path.join(dir,'shadow.sqlite'),{readOnly:true});
  const {state,failed}=JSON.parse(db.prepare('SELECT body FROM cache WHERE id=1').get().body);
  const session=db.prepare('SELECT id FROM recipients WHERE id=?').get(session_id);
  db.close();
  assert.equal(failed,false,'Quota reader unavailable');
  assert.ok(session);
  assert.ok(state.lastSample>0);
  if(sample)assert.equal(state.lastSample,sample);
  console.log({cached:!!sample,elapsed,windows:Object.values(state.windows).filter(w=>w.available).map(w=>[w.minutes,w.remaining]),
    balances:Object.values(state.credits).filter(c=>c.available).map(c=>c.balance)});
  sample=state.lastSample;
}
