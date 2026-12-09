import assert from "node:assert/strict";
import { createECDH, randomBytes } from "node:crypto";
import { test, afterEach, vi } from "vitest";
import { importSecurityModule } from "./helpers/security-module-vitest.mjs";

afterEach(() => { vi.unstubAllEnvs(); vi.useRealTimers(); });
const principal = { role: "guest", subjectId: "507f1f77bcf86cd799439040", recipientKey: "guest:507f1f77bcf86cd799439040" };
const query = value => ({ select() { return this; }, lean: async () => value });

async function pushFixture() {
  const state = { config: null, writes: 0, enabled: [], subscriptions: [], deleted: [] };
  vi.stubEnv("SETTINGS_ENCRYPTION_KEY", "synthetic-push-encryption-key-at-least-32-bytes");
  vi.stubEnv("JWT_SECRET", "synthetic-different-session-key-32-bytes");
  vi.stubEnv("WEB_PUSH_VAPID_PUBLIC_KEY", ""); vi.stubEnv("WEB_PUSH_VAPID_PRIVATE_KEY", ""); vi.stubEnv("WEB_PUSH_VAPID_SUBJECT", "");
  const push = await importSecurityModule("lib/notification-center/push.ts", {
    "@/lib/mongodb": async () => {},
    "@/lib/email-brand": { resolveBrandOrigin: async () => "https://conviteplus.test" },
    "@/lib/notification-center/preferences": {
      enablePushChannel: async value => state.enabled.push(value.recipientKey),
      principalFields: value => ({ ...value, organizationId: value.organizationId ?? null }),
    },
    "@/models/NotificationPushConfigDB": {
      init: async () => {}, findOne: () => query(state.config), exists: async () => Boolean(state.config),
      findOneAndUpdate: (_filter, update) => {
        state.writes++;
        state.config ??= { ...update.$setOnInsert };
        return query(state.config);
      },
    },
    "@/models/NotificationPushSubscriptionDB": {
      init: async () => {}, countDocuments: async () => state.subscriptions.length,
      findOne: () => query(state.subscriptions.at(-1) ?? null),
      findOneAndUpdate: async (filter, update) => { state.subscriptions.push({ ...filter, ...update.$set }); },
      deleteOne: async filter => { state.deleted.push(filter); return { deletedCount: filter.recipientKey === principal.recipientKey ? 1 : 0 }; },
    },
  });
  return { push, state };
}

test("quiet hours honor midnight, local zone, inclusive start and exclusive end", async () => {
  const { defaultNotificationPreferences } = await importSecurityModule("lib/notification-center/preferences-types.ts");
  const { isWithinQuietHours, notificationPreferencesSchema } = await importSecurityModule("lib/notification-center/preferences.ts", { "@/lib/mongodb": async () => {} });
  const prefs = defaultNotificationPreferences(); prefs.quietHours.enabled = true;
  assert.equal(isWithinQuietHours(prefs, new Date("2026-12-10T00:59:00Z")), false);
  assert.equal(isWithinQuietHours(prefs, new Date("2026-12-10T01:00:00Z")), true);
  assert.equal(isWithinQuietHours(prefs, new Date("2026-12-10T10:59:00Z")), true);
  assert.equal(isWithinQuietHours(prefs, new Date("2026-12-10T11:00:00Z")), false);
  prefs.quietHours = { enabled: true, start: "01:30", end: "03:30", timeZone: "America/New_York" };
  assert.equal(isWithinQuietHours(prefs, new Date("2026-03-08T07:00:00Z")), true, "DST jump uses the saved civil time");
  assert.equal(isWithinQuietHours(prefs, new Date("2026-11-01T05:45:00Z")), true);
  assert.equal(isWithinQuietHours(prefs, new Date("2026-11-01T06:45:00Z")), true, "both repeated hours remain quiet");
  for (const quietHours of [{ ...prefs.quietHours, timeZone: "Invalid/Zone" }, { ...prefs.quietHours, start: "24:00" }, { ...prefs.quietHours, start: "03:30" }]) assert.equal(notificationPreferencesSchema.safeParse({ ...prefs, quietHours }).success, false);
  assert.equal(notificationPreferencesSchema.safeParse({ ...prefs, recipientKey: "other" }).success, false);
});

