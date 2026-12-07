import mongoose from "mongoose";
const schema = new mongoose.Schema({
  // A provider payment belongs to exactly one marketplace order.
  _id: { type: String, required: true },
  orderId: { type: mongoose.Schema.Types.ObjectId, required: true, immutable: true },
  organizationId: { type: mongoose.Schema.Types.ObjectId, required: true, immutable: true },
  mode: { type: String, enum: ["test","production"], required: true, immutable: true },
  status: { type: String, required: true },
  grossCents: { type: Number, required: true, min: 0, validate: Number.isSafeInteger },
  netCents: { type: Number, default: null, min: 0, validate: (v: number | null) => v === null || Number.isSafeInteger(v) },
  providerFeeCents: { type: Number, default: null, min: 0, validate: (v: number | null) => v === null || Number.isSafeInteger(v) },
  releaseStatus: { type: String, enum: ["released","pending","unknown"], default: "unknown" },
  releaseAt: { type: Date, default: null },
  refundedCents: { type: Number, required: true, min: 0, validate: Number.isSafeInteger },
  providerUpdatedAt: { type: Date, required: true },
  issue: { type: String, enum: ["none","amount_mismatch","additional_payment","late_approval","partial_refund","unavailable_event","missing_reservation","state_conflict","released_reservation_payment"], default: "none" },
}, { timestamps: true });
schema.index({ orderId: 1, updatedAt: -1 });
schema.index({ organizationId: 1, updatedAt: -1 });
export default mongoose.models.TicketPaymentObservationDB || mongoose.model("TicketPaymentObservationDB", schema);
