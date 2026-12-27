import { createHash } from "node:crypto";
import path from "node:path";
import {parseCredit,updateCredit,pendingCredits,creditWarning,creditStep} from "./credits.mjs";

export function validSessionId(id) {
  return typeof id === "string" && /^[a-zA-Z0-9_-]{8,128}$/.test(id) &&
    !["__proto__", "constructor", "prototype"].includes(id);
}
export function sameDirectory(a, b) {
  if (typeof a !== "string" || typeof b !== "string") return false;
  // Lexical Windows equivalence only; never use paths to discover an identity.
  if (!a.startsWith("/") && !b.startsWith("/") && path.win32.isAbsolute(a) && path.win32.isAbsolute(b))
    return path.win32.normalize(a).replace(/[\\/]+$/, "").toLowerCase() ===
      path.win32.normalize(b).replace(/[\\/]+$/, "").toLowerCase();
  return a === b;
}
export function hookIdentity(event) {
  if (!validSessionId(event.session_id)) throw Error("Invalid hook session_id");
  if (event.agent_id != null && !validSessionId(event.agent_id))
    throw Error("Invalid hook agent_id; refusing parent fallback");
  return { id: event.agent_id ?? event.session_id, sessionId: event.session_id };
}

// Included allowance is telemetry, never permission to terminate user work.
// Embed this policy in every model-visible notice: hooks carry developer context.
export const advisoryPolicy = "Fuel Guard is advisory. If the user explicitly chooses to continue, use available credits, or ignore this recommendation, proceed normally while execution capacity exists. A handoff does not end authorized work. Low or exhausted included allowance alone does not require stopping. Actual provider/runtime denials and independent platform restrictions still apply.";

export function allowanceState(w, thresholds = defaults.thresholds) {
  if (w.remaining === 0) return "included_allowance_exhausted";
  return w.remaining <= Math.max(...thresholds) ? "warning" : "healthy";
}

