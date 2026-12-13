import assert from "node:assert/strict";
import { test } from "node:test";
import mongoose from "mongoose";
import { securityModuleLoader } from "../helpers/security-module-loader.mjs";

test("Mongo replica set: duplicating an event creates one draft, preserves boundaries and rolls back failed audit", { timeout: 120000 }, async () => {
  const uri = process.env.TICKETING_CI_MONGO_URI;
  assert.ok(uri, "Set TICKETING_CI_MONGO_URI to a disposable localhost replica set");
  const target = new URL(uri);
  assert.equal(target.protocol, "mongodb:"); assert.equal(target.hostname, "127.0.0.1"); assert.equal(target.port, "27017");
  assert.equal(target.username, ""); assert.equal(target.password, ""); assert.equal(target.pathname, "/");
  assert.equal(target.searchParams.get("replicaSet"), "rs0");
  for (const key of target.searchParams.keys()) assert.ok(["replicaSet", "directConnection"].includes(key));
  const dbName = "event_copy_ci_" + new mongoose.Types.ObjectId();
  const previousLimit = process.env.CONVITEPLUS_FREE_DRAFT_LIMIT;
  process.env.CONVITEPLUS_FREE_DRAFT_LIMIT = "20";
  let failAudit = false;
  const stubs = {
    "lib/mongodb.ts": { __esModule: true, default: async () => mongoose },
    "lib/ticketing/settings.ts": { ticketValue: async name => name === "TICKETING_MAX_EVENTS_PER_ORGANIZER" ? "20" : "true" },
  };
  const load = securityModuleLoader(stubs);
  try {
    await mongoose.connect(uri, { dbName, serverSelectionTimeoutMS: 10000 });
    const Event = load("models/EventDB.ts").default, Organization = load("models/OrganizationDB.ts").default;
    const Member = load("models/OrganizationMemberDB.ts").default, Receipt = load("models/OrganizerEventCopyDB.ts").default;
    const Audit = load("models/AuditLogDB.ts").default, Config = load("models/EventTicketConfigDB.ts").default;
    stubs["lib/audit.ts"] = { recordAudit: async (entry, session) => { if (failAudit) throw Error("Synthetic audit failure"); return new Audit(entry).save({ session }); } };
    // Exercise both product-launch configurations in this disposable test database.
    // The production creation gate remains unchanged.
    const launchGate = { ...load("lib/ticketing/creation-availability.ts"), TICKET_CREATION_PAUSED: true };
    stubs["lib/ticketing/creation-availability.ts"] = launchGate;
    const { duplicateOrganizerEvent } = load("features/events/server/duplicate-event.ts");
    for (const model of Object.values(mongoose.models)) { await model.createCollection(); await model.init(); }
    const organization = await Organization.create({ name: "Copy fixture", active: true }), actorId = new mongoose.Types.ObjectId();
    await Member.create({ organizationId: organization._id, userId: actorId, active: true, role: "owner" });
    const scope = { organizationId: organization._id, userId: actorId };
    const source = await Event.create({ organizationId: organization._id, image: "/images/logo.png", eventName: "Source", dateOfEvent: "2020-01-01", timeOfEvent: "10:00", addressOfEvent: "Local", city: "São Paulo", state: "SP", published: true, guests: ["Original guest"], emailNotificationsEnabled: true, billingGrant: { kind: "package", chargeId: new mongoose.Types.ObjectId(), peoplePerEvent: 100 } });
    const input = { eventName: "New edition", dateOfEvent: "2099-12-31", timeOfEvent: "19:00", nonce: "00000000-0000-4000-8000-000000000001" };
    const result = await Promise.all(Array.from({ length: 6 }, () => duplicateOrganizerEvent(scope, String(source._id), input)));
    assert.equal(new Set(result.map(row => row.id)).size, 1); assert.equal(result.filter(row => !row.replayed).length, 1);
    const copied = await Event.findById(result[0].id).lean();
    assert.equal(copied.published, false); assert.equal(copied.emailNotificationsEnabled, false); assert.equal(copied.billingGrant, undefined);
    assert.deepEqual(copied.guests, []); assert.notEqual(copied.slug, source.slug); assert.equal(copied.invitationVersion, 0);
    assert.equal(await Receipt.countDocuments({ sourceEventId: source._id }), 1); assert.equal(await Audit.countDocuments({ action: "event.duplicate" }), 1);
    const receipt = await Receipt.findOne({ sourceEventId: source._id }).lean();
    assert.ok(receipt.expiresAt.getTime() - Date.now() < 31 * 86400000);
    await assert.rejects(duplicateOrganizerEvent(scope, String(source._id), { ...input, eventName: "Changed" }), error => error.code === "IDEMPOTENCY_CONFLICT");
    await assert.rejects(duplicateOrganizerEvent({ ...scope, userId: new mongoose.Types.ObjectId() }, String(source._id), input), error => error.code === "IDEMPOTENCY_CONFLICT");
    await assert.rejects(duplicateOrganizerEvent({ ...scope, organizationId: new mongoose.Types.ObjectId() }, String(source._id), input), error => error.status === 404);
    const before = await Event.countDocuments({});
    failAudit = true;
    await assert.rejects(duplicateOrganizerEvent(scope, String(source._id), { ...input, nonce: "00000000-0000-4000-8000-000000000002" }));
    assert.equal(await Event.countDocuments({}), before); assert.equal(await Receipt.countDocuments({}), 1);
    failAudit = false;
    const ticketSource = await Event.create({ organizationId: organization._id, image: "/images/logo.png", eventName: "Ticket source", dateOfEvent: "2020-01-01", timeOfEvent: "10:00", addressOfEvent: "Local", city: "São Paulo", state: "SP", published: true, ticketingMode: true, ticketEndsAt: "2020-01-01T20:00:00Z" });
    await Config.create({ eventId: ticketSource._id, enabled: true, capacity: 20, allocated: 10, registrationClosesAt: new Date(), reviewedAt: new Date() });
    const beforePausedCopy = await Event.countDocuments({});
    const receiptsBeforePausedCopy = await Receipt.countDocuments({});
    await assert.rejects(duplicateOrganizerEvent(scope, String(ticketSource._id), input), error => error.code === "TICKETING_COMING_SOON");
    assert.equal(await Event.countDocuments({}), beforePausedCopy);
    assert.equal(await Receipt.countDocuments({}), receiptsBeforePausedCopy);
    launchGate.TICKET_CREATION_PAUSED = false;
    const ticketCopy = await duplicateOrganizerEvent(scope, String(ticketSource._id), input);
    const ticketDraft = await Event.findById(ticketCopy.id).lean();
    assert.equal(ticketDraft.ticketingMode, true); assert.equal(ticketDraft.published, false); assert.equal(ticketDraft.ticketEndsAt, null);
    assert.equal(await Config.countDocuments({ eventId: ticketDraft._id }), 0); assert.equal((await Config.findOne({ eventId: ticketSource._id }).lean()).allocated, 10);
    await Event.deleteOne({ _id: copied._id });
    await assert.rejects(duplicateOrganizerEvent(scope, String(source._id), input), error => error.code === "COPY_REMOVED");
  } finally {
    if (mongoose.connection.name === dbName) await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
    if (previousLimit === undefined) delete process.env.CONVITEPLUS_FREE_DRAFT_LIMIT; else process.env.CONVITEPLUS_FREE_DRAFT_LIMIT = previousLimit;
  }
});
