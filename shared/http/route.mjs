import { parseInputJson } from "./input.mjs";
import {randomUUID} from "node:crypto";

const errors=Object.freeze({
 METHOD_NOT_ALLOWED:[405,"Método não permitido."],
 UNAUTHENTICATED:[401,"Entre na sua conta para continuar."],
 FORBIDDEN:[403,"Acesso não autorizado."],
 INVALID_ORIGIN:[403,"Origem não autorizada."],
 RATE_LIMITED:[429,"Muitas tentativas. Aguarde antes de continuar."],
 UNSUPPORTED_MEDIA_TYPE:[415,"Envie os dados em JSON."],
 BODY_TOO_LARGE:[413,"O conteúdo excede o limite permitido."],
 INVALID_BODY:[400,"Revise os dados enviados."],
 INVALID_QUERY:[400,"Confira os filtros informados."],
 FEATURE_OAUTH_REQUIRED:[409,"Ative uma configuração válida de Google OAuth primeiro."],
 FEATURE_SMTP_REQUIRED:[409,"Valide e ative o transporte SMTP primeiro."],
 NOT_FOUND:[404,"Recurso não encontrado."],
 CONFLICT:[409,"O recurso foi alterado. Atualize e tente novamente."],
 UNAVAILABLE:[503,"Serviço temporariamente indisponível."],
 INTERNAL:[500,"Não foi possível concluir a solicitação."],
});
export class RouteError extends Error {
 constructor(code,fieldErrors){
  super("Route error");
  this.code=Object.hasOwn(errors,code)?code:"INTERNAL";
  this.fieldErrors=fieldErrors;
 }
}
const fail=(code,fieldErrors)=>{throw new RouteError(code,fieldErrors);};
function schemaFieldErrors(result){
 const fields={};
 for(const issue of (result.error?.issues??[]).slice(0,50)){
  const path=Array.isArray(issue.path)?issue.path.filter(part=>typeof part==="string"||Number.isSafeInteger(part)).join(".").slice(0,120):"";
  if(path&&!["__proto__","prototype","constructor"].includes(path))fields[path]=["Confira este campo."];
 }
 return Object.keys(fields).length?fields:undefined;
}
const mutations=new Set(["POST","PUT","PATCH","DELETE"]);
const methods=new Set(["GET","HEAD",...mutations]);

export async function readBoundedJson(request,maxBytes){
 if(!Number.isSafeInteger(maxBytes)||maxBytes<1||maxBytes>196608)throw new TypeError("Invalid JSON limit");
 if(!/^application\/json(?:\s*;|\s*$)/i.test(request.headers.get("content-type")??""))fail("UNSUPPORTED_MEDIA_TYPE");
 const length=request.headers.get("content-length");
 if(length!==null){
  if(!/^\d+$/.test(length))fail("INVALID_BODY");
  if(Number(length)>maxBytes)fail("BODY_TOO_LARGE");
 }
 const reader=request.body?.getReader();
 if(!reader)fail("INVALID_BODY");
 try{
  const decoder=new TextDecoder("utf-8",{fatal:true});
  let size=0,text="";
  while(true){
   const {done,value}=await reader.read();
   if(done)break;
   size+=value.byteLength;
   if(size>maxBytes)fail("BODY_TOO_LARGE");
   text+=decoder.decode(value,{stream:true});
  }
  if(length!==null&&Number(length)!==size)fail("INVALID_BODY");
  return parseInputJson(text+decoder.decode());
 }catch(error){
  void reader.cancel().catch(()=>{});
  if(error instanceof RouteError)throw error;
  fail("INVALID_BODY");
 }finally{reader.releaseLock();}
}

