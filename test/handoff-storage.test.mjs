import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {Readable} from 'node:stream';
import {DatabaseSync} from 'node:sqlite';
import {createHash} from 'node:crypto';
import {observe,doctor,changeAllowance,deviceHandoff} from '../src/plugin.mjs';
import {readCode,HandoffError} from '../src/handoff.mjs';
import {shareReport,summary} from '../src/diagnostics.mjs';

process.env.TZ='UTC';
const base=Date.parse('2026-12-16T10:00Z'),reset=base/1000+600000,issuer='main-thread';
function quota(left,accountId='synthetic-account'){
  return {accountId,rateLimits:{limitId:'codex',planType:'pro',
    primary:{windowDurationMins:10080,usedPercent:100-left,resetsAt:reset}}};
}

const digest=file=>createHash('sha256').update(fs.readFileSync(file)).digest('hex');
function storage(t,role){
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'fg-'+role+'-'));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true,maxRetries:5}));
  const file=name=>path.join(dir,name);
  const active={id:'fuel-guard-preview@fixture',version:'0.8.1',data:dir};
  let at=base,left=80;
  const now=()=>at;
  const read=async()=>quota(left);
  const cmd=(command,code,confirm,opts)=>deviceHandoff(active,'handoff-'+command,code,confirm,{now,read,...opts});
  const poll=(ms,n,initialize=true)=>{
    at=base+ms;left=n;
    return observe({session_id:issuer,hook_event_name:'PostToolUse'},{dir,active,initialize,now,read,deliver:async()=>{}});
  };
  return {dir,file,active,cmd,now,read,poll,tick:ms=>{at+=ms;},
    change:more=>changeAllowance(dir,{issuer,scope:'thread',authorized:true,date:'2026-12-16',...more},at),
    report:()=>doctor(dir,at,issuer),
    disk:()=>Object.fromEntries(fs.readdirSync(dir).map(f=>[f,digest(file(f))]))};
}

async function pair(t){
  const a=storage(t,'A'),b=storage(t,'B');
  await a.poll(0,80);
  await a.poll(20000,72);
  await b.poll(10000,80);
  await b.poll(30000,74);
  return {a,b,code:await a.cmd('export')};
}

test('private stdin is bounded and refuses extra lines, filenames, non-ASCII and shell arguments',async()=>{
  const read=(...parts)=>readCode(Readable.from(parts.map(s=>Buffer.from(s))));
  assert.equal(await read('FG1.exam','ple.check\r','\n'),'FG1.example.check');
  for(const text of ['','A\nB','ü','A;B','../secret','A'.repeat(2049),' ok','OK\n\n'])
    await assert.rejects(read(text),HandoffError);
});

test('opt-in export and preview leave every file untouched. Missing response is verifiable without applying twice',async t=>{
  const {a,b,code}=await pair(t);
  const prior=a.disk(),local=b.disk();
  assert.equal(await a.cmd('export'),code);
  assert.deepEqual(a.disk(),prior);
  const p=await b.cmd('preview',code);
  assert.equal(p.after.used,8);
  assert.deepEqual(b.disk(),local);
  await assert.rejects(b.cmd('apply',code),/confirm/);
  await assert.rejects(b.cmd('apply',code,p.confirmation+'x'),/confirmation/);
  assert.deepEqual(b.disk(),local);
  assert.equal(b.report().daily.accounting.scope,'device-local');
  await b.cmd('apply',code,p.confirmation); // Deliberately discard the response.
  const d=summary(b.report()).daily;
  assert.equal(d.policyRevision,p.revision+1);
  assert.deepEqual(d.accounting,{scope:'reconciled-snapshot',lastReconciledAt:b.now(),
    sourceObservedAt:a.now(),additionalUsed:0});
  assert.equal(d.used,8);
  assert.equal(d.left,7);
  assert.equal((await b.cmd('preview',code)).status,'already-covered');
  await assert.rejects(b.cmd('apply',code,p.confirmation),/already committed/);
  assert.equal(b.report().daily.policyRevision,d.policyRevision);
  await b.poll(50000,70);
  assert.equal(b.report().daily.accounting.additionalUsed,2);
  assert.equal(b.report().daily.used,10);
  assert.doesNotMatch(JSON.stringify(shareReport(b.report())),/sourceObserved|FG1|handoff|reconcil|main-thread/);
  for(const file of fs.readdirSync(b.dir))
    assert.equal(fs.readFileSync(b.file(file)).includes(code),false);
});

