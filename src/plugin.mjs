import {version as metricsVersion,recordMetric,reliability,setDiagnostics,startTiming,markRefreshGap,pruneRefreshGap} from './reliability.mjs';
import fs from 'node:fs';
import path from 'node:path';
import {createHash,randomBytes} from 'node:crypto';
import {pathToFileURL} from 'node:url';
// Node resolves parent aliases (including macOS /var) before loading ESM.
// Keep the original entry for profile binding and reject linked entry files.
function isMain(entry){
  if(!entry)return false;
  if(import.meta.url===pathToFileURL(entry).href)return true;
  try{
    return import.meta.url===pathToFileURL(path.join(fs.realpathSync(path.dirname(entry)),path.basename(entry))).href;
  }catch{return false;}
}
// Load SQLite lazily enough to explain unsupported runtimes before opening any data.
let DatabaseSync;
try{
  if(Number(process.versions.node.split('.')[0])<24)throw Error('Unsupported Node version');
  ({DatabaseSync}=await import('node:sqlite'));
  if(typeof DatabaseSync!=='function')throw Error('SQLite unavailable');
}catch{
  const message='Fuel Guard requires Node.js 24 with built-in SQLite. Install standard Node.js 24, check NODE_OPTIONS for --no-experimental-sqlite and restart Codex.';
  if(!isMain(process.argv[1]))throw Error(message);
  console.error(message);
  process.exit(1);
}
import {resetNotice} from './allowance.mjs';
import {nativePreview,nativeEvent,nativeStatus} from './native-choice.mjs';
import {applyPolicy,preview,confirmPolicy,commitDecision} from './confirmation.mjs';
import {readSnapshot} from './snapshot.mjs';
import {checkpointDay,restoreDay,prepareRecovery} from './recovery.mjs';
import {nextAction,shareReport,summary,inspectHooks,storageReason,installation,otherCopies} from './diagnostics.mjs';
import {recordReading,project,forecastNotice} from './forecast.mjs';
import {settings,parseChanges} from './settings.mjs';
import {Guard,hookIdentity,explicitCodexBucket,monitored,thresholdsFor} from './core.mjs';
import {AppServer} from './protocol.mjs';
import {discoverCodex} from './discovery.mjs';
import {detectPlan,track,daily,dailyWarning,quotaAdvice,localDay} from './allowance.mjs';

const database=dir=>path.join(dir,'shadow.sqlite');
const failureFile=dir=>path.join(dir,'shadow-failure.json');
const fingerprint=id=>createHash('sha256').update(id).digest('hex').slice(0,16);
const events=['SessionStart','UserPromptSubmit','PostToolUse'];
const remaining=end=>Math.max(0,Math.floor(end-performance.now()));

// The default shadow package only emits an explicitly armed simulation.
export function armTest(dir,id,at=Date.now()){
  hookIdentity({session_id:id});
  const file=path.join(dir,'delivery-test.json');
  const temp=file+'.'+process.pid;
  fs.writeFileSync(temp,JSON.stringify({target:fingerprint(id),at,nonce:randomBytes(16).toString('hex')}),{flag:'wx'});
  // Serialize replacement with receipt cleanup when the profile is initialized.
  let db;
  try{
    if(fs.existsSync(database(dir))){
      db=new DatabaseSync(database(dir));
      db.exec('PRAGMA busy_timeout=2000; BEGIN IMMEDIATE');
    }
    fs.renameSync(temp,file);
  }finally{
    db?.close();
    if(fs.existsSync(temp))fs.unlinkSync(temp);
  }
}

function pruneReceipts(dir,now,end){
  const today=localDay(now);
  // Only completed synthetic tests have these names and digest fields.
  for(const name of fs.readdirSync(dir)){
    if(remaining(end)<=0)break;
    if(name.startsWith('refresh-gap-')){
      try{pruneRefreshGap(dir,name,today);}catch{/* Retry on a later sweep. */}
      continue;
    }
    if(name!=='delivery-test.json'&&!/^delivery-[a-f0-9]{32}\.claim$/.test(name))continue;
    try{
      const file=path.join(dir,name),stat=fs.lstatSync(file);
      if(!stat.isFile()||stat.size>512)continue;
      const r=JSON.parse(fs.readFileSync(file,'utf8'));
      if(Object.keys(r).length===3&&Number.isSafeInteger(r.issuedAt)&&r.issuedAt>0&&
         now-r.issuedAt>=86400000&&typeof r.target==='string'&&typeof r.digest==='string'&&
         /^[a-f0-9]{16}$/.test(r.target)&&/^[a-f0-9]{64}$/.test(r.digest))
        fs.unlinkSync(file);
    }catch{/* Preserve malformed or inaccessible files. */}
  }
}

export function takeTest(event,dir,now=Date.now()){
  if(event.hook_event_name!=='PostToolUse'||event.agent_id!=null||
     (event.thread_id!=null&&event.thread_id!==event.session_id))return;
  const file=path.join(dir,'delivery-test.json');
  if(!fs.existsSync(file))return;
  let request;
  try{request=JSON.parse(fs.readFileSync(file,'utf8'));}
  catch{return;} // A concurrent sweep or invalid test must not suppress monitoring.
  if(!request)return;
  const {target,at,nonce}=request;
  const {id}=hookIdentity(event);
  if(target!==fingerprint(id)||!Number.isSafeInteger(at)||now<at||now-at>=300000||
     typeof nonce!=='string'||!/^[a-f0-9]{32}$/.test(nonce))return;
  return crossing(dir,id,nonce,now,file);
}

function crossing(dir,id,nonce,now,file,gap=false){
  const target=fingerprint(id);
  const sim=new Guard();
  // Advance only the isolated guard's clock. Never sleep in a live hook.
  const start=1,end=gap?120001:2;
  sim.attach(id,'simulation','hook',null,start);
  const sample=(usedPercent,at)=>sim.update({rateLimits:{limitId:'codex',
    primary:{usedPercent,windowDurationMins:300}}},at);
  sample(79,start);
  sample(gap?96:80,end);
  const warnings=sim.pending(id,end);
  if(warnings.length!==1||warnings[0].threshold!==(gap?5:20))return;
  const result=gap?'21% to 4% remaining after a simulated gap. One checkpoint advisory at 5%.':
    '21% to 20% remaining.';
  const code=randomBytes(8).toString('hex');
  const receipt={target,issuedAt:now,digest:createHash('sha256').update(code).digest('hex')};
  // Concurrent hooks can see the same request. Only one may claim its nonce.
  const claim=path.join(dir,'delivery-'+nonce+'.claim');
  try{fs.writeFileSync(claim,JSON.stringify(receipt),{flag:'wx'});}
  catch(e){if(e.code==='EEXIST')return;throw e;}
  if(file)fs.writeFileSync(file,JSON.stringify(receipt));
  return {hookSpecificOutput:{hookEventName:'PostToolUse',
    additionalContext:'[FUEL GUARD PREVIEW] SYNTHETIC 5-hour allowance '+result+' Test only. Real quota unchanged. No action required. Delivery receipt '+code}};
}

function failure(dir,reason,start){
  try{
    fs.mkdirSync(dir,{recursive:true});
    const file=failureFile(dir),temp=file+'.'+process.pid;
    fs.writeFileSync(temp,JSON.stringify({reason,at:Date.now(),elapsedMs:Math.round(performance.now()-start)}));
    fs.renameSync(temp,file);
  }catch{/* No writable diagnostic location. Hook must still exit quietly. */}
}

