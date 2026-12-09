import { AppPage, AppSurface } from "@/components/ui/app-surfaces";
import { PageHeader } from "@/components/ui/page-header";
import { buttonVariants } from "@/components/ui/button";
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

import { ClipboardList, ScanLine, Ticket, WalletCards } from "lucide-react";
import TicketPublicationPanel from "@/components/organizer/ticket-publication-panel";
import { parseEventDateTime } from "@/lib/timezone";
import { publicSiteOrigin } from "@/lib/public-site-seo";

type Props = { params: Promise<{ id: string }>; searchParams: Promise<{ secao?: string | string[] }> };
const sectionLabels = { lotes: "Lotes", portaria: "Portaria", financeiro: "Financeiro", cupons: "Cupons", espera: "Lista de espera e vitrine", configuracoes: "Configurações" } as const;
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
    return <AppPage as="section" className="min-w-0"><TicketCreationStudio key={id} eventId={id} localCoverPending={event.localCoverPending===true} event={{ eventName: event.eventName, image: event.image, dateOfEvent: event.dateOfEvent, timeOfEvent: event.timeOfEvent, addressOfEvent: event.addressOfEvent, city: event.city, state: event.state, descriptionRich: event.ticketDescriptionRich, description: event.ticketDescription ?? design?.message ?? "", category: event.ticketCategory ?? "", ageRating: event.ticketAgeRating ?? "", endsAt: event.ticketEndsAt ?? null, locationUrl: event.locationUrl ?? "", organizerDisplayName: "", publicRules: "" }} paidReady={paidReady} feeBps={commission?.bps ?? null} minimumFeeCents={commission?.minimumPerPaidTicketCents??0} activationEnabled={freeEnabled||paidReady} mode={settings?.mode??"test"} /></AppPage>;
  }
  const raw = (await searchParams).secao;
  const section = typeof raw === "string" && Object.hasOwn(sectionLabels, raw) ? raw as keyof typeof sectionLabels : null;
  const cancelled = Boolean(config.cancelledAt), paused = Boolean(config.publicationPausedAt), salesClosed = Boolean(config.salesClosedAt);
  const deadline = new Date(config.registrationClosesAt), now = new Date();
  const salesEnded = salesClosed || deadline <= now || Boolean(event.rsvpDeadline && new Date(event.rsvpDeadline) <= now);
  const key = encodeURIComponent(id), root = `/organizador/eventos/${key}`, dashboard = root + "/ingressos";
  const href = `${process.env.VERCEL_ENV !== "preview" ? publicSiteOrigin() ?? "" : ""}/ingressos/${key}`;
  const sectionHref = (value: keyof typeof sectionLabels) => `${dashboard}?secao=${value}#operacao`;
  const sections = [
    { label: "Pedidos", note: "Participantes e status", icon: ClipboardList, url: dashboard + "/participantes", selected: false },
    ...(!cancelled && !salesClosed ? [{ label: "Lotes", note: "Preços e disponibilidade", icon: Ticket, url: sectionHref("lotes"), selected: section === "lotes" }] : []),
    ...(!cancelled ? [{ label: "Portaria", note: "Scanner e equipe", icon: ScanLine, url: sectionHref("portaria"), selected: section === "portaria" }] : []),
    { label: "Financeiro", note: "Recebimentos e exportação", icon: WalletCards, url: sectionHref("financeiro"), selected: section === "financeiro" },
  ];
  const starts = parseEventDateTime(event.dateOfEvent, event.timeOfEvent);
  const subtitle = [event.eventName, starts ? dateLabel.format(starts) : "", [event.city, event.state].filter(Boolean).join(", ")].filter(Boolean).join(" · ");
  const status = cancelled ? "Cancelado" : paused || !event.published ? "Fora do ar" : "No ar";
  const settings = section === "configuracoes" || section === "cupons" ? await marketplaceSettings() : null;
  const couponMode = section === "cupons" && !cancelled ? settings?.mode : undefined;
  const couponEnabled = couponMode && await ticketValue(couponMode === "test" ? "TICKETING_COUPONS_TEST_ENABLED" : "TICKETING_COUPONS_ENABLED") === "true";
  return <AppPage as="section" className="min-w-0 space-y-6">
    <PageHeader eyebrow="Inscrições e vendas" title="Gestão de ingressos" description={subtitle} actions={<Link href={root} className={buttonVariants({ variant: "outline" })}>Visão geral</Link>} />
    <div className="flex flex-wrap items-center gap-2 text-sm">
      <span className={`rounded-full px-3 py-1 font-semibold ${status === "No ar" ? "bg-app-success-soft text-app-success-ink" : "bg-app-surface-muted text-app-ink-muted"}`}>{status}</span>
      {!cancelled && salesEnded && <span className="rounded-full bg-app-surface-muted px-3 py-1 text-app-ink-muted">Vendas encerradas</span>}
      {event.published && (!paused || cancelled) && <Link href={href} target="_blank" rel="noopener noreferrer" className={buttonVariants({ variant: "outline" })}>Ver página</Link>}
      {!cancelled && <Link href={root + "/editar"} className={buttonVariants({ variant: "outline" })}>Editar informações</Link>}
      <Link href={root + "/relatorio"} className={buttonVariants({ variant: "outline" })}>Relatório</Link>
    </div>
    {event.published && <TicketPublicationPanel eventId={id} eventName={event.eventName} href={href} paused={paused} cancelled={cancelled} />}
    <section aria-labelledby="ticket-operations" className="space-y-3">
      <h2 id="ticket-operations" className="font-heading text-lg font-semibold">Operação do evento</h2>
      <nav aria-label="Operação do evento" className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {sections.map(({ label, note, icon: Icon, url, selected }) => <Link key={label} href={url} aria-current={selected ? "location" : undefined} className={`flex min-h-16 min-w-0 items-center gap-2 rounded-app-lg border p-3 ${selected ? "border-app-brand bg-app-brand-soft" : "border-app-line bg-app-surface"}`}><Icon aria-hidden="true" className="size-5 shrink-0 text-app-brand-ink" /><span className="min-w-0"><strong className="block break-words text-sm">{label}</strong><span className="block break-words text-xs text-app-ink-muted">{note}</span></span></Link>)}
      </nav>
      <nav aria-label="Outras ferramentas" className="flex flex-wrap gap-2">
        {!cancelled && <><Link href={sectionHref("cupons")} className={buttonVariants({ variant: "outline" })} aria-current={section === "cupons" ? "location" : undefined}>Cupons</Link><Link href={sectionHref("espera")} className={buttonVariants({ variant: "outline" })} aria-current={section === "espera" ? "location" : undefined}>Lista de espera</Link></>}
        <Link href={sectionHref("configuracoes")} className={buttonVariants({ variant: "outline" })} aria-current={section === "configuracoes" ? "location" : undefined}>Configurações</Link>
      </nav>
    </section>
    {section && <AppSurface id="operacao" aria-labelledby="operation-heading" className="scroll-mt-24 space-y-4 p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2"><h2 id="operation-heading" className="font-heading text-xl font-semibold">{sectionLabels[section]}</h2><Link href={dashboard} className={buttonVariants({ variant: "outline" })}>Fechar seção</Link></div>
      {section === "lotes" && (!cancelled && !salesClosed ? <TicketLotManagement eventId={id} published eventCapacity={config.capacity} registrationClosesAt={deadline.toISOString()} /> : <p>Não é possível gerenciar novos lotes depois do encerramento ou cancelamento.</p>)}
      {section === "portaria" && (!cancelled ? <><Link href={root + "/portaria"} className={buttonVariants({})}>Abrir scanner</Link><TicketTeam eventId={id} /></> : <p>A portaria está bloqueada porque o evento foi cancelado.</p>)}
      {section === "financeiro" && <div className="flex flex-wrap gap-2"><Link href="/organizador/ingressos/recebimentos" className={buttonVariants({ variant: "outline" })}>Recebimentos Mercado Pago</Link><a href={`/api/ticket-marketplace/export?role=organizer&event=${key}`} className={buttonVariants({ variant: "outline" })}>Exportar pedidos (CSV)</a></div>}
      {section === "cupons" && (couponEnabled && couponMode ? <TicketCoupons eventId={id} mode={couponMode} /> : <p>Os cupons não estão disponíveis para este evento no ambiente atual.</p>)}
      {section === "espera" && (!cancelled && event.published ? <TicketVisibility eventId={id} publicListing={config.publicListing === true} waitlistEnabled={config.waitlistEnabled === true} waiting={await TicketWaitlistDB.countDocuments({ eventId: id, status: "waiting" })} /> : <p>A lista de espera está indisponível para este evento.</p>)}
      {section === "configuracoes" && <>
        {!cancelled && !salesClosed && <TicketManagement eventId={id} initialConfig={{ capacity: config.capacity, maxPerBuyer: config.maxPerBuyer ?? 10, registrationClosesAt: deadline.toISOString() }} />}
        {!cancelled && <TicketCloseSales eventId={id} closed={salesClosed} />}
        <TicketCancellation eventId={id} cancelled={cancelled} canRefund={Boolean(settings) && await ticketValue(settings?.mode === "production" ? "TICKETING_REFUNDS_ENABLED" : "TICKETING_REFUNDS_TEST_ENABLED") === "true"} canAutoRefund={await autoRefundsEnabled()} autoRefundAuthorized={Boolean(config.autoRefundsAuthorizedAt)} />
      </>}
    </AppSurface>}
    <TicketEventDashboard eventId={id} organizationId={String(scope.organizationId)} participantsHref={dashboard + "/participantes?revisao=1#pedidos"} />
  </AppPage>;
}
export default function Page(props: Props) {
  return <Suspense fallback={<PageSpinner label="Carregando ingressos" />}><Content {...props} /></Suspense>;
}
