import {createHash} from 'node:crypto';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {DatabaseSync} from 'node:sqlite';
import {readSnapshot} from '../src/snapshot.mjs';
import child from 'node:child_process';
import {observe,doctor,changeAllowance,requestPolicy} from '../src/plugin.mjs';

const id='sandbox-owner',base=Date.parse('2026-12-14T15:30Z'),reset=base/1000+604800;
const event={hook_event_name:'UserPromptSubmit',session_id:id};
function fixture(t){
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'fuel-fixture-'));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true,maxRetries:3}));
  const active={id:'fuel-guard-preview@fixture',version:'0.7.8',data:dir};
  const send=(prompt,extra={},now=base,target=active)=>observe({...event,prompt,...extra},{dir,now:()=>now,active:target,
    deliver:async()=>{},read:async()=>({rateLimits:{limitId:'codex',planType:'pro',
      primary:{windowDurationMins:10080,usedPercent:30,resetsAt:reset}}})});
  const report=(body,at=base)=>doctor(dir,at,id,body?{proposal:{active,body}}:{});
  return {dir,active,send,report};
}
test('exact user confirmation is single-use, time-limited and bound to profile and thread',async t=>{
  const {report,send,active}=fixture(t);
  await send('hello');
  const {confirmation}=report('creditStep=8').preview;
  assert.equal(report().settings.creditStep,25);
  for(const patch of [{session_id:'another-chat'},{agent_id:'other-worker'},{permission_mode:'plan'},
    {thread_id:'another-chat'},{hook_event_name:'PostToolUse'}])await send(confirmation,patch);
  for(const text of ['please '+confirmation,confirmation+'\n\n',confirmation.replace('=8','=7')])await send(text);
  await send(confirmation,{},base,{...active,id:'fuel-guard-preview@elsewhere'});
  assert.equal(report().settings.creditStep,25);
  assert.match((await send(confirmation)).advice.join(),/accepted/);
  assert.equal(report().settings.creditStep,8);
  assert.match((await send(confirmation,{},base+1)).advice.join(),/rejected/);
  const expired=report('creditStep=10',base+1).preview.confirmation;
  await send(expired,{},base+300001);
  assert.equal(report(undefined,base+300001).settings.creditStep,8);
});
test('invalid or stale requests cannot grant spending, write paths or overwrite a newer policy',async t=>{
  const {dir,send,report}=fixture(t);
  await send('hello');
  for(const s of ['creditStep=0','override 100','dailyLimit=off; dir','path=foo','weeklyThresholds=5,5'])
    assert.equal(report(s).preview,undefined);
  const p=report('dailyLimit=15').preview;
  changeAllowance(dir,{operation:'configure',issuer:id,authorized:true,date:report().daily.date,changes:{creditStep:11}},base);
  await send(p.confirmation);
  assert.equal(report().settings.dailyLimit,null);
  assert.equal(report('creditStep=13',base+100000).preview,undefined);
});
test('daily opt-in stays unverified until a separate validated reconciliation',async t=>{
  const {report,send}=fixture(t);
  await send('hello');
  await send(report('dailyLimit=15').preview.confirmation);
  assert.equal(report().daily.left,null);
  await send(report('reconcile baseline=74 used=4 reset='+reset+' low=70').preview.confirmation);
  assert.equal(report().daily.left,11);
  assert.equal(report('reconcile baseline=74 used=0 reset='+reset+' low=70').preview,undefined);
});
test('temporary read includes committed WAL frames and removes the copy',t=>{
  const {dir}=fixture(t);
  const db=new DatabaseSync(path.join(dir,'shadow.sqlite'));
  let tmp;
  try{
    db.exec('pragma journal_mode=wal; create table fixture(n); insert into fixture values(77)');
    const value=readSnapshot(dir,copy=>{
      tmp=copy;
      const reader=new DatabaseSync(path.join(copy,'shadow.sqlite'),{readOnly:true});
      try{return reader.prepare('select n from fixture').get().n;}finally{reader.close();}
    });
    assert.equal(value,77);
    assert.ok(!fs.existsSync(tmp));
    assert.throws(()=>readSnapshot(dir,copy=>{
      tmp=copy;
      db.exec('insert into fixture values(42)');
    }),/concurrent update/);
    assert.ok(!fs.existsSync(tmp));
  }finally{db.close();}
});
test('snapshot preserves the account, rejects conflicts and refuses active rollback journals',async t=>{
  const {dir,report,send}=fixture(t);
  await send('hello');
  const snap=()=>readSnapshot(dir,copy=>doctor(copy,base,id));
  assert.deepEqual(snap().daily,report().daily);
  const day={date:'wrong'};
  fs.writeFileSync(path.join(dir,'daily-recovery.json'),JSON.stringify({day,
    digest:createHash('sha256').update(JSON.stringify(day)).digest('hex')}));
  assert.equal(snap().recovery,'conflict');
  fs.writeFileSync(path.join(dir,'shadow.sqlite-journal'),'fixture');
  assert.throws(snap,/journal/);
});

