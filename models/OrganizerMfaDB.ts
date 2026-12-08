import mongoose from "mongoose";

const schema = new mongoose.Schema({
  subjectId: { type: mongoose.Schema.Types.ObjectId, required: true, unique: true },
  secretEncrypted: { type: String, required: true, select: false },
  recoveryHashes: { type: [String], required: true, select: false },
  version: { type: String, required: true },
  state: { type: String, enum: ["active", "recovering"], required: true, default: "active" },
  recoverySessionId: { type: mongoose.Schema.Types.ObjectId, select: false },
  lastAcceptedStep: { type: Number, required: true },
  enrolledAt: { type: Date, required: true },
  lastVerifiedAt: { type: Date, required: true },
  verificationFailures: { type: Number, default: 0, select: false },
  verificationBlockedUntil: { type: Date, select: false },
  verificationFailureExpiresAt: { type: Date, select: false },
}, { timestamps: true });

export default mongoose.models.OrganizerMfaDB || mongoose.model("OrganizerMfaDB", schema);
