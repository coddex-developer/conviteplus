import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { test } from "node:test";
import ts from "typescript";
import nextServer from "next/server.js";
import { contractTestDependencies } from "./helpers/api-contract.mjs";
import { createApiContract } from "../shared/http/contract.mjs";
import * as routeContract from "../shared/http/route.mjs";

const { NextRequest } = nextServer;
const require = createRequire(import.meta.url);
const origin = "https://conviteplus.test";
const accountId = "507f1f77bcf86cd799439010";
const eventId = "507f1f77bcf86cd799439013";
function load(filename, dependencies) {
  const source = readFileSync(new URL("../" + filename, import.meta.url), "utf8");
  const { outputText } = ts.transpileModule(source, { compilerOptions: {
    module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true,
  } });
  const deps = { "@/shared/http/contract": contractTestDependencies(), "@/shared/http/route": routeContract, ...dependencies };
  const mod = { exports: {} };
  Function("require", "module", "exports", outputText)(name => Object.hasOwn(deps, name) ? deps[name] : name === "@/lib/google-email-authority" ? load("lib/google-email-authority.ts", {}) : name === "@/lib/privacy/guard" ? load("lib/privacy/guard.ts", dependencies) : require(name), mod, mod.exports);
  return mod.exports;
}
function json(path, method, data, headers = {}) {
  return new NextRequest(origin + path, { method, headers: { origin, "content-type": "application/json", ...headers }, body: JSON.stringify(data) });
}

test("guest photo contract authorizes before upload, bounds actual JSON bytes and preserves account scope", async () => {
  let authenticated = true, uploads = 0, updates = 0;
  const { PATCH } = load("app/api/guest/account/photo/route.ts", {
    "@/lib/guest-auth": { getGuestSessionIdentity: async () => authenticated ? { accountId } : null, guestAuthorizationError: () => new Response(null, { status: 401 }) },
    "@/lib/profile-photo": { uploadProfilePhoto: async (id) => { assert.equal(id, accountId); uploads++; return "https://example.invalid/photo.jpg"; }, deleteProfilePhoto: async () => {} },
    "@/models/GuestAccountDB": { findOneAndUpdate(filter) { updates++; assert.deepEqual(filter, { _id: accountId, active: { $ne: false } }); return { select: () => ({ lean: async () => ({}) }) }; } },
  });
  const path = "/api/guest/account/photo", valid = { photo: "data:image/jpeg;base64,AAAA" };
  authenticated = false;
  assert.equal((await PATCH(json(path, "PATCH", valid))).status, 401);
  authenticated = true;
  assert.equal((await PATCH(json(path, "PATCH", valid, { origin: "https://foreign.invalid" }))).status, 403);
  assert.equal((await PATCH(json(path, "PATCH", valid, { "content-type": "text/plain" }))).status, 415);
  assert.equal((await PATCH(json(path, "PATCH", { photo: "A".repeat(900129) }))).status, 413);
  assert.equal((await PATCH(json(path, "PATCH", { ...valid, accountId: "other" }))).status, 400);
  assert.equal(uploads, 0);
  const response = await PATCH(json(path, "PATCH", valid));
  assert.equal(response.status, 200);
  assert.equal(uploads, 1); assert.equal(updates, 1);
  assert.equal((await response.json()).picture, "https://example.invalid/photo.jpg");
  assert.equal(response.headers.get("cache-control"), "private, no-store");
  assert.match(response.headers.get("x-request-id"), /^[a-f0-9-]{36}$/);
});

test("Google One Tap rejects cross-site and oversized credentials before an external token exchange", async () => {
  const { POST } = load("app/api/guest/auth/google/one-tap/route.ts", {
    "@/lib/admin-settings": { getGoogleOAuthSettings: async () => ({ enabled: true, publicAppUrl: origin }) },
    "@/lib/guest-login": { safeGuestReturnTo: () => "/convidado" },
    "@/lib/google-profile": { googleProfilePicture: () => null },
    "@/lib/mongodb": async () => { throw Error("Must not reach database"); },
    "@/lib/session": {}, "@/lib/guest-email": {}, "@/models/GuestAccountDB": {},
  });
  const path = "/api/guest/auth/google/one-tap";
  assert.equal((await POST(json(path, "POST", { credential: "A".repeat(30) }, { "sec-fetch-site": "cross-site" }))).status, 403);
  assert.equal((await POST(json(path, "POST", { credential: "A".repeat(33000) }))).status, 413);
  assert.equal((await POST(json(path, "POST", { credential: "A".repeat(30), role: "admin" }))).status, 400);
});