test("push endpoint and encryption keys reject SSRF destinations and malformed curves", async () => {
  const { push } = await pushFixture();
  const key = createECDH("prime256v1"); key.generateKeys();
  const subscription = { endpoint: "https://fcm.googleapis.com/wp/opaque-token", keys: { p256dh: key.getPublicKey().toString("base64url"), auth: randomBytes(16).toString("base64url") } };
  assert.equal(push.pushSubscriptionSchema.safeParse(subscription).success, true);
  for (const endpoint of ["http://fcm.googleapis.com/wp/token", "https://127.0.0.1/push", "https://169.254.169.254/latest/meta-data", "https://fcm.googleapis.com.evil.test/wp/token", "https://evil.test/push", "https://user:password@fcm.googleapis.com/wp/token", "https://fcm.googleapis.com:8443/wp/token", "https://fcm.googleapis.com/wp/token#fragment"]) assert.equal(push.pushSubscriptionSchema.safeParse({ ...subscription, endpoint }).success, false, endpoint);
  assert.equal(push.isAllowedPushEndpoint("https://web.push.apple.com/Q-token"), true);
  assert.equal(push.isAllowedPushEndpoint("https://updates.push.services.mozilla.com/wpush/v2/token"), true);
  assert.equal(push.pushSubscriptionSchema.safeParse({ ...subscription, keys: { ...subscription.keys, p256dh: Buffer.alloc(65).toString("base64url") } }).success, false);
  assert.equal(push.pushSubscriptionSchema.safeParse({ ...subscription, keys: { ...subscription.keys, auth: "AAAA" } }).success, false);
});

test("read-only push status does not generate VAPID; explicit concurrent preparation retains one encrypted pair", async () => {
  const { push, state } = await pushFixture();
  assert.deepEqual(await push.getPushStatus(principal), { available: true, publicKey: null, deviceCount: 0 });
  assert.equal(state.writes, 0);
  const [first, second] = await Promise.all([push.preparePush(principal), push.preparePush(principal)]);
  assert.equal(first.publicKey, second.publicKey);
  assert.ok(first.publicKey);
  assert.match(state.config.privateKeyEncrypted, /^v2\./);
  assert.ok(!Object.hasOwn(first, "privateKey"));
  const before = state.writes;
  await push.getPushStatus(principal); await push.preparePush(principal);
  assert.equal(state.writes, before, "existing keys are reused without another write");
});

test("unavailable encryption fails closed and never generates VAPID", async () => {
  const { push, state } = await pushFixture();
  vi.stubEnv("SETTINGS_ENCRYPTION_KEY", "short");
  assert.deepEqual(await push.getPushStatus(principal), { available: false, publicKey: null, deviceCount: 0 });
  await assert.rejects(push.preparePush(principal), error => error.code === "UNAVAILABLE");
  assert.equal(state.writes, 0);
});

test("subscription stores only ciphertext, enables current role and removes only the authenticated recipient", async () => {
  const { push, state } = await pushFixture();
  await push.preparePush(principal);
  const key = createECDH("prime256v1"); key.generateKeys();
  const subscription = { endpoint: "https://web.push.apple.com/opaque-token", keys: { p256dh: key.getPublicKey().toString("base64url"), auth: randomBytes(16).toString("base64url") }, expirationTime: null };
  await push.savePushSubscription(principal, subscription, "Meu navegador");
  const stored = state.subscriptions[0];
  assert.equal(stored.recipientKey, principal.recipientKey);
  assert.match(stored.subscriptionEncrypted, /^v2\./);
  assert.ok(!JSON.stringify(stored).includes(subscription.endpoint));
  assert.deepEqual(push.decryptPushSubscription(stored.subscriptionEncrypted), subscription);
  assert.deepEqual(state.enabled, [principal.recipientKey]);
  const foreign = { ...principal, recipientKey: "guest:507f1f77bcf86cd799439041" };
  assert.equal((await push.removePushSubscription(foreign, subscription.endpoint)).removed, false);
  assert.equal((await push.removePushSubscription(principal, subscription.endpoint)).removed, true);
  assert.deepEqual(state.deleted[0], { recipientKey: foreign.recipientKey, endpointHash: push.subscriptionHash(subscription.endpoint) });
  await assert.rejects(push.savePushSubscription(principal, { ...subscription, expirationTime: Date.now() - 1 }), error => error.code === "INVALID_BODY");
});

