import {ticketMarketplaceMode} from "./marketplace-mode";
import { ticketValue } from "@/lib/ticketing/settings";
import type {ClientSession} from "mongoose";
import {withDbTransaction} from "@/lib/db-transaction";
import {lockGuestForWrite} from "@/lib/privacy/guard";
import TicketMailDB from "@/models/TicketMailDB";
import OrganizationDB from "@/models/OrganizationDB";
export async function ticketMailEnabled(){const mode=ticketMarketplaceMode();return Boolean(mode&&(await ticketValue("TICKETING_EXPERIMENTAL"))==="true"&&(await ticketValue(mode==="test"?"TICKETING_EMAIL_TEST_ENABLED":"TICKETING_EMAIL_ENABLED"))==="true");}
export const noticeLabels:Record<string,string>={order_created:"Pedido registrado",payment_approved:"Pagamento confirmado",payment_pending:"Pagamento aguardando confirmação",payment_refused:"Tentativa de pagamento não aprovada",payment_review:"Pagamento em conciliação",payment_refunded:"Reembolso informado pelo provedor",payment_disputed:"Pagamento em contestação",refund_requested:"Solicitação de reembolso registrada",refund_submitted:"Reembolso em processamento",reservation_expired:"Reserva expirada",free_issued:"Inscrição confirmada",free_cancelled:"Ingresso gratuito cancelado",event_cancelled:"Evento cancelado",event_changed:"Informações do evento atualizadas",event_reminder:"Seu evento está próximo",post_event_report:"Relatório pós-evento disponível",transfer_accepted:"Titularidade atualizada",waitlist_available:"Uma vaga está reservada para você"};
export async function queueTicketNotice(kind:string,eventId:unknown,recipientKind:"guest"|"organization",recipientId:unknown,operationKey:string,session?:ClientSession){
 if(!(await ticketMailEnabled())||!noticeLabels[kind]||!recipientId||!eventId)return;
 const mode=ticketMarketplaceMode();if(!mode)return;
 const key=[mode,recipientKind,String(recipientId),kind,operationKey].join(":");
 const persist=async(tx:ClientSession)=>{
  if(recipientKind==="guest") { if(!await lockGuestForWrite(String(recipientId),tx))return; }
  else if(!(await OrganizationDB.updateOne({_id:recipientId,active:true},{$inc:{eventQuotaGuard:1}},{session:tx})).matchedCount)return;
  await TicketMailDB.updateOne({key},{$setOnInsert:{key,kind,eventId,recipientKind,recipientId,status:"queued",nextAttemptAt:new Date()}},{session:tx,upsert:true});
 };
 if(session)await persist(session);
 else { await TicketMailDB.init(); await withDbTransaction(persist); }
}
export async function queueOrderNotice(kind:string,order:{_id:unknown;eventId:unknown;accountId:unknown;organizationId:unknown},session?:ClientSession,detail=""){
 const key=String(order._id)+":"+detail;
 await queueTicketNotice(kind,order.eventId,"guest",order.accountId,key,session);
 await queueTicketNotice(kind,order.eventId,"organization",order.organizationId,key,session);
}
