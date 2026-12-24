import { test } from "vitest";
import assert from "node:assert/strict";
import nextServer from "next/server.js";
import { Types } from "mongoose";
import { contractTestDependencies } from "./helpers/api-contract.mjs";
import { importSecurityModule } from "./helpers/security-module-vitest.mjs";

const id = () => new Types.ObjectId();
const email = "pessoa@example.org";
const origin = "https://conviteplus.example.invalid";
function query(value) {
  return { select() { return this; }, sort() { return this; }, lean: async () => value, session: async () => value };
}

async function setup(options = {}) {
  const guest = { _id: id(), email, name: "Ana" };
  const user = { _id: id(), login: email, active: !options.suspended, emailVerifiedAt: new Date() };
  const organizationId = id();
  const otherId = id();
  const created = [];
  const expiresAt = new Date(Date.now() + 600000);
  const authenticatedAt = new Date();
  const sessions = {
    organizer: { _id: id(), subjectId: user._id, organizationId, expiresAt, authenticatedAt },
    guest: { _id: id(), subjectId: guest._id, verifiedEmailHash: email, expiresAt, authenticatedAt },
  };
  if (!options.both) delete sessions[options.organizer ? "guest" : "organizer"];
  if (options.stale) delete sessions.guest.verifiedEmailHash;
  if (options.both) sessions.organizer.subjectId = id();
  class Row {
    constructor(fields) { Object.assign(this, fields, { _id: id() }); }
    async save() { created.push(this); return this; }
  }
  class User extends Row {
    static findOne(filter) {
      assert.equal(filter.role, "organizer");
      if (filter.login) assert.equal(filter.login, email);
      return query(options.newUser ? null : user);
    }
  }
  class Member extends Row {
    static find(filter) {
      assert.equal(filter.active, true);
      assert.equal(filter.userId, user._id);
      return query(options.noAccess ? [] : [otherId, organizationId]
        .filter(key => !filter.organizationId || key === filter.organizationId)
        .map(organizationId => ({ organizationId })));
    }
  }
  class Organization extends Row {
    static findOne(filter) {
      assert.equal(filter.active, true);
      const key = filter._id.$in[0];
      return query(key ? { _id: key } : null);
    }
  }
  const deps = {
    "shared/http/contract.ts": contractTestDependencies(),
    "lib/audit.ts": { recordAudit: async () => {} },
    "lib/db-transaction.ts": { withDbTransaction: work => work({}) },
    "lib/session.ts": {
      verifiedEmailHash: value => value,
      readSession: async (_, role) => sessions[role] ?? null,
      clearSessionCookie() {},
      issueSession: async (_, role, subjectId, organizationId, security) => {
        sessions[role] = { _id: id(), subjectId, organizationId, ...security, verifiedEmailHash: security.verifiedEmail };
      },
    },
    "models/SessionDB.ts": { deleteOne: async ({role}) => { delete sessions[role]; return { deletedCount: 1 }; } },
    "models/GuestAccountDB.ts": { findOne: filter => {
      assert.equal(filter.emailVerified, true);
      assert.equal(filter.pendingEmail, null);
      return query(guest);
    } },
    "models/UserDB.ts": User, "models/OrganizationDB.ts": Organization, "models/OrganizationMemberDB.ts": Member,
    "next/server": { ...nextServer, after() {} },
  };
  const route = await importSecurityModule("app/api/profile/switch/route.ts", deps);
  async function post(from, action, extra = {}) {
    return route.POST(new nextServer.NextRequest(origin + "/api/profile/switch", {
      method: "POST", headers: { Origin: origin, "Content-Type": "application/json" },
      body: JSON.stringify({ from, action, subjectId: String(from === "guest" ? guest._id : user._id), ...extra }),
    }));
  }
  return { post, sessions, organizationId, user, created, expiresAt, authenticatedAt };
}

test("round trip preserves the selected organization, monthly plan, credits and expiration", async () => {
  const f = await setup({ organizer: true });
  const subscription = { _id: id(), planName: "Prata", status: "active", expiresAt: new Date(Date.now() + 86400000), maxActiveEvents: 3, peoplePerEvent: 100 };
  const pack = { _id: id(), packageCreditGrant: 7, peoplePerEvent: 100 };
  const billing = await importSecurityModule("lib/billing.ts", {
    "lib/mercado-pago.ts": { mercadoPagoActiveMode: () => "test" },
    "lib/admin-settings.ts": { getPublicationCreditCost: async () => 1 },
    "models/SubscriptionDB.ts": { findOne: q => query(q.organizationId === f.organizationId ? subscription : null) },
    "models/CheckoutChargeDB.ts": { find: q => query(q.organizationId === f.organizationId ? [pack] : []) },
    "models/EventPublicationDB.ts": { find: () => query([]) },
    "models/EventDB.ts": { countDocuments: async () => 1 },
  });
  const balance = () => billing.getBillingEntitlements(f.sessions.organizer.organizationId);
  const before = await balance();
  assert.equal(before.availableCredits, 7);
  assert.equal(before.subscriptionStatus, "active");
  assert.equal((await f.post("organizer", "guest")).status, 200);
  assert.equal((await f.post("guest", "organizer")).status, 200);
  assert.equal(f.sessions.organizer.subjectId, f.user._id);
  assert.equal(f.sessions.organizer.expiresAt, f.expiresAt);
  assert.equal(f.sessions.organizer.authenticatedAt, f.authenticatedAt);
  assert.deepEqual(await balance(), before);
  assert.equal(f.created.length, 0);
});

test("create invitation reuses an existing organizer", async () => {
  const f = await setup();
  const response = await f.post("guest", "create");
  assert.equal((await response.json()).destination, "/organizador/eventos/novo?modalidade=convite");
  assert.equal(f.sessions.organizer.subjectId, f.user._id);
  assert.equal(f.created.length, 0);
});

test("only explicit first creation provisions an owner and organization", async () => {
  const f = await setup({ newUser: true });
  assert.equal((await f.post("guest", "organizer")).status, 409);
  assert.equal((await f.post("guest", "create")).status, 200);
  assert.equal(f.created.length, 3);
  assert.equal(f.created[2].role, "owner");
  assert.equal(f.created[2].organizationId, f.sessions.organizer.organizationId);
  assert.equal((await f.post("guest", "create")).status, 401);
});

for (const flag of ["noAccess", "suspended", "stale", "both"]) {
  test("refuses unsafe switch without replacing a profile: " + flag, async () => {
    const f = await setup({ [flag]: true });
    const before = { ...f.sessions };
    assert.equal((await f.post("guest", "create")).status, 409);
    assert.deepEqual(f.sessions, before);
    assert.equal(f.created.length, 0);
  });
}

test("rejects arbitrary email, stale identity and admin destination", async () => {
  const f = await setup();
  assert.equal((await f.post("guest", "create", { email })).status, 400);
  assert.equal((await f.post("guest", "create", { subjectId: String(id()) })).status, 401);
  assert.equal((await f.post("guest", "admin")).status, 400);
  assert.ok(f.sessions.guest);
});
