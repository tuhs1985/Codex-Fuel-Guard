import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {Guard} from '../src/core.mjs';
import {track,daily,dailyWarning} from '../src/allowance.mjs';
import {applyPolicy,preview as policyPreview} from '../src/confirmation.mjs';
import {decodeHandoff,exportHandoff,freshEvidence,compareHandoff,previewHandoff,applyHandoff,HandoffError,maxBytes} from '../src/handoff.mjs';

process.env.TZ='UTC';
const base=Date.parse('2026-12-15T10:00Z'),epoch=base/1000+600000;
const owner='private-thread',accountId='private-account',secret='private-project';
function sample(remaining,reset=epoch,account=accountId){
  return {accountId:account,rateLimits:{limitId:'codex',planType:'pro',
    primary:{windowDurationMins:10080,resetsAt:reset,usedPercent:100-remaining}}};
}
function advance(r,at,left,reset=epoch,account=accountId){
  const g=new Guard(r.state);
  g.update(sample(left,reset,account),at);
  r.state=g.state;
  r.accountObserved=!!account;
  r.bucketObserved=true;
  track(r,g.state,at,true);
}
function device(n=80,at=base,reset=epoch,account=accountId){
  const r={};
  advance(r,at,n,reset,account);
  return r;
}
const live=(r,at=r.day.seen)=>freshEvidence(sample(r.day.low,r.day.reset),at);
const output=(r,at=r.day.seen)=>exportHandoff(r,live(r,at),at);
const inspect=code=>JSON.parse(Buffer.from(code.split('.')[1],'base64url'));
function wrap(x){
  const body=Buffer.from(typeof x==='string'?x:JSON.stringify(x)).toString('base64url');
  const sum=createHash('sha256').update(JSON.stringify(['FG1',body])).digest('base64url').slice(0,24);
  return 'FG1.'+body+'.'+sum;
}
function reject(action,pattern){
  assert.throws(action,e=>e instanceof HandoffError&&(!pattern||pattern.test(e.message)));
}

test('private code carries only the canonical fields and a day-specific comparison',()=>{
  const a=device(),b=device(),next=device(80,base+86400000);
  a.history=[{issuer:owner,cwd:secret,credential:'synthetic fixture secret'}];
  const policy={date:a.day.date,issuer:owner,scope:'shared',authorized:true};
  applyPolicy(a,{...policy,limit:25},base);
  applyPolicy(a,{...policy,operation:'configure',changes:{thresholds:[24,13],creditStep:123}},base);
  a.day.waivers=[{issuer:owner,scope:'shared',at:base,until:base+30000}];
  const before=structuredClone(a),code=output(a),x=inspect(code);
  assert.deepEqual(x,{v:1,bucket:'codex:10080',day:'2026-12-15',zone:'UTC',match:x.match,
    opened:base,seen:base,baseline:80,periods:[{reset:epoch,start:80,low:80}]});
  assert.ok(code.length<=maxBytes);
  assert.deepEqual(a,before);
  assert.equal(output(b),code);
  assert.notEqual(inspect(output(next)).match,x.match);
  assert.doesNotMatch(JSON.stringify(x),/private-|secret|settings|issuer|override|waiver|credit|dailyLimit|threshold/i);
});

test('malformed wire input and correctly checksummed hostile records fail before use',()=>{
  const code=output(device()),x=inspect(code),p=x.periods[0];
  const invalid=[null,{},'',code+' ',code+'\n',code.slice(0,-2),code.slice(0,5)+'!'+code.slice(6),
    'FG1.'+'a'.repeat(maxBytes),wrap('{bad JSON'),wrap(JSON.stringify(x).replace('"v":1','"v":1,"v":1'))];
  for(const field of Object.keys(x)){
    const copy={...x};delete copy[field];invalid.push(wrap(copy));
  }
  for(const patch of [{v:2},{zone:'America/New_York'},{zone:'Invalid/Zone'},{bucket:'codex:300'},
    {bucket:'other:10080'},{settings:{}},{grants:[]},{secret},{day:'2026-12-14'},{opened:base+1},
    {seen:base+1},{seen:null},{opened:0},{baseline:79},{baseline:-1},{baseline:101},{match:'short'},
    {periods:[]},{periods:[null]},{periods:[p,p]},{periods:Array(9).fill(p)}])
    invalid.push(wrap({...x,...patch}));
  for(const patch of [{reset:1},{reset:epoch+600000},{reset:1e22},{reset:base/1000},
    {start:81},{low:81},{low:-1},{low:'50'},{low:44.4},{grant:20}])
    invalid.push(wrap({...x,periods:[{...p,...patch}]}));
  for(const value of invalid)reject(()=>decodeHandoff(value,base));
  assert.deepEqual(decodeHandoff(code,base),x);
});