export async function snapshot(signal,timing){
  let start=performance.now();
  function stage(name){
    if(!timing)return;
    if(timing.until&&timing.stage)timing[timing.stage]=performance.now()-start;
    start=performance.now();
    if(name)timing.stage=name;
  }
  stage('discovery');
  const executable=discoverCodex();
  const rpc=new AppServer({executable});
  const close=()=>rpc.close();
  signal.addEventListener('abort',close,{once:true});
  try{
    stage('connect');
    await rpc.connect();
    stage('quota');
    return await rpc.rpc('account/rateLimits/read');
  }finally{stage();signal.removeEventListener('abort',close);close();}
}

async function refresh(read,end,timing){
  const controller=new AbortController();
  let timer;
  try{
    const ms=Math.min(1700,remaining(end));
    if(ms<=0)throw Error('quota-timeout');
    return await Promise.race([
      new Promise((_,reject)=>{
        timer=setTimeout(()=>{reject(Error('quota-timeout'));controller.abort();},ms);
      }),
      read(controller.signal,timing)
    ]);
  }finally{clearTimeout(timer);}
}

// A WAL write can wake peers *before* Windows has flushed the commit.
// Signal after the writer is free. Never open or remove an existing path.
// A stale marker, a denied directory or a lost event leaves timer retries.
function notifyWriter(dir,stats,token){
  if(process.platform!=='win32'||!(token||stats.busyRetries))return;
  const file=path.join(dir,'writer-ready');
  try{
    fs.writeFileSync(file,'',{flag:'wx',mode:0o600});
    fs.unlinkSync(file);
  }catch{/* A committed receipt is final even if notification fails. */}
}

// Windows can round every timer to the same ~16 ms tick. Listen only while
// contended, and watch the directory so SQLite can replace the WAL freely.
// A notification is a retry hint, never evidence of lock ownership.
function writerWake(dir){
  let watcher,wake,sawWal=false,enabled=process.platform==='win32';
  function close(){
    watcher?.close();
    watcher=undefined;
  }
  function listen(){
    try{
      const current=fs.watch(dir,{persistent:false},(_,name)=>{
        if(current!==watcher)return;
        // An older writer or a settings command may have no release signal.
        // Accept one WAL hint but keep listening for the actual handoff.
        if(name==='shadow.sqlite-wal'&&!sawWal){sawWal=true;wake?.();return;}
        if(name!=='writer-ready')return;
        close();
        wake?.();
      });
      watcher=current;
      current.on('error',()=>{
        if(current===watcher){enabled=false;close();}
      });
    }catch{enabled=false;} // Directory monitoring can be denied or unsupported.
  }
  function wait(ms,attempt){
    // One wake per subscription. Stagger rearming so every commit
    // need not wake every losing contender.
    // Skip the often-aligned low two bits of Windows process IDs.
    if(enabled&&!watcher&&(attempt===1||((process.pid>>>2)+attempt)%2===0))listen();
    return new Promise(resolve=>{
      const timer=setTimeout(done,ms);
      function done(){
        wake=undefined;
        clearTimeout(timer);
        resolve();
      }
      wake=done;
    });
  }
  return {wait,close};
}

async function acquire(db,end,dir,stats){
  const began=performance.now();
  db.exec('PRAGMA busy_timeout=0');
  let wal=false,attempt=0,retry;
  try{
    while(remaining(end)>0){
      try{
        // A reader may retain an old snapshot. Retry initial WAL conversion
        // before emitting anything.
        if(!wal){
          const mode=db.prepare('PRAGMA journal_mode=WAL').get().journal_mode;
          if(mode!=='wal')throw Error('Local WAL storage required');
          wal=true;
        }
        db.exec('BEGIN IMMEDIATE');
        return;
      }catch(e){
        // Include extended BUSY codes during concurrent WAL recovery.
        if((e.errcode&255)!==5)throw e;
        attempt++;
        if(attempt===1&&process.platform!=='win32')localDay(Date.now());
        const left=remaining(end);
        if(left<=1)break;
        retry??=writerWake(dir);
        // Avoid a synchronized Windows retry burst after publication. Let
        // earlier arrivals retry more often as their deadlines approach.
        // A 48-way queue after a slow read can take over 300 ms to drain.
        // Shorten the retry interval while there is still room for it.
        const win=process.platform==='win32';
        const backoff=Math.min(attempt*3,left>450?44:left>250?13:5,left);
        const slot=win?process.pid>>>2:process.pid;
        await retry.wait(1+(slot+attempt*7)%backoff,attempt);
      }
    }
  }finally{
    stats.busyRetries+=attempt;
    stats.writerWaitMs+=performance.now()-began;
    retry?.close();
  }
  throw Error(attempt?'lock-timeout':'budget-exhausted');
}

// Use a real, short-lived deadline independent of provider/ledger timestamps.
// The nonce fences a stalled reader even when another hook takes over after
// a clock step. No raw account, recipient or quota data belongs in this row.
const leaseMs=1900;
function occupied(row){
  if(!Number.isSafeInteger(row?.expires))return false;
  const left=row.expires-Date.now();
  // A new owner can be one Windows timer tick ahead of a peer. This
  // tolerance only checks the issue time. It never extends expires, the
  // monotonic hook budget or the deadline for accepting an old result.
  return left>0&&left<=leaseMs+16;
}

async function enter(db,end,dir,stats){
  db.exec('PRAGMA busy_timeout=0');
  let current;
  try{
    if(db.prepare("SELECT 1 FROM sqlite_schema WHERE name='refresh'").get())
      current=db.prepare('SELECT expires FROM refresh WHERE id=1');
  }catch(e){
    if((e.errcode&255)!==5)throw e;
  }
  for(;;){
    let deferCopy=false;
    // Watch without a transaction. A notification is only a hint. The
    // authoritative check is always repeated under BEGIN IMMEDIATE.
    if(current){
      const wake=writerWake(dir),began=performance.now();
      stats.step='wait';
      try{
        let row;
        for(let i=1;occupied(row=current.get());i++){
          const left=remaining(end);
          if(left<=1)throw Error('refresh-wait');
          await wake.wait(Math.min(left,Math.min(i*8,55)+(process.pid>>>2)%13),i);
        }
        // An expired reservation may still be visible while its owner
        // commits a receipt. Opening a Windows file handle at this point
        // can deny that writer's atomic replacement, even after output.
        deferCopy=!!row;
      }catch(e){
        // WAL recovery or a schema change can race the speculative read.
        // Defer BUSY to the bounded writer acquisition below.
        if((e.errcode&255)!==5)throw e;
        deferCopy=true;
      }finally{stats.refreshWaitMs+=performance.now()-began;wake.close();}
      stats.step='entry';
    }
    // With an unknown schema (including BUSY during recovery), do the
    // first full check under the writer. Never speculate about ownership.
    const prepared=current&&!deferCopy?prepareRecovery(dir):undefined;
    await acquire(db,end,dir,stats);
    if(!current){
      db.exec('CREATE TABLE IF NOT EXISTS refresh(id INTEGER PRIMARY KEY,owner TEXT,expires INTEGER)');
      current=db.prepare('SELECT expires FROM refresh WHERE id=1');
    }
    const owner=current.get();
    if(!owner&&!deferCopy)return prepared;
    if(owner&&!occupied(owner)){
      // Only the writer can retire an expired owner. Validate the copy
      // under that lock on takeover, including a still-fresh cache hit.
      db.exec('DELETE FROM refresh WHERE id=1');
      return;
    }
    // On a completed handoff, preflight outside the writer as usual.
    db.exec('ROLLBACK');
  }
}

function commit(db,stats){
  const start=performance.now();
  try{db.exec('COMMIT');}
  finally{stats.commitMs+=performance.now()-start;}
}

