import { test } from "vitest";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import nextServer from "next/server.js";
import { importSecurityModule } from "./helpers/security-module-vitest.mjs";
import { contractTestDependencies } from "./helpers/api-contract.mjs";

const { NextRequest, NextResponse } = nextServer;
const origin = "https://conviteplus.example.invalid";
const actor = { userId: new mongoose.Types.ObjectId(), organizationId: new mongoose.Types.ObjectId() };
const version = "f".repeat(64);
function chain(value) { return { select() { return this; }, session() { return this; }, lean: async () => value }; }
function request(body, requestOrigin = origin) {
  return new NextRequest(origin + "/api/organizador/conta", body ? { method: "POST", headers: { Origin: requestOrigin, "Content-Type": "application/json" }, body: JSON.stringify(body) } : {});
}
async function fixture(options = {}) {
  const identity = { _id: new mongoose.Types.ObjectId(), subjectId: actor.userId, organizationId: actor.organizationId,
    authenticatedAt: new Date(), expiresAt: new Date(Date.now() + 8 * 3600000), financialMfaVersion: version, financialMfaVerifiedAt: new Date(), ...options.identity };
  const factor = options.factor === null ? null : { subjectId: actor.userId, version, state: "active", secretEncrypted: "private-factor", recoveryHashes: ["private-recovery-hash"], ...options.factor };
  let mutations = 0;
  const stubs = {
    "lib/mongodb.ts": async () => {},
    "lib/organizer-auth.ts": { getOrganizerScope: async () => options.scope === null ? null : actor },
    "lib/session.ts": { readSession: async (_, role) => { assert.equal(role, "organizer"); return options.noSession ? null : identity; }, issueSession: async () => { throw Error("Unexpected session issuance"); } },
    "lib/ticketing/financial-rate.ts": { allowFinancialAction: async () => options.allowed !== false },
    "lib/db-transaction.ts": { withDbTransaction: async () => { mutations++; throw Error("Unexpected transaction"); } },
    "models/OrganizerMfaDB.ts": { init: async () => {}, findOne: () => chain(factor) },
    "models/OrganizerMfaChallengeDB.ts": { init: async () => {}, findOneAndUpdate: () => chain(null) },
  };
  const service = await importSecurityModule("lib/organizer-financial-mfa.ts", stubs);
  return { service, identity, factor, mutations: () => mutations };
}
async function configured(work) {
  const previous = process.env.SETTINGS_ENCRYPTION_KEY;
  process.env.SETTINGS_ENCRYPTION_KEY = "financial-test-key-".repeat(3);
  try { return await work(); }
  finally { if (previous === undefined) delete process.env.SETTINGS_ENCRYPTION_KEY; else process.env.SETTINGS_ENCRYPTION_KEY = previous; }
}

test("organizer recovery codes and authenticator labels are independent from admin identity", async () => {
  const totp = await importSecurityModule("lib/admin-totp.ts");
  const enrollment = totp.newTotpEnrollment(String(actor.userId), "owner@example.invalid", "organizer-financial");
  assert.equal(enrollment.recoveryCodes.length, 10);
  assert.equal(new Set(enrollment.recoveryCodes).size, 10);
  const uri = new URL(enrollment.otpauthUri);
  assert.equal(uri.searchParams.get("issuer"), "ConvitePlus Financeiro");
  for (const code of enrollment.recoveryCodes) {
    assert.ok(enrollment.recoveryHashes.includes(totp.recoveryCodeHash(String(actor.userId), code, "organizer-financial")));
    assert.ok(!enrollment.recoveryHashes.includes(totp.recoveryCodeHash(String(actor.userId), code)));
    assert.notEqual(totp.recoveryCodeHash(String(actor.userId), code, "organizer-financial"), totp.recoveryCodeHash(String(actor.organizationId), code, "organizer-financial"));
  }
});

test("MFA status is private and excludes encrypted secrets, hashes, versions and account identifiers", async () => {
  const { service } = await fixture();
  const response = await service.organizerFinancialMfaStatus(request());
  assert.match(response.headers.get("cache-control"), /no-store/);
  const data = await response.json();
  assert.deepEqual(Object.keys(data).sort(), ["enrolled", "expiresInSeconds", "primaryFresh", "primaryReauthenticateUrl", "recentlyVerified", "verifiedUntil"].sort());
  assert.equal(data.enrolled, true); assert.equal(data.recentlyVerified, true); assert.equal(data.expiresInSeconds, 900);
  assert.equal(data.primaryReauthenticateUrl, "/entrar");
  assert.ok(!JSON.stringify(data).includes("private-"));
});

