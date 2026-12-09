import mongoose, { type ClientSession } from "mongoose";
import dbConnect from "@/lib/mongodb";
import PrivacyAssetDeletionDB from "@/models/PrivacyAssetDeletionDB";
import { withDbTransaction } from "@/lib/db-transaction";
import { revokeSubjectSessions } from "@/lib/session";
import { recordAudit } from "@/lib/audit";
import { enqueueProfilePhotoCleanup } from "@/lib/privacy-asset-cleanup";
import { holderFilter } from "@/lib/ticketing/holder";
import { releaseGuestWaitlistOffers } from "@/lib/ticketing/waitlist";
import GuestAccountDB from "@/models/GuestAccountDB";
import UserDB from "@/models/UserDB";
import SessionDB from "@/models/SessionDB";
import GuestOtpDB from "@/models/GuestOtpDB";
import GoogleOAuthFlowDB from "@/models/GoogleOAuthFlowDB";
import RSVPDB from "@/models/RSVPDB";
import ParticipationRequestDB from "@/models/ParticipationRequestDB";
import IndividualInvitationDB from "@/models/IndividualInvitationDB";
import RSVPChangeNotificationDB from "@/models/RSVPChangeNotificationDB";
import GiftItemDB from "@/models/GiftItemDB";
import TicketWaitlistDB from "@/models/TicketWaitlistDB";
import TicketTransferDB from "@/models/TicketTransferDB";
import TicketMailDB from "@/models/TicketMailDB";
import EventTicketDB from "@/models/EventTicketDB";
import EventTicketOrderDB from "@/models/EventTicketOrderDB";
import EmailNotificationDB from "@/models/EmailNotificationDB";
import NotificationOutboxDB from "@/models/NotificationOutboxDB";
import NotificationPreferenceDB from "@/models/NotificationPreferenceDB";
import NotificationPushSubscriptionDB from "@/models/NotificationPushSubscriptionDB";
import NotificationDeliveryReceiptDB from "@/models/NotificationDeliveryReceiptDB";
import NotificationStateDB from "@/models/NotificationStateDB";
import SupportTicketDB from "@/models/SupportTicketDB";
import SupportMessageDB from "@/models/SupportMessageDB";
import OrganizationDB from "@/models/OrganizationDB";
import OrganizationMemberDB from "@/models/OrganizationMemberDB";
import EventDB from "@/models/EventDB";
import InvitationDraftDB from "@/models/InvitationDraftDB";
import SubscriptionDB from "@/models/SubscriptionDB";
import CheckoutOrderDB from "@/models/CheckoutOrderDB";
import CheckoutChargeDB from "@/models/CheckoutChargeDB";
import TicketSellerDB from "@/models/TicketSellerDB";
import TicketSellerOAuthDB from "@/models/TicketSellerOAuthDB";
import TicketGatePermissionDB from "@/models/TicketGatePermissionDB";
import PrivacyRequestDB from "@/models/PrivacyRequestDB";
import OrganizerMfaDB from "@/models/OrganizerMfaDB";
import OrganizerMfaChallengeDB from "@/models/OrganizerMfaChallengeDB";

export class PrivacyAccountMissingError extends Error {}
export const PRIVACY_REASONS: Record<string, string> = {
  active_tickets: "Há ingressos reservados ou válidos. Utilize, transfira ou resolva esses ingressos antes de encerrar a conta.",
  active_payments: "Há pagamentos, reembolsos ou contestações em andamento. Resolva essas operações antes de encerrar a conta.",
  active_transfers: "Há uma transferência de ingresso em andamento. Conclua ou revogue a transferência.",
  published_events: "Você é o último proprietário de uma organização com eventos publicados. Transfira a responsabilidade ou encerre a publicação pelos controles do evento.",
  active_members: "Uma organização depende do seu acesso como último proprietário. Transfira a propriedade antes de encerrar a conta.",
  active_subscription: "Há uma assinatura ou créditos válidos da organização. Resolva o contrato com o atendimento antes de encerrar a conta.",
};
export type PrivacyDeletionResult = { deleted: boolean; requestId: string; reasons: string[]; notice?: { email: string; name: string } };

