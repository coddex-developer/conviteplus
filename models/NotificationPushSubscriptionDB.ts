import mongoose from "mongoose";

const schema = new mongoose.Schema({
  // A browser endpoint can belong to only one account, including on shared devices.
  endpointHash: { type: String, required: true, unique: true },
  recipientKey: { type: String, required: true, maxlength: 100 },
  role: { type: String, enum: ["admin", "organizer", "guest"], required: true },
  subjectId: { type: mongoose.Schema.Types.ObjectId, required: true },
  organizationId: { type: mongoose.Schema.Types.ObjectId, default: null },
  subscriptionEncrypted: { type: String, required: true, select: false },
  deviceName: { type: String, maxlength: 80, default: "Navegador" },
  enabledAt: { type: Date, required: true },
  cursorAt: { type: Date, required: true },
  nextAttemptAt: { type: Date, required: true },
  leaseUntil: { type: Date, default: null },
  claimToken: { type: String, default: null },
  sendStartedAt: { type: Date, default: null },
  failureCount: { type: Number, default: 0 },
  lastSentAt: { type: Date, default: null },
  disabledAt: { type: Date, default: null },
  errorCode: { type: String, default: null },
  expiresAt: { type: Date, default: null },
}, { timestamps: true });

schema.index({ recipientKey: 1, disabledAt: 1 });
schema.index({ disabledAt: 1, nextAttemptAt: 1, leaseUntil: 1 });
schema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
export default mongoose.models.NotificationPushSubscriptionDB || mongoose.model("NotificationPushSubscriptionDB", schema);
