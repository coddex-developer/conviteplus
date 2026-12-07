import { ticketValue } from "@/lib/ticketing/settings";
import {NextRequest,NextResponse} from "next/server";
import dbConnect from "@/lib/mongodb";
import {getGuestSessionIdentity} from "@/lib/guest-auth";
import {marketplaceSettings} from "@/lib/ticketing/marketplace";
import {allowFinancialAction} from "@/lib/ticketing/financial-rate";
import {couponCode,discountedUnitPrice} from "@/lib/ticketing/coupon-rules";
import {isEventPublicationActive} from "@/lib/billing";
import EventDB from "@/models/EventDB";
import EventTicketConfigDB from "@/models/EventTicketConfigDB";
import EventTicketLotDB from "@/models/EventTicketLotDB";
import TicketCouponDB from "@/models/TicketCouponDB";
import GuestAccountDB from "@/models/GuestAccountDB";
const result=(data:unknown,status=200)=>NextResponse.json(data,{status,headers:{"Cache-Control":"private, no-store"}});
export async function POST(request:NextRequest,{params}:{params:Promise<{id:string}>}){
 if(!(await marketplaceSettings())||(await ticketValue("TICKETING_COUPONS_TEST_ENABLED"))!=="true"||(await ticketValue("TICKETING_SALES_PAUSED"))==="true")return result({code:"UNAVAILABLE"},404);
 if(request.headers.get("origin")!==request.nextUrl.origin||!request.headers.get("content-type")?.toLowerCase().startsWith("application/json"))return result({code:"FORBIDDEN"},403);
 const {id}=await params;const body=await request.json().catch(()=>null);const code=couponCode(body?.code);
 if(!/^[a-f0-9]{24}$/i.test(id)||typeof body?.lotId!=="string"||!/^[a-f0-9]{24}$/i.test(body.lotId)||!code)return result({code:"INVALID_COUPON"},400);
 try{
 await dbConnect();const actor=await getGuestSessionIdentity(request);
 if(!actor||!await GuestAccountDB.exists({_id:actor.accountId,active:{$ne:false},emailVerified:true}))return result({code:"FORBIDDEN"},403);
 if(!await allowFinancialAction("coupon-quote",actor.accountId,5))return result({code:"RATE_LIMITED"},429);
 const now=new Date();const event=await EventDB.findOne({_id:id,ticketingMode:true,published:true,archivedAt:null}).select("organizationId published billingGrant rsvpDeadline");
 if(!event||!await isEventPublicationActive(event)||event.rsvpDeadline&&event.rsvpDeadline<=now||!await EventTicketConfigDB.exists({eventId:id,enabled:true,cancelledAt:null,registrationClosesAt:{$gt:now}}))return result({code:"INVALID_COUPON"},409);
 const lot=await EventTicketLotDB.findOne({_id:body.lotId,eventId:id,organizationId:event.organizationId,status:"active",priceCents:{$gt:0},startsAt:{$lte:now},endsAt:{$gt:now}}).select("priceCents");
 const coupon=await TicketCouponDB.findOne({eventId:id,organizationId:event.organizationId,code,active:true,expiresAt:{$gt:now},$expr:{$lt:["$uses","$maxUses"]}}).select("bps");
 const price=lot&&coupon?discountedUnitPrice(lot.priceCents,coupon.bps):null;
 return price===null?result({code:"INVALID_COUPON"},409):result({code,unitPriceCents:price});
 }catch{return result({code:"UNAVAILABLE"},503);}
}
