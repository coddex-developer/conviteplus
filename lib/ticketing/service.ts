import { Types } from "mongoose";
import { withDbTransaction } from "@/lib/db-transaction";
import { isEventPublicationActive } from "@/lib/billing";
import EventDB from "@/models/EventDB";
import EventTicketDB from "@/models/EventTicketDB";
import EventTicketConfigDB from "@/models/EventTicketConfigDB";
import EventTicketLotDB from "@/models/EventTicketLotDB";
import RSVPDB from "@/models/RSVPDB";
import GuestAccountDB from "@/models/GuestAccountDB";
import OrganizationMemberDB from "@/models/OrganizationMemberDB";
import { createTicketToken, hashTicketToken, isTicketToken } from "./token";

export class TicketError extends Error {
  constructor(public code: string, public status: number) { super(code); }
}

function objectId(value: string) {
  if (!/^[a-f0-9]{24}$/i.test(value)) throw new TicketError("INVALID_ID", 400);
  return new Types.ObjectId(value);
}

// Internal foundation only. Do not expose until RSVP isolation and entitlement
// integration are complete. One ticket per verified account in this MVP.
export async function issueFreeTicket(eventId: string, accountId: string, lotId: string) {
  if (process.env.TICKETING_FREE_ENABLED !== "true") throw new TicketError("REGISTRATION_UNAVAILABLE", 404);
  const lotKey = objectId(lotId);
  const eventKey = objectId(eventId);
  const accountKey = objectId(accountId);
  return withDbTransaction(async session => {
    const account = await GuestAccountDB.exists({ _id: accountKey, active: { $ne: false }, emailVerified: true }).session(session);
    if (!account) throw new TicketError("ACCOUNT_NOT_VERIFIED", 403);
    const event = await EventDB.findOneAndUpdate(
      { _id: eventKey, published: true, archivedAt: null, ticketingMode: true },
      { $inc: { guestQuotaGuard: 1 } }, { session, new: true }
    );
    if (!event || !event.billingGrant || !(await isEventPublicationActive(event))) throw new TicketError("EVENT_UNAVAILABLE", 404);
    const now = new Date();
    if (event.rsvpDeadline && event.rsvpDeadline <= now) throw new TicketError("REGISTRATION_CLOSED", 410);
    const existing = await EventTicketDB.findOne({ eventId: eventKey, accountId: accountKey }).session(session);
    if (existing && (existing.status !== "cancelled" || existing.orderId)) throw new TicketError("TICKET_ALREADY_EXISTS", 409);
    const config = await EventTicketConfigDB.findOneAndUpdate({
      eventId: eventKey, enabled: true, registrationClosesAt: { $gt: now },
      $expr: { $lt: ["$allocated", { $min: ["$capacity", event.billingGrant.peoplePerEvent] }] },
    }, { $inc: { allocated: 1 } }, { session, new: true });
    if (!config) throw new TicketError("REGISTRATION_UNAVAILABLE", 409);
    if (event.guests?.length || await RSVPDB.exists({ eventId: eventKey }).session(session)) throw new TicketError("RSVP_CONFLICT", 409);
    const lot = await EventTicketLotDB.findOneAndUpdate({ _id: lotKey, eventId: eventKey, organizationId: event.organizationId, status: "active", priceCents: 0, startsAt: { $lte: now }, endsAt: { $gt: now }, $expr: { $lt: [{ $ifNull: ["$allocated", 0] }, "$capacity"] } }, { $inc: { allocated: 1 } }, { new: true, session });
    if (!lot) throw new TicketError("LOT_UNAVAILABLE", 409);
    const token = createTicketToken();
    if (existing) {
      const restored = await EventTicketDB.findOneAndUpdate({ _id: existing._id, status: "cancelled" }, { $set: { status: "issued", lotId: lotKey, tokenHash: hashTicketToken(token), checkedInAt: null, checkedInBy: null } }, { session, new: true });
      if (!restored) throw new TicketError("TICKET_STATE_CONFLICT", 409);
      return { id: String(restored._id), token };
    }
    const [ticket] = await EventTicketDB.create([{ eventId: eventKey, accountId: accountKey, lotId: lotKey, tokenHash: hashTicketToken(token) }], { session });
    return { id: String(ticket._id), token };
  });
}

