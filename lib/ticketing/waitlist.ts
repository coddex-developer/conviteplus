import { Types, type ClientSession } from "mongoose";
import { withDbTransaction } from "@/lib/db-transaction";
import { lockGuestForWrite } from "@/lib/privacy/guard";
import EventDB from "@/models/EventDB";
import EventTicketConfigDB from "@/models/EventTicketConfigDB";
import EventTicketLotDB from "@/models/EventTicketLotDB";
import EventTicketDB from "@/models/EventTicketDB";
import EventTicketOrderDB from "@/models/EventTicketOrderDB";
import TicketWaitlistDB from "@/models/TicketWaitlistDB";
import TicketSellerDB from "@/models/TicketSellerDB";
import { marketplaceSettings } from "./marketplace";
import { ticketMarketplaceMode } from "./marketplace-mode";
import { queueTicketNotice } from "./notices";
import { sequenceOpen, type SequenceLot } from "./lot-sequence-rules";
import { ticketValue } from "./settings";
import { guestWaitlistState, waitlistOfferDeadline, WAITING_STATES, WAITLIST_BATCH_SIZE, WAITLIST_CHECK_MS } from "./waitlist-rules";

export type { GuestWaitlistState } from "./waitlist-rules";
type OfferRow = {
  _id: Types.ObjectId; eventId: Types.ObjectId; accountId: Types.ObjectId; status: string; version: number;
  offerId: Types.ObjectId | null; offerLotId: Types.ObjectId | null; offerPriceCents: number | null;
  offerMode: "test" | "production" | null;
  offeredAt: Date | null; offerExpiresAt: Date | null; offerReleasedAt: Date | null;
  offerTicketId: Types.ObjectId | null; offerOrderId: Types.ObjectId | null;
};
type Lot = SequenceLot & { _id: Types.ObjectId; startsAt: Date; endsAt: Date; priceCents: number };
const waiting = { $in: [...WAITING_STATES] };
const active = { $in: [...WAITING_STATES, "offered"] };
const objectId = (value: string) => /^[a-f0-9]{24}$/i.test(value) ? new Types.ObjectId(value) : null;
const buyerOrHolder = (accountId: Types.ObjectId) => ({ $or: [{ accountId }, { holderAccountId: accountId }] });

/** Caller supplies its verified session subject; no bearer token or recipient identity is exposed. */
export async function getGuestWaitlist(eventId: string, accountId: string) {
  const eventKey = objectId(eventId), accountKey = objectId(accountId);
  if (!eventKey || !accountKey) return null;
  const row = await TicketWaitlistDB.findOne({ eventId: eventKey, accountId: accountKey })
    .select("status joinedAt offerId offerLotId offerPriceCents offerExpiresAt").lean();
  return guestWaitlistState(row);
}

export async function getPurchaseWaitlistOffer(eventId: Types.ObjectId, accountId: Types.ObjectId, offerId: string, session: ClientSession) {
  const key = objectId(offerId);
  return key ? TicketWaitlistDB.findOne({ eventId, accountId, offerId: key }).session(session).lean<OfferRow>() : null;
}

export function waitlistOfferError(offer: OfferRow | null, lotId: Types.ObjectId, now: Date) {
  if (!offer || !offer.offerLotId || String(offer.offerLotId) !== String(lotId)) return "WAITLIST_OFFER_UNAVAILABLE";
  if (offer.status === "expired" || (offer.status === "offered" && (!offer.offerExpiresAt || offer.offerExpiresAt <= now))) return "WAITLIST_OFFER_EXPIRED";
  if (offer.status !== "offered" || offer.offerReleasedAt) return "WAITLIST_OFFER_UNAVAILABLE";
  return null;
}

export async function hasWaitlistPriority(eventId: Types.ObjectId, enabled: boolean, session: ClientSession) {
  return enabled && Boolean(await TicketWaitlistDB.exists({ eventId, status: waiting }).session(session));
}

/** Reused at allocation and acceptance; transfers can change the current holder in between. */
export async function hasWaitlistTicket(eventId: Types.ObjectId, accountId: Types.ObjectId, session: ClientSession) {
  return Boolean(await EventTicketDB.exists({ eventId, ...buyerOrHolder(accountId), status: { $in: ["issued", "used", "reserved"] } }).session(session));
}

/** Transfer, rather than release/reacquire, the already counted seat. Event lock is held by the caller. */
export async function consumeWaitlistOffer(offer: OfferRow, target: { ticketId?: Types.ObjectId; orderId?: Types.ObjectId }, session: ClientSession) {
  const now = new Date();
  const saved = await TicketWaitlistDB.updateOne({ _id: offer._id, eventId: offer.eventId, accountId: offer.accountId, offerId: offer.offerId, status: "offered", offerReleasedAt: null, offerExpiresAt: { $gt: now } },
    { $set: { status: "accepted", offerAcceptedAt: now, offerTicketId: target.ticketId ?? null, offerOrderId: target.orderId ?? null, nextCheckAt: null } }, { session });
  return saved.modifiedCount === 1;
}

