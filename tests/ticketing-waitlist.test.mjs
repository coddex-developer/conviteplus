import assert from "node:assert/strict";
import { test } from "vitest";
import nextServer from "next/server.js";
import { contractTestDependencies } from "./helpers/api-contract.mjs";
import { importSecurityModule } from "./helpers/security-module-vitest.mjs";
import * as routeContract from "../shared/http/route.mjs";
import { guestWaitlistState, waitlistOfferDeadline, WAITLIST_OFFER_TTL_MS } from "@/lib/ticketing/waitlist-rules";

const { NextRequest } = nextServer;
const origin = "https://conviteplus.test", eventId = "507f1f77bcf86cd799439010", accountId = "507f1f77bcf86cd799439011", lotId = "507f1f77bcf86cd799439012", offerId = "507f1f77bcf86cd799439013";
const ctx = { params: Promise.resolve({ id: eventId }) };
function request(path, body, headers = {}) { return new NextRequest(origin + path, { method: "POST", headers: { origin, "content-type": "application/json", ...headers }, body: JSON.stringify(body) }); }
const base = () => ({
  "@/shared/http/contract": contractTestDependencies(), "@/shared/http/route": routeContract,
  "@/lib/mongodb": async () => {},
  "@/lib/guest-auth": { getGuestSessionIdentity: async () => ({ accountId }), guestAuthorizationError: () => new Response(null, { status: 401 }) },
  "@/lib/ticketing/settings": { ticketValue: async () => "true" },
  "@/lib/ticketing/marketplace": { marketplaceSettings: async () => ({ mode: "test" }) },
  "@/lib/ticketing/financial-rate": { allowFinancialAction: async () => true },
});

test("waitlist deadline is bounded by the lot/event and preserves the paid checkout minimum window", () => {
  const now = new Date("2030-01-01T10:00:00Z"), later = minutes => new Date(now.getTime() + minutes * 60_000);
  assert.equal(waitlistOfferDeadline(now, [later(60), later(30)], false).getTime() - now.getTime(), WAITLIST_OFFER_TTL_MS);
  assert.equal(waitlistOfferDeadline(now, [later(8), later(20)], false).toISOString(), later(8).toISOString());
  assert.equal(waitlistOfferDeadline(now, [later(8), later(20)], true).toISOString(), later(6).toISOString());
  assert.equal(waitlistOfferDeadline(now, [later(2)], true), null);
  assert.equal(waitlistOfferDeadline(now, [later(0)], false), null);
  assert.equal(waitlistOfferDeadline(now, [new Date("invalid")], false), null);
  assert.equal(waitlistOfferDeadline(now, [], false), null);
});

test("recipient view preserves legacy queue state and hides expired or accepted offer credentials", () => {
  const now = new Date("2030-01-01T10:00:00Z"), joinedAt = new Date("2029-12-30T10:00:00Z");
  const row = { status: "notified", joinedAt, accountId: "PRIVATE", email: "PRIVATE", offerId, offerLotId: lotId, offerPriceCents: 1200, offerExpiresAt: new Date(now.getTime() + 1000) };
  assert.deepEqual(guestWaitlistState(row, now), { status: "waiting", joinedAt: joinedAt.toISOString(), offer: null });
  assert.deepEqual(guestWaitlistState({ ...row, status: "offered" }, now), { status: "offered", joinedAt: joinedAt.toISOString(), offer: { id: offerId, lotId, priceCents: 1200, expiresAt: row.offerExpiresAt.toISOString() } });
  assert.deepEqual(guestWaitlistState({ ...row, status: "offered", offerExpiresAt: now }, now), { status: "expired", joinedAt: joinedAt.toISOString(), offer: null });
  assert.equal(guestWaitlistState({ ...row, status: "accepted" }, now).offer, null);
  assert.equal(guestWaitlistState({ ...row, status: "offered", offerPriceCents: -1 }, now), null);
  assert.equal(guestWaitlistState({ ...row, status: "offered", offerId: "opaque-invalid" }, now), null);
  assert.doesNotMatch(JSON.stringify(guestWaitlistState({ ...row, status: "offered" }, now)), /PRIVATE|accountId|email/);
});

