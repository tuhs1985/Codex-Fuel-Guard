// Offline comparison only. No alternative decision is fed into Fuel Guard.
import assert from 'node:assert/strict';
import {simulate} from './simulate-quota.mjs';
process.env.TZ='UTC';

const counts={},day=86400;
const score=(name,real,estimate,truth)=>{
  const s=counts[name]??={detected:0,missed:0,falseReset:0,correctRejection:0,under:0,over:0};
  if(estimate==null){s[real?'missed':'correctRejection']++;return;}
  s[real?'detected':'falseReset']++;
  if(estimate<truth)s.under++;
  if(estimate>truth)s.over++;
};
let runs=0;
async function run(opening,events){
  runs++;
  return simulate({opening,events:events.filter(([,op,n])=>op!=='spend'||n!==0)});
}

// Only consume the exact readings that reached the accounting engine.
// Opening 98 or 99, then two potential reads of a displaced reset.
for(const opening of [98,99]){
  for(const kind of ['reset','reschedule']){
    for(const spentBeforeRead of [0,1,2,6,20,79]){
      for(const between of [0,1,5]){
        for(const delay of [5,15,60,3600,3601]){
          const events=[[0,'hook'],[60,kind],[61,'spend',spentBeforeRead],[62,'hook'],
            [63,'spend',between],[62+delay,'hook'],[day,'hook']];
          const [initial,first,last,tomorrow]=await run(opening,events);
          const a=first.reading,b=last.reading;
          assert.equal(a.reset,initial.reading.reset+2*day+60);
          assert.equal(b===null,delay<15);
          const paired=b&&a.reset===b.reset&&delay>=15&&delay<=3600;
          const real=kind==='reset',truth=last.actualDaily;
          const confirmed=last.confirmed;
          for(const row of [first,last]){
            assert.equal(row.status,'provisional');
            assert.equal(row.left,null);
            assert.equal(row.floor,null);
            assert.equal(row.weekly,(row.reading??a).balance);
            assert.equal(row.observed,Math.max(0,opening-row.weekly));
            assert.ok(row.observed<=row.actualDaily);
          }
          assert.equal(confirmed,!!paired&&a.balance===100&&b.balance===100);
          assert.equal(tomorrow.status,confirmed?'active':'provisional');
          assert.equal(tomorrow.observed,0);
          assert.equal(tomorrow.left!==null,confirmed);
          score('corroborated epoch',real,confirmed?last.observed:null,truth);
          score('one full + matching reset',real,paired&&a.balance===100?100-b.balance:null,truth);
          score('visible rise + matching reset',real,paired&&a.balance>initial.reading.balance?100-b.balance:null,truth);
          score('two matching dates alone',real,paired?100-b.balance:null,truth);
          score('first displaced date alone',real,100-a.balance,first.actualDaily);
        }
      }
    }
  }
}
console.table(counts);
assert.equal(counts['two matching dates alone'].falseReset,108);
assert.equal(counts['visible rise + matching reset'].falseReset,0);

// Same observed sequence even when there was unobserved work before the reset.
const trace=rows=>rows.map(r=>[r.sec,r.reading]);
const hidden=[];
for(const before of [0,4,16]){
  const rows=await run(98,[[0,'hook'],[30,'spend',before],[60,'reset'],[61,'hook'],
    [81,'hook'],[90,'spend',6],[110,'hook']]);
  if(hidden.length)assert.deepEqual(trace(rows),hidden[0].trace);
  const last=rows.at(-1);
  assert.equal(last.measuredDaily,null);
  assert.equal(last.status,'provisional');
  assert.equal(last.observed,6);
  hidden.push({trace:trace(rows),spent:last.actualDaily,recorded:last.observed});
}
console.table(hidden.map(({spent,recorded})=>({spent,recorded})));

// Ambiguity can persist even after two readings, not just one.
const pair=[];
for(const [op,amount] of [['reset',6],['reschedule',4]]){
  const rows=await run(98,[[0,'hook'],[60,op],[61,'spend',amount],[90,'hook'],[120,'hook']]);
  pair.push(rows);
}
assert.deepEqual(trace(pair[0]),trace(pair[1]));
assert.deepEqual(pair.map(rows=>rows.at(-1).actualDaily),[6,4]);

// Missed hooks, recovery and ordinary scheduled resets.
for(const opening of [98,99]){
  const offline=await run(opening,[[0,'hook'],[60,'reset'],[61,'hook'],[70,'offline'],
    [81,'hook'],[82,'online'],[101,'hook'],[121,'hook']]);
  assert.deepEqual(offline.map(r=>r.status),['active','provisional','unknown','provisional','provisional']);
  const midnight=await run(opening,[[0,'hook'],[28780,'reset'],[28790,'hook'],[28810,'hook']]);
  assert.equal(midnight.at(-1).status,'active');
  const scheduled=await run(opening,[[0,'hook'],[5*day-90,'hook'],[5*day,'reset'],
    [5*day+1,'spend',6],[5*day+30,'hook']]);
  assert.equal(scheduled.at(-1).measuredDaily,6);
}
// Counterfactual: schedule one extra read 15 seconds after the first
// full reading. Vary when the first point disappears on either side of it.
for(const addRead of [false,true]){
  let confirmed=0,reads=0;
  for(const elapsed of [1,5,14,15,16,30,59,61]){
    const events=[[0,'hook'],[60,'reset'],[61,'hook'],[61+elapsed,'spend',1],[121,'hook']];
    if(addRead)events.push([76,'hook']);
    events.sort((a,b)=>a[0]-b[0]);
    const rows=await run(99,events);
    if(rows.at(-1).confirmed)confirmed++;
    reads+=rows.filter(r=>r.reading!==null).length;
  }
  console.log({addRead,confirmed,outOf:8,reads});
  assert.equal(confirmed,addRead?4:1);
}

// A transient display correction is an observation fault, not a provider
// reset. Keep the simulated balance and the clock shift independent.
for(const intermediate of [99,100]){
  const rows=await run(98,[[0,'hook'],[60,'reschedule'],[61,'misreport',intermediate],[62,'hook'],[70,'spend',1],[90,'hook']]);
  const a=rows[1].reading,b=rows[2].reading;
  assert.equal(a.reset,b.reset);
  assert.equal(rows[2].actualDaily,1);
  assert.equal(rows[1].balance,98);
  assert.equal(a.balance,intermediate);
  assert.equal(rows[2].measuredDaily,null);
  assert.equal(rows[2].observed,1);
  const firstFull=a.balance===100;
  const rise=a.balance>rows[0].reading.balance;
  console.log({intermediate,firstFull,rise,actual:rows[2].actualDaily,inferred:100-b.balance});
}
assert.equal(runs,389);
console.log('PASS',runs,'isolated runs. Synthetic coverage, not real-world frequency.');
