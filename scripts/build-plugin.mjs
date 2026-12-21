import fs from 'node:fs';
import {fileURLToPath} from 'node:url';
import path from 'node:path';

import {universal,adaptUniversal} from './universal.mjs';
import {targetFor,hookCommand,adaptPackage} from './targets.mjs';
export const targetName=process.argv.find(s=>s.startsWith('--target='))?.slice(9)??'windows-x64';
// Only a direct lab build can select this prototype. Never produce a release ZIP.
const lab=targetName==='universal'&&process.argv[1]===fileURLToPath(import.meta.url);
const target=lab?universal:targetFor(targetName);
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
  name:'fuel-guard-lab',interface:{displayName:'Fuel Guard'},plugins:[{name:'fuel-guard-preview',
    source:{source:'local',path:'./plugins/fuel-guard-preview'},
    policy:{installation:'AVAILABLE',authentication:'ON_INSTALL'}}]
});
json(path.join(plugin,'.codex-plugin/plugin.json'),{
  name:'fuel-guard-preview',version,license:'MIT',author:{name:'Chaosbrand Workshop'},skills:'./skills/',
  extensions:{'com.openai':{onboardingSkill:'./skills/fuel-configure/SKILL.md'}},
  interface:{
    developerName:'Chaosbrand Workshop',category:'Other',
    capabilities:['Quota warnings','Daily allowance tracking','Credit balance alerts'],
    displayName:advisories?'Fuel Guard':'Fuel Guard (shadow)',
    shortDescription:'Local Codex quota warnings',
    longDescription:'See shared quota and credit warnings at existing task boundaries. Optional daily pacing follows your local calendar. '+target.label+' with Node.js 24. Advisory only.',
    brandColor:'#128478',composerIcon:'./assets/icon.png',logo:'./assets/logo.png'
  },
  description:advisories?'Plan-aware warnings and shared daily allowance.':'Plan-aware shadow monitoring and shared daily allowance.'
});
const hooks={};
for(const event of ['SessionStart','UserPromptSubmit','PostToolUse']){
  hooks[event]=[{hooks:[{type:'command',timeout:3,
    ...(lab?universal.commands(advisories):{command:hookCommand(target,advisories)}),
    statusMessage:'Fuel Guard '+version+(advisories?' (advisories)':' (shadow)')}]}];
}
json(path.join(plugin,'hooks/hooks.json'),{hooks});
for(const file of ['plugin','reliability','confirmation','handoff','snapshot','recovery','diagnostics','settings','allowance','core','credits','protocol','discovery']){
  fs.copyFileSync(new URL('../src/'+file+'.mjs',import.meta.url),path.join(plugin,file+'.mjs'));
}
fs.cpSync(new URL('../skills/',import.meta.url),path.join(plugin,'skills'),{recursive:true});
fs.cpSync(new URL('../assets/',import.meta.url),path.join(plugin,'assets'),{recursive:true});
fs.copyFileSync(new URL('../LICENSE',import.meta.url),path.join(plugin,'LICENSE'));
if(lab)adaptUniversal(plugin);
else adaptPackage(plugin,target);
console.log(root);
