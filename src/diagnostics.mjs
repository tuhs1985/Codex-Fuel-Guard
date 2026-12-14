import {AppServer} from './protocol.mjs';
import {discoverCodex} from './discovery.mjs';

const expected=['sessionStart','userPromptSubmit','postToolUse'];
const id='fuel-guard-preview@fuel-guard-lab';

export function classifyHooks(rows){
  const own=rows.filter(row=>row.pluginId===id);
  const handlers=expected.map(event=>{
    const matches=own.filter(row=>row.eventName===event);
    const h=matches[0];
    return {event,status:!h?'missing':matches.length>1?'duplicate':
      !h.enabled?'disabled':h.trustStatus==='trusted'?'trusted':'review-required'};
  });
  return {status:handlers.every(x=>x.status==='trusted')?'ready':'attention',handlers};
}

// Explicit diagnostics only. Never run this RPC from a normal hook.
export async function inspectHooks(){
  let rpc;
  try{
    rpc=new AppServer({executable:discoverCodex()});
    const info=await rpc.connect();
    const cliVersion=info?.userAgent?.match(/\/(\d+\.\d+\.\d+[a-zA-Z0-9.-]*)/)?.[1]??'unknown';
    const {data}=await rpc.rpc('hooks/list',{cwds:[process.cwd()]});
    return {...classifyHooks(data[0].hooks),cliVersion};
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
  const {health,mode,plan,coverage,sample,settings,observation,recovery,windows,credits,reason,storageCheck,storage}=report;
  const {overrides,reconciled,...daily}=report.daily??{};
  return {health,mode,plan,coverage,sample,settings,observation,recovery,windows,credits,reason,storageCheck,storage,
    ...(report.daily?{daily}:{}),...(report.last?{lastHook:report.last.at}:{})};
}
