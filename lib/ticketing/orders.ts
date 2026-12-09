import { lockGuestForWrite } from "@/lib/privacy/guard";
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
import {orderSeatIds,orderSeatSelector} from "./order-seats";
import {parseCartLines} from "./cart-rules";
import {ticketIndexV2Ready} from "./index-readiness";
import TicketCouponDB from "@/models/TicketCouponDB";
import {couponCode,discountedUnitPrice} from "./coupon-rules";
import { refundedPaymentState } from "./refund-state";
import { releaseFullyRefundedSeats } from "./refunded-seats";

function id(value: string) { if (!/^[a-f0-9]{24}$/i.test(value)) throw new TicketError("INVALID_ID", 400); return new Types.ObjectId(value); }

export async function startTestOrder(eventId:string,lotId:string,accountId:string,expectedPriceCents:number,quantity=1,rawCoupon?:unknown){
 return startTicketOrder(eventId,accountId,[{lotId,quantity,expectedPriceCents}],rawCoupon);
}
export async function startTicketOrder(eventId:string,accountId:string,rawLines:unknown,rawCoupon?:unknown,waitlistOfferId?:string){
 const lines=parseCartLines(rawLines);if(!lines||!lines.some(line=>line.expectedPriceCents>0))throw new TicketError("INVALID_CART",400);
 if(waitlistOfferId&&(!/^[a-f0-9]{24}$/i.test(waitlistOfferId)||lines.length!==1||lines[0].quantity!==1))throw new TicketError("INVALID_CART",400);
 if(waitlistOfferId)waitlistOfferId=waitlistOfferId.toLowerCase();
 const {getPurchaseWaitlistOffer,waitlistOfferError,hasWaitlistPriority,hasWaitlistTicket,consumeWaitlistOffer}=await import("./waitlist");
 const quantity=lines.reduce((sum,line)=>sum+line.quantity,0),gross=lines.reduce((sum,line)=>sum+line.quantity*line.expectedPriceCents,0);
 const code=rawCoupon?couponCode(rawCoupon):null,settings=await marketplaceSettings();
 if(!settings||(await ticketValue("TICKETING_SALES_PAUSED"))==="true")throw new TicketError("MARKETPLACE_DISABLED",404);
 if(rawCoupon&&(!code||(await ticketValue(settings.mode==="test"?"TICKETING_COUPONS_TEST_ENABLED":"TICKETING_COUPONS_ENABLED"))!=="true"))throw new TicketError("INVALID_COUPON",400);
 const eventKey=id(eventId),accountKey=id(accountId);
 if(!await GuestAccountDB.exists({_id:accountKey,active:{$ne:false},emailVerified:true}))throw new TicketError("ACCOUNT_NOT_VERIFIED",403);
 const eventScope=await EventDB.findOne({_id:eventKey,ticketingMode:true,published:true,archivedAt:null}).select("organizationId rsvpDeadline");
 if(!eventScope?.organizationId||(eventScope.rsvpDeadline&&eventScope.rsvpDeadline<=new Date()))throw new TicketError("EVENT_UNAVAILABLE",404);
 const seller=await sellerCredentials(eventScope.organizationId,settings.mode);if(!seller)throw new TicketError("SELLER_NOT_CONNECTED",409);
 const v2=await ticketIndexV2Ready();if(quantity>1&&!v2)throw new TicketError("MULTI_UNAVAILABLE",409);
 await Promise.all([EventTicketOrderDB.init(),EventTicketDB.init()]);
 const reserved=await withDbTransaction(async session=>{
  const now=new Date();
  const event=await EventDB.findOneAndUpdate({_id:eventKey,organizationId:eventScope.organizationId,ticketingMode:true,published:true,archivedAt:null},{$inc:{guestQuotaGuard:1}},{session,new:true});
  if(!event||(event.rsvpDeadline&&event.rsvpDeadline<=now)||event.guests?.length||await RSVPDB.exists({eventId:eventKey}).session(session))throw new TicketError("EVENT_UNAVAILABLE",409);
  if(!await lockGuestForWrite(accountKey, session))throw new TicketError("ACCOUNT_NOT_VERIFIED",403);
  const config=await EventTicketConfigDB.findOne({eventId:eventKey,enabled:true,cancelledAt:null,publicationPausedAt:null,registrationClosesAt:{$gt:now}}).session(session);
  if(!config)throw new TicketError("EVENT_UNAVAILABLE",409);
  if(v2)await EventTicketOrderDB.updateMany({eventId:eventKey,accountId:accountKey,mode:settings.mode,status:"approved",financialReview:{$ne:true},checkoutSlot:true},{$set:{checkoutSlot:false}},{session});
  const activeOrder={eventId:eventKey,accountId:accountKey,mode:settings.mode,...(v2?{checkoutSlot:{$ne:false}}:{})};
  const prior=await EventTicketOrderDB.findOne(activeOrder).select("+checkoutUrl +couponCode").session(session);
  if(prior){
   const priorLines=prior.lineItems?.length?prior.lineItems.map((line:{lotId:unknown;quantity:number;unitPriceCents:number})=>({lotId:String(line.lotId),quantity:line.quantity,expectedPriceCents:line.unitPriceCents})): [{lotId:String(prior.lotId),quantity:prior.quantity??1,expectedPriceCents:prior.unitPriceCents??prior.grossCents}];
   if(!prior.financialReview&&prior.status==="pending"&&prior.expiresAt>now&&prior.checkoutUrl&&prior.collectorId===seller.collectorId&&(prior.couponCode??null)===code&&String(prior.waitlistOfferId??"")===String(waitlistOfferId??"")&&prior.grossCents===gross&&JSON.stringify(parseCartLines(priorLines))===JSON.stringify(lines))return {existing:true as const,id:String(prior._id),checkoutUrl:String(prior.checkoutUrl),expiresAt:prior.expiresAt};
   throw new TicketError("ORDER_EXISTS",409);
  }
  const offer=waitlistOfferId?await getPurchaseWaitlistOffer(eventKey,accountKey,waitlistOfferId,session):null;
  if(waitlistOfferId){
   const error=waitlistOfferError(offer,id(lines[0].lotId),now);
   if(error||!config.waitlistEnabled||offer!.offerMode!==settings.mode)throw new TicketError(error??"WAITLIST_OFFER_UNAVAILABLE",409);
   if(await hasWaitlistTicket(eventKey,accountKey,session))throw new TicketError("WAITLIST_OFFER_UNAVAILABLE",409);
   if(config.allocated<1)throw new TicketError("WAITLIST_OFFER_UNAVAILABLE",409);
  }else if(await hasWaitlistPriority(eventKey,config.waitlistEnabled===true,session))throw new TicketError("WAITLIST_PRIORITY",409);
  const held=await EventTicketDB.countDocuments({eventId:eventKey,accountId:accountKey,status:{$ne:"cancelled"}}).session(session);
  if((!v2&&held>0)||held+quantity>(config.maxPerBuyer??10))throw new TicketError("BUYER_LIMIT",409);
  const freeLots=await EventTicketLotDB.find({eventId:eventKey,organizationId:event.organizationId,priceCents:0}).select("_id").session(session).lean<{_id:Types.ObjectId}[]>();
  const freeIds=new Set(freeLots.map(lot=>String(lot._id))),freeQty=lines.reduce((sum,line)=>sum+(freeIds.has(line.lotId)?line.quantity:0),0);
  if(freeQty>1||(freeQty>0&&((await ticketValue("TICKETING_FREE_ENABLED"))!=="true"||await EventTicketDB.exists({eventId:eventKey,accountId:accountKey,lotId:{$in:freeLots.map(lot=>lot._id)},status:{$ne:"cancelled"}}).session(session))))throw new TicketError("FREE_LIMIT",409);
  // The offer owns its seat already; opening a predecessor again does not undo that reservation.
  for(const line of lines){if(!offer&&!await lotSequenceAllows(id(line.lotId),eventKey,event.organizationId,now,session))throw new TicketError("LOT_UNAVAILABLE",409);}
  let couponId=null,couponBps:number|null=null;
  if(code){const coupon=await TicketCouponDB.findOneAndUpdate({eventId:eventKey,organizationId:event.organizationId,code,active:true,expiresAt:{$gt:now},$expr:{$lt:["$uses","$maxUses"]}},{$inc:{uses:1}},{session,new:true});if(!coupon)throw new TicketError("INVALID_COUPON",409);couponId=coupon._id;couponBps=coupon.bps;}
  if(!offer){const capacity=await EventTicketConfigDB.updateOne({_id:config._id,enabled:true,cancelledAt:null,$expr:{$lte:[{$add:["$allocated",quantity]},"$capacity"]}},{$inc:{allocated:quantity}},{session});if(capacity.modifiedCount!==1)throw new TicketError("EVENT_FULL",409);}
  const orderId=new Types.ObjectId(),ticketIds:Types.ObjectId[]=[],stored:{lotId:Types.ObjectId;ticketIds:Types.ObjectId[];quantity:number;unitPriceCents:number;listPriceCents:number;name:string}[]=[];
  let expires= Math.min(now.getTime()+30*60000,config.registrationClosesAt.getTime(),event.rsvpDeadline?.getTime()??Infinity);
  for(const line of lines){
   const lotKey=id(line.lotId);
   const lotScope={_id:lotKey,eventId:eventKey,organizationId:event.organizationId,status:"active",startsAt:{$lte:now},endsAt:{$gt:now}};
   const lot=offer?await EventTicketLotDB.findOne({...lotScope,allocated:{$gte:1}}).session(session):await EventTicketLotDB.findOneAndUpdate({...lotScope,$expr:{$lte:[{$add:[{$ifNull:["$allocated",0]},line.quantity]},"$capacity"]}},{$inc:{allocated:line.quantity}},{new:true,session});
   if(!lot)throw new TicketError("LOT_UNAVAILABLE",409);
   if(offer&&lot.priceCents!==offer.offerPriceCents)throw new TicketError("WAITLIST_OFFER_CHANGED",409);
   const heldInLot=await EventTicketDB.countDocuments({eventId:eventKey,accountId:accountKey,lotId:lotKey,status:{$ne:"cancelled"}}).session(session);
   if(heldInLot+line.quantity>(lot.maxPerBuyer??10))throw new TicketError("BUYER_LIMIT",409);
   const unit=lot.priceCents>0&&couponBps!==null?discountedUnitPrice(lot.priceCents,couponBps):lot.priceCents;
   if(unit===null||unit!==line.expectedPriceCents)throw new TicketError("PRICE_CHANGED",409);
   const seats=Array.from({length:line.quantity},()=>new Types.ObjectId()),offset=ticketIds.length;ticketIds.push(...seats);
   await EventTicketDB.insertMany(seats.map((_id,i)=>({_id,eventId:eventKey,accountId:accountKey,lotId:lotKey,orderId,seatNumber:offset+i+1,status:"reserved",tokenHash:hashTicketToken(createTicketToken())})),{session,ordered:true});
   stored.push({lotId:lotKey,ticketIds:seats,quantity:line.quantity,unitPriceCents:unit,listPriceCents:lot.priceCents,name:String(lot.name)});
   expires=Math.min(expires,lot.endsAt.getTime());
  }
  const expiresAt=new Date(expires);if(expires-now.getTime()<120000)throw new TicketError("REGISTRATION_CLOSED",409);
  const {ticketCommissionRule}=await import("./commission-policy"),{calculateTicketCommission}=await import("./commission-rules");
  const rule=await ticketCommissionRule(event.organizationId,settings.feeBps,session),calculated=calculateTicketCommission(stored,rule);
  if(calculated.grossCents!==gross)throw new TicketError("PRICE_CHANGED",409);
  await EventTicketOrderDB.create([{_id:orderId,eventId:eventKey,organizationId:event.organizationId,accountId:accountKey,waitlistOfferId:offer?.offerId??null,lotId:stored[0].lotId,ticketId:ticketIds[0],ticketIds,quantity,lineItems:stored,couponId,couponCode:code,checkoutSlot:true,mode:settings.mode,collectorId:seller.collectorId,grossCents:gross,feeCents:calculated.feeCents,feeBpsSnapshot:rule.bps,minimumFeeCentsSnapshot:rule.minimumPerPaidTicketCents,expiresAt}],{session});
  if(offer&&!await consumeWaitlistOffer(offer,{orderId,ticketId:ticketIds[0]},session))throw new TicketError("WAITLIST_OFFER_EXPIRED",409);
  await queueOrderNotice("order_created",{_id:orderId,eventId:eventKey,accountId:accountKey,organizationId:event.organizationId},session);
  return {existing:false as const,id:String(orderId),name:String(stored[0].name),grossCents:gross,feeCents:calculated.feeCents,expiresAt,quantity,items:stored.filter(line=>line.unitPriceCents>0).map(line=>({id:String(line.lotId),name:line.name,quantity:line.quantity,unitPriceCents:line.unitPriceCents}))};
 });
 if(reserved.existing)return {orderId:reserved.id,checkoutUrl:reserved.checkoutUrl,expiresAt:reserved.expiresAt.toISOString()};
 try{const preference=await createTestPreference(reserved,seller.accessToken);const saved=await EventTicketOrderDB.updateOne({_id:reserved.id,mode:settings.mode,status:"creating"},{$set:{...preference,status:"pending"}});if(saved.modifiedCount!==1)throw Error("Order state changed");return {orderId:reserved.id,checkoutUrl:preference.checkoutUrl,expiresAt:reserved.expiresAt.toISOString()};}
 catch{await EventTicketOrderDB.updateOne({_id:reserved.id,mode:settings.mode,status:"creating"},{$set:{status:"review",financialReview:true,reviewReason:"checkout_uncertain"}});throw new TicketError("ORDER_REVIEW",409);}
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
      await EventTicketDB.updateMany({ ...orderSeatSelector(current), eventId: current.eventId, accountId: current.accountId, orderId: current._id, status: { $in: ["reserved","issued"] } }, { $set: { status: "cancelled", tokenExpiresAt: null } }, { session });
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
    if (!financial) {
      await record("none");
      const refused=["rejected","cancelled"].includes(payment.status);
      if (!refused) await update({ emptySearchVerifiedAt:null,releaseEvidenceKey:null });
      if (!current.reservationReleasedAt && ["creating","pending","review"].includes(current.status) && ["pending","in_process","authorized","rejected","cancelled"].includes(payment.status)) {
        await queueOrderNotice(refused?"payment_refused":"payment_pending",current,session,paymentId);
      }
      return true;
    }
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
    const ticketFilter={...orderSeatSelector(current),eventId:current.eventId,accountId:current.accountId,orderId:current._id,status:"reserved"};
    if(await EventTicketDB.countDocuments(ticketFilter).session(session)!==ids.length)return review("missing_reservation",{status:"review",paymentId});
    const ticket=await EventTicketDB.updateMany(ticketFilter,{$set:{status:"issued"}},{session});
    if(ticket.modifiedCount!==ids.length)throw new Error("Order seats changed");
    await record("none");
    await queueOrderNotice("payment_approved",current,session,paymentId);
    await update({ status: "approved", checkoutSlot:false, paymentId, approvedAt, financialReview: false, reviewReason: null, netCents: payment.netCents, providerFeeCents: payment.providerFeeCents, releaseStatus: payment.releaseStatus, releaseAt: payment.releaseAt });
    return true;
  });
}
