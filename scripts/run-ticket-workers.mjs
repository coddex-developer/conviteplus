// Invoke from an external scheduler, every five minutes. Never log credentials.
const raw=process.env.TICKETING_WORKER_ORIGIN;
const secret=process.env.TICKETING_CRON_SECRET;
if(!raw||!secret||Buffer.byteLength(secret)<32)throw new Error("Configure sandbox origin and cron secret");
const origin=new URL(raw);
if(origin.protocol!=="https:"||origin.href!==origin.origin+"/"||origin.username||origin.password)throw new Error("A dedicated HTTPS sandbox origin is required");
const endpoints=["ticket-marketplace","ticket-notices","ticket-refunds"];
let failed=false;
for(const name of endpoints){
 try{
  const response=await fetch(origin.origin+"/api/cron/"+name,{headers:{Authorization:"Bearer "+secret},redirect:"error",cache:"no-store",signal:AbortSignal.timeout(65000)});
  console.log(name+": "+(response.status===404?"disabled":response.ok?"ok":"HTTP "+response.status));
  if(!response.ok&&response.status!==404)failed=true;
 }catch{console.error(name+": request failed");failed=true;}
}
if(failed)process.exitCode=1;
