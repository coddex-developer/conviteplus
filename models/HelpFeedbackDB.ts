import mongoose from "mongoose";

const schema=new mongoose.Schema({
 _id:{type:String,required:true},
 helpful:{type:Number,default:0},
 unhelpful:{type:Number,default:0},
 noResult:{type:Number,default:0},
},{versionKey:false});

export default mongoose.models.HelpFeedbackDB??mongoose.model("HelpFeedbackDB",schema);