/** Event is locked by every caller, serializing expiry/withdrawal with purchase. */
async function releaseOffer(row: OfferRow, state: "expired" | "withdrawn", now: Date, session: ClientSession) {
  if (row.status !== "offered" || row.offerReleasedAt) return false;
  if (!row.offerLotId || !row.offerId) throw new Error("Waitlist reservation is incomplete");
  const saved = await TicketWaitlistDB.updateOne({ _id: row._id, status: "offered", offerId: row.offerId, offerReleasedAt: null },
    { $set: { status: state, offerReleasedAt: now, nextCheckAt: null } }, { session });
  if (saved.modifiedCount !== 1) return false;
  const config = await EventTicketConfigDB.updateOne({ eventId: row.eventId, allocated: { $gte: 1 } }, { $inc: { allocated: -1 } }, { session });
  const lot = await EventTicketLotDB.updateOne({ _id: row.offerLotId, eventId: row.eventId, allocated: { $gte: 1 } }, { $inc: { allocated: -1 } }, { session });
  if (config.modifiedCount !== 1 || lot.modifiedCount !== 1) throw new Error("Waitlist reservation capacity conflict");
  await TicketWaitlistDB.updateMany({ eventId: row.eventId, status: waiting }, { $set: { nextCheckAt: now } }, { session });
  return true;
}

export async function changeGuestWaitlist(eventId: string, accountId: string, action: "join" | "leave") {
  const eventKey = objectId(eventId), accountKey = objectId(accountId);
  if (!eventKey || !accountKey) return false;
  await TicketWaitlistDB.init();
  return withDbTransaction(async session => {
    const now = new Date();
    const event = await EventDB.findOneAndUpdate({ _id: eventKey }, { $inc: { guestQuotaGuard: 1 } }, { session, new: true });
    if (!await lockGuestForWrite(accountKey, session)) return false;
    const prior = await TicketWaitlistDB.findOne({ eventId: eventKey, accountId: accountKey }).session(session).lean<OfferRow>();
    if (action === "leave") {
      if (prior?.status === "offered") await releaseOffer(prior, "withdrawn", now, session);
      else await TicketWaitlistDB.updateOne({ eventId: eventKey, accountId: accountKey, status: waiting }, { $set: { status: "withdrawn", nextCheckAt: null } }, { session });
      return true;
    }
    const expiredOffer = prior?.status === "offered" && (!prior.offerExpiresAt || prior.offerExpiresAt <= now);
    if (expiredOffer) await releaseOffer(prior, "expired", now, session);
    if (!event?.published || event.archivedAt || !event.ticketingMode || (event.rsvpDeadline && event.rsvpDeadline <= now)) return false;
    const config = await EventTicketConfigDB.findOne({ eventId: eventKey, enabled: true, cancelledAt: null, publicationPausedAt: null, waitlistEnabled: true, registrationClosesAt: { $gt: now } }).session(session);
    if (!config) return false;
    if (prior && !expiredOffer && ([...WAITING_STATES, "offered"] as string[]).includes(prior.status)) return true;
    if (await hasWaitlistTicket(eventKey, accountKey, session)
      || await EventTicketOrderDB.exists({ eventId: eventKey, accountId: accountKey, checkoutSlot: { $ne: false } }).session(session)) return false;
    const lots = await EventTicketLotDB.find({ eventId: eventKey, organizationId: event.organizationId }).select("_id predecessorLotId status startsAt endsAt allocated capacity priceCents").session(session).lean<Lot[]>();
    const byId = new Map<string, SequenceLot>(lots.map(lot => [String(lot._id), lot]));
    const current = lots.filter(lot => lot.status === "active" && lot.startsAt <= now && lot.endsAt > now && sequenceOpen(lot, byId, now));
    if (!current.length || (config.allocated < config.capacity && current.some(lot => (lot.allocated ?? 0) < lot.capacity) && !await hasWaitlistPriority(eventKey, true, session))) return false;
    await TicketWaitlistDB.updateOne({ eventId: eventKey, accountId: accountKey }, { $set: { status: "waiting", joinedAt: now, notifiedAt: null, nextCheckAt: now, offerId: null, offerLotId: null, offerPriceCents: null, offerMode: null, offeredAt: null, offerExpiresAt: null, offerAcceptedAt: null, offerReleasedAt: null, offerTicketId: null, offerOrderId: null }, $inc: { version: 1 } }, { session, upsert: true, setDefaultsOnInsert: false });
    return true;
  });
}

