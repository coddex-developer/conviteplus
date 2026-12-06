import mongoose from "mongoose";
const schema=new mongoose.Schema({
 ticketId:{type:mongoose.Schema.Types.ObjectId,required:true,immutable:true,unique:true},
 eventId:{type:mongoose.Schema.Types.ObjectId,required:true,immutable:true},
 fromAccountId:{type:mongoose.Schema.Types.ObjectId,required:true},
 toAccountId:{type:mongoose.Schema.Types.ObjectId,required:true},
 tokenHash:{type:String,required:true,select:false,unique:true},
 expiresAt:{type:Date,required:true},
 state:{type:String,enum:["pending","accepted","revoked"],default:"pending",required:true},
 acceptedAt:{type:Date,default:null},
},{timestamps:true});
export default mongoose.models.TicketTransferDB||mongoose.model("TicketTransferDB",schema);
