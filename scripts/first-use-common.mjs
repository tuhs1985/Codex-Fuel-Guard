import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
import {pathToFileURL} from 'node:url';
import {createHash} from 'node:crypto';

export const fixtureId='fixture-owner';
export const hash=f=>createHash('sha256').update(fs.readFileSync(f)).digest('hex');
export const fixtureReading=reset=>({rateLimits:{limitId:'codex',planType:'pro',
  primary:{windowDurationMins:10080,usedPercent:30,resetsAt:reset}}});

export function verifyRegistration(hooks,skills,launcher){
  assert.deepEqual(skills,['fuel-configure','fuel-doctor','fuel-override','fuel-status']);
  assert.deepEqual(hooks.map(h=>h.eventName).sort(),['postToolUse','sessionStart','userPromptSubmit']);
  for(const h of hooks){
    assert.ok(h.enabled&&h.trustStatus==='untrusted');
    assert.ok(h.command.replaceAll('\\','/').includes(launcher.replaceAll('\\','/')),h.command);
  }
}

export function restrictedPreview(target,status,call){
  const original=hash(path.join(target,'shadow.sqlite'));
  assert.throws(()=>fs.writeFileSync(path.join(target,'canary'),'fixture'),/EACCES|EPERM|EROFS/);
  const restricted=status('--read-only');
  assert.equal(restricted.readMode,'verified-copy',JSON.stringify(restricted));
  const setup=JSON.parse(call('setup'));
  assert.equal(setup.daily.left,null);
  assert.equal(setup.coverage.fiveHour,'not-applicable');
  assert.equal(setup.hooks.handlers.length,3);
  assert.equal(JSON.parse(call('report')).plugin,setup.installation.version);
  assert.match(JSON.parse(call('preview-test')).confirmation,/^Fuel Guard test /);
  const confirmation=JSON.parse(call('preview','creditStep=5','dailyLimit=15','weeklyThresholds=35,15,5')).confirmation;
  assert.equal(hash(path.join(target,'shadow.sqlite')),original);
  assert.equal(restricted.settings.creditStep,25);
  return confirmation;
}

// Invoke the installed commands only in an isolated, signed-out fixture. The
// caller supplies fake readings and a local copy. This cannot establish trust.
export async function rehearseKit({observe,data,call,invoke}){
  assert.equal(JSON.parse(call('setup')).health,'unobserved');
  const reset=Math.floor(Date.now()/1000)+86400;
  const seed=async()=>observe({session_id:fixtureId,hook_event_name:'UserPromptSubmit'},
    {dir:data,read:async()=>fixtureReading(reset)});
  await seed();
  const status=()=>JSON.parse(call('status','--read-only'));
  for(const event of ['SessionStart','UserPromptSubmit','PostToolUse'])invoke(event);
  assert.equal(status().daily.status,'unconfigured');
  const save=JSON.parse(call('preview','dailyLimit=off','creditStep=5'));
  assert.equal(status().settings.creditStep,25);
  assert.match(invoke('UserPromptSubmit',save.confirmation+'\n'),/confirmation accepted/);
  await seed(); // Changing the credit interval invalidates cached quota.
  const before=status();
  assert.equal(before.settings.creditStep,5);
  assert.equal(before.daily.status,'disabled');
  const p=JSON.parse(call('preview-test','gap'));
  assert.match(invoke('UserPromptSubmit',p.confirmation+'\r\n'),/Test armed/);
  assert.doesNotMatch(invoke('PostToolUse','','kit-peer-project'),/SYNTHETIC/);
  const first=invoke('PostToolUse');
  assert.match(first,/SYNTHETIC.*21% to 4%.*checkpoint/i);
  assert.equal(first.match(/SYNTHETIC/g).length,1);
  assert.doesNotMatch(invoke('PostToolUse'),/SYNTHETIC/);
  const result=status();
  assert.deepEqual(result.windows,before.windows);
  assert.deepEqual(result.daily,before.daily);
  assert.equal(result.deliveryTest.scenario,'gap');
  assert.equal(result.deliveryTest.output,'written');
  assert.equal(result.deliveryTest.receipt,'unverified');
  const report=JSON.parse(call('report'));
  assert.equal(report.test,'written');
  assert.equal(report.receipt,'unverified');
  assert.ok(!JSON.stringify(report).includes(fixtureId));
  return result;
}

