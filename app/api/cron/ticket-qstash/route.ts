import { withApiContract } from "@/shared/http/contract";
import {NextRequest,NextResponse} from "next/server";
import {verifySignatureAppRouter} from "@upstash/qstash/nextjs";
import {GET as marketplace} from "../ticket-marketplace/route";
import {GET as notices} from "../ticket-notices/route";
import {GET as refunds} from "../ticket-refunds/route";
import {readSmallJson} from "@/lib/ticketing/request-body";
export const maxDuration=60;
const handlers={marketplace,notices,refunds} as const;
async function handlePOST(request:NextRequest){
 if(process.env.TICKETING_QSTASH_ENABLED!=="true"||!process.env.QSTASH_CURRENT_SIGNING_KEY||!process.env.QSTASH_NEXT_SIGNING_KEY||Buffer.byteLength(process.env.TICKETING_CRON_SECRET??"")<32)return new NextResponse(null,{status:404});
 let signatureVerified = false;
 const signed=verifySignatureAppRouter(async (verified:NextRequest)=>{
  signatureVerified = true;
  const input=await readSmallJson(verified,128);
  if(!input||typeof input!=="object"||Object.keys(input).length!==1||!("worker" in input)||typeof input.worker!=="string"||!Object.hasOwn(handlers,input.worker))return new NextResponse(null,{status:400});
  const worker=input.worker as keyof typeof handlers;
  const internal=new NextRequest(new URL("/api/cron/ticket-"+worker,verified.url),{headers:{authorization:"Bearer "+process.env.TICKETING_CRON_SECRET}});
  const response=await handlers[worker](internal);
  // A deliberately disabled subsystem is not a transient delivery failure.
  return response.status===404?NextResponse.json({skipped:true}):response;
 });
 try { return await signed(request); }
 catch (error) {
  // The SDK ships its Next.js verifier and exported error class in separate bundles.
  if (!signatureVerified && error instanceof Error && error.name === "SignatureError") return new NextResponse(null, { status: 403 });
  throw error;
 }
}

export const POST = withApiContract({
  method: "POST", route: "/api/cron/ticket-qstash", kind: "cron",
  preflight() { return process.env.TICKETING_QSTASH_ENABLED === "true" && process.env.QSTASH_CURRENT_SIGNING_KEY && process.env.QSTASH_NEXT_SIGNING_KEY && Buffer.byteLength(process.env.TICKETING_CRON_SECRET ?? "") >= 32 ? null : new NextResponse(null, { status: 404 }); },
  body: { type: "raw", maxBytes: 128 }, origin: "none",
  rate: "none",
  reason: "QStash valida assinatura sobre os bytes originais; a fila e os workers controlam repetição.",
  response: "preserve",
}, handlePOST);