test("a current session's factor version and fifteen-minute financial timestamp grant a scoped proof", async () => configured(async () => {
  const { service, identity } = await fixture({ identity: { authenticatedAt: new Date(Date.now() - 3600000) } });
  const proof = await service.requireOrganizerFinancialMfa(request(), actor);
  assert.ok(!(proof instanceof NextResponse));
  assert.equal(proof.sessionId, String(identity._id)); assert.equal(proof.subjectId, String(actor.userId)); assert.equal(proof.organizationId, String(actor.organizationId));
  assert.equal(proof.verifiedUntil.getTime() - proof.verifiedAt.getTime(), 900000);
  assert.equal((await (await service.organizerFinancialMfaStatus(request())).json()).primaryFresh, false, "normal TOTP step-up does not manufacture a recent primary login");
}));

for (const [name, options] of [
  ["expired", { identity: { financialMfaVerifiedAt: new Date(Date.now() - 900001) } }],
  ["future timestamp", { identity: { financialMfaVerifiedAt: new Date(Date.now() + 60000) } }],
  ["missing financial timestamp", { identity: { financialMfaVerifiedAt: undefined } }],
  ["superseded factor version", { factor: { version: "e".repeat(64) } }],
  ["recovering factor", { factor: { state: "recovering" } }],
  ["admin proof alone", { identity: { financialMfaVersion: undefined, financialMfaVerifiedAt: undefined, mfaVersion: version } }],
]) {
  test("financial actions reject " + name + " before their side effects", async () => configured(async () => {
    const { service, mutations } = await fixture(options);
    const response = await service.requireOrganizerFinancialMfa(request(), actor);
    assert.equal(response.status, 403); assert.equal((await response.json()).code, "MFA_REQUIRED"); assert.equal(mutations(), 0);
  }));
}

test("another subject, organization or absent cookie cannot borrow a valid financial proof", async () => configured(async () => {
  for (const options of [{ identity: { subjectId: new mongoose.Types.ObjectId() } }, { identity: { organizationId: new mongoose.Types.ObjectId() } }, { noSession: true }]) {
    const { service } = await fixture(options);
    const response = await service.requireOrganizerFinancialMfa(request(), actor);
    assert.equal(response.status, 401); assert.equal((await response.json()).code, "UNAUTHORIZED");
  }
}));

test("an unenrolled account receives the exact enrollment-required code", async () => configured(async () => {
  const { service } = await fixture({ factor: null });
  const response = await service.requireOrganizerFinancialMfa(request(), actor);
  assert.equal(response.status, 403); assert.equal((await response.json()).code, "MFA_ENROLLMENT_REQUIRED");
}));

test("enrollment and recovery reject stale or legacy primary sessions without creating a challenge", async () => configured(async () => {
  for (const authenticatedAt of [undefined, new Date(0), new Date(Date.now() - 900001), new Date(Date.now() + 60000)]) {
    const { service, mutations } = await fixture({ identity: { authenticatedAt } });
    await assert.rejects(service.beginOrganizerFinancialMfa(request()), { code: "PRIMARY_REAUTH_REQUIRED", status: 403 });
    await assert.rejects(service.recoverOrganizerFinancialMfa(request(), "a".repeat(32)), { code: "PRIMARY_REAUTH_REQUIRED", status: 403 });
    assert.equal(mutations(), 0);
  }
}));

test("financial verification fails closed without its independent encryption key", async () => configured(async () => {
  const { service } = await fixture();
  for (const value of [undefined, "short", process.env.JWT_SECRET]) {
    if (value === undefined) delete process.env.SETTINGS_ENCRYPTION_KEY; else process.env.SETTINGS_ENCRYPTION_KEY = value;
    const response = await service.requireOrganizerFinancialMfa(request(), actor);
    assert.equal(response.status, 503); assert.equal((await response.json()).code, "MFA_UNAVAILABLE");
  }
}));

test("durable per-user rate denial cannot create setup or consume a recovery code", async () => configured(async () => {
  const { service, mutations } = await fixture({ allowed: false });
  for (const operation of [() => service.beginOrganizerFinancialMfa(request()), () => service.recoverOrganizerFinancialMfa(request(), "a".repeat(32)), () => service.completeOrganizerFinancialMfa(request(), "123456", false)]) {
    await assert.rejects(operation(), error => {
      const response = service.organizerFinancialMfaError(error);
      assert.equal(response.status, 429); assert.equal(response.headers.get("retry-after"), "60"); return true;
    });
  }
  assert.equal(mutations(), 0);
}));