test("paid acceptance passes only the verified account and a valid offer identifier through the existing bounded contract", async () => {
  let calls = 0;
  class TicketError extends Error {}
  const { POST } = await importSecurityModule("app/api/guest/events/[id]/ticket-order/route.ts", {
    ...base(), "@/lib/ticketing/service": { TicketError },
    "@/lib/ticketing/orders": { startTicketOrder: async (...args) => { calls++; assert.deepEqual(args, [eventId, accountId, [{ lotId, quantity: 1, expectedPriceCents: 1200 }], undefined, offerId]); return { orderId: "own-order" }; } },
  });
  const path = `/api/guest/events/${eventId}/ticket-order`, payload = { lines: [{ lotId, quantity: 1, expectedPriceCents: 1200 }], waitlistOfferId: offerId };
  assert.equal((await POST(request(path, payload, { origin: "https://foreign.invalid" }), ctx)).status, 403);
  assert.equal((await POST(request(path, { ...payload, accountId: "other" }), ctx)).status, 400);
  assert.equal((await POST(request(path, { ...payload, waitlistOfferId: "bad" }), ctx)).status, 400);
  assert.equal((await POST(request(path, { ...payload, coupon: "A".repeat(5000) }), ctx)).status, 413);
  assert.equal(calls, 0);
  const response = await POST(request(path, payload), ctx);
  assert.equal(response.status, 200); assert.equal(calls, 1);
  assert.equal(response.headers.get("cache-control"), "private, no-store");
  assert.match(response.headers.get("x-request-id"), /^[a-f0-9-]{36}$/);
});

test("a paid offer cannot become a multi-seat cart before any database or provider operation", async () => {
  const unreachable = () => { throw Error("must reject before external work"); };
  const { startTicketOrder } = await importSecurityModule("lib/ticketing/orders.ts", { "@/lib/ticketing/marketplace": { marketplaceSettings: unreachable } });
  await assert.rejects(startTicketOrder(eventId, accountId, [{ lotId, quantity: 2, expectedPriceCents: 1200 }], undefined, offerId), error => error.code === "INVALID_CART");
  await assert.rejects(startTicketOrder(eventId, accountId, [{ lotId, quantity: 1, expectedPriceCents: 1200 }, { lotId: eventId, quantity: 1, expectedPriceCents: 0 }], undefined, offerId), error => error.code === "INVALID_CART");
});

test("free offer acceptance is restricted to issue and derives recipient identity from the authenticated session", async () => {
  let calls = 0;
  const { POST } = await importSecurityModule("app/api/guest/events/[id]/ticket/route.ts", {
    ...base(), "@/lib/ticketing/service": { TicketError: class extends Error {}, issueFreeTicket: async (...args) => { calls++; assert.deepEqual(args, [eventId, accountId, lotId, offerId]); return { id: "own-ticket" }; } },
  });
  const path = `/api/guest/events/${eventId}/ticket`;
  assert.equal((await POST(request(path, { action: "recover", ticketId: lotId, waitlistOfferId: offerId }), ctx)).status, 400);
  assert.equal((await POST(request(path, { action: "issue", lotId, waitlistOfferId: offerId, accountId: "other" }), ctx)).status, 400);
  assert.equal(calls, 0);
  assert.equal((await POST(request(path, { action: "issue", lotId, waitlistOfferId: offerId }), ctx)).status, 200);
  assert.equal(calls, 1);
});

test("leaving a waitlist uses the authenticated recipient and rejects injected offer or account data", async () => {
  const changes = [];
  const { POST } = await importSecurityModule("app/api/guest/events/[id]/ticket-waitlist/route.ts", {
    ...base(), "@/lib/ticketing/waitlist": { changeGuestWaitlist: async (...args) => { changes.push(args); return true; } },
  });
  const path = `/api/guest/events/${eventId}/ticket-waitlist`;
  assert.equal((await POST(request(path, { action: "leave", offerId }), ctx)).status, 400);
  assert.equal((await POST(request(path, { action: "leave", accountId: "other" }), ctx)).status, 400);
  assert.equal(changes.length, 0);
  assert.equal((await POST(request(path, { action: "leave" }), ctx)).status, 200);
  assert.deepEqual(changes, [[eventId, accountId, "leave"]]);
});

