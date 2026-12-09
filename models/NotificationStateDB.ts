import mongoose, { type InferSchemaType, type Model } from "mongoose";

const schema = new mongoose.Schema({
  // Deterministic key makes upserts idempotent even before secondary indexes build.
  _id: { type: String, required: true },
  recipientKey: { type: String, required: true, maxlength: 180 },
  notificationId: { type: String, required: true, maxlength: 160 },
  readAt: { type: Date, default: null },
  archivedAt: { type: Date, default: null },
  readOverride: { type: Boolean, default: false },
  archiveOverride: { type: Boolean, default: false },
}, { timestamps: true });
schema.index({ recipientKey: 1, notificationId: 1 }, { unique: true });
schema.index({ recipientKey: 1, archivedAt: 1, updatedAt: -1 });
export type NotificationState = InferSchemaType<typeof schema>;
const NotificationStateDB = (mongoose.models.NotificationStateDB as Model<NotificationState> | undefined)
  ?? mongoose.model<NotificationState>("NotificationStateDB", schema);
export default NotificationStateDB;