test("Google One Tap rejects malformed raw bytes before reading OAuth settings", async () => {
  let settingsReads = 0;
  const { POST } = load("app/api/guest/auth/google/one-tap/route.ts", {
    "@/lib/admin-settings": { getGoogleOAuthSettings: async () => { settingsReads++; return { enabled: false }; } },
    "@/lib/guest-login": {}, "@/lib/google-profile": {}, "@/lib/mongodb": {},
    "@/lib/session": {}, "@/lib/guest-email": {}, "@/models/GuestAccountDB": {},
  });
  const response = await POST(new NextRequest(origin + "/api/guest/auth/google/one-tap", {
    method: "POST", headers: { origin, "content-type": "application/json" }, body: Buffer.from("{"),
  }));
  assert.equal(response.status, 400);
  assert.equal((await response.json()).code, "INVALID_BODY");
  assert.equal(settingsReads, 0);
});

test("legacy guest mutation guards accept loopback aliases only in isolated local tests", async () => {
  const previous = { isolated: process.env.TICKETING_ISOLATED_TEST_DATABASE, vercel: process.env.VERCEL };
  const unreachable = () => { throw Error("invalid request must not reach domain writes"); };
  const common = {
    "@/lib/mongodb": async () => {},
    "@/lib/guest-auth": { getGuestSessionIdentity: async () => null, guestAuthorizationError: () => new Response(null, { status: 401 }) },
    "@/lib/ticketing/settings": { ticketValue: async () => "true" },
    "@/lib/ticketing/request-body": { readSmallJson: request => request.json() },
    "@/lib/ticketing/financial-rate": { allowFinancialAction: unreachable },
    "@/lib/ticketing/service": {}, "@/lib/db-transaction": {}, "@/lib/ticketing/holder": {},
    "@/lib/ticketing/lot-sequence-rules": {}, "@/lib/ticketing/marketplace": { marketplaceSettings: unreachable },
    "@/lib/ticketing/marketplace-mode": {}, "@/lib/guest-otp": {}, "@/lib/support-email": {}, "@/lib/support-display": {},
    "@/lib/support-write": { createSupportTicketForAccount: unreachable },
    ...Object.fromEntries(["EventDB", "EventTicketConfigDB", "EventTicketLotDB", "EventTicketDB", "GuestAccountDB", "TicketWaitlistDB", "EventTicketOrderDB", "TicketTrafficDB", "UserDB", "SupportTicketDB", "SupportMessageDB"].map(name => ["@/models/" + name, {}])),
  };
  const cases = [
    ["conta/suspensa", true, 400],
    ["guest/events/[id]/ticket-waitlist", true, 400],
    ["guest/events/[id]/ticket", true, 401],
    ["guest/ticket-orders/[id]/resume", false, 404],
    ["public/ingressos/[id]/metrics", true, 400],
  ].map(([route, body, expected]) => ({ route, body, expected, POST: load("app/api/" + route + "/route.ts", common).POST }));
  const context = { params: Promise.resolve({ id: "invalid" }) };
  const request = (entry, requestOrigin = "http://127.0.0.1:3100", extra = {}, urlOrigin = "http://127.0.0.1:3100") => new NextRequest(urlOrigin + "/api/" + entry.route.replace("[id]", "invalid"), {
    method: "POST", headers: { ...(requestOrigin === null ? {} : { origin: requestOrigin }), ...(entry.body ? { "content-type": "application/json" } : {}), ...extra }, ...(entry.body ? { body: "{}" } : {}),
  });
  try {
    process.env.TICKETING_ISOLATED_TEST_DATABASE = "true";
    delete process.env.VERCEL;
    assert.equal(request(cases[0]).nextUrl.origin, "http://localhost:3100", "NextURL normalizes loopback aliases");
    for (const entry of cases) {
      assert.equal((await entry.POST(request(entry), context)).status, entry.expected, entry.route);
      for (const invalidOrigin of [null, "http://127.0.0.1:3200", "http://outside.invalid:3100", "https://localhost:3100", "http://127.0.0.1:3100/path"]) {
        assert.equal((await entry.POST(request(entry, invalidOrigin), context)).status, 403, entry.route + " rejects " + invalidOrigin);
      }
      assert.equal((await entry.POST(request(entry, undefined, { "sec-fetch-site": "cross-site" }), context)).status, 403, entry.route);
      assert.equal((await entry.POST(request(entry, "http://outside.invalid:3100", { "x-forwarded-host": "outside.invalid:3100" }), context)).status, 403, entry.route);
    }
    for (const vercel of ["1", undefined]) {
      if (vercel) process.env.VERCEL = vercel; else delete process.env.VERCEL;
      process.env.TICKETING_ISOLATED_TEST_DATABASE = vercel ? "true" : "false";
      for (const entry of cases) {
        assert.equal((await entry.POST(request(entry), context)).status, 403, entry.route + " rejects production aliases");
        assert.equal((await entry.POST(request(entry, origin, {}, origin), context)).status, entry.expected, entry.route + " preserves exact origin");
      }
    }
  } finally {
    if (previous.isolated === undefined) delete process.env.TICKETING_ISOLATED_TEST_DATABASE; else process.env.TICKETING_ISOLATED_TEST_DATABASE = previous.isolated;
    if (previous.vercel === undefined) delete process.env.VERCEL; else process.env.VERCEL = previous.vercel;
  }
});

