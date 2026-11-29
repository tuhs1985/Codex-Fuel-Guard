import test from "node:test";
import assert from "node:assert/strict";
import {Guard,parseSnapshot,advisoryPolicy,steerPending} from "../src/core.mjs";
const start=1700000000000;
const raw=(balance,extra={})=>({accountId:"account-a",rateLimits:{limitId:"codex",primary:{usedPercent:10,windowDurationMins:300},credits:{balance,hasCredits:true,unlimited:false,...extra}}});
function setup(){const g=new Guard();g.attach("session-one","C:/one");return g;}
const notices=(g,at)=>g.pending("session-one",at).filter(x=>x.key.startsWith("credits:"));

test("preserves exact balance with credits independent of missing allowance windows",()=>{
  const snapshot=raw("504.2130360000");delete snapshot.rateLimits.primary;
  assert.equal(parseSnapshot(snapshot).credits[0].balance,"504.2130360000");
  const g=setup();g.update(snapshot,start);
  assert.equal(g.state.credits.codex.balance,"504.2130360000");
  assert.equal(notices(g,start).length,0);
});
test("downward 25-credit boundaries include 250 and zero and suppress duplicates",()=>{
  const g=setup();g.update(raw("504.2"),start);
  for(const [index,balance,boundary] of [[1,"500",500],[2,"475",475],[3,"250",250],[4,"225",225],[5,"25",25],[6,"0",0]]){
    g.update(raw(balance),start+index);
    const pending=notices(g,start+index);assert.equal(pending.length,1);
    assert.equal(pending[0].threshold,String(boundary));
    assert.ok(pending[0].text.includes(advisoryPolicy));
    g.acknowledge("session-one",pending);
    assert.equal(notices(g,start+index).length,0);
    g.update(raw(balance),start+index+0.1);
    assert.equal(notices(g,start+index+0.1).length,0);
  }
});
test("fractional comparison does not round above 250 down to the boundary",()=>{
  const g=setup();g.update(raw("250.0000000000000001"),start);
  assert.equal(notices(g,start).length,0);
  g.update(raw("250.00000000000000001"),start+1);
  assert.equal(notices(g,start+1).length,0);
  g.update(raw("249.99999999999999999"),start+2);
  assert.equal(notices(g,start+2)[0].threshold,"250");
});
test("near-boundary jitter does not rearm; top-up requires a full band and two samples",()=>{
  const g=setup();g.update(raw("251"),start);g.update(raw("249"),start+1);
  g.acknowledge("session-one",notices(g,start+1));
  for(const [i,balance] of ["251","249","275","249","275","275","249"].entries()){
    g.update(raw(balance),start+i+2);
    assert.equal(notices(g,start+i+2).length,i===6?1:0);
  }
});
test("missing malformed unlimited and stale balances cannot emit numeric notices",()=>{
  const g=setup();g.update(raw("260"),start);g.update(raw("249"),start+1);
  for(const [i,value] of [null,"",-1,"-1","NaN","Infinity","1e2","9".repeat(81),{},undefined].entries()){
    g.update(raw(value),start+i+2);
    assert.equal(g.state.credits.codex.balance,null);
    assert.equal(notices(g,start+i+2).length,0);
  }
  g.update(raw("0",{unlimited:true}),start+20);
  assert.equal(notices(g,start+20).length,0);
  g.update(raw("260"),start+21);g.update(raw("249"),start+22);
  assert.equal(notices(g,start+22+91000).length,0);
});
test("full snapshots invalidate absent balances; sparse quota updates preserve credit observations",()=>{
  const g=setup();g.update(raw("260"),start);g.update(raw("249"),start+1);
  const without=raw("249");delete without.rateLimits.credits;
  g.update(without,start+2,true);
  assert.equal(notices(g,start+2).length,1);
  g.update(without,start+3);
  assert.equal(g.state.credits.codex.available,false);
  assert.equal(notices(g,start+3).length,0);
});
test("explicit null credits with no windows clear pending balance evidence",()=>{
  const g=setup();g.update(raw("260"),start);g.update(raw("249"),start+1);
  g.update({rateLimits:{credits:null}},start+2);
  assert.equal(notices(g,start+2).length,0);
  assert.equal(g.state.credits.codex.balance,null);
});
test("rejected full telemetry invalidates credit evidence without treating it as zero",()=>{
  const g=setup();g.update(raw("260"),start);g.update(raw("249"),start+1);
  assert.throws(()=>g.update({rateLimits:{}},start+2),/No valid/);
  assert.equal(g.state.credits.codex.available,false);
  assert.equal(notices(g,start+2).length,0);
});
test("missing full-snapshot balance interrupts consecutive recovery samples",()=>{
  const g=setup();g.update(raw("260"),start);g.update(raw("249"),start+1);
  g.acknowledge("session-one",notices(g,start+1));
  g.update(raw("275"),start+2);
  const missing=raw("275");delete missing.rateLimits.credits;
  g.update(missing,start+3);g.update(raw("275"),start+4);g.update(raw("249"),start+5);
  assert.equal(notices(g,start+5).length,0);
});
test("restart and old-state migration preserve independent session acknowledgements",()=>{
  const g=setup();g.attach("session-two","C:/two");
  g.update(raw("260"),start);g.update(raw("249"),start+1);
  g.acknowledge("session-one",notices(g,start+1));
  const restored=new Guard(JSON.parse(JSON.stringify(g.state)));
  assert.equal(restored.pending("session-one",start+1).length,0);
  assert.equal(restored.pending("session-two",start+1).length,1);
  delete restored.state.credits;
  const migrated=new Guard(JSON.parse(JSON.stringify(restored.state)));
  migrated.update(raw("249"),start+2);
  assert.equal(notices(migrated,start+2).length,0);
});
test("stale gaps interrupt credit recovery confirmation",()=>{
  const g=setup();g.update(raw("260"),start);g.update(raw("249"),start+1);
  g.acknowledge("session-one",notices(g,start+1));g.update(raw("275"),start+2);
  g.update(raw("275"),start+92000);g.update(raw("249"),start+92001);
  assert.equal(notices(g,start+92001).length,0);
});
test("buckets and account switches remain isolated and old samples are rejected",()=>{
  const g=setup();g.update(raw("260"),start);g.update(raw("249"),start+1);
  g.update(raw("0"),start);
  assert.equal(g.state.credits.codex.balance,"249");
  g.update({...raw("100"),accountId:"different-account"},start+2);
  assert.equal(notices(g,start+2).length,0);
  const snapshot={rateLimitsByLimitId:{codex:{credits:{balance:"100",hasCredits:true,unlimited:false}},other:{credits:{balance:"300",hasCredits:true,unlimited:false}}}};
  g.update(snapshot,start+3);snapshot.rateLimitsByLimitId.other.credits.balance="250";
  g.update(snapshot,start+4);
  assert.equal(notices(g,start+4)[0].key,"credits:other");
});
test("credit notices retain active-turn preconditions and provider refusals",async()=>{
  const g=setup();g.update(raw("260"),start);g.update(raw("249"),start+1);
  // Use live timestamps for the actual steering path's freshness guard.
  g.state.credits.codex.seenAt=Date.now();
  let calls=0;
  assert.equal(await steerPending(g,"session-one",()=>{calls++;},null),false);
  await assert.rejects(steerPending(g,"session-one",()=>{calls++;throw Error("provider refuses execution");},"active"),/refuses/);
  assert.equal(calls,1);
  assert.equal(notices(g,Date.now()).length,1);
});
