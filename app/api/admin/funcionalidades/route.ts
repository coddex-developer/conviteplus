import type { NextRequest } from "next/server";
import { z } from "zod";
import { authorizeFreshAdminRoute } from "@/features/platform/server/admin-route-auth";
import {defineRoute,RouteError} from "@/shared/http/route";
import {rateLimit} from "@/shared/http/rate-limit";
import { getGoogleOAuthSettings, getSmtpSettings } from "@/lib/admin-settings";
import { recordAudit } from "@/lib/audit";
import { withDbTransaction } from "@/lib/db-transaction";
import { FEATURES, listFeatures } from "@/lib/feature-flags";
import { isSmtpConfigured } from "@/lib/smtp";
import FeatureFlagDB from "@/models/FeatureFlagDB";

const Update = z.object({
  key: z.enum(FEATURES_KEYS()),
  enabled: z.boolean(),
  reason: z.string().trim().min(5).max(300),
}).strict();

function FEATURES_KEYS() {
  return Object.keys(FEATURES) as [keyof typeof FEATURES, ...(keyof typeof FEATURES)[]];
}

const handle=defineRoute<NextRequest,{subject:string},z.infer<typeof Update>>({
 method:"PATCH",
 authorize:authorizeFreshAdminRoute,
 rateLimit:({subject})=>rateLimit("admin:feature:write",subject,20,60),
 schema:Update,
 maxBytes:4096,
 async execute({principal,input:data}){
  if(data.enabled&&data.key==="googleGuest"&&!(await getGoogleOAuthSettings(true)).enabled)throw new RouteError("FEATURE_OAUTH_REQUIRED");
  if(data.enabled&&(data.key==="emailReminders"||data.key==="emailBroadcasts")){
   const smtp=await getSmtpSettings();
   if(!smtp.enabled||!isSmtpConfigured(smtp))throw new RouteError("FEATURE_SMTP_REQUIRED");
  }
  await withDbTransaction(async session=>{
   const flag=await FeatureFlagDB.findOneAndUpdate({key:data.key},{$set:{enabled:data.enabled,reason:data.reason,changedBy:principal.subject}},{upsert:true,new:true,session,runValidators:true});
   await recordAudit({actorId:principal.subject,role:"admin",resourceId:flag._id,action:"feature.update",reason:data.reason},session);
  });
  return {features:await listFeatures()};
 }
});
export async function PATCH(request:NextRequest){return handle(request);}
