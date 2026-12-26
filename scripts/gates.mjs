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
    if(!d||typeof d.date!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(d.date)||seen.has(d.date)||
      !Number.isFinite(Date.parse(d.date))||new Date(d.date).toISOString().slice(0,10)!==d.date||
      !Number.isSafeInteger(d.attempts)||d.attempts<=0||!Number.isSafeInteger(d.successes)||
      d.successes<0||d.successes>d.attempts)return false;
    seen.add(d.date);
    total+=d.attempts;
    ok+=d.successes;
  }
  return total>=100&&Number.isSafeInteger(total*100)&&ok*100>=total*99;
}

export function gates(results,version,hashes,review,clean,selected,variant='picker'){
  const names=Object.keys(targets);
  if(selected!==undefined&&!names.includes(selected))throw Error('Unknown target');
  if(!['picker','universal'].includes(variant)&&!(variant==='catalog'&&selected==='windows-x64'))throw Error('Unknown variant');
  const development=results.functional===true;
  const alpha=development&&results.stress===true&&results.handoff===true&&results.mutations===true;
  const matrix={};
  for(const target of names){
    const row=review?.targets?.[target],sha256=hashes[target];
    const present=typeof sha256==='string'&&/^[a-f0-9]{64}$/.test(sha256);
    const bound=present&&review?.version===version&&row?.target===target&&row.variant===variant&&row.sha256===sha256;
    const blockers=[];
    if(!present)blockers.push('missing-artifact');
    if(!alpha)blockers.push('shared-tests');
    const local=results.perTarget?.[target];
    if(local?.packaging!==true)blockers.push('package');
    if(!['firstUse','upgrade','reset','rollback','launcher'].every(k=>
      local?.[k]===true||(local?.[k]===undefined&&bound&&row?.fixtures?.[k]==='pass')))
      blockers.push('target-fixtures');
    if(review?.openCritical>0||row?.openCritical>0)blockers.push('critical');
    const beta=!blockers.length;
    if(!clean)blockers.push('dirty');
    if(!bound)blockers.push('artifact-review');
    if(!bound||row.ci!=='pass')blockers.push('ci');
    if(!bound||review.openCritical!==0||row.openCritical!==0)blockers.push('critical-review');
    if(!bound||row.kind!=='native-desktop'||row.independent!==true||row.reviewed!==true||
      row.selfApproved!==false||!checks.every(k=>row[k]==='pass'))blockers.push('desktop');
    if(!bound||!fieldReady(row.field))blockers.push('field');
    const rc=!blockers.length;
    if(!bound||row.maintainerApproved!==true||row.supportReviewed!==true)blockers.push('signoff');
    const stable=!blockers.length;
    matrix[target]={version,target,variant,sha256:sha256??null,beta,rc,stable,blockers,
      level:stable?'stable':rc?'rc':beta?'beta':present?'experimental':'unavailable'};
  }
  const scope=selected?[selected]:names;
  const all=k=>scope.every(t=>matrix[t][k]);
  return {development,alpha,beta:all('beta'),rc:all('rc'),stable:all('stable'),
    missing:scope.filter(t=>!matrix[t].rc),matrix};
}