type Outcome = "offered" | "withdrawn" | "deferred" | "empty";
async function offerNext(eventId: Types.ObjectId, event: { organizationId?: Types.ObjectId; published?: boolean; archivedAt?: unknown; ticketingMode?: boolean; rsvpDeadline?: Date } | null, session: ClientSession, now: Date): Promise<Outcome> {
  // Always choose the oldest row for this event, regardless of a previous retry date.
  const head = await TicketWaitlistDB.findOne({ eventId, status: waiting }).sort({ joinedAt: 1, _id: 1 }).session(session).lean<OfferRow>();
  if (!head) return "empty";
  const config = await EventTicketConfigDB.findOne({ eventId, enabled: true, cancelledAt: null, waitlistEnabled: true, registrationClosesAt: { $gt: now } }).session(session);
  if (!event?.published || event.archivedAt || !event.ticketingMode || !event.organizationId || (event.rsvpDeadline && event.rsvpDeadline <= now) || !config || !await lockGuestForWrite(head.accountId, session)
    || await hasWaitlistTicket(eventId, head.accountId, session)
    || await EventTicketOrderDB.exists({ eventId, accountId: head.accountId, checkoutSlot: { $ne: false } }).session(session)) {
    await TicketWaitlistDB.updateOne({ _id: head._id, status: waiting }, { $set: { status: "withdrawn", nextCheckAt: null } }, { session });
    return "withdrawn";
  }
  const defer = async () => {
    await TicketWaitlistDB.updateMany({ eventId, status: waiting }, { $set: { nextCheckAt: new Date(now.getTime() + WAITLIST_CHECK_MS) } }, { session });
    return "deferred" as const;
  };
  // A temporary publication pause preserves queue order and existing reservations.
  if (config.publicationPausedAt || config.allocated >= config.capacity) return defer();
  const lots = await EventTicketLotDB.find({ eventId, organizationId: event.organizationId }).select("_id predecessorLotId status startsAt endsAt allocated capacity priceCents").sort({ priceCents: 1, startsAt: 1, _id: 1 }).session(session).lean<Lot[]>();
  const byId = new Map<string, SequenceLot>(lots.map(lot => [String(lot._id), lot]));
  const settings = await marketplaceSettings();
  const paid = Boolean(settings && (await ticketValue("TICKETING_SALES_PAUSED")) !== "true" && await TicketSellerDB.exists({ organizationId: event.organizationId, mode: ticketMarketplaceMode(), expiresAt: { $gt: now }, refreshNeedsReconnect: { $ne: true } }).session(session));
  const free = (await ticketValue("TICKETING_FREE_ENABLED")) === "true";
  const lot = lots.find(candidate => candidate.status === "active" && candidate.startsAt <= now && candidate.endsAt > now && (candidate.allocated ?? 0) < candidate.capacity && (candidate.priceCents === 0 ? free : paid) && sequenceOpen(candidate, byId, now)
    && waitlistOfferDeadline(now, [config.registrationClosesAt, candidate.endsAt, ...(event.rsvpDeadline ? [event.rsvpDeadline] : [])], candidate.priceCents > 0));
  if (!lot) return defer();
  const expiresAt = waitlistOfferDeadline(now, [config.registrationClosesAt, lot.endsAt, ...(event.rsvpDeadline ? [event.rsvpDeadline] : [])], lot.priceCents > 0)!;
  const eventSeat = await EventTicketConfigDB.updateOne({ _id: config._id, enabled: true, cancelledAt: null, publicationPausedAt: null, $expr: { $lt: ["$allocated", "$capacity"] } }, { $inc: { allocated: 1 } }, { session });
  const lotSeat = await EventTicketLotDB.updateOne({ _id: lot._id, eventId, status: "active", priceCents: lot.priceCents, $expr: { $lt: [{ $ifNull: ["$allocated", 0] }, "$capacity"] } }, { $inc: { allocated: 1 } }, { session });
  if (eventSeat.modifiedCount !== 1 || lotSeat.modifiedCount !== 1) throw new Error("Waitlist allocation conflict");
  const offerId = new Types.ObjectId();
  const saved = await TicketWaitlistDB.updateOne({ _id: head._id, status: waiting }, { $set: { status: "offered", offerId, offerLotId: lot._id, offerPriceCents: lot.priceCents, offerMode: lot.priceCents > 0 ? settings!.mode : null, offeredAt: now, offerExpiresAt: expiresAt, offerAcceptedAt: null, offerReleasedAt: null, offerTicketId: null, offerOrderId: null, notifiedAt: now, nextCheckAt: new Date(Math.min(expiresAt.getTime(), now.getTime() + WAITLIST_CHECK_MS)) } }, { session });
  if (saved.modifiedCount !== 1) throw new Error("Waitlist head conflict");
  await queueTicketNotice("waitlist_available", eventId, "guest", head.accountId, String(offerId), session);
  return "offered";
}

