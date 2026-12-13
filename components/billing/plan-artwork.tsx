import Image from "next/image";
import { monthlyPlanTier } from "@/lib/billing/plan-appearance";
import { PremiumCrown } from "@/components/ui/premium-crown";

/** Local decorative artwork shared with the public catalog. */
export function PlanArtwork({ name, size = 88, className = "", label }: {
  name: string;
  size?: number;
  className?: string;
  label?: string;
}) {
  const tier = monthlyPlanTier(name);
  if (tier === "standard") return <PremiumCrown size={size} className={className} label={label} />;
  return <Image src={`/images/brand/plan-${tier}.svg`} alt={label ?? ""} width={size} height={Math.round(size * 200 / 256)} unoptimized className={`h-auto object-contain ${className}`} />;
}
