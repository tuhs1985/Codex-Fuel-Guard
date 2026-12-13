import fs from 'node:fs';
import path from 'node:path';

function regular(file){
  try{return fs.statSync(file).isFile();}catch{return false;}
}

// Never search the hook's project directory via empty or relative PATH entries.
export function discoverCodex({configured,env=process.env,exists=regular}={}){
  if(configured&&path.isAbsolute(configured)&&exists(configured))return configured;
  const dirs=(env.PATH||'').split(path.delimiter).map(s=>s.replace(/^"(.*)"$/,'$1'))
    .filter(dir=>path.isAbsolute(dir)&&path.relative(process.cwd(),dir)!=='');
  const files=dirs.map(dir=>path.join(dir,process.platform==='win32'?'codex.exe':'codex'));
  // Prefer the bundled Windows desktop CLI over remnants of older installs.
  const apps=env.ProgramFiles&&path.join(env.ProgramFiles,'WindowsApps');
  if(apps&&path.isAbsolute(apps)){
    const desktop=files.find(f=>/^OpenAI\.Codex_[^\\/]+[\\/]app[\\/]resources[\\/]codex\.exe$/i.test(path.relative(apps,f))&&exists(f));
    if(desktop)return desktop;
  }
  const local=env.LOCALAPPDATA||(env.USERPROFILE&&path.join(env.USERPROFILE,'AppData','Local'));
  if(local&&path.isAbsolute(local)){
    const root=path.join(local,'OpenAI','Codex','bin');
    let entries=[];
    try{entries=fs.readdirSync(root,{withFileTypes:true});}catch{}
    const candidates=[];
    for(const entry of entries){
      if(!entry.isDirectory())continue;
      const file=path.join(root,entry.name,'codex.exe');
      try{if(exists(file))candidates.push({file,time:fs.statSync(file).mtimeMs});}catch{}
    }
    if(candidates.length)return candidates.sort((a,b)=>b.time-a.time)[0].file;
  }
  const file=files.find(f=>exists(f));
  if(file)return file;
  throw Object.assign(Error('Codex executable unavailable. Check the desktop installation or PATH and restart Codex.'),{code:'CODEX_NOT_FOUND'});
}
