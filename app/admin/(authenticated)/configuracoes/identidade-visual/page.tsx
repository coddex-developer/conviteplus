import { AppPage } from "@/components/ui/app-surfaces";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { redirect } from "next/navigation";
import { hasValidAdminSession } from "@/lib/admin-auth";
import { PageHeader } from "@/components/ui/page-header";
import { BrandLogoSettings } from "@/components/dashboard/brand-logo-settings";

export default async function Page() {
  if (!(await hasValidAdminSession())) redirect("/admin/entrar");
  return <AppPage as="main" className="mx-auto w-full max-w-4xl space-y-5 px-3 py-4 sm:px-6 sm:py-6">
    <Link href="/admin/configuracoes" className="inline-flex min-h-10 items-center gap-2 text-sm font-medium text-app-brand-ink hover:underline"><ArrowLeft aria-hidden="true" className="size-4" /> Voltar aos ajustes</Link>
    <PageHeader eyebrow="Sistema" title="Identidade visual" description="Gerencie a imagem institucional em um único lugar." />
    <BrandLogoSettings />
  </AppPage>;
}
