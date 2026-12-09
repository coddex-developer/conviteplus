import mongoose from "mongoose";
const schema = new mongoose.Schema({
  stateHash: { type: String, required: true, unique: true },
  mode:{type:String,enum:["test","production"],required:true,immutable:true,default:"test"},
  organizationId: { type: mongoose.Schema.Types.ObjectId, required: true },
  userId: { type: mongoose.Schema.Types.ObjectId, required: true },
  sessionId: { type: mongoose.Schema.Types.ObjectId, required: true },
  financialMfaVersion: { type: String, required: true },
  verifierEncrypted: { type: String, required: true, select: false },
  expiresAt: { type: Date, required: true, expires: 0 },
}, { timestamps: true });
export default mongoose.models.TicketSellerOAuthDB || mongoose.model("TicketSellerOAuthDB", schema);
