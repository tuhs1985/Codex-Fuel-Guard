import test from 'node:test';
import assert from 'node:assert/strict';
import {inspect} from '../scripts/audit.mjs';
test('package allowlist rejects state, diagnostic receipts and unexpected code',()=>{
  for(const name of ['shadow.sqlite','plugins/fuel-guard-preview/daily-recovery.json',
    'delivery-123.claim','../README.md','scripts/helper.ps1','plugins/fuel-guard-preview/extra.mjs'])
    assert.throws(()=>inspect(name,Buffer.from('sample')),/Unexpected/);
});
test('package scanner rejects embedded user paths, credentials and session data',()=>{
  for(const value of ['C:/Users/fixture/demo','C:\\AI\\Projects\\fixture',
    'sk-'+'x'.repeat(24),'{"access_token":"test"}','{"session_id":"fixture"}',
    'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee','-----BEGIN PRIVATE KEY-----',
    'FG1.'+'x'.repeat(140)+'.'+'z'.repeat(24),'same-account-1234567890000-'+'a'.repeat(24)])
    assert.throws(()=>inspect('README.md',Buffer.from(value)),/Sensitive/);
  assert.doesNotThrow(()=>inspect('README.md',Buffer.from('Use the current profile.')));
});
test('archive manifest requires the approved developer name at interface.developerName',()=>{
  const check=value=>inspect('plugins/fuel-guard-preview/.codex-plugin/plugin.json',
    Buffer.from(JSON.stringify(value)));
  for(const developerName of [undefined,null,'','   ',42,{},'Another publisher']){
    assert.throws(()=>check({interface:{developerName}}),/interface\.developerName/);
  }
  assert.throws(()=>check({developerName:'Chaosbrand Workshop'}),/interface\.developerName/);
  assert.throws(()=>check({interface:{developerName:'Chaosbrand Workshop'}}),/author\.name.*interface\.category/);
});
test('check all shipped listing fields and only permit the previous manifest for rollback',()=>{
  const publisher='Chaosbrand Workshop';
  const manifest={name:'fuel-guard-preview',version:'0.7.7',license:'MIT',extensions:{'com.openai':{onboardingSkill:'./skills/fuel-configure/SKILL.md'}},description:'Quota alerts',author:{name:publisher},
    skills:'./skills/',interface:{developerName:publisher,displayName:'Fuel Guard',category:'Other',
      shortDescription:'Quota warnings',longDescription:'Local monitoring',capabilities:['Warnings'],
      brandColor:'#128478',composerIcon:'./assets/icon.png',logo:'./assets/logo.png'}};
  const check=(value,options)=>inspect('plugins/fuel-guard-preview/.codex-plugin/plugin.json',
    Buffer.from(JSON.stringify(value)),options);
  check(manifest);
  for(const key of Object.keys(manifest))assert.throws(()=>check({...manifest,[key]:undefined}));
  for(const key of Object.keys(manifest.interface))
    assert.throws(()=>check({...manifest,interface:{...manifest.interface,[key]:'  '}}));
  for(const patch of [{shortDescription:'X'.repeat(31)},{capabilities:['']},{category:'unknown'}])
    assert.throws(()=>check({...manifest,interface:{...manifest.interface,...patch}}));
  assert.throws(()=>check({...manifest,extensions:{'com.openai':{onboardingSkill:'../other'}}}),/onboardingSkill/);
  const old={...manifest,version:'0.7.6',license:undefined,extensions:undefined};
  assert.throws(()=>check(old));
  check(old,{legacy076:true});
  assert.throws(()=>check({...old,version:'0.7.7'},{legacy076:true}));
});
