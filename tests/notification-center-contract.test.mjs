import assert from "node:assert/strict";
import { test } from "vitest";
import nextServer from "next/server.js";
import { importSecurityModule } from "./helpers/security-module-vitest.mjs";

const origin = "https://conviteplus.test";
const subjectId = "507f1f77bcf86cd799439040";
const sourceId = "507f1f77bcf86cd799439020";
const createdAt = new Date("2026-12-01T12:00:00.000Z");
const id = `request:${sourceId}:${createdAt.getTime()}`;
const principal = { role: "guest", subjectId, recipientKey: `guest:${subjectId}` };

function request(method, query = "role=guest", body, extraHeaders = {}) {
  return new nextServer.NextRequest(`${origin}/api/notification-center?${query}`, {
    method,
    headers: { Origin: origin, "Content-Type": "application/json", ...extraHeaders },
    ...(body === undefined ? {} : { body: typeof body === "string" ? body : JSON.stringify(body) }),
  });
}

async function fixture() {
  const state = { authorized: true, limited: false, reads: 0, writes: [], receipts: [], rateSubjects: [] };
  const source = { id, source: "request", sourceId, createdAt, category: "requests", title: "Seu pedido foi aprovado", status: "approved", readAt: null, archivedAt: null, important: true, canMarkUnread: true };
  const models = Object.fromEntries([
    ["EventDB", "eventdbs"], ["RSVPChangeNotificationDB", "rsvpchangenotificationdbs"],
    ["RSVPDB", "rsvpdbs"], ["BillingLedgerDB", "billingledgerdbs"], ["SupportTicketDB", "supportticketdbs"],
  ].map(([name, collection]) => [`@/models/${name}`, { collection: { name: collection } }]));
  const route = await importSecurityModule("app/api/notification-center/route.ts", {
    ...models,
    "@/lib/mongodb": async () => {},
    "@/lib/mercado-pago": { mercadoPagoActiveMode: async () => "test" },
    "@/lib/notification-center/auth": { resolveNotificationPrincipal: async (_request, role) => state.authorized && role === principal.role ? principal : null },
    "@/shared/http/rate-limit": { rateLimit: async (_action, subject) => { state.rateSubjects.push(subject); return !state.limited; } },
    "@/models/NotificationStateDB": {
      collection: { name: "notificationstatedbs" },
      bulkWrite: async operations => { state.writes.push(...operations); },
    },
    "@/models/ParticipationRequestDB": {
      collection: { name: "participationrequestdbs" },
      aggregate: pipeline => ({ option: async () => {
        state.reads++;
        if (pipeline.some(stage => stage.$facet)) return [{ items: [source], total: [{ value: 1 }], counts: [{ total: 1, unread: 1, important: 1, archived: 0 }] }];
        return [source];
      } }),
      updateOne: async (filter, update, options) => { state.receipts.push({ filter, update, options }); },
    },
  });
  return { route, state };
}

test("notification GET and implicit HEAD remain read-only and private", async () => {
  const { route, state } = await fixture();
  const response = await route.GET(request("GET", "role=guest&category=requests&filter=unread&q=pedido&page=2&pageSize=10"));
  assert.equal(response.status, 200);
  assert.deepEqual((await response.json()).pagination, { page: 2, pageSize: 10, total: 1, totalPages: 1 });
  assert.equal(response.headers.get("cache-control"), "private, no-store");
  assert.equal(response.headers.get("x-content-type-options"), "nosniff");
  assert.match(response.headers.get("x-request-id"), /^[a-f0-9-]{36}$/);
  const head = await route.GET(request("HEAD"));
  assert.equal(head.status, 200);
  assert.equal(await head.text(), "");
  assert.equal(state.reads, 2);
  assert.deepEqual(state.writes, []);
  assert.deepEqual(state.receipts, []);
  assert.deepEqual(state.rateSubjects, [principal.recipientKey, principal.recipientKey]);
});

test("notification queries bound pagination and reject unsupported filters without database reads", async () => {
  const { route, state } = await fixture();
  for (const query of ["", "role=superuser", "role=guest&page=0", "role=guest&page=10001", "role=guest&pageSize=51", "role=guest&page=1.2", "role=guest&filter=deleted", "role=guest&category=marketing", "role=guest&q=" + "x".repeat(121), "role=guest&since=2020-01-01", "role=guest&organizationId=foreign"]) {
    assert.equal((await route.GET(request("GET", query))).status, 400, query);
  }
  assert.equal(state.reads, 0);
  assert.deepEqual(state.writes, []);
});

test("notifications authorize the requested session before parsing a mutation and never accept a body role override", async () => {
  const { route, state } = await fixture();
  state.authorized = false;
  assert.equal((await route.PATCH(request("PATCH", "role=guest", "{"))).status, 401);
  state.authorized = true;
  assert.equal((await route.GET(request("GET", "role=organizer"))).status, 401);
  assert.equal((await route.PATCH(request("PATCH", "role=guest", { role: "admin", action: "read", ids: [id] }))).status, 403);
  assert.equal(state.reads, 0);
  assert.deepEqual(state.writes, []);
});

test("notification mutations require same-origin bounded strict JSON before changing any receipt", async () => {
  const { route, state } = await fixture();
  const valid = { role: "guest", action: "read", ids: [id] };
  assert.equal((await route.PATCH(request("PATCH", "role=guest", valid, { Origin: "https://foreign.invalid" }))).status, 403);
  assert.equal((await route.PATCH(request("PATCH", "role=guest", valid, { "Sec-Fetch-Site": "cross-site" }))).status, 403);
  assert.equal((await route.PATCH(request("PATCH", "role=guest", valid, { "Content-Type": "text/plain" }))).status, 415);
  assert.equal((await route.PATCH(request("PATCH", "role=guest", " ".repeat(18433)))).status, 413);
  for (const body of ["{", {}, { ...valid, ids: [] }, { ...valid, ids: [sourceId] }, { ...valid, ids: ["request:bad:1"] }, { ...valid, ids: Array(101).fill(id) }, { ...valid, action: "delete" }, { ...valid, recipientKey: "guest:foreign" }]) {
    assert.equal((await route.PATCH(request("PATCH", "role=guest", body))).status, 400);
  }
  assert.equal(state.reads, 0);
  assert.deepEqual(state.writes, []);
  const response = await route.PATCH(request("PATCH", "role=guest", valid));
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { updated: 1 });
  assert.equal(state.writes.length, 1);
  assert.equal(state.receipts.length, 1);
  assert.equal(state.receipts[0].filter.updatedAt.getTime(), createdAt.getTime());
  assert.equal(state.receipts[0].options.timestamps, false);
});

test("notification rate limiting fails before database reads or writes", async () => {
  const { route, state } = await fixture();
  state.limited = true;
  const response = await route.PATCH(request("PATCH", "role=guest", { role: "guest", action: "archive", ids: [id] }));
  assert.equal(response.status, 429);
  assert.equal(response.headers.get("retry-after"), "60");
  assert.equal(state.reads, 0);
  assert.deepEqual(state.writes, []);
});
