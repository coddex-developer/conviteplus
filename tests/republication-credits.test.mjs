import assert from 'node:assert/strict';
import { test, vi } from "vitest";
import { ObjectId } from 'mongodb';

test('republicação desconta novamente, preserva consumo anterior e repetição não desconta', async () => {
  const org = new ObjectId(), eventId = new ObjectId(), chargeId = new ObjectId();
  const event = { _id: eventId, organizationId: org, published: false, eventName: 'Evento', dateOfEvent: '2027-01-01', timeOfEvent: '20:00', addressOfEvent: 'Rua', city: 'Cidade', state: 'GO', guests: [], billingGrant: { kind: 'package', peoplePerEvent: 100 } };
  let publication = { _id: new ObjectId(), organizationId: org, eventId, kind: 'package', status: 'active', chargeId, creditChargeId: chargeId, peoplePerEvent: 100, creditsConsumed: 2, creditAllocations: [{ creditChargeId: chargeId, credits: 2 }] };
  const ledger = [];
  let charged = 0;
  let configuredCost = 2;
  const EventPublication = {
    findOne: () => ({ session: () => ({ lean: async () => publication }) }),
    find: () => ({ select: () => ({ session: () => ({ lean: async () => [publication] }), lean: async () => [publication] }) }),
    updateOne: async (_filter, update) => { publication = { ...publication, ...update.$set }; },
  };
  const charges = [{ _id: chargeId, packageCreditGrant: 30010, peoplePerEvent: 100 }];
  const deps = {
    '@/lib/mercado-pago': { mercadoPagoActiveMode: async () => 'production' },
    '@/lib/admin-settings': { getPublicationCreditCost: async () => configuredCost },
    '@/models/OrganizationDB': { updateOne: async () => ({ matchedCount: 1 }) },
    '@/models/EventDB': {
      findOne: () => ({ session: async () => event }),
      findById: () => ({ select: () => ({ session: () => ({ lean: async () => event }) }) }),
      updateOne: async (_filter, update) => { if (update.$set) Object.assign(event, update.$set); },
    },
    '@/models/RSVPDB': { aggregate: () => ({ session: async () => [] }) },
    '@/models/SubscriptionDB': { findOne: () => ({ session: () => ({ lean: async () => null }) }) },
    '@/models/CheckoutChargeDB': {
      find: () => ({ sort: () => ({ session: () => ({ lean: async () => charges }), lean: async () => charges }) }),
      findOne: () => ({ session: () => ({ lean: async () => charges[0] }) }),
      updateOne: async (_filter, update) => { charged += update.$inc.packageCreditConsumed; },
    },
    '@/models/EventPublicationDB': EventPublication,
    '@/models/BillingLedgerDB': { create: async (rows) => ledger.push(...rows) },
  };
  vi.resetModules();
  vi.doMock("@/lib/mercado-pago", () => deps["@/lib/mercado-pago"]);
  vi.doMock("@/lib/admin-settings", () => deps["@/lib/admin-settings"]);
  vi.doMock("@/models/OrganizationDB", () => ({ default: deps["@/models/OrganizationDB"] }));
  vi.doMock("@/models/EventDB", () => ({ default: deps["@/models/EventDB"] }));
  vi.doMock("@/models/RSVPDB", () => ({ default: deps["@/models/RSVPDB"] }));
  vi.doMock("@/models/SubscriptionDB", () => ({ default: deps["@/models/SubscriptionDB"] }));
  vi.doMock("@/models/CheckoutChargeDB", () => ({ default: deps["@/models/CheckoutChargeDB"] }));
  vi.doMock("@/models/EventPublicationDB", () => ({ default: deps["@/models/EventPublicationDB"] }));
  vi.doMock("@/models/BillingLedgerDB", () => ({ default: deps["@/models/BillingLedgerDB"] }));
  const billing = await import("@/lib/billing");
  assert.equal((await billing.getAvailablePublicationCredits(org)).available, 30008);
  await billing.activateEventPublication(org, eventId, {}, 'package');
  assert.equal((await billing.getAvailablePublicationCredits(org)).available, 30006);
  assert.equal(charged, 2);
  assert.equal(publication.priorCreditAllocations[0].credits, 2);
  assert.equal(ledger.filter((entry) => entry.kind === 'credit_consumed').length, 1);
  await billing.activateEventPublication(org, eventId, {}, 'package');
  assert.equal((await billing.getAvailablePublicationCredits(org)).available, 30006);
  assert.equal(charged, 2);
  event.published = false;
  configuredCost = 5;
  await assert.rejects(billing.activateEventPublication(org, eventId, {}, 'package', 2), error => error.code === 'PUBLICATION_COST_CHANGED' && error.details.publicationCreditCost === 5);
  assert.equal(charged, 2);
  assert.equal(event.published, false);
  assert.equal(ledger.filter(entry => entry.kind === 'credit_consumed').length, 1);
  await billing.activateEventPublication(org, eventId, {}, 'package', 5);
  assert.equal(charged, 7);
  assert.equal(publication.creditsConsumed, 5);
  assert.equal((await billing.getAvailablePublicationCredits(org)).available, 30001);
  assert.equal(ledger.filter(entry => entry.kind === 'credit_consumed').at(-1).metadata.creditsConsumed, 5);
  event.published = false;
  charges[0].packageCreditGrant = 10; // Nine credits already spent, only one remains.
  await assert.rejects(billing.activateEventPublication(org, eventId, {}, 'package'), (error) => error.code === 'NO_PUBLICATION_CREDITS');
  assert.equal(charged, 7);
  assert.equal(event.published, false);
  assert.equal(ledger.filter((entry) => entry.kind === 'credit_consumed').length, 2);
});
