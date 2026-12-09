import { AppPage } from "@/components/ui/app-surfaces";
import Link from "next/link";
import { redirect } from "next/navigation";
import { hasValidAdminSession } from "@/lib/admin-auth";
import { AdminCloudinarySettingsClient } from "@/components/dashboard/admin-cloudinary-settings-client";
import { PageHeader } from "@/components/ui/page-header";

export default async function Page() {
  if (!(await hasValidAdminSession())) redirect("/admin/entrar");
  return <AppPage as="main" className="space-y-5 p-6"><Link href="/admin/configuracoes" className="text-sm underline">Configurações</Link><PageHeader eyebrow="Sistema" title="Integrações" description="Gerencie armazenamento e provedores externos." /><AdminCloudinarySettingsClient /></AppPage>;
}