test('advisory timestamps persist per handler, recipient and version only',async t=>{
  const {send,report,active,dir}=fixture(t);
  for(const hook_event_name of ['SessionStart','UserPromptSubmit','PostToolUse'])
    await send('hello',{hook_event_name});
  assert.deepEqual(report().observation.hookRuns,{id:active.id,version:active.version,
    sessionStart:base,userPromptSubmit:base,postToolUse:base});
  assert.equal(doctor(dir,base,'other-chat').observation.hookRuns,undefined);
  await send('hello',{},base+1,{...active,version:'0.7.9'});
  assert.deepEqual(report(undefined,base+1).observation.hookRuns,
    {id:active.id,version:'0.7.9',userPromptSubmit:base+1});
});

import {shareReport,summary} from '../src/diagnostics.mjs';

async function prepared(t,accountId='fixture-account'){
  const f=fixture(t);
  const send=(prompt,at=base,extra={},account=accountId,target=f.active)=>observe({...event,prompt,...extra},
    {active:target,dir:f.dir,now:()=>at,deliver:async()=>{},read:async()=>({accountId:account,rateLimits:{
      limitId:'codex',planType:'plus',primary:{windowDurationMins:300,usedPercent:30,resetsAt:reset},
      secondary:{windowDurationMins:10080,usedPercent:30,resetsAt:reset}}})});
  const view=(body,at=base,kind='override',who=id)=>doctor(f.dir,at,who,{proposal:{active:f.active,body,kind}});
  await send('hello');
  await send(f.report('dailyLimit=15').preview.confirmation);
  await send(f.report('reconcile baseline=74 used=4 reset='+reset+' low=70').preview.confirmation);
  // Fake the OS process only. No production environment or CLI approval switch.
  const display=process.env.DISPLAY;
  process.env.DISPLAY=':fixture';
  t.after(()=>{if(display===undefined)delete process.env.DISPLAY;else process.env.DISPLAY=display;});
  let decision=()=>({status:0,stdout:'Approved'});
  t.mock.method(child,'spawnSync',(...args)=>decision(...args));
  const ask=(kind,body,at=base,who=id,clock=()=>at)=>requestPolicy(f.active,who,kind,body,clock);
  return {...f,send,view,ask,respond:fn=>decision=fn};
}

test('setup reads weekly-only and dual profiles without inventing history or applying cancelled edits',async t=>{
  const f=fixture(t);
  assert.equal(f.report().health,'unobserved');
  await f.send('hello');
  const first=summary(f.report());
  assert.equal(first.daily.left,null);
  assert.equal(first.coverage.fiveHour,'not-applicable');
  assert.equal(first.coverage.credits,'unavailable');
  assert.equal(f.report('dailyLimit=15').preview.after.dailyLimit,15);
  assert.deepEqual(summary(f.report()),first);
  const g=await prepared(t);
  assert.equal(g.report().coverage.fiveHour,'fresh');
  assert.equal(g.report().daily.left,11);
  await g.ask('limit','19');
  assert.equal(g.report().daily.limit,19);
  await g.ask('limit','off');
  assert.equal(g.report().daily.status,'disabled');
  await g.send(g.report('dailyLimit=15').preview.confirmation);
  assert.equal(g.report().daily.used,4);
});

test('a synthetic user prompt cannot authorize temporary spending or disable pacing',async t=>{
  const {view,report,send}=await prepared(t);
  for(const [kind,body] of [['override','shared 99'],['waiver','shared '+utc(base+60000)]]){
    const p=view(body,base+1,kind).preview;
    await send(p.confirmation??('Fuel Guard '+p.action+' '+body+' '+base+'-'+p.binding),base+1);
    assert.equal(report(undefined,base+1).daily.policyRevision,2);
    assert.equal(report(undefined,base+1).daily.status,'active');
  }
  assert.equal(report('dailyLimit=off',base+1).preview,undefined);
  assert.equal(report('dailyLimit=100',base+1).preview,undefined);
});

