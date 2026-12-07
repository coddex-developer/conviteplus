import { ticketValue } from "@/lib/ticketing/settings";
import {queueOrderNotice} from "./notices";
import { Types } from "mongoose";
import { withDbTransaction } from "@/lib/db-transaction";
import { mercadoPagoRequest } from "@/lib/mercado-pago";
import { createTicketToken, hashTicketToken } from "./token";
import { TicketError } from "./service";
import { marketplaceSettings, sellerCredentials, createTestPreference } from "./marketplace";
import EventDB from "@/models/EventDB";
import GuestAccountDB from "@/models/GuestAccountDB";
import EventTicketDB from "@/models/EventTicketDB";
import EventTicketConfigDB from "@/models/EventTicketConfigDB";
import EventTicketLotDB from "@/models/EventTicketLotDB";
import EventTicketOrderDB from "@/models/EventTicketOrderDB";
import RSVPDB from "@/models/RSVPDB";
import TicketPaymentObservationDB from "@/models/TicketPaymentObservationDB";
import { verifyPayment } from "./payment-verification";
import { lotSequenceAllows } from "./lot-sequence";
import {ticketQuantity,ticketTotal,orderSeatIds} from "./order-seats";
import {ticketIndexV2Ready} from "./index-readiness";
import TicketCouponDB from "@/models/TicketCouponDB";
import {couponCode,discountedUnitPrice} from "./coupon-rules";
import { refundedPaymentState } from "./refund-state";
import { releaseFullyRefundedSeats } from "./refunded-seats";

function id(value: string) { if (!/^[a-f0-9]{24}$/i.test(value)) throw new TicketError("INVALID_ID", 400); return new Types.ObjectId(value); }

