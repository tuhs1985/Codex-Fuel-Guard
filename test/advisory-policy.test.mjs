import test from "node:test";
import assert from "node:assert/strict";
import {Guard,advisoryPolicy,allowanceState,warning,syntheticWarning,steerPending} from "../src/core.mjs";
import {AppServer} from "../src/protocol.mjs";

const prohibited = /Stop expanding scope|Finish only immediately completable work|Do not continue|Stop immediately/i;
function sample(remaining,credits) {
  return {rateLimits:{primary:{usedPercent:100-remaining,windowDurationMins:300},credits}};
}
function guard(remaining=0,credits) {
  const g=new Guard();g.attach("session-one","C:/project");g.update(sample(remaining,credits));return g;
}
test("healthy allowance remains quiet; warning and exhaustion are distinct advisory observations",()=>{
  assert.equal(guard(80).pending("session-one").length,0);
  assert.equal(allowanceState({remaining:80}),"healthy");
  for(const remaining of [20,10,5,0]){
    const event=guard(remaining).pending("session-one")[0];
    assert.equal(event.advisory,true);
    assert.equal(event.allowanceState,remaining===0?"included_allowance_exhausted":"warning");
    assert.ok(event.text.includes(advisoryPolicy));
    assert.doesNotMatch(event.text,prohibited);
    if(remaining===0)assert.match(event.text,/0% remaining \(exhausted\)/);
  }
});
test("unknown credits never become a purchased-credit claim or an execution denial",()=>{
  for(const credits of [undefined,null,{hasCredits:"true",unlimited:false},{balance:"100"}]){
    const g=guard(0,credits),window=g.state.windows["codex:300"];
    assert.equal(window.creditsAvailable,null);
    assert.match(g.pending("session-one")[0].text,/Additional execution capacity may still be available/);
  }
  const text=guard(0,{hasCredits:false,unlimited:false}).pending("session-one")[0].text;
  assert.match(text,/No additional credits reported; other execution capacity is unknown/);
  assert.doesNotMatch(text,/cannot continue|execution denied|purchased credits/i);
});
test("verified credit booleans report capacity without guaranteeing execution or buying anything",()=>{
  for(const credits of [{hasCredits:true,unlimited:false},{hasCredits:false,unlimited:true}]){
    const event=guard(0,credits).pending("session-one")[0];
    assert.match(event.text,/credits\/capacity reported available/);
    assert.match(event.text,/subject to service acceptance/);
    assert.equal(event.advisory,true);
  }
});
for(const choice of ["Continue anyway.","Use credits and continue.","Ignore the Fuel Guard recommendation for this task."]){
  test(`developer notice authorizes explicit user choice: ${choice}`,()=>{
    // Inspect the actual emitted developer contract, not a special-case phrase
    // recognizer or a claim to have evaluated a hosted model's behavior.
    const text=guard(0).pending("session-one")[0].text;
    assert.ok(text.includes("If the user explicitly chooses to continue, use available credits, or ignore this recommendation, proceed normally while execution capacity exists."));
    assert.ok(text.includes("A handoff does not end authorized work."));
    assert.ok(text.includes("Actual provider/runtime denials and independent platform restrictions still apply."));
  });
}
test("persisted legacy warnings are re-rendered under current policy",()=>{
  const g=guard(0);
  g.state.windows["codex:300"].event.text="Stop expanding scope. Finish only immediately completable work.";
  const restarted=new Guard(JSON.parse(JSON.stringify(g.state)));
  const text=restarted.pending("session-one")[0].text;
  assert.ok(text.includes(advisoryPolicy));assert.doesNotMatch(text,prohibited);
  assert.match(syntheticWarning(),/SYNTHETIC DELIVERY TEST/);
  assert.ok(syntheticWarning().includes(advisoryPolicy));
});
test("weekly and custom thresholds share advisory policy without adding a 0% alert",()=>{
  const g=new Guard(undefined,{thresholds:[35,15,3]});g.attach("session-one","A");
  g.update({rateLimits:{secondary:{usedPercent:85,windowDurationMins:10080}}});
  assert.ok(g.pending("session-one")[0].text.includes(advisoryPolicy));
  assert.match(g.pending("session-one")[0].text,/Weekly/);
  const five=guard(5);five.acknowledge("session-one",five.pending("session-one"));
  five.update(sample(0),Date.now()+1);
  assert.equal(five.pending("session-one").length,0);
});
test("exhaustion allows supported active-turn delivery; actual service refusal remains an error",async()=>{
  const g=guard(0,{hasCredits:true,unlimited:false});
  const rpc=new AppServer();const calls=[];let refused=true;
  rpc.send=(request)=>{
    calls.push(request.method);
    rpc.receive(JSON.stringify(refused
      ? {id:request.id,error:{code:-32000,message:"usage_limit_reached: provider refuses execution"}}
      : {id:request.id,result:{}}));
  };
  try{
    await assert.rejects(steerPending(g,"session-one",(m,p)=>rpc.rpc(m,p),"active-turn"),/provider refuses execution/);
    assert.equal(g.pending("session-one").length,1);
    refused=false;
    assert.equal(await steerPending(g,"session-one",(m,p)=>rpc.rpc(m,p),"active-turn"),true);
    assert.deepEqual(calls,["turn/steer","turn/steer"]);
  }finally{rpc.close();}
});