test("generic push excludes content and delivery excludes read, archived and disabled categories", async () => {
  const { genericPushPayload, eligibleDeliveryItems } = await importSecurityModule("lib/notification-center/delivery.ts", { "@/lib/mongodb": async () => {} });
  const { defaultNotificationPreferences } = await importSecurityModule("lib/notification-center/preferences-types.ts");
  const preferences = defaultNotificationPreferences(); preferences.categories.billing = false;
  const base = { id: "allowed", canMarkUnread: true, readAt: null, archivedAt: null, category: "activity" };
  assert.deepEqual(eligibleDeliveryItems([base, { ...base, id: "read", readAt: "now" }, { ...base, id: "archived", archivedAt: "now" }, { ...base, id: "billing", category: "billing" }, { ...base, id: "outbound", canMarkUnread: false }], preferences), [base]);
  for (const [role, path] of [["admin", "/admin/notificacoes"], ["organizer", "/organizador/notificacoes"], ["guest", "/convidado/notificacoes"]]) {
    const payload = JSON.parse(genericPushPayload(role));
    assert.equal(payload.url, path); assert.equal(payload.title, "ConvitePlus");
    assert.deepEqual(Object.keys(payload).sort(), ["body", "tag", "title", "url"]);
  }
});

async function deliveryFixture({ quiet = false, expired = false, email = false, advanceTransport = false, fairness = false } = {}) {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-12-09T15:00:00Z"));
  const now = new Date(), before = new Date(now.getTime() - 3600_000);
  const state = { sent: [], emails: [], receipts: new Map(), deleted: [], wake: [], jobs: [] };
  const preferences = {
    ...principal, _id: "preference", channels: { push: true, email },
    categories: { requests: true, activity: true, billing: true, support: true },
    quietHours: { enabled: quiet, start: "00:00", end: "23:59", timeZone: "UTC" }, groupByEvent: true,
    pushEnabledAt: before, emailEnabledAt: before, emailCursorAt: before, emailNextAttemptAt: before, emailLeaseUntil: null,
  };
  const job = id => ({ ...principal, _id: id, subscriptionEncrypted: id, cursorAt: before, enabledAt: before, nextAttemptAt: before, leaseUntil: null, disabledAt: null });
  state.jobs = fairness ? [
    { ...job("a"), nextAttemptAt: new Date(now.getTime() + 60_000), lastSentAt: new Date(now.getTime() - 30_000) },
    { ...job("b"), nextAttemptAt: new Date(now.getTime() - 120_000) },
  ] : [job("a")];
  const item = { id: "rsvp:507f1f77bcf86cd799439020:1796828390000", category: "activity", canMarkUnread: true, createdAt: new Date(now.getTime() - 10_000).toISOString(), readAt: null, archivedAt: null };
  const receiptMatches = (row, filter) => Object.entries(filter).every(([key, value]) => key === "notificationId" && typeof value === "object" ? value.$in.includes(row[key]) : row[key] === value);
  const updateJob = async (filter, update) => {
    const current = state.jobs.find(row => row._id === filter._id && row.claimToken === filter.claimToken);
    if (!current) return { matchedCount: 0 };
    Object.assign(current, update.$set); return { matchedCount: 1 };
  };
  const api = await importSecurityModule("lib/notification-center/delivery.ts", {
    "@/lib/mongodb": async () => {},
    "web-push": { sendNotification: async subscription => {
      state.sent.push(subscription.endpoint);
      if (expired) throw { statusCode: 410 };
      if (advanceTransport) vi.setSystemTime(new Date(Date.now() + 21_000));
    } },
    "@/lib/admin-settings": { getSmtpSettings: async () => ({ enabled: email }) },
    "@/lib/smtp": { isSmtpConfigured: () => email, sendNotificationEmail: async (_smtp, payload) => state.emails.push(payload) },
    "@/lib/email-brand": { resolveBrandOrigin: async () => "https://conviteplus.test" },
    "@/lib/notification-center/push": { getVapidConfiguration: async () => ({ subject: "https://conviteplus.test", publicKey: "public", privateKey: "private" }), decryptPushSubscription: value => ({ endpoint: value, keys: {} }) },
    "@/lib/notification-center/delivery-principal": { resolveDeliveryRecipient: async () => ({ principal, email: "synthetic@example.invalid" }) },
    "@/lib/notification-center/feed": { listNotificationFeed: async (_principal, input) => ({ items: input.category === "activity" ? [item] : [], pagination: { totalPages: 1 } }) },
    "@/models/NotificationPreferenceDB": {
      findOne: () => query(preferences),
      updateMany: async (_filter, update) => { if (update.$min && preferences.emailNextAttemptAt > update.$min.emailNextAttemptAt) preferences.emailNextAttemptAt = update.$min.emailNextAttemptAt; },
      findOneAndUpdate: (_filter, update) => {
        if (!email || preferences.emailNextAttemptAt > now || preferences.emailLeaseUntil > now) return query(null);
        Object.assign(preferences, update.$set); return query(preferences);
      },
      updateOne: async (filter, update) => {
        if (preferences.emailClaimToken !== filter.emailClaimToken) return { matchedCount: 0 };
        Object.assign(preferences, update.$set); return { matchedCount: 1 };
      },
    },
    "@/models/NotificationPushSubscriptionDB": {
      updateMany: async (_filter, update) => {
        state.wake.push(update);
        for (const row of state.jobs) {
          if (update.$set) Object.assign(row, update.$set);
          if (update.$min && row.nextAttemptAt > update.$min.nextAttemptAt) row.nextAttemptAt = update.$min.nextAttemptAt;
        }
      },
      findOneAndUpdate: (_filter, update) => {
        const candidate = state.jobs.filter(row => !row.disabledAt && row.nextAttemptAt <= now && (!row.leaseUntil || row.leaseUntil <= now)).sort((a, b) => a.nextAttemptAt - b.nextAttemptAt || a._id.localeCompare(b._id))[0];
        if (!candidate) return query(null);
        Object.assign(candidate, update.$set); return query(candidate);
      },
      updateOne: updateJob,
      deleteOne: async filter => { state.deleted.push(filter); state.jobs = state.jobs.filter(row => row._id !== filter._id || row.claimToken !== filter.claimToken); },
    },
    "@/models/NotificationDeliveryReceiptDB": {
      init: async () => {},
      find: filter => query([...state.receipts.values()].filter(row => receiptMatches(row, filter))),
      bulkWrite: async operations => {
        for (const { updateOne } of operations) {
          const row = updateOne.update.$setOnInsert, key = `${row.targetKey}/${row.notificationId}`;
          if (!state.receipts.has(key)) state.receipts.set(key, { ...row });
        }
      },
      countDocuments: async filter => [...state.receipts.values()].filter(row => receiptMatches(row, filter)).length,
      updateMany: async (filter, update) => { for (const row of state.receipts.values()) if (receiptMatches(row, filter)) Object.assign(row, update.$set); },
      deleteMany: async filter => { for (const [key, row] of state.receipts) if (receiptMatches(row, filter)) state.receipts.delete(key); },
    },
  });
  return { api, state, preferences, now };
}

