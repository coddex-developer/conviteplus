import mongoose from "mongoose";

const schema = new mongoose.Schema({
  recipientKey: { type: String, required: true, unique: true, maxlength: 100 },
  role: { type: String, enum: ["admin", "organizer", "guest"], required: true },
  subjectId: { type: mongoose.Schema.Types.ObjectId, required: true },
  organizationId: { type: mongoose.Schema.Types.ObjectId, default: null },
  channels: {
    push: { type: Boolean, default: false },
    email: { type: Boolean, default: false },
  },
  categories: {
    requests: { type: Boolean, default: true },
    activity: { type: Boolean, default: true },
    billing: { type: Boolean, default: true },
    support: { type: Boolean, default: true },
  },
  quietHours: {
    enabled: { type: Boolean, default: false },
    start: { type: String, default: "22:00" },
    end: { type: String, default: "08:00" },
    timeZone: { type: String, default: "America/Sao_Paulo" },
  },
  groupByEvent: { type: Boolean, default: true },
  pushEnabledAt: { type: Date, default: null },
  emailEnabledAt: { type: Date, default: null },
  emailCursorAt: { type: Date, default: null },
  emailNextAttemptAt: { type: Date, default: () => new Date() },
  emailLeaseUntil: { type: Date, default: null },
  emailClaimToken: { type: String, default: null },
  emailSendStartedAt: { type: Date, default: null },
  emailLastSentAt: { type: Date, default: null },
  emailFailureCount: { type: Number, default: 0 },
}, { timestamps: true });

schema.index({ "channels.email": 1, emailNextAttemptAt: 1, emailLeaseUntil: 1 });
export default mongoose.models.NotificationPreferenceDB || mongoose.model("NotificationPreferenceDB", schema);