// Exercise stdin and the public CLI of an extracted picker. Preload only a
// fixture transport in the disposable Node process. Never change a Codex binary.
export async function rehearseTransfer(lab,root,env){
  const version=JSON.parse(fs.readFileSync(path.join(root,'.codex-plugin/plugin.json'))).version;
  const api=await import(pathToFileURL(path.join(root,'plugin.mjs')));
  const clock=Date.parse('2026-12-13T12:00:00Z'),reset=clock/1000+600000;
  const originalZone=process.env.TZ;
  process.env.TZ='UTC';
  try{
    const make=async(name,left,source)=>{
      const home=path.join(lab,'handoff '+name,'.codex');
      const base=path.join(home,'plugins','cache','fuel-guard-lab','fuel-guard-preview',version);
      const data=path.join(home,'plugins','data','fuel-guard-preview-fuel-guard-lab');
      fs.cpSync(root,base,{recursive:true});
      const raw={accountId:'private-fixture-id',rateLimits:{limitId:'codex',planType:'pro',
        primary:{windowDurationMins:10080,usedPercent:100-left,resetsAt:reset}}};
      const when=clock+(source?0:1000);
      await api.observe({session_id:fixtureId,hook_event_name:'PostToolUse'},
        {dir:data,initialize:source,now:()=>when,read:async()=>raw});
      if(!source)api.changeAllowance(data,{operation:'configure',issuer:fixtureId,authorized:true,
        date:'2026-12-13',changes:{dailyLimit:15}},when);
      const preload=path.join(home,'fixture-only.mjs');
      fs.writeFileSync(preload,`
        import {AppServer} from ${JSON.stringify(pathToFileURL(path.join(base,'protocol.mjs')).href)};
        Date.now=()=>${when};
        AppServer.prototype.connect=async()=>{};
        AppServer.prototype.rpc=async method=>{
          if(method!=='account/rateLimits/read')throw Error('unexpected RPC');
          return ${JSON.stringify(raw)};
        };`);
      const run=(cmd,input,tail=[],fail=false)=>{
        const result=spawnSync(process.execPath,['--import',pathToFileURL(preload).href,path.join(base,'plugin.mjs'),
          cmd,'--profile',...tail],{cwd:lab,input:input?input+'\r\n':'',env:{...env,CODEX_HOME:home,
          PLUGIN_DATA:undefined,CODEX_THREAD_ID:undefined,TZ:'UTC'},windowsHide:true,encoding:'utf8',timeout:10000});
        assert.ifError(result.error);
        assert.equal(result.status,fail?1:0,result.stderr);
        assert.doesNotMatch(result.stderr,/FG1\.|private-fixture-id|synthetic-secret/);
        if(fail){assert.equal(result.stdout,'');return;}
        return cmd==='handoff-export'?result.stdout.trim():JSON.parse(result.stdout);
      };
      return {run,data};
    };
    const a=await make('source',80,true),b=await make('destination',74,false);
    const code=a.run('handoff-export');
    assert.match(code,/^FG1\./);
    b.run('handoff-preview','synthetic-secret',[],true);
    b.run('handoff-preview','x'.repeat(2050),[],true);
    b.run('handoff-apply',code,[],true);
    const before=hash(path.join(b.data,'daily-recovery.json'));
    const p=b.run('handoff-preview',code);
    assert.deepEqual(p.after,{used:6,left:9,floor:65});
    const flags=['--confirm='+p.confirmation];
    assert.equal(hash(path.join(b.data,'daily-recovery.json')),before);
    assert.equal(b.run('handoff-apply',code,flags).status,'applied');
    b.run('handoff-apply',code,flags,true);
    assert.equal(b.run('handoff-preview',code).status,'already-covered');
    const {daily}=b.run('status',null,['--read-only']);
    assert.equal(daily.accounting.scope,'reconciled-snapshot');
    assert.equal(daily.used,6);
    assert.equal(daily.floor,65);
    assert.equal(a.run('status',null,['--read-only']).daily.used,0);
  }finally{
    if(originalZone===undefined)delete process.env.TZ;else process.env.TZ=originalZone;
  }
}
