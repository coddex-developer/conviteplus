import mongoose from "mongoose";
const schema=new mongoose.Schema({
 ticketId:{type:mongoose.Schema.Types.ObjectId,required:true,immutable:true},
 eventId:{type:mongoose.Schema.Types.ObjectId,required:true,immutable:true},
 fromAccountId:{type:mongoose.Schema.Types.ObjectId,required:true,immutable:true},
 toAccountId:{type:mongoose.Schema.Types.ObjectId,required:true,immutable:true},
 acceptedAt:{type:Date,required:true,immutable:true},
},{timestamps:true});
schema.index({ticketId:1,acceptedAt:-1});
export default mongoose.models.TicketTransferAuditDB||mongoose.model("TicketTransferAuditDB",schema);
