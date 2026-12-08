import { requestTimeMs } from "@/lib/server-request-time";
import {ticketMarketplaceMode} from "@/lib/ticketing/marketplace-mode";
import {Types} from "mongoose";
import EventTicketDB from "@/models/EventTicketDB";
import EventTicketOrderDB from "@/models/EventTicketOrderDB";
import EventTicketConfigDB from "@/models/EventTicketConfigDB";
import TicketTrafficDB from "@/models/TicketTrafficDB";
import TicketWaitlistDB from "@/models/TicketWaitlistDB";
const money=(cents:number)=>new Intl.NumberFormat("pt-BR",{style:"currency",currency:"BRL"}).format(cents/100);
export default async function TicketEventDashboard({eventId,organizationId}:{eventId:string;organizationId:string}){
 const eventKey=new Types.ObjectId(eventId),orgKey=new Types.ObjectId(organizationId),suffix=ticketMarketplaceMode()==="production"?"":" · teste";
 const now=await requestTimeMs();
 const since=new Date(now-30*86400000);
 const [config,counts,orders,traffic,days,waiting,periodOrders]=await Promise.all([
 EventTicketConfigDB.findOne({eventId:eventKey}).select("capacity allocated").lean(),
 EventTicketDB.aggregate<{_id:string;count:number}>([{$match:{eventId:eventKey}},{$group:{_id:"$status",count:{$sum:1}}}]),
 EventTicketOrderDB.aggregate<{_id:string;count:number;gross:number;quantity:number}>([{$match:{eventId:eventKey,organizationId:orgKey,mode:ticketMarketplaceMode()}},{$group:{_id:{$cond:[{$eq:["$financialReview",true]},"review","$status"]},count:{$sum:1},gross:{$sum:"$grossCents"},quantity:{$sum:{$ifNull:["$quantity",1]}}}}]),
 TicketTrafficDB.aggregate<{views:number;selections:number}>([{$match:{eventId:eventKey,createdAt:{$gte:since}}},{$group:{_id:null,views:{$sum:"$views"},selections:{$sum:"$selections"}}}]),
 EventTicketOrderDB.aggregate<{_id:string;quantity:number;gross:number}>([{$match:{eventId:eventKey,organizationId:orgKey,mode:ticketMarketplaceMode(),status:"approved",financialReview:{$ne:true},approvedAt:{$gte:since}}},{$group:{_id:{$dateToString:{format:"%Y-%m-%d",date:"$approvedAt",timezone:"America/Sao_Paulo"}},quantity:{$sum:{$ifNull:["$quantity",1]}},gross:{$sum:"$grossCents"}}},{$sort:{_id:1}}]),
 TicketWaitlistDB.countDocuments({eventId:eventKey,status:"waiting"}),
 EventTicketOrderDB.aggregate<{_id:string;count:number}>([{$match:{eventId:eventKey,organizationId:orgKey,mode:ticketMarketplaceMode(),createdAt:{$gte:since}}},{$group:{_id:{$cond:[{$and:[{$eq:["$status","approved"]},{$ne:["$financialReview",true]}]},"approved","other"]},count:{$sum:1}}}]),
 ]);
 const count=(s:string)=>counts.find(c=>c._id===s)?.count??0,approved=orders.find(o=>o._id==="approved"),review=orders.find(o=>o._id==="review");
 const cards=[["Ingressos emitidos",String(count("issued")+count("used"))],["Entradas validadas",String(count("used"))],["Vagas reservadas",String(count("reserved"))],["Vagas disponíveis no limite total",String(Math.max(0,(config?.capacity??0)-(config?.allocated??0)))],["Ingressos pagos aprovados"+suffix,String(approved?.quantity??0)],["Vendas brutas aprovadas"+suffix,money(approved?.gross??0)],["Pedidos em revisão",String(review?.count??0)],["Pessoas na lista de espera",String(waiting)]];
 const cohortTotal=periodOrders.reduce((sum,row)=>sum+row.count,0),cohortApproved=periodOrders.find(row=>row._id==="approved")?.count??0;
 const max=Math.max(1,...days.map(d=>d.quantity));
 return <section className="space-y-4"><h2 className="font-heading text-xl font-bold">Visão geral do evento</h2><div className="grid grid-cols-2 gap-3 sm:grid-cols-4">{cards.map(([label,value])=><article key={label} className="rounded-xl border border-app-line bg-app-surface p-3"><p className="text-xs text-app-ink-muted">{label}</p><p className="text-xl font-bold tabular-nums">{value}</p></article>)}</div><div className="space-y-2 rounded-xl border p-4"><h3 className="font-semibold">Vendas aprovadas nos últimos 30 dias{suffix}</h3>{days.length?days.map(d=><div key={d._id} className="space-y-1"><p className="flex justify-between text-xs"><span>{d._id}</span><span>{d.quantity} · {money(d.gross)}</span></p><div className="h-3 overflow-hidden rounded-full bg-app-surface-muted"><div className="h-full rounded-full bg-app-brand" style={{width:(100*d.quantity/max)+"%"}}/></div></div>):<p className="text-sm">Ainda não há vendas aprovadas neste período.</p>}</div><div className="space-y-2 rounded-xl border p-4"><h3 className="font-semibold">Acompanhamento do funil</h3><p>Visitas com consentimento (30 dias): {traffic[0]?.views??0}</p><p>Seleções com consentimento (30 dias): {traffic[0]?.selections??0}</p><p>Pedidos criados nos últimos 30 dias: {cohortTotal}</p><p>Destes pedidos, aprovados atualmente: {cohortApproved}</p><div className="h-3 overflow-hidden rounded-full bg-app-surface-muted" aria-hidden="true"><div className="h-full bg-app-brand" style={{width:cohortTotal?100*cohortApproved/cohortTotal+"%":"0%"}}/></div><p className="text-sm">Taxa de aprovação dos pedidos do período: {cohortTotal?(100*cohortApproved/cohortTotal).toLocaleString("pt-BR",{maximumFractionDigits:1})+"%":"—"}</p><p>Pedidos registrados (total): {orders.reduce((sum,o)=>sum+o.count,0)}</p><p>Pedidos aprovados sem revisão (total): {approved?.count??0}</p><p className="text-xs text-app-ink-muted">Visitas e seleções são contagens anônimas opt-in, não pessoas únicas. Pedidos são registros do banco; não calcular taxa de conversão a partir de períodos ou populações diferentes.</p></div></section>;
}
