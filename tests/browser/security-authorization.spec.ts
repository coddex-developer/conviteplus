import { test, expect, type APIRequestContext } from "@playwright/test";
import { readFile } from "node:fs/promises";
import { MongoClient, ObjectId } from "mongodb";
const origin = "http://127.0.0.1:3100";
const eventId = "650000000000000000000001";
const missing = "650000000000000000009999";
type Role = "admin" | "organizer" | "guest";
type Op = { method: string; kind: string; body: string; preflight: boolean };
type Row = { route: string; operations: Op[] };
const cookies = {
  admin: "conviteplus_admin_session=" + "D".repeat(43),
  organizer: "conviteplus_organizer_session=" + "A".repeat(43),
  guest: "conviteplus_guest_session=" + "E".repeat(43),
};
function isNotificationRoute(route: string) {
  return route === "/api/notification-center" || route.startsWith("/api/notification-center/");
}
function rolesFor(route: string): Role[] {
  if (route.startsWith("/api/atendimento/") || isNotificationRoute(route)) return ["admin", "organizer", "guest"];
  if (route.startsWith("/api/organizador/")) return ["organizer"];
  if (route.startsWith("/api/guest/") || route.startsWith("/api/rsvp/")) return ["guest"];
  if (/^\/api\/(?:admin\/|dashboard\/|event(?:\/|$)|auth$)/.test(route)) return ["admin"];
  throw new Error("Unreviewed private role: " + route);
}
function pathFor(route: string, useEvent = false, role: Role = "admin") {
  let path = route.replace(/\[([^\]]+)\]/g, (_m, name: string) => name === "type" ? "request" : name === "mode" ? "test" : (useEvent && ["id", "eventId"].includes(name) ? eventId : missing));
  if (route.startsWith("/api/atendimento") || isNotificationRoute(route)) path += "?role=" + role;
  return path;
}

test("all private HTTP operations enforce role separation and CSRF with live sessions", async ({ playwright }, info) => {
  test.setTimeout(180000);
  const inventory = JSON.parse(await readFile("test-results/api-inventory/inventory.json", "utf8")) as { routes: Row[] };
  const clients = {} as Record<Role, APIRequestContext>;
  const results: object[] = [], failures: string[] = [];
  try {
    for (const role of ["admin", "organizer", "guest"] as const) {
      clients[role] = await playwright.request.newContext({ baseURL: origin, extraHTTPHeaders: { Cookie: cookies[role], Origin: origin } });
      const session = await clients[role].get(role === "admin" ? "/api/auth" : role === "organizer" ? "/api/organizador/auth" : "/api/guest/auth/session");
      expect(session.status(), role + " must be an actual authenticated fixture").toBe(200);
    }
    for (const row of inventory.routes) for (const op of row.operations.filter(op => op.kind === "private")) {
      const allowed = rolesFor(row.route);
      for (const role of ["admin", "organizer", "guest"] as const) {
        // Shared notification endpoints require the session for the explicitly requested
        // role. Exercise every mismatched role rather than treating them as unrestricted.
        const targets = isNotificationRoute(row.route) ? allowed.filter(target => target !== role) : allowed.includes(role) ? [] : [allowed[0]];
        for (const target of targets) {
          const response = await clients[role].fetch(pathFor(row.route, false, target), { method: op.method, maxRedirects: 0, headers: { "Content-Type": "application/json" }, ...(op.body !== "none" ? { data: Buffer.from("{") } : {}) });
          const status = response.status(); results.push({ route: row.route, method: op.method, role, target, check: "role", status });
          if (![401, 403, 404].includes(status)) failures.push(`${op.method} ${row.route}: ${role} targeting ${target} returned ${status}`);
          if (!response.headers()["x-request-id"]) failures.push(`${op.method} ${row.route}: no correlation ID`);
        }
      }
      if (["POST", "PUT", "PATCH", "DELETE"].includes(op.method)) {
        for (const role of allowed) {
          const response = await clients[role].fetch(pathFor(row.route, true, role), { method: op.method, maxRedirects: 0, headers: { Origin: "https://foreign.example.invalid", "Sec-Fetch-Site": "cross-site", "Content-Type": "application/json" }, ...(op.body !== "none" ? { data: Buffer.from("{") } : {}) });
          const status = response.status(); results.push({ route: row.route, method: op.method, role, check: "csrf", status });
          if (![401, 403, 404].includes(status)) failures.push(`${op.method} ${row.route}: foreign origin returned ${status}`);
        }
      }
    }
    await info.attach("authenticated-role-csrf-matrix.json", { body: JSON.stringify({ operations: inventory.routes.flatMap(r => r.operations).filter(o => o.kind === "private").length, requests: results.length, results, failures }, null, 2), contentType: "application/json" });
    expect(failures).toEqual([]);
  } finally { for (const client of Object.values(clients)) await client.dispose(); }
});

