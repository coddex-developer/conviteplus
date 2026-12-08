import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { test } from "node:test";
import ts from "typescript";
import nextServer from "next/server.js";
import { contractTestDependencies } from "./helpers/api-contract.mjs";

const requirePackage = createRequire(import.meta.url);
const { NextRequest } = nextServer;
const origin = "https://conviteplus.test";
const adminId = "507f1f77bcf86cd799439010";
const recordId = "507f1f77bcf86cd799439020";
const eventId = "507f1f77bcf86cd799439030";
const accountId = "507f1f77bcf86cd799439040";

function loadSource(path, dependencies) {
  if (dependencies["@/lib/admin-auth"]?.getAdminSession && !dependencies["@/lib/admin-auth"].getFreshAdminSession) {
    dependencies = { ...dependencies, "@/lib/admin-auth": { ...dependencies["@/lib/admin-auth"], getFreshAdminSession: dependencies["@/lib/admin-auth"].getAdminSession } };
  }
  const source = readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true },
  });
  const mod = { exports: {} };
  const contract = contractTestDependencies();
  Function("require", "module", "exports", outputText)(name => {
    if (name === "@/shared/http/contract") return contract;
    return Object.hasOwn(dependencies, name) ? dependencies[name] : requirePackage(name);
  }, mod, mod.exports);
  return mod.exports;
}

function request(path, method, body, headers = {}) {
  return new NextRequest(origin + path, {
    method, headers: { Origin: origin, "Content-Type": "application/json", ...headers },
    ...(body === undefined ? {} : { body: typeof body === "string" ? body : JSON.stringify(body) }),
  });
}

test("admin guest creation authenticates and bounds input before writes, and rolls back when audit fails", async () => {
  let authorized = false;
  let failAudit = false;
  let rows = [];
  let audits = [];
  const session = {};
  const { POST } = loadSource("app/api/admin/convidados/route.ts", {
    "@/lib/admin-auth": { getAdminSession: async () => authorized ? { id: adminId } : null },
    "@/lib/phone": { PhoneSchema: requirePackage("zod").z.string().regex(/^\+\d{10,15}$/) },
    "@/lib/db-transaction": { withDbTransaction: async work => {
      const before = structuredClone({ rows, audits });
      try { return await work(session); }
      catch (error) { rows = before.rows; audits = before.audits; throw error; }
    } },
    "@/models/GuestAccountDB": class {
      constructor(data) { Object.assign(this, data, { _id: accountId }); }
      async save(options) { assert.equal(options.session, session); rows.push({ ...this }); return this; }
    },
    "@/lib/audit": { recordAudit: async (entry, actualSession) => {
      assert.equal(actualSession, session);
      if (failAudit) throw new Error("database diagnostic must stay private");
      audits.push(entry);
    } },
  });
  const payload = { name: "Convidado de teste", email: "guest@example.test", phone: "" };
  assert.equal((await POST(request("/api/admin/convidados", "POST", payload))).status, 401);
  authorized = true;
  assert.equal((await POST(request("/api/admin/convidados", "POST", payload, { Origin: "https://foreign.test" }))).status, 403);
  assert.equal((await POST(request("/api/admin/convidados", "POST", payload, { "Content-Type": "text/plain" }))).status, 415);
  assert.equal((await POST(request("/api/admin/convidados", "POST", " ".repeat(8193)))).status, 413);
  assert.equal((await POST(request("/api/admin/convidados", "POST", { ...payload, active: false }))).status, 400);
  assert.equal(rows.length, 0);
  failAudit = true;
  const failed = await POST(request("/api/admin/convidados", "POST", payload));
  assert.equal(failed.status, 500);
  assert.doesNotMatch(await failed.text(), /diagnostic|database/);
  assert.equal(rows.length, 0);
  assert.equal(audits.length, 0);
  failAudit = false;
  const saved = await POST(request("/api/admin/convidados", "POST", payload));
  assert.equal(saved.status, 201);
  assert.deepEqual(await saved.json(), { id: accountId });
  assert.equal(saved.headers.get("cache-control"), "private, no-store");
  assert.ok(saved.headers.get("x-request-id"));
  assert.equal(rows.length, 1);
  assert.equal(audits[0].actorId, adminId);
  assert.equal(audits[0].resourceId, accountId);
  assert.equal(audits[0].action, "guest.create");
});

