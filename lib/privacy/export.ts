import mongoose from "mongoose";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import dbConnect from "@/lib/mongodb";
import GuestAccountDB from "@/models/GuestAccountDB";
import UserDB from "@/models/UserDB";
import SessionDB from "@/models/SessionDB";
import RSVPDB from "@/models/RSVPDB";
import ParticipationRequestDB from "@/models/ParticipationRequestDB";
import GiftItemDB from "@/models/GiftItemDB";
import EventTicketDB from "@/models/EventTicketDB";
import EventTicketOrderDB from "@/models/EventTicketOrderDB";
import TicketTransferAuditDB from "@/models/TicketTransferAuditDB";
import IndividualInvitationDB from "@/models/IndividualInvitationDB";
import OrganizationDB from "@/models/OrganizationDB";
import TicketTransferDB from "@/models/TicketTransferDB";
import TicketWaitlistDB from "@/models/TicketWaitlistDB";
import TicketGatePermissionDB from "@/models/TicketGatePermissionDB";
import OrganizationMemberDB from "@/models/OrganizationMemberDB";
import NotificationOutboxDB from "@/models/NotificationOutboxDB";
import NotificationPreferenceDB from "@/models/NotificationPreferenceDB";
import NotificationPushSubscriptionDB from "@/models/NotificationPushSubscriptionDB";
import NotificationDeliveryReceiptDB from "@/models/NotificationDeliveryReceiptDB";
import NotificationStateDB from "@/models/NotificationStateDB";
import EmailNotificationDB from "@/models/EmailNotificationDB";
import CheckoutOrderDB from "@/models/CheckoutOrderDB";
import SupportTicketDB from "@/models/SupportTicketDB";
import SupportMessageDB from "@/models/SupportMessageDB";
import PrivacyRequestDB from "@/models/PrivacyRequestDB";
import OrganizerMfaDB from "@/models/OrganizerMfaDB";

const common = ["profile", "sessions", "support", "privacy", "notificationPreferences", "notificationDevices", "notificationDelivery", "notificationState"] as const;
export const GUEST_EXPORT_SECTIONS = [...common, "responses", "participation", "gifts", "tickets", "orders", "transfers", "transferHistory", "invitations", "waitlist", "notifications"] as const;
export const ORGANIZER_EXPORT_SECTIONS = [...common, "memberships", "publicContact", "gate", "purchases", "notifications", "financialSecurity"] as const;
const objectIdCursor = /^[a-f0-9]{24}$/i;
const notificationStateCursor = /^(?:guest:[a-f0-9]{24}|organizer:[a-f0-9]{24}:[a-f0-9]{24})\|(?:request|change|rsvp|billing|support):[a-f0-9]{24}:\d{1,16}$/;
const Query = z.object({
  section: z.string().max(30).optional(),
  after: z.union([z.string().regex(objectIdCursor), z.string().max(180).regex(notificationStateCursor)]).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(100),
  ticket: z.string().regex(/^[a-f0-9]{24}$/i).optional(),
}).strict();
const headers = { "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff", "Referrer-Policy": "no-referrer" };
const projection = (fields: string) => Object.fromEntries(fields.split(" ").map(field => [field, 1]));
type Source = { collection: typeof GuestAccountDB.collection; filter: Record<string, unknown>; fields: Record<string, unknown> };

