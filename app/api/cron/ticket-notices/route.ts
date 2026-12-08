import { withApiContract } from "@/shared/http/contract";
import {timingSafeEqual} from "node:crypto";
import {NextRequest,NextResponse} from "next/server";
import dbConnect from "@/lib/mongodb";
import {ticketMailEnabled} from "@/lib/ticketing/notices";
import {sweepCancellationMail,sweepWaitlist,deliverTicketMail,sweepEventChangeMail,sweepEventReminderMail,sweepPostEventReport} from "@/lib/ticketing/mail-worker";
import {recordTicketWorker} from "@/lib/ticketing/worker-health";
export const maxDuration=60;
async function handleGET(request:NextRequest){
 const secret=process.env.TICKETING_CRON_SECRET;
 const a=Buffer.from(request.headers.get("authorization")??""),b=Buffer.from("Bearer "+(secret??""));
 if(!secret||secret.length<32||a.length!==b.length||!timingSafeEqual(a,b))return new NextResponse(null,{status:401});
 if(!(await ticketMailEnabled()))return new NextResponse(null,{status:404});
 try{await dbConnect();const cancellation=await sweepCancellationMail();const waitlist=await sweepWaitlist();const changes=await sweepEventChangeMail();const reminders=await sweepEventReminderMail();const report=await sweepPostEventReport();const mail=await deliverTicketMail();await recordTicketWorker("notices",String(mail),["empty","accepted","suppressed"].includes(String(mail)));return NextResponse.json({cancellation,waitlist,changes,reminders,report,mail},{headers:{"Cache-Control":"no-store"}});}catch{await recordTicketWorker("notices","error",false);return new NextResponse(null,{status:503});}
}

export const GET = withApiContract({
  method: "GET", route: "/api/cron/ticket-notices", kind: "cron",
  body: { type: "none" }, origin: "none",
  rate: "none",
  reason: "Autenticação de máquina com segredo comparado em tempo constante e repetição controlada pelos workers.",
  response: "preserve",
}, handleGET);
