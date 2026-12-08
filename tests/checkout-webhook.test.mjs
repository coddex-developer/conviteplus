import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { test, vi, afterEach } from "vitest";
import nextServer from "next/server.js";
import * as paymentUtils from "@/lib/mercado-pago";
import { contractTestDependencies } from "./helpers/api-contract.mjs";
import { memoryWebhookReplay } from "./helpers/security-protocols-vitest.mjs";

const mocks=["@/shared/http/contract","@/lib/webhook-replay","next/server","@/lib/db-transaction","@/lib/billing","@/lib/mongodb","@/lib/admin-settings","@/lib/mercado-pago","@/lib/mercado-pago-reconciliation","@/lib/mercado-pago-webhook-log","@/models/CheckoutOrderDB","@/models/CheckoutChargeDB","@/models/SubscriptionDB","@/models/BillingLedgerDB","@/models/EventPublicationDB","@/models/EventDB","@/models/MercadoPagoSettingsDB"];
function resetMocks(){
  for(const name of mocks)vi.doUnmock(name);
  vi.resetModules();
}
function mockDependencies(dependencies){
  for(const [name,dependency] of Object.entries(dependencies)){
    vi.doMock(name,()=>name.startsWith("@/models/")||name==="@/lib/mongodb"?{default:dependency}:dependency);
  }
}
afterEach(resetMocks);

const secret = "synthetic-webhook-secret-ci-only";
const id = "12345";
const checkoutId = "650000000000000000000004";
const requestId = "synthetic-request";
const timestamp = String(Math.floor(Date.now() / 1000));
const body = { type: "payment", data: { id } };
const signature = "ts=" + timestamp + ",v1=" + createHmac("sha256", secret)
  .update("id:" + id + ";request-id:" + requestId + ";ts:" + timestamp + ";").digest("hex");
const payment = {
  id, collector_id: "42", external_reference: checkoutId, live_mode: false,
  currency_id: "BRL", transaction_amount: 10, status: "approved",
  date_last_updated: "2026-12-08T12:00:00Z", date_approved: "2026-12-08T11:59:00Z",
};
const context = mode => ({ params: Promise.resolve({ mode }) });
function request(payload = body, sig = signature, queryId = id) {
  return new nextServer.NextRequest("https://example.test/api/mercado-pago/webhook/test?" + new URLSearchParams({ "data.id": queryId }), {
    method: "POST",
    headers: { "x-signature": sig, "x-request-id": requestId, "content-type": "application/json" },
    body: JSON.stringify(payload),
  });
}

async function harness({ provider = payment, known = true, settings = true, lookupOk = true } = {}) {
  const calls = { lookup: [], reconcile: [], chargeFilters: [], orderFilters: [], logs: [], finished: [] };
  const unexpected = () => { throw Error("Unexpected dependency invocation"); };
  resetMocks();
  assert.equal(paymentUtils.validMercadoPagoSignature(secret, id, requestId, signature), true, "synthetic signed request must satisfy the real verifier");
  mockDependencies({
    "@/shared/http/contract": contractTestDependencies(),
    "@/lib/webhook-replay": await memoryWebhookReplay(),
    "@/lib/db-transaction": { withDbTransaction: unexpected },
    "@/lib/billing": { lockOrganizationBilling: unexpected, activateEventPublication: unexpected },
    "@/models/CheckoutOrderDB": {}, "@/models/CheckoutChargeDB": {},
    "@/models/SubscriptionDB": {}, "@/models/BillingLedgerDB": {},
    "@/models/EventPublicationDB": {}, "@/models/EventDB": {},
  });
  const schemas=await import("@/lib/mercado-pago-reconciliation");
  const query = value => ({ select() { return this; }, lean: async () => value });
  mockDependencies({
    "next/server": { ...nextServer, after: unexpected },
    "@/lib/mongodb": async () => {},
    "@/lib/admin-settings": { decryptAdminSecret: value => value ?? null },
    "@/lib/mercado-pago": {
      ...paymentUtils,
      mercadoPagoRequest: async (path, token) => {
        calls.lookup.push({ path, token });
        return { ok: lookupOk, json: async () => provider };
      },
    },
    "@/lib/mercado-pago-reconciliation": {
      ...schemas, reconcileCheckoutPayment: async (...args) => calls.reconcile.push(args),
    },
    "@/lib/mercado-pago-webhook-log": {
      startWebhookEvent: async entry => { calls.logs.push(entry); return "synthetic-log"; },
      finishWebhookEvent: async (...args) => calls.finished.push(args),
    },
    "@/models/MercadoPagoSettingsDB": {
      findOne: filter => query(settings ? {
        mode: filter.mode, collectorId: "42", testSeller: false,
        tokenEncrypted: "synthetic-token", webhookSecretEncrypted: secret,
        firstSignedWebhookAt: new Date("2026-12-01"),
      } : null),
    },
    "@/models/CheckoutChargeDB": {
      findOne: filter => { calls.chargeFilters.push(filter); return query(known ? { checkoutId } : null); },
    },
    "@/models/CheckoutOrderDB": {
      exists: async filter => { calls.orderFilters.push(filter); return { _id: checkoutId }; },
    },
    "@/models/SubscriptionDB": {},
  });
  const route=await import("@/app/api/mercado-pago/webhook/[mode]/route");
  return { route, calls };
}

