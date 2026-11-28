import mongoose from "mongoose";

const GuestAccountSchema = new mongoose.Schema(
  {
    phone: {
      type: String,
      unique: true,
      sparse: true,
      index: true,
    },
    name: {
      type: String,
      trim: true,
      default: "",
    },
    email: {
      type: String,
      lowercase: true,
      trim: true,
      sparse: true,
      unique: true,
      default: undefined,
    },
    googleSub: {
      type: String,
      sparse: true,
      unique: true,
      select: false,
    },
    pendingEmail: { type: String, trim: true, lowercase: true },
    emailVerified: {
      type: Boolean,
      default: false,
    },
    emailNotificationsEnabled: {
      type: Boolean,
      default: true,
    },
    emailVerificationTokenHash: {
      type: String,
      select: false,
    },
    emailVerificationExpiresAt: {
      type: Date,
      select: false,
    },
    migratedAt: {
      type: Date,
      default: null,
    },
    googlePicture: {
      type: String,
      trim: true,
      default: "",
    },
  },
  { timestamps: true, autoIndex: false },
);

const GuestAccountDB =
  mongoose.models.GuestAccountDB ||
  mongoose.model("GuestAccountDB", GuestAccountSchema);

export default GuestAccountDB;
