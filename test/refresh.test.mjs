import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {DatabaseSync} from 'node:sqlite';
import {observe,doctor,changeAllowance} from '../src/plugin.mjs';
import {localDay} from '../src/allowance.mjs';

const base=new Date(2026,10,18,12).getTime();
const sample=remaining=>({accountId:'account-fixture',rateLimits:{limitId:'codex',planType:'pro',
  primary:{windowDurationMins:10080,usedPercent:100-remaining,resetsAt:base/1000+604800}}});

async function setup(t){
  const dir=fs.mkdtempSync(path.join(fs.realpathSync(os.tmpdir()),'fg-reader-'));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true,maxRetries:4}));
  const id='fixture-main',out=[];
  let wall=base;
  const send=(read,who=id,extra={})=>observe({session_id:who,hook_event_name:'PostToolUse'},{
    dir,initialize:true,now:()=>wall,read,deliver:async m=>out.push([who,m.hookSpecificOutput.additionalContext]),...extra});
  await send(async()=>sample(40));
  wall+=16000;
  function sql(fn){
    const db=new DatabaseSync(path.join(dir,'shadow.sqlite'));
    try{db.exec('PRAGMA busy_timeout=0');return fn(db);}finally{db.close();}
  }
  const report=()=>doctor(dir,wall,id);
  return {dir,id,out,send,sql,report,advance:()=>++wall};
}

// The read is deliberately suspended until the interleaving completes.
// A writer held over the provider call must fail immediately, never hang the test.
function paused(f,who){
  const started=Promise.withResolvers(),result=Promise.withResolvers();
  const done=f.send(()=>{started.resolve();return result.promise;},who);
  return {ready:Promise.race([started.promise,done]),resume:result.resolve,done};
}

test('refresh reservation releases the writer and reloads concurrent settings and receipts',async t=>{
  const f=await setup(t),owner=paused(f);
  await owner.ready;
  try{
    f.sql(db=>db.exec('BEGIN IMMEDIATE; ROLLBACK'));
    const at=f.advance();
    changeAllowance(f.dir,{operation:'configure',changes:{dailyLimit:14,weeklyThresholds:[32,10,5]},
      authorized:true,issuer:f.id,date:localDay(at)},at);
    f.sql(db=>db.prepare("UPDATE recipients SET body=json_set(body,'$.trace.maxHookGapMs',98765) WHERE id=?").run(f.id));
    f.advance();
  }finally{
    owner.resume(sample(32));
    await owner.done;
  }
  const r=f.report();
  assert.equal(r.daily.used,8);
  assert.equal(r.daily.limit,14);
  assert.equal(r.observation.maxHookGapMs,98765);
  assert.deepEqual(r.history.map(h=>h.threshold),[32]);
  assert.equal(f.out.length,1);
  assert.equal(r.recovery,'backed-up');
});

test('refresh wait has a separate deadline without a busy lock or duplicate read',async t=>{
  const f=await setup(t),owner=paused(f);
  await owner.ready;
  let reads=0;
  const read=async()=>{reads++;return sample(12);};
  try{
    await assert.rejects(f.send(read,'waiting-peer',{budget:140}),/refresh-wait/);
    assert.equal(reads,0);
    assert.equal(f.report().daily.used,0);
  }finally{
    owner.resume(sample(19));
    await owner.done;
  }
  const failed=f.report().reliability.today.failures;
  assert.equal(failed['refresh-wait'],1);
  assert.equal(failed['lock-timeout'],undefined);
  await f.send(read,'waiting-peer');
  await f.send(read,'waiting-peer');
  assert.equal(reads,0);
  assert.equal(f.out.filter(([id,text])=>id==='waiting-peer'&&text.includes('Weekly')).length,1);
});

test('refresh takeover fences late owners without deleting a replacement or losing measured use',async t=>{
  const f=await setup(t),first=paused(f);
  await first.ready;
  let second;
  try{
    f.sql(db=>assert.equal(db.prepare('UPDATE refresh SET expires=0 WHERE id=1').run().changes,1));
    second=paused(f,'fixture-winner');
    await second.ready;
    first.resume(sample(1));
    await assert.rejects(first.done,/refresh-superseded/);
    assert.equal(f.sql(db=>db.prepare('SELECT count(*) AS n FROM refresh').get().n),1);
    assert.equal(f.report().daily.used,0);
    assert.equal(f.out.length,0);
  }finally{
    first.resume(sample(1));
    await first.done.catch(()=>{});
    if(second){second.resume(sample(17));await second.done;}
  }
  assert.equal(f.report().daily.used,23);
  assert.equal(f.sql(db=>db.prepare('SELECT count(*) AS n FROM refresh').get().n),0);
  assert.equal(f.out.length,1);
  assert.equal(f.out[0][0],'fixture-winner');
});

