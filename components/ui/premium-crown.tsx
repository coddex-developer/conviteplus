import Image from "next/image";

/** Shared ConvitePlus Premium artwork. Decorative unless a standalone label is supplied. */
export function PremiumCrown({ size = 32, className = "", label }: { size?: number; className?: string; label?: string }) {
  return <Image src="/images/brand/premium-crown.webp" alt={label ?? ""} width={size} height={Math.round(size * 62 / 96)} unoptimized className={`object-contain ${className}`} />;
}
