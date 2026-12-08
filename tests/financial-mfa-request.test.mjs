import assert from "node:assert/strict";
import { test } from "vitest";
import { withFinancialConfirmation } from "../components/organizer/financial-mfa-request.ts";

test("financial confirmation retries one explicit MFA denial with the same body and nonce", async () => {
  for (const code of ["MFA_REQUIRED", "MFA_ENROLLMENT_REQUIRED"]) {
    const body = JSON.stringify({ action: "cancel", reason: "Motivo confirmado", nonce: "same-intent" });
    const requests = []; let confirmations = 0;
    const response = await withFinancialConfirmation(async () => {
      requests.push(body);
      return requests.length === 1 ? Response.json({ code }, { status: 403 }) : Response.json({ canceled: true });
    }, async () => { confirmations++; return true; });
    assert.deepEqual(requests, [body, body]); assert.equal(confirmations, 1);
    assert.deepEqual(await response.json(), { canceled: true });
  }
});

test("canceling financial confirmation never repeats the original request", async () => {
  let requests = 0;
  const response = await withFinancialConfirmation(async () => { requests++; return Response.json({ code: "MFA_REQUIRED" }, { status: 403 }); }, async () => false);
  assert.equal(response, null); assert.equal(requests, 1);
});

test("financial confirmation never retries ordinary denials, server failures or uncertain transport", async () => {
  let confirmations = 0;
  for (const [status, code] of [[200, "CONFIRMED"], [401, "UNAUTHENTICATED"], [403, "FORBIDDEN"], [404, "NOT_FOUND"], [409, "CONFLICT"], [429, "RATE_LIMITED"], [503, "MFA_REQUIRED"]]) {
    const original = Response.json({ code }, { status }); let requests = 0;
    const response = await withFinancialConfirmation(async () => { requests++; return original; }, async () => { confirmations++; return true; });
    assert.equal(response, original); assert.equal(requests, 1); assert.equal(original.bodyUsed, false);
  }
  let requests = 0;
  await assert.rejects(withFinancialConfirmation(async () => { requests++; throw new TypeError("Connection interrupted"); }, async () => { confirmations++; return true; }), /Connection interrupted/);
  assert.equal(requests, 1); assert.equal(confirmations, 0);
});

test("a repeated MFA denial is returned without a second confirmation or retry loop", async () => {
  let requests = 0, confirmations = 0;
  const response = await withFinancialConfirmation(async () => { requests++; return Response.json({ code: "MFA_REQUIRED" }, { status: 403 }); }, async () => { confirmations++; return true; });
  assert.equal(requests, 2); assert.equal(confirmations, 1); assert.equal(response.status, 403);
  assert.deepEqual(await response.json(), { code: "MFA_REQUIRED" });
});

test("unrecognized denial bodies stay intact and do not open an identity challenge", async () => {
  const original = new Response("not-json", { status: 403 });
  const response = await withFinancialConfirmation(async () => original, async () => { assert.fail("Unexpected confirmation"); });
  assert.equal(response, original); assert.equal(await response.text(), "not-json");
});
