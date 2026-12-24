import mongoose from "mongoose";

const schema = new mongoose.Schema(
  {
    tokenHash: { type: String, required: true, unique: true, select: false },
    role: { type: String, enum: ["admin", "organizer", "guest"], required: true },
    subjectId: { type: mongoose.Schema.Types.ObjectId, required: true },
    organizationId: { type: mongoose.Schema.Types.ObjectId, ref: "OrganizationDB" },
    expiresAt: { type: Date, required: true },
    verifiedEmailHash: { type: String, select: false },
    previousOrganizationId: mongoose.Schema.Types.ObjectId,
    credentialVersion: { type: String, select: false },
    mfaVersion: { type: String, select: false },
    financialMfaVersion: { type: String, select: false },
    financialMfaVerifiedAt: { type: Date },
    authenticatedAt: { type: Date },
  },
  { timestamps: true },
);

schema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
schema.index({ role: 1, subjectId: 1 });

if (mongoose.models.SessionDB && !mongoose.models.SessionDB.schema.path("verifiedEmailHash")) mongoose.deleteModel("SessionDB");
const SessionDB = mongoose.models.SessionDB || mongoose.model("SessionDB", schema);
export default SessionDB;