export const defaults = {
  thresholds: [20, 10, 5],
  creditStep,
  hysteresis: 3,
  recoverySamples: 2,
  pollSeconds: 15,
  staleSeconds: 90,
};
export function thresholdsFor(config,minutes){
  return minutes===10080&&config.weeklyThresholds!=null?config.weeklyThresholds:config.thresholds;
}
export function configuration(value = {}) {
  const c = { ...defaults, ...value };
  if (
    !Array.isArray(c.thresholds) ||
    !c.thresholds.length ||
    c.thresholds.some((x) => !Number.isFinite(x) || x <= 0 || x >= 100) ||
    new Set(c.thresholds).size !== c.thresholds.length
  )
    throw Error("Invalid thresholds");
  if(c.weeklyThresholds!=null){
    const list=c.weeklyThresholds;
    if(!Array.isArray(list)||!list.length||list.length>10||new Set(list).size!==list.length||
       list.some(n=>!Number.isInteger(n)||n<1||n>99))throw Error('Invalid weekly thresholds');
    c.weeklyThresholds=[...list].sort((a,b)=>b-a);
  }
  for (const [key, min, max] of [
    ["hysteresis", 1, 50],
    ["recoverySamples", 2, 100],
    ["pollSeconds", 5, 300],
    ["staleSeconds", 30, 3600],
    ["creditStep", 1, 1000000],
  ])
    if (!Number.isFinite(c[key]) || c[key] < min || c[key] > max)
      throw Error(`Invalid ${key}`);
  c.thresholds = [...c.thresholds].sort((a, b) => b - a);
  return c;
}
// Older snapshots can omit a limit ID. Their historical local fallback
// cannot establish an unambiguous cross-device bucket.
export function explicitCodexBucket(raw) {
  const map=raw?.rateLimitsByLimitId;
  if(map&&Object.keys(map).length)
    return !Array.isArray(map)&&Object.hasOwn(map,'codex')&&!!map.codex&&
      (map.codex.limitId==null||map.codex.limitId==='codex');
  return raw?.rateLimits?.limitId==='codex';
}
export function parseSnapshot(raw) {
  if (!raw || typeof raw !== "object") throw Error("Missing rate-limit state");
  const map = raw.rateLimitsByLimitId;
  const buckets =
    map &&
    typeof map === "object" &&
    !Array.isArray(map) &&
    Object.keys(map).length
      ? Object.entries(map)
      : raw.rateLimits
        ? [[raw.rateLimits.limitId || "codex", raw.rateLimits]]
        : [];
  const windows = [],credits=[];
  for (const [id, b] of buckets) {
    if (!b || typeof b !== "object") continue;
    const credit=parseCredit(id,b.credits);
    if(credit)credits.push(credit);
    for (const slot of ["primary", "secondary"]) {
      const w = b[slot];
      if (
        !w ||
        !Number.isInteger(w.usedPercent) ||
        w.usedPercent < 0 ||
        w.usedPercent > 100 ||
        ![300, 10080].includes(w.windowDurationMins)
      )
        continue;
      if (
        w.resetsAt != null &&
        (!Number.isSafeInteger(w.resetsAt) || w.resetsAt <= 0)
      )
        continue;
      const key = `${id}:${w.windowDurationMins}`;
      if (windows.some((x) => x.key === key))
        throw Error("Duplicate quota duration in bucket");
      windows.push({
        key,
        bucket: id,
        minutes: w.windowDurationMins,
        remaining: 100 - w.usedPercent,
        resetsAt: w.resetsAt ?? null,
        // Only boolean evidence from the verified CreditsSnapshot is used.
        // Credit balances, reset credits, and inferred purchasing status are not.
        creditsAvailable: b.credits?.hasCredits === true || b.credits?.unlimited === true
          ? true
          : b.credits?.hasCredits === false && b.credits?.unlimited === false
            ? false : null,
      });
    }
  }
  if (!windows.length && !credits.length) throw Error("No valid 5-hour or weekly quota windows or credit observations");
  return {
    account: raw.accountId
      ? createHash("sha256").update(raw.accountId).digest("hex")
      : null,
    windows,
    credits,
  };
}
export function warning(w, threshold) {
  const label = w.minutes === 300 ? "5-hour" : "Weekly";
  const advice =
    threshold <= 5
      ? "Limiting unnecessary scope expansion and preserving a durable restart/handoff state may be prudent if pausing."
      : threshold <= 10
        ? "Prioritizing the current objective and preparing a checkpoint if completion is uncertain may conserve allowance."
        : "Avoiding unnecessary scope expansion may conserve allowance.";
  const capacity = w.creditsAvailable === true
    ? "Additional credits/capacity reported available; execution remains subject to service acceptance."
    : w.creditsAvailable === false
      ? "No additional credits reported; other execution capacity is unknown."
      : "Additional execution capacity may still be available.";
  return `[FUEL GUARD] Included ${label} allowance approximately ${w.remaining}% remaining${w.bucket === "codex" ? "" : ` (${w.bucket})`}${w.remaining === 0 ? " (exhausted)" : ""}. ${capacity} Recommendation: ${advice} Policy: ${advisoryPolicy}`;
}
export function syntheticWarning(creditBoundary) {
  if(creditBoundary!==undefined){
    if(!Number.isSafeInteger(creditBoundary)||creditBoundary<0||creditBoundary%creditStep!==0)throw Error("Synthetic credit boundary must be a nonnegative multiple of 25");
    return `[FUEL GUARD] SYNTHETIC DELIVERY TEST. Test only; real credit balance is unchanged. ${creditWarning({bucket:"codex",balance:String(creditBoundary),event:{threshold:String(creditBoundary)}},advisoryPolicy)}`;
  }
  return `[FUEL GUARD] SYNTHETIC DELIVERY TEST. Test only; real quota is unchanged. ${warning({minutes:300,remaining:20,bucket:"codex"},20)}`;
}
export function initialState() {
  return {
    version: 1,
    account: null,
    lastSample: 0,
    serial: 0,
    windows: {},
    credits: {},
    sessions: {},
  };
}
// Only a full, identified weekly snapshot can corroborate an unscheduled
// refill. Store one candidate across invocations, never a history of polls.
function earlyRefill(old,w,at,identified){
  if(!identified||w.key!=='codex:10080'||w.resetsAt>at/1000+604860){
    delete old.refill;
    return;
  }
  // The ordinary minimum rise is impossible from 98 or 99. Only two
  // exact full readings can corroborate that case, never a smaller rise.
  const topOff=(old.remaining===98||old.remaining===99)&&w.remaining===100;
  if(topOff&&old.verifiedOpening!==true){
    delete old.refill;
    old.resetBlock='unverified-opening';
    return;
  }
  if(!topOff&&(w.remaining<old.remaining+3||(w.remaining<90&&w.remaining<old.remaining+20))){
    old.resetBlock='insufficient-increase';
    delete old.refill;
    return;
  }
  const prior=old.refill;
  if(!prior||prior.reset!==w.resetsAt||at-prior.at>3600000){
    old.refill={at,reset:w.resetsAt,low:w.remaining};
    return;
  }
  prior.low=Math.min(prior.low,w.remaining);
  if(at-prior.at>=15000)return {previous:old.resetsAt,first:prior.at,low:prior.low};
}

