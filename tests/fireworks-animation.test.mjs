import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import ts from "typescript";

const source = readFileSync(new URL("../lib/fireworks-animation.ts", import.meta.url), "utf8");
const { outputText } = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } });
const mod = { exports: {} };
Function("module", "exports", outputText)(mod, mod.exports);
const { FIREWORK_LAUNCHES, FIREWORK_ASCENT_MS, FIREWORK_BURST_MS, FIREWORKS_DURATION_MS, rocketPoint, sparkPoint } = mod.exports;

test("every rocket rises from below the viewport to its explosion point", () => {
  for (const launch of FIREWORK_LAUNCHES) {
    const start = rocketPoint(launch, 0, 390, 844);
    const middle = rocketPoint(launch, .5, 390, 844);
    const end = rocketPoint(launch, 1, 390, 844);
    assert.ok(start.y > 844 && start.y > middle.y && middle.y > end.y);
    assert.ok(end.y < 844 * .5 && end.x >= 0 && end.x <= 390);
    assert.ok(launch.start + FIREWORK_ASCENT_MS + FIREWORK_BURST_MS <= FIREWORKS_DURATION_MS);
  }
});
test("burst particles spread radially, decelerate and fall", () => {
  assert.deepEqual(sparkPoint(0, 100, 0), { x: 0, y: 0 });
  const early = sparkPoint(0, 100, .25);
  const middle = sparkPoint(0, 100, .5);
  const late = sparkPoint(0, 100, 1);
  assert.ok(early.x < middle.x && middle.x < late.x);
  assert.ok(late.x - middle.x < middle.x);
  assert.ok(late.y > middle.y);
  assert.ok(sparkPoint(Math.PI, 100, 1).x < 0);
});
