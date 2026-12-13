import {band} from './credits.mjs';
import {validSessionId} from './core.mjs';

const legacy={thresholds:[20,10,5],creditStep:25,dailyLimit:15};
export const firstInstall={...legacy,dailyLimit:null};

function validate(input){
  if(!input||typeof input!=='object'||Array.isArray(input)||
    Object.keys(input).some(k=>!Object.hasOwn(legacy,k)))throw Error('Unknown setting');
  const {thresholds,creditStep,dailyLimit}=input;
  if(!Array.isArray(thresholds)||!thresholds.length||thresholds.length>10||
     thresholds.some(n=>!Number.isInteger(n)||n<1||n>99)||
     new Set(thresholds).size!==thresholds.length)throw Error('Use 1–10 distinct percentage thresholds from 1 to 99');
  if(!Number.isSafeInteger(creditStep)||creditStep<1||creditStep>1000000)
    throw Error('Credit step must be a positive integer up to 1000000');
  if(dailyLimit!==null&&(!Number.isInteger(dailyLimit)||dailyLimit<1||dailyLimit>100))
    throw Error('Use a daily limit of 1–100 or off');
  return {thresholds:[...thresholds].sort((a,b)=>b-a),creditStep,dailyLimit};
}

// Existing 0.3.3 days have no settings field and use the original limits.
// New settings travel with the day in both SQLite and its recovery copy.
export function settings(day){
  if(!day)return validate(firstInstall);
  return validate(Object.hasOwn(day,'settings')?day.settings:legacy);
}

export function configure(record,{issuer,authorized,changes,date},currentDate){
  const day=record.day;
  if(authorized!==true||!validSessionId(issuer)||!changes||
     typeof changes!=='object'||Array.isArray(changes)||!Object.keys(changes).length)
    throw Error('Explicit authorization, thread and named settings required');
  if(!day||day.date!==currentDate||date!==currentDate||day.accountConflict)
    throw Error('Current account and work day required');
  const old=settings(day),next=validate({...old,...changes});
  if(next.dailyLimit!==old.dailyLimit){
    const grants=new Map();
    for(const o of day.overrides)grants.set(o.scope==='shared'?'shared':o.issuer,o.limit);
    if([...grants.values()].some(n=>n!==null))throw Error('Revoke active grants before changing the daily limit');
  }
  if(old.creditStep!==next.creditStep){
    for(const c of Object.values(record.state.credits)){
      c.lowBand=c.available&&!c.unlimited?band(c.balance,next.creditStep)?.toString()??null:null;
      c.event=null;c.recovery=0;
    }
  }
  if(next.thresholds.join()!==old.thresholds.join()){
    for(const w of Object.values(record.state.windows)){
      w.fired=w.fired.filter(x=>next.thresholds.includes(x));
      if(w.event&&!w.fired.includes(w.event.threshold))w.event=null;
      w.recovery={};
    }
  }
  if(next.creditStep!==old.creditStep||next.thresholds.join()!==old.thresholds.join())delete record.at;
  if(Object.hasOwn(changes,'dailyLimit'))day.confirmedOff=next.dailyLimit===null;
  day.settings=next;
  return next;
}

export function parseChanges(args){
  const changes={};
  for(const arg of args){
    const m=/^(thresholds|creditStep|dailyLimit)=(off|[0-9]+(?:,[0-9]+)*)$/.exec(arg);
    if(!m||Object.hasOwn(changes,m[1]))throw Error('Expected distinct key=value settings');
    const [,name,value]=m;
    changes[name]=name==='thresholds'?value.split(',').map(Number):
      name==='dailyLimit'&&value==='off'?null:Number(value);
  }
  return changes;
}
