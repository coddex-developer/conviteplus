export type RouteErrorCode = "METHOD_NOT_ALLOWED"|"UNAUTHENTICATED"|"FORBIDDEN"|"INVALID_ORIGIN"|"RATE_LIMITED"|"UNSUPPORTED_MEDIA_TYPE"|"BODY_TOO_LARGE"|"INVALID_BODY"|"INVALID_QUERY"|"FEATURE_OAUTH_REQUIRED"|"FEATURE_SMTP_REQUIRED"|"NOT_FOUND"|"CONFLICT"|"UNAVAILABLE"|"INTERNAL";
export class RouteError extends Error { constructor(code:RouteErrorCode); readonly code:RouteErrorCode; }
export function readBoundedJson(request:Request,maxBytes:number):Promise<unknown>;
export function isSameOriginMutation(request:Request):boolean;
type Principal={subject:string};
type Schema<I>={safeParse(value:unknown):{success:true;data:I}|{success:false}};
type Common<R extends Request,P extends Principal,C>={authorize:(request:R,context:C|undefined)=>Promise<P|null>|P|null;rateLimit:(value:{subject:string;method:string;requestId:string})=>Promise<boolean>|boolean;retryAfterSeconds?:number};
type Run<R extends Request,P extends Principal,C,I>=(value:{principal:P;input:I;requestId:string;context:C|undefined;request:R})=>unknown;
export function defineRoute<R extends Request,P extends Principal,I,C=unknown>(config:Common<R,P,C>&{method:"POST"|"PUT"|"PATCH"|"DELETE";schema:Schema<I>;maxBytes?:number;execute:Run<R,P,C,I>}):(request:R,context?:C)=>Promise<Response>;
export function defineRoute<R extends Request,P extends Principal,C=unknown>(config:Common<R,P,C>&{method:"GET"|"HEAD";execute:Run<R,P,C,undefined>}):(request:R,context?:C)=>Promise<Response>;
export function defineRoute<R extends Request,P extends Principal,C=unknown>(config:Common<R,P,C>&{method:"DELETE";bodyMode:"none";execute:Run<R,P,C,undefined>}):(request:R,context?:C)=>Promise<Response>;
