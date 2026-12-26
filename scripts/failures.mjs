// Expose only fixture locations, safe codes and benchmark numbers. Keep raw TAP local.
export function failures(tap){
  return tap.replaceAll('\r\n','\n').split(/^not ok \d+ - /m).slice(1,41).map(part=>{
    const block=part.split(/^  \.\.\.$|^ok \d+ - /m)[0];
    const locations=[...block.matchAll(/(?:[\\/])((?:test|src|scripts)[\\/](?:stress[\\/])?[\w.-]+\.mjs:\d+:\d+)/g)]
      .map(m=>m[1].replaceAll('\\','/'));
    const result={locations:[...new Set(locations)].slice(0,5)};
    const launcher=block.match(/\bFG_LAUNCH_(?:UNKNOWN|\d{1,2})\b/)?.[0];
    if(launcher)result.launcher=launcher;
    const code=block.match(/^    code: '?([A-Z_0-9]{2,40})'?$/m)?.[1];
    if(['ERR_ASSERTION','EACCES','EPERM','ENOENT','ERR_SQLITE_ERROR','ETIMEDOUT','EEXIST','ENOTDIR'].includes(code))result.code=code;
    for(const key of ['actual','expected','duration_ms']){
      const n=block.match(new RegExp('^    '+key+': (\\d{1,6}(?:\\.\\d+)?)$','m'));
      if(n)result[key]=Number(n[1]);
    }
    return result;
  });
}
