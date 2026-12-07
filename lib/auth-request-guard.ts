import type {NextRequest} from "next/server";
import {ipAddress} from "@vercel/functions";
import {createHmac} from "node:crypto";
import {isIP} from "node:net";
import dbConnect from "@/lib/mongodb";
import {allowFinancialAction} from "@/lib/ticketing/financial-rate";
export async function allowEmailAuth(request:NextRequest,email:string,stage:"request"|"verify"){
 const secret=process.env.JWT_SECRET;
 if(!secret||Buffer.byteLength(secret)<32)throw Error("Auth configuration unavailable");
 const digest=(value:string)=>createHmac("sha256",secret).update("email-auth:"+value).digest("hex");
 const raw=process.env.VERCEL==="1"?ipAddress(request):undefined;
 const ip=raw&&isIP(raw)?digest("ip:"+raw):"shared";
 const subject=digest("email:"+email.trim().toLowerCase());
 await dbConnect();
 // Atomic shared buckets protect OTP issuance across roles. The OTP service still enforces its longer cooldown and single-use checks.
 return await allowFinancialAction("email-"+stage+"-ip",ip,stage==="request"?20:60)&&
  await allowFinancialAction("email-"+stage+"-subject",subject,stage==="request"?2:10)&&
  await allowFinancialAction("email-"+stage+"-global","global",stage==="request"?300:1000);
}
