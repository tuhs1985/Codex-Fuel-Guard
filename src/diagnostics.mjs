import {AppServer} from './protocol.mjs';
import {discoverCodex} from './discovery.mjs';

import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';

const plugin='fuel-guard-preview';
const sourceName=/^[a-zA-Z0-9][a-zA-Z0-9._-]*$/;
const release=/^\d+\.\d+\.\d+$/;
const expected=['sessionStart','userPromptSubmit','postToolUse'];

// Cache location is authoritative for CLI calls. Never select by recency or
// an installed sibling. Hooks themselves continue to use Codex's PLUGIN_DATA.
export function installation(entry,env=process.env){
  const home=env.CODEX_HOME||path.join((process.platform==='win32'?env.USERPROFILE:env.HOME)||os.homedir(),'.codex');
  if(!path.isAbsolute(home)||!path.isAbsolute(entry))throw Error('Absolute profile and entry required');
  const cache=path.join(home,'plugins','cache');
  const parts=path.relative(cache,entry).split(path.sep);
  const [source,name,version,file]=parts;
  if(parts.length!==4||!sourceName.test(source)||name!==plugin||!release.test(version)||file!=='plugin.mjs')
    throw Error('Unknown Fuel Guard cache layout');
  const manifest=JSON.parse(fs.readFileSync(path.join(path.dirname(entry),'.codex-plugin','plugin.json'),'utf8'));
  if(manifest.name!==name||manifest.version!==version)throw Error('Conflicting plugin manifest');
  const data=path.join(home,'plugins','data',name+'-'+source);
  if(env.PLUGIN_DATA&&(!path.isAbsolute(env.PLUGIN_DATA)||path.relative(data,env.PLUGIN_DATA)))
    throw Error('Conflicting plugin data path');
  const launcher=process.platform==='win32'?entry:path.join(path.dirname(entry),'launch.sh');
  return {id:name+'@'+source,version,entry,launcher,cache,data};
}

// A retained cache can outlive an enabled install. Never open another copy's database.
export function otherCopies(active){
  const copies=[];
  for(const source of fs.readdirSync(active.cache,{withFileTypes:true})){
    if(!source.isDirectory()||!sourceName.test(source.name))continue;
    const folder=path.join(active.cache,source.name,plugin);
    if(!fs.existsSync(folder))continue;
    for(const v of fs.readdirSync(folder,{withFileTypes:true})){
      if(!v.isDirectory()||!release.test(v.name))continue;
      const entry=path.join(folder,v.name,'plugin.mjs');
      if(path.relative(entry,active.entry)&&fs.existsSync(entry))
        copies.push({id:plugin+'@'+source.name,version:v.name});
    }
  }
  return copies;
}

// Environment-based commands contain no expanded version path. Bind the live
// row to this installation's hooks file and the exact native command in it.
function matchesLauncher(row,active,event){
  if(!active.entry)return !active.launcher;
  const root=path.dirname(active.entry);
  const file=path.join(path.dirname(active.entry),'hooks','hooks.json');
  if(row.source!=='plugin'||row.sourcePath!==file)return false;
  try{
    const key=event[0].toUpperCase()+event.slice(1);
    const groups=JSON.parse(fs.readFileSync(file,'utf8')).hooks[key];
    if(groups.length!==1||groups[0].hooks.length!==1)return false;
    const h=groups[0].hooks[0],win=process.platform==='win32';
    if(h.type!=='command'||typeof row.command!=='string'||!row.command)return false;
    if(Object.hasOwn(h,'commandWindows')){
      return row.command===(win?h.commandWindows:h.command)&&
        row.command.includes(win?'"$env:PLUGIN_ROOT/plugin.mjs"':'"$PLUGIN_ROOT/launch.sh"');
    }
    // Native packages use a braced placeholder. Accept only the complete
    // registered command or its exact expansion for this installation.
    const token='$'+'{PLUGIN_ROOT}';
    const launcher=path.basename(active.launcher??active.entry);
    return h.command?.includes('"'+token+'/'+launcher+'"')&&
      [token,root,root.replaceAll('\\','/')].some(value=>row.command===h.command.replaceAll(token,()=>value));
  }catch{return false;}
}

