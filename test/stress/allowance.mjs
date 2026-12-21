// Explicit stress suite. All clock, quota, identity and database inputs are private fixtures.
// Child processes exercise the plugin without booting a nested test runner.
const test=process.argv[2]?.startsWith('{')?null:(await import('node:test')).default;
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {spawn} from 'node:child_process';
import {DatabaseSync} from 'node:sqlite';
import {setTimeout as wait} from 'node:timers/promises';
import {observe,doctor,changeAllowance} from '../../src/plugin.mjs';
import {Guard} from '../../src/core.mjs';
import {daily,track,dailyWarning,localDay} from '../../src/allowance.mjs';

if(process.env.TZ!=='UTC')process.env.TZ='UTC';
const base=Date.parse('2026-12-13T12:00Z'),reset=base/1000+604800;
const raw=(n,r=reset)=>({rateLimits:{limitId:'codex',planType:'prolite',
  primary:{usedPercent:100-n,windowDurationMins:10080,resetsAt:r}}});
const hook=id=>({session_id:id,hook_event_name:'PostToolUse'});
const root='fixture-root';
function temp(t){
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'fg-stress-'));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true,maxRetries:3}));
  return dir;
}
const sample=(dir,n,at,id=root)=>observe(hook(id),{dir,initialize:true,now:()=>at,read:async()=>raw(n)});
const file=dir=>path.join(dir,'shadow.sqlite');
function child(dir,args){
  const start=performance.now();
  return new Promise((resolve,reject)=>{
    const proc=spawn(process.execPath,[process.argv[1],JSON.stringify(args)],{
      env:{...process.env,PLUGIN_DATA:dir,CODEX_HOME:dir,CODEX_THREAD_ID:args.id},
      stdio:['ignore','pipe','pipe'],windowsHide:true,timeout:8000});
    let out='',err='';
    proc.stdout.on('data',x=>out+=x);
    proc.stderr.on('data',x=>err+=x);
    proc.on('error',reject);
    proc.on('close',code=>{
      if(code!==0)return reject(Error('Child '+code+' '+err));
      try{resolve({...JSON.parse(out),ms:Math.round(performance.now()-start)});}catch(e){reject(e);}
    });
  });
}