test('refresh owner must revalidate the accepted generation before publishing a delayed result',async t=>{
  const f=await setup(t),owner=paused(f);
  await owner.ready;
  try{
    f.sql(db=>db.prepare("UPDATE cache SET body=json_set(body,'$.state.lastSample',?) WHERE id=1").run(base+500));
  }finally{
    owner.resume(sample(1));
    await assert.rejects(owner.done,/refresh-superseded/);
  }
  assert.equal(f.report().sample,base+500);
  assert.equal(f.out.length,0);
  await f.send(async()=>sample(37));
  assert.equal(f.report().daily.used,3);
});

test('refresh abandoned reservation recovers once across a burst of duplicate identities',async t=>{
  const f=await setup(t);
  f.sql(db=>db.prepare("INSERT INTO refresh(id,owner,expires) VALUES(1,'orphan',?)").run(Date.now()+70));
  let reads=0;
  await Promise.all(Array.from({length:12},(_,i)=>f.send(async()=>{
    reads++;return sample(14);
  },'fixture-peer-'+i%4)));
  assert.equal(reads,1);
  assert.equal(f.out.length,4);
  assert.equal(new Set(f.out.map(([id])=>id)).size,4);
  assert.equal(f.report().daily.used,26);
  assert.equal(f.report().reliability.today.attempts,2);
});


test('refresh expiry rejects even an uncontested late result and permits a clean retry',async t=>{
  const f=await setup(t);
  await assert.rejects(f.send(async()=>{
    f.sql(db=>db.exec('UPDATE refresh SET expires=0'));
    return sample(1);
  }),/refresh-superseded/);
  assert.equal(f.out.length,0);
  assert.equal(f.report().daily.used,0);
  await f.send(async()=>sample(35));
  assert.equal(f.report().daily.used,5);
  assert.equal(f.report().recovery,'backed-up');
});

test('refresh rereads recovery after concurrent ledger replacement',async t=>{
  const f=await setup(t),copy=path.join(f.dir,'daily-recovery.json');
  const before=fs.readFileSync(copy);
  const owner=paused(f);
  await owner.ready;
  try{
    const at=f.advance();
    changeAllowance(f.dir,{operation:'configure',changes:{dailyLimit:12},authorized:true,
      issuer:f.id,date:localDay(at)},at);
    fs.writeFileSync(copy,before);
  }finally{
    owner.resume(sample(18));
    await assert.rejects(owner.done,/Daily recovery conflict/);
  }
  assert.equal(f.report().recovery,'conflict');
  assert.equal(f.report().daily.left,null);
  assert.ok(!f.out.some(([,text])=>text.includes('Weekly')));
});

test('refresh ownership survives failed output only as a committed reading and retryable receipt',async t=>{
  const f=await setup(t);
  let reads=0;
  const read=async()=>{reads++;return sample(15);};
  await assert.rejects(f.send(read,f.id,{deliver:async()=>{throw Error('fixture delivery failed');}}),/fixture delivery failed/);
  assert.equal(f.sql(db=>db.prepare('SELECT count(*) AS n FROM refresh').get().n),0);
  assert.equal(f.report().daily.used,25);
  await f.send(read);
  await f.send(read);
  assert.equal(f.out.length,1);
  assert.equal(reads,1);
});

test('refresh publish contention counts the read and separates writer wait from provider time',async t=>{
  const f=await setup(t);
  const {setDiagnostics,reliability}=await import('../src/reliability.mjs');
  const db=new DatabaseSync(path.join(f.dir,'shadow.sqlite'));
  const measure={};
  setDiagnostics(f.dir,'on',base+16000);
  try{
    await assert.rejects(f.send(async(signal,timing)=>{
      timing.stage='quota';
      db.exec('BEGIN IMMEDIATE');
      return sample(1);
    },f.id,{budget:350,measure}),/lock-timeout/);
  }finally{db.close();}
  assert.equal(measure.step,'publish');
  assert.ok(measure.busyRetries>0);
  assert.ok(measure.writerWaitMs>0);
  const stats=reliability(f.dir,base+16000,true);
  assert.equal(stats.today.attempts,2);
  assert.equal(stats.today.failures['lock-timeout'],1);
  assert.equal(stats.today.failureStages.lock,1);
  assert.equal(stats.today.failureStages.quota,undefined);
  assert.equal(stats.today.failures['quota-timeout'],undefined);
  const event=stats.events.at(-1);
  assert.equal(event.hook.step,'publish');
  assert.equal(event.hook.busyRetries,measure.busyRetries);
  assert.ok(event.hook.writerWaitMs>event.ms);
  assert.ok(event.hook.commitMs>=0);
  assert.equal(f.report().daily.used,0);
});

