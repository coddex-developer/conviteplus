import { requestTimeMs } from "@/lib/server-request-time";
import {RichTextHtmlRenderer} from "@/components/ui/rich-text/rich-text-html-renderer";
import {ticketMarketplaceMode} from "@/lib/ticketing/marketplace-mode";
import { ticketValue } from "@/lib/ticketing/settings";
import { Suspense } from "react";
import { notFound, redirect } from "next/navigation";
import Link from "next/link";
import dbConnect from "@/lib/mongodb";
import { getGuestSessionFromCookies } from "@/lib/guest-auth";
import GuestAccountDB from "@/models/GuestAccountDB";
import EventTicketLotDB from "@/models/EventTicketLotDB";
import {richTextToPlain} from "@/lib/rich-text/document";
import {TicketInfoPrint} from "@/components/guest/ticket-info-print";
import EventTicketDB from "@/models/EventTicketDB";
import EventDB from "@/models/EventDB";
import { PageSpinner } from "@/components/ui/page-spinner";
import TicketOrderHistory, { type OrderHistoryRow } from "@/components/ticket-order-history";
import EventTicketOrderDB from "@/models/EventTicketOrderDB";
import { marketplaceSettings } from "@/lib/ticketing/marketplace";
import TicketWalletActions from "@/components/guest/ticket-wallet-actions";
import GoogleWalletCard from "@/components/guest/google-wallet-card";
import {appleWalletSettings} from "@/lib/ticketing/apple-wallet";
import {googleWalletSettings} from "@/lib/ticketing/google-wallet";
import TicketPass from "@/components/guest/ticket-pass";
import TicketTransfer from "@/components/guest/ticket-transfer";
import {getOrganizerPublicContact} from "@/lib/organizer-public-contact";
import {organizerWhatsAppMessage,organizerWhatsAppUrl} from "@/lib/phone";
import {holderFilter} from "@/lib/ticketing/holder";
import EventTicketConfigDB from "@/models/EventTicketConfigDB";
import TicketWaitlistDB from "@/models/TicketWaitlistDB";

