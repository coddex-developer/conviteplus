import { test } from "vitest";
import assert from "node:assert/strict";
import { createHash, createCipheriv, createHmac, randomBytes } from "node:crypto";
import nextServer from "next/server.js";
import { securityModuleLoader } from "./helpers/security-module-vitest.mjs";
import { contractTestDependencies } from "./helpers/api-contract.mjs";

const { NextRequest } = nextServer;
const origin = "https://app.example.invalid";
const revision = "507f1f77bcf86cd799439010";

async function durableOAuthFixture({ tested = false } = {}) {
  const rows = new Map(), reads = [], revisionsTested = [];
  let administrator = false;
  const entry = { clientId: "fixture-client", origin, encryptedSecret: "", revokedAt: null, ...(tested ? { testedAt: new Date() } : {}) };
  const loader = securityModuleLoader({
    "shared/http/contract.ts": contractTestDependencies(),
    "lib/mongodb.ts": async () => {},
    "lib/feature-flags.ts": { featureEnabled: async () => true },
    "lib/admin-auth.ts": { getAdminSession: async () => administrator ? { id: "administrator" } : null },
    "lib/guest-auth.ts": { getGuestSessionIdentity: async () => null },
    "lib/guest-email.ts": { sendGuestWelcomeEmail: async () => { throw Error("Unexpected email"); } },
    "lib/session.ts": { issueSession: async () => { throw Error("An OAuth configuration test must not issue a login session"); } },
    "lib/organizer-google.ts": { authenticateGoogleOrganizer: async () => { throw Error("Unexpected organizer login"); } },
    "models/AdminSettingsDB.ts": { findOne: () => ({ select: async () => ({ googleOAuthEnabled: true, googleOAuthRevisionId: revision }) }) },
    "models/OAuthRevisionDB.ts": {
      findOne: filter => ({ select: async () => filter._id === revision && filter.revokedAt === null && !entry.revokedAt ? entry : null }),
      updateOne: async (filter, update) => {
        assert.deepEqual(filter, { _id: revision, revokedAt: null });
        assert.ok(update.$set.testedAt instanceof Date);
        revisionsTested.push(filter._id);
        return { matchedCount: entry.revokedAt ? 0 : 1 };
      },
    },
    "models/GuestAccountDB.ts": {}, "models/UserDB.ts": {},
    "models/GoogleOAuthFlowDB.ts": {
      create: async row => { assert.equal(rows.has(row.stateHash), false); rows.set(row.stateHash, row); return row; },
      findOneAndDelete: filter => ({
        select() { return this; },
        lean: async () => {
          reads.push(filter);
          const row = rows.get(filter.stateHash);
          if (!row || row.expiresAt <= filter.expiresAt.$gt) return null;
          rows.delete(filter.stateHash);
          return row;
        },
      }),
    },
  });
  const settings = await loader("lib/admin-settings.ts");
  entry.encryptedSecret = settings.encryptAdminSecret("synthetic-client-secret");
  return {
    rows, reads, revisionsTested, settings,
    authorize: () => { administrator = true; },
    flow: await loader("lib/google-oauth-flow.ts"),
    start: await loader("app/api/guest/auth/google/route.ts"),
    callback: await loader("app/api/guest/auth/google/callback/route.ts"),
  };
}

async function withSettingsKey(run) {
  const original = process.env.SETTINGS_ENCRYPTION_KEY;
  try {
    process.env.SETTINGS_ENCRYPTION_KEY = "synthetic-oauth-independent-settings-key-32-bytes";
    await run();
  } finally {
    if (original === undefined) delete process.env.SETTINGS_ENCRYPTION_KEY;
    else process.env.SETTINGS_ENCRYPTION_KEY = original;
  }
}

