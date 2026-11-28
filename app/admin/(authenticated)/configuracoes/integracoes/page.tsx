import Link from "next/link";
import { redirect } from "next/navigation";
import { hasValidAdminSession } from "@/lib/admin-auth";
import { AdminCloudinarySettingsClient } from "@/components/dashboard/admin-cloudinary-settings-client";

export default async function Page() {
  if (!(await hasValidAdminSession())) redirect("/admin/entrar");
  return <main className="mx-auto max-w-5xl space-y-5 p-6"><Link href="/admin/configuracoes" className="text-sm underline">Configurações</Link><h1 className="font-heading text-3xl font-semibold">Integrações</h1><AdminCloudinarySettingsClient /></main>;
}
