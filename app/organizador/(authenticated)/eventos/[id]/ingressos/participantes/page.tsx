import { AppPage } from "@/components/ui/app-surfaces";
import { PageHeader } from "@/components/ui/page-header";
import { Button, buttonVariants } from "@/components/ui/button";
import { ParticipantExportButton } from "@/components/organizer/participant-export-button";
import { EmptyState } from "@/components/ui/empty-state";
import { ticketParticipantLabels } from "@/features/events/domain/participant-export";
import { ControlInput, ControlSelect } from "@/components/ui/controls";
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
 const base = "/organizador/eventos/" + id;
 const first = new URLSearchParams(); if (status) first.set("status", status); if (ticket) first.set("ticket", ticket); if (reviewOnly) first.set("revisao", "1");
 const entryTime = (value: Date | null | undefined) => value ? new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeStyle: "short", timeZone: "America/Sao_Paulo" }).format(value) : "Sem entrada registrada";
 return <AppPage as="section" className="space-y-5">
   <PageHeader eyebrow="Inscrições" title="Participantes e pedidos" description={event.eventName} actions={<Link href={base} className={buttonVariants({ variant: "outline" })}>Visão geral do evento</Link>} />
   <form className="grid items-end gap-3 sm:grid-cols-[1fr_1fr_auto]" role="search" aria-label="Filtrar participantes">
     {reviewOnly && <ControlInput type="hidden" name="revisao" value="1" />}
     <label className="grid gap-1.5 text-sm font-medium">Estado do ingresso<ControlSelect name="status" defaultValue={status}><option value="">Todos</option>{Object.entries(ticketParticipantLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</ControlSelect></label>
     <label className="grid gap-1.5 text-sm font-medium">Referência do ingresso<ControlInput name="ticket" defaultValue={ticket} maxLength={24} pattern="[a-fA-F0-9]{24}" placeholder="Referência de 24 caracteres" /></label><Button type="submit">Filtrar</Button>
   </form>
   <div className="flex flex-wrap items-center gap-3"><ParticipantExportButton eventId={id} status={status} />{(status || ticket) && <Link href={`${base}/ingressos/participantes`} className="text-sm text-app-brand-ink underline">Limpar filtros</Link>}<Link href={`${base}/portaria`} className={buttonVariants({ variant: "outline" })}>Buscar titular na portaria</Link></div>
   <p className="text-sm leading-6 text-app-ink-muted">Cada linha representa um ingresso. Para localizar por e-mail, use a busca autenticada na portaria. O CSV inclui todos os participantes do estado escolhido, até 10.000 por arquivo, sem códigos QR.</p>
   {!page.length ? <EmptyState title="Nenhum ingresso nesta consulta" description={status || ticket ? "Confira a referência ou limpe os filtros." : "Os participantes aparecerão aqui quando as primeiras inscrições forem registradas."} /> : <>
     <ul className="divide-y divide-app-line rounded-app-xl border border-app-line bg-app-surface md:hidden">{page.map(row => <li key={String(row._id)} className="space-y-2 p-4"><div className="flex flex-wrap justify-between gap-2"><strong className="break-words">{names.get(String(row.holderAccountId ?? row.accountId)) || "Titular"}</strong><span className="text-sm text-app-brand-ink">{ticketParticipantLabels[row.status] ?? "Indisponível"}</span></div><p className="text-sm text-app-ink-muted">{lotNames.get(String(row.lotId)) || "Ingresso"} · {entryTime(row.checkedInAt)}</p><details><summary className="cursor-pointer py-2 text-sm font-medium">Referência do ingresso</summary><p className="break-all font-mono text-xs">{String(row._id)}</p></details></li>)}</ul>
     <div className="hidden overflow-x-auto rounded-app-xl border border-app-line bg-app-surface md:block"><table className="w-full text-left text-sm"><caption className="sr-only">Participantes: titular, lote, estado e registro de entrada</caption><thead><tr>{["Titular", "Lote", "Estado", "Entrada", "Referência"].map(label => <th key={label} scope="col" className="p-3 font-semibold">{label}</th>)}</tr></thead><tbody>{page.map(row => <tr key={String(row._id)} className="border-t border-app-line"><td className="p-3 font-medium">{names.get(String(row.holderAccountId ?? row.accountId)) || "Titular"}</td><td className="p-3">{lotNames.get(String(row.lotId)) || "Ingresso"}</td><td className="p-3">{ticketParticipantLabels[row.status] ?? "Indisponível"}</td><td className="p-3">{entryTime(row.checkedInAt)}</td><td className="p-3 font-mono text-xs">{String(row._id)}</td></tr>)}</tbody></table></div>
   </>}
   {(before || rows.length > 25) && <nav aria-label="Paginação dos participantes" className="flex flex-wrap gap-3">{before && <Link href={`${base}/ingressos/participantes${first.size ? "?" + first.toString() : ""}`} className={buttonVariants({ variant: "outline" })}>Primeira página</Link>}{rows.length > 25 && <Link href={"?" + next.toString()} className={buttonVariants({ variant: "outline" })}>Próxima página</Link>}</nav>}
   <section id="pedidos" className="scroll-mt-24 space-y-3 border-t border-app-line pt-5"><h2 className="font-heading text-lg font-semibold">{reviewOnly ? "Pedidos em revisão" : "Pedidos do evento"}</h2>{reviewOnly && <Link href={`${base}/ingressos/participantes#pedidos`} className="inline-flex min-h-11 items-center text-sm text-app-brand-ink underline">Mostrar todos os pedidos</Link>}<div className="flex flex-wrap items-center justify-between gap-3"><p className="text-sm text-app-ink-muted">{reviewOnly ? "Últimos 50 pedidos em revisão deste evento." : "Últimos 50 pedidos deste evento."}</p><a href={`/api/ticket-marketplace/export?role=organizer&event=${id}`} className="text-sm font-semibold text-app-brand-ink underline">Exportar pedidos do evento</a></div>
   <TicketOrderHistory rows={orders} role="organizer" canReconcile={Boolean(await marketplaceSettings())} />
   </section>
 </AppPage>;
}
export default function Page(props:Props){return <Suspense fallback={<PageSpinner label="Carregando participantes"/>}><Content {...props}/></Suspense>;}