export function classifyHooks(rows,active){
  if(!active)return {status:'unverified',reason:'unknown-installation'};
  const own=rows.filter(row=>row.pluginId===active.id);
  const otherEnabled=[...new Set(rows.filter(row=>row.enabled&&row.pluginId?.startsWith(plugin+'@')&&
    row.pluginId!==active.id&&expected.includes(row.eventName)).map(row=>row.pluginId))];
  const handlers=expected.map(event=>{
    const matches=own.filter(row=>row.eventName===event);
    const h=matches[0];
    return {event,status:!h?(own.length?'missing':'unverified'):matches.length>1?'duplicate':!h.enabled?'disabled':
      !matchesLauncher(h,active,event)?'entry-mismatch':
      h.trustStatus==='trusted'?'trusted':'review-required'};
  });
  // A local app-server may not enumerate remote desktop registrations.
  return {status:!own.length?'unverified':otherEnabled.length||handlers.some(x=>x.status!=='trusted')?
    'attention':'ready',handlers,otherEnabled};
}

// Read only Codex's canonical, single-handler state tables during explicit
// diagnostics. Saved hashes are historical and not bound to this cache version.
// Never display TOML, hashes, or parser errors. Unknown formats stay unknown.
function savedRecords(active){
  try{
    const file=path.resolve(active.cache,'..','..','config.toml');
    const stat=fs.lstatSync(file);
    if(!stat.isFile()||stat.size>2*1024*1024)return;
    const text=fs.readFileSync(file,'utf8');
    if(text.includes('"""')||text.includes("'''"))return;
    const keys=new Map(expected.map(event=>{
      const name=event.replace(/[A-Z]/g,c=>'_'+c.toLowerCase());
      return ['[hooks.state."'+active.id+':hooks/hooks.json:'+name+':0:0"]',event];
    }));
    const records=new Map();
    let fields;
    for(const line of text.split(/\r?\n/)){
      const s=line.trim();
      if(!s||s.startsWith('#'))continue;
      if(s.startsWith('[')){
        const event=keys.get(s);
        fields=undefined;
        if(!event)continue;
        if(records.has(event))return;
        fields=new Set();
        records.set(event,fields);
      }else if(fields){
        const key=/^(trusted_hash|trusted_content_hash)\s*=\s*"sha256:[a-f0-9]{64}"$/.exec(s)?.[1];
        if(!key||fields.has(key))return;
        fields.add(key);
      }
    }
    return records;
  }catch{return;}
}

export function hookEvidence(report,active,observation,now=Date.now()){
  if(!active)return report;
  const records=savedRecords(active);
  const trace=observation?.hookRuns;
  const handlers=expected.map(event=>{
    const fields=records?.get(event);
    const last=trace?.id===active.id&&trace.version===active.version?trace[event]:undefined;
    const at=Number.isSafeInteger(last)&&last>0&&last<=now?last:null;
    return {event,status:report.handlers?.find(h=>h.event===event)?.status??'unverified',
      savedTrust:!records?'unknown':fields?.has('trusted_hash')&&fields.has('trusted_content_hash')?'recorded':'not-found',
      lastRun:at,activity:!at?'unobserved':now-at>90000?'stale':'fresh'};
  });
  if(report.status!=='unverified')return Object.assign(report,{handlers});
  return {...report,reason:report.reason??'source-not-listed',handlers};
}

// Explicit diagnostics only. Never run this RPC from a normal hook.
export async function inspectHooks(active,observation){
  let rpc,report,phase='app-server-start';
  try{
    const executable=discoverCodex();
    if(!active)return {status:'unverified',reason:'unknown-installation'};
    rpc=new AppServer({executable});
    const info=await rpc.connect();
    const cliVersion=info?.userAgent?.match(/\/(\d+\.\d+\.\d+[a-zA-Z0-9.-]*)/)?.[1]??'unknown';
    phase='hooks-read';
    const {data}=await rpc.rpc('hooks/list',{cwds:[process.cwd()]});
    report={...classifyHooks(data[0].hooks,active),cliVersion};
  }catch(e){report={status:'unverified',reason:e.code==='CODEX_NOT_FOUND'?'codex-not-found':phase};}
  finally{rpc?.close();}
  return hookEvidence(report,active,observation);
}

export function storageReason(error){
  if(error.code==='PROBE_CLEANUP')return 'probe-cleanup-failed';
  if(['EPERM','EACCES'].includes(error.code)||[8,14].includes(error.errcode&255))
    return 'access-or-open-denied';
  if([5,6].includes(error.errcode&255))return 'busy';
  if(error instanceof SyntaxError||[11,26].includes(error.errcode&255))return 'invalid-data';
  return 'unreadable';
}