test("legacy verification links require expiry and consume a proof atomically for the exact email", async () => {
  const proof = "H".repeat(43), token = accountId + "." + proof;
  let expiry, savedHash = "expected-hash", currentEmail = "guest@example.invalid", writes = 0;
  const { GET } = load("app/api/guest/email/verify/route.ts", {
    "@/lib/mongodb": async () => {},
    "@/lib/guest-email": {
      splitEmailVerificationToken: () => ({ accountId, random: proof, hash: "expected-hash" }),
      isValidVerificationToken: (_raw, hash) => hash === "expected-hash",
    },
    "@/models/GuestAccountDB": {
      findById: () => ({ select: async () => ({ _id: accountId, email: currentEmail, emailVerificationTokenHash: savedHash, emailVerificationExpiresAt: expiry }) }),
      updateOne: async (filter, update) => {
        assert.equal(filter._id, accountId); assert.equal(filter.email, currentEmail);
        assert.deepEqual(filter.active, { $ne: false });
        assert.ok(filter.emailVerificationExpiresAt.$gt instanceof Date);
        assert.deepEqual(update.$set, { emailVerified: true });
        assert.deepEqual(Object.keys(update.$unset).sort(), ["emailVerificationExpiresAt", "emailVerificationTokenHash"]);
        if (!savedHash || filter.emailVerificationTokenHash !== savedHash) return { modifiedCount: 0 };
        savedHash = null; writes++; return { modifiedCount: 1 };
      },
    },
  });
  const request = () => new NextRequest(origin + "/api/guest/email/verify?token=" + token);
  const destination = response => new URL(response.headers.get("location")).searchParams.get("email");
  expiry = undefined;
  assert.equal(destination(await GET(request())), "expired");
  expiry = new Date(Date.now() - 1);
  assert.equal(destination(await GET(request())), "expired");
  assert.equal(writes, 0);
  expiry = new Date(Date.now() + 60_000);
  const responses = await Promise.all([GET(request()), GET(request())]);
  assert.deepEqual(responses.map(destination).sort(), ["invalid", "verified"]);
  assert.equal(writes, 1);
  assert.equal(destination(await GET(request())), "invalid");
  assert.equal(destination(await GET(new NextRequest(origin + "/api/guest/email/verify?token=" + accountId + ".too-short"))), "invalid");
});

test("unsubscribe keeps signed-capability HTML and rejects duplicate or oversized form input", async () => {
  let changes = 0;
  const { GET, POST } = load("app/api/notificacoes/descadastrar/route.ts", {
    "@/lib/mongodb": async () => {},
    "@/lib/notifications/unsubscribe": { readUnsubscribeToken: raw => raw === "signed-proof" ? accountId : null },
    "@/models/UserDB": { updateOne: async (filter) => { assert.deepEqual(filter, { _id: accountId, role: "organizer" }); changes++; } },
    "@/models/NotificationOutboxDB": { updateMany: async (filter) => { assert.equal(filter.recipientUserId, accountId); assert.equal(filter.category, "commercial"); } },
  });
  const path = origin + "/api/notificacoes/descadastrar";
  const form = body => new NextRequest(path, { method: "POST", body: new URLSearchParams(body) });
  const preview = await GET(new NextRequest(path + "?token=" + accountId + "." + "a".repeat(64)));
  assert.match(await preview.text(), /<form method="post">/);
  assert.equal(preview.headers.get("content-type"), "text/html; charset=utf-8");
  assert.equal((await POST(form([["token", "signed-proof"], ["token", "signed-proof"]]))).status, 200);
  assert.equal(changes, 0);
  assert.equal((await POST(form({ token: "x".repeat(2200) }))).status, 413);
  const saved = await POST(form({ token: "signed-proof" }));
  assert.equal(saved.status, 200); assert.match(await saved.text(), /Preferência registrada/);
  assert.equal(changes, 1); assert.match(saved.headers.get("content-security-policy"), /form-action 'self'/);
});

