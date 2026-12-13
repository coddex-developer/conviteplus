import { BackLink } from "@/components/ui/back-link";
import { AppPage } from "@/components/ui/app-surfaces";
import RevokeSessions from "@/components/auth/revoke-sessions";
import { redirect } from "next/navigation";
import { AdminSettingsClient } from "@/components/dashboard/admin-settings-client";
import { hasValidAdminSession } from "@/lib/admin-auth";
import { PageHeader } from "@/components/ui/page-header";

export default async function Page() {
  if (!(await hasValidAdminSession())) redirect("/admin/entrar");
  return <AppPage as="main" className="mx-auto w-full max-w-4xl space-y-5 px-3 py-4 sm:px-6 sm:py-6">
    <BackLink href="/admin/configuracoes">Voltar aos ajustes</BackLink>
    <PageHeader title="Perfil administrativo" description="Atualize as informações de contato e identificação da administração." />
    <AdminSettingsClient />
  <RevokeSessions role="admin"/>
  </AppPage>;
}
