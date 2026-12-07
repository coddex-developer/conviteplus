import mongoose from "mongoose";
const schema = new mongoose.Schema({
  key: {type:String, required:true, unique:true},
  values: {type: Map, of: String, default: () => new Map()},
  secrets: {type: Map, of: String, select:false, default: () => new Map()},
}, {timestamps:true});
export default mongoose.models.TicketingSettingsDB || mongoose.model("TicketingSettingsDB",schema);
