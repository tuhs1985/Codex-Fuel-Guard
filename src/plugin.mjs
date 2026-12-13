import fs from 'node:fs';
import path from 'node:path';
import {createHash,randomBytes} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {setTimeout as wait} from 'node:timers/promises';
import {DatabaseSync} from 'node:sqlite';
import {Guard,hookIdentity} from './core.mjs';
import {AppServer} from './protocol.mjs';
import {discoverCodex} from './discovery.mjs';

const database=dir=>path.join(dir,'shadow.sqlite');
const failureFile=dir=>path.join(dir,'shadow-failure.json');
const fingerprint=id=>createHash('sha256').update(id).digest('hex').slice(0,16);
const events=['SessionStart','UserPromptSubmit','PostToolUse'];
const remaining=end=>Math.max(0,Math.floor(end-performance.now()));

// Only a fixed, explicitly armed simulation may produce model-visible output.
export function armTest(dir,id,at=Date.now()){
  hookIdentity({session_id:id});
  const file=path.join(dir,'delivery-test.json');
  const temp=file+'.'+process.pid;
  fs.writeFileSync(temp,JSON.stringify({target:fingerprint(id),at,nonce:randomBytes(16).toString('hex')}),{flag:'wx'});
  fs.renameSync(temp,file);
}

export function takeTest(event,dir,now=Date.now()){
  if(event.hook_event_name!=='PostToolUse'||event.agent_id!=null||
     (event.thread_id!=null&&event.thread_id!==event.session_id))return;
  const file=path.join(dir,'delivery-test.json');
  if(!fs.existsSync(file))return;
  const {target,at,nonce}=JSON.parse(fs.readFileSync(file,'utf8'));
  const {id}=hookIdentity(event);
  if(target!==fingerprint(id)||!Number.isSafeInteger(at)||now<at||now-at>=300000||
     typeof nonce!=='string'||!/^[a-f0-9]{32}$/.test(nonce))return;
  const sim=new Guard();
  sim.attach(id,'simulation');
  for(const usedPercent of [79,80]){
    sim.update({rateLimits:{limitId:'codex',primary:{usedPercent,windowDurationMins:300}}},now+usedPercent);
  }
  const [warning]=sim.pending(id,now+80);
  if(warning?.threshold!==20)return;
  const code=randomBytes(8).toString('hex');
  const receipt={target,issuedAt:now,digest:createHash('sha256').update(code).digest('hex')};
  // Concurrent hooks can see the same request. Only one may claim its nonce.
  const claim=path.join(dir,'delivery-'+nonce+'.claim');
  try{fs.writeFileSync(claim,JSON.stringify(receipt),{flag:'wx'});}
  catch(e){if(e.code==='EEXIST')return;throw e;}
  fs.writeFileSync(file,JSON.stringify(receipt));
  return {hookSpecificOutput:{hookEventName:'PostToolUse',
    additionalContext:'[FUEL GUARD PREVIEW] SYNTHETIC 5-hour allowance 21% to '+warning.threshold+'% remaining. Test only. Real quota unchanged. No action required. Delivery receipt '+code}};
}

function failure(dir,reason,start){
  try{
    fs.mkdirSync(dir,{recursive:true});
    const file=failureFile(dir),temp=file+'.'+process.pid;
    fs.writeFileSync(temp,JSON.stringify({reason,at:Date.now(),elapsedMs:Math.round(performance.now()-start)}));
    fs.renameSync(temp,file);
  }catch{/* No writable diagnostic location. Hook must still exit quietly. */}
}

export async function snapshot(signal){
  const local=path.join(process.env.USERPROFILE,'AppData','Local');
  const executable=discoverCodex({env:{LOCALAPPDATA:local,PATH:''}});
  const rpc=new AppServer({executable});
  const close=()=>rpc.close();
  signal.addEventListener('abort',close,{once:true});
  try{
    await rpc.connect();
    return await rpc.rpc('account/rateLimits/read');
  }finally{signal.removeEventListener('abort',close);close();}
}

async function refresh(read,end){
  const controller=new AbortController();
  let timer;
  try{
    const ms=Math.min(1700,remaining(end));
    if(ms<=0)throw Error('quota-timeout');
    return await Promise.race([
      new Promise((_,reject)=>{
        timer=setTimeout(()=>{reject(Error('quota-timeout'));controller.abort();},ms);
      }),
      read(controller.signal)
    ]);
  }finally{clearTimeout(timer);}
}

// SQLite never waits synchronously for another writer. Each retry consumes
// the same budget as the quota request, leaving time for commit and exit.
async function acquire(db,end){
  while(remaining(end)>0){
    try{db.exec('BEGIN IMMEDIATE');return;}
    catch(e){
      if(e.errcode!==5)throw e;
      await wait(Math.min(30,remaining(end)));
    }
  }
  throw Error('lock-timeout');
}

