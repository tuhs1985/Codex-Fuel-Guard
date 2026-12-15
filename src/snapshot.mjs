import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {createHash} from 'node:crypto';

// A read-only connection may still need to create SQLite WAL sidecars.
// Work only from readable files. Never mark a live database immutable.
const members=['shadow.sqlite','shadow.sqlite-wal','daily-recovery.json','shadow-failure.json'];
function capture(dir,target){
  if(fs.existsSync(path.join(dir,'shadow.sqlite-journal')))throw Error('rollback journal present');
  const hashes=[];
  let total=0;
  for(const name of members){
    const file=path.join(dir,name);
    const stat=fs.lstatSync(file,{throwIfNoEntry:false});
    if(!stat&&name!==members[0]){hashes.push(null);continue;}
    if(!stat?.isFile()||(total+=stat.size)>32*1024*1024)throw Error('unsupported storage');
    const bytes=fs.readFileSync(file);
    if(bytes.length!==stat.size)throw Error('changed storage');
    hashes.push(createHash('sha256').update(bytes).digest('hex'));
    if(target)fs.writeFileSync(path.join(target,name),bytes,{flag:'wx',mode:0o600});
  }
  return hashes.join(':');
}

export function readSnapshot(dir,read){
  const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'fuel-read-'));
  try{
    const before=capture(dir,tmp);
    const value=read(tmp);
    if(before!==capture(dir))throw Error('concurrent update');
    return value;
  }finally{
    fs.rmSync(tmp,{recursive:true,force:true,maxRetries:2,retryDelay:10});
  }
}
