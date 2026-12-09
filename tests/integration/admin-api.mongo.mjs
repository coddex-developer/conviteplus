import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync, statSync } from "node:fs";
import { createRequire } from "node:module";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { randomUUID } from "node:crypto";
import mongoose from "mongoose";
import ts from "typescript";
import nextServer from "next/server.js";
import { contractTestDependencies } from "../helpers/api-contract.mjs";

const root = fileURLToPath(new URL("../../", import.meta.url));
const requirePackage = createRequire(import.meta.url);
const { NextRequest } = nextServer;
const adminId = new mongoose.Types.ObjectId();
const cache = new Map();
const stubs = new Map([
  ["lib/mongodb.ts", { default: async () => mongoose, __esModule: true }],
  ["lib/admin-auth.ts", { getAdminSession: async () => ({ id: String(adminId) }), getFreshAdminSession: async () => ({ id: String(adminId) }) }],
  ["lib/admin-settings.ts", { getPublicationCreditCost: async () => 1 }],
  ["lib/mercado-pago.ts", { mercadoPagoActiveMode: async () => "test" }],
  ["shared/http/contract.ts", contractTestDependencies()],
]);

function load(relative) {
  if (stubs.has(relative)) return stubs.get(relative);
  if (cache.has(relative)) return cache.get(relative).exports;
  const filename = resolve(root, relative);
  const source = readFileSync(filename, "utf8");
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true },
  });
  const mod = { exports: {} }; cache.set(relative, mod);
  Function("require", "module", "exports", outputText)(name => {
    if (name.startsWith("@/") || name.startsWith(".")) {
      const local = name.startsWith("@/") ? name.slice(2) : resolve(dirname(filename), name).slice(root.length);
      const resolved = [local, local + ".ts", local + "/index.ts"].find(candidate => statSync(resolve(root, candidate), { throwIfNoEntry: false })?.isFile());
      if (!resolved) throw new Error(`Local module not found: ${name}`);
      return load(resolved);
    }
    return requirePackage(name);
  }, mod, mod.exports);
  return mod.exports;
}

const model = name => load("models/" + name + ".ts").default;
const origin = "https://conviteplus.test";
const request = (path, input) => new NextRequest(origin + path, {
  method: "POST", headers: { Origin: origin, "Content-Type": "application/json" }, body: JSON.stringify(input),
});

test("admin Mongo fixture loads real route dependencies without a database", () => {
  assert.equal(mongoose.connection.readyState, 0);
  assert.equal(typeof load("app/api/admin/assinaturas/route.ts").POST, "function");
  assert.equal(typeof load("app/api/admin/convidados/route.ts").POST, "function");
  assert.equal(mongoose.connection.readyState, 0);
});

test("Mongo replica set: concurrent admin idempotency and guest/audit rollback", { timeout: 120000 }, async () => {
  const uri = process.env.TICKETING_CI_MONGO_URI;
  assert.ok(uri, "Set TICKETING_CI_MONGO_URI to a disposable localhost replica set");
  const target = new URL(uri);
  assert.equal(target.protocol, "mongodb:"); assert.equal(target.hostname, "127.0.0.1");
  assert.equal(target.port, "27017"); assert.equal(target.username, ""); assert.equal(target.password, "");
  assert.equal(target.pathname, "/"); assert.equal(target.searchParams.get("replicaSet"), "rs0");
  for (const key of target.searchParams.keys()) assert.ok(["replicaSet", "directConnection"].includes(key));
  const dbName = "admin_api_ci_" + new mongoose.Types.ObjectId();
  await mongoose.connect(uri, { dbName, serverSelectionTimeoutMS: 10000 });
  try {
    for (const name of ["OrganizationDB", "PlanDB", "SubscriptionDB", "AuditLogDB", "GuestAccountDB"]) {
      await model(name).createCollection(); await model(name).init();
    }
    const Organization = model("OrganizationDB"), Plan = model("PlanDB"), Subscription = model("SubscriptionDB"), Audit = model("AuditLogDB"), Guest = model("GuestAccountDB");
    const organization = await Organization.create({ name: "Synthetic CI organization", active: true });
    const plan = await Plan.create({ name: "Synthetic CI plan", priceCents: 1000, periodDays: 30, purchaseKind: "monthly", peoplePerEvent: 100, maxActiveEvents: 2 });
    const { POST: grant } = load("app/api/admin/assinaturas/route.ts");
    const input = { action: "grant", organizationId: String(organization._id), planId: String(plan._id), reason: "Synthetic concurrency test", nonce: randomUUID() };
    const responses = await Promise.all(Array.from({ length: 6 }, () => grant(request("/api/admin/assinaturas", input))));
    assert.deepEqual(responses.map(response => response.status), [200, 200, 200, 200, 200, 200]);
    const saved = await Subscription.findOne({ organizationId: organization._id }).lean();
    assert.ok(saved);
    assert.equal(saved.expiresAt.getTime() - saved.startedAt.getTime(), 30 * 86400000, "concurrent retry must not renew the benefit");
    assert.equal(await Audit.countDocuments({ actorId: adminId, action: "subscription.grant" }), 1);
    assert.equal(await Audit.countDocuments({ actorId: adminId, action: "subscription.renew" }), 0);
    const conflict = await grant(request("/api/admin/assinaturas", { action: "revoke", organizationId: input.organizationId, nonce: input.nonce, reason: input.reason }));
    assert.equal(conflict.status, 409);
    assert.equal((await conflict.json()).code, "IDEMPOTENCY_CONFLICT");
    assert.equal((await Subscription.findById(saved._id).lean()).revokedAt, null);

    const { POST: createGuest } = load("app/api/admin/convidados/route.ts");
    const realSave = Audit.prototype.save;
    Audit.prototype.save = async function () { throw new Error("synthetic audit failure"); };
    try {
      const failed = await createGuest(request("/api/admin/convidados", { name: "Synthetic Guest", email: "synthetic@example.invalid", phone: "" }));
      assert.equal(failed.status, 500);
      assert.doesNotMatch(await failed.text(), /synthetic audit failure/);
      assert.equal(await Guest.countDocuments({ email: "synthetic@example.invalid" }), 0, "audit failure must roll back guest creation");
    } finally { Audit.prototype.save = realSave; }
    const created = await createGuest(request("/api/admin/convidados", { name: "Synthetic Guest", email: "synthetic@example.invalid", phone: "" }));
    assert.equal(created.status, 201);
    const guestId = (await created.json()).id;
    assert.equal(await Guest.countDocuments({ _id: guestId }), 1);
    assert.equal(await Audit.countDocuments({ resourceId: guestId, action: "guest.create", actorId: adminId }), 1);
  } finally {
    await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
  }
});