test("automation retry cannot commit or dispatch without its audit evidence", async () => {
  let failAudit = true;
  let inTransaction = false;
  let current = { _id: recordId, status: "failed", mode: "production", sendStartedAt: null, type: "example" };
  let settings = {};
  let dispatched = 0;
  const audits = [];
  const session = {};
  const { POST } = loadSource("app/api/admin/automacoes/route.ts", {
    "@/lib/admin-auth": { getAdminSession: async () => ({ id: adminId }) },
    "@/lib/admin-settings": {},
    "@/lib/audit": { recordAudit: async (entry, actualSession) => {
      assert.equal(actualSession, session);
      if (failAudit) throw new Error("audit unavailable");
      audits.push(entry);
    } },
    "@/lib/db-transaction": { withDbTransaction: async work => {
      const before = structuredClone({ current, settings }); inTransaction = true;
      try { return await work(session); }
      catch (error) { current = before.current; settings = before.settings; throw error; }
      finally { inTransaction = false; }
    } },
    "@/lib/email-brand": {}, "@/lib/mongodb": async () => {},
    "@/lib/notifications/catalog": { NOTIFICATION_CATALOG: { example: { essential: false } } },
    "@/lib/notifications/layout": {}, "@/lib/notifications/samples": {}, "@/lib/smtp": {},
    "@/lib/notifications/outbox": { processOutbox: async () => { assert.equal(inTransaction, false); dispatched++; } },
    "@/models/NotificationSettingDB": { findOneAndUpdate: async (_filter, update, options) => {
      assert.equal(options.session, session); settings = { ...settings, ...update.$set }; return { _id: recordId };
    } },
    "@/models/NotificationOutboxDB": {
      findOneAndUpdate: async (filter, update, options) => {
        assert.equal(options.session, session);
        assert.equal(filter.mode, "production"); assert.equal(filter.sendStartedAt, null);
        if (current.status !== filter.status) return null;
        const previous = { ...current }; Object.assign(current, update.$set); return previous;
      },
      findById: () => ({ select: () => ({ lean: async () => current }) }),
    },
  });
  const retry = () => POST(request("/api/admin/automacoes", "POST", { action: "retry", id: recordId }));
  assert.equal((await retry()).status, 500);
  assert.equal(current.status, "failed"); assert.equal(dispatched, 0);
  assert.equal((await POST(request("/api/admin/automacoes", "POST", { action: "settings", type: "example", enabled: false }))).status, 500);
  assert.deepEqual(settings, {});
  failAudit = false;
  assert.equal((await retry()).status, 200);
  assert.equal(current.status, "scheduled"); assert.equal(dispatched, 1);
  assert.equal(audits[0].action, "automation.retry");
  assert.equal((await retry()).status, 409);
  assert.equal(dispatched, 1);
});

test("admin notification detail GET is read-only and keeps the legacy-event scope", async () => {
  const auth = { getAdminSession: async () => ({ id: adminId }), adminAuthorizationError: async () => null };
  const { GET } = loadSource("app/api/dashboard/notifications/history/[type]/[id]/route.ts", {
    "@/lib/admin-auth": auth, "@/lib/mongodb": async () => {},
    "@/models/EventDB": {
      distinct: async (_key, filter) => { assert.deepEqual(filter, { organizationId: null }); return [eventId]; },
      findById: () => ({ select: () => ({ lean: async () => ({ _id: eventId, eventName: "Fixture", dateOfEvent: "2030-01-01" }) }) }),
    },
    "@/models/ParticipationRequestDB": {
      findOne: filter => { assert.deepEqual(filter.eventId, { $in: [eventId] }); return { lean: async () => ({ _id: recordId, eventId, adminReadAt: null }) }; },
      updateOne: () => assert.fail("GET must never mark a notification read"),
    },
    "@/models/RSVPChangeNotificationDB": { updateOne: () => assert.fail("GET must never write") },
  });
  const response = await GET(request("/api/dashboard/notifications/history/request/" + recordId, "GET"), { params: Promise.resolve({ type: "request", id: recordId }) });
  assert.equal(response.status, 200);
  assert.equal((await response.json()).notification.readAt, null);
});

