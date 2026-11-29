import Link from "next/link";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { MercadoPagoSettings } from "@/components/dashboard/mercado-pago-settings";
import { hasValidAdminSession } from "@/lib/admin-auth";
import { formatDateTimeInTimeZone } from "@/lib/timezone";
import MercadoPagoSettingsDB from "@/models/MercadoPagoSettingsDB";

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
  return <section className="mx-auto max-w-5xl space-y-5 p-6">
    <Link href="/admin/configuracoes" className="text-sm underline">Configurações</Link>
    <h1 className="font-heading text-3xl font-semibold">Mercado Pago</h1>
    <p className="text-sm text-app-ink-muted">No Mercado Pago, aponte o webhook de teste para <code>/api/mercado-pago/webhook/test</code> no domínio HTTPS de homologação.</p>
    <Suspense fallback={<p role="status">Carregando configurações…</p>}><Settings /></Suspense>
  </section>;
}
