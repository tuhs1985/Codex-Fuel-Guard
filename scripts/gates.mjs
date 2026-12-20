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

export const checks=['install','trust','execution','quota','configure','warningOnce','restart','isolation','uninstall'];
export function gates(results,version,hashes,review,clean){
  const development=results.functional===true;
  const alpha=development&&results.stress===true&&results.handoff===true&&results.mutations===true;
  const beta=alpha&&results.packaging===true&&results.firstUse===true&&results.upgrade===true&&results.reset===true;
  const missing=Object.keys(targets).filter(target=>{
    const row=review?.targets?.[target];
    return !row||row.kind!=='native-desktop'||row.independent!==true||row.reviewed!==true||
      !/^[a-f0-9]{64}$/.test(hashes[target]??'')||row.sha256!==hashes[target]||
      !checks.every(key=>row[key]==='pass');
  });
  const rc=beta&&clean===true&&review?.version===version&&!missing.length;
  return {development,alpha,beta,rc,stable:rc&&review.openCritical===0,missing};
}
