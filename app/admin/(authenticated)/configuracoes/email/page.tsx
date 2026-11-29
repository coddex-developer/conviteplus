import Link from "next/link";
import { redirect } from "next/navigation";
import { hasValidAdminSession } from "@/lib/admin-auth";
import { AdminEmailSettingsClient } from "@/components/dashboard/admin-email-settings-client";
import { PageHeader } from "@/components/ui/page-header";

export default async function Page() {
  if (!(await hasValidAdminSession())) redirect("/admin/entrar");
  return <main className="premium-page space-y-5 p-6"><Link href="/admin/configuracoes" className="text-sm underline">Configurações</Link><PageHeader eyebrow="Comunicação" title="E-mail e SMTP" description="Configure remetente, servidor e testes de entrega." /><AdminEmailSettingsClient /></main>;
}