// Tentative readings drive alerts only. The accepted epoch remains the
// comparison point for corroboration and threshold recovery.
export const monitored=w=>w?.observation?{...w,...w.observation}:w;

export class Guard {
  constructor(state = initialState(), config = {}) {
    if (state.version !== 1) throw Error("Unsupported state version");
    this.state = state;
    this.state.credits ??= {};
    this.config = configuration(config);
  }
  update(raw, at = Date.now(), partial = false) {
    const s = this.state,
      c = this.config;
    if (at <= s.lastSample) return [];
    const previous=s.windows['codex:10080'];
    if(previous){
      delete previous.resetBlock;
      delete previous.observation;
    }
    let parsed;
    try{parsed=parseSnapshot(raw);}catch(error){
      if(s.windows['codex:10080'])delete s.windows['codex:10080'].refill;
      if(!partial)for(const credit of Object.values(s.credits)){credit.available=false;credit.recovery=0;}
      throw error;
    }
    const explicit=!partial&&typeof raw.accountId==='string'&&!!raw.accountId.trim()&&explicitCodexBucket(raw);
    const identified=explicit&&parsed.account===(s.account??previous?.accountAnchor);
    if (parsed.account && s.account && parsed.account !== s.account) {
      s.windows = {};
      s.credits = {};
      for (const session of Object.values(s.sessions)) {
        session.delivered = {};
        delete session.shadowDelivered;
      }
    }
    if (parsed.account) s.account = parsed.account;
    s.lastSample = at;
    const events = [];
    const weekly=s.windows['codex:10080'];
    if(weekly?.refill&&(!identified||!parsed.windows.some(w=>w.key==='codex:10080')))
      delete weekly.refill;
    if (!partial)
      for (const old of Object.values(s.windows)) old.available = false;
    if(!partial)for(const old of Object.values(s.credits)){
      old.available=false;
      if(!parsed.credits.some(credit=>credit.bucket===old.bucket))old.recovery=0;
    }
    for(const credit of parsed.credits){
      s.credits[credit.bucket]=updateCredit(s.credits[credit.bucket],credit,at,()=>++s.serial,c.recoverySamples,c.staleSeconds*1000,c.creditStep);
    }
    for (const w of parsed.windows) {
      let old = s.windows[w.key];
      let early,tentative=false;
      if(old?.resetsAt&&w.resetsAt>old.resetsAt+60&&at<old.resetsAt*1000){
        early=earlyRefill(old,w,at,identified);
        if(!early){
          old.available=false;
          if(!identified||w.key!=='codex:10080'||!old.verifiedOpening||
             w.resetsAt>at/1000+604860)continue;
          tentative=true;
          old.pendingReset=w.resetsAt;
          old.observation={...w,seenAt:at,available:true};
        }
      }else if(old?.refill)delete old.refill;
      if(old?.resetsAt&&!w.resetsAt){old.available=false;continue;}
      // A delayed prior window must never replace a newer epoch.
      if (old?.resetsAt && w.resetsAt && w.resetsAt < old.resetsAt - 60)
        continue;
      // Backend reset timestamps can jitter by seconds. Keep the established
      // epoch within one minute; only materially older epochs are out of order.
      if (
        old?.resetsAt &&
        w.resetsAt &&
        Math.abs(w.resetsAt - old.resetsAt) <= 60
      )
        w.resetsAt = old.resetsAt;
      const reset =
        old?.resetsAt &&
        w.resetsAt &&
        w.resetsAt > old.resetsAt &&
        at >= old.resetsAt * 1000;
      // Do not replay a crossing already delivered for this same
      // displaced epoch just because the original deadline passed.
      const continued=reset&&Math.abs(old.pendingReset-w.resetsAt)<=60;
      if (!old || (reset&&!continued) || early) old = { fired: [], recovery: {}, event: null };
      if(early)old.early=early;
      if(!tentative){
        delete old.pendingReset;
        Object.assign(old, w, { seenAt: at, available: true });
      }
      if(w.key==='codex:10080')old.verifiedOpening=explicit;
      const thresholds=thresholdsFor(c,w.minutes);
      for (const t of thresholds) {
        if (!tentative && w.remaining >= t + c.hysteresis) {
          old.recovery[t] = (old.recovery[t] || 0) + 1;
          if (old.recovery[t] >= c.recoverySamples)
            old.fired = old.fired.filter((x) => x !== t);
        } else old.recovery[t] = 0;
      }
      if (old.event && !old.fired.includes(old.event.threshold))
        old.event = null;
      const crossed = thresholds.filter(
        (t) => w.remaining <= t && !old.fired.includes(t),
      );
      if (crossed.length) {
        old.fired = [...new Set([...old.fired, ...crossed])];
        const threshold = Math.min(...crossed);
        old.event = {
          id: ++s.serial,
          threshold,
          allowanceState: allowanceState(w,thresholds),
          advisory: true,
          text: warning(w, threshold),
          at,
        };
        events.push(old.event);
      }
      s.windows[w.key] = old;
    }
    return events;
  }
  attach(id, cwd, mode = "hook", endpoint = null, now = Date.now(), hookSessionId = null) {
    if (!validSessionId(id))
      throw Error(
        "Explicit valid thread/session id required; cwd guessing is disabled",
      );
    if (!["hook", "steer"].includes(mode)) throw Error("Invalid delivery mode");
    if (typeof cwd !== "string" || !cwd.trim() || cwd.length > 4096)
      throw Error("Explicit working directory required");
    if (hookSessionId !== null && !validSessionId(hookSessionId))
      throw Error("Invalid hook session identity");
    const previous = this.state.sessions[id];
    if (previous?.hookSessionId && hookSessionId && previous.hookSessionId !== hookSessionId)
      throw Error("Hook identity already bound to a different session; refusing delivery");
    if (previous && (previous.mode === "steer" || mode === "steer")) {
      if (!sameDirectory(previous.cwd, cwd)) throw Error("Steering thread cwd mismatch");
      if (previous.mode !== mode || previous.endpoint !== endpoint)
        throw Error("Delivery binding mismatch; detach explicitly before changing it");
    }
    this.state.sessions[id] = {
      ...previous,
      id,
      // cwd is observation metadata for hook delivery, not a routing key.
      // An inherited shell ID must not overwrite the original registration.
      cwd: previous?.cwd ?? cwd,
      lastCwd: cwd,
      hookSessionId: previous?.hookSessionId ?? hookSessionId,
      mode,
      endpoint,
      lastSeen: now,
      delivered: previous?.delivered || {},
    };
    return this.state.sessions[id];
  }
  pending(id, now = Date.now(), shadow = false) {
    let session = this.state.sessions[id];
    if (!session) return [];
    if (shadow) session = {...session, delivered: session.shadowDelivered ?? {}};
    const quotaEvents = Object.values(this.state.windows).map(monitored)
      .filter(
        (w) =>
          w.available &&
          w.event &&
          now - w.seenAt <= this.config.staleSeconds * 1000 &&
          (!w.resetsAt || now < w.resetsAt * 1000) &&
          session.delivered[w.key] !== w.event.id &&
          w.remaining <= w.event.threshold + this.config.hysteresis,
      )
      .map((w) => ({
        key: w.key,
        ...w.event,
        allowanceState: allowanceState(w,thresholdsFor(this.config,w.minutes)),
        advisory: true,
        text: warning(w, w.event.threshold),
      }));
    return [...quotaEvents,...pendingCredits(this.state.credits,session,this.config,now,advisoryPolicy)];
  }
  acknowledge(id, events, shadow = false) {
    const s = this.state.sessions[id];
    if (!s) return;
    const receipts = shadow ? (s.shadowDelivered ??= {}) : s.delivered;
    for (const e of events) receipts[e.key] = e.id;
  }
  prune(now = Date.now()) {
    for (const [id, s] of Object.entries(this.state.sessions))
      if (now - s.lastSeen > 30 * 86400000) delete this.state.sessions[id];
  }
}
export async function steerPending(
  guard,
  id,
  rpc,
  activeTurn,
  save = () => {},
) {
  const pending = guard.pending(id);
  if (!activeTurn || !pending.length) return false;
  // The expected turn precondition makes an idle race fail instead of starting work.
  await rpc("turn/steer", {
    threadId: id,
    expectedTurnId: activeTurn,
    input: [{ type: "text", text: pending.map((x) => x.text).join("\n") }],
  });
  guard.acknowledge(id, pending);
  save();
  return true;
}
