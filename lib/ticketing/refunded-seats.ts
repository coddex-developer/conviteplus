import type { ClientSession } from "mongoose";
import EventTicketDB from "@/models/EventTicketDB";
import EventTicketConfigDB from "@/models/EventTicketConfigDB";
import EventTicketLotDB from "@/models/EventTicketLotDB";
import TicketCouponDB from "@/models/TicketCouponDB";
import { orderSeatIds } from "./order-seats";
type RefundOrder = Parameters<typeof orderSeatIds>[0] & {_id:unknown;eventId:unknown;organizationId:unknown;accountId:unknown;lotId:unknown;couponId?:unknown;reservationReleasedAt?:Date|null;financialReview?:boolean;reviewReason?:string|null};
/** Called inside the same event-locked transaction as confirmed provider reconciliation.
 * A used seat, previous release or unrelated financial discrepancy must not return inventory. */
export async function releaseFullyRefundedSeats(order:RefundOrder, session:ClientSession) {
  if (order.reservationReleasedAt) return true;
  if (order.financialReview && !["refund_pending","partial_refund"].includes(order.reviewReason??"")) return false;
  const ids=orderSeatIds(order);
  const filter={_id:{$in:ids},eventId:order.eventId,accountId:order.accountId,orderId:order._id,lotId:order.lotId,status:"cancelled",checkedInAt:null};
  if (await EventTicketDB.countDocuments(filter).session(session)!==ids.length) return false;
  const config=await EventTicketConfigDB.updateOne({eventId:order.eventId,allocated:{$gte:ids.length}},{$inc:{allocated:-ids.length}},{session});
  const lot=await EventTicketLotDB.updateOne({_id:order.lotId,eventId:order.eventId,organizationId:order.organizationId,allocated:{$gte:ids.length}},{$inc:{allocated:-ids.length}},{session});
  if(config.modifiedCount!==1||lot.modifiedCount!==1)throw new Error("Refund capacity conflict");
  if(order.couponId){
    const coupon=await TicketCouponDB.updateOne({_id:order.couponId,eventId:order.eventId,organizationId:order.organizationId,uses:{$gt:0}},{$inc:{uses:-1}},{session});
    if(coupon.modifiedCount!==1)throw new Error("Refund coupon conflict");
  }
  return true;
}
