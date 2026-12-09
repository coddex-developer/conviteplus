import mongoose from "mongoose";
const schema=new mongoose.Schema({
 eventId:{type:mongoose.Schema.Types.ObjectId,required:true,immutable:true},
 organizationId:{type:mongoose.Schema.Types.ObjectId,required:true,immutable:true},
 userId:{type:mongoose.Schema.Types.ObjectId,required:true,immutable:true},
 grantedBy:{type:mongoose.Schema.Types.ObjectId,required:true},
 standalone:{type:Boolean,default:false},
 active:{type:Boolean,default:true,required:true},
 expiresAt:{type:Date,default:null},
},{timestamps:true});
schema.index({eventId:1,organizationId:1,userId:1},{unique:true});
export default mongoose.models.TicketGatePermissionDB||mongoose.model("TicketGatePermissionDB",schema);