test('missing or conflicting account, stale evidence, mixed bucket and policy are refused',()=>{
  const r=device(),before=structuredClone(r),code=output(r);
  const raw=sample(80);
  for(const account of [null,undefined,'',' ',1,{}])reject(()=>freshEvidence({...raw,accountId:account},base));
  for(const id of ['other',null,undefined])reject(()=>freshEvidence({...raw,rateLimits:{...raw.rateLimits,limitId:id}},base));
  reject(()=>freshEvidence({...raw,rateLimitsByLimitId:{other:raw.rateLimits}},base));
  const mapped=limitId=>({...raw,rateLimitsByLimitId:{codex:{...raw.rateLimits,limitId}}});
  assert.deepEqual(freshEvidence(mapped(null),base),freshEvidence(raw,base));
  reject(()=>freshEvidence(mapped('another'),base));
  reject(()=>freshEvidence(sample(80,1),base));
  reject(()=>exportHandoff(r,freshEvidence(sample(80,epoch,'someone-else'),base),base),/account/);
  reject(()=>exportHandoff(r,live(r),base+90001),/account/);
  reject(()=>exportHandoff(r,freshEvidence(sample(75),base+1),base+1),/spending/);
  reject(()=>exportHandoff(r,freshEvidence(sample(80,epoch+1000),base),base),/reset/);
  const b=device(80,base,epoch,'someone-else');
  reject(()=>compareHandoff(b,freshEvidence(sample(80,epoch,'someone-else'),base),code,base),/account/);
  const c=device();
  applyPolicy(c,{operation:'configure',date:c.day.date,issuer:owner,authorized:true,changes:{dailyLimit:12}},base);
  reject(()=>compareHandoff(c,live(c),code,base),/policy/);
  assert.deepEqual(r,before);
  advance(r,base+1,80,epoch,null);
  advance(r,base+2,80);
  reject(()=>output(r),/identity/);
});

test('unknown legacy starts, unexplained carry, missing periods and provisional exports stay unavailable',()=>{
  const r=device();
  for(const [key,value] of Object.entries({closed:undefined,openedAt:undefined,carry:3,unverified:true,
    accountConflict:true,start:20,low:90,identityGap:undefined,seen:base-1})){
    const copy=structuredClone(r);
    copy.day[key]=value;
    reject(()=>output(copy));
  }
  const local=device(80,base,base/1000+10);
  advance(local,base+11000,97);
  const orig=structuredClone(local);
  reject(()=>compareHandoff(local,live(local),output(r),base+11000),/sequences/);
  assert.deepEqual(local,orig);
  const wrong=device(75);
  reject(()=>compareHandoff(wrong,live(wrong),output(r),base),/baseline/);
  wrong.day.unverified=true;
  advance(wrong,base+20000,72);
  reject(()=>compareHandoff(wrong,live(wrong),output(device(80,base+1)),base+20000),/baseline/);
});

const profile={id:'test-profile',data:'fixture-home',version:'0.8.1'};
const preview=(r,code,at)=>previewHandoff(r,profile,live(r,at),code,at);
function accept(r,code,at){
  const p=preview(r,code,at);
  if(p.status==='already-covered')return p;
  return applyHandoff(r,profile,live(r,at),code,p.confirmation,at);
}

test('adopting the first baseline costs six points and preserves independent policy',()=>{
  const a=device(),b=device(74,base+1000);
  b.day.unverified=true;
  const code=output(a);
  const before=structuredClone(b),p=preview(b,code,base+2000);
  assert.equal(p.provisional,true);
  assert.equal(p.before,null);
  assert.equal(p.baseline,80);
  assert.deepEqual(p.after,{used:6,left:9,floor:65});
  assert.deepEqual(b,before);
  reject(()=>applyHandoff(b,profile,live(b,base+2001),code,'',base+2001));
  assert.deepEqual(b,before);
  accept(b,code,base+2002);
  const d=daily(b,b.state,base+2002,owner);
  assert.deepEqual([d.used,d.left,d.floor,d.baseline],[6,9,65,80]);
  assert.equal(b.day.unverified,undefined);
  assert.equal(inspect(output(b,base+3000)).opened,base);
  assert.throws(()=>applyPolicy(b,{operation:'reconcile',authorized:true,scope:'shared',
    issuer:owner,date:b.day.date,baseline:81,used:7,reset:epoch},base+3001),/Inconsistent/);
});

test('overlapping declines converge in either order without a double charge, refund or grant transfer',()=>{
  const a=device(),b=device();
  advance(a,base+1000,74);
  advance(b,base+1000,72);
  applyPolicy(a,{issuer:owner,scope:'shared',date:a.day.date,authorized:true,limit:25},base+1000);
  a.day.waivers=[{issuer:owner,at:base,scope:'shared',multiDay:true,until:base+172800000}];
  const A=output(a),B=output(b);
  assert.doesNotMatch(JSON.stringify(inspect(A)),/waiver|multiDay|issuer/);
  for(const order of [[A,B],[B,A]]){
    const receiver=device();
    for(const [i,code] of [...order,...order].entries())accept(receiver,code,base+2000+i);
    assert.deepEqual(receiver.day.overrides,[]);
    const d=daily(receiver,receiver.state,base+2010,owner);
    assert.deepEqual([d.used,d.left,d.floor],[8,7,65]);
    const snapshot=structuredClone(receiver);
    assert.equal(accept(receiver,A,base+2011).status,'already-covered');
    assert.deepEqual(receiver,snapshot);
    advance(receiver,base+3000,77);
    assert.equal(receiver.day.low,72);
  }
  accept(a,B,base+4000);accept(b,A,base+4000);
  assert.equal(daily(a,a.state,base+4000,owner).limit,25);
  assert.equal(daily(b,b.state,base+4000,owner).limit,15);
  assert.equal(output(a,base+4000),output(b,base+4000));
});

