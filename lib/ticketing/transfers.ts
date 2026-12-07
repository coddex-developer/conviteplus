import { ticketValue } from "@/lib/ticketing/settings";
import {queueTicketNotice} from "./notices";
import {createHash,randomBytes} from "node:crypto";
import {withDbTransaction} from "@/lib/db-transaction";
import {isEventPublicationActive} from "@/lib/billing";
import EventDB from "@/models/EventDB";
import EventTicketDB from "@/models/EventTicketDB";
import EventTicketConfigDB from "@/models/EventTicketConfigDB";
import EventTicketOrderDB from "@/models/EventTicketOrderDB";
import GuestAccountDB from "@/models/GuestAccountDB";
import TicketTransferDB from "@/models/TicketTransferDB";
import TicketTransferAuditDB from "@/models/TicketTransferAuditDB";
import {marketplaceSettings} from "./marketplace";
import {createTicketToken,hashTicketToken} from "./token";
import {holderFilter,currentHolder} from "./holder";
const hash=(token:string)=>createHash("sha256").update(token).digest("hex");
const pattern=/^[a-f0-9]{24}$/i;
const enabled=async()=>(await ticketValue("TICKETING_EXPERIMENTAL"))==="true"&&(await ticketValue("TICKETING_TRANSFER_ENABLED"))==="true";
async function eventLock(id:unknown,session:Parameters<Parameters<typeof withDbTransaction>[0]>[0]){
 const event=await EventDB.findOneAndUpdate({_id:id,published:true,archivedAt:null,ticketingMode:true},{$inc:{guestQuotaGuard:1}},{session,new:true});
 return Boolean(event&&await isEventPublicationActive(event)&&await EventTicketConfigDB.exists({eventId:id,enabled:true,cancelledAt:null}).session(session));
}
async function mayTransferPaid(ticket:{_id:unknown;eventId:unknown;orderId?:unknown;accountId:unknown},session:Parameters<Parameters<typeof withDbTransaction>[0]>[0]){
 if(!ticket.orderId)return true;
 return Boolean((await marketplaceSettings())&&await EventTicketOrderDB.exists({_id:ticket.orderId,eventId:ticket.eventId,accountId:ticket.accountId,mode:"test",status:"approved",financialReview:{$ne:true},refundState:{$in:[null,"none"]},$or:[{ticketId:ticket._id},{ticketIds:ticket._id}]}).session(session));
}
export async function beginTransfer(ticketId:string,accountId:string,email:string){
 if(!await enabled()||!pattern.test(ticketId))return null;
 const recipient=await GuestAccountDB.findOne({email:email.trim().toLowerCase(),emailVerified:true,active:{$ne:false}}).select("_id");
 if(!recipient||String(recipient._id)===accountId)return null;
 await TicketTransferDB.init();
 const token=randomBytes(32).toString("hex");
 const ok=await withDbTransaction(async session=>{
  if(!await GuestAccountDB.exists({_id:accountId,emailVerified:true,active:{$ne:false}}).session(session))return false;
  const ticket=await EventTicketDB.findOne({_id:ticketId,status:"issued",...holderFilter(accountId)}).session(session);
  if(!ticket||!await eventLock(ticket.eventId,session)||!await mayTransferPaid(ticket,session))return false;
  if(!await GuestAccountDB.exists({_id:recipient._id,emailVerified:true,active:{$ne:false}}).session(session))return false;
  await TicketTransferDB.updateOne({ticketId:ticket._id,eventId:ticket.eventId},{$set:{fromAccountId:accountId,toAccountId:recipient._id,tokenHash:hash(token),expiresAt:new Date(Date.now()+15*60000),state:"pending",acceptedAt:null}},{session,upsert:true,runValidators:true});
  return true;
 });
 return ok?token:null;
}
export async function acceptTransfer(accountId:string,token:string){
 if(!await enabled()||!/^[a-f0-9]{64}$/.test(token))return false;
 return withDbTransaction(async session=>{
  if(!await GuestAccountDB.exists({_id:accountId,emailVerified:true,active:{$ne:false}}).session(session))return false;
  const transfer=await TicketTransferDB.findOne({tokenHash:hash(token),toAccountId:accountId,state:"pending",expiresAt:{$gt:new Date()}}).session(session);
  if(!transfer||!await eventLock(transfer.eventId,session))return false;
  const ticket=await EventTicketDB.findOne({_id:transfer.ticketId,eventId:transfer.eventId,status:"issued"}).session(session);
  if(!ticket||String(currentHolder(ticket))!==String(transfer.fromAccountId)||!await mayTransferPaid(ticket,session))return false;
  const moved=await EventTicketDB.updateOne({_id:ticket._id,status:"issued",...holderFilter(transfer.fromAccountId)},{$set:{holderAccountId:accountId,tokenHash:hashTicketToken(createTicketToken()),tokenExpiresAt:null}},{session});
  if(moved.modifiedCount!==1)return false;
  const now=new Date();
  const accepted=await TicketTransferDB.updateOne({_id:transfer._id,state:"pending",tokenHash:hash(token)},{$set:{state:"accepted",acceptedAt:now}},{session});
  if(accepted.modifiedCount!==1)throw Error("Transfer conflict");
  await queueTicketNotice("transfer_accepted",ticket.eventId,"guest",transfer.fromAccountId,String(ticket._id)+":"+now.toISOString(),session);
  await queueTicketNotice("transfer_accepted",ticket.eventId,"guest",accountId,String(ticket._id)+":"+now.toISOString(),session);
  await TicketTransferAuditDB.create([{ticketId:ticket._id,eventId:ticket.eventId,fromAccountId:transfer.fromAccountId,toAccountId:accountId,acceptedAt:now}],{session});
  return true;
 });
}
export async function revokeTransfer(ticketId:string,accountId:string){
 if(!await enabled()||!pattern.test(ticketId))return false;
 return withDbTransaction(async session=>{
  const ticket=await EventTicketDB.findOne({_id:ticketId,status:"issued",...holderFilter(accountId)}).session(session);
  if(!ticket||!await eventLock(ticket.eventId,session))return false;
  await TicketTransferDB.updateOne({ticketId,eventId:ticket.eventId,fromAccountId:accountId,state:"pending"},{$set:{state:"revoked"}},{session});
  return true;
 });
}
