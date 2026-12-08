import Link from "next/link";
import {notFound} from "next/navigation";
import {Suspense} from "react";
import {requireOrganizerPage,getOrganizerPageEvent} from "@/lib/organizer-page";
import {ticketValue} from "@/lib/ticketing/settings";
import {ticketMarketplaceMode} from "@/lib/ticketing/marketplace-mode";
import {marketplaceSettings} from "@/lib/ticketing/marketplace";
import OrganizationMemberDB from "@/models/OrganizationMemberDB";
import EventTicketDB from "@/models/EventTicketDB";
import EventTicketLotDB from "@/models/EventTicketLotDB";
import GuestAccountDB from "@/models/GuestAccountDB";
import EventTicketOrderDB from "@/models/EventTicketOrderDB";
import TicketOrderHistory,{type OrderHistoryRow} from "@/components/ticket-order-history";
import {PageSpinner} from "@/components/ui/page-spinner";
type Props={params:Promise<{id:string}>;searchParams:Promise<{status?:string;before?:string;ticket?:string;revisao?:string}>};
async function Content({params,searchParams}:Props){
 const {id}=await params;if(!/^[a-f0-9]{24}$/i.test(id)||await ticketValue("TICKETING_EXPERIMENTAL")!=="true")notFound();
 const scope=await requireOrganizerPage();if(!await OrganizationMemberDB.exists({...scope,active:true,role:"owner"}))notFound();
 const event=await getOrganizerPageEvent(id);if(!event.ticketingMode||event.archivedAt)notFound();
 const raw=await searchParams,status=typeof raw.status==="string"&&["issued","reserved","used","cancelled"].includes(raw.status)?raw.status:"";
 const reviewOnly=raw.revisao==="1";
 const before=typeof raw.before==="string"&&/^[a-f0-9]{24}$/i.test(raw.before)?raw.before:null;
 const ticket=typeof raw.ticket==="string"&&/^[a-f0-9]{24}$/i.test(raw.ticket)?raw.ticket:"";
 const filter={eventId:id,...(status?{status}:{}),...(before?{_id:{$lt:before}}:{}),...(ticket?{_id:ticket}:{})};
 const rows=await EventTicketDB.find(filter).select("_id accountId holderAccountId lotId status checkedInAt").sort({_id:-1}).limit(26).lean(),page=rows.slice(0,25);
 const [people,lots,orders]=await Promise.all([GuestAccountDB.find({_id:{$in:page.map(t=>t.holderAccountId??t.accountId)}}).select("_id name").lean(),EventTicketLotDB.find({eventId:id,organizationId:scope.organizationId,_id:{$in:page.map(t=>t.lotId)}}).select("_id name").lean(),EventTicketOrderDB.find({eventId:id,organizationId:scope.organizationId,mode:ticketMarketplaceMode(),...(reviewOnly?{financialReview:true}:{})}).select("_id status grossCents feeCents financialReview reviewReason refundedCents lastVerifiedAt createdAt expiresAt paymentId refundState refundReason netCents providerFeeCents releaseStatus releaseAt").sort({_id:-1}).limit(50).lean<OrderHistoryRow[]>()]);
 const names=new Map(people.map(x=>[String(x._id),x.name])),lotNames=new Map(lots.map(x=>[String(x._id),x.name]));
 const next=new URLSearchParams({status,before:String(page.at(-1)?._id??"")});if(ticket)next.set("ticket",ticket);if(reviewOnly)next.set("revisao","1");
 return <main className="mx-auto max-w-5xl space-y-5 p-4 sm:p-7"><Link href={"/organizador/eventos/"+id+"/ingressos"} className="underline">Voltar ao evento</Link><h1 className="font-heading text-2xl font-bold">Participantes e pedidos · {event.eventName}</h1><form className="flex flex-wrap gap-3">{reviewOnly&&<input type="hidden" name="revisao" value="1"/>}<label>Estado<select name="status" defaultValue={status} className="ml-2 rounded-lg border p-2"><option value="">Todos</option><option value="issued">Emitidos</option><option value="reserved">Reservados</option><option value="used">Utilizados</option><option value="cancelled">Cancelados</option></select></label><label>Referência do ingresso<input name="ticket" defaultValue={ticket} maxLength={24} pattern="[a-fA-F0-9]{24}" className="ml-2 rounded-lg border p-2"/></label><button className="rounded-lg border px-3">Filtrar</button></form><p className="text-sm">Cada linha representa um ingresso. A consulta não autoriza entrada nem exibe códigos QR. Para localizar pelo e-mail exato, utilize a busca autenticada na portaria, sem colocar o e-mail na URL.</p><Link href={"/portaria/"+id} className="block text-sm underline">Consultar titular na portaria</Link><div className="overflow-x-auto rounded-xl border"><table className="w-full text-left text-sm"><thead><tr>{["Referência","Titular","Lote","Estado","Entrada"].map(x=><th key={x} className="p-3">{x}</th>)}</tr></thead><tbody>{page.map(t=><tr key={String(t._id)} className="border-t"><td className="p-3 font-mono text-xs">{String(t._id)}</td><td className="p-3">{names.get(String(t.holderAccountId??t.accountId))||"Titular"}</td><td className="p-3">{lotNames.get(String(t.lotId))||"Ingresso"}</td><td className="p-3">{{issued:"Emitido",reserved:"Reservado",used:"Utilizado",cancelled:"Cancelado"}[t.status as "issued"|"reserved"|"used"|"cancelled"]??"Indisponível"}</td><td className="p-3">{t.checkedInAt?new Intl.DateTimeFormat("pt-BR",{dateStyle:"short",timeStyle:"short",timeZone:"America/Sao_Paulo"}).format(t.checkedInAt):"—"}</td></tr>)}</tbody></table>{!page.length&&<p className="p-3">Nenhum ingresso encontrado.</p>}</div>{rows.length>25&&<Link className="underline" href={"?"+next.toString()}>Próxima página</Link>}<section id="pedidos" className="scroll-mt-24 space-y-3"><h2 className="font-heading text-lg font-bold">{reviewOnly?"Pedidos em revisão":"Pedidos do evento"}</h2>{reviewOnly?<Link href={"/organizador/eventos/"+id+"/ingressos/participantes#pedidos"} className="inline-flex min-h-11 items-center underline">Mostrar todos os pedidos</Link>:<p className="text-sm">Últimos 50 pedidos deste evento. O relatório completo está disponível na exportação financeira.</p>}<TicketOrderHistory rows={orders} role="organizer" canReconcile={Boolean(await marketplaceSettings())}/></section></main>;
}
export default function Page(props:Props){return <Suspense fallback={<PageSpinner label="Carregando participantes"/>}><Content {...props}/></Suspense>;}
