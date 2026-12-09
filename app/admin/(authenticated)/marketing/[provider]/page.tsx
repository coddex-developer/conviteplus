import { AppPage } from "@/components/ui/app-surfaces";
import { Suspense } from "react";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { hasValidAdminSession } from "@/lib/admin-auth";
import { isMarketingProvider, readProviderSettings } from "@/lib/marketing-settings";
import { MarketingProviderClient } from "@/components/dashboard/marketing-provider-client";
import { providerInfo } from "@/components/dashboard/marketing-provider-info";
import { PageHeader } from "@/components/ui/page-header";
import { PageSpinner } from "@/components/ui/page-spinner";

async function Settings({ params }: { params: Promise<{ provider: string }> }) {
  if (!(await hasValidAdminSession())) redirect("/admin/entrar");
  const { provider } = await params;
  if (!isMarketingProvider(provider)) notFound();
  const info = providerInfo[provider];
  const initial = await readProviderSettings(provider).catch(() => null);
  return <AppPage as="main" className="mx-auto max-w-4xl space-y-5 p-4 sm:p-7">
    <Link href="/admin/marketing" className="text-sm font-semibold text-app-brand-ink hover:underline">← Voltar para marketing</Link>
    <PageHeader eyebrow="Marketing / Integrações" title={info.name} description={info.description} />
    {initial ? <MarketingProviderClient provider={provider} initial={initial} /> : <p role="alert">Não foi possível carregar a integração.</p>}
  </AppPage>;
}
export default function ProviderPage({ params }: { params: Promise<{ provider: string }> }) {
  return <Suspense fallback={<PageSpinner label="Carregando integração" />}><Settings params={params} /></Suspense>;
}
