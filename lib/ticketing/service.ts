import { lockGuestForWrite } from "@/lib/privacy/guard";
import { ticketValue } from "@/lib/ticketing/settings";
import {queueTicketNotice} from "./notices";
import { Types } from "mongoose";
import { withDbTransaction } from "@/lib/db-transaction";
import EventDB from "@/models/EventDB";
import EventTicketDB from "@/models/EventTicketDB";
import EventTicketConfigDB from "@/models/EventTicketConfigDB";
import EventTicketLotDB from "@/models/EventTicketLotDB";
import RSVPDB from "@/models/RSVPDB";
import EventTicketOrderDB from "@/models/EventTicketOrderDB";
import { recordAudit } from "@/lib/audit";
import { mayCheckIn } from "./gate-permission";
import { lotSequenceAllows } from "./lot-sequence";
import {holderFilter,currentHolder} from "./holder";
import {ticketMarketplaceMode} from "./marketplace-mode";
import { TICKET_TOKEN_TTL_MS } from "./token-format";
import { createTicketToken, hashTicketToken, isTicketToken } from "./token";
import { gateAdmission, type GateAdmission } from "./gate-result";

export class TicketError extends Error {
  constructor(public code: string, public status: number, public admission?: GateAdmission) { super(code); }
}

function objectId(value: string) {
  if (!/^[a-f0-9]{24}$/i.test(value)) throw new TicketError("INVALID_ID", 400);
  return new Types.ObjectId(value);
}