/** Explicit projections only: no bearer tokens, provider credentials, other guests, or unrestricted documents. */
export async function exportPersonalData(request: NextRequest, role: "guest" | "organizer", subject: string) {
  const params = request.nextUrl.searchParams;
  if ([...params.keys()].some(key => params.getAll(key).length > 1)) return NextResponse.json({ message: "Parâmetros de exportação inválidos." }, { status: 400, headers });
  const parsed = Query.safeParse(Object.fromEntries(params));
  if (!parsed.success) return NextResponse.json({ message: "Parâmetros de exportação inválidos." }, { status: 400, headers });
  const { section, after, limit, ticket } = parsed.data;
  if (after && (section === "notificationState"
    ? !notificationStateCursor.test(after) || !after.startsWith(role === "guest" ? `guest:${subject}|` : `organizer:${subject}:`)
    : !objectIdCursor.test(after))) return NextResponse.json({ message: "Cursor de exportação inválido." }, { status: 400, headers });
  const sections: readonly string[] = role === "guest" ? GUEST_EXPORT_SECTIONS : ORGANIZER_EXPORT_SECTIONS;
  if (!section) return NextResponse.json({ schemaVersion: 1, role, sections, pageSize: 100,
    note: "Dados próprios da conta. Registros financeiros e de auditoria necessários podem ser conservados após a exclusão conforme sua finalidade e obrigações aplicáveis." }, { headers });
  if (!sections.includes(section) && section !== "messages") return NextResponse.json({ message: "Seção de exportação inválida." }, { status: 400, headers });
  if ((section === "messages") !== Boolean(ticket)) return NextResponse.json({ message: "Informe o chamado somente para exportar suas mensagens." }, { status: 400, headers });
  await dbConnect();
  const subjectId = new mongoose.Types.ObjectId(subject);
  const account = role === "guest" ? await GuestAccountDB.findOne({ _id: subjectId, active: { $ne: false } }).select("email emailVerified").lean<{ email?: string; emailVerified?: boolean }>() : null;
  let source: Source | undefined;
  if (section === "profile") source = role === "guest"
    ? { collection: GuestAccountDB.collection, filter: { _id: subjectId }, fields: projection("_id name phone email pendingEmail emailVerified emailNotificationsEnabled googlePicture profilePicture migratedAt createdAt updatedAt") }
    : { collection: UserDB.collection, filter: { _id: subjectId, role: "organizer" }, fields: projection("_id name login phone emailVerifiedAt googleName googlePicture profilePicture marketingOptOutAt createdAt updatedAt") };
  if (section === "sessions") source = { collection: SessionDB.collection, filter: { role, subjectId, expiresAt: { $gt: new Date() } }, fields: projection("_id createdAt expiresAt authenticatedAt financialMfaVerifiedAt") };
  if (section === "privacy") source = { collection: PrivacyRequestDB.collection, filter: { role, subjectId }, fields: projection("_id status reasons requestedAt completedAt") };
  if (section === "support") source = { collection: SupportTicketDB.collection, filter: { requesterRole: role, requesterId: subjectId }, fields: projection("_id subject message answer status createdAt updatedAt") };
  const recipientKey = role === "guest" ? `guest:${subjectId}` : new RegExp(`^organizer:${subjectId}:`);
  if (section === "notificationPreferences") source = { collection: NotificationPreferenceDB.collection, filter: { role, subjectId }, fields: projection("_id organizationId channels categories quietHours groupByEvent createdAt updatedAt") };
  if (section === "notificationDevices") source = { collection: NotificationPushSubscriptionDB.collection, filter: { role, subjectId }, fields: projection("_id organizationId deviceName enabledAt lastSentAt disabledAt expiresAt createdAt updatedAt") };
  if (section === "notificationDelivery") source = { collection: NotificationDeliveryReceiptDB.collection, filter: { recipientKey }, fields: projection("_id channel notificationId outcome attemptedAt expiresAt") };
  if (section === "notificationState") source = { collection: NotificationStateDB.collection, filter: { recipientKey }, fields: projection("_id notificationId readAt archivedAt createdAt updatedAt") };
  if (section === "messages") {
    const ticketId = new mongoose.Types.ObjectId(ticket!);
    if (!await SupportTicketDB.exists({ _id: ticketId, requesterRole: role, requesterId: subjectId })) return NextResponse.json({ message: "Chamado não encontrado." }, { status: 404, headers });
    source = { collection: SupportMessageDB.collection, filter: { ticketId }, fields: projection("_id ticketId senderRole text sentAt") };
  }
  if (role === "guest") {
    if (section === "responses") source = { collection: RSVPDB.collection, filter: { accountId: subjectId }, fields: projection("_id eventId name phone status companionCount childCompanionCount answers createdAt updatedAt") };
    if (section === "participation") source = { collection: ParticipationRequestDB.collection, filter: { accountId: subjectId }, fields: projection("_id eventId guestName phone status createdAt updatedAt") };
    if (section === "tickets") source = { collection: EventTicketDB.collection, filter: { $or: [{ accountId: subjectId }, { holderAccountId: subjectId }] }, fields: projection("_id eventId lotId orderId seatNumber status checkedInAt createdAt updatedAt") };
    if (section === "orders") source = { collection: EventTicketOrderDB.collection, filter: { accountId: subjectId }, fields: projection("_id eventId lotId ticketIds quantity unitPriceCents grossCents mode status paymentId approvedAt refundState refundRequestedAt refundConfirmedAt refundedCents createdAt updatedAt") };
    if (section === "transfers") source = { collection: TicketTransferDB.collection, filter: { $or: [{ fromAccountId: subjectId }, { toAccountId: subjectId }] }, fields: projection("_id ticketId eventId state expiresAt acceptedAt createdAt updatedAt") };
    if (section === "transferHistory") source = { collection: TicketTransferAuditDB.collection, filter: { $or: [{ fromAccountId: subjectId }, { toAccountId: subjectId }] }, fields: projection("_id ticketId eventId acceptedAt createdAt") };
    if (section === "invitations") source = { collection: IndividualInvitationDB.collection, filter: account?.emailVerified && account.email ? { email: account.email } : { _id: { $in: [] } }, fields: projection("_id eventId expiresAt revokedAt createdAt updatedAt") };
    if (section === "waitlist") source = { collection: TicketWaitlistDB.collection, filter: { accountId: subjectId }, fields: projection("_id eventId status joinedAt notifiedAt offerId offerLotId offerPriceCents offerMode offeredAt offerExpiresAt offerAcceptedAt offerReleasedAt offerTicketId offerOrderId createdAt updatedAt") };
    if (section === "notifications") source = { collection: EmailNotificationDB.collection, filter: { $or: [{ accountId: subjectId }, ...(account?.emailVerified && account.email ? [{ accountId: null, email: account.email }] : [])] }, fields: projection("_id eventId email guestName type status attemptedAt createdAt updatedAt") };
    if (section === "gifts") {
      const owned = (field: string) => ({ $filter: { input: { $ifNull: ["$" + field, []] }, as: "entry", cond: { $eq: ["$$entry.accountId", subjectId] } } });
      source = { collection: GiftItemDB.collection, filter: { $or: [{ "reservations.accountId": subjectId }, { "receivedFrom.accountId": subjectId }] }, fields: { ...projection("_id eventId name"), reservations: owned("reservations"), receivedFrom: owned("receivedFrom") } };
    }
  } else {
    if (section === "financialSecurity") source = { collection: OrganizerMfaDB.collection, filter: { subjectId }, fields: projection("_id state enrolledAt lastVerifiedAt createdAt updatedAt") };
    if (section === "memberships") source = { collection: OrganizationMemberDB.collection, filter: { userId: subjectId }, fields: projection("_id organizationId role active createdAt updatedAt") };
    if (section === "publicContact") source = { collection: OrganizationDB.collection, filter: { publicContactUserId: subjectId }, fields: projection("_id name active updatedAt") };
    if (section === "gate") source = { collection: TicketGatePermissionDB.collection, filter: { userId: subjectId }, fields: projection("_id organizationId eventId active expiresAt createdAt updatedAt") };
    if (section === "purchases") source = { collection: CheckoutOrderDB.collection, filter: { buyerId: subjectId }, fields: projection("_id organizationId planName amountCents currency mode kind purchaseContext paymentState payerEmail createdAt updatedAt") };
    if (section === "notifications") source = { collection: NotificationOutboxDB.collection, filter: { recipientUserId: subjectId }, fields: projection("_id type category mode status scheduledAt sentAt createdAt updatedAt") };
  }
  if (!source) return NextResponse.json({ message: "Seção de exportação inválida." }, { status: 400, headers });
  const cursor = after ? section === "notificationState" ? after : new mongoose.Types.ObjectId(after) : undefined;
  const filter = cursor ? { $and: [source.filter, { _id: { $gt: cursor } }] } : source.filter;
  const records = await source.collection.find(filter, { projection: source.fields, sort: { _id: 1 }, limit: limit + 1 }).toArray();
  const more = records.length > limit;
  const rows = records.slice(0, limit);
  return NextResponse.json({ schemaVersion: 1, role, section, rows, next: more ? String(rows.at(-1)!._id) : null }, { headers });
}
