// Private, offline accounting evidence. No DB paths, credentials, thread IDs,
// policy values or grants cross the device boundary. The code is NOT encrypted.
import {createHash} from 'node:crypto';
import {daily,localDay,localZone,maxPeriods,usable,weeklyFloor} from './allowance.mjs';
import {parseSnapshot,explicitCodexBucket} from './core.mjs';
import {settings} from './settings.mjs';

const bucket='codex:10080';
export const maxBytes=2048;
const tag=value=>createHash('sha256').update(JSON.stringify(value)).digest('base64url').slice(0,24);
const point=n=>Number.isInteger(n)&&n>=0&&n<=100;
const time=n=>Number.isSafeInteger(n)&&n>0&&n<8640000000000000;
const used=periods=>periods.reduce((total,p)=>total+p.start-p.low,0);
export class HandoffError extends Error {}
function requireThat(ok,message){
  if(!ok)throw new HandoffError(message);
}

// Every explicit command checks a newly obtained account snapshot. Never
// accept the guard's last nonempty identity as proof of a current sign-in.
export function freshEvidence(raw,at){
  requireThat(typeof raw?.accountId==='string'&&raw.accountId.trim().length>0,
    'Current account evidence unavailable.');
  requireThat(explicitCodexBucket(raw),'Explicit Codex bucket required.');
  let parsed;
  try{parsed=parseSnapshot(raw);}catch{throw new HandoffError('Invalid quota snapshot.');}
  const w=parsed.windows.find(w=>w.key===bucket);
  requireThat(w?.resetsAt>at/1000,'Current Codex weekly reading required.');
  return {account:parsed.account,at,reset:w.resetsAt,remaining:w.remaining};
}

function validate(x,now){
  requireThat(x?.v===1&&x.bucket===bucket,'Unsupported handoff version or quota bucket.');
  requireThat(x.zone===localZone()&&x.day===localDay(now)&&time(x.opened)&&time(x.seen)&&
    x.opened<=x.seen&&x.seen<=now&&localDay(x.opened)===x.day&&localDay(x.seen)===x.day,
    'Handoff requires the same current local date and zone, with no future timestamps.');
  requireThat(typeof x.match==='string'&&/^[a-zA-Z0-9_-]{24}$/.test(x.match),
    'Missing account and policy comparison.');
  requireThat(point(x.baseline)&&Array.isArray(x.periods)&&x.periods.length>0&&x.periods.length<=maxPeriods,
    'Missing or invalid baseline or period history.');
  let previous=x.opened/1000;
  for(const [i,p] of x.periods.entries()){
    requireThat(p&&point(p.start)&&point(p.low)&&p.low<=p.start&&p.start===(i?100:x.baseline)&&
      Number.isSafeInteger(p.reset)&&p.reset>previous+(i?60:0)&&p.reset<=previous+604860&&
      (i===x.periods.length-1?p.reset>x.seen/1000:p.reset<=x.seen/1000),
      'Invalid, expired or unordered weekly period.');
    previous=p.reset;
  }
}

// Explicit construction in one order also rejects extra fields, duplicates,
// malformed UTF-8 and non-canonical encodings on decode.
function encode({day,zone,match,opened,seen,baseline,periods}){
  const data={v:1,bucket,day,zone,match,opened,seen,baseline,
    periods:periods.map(({reset,start,low})=>({reset,start,low}))};
  const payload=Buffer.from(JSON.stringify(data)).toString('base64url');
  return 'FG1.'+payload+'.'+tag(['FG1',payload]);
}

export function decodeHandoff(code,now){
  const invalid='Invalid or damaged private handoff.';
  requireThat(typeof code==='string'&&code.length<=maxBytes&&/^FG1\.[a-zA-Z0-9_-]+\.[a-zA-Z0-9_-]{24}$/.test(code),invalid);
  const [,payload,check]=code.split('.');
  requireThat(check===tag(['FG1',payload]),invalid);
  let x;
  try{x=JSON.parse(Buffer.from(payload,'base64url').toString('utf8'));}
  catch{throw new HandoffError(invalid);}
  validate(x,now);
  requireThat(code===encode(x),invalid);
  return x;
}

