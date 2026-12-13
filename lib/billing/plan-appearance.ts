/** Visual identity only. Never use these values for pricing or entitlements. */
export type PlanTier = "bronze" | "silver" | "gold" | "standard";
export type PlanAppearance = Exclude<PlanTier, "standard"> | "violet";

export function monthlyPlanTier(name: string): PlanTier {
  const normalized = name.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  if (/\bbronze\b/.test(normalized)) return "bronze";
  if (/\b(prata|silver)\b/.test(normalized)) return "silver";
  if (/\b(ouro|gold)\b/.test(normalized)) return "gold";
  return "standard";
}

export function monthlyPlanAppearance(name: string): PlanAppearance {
  const tier = monthlyPlanTier(name);
  return tier === "standard" ? "violet" : tier;
}