test('separate consent under lock survives a lost reply without a second approval',async t=>{
  const {ask,respond,report}=await prepared(t);
  let dialogs=0;
  respond(()=>{dialogs++;return {status:0,stdout:'Approved'};});
  const body='shared '+utc(base+3*86400000);
  await ask('waiver',body); // Discard the reply, as if the CLI closed after COMMIT.
  const saved=report().daily;
  assert.equal(saved.waivers[0].until,base+3*86400000);
  await assert.rejects(ask('waiver',body));
  assert.equal(dialogs,1);
  assert.deepEqual(report().daily,saved);
});

test('desktop approvals preserve masked grants, issuer-only revoke and no duplicate submission',async t=>{
  const {ask,report,view,dir}=await prepared(t);
  assert.equal(report('thread 18').preview,undefined);
  const p=view('thread floor=54').preview;
  assert.equal(p.after.grant,20);
  assert.equal(p.after.floor,54);
  assert.equal(p.before.limit,15);
  assert.equal(p.confirmation,undefined);
  await ask('override','thread floor=54');
  const status=()=>summary(report()).daily;
  assert.equal(status().policyRevision,p.revision);
  assert.equal(status().threadGrant,20);
  assert.equal(doctor(dir,base,'other-chat').daily.limit,15);
  await assert.rejects(ask('override','thread 20'));
  const shared=view('shared 18').preview;
  assert.equal(shared.after.limit,20);
  assert.equal(shared.scopeFloor,56);
  await ask('override','shared 18');
  assert.equal(doctor(dir,base,'other-chat').daily.limit,18);
  await assert.rejects(ask('override','shared revoke',base,'other-chat'));
  await ask('override','thread revoke');
  await assert.rejects(ask('override','thread revoke'));
  assert.equal(status().limit,18);
  assert.equal(status().used,4);
  assert.equal(status().sharedGrant,18);
});

test('cancel, missing GUI, timeout, stale account and concurrent policy edits fail closed',async t=>{
  const {ask,respond,report,dir,send}=await prepared(t);
  for(const reply of [{status:1},{status:null,signal:'SIGTERM'},{status:0,error:Error('timeout')}]){
    respond(()=>reply);
    await assert.rejects(ask('override','shared 18'),/Cancelled/);
  }
  respond(()=>({status:0,stdout:'Approved'}));
  let i=0;
  await assert.rejects(ask('override','shared 18',base,id,()=>i++?base+300000:base),/expired/);
  respond(()=>{
    changeAllowance(dir,{operation:'configure',issuer:id,authorized:true,date:report().daily.date,changes:{creditStep:8}},base);
    return {status:0,stdout:'Approved'};
  });
  await assert.rejects(ask('override','shared 18'),/changed/);
  assert.equal(report().daily.limit,15);
  await send('refresh',base+16000,{},null);
  await assert.rejects(ask('override','shared 19',base+16000));
  await send('refresh',base+32000,{},'different-account');
  await assert.rejects(ask('override','shared 19',base+32000));
  assert.equal(report(undefined,base+32000).daily.overrides.length,0);
});

test('targeted test waits for main tool boundary, never replays or changes the real ledger',async t=>{
  const {send,view,report,dir}=await prepared(t);
  const day=report().daily;
  const p=view('',base,'test').preview;
  const tool={hook_event_name:'PostToolUse'};
  await send(p.confirmation,base,{agent_id:'worker-agent'});
  assert.equal(report().deliveryTest.output,'none');
  await send(p.confirmation);
  for(const extra of [{agent_id:id},{session_id:'other-chat'},{thread_id:'other-chat'}])
    assert.doesNotMatch((await send('',base,{...tool,...extra})).advice.join(),/SYNTHETIC/);
  assert.equal(report().deliveryTest.output,'armed');
  assert.match((await send('',base,tool)).advice.join(),/SYNTHETIC.*Delivery receipt/);
  await send(p.confirmation);
  assert.doesNotMatch((await send('',base,tool)).advice.join(),/SYNTHETIC/);
  assert.deepEqual(report().deliveryTest,{output:'written',receipt:'unverified'});
  assert.deepEqual(report().daily,day);
  assert.equal(doctor(dir,base,'other-chat').deliveryTest.output,'none');
  await send('new',base+310000);
  await send(view('',base+310000,'test').preview.confirmation,base+310000);
  assert.doesNotMatch((await send('',base+610000,tool)).advice.join(),/SYNTHETIC/);
  assert.equal(report(undefined,base+610000).deliveryTest.output,'expired');
});

