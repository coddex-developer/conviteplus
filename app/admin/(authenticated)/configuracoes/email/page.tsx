import { AppPage } from "@/components/ui/app-surfaces";
import Link from "next/link";
import { redirect } from "next/navigation";
import { hasValidAdminSession } from "@/lib/admin-auth";
import { AdminEmailSettingsClient } from "@/components/dashboard/admin-email-settings-client";
import { listFeatures } from "@/lib/feature-flags";
import { AdminFeatureControls } from "@/components/dashboard/admin-feature-controls";
import { PageHeader } from "@/components/ui/page-header";

export default async function Page() {
  if (!(await hasValidAdminSession())) redirect("/admin/entrar");
  return <AppPage as="main" className="space-y-5 p-6"><Link href="/admin/configuracoes" className="text-sm underline">Configurações</Link><PageHeader eyebrow="Comunicação" title="E-mail e SMTP" description="Configure remetente, servidor e testes de entrega." /><AdminEmailSettingsClient />
    <section className="space-y-3" aria-labelledby="email-feature-heading">
      <h2 id="email-feature-heading" className="font-heading text-lg font-semibold">Lembretes e avisos</h2>
      <p className="text-sm text-app-ink-muted">Controle os tipos de comunicação independentemente da conexão SMTP.</p>
      <AdminFeatureControls features={(await listFeatures()).filter(feature => feature.key === "emailReminders" || feature.key === "emailBroadcasts")} />
    </section>
  </AppPage>;
}
