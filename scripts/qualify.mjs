import {failures} from './failures.mjs';
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {spawnSync} from 'node:child_process';
import {parseArgs} from 'node:util';
import {fileURLToPath} from 'node:url';
import {functional,gates,checks} from './gates.mjs';
import {targets} from './targets.mjs';
import incidents from './incidents.json' with {type:'json'};
import {version} from 'node:process';

process.chdir(fileURLToPath(new URL('../',import.meta.url)));
const {values:opts}=parseArgs({options:{portable:{type:'boolean'},package:{type:'boolean'},
  require:{type:'string'},evidence:{type:'string'}}});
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
const results={};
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
const testArgs=['--test','--test-reporter=tap','--test-concurrency=2'];
const complete=t=>({valid:/^# pass [1-9]\d*$/m.test(t)&&/^# skipped 0$/m.test(t)&&/^# todo 0$/m.test(t),
  pass:Number(t.match(/^# pass (\d+)/m)?.[1])});
step('functional',[...testArgs,'test/*.test.mjs'],t=>functional(t,incidents,process.platform));
// Keep the 48-process workload isolated from the fault suite. Preserve all deadlines.
step('stress',['--test','--test-reporter=tap','--test-concurrency=1','test/stress/*.mjs'],t=>{
  const burst=t.match(/^# burst-ms (\d+) (\d+) (\d+) (\d+) (\d+) (\d+) (\d+) (\d+) (\d+)$/m);
  return {...complete(t),burstMs:burst?.slice(1).map(Number)};
});
step('handoff',['scripts/stress-handoff.mjs']);
step('mutations',['scripts/mutations.mjs'],t=>{
  const match=t.match(/Mutations detected (\d+)\/(\d+)/);
  return {valid:!!match&&Number(match[1])>=11&&match[1]===match[2],score:match?.[0]};
});
if(full||opts.package){
  step('packaging',['scripts/package-all.mjs'],()=>{
    for(const target of Object.keys(targets)){
      const dir='dist/private-'+report.version+'/'+target;
      const files=fs.readdirSync(dir).filter(f=>f.endsWith('-picker.zip'));
      if(files.length!==1)return {valid:false};
      const file=path.join(dir,files[0]);
      const hash=createHash('sha256').update(fs.readFileSync(file)).digest('hex');
      if(hash!==fs.readFileSync(file+'.sha256','utf8').trim().split(/\s+/)[0])return {valid:false};
      report.hashes[target]=hash;
    }
    return {valid:true};
  });
}
if(full){
  step('upgrade',['scripts/probe-device-upgrade.mjs']);
  step('reset',['scripts/probe-early-reset.mjs']);
  if(results.packaging)step('firstUse',[...testArgs,'scripts/first-use.mjs'],complete);
}
const template={version:report.version,openCritical:null,targets:{}};
for(const [target,sha256] of Object.entries(report.hashes)){
  template.targets[target]={sha256,
    field:{source:'unverified',reviewed:false,consecutiveFailures:null,missedRefreshWrites:null,days:[]},
    kind:'unverified',independent:false,reviewed:false,
    ...Object.fromEntries(checks.map(k=>[k,'untested']))};
}
fs.writeFileSync(out+'/evidence-template.json',JSON.stringify(template,null,2)+'\n');
const review=opts.evidence?JSON.parse(fs.readFileSync(opts.evidence)):null;
report.gates=gates(results,report.version,report.hashes,review,report.clean);
report.status=report.gates[required]&&Object.values(results).every(Boolean)?'passed':'blocked';
report.finished=new Date().toISOString();
save();
console.log(report.gates,required,report.status,out+'/report.json');
if(report.status!=='passed')process.exitCode=1;
