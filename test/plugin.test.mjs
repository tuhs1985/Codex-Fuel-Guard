import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {spawn} from 'node:child_process';
import {observe,doctor,armTest,takeTest} from '../src/plugin.mjs';
import {createHash} from 'node:crypto';

const event={session_id:'fixture-root',hook_event_name:'PostToolUse'};
test('one-shot simulated crossing targets only the exact root and stores only a receipt digest',t=>{
  const dir=temporary(t);
  armTest(dir,event.session_id,1000);
  for(const change of [{agent_id:'child-worker'},{thread_id:'other-thread'},{session_id:'other-root'},{hook_event_name:'SessionStart'}])
    assert.equal(takeTest({...event,...change},dir,1100),undefined);
  const result=takeTest(event,dir,1200);
  const text=result.hookSpecificOutput.additionalContext;
  assert.match(text,/SYNTHETIC.*20%/);
  assert.equal(result.hookSpecificOutput.hookEventName,'PostToolUse');
  const code=text.match(/receipt ([a-f0-9]{16})/)[1];
  const receipt=JSON.parse(fs.readFileSync(path.join(dir,'delivery-test.json')));
  assert.equal(receipt.digest,createHash('sha256').update(code).digest('hex'));
  assert.equal(JSON.stringify(receipt).includes(code),false);
  assert.equal(takeTest(event,dir,1300),undefined);
  assert.equal(doctor(dir).health,'unobserved');
  armTest(dir,event.session_id,2000);
  assert.equal(takeTest(event,dir,303000),undefined);
});
const sample=(used,balance='279')=>({rateLimits:{limitId:'codex',
  primary:{usedPercent:used,windowDurationMins:300},
  secondary:{usedPercent:20,windowDurationMins:10080,resetsAt:Math.floor(Date.now()/1000)+7200},
  credits:{balance,hasCredits:true,unlimited:false}}});
