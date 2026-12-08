import { readdir, readFile, writeFile, mkdir } from "node:fs/promises";
import { execFileSync } from "node:child_process";
import assert from "node:assert/strict";

// Only run in a disposable checkout after the original node:test suite.
const names = (await readdir("tests")).filter(name => name.endsWith(".test.mjs")).sort();
assert.ok(names.length > 0, "No unit tests found");
for (const name of names) {
  const path = "tests/" + name;
  const original = await readFile(path, "utf8");
  const converted = original
    .replace(/import\s+\{\s*test\s*\}\s+from\s+["']node:test["'];/g, 'import { test } from "vitest";')
    .replace(/import\s+test\s+from\s+["']node:test["'];/g, 'import { test } from "vitest";')
    .replace(/\bt\.after\(/g, "t.onTestFinished(");
  assert.notEqual(converted, original, "Unrecognized runner import: " + path);
  assert.ok(!converted.includes("node:test"), "Unconverted runner reference: " + path);
  await writeFile(path, converted);
}
await mkdir("test-results", { recursive: true });
await writeFile("test-results/vitest-migration.patch", execFileSync("git", ["diff", "--", "tests"], { encoding: "utf8" }));
console.log("Converted unit test files:", names.length);
