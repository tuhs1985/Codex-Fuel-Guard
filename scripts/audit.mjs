import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';

const plugin='plugins/fuel-guard-preview/';
const modules=['plugin','reliability','confirmation','approval','handoff','snapshot','allowance','settings','recovery','diagnostics','core','credits','discovery','protocol'];
const approved=new Set([
  '.agents/plugins/marketplace.json','README.md','PRIVACY.md','NOTICES.md',
  ...['settings','diagnostics','compatibility','distribution','device-handoff'].map(x=>'docs/'+x+'.md'),
  ...['LICENSE','.codex-plugin/plugin.json','hooks/hooks.json','assets/logo.png','assets/icon.png',
    ...modules.map(x=>x+'.mjs'),
    ...['configure','doctor','override','status'].flatMap(x=>['SKILL.md','agents/openai.yaml'].map(f=>'skills/fuel-'+x+'/'+f))
  ].map(x=>plugin+x)
]);

// Fuel Guard's subset of https://developers.openai.com/plugins/deploy/submission-errors
// Pin identity, supported local paths and stable versions for these release archives.
function checkListing(m){
  const ui=m.interface;
  const problems=[];
  function field(key,value,max,pattern){
    if(typeof value!=='string'||!value.trim()||value.length>max||
       /[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/u.test(value)||(pattern&&!pattern.test(value)))problems.push(key);
  }
  field('name',m.name,64,/^fuel-guard-preview$/);
  field('version',m.version,64,/^(?:0|[1-9]\d*)(?:\.(?:0|[1-9]\d*)){2}$/);
  field('description',m.description,1024);
  if(m.author?.name!==ui.developerName)problems.push('author.name');
  if(m.skills!=='./skills/')problems.push('skills');
  field('interface.displayName',ui.displayName,30);
  field('interface.shortDescription',ui.shortDescription,30);
  field('interface.longDescription',ui.longDescription,4000);
  if(ui.category!=='Other')problems.push('interface.category');
  if(!Array.isArray(ui.capabilities)||!ui.capabilities.length||ui.capabilities.length>20)
    problems.push('interface.capabilities');
  else for(const item of ui.capabilities)field('interface.capabilities',item,120);
  field('interface.brandColor',ui.brandColor,7,/^#[0-9a-f]{6}$/i);
  if(ui.composerIcon!=='./assets/icon.png')problems.push('interface.composerIcon');
  if(ui.logo!=='./assets/logo.png')problems.push('interface.logo');
  if(problems.length)throw Error('Invalid Fuel Guard manifest fields: '+problems.join(', '));
}

export function inspect(name,data,{legacy076=false,unix=false}={}){
  if(!approved.has(name)&&!(unix&&name===plugin+'launch.sh'))throw Error('Unexpected package member '+name);
  if(name.endsWith('.png')){
    if(data.readUInt32BE(0)!==0x89504e47)throw Error('Invalid image');
    return;
  }
  const text=data.toString('utf8');
  const forbidden=[
    /[a-z]:[\\/](?:users|ai|project|program files)[\\/]/i,
    /\b(?:sk-[\w-]{16,}|gh[pousr]_[\w]{20,}|github_pat_\w+|Bearer\s+[A-Za-z0-9._-]{20,})/i,
    /-----BEGIN [A-Z ]*PRIVATE KEY-----/,
    /FG1\.[\w-]{16,}\.[\w-]{24}/,/same-account-\d{13}-[\w-]{24}/,
    /\b[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}\b/i,
    /"(?:(?:access|refresh)_token|issuedAt|recipient|ipc-token|session_id)"\s*:\s*"[^"]+"/i,
    /\b[0-9a-f]{64}\b/i,/\x00/
  ];
  if(forbidden.some(pattern=>pattern.test(text)))throw Error('Sensitive content in '+name);
  if(name.endsWith('.json')){
    const manifest=JSON.parse(text);
    if(name===plugin+'.codex-plugin/plugin.json'){
      const developer=manifest?.interface?.developerName;
      if(typeof developer!=='string'||!developer.trim())
        throw Error(name+' requires nonblank interface.developerName');
      if(developer!=='Chaosbrand Workshop')
        throw Error(name+' has unexpected interface.developerName');
      checkListing(manifest);
      if(legacy076&&manifest.version==='0.7.6')return;
      if(manifest.license!=='MIT')throw Error('Expected MIT license');
      if(manifest.extensions?.['com.openai']?.onboardingSkill!=='./skills/fuel-configure/SKILL.md')
        throw Error('Missing or invalid onboardingSkill');
    }
  }
}

export function audit(dir,options){
  const hashes=new Map();
  for(const file of fs.readdirSync(dir,{recursive:true}).sort()){
    const full=path.join(dir,file),info=fs.lstatSync(full);
    if(info.isDirectory())continue;
    if(!info.isFile())throw Error('Non-file package member');
    const data=fs.readFileSync(full),name=file.replaceAll('\\','/');
    inspect(name,data,options);
    hashes.set(name,createHash('sha256').update(data).digest('hex'));
  }
  for(const file of approved){
    if((file===plugin+'reliability.mjs'||file===plugin+'approval.mjs')&&['0.8.4','0.8.6'].includes(options?.prior)){
      const manifest=JSON.parse(fs.readFileSync(path.join(dir,plugin,'.codex-plugin/plugin.json')));
      if(manifest.version!==options.prior||hashes.has(file))throw Error('Unexpected prior package');
      continue;
    }
    if(options?.legacy076&&file===plugin+'LICENSE')continue;
    if((file===plugin+'approval.mjs'||file===plugin+'reliability.mjs'||file===plugin+'handoff.mjs'||file==='docs/device-handoff.md')&&(options?.legacy076||options?.legacy080)){
      const manifest=JSON.parse(fs.readFileSync(path.join(dir,plugin,'.codex-plugin/plugin.json')));
      if(manifest.version!==(options.legacy076?'0.7.6':'0.8.0')||hashes.has(file))
        throw Error('Unexpected rollback package');
      continue;
    }
    if(!hashes.has(file))throw Error('Missing package member '+file);
  }
  if(options?.unix&&!hashes.has(plugin+'launch.sh'))throw Error('Missing Unix launcher');
  return hashes;
}
