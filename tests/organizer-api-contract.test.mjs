import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { createHash } from "node:crypto";
import { SignJWT } from "jose";
import ts from "typescript";
import nextServer from "next/server.js";
import { contractTestDependencies } from "./helpers/api-contract.mjs";

const require = createRequire(import.meta.url);
const { NextRequest, NextResponse } = nextServer;
const origin = "https://conviteplus.test";
const actor = { userId: "507f1f77bcf86cd799439010", organizationId: "507f1f77bcf86cd799439011" };
function load(filename, dependencies = {}) {
  const source = readFileSync(new URL("../" + filename, import.meta.url), "utf8");
  const { outputText } = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true } });
  const mod = { exports: {} };
  const deps = { "@/shared/http/contract": contractTestDependencies(), ...dependencies };
  Function("require", "module", "exports", outputText)(name => Object.hasOwn(deps, name) ? deps[name] : require(name), mod, mod.exports);
  return mod.exports;
}
const auth = { getOrganizerScope: async () => actor, organizerAuthorizationError: () => NextResponse.json({}, { status: 401 }) };
const jsonRequest = (url, method, body) => new NextRequest(origin + url, { method, headers: { origin, "Content-Type": "application/json" }, body: JSON.stringify(body) });

test("organizer notification mutation rejects unknown fields and only updates owned events or billing", async () => {
  const ownEvent = "507f1f77bcf86cd799439012", notification = "507f1f77bcf86cd799439013";
  const mutations = [];
  const { PATCH } = load("app/api/organizador/notificacoes/route.ts", {
    "@/lib/organizer-auth": auth, "@/lib/mongodb": async () => {},
    "@/lib/mercado-pago": { mercadoPagoActiveMode: async () => "test" },
    "@/models/EventDB": { find: filter => { assert.equal(filter.organizationId, actor.organizationId); return { select: () => ({ lean: async () => [{ _id: ownEvent }] }) }; } },
    "@/models/ParticipationRequestDB": {},
    "@/models/RSVPChangeNotificationDB": { updateMany: async filter => { mutations.push(filter); } },
    "@/models/BillingLedgerDB": { updateMany: async filter => { mutations.push(filter); } },
  });
  const call = body => PATCH(jsonRequest("/api/organizador/notificacoes", "PATCH", body));
  for (const body of [{ ids: [] }, { ids: [notification], organizationId: "foreign" }, { ids: [notification], kind: "unknown" }, { ids: Array(101).fill(notification) }]) assert.equal((await call(body)).status, 400);
  assert.equal(mutations.length, 0);
  const valid = await call({ ids: [notification, notification] }); assert.equal(valid.status, 200);
  assert.deepEqual(mutations[0].eventId.$in, [ownEvent]); assert.deepEqual(mutations[0]._id.$in, [notification]);
  assert.equal((await call({ ids: [notification], kind: "billing" })).status, 200);
  assert.equal(mutations[1].organizationId, actor.organizationId); assert.equal(mutations[1].mode, "test");
  assert.equal(mutations[1].kind, "subscription_renewed"); assert.equal(valid.headers.get("cache-control"), "private, no-store");
  assert.ok(valid.headers.get("x-request-id"));
});

test("upload signing is same-origin, bodyless and rate limited before issuing credentials", async () => {
  let reads = 0;
  const { POST } = load("app/api/organizador/uploads/image/route.ts", {
    "@/lib/organizer-auth": auth,
    "@/lib/admin-settings": { getCloudinaryCredentials: async () => { reads++; return { cloudName: "fixture", apiKey: "public-fixture", apiSecret: "synthetic-fixture-secret" }; } },
  });
  const url = origin + "/api/organizador/uploads/image";
  assert.equal((await POST(new NextRequest(url, { method: "POST", headers: { origin: "https://foreign.invalid" } }))).status, 403);
  assert.equal(reads, 0);
  assert.equal((await POST(jsonRequest("/api/organizador/uploads/image", "POST", {}))).status, 400);
  assert.equal(reads, 0);
  for (let i = 0; i < 19; i++) {
    const result = await POST(new NextRequest(url, { method: "POST", headers: { origin } }));
    assert.equal(result.status, 200); const body = await result.json(); assert.match(body.signature, /^[a-f0-9]{40}$/); assert.equal(body.apiSecret, undefined);
  }
  const limited = await POST(new NextRequest(url, { method: "POST", headers: { origin } }));
  assert.equal(limited.status, 429); assert.equal(limited.headers.get("retry-after"), "60"); assert.equal(reads, 19);
});

test("rich-image multipart validates one file and bounds bytes before parsing or external upload", async () => {
  let credentials = 0;
  const { POST } = load("app/api/organizador/uploads/rich-image/route.ts", {
    "@/lib/organizer-auth": auth,
    "@/lib/ticketing/financial-rate": { allowFinancialAction: async () => true },
    "@/lib/admin-settings": { getCloudinaryCredentials: async () => { credentials++; return {}; } },
  });
  const form = new FormData(); form.append("file", new File([new Uint8Array([255, 216, 255, 0])], "test.jpg", { type: "image/jpeg" })); form.append("ignored", "not-allowed");
  const url = origin + "/api/organizador/uploads/rich-image";
  assert.equal((await POST(new NextRequest(url, { method: "POST", headers: { origin }, body: form }))).status, 400);
  assert.equal(credentials, 0);
  form.delete("ignored");
  // Valid multipart reaches the configuration check; this fixture never calls an external service.
  assert.equal((await POST(new NextRequest(url, { method: "POST", headers: { origin }, body: form }))).status, 503);
  assert.equal(credentials, 1);
  assert.equal((await POST(new NextRequest(url, { method: "POST", headers: { origin, "Content-Type": "multipart/form-data; boundary=fixture" }, body: "x".repeat(4259841) }))).status, 413);
  assert.equal(credentials, 1);
});

