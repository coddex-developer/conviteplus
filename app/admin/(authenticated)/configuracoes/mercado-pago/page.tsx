import { AppPage } from "@/components/ui/app-surfaces";
import { ArrowLeft, ExternalLink } from "lucide-react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { MercadoPagoSettings } from "@/components/dashboard/mercado-pago-settings";
import { buttonVariants } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/page-header";
import { PageSpinner } from "@/components/ui/page-spinner";
import { hasValidAdminSession } from "@/lib/admin-auth";
import { getAdminSettingsRecord } from "@/lib/admin-settings";
import { mercadoPagoActiveMode, mercadoPagoCheckoutOrigin } from "@/lib/mercado-pago";
import MercadoPagoSettingsDB from "@/models/MercadoPagoSettingsDB";

async function Settings() {
  if (!(await hasValidAdminSession())) redirect("/admin/entrar");

  const [rows, globalSettings] = await Promise.all([
    MercadoPagoSettingsDB.find()
      .select("mode collectorId testSeller checkedAt firstSignedWebhookAt")
      .lean(),
    getAdminSettingsRecord(),
  ]);
  const settings = Object.fromEntries(rows.map((row) => [row.mode, {
    collectorId: row.collectorId,
    testSeller: row.testSeller,
    checkedAt: row.checkedAt?.toISOString(),
    firstSignedWebhookAt: row.firstSignedWebhookAt?.toISOString(),
  }]));

  return (
    <MercadoPagoSettings
      activeMode={await mercadoPagoActiveMode()}
      testModeEnabled={globalSettings?.mercadoPagoTestMode === true}
      origin={mercadoPagoCheckoutOrigin()}
      settings={settings}
    />
  );
}

export default function Page() {
  return (
    <AppPage as="section" className="space-y-6 p-4 sm:p-7">
      <Link
        href="/admin/configuracoes"
        className="inline-flex items-center gap-2 rounded-app-sm text-sm font-medium text-app-ink-muted outline-none hover:text-app-brand-ink focus-visible:ring-2 focus-visible:ring-app-ring"
      >
        <ArrowLeft aria-hidden="true" className="size-4" />
        Configurações
      </Link>

      <PageHeader
        title="Mercado Pago"
        description="Gerencie as credenciais do checkout e as notificações de pagamentos e assinaturas."
        actions={
          <a
            href="https://www.mercadopago.com.br/developers/panel/app"
            target="_blank"
            rel="noopener noreferrer"
            className={buttonVariants({ variant: "outline", size: "lg" })}
          >
            Suas integrações
            <ExternalLink aria-hidden="true" />
          </a>
        }
      />

      <Suspense fallback={
        <PageSpinner mode="section" label="Carregando configurações do Mercado Pago" />
      }>
        <Settings />
      </Suspense>
    </AppPage>
  );
}
