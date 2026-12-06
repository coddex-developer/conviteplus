import mongoose from "mongoose";

const schema = new mongoose.Schema({
  eventId: { type: mongoose.Schema.Types.ObjectId, required: true, immutable: true },
  accountId: { type: mongoose.Schema.Types.ObjectId, required: true, immutable: true },
  lotId: { type: mongoose.Schema.Types.ObjectId, default: null },
  tokenHash: { type: String, required: true, select: false },
  tokenExpiresAt: { type: Date, default: null },
  orderId: { type: mongoose.Schema.Types.ObjectId, default: null },
  status: { type: String, enum: ["reserved", "issued", "used", "cancelled"], default: "issued", required: true },
  checkedInAt: { type: Date, default: null },
  checkedInBy: { type: mongoose.Schema.Types.ObjectId, default: null },
}, { timestamps: true });

schema.index({ eventId: 1, accountId: 1 }, { unique: true });
schema.index({ tokenHash: 1 }, { unique: true });
schema.index({ eventId: 1, status: 1 });

export default mongoose.models.EventTicketDB || mongoose.model("EventTicketDB", schema);