function reserve(db,stats){
  const token=randomBytes(16).toString('hex');
  db.prepare('INSERT OR REPLACE INTO refresh VALUES(1,?,?)').run(token,Date.now()+leaseMs);
  commit(db,stats);
  return token;
}

// A failed transaction may leave its reservation behind. Try once without
// blocking. A crash or busy writer is covered by expiry.
function abandon(db,token){
  try{
    if(db.isTransaction)db.exec('ROLLBACK');
    db.prepare('DELETE FROM refresh WHERE id=1 AND owner=?').run(token);
  }catch{/* best effort */}
}

function loadCache(db,dir,now,prepared){
  db.exec('CREATE TABLE IF NOT EXISTS cache(id INTEGER PRIMARY KEY, body TEXT)');
  // Do not deserialize thousands of obsolete recipients just to discard
  // them. SQLite migrates the original map below under this same lock.
  const saved=db.prepare(`SELECT CASE WHEN migrate THEN json_replace(body,'$.state.sessions',json('{}'))
    ELSE body END AS body,migrate FROM (
      SELECT body,EXISTS(SELECT 1 FROM json_each(cache.body,'$.state.sessions')) AS migrate
      FROM cache WHERE id=1
    )`).get();
  const record=saved?JSON.parse(saved.body):{history:[],counts:{}};
  restoreDay(dir,record,prepared);
  const guard=new Guard(record.state,settings(record.day));
  // Rebuild only a non-spendable anchor from a verified recovery copy.
  const anchorDay=record.day;
  if(record.recovered&&anchorDay?.account&&anchorDay.reset>now()/1000&&
     !guard.state.windows['codex:10080']&&Number.isInteger(anchorDay.low)){
    guard.state.windows['codex:10080']={key:'codex:10080',bucket:'codex',minutes:10080,
      accountAnchor:anchorDay.account,resetsAt:anchorDay.reset,remaining:anchorDay.low,seenAt:anchorDay.seen,available:false,fired:[],recovery:{}};
  }
  return {saved,record,guard};
}

// Migrate the original embedded map in the writer transaction. Only load
// and rewrite the current recipient on subsequent hooks.
function sessionStore(db,state,id,migrate=false){
  db.exec('CREATE TABLE IF NOT EXISTS recipients(id TEXT PRIMARY KEY, seen INTEGER, body TEXT)');
  const put=db.prepare('INSERT OR REPLACE INTO recipients VALUES(?,?,?)');
  if(migrate||Object.keys(state.sessions).length){
    db.exec(`INSERT OR REPLACE INTO recipients(id,seen,body)
      SELECT key,json_extract(value,'$.lastSeen'),value
      FROM json_each((SELECT body FROM cache WHERE id=1),'$.state.sessions')`);
  }
  state.sessions={};
  const row=db.prepare('SELECT body FROM recipients WHERE id=?').get(id);
  if(row)state.sessions[id]=JSON.parse(row.body);
  return ()=>{
    const current=state.sessions[id];
    if(current)put.run(id,current.lastSeen,JSON.stringify(current));
    state.sessions={};
  };
}

async function outputWithinBudget(deliver,message,end){
  const ms=remaining(end);
  if(!ms)throw Error('output-timeout');
  let timer;
  try{
    await Promise.race([deliver(message),new Promise((_,reject)=>{
      timer=setTimeout(()=>reject(Error('output-timeout')),ms);
    })]);
  }finally{clearTimeout(timer);}
}

const ledgerIssue='daily balance unverified. Reconcile with the shared ledger';
function covered(record,state,now){
  const fresh=w=>w?.available&&w.seenAt<=now&&now-w.seenAt<=90000&&(!w.resetsAt||now<w.resetsAt*1000);
  return fresh(monitored(state.windows['codex:10080']))&&(record.plan.weeklyOnly||fresh(state.windows['codex:300']));
}
function monitoring(record,state,now,name){
  if(record.failed)return record.readerError==='codex-not-found'?'Codex executable missing. Check PATH and restart Codex':'quota unavailable';
  const d=daily(record,state,now);
  if(d.reason==='ledger-required')return ledgerIssue;
  if(d.status==='provisional')return 'daily usage provisional after a reset gap. Honor existing authorizations. No verified daily balance';
  if(d.status==='unknown'||(d.status==='uninitialized'&&name!=='SessionStart'))
    return 'daily allowance unavailable';
  if(!covered(record,state,now))
    return 'quota coverage incomplete';
}

// A missing or locked database cannot store a delivery receipt. Use an
// exclusive, recipient-specific marker when the hook directory still works.
const outageFile=(dir,id)=>path.join(dir,'storage-'+fingerprint(id)+'.notice');
async function storageAlert(dir,id,name,deliver,end,reason){
  const marker=outageFile(dir,id);
  let claimed=false;
  try{fs.writeFileSync(marker,'1',{flag:'wx'});claimed=true;}
  catch(e){
    // Without writable storage, limit fallback output to session startup.
    if(e.code==='EEXIST'||name!=='SessionStart')return;
  }
  try{
    const issue=reason==='lock-timeout'?'Database busy':reason==='budget-exhausted'?
      'Hook deadline reached':'Storage unavailable';
    await outputWithinBudget(deliver,{hookSpecificOutput:{hookEventName:name,
      additionalContext:'[FUEL GUARD] '+issue+'. Verify the shared ledger before spending.'}},end);
  }catch{if(claimed)try{fs.unlinkSync(marker);}catch{}}
}

