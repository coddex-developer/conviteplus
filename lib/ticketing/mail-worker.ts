import {ticketMarketplaceMode} from "./marketplace-mode";
import { ticketValue } from "@/lib/ticketing/settings";
import {parseEventDateTime,dateStringInTimeZone,DEFAULT_TIME_ZONE} from "@/lib/timezone";
import {randomUUID} from "node:crypto";
import {getSmtpSettings} from "@/lib/admin-settings";
import {resolveBrandOrigin} from "@/lib/email-brand";
import {richTextToPlain} from "@/lib/rich-text/document";
import {renderNotificationEmail} from "@/lib/notifications/layout";
import {sendNotificationEmail,isSmtpConfigured} from "@/lib/smtp";
import {withDbTransaction} from "@/lib/db-transaction";
import {lockGuestForWrite} from "@/lib/privacy/guard";
import {queueTicketNotice,ticketMailEnabled,noticeLabels} from "./notices";
import {sequenceOpen,type SequenceLot} from "./lot-sequence-rules";
import {marketplaceSettings} from "./marketplace";
import TicketMailDB from "@/models/TicketMailDB";
import TicketWaitlistDB from "@/models/TicketWaitlistDB";
import EventTicketConfigDB from "@/models/EventTicketConfigDB";
import EventTicketDB from "@/models/EventTicketDB";
import EventTicketLotDB from "@/models/EventTicketLotDB";
import TicketSellerDB from "@/models/TicketSellerDB";
import EventDB from "@/models/EventDB";
import GuestAccountDB from "@/models/GuestAccountDB";
import OrganizationMemberDB from "@/models/OrganizationMemberDB";
import OrganizationDB from "@/models/OrganizationDB";
import UserDB from "@/models/UserDB";

