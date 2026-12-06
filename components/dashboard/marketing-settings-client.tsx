import Link from "next/link";
import { MarketingProviderLogo } from "@/components/dashboard/marketing-provider-logo";
import { providerInfo } from "@/components/dashboard/marketing-provider-info";
import type { MarketingProvider, ProviderSettings } from "@/lib/marketing-settings";

export function MarketingSettingsClient({ google, meta }: { google: ProviderSettings; meta: ProviderSettings }) {
  const entries: { provider: MarketingProvider; settings: ProviderSettings }[] = [{ provider: "google-ads", settings: google }, { provider: "meta-pixel", settings: meta }];
  return <div className="grid gap-4 lg:grid-cols-2">
    {entries.map(({ provider, settings }) => {
      const info = providerInfo[provider];
      return <article key={provider} className="space-y-4 rounded-app-xl border border-app-line bg-app-surface p-5">
        <div className="flex items-center gap-3"><MarketingProviderLogo provider={provider} /><div className="min-w-0 flex-1"><h2 className="font-heading text-lg font-semibold">{info.name}</h2><p className="text-xs text-app-ink-muted">{info.subtitle}</p></div></div>
        <p className="text-sm text-app-ink-muted">{info.description}</p>
        <p className="text-sm font-semibold">{!settings.id ? "Não configurado" : settings.enabled ? "Configurado · ativo" : settings.verifiedAt ? "Configurado · desativado" : "Configurado · aguardando validação"}</p>
        <Link href={"/admin/marketing/" + provider} className="inline-flex min-h-10 items-center rounded-full border border-app-line px-4 text-sm font-semibold text-app-brand-ink hover:bg-app-brand-soft">{settings.id ? "Gerenciar integração" : "Configurar integração"}</Link>
      </article>;
    })}
  </div>;
}