export async function observe(event,{dir=process.env.PLUGIN_DATA,read=snapshot,
  now=Date.now,budget=2200,deliver,initialize=false,active,measure}={}){
  const start=performance.now(),end=start+budget;
  if(!events.includes(event?.hook_event_name))return;
  if(!dir||!path.isAbsolute(dir)){
    hookIdentity(event);
    if(deliver&&event.hook_event_name==='SessionStart')
      await outputWithinBudget(deliver,{hookSpecificOutput:{hookEventName:'SessionStart',
        additionalContext:'[FUEL GUARD] Plugin data path missing. Check the installation.'}},end);
    throw Error('Plugin data unavailable');
  }
  const stats={step:'entry',busyRetries:0,writerWaitMs:0,refreshWaitMs:0,commitMs:0};
  const sampleTiming=()=>({...stats,hookMs:performance.now()-start,remainingMs:remaining(end)});
  let db,token,identity,pendingMetric,uncommittedMiss,attempted=false,phase='storage';
  try{
    phase='identity';
    identity=hookIdentity(event);
    const {id,sessionId}=identity;
    // Windows cold bursts serialize ICU startup if the first attempt
    // takes the writer immediately. Warm up before contention there.
    if(process.platform==='win32')localDay(now());
    const recipient=fingerprint(id);
    phase='storage';
    fs.mkdirSync(dir,{recursive:true});
    db=new DatabaseSync(database(dir));
    const writerEnd=deliver&&budget>=1000?end-45:end;
    let saved,record,guard,saveRecipient,t,cacheAt,prepared;
    // Across processes the wall clock may step back by a timer tick.
    // Re-read it once within budget. Never accept a future sample or move
    // a reset, local-day boundary or deadline to make a cache hit.
    // The invalidation marker is separate from the successful sample's
    // timestamp. Older caches could stamp it after a reset or midnight.
    for(let pass=0;;pass++){
      prepared=await enter(db,writerEnd,dir,stats);
      ({saved,record,guard}=loadCache(db,dir,now,prepared));
      t=now();
      cacheAt=record.at&&(record.failed?record.at:guard.state.lastSample);
      const behind=cacheAt-t;
      if(pass||!(behind>0&&behind<=16&&remaining(end)>80))break;
      db.exec('ROLLBACK');
      await new Promise(resolve=>setTimeout(resolve,behind));
    }
    // A tentative observation can hide the accepted weekly window.
    // Re-sample at the accepted deadline even during provisional tracking.
    const expired=Object.values(guard.state.windows).some(w=>monitored(w).available&&w.resetsAt&&
      cacheAt<w.resetsAt*1000&&t>=w.resetsAt*1000);
    // A rejected timestamp stops being a reason to suppress fresh reads
    // once the clock advances beyond the last accepted observation.
    const recoveredClock=record.failed&&record.readerError==='clock-regression'&&t>guard.state.lastSample;
    const cached=!expired&&!recoveredClock&&cacheAt>0&&t>=cacheAt&&t-cacheAt<15000&&
      localDay(t)===localDay(cacheAt)&&!!record.plan;
    if(!cached){
      const {lastSample,account}=guard.state;
      token=reserve(db,stats);
      stats.step='read';
      const timing=startTiming(dir,t)??{};
      let attemptedRead=false,raw,observed,readError;
      const refreshStart=performance.now();
      try{
        // Leave part of the existing budget to publish a timeout and recover
        // the writer. Never wait on the provider in a SQLite transaction.
        raw=await refresh((signal,clock)=>{
          attemptedRead=true;
          return read(signal,clock);
        },end-65,timing);
        observed=now();
      }catch(e){readError=e||Error('quota-read');}
      const elapsedMs=performance.now()-refreshStart;
      if(!attemptedRead)throw Error('budget-exhausted');
      pendingMetric={elapsedMs,timing};
      stats.step='publish';
      await acquire(db,end,dir,stats);
      const owned=occupied(db.prepare('SELECT expires FROM refresh WHERE id=1 AND owner=?').get(token));
      if(!owned)throw Error('refresh-superseded');
      // Policy changes and recovery may have committed during the RPC.
      // Merge only into the latest ledger and re-evaluate its thresholds.
      ({saved,record,guard}=loadCache(db,dir,now,prepared));
      if(guard.state.lastSample!==lastSample||guard.state.account!==account)
        throw Error('refresh-superseded');
      saveRecipient=sessionStore(db,guard.state,id,saved?.migrate);
      try{
        if(readError)throw readError;
        if(observed<=guard.state.lastSample)throw Error('clock-regression');
        guard.update(raw,observed);
        record.bucketObserved=explicitCodexBucket(raw);
        record.accountObserved=typeof raw.accountId==='string'&&!!raw.accountId.trim();
        record.plan=detectPlan(raw);
        record.failed=false;
        delete record.readerError;
      }catch(e){
        const anchor=guard.state.windows['codex:10080'];
        if(anchor)delete anchor.refill;
        delete record.runway;
        record.failed=true;
        record.readerError=e.code==='CODEX_NOT_FOUND'?'codex-not-found':
          ['quota-timeout','clock-regression'].includes(e.message)?e.message:'quota-read';
        failure(dir,record.readerError,start);
      }
      record.at=record.failed?now():guard.state.lastSample;
      record.timeoutStreak=record.failed&&record.readerError==='quota-timeout'?
        (record.timeoutStreak??0)+1:0;
      record.plan??={type:'unknown',family:'unknown',weeklyOnly:false};
      const reason=record.failed?record.readerError:
        !covered(record,guard.state,record.at)?'coverage':null;
      const recorded=recordMetric(dir,record.at,{reason,...pendingMetric,hook:sampleTiming()});
      pendingMetric=undefined;
      if(!recorded){
        uncommittedMiss=record.at;
        record.metricsMissed=(record.metricsMissed??0)+1;
        const date=localDay(record.at);
        const rows=record.missedByBuild??=[];
        const row=rows.find(x=>x.version===metricsVersion&&x.date===date);
        if(row)row.count++;
        else rows.push({version:metricsVersion,date,count:1});
        record.missedByBuild=rows.slice(-90);
      }
      db.prepare('DELETE FROM recipients WHERE seen < ?').run(t-30*86400000);
      guard.prune(t);
      if(record.receiptSweep!==localDay(t)&&remaining(end)>100){
        record.receiptSweep=localDay(t);
        try{pruneReceipts(dir,t,performance.now()+25);}catch{/* Best effort only. */}
      }
    }
    const readPolicy=guard.config;
    saveRecipient??=sessionStore(db,guard.state,id,saved?.migrate);
    let state=guard.state;
    const name=event.hook_event_name;
    record.counts[name]=(record.counts[name]??0)+1;
    const advice=[],thresholds=[];
    phase='identity';
    let session=guard.attach(id,'plugin','hook',null,now(),sessionId);
    phase='storage';
    const put=db.prepare('INSERT OR REPLACE INTO cache VALUES(1,?)');
    let flushReceipt=false;
    const priorDay=record.day,priorSeen=priorDay?.seen;
    if(!record.failed){
      const first=!record.day;
      track(record,state,now(),name!=='SessionStart',cached?undefined:state.lastSample);
      // The CLI never enables initialization. A new profile and total
      // data loss are indistinguishable until the ledger is reconciled.
      if(first&&record.day&&!initialize){
        record.day.settings=settings(null);
        record.day.unverified=true;
      }

      if(!cached)recordReading(record,state);
    }
    // Commit the observed request or consumed answer with the current ledger
    // before any output. A broken acknowledgement cannot resurrect a choice.
    let choice;
    if(deliver&&active&&!path.relative(active.data,dir)){
      record.state=state;
      choice=nativeEvent(record,active,event,session,now());
      if(choice==='verified')advice.push('[FUEL GUARD] Native choice check received. No setting changed.');
      if(choice==='applied')advice.push('[FUEL GUARD] Temporary change applied. Verify with Fuel Status.');
      if(choice==='rejected')advice.push('[FUEL GUARD] Native choice rejected. Check Fuel Status. No automatic retry.');
    }
    // Normal threshold receipts and ordinary settings still depend on output.
    if(deliver&&(choice||!cached||record.day!==priorDay||record.day?.seen!==priorSeen)){
      // A failed delivery can retry from cache. Carry the backup obligation
      // on this recipient until its output transaction actually commits.
      if(!record.failed)session.pendingReceiptBackup=true;
      saveRecipient();
      record.state=state;
      if(record.day)checkpointDay(dir,record,row=>put.run(JSON.stringify(row)),{end});
      else put.run(JSON.stringify(record));
      // Start the short receipt guard after migration and recovery work.
      // It never extends the reader lease. A crash after this publication
      // can delay peers by at most another 100 ms.
      if(token)db.prepare('UPDATE refresh SET expires=min(expires,?) WHERE id=1 AND owner=?')
        .run(Date.now()+100,token);
      commit(db,stats);
      uncommittedMiss=undefined;
      stats.step='receipt';

      // Another hook may have advanced the account, policy or recipient
      // between transactions. Recompute advice under the new writer lock.
      await acquire(db,end,dir,stats);
      record=JSON.parse(db.prepare('SELECT body FROM cache WHERE id=1').get().body);
      restoreDay(dir,record);
      guard=new Guard(record.state,settings(record.day));
      state=guard.state;
      saveRecipient=sessionStore(db,state,id);
      phase='identity';
      session=guard.attach(id,'plugin','hook',null,now(),sessionId);
      phase='storage';
    }
    const trace=session.trace??={maxHookGapMs:0};
    if(deliver&&active&&name==='UserPromptSubmit'&&!path.relative(active.data,dir)){
      record.state=state;
      const applied=confirmPolicy(record,active,event,now(),trace);
      if(applied==='retired')advice.push('[FUEL GUARD] No permission changed. Old codes expired. Use Fuel Override for a native choice on phone or desktop, or request desktop approval.');
      if(applied==='armed')advice.push('[FUEL GUARD] Test armed for the next main-chat tool result.');
      if(applied===true)advice.push('[FUEL GUARD] Policy confirmation accepted. Verify saved values with status --profile --read-only.');
      if(applied===false)advice.push('[FUEL GUARD] Confirmation rejected. Check fresh status and generate a new preview.');
    }
    if(!record.failed){
      // An edit can invalidate the cache between commits or in confirmPolicy.
      // Defer only affected crossings. A credit edit must not suppress an
      // urgent weekly warning, and recovery still requires a fresh sample.
      const edited=record.at?null:settings(record.day);
      const pending=guard.pending(id,now(),!deliver).filter(({key})=>{
        if(!edited)return true;
        if(record.recovered)return false;
        const minutes=state.windows[key]?.minutes;
        return minutes?thresholdsFor(readPolicy,minutes).join()===thresholdsFor(edited,minutes).join():
          readPolicy.creditStep===edited.creditStep;
      });
      if(deliver&&active&&!path.relative(active.data,dir)&&event.agent_id==null&&event.agent_type==null&&
         (event.thread_id==null||event.thread_id===id)){
        record.state=state;
        const request=resetNotice(record,id,now());
        if(request)advice.push(request);
      }
      const budgetNotice=dailyWarning(record,state,now(),id,!deliver);
      if(deliver&&session.pendingReceiptBackup){
        flushReceipt=!!budgetNotice;
        delete session.pendingReceiptBackup;
      }
      for(const item of budgetNotice?[...pending,budgetNotice]:pending){
        const {key,threshold}=item;
        const text=quotaAdvice(item,state,record.plan);
        advice.push(text);
        const window=monitored(state.windows[key]);
        thresholds.push({key,threshold,...(window?{belowBy:Math.max(0,threshold-window.remaining)}:{})});
        record.history.push({recipient,at:now(),event:name,key,threshold,text,plan:record.plan.type});
      }
      if(deliver&&record.day?.forecastMode==='alerts'&&record.runway){
        const view=project(record,state,now(),id);
        const notice=forecastNotice(view,session.forecastReceipts??={},record.runway,state.lastSample);
        if(notice){
          const {key,threshold,text}=notice;
          if(pending.length||budgetNotice)advice[advice.length-1]+=' '+text;
          else advice.push('[FUEL GUARD] '+text+' Consider a checkpoint. Existing authorizations apply.');
          thresholds.push({key,threshold});
          record.history.push({recipient,at:now(),event:name,key,threshold,text,plan:record.plan.type});
        }
      }
      record.history=record.history.slice(-64);
      guard.acknowledge(id,pending,!deliver);
    }
    const marker=outageFile(dir,id);
    const storageDown=deliver&&fs.existsSync(marker);
    // A cache hit is not a second timeout. Do not clear an earlier outage
    // until a genuine successful reading. Missing coverage fails visibly.
    const quietTimeout=record.failed&&record.timeoutStreak===1&&
      record.readerError==='quota-timeout'&&covered(record,state,now())&&!storageDown;
    if(deliver&&!quietTimeout){
      const issue=monitoring(record,state,now(),name);
      if(!issue&&daily(record,state,now()).status==='unconfigured'&&!session.policyNotice){
        advice.push('[FUEL GUARD] Daily limit unconfigured. Verify the shared ledger, then set a limit or confirm off.');
        session.policyNotice=true;
      }
      if(issue&&(!session.monitoringDown||issue===ledgerIssue&&session.monitoringDown!==issue)&&!storageDown)
        advice.push('[FUEL GUARD] '+issue+'. Verify spending before continuing.');
      else if(!issue&&(session.monitoringDown||storageDown))
        advice.push('[FUEL GUARD] Monitoring restored.');
      else if(!issue&&record.recovered)
        advice.push('[FUEL GUARD] Daily accounting recovered from backup. Verify the shared ledger.');
      session.monitoringDown=issue;
      if(!issue)delete record.recovered;
    }
    // Committed only if the output callback succeeds. A pipe write is
    // evidence of output, never of model receipt or action.

    if(deliver&&active&&!path.relative(active.data,dir)){
      const {id:source,version}=active;
      if(trace.hookRuns?.id!==source||trace.hookRuns?.version!==version)
        trace.hookRuns={id:source,version};
      const test=trace.test;
      if(test&&test.source===source&&test.version===version&&!test.output&&name==='PostToolUse'&&
         event.agent_id==null&&(event.thread_id==null||event.thread_id===event.session_id)&&
         t>=test.at&&t-test.at<300000){
        // Claim before output so a failed SQLite commit cannot replay the test.
        const nonce=createHash('sha256').update(JSON.stringify([id,test.at,source,version])).digest('hex').slice(0,32);
        try{
          const message=crossing(dir,id,nonce,t,undefined,test.scenario==='gap');
          if(message)advice.push(message.hookSpecificOutput.additionalContext);
          test.output=message?'written':'uncertain';
        }catch{test.output='uncertain';}
      }
      const eventKey=name[0].toLowerCase()+name.slice(1);
      trace.hookRuns[eventKey]=Math.max(trace.hookRuns[eventKey]??0,t);
    }
    if(trace.at<=t)trace.maxHookGapMs=Math.max(trace.maxHookGapMs,t-trace.at);
    trace.at=Math.max(trace.at??0,t);
    if(deliver&&thresholds.length){
      trace.lastWarning={at:t,thresholds,output:'written',receipt:'unverified',
        sampleGapMs:trace.sample<=state.lastSample?state.lastSample-trace.sample:null};
    }
    if(!record.failed)trace.sample=state.lastSample;
    saveRecipient();
    record.last={at:now(),event:name,recipient,cached,mode:deliver?'advisories':'shadow',elapsedMs:Math.round(performance.now()-start)};
    put.run(JSON.stringify({...record,state}));
    if(token)db.prepare('DELETE FROM refresh WHERE id=1 AND owner=?').run(token);
    // Stage the database write before output. Failed output still rolls back.
    if(deliver&&advice.length){
      attempted=true;
      stats.step='output';
      phase='output';
      await outputWithinBudget(deliver,{hookSpecificOutput:{
        hookEventName:name,additionalContext:advice.join('\n')}},end);
      phase='storage';
    }
    stats.step='commit';
    const prior=record.recoveryDigest;
    // Include the successful daily receipt in the newly written recovery copy.
    checkpointDay(dir,record,undefined,{flushReceipt,end});
    if(prior!==record.recoveryDigest)put.run(JSON.stringify({...record,state}));
    commit(db,stats);
    uncommittedMiss=undefined;
    notifyWriter(dir,stats,token);
    // A durable receipt is final, even if a blocking flush ran over budget.
    // Count the overrun separately without retrying or refunding the output.
    if(performance.now()>end)recordMetric(dir,now(),{
      reason:attempted?'post-output-overrun':'commit-overrun',hook:sampleTiming()});
    if(storageDown)try{fs.unlinkSync(marker);}catch{}
    return {unavailable:record.failed,advice};
  }catch(e){
    if(token)abandon(db,token);
    const reason=phase==='storage'&&['lock-timeout','budget-exhausted','refresh-wait','refresh-superseded'].includes(e.message)?e.message:phase;
    if(reason!=='refresh-superseded')failure(dir,reason,start);
    db?.close();db=null;
    if(reason!=='identity'){
      const at=now();
      const recorded=recordMetric(dir,at,{reason,...pendingMetric,hook:sampleTiming()});
      if(pendingMetric&&!recorded)markRefreshGap(dir,at);
    }
    if(uncommittedMiss!==undefined)markRefreshGap(dir,uncommittedMiss);
    if(phase==='storage'&&reason!=='refresh-superseded'&&reason!=='refresh-wait'&&identity&&deliver&&!attempted&&remaining(end)>0)
      await storageAlert(dir,identity.id,event.hook_event_name,deliver,end,reason);
    throw e;
  }finally{
    db?.close();
    // In-process test harness only. Hook payloads cannot request timing output.
    if(measure)Object.assign(measure,sampleTiming());
  }
}