test("durable OAuth flows encrypt PKCE, bind the revision and reject expired or previously consumed states", async () => {
  await withSettingsKey(async () => {
    const fixture = await durableOAuthFixture();
    const state = "S".repeat(43), verifier = "V".repeat(43);
    const input = { state, verifier, mode: "test", nextPath: "/convidado", revision, expiresInSeconds: 600 };
    const before = Date.now();
    await fixture.flow.createGoogleOAuthFlow(input);
    const [row] = fixture.rows.values();
    assert.match(row.stateHash, /^[a-f0-9]{64}$/);
    assert.notEqual(row.stateHash, state);
    assert.match(row.verifierEncrypted, /^v2\./);
    assert.notEqual(row.verifierEncrypted, verifier);
    assert.equal(fixture.settings.decryptAdminSecret(row.verifierEncrypted), verifier);
    assert.ok(row.expiresAt.getTime() >= before + 600000);
    assert.ok(row.expiresAt.getTime() <= Date.now() + 600000);
    assert.equal(await fixture.flow.consumeGoogleOAuthFlow("invalid"), null);
    assert.equal(fixture.reads.length, 0);
    assert.equal(await fixture.flow.consumeGoogleOAuthFlow("X".repeat(43)), null);
    assert.deepEqual(await fixture.flow.consumeGoogleOAuthFlow(state), { mode: "test", nextPath: "/convidado", verifier, linkSessionId: "", revision });
    assert.equal(await fixture.flow.consumeGoogleOAuthFlow(state), null);
    await fixture.flow.createGoogleOAuthFlow(input);
    [...fixture.rows.values()][0].expiresAt = new Date(Date.now() - 1);
    assert.equal(await fixture.flow.consumeGoogleOAuthFlow(state), null);
  });
});

test("OAuth configuration tests require an administrator and consume the server revision without a legacy proof cookie", async () => {
  await withSettingsKey(async () => {
    const fixture = await durableOAuthFixture();
    const request = () => new NextRequest(`${origin}/api/guest/auth/google?mode=test&revision=${revision}`);
    assert.equal((await fixture.start.GET(request())).headers.get("location"), `${origin}/admin/entrar`);
    assert.equal(fixture.rows.size, 0);
    fixture.authorize();
    const start = await fixture.start.GET(request());
    const authorization = new URL(start.headers.get("location"));
    assert.equal(authorization.origin, "https://accounts.google.com");
    assert.equal(authorization.searchParams.get("code_challenge_method"), "S256");
    const state = authorization.searchParams.get("state");
    assert.match(state, /^[A-Za-z0-9_-]{43}$/);
    assert.equal(start.cookies.get("conviteplus_google_oauth_state").value, state);
    assert.equal(start.cookies.get("conviteplus_google_oauth_state").httpOnly, true);
    assert.equal(start.cookies.has("conviteplus_google_oauth_test_proof"), false);
    const [row] = fixture.rows.values();
    assert.equal(row.mode, "test"); assert.equal(row.revision, revision);
    const verifier = fixture.settings.decryptAdminSecret(row.verifierEncrypted);
    assert.equal(authorization.searchParams.get("code_challenge"), createHash("sha256").update(verifier).digest("base64url"));
    const callbackRequest = () => new NextRequest(`${origin}/api/guest/auth/google/callback?code=synthetic&state=${state}`, {
      headers: { Cookie: `conviteplus_google_oauth_state=${state}; conviteplus_google_oauth_mode=login; conviteplus_google_oauth_revision=507f1f77bcf86cd799439099; conviteplus_google_oauth_verifier=${"X".repeat(43)}` },
    });
    const originalFetch = globalThis.fetch;
    let calls = 0;
    try {
      globalThis.fetch = async (url, options) => {
        calls++;
        if (url === "https://oauth2.googleapis.com/token") {
          assert.equal(options.body.get("code_verifier"), verifier);
          assert.equal(options.body.get("client_secret"), "synthetic-client-secret");
          return Response.json({ id_token: "synthetic-id-token" });
        }
        assert.equal(url, "https://oauth2.googleapis.com/tokeninfo?id_token=synthetic-id-token");
        return Response.json({ aud: "fixture-client", iss: "https://accounts.google.com", sub: "synthetic-google-sub", email: "fixture@example.invalid", email_verified: true, exp: Math.floor(Date.now() / 1000) + 300 });
      };
      const callback = await fixture.callback.GET(callbackRequest());
      assert.equal(callback.headers.get("location"), `${origin}/admin/configuracoes/oauth?teste=ok`);
      assert.deepEqual(fixture.revisionsTested, [revision]);
      assert.equal(fixture.rows.size, 0);
      assert.equal(callback.cookies.get("conviteplus_google_oauth_test_proof").maxAge, 0, "callbacks still clear historical proof cookies");
      assert.match((await fixture.callback.GET(callbackRequest())).headers.get("location"), /googleError=state$/);
      assert.equal(calls, 2, "a replay must never exchange the authorization code again");
      assert.deepEqual(fixture.revisionsTested, [revision]);
    } finally { globalThis.fetch = originalFetch; }
  });
});


