import Image from "next/image";

/** Shared artwork for credits, not a currency exchange or payment method. */
export function CreditCoins({ size = 32, className = "", label }: { size?: number; className?: string; label?: string }) {
  return <Image src="/images/brand/credit-coins.webp" width={size} height={Math.round(size * 89 / 96)} alt={label ?? ""} unoptimized className={`object-contain ${className}`} />;
}
