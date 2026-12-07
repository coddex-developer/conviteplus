import { ticketValue } from "@/lib/ticketing/settings";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import Link from "next/link";
import type { Metadata } from "next";
import dbConnect from "@/lib/mongodb";
import { isEventPublicationActive } from "@/lib/billing";
import EventDB from "@/models/EventDB";
import EventTicketConfigDB from "@/models/EventTicketConfigDB";
import EventTicketLotDB from "@/models/EventTicketLotDB";
import { getGuestSessionFromCookies } from "@/lib/guest-auth";
import { sellerCredentials } from "@/lib/ticketing/marketplace";
import { PageSpinner } from "@/components/ui/page-spinner";
import TicketRegistration from "@/components/guest/ticket-registration";
import TicketPass from "@/components/guest/ticket-pass";
import TicketEventSummary from "@/components/guest/ticket-event-summary";
import { invitationDesignForClient } from "@/lib/invitation-design";
import TicketWaitlistDB from "@/models/TicketWaitlistDB";
import TicketWaitlist from "@/components/guest/ticket-waitlist";
import TicketTraffic from "@/components/guest/ticket-traffic";
import {ticketIndexV2Ready} from "@/lib/ticketing/index-readiness";
import { sequenceOpen,type SequenceLot } from "@/lib/ticketing/lot-sequence-rules";
export const metadata: Metadata = { title: "ConvitePlus | Ingressos", robots: { index: false, follow: false } };
type Lot = SequenceLot & {name:string;priceCents:number;startsAt:Date;entryClosesAt?:Date|null};
async function Content({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if ((await ticketValue("TICKETING_EXPERIMENTAL")) !== "true" || (await ticketValue("TICKETING_FREE_ENABLED")) !== "true" || !/^[a-f0-9]{24}$/i.test(id)) notFound();
  await dbConnect();
  const event = await EventDB.findOne({ _id: id, published: true, archivedAt: null, ticketingMode: true }).select("eventName organizationId billingGrant published rsvpDeadline dateOfEvent timeOfEvent addressOfEvent city state image invitationPublished").lean();
  if (!event || !await isEventPublicationActive(event)) notFound();
  const config = await EventTicketConfigDB.findOne({ eventId: id }).lean();
  if (!config || !config.enabled && !config.cancelledAt) notFound();
  if (config.cancelledAt) return <main className="mx-auto max-w-3xl space-y-3 p-6"><h1 className="text-2xl font-bold">{event.eventName}</h1><p>Evento cancelado.</p><p className="whitespace-pre-wrap">{config.cancellationReason}</p><Link href="/convidado/ingressos">Consultar pedidos e devoluções</Link></main>;
  const now = new Date();
  const open = config.registrationClosesAt > now && (!event.rsvpDeadline || event.rsvpDeadline > now);
  const paidEnabled = (await ticketValue("TICKETING_SALES_PAUSED")) !== "true" && Boolean(event.organizationId && await sellerCredentials(event.organizationId));
  const couponEnabled = (await ticketValue("TICKETING_COUPONS_TEST_ENABLED")) === "true";
  const all = open ? await EventTicketLotDB.find({eventId:id,organizationId:event.organizationId}).select("name priceCents capacity allocated entryClosesAt predecessorLotId status startsAt endsAt").sort({startsAt:1}).limit(100).lean<Lot[]>() : [];
  const byId=new Map<string,SequenceLot>(all.map(lot=>[String(lot._id),lot]));
  const lots=all.filter(lot=>lot.status==="active"&&lot.startsAt<=now&&new Date(lot.endsAt)>now&&(lot.allocated??0)<lot.capacity&&(paidEnabled||lot.priceCents===0)&&sequenceOpen(lot,byId,now));
  const identity = await getGuestSessionFromCookies();
  const multi=paidEnabled&&await ticketIndexV2Ready();
  const wait=identity?await TicketWaitlistDB.findOne({eventId:id,accountId:identity.accountId,status:{$in:["waiting","notified"]}}).select("status").lean():null;
  const full=Boolean(open&&(config.allocated>=Math.min(config.capacity,event.billingGrant?.peoplePerEvent??0)||!lots.length));
  return <main className="app-scope mx-auto min-h-screen max-w-3xl space-y-5 bg-app-canvas p-4 text-app-ink sm:p-8">
    <Link href="/" className="text-sm font-semibold text-app-brand-ink">ConvitePlus</Link>
    {open ? <TicketEventSummary event={{ eventName: event.eventName, dateOfEvent: event.dateOfEvent, timeOfEvent: event.timeOfEvent, addressOfEvent: event.addressOfEvent, city: event.city, state: event.state, image: event.image, description: invitationDesignForClient(event.invitationPublished)?.message ?? "", design: invitationDesignForClient(event.invitationPublished), organizerDisplayName: config.organizerDisplayName ?? "", publicRules: config.publicRules ?? "" }} /> : <h1 className="font-heading text-3xl font-bold break-words">{event.eventName}</h1>}
    <p className="text-app-ink-muted">{open ? "Escolha seu ingresso. Compras múltiplas são oferecidas quando habilitadas. Compras pagas disponíveis apenas em ambiente de teste." : "Inscrições encerradas."}</p>
    {lots.map((lot: Lot) => <TicketPass key={String(lot._id)} appearance={config.ticketAppearance} title={lot.name}><div className="space-y-3"><p>{lot.priceCents > 0 ? new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(lot.priceCents / 100) + " · Teste" : "Gratuito"} · {Math.max(0, Math.min(lot.capacity - (lot.allocated ?? 0), config.capacity - config.allocated, (event.billingGrant?.peoplePerEvent ?? 0) - config.allocated))} vagas disponíveis</p>{lot.entryClosesAt && <p className="text-sm">Entrada até {new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeStyle: "short", timeZone: "America/Sao_Paulo" }).format(lot.entryClosesAt)}</p>}{identity ? <TicketRegistration eventId={id} lotId={String(lot._id)} paid={lot.priceCents > 0} priceCents={lot.priceCents} coupons={paidEnabled&&couponEnabled} maxQuantity={multi?Math.max(1,Math.min(10,lot.capacity-(lot.allocated??0),config.capacity-config.allocated,(event.billingGrant?.peoplePerEvent??0)-config.allocated)):1} /> : <Link href={`/convidado/entrar?next=${encodeURIComponent("/ingressos/" + id)}`} className="inline-flex rounded-xl border px-4 py-3 font-semibold">Entrar para inscrever-se</Link>}</div></TicketPass>)}
    {open && !lots.length && <p>Nenhum lote está disponível neste horário.</p>}
    {config.waitlistEnabled&&open&&(full||wait)&& (identity?<TicketWaitlist eventId={id} joined={Boolean(wait)}/>:<Link href={"/convidado/entrar?next="+encodeURIComponent("/ingressos/"+id)}>Entrar para consultar a lista de espera</Link>)}
    {open&&<TicketTraffic eventId={id}/>}
    {identity && <Link href="/convidado/ingressos" className="underline">Meus ingressos</Link>}
  </main>;
}
export default function Page(props: { params: Promise<{ id: string }> }) { return <Suspense fallback={<PageSpinner label="Carregando inscrições" />}><Content {...props} /></Suspense>; }
