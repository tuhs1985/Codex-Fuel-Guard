import {failures} from './failures.mjs';
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {spawnSync} from 'node:child_process';
import {parseArgs} from 'node:util';
import {fileURLToPath} from 'node:url';
import {functional,gates,checks} from './gates.mjs';
import {pickerName} from './beta-kit.mjs';
import {targets} from './targets.mjs';
import incidents from './incidents.json' with {type:'json'};
import {version} from 'node:process';

process.chdir(fileURLToPath(new URL('../',import.meta.url)));
const {values:opts}=parseArgs({options:{portable:{type:'boolean'},package:{type:'boolean'},
  target:{type:'string'},variant:{type:'string',default:'picker'},require:{type:'string'},evidence:{type:'string'}}});
if(opts.target!==undefined&&!Object.hasOwn(targets,opts.target))throw Error('Unknown target');
if(!['picker','universal'].includes(opts.variant)&&!(opts.variant==='catalog'&&opts.target==='windows-x64'))throw Error('Unsupported variant');
const selected=opts.target?[opts.target]:Object.keys(targets);
const windows=process.platform==='win32';
const full=windows&&!opts.portable;
const required=opts.require??(full?'beta':'alpha');
if(!['development','alpha','beta','rc','stable'].includes(required))throw Error('Unknown qualification stage');
const out='.local/qualification';
if(opts.evidence&&path.resolve(opts.evidence)===path.resolve(out+'/evidence-template.json'))throw Error('Use a separate reviewed evidence file');
fs.mkdirSync(out,{recursive:true});
const git=(...args)=>{
  const p=spawnSync('git',args,{encoding:'utf8',windowsHide:true});
  return p.status===0?p.stdout.trim():null;
};
const commit=git('rev-parse','HEAD');
const report={version:JSON.parse(fs.readFileSync('package.json')).version,commit,
  clean:!!commit&&git('status','--porcelain')==='',platform:process.platform,arch:process.arch,node:version,
  started:new Date().toISOString(),required,steps:{},hashes:{},status:'incomplete'};
