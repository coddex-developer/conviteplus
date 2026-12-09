import mongoose from "mongoose";

export const EMAIL_NOTIFICATION_TYPES = [
  "confirmed_reminder",
  "maybe_reminder",
  "maybe_final_reminder",
  "declined_followup",
  "broadcast",
  "email_verification",
  "test",
] as const;

export type EmailNotificationType = (typeof EMAIL_NOTIFICATION_TYPES)[number];

const EmailNotificationSchema = new mongoose.Schema(
  {
    accountId: { type: mongoose.Schema.Types.ObjectId, ref: "GuestAccountDB", default: null, index: true },
    eventId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "EventDB",
      required: true,
      index: true,
    },
    guestName: { type: String, trim: true, default: "" },
    guestPhone: { type: String, trim: true, default: "" },
    email: { type: String, trim: true, lowercase: true, default: "", required: function (this: { status: string }): boolean { return this.status !== "skipped"; } },
    type: {
      type: String,
      enum: EMAIL_NOTIFICATION_TYPES,
      required: true,
      index: true,
    },
    status: {
      type: String,
      enum: ["pending", "processing", "unknown", "sent", "failed", "skipped"],
      default: "pending",
      index: true,
    },
    error: { type: String, trim: true, default: "" },
    accepted: { type: Boolean, default: false },
    attemptedAt: { type: Date, default: null },
    attemptCount: { type: Number, default: 0, min: 0 },
    dedupeKey: { type: String, required: true },
  },
  { timestamps: true },
);

EmailNotificationSchema.index({ dedupeKey: 1 }, { unique: true });

if (mongoose.models.EmailNotificationDB && !mongoose.models.EmailNotificationDB.schema.path("accountId")) mongoose.deleteModel("EmailNotificationDB");

const EmailNotificationDB =
  mongoose.models.EmailNotificationDB ||
  mongoose.model("EmailNotificationDB", EmailNotificationSchema);

export default EmailNotificationDB;
