import mongoose from "mongoose";

export const OTP_PURPOSES = [
  "login",
  "organizer_login",
  "verification",
  "recovery",
  "rsvp",
  "suspended_guest_support",
  "suspended_organizer_support",
] as const;
export type OtpPurpose = (typeof OTP_PURPOSES)[number];

const GuestOtpSchema = new mongoose.Schema(
  {
    email: {
      type: String,
      lowercase: true,
      trim: true,
      required: true,
      index: true,
    },
    purpose: {
      type: String,
      enum: OTP_PURPOSES,
      required: true,
      default: "login",
    },
    eventId: { type: String },
    invitationScope: { type: String, default: null },
    codeHash: { type: String, required: true, select: false },
    expiresAt: { type: Date, required: true },
    resendAt: { type: Date, default: null },
    attempts: { type: Number, default: 0, min: 0 },
    consumedAt: { type: Date, default: null },
  },
  { timestamps: true },
);

GuestOtpSchema.index({ email: 1, purpose: 1, createdAt: -1 });
GuestOtpSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

const GuestOtpDB =
  mongoose.models.GuestOtpDB || mongoose.model("GuestOtpDB", GuestOtpSchema);

export default GuestOtpDB;