test('a fresh reading is required again on apply, and concurrent local work invalidates consent',async t=>{
  const {b,code}=await pair(t);
  const {confirmation}=await b.cmd('preview',code);
  for(const read of [async()=>quota(74,null),async()=>quota(74,'another-account'),async()=>quota(71),
      async()=>{throw Error('never-emit-raw-reader-message');}]){
    await assert.rejects(b.cmd('apply',code,confirmation,{read}),e=>e instanceof HandoffError&&!/never-emit/.test(e.message));
  }
  const late=async()=>{
    await b.poll(50000,71);
    return quota(71);
  };
  await assert.rejects(b.cmd('apply',code,confirmation,{read:late}),/Stale/);
  assert.equal(b.report().daily.used,9);
  assert.equal(b.report().daily.accounting.lastReconciledAt,null);
  const p=await b.cmd('preview',code);
  b.change({limit:19});
  await assert.rejects(b.cmd('apply',code,p.confirmation),/Stale/);
  const q=await b.cmd('preview',code);
  const other={...b.active,version:'0.9.0'};
  await assert.rejects(deviceHandoff(other,'handoff-apply',code,q.confirmation,b),/Stale/);
  b.tick(300000);
  await assert.rejects(b.cmd('apply',code,q.confirmation),/Expired/);
  assert.equal(b.report().daily.threadGrant,19);
});

test('competing confirmations commit once and survive primary loss with local permissions intact',async t=>{
  const {b,code}=await pair(t);
  b.change({limit:18});
  const p=await b.cmd('preview',code);
  const results=await Promise.allSettled(Array.from({length:8},()=>b.cmd('apply',code,p.confirmation)));
  assert.equal(results.filter(r=>r.status==='fulfilled').length,1);
  assert.equal(b.report().daily.policyRevision,p.revision+1);
  fs.unlinkSync(b.file('shadow.sqlite'));
  assert.equal(b.report().recovery,'awaiting-hook');
  await b.poll(60000,74);
  const d=b.report().daily;
  assert.equal(d.used,8);
  assert.equal(d.limit,18);
  assert.equal(d.accounting.lastReconciledAt,base+30000);
  assert.equal(d.accounting.additionalUsed,0);
  assert.equal((await b.cmd('preview',code)).status,'already-covered');
});

test('aborted SQL, failed recovery publication and interrupted paired commit cannot silently alter spend',async t=>{
  const {b,code}=await pair(t);
  const before=b.report().daily,backup=b.file('daily-recovery.json'),digestBefore=digest(backup);
  const {confirmation}=await b.cmd('preview',code);
  const sql=s=>{
    const db=new DatabaseSync(b.file('shadow.sqlite'));
    try{db.exec(s);}finally{db.close();}
  };
  sql("CREATE TRIGGER deny BEFORE UPDATE ON cache BEGIN SELECT RAISE(ABORT,'fixture refusal'); END");
  await assert.rejects(b.cmd('apply',code,confirmation),/commit/);
  assert.equal(digest(backup),digestBefore);
  assert.deepEqual(b.report().daily,before);
  sql('DROP TRIGGER deny');
  const original=fs.renameSync;
  try{
    fs.renameSync=(a,z)=>{if(z===backup)throw Error('simulated I/O failure');return original(a,z);};
    await assert.rejects(b.cmd('apply',code,confirmation),/commit/);
  }finally{fs.renameSync=original;}
  assert.deepEqual(b.report().daily,before);
  assert.equal(digest(backup),digestBefore);
  assert.equal(fs.readdirSync(b.dir).some(x=>x.endsWith('.tmp')),false);
  // Simulate the crash interval between publishing a backup and SQLite COMMIT.
  const old=fs.readFileSync(b.file('shadow.sqlite'));
  await b.cmd('apply',code,confirmation);
  fs.writeFileSync(b.file('shadow.sqlite'),old);
  assert.equal(b.report().recovery,'conflict');
  assert.equal(b.report().daily.left,null);
  await assert.rejects(b.cmd('export'),/storage/);
  await assert.rejects(b.cmd('apply',code,confirmation),/storage/);
});

