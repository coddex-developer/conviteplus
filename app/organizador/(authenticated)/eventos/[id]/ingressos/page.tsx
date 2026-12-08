import { ticketValue } from "@/lib/ticketing/settings";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import Link from "next/link";
import { requireOrganizerPage, getOrganizerPageEvent } from "@/lib/organizer-page";
import OrganizationMemberDB from "@/models/OrganizationMemberDB";
import TicketCloseSales from "@/components/organizer/ticket-close-sales";
import TicketManagement from "@/components/organizer/ticket-management";
import TicketLotManagement from "@/components/organizer/ticket-lot-management";
import { PageSpinner } from "@/components/ui/page-spinner";
import EventTicketConfigDB from "@/models/EventTicketConfigDB";
import { marketplaceSettings, sellerCredentials } from "@/lib/ticketing/marketplace";
import { invitationDesignForClient } from "@/lib/invitation-design";
import TicketCreationStudio from "@/components/organizer/ticket-creation-studio";
import {ticketCommissionRule} from "@/lib/ticketing/commission-policy";
import TicketCancellation from "@/components/organizer/ticket-cancellation";
import { autoRefundsEnabled } from "@/lib/ticketing/event-cancellation";
import TicketTeam from "@/components/organizer/ticket-team";
import TicketCoupons from "@/components/organizer/ticket-coupons";
import TicketVisibility from "@/components/organizer/ticket-visibility";
import TicketWaitlistDB from "@/models/TicketWaitlistDB";
import TicketEventDashboard from "@/components/organizer/ticket-event-dashboard";

import { ArrowLeft, ArrowUpRight, ChevronRight, ClipboardList, ScanLine, Settings, Ticket, WalletCards } from "lucide-react";
import TicketPublicationPanel from "@/components/organizer/ticket-publication-panel";
import { parseEventDateTime } from "@/lib/timezone";
import { publicSiteOrigin } from "@/lib/public-site-seo";

type Props = { params: Promise<{ id: string }>; searchParams: Promise<{ secao?: string | string[] }> };
const action = "inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-4 text-sm font-semibold";
const outline = "border border-app-line bg-app-surface text-app-brand-ink";
const dateLabel = new Intl.DateTimeFormat("pt-BR", { dateStyle: "medium", timeStyle: "short", timeZone: "America/Sao_Paulo" });