test('share report reconstructs a fixed schema even with hostile nested content',()=>{
  const secret='private-id /home/private token=secret 123.45 '+ 'e'.repeat(64);
  const r=shareReport({health:secret,reason:secret,history:[secret],balance:123.45,credits:[{balance:secret}],
    installation:{id:secret,version:'0.7.12'},runtime:{platform:'linux',arch:'x64',version:secret,source:'external'},
    daily:{overrides:[{issuer:secret}]},deliveryTest:{output:'written',receipt:secret},coverage:{weekly:'fresh'},
    hooks:{cliVersion:secret,reason:secret,handlers:[{event:'postToolUse',activity:'fresh',status:secret,savedTrust:secret}]}});
  assert.deepEqual(r,{health:'unknown',platform:'linux',arch:'x64',plugin:'0.7.12',node:'unknown',cli:'unknown',
    runtime:'external',weekly:'fresh',fiveHour:'unknown',credits:'unknown',recovery:'unknown',enumeration:'unknown',
    test:'written',receipt:'unverified',handlers:['sessionStart','userPromptSubmit','postToolUse'].map(event=>({
      event,live:'unknown',saved:'unknown',activity:event==='postToolUse'?'fresh':'unknown'}))});
});

test('a confirmation issued one second before local midnight cannot extend the next day',async t=>{
  const {send,view,report,ask}=await prepared(t);
  const midnight=new Date(base);
  midnight.setHours(24,0,0,0);
  const before=midnight.getTime()-1000;
  await send('fresh sample',before);
  const p=view('thread 25',before).preview;
  assert.ok(p.expiresAt>before+2000);
  let n=0;
  await assert.rejects(ask('override','thread 25',before,id,()=>n++?before+2000:before));
  await send('new day',before+2000);
  const d=report(undefined,before+2000).daily;
  assert.notEqual(d.date,p.day);
  assert.equal(d.limit,15);
  assert.deepEqual(d.overrides,[]);
});

test('a failed test output cannot cause duplicate delivery on retry',async t=>{
  const {send,view,report,dir,active}=await prepared(t);
  await send(view('',base,'test').preview.confirmation);
  const tool={hook_event_name:'PostToolUse'};
  let writes=0;
  await assert.rejects(observe({...event,...tool},{dir,active,now:()=>base,deliver:async output=>{
    assert.match(output.hookSpecificOutput.additionalContext,/SYNTHETIC/);
    writes++;
    throw Error('lost stdout');
  }}),/lost stdout/);
  assert.equal(writes,1);
  assert.doesNotMatch((await send('',base,tool)).advice.join(),/SYNTHETIC/);
  assert.equal(report().deliveryTest.output,'uncertain');
});

const utc=ms=>new Date(ms).toISOString().replace('.000Z','Z');

test('waivers require explicit approval, verified account, exact scope and issuer',async t=>{
  const {ask,view,report,respond}=await prepared(t);
  const body='shared '+utc(base+60000);
  for(const invalid of ['shared forever','thread withdraw','shared '+utc(base),
    'thread 2026-02-31T22:00:00Z','worker '+utc(base+50000)])
    await assert.rejects(ask('waiver',invalid));
  await ask('override','thread 19');
  const p=view(body,base,'waiver').preview;
  assert.equal(p.confirmation,undefined);
  respond((exe,args,opts)=>{
    const text=opts.env.FG_MESSAGE??args.join(' ');
    assert.match(text,/All chats and workers/);
    assert.ok(text.includes(p.until)&&text.includes(id));
    assert.ok(path.isAbsolute(exe));
    assert.equal(opts.stdio[0],'ignore');
    return {status:0,stdout:'Approved'};
  });
  await ask('waiver',body);
  await assert.rejects(ask('waiver',body));
  assert.equal(report().daily.status,'waived');
  await assert.rejects(ask('waiver','shared withdraw',base,'another-chat'));
  await ask('waiver','shared withdraw');
  const after=report().daily;
  assert.equal(after.status,'active');
  assert.equal(after.limit,19);
  assert.equal(after.policyRevision,p.revision+1);
  assert.equal(after.used,4);
});