function temporary(t){
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'fg-preview-'));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  return dir;
}
test('daily cleanup expires only old synthetic receipts and preserves fresh requests',async t=>{
  const dir=temporary(t),base=new Date(2026,0,8,12).getTime(),day=86400000;
  const send=at=>observe(event,{dir,now:()=>at,read:async()=>sample(9)});
  const file=name=>path.join(dir,name);
  const claims=()=>fs.readdirSync(dir).filter(n=>n.endsWith('.claim'));
  armTest(dir,event.session_id,base);
  assert.ok(takeTest(event,dir,base+1));
  const [old]=claims();
  const invalid='delivery-'+'a'.repeat(32)+'.claim';
  fs.writeFileSync(file(invalid),'{}');
  fs.writeFileSync(file('unrelated.claim'),'keep');
  await send(base+day-1);
  assert.ok(fs.existsSync(file(old)));
  await send(base+day+20000);
  assert.ok(fs.existsSync(file(old)),'do not sweep twice on the same local day');
  armTest(dir,event.session_id,base+2*day+1);
  await send(base+2*day+20000);
  assert.ok(!fs.existsSync(file(old)));
  assert.ok(takeTest(event,dir,base+2*day+20001));
  await send(base+4*day);
  assert.deepEqual(claims().sort(),[invalid,'unrelated.claim']);
  assert.equal(fs.existsSync(file('delivery-test.json')),false);
});
test('diagnostics count recipients and report file sizes without exposing identities',async t=>{
  const dir=temporary(t),base=Date.now();
  const send=(id,at)=>observe({...event,session_id:id},{dir,now:()=>at,read:async()=>sample(10)});
  await send('first-recipient',base);
  await send('second-recipient',base+100);
  const storage=doctor(dir,base+100).storage;
  assert.equal(storage.retainedSessions,2);
  assert.equal(storage.databaseBytes,fs.statSync(path.join(dir,'shadow.sqlite')).size);
  assert.ok(storage.walBytes>=0);
  assert.doesNotMatch(JSON.stringify(storage),/recipient/);
  await send('second-recipient',base+31*86400000);
  assert.equal(doctor(dir,base+31*86400000).storage.retainedSessions,1);
});
test('shadow records both thresholds separately for worker and parent without output',async t=>{
  const dir=temporary(t);
  let time=Date.now(),calls=0;
  const out=[],options={dir,now:()=>time,read:async()=>++calls===1?sample(50):sample(90,'249'),emit:async x=>out.push(x)};
  await observe(event,options);
  time+=16000;

  const child={...event,agent_id:'worker-test'};
  await observe(child,options);
  await observe(child,options);
  await observe(event,options);
  assert.deepEqual(out,[]);
  const report=doctor(dir,time);
  assert.equal(report.mode,'shadow');
  assert.equal(report.history.length,4);
  assert.equal(new Set(report.history.map(x=>x.recipient)).size,2);
  assert.deepEqual(report.history.map(x=>Number(x.threshold)),[10,250,10,250]);
  assert.equal(calls,2);
  assert.equal(doctor(dir,time+91000).health,'stale');
});
test('missing identity, unsupported events and failed quota reads stay quiet',async t=>{
  const dir=temporary(t);
  let count=0;
  const options={dir,read:async()=>{count++;throw Error('unavailable')}};
  await assert.rejects(observe({...event,session_id:null},options));
  await observe({...event,hook_event_name:'Stop'},options);
  for(let i=0;i<2;i++)assert.equal((await observe(event,options)).unavailable,true);
  assert.equal(count,1);
  assert.equal(doctor(dir).health,'unavailable');
  assert.equal(doctor(dir).lastFailure.reason,'quota-read');
});
test('eight concurrent hook processes share one cold read and record once per recipient',async t=>{
  const dir=temporary(t);
  const cold=sample(85);
  cold.rateLimits.secondary.resetsAt=Math.floor(Date.now()/1000)+7200;
  const script=`
    import {observe} from './src/plugin.mjs';
    import fs from 'node:fs';
    await observe({session_id:process.argv[1],hook_event_name:'PostToolUse'},{
      initialize:true,dir:process.env.PLUGIN_DATA,read:async()=>{
        fs.appendFileSync(process.env.PLUGIN_DATA+'/reads','x');
        await new Promise(r=>setTimeout(r,650));
        return ${JSON.stringify(cold)};
      }});
  `;
  const results=await Promise.all(Array.from({length:8},(_,i)=>new Promise((resolve,reject)=>{
    const child=spawn(process.execPath,['--input-type=module','-e',script,'project-'+i%4],
      {env:{...process.env,PLUGIN_DATA:dir},windowsHide:true});
    let output='',err='';
    child.stdout.on('data',x=>output+=x);
    child.stderr.on('data',x=>err+=x);
    child.on('close',code=>code?reject(Error(err)):resolve(output?i%4:null));
  })));
  assert.equal(fs.readFileSync(path.join(dir,'reads'),'utf8'),'x');
  assert.ok(results.every(x=>x===null));
  assert.equal(doctor(dir).history.length,4);
  assert.equal(doctor(dir).daily.baseline,80);
  assert.equal(doctor(dir).daily.used,0);
});
test('lock contention and stalled reader share the same deadline',async t=>{
  const {DatabaseSync}=await import('node:sqlite');
  const dir=temporary(t);
  const db=new DatabaseSync(path.join(dir,'shadow.sqlite'));
  db.exec('BEGIN IMMEDIATE');
  const start=performance.now();
  setTimeout(()=>db.close(),350);
  const result=await observe(event,{dir,budget:650,read:()=>new Promise(()=>{})});
  assert.equal(result.unavailable,true);
  assert.ok(performance.now()-start<920);
  assert.equal(doctor(dir).lastFailure.reason,'quota-timeout');
});
test('locked database and corrupt input are diagnosable without leaking payloads',async t=>{
  const {DatabaseSync}=await import('node:sqlite');
  const dir=temporary(t);
  assert.equal(doctor(dir).health,'unobserved');
  const db=new DatabaseSync(path.join(dir,'shadow.sqlite'));
  db.exec('BEGIN IMMEDIATE');
  try{
    await assert.rejects(observe(event,{dir,budget:120}),/lock-timeout/);
  }finally{db.close();}
  assert.equal(doctor(dir).lastFailure.reason,'lock-timeout');
  await observe({...event,prompt:'PRIVATE'},{dir,read:async()=>{throw Error('PRIVATE')}});
  assert.ok(!JSON.stringify(doctor(dir)).includes('PRIVATE'));
});
test('doctor distinguishes missing coverage, expired data and recovery after read failure',async t=>{
  const dir=temporary(t);
  let time=Date.now();
  const options={dir,initialize:true,now:()=>time};
  await observe(event,{...options,read:async()=>{throw Error('private')}});
  time+=16000;
  const partial=sample(10);
  delete partial.rateLimits.primary;
  await observe(event,{...options,read:async()=>partial});
  const report=doctor(dir,time);
  assert.equal(report.health,'degraded');
  assert.equal(report.coverage.fiveHour,'unavailable');
  assert.equal(report.coverage.weekly,'fresh');
  assert.equal(report.lastFailure.reason,'quota-read');
  assert.equal(doctor(dir,time+91000).coverage.weekly,'stale');
  time+=16000;
  await observe(event,{...options,read:async()=>sample(10)});
  assert.equal(doctor(dir,time).health,'healthy');
});
test('malformed hook input records a safe diagnostic without stdout',async t=>{
  const dir=temporary(t);
  const {spawnSync}=await import('node:child_process');
  const result=spawnSync(process.execPath,['src/plugin.mjs'],{
    env:{...process.env,PLUGIN_DATA:dir},input:'PRIVATE',encoding:'utf8',windowsHide:true,timeout:3000});
  assert.equal(result.status,0);
  assert.equal(result.stdout,'');
  assert.equal(doctor(dir).lastFailure.reason,'input');
  assert.equal(doctor(dir).health,'unavailable');
});

