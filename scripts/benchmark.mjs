// Instrument a disposable source copy. Never change the shipped hook.
import fs from 'node:fs';
import path from 'node:path';
import {execFileSync} from 'node:child_process';
import assert from 'node:assert/strict';
const baseline=process.argv[2]==='baseline';
assert.ok(baseline||process.argv[2]==='candidate');
fs.mkdirSync('.local',{recursive:true});
const dir=fs.mkdtempSync(path.resolve('.local/bench-'));
console.log(dir);
if(baseline){
  execFileSync('git',['archive','-o',path.join(dir,'base.tar'),'179b81d3df8f16d54378fd936002a252964fe934','src','package.json']);
  execFileSync('tar',['-xf','base.tar'],{cwd:dir});
}else{
  fs.cpSync('src',path.join(dir,'src'),{recursive:true});
  fs.copyFileSync('package.json',path.join(dir,'package.json'));
}
const file=path.join(dir,'src/plugin.mjs');
let code=fs.readFileSync(file,'utf8');
for(const [fn,key] of Object.entries({refresh:'read',acquire:'lock',outputWithinBudget:'output'})){
  assert.ok(code.includes('async function '+fn+'('));
  code=code.replace('async function '+fn+'(','async function '+fn+'Impl(');
  code+='\nasync function '+fn+'(...args){const t=performance.now();try{return await '+fn+'Impl(...args)}finally{metrics.'+key+'+=performance.now()-t}}\n';
}
assert.ok(code.includes('import {checkpointDay,'));
code=code.replace('import {checkpointDay,','import {checkpointDay as backup,')+
  '\nexport const metrics={lock:0,read:0,output:0,recovery:0};function checkpointDay(...args){const t=performance.now();try{return backup(...args)}finally{metrics.recovery+=performance.now()-t}}\n';
code+=`
import {StatementSync as Stmt} from 'node:sqlite';
metrics.sql=0;
for(const [type,methods] of [[DatabaseSync,['exec','prepare']],[Stmt,['run','get','all']]]){
  for(const key of methods){
    const fn=type.prototype[key];
    type.prototype[key]=function(...args){
      if(key==='exec'&&/^(BEGIN|PRAGMA)/.test(args[0]))return fn.apply(this,args);
      const t=performance.now();
      try{return fn.apply(this,args)}finally{metrics.sql+=performance.now()-t}
    };
  }
}
`;
fs.writeFileSync(file,code);
const original=fs.readFileSync('test/stress/allowance.mjs','utf8');
const head=original.slice(0,original.indexOf("test('replay")).replaceAll('../../src/','./src/')
  .replace('import {observe','import {metrics,observe')
  .replace('const delivered=[];','const delivered=[];const start=performance.now();')
  .replace('{id,delivered,beforeRead,workerMs:Math.round(performance.now())}', '{id,delivered,...metrics,internal:performance.now()-start}')
  .replace('{id,error:e.message}', '{id,error:e.message,...metrics,internal:performance.now()-start}');
const workload=original.slice(original.indexOf('  const dir=temp(t);',original.indexOf("test('5,000")),original.indexOf('  const times=',original.indexOf("test('5,000")));
assert.match(workload,/delay:1400/);
fs.writeFileSync(path.join(dir,'run.mjs'),head+String.raw`
for(const burst of ['delayed','cold','cached'])for(let run=0;run<=10;run++){
  let cleanup;
  const t={after:fn=>cleanup=fn};
`+workload.replace('delay:1400',"delay:burst==='delayed'?1400:0").replace('  const rows=',"  if(burst==='cached')await sample(dir,54,at);\n  const rows=")+String.raw`
  for(const r of rows)r.other=r.internal-r.lock-r.read-r.recovery-r.output;
  const dist=key=>{
    const a=rows.map(r=>r[key]).sort((a,b)=>a-b);
    return [a[23],a[45],a[47]].map(n=>Number(n.toFixed(2)));
  };
  const summary={burst,run,reads:fs.existsSync(path.join(dir,'reads'))?fs.readFileSync(path.join(dir,'reads'),'utf8').length:0,
    once:rows.filter(r=>r.delivered?.length===1).length,
    errors:rows.filter(r=>r.error).length,late:rows.filter(r=>r.internal>=2200).length,
    outer:rows.filter(r=>r.ms>=3000).length,
    ...Object.fromEntries(['ms','internal','lock','read','recovery','output','sql','other'].map(k=>[k,dist(k)]))};
  if(summary.errors){
    summary.failureKinds=rows.filter(r=>r.error).map(r=>['database is locked','database is busy','lock-timeout','quota-timeout','output-timeout','Daily recovery conflict','Local WAL storage required'].includes(r.error)?r.error:'other');
  }
  fs.appendFileSync('runs.jsonl',JSON.stringify(summary)+String.fromCharCode(10));
  console.log(burst,run,summary.ms,summary.once,summary.reads);
  if(summary.errors||summary.once!==48||summary.late||summary.outer||summary.reads!==(burst==='cached'?0:1))process.exitCode=1;
  cleanup();
}
}
`);
execFileSync(process.execPath,['run.mjs'],{cwd:dir,stdio:'inherit',windowsHide:true});
