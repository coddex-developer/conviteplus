import mongoose from "mongoose";
import type {NextRequest} from "next/server";
import {z} from "zod";
import AuditLogDB from "@/models/AuditLogDB";
import {defineRoute,RouteError} from "@/shared/http/route";
import {rateLimit} from "@/shared/http/rate-limit";
import {authorizeAdminRoute} from "@/features/platform/server/admin-route-auth";

const optionalId=z.string().refine(id=>mongoose.isObjectIdOrHexString(id)).nullable();
const filters=z.object({organizationId:optionalId,resourceId:optionalId}).strict();
const handle=defineRoute<NextRequest,{subject:string}>({
 method:"GET",
 authorize:authorizeAdminRoute,
 rateLimit:({subject})=>rateLimit("admin:audit:read",subject,60,60),
 async execute({request}){
  const parsed=filters.safeParse({organizationId:request.nextUrl.searchParams.get("organizationId"),resourceId:request.nextUrl.searchParams.get("resourceId")});
  if(!parsed.success)throw new RouteError("INVALID_QUERY");
  const {organizationId,resourceId}=parsed.data;
  const entries=await AuditLogDB.find({
   ...(organizationId?{organizationId}:{}),
   ...(resourceId?{resourceId}:{}),
  }).sort({createdAt:-1,_id:-1}).limit(100).lean();
  return {entries};
 }
});
export async function GET(request:NextRequest){return handle(request);}