test("admin approval rolls back the RSVP if saving its decision fails, and accepts a decision only once", async () => {
  let application = { _id: recordId, eventId, accountId, phone: "", guestName: "Fixture", status: "pending" };
  let rsvps = [];
  let failSave = true;
  const session = {};
  const auth = { getAdminSession: async () => ({ id: adminId }), adminAuthorizationError: async () => null };
  const { PATCH } = loadSource("app/api/dashboard/notifications/[id]/route.ts", {
    "@/lib/admin-auth": auth, "@/lib/mongodb": async () => {},
    "@/lib/db-transaction": { withDbTransaction: async work => {
      const before = structuredClone({ application, rsvps });
      try { return await work(session); }
      catch (error) { application = before.application; rsvps = before.rsvps; throw error; }
    } },
    "@/lib/billing": { EventPlanLimitError: class extends Error {}, requireGuestCapacity: async (_id, actualSession) => assert.equal(actualSession, session) },
    "@/models/EventDB": {
      distinct: async () => [eventId],
      findOne: filter => { assert.equal(filter.organizationId, null); return { select: () => ({ session: async actual => { assert.equal(actual, session); return { rsvpDeadline: null }; } }) }; },
    },
    "@/models/ParticipationRequestDB": { findOne: filter => {
      assert.deepEqual(filter.eventId, { $in: [eventId] });
      return { session: async actual => { assert.equal(actual, session); return {
        ...application, async save(options) {
          assert.equal(options.session, session);
          if (failSave) throw new Error("write unavailable");
          application = Object.fromEntries(Object.entries(this).filter(([key]) => key !== "save"));
        },
      }; } };
    } },
    "@/models/RSVPDB": {
      exists: () => ({ session: async actual => { assert.equal(actual, session); return rsvps.length > 0; } }),
      updateOne: async (filter, update, options) => { assert.equal(options.session, session); rsvps.push({ ...filter, ...update.$setOnInsert }); },
    },
  });
  const decide = body => PATCH(request("/api/dashboard/notifications/" + recordId, "PATCH", body), { params: Promise.resolve({ id: recordId }) });
  assert.equal((await decide({ decision: "approved", injected: true })).status, 400);
  assert.equal((await decide({ decision: "approved" })).status, 500);
  assert.equal(application.status, "pending"); assert.equal(rsvps.length, 0);
  failSave = false;
  assert.equal((await decide({ decision: "approved" })).status, 200);
  assert.equal(application.status, "approved"); assert.equal(rsvps.length, 1);
  assert.equal((await decide({ decision: "rejected" })).status, 409);
  assert.equal(application.status, "approved"); assert.equal(rsvps.length, 1);
});

test("admin subscription nonce replays exactly once and rejects changed or unverified historical input", async () => {
  const ObjectId = requirePackage("mongoose").Types.ObjectId;
  const organizationId = "507f1f77bcf86cd799439050";
  const planId = "507f1f77bcf86cd799439060";
  const plan = { _id: new ObjectId(planId), name: "Fixture", priceCents: 1000, maxActiveEvents: 2, periodDays: 30 };
  const session = {};
  const audits = new Map();
  let locked = false;
  let subscription = null;
  let writes = 0;
  const { POST } = loadSource("app/api/admin/assinaturas/route.ts", {
    "@/lib/admin-auth": { getAdminSession: async () => ({ id: adminId }) },
    "@/lib/db-transaction": { withDbTransaction: async work => { locked = false; return work(session); } },
    "@/lib/billing": { lockOrganizationBilling: async (id, actual) => { assert.equal(id, organizationId); assert.equal(actual, session); locked = true; return true; } },
    "@/models/AuditLogDB": { findOne: ({ operationKey }) => ({ select: () => ({ session: actual => {
      assert.equal(actual, session); assert.equal(locked, true, "organization must be locked before the replay check");
      return { lean: async () => audits.get(operationKey) ?? null };
    } }) }) },
    "@/lib/audit": { recordAudit: async (entry, actual) => {
      assert.equal(actual, session); assert.match(entry.operationFingerprint, /^[a-f0-9]{64}$/);
      assert.equal(audits.has(entry.operationKey), false); audits.set(entry.operationKey, entry);
    } },
    "@/models/PlanDB": { findOne: () => ({ session: () => ({ lean: async () => plan }) }) },
    "@/models/SubscriptionDB": {
      findOne: () => ({ session: async actual => { assert.equal(actual, session); return subscription; } }),
      findOneAndUpdate: async (_filter, update, options) => {
        assert.equal(options.session, session); writes++;
        subscription = { _id: recordId, ...update.$set }; return subscription;
      },
    },
  });
  const input = { action: "grant", organizationId, planId, reason: "Concessão de teste", nonce: "c0a80121-1234-4abc-8abc-111111111111" };
  const call = body => POST(request("/api/admin/assinaturas", "POST", body));
  assert.equal((await call(input)).status, 200);
  const expiresAt = subscription.expiresAt.getTime();
  const replayed = await call({ ...input, organizationId: organizationId.toUpperCase(), planId: planId.toUpperCase(), nonce: input.nonce.toUpperCase() });
  assert.equal(replayed.status, 200); assert.equal(writes, 1); assert.equal(subscription.expiresAt.getTime(), expiresAt);
  const conflict = await call({ ...input, planId: accountId });
  assert.equal(conflict.status, 409); assert.equal((await conflict.json()).code, "IDEMPOTENCY_CONFLICT");
  assert.equal((await call({ action: "revoke", organizationId, reason: input.reason, nonce: input.nonce })).status, 409);
  assert.equal(writes, 1);
  const historical = [...audits.values()][0]; delete historical.operationFingerprint;
  assert.equal((await call(input)).status, 409);
  assert.equal(writes, 1);
});
