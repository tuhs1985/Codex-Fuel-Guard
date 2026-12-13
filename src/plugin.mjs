import fs from 'node:fs';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {DatabaseSync} from 'node:sqlite';
import {Guard,hookIdentity} from './core.mjs';
import {AppServer} from './protocol.mjs';
import {discoverCodex} from './discovery.mjs';

export async function snapshot(){
  const local=path.join(process.env.USERPROFILE,'AppData','Local');
  const executable=discoverCodex({env:{LOCALAPPDATA:local,PATH:''}});
  const rpc=new AppServer({executable});
  const deadline=setTimeout(()=>rpc.close(),1700);
  try{
    await rpc.connect();
    return await rpc.rpc('account/rateLimits/read');
  }finally{clearTimeout(deadline);rpc.close();}
}

// A short SQLite transaction serializes refresh and output across hook processes.
// Let parallel hooks wait through a cold read within the three-second hook budget.
export async function observe(event,{dir=process.env.PLUGIN_DATA,read=snapshot,
  emit=output=>new Promise((resolve,reject)=>process.stdout.write(JSON.stringify(output),err=>err?reject(err):resolve())),
  now=Date.now}={}){
  if(!['SessionStart','PostToolUse','UserPromptSubmit'].includes(event.hook_event_name))return;
  if(!dir||!path.isAbsolute(dir))throw Error('Plugin data unavailable');
  const {id,sessionId}=hookIdentity(event);
  fs.mkdirSync(dir,{recursive:true});
  const db=new DatabaseSync(path.join(dir,'preview.sqlite'));
  try{
    db.exec('PRAGMA busy_timeout=2100; CREATE TABLE IF NOT EXISTS cache(id INTEGER PRIMARY KEY, body TEXT); BEGIN IMMEDIATE');
    const saved=db.prepare('SELECT body FROM cache WHERE id=1').get();
    const record=saved?JSON.parse(saved.body):{};
    const guard=new Guard(record.state);
    const t=now();
    if(t<record.at||!record.at||t-record.at>=15000){
      record.at=t;
      try{
        guard.update(await read(),now());
        guard.prune();
        record.failed=false;
      }catch{record.failed=true;}
    }
    const state=guard.state;
    const save=()=>db.prepare('INSERT OR REPLACE INTO cache VALUES(1,?)').run(JSON.stringify({...record,state}));
    if(record.failed){
      save();db.exec('COMMIT');
      return {unavailable:true};
    }
    // No project paths, prompts or tool output in plugin data.
    guard.attach(id,'plugin','hook',null,now(),sessionId);
    const pending=guard.pending(id,now());
    if(pending.length){
      await emit({hookSpecificOutput:{hookEventName:event.hook_event_name,
        additionalContext:pending.map(e=>e.text).join('\n')}});
      guard.acknowledge(id,pending);
    }
    save();db.exec('COMMIT');
    return {windows:Object.values(state.windows).filter(w=>w.available).map(w=>[w.minutes,w.remaining]),
      credits:Object.values(state.credits).filter(c=>c.available).map(c=>c.balance),sample:state.lastSample,notices:pending.length};
  }finally{db.close();}
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  try{
    let input='';
    for await(const chunk of process.stdin.setEncoding('utf8')){
      input+=chunk;
      if(input.length>4194304)throw Error('oversize');
    }
    await observe(JSON.parse(input.replace(/^\uFEFF/,'')));
  }catch{ /* Fail open on invalid input, contention or inaccessible storage. */ }
}