test("order and coupon mutations accept isolated loopback aliases without relaxing production origins", async () => {
  const previous = { isolated: process.env.TICKETING_ISOLATED_TEST_DATABASE, vercel: process.env.VERCEL };
  try {
    process.env.TICKETING_ISOLATED_TEST_DATABASE = "true"; delete process.env.VERCEL;
    for (const name of ["ticket-order", "ticket-coupon"]) {
      const { POST } = await importSecurityModule(`app/api/guest/events/[id]/${name}/route.ts`, {
        ...base(), "@/lib/ticketing/settings": { ticketValue: async key => key === "TICKETING_SALES_PAUSED" ? "false" : "true" },
      });
      const local = (source = "http://127.0.0.1:3100", extra = {}) => new NextRequest(`http://127.0.0.1:3100/api/guest/events/${eventId}/${name}`, { method: "POST", headers: { origin: source, "content-type": "application/json", ...extra }, body: "{}" });
      assert.equal((await POST(local(), ctx)).status, 400, name + " reaches strict body validation in isolated tests");
      assert.equal((await POST(local("http://127.0.0.1:3200"), ctx)).status, 403);
      assert.equal((await POST(local("http://127.0.0.1:3100", { "sec-fetch-site": "cross-site" }), ctx)).status, 403);
      process.env.VERCEL = "1";
      assert.equal((await POST(local(), ctx)).status, 403, name + " rejects the alias in production");
      delete process.env.VERCEL;
    }
  } finally {
    if (previous.isolated === undefined) delete process.env.TICKETING_ISOLATED_TEST_DATABASE; else process.env.TICKETING_ISOLATED_TEST_DATABASE = previous.isolated;
    if (previous.vercel === undefined) delete process.env.VERCEL; else process.env.VERCEL = previous.vercel;
  }
});

test("existing notices worker advances reservations with mail disabled, while retaining machine authentication", async () => {
  const previous = process.env.TICKETING_CRON_SECRET;
  process.env.TICKETING_CRON_SECRET = "synthetic-waitlist-cron-secret-32-bytes";
  let sweeps = 0; const health = [];
  const counts = { checked: 2, offered: 1, expired: 1, withdrawn: 0, deferred: 0 };
  try {
    const { GET } = await importSecurityModule("app/api/cron/ticket-notices/route.ts", {
      ...base(), "@/lib/ticketing/notices": { ticketMailEnabled: async () => false },
      "@/lib/ticketing/worker-health": { recordTicketWorker: async (...args) => health.push(args) },
      "@/lib/ticketing/mail-worker": { sweepWaitlist: async () => { sweeps++; return counts; }, sweepCancellationMail: async () => 0, sweepEventChangeMail: async () => 0, sweepEventReminderMail: async () => 0, sweepPostEventReport: async () => false, deliverTicketMail: async () => "disabled" },
    });
    const url = origin + "/api/cron/ticket-notices";
    assert.equal((await GET(new NextRequest(url))).status, 401); assert.equal(sweeps, 0);
    const response = await GET(new NextRequest(url, { headers: { authorization: "Bearer " + process.env.TICKETING_CRON_SECRET } }));
    assert.equal(response.status, 200); assert.deepEqual((await response.json()).waitlist, counts);
    assert.deepEqual(health, [["waitlist", "offered=1 expired=1 withdrawn=0", true]]);
  } finally { if (previous === undefined) delete process.env.TICKETING_CRON_SECRET; else process.env.TICKETING_CRON_SECRET = previous; }
});

