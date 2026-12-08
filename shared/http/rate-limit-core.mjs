import {createHash} from "node:crypto";
// Fixed windows; TTL is cleanup, not authorization. A new bucket is chosen
// from server time, so expired documents cannot extend a window.
export function rateBucket(action,subject,windowSeconds,now=Date.now()){
 if(!/^[a-z0-9][a-z0-9:-]{0,95}$/.test(action)||typeof subject!=="string"||!subject||subject.length>1024||!Number.isSafeInteger(windowSeconds)||windowSeconds<1||windowSeconds>86400||!Number.isSafeInteger(now)||now<0)throw new TypeError("Invalid rate limit parameters");
 const windowMs=windowSeconds*1000;
 const bucket=Math.floor(now/windowMs);
 const digest=createHash("sha256").update(JSON.stringify([action,subject,windowSeconds])).digest("hex");
 return {id:"rate:v1:"+digest+":"+bucket,expiresAt:new Date((bucket+2)*windowMs)};
}
export async function consumeRateLimit(store,{action,subject,limit,windowSeconds,now=Date.now()}){
 if(!Number.isSafeInteger(limit)||limit<1)throw new TypeError("Invalid rate limit");
 const {id,expiresAt}=rateBucket(action,subject,windowSeconds,now);
 try{
  const count=await store.increment(id,expiresAt);
  return Number.isSafeInteger(count)&&count>0&&count<=limit;
 }catch{
  // Sensitive routes must not execute when the backing store is unavailable.
  return false;
 }
}
