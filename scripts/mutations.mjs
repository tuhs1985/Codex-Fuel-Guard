import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {spawnSync} from 'node:child_process';
import assert from 'node:assert/strict';

const cases=[
  ['confirmation','total<current.used','false','early-reset','provisional total needs desktop approval'],
  ['allowance','if(d.provisional)return','if(false)return','early-reset','early weekly refill persists'],
  ['plugin','record.timeoutStreak===1','record.timeoutStreak===2','reliability','isolated timeout stays quiet'],
  ['reliability','29*86400000','28*86400000','reliability','rolling reliability uses local calendar'],
  ['plugin','if(deliver&&(!cached||','if(false&&(!cached||','fault-replay','crash in warning callback'],
  ['plugin','flushReceipt=!!budgetNotice','flushReceipt=false','recovery','duplicate daily threshold remains'],
  ['core','w.remaining <= t &&','w.remaining < t &&','core','20, 10, 5'],
  ['core','Math.min(...crossed)','Math.max(...crossed)','core','steep drop'],
  ['core','at-prior.at>=15000','at-prior.at>=90000','early-reset','early weekly refill persists'],
  ['confirmation','now-at>=300000','now-at>300000','sandbox','save and reconcile once'],
  ['confirmation','event.agent_id!=null','false','sandbox','save and reconcile once'],
  ['confirmation',String.raw`event.prompt.replace(/\r?\n$/,'')`,'event.prompt','sandbox','save and reconcile once'],
  ['allowance','Math.min(d.low,w.remaining)','w.remaining','histories','365 local days']
];
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'fg-mutate-'));
let killed=0;
try{
  for(const name of ['src','test'])fs.cpSync(name,path.join(dir,name),{recursive:true});
  fs.mkdirSync(path.join(dir,'scripts'));
  fs.copyFileSync('scripts/histories.mjs',path.join(dir,'scripts/histories.mjs'));
  for(const [module,original,defect,suite,pattern] of cases){
    const file=path.join(dir,'src',module+'.mjs'),source=fs.readFileSync(file,'utf8');
    assert.equal(source.split(original).length,2,'mutation anchor changed: '+original);
    const run=()=>spawnSync(process.execPath,['--test','--test-reporter=tap','--test-name-pattern=^'+pattern,
      'test/'+suite+'.test.mjs'],{cwd:dir,encoding:'utf8',timeout:30000,windowsHide:true});
    const clean=run();
    assert.ok(clean.status===0&&clean.stdout.includes('ok 1 - '+pattern)&&/# pass [1-9]/.test(clean.stdout),clean.stdout);
    fs.writeFileSync(file,source.replace(original,()=>defect));
    const result=run();
    fs.writeFileSync(file,source);
    const caught=result.status===1&&result.stdout.split(/\r?\n/).some(line=>line.startsWith('not ok ')&&line.includes(' - '+pattern))&&result.stdout.includes('ERR_ASSERTION');
    if(caught)killed++;
    console.log(caught?'caught':'survived or invalid',module,original);
    if(!caught)console.error(result.stdout?.slice(-700));
  }
  console.log('Mutations detected '+killed+'/'+cases.length);
  if(killed!==cases.length)process.exitCode=1;
}finally{fs.rmSync(dir,{recursive:true,force:true,maxRetries:3});}
