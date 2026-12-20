import test from 'node:test';
import assert from 'node:assert/strict';
import {exercise,replay,shrink} from '../scripts/histories.mjs';
process.env.TZ='America/New_York';
test('reduction keeps an ordered trigger',()=>{
  assert.deepEqual(shrink([4,1,8,2,7],a=>a.includes(1)&&a.indexOf(2)>a.indexOf(1)),[1,2]);
});
test('2048 histories with stale, duplicate, recovery and restart events',()=>{
  for(let seed=1;seed<=2048;seed++)exercise(seed);
});
test('365 local days with 52 weekly resets, DST and serialized restarts',()=>{
  replay(Array.from({length:365*4},(_,i)=>[100-(Math.floor(i/4)%7)*12-[0,12,10,12][i%4],i%4]),true);
});

import fs from 'node:fs';
const dir=new URL('./fixtures/histories/',import.meta.url);
for(const file of fs.readdirSync(dir).filter(f=>f.endsWith('.json'))){
  test('retained history '+file,()=>{
    const {actions}=JSON.parse(fs.readFileSync(new URL(file,dir)));
    assert.ok(actions.length);
    replay(actions);
  });
}
