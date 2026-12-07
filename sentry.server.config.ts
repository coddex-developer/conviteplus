import * as Sentry from "@sentry/nextjs";
Sentry.init({
 dsn:process.env.SENTRY_DSN,
 enabled:process.env.CONVITEPLUS_TELEMETRY_ENABLED==="true",
 dataCollection:{userInfo:false,cookies:false,httpHeaders:false,httpBodies:[],urlQueryParams:false,genAI:{inputs:false,outputs:false},databaseQueryData:false,graphQL:{document:false,variables:false}},
 defaultIntegrations:false,
 tracesSampleRate:0,
 beforeSend(event){
  // Allowlist only fixed, non-personal error categories. Drop every other event.
  if(event.message!=="ConvitePlus request failure")return null;
  const category=event.tags?.category;
  const safe=typeof category==="string"&&["worker","api","admin","organizer","guest","ticket-public","public"].includes(category)?category:"public";
  return {type:event.type,event_id:event.event_id,timestamp:event.timestamp,platform:"javascript",level:"error",message:"ConvitePlus request failure",tags:{category:safe}};
 }
});
