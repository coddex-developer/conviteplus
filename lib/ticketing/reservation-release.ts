import {queueTicketNotice,queueOrderNotice} from "./notices";
import { withDbTransaction } from "@/lib/db-transaction";
import EventDB from "@/models/EventDB";
import EventTicketOrderDB from "@/models/EventTicketOrderDB";
import EventTicketDB from "@/models/EventTicketDB";
import EventTicketLotDB from "@/models/EventTicketLotDB";
import EventTicketConfigDB from "@/models/EventTicketConfigDB";
import TicketPaymentObservationDB from "@/models/TicketPaymentObservationDB";
import { marketplaceSettings } from "./marketplace";
import {orderSeatIds} from "./order-seats";
import TicketCouponDB from "@/models/TicketCouponDB";

export const EMPTY_SEARCH_GAP_MS = 15 * 60_000;
// Called only after an authenticated, complete empty search and verified expired preference.
// A later payment is quarantined by reconciliation, never admitted against a released seat.
export async function releaseVerifiedEmptyReservation(id: string) {
  if (!marketplaceSettings() || process.env.TICKETING_RELEASE_TEST_ENABLED !== "true") return false;
  return withDbTransaction(async session => {
    const now = new Date();
    const order = await EventTicketOrderDB.findOne({ _id:id,mode:"test",status:{$in:["pending","review"]},paymentId:null,reservationReleasedAt:null,preferenceId:{$type:"string"},expiresAt:{$lte:new Date(now.getTime()-86400000)},reviewReason:{$in:[null,"expired_unverified"]} }).session(session);
    if (!order) return false;
    const event = await EventDB.updateOne({_id:order.eventId,organizationId:order.organizationId},{$inc:{guestQuotaGuard:1}},{session});
    if (event.matchedCount!==1 || await TicketPaymentObservationDB.exists({orderId:order._id}).session(session)) return false;
    if (!order.emptySearchVerifiedAt) {
      await EventTicketOrderDB.updateOne({_id:order._id,emptySearchVerifiedAt:null},{$set:{emptySearchVerifiedAt:now}},{session});
      return false;
    }
    if (now.getTime()-order.emptySearchVerifiedAt.getTime()<EMPTY_SEARCH_GAP_MS) return false;
    const ids=orderSeatIds(order),filter={_id:{$in:ids},eventId:order.eventId,accountId:order.accountId,orderId:order._id,lotId:order.lotId,status:"reserved"};
    if(await EventTicketDB.countDocuments(filter).session(session)!==ids.length)return false;
    const ticket=await EventTicketDB.updateMany(filter,{$set:{status:"cancelled",tokenExpiresAt:null}},{session});
    if(ticket.modifiedCount!==ids.length)throw new Error("Reservation seats changed");
    const config = await EventTicketConfigDB.updateOne({eventId:order.eventId,allocated:{$gte:ids.length}},{$inc:{allocated:-ids.length}},{session});
    const lot = await EventTicketLotDB.updateOne({_id:order.lotId,eventId:order.eventId,organizationId:order.organizationId,allocated:{$gte:ids.length}},{$inc:{allocated:-ids.length}},{session});
    if (config.modifiedCount!==1 || lot.modifiedCount!==1) throw new Error("Reservation accounting conflict");
    if(order.couponId){const coupon=await TicketCouponDB.updateOne({_id:order.couponId,eventId:order.eventId,organizationId:order.organizationId,uses:{$gt:0}},{$inc:{uses:-1}},{session});if(coupon.modifiedCount!==1)throw new Error("Coupon accounting conflict");}
    const saved = await EventTicketOrderDB.updateOne({_id:order._id,reservationReleasedAt:null,paymentId:null},{$set:{status:"expired",checkoutSlot:false,reservationReleasedAt:now,financialReview:false,reviewReason:null,nextReconcileAt:new Date(now.getTime()+3600000)}},{session});
    if (saved.modifiedCount!==1) throw new Error("Reservation state conflict");
    await queueOrderNotice("reservation_expired",order,session);
    return true;
  });
}
