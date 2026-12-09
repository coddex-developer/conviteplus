import { test } from "vitest";
import assert from "node:assert/strict";
import { auditComponentSize, checkComponentSize } from "../scripts/audit-component-size.mjs";

const policy = { limit: 400, exceptions: { "components/legacy.tsx": 600 } };
test("component budgets reject new oversized files and growth in nominal exceptions", () => {
  const source = count => "line\n".repeat(count);
  assert.equal(checkComponentSize("features/events/ui/new.tsx", source(400), policy).valid, true);
  assert.equal(checkComponentSize("features/events/ui/new.tsx", source(401), policy).valid, false);
  assert.equal(checkComponentSize("components/legacy.tsx", source(600), policy).valid, true);
  assert.equal(checkComponentSize("components/legacy.tsx", source(601), policy).valid, false);
  assert.equal(checkComponentSize("components/legacy-copy.tsx", source(600), policy).valid, false);
  assert.equal(checkComponentSize("components/new.tsx", "", policy).lines, 0);
  assert.equal(checkComponentSize("components/new.tsx", "one\r\ntwo\r\n", policy).lines, 2);
});
test("repository components remain within the explicit ADR budgets", async () => {
  assert.deepEqual((await auditComponentSize()).filter(report => !report.valid), []);
});
