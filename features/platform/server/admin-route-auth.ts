import type {NextRequest} from "next/server";
import {getAdminSession} from "@/lib/admin-auth";
import {RouteError} from "@/shared/http/route";
export async function authorizeAdminRoute(request:NextRequest){
 try{
  const actor=await getAdminSession(request);
  return actor?{subject:actor.id}:null;
 }catch{throw new RouteError("UNAVAILABLE");}
}
