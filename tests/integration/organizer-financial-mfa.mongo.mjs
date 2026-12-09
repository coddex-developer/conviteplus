import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { test } from "node:test";
import mongoose from "mongoose";
import nextServer from "next/server.js";
import { securityModuleLoader } from "../helpers/security-module-loader.mjs";
import { contractTestDependencies } from "../helpers/api-contract.mjs";

const { NextRequest, NextResponse } = nextServer;
const origin = "https://conviteplus.test";
const cookieName = "conviteplus_organizer_session";
const load = securityModuleLoader({
  "lib/mongodb.ts": { default: async () => mongoose, __esModule: true },
  "shared/http/contract.ts": contractTestDependencies(),
});
const model = name => load("models/" + name + ".ts").default;

test("Mongo organizer financial MFA: bound enrollment, rotated proof, replay, recovery and privacy", { timeout: 180000 }, async t => {
  const uri = process.env.TICKETING_CI_MONGO_URI;
  assert.ok(uri, "Set TICKETING_CI_MONGO_URI to the disposable localhost replica set");
  const target = new URL(uri);
  assert.equal(target.protocol, "mongodb:"); assert.equal(target.hostname, "127.0.0.1"); assert.equal(target.port, "27017");
  assert.equal(target.username, ""); assert.equal(target.password, ""); assert.equal(target.pathname, "/");
  assert.equal(target.searchParams.get("replicaSet"), "rs0");
  for (const key of target.searchParams.keys()) assert.ok(["replicaSet", "directConnection"].includes(key));
  const keys = ["JWT_SECRET", "SETTINGS_ENCRYPTION_KEY"];
  const original = Object.fromEntries(keys.map(key => [key, process.env[key]]));
  process.env.JWT_SECRET = "test-session-".repeat(4);
  process.env.SETTINGS_ENCRYPTION_KEY = "test-factor-".repeat(4);
  await mongoose.connect(uri, { dbName: "organizer_financial_mfa_ci_" + new mongoose.Types.ObjectId(), serverSelectionTimeoutMS: 10000 });
  try {
    const route = load("app/api/organizador/conta/route.ts");
    const service = load("lib/organizer-financial-mfa.ts");
    const privacyRoute = load("app/api/organizador/conta/privacidade/route.ts");
    const { issueSession } = load("lib/session.ts");
    const { getOrganizerScope } = load("lib/organizer-auth.ts");
    const { totpAtStep } = load("lib/admin-totp.ts");
    const { deleteOrganizerPersonalData } = load("lib/privacy/delete.ts");
    const User = model("UserDB"), Session = model("SessionDB"), Organization = model("OrganizationDB"), Member = model("OrganizationMemberDB");
    const Factor = model("OrganizerMfaDB"), Challenge = model("OrganizerMfaChallengeDB"), Audit = model("AuditLogDB"), Rate = model("TicketScanRateDB");
    for (const current of Object.values(mongoose.models)) { await current.createCollection(); await current.init(); }
    const tokenHash = cookie => createHash("sha256").update(cookie.slice(cookie.indexOf("=") + 1)).digest("hex");
    const sessionRow = actor => Session.findOne({ tokenHash: tokenHash(actor.cookie) }).select("+financialMfaVersion financialMfaVerifiedAt authenticatedAt expiresAt").lean();
    const request = cookie => new NextRequest(origin + "/api/organizador/conta", { headers: cookie ? { Cookie: cookie } : {} });
    const call = (actor, body, foreignOrigin = false) => route.POST(new NextRequest(origin + "/api/organizador/conta", {
      method: "POST", headers: { Origin: foreignOrigin ? "https://foreign.example.invalid" : origin, "Content-Type": "application/json", ...(actor ? { Cookie: actor.cookie } : {}) }, body: JSON.stringify(body),
    }));
    const adopt = (actor, response) => {
      const token = response.cookies.get(cookieName)?.value;
      assert.ok(token, "successful financial proof must issue a rotated session cookie");
      const old = actor.cookie; actor.cookie = cookieName + "=" + token;
      assert.notEqual(actor.cookie, old, "elevating financial privilege must rotate the bearer");
      return old;
    };
    const freshSession = async (actor, authenticatedAt = new Date()) => {
      const response = NextResponse.json({});
      await issueSession(response, "organizer", actor.userId, actor.organizationId, { authenticatedAt });
      return { ...actor, cookie: cookieName + "=" + response.cookies.get(cookieName).value, authenticatedAt };
    };
    const createActor = async (authenticatedAt = new Date()) => {
      const id = new mongoose.Types.ObjectId();
      const user = await User.create({ _id: id, role: "organizer", login: `financial-${id}@example.invalid`, name: "Financial MFA fixture", active: true, emailVerifiedAt: new Date() });
      const organization = await Organization.create({ name: "Financial MFA fixture", active: true });
      await Member.create({ userId: user._id, organizationId: organization._id, role: "owner", active: true });
      return freshSession({ userId: user._id, organizationId: organization._id }, authenticatedAt);
    };
    const guard = async actor => {
      const req = request(actor.cookie), scope = await getOrganizerScope(req);
      assert.ok(scope, "the primary organizer fixture must remain authenticated");
      return service.requireOrganizerFinancialMfa(req, scope);
    };
    const enroll = async actor => {
      const response = await call(actor, { action: "mfa_enroll" });
      assert.equal(response.status, 200);
      const data = await response.json();
      assert.ok(data.enrollment); assert.equal(data.enrollment.recoveryCodes.length, 10);
      return data.enrollment;
    };
    const verify = async (actor, enrollment, recoverySaved = true, step = Math.floor(Date.now() / 30000)) => {
      return call(actor, { action: "mfa_verify", code: totpAtStep(enrollment.secret, step), recoverySaved });
    };
    const enrolledActor = async () => {
      const actor = await createActor(), enrollment = await enroll(actor);
      const response = await verify(actor, enrollment); assert.equal(response.status, 200);
      adopt(actor, response);
      return { actor, enrollment };
    };

    await t.test("requires current primary authentication, same origin and current membership", async () => {
      assert.equal((await call(null, { action: "mfa_status" })).status, 401);
      const stale = await createActor(new Date(Date.now() - 20 * 60000));
      const denied = await call(stale, { action: "mfa_enroll" });
      assert.equal(denied.status, 403); assert.equal((await denied.json()).code, "PRIMARY_REAUTH_REQUIRED");
      assert.equal((await call(stale, { action: "mfa_recover", code: "a".repeat(32) })).status, 403);
      assert.equal(await Challenge.countDocuments({ subjectId: stale.userId }), 0);
      const agedSetup = await createActor(), pending = await enroll(agedSetup);
      await Session.updateOne({ tokenHash: tokenHash(agedSetup.cookie) }, { $set: { authenticatedAt: new Date(Date.now() - 20 * 60000) } });
      assert.equal((await verify(agedSetup, pending)).status, 403, "the primary login must still be recent when setup is completed");
      assert.equal(await Factor.countDocuments({ subjectId: agedSetup.userId }), 0);
      const actor = await createActor();
      assert.equal((await call(actor, { action: "mfa_enroll" }, true)).status, 403);
      await Session.updateOne({ tokenHash: tokenHash(actor.cookie) }, { $unset: { authenticatedAt: 1 } });
      assert.equal((await call(actor, { action: "mfa_enroll" })).status, 403, "legacy session creation time is not primary authentication");
      await Member.updateOne({ userId: actor.userId }, { $set: { active: false } });
      assert.equal((await call(actor, { action: "mfa_status" })).status, 401);
    });

    await t.test("encrypts enrollment, requires acknowledgement and binds it to the initiating session", async () => {
      await Rate.deleteMany({});
      const actor = await createActor(new Date(Date.now() - 2 * 60000));
      const sibling = await freshSession(actor);
      const enrollment = await enroll(actor);
      const originalSession = await sessionRow(actor);
      const stored = await Challenge.findOne({ subjectId: actor.userId }).select("+secretEncrypted +recoveryHashes").lean();
      assert.ok(stored.secretEncrypted.startsWith("v2."));
      assert.ok(!JSON.stringify(stored).includes(enrollment.secret));
      assert.ok(!JSON.stringify(stored).includes(enrollment.recoveryCodes[0]));
      assert.equal(await Factor.countDocuments({ subjectId: actor.userId }), 0);
      assert.equal((await verify(sibling, enrollment)).status, 400, "another browser session cannot complete this enrollment");
      assert.equal((await verify(actor, enrollment, false)).status, 400);
      const response = await verify(actor, enrollment); assert.equal(response.status, 200);
      const previousCookie = adopt(actor, response);
      assert.equal(await getOrganizerScope(request(previousCookie)), null);
      const row = await sessionRow(actor);
      assert.equal(row.authenticatedAt.getTime(), actor.authenticatedAt.getTime(), "step-up must not manufacture a new primary-login time");
      assert.equal(row.expiresAt.getTime(), originalSession.expiresAt.getTime(), "step-up must not extend the primary session lifetime");
      assert.ok(row.financialMfaVersion); assert.ok(row.financialMfaVerifiedAt instanceof Date);
      assert.ok(!(await guard(actor) instanceof NextResponse));
      const siblingGuard = await guard(sibling);
      assert.ok(siblingGuard instanceof NextResponse); assert.equal(siblingGuard.status, 403, "proof does not elevate every session of the account");
      const status = await call(actor, { action: "mfa_status" });
      assert.equal((await status.json()).recentlyVerified, true);
      assert.equal((await call(actor, { action: "mfa_enroll" })).status, 409, "fresh primary authentication alone cannot replace an enrolled factor");
    });

    await t.test("accepts a TOTP step once under concurrent verification and expires the proof", async () => {
      await Rate.deleteMany({});
      const { actor, enrollment } = await enrolledActor();
      const left = await freshSession(actor), right = await freshSession(actor);
      const factor = await Factor.findOne({ subjectId: actor.userId }).lean();
      const step = factor.lastAcceptedStep + 1;
      assert.ok(Math.abs(step - Math.floor(Date.now() / 30000)) <= 1, "the concurrent OTP fixture remains in the real accepted time window");
      const responses = await Promise.all([verify(left, enrollment, true, step), verify(right, enrollment, true, step)]);
      assert.deepEqual(responses.map(response => response.status).sort(), [200, 400]);
      const winnerIndex = responses.findIndex(response => response.status === 200), winner = [left, right][winnerIndex];
      adopt(winner, responses[winnerIndex]);
      assert.equal((await verify(winner, enrollment, true, step)).status, 400, "rotation must not reset the accepted TOTP step");
      assert.ok(!(await guard(winner) instanceof NextResponse));
      const changedOrganization = await Organization.create({ name: "Different organization", active: true });
      const forgedScope = { userId: winner.userId, organizationId: changedOrganization._id };
      const foreign = await service.requireOrganizerFinancialMfa(request(winner.cookie), forgedScope);
      assert.ok(foreign instanceof NextResponse); assert.equal(foreign.status, 401);
      const otherSubject = await service.requireOrganizerFinancialMfa(request(winner.cookie), { userId: new mongoose.Types.ObjectId(), organizationId: winner.organizationId });
      assert.ok(otherSubject instanceof NextResponse); assert.equal(otherSubject.status, 401);
      await Session.updateOne({ tokenHash: tokenHash(winner.cookie) }, { $set: { financialMfaVerifiedAt: new Date(Date.now() - 15 * 60000 - 1) } });
      const expired = await guard(winner); assert.ok(expired instanceof NextResponse); assert.equal(expired.status, 403);
    });

    await t.test("caps challenge attempts and rejects expired enrollment", async () => {
      await Rate.deleteMany({});
      const actor = await createActor(), enrollment = await enroll(actor);
      const valid = [-1, 0, 1].map(delta => totpAtStep(enrollment.secret, Math.floor(Date.now() / 30000) + delta));
      let wrong = "000000";
      while (valid.includes(wrong)) wrong = String(Number(wrong) + 1).padStart(6, "0");
      for (let i = 0; i < 5; i++) assert.equal((await call(actor, { action: "mfa_verify", code: wrong, recoverySaved: true })).status, 400);
      let limited;
      // At most one minute boundary can occur during this short sequence.
      // Cover both adjacent buckets without relying on a particular wall-clock second.
      for (let i = 0; i < 6; i++) {
        limited = await verify(actor, enrollment);
        if (limited.status === 429) break;
        assert.equal(limited.status, 400, "an exhausted challenge never establishes a proof");
      }
      assert.equal(limited.status, 429); assert.equal(limited.headers.get("Retry-After"), "60");
      await Rate.deleteMany({});
      assert.equal((await verify(actor, enrollment)).status, 400, "challenge attempt cap survives rate-store reset");
      assert.equal(await Factor.countDocuments({ subjectId: actor.userId }), 0);
      const expired = await createActor(), pending = await enroll(expired);
      await Challenge.updateMany({ subjectId: expired.userId }, { $set: { expiresAt: new Date(Date.now() - 1) } });
      assert.equal((await verify(expired, pending)).status, 400);
    });

    await t.test("persists progressive failure backoff across sessions and rate windows", async () => {
      const { actor, enrollment } = await enrolledActor();
      const next = await freshSession(actor);
      await Rate.deleteMany({});
      const valid = [-1, 0, 1].map(delta => totpAtStep(enrollment.secret, Math.floor(Date.now() / 30000) + delta));
      let wrong = "000000";
      while (valid.includes(wrong)) wrong = String(Number(wrong) + 1).padStart(6, "0");
      const failures = await Promise.all(Array.from({ length: 3 }, () => call(next, { action: "mfa_verify", code: wrong })));
      assert.deepEqual(failures.map(response => response.status), [400, 400, 400]);
      const state = await Factor.findOne({ subjectId: actor.userId }).select("+verificationFailures +verificationBlockedUntil +verificationFailureExpiresAt").lean();
      assert.equal(state.verificationFailures, 3); assert.ok(state.verificationBlockedUntil.getTime() > Date.now());
      const step = state.lastAcceptedStep + 1;
      const blocked = await verify(next, enrollment, true, step);
      assert.equal(blocked.status, 429); assert.ok(Number(blocked.headers.get("Retry-After")) > 0);
      assert.equal(blocked.cookies.get(cookieName), undefined);
      const sibling = await freshSession(actor);
      await Rate.deleteMany({});
      assert.equal((await verify(sibling, enrollment, true, step)).status, 429, "changing the bearer or minute bucket cannot clear the factor's backoff");
      assert.equal((await Factor.findOne({ subjectId: actor.userId }).lean()).lastAcceptedStep, state.lastAcceptedStep);
      await Factor.updateOne({ subjectId: actor.userId }, { $set: { verificationBlockedUntil: new Date(Date.now() - 1) } });
      const completed = await verify(sibling, enrollment, true, step); assert.equal(completed.status, 200); adopt(sibling, completed);
      const reset = await Factor.findOne({ subjectId: actor.userId }).select("+verificationFailures +verificationBlockedUntil +verificationFailureExpiresAt").lean();
      assert.equal(reset.verificationFailures, 0); assert.equal(reset.verificationBlockedUntil, undefined); assert.equal(reset.verificationFailureExpiresAt, undefined);
      assert.ok(!(await guard(sibling) instanceof NextResponse));
    });

    await t.test("recovery consumes one account-bound code, revokes proofs and requires a new authenticator", async () => {
      await Rate.deleteMany({});
      const { actor, enrollment } = await enrolledActor();
      const otherSession = await freshSession(actor);
      const nextStep = (await Factor.findOne({ subjectId: actor.userId }).lean()).lastAcceptedStep + 1;
      const otherProof = await verify(otherSession, enrollment, true, nextStep);
      assert.equal(otherProof.status, 200); adopt(otherSession, otherProof);
      await Factor.updateOne({ subjectId: actor.userId }, { $set: { verificationFailures: 3, verificationBlockedUntil: new Date(Date.now() + 30000), verificationFailureExpiresAt: new Date(Date.now() + 30 * 60000) } });
      const unrelated = await createActor();
      assert.equal((await call(unrelated, { action: "mfa_recover", code: enrollment.recoveryCodes[0] })).status, 400);
      const oldVersion = (await Factor.findOne({ subjectId: actor.userId }).lean()).version;
      const replacement = await call(actor, { action: "mfa_recover", code: enrollment.recoveryCodes[0] });
      assert.equal(replacement.status, 200);
      const restored = (await replacement.json()).enrollment; assert.ok(restored); assert.notEqual(restored.secret, enrollment.secret);
      const preRecoveryCookie = adopt(actor, replacement);
      assert.equal(await getOrganizerScope(request(preRecoveryCookie)), null, "recovery rotates the primary bearer before a new factor is confirmed");
      assert.equal((await Factor.findOne({ subjectId: actor.userId }).select("+verificationFailures").lean()).verificationFailures, 3, "a recovery code alone does not reset verification failures");
      const blocked = await guard(actor); assert.ok(blocked instanceof NextResponse); assert.equal(blocked.status, 403);
      const otherBlocked = await guard(otherSession); assert.ok(otherBlocked instanceof NextResponse); assert.equal(otherBlocked.status, 403);
      assert.equal((await call(actor, { action: "mfa_recover", code: enrollment.recoveryCodes[0] })).status, 400);
      await Rate.deleteMany({}); // Exercise recovery semantics independently of its separately tested attempt bucket.
      assert.equal((await verify(actor, restored, false)).status, 400);
      const completed = await verify(actor, restored); assert.equal(completed.status, 200); adopt(actor, completed);
      const factor = await Factor.findOne({ subjectId: actor.userId }).select("+verificationFailures +verificationBlockedUntil").lean(); assert.notEqual(factor.version, oldVersion);
      assert.equal(factor.verificationFailures, 0); assert.equal(factor.verificationBlockedUntil, undefined);
      assert.ok(!(await guard(actor) instanceof NextResponse));
    });

    await t.test("audit failure rolls back factor consumption and session rotation", async () => {
      await Rate.deleteMany({});
      const actor = await createActor(), enrollment = await enroll(actor);
      const before = await sessionRow(actor), originalSave = Audit.prototype.save;
      Audit.prototype.save = async function () { throw new Error("synthetic audit failure"); };
      try {
        const response = await verify(actor, enrollment);
        assert.equal(response.status, 503); assert.doesNotMatch(await response.text(), /synthetic audit/);
        assert.equal(response.cookies.get(cookieName), undefined);
      } finally { Audit.prototype.save = originalSave; }
      assert.ok(await sessionRow(actor)); assert.equal(await Factor.countDocuments({ subjectId: actor.userId }), 0);
      assert.equal((await sessionRow(actor))._id.toString(), before._id.toString());
      const response = await verify(actor, enrollment); assert.equal(response.status, 200); adopt(actor, response);
      const factorBefore = await Factor.findOne({ subjectId: actor.userId }).select("+recoveryHashes").lean();
      Audit.prototype.save = async function () { throw new Error("synthetic audit failure"); };
      try {
        const recovery = await call(actor, { action: "mfa_recover", code: enrollment.recoveryCodes[0] });
        assert.equal(recovery.status, 503); assert.equal(recovery.cookies.get(cookieName), undefined);
      } finally { Audit.prototype.save = originalSave; }
      const factorAfter = await Factor.findOne({ subjectId: actor.userId }).select("+recoveryHashes").lean();
      assert.equal(factorAfter.version, factorBefore.version); assert.equal(factorAfter.state, "active");
      assert.deepEqual(factorAfter.recoveryHashes, factorBefore.recoveryHashes);
      assert.ok(!(await guard(actor) instanceof NextResponse));
      assert.equal(await Challenge.countDocuments({ subjectId: actor.userId }), 0);
    });

    await t.test("exports only the holder's security metadata, never reusable credentials", async () => {
      await Rate.deleteMany({});
      const { actor, enrollment } = await enrolledActor(), other = await enrolledActor();
      const ownFactor = await Factor.findOne({ subjectId: actor.userId }).lean();
      const otherFactor = await Factor.findOne({ subjectId: other.actor.userId }).lean();
      const exportRequest = query => new NextRequest(origin + "/api/organizador/conta/privacidade?" + query, { headers: { Cookie: actor.cookie } });
      const response = await privacyRoute.GET(exportRequest("section=financialSecurity"));
      assert.equal(response.status, 200);
      const data = await response.json(); assert.equal(data.rows.length, 1); assert.equal(data.rows[0]._id, String(ownFactor._id));
      assert.deepEqual(Object.keys(data.rows[0]).sort(), ["_id", "state", "enrolledAt", "lastVerifiedAt", "createdAt", "updatedAt"].sort());
      const serialized = JSON.stringify(data);
      for (const excluded of [enrollment.secret, ...enrollment.recoveryCodes, ownFactor.version, String(otherFactor._id)]) assert.ok(!serialized.includes(excluded));
      const manifest = await privacyRoute.GET(new NextRequest(origin + "/api/organizador/conta/privacidade", { headers: { Cookie: actor.cookie } }));
      assert.ok((await manifest.json()).sections.includes("financialSecurity"));
      assert.equal((await privacyRoute.GET(exportRequest("section=financialSecurity&subjectId=" + other.actor.userId))).status, 400);
      const sessions = await privacyRoute.GET(exportRequest("section=sessions"));
      const exportedSessions = (await sessions.json()).rows;
      assert.equal(exportedSessions.length, 1); assert.ok(exportedSessions[0].financialMfaVerifiedAt);
      assert.equal(exportedSessions[0].financialMfaVersion, undefined); assert.equal(exportedSessions[0].tokenHash, undefined);
    });

    await t.test("account deletion removes factors and pending secrets and wins enrollment races", async () => {
      await Rate.deleteMany({});
      const { actor } = await enrolledActor();
      await deleteOrganizerPersonalData(String(actor.userId), String(actor.organizationId));
      assert.equal(await Factor.countDocuments({ subjectId: actor.userId }), 0);
      assert.equal(await Challenge.countDocuments({ subjectId: actor.userId }), 0);
      assert.equal(await Session.countDocuments({ role: "organizer", subjectId: actor.userId }), 0);
      assert.equal(await getOrganizerScope(request(actor.cookie)), null);
      const racing = await createActor();
      const outcomes = await Promise.allSettled([
        call(racing, { action: "mfa_enroll" }),
        deleteOrganizerPersonalData(String(racing.userId), String(racing.organizationId)),
      ]);
      assert.equal(outcomes[1].status, "fulfilled", "the eligible deletion must complete despite concurrent setup");
      assert.equal(await User.countDocuments({ _id: racing.userId }), 0);
      assert.equal(await Factor.countDocuments({ subjectId: racing.userId }), 0);
      assert.equal(await Challenge.countDocuments({ subjectId: racing.userId }), 0, "no pending secret may be recreated after deletion");
    });
  } finally {
    await mongoose.connection.dropDatabase(); await mongoose.disconnect();
    for (const [key, value] of Object.entries(original)) { if (value === undefined) delete process.env[key]; else process.env[key] = value; }
  }
});
