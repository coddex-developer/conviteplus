import { withApiContract } from "@/shared/http/contract";
import {NextRequest,NextResponse} from "next/server";
import {getGuestSessionIdentity} from "@/lib/guest-auth";
import {ticketValue} from "@/lib/ticketing/settings";
import {googleWalletSettings,googleWalletSaveUrl} from "@/lib/ticketing/google-wallet";
import {allowFinancialAction} from "@/lib/ticketing/financial-rate";
import {holderFilter} from "@/lib/ticketing/holder";
import {ticketMarketplaceMode} from "@/lib/ticketing/marketplace-mode";
import GuestAccountDB from "@/models/GuestAccountDB";
import EventTicketDB from "@/models/EventTicketDB";
import EventTicketOrderDB from "@/models/EventTicketOrderDB";
import EventTicketConfigDB from "@/models/EventTicketConfigDB";
import EventDB from "@/models/EventDB";
const result=(body:object,status=200)=>NextResponse.json(body,{status,headers:{"Cache-Control":"private, no-store","Referrer-Policy":"no-referrer"}});
async function handlePOST(request:NextRequest,{params}:{params:Promise<{id:string}>}){
 try{
  const settings=googleWalletSettings(),{id}=await params;
  if(!settings||!(/^[a-f0-9]{24}$/i.test(id))||await ticketValue("TICKETING_EXPERIMENTAL")!=="true")return result({},404);
  if(request.headers.get("origin")!==request.nextUrl.origin||request.nextUrl.origin!==settings.origin)return result({},403);
  const identity=await getGuestSessionIdentity(request);if(!identity)return result({},401);
  if(!await allowFinancialAction("wallet-card",identity.accountId,5))return result({},429);
  if(!await GuestAccountDB.exists({_id:identity.accountId,emailVerified:true,active:{$ne:false}}))return result({},403);
  const ticket=await EventTicketDB.findOne({_id:id,status:"issued",...holderFilter(identity.accountId)}).select("_id eventId orderId accountId").lean();
  if(!ticket)return result({},404);
  const event=await EventDB.findOne({_id:ticket.eventId,archivedAt:null,ticketingMode:true}).select("eventName ticketEndsAt").lean();
  if(!event||event.ticketEndsAt&&Date.parse(event.ticketEndsAt)<=Date.now()||!await EventTicketConfigDB.exists({eventId:ticket.eventId,enabled:true,cancelledAt:null}))return result({},404);
  if(ticket.orderId&&!await EventTicketOrderDB.exists({_id:ticket.orderId,eventId:ticket.eventId,accountId:ticket.accountId,mode:ticketMarketplaceMode(),status:"approved",financialReview:{$ne:true},paymentId:{$type:"string"},refundState:{$in:[null,"none","requested"]},$or:[{ticketId:ticket._id},{ticketIds:ticket._id}]}))return result({},409);
  const url=await googleWalletSaveUrl(settings,{ticketId:String(ticket._id),holderId:identity.accountId,eventName:event.eventName});
  return result({url});
 }catch{return result({},503);}
}

export const POST = withApiContract({
  method: "POST",
  route: "/api/guest/tickets/[id]/google-wallet",
  kind: "delegated",
  body: { type: "none" },
  origin: "handler",
  rate: "handler",
  reason: "googleWalletSettings and TICKETING_EXPERIMENTAL precede getGuestSessionIdentity; wallet-card rate and active holder/order/event gates remain in handler."
}, handlePOST);
