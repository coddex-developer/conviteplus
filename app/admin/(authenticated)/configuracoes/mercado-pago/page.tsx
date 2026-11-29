import Link from "next/link";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { MercadoPagoSettings } from "@/components/dashboard/mercado-pago-settings";
import { hasValidAdminSession } from "@/lib/admin-auth";
import { formatDateTimeInTimeZone } from "@/lib/timezone";
import MercadoPagoSettingsDB from "@/models/MercadoPagoSettingsDB";
import { PageHeader } from "@/components/ui/page-header";

async function Settings() {
  if (!(await hasValidAdminSession())) redirect("/admin/entrar");
  const rows = await MercadoPagoSettingsDB.find().select("mode checkedAt").lean();
  return <div className="grid items-start gap-4 sm:grid-cols-2">
    {(["test", "production"] as const).map((mode) => {
      const settings = rows.find((item) => item.mode === mode);
      return <MercadoPagoSettings key={mode} mode={mode} checkedAt={settings ? formatDateTimeInTimeZone(settings.checkedAt) : undefined} />;
    })}
  </div>;
}

export default function Page() {
  return <section className="premium-page space-y-5 p-6">
    <Link href="/admin/configuracoes" className="text-sm underline">Configurações</Link>
    <PageHeader eyebrow="Integrações" title="Mercado Pago" description="Configure credenciais de teste e produção." />
    <div className="rounded-[1.25rem] border border-app-line bg-app-surface p-4 text-sm">
      <p className="font-semibold">URL correta do webhook de teste</p>
      <code className="mt-2 block break-all rounded-app-md bg-app-surface-muted px-3 py-2">https://conviteplus.online/api/mercado-pago/webhook/test</code>
      <p className="mt-2 text-app-ink-muted">Use sem barra final. Para produção, use <code>/api/mercado-pago/webhook/production</code>.</p>
    </div>
    <Suspense fallback={<p role="status">Carregando configurações…</p>}><Settings /></Suspense>
  </section>;
}
