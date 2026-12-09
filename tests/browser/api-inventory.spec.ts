import { test, expect } from "@playwright/test";
import { readFile } from "node:fs/promises";
import { scanApiRoutes } from "../../scripts/lib/api-contract-inventory.mjs";

const origin = "http://127.0.0.1:3100";
const missingId = "650000000000000000009999";
type Operation = { method: string; kind: string; body: "none" | "json" | "raw" | "form"; preflight: boolean };
type Route = { route: string; methods: string[]; operations: Operation[] };
type Inventory = { total: number; declaredMethods: number; coveredMethods: number; routes: Route[] };

function probeUrl(route: string) {
  const path = route.replace(/\[([^\]]+)\]/g, (_match, name: string) => name === "mode" ? "test" : name === "type" ? "request" : missingId);
  const url = new URL(path, origin);
  if (route.startsWith("/api/atendimento") || route.startsWith("/api/notification-center")) url.searchParams.set("role", "admin");
  // The unauthenticated link flow exits before allocating OAuth state or
  // contacting a provider, even if credentials exist in a developer fixture.
  if (route === "/api/guest/auth/google") url.searchParams.set("mode", "link");
  // This endpoint intentionally returns 503 while sales are paused. An invalid
  // resource identifier exercises its earlier, side-effect-free 404 branch.
  if (route === "/api/guest/ticket-orders/[id]/resume") url.pathname = "/api/guest/ticket-orders/invalid/resume";
  return url.pathname + url.search;
}

function expectedStatuses(route: string, operation: Operation): number[] {
  const { kind, method, body, preflight } = operation;
  if (route === "/api/atendimento/tempo-real") return [426]; // HTTP request without an Upgrade handshake.
  if (route === "/api/mercado-pago/webhook/[mode]") return [204]; // Empty test-mode provider probe.
  if (kind === "cron") return ["/api/cron/billing", "/api/cron/notifications", "/api/cron/notification-delivery"].includes(route) ? [401] : [401, 404];
  if (kind === "private") return preflight ? [401, 403, 404] : [401, 403];
  if (method === "DELETE" && ["/api/auth", "/api/guest/auth/session", "/api/organizador/auth"].includes(route)) return [200];
  if (route === "/api/guest/auth/phone") return [410];
  if (route === "/api/calendar/event") return [400]; // Missing required calendar query values.
  if (route === "/api/public/brand-logo") return [200, 307]; // Bundled PNG or managed-logo redirect, never followed.
  if (route === "/api/public/marketing" || route === "/api/guest/auth/google/options") return [200];
  if (route === "/api/notificacoes/descadastrar") return [200]; // Invalid proof only renders the uniform HTML page.
  // Experimental + isolated preview selects test mode even with sales disabled;
  // export then rejects the missing required role query parameter.
  if (route === "/api/ticket-marketplace/export") return [400];
  if (kind === "callback") return route === "/api/organizador/ticket-marketplace/callback" ? [404] : [307];
  if (route === "/api/guest/ticket-orders/[id]/resume" || route.includes("/apple-wallet") || route.includes("/google-wallet")) return [404];
  if (kind === "webhook") return [404]; // Marketplace disabled in this isolated browser environment.
  if (body === "json") return preflight ? [400, 404] : [400]; // Malformed JSON is rejected before domain execution.
  if (method === "GET" && ["/api/event/[id]", "/api/rsvp/[eventId]/invitation", "/api/rsvp/[eventId]/presentes"].includes(route)) return [404];
  throw new Error(`No reviewed HTTP probe for ${method} ${route} (${kind})`);
}

