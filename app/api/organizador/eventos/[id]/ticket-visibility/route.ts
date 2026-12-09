import { isSameOriginMutation } from "@/shared/http/route";
import { authorizeOrganizerEventRoute } from "@/features/accounts/server/organizer-event-authorization";
import { withApiContract } from "@/shared/http/contract";
import {z} from "zod";
import {Types} from "mongoose";
import {readSmallJson} from "@/lib/ticketing/request-body";
import { ticketValue } from "@/lib/ticketing/settings";
import {NextRequest,NextResponse} from "next/server";
import dbConnect from "@/lib/mongodb";
import {getOrganizerScope} from "@/lib/organizer-auth";
import {isSellerOwner} from "@/lib/ticketing/marketplace";
import {withDbTransaction} from "@/lib/db-transaction";
import {recordAudit} from "@/lib/audit";
import {withdrawEventWaitlistOffers} from "@/lib/ticketing/waitlist";
import EventDB from "@/models/EventDB";
import EventTicketConfigDB from "@/models/EventTicketConfigDB";
import OrganizationMemberDB from "@/models/OrganizationMemberDB";
async function handlePOST(request:NextRequest,{params}:{params:Promise<{id:string}>}){
 const result=(code:string,status=200)=>NextResponse.json({code},{status,headers:{"Cache-Control":"private,no-store"}});
 if((await ticketValue("TICKETING_EXPERIMENTAL"))!=="true")return result("NOT_FOUND",404);
 if(!isSameOriginMutation(request)||!request.headers.get("content-type")?.toLowerCase().startsWith("application/json"))return result("FORBIDDEN",403);
 const {id}=await params;const parsed=z.object({publicListing:z.boolean(),waitlistEnabled:z.boolean()}).strict().safeParse(await readSmallJson(request,256));
 if(!/^[a-f0-9]{24}$/i.test(id)||!parsed.success)return result("INVALID",400);const b=parsed.data;
 try{
 await dbConnect();const scope=await getOrganizerScope(request);
 if(!scope||!await isSellerOwner(scope))return result("FORBIDDEN",403);
 const ok=await withDbTransaction(async session=>{
 if(!await OrganizationMemberDB.exists({organizationId:scope.organizationId,userId:scope.userId,active:true,role:"owner"}).session(session))return false;
 const event=await EventDB.updateOne({_id:id,organizationId:scope.organizationId,ticketingMode:true,published:true,archivedAt:null},{$inc:{guestQuotaGuard:1}},{session});if(event.matchedCount!==1)return false;
 const saved=await EventTicketConfigDB.updateOne({eventId:id,enabled:true,cancelledAt:null},{$set:{publicListing:b.publicListing,waitlistEnabled:b.waitlistEnabled}},{session,runValidators:true});
 if(saved.matchedCount!==1)return false;
 if(!b.waitlistEnabled)await withdrawEventWaitlistOffers(new Types.ObjectId(id),session);
 await recordAudit({actorId:scope.userId,organizationId:scope.organizationId,role:"organizer",resourceId:id,action:"ticket.visibility.update"},session);return true;
 });
 return result(ok?"SAVED":"CONFLICT",ok?200:409);
 }catch{return result("UNAVAILABLE",503);}
}

export const POST = withApiContract({
  method: "POST", route: "/api/organizador/eventos/[id]/ticket-visibility", kind: "private",
  async preflight() { return await ticketValue("TICKETING_EXPERIMENTAL") === "true" ? null : new NextResponse(null, { status: 404 }); },
  unauthorizedStatus: 403,
  authorize: authorizeOrganizerEventRoute,
  body: { type: "json", maxBytes: 256 }, origin: "same-origin",
  rate: { limit: 60, seconds: 60 },
}, handlePOST);