test('a held WAL writer must time out without spinning or starting a read',async t=>{
  const {DatabaseSync}=await import('node:sqlite');
  const dir=temporary(t);
  const db=new DatabaseSync(path.join(dir,'shadow.sqlite'));
  db.exec('PRAGMA journal_mode=WAL; BEGIN IMMEDIATE');
  const exec=DatabaseSync.prototype.exec;
  let attempts=0,reads=0;
  t.mock.method(DatabaseSync.prototype,'exec',function(sql,...args){
    if(sql==='BEGIN IMMEDIATE')attempts++;
    return exec.call(this,sql,...args);
  });
  try{
    await assert.rejects(observe(event,{dir,budget:120,read:async()=>{reads++;}}),/lock-timeout/);
  }finally{db.close();}
  assert.equal(reads,0);
  assert.ok(attempts>0&&attempts<100,'writer attempts in 120 ms: '+attempts);
});

if(process.platform==='win32'){
  test('Windows WAL change wakes a cached hook before a delayed retry timer',async t=>{
    const {DatabaseSync}=await import('node:sqlite');
    const dir=temporary(t),at=Date.now();
    let reads=0;
    const options={dir,now:()=>at,read:async()=>{reads++;return sample(10);}};
    await observe(event,options);
    const db=new DatabaseSync(path.join(dir,'shadow.sqlite'));
    db.exec('BEGIN IMMEDIATE; CREATE TABLE writer_fixture(id INTEGER)');
    // Coalesce retry timers beyond the hook deadline. The other writer
    // commits on this same event loop, so blocking SQLite waits cannot pass.
    const timer=globalThis.setTimeout;
    t.mock.method(globalThis,'setTimeout',(fn,ms,...args)=>timer(fn,Math.max(600,ms),...args));
    try{
      const pending=observe({...event,session_id:'second-fixture'},{...options,budget:500});
      await new Promise(resolve=>setImmediate(resolve));
      db.exec('COMMIT');
      await pending;
    }finally{db.close();}
    assert.equal(reads,1);
    assert.equal(doctor(dir,at).storage.retainedSessions,2);
  });

  for(const fault of ['denied','disconnected']){
    test(fault+' Windows directory notifications still allow a timed writer retry',async t=>{
      const {DatabaseSync}=await import('node:sqlite');
      const dir=temporary(t);
      const db=new DatabaseSync(path.join(dir,'shadow.sqlite'));
      db.exec('PRAGMA journal_mode=WAL; BEGIN IMMEDIATE');
      let reads=0;
      const watch=fs.watch;
      t.mock.method(fs,'watch',(...args)=>{
        if(fault==='denied')throw Object.assign(Error('denied'),{code:'EPERM'});
        const watcher=watch(...args);
        queueMicrotask(()=>watcher.emit('error',Error('lost notification stream')));
        return watcher;
      });
      try{
        const pending=observe(event,{dir,read:async()=>{reads++;return sample(10);}});
        await new Promise(resolve=>setImmediate(resolve));
        db.exec('ROLLBACK');
        await pending;
      }finally{db.close();}
      assert.equal(reads,1);
      assert.equal(doctor(dir).storage.retainedSessions,1);
    });
  }
}

test('WAL recovery retries extended BUSY before issuing a single read',async t=>{
  const {DatabaseSync}=await import('node:sqlite');
  const dir=temporary(t);
  const exec=DatabaseSync.prototype.exec;
  let retries=0,reads=0;
  t.mock.method(DatabaseSync.prototype,'exec',function(sql,...args){
    if(sql==='BEGIN IMMEDIATE'&&retries++===0)
      throw Object.assign(Error('database is locked'),{errcode:261});
    return exec.call(this,sql,...args);
  });
  const at=Date.now();
  await observe(event,{dir,now:()=>at,read:async()=>{
    reads++;
    return {rateLimits:{limitId:'codex',planType:'pro',primary:{
      usedPercent:30,windowDurationMins:10080,resetsAt:Math.floor(at/1000)+3600}}};
  }});
  assert.equal(reads,1);
  assert.equal(retries,2);
  assert.equal(doctor(dir,at).windows[0].remaining,70);
});
