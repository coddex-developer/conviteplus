import { withApiContract } from "@/shared/http/contract";
import { isSameOriginMutation } from "@/shared/http/route";
import {NextRequest,NextResponse} from "next/server";
import dbConnect from "@/lib/mongodb";
import {getGuestSessionIdentity} from "@/lib/guest-auth";
import {marketplaceSettings,sellerCredentials} from "@/lib/ticketing/marketplace";
import {ticketValue} from "@/lib/ticketing/settings";
import {allowFinancialAction} from "@/lib/ticketing/financial-rate";
import {ticketCheckoutUrl} from "@/lib/ticketing/marketplace-mode";
import EventTicketOrderDB from "@/models/EventTicketOrderDB";
import EventTicketConfigDB from "@/models/EventTicketConfigDB";
import EventDB from "@/models/EventDB";
import GuestAccountDB from "@/models/GuestAccountDB";
const result=(body:object,status=200)=>NextResponse.json(body,{status,headers:{"Cache-Control":"private, no-store"}});
async function handlePOST(request:NextRequest,{params}:{params:Promise<{id:string}>}){
 try{if(!isSameOriginMutation(request))return result({},403);
 const {id}=await params;if(!/^[a-f0-9]{24}$/i.test(id))return result({},404);const settings=await marketplaceSettings();if(!settings||await ticketValue("TICKETING_SALES_PAUSED")==="true")return result({},503);
 await dbConnect();const actor=await getGuestSessionIdentity(request);if(!actor||!await GuestAccountDB.exists({_id:actor.accountId,active:{$ne:false},emailVerified:true}))return result({},403);
 if(!await allowFinancialAction("resume-ticket-order",actor.accountId,5))return result({},429);
 const filter={_id:id,accountId:actor.accountId,mode:settings.mode,status:"pending",financialReview:{$ne:true},reservationReleasedAt:null,checkoutSlot:{$ne:false},expiresAt:{$gt:new Date()}};
 const order=await EventTicketOrderDB.findOne(filter).select("+checkoutUrl eventId organizationId collectorId").lean();if(!order)return result({},409);
 if(!await EventDB.exists({_id:order.eventId,organizationId:order.organizationId,ticketingMode:true,published:true,archivedAt:null})||!await EventTicketConfigDB.exists({eventId:order.eventId,enabled:true,cancelledAt:null,publicationPausedAt:null,registrationClosesAt:{$gt:new Date()}}))return result({},409);
 const seller=await sellerCredentials(order.organizationId,settings.mode);if(!seller||seller.collectorId!==order.collectorId)return result({},503);
 const current=await EventTicketOrderDB.findOne({...filter,expiresAt:{$gt:new Date()}}).select("+checkoutUrl").lean();const url=current?ticketCheckoutUrl(current.checkoutUrl,settings.mode):null;
 if(!url)return result({},409);return result({checkoutUrl:url,mode:settings.mode});
 }catch{return result({},503);}
}

export const POST = withApiContract({
  method: "POST",
  route: "/api/guest/ticket-orders/[id]/resume",
  kind: "delegated",
  body: { type: "none" },
  origin: "handler",
  rate: "handler",
  reason: "marketplaceSettings precedes getGuestSessionIdentity; guest-order rate guard and startTicketOrder resource/transaction/idempotency checks remain in handler."
}, handlePOST);
