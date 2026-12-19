import fs from 'node:fs';
import path from 'node:path';
import {audit} from './audit.mjs';

export function packageInput(repo,root,options){
  for(const file of ['README.md','PRIVACY.md','NOTICES.md','docs/diagnostics.md',
    'docs/distribution.md','docs/settings.md','docs/compatibility.md','docs/device-handoff.md']){
    fs.mkdirSync(path.dirname(path.join(root,file)),{recursive:true});
    fs.copyFileSync(path.join(repo,file),path.join(root,file));
  }
  const readme=path.join(root,'README.md');
  fs.writeFileSync(readme,fs.readFileSync(readme,'utf8').replace('(assets/icon.png)','(plugins/fuel-guard-preview/assets/icon.png)').replace('(LICENSE)','(plugins/fuel-guard-preview/LICENSE)'));
  // Keep ZIP bytes stable across Windows Git line-ending settings.
  for(const member of audit(root,options).keys()){
    if(member.endsWith('.png'))continue;
    const file=path.join(root,member);
    fs.writeFileSync(file,fs.readFileSync(file,'utf8').replaceAll('\r\n','\n'));
  }
  return audit(root,options);
}
