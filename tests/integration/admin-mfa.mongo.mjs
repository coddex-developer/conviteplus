import assert from "node:assert/strict";
import { test } from "node:test";
import mongoose from "mongoose";
import nextServer from "next/server.js";
import { securityModuleLoader } from "../helpers/security-module-loader.mjs";
import { contractTestDependencies } from "../helpers/api-contract.mjs";
import * as httpRoute from "../../shared/http/route.mjs";
const { NextRequest } = nextServer;
const origin = "https://conviteplus.test";
const load = securityModuleLoader({
  "lib/mongodb.ts": { default: async () => mongoose, __esModule: true },
  "shared/http/contract.ts": contractTestDependencies(),
  "@/shared/http/route.mjs": httpRoute,
});
const model = name => load("models/" + name + ".ts").default;
const { totpAtStep } = load("lib/admin-totp.ts");

// No skipped fallback: CI must supply the explicitly isolated replica set.
test("Mongo MFA: enrollment, replay/concurrency, recovery, credential invalidation and audit rollback", { timeout: 120000 }, async () => {
  const uri = process.env.TICKETING_CI_MONGO_URI;
  assert.ok(uri, "Set TICKETING_CI_MONGO_URI to the disposable localhost replica set");
  const target = new URL(uri);
  assert.equal(target.protocol, "mongodb:"); assert.equal(target.hostname, "127.0.0.1"); assert.equal(target.port, "27017");
  assert.equal(target.username, ""); assert.equal(target.password, ""); assert.equal(target.pathname, "/");
  assert.equal(target.searchParams.get("replicaSet"), "rs0");
  for (const key of target.searchParams.keys()) assert.ok(["replicaSet", "directConnection"].includes(key));
  const keys = ["ADMIN_USERNAME", "ADMIN_PASSWORD", "JWT_SECRET", "SETTINGS_ENCRYPTION_KEY"];
  const original = Object.fromEntries(keys.map(key => [key, process.env[key]]));
  Object.assign(process.env, { ADMIN_USERNAME: "mfa-synthetic-admin", ADMIN_PASSWORD: "synthetic-only-password", JWT_SECRET: "synthetic-jwt-key-at-least-32-bytes", SETTINGS_ENCRYPTION_KEY: "synthetic-independent-mfa-key-32-bytes" });
  await mongoose.connect(uri, { dbName: "admin_mfa_ci_" + new mongoose.Types.ObjectId(), serverSelectionTimeoutMS: 10000 });
  try {
    for (const name of ["UserDB", "SessionDB", "AdminMfaDB", "AdminMfaChallengeDB", "AuditLogDB", "TicketScanRateDB", "AdminLoginThrottleDB"]) {
      await model(name).createCollection(); await model(name).init();
    }
    const User = model("UserDB"), Session = model("SessionDB"), Factor = model("AdminMfaDB"), Challenge = model("AdminMfaChallengeDB"), Audit = model("AuditLogDB"), Rate = model("TicketScanRateDB");
    const route = load("app/api/auth/route.ts");
    const auth = load("lib/admin-auth.ts");
    const call = (body, cookie) => route.POST(new NextRequest(origin + "/api/auth", {
      method: "POST", headers: { Origin: origin, "Content-Type": "application/json", ...(cookie ? { Cookie: cookie } : {}) }, body: JSON.stringify(body),
    }));
    const cookie = (response, name = "conviteplus_admin_mfa_challenge") => name + "=" + response.cookies.get(name).value;
    const start = () => call({ username: process.env.ADMIN_USERNAME, password: process.env.ADMIN_PASSWORD });
    const verify = (challenge, code, recoverySaved = false) => call({ action: "verify", code, recoverySaved }, challenge);
    const resetRate = () => Rate.deleteMany({});
    const initial = await start(); assert.equal(initial.status, 200);
    const enrollment = (await initial.json()).enrollment;
    assert.ok(enrollment); assert.equal(await Factor.countDocuments({}), 0); assert.equal(await Session.countDocuments({}), 0);
    const challenge = await Challenge.findOne({}).select("+secretEncrypted +recoveryHashes").lean();
    assert.ok(challenge.secretEncrypted.startsWith("v2.")); assert.ok(!challenge.secretEncrypted.includes(enrollment.secret));
    assert.equal(challenge.recoveryHashes.length, 10); assert.ok(!JSON.stringify(challenge).includes(enrollment.recoveryCodes[0]));
    const currentStep = Math.floor(Date.now() / 30000), firstCode = totpAtStep(enrollment.secret, currentStep);
    assert.equal((await verify(undefined, firstCode, true)).status, 401, "a code without browser challenge never grants a session");
    assert.equal((await verify(cookie(initial), firstCode, false)).status, 401, "recovery acknowledgement is required for enrollment");
    const enrolled = await verify(cookie(initial), firstCode, true); assert.equal(enrolled.status, 200); assert.deepEqual(await enrolled.json(), { authenticated: true });
    const sessionCookie = cookie(enrolled, "conviteplus_admin_session");
    const owner = await User.findOne({ role: "admin" });
    assert.equal(await Factor.countDocuments({ subjectId: owner._id }), 1); assert.equal(await Session.countDocuments({ role: "admin" }), 1);
    assert.equal(await Audit.countDocuments({ action: "admin.mfa.enroll" }), 1); assert.equal(await Audit.countDocuments({ action: "session.login" }), 1);
    assert.equal((await route.GET(new NextRequest(origin + "/api/auth", { headers: { Cookie: sessionCookie } }))).status, 200);
    process.env.ADMIN_PASSWORD += "-rotated";
    assert.equal((await route.GET(new NextRequest(origin + "/api/auth", { headers: { Cookie: sessionCookie } }))).status, 401);
    process.env.ADMIN_PASSWORD = "synthetic-only-password";
    await resetRate();
    const login = await start(); assert.equal((await login.json()).enrollment, undefined);
    assert.equal((await verify(cookie(login), firstCode)).status, 401, "accepted enrollment step cannot be replayed for login");

    await resetRate();
    const left = await start(), right = await start();
    const nextCode = totpAtStep(enrollment.secret, currentStep + 1);
    const concurrent = await Promise.all([verify(cookie(left), nextCode), verify(cookie(right), nextCode)]);
    assert.deepEqual(concurrent.map(response => response.status).sort(), [200, 401]);
    assert.equal(await Session.countDocuments({ role: "admin" }), 2, "one accepted OTP must produce exactly one additional session");

    await resetRate();
    const expired = await start();
    await Challenge.updateMany({ usedAt: null }, { $set: { expiresAt: new Date(Date.now() - 1) } });
    assert.equal((await verify(cookie(expired), nextCode)).status, 401);
    await resetRate();
    const attempts = await start();
    let wrong = "000000";
    const valid = [-1,0,1].map(delta => totpAtStep(enrollment.secret, Math.floor(Date.now() / 30000) + delta));
    while (valid.includes(wrong)) wrong = (Number(wrong) + 1).toString().padStart(6, "0");
    for (let i = 0; i < 5; i++) assert.equal((await verify(cookie(attempts), wrong)).status, 401);
    await resetRate();
    assert.equal((await verify(cookie(attempts), nextCode)).status, 401, "per-challenge attempt cap survives resets of the IP bucket");

    await resetRate();
    const recover = await start();
    const replacement = await verify(cookie(recover), enrollment.recoveryCodes[0]);
    assert.equal(replacement.status, 200); const restored = (await replacement.json()).enrollment;
    assert.ok(restored); assert.notEqual(restored.secret, enrollment.secret);
    assert.equal(await Session.countDocuments({ role: "admin" }), 0, "recovery revokes old sessions before re-enrollment");
    assert.equal(await Audit.countDocuments({ action: "admin.mfa.recovery" }), 1);
    assert.equal((await verify(cookie(recover), enrollment.recoveryCodes[0])).status, 401);
    const restoredCode = totpAtStep(restored.secret, Math.floor(Date.now() / 30000));
    const restoredLogin = await verify(cookie(replacement), restoredCode, true); assert.equal(restoredLogin.status, 200);
    assert.equal(await Session.countDocuments({ role: "admin" }), 1);
    const restoredCookie = cookie(restoredLogin, "conviteplus_admin_session");
    await Session.updateMany({ role: "admin" }, { $set: { authenticatedAt: new Date(Date.now() - 20 * 60000) } });
    const request = new NextRequest(origin + "/api/auth", { headers: { Cookie: restoredCookie } });
    assert.ok(await auth.getAdminSession(request)); assert.ok(await auth.getFreshAdminSession(request), "twenty minutes must not block administrative changes");
    await Session.updateMany({ role: "admin" }, { $set: { authenticatedAt: new Date(Date.now() - 119 * 60000) } });
    assert.ok(await auth.getFreshAdminSession(request), "authorization remains valid until two hours");
    await Session.updateMany({ role: "admin" }, { $set: { authenticatedAt: new Date(Date.now() - 121 * 60000) } });
    assert.equal(await auth.getFreshAdminSession(request), null, "fresh authentication still has a hard two-hour limit");
    await Session.updateMany({ role: "admin" }, { $set: { authenticatedAt: new Date() } });

    await resetRate();
    const rollback = await start();
    const factorBefore = await Factor.findOne({}).select("+recoveryHashes").lean();
    const originalSave = Audit.prototype.save;
    Audit.prototype.save = async function () { throw new Error("synthetic unavailable audit"); };
    try {
      const failed = await verify(cookie(rollback), restored.recoveryCodes[0]);
      assert.equal(failed.status, 503); assert.doesNotMatch(await failed.text(), /synthetic unavailable/);
    } finally { Audit.prototype.save = originalSave; }
    assert.equal(await Session.countDocuments({ role: "admin" }), 1, "audit failure rolls back revocation and recovery consumption");
    const factorAfter = await Factor.findOne({}).select("+recoveryHashes").lean();
    assert.equal(factorAfter.version, factorBefore.version); assert.deepEqual(factorAfter.recoveryHashes, factorBefore.recoveryHashes);
    await User.updateOne({ _id: owner._id }, { $set: { active: false } });
    assert.equal((await auth.getAdminSession(request)), null);
    await resetRate();
    assert.equal((await verify(cookie(rollback), restored.recoveryCodes[0])).status, 401, "suspension after password verification blocks MFA completion");
  } finally {
    await mongoose.connection.dropDatabase(); await mongoose.disconnect();
    for (const [key,value] of Object.entries(original)) { if (value === undefined) delete process.env[key]; else process.env[key] = value; }
  }
});
