import {ticketMarketplaceMode} from "./marketplace-mode";
import { ticketValue } from "@/lib/ticketing/settings";
import {queueTicketNotice,queueOrderNotice} from "./notices";
import {orderSeatIds} from "./order-seats";
import { withDbTransaction } from "@/lib/db-transaction";
import { recordAudit } from "@/lib/audit";
import EventDB from "@/models/EventDB";
import EventTicketConfigDB from "@/models/EventTicketConfigDB";
import EventTicketLotDB from "@/models/EventTicketLotDB";
import EventTicketDB from "@/models/EventTicketDB";
import EventTicketOrderDB from "@/models/EventTicketOrderDB";
import OrganizationMemberDB from "@/models/OrganizationMemberDB";
import { marketplaceSettings, isSellerOwner, type Scope } from "./marketplace";
import { approveRefund } from "./refunds";
import { durableRefundAuthorizationFilter, financialProofMatches } from "@/lib/financial-mfa-policy";
import type { OrganizerFinancialMfaProof } from "@/lib/organizer-financial-mfa";
import { withdrawEventWaitlistOffers } from "./waitlist";
export async function autoRefundsEnabled(){const settings=await marketplaceSettings();return Boolean(settings&&(await ticketValue(settings.mode==="test"?"TICKETING_REFUNDS_TEST_ENABLED":"TICKETING_REFUNDS_ENABLED"))==="true"&&(await ticketValue(settings.mode==="test"?"TICKETING_AUTO_REFUNDS_TEST_ENABLED":"TICKETING_AUTO_REFUNDS_ENABLED"))==="true");}
export async function cancelTicketEvent(id: string, scope: Scope, reason: string, autoRefund=false, proof?: OrganizerFinancialMfaProof) {
  if (!financialProofMatches(proof, scope)) return false;
  if(autoRefund&&!(await autoRefundsEnabled()))return false;
  return withDbTransaction(async session => {
    if (!await OrganizationMemberDB.exists({organizationId:scope.organizationId,userId:scope.userId,role:"owner",active:true}).session(session)) return false;
    const event = await EventDB.findOneAndUpdate({_id:id,organizationId:scope.organizationId,ticketingMode:true,archivedAt:null},{$inc:{guestQuotaGuard:1}},{new:true,session});
    if (!event) return false;
    const config = await EventTicketConfigDB.findOne({eventId:event._id}).session(session);
    if (!config) return false;
    if (config.cancelledAt) return true;
    const now = new Date();
    if (!financialProofMatches(proof, scope)) return false;
    await EventTicketConfigDB.updateOne({_id:config._id,cancelledAt:null},{$set:{enabled:false,cancelledAt:now,cancelledBy:scope.userId,cancellationReason:reason,...(autoRefund?{autoRefundsAuthorizedAt:now,autoRefundsAuthorizedBy:scope.userId,autoRefundsAuthorizationVersion:2,autoRefundsMfaVersion:proof!.factorVersion,autoRefundsMfaSessionId:proof!.sessionId,autoRefundsMfaVerifiedAt:proof!.verifiedAt,nextRefundBatchAt:now}:{})}},{session});
    await withdrawEventWaitlistOffers(event._id, session);
    await EventTicketLotDB.updateMany({eventId:event._id,organizationId:scope.organizationId},{$set:{status:"closed"}},{session});
    await EventTicketDB.updateMany({eventId:event._id,orderId:null,status:"issued"},{$set:{status:"cancelled",tokenExpiresAt:null}},{session});
    await EventTicketOrderDB.updateMany({eventId:event._id,organizationId:scope.organizationId,mode:ticketMarketplaceMode(),status:"approved",financialReview:{$ne:true},refundState:{$in:[null,"none","requested"]}},{$set:{refundState:"requested",refundRequestedAt:now,refundReason:"Evento cancelado",nextReconcileAt:now}},{session});
    await EventTicketOrderDB.updateMany({eventId:event._id,organizationId:scope.organizationId,mode:ticketMarketplaceMode(),status:{$in:["creating","pending","review"]},reviewReason:{$in:[null,"expired_unverified","cancelled_event_payment_review"]}},{$set:{financialReview:true,reviewReason:"cancelled_event_payment_review",nextReconcileAt:now}},{session});
    await queueTicketNotice("event_cancelled",event._id,"organization",scope.organizationId,String(event._id),session);
    await recordAudit({actorId:scope.userId,role:"organizer",organizationId:scope.organizationId,resourceId:event._id,action:"ticket.event.cancel",reason:reason.slice(0,300)},session);
    if(autoRefund)await recordAudit({actorId:scope.userId,role:"organizer",organizationId:scope.organizationId,resourceId:event._id,action:"ticket.event.refund_batch.authorize"},session);
    return true;
  });
}
export async function processCancelledEventRefund(id:string,scope:Scope) {
  const settings=await marketplaceSettings();if(!settings||(await ticketValue(settings.mode==="test"?"TICKETING_REFUNDS_TEST_ENABLED":"TICKETING_REFUNDS_ENABLED"))!=="true"||!await isSellerOwner(scope))return "unavailable";
  if (!await EventDB.exists({_id:id,organizationId:scope.organizationId,ticketingMode:true})) return "not_found";
  if (!await EventTicketConfigDB.exists({eventId:id,cancelledAt:{$type:"date"}})) return "conflict";
  const now=new Date();
  const order = await EventTicketOrderDB.findOneAndUpdate({eventId:id,organizationId:scope.organizationId,mode:ticketMarketplaceMode(),status:"approved",financialReview:{$ne:true},refundState:"requested",$or:[{nextRefundBatchAt:null},{nextRefundBatchAt:{$lte:now}}]},{$set:{nextRefundBatchAt:new Date(now.getTime()+300000)}},{new:true,sort:{refundRequestedAt:1,_id:1}}).select("_id eventId organizationId accountId ticketId ticketIds quantity");
  if (!order) return "empty";
  // Used admissions are not automatically refunded and must not starve the rest of the queue.
  const used=await withDbTransaction(async session=>{
    const event=await EventDB.updateOne({_id:order.eventId,organizationId:scope.organizationId,ticketingMode:true},{$inc:{guestQuotaGuard:1}},{session});
    if(event.matchedCount!==1||!await OrganizationMemberDB.exists({organizationId:scope.organizationId,userId:scope.userId,role:"owner",active:true}).session(session))return false;
    if(!await EventTicketDB.exists({_id:{$in:orderSeatIds(order)},orderId:order._id,eventId:order.eventId,$or:[{status:"used"},{checkedInAt:{$type:"date"}}]}).session(session))return false;
    const saved=await EventTicketOrderDB.updateOne({_id:order._id,organizationId:scope.organizationId,refundState:"requested",status:"approved",financialReview:{$ne:true}},{$set:{refundState:"review",financialReview:true,reviewReason:"refund_used_ticket",nextReconcileAt:new Date()}},{session});
    if(saved.modifiedCount!==1)return false;
    await queueOrderNotice("payment_review",order,session,"refund_used_ticket");
    await recordAudit({actorId:scope.userId,role:"organizer",organizationId:scope.organizationId,resourceId:order._id,action:"ticket.refund.manual_review",reason:"Ingresso utilizado"},session);
    return true;
  });
  if(used)return "review";
  const outcome=await approveRefund(String(order._id),scope);
  if(outcome==="conflict"||outcome==="unavailable"){
    await EventTicketOrderDB.updateOne({_id:order._id,refundState:"requested"},{$set:{nextRefundBatchAt:new Date(Date.now()+3600000)}});
    return "deferred";
  }
  return outcome;
}

