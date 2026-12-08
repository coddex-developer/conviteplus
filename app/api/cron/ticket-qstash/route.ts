import {NextRequest,NextResponse} from "next/server";
import {verifySignatureAppRouter} from "@upstash/qstash/nextjs";
import {GET as marketplace} from "../ticket-marketplace/route";
import {GET as notices} from "../ticket-notices/route";
import {GET as refunds} from "../ticket-refunds/route";
import {readSmallJson} from "@/lib/ticketing/request-body";
export const maxDuration=60;
const handlers={marketplace,notices,refunds} as const;
export async function POST(request:NextRequest){
 if(process.env.TICKETING_QSTASH_ENABLED!=="true"||!process.env.QSTASH_CURRENT_SIGNING_KEY||!process.env.QSTASH_NEXT_SIGNING_KEY||Buffer.byteLength(process.env.TICKETING_CRON_SECRET??"")<32)return new NextResponse(null,{status:404});
 const signed=verifySignatureAppRouter(async (verified:NextRequest)=>{
  const input=await readSmallJson(verified,128);
  if(!input||typeof input!=="object"||Object.keys(input).length!==1||!("worker" in input)||typeof input.worker!=="string"||!Object.hasOwn(handlers,input.worker))return new NextResponse(null,{status:400});
  const worker=input.worker as keyof typeof handlers;
  const internal=new NextRequest(new URL("/api/cron/ticket-"+worker,verified.url),{headers:{authorization:"Bearer "+process.env.TICKETING_CRON_SECRET}});
  const response=await handlers[worker](internal);
  // A deliberately disabled subsystem is not a transient delivery failure.
  return response.status===404?NextResponse.json({skipped:true}):response;
 });
 return signed(request);
}
