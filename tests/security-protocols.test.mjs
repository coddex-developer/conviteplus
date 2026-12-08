import assert from "node:assert/strict";
import { test } from "vitest";
import { memoryWebhookReplay } from "./helpers/security-protocols-vitest.mjs";
import { importSecurityModule as loadImageSource } from "./helpers/security-module-vitest.mjs";
import { createApiContract } from "../shared/http/contract.mjs";

test("webhook delivery replay executes once, retries failures and isolates environments", async () => {
  const { withWebhookReplayProtection: run } = await memoryWebhookReplay();
  let calls = 0;
  const signature = "ts=1760000000000,v1=" + "a".repeat(64);
  const execute = async () => { calls++; return new Response(null, { status: 204 }); };
  assert.equal((await run("test:order-a", "request-a", signature, execute)).status, 204);
  assert.equal((await run("test:order-a", "request-a", signature, execute)).status, 200);
  assert.equal(calls, 1);
  await run("production:order-a", "request-a", signature, execute); assert.equal(calls, 2);
  const failed = async () => { calls++; return new Response(null, { status: 503 }); };
  assert.equal((await run("test:order-b", "request-a", signature, failed)).status, 503);
  assert.equal((await run("test:order-b", "request-a", signature, execute)).status, 204);
  assert.equal(calls, 4);
  let release;
  const slow = run("test:order-c", "request-a", signature, async () => { await new Promise(resolve => { release = resolve; }); return new Response(null, { status: 200 }); });
  await new Promise(resolve => setImmediate(resolve));
  const concurrent = await run("test:order-c", "request-a", signature, execute);
  assert.equal(concurrent.status, 503); assert.equal(concurrent.headers.get("retry-after"), "5");
  release(); await slow; assert.equal(calls, 4);
});

test("resource boundary rejects foreign organizations, invalid IDs and absent gate grants before handlers", async () => {
  let current = null, queries = 0, gate = null;
  const owner = { organizationId: "650000000000000000000004", userId: "650000000000000000000006" };
  const event = "650000000000000000000001";
  const { authorizeOrganizerEventRoute, authorizeGateEventRoute } = await loadImageSource("features/accounts/server/organizer-event-authorization.ts", {
    "@/lib/organizer-auth": { getOrganizerScope: async () => current },
    "@/lib/ticketing/gate-scope": { getTicketGateScope: async () => gate },
    "@/models/EventDB": { exists: async filter => { queries++; return filter._id === event && filter.organizationId === owner.organizationId ? { _id: event } : null; } },
  });
  const context = { params: Promise.resolve({ id: event }) };
  assert.equal(await authorizeOrganizerEventRoute({}, context), null); assert.equal(queries, 0);
  current = { ...owner, organizationId: "650000000000000000000005" };
  const foreign = await authorizeOrganizerEventRoute({}, context);
  assert.equal(foreign.status, 404);
  assert.deepEqual(await foreign.json(), { message: "Evento não encontrado." });
  current = owner;
  assert.deepEqual(await authorizeOrganizerEventRoute({}, context), { subject: owner.organizationId + ":" + owner.userId });
  const invalid = await authorizeOrganizerEventRoute({}, { params: Promise.resolve({ id: "bad-id" }) });
  const missing = await authorizeOrganizerEventRoute({}, { params: Promise.resolve({ id: "650000000000000000009999" }) });
  assert.equal(invalid.status, 404); assert.equal(missing.status, 404);
  assert.deepEqual(await invalid.json(), await missing.json());
  assert.equal(await authorizeGateEventRoute({}, context), null);
  gate = owner; assert.ok(await authorizeGateEventRoute({}, context));

  // The real contract must preserve resource denial, rather than conflate it
  // with an absent session, and must not parse an attacker's malformed body.
  let handlers = 0, rateChecks = 0;
  const route = createApiContract({ consumeRate: () => { rateChecks++; return true; } })({
    method: "PATCH", route: "/api/organizador/eventos/[id]", kind: "private",
    authorize: authorizeOrganizerEventRoute, origin: "same-origin",
    body: { type: "json", maxBytes: 1024 }, rate: { limit: 10, seconds: 60 },
  }, () => { handlers++; return Response.json({ ok: true }); });
  for (const [scope, status, code] of [[null, 401, "UNAUTHENTICATED"], [{ ...owner, organizationId: "650000000000000000000005" }, 404, "NOT_FOUND"]]) {
    current = scope;
    const request = new Request("https://example.invalid/api/organizador/eventos/" + event, {
      method: "PATCH", headers: { Origin: "https://example.invalid", "Content-Type": "application/json" }, body: "{",
    });
    const response = await route(request, context);
    assert.equal(response.status, status); assert.equal((await response.json()).code, code);
    assert.equal(response.headers.get("cache-control"), "private, no-store");
    assert.ok(response.headers.get("x-request-id"));
    assert.equal(request.bodyUsed, false);
  }
  assert.equal(handlers, 0); assert.equal(rateChecks, 0);
  current = owner;
  const allowed = await route(new Request("https://example.invalid/api/organizador/eventos/" + event, {
    method: "PATCH", headers: { Origin: "https://example.invalid", "Content-Type": "application/json" }, body: "{}",
  }), context);
  assert.equal(allowed.status, 200); assert.equal(handlers, 1); assert.equal(rateChecks, 1);
});

