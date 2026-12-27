import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {DatabaseSync} from 'node:sqlite';
import {freshEvidence} from '../src/handoff.mjs';
import {changeAllowance,doctor,observe} from '../src/plugin.mjs';
import {recover} from '../scripts/recover-small-refill.mjs';

process.env.TZ='UTC';
const start=Date.parse('2026-10-13T23:00Z'),old=start/1000+5*86400,next=start/1000+7*86400;
const issuer='fixture-chat',weekly='codex:10080';
const sample=(n,reset=next,accountId='fixture')=>({accountId,rateLimits:{limitId:'codex',planType:'pro',
  primary:{windowDurationMins:10080,usedPercent:100-n,resetsAt:reset}}});
const row=(seconds,n)=>freshEvidence(sample(n),start+seconds*1000);
function cached(dir,edit){
  const db=new DatabaseSync(path.join(dir,'shadow.sqlite'),{readOnly:!edit});
  try{
    const record=JSON.parse(db.prepare('SELECT body FROM cache WHERE id=1').get().body);
    if(edit){
      edit(record);
      db.prepare('UPDATE cache SET body=? WHERE id=1').run(JSON.stringify(record));
    }
    return record;
  }finally{db.close();}
}
async function fixture(t,{overnight=true,opening=98,grant=false,priorLow}={}){
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'fg-small-')),dir=path.join(root,'data');
  t.after(()=>fs.rmSync(root,{recursive:true,force:true,maxRetries:5}));
  fs.mkdirSync(dir);
  let at;
  const now=()=>at;
  const poll=async(seconds,n,reset=next)=>{
    at=start+seconds*1000;
    await observe({session_id:issuer,hook_event_name:'PostToolUse'},{dir,now,initialize:true,
      read:async()=>sample(n,reset),deliver:async()=>{}});
  };
  await poll(-90,100,old);
  await poll(-60,97,old);
  await poll(-30,opening,old);
  if(grant)changeAllowance(dir,{issuer,date:'2026-10-13',authorized:true,scope:'shared',limit:25},at);
  await poll(0,100);
  await poll(20,100);
  const evidence={timeZone:'UTC',observations:[row(0,100),row(20,100)]};
  if(overnight){
    evidence.observations.push(row(3540,97),row(3660,97),row(3800,93));
    if(priorLow!==undefined)await poll(3400,priorLow);
    await poll(3900,95);
  }else await poll(180,94);
  at+=20000;
  const tick=ms=>{at+=ms;};
  const run=(token,proof=evidence,options={})=>recover(dir,proof,token,{now,wait:tick,read:()=>sample(95),...options});
  return {root,dir,now,run,tick,poll,evidence,report:()=>doctor(dir,at,issuer),
    disk:()=>Object.fromEntries(fs.readdirSync(dir).map(f=>[f,fs.readFileSync(path.join(dir,f))]))};
}

