import mongoose from "mongoose";

const schema = new mongoose.Schema({
  eventId: { type: mongoose.Schema.Types.ObjectId, ref: "EventDB", required: true },
  organizationId: { type: mongoose.Schema.Types.ObjectId, ref: "OrganizationDB", required: true },
  updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: "UserDB", default: null },
  version: { type: Number, required: true, min: 1 },
  baseFingerprint: { type: String, required: true },
  snapshot: { type: mongoose.Schema.Types.Mixed, default: null },
}, { timestamps: true });
schema.index({ eventId: 1 }, { unique: true });
schema.index({ organizationId: 1 });

export default mongoose.models.InvitationDraftDB || mongoose.model("InvitationDraftDB", schema);
