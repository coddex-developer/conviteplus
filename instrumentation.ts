import type {Instrumentation} from "next";
export async function register(){
 if(process.env.NEXT_RUNTIME==="nodejs"&&process.env.SENTRY_DSN&&process.env.CONVITEPLUS_TELEMETRY_ENABLED==="true")await import("./sentry.server.config");
}
export const onRequestError:Instrumentation.onRequestError=async (_error,_request,context)=>{
 if(process.env.NEXT_RUNTIME!=="nodejs"||!process.env.SENTRY_DSN||process.env.CONVITEPLUS_TELEMETRY_ENABLED!=="true")return;
 try{
  const Sentry=await import("@sentry/nextjs");
  // Use a fixed category, never the raw exception, headers, session or concrete URL.
  const route=context.routePath;
  const category=route.startsWith("/api/cron/")?"worker":route.startsWith("/api/")?"api":route.startsWith("/admin")?"admin":route.startsWith("/organizador")?"organizer":route.startsWith("/convidado")?"guest":route.startsWith("/ingressos")?"ticket-public":"public";
  Sentry.captureMessage("ConvitePlus request failure",{level:"error",tags:{category}});
  await Sentry.flush(1500);
 }catch{/* Monitoring must not change application behavior. */}
};