test('thread waiver survives recovery, continues metering and stops exactly at expiry',async t=>{
  const {ask,report,dir,active}=await prepared(t);
  const until=base+86460000;
  await ask('waiver','thread '+utc(until),base+1);
  assert.equal(doctor(dir,base+1,'another-chat').daily.status,'active');
  fs.unlinkSync(path.join(dir,'shadow.sqlite'));
  await observe(event,{dir,active,now:()=>base+20000,deliver:async()=>{},read:async()=>({
    accountId:'fixture-account',rateLimits:{limitId:'codex',planType:'pro',
      primary:{windowDurationMins:10080,usedPercent:45,resetsAt:reset}}})});
  await observe(event,{dir,active,now:()=>until-32000,deliver:async()=>{},read:async()=>({accountId:'fixture-account',rateLimits:{limitId:'codex',planType:'pro',primary:{windowDurationMins:10080,usedPercent:26,resetsAt:reset}}})});
  await observe(event,{dir,active,now:()=>until-1000,deliver:async()=>{},read:async()=>({accountId:'fixture-account',rateLimits:{limitId:'codex',planType:'pro',primary:{windowDurationMins:10080,usedPercent:45,resetsAt:reset}}})});
  const d=report(undefined,until-1).daily;
  assert.equal(d.status,'waived');
  assert.equal(d.used,19);
  assert.equal(d.left,0);
  assert.equal(report(undefined,until).daily.status,'limit-reached');
  assert.equal(report(undefined,until).daily.used,19);
  assert.equal(JSON.stringify(shareReport(report(undefined,until-1))).includes('waiv'),false);
});

test('shared waiver reaches workers once, preserves quota alerts and restores guidance after withdrawal',async t=>{
  const {ask,send,dir,active,report}=await prepared(t);
  const text=x=>x.advice.join('\n');
  await ask('waiver','shared '+utc(base+60000));
  assert.match(text(await send('ordinary',base+1)),/shared daily waiver active/);
  assert.equal(report('dailyLimit=off',base+1).preview,undefined);
  const worker={agent_id:'worker-thread'};
  assert.match(text(await send('ordinary',base+2,worker)),/daily waiver active/);
  assert.doesNotMatch(text(await send('ordinary',base+3,worker)),/daily waiver active/);
  const low=(at,extra={})=>observe({...event,...extra},{dir,active,now:()=>base+at,deliver:async()=>{},
    read:async()=>({accountId:'fixture-account',rateLimits:{limitId:'codex',planType:'plus',
      primary:{windowDurationMins:300,usedPercent:81,resetsAt:reset},
      secondary:{windowDurationMins:10080,usedPercent:50,resetsAt:reset}}})});
  const alert=text(await low(16000));
  assert.match(alert,/5-hour/);
  assert.doesNotMatch(alert,/daily waiver active|points left/);
  await ask('waiver','shared withdraw',base+16000);
  const result=text(await low(16001));
  assert.match(result,/0 points left.*Honor existing user authorization/);
  assert.equal(report(undefined,base+16001).daily.used,24);
  assert.match(text(await low(16002,worker)),/0 points left/);
  assert.doesNotMatch(text(await low(16003,worker)),/points left/);
});

test('an exhausted recipient is reminded once after waiver expiry even if previously warned',async t=>{
  const {send,ask,report}=await prepared(t);
  await send(report('dailyLimit=4').preview.confirmation);
  await ask('waiver','thread '+utc(base+30000));
  await send('ordinary',base+1);
  assert.match((await send('other',base+2,{session_id:'other-thread'})).advice.join(),/0 points left/);
  assert.doesNotMatch((await send('before',base+29999)).advice.join(),/points left/);
  assert.match((await send('after',base+30000)).advice.join(),/0 points left.*Ask only if/);
  assert.doesNotMatch((await send('again',base+30001)).advice.join(),/points left/);
});