test("expired or superseded waitlist notices are suppressed before rendering or SMTP", async () => {
  const settled = [], email = "synthetic@example.invalid";
  const { deliverTicketMail } = await importSecurityModule("lib/ticketing/mail-worker.ts", {
    "@/lib/ticketing/notices": { ticketMailEnabled: async () => true, noticeLabels: { waitlist_available: "Oferta reservada" } },
    "@/lib/ticketing/marketplace-mode": { ticketMarketplaceMode: () => "test" },
    "@/lib/ticketing/settings": { ticketValue: async () => email },
    "@/lib/admin-settings": { getSmtpSettings: async () => ({ enabled: true }) },
    "@/lib/email-brand": { resolveBrandOrigin: async () => origin },
    "@/lib/smtp": { isSmtpConfigured: () => true, sendNotificationEmail: () => { throw Error("must not send a stale offer"); } },
    "@/lib/notifications/layout": { renderNotificationEmail: () => { throw Error("must not render a stale offer"); } },
    "@/models/TicketMailDB": { findOneAndUpdate: async () => ({ _id: offerId, eventId, recipientKind: "guest", recipientId: accountId, kind: "waitlist_available", key: "test:guest:" + accountId + ":waitlist_available:" + offerId }), updateOne: async (_filter, update) => { settled.push(update.$set.status); return { modifiedCount: 1 }; } },
    "@/models/GuestAccountDB": { findOne: () => ({ select: async () => ({ email }) }) },
    "@/models/EventDB": { findById: () => ({ select: async () => ({ eventName: "Synthetic" }) }) },
    "@/models/TicketWaitlistDB": { findOne: () => ({ select: () => ({ lean: async () => null }) }) },
  });
  assert.equal(await deliverTicketMail(), "suppressed"); assert.deepEqual(settled, ["suppressed"]);
});

test("a waitlist notice rechecks the exact offer after rendering and suppresses a withdrawn reservation", async () => {
  let rendered = 0, checked = 0, sends = 0; const settled = [], email = "synthetic@example.invalid";
  const { deliverTicketMail } = await importSecurityModule("lib/ticketing/mail-worker.ts", {
    "@/lib/ticketing/notices": { ticketMailEnabled: async () => true, noticeLabels: { waitlist_available: "Oferta reservada" } },
    "@/lib/ticketing/marketplace-mode": { ticketMarketplaceMode: () => "test" },
    "@/lib/ticketing/settings": { ticketValue: async () => email },
    "@/lib/admin-settings": { getSmtpSettings: async () => ({ enabled: true }) },
    "@/lib/email-brand": { resolveBrandOrigin: async () => origin },
    "@/lib/smtp": { isSmtpConfigured: () => true, sendNotificationEmail: async () => { sends++; } },
    "@/lib/notifications/layout": { renderNotificationEmail: content => { rendered++; assert.equal(content.ctaPath, "/ingressos/" + eventId); assert.match(content.paragraphs[1], /reservada exclusivamente.*São Paulo/); return {}; } },
    "@/models/TicketMailDB": { findOneAndUpdate: async () => ({ _id: offerId, eventId, recipientKind: "guest", recipientId: accountId, kind: "waitlist_available", key: "test:guest:" + accountId + ":waitlist_available:" + offerId }), updateOne: async (_filter, update) => { if (update.$set.status) settled.push(update.$set.status); return { modifiedCount: 1 }; }, exists: async () => true },
    "@/models/GuestAccountDB": { findOne: () => ({ select: async () => ({ email }) }), exists: async () => true },
    "@/models/EventDB": { findById: () => ({ select: async () => ({ eventName: "Synthetic" }) }) },
    "@/models/EventTicketConfigDB": { findOne: () => ({ select: () => ({ lean: async () => ({ publicationPausedAt: null }) }) }) },
    "@/models/TicketWaitlistDB": { findOne: () => ({ select: () => ({ lean: async () => ({ offerId, offerExpiresAt: new Date(Date.now() + 60000) }) }) }), exists: async filter => { checked++; assert.equal(filter.accountId, accountId); assert.equal(filter.eventId, eventId); assert.equal(filter.offerId, offerId); return false; } },
  });
  assert.equal(await deliverTicketMail(), "suppressed"); assert.equal(rendered, 1); assert.equal(checked, 1); assert.equal(sends, 0); assert.deepEqual(settled, ["suppressed"]);
});

