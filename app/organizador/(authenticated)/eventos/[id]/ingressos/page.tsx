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

type Props = { params: Promise<{ id: string }> };
async function Content({ params }: Props) {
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
  return <main className={config?.enabled||config?.cancelledAt?"mx-auto max-w-4xl space-y-4 p-4 sm:p-7":"min-w-0"}>
    {(config?.enabled||config?.cancelledAt)&&<><Link href="/organizador/eventos" className="text-sm font-semibold text-app-brand-ink">Voltar aos meus eventos</Link>
    <Link href={`/organizador/eventos/${encodeURIComponent(id)}/editar`} className="block text-sm font-semibold text-app-brand-ink">Editar informações do evento</Link>
    <h1 className="font-heading text-2xl font-bold">{config?.enabled || config?.cancelledAt ? "Gestão de ingressos" : "Criar evento com ingressos"}</h1></>}
    {(config?.enabled || config?.cancelledAt) && <><Link href="/organizador/ingressos/recebimentos" className="inline-flex min-h-11 items-center rounded-xl border border-app-line px-3 font-semibold text-app-brand-ink">Configurar recebimentos Mercado Pago</Link>
    <Link href={"/organizador/eventos/"+id+"/ingressos/participantes"} className="block font-semibold underline">Gerenciar participantes e pedidos</Link>
    <a href={`/api/ticket-marketplace/export?role=organizer&event=${encodeURIComponent(id)}`} className="block font-semibold underline">Exportar pedidos deste evento</a>
    <p className="text-sm text-app-ink-muted">Configure ingressos e lotes. {settings?.mode==="production"?"Recebimentos reais pelo Mercado Pago.":"Vendas pagas disponíveis conforme a configuração do Marketplace."}</p>
    {config&&<TicketEventDashboard eventId={id} organizationId={String(scope.organizationId)}/>}</>}
    {config?.cancelledAt ? null : !config?.enabled ? <TicketCreationStudio key={id} eventId={id} localCoverPending={event.localCoverPending===true} event={{ eventName: event.eventName, image: event.image, dateOfEvent: event.dateOfEvent, timeOfEvent: event.timeOfEvent, addressOfEvent: event.addressOfEvent, city: event.city, state: event.state, descriptionRich: event.ticketDescriptionRich, description: event.ticketDescription ?? design?.message ?? "", category: event.ticketCategory ?? "", ageRating: event.ticketAgeRating ?? "", endsAt: event.ticketEndsAt ?? null, locationUrl: event.locationUrl ?? "", organizerDisplayName: "", publicRules: "" }} paidReady={paidReady} feeBps={commission?.bps ?? null} minimumFeeCents={commission?.minimumPerPaidTicketCents??0} activationEnabled={freeEnabled||paidReady} mode={settings?.mode??"test"} /> : <><TicketCloseSales eventId={id} closed={Boolean(config.salesClosedAt)}/>{!config.salesClosedAt&&<><TicketManagement eventId={id} eventName={event.eventName} freeEnabled={freeEnabled||paidReady} /><TicketLotManagement eventId={id} published eventCapacity={config.capacity} registrationClosesAt={config.registrationClosesAt ? new Date(config.registrationClosesAt).toISOString() : undefined} /></>}<Link className="block underline" href={"/organizador/eventos/"+id+"/portaria"}>Abrir portaria</Link></>}
    {config?.enabled&&!config.cancelledAt&&settings&&(await ticketValue(settings.mode==="test"?"TICKETING_COUPONS_TEST_ENABLED":"TICKETING_COUPONS_ENABLED"))==="true"&&<TicketCoupons eventId={id} mode={settings.mode}/>}
    {config?.enabled&&!config.cancelledAt&&<TicketVisibility eventId={id} publicListing={config.publicListing===true} waitlistEnabled={config.waitlistEnabled===true} waiting={waiting}/>}
    {config?.enabled && !config.cancelledAt && <TicketTeam eventId={id} />}
    {config && (config.enabled || config.cancelledAt) && <TicketCancellation eventId={id} cancelled={Boolean(config.cancelledAt)} canRefund={Boolean(settings)&&(await ticketValue(settings?.mode==="production"?"TICKETING_REFUNDS_ENABLED":"TICKETING_REFUNDS_TEST_ENABLED"))==="true"} canAutoRefund={(await autoRefundsEnabled())} autoRefundAuthorized={Boolean(config.autoRefundsAuthorizedAt)} />}
  </main>;
}
export default function Page(props: Props) {
  return <Suspense fallback={<PageSpinner label="Carregando ingressos" />}><Content {...props} /></Suspense>;
}
