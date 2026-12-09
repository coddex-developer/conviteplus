import type {NextRequest} from "next/server";
import {getAdminSession,getFreshAdminSession} from "@/lib/admin-auth";
import {RouteError} from "@/shared/http/route";
export async function authorizeAdminRoute(request:NextRequest){
 try{
  const actor=await getAdminSession(request);
  return actor?{subject:actor.id}:null;
 }catch{throw new RouteError("UNAVAILABLE");}
}

export async function authorizeFreshAdminRoute(request:NextRequest){
 try { const actor=await getFreshAdminSession(request);return actor?{subject:actor.id}:null; }
 catch { throw new RouteError("UNAVAILABLE"); }
}
