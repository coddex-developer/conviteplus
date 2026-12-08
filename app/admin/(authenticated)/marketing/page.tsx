import { AppPage } from "@/components/ui/app-surfaces";
import Link from "next/link";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { hasValidAdminSession } from "@/lib/admin-auth";
import { readProviderSettings } from "@/lib/marketing-settings";
import { publicSiteOrigin } from "@/lib/public-site-seo";
import { MarketingSettingsClient } from "@/components/dashboard/marketing-settings-client";
import { CampaignLinkBuilder } from "@/components/dashboard/campaign-link-builder";
import { PageHeader } from "@/components/ui/page-header";
import { PageSpinner } from "@/components/ui/page-spinner";

async function Settings() {
  if (!(await hasValidAdminSession())) redirect("/admin/entrar");
  const settings = await Promise.all([readProviderSettings("google-ads"), readProviderSettings("meta-pixel")]).catch(() => null);
  return <AppPage as="main" className="mx-auto max-w-6xl space-y-5 p-4 sm:p-7">
    <PageHeader eyebrow="Marketing" title="Publicidade e remarketing" description="Gerencie os rastreadores de publicidade e a divulgação do ConvitePlus." />
    <Link className="inline-flex min-h-11 items-center font-semibold text-app-brand-ink underline" href="/admin/marketing/audiencia">Consultar audiência e aquisição</Link>
    {settings ? <MarketingSettingsClient google={settings[0]} meta={settings[1]} /> : <p role="alert">Não foi possível carregar as configurações. Atualize a página.</p>}
    <section id="campanhas" className="rounded-app-xl border border-app-line bg-app-surface p-5">
      <h2 className="font-heading text-lg font-semibold">Campanhas</h2>
      <p className="text-sm text-app-ink-muted">Crie públicos de visitantes e configure orçamento e anúncios nas plataformas. Nenhuma campanha é publicada ou cobrada automaticamente por este painel.</p>
      <CampaignLinkBuilder origin={publicSiteOrigin()} />
    </section>
  </AppPage>;
}
export default function MarketingPage() {
  return <Suspense fallback={<PageSpinner label="Carregando marketing" />}><Settings /></Suspense>;
}
