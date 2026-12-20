import {targets} from './targets.mjs';

export function functional(tap,incidents,platform){
  const ok=tap.split(/\r?\n/).filter(line=>/^ok \d+ - /.test(line));
  const skipped=ok.filter(line=>line.includes(' # SKIP'));
  const names=ok.filter(line=>!line.includes(' # SKIP')&&!line.includes(' # TODO'))
    .map(line=>line.replace(/^ok \d+ - /,'').replaceAll('\\\\','\\'));
  const allowed=platform==='win32'?['Unix executable permissions','external Unix launcher']:
    ['discovery survives removed pinned','desktop PATH wins'];
  const missing=Object.entries(incidents).filter(([,prefix])=>typeof prefix!=='string'||!prefix.trim()||names.filter(n=>n.startsWith(prefix)).length!==1).map(([id])=>id);
  const unexpected=skipped.filter(s=>!allowed.some(a=>s.includes(' - '+a)));
  const pass=Number(tap.match(/^# pass (\d+)/m)?.[1]);
  const count=Object.keys(incidents).length;
  return {pass,skips:skipped.length,incidents:count,missing,
    valid:pass>0&&count>0&&!missing.length&&!unexpected.length&&
      Number(tap.match(/^# skipped (\d+)/m)?.[1])===skipped.length&&/^# todo 0$/m.test(tap)};
}

export const checks=['install','trust','execution','quota','configure','warningOnce','restart','isolation','uninstall',
  'guiImport','sessionStart','userPromptSubmit','postToolUse','status','doctor','override','permissionReview',
  'upgrade','pairedRollback','ordinaryReceipt','persistentReceipt','persistentOnce','extensionRequest','userDecision'];
// Counts are independently reviewed for this exact native archive. A synthetic
// run, missing day or rounded percentage must never pass the field gate.
export function fieldReady(field){
  if(field?.source!=='native-workload'||field.reviewed!==true||field.consecutiveFailures!==0||
     field.missedRefreshWrites!==0||!Array.isArray(field.days)||field.days.length<2||field.days.length>30)return false;
  const seen=new Set();
  let total=0,ok=0;
  for(const d of field.days){
    if(typeof d?.date!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(d.date)||seen.has(d.date)||
      !Number.isFinite(Date.parse(d.date))||new Date(d.date).toISOString().slice(0,10)!==d.date||
      !Number.isSafeInteger(d.attempts)||d.attempts<=0||!Number.isSafeInteger(d.successes)||
      d.successes<0||d.successes>d.attempts)return false;
    seen.add(d.date);
    total+=d.attempts;
    ok+=d.successes;
  }
  return total>=100&&Number.isSafeInteger(total*100)&&ok*100>=total*99;
}

export function gates(results,version,hashes,review,clean){
  const development=results.functional===true;
  const alpha=development&&results.stress===true&&results.handoff===true&&results.mutations===true;
  const beta=alpha&&results.packaging===true&&results.firstUse===true&&results.upgrade===true&&results.reset===true;
  const missing=Object.keys(targets).filter(target=>{
    const row=review?.targets?.[target];
    return !row||row.kind!=='native-desktop'||row.independent!==true||row.reviewed!==true||
      !/^[a-f0-9]{64}$/.test(hashes[target]??'')||row.sha256!==hashes[target]||
      !fieldReady(row.field)||!checks.every(key=>row[key]==='pass');
  });
  const rc=beta&&clean===true&&review?.version===version&&!missing.length;
  return {development,alpha,beta,rc,stable:rc&&review.openCritical===0,missing};
}
