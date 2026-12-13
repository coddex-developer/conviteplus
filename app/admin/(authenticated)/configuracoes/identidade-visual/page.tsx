import { BackLink } from "@/components/ui/back-link";
import { AppPage } from "@/components/ui/app-surfaces";
import { redirect } from "next/navigation";
import { hasValidAdminSession } from "@/lib/admin-auth";
import { PageHeader } from "@/components/ui/page-header";
import { BrandLogoSettings } from "@/components/dashboard/brand-logo-settings";

export default async function Page() {
  if (!(await hasValidAdminSession())) redirect("/admin/entrar");
  return <AppPage as="main" className="mx-auto w-full max-w-4xl space-y-5 px-3 py-4 sm:px-6 sm:py-6">
    <BackLink href="/admin/configuracoes">Voltar aos ajustes</BackLink>
    <PageHeader title="Identidade visual" description="Gerencie a imagem institucional em um único lugar." />
    <BrandLogoSettings />
  </AppPage>;
}
