import assert from "node:assert/strict";
import { test } from "vitest";
import { monthlyPlanTier, monthlyPlanAppearance } from "@/lib/billing/plan-appearance";

test("named subscriptions use their own visual tier", () => {
  for (const [name, tier] of [["Bronze", "bronze"], ["Plano Prata", "silver"], ["OURO", "gold"], ["Silver", "silver"], ["Gold", "gold"]]) {
    assert.equal(monthlyPlanTier(name), tier);
    assert.equal(monthlyPlanAppearance(name), tier);
  }
});
test("custom names use a neutral public tier and standard violet dashboard appearance", () => {
  for (const name of ["Premium", "Profissional", "Bronzeado", ""]) {
    assert.equal(monthlyPlanTier(name), "standard");
    assert.equal(monthlyPlanAppearance(name), "violet");
  }
});
