import { ticketValue } from "@/lib/ticketing/settings";
import {NextRequest,NextResponse} from "next/server";
import dbConnect from "@/lib/mongodb";
import {getGuestSessionIdentity} from "@/lib/guest-auth";
import {allowFinancialAction} from "@/lib/ticketing/financial-rate";
import {beginTransfer,acceptTransfer,revokeTransfer} from "@/lib/ticketing/transfers";
const result=(data:unknown,status=200)=>NextResponse.json(data,{status,headers:{"Cache-Control":"private,no-store"}});
export async function POST(request:NextRequest){
 if((await ticketValue("TICKETING_EXPERIMENTAL"))!=="true"||(await ticketValue("TICKETING_TRANSFER_ENABLED"))!=="true")return result({code:"UNAVAILABLE"},404);
 if(request.headers.get("origin")!==request.nextUrl.origin||!request.headers.get("content-type")?.toLowerCase().startsWith("application/json"))return result({code:"FORBIDDEN"},403);
 try{
 await dbConnect();const actor=await getGuestSessionIdentity(request);if(!actor)return result({code:"FORBIDDEN"},403);
 if(!await allowFinancialAction("ticket-transfer",actor.accountId,5))return result({code:"RATE_LIMITED"},429);
 const b=await request.json().catch(()=>null);
 if(b?.action==="begin"&&typeof b.ticketId==="string"&&typeof b.email==="string"&&b.email.length<=254&&/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(b.email)){
 const token=await beginTransfer(b.ticketId,actor.accountId,b.email);return token?result({code:"CREATED",token}):result({code:"CONFLICT"},409);
 }
 if(b?.action==="accept"&&typeof b.token==="string")return await acceptTransfer(actor.accountId,b.token)?result({code:"ACCEPTED"}):result({code:"CONFLICT"},409);
 if(b?.action==="revoke"&&typeof b.ticketId==="string")return await revokeTransfer(b.ticketId,actor.accountId)?result({code:"REVOKED"}):result({code:"CONFLICT"},409);
 return result({code:"INVALID"},400);
 }catch{return result({code:"UNAVAILABLE"},503);}
}
