// Read a 0.3.0 SQLite snapshot. Only exercise the candidate on disposable copies.
import {DatabaseSync,backup} from 'node:sqlite';
import {createHash} from 'node:crypto';
import {observe,doctor} from '../src/plugin.mjs';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';

const sourcePath=process.argv[2];
if(!sourcePath||!path.isAbsolute(sourcePath))throw Error('Supply an absolute 0.3.0 SQLite path');
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'fg-rehearsal-'));
try{
  const file=path.join(dir,'shadow.sqlite');
  const source=new DatabaseSync(sourcePath,{readOnly:true});
  try{await backup(source,file);}finally{source.close();}
  const copy=new DatabaseSync(file);
  const accountId='fixture-account';
  let record;
  try{
    record=JSON.parse(copy.prepare('SELECT body FROM cache WHERE id=1').get().body);
    assert.ok(record.day&&!record.recoveryDigest&&!record.failed);
    assert.ok(record.day.account===record.state.account);
    // No actual provider identifiers needed for simulated reads.
    record.day.account=record.state.account=createHash('sha256').update(accountId).digest('hex');
    copy.prepare('UPDATE cache SET body=? WHERE id=1').run(JSON.stringify(record));
  }finally{copy.close();}
  const week=record.state.windows['codex:10080'];
  const before=doctor(dir,record.last.at);
  assert.ok(before.daily.left!==null);
  let at=record.last.at;
  for(const step of ['migration','recovery','other-account']){
    at+=20000;
    if(step!=='migration')fs.unlinkSync(file);
    await observe({hook_event_name:'PostToolUse',session_id:'fixture-upgrade'},{dir,now:()=>at,
      read:async()=>({accountId:step==='other-account'?'different':accountId,
        rateLimits:{planType:record.plan.type,limitId:'codex',
          primary:{windowDurationMins:10080,usedPercent:100-week.remaining,resetsAt:week.resetsAt}}})});
    const after=doctor(dir,at);
    if(step==='other-account'){
      assert.equal(after.daily.left,null);
      console.log('Unrelated account has no verified balance.');
      continue;
    }
    for(const key of ['left','used','baseline','floor','overrides','reconciled','reset'])
      assert.ok(JSON.stringify(after.daily[key])===JSON.stringify(before.daily[key]),'Changed '+key);
    assert.equal(after.recovery,'backed-up');
    if(step==='migration'){
      const sql=new DatabaseSync(file,{readOnly:true});
      try{
        const migrated=sql.prepare('SELECT id FROM recipients').all();
        const ids=new Set(migrated.map(x=>x.id));
        assert.ok(Object.keys(record.state.sessions).every(id=>ids.has(id)));
        console.log('Migrated recipients',Object.keys(record.state.sessions).length);
      }finally{sql.close();}
    }
    const {baseline,used,left,floor}=after.daily;
    console.log(step,{baseline,used,left,floor});
  }
}finally{fs.rmSync(dir,{recursive:true,maxRetries:4});}
