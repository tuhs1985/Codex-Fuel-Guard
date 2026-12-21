import fs from 'node:fs';
import path from 'node:path';

function regular(file){
  try{
    fs.accessSync(file,fs.constants.X_OK);
    return fs.statSync(file).isFile();
  }catch{return false;}
}

// Explicit desktop layouts only. Never walk app bundles or search a project PATH.
export function macBundledCLIs(home){
  const roots=['/Applications'];
  if(home&&path.posix.isAbsolute(home))roots.push(path.posix.join(home,'Applications'));
  return roots.flatMap(root=>['ChatGPT','Codex'].flatMap(app=>{
    const resources=path.posix.join(root,app+'.app','Contents/Resources');
    return [resources+'/codex-cli/CodexCLI.app/Contents/MacOS/codex',resources+'/codex'];
  }));
}

export function discoverCodex({configured,env=process.env,exists=regular,platform=process.platform,cwd=process.cwd()}={}){
  const windows=platform==='win32';
  const p=windows?path.win32:path.posix;
  // A GUI can start in the volume root. Permit fixed installation locations
  // there, but never pick a PATH entry from the working directory itself.
  const volumeRoot=p.relative(cwd,p.parse(cwd).root)==='';
  function outsideProject(file,root=cwd){
    if(!p.isAbsolute(file)||windows&&!p.parse(file).root.includes(':'))return false;
    if(volumeRoot)return p.relative(cwd,p.dirname(file))!=='';
    const relative=p.relative(root,file);
    return relative==='..'||relative.startsWith('..'+p.sep)||p.isAbsolute(relative);
  }
  function eligible(file){
    if(!outsideProject(file)||!exists(file))return false;
    if(exists!==regular)return true;
    try{
      const resolved=fs.realpathSync(file);
      return outsideProject(resolved)&&outsideProject(resolved,fs.realpathSync(cwd));
    }catch{return false;}
  }
  if(configured&&eligible(configured))return configured;
  if(!windows){
    const candidates=[
      ...(platform==='darwin'?[...macBundledCLIs(env.HOME),'/opt/homebrew/bin/codex']:[]),
      '/usr/local/bin/codex','/usr/bin/codex',
      ...(env.HOME&&p.isAbsolute(env.HOME)?[p.join(env.HOME,'.local/bin/codex')]:[])
    ];
    const found=candidates.find(eligible);
    if(found)return found;
    throw Object.assign(Error('Codex executable unavailable. Check the desktop or CLI installation.'),{code:'CODEX_NOT_FOUND'});
  }
  const files=(env.PATH||'').split(p.delimiter).map(s=>s.replace(/^"(.*)"$/,'$1'))
    .filter(dir=>p.isAbsolute(dir)).map(dir=>p.join(dir,'codex.exe'));
  // Prefer the bundled Windows desktop CLI over remnants of older installs.
  const apps=env.ProgramFiles&&p.join(env.ProgramFiles,'WindowsApps');
  if(apps&&p.isAbsolute(apps)){
    const desktop=files.find(f=>/^OpenAI\.Codex_[^\\/]+[\\/]app[\\/]resources[\\/]codex\.exe$/i.test(p.relative(apps,f))&&eligible(f));
    if(desktop)return desktop;
  }
  const local=env.LOCALAPPDATA||(env.USERPROFILE&&p.join(env.USERPROFILE,'AppData','Local'));
  if(local&&p.isAbsolute(local)){
    const root=p.join(local,'OpenAI','Codex','bin');
    let entries=[];
    try{entries=fs.readdirSync(root,{withFileTypes:true});}catch{}
    const candidates=[];
    for(const entry of entries){
      if(!entry.isDirectory())continue;
      const file=p.join(root,entry.name,'codex.exe');
      try{if(eligible(file))candidates.push({file,time:fs.statSync(file).mtimeMs});}catch{}
    }
    if(candidates.length)return candidates.sort((a,b)=>b.time-a.time)[0].file;
  }
  const file=files.find(f=>eligible(f));
  if(file)return file;
  throw Object.assign(Error('Codex executable unavailable. Check the desktop installation or PATH and restart Codex.'),{code:'CODEX_NOT_FOUND'});
}