// One free ticket per verified account. An optional waitlist offer already owns its seat.
export async function issueFreeTicket(eventId: string, accountId: string, lotId: string, waitlistOfferId?: string) {
  if ((await ticketValue("TICKETING_FREE_ENABLED")) !== "true") throw new TicketError("REGISTRATION_UNAVAILABLE", 404);
  const lotKey = objectId(lotId);
  const eventKey = objectId(eventId);
  const accountKey = objectId(accountId);
  const { getPurchaseWaitlistOffer, waitlistOfferError, hasWaitlistPriority, hasWaitlistTicket, consumeWaitlistOffer } = await import("./waitlist");
  return withDbTransaction(async session => {
    const account = await lockGuestForWrite(accountKey, session);
    if (!account) throw new TicketError("ACCOUNT_NOT_VERIFIED", 403);
    const event = await EventDB.findOneAndUpdate(
      { _id: eventKey, published: true, archivedAt: null, ticketingMode: true },
      { $inc: { guestQuotaGuard: 1 } }, { session, new: true }
    );
    if (!event) throw new TicketError("EVENT_UNAVAILABLE", 404);
    const now = new Date();
    if (event.rsvpDeadline && event.rsvpDeadline <= now) throw new TicketError("REGISTRATION_CLOSED", 410);
    if(await EventTicketDB.exists({eventId:eventKey,accountId:accountKey,orderId:{$ne:null},status:{$ne:"cancelled"}}).session(session))throw new TicketError("TICKET_ALREADY_EXISTS",409);
    if(await EventTicketOrderDB.exists({eventId:eventKey,accountId:accountKey,checkoutSlot:{$ne:false}}).session(session))throw new TicketError("TICKET_ALREADY_EXISTS",409);
    const existing = await EventTicketDB.findOne({ eventId: eventKey, accountId: accountKey,orderId:null }).session(session);
    const offer = waitlistOfferId ? await getPurchaseWaitlistOffer(eventKey, accountKey, waitlistOfferId, session) : null;
    if (waitlistOfferId && offer?.status === "accepted" && existing?.status === "issued" && String(offer.offerTicketId) === String(existing._id) && String(offer.offerLotId) === String(lotKey) && String(currentHolder(existing)) === String(accountKey)) {
      const token = createTicketToken(), tokenExpiresAt = new Date(Date.now() + TICKET_TOKEN_TTL_MS);
      await EventTicketDB.updateOne({ _id: existing._id, status: "issued" }, { $set: { tokenHash: hashTicketToken(token), tokenExpiresAt } }, { session });
      return { id: String(existing._id), token, tokenExpiresAt, replayed: true };
    }
    if (existing && (existing.status !== "cancelled" || existing.orderId)) throw new TicketError("TICKET_ALREADY_EXISTS", 409);
    const config = await EventTicketConfigDB.findOne({ eventId: eventKey, enabled: true, cancelledAt: null, publicationPausedAt: null, registrationClosesAt: { $gt: now } }).session(session);
    if (!config) throw new TicketError("REGISTRATION_UNAVAILABLE", 409);
    if (waitlistOfferId) {
      const error = waitlistOfferError(offer, lotKey, now);
      if (error || !config.waitlistEnabled) throw new TicketError(error ?? "WAITLIST_OFFER_UNAVAILABLE", 409);
      if (await hasWaitlistTicket(eventKey, accountKey, session)) throw new TicketError("WAITLIST_OFFER_UNAVAILABLE", 409);
      if (offer!.offerPriceCents !== 0 || config.allocated < 1) throw new TicketError("WAITLIST_OFFER_CHANGED", 409);
    } else {
      if (await hasWaitlistPriority(eventKey, config.waitlistEnabled === true, session)) throw new TicketError("WAITLIST_PRIORITY", 409);
      const capacity = await EventTicketConfigDB.updateOne({ _id: config._id, $expr: { $lt: ["$allocated", "$capacity"] } }, { $inc: { allocated: 1 } }, { session });
      if (capacity.modifiedCount !== 1) throw new TicketError("REGISTRATION_UNAVAILABLE", 409);
    }
    if (event.guests?.length || await RSVPDB.exists({ eventId: eventKey }).session(session)) throw new TicketError("RSVP_CONFLICT", 409);
    // A live offer already reserved this lot while its sequence was open. A
    // predecessor cancellation cannot revoke that promise; current lot gates remain below.
    if(!offer&&!await lotSequenceAllows(lotKey,eventKey,event.organizationId,now,session))throw new TicketError("LOT_UNAVAILABLE",409);
    const lotScope = { _id: lotKey, eventId: eventKey, organizationId: event.organizationId, status: "active", priceCents: 0, startsAt: { $lte: now }, endsAt: { $gt: now } };
    const lot = offer
      ? await EventTicketLotDB.findOne({ ...lotScope, allocated: { $gte: 1 } }).session(session)
      : await EventTicketLotDB.findOneAndUpdate({ ...lotScope, $expr: { $lt: [{ $ifNull: ["$allocated", 0] }, "$capacity"] } }, { $inc: { allocated: 1 } }, { new: true, session });
    if (!lot) throw new TicketError("LOT_UNAVAILABLE", 409);
    const token = createTicketToken();
    const tokenExpiresAt = new Date(Date.now() + TICKET_TOKEN_TTL_MS);
    if (existing) {
      const restored = await EventTicketDB.findOneAndUpdate({ _id: existing._id, status: "cancelled" }, { $set: { status: "issued", lotId: lotKey, tokenHash: hashTicketToken(token), tokenExpiresAt, holderAccountId:null, checkedInAt: null, checkedInBy: null } }, { session, new: true });
      if (!restored) throw new TicketError("TICKET_STATE_CONFLICT", 409);
      if (offer && !await consumeWaitlistOffer(offer, { ticketId: restored._id }, session)) throw new TicketError("WAITLIST_OFFER_EXPIRED", 409);
      await queueTicketNotice("free_issued",eventKey,"guest",accountKey,String(restored._id)+":"+tokenExpiresAt.toISOString(),session);
      return { id: String(restored._id), token, tokenExpiresAt };
    }
    const [ticket] = await EventTicketDB.create([{ eventId: eventKey, accountId: accountKey, lotId: lotKey, tokenHash: hashTicketToken(token), tokenExpiresAt }], { session });
    if (offer && !await consumeWaitlistOffer(offer, { ticketId: ticket._id }, session)) throw new TicketError("WAITLIST_OFFER_EXPIRED", 409);
    await queueTicketNotice("free_issued",eventKey,"guest",accountKey,String(ticket._id),session);
    return { id: String(ticket._id), token, tokenExpiresAt };
  });
}