export async function sweepCancellationMail(){
 if(!(await ticketMailEnabled()))return 0;
 return withDbTransaction(async session=>{
  const config=await EventTicketConfigDB.findOne({cancelledAt:{$type:"date"},cancelNoticeFinishedAt:null}).sort({_id:1}).session(session);
  if(!config)return 0;
  await EventDB.updateOne({_id:config.eventId},{$inc:{guestQuotaGuard:1}},{session});
  const rows=await EventTicketDB.find({eventId:config.eventId,...(config.cancelNoticeCursor?{_id:{$gt:config.cancelNoticeCursor}}:{})}).select("_id accountId holderAccountId").sort({_id:1}).limit(25).session(session).lean();
  for(const row of rows){
   await queueTicketNotice("event_cancelled",config.eventId,"guest",row.accountId,String(config.eventId),session);
   if(row.holderAccountId&&String(row.holderAccountId)!==String(row.accountId))await queueTicketNotice("event_cancelled",config.eventId,"guest",row.holderAccountId,String(config.eventId),session);
  }
  await EventTicketConfigDB.updateOne({_id:config._id},{$set:rows.length?{cancelNoticeCursor:rows[rows.length-1]._id}:{cancelNoticeFinishedAt:new Date()}},{session});
  return rows.length;
 });
}
export async function sweepWaitlist(){
 if(!(await ticketMailEnabled()))return false;
 return withDbTransaction(async session=>{
  const now=new Date();
  const row=await TicketWaitlistDB.findOneAndUpdate({status:"waiting",$or:[{nextCheckAt:null},{nextCheckAt:{$lte:now}}]},{$set:{nextCheckAt:new Date(now.getTime()+15*60000)}},{new:true,session,sort:{joinedAt:1,_id:1}});
  if(!row)return false;
  const event=await EventDB.findOneAndUpdate({_id:row.eventId,published:true,archivedAt:null,ticketingMode:true},{$inc:{guestQuotaGuard:1}},{session,new:true});
  if(!event)return false;
  const config=await EventTicketConfigDB.findOne({eventId:row.eventId,enabled:true,waitlistEnabled:true,cancelledAt:null,registrationClosesAt:{$gt:now}}).session(session);
  if(!config||config.allocated>=config.capacity||!await lockGuestForWrite(row.accountId,session))return false;
  const lots=await EventTicketLotDB.find({eventId:row.eventId,organizationId:event.organizationId}).select("_id predecessorLotId status startsAt endsAt allocated capacity priceCents").session(session).lean<(SequenceLot&{startsAt:Date;priceCents:number})[]>();
  const byId=new Map<string,SequenceLot>(lots.map(lot=>[String(lot._id),lot]));
  const paid=Boolean((await marketplaceSettings())&&(await ticketValue("TICKETING_SALES_PAUSED"))!=="true"&&await TicketSellerDB.exists({organizationId:event.organizationId,mode:ticketMarketplaceMode(),expiresAt:{$gt:now},refreshNeedsReconnect:{$ne:true}}).session(session));
  const freeEnabled=(await ticketValue("TICKETING_FREE_ENABLED"))==="true";
  if(!lots.some(lot=>lot.status==="active"&&lot.startsAt<=now&&new Date(lot.endsAt)>now&&(lot.allocated??0)<lot.capacity&&(lot.priceCents===0?freeEnabled:paid)&&sequenceOpen(lot,byId,now)))return false;
  await queueTicketNotice("waitlist_available",row.eventId,"guest",row.accountId,String(row._id)+":"+row.version,session);
  await TicketWaitlistDB.updateOne({_id:row._id,status:"waiting"},{$set:{status:"notified",notifiedAt:now}},{session});
  return true;
 });
}
export async function deliverTicketMail(){
 if(!(await ticketMailEnabled()))return "disabled";
 const allow=new Set(((await ticketValue("TICKETING_EMAIL_TEST_RECIPIENTS"))??"").split(",").map(s=>s.trim().toLowerCase()).filter(Boolean));
 const mode=ticketMarketplaceMode();if(!mode||(mode==="test"&&(!allow.size||allow.size>5)))return "not_configured";
 const [smtp,origin]=await Promise.all([getSmtpSettings(),resolveBrandOrigin()]);
 if(!smtp.enabled||!isSmtpConfigured(smtp)||!origin)return "not_configured";
 const now=new Date(),claimToken=randomUUID();
 const row=await TicketMailDB.findOneAndUpdate({key:{$regex:mode==="test"?"^test:":"^production:"},$or:[{status:"queued",nextAttemptAt:{$lte:now}},{status:"processing",leaseUntil:{$lte:now}}]},{$set:{status:"processing",claimToken,leaseUntil:new Date(now.getTime()+300000)}},{new:true,sort:{nextAttemptAt:1,_id:1}});
 if(!row)return "empty";
 const settle=(status:string)=>TicketMailDB.updateOne({_id:row._id,claimToken,status:"processing"},{$set:{status,leaseUntil:null,claimToken:null,...(status==="accepted"?{sentAt:new Date()}: {}),...(status==="suppressed"?{sendStartedAt:null}:{})}});
 if(row.sendStartedAt){await settle("uncertain");return "uncertain";}
 let email:string|undefined,recipientUserId:string|undefined;
 if(row.recipientKind==="guest"){const guest=await GuestAccountDB.findOne({_id:row.recipientId,active:{$ne:false},emailVerified:true}).select("email");email=guest?.email;}
 else{const member=await OrganizationMemberDB.findOne({organizationId:row.recipientId,role:"owner",active:true}).select("userId");const user=member?await UserDB.findOne({_id:member.userId,role:"organizer",active:true,emailVerifiedAt:{$type:"date"}}).select("login"):null;email=user?.login;recipientUserId=member?String(member.userId):undefined;}
 if(!email||(mode==="test"&&!allow.has(email.toLowerCase()))||!noticeLabels[row.kind]){await settle("suppressed");return "suppressed";}
 const event=await EventDB.findById(row.eventId).select("eventName dateOfEvent timeOfEvent organizationId ticketDescription ticketDescriptionRich");
 if(row.kind==="event_reminder"){const start=event&&parseEventDateTime(event.dateOfEvent,event.timeOfEvent);if(!start||start<=new Date()||start.getTime()>Date.now()+86400000||!await EventTicketConfigDB.exists({eventId:row.eventId,enabled:true,cancelledAt:null})||!await EventTicketDB.exists({eventId:row.eventId,status:"issued", $or:[{holderAccountId:row.recipientId},{holderAccountId:null,accountId:row.recipientId}]})){await settle("suppressed");return "suppressed";}}
 const title=noticeLabels[row.kind];
 const details=row.kind==="event_changed"?"Os dados do evento foram atualizados. Confira a data, horário, endereço e demais informações atuais na plataforma.":row.kind==="event_reminder"?"Seu evento começa em até 24 horas. Confira os dados e gere o código de entrada somente na carteira autenticada.":row.kind==="post_event_report"?"Consulte o painel do evento para conferir entradas, inscrições, vendas e a situação financeira atual. Valores ainda em conciliação não representam repasses liquidados.":row.kind==="payment_refused"?"Uma tentativa não foi aprovada. Confira o pedido antes de tentar novamente; isso não significa que outro pagamento tenha sido cancelado.":row.kind==="payment_pending"?"O provedor ainda não confirmou o pagamento. Evite pagar novamente e acompanhe o pedido.":row.kind==="waitlist_available"?"Uma vaga foi identificada. A lista de espera não reserva ingresso; consulte disponibilidade atual.": "Consulte o estado atualizado no ConvitePlus. Nenhuma mensagem por e-mail é autorização de entrada ou comprovante de liquidação.";
 const info:string[]=[];
 if(row.recipientKind==="guest"&&["payment_approved","free_issued","transfer_accepted"].includes(row.kind)&&event){const config=await EventTicketConfigDB.findOne({eventId:row.eventId,enabled:true,cancelledAt:null}).select("publicRules publicRulesRich").lean();if(config){const description=(richTextToPlain(event.ticketDescriptionRich)||event.ticketDescription||"").slice(0,10000);const rules=(richTextToPlain(config.publicRulesRich)||config.publicRules||"").slice(0,10000);if(description)info.push(description);if(rules)info.push(rules);}}
 const content=renderNotificationEmail({subject:(mode==="test"?"[TESTE] ":"")+title+" · ConvitePlus",heading:title,paragraphs:[(mode==="test"?"Ambiente de teste · ":"")+(event?.eventName??"Evento"),details,...info],ctaLabel:"Consultar no ConvitePlus",ctaPath:row.recipientKind==="guest"?"/convidado/ingressos":row.kind==="post_event_report"||row.kind==="event_changed"?"/organizador/eventos/"+String(row.eventId)+"/ingressos":"/organizador/ingressos/recebimentos",note:mode==="test"?"Mensagem transacional de teste. Nenhum dinheiro real foi movimentado.":"Mensagem transacional do ConvitePlus. Consulte a situação atual na sua conta."},origin);
 const started=await TicketMailDB.updateOne({_id:row._id,claimToken,status:"processing",sendStartedAt:null},{$set:{sendStartedAt:new Date()}});
 if(started.modifiedCount!==1)return "conflict";
 const recipientCurrent=row.recipientKind==="guest"
  ? await GuestAccountDB.exists({_id:row.recipientId,active:{$ne:false},emailVerified:true,email})
  : recipientUserId&&await UserDB.exists({_id:recipientUserId,role:"organizer",active:true,emailVerifiedAt:{$type:"date"},login:email})&&await OrganizationDB.exists({_id:row.recipientId,active:true})&&await OrganizationMemberDB.exists({organizationId:row.recipientId,userId:recipientUserId,role:"owner",active:true});
 if(!recipientCurrent||!await TicketMailDB.exists({_id:row._id,claimToken,status:"processing"})){await settle("suppressed");return "suppressed";}
 try{await sendNotificationEmail(smtp,{to:email,...content});await settle("accepted");return "accepted";}catch{await settle("uncertain");return "uncertain";}
}

