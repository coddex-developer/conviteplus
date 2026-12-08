import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
const tap = await readFile("test-results/node-test-baseline.tap", "utf8");
const report = JSON.parse(await readFile("test-results/vitest-candidate.json", "utf8"));
const count = name => {
  const match = tap.match(new RegExp("^# " + name + " (\\d+)$", "m"));
  assert.ok(match, "Missing baseline count: " + name);
  return Number(match[1]);
};
const total = count("tests");
assert.ok(total > 0);
assert.equal(count("pass"), total, "Original unit tests were not all approved");
assert.equal(count("fail"), 0);
assert.equal(count("skipped"), 0);
assert.equal(report.numTotalTests, total, "Candidate test count changed");
assert.equal(report.numPassedTests, total);
assert.equal(report.numFailedTests, 0);
assert.equal(report.numPendingTests, 0);
console.log("Unit runner parity:", total, "approved cases");
