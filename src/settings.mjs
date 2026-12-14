import {band} from './credits.mjs';
import {validSessionId,thresholdsFor} from './core.mjs';

const legacy={thresholds:[20,10,5],creditStep:25,dailyLimit:15};
export const firstInstall={...legacy,dailyLimit:null};

function validate(input){
  if(!input||typeof input!=='object'||Array.isArray(input)||
    Object.keys(input).some(k=>k!=='weeklyThresholds'&&!Object.hasOwn(legacy,k)))throw Error('Unknown setting');
  const {thresholds,weeklyThresholds,creditStep,dailyLimit}=input;
  const lists=[thresholds];
  if(Object.hasOwn(input,'weeklyThresholds')&&weeklyThresholds!==null)lists.push(weeklyThresholds);
  for(const list of lists){
    if(!Array.isArray(list)||!list.length||list.length>10||
       list.some(n=>!Number.isInteger(n)||n<1||n>99)||new Set(list).size!==list.length)
      throw Error('Use 1–10 distinct percentage thresholds from 1 to 99');
  }
  if(!Number.isSafeInteger(creditStep)||creditStep<1||creditStep>1000000)
    throw Error('Credit step must be a positive integer up to 1000000');
  if(dailyLimit!==null&&(!Number.isInteger(dailyLimit)||dailyLimit<1||dailyLimit>100))
    throw Error('Use a daily limit of 1–100 or off');
  return {thresholds:[...thresholds].sort((a,b)=>b-a),creditStep,dailyLimit,
    ...(weeklyThresholds?{weeklyThresholds:[...weeklyThresholds].sort((a,b)=>b-a)}:{})};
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
  if(old.creditStep!==next.creditStep)delete record.at;
  for(const w of Object.values(record.state.windows)){
    const list=thresholdsFor(next,w.minutes);
    if(list.join()===thresholdsFor(old,w.minutes).join())continue;
    w.fired=w.fired.filter(x=>list.includes(x));
    if(w.event&&!w.fired.includes(w.event.threshold))w.event=null;
    w.recovery={};
    delete record.at;
  }
  if(Object.hasOwn(changes,'dailyLimit'))day.confirmedOff=next.dailyLimit===null;
  day.settings=next;
  return next;
}

export function parseChanges(args){
  const changes={};
  for(const arg of args){
    const m=/^(thresholds|weeklyThresholds|creditStep|dailyLimit)=(off|inherit|[0-9]+(?:,[0-9]+)*)$/.exec(arg);
    if(!m||Object.hasOwn(changes,m[1]))throw Error('Expected distinct key=value settings');
    const [,name,value]=m;
    if((name==='weeklyThresholds'&&value==='inherit')||(name==='dailyLimit'&&value==='off'))changes[name]=null;
    else if(!/^\d/.test(value))throw Error('Invalid setting value');
    else changes[name]=name==='thresholds'||name==='weeklyThresholds'?value.split(',').map(Number):Number(value);
  }
  return changes;
}