async function recordRequest(role: "guest" | "organizer", subjectId: mongoose.Types.ObjectId, reasons: string[], session: ClientSession, organizationId?: mongoose.Types.ObjectId) {
  const now = new Date();
  const request = await PrivacyRequestDB.findOneAndUpdate({ role, subjectId }, {
    $set: { status: reasons.length ? "pending" : "completed", reasons, completedAt: reasons.length ? null : now, organizationId: organizationId ?? null },
    $setOnInsert: { requestedAt: now },
  }, { upsert: true, new: true, runValidators: true, session });
  if (!request) throw new Error("Privacy request could not be recorded");
  return { deleted: reasons.length === 0, requestId: String(request._id), reasons: reasons.map(reason => PRIVACY_REASONS[reason]) };
}

async function deleteSupport(role: "guest" | "organizer", subjectId: mongoose.Types.ObjectId, session: ClientSession) {
  const tickets = await SupportTicketDB.find({ requesterRole: role, requesterId: subjectId }).select("_id").session(session).lean();
  await SupportMessageDB.deleteMany({ ticketId: { $in: tickets.map(ticket => ticket._id) } }, { session });
  await SupportTicketDB.deleteMany({ requesterRole: role, requesterId: subjectId }, { session });
}

async function deleteIdentityTransients(role: "guest" | "organizer", subjectId: mongoose.Types.ObjectId, emails: string[], session: ClientSession) {
  const sessions = await SessionDB.find({ role, subjectId }).select("_id").session(session).lean();
  await GoogleOAuthFlowDB.deleteMany({ linkSessionId: { $in: sessions.map(row => String(row._id)) } }, { session });
  const purposes = role === "guest" ? ["login", "verification", "recovery", "rsvp", "suspended_guest_support"] : ["organizer_login", "suspended_organizer_support"];
  if (emails.length) await GuestOtpDB.deleteMany({ email: { $in: emails }, purpose: { $in: purposes } }, { session });
  await revokeSubjectSessions(role, subjectId, session);
  const recipientKey = role === "guest" ? `guest:${subjectId}` : new RegExp(`^organizer:${subjectId}:`);
  await NotificationPreferenceDB.deleteMany({ role, subjectId }, { session });
  await NotificationPushSubscriptionDB.deleteMany({ role, subjectId }, { session });
  await NotificationDeliveryReceiptDB.deleteMany({ recipientKey }, { session });
  await NotificationStateDB.deleteMany({ recipientKey }, { session });
  await deleteSupport(role, subjectId, session);
}

