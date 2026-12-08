import dbConnect from "@/lib/mongodb";
import RateLimitDB from "@/models/RateLimitDB";
import {consumeRateLimit} from "./rate-limit-core.mjs";

export async function rateLimit(action:string,subject:string,limit:number,windowSeconds:number){
 return consumeRateLimit({
  async increment(id,expiresAt){
   await dbConnect();
   const delta={$inc:{count:1}};
   try{
    const row=await RateLimitDB.findOneAndUpdate({_id:id},{...delta,$setOnInsert:{expiresAt}},{upsert:true,new:true,setDefaultsOnInsert:false});
    return row?.count??0;
   }catch(error){
    if(!error||typeof error!=="object"||!("code" in error)||error.code!==11000)throw error;
    const row=await RateLimitDB.findOneAndUpdate({_id:id},delta,{new:true});
    return row?.count??0;
   }
  }
 },{action,subject,limit,windowSeconds});
}