function localRecord(record,fresh,now){
  const d=record.day,state=record.state;
  requireThat(d&&d.date===localDay(now)&&d.timeZone===localZone(),'Current local accounting day required.');
  const limit=settings(d).dailyLimit;
  requireThat(limit!==null,'Configure a matching daily limit first.');
  requireThat(Array.isArray(d.closed)&&d.closed.length<maxPeriods&&time(d.openedAt)&&time(d.seen)&&d.openedAt<=d.seen,'Period history unavailable. Preserve the ledger and wait for a complete day.');
  requireThat(!record.failed&&record.accountObserved===true&&record.bucketObserved===true&&d.identityGap===false&&!d.accountConflict&&
    d.account&&d.account===state.account&&d.account===fresh?.account&&time(fresh.at)&&
    fresh.at<=now&&now-fresh.at<=90000&&localDay(fresh.at)===d.date,
    'Fresh matching account evidence and uninterrupted identity required.');
  requireThat(d.seen===state.lastSample&&usable(state,d.seen)&&state.windows[bucket].resetsAt===d.reset&&
    Math.abs(fresh.reset-d.reset)<=60&&fresh.reset>now/1000&&d.reset>now/1000&&
    point(fresh.remaining)&&fresh.remaining>=d.low&&fresh.at>=d.seen,
    'New spending, reset or incomplete reading. Refresh via a normal hook before continuing.');
  // Check the stored accounting at its own observation time. The fresh read
  // above is independent and cannot advance any threshold or change a ledger.
  const current=daily({...record,day:{...d,unverified:false}},state,d.seen);
  requireThat(current.left!==null,'Invalid daily ledger.');
  const periods=[...d.closed.map(p=>({...p})),{reset:d.reset,start:d.start,low:d.low}];
  // A manual first-day reconciliation can account for consumption before
  // installation. Fold it into the first start only if the totals agree.
  requireThat(periods[0].start<=d.baseline,'Conflicting initial baseline.');
  periods[0].start=d.baseline;
  const data={v:1,bucket,day:d.date,zone:d.timeZone,opened:d.openedAt,seen:fresh.at,
    baseline:d.baseline,periods,match:tag(['FG1',bucket,d.date,d.timeZone,d.account,limit])};
  validate(data,now);
  requireThat(used(periods)===current.used,'Unexplained carry. Complete period evidence required.');
  return data;
}

export function exportHandoff(record,fresh,now){
  const data=localRecord(record,fresh,now);
  requireThat(!record.day.unverified,'Reconcile provisional spending before exporting.');
  const code=encode(data);
  requireThat(code.length<=maxBytes,'Handoff exceeds format size.');
  return code;
}

export function compareHandoff(record,fresh,code,now){
  const incoming=decodeHandoff(code,now),local=localRecord(record,fresh,now);
  requireThat(incoming.match===local.match,'Different account or daily policy.');
  requireThat(local.periods.length===incoming.periods.length&&
    local.periods.every((p,i)=>p.reset===incoming.periods[i].reset),
    'Weekly reset sequences differ. Reconcile missing periods independently.');
  requireThat(local.baseline===incoming.baseline||
    (record.day.unverified&&incoming.opened<=local.opened&&incoming.baseline>=local.baseline),
    'Conflicting or later baseline. Independent reconciliation required.');
  return {local,incoming};
}

function figures(periods,limit){
  const consumed=used(periods),left=Math.max(0,limit-consumed);
  return {used:consumed,left,floor:weeklyFloor(periods.at(-1).low,consumed,limit)};
}

// Limit the displayed validity to the real local boundary, including DST.
function validity(day,issued){
  let end=Math.min(issued+300000,day.reset*1000);
  if(localDay(end)===day.date)return end;
  let start=issued;
  while(end-start>1){
    const at=start+Math.floor((end-start)/2);
    if(localDay(at)===day.date)start=at;
    else end=at;
  }
  return end;
}

