import assert from "node:assert/strict";
import { test } from "node:test";
import mongoose from "mongoose";
import nextServer from "next/server.js";
import { contractTestDependencies } from "../helpers/api-contract.mjs";
import { securityModuleLoader } from "../helpers/security-module-loader.mjs";

const { NextRequest, NextResponse } = nextServer;
const origin = "https://conviteplus.test";
const cookieName = "conviteplus_organizer_session";
const id = () => new mongoose.Types.ObjectId();

test("Mongo replica set: subscription nonce concurrency and ledger rollback are atomic", { timeout: 120000 }, async () => {
  const uri = process.env.TICKETING_CI_MONGO_URI;
  assert.ok(uri, "Set TICKETING_CI_MONGO_URI to a disposable localhost replica set");
  const target = new URL(uri);
  assert.equal(target.protocol, "mongodb:"); assert.equal(target.hostname, "127.0.0.1"); assert.equal(target.port, "27017");
  assert.equal(target.username, ""); assert.equal(target.password, ""); assert.equal(target.pathname, "/");
  assert.equal(target.searchParams.get("replicaSet"), "rs0");
  for (const key of target.searchParams.keys()) assert.ok(["replicaSet", "directConnection"].includes(key));
  const dbName = "subscription_ci_" + id();
  const original = { JWT_SECRET: process.env.JWT_SECRET, SETTINGS_ENCRYPTION_KEY: process.env.SETTINGS_ENCRYPTION_KEY };
  process.env.JWT_SECRET = "test-session-".repeat(4);
  process.env.SETTINGS_ENCRYPTION_KEY = "test-factor-".repeat(4);
  const stubs = {
    "shared/http/contract.ts": contractTestDependencies(),
    "lib/mongodb.ts": { __esModule: true, default: async () => mongoose },
    "lib/mercado-pago.ts": { mercadoPagoActiveMode: async () => "test", mercadoPagoRequest: async () => { throw Error("CI must not call a payment provider"); } },
    "models/MercadoPagoSettingsDB.ts": { __esModule: true, default: {} },
    "models/CheckoutChargeDB.ts": { __esModule: true, default: { exists: async () => false } },
  };
  const load = securityModuleLoader(stubs);
  try {
    await mongoose.connect(uri, { dbName, serverSelectionTimeoutMS: 10000 });
    const Subscription = load("models/SubscriptionDB.ts").default;
    const Ledger = load("models/BillingLedgerDB.ts").default;
    const Plan = load("models/PlanDB.ts").default;
    const User = load("models/UserDB.ts").default, Organization = load("models/OrganizationDB.ts").default;
    const Member = load("models/OrganizationMemberDB.ts").default;
    const { issueSession, readSession } = load("lib/session.ts");
    const { beginOrganizerFinancialMfa, completeOrganizerFinancialMfa, requireOrganizerFinancialMfa } = load("lib/organizer-financial-mfa.ts");
    const { totpAtStep } = load("lib/admin-totp.ts");
    let failLedger = false;
    stubs["models/BillingLedgerDB.ts"] = { __esModule: true, default: {
      findOne: (...args) => Ledger.findOne(...args),
      create: async (...args) => { if (failLedger) throw Error("synthetic ledger failure"); return Ledger.create(...args); },
    } };
    const { PATCH } = load("app/api/organizador/assinatura/route.ts");
    for (const model of Object.values(mongoose.models)) { await model.createCollection(); await model.init(); }
    const createActor = async () => {
      const user = await User.create({ role: "organizer", login: `subscription-${id()}@example.invalid`, name: "CI subscription owner", active: true, emailVerifiedAt: new Date() });
      const organization = await Organization.create({ name: "CI subscription", active: true });
      await Member.create({ organizationId: organization._id, userId: user._id, role: "owner", active: true });
      const response = NextResponse.json({});
      await issueSession(response, "organizer", user._id, organization._id);
      return { organizationId: organization._id, userId: user._id, cookie: cookieName + "=" + response.cookies.get(cookieName).value };
    };
    const actorA = await createActor(), actorB = await createActor();
    const organizationA = actorA.organizationId, organizationB = actorB.organizationId;
    let actor = actorA;
    const request = current => new NextRequest(origin + "/api/organizador/conta", { headers: { Cookie: current.cookie } });
    const enroll = async current => {
      const setup = await beginOrganizerFinancialMfa(request(current)); assert.equal(setup.status, 200);
      const { enrollment } = await setup.json();
      const verified = await completeOrganizerFinancialMfa(request(current), totpAtStep(enrollment.secret, Math.floor(Date.now() / 30_000)), true);
      assert.equal(verified.status, 200);
      const old = current.cookie;
      current.cookie = cookieName + "=" + verified.cookies.get(cookieName).value;
      assert.notEqual(current.cookie, old);
      assert.equal(await readSession(new NextRequest(origin, { headers: { Cookie: old } }).cookies, "organizer"), null);
      const proof = await requireOrganizerFinancialMfa(request(current), current);
      assert.ok(!(proof instanceof Response)); assert.equal(proof.subjectId, String(current.userId)); assert.equal(proof.organizationId, String(current.organizationId));
    };
    const oldPlan = id();
    const plan = await Plan.create({ name: "CI monthly", priceCents: 3900, periodDays: 30, peoplePerEvent: 100, purchaseKind: "monthly", available: true });
    await Subscription.create([organizationA, organizationB].map(organizationId => ({
      organizationId, planId: oldPlan, planName: "CI previous", priceCents: 2900,
      startedAt: new Date(Date.now() - 3600000), expiresAt: new Date(Date.now() + 86400000), status: "active",
    })));
    const nonce = "00000000-0000-4000-8000-000000000001";
    const input = { action: "change_plan", planId: String(plan._id), reason: "CI plan change", nonce };
    const call = body => PATCH(new NextRequest(origin + "/api/organizador/assinatura", {
      method: "PATCH", headers: { origin, "Content-Type": "application/json", Cookie: actor.cookie }, body: JSON.stringify(body),
    }));

    // Keep the two authorization probes on B: A's concurrency/conflict/rollback
    // scenario already uses all ten requests in the real per-actor rate window.
    actor = actorB;
    const unverified = await call(input);
    assert.equal(unverified.status, 403); assert.equal((await unverified.json()).code, "MFA_ENROLLMENT_REQUIRED");
    assert.equal(await Ledger.countDocuments({}), 0); assert.equal((await Subscription.findOne({ organizationId: organizationB }).lean()).__v, 0);
    await enroll(actorA); await enroll(actorB);
    await Member.updateOne({ userId: actorB.userId, organizationId: organizationB }, { $set: { role: "manager" } });
    assert.equal((await call(input)).status, 403, "recent MFA never grants an owner operation to a manager");
    assert.equal(await Ledger.countDocuments({}), 0); assert.equal((await Subscription.findOne({ organizationId: organizationB }).lean()).__v, 0);
    await Member.updateOne({ userId: actorB.userId, organizationId: organizationB }, { $set: { role: "owner" } });
    actor = actorA;

    const concurrent = await Promise.all(Array.from({ length: 6 }, () => call(input)));
    assert.ok(concurrent.every(response => response.status === 200), concurrent.map(response => response.status).join(","));
    const payloads = await Promise.all(concurrent.map(response => response.json()));
    for (const payload of payloads) assert.deepEqual(payload, payloads[0]);
    assert.equal(await Ledger.countDocuments({ organizationId: organizationA, "metadata.nonce": nonce }), 1);
    const saved = await Subscription.findOne({ organizationId: organizationA }).lean();
    assert.equal(String(saved.pendingPlanId), String(plan._id)); assert.equal(saved.__v, 1);
    assert.equal((await call({ ...input, reason: "Changed payload" })).status, 409);
    assert.equal((await call({ action: "cancel", reason: input.reason, nonce })).status, 409);

    // The same client nonce in another organization has independent ownership.
    actor = actorB;
    assert.equal((await call(input)).status, 200);
    assert.equal(await Ledger.countDocuments({ organizationId: organizationB, "metadata.nonce": nonce }), 1);
    actor = actorA;

    const retry = { ...input, nonce: "00000000-0000-4000-8000-000000000002", reason: "Atomic rollback" };
    failLedger = true; assert.equal((await call(retry)).status, 500);
    assert.equal((await Subscription.findOne({ organizationId: organizationA }).lean()).__v, 1);
    assert.equal(await Ledger.countDocuments({ organizationId: organizationA, "metadata.nonce": retry.nonce }), 0);
    failLedger = false; assert.equal((await call(retry)).status, 200);
    assert.equal((await Subscription.findOne({ organizationId: organizationA }).lean()).__v, 2);
    assert.equal(await Ledger.countDocuments({ organizationId: organizationA, "metadata.nonce": retry.nonce }), 1);
  } finally {
    if (mongoose.connection.name === dbName) await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
    for (const [key, value] of Object.entries(original)) { if (value === undefined) delete process.env[key]; else process.env[key] = value; }
  }
});
