import { test } from "vitest";
import assert from "node:assert/strict";
import { readdir } from "node:fs/promises";
import { inspectRoute, scanApiRoutes, apiOpenApi } from "../scripts/lib/api-contract-inventory.mjs";
test("inventory rejects one wrapped export beside an unwrapped method", () => {
  const row = inspectRoute("app/api/test/route.ts", `export const GET=withApiContract({method:"GET",route:"/api/test",kind:"public",body:{type:"none"},origin:"none",rate:{limit:30,seconds:60}},handler); export async function POST(request){ return Response.json({}); }`);
  assert.equal(row.covered, false);
  assert.equal(row.operations.find(o => o.method === "GET").covered, true);
  assert.equal(row.operations.find(o => o.method === "POST").covered, false);
});
test("inventory resolves generic factories and aliases; mismatched method fails", () => {
  const row = inspectRoute("app/api/test/route.ts", `const handle=defineRoute<Request,{subject:string}>({method:"PUT",authorize,rateLimit:({subject})=>rateLimit("test",subject,20,60),schema,maxBytes:4096,execute});export async function PUT(request){return handle(request);}`);
  assert.equal(row.covered, true);
  assert.equal(row.operations[0].maxBytes, 4096);
  assert.equal(row.operations[0].rate.limit, 20);
  const bad = inspectRoute("app/api/test/route.ts", `export const POST=withApiContract({method:"GET",route:"/api/test",kind:"public",body:{type:"none"},origin:"none",rate:{limit:30,seconds:60}},handler);`);
  assert.equal(bad.covered, false);
});
test("every discovered API route and exported method has a contract; OpenAPI IDs are unique", async () => {
  const rows = await scanApiRoutes();
  const files = (await readdir("app/api", { recursive: true })).filter(path => /(?:^|\/)route\.ts$/.test(path)).map(path => "app/api/" + path).sort();
  assert.deepEqual(rows.map(row => row.path).sort(), files);
  assert.equal(new Set(rows.map(row => row.route)).size, files.length);
  assert.deepEqual(rows.filter(r => !r.covered), []);
  const spec = apiOpenApi(rows), ids = Object.values(spec.paths).flatMap(p => Object.values(p).map(o => o.operationId));
  assert.equal(new Set(ids).size, ids.length);
  for (const [path,item] of Object.entries(spec.paths)) { if (item.get) assert.ok(item.head,path); assert.ok(item.options,path); }
});

test("notification center exposes only the reviewed authenticated operations", async () => {
  const discovered = await scanApiRoutes();
  const rows = discovered.filter(row => row.route.startsWith("/api/notification-center"));
  assert.deepEqual(rows.map(row => [row.route, row.methods]).sort(), [
    ["/api/notification-center", ["GET", "PATCH"]],
    ["/api/notification-center/preferences", ["GET", "PATCH"]],
    ["/api/notification-center/push", ["DELETE", "GET", "POST"]],
  ]);
  for (const row of rows) for (const operation of row.operations) {
    assert.equal(operation.kind, "private", `${operation.method} ${row.route}`);
    assert.equal(operation.covered, true);
  }
  const document = apiOpenApi(rows);
  for (const row of rows) for (const method of row.methods) {
    assert.deepEqual(document.paths[row.route][method.toLowerCase()].security, [{ adminSession: [] }, { organizerSession: [] }, { guestSession: [] }]);
    const parameters = document.paths[row.route][method.toLowerCase()].parameters;
    assert.equal(parameters.find(parameter => parameter.name === "role")?.required, true);
    assert.deepEqual(parameters.find(parameter => parameter.name === "role")?.schema.enum, ["admin", "organizer", "guest"]);
  }
  const cron = discovered.find(row => row.route === "/api/cron/notification-delivery");
  assert.deepEqual(cron.methods, ["GET"]);
  assert.equal(cron.covered, true);
  assert.equal(cron.operations[0].kind, "cron");
  assert.equal(cron.operations[0].body, "none");
  assert.deepEqual(apiOpenApi([cron]).paths[cron.route].get.security, [{ cronBearer: [] }]);
});