test("account POST keeps strict action schemas, same-origin protection and bounded JSON", async () => {
  const calls = [];
  const handler = name => async (...args) => { calls.push([name, ...args.slice(1)]); return NextResponse.json({ ok: true }); };
  const route = await importSecurityModule("app/api/organizador/conta/route.ts", {
    "shared/http/contract.ts": contractTestDependencies(),
    "lib/organizer-auth.ts": { getOrganizerScope: async () => actor },
    "lib/organizer-financial-mfa.ts": {
      organizerFinancialMfaStatus: handler("status"), beginOrganizerFinancialMfa: handler("enroll"), completeOrganizerFinancialMfa: handler("verify"), recoverOrganizerFinancialMfa: handler("recover"),
      organizerFinancialMfaError: () => { throw Error("Unexpected error"); },
    },
  });
  for (const body of [{ action: "mfa_disable" }, { action: "mfa_enroll", userId: String(actor.userId) }, { action: "mfa_verify", code: "123456", financialMfaVersion: version }, { action: "mfa_verify", code: "12345" }]) {
    assert.equal((await route.POST(request(body))).status, 400);
  }
  assert.equal((await route.POST(request({ action: "mfa_enroll" }, "https://foreign.example.invalid"))).status, 403);
  assert.equal((await route.POST(request({ action: "mfa_enroll", padding: "x".repeat(1025) }))).status, 413);
  assert.equal(calls.length, 0);
  assert.equal((await route.POST(request({ action: "mfa_verify", code: "123456", recoverySaved: true }))).status, 200);
  assert.deepEqual(calls, [["verify", "123456", true]]);
  assert.equal(typeof route.PATCH, "function", "profile updates retain their existing HTTP method");
});

test("a financial proof cannot be reused for another organization or beyond its exact validity", async () => {
  const { financialProofMatches } = await importSecurityModule("lib/financial-mfa-policy.ts");
  const now = Date.now(), proof = { subjectId: String(actor.userId), organizationId: String(actor.organizationId), sessionId: String(new mongoose.Types.ObjectId()), factorVersion: version, verifiedAt: new Date(now), verifiedUntil: new Date(now + 900000) };
  assert.equal(financialProofMatches(proof, actor, now), true);
  assert.equal(financialProofMatches(proof, actor, now + 899999), true);
  assert.equal(financialProofMatches(proof, actor, now + 900000), false);
  assert.equal(financialProofMatches(proof, actor, now - 1), false);
  assert.equal(financialProofMatches(proof, { ...actor, organizationId: new mongoose.Types.ObjectId() }, now), false);
  assert.equal(financialProofMatches({ ...proof, verifiedUntil: new Date(now + 900001) }, actor, now), false);
  assert.equal(financialProofMatches(undefined, actor, now), false);
});

test("financial authenticator failures have bounded progressive delays independent of the minute bucket", async () => {
  const { organizerMfaBackoffSeconds, organizerMfaRetryAfter } = await importSecurityModule("lib/organizer-mfa-throttle.ts");
  assert.deepEqual([1,2,3,4,5,6,7,8,1000].map(organizerMfaBackoffSeconds), [0,0,30,60,120,240,480,900,900]);
  const now = 1_800_000_000_000;
  const state = { verificationFailureExpiresAt: new Date(now + 1800000), verificationBlockedUntil: new Date(now + 121001) };
  assert.equal(organizerMfaRetryAfter(state, now), 122);
  assert.equal(organizerMfaRetryAfter(state, now + 60000), 62, "a new rate-limit minute does not clear the factor's progressive block");
  assert.equal(organizerMfaRetryAfter(state, now + 121001), 0);
  assert.equal(organizerMfaRetryAfter({ ...state, verificationFailureExpiresAt: new Date(now) }, now), 0, "expiration is enforced without relying on a TTL worker");
});

test("a blocked financial factor refuses a correct-format code before decrypting or rotating sessions", async () => configured(async () => {
  const { service, mutations } = await fixture({ factor: { verificationFailures: 8, verificationFailureExpiresAt: new Date(Date.now() + 1800000), verificationBlockedUntil: new Date(Date.now() + 120000) } });
  await assert.rejects(service.completeOrganizerFinancialMfa(request(), "123456", false), error => {
    const response = service.organizerFinancialMfaError(error);
    assert.equal(response.status, 429); assert.ok(Number(response.headers.get("retry-after")) > 60); return true;
  });
  assert.equal(mutations(), 0);
}));
