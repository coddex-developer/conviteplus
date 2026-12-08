import { contractTestDependencies } from "./helpers/api-contract.mjs";
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { test } from 'node:test';
import ts from 'typescript';
import { ObjectId } from 'mongodb';

function loadSource(filename, deps) {
  deps = { "@/shared/http/contract": contractTestDependencies(), ...deps };
  const source = readFileSync(new URL(`../${filename}`, import.meta.url), 'utf8');
  const { outputText } = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true } });
  const mod = { exports: {} };
  const require = createRequire(import.meta.url);
  Function('require', 'module', 'exports', outputText)((name) => Object.hasOwn(deps, name) ? deps[name] : require(name), mod, mod.exports);
  return mod.exports;
}

test('republicação desconta novamente, preserva consumo anterior e repetição não desconta', async () => {
  const org = new ObjectId(), eventId = new ObjectId(), chargeId = new ObjectId();
  const event = { _id: eventId, organizationId: org, published: false, eventName: 'Evento', dateOfEvent: '2027-01-01', timeOfEvent: '20:00', addressOfEvent: 'Rua', city: 'Cidade', state: 'GO', guests: [], billingGrant: { kind: 'package', peoplePerEvent: 100 } };
  let publication = { _id: new ObjectId(), organizationId: org, eventId, kind: 'package', status: 'active', chargeId, creditChargeId: chargeId, peoplePerEvent: 100, creditsConsumed: 2, creditAllocations: [{ creditChargeId: chargeId, credits: 2 }] };
  const ledger = [];
  let charged = 0;
  const EventPublication = {
    findOne: () => ({ session: () => ({ lean: async () => publication }) }),
    find: () => ({ select: () => ({ session: () => ({ lean: async () => [publication] }), lean: async () => [publication] }) }),
    updateOne: async (_filter, update) => { publication = { ...publication, ...update.$set }; },
  };
  const charges = [{ _id: chargeId, packageCreditGrant: 30010, peoplePerEvent: 100 }];
  const billing = loadSource('lib/billing.ts', {
    '@/lib/mercado-pago': { mercadoPagoActiveMode: async () => 'production' },
    '@/lib/admin-settings': { getPublicationCreditCost: async () => 2 },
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
  });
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
  charges[0].packageCreditGrant = 5; // Four credits already spent, only one remains.
  await assert.rejects(billing.activateEventPublication(org, eventId, {}, 'package'), (error) => error.code === 'NO_PUBLICATION_CREDITS');
  assert.equal(charged, 2);
  assert.equal(event.published, false);
  assert.equal(ledger.filter((entry) => entry.kind === 'credit_consumed').length, 1);
});
