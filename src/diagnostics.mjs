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
  const home=env.CODEX_HOME||path.join(env.USERPROFILE||os.homedir(),'.codex');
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
  return {id:name+'@'+source,version,entry,cache,data};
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

export function classifyHooks(rows,active){
  if(!active)return {status:'unverified',reason:'unknown-installation'};
  const own=rows.filter(row=>row.pluginId===active.id);
  const otherEnabled=[...new Set(rows.filter(row=>row.enabled&&row.pluginId?.startsWith(plugin+'@')&&
    row.pluginId!==active.id&&expected.includes(row.eventName)).map(row=>row.pluginId))];
  const handlers=expected.map(event=>{
    const matches=own.filter(row=>row.eventName===event);
    const h=matches[0];
    const command=h?.command?.replaceAll('\\','/');
    const target=active.entry?.replaceAll('\\','/');
    return {event,status:!h?'missing':matches.length>1?'duplicate':!h.enabled?'disabled':
      target&&!command?.includes(target)?'entry-mismatch':
      h.trustStatus==='trusted'?'trusted':'review-required'};
  });
  // A local app-server may not enumerate remote desktop registrations.
  return {status:!own.length?'unverified':otherEnabled.length||handlers.some(x=>x.status!=='trusted')?
    'attention':'ready',handlers,otherEnabled};
}

// Explicit diagnostics only. Never run this RPC from a normal hook.
export async function inspectHooks(active){
  let rpc;
  try{
    rpc=new AppServer({executable:discoverCodex()});
    const info=await rpc.connect();
    const cliVersion=info?.userAgent?.match(/\/(\d+\.\d+\.\d+[a-zA-Z0-9.-]*)/)?.[1]??'unknown';
    const {data}=await rpc.rpc('hooks/list',{cwds:[process.cwd()]});
    return {...classifyHooks(data[0].hooks,active),cliVersion};
  }catch(e){return {status:'unverified',reason:e.code==='CODEX_NOT_FOUND'?'codex-not-found':'hooks-read'};}
  finally{rpc?.close();}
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
  return {health,mode,plan,coverage,sample,settings,observation,recovery,windows,credits,reason,storageCheck,storage,readMode,
    ...(report.daily?{daily}:{}),...(report.last?{lastHook:report.last.at}:{})};
}