test("retention minimizes only terminal deliveries and never expires financial records or uncertain sends", async () => {
  const calls = [];
  const deps = { "@/lib/mongodb": async () => {} };
  for (const name of ["EmailNotificationDB", "NotificationOutboxDB", "WebhookEventDB"]) deps["@/models/" + name] = {
    updateMany: async (...args) => { calls.push({ name, args }); return { modifiedCount: 2 }; },
  };
  const { minimizeExpiredNotificationData } = await loadImageSource("lib/privacy-retention.ts", deps);
  const now = new Date("2026-12-08T00:00:00Z");
  assert.deepEqual(await minimizeExpiredNotificationData(now), { emails: 2, outbox: 2, webhooks: 2 });
  for (const { name, args } of calls.filter(c => c.name !== "WebhookEventDB")) {
    assert.equal(args[0].updatedAt.$lt.getTime(), now.getTime() - 90 * 86400_000);
    assert.ok(!args[0].status.$in.includes("uncertain") && !args[0].status.$in.includes("processing") && !args[0].status.$in.includes("unknown"));
    assert.equal(args[2].timestamps, false);
    if (name === "NotificationOutboxDB") assert.deepEqual(args[1].$set.payload, {});
    else assert.equal(args[1].$set.email, "");
  }
});

test("cron rejects unauthenticated cleanup before any database or provider activity", async () => {
  const { contractTestDependencies } = await import("./helpers/api-contract.mjs");
  const nextServer = await import("next/server.js");
  let touched = 0;
  const { GET } = await loadImageSource("app/api/cron/notifications/route.ts", {
    "@/shared/http/contract": contractTestDependencies(),
    "@/lib/privacy-retention": { minimizeExpiredNotificationData: async () => { touched++; } },
    "@/lib/privacy-asset-cleanup": { processPrivacyAssetCleanup: async () => { touched++; } },
    "@/lib/email-scheduler": { runEmailNotificationCycle: async () => { touched++; } },
    "@/lib/notifications/outbox": { processOutbox: async () => { touched++; } },
  });
  const result = await GET(new nextServer.NextRequest("https://example.invalid/api/cron/notifications"));
  assert.equal(result.status, 401); assert.equal(touched, 0);
});

test("new settings encryption requires an independent key, survives session-key rotation and reads historical envelopes", async () => {
  const { createCipheriv, createHmac } = await import("node:crypto");
  const original = { JWT_SECRET: process.env.JWT_SECRET, SETTINGS_ENCRYPTION_KEY: process.env.SETTINGS_ENCRYPTION_KEY };
  const settings = await loadImageSource("lib/admin-settings.ts", { "@/lib/mongodb": async () => {}, "@/lib/feature-flags": { featureEnabled: async () => true }, "@/models/OAuthRevisionDB": {}, "@/models/AdminSettingsDB": {} });
  try {
    process.env.JWT_SECRET = "synthetic-session-key-of-at-least-32-bytes";
    delete process.env.SETTINGS_ENCRYPTION_KEY;
    assert.throws(() => settings.encryptAdminSecret("synthetic-provider-value"));
    process.env.SETTINGS_ENCRYPTION_KEY = process.env.JWT_SECRET;
    assert.throws(() => settings.encryptAdminSecret("synthetic-provider-value"));
    process.env.SETTINGS_ENCRYPTION_KEY = "synthetic-independent-settings-key-32-bytes";
    const encrypted = settings.encryptAdminSecret("synthetic-provider-value");
    assert.ok(encrypted.startsWith("v2."));
    assert.notEqual(encrypted, settings.encryptAdminSecret("synthetic-provider-value"));
    process.env.JWT_SECRET = "rotated-synthetic-session-key-of-32-bytes";
    assert.equal(settings.decryptAdminSecret(encrypted), "synthetic-provider-value");
    const parts = encrypted.split(".");
    parts[2] = Buffer.alloc(16).toString("base64url");
    assert.throws(() => settings.decryptAdminSecret(parts.join(".")));
    const iv = Buffer.alloc(12, 7), key = createHmac("sha256", process.env.JWT_SECRET).update("conviteplus:admin-settings-encryption:v1").digest();
    const cipher = createCipheriv("aes-256-gcm", key, iv);
    const content = Buffer.concat([cipher.update("synthetic-legacy-provider-value"), cipher.final()]);
    const legacy = [iv, cipher.getAuthTag(), content].map(value => value.toString("base64url")).join(".");
    assert.equal(settings.decryptAdminSecret(legacy), "synthetic-legacy-provider-value");
  } finally { for (const [key, value] of Object.entries(original)) { if (value === undefined) delete process.env[key]; else process.env[key] = value; } }
});
