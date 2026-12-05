import { notFound } from "next/navigation";
import { Suspense } from "react";
import { BarChart3, Bell, CalendarDays, ChevronRight, Coins, CreditCard, Crown, Layers3, ShieldCheck, Ticket, UserRound } from "lucide-react";
import { OrganizerProfileForm } from "@/components/organizer/organizer-profile-form";
import { requireOrganizerPage } from "@/lib/organizer-page";
import UserDB from "@/models/UserDB";
import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { PageSpinner } from "@/components/ui/page-spinner";
import { getOrganizerPlanSummary } from "@/lib/organizer-plan-badge";
import { DEFAULT_TIME_ZONE } from "@/lib/timezone";

const dateFormat = new Intl.DateTimeFormat("pt-BR", { dateStyle: "long", timeZone: DEFAULT_TIME_ZONE });

const sectionTitle = "font-heading text-lg font-semibold";

function initials(name: string) {
  return name.split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]?.toUpperCase()).join("") || "?";
}

async function Account() {
  const scope = await requireOrganizerPage();
  const [user, plan] = await Promise.all([
    UserDB.findOne({ _id: scope.userId, role: "organizer", active: true }).select("name login phone").lean(),
    getOrganizerPlanSummary(scope.organizationId),
  ]);
  if (!user) notFound();

  const accountRows = [
    { href: "#profile", icon: UserRound, title: "Dados da conta", description: "Nome, e-mail e telefone" },
    { href: "/organizador/notificacoes", icon: Bell, title: "Notificações", description: "Acompanhe atualizações dos seus eventos" },
    { href: "/organizador/assinatura", icon: CreditCard, title: "Planos e pagamentos", description: "Gerencie assinatura e créditos" },
    { href: "/organizador/conta#security", icon: Layers3, title: "Preferências do sistema", description: "Ajustes de uso e experiência" },
    { href: "/organizador/conta#security", icon: ShieldCheck, title: "Privacidade e segurança", description: "Controle o acesso à sua conta" },
  ];

  return (
    <div className="mx-auto max-w-5xl space-y-4 sm:space-y-5">
      <section className="account-profile-card cp-enter" id="profile">
        <div className="account-avatar" aria-hidden="true">{initials(user.name)}</div>
        <div className="min-w-0 flex-1">
          <p className="account-eyebrow"><UserRound size={14} aria-hidden="true" /> Minha conta</p>
          <h1 className="account-profile-name">{user.name}</h1>
          <p className="account-profile-contact">{user.login}</p>
          {user.phone && <p className="account-profile-contact">{user.phone}</p>}
        </div>
        <Link href="#profile-form" className="account-settings-link" aria-label="Editar dados da conta">Editar</Link>
      </section>

      <section className="account-plan-card cp-enter cp-enter-delay-1">
        <div className="flex items-start gap-3">
          <span className="account-plan-icon"><Crown size={23} aria-hidden="true" /></span>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2>{plan.active && plan.planName ? plan.planName : "Plano gratuito"}</h2>
              <Badge tone={plan.active ? "success" : "neutral"}>{plan.active ? "Ativo" : "Disponível"}</Badge>
            </div>
            <p>{plan.active ? "Aproveite os recursos premium sem custo por publicação." : "Compre créditos ou assine quando quiser publicar."}</p>
          </div>
          <Link href="/organizador/assinatura" className="account-row-arrow" aria-label="Gerenciar plano"><ChevronRight aria-hidden="true" /></Link>
        </div>
        <div className="account-plan-meta">
          <div><CalendarDays size={20} aria-hidden="true" /><span>Válido até<strong>{plan.expiresAt ? dateFormat.format(plan.expiresAt) : "Sem vencimento"}</strong></span></div>
          <div><Ticket size={20} aria-hidden="true" /><span>Publicações<strong>{plan.active ? "Ilimitadas" : `${plan.maxActiveEvents ?? "—"} ativas`}</strong></span></div>
        </div>
      </section>

      <section className="account-credit-card cp-enter cp-enter-delay-2">
        <Coins size={25} aria-hidden="true" />
        <div className="min-w-0 flex-1"><p>Créditos avulsos</p><strong>{plan.availableCredits.toLocaleString("pt-BR")}</strong><small>{plan.active ? "Preservados enquanto seu plano estiver ativo." : "Disponíveis para publicar seus convites."}</small></div>
        <Link href="/organizador/assinatura" className="account-outline-button">Comprar créditos</Link>
      </section>

      <section className="account-usage-card cp-enter cp-enter-delay-3">
        <div className="flex items-center justify-between gap-3"><div className="flex items-center gap-2"><BarChart3 size={20} aria-hidden="true" /><h2>Uso do sistema</h2></div><strong>{plan.maxActiveEvents ? `${Math.min(100, Math.round((plan.maxActiveEvents / Math.max(plan.maxActiveEvents, 20)) * 100))}% utilizado` : "Acompanhe seus limites"}</strong></div>
        <div className="account-progress" aria-hidden="true"><span style={{ width: plan.maxActiveEvents ? `${Math.min(100, Math.round((plan.maxActiveEvents / Math.max(plan.maxActiveEvents, 20)) * 100))}%` : "0%" }} /></div>
        <p>{plan.maxActiveEvents ? `${plan.maxActiveEvents} eventos ativos no limite do seu plano.` : "Seu limite aparecerá após a contratação de um plano."}</p>
      </section>

      <section className="account-options-card cp-enter cp-enter-delay-4" aria-label="Configurações da conta">
        {accountRows.map(({ href, icon: Icon, title, description }) => <Link className="account-option-row" href={href} key={title}><Icon size={23} aria-hidden="true" /><span><strong>{title}</strong><small>{description}</small></span><ChevronRight className="ml-auto" size={20} aria-hidden="true" /></Link>)}
      </section>

      <section className="account-edit-card" id="profile-form">
        <p className="account-eyebrow">Dados editáveis</p><h2 className={sectionTitle}>Atualizar perfil</h2>
        <OrganizerProfileForm key={`${user.name}|${user.phone ?? ""}`} name={user.name} phone={user.phone ?? ""} />
      </section>
      <section className="account-security-card" id="security"><ShieldCheck size={18} aria-hidden="true" /><div><h2>Segurança da conta</h2><p>O acesso é feito por código enviado ao seu e-mail ou pelo Google. Sair encerra a sessão deste dispositivo.</p></div></section>
    </div>
  );
}

export default function Page() {
  return <Suspense fallback={<PageSpinner label="Carregando sua conta" />}><Account /></Suspense>;
}
