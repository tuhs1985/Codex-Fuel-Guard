import {Guard} from '../src/core.mjs';
import {track,daily} from '../src/allowance.mjs';
import assert from 'node:assert/strict';
import fs from 'node:fs';

export function shrink(actions,fails){
  for(let size=Math.ceil(actions.length/2);size;size=Math.floor(size/2)){
    for(let i=0;i+size<=actions.length;){
      const shorter=actions.slice(0,i).concat(actions.slice(i+size));
      if(fails(shorter)){actions=shorter;i=0;}
      else i++;
    }
  }
  return actions;
}
export function generate(seed){
  const roll=n=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)>>>8)%n;
  return Array.from({length:32},()=>[roll(101),roll(4)]);
}
const start=Date.UTC(2026,0,1,12);
export function replay(actions,year=false){
  let guard=new Guard(),record={accountObserved:true,bucketObserved:true};
  let low,baseline;
  for(const [i,[value,op]] of actions.entries()){
    const day=year?Math.floor(i/4):0;
    const at=start+day*86400000+i*16000;
    const reset=start/1000+(7+7*Math.floor(day/7))*86400;
    const sample=n=>({accountId:'fixture',rateLimits:{limitId:'codex',planType:'pro',
      primary:{windowDurationMins:10080,usedPercent:100-n,resetsAt:reset}}});
    guard.update(sample(value),at);
    track(record,guard.state,at,true);
    if(op===1){
      const snapshot=JSON.stringify(guard.state);
      guard.update(sample(value),at);
      assert.equal(JSON.stringify(guard.state),snapshot,'duplicate');
    }else if(op===2){
      const snapshot=JSON.stringify(guard.state);
      guard.update(sample(0),at-1);
      assert.equal(JSON.stringify(guard.state),snapshot,'late');
    }else if(op===3){
      guard=new Guard(JSON.parse(JSON.stringify(guard.state)));
      record=JSON.parse(JSON.stringify(record));
    }
    if(!i||(year&&i%4===0))baseline=low=value;
    low=Math.min(value,low);
    assert.equal(daily(record,guard.state,at,'fixture').used,baseline-low,'daily low water');
    assert.equal(guard.state.windows['codex:10080'].remaining,value,'fresh sample');
  }
}
export function exercise(seed){
  const actions=generate(seed);
  try{replay(actions);}catch(error){
    const minimal=shrink(actions,a=>{
      try{replay(a);return false;}catch(e){return e.message.split('\n')[0]===error.message.split('\n')[0];}
    });
    fs.mkdirSync('.local/qualification',{recursive:true});
    fs.writeFileSync('.local/qualification/seed-'+seed+'.json',JSON.stringify({seed,actions:minimal}));
    throw Error('History seed '+seed,{cause:error});
  }
}
