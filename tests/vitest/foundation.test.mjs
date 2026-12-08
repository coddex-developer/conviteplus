import assert from "node:assert/strict";
import { test } from "vitest";
import { deadlinePassed, deadlinePollDelay } from "../../lib/deadline-clock.ts";
import { createGoogleTagQueue } from "../../lib/marketing/google-tag-queue.ts";

test("display expiry boundary is inclusive, including UTC offsets", () => {
  const deadline = "2030-06-12T16:00:00-03:00";
  const target = Date.parse(deadline);
  assert.equal(deadlinePassed(deadline, target - 1), false);
  assert.equal(deadlinePassed(deadline, target), true);
  assert.equal(deadlinePassed(deadline, target + 1), true);
});
test("invalid or absent deadlines do not invent expiration", () => {
  for (const deadline of [undefined, null, "", "invalid"]) {
    assert.equal(deadlinePassed(deadline, 0), false);
  }
  assert.equal(deadlinePassed("2030-06-12", NaN), false);
});
test("polling wakes at near deadline and bounds long or invalid intervals", () => {
  const deadline = "2030-06-12T19:00:00Z";
  const target = Date.parse(deadline);
  assert.equal(deadlinePollDelay(deadline, target - 1), 1);
  assert.equal(deadlinePollDelay(deadline, target - 1000), 1000);
  assert.equal(deadlinePollDelay(deadline, target - 99999999999), 30000);
  assert.equal(deadlinePollDelay(deadline, target), 30000);
  assert.equal(deadlinePollDelay("invalid", target), 30000);
});
test("gtag queue preserves the external command representation and order", () => {
  const queue = [];
  const gtag = createGoogleTagQueue(queue);
  const consent = { analytics_storage: "denied", ad_storage: "denied" };
  gtag("consent", "default", consent);
  gtag("event", "test", { send_to: "AW-123" });
  assert.equal(queue.length, 2);
  for (const item of queue) {
    assert.equal(Object.prototype.toString.call(item), "[object Arguments]");
    assert.equal(Array.isArray(item), false);
  }
  assert.deepEqual(Array.from(queue[0]), ["consent", "default", consent]);
  assert.deepEqual(Array.from(queue[1]), ["event", "test", { send_to: "AW-123" }]);
});
