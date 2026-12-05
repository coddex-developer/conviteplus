import { CreditOdometer } from "@/components/organizer/credit-odometer";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { CalendarDays, ShieldCheck, Ticket, UserRound, Users } from "lucide-react";
import { OrganizerProfileForm } from "@/components/organizer/organizer-profile-form";
import { requireOrganizerPage } from "@/lib/organizer-page";
import UserDB from "@/models/UserDB";
import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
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

  const stats = [
    { title: "Créditos avulsos", value: <CreditOdometer value={plan.availableCredits} />, icon: Ticket, tone: "bg-app-accent-soft text-app-accent-ink" },
    { title: "Publicações no plano", value: plan.maxActiveEvents ?? "—", icon: CalendarDays, tone: "bg-app-success-soft text-app-success-ink" },
    { title: "Pessoas por evento", value: plan.peoplePerEvent ?? "—", icon: Users, tone: "bg-app-warning-soft text-app-warning-ink", wide: "col-span-2 lg:col-span-1" },
  ];

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <section className="cp-enter relative isolate overflow-hidden rounded-[2rem] bg-app-brand-soft p-6 shadow-app-xs sm:p-8">
        <div aria-hidden="true" className="absolute top-8 right-12 hidden size-40 rounded-full border-[16px] border-app-brand/10 lg:block" />
        <div className="relative flex flex-wrap items-center gap-5">
          <span aria-hidden="true" className="grid size-20 shrink-0 place-items-center rounded-full bg-white/80 font-heading text-3xl font-semibold text-app-brand-ink shadow-app-md">{initials(user.name)}</span>
          <div className="min-w-0">
            <p className="mb-2 inline-flex items-center gap-2 rounded-full bg-white/70 px-3 py-1 text-xs font-semibold text-app-brand-ink">
              <UserRound size={14} aria-hidden="true" /> Minha conta
            </p>
            <h1 className="break-words font-heading text-3xl font-semibold leading-tight tracking-tight text-[#213964] sm:text-4xl">{user.name}</h1>
            <p className="mt-1 break-all text-sm text-app-brand-ink/75">{user.login}</p>
            {plan.active && plan.planName && <Badge tone="success" className="mt-3">Você é {plan.planName}</Badge>}
          </div>
        </div>
      </section>

      <dl className="grid grid-cols-2 gap-3 lg:grid-cols-3">
        {stats.map(({ title, value, icon: Icon, tone, wide }, index) => (
          <div key={title} className={`cp-enter cp-enter-delay-${index + 1} cp-interactive relative overflow-hidden rounded-[1.25rem] p-5 ${tone} ${wide ?? ""}`}>
            <dt className="flex items-center justify-between gap-3 text-sm font-medium">
              {title}<span className="grid size-9 place-items-center rounded-full bg-white/65"><Icon size={17} aria-hidden="true" /></span>
            </dt>
            <dd className="mt-5 font-heading text-4xl font-semibold tabular-nums">{value}</dd>
          </div>
        ))}
      </dl>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1.1fr)_minmax(17rem,0.9fr)]">
        <section className="rounded-[1.5rem] border border-app-line bg-app-surface p-5 sm:p-6">
          <p className="text-xs font-semibold tracking-[0.14em] text-app-brand-ink uppercase">Perfil</p>
          <h2 className={`${sectionTitle} mt-1 mb-4`}>Meus dados</h2>
          <OrganizerProfileForm key={`${user.name}|${user.phone ?? ""}`} name={user.name} phone={user.phone ?? ""} />
        </section>

        <div className="grid content-start gap-4">
          <section className="overflow-hidden rounded-[1.5rem] border border-app-brand/15 bg-app-surface">
            <div className="flex items-start justify-between gap-3 bg-app-brand-soft px-5 py-4 sm:px-6">
              <div className="min-w-0">
                <p className="text-xs font-semibold text-app-brand-ink">Meu plano</p>
                <h2 className="mt-1 break-words font-heading text-xl font-semibold">{plan.active && plan.planName ? plan.planName : "Sem assinatura ativa"}</h2>
              </div>
              <span className="grid size-10 shrink-0 place-items-center rounded-app-lg bg-app-surface text-app-brand-ink"><Ticket aria-hidden="true" className="size-5" /></span>
            </div>
            <div className="space-y-4 p-5 sm:px-6">
              {plan.active ? (
                <dl className="space-y-3 text-sm">
                  <div className="flex justify-between gap-3"><dt className="text-app-ink-muted">Situação</dt><dd className="font-medium">{plan.cancellationScheduled ? "Cancelamento agendado" : "Ativa"}</dd></div>
                  {plan.expiresAt && <div className="flex justify-between gap-3"><dt className="text-app-ink-muted">{plan.cancellationScheduled ? "Benefícios até" : "Vigência até"}</dt><dd className="font-medium">{dateFormat.format(plan.expiresAt)}</dd></div>}
                  {plan.renewsAt && <div className="flex justify-between gap-3"><dt className="text-app-ink-muted">Próxima renovação</dt><dd className="font-medium">{dateFormat.format(plan.renewsAt)}</dd></div>}
                </dl>
              ) : <p className="text-sm text-app-ink-muted">Créditos avulsos continuam disponíveis de forma independente.</p>}
              <div className="grid gap-2 border-t border-app-line pt-4">
                <Link href="/organizador/assinatura" className={buttonVariants({ variant: "outline", className: "w-full" })}>Gerenciar assinatura</Link>
                <Link href="/organizador/assinatura/pagamentos" className={buttonVariants({ variant: "ghost", className: "w-full" })}>Histórico de pagamentos</Link>
              </div>
            </div>
          </section>

          <section className="rounded-[1.5rem] border border-app-line bg-app-surface p-5 sm:p-6">
            <div className="flex items-center gap-3">
              <span className="grid size-9 shrink-0 place-items-center rounded-full bg-app-success-soft text-app-success-ink"><ShieldCheck size={17} aria-hidden="true" /></span>
              <h2 className={sectionTitle}>Segurança</h2>
            </div>
            <p className="mt-3 text-sm leading-6 text-app-ink-muted">O acesso é feito por código enviado ao seu e-mail ou pelo Google, então não há senha para alterar. Sair encerra a sessão deste dispositivo.</p>
          </section>
        </div>
      </div>
    </div>
  );
}

export default function Page() {
  return <Suspense fallback={<PageSpinner label="Carregando sua conta" />}><Account /></Suspense>;
}
