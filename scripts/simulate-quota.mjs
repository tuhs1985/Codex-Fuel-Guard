// Offline only. Provider events change hidden state. Only hook events can
// read a snapshot. Never send synthetic evidence to an installed profile.
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {observe,doctor} from '../src/plugin.mjs';
import {localDay} from '../src/allowance.mjs';

const week=604800,day=86400;
const root=fileURLToPath(new URL('../.local/',import.meta.url));
const check=(condition,msg)=>{if(!condition)throw Error('Invalid quota scenario: '+msg);};
export async function simulate({opening=98,start='2026-10-13T16:00:00Z',events}){
  const epoch=Date.parse(start);
  check(typeof start==='string'&&Number.isSafeInteger(epoch)&&epoch%1000===0,'start time');
  check(Number.isInteger(opening)&&opening>=0&&opening<=100,'opening');
  check(Array.isArray(events)&&events.length>0&&events.length<=500,'events');
  fs.mkdirSync(root,{recursive:true});
  const dir=fs.mkdtempSync(path.join(root,'quota-simulation-'));
  const rows=[],cost=new Map();
  let balance=opening,reset=epoch/1000+5*day,last=-1,lastHook=-1,online=true,misreport=null;
  try{
    for(const action of events){
      check(Array.isArray(action),'expected [second, action, optional value]');
      const [sec,op,value]=action;
      check(Number.isSafeInteger(sec)&&sec>=last&&sec<=30*day&&sec>=0,'ordered seconds in first 30 days');
      last=sec;
      const at=epoch+1000*sec,date=localDay(at);
      if(op==='reset'||op==='reschedule'){
        reset=at/1000+week;
        if(op==='reset')balance=100;
        continue;
      }
      check(at<reset*1000,'supply an explicit reset at the scheduled deadline');
      if(op==='spend'){
        check(Number.isInteger(value)&&value>0&&value<=balance,'spend');
        balance-=value;
        cost.set(date,(cost.get(date)??0)+value);
        continue;
      }
      if(op==='misreport'){
        check(Number.isInteger(value)&&value>=0&&value<=100&&misreport===null,'one pending faulty reading');
        misreport=value;
        continue;
      }
      if(op==='offline'||op==='online'){online=op==='online';continue;}
      check(op==='hook'&&sec>lastHook,'unique hook time or known action');
      lastHook=sec;
      const session_id=value??'sim-main';
      check(typeof session_id==='string'&&/^sim-[a-z0-9-]{4,40}$/.test(session_id),'synthetic session id');
      let reading=null;
      const warnings=[];
      await observe({session_id,hook_event_name:'PostToolUse'},{
        dir,initialize:true,now:()=>at,
        read:async()=>{
          if(!online){reading='offline';throw Error('simulated outage');}
          reading={balance:misreport??balance,reset};
          misreport=null;
          return {accountId:'fixture',rateLimits:{limitId:'codex',planType:'pro',
            primary:{windowDurationMins:10080,usedPercent:100-reading.balance,resetsAt:reset}}};
        },
        deliver:async out=>warnings.push(out.hookSpecificOutput.additionalContext)
      });
      const report=doctor(dir,at,session_id),d=report.daily;
      rows.push({sec,date,session_id,balance,actualDaily:cost.get(date)??0,reading,
        status:d.status,observed:d.used,confirmed:!!d.earlyReset,weekly:report.windows?.find(w=>w.minutes===10080)?.remaining,
        left:d.left,floor:d.floor,measuredDaily:d.left==null?null:d.used,
        reason:d.resetCheck??report.reason??null,warnings});
    }
    check(rows.length>0,'at least one hook');
    return rows;
  }finally{fs.rmSync(dir,{recursive:true,force:true,maxRetries:3});}
}

const branch=(event,points)=>[[0,'hook'],[60,event],[61,'spend',points],[90,'hook'],[120,'hook'],[day,'hook']];
export const scenarios={
  'hidden refill':{events:branch('reset',6)},
  'date shift only':{events:branch('reschedule',4)},
  'one full sample':{events:[[0,'hook'],[60,'reset'],[61,'hook'],[64,'spend',1],[66,'hook'],[81,'hook'],[day,'hook']]},
  'two full samples':{events:[[0,'hook'],[60,'reset'],[61,'hook'],[81,'hook'],[82,'spend',6],[105,'hook'],[day,'hook']]},
  'silent until tomorrow':{events:[[0,'hook'],[60,'reset'],[90,'spend',6],[day,'hook']]},
  'threshold skipped':{opening:25,events:[[0,'hook'],[10,'spend',21],[20,'hook'],[40,'hook']]}
};

if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  const args=process.argv.slice(2),files=args.filter(a=>a!=='--json');
  check(files.length<=1,'use [scenario.json] [--json]');
  const inputs=files.length?{custom:JSON.parse(fs.readFileSync(files[0],'utf8'))}:scenarios;
  const results={};
  for(const [name,input] of Object.entries(inputs))results[name]=await simulate(input);
  if(args.includes('--json'))console.log(JSON.stringify(results,null,2));
  else{
    console.log('OFFLINE | Zone '+Intl.DateTimeFormat().resolvedOptions().timeZone+' | points since scenario start per local day');
    for(const [name,rows] of Object.entries(results)){
      console.log(name);
      for(const r of rows){
        console.log(' +'+r.sec+'s actual='+r.balance+'% read='+(r.reading?.balance??r.reading??'cached')+
          ' spent='+r.actualDaily+' observed='+(r.observed??'?')+' measured='+(r.measuredDaily??'?')+' '+r.status+' '+(r.reason??''));
        for(const w of r.warnings)console.log('   simulated: '+w);
      }
    }
  }
}