test('late commit counts a post-output overrun once and never replays a committed warning',async t=>{
  const f=await setup(t),raw=DatabaseSync.prototype.exec,clock=performance.now.bind(performance);
  let sent=0,lag=0;
  const timer=t.mock.method(performance,'now',()=>clock()+lag);
  const sql=t.mock.method(DatabaseSync.prototype,'exec',function(query,...args){
    const result=raw.call(this,query,...args);
    if(sent&&query==='COMMIT'&&this.location()===path.join(f.dir,'shadow.sqlite'))lag=3000;
    return result;
  });
  await f.send(async()=>sample(15),f.id,{deliver:async()=>{sent++;}});
  timer.mock.restore();
  sql.mock.restore();
  const stats=f.report().reliability.today;
  assert.equal(stats.failures['post-output-overrun'],1);
  assert.equal(stats.attempts,2);
  assert.equal(stats.successes,2);
  await f.send(()=>assert.fail('fresh cached quota'),f.id,{deliver:async()=>{sent++;}});
  assert.equal(sent,1);
  assert.equal(f.report().daily.used,25);
});

test('refresh timing only stores bounded known fields during explicit diagnostics',async t=>{
  const f=await setup(t);
  const {recordMetric,setDiagnostics,reliability}=await import('../src/reliability.mjs');
  const at=base+16000;
  const hook={step:'sensitive',hookMs:Infinity,busyRetries:3,writerWaitMs:71,commitMs:-1,
    refreshWaitMs:1e9,privateMessage:'sensitive',remainingMs:10};
  recordMetric(f.dir,at,{reason:'refresh-wait',hook});
  assert.equal(reliability(f.dir,at,true).events,undefined);
  setDiagnostics(f.dir,'on',at);
  recordMetric(f.dir,at,{reason:'refresh-wait',hook});
  const stats=reliability(f.dir,at,true);
  assert.deepEqual(stats.events.at(-1).hook,{busyRetries:3,writerWaitMs:71,
    commitMs:0,refreshWaitMs:600000,remainingMs:10});
  assert.equal(stats.today.failureStages.refresh,2);
  assert.equal(stats.today.attempts,1);
  assert.doesNotMatch(JSON.stringify(stats),/sensitive/);
  assert.equal(reliability(f.dir,at+3600001,true).events,undefined);
});

test('first refresh is visible as pending without reporting a broken database or a balance',async t=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'fg-initial-'));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true,maxRetries:4}));
  const event={session_id:'first-owner',hook_event_name:'PostToolUse'};
  let during;
  await observe(event,{dir,initialize:true,now:()=>base,read:async()=>{
    during=doctor(dir,base);
    return sample(40);
  }});
  assert.equal(during.health,'unobserved');
  assert.equal(during.reason,'refresh-pending');
  assert.equal(during.daily,undefined);
  assert.equal(doctor(dir,base).daily.baseline,40);
});

test('blocked receipt writers preserve each daily warning on the next eligible hook',async t=>{
  const f=await setup(t);
  await f.send(async()=>sample(25));
  f.advance();
  const peers=Array.from({length:8},(_,i)=>'receipt-peer-'+i);
  let reads=0;
  const send=who=>f.send(async()=>{reads++;return sample(1);},who,{budget:250});
  const writer=new DatabaseSync(path.join(f.dir,'shadow.sqlite'));
  try{
    writer.exec('BEGIN IMMEDIATE');
    const results=await Promise.allSettled(peers.map(send));
    assert.deepEqual(results.map(r=>r.reason?.message),peers.map(()=>'lock-timeout'));
  }finally{writer.close();}
  const warned=()=>f.out.filter(([id,text])=>peers.includes(id)&&text.includes('Shared daily allowance 0 points left'))
    .map(([id])=>id).sort();
  assert.deepEqual(warned(),[]);
  for(const round of [0,1]){
    f.advance();
    for(const id of peers)await send(id);
    assert.deepEqual(warned(),peers);
  }
  assert.equal(reads,0);
  assert.equal(f.report().daily.used,15);
  assert.equal(f.sql(db=>db.prepare('PRAGMA integrity_check').get().integrity_check),'ok');
});

