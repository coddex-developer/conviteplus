import assert from "node:assert/strict";
import { test } from "vitest";
import { importSecurityModule } from "./helpers/security-module-vitest.mjs";

const eventId = "650000000000000000000001", scope = { organizationId: "650000000000000000000002", userId: "650000000000000000000003" };
const session = { synthetic: true };
const query = value => ({ select() { return this; }, session(received) { assert.equal(received, session); return this; }, then: (resolve, reject) => Promise.resolve(value).then(resolve, reject) });

test("publication pause changes only the nullable flag and audits each actual transition atomically", async () => {
  const writes = [], audits = [], eventWrites = [];
  const config = { _id: "config", publicationPausedAt: null, capacity: 100, allocated: 7, enabled: true, salesClosedAt: new Date("2030-01-01Z") };
  const { setTicketPublicationPaused } = await importSecurityModule("lib/ticketing/publication.ts", {
    "@/lib/db-transaction": { withDbTransaction: work => work(session) },
    "@/models/OrganizationMemberDB": { exists: filter => { assert.deepEqual(filter, { ...scope, role: "owner", active: true }); return query(true); } },
    "@/models/EventDB": { updateOne: async (filter, update, options) => { assert.deepEqual(filter, { _id: eventId, organizationId: scope.organizationId, ticketingMode: true, archivedAt: null, published: true }); assert.deepEqual(update, { $inc: { guestQuotaGuard: 1 } }); assert.equal(options.session, session); eventWrites.push(update); return { matchedCount: 1 }; } },
    "@/models/EventTicketConfigDB": {
      findOne: filter => { assert.deepEqual(filter, { eventId, enabled: true, cancelledAt: null }); return query(config); },
      updateOne: async (filter, update, options) => { assert.deepEqual(filter, { _id: config._id }); assert.equal(options.session, session); assert.deepEqual(Object.keys(update.$set), ["publicationPausedAt"]); writes.push(update); config.publicationPausedAt = update.$set.publicationPausedAt; },
    },
    "@/lib/audit": { recordAudit: async (row, received) => { assert.equal(received, session); assert.equal(row.resourceId, eventId); assert.equal(row.organizationId, scope.organizationId); audits.push(row.action); } },
  });
  assert.equal(await setTicketPublicationPaused(eventId, scope, true), true);
  assert.ok(config.publicationPausedAt instanceof Date);
  assert.equal(await setTicketPublicationPaused(eventId, scope, true), true);
  assert.equal(writes.length, 1);
  assert.equal(await setTicketPublicationPaused(eventId, scope, false), true);
  assert.equal(config.publicationPausedAt, null);
  assert.deepEqual(audits, ["ticket.event.unpublish", "ticket.event.republish"]);
  assert.equal(eventWrites.length, 3);
  assert.equal(config.capacity, 100); assert.equal(config.allocated, 7); assert.equal(config.enabled, true);
  assert.equal(config.salesClosedAt.toISOString(), "2030-01-01T00:00:00.000Z");
});

test("publication pause rejects a revoked owner, foreign event and unavailable configuration before writing", async () => {
  let owner = false, eventMatches = 0, configAvailable = false, writes = 0;
  const { setTicketPublicationPaused } = await importSecurityModule("lib/ticketing/publication.ts", {
    "@/lib/db-transaction": { withDbTransaction: work => work(session) },
    "@/models/OrganizationMemberDB": { exists: () => query(owner) },
    "@/models/EventDB": { updateOne: async () => ({ matchedCount: eventMatches }) },
    "@/models/EventTicketConfigDB": { findOne: () => query(configAvailable ? { _id: "config", publicationPausedAt: null } : null), updateOne: async () => { writes++; } },
    "@/lib/audit": { recordAudit: async () => { writes++; } },
  });
  assert.equal(await setTicketPublicationPaused(eventId, scope, true), false);
  owner = true; assert.equal(await setTicketPublicationPaused(eventId, scope, true), false);
  eventMatches = 1; assert.equal(await setTicketPublicationPaused(eventId, scope, true), false);
  assert.equal(writes, 0);
  configAvailable = true; assert.equal(await setTicketPublicationPaused(eventId, scope, true), true); assert.equal(writes, 2);
});
