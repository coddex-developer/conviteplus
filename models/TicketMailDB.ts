import mongoose from "mongoose";
const schema=new mongoose.Schema({
 key:{type:String,required:true,unique:true,immutable:true},
 recipientKind:{type:String,enum:["guest","organization"],required:true,immutable:true},
 recipientId:{type:mongoose.Schema.Types.ObjectId,required:true,immutable:true},
 eventId:{type:mongoose.Schema.Types.ObjectId,required:true,immutable:true},
 kind:{type:String,required:true,immutable:true},
 status:{type:String,enum:["queued","processing","accepted","uncertain","suppressed"],default:"queued"},
 nextAttemptAt:{type:Date,default:Date.now},
 claimToken:{type:String,default:null},
 leaseUntil:{type:Date,default:null},
 sendStartedAt:{type:Date,default:null},
 sentAt:{type:Date,default:null},
},{timestamps:true});
schema.index({status:1,nextAttemptAt:1});
export default mongoose.models.TicketMailDB||mongoose.model("TicketMailDB",schema);
