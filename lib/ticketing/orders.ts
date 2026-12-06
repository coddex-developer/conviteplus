import { Types } from "mongoose";
import { withDbTransaction } from "@/lib/db-transaction";
import { isEventPublicationActive } from "@/lib/billing";
import { mercadoPagoRequest } from "@/lib/mercado-pago";
import { createTicketToken, hashTicketToken } from "./token";
import { TicketError } from "./service";
import { marketplaceSettings, sellerCredentials, splitFeeCents, createTestPreference } from "./marketplace";
import EventDB from "@/models/EventDB";
import GuestAccountDB from "@/models/GuestAccountDB";
import EventTicketDB from "@/models/EventTicketDB";
import EventTicketConfigDB from "@/models/EventTicketConfigDB";
import EventTicketLotDB from "@/models/EventTicketLotDB";
import EventTicketOrderDB from "@/models/EventTicketOrderDB";
import RSVPDB from "@/models/RSVPDB";

function id(value: string) { if (!/^[a-f0-9]{24}$/i.test(value)) throw new TicketError("INVALID_ID", 400); return new Types.ObjectId(value); }

export async function startTestOrder(eventId: string, lotId: string, accountId: string) {
  const settings = marketplaceSettings();
  if (!settings || process.env.TICKETING_FREE_ENABLED !== "true") throw new TicketError("MARKETPLACE_DISABLED", 404);
  const eventKey = id(eventId), lotKey = id(lotId), accountKey = id(accountId);
  const account = await GuestAccountDB.exists({ _id: accountKey, active: { $ne: false }, emailVerified: true });
  if (!account) throw new TicketError("ACCOUNT_NOT_VERIFIED", 403);
  const eventScope = await EventDB.findOne({ _id: eventKey, ticketingMode: true, published: true, archivedAt: null }).select("organizationId");
  if (!eventScope?.organizationId) throw new TicketError("EVENT_UNAVAILABLE", 404);
  const seller = await sellerCredentials(eventScope.organizationId);
  if (!seller) throw new TicketError("SELLER_NOT_CONNECTED", 409);
  const prior = await EventTicketOrderDB.findOne({ eventId: eventKey, accountId: accountKey, mode: "test" }).select("+checkoutUrl");
  if (prior) {
    if (prior.status === "pending" && prior.expiresAt > new Date() && prior.checkoutUrl) return { orderId: String(prior._id), checkoutUrl: prior.checkoutUrl };
    throw new TicketError("ORDER_EXISTS", 409);
  }
  await Promise.all([EventTicketOrderDB.init(), EventTicketDB.init()]);
  const reserved = await withDbTransaction(async session => {
    const now = new Date();
    const event = await EventDB.findOneAndUpdate({ _id: eventKey, organizationId: eventScope.organizationId, ticketingMode: true, published: true, archivedAt: null }, { $inc: { guestQuotaGuard: 1 } }, { session, new: true });
    if (!event?.billingGrant || !await isEventPublicationActive(event) || (event.rsvpDeadline && event.rsvpDeadline <= now) || event.guests?.length || await RSVPDB.exists({ eventId: eventKey }).session(session)) throw new TicketError("EVENT_UNAVAILABLE", 409);
    if (!await GuestAccountDB.exists({ _id: accountKey, active: { $ne: false }, emailVerified: true }).session(session)) throw new TicketError("ACCOUNT_NOT_VERIFIED", 403);
    if (await EventTicketDB.exists({ eventId: eventKey, accountId: accountKey }).session(session) || await EventTicketOrderDB.exists({ eventId: eventKey, accountId: accountKey }).session(session)) throw new TicketError("ORDER_EXISTS", 409);
    const config = await EventTicketConfigDB.findOneAndUpdate({ eventId: eventKey, enabled: true, registrationClosesAt: { $gt: now }, $expr: { $lt: ["$allocated", { $min: ["$capacity", event.billingGrant.peoplePerEvent] }] } }, { $inc: { allocated: 1 } }, { new: true, session });
    if (!config) throw new TicketError("EVENT_FULL", 409);
    const lot = await EventTicketLotDB.findOneAndUpdate({ _id: lotKey, eventId: eventKey, organizationId: event.organizationId, status: "active", priceCents: { $gt: 0 }, startsAt: { $lte: now }, endsAt: { $gt: now }, $expr: { $lt: [{ $ifNull: ["$allocated", 0] }, "$capacity"] } }, { $inc: { allocated: 1 } }, { new: true, session });
    if (!lot) throw new TicketError("LOT_UNAVAILABLE", 409);
    const expiresAt = new Date(Math.min(now.getTime() + 30 * 60_000, lot.endsAt.getTime(), config.registrationClosesAt.getTime(), event.rsvpDeadline?.getTime() ?? Infinity));
    if (expiresAt.getTime() - now.getTime() < 120_000) throw new TicketError("REGISTRATION_CLOSED", 409);
    const orderId = new Types.ObjectId();
    const [ticket] = await EventTicketDB.create([{ eventId: eventKey, accountId: accountKey, lotId: lotKey, orderId, status: "reserved", tokenHash: hashTicketToken(createTicketToken()) }], { session });
    const grossCents = lot.priceCents, feeCents = splitFeeCents(grossCents, settings.feeBps);
    await EventTicketOrderDB.create([{ _id: orderId, eventId: eventKey, organizationId: event.organizationId, accountId: accountKey, lotId: lotKey, ticketId: ticket._id, collectorId: seller.collectorId, grossCents, feeCents, expiresAt }], { session });
    return { id: String(orderId), name: String(lot.name), grossCents, feeCents, expiresAt };
  });
  // No network call inside a database transaction. Ambiguous failures retain the seat for reconciliation.
  try {
    const preference = await createTestPreference(reserved, seller.accessToken);
    const saved = await EventTicketOrderDB.updateOne({ _id: reserved.id, status: "creating" }, { $set: { ...preference, status: "pending" } });
    if (saved.modifiedCount !== 1) throw new Error("Order state changed");
    return { orderId: reserved.id, checkoutUrl: preference.checkoutUrl };
  } catch {
    await EventTicketOrderDB.updateOne({ _id: reserved.id, status: "creating" }, { $set: { status: "review" } });
    throw new TicketError("ORDER_REVIEW", 409);
  }
}

