import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {discoverCodex} from '../src/discovery.mjs';
test('discovery survives removed pinned App version without PATH or config mutation',{skip:process.platform!=='win32'},()=>{const root=fs.mkdtempSync(path.join(os.tmpdir(),'fg-discovery-'));const file=path.join(root,'OpenAI','Codex','bin','new-build','codex.exe');fs.mkdirSync(path.dirname(file),{recursive:true});fs.writeFileSync(file,'test-only');const env={LOCALAPPDATA:root,PATH:''};assert.equal(discoverCodex({configured:path.join(root,'old','codex.exe'),env}),file);assert.equal(env.PATH,'');assert.throws(()=>discoverCodex({env:{LOCALAPPDATA:path.join(root,'missing'),PATH:''}}),{code:'CODEX_NOT_FOUND'});});
