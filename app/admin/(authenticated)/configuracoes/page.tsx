import { AppPage } from "@/components/ui/app-surfaces";
import Link from "next/link";
import Image from "next/image";
import { redirect } from "next/navigation";
import { ChevronRight, History, Mail, Ticket, UserRound, type LucideIcon } from "lucide-react";
import { BrandLogo } from "@/components/brand-logo";
import { providerInfo } from "@/components/dashboard/marketing-provider-info";
import { hasValidAdminSession } from "@/lib/admin-auth";
import { PageHeader } from "@/components/ui/page-header";

type SettingMark = { kind: "icon"; icon: LucideIcon } | { kind: "brand"; asset: "google" | "cloudinary" | "mercadopago" } | { kind: "marketing" } | { kind: "platform" };
type Setting = { href: string; title: string; subtitle: string; description: string; action: string; mark: SettingMark };

const groups: { title: string; items: Setting[] }[] = [
  { title: "Plataforma", items: [
    { href: "/admin/prontidao", title: "Prontidão para produção", subtitle: "Segurança e operação", description: "Consulte verificações, acessos administrativos e alertas da portaria.", action: "Conferir prontidão", mark: { kind: "icon", icon: History } },
    { href: "/admin/configuracoes/ingressos", title: "Ingressos", subtitle: "Modalidade, pagamentos e homologação", description: "Gerencie a disponibilidade dos ingressos, comissão e credenciais do Marketplace de testes.", action: "Configurar ingressos", mark: { kind: "icon", icon: Ticket } },
    { href: "/admin/configuracoes/identidade-visual", title: "Identidade visual", subtitle: "Marca da plataforma", description: "Personalize a logo exibida nas páginas, nos painéis, nos acessos e nos e-mails do ConvitePlus.", action: "Gerenciar identidade visual", mark: { kind: "platform" } },
  ] },
  { title: "Integrações e pagamentos", items: [
    { href: "/admin/configuracoes/oauth", title: "Google OAuth", subtitle: "Autenticação com Google", description: "Configure as credenciais e gerencie o acesso pela conta Google.", action: "Gerenciar integração", mark: { kind: "brand", asset: "google" } },
    { href: "/admin/configuracoes/integracoes", title: "Cloudinary", subtitle: "Integrações · armazenamento de imagens", description: "Configure a conexão usada para armazenar e gerenciar as imagens do sistema.", action: "Gerenciar integração", mark: { kind: "brand", asset: "cloudinary" } },
    { href: "/admin/configuracoes/mercado-pago", title: "Mercado Pago", subtitle: "Pagamentos e assinaturas", description: "Gerencie as credenciais e os ambientes de pagamento da plataforma.", action: "Gerenciar integração", mark: { kind: "brand", asset: "mercadopago" } },
    { href: "/admin/marketing", title: "Publicidade e remarketing", subtitle: "Google Ads · Facebook · Instagram", description: "Configure as integrações de publicidade e acompanhe os recursos de divulgação do ConvitePlus.", action: "Gerenciar publicidade", mark: { kind: "marketing" } },
  ] },
  { title: "Comunicação", items: [
    { href: "/admin/configuracoes/email", title: "E-mail e SMTP", subtitle: "Envio de mensagens", description: "Configure o servidor de e-mail e as preferências de envio de mensagens da plataforma.", action: "Configurar e-mail", mark: { kind: "icon", icon: Mail } },
    { href: "/admin/notificacoes/emails", title: "Histórico de e-mails", subtitle: "Acompanhamento de envios", description: "Consulte o resultado registrado dos envios. Aceitação pelo SMTP não comprova entrega ao destinatário.", action: "Consultar histórico", mark: { kind: "icon", icon: History } },
  ] },
  { title: "Conta", items: [
    { href: "/admin/configuracoes/perfil", title: "Perfil administrativo", subtitle: "Informações da administração", description: "Atualize seu nome de exibição, e-mail e telefone de contato.", action: "Editar perfil", mark: { kind: "icon", icon: UserRound } },
  ] },
];

const targets: Record<string, string> = {
  oauth: "/admin/configuracoes/oauth",
  email: "/admin/configuracoes/email",
  cloudinary: "/admin/configuracoes/integracoes",
  notifications: "/admin/notificacoes/emails",
  profile: "/admin/configuracoes/perfil",
};

