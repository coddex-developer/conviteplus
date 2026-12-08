export type ApiKind = "private" | "public" | "capability" | "webhook" | "cron" | "callback" | "asset" | "delegated";
export type ApiMethod = "GET" | "HEAD" | "OPTIONS" | "POST" | "PUT" | "PATCH" | "DELETE";
export type BodyPolicy = {type:"none"} | {type:"json"|"raw"|"form";maxBytes:number};
export type ApiPolicy<R extends Request = Request, C = unknown> = {
  method:ApiMethod;
  route:string;
  kind:ApiKind;
  authorize?:(request:R,context:C)=>Promise<{subject:string}|Response|null>|{subject:string}|Response|null;
  unauthorizedStatus?:401|403;
  preflight?:(request:R,context:C)=>Promise<Response|null|undefined>|Response|null|undefined;
  body:BodyPolicy;
  origin:"same-origin"|"handler"|"none";
  rate:{limit:number;seconds:number;subject?:(request:R,context:C)=>Promise<string>|string}|"handler"|"none";
  reason?:string;
  cache?:"private"|"preserve";
  response?:"json"|"preserve";
};
export function createApiContract(dependencies:{
  consumeRate:(action:string,subject:string,limit:number,seconds:number)=>Promise<boolean>|boolean;
  publicSubject?:(request:Request)=>Promise<string>|string;
}):<R extends Request,C = unknown>(policy:ApiPolicy<R,C>,handler:(request:R,context:C)=>Promise<Response>|Response)=>(request:R,context?:C)=>Promise<Response>;
export function readContractBody(request:Request,policy:BodyPolicy):Promise<Uint8Array>;
export function logApiError(operation:string):void;
export function apiRequestId():string|undefined;