/** All batches are bounded, event-scoped, deduplicated and retryable. */
export async function sweepEventChangeMail(){
 if(!await ticketMailEnabled())return 0;
 return withDbTransaction(async session=>{
  const config=await EventTicketConfigDB.findOne({changeNoticePending:true,cancelledAt:null}).sort({_id:1}).session(session);
  if(!config)return 0;
  const event=await EventDB.findOneAndUpdate({_id:config.eventId,ticketingMode:true,archivedAt:null},{$inc:{guestQuotaGuard:1}},{session,new:true});
  if(!event){await EventTicketConfigDB.updateOne({_id:config._id},{$set:{changeNoticePending:false}},{session});return 0;}
  const rows=await EventTicketDB.find({eventId:config.eventId,status:{$in:["issued","reserved","used"]},...(config.changeNoticeCursor?{_id:{$gt:config.changeNoticeCursor}}:{})}).select("_id accountId holderAccountId").sort({_id:1}).limit(25).session(session).lean();
  const key=String(config.eventId)+":"+String(config.detailsRevision??0);
  for(const row of rows){
   await queueTicketNotice("event_changed",config.eventId,"guest",row.accountId,key,session);
   if(row.holderAccountId)await queueTicketNotice("event_changed",config.eventId,"guest",row.holderAccountId,key,session);
  }
  await EventTicketConfigDB.updateOne({_id:config._id},{$set:rows.length?{changeNoticeCursor:rows[rows.length-1]._id}:{changeNoticePending:false}},{session});
  return rows.length;
 });
}
export async function sweepEventReminderMail(){
 if(!await ticketMailEnabled())return 0;
 const now=new Date(),tomorrow=new Date(now.getTime()+86400000);
 return withDbTransaction(async session=>{
  const [candidate]=await EventDB.aggregate<{_id:unknown}>([
   {$match:{ticketingMode:true,published:true,archivedAt:null,dateOfEvent:{$gte:dateStringInTimeZone(DEFAULT_TIME_ZONE,now),$lte:dateStringInTimeZone(DEFAULT_TIME_ZONE,tomorrow)}}},
   {$lookup:{from:EventTicketConfigDB.collection.name,localField:"_id",foreignField:"eventId",as:"config"}},
   {$match:{config:{$elemMatch:{enabled:true,cancelledAt:null,$or:[{nextReminderSweepAt:null},{nextReminderSweepAt:{$lte:now}}]}}}},
   {$sort:{dateOfEvent:1,timeOfEvent:1,_id:1}},{$limit:1},{$project:{_id:1}}
  ]).session(session);
  if(!candidate)return 0;
  const event=await EventDB.findOneAndUpdate({_id:candidate._id,ticketingMode:true,published:true,archivedAt:null},{$inc:{guestQuotaGuard:1}},{session,new:true});
  if(!event)return 0;
  const config=await EventTicketConfigDB.findOne({eventId:event._id,enabled:true,cancelledAt:null}).session(session);
  if(!config)return 0;
  const start=parseEventDateTime(event.dateOfEvent,event.timeOfEvent);
  if(!start||start<=now||start>tomorrow){
   await EventTicketConfigDB.updateOne({_id:config._id},{$set:{nextReminderSweepAt:start&&start>tomorrow?new Date(start.getTime()-86400000):new Date(now.getTime()+3600000)}},{session});return 0;
  }
  const key=String(event._id)+":"+start.toISOString()+":"+String(config.detailsRevision??0);
  const rows=await EventTicketDB.find({eventId:event._id,status:"issued",reminderKey:{$ne:key}}).select("_id accountId holderAccountId orderId").sort({_id:1}).limit(25).session(session).lean();
  for(const row of rows){
   if(!row.orderId||await (await import("@/models/EventTicketOrderDB")).default.exists({_id:row.orderId,eventId:event._id,mode:ticketMarketplaceMode(),status:"approved",financialReview:{$ne:true},refundState:{$in:[null,"none","requested"]}}).session(session))await queueTicketNotice("event_reminder",event._id,"guest",row.holderAccountId??row.accountId,key,session);
   await EventTicketDB.updateOne({_id:row._id},{$set:{reminderKey:key}},{session});
  }
  await EventTicketConfigDB.updateOne({_id:config._id},{$set:{nextReminderSweepAt:new Date(now.getTime()+(rows.length===25?60000:300000))}},{session});
  return rows.length;
 });
}
export async function sweepPostEventReport(){
 if(!await ticketMailEnabled())return false;
 const now=new Date();
 return withDbTransaction(async session=>{
  const [candidate]=await EventDB.aggregate<{_id:unknown}>([
   {$match:{ticketingMode:true,published:true,archivedAt:null,ticketEndsAt:{$type:"string",$lte:now.toISOString()}}},
   {$lookup:{from:EventTicketConfigDB.collection.name,localField:"_id",foreignField:"eventId",as:"config"}},
   {$match:{config:{$elemMatch:{enabled:true,cancelledAt:null,registrationClosesAt:{$lte:now},postEventReportQueuedAt:null}}}},
   {$sort:{ticketEndsAt:1,_id:1}},{$limit:1},{$project:{_id:1}}
  ]).session(session);
  if(!candidate)return false;
  const event=await EventDB.findOneAndUpdate({_id:candidate._id,ticketingMode:true,archivedAt:null},{$inc:{guestQuotaGuard:1}},{session,new:true});
  if(!event?.organizationId||!event.ticketEndsAt||!Number.isFinite(Date.parse(event.ticketEndsAt))||Date.parse(event.ticketEndsAt)>now.getTime())return false;
  const config=await EventTicketConfigDB.findOne({eventId:event._id,enabled:true,cancelledAt:null,registrationClosesAt:{$lte:now},postEventReportQueuedAt:null}).session(session);
  if(!config)return false;
  await queueTicketNotice("post_event_report",event._id,"organization",event.organizationId,String(event._id),session);
  await EventTicketConfigDB.updateOne({_id:config._id},{$set:{postEventReportQueuedAt:now}},{session});
  return true;
 });
}
