import { test } from "vitest";
import assert from "node:assert/strict";
import nextServer from "next/server.js";
import { securityModuleLoader } from "./helpers/security-module-vitest.mjs";
import { contractTestDependencies } from "./helpers/api-contract.mjs";
const { NextRequest } = nextServer;
const load = securityModuleLoader();
const totp = await load("lib/admin-totp.ts");
const seed = "GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ";

test("TOTP agrees with all RFC 6238 SHA-1 test vectors including dates beyond 2038", () => {
  assert.equal(totp.encodeBase32(Buffer.from("12345678901234567890")), seed);
  for (const [seconds, code] of [[59,"94287082"],[1111111109,"07081804"],[1111111111,"14050471"],[1234567890,"89005924"],[2000000000,"69279037"],[20000000000,"65353130"]]) {
    assert.equal(totp.totpAtStep(seed, Math.floor(seconds / 30), 8), code);
  }
});

test("TOTP accepts only six digits and one adjacent time step; recovery codes are random and account-bound", () => {
  const now = 1_800_000_000_000, step = Math.floor(now / 30000);
  for (const delta of [-1,0,1]) assert.equal(totp.verifiedTotpStep(seed, totp.totpAtStep(seed, step + delta), now), step + delta);
  for (const delta of [-2,2,100]) assert.equal(totp.verifiedTotpStep(seed, totp.totpAtStep(seed, step + delta), now), null);
  for (const code of ["", "12345", "1234567", " 123456", "abcdef"]) assert.equal(totp.verifiedTotpStep(seed, code, now), null);
  const a = totp.newTotpEnrollment("actor-a", "admin@example.invalid"), b = totp.newTotpEnrollment("actor-a", "admin@example.invalid");
  assert.match(a.secret, /^[A-Z2-7]{32}$/); assert.notEqual(a.secret, b.secret);
  assert.equal(a.recoveryCodes.length, 10); assert.equal(new Set(a.recoveryCodes).size, 10);
  for (const code of a.recoveryCodes) {
    assert.match(code, /^[a-f0-9]{8}(-[a-f0-9]{8}){3}$/);
    assert.ok(a.recoveryHashes.includes(totp.recoveryCodeHash("actor-a", code)));
    assert.equal(totp.recoveryCodeHash("actor-a", code), totp.recoveryCodeHash("actor-a", code.toUpperCase()));
    assert.notEqual(totp.recoveryCodeHash("actor-a", code), totp.recoveryCodeHash("actor-b", code));
  }
  assert.equal(totp.recoveryCodeHash("actor-a", "123456"), null);
});

test("administrative credential version changes with credentials and requires an independent encryption key", async () => {
  const keys = ["ADMIN_USERNAME", "ADMIN_PASSWORD", "JWT_SECRET", "SETTINGS_ENCRYPTION_KEY"];
  const original = Object.fromEntries(keys.map(key => [key, process.env[key]]));
  const auth = await load("lib/admin-credentials.ts");
  try {
    Object.assign(process.env, { ADMIN_USERNAME: "synthetic", ADMIN_PASSWORD: "synthetic-password", JWT_SECRET: "synthetic-jwt-secret-at-least-32-bytes", SETTINGS_ENCRYPTION_KEY: "synthetic-settings-key-at-least-32-bytes" });
    const first = auth.adminCredentialVersion(); assert.match(first, /^[a-f0-9]{64}$/);
    process.env.ADMIN_PASSWORD += "changed"; assert.notEqual(auth.adminCredentialVersion(), first);
    process.env.SETTINGS_ENCRYPTION_KEY = process.env.JWT_SECRET; assert.throws(() => auth.adminCredentialVersion(), auth.AdminAuthConfigurationError);
    delete process.env.SETTINGS_ENCRYPTION_KEY; assert.throws(() => auth.adminCredentialVersion(), auth.AdminAuthConfigurationError);
  } finally { for (const [key,value] of Object.entries(original)) { if (value === undefined) delete process.env[key]; else process.env[key] = value; } }
});

