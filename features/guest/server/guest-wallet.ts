import "server-only";
import { requestTimeMs } from "@/lib/server-request-time";
import { getGuestSessionFromCookies } from "@/lib/guest-auth";
import dbConnect from "@/lib/mongodb";
import { ticketValue } from "@/lib/ticketing/settings";
import { ticketMarketplaceMode } from "@/lib/ticketing/marketplace-mode";
import { marketplaceSettings } from "@/lib/ticketing/marketplace";
import { appleWalletSettings } from "@/lib/ticketing/apple-wallet";
import { googleWalletSettings } from "@/lib/ticketing/google-wallet";
import { holderFilter } from "@/lib/ticketing/holder";
import { normalizeTicketAppearance } from "@/lib/ticketing/creation-rules";
import { guestWaitlistState } from "@/lib/ticketing/waitlist-rules";
import { getOrganizerPublicContact } from "@/lib/organizer-public-contact";
import { organizerWhatsAppMessage, organizerWhatsAppUrl } from "@/lib/phone";
import { richTextToPlain, validateRichDocument } from "@/lib/rich-text/document";
import GuestAccountDB from "@/models/GuestAccountDB";
import EventTicketDB from "@/models/EventTicketDB";
import EventTicketLotDB from "@/models/EventTicketLotDB";
import EventTicketOrderDB from "@/models/EventTicketOrderDB";
import EventTicketConfigDB from "@/models/EventTicketConfigDB";
import EventDB from "@/models/EventDB";
import TicketWaitlistDB from "@/models/TicketWaitlistDB";
import type { GuestWalletOrder, GuestWalletResult, WalletContent } from "../domain/guest-wallet";

type TicketRow = { _id: unknown; eventId: unknown; lotId?: unknown; orderId?: unknown; seatNumber?: number; status: "reserved" | "issued" | "used" | "cancelled" };
type EventRow = { _id: unknown; organizationId?: unknown; ticketEndsAt?: string | null; ticketDescription?: string; ticketDescriptionRich?: unknown; eventName?: string; dateOfEvent?: string; timeOfEvent?: string };
type OrderRow = Omit<GuestWalletOrder, "_id" | "eventId" | "createdAt" | "expiresAt" | "lastVerifiedAt" | "releaseAt"> & { _id: unknown; eventId?: unknown; createdAt?: Date; expiresAt?: Date; lastVerifiedAt?: Date | null; releaseAt?: Date | null };
const labels = { reserved: "Aguardando confirmação do pagamento", issued: "Válido", used: "Utilizado", cancelled: "Cancelado" };
const content = (rich: unknown, text = ""): WalletContent => ({ rich: validateRichDocument(rich), text });
const iso = (value?: Date | null) => value?.toISOString() ?? null;

