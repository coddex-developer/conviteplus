import Link from "next/link";
import { redirect } from "next/navigation";
import { hasValidAdminSession } from "@/lib/admin-auth";
import { AdminEmailSettingsClient } from "@/components/dashboard/admin-email-settings-client";

export default async function Page() {
  if (!(await hasValidAdminSession())) redirect("/admin/entrar");
  return <main className="mx-auto max-w-5xl space-y-5 p-6"><Link href="/admin/configuracoes" className="text-sm underline">Configurações</Link><h1 className="font-heading text-3xl font-semibold">E-mail e SMTP</h1><AdminEmailSettingsClient /></main>;
}