async function oauthFixture(flow) {
  let consumed = 0;
  const loader = securityModuleLoader({
    "shared/http/contract.ts": contractTestDependencies(),
    "lib/mongodb.ts": async () => {},
    "lib/admin-settings.ts": { getGoogleOAuthSettings: async () => ({ enabled: false }) },
    "lib/google-oauth-flow.ts": { consumeGoogleOAuthFlow: async () => { consumed++; const found = flow; flow = null; return found; } },
    "lib/guest-auth.ts": { getGuestSessionIdentity: async () => null },
    "lib/guest-email.ts": { sendGuestWelcomeEmail: async () => { throw Error("unexpected email"); } },
    "lib/session.ts": { issueSession: async () => { throw Error("unexpected session"); } },
    "lib/organizer-google.ts": { authenticateGoogleOrganizer: async () => { throw Error("unexpected organizer"); } },
  });
  return { route: await loader("app/api/guest/auth/google/callback/route.ts"), count: () => consumed };
}
function oauthRequest(state, browserState) {
  return new NextRequest("https://app.example.invalid/api/guest/auth/google/callback?code=synthetic&state=" + state,
    { headers: browserState ? { Cookie: "conviteplus_google_oauth_state=" + browserState + "; conviteplus_google_oauth_verifier=" + "V".repeat(43) } : {} });
}

test("OAuth callback rejects state without its browser cookie before consuming the flow", async () => {
  const state = "S".repeat(43);
  const fixture = await oauthFixture({ mode: "login", verifier: "V".repeat(43), revision: "revision" });
  for (const cookie of [undefined, "X".repeat(43), "short"]) {
    const response = await fixture.route.GET(oauthRequest(state, cookie));
    assert.match(response.headers.get("location"), /googleError=state$/);
  }
  assert.equal(fixture.count(), 0, "a stolen state must not consume another browser's flow");
});

test("OAuth callback requires durable flow and never reuses cookie-only verifier or a consumed state", async () => {
  const state = "S".repeat(43);
  const fixture = await oauthFixture({ mode: "login", verifier: "V".repeat(43), revision: "revision" });
  assert.match((await fixture.route.GET(oauthRequest(state, state))).headers.get("location"), /googleError=unavailable$/);
  assert.match((await fixture.route.GET(oauthRequest(state, state))).headers.get("location"), /googleError=state$/);
  assert.equal(fixture.count(), 2);
});

 test("admin password failures use a bounded progressive delay", async () => {
  const { adminLoginBackoffSeconds } = await load("lib/admin-login-throttle.ts");
  assert.deepEqual([1,2,3,4,5,6,7,8,1000].map(adminLoginBackoffSeconds), [0,0,30,60,120,240,480,900,900]);
 });

test("Google guest auto-linking requires Gmail/Workspace authority; existing sub links remain valid", async () => {
  const originalFetch = globalThis.fetch;
  try {
    for (const entry of [
      { email: "external@example.invalid", hd: undefined, linked: false, expected: 401 },
      { email: "external@example.invalid", hd: "other.invalid", linked: false, expected: 401 },
      { email: "person@gmail.com", hd: undefined, linked: false, expected: 200 },
      { email: "person@example.invalid", hd: "example.invalid", linked: false, expected: 200 },
      { email: "external@example.invalid", hd: undefined, linked: true, expected: 200 },
    ]) {
      let saved = 0, issued = 0, emailLookups = 0;
      const identity = { aud: "fixture-client", iss: "https://accounts.google.com", sub: "fixture-google-sub", email: entry.email, email_verified: true, exp: String(Math.floor(Date.now()/1000)+300), ...(entry.hd ? { hd: entry.hd } : {}) };
      globalThis.fetch = async () => Response.json(identity);
      const account = { _id: "507f1f77bcf86cd799439010", active: true, name: "Existing account", email: entry.email, emailVerified: true,
        ...(entry.linked ? { googleSub: identity.sub } : {}), save: async () => { saved++; } };
      const loader = securityModuleLoader({
        "shared/http/contract.ts": contractTestDependencies(), "lib/mongodb.ts": async () => {},
        "lib/admin-settings.ts": { getGoogleOAuthSettings: async () => ({ enabled: true, clientId: "fixture-client", publicAppUrl: "https://app.example.invalid" }) },
        "lib/guest-email.ts": { sendGuestWelcomeEmail: async () => { throw Error("No welcome for an existing account"); } },
        "lib/session.ts": { issueSession: async (_response, role, id) => { assert.equal(role, "guest"); assert.equal(id, account._id); issued++; } },
        "models/GuestAccountDB.ts": { findOne: filter => ({ select: async () => {
          if (filter.googleSub) return entry.linked ? account : null;
          emailLookups++; assert.equal(filter.emailVerified, true); return account;
        } }) },
      });
      const { POST } = await loader("app/api/guest/auth/google/one-tap/route.ts");
      const response = await POST(new NextRequest("https://app.example.invalid/api/guest/auth/google/one-tap", {
        method: "POST", headers: { Origin: "https://app.example.invalid", "Content-Type": "application/json" }, body: JSON.stringify({ credential: "synthetic-credential-token" }),
      }));
      assert.equal(response.status, entry.expected);
      if (entry.expected === 401) { assert.equal((await response.json()).code, "EMAIL_VERIFICATION_REQUIRED"); assert.equal(saved, 0); assert.equal(issued, 0); assert.equal(emailLookups, 0); }
      else { assert.equal(issued, 1); assert.equal(account.googleSub, identity.sub); }
    }
  } finally { globalThis.fetch = originalFetch; }
});

