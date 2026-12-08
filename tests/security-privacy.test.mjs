import { test } from "vitest";
import assert from "node:assert/strict";
import { securityModuleLoader } from "./helpers/security-module-vitest.mjs";

test("batch email revalidates each recipient after rendering and skips revoked recipients without SMTP", async () => {
  const actions = [];
  const load = securityModuleLoader({
    nodemailer: { __esModule: true, default: { createTransport: () => ({ sendMail: async payload => { actions.push("send:" + payload.to); }, close: () => actions.push("close") }) } },
    "lib/email-brand.ts": { applyBrandLogo: async html => { actions.push("render:" + html); return html; } },
  });
  const { sendNotificationEmailBatch } = await load("lib/smtp.ts");
  const payloads = ["deleted@example.invalid", "current@example.invalid"].map(to => ({ to, subject: "Synthetic", text: "Synthetic", html: to }));
  const result = await sendNotificationEmailBatch({ host: "smtp.hostinger.com", port: 465, encryption: "ssl", fromEmail: "synthetic@example.invalid", fromName: "Synthetic", username: "synthetic", password: "synthetic" }, payloads,
    async payload => { actions.push("guard:" + payload.to); return payload.to === "current@example.invalid"; });
  assert.deepEqual(result, [{ to: "current@example.invalid", status: "sent" }]);
  assert.deepEqual(actions, ["render:deleted@example.invalid", "guard:deleted@example.invalid", "render:current@example.invalid", "guard:current@example.invalid", "send:current@example.invalid", "close"]);
});

test("RSVP notification writes revalidate the account in both standalone and supplied transactions", async () => {
  const session = {}, saved = [];
  let present = false, claims = 0;
  const load = securityModuleLoader({
    "lib/db-transaction.ts": { withDbTransaction: async work => work(session) },
    "models/GuestAccountDB.ts": { updateOne: async (filter, update, options) => {
      assert.deepEqual(filter, { _id: "account-a", active: { $ne: false } }); assert.deepEqual(update, { $inc: { privacyGuard: 1 } }); assert.equal(options.session, session); claims++;
      return { matchedCount: present ? 1 : 0 };
    } },
    "models/RSVPChangeNotificationDB.ts": class { constructor(value) { Object.assign(this, value); } async save(options) { assert.equal(options.session, session); saved.push(this); } },
  });
  const { recordRSVPChanges } = await load("lib/rsvp-change-notification.ts");
  const input = { accountId: "account-a", eventId: "event-a", guestName: "Captured name", phone: "11999990000", changes: [{ field: "status", from: "pending", to: "confirmed" }] };
  await recordRSVPChanges(input); await recordRSVPChanges({ ...input, session });
  assert.equal(saved.length, 0); assert.equal(claims, 2);
  present = true; await recordRSVPChanges({ ...input, session });
  assert.equal(saved.length, 1); assert.equal(saved[0].accountId, "account-a");
});

test("privacy requires explicit recent authentication and rejects legacy or checkout-restored session timestamps", async () => {
  let session = { subjectId: "account-a", createdAt: new Date() };
  const load = securityModuleLoader({ "lib/session.ts": { readSession: async () => session } });
  const { hasRecentPrivacySession } = await load("lib/privacy/session.ts");
  const request = { cookies: {} };
  assert.equal(await hasRecentPrivacySession(request, "guest", "account-a"), false);
  session = { ...session, authenticatedAt: new Date() };
  assert.equal(await hasRecentPrivacySession(request, "guest", "account-a"), true);
  assert.equal(await hasRecentPrivacySession(request, "guest", "account-b"), false);
  session.authenticatedAt = new Date(0);
  assert.equal(await hasRecentPrivacySession(request, "organizer", "account-a"), false);
  session.authenticatedAt = new Date(Date.now() + 60_000);
  assert.equal(await hasRecentPrivacySession(request, "organizer", "account-a"), false);
});