function SettingsMark({ mark }: { mark: SettingMark }) {
  const frame = "grid size-14 shrink-0 place-items-center rounded-xl border border-app-line";
  if (mark.kind === "icon") {
    const Icon = mark.icon;
    return <span className={frame + " bg-app-brand-soft text-app-brand-ink"}><Icon aria-hidden="true" className="size-7" strokeWidth={1.7} /></span>;
  }
  if (mark.kind === "platform") return <span className={frame + " bg-white"}><BrandLogo width={38} height={38} icon alt="" className="size-9" /></span>;
  if (mark.kind === "marketing") return <span aria-hidden="true" className={frame + " bg-white"}>
    <span className="flex items-center justify-center gap-1">
      <Image src={providerInfo["google-ads"].logo} alt="" width={21} height={25} unoptimized referrerPolicy="no-referrer" className="size-5 object-contain" />
      <Image src={providerInfo["meta-pixel"].logo} alt="" width={23} height={25} unoptimized referrerPolicy="no-referrer" className="size-[23px] object-contain" />
    </span>
  </span>;
  return <span className={frame + " bg-white"}><Image src={"/images/settings/" + mark.asset + ".svg"} alt="" width={38} height={38} unoptimized className="size-9 object-contain" /></span>;
}

function SettingsCard({ href, title, subtitle, description, action, mark }: Setting) {
  return <article className="space-y-3 rounded-app-xl border border-app-line bg-app-surface p-4 shadow-app-xs transition-colors hover:border-app-brand/40 sm:p-5">
    <div className="flex items-center gap-3">
      <SettingsMark mark={mark} />
      <div className="min-w-0 flex-1">
        <h3 className="font-heading text-lg leading-tight font-semibold text-app-ink">{title}</h3>
        <p className="mt-1 text-xs text-app-ink-muted">{subtitle}</p>
      </div>
    </div>
    <p className="text-sm leading-relaxed text-app-ink-muted">{description}</p>
    <Link href={href} className="inline-flex min-h-10 items-center gap-2 rounded-full border border-app-line px-4 py-2 text-sm font-semibold text-app-brand-ink transition-colors hover:bg-app-brand-soft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-app-ring">
      {action}<ChevronRight aria-hidden="true" className="size-4 shrink-0" />
    </Link>
  </article>;
}

export default async function Page({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  if (!(await hasValidAdminSession())) redirect("/admin/entrar");
  const { tab } = await searchParams;
  if (tab && Object.hasOwn(targets, tab)) redirect(targets[tab]);
  return <AppPage as="main" className="mx-auto w-full max-w-4xl space-y-6 px-3 py-4 sm:px-6 sm:py-6">
    <PageHeader eyebrow="Sistema" title="Configurações" description="Personalize e gerencie a plataforma em um único lugar." />
    <nav aria-label="Ir para categoria" className="flex flex-wrap gap-2">{groups.map((group,index) => <Link key={group.title} href={`#categoria-${index}`} className="inline-flex min-h-11 items-center rounded-app-lg border border-app-line px-3 text-sm font-semibold text-app-brand-ink hover:bg-app-brand-soft">{group.title}</Link>)}</nav>
    <p className="text-sm text-app-ink-muted">Para trabalho pendente, consulte <Link href="/admin/pendencias" className="font-semibold text-app-brand-ink underline">a caixa de pendências</Link>. Antes de liberar serviços, confira a <Link href="/admin/prontidao" className="font-semibold text-app-brand-ink underline">prontidão da plataforma</Link>.</p>
    <nav aria-label="Categorias de configuração" className="space-y-6">
      {groups.map((group, index) => <section key={group.title} id={`categoria-${index}`} aria-labelledby={`settings-group-${index}`} className="scroll-mt-24 space-y-3">
        <h2 id={`settings-group-${index}`} className="px-1 text-xs font-semibold uppercase tracking-wide text-app-ink-muted">{group.title}</h2>
        <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
          {group.items.map(item => <SettingsCard key={item.href} {...item} />)}
        </div>
      </section>)}
    </nav>
  </AppPage>;
}