// Next may expose a stream even when the incoming request contains no bytes.
async function requireEmptyBody(request){
 if(!["0",null].includes(request.headers.get("content-length")))fail("INVALID_BODY");
 const reader=request.body?.getReader();
 if(!reader)return;
 try{
  while(true){
   const {done,value}=await reader.read();
   if(done)return;
   if(value.byteLength!==0)fail("INVALID_BODY");
  }
 }catch{
  void reader.cancel().catch(()=>{});
  fail("INVALID_BODY");
 }finally{reader.releaseLock();}
}
export function isSameOriginMutation(request){
 try{
  const raw=request.headers.get("origin");
  const expected=request.nextUrl?.origin??new URL(request.url).origin;
  const site=request.headers.get("sec-fetch-site");
  if(site!==null&&site!=="same-origin")return false;
  if(raw===expected)return true;
  // Match the existing ticketing guard only in disposable local CI.
  if(process.env.TICKETING_ISOLATED_TEST_DATABASE!=="true"||process.env.VERCEL==="1"||!raw)return false;
  const a=new URL(raw),b=new URL(expected);
  const local=h=>["localhost","127.0.0.1","[::1]"].includes(h);
  return raw===a.origin&&a.protocol==="http:"&&b.protocol==="http:"&&local(a.hostname)&&local(b.hostname)&&a.port===b.port;
 }catch{return false;}
}

// Candidate for private JSON endpoints only. Authentication and resource
// authorization are explicitly injected; cookie mutations always check Origin.
// Public OTP, webhooks, cron, redirects, uploads and streaming need separate
// adapters and must not be migrated by simply bypassing this contract.
export function defineRoute({method,authorize,rateLimit,schema,bodyMode="json",maxBytes=2048,retryAfterSeconds=60,execute}){
 if(!methods.has(method)||typeof authorize!=="function"||typeof rateLimit!=="function"||typeof execute!=="function")throw new TypeError("Incomplete private route contract");
 if(!Number.isSafeInteger(retryAfterSeconds)||retryAfterSeconds<1||retryAfterSeconds>86400)throw new TypeError("Invalid retry interval");
 const mutation=mutations.has(method);
 if(bodyMode!=="json"&&(bodyMode!=="none"||method!=="DELETE"||schema))throw new TypeError("Invalid body mode");
 if(mutation&&bodyMode==="json"&&(!schema||typeof schema.safeParse!=="function"||!Number.isSafeInteger(maxBytes)||maxBytes<1||maxBytes>196608))throw new TypeError("Mutation requires a bounded JSON schema");
 return async function handle(request,context){
  const requestId=randomUUID();
  const headers={"Cache-Control":"private, no-store","X-Request-Id":requestId,"X-Content-Type-Options":"nosniff"};
  try{
   if(request.method!==method&&!(method==="GET"&&request.method==="HEAD"))fail("METHOD_NOT_ALLOWED");
   let principal;
   try{principal=await authorize(request,context);}
   catch(error){if(error instanceof RouteError)throw error;fail("UNAVAILABLE");}
   if(!principal||typeof principal.subject!=="string"||!principal.subject)fail("UNAUTHENTICATED");
   if(mutation&&!isSameOriginMutation(request))fail("INVALID_ORIGIN");
   if(await rateLimit({subject:principal.subject,method,requestId})!==true)fail("RATE_LIMITED");
   let input;
   if(mutation&&bodyMode==="none")await requireEmptyBody(request);
   if(mutation&&bodyMode==="json"){
    const parsed=schema.safeParse(await readBoundedJson(request,maxBytes));
    if(!parsed.success)fail("INVALID_BODY",schemaFieldErrors(parsed));
    input=parsed.data;
   }
   // Sensitive writes must record audit atomically in their service transaction.
   // Do not append an independent audit write after committing a mutation.
   const result=await execute({principal,input,requestId,context,request});
   return request.method==="HEAD"?new Response(null,{status:200,headers}):Response.json(result,{status:200,headers});
  }catch(error){
   const code=error instanceof RouteError&&Object.hasOwn(errors,error.code)?error.code:"INTERNAL";
   const [status,message]=errors[code];
   if(code==="METHOD_NOT_ALLOWED")headers.Allow=method==="GET"?"GET, HEAD":method;
   if(code==="RATE_LIMITED")headers["Retry-After"]=String(retryAfterSeconds);
   if(status>=500)console.error("HTTP route failure",{requestId,code});
   const body={code,message,requestId,...(code==="INVALID_BODY"&&error.fieldErrors?{fieldErrors:error.fieldErrors}:{})};
   return request.method==="HEAD"?new Response(null,{status,headers}):Response.json(body,{status,headers});
  }
 };
}
