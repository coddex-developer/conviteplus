import assert from "node:assert/strict";
import { test } from "node:test";
import { createHash } from "node:crypto";
import mongoose from "mongoose";
import nextServer from "next/server.js";
import { securityModuleLoader } from "../helpers/security-module-loader.mjs";
import { contractTestDependencies } from "../helpers/api-contract.mjs";
const { NextRequest, NextResponse } = nextServer;
const origin = "https://conviteplus.test";
let notices = 0;
const load = securityModuleLoader({
  "lib/mongodb.ts": { default: async () => mongoose, __esModule: true },
  "shared/http/contract.ts": contractTestDependencies(),
  "lib/guest-email.ts": { sendGuestAccountDeletedEmail: async () => { notices++; } },
});
const model = name => load("models/" + name + ".ts").default;
const id = () => new mongoose.Types.ObjectId();
const hash = token => createHash("sha256").update(token).digest("hex");
const now = () => new Date();
const request = (path, cookie, method = "GET", body) => new NextRequest(origin + path, {
  method, headers: { Cookie: cookie, ...(method === "GET" ? {} : { Origin: origin, "Content-Type": "application/json" }) },
  ...(body ? { body: JSON.stringify(body) } : {}),
});

test("Mongo privacy: own export, cross-account denial, guarded deletion, obligations and transaction rollback", { timeout: 120000 }, async () => {
  const uri = process.env.TICKETING_CI_MONGO_URI;
  assert.ok(uri, "Set TICKETING_CI_MONGO_URI to the disposable localhost replica set");
  const target = new URL(uri);
  assert.equal(target.protocol, "mongodb:"); assert.equal(target.hostname, "127.0.0.1"); assert.equal(target.port, "27017");
  assert.equal(target.username, ""); assert.equal(target.password, ""); assert.equal(target.pathname, "/"); assert.equal(target.searchParams.get("replicaSet"), "rs0");
  for (const key of target.searchParams.keys()) assert.ok(["replicaSet", "directConnection"].includes(key));
  const previousJwt = process.env.JWT_SECRET;
  process.env.JWT_SECRET = "synthetic-privacy-only-jwt-secret-32-bytes";
  await mongoose.connect(uri, { dbName: "privacy_ci_" + id(), serverSelectionTimeoutMS: 10000 });
  try {
    const models = ["GuestAccountDB", "UserDB", "SessionDB", "GuestOtpDB", "GoogleOAuthFlowDB", "RSVPDB", "ParticipationRequestDB", "IndividualInvitationDB", "RSVPChangeNotificationDB", "GiftItemDB", "TicketWaitlistDB", "TicketTransferDB", "TicketMailDB", "EventTicketDB", "EventTicketOrderDB", "EmailNotificationDB", "NotificationOutboxDB", "NotificationSettingDB", "FeatureFlagDB", "SupportTicketDB", "SupportMessageDB", "OrganizationDB", "OrganizationMemberDB", "EventDB", "SubscriptionDB", "CheckoutOrderDB", "CheckoutChargeDB", "TicketSellerDB", "TicketSellerOAuthDB", "TicketGatePermissionDB", "PrivacyRequestDB", "PrivacyAssetDeletionDB", "AuditLogDB"];
    for (const name of models) { await model(name).createCollection(); await model(name).init(); }
    const Guest = model("GuestAccountDB"), User = model("UserDB"), Session = model("SessionDB"), ResponseModel = model("RSVPDB"), Ticket = model("EventTicketDB"), Order = model("EventTicketOrderDB"), Privacy = model("PrivacyRequestDB"), Org = model("OrganizationDB"), Member = model("OrganizationMemberDB"), Event = model("EventDB"), Audit = model("AuditLogDB");
    const a = id(), b = id(), eventA = id(), eventB = id(), userA = id(), userB = id(), orgA = id(), orgB = id();
    const guestCookieA = "conviteplus_guest_session=" + "A".repeat(43), guestCookieB = "conviteplus_guest_session=" + "B".repeat(43);
    const organizerCookieA = "conviteplus_organizer_session=" + "C".repeat(43), organizerCookieB = "conviteplus_organizer_session=" + "D".repeat(43);
    await Guest.create([{ _id: a, name: "Guest A", phone: "11999990001", email: "guest-a@example.invalid", emailVerified: true, googleSub: "PRIVATE_GOOGLE_A" }, { _id: b, name: "Guest B", phone: "11999990002", email: "guest-b@example.invalid", emailVerified: true }]);
    await User.create([{ _id: userA, role: "organizer", login: "organizer-a@example.invalid", name: "Organizer A", emailVerifiedAt: now() }, { _id: userB, role: "organizer", login: "organizer-b@example.invalid", name: "Organizer B", emailVerifiedAt: now() }]);
    await Org.create([{ _id: orgA, name: "Organization A", publicContactUserId: userA }, { _id: orgB, name: "Organization B" }]);
    await Member.create([{ organizationId: orgA, userId: userA, role: "owner" }, { organizationId: orgB, userId: userB, role: "owner" }]);
    for (const [role, subjectId, organizationId, token] of [["guest", a, undefined, "A"], ["guest", b, undefined, "B"], ["organizer", userA, orgA, "C"], ["organizer", userB, orgB, "D"]]) {
      await Session.create({ role, subjectId, organizationId, tokenHash: hash(token.repeat(43)), authenticatedAt: now(), expiresAt: new Date(Date.now() + 3600000) });
    }
    await ResponseModel.create([{ eventId: eventA, accountId: a, name: "Guest A", phone: "11999990001", status: "confirmed", answers: { personal: "ANSWER_A" } }, { eventId: eventB, accountId: a, name: "Guest A", phone: "11999990001", status: "maybe" }, { eventId: eventA, accountId: b, name: "Guest B", phone: "11999990002", status: "confirmed", answers: { personal: "DO_NOT_EXPORT_B" } }]);
    const gift = await model("GiftItemDB").create({ eventId: eventA, name: "Shared gift", quantity: 2, reservations: [{ accountId: a, guestName: "Guest A" }, { accountId: b, guestName: "Guest B" }], receivedFrom: [{ accountId: b, guestName: "Guest B" }], received: 1 });
    const supportA = await model("SupportTicketDB").create({ requesterRole: "guest", requesterId: a, subject: "A subject", message: "A question" });
    const supportB = await model("SupportTicketDB").create({ requesterRole: "guest", requesterId: b, subject: "B subject", message: "PRIVATE_SUPPORT_B" });
    await model("SupportMessageDB").create([{ ticketId: supportA._id, senderRole: "admin", requestId: "a", text: "A reply", sentAt: now() }, { ticketId: supportB._id, senderRole: "guest", requestId: "b", text: "PRIVATE_MESSAGE_B", sentAt: now() }]);
    const guest = load("app/api/guest/account/route.ts"), organizer = load("app/api/organizador/conta/privacidade/route.ts");
    const first = await guest.GET(request("/api/guest/account?section=responses&limit=1", guestCookieA)); assert.equal(first.status, 200);
    const firstPage = await first.json(); assert.equal(firstPage.rows.length, 1); assert.ok(firstPage.next);
    const secondPage = await (await guest.GET(request("/api/guest/account?section=responses&limit=1&after=" + firstPage.next, guestCookieA))).json();
    assert.equal(secondPage.rows.length, 1); assert.equal(secondPage.next, null);
    assert.doesNotMatch(JSON.stringify([firstPage,secondPage]), /DO_NOT_EXPORT_B|Guest B|PRIVATE_GOOGLE/);
    const ownGift = await (await guest.GET(request("/api/guest/account?section=gifts", guestCookieA))).json();
    assert.equal(ownGift.rows[0].reservations.length, 1); assert.equal(ownGift.rows[0].receivedFrom.length, 0); assert.doesNotMatch(JSON.stringify(ownGift), /Guest B/);
    const profile = await (await guest.GET(request("/api/guest/account?section=profile", guestCookieA))).json(); assert.doesNotMatch(JSON.stringify(profile), /googleSub|PRIVATE_GOOGLE|tokenHash/);
    assert.equal((await guest.GET(request("/api/guest/account?section=profile&accountId=" + b, guestCookieA))).status, 400);
    assert.equal((await guest.GET(request("/api/guest/account?section=responses&after[$ne]=x", guestCookieA))).status, 400);
    assert.equal((await guest.GET(request("/api/guest/account?section=responses&limit=101", guestCookieA))).status, 400);
    assert.equal((await guest.GET(request("/api/guest/account?section=messages&ticket=" + supportB._id, guestCookieA))).status, 404);
    const messages = await (await guest.GET(request("/api/guest/account?section=messages&ticket=" + supportA._id, guestCookieA))).json(); assert.equal(messages.rows[0].text, "A reply");
    assert.equal((await guest.GET(request("/api/guest/account", organizerCookieA))).status, 401);
    const membershipExport = await (await organizer.GET(request("/api/organizador/conta/privacidade?section=memberships", organizerCookieA))).json();
    assert.equal(membershipExport.rows.length, 1); assert.equal(membershipExport.rows[0].organizationId, String(orgA));
    const otherProfile = await (await organizer.GET(request("/api/organizador/conta/privacidade?section=profile", organizerCookieB))).json(); assert.equal(otherProfile.rows[0].login, "organizer-b@example.invalid");
    await Session.collection.updateMany({ subjectId: a }, { $set: { authenticatedAt: new Date(Date.now() - 16 * 60000) } });
    const stale = await guest.GET(request("/api/guest/account", guestCookieA)); assert.equal(stale.status, 401); assert.equal((await stale.json()).code, "REAUTHENTICATION_REQUIRED");
    await Session.collection.updateMany({ subjectId: a }, { $unset: { authenticatedAt: 1 } });
    assert.equal((await guest.GET(request("/api/guest/account", guestCookieA))).status, 401, "legacy creation time alone cannot establish a recent login");
    await Session.collection.updateMany({ subjectId: a }, { $set: { authenticatedAt: now() } });

    await model("GuestOtpDB").create([{ email: "guest-b@example.invalid", purpose: "login", codeHash: "private-hash", expiresAt: new Date(Date.now()+600000) }, { email: "guest-b@example.invalid", purpose: "organizer_login", codeHash: "other-role", expiresAt: new Date(Date.now()+600000) }]);
    await model("EmailNotificationDB").create({ eventId: eventA, guestName: "Guest B", email: "guest-b@example.invalid", type: "broadcast", status: "sent", dedupeKey: "b-notice" });
    const historicalOrder = id();
    await Order.collection.insertOne({ _id: historicalOrder, eventId: eventA, organizationId: orgA, accountId: b, status: "refunded", refundState: "confirmed", grossCents: 1000, refundedCents: 1000, checkoutSlot: false, mode: "test" });
    const deletionB = await guest.DELETE(request("/api/guest/account", guestCookieB, "DELETE", { confirmation: "EXCLUIR" })); assert.equal(deletionB.status, 200); assert.equal((await deletionB.json()).deleted, true);
    assert.equal(await Guest.countDocuments({ _id: b }), 0); assert.equal(await Session.countDocuments({ subjectId: b }), 0); assert.equal(await ResponseModel.countDocuments({ accountId: b }), 0);
    assert.equal(await Guest.countDocuments({ _id: a }), 1); assert.equal(await ResponseModel.countDocuments({ accountId: a }), 2);
    assert.equal(await model("GuestOtpDB").countDocuments({ email: "guest-b@example.invalid", purpose: "login" }), 0); assert.equal(await model("GuestOtpDB").countDocuments({ email: "guest-b@example.invalid", purpose: "organizer_login" }), 1);
    assert.equal(await model("SupportMessageDB").countDocuments({ ticketId: supportB._id }), 0); assert.equal(await model("SupportMessageDB").countDocuments({ ticketId: supportA._id }), 1);
    assert.equal((await model("GiftItemDB").findById(gift._id).lean()).received, 1, "deleting a name must not change the received gift count");
    assert.equal((await Order.findById(historicalOrder).lean()).grossCents, 1000, "financial history is preserved");
    assert.equal((await model("EmailNotificationDB").findOne({ dedupeKey: "b-notice" }).lean()).email, "");
    assert.equal(notices, 1);

    const activeTicket = await Ticket.create({ eventId: eventA, accountId: a, status: "issued", tokenHash: hash("synthetic-ticket") });
    assert.equal(activeTicket.holderAccountId, null, "legacy tickets retain their original holder when no transfer exists");
    const held = await guest.DELETE(request("/api/guest/account", guestCookieA, "DELETE", { confirmation: "EXCLUIR" })); assert.equal(held.status, 202); assert.equal((await held.json()).deleted, false);
    assert.equal(await Guest.countDocuments({ _id: a }), 1); assert.equal((await Ticket.findById(activeTicket._id).lean()).status, "issued");
    assert.equal((await Privacy.findOne({ role: "guest", subjectId: a }).lean()).status, "pending");
    await Ticket.updateOne({ _id: activeTicket._id }, { $set: { status: "cancelled" } });
    const originalRequestWrite = Privacy.findOneAndUpdate;
    Privacy.findOneAndUpdate = function (filter, update, ...rest) {
      if (filter.role === "guest" && update.$set.status === "completed") throw new Error("synthetic privacy receipt failure");
      return originalRequestWrite.call(this, filter, update, ...rest);
    };
    try { assert.equal((await guest.DELETE(request("/api/guest/account", guestCookieA, "DELETE", { confirmation: "EXCLUIR" }))).status, 500); }
    finally { Privacy.findOneAndUpdate = originalRequestWrite; }
    assert.equal(await Guest.countDocuments({ _id: a }), 1); assert.equal(await ResponseModel.countDocuments({ accountId: a }), 2); assert.equal(await Session.countDocuments({ subjectId: a }), 1);

    await Event.collection.insertOne({ _id: eventA, organizationId: orgA, published: true, archivedAt: null, eventName: "Published obligation" });
    const heldOrg = await organizer.DELETE(request("/api/organizador/conta/privacidade", organizerCookieA, "DELETE", { confirmation: "EXCLUIR" })); assert.equal(heldOrg.status, 202);
    assert.equal((await Event.findById(eventA).lean()).published, true); assert.equal((await Org.findById(orgA).lean()).active, true);
    await Event.updateOne({ _id: eventA }, { $set: { published: false } });
    const originalAuditSave = Audit.prototype.save;
    Audit.prototype.save = async function () { throw new Error("synthetic audit failure"); };
    try { assert.equal((await organizer.DELETE(request("/api/organizador/conta/privacidade", organizerCookieA, "DELETE", { confirmation: "EXCLUIR" }))).status, 500); }
    finally { Audit.prototype.save = originalAuditSave; }
    assert.equal(await User.countDocuments({ _id: userA }), 1); assert.equal((await Org.findById(orgA).lean()).active, true); assert.equal(await Member.countDocuments({ userId: userA }), 1);
    const removedOrg = await organizer.DELETE(request("/api/organizador/conta/privacidade", organizerCookieA, "DELETE", { confirmation: "EXCLUIR" })); assert.equal(removedOrg.status, 200);
    assert.equal(await User.countDocuments({ _id: userA }), 0); assert.equal(await Session.countDocuments({ subjectId: userA }), 0); assert.equal((await Org.findById(orgA).lean()).active, false);
    assert.equal(await User.countDocuments({ _id: userB }), 1); assert.equal((await Org.findById(orgB).lean()).active, true);
    assert.equal(await Audit.countDocuments({ action: "organizer.privacy_delete", actorId: userA }), 1);

    // A real transaction holds the same account write guard used by paid/free tickets and transfers.
    const c = await Guest.create({ name: "Concurrent guest", email: "concurrent@example.invalid", emailVerified: true });
    let signal, release;
    const locked = new Promise(resolve => { signal = resolve; });
    const proceed = new Promise(resolve => { release = resolve; });
    const { withDbTransaction } = load("lib/db-transaction.ts"), { lockGuestForWrite } = load("lib/privacy/guard.ts"), { deleteGuestPersonalData } = load("lib/privacy/delete.ts");
    const issuance = withDbTransaction(async session => {
      assert.equal(await lockGuestForWrite(c._id, session), true); signal(); await proceed;
      await new Ticket({ eventId: eventB, accountId: c._id, status: "issued", tokenHash: hash("concurrent-ticket") }).save({ session });
    });
    await locked;
    const deletion = deleteGuestPersonalData(String(c._id)); release(); await issuance;
    assert.equal((await deletion).deleted, false); assert.equal(await Guest.countDocuments({ _id: c._id }), 1); assert.equal(await Ticket.countDocuments({ accountId: c._id, status: "issued" }), 1);

    const originalHolder = await Guest.create({ name: "Previous holder", email: "previous-holder@example.invalid", emailVerified: true });
    const newHolder = await Guest.create({ name: "Current holder", email: "current-holder@example.invalid", emailVerified: true });
    const transferred = await Ticket.create({ eventId: eventB, accountId: originalHolder._id, holderAccountId: newHolder._id, status: "issued", tokenHash: hash("transferred-privacy-ticket") });
    assert.equal((await deleteGuestPersonalData(String(originalHolder._id))).deleted, true, "a completed transfer releases the original holder's admission obligation");
    const retainedTicket = await Ticket.findById(transferred._id).lean();
    assert.equal(retainedTicket.status, "issued"); assert.equal(String(retainedTicket.holderAccountId), String(newHolder._id)); assert.equal(String(retainedTicket.accountId), String(originalHolder._id));
    assert.equal(await Guest.countDocuments({ _id: originalHolder._id }), 0); assert.equal(await Guest.countDocuments({ _id: newHolder._id }), 1);
    assert.equal((await deleteGuestPersonalData(String(newHolder._id))).deleted, false, "the transferred ticket still protects the actual holder");

    // Configuration and SMTP are synthetic; notification models, locks, claims and transactions are real.
    let smtpCalls = 0, beforeSettings = null, afterBroadcastAccepted = null;
    const notificationLoad = securityModuleLoader({
      "lib/mongodb.ts": { default: async () => mongoose, __esModule: true },
      "lib/admin-settings.ts": {
        getSmtpSettings: async () => ({ enabled: true, host: "smtp.example.invalid", port: 465, encryption: "ssl", fromEmail: "noreply@example.invalid", fromName: "Synthetic", username: "synthetic", password: "synthetic" }),
        getAdminSettingsRecord: async () => { if (beforeSettings) await beforeSettings(); return { publicAppUrl: origin }; },
      },
      "lib/smtp.ts": {
        isSmtpConfigured: () => true, sendNotificationEmail: async () => { smtpCalls++; return { messageId: "synthetic-only" }; },
        sendNotificationEmailBatch: async (_config, payloads, beforeSend) => {
          const result = [];
          for (const payload of payloads) if (await beforeSend(payload)) { smtpCalls++; if (afterBroadcastAccepted) await afterBroadcastAccepted(); result.push({ to: payload.to, status: "sent" }); }
          return result;
        },
      },
      "lib/ticketing/settings.ts": { ticketValue: async key => key === "TICKETING_EMAIL_TEST_RECIPIENTS" ? "never-sent@example.invalid" : "true" },
      "lib/ticketing/marketplace-mode.ts": { ticketMarketplaceMode: () => "test" },
    });
    const Email = model("EmailNotificationDB"), Outbox = model("NotificationOutboxDB");
    const { sendDeclinedFollowUp } = notificationLoad("lib/email-scheduler.ts");
    const { enqueueNotification, processOutbox } = notificationLoad("lib/notifications/outbox.ts");
    const notificationEvent = id();
    await Event.collection.insertOne({ _id: notificationEvent, archivedAt: null, published: true, eventName: "Synthetic reminder", dateOfEvent: "2030-01-02", timeOfEvent: "18:00", addressOfEvent: "Synthetic address", city: "São Paulo", state: "SP" });
    const beforeDeletedReminder = await Email.countDocuments({});
    assert.equal(await sendDeclinedFollowUp({ eventId: String(notificationEvent), accountId: String(b), phone: "11999990002", guestName: "Deleted guest" }), "skipped");
    assert.equal(await Email.countDocuments({}), beforeDeletedReminder, "an erased account cannot create a new PII-bearing skip record");
    assert.equal(await enqueueNotification({ type: "organizer_welcome", recipientUserId: userA, dedupeKey: "after-deletion", payload: { name: "Deleted organizer" } }), false);
    assert.equal(await Outbox.countDocuments({ recipientUserId: userA }), 0);

    // An address that the guest has not verified cannot select somebody else's legacy mail records.
    const unverified = await Guest.create({ name: "Unverified claimant", email: "legacy-recipient@example.invalid", emailVerified: false });
    const legacyNotice = await Email.create({ eventId: notificationEvent, email: unverified.email, guestName: "Legacy recipient", type: "broadcast", status: "sent", dedupeKey: "legacy-mailbox-owner" });
    const ownNotice = await Email.create({ eventId: notificationEvent, accountId: unverified._id, email: "previous-address@example.invalid", guestName: "Unverified claimant", type: "broadcast", status: "sent", dedupeKey: "explicit-account-owner" });
    const { exportPersonalData } = load("lib/privacy/export.ts");
    const unverifiedExport = await (await exportPersonalData(request("/api/guest/account?section=notifications", ""), "guest", String(unverified._id))).json();
    assert.deepEqual(unverifiedExport.rows.map(row => row._id), [String(ownNotice._id)]);
    assert.equal((await deleteGuestPersonalData(String(unverified._id))).deleted, true);
    assert.equal((await Email.findById(legacyNotice._id).lean()).email, "legacy-recipient@example.invalid");
    assert.equal((await Email.findById(ownNotice._id).lean()).email, "");

    // A reminder may have read the recipient before deletion. Its later claim must revalidate under the account lock.
    const staleGuest = await Guest.create({ name: "Stale reminder", email: "stale-reminder@example.invalid", emailVerified: true });
    let sawSettings, continueSettings;
    const settingsReached = new Promise(resolve => { sawSettings = resolve; });
    const settingsContinue = new Promise(resolve => { continueSettings = resolve; });
    beforeSettings = async () => { beforeSettings = null; sawSettings(); await settingsContinue; };
    const staleReminder = sendDeclinedFollowUp({ eventId: String(notificationEvent), accountId: String(staleGuest._id), phone: "", guestName: "Stale reminder" });
    await settingsReached;
    try { assert.equal((await deleteGuestPersonalData(String(staleGuest._id))).deleted, true); }
    finally { continueSettings(); }
    assert.equal(await staleReminder, "skipped");
    assert.equal(await Email.countDocuments({ accountId: staleGuest._id }), 0);

    // Outbox enqueue and deletion write the same organizer document, so a committed enqueue is scrubbed by deletion.
    const concurrentOrganizer = await User.create({ role: "organizer", login: "concurrent-organizer@example.invalid", name: "Concurrent organizer", emailVerifiedAt: now() });
    const concurrentOrganization = await Org.create({ name: "Concurrent organization" });
    await Member.create({ userId: concurrentOrganizer._id, organizationId: concurrentOrganization._id, role: "owner" });
    const enqueueInput = { type: "organizer_welcome", recipientUserId: concurrentOrganizer._id, organizationId: concurrentOrganization._id, dedupeKey: "before-deletion", payload: { name: "PRIVATE_OUTBOX_PAYLOAD" } };
    let signalQueued, releaseQueued;
    const queued = new Promise(resolve => { signalQueued = resolve; });
    const commitQueue = new Promise(resolve => { releaseQueued = resolve; });
    const queueTransaction = withDbTransaction(async session => { assert.equal(await enqueueNotification(enqueueInput, session), true); signalQueued(); await commitQueue; });
    await queued;
    const { deleteOrganizerPersonalData } = load("lib/privacy/delete.ts");
    const organizerDeletion = deleteOrganizerPersonalData(String(concurrentOrganizer._id), String(concurrentOrganization._id));
    releaseQueued(); await queueTransaction;
    assert.equal((await organizerDeletion).deleted, true);
    const cancelledOutbox = await Outbox.findOne({ recipientUserId: concurrentOrganizer._id }).lean();
    assert.equal(cancelledOutbox.status, "suppressed"); assert.deepEqual(cancelledOutbox.payload, {});
    assert.equal(await enqueueNotification({ ...enqueueInput, dedupeKey: "after-deletion" }), false);
    assert.equal(await Outbox.countDocuments({ recipientUserId: concurrentOrganizer._id }), 1);
    assert.deepEqual(await processOutbox({ limit: 10 }), { processed: 0 });
    assert.equal(smtpCalls, 0, "deleted recipients never reach the synthetic SMTP transport");

    const { queueTicketNotice } = notificationLoad("lib/ticketing/notices.ts");
    const TicketMail = model("TicketMailDB");
    await queueTicketNotice("event_cancelled", notificationEvent, "guest", b, "deleted-recipient");
    assert.equal(await TicketMail.countDocuments({ recipientId: b }), 0);
    const mailGuest = await Guest.create({ name: "Ticket mail", email: "ticket-mail@example.invalid", emailVerified: true });
    await queueTicketNotice("event_cancelled", notificationEvent, "guest", mailGuest._id, "live-recipient");
    assert.equal(await TicketMail.countDocuments({ recipientId: mailGuest._id, status: "queued" }), 1);
    await deleteGuestPersonalData(String(mailGuest._id));
    await queueTicketNotice("event_cancelled", notificationEvent, "guest", mailGuest._id, "post-deletion");
    assert.equal(await TicketMail.countDocuments({ recipientId: mailGuest._id }), 1);
    assert.equal((await TicketMail.findOne({ recipientId: mailGuest._id }).lean()).status, "suppressed");

    const { createSupportTicketForAccount } = load("lib/support-write.ts");
    const draftSupport = { requesterRole: "guest", requesterId: b, organizationId: null, requesterName: "Captured deleted name", subject: "Privacy test", message: "This account was deleted while the request was in flight." };
    assert.equal(await createSupportTicketForAccount(draftSupport), null);
    assert.equal(await createSupportTicketForAccount({ ...draftSupport, requesterRole: "organizer", requesterId: userA, organizationId: orgA }), null);
    const supportGuest = await Guest.create({ name: "Concurrent support", email: "support-race@example.invalid", emailVerified: true });
    await Promise.all([
      createSupportTicketForAccount({ ...draftSupport, requesterId: supportGuest._id }),
      deleteGuestPersonalData(String(supportGuest._id)),
    ]);
    assert.equal(await Guest.countDocuments({ _id: supportGuest._id }), 0);
    assert.equal(await model("SupportTicketDB").countDocuments({ requesterId: supportGuest._id }), 0, "new support content cannot survive a concurrent account deletion");
    const messagesLoad = securityModuleLoader({
      "lib/mongodb.ts": { default: async () => mongoose, __esModule: true }, "shared/http/contract.ts": contractTestDependencies(),
      "lib/support-auth.ts": { getSupportViewer: async () => ({ role: "guest", id: String(b), scope: { requesterRole: "guest", requesterId: b, organizationId: null } }) },
      "lib/support-email.ts": { sendSupportEmail: async () => { throw Error("No message email for deleted ticket"); } },
    });
    const deletedMessage = await messagesLoad("app/api/atendimento/[id]/route.ts").POST(request("/api/atendimento/" + supportB._id + "?role=guest", "", "POST", { text: "Captured in-flight message", requestId: "5c4273f0-9ed3-42aa-90c4-9c33aad1359f" }), { params: Promise.resolve({ id: String(supportB._id) }) });
    assert.equal(deletedMessage.status, 404); assert.equal(await model("SupportMessageDB").countDocuments({ ticketId: supportB._id }), 0);

    const restoredResponse = new NextResponse();
    await load("lib/session.ts").issueSession(restoredResponse, "organizer", userB, orgB, { authenticatedAt: new Date(0) });
    const restoredCookie = "conviteplus_organizer_session=" + restoredResponse.cookies.get("conviteplus_organizer_session").value;
    const restoredExport = await organizer.GET(request("/api/organizador/conta/privacidade", restoredCookie));
    assert.equal(restoredExport.status, 401); assert.equal((await restoredExport.json()).code, "REAUTHENTICATION_REQUIRED");

    const { sendEventBroadcast } = notificationLoad("lib/event-broadcast.ts");
    const broadcastGuest = await Guest.create({ name: "Broadcast before deletion", email: "broadcast-before@example.invalid", emailVerified: true });
    const broadcastResponse = await ResponseModel.create({ eventId: notificationEvent, accountId: broadcastGuest._id, name: broadcastGuest.name, status: "confirmed" });
    beforeSettings = async () => { beforeSettings = null; await deleteGuestPersonalData(String(broadcastGuest._id)); };
    const broadcast = await sendEventBroadcast({ eventId: String(notificationEvent), recipientIds: [String(broadcastResponse._id)], subject: "Synthetic message", message: "Synthetic message", button: { enabled: false, label: "", url: "" } });
    assert.equal(broadcast.status, "completed"); assert.equal(broadcast.result.sent, 0); assert.equal(smtpCalls, 0);
    assert.equal(await Email.countDocuments({ accountId: broadcastGuest._id }), 0);
    const acceptedGuest = await Guest.create({ name: "Broadcast accepted", email: "broadcast-accepted@example.invalid", emailVerified: true });
    const acceptedResponse = await ResponseModel.create({ eventId: notificationEvent, accountId: acceptedGuest._id, name: acceptedGuest.name, status: "confirmed" });
    afterBroadcastAccepted = async () => { assert.equal((await deleteGuestPersonalData(String(acceptedGuest._id))).deleted, true); };
    const acceptedBroadcast = await sendEventBroadcast({ eventId: String(notificationEvent), recipientIds: [String(acceptedResponse._id)], subject: "Synthetic message", message: "Synthetic message", button: { enabled: false, label: "", url: "" } });
    assert.equal(acceptedBroadcast.result.sent, 1); assert.equal(smtpCalls, 1, "only the synthetic pre-deletion acceptance counts as sent");
    const scrubbedBroadcast = await Email.findOne({ accountId: acceptedGuest._id }).lean();
    assert.equal(scrubbedBroadcast.status, "skipped"); assert.equal(scrubbedBroadcast.email, ""); assert.equal(scrubbedBroadcast.guestName, "");
    assert.equal(await Email.countDocuments({ accountId: acceptedGuest._id }), 1, "post-send settlement never inserts the erased personal data again");
  } finally {
    await mongoose.connection.dropDatabase(); await mongoose.disconnect();
    if (previousJwt === undefined) delete process.env.JWT_SECRET; else process.env.JWT_SECRET = previousJwt;
  }
});
