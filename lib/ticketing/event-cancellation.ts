import {queueTicketNotice,queueOrderNotice} from "./notices";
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
export async function cancelTicketEvent(id: string, scope: Scope, reason: string) {
  return withDbTransaction(async session => {
    if (!await OrganizationMemberDB.exists({organizationId:scope.organizationId,userId:scope.userId,role:"owner",active:true}).session(session)) return false;
    const event = await EventDB.findOneAndUpdate({_id:id,organizationId:scope.organizationId,ticketingMode:true,archivedAt:null},{$inc:{guestQuotaGuard:1}},{new:true,session});
    if (!event) return false;
    const config = await EventTicketConfigDB.findOne({eventId:event._id}).session(session);
    if (!config) return false;
    if (config.cancelledAt) return true;
    const now = new Date();
    await EventTicketConfigDB.updateOne({_id:config._id,cancelledAt:null},{$set:{enabled:false,cancelledAt:now,cancelledBy:scope.userId,cancellationReason:reason}},{session});
    await EventTicketLotDB.updateMany({eventId:event._id,organizationId:scope.organizationId},{$set:{status:"closed"}},{session});
    await EventTicketDB.updateMany({eventId:event._id,orderId:null,status:"issued"},{$set:{status:"cancelled",tokenExpiresAt:null}},{session});
    await EventTicketOrderDB.updateMany({eventId:event._id,organizationId:scope.organizationId,mode:"test",status:"approved",financialReview:{$ne:true},refundState:{$in:[null,"none","requested"]}},{$set:{refundState:"requested",refundRequestedAt:now,refundReason:"Evento cancelado",nextReconcileAt:now}},{session});
    await EventTicketOrderDB.updateMany({eventId:event._id,organizationId:scope.organizationId,mode:"test",status:{$in:["creating","pending","review"]}},{$set:{financialReview:true,reviewReason:"cancelled_event_payment_review",nextReconcileAt:now}},{session});
    await queueTicketNotice("event_cancelled",event._id,"organization",scope.organizationId,String(event._id),session);
    await recordAudit({actorId:scope.userId,role:"organizer",organizationId:scope.organizationId,resourceId:event._id,action:"ticket.event.cancel",reason},session);
    return true;
  });
}
export async function processCancelledEventRefund(id:string,scope:Scope) {
  if (!marketplaceSettings() || process.env.TICKETING_REFUNDS_TEST_ENABLED!=="true" || !await isSellerOwner(scope)) return "unavailable";
  if (!await EventDB.exists({_id:id,organizationId:scope.organizationId,ticketingMode:true})) return "not_found";
  if (!await EventTicketConfigDB.exists({eventId:id,cancelledAt:{$type:"date"}})) return "conflict";
  const order = await EventTicketOrderDB.findOne({eventId:id,organizationId:scope.organizationId,mode:"test",status:"approved",financialReview:{$ne:true},refundState:"requested"}).sort({refundRequestedAt:1,_id:1}).select("_id");
  if (!order) return "empty";
  return approveRefund(String(order._id),scope);
}
