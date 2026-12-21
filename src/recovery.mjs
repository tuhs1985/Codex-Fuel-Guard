import fs from 'node:fs';
import path from 'node:path';
import {createHash,randomUUID} from 'node:crypto';

const file=dir=>path.join(dir,'daily-recovery.json');
const digest=day=>createHash('sha256').update(JSON.stringify(day)).digest('hex');

// Recipient acknowledgements are transactional in SQLite. Copy them with
// the next accounting change, without flushing a file per cached recipient.
function accountingDigest(day){
  const {notified,shadowNotified,...accounting}=day;
  return digest(accounting);
}

// Called under the same SQLite writer lock as allowance changes. Keep only
// the daily accounting record, never quota payloads or hook inputs.
export function restoreDay(dir,record){
  let copy;
  try{
    const value=JSON.parse(fs.readFileSync(file(dir),'utf8'));
    if(value?.day?.date&&value.digest===digest(value.day))copy=value;
  }catch(e){
    if(e.code!=='ENOENT'&&!(e instanceof SyntaxError))throw e;
  }
  if(record.day){
    const actual=accountingDigest(record.day);
    if((record.recoveryDigest&&record.recoveryDigest!==actual)||
       (copy&&accountingDigest(copy.day)!==actual))throw Error('Daily recovery conflict');
    if(!copy)delete record.recoveryDigest;
    return;
  }
  if(copy){
    const hash=accountingDigest(copy.day);
    if(record.recoveryDigest&&record.recoveryDigest!==hash)throw Error('Daily recovery conflict');
    record.day=copy.day;
    record.recoveryDigest=hash;
    record.recovered=true;
    delete record.at; // require a new reading before exposing any balance
  }
}

// Windows can briefly deny replacement while another handle is open.
// Retry only the atomic rename of the same flushed bytes. Never unlink the
// prior copy, repeat hook output or release the accounting writer mid-update.
function replaceCopy(temp,target,end){
  for(let attempt=0;;attempt++){
    try{return fs.renameSync(temp,target);}
    catch(error){
      if(process.platform!=='win32'||!['EPERM','EBUSY'].includes(error.code)||
         attempt>=2||end-performance.now()<20)throw error;
      // This synchronous transaction is also used by policy edits. Leave
      // room for a full Windows timer tick even for a 1 ms wait.
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)),0,0,1);
      if(performance.now()>=end)throw error;
    }
  }
}

// Flush and replace before committing SQLite. A crash between the two
// commits leaves a detectable disagreement rather than a silent refund.
export function checkpointDay(dir,record,stage,{flushReceipt=false,end=Infinity}={}){
  const day=record.day;
  if(!day)return;
  const hash=accountingDigest(day);
  // A failed SQL statement must leave the recovery copy untouched.
  if(stage)stage({...record,recoveryDigest:hash});
  if(hash===record.recoveryDigest&&!flushReceipt)return;
  const target=file(dir),temp=target+'.'+randomUUID();
  try{
    fs.writeFileSync(temp,JSON.stringify({day,digest:digest(day)}),{flag:'wx',flush:true,mode:0o600});
    replaceCopy(temp,target,end);
    record.recoveryDigest=hash;
  }finally{
    if(fs.existsSync(temp))fs.unlinkSync(temp);
  }
}
