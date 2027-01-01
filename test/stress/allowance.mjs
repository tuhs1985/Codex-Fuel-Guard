// Explicit stress suite. All clock, quota, identity and database inputs are private fixtures.
// Child processes exercise the plugin without booting a nested test runner.
const test=process.argv[2]?.startsWith('{')?null:(await import('node:test')).default;
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {spawn} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {DatabaseSync} from 'node:sqlite';
import {setTimeout as wait} from 'node:timers/promises';
import {observe,doctor,changeAllowance} from '../../src/plugin.mjs';
import {Guard} from '../../src/core.mjs';
import {daily,track,dailyWarning,localDay} from '../../src/allowance.mjs';

if(process.env.TZ!=='UTC')process.env.TZ='UTC';
const base=Date.parse('2026-12-13T12:00Z'),reset=base/1000+604800;
const raw=(n,r=reset)=>({rateLimits:{limitId:'codex',planType:'prolite',
  primary:{usedPercent:100-n,windowDurationMins:10080,resetsAt:r}}});
const hook=id=>({session_id:id,hook_event_name:'PostToolUse'});
const root='fixture-root';
function temp(t){
  const dir=fs.mkdtempSync(path.join(fs.realpathSync(os.tmpdir()),'fg-stress-'));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true,maxRetries:3}));
  return dir;
}
const sample=(dir,n,at,id=root)=>observe(hook(id),{dir,initialize:true,now:()=>at,read:async()=>raw(n)});
const file=dir=>path.join(dir,'shadow.sqlite');
function child(dir,args){
  const start=performance.now();
  return new Promise((resolve,reject)=>{
    const proc=spawn(process.execPath,[process.argv[1],JSON.stringify(args)],{
      env:{...process.env,PLUGIN_DATA:dir,CODEX_HOME:dir,CODEX_THREAD_ID:args.id},
      stdio:['ignore','pipe','pipe'],windowsHide:true,timeout:8000});
    let out='',err='';
    proc.stdout.on('data',x=>out+=x);
    proc.stderr.on('data',x=>err+=x);
    proc.on('error',reject);
    proc.on('close',code=>{
      if(code!==0)return reject(Error('Child '+code+' '+err));
      try{resolve({...JSON.parse(out),ms:Math.round(performance.now()-start)});}catch(e){reject(e);}
    });
  });
}

// Only the disposable child is instrumented. Delay the actual recovery
// read, including descriptor reads, never the provider or every SQL statement.
function slowRecovery(dir){
  const file=path.join(dir,'daily-recovery.json');
  const read=fs.readFileSync,open=fs.openSync,close=fs.closeSync;
  const fds=new Set();
  let stalls=0;
  fs.openSync=function(p,...args){
    const fd=open.call(this,p,...args);
    if(p===file)fds.add(fd);
    return fd;
  };
  fs.closeSync=function(fd){
    fds.delete(fd);
    return close.call(this,fd);
  };
  fs.readFileSync=function(p,...args){
    if(p===file||fds.has(p)){
      stalls++;
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)),0,0,22);
    }
    return read.call(this,p,...args);
  };
  return ()=>stalls;
}

// Model a device that stalls on every final receipt commit. This is a
// separate overload exercise. The two on-time fixtures below never accept
// deferral as a successful warning.
function slowCommit(dir,delivered){
  const exec=DatabaseSync.prototype.exec;
  let stalls=0;
  DatabaseSync.prototype.exec=function(query,...args){
    if(delivered.length&&query==='COMMIT'&&this.location()===file(dir)){
      stalls++;
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)),0,0,22);
    }
    return exec.call(this,query,...args);
  };
  return ()=>stalls;
}

