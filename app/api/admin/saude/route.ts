import type {NextRequest} from "next/server";
import {getDatabaseHealth} from "@/lib/database-health";
import {defineRoute,RouteError} from "@/shared/http/route";
import {rateLimit} from "@/shared/http/rate-limit";
import {authorizeAdminRoute} from "@/features/platform/server/admin-route-auth";

const handle=defineRoute<NextRequest,{subject:string}>({
 method:"GET",
 authorize:authorizeAdminRoute,
 rateLimit:({subject})=>rateLimit("admin:health:read",subject,30,60),
 async execute(){
  try{return await getDatabaseHealth();}
  catch{throw new RouteError("UNAVAILABLE");}
 }
});
export async function GET(request:NextRequest){return handle(request);}