// Reuse the existing policy transaction. Preview and export use a stable private
// copy so even SQLite WAL sidecars are never created in the source directory.
function dayRecord(db,dir){
  const row=db.prepare('SELECT body FROM cache WHERE id=1').get();
  if(!row)throw Error('A fresh weekly reading with reset time is required.');
  const record=JSON.parse(row.body);
  restoreDay(dir,record);
  return record;
}

function writeDay(dir,update){
  const setup='A fresh weekly reading with reset time is required. Run a prompt or tool with trusted hooks first.';
  if(!fs.existsSync(database(dir)))throw Error(setup);
  const db=new DatabaseSync(database(dir));
  try{
    db.exec('PRAGMA busy_timeout=2000; BEGIN IMMEDIATE');
    if(!db.prepare("SELECT 1 FROM sqlite_schema WHERE type='table' AND name='cache'").get())throw Error(setup);
    const record=dayRecord(db,dir);
    const result=update(record);
    checkpointDay(dir,record,staged=>{
      const saved=db.prepare('UPDATE cache SET body=? WHERE id=1').run(JSON.stringify(staged));
      if(saved.changes!==1)throw Error('Policy write failed');
    });
    db.exec('COMMIT');
    return result;
  }finally{db.close();}
}

export function changeAllowance(dir,options,now=Date.now()){
  // Legacy source fixtures seed grants without an installed profile.
  if(metricsVersion!=='development'&&!['configure','reconcile'].includes(options.operation))
    throw Error('Temporary permissions require desktop approval.');
  return writeDay(dir,record=>applyPolicy(record,options,now));
}

