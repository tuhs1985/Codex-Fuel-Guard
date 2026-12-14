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
    'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee','-----BEGIN PRIVATE KEY-----'])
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
  assert.doesNotThrow(()=>check({interface:{developerName:'Chaosbrand Workshop'}}));
});
