import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {DatabaseSync} from 'node:sqlite';
import {observe,doctor,changeAllowance} from '../src/plugin.mjs';
import {checkpointDay} from '../src/recovery.mjs';

process.env.TZ='UTC';
const start=Date.parse('2026-12-13T12:00Z'),reset=start/1000+172800;
const root='fixture-root',peer='fixture-peer';
function fixture(t){
  const dir=fs.mkdtempSync(path.join(fs.realpathSync(os.tmpdir()),'fg-recovery-'));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true,maxRetries:4}));
  let clock=start;
  const out=[];
  const db=path.join(dir,'shadow.sqlite'),copy=path.join(dir,'daily-recovery.json');
  const send=(n,id=root,opts={})=>observe({session_id:id,hook_event_name:'PostToolUse'},{
    dir,now:()=>clock,deliver:async x=>out.push(x.hookSpecificOutput.additionalContext),
    read:async()=>{
      if(n===null)throw Error('sensitive');
      return {rateLimits:{limitId:'codex',planType:'prolite',
        primary:{windowDurationMins:10080,usedPercent:100-n,resetsAt:reset}}};
    },...opts});
  const change=extra=>changeAllowance(dir,{issuer:root,date:'2026-12-13',scope:'thread',authorized:true,...extra},clock);
  return {dir,db,copy,send,out,change,tick:(ms=20000)=>clock+=ms,report:(id=root)=>doctor(dir,clock,id),
    init:async()=>{await send(69,root,{initialize:true});clock+=20000;await send(62);clock+=20000;}};
}
test('one outage and one recovery per affected recipient, cached failures, shadow and retries',async t=>{
  const {init,send,out,tick}=fixture(t);
  await init();
  await send(null,root,{deliver:undefined});
  await assert.rejects(send(null,root,{deliver:async()=>{throw Error('broken pipe')}}));
  await Promise.all(Array.from({length:8},()=>send(null)));
  await send(null,peer);
  tick();await send(null);
  assert.equal(out.length,2);
  for(const text of out){assert.match(text,/unavailable/i);assert.doesNotMatch(text,/sensitive/);}
  tick();await send(62,root,{deliver:undefined});await send(62);await send(62);await send(62,peer);
  assert.equal(out.length,4);
  assert.match(out[2],/restored/i);
  tick();await send(null);
  assert.equal(out.length,5);
});
test('lost SQLite recovers low water, thread grant, revocation and spending through jitter',async t=>{
  const {init,send,out,tick,report,db,change}=fixture(t);
  await init();change({limit:25});
  fs.unlinkSync(db);
  assert.equal(report().recovery,'awaiting-hook');
  await send(64);
  assert.equal(report().daily.left,18);
  assert.equal(report(peer).daily.floor,54);
  assert.equal(report(peer).daily.used,7);
  assert.match(out[0],/recover/i);
  change({revoke:true});fs.unlinkSync(db);
  tick();await send(60);
  assert.equal(report().daily.left,6);
  assert.equal(report().daily.overrides.length,2);
});
test('total loss quarantines first day until explicit ledger import, including across restart',async t=>{
  const {init,send,report,db,copy,change,out,tick}=fixture(t);
  await init();fs.unlinkSync(db);fs.unlinkSync(copy);
  await send(62);tick();await send(61);
  assert.equal(report().daily.left,null);
  assert.equal(report().daily.status,'unconfigured');
  change({operation:'configure',changes:{dailyLimit:15}});
  assert.equal(report().health,'degraded');
  assert.equal(out.length,1);
  assert.match(out[0],/ledger/i);
  await send(61);
  assert.match(out[1],/reconcile/i);
  assert.throws(()=>change({limit:18}));
  assert.throws(()=>change({operation:'reconcile',baseline:69,used:1,reset}));
  change({operation:'reconcile',baseline:69,used:8,reset});
  await send(61);
  assert.equal(report().daily.floor,54);
  assert.equal(report().daily.left,7);
  assert.match(out[2],/restored/i);
});
test('opted-in empty profile cannot silently start mid-day, next local day starts normally',async t=>{
  const {send,tick,report,change}=fixture(t);
  await send(62);assert.equal(report().daily.left,null);
  change({operation:'configure',changes:{dailyLimit:15}});
  tick(86400000);await send(60);
  assert.equal(report().daily.left,15);
});
test('damaged recovery file with missing primary cannot grant a budget',async t=>{
  const {init,send,report,db,copy}=fixture(t);
  await init();fs.unlinkSync(db);fs.writeFileSync(copy,'{}');
  await send(62);
  assert.equal(report().daily.left,null);
});
test('legacy cache upgrades in place and seeds recovery without changing the baseline',async t=>{
  const {init,send,report,db,copy}=fixture(t);
  await init();
  fs.unlinkSync(copy);
  const sql=new DatabaseSync(db);
  sql.exec("UPDATE cache SET body=json_remove(body,'$.recoveryDigest')");
  sql.close();
  await send(61);
  assert.equal(report().daily.used,8);
  fs.unlinkSync(db);await send(61);
  assert.equal(report().daily.floor,54);
});