test("anonymous ticket metrics retain consent, empty 204 and only an event-wide rate bucket", async () => {
  let enabled = false, writes = 0, rates = 0;
  const { POST } = load("app/api/public/ingressos/[id]/metrics/route.ts", {
    "@/shared/http/contract": { withApiContract: createApiContract({ consumeRate: () => { throw Error("Metrics must not use a visitor rate identifier"); } }) },
    "@/lib/ticketing/settings": { ticketValue: async () => enabled ? "true" : "false" },
    "@/lib/mongodb": async () => {},
    "@/lib/ticketing/financial-rate": { allowFinancialAction: async (action, subject, limit) => { rates++; assert.equal(action, "ticket-metrics"); assert.equal(subject, eventId); assert.equal(limit, 500); return true; } },
    "@/models/EventDB": { findOne: () => ({ select: async () => ({ published: true }) }) },
    "@/models/EventTicketConfigDB": { exists: async () => true },
    "@/models/TicketTrafficDB": { updateOne: async (filter, change) => { writes++; assert.deepEqual(Object.keys(filter).sort(), ["day", "eventId"]); assert.deepEqual(change, { $inc: { views: 1 } }); } },
  });
  const path = "/api/public/ingressos/" + eventId + "/metrics", context = { params: Promise.resolve({ id: eventId }) };
  assert.equal((await POST(new NextRequest(origin + path, { method: "POST" }), context)).status, 404);
  enabled = true;
  assert.equal((await POST(json(path, "POST", { kind: "view", consent: false }), context)).status, 400);
  assert.equal(writes, 0); assert.equal(rates, 0);
  const response = await POST(json(path, "POST", { kind: "view", consent: true }), context);
  assert.equal(response.status, 204); assert.equal(await response.text(), "");
  assert.equal(writes, 1); assert.equal(rates, 1); assert.ok(response.headers.get("x-request-id"));
});

