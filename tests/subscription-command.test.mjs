import "next/dist/server/node-environment-baseline.js";
import { importSecurityModule } from "./helpers/security-module-vitest.mjs";
import assert from "node:assert/strict";
import { test } from "vitest";
import nextServer from "next/server.js";
import { contractTestDependencies } from "./helpers/api-contract.mjs";

const { NextRequest, NextResponse } = nextServer;
const origin = "https://conviteplus.test";
const scope = { userId: "507f1f77bcf86cd799439010", organizationId: "507f1f77bcf86cd799439011" };
const planId = "507f1f77bcf86cd799439012";
const nonce = "a0a80121-1234-4abc-8abc-111111111111";
function loadRoute(dependencies) {
  return importSecurityModule("app/api/organizador/assinatura/route.ts", dependencies);
}

async function fixture() {
  let actor = scope;
  let ownerAllowed = true, mfaAllowed = true;
  let subscription = {
    _id: "507f1f77bcf86cd799439013", organizationId: scope.organizationId,
    planName: "Plano atual", status: "active", startedAt: new Date("2026-01-01"),
    expiresAt: new Date("2035-01-01"), revokedAt: null,
    providerSubscriptionId: null, providerSubscriptionState: null, __v: 0,
  };
  let receipts = [];
  let failLedger = false, providerOkay = true;
  const providerKeys = [];
  const query = read => { const value = { lean: async () => read(), session: () => value, select: () => value }; return value; };
  const match = filter => receipts.find(row => String(row.organizationId) === String(filter.organizationId) && String(row.subscriptionId) === String(filter.subscriptionId) && row.metadata.nonce === filter["metadata.nonce"]);
  const dependencies = {
    "@/shared/http/contract": contractTestDependencies(),
    "@/lib/organizer-auth": { getOrganizerScope: async () => actor, organizerAuthorizationError: () => NextResponse.json({}, { status: 401 }) },
    "@/lib/ticketing/marketplace": { isSellerOwner: async candidate => { assert.equal(candidate, actor); return ownerAllowed; } },
    "@/lib/organizer-financial-mfa": { requireOrganizerFinancialMfa: async (_request, candidate) => {
      assert.equal(candidate, actor);
      if (!mfaAllowed) return NextResponse.json({ code: "MFA_REQUIRED" }, { status: 403 });
      const verifiedAt = new Date();
      return { sessionId: "507f1f77bcf86cd799439014", subjectId: candidate.userId, organizationId: candidate.organizationId,
        factorVersion: "a".repeat(64), verifiedAt, verifiedUntil: new Date(verifiedAt.getTime() + 15 * 60_000) };
    } },
    "@/lib/admin-settings": { decryptAdminSecret: () => "fixture-token" },
    "@/lib/mercado-pago": { mercadoPagoActiveMode: async () => "test", mercadoPagoRequest: async (_path, _token, init, key) => { assert.equal(init.method, "PUT"); providerKeys.push(key); return { ok: providerOkay }; } },
    "@/models/SubscriptionDB": {
      findOne: filter => query(() => String(filter.organizationId) === subscription.organizationId && (!filter._id || String(filter._id) === subscription._id) ? structuredClone(subscription) : null),
      updateOne: async (filter, update, options) => { assert.equal(options.session.fixture, true); assert.equal(filter.organizationId, scope.organizationId); Object.assign(subscription, update.$set); subscription.__v += update.$inc.__v; return { matchedCount: 1 }; },
    },
    "@/models/BillingLedgerDB": {
      findOne: filter => query(() => match(filter) ?? null),
      create: async (rows, options) => { assert.equal(options.session.fixture, true); if (failLedger) throw Error("synthetic ledger outage"); receipts.push(...structuredClone(rows)); },
    },
    "@/models/PlanDB": { findOne: filter => query(() => filter._id === planId ? { _id: planId, name: "Plano novo", priceCents: 3900, maxActiveEvents: 10, peoplePerEvent: 100 } : null) },
    "@/models/MercadoPagoSettingsDB": { findOne: () => query(() => ({ tokenEncrypted: "fixture" })) },
    "@/models/CheckoutChargeDB": { exists: async () => false },
    "@/lib/db-transaction": { withDbTransaction: async work => {
      const before = structuredClone({ subscription, receipts });
      try { return await work({ fixture: true }); }
      catch (error) { subscription = before.subscription; receipts = before.receipts; throw error; }
    } },
  };
  const { PATCH } = await loadRoute(dependencies);
  return {
    call(input = { action: "change_plan", planId, reason: "Trocar cobertura", nonce }, requestOrigin = origin) {
      return PATCH(new NextRequest(origin + "/api/organizador/assinatura", { method: "PATCH", headers: { origin: requestOrigin, "Content-Type": "application/json" }, body: JSON.stringify(input) }));
    },
    get subscription() { return subscription; }, get receipts() { return receipts; },
    get providerKeys() { return providerKeys; },
    actor(value) { actor = value; }, failLedger(value) { failLedger = value; }, providerOkay(value) { providerOkay = value; },
    ownerAllowed(value) { ownerAllowed = value; }, mfaAllowed(value) { mfaAllowed = value; },
  };
}

