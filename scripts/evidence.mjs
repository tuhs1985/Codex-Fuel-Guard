// Offline only. Generated observations never grant approval.
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {targets} from './targets.mjs';
import {checks} from './gates.mjs';

const requireValid=ok=>{if(!ok)throw Error('Invalid or mismatched evidence');};
const exact=(o,keys)=>requireValid(o&&typeof o==='object'&&!Array.isArray(o)&&
  Object.keys(o).length===keys.length&&keys.every(k=>Object.hasOwn(o,k)));
const fixed=['version','target','sha256','kind','osVersion','desktop','cli','node','promptCount','latency','outcomes'];
const versions=['osVersion','desktop','cli','node'];
const canonical=(o,keys)=>Object.fromEntries(keys.map(k=>[k,o[k]]));
export function validate(row,expected){
  exact(row,fixed);
  requireValid(Object.hasOwn(targets,row.target)&&typeof row.target==='string'&&
    row.target===expected.target&&row.version===expected.version&&row.sha256===expected.sha256&&
    typeof row.sha256==='string'&&/^[a-f0-9]{64}$/.test(row.sha256)&&
    typeof row.version==='string'&&/^\d+\.\d+\.\d+$/.test(row.version));
  for(const k of versions)requireValid(row[k]===null||typeof row[k]==='string'&&/^\d{1,5}(?:\.\d{1,6}){1,3}$/.test(row[k]));
  requireValid(['native-desktop','cli','simulation'].includes(row.kind)&&
    ['under-1s','1-2s','2-3s','over-3s',null].includes(row.latency)&&
    (row.promptCount===null||Number.isInteger(row.promptCount)&&row.promptCount>=0&&row.promptCount<=999));
  exact(row.outcomes,checks);
  for(const key of checks)requireValid(['pass','fail','blocked','untested'].includes(row.outcomes[key]));
  return {...canonical(row,fixed),outcomes:canonical(row.outcomes,checks)};
}
export function record(mode,row,expected,folder,consent=false){
  const safe=validate(row,expected);
  if(mode==='preview')return safe;
  if(mode==='cancel')return 'cancelled';
  requireValid(['export','import'].includes(mode)&&consent===true);
  const name=[safe.version,safe.target,safe.sha256,safe.kind].join('-')+'.json';
  const data=JSON.stringify(safe,null,2)+'\n';
  fs.mkdirSync(folder,{recursive:true,mode:0o700});
  const dest=path.join(folder,name);
  try{fs.writeFileSync(dest,data,{flag:'wx',mode:0o600,flush:true});}
  catch(e){
    if(e.code!=='EEXIST')throw e;
    const st=fs.lstatSync(dest);
    if(st.isFile()&&st.size===Buffer.byteLength(data)&&fs.readFileSync(dest,'utf8')===data)return 'already recorded';
    throw Error('Conflicting evidence retained for review');
  }
  return 'recorded for manual review';
}
export function binding(report,target,folder){
  requireValid(typeof target==='string'&&Object.hasOwn(targets,target));
  requireValid(report.variant===undefined||['picker','universal'].includes(report.variant));
  const {version,hashes}=report;
  requireValid(typeof version==='string'&&/^\d+\.\d+\.\d+$/.test(version));
  const artifact=report.variant==='universal'?'universal':target;
  const picker=path.join(folder,'private-'+version,artifact,'fuel-guard-'+version+
    (artifact==='windows-x64'?'':'-'+artifact)+'-picker.zip');
  const sha256=createHash('sha256').update(fs.readFileSync(picker)).digest('hex');
  requireValid(sha256===hashes[target]&&sha256===fs.readFileSync(picker+'.sha256','utf8').trim().split(/\s+/)[0]);
  return {target,version,sha256};
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  try{
    const [mode,target,input,...flags]=process.argv.slice(2);
    const expected=binding(JSON.parse(fs.readFileSync('.local/qualification/report.json')),target,'dist');
    const writing=['export','import'].includes(mode);
    requireValid(flags.length===(writing?1:0)&&(!writing||flags[0]==='--confirm'));
    if(mode==='template'){
      requireValid(!input);
      console.log(JSON.stringify({...expected,kind:'simulation',...Object.fromEntries(versions.map(k=>[k,null])),
        promptCount:null,latency:null,outcomes:Object.fromEntries(checks.map(k=>[k,'untested']))},null,2));
    }else{
      const stat=fs.lstatSync(input);
      requireValid(stat.isFile()&&stat.size<=8192);
      const result=record(mode,JSON.parse(fs.readFileSync(input)),expected,'.local/evidence/'+mode,writing);
      console.log(JSON.stringify(result,null,2));
    }
  }catch(e){
    console.error(e.message==='Conflicting evidence retained for review'?e.message:'Evidence refused. Check consent, schema and verified picker.');
    process.exitCode=1;
  }
}
