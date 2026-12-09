import mongoose from "mongoose";
const schema = new mongoose.Schema({
  role: { type: String, enum: ["guest", "organizer"], required: true },
  subjectId: { type: mongoose.Schema.Types.ObjectId, required: true },
  organizationId: { type: mongoose.Schema.Types.ObjectId, default: null },
  status: { type: String, enum: ["pending", "completed"], required: true },
  reasons: { type: [String], default: [] },
  requestedAt: { type: Date, required: true },
  completedAt: { type: Date, default: null },
}, { timestamps: true });
schema.index({ role: 1, subjectId: 1 }, { unique: true });
schema.index({ status: 1, requestedAt: 1 });
export default mongoose.models.PrivacyRequestDB || mongoose.model("PrivacyRequestDB", schema);