test("dispatcher retains quiet backlog, suppresses an already attempted occurrence and removes expired endpoints", async () => {
  const quiet = await deliveryFixture({ quiet: true });
  const cursor = quiet.state.jobs[0].cursorAt;
  await quiet.api.processNotificationDeliveries({ limit: 1 });
  assert.equal(quiet.state.sent.length, 0);
  assert.equal(quiet.state.jobs[0].cursorAt, cursor, "quiet time never advances the pending cursor");

  const active = await deliveryFixture();
  assert.equal((await active.api.processNotificationDeliveries({ limit: 1 })).pushSent, 1);
  assert.equal(active.state.receipts.size, 1);
  active.state.jobs[0].nextAttemptAt = active.now;
  active.state.jobs[0].lastSentAt = null;
  assert.equal((await active.api.processNotificationDeliveries({ limit: 1 })).pushSent, 0);
  assert.deepEqual(active.state.sent, ["a"], "same occurrence cannot be sent twice even inside the lookback");

  const expired = await deliveryFixture({ expired: true });
  assert.equal((await expired.api.processNotificationDeliveries({ limit: 1 })).failed, 1);
  assert.equal(expired.state.jobs.length, 0);
  assert.equal(expired.state.deleted.length, 1);
});

test("targeted wake preserves oldest pending device and slow push cannot starve email in the same round", async () => {
  const fair = await deliveryFixture({ fairness: true });
  await fair.api.processNotificationDeliveries({ limit: 1, scope: { recipientKey: principal.recipientKey }, wake: true });
  assert.deepEqual(fair.state.sent, ["b"], "overdue device stays before a recently processed device");

  const both = await deliveryFixture({ email: true, advanceTransport: true });
  const result = await both.api.processNotificationDeliveries({ limit: 1 });
  assert.equal(result.pushSent, 1);
  assert.equal(result.emailSent, 1, "email claimed in parallel even when push consumes the wall-clock budget");
  assert.equal(both.state.emails[0].to, "synthetic@example.invalid");
  assert.doesNotMatch(both.state.emails[0].text, /507f1f77|rsvp:/);
});