for(const busy of [false,true])test(busy?
  'a busy schema probe defers opening recovery until the writer check':
  'expired reservation keeps speculative file handles off an active receipt writer',async t=>{
  const f=await setup(t),copy=path.join(f.dir,'daily-recovery.json');
  await f.send(async()=>sample(25));
  const writer=new DatabaseSync(path.join(f.dir,'shadow.sqlite'));
  let probes=0;
  const open=fs.openSync,prepare=DatabaseSync.prototype.prepare;
  let injected=false;
  if(busy)t.mock.method(DatabaseSync.prototype,'prepare',function(sql,...args){
    if(!injected&&sql.includes("sqlite_schema WHERE name='refresh'")){
      injected=true;
      throw Object.assign(Error('simulated busy recovery'),{errcode:261});
    }
    return prepare.call(this,sql,...args);
  });
  t.mock.method(fs,'openSync',function(file,...args){
    if(file===copy)probes++;
    return open.call(this,file,...args);
  });
  try{
    writer.exec("INSERT INTO refresh VALUES(1,'expired',0); BEGIN IMMEDIATE; DELETE FROM refresh");
    // WAL readers see the expired reservation, never the uncommitted delete.
    await assert.rejects(f.send(()=>assert.fail('cache is fresh'),'pending-receipt',{budget:140}),/lock-timeout/);
    assert.equal(injected,busy);
    assert.equal(probes,0);
    writer.exec('COMMIT');
  }finally{writer.close();}
  await f.send(()=>assert.fail('cache is fresh'),'pending-receipt');
  assert.ok(probes>0);
  assert.equal(f.out.filter(([id,s])=>id==='pending-receipt'&&s.includes('0 points left')).length,1);
});

test('expired owner on a fresh cache is cleared without a second provider read',async t=>{
  const f=await setup(t);
  await f.send(async()=>sample(25));
  f.sql(db=>db.exec("INSERT INTO refresh VALUES(1,'expired',0)"));
  let calls=0;
  await f.send(async()=>{calls++;return sample(12);},'fresh-peer');
  assert.equal(calls,0);
  assert.equal(f.sql(db=>db.prepare('SELECT count(*) AS n FROM refresh').get().n),0);
  assert.equal(f.report().daily.used,15);
});

test('refresh rechecks account binding even when timestamps are unchanged',async t=>{
  const f=await setup(t),owner=paused(f);
  await owner.ready;
  try{
    f.sql(db=>db.exec("UPDATE cache SET body=json_set(body,'$.state.account','replacement') WHERE id=1"));
  }finally{
    owner.resume(sample(2));
    await assert.rejects(owner.done,/refresh-superseded/);
  }
  assert.equal(f.out.length,0);
  const state=f.sql(db=>JSON.parse(db.prepare('SELECT body FROM cache WHERE id=1').get().body).state);
  assert.equal(state.account,'replacement');
  assert.equal(state.lastSample,base);
});

test('a Windows clock tick between processes cannot displace an active reader',async t=>{
  const f=await setup(t);
  let clock=Date.now(),reads=0;
  t.mock.method(Date,'now',()=>clock);
  const owner=paused(f);
  await owner.ready;
  try{
    // One observed peer saw 1,901 ms left on a new 1,900 ms lease.
    for(const skew of [1,16]){
      clock-=skew;
      await assert.rejects(f.send(async()=>{reads++;return sample(8);},'offset-peer',{budget:150}),/refresh-wait/);
      clock+=skew;
    }
  }finally{
    owner.resume(sample(25));
    await owner.done.catch(()=>{});
  }
  await owner.done;
  await f.send(async()=>{reads++;return sample(8);},'offset-peer');
  assert.equal(reads,0);
  assert.equal(f.report().daily.used,15);
  assert.equal(f.out.filter(([id,text])=>id==='offset-peer'&&text.includes('0 points left')).length,1);
});

test('an impossible future reservation cannot indefinitely freeze the profile',async t=>{
  const f=await setup(t);
  f.sql(db=>db.prepare("INSERT INTO refresh VALUES(1,'future',?)").run(Date.now()+3600000));
  await assert.doesNotReject(f.send(async()=>sample(25)),
    'A corrupt future lease must be reclaimed within this hook');
  assert.equal(f.report().daily.used,15);
  assert.equal(f.sql(db=>db.prepare('SELECT count(*) AS n FROM refresh').get().n),0);
});

if(process.platform==='win32')test('Windows writer notifies only after commit and never replaces an existing marker',async t=>{
  const f=await setup(t),marker=path.join(f.dir,'writer-ready');
  assert.ok(!fs.existsSync(marker));
  const write=fs.writeFileSync;
  let signals=0,released=false;
  t.mock.method(fs,'writeFileSync',function(file,...args){
    if(file===marker){
      signals++;
      f.sql(db=>db.exec('BEGIN IMMEDIATE; ROLLBACK'));
      released=true;
    }
    return write.call(this,file,...args);
  });
  await f.send(async()=>sample(25));
  assert.equal(signals,1);
  assert.equal(released,true);
  assert.ok(!fs.existsSync(marker));
  write(marker,'sentinel',{flag:'wx'});
  f.advance();
  const other=async()=>sample(20);
  // Invalidate the cache as a settings write would do.
  f.sql(db=>db.exec("UPDATE cache SET body=json_set(body,'$.at',0)"));
  await f.send(other);
  assert.equal(signals,2);
  assert.equal(fs.readFileSync(marker,'utf8'),'sentinel');
  assert.equal(f.report().daily.used,20);
  assert.equal(f.out.filter(([,s])=>s.includes('0 points left')).length,1);
});
