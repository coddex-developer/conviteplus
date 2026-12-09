import { withApiContract } from "@/shared/http/contract";
import {timingSafeEqual} from "node:crypto";
import {NextRequest,NextResponse} from "next/server";
import dbConnect from "@/lib/mongodb";
import {autoRefundsEnabled,runCancelledRefundBatch} from "@/lib/ticketing/event-cancellation";
import {recordTicketWorker} from "@/lib/ticketing/worker-health";
export const maxDuration=60;
async function handleGET(request:NextRequest){
 const secret=process.env.TICKETING_CRON_SECRET;
 const a=Buffer.from(request.headers.get("authorization")??""),b=Buffer.from("Bearer "+(secret??""));
 if(!secret||secret.length<32||a.length!==b.length||!timingSafeEqual(a,b))return new NextResponse(null,{status:401});
 if(!(await autoRefundsEnabled()))return new NextResponse(null,{status:404});
 try{await dbConnect();const outcome=await runCancelledRefundBatch();await recordTicketWorker("refunds",outcome,["confirmed","empty","review","deferred"].includes(outcome));return NextResponse.json({outcome},{headers:{"Cache-Control":"no-store"}});}catch{await recordTicketWorker("refunds","error",false);return new NextResponse(null,{status:503});}
}

export const GET = withApiContract({
  method: "GET", route: "/api/cron/ticket-refunds", kind: "cron",
  body: { type: "none" }, origin: "none",
  rate: "none",
  reason: "Autenticação de máquina com segredo comparado em tempo constante e repetição controlada pelos workers.",
  response: "preserve",
}, handleGET);