test('divergent copies refuse stale permissions and report storage outage once per recipient',async t=>{
  const {init,send,report,copy,change,out}=fixture(t);
  await init();change({limit:22});
  const old=fs.readFileSync(copy);
  change({revoke:true});
  const current=fs.readFileSync(copy);
  fs.writeFileSync(copy,old);
  assert.equal(report().recovery,'conflict');
  assert.equal(report().daily.left,null);
  assert.throws(()=>change({limit:30}),/conflict/);
  for(const id of [root,root,peer])await assert.rejects(send(62,id),/conflict/);
  assert.equal(out.length,2);
  assert.ok(out.every(text=>text.includes('Storage unavailable')));
  fs.writeFileSync(copy,current);
  await send(62);await send(62);await send(62,peer);
  assert.equal(report().daily.left,8);
  assert.equal(out.length,4);
  assert.ok(out.slice(2).every(text=>text.includes('Monitoring restored')));
});

test('corrupt SQLite stays untouched and shadow cannot consume the outage receipt',async t=>{
  const {init,send,db,out,report}=fixture(t);
  await init();
  const good=fs.readFileSync(db);
  fs.writeFileSync(db,'corrupt fixture');
  await assert.rejects(send(62,root,{deliver:undefined}));
  await assert.rejects(send(62));
  await assert.rejects(send(62));
  assert.equal(out.length,1);
  assert.equal(report().health,'storage-unavailable');
  assert.equal(fs.readFileSync(db,'utf8'),'corrupt fixture');
  fs.writeFileSync(db,good);
  await send(62);
  assert.match(out[1],/restored/);
});

test('no data, failed reader, then valid quota still requires explicit reconciliation',async t=>{
  const {send,tick,out,report,db}=fixture(t);
  await send(null);tick();await send(62);tick();await send(61);
  assert.equal(out.length,2);
  assert.match(out[1],/ledger/);
  fs.unlinkSync(db);
  tick();await send(59);
  assert.equal(report().daily.left,null);
  assert.equal(report().daily.needsReconciliation,true);
});

if(process.platform==='win32'){
  test('transient Windows recovery rename conflicts preserve the reading and one receipt',async t=>{
    const {init,send,copy,db,tick,out,report}=fixture(t);
    await init();
    const rename=fs.renameSync,failed=new Set();
    t.mock.method(fs,'renameSync',(from,to)=>{
      if(to===copy&&!failed.has(from)){
        failed.add(from);
        throw Object.assign(Error('file in use'),{code:failed.size===1?'EPERM':'EBUSY'});
      }
      return rename(from,to);
    });
    await send(54);
    assert.equal(failed.size,2); // Accounting before output, then the receipt.
    assert.equal(report().daily.used,15);
    assert.equal(out.length,1);
    assert.match(out[0],/0 points left/);
    fs.unlinkSync(db);
    tick();
    await send(56);
    assert.equal(report().daily.used,15);
    assert.equal(out.filter(x=>x.includes('0 points left')).length,1);
  });

  test('expired budgets and unrelated I/O errors prevent Windows rename retries',t=>{
    const {dir,copy}=fixture(t);
    let attempts=0,code='EPERM';
    t.mock.method(fs,'renameSync',()=>{attempts++;throw Object.assign(Error('failed'),{code});});
    const save=end=>checkpointDay(dir,{day:{date:'2026-12-13'}},undefined,{end});
    assert.throws(()=>save(0),{code});
    assert.equal(attempts,1);
    code='EIO';
    assert.throws(()=>save(Infinity),{code});
    assert.equal(attempts,2);
    assert.equal(fs.existsSync(copy),false);
  });

  test('persistent Windows recovery denial rolls back and keeps the prior copy',async t=>{
    const {init,send,copy,dir,out,report}=fixture(t);
    await init();
    const prior=fs.readFileSync(copy),rename=fs.renameSync;
    let attempts=0;
    const blocked=t.mock.method(fs,'renameSync',(from,to)=>{
      if(to!==copy)return rename(from,to);
      attempts++;
      throw Object.assign(Error('access denied'),{code:'EPERM'});
    });
    await assert.rejects(send(54),{code:'EPERM'});
    blocked.mock.restore();
    assert.ok(attempts>0&&attempts<=3);
    assert.deepEqual(fs.readFileSync(copy),prior);
    assert.equal(fs.readdirSync(dir).filter(n=>n.startsWith('daily-recovery.json.')).length,0);
    assert.equal(report().daily.used,7);
    assert.ok(out.every(s=>s.includes('Storage unavailable')));
    await send(54);
    assert.equal(report().daily.used,15);
    assert.equal(out.filter(s=>s.includes('0 points left')).length,1);
  });
}