test("legacy OAuth settings saved by the admin remain readable without Google environment credentials", async () => {
  const names = ["JWT_SECRET", "SETTINGS_ENCRYPTION_KEY", "GOOGLE_OAUTH_CLIENT_ID", "GOOGLE_OAUTH_CLIENT_SECRET", "PUBLIC_APP_URL"];
  const previous = Object.fromEntries(names.map(name => [name, process.env[name]]));
  try {
    process.env.JWT_SECRET = "synthetic-legacy-fixture-session-key-32-bytes";
    process.env.SETTINGS_ENCRYPTION_KEY = "synthetic-independent-legacy-test-key-32-bytes";
    delete process.env.GOOGLE_OAUTH_CLIENT_ID;
    delete process.env.GOOGLE_OAUTH_CLIENT_SECRET;
    process.env.PUBLIC_APP_URL = "https://different.example.invalid";
    const key = createHmac("sha256", process.env.JWT_SECRET).update("conviteplus:admin-settings-encryption:v1").digest();
    const iv = randomBytes(12);
    const cipher = createCipheriv("aes-256-gcm", key, iv);
    const ciphertext = Buffer.concat([cipher.update("synthetic-saved-client-secret", "utf8"), cipher.final()]);
    const stored = { googleOAuthEnabled: true, googleClientId: "saved-client.apps.googleusercontent.com", publicAppUrl: origin, googleClientSecretEncrypted: [iv, cipher.getAuthTag(), ciphertext].map(value => value.toString("base64url")).join(".") };
    let featureAvailable = true;
    const loader = securityModuleLoader({
      "lib/mongodb.ts": async () => {},
      "lib/feature-flags.ts": { featureEnabled: async () => featureAvailable },
      "models/AdminSettingsDB.ts": { findOne: () => ({ select: async () => stored }) },
      "models/OAuthRevisionDB.ts": { findOne: () => assert.fail("Legacy configuration must not require a revision") },
    });
    const settings = await loader("lib/admin-settings.ts");
    assert.deepEqual(await settings.getGoogleOAuthSettings(), { enabled: true, revision: "legacy", clientId: stored.googleClientId, clientSecret: "synthetic-saved-client-secret", publicAppUrl: origin });
    featureAvailable = false;
    assert.equal((await settings.getGoogleOAuthSettings()).enabled, false);
    featureAvailable = true;
    stored.googleOAuthEnabled = false;
    assert.equal((await settings.getGoogleOAuthSettings()).enabled, false);
  } finally {
    for (const name of names) {
      if (previous[name] === undefined) delete process.env[name];
      else process.env[name] = previous[name];
    }
  }
});

test("guest and organizer OAuth starts request explicit account selection with fresh state", async () => {
  const previous = process.env.VERCEL_ENV;
  try {
    process.env.VERCEL_ENV = "production";
    await withSettingsKey(async () => {
      const fixture = await durableOAuthFixture({ tested: true });
      const states = new Set();
      for (const [mode, next] of [
        ["organizer", "/organizador/assinatura/ofertas?tipo=mensal&plano=507f1f77bcf86cd799439010"],
        ["login", "/convidado"],
      ]) {
        const start = await fixture.start.GET(new NextRequest(
          origin + "/api/guest/auth/google?" + new URLSearchParams({ mode, next }),
        ));
        assert.equal(start.status, 307);
        const authorization = new URL(start.headers.get("location"));
        assert.equal(authorization.origin, "https://accounts.google.com");
        assert.equal(authorization.searchParams.get("prompt"), "select_account");
        assert.equal(authorization.searchParams.get("redirect_uri"), origin + "/api/guest/auth/google/callback");
        assert.equal(authorization.searchParams.get("code_challenge_method"), "S256");
        const state = authorization.searchParams.get("state");
        assert.match(state, /^[A-Za-z0-9_-]{43}$/);
        assert.equal(states.has(state), false);
        states.add(state);
        assert.equal(start.cookies.get("conviteplus_google_oauth_state").value, state);
        const row = fixture.rows.get(createHash("sha256").update(state).digest("hex"));
        assert.equal(row.mode, mode);
        assert.equal(row.nextPath, next);
      }
    });
  } finally {
    if (previous === undefined) delete process.env.VERCEL_ENV;
    else process.env.VERCEL_ENV = previous;
  }
});