export async function deleteGuestPersonalData(subject: string): Promise<PrivacyDeletionResult> {
  await dbConnect();
  await Promise.all([PrivacyRequestDB.init(), PrivacyAssetDeletionDB.init()]);
  const subjectId = new mongoose.Types.ObjectId(subject);
  return withDbTransaction(async session => {
    const account = await GuestAccountDB.findOneAndUpdate({ _id: subjectId, active: { $ne: false } }, { $inc: { privacyGuard: 1 } }, { session, new: true })
      .select("phone name email emailVerified pendingEmail profilePicture");
    if (!account) throw new PrivacyAccountMissingError();
    const reasons: string[] = [];
    if (await EventTicketDB.exists({ ...holderFilter(subjectId), status: { $in: ["reserved", "issued"] } }).session(session)) reasons.push("active_tickets");
    if (await EventTicketOrderDB.exists({ accountId: subjectId, $or: [{ status: { $in: ["creating", "pending", "review", "in_mediation"] } }, { financialReview: true }, { refundState: { $in: ["requested", "submitting", "review"] } }] }).session(session)) reasons.push("active_payments");
    if (await TicketTransferDB.exists({ $or: [{ fromAccountId: subjectId }, { toAccountId: subjectId }], state: "pending", expiresAt: { $gt: new Date() } }).session(session)) reasons.push("active_transfers");
    if (reasons.length) return recordRequest("guest", subjectId, reasons, session);
    const responses = await RSVPDB.find({ accountId: subjectId }).select("_id eventId").session(session).lean();
    const eventIds = responses.map(row => row.eventId);
    await IndividualInvitationDB.deleteMany({ $or: [{ guestId: { $in: responses.map(row => row._id) } }, ...(account.emailVerified === true && account.email ? [{ email: account.email }] : [])] }, { session });
    await GiftItemDB.updateMany({ $or: [{ "reservations.accountId": subjectId }, { "receivedFrom.accountId": subjectId }] },
      { $pull: { reservations: { accountId: subjectId }, receivedFrom: { accountId: subjectId } } }, { session });
    await RSVPChangeNotificationDB.deleteMany({ $or: [{ accountId: subjectId }, ...(account.phone ? [{ accountId: null, phone: account.phone, eventId: { $in: eventIds } }] : [])] }, { session });
    await RSVPDB.deleteMany({ accountId: subjectId }, { session });
    await ParticipationRequestDB.deleteMany({ accountId: subjectId }, { session });
    await releaseGuestWaitlistOffers(subjectId, session);
    await TicketWaitlistDB.deleteMany({ accountId: subjectId }, { session });
    await TicketTransferDB.updateMany({ $or: [{ fromAccountId: subjectId }, { toAccountId: subjectId }], state: "pending" }, { $set: { state: "revoked" } }, { session });
    await TicketMailDB.updateMany({ recipientKind: "guest", recipientId: subjectId }, { $set: { status: "suppressed", claimToken: null, leaseUntil: null } }, { session });
    await EmailNotificationDB.updateMany({ $or: [{ accountId: subjectId }, ...(account.emailVerified === true && account.email ? [{ accountId: null, email: account.email }] : [])] }, {
      $set: { status: "skipped", email: "", guestName: "", guestPhone: "", error: "" },
    }, { session });
    await deleteIdentityTransients("guest", subjectId, account.emailVerified === true && account.email ? [account.email] : [], session);
    await enqueueProfilePhotoCleanup(subject, account.profilePicture, session);
    await GuestAccountDB.deleteOne({ _id: subjectId }, { session });
    const result = await recordRequest("guest", subjectId, [], session);
    return { ...result, ...(account.email && account.emailVerified === true ? { notice: { email: account.email, name: account.name ?? "" } } : {}) };
  });
}