async function Content({ params, searchParams }: Props) {
  const { id } = await params;
  if ((await ticketValue("TICKETING_EXPERIMENTAL")) !== "true") notFound();
  const scope = await requireOrganizerPage();
  if (!await OrganizationMemberDB.exists({ organizationId: scope.organizationId, userId: scope.userId, role: "owner", active: true })) notFound();
  const event = await getOrganizerPageEvent(id);
  if (event.archivedAt || !event.ticketingMode) notFound();
  const config = await EventTicketConfigDB.findOne({ eventId: id }).select("enabled cancelledAt salesClosedAt publicationPausedAt publicListing waitlistEnabled autoRefundsAuthorizedAt capacity registrationClosesAt maxPerBuyer").lean();
  if (!config?.enabled && !config?.cancelledAt) {
    const [settings, freeFlag, paidPaused] = await Promise.all([marketplaceSettings(), ticketValue("TICKETING_FREE_ENABLED"), ticketValue("TICKETING_SALES_PAUSED")]);
    const commission = settings ? await ticketCommissionRule(scope.organizationId, settings.feeBps).catch(() => null) : null;
    const freeEnabled = freeFlag === "true";
    const paidReady = Boolean(commission) && paidPaused !== "true" && Boolean(await sellerCredentials(scope.organizationId));
    const design = invitationDesignForClient(event.invitationDraft ?? event.invitationPublished);
    return <main className="min-w-0"><TicketCreationStudio key={id} eventId={id} localCoverPending={event.localCoverPending===true} event={{ eventName: event.eventName, image: event.image, dateOfEvent: event.dateOfEvent, timeOfEvent: event.timeOfEvent, addressOfEvent: event.addressOfEvent, city: event.city, state: event.state, descriptionRich: event.ticketDescriptionRich, description: event.ticketDescription ?? design?.message ?? "", category: event.ticketCategory ?? "", ageRating: event.ticketAgeRating ?? "", endsAt: event.ticketEndsAt ?? null, locationUrl: event.locationUrl ?? "", organizerDisplayName: "", publicRules: "" }} paidReady={paidReady} feeBps={commission?.bps ?? null} minimumFeeCents={commission?.minimumPerPaidTicketCents??0} activationEnabled={freeEnabled||paidReady} mode={settings?.mode??"test"} /></main>;
  }

  const { secao: rawSection } = await searchParams;
  const secao = typeof rawSection === "string" ? rawSection : undefined;
  const cancelled = Boolean(config.cancelledAt);
  const paused = Boolean(config.publicationPausedAt);
  const unavailable = !event.published;
  const deadline = new Date(config.registrationClosesAt);
  const salesClosed = Boolean(config.salesClosedAt);
  const now = new Date();
  const salesEnded = salesClosed || deadline <= now || Boolean(event.rsvpDeadline && new Date(event.rsvpDeadline) <= now);
  const key = encodeURIComponent(id);
  const root = `/organizador/eventos/${key}`;
  const href = `${process.env.VERCEL_ENV !== "preview" ? publicSiteOrigin() ?? "" : ""}/ingressos/${key}`;
  const dashboard = root + "/ingressos";
  const sectionHref = (section: string) => `${dashboard}?secao=${section}#operacao`;
  const sections = [
    { label: "Pedidos", note: "Participantes e status", icon: ClipboardList, url: dashboard + "/participantes", selected: false },
    ...(!cancelled && !salesClosed ? [{ label: "Lotes", note: "Preços e disponibilidade", icon: Ticket, url: sectionHref("lotes"), selected: secao === "lotes" }] : []),
    ...(!cancelled ? [{ label: "Portaria", note: "Scanner e equipe", icon: ScanLine, url: sectionHref("portaria"), selected: secao === "portaria" }] : []),
    { label: "Financeiro", note: "Recebimentos e exportação", icon: WalletCards, url: sectionHref("financeiro"), selected: secao === "financeiro" },
  ];
  const subtitle = [(() => { const start = parseEventDateTime(event.dateOfEvent, event.timeOfEvent); return start ? dateLabel.format(start) : null; })(), [event.city, event.state].filter(Boolean).join(", ")].filter(Boolean).join(" · ");
  const status = cancelled ? "Cancelado" : paused || unavailable ? "Fora do ar" : "No ar";
  const advanced = secao === "configuracoes" || secao === "cupons";
  const settings = advanced ? await marketplaceSettings() : null;
  const couponMode = secao === "cupons" && !cancelled ? settings?.mode : undefined;
  const couponEnabled = couponMode && await ticketValue(couponMode === "test" ? "TICKETING_COUPONS_TEST_ENABLED" : "TICKETING_COUPONS_ENABLED") === "true";
  return <main className="mx-auto w-full max-w-6xl space-y-5 px-3 pt-4 pb-24 sm:px-7 sm:pt-6 lg:pb-10">
    <Link href="/organizador/eventos" className="inline-flex min-h-11 items-center gap-2 rounded-lg text-sm font-semibold text-app-brand-ink"><ArrowLeft aria-hidden="true" size={16} />Meus eventos</Link>
    <header className="relative isolate overflow-hidden rounded-3xl border border-white/10 bg-gradient-to-br from-[#191742] via-[#30266c] to-[#513ab1] px-5 py-6 text-white shadow-lg sm:px-8 sm:py-8">
      <div aria-hidden="true" className="pointer-events-none absolute -top-56 -right-44 -z-10 size-[27rem] rotate-12 rounded-[31%] border-[34px] border-white/10 shadow-[0_0_0_24px_rgba(255,255,255,0.06),0_0_0_50px_rgba(255,255,255,0.04)]" />
      <div className="flex flex-wrap items-center gap-2 text-xs font-semibold">
        <span className={`rounded-full px-3 py-1 ${status === "No ar" ? "bg-emerald-100 text-emerald-900" : "bg-white/15 text-white"}`}>{status}</span>
        {!cancelled && salesEnded && <span className="rounded-full bg-white/15 px-3 py-1">Vendas encerradas</span>}
      </div>
      <h1 className="mt-3 break-words font-heading text-3xl font-bold tracking-tight sm:text-4xl">{event.eventName}</h1>
      {subtitle && <p className="mt-2 text-sm text-violet-100">{subtitle}</p>}
      <div className="mt-5 flex flex-wrap gap-2">
        {event.published && (!paused || cancelled) && <Link href={href} target="_blank" rel="noopener noreferrer" className={`${action} bg-white text-[#2d245e]`}>Ver página <ArrowUpRight aria-hidden="true" size={16} /></Link>}
        {!cancelled && <Link href={root + "/editar"} className={`${action} border border-white/35 bg-white/10 text-white`}>Editar evento</Link>}
      </div>
    </header>
    <div className="grid items-start gap-5 lg:grid-cols-[1.65fr_1fr]">
      {event.published && <TicketPublicationPanel eventId={id} eventName={event.eventName} href={href} paused={paused} cancelled={cancelled} />}
      <section aria-labelledby="ticket-operations" className="space-y-3 lg:col-start-2 lg:row-span-2">
        <h2 id="ticket-operations" className="font-heading text-lg font-bold">Operação do evento</h2>
        <nav aria-label="Operação do evento" className="grid grid-cols-2 gap-2 lg:grid-cols-1">
          {sections.map(({ label, note, icon: Icon, url, selected }) => <Link key={label} href={url} aria-current={selected ? "location" : undefined} className={`flex min-h-16 min-w-0 items-center gap-2 rounded-xl border p-2 transition-colors hover:border-app-brand sm:gap-3 sm:p-3 ${selected ? "border-app-brand bg-app-brand-soft" : "border-app-line bg-app-surface"}`}>
            <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-app-brand-soft text-app-brand-ink sm:size-9"><Icon aria-hidden="true" size={17} /></span>
            <span className="min-w-0 flex-1"><span className="block break-words text-sm font-bold">{label}</span><span className="block break-words text-xs leading-tight text-app-ink-muted">{note}</span></span>
            <ChevronRight aria-hidden="true" className="hidden shrink-0 text-app-brand-ink min-[380px]:block" size={14} />
          </Link>)}
        </nav>
        <nav className="flex flex-wrap gap-2" aria-label="Outras ferramentas">
          {!cancelled && <><Link href={sectionHref("cupons")} className={`${action} ${outline}`} aria-current={secao === "cupons" ? "location" : undefined}>Cupons</Link><Link href={sectionHref("espera")} className={`${action} ${outline}`} aria-current={secao === "espera" ? "location" : undefined}>Lista de espera</Link></>}
          <Link href={sectionHref("configuracoes")} className={`${action} ${outline}`} aria-current={secao === "configuracoes" ? "location" : undefined}><Settings aria-hidden="true" size={16} />Configurações</Link>
        </nav>
      </section>
      {secao && ["lotes","portaria","financeiro","cupons","espera","configuracoes"].includes(String(secao)) && <section id="operacao" aria-labelledby="operation-heading" className="scroll-mt-24 space-y-4 rounded-2xl border border-app-line bg-app-surface p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 id="operation-heading" className="font-heading text-xl font-bold">{{ lotes: "Lotes", portaria: "Portaria", financeiro: "Financeiro", cupons: "Cupons", espera: "Lista de espera e vitrine", configuracoes: "Configurações" }[String(secao)]}</h2>
          <Link href={dashboard} className="inline-flex min-h-11 items-center text-sm font-semibold text-app-brand-ink">Fechar seção</Link>
        </div>
        {secao === "lotes" && (!cancelled && !salesClosed ? <TicketLotManagement eventId={id} published eventCapacity={config.capacity} registrationClosesAt={deadline.toISOString()} /> : <p>Não é possível gerenciar novos lotes depois do encerramento ou cancelamento.</p>)}
        {secao === "portaria" && (!cancelled ? <><Link href={root + "/portaria"} className={`${action} bg-app-brand text-white`}><ScanLine aria-hidden="true" size={18} />Abrir scanner</Link><TicketTeam eventId={id} /></> : <p>A portaria está bloqueada porque o evento foi cancelado.</p>)}
        {secao === "financeiro" && <div className="flex flex-wrap gap-2"><Link href="/organizador/ingressos/recebimentos" className={`${action} ${outline}`}>Recebimentos Mercado Pago</Link><a href={`/api/ticket-marketplace/export?role=organizer&event=${key}`} className={`${action} ${outline}`}>Exportar pedidos (CSV)</a></div>}
        {secao === "cupons" && (couponEnabled && couponMode ? <TicketCoupons eventId={id} mode={couponMode} /> : <p>Os cupons não estão disponíveis para este evento no ambiente atual.</p>)}
        {secao === "espera" && (!cancelled && event.published ? <TicketVisibility eventId={id} publicListing={config.publicListing === true} waitlistEnabled={config.waitlistEnabled === true} waiting={await TicketWaitlistDB.countDocuments({ eventId: id, status: "waiting" })} /> : <p>A lista de espera está indisponível para este evento.</p>)}
        {secao === "configuracoes" && <>
          {!cancelled && !salesClosed && <TicketManagement eventId={id} initialConfig={{ capacity: config.capacity, maxPerBuyer: config.maxPerBuyer ?? 10, registrationClosesAt: deadline.toISOString() }} />}
          {!cancelled && <TicketCloseSales eventId={id} closed={salesClosed} />}
          <TicketCancellation eventId={id} cancelled={cancelled} canRefund={Boolean(settings) && await ticketValue(settings?.mode === "production" ? "TICKETING_REFUNDS_ENABLED" : "TICKETING_REFUNDS_TEST_ENABLED") === "true"} canAutoRefund={await autoRefundsEnabled()} autoRefundAuthorized={Boolean(config.autoRefundsAuthorizedAt)} />
        </>}
      </section>}
      <div className="min-w-0 lg:col-start-1">
        <TicketEventDashboard eventId={id} organizationId={String(scope.organizationId)} participantsHref={dashboard + "/participantes?revisao=1#pedidos"} />
      </div>
    </div>
  </main>;
}
export default function Page(props: Props) {
  return <Suspense fallback={<PageSpinner label="Carregando ingressos" />}><Content {...props} /></Suspense>;
}
