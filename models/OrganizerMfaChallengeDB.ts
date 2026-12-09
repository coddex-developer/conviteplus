import mongoose from "mongoose";

const schema = new mongoose.Schema({
  subjectId: { type: mongoose.Schema.Types.ObjectId, required: true, unique: true },
  sessionId: { type: mongoose.Schema.Types.ObjectId, required: true },
  organizationId: { type: mongoose.Schema.Types.ObjectId, required: true },
  factorVersion: { type: String, default: "" },
  secretEncrypted: { type: String, required: true, select: false },
  recoveryHashes: { type: [String], required: true, select: false },
  attempts: { type: Number, required: true, default: 0 },
  usedAt: { type: Date, default: null },
  expiresAt: { type: Date, required: true },
}, { timestamps: true });
schema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export default mongoose.models.OrganizerMfaChallengeDB || mongoose.model("OrganizerMfaChallengeDB", schema);
