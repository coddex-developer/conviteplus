import { test } from "vitest";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import nextServer from "next/server.js";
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

const exportSubject = "507f1f77bcf86cd799439040";
const foreignExportSubject = "507f1f77bcf86cd799439041";
const exportOrganization = "507f1f77bcf86cd799439050";
const exportNotice = "request:507f1f77bcf86cd799439060:1765281600000";
const exportRequest = query => new nextServer.NextRequest("https://conviteplus.test/api/privacy/export?" + new URLSearchParams(query));

async function privacyExportFixture(role = "guest") {
  const reads = [];
  const key = role === "guest" ? `guest:${exportSubject}` : `organizer:${exportSubject}:${exportOrganization}`;
  const foreignKey = role === "guest" ? `guest:${foreignExportSubject}` : `organizer:${foreignExportSubject}:${exportOrganization}`;
  const states = [1, 2, 3].map(index => ({ _id: `${key}|request:507f1f77bcf86cd79943906${index}:1765281600000`, recipientKey: key, notificationId: `request:507f1f77bcf86cd79943906${index}:1765281600000`, readAt: null, archivedAt: null }));
  states.push({ ...states[0], _id: `${foreignKey}|${exportNotice}`, recipientKey: foreignKey });
  const objectRows = [1, 2, 3].map(index => ({ _id: new mongoose.Types.ObjectId(`507f1f77bcf86cd79943907${index}`), createdAt: new Date("2026-12-01T12:00:00Z") }));
  const collection = name => ({
    find(filter, options) {
      reads.push({ name, filter, options });
      const clauses = filter.$and ?? [filter];
      const cursor = clauses.find(clause => clause._id?.$gt !== undefined)?._id.$gt;
      assert.deepEqual(options.sort, { _id: 1 });
      let records;
      if (name === "states") {
        const scope = clauses.find(clause => clause.recipientKey !== undefined)?.recipientKey;
        assert.ok(scope, "State export always retains recipient ownership");
        if (cursor !== undefined) assert.equal(typeof cursor, "string", "State comparison must retain the stored string ID");
        records = states.filter(row => (scope instanceof RegExp ? scope.test(row.recipientKey) : row.recipientKey === scope));
      } else {
        if (cursor !== undefined) assert.ok(cursor instanceof mongoose.Types.ObjectId, `${name} must retain ObjectId pagination`);
        records = objectRows;
      }
      const page = records.filter(row => cursor === undefined || String(row._id) > String(cursor)).sort((left, right) => String(left._id).localeCompare(String(right._id))).slice(0, options.limit);
      return { toArray: async () => page.map(row => Object.fromEntries(Object.entries(row).filter(([field]) => options.projection[field] === 1))) };
    },
  });
  const load = securityModuleLoader({
    "@/lib/mongodb": async () => {},
    "@/models/GuestAccountDB": { findOne: () => ({ select: () => ({ lean: async () => ({ email: "synthetic@example.invalid", emailVerified: true }) }) }) },
    "@/models/NotificationStateDB": { collection: collection("states") },
    "@/models/SessionDB": { collection: collection("sessions") },
    "@/models/NotificationPreferenceDB": { collection: collection("preferences") },
    "@/models/NotificationPushSubscriptionDB": { collection: collection("devices") },
    "@/models/NotificationDeliveryReceiptDB": { collection: collection("delivery") },
  });
  return { ...(await load("lib/privacy/export.ts")), reads, states: states.slice(0, 3), objectRows };
}

test("notification state privacy export follows its returned string cursor across pages without exposing another account", async () => {
  for (const role of ["guest", "organizer"]) {
    const fixture = await privacyExportFixture(role);
    const first = await fixture.exportPersonalData(exportRequest({ section: "notificationState", limit: "2" }), role, exportSubject);
    assert.equal(first.status, 200);
    const page = await first.json();
    assert.deepEqual(page.rows.map(row => row._id), fixture.states.slice(0, 2).map(row => row._id));
    assert.equal(page.next, fixture.states[1]._id);
    const second = await fixture.exportPersonalData(exportRequest({ section: "notificationState", limit: "2", after: page.next }), role, exportSubject);
    assert.equal(second.status, 200, `${role} must accept its own returned state cursor`);
    const next = await second.json();
    assert.deepEqual(next.rows.map(row => row._id), [fixture.states[2]._id]);
    assert.equal(next.next, null);
    assert.equal(fixture.reads.length, 2);
  }
});

test("notification state export rejects malformed and foreign cursor prefixes before querying a collection", async () => {
  for (const role of ["guest", "organizer"]) {
    const fixture = await privacyExportFixture(role);
    const own = role === "guest" ? `guest:${exportSubject}` : `organizer:${exportSubject}:${exportOrganization}`;
    const foreign = role === "guest" ? `guest:${foreignExportSubject}` : `organizer:${foreignExportSubject}:${exportOrganization}`;
    const otherRole = role === "guest" ? `organizer:${exportSubject}:${exportOrganization}` : `guest:${exportSubject}`;
    for (const after of ["invalid", exportSubject, `${foreign}|${exportNotice}`, `${otherRole}|${exportNotice}`, `${own}|request:bad:1765281600000`, `${own}|request:507f1f77bcf86cd799439060:bad`, `${own}|${exportNotice}:extra`]) {
      const response = await fixture.exportPersonalData(exportRequest({ section: "notificationState", after }), role, exportSubject);
      assert.equal(response.status, 400, `${role}: ${after}`);
    }
    assert.deepEqual(fixture.reads, []);
  }
});

test("other privacy export sections continue to paginate with ObjectIds and reject notification state cursors", async () => {
  const fixture = await privacyExportFixture();
  for (const section of ["sessions", "notificationPreferences", "notificationDevices", "notificationDelivery"]) {
    const first = await fixture.exportPersonalData(exportRequest({ section, limit: "2" }), "guest", exportSubject);
    assert.equal(first.status, 200);
    const page = await first.json();
    assert.equal(page.next, String(fixture.objectRows[1]._id));
    const second = await fixture.exportPersonalData(exportRequest({ section, limit: "2", after: page.next }), "guest", exportSubject);
    assert.equal(second.status, 200);
    assert.deepEqual((await second.json()).rows.map(row => row._id), [String(fixture.objectRows[2]._id)]);
    const before = fixture.reads.length;
    const invalid = await fixture.exportPersonalData(exportRequest({ section, after: `guest:${exportSubject}|${exportNotice}` }), "guest", exportSubject);
    assert.equal(invalid.status, 400);
    assert.equal(fixture.reads.length, before);
  }
});