async function worker({id,n,at,action,delay=350}){
  const dir=process.env.PLUGIN_DATA;
  const delivered=[];
  const started=performance.now();let beforeRead=0;
  try{
    if(action==='override'){
      changeAllowance(dir,{date:'2026-12-13',scope:'thread',issuer:id,authorized:true,limit:20},at);
    }else{
      await observe(hook(id),{dir,now:()=>at,read:async()=>{
        beforeRead=Math.round(performance.now()-started);
        if(action==='crash')process.exit(23);
        fs.appendFileSync(path.join(dir,'reads'),'x');
        await wait(delay);
        return raw(n);
      },deliver:async x=>delivered.push(x.hookSpecificOutput.additionalContext)});
    }
    console.log(JSON.stringify({id,delivered,beforeRead,workerMs:Math.round(performance.now())}));
  }catch(e){console.log(JSON.stringify({id,error:e.message}));}
}
if(process.argv[2]?.startsWith('{')){
  await worker(JSON.parse(process.argv[2]));
}else{
test('replay 10080 minute samples across a weekly reset with jitter and 32 competing sessions',()=>{
  const g=new Guard(),record={};
  let expected=0,day=-1,last=100,low=100,seed=4021,alerts=0;
  const seen=new Map();
  for(let i=0;i<10080;i++){
    const now=base+i*60000;
    seed=(Math.imul(seed,1664525)+1013904223)>>>0;
    if(i===5040){last=low=100;}
    if(seed%53===0)last=Math.max(0,last-1);
    const n=Math.min(100,last+(i%29===0?1:0));
    if(day!==Math.floor(now/86400000)){
      day=Math.floor(now/86400000);expected=0;low=n;seen.clear();
    }
    if(n<low){expected+=low-n;low=n;}
    const epoch=base/1000+(i<5040?5040:15120)*60;
    g.update(raw(n,epoch+i%11),now);
    track(record,g.state,now,true);
    const id='fixture-'+(i%32),d=daily(record,g.state,now,id);
    assert.equal(d.used,expected,'sample '+i);
    assert.equal(d.left,Math.max(0,15-expected));
    const a=dailyWarning(record,g.state,now,id);
    const stage=expected>=15?0:expected>=13?2:expected>=10?5:undefined;
    if(stage!==seen.get(id)){assert.equal(a?.threshold,stage);seen.set(id,stage);alerts++;}
    else assert.equal(a,undefined);
  }
  console.log({alerts});
});
test('24 simultaneous hooks, repeated identities, scoped overrides and a single shared refresh',async t=>{
  const dir=temp(t);
  await sample(dir,69,base);
  const round=async(n,at,action)=>{
    const rows=await Promise.all(Array.from({length:24},(_,i)=>child(dir,{id:'fixture-'+(i%12),n,at,action})));
    const times=rows.map(r=>r.ms).sort((a,b)=>a-b);
    console.log({action,n,p95:times[22],max:times[23],errors:rows.filter(r=>r.error).length});
    assert.deepEqual(rows.filter(r=>r.error),[]);
    assert.ok(times[23]<3000,'hook exceeded 3s');
    return rows.flatMap(r=>r.delivered.map(text=>({id:r.id,text})));
  };
  for(const [index,n] of [59,56,54].entries()){
    const at=base+20000*(index+1);
    const messages=await round(n,at);
    assert.equal(messages.length,12);
    assert.equal(new Set(messages.map(x=>x.id)).size,12);
    assert.ok(messages.every(x=>x.text.includes((n-54)+' points left')));
    assert.equal(doctor(dir,at).daily.used,69-n);
  }
  assert.equal(fs.readFileSync(path.join(dir,'reads'),'utf8'),'xxx');
  await round(54,base+61000,'override');
  assert.equal(doctor(dir,base+61000).daily.overrides.length,12);
  assert.equal(doctor(dir,base+61000,root).daily.left,0);
  assert.equal(doctor(dir,base+61000,'fixture-3').daily.left,5);
});
test('abrupt process exit inside refresh releases writer and preserves prior daily baseline',async t=>{
  const dir=temp(t);
  await sample(dir,69,base);
  await assert.rejects(child(dir,{action:'crash',id:root,at:base+20000}),/Child 23/);
  await sample(dir,54,base+40000);
  assert.equal(doctor(dir,base+40000).daily.used,15);
});
test('long-lived SQLite reader during a crossing does not cause duplicate delivery',async t=>{
  const dir=temp(t);
  await sample(dir,69,base);
  const db=new DatabaseSync(file(dir));
  db.exec('BEGIN; SELECT * FROM cache');
  const log=[];
  const send=()=>observe(hook(root),{dir,now:()=>base+20000,read:async()=>raw(54),deliver:async x=>log.push(x)});
  const release=wait(150).then(()=>db.close());
  let firstError;
  try{await send();}catch(e){firstError=e;}
  await release;
  await send();
  assert.equal(log.length,1);
  assert.equal(firstError,undefined);
});

test('upgrade a busy rollback journal without leaking output or losing grants',async t=>{
  const dir=temp(t);
  await sample(dir,69,base);
  changeAllowance(dir,{issuer:root,date:'2026-12-13',scope:'thread',authorized:true,limit:20},base);
  const reader=new DatabaseSync(file(dir));
  reader.exec('PRAGMA journal_mode=DELETE; BEGIN; SELECT * FROM cache');
  const out=[];
  const opts={dir,now:()=>base+20000,read:async()=>raw(54),deliver:async x=>out.push(x)};
  try{
    await assert.rejects(observe(hook(root),{...opts,budget:125}),/lock-timeout/);
    assert.equal(out.length,0);
  }finally{reader.close();}
  await observe(hook(root),opts);
  assert.equal(out.length,1);
  assert.equal(doctor(dir,base+20000,root).daily.left,5);
  assert.equal(doctor(dir,base+20000,'other-user').daily.left,0);
});

test('1,000 retained sessions, 32 overlapping requests, one cold refresh and 16 distinct warnings',async t=>{
  const dir=temp(t);
  await sample(dir,69,base);
  const db=new DatabaseSync(file(dir));
  try{
    const rec=JSON.parse(db.prepare('SELECT body FROM cache WHERE id=1').get().body);
    const g=new Guard(rec.state);
    for(let i=1;i<1000;i++)g.attach('retained-'+i,'plugin','hook',null,base);
    db.prepare('UPDATE cache SET body=? WHERE id=1').run(JSON.stringify(rec));
  }finally{db.close();}
  const at=base+30000;
  const rows=await Promise.all(Array.from({length:32},(_,i)=>child(dir,{id:'session-'+(i%16),n:54,at})));
  const times=rows.map(r=>r.ms).sort((a,b)=>a-b);
  console.log({retained:1000,p95:times[30],max:times[31],errors:rows.filter(r=>r.error).length});
  assert.deepEqual(rows.filter(r=>r.error),[]);
  const notices=rows.filter(r=>r.delivered.length);
  assert.equal(notices.length,16);
  assert.equal(new Set(notices.map(r=>r.id)).size,16);
  const cached=await Promise.all(Array.from({length:32},(_,i)=>child(dir,{id:'session-'+(i%16),n:20,at:at+1})));
  assert.ok(cached.every(r=>!r.error&&r.delivered.length===0));
  assert.equal(fs.readFileSync(path.join(dir,'reads'),'utf8'),'x');
  assert.equal(doctor(dir,at).daily.left,0);
  assert.ok(times[31]<3000);
});

test('calendar boundaries across UTC offsets, half-hour DST and repeated hours',()=>{
  const original=process.env.TZ;
  try{
    for(const zone of ['America/New_York','Europe/Berlin','Asia/Kathmandu','Australia/Lord_Howe','Pacific/Kiritimati','Pacific/Pago_Pago']){
      process.env.TZ=zone;
      assert.equal(new Intl.DateTimeFormat().resolvedOptions().timeZone,
        new Intl.DateTimeFormat('en',{timeZone:zone}).resolvedOptions().timeZone);
      for(const day of ['2026-03-08','2026-03-29','2026-04-05','2026-10-04','2026-10-25','2026-11-01']){
        const [y,m,d]=day.split('-').map(Number);
        const midnight=new Date(y,m-1,d).getTime();
        const end=new Date(y,m-1,d+1).getTime();
        assert.notEqual(localDay(midnight-1),day);
        assert.equal(localDay(midnight),day);
        assert.equal(localDay(end-1),day);
        assert.notEqual(localDay(end),day);
      }
    }
  }finally{process.env.TZ=original;}
});

test('5,000 retained sessions, 48 contenders and a slow refresh preserve all daily warnings',async t=>{
  const dir=temp(t);
  await sample(dir,69,base);
  const db=new DatabaseSync(file(dir));
  try{
    const rec=JSON.parse(db.prepare('SELECT body FROM cache WHERE id=1').get().body);
    const g=new Guard(rec.state);
    for(let i=1;i<5000;i++)g.attach('history-'+i,'plugin','hook',null,base);
    db.prepare('UPDATE cache SET body=? WHERE id=1').run(JSON.stringify(rec));
  }finally{db.close();}
  const at=base+20000;
  const rows=await Promise.all(Array.from({length:48},(_,i)=>child(dir,{
    id:'history-'+(i+1),n:54,at,delay:1400})));
  const times=rows.map(r=>r.ms).sort((a,b)=>a-b);
  const failed=rows.filter(r=>r.error);
  const report=doctor(dir,at);
  console.log('burst-ms',times[23],times[45],times.at(-1),Math.max(...rows.map(r=>r.workerMs??0)),
    failed.length,rows.filter(r=>r.delivered?.length===1).length,report.reliability?.today?.maxMs??0,
    report.reliability?.today?.failures?.['quota-timeout']??0,failed.filter(r=>r.error==='lock-timeout').length,Math.max(...rows.map(r=>r.beforeRead??0)));
  console.log({retained:5000,contenders:48,p95:times[45],max:times.at(-1),failures:failed.length,
    reasons:[...new Set(failed.map(r=>r.error))]});
  assert.equal(fs.readFileSync(path.join(dir,'reads'),'utf8'),'x');
  assert.equal(doctor(dir,at).daily.left,0);
  assert.equal(failed.length,0);
  assert.equal(rows.filter(r=>r.delivered.length===1).length,48);
  assert.ok(times.at(-1)<3000);
});

test('cache straddling midnight expires shared and thread overrides before the first new prompt',async t=>{
  const dir=temp(t),midnight=Date.parse('2026-12-14T00:00Z');
  await sample(dir,69,midnight-5000);
  for(const scope of ['thread','shared'])
    changeAllowance(dir,{issuer:root,date:'2026-12-13',scope,authorized:true,limit:25},midnight-3000);
  await sample(dir,55,midnight+1);
  const day=doctor(dir,midnight+2,root).daily;
  assert.deepEqual([day.baseline,day.used,day.limit,day.overrides.length],[55,0,15,0]);
});

test('simultaneous five-hour, weekly, credit and daily crossing coalesces and survives restart',async t=>{
  const dir=temp(t);
  const both=(used,balance)=>({rateLimits:{limitId:'codex',planType:'plus',
    primary:{usedPercent:used,windowDurationMins:300},secondary:{usedPercent:used,windowDurationMins:10080,resetsAt:reset},
    credits:{hasCredits:true,unlimited:false,balance}}});
  let clock=base;
  const messages=[];
  const send=data=>observe(hook(root),{dir,initialize:true,now:()=>clock,read:async()=>data,
    deliver:async x=>messages.push(x.hookSpecificOutput.additionalContext)});
  await send(both(50,'250.0000000001'));
  clock+=16000;
  await send(both(96,'249.9999999999'));
  clock+=16000;
  await send(both(96,'249.9999999999'));
  assert.equal(messages.length,1);
  for(const pattern of [/5-hour/,/Weekly/,/250-credit/,/0 points left/])assert.match(messages[0],pattern);
  assert.equal(doctor(dir,clock).daily.used,46);
});
}