test("checkout webhook denies invalid signatures before provider lookup or reconciliation", async () => {
  const { route, calls } = await harness();
  for (const invalid of ["", signature + ",v1=" + "0".repeat(64), signature.replace(/.$/, signature.endsWith("0") ? "1" : "0")]) {
    assert.equal((await route.POST(request(body, invalid), context("test"))).status, 401);
  }
  assert.deepEqual(calls.lookup, []);
  assert.deepEqual(calls.reconcile, []);
  assert.deepEqual(calls.logs, []);
});

test("signed webhook rejects malformed and mismatched resource identifiers", async () => {
  const { route, calls } = await harness();
  assert.equal((await route.POST(request({ data: { id } }), context("test"))).status, 400);
  assert.equal((await route.POST(request({ type: "payment", data: { id: "999" } }), context("test"))).status, 400);
  assert.equal((await route.POST(request({ type: "unrelated", data: { id } }), context("test"))).status, 204);
  assert.deepEqual(calls.lookup, []);
  assert.deepEqual(calls.reconcile, []);
});

test("checkout webhook rejects provider ID, collector and environment mismatches", async () => {
  for (const provider of [{ ...payment, id: "999" }, { ...payment, collector_id: "99" }, { ...payment, live_mode: true }]) {
    const { route, calls } = await harness({ provider });
    assert.equal((await route.POST(request(), context("test"))).status, 204);
    assert.equal(calls.lookup.length, 1);
    assert.deepEqual(calls.reconcile, []);
    assert.deepEqual(calls.chargeFilters, []);
  }
  const { route, calls } = await harness();
  assert.equal((await route.POST(request(), context("production"))).status, 204);
  assert.deepEqual(calls.reconcile, []);
});

test("checkout webhook uses verified provider data and mode-scoped charge lookup, not posted payment fields", async () => {
  const { route, calls } = await harness();
  const result = await route.POST(request({ ...body, status: "refunded", transaction_amount: 999 }), context("test"));
  assert.equal(result.status, 200);
  assert.deepEqual(calls.lookup, [{ path: "/v1/payments/" + id, token: "synthetic-token" }]);
  assert.deepEqual(calls.chargeFilters, [{ mode: "test", providerPaymentId: id }]);
  assert.equal(calls.reconcile.length, 1);
  assert.equal(calls.reconcile[0][0], checkoutId);
  assert.equal(calls.reconcile[0][1].status, "approved");
  assert.equal(calls.reconcile[0][1].transaction_amount, 10);
  assert.deepEqual(calls.finished, [["synthetic-log", "processed"]]);
});

test("unknown payment resolves only a package order in the same environment", async () => {
  const { route, calls } = await harness({ known: false });
  assert.equal((await route.POST(request(), context("test"))).status, 200);
  assert.deepEqual(calls.orderFilters, [{ _id: checkoutId, kind: "package", mode: "test" }]);
  assert.equal(calls.reconcile.length, 1);
  const invalid = await harness({ known: false, provider: { ...payment, external_reference: "not-an-order" } });
  assert.equal((await invalid.route.POST(request(), context("test"))).status, 200);
  assert.deepEqual(invalid.calls.reconcile, []);
});

test("checkout webhook probes and missing configuration cannot award benefits", async () => {
  const { route, calls } = await harness({ settings: false });
  const probe = new nextServer.NextRequest("https://example.test/api/mercado-pago/webhook/test", { method: "POST", headers: { "content-type": "application/json" }, body: "{}" });
  assert.equal((await route.POST(probe, context("test"))).status, 204);
  assert.equal((await route.POST(request(), context("test"))).status, 204);
  assert.equal((await route.POST(request(), context("production"))).status, 503);
  assert.equal((await route.POST(request(), context("unknown"))).status, 404);
  assert.deepEqual(calls.lookup, []);
  assert.deepEqual(calls.reconcile, []);
});

test("provider unavailability does not reconcile and leaves a failure for retry", async () => {
  const { route, calls } = await harness({ lookupOk: false });
  assert.equal((await route.POST(request(), context("test"))).status, 503);
  assert.deepEqual(calls.reconcile, []);
  assert.equal(calls.finished[0][1], "failed");
});
