// Operator-only. Never shipped in the plugin or invoked from a hook.
// Keep evidence, confirmation and the paired rollback copy on this device.
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {backup,DatabaseSync} from 'node:sqlite';
import {setTimeout as delay} from 'node:timers/promises';
import {pathToFileURL} from 'node:url';
import {Guard} from '../src/core.mjs';
import {localDay,localZone,track,daily} from '../src/allowance.mjs';
import {freshEvidence,readCode} from '../src/handoff.mjs';
import {snapshot} from '../src/plugin.mjs';
import {checkpointDay,restoreDay} from '../src/recovery.mjs';
import {settings} from '../src/settings.mjs';
import {readSnapshot} from '../src/snapshot.mjs';

const weekly='codex:10080',database='shadow.sqlite',copy='daily-recovery.json';
const point=n=>Number.isInteger(n)&&n>=0&&n<=100;
const fields=(value,keys)=>value&&Object.keys(value).sort().join(',')===keys;
function check(ok){if(!ok)throw Error('Small refill could not be verified. Preserve both records and review the evidence.');}

function load(db,dir){
  const record=JSON.parse(db.prepare('SELECT body FROM cache WHERE id=1').get().body);
  restoreDay(dir,record);
  check(record.recoveryDigest&&!record.recovered&&!record.failed&&record.accountObserved===true&&record.bucketObserved===true);
  return record;
}

// Independent, chronological freshEvidence rows. A pair of live reads can
// corroborate today's account and epoch, but cannot establish yesterday's low.
function project(record,evidence,live,now){
  const {state:s,day:d}=record,w=s.windows[weekly],blocked=w?.smallRefill;
  const {timeZone,observations:rows}=evidence;
  const [a,b]=live,today=localDay(now);
  check(fields(evidence,'observations,timeZone')&&timeZone===localZone()&&timeZone===d.timeZone&&
    Array.isArray(rows)&&rows.length>=2&&rows.length<=10000&&rows.every(x=>fields(x,'account,at,remaining,reset')));
  check(d.account&&d.account===s.account&&!d.accountConflict&&d.identityGap===false&&
    !d.unverified&&!d.handoff&&!d.earlyReset&&!d.previousPeriod&&settings(d).dailyLimit!==null&&
    w?.available===false&&w.key===weekly&&!w.refill&&(w.remaining===98||w.remaining===99)&&d.low<=w.remaining&&
    d.seen===w.seenAt&&localDay(d.seen)===d.date&&d.reset===w.resetsAt&&d.reset>now/1000&&
    s.lastSample>d.seen&&s.lastSample<a.at&&(!blocked||(!blocked.conflict&&
      blocked.reset===b.reset&&blocked.at===s.lastSample&&point(blocked.low))));
  const [first,second]=rows;
  check(first.at>d.seen&&localDay(first.at)===d.date&&first.remaining===100&&second.remaining===100&&
    second.at-first.at>=15000&&second.at-first.at<=3600000&&
    b.reset>d.reset+60&&Math.abs(b.reset-first.at/1000-604800)<=60);
  let previous=d.seen;
  for(const x of [...rows,a,b]){
    check(x.account===d.account&&x.reset===b.reset&&point(x.remaining)&&
      Number.isSafeInteger(x.at)&&x.at>previous&&x.at<=now);
    previous=x.at;
  }
  check(localDay(a.at)===today&&localDay(b.at)===today&&b.at-a.at>=15000&&b.at-a.at<=60000&&now-b.at<10000);
  const priorUsed=d.carry+d.start-d.low;
  check(point(d.baseline)&&point(d.start)&&point(d.low)&&d.start>=d.low&&
    Number.isSafeInteger(d.carry)&&d.carry>=0&&Number.isSafeInteger(priorUsed));
  const split=rows.findIndex(x=>localDay(x.at)===today);
  check(split>=0);
  // Never infer a midnight balance from today's first live poll. Require
  // matching observations bracketing one local midnight, even across DST.
  const opening=rows[split];
  if(split){
    const close=rows[split-1];
    check(localDay(close.at)===d.date&&opening.at-close.at<=1800000&&close.remaining===opening.remaining);
  }
  const seenToday=blocked&&localDay(blocked.at)===today;
  const low=Math.min(...rows.slice(split).map(x=>x.remaining),a.remaining,b.remaining,seenToday?blocked.low:100);
  const priorLow=Math.min(...rows.slice(0,split).map(x=>x.remaining),
    (seenToday?blocked.previousLow:blocked?.low)??100);
  check(point(low)&&point(priorLow));

  // Replay only the weekly window. Leave credit events, five-hour notices,
  // recipient receipts and policy untouched. Use normal carry/rollover rules.
  const guard=new Guard(undefined,settings(d));
  guard.state.serial=s.serial;
  guard.update(b.raw,b.at);
  const current=guard.state.windows[weekly];
  s.serial=guard.state.serial;
  s.windows[weekly]=current;
  if(split){
    const start={...current,remaining:opening.remaining,seenAt:opening.at};
    track(record,{...s,lastSample:opening.at,windows:{[weekly]:start}},opening.at,true);
    record.day.low=low;
  }else current.early={previous:d.reset,first:first.at,low};
  s.lastSample=b.at;
  track(record,s,now,true);
  delete record.at;
  const result=daily(record,s,now);
  check(result.left!==null&&result.reset===b.reset&&result.low===low&&
    result.used===(split?opening.remaining:priorUsed+100)-low);
  return {date:today,timeZone,reset:b.reset,baseline:result.baseline,low,used:result.used,
    limit:result.limit,left:result.left,...(split?{previousDayUsed:priorUsed+100-priorLow}:{})};
}

