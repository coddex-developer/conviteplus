import mongoose from "mongoose";
const schema=new mongoose.Schema({
 _id:{type:String,enum:["marketplace","notices","refunds","waitlist"],required:true},
 lastRunAt:{type:Date,required:true},
 lastOutcome:{type:String,required:true,maxlength:80},
 lastSuccessAt:{type:Date,default:null},
 lastFailureAt:{type:Date,default:null},
},{versionKey:false});
export default mongoose.models.TicketWorkerHealthDB||mongoose.model("TicketWorkerHealthDB",schema);