// Avoid distributing other threads' grants, IDs and diagnostic history to a chat.
export function summary(report){
  const {health,mode,plan,coverage,sample,settings,observation,recovery,windows,credits,reason,storageCheck,storage,readMode}=report;
  const {overrides,reconciled,...daily}=report.daily??{};
  const stats=report.reliability;
  const reliability=stats&&{status:stats.status,today:stats.today,lastSuccess:stats.lastSuccess,
    consecutiveFailures:stats.consecutiveFailures,outageMs:stats.outageMs,detailsUntil:stats.detailsUntil,
    missedRefreshWrites:stats.missedRefreshWrites};
  return {reliability,deliveryTest:report.deliveryTest,health,mode,plan,coverage,sample,settings,observation,recovery,windows,credits,reason,storageCheck,storage,readMode,
    ...(report.daily?{daily}:{}),...(report.last?{lastHook:report.last.at}:{})};
}

// Construct a new document. Never redact a raw doctor response in place.
export function shareReport(r){
  const pick=(v,...list)=>list.includes(v)?v:'unknown';
  const version=v=>typeof v==='string'&&/^\d{1,4}\.\d{1,4}\.\d{1,4}(?:-(?:alpha|beta|rc)(?:\.\d{1,4}){1,3})?$/.test(v)?v:'unknown';
  const coverage=k=>pick(r.coverage?.[k],'fresh','stale','expired','not-applicable','unavailable');
  const runtime=r.runtime,hooks=r.hooks;
  return {
    platform:pick(runtime?.platform,'win32','darwin','linux'),arch:pick(runtime?.arch,'arm64','x64'),
    plugin:version(r.installation?.version),node:version(runtime?.version),cli:version(hooks?.cliVersion),
    runtime:pick(runtime?.source,'external','bundled'),
    health:pick(r.health,'healthy','degraded','stale','unavailable','storage-unavailable','unobserved'),
    recovery:pick(r.recovery,'backed-up','pending','awaiting-hook','conflict'),
    weekly:coverage('weekly'),fiveHour:coverage('fiveHour'),credits:coverage('credits'),
    enumeration:pick(hooks?.reason??hooks?.status,'unverified','ready','attention','source-not-listed',
      'codex-not-found','app-server-start','hooks-read'),
    handlers:expected.map(event=>{
      const h=Array.isArray(hooks?.handlers)&&hooks.handlers.find(x=>x?.event===event);
      return {event,live:pick(h?.status,'trusted','unverified','duplicate','disabled','entry-mismatch','missing','review-required'),
        saved:pick(h?.savedTrust,'recorded','not-found'),activity:pick(h?.activity,'fresh','stale','unobserved')};
    }),
    test:pick(r.deliveryTest?.output,'none','expired','armed','written','uncertain'),receipt:'unverified'
  };
}

export function nextAction({hooks,health,reason,recovery,daily,installation}){
  if(recovery==='conflict')return 'Preserve both ledger files and reconcile the conflicting records before editing settings.';
  if(health==='storage-unavailable')return reason==='busy'?'Retry after concurrent writes finish.':'Check profile storage access in a local terminal. Preserve the existing ledger.';
  if(hooks?.otherEnabled?.length)return 'Disable duplicate Fuel Guard registrations and check the active source.';
  if(hooks?.reason==='codex-not-found'||reason==='codex-not-found')return 'Check the Codex executable against the platform prerequisites.';
  if(hooks?.status==='attention')return 'Review the source, enabled state and trust of each handler in Settings → Hooks.';
  if(health==='stale'||health==='unavailable'||reason==='timeout')return 'Check Codex sign-in and retry after the next ordinary tool use.';
  if(daily?.resetCheck==='insufficient-increase')return 'Weekly data arrived but the increase cannot confirm an early refill. Verify the ledger before request-reconcile. Weekly alerts continue for fresh readings.';
  if(daily?.resetCheck==='unverified-opening')return 'The prior weekly reading lacks verified account or bucket evidence. Keep the ledger and wait for a verified reset.';
  if(daily?.status==='provisional')return 'Weekly alerts continue. Daily spending may be incomplete. Use request-reconcile --profile TOTAL with an independent ledger and desktop approval or wait for a verified new day.';
  if(daily?.resetCheck==='awaiting-confirmation')return 'Early weekly refill pending. Recheck after an ordinary hook at least 15 seconds later.';
  if(hooks?.handlers?.some(h=>h.activity!=='fresh'))return 'Check hook activity after a new session, prompt and ordinary tool use.';
  if(hooks?.status==='unverified')return 'Verify live trust in Settings → Hooks. Saved trust and execution are separate evidence.';
  if(daily?.status==='unconfigured')return 'Choose daily pacing or disable it in Fuel Configure.';
  if(health!=='healthy')return 'Review coverage and recovery in Fuel Doctor.';
  if(installation?.otherCached?.length)return 'Check the enabled source before removing older cached versions.';
  return 'No action needed for observed coverage.';
}
