import {timingSafeEqual} from "node:crypto";
import {NextRequest,NextResponse} from "next/server";
import dbConnect from "@/lib/mongodb";
import {autoRefundsEnabled,runCancelledRefundBatch} from "@/lib/ticketing/event-cancellation";
export const maxDuration=60;
export async function GET(request:NextRequest){
 const secret=process.env.TICKETING_CRON_SECRET;
 const a=Buffer.from(request.headers.get("authorization")??""),b=Buffer.from("Bearer "+(secret??""));
 if(!secret||secret.length<32||a.length!==b.length||!timingSafeEqual(a,b))return new NextResponse(null,{status:401});
 if(!autoRefundsEnabled())return new NextResponse(null,{status:404});
 try{await dbConnect();return NextResponse.json({outcome:await runCancelledRefundBatch()},{headers:{"Cache-Control":"no-store"}});}catch{return new NextResponse(null,{status:503});}
}
