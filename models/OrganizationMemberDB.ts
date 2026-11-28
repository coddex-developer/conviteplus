import mongoose from "mongoose";

const schema = new mongoose.Schema(
  {
    organizationId: { type: mongoose.Schema.Types.ObjectId, ref: "OrganizationDB", required: true },
    userId: { type: mongoose.Schema.Types.ObjectId, ref: "UserDB", required: true },
    role: { type: String, enum: ["owner", "manager"], required: true },
    active: { type: Boolean, default: true, required: true },
  },
  { timestamps: true },
);

schema.index({ organizationId: 1, userId: 1 }, { unique: true });
schema.index({ userId: 1, active: 1, organizationId: 1 });

const OrganizationMemberDB = mongoose.models.OrganizationMemberDB || mongoose.model("OrganizationMemberDB", schema);
export default OrganizationMemberDB;
