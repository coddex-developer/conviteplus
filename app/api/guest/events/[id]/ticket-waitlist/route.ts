import { withApiContract } from "@/shared/http/contract";
import { isSameOriginMutation } from "@/shared/http/route";
import {z} from "zod";
import {readSmallJson} from "@/lib/ticketing/request-body";
import { ticketValue } from "@/lib/ticketing/settings";
import {NextRequest,NextResponse} from "next/server";
import dbConnect from "@/lib/mongodb";
import {getGuestSessionIdentity} from "@/lib/guest-auth";
import {allowFinancialAction} from "@/lib/ticketing/financial-rate";
import {changeGuestWaitlist} from "@/lib/ticketing/waitlist";
async function handlePOST(request:NextRequest,{params}:{params:Promise<{id:string}>}){
 const result=(code:string,status=200)=>NextResponse.json({code},{status,headers:{"Cache-Control":"private,no-store"}});
 if((await ticketValue("TICKETING_EXPERIMENTAL"))!=="true")return result("NOT_FOUND",404);
 if(!isSameOriginMutation(request)||!request.headers.get("content-type")?.toLowerCase().startsWith("application/json"))return result("FORBIDDEN",403);
 const {id}=await params;const parsed=z.object({action:z.enum(["join","leave"])}).strict().safeParse(await readSmallJson(request,256));
 if(!/^[a-f0-9]{24}$/i.test(id)||!parsed.success)return result("INVALID",400);const b=parsed.data;
 try{
 await dbConnect();const actor=await getGuestSessionIdentity(request);if(!actor)return result("FORBIDDEN",403);
 if(!await allowFinancialAction("waitlist",actor.accountId,5))return result("RATE_LIMITED",429);
 const ok=await changeGuestWaitlist(id,actor.accountId,b.action);
 return result(ok?"SAVED":"CONFLICT",ok?200:409);
 }catch{return result("UNAVAILABLE",503);}
}

export const POST = withApiContract({
  method: "POST",
  route: "/api/guest/events/[id]/ticket-waitlist",
  kind: "delegated",
  preflight: async () => { if ((await ticketValue("TICKETING_EXPERIMENTAL")) !== "true") return NextResponse.json({ code: "NOT_FOUND" }, { status: 404 }); return null; },
  body: { type: "json", maxBytes: 256 },
  origin: "handler",
  rate: "handler",
  reason: "TICKETING_EXPERIMENTAL precedes getGuestSessionIdentity; waitlist rate guard and verified-account/event/lot transaction scopes remain in handler."
}, handlePOST);
