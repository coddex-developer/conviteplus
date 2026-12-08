import type {NextRequest} from "next/server";
import {getAdminSession} from "@/lib/admin-auth";
import {recordAudit} from "@/lib/audit";
import {withDbTransaction} from "@/lib/db-transaction";
import HelpArticleDB from "@/models/HelpArticleDB";
import {articleSchema,type ArticleInput} from "@/features/help/domain/article-schema";
import {defineRoute} from "@/shared/http/route";
import {rateLimit} from "@/shared/http/rate-limit";

const handle=defineRoute<NextRequest,{subject:string},ArticleInput>({
 method:"PUT",
 async authorize(request){const actor=await getAdminSession(request);return actor?{subject:actor.id}:null;},
 rateLimit:({subject})=>rateLimit("admin:help:save",subject,20,60),
 schema:articleSchema,
 maxBytes:131072,
 async execute({principal,input}){
  await withDbTransaction(async session=>{
   const article=await HelpArticleDB.findOneAndUpdate({slug:input.slug},{$set:input},{upsert:true,new:true,session,runValidators:true});
   await recordAudit({actorId:principal.subject,role:"admin",resourceId:article._id,action:`help.${article.state}`},session);
  });
  return {saved:true};
 },
});
export async function PUT(request:NextRequest){return handle(request);}
