import { redirect } from "next/navigation";
import { hasValidAdminSession } from "@/lib/admin-auth";
import { PageHeader } from "@/components/ui/page-header";
import { BrandLogoSettings } from "@/components/dashboard/brand-logo-settings";

export default async function Page() {
  if (!(await hasValidAdminSession())) redirect("/admin/entrar");
  return <main className="premium-page space-y-5 p-4 sm:p-6">
    <PageHeader eyebrow="Sistema" title="Identidade visual" description="Gerencie a imagem institucional em um único lugar." />
    <BrandLogoSettings />
  </main>;
}