const save=()=>fs.writeFileSync(out+'/report.json',JSON.stringify(report,null,2)+'\n');
save();
const results={perTarget:{}};
report.selected=opts.target??null;report.variant=opts.variant;
function step(name,args,inspect=()=>({valid:true})){
  const start=Date.now();
  const p=spawnSync(process.execPath,args,{encoding:'utf8',timeout:600000,windowsHide:true,maxBuffer:16*1024*1024});
  const stdout=p.stdout??'';
  fs.writeFileSync(out+'/'+name+'.log',stdout+'\n'+(p.stderr??''));
  let info;
  try{info=inspect(stdout);}catch{info={valid:false};}
  results[name]=p.status===0&&!p.error&&info.valid===true;
  report.steps[name]={ok:results[name],ms:Date.now()-start,exit:p.status,error:p.error?.code,...info};
  if(!results[name]){
    report.steps[name].failures=failures(stdout);
    console.log('Failure details',JSON.stringify(report.steps[name].failures));
  }
  console.log(name,report.steps[name]);
  save();
}
const testArgs=['--test','--test-reporter=tap','--test-concurrency=1'];
const complete=t=>({valid:/^# pass [1-9]\d*$/m.test(t)&&/^# skipped 0$/m.test(t)&&/^# todo 0$/m.test(t),
  pass:Number(t.match(/^# pass (\d+)/m)?.[1])});
step('functional',[...testArgs,'test/*.test.mjs'],t=>functional(t,incidents,process.platform));
// Keep the 48-process workload isolated from the fault suite. Preserve all deadlines.
step('stress',['--test','--test-reporter=tap','--test-concurrency=1','test/stress/*.mjs'],t=>{
  const burst=t.match(/^# burst-ms (\d+) (\d+) (\d+) (\d+) (\d+) (\d+) (\d+) (\d+) (\d+) (\d+)$/m);
  const fields=['p50Ms','p95Ms','maxMs','workerMaxMs','errors','deliveredOnce','refreshMaxMs','quotaTimeouts','lockTimeouts','beforeReadMs'];
  return {...complete(t),burst:burst&&Object.fromEntries(fields.map((k,i)=>[k,Number(burst[i+1])]))};
});
step('quota',['scripts/test-quota-scenarios.mjs'],t=>({
  valid:/^PASS 389 isolated runs\./m.test(t)
}));
results.functional=results.functional&&results.quota;
step('handoff',['scripts/stress-handoff.mjs']);
step('mutations',['scripts/mutations.mjs'],t=>{
  const match=t.match(/Mutations detected (\d+)\/(\d+)/);
  return {valid:!!match&&Number(match[1])>=13&&match[1]===match[2],score:match?.[0]};
});
if(full||opts.package){
  for(const target of [...selected,'universal']){
    const key='pack-'+target;
    step(key,['scripts/package.mjs','--advisories','--target='+target],()=>{
      const dir='dist/private-'+report.version+'/'+target;
      const files=fs.readdirSync(dir).filter(f=>f.endsWith('-picker.zip'));
      if(files.length!==1||files[0]!==pickerName(report.version,target))return {valid:false};
      const file=target!=='universal'&&opts.variant==='catalog'?'dist/fuel-guard-'+report.version+'-windows.zip':path.join(dir,files[0]);
      const hash=createHash('sha256').update(fs.readFileSync(file)).digest('hex');
      if(hash!==fs.readFileSync(file+'.sha256','utf8').trim().split(/\s+/)[0])return {valid:false};
      if(target==='universal'){
        const zip=path.join('dist',files[0]);
        if(hash!==createHash('sha256').update(fs.readFileSync(zip)).digest('hex')||
           fs.readFileSync(zip+'.sha256','utf8').trim()!==hash+'  '+files[0])return {valid:false};
        report.universalHash=hash;
      }else report.hashes[target]=hash;
      return {valid:true};
    });
    results.perTarget[target]={packaging:results[key]};
  }
}
if(full&&selected.includes('windows-x64')){
  step('upgrade',['scripts/probe-device-upgrade.mjs']);
  step('reset',['scripts/probe-early-reset.mjs']);
  const win=results.perTarget['windows-x64'];
  if(win.packaging)step('firstUse',[...testArgs,'scripts/first-use.mjs'],complete);
  Object.assign(win,{firstUse:results.firstUse,launcher:results.firstUse,rollback:results.firstUse,
    upgrade:results.upgrade,reset:results.reset});
}
// A native installation or rollback never qualifies the shared artifact.
if(opts.variant==='universal'){
  report.hashes={};
  for(const target of selected){
    if(report.universalHash)report.hashes[target]=report.universalHash;
    results.perTarget[target]={packaging:results['pack-universal']===true};
  }
}
const template={version:report.version,openCritical:null,targets:{}};
for(const [target,sha256] of Object.entries(report.hashes)){
  template.targets[target]={sha256,target,variant:opts.variant,ci:'untested',selfApproved:null,
    openCritical:null,maintainerApproved:false,supportReviewed:false,
    fixtures:{launcher:'untested',firstUse:'untested',upgrade:'untested',reset:'untested',rollback:'untested'},
    field:{source:'unverified',reviewed:false,consecutiveFailures:null,missedRefreshWrites:null,days:[]},
    kind:'unverified',independent:false,reviewed:false,
    ...Object.fromEntries(checks.map(k=>[k,'untested']))};
}
fs.writeFileSync(out+'/evidence-template.json',JSON.stringify(template,null,2)+'\n');
const review=opts.evidence?JSON.parse(fs.readFileSync(opts.evidence)):null;
report.gates=gates(results,report.version,report.hashes,review,report.clean,opts.target,opts.variant);
report.status=report.gates[required]&&Object.values(results).every(Boolean)?'passed':'blocked';
if(process.env.GITHUB_ACTIONS==='true'&&process.env.GITHUB_STEP_SUMMARY){
  const lines=['### Fuel Guard qualification','', '| Suite | Result | Fixture locations |','|---|---|---|'];
  for(const [name,step] of Object.entries(report.steps)){
    const locations=step.failures?.flatMap(x=>x.locations).join(', ')||'—';
    lines.push('| '+name+' | '+(step.ok?'Pass':'Fail')+' | '+locations+' |');
  }
  fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY,lines.join('\n')+'\n');
}
report.finished=new Date().toISOString();
save();
console.log(report.gates,required,report.status,out+'/report.json');
if(report.status!=='passed')process.exitCode=1;
