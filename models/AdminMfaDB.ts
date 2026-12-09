import mongoose from "mongoose";

const schema = new mongoose.Schema({
  subjectId: { type: mongoose.Schema.Types.ObjectId, required: true, unique: true },
  secretEncrypted: { type: String, required: true, select: false },
  recoveryHashes: { type: [String], required: true, select: false },
  version: { type: String, required: true },
  lastAcceptedStep: { type: Number, required: true },
  enrolledAt: { type: Date, required: true },
  lastVerifiedAt: { type: Date, required: true },
}, { timestamps: true });

const AdminMfaDB = mongoose.models.AdminMfaDB || mongoose.model("AdminMfaDB", schema);
export default AdminMfaDB;
