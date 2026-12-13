// Disposable, sequential 0.3.3 -> candidate -> 0.3.3 -> candidate migration.
// Both packages receive synthetic quota. Never open the signed-in profile.
import {execFileSync} from 'node:child_process';
import {pathToFileURL} from 'node:url';
import {DatabaseSync,backup} from 'node:sqlite';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
// The distribution suite supplies the entry from its disposable installation.
const alpha=await import(process.argv[2]?pathToFileURL(path.resolve(process.argv[2])):'../src/plugin.mjs');

process.env.TZ='UTC';
const lab=fs.mkdtempSync(path.join(os.tmpdir(),'fg-upgrade-'));
const join=(...parts)=>path.join(lab,...parts);
const user='fixture-grant',peer='fixture-peer';
const date='2026-12-13',epoch=Date.parse(date+'T02:00Z');
const reset=epoch/1000+604800;
let at=epoch;
async function sample(plugin,dir,n){
  at+=20000;
  await plugin.observe({session_id:user,hook_event_name:'PostToolUse'},{
    dir,now:()=>at,read:async()=>({accountId:'fixture',rateLimits:{limitId:'codex',
      planType:'prolite',primary:{windowDurationMins:10080,resetsAt:reset,usedPercent:100-n}}})});
}
async function snapshot(from,to){
  fs.mkdirSync(to);
  const sql=new DatabaseSync(path.join(from,'shadow.sqlite'),{readOnly:true});
  try{await backup(sql,path.join(to,'shadow.sqlite'));}finally{sql.close();}
  fs.copyFileSync(path.join(from,'daily-recovery.json'),path.join(to,'daily-recovery.json'));
}
try{
  execFileSync('git',['archive','--format=tar','-o',join('old.tar'),'v0.3.3','src']);
  execFileSync('tar.exe',['-xf',join('old.tar'),'-C',lab]);
  const prior=await import(pathToFileURL(join('src','plugin.mjs')));
  const original=join('original'),candidate=join('candidate'),rollback=join('rollback');
  const change=(dir,extra)=>prior.changeAllowance(dir,{issuer:user,date,authorized:true,scope:'thread',...extra},at);
  await sample(prior,original,65);
  change(original,{operation:'reconcile',baseline:69,used:4,reset});
  change(original,{scope:'shared',limit:19});
  change(original,{scope:'shared',revoke:true});
  change(original,{limit:22});
  await snapshot(original,candidate);
  const verify=(plugin,dir,used)=>{
    const d=plugin.doctor(dir,at,user).daily;
    assert.equal(d.baseline,69);assert.equal(d.used,used);assert.equal(d.limit,22);
    assert.equal(d.overrides.length,3);assert.equal(d.overrides[1].limit,null);
    assert.equal(plugin.doctor(dir,at,peer).daily.limit,15);
  };
  await sample(alpha,candidate,60);
  verify(alpha,candidate,9);
  fs.unlinkSync(path.join(candidate,'shadow.sqlite'));
  await sample(alpha,candidate,61);
  verify(alpha,candidate,9);
  await snapshot(original,rollback);
  await sample(prior,rollback,61);
  change(rollback,{operation:'reconcile',baseline:69,used:9,reset});
  verify(prior,rollback,9);
  await sample(alpha,rollback,61);
  alpha.changeAllowance(rollback,{operation:'reconcile',issuer:user,date,scope:'shared',
    authorized:true,baseline:69,used:9,reset,low:60},at);
  await sample(alpha,rollback,59);
  verify(alpha,rollback,10);
  console.log('Sequential upgrade, primary loss, rollback, reconciliation and re-upgrade passed.');
}finally{fs.rmSync(lab,{recursive:true,maxRetries:4});}