async function worker({id,n,at,action,delay=350}){
  const dir=process.env.PLUGIN_DATA;
  const delivered=[];
  const measure={},stalls=action==='slow-copy'?slowRecovery(dir):
    action==='overload'?slowCommit(dir,delivered):()=>0;
  const started=performance.now();let beforeRead=0;
  try{
    if(action==='checkpoint'){
      const db=new DatabaseSync(file(dir));
      let checks=0;
      try{
        for(let i=0;i<20;i++){
          try{
            const result=db.prepare('PRAGMA wal_checkpoint(PASSIVE)').get();
            if(!result.busy)checks++;
          }catch(e){if((e.errcode&255)!==5)throw e;}
          await wait(3);
        }
      }finally{db.close();}
      console.log(JSON.stringify({checks}));
      return;
    }
    if(action==='override'){
      changeAllowance(dir,{date:'2026-12-13',scope:'thread',issuer:id,authorized:true,limit:20},at);
    }else{
      await observe(hook(id),{dir,measure,now:()=>at,read:async()=>{
        beforeRead=Math.round(performance.now()-started);
        if(action==='crash')process.exit(23);
        fs.appendFileSync(path.join(dir,'reads'),'x');
        await wait(delay);
        if(action==='outage')throw Error('fixture quota unavailable');
        return raw(n);
      },deliver:async x=>{
        if(action==='outage')throw Error('fixture pipe lost');
        delivered.push(x.hookSpecificOutput.additionalContext);
      }});
    }
    measure.hookMs=performance.now()-started;
    console.log(JSON.stringify({id,measure,stalls:stalls(),delivered,beforeRead,workerMs:Math.round(performance.now())}));
  }catch(e){console.log(JSON.stringify({id,measure,stalls:stalls(),error:e.message,code:e.code,delivered,beforeRead,workerMs:Math.round(performance.now())}));}
}
// The release benchmark uses this same worker workload on both revisions.
async function retainedBurst(t,name,delay=1400,cached=false){
  const dir=temp(t);
  await sample(dir,69,base);
  const db=new DatabaseSync(file(dir));
  try{
    const rec=JSON.parse(db.prepare('SELECT body FROM cache WHERE id=1').get().body);
    const g=new Guard(rec.state);
    for(let i=1;i<5000;i++)g.attach('history-'+i,'plugin','hook',null,base);
    db.prepare('UPDATE cache SET body=? WHERE id=1').run(JSON.stringify(rec));
  }finally{db.close();}
  const at=base+20000;
  if(cached)await sample(dir,54,at);
  const rows=await Promise.all(Array.from({length:48},(_,i)=>child(dir,{
    id:'history-'+(i+1),n:54,at,delay,action:name})));
  return {dir,at,rows};
}

