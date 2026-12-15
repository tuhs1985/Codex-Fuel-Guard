import {createHash} from 'node:crypto';
import {validSessionId} from './core.mjs';
import {daily,override,usable} from './allowance.mjs';
import {configure,parseChanges,settings} from './settings.mjs';

// Only these two existing operations participate. No grants, paths or executable input.
function optionsFor(body,date,issuer){
  const base={authorized:true,issuer,date};
  const ledger=/^reconcile baseline=(\d+) used=(\d+) reset=(\d+) low=(\d+)$/.exec(body);
  if(ledger){
    const [baseline,used,reset,low]=ledger.slice(1).map(Number);
    return {...base,operation:'reconcile',scope:'shared',baseline,used,reset,low};
  }
  return {...base,operation:'configure',changes:parseChanges(body.split(' '))};
}

export function applyPolicy(record,options,now){
  const weekly=record.state.windows['codex:10080'];
  if(options.operation==='configure'&&(record.failed||!record.day||!usable(record.state,now)||
     record.day.seen!==weekly.seenAt||Math.abs(record.day.reset-weekly.resetsAt)>60))
    throw Error('A fresh weekly reading with reset time is required. Run a prompt or tool with trusted hooks first.');
  const result=options.operation==='configure'?
    configure(record,options,daily(record,record.state,now,options.issuer).date):override(record,options,now);
  record.day.policyRevision=(record.day.policyRevision??0)+1;
  return result;
}

// This checksum detects stale or misrouted confirmations. It is not a secret or
// a substitute for user consent. Preview never writes a queue or a command file.
export function preview(record,active,id,body,now,at=now){
  if(!active||!validSessionId(id)||!record.day||!Number.isSafeInteger(at)||
     typeof body!=='string'||body.length>240||!/^[A-Za-z0-9=, ]+$/.test(body))
    throw Error('Current work day, thread and valid settings required');
  const d=record.day;
  const options=optionsFor(body,d.date,id);
  const trial=structuredClone(record);
  applyPolicy(trial,options,now);
  const context=[active.id,active.version,id,d.date,d.timeZone,d.reset,d.account,d.policyRevision,
    settings(d),d.unverified,d.confirmedOff,d.overrides.length,body,at];
  const digest=createHash('sha256').update(JSON.stringify(context)).digest('hex').slice(0,24);
  return {before:settings(d),after:settings(trial.day),expiresAt:at+300000,
    confirmation:'Fuel Guard save '+body+' '+at+'-'+digest};
}

export function confirmPolicy(record,active,event,now){
  if(!active||event?.hook_event_name!=='UserPromptSubmit'||event.agent_id!=null||
     (event.thread_id!=null&&event.thread_id!==event.session_id)||event.permission_mode==='plan'||
     typeof event.prompt!=='string'||event.prompt.length>300)return;
  const match=/^Fuel Guard save ([A-Za-z0-9=, ]+) (\d{13})-([0-9a-f]{24})$/.exec(event.prompt);
  if(!match)return;
  try{
    const body=match[1],at=Number(match[2]),id=event.session_id;
    if(now<at||now-at>=300000)return false;
    // Validate against the current sample, even if it arrived after preview.
    const expected=preview(record,active,id,body,now,at);
    if(expected.confirmation!==event.prompt)return false;
    applyPolicy(record,optionsFor(body,record.day.date,id),now);
    return true;
  }catch{return false;}
}
