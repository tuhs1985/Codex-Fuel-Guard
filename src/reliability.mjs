import fs from 'node:fs';
import path from 'node:path';
import {localDay} from './allowance.mjs';

// Separate from the accounting writer so a lock timeout can itself be counted.
// No input, quota, identity, provider error or command line belongs here.
const manifest=new URL('./.codex-plugin/plugin.json',import.meta.url);
function buildVersion(){
  try{return JSON.parse(fs.readFileSync(manifest,'utf8')).version??'unknown';}
  catch{return 'development';}
}
export const version=buildVersion();
const file=dir=>path.join(dir,'reliability.sqlite');
const limits=[50,100,200,300,400,500,600,750,900,1100,1300,1500,1700,2000,2500,3000];
const categories=['quota-timeout','quota-read','codex-not-found','clock-regression','coverage','lock-timeout','budget-exhausted','output','storage'];
const stages=['discovery','connect','quota'];
const hour=3600000;
function open(dir,readOnly){
  const f=file(dir);
  const stat=fs.lstatSync(f,{throwIfNoEntry:false});
  if(stat&&!stat.isFile())throw Error('Invalid reliability store');
  if(!stat&&readOnly)return;
  // Keep the packaged CLI's friendly unsupported-Node diagnostic.
  const {DatabaseSync}=process.getBuiltinModule('node:sqlite');
  return new DatabaseSync(f,{readOnly});
}
function load(db,now){
  const row=db.prepare('SELECT body FROM metrics WHERE id=1').get();
  let data=row?JSON.parse(row.body):{version,days:{},streak:0,lastSuccess:null};
  // Keep prior daily aggregates only. Consent and event details never transfer.
  if(data.version!==version){
    const previous=[...(data.previous??[]),{version:data.version,days:data.days}];
    data={version,days:{},streak:0,lastSuccess:null,previous:previous.slice(-30)};
  }
  const today=localDay(now);
  const cutoff=new Date(Date.parse(today+'T00:00Z')-29*86400000).toISOString().slice(0,10);
  for(const build of [data,...(data.previous??[])]){
    for(const date of Object.keys(build.days))if(date<cutoff)delete build.days[date];
  }
  data.previous=data.previous?.filter(b=>Object.keys(b.days).length);
  if(!Number.isSafeInteger(data.until)||!(now>=data.until-hour&&now<data.until)){
    delete data.events;
    delete data.until;
  }
  return data;
}
function change(dir,now,fn){
  const db=open(dir,false);
  try{
    db.exec('PRAGMA busy_timeout=5; BEGIN IMMEDIATE; CREATE TABLE IF NOT EXISTS metrics(id INTEGER PRIMARY KEY,body TEXT)');
    const data=load(db,now);
    const result=fn(data);
    const dates=Object.keys(data.days).sort();
    for(const date of dates.slice(0,-30))delete data.days[date];
    db.prepare('INSERT OR REPLACE INTO metrics VALUES(1,?)').run(JSON.stringify(data));
    db.exec('COMMIT');
    return result;
  }finally{db.close();}
}
export function setDiagnostics(dir,action,now=Date.now()){
  if(!['on','off'].includes(action))throw Error('Expected on or off');
  return change(dir,now,data=>{
    if(action==='on'){
      data.until=now+hour;
      data.events=[];
    }else{
      delete data.until;
      delete data.events;
    }
    return {detailsUntil:data.until??null};
  });
}
export function startTiming(dir,now){
  let db;
  try{
    db=open(dir,true);
    const until=db?.prepare("SELECT json_extract(body,'$.until') AS expiry FROM metrics WHERE id=1").get()?.expiry;
    if(db?.prepare("SELECT json_extract(body,'$.version') AS build FROM metrics WHERE id=1").get()?.build===version&&Number.isSafeInteger(until)&&now>=until-hour&&now<until)return {until};
  }catch{/* Monitoring always takes priority. */}
  finally{db?.close();}
}
const empty=()=>({attempts:0,successes:0,failures:{},recoveries:0,longestOutageMs:0,
  totalMs:0,maxMs:0,histogram:Array(limits.length+1).fill(0)});
export function recordMetric(dir,now,{reason,elapsedMs,timing}){
  try{
    return change(dir,now,data=>{
      const day=data.days[localDay(now)]??=empty();
      if(reason&&!categories.includes(reason))reason='quota-read';
      if(reason)day.failures[reason]=(day.failures[reason]??0)+1;
      if(reason){
        const stage=stages.includes(timing?.stage)?timing.stage:
          reason==='lock-timeout'?'lock':reason==='output'?'output':reason==='storage'?'storage':'unknown';
        day.failureStages??={};
        day.failureStages[stage]=(day.failureStages[stage]??0)+1;
      }
      const read=Number.isFinite(elapsedMs);
      const ms=read?Math.max(0,Math.round(elapsedMs)):null;
      if(read){
        day.attempts++;
        day.totalMs+=ms;
        day.maxMs=Math.max(ms,day.maxMs);
        const bin=limits.findIndex(n=>ms<=n);
        day.histogram[bin<0?limits.length:bin]++;
        if(reason){
          data.since??=now;
          data.streak++;
        }else{
          if(data.streak){
            day.recoveries++;
            day.longestOutageMs=Math.max(day.longestOutageMs,now-data.since);
            data.lastRecovery=now;
          }
          data.lastSuccess=now;
          day.successes++;
          data.streak=0;
          delete data.since;
        }
      }
      if(data.until&&(!read||timing?.until===data.until)){
        const event={at:now,result:reason??'success',ms};
        if(timing){
          if(stages.includes(timing.stage))event.stage=timing.stage;
          for(const key of stages)if(Number.isFinite(timing[key]))event[key]=Math.round(timing[key]);
        }
        data.events.push(event);
        data.events=data.events.slice(-100);
      }
      return true;
    });
  }catch{return false;} // Metrics must never roll back a reading or authorize spending.
}
function describe({histogram,totalMs,...day}){
  let rank=Math.ceil(day.attempts*.95);
  const i=histogram.findIndex(count=>(rank-=count)<=0);
  return {...day,successPercent:day.attempts?100*day.successes/day.attempts:null,
    averageMs:day.attempts?Math.round(totalMs/day.attempts):null,
    p95UpperMs:day.attempts?Math.min(limits[i]??day.maxMs,day.maxMs):null};
}
export function reliability(dir,now=Date.now(),details=false){
  let db;
  try{
    db=open(dir,true);
    if(!db)return {status:'unobserved'};
    const data=load(db,now);
    const days=Object.keys(data.days).sort().slice(-30).map(date=>({date,...describe(data.days[date])}));
    const today=localDay(now);
    return {status:'recorded',version,previousBuilds:(data.previous??[]).map(b=>({version:b.version,
      days:Object.keys(b.days).sort().map(date=>({date,...describe(b.days[date])}))})),today:days.find(x=>x.date===today)??{date:today,...describe(empty())},
      days,lastSuccess:data.lastSuccess,consecutiveFailures:data.streak,lastRecovery:data.lastRecovery??null,
      outageSince:data.since??null,outageMs:data.streak?Math.max(0,now-data.since):0,
      detailsUntil:data.until??null,...(details&&data.until?{events:data.events}:{})};
  }catch{return {status:'unavailable'};}
  finally{db?.close();}
}