type TicketRow = { _id: unknown; eventId: unknown; lotId?:unknown; orderId?: unknown;seatNumber?:number; status: "reserved" | "issued" | "used" | "cancelled" };
type EventRow = { _id: unknown; organizationId?:unknown;ticketEndsAt?:string|null; ticketDescription?:string; ticketDescriptionRich?:unknown; eventName?: string; dateOfEvent?: string; timeOfEvent?: string };
const labels = { reserved: "Aguardando pagamento ou conciliação", issued: "Válido", used: "Utilizado", cancelled: "Cancelado" };
async function Content() {
  if ((await ticketValue("TICKETING_EXPERIMENTAL")) !== "true") notFound();
  const identity = await getGuestSessionFromCookies();
  const now = await requestTimeMs();
  if (!identity) redirect("/convidado/entrar");
  await dbConnect();
  const verified = await GuestAccountDB.exists({ _id: identity.accountId, active: { $ne: false }, emailVerified: true });
  const tickets = verified ? await EventTicketDB.find(holderFilter(identity.accountId)).select("_id eventId lotId status orderId seatNumber").sort({ _id: -1 }).limit(100).lean<TicketRow[]>() : [];
  const events = tickets.length ? await EventDB.find({ _id: { $in: tickets.map((ticket: TicketRow) => ticket.eventId) }, ticketingMode:true, archivedAt: null }).select("_id eventName dateOfEvent timeOfEvent organizationId ticketEndsAt ticketDescription ticketDescriptionRich").lean<EventRow[]>() : [];
  const lotIds=tickets.flatMap(t=>t.lotId?[t.lotId]:[]);
  const lots=lotIds.length?await EventTicketLotDB.find({_id:{$in:lotIds},eventId:{$in:tickets.map(t=>t.eventId)}}).select("_id eventId name description descriptionRich").lean():[];
  const lotsById=new Map(lots.map(l=>[String(l._id),l] as const));
  const byId = new Map(events.map((event: EventRow) => [String(event._id), event] as const));
  const orgIds=[...new Set(events.map(e=>String(e.organizationId??"")).filter(id=>/^[a-f0-9]{24}$/i.test(id)))];
  const contacts=new Map(await Promise.all(orgIds.map(async id=>[id,await getOrganizerPublicContact(id)] as const)));
  const history = verified ? await EventTicketOrderDB.find({ accountId: identity.accountId, mode:ticketMarketplaceMode() }).select("_id status grossCents feeCents financialReview reviewReason refundedCents lastVerifiedAt createdAt expiresAt paymentId refundState refundReason netCents providerFeeCents releaseStatus releaseAt").sort({ _id: -1 }).limit(50).lean<OrderHistoryRow[]>() : [];
  const paidIds=tickets.filter(t=>t.orderId).map(t=>t.orderId);
  const allowedOrders=paidIds.length?await EventTicketOrderDB.find({_id:{$in:paidIds},mode:ticketMarketplaceMode(),status:"approved",financialReview:{$ne:true}}).select("_id").lean():[];
  const allowed=new Set(allowedOrders.map(row=>String(row._id)));
  const blockedOrders=new Set(paidIds.map(String).filter(id=>!allowed.has(id)));
  const configs=await EventTicketConfigDB.find({eventId:{$in:tickets.map(t=>t.eventId)}}).select("eventId enabled cancelledAt ticketAppearance publicRules publicRulesRich").lean();
  const configsByEvent=new Map(configs.map(row=>[String(row.eventId),row] as const));
  const googleWalletReady=Boolean(googleWalletSettings()),appleWalletReady=Boolean(appleWalletSettings());
  const transfers=(await ticketValue("TICKETING_TRANSFER_ENABLED"))==="true";
  const waiting=verified?await TicketWaitlistDB.find({accountId:identity.accountId,status:{$in:["waiting","notified"]}}).select("eventId status").sort({_id:-1}).limit(50).lean():[];
  return <main className="mx-auto max-w-4xl space-y-5 p-4 sm:p-7">
    <Link href="/convidado" className="text-sm font-semibold text-app-brand-ink">Voltar ao início</Link>
    <h1 className="font-heading text-2xl font-bold">Meus ingressos</h1>
    <p className="text-sm text-app-ink-muted">Consulte seus ingressos e os respectivos estados. Nunca compartilhe seu código de entrada.</p>
    {verified&&transfers&&<TicketTransfer/>}
    {!verified ? <p className="rounded-xl border border-app-line bg-app-surface p-4">Verifique o e-mail da sua conta para acessar seus ingressos.</p> : !tickets.length ? <p className="rounded-xl border border-app-line bg-app-surface p-4">Você ainda não possui ingressos.</p> : <section className="grid gap-3 sm:grid-cols-2">
      {tickets.map((ticket: TicketRow) => {
        const event = byId.get(String(ticket.eventId));
        const candidate=lotsById.get(String(ticket.lotId));
        const lot=candidate&&String(candidate.eventId)===String(ticket.eventId)?candidate:undefined;
        const config = configsByEvent.get(String(ticket.eventId));
        const support=event?organizerWhatsAppUrl(contacts.get(String(event.organizationId)),organizerWhatsAppMessage(event.eventName??"Evento")):null;
        const ended=Boolean(event?.ticketEndsAt&&Date.parse(event.ticketEndsAt)<=now);
        const usable = !ended&&ticket.status === "issued" && Boolean(event && config?.enabled && !config.cancelledAt && (!ticket.orderId || !blockedOrders.has(String(ticket.orderId))));
        const status = config?.cancelledAt ? "Evento cancelado" : ended&&ticket.status==="issued" ? "Evento encerrado" : ticket.status === "issued" && !usable ? "Acesso indisponível · consulte o status" : labels[ticket.status] ?? "Indisponível";
        const subtitle = event?.dateOfEvent ? event.dateOfEvent.split("-").reverse().join("/") + (event.timeOfEvent ? " · " + event.timeOfEvent : "") : undefined;
        return <TicketPass key={String(ticket._id)} appearance={config?.ticketAppearance} title={event?.eventName || "Evento indisponível"} subtitle={subtitle} status={status}>
          {Boolean(ticket.orderId) && <p className="mb-3 text-xs font-medium">Ingresso {ticket.seatNumber??1}</p>}
          {usable ? <><TicketWalletActions eventId={String(ticket.eventId)} ticketId={String(ticket._id)} paid={Boolean(ticket.orderId)} />{googleWalletReady&&<GoogleWalletCard ticketId={String(ticket._id)}/>} {appleWalletReady&&<div className="space-y-2 border-t border-app-line pt-3"><a href={"/api/guest/tickets/"+encodeURIComponent(String(ticket._id))+"/apple-wallet"} className="inline-flex min-h-11 items-center rounded-xl border border-app-line px-3 text-sm font-semibold">Adicionar cartão ao Apple Wallet</a><p className="text-xs text-app-ink-muted">Cartão informativo, sem código de entrada. Consulte a carteira autenticada para validar o ingresso.</p></div>}{transfers&&<TicketTransfer ticketId={String(ticket._id)}/>}</> : <p className="text-sm text-app-ink-muted">Consulte o histórico de pedidos ou o organizador. Nenhum código de entrada disponível.</p>}
          {usable&&(lot?.description||lot?.descriptionRich||event?.ticketDescription||config?.publicRules||event?.ticketDescriptionRich||config?.publicRulesRich)?<details className="mt-3 border-t border-app-line pt-3"><summary className="cursor-pointer text-sm font-semibold">Informações e regras do evento</summary><div className="mt-3 space-y-4">{lot&&<RichTextHtmlRenderer value={lot.descriptionRich} fallback={lot.description??""}/>}<RichTextHtmlRenderer value={event?.ticketDescriptionRich} fallback={event?.ticketDescription??""}/><RichTextHtmlRenderer value={config?.publicRulesRich} fallback={config?.publicRules??""}/></div></details>:null}
          {usable&&<TicketInfoPrint title={event?.eventName??"Evento"} subtitle={subtitle??""} information={[lot?.name??"",richTextToPlain(lot?.descriptionRich)||lot?.description||"",richTextToPlain(event?.ticketDescriptionRich)||event?.ticketDescription||"",richTextToPlain(config?.publicRulesRich)||config?.publicRules||""].filter(Boolean)}/>}
           {support&&<a href={support} target="_blank" rel="noopener noreferrer" className="mt-3 inline-flex min-h-11 items-center rounded-lg border border-app-line px-3 text-sm font-semibold">Suporte do organizador via WhatsApp</a>}
        </TicketPass>;
      })}
    </section>}
    {waiting.length>0&&<section className="space-y-2 rounded-xl border p-4"><h2 className="font-semibold">Listas de espera</h2>{waiting.map(row=><div key={String(row._id)}><Link href={"/ingressos/"+String(row.eventId)} className="underline">Consultar evento</Link> · {row.status==="notified"?"Vagas identificadas, sem reserva":"Aguardando vagas"}</div>)}</section>}
    <TicketOrderHistory rows={history} role="guest" canReconcile={Boolean((await marketplaceSettings()))} />
  </main>;
}
export default function Page() {
  return <Suspense fallback={<PageSpinner label="Carregando ingressos" />}><Content /></Suspense>;
}