test("subscription commands replay the same nonce without another state write or ledger entry", async () => {
  const f = await fixture();
  const first = await f.call(); assert.equal(first.status, 200); const payload = await first.json();
  assert.equal(f.receipts.length, 1); assert.equal(f.subscription.__v, 1);
  assert.equal(f.subscription.pendingPlanId, planId);
  const replay = await f.call({ action: "change_plan", planId: planId.toUpperCase(), reason: "Trocar cobertura", nonce: nonce.toUpperCase() }); assert.equal(replay.status, 200); assert.deepEqual(await replay.json(), payload);
  assert.equal(f.receipts.length, 1); assert.equal(f.subscription.__v, 1);
  const conflict = await f.call({ action: "change_plan", planId, reason: "Dados diferentes", nonce });
  assert.equal(conflict.status, 409); assert.equal((await conflict.json()).code, "IDEMPOTENCY_CONFLICT");
  assert.equal(f.receipts.length, 1);
});

test("subscription state rolls back with the ledger and an identical retry can succeed", async () => {
  const f = await fixture(); f.failLedger(true);
  const denied = await f.call(); assert.equal(denied.status, 500); const body = await denied.json(); assert.equal(body.code, "OFFER_UNAVAILABLE"); assert.equal(body.message, "Não foi possível concluir a solicitação.");
  assert.equal(f.subscription.pendingPlanId, undefined); assert.equal(f.subscription.__v, 0); assert.equal(f.receipts.length, 0);
  f.failLedger(false); assert.equal((await f.call()).status, 200);
  assert.equal(f.receipts.length, 1); assert.equal(f.subscription.__v, 1);
});

test("subscription cancellation preserves the provider idempotency key and replays before another provider request", async () => {
  const f = await fixture(); f.subscription.providerSubscriptionId = "fixture-agreement";
  const input = { action: "cancel", reason: "Cancelar renovação", nonce };
  f.providerOkay(false); assert.equal((await f.call(input)).status, 502);
  assert.equal(f.receipts.length, 0); assert.equal(f.subscription.status, "active");
  f.providerOkay(true); const approved = await f.call(input); assert.equal(approved.status, 200);
  assert.equal(f.subscription.status, "cancellation_scheduled"); assert.equal(f.receipts.length, 1);
  const replay = await f.call(input); assert.equal(replay.status, 200); assert.equal(f.receipts.length, 1);
  assert.deepEqual(f.providerKeys, [nonce, nonce]);
  assert.deepEqual(await replay.json(), await approved.json());
});

test("subscription commands retain authentication, organization scope, origin and strict payload guards", async () => {
  const f = await fixture(); f.actor(null); assert.equal((await f.call()).status, 401);
  f.actor({ ...scope, organizationId: "507f1f77bcf86cd799439099" }); assert.equal((await f.call()).status, 409);
  f.actor(scope); f.ownerAllowed(false); assert.equal((await f.call()).status, 403);
  f.ownerAllowed(true); f.mfaAllowed(false); const unverified = await f.call(); assert.equal(unverified.status, 403); assert.equal((await unverified.json()).code, "MFA_REQUIRED");
  f.mfaAllowed(true);
  f.actor(scope); assert.equal((await f.call(undefined, "https://foreign.invalid")).status, 403);
  assert.equal((await f.call({ action: "cancel", reason: "Motivo", nonce, enabled: true })).status, 400);
  assert.equal(f.receipts.length, 0); assert.equal(f.subscription.__v, 0); assert.equal(f.providerKeys.length, 0);
});
