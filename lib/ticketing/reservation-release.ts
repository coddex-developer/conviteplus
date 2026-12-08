import { ticketValue } from "@/lib/ticketing/settings";
import {queueOrderNotice} from "./notices";
import { withDbTransaction } from "@/lib/db-transaction";
import EventDB from "@/models/EventDB";
import EventTicketOrderDB from "@/models/EventTicketOrderDB";
import EventTicketDB from "@/models/EventTicketDB";
import EventTicketLotDB from "@/models/EventTicketLotDB";
import EventTicketConfigDB from "@/models/EventTicketConfigDB";
import TicketPaymentObservationDB from "@/models/TicketPaymentObservationDB";
import { marketplaceSettings } from "./marketplace";
import {orderSeatIds,orderSeatGroups,orderSeatSelector} from "./order-seats";
import TicketCouponDB from "@/models/TicketCouponDB";
import { RELEASE_CONFIRMATION_MS, RELEASE_WAIT_MS, terminalReservationEvidence } from "./reservation-evidence";

// Called only after an authenticated complete search and verified expired preference.
// A later payment is quarantined by reconciliation, never admitted against a released seat.
export async function releaseVerifiedTerminalReservation(id: string, paymentIds: string[]) {
  const settings=await marketplaceSettings();
  if(!settings||(await ticketValue(settings.mode==="test"?"TICKETING_RELEASE_TEST_ENABLED":"TICKETING_RELEASE_ENABLED"))!=="true")return false;
  return withDbTransaction(async session => {
    const now = new Date();
    const order = await EventTicketOrderDB.findOne({ _id:id,mode:settings.mode,status:{$in:["pending","review"]},paymentId:null,reservationReleasedAt:null,preferenceId:{$type:"string"},expiresAt:{$lte:new Date(now.getTime()-RELEASE_WAIT_MS)},reviewReason:{$in:[null,"expired_unverified","cancelled_event_payment_review"]} }).session(session);
    if (!order) return false;
    const event = await EventDB.updateOne({_id:order.eventId,organizationId:order.organizationId},{$inc:{guestQuotaGuard:1}},{session});
    if (event.matchedCount!==1) return false;
    const observations = await TicketPaymentObservationDB.find({orderId:order._id,mode:settings.mode}).select("_id status issue grossCents refundedCents").limit(4).session(session).lean();
    const evidence = terminalReservationEvidence(paymentIds, observations, order.grossCents);
    if (!evidence) {
      await EventTicketOrderDB.updateOne({_id:order._id},{$set:{emptySearchVerifiedAt:null,releaseEvidenceKey:null}},{session});
      return false;
    }
    if (!order.emptySearchVerifiedAt || order.releaseEvidenceKey !== evidence) {
      await EventTicketOrderDB.updateOne({_id:order._id},{$set:{emptySearchVerifiedAt:now,releaseEvidenceKey:evidence}},{session});
      return false;
    }
    if (now.getTime()-order.emptySearchVerifiedAt.getTime()<RELEASE_CONFIRMATION_MS) return false;
    const ids=orderSeatIds(order),filter={...orderSeatSelector(order),eventId:order.eventId,accountId:order.accountId,orderId:order._id,status:"reserved"};
    if(await EventTicketDB.countDocuments(filter).session(session)!==ids.length)return false;
    const ticket=await EventTicketDB.updateMany(filter,{$set:{status:"cancelled",tokenExpiresAt:null}},{session});
    if(ticket.modifiedCount!==ids.length)throw new Error("Reservation seats changed");
    const config = await EventTicketConfigDB.updateOne({eventId:order.eventId,allocated:{$gte:ids.length}},{$inc:{allocated:-ids.length}},{session});
    if(config.modifiedCount!==1)throw Error("Reservation accounting conflict");
    for(const group of orderSeatGroups(order)){const lot=await EventTicketLotDB.updateOne({_id:group.lotId,eventId:order.eventId,organizationId:order.organizationId,allocated:{$gte:group.quantity}},{$inc:{allocated:-group.quantity}},{session});if(lot.modifiedCount!==1)throw Error("Reservation lot capacity conflict");}
    if(order.couponId){const coupon=await TicketCouponDB.updateOne({_id:order.couponId,eventId:order.eventId,organizationId:order.organizationId,uses:{$gt:0}},{$inc:{uses:-1}},{session});if(coupon.modifiedCount!==1)throw new Error("Coupon accounting conflict");}
    const saved = await EventTicketOrderDB.updateOne({_id:order._id,reservationReleasedAt:null,paymentId:null},{$set:{status:"expired",checkoutSlot:false,reservationReleasedAt:now,financialReview:false,reviewReason:null,nextReconcileAt:new Date(now.getTime()+3600000)}},{session});
    if (saved.modifiedCount!==1) throw new Error("Reservation state conflict");
    await queueOrderNotice("reservation_expired",order,session);
    return true;
  });
}
