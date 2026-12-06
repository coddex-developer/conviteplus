import Image from "next/image";
import { providerInfo } from "@/components/dashboard/marketing-provider-info";
import type { MarketingProvider } from "@/lib/marketing-settings";

export function MarketingProviderLogo({ provider }: { provider: MarketingProvider }) {
  const info = providerInfo[provider];
  return <span className="grid size-14 shrink-0 place-items-center rounded-xl border border-app-line bg-white">
    <Image src={info.logo} alt="" width={38} height={38} unoptimized className="size-9 object-contain" referrerPolicy="no-referrer" />
  </span>;
}
