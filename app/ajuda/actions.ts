"use server";

import { rateLimit } from "@/shared/http/rate-limit";
import { readPublishedArticle } from "@/lib/help-content";
import HelpFeedbackDB from "@/models/HelpFeedbackDB";
import dbConnect from "@/lib/mongodb";

// Deliberate feedback only; do not persist search terms, identities or fingerprints.
export async function submitHelpFeedback(slug: string, vote: "helpful" | "unhelpful" | "noResult"): Promise<{ok:boolean}> {
  if(typeof slug!=="string"||slug.length>90||!["helpful","unhelpful","noResult"].includes(vote))return {ok:false};
  if(vote==="noResult"?slug!=="search":!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug))return {ok:false};
  try{
    if(!await rateLimit("help:feedback","shared",300,60))return {ok:false};
    if(vote!=="noResult"&&!await readPublishedArticle(slug))return {ok:false};
    const key=vote==="noResult"?"search": "article:"+slug;
    if(!await rateLimit("help:feedback:target",key,60,60))return {ok:false};
    await dbConnect();
    const delta={$inc:{[vote]:1}};
    try{await HelpFeedbackDB.updateOne({_id:key},delta,{upsert:true,setDefaultsOnInsert:false});}
    catch(error){
      if(!error||typeof error!=="object"||!("code" in error)||error.code!==11000)throw error;
      await HelpFeedbackDB.updateOne({_id:key},delta);
    }
    return {ok:true};
  }catch{return {ok:false};}
}
