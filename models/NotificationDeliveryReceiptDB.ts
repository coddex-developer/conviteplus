import mongoose from "mongoose";

const schema = new mongoose.Schema({
  targetKey: { type: String, required: true },
  notificationId: { type: String, required: true, maxlength: 160 },
  recipientKey: { type: String, required: true, maxlength: 100 },
  channel: { type: String, enum: ["push", "email"], required: true },
  claimToken: { type: String, required: true },
  outcome: { type: String, enum: ["attempted", "sent", "uncertain", "rejected"], required: true },
  attemptedAt: { type: Date, required: true },
  expiresAt: { type: Date, required: true },
}, { timestamps: false });
schema.index({ targetKey: 1, notificationId: 1 }, { unique: true });
schema.index({ recipientKey: 1 });
schema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
export default mongoose.models.NotificationDeliveryReceiptDB || mongoose.model("NotificationDeliveryReceiptDB", schema);