// Every scan is online, scoped to one event and committed atomically. No offline approval.
export async function checkInTicket(eventId: string, token: unknown, scope: { organizationId: Types.ObjectId; userId: Types.ObjectId }, source: "scan" | "manual" = "scan") {
  const eventKey = objectId(eventId);
  if (!isTicketToken(token)) throw new TicketError("INVALID_TICKET", 400);
  const tokenHash = hashTicketToken(token);
  return withDbTransaction(async session => {
    if (!await mayCheckIn(eventKey,scope,session)) throw new TicketError("FORBIDDEN",403);
    // Serialize check-in with cancellation, payment reconciliation and other admissions.
    const event = await EventDB.findOneAndUpdate({ _id: eventKey, organizationId: scope.organizationId, archivedAt: null, ticketingMode: true }, { $inc: { guestQuotaGuard: 1 } }, { session, new: true });
    if (!event) throw new TicketError("EVENT_UNAVAILABLE", 404);
    if (!await EventTicketConfigDB.exists({ eventId: eventKey, enabled: true, cancelledAt:null }).session(session)) throw new TicketError("EVENT_UNAVAILABLE", 404);
    const ticket = await EventTicketDB.findOne({ eventId: eventKey, tokenHash }).session(session);
    // Never query globally by hash or reveal whether a code belongs to another event.
    if (!ticket) throw new TicketError("INVALID_TICKET", 404);
    if (ticket.status === "used") throw new TicketError("TICKET_ALREADY_USED", 409, await gateAdmission(ticket, scope.organizationId, session));
    if (ticket.status === "cancelled") throw new TicketError("TICKET_CANCELLED", 409);
    if (ticket.status !== "issued") throw new TicketError("TICKET_NOT_APPROVED", 409);
    const now = new Date();
    if(event.ticketEndsAt&&Date.parse(event.ticketEndsAt)<=now.getTime())throw new TicketError("ENTRY_DEADLINE_PASSED",410);
    if (!ticket.tokenExpiresAt || ticket.tokenExpiresAt <= now) throw new TicketError("TICKET_CODE_EXPIRED", 410);
    if (!await lockGuestForWrite(String(currentHolder(ticket)), session)) throw new TicketError("TICKET_NOT_APPROVED", 409);
    if (!ticket.lotId) throw new TicketError("INVALID_TICKET", 409);
    const lot = await EventTicketLotDB.findOne({ _id: ticket.lotId, eventId: eventKey, organizationId: scope.organizationId }).select("entryClosesAt priceCents").session(session);
    if (!lot) throw new TicketError("INVALID_TICKET", 409);
    if (lot.entryClosesAt && lot.entryClosesAt <= now) throw new TicketError("ENTRY_DEADLINE_PASSED", 410);
    if (lot.priceCents > 0 || ticket.orderId) {
      if (!ticket.orderId || !ticketMarketplaceMode() || !await EventTicketOrderDB.exists({ _id: ticket.orderId, eventId:eventKey,organizationId:scope.organizationId,accountId:ticket.accountId,$or:[{lineItems:{$elemMatch:{lotId:ticket.lotId,ticketIds:ticket._id,listPriceCents:lot.priceCents}}},{lineItems:{$exists:false},lotId:ticket.lotId,ticketIds:ticket._id,listPriceCents:lot.priceCents},{lineItems:{$exists:false},lotId:ticket.lotId,ticketIds:ticket._id,listPriceCents:null,unitPriceCents:lot.priceCents},{lineItems:{$exists:false},lotId:ticket.lotId,ticketId:ticket._id,unitPriceCents:null,grossCents:lot.priceCents}], mode: ticketMarketplaceMode(), status: "approved", financialReview: { $ne: true }, refundState:{$in:[null,"none","requested"]}, paymentId: { $type: "string" } }).session(session)) throw new TicketError("TICKET_NOT_APPROVED", 409);
    }
    const used = await EventTicketDB.findOneAndUpdate({ _id: ticket._id, eventId: eventKey, tokenHash, status: "issued", tokenExpiresAt: { $gt: now } }, { $set: { status: "used", checkedInAt: now, checkedInBy: scope.userId } }, { session, new: true });
    if (!used) throw new TicketError("TICKET_INVALID_OR_USED", 409);
    await recordAudit({ actorId: scope.userId, role: "organizer", organizationId: scope.organizationId, resourceId: used._id, action: source === "manual" ? "ticket.check_in.manual" : "ticket.check_in" }, session);
    return { id: String(used._id), checkedInAt: used.checkedInAt, admission: await gateAdmission(used, scope.organizationId, session) };
  });
}

