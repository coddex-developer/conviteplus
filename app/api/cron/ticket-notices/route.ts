import {timingSafeEqual} from "node:crypto";
import {NextRequest,NextResponse} from "next/server";
import dbConnect from "@/lib/mongodb";
import {ticketMailEnabled} from "@/lib/ticketing/notices";
import {sweepCancellationMail,sweepWaitlist,deliverTicketMail} from "@/lib/ticketing/mail-worker";
export const maxDuration=60;
export async function GET(request:NextRequest){
 const secret=process.env.TICKETING_CRON_SECRET;
 const a=Buffer.from(request.headers.get("authorization")??""),b=Buffer.from("Bearer "+(secret??""));
 if(!secret||secret.length<32||a.length!==b.length||!timingSafeEqual(a,b))return new NextResponse(null,{status:401});
 if(!ticketMailEnabled())return new NextResponse(null,{status:404});
 try{await dbConnect();const cancellation=await sweepCancellationMail();const waitlist=await sweepWaitlist();const mail=await deliverTicketMail();return NextResponse.json({cancellation,waitlist,mail},{headers:{"Cache-Control":"no-store"}});}catch{return new NextResponse(null,{status:503});}
}
