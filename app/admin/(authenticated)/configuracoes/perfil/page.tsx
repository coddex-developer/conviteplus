import { AppPage } from "@/components/ui/app-surfaces";
import Link from "next/link";
import RevokeSessions from "@/components/auth/revoke-sessions";
import { redirect } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { AdminSettingsClient } from "@/components/dashboard/admin-settings-client";
import { hasValidAdminSession } from "@/lib/admin-auth";
import { PageHeader } from "@/components/ui/page-header";

export default async function Page() {
  if (!(await hasValidAdminSession())) redirect("/admin/entrar");
  return <AppPage as="main" className="mx-auto w-full max-w-4xl space-y-5 px-3 py-4 sm:px-6 sm:py-6">
    <Link href="/admin/configuracoes" className="inline-flex min-h-10 items-center gap-2 text-sm font-medium text-app-brand-ink hover:underline">
      <ArrowLeft aria-hidden="true" className="size-4" /> Voltar aos ajustes
    </Link>
    <PageHeader eyebrow="Conta" title="Perfil administrativo" description="Atualize as informações de contato e identificação da administração." />
    <AdminSettingsClient />
  <RevokeSessions role="admin"/>
  </AppPage>;
}