export async function startTestOrder(eventId: string, lotId: string, accountId: string, expectedPriceCents: number, quantity=1, rawCoupon?:unknown) {
  const code=rawCoupon?couponCode(rawCoupon):null;
  if(!ticketQuantity(quantity)||ticketTotal(expectedPriceCents,quantity)===null)throw new TicketError("INVALID_QUANTITY",400);
  if (!Number.isSafeInteger(expectedPriceCents) || expectedPriceCents <= 0 || expectedPriceCents > 99999999) throw new TicketError("INVALID_PRICE", 400);
  const settings = (await marketplaceSettings());
  if ((await ticketValue("TICKETING_SALES_PAUSED")) === "true" || !settings || (await ticketValue("TICKETING_FREE_ENABLED")) !== "true") throw new TicketError("MARKETPLACE_DISABLED", 404);
  if(rawCoupon&&(!code||(await ticketValue(settings.mode==="test"?"TICKETING_COUPONS_TEST_ENABLED":"TICKETING_COUPONS_ENABLED"))!=="true"))throw new TicketError("INVALID_COUPON",400);
  const eventKey = id(eventId), lotKey = id(lotId), accountKey = id(accountId);
  const account = await GuestAccountDB.exists({ _id: accountKey, active: { $ne: false }, emailVerified: true });
  if (!account) throw new TicketError("ACCOUNT_NOT_VERIFIED", 403);
  const eventScope = await EventDB.findOne({ _id: eventKey, ticketingMode: true, published: true, archivedAt: null }).select("organizationId billingGrant rsvpDeadline published");
  if (!eventScope?.organizationId || (eventScope.rsvpDeadline && eventScope.rsvpDeadline <= new Date())) throw new TicketError("EVENT_UNAVAILABLE", 404);
  const seller = await sellerCredentials(eventScope.organizationId);
  if (!seller) throw new TicketError("SELLER_NOT_CONNECTED", 409);
  const v2=await ticketIndexV2Ready();
  if(quantity>1&&!v2)throw new TicketError("MULTI_UNAVAILABLE",409);
  const activeOrder={eventId:eventKey,accountId:accountKey,mode:settings.mode,...(v2?{checkoutSlot:{$ne:false}}:{})};
  const prior = await EventTicketOrderDB.findOne(activeOrder).select("+checkoutUrl +couponCode");
  if (prior) {
    if ((prior.couponCode??null)!==code || String(prior.lotId) !== lotId || prior.grossCents !== ticketTotal(expectedPriceCents,quantity) || (prior.quantity??1)!==quantity) throw new TicketError("ORDER_EXISTS", 409);
    if (!prior.financialReview && await EventTicketConfigDB.exists({ eventId: eventKey, enabled: true, registrationClosesAt: { $gt: new Date() } }) && prior.status === "pending" && prior.expiresAt > new Date() && prior.checkoutUrl && prior.collectorId === seller.collectorId) return { orderId: String(prior._id), checkoutUrl: prior.checkoutUrl };
    throw new TicketError("ORDER_EXISTS", 409);
  }
  await Promise.all([EventTicketOrderDB.init(), EventTicketDB.init()]);
  const reserved = await withDbTransaction(async session => {
    const now = new Date();
    const event = await EventDB.findOneAndUpdate({ _id: eventKey, organizationId: eventScope.organizationId, ticketingMode: true, published: true, archivedAt: null }, { $inc: { guestQuotaGuard: 1 } }, { session, new: true });
    if (!event || (event.rsvpDeadline && event.rsvpDeadline <= now) || event.guests?.length || await RSVPDB.exists({ eventId: eventKey }).session(session)) throw new TicketError("EVENT_UNAVAILABLE", 409);
    if (!await GuestAccountDB.exists({ _id: accountKey, active: { $ne: false }, emailVerified: true }).session(session)) throw new TicketError("ACCOUNT_NOT_VERIFIED", 403);
    if (await EventTicketDB.exists({ eventId: eventKey, accountId: accountKey,...(v2?{status:{$ne:"cancelled"}}:{}) }).session(session) || await EventTicketOrderDB.exists(activeOrder).session(session)) throw new TicketError("ORDER_EXISTS", 409);
    const config = await EventTicketConfigDB.findOneAndUpdate({ eventId: eventKey, enabled: true, registrationClosesAt: { $gt: now }, $expr: { $lte: [{ $add:["$allocated",quantity] }, "$capacity"] } }, { $inc: { allocated: quantity } }, { new: true, session });
    if (!config) throw new TicketError("EVENT_FULL", 409);
    if(!await lotSequenceAllows(lotKey,eventKey,event.organizationId,now,session))throw new TicketError("LOT_UNAVAILABLE",409);
    const lot = await EventTicketLotDB.findOneAndUpdate({ _id: lotKey, eventId: eventKey, organizationId: event.organizationId, status: "active", priceCents: { $gt: 0 }, startsAt: { $lte: now }, endsAt: { $gt: now }, $expr: { $lte: [{ $add:[{$ifNull:["$allocated",0]},quantity] }, "$capacity"] } }, { $inc: { allocated: quantity } }, { new: true, session });
    if (!lot) throw new TicketError("LOT_UNAVAILABLE", 409);
    let unitPrice=lot.priceCents,couponId=null;
    if(code){
      const coupon=await TicketCouponDB.findOneAndUpdate({eventId:eventKey,organizationId:event.organizationId,code,active:true,expiresAt:{$gt:now},$expr:{$lt:["$uses","$maxUses"]}},{$inc:{uses:1}},{session,new:true});
      const discounted=coupon?discountedUnitPrice(lot.priceCents,coupon.bps):null;
      if(!coupon||discounted===null)throw new TicketError("INVALID_COUPON",409);
      unitPrice=discounted;couponId=coupon._id;
    }
    if (unitPrice !== expectedPriceCents) throw new TicketError("PRICE_CHANGED", 409);
    const expiresAt = new Date(Math.min(now.getTime() + 30 * 60_000, lot.endsAt.getTime(), config.registrationClosesAt.getTime(), event.rsvpDeadline?.getTime() ?? Infinity));
    if (expiresAt.getTime() - now.getTime() < 120_000) throw new TicketError("REGISTRATION_CLOSED", 409);
    const orderId = new Types.ObjectId();
    const ticketIds=Array.from({length:quantity},()=>new Types.ObjectId());
    await EventTicketDB.insertMany(ticketIds.map((_id,i)=>({_id,eventId:eventKey,accountId:accountKey,lotId:lotKey,orderId,seatNumber:i+1,status:"reserved",tokenHash:hashTicketToken(createTicketToken())})),{session,ordered:true});
    const grossCents=ticketTotal(unitPrice,quantity);if(grossCents===null)throw new TicketError("INVALID_PRICE",400);
    const {ticketCommissionRule}=await import("./commission-policy");
    const {calculateTicketCommission}=await import("./commission-rules");
    const rule=await ticketCommissionRule(event.organizationId,settings.feeBps,session);
    const feeCents=calculateTicketCommission([{unitPriceCents:unitPrice,quantity}],rule).feeCents;
    await EventTicketOrderDB.create([{_id:orderId,eventId:eventKey,organizationId:event.organizationId,accountId:accountKey,lotId:lotKey,ticketId:ticketIds[0],ticketIds,quantity,unitPriceCents:unitPrice,listPriceCents:lot.priceCents,couponId,couponCode:code,checkoutSlot:true,mode:settings.mode,collectorId:seller.collectorId,grossCents,feeCents,feeBpsSnapshot:rule.bps,minimumFeeCentsSnapshot:rule.minimumPerPaidTicketCents,expiresAt}],{session});
    await queueOrderNotice("order_created",{_id:orderId,eventId:eventKey,accountId:accountKey,organizationId:event.organizationId},session);
    return {id:String(orderId),name:String(lot.name),grossCents,feeCents,expiresAt,quantity,unitPriceCents:unitPrice};
  });
  // No network call inside a database transaction. Ambiguous failures retain the seat for reconciliation.
  try {
    const preference = await createTestPreference(reserved, seller.accessToken);
    const saved = await EventTicketOrderDB.updateOne({ _id: reserved.id, status: "creating" }, { $set: { ...preference, status: "pending" } });
    if (saved.modifiedCount !== 1) throw new Error("Order state changed");
    return { orderId: reserved.id, checkoutUrl: preference.checkoutUrl };
  } catch {
    await EventTicketOrderDB.updateOne({ _id: reserved.id, status: "creating" }, { $set: { status: "review", financialReview: true, reviewReason: "checkout_uncertain" } });
    throw new TicketError("ORDER_REVIEW", 409);
  }
}