test('reset merge takes each aligned low once, even when different devices saw each low',()=>{
  const end=base/1000+40,a=device(80,base,end),b=device(80,base,end);
  advance(a,base+10000,74,end);
  advance(b,base+10000,76,end);
  const earlier=output(a);
  advance(a,base+45000,99);
  advance(b,base+45000,96);
  reject(()=>preview(b,earlier,base+46000),/sequences/);
  const A=output(a),B=output(b);
  accept(a,B,base+46000);accept(b,A,base+46000);
  for(const r of [a,b]){
    assert.equal(r.day.carry,6);
    assert.equal(r.day.low,96);
    assert.equal(daily(r,r.state,base+46000,owner).used,10);
    assert.deepEqual(inspect(output(r,base+46000)).periods,
      [{reset:end,start:80,low:74},{reset:epoch,start:100,low:96}]);
    advance(r,base+47000,98);
    assert.equal(daily(r,r.state,base+47000,owner).used,10);
  }
});

test('midnight, a weekly rollover and both DST transitions use the agreed local calendar',()=>{
  try{
    process.env.TZ='America/New_York';
    for(const midnight of ['2026-03-09T04:00:00Z','2026-11-02T05:00:00Z']){
      const end=Date.parse(midnight),open=end-(midnight.includes('03-')?23:25)*3600000;
      const reset=(end-60000)/1000,next=reset+604800;
      const a=device(80,open,reset),b=device(80,open+10,reset);
      advance(a,end-120000,74,reset);
      advance(b,end-120000,72,reset);
      advance(a,end-30000,98,next);
      advance(b,end-30000,99,next);
      const code=output(a);
      assert.equal(preview(b,code,end-20000).expiresAt,end);
      accept(b,code,end-20000);
      assert.equal(daily(b,b.state,end-20000,owner).used,10);
      advance(b,end+1000,97,next);
      assert.equal(daily(b,b.state,end+1000,owner).used,0);
      assert.equal(b.day.handoff,undefined);
      reject(()=>preview(b,code,end+1000),/date/);
    }
  }finally{process.env.TZ='UTC';}
});

test('a prior manual reconciliation is portable only if the initial carry is fully explained',()=>{
  const a=device(74);
  applyPolicy(a,{operation:'reconcile',scope:'shared',date:a.day.date,authorized:true,
    issuer:owner,baseline:80,used:6,reset:epoch},base);
  const b=device(80);
  accept(b,output(a),base);
  assert.equal(daily(b,b.state,base,owner).used,6);
  a.day.carry++;
  reject(()=>output(a),/carry/);
});

test('a breached floor stays fixed in previews, grants, waiver expiry and a reset with exhausted carry',()=>{
  const end=base/1000+50,a=device(80,base,end),b=device(80,base,end);
  advance(a,base+20000,62,end);
  const code=output(a),p=preview(b,code,base+21000);
  assert.deepEqual(p.after,{used:18,left:0,floor:65});
  assert.equal(p.expiresAt,end*1000);
  accept(b,code,base+22000);
  const budget=at=>daily(b,b.state,at,owner);
  assert.equal(budget(base+22000).floor,65);
  const grant=policyPreview(b,profile,owner,'thread 16',base+23000,base+23000,'override');
  assert.deepEqual([grant.scopeFloor,grant.after.floor,grant.after.left],[64,64,0]);
  b.day.waivers=[{issuer:owner,scope:'shared',at:base+22000,until:base+40000}];
  assert.equal(dailyWarning(b,b.state,base+24000,owner).key,'daily-waiver');
  advance(b,base+35000,59,end);
  assert.equal(budget(base+35000).floor,65);
  assert.equal(budget(base+39000).status,'waived');
  assert.equal(budget(base+40000).status,'limit-reached');
  assert.match(dailyWarning(b,b.state,base+40000,owner).text,/21\/15 used/);
  assert.equal(dailyWarning(b,b.state,base+40100,owner),undefined);
  advance(b,base+55000,98);
  const rolled=budget(base+55000);
  assert.deepEqual([rolled.used,rolled.left,rolled.floor],[23,0,100]);
  advance(a,base+56000,99);
  assert.deepEqual(preview(a,output(b),base+57000).after,{used:23,left:0,floor:100});
});
