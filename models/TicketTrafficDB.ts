import mongoose from "mongoose";
const schema=new mongoose.Schema({eventId:{type:mongoose.Schema.Types.ObjectId,required:true,immutable:true},day:{type:String,required:true,immutable:true},views:{type:Number,default:0},selections:{type:Number,default:0}},{timestamps:true});
schema.index({eventId:1,day:1},{unique:true});
export default mongoose.models.TicketTrafficDB||mongoose.model("TicketTrafficDB",schema);