export async function reconcileTestPayment(orderId: string, paymentId: string) {
  if (!marketplaceSettings() || !/^\d{1,30}$/.test(paymentId)) return false;
  const order = await EventTicketOrderDB.findOne({ _id: id(orderId), mode: "test" });
  if (!order) return false;
  const seller = await sellerCredentials(order.organizationId);
  if (!seller || seller.collectorId !== order.collectorId) return false;
  const response = await mercadoPagoRequest("/v1/payments/" + paymentId, seller.accessToken);
  if (!response.ok) return false;
  const payment = await response.json();
  if (String(payment.id) !== paymentId || payment.external_reference !== orderId || String(payment.collector_id) !== order.collectorId || payment.live_mode !== false || payment.currency_id !== "BRL" || typeof payment.transaction_amount !== "number" || Math.abs(payment.transaction_amount * 100 - order.grossCents) > 0.00001) return false;
  const status = payment.status;
  if (status === "approved" && typeof payment.transaction_amount_refunded === "number" && payment.transaction_amount_refunded > 0) {
    return withDbTransaction(async session => {
      const current = await EventTicketOrderDB.findOne({ _id: order._id, paymentId: { $in: [null, paymentId] }, status: { $in: ["creating", "pending", "review", "approved"] } }).session(session);
      if (!current) return false;
      await EventDB.updateOne({ _id: current.eventId }, { $inc: { guestQuotaGuard: 1 } }, { session });
      await EventTicketDB.updateOne({ _id: current.ticketId, orderId: current._id, status: { $in: ["reserved", "issued"] } }, { $set: { status: "cancelled" } }, { session });
      await EventTicketOrderDB.updateOne({ _id: current._id }, { $set: { status: "review", paymentId } }, { session });
      return true;
    });
  }
  if (!["approved", "refunded", "charged_back", "in_mediation"].includes(status)) return true; // keep hold: a preference can receive a later attempt
  return withDbTransaction(async session => {
    const current = await EventTicketOrderDB.findOne({ _id: order._id, mode: "test" }).session(session);
    if (!current || (current.paymentId && current.paymentId !== paymentId)) return false;
    // Never re-issue a disputed or refunded ticket based on a delayed approval notification.
    if (status === "approved") {
      if (current.status === "approved") return true;
      if (["refunded", "charged_back", "in_mediation"].includes(current.status)) return false;
      const event = await EventDB.findOneAndUpdate({ _id: current.eventId, organizationId: current.organizationId, ticketingMode: true }, { $inc: { guestQuotaGuard: 1 } }, { session, new: true });
      if (!event || event.archivedAt || !event.published || !await isEventPublicationActive(event)) {
        await EventTicketOrderDB.updateOne({ _id: current._id }, { $set: { status: "review", paymentId } }, { session });
        return true;
      }
      const ticket = await EventTicketDB.updateOne({ _id: current.ticketId, orderId: current._id, status: "reserved" }, { $set: { status: "issued" } }, { session });
      if (ticket.modifiedCount !== 1) throw new Error("Reservation missing");
      await EventTicketOrderDB.updateOne({ _id: current._id }, { $set: { status: "approved", paymentId, approvedAt: new Date() } }, { session });
      return true;
    }
    if (["refunded", "charged_back"].includes(current.status)) return true;
    await EventDB.updateOne({ _id: current.eventId }, { $inc: { guestQuotaGuard: 1 } }, { session });
    // Unused credentials become invalid immediately. Retain the reserved capacity for manual audit.
    await EventTicketDB.updateOne({ _id: current.ticketId, orderId: current._id, status: { $in: ["reserved", "issued"] } }, { $set: { status: "cancelled" } }, { session });
    await EventTicketOrderDB.updateOne({ _id: current._id }, { $set: { status, paymentId } }, { session });
    return true;
  });
}
