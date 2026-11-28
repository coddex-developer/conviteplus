import mongoose from "mongoose";

const GuestAccountSchema = new mongoose.Schema(
  {
    phone: {
      type: String,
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
      default: undefined,
    },
    googleSub: {
      type: String,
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

for (const field of ["phone", "email", "googleSub"]) {
  GuestAccountSchema.index(
    { [field]: 1 },
    { name: `guest_${field}_present`, unique: true, partialFilterExpression: { [field]: { $type: "string" } } },
  );
}

const GuestAccountDB =
  mongoose.models.GuestAccountDB ||
  mongoose.model("GuestAccountDB", GuestAccountSchema);

export default GuestAccountDB;
