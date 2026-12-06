import mongoose from "mongoose";
const schema=new mongoose.Schema({
 eventId:{type:mongoose.Schema.Types.ObjectId,required:true,immutable:true},
 organizationId:{type:mongoose.Schema.Types.ObjectId,required:true,immutable:true},
 code:{type:String,required:true,immutable:true,match:/^[A-Z0-9_-]{4,32}$/},
 bps:{type:Number,min:100,max:9000,required:true,validate:Number.isSafeInteger,immutable:true},
 maxUses:{type:Number,min:1,max:100000,required:true,validate:Number.isSafeInteger,immutable:true},
 uses:{type:Number,min:0,default:0,validate:Number.isSafeInteger},
 expiresAt:{type:Date,required:true,immutable:true},
 active:{type:Boolean,default:true},
},{timestamps:true});
schema.index({eventId:1,code:1},{unique:true});
export default mongoose.models.TicketCouponDB||mongoose.model("TicketCouponDB",schema);