export async function deleteOrganizerPersonalData(subject: string, currentOrganization: string): Promise<PrivacyDeletionResult> {
  await dbConnect();
  await Promise.all([PrivacyRequestDB.init(), PrivacyAssetDeletionDB.init()]);
  const subjectId = new mongoose.Types.ObjectId(subject), organizationId = new mongoose.Types.ObjectId(currentOrganization);
  return withDbTransaction(async session => {
    const user = await UserDB.findOneAndUpdate({ _id: subjectId, role: "organizer", active: true }, { $inc: { privacyGuard: 1 } }, { session, new: true })
      .select("login profilePicture");
    if (!user) throw new PrivacyAccountMissingError();
    const memberships = await OrganizationMemberDB.find({ userId: subjectId, active: true }).select("organizationId role").session(session).lean();
    const closingOrganizations: mongoose.Types.ObjectId[] = [];
    const reasons = new Set<string>();
    if (await CheckoutOrderDB.exists({ buyerId: subjectId, paymentState: { $in: ["checkout_created", "awaiting_payment", "processing", "disputed", "in_mediation", "reconciliation_required"] } }).session(session)) reasons.add("active_payments");
    for (const membership of memberships) {
      if (membership.role !== "owner") continue;
      const id = membership.organizationId;
      await OrganizationDB.updateOne({ _id: id, active: true }, { $inc: { eventQuotaGuard: 1 } }, { session });
      if (await OrganizationMemberDB.exists({ organizationId: id, userId: { $ne: subjectId }, role: "owner", active: true }).session(session)) continue;
      closingOrganizations.push(id);
      if (await OrganizationMemberDB.exists({ organizationId: id, userId: { $ne: subjectId }, active: true }).session(session)) reasons.add("active_members");
      if (await EventDB.exists({ organizationId: id, published: true, archivedAt: null }).session(session)) reasons.add("published_events");
      if (await SubscriptionDB.exists({ organizationId: id, revokedAt: null, $or: [{ expiresAt: { $gt: new Date() }, status: { $nin: ["cancelled", "expired", "inactive"] } }, { providerSubscriptionState: { $in: ["authorized", "pending", "paused"] } }] }).session(session)) reasons.add("active_subscription");
      if (await CheckoutChargeDB.exists({ organizationId: id, status: "approved", $expr: { $gt: ["$packageCreditGrant", "$packageCreditConsumed"] }, $or: [{ validUntil: null }, { validUntil: { $gt: new Date() } }] }).session(session)) reasons.add("active_subscription");
      if (await CheckoutOrderDB.exists({ organizationId: id, paymentState: { $in: ["checkout_created", "awaiting_payment", "processing", "disputed", "in_mediation", "reconciliation_required"] } }).session(session)) reasons.add("active_payments");
      if (await EventTicketOrderDB.exists({ organizationId: id, $or: [{ status: { $in: ["creating", "pending", "review", "in_mediation"] } }, { financialReview: true }, { refundState: { $in: ["requested", "submitting", "review"] } }, { status: "approved", releaseStatus: { $ne: "released" } }] }).session(session)) reasons.add("active_payments");
      // Query by organization through the event link; never cancel tickets to make a deletion eligible.
      const eventIds = await EventDB.find({ organizationId: id }).select("_id").session(session).lean();
      if (await EventTicketDB.exists({ eventId: { $in: eventIds.map(event => event._id) }, status: { $in: ["issued", "reserved"] } }).session(session)) reasons.add("active_tickets");
    }
    if (reasons.size) return recordRequest("organizer", subjectId, [...reasons], session, organizationId);
    await OrganizationDB.updateMany({ publicContactUserId: subjectId }, { $set: { publicContactUserId: null } }, { session });
    for (const id of closingOrganizations) {
      await InvitationDraftDB.deleteMany({ organizationId: id }, { session });
      await OrganizationDB.updateOne({ _id: id }, { $set: { active: false, name: "Organização encerrada", publicContactUserId: null } }, { session });
      // Keep financial identities/records for reconciliation and legal retention; revoke bearer credentials.
      await TicketSellerDB.updateMany({ organizationId: id }, { $unset: { tokenEncrypted: 1, refreshEncrypted: 1 }, $set: { refreshNeedsReconnect: true } }, { session });
      await TicketSellerOAuthDB.deleteMany({ organizationId: id }, { session });
    }
    await OrganizationMemberDB.deleteMany({ userId: subjectId }, { session });
    await InvitationDraftDB.updateMany({ updatedBy: subjectId }, { $set: { updatedBy: null } }, { session });
    await TicketGatePermissionDB.updateMany({ userId: subjectId }, { $set: { active: false, expiresAt: new Date() } }, { session });
    await NotificationOutboxDB.updateMany({ recipientUserId: subjectId }, { $set: { status: "suppressed", payload: {}, claimToken: null, leaseUntil: null, reason: "Conta encerrada", error: "", messageId: null } }, { session });
    await OrganizerMfaDB.deleteMany({ subjectId }, { session });
    await OrganizerMfaChallengeDB.deleteMany({ subjectId }, { session });
    await TicketSellerOAuthDB.deleteMany({ userId: subjectId }, { session });
    await deleteIdentityTransients("organizer", subjectId, user.login ? [user.login] : [], session);
    await enqueueProfilePhotoCleanup(subject, user.profilePicture, session);
    await recordAudit({ actorId: subjectId, role: "organizer", organizationId, resourceId: subjectId, action: "organizer.privacy_delete" }, session);
    await UserDB.deleteOne({ _id: subjectId, role: "organizer" }, { session });
    return recordRequest("organizer", subjectId, [], session, organizationId);
  });
}