export async function observe(event,{dir=process.env.PLUGIN_DATA,read=snapshot,
  now=Date.now,budget=2200}={}){
  const start=performance.now(),end=start+budget;
  if(!events.includes(event?.hook_event_name))return;
  if(!dir||!path.isAbsolute(dir))throw Error('Plugin data unavailable');
  let db,phase='storage';
  try{
    fs.mkdirSync(dir,{recursive:true});
    phase='identity';
    const {id,sessionId}=hookIdentity(event);
    phase='storage';
    db=new DatabaseSync(database(dir));
    await acquire(db,end);
    db.exec('CREATE TABLE IF NOT EXISTS cache(id INTEGER PRIMARY KEY, body TEXT)');
    const saved=db.prepare('SELECT body FROM cache WHERE id=1').get();
    const record=saved?JSON.parse(saved.body):{history:[],counts:{}};
    const guard=new Guard(record.state);
    const t=now();
    const cached=!!record.at&&t>=record.at&&t-record.at<15000;
    if(!cached){
      try{
        const raw=await refresh(read,end);
        guard.update(raw,now());
        guard.prune();
        record.failed=false;
      }catch(e){
        record.failed=true;
        failure(dir,e.message==='quota-timeout'?'quota-timeout':'quota-read',start);
      }
      record.at=now();
    }
    const state=guard.state;
    const recipient=fingerprint(id);
    const name=event.hook_event_name;
    record.counts[name]=(record.counts[name]??0)+1;
    if(!record.failed){
      guard.attach(id,'plugin','hook',null,now(),sessionId);
      const pending=guard.pending(id,now());
      for(const {key,threshold} of pending){
        record.history.push({recipient,at:now(),event:name,key,threshold});
      }
      record.history=record.history.slice(-64);
      // Only the shadow simulation advances. No production state or stdout.
      guard.acknowledge(id,pending);
    }
    record.last={at:now(),event:name,recipient,cached,elapsedMs:Math.round(performance.now()-start)};
    db.prepare('INSERT OR REPLACE INTO cache VALUES(1,?)').run(JSON.stringify({...record,state}));
    db.exec('COMMIT');
    return {unavailable:record.failed};
  }catch(e){
    failure(dir,e.message==='lock-timeout'?'lock-timeout':phase,start);
    throw e;
  }finally{db?.close();}
}

export function doctor(dir,now=Date.now()){
  const result={mode:'shadow',health:'unobserved',lastFailure:null};
  if(!dir||!path.isAbsolute(dir))return {...result,health:'missing-data-path'};
  let db;
  try{
    if(fs.existsSync(failureFile(dir)))result.lastFailure=JSON.parse(fs.readFileSync(failureFile(dir),'utf8'));
    if(!fs.existsSync(database(dir)))return result.lastFailure?{...result,health:'unavailable'}:result;
    db=new DatabaseSync(database(dir),{readOnly:true});
    const {state,last,counts,history,failed}=JSON.parse(db.prepare('SELECT body FROM cache WHERE id=1').get().body);
    const fresh=x=>x.available&&x.seenAt<=now&&now-x.seenAt<=90000;
    const windows=Object.values(state.windows).filter(w=>fresh(w)&&(!w.resetsAt||now<w.resetsAt*1000));
    const credits=Object.values(state.credits).filter(fresh);
    const coverageOf=x=>failed||!x?.available?'unavailable':
      !fresh(x)?'stale':x.resetsAt&&now>=x.resetsAt*1000?'expired':'fresh';
    const coverage={fiveHour:coverageOf(state.windows['codex:300']),
      weekly:coverageOf(state.windows['codex:10080']),credits:coverageOf(state.credits.codex)};
    const health=failed?'unavailable':now-state.lastSample>90000?'stale':
      result.lastFailure?.at>last.at?'degraded':
      [300,10080].every(m=>windows.some(w=>w.bucket==='codex'&&w.minutes===m))?'healthy':'degraded';
    return {...result,health,coverage,last,counts,history,sample:state.lastSample,
      windows:failed?[]:windows.map(({minutes,remaining,bucket})=>({minutes,remaining,bucket})),
      credits:failed?[]:credits.map(({balance,bucket})=>({balance,bucket}))};
  }catch{return {...result,health:'storage-unavailable'};}
  finally{db?.close();}
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  if(process.argv[2]==='arm-test'){
    armTest(process.argv[3],process.env.CODEX_THREAD_ID);
  }else if(process.argv[2]==='doctor'){
    const data=process.argv[3]||process.env.PLUGIN_DATA;
    console.log(JSON.stringify(doctor(data?path.resolve(data):undefined),null,2));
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
      if(dir&&path.isAbsolute(dir)){
        const test=takeTest(event,dir);
        if(test)process.stdout.write(JSON.stringify(test));
      }
      await observe(event,{budget:remaining(2200)}).catch(()=>{});
    }catch{
      if(dir&&path.isAbsolute(dir))failure(dir,'input',start);
    }finally{clearTimeout(timeout);}
  }
}
