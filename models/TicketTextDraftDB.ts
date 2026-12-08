import mongoose from "mongoose";
const fields=new mongoose.Schema({eventName:String,ticketCategory:String,ticketAgeRating:String,dateOfEvent:String,timeOfEvent:String,endsAt:String,addressOfEvent:String,city:String,state:String,locationUrl:String,ticketDescription:String,ticketDescriptionRich:mongoose.Schema.Types.Mixed},{_id:false,strict:"throw"});
const schema=new mongoose.Schema({_id:{type:String,required:true},organizationId:{type:mongoose.Schema.Types.ObjectId,required:true,immutable:true},userId:{type:mongoose.Schema.Types.ObjectId,required:true,immutable:true},revision:{type:String,required:true},fields:{type:fields,required:true}},{timestamps:true,strict:"throw"});
export default mongoose.models.TicketTextDraftDB||mongoose.model("TicketTextDraftDB",schema);