// Only owners may check in until dedicated collaborator permissions are implemented.
export async function checkInTicket(eventId: string, token: unknown, scope: { organizationId: Types.ObjectId; userId: Types.ObjectId }) {
  const eventKey = objectId(eventId);
  if (!isTicketToken(token)) throw new TicketError("INVALID_TICKET", 400);
  const tokenHash = hashTicketToken(token);
  return withDbTransaction(async session => {
    const owner = await OrganizationMemberDB.exists({ organizationId: scope.organizationId, userId: scope.userId, active: true, role: "owner" }).session(session);
    if (!owner) throw new TicketError("FORBIDDEN", 403);
    const event = await EventDB.findOneAndUpdate({ _id: eventKey, organizationId: scope.organizationId, archivedAt: null, published: true }, { $inc: { guestQuotaGuard: 1 } }, { session, new: true });
    if (!event || !(await isEventPublicationActive(event))) throw new TicketError("EVENT_UNAVAILABLE", 404);
    const ticket = await EventTicketDB.findOneAndUpdate({ eventId: eventKey, tokenHash, status: "issued" }, { $set: { status: "used", checkedInAt: new Date(), checkedInBy: scope.userId } }, { session, new: true });
    if (!ticket) throw new TicketError("TICKET_INVALID_OR_USED", 409);
    if (ticket.lotId) {
      const lot = await EventTicketLotDB.findOne({ _id: ticket.lotId, eventId: eventKey, organizationId: scope.organizationId }).select("entryClosesAt").session(session);
      if (!lot || (lot.entryClosesAt && lot.entryClosesAt <= new Date())) throw new TicketError("ENTRY_DEADLINE_PASSED", 410);
    }
    return { id: String(ticket._id), checkedInAt: ticket.checkedInAt };
  });
}

/** Rotate rather than store recoverable bearer credentials. Old QR becomes invalid. */
export async function recoverTicket(eventId: string, accountId: string) {
  const eventKey = objectId(eventId);
  const accountKey = objectId(accountId);
  return withDbTransaction(async session => {
    const account = await GuestAccountDB.exists({ _id: accountKey, active: { $ne: false }, emailVerified: true }).session(session);
    if (!account) throw new TicketError("ACCOUNT_NOT_VERIFIED", 403);
    const event = await EventDB.findOne({ _id: eventKey, published: true, archivedAt: null }).session(session);
    if (!event || !(await isEventPublicationActive(event))) throw new TicketError("EVENT_UNAVAILABLE", 404);
    const token = createTicketToken();
    const ticket = await EventTicketDB.findOneAndUpdate(
      { eventId: eventKey, accountId: accountKey, status: "issued" },
      { $set: { tokenHash: hashTicketToken(token) } },
      { session, new: true }
    );
    if (!ticket) throw new TicketError("TICKET_UNAVAILABLE", 404);
    return { id: String(ticket._id), token };
  });
}

export async function cancelFreeTicket(eventId: string, accountId: string) {
  const eventKey = objectId(eventId);
  const accountKey = objectId(accountId);
  return withDbTransaction(async session => {
    const account = await GuestAccountDB.exists({ _id: accountKey, active: { $ne: false }, emailVerified: true }).session(session);
    if (!account) throw new TicketError("ACCOUNT_NOT_VERIFIED", 403);
    const event = await EventDB.findOneAndUpdate(
      { _id: eventKey, archivedAt: null },
      { $inc: { guestQuotaGuard: 1 } }, { session, new: true }
    );
    if (!event) throw new TicketError("EVENT_UNAVAILABLE", 404);
    const ticket = await EventTicketDB.findOneAndUpdate(
      { eventId: eventKey, accountId: accountKey, status: "issued", orderId: null },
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
    return { id: String(ticket._id), status: "cancelled" as const };
  });
}
