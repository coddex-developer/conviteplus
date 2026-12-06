import Link from "next/link";
import { redirect } from "next/navigation";
import { AdminSettingsClient } from "@/components/dashboard/admin-settings-client";
import { hasValidAdminSession } from "@/lib/admin-auth";
import { PageHeader } from "@/components/ui/page-header";

const sections = [
  ["/admin/configuracoes/oauth", "Google OAuth"],
  ["/admin/configuracoes/email", "E-mail e SMTP"],
  ["/admin/configuracoes/integracoes", "Integrações"],
  ["/admin/configuracoes/funcionalidades", "Funcionalidades"],
  ["/admin/notificacoes/emails", "Histórico de e-mails"],
  ["/admin/configuracoes/mercado-pago", "Mercado Pago"],
  ["/admin/marketing", "Publicidade e remarketing"],
  ["/admin/configuracoes/identidade-visual", "Identidade visual"],
];

export default async function Page({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  if (!(await hasValidAdminSession())) redirect("/admin/entrar");
  const { tab } = await searchParams;
  const targets: Record<string, string> = { oauth: sections[0][0], email: sections[1][0], cloudinary: sections[2][0], notifications: sections[4][0] };
  if (tab && Object.hasOwn(targets, tab)) redirect(targets[tab]);
  return <main className="premium-page space-y-5 p-6">
    <PageHeader eyebrow="Sistema" title="Configurações" description="Configure integrações, comunicações e comportamentos da plataforma." />
    <nav aria-label="Categorias de configuração" className="grid gap-3 sm:grid-cols-2">
      {sections.map(([href, title]) => <Link key={href} href={href} className="rounded-app-xl border border-app-line bg-app-surface p-4 font-medium hover:border-app-brand">{title}</Link>)}
    </nav>
    <AdminSettingsClient />
  </main>;
}
