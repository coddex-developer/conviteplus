import { test } from "vitest";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import { createHash } from "node:crypto";
import nextServer from "next/server.js";
import { importSecurityModule } from "./helpers/security-module-vitest.mjs";
import { contractTestDependencies } from "./helpers/api-contract.mjs";

const { NextRequest, NextResponse } = nextServer;
const origin = "https://conviteplus.example.invalid";
const actor = { userId: new mongoose.Types.ObjectId(), organizationId: new mongoose.Types.ObjectId() };
const id = String(new mongoose.Types.ObjectId());
const entries = [
  { module: "app/api/ticket-marketplace/orders/[id]/refund/route.ts", path: `/api/ticket-marketplace/orders/${id}/refund`, method: "POST", body: { action: "approve", confirmed: true } },
  { module: "app/api/organizador/eventos/[id]/ticket-cancellation/route.ts", path: `/api/organizador/eventos/${id}/ticket-cancellation`, method: "POST", body: { action: "cancel", confirmation: "CANCELAR EVENTO", reason: "Cancellation fixture reason", autoRefund: true } },
  { module: "app/api/organizador/eventos/[id]/ticket-cancellation/route.ts", path: `/api/organizador/eventos/${id}/ticket-cancellation`, method: "POST", body: { action: "process", confirmed: true } },
  { module: "app/api/organizador/ticket-marketplace/route.ts", path: "/api/organizador/ticket-marketplace", method: "POST" },
  { module: "app/api/organizador/assinatura/route.ts", path: "/api/organizador/assinatura", method: "PATCH", body: { action: "cancel", reason: "Cancellation fixture reason", nonce: "10000000-0000-4000-8000-000000000001" } },
  { module: "app/api/organizador/assinatura/route.ts", path: "/api/organizador/assinatura", method: "PATCH", body: { action: "change_plan", planId: id, reason: "Plan fixture reason", nonce: "10000000-0000-4000-8000-000000000001" } },
  { module: "app/api/organizador/checkout/[orderId]/cancelar/route.ts", path: `/api/organizador/checkout/${id}/cancelar`, method: "POST" },
];
async function fixture(entry, options = {}) {
  const calls = { proof: 0, effects: 0, requested: 0, exchanges: 0 };
  const effect = async () => { calls.effects++; return "confirmed"; };
  const proof = { sessionId: String(new mongoose.Types.ObjectId()), subjectId: String(actor.userId), organizationId: String(actor.organizationId), factorVersion: "f".repeat(64), verifiedAt: new Date(), verifiedUntil: new Date(Date.now() + 900000) };
  const route = await importSecurityModule(entry.module, {
    "shared/http/contract.ts": contractTestDependencies(),
    "lib/mongodb.ts": async () => {},
    "lib/organizer-auth.ts": { getOrganizerScope: async () => actor, organizerAuthorizationError: () => NextResponse.json({}, { status: 401 }) },
    "features/accounts/server/organizer-event-authorization.ts": { authorizeOrganizerEventRoute: async () => ({ subject: String(actor.userId) }) },
    "lib/organizer-financial-mfa.ts": { requireOrganizerFinancialMfa: async (_, scope) => { calls.proof++; assert.deepEqual(scope, actor); return options.fresh ? proof : NextResponse.json({ code: "MFA_REQUIRED", message: "Confirm the authenticator" }, { status: 403 }); } },
    "lib/ticketing/marketplace.ts": {
      marketplaceSettings: async () => ({ mode: "test", origin }), isSellerOwner: async () => options.owner !== false,
      beginSellerOAuth: effect, completeSellerOAuth: async () => { calls.exchanges++; return true; },
    },
    "lib/ticketing/settings.ts": { ticketValue: async () => "true" },
    "lib/ticketing/financial-rate.ts": { allowFinancialAction: async () => true },
    "lib/ticketing/event-cancellation.ts": { cancelTicketEvent: effect, processCancelledEventRefund: effect },
    "lib/ticketing/refunds.ts": { approveRefund: effect, requestRefund: async (_, accountId) => { assert.equal(accountId, "current-guest"); calls.requested++; return true; } },
    "lib/guest-auth.ts": { getGuestSessionIdentity: async () => ({ accountId: "current-guest" }) },
    "lib/mercado-pago.ts": { mercadoPagoRequest: effect, mercadoPagoActiveMode: async () => "test" },
    "lib/mercado-pago-checkout.ts": { getMercadoPagoCheckout: effect },
    "models/SubscriptionDB.ts": { findOne() { calls.effects++; throw Error("MFA must be checked before subscription work"); } },
    "models/CheckoutOrderDB.ts": { findOne() { calls.effects++; throw Error("MFA must be checked before checkout work"); } },
  });
  const send = body => route[entry.method](new NextRequest(origin + entry.path, { method: entry.method,
    headers: { Origin: origin, ...(body ? { "Content-Type": "application/json" } : {}) }, ...(body ? { body: JSON.stringify(body) } : {}) }), { params: Promise.resolve({ id, orderId: id }) });
  return { route, calls, send };
}

for (const entry of entries) {
  test(`${entry.method} ${entry.path} ${entry.body?.action ?? ""} rejects missing financial MFA before any domain/provider effect`, async () => {
    const { send, calls } = await fixture(entry);
    const response = await send(entry.body);
    assert.equal(response.status, 403); assert.equal((await response.json()).code, "MFA_REQUIRED");
    assert.equal(calls.proof, 1); assert.equal(calls.effects, 0); assert.equal(calls.exchanges, 0);
  });
}

