// Decimal strings stay exact across arbitrary fractional credit boundaries.
export const creditStep = 25;
function decimal(value) {
  if (typeof value !== "string" || value.length > 80 || !/^\d+(?:\.\d+)?$/.test(value)) return null;
  const [whole,fraction=""] = value.split(".");
  return {units:BigInt(whole+fraction),scale:10n**BigInt(fraction.length)};
}
export function band(value,size) {
  const d=decimal(value);
  if(!d)return null;
  const step=BigInt(size)*d.scale;
  return (d.units+step-1n)/step;
}
export function parseCredit(bucket,value) {
  if(value===null)return {bucket,balance:null,hasCredits:null,unlimited:null};
  if(!value || typeof value!=="object" || Array.isArray(value))return null;
  if(typeof value.hasCredits!=="boolean" && typeof value.unlimited!=="boolean" && !decimal(value.balance))return null;
  return {bucket,balance:decimal(value.balance)?value.balance:null,
    hasCredits:typeof value.hasCredits==="boolean"?value.hasCredits:null,
    unlimited:typeof value.unlimited==="boolean"?value.unlimited:null};
}
export function updateCredit(previous,observation,at,nextId,recoverySamples,staleMillis,size=creditStep) {
  const state={...previous,...observation,seenAt:at,available:true};
  if(previous && at-previous.seenAt>staleMillis)state.recovery=0;
  if(state.unlimited===true){state.lowBand=null;state.event=null;state.recovery=0;return state;}
  const current=band(state.balance,size);
  if(current===null){state.recovery=0;return state;}
  if(state.lowBand==null){state.lowBand=String(current);state.recovery=0;return state;}
  const low=BigInt(state.lowBand);
  if(current<low){
    state.lowBand=String(current);state.recovery=0;
    state.event={id:nextId(),threshold:String(current*BigInt(size)),at};
  }else{
    const d=decimal(state.balance);
    if(d.units >= (low+1n)*BigInt(size)*d.scale){
      state.recovery=(state.recovery||0)+1;
      if(state.recovery>=recoverySamples){state.lowBand=String(current);state.event=null;state.recovery=0;}
    }else state.recovery=0;
  }
  return state;
}
export function creditWarning(record,policy) {
  return `[FUEL GUARD] Credit balance: ${record.balance} credits${record.bucket==="codex"?"":` (${record.bucket})`} (crossed ${record.event.threshold}-credit boundary). Recommendation: A checkpoint may be prudent if this reaches your chosen balance floor. Policy: ${policy}`;
}
export function pendingCredits(records,session,config,now,policy) {
  return Object.values(records).filter(c=>{
    const current=band(c.balance,config.creditStep??creditStep);
    return c.available && c.unlimited!==true && current!==null && c.event &&
      now-c.seenAt<=config.staleSeconds*1000 &&
      session.delivered[`credits:${c.bucket}`]!==c.event.id &&
      current<=BigInt(c.event.threshold)/BigInt(config.creditStep??creditStep);
  }).map(c=>({key:`credits:${c.bucket}`,...c.event,advisory:true,text:creditWarning(c,policy)}));
}