test("every discovered API route rejects anonymous or malformed requests through the actual server", async ({ playwright }, info) => {
  test.setTimeout(120000);
  const uri = process.env.MONGODB_URI;
  if (!uri || process.env.TICKETING_ISOLATED_TEST_DATABASE !== "true" || process.env.TICKETING_EXPERIMENTAL !== "true" || process.env.TICKETING_MARKETPLACE_TEST_ENABLED !== "false" || process.env.TICKETING_SALES_PAUSED !== "true") {
    throw new Error("The isolated browser-test environment with paused sales is required");
  }
  const target = new URL(uri);
  if (target.protocol !== "mongodb:" || target.hostname !== "127.0.0.1" || target.port !== "27017" || target.pathname !== "/conviteplus_ci_browser" || target.username || target.password) {
    throw new Error("Non-local database refused");
  }
  const inventory: Inventory = JSON.parse(await readFile("test-results/api-inventory/inventory.json", "utf8"));
  const discovered = await scanApiRoutes();
  expect(inventory.routes.map(row => row.route).sort()).toEqual(discovered.map(row => row.route).sort());
  expect(inventory.total).toBe(discovered.length);
  expect(inventory.declaredMethods).toBe(discovered.reduce((total, row) => total + row.methods.length, 0));
  expect(inventory.coveredMethods).toBe(inventory.declaredMethods);
  // Resolve every policy before sending requests so a newly added protocol
  // cannot silently inherit a permissive response expectation.
  for (const row of inventory.routes) for (const operation of row.operations) expectedStatuses(row.route, operation);
  const client = await playwright.request.newContext({ baseURL: origin, extraHTTPHeaders: { Origin: origin } });
  const failures: string[] = [];
  const results: { route: string; method: string; status?: number; requestId?: string; implicitHead?: boolean; error?: string }[] = [];
  const files = new Set<string>();
  let declaredCalls = 0;
  try {
    for (const row of inventory.routes) {
      for (const operation of row.operations) {
        const label = `${operation.method} ${row.route}`;
        const allowed = expectedStatuses(row.route, operation);
        const headers: Record<string, string> = {};
        let data: string | Buffer | undefined;
        // Playwright JSON-quotes malformed strings; a Buffer sends the exact
        // invalid bytes so the contract rejects them before domain execution.
        if (operation.body === "json") { headers["Content-Type"] = "application/json"; data = Buffer.from("{"); }
        else if (operation.body === "raw") { headers["Content-Type"] = "application/json"; data = "{}"; }
        else if (operation.body === "form") { headers["Content-Type"] = "application/x-www-form-urlencoded"; data = "token=invalid"; }
        declaredCalls++;
        files.add(row.route);
        try {
          const response = await client.fetch(probeUrl(row.route), { method: operation.method, headers, data, maxRedirects: 0, failOnStatusCode: false, timeout: 10000 });
          const status = response.status();
          const requestId = response.headers()["x-request-id"];
          results.push({ route: row.route, method: operation.method, status, requestId });
          if (!allowed.includes(status)) failures.push(`${label}: expected ${allowed.join("/")}, received ${status}`);
          if (!requestId || !/^[a-f0-9-]{36}$/i.test(requestId)) failures.push(`${label}: missing server request ID`);
          if (response.headers()["x-content-type-options"] !== "nosniff") failures.push(`${label}: missing nosniff header`);
          if (operation.method === "HEAD" && (await response.body()).length !== 0) failures.push(`${label}: HEAD exposed a body`);
          if (operation.method === "GET" && !row.methods.includes("HEAD")) {
            const head = await client.head(probeUrl(row.route), { maxRedirects: 0, failOnStatusCode: false, timeout: 10000 });
            results.push({ route: row.route, method: "HEAD", status: head.status(), requestId: head.headers()["x-request-id"], implicitHead: true });
            if (head.status() !== status) failures.push(`HEAD ${row.route}: expected GET status ${status}, received ${head.status()}`);
            if ((await head.body()).length !== 0) failures.push(`HEAD ${row.route}: response body is not empty`);
            if (!head.headers()["x-request-id"]) failures.push(`HEAD ${row.route}: missing server request ID`);
          }
        } catch (error) {
          const message = error instanceof Error ? error.message.split("\n")[0] : "request failed";
          results.push({ route: row.route, method: operation.method, error: message });
          failures.push(`${label}: ${message}`);
        }
      }
    }
    await info.attach("api-inventory-http-results.json", { body: Buffer.from(JSON.stringify({ files: files.size, declaredCalls, results, failures }, null, 2)), contentType: "application/json" });
    expect(files.size).toBe(inventory.total);
    expect(declaredCalls).toBe(inventory.declaredMethods);
    expect(failures, "Every operation needs an expected response, protocol headers and safe implicit HEAD").toEqual([]);
  } finally { await client.dispose(); }
});
