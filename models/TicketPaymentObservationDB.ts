import mongoose from "mongoose";
const schema = new mongoose.Schema({
  // A provider payment belongs to exactly one marketplace order.
  _id: { type: String, required: true },
  orderId: { type: mongoose.Schema.Types.ObjectId, required: true, immutable: true },
  organizationId: { type: mongoose.Schema.Types.ObjectId, required: true, immutable: true },
  mode: { type: String, enum: ["test"], required: true, immutable: true },
  status: { type: String, required: true },
  grossCents: { type: Number, required: true, min: 0, validate: Number.isSafeInteger },
  refundedCents: { type: Number, required: true, min: 0, validate: Number.isSafeInteger },
  providerUpdatedAt: { type: Date, required: true },
  issue: { type: String, enum: ["none","amount_mismatch","additional_payment","late_approval","partial_refund","unavailable_event","missing_reservation","state_conflict"], default: "none" },
}, { timestamps: true });
schema.index({ orderId: 1, updatedAt: -1 });
schema.index({ organizationId: 1, updatedAt: -1 });
export default mongoose.models.TicketPaymentObservationDB || mongoose.model("TicketPaymentObservationDB", schema);