test('gap rehearsal signs the scenario, coalesces 21 to 4 and records only synthetic output',async t=>{
  const {send,view,report}=await prepared(t);
  const before=report(),p=view('gap',base,'test').preview;
  assert.match(p.confirmation,/^Fuel Guard test gap /);
  assert.equal(view('extra',base,'test').preview,undefined);
  await send(p.confirmation.replace(' gap',''));
  assert.equal(report().deliveryTest.output,'none');
  await send(p.confirmation);
  const tool={hook_event_name:'PostToolUse'};
  for(const wrong of [{agent_id:'other-worker'},{session_id:'other-chat'}]){
    assert.doesNotMatch((await send('',base,{...tool,...wrong})).advice.join(),/SYNTHETIC/);
  }
  const out=(await send('',base,tool)).advice.filter(x=>x.includes('SYNTHETIC'));
  assert.equal(out.length,1);
  assert.match(out[0],/21% to 4%.*checkpoint.*Delivery receipt/i);
  assert.doesNotMatch((await send('',base,tool)).advice.join(),/SYNTHETIC/);
  const after=report();
  assert.deepEqual(after.daily,before.daily);
  assert.deepEqual(after.windows,before.windows);
  assert.deepEqual(after.history,before.history);
  assert.equal(after.deliveryTest.scenario,'gap');
  assert.equal(after.deliveryTest.output,'written');
  assert.equal(after.deliveryTest.receipt,'unverified');
  assert.equal(after.observation.runtimeMode,'unknown');
});
for(const ending of ['\n','\r\n']){
  const suffix=JSON.stringify(ending);
  test('save and reconcile once with a single terminal '+suffix,async t=>{
    const {send,report,active}=fixture(t);
    await send('hello');
    const p=report('dailyLimit=off creditStep=5 weeklyThresholds=30,5').preview.confirmation;
    for(const extra of [' ','\t','\r','\n\n','\r\n\n','\n\r\n','\r\n\r\n','\nextra','\n'+p,'\u2028','\u200b']){
      await send(p+extra);
    }
    for(const prefix of [' ','\n','> ','\uFEFF'])await send(prefix+p+ending);
    for(const extra of [{agent_id:'other-worker'},{permission_mode:'plan'},{session_id:'another-chat'}])
      await send(p+ending,extra);
    await send(p+ending,{},base,{...active,version:'wrong'});
    await send(p.replace('creditStep=5','creditStep=6')+ending);
    assert.equal(report().settings.creditStep,25);
    assert.match((await send(p+ending)).advice.join(),/accepted/);
    assert.equal(report().settings.creditStep,5);
    assert.deepEqual(report().settings.weeklyThresholds,[30,5]);
    const at=base+16000;
    assert.match((await send(p,{},at)).advice.join(),/rejected/);
    for(const body of ['dailyLimit=15','reconcile baseline=74 used=4 reset='+reset+' low=70']){
      const line=report(body,at).preview.confirmation;
      assert.match((await send(line+ending,{},at)).advice.join(),/accepted/);
      assert.match((await send(line+ending,{},at)).advice.join(),/rejected/);
    }
    assert.equal(report(undefined,at).daily.used,4);
    await send(report('creditStep=7',at).preview.confirmation+ending,{},at+300000);
    assert.equal(report(undefined,at+300000).settings.creditStep,5);
  });

  for(const body of ['','gap'])test('test '+(body||'standard')+' arms once with '+suffix,async t=>{
    const {send,view}=await prepared(t);
    const p=view(body,base,'test').preview.confirmation;
    await send(p+ending+ending);
    assert.match((await send(p+ending)).advice.join(),/Test armed/);
    assert.match((await send(p)).advice.join(),/rejected/);
    const tool=()=>send('',base+1,{hook_event_name:'PostToolUse'});
    assert.match((await tool()).advice.join(),/synthetic/i);
    assert.doesNotMatch((await tool()).advice.join(),/synthetic/i);
  });

  test('retired temporary tokens cannot authorize with '+suffix,async t=>{
    const {send,report}=await prepared(t);
    for(const action of ['grant','revoke','waive','withdraw']){
      const line='Fuel Guard '+action+' shared 20 '+base+'-'+'1'.repeat(24);
      for(const tail of ['',ending])assert.match((await send(line+tail,base+1)).advice.join(),/No permission changed/);
    }
    assert.equal(report(undefined,base+1).daily.policyRevision,2);
  });
}

test('failed confirmation output preserves metering but never grants permission',async t=>{
  const {view,dir,active,report}=await prepared(t);
  const prompt='Fuel Guard grant thread floor=54 '+base+'-'+'a'.repeat(24);
  await assert.rejects(observe({...event,prompt},{dir,active,now:()=>base+16000,
    read:async()=>({accountId:'fixture-account',rateLimits:{limitId:'codex',planType:'plus',
      primary:{windowDurationMins:300,usedPercent:35,resetsAt:reset},
      secondary:{windowDurationMins:10080,usedPercent:30,resetsAt:reset}}}),
    deliver:async output=>{
      assert.match(output.hookSpecificOutput.additionalContext,/No permission changed/);
      throw Error('permission output lost');
    }}),/permission output lost/);
  const current=report(undefined,base+16000).daily;
  assert.equal(report(undefined,base+16000).windows.find(w=>w.minutes===300).remaining,65);
  assert.equal(current.used,4);
  assert.equal(current.limit,15);
  assert.equal(current.threadGrant,null);
});
