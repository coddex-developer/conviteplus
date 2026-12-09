import { withApiContract } from "@/shared/http/contract";
import {z} from "zod";
import {readSmallJson} from "@/lib/ticketing/request-body";
import { ticketValue } from "@/lib/ticketing/settings";
import {NextRequest,NextResponse} from "next/server";
import dbConnect from "@/lib/mongodb";
import {getGuestSessionIdentity} from "@/lib/guest-auth";
import {allowFinancialAction} from "@/lib/ticketing/financial-rate";
import {beginTransfer,acceptTransfer,revokeTransfer} from "@/lib/ticketing/transfers";
const result=(data:unknown,status=200)=>NextResponse.json(data,{status,headers:{"Cache-Control":"private,no-store"}});
async function handlePOST(request:NextRequest){
 if((await ticketValue("TICKETING_EXPERIMENTAL"))!=="true"||(await ticketValue("TICKETING_TRANSFER_ENABLED"))!=="true")return result({code:"UNAVAILABLE"},404);
 if(request.headers.get("origin")!==request.nextUrl.origin||!request.headers.get("content-type")?.toLowerCase().startsWith("application/json"))return result({code:"FORBIDDEN"},403);
 try{
 await dbConnect();const actor=await getGuestSessionIdentity(request);if(!actor)return result({code:"FORBIDDEN"},403);
 if(!await allowFinancialAction("ticket-transfer",actor.accountId,5))return result({code:"RATE_LIMITED"},429);
 const ticketId=z.string().regex(/^[a-f0-9]{24}$/i);
 const parsed=z.discriminatedUnion("action",[z.object({action:z.literal("begin"),ticketId,email:z.email().trim().max(254)}).strict(),z.object({action:z.literal("accept"),token:z.string().min(1).max(128)}).strict(),z.object({action:z.literal("revoke"),ticketId}).strict()]).safeParse(await readSmallJson(request,2048));
 if(!parsed.success)return result({code:"INVALID"},400);const b=parsed.data;
 if(b.action==="begin"){
 const token=await beginTransfer(b.ticketId,actor.accountId,b.email);return token?result({code:"CREATED",token}):result({code:"CONFLICT"},409);
 }
 if(b.action==="accept")return await acceptTransfer(actor.accountId,b.token)?result({code:"ACCEPTED"}):result({code:"CONFLICT"},409);
 if(b.action==="revoke")return await revokeTransfer(b.ticketId,actor.accountId)?result({code:"REVOKED"}):result({code:"CONFLICT"},409);
 return result({code:"INVALID"},400);
 }catch{return result({code:"UNAVAILABLE"},503);}
}

export const POST = withApiContract({
  method: "POST",
  route: "/api/guest/ticket-transfer",
  kind: "delegated",
  preflight: async () => { if ((await ticketValue("TICKETING_EXPERIMENTAL")) !== "true" || (await ticketValue("TICKETING_TRANSFER_ENABLED")) !== "true") return NextResponse.json({ code: "UNAVAILABLE" }, { status: 404 }); return null; },
  body: { type: "json", maxBytes: 2048 },
  origin: "handler",
  rate: "handler",
  reason: "TICKETING_EXPERIMENTAL and TICKETING_TRANSFER_ENABLED precede getGuestSessionIdentity; ticket-transfer rate and holder-scoped transfer services remain in handler."
}, handlePOST);
