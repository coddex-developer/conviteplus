import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { hasValidAdminSession } from "@/lib/admin-auth";
import { PageHeader } from "@/components/ui/page-header";
import { ticketSettingsForAdmin } from "@/lib/ticketing/settings";
import { AdminTicketingSettings } from "@/components/dashboard/admin-ticketing-settings";
export default async function Page() {
  if(!await hasValidAdminSession())redirect("/admin/entrar");
  return <section className="premium-page space-y-6 p-4 sm:p-7">
    <Link href="/admin/configuracoes" className="inline-flex items-center gap-2 rounded-app-sm text-sm font-medium text-app-ink-muted hover:text-app-brand-ink focus-visible:ring-2 focus-visible:ring-app-ring"><ArrowLeft className="size-4" aria-hidden="true"/>Configurações</Link>
    <PageHeader title="Ingressos" description="Gerencie a modalidade, as inscrições e a integração de pagamentos em homologação."/>
    <AdminTicketingSettings settings={await ticketSettingsForAdmin()}/>
  </section>;
}
