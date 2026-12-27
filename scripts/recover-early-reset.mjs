// Operator-only migration for 0.7.9. Never distributed in the plugin.
// A separate post-reset budget requires explicit authorization and an
// independently verified minimum. No standing policy or hook changes.
import fs from 'node:fs';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {DatabaseSync,backup} from 'node:sqlite';
import {setTimeout as delay} from 'node:timers/promises';
import {Guard,explicitCodexBucket,parseSnapshot} from '../src/core.mjs';
import {localDay,localZone,track,daily} from '../src/allowance.mjs';
import {snapshot} from '../src/plugin.mjs';
import {checkpointDay,restoreDay} from '../src/recovery.mjs';

const weekly='codex:10080';
function check(ok){if(!ok)throw Error('Early reset evidence or authorization mismatch. Preserve existing records.');}
export async function recover(dir,{day,oldReset,newReset,floor,low,apply=false},
  {now=Date.now,read=()=>snapshot(AbortSignal.timeout(5000)),wait=delay}={}){
  const file=path.join(dir,'shadow.sqlite');
  const recovery=path.join(dir,'daily-recovery.json');
  check(path.isAbsolute(dir)&&fs.lstatSync(file).isFile()&&fs.lstatSync(recovery).isFile());
  check(day===localDay(now())&&oldReset>now()/1000&&newReset>oldReset+60&&
    Number.isInteger(floor)&&floor>0&&Number.isInteger(low)&&low>floor&&low<=100);
  const samples=[];
  for(let i=0;i<2;i++){
    if(i)await wait(15500);
    const raw=await read(),at=now(),parsed=parseSnapshot(raw);
    const w=parsed.windows.find(w=>w.key===weekly);
    check(explicitCodexBucket(raw)&&parsed.account&&w?.resetsAt===newReset&&w.remaining>floor);
    samples.push({at,raw,account:parsed.account});
  }
  const db=new DatabaseSync(file,{readOnly:!apply});
  try{
    db.exec('PRAGMA busy_timeout=1500; '+(apply?'BEGIN IMMEDIATE':'BEGIN'));
    const record=JSON.parse(db.prepare('SELECT body FROM cache WHERE id=1').get().body);
    restoreDay(dir,record);
    const d=record.day,s=record.state,w=s.windows[weekly];
    check(record.recoveryDigest&&!record.recovered&&d.date===day&&d.timeZone===localZone()&&
      localDay(now())===day&&oldReset>now()/1000&&d.reset===oldReset&&w.resetsAt===oldReset&&
      !w.available&&!d.provisional&&!d.unverified&&!d.accountConflict&&!d.handoff&&!d.earlyReset&&
      !d.overrides.length&&!d.waivers?.length&&d.settings?.dailyLimit===100-floor&&
      d.account&&d.account===s.account&&samples.every(x=>x.account===s.account)&&
      !Array.isArray(d.closed)&&!d.previousPeriod&&now()-samples[1].at<10000);
    // Replay only the weekly samples, never old session or credit state.
    const g=new Guard(undefined,d.settings);
    g.state.account=s.account;
    g.state.windows[weekly]={...w,refill:undefined};
    for(const x of samples)g.update(x.raw,x.at);
    const confirmed=g.state.windows[weekly];
    check(confirmed.early?.previous===oldReset&&confirmed.resetsAt===newReset&&
      confirmed.available&&confirmed.early.low>floor);
    if(s.lastSample>samples[1].at)throw Error('Concurrent sample. Recheck before retry.');
    // Only update the rejected window. The next ordinary hook refreshes
    // all other telemetry under its own clock and delivers any advisories.
    s.windows[weekly]=confirmed;
    s.lastSample=samples[1].at;
    delete record.at;
    record.failed=false;
    delete record.readerError;
    const previousPeriod={date:d.date,reset:d.reset,baseline:d.baseline,start:d.start,
      low:d.low,carry:d.carry,used:d.carry+d.start-d.low,seen:d.seen};
    delete record.day;
    track(record,s,now(),true);
    check(record.day?.reset===newReset);
    Object.assign(record.day,{baseline:100,start:100,low:Math.min(low,confirmed.early.low),
      settings:d.settings,previousPeriod,policyRevision:(d.policyRevision??0)+1});
    delete record.day.closed;
    delete record.day.identityGap;
    const result=daily(record,s,now());
    check(result.floor===floor&&result.left>0);
    let saved;
    if(apply){
      saved=fs.mkdtempSync(path.join(dir,'before-early-reset-'));
      const source=new DatabaseSync(file,{readOnly:true});
      try{await backup(source,path.join(saved,'shadow.sqlite'));}finally{source.close();}
      fs.copyFileSync(recovery,path.join(saved,'daily-recovery.json'),fs.constants.COPYFILE_EXCL);
      const prior=new DatabaseSync(path.join(saved,'shadow.sqlite'),{readOnly:true});
      try{
        const copy=JSON.parse(prior.prepare('SELECT body FROM cache WHERE id=1').get().body);
        restoreDay(saved,copy);
        check(copy.recoveryDigest===record.recoveryDigest&&copy.day.reset===oldReset);
      }finally{prior.close();}
      check(localDay(now())===day&&now()-samples[1].at<10000);
      checkpointDay(dir,record,staged=>{
        check(db.prepare('UPDATE cache SET body=? WHERE id=1').run(JSON.stringify(staged)).changes===1);
      });
      db.exec('COMMIT');
    }
    return {apply,saved,previousUsed:previousPeriod.used,remaining:confirmed.remaining,
      reset:result.reset,used:result.used,floor:result.floor,left:result.left};
  }finally{db.close();}
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  const [dir,day,oldReset,newReset,floor,low,mode,...extra]=process.argv.slice(2);
  check(!extra.length&&['--preview','--authorized-separate-period'].includes(mode));
  console.log(await recover(dir,{day,oldReset:+oldReset,newReset:+newReset,floor:+floor,low:+low,
    apply:mode==='--authorized-separate-period'}));
}
