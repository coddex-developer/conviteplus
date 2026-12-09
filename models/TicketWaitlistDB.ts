import mongoose from "mongoose";
const schema=new mongoose.Schema({
 eventId:{type:mongoose.Schema.Types.ObjectId,required:true,immutable:true},
 accountId:{type:mongoose.Schema.Types.ObjectId,required:true,immutable:true},
 // `notified` remains readable: legacy notifications did not reserve a seat.
 status:{type:String,enum:["waiting","notified","offered","accepted","expired","withdrawn"],default:"waiting",required:true},
 joinedAt:{type:Date,required:true},
 notifiedAt:{type:Date,default:null},
 nextCheckAt:{type:Date,default:null},
 version:{type:Number,default:1,min:1,validate:Number.isSafeInteger},
 offerId:{type:mongoose.Schema.Types.ObjectId,default:null},
 offerLotId:{type:mongoose.Schema.Types.ObjectId,default:null},
 offerPriceCents:{type:Number,default:null,min:0,max:99999999,validate:(value:number|null)=>value===null||Number.isSafeInteger(value)},
 offerMode:{type:String,enum:["test","production",null],default:null},
 offeredAt:{type:Date,default:null},
 offerExpiresAt:{type:Date,default:null},
 offerAcceptedAt:{type:Date,default:null},
 offerReleasedAt:{type:Date,default:null},
 offerTicketId:{type:mongoose.Schema.Types.ObjectId,default:null},
 offerOrderId:{type:mongoose.Schema.Types.ObjectId,default:null},
},{timestamps:true});
schema.index({eventId:1,accountId:1},{unique:true});
schema.index({eventId:1,status:1,joinedAt:1});
schema.index({status:1,joinedAt:1});
schema.index({eventId:1,status:1,joinedAt:1,_id:1});
schema.index({status:1,nextCheckAt:1,joinedAt:1,_id:1});
// Expiration is transactional; a TTL deletion would orphan allocated stock.
schema.index({status:1,offerExpiresAt:1});
schema.index({offerId:1},{unique:true,partialFilterExpression:{offerId:{$type:"objectId"}}});
export default mongoose.models.TicketWaitlistDB||mongoose.model("TicketWaitlistDB",schema);
