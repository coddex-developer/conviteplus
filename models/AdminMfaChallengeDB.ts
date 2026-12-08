import mongoose from "mongoose";

const schema = new mongoose.Schema({
  tokenHash: { type: String, required: true, unique: true, select: false },
  subjectId: { type: mongoose.Schema.Types.ObjectId, required: true },
  credentialVersion: { type: String, required: true },
  factorVersion: { type: String, default: "" },
  purpose: { type: String, enum: ["enroll", "login"], required: true },
  secretEncrypted: { type: String, select: false },
  recoveryHashes: { type: [String], select: false, default: undefined },
  attempts: { type: Number, default: 0, required: true },
  usedAt: { type: Date, default: null },
  expiresAt: { type: Date, required: true },
}, { timestamps: true });
schema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
schema.index({ subjectId: 1, expiresAt: 1 });

const AdminMfaChallengeDB = mongoose.models.AdminMfaChallengeDB || mongoose.model("AdminMfaChallengeDB", schema);
export default AdminMfaChallengeDB;
