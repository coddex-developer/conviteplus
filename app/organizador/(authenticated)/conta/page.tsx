import { CreditOdometer } from "@/components/organizer/credit-odometer";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import Image from "next/image";
import { Bell, CalendarDays, ChevronRight, Coins, CreditCard, Crown, ShieldCheck, Ticket, UserRound, CircleHelp } from "lucide-react";
import { requireOrganizerPage } from "@/lib/organizer-page";
import UserDB from "@/models/UserDB";
import OrganizationMemberDB from "@/models/OrganizationMemberDB";
import { SubscriptionManagementDialog } from "@/components/billing/subscription-management-dialog";
import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { PageSpinner } from "@/components/ui/page-spinner";
import { getOrganizerPlanSummary } from "@/lib/organizer-plan-badge";
import { DEFAULT_TIME_ZONE } from "@/lib/timezone";
import { resolveProfilePicture } from "@/lib/shared-profile-picture";

const dateFormat = new Intl.DateTimeFormat("pt-BR", { dateStyle: "long", timeZone: DEFAULT_TIME_ZONE });

function initials(name: string) {
  return name.split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]?.toUpperCase()).join("") || "?";
}

async function Account() {
  const scope = await requireOrganizerPage();
  const [user, plan, owner] = await Promise.all([
    UserDB.findOne({ _id: scope.userId, role: "organizer", active: true }).select("name login phone googlePicture profilePicture profilePictureUpdatedAt emailVerifiedAt").lean(),
    getOrganizerPlanSummary(scope.organizationId),
    OrganizationMemberDB.exists({ organizationId: scope.organizationId, userId: scope.userId, role: "owner", active: true }),
  ]);
  if (!user) notFound();

  const picture = (await resolveProfilePicture("organizer",user)) ?? "";
  const accountRows = [
    { href: "/organizador/assinatura", icon: Crown, title: "Assinatura e créditos", description: "Cobertura, benefícios e alterações programadas" },
    { href: "/organizador/conta/dados", icon: UserRound, title: "Dados da conta", description: "Foto, nome, e-mail e telefone" },
    { href: "/organizador/notificacoes", icon: Bell, title: "Notificações", description: "Acompanhe atualizações dos seus eventos" },
    { href: "/organizador/assinatura/pagamentos", icon: CreditCard, title: "Pagamentos da assinatura", description: "Planos, créditos e renovações" },
    { href: "/organizador/ajuda", icon: CircleHelp, title: "Ajuda e atendimento", description: "Orientações e seus chamados de suporte" },
    { href: "/organizador/conta/seguranca", icon: ShieldCheck, title: "Privacidade e segurança", description: "Controle o acesso à sua conta" },
  ];

  return (
    <div className="mx-auto max-w-5xl space-y-4 sm:space-y-5">
      <section className="account-profile-card cp-enter" id="profile">
        <div className="account-avatar relative overflow-hidden">{picture ? <Image src={picture} alt="Foto de perfil" fill unoptimized sizes="80px" className="object-cover" referrerPolicy="no-referrer" /> : <span aria-hidden="true">{initials(user.name)}</span>}</div>
        <div className="min-w-0 flex-1">
          <p className="account-eyebrow"><UserRound size={14} aria-hidden="true" /> Minha conta</p>
          <h1 className="account-profile-name">{user.name}</h1>
          <p className="account-profile-contact">{user.login}</p>
          {user.phone && <p className="account-profile-contact">{user.phone}</p>}
        </div>
        <Link href="/organizador/conta/dados" className="account-settings-link" aria-label="Editar dados da conta">Editar</Link>
      </section>

      {plan.active && <section className="account-plan-card cp-enter cp-enter-delay-1">
        <div className="flex items-start gap-3">
          <span className="account-plan-icon"><Crown size={23} aria-hidden="true" /></span>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2>{plan.planName ?? "Assinatura"}</h2>
              <Badge tone={plan.cancellationScheduled ? "warning" : "success"}>{plan.cancellationScheduled ? "Cancelamento programado" : "Ativo"}</Badge>
            </div>
            <p>{plan.cancellationScheduled ? "Cobertura mantida até a data indicada, sem renovação automática." : "Confira sua cobertura e os benefícios em uso."}</p>
          </div>
          <Link href="/organizador/assinatura" className="account-row-arrow" aria-label="Gerenciar plano"><ChevronRight aria-hidden="true" /></Link>
        </div>
        {plan.active && plan.expiresAt && <div className="account-plan-meta">
          <div><CalendarDays size={20} aria-hidden="true" /><span>Válido até<strong>{dateFormat.format(plan.expiresAt)}</strong></span></div>
          <div><Ticket size={20} aria-hidden="true" /><span>Limite de eventos ativos<strong>{plan.maxActiveEvents ?? "Ilimitado"}</strong></span></div>
        </div>}
        {owner && !plan.cancellationScheduled && plan.expiresAt && <div className="mt-3 flex flex-wrap justify-end border-t border-app-line pt-3"><SubscriptionManagementDialog planName={plan.planName ?? "Assinatura"} coverageUntil={plan.expiresAt} cancelOnly /></div>}
      </section>}

      {plan.availableCredits > 0 && <section className="account-credit-card cp-enter cp-enter-delay-2">
        <Coins size={25} aria-hidden="true" />
        <div className="min-w-0 flex-1"><p>Créditos avulsos</p><strong><CreditOdometer value={plan.availableCredits} /></strong><small>{plan.active ? "Preservados enquanto seu plano estiver ativo." : "Disponíveis para publicar seus convites."}</small></div>
        <Link href="/organizador/assinatura/ofertas?tipo=creditos" className="account-outline-button">Comprar créditos</Link>
      </section>}

      <section className="account-options-card cp-enter cp-enter-delay-4" aria-label="Configurações da conta">
        {accountRows.map(({ href, icon: Icon, title, description }) => <Link className="account-option-row" href={href} key={title}><Icon size={23} aria-hidden="true" /><span><strong>{title}</strong><small>{description}</small></span><ChevronRight className="ml-auto" size={20} aria-hidden="true" /></Link>)}
      </section>

    </div>
  );
}

export default function Page() {
  return <Suspense fallback={<PageSpinner label="Carregando sua conta" />}><Account /></Suspense>;
}