test("organizer profile keeps the supported photo payload and rejects oversized streams before upload", async () => {
  let uploaded = 0;
  const user = { _id: actor.userId, name: "Previous", phone: "", profilePicture: null, save: async () => {} };
  const { PATCH } = load("app/api/organizador/conta/route.ts", {
    "@/lib/organizer-auth": auth,
    "@/lib/phone": load("lib/phone.ts"),
    "@/lib/audit": { recordAudit: async () => {} },
    "@/lib/db-transaction": { withDbTransaction: async work => work({}) },
    "@/lib/profile-photo": { uploadProfilePhoto: async () => { uploaded++; return "https://res.cloudinary.com/fixture/image/upload/test.jpg"; }, deleteProfilePhoto: async () => {} },
    "@/models/OrganizationDB": {},
    "@/models/UserDB": { findOne: () => ({ select: () => ({ session: async () => user }) }) },
  });
  const photo = "data:image/jpeg;base64," + "A".repeat(899900);
  const valid = await PATCH(jsonRequest("/api/organizador/conta", "PATCH", { name: "Updated", photo }));
  assert.equal(valid.status, 200); assert.equal(uploaded, 1);
  const huge = await PATCH(jsonRequest("/api/organizador/conta", "PATCH", { name: "Updated", photo: "A".repeat(1048576) }));
  assert.equal(huge.status, 413); assert.equal(uploaded, 1);
});

test("Mercado Pago webhook probes preserve 204, HEAD and OPTIONS without authentication side effects", async () => {
  const noCall = () => { throw Error("Probe must not access private state"); };
  const route = load("app/api/mercado-pago/webhook/[mode]/route.ts", {
    "@/lib/mongodb": noCall,
    "@/lib/admin-settings": { decryptAdminSecret: noCall },
    "@/lib/mercado-pago": {}, "@/lib/mercado-pago-reconciliation": {}, "@/lib/mercado-pago-webhook-log": {},
    ...Object.fromEntries(["MercadoPagoSettingsDB", "CheckoutOrderDB", "CheckoutChargeDB", "SubscriptionDB"].map(name => ["@/models/" + name, {}])),
  });
  const context = { params: Promise.resolve({ mode: "production" }) }, url = origin + "/api/mercado-pago/webhook/production";
  for (const method of ["GET", "HEAD", "OPTIONS", "POST"]) {
    const response = await route[method](new NextRequest(url, { method }), context);
    assert.equal(response.status, 204); assert.equal(await response.text(), ""); assert.ok(response.headers.get("x-request-id"));
    if (method === "OPTIONS") assert.equal(response.headers.get("allow"), "GET, HEAD, POST, OPTIONS");
  }
  const huge = await route.POST(new NextRequest(url, { method: "POST", body: "x".repeat(8193) }), context);
  assert.equal(huge.status, 413);
});

test("QStash verifies the original signed bytes, rejects forged payloads and calls only the named worker", async () => {
  const keys = ["TICKETING_QSTASH_ENABLED", "QSTASH_CURRENT_SIGNING_KEY", "QSTASH_NEXT_SIGNING_KEY", "TICKETING_CRON_SECRET"];
  const before = Object.fromEntries(keys.map(key => [key, process.env[key]]));
  Object.assign(process.env, { TICKETING_QSTASH_ENABLED: "true", QSTASH_CURRENT_SIGNING_KEY: "synthetic-ci-signing-key-0123456789", QSTASH_NEXT_SIGNING_KEY: "synthetic-ci-next-key-0123456789012", TICKETING_CRON_SECRET: "synthetic-ci-cron-secret-012345678901" });
  try {
    let workers = 0;
    const { POST } = load("app/api/cron/ticket-qstash/route.ts", {
      "@/lib/ticketing/request-body": load("lib/ticketing/request-body.ts"),
      "../ticket-marketplace/route": { GET: async request => { workers++; assert.equal(request.headers.get("authorization"), "Bearer " + process.env.TICKETING_CRON_SECRET); return NextResponse.json({ checked: 1 }); } },
      "../ticket-notices/route": { GET: () => { throw Error("Wrong worker"); } },
      "../ticket-refunds/route": { GET: () => { throw Error("Wrong worker"); } },
    });
    const raw = '\n { "worker" : "marketplace" } \n';
    const sign = body => new SignJWT({ body: createHash("sha256").update(body).digest("base64url") }).setProtectedHeader({ alg: "HS256" }).setIssuer("Upstash").setIssuedAt().setExpirationTime("2m").sign(new TextEncoder().encode(process.env.QSTASH_CURRENT_SIGNING_KEY));
    const signature = await sign(raw);
    const request = (body, token = signature) => new NextRequest(origin + "/api/cron/ticket-qstash", { method: "POST", headers: { "Content-Type": "application/json", "upstash-signature": token }, body });
    assert.equal((await POST(request(raw))).status, 200); assert.equal(workers, 1);
    assert.equal((await POST(request(raw + " "))).status, 403); assert.equal(workers, 1);
    assert.equal((await POST(request(raw, "invalid"))).status, 403); assert.equal(workers, 1);
    const unknown = '{"worker":"not-a-worker"}';
    assert.equal((await POST(request(unknown, await sign(unknown)))).status, 400); assert.equal(workers, 1);
    assert.equal((await POST(request("x".repeat(129)))).status, 413); assert.equal(workers, 1);
    process.env.TICKETING_QSTASH_ENABLED = "false";
    assert.equal((await POST(request("x".repeat(129)))).status, 404);
  } finally { for (const key of keys) { if (before[key] === undefined) delete process.env[key]; else process.env[key] = before[key]; } }
});