/** Rotate rather than store recoverable bearer credentials. Old QR becomes invalid. */
export async function recoverTicket(eventId: string, accountId: string, ticketId?:string) {
  const eventKey = objectId(eventId);
  const accountKey = objectId(accountId);
  return withDbTransaction(async session => {
    const account = await lockGuestForWrite(accountKey, session);
    if (!account) throw new TicketError("ACCOUNT_NOT_VERIFIED", 403);
    const event = await EventDB.findOneAndUpdate({_id:eventKey,archivedAt:null,ticketingMode:true},{$inc:{guestQuotaGuard:1}},{session,new:true});
    if (!event || !await EventTicketConfigDB.exists({eventId:eventKey,enabled:true,cancelledAt:null}).session(session)) throw new TicketError("EVENT_UNAVAILABLE", 404);
    if(event.ticketEndsAt&&Date.parse(event.ticketEndsAt)<=Date.now())throw new TicketError("ENTRY_DEADLINE_PASSED",410);
    if(!ticketId&&await EventTicketDB.countDocuments({eventId:eventKey,...holderFilter(accountKey),status:"issued"}).session(session)>1)throw new TicketError("SELECT_TICKET",400);
    const token = createTicketToken();
    const tokenExpiresAt = new Date(Date.now() + TICKET_TOKEN_TTL_MS);
    const ticket = await EventTicketDB.findOneAndUpdate(
      {eventId:eventKey,...holderFilter(accountKey),status:"issued",...(ticketId?{_id:objectId(ticketId)}:{})},
      { $set: { tokenHash: hashTicketToken(token), tokenExpiresAt } },
      { session, new: true }
    );
    if (!ticket) throw new TicketError("TICKET_UNAVAILABLE", 404);
    if (ticket.orderId && (!ticketMarketplaceMode() || !await EventTicketOrderDB.exists({ _id: ticket.orderId, eventId:eventKey,accountId:ticket.accountId,$or:[{ticketId:ticket._id},{ticketIds:ticket._id}],status: "approved", mode: ticketMarketplaceMode(), financialReview: { $ne: true },paymentId:{$type:"string"},refundState:{$in:[null,"none","requested"]} }).session(session))) throw new TicketError("TICKET_NOT_APPROVED", 409);
    return { id: String(ticket._id), token, tokenExpiresAt };
  });
}

export async function cancelFreeTicket(eventId: string, accountId: string, ticketId?:string) {
  const eventKey = objectId(eventId);
  const accountKey = objectId(accountId);
  return withDbTransaction(async session => {
    const account = await lockGuestForWrite(accountKey, session);
    if (!account) throw new TicketError("ACCOUNT_NOT_VERIFIED", 403);
    if(!ticketId&&await EventTicketDB.countDocuments({eventId:eventKey,...holderFilter(accountKey),status:"issued",orderId:null}).session(session)>1)throw new TicketError("SELECT_TICKET",400);
    const event = await EventDB.findOneAndUpdate(
      { _id: eventKey, archivedAt: null },
      { $inc: { guestQuotaGuard: 1 } }, { session, new: true }
    );
    if (!event) throw new TicketError("EVENT_UNAVAILABLE", 404);
    const ticket = await EventTicketDB.findOneAndUpdate(
      { eventId: eventKey,...holderFilter(accountKey),status:"issued",orderId:null,...(ticketId?{_id:objectId(ticketId)}:{}) },
      { $set: { status: "cancelled" } }, { session, new: true }
    );
    if (!ticket) throw new TicketError("TICKET_NOT_CANCELLABLE", 409);
    const config = await EventTicketConfigDB.updateOne(
      { eventId: eventKey, allocated: { $gt: 0 } },
      { $inc: { allocated: -1 } }, { session }
    );
    if (config.modifiedCount !== 1) throw new TicketError("CAPACITY_INCONSISTENT", 409);
    if (ticket.lotId) {
      const released = await EventTicketLotDB.updateOne({ _id: ticket.lotId, eventId: eventKey, allocated: { $gt: 0 }, priceCents: 0 }, { $inc: { allocated: -1 } }, { session });
      if (released.modifiedCount !== 1) throw new TicketError("LOT_CAPACITY_INCONSISTENT", 409);
    }
    await queueTicketNotice("free_cancelled",eventKey,"guest",accountKey,String(ticket._id)+":"+new Date().toISOString(),session);
    return { id: String(ticket._id), status: "cancelled" as const };
  });
}
