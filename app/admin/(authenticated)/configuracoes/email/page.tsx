import { AppPage } from "@/components/ui/app-surfaces";
import Link from "next/link";
import { redirect } from "next/navigation";
import { hasValidAdminSession } from "@/lib/admin-auth";
import { AdminEmailSettingsClient } from "@/components/dashboard/admin-email-settings-client";
import { listFeatures } from "@/lib/feature-flags";
import { AdminFeatureControls } from "@/components/dashboard/admin-feature-controls";
import { PageHeader } from "@/components/ui/page-header";
import { getSmtpSettings } from "@/lib/admin-settings";
import { isSmtpConfigured } from "@/lib/smtp";

export default async function Page() {
  if (!(await hasValidAdminSession())) redirect("/admin/entrar");
  const [features, smtp] = await Promise.all([listFeatures(), getSmtpSettings()]);
  return <AppPage as="main" className="space-y-5 p-6"><Link href="/admin/configuracoes" className="text-sm underline">Configurações</Link><PageHeader eyebrow="Comunicação" title="E-mail e SMTP" description="Configure remetente, servidor e testes de entrega." /><AdminEmailSettingsClient />
    <section className="space-y-3" aria-labelledby="email-feature-heading">
      <h2 id="email-feature-heading" className="font-heading text-lg font-semibold">Lembretes e avisos</h2>
      <p className="text-sm text-app-ink-muted">Controle os tipos de comunicação independentemente da conexão SMTP.</p>
      <AdminFeatureControls features={features.filter(feature => feature.key === "emailReminders" || feature.key === "emailBroadcasts").map(feature => ({ ...feature, dependency: { ready: smtp.enabled && isSmtpConfigured(smtp), detail: "A ativação exige um transporte SMTP configurado e habilitado. Aceitação pelo servidor não confirma entrega ao destinatário.", href: "/admin/configuracoes/email", action: "Conferir SMTP" } }))} />
    </section>
  </AppPage>;
}
