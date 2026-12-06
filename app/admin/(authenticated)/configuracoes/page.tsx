import Link from "next/link";
import { redirect } from "next/navigation";
import { ChevronRight, CreditCard, History, Mail, Megaphone, Palette, Plug, ShieldCheck, SlidersHorizontal, UserRound, type LucideIcon } from "lucide-react";
import { hasValidAdminSession } from "@/lib/admin-auth";
import { PageHeader } from "@/components/ui/page-header";

type Setting = { href: string; title: string; description: string; icon: LucideIcon };
const groups: { title: string; items: Setting[] }[] = [
  { title: "Plataforma", items: [
    { href: "/admin/configuracoes/identidade-visual", title: "Identidade visual", description: "Logo e imagem institucional em toda a plataforma.", icon: Palette },
    { href: "/admin/configuracoes/funcionalidades", title: "Funcionalidades", description: "Gerencie os recursos disponíveis no sistema.", icon: SlidersHorizontal },
  ] },
  { title: "Integrações e pagamentos", items: [
    { href: "/admin/configuracoes/oauth", title: "Google OAuth", description: "Configure o acesso com a conta Google.", icon: ShieldCheck },
    { href: "/admin/configuracoes/integracoes", title: "Integrações", description: "Cloudinary e serviços externos.", icon: Plug },
    { href: "/admin/configuracoes/mercado-pago", title: "Mercado Pago", description: "Credenciais e ambiente de pagamentos.", icon: CreditCard },
    { href: "/admin/marketing", title: "Publicidade e remarketing", description: "Google Ads, Meta Pixel e campanhas.", icon: Megaphone },
  ] },
  { title: "Comunicação", items: [
    { href: "/admin/configuracoes/email", title: "E-mail e SMTP", description: "Configure o envio de mensagens da plataforma.", icon: Mail },
    { href: "/admin/notificacoes/emails", title: "Histórico de e-mails", description: "Consulte os envios e seus respectivos status.", icon: History },
  ] },
  { title: "Conta", items: [
    { href: "/admin/configuracoes/perfil", title: "Perfil administrativo", description: "Nome de exibição, e-mail e telefone de contato.", icon: UserRound },
  ] },
];

const targets: Record<string, string> = {
  oauth: "/admin/configuracoes/oauth",
  email: "/admin/configuracoes/email",
  cloudinary: "/admin/configuracoes/integracoes",
  notifications: "/admin/notificacoes/emails",
  profile: "/admin/configuracoes/perfil",
};

function SettingsRow({ href, title, description, icon: Icon }: Setting) {
  return <Link href={href} className="group flex min-h-[76px] items-center gap-3 px-3 py-3.5 transition-colors hover:bg-app-surface-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-app-ring sm:gap-4 sm:px-5">
    <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-app-brand-soft text-app-brand-ink sm:size-11">
      <Icon aria-hidden="true" className="size-5" />
    </span>
    <span className="min-w-0 flex-1">
      <span className="block text-sm font-semibold text-app-ink sm:text-base">{title}</span>
      <span className="mt-0.5 block text-xs leading-relaxed text-app-ink-muted sm:text-sm">{description}</span>
    </span>
    <ChevronRight aria-hidden="true" className="size-5 shrink-0 text-app-ink-muted transition-transform motion-safe:group-hover:translate-x-0.5" />
  </Link>;
}

export default async function Page({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  if (!(await hasValidAdminSession())) redirect("/admin/entrar");
  const { tab } = await searchParams;
  if (tab && Object.hasOwn(targets, tab)) redirect(targets[tab]);
  return <main className="premium-page mx-auto w-full max-w-4xl space-y-6 px-3 py-4 sm:px-6 sm:py-6">
    <PageHeader eyebrow="Sistema" title="Configurações" description="Personalize e gerencie a plataforma em um único lugar." />
    <nav aria-label="Categorias de configuração" className="space-y-5">
      {groups.map((group, index) => <section key={group.title} aria-labelledby={`settings-group-${index}`} className="space-y-2">
        <h2 id={`settings-group-${index}`} className="px-1 text-xs font-semibold uppercase tracking-wide text-app-ink-muted">{group.title}</h2>
        <div className="divide-y divide-app-line overflow-hidden rounded-app-xl border border-app-line bg-app-surface shadow-app-xs">
          {group.items.map(item => <SettingsRow key={item.href} {...item} />)}
        </div>
      </section>)}
    </nav>
  </main>;
}