/** Authenticated request-scoped read; callers cannot choose another account. */
export async function getGuestWallet(): Promise<GuestWalletResult> {
  if ((await ticketValue("TICKETING_EXPERIMENTAL")) !== "true") return { kind: "disabled" };
  const identity = await getGuestSessionFromCookies();
  const now = await requestTimeMs();
  if (!identity) return { kind: "unauthenticated" };
  await dbConnect();
  const verified = Boolean(await GuestAccountDB.exists({ _id: identity.accountId, active: { $ne: false }, emailVerified: true }));
  const tickets = verified ? await EventTicketDB.find(holderFilter(identity.accountId)).select("_id eventId lotId status orderId seatNumber").sort({ _id: -1 }).limit(100).lean<TicketRow[]>() : [];
  const history = verified ? await EventTicketOrderDB.find({ accountId: identity.accountId, mode: ticketMarketplaceMode() }).select("_id eventId status grossCents feeCents financialReview reviewReason refundedCents lastVerifiedAt createdAt expiresAt paymentId refundState refundReason netCents providerFeeCents releaseStatus releaseAt").sort({ _id: -1 }).limit(50).lean<OrderRow[]>() : [];
  const waiting = verified ? await TicketWaitlistDB.find({ accountId: identity.accountId, status: { $in: ["waiting", "notified", "offered", "expired"] } }).select("eventId status joinedAt offerId offerLotId offerPriceCents offerExpiresAt").sort({ _id: -1 }).limit(50).lean() : [];
  const eventIds = [...tickets.map(ticket => ticket.eventId), ...history.flatMap(order => order.eventId ? [order.eventId] : []), ...waiting.map(row => row.eventId)];
  const events = eventIds.length ? await EventDB.find({ _id: { $in: eventIds }, ticketingMode: true, archivedAt: null }).select("_id eventName dateOfEvent timeOfEvent organizationId ticketEndsAt ticketDescription ticketDescriptionRich").lean<EventRow[]>() : [];
  const lotIds = tickets.flatMap(ticket => ticket.lotId ? [ticket.lotId] : []);
  const lots = lotIds.length ? await EventTicketLotDB.find({ _id: { $in: lotIds }, eventId: { $in: tickets.map(ticket => ticket.eventId) } }).select("_id eventId name description descriptionRich").lean() : [];
  const lotsById = new Map(lots.map(lot => [String(lot._id), lot] as const));
  const byId = new Map(events.map(event => [String(event._id), event] as const));
  const orgIds = [...new Set(events.map(event => String(event.organizationId ?? "")).filter(id => /^[a-f0-9]{24}$/i.test(id)))];
  const contacts = new Map(await Promise.all(orgIds.map(async id => [id, await getOrganizerPublicContact(id)] as const)));
  const paidIds = tickets.filter(ticket => ticket.orderId).map(ticket => ticket.orderId);
  const allowedOrders = paidIds.length ? await EventTicketOrderDB.find({ _id: { $in: paidIds }, mode: ticketMarketplaceMode(), status: "approved", financialReview: { $ne: true } }).select("_id").lean() : [];
  const allowed = new Set(allowedOrders.map(row => String(row._id)));
  const blockedOrders = new Set(paidIds.map(String).filter(id => !allowed.has(id)));
  const configs = await EventTicketConfigDB.find({ eventId: { $in: tickets.map(ticket => ticket.eventId) } }).select("eventId enabled cancelledAt ticketAppearance publicRules publicRulesRich").lean();
  const configsByEvent = new Map(configs.map(row => [String(row.eventId), row] as const));
  const transfers = (await ticketValue("TICKETING_TRANSFER_ENABLED")) === "true";
  return { kind: "ready", wallet: {
    generatedAt: new Date(now).toISOString(),
    verified, transfers, googleWalletReady: Boolean(googleWalletSettings()), appleWalletReady: Boolean(appleWalletSettings()), canReconcile: Boolean(await marketplaceSettings()),
    tickets: tickets.map(ticket => {
      const event = byId.get(String(ticket.eventId));
      const candidate = lotsById.get(String(ticket.lotId));
      const lot = candidate && String(candidate.eventId) === String(ticket.eventId) ? candidate : undefined;
      const config = configsByEvent.get(String(ticket.eventId));
      const ended = Boolean(event?.ticketEndsAt && Date.parse(event.ticketEndsAt) <= now);
      const usable = !ended && ticket.status === "issued" && Boolean(event && config?.enabled && !config.cancelledAt && (!ticket.orderId || !blockedOrders.has(String(ticket.orderId))));
      const status = config?.cancelledAt ? "Evento cancelado" : ended && ticket.status === "issued" ? "Evento encerrado" : ticket.status === "issued" && !usable ? "Acesso indisponível · consulte o pedido" : labels[ticket.status] ?? "Indisponível";
      return {
        id: String(ticket._id), eventId: String(ticket.eventId), paid: Boolean(ticket.orderId), seatNumber: ticket.seatNumber ?? 1,
        appearance: normalizeTicketAppearance(config?.ticketAppearance), title: event?.eventName || "Evento indisponível", printTitle: event?.eventName ?? "Evento",
        eventDate: event?.dateOfEvent, eventTime: event?.timeOfEvent, lotName: lot?.name,
        subtitle: event?.dateOfEvent ? event.dateOfEvent.split("-").reverse().join("/") + (event.timeOfEvent ? " · " + event.timeOfEvent : "") : undefined,
        status, usable, support: event ? organizerWhatsAppUrl(contacts.get(String(event.organizationId)), organizerWhatsAppMessage(event.eventName ?? "Evento")) : null,
        showInformation: Boolean(lot?.description || lot?.descriptionRich || event?.ticketDescription || config?.publicRules || event?.ticketDescriptionRich || config?.publicRulesRich),
        lot: lot ? content(lot.descriptionRich, lot.description ?? "") : null,
        description: content(event?.ticketDescriptionRich, event?.ticketDescription ?? ""), rules: content(config?.publicRulesRich, config?.publicRules ?? ""),
        printInformation: [lot?.name ?? "", richTextToPlain(lot?.descriptionRich) || lot?.description || "", richTextToPlain(event?.ticketDescriptionRich) || event?.ticketDescription || "", richTextToPlain(config?.publicRulesRich) || config?.publicRules || ""].filter(Boolean),
      };
    }),
    history: history.map(row => ({
      _id: String(row._id), eventId: row.eventId ? String(row.eventId) : undefined, eventName: byId.get(String(row.eventId))?.eventName,
      status: row.status, grossCents: row.grossCents, feeCents: row.feeCents, financialReview: row.financialReview,
      reviewReason: row.reviewReason, refundedCents: row.refundedCents, lastVerifiedAt: iso(row.lastVerifiedAt), createdAt: iso(row.createdAt), expiresAt: iso(row.expiresAt),
      paymentId: row.paymentId, refundState: row.refundState, refundReason: row.refundReason, netCents: row.netCents, providerFeeCents: row.providerFeeCents, releaseStatus: row.releaseStatus, releaseAt: iso(row.releaseAt),
    })),
    waiting: waiting.flatMap(row => {
      const state = guestWaitlistState(row, new Date(now));
      return state ? [{ id: String(row._id), eventId: String(row.eventId), eventName: byId.get(String(row.eventId))?.eventName, status: state.status,
        offer: state.offer ? { expiresAt: state.offer.expiresAt, priceCents: state.offer.priceCents } : null }] : [];
    }),
  } };
}