// A dialog can be slow. Never hold the writer lock while waiting for it.
export async function requestPolicy(active,id,kind,body,now=Date.now){
  const {askDesktop,approvalText}=await import('./approval.mjs');
  const at=now();
  if(!['waiver','override','limit','reconcile'].includes(kind))throw Error('Unsupported policy request');
  const report=doctor(active.data,at,id,{proposal:{active,kind,body}});
  const p=report.preview;
  if(!p||report.recovery!=='backed-up')
    throw Error(report.previewError??'Check active profile, fresh readings and recovery first.');
  if(!askDesktop(approvalText(active,id,p)))throw Error('Cancelled or desktop unavailable. No approval. Check status. A phone reply cannot approve.');
  return writeDay(active.data,record=>commitDecision(record,active,id,kind,body,at,now(),p));
}

export async function deviceHandoff(active,command,code,confirmation,{read=snapshot,now=Date.now}={}){
  const {HandoffError,decodeHandoff,freshEvidence,exportHandoff,previewHandoff,applyHandoff}=await import('./handoff.mjs');
  if(!active?.id||!active.version||!path.isAbsolute(active.data)||
     !['handoff-export','handoff-preview','handoff-apply'].includes(command))
    throw new HandoffError('Select the installed profile and a supported handoff operation.');
  if(command!=='handoff-export')decodeHandoff(code,now());
  if(command==='handoff-apply'&&!confirmation)throw new HandoffError('Review and confirm the preview first.');
  let raw;
  try{raw=await refresh(read,performance.now()+2200);}
  catch{throw new HandoffError('Current Codex quota unavailable. Verify sign-in and the CLI.');}
  const fresh=freshEvidence(raw,now());
  const perform=record=>{
    if(!record.recoveryDigest||record.recovered)
      throw new HandoffError('Verify recovery and run a normal hook before transfer.');
    if(command==='handoff-export')return exportHandoff(record,fresh,now());
    if(command==='handoff-preview')return previewHandoff(record,active,fresh,code,now());
    return applyHandoff(record,active,fresh,code,confirmation,now());
  };
  try{
    if(command==='handoff-apply')return writeDay(active.data,perform);
    return readSnapshot(active.data,tmp=>{
      const db=new DatabaseSync(database(tmp),{readOnly:true});
      try{return perform(dayRecord(db,tmp));}finally{db.close();}
    });
  }catch(e){
    if(e instanceof HandoffError)throw e;
    throw new HandoffError('Cannot verify storage or commit. Preserve both files and check status before retrying.');
  }
}

async function transferCommand(active,command,args){
  const {HandoffError,readCode}=await import('./handoff.mjs');
  try{
    if(!active||!(command==='handoff-apply'?args.length===1&&args[0].startsWith('--confirm='):args.length===0))
      throw new HandoffError('Use the installed --profile. Only handoff-apply requires --confirm=VALUE.');
    if(command==='handoff-export')console.error('Sensitive handoff. Keep private and out of chat.');
    const code=command==='handoff-export'?undefined:await readCode(process.stdin,()=>
      console.error('Paste the private FG1 line and press Enter. Input hidden. Ctrl+C cancels.'));
    const result=await deviceHandoff(active,command,code,args[0]?.slice(10));
    console.log(typeof result==='string'?result:JSON.stringify(result,null,2));
  }catch(e){
    console.error(e instanceof HandoffError?e.message:'Transfer unavailable. Check status privately.');
    process.exitCode=1;
  }
}

// Windows access checks can miss ACL denials. Only probe an existing, unused
// directory on an explicit CLI invocation. Never remove a file we did not create.
function checkEmptyStorage(dir,result,probe){
  if(!probe)return {...result,storageCheck:'unverified'};
  const file=path.join(dir,'.fuel-guard-check-'+randomBytes(16).toString('hex'));
  const fd=fs.openSync(file,'wx',0o600);
  try{fs.closeSync(fd);}
  finally{
    try{fs.unlinkSync(file);}catch{throw Object.assign(Error('Temporary file cleanup failed'),{code:'PROBE_CLEANUP'});}
  }
  return {...result,storageCheck:'writable'};
}

export function doctor(dir,now=Date.now(),id=process.env.CODEX_THREAD_ID,options={}){
  const report=accountReport(dir,now,id,options);
  if(dir&&path.isAbsolute(dir)){
    report.reliability={missedRefreshWrites:report.metricsMissed??0,missedByBuild:report.missedByBuild??[],
      ...reliability(dir,now,options.details,report.missedByBuild)};
    // An older counter without build/day detail cannot establish complete coverage.
    if(!report.missedByBuild&&report.metricsMissed>0&&report.reliability.days){
      report.reliability.status='incomplete';
      report.reliability.missedRefreshWrites+=report.metricsMissed;
    }
    delete report.metricsMissed;delete report.missedByBuild;
  }
  return report;
}
function accountReport(dir,now,id,options){
  let direct=readReport(dir,now,id,options);
  // Recovery JSON is atomically replaced just before the SQLite commit.
  // Reopen once if a writer crossed our snapshot or briefly locked it.
  // A persistent mismatch or lock still withholds the balance.
  if(direct.recovery==='conflict'||direct.reason==='busy')direct=readReport(dir,now,id,options);
  if(direct.reason!=='access-or-open-denied'||!fs.existsSync(database(dir)))return direct;
  try{
    const report=readSnapshot(dir,tmp=>readReport(tmp,now,id,{...options,probe:false}));
    return {...report,readMode:'verified-copy'};
  }catch{return direct;}
}

