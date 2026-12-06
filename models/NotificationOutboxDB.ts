import mongoose, { type InferSchemaType, type Model } from "mongoose";

export const NOTIFICATION_CATEGORIES = ["transactional", "security", "event", "commercial"] as const;
export const NOTIFICATION_STATUSES = [
  "scheduled", "processing", "accepted", "uncertain", "failed", "cancelled", "suppressed",
] as const;

const id = { type: mongoose.Schema.Types.ObjectId, default: null };

const schema = new mongoose.Schema({
  type: { type: String, required: true, maxlength: 60 },
  category: { type: String, enum: NOTIFICATION_CATEGORIES, required: true },
  mode: { type: String, enum: ["test", "production"], required: true },
  recipientUserId: { type: mongoose.Schema.Types.ObjectId, required: true },
  organizationId: id,
  eventId: id,
  orderId: id,
  providerPaymentId: { type: String, default: null },
  // Apenas valores não sensíveis necessários ao conteúdo (nomes, valores, datas).
  payload: { type: mongoose.Schema.Types.Mixed, default: {} },
  dedupeKey: { type: String, required: true },
  status: { type: String, enum: NOTIFICATION_STATUSES, default: "scheduled", required: true },
  scheduledAt: { type: Date, default: Date.now, required: true },
  nextAttemptAt: { type: Date, default: Date.now, required: true },
  attempts: { type: Number, default: 0, min: 0 },
  leaseUntil: { type: Date, default: null },
  claimToken: { type: String, default: null },
  sendStartedAt: { type: Date, default: null },
  sentAt: { type: Date, default: null },
  messageId: { type: String, default: null },
  reason: { type: String, default: "", maxlength: 300 },
  error: { type: String, default: "", maxlength: 300 },
}, { timestamps: true });

schema.index({ dedupeKey: 1 }, { unique: true });
schema.index({ status: 1, nextAttemptAt: 1 });
schema.index({ mode: 1, type: 1, createdAt: -1 });
schema.index({ recipientUserId: 1, category: 1, sentAt: -1 });
schema.index({ organizationId: 1, createdAt: -1 });

export type NotificationOutbox = InferSchemaType<typeof schema>;
const NotificationOutboxDB = (mongoose.models.NotificationOutboxDB as Model<NotificationOutbox> | undefined)
  ?? mongoose.model<NotificationOutbox>("NotificationOutboxDB", schema);
export default NotificationOutboxDB;
