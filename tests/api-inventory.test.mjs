import { test } from "node:test";
import assert from "node:assert/strict";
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
test("all129files and all exported methods have contracts; OpenAPI IDs are unique", async () => {
  const rows = await scanApiRoutes(); assert.equal(rows.length, 129);
  assert.deepEqual(rows.filter(r => !r.covered), []);
  const spec = apiOpenApi(rows), ids = Object.values(spec.paths).flatMap(p => Object.values(p).map(o => o.operationId));
  assert.equal(new Set(ids).size, ids.length);
  for (const [path,item] of Object.entries(spec.paths)) { if (item.get) assert.ok(item.head,path); assert.ok(item.options,path); }
});