function plan(record,active,fresh,code,now,issued){
  requireThat(active?.id&&active.version&&active.data,'Verified profile required.');
  const {local,incoming}=compareHandoff(record,fresh,code,now);
  const d=record.day,limit=settings(d).dailyLimit;
  // Only equal reset sequences can reach here. At each index use one
  // verified start and the conservative minimum across the two devices.
  const periods=incoming.periods.map(({reset,start,low},i)=>({
    reset,start,low:Math.min(low,local.periods[i].low)
  }));
  const after=figures(periods,limit);
  requireThat(after.used>=used(local.periods)&&after.used>=used(incoming.periods),
    'The combined evidence would refund recorded usage.');
  const opened=Math.min(local.opened,incoming.opened);
  const unchanged=!d.unverified&&opened===local.opened&&after.used===used(local.periods);
  const covered=!!(unchanged&&d.handoff?.baseLimit===limit&&incoming.seen<=d.handoff.latestSourceAt);
  const result={day:d.date,zone:d.timeZone,baseLimit:limit,
    provisional:!!d.unverified,localBaseline:local.baseline,baseline:incoming.baseline,
    before:d.unverified?null:figures(local.periods,limit),observedLocalUse:used(local.periods),
    sourceAt:incoming.seen,periods,after,revision:d.policyRevision??0};
  if(covered)return {view:{...result,status:'already-covered'}};
  // Do not include changing hook receipts or a repeated sample timestamp.
  // A new minimum, policy, different local installation or transfer invalidates consent.
  const binding=tag(['confirm',active.id,active.version,active.data,code,issued,
    local.match,local.opened,local.periods,d.policyRevision,d.unverified,d.reconciled,
    d.overrides,d.waivers,d.handoff,settings(d)]);
  const confirmation='same-account-'+issued+'-'+binding;
  const expiresAt=validity(d,issued);
  return {view:{...result,status:'review',confirmation,expiresAt},opened};
}

export function previewHandoff(record,active,fresh,code,now){
  return plan(record,active,fresh,code,now,now).view;
}

// Only the caller's existing BEGIN IMMEDIATE transaction may commit this result.
export function applyHandoff(record,active,fresh,code,confirmation,now){
  const m=typeof confirmation==='string'&&/^same-account-(\d{13})-[a-zA-Z0-9_-]{24}$/.exec(confirmation);
  requireThat(m,'Explicit same-account confirmation required.');
  const issued=Number(m[1]);
  requireThat(now>=issued&&now-issued<300000&&localDay(issued)===localDay(now),'Expired confirmation. Check status and preview again.');
  const {view,opened}=plan(record,active,fresh,code,now,issued);
  requireThat(view.status==='review'&&confirmation===view.confirmation&&now<view.expiresAt,
    'Stale, mismatched or already committed. Check status and preview again.');
  const d=record.day,closed=view.periods.slice(0,-1);
  const {start,low}=view.periods.at(-1);
  d.baseline=view.baseline;
  d.openedAt=opened;
  d.closed=closed;
  d.start=start;
  d.low=low;
  d.carry=used(closed);
  delete d.unverified;
  d.policyRevision=view.revision+1;
  d.handoff={appliedAt:now,sourceAt:view.sourceAt,latestSourceAt:Math.max(d.handoff?.baseLimit===view.baseLimit?d.handoff.latestSourceAt:0,view.sourceAt),
    baseLimit:view.baseLimit,used:view.after.used};
  return {status:'applied',revision:d.policyRevision,appliedAt:now,after:view.after};
}

// One bounded ASCII line from a private terminal or pipe. Do not accept
// paths, inspect a clipboard, or expose the handoff in process arguments.
export async function readCode(input,ready){
  let line='',changed=false;
  const tty=input.isTTY;
  const invalid='Expected one private handoff on standard input.';
  try{
    if(tty){
      requireThat(typeof input.setRawMode==='function'&&!input.isRaw,
        'Cannot hide terminal input. Use a private local terminal.');
      input.setRawMode(true);
      changed=true;
      ready?.();
    }
    // Closing an async iterator normally destroys its stream. Keep the
    // terminal open so the prior echo mode can be restored even on errors.
    const source=tty?input.iterator({destroyOnReturn:false}):input;
    for await(const bytes of source){
      requireThat(bytes.length+line.length<=maxBytes+2,'Private handoff exceeds size limit.');
      line+=bytes.toString('utf8');
      if(tty){
        requireThat(!/[\x03\x04\x1a]/.test(line),'Private input cancelled.');
        requireThat(/^[A-Za-z0-9_.-]*(?:\r\n?|\n)?$/.test(line),invalid);
        if(/[\r\n]/.test(line))break;
      }
    }
    const code=line.replace(tty?/(?:\r\n?|\n)$/:/\r?\n$/,'');
    requireThat(code.length<=maxBytes&&/^[a-zA-Z0-9_.-]+$/.test(code),invalid);
    return code;
  }finally{
    if(changed){
      input.setRawMode(false);
      input.pause();
    }
  }
}
