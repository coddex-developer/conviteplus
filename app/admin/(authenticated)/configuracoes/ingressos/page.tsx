import { AppPage } from "@/components/ui/app-surfaces";
import Link from "next/link";
import { Suspense } from "react";
import { PageSpinner } from "@/components/ui/page-spinner";
import { redirect } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { hasValidAdminSession } from "@/lib/admin-auth";
import { PageHeader } from "@/components/ui/page-header";
import { ticketSettingsForAdmin } from "@/lib/ticketing/settings";
import { AdminTicketingSettings } from "@/components/dashboard/admin-ticketing-settings";
import TicketCommissionPolicy from "@/components/dashboard/ticket-commission-policy";
import { marketplaceSettings } from "@/lib/ticketing/marketplace";
async function Content() {
  if(!await hasValidAdminSession())redirect("/admin/entrar");
  return <AppPage as="section" className="space-y-6 p-4 sm:p-7">
    <Link href="/admin/configuracoes" className="inline-flex items-center gap-2 rounded-app-sm text-sm font-medium text-app-ink-muted hover:text-app-brand-ink focus-visible:ring-2 focus-visible:ring-app-ring"><ArrowLeft className="size-4" aria-hidden="true"/>Configurações</Link>
    <PageHeader title="Ingressos" description="Gerencie a modalidade, as inscrições e a integração de pagamentos por ambiente."/>
    <AdminTicketingSettings settings={{ ...await ticketSettingsForAdmin(), marketplaceReady: Boolean(await marketplaceSettings()), liveReady: process.env.TICKETING_LIVE_READY === "true" }}/><TicketCommissionPolicy/>
  </AppPage>;
}

export default function Page() {
  return <Suspense fallback={<PageSpinner label="Carregando configurações de ingressos" />}><Content /></Suspense>;
}