test('synthetic Windows → Apple Silicon → Linux → Windows converges and preserves independent settings',async t=>{
  const a=storage(t,'win'),b=storage(t,'mac'),c=storage(t,'linux');
  await a.poll(0,80);
  await b.poll(10000,74,false);
  await c.poll(20000,72,false);
  for(const r of [b,c])r.change({operation:'configure',changes:{dailyLimit:15,creditStep:r===b?4:7}});
  assert.equal(b.report().daily.accounting.scope,'provisional');
  await assert.rejects(b.cmd('export'),/provisional/);
  a.change({scope:'shared',limit:26});
  const hop=async(from,to)=>{
    const code=await from.cmd('export');
    const review=await to.cmd('preview',code);
    if(review.confirmation)await to.cmd('apply',code,review.confirmation);
  };
  await hop(a,b);
  assert.equal(b.report().daily.floor,65);
  await hop(b,c);
  assert.equal(c.report().daily.used,8);
  await a.poll(30000,74);
  await hop(c,a);
  b.tick(21000);
  await hop(a,b);
  assert.deepEqual([a,b,c].map(x=>x.report().daily.used),[8,8,8]);
  assert.deepEqual([a,b,c].map(x=>x.report().daily.limit),[26,15,15]);
  assert.deepEqual([a,b,c].map(x=>x.report().settings.creditStep),[25,4,7]);
});

test('local policy changes retain imported minima but flag that the prior snapshot used a different limit',async t=>{
  const {a,b,code}=await pair(t);
  const review=await b.cmd('preview',code);
  await b.cmd('apply',code,review.confirmation);
  const dailyLimit=18;
  b.change({operation:'configure',changes:{dailyLimit}});
  assert.equal(b.report().daily.accounting.scope,'provisional');
  assert.equal(b.report().daily.used,8);
  await assert.rejects(b.cmd('preview',code),/policy/);
  a.change({operation:'configure',changes:{dailyLimit}});
  const next=await a.cmd('export'),p=await b.cmd('preview',next);
  assert.equal(p.status,'review');
  await b.cmd('apply',next,p.confirmation);
  const d=b.report().daily;
  assert.equal(d.accounting.scope,'reconciled-snapshot');
  assert.deepEqual([d.used,d.left,d.floor],[8,10,62]);
});

test('private terminal hides input before prompting and restores echo on success, cancellation or failure',async()=>{
  for(const [parts,valid] of [[['FG1.demo.test','\r'],true],[['ABC\n'],true],[['ABC\r\n'],true],
    [['\x03'],false],[['FG1','\x04'],false],[['\x1a'],false],[['ABC\nBAD'],false],[['x'.repeat(2051)],false]]){
    const term=Readable.from(parts.map(x=>Buffer.from(x)));
    const changes=[];
    term.isTTY=true;
    term.setRawMode=flag=>{changes.push(flag);term.isRaw=flag;};
    const call=readCode(term,()=>changes.push('ready'));
    if(valid)assert.ok(await call);
    else await assert.rejects(call,HandoffError);
    assert.deepEqual(changes,[true,'ready',false]);
    assert.ok(term.isPaused());
    term.destroy();
  }
  for(const tty of [{isTTY:true},{isTTY:true,isRaw:true,setRawMode:()=>assert.fail()}])
    await assert.rejects(readCode(tty),/hide/);
});
