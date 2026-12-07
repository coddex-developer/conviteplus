import type {NextRequest} from "next/server";
/** Do not accept forwarded host overrides. Only isolated local CI may normalize loopback hostnames. */
export function sameOrigin(request:NextRequest):boolean{
 const raw=request.headers.get("origin");if(!raw)return false;
 if(raw===request.nextUrl.origin)return true;
 if(process.env.TICKETING_ISOLATED_TEST_DATABASE!=="true"||process.env.VERCEL==="1")return false;
 try{const a=new URL(raw),b=new URL(request.nextUrl.origin),local=(h:string)=>h==="localhost"||h==="127.0.0.1"||h==="[::1]";
 return raw===a.origin&&a.protocol==="http:"&&b.protocol==="http:"&&local(a.hostname)&&local(b.hostname)&&a.port===b.port;
 }catch{return false;}
}