if(process.argv[2]?.startsWith('{')){
  await worker(JSON.parse(process.argv[2]));
}else{
test('replay 10080 minute samples across a weekly reset with jitter and 32 competing sessions',()=>{
  const g=new Guard(),record={};
  let expected=0,day=-1,last=100,low=100,seed=4021,alerts=0;
  const seen=new Map();
  for(let i=0;i<10080;i++){
    const now=base+i*60000;
    seed=(Math.imul(seed,1664525)+1013904223)>>>0;
    if(i===5040){last=low=100;}
    if(seed%53===0)last=Math.max(0,last-1);
    const n=Math.min(100,last+(i%29===0?1:0));
    if(day!==Math.floor(now/86400000)){
      day=Math.floor(now/86400000);expected=0;low=n;seen.clear();
    }
    if(n<low){expected+=low-n;low=n;}
    const epoch=base/1000+(i<5040?5040:15120)*60;
    g.update(raw(n,epoch+i%11),now);
    track(record,g.state,now,true);
    const id='fixture-'+(i%32),d=daily(record,g.state,now,id);
    assert.equal(d.used,expected,'sample '+i);
    assert.equal(d.left,Math.max(0,15-expected));
    const a=dailyWarning(record,g.state,now,id);
    const stage=expected>=15?0:expected>=13?2:expected>=10?5:undefined;
    if(stage!==seen.get(id)){assert.equal(a?.threshold,stage);seen.set(id,stage);alerts++;}
    else assert.equal(a,undefined);
  }
  console.log({alerts});
});
// Exercise the process-level deadline as well as observe()'s own budget.
// Spawning real workers can consume a substantial part of the 2,200 ms.
if(process.platform==='win32')test('Windows CLI burst charges startup, shares a slow read and persists receipts across project changes',async t=>{
  const dir=temp(t),bin=path.join(dir,'bin');
  for(const child of ['bin','a','b'])fs.mkdirSync(path.join(dir,child));
  // Discovery can see only an inert marker. The preload replaces the
  // test process's RPC transport and cannot reach the installed provider.
  fs.writeFileSync(path.join(bin,'codex.exe'),'inert fixture');
  const origin=Date.now();
  const eventAt=origin-20000,resetAt=Math.floor(origin/1000)+604800;
  // Avoid a false new-day event at UTC midnight.
  const zone=new Date(origin).getUTCHours()<2?'Etc/GMT+6':'UTC';
  const previous=process.env.TZ;
  process.env.TZ=zone;
  t.after(()=>{process.env.TZ=previous;});
  await observe(hook(root),{dir,initialize:true,now:()=>eventAt,read:async()=>raw(69,resetAt)});
  const entry=fileURLToPath(new URL('../../src/plugin.mjs',import.meta.url));
  const preload=new URL('../fixtures/slow-quota.mjs',import.meta.url).href;
  const invoke=(idx,round)=>new Promise((resolve,reject)=>{
    const cwd=path.join(dir,(idx+round)%2?'a':'b'),id='command-recipient-'+idx;
    const start=performance.now();
    const proc=spawn(process.execPath,['--import',preload,entry,'--advisories'],{
      cwd,env:{SystemRoot:process.env.SystemRoot,PATH:bin,USERPROFILE:dir,LOCALAPPDATA:dir,
        TEMP:dir,TMP:dir,CODEX_HOME:dir,CODEX_THREAD_ID:id,PLUGIN_DATA:dir,TZ:zone,FIXTURE_RESET:String(resetAt)},
      windowsHide:true,stdio:['pipe','pipe','pipe'],timeout:5000});
    let text='';
    proc.stdout.on('data',chunk=>text+=chunk);
    proc.stderr.resume();
    proc.on('error',reject);
    proc.stdin.on('error',reject);
    proc.on('close',code=>code===0?resolve({text,ms:performance.now()-start}):reject(Error('Hook exit '+code)));
    proc.stdin.end(JSON.stringify({...hook(id),cwd}));
  });
  for(const round of [0,1]){
    const rows=await Promise.all(Array.from({length:8},(_,i)=>invoke(i,round)));
    for(const {text,ms} of rows){
      assert.ok(ms<3000);
      if(round)assert.equal(text,'');
      else assert.match(JSON.parse(text).hookSpecificOutput.additionalContext,/Shared daily allowance 0 points left/);
    }
    assert.equal(fs.readFileSync(path.join(dir,'reads'),'utf8'),'x');
    assert.equal(doctor(dir).daily.used,15);
  }
});

test('24 simultaneous hooks, repeated identities, scoped overrides and a single shared refresh',async t=>{
  const dir=temp(t);
  await sample(dir,69,base);
  const round=async(n,at,action)=>{
    const rows=await Promise.all(Array.from({length:24},(_,i)=>child(dir,{id:'fixture-'+(i%12),n,at,action})));
    const times=rows.map(r=>r.ms).sort((a,b)=>a-b);
    console.log({action,n,p95:times[22],max:times[23],errors:rows.filter(r=>r.error).length});
    assert.deepEqual(rows.filter(r=>r.error),[]);
    assert.ok(times[23]<3000,'hook exceeded 3s');
    return rows.flatMap(r=>r.delivered.map(text=>({id:r.id,text})));
  };
  for(const [index,n] of [59,56,54].entries()){
    const at=base+20000*(index+1);
    const messages=await round(n,at);
    assert.equal(messages.length,12);
    assert.equal(new Set(messages.map(x=>x.id)).size,12);
    assert.ok(messages.every(x=>x.text.includes((n-54)+' points left')));
    assert.equal(doctor(dir,at).daily.used,69-n);
  }
  assert.equal(fs.readFileSync(path.join(dir,'reads'),'utf8'),'xxx');
  await round(54,base+61000,'override');
  assert.equal(doctor(dir,base+61000).daily.overrides.length,12);
  assert.equal(doctor(dir,base+61000,root).daily.left,0);
  assert.equal(doctor(dir,base+61000,'fixture-3').daily.left,5);
});
test('doctor cannot mix generations under concurrent WAL checkpoints and hook bursts',async t=>{
  const dir=temp(t),amounts=[32,20,17,10,5];
  await sample(dir,amounts[0],base);
  let checked=0,unavailable=0,checkpoints=0;
  for(let i=1;i<amounts.length;i++){
    const at=base+15000*i,seen=[];
    const jobs=[child(dir,{id:root,action:'checkpoint'}),
      ...Array.from({length:12},(_,j)=>child(dir,{id:'reader-'+j%4,n:amounts[i],at,delay:60}))];
    const timer=setInterval(()=>seen.push(doctor(dir,at,'reader-0')),5);
    let rows;
    try{rows=await Promise.all(jobs);}finally{clearInterval(timer);}
    assert.deepEqual(rows.filter(x=>x.error),[]);
    checkpoints+=rows.shift().checks;
    assert.equal(rows.filter(x=>x.delivered.length===1).length,4);
    assert.ok(seen.length>0);
    for(const r of seen){
      if(r.reason==='busy'||r.recovery==='conflict'){
        assert.ok(r.daily?.left==null);
        unavailable++;
        continue;
      }
      assert.equal(r.health,'healthy');
      assert.ok([at-15000,at].includes(r.sample));
      const n=amounts[(r.sample-base)/15000];
      assert.equal(r.windows[0].remaining,n);
      assert.equal(r.daily.used,32-n);
      assert.ok(r.observation.at==null||r.observation.at<=r.sample);
      checked++;
    }
    assert.equal(doctor(dir,at).daily.used,32-amounts[i]);
  }
  console.log({checked,unavailable,checkpoints});
  assert.ok(checked>0&&checkpoints>0);
  assert.equal(fs.readFileSync(path.join(dir,'reads'),'utf8'),'xxxx');
});

test('pinned WAL reader, lost outage output and policy invalidation serialize overlapping processes',async t=>{
  const dir=temp(t),reads=()=>fs.readFileSync(path.join(dir,'reads'),'utf8');
  await sample(dir,69,base);
  const reader=new DatabaseSync(file(dir),{readOnly:true});
  const at=base+16000;
  const batch=async(time,n)=>{
    const rows=await Promise.all(Array.from({length:12},(_,i)=>child(dir,{
      id:'pinned-'+i%4,n,at:time,delay:60})));
    assert.deepEqual(rows.filter(row=>row.error),[]);
    return rows.flatMap(row=>row.delivered.map(text=>[row.id,text])).sort();
  };
  const edit=(stamp,changes)=>changeAllowance(dir,{date:'2026-12-13',issuer:root,
    authorized:true,operation:'configure',changes},stamp);
  try{
    reader.exec('BEGIN');
    const old=reader.prepare('SELECT body FROM cache WHERE id=1').get().body;
    const lost=await child(dir,{id:root,at,action:'outage',delay:10});
    assert.equal(lost.error,'fixture pipe lost');
    const outage=await batch(at+14999,64);
    assert.equal(reads(),'x');
    assert.equal(new Set(outage.map(([id])=>id)).size,4);
    assert.equal(outage.length,4);
    assert.ok(outage.every(([,text])=>text.includes('quota unavailable')));
    const recovered=await batch(at+15000,64);
    assert.equal(reads(),'xx');
    assert.equal(recovered.length,4);
    assert.ok(recovered.every(([,text])=>text.includes('Monitoring restored')));
    // Preserve a valid cache after an equivalent edit, then force exactly
    // one read for a new threshold. A pinned reader still sees its old row.
    edit(at+15001,{thresholds:[5,20,10]});
    assert.deepEqual(await batch(at+15002,4),[]);
    assert.equal(reads(),'xx');
    edit(at+15003,{weeklyThresholds:[63,10,5]});
    const warnings=await batch(at+15004,63);
    assert.equal(warnings.length,4);
    assert.deepEqual(warnings.map(([id])=>id),outage.map(([id])=>id));
    assert.ok(warnings.every(([,text])=>text.includes('Weekly')&&text.includes('63%')));
    assert.deepEqual(await batch(at+15005,4),[]);
    assert.equal(reads(),'xxx');
    assert.equal(reader.prepare('SELECT body FROM cache WHERE id=1').get().body,old);
    assert.equal(doctor(dir,at+15005).daily.used,6);
    reader.exec('COMMIT');
    assert.equal(reader.prepare('PRAGMA integrity_check').get().integrity_check,'ok');
    assert.equal(JSON.parse(reader.prepare('SELECT body FROM cache WHERE id=1').get().body).day.low,63);
  }finally{reader.close();}
});

test('abrupt process exit inside refresh releases writer and preserves prior daily baseline',async t=>{
  const dir=temp(t);
  await sample(dir,69,base);
  await assert.rejects(child(dir,{action:'crash',id:root,at:base+20000}),/Child 23/);
  await sample(dir,54,base+40000);
  assert.equal(doctor(dir,base+40000).daily.used,15);
});
test('long-lived SQLite reader during a crossing does not cause duplicate delivery',async t=>{
  const dir=temp(t);
  await sample(dir,69,base);
  const db=new DatabaseSync(file(dir));
  db.exec('BEGIN; SELECT * FROM cache');
  const log=[];
  const send=()=>observe(hook(root),{dir,now:()=>base+20000,read:async()=>raw(54),deliver:async x=>log.push(x)});
  const release=wait(150).then(()=>db.close());
  let firstError;
  try{await send();}catch(e){firstError=e;}
  await release;
  await send();
  assert.equal(log.length,1);
  assert.equal(firstError,undefined);
});

test('upgrade a busy rollback journal without leaking output or losing grants',async t=>{
  const dir=temp(t);
  await sample(dir,69,base);
  changeAllowance(dir,{issuer:root,date:'2026-12-13',scope:'thread',authorized:true,limit:20},base);
  const reader=new DatabaseSync(file(dir));
  reader.exec('PRAGMA journal_mode=DELETE; BEGIN; SELECT * FROM cache');
  const out=[];
  const opts={dir,now:()=>base+20000,read:async()=>raw(54),deliver:async x=>out.push(x)};
  try{
    await assert.rejects(observe(hook(root),{...opts,budget:125}),/lock-timeout/);
    assert.equal(out.length,0);
  }finally{reader.close();}
  await observe(hook(root),opts);
  assert.equal(out.length,1);
  assert.equal(doctor(dir,base+20000,root).daily.left,5);
  assert.equal(doctor(dir,base+20000,'other-user').daily.left,0);
});

test('1,000 retained sessions, 32 overlapping requests, one cold refresh and 16 distinct warnings',async t=>{
  const dir=temp(t);
  await sample(dir,69,base);
  const db=new DatabaseSync(file(dir));
  try{
    const rec=JSON.parse(db.prepare('SELECT body FROM cache WHERE id=1').get().body);
    const g=new Guard(rec.state);
    for(let i=1;i<1000;i++)g.attach('retained-'+i,'plugin','hook',null,base);
    db.prepare('UPDATE cache SET body=? WHERE id=1').run(JSON.stringify(rec));
  }finally{db.close();}
  const at=base+30000;
  const rows=await Promise.all(Array.from({length:32},(_,i)=>child(dir,{id:'session-'+(i%16),n:54,at})));
  const times=rows.map(r=>r.ms).sort((a,b)=>a-b);
  console.log({retained:1000,p95:times[30],max:times[31],errors:rows.filter(r=>r.error).length});
  assert.deepEqual(rows.filter(r=>r.error),[]);
  const notices=rows.filter(r=>r.delivered.length);
  assert.equal(notices.length,16);
  assert.equal(new Set(notices.map(r=>r.id)).size,16);
  const cached=await Promise.all(Array.from({length:32},(_,i)=>child(dir,{id:'session-'+(i%16),n:20,at:at+1})));
  assert.ok(cached.every(r=>!r.error&&r.delivered.length===0));
  assert.equal(fs.readFileSync(path.join(dir,'reads'),'utf8'),'x');
  assert.equal(doctor(dir,at).daily.left,0);
  assert.ok(times[31]<3000);
});

test('calendar boundaries across UTC offsets, half-hour DST and repeated hours',()=>{
  const original=process.env.TZ;
  try{
    for(const zone of ['America/New_York','Europe/Berlin','Asia/Kathmandu','Australia/Lord_Howe','Pacific/Kiritimati','Pacific/Pago_Pago']){
      process.env.TZ=zone;
      assert.equal(new Intl.DateTimeFormat().resolvedOptions().timeZone,
        new Intl.DateTimeFormat('en',{timeZone:zone}).resolvedOptions().timeZone);
      for(const day of ['2026-03-08','2026-03-29','2026-04-05','2026-10-04','2026-10-25','2026-11-01']){
        const [y,m,d]=day.split('-').map(Number);
        const midnight=new Date(y,m-1,d).getTime();
        const end=new Date(y,m-1,d+1).getTime();
        assert.notEqual(localDay(midnight-1),day);
        assert.equal(localDay(midnight),day);
        assert.equal(localDay(end-1),day);
        assert.notEqual(localDay(end),day);
      }
    }
  }finally{process.env.TZ=original;}
});

for(const [name,title] of Object.entries({
  burst:'5,000 retained sessions, 48 contenders and a slow refresh preserve all daily warnings',
  'slow-copy':'slow recovery copy with 48 contenders preserves single refresh and all warnings',
  overload:'serial receipt overload preserves accounting and retries each deferred warning exactly once'
}))test(title,async t=>{
  const {dir,at,rows}=await retainedBurst(t,name);
  const times=rows.map(r=>r.ms).sort((a,b)=>a-b);
  const failed=rows.filter(r=>r.error);
  const report=doctor(dir,at);
  const peak=k=>Math.round(Math.max(...rows.map(r=>r.measure[k]??0)));
  const count=reason=>failed.filter(r=>r.error===reason).length;
  console.log(name+'-detail',peak('writerWaitMs'),peak('refreshWaitMs'),peak('commitMs'),
    peak('busyRetries'),peak('hookMs'),count('refresh-wait'),count('budget-exhausted'),
    count('output-timeout'),count('refresh-superseded'),rows.filter(r=>r.stalls>0).length);
  console.log(name+'-ms',times[23],times[45],times.at(-1),Math.max(...rows.map(r=>r.workerMs??0)),
    failed.length,rows.filter(r=>r.delivered?.length===1&&r.delivered[0].includes('0 points left')).length,report.reliability?.today?.maxMs??0,
    report.reliability?.today?.failures?.['quota-timeout']??0,failed.filter(r=>r.error==='lock-timeout').length,Math.max(...rows.map(r=>r.beforeRead??0)));
  for(const {measure:m,code,error} of failed.slice(0,3)){
    const reason=['lock-timeout','refresh-wait','budget-exhausted','refresh-superseded','output-timeout'].includes(error)?
      error:['EPERM','EACCES','EBUSY','EIO','ERR_SQLITE_ERROR'].includes(code)?code:'other';
    console.log(name+'-failure',m.step,reason,
      ...[m.writerWaitMs,m.refreshWaitMs,m.commitMs,m.busyRetries,m.hookMs,m.remainingMs].map(Math.round));
  }
  assert.equal(fs.readFileSync(path.join(dir,'reads'),'utf8'),'x');
  assert.equal(report.daily.left,0);
  assert.equal(report.daily.used,15);
  assert.equal(new Set(rows.map(r=>r.id)).size,48);
  if(name==='overload'){
    // A successful IPC write is not proof of model receipt. Here our stub
    // records *all* writes, including any output from a failed transaction.
    const warning=text=>text.includes('Shared daily allowance 0 points left');
    const replay=[0,0];
    let reads=0;
    for(const row of rows){
      if(row.error)assert.ok(['lock-timeout','budget-exhausted','refresh-wait','output-timeout'].includes(row.error));
      assert.equal(row.delivered.filter(warning).length,row.error?0:1);
      assert.equal(row.stalls,row.error?0:1);
    }
    assert.ok(failed.length<rows.length);
    for(const round of [0,1])for(const row of rows){
      const messages=[];
      await observe(hook(row.id),{dir,now:()=>at+5000+round,read:async()=>{reads++;return raw(54);},
        deliver:async m=>messages.push(m.hookSpecificOutput.additionalContext)});
      const hits=messages.filter(warning).length;
      assert.equal(hits,round===0&&row.error?1:0);
      replay[round]+=hits;
    }
    assert.equal(reads,0);
    assert.equal(doctor(dir,at+5001).daily.used,15);
    assert.deepEqual(replay,[failed.length,0]);
    const late=rows.filter(r=>!r.error&&(r.measure.hookMs>2200||r.ms>=3000));
    console.log('overload-replay',failed.length,...replay,late.length);
    return;
  }
  assert.equal(failed.length,0);
  assert.equal(rows.filter(r=>r.delivered.length===1&&r.delivered[0].includes('0 points left')).length,48);
  assert.ok(rows.every(r=>r.measure.hookMs<=2200),'hook must finish within the internal budget');
  if(name==='slow-copy')assert.ok(rows.every(r=>r.stalls>0),'all children must exercise delayed recovery reads');
  assert.ok(times.at(-1)<3000);
});

test('cache straddling midnight expires shared and thread overrides before the first new prompt',async t=>{
  const dir=temp(t),midnight=Date.parse('2026-12-14T00:00Z');
  await sample(dir,69,midnight-5000);
  for(const scope of ['thread','shared'])
    changeAllowance(dir,{issuer:root,date:'2026-12-13',scope,authorized:true,limit:25},midnight-3000);
  await sample(dir,55,midnight+1);
  const day=doctor(dir,midnight+2,root).daily;
  assert.deepEqual([day.baseline,day.used,day.limit,day.overrides.length],[55,0,15,0]);
});

test('simultaneous five-hour, weekly, credit and daily crossing coalesces and survives restart',async t=>{
  const dir=temp(t);
  const both=(used,balance)=>({rateLimits:{limitId:'codex',planType:'plus',
    primary:{usedPercent:used,windowDurationMins:300},secondary:{usedPercent:used,windowDurationMins:10080,resetsAt:reset},
    credits:{hasCredits:true,unlimited:false,balance}}});
  let clock=base;
  const messages=[];
  const send=data=>observe(hook(root),{dir,initialize:true,now:()=>clock,read:async()=>data,
    deliver:async x=>messages.push(x.hookSpecificOutput.additionalContext)});
  await send(both(50,'250.0000000001'));
  clock+=16000;
  await send(both(96,'249.9999999999'));
  clock+=16000;
  await send(both(96,'249.9999999999'));
  assert.equal(messages.length,1);
  for(const pattern of [/5-hour/,/Weekly/,/250-credit/,/0 points left/])assert.match(messages[0],pattern);
  assert.equal(doctor(dir,clock).daily.used,46);
});
}