export async function reconcileTestPayment(orderId: string, paymentId: string) {
  const settings=await marketplaceSettings();
  if(!settings||!/^\d{1,30}$/.test(paymentId))return false;
  const order = await EventTicketOrderDB.findOne({ _id: id(orderId), mode: settings.mode });
  if (!order) return false;
  const seller = await sellerCredentials(order.organizationId);
  if (!seller || seller.collectorId !== order.collectorId) return false;
  const response = await mercadoPagoRequest("/v1/payments/" + paymentId, seller.accessToken);
  if (!response.ok) return false;
  const payment = verifyPayment(await response.json(), { orderId: String(order._id), collectorId: order.collectorId, grossCents: order.grossCents, paymentId,mode:settings.mode });
  if (!payment) return false;
  await TicketPaymentObservationDB.init();
  return withDbTransaction(async session => {
    // Same event lock as ticket issue, check-in and cancellation.
    const event = await EventDB.findOneAndUpdate({ _id: order.eventId, organizationId: order.organizationId }, { $inc: { guestQuotaGuard: 1 } }, { session, new: true });
    const current = await EventTicketOrderDB.findOneAndUpdate({ _id: order._id, mode: settings.mode, organizationId: order.organizationId, collectorId: seller.collectorId }, { $inc: { reconciliationVersion: 1 } }, { session, new: true });
    if (!current) return false;
    const old = await TicketPaymentObservationDB.findById(paymentId).session(session);
    if (old && (String(old.orderId) !== String(current._id)||old.mode!==settings.mode)) return false;
    if (old && old.providerUpdatedAt > payment.providerUpdatedAt) return true;
    if (old && old.providerUpdatedAt.getTime() === payment.providerUpdatedAt.getTime() && old.status === payment.status && old.grossCents === payment.grossCents && old.refundedCents === payment.refundedCents && old.issue !== "none") return true;
    const observation = { netCents: payment.netCents, providerFeeCents: payment.providerFeeCents, releaseStatus: payment.releaseStatus, releaseAt: payment.releaseAt, status: payment.status, grossCents: payment.grossCents, refundedCents: payment.refundedCents, providerUpdatedAt: payment.providerUpdatedAt };
    const record = async (issue: string) => {
      await TicketPaymentObservationDB.updateOne({ _id: paymentId, orderId: current._id }, { $set: { ...observation, issue }, $setOnInsert: { organizationId: current.organizationId, mode: settings.mode } }, { session, upsert: true, runValidators: true });
    };
    const update = async (fields: Record<string, unknown>) => {
      await EventTicketOrderDB.updateOne({ _id: current._id }, { $set: { ...fields, lastVerifiedAt: new Date(), nextReconcileAt: new Date(Date.now() + 3600000) } }, { session, runValidators: true });
    };
    const invalidate = async () => {
      await EventTicketDB.updateMany({ _id:{$in:orderSeatIds(current)}, eventId: current.eventId, accountId: current.accountId, lotId: current.lotId, orderId: current._id, status: { $in: ["reserved","issued"] } }, { $set: { status: "cancelled", tokenExpiresAt: null } }, { session });
    };
    const review = async (reason: string, fields: Record<string, unknown> = {}) => {
      await record(reason);
      await update({ financialReview: true, reviewReason: reason, emptySearchVerifiedAt:null, releaseEvidenceKey:null, ...fields });
      await queueOrderNotice("payment_review",current,session,reason+":"+paymentId);
      return true;
    };
    const financial = ["approved","refunded","charged_back","in_mediation"].includes(payment.status) || payment.refundedCents > 0;
    if (!payment.amountMatches) return review("amount_mismatch");
    if (current.paymentId && current.paymentId !== paymentId && financial) return review("additional_payment");
    if (current.reservationReleasedAt && financial && payment.status === "approved") return review("released_reservation_payment", { status: "review", paymentId, checkoutSlot:false });
    if (current.paymentId && current.paymentId !== paymentId) {
      if (financial) return review("additional_payment");
      await record("none"); return true;
    }
    if (!financial) { await record("none"); if (!["rejected","cancelled"].includes(payment.status)) await update({ emptySearchVerifiedAt: null, releaseEvidenceKey:null }); return true; }
    if (["refunded","charged_back","in_mediation"].includes(current.status) && payment.status === "approved") {
      await record("state_conflict"); return true;
    }
    if (payment.status === "refunded" || payment.status === "charged_back" || payment.status === "in_mediation" || payment.refundedCents > 0) {
      await invalidate();
      const {status,fullRefund,issue} = refundedPaymentState(payment.status,payment.refundedCents,current.grossCents);
      const released=fullRefund && Boolean(event) && await releaseFullyRefundedSeats(current,session);
      await record(issue);
      await update({ status, paymentId, refundedCents: payment.refundedCents, releaseStatus: "unknown", netCents: null, providerFeeCents: null,
        ...(fullRefund ? { refundState:"confirmed",refundConfirmedAt:current.refundConfirmedAt??new Date(),
          ...(released?{checkoutSlot:false,reservationReleasedAt:current.reservationReleasedAt??new Date()}:{}),
          ...(["refund_pending","partial_refund"].includes(current.reviewReason??"")?{financialReview:false,reviewReason:null}:{}) } : {}),
        ...(issue === "none" ? {} : { financialReview: true, reviewReason: issue }) });
      await queueOrderNotice(status==="refunded"?"payment_refunded":status==="review"?"payment_review":"payment_disputed",current,session,status+":"+paymentId);
      return true;
    }
    if (payment.status !== "approved") { await record("none"); return true; }
    if (current.status === "approved") { await record(old?.issue ?? "none"); await update({ netCents: payment.netCents, providerFeeCents: payment.providerFeeCents, releaseStatus: payment.releaseStatus, releaseAt: payment.releaseAt }); return true; }
    const config = await EventTicketConfigDB.findOne({eventId:current.eventId}).select("enabled cancelledAt").session(session);
    if (!config?.enabled || config.cancelledAt) return review("unavailable_event", {status:"review",paymentId});
    if (current.financialReview && !["checkout_uncertain","expired_unverified"].includes(current.reviewReason)) return review("state_conflict");
    if (!event || event.archivedAt || !event.ticketingMode) return review("unavailable_event", { status: "review", paymentId });
    // Approval after the reservation deadline is not silently accepted or discarded.
    const approvedAt = payment.approvedAt;
    if (!approvedAt || approvedAt > current.expiresAt) return review("late_approval", { status: "review", paymentId });
    const ids=orderSeatIds(current);
    const ticketFilter={_id:{$in:ids},eventId:current.eventId,accountId:current.accountId,lotId:current.lotId,orderId:current._id,status:"reserved"};
    if(await EventTicketDB.countDocuments(ticketFilter).session(session)!==ids.length)return review("missing_reservation",{status:"review",paymentId});
    const ticket=await EventTicketDB.updateMany(ticketFilter,{$set:{status:"issued"}},{session});
    if(ticket.modifiedCount!==ids.length)throw new Error("Order seats changed");
    await record("none");
    await queueOrderNotice("payment_approved",current,session,paymentId);
    await update({ status: "approved", paymentId, approvedAt, financialReview: false, reviewReason: null, netCents: payment.netCents, providerFeeCents: payment.providerFeeCents, releaseStatus: payment.releaseStatus, releaseAt: payment.releaseAt });
    return true;
  });
}