function readReport(dir,now,id,{probe=false,proposal}={}){
  const result={mode:'shadow',health:'unobserved',lastFailure:null};
  if(!dir||!path.isAbsolute(dir))return {...result,health:'missing-data-path'};
  let db;
  try{
    const info=fs.statSync(dir,{throwIfNoEntry:false});
    if(info&&!info.isDirectory())return {...result,health:'storage-unavailable',reason:'invalid-data-path'};
    if(fs.existsSync(failureFile(dir)))result.lastFailure=JSON.parse(fs.readFileSync(failureFile(dir),'utf8'));
    if(!fs.existsSync(database(dir))){
      if(fs.existsSync(path.join(dir,'daily-recovery.json')))
        return {...result,health:'unavailable',recovery:'awaiting-hook',daily:{status:'unknown',left:null}};
      if(result.lastFailure)return {...result,health:'unavailable'};
      return info?checkEmptyStorage(dir,result,probe):{...result,storageCheck:'unverified'};
    }
    db=new DatabaseSync(database(dir),{readOnly:true});
    // Pin cache, recipient counts and trace to one WAL snapshot until close.
    db.exec('BEGIN');
    const cached=db.prepare('SELECT body FROM cache WHERE id=1').get();
    if(!cached){
      // The first reservation creates the table before publishing any quota.
      // Never describe that interval as corruption or assume a fresh budget.
      if(fs.existsSync(path.join(dir,'daily-recovery.json')))
        return {...result,health:'unavailable',recovery:'awaiting-hook',daily:{status:'unknown',left:null}};
      if(db.prepare("SELECT 1 FROM sqlite_schema WHERE name='refresh'").get()&&
         occupied(db.prepare('SELECT expires FROM refresh WHERE id=1').get()))
        return {...result,reason:'refresh-pending'};
      return {...result,health:'unavailable',reason:'missing-reading'};
    }
    const record=JSON.parse(cached.body);
    const {state,last,counts,history,failed,plan}=record;
    try{
      const hadDay=!!record.day;
      restoreDay(dir,record);
      if(!hadDay&&record.day)
        return {...result,health:'unavailable',recovery:'awaiting-hook',daily:{status:'unknown',left:null}};
      result.recovery=record.recoveryDigest?'backed-up':'pending';
    }catch{
      return {...result,health:'degraded',recovery:'conflict',daily:{status:'unknown',left:null}};
    }
    const fresh=x=>x.available&&x.seenAt<=now&&now-x.seenAt<=90000;
    const windows=Object.values(state.windows).map(monitored).filter(w=>fresh(w)&&(!w.resetsAt||now<w.resetsAt*1000));
    const credits=Object.values(state.credits).filter(fresh);
    const coverageOf=x=>failed||!x?.available?'unavailable':
      !fresh(x)?'stale':x.resetsAt&&now>=x.resetsAt*1000?'expired':'fresh';
    const coverage={fiveHour:plan?.weeklyOnly&&!failed&&fresh({available:true,seenAt:state.lastSample})?'not-applicable':coverageOf(state.windows['codex:300']),
      weekly:coverageOf(monitored(state.windows['codex:10080'])),credits:coverageOf(state.credits.codex)};
    // No verified hook field for Astra Persistent Mode in the qualified build.
    // Goal status, thread lifetime and reasoning effort are not substitutes.
    const recipients=db.prepare("SELECT 1 FROM sqlite_schema WHERE name='recipients'").get();
    const file=database(dir);
    result.storage={
      databaseBytes:fs.statSync(file).size,
      walBytes:fs.statSync(file+'-wal',{throwIfNoEntry:false})?.size??0,
      retainedSessions:recipients?db.prepare('SELECT count(*) AS n FROM recipients').get().n:
        Object.keys(state.sessions??{}).length
    };
    const trace=id&&recipients&&
      db.prepare('SELECT body FROM recipients WHERE id=?').get(id);
    const recipient=trace?JSON.parse(trace.body):null;
    const seen=recipient?.trace;
    const choice=nativeStatus(recipient?.nativeChoice,now);
    result.observation={...seen,...(choice?{nativeChoice:choice}:{}),runtimeMode:'unknown',
      status:!seen?'unobserved':seen.at>now||now-seen.at>90000?'stale':'fresh'};
    if(proposal){
      try{result.preview=proposal.kind==='popup'?nativePreview(record,proposal.active,id,proposal.body,now):
        preview(record,proposal.active,id,proposal.body,now,now,proposal.kind,seen?.test?.at);}
      catch(e){result.previewError=e.message;}
    }
    const test=seen?.test;
    result.deliveryTest={...(test?.scenario==='gap'?{scenario:'gap'}:{}),output:!test?'none':test.output??(now<test.at||now-test.at>=300000?'expired':'armed'),
      receipt:'unverified'};
    const allowance=daily(record,state,now,id);
    if(record.day?.forecastMode)result.forecast=project(record,state,now,id,allowance);
    const weeklyReset=state.windows['codex:10080'];
    if(!failed&&weeklyReset?.resetBlock)allowance.resetCheck=weeklyReset.resetBlock;
    else if(!failed&&weeklyReset?.refill)allowance.resetCheck='awaiting-confirmation';
    if(record.day?.earlyReset&&record.day.date===allowance.date)allowance.earlyReset=record.day.earlyReset;
    if(record.day?.date===allowance.date){
      const day=record.day,h=day.handoff;
      const uncertain=day.unverified||day.identityGap!==false||!Array.isArray(day.closed)||
        !record.accountObserved||!record.bucketObserved||day.accountConflict||allowance.left===null||
        (h&&h.baseLimit!==settings(day).dailyLimit);
      allowance.accounting={scope:uncertain?'provisional':h?'reconciled-snapshot':'device-local',
        lastReconciledAt:h?.appliedAt??null,sourceObservedAt:h?.sourceAt??null,
        additionalUsed:h&&allowance.left!==null?Math.max(0,allowance.used-h.used):null};
      allowance.policyRevision=record.day.policyRevision??0;
      for(const scope of ['thread','shared']){
        const row=record.day.overrides?.findLast?.(o=>o.scope===scope&&(scope==='shared'||o.issuer===id));
        allowance[scope+'Grant']??=row?.limit??null;
      }
    }
    const health=failed?'unavailable':now-state.lastSample>90000?'stale':
      ['unknown','unconfigured','uninitialized','provisional'].includes(allowance.status)||(record.day&&!record.recoveryDigest)?'degraded':
      !last||result.lastFailure?.at>last.at?'degraded':
      coverage.weekly==='fresh'&&['fresh','not-applicable'].includes(coverage.fiveHour)?'healthy':'degraded';
    return {...result,metricsMissed:record.metricsMissed,missedByBuild:record.missedByBuild?.filter(x=>x.date>=new Date(Date.parse(localDay(now))-29*86400000).toISOString().slice(0,10)),reason:record.readerError,settings:settings(record.day),mode:last?.mode??'unknown',health,plan,daily:allowance,coverage,last,counts,history,sample:state.lastSample,
      windows:failed?[]:windows.map(({minutes,remaining,bucket,resetsAt})=>({minutes,remaining,bucket,resetsAt})),
      credits:failed?[]:credits.map(({balance,bucket})=>({balance,bucket}))};
  }catch(e){return {...result,health:'storage-unavailable',reason:storageReason(e)};}
  finally{db?.close();}
}

