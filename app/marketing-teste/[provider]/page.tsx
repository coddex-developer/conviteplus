import { requestTimeMs } from "@/lib/server-request-time";
import type { Metadata } from "next";
import { Suspense } from "react";
import { notFound, redirect } from "next/navigation";
import { hasValidAdminSession } from "@/lib/admin-auth";
import { isMarketingProvider, readProviderSettings, testWindowMs } from "@/lib/marketing-settings";
import { providerInfo } from "@/components/dashboard/marketing-provider-info";
import { MarketingTestClient } from "@/components/dashboard/marketing-test-client";
import { PageSpinner } from "@/components/ui/page-spinner";

export const metadata: Metadata = { title: "Teste de integração | ConvitePlus", robots: { index: false, follow: false }, referrer: "no-referrer" };

async function Test({ params }: { params: Promise<{ provider: string }> }) {
  if (!(await hasValidAdminSession())) redirect("/admin/entrar");
  const { provider } = await params;
  if (!isMarketingProvider(provider)) notFound();
  const settings = await readProviderSettings(provider);
  const started = settings.testStartedAt ? Date.parse(settings.testStartedAt) : 0;
  const expiresAt = started + testWindowMs;
  const now = await requestTimeMs();
  return <main className="mx-auto max-w-xl space-y-4 p-6">
    <h1 className="font-heading text-2xl font-semibold">Teste: {providerInfo[provider].name}</h1>
    {!settings.id || started > now || expiresAt < now ? <p>Não há teste válido. Volte ao administrador para preparar um novo teste.</p> :
      <MarketingTestClient provider={provider} id={settings.id} expiresAt={expiresAt} />}
  </main>;
}
export default function TestPage({ params }: { params: Promise<{ provider: string }> }) {
  return <Suspense fallback={<PageSpinner label="Verificando teste" />}><Test params={params} /></Suspense>;
}