test("guest refund requests retain guest ownership and never use organizer step-up", async () => {
  const { send, calls } = await fixture(entries[0]);
  const response = await send({ action: "request", reason: "Own guest refund request" });
  assert.equal(response.status, 200); assert.equal((await response.json()).code, "REQUESTED");
  assert.equal(calls.requested, 1); assert.equal(calls.proof, 0); assert.equal(calls.effects, 0);
});

test("owner refund approval reaches its financial service only after a fresh proof", async () => {
  const { send, calls } = await fixture(entries[0], { fresh: true });
  const response = await send(entries[0].body);
  assert.equal(response.status, 200); assert.equal((await response.json()).code, "CONFIRMED");
  assert.equal(calls.proof, 1); assert.equal(calls.effects, 1);
});

test("a fresh authenticator does not grant a manager owner-only subscription or checkout authority", async () => {
  for (const entry of [entries[4], entries[6]]) {
    const { send, calls } = await fixture(entry, { fresh: true, owner: false });
    const response = await send(entry.body);
    assert.equal(response.status, 403); assert.equal((await response.json()).code, "FORBIDDEN");
    assert.equal(calls.proof, 0); assert.equal(calls.effects, 0);
  }
});

test("seller OAuth callback with an expired financial proof never exchanges its authorization code", async () => {
  const { route, calls } = await fixture({ module: "app/api/organizador/ticket-marketplace/callback/route.ts" });
  const response = await route.GET(new NextRequest(origin + "/api/organizador/ticket-marketplace/callback?code=synthetic&state=" + "s".repeat(43)));
  assert.equal(response.status, 307); assert.equal(new URL(response.headers.get("location")).searchParams.get("status"), "erro");
  assert.equal(calls.proof, 1); assert.equal(calls.exchanges, 0);
});

test("seller OAuth state stays bound to the exact initiating session and factor version while retaining PKCE", async () => {
  const keys = ["SETTINGS_ENCRYPTION_KEY", "TICKETING_ISOLATED_TEST_DATABASE", "VERCEL_ENV"];
  const previous = Object.fromEntries(keys.map(key => [key, process.env[key]])), originalFetch = globalThis.fetch;
  Object.assign(process.env, { SETTINGS_ENCRYPTION_KEY: "isolated-settings-fixture-".repeat(3), TICKETING_ISOLATED_TEST_DATABASE: "true", VERCEL_ENV: "development" });
  try {
    const state = "s".repeat(43), now = new Date();
    const proof = { subjectId: String(actor.userId), organizationId: String(actor.organizationId), sessionId: String(new mongoose.Types.ObjectId()), factorVersion: "f".repeat(64), verifiedAt: now, verifiedUntil: new Date(now.getTime() + 900000) };
    let pending = { stateHash: createHash("sha256").update(state).digest("base64url"), ...actor, sessionId: proof.sessionId, financialMfaVersion: proof.factorVersion, mode: "test", verifierEncrypted: "fixture-encrypted-verifier", expiresAt: new Date(Date.now() + 600000) };
    let consumed = 0, exchanges = 0;
    const settings = { TICKETING_EXPERIMENTAL: "true", TICKETING_MARKETPLACE_TEST_ENABLED: "true", TICKETING_MP_CLIENT_ID: "synthetic-client", TICKETING_MP_CLIENT_SECRET: "synthetic-client-value", TICKETING_MP_WEBHOOK_SECRET: "synthetic-webhook-value", TICKETING_MP_FEE_BPS: "0", TICKETING_MP_ORIGIN: origin };
    globalThis.fetch = async (url, init) => {
      assert.equal(url, "https://api.mercadopago.com/oauth/token");
      const body = JSON.parse(init.body); assert.equal(body.code_verifier, "v".repeat(64)); assert.equal(body.grant_type, "authorization_code");
      assert.equal(init.redirect, "error"); exchanges++;
      return new Response("{}", { status: 400 });
    };
    const marketplace = await importSecurityModule("lib/ticketing/marketplace.ts", {
      "lib/ticketing/settings.ts": { ticketValue: async name => settings[name] },
      "lib/admin-settings.ts": { decryptAdminSecret: value => { assert.equal(value, "fixture-encrypted-verifier"); return "v".repeat(64); } },
      "models/OrganizationMemberDB.ts": { exists: async () => true },
      "models/TicketSellerOAuthDB.ts": { findOneAndDelete: query => ({ select: async () => {
        if (!pending || Object.keys(query).some(key => key === "expiresAt" ? pending.expiresAt <= query.expiresAt.$gt : String(pending[key]) !== String(query[key]))) return null;
        const found = pending; pending = null; consumed++; return found;
      } }) },
    });
    assert.equal(await marketplace.completeSellerOAuth(actor, "synthetic-code", state, { ...proof, sessionId: String(new mongoose.Types.ObjectId()) }), false);
    assert.equal(await marketplace.completeSellerOAuth(actor, "synthetic-code", state, { ...proof, factorVersion: "e".repeat(64) }), false);
    assert.equal(consumed, 0); assert.equal(exchanges, 0, "another authenticated browser cannot consume or exchange the stolen state");
    assert.equal(await marketplace.completeSellerOAuth(actor, "synthetic-code", state, proof), false, "provider refusal is preserved");
    assert.equal(consumed, 1); assert.equal(exchanges, 1);
    assert.equal(await marketplace.completeSellerOAuth(actor, "synthetic-code", state, proof), false);
    assert.equal(exchanges, 1, "consumed state is never reused for another token exchange");
  } finally {
    globalThis.fetch = originalFetch;
    for (const [key, value] of Object.entries(previous)) { if (value === undefined) delete process.env[key]; else process.env[key] = value; }
  }
});
