import fs from 'node:fs';
import {fileURLToPath} from 'node:url';
import path from 'node:path';

// Keep the candidate separate from every previously registered marketplace.
const advisories=process.argv.includes('--advisories');
export const root=fileURLToPath(new URL(advisories?'../.local/rc-0.3.3-advisories/':'../.local/rc-0.3.3-shadow/',import.meta.url));
const plugin=path.join(root,'plugins/fuel-guard-preview');
function json(file,value){
  fs.mkdirSync(path.dirname(file),{recursive:true});
  fs.writeFileSync(file,JSON.stringify(value,null,2));
}
json(path.join(root,'.agents/plugins/marketplace.json'),{
  name:'fuel-guard-lab',plugins:[{name:'fuel-guard-preview',
    source:{source:'local',path:'./plugins/fuel-guard-preview'},
    policy:{installation:'AVAILABLE',authentication:'ON_INSTALL'}}]
});
json(path.join(plugin,'.codex-plugin/plugin.json'),{
  name:'fuel-guard-preview',version:'0.3.3',description:advisories?'Plan-aware warnings and shared daily allowance.':'Plan-aware shadow monitoring and shared daily allowance.'
});
const hooks={};
for(const event of ['SessionStart','UserPromptSubmit','PostToolUse']){
  hooks[event]=[{hooks:[{type:'command',timeout:3,
    command:'& "'+process.execPath+'" --disable-warning=ExperimentalWarning "${PLUGIN_ROOT}/plugin.mjs"'+(advisories?' --advisories':''),
    statusMessage:advisories?'Fuel Guard preview (advisories)':'Fuel Guard preview (shadow)'}]}];
}
json(path.join(plugin,'hooks/hooks.json'),{hooks});
for(const file of ['plugin','recovery','allowance','core','credits','protocol','discovery']){
  fs.copyFileSync(new URL('../src/'+file+'.mjs',import.meta.url),path.join(plugin,file+'.mjs'));
}
console.log(root);
