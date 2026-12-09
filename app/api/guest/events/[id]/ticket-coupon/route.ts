import { withApiContract } from "@/shared/http/contract";
import { isSameOriginMutation } from "@/shared/http/route";
import {readSmallJson} from "@/lib/ticketing/request-body";
import { ticketValue } from "@/lib/ticketing/settings";
import {NextRequest,NextResponse} from "next/server";
import dbConnect from "@/lib/mongodb";
import {getGuestSessionIdentity} from "@/lib/guest-auth";
import {marketplaceSettings} from "@/lib/ticketing/marketplace";
import {allowFinancialAction} from "@/lib/ticketing/financial-rate";
import {couponCode,discountedUnitPrice} from "@/lib/ticketing/coupon-rules";
import EventDB from "@/models/EventDB";
import EventTicketConfigDB from "@/models/EventTicketConfigDB";
import EventTicketLotDB from "@/models/EventTicketLotDB";
import TicketCouponDB from "@/models/TicketCouponDB";
import GuestAccountDB from "@/models/GuestAccountDB";
const result=(data:unknown,status=200)=>NextResponse.json(data,{status,headers:{"Cache-Control":"private, no-store"}});
async function handlePOST(request:NextRequest,{params}:{params:Promise<{id:string}>}){
 const settings=await marketplaceSettings();
 if(!settings||(await ticketValue(settings?.mode==="test"?"TICKETING_COUPONS_TEST_ENABLED":"TICKETING_COUPONS_ENABLED"))!=="true"||(await ticketValue("TICKETING_SALES_PAUSED"))==="true")return result({code:"UNAVAILABLE"},404);
 if(!isSameOriginMutation(request)||!request.headers.get("content-type")?.toLowerCase().startsWith("application/json"))return result({code:"FORBIDDEN"},403);
 const {id}=await params;const raw=await readSmallJson(request,4096);const body=raw&&typeof raw==="object"&&!Array.isArray(raw)?raw as Record<string,unknown>:null;const code=couponCode(body?.code);const multi=Array.isArray(body?.lotIds);const ids=multi?body!.lotIds as unknown[]:[body?.lotId];
 if(!/^[a-f0-9]{24}$/i.test(id)||!body||Object.keys(body).some(k=>!["code",multi?"lotIds":"lotId"].includes(k))||ids.length<1||ids.length>10||ids.some(v=>typeof v!=="string"||!/^[a-f0-9]{24}$/i.test(v))||new Set(ids.map(v=>String(v).toLowerCase())).size!==ids.length||!code)return result({code:"INVALID_COUPON"},400);
 try{
 await dbConnect();const actor=await getGuestSessionIdentity(request);
 if(!actor||!await GuestAccountDB.exists({_id:actor.accountId,active:{$ne:false},emailVerified:true}))return result({code:"FORBIDDEN"},403);
 if(!await allowFinancialAction("coupon-quote",actor.accountId,5))return result({code:"RATE_LIMITED"},429);
 const now=new Date();const event=await EventDB.findOne({_id:id,ticketingMode:true,published:true,archivedAt:null}).select("organizationId published billingGrant rsvpDeadline");
 if(!event||event.rsvpDeadline&&event.rsvpDeadline<=now||!await EventTicketConfigDB.exists({eventId:id,enabled:true,cancelledAt:null,publicationPausedAt:null,registrationClosesAt:{$gt:now}}))return result({code:"INVALID_COUPON"},409);
 const lots=await EventTicketLotDB.find({_id:{$in:ids},eventId:id,organizationId:event.organizationId,status:"active",startsAt:{$lte:now},endsAt:{$gt:now}}).select("priceCents").lean<{_id:unknown;priceCents:number}[]>();
 const coupon=await TicketCouponDB.findOne({eventId:id,organizationId:event.organizationId,code,active:true,expiresAt:{$gt:now},$expr:{$lt:["$uses","$maxUses"]}}).select("bps");
 if(!coupon||lots.length!==ids.length||!lots.some(l=>l.priceCents>0))return result({code:"INVALID_COUPON"},409);
 const lines=lots.map(l=>({lotId:String(l._id),unitPriceCents:l.priceCents===0?0:discountedUnitPrice(l.priceCents,coupon.bps)}));
 if(lines.some(l=>l.unitPriceCents===null))return result({code:"INVALID_COUPON"},409);
 return multi?result({code,lines}):result({code,unitPriceCents:lines[0].unitPriceCents});
 }catch{return result({code:"UNAVAILABLE"},503);}
}

export const POST = withApiContract({
  method: "POST",
  route: "/api/guest/events/[id]/ticket-coupon",
  kind: "delegated",
  preflight: async () => { const settings = await marketplaceSettings(); if (!settings || (await ticketValue(settings.mode === "test" ? "TICKETING_COUPONS_TEST_ENABLED" : "TICKETING_COUPONS_ENABLED")) !== "true" || (await ticketValue("TICKETING_SALES_PAUSED")) === "true") return NextResponse.json({ code: "UNAVAILABLE" }, { status: 404 }); return null; },
  body: { type: "json", maxBytes: 4096 },
  origin: "handler",
  rate: "handler",
  reason: "marketplaceSettings and coupon/sales feature flags precede getGuestSessionIdentity; verified active account, event/organization/lot scopes and coupon-quote rate guard remain in handler."
}, handlePOST);
