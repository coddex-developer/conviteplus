import { test } from "vitest";
import assert from "node:assert/strict";
import { mkdtemp, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { requestSchemaForOperation } from "../scripts/lib/api-request-schemas.mjs";
import { scanApiRoutes, apiOpenApi } from "../scripts/lib/api-contract-inventory.mjs";

test("schema extraction follows imported validators without evaluating route modules", async () => {
  const dir = await mkdtemp(join(tmpdir(), "conviteplus-schema-"));
  try {
    await writeFile(join(dir, "schema.ts"), `import {z} from "zod"; throw new Error("must never evaluate"); export const Input=z.object({name:z.string().trim().min(2).max(100),count:z.number().int().min(1).max(10).default(1),mode:z.enum(["a","b"]).optional()}).strict().refine(checkDomain);`);
    const route = join(dir, "route.ts");
    await writeFile(route, `import {Input} from "./schema"; throw new Error("must never evaluate"); const handle=async(request)=>{const parsed=Input.safeParse(await request.json());return Response.json(parsed);};export const POST=withApiContract({method:"POST"},handle);`);
    const result = requestSchemaForOperation(route, "POST");
    assert.equal(result.additionalProperties, false);
    assert.deepEqual(result.required, ["name"]);
    assert.deepEqual(result.properties.name, { type: "string", minLength: 2, maxLength: 100 });
    assert.deepEqual(result.properties.count, { type: "integer", minimum: 1, maximum: 10, default: 1 });
    assert.deepEqual(result.properties.mode.enum, ["a", "b"]);
    assert.ok(result["x-runtime-validation"].some(value => value.includes("checkDomain")));
  } finally { await rm(dir, { recursive: true, force: true }); }
});

test("all JSON inputs have structural schemas while runtime domain refinements stay explicit", async () => {
  const rows = await scanApiRoutes();
  const operations = rows.flatMap(row => row.operations).filter(op => op.body === "json");
  assert.equal(operations.length, 100);
  for (const op of operations) {
    const schema = requestSchemaForOperation(op.source, op.method);
    assert.ok(schema?.type || schema?.oneOf || schema?.anyOf, op.method + " " + op.source);
  }
  const draftWrite = requestSchemaForOperation("app/api/organizador/eventos/[id]/studio/route.ts", "PUT");
  const draftDiscard = requestSchemaForOperation("app/api/organizador/eventos/[id]/studio/route.ts", "DELETE");
  assert.deepEqual(draftWrite.required, ["version", "baseFingerprint", "snapshot"]);
  assert.deepEqual(draftDiscard.required, ["version"]);
  assert.equal(draftWrite.additionalProperties, false);
  assert.equal(draftDiscard.additionalProperties, false);
  const authentication = requestSchemaForOperation("app/api/auth/route.ts", "POST");
  const login = authentication.anyOf?.find(branch => branch.properties?.password) ?? authentication.oneOf?.find(branch => branch.properties?.password) ?? authentication;
  assert.equal(login.properties.password.maxLength, 512);
  assert.equal(login.additionalProperties, false);
  const cart = requestSchemaForOperation("app/api/guest/events/[id]/ticket-order/route.ts", "POST");
  assert.equal(cart.oneOf[0].properties.lines.maxItems, 10);
  assert.equal(cart.oneOf[0].properties.lines.items.properties.quantity.maximum, 10);
  assert.ok(cart["x-runtime-validation"].some(value => value.includes("distinct lots")));
});

test("OpenAPI limits offer acceptance to one seat and excludes the offer field from ticket recovery/cancellation", () => {
  const cart = requestSchemaForOperation("app/api/guest/events/[id]/ticket-order/route.ts", "POST");
  for (const branch of cart.oneOf) {
    assert.equal(branch.properties.waitlistOfferId.pattern, "^[a-fA-F0-9]{24}$");
    assert.equal(branch.required.includes("waitlistOfferId"), false);
    assert.equal(branch.additionalProperties, false);
  }
  assert.deepEqual(cart.allOf[0].if.required, ["waitlistOfferId"]);
  assert.equal(cart.allOf[0].then.oneOf[0].properties.lines.maxItems, 1);
  assert.equal(cart.allOf[0].then.oneOf[0].properties.lines.items.properties.quantity.const, 1);
  assert.equal(cart.allOf[0].then.oneOf[1].properties.quantity.const, 1);
  const ticket = requestSchemaForOperation("app/api/guest/events/[id]/ticket/route.ts", "POST");
  assert.ok(ticket.oneOf[0].properties.waitlistOfferId);
  assert.deepEqual(ticket.oneOf[0].required, ["action", "lotId"]);
  assert.equal(ticket.oneOf[1].properties.waitlistOfferId, undefined);
  assert.equal(ticket.oneOf[1].additionalProperties, false);
});

test("OpenAPI documents real credential alternatives and preserves bodyless HEAD protocols", async () => {
  const spec = apiOpenApi(await scanApiRoutes());
  assert.equal(spec.components.securitySchemes.guestSession.name, "conviteplus_guest_session");
  assert.equal(spec.components.securitySchemes.qstashSignature.name, "Upstash-Signature");
  assert.deepEqual(spec.paths["/api/rsvp/{eventId}/presentes"].get.security, [{ guestSession: [] }, { invitationToken: [] }]);
  assert.deepEqual(spec.paths["/api/ticket-marketplace/orders/{id}/refund"].post.security, [{ organizerSession: [] }, { guestSession: [] }]);
  assert.deepEqual(spec.paths["/api/ticket-marketplace/export"].get.security, [{ adminSession: [] }, { organizerSession: [] }]);
  assert.deepEqual(spec.paths["/api/organizador/checkout/{orderId}/retorno"].get.security, [{ organizerSession: [] }, { checkoutReturnToken: [] }]);
  assert.deepEqual(spec.paths["/api/cron/ticket-qstash"].post.security, [{ qstashSignature: [] }]);
  assert.ok(spec.paths["/api/cron/ticket-qstash"].post.requestBody.content["application/json"]);
  for (const [path, item] of Object.entries(spec.paths)) if (item.head) {
    assert.equal(item.head.requestBody, undefined, path);
    for (const response of Object.values(item.head.responses)) assert.equal(response.content, undefined, path);
  }
});