test('duplicate daily threshold remains acknowledged after primary loss',async t=>{
  const {init,send,tick,db,out,report}=fixture(t);
  await init();await send(54);
  fs.unlinkSync(db);tick();await send(56);await send(56);
  assert.equal(report().daily.left,0);
  assert.equal(out.filter(x=>x.includes('0 points left')).length,1);
  assert.match(out[1],/recovered/);
});

test('missing identity on recovery withholds grants until the original account is verified',async t=>{
  const {send,tick,db,report,change}=fixture(t);
  const sample=(accountId,n)=>send(n,root,{initialize:true,read:async()=>({accountId,
    rateLimits:{limitId:'codex',planType:'prolite',primary:{windowDurationMins:10080,usedPercent:100-n,resetsAt:reset}}})});
  await sample('account-one',69);
  change({limit:24});
  fs.unlinkSync(db);tick();await sample(undefined,62);
  assert.equal(report().daily.left,null);
  assert.throws(()=>change({limit:30}));
  tick();await sample('account-one',61);
  assert.equal(report().daily.left,16);
  fs.unlinkSync(db);tick();await sample('account-two',61);
  assert.equal(report().daily.left,null);
  tick();await sample('account-one',61);
  assert.equal(report().daily.left,null);
});

test('recovery preflight rejects a different file published before the writer lock',async t=>{
  const {init,db,copy,change,send,report}=fixture(t);
  await init();
  // Keep this a cache hit. A second read after the provider returns
  // would otherwise catch the mismatch and mask a broken preflight.
  await send(62);
  change({limit:22});
  const stale=fs.readFileSync(copy);
  change({revoke:true});
  const original=DatabaseSync.prototype.exec;
  let replaced=false;
  t.mock.method(DatabaseSync.prototype,'exec',function(sql,...args){
    if(!replaced&&sql==='BEGIN IMMEDIATE'&&this.location()===db){
      replaced=true;
      fs.writeFileSync(copy+'.swap',stale);
      fs.renameSync(copy+'.swap',copy);
    }
    return original.call(this,sql,...args);
  });
  await assert.rejects(send(60,root,{read:()=>assert.fail('cache hit required')}),/Daily recovery conflict/);
  assert.ok(replaced);
  assert.equal(report().daily.left,null);
});

test('recovery preflight is optional and a missing file is rebuilt under lock',async t=>{
  const {init,db,copy,send,report}=fixture(t);
  await init();
  await send(60);
  const original=DatabaseSync.prototype.exec;
  let removed=false;
  t.mock.method(DatabaseSync.prototype,'exec',function(sql,...args){
    if(!removed&&sql==='BEGIN IMMEDIATE'&&this.location()===db){
      removed=true;
      fs.unlinkSync(copy);
    }
    return original.call(this,sql,...args);
  });
  await send(60,root,{read:()=>assert.fail('cache hit required')});
  assert.ok(removed);
  assert.equal(report().daily.used,9);
  assert.equal(JSON.parse(fs.readFileSync(copy)).day.low,60);
  assert.equal(report().recovery,'backed-up');
});
