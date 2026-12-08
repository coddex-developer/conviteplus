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

type Props = { params: Promise<{ id: string }>; searchParams?: Promise<{ section?: string | string[] }> };
async function Content({ params, searchParams }: Props) {
  const { id } = await params;
  if ((await ticketValue("TICKETING_EXPERIMENTAL")) !== "true") notFound();
  const scope = await requireOrganizerPage();
  if (!await OrganizationMemberDB.exists({ organizationId: scope.organizationId, userId: scope.userId, role: "owner", active: true })) notFound();
  const event = await getOrganizerPageEvent(id);
  if (event.archivedAt || !event.ticketingMode) notFound();
  const config = await EventTicketConfigDB.findOne({ eventId: id }).select("enabled cancelledAt salesClosedAt publicListing waitlistEnabled autoRefundsAuthorizedAt capacity registrationClosesAt").lean();
  const waiting=await TicketWaitlistDB.countDocuments({eventId:id,status:"waiting"});
  const settings = (await marketplaceSettings());
  const commission=settings?await ticketCommissionRule(scope.organizationId,settings.feeBps).catch(()=>null):null;
  const freeEnabled=(await ticketValue("TICKETING_FREE_ENABLED"))==="true";
  const paidReady = Boolean(commission) && (await ticketValue("TICKETING_SALES_PAUSED")) !== "true" && Boolean(await sellerCredentials(scope.organizationId));
  const design = invitationDesignForClient(event.invitationDraft ?? event.invitationPublished);
  const base="/organizador/eventos/"+encodeURIComponent(id);
  if(!config?.enabled&&!config?.cancelledAt)return <main className="min-w-0"><TicketCreationStudio key={id} eventId={id} localCoverPending={event.localCoverPending===true} event={{ eventName: event.eventName, image: event.image, dateOfEvent: event.dateOfEvent, timeOfEvent: event.timeOfEvent, addressOfEvent: event.addressOfEvent, city: event.city, state: event.state, description: event.ticketDescription ?? design?.message ?? "", category: event.ticketCategory ?? "", ageRating: event.ticketAgeRating ?? "", endsAt: event.ticketEndsAt ?? null, locationUrl: event.locationUrl ?? "", organizerDisplayName: "", publicRules: "" }} paidReady={paidReady} feeBps={commission?.bps ?? null} minimumFeeCents={commission?.minimumPerPaidTicketCents??0} activationEnabled={freeEnabled||paidReady} mode={settings?.mode??"test"} /></main>;
  const tabs=[["overview","Visão geral"],["tickets","Ingressos e lotes"],["people","Participantes"],["finance","Financeiro"],["access","Portaria"],["promotion","Divulgação"],["settings","Configurações"]] as const;
  const requested=(await searchParams)?.section;
  const section=tabs.some(([key])=>key===requested)?requested:"overview";
  const active=!config.cancelledAt;
  const coupons=active&&settings&&(await ticketValue(settings.mode==="test"?"TICKETING_COUPONS_TEST_ENABLED":"TICKETING_COUPONS_ENABLED"))==="true";
  return <main className="mx-auto w-full max-w-6xl min-w-0 space-y-5 px-4 py-5 sm:px-6 lg:px-8">
    <header className="space-y-3">
      <Link href="/organizador/eventos" className="inline-flex min-h-10 items-center text-sm font-medium text-app-brand-ink">← Meus eventos</Link>
      <div className="flex flex-wrap items-start justify-between gap-3 rounded-2xl border border-app-line bg-app-surface p-4 sm:p-6">
        <div className="min-w-0 flex-1 space-y-2">
          <p className="text-xs font-semibold uppercase tracking-wide text-app-ink-muted">Evento com ingressos</p>
          <h1 className="break-words font-heading text-2xl font-bold sm:text-3xl">{event.eventName}</h1>
          <p className="text-sm text-app-ink-muted">{event.dateOfEvent.split("-").reverse().join("/")} · {event.timeOfEvent}</p>
          <span className="inline-flex rounded-full bg-app-surface-muted px-3 py-1 text-xs font-semibold">{!active?"Cancelado":config.salesClosedAt?"Vendas encerradas":"Inscrições abertas"}</span>
        </div>
        <details className="relative shrink-0">
          <summary aria-label="Mais ações do evento" className="flex min-h-11 min-w-11 cursor-pointer list-none items-center justify-center rounded-xl border border-app-line text-xl">⋯</summary>
          <div className="absolute right-0 z-20 mt-2 w-56 rounded-xl border border-app-line bg-app-surface p-2 shadow-lg">
            <Link className="block rounded-lg p-3 text-sm" href={base+"/editar"}>Editar informações</Link>
            <a className="block rounded-lg p-3 text-sm" href={`/api/ticket-marketplace/export?role=organizer&event=${encodeURIComponent(id)}`}>Exportar pedidos</a>
          </div>
        </details>
      </div>
    </header>
    <nav aria-label="Gerenciamento do evento" className="flex gap-1 overflow-x-auto rounded-xl border border-app-line bg-app-surface p-1">
      {tabs.map(([key,label])=><Link key={key} href={base+"/ingressos?section="+key} aria-current={section===key?"page":undefined} className={"flex min-h-11 shrink-0 items-center rounded-lg px-3 text-sm font-semibold "+(section===key?"bg-app-brand text-white":"text-app-ink-muted")}>{label}</Link>)}
    </nav>
    {section==="overview"&&<TicketEventDashboard eventId={id} organizationId={String(scope.organizationId)}/>}
    {section==="tickets"&&<section className="space-y-4"><h2 className="font-heading text-xl font-bold">Ingressos e lotes</h2>{active?<><TicketCloseSales eventId={id} closed={Boolean(config.salesClosedAt)}/>{!config.salesClosedAt&&<><TicketManagement eventId={id} eventName={event.eventName} freeEnabled={freeEnabled||paidReady}/><TicketLotManagement eventId={id} published eventCapacity={config.capacity} registrationClosesAt={config.registrationClosesAt?new Date(config.registrationClosesAt).toISOString():undefined}/></>}</>:<p>Evento cancelado.</p>}</section>}
    {section==="people"&&<section className="space-y-3 rounded-2xl border border-app-line bg-app-surface p-5"><h2 className="font-heading text-xl font-bold">Participantes e pedidos</h2><Link className="inline-flex min-h-11 items-center rounded-xl bg-app-brand px-4 text-sm font-semibold text-white" href={base+"/ingressos/participantes"}>Gerenciar participantes e pedidos</Link></section>}
    {section==="finance"&&<section className="space-y-4 rounded-2xl border border-app-line bg-app-surface p-5"><h2 className="font-heading text-xl font-bold">Financeiro</h2><p className="text-sm text-app-ink-muted">{settings?.mode==="production"?"Recebimentos reais pelo Mercado Pago.":"Vendas pagas conforme configuração do Marketplace."}</p><Link className="block font-semibold underline" href="/organizador/ingressos/recebimentos">Configurar recebimentos Mercado Pago</Link><a className="block font-semibold underline" href={`/api/ticket-marketplace/export?role=organizer&event=${encodeURIComponent(id)}`}>Exportar pedidos deste evento</a></section>}
    {section==="access"&&<section className="space-y-4"><h2 className="font-heading text-xl font-bold">Controle de acesso</h2>{active?<><Link className="inline-flex min-h-11 items-center rounded-xl bg-app-brand px-4 text-sm font-semibold text-white" href={base+"/portaria"}>Abrir portaria</Link><TicketTeam eventId={id}/></>:<p>Evento cancelado.</p>}</section>}
    {section==="promotion"&&<section className="space-y-4"><h2 className="font-heading text-xl font-bold">Divulgação</h2>{active?<><TicketVisibility eventId={id} publicListing={config.publicListing===true} waitlistEnabled={config.waitlistEnabled===true} waiting={waiting}/>{coupons&&settings&&<TicketCoupons eventId={id} mode={settings.mode}/>}</>:<p>Evento cancelado.</p>}</section>}
    {section==="settings"&&<section className="space-y-5"><h2 className="font-heading text-xl font-bold">Configurações</h2><Link className="inline-flex min-h-11 items-center rounded-xl border border-app-line px-4 font-semibold" href={base+"/editar"}>Editar informações do evento</Link><div className="space-y-3 rounded-2xl border border-app-line p-4"><h3 className="font-semibold">Cancelamento e reembolsos</h3><TicketCancellation eventId={id} cancelled={!active} canRefund={Boolean(settings)&&(await ticketValue(settings?.mode==="production"?"TICKETING_REFUNDS_ENABLED":"TICKETING_REFUNDS_TEST_ENABLED"))==="true"} canAutoRefund={await autoRefundsEnabled()} autoRefundAuthorized={Boolean(config.autoRefundsAuthorizedAt)}/></div></section>}
  </main>;
}
export default function Page(props: Props) {
  return <Suspense fallback={<PageSpinner label="Carregando ingressos" />}><Content {...props} /></Suspense>;
}
