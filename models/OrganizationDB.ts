import mongoose from "mongoose";

const schema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    publicContactUserId: { type: mongoose.Schema.Types.ObjectId, ref: "UserDB", default: null },
    eventQuotaGuard: { type: Number, default: 0 },
    active: { type: Boolean, default: true, required: true },
  },
  { timestamps: true },
);

if (mongoose.models.OrganizationDB && !mongoose.models.OrganizationDB.schema.path("publicContactUserId")) mongoose.deleteModel("OrganizationDB");
const OrganizationDB = mongoose.models.OrganizationDB || mongoose.model("OrganizationDB", schema);
export default OrganizationDB;