/** One bounded pass; reservation work runs even when transactional mail is disabled. */
export async function sweepWaitlistOffers() {
  const counts = { checked: 0, offered: 0, expired: 0, withdrawn: 0, deferred: 0 };
  if ((await ticketValue("TICKETING_EXPERIMENTAL")) !== "true") return counts;
  await TicketWaitlistDB.init();
  for (let index = 0; index < WAITLIST_BATCH_SIZE; index++) {
    const result = await withDbTransaction(async session => {
      const now = new Date();
      const row = await TicketWaitlistDB.findOne({ status: active, $or: [{ nextCheckAt: null }, { nextCheckAt: { $lte: now } }, { status: "notified" }, { status: "offered", offerExpiresAt: { $lte: now } }] }).sort({ nextCheckAt: 1, joinedAt: 1, _id: 1 }).session(session).lean<OfferRow>();
      if (!row) return null;
      const event = await EventDB.findOneAndUpdate({ _id: row.eventId }, { $inc: { guestQuotaGuard: 1 } }, { session, new: true });
      // Old notices had no stock. Migrate their queue state without resetting joinedAt.
      if (row.status === "notified") await TicketWaitlistDB.updateOne({ _id: row._id, status: "notified" }, { $set: { status: "waiting", nextCheckAt: now } }, { session });
      let released: "expired" | "withdrawn" | null = null;
      if (row.status === "offered") {
        const config = await EventTicketConfigDB.findOne({ eventId: row.eventId, enabled: true, cancelledAt: null, waitlistEnabled: true, registrationClosesAt: { $gt: now } }).session(session);
        const lot = await EventTicketLotDB.exists({ _id: row.offerLotId, eventId: row.eventId, status: "active", priceCents: row.offerPriceCents, endsAt: { $gt: now } }).session(session);
        if (!row.offerExpiresAt || row.offerExpiresAt <= now) released = "expired";
        else if (!config || !lot || !event?.published || event.archivedAt || !event.ticketingMode || (event.rsvpDeadline && event.rsvpDeadline <= now) || ((row.offerPriceCents ?? 0) > 0 && row.offerMode !== ticketMarketplaceMode()) || !await lockGuestForWrite(row.accountId, session)
          || await hasWaitlistTicket(row.eventId, row.accountId, session)) released = "withdrawn";
        if (released) await releaseOffer(row, released, now, session);
        else await TicketWaitlistDB.updateOne({ _id: row._id, status: "offered", offerId: row.offerId }, { $set: { nextCheckAt: new Date(Math.min(row.offerExpiresAt!.getTime(), now.getTime() + WAITLIST_CHECK_MS)) } }, { session });
      }
      const outcome = await offerNext(row.eventId, event, session, now);
      return { released, outcome };
    });
    if (!result) break;
    counts.checked++;
    if (result.released) counts[result.released]++;
    if (result.outcome !== "empty") counts[result.outcome]++;
  }
  return counts;
}

/** Privacy removal releases only unaccepted offers; tickets/payments retain their existing eligibility gates. */
export async function releaseGuestWaitlistOffers(accountId: Types.ObjectId, session: ClientSession) {
  // Read a bounded batch repeatedly; every successful release removes one candidate.
  for (;;) {
    const rows = await TicketWaitlistDB.find({ accountId, status: "offered" }).sort({ eventId: 1 }).limit(25).session(session).lean<OfferRow[]>();
    if (!rows.length) return;
    for (const row of rows) {
      await EventDB.updateOne({ _id: row.eventId }, { $inc: { guestQuotaGuard: 1 } }, { session });
      if (!await releaseOffer(row, "withdrawn", new Date(), session)) throw new Error("Waitlist privacy release conflict");
    }
  }
}

/** Called after the existing event lock on cancellation or disabling the waitlist. */
export async function withdrawEventWaitlistOffers(eventId: Types.ObjectId, session: ClientSession) {
  for (;;) {
    const rows = await TicketWaitlistDB.find({ eventId, status: "offered" }).sort({ _id: 1 }).limit(25).session(session).lean<OfferRow[]>();
    if (!rows.length) break;
    for (const row of rows) if (!await releaseOffer(row, "withdrawn", new Date(), session)) throw new Error("Waitlist event release conflict");
  }
  await TicketWaitlistDB.updateMany({ eventId, status: waiting }, { $set: { status: "withdrawn", nextCheckAt: null } }, { session });
}
