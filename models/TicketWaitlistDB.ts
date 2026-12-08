import mongoose from "mongoose";
const schema=new mongoose.Schema({
 eventId:{type:mongoose.Schema.Types.ObjectId,required:true,immutable:true},
 accountId:{type:mongoose.Schema.Types.ObjectId,required:true,immutable:true},
 status:{type:String,enum:["waiting","notified","withdrawn"],default:"waiting",required:true},
 joinedAt:{type:Date,required:true},
 notifiedAt:{type:Date,default:null},
 nextCheckAt:{type:Date,default:null},
 version:{type:Number,default:1,min:1,validate:Number.isSafeInteger},
},{timestamps:true});
schema.index({eventId:1,accountId:1},{unique:true});
schema.index({eventId:1,status:1,joinedAt:1});
schema.index({status:1,joinedAt:1});
export default mongoose.models.TicketWaitlistDB||mongoose.model("TicketWaitlistDB",schema);