test("every event operation rejects a different organization before parsing and keeps data unchanged", async ({ playwright }, info) => {
  test.setTimeout(120000);
  const uri = process.env.MONGODB_URI!;
  const target = new URL(uri);
  if (target.hostname !== "127.0.0.1" || target.pathname !== "/conviteplus_ci_browser" || process.env.TICKETING_ISOLATED_TEST_DATABASE !== "true") throw new Error("Isolated fixture required");
  const mongo = await new MongoClient(uri).connect();
  const client = await playwright.request.newContext({ baseURL: origin, extraHTTPHeaders: { Cookie: "conviteplus_organizer_session=" + "B".repeat(43), Origin: origin } });
  const results: object[] = [], failures: string[] = [];
  try {
    expect((await client.get("/api/organizador/auth")).status()).toBe(200);
    const db = mongo.db(); const before = await db.collection("eventdbs").findOne({ _id: new ObjectId(eventId) });
    const inventory = JSON.parse(await readFile("test-results/api-inventory/inventory.json", "utf8")) as { routes: Row[] };
    for (const row of inventory.routes.filter(r => r.route.startsWith("/api/organizador/eventos/[id]"))) for (const op of row.operations) {
      const response = await client.fetch(pathFor(row.route, true), { method: op.method, maxRedirects: 0, headers: { "Content-Type": "application/json" }, ...(op.body !== "none" ? { data: Buffer.from("{") } : {}) });
      results.push({ route: row.route, method: op.method, status: response.status() });
      if (![401, 403, 404].includes(response.status())) failures.push(`${op.method} ${row.route}: ${response.status()}`);
      expect(await response.text()).not.toContain("Evento CI ConvitePlus");
    }
    expect(await db.collection("eventdbs").findOne({ _id: new ObjectId(eventId) })).toEqual(before);
    expect(await db.collection("eventticketorderdbs").countDocuments({ eventId: new ObjectId(eventId) })).toBe(0);
    await info.attach("cross-organization-resource-matrix.json", { body: JSON.stringify({ requests: results.length, results, failures }, null, 2), contentType: "application/json" });
    expect(failures).toEqual([]);
  } finally { await client.dispose(); await mongo.close(); }
});

test("gate permissions distinguish owners, managers and external operators and expire immediately", async ({ playwright }, info) => {
  const uri = process.env.MONGODB_URI!;
  const target = new URL(uri);
  if (target.hostname !== "127.0.0.1" || target.pathname !== "/conviteplus_ci_browser" || process.env.TICKETING_ISOLATED_TEST_DATABASE !== "true") throw new Error("Isolated fixture required");
  const mongo = await new MongoClient(uri).connect();
  const clients: APIRequestContext[] = [];
  const observations: object[] = [];
  const event = new ObjectId(eventId), organizationId = new ObjectId("650000000000000000000004");
  const managerId = new ObjectId("650000000000000000000008"), externalId = new ObjectId("650000000000000000000007");
  const grants = mongo.db().collection("ticketgatepermissiondbs");
  try {
    for (const token of ["A", "C", "B"]) clients.push(await playwright.request.newContext({ baseURL: origin, extraHTTPHeaders: { Cookie: "conviteplus_organizer_session=" + token.repeat(43), Origin: origin } }));
    const check = async (client: APIRequestContext, scenario: string, expected: number[]) => {
      const response = await client.get(`/api/organizador/eventos/${eventId}/ticket-gate-overview`);
      observations.push({ scenario, status: response.status() });
      expect(expected, scenario).toContain(response.status());
    };
    await check(clients[0], "organization owner", [200]);
    await check(clients[1], "manager without grant", [401, 403, 404]);
    await check(clients[2], "external organizer without grant", [401, 403, 404]);
    await grants.insertMany([
      { eventId: event, organizationId, userId: managerId, grantedBy: new ObjectId("650000000000000000000006"), active: true, standalone: false, expiresAt: new Date(Date.now() + 60_000) },
      { eventId: event, organizationId, userId: externalId, grantedBy: new ObjectId("650000000000000000000006"), active: true, standalone: true, expiresAt: new Date(Date.now() + 60_000) },
    ]);
    await check(clients[1], "manager with active grant", [200]);
    await check(clients[2], "external operator with explicit grant", [200]);
    const unrelated = await clients[2].get(`/api/organizador/eventos/${eventId}/tickets`);
    expect([401, 403, 404]).toContain(unrelated.status());
    await grants.updateMany({ eventId: event, userId: { $in: [managerId, externalId] } }, { $set: { expiresAt: new Date(Date.now() - 1) } });
    await check(clients[1], "expired manager grant", [401, 403, 404]);
    await check(clients[2], "expired external grant", [401, 403, 404]);
    await grants.updateMany({ eventId: event, userId: { $in: [managerId, externalId] } }, { $set: { expiresAt: new Date(Date.now() + 60_000), active: false } });
    await check(clients[1], "revoked manager grant", [401, 403, 404]);
    await check(clients[2], "revoked external grant", [401, 403, 404]);
    await info.attach("gate-role-resource-actions.json", { body: JSON.stringify(observations, null, 2), contentType: "application/json" });
  } finally {
    await grants.deleteMany({ eventId: event, userId: { $in: [managerId, externalId] } });
    for (const client of clients) await client.dispose();
    await mongo.close();
  }
});