if(isMain(process.argv[1])){
  let active;
  const byProfile=process.argv[3]==='--profile';
  if(byProfile||process.argv.includes('--hooks')){
    try{active=installation(process.argv[1]);}
    catch{
      if(process.argv[3]==='--profile'){
        console.error('Cannot verify this Fuel Guard installation. Check CODEX_HOME, the installed entry and PLUGIN_DATA. No profile selected.');
        process.exit(1);
      }
    }
    if(process.argv[3]==='--profile')process.argv[3]=active.data;
  }
  const command=process.argv[2];
  if(command==='diagnostics'){
    if(!byProfile||!active||process.argv.length!==5||!fs.existsSync(database(active.data)))throw Error('Use diagnostics --profile on or off');
    console.log(JSON.stringify(setDiagnostics(active.data,process.argv[4])));
  }else if(command==='check-cli'){
    // No profile access, registration, child process or quota request.
    try{
      if(process.argv.length!==3)throw Error();
      console.log(JSON.stringify({node:process.version,arch:process.arch,executable:discoverCodex()}));
    }catch{
      console.error('Run check-cli without arguments. Verify the desktop bundle or installed CLI is executable.');
      process.exitCode=1;
    }
  }else if(['handoff-export','handoff-preview','handoff-apply'].includes(command)){
    await transferCommand(byProfile?active:null,command,process.argv.slice(4));
  }else if(['request-waiver','request-override','request-limit','request-reconcile'].includes(command)){
    if(!byProfile||!active||(['request-limit','request-reconcile'].includes(command)?process.argv.length!==5:
      process.argv.length<6||process.argv.length>8))
      throw Error('Use the installed --profile command with only the requested values.');
    try{
      const saved=await requestPolicy(active,process.env.CODEX_THREAD_ID,command.slice(8),process.argv.slice(4).join(' '));
      console.log(JSON.stringify(saved));
    }catch(e){
      console.error(e.code?'Cannot verify or save local decision. Check status before retrying.':e.message);
      process.exitCode=1;
    }
  }else if(['preview','preview-popup','preview-override','preview-waiver','preview-test'].includes(command)){
    if(!active||!byProfile){
      console.error('Use preview --profile with the installed plugin.');
      process.exit(1);
    }
    const report=doctor(active.data,Date.now(),process.env.CODEX_THREAD_ID,
      {proposal:{active,kind:command.split('-')[1],body:process.argv.slice(4).join(' ')}});
    if(!report.preview){
      console.error(report.previewError??'Cannot preview. Check current account, work day and storage.');
      process.exit(1);
    }
    // A preview is safe to show remotely. The internal change detector
    // stays local so it cannot be mistaken for a copyable approval code.
    const {binding,...preview}=report.preview;
    if(preview.approval==='desktop-only')
      preview.nextStep='Review the Fuel Guard dialog on the host desktop. A phone reply cannot approve.';
    console.log(JSON.stringify(preview));
  }else if(process.argv[2]==='configure'){
    const [dir,date,flag,...args]=process.argv.slice(3);
    if(flag!=='--user-authorized')throw Error('Explicit --user-authorized required');
    let result;
    try{
      result=changeAllowance(dir,{operation:'configure',date,
        issuer:process.env.CODEX_THREAD_ID,authorized:true,changes:parseChanges(args)});
    }catch(e){
      console.error(e.code||e instanceof SyntaxError?'Configuration unavailable. Run fuel-doctor and preserve existing data.':e.message);
      process.exitCode=1;
    }
    if(result)console.log(JSON.stringify(result));
  }else if(process.argv[2]==='reconcile'){
    const [dir,date,baseline,used,reset,...tail]=process.argv.slice(3);
    const low=/^--low=\d+$/.test(tail[0])?Number(tail.shift().slice(6)):undefined;
    const [flag,...extra]=tail;
    if(![baseline,used,reset].every(n=>/^\d+$/.test(n))||extra.length||flag!=='--from-ledger')throw Error('Explicit --from-ledger required');
    console.log(JSON.stringify(changeAllowance(dir,{issuer:process.env.CODEX_THREAD_ID,date,
      operation:'reconcile',low,authorized:true,scope:'shared',baseline:Number(baseline),
      used:Number(used),reset:Number(reset)}),null,2));
  }else if(process.argv[2]==='override'){
    throw Error('Use request-override --profile with desktop approval.');
  }else if(process.argv[2]==='arm-test'){
    armTest(process.argv[3],process.env.CODEX_THREAD_ID);
  }else if(['doctor','status','setup','report'].includes(command)){
    const guided=command==='setup'||command==='report';
    if(guided&&!byProfile)throw Error('Use --profile with the installed plugin');
    const data=process.argv[3]||process.env.PLUGIN_DATA;
    const flags=process.argv.slice(4);
    const report=doctor(data?path.resolve(data):undefined,Date.now(),process.env.CODEX_THREAD_ID,
      {probe:!guided&&!flags.includes('--read-only'),details:command==='doctor'&&flags.includes('--details')});
    const result=command!=='doctor'?summary(report):report;
    const test=report.observation?.test;
    if(test&&active&&(test.source!==active.id||test.version!==active.version))
      result.deliveryTest={output:'none',receipt:'unverified'};
    const matched=active&&data&&path.isAbsolute(data)&&!path.relative(data,active.data);
    if(matched){
      result.installation={id:active.id,version:active.version};
      const binary=path.join(path.dirname(active.entry),'runtime',process.platform==='win32'?'node.exe':'node');
      result.runtime={source:path.relative(binary,process.execPath)?'external':'bundled',
        version:process.versions.node,platform:process.platform,arch:process.arch};
    }
    if(guided||flags.includes('--hooks')){
      result.hooks=await inspectHooks(matched?active:null,report.observation);
      if(matched){
        try{result.installation.otherCached=otherCopies(active);}
        catch{result.installation.otherCached=null;}
      }
    }
    if(command!=='report')result.nextAction=nextAction(result);
    console.log(JSON.stringify(command==='report'?shareReport(result):result,null,2));
  }else if(process.argv[2]&&process.argv[2]!=='--advisories'){
    throw Error('Unknown command. Use setup, status, doctor, report, preview, preview-popup, preview-override, preview-waiver, preview-test, configure, reconcile, request-override, request-limit, request-reconcile, request-waiver or arm-test.');
  }else{
    const start=performance.now();
    const dir=process.env.PLUGIN_DATA;
    const timeout=setTimeout(()=>process.stdin.destroy(Error('input-timeout')),remaining(2200)).unref();
    try{
      let input='';
      for await(const chunk of process.stdin.setEncoding('utf8')){
        input+=chunk;
        if(input.length>4194304)throw Error('oversize');
      }
      clearTimeout(timeout);
      const event=JSON.parse(input.replace(/^\uFEFF/,''));
      let deliver=process.argv[2]==='--advisories'?output=>new Promise((resolve,reject)=>
        process.stdout.write(JSON.stringify(output),err=>err?reject(err):resolve())):undefined;
      if(dir&&path.isAbsolute(dir)){
        const test=takeTest(event,dir);
        if(test){process.stdout.write(JSON.stringify(test));deliver=undefined;}
      }
      if(deliver){
        try{active=installation(process.argv[1]);}catch{/* No verified target. Keep monitoring. */}
      }
      await observe(event,{budget:remaining(2200),deliver,active}).catch(()=>{});
    }catch{
      if(dir&&path.isAbsolute(dir))failure(dir,'input',start);
    }finally{clearTimeout(timeout);}
  }
}
