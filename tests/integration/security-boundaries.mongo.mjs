import assert from "node:assert/strict";
import { test } from "node:test";
import mongoose from "mongoose";
import { securityModuleLoader } from "../helpers/security-module-loader.mjs";
const load = securityModuleLoader({ "lib/mongodb.ts": { default: async () => mongoose, __esModule: true } });
const model = name => load("models/" + name + ".ts").default;

test("Mongo security: atomic webhook receipts, expired gate grants, immutable audit and cleanup rollback", { timeout: 120000 }, async () => {
  const uri = process.env.TICKETING_CI_MONGO_URI;
  assert.ok(uri); const target = new URL(uri);
  assert.equal(target.protocol, "mongodb:"); assert.equal(target.hostname, "127.0.0.1"); assert.equal(target.port, "27017");
  assert.equal(target.username, ""); assert.equal(target.password, ""); assert.equal(target.pathname, "/");
  assert.equal(target.searchParams.get("replicaSet"), "rs0");
  for (const key of target.searchParams.keys()) assert.ok(["replicaSet", "directConnection"].includes(key));
  await mongoose.connect(uri, { dbName: "security_boundaries_ci_" + new mongoose.Types.ObjectId(), serverSelectionTimeoutMS: 10000 });
  try {
    for (const name of ["WebhookReceiptDB", "TicketGatePermissionDB", "OrganizationMemberDB", "UserDB", "AuditLogDB", "PrivacyAssetDeletionDB"]) { await model(name).createCollection(); await model(name).init(); }
    const { withWebhookReplayProtection: run } = load("lib/webhook-replay.ts");
    let executions = 0;
    const signature = "ts=1760000000000,v1=" + "a".repeat(64);
    const responses = await Promise.all(Array.from({ length: 8 }, () => run("test:payment:1", "req-1", signature, async () => { executions++; return new Response(null, { status: 200 }); })));
    assert.equal(executions, 1); assert.ok(responses.every(r => [200, 503].includes(r.status)));
    assert.equal((await run("test:payment:1", "req-1", signature, async () => { throw new Error("replay must not run"); })).status, 200);
    await assert.rejects(run("test:payment:2", "req-2", signature, async () => { throw new Error("synthetic transient"); }), /synthetic transient/);
    assert.equal((await run("test:payment:2", "req-2", signature, async () => new Response(null, { status: 200 }))).status, 200);

    const user = await model("UserDB").create({ name: "CI manager", login: "gate@example.invalid", role: "organizer", active: true, emailVerifiedAt: new Date() });
    const org = new mongoose.Types.ObjectId(), eventId = new mongoose.Types.ObjectId();
    const scope = { userId: user._id, organizationId: org };
    await model("OrganizationMemberDB").create({ userId: user._id, organizationId: org, role: "manager", active: true });
    const Grant = model("TicketGatePermissionDB");
    await Grant.create({ userId: user._id, organizationId: org, eventId, grantedBy: new mongoose.Types.ObjectId(), active: true, expiresAt: new Date(Date.now() - 1) });
    const { mayCheckIn } = load("lib/ticketing/gate-permission.ts");
    assert.equal(await mayCheckIn(eventId, scope), false);
    await Grant.updateOne({ eventId }, { $set: { expiresAt: new Date(Date.now() + 60_000) } });
    assert.equal(await mayCheckIn(eventId, scope), true);
    await Grant.updateOne({ eventId }, { $set: { active: false } }); assert.equal(await mayCheckIn(eventId, scope), false);
    await Grant.updateOne({ eventId }, { $set: { active: true, expiresAt: null } }); assert.equal(await mayCheckIn(eventId, scope), true, "explicit legacy compatibility");
    assert.equal(await mayCheckIn(new mongoose.Types.ObjectId(), scope), false);

    const Audit = model("AuditLogDB");
    const audit = await Audit.create({ actorId: user._id, role: "organizer", organizationId: org, resourceId: eventId, action: "security.test" });
    for (const query of [Audit.updateOne({ _id: audit._id }, { $set: { action: "tampered" } }), Audit.deleteOne({ _id: audit._id }), Audit.findOneAndDelete({ _id: audit._id })]) await assert.rejects(query, /AUDIT_APPEND_ONLY/);
    assert.equal((await Audit.findById(audit._id).lean()).action, "security.test");

    const { enqueueProfilePhotoCleanup } = load("lib/privacy-asset-cleanup.ts");
    const url = "https://res.cloudinary.com/fixture/image/upload/v1/conviteplus/profiles/" + user._id + "/12345678-abcd-4321-abcd-123456789012.jpg";
    const session = await mongoose.startSession();
    try { await assert.rejects(session.withTransaction(async () => { await enqueueProfilePhotoCleanup(String(user._id), url, session); throw new Error("synthetic rollback"); }), /synthetic rollback/); }
    finally { await session.endSession(); }
    assert.equal(await model("PrivacyAssetDeletionDB").countDocuments({}), 0);
  } finally { await mongoose.connection.dropDatabase(); await mongoose.disconnect(); }
});
