import {RichTextHtmlRenderer} from "@/components/ui/rich-text/rich-text-html-renderer";
import { ticketValue } from "@/lib/ticketing/settings";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import Link from "next/link";
import type { Metadata } from "next";
import dbConnect from "@/lib/mongodb";
import EventDB from "@/models/EventDB";
import EventTicketConfigDB from "@/models/EventTicketConfigDB";
import EventTicketLotDB from "@/models/EventTicketLotDB";
import { getGuestSessionFromCookies } from "@/lib/guest-auth";
import { sellerCredentials,marketplaceSettings } from "@/lib/ticketing/marketplace";
import { PageSpinner } from "@/components/ui/page-spinner";
import TicketPurchasePanel from "@/components/guest/ticket-purchase-panel";
import TicketEventSummary from "@/components/guest/ticket-event-summary";
import { invitationDesignForClient } from "@/lib/invitation-design";
import { getGuestWaitlist } from "@/lib/ticketing/waitlist";
import TicketWaitlist from "@/components/guest/ticket-waitlist";
import TicketTraffic from "@/components/guest/ticket-traffic";
import {ticketIndexV2Ready} from "@/lib/ticketing/index-readiness";
import { sequenceOpen,type SequenceLot } from "@/lib/ticketing/lot-sequence-rules";
import TicketEventShare from "@/components/guest/ticket-event-share";
import { ticketCatalogReturnTo } from "@/features/guest/ui/guest-presentation";
export async function generateMetadata({params}:Props):Promise<Metadata>{
 const fallback:Metadata={title:"ConvitePlus | Ingressos",robots:{index:false,follow:false}};
 const {id}=await params;if((process.env.VERCEL_ENV||process.env.NODE_ENV)!=="production"||await ticketValue("TICKETING_EXPERIMENTAL")!=="true"||!/^[a-f0-9]{24}$/i.test(id))return fallback;
 await dbConnect();
 const config=await EventTicketConfigDB.exists({eventId:id,publicListing:true,enabled:true,cancelledAt:null,publicationPausedAt:null,salesClosedAt:null,registrationClosesAt:{$gt:new Date()}});
 if(!config)return fallback;
 const event=await EventDB.findOne({_id:id,ticketingMode:true,published:true,archivedAt:null,$or:[{rsvpDeadline:null},{rsvpDeadline:{$gt:new Date()}}]}).select("eventName ticketDescription city state").lean();if(!event)return fallback;
 const title=event.eventName+" | ConvitePlus",description=(event.ticketDescription||"Ingressos para evento em "+event.city+" · "+event.state).slice(0,160);
 return {title,description,robots:{index:true,follow:true},openGraph:{title,description,type:"website"},twitter:{card:"summary",title,description}};
}
type Lot = SequenceLot & {name:string;description?:string;descriptionRich?:unknown;priceCents:number;maxPerBuyer?:number;startsAt:Date;entryClosesAt?:Date|null};
type Props = { params: Promise<{ id: string }>; searchParams: Promise<{lot?:string;quantity?:string;cart?:string;returnTo?:string}> };
async function Content({ params,searchParams }: Props) {
  const { id } = await params;
  const selection=await searchParams;
  const catalogReturnTo=ticketCatalogReturnTo(selection.returnTo);
  const initialQuantity=typeof selection.quantity==="string"&&/^\d{1,2}$/.test(selection.quantity)?Number(selection.quantity):1;
  if ((await ticketValue("TICKETING_EXPERIMENTAL")) !== "true" || !/^[a-f0-9]{24}$/i.test(id)) notFound();
  await dbConnect();
  const event = await EventDB.findOne({ _id: id, published: true, archivedAt: null, ticketingMode: true }).select("eventName organizationId billingGrant published rsvpDeadline dateOfEvent timeOfEvent addressOfEvent city state image invitationPublished ticketDescription ticketDescriptionRich ticketCategory ticketAgeRating ticketEndsAt locationUrl").lean();
  if (!event) notFound();
  const config = await EventTicketConfigDB.findOne({ eventId: id }).lean();
  if (!config || !config.enabled && !config.cancelledAt) notFound();
  if (config.cancelledAt) return <main className="mx-auto max-w-3xl space-y-3 p-6"><h1 className="text-2xl font-bold">{event.eventName}</h1><p>Evento cancelado.</p><p className="whitespace-pre-wrap">{config.cancellationReason}</p><Link href="/convidado/ingressos">Consultar pedidos e devoluções</Link></main>;
  if (config.publicationPausedAt) notFound();
  const now = new Date();
  const open = !config.salesClosedAt && config.registrationClosesAt > now && (!event.rsvpDeadline || event.rsvpDeadline > now);
  const settings=await marketplaceSettings();
  const paidEnabled = Boolean(settings)&&(await ticketValue("TICKETING_SALES_PAUSED")) !== "true" && Boolean(event.organizationId && await sellerCredentials(event.organizationId));
  const couponEnabled = Boolean(settings&&(await ticketValue(settings.mode==="test"?"TICKETING_COUPONS_TEST_ENABLED":"TICKETING_COUPONS_ENABLED")) === "true");
  const all = open ? await EventTicketLotDB.find({eventId:id,organizationId:event.organizationId}).select("name description descriptionRich priceCents capacity maxPerBuyer allocated entryClosesAt predecessorLotId status startsAt endsAt").sort({startsAt:1}).limit(100).lean<Lot[]>() : [];
  const byId=new Map<string,SequenceLot>(all.map(lot=>[String(lot._id),lot]));
  const currentLots=all.filter(lot=>lot.status==="active"&&lot.startsAt<=now&&new Date(lot.endsAt)>now&&sequenceOpen(lot,byId,now));
  const freeEnabled=(await ticketValue("TICKETING_FREE_ENABLED"))==="true";
  const lots=currentLots.filter(lot=>lot.priceCents===0?freeEnabled:paidEnabled);
  const identity = await getGuestSessionFromCookies();
  const multi=paidEnabled&&await ticketIndexV2Ready();
  const wait=identity?await getGuestWaitlist(id,identity.accountId):null;
  const offered=Boolean(config.waitlistEnabled&&open&&wait?.status==="offered"&&wait.offer);
  const full=Boolean(open&&currentLots.length>0&&(config.allocated>=config.capacity||currentLots.every(lot=>(lot.allocated??0)>=lot.capacity)));
  const remaining=Math.max(0,config.capacity-config.allocated);
  const choices=lots.map(lot=>({id:String(lot._id),name:lot.name,description:lot.description,descriptionRich:lot.descriptionRich,priceCents:lot.priceCents,available:Math.max(0,Math.min(remaining,lot.capacity-(lot.allocated??0))),maxQuantity:Math.max(0,Math.min(lot.priceCents>0&&multi?10:1,config.maxPerBuyer??10,lot.maxPerBuyer??10,remaining,lot.capacity-(lot.allocated??0))),entryClosesAt:lot.entryClosesAt?new Date(lot.entryClosesAt).toISOString():null}));
  return <div className="app-scope min-h-screen bg-app-canvas pb-20 text-app-ink lg:pb-0">
    <header className="sticky top-0 z-20 border-b border-app-line bg-app-surface"><div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3 sm:px-8"><Link href="/" className="flex items-center gap-2 font-heading text-xl font-bold"><img src="/images/logo.png" alt="" className="size-9 object-contain"/>ConvitePlus</Link><Link className="rounded-xl border border-app-line px-4 py-2 text-sm font-semibold" href={identity?"/convidado/ingressos":"/convidado/entrar?next="+encodeURIComponent("/ingressos/"+id)}>{identity?"Meus ingressos":"Entrar"}</Link></div></header>
    <main className="mx-auto max-w-7xl space-y-5 px-4 py-6 sm:px-8">
      <Link href={catalogReturnTo} className="inline-flex min-h-11 items-center text-sm font-semibold text-app-brand-ink">← Voltar aos eventos</Link>
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(320px,380px)] lg:gap-8">
        <div className="space-y-3">{open&&<TicketEventShare eventId={id} eventName={event.eventName}/>}{open?<TicketEventSummary descriptionContent={<RichTextHtmlRenderer value={event.ticketDescriptionRich} fallback={event.ticketDescription??invitationDesignForClient(event.invitationPublished)?.message??""} className="text-sm sm:text-base"/>} rulesContent={<RichTextHtmlRenderer value={config.publicRulesRich} fallback={config.publicRules??""} className="text-sm"/>} event={{eventName:event.eventName,dateOfEvent:event.dateOfEvent,timeOfEvent:event.timeOfEvent,addressOfEvent:event.addressOfEvent,city:event.city,state:event.state,image:event.image,descriptionRich:event.ticketDescriptionRich,description:event.ticketDescription??invitationDesignForClient(event.invitationPublished)?.message??"",category:event.ticketCategory??"",ageRating:event.ticketAgeRating??"",endsAt:event.ticketEndsAt??null,locationUrl:event.locationUrl??"",organizerDisplayName:config.organizerDisplayName??"",publicRules:config.publicRules??"",publicRulesRich:config.publicRulesRich}}/>:<h1 className="font-heading text-3xl font-bold break-words">{event.eventName}</h1>}</div>
        <aside id="ticket-purchase" className="space-y-4 lg:sticky lg:top-24">{!offered&&<TicketPurchasePanel eventId={id} lots={choices} authenticated={Boolean(identity)} coupons={paidEnabled&&couponEnabled} mode={settings?.mode??"test"} open={open} initialLot={typeof selection.lot==="string"?selection.lot:undefined} initialQuantity={initialQuantity} multi={multi} remaining={Math.min(remaining,config.maxPerBuyer??10)} buyerLimit={config.maxPerBuyer??10} initialCart={typeof selection.cart==="string"?selection.cart:undefined} catalogReturnTo={catalogReturnTo}/>}
        {config.waitlistEnabled&&open&&(full||wait&&wait.status!=="withdrawn")&&(identity?<TicketWaitlist key={wait?.offer?.id??wait?.status??"new"} eventId={id} state={wait} lotName={all.find(lot=>String(lot._id)===wait?.offer?.lotId)?.name} now={now.getTime()} coupons={paidEnabled&&couponEnabled} mode={settings?.mode??"test"} purchasingEnabled={wait?.offer?.priceCents===0?freeEnabled:paidEnabled}/>:<Link className="inline-flex min-h-11 items-center text-sm font-semibold text-app-brand-ink" href={"/convidado/entrar?next="+encodeURIComponent("/ingressos/"+id)}>Entrar para consultar a lista de espera</Link>)}</aside>
      </div>{open&&<TicketTraffic eventId={id}/>}
    </main><footer className="border-t border-app-line px-4 py-6 text-center text-sm text-app-ink-muted">ConvitePlus · Plataforma de convites e ingressos</footer>
  </div>;
}
export default function Page(props: Props) { return <Suspense fallback={<PageSpinner label="Carregando inscrições" />}><Content {...props} /></Suspense>; }