test('small refill recovery across midnight preserves both minima and verifies its rollback pair',async t=>{
  const f=await fixture(t,{grant:true});
  const before=f.disk(),preview=await f.run();
  assert.deepEqual(f.disk(),before);
  assert.deepEqual([preview.previousDayUsed,preview.baseline,preview.low,preview.used,preview.left],[6,97,93,4,11]);
  const {saved}=await f.run(preview.confirmation);
  assert.equal(doctor(saved,f.now()).daily.status,'uninitialized');
  assert.equal(cached(saved).day.low,97);
  assert.equal(cached(saved).state.windows[weekly].resetsAt,old);
  const r=f.report();
  assert.equal(r.health,'healthy');
  assert.deepEqual([r.daily.resetCheck,r.daily.used,r.daily.low,r.daily.sharedGrant],[undefined,4,93,null]);
  await f.poll(4100,96);
  assert.equal(f.report().daily.used,4);
  await f.poll(4200,91);
  assert.equal(f.report().daily.used,6);
  await assert.rejects(f.run(preview.confirmation));
});
test('same-day small refill carries prior spend and keeps current grants and observed lows',async t=>{
  const f=await fixture(t,{overnight:false,opening:99,grant:true});
  const preview=await f.run();
  assert.deepEqual([preview.used,preview.left],[9,16]);
  await f.run(preview.confirmation);
  const r=f.report().daily;
  assert.deepEqual([r.earlyReset.priorLow,r.low,r.used,r.sharedGrant],[97,94,9,25]);
  assert.equal(r.accounting.scope,'provisional');
});
test('incomplete, conflicting or unauthenticated evidence never changes the ledger',async t=>{
  const f=await fixture(t),before=f.disk();
  for(const mutate of [
    x=>{x.timeZone='Asia/Tokyo';},x=>x.observations.splice(3),
    x=>{x.observations[0].accountId='other';},x=>{delete x.observations[1].account;},
    x=>{x.observations[0].remaining=99;},x=>{x.observations[1].at=start+14999;},
    x=>{x.observations[2].account='different';},x=>{x.observations[3].reset++;},
    x=>{x.observations[3].remaining--;},x=>{x.observations[2].at=start+60000;},
    x=>{x.observations[4].at+=3600000;},x=>{x.observations[4].remaining=-1;}
  ]){
    const proof=structuredClone(f.evidence);
    mutate(proof);
    await assert.rejects(f.run(undefined,proof));
  }
  for(const raw of [sample(95,next,'other'),sample(95,next,null),sample(95,next+1),{},sample(95,old)]){
    await assert.rejects(f.run(undefined,f.evidence,{read:()=>raw}));
  }
  await assert.rejects(f.run(undefined,f.evidence,{wait:()=>{}}));
  assert.deepEqual(f.disk(),before);
});
test('changed preview, expired consent and mixed epochs fail closed',async t=>{
  const f=await fixture(t),before=cached(f.dir),{confirmation}=await f.run();
  await assert.rejects(f.run('123.bad'));
  await assert.rejects(f.run(confirmation,f.evidence,{read:()=>sample(90)}));
  const edited=structuredClone(f.evidence);
  edited.observations[1].at++;
  await assert.rejects(f.run(confirmation,edited));
  f.tick(300001);
  await assert.rejects(f.run(confirmation));
  assert.deepEqual(cached(f.dir),before);
  assert.deepEqual(fs.readdirSync(f.root),['data']);
  await f.poll(4500,97,next+1);
  await f.poll(4520,96);
  f.tick(20000);
  await assert.rejects(f.run());
});
test('never discard blocked lows, race another writer or recover from a damaged pair',async t=>{
  const f=await fixture(t,{priorLow:91});
  const preview=await f.run();
  assert.equal(preview.previousDayUsed,12);
  await f.poll(4000,90);
  f.tick(20000);
  await assert.rejects(f.run(preview.confirmation));
  const again=await f.run();
  assert.equal(again.low,90);
  fs.writeFileSync(path.join(f.dir,'daily-recovery.json'),'{}');
  await assert.rejects(f.run(again.confirmation));
  assert.equal(cached(f.dir).day.reset,old);
  assert.deepEqual(fs.readdirSync(f.root),['data']);
});
test('conflicting identity, restored records and incomplete sign-in block recovery',async t=>{
  const f=await fixture(t);
  const {confirmation}=await f.run();
  const flags={accountObserved:true,bucketObserved:true,failed:false};
  for(const bad of [{accountObserved:false},{bucketObserved:false},{failed:true},{recovered:true}]){
    cached(f.dir,r=>Object.assign(r,flags,bad));
    await assert.rejects(f.run(confirmation));
  }
  cached(f.dir,r=>{delete r.recovered;r.state.account='other';});
  await assert.rejects(f.run(confirmation));
  assert.deepEqual(fs.readdirSync(f.root),['data']);
});
test('a rejected SQLite update leaves the original ledger and recovery copy intact',async t=>{
  const f=await fixture(t);
  const db=new DatabaseSync(path.join(f.dir,'shadow.sqlite'));
  try{
    db.exec("CREATE TRIGGER refuse BEFORE UPDATE ON cache BEGIN SELECT RAISE(ABORT,'fixture refusal'); END");
  }finally{db.close();}
  const before=cached(f.dir),copy=path.join(f.dir,'daily-recovery.json'),bytes=fs.readFileSync(copy);
  const {confirmation}=await f.run();
  await assert.rejects(f.run(confirmation),/fixture refusal/);
  assert.deepEqual(cached(f.dir),before);
  assert.deepEqual(fs.readFileSync(copy),bytes);
});
test('a pre-diagnostic ledger still needs two fresh reads and cannot refund a lower live sample',async t=>{
  const f=await fixture(t);
  cached(f.dir,r=>{delete r.state.windows[weekly].smallRefill;});
  const pair=()=>{
    let count=0;
    return {read:()=>{
      const raw=sample(count++?95:80);
      raw.rateLimits.secondary={windowDurationMins:300,usedPercent:98,resetsAt:next};
      raw.rateLimits.credits={hasCredits:true,unlimited:false,balance:'24'};
      return raw;
    }};
  };
  const preview=await f.run(undefined,f.evidence,pair());
  assert.equal(preview.left,0);
  await f.run(preview.confirmation,f.evidence,pair());
  const result=f.report().daily;
  assert.deepEqual([result.used,result.low,result.status],[17,80,'limit-reached']);
  const {state}=cached(f.dir);
  assert.equal(state.windows['codex:300'],undefined);
  assert.deepEqual(state.credits,{});
});
