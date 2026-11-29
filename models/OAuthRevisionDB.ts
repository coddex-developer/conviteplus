import mongoose from "mongoose";

const schema = new mongoose.Schema({
  clientId: { type: String, required: true },
  encryptedSecret: { type: String, required: true, select: false },
  origin: { type: String, required: true },
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "UserDB", required: true },
  testedAt: { type: Date, default: null },
  retiredUntil: { type: Date, default: null },
  revokedAt: { type: Date, default: null },
}, { timestamps: true });

export default mongoose.models.OAuthRevisionDB || mongoose.model("OAuthRevisionDB", schema);