async function savePair(dir,db,digest){
  const saved=fs.mkdtempSync(path.join(path.dirname(dir),'before-small-refill-'));
  const source=new DatabaseSync(path.join(dir,database),{readOnly:true});
  try{await backup(source,path.join(saved,database));}finally{source.close();}
  fs.copyFileSync(path.join(dir,copy),path.join(saved,copy),fs.constants.COPYFILE_EXCL);
  const prior=new DatabaseSync(path.join(saved,database),{readOnly:true});
  try{
    const sql='SELECT body FROM cache WHERE id=1';
    check(prior.prepare('PRAGMA quick_check').get().quick_check==='ok'&&
      prior.prepare(sql).get().body===db.prepare(sql).get().body&&load(prior,saved).recoveryDigest===digest);
  }finally{prior.close();}
  return saved;
}

export async function recover(dir,evidence,confirmation,
  {now=Date.now,read=()=>snapshot(AbortSignal.timeout(5000)),wait=delay}={}){
  const apply=confirmation!==undefined;
  check(path.isAbsolute(dir)&&fs.lstatSync(dir).isDirectory()&&
    [database,copy].every(name=>fs.lstatSync(path.join(dir,name)).isFile()));
  const issued=apply?Number(confirmation.split('.')[0]):now();
  check(Number.isSafeInteger(issued)&&issued<=now()&&now()-issued<300000);
  // No network wait while holding a writer lock.
  const live=[];
  for(let i=0;i<2;i++){
    if(i)await wait(15500);
    const raw=await read();
    live.push({...freshEvidence(raw,now()),raw});
  }
  function preview(db,source){
    const record=load(db,source),last=record.state.lastSample,oldReset=record.day.reset;
    const result=project(record,evidence,live,now());
    const digest=createHash('sha256').update(JSON.stringify([issued,dir,record.recoveryDigest,last,evidence,result])).digest('hex');
    return {record,result,oldReset,token:issued+'.'+digest};
  }
  if(!apply)return readSnapshot(dir,tmp=>{
    const db=new DatabaseSync(path.join(tmp,database),{readOnly:true});
    try{
      const {result,token}=preview(db,tmp);
      return {...result,confirmation:token};
    }finally{db.close();}
  });
  const db=new DatabaseSync(path.join(dir,database));
  try{
    db.exec('PRAGMA busy_timeout=1500; BEGIN IMMEDIATE');
    const {record,result,token,oldReset}=preview(db,dir);
    check(confirmation===token);
    const saved=await savePair(dir,db,record.recoveryDigest);
    const at=now();
    check(at>=live[1].at&&at-live[1].at<10000&&at-issued<300000&&localDay(at)===result.date&&
      localZone()===result.timeZone&&oldReset>at/1000);
    checkpointDay(dir,record,staged=>{
      check(db.prepare('UPDATE cache SET body=? WHERE id=1').run(JSON.stringify(staged)).changes===1);
    });
    db.exec('COMMIT');
    return {...result,saved};
  }finally{db.close();}
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  try{
    const [dir,file,mode,...extra]=process.argv.slice(2);
    check(!extra.length&&['--preview','--apply'].includes(mode));
    check(path.isAbsolute(file)&&fs.lstatSync(file).isFile()&&fs.statSync(file).size<=2097152);
    const token=mode==='--apply'?await readCode(process.stdin,()=>console.error('Enter the private preview confirmation.')):undefined;
    const result=await recover(dir,JSON.parse(fs.readFileSync(file,'utf8')),token);
    console.log(JSON.stringify(result,null,2));
  }catch{
    console.error('Recovery stopped. Preserve the database and recovery copy. Review docs/diagnostics.md before retrying.');
    process.exitCode=1;
  }
}
