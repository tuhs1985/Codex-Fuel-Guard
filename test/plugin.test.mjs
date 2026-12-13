import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {spawn} from 'node:child_process';
import {observe} from '../src/plugin.mjs';

const event={session_id:'fixture-root',hook_event_name:'PostToolUse'};
const sample=(used,balance='279')=>({rateLimits:{limitId:'codex',
  primary:{usedPercent:used,windowDurationMins:300},
  secondary:{usedPercent:20,windowDurationMins:10080},
  credits:{balance,hasCredits:true,unlimited:false}}});
function temporary(t){
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'fg-preview-'));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  return dir;
}
test('failed output remains eligible and worker receipt cannot consume parent warning',async t=>{
  const dir=temporary(t);
  let time=Date.now(),calls=0;
  const out=[],options={dir,now:()=>time,read:async()=>++calls===1?sample(50):sample(90,'249'),emit:async x=>out.push(x)};
  await observe(event,options);
  time+=16000;
  await assert.rejects(observe(event,{...options,emit:async()=>{throw Error('lost output')}}),/lost output/);
  const child={...event,agent_id:'worker-test'};
  await observe(child,options);
  await observe(child,options);
  await observe(event,options);
  assert.equal(out.length,2);
  for(const x of out){
    assert.match(x.hookSpecificOutput.additionalContext,/10%/);
    assert.match(x.hookSpecificOutput.additionalContext,/250/);
  }
  assert.equal(calls,3);
});
test('missing identity, unsupported events and failed quota reads stay quiet',async t=>{
  const dir=temporary(t);
  let count=0;
  const options={dir,read:async()=>{count++;throw Error('unavailable')}};
  await assert.rejects(observe({...event,session_id:null},options));
  await observe({...event,hook_event_name:'Stop'},options);
  for(let i=0;i<2;i++)assert.equal((await observe(event,options)).unavailable,true);
  assert.equal(count,1);
});
test('eight concurrent hook processes share one cold read and emit once per recipient',async t=>{
  const dir=temporary(t);
  const script=`
    import {observe} from './src/plugin.mjs';
    import fs from 'node:fs';
    await observe({session_id:process.argv[1],hook_event_name:'PostToolUse'},{
      dir:process.env.PLUGIN_DATA,read:async()=>{
        fs.appendFileSync(process.env.PLUGIN_DATA+'/reads','x');
        await new Promise(r=>setTimeout(r,650));
        return ${JSON.stringify(sample(85))};
      }});
  `;
  const results=await Promise.all(Array.from({length:8},(_,i)=>new Promise((resolve,reject)=>{
    const child=spawn(process.execPath,['--input-type=module','-e',script,'project-'+i%4],
      {env:{...process.env,PLUGIN_DATA:dir},windowsHide:true});
    let output='',err='';
    child.stdout.on('data',x=>output+=x);
    child.stderr.on('data',x=>err+=x);
    child.on('close',code=>code?reject(Error(err)):resolve(output?i%4:null));
  })));
  assert.equal(fs.readFileSync(path.join(dir,'reads'),'utf8'),'x');
  assert.deepEqual(results.filter(x=>x!==null).sort(),[0,1,2,3]);
});
