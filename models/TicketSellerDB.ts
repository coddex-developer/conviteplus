import mongoose from "mongoose";
const schema = new mongoose.Schema({
  organizationId: { type: mongoose.Schema.Types.ObjectId, required: true, immutable: true },
  collectorId: { type: String, required: true, immutable: true },
  mode: { type: String, enum: ["test","production"], immutable:true, required: true, default: "test" },
  tokenEncrypted: { type: String, required: true, select: false },
  refreshEncrypted: { type: String, required: true, select: false },
  expiresAt: { type: Date, required: true },
  refreshLock: { type: String, default: null, select: false },
  refreshStartedAt: { type: Date, default: null },
  refreshNeedsReconnect: { type: Boolean, default: false },
  refreshedAt: { type: Date, default: null },
}, { timestamps: true });
schema.index({ organizationId: 1, mode: 1 }, { unique: true });
export default mongoose.models.TicketSellerDB || mongoose.model("TicketSellerDB", schema);