test("guest dashboard cursors bound both collections and preserve account isolation across equal timestamps", async () => {
  const pagination = load("features/guest/server/list-pagination.ts", {});
  const http = await import("../shared/http/route.mjs");
  const at = new Date("2026-01-01T00:00:00.000Z");
  const rows = Array.from({ length: 53 }, (_, n) => ({
    _id: (1000 + n).toString(16).padStart(24, "0"), accountId, eventId,
    createdAt: at, name: "Fixture", status: "confirmed", companionCount: 0,
  }));
  const requests = Array.from({ length: 3 }, (_, n) => ({
    _id: (2000 + n).toString(16).padStart(24, "0"), accountId, eventId, updatedAt: at, status: "pending",
  }));
  let responseQueries = 0, requestQueries = 0;
  function collection(all, field, count) {
    return { find(filter) {
      count(); assert.equal(filter.accountId, accountId);
      let selected = all.filter(row => row.accountId === filter.accountId);
      if (filter.$or) {
        const [earlier, tied] = filter.$or;
        assert.ok(earlier[field].$lt instanceof Date);
        selected = selected.filter(row => row[field] < earlier[field].$lt || +row[field] === +tied[field] && row._id < tied._id.$lt);
      }
      return { sort(order) {
        assert.deepEqual(order, { [field]: -1, _id: -1 });
        selected.sort((a, b) => +b[field] - +a[field] || b._id.localeCompare(a._id));
        return { limit(limit) { assert.equal(limit, 51); return { lean: async () => selected.slice(0, limit) }; } };
      } };
    } };
  }
  const { GET } = load("app/api/guest/dashboard/route.ts", {
    "@/features/guest/server/list-pagination": pagination,
    "@/shared/http/route": http,
    "@/shared/http/rate-limit": { rateLimit: async () => true },
    "@/lib/guest-auth": { getGuestSessionIdentity: async () => ({ accountId }) },
    "@/lib/admin-settings": { getGoogleOAuthSettings: async () => ({ enabled: false }) },
    "@/lib/guest-account": { getGuestAccount: async () => ({ name: "Fixture" }), guestAccountForClient: account => ({ ...account, migrationRequired: false }) },
    "@/lib/invitation-visibility": { confirmationDeadlinePassed: () => false, closedInvitationSummary: x => x },
    "@/lib/billing": { isEventPublicationActive: async () => true },
    "@/models/RSVPDB": collection([...rows, { ...rows[0], _id: "ffffffffffffffffffffffff", accountId: "other" }], "createdAt", () => responseQueries++),
    "@/models/ParticipationRequestDB": collection(requests, "updatedAt", () => requestQueries++),
    "@/models/EventDB": { find: () => ({ select: () => ({ lean: async () => [{ _id: eventId, eventName: "Fixture", published: true }] }) }) },
  });
  const first = await GET(new NextRequest(origin + "/api/guest/dashboard"));
  assert.equal(first.status, 200);
  const page = await first.json();
  assert.equal(page.responses.length, 50); assert.equal(page.requests.length, 3); assert.ok(page.nextCursor);
  const decoded = pagination.readGuestDashboardCursor(page.nextCursor);
  assert.equal(decoded.requestsDone, true); assert.equal(decoded.responsesDone, false);
  const next = await (await GET(new NextRequest(origin + "/api/guest/dashboard?cursor=" + page.nextCursor))).json();
  assert.equal(next.responses.length, 3); assert.equal(next.requests.length, 0); assert.equal(next.nextCursor, null);
  const combined = [...page.responses, ...next.responses].map(row => row._id);
  assert.equal(new Set(combined).size, 53);
  assert.deepEqual(new Set(combined), new Set(rows.map(row => row._id)));
  assert.equal(responseQueries, 2); assert.equal(requestQueries, 1);
  const invalid = await GET(new NextRequest(origin + "/api/guest/dashboard?cursor=__invalid__"));
  assert.equal(invalid.status, 400); assert.equal((await invalid.json()).code, "INVALID_QUERY");
  assert.equal(responseQueries, 2);
});

test("RSVP lookup keeps its array format and advertises the next bounded page without accepting cursor operators", async () => {
  const pagination = load("features/guest/server/list-pagination.ts", {});
  const at = new Date("2026-01-01T00:00:00.000Z");
  const rows = Array.from({ length: 102 }, (_, n) => ({
    _id: (3000 + n).toString(16).padStart(24, "0"), accountId, eventId, createdAt: at, name: "Fixture", status: "confirmed", companionCount: 0,
  })).reverse();
  const { POST } = load("app/api/rsvp/lookup/route.ts", {
    "@/features/guest/server/list-pagination": pagination,
    "@/lib/mongodb": async () => {},
    "@/lib/guest-auth": { getGuestSessionIdentity: async () => ({ accountId }), guestAuthorizationError: () => new Response(null, { status: 401 }) },
    "@/lib/invitation-visibility": { confirmationDeadlinePassed: () => false, closedInvitationSummary: x => x },
    "@/lib/billing": { isEventPublicationActive: async () => true },
    "@/models/RSVPDB": { find(filter) {
      assert.equal(filter.accountId, accountId);
      const selected = filter.$or ? rows.filter(row => row._id < filter.$or[1]._id.$lt) : rows;
      return { sort: order => { assert.deepEqual(order, { createdAt: -1, _id: -1 }); return { limit: n => { assert.equal(n, 101); return { lean: async () => selected.slice(0, n) }; } }; } };
    } },
    "@/models/EventDB": { find: () => ({ select: () => ({ lean: async () => [{ _id: eventId, published: true }] }) }) },
  });
  const request = cursor => new NextRequest(origin + "/api/rsvp/lookup" + (cursor ? "?cursor=" + cursor : ""), { method: "POST", headers: { origin } });
  const first = await POST(request()); const data = await first.json();
  assert.equal(data.length, 100); assert.ok(Array.isArray(data));
  const cursor = first.headers.get("x-next-cursor"); assert.ok(cursor);
  const second = await POST(request(cursor)); assert.equal((await second.json()).length, 2); assert.equal(second.headers.get("x-next-cursor"), null);
  const malicious = Buffer.from(JSON.stringify({ at: at.toISOString(), id: { $ne: accountId } })).toString("base64url");
  const invalid = await POST(request(malicious)); assert.equal(invalid.status, 400); assert.equal((await invalid.json()).code, "INVALID_QUERY");
});
