import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import mongoose from "mongoose";
import ts from "typescript";
import nextServer from "next/server.js";
import { contractTestDependencies } from "../helpers/api-contract.mjs";

const root = fileURLToPath(new URL("../../", import.meta.url));
const require = createRequire(import.meta.url);
const { NextRequest, NextResponse } = nextServer;
const origin = "https://conviteplus.test";
const id = () => new mongoose.Types.ObjectId();
const cache = new Map();
const stubs = new Map();
function load(relative) {
  if (stubs.has(relative)) return stubs.get(relative);
  if (cache.has(relative)) return cache.get(relative).exports;
  const source = readFileSync(root + relative, "utf8");
  const { outputText } = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true } });
  const mod = { exports: {} }; cache.set(relative, mod);
  Function("require", "module", "exports", outputText)(name => name.startsWith("@/") ? load(name.slice(2) + ".ts") : require(name), mod, mod.exports);
  return mod.exports;
}

test("Mongo replica set: subscription nonce concurrency and ledger rollback are atomic", { timeout: 120000 }, async () => {
  const uri = process.env.TICKETING_CI_MONGO_URI;
  assert.ok(uri, "Set TICKETING_CI_MONGO_URI to a disposable localhost replica set");
  const target = new URL(uri);
  assert.equal(target.protocol, "mongodb:"); assert.equal(target.hostname, "127.0.0.1"); assert.equal(target.port, "27017");
  assert.equal(target.username, ""); assert.equal(target.password, ""); assert.equal(target.pathname, "/");
  assert.equal(target.searchParams.get("replicaSet"), "rs0");
  for (const key of target.searchParams.keys()) assert.ok(["replicaSet", "directConnection"].includes(key));
  const dbName = "subscription_ci_" + id();
  await mongoose.connect(uri, { dbName, serverSelectionTimeoutMS: 10000 });
  try {
    const Subscription = load("models/SubscriptionDB.ts").default;
    const Ledger = load("models/BillingLedgerDB.ts").default;
    const Plan = load("models/PlanDB.ts").default;
    for (const model of [Subscription, Ledger, Plan]) { await model.init(); await model.createCollection(); }
    const organizationA = id(), organizationB = id(), userA = id(), userB = id();
    let actor = { organizationId: organizationA, userId: userA };
    let failLedger = false;
    stubs.set("shared/http/contract.ts", contractTestDependencies());
    stubs.set("lib/mongodb.ts", { __esModule: true, default: async () => mongoose });
    stubs.set("lib/organizer-auth.ts", { getOrganizerScope: async () => actor, organizerAuthorizationError: () => NextResponse.json({}, { status: 401 }) });
    stubs.set("lib/admin-settings.ts", { decryptAdminSecret: () => { throw Error("CI must not load provider credentials"); } });
    stubs.set("lib/mercado-pago.ts", { mercadoPagoActiveMode: async () => "test", mercadoPagoRequest: async () => { throw Error("CI must not call a payment provider"); } });
    stubs.set("models/MercadoPagoSettingsDB.ts", { __esModule: true, default: {} });
    stubs.set("models/CheckoutChargeDB.ts", { __esModule: true, default: { exists: async () => false } });
    stubs.set("models/BillingLedgerDB.ts", { __esModule: true, default: {
      findOne: (...args) => Ledger.findOne(...args),
      create: async (...args) => { if (failLedger) throw Error("synthetic ledger failure"); return Ledger.create(...args); },
    } });
    const oldPlan = id();
    const plan = await Plan.create({ name: "CI monthly", priceCents: 3900, periodDays: 30, peoplePerEvent: 100, purchaseKind: "monthly", available: true });
    await Subscription.create([organizationA, organizationB].map(organizationId => ({
      organizationId, planId: oldPlan, planName: "CI previous", priceCents: 2900,
      startedAt: new Date(Date.now() - 3600000), expiresAt: new Date(Date.now() + 86400000), status: "active",
    })));
    const { PATCH } = load("app/api/organizador/assinatura/route.ts");
    const nonce = "00000000-0000-4000-8000-000000000001";
    const input = { action: "change_plan", planId: String(plan._id), reason: "CI plan change", nonce };
    const call = body => PATCH(new NextRequest(origin + "/api/organizador/assinatura", {
      method: "PATCH", headers: { origin, "Content-Type": "application/json" }, body: JSON.stringify(body),
    }));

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
    actor = { organizationId: organizationB, userId: userB };
    assert.equal((await call(input)).status, 200);
    assert.equal(await Ledger.countDocuments({ organizationId: organizationB, "metadata.nonce": nonce }), 1);
    actor = { organizationId: organizationA, userId: userA };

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
  }
});
