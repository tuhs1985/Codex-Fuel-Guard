import fs from 'node:fs';
import {fileURLToPath} from 'node:url';
import path from 'node:path';

const {version}=JSON.parse(fs.readFileSync(new URL('../package.json',import.meta.url)));
const advisories=process.argv.includes('--advisories');
const staging=fileURLToPath(new URL('../.local/',import.meta.url));
fs.mkdirSync(staging,{recursive:true});
export const root=fs.mkdtempSync(path.join(staging,'fuel-'+version+(advisories?'-advisories-':'-shadow-')));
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
  name:'fuel-guard-preview',version,skills:'./skills/',description:advisories?'Plan-aware warnings and shared daily allowance.':'Plan-aware shadow monitoring and shared daily allowance.'
});
const hooks={};
for(const event of ['SessionStart','UserPromptSubmit','PostToolUse']){
  hooks[event]=[{hooks:[{type:'command',timeout:3,
    command:'$node=Join-Path $env:ProgramFiles "nodejs\\node.exe"; if (!(Test-Path -LiteralPath $node)) { Write-Error "Fuel Guard requires the standard Windows Node.js 24 installation"; exit 1 }; & $node --disable-warning=ExperimentalWarning "${PLUGIN_ROOT}/plugin.mjs"'+(advisories?' --advisories':''),
    statusMessage:advisories?'Fuel Guard preview (advisories)':'Fuel Guard preview (shadow)'}]}];
}
json(path.join(plugin,'hooks/hooks.json'),{hooks});
for(const file of ['plugin','recovery','diagnostics','settings','allowance','core','credits','protocol','discovery']){
  fs.copyFileSync(new URL('../src/'+file+'.mjs',import.meta.url),path.join(plugin,file+'.mjs'));
}
fs.cpSync(new URL('../skills/',import.meta.url),path.join(plugin,'skills'),{recursive:true});
console.log(root);
