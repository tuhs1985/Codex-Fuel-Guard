import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';

const plugin='plugins/fuel-guard-preview/';
const modules=['plugin','allowance','settings','recovery','diagnostics','core','credits','discovery','protocol'];
const approved=new Set([
  '.agents/plugins/marketplace.json','README.md','PRIVACY.md','NOTICES.md',
  ...['settings','diagnostics','compatibility','distribution'].map(x=>'docs/'+x+'.md'),
  ...['.codex-plugin/plugin.json','hooks/hooks.json','assets/logo.png','assets/icon.png',
    ...modules.map(x=>x+'.mjs'),
    ...['configure','doctor','override','status'].flatMap(x=>['SKILL.md','agents/openai.yaml'].map(f=>'skills/fuel-'+x+'/'+f))
  ].map(x=>plugin+x)
]);

export function inspect(name,data,{legacy073=false}={}){
  if(!approved.has(name))throw Error('Unexpected package member '+name);
  if(name.endsWith('.png')){
    if(data.readUInt32BE(0)!==0x89504e47)throw Error('Invalid image');
    return;
  }
  const text=data.toString('utf8');
  const forbidden=[
    /[a-z]:[\\/](?:users|ai|project|program files)[\\/]/i,
    /\b(?:sk-[\w-]{16,}|gh[pousr]_[\w]{20,}|github_pat_\w+|Bearer\s+[A-Za-z0-9._-]{20,})/i,
    /-----BEGIN [A-Z ]*PRIVATE KEY-----/,
    /\b[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}\b/i,
    /"(?:(?:access|refresh)_token|issuedAt|recipient|ipc-token|session_id)"\s*:\s*"[^"]+"/i,
    /\b[0-9a-f]{64}\b/i,/\x00/
  ];
  if(forbidden.some(pattern=>pattern.test(text)))throw Error('Sensitive content in '+name);
  if(name.endsWith('.json')){
    const manifest=JSON.parse(text);
    if(name===plugin+'.codex-plugin/plugin.json'){
      // Only the explicit rollback fixture predates the native upload check.
      if(legacy073&&manifest?.version==='0.7.3')return;
      const developer=manifest?.interface?.developerName;
      if(typeof developer!=='string'||!developer.trim())
        throw Error(name+' requires nonblank interface.developerName');
      if(developer!=='Chaosbrand Workshop')
        throw Error(name+' has unexpected interface.developerName');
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
  for(const file of approved)if(!hashes.has(file))throw Error('Missing package member '+file);
  return hashes;
}
