// Test-only bounded contention measurement; no connection or application imports.
import {performance} from "node:perf_hooks";
const safeCodes=new Set(["REGISTRATION_UNAVAILABLE","LOT_UNAVAILABLE","TICKET_ALREADY_EXISTS","TICKET_ALREADY_USED","TICKET_INVALID_OR_USED","TICKET_STATE_CONFLICT"]);
export function percentile(samples,p){
 if(!Number.isFinite(p)||p<=0||p>100)throw new RangeError("Invalid percentile");
 if(!samples.length)return null;
 if(samples.some(x=>!Number.isFinite(x)||x<0))throw new RangeError("Invalid duration");
 const sorted=[...samples].sort((a,b)=>a-b);
 return sorted[Math.ceil(sorted.length*p/100)-1];
}
export function summarize(samples){
 const durations=samples.map(x=>x.durationMs);
 const outcomes={success:0,expectedRejection:0,writeConflict:0,unexpected:0};
 for(const sample of samples)outcomes[sample.outcome]++;
 const round=x=>x===null?null:Math.round(x*100)/100;
 return {attempts:samples.length,...outcomes,p50Ms:round(percentile(durations,50)),p95Ms:round(percentile(durations,95)),p99Ms:round(percentile(durations,99)),terminalWriteConflictRate:samples.length?outcomes.writeConflict/samples.length:null};
}
export function classifyRejection(error){
 if(error?.code===112||error?.codeName==="WriteConflict")return "writeConflict";
 return safeCodes.has(error?.code)?"expectedRejection":"unexpected";
}
export async function measureBurst(tasks){
 if(!tasks.length||tasks.length>64)throw new RangeError("Use 1–64 local operations");
 const started=performance.now();
 const samples=await Promise.all(tasks.map(async task=>{
  const start=performance.now();
  try{return {result:{status:"fulfilled",value:await task()},outcome:"success",durationMs:performance.now()-start};}
  catch(reason){return {result:{status:"rejected",reason},outcome:classifyRejection(reason),durationMs:performance.now()-start};}
 }));
 return {results:samples.map(s=>s.result),metrics:{...summarize(samples),wallMs:Math.round((performance.now()-started)*100)/100}};
}
// MongoDB's server-wide metric includes internally retried conflicts; the dedicated CI
// container is isolated, but it is not a per-request retry counter.
export async function readServerConflicts(db){
 try{
  const status=await db.admin().command({serverStatus:1});
  const value=status.metrics?.operation?.writeConflicts;
  const n=typeof value==="number"?value:value?.toNumber?.();
  return Number.isSafeInteger(n)&&n>=0?n:null;
 }catch{return null;}
}
export function conflictDelta(before,after,attempts){
 if(!Number.isSafeInteger(before)||!Number.isSafeInteger(after)||after<before||!attempts)return {serverWriteConflicts:null,conflictsPerAttempt:null};
 const count=after-before;
 return {serverWriteConflicts:count,conflictsPerAttempt:count/attempts};
}
