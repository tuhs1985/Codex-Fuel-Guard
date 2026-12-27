import {test} from 'node:test';
import assert from 'node:assert/strict';
import {simulate,scenarios} from '../scripts/simulate-quota.mjs';
process.env.TZ='UTC';

test('unseen refill and timestamp-only change can yield indistinguishable telemetry',async()=>{
  const a=await simulate(scenarios['hidden refill']),b=await simulate(scenarios['date shift only']);
  assert.deepEqual(a.map(x=>x.reading),b.map(x=>x.reading));
  assert.deepEqual([a[1].actualDaily,b[1].actualDaily],[6,4]);
  assert.equal(a[1].measuredDaily,null);
  assert.equal(b[1].measuredDaily,null);
  for(const rows of [a,b]){
    assert.equal(rows[1].observed,4);
    assert.equal(rows.at(-1).status,'provisional');
    assert.equal(rows.at(-1).observed,0);
  }
});
test('a cached callback cannot observe consumption or confirm a refill',async()=>{
  const one=await simulate(scenarios['one full sample']);
  assert.equal(one[2].reading,null);
  assert.equal(one[2].actualDaily,1);
  assert.equal(one[3].reason,'insufficient-increase');
  const two=await simulate(scenarios['two full samples']);
  assert.equal(two[3].measuredDaily,null);
  assert.equal(two[3].observed,6);
  assert.equal(two.at(-1).measuredDaily,0);
});
test('one warning per crossing, isolated provider failures and separate recipients',async()=>{
  const rows=await simulate({opening:25,events:[[0,'hook'],[10,'spend',21],[20,'hook'],[40,'hook'],
    [60,'hook','sim-peer'],[80,'offline'],[81,'hook'],[100,'online'],[101,'hook']]});
  assert.match(rows[1].warnings.join(),/4% remaining/);
  assert.equal(rows[2].warnings.length,0);
  assert.match(rows[3].warnings.join(),/4% remaining/);
  assert.equal(rows[4].reading,'offline');
  assert.equal(rows[5].measuredDaily,21);
});
test('invalid scenarios are refused without changing another run',async()=>{
  for(const events of [[[0,'hook'],[1,'spend',101]],[[0,'hook'],[0,'hook']],[[0,'unknown']]])
    await assert.rejects(simulate({events}),/Invalid quota scenario/);
  assert.equal((await simulate({events:[[0,'hook']]}))[0].measuredDaily,0);
});

test('provisional weekly warnings survive repeated hooks, peers, outages and subsequent declines',async()=>{
  const rows=await simulate({opening:26,events:[[0,'hook'],[20,'reschedule'],[21,'spend',7],
    [22,'hook'],[42,'hook'],[62,'hook','sim-peer'],[82,'offline'],[83,'hook'],
    [100,'online'],[103,'hook'],[120,'spend',10],[124,'hook']]});
  assert.match(rows[1].warnings.join(),/19% remaining/);
  assert.equal(rows[2].warnings.length,0);
  assert.match(rows[3].warnings.join(),/19% remaining/);
  assert.equal(rows[4].status,'unknown');
  assert.equal(rows[5].measuredDaily,null);
  assert.match(rows[6].warnings.join(),/9% remaining/);
  assert.equal(rows[6].observed,17);
});