/** Each invocation handles at most one order; only an explicitly authorized cancelled event qualifies. */
export async function runCancelledRefundBatch(){
  if(!(await autoRefundsEnabled()))return "disabled";
  const now=new Date();
  const config=await EventTicketConfigDB.findOneAndUpdate({cancelledAt:{$type:"date"},autoRefundsAuthorizedAt:{$type:"date"},autoRefundsAuthorizedBy:{$type:"objectId"},$and:[durableRefundAuthorizationFilter(),{$or:[{nextRefundBatchAt:null},{nextRefundBatchAt:{$lte:now}}]}]},{$set:{nextRefundBatchAt:new Date(now.getTime()+300000)}},{new:true,sort:{nextRefundBatchAt:1,_id:1}}).select("eventId autoRefundsAuthorizedBy");
  if(!config)return "empty";
  const event=await EventDB.findOne({_id:config.eventId,ticketingMode:true}).select("organizationId");
  if(!event?.organizationId)return "unavailable";
  const outcome=await processCancelledEventRefund(String(config.eventId),{organizationId:event.organizationId,userId:config.autoRefundsAuthorizedBy});
  await EventTicketConfigDB.updateOne({_id:config._id},{$set:{nextRefundBatchAt:new Date(Date.now()+(outcome==="confirmed"||outcome==="review"?60000:3600000))}});
  return outcome;
}