test("OAuth callback also blocks external-mailbox takeover without creating or linking an account", async () => {
  const originalFetch = globalThis.fetch;
  let reads = 0;
  const state = "S".repeat(43);
  try {
    globalThis.fetch = async url => url === "https://oauth2.googleapis.com/token"
      ? Response.json({ id_token: "synthetic-id-token" })
      : Response.json({ aud: "fixture-client", iss: "https://accounts.google.com", sub: "unlinked-google-sub", email: "external@example.invalid", email_verified: true, exp: String(Math.floor(Date.now()/1000)+300) });
    const loader = securityModuleLoader({
      "shared/http/contract.ts": contractTestDependencies(), "lib/mongodb.ts": async () => {},
      "lib/admin-settings.ts": { getGoogleOAuthSettings: async () => ({ enabled: true, clientId: "fixture-client", clientSecret: "synthetic", publicAppUrl: "https://app.example.invalid" }) },
      "lib/google-oauth-flow.ts": { consumeGoogleOAuthFlow: async () => ({ mode: "login", verifier: "V".repeat(43), revision: "fixture" }) },
      "lib/guest-email.ts": { sendGuestWelcomeEmail: async () => { throw Error("Unexpected email"); } },
      "lib/guest-auth.ts": {}, "lib/organizer-google.ts": {},
      "lib/session.ts": { issueSession: async () => { throw Error("Unexpected session"); } },
      "models/GuestAccountDB.ts": { findOne: filter => { reads++; assert.equal(filter.googleSub, "unlinked-google-sub"); return { select: async () => null }; } },
    });
    const response = await (await loader("app/api/guest/auth/google/callback/route.ts")).GET(oauthRequest(state, state));
    assert.match(response.headers.get("location"), /googleError=verify_email$/); assert.equal(reads, 1);
  } finally { globalThis.fetch = originalFetch; }
});

test("a checkout return session does not count as fresh authentication for privacy operations", async () => {
  const orderId = "507f1f77bcf86cd799439013", userId = "507f1f77bcf86cd799439010", organizationId = "507f1f77bcf86cd799439011";
  let restored = 0;
  const loader = securityModuleLoader({
    "shared/http/contract.ts": contractTestDependencies(),
    "lib/organizer-auth.ts": { getOrganizerScope: async () => null },
    "lib/mercado-pago-payment-sync.ts": { syncMercadoPagoPayment: async () => {} },
    "lib/session.ts": { issueSession: async (_response, role, subject, organization, security) => {
      assert.equal(role, "organizer"); assert.equal(subject, userId); assert.equal(organization, organizationId);
      assert.equal(security.authenticatedAt.getTime(), 0); restored++;
    } },
    "models/CheckoutOrderDB.ts": { findOneAndUpdate: filter => {
      assert.equal(filter._id, orderId); assert.match(filter.checkoutReturnTokenHash, /^[a-f0-9]{64}$/); assert.equal(filter.checkoutReturnTokenUsedAt, null);
      return { select: () => ({ lean: async () => ({ _id: orderId, buyerId: userId, organizationId }) }) };
    } },
    "models/UserDB.ts": { exists: async () => true }, "models/OrganizationDB.ts": { exists: async () => true }, "models/OrganizationMemberDB.ts": { exists: async () => true },
  });
  const response = await (await loader("app/api/organizador/checkout/[orderId]/retorno/route.ts")).GET(new NextRequest("https://app.example.invalid/api/organizador/checkout/" + orderId + "/retorno?return_token=" + "R".repeat(43)), { params: Promise.resolve({ orderId }) });
  assert.equal(response.status, 307); assert.equal(restored, 1);
  assert.equal(new URL(response.headers.get("location")).pathname, "/organizador/checkout/" + orderId);
});
