import mongoose, { type Model } from "mongoose";

type HelpFeedbackRecord={_id:string;helpful:number;unhelpful:number;noResult:number};

const schema=new mongoose.Schema<HelpFeedbackRecord>({
 _id:{type:String,required:true},
 helpful:{type:Number,default:0},
 unhelpful:{type:Number,default:0},
 noResult:{type:Number,default:0},
},{versionKey:false});

export default (mongoose.models.HelpFeedbackDB as Model<HelpFeedbackRecord>|undefined)??mongoose.model<HelpFeedbackRecord>("HelpFeedbackDB",schema);
