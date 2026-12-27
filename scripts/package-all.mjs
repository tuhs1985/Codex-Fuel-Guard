import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {targets} from './targets.mjs';

for(const name of [...Object.keys(targets),'universal']){
  execFileSync(process.execPath,[fileURLToPath(new URL('./package.mjs',import.meta.url)),
    '--advisories','--target='+name],{stdio:'inherit',windowsHide:true});
}