test.each(["before rendering", "after rendering", "until expiry"])("publication pause %s defers the same offer notice without starting SMTP", async phase => {
  const email = "synthetic@example.invalid", deadline = new Date(Date.now() + 45000), key = "test:guest:" + accountId + ":waitlist_available:" + offerId;
  const row = { _id: offerId, eventId, recipientKind: "guest", recipientId: accountId, kind: "waitlist_available", key, status: "queued", nextAttemptAt: new Date(0), sendStartedAt: null, claimToken: null, leaseUntil: null };
  let paused = phase !== "after rendering", pauseWhileRendering = phase === "after rendering", live = true, sends = 0;
  const { deliverTicketMail } = await importSecurityModule("lib/ticketing/mail-worker.ts", {
    "@/lib/ticketing/notices": { ticketMailEnabled: async () => true, noticeLabels: { waitlist_available: "Oferta reservada" } },
    "@/lib/ticketing/marketplace-mode": { ticketMarketplaceMode: () => "test" },
    "@/lib/ticketing/settings": { ticketValue: async () => email },
    "@/lib/admin-settings": { getSmtpSettings: async () => ({ enabled: true }) },
    "@/lib/email-brand": { resolveBrandOrigin: async () => origin },
    "@/lib/smtp": { isSmtpConfigured: () => true, sendNotificationEmail: async () => { sends++; } },
    "@/lib/notifications/layout": { renderNotificationEmail: () => { if (pauseWhileRendering) paused = true; return {}; } },
    "@/models/TicketMailDB": {
      findOneAndUpdate: async (_filter, update) => { if (row.status !== "queued" || row.nextAttemptAt > new Date()) return null; Object.assign(row, update.$set); return { ...row }; },
      updateOne: async (filter, update) => { if (filter.claimToken !== row.claimToken || filter.status !== row.status || Object.hasOwn(filter, "sendStartedAt") && filter.sendStartedAt !== row.sendStartedAt) return { modifiedCount: 0 }; Object.assign(row, update.$set); return { modifiedCount: 1 }; },
      exists: async filter => filter.claimToken === row.claimToken && filter.status === row.status,
    },
    "@/models/GuestAccountDB": { findOne: () => ({ select: async () => ({ email }) }), exists: async () => true },
    "@/models/EventDB": { findById: () => ({ select: async () => ({ eventName: "Synthetic" }) }) },
    "@/models/EventTicketConfigDB": { findOne: () => ({ select: () => ({ lean: async () => ({ publicationPausedAt: paused ? new Date() : null }) }) }) },
    "@/models/TicketWaitlistDB": { findOne: () => ({ select: () => ({ lean: async () => live ? { offerId, offerExpiresAt: deadline } : null }) }), exists: async () => live },
  });
  for (let attempt = 0; attempt < 3; attempt++) {
    row.nextAttemptAt = new Date(0);
    assert.equal(await deliverTicketMail(), "deferred"); assert.equal(sends, 0); assert.equal(row.status, "queued");
    assert.equal(row.key, key); assert.equal(row.sendStartedAt, null); assert.equal(row.claimToken, null); assert.equal(row.leaseUntil, null);
    assert.ok(row.nextAttemptAt > new Date()); assert.ok(row.nextAttemptAt <= deadline);
  }
  row.nextAttemptAt = new Date(0);
  if (phase === "until expiry") {
    live = false;
    assert.equal(await deliverTicketMail(), "suppressed"); assert.equal(sends, 0);
  } else {
    paused = false; pauseWhileRendering = false;
    assert.equal(await deliverTicketMail(), "accepted"); assert.equal(sends, 1); assert.equal(row.key, key);
  }
  assert.equal(await deliverTicketMail(), "empty");
});
